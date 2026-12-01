# PUNCH CALM 0.9.0-rc.2 — Báo cáo nghiệm thu (Final Release Gate & Edge Case Audit)

Ngày: 30/11/2026 · Nhánh `master` · tag `v0.9.0-rc.2` · rollback: `v0.9.0-rc.1`

> **Kết luận: CHƯA ĐỦ ĐIỀU KIỆN PHÁT HÀNH THƯƠNG MẠI.** Không còn lỗi P0/P1 đã biết trong phạm vi kiểm thử được.
> Nhưng các điều kiện bắt buộc sau vẫn **BLOCKED** vì môi trường kiểm thử không có thiết bị thật:
> camera vật lý, bản production offline trên máy sự kiện, chạy liên tục 8 giờ, danh sách thiết bị hỗ trợ.
> Phần mềm **không** được tuyên bố là "không còn lỗi".

## 1. Môi trường & giới hạn của bằng chứng

- Máy kiểm thử: Linux, Chromium headless (Playwright), **dựng hình bằng phần mềm, không GPU**, **không có camera vật lý**, không có Internet ngoài.
- Đầu vào trong kiểm thử tự động: chuột/chạm. Đường camera thật (MediaPipe, ánh sáng, găng, hai tay) chỉ kiểm được bằng unit test logic → **NOT TESTED / BLOCKED** trên thiết bị.
- FPS / frame time đo trong headless chỉ để **so sánh trước–sau trên cùng máy**. Đây không phải số liệu thiết bị thật.
- Không đo được: nhiệt độ thiết bị, GPU, độ trễ camera đầu-cuối, mất điện thật.

## 2. Kết quả theo điều kiện phát hành (mục 6 của yêu cầu)

| Điều kiện | Kết quả | Bằng chứng |
|---|---|---|
| Không còn lỗi P0 | **PASS** (trong phạm vi kiểm được) | §4; 0 lỗi JS trong 28 lượt e2e + 200 lượt liên tiếp |
| Không còn P1 ảnh hưởng trải nghiệm chính | **PASS** (trong phạm vi kiểm được) | 2 P1 mới tìm thấy đã sửa (§4) |
| Toàn bộ 7 trò đã kiểm thử | **PASS** (chuột/chạm) | `qa/e2e.py`: 7 trò × 2 phong cách × 2 ngôn ngữ = 28/28, 0 lỗi |
| Camera vật lý đã nghiệm thu | **BLOCKED** | Không có camera trong môi trường |
| Bản production offline chạy thực tế | **BLOCKED** | `npm run package:event` cần tải MediaPipe/mô hình (mạng bị chặn). PWA offline của bản xem thử: **PASS** (E07) |
| Giao diện & hiệu ứng kiểm tra trực quan | **PASS** (headless) | Ảnh 6 trạng thái tường × 2 phong cách × 2 màn; 7 trò sau xoay; HUD 5 kích thước |
| Không còn lỗi font & bố cục đã biết | **PASS** | E05; kiểm tra HUD/topbar 10 tổ hợp = 0 chồng lấn |
| 100 lượt chơi liên tiếp | **PASS** (headless, chạm) | E10 × 2 phong cách: 100/100, 0 lỗi, không rò bộ đếm giờ / vòng vẽ / DOM |
| Vận hành liên tục ≥ 8 giờ | **NOT TESTED** | Cần chạy trên máy thật tại địa điểm (kịch bản ở §6) |
| Tài liệu vận hành & xử lý sự cố | **PASS** | `docs/HUONG_DAN_VAN_HANH_SU_KIEN.md` (cập nhật rc.2) |
| Phương án sao lưu & rollback | **PASS** (tài liệu + kiểm thử khôi phục file hỏng E08) | Mục 6–7 hướng dẫn vận hành |
| Danh sách thiết bị hỗ trợ | **BLOCKED** | Đã có danh sách ĐỀ XUẤT (mục 8 hướng dẫn); mọi dòng NOT TESTED |

## 3. Kiểm thử tình huống bất thường (`qa/edge.py`, mỗi mục chạy cho CẢ 2 phong cách)

