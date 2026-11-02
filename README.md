# 🎵 TUNE_LOOP - Auto Video Playlist Generator

Công cụ tự động ghép danh sách các bài hát (`.wav`, `.mp3`, `.flac`, `.m4a`,...) với 1 video loop ngắn (~12 - 13s) tạo ra video playlist hoàn chỉnh có thời lượng **bằng chính xác 100%** tổng thời lượng của toàn bộ danh sách nhạc. 

Được thiết kế chuyên biệt để chạy trên nền tảng đám mây **Kaggle** (hoặc chạy offline trực tiếp trên máy tính).

---

## 🌟 TÍNH NĂNG NỔI BẬT

* 💎 **Giữ nguyên 100% chất lượng gốc (Zero Quality Loss)**: 
  Sử dụng cơ chế FFmpeg Stream Copy (`-c:v copy`). Video nền 2K (2560x1440) @ 60 FPS được giữ nguyên vẹn từng khung hình, không bị nén lại, không bị mờ hay vỡ hạt.
* ⚡ **Tốc độ render siêu tốc (50x - 100x)**: 
  Xử lý toàn bộ video playlist dài hơn **2 giờ 13 phút chỉ mất từ 1 – 2 phút**!
* 🔍 **Tự động nhận diện tài nguyên thông minh (Smart Auto-Discovery)**: 
  Tự động tìm kiếm video loop và danh sách bài hát trong thư mục Kaggle hoặc local, hỗ trợ nhận diện cả khi người dùng nhập đường dẫn thư mục hoặc file.
* 🔢 **Sắp xếp thứ tự tự nhiên (Natural Sort)**: 
  Tự động sắp xếp các bài hát theo thứ tự số học chuẩn: `1 -> 2 -> ... -> 9 -> 10 -> ... -> 40` (không bị lỗi đảo lộn thứ tự như bảng chữ cái thông thường: `1, 10, 2`).
* 📺 **Tự động tạo YouTube Chapters chuẩn thuật toán**: 
  Xuất file `youtube_timestamps.txt` với mốc thời gian bắt đầu chính xác từ `0:00:00` (chuẩn bắt buộc của YouTube cho video > 1 giờ). Chỉ cần copy dán vào mô tả video là YouTube tự động tạo các thanh phân đoạn bài hát.
* 📊 **Thanh tiến trình trực quan (Visual Progress Bar)**: 
  Giao diện cập nhật thời gian thực hiển thị `%`, thanh tiến trình đồ họa, tốc độ render (`Speed`) và thời gian còn lại dự kiến (`ETA`) mà không làm tràn hay rối log màn hình.
* 🎧 **Âm thanh chuẩn phòng thu**: 
  Toàn bộ các track nhạc được gom và mã hóa sang chuẩn **AAC 320 kbps Stereo** (bitrate cao nhất của định dạng MP4/YouTube).

---

## 📁 CẤU TRÚC THƯ MỤC DỰ ÁN

```text
TUNE_LOOP/
│
├── music/                               # Thư mục chứa các file nhạc đầu vào (.wav, .mp3,...)
│   ├── 1 - Faded Radio Static...wav
│   ├── 2 - Faded Radio Static...wav
│   └── ... (40 bài hát)
│
├── video/                               # Thư mục chứa video nền lặp lại
│   └── lofi.mp4                         # Video loop 2K 1440p 60fps (~13.12s)
│
├── kaggle_video_playlist_generator.ipynb # Jupyter Notebook chạy trên Kaggle Cloud
├── create_playlist_local.py             # Script Python chạy offline trên máy tính
├── TUNE_LOOP.zip                        # File nén dữ liệu sẵn sàng upload lên Kaggle
└── README.md                            # Hướng dẫn chi tiết dự án
```

---

## 🚀 HƯỚNG DẪN CHẠY TRÊN KAGGLE (CLOUD)

