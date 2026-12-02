# Nâng cấp giao diện game-show — Bước 2 (màn Boss làm mẫu)

Trạng thái: CHỜ CHỦ DỰ ÁN DUYỆT trước khi áp cho 5 trò còn lại (Punch Clown, Boxing Bag, Target Rush, Smash Breaker, Salary Hunter).

## Đã làm
- `src/ui/tokens.ts`: design tokens (màu sân khấu, vàng #FFC53D, 3 tông màu riêng mỗi game, cỡ chữ, bo góc, easing, hàm `zones()` 4 vùng HUD/NHIỆM VỤ/CHƠI/SÀN).
- `src/modes/fx.ts`: FX Manager duy nhất — hàng đợi ưu tiên (một thông báo mỗi lúc, cùng cấp thì gộp), nhịp 180/700/200 ms, bậc combo x10/x20/x30 (tia xoay), số bay tối đa 5, 4 lớp va chạm, khoảnh khắc lớn (làm tối + chậm 300 ms), tôn trọng giảm chuyển động. Chữ thông báo **3D đùn khối**.
- `src/modes/stage.ts`: nền sân khấu (gradient, 3 đèn quét chậm, bụi, sàn phối cảnh, vignette).
- Vùng CHƠI bắt đầu dưới mép thật của HUD + khối nhiệm vụ (đo DOM mỗi 120 ms) → không còn chồng chữ trên điện thoại dọc.
- Boss mặc định vẽ lại theo ảnh tham chiếu (robot-quái vật giáp xanh bạc): sừng, mắt đỏ phát sáng, hàm răng, lõi ngực vòm kính, tay vuốt; **chiếu sáng 3D** (dải kim loại, phản quang, bóng khối, ánh viền màu game, bóng đổ giữa khối), 3 trạng thái mặt (bình thường / bị đánh / sắp gục), thở, lùi lại khi trúng, nứt giáp ở 75/50/25 %, tia điện khi sắp gục.
- Điểm yếu: vòng nhấp nháy + vòng đếm ngược + số giây. Thanh HP trên đầu kiểu game đối kháng: khung kim loại, vệt trắng trễ, vạch 25 %.
- HUD/chip DOM: vát cạnh 3D, tiêu đề chữ vàng đùn khối, số tabular-nums.

## Tự kiểm (headless Chromium, không phải máy thật)
| Kích thước | Chồng lấn HUD/nhiệm vụ/vùng chơi | FPS đo (rAF, 2 s) | Lỗi JS |
|---|---|---|---|
| 390×844 | 0 (HUD 56–137, nhiệm vụ 143–216, vùng chơi từ 224) | 60,4 | 0 |
| 1024×1366 | 0 | 58,3 | 0 |
| 1920×1080 | 0 | 60,4 | 0 |

Chưa kiểm thử trên điện thoại/TV thật. Thông báo lớn có thể đè một phần đầu Boss trong ~1 s (đúng đặc tả: cố định ở 1/3 trên vùng chơi).

## Giới hạn trung thực
- Đây là "3D giả lập" bằng ánh sáng trên Canvas 2D (nhẹ, chạy offline, không thêm thư viện). Mô hình 3D thật (three.js + file .glb do họa sĩ 3D dựng) sẽ thêm ~600 KB và cần tài sản 3D có bản quyền — xem đề xuất trong báo cáo.
- Ảnh Boss tham chiếu của khách hàng có thể tải lên qua Builder (bossLook = image) nếu có quyền sử dụng.