| Mã | Tình huống | Người lớn | Trẻ em |
|---|---|---|---|
| E01 | Dữ liệu cấu hình localStorage hỏng (JSON rác, null, mảng, số khổng lồ, mã HTML) → mở & chơi được | PASS | PASS |
| E02 | Chuyển liên tục 70 lần giữa 7 trò (thoát giữa đếm ngược / đang chơi) | PASS | PASS |
| E03 | Đổi kích thước / xoay liên tục giữa ván, 7 trò (390×844 ↔ 844×390 ↔ 1024×768 ↔ 1920×1080) | PASS | PASS |
| E04 | Chuyển ứng dụng / cuộc gọi (trang ẩn) → tạm dừng, đồng hồ đứng (lệch 18 ms), chơi tiếp được | PASS | PASS |
| E05 | Tên 500 ký tự tiếng Việt trên điện thoại → cắt 24 ký tự, màn kết quả không tràn | PASS | PASS |
| E06 | Camera bị ứng dụng khác chiếm (NotReadableError) → hộp lỗi dễ hiểu, đèn camera tắt | PASS | PASS |
| E07 | Mất Internet sau "Chuẩn bị offline" → mở lại (có tham số URL) vẫn chơi trọn ván | PASS (chạy lại sau sửa điều kiện kiểm) | PASS |
| E08 | Khôi phục từ file sao lưu hỏng → báo "Không khôi phục được", dữ liệu không đổi | PASS | PASS |
| E08b | Tải ảnh giả (.png là văn bản) / sai định dạng ở trang quản trị → báo lỗi tiếng Việt, không lưu | PASS | PASS |
| E09 | Hai tay đấm nhiều mục tiêu cùng lúc + phát lại cùng mã cú đấm → không lỗi, không tính trùng | PASS | PASS |
| E10 | 100 lượt liên tiếp (7 trò luân phiên; Chơi lại / Màn hình chính) | PASS (7,1 phút) | PASS |
| E11 | Xoay điện thoại giữa ván → nút CHƠI TIẾP nằm trong màn hình (không cuộn), chơi tiếp được | PASS (sau sửa) | PASS |

Các mục khác: bấm chơi 2 lần liên tiếp → chỉ 1 vòng vẽ (61 rAF/s); 15 lần tạm dừng/tiếp tục nhanh: ổn định; 30 vòng vào/ra: số bộ đếm giờ không tăng.
Đây là kết quả của `qa/stress.py`.

**Bộ nhớ (rò rỉ):** `qa/heap100.py` ép GC rồi đo heap: 6,0 → 6,4 → 6,5 → 6,4 MB sau 7/21/35/49 lượt, tức ổn định, **không rò rỉ**.
Con số tăng 6 → 16 MB trong E10 là rác chưa thu gom (đo không ép GC).

## 4. Lỗi mới tìm thấy ngoài danh sách (đã sửa + kiểm thử hồi quy)

| # | Mức | Lỗi | Nguyên nhân | Ảnh hưởng | Sửa | Hồi quy |
|---|---|---|---|---|---|---|
| 1 | **P1** | Tạm dừng (xoay máy / chuyển app / Esc / sau Cài đặt): nút CHƠI TIẾP nằm dưới 1.793–2.272 px. Màn hiện lại cả danh sách 7 trò | Lớp phủ tạm dừng dùng chung màn chọn trò, chỉ ẩn khối nút | Người chơi tưởng mất ván, nhân viên phải cuộn tìm | Lớp `is-paused`: chỉ còn thông báo + CHƠI TIẾP giữa màn, nền tối dễ đọc | E11 (3 hướng xoay × 2 phong cách) |
| 2 | **P1** | Máy tính bảng / điện thoại ngang (641–1180 px) khi chơi: nút 🎨⚙🔊⏸📤💬 + chọn ngôn ngữ đè lên ô COMBO / KỶ LỤC / CẤP (bản Trẻ em che hẳn ô CẤP) | Thanh nút góc phải cố định, HUD không chừa chỗ | Không đọc được cấp / kỷ lục | Khi chơi ở khoảng này: ẩn 🎨📤💬 + ngôn ngữ; ẩn ô KỶ LỤC (vẫn hiện ở kết quả); bản Trẻ em < 900 px ẩn ô COMBO (băng combo vẫn hiện) | `qa/solo_land.py`: 0 chồng lấn ở 10 tổ hợp |
| 3 | P2 | Vật phẩm thưởng rơi đè thanh HP của bao cát | Vùng tránh của bao không gồm thanh HP | Khó đọc HP | Mở rộng vùng tránh | e2e bag |
| 4 | P2 | Mỗi ván gọi `/api/plays` → 404 trong bản sự kiện / máy chủ tĩnh | Gọi vô điều kiện | Nhật ký lỗi rác, gửi ra mạng | Chỉ gọi khi có máy chủ API trả JSON và đang online | — |
| 5 | P2 | Service worker trả `index.html` khi mở `admin.html` offline | Định tuyến trang cố định | Trang quản trị không mở được khi offline | Trả đúng trang | — |
| 6 | P2 | `quality.ts` bỏ qua giá trị lưu khi không có `location` | Gộp chung khối try | Chỉ ảnh hưởng môi trường không có `location` | Tách try | RC2-03 |

