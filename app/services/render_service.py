"""Background FFmpeg playlist render orchestrator and output manager."""

from datetime import datetime
from pathlib import Path
import re
import subprocess
import threading
import time
import urllib.parse
import uuid
from typing import List, Optional

from app.config import (
    BASE_DIR,
    DEFAULT_CHAPTERS_FILENAME,
    DEFAULT_OUTPUT_FILENAME,
    IMAGE_DIR,
    MUSIC_DIR,
    OUTPUT_DIR,
    VIDEO_DIR,
    detect_ffmpeg_binary,
    ensure_directories,
)
from app.models.render_model import (
    BackgroundType,
    OutputFileItem,
    RenderConfig,
    RenderJob,
    RenderStatus,
    VideoMode,
)
from app.services.media_service import (
    format_bytes,
    format_time_hms,
    media_service,
    safe_resolve_under,
    sanitize_filename,
)


class RenderService:
    """Thread-safe singleton service running FFmpeg playlist rendering jobs."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._current_job: RenderJob = RenderJob(job_id="idle", status=RenderStatus.IDLE)
        self._active_process: Optional[subprocess.Popen] = None
        self._cancel_requested: bool = False

    def get_current_job(self) -> RenderJob:
        with self._lock:
            return self._current_job.model_copy(deep=True)

    def _append_log(self, message: str) -> None:
        line = message.strip()
        if not line:
            return
        with self._lock:
            self._current_job.logs.append(line)
            if len(self._current_job.logs) > 100:
                self._current_job.logs = self._current_job.logs[-100:]

    def start_render(self, config: RenderConfig) -> RenderJob:
        """Validate inputs and launch a background FFmpeg render thread."""
        ensure_directories()
        ffmpeg_bin = detect_ffmpeg_binary()
        if not ffmpeg_bin:
            raise RuntimeError(
                "Không tìm thấy FFmpeg trên hệ thống. Vui lòng cài đặt FFmpeg hoặc `pip install imageio-ffmpeg`."
            )

        with self._lock:
            if self._current_job.status == RenderStatus.RUNNING:
                raise RuntimeError("Đang có một tiến trình xuất video khác đang chạy. Vui lòng chờ hoặc hủy trước.")

        all_tracks = media_service.scan_audio_tracks(ffmpeg_bin)
        track_map = {t.id: t for t in all_tracks}
        if config.track_ids:
            ordered_tracks = [track_map[tid] for tid in config.track_ids if tid in track_map]
        else:
            ordered_tracks = all_tracks

        if not ordered_tracks:
            raise ValueError("Danh sách bài hát đang trống. Hãy chọn ít nhất 1 bài hát.")

        selected_video = None
        selected_image = None
        bg_asset_id = ""
        bg_filename = ""

        if config.background_type == BackgroundType.IMAGE:
            if not config.image_id:
                raise ValueError("Vui lòng chọn một ảnh tĩnh làm hình nền.")
            all_images = media_service.scan_image_assets(ffmpeg_bin)
            selected_image = next((img for img in all_images if img.id == config.image_id), None)
            if not selected_image:
                raise ValueError(f"Không tìm thấy ảnh tĩnh '{config.image_id}'.")
            bg_asset_id = selected_image.id
            bg_filename = selected_image.filename
            summary = media_service.build_playlist_summary(
                ordered_tracks,
                selected_image=selected_image,
                background_type="image",
            )
            init_note = f"ảnh tĩnh '{bg_filename}'"
            effective_video_mode = VideoMode.REENCODE
        else:
            if not config.video_id:
                raise ValueError("Vui lòng chọn một video loop làm hình nền.")
            all_videos = media_service.scan_video_assets(ffmpeg_bin)
            selected_video = next((v for v in all_videos if v.id == config.video_id), None)
            if not selected_video:
                raise ValueError(f"Không tìm thấy video loop '{config.video_id}'.")
            if selected_video.duration_seconds <= 0:
                raise ValueError(f"Không thể đọc thời lượng của video '{selected_video.filename}'.")
            bg_asset_id = selected_video.id
            bg_filename = selected_video.filename
            summary = media_service.build_playlist_summary(
                ordered_tracks,
                selected_video=selected_video,
                background_type="video",
            )
            init_note = f"loop {summary.loop_count} lần video '{bg_filename}'"
            effective_video_mode = config.video_mode

        if summary.total_duration_seconds <= 0:
            raise ValueError("Tổng thời lượng các bài hát bằng 0.")

        clean_output_name = sanitize_filename(config.output_filename)
        if not clean_output_name.lower().endswith(".mp4"):
            clean_output_name += ".mp4"

        if clean_output_name == DEFAULT_OUTPUT_FILENAME:
            chapters_name = DEFAULT_CHAPTERS_FILENAME
        else:
            chapters_name = f"{Path(clean_output_name).stem}_timestamps.txt"

        job_id = uuid.uuid4().hex[:8]
        new_job = RenderJob(
            job_id=job_id,
            status=RenderStatus.RUNNING,
            progress_percent=0.0,
            processed_seconds=0.0,
            total_seconds=summary.total_duration_seconds,
            processed_hms="00:00:00",
            total_hms=summary.total_duration_hms,
            speed_x=0.0,
            eta_display="Đang khởi tạo...",
            elapsed_seconds=0.0,
            elapsed_display="0s",
            loop_count=summary.loop_count,
            track_count=len(ordered_tracks),
            background_type=config.background_type,
            background_filename=bg_filename,
            video_filename=bg_filename,
            output_filename=clean_output_name,
            chapters_filename=chapters_name,
            video_mode=effective_video_mode,
            audio_bitrate=config.audio_bitrate,
            started_at=datetime.now(),
            logs=[
                f"[{datetime.now().strftime('%H:%M:%S')}] Khởi tạo job #{job_id}: "
                f"{len(ordered_tracks)} bài hát ({summary.total_duration_hms}), {init_note}."
            ],
        )

        with self._lock:
            self._current_job = new_job
            self._cancel_requested = False
            self._active_process = None

        worker = threading.Thread(
            target=self._run_ffmpeg_worker,
            args=(ffmpeg_bin, config.background_type, bg_asset_id, [t.id for t in ordered_tracks], summary.chapters_text, config, clean_output_name, chapters_name),
            daemon=True,
        )
        worker.start()

        return self.get_current_job()

    def _run_ffmpeg_worker(
        self,
        ffmpeg_bin: str,
        background_type: BackgroundType,
        bg_asset_id: str,
        track_ids: List[str],
        chapters_text: str,
        config: RenderConfig,
        output_filename: str,
        chapters_filename: str,
    ) -> None:
        concat_list_file = OUTPUT_DIR / f"audio_concat_{self._current_job.job_id}.txt"
        output_path = OUTPUT_DIR / output_filename
        chapters_path = OUTPUT_DIR / chapters_filename

        try:
            chapters_path.write_text(chapters_text + "\n", encoding="utf-8")
            self._append_log(f"Đã xuất file YouTube Chapters: {chapters_filename}")

            with open(concat_list_file, "w", encoding="utf-8") as f:
                for tid in track_ids:
                    track_path = safe_resolve_under(MUSIC_DIR, tid)
                    escaped = str(track_path.resolve()).replace("'", "'\\''")
                    f.write(f"file '{escaped}'\n")

            total_dur = self._current_job.total_seconds
            loop_count = self._current_job.loop_count

            if background_type == BackgroundType.IMAGE:
                image_path = safe_resolve_under(IMAGE_DIR, bg_asset_id)
                input_args = ["-loop", "1", "-framerate", "1", "-i", str(image_path.resolve())]
                v_codec = [
                    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
                    "-c:v", "libx264",
                    "-tune", "stillimage",
                    "-preset", "veryfast",
                    "-crf", "22",
                    "-pix_fmt", "yuv420p",
                ]
                mode_label = "Static Image (H.264 Still Image)"
            else:
                video_path = safe_resolve_under(VIDEO_DIR, bg_asset_id)
                input_args = ["-stream_loop", str(loop_count), "-i", str(video_path.resolve())]
                if config.video_mode == VideoMode.COPY:
                    v_codec = ["-c:v", "copy"]
                    mode_label = "Stream Copy (Lossless 100%)"
                else:
                    v_codec = [
                        "-c:v", "libx264",
                        "-preset", "veryfast",
                        "-crf", "22",
                        "-pix_fmt", "yuv420p",
                    ]
                    mode_label = "H.264 Re-encode (CRF 22)"

            cmd = [
                ffmpeg_bin,
                "-y",
                *input_args,
                "-f", "concat",
                "-safe", "0",
                "-i", str(concat_list_file.resolve()),
                "-t", f"{total_dur:.3f}",
                "-map", "0:v:0",
                "-map", "1:a:0",
                *v_codec,
                "-c:a", "aac",
                "-b:a", config.audio_bitrate,
                "-movflags", "+faststart",
                str(output_path.resolve()),
            ]

            self._append_log(f"Chế độ video: {mode_label} | Audio: AAC {config.audio_bitrate}")
            self._append_log("Đang chạy FFmpeg...")

            start_t = time.time()
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
            )

            with self._lock:
                self._active_process = proc

            buffer = ""
            while True:
                chunk = proc.stdout.read(256) if proc.stdout else ""
                if not chunk and proc.poll() is not None:
                    break
                if not chunk:
                    time.sleep(0.05)
                    continue

                buffer += chunk
                lines = re.split(r"[\r\n]+", buffer)
                buffer = lines.pop() if lines else ""

                for line in lines:
                    self._parse_ffmpeg_line(line, total_dur, start_t)

            if buffer:
                self._parse_ffmpeg_line(buffer, total_dur, start_t)

            return_code = proc.wait()
            elapsed = time.time() - start_t

            with self._lock:
                self._active_process = None
                if self._cancel_requested:
                    self._current_job.status = RenderStatus.CANCELLED
                    self._current_job.finished_at = datetime.now()
                    self._current_job.eta_display = "Đã hủy"
                    self._current_job.logs.append("Tiến trình xuất video đã bị hủy bởi người dùng.")
                    if output_path.exists():
                        try:
                            output_path.unlink()
                        except OSError:
                            pass
                elif return_code == 0 and output_path.exists():
                    size_bytes = output_path.stat().st_size
                    self._current_job.status = RenderStatus.COMPLETED
                    self._current_job.progress_percent = 100.0
                    self._current_job.processed_seconds = total_dur
                    self._current_job.processed_hms = format_time_hms(total_dur)
                    self._current_job.elapsed_seconds = round(elapsed, 1)
                    self._current_job.elapsed_display = self._format_elapsed(elapsed)
                    self._current_job.eta_display = "0s"
                    self._current_job.output_size_display = format_bytes(size_bytes)
                    self._current_job.finished_at = datetime.now()
                    self._current_job.logs.append(
                        f"Hoàn tất thành công trong {self._current_job.elapsed_display}! "
                        f"Dung lượng: {self._current_job.output_size_display}"
                    )
                else:
                    self._current_job.status = RenderStatus.FAILED
                    self._current_job.finished_at = datetime.now()
                    self._current_job.error_message = f"FFmpeg kết thúc với mã lỗi {return_code}."
                    self._current_job.logs.append(f"LỖI: {self._current_job.error_message}")

        except Exception as exc:
            with self._lock:
                self._active_process = None
                self._current_job.status = RenderStatus.FAILED
                self._current_job.finished_at = datetime.now()
                self._current_job.error_message = str(exc)
                self._current_job.logs.append(f"LỖI HỆ THỐNG: {exc}")
        finally:
            if concat_list_file.exists():
                try:
                    concat_list_file.unlink()
                except OSError:
                    pass

    def _parse_ffmpeg_line(self, line: str, total_dur: float, start_t: float) -> None:
        text = line.strip()
        if not text:
            return

        time_match = re.search(r"time=(\d+):(\d+):(\d+\.?\d*)", text)
        speed_match = re.search(r"speed=\s*([\d.]+)x", text)

        if time_match or speed_match:
            now = time.time()
            elapsed = now - start_t
            with self._lock:
                if time_match:
                    h = int(time_match.group(1))
                    m = int(time_match.group(2))
                    s = float(time_match.group(3))
                    cur_sec = h * 3600 + m * 60 + s
                    self._current_job.processed_seconds = round(cur_sec, 2)
                    self._current_job.processed_hms = format_time_hms(cur_sec)
                    if total_dur > 0:
                        pct = min(99.9, max(0.0, (cur_sec / total_dur) * 100.0))
                        self._current_job.progress_percent = round(pct, 1)

                if speed_match:
                    try:
                        self._current_job.speed_x = round(float(speed_match.group(1)), 1)
                    except ValueError:
                        pass

                self._current_job.elapsed_seconds = round(elapsed, 1)
                self._current_job.elapsed_display = self._format_elapsed(elapsed)

                spd = self._current_job.speed_x
                cur = self._current_job.processed_seconds
                if spd > 0.05 and cur < total_dur:
                    rem = (total_dur - cur) / spd
                    self._current_job.eta_display = self._format_elapsed(rem)
                elif cur >= total_dur:
                    self._current_job.eta_display = "Đang hoàn tất..."
        else:
            # Keep meaningful FFmpeg status/error lines in console logs
            if any(k in text.lower() for k in ("error", "invalid", "stream #", "output #", "duration", "muxing")):
                self._append_log(text)

    @staticmethod
    def _format_elapsed(seconds: float) -> str:
        s = max(0, int(seconds))
        if s < 60:
            return f"{s}s"
        m = s // 60
        rem = s % 60
        if m < 60:
            return f"{m}m {rem:02d}s"
        h = m // 60
        m = m % 60
        return f"{h}h {m:02d}m"

    def cancel_render(self) -> RenderJob:
        """Terminate the running FFmpeg subprocess if one is active."""
        with self._lock:
            if self._current_job.status != RenderStatus.RUNNING or self._active_process is None:
                return self._current_job.model_copy(deep=True)
            self._cancel_requested = True
            proc = self._active_process

        try:
            proc.terminate()
        except Exception:
            pass

        return self.get_current_job()

    def list_outputs(self) -> List[OutputFileItem]:
        """List generated MP4 videos and chapter text files from outputs/ (and root legacy outputs)."""
        ensure_directories()
        ffmpeg_bin = detect_ffmpeg_binary()
        items: List[OutputFileItem] = []

        candidates: List[tuple[Path, str]] = []
        for path in OUTPUT_DIR.iterdir():
            if path.is_file() and path.suffix.lower() in {".mp4", ".txt"} and not path.name.startswith("audio_concat_"):
                candidates.append((path, path.name))

        # Include legacy root CLI outputs if present
        for legacy_name in (DEFAULT_OUTPUT_FILENAME, DEFAULT_CHAPTERS_FILENAME):
            legacy_path = BASE_DIR / legacy_name
            if legacy_path.is_file() and not (OUTPUT_DIR / legacy_name).exists():
                candidates.append((legacy_path, f"root/{legacy_name}"))

        candidates.sort(key=lambda pair: pair[0].stat().st_mtime, reverse=True)

        for path, rel_id in candidates:
            stat = path.stat()
            is_video = path.suffix.lower() == ".mp4"
            duration_hms = None
            if is_video and ffmpeg_bin:
                dur, _, _ = media_service.probe_media(path, ffmpeg_bin)
                if dur > 0:
                    duration_hms = format_time_hms(dur)

            encoded = urllib.parse.quote(rel_id, safe="")
            items.append(
                OutputFileItem(
                    filename=path.name,
                    relative_path=rel_id,
                    file_type="video" if is_video else "chapters",
                    size_bytes=stat.st_size,
                    size_display=format_bytes(stat.st_size),
                    modified_at=datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
                    duration_hms=duration_hms,
                    download_url=f"/api/render/outputs/download?file_id={encoded}",
                    preview_url=f"/api/render/outputs/stream?file_id={encoded}" if is_video else None,
                )
            )
        return items

    def resolve_output_path(self, file_id: str) -> Path:
        """Resolve an output file safely from OUTPUT_DIR or legacy root outputs."""
        if file_id.startswith("root/"):
            name = file_id.removeprefix("root/")
            if name not in {DEFAULT_OUTPUT_FILENAME, DEFAULT_CHAPTERS_FILENAME}:
                raise ValueError("Truy cập tệp không hợp lệ.")
            path = (BASE_DIR / name).resolve()
        else:
            path = safe_resolve_under(OUTPUT_DIR, file_id)

        if not path.is_file():
            raise FileNotFoundError("Không tìm thấy tệp kết quả.")
        return path

    def delete_output(self, file_id: str) -> str:
        """Delete an output file safely."""
        path = self.resolve_output_path(file_id)
        name = path.name
        path.unlink()
        return name


render_service = RenderService()