### Bước 1: Chuẩn bị Dataset trên Kaggle
1. File nén `TUNE_LOOP.zip` đã được đóng gói sẵn trong thư mục dự án (chứa 2 thư mục `music` và `video`).
2. Truy cập [Kaggle Datasets](https://www.kaggle.com/datasets) -> Nhấn nút **New Dataset**.
3. Đặt tiêu đề (Ví dụ: `tune-loop-dataset`).
4. Kéo thả file `TUNE_LOOP.zip` vào để tải lên -> Nhấn **Create**.

### Bước 2: Tạo và Cấu hình Notebook
1. Truy cập [Kaggle Code](https://www.kaggle.com/code) -> Nhấn **New Notebook**.
2. Chọn menu trên thanh công cụ: **File** -> **Import Notebook** -> Chọn file [kaggle_video_playlist_generator.ipynb](file:///d:/WORK_SPACE/TUNE_LOOP/kaggle_video_playlist_generator.ipynb) từ máy tính.
3. Ở cột cấu hình bên phải (**Sidebar**):
   * Mục **Data**: Nhấn **+ Add Data** -> Chọn Dataset bạn vừa tạo ở Bước 1.
   * Mục **Notebook options**:
     * **Internet**: Bật **On**.
     * **Accelerator**: Có thể chọn **None (CPU)** hoặc **GPU T4** (chế độ Stream Copy chạy siêu nhanh trên cả CPU).

### Bước 3: Chạy xuất Video
1. Nhấn nút **Run All** (hoặc chạy lần lượt từng ô code từ Bước 1 đến Bước 5).
2. Theo dõi thanh tiến trình hiển thị trực quan:
   ```text
   =================================================================
   🚀 ĐANG XUẤT VIDEO (KHÔNG NÉN - ZERO QUALITY LOSS)...
   🔄 Tiến độ: [████████████████░░░░░░░░░░░░]  58.4%
   ⏱️ Đã xử lý: 01:17:52 / 02:13:31
   ⚡ Tốc độ:  78.2x  |  ⏳ Còn lại dự kiến: 42s
   🕒 Thời gian thực thi: 59s
   =================================================================
   ```
3. Sau khoảng 1 – 2 phút, quá trình xuất video hoàn tất 100%.

### Bước 4: Tải kết quả về máy
1. Nhìn sang cột bên phải tại mục **Output** (`/kaggle/working`).
2. Bạn sẽ thấy 2 file:
   * 🎬 `final_playlist_video.mp4`: Video hoàn chỉnh (2K QHD 60fps, dài 2 giờ 13 phút).
   * 📝 `youtube_timestamps.txt`: Danh sách Chapters dán vào mô tả YouTube.
3. Nhấp vào dấu ba chấm `...` bên cạnh tên từng file -> Chọn **Download**.

---

## 💻 HƯỚNG DẪN CHẠY TRỰC TIẾP TRÊN MÁY TÍNH (OFFLINE)

Nếu máy tính của bạn có cấu hình tốt và không muốn upload dữ liệu lên Kaggle, bạn có thể chạy trực tiếp:

### 1. Cài đặt môi trường
Đảm bảo máy tính đã cài đặt Python (3.8 trở lên) và FFmpeg:
```powershell
pip install imageio-ffmpeg mutagen
```

### 2. Thực thi script
Mở Terminal / PowerShell tại thư mục `D:\WORK_SPACE\TUNE_LOOP\` và chạy:
```powershell
python create_playlist_local.py
```
Script sẽ tự động quét nhạc, lặp video và xuất file `final_playlist_video.mp4` ngay trong thư mục làm việc của bạn.

---

## 📊 THÔNG SỐ KỸ THUẬT VIDEO THÀNH PHẨM

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Độ phân giải** | **2560 x 1440 (2K QHD)** *(Gốc từ video nền)* |
| **Tỉ lệ khung hình** | 16:9 |
| **Tốc độ khung hình** | **60.0 FPS** *(Siêu mượt)* |
| **Chuẩn nén Video** | H.264 / AVC (Stream Copy - Lossless 100%) |
| **Bitrate Video** | ~22.7 Mbps |
| **Chuẩn nén Audio** | AAC Stereo (Studio Quality) |
| **Bitrate Audio** | 320 kbps - 44.1 kHz |
| **Số lượng bài hát** | 40 bài |
| **Tổng thời lượng** | **02:13:31** (8011.38 giây) |
| **Số lần lặp video** | 612 vòng lặp (13.12s / vòng) |
| **Dung lượng file** | ~22.7 GB (Chất lượng gốc tuyệt đối) |

---

## ❓ CÂU HỎI THƯỜNG GẶP (FAQ)

### 1. Làm sao để dán Timestamps vào YouTube để hiện vạch chia bài hát?
Mở file `youtube_timestamps.txt`, copy toàn bộ nội dung và dán vào phần **Mô tả (Description)** của video khi đăng lên YouTube. Vì danh sách đã được định dạng chuẩn bắt đầu từ `0:00:00`, YouTube sẽ tự động kích hoạt tính năng **Video Chapters** ngay lập tức.

### 2. File video 22 GB có tải trực tiếp từ Kaggle được không?
Được. Khi phiên làm việc (Interactive Session) trên Kaggle đang bật, bạn chỉ cần nhấn dấu `...` ở mục Output để tải về. Nếu kết nối mạng gia đình không ổn định và dễ bị ngắt quãng, bạn có thể chuyển `VIDEO_MODE = 'reencode'` ở Bước 2 để nén video về khoảng 4 – 5 GB mà vẫn giữ độ nét 2K.