## 5. Game 04 — tường pha lê (tiếp tục từ yêu cầu trước)

- Ảnh 6 trạng thái: `qa/ui/wall6_demo-{adult,kids}_{1920,390}.jpg`. Các trạng thái: nguyên vẹn → nứt → đang vỡ → vỡ một phần → hết lớp → kết quả. **PASS** (headless).
- Luật không đổi: SMASH-01..04 vẫn đạt. Thêm RC2-01 (5 trạng thái, chỉ "vỡ" khi HP ≤ 0) và RC2-02 (mảnh vỡ không vượt trần của mức đồ hoạ khi đấm dồn 300 lần; `clear()` giải phóng hết).
- Hiệu năng trước/sau (headless, cùng máy, 10 s đấm liên tục ~6 cú/s):

| Bản | FPS TB | frame p95 | heap |
|---|---|---|---|
| rc.1 Người lớn | 52,8 | 33,3 ms | ~6 MB |
| rc.2 Người lớn (Tự động) | 50,3 | 33,4 ms | 5,6 MB |
| rc.1 Trẻ em | 59,2 | — | — |
| rc.2 Trẻ em (Tự động) | 54,8 | 33,3 ms | 5,4 MB |

Giảm 5–7 % trong dựng hình phần mềm. Các mức Thấp / Cao trong headless chênh nhau nằm trong sai số đo (43–53 FPS).
Cần đo trên máy thật (GPU) để chọn mức mặc định. Đồ hoạ không chạm vào luồng camera / AI.

## 6. Kịch bản nghiệm thu còn lại (UDIKA thực hiện trên thiết bị thật)

1. Camera vật lý trên từng thiết bị ở mục 8 của hướng dẫn: tay trần, găng boxing, hai tay đồng thời, ánh sáng yếu, che khuất, người đứng xem phía sau.
2. Gói sự kiện: `npm ci && VITE_UI_STYLE=adult npm run package:event` trên máy có mạng. Chép sang máy sự kiện, rút mạng, mở bằng bộ khởi động, chơi đủ 7 trò.
3. 8 giờ liên tục: mỗi giờ ghi FPS (Shift+D), nhiệt độ máy, RAM của trình duyệt (Task Manager), số lỗi trong nhật ký.
4. 100 lượt người thật liên tiếp với camera.

## 7. Bản quyền / bảo mật / quyền riêng tư

- Không có hệ thống cấp phép trực tuyến → không thể bị khoá giữa sự kiện do mất mạng. Không tự ý thêm hệ thống bản quyền.
- Mã PIN nhân viên lưu dạng băm có muối trong trình duyệt. Đây là khoá tiện dụng, **không phải bảo mật mạnh**, vì PIN 4–8 số có thể dò ngoại tuyến (P2, ghi nhận). Không có mật khẩu Super Admin hay khoá bí mật trong mã giao diện.
- Camera xử lý tại máy, không ghi hình, không gửi đi. Đèn "● CAMERA ĐANG BẬT", tự tắt khi về trang chủ hoặc rảnh 90 s.
- Tài nguyên còn "CẦN XÁC NHẬN" giấy phép: ảnh chú hề, ảnh nhân vật, âm thanh grunt, QR ủng hộ (`docs/GIAY_PHEP_TAI_NGUYEN.md`).

## 8. Đóng băng tính năng

Sau rc.2 nhánh `master` chỉ nhận sửa lỗi, tối ưu, kiểm thử.
**Ngoại lệ do UDIKA yêu cầu sau đó:** MULTIPLAYER ARENA được phát triển trên nhánh riêng `feature/multiplayer` (báo cáo riêng). Không gộp vào bản phát hành trước khi nghiệm thu.
