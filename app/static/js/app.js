/**
 * Make Playlist Frontend Controller (MVC View Helper)
 * Handles toast notifications, live playlist recalculation, SSE render tracking,
 * drag-and-drop uploads, and output previews.
 */

(function () {
  "use strict";

  // --- Toast Helper ---
  window.showToast = function (message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const colors = {
      success: "border-emerald-500/40 bg-emerald-950/90 text-emerald-100",
      error: "border-rose-500/40 bg-rose-950/90 text-rose-100",
      warning: "border-amber-500/40 bg-amber-950/90 text-amber-100",
      info: "border-indigo-500/40 bg-indigo-950/90 text-indigo-100",
    };

    const toast = document.createElement("div");
    toast.className =
      "pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-md transition-all duration-300 " +
      (colors[type] || colors.info);
    toast.innerHTML = `<span class="flex-1">${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("opacity-0", "translate-y-2");
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  };

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  // --- Copy text helper ---
  window.copyTextToClipboard = async function (text, successMsg = "Đã sao chép vào clipboard!") {
    try {
      await navigator.clipboard.writeText(text);
      window.showToast(successMsg, "success");
    } catch {
      window.showToast("Không thể sao chép tự động. Hãy bôi đen và Ctrl+C.", "warning");
    }
  };

  // --- Dashboard Controller Logic ---
  const dashboardRoot = document.getElementById("dashboard-root");
  if (dashboardRoot) {
    initDashboard();
  }

  function initDashboard() {
    const videoSelect = document.getElementById("video-select");
    const videoPreview = document.getElementById("video-preview-player");
    const videoMeta = document.getElementById("video-meta-info");
    const imageSelect = document.getElementById("image-select");
    const imagePreview = document.getElementById("image-preview-player");
    const imageMeta = document.getElementById("image-meta-info");

    const tabBgVideo = document.getElementById("tab-bg-video");
    const tabBgImage = document.getElementById("tab-bg-image");
    const panelBgVideo = document.getElementById("bg-panel-video");
    const panelBgImage = document.getElementById("bg-panel-image");
    const videoModeGroup = document.getElementById("video-mode-group");
    const imageModeNotice = document.getElementById("image-mode-notice");

    const trackListBody = document.getElementById("track-list-body");
    const chaptersTextarea = document.getElementById("chapters-preview-text");

    const kpiTracks = document.getElementById("kpi-track-count");
    const kpiDuration = document.getElementById("kpi-total-duration");
    const kpiHours = document.getElementById("kpi-total-hours");
    const kpiBgLabel = document.getElementById("kpi-bg-label");
    const kpiLoops = document.getElementById("kpi-loop-count");
    const kpiBgSub = document.getElementById("kpi-bg-sub");
    const kpiStatus = document.getElementById("kpi-render-status");
    const kpiRenderSub = document.getElementById("kpi-render-sub");

    let currentBgType = dashboardRoot.dataset.defaultBg === "image" ? "image" : "video";

    const btnStartRender = document.getElementById("btn-start-render");
    const btnCancelRender = document.getElementById("btn-cancel-render");
    const btnSelectAll = document.getElementById("btn-select-all");
    const btnDeselectAll = document.getElementById("btn-deselect-all");
    const btnResetSort = document.getElementById("btn-reset-sort");
    const btnCopyChapters = document.getElementById("btn-copy-chapters");

    const audioPreviewBar = document.getElementById("audio-preview-bar");
    const audioPreviewPlayer = document.getElementById("audio-preview-player");
    const audioPreviewTitle = document.getElementById("audio-preview-title");
    const btnCloseAudioBar = document.getElementById("btn-close-audio-bar");

    let activeEventSource = null;
    const initialRows = trackListBody ? Array.from(trackListBody.querySelectorAll("tr[data-track-id]")) : [];

    function getSelectedTrackIds() {
      if (!trackListBody) return [];
      const rows = Array.from(trackListBody.querySelectorAll("tr[data-track-id]"));
      return rows
        .filter((row) => row.querySelector(".track-checkbox")?.checked)
        .map((row) => row.dataset.trackId);
    }

    function renumberRows() {
      if (!trackListBody) return;
      const rows = Array.from(trackListBody.querySelectorAll("tr[data-track-id]"));
      rows.forEach((row, idx) => {
        const numCell = row.querySelector(".track-order-num");
        if (numCell) numCell.textContent = String(idx + 1);
      });
    }

    async function refreshSummary() {
      const videoId = videoSelect ? videoSelect.value : null;
      const imageId = imageSelect ? imageSelect.value : null;
      const trackIds = getSelectedTrackIds();

      try {
        const res = await fetch("/api/media/chapters/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            background_type: currentBgType,
            video_id: videoId || null,
            image_id: imageId || null,
            track_ids: trackIds,
          }),
        });
        if (!res.ok) return;
        const summary = await res.json();

        if (kpiTracks) kpiTracks.textContent = summary.track_count;
        if (kpiDuration) kpiDuration.textContent = summary.total_duration_hms;
        if (kpiHours) kpiHours.textContent = `~${summary.total_duration_hours} giờ (${summary.total_audio_size_display})`;

        if (currentBgType === "image") {
          if (kpiBgLabel) kpiBgLabel.textContent = "Hình nền Ảnh Tĩnh";
          if (kpiLoops) kpiLoops.textContent = "Ảnh Tĩnh";
          if (kpiBgSub) {
            kpiBgSub.textContent = summary.selected_image
              ? `${summary.selected_image.resolution || "Still Image"} · H.264 Still`
              : "Chưa có ảnh tĩnh";
          }
          if (kpiRenderSub) kpiRenderSub.textContent = "H.264 Still Image · AAC 320k";
        } else {
          if (kpiBgLabel) kpiBgLabel.textContent = "Số vòng lặp Video";
          if (kpiLoops) kpiLoops.textContent = `${summary.loop_count} lần`;
          if (kpiBgSub) {
            kpiBgSub.textContent = summary.selected_video
              ? `Video gốc: ${summary.selected_video.duration_seconds}s / vòng`
              : "Chưa có video loop";
          }
          if (kpiRenderSub) kpiRenderSub.textContent = "Stream Copy không nén · AAC 320k";
        }

        if (chaptersTextarea) {
          chaptersTextarea.value = summary.chapters_text || "Chưa có bài hát nào được chọn.";
        }
      } catch (err) {
        console.error("Failed to refresh summary:", err);
      }
    }

    function switchBackgroundTab(bgType) {
      currentBgType = bgType === "image" ? "image" : "video";
      const isImage = currentBgType === "image";

      if (tabBgVideo) {
        tabBgVideo.className = `rounded-lg px-3 py-1.5 text-xs font-semibold transition ${!isImage ? "bg-indigo-600 text-white shadow" : "text-slate-400 hover:text-white"}`;
      }
      if (tabBgImage) {
        tabBgImage.className = `rounded-lg px-3 py-1.5 text-xs font-semibold transition ${isImage ? "bg-indigo-600 text-white shadow" : "text-slate-400 hover:text-white"}`;
      }
      if (panelBgVideo) panelBgVideo.classList.toggle("hidden", isImage);
      if (panelBgImage) panelBgImage.classList.toggle("hidden", !isImage);
      if (videoModeGroup) videoModeGroup.classList.toggle("hidden", isImage);
      if (imageModeNotice) imageModeNotice.classList.toggle("hidden", !isImage);

      refreshSummary();
    }

    if (tabBgVideo) tabBgVideo.addEventListener("click", () => switchBackgroundTab("video"));
    if (tabBgImage) tabBgImage.addEventListener("click", () => switchBackgroundTab("image"));

    if (imageSelect) {
      imageSelect.addEventListener("change", () => {
        const opt = imageSelect.selectedOptions[0];
        if (opt && imagePreview) {
          const url = opt.dataset.previewUrl;
          if (url) {
            imagePreview.src = url;
          }
          if (imageMeta) {
            const res = opt.dataset.resolution || "N/A";
            const size = opt.dataset.size || "--";
            imageMeta.textContent = `${res} • ${size} • H.264 Still Image`;
          }
        }
        refreshSummary();
      });
    }

    if (videoSelect) {
      videoSelect.addEventListener("change", () => {
        const opt = videoSelect.selectedOptions[0];
        if (opt && videoPreview) {
          const url = opt.dataset.previewUrl;
          if (url) {
            videoPreview.src = url;
            videoPreview.load();
          }
          if (videoMeta) {
            const dur = opt.dataset.duration || "--";
            const res = opt.dataset.resolution || "N/A";
            const fps = opt.dataset.fps || "N/A";
            const size = opt.dataset.size || "--";
            videoMeta.textContent = `${res} • ${fps} • ${dur} • ${size}`;
          }
        }
        refreshSummary();
      });
    }

    if (trackListBody) {
      trackListBody.addEventListener("change", (e) => {
        if (e.target.classList.contains("track-checkbox")) {
          refreshSummary();
        }
      });

      trackListBody.addEventListener("click", (e) => {
        const upBtn = e.target.closest(".btn-move-up");
        const downBtn = e.target.closest(".btn-move-down");
        const playBtn = e.target.closest(".btn-play-track");

        if (upBtn) {
          const row = upBtn.closest("tr[data-track-id]");
          if (row && row.previousElementSibling) {
            trackListBody.insertBefore(row, row.previousElementSibling);
            renumberRows();
            refreshSummary();
          }
        } else if (downBtn) {
          const row = downBtn.closest("tr[data-track-id]");
          if (row && row.nextElementSibling) {
            trackListBody.insertBefore(row.nextElementSibling, row);
            renumberRows();
            refreshSummary();
          }
        } else if (playBtn) {
          const url = playBtn.dataset.previewUrl;
          const title = playBtn.dataset.title;
          if (audioPreviewPlayer && audioPreviewBar && url) {
            audioPreviewPlayer.src = url;
            audioPreviewTitle.textContent = title || "Audio Preview";
            audioPreviewBar.classList.remove("hidden");
            audioPreviewPlayer.play().catch(() => {});
          }
        }
      });
    }

    if (btnCloseAudioBar && audioPreviewBar && audioPreviewPlayer) {
      btnCloseAudioBar.addEventListener("click", () => {
        audioPreviewPlayer.pause();
        audioPreviewBar.classList.add("hidden");
      });
    }

    if (btnSelectAll && trackListBody) {
      btnSelectAll.addEventListener("click", () => {
        trackListBody.querySelectorAll(".track-checkbox").forEach((cb) => (cb.checked = true));
        refreshSummary();
      });
    }

    if (btnDeselectAll && trackListBody) {
      btnDeselectAll.addEventListener("click", () => {
        trackListBody.querySelectorAll(".track-checkbox").forEach((cb) => (cb.checked = false));
        refreshSummary();
      });
    }

    if (btnResetSort && trackListBody) {
      btnResetSort.addEventListener("click", () => {
        initialRows.forEach((row) => trackListBody.appendChild(row));
        renumberRows();
        refreshSummary();
        window.showToast("Đã khôi phục thứ tự Natural Sort.", "info");
      });
    }

    if (btnCopyChapters && chaptersTextarea) {
      btnCopyChapters.addEventListener("click", () => {
        window.copyTextToClipboard(chaptersTextarea.value, "Đã sao chép danh sách YouTube Chapters!");
      });
    }

    // --- Render Job UI Updater ---
    function updateRenderUI(job) {
      const badge = document.getElementById("render-status-badge");
      const progressBar = document.getElementById("render-progress-bar");
      const progressPct = document.getElementById("render-progress-pct");
      const processedText = document.getElementById("render-processed-text");
      const speedText = document.getElementById("render-speed-text");
      const etaText = document.getElementById("render-eta-text");
      const elapsedText = document.getElementById("render-elapsed-text");
      const logsBox = document.getElementById("render-logs-box");
      const completedBanner = document.getElementById("render-completed-banner");
      const errorBanner = document.getElementById("render-error-banner");
      const errorMsg = document.getElementById("render-error-msg");
      const downloadVideoLink = document.getElementById("render-download-video");
      const downloadChaptersLink = document.getElementById("render-download-chapters");

      const statusLabels = {
        idle: { text: "Sẵn sàng", cls: "bg-slate-800 text-slate-300 border-slate-700" },
        running: { text: "Đang Render...", cls: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40 animate-pulse" },
        completed: { text: "Hoàn tất", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" },
        failed: { text: "Thất bại", cls: "bg-rose-500/20 text-rose-300 border-rose-500/40" },
        cancelled: { text: "Đã hủy", cls: "bg-amber-500/20 text-amber-300 border-amber-500/40" },
      };

      const st = statusLabels[job.status] || statusLabels.idle;
      if (badge) {
        badge.textContent = st.text;
        badge.className = `inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${st.cls}`;
      }
      if (kpiStatus) kpiStatus.textContent = st.text;

      const pct = Number(job.progress_percent || 0).toFixed(1);
      if (progressBar) progressBar.style.width = `${pct}%`;
      if (progressPct) progressPct.textContent = `${pct}%`;
      if (processedText) processedText.textContent = `${job.processed_hms} / ${job.total_hms}`;
      if (speedText) speedText.textContent = `${job.speed_x}x`;
      if (etaText) etaText.textContent = job.eta_display || "--";
      if (elapsedText) elapsedText.textContent = job.elapsed_display || "0s";

      if (logsBox && Array.isArray(job.logs)) {
        logsBox.textContent = job.logs.join("\n") || "Chưa có log tiến trình...";
        logsBox.scrollTop = logsBox.scrollHeight;
      }

      const isRunning = job.status === "running";
      if (btnStartRender) {
        btnStartRender.disabled = isRunning;
        btnStartRender.classList.toggle("opacity-50", isRunning);
        btnStartRender.classList.toggle("cursor-not-allowed", isRunning);
      }
      if (btnCancelRender) {
        btnCancelRender.classList.toggle("hidden", !isRunning);
      }

      if (completedBanner) {
        if (job.status === "completed") {
          completedBanner.classList.remove("hidden");
          if (downloadVideoLink && job.output_filename) {
            downloadVideoLink.href = `/api/render/outputs/download?file_id=${encodeURIComponent(job.output_filename)}`;
          }
          if (downloadChaptersLink && job.chapters_filename) {
            downloadChaptersLink.href = `/api/render/outputs/download?file_id=${encodeURIComponent(job.chapters_filename)}`;
          }
        } else {
          completedBanner.classList.add("hidden");
        }
      }

      if (errorBanner) {
        if (job.status === "failed" && job.error_message) {
          errorBanner.classList.remove("hidden");
          if (errorMsg) errorMsg.textContent = job.error_message;
        } else {
          errorBanner.classList.add("hidden");
        }
      }
    }

    function connectRenderStream() {
      if (activeEventSource) {
        activeEventSource.close();
      }
      activeEventSource = new EventSource("/api/render/events");
      activeEventSource.onmessage = (event) => {
        try {
          const job = JSON.parse(event.data);
          updateRenderUI(job);
          if (job.status !== "running") {
            activeEventSource.close();
            activeEventSource = null;
            if (job.status === "completed") {
              window.showToast("Xuất video playlist hoàn tất 100%!", "success");
            } else if (job.status === "failed") {
              window.showToast("Xuất video gặp lỗi. Kiểm tra log.", "error");
            }
          }
        } catch (err) {
          console.error("SSE parse error:", err);
        }
      };
      activeEventSource.onerror = () => {
        if (activeEventSource) {
          activeEventSource.close();
          activeEventSource = null;
        }
      };
    }

    if (btnStartRender) {
      btnStartRender.addEventListener("click", async () => {
        const videoId = videoSelect ? videoSelect.value : "";
        const imageId = imageSelect ? imageSelect.value : "";
        const trackIds = getSelectedTrackIds();
        const videoMode = document.querySelector('input[name="video_mode"]:checked')?.value || "copy";
        const audioBitrate = document.getElementById("audio-bitrate")?.value || "320k";
        const outputFilename = document.getElementById("output-filename")?.value?.trim() || "final_playlist_video.mp4";

        if (currentBgType === "image" && !imageId) {
          window.showToast("Vui lòng chọn hoặc tải lên 1 ảnh tĩnh trước.", "warning");
          return;
        }
        if (currentBgType === "video" && !videoId) {
          window.showToast("Vui lòng chọn hoặc tải lên 1 video loop trước.", "warning");
          return;
        }
        if (trackIds.length === 0) {
          window.showToast("Vui lòng chọn ít nhất 1 bài hát trong danh sách.", "warning");
          return;
        }

        try {
          const res = await fetch("/api/render/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              background_type: currentBgType,
              video_id: currentBgType === "video" ? videoId : null,
              image_id: currentBgType === "image" ? imageId : null,
              track_ids: trackIds,
              video_mode: currentBgType === "image" ? "reencode" : videoMode,
              audio_bitrate: audioBitrate,
              output_filename: outputFilename,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            window.showToast(data.detail || "Không thể bắt đầu render.", "error");
            return;
          }
          updateRenderUI(data);
          connectRenderStream();
          window.showToast("Đã bắt đầu xuất video playlist!", "info");
        } catch (err) {
          window.showToast("Lỗi kết nối server khi bắt đầu render.", "error");
        }
      });
    }

    if (btnCancelRender) {
      btnCancelRender.addEventListener("click", async () => {
        try {
          const res = await fetch("/api/render/cancel", { method: "POST" });
          const data = await res.json();
          updateRenderUI(data);
          window.showToast("Đã gửi yêu cầu hủy tiến trình.", "warning");
        } catch {
          window.showToast("Không thể hủy tiến trình.", "error");
        }
      });
    }

    // Reconnect SSE automatically if a job was already running on page load
    if (dashboardRoot.dataset.initialStatus === "running") {
      connectRenderStream();
    }
  }

  // --- Media Library Page Logic ---
  const mediaPageRoot = document.getElementById("media-page-root");
  if (mediaPageRoot) {
    initMediaPage();
  }

  function initMediaPage() {
    setupUploadZone("audio-dropzone", "audio-file-input", "audio");
    setupUploadZone("video-dropzone", "video-file-input", "video");
    setupUploadZone("image-dropzone", "image-file-input", "image");

    document.addEventListener("click", async (e) => {
      const delBtn = e.target.closest(".btn-delete-media");
      if (!delBtn) return;

      const kind = delBtn.dataset.kind;
      const fileId = delBtn.dataset.fileId;
      const filename = delBtn.dataset.filename;

      if (!confirm(`Bạn có chắc muốn xóa "${filename}"?`)) return;

      try {
        const res = await fetch(`/api/media/${kind}?file_id=${encodeURIComponent(fileId)}`, {
          method: "DELETE",
        });
        const data = await res.json();
        if (!res.ok) {
          window.showToast(data.detail || "Xóa tệp thất bại.", "error");
          return;
        }
        window.showToast(data.message || "Đã xóa tệp.", "success");
        setTimeout(() => window.location.reload(), 500);
      } catch {
        window.showToast("Lỗi kết nối khi xóa tệp.", "error");
      }
    });
  }

  function formatBytesJS(bytes) {
    if (!bytes || bytes <= 0) return "0 B";
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    const mb = kb / 1024;
    if (mb < 1024) return `${mb.toFixed(2)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  }

  function setupUploadZone(zoneId, inputId, mediaKind) {
    const zone = document.getElementById(zoneId);
    const input = document.getElementById(inputId);
    if (!zone || !input) return;

    zone.addEventListener("click", (e) => {
      if (e.target.closest(".btn-cancel-upload") || zone.dataset.uploading === "1") return;
      input.click();
    });

    zone.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (zone.dataset.uploading === "1") return;
      zone.classList.add("border-indigo-400", "bg-indigo-500/10");
    });

    zone.addEventListener("dragleave", () => {
      zone.classList.remove("border-indigo-400", "bg-indigo-500/10");
    });

    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      zone.classList.remove("border-indigo-400", "bg-indigo-500/10");
      if (zone.dataset.uploading === "1") return;
      if (e.dataTransfer?.files?.length) {
        uploadFiles(e.dataTransfer.files, mediaKind, zone, input);
      }
    });

    input.addEventListener("change", () => {
      if (input.files?.length && zone.dataset.uploading !== "1") {
        uploadFiles(input.files, mediaKind, zone, input);
      }
    });
  }

  async function uploadFiles(fileList, mediaKind, zoneEl, inputEl) {
    const files = Array.from(fileList);
    if (!files.length) return;

    const totalSelectedBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);

    const label = zoneEl.querySelector(".upload-status-text");
    const panel = zoneEl.querySelector(".upload-progress-panel");
    const phaseEl = zoneEl.querySelector(".upload-phase");
    const fileLabelEl = zoneEl.querySelector(".upload-file-label");
    const pctEl = zoneEl.querySelector(".upload-pct");
    const barEl = zoneEl.querySelector(".upload-bar");
    const bytesEl = zoneEl.querySelector(".upload-bytes");
    const speedEl = zoneEl.querySelector(".upload-speed");
    const cancelBtn = zoneEl.querySelector(".btn-cancel-upload");

    const origText = label ? label.textContent : "";
    zoneEl.dataset.uploading = "1";
    if (label) label.textContent = `Đang tải lên ${files.length} tệp (${formatBytesJS(totalSelectedBytes)})...`;
    if (panel) panel.classList.remove("hidden");
    if (phaseEl) phaseEl.textContent = `Đang chuẩn bị (${files.length} tệp)...`;
    if (fileLabelEl) fileLabelEl.textContent = files[0]?.name || "";
    if (pctEl) pctEl.textContent = "0%";
    if (barEl) barEl.style.width = "0%";
    if (bytesEl) bytesEl.textContent = `0 B / ${formatBytesJS(totalSelectedBytes)}`;
    if (speedEl) speedEl.textContent = "-- MB/s";

    let activeXhr = null;
    let cancelled = false;
    let uploadedCount = 0;
    let completedBytes = 0;
    const batchStartTime = performance.now();

    function resetUploadState() {
      delete zoneEl.dataset.uploading;
      if (label) label.textContent = origText;
      if (panel) panel.classList.add("hidden");
      if (fileLabelEl) fileLabelEl.textContent = "";
      if (inputEl) inputEl.value = "";
    }

    if (cancelBtn) {
      cancelBtn.onclick = (e) => {
        e.stopPropagation();
        cancelled = true;
        if (activeXhr) activeXhr.abort();
      };
    }

    function uploadSingleFile(file, index) {
      return new Promise((resolve, reject) => {
        const formData = new FormData();
        formData.append("files", file);

        const xhr = new XMLHttpRequest();
        activeXhr = xhr;

        if (phaseEl) phaseEl.textContent = `Đang tải tệp ${index + 1} / ${files.length}...`;
        if (fileLabelEl) fileLabelEl.textContent = file.name;

        xhr.upload.addEventListener("progress", (e) => {
          const loadedInFile = e.lengthComputable ? Math.min(e.loaded, file.size || e.loaded) : 0;
          const totalOverall = totalSelectedBytes > 0 ? totalSelectedBytes : Math.max(1, e.total || 1);
          const overallLoaded = Math.min(totalOverall, completedBytes + loadedInFile);
          const pct = Math.min(100, (overallLoaded / totalOverall) * 100);
          const elapsedSec = Math.max(0.05, (performance.now() - batchStartTime) / 1000);
          const mbps = overallLoaded / (1024 * 1024) / elapsedSec;

          if (pctEl) pctEl.textContent = `${pct.toFixed(1)}%`;
          if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
          if (bytesEl) bytesEl.textContent = `${formatBytesJS(overallLoaded)} / ${formatBytesJS(totalOverall)}`;
          if (speedEl) speedEl.textContent = `${mbps.toFixed(1)} MB/s`;
        });

        xhr.addEventListener("load", () => {
          let data = {};
          try {
            data = JSON.parse(xhr.responseText || "{}");
          } catch {
            data = {};
          }
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.detail || `Lỗi upload tệp "${file.name}".`));
          }
        });

        xhr.addEventListener("error", () => reject(new Error(`Lỗi mạng khi tải "${file.name}".`)));
        xhr.addEventListener("abort", () => reject(new Error("__ABORTED__")));

        xhr.open("POST", `/api/media/upload/${mediaKind}`);
        xhr.send(formData);
      });
    }

    try {
      for (let i = 0; i < files.length; i += 1) {
        if (cancelled) break;
        const file = files[i];
        await uploadSingleFile(file, i);
        uploadedCount += 1;
        completedBytes += file.size || 0;

        const pct = totalSelectedBytes > 0 ? Math.min(100, (completedBytes / totalSelectedBytes) * 100) : ((i + 1) / files.length) * 100;
        const elapsedSec = Math.max(0.05, (performance.now() - batchStartTime) / 1000);
        const mbps = completedBytes / (1024 * 1024) / elapsedSec;

        if (pctEl) pctEl.textContent = `${pct.toFixed(1)}%`;
        if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
        if (bytesEl) bytesEl.textContent = `${formatBytesJS(completedBytes)} / ${formatBytesJS(totalSelectedBytes)}`;
        if (speedEl) speedEl.textContent = `${mbps.toFixed(1)} MB/s`;
      }

      if (cancelled) {
        window.showToast(
          uploadedCount > 0
            ? `Đã hủy. Đã lưu ${uploadedCount}/${files.length} tệp trước đó.`
            : "Đã hủy tải tệp lên.",
          "warning"
        );
        if (uploadedCount > 0) {
          setTimeout(() => window.location.reload(), 700);
        } else {
          resetUploadState();
        }
        return;
      }

      if (pctEl) pctEl.textContent = "100%";
      if (barEl) barEl.style.width = "100%";
      if (phaseEl) phaseEl.textContent = `Hoàn tất ${uploadedCount} / ${files.length} tệp!`;
      window.showToast(`Đã tải lên ${uploadedCount} tệp vào /${mediaKind === "audio" ? "music" : mediaKind} thành công!`, "success");
      setTimeout(() => window.location.reload(), 700);
    } catch (err) {
      if (err && err.message === "__ABORTED__") {
        window.showToast(
          uploadedCount > 0
            ? `Đã hủy. Đã lưu ${uploadedCount}/${files.length} tệp trước đó.`
            : "Đã hủy tải tệp lên.",
          "warning"
        );
        if (uploadedCount > 0) {
          setTimeout(() => window.location.reload(), 700);
        } else {
          resetUploadState();
        }
      } else {
        window.showToast((err && err.message) || "Tải lên thất bại.", "error");
        if (uploadedCount > 0) {
          setTimeout(() => window.location.reload(), 900);
        } else {
          resetUploadState();
        }
      }
    }
  }

  // --- Outputs Page Logic ---
  const outputsPageRoot = document.getElementById("outputs-page-root");
  if (outputsPageRoot) {
    initOutputsPage();
  }

  function initOutputsPage() {
    const modal = document.getElementById("chapters-modal");
    const modalContent = document.getElementById("chapters-modal-content");
    const modalTitle = document.getElementById("chapters-modal-title");
    const btnCloseModal = document.getElementById("btn-close-chapters-modal");
    const btnCopyModal = document.getElementById("btn-copy-modal-chapters");

    const videoModal = document.getElementById("video-modal");
    const videoModalPlayer = document.getElementById("video-modal-player");
    const videoModalTitle = document.getElementById("video-modal-title");
    const btnCloseVideoModal = document.getElementById("btn-close-video-modal");

    document.addEventListener("click", async (e) => {
      const viewTxtBtn = e.target.closest(".btn-view-chapters");
      const previewVidBtn = e.target.closest(".btn-preview-output-video");
      const delOutBtn = e.target.closest(".btn-delete-output");

      if (viewTxtBtn && modal) {
        const fileId = viewTxtBtn.dataset.fileId;
        try {
          const res = await fetch(`/api/render/outputs/text?file_id=${encodeURIComponent(fileId)}`);
          const txt = await res.text();
          if (modalTitle) modalTitle.textContent = viewTxtBtn.dataset.filename || "YouTube Chapters";
          if (modalContent) modalContent.value = txt;
          modal.classList.remove("hidden");
        } catch {
          window.showToast("Không thể đọc file Chapters.", "error");
        }
      } else if (previewVidBtn && videoModal && videoModalPlayer) {
        const url = previewVidBtn.dataset.streamUrl;
        if (videoModalTitle) videoModalTitle.textContent = previewVidBtn.dataset.filename || "Video Preview";
        videoModalPlayer.src = url;
        videoModal.classList.remove("hidden");
        videoModalPlayer.play().catch(() => {});
      } else if (delOutBtn) {
        const fileId = delOutBtn.dataset.fileId;
        const filename = delOutBtn.dataset.filename;
        if (!confirm(`Xóa tệp kết quả "${filename}"?`)) return;

        try {
          const res = await fetch(`/api/render/outputs?file_id=${encodeURIComponent(fileId)}`, {
            method: "DELETE",
          });
          const data = await res.json();
          if (!res.ok) {
            window.showToast(data.detail || "Không thể xóa tệp.", "error");
            return;
          }
          window.showToast(data.message || "Đã xóa tệp.", "success");
          setTimeout(() => window.location.reload(), 500);
        } catch {
          window.showToast("Lỗi khi xóa tệp.", "error");
        }
      }
    });

    if (btnCloseModal && modal) {
      btnCloseModal.addEventListener("click", () => modal.classList.add("hidden"));
    }
    if (btnCopyModal && modalContent) {
      btnCopyModal.addEventListener("click", () => {
        window.copyTextToClipboard(modalContent.value, "Đã sao chép YouTube Chapters!");
      });
    }
    if (btnCloseVideoModal && videoModal && videoModalPlayer) {
      btnCloseVideoModal.addEventListener("click", () => {
        videoModalPlayer.pause();
        videoModalPlayer.removeAttribute("src");
        videoModal.classList.add("hidden");
      });
    }
  }
})();
