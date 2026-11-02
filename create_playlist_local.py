"""
TUNE_LOOP - Local Video Playlist Generator
Ghép toàn bộ nhạc trong thư mục 'music' với video loop 12s trong thư mục 'video'
sao cho độ dài video bằng chính xác 100% tổng độ dài các bài hát.
"""

import os
import re
import sys
import time
import shutil
import subprocess
from pathlib import Path

def get_ffmpeg():
    if shutil.which("ffmpeg"):
        return "ffmpeg", "ffprobe"
    try:
        import imageio_ffmpeg
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        return ffmpeg_exe, "ffprobe"
    except ImportError:
        pass
    print("❌ Lỗi: Không tìm thấy ffmpeg trên máy của bạn!")
    print("Vui lòng cài đặt ffmpeg hoặc chạy: pip install imageio-ffmpeg")
    sys.exit(1)

FFMPEG_BIN, FFPROBE_BIN = get_ffmpeg()

def natural_sort_key(s):
    return [int(text) if text.isdigit() else text.lower() for text in re.split(r'(\d+)', str(s))]

def get_audio_duration_wave(p):
    import wave
    try:
        with wave.open(str(p), 'rb') as w:
            return w.getnframes() / w.getframerate()
    except Exception:
        return None

def get_media_duration(file_path):
    p = Path(file_path)
    if not p.is_file():
        raise ValueError(f"Đường dẫn '{file_path}' không phải là file hợp lệ!")

    if p.suffix.lower() == '.wav':
        dur = get_audio_duration_wave(p)
        if dur is not None:
            return dur

    cmd = [
        FFMPEG_BIN, "-i", str(p.resolve())
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.?\d*)", res.stderr)
    if m:
        hours, mins, secs = float(m.group(1)), float(m.group(2)), float(m.group(3))
        return hours * 3600 + mins * 60 + secs
    return 0.0

def format_time_hms(seconds):
    s = int(round(seconds))
    h = s // 3600
    m = (s % 3600) // 60
    sec = s % 60
    return f"{h:02d}:{m:02d}:{sec:02d}"

def format_youtube_chapter(seconds, total_duration):
    s = int(round(seconds))
    h = s // 3600
    m = (s % 3600) // 60
    sec = s % 60
    if total_duration >= 3600:
        return f"{h}:{m:02d}:{sec:02d}"
    return f"{m:02d}:{sec:02d}"

def main():
    base_dir = Path(__file__).resolve().parent
    music_dir = base_dir / "music"
    video_dir = base_dir / "video"
    output_video = base_dir / "final_playlist_video.mp4"
    tracklist_file = base_dir / "youtube_timestamps.txt"

    audio_exts = {'.wav', '.mp3', '.flac', '.aac', '.ogg', '.m4a'}
    video_exts = {'.mp4', '.mkv', '.mov', '.webm', '.avi'}

    # Quét nhạc
    audio_files = sorted([p for p in music_dir.rglob("*") if p.is_file() and p.suffix.lower() in audio_exts], key=natural_sort_key)
    video_files = [p for p in video_dir.rglob("*") if p.is_file() and p.suffix.lower() in video_exts and "output" not in p.name.lower()]

    if not audio_files:
        print("❌ Không tìm thấy bài hát nào trong thư mục music!")
        return
    if not video_files:
        print("❌ Không tìm thấy video loop nào trong thư mục video!")
        return

    video_file = video_files[0]
    print(f"🎬 Video loop: {video_file.name}")
    print(f"🎵 Số lượng bài hát: {len(audio_files)} bài")

    # Tính toán thời lượng
    total_audio_duration = 0.0
    raw_track_list = []

    print("⏳ Đang quét thời lượng từng bài...")
    for af in audio_files:
        dur = get_media_duration(af)
        raw_track_list.append((af.stem, dur))
        total_audio_duration += dur

    video_dur = get_media_duration(video_file)
    if video_dur <= 0:
        print(f"❌ Không thể đọc thời lượng của video {video_file}!")
        return

    loop_count = int(total_audio_duration // video_dur) + 2

    print(f"⏱️ Video loop gốc: {video_dur:.2f}s")
    print(f"⏱️ Tổng thời lượng playlist: {format_time_hms(total_audio_duration)} ({total_audio_duration:.2f}s ~ {total_audio_duration/3600:.2f}h)")
    print(f"🔁 Số vòng lặp video: {loop_count} lần")

    # Lưu tracklist chuẩn YouTube
    chapter_lines = []
    current_time = 0.0
    for title, dur in raw_track_list:
        yt_timestamp = format_youtube_chapter(current_time, total_audio_duration)
        chapter_lines.append(f"{yt_timestamp} - {title}")
        current_time += dur

    with open(tracklist_file, "w", encoding="utf-8") as f:
        f.write("\n".join(chapter_lines) + "\n")
    print(f"📝 Đã tạo file mốc thời gian YouTube Chapters: {tracklist_file.name}")

    # Tạo danh sách ghép
    concat_list = base_dir / "audio_concat_list.txt"
    with open(concat_list, "w", encoding="utf-8") as f:
        for af in audio_files:
            p_str = str(af.resolve()).replace('\\', '/')
            f.write(f"file '{p_str}'\n")

    cmd = [
        FFMPEG_BIN,
        "-y",
        "-stream_loop", str(loop_count),
        "-i", str(video_file.resolve()),
        "-f", "concat",
        "-safe", "0",
        "-i", str(concat_list.resolve()),
        "-t", f"{total_audio_duration:.3f}",
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-c:v", "copy",
        "-c:a", "aac",
        "-b:a", "320k",
        "-movflags", "+faststart",
        str(output_video.resolve())
    ]

    print("\n🚀 Đang tiến hành xuất video (Stream Copy)...")
    start_t = time.time()
    res = subprocess.run(cmd)
    elapsed = time.time() - start_t

    if concat_list.exists():
        concat_list.unlink()

    if res.returncode == 0:
        print("\n" + "=" * 60)
        print(f"🎉 XUẤT VIDEO THÀNH CÔNG trong {elapsed:.1f} giây ({elapsed/60:.2f} phút)!")
        print(f"📁 Video: {output_video}")
        print(f"💾 Kích thước: {output_video.stat().st_size / (1024*1024):.2f} MB")
    else:
        print(f"❌ Có lỗi khi chạy FFmpeg! Mã lỗi: {res.returncode}")

if __name__ == "__main__":
    main()
