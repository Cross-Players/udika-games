# PUNCH CALM 0.9.0-rc.7 – DANH SÁCH LỖI / HẠN CHẾ CÒN TỒN TẠI

**Mức độ:**
- **P0:** chặn phát hành thương mại.
- **P1:** cần sửa trước sự kiện lớn.
- **P2:** cải tiến.

**Kết luận:** rc.7 **CHƯA đủ điều kiện phát hành thương mại**.
- Lý do chính: nghiệm thu camera thật, LED/HDMI vật lý, router và điện thoại thật, chạy 8 giờ đều chưa làm được, vì chưa có thiết bị. Máy Windows dùng để build không có webcam.
- Trong phần mềm, chưa phát hiện lỗi P0 nào đã xác nhận mà chưa sửa.

## Danh sách

**D1 · P0 · Camera thật — NOT TESTED / BLOCKED**
- Chưa kiểm: hai tay, găng boxing, ánh sáng yếu, chuyển động nhanh, che khuất, người ngoài vùng; Windows, Android, iPhone, iPad; độ trễ thật; tỉ lệ đúng / bỏ sót / nhầm.
- Máy Windows dùng để build có 0 thiết bị camera. Đã xác minh trên máy này: 2 mô hình AI khởi tạo từ tệp nội bộ bằng GPU (mã băm khớp tệp khoá).
- Cần làm: kịch bản C1–C11 và phần "Tỉ lệ nhận diện" trong `KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md`.

**D2 · P0 · Máy Windows sạch + chơi 7 trò bằng camera thật khi ngắt mạng — PARTIAL**
- Đã làm trên máy thật:
  - Bộ chạy giải nén vào thư mục mới và khởi động bằng `node.exe` đóng kèm.
  - Toàn bộ tài nguyên đều lấy từ máy chủ nội bộ.
  - Bộ chặn mạng đã chặn telemetry.
- Chưa làm:
  - Ngắt Internet trên máy đó: máy đang là đường kết nối điều khiển từ xa nên không thể ngắt.
  - Máy "sạch" theo nghĩa chưa từng cài gì. Máy có cài sẵn Office, Firefox, Cốc Cốc, nhưng bộ chạy không dùng Node hay Python của máy.
  - Chơi bằng camera.
- Cần làm: kịch bản O2–O6.

**D3 · P0 · LED/HDMI vật lý, loa thật — NOT TESTED**
- Đã làm trên Windows thật, nhưng chỉ là cửa sổ trên một màn hình: tải lại LED giữa ván ở chế độ ENGINE RIÊNG (ván giữ nguyên, LED tự chụp lại engine).
- Cần làm: kịch bản L1–L8 và G1–G4.

**D4 · P0 · Router Wi-Fi thật, điện thoại thật, LAN HTTPS — NOT TESTED**
- Đã làm: proxy TCP giả lập mất sóng 5 / 10 / 30 / 60 giây (8/8).
- Cần làm: kịch bản N1–N5.

**D5 · P0 · Chạy 8 giờ — NOT TESTED**
- Đã làm: 100 lượt × 2 phiên bản, đủ thời lượng, không tua đồng hồ, chơi bằng chạm trên máy kiểm thử không camera. Xem báo cáo.
- Cần làm: kịch bản D2.

**D6 · P1 · Chế độ ENGINE RIÊNG làm hình game trên LED trễ thêm — Hạn chế (đo thật)**
- Số đo: trễ thêm khoảng 71–73 ms (trung vị), p95 khoảng 85 ms; LED 45–55 fps. Đo trên laptop GPU tích hợp.
- Vì vậy chế độ mặc định vẫn là LED chạy game, kèm cơ chế giữ ván của rc.6.
- Chế độ ENGINE RIÊNG là tuỳ chọn, cần Microsoft Edge.
- Chưa thử trên máy có GPU rời, chưa đo bằng camera.

**D7 · P1 · Chế độ ENGINE RIÊNG: không được thu nhỏ (minimize) cửa sổ ENGINE — Hạn chế**
- Bị che hoàn toàn vẫn chạy 60 fps (đo thật). Thu nhỏ thì Windows dừng vẽ cửa sổ, LED mất hình game. Ván vẫn chạy trên ENGINE.
- Đã ghi trong hướng dẫn. Bàn điều khiển báo "MẤT HÌNH ENGINE" khi LED không chụp được.

**D8 · P1 · Lần đầu ở chế độ ENGINE RIÊNG phải bấm "Cho phép" camera trong cửa sổ ENGINE — Hạn chế**
- Trình duyệt ghi nhớ sau lần đầu (hồ sơ `%LOCALAPPDATA%\PunchCalm\edge-profile`).

**D9 · P2 · Màn hình kết quả trên LED không hiện trạng thái mất kết nối — Theo thiết kế**
- Thông tin này chỉ hiện ở Bàn điều khiển, trang trọng tài và CSV, vì không đưa nội dung quản trị lên LED.

**D10 · P2 · Bài độ bền chạy headless — Hạn chế phương pháp**
- Engine, LED và bàn điều khiển chạy cùng một tiến trình trình duyệt, không GPU. Heap đo được là của cả trang.

## Đã sửa trong rc.7
- **MediaPipe tự gửi telemetry** tới `odml.pa.googleapis.com`, phát hiện khi chạy trên Windows thật. Đã thêm bộ chặn mạng, và kiểm tra offline giờ báo lỗi nếu bản build thiếu bộ chặn.
- **Lỗi kiểu TypeScript làm build production trên Windows dừng ở bước 4** (mã 40). Đã sửa. Môi trường phát triển nay kiểm tra kiểu toàn dự án trước khi giao.
- **Bộ test dựa vào wildcard của shell.** Nay dùng `scripts/run-tests.mjs`, chạy 216/216 trên Windows.
- **Công cụ đóng gói:**
  - trả mã lỗi theo từng bước;
  - dọn ZIP cũ;
  - kiểm phiên bản và phong cách trong ZIP;
  - chặn đóng gói nhầm bản build của phong cách khác;
  - cố định checksum Node và 2 mô hình AI.
- **Trạng thái mất kết nối của người chơi** nay có trong bảng kết quả, trang trọng tài và CSV (số lần, tổng thời gian).
- **Edge (chế độ ENGINE RIÊNG) tự đăng nhập tài khoản Microsoft và hỏi dịch trang**, phát hiện trên máy thật. Đã thêm cờ tắt cho Edge và `translate="no"`. Thử lại với hồ sơ Edge mới: không còn hộp thoại.
