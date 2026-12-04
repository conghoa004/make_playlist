# 🎵 Make Playlist — Auto Video Playlist Generator

Công cụ tự động ghép danh sách bài hát (`.wav`, `.mp3`, `.flac`, `.aac`, `.ogg`, `.m4a`) với **video loop ngắn** (`.mp4`, `.mkv`, `.mov`, `.webm`, `.avi`) hoặc **ảnh tĩnh** (`.jpg`, `.jpeg`, `.png`, `.webp`, `.bmp`) để tạo thành video playlist hoàn chỉnh có thời lượng **khớp chính xác 100%** tổng thời lượng nhạc, đồng thời tự động sinh mốc thời gian **YouTube Chapters**.

Dự án hỗ trợ **3 chế độ sử dụng**:
1. **Web Studio (MVC — FastAPI + TailwindCSS)**: Giao diện web trực quan để quản lý nhạc/video, sắp xếp track, theo dõi tiến trình render thời gian thực (SSE) và tải kết quả.
2. **CLI Local (`create_playlist_local.py`)**: Chạy nhanh bằng dòng lệnh trên máy tính cá nhân.
3. **Kaggle Cloud (`kaggle-video-playlist-generator.ipynb`)**: Chạy trên môi trường Kaggle Notebook.

---

## 🌟 Tính năng nổi bật

- **Kiến trúc Web MVC rõ ràng (FastAPI + Jinja2 + TailwindCSS)**: Tách biệt `Models`, `Services`, `Controllers` và `Views` dễ bảo trì và mở rộng.
- **Hỗ trợ cả Video Loop & Ảnh Tĩnh**: Chọn ghép nhạc với video lặp lại (`Stream Copy` giữ nguyên gốc 100% hoặc `Re-encode H.264`) hoặc dùng **ảnh tĩnh** (`H.264 -tune stillimage`) cực nhẹ và nhanh chóng.
- **Âm thanh chuẩn Studio**: Gộp danh sách nhạc và mã hóa sang chuẩn **AAC Stereo** với tùy chọn bitrate `320k` (mặc định), `256k`, `192k` hoặc `128k` (qua API).
- **Natural Sort thông minh**: Sắp xếp bài hát theo thứ tự số tự nhiên (`1 -> 2 -> ... -> 9 -> 10`), đồng thời cho phép tick chọn, đổi thứ tự `↑ / ↓` và nghe thử trực tiếp trên web.
- **Theo dõi Render thời gian thực (SSE)**: Hiển thị phần trăm hoàn thành, thời lượng đã xử lý, tốc độ (`x`), thời gian còn lại (`ETA`), log FFmpeg trực tiếp và nút hủy tiến trình.
- **Tự động tạo YouTube Chapters**: Xuất file `youtube_timestamps.txt` (hoặc `<tên_file>_timestamps.txt`) đúng chuẩn YouTube (tự động dùng định dạng `H:MM:SS` bắt đầu từ `0:00:00` khi playlist ≥ 1 giờ, hoặc `MM:SS` khi < 1 giờ).

---

## 📁 Cấu trúc thư mục dự án

```text
MAKE_PLAYLIST/
├── app/                                      # Ứng dụng Web MVC (FastAPI + TailwindCSS)
│   ├── __init__.py
│   ├── config.py                             # Cấu hình đường dẫn & tự động dò FFmpeg
│   ├── main.py                               # FastAPI entrypoint, mount static & routers
│   ├── models/                               # [M] Pydantic & Domain Models
│   │   ├── media_model.py                    # AudioTrack, VideoAsset, YouTubeChapter, PlaylistSummary
│   │   └── render_model.py                   # RenderConfig, RenderJob, RenderStatus, OutputFileItem
│   ├── services/                             # Business Logic & FFmpeg Runner
│   │   ├── media_service.py                  # Quét media, Natural Sort, upload/delete, probe metadata
│   │   └── render_service.py                 # Chạy FFmpeg nền, parse tiến độ, quản lý outputs
│   ├── controllers/                          # [C] FastAPI Routers
│   │   ├── dashboard_controller.py           # Render Views: /, /media, /outputs
│   │   ├── media_controller.py               # Media API: /api/media/*
│   │   └── render_controller.py              # Render & SSE API: /api/render/*
│   ├── views/                                # [V] Jinja2 Templates + TailwindCSS
│   │   ├── layouts/base.html                 # Layout chung, sidebar & toast notifications
│   │   ├── dashboard.html                    # Studio Dashboard chính
│   │   ├── media.html                        # Trang quản lý & upload nhạc/video
│   │   └── outputs.html                      # Trang xem, copy chapters & tải video đầu ra
│   └── static/
│       ├── css/custom.css
│       └── js/app.js                         # Xử lý SSE, drag-drop upload & tương tác UI
├── music/                                    # Thư mục chứa file nhạc đầu vào
├── video/                                    # Thư mục chứa video loop nền
├── image/                                    # Thư mục chứa ảnh tĩnh nền
├── output/                                   # Thư mục lưu video & chapters xuất từ Web UI
├── create_playlist_local.py                  # Script CLI chạy offline
├── kaggle-video-playlist-generator.ipynb     # Notebook chạy trên Kaggle Cloud
├── requirements.txt                          # Thư viện Python cho Web Studio & FFmpeg
├── run_web.py                                # Script khởi chạy Web Server
└── README.md
```

---

## 💻 Hướng dẫn cài đặt & sử dụng Web Studio (Local)

### 1. Yêu cầu môi trường
- Python **3.10+** (khuyên dùng 3.12).
- **FFmpeg**: Cài sẵn vào hệ thống hoặc dùng gói `imageio-ffmpeg` có trong `requirements.txt`.

