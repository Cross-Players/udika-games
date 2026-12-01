# Danh sách giấy phép tài nguyên (0.9.0-rc.1)

> Mục nào ghi **CẦN XÁC NHẬN** thì KHÔNG đưa vào bản thương mại chính thức cho tới khi chủ sản phẩm xác nhận quyền sử dụng.

| Tài nguyên | Vị trí | Giấy phép / nguồn | Trạng thái |
|---|---|---|---|
| Phông Montserrat (5 độ đậm, Latin + tiếng Việt) | `public/fonts/montserrat-*.woff` | SIL Open Font License 1.1 — `public/fonts/Montserrat-OFL.txt` (cho phép nhúng & phân phối thương mại; không bán riêng file phông) | OK |
| @mediapipe/tasks-vision (JS + WASM) | `node_modules` → `public/mediapipe/wasm` khi build | Apache License 2.0 (Google) | OK — kèm file LICENSE của gói khi phát hành |
| Mô hình Pose Landmarker Lite, Hand Landmarker (.task) | tải về `public/mediapipe/` khi build | Google MediaPipe models — Apache 2.0 theo model card | OK — kỹ thuật viên lưu kèm model card |
| Hình vẽ trong game (bao cát, khối, bục, nhân vật mũm mĩm, găng, hộp quà, sân khấu, vật phẩm) | vẽ bằng code (`src/art`, `src/modes`) | Tự viết cho dự án — thuộc chủ sản phẩm | OK |
| 5 ảnh chú hề | `public/img/clowns/clown-1..5.webp` | Không có ghi chép nguồn trong repo | **CẦN XÁC NHẬN** (tự vẽ / mua / AI tạo — điều khoản?) |
| 3 ảnh nhân vật mẫu | `public/img/characters/*.webp` | Không có ghi chép nguồn | **CẦN XÁC NHẬN** |
| Âm thanh tiếng hô | `public/audio/grunts/*.m4a` | Không có ghi chép nguồn | **CẦN XÁC NHẬN** |
| Hiệu ứng âm thanh (đấm, combo…) | tạo bằng Web Audio trong code (`src/audio/sfx.ts`) | Tự viết | OK |
| Mã QR ủng hộ | `public/img/donate-qr.jpg` | Ảnh cá nhân | **CẦN XEM LẠI** — có nên có trong bản thương mại cho khách? |
| Biểu tượng emoji (⏱ ⭐ 🔥 🏆 🏠…) | phông emoji của hệ điều hành | Hiển thị bằng phông hệ thống, không đóng gói | OK (hình dạng khác nhau theo máy) |
