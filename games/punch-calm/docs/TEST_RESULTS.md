# TEST RESULTS — 28/11/2026 (v0.4.0)

**Cập nhật v0.4.0: 84/84 đạt** (`npm test`). Thêm:
- `tests/score-display.test.cjs` (Phần 52): cấu hình, cỡ chữ theo thiết bị, vị trí, vùng che, định dạng số.
- `tests/combo.test.cjs` (Phần 53): COMBO-01…22, giới hạn thưởng, quy tắc mất combo, đặt thông báo không che.
- `tests/camera54.test.cjs` (Phần 54): vị trí nắm tay khi đeo găng, đo độ trễ, bỏ khung cũ.

Chơi tự động trên Chromium headless, 5 màn hình (điện thoại dọc 390×844, ngang 844×390, iPad 820×1180, laptop 1280×720, TV 1920×1080):
- Điểm giữa = điểm góc trên = điểm thật: 0 lần lệch / ~600 lần đo; không chặn cú đấm; giữ nguyên khi tạm dừng; 60 fps (iPad headless 28 fps
  do trình duyệt headless vẽ bằng CPU ở DPR 2 — cần đo trên iPad thật).
- Combo: cả 5 màn hình đạt đủ 6 mốc tới LEGENDARY ×30; thưởng 425 điểm mỗi chuỗi đầy đủ; mất chuỗi rồi xây lại nhận lại thưởng đúng (650);
  tổng = cơ bản + PERFECT + thưởng mọi lúc; thông báo không đè điểm (0 px) và không đè thanh HUD; không lỗi JavaScript.
- PWA: chuẩn bị offline → OFFLINE READY (82/82 file của bản thử) → tắt mạng → mở lại (không trắng) → chơi → lịch sử còn → phiên bản mới:
  bấm Cập nhật trong ván bị từ chối, hết ván cập nhật thì tải lại sang bản mới và xoá cache cũ, 3/3 lượt chơi còn → sao lưu ra file → xoá → khôi phục.

**Chưa kiểm thử được (cần thiết bị thật):** camera, găng tay, độ trễ thật, PWA trên iPhone/Android/iPad, giọng đọc cài sẵn, LED/máy chiếu.

---


**Cập nhật v0.3.0: 51/51 đạt** (`npm test`). Bổ sung: giao diện theo sự kiện, danh hiệu (mọi mốc biên), xếp hạng đồng hạng,
hitbox vùng mặt (mũ/tóc/tai/cổ áo/lò xo/hộp = trượt), PERFECT, thu nhỏ theo cấp, bố cục điện thoại dọc 3+2 trên 13 kích thước màn hình.

Chạy thử tự động trong Chrome headless (chạm/chuột): chơi trọn ván 60 giây, màn chúc mừng, lưu lượt vào IndexedDB, bảng xếp hạng, Theme Studio,
điện thoại dọc/ngang, iPad — không có lỗi JavaScript. Điểm của "người chơi máy" (bấm trúng tâm mặt) không phản ánh người thật.

---


Môi trường: Linux, Node 22.23, không mạng, không camera. Chạy: `npm test` (biên dịch logic bằng tsc rồi `node --test`).

**31/31 đạt.**

| Nhóm | Số test | Nội dung |
|---|---|---|
| Đồng hồ | 4 | 60 giây đúng ở 1,7 / 4 / 10 / 30 / 60 FPS; tạm dừng không tính; máy treo không làm nhảy giờ; không vượt thời lượng |
| Độ khó | 2 | Mốc cấp 0/12/27/42/54 giây; thông số hợp lệ, không giảm độ khó, với 7 thời lượng × 4 chế độ |
| Tính điểm | 3 | Một mục tiêu một lần; một punch ID một lần; khoá thì không cộng; combo; tỉ lệ khi mẫu số = 0; mục tiêu huỷ không vào mẫu số |
| Trạng thái hộp | 4 | Chuỗi trạng thái đầy đủ; báo hết giờ đúng 1 lần; cửa sổ đấm được; huỷ = chữ + chú hề ẩn cùng lúc; mã lần bật mới |
| Bố cục | 1 | 8 kiểu màn hình (dọc, ngang, 4:3, 16:9, 16:10, Full HD, 4K, LED dài): 5 hộp trong màn, không chồng, ≥ 60 px |
| Sinh mục tiêu | 3 | Không vượt số chú cùng lúc; không bật khi sắp hết giờ; cùng seed → cùng lịch |
| Va chạm / quyết định cú đấm | 5 | Trúng, trượt, chưa xuất hiện, đã biến mất; hai tay một chú; một cú một chú; va chạm quét |
| Nhận diện cú đấm (dữ liệu tổng hợp) | 9 | Đứng yên, giơ tay chậm, rung, thu tay: 0 cú; 1 cú nhanh; đấm vào camera; cú dài = 1; 4 cú/giây đếm đủ; 2 tay; mất dấu ngắn/dài; 15 FPS |

Đã dựng thử phần vẽ (Chrome headless): 3 chú hề cùng lúc, chữ trên hộp đúng hộp, đếm ngược, điện thoại dọc 2 hàng.

## Chưa kiểm thử (NOT YET VERIFIED)
`npm run build` · camera thật (laptop, USB, iPhone, Android) · găng tay (mọi màu) · độ trễ đầu-cuối · ánh sáng sân khấu ·
TV/LED/máy chiếu · HDMI/không dây · offline · soak 8 giờ · 100 lượt liên tiếp trên thiết bị.
Kiểm thử nhận diện cú đấm hiện dùng chuỗi vị trí tay tổng hợp — **không thay cho kiểm thử camera vật lý**.