### 2. Cài đặt thư viện
Mở PowerShell / Terminal tại thư mục dự án và chạy:

```powershell
pip install -r requirements.txt
```

### 3. Khởi chạy Web Studio

```powershell
python run_web.py
```

Hoặc chạy trực tiếp bằng Uvicorn:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Sau đó mở trình duyệt tại: **http://127.0.0.1:8000**

### 4. Quy trình thao tác trên Web
1. Vào mục **Thư viện Media** (`/media`) để kéo-thả upload nhạc vào `/music`, video loop vào `/video` hoặc ảnh tĩnh vào `/image` (có thanh hiển thị phần trăm, dung lượng & tốc độ upload trực tiếp), hoặc chép file trực tiếp vào các thư mục này.
2. Quay lại **Studio Dashboard** (`/`):
   - Chọn hình nền là **Video Loop** hoặc **Ảnh Tĩnh** và xem trước.
   - Tick chọn các bài hát muốn ghép, chỉnh thứ tự bằng `↑ / ↓` nếu cần.
   - Chọn chế độ xử lý (Video Loop: **Stream Copy** hoặc **Re-encode H.264**; Ảnh Tĩnh: tự động dùng **H.264 Still Image**), bitrate âm thanh (`320k`, `256k`, `192k`) và tên file đầu ra.
   - Bấm **Bắt đầu Xuất Video** và theo dõi thanh tiến trình trực tiếp.
3. Sau khi hoàn tất, tải video `.mp4` và file Chapters `.txt` ngay tại Dashboard hoặc trong mục **Video & Chapters** (`/outputs`).

---

## 🔌 Danh sách Route & API chính

| Nhóm | Method & Endpoint | Mô tả |
| :--- | :--- | :--- |
| **Views** | `GET /` | Studio Dashboard chính |
| **Views** | `GET /media` | Quản lý và tải lên tệp nhạc / video |
| **Views** | `GET /outputs` | Danh sách video & YouTube Chapters đã xuất |
| **Media API** | `GET /api/media/state` | Quét thư mục `music/`, `video/` và tính toán tổng quan |
| **Media API** | `POST /api/media/chapters/preview` | Tính lại thời lượng, số vòng lặp và YouTube Chapters theo danh sách chọn |
| **Media API** | `POST /api/media/upload/{media_kind}` | Upload nhiều file `audio` hoặc `video` |
| **Media API** | `DELETE /api/media/{media_kind}` | Xóa tệp `audio` hoặc `video` theo `file_id` |
| **Media API** | `GET /api/media/stream/{media_kind}` | Stream audio/video để nghe thử & xem trước |
| **Render API** | `POST /api/render/start` | Khởi chạy FFmpeg render nền |
| **Render API** | `POST /api/render/cancel` | Hủy tiến trình render đang chạy |
| **Render API** | `GET /api/render/status` | Lấy trạng thái job render hiện tại |
| **Render API** | `GET /api/render/events` | Stream Server-Sent Events (SSE) tiến trình render |
| **Render API** | `GET /api/render/outputs` | Liệt kê các tệp đã xuất trong `/output` |
| **Render API** | `GET /api/render/outputs/download` | Tải tệp kết quả |
| **Render API** | `GET /api/render/outputs/stream` | Xem trực tiếp video MP4 đầu ra |
| **Render API** | `GET /api/render/outputs/text` | Đọc nội dung tệp Chapters `.txt` |
| **Render API** | `DELETE /api/render/outputs` | Xóa tệp đầu ra |

---

## 🖥️ Chạy nhanh bằng CLI (Không qua Web)

Nếu muốn chạy trực tiếp từ dòng lệnh với toàn bộ file trong `music/` và file video đầu tiên trong `video/`:

```powershell
python create_playlist_local.py
```

Kết quả sẽ được xuất trực tiếp tại thư mục gốc gồm `final_playlist_video.mp4` và `youtube_timestamps.txt`.

---

## ☁️ Chạy trên Kaggle Cloud

1. Nén hai thư mục `music/` và `video/` thành file `.zip` và tạo Dataset trên [Kaggle Datasets](https://www.kaggle.com/datasets).
2. Import notebook [kaggle-video-playlist-generator.ipynb](file:///d:/WORK_SPACE/MAKE_PLAYLIST/kaggle-video-playlist-generator.ipynb) vào Kaggle Code.
3. Gắn Dataset ở mục **+ Add Data**, cập nhật `MUSIC_DIR` và `VIDEO_PATH` (hoặc để trống `''` để tự dò tìm), sau đó chọn **Run All**.
4. Tải `final_playlist_video.mp4` và `youtube_timestamps.txt` trong mục Output (`/kaggle/working`).

---

## ❓ Câu hỏi thường gặp (FAQ)

- **Làm sao để YouTube tự động chia phân đoạn bài hát (Chapters)?**
  Copy toàn bộ nội dung trong phần **YouTube Chapters Preview** (hoặc file `youtube_timestamps.txt`) và dán vào phần **Mô tả (Description)** của video trên YouTube. Danh sách luôn bắt đầu từ `0:00:00` (hoặc `00:00` nếu dưới 1 giờ) đúng chuẩn thuật toán YouTube.
- **Nên chọn `Stream Copy` hay `Re-encode H.264`?**
  Hãy chọn **Stream Copy** nếu video loop gốc đã có chuẩn H.264/MP4 ổn định và bạn muốn giữ nguyên độ nét gốc 100% với tốc độ xuất nhanh nhất. Chọn **Re-encode H.264** khi muốn nén nhỏ dung lượng file đầu ra.
