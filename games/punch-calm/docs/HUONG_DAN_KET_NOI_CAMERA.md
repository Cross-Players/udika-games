# PUNCH CALM 0.9.0-rc.7 – HƯỚNG DẪN KẾT NỐI CAMERA

> Nhận diện chạy **hoàn toàn trên máy** (MediaPipe trong trình duyệt). Không gửi hình ảnh ra ngoài, không lưu video. Camera được tắt khi rời trò chơi.
> **Trạng thái nghiệm thu:** chưa nghiệm thu camera thật cho bản rc.6 (NOT TESTED). Mọi con số độ chính xác, FPS hay độ trễ trên camera thật đều phải đo bằng phiếu trong `KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md`.

## 1. Thiết bị khuyên dùng
- **Webcam USB 1080p, 30 fps hoặc 60 fps**, góc rộng 78–90°.
  - Đặt **trên hoặc dưới tâm màn hình**, cao ngang ngực người chơi.
  - Người chơi đứng cách **1,5–2,5 m**, thấy được từ đầu tới hông.
- **Laptop:** Windows 10/11, chip Intel i5 thế hệ 8+ hoặc Ryzen 5, có GPU tích hợp. Cắm sạc và đặt chế độ nguồn **Best performance**.
- **Trình duyệt:** Chrome hoặc Edge bản mới, cài sẵn trong máy (không cần Internet).

## 2. Hai cách nhận diện (Cài đặt → Nhận diện tay)
| Chế độ | Dùng khi | Ghi chú |
|---|---|---|
| **Theo cổ tay (Pose) — mặc định** | Đeo **găng boxing**, hoặc tay trần | Theo dõi cổ tay và khuỷu tay từ dáng người, không cần thấy ngón tay. **Đây là chế độ cho găng** |
| Theo khớp ngón (Hand) | Tay trần, ánh sáng tốt, đứng gần | Chính xác hơn khi thấy rõ bàn tay. **Không dùng với găng** (găng che ngón, mất nhận diện) |

Cài đặt này là của **từng thiết bị** (không theo sự kiện). Đổi chế độ thì camera tự khởi tạo lại.

## 3. Ánh sáng và khu chơi
- Ánh sáng chiếu **từ phía trước** người chơi. Tránh đèn hoặc cửa sổ sáng **phía sau** người chơi, vì sẽ bị ngược sáng và mất nhận diện.
- Phông nền gọn. Không để người khác đứng sau hoặc cạnh người chơi trong khung hình.
  - Hệ thống chọn người rõ nhất, nhưng người lọt vào khung vẫn có thể gây nhầm.
  - Kẻ vạch khu chơi và vạch chờ.
- Ánh sáng yếu: tăng đèn trước khi tăng độ nhạy. Nếu hệ thống mất dấu người, game **tự tạm dừng an toàn** và kỹ thuật viên thấy cảnh báo **MẤT NHẬN DIỆN**.

## 4. Camera cho màn LED (SOLO trên sân khấu)
1. Cắm webcam vào **laptop chạy LED**.
2. Lần đầu: mở `http://localhost:8780` → chọn một trò → **Cho phép camera**. Trình duyệt sẽ ghi nhớ quyền.
3. Bàn điều khiển → TAKE cảnh **Gameplay (SOLO)** → **START**. Camera chạy **một phiên duy nhất** trong cửa sổ LED.
   PREVIEW và PROGRAM trên bàn điều khiển **không chạy AI**: chúng chỉ vẽ lại hình, không mở camera.
4. Nhiều webcam: chọn đúng camera trong Cài đặt → Camera.

## 5. Kiểm tra trước giờ chơi (5 phút)
1. Vào từng trò (đủ 7 trò). Đấm hai tay luân phiên 20 lần, ghi số cú hệ thống nhận được.
2. Nhấn **Shift + C** → **Chẩn đoán camera** (cần PIN nhân viên). Bảng này đo **số thật** trên máy:
   - FPS camera thật và FPS AI thật;
   - thời gian AI mỗi khung;
   - **"Khung → cộng điểm"**: độ trễ từ khung hình tới lúc cộng điểm, có trung bình và p95;
   - độ sáng, độ nét, số người trong khung, tay trái/phải, chế độ AI, model offline hay CDN (phải là **offline**).
   Mục xanh là đạt, mục đỏ là cần xử lý. **Shift + D** bật lớp debug (vùng tính điểm + độ trễ) ngay trên màn chơi.
   - FPS AI dưới 24: Cài đặt → **Chất lượng đồ hoạ → Thấp**, đóng ứng dụng khác, cắm sạc.
3. Kiểm tra cả **găng** (chế độ Theo cổ tay) nếu sự kiện dùng găng.
4. Đi ra khỏi khung hình: game phải tự tạm dừng. Quay lại: game đếm ngược rồi chơi tiếp.

## 6. Sự cố thường gặp
| Hiện tượng | Xử lý |
|---|---|
| "Không mở được camera" | Đóng Zoom/Teams/Camera app đang giữ camera. Rút và cắm lại webcam. Kiểm tra quyền camera của Windows (Settings → Privacy → Camera) |
| Nhận diện chập chờn | Thêm đèn phía trước. Đưa người chơi về đúng khoảng cách. Dùng chế độ Theo cổ tay |
| Trễ / giật | Cắm sạc, chọn Best performance, Cài đặt → Chất lượng đồ hoạ → Thấp. Xem số đo trong Shift + C |
| Đấm mà không ăn điểm | Đấm **thẳng về phía màn hình**, thu tay về sau mỗi cú. Mục tiêu chỉ nhận đòn trong lúc sáng hoặc mở |
