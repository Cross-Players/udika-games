# PUNCH CALM – Hướng dẫn vận hành sự kiện (bản 0.9.0-rc.4 · OFFLINE FIRST)

> Bản Release Candidate. **Chưa nghiệm thu camera vật lý / LAN trên thiết bị thật** — xem `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.4.md`.
> Kèm theo: `HUONG_DAN_KET_NOI_THIET_BI.md` (điện thoại, iPad, LED) và `XU_LY_SU_CO.md`.

## 1. Chuẩn bị gói (kỹ thuật viên — MỘT lần, trên máy build có Internet)

```bash
npm ci                      # cài thư viện đúng phiên bản trong package-lock.json
npm run package:event       # bản Người lớn / doanh nghiệp → release/PunchCalm-Offline-<phiên bản>-NguoiLon(.zip)
npm run package:event:kids  # bản Trẻ em                   → release/PunchCalm-Offline-<phiên bản>-TreEm(.zip)
```
Lệnh chạy được trên Windows, macOS, Linux (không dùng cú pháp biến môi trường riêng của shell). Tự động:
1. Chép MediaPipe WASM (cả bản dự phòng không SIMD), tải 2 mô hình AI (Pose + Hand), **khoá SHA-256** trong `scripts/assets.lock.json`.
2. Build bản sự kiện: không CDN, không Google Fonts, không analytics, không gửi lỗi/góp ý ra Internet, không nút mạng xã hội.
3. **Kiểm tra offline** (`scripts/audit-offline.mjs`): còn bất kỳ tài nguyên nào tự tải từ Internet → DỪNG.
4. Tải **Node runtime cho Windows** (`node.exe`, đối chiếu SHA-256 nodejs.org, khoá trong `runtime/runtime.lock.json`).
5. Đóng gói + `CHECKSUMS.sha256` + tệp `.zip`. Thiếu WASM / mô hình / phông / âm thanh / runtime → DỪNG, không tạo gói "trông như chạy được".

Máy build không vào được `storage.googleapis.com`? Chép tay 2 tệp `pose_landmarker_lite.task`, `hand_landmarker.task` vào `public/mediapipe/` rồi chạy lại (mã băm vẫn được kiểm).
Gói macOS: `node scripts/fetch-runtime.mjs win-x64 darwin-arm64 darwin-x64` trước khi đóng gói.

## 2. Tại sự kiện (người vận hành — KHÔNG cần Internet, KHÔNG cài gì, KHÔNG dùng dòng lệnh)

1. Giải nén `.zip` ra ổ đĩa (VD `D:\PunchCalm`). **Không** chạy trực tiếp bên trong tệp zip.
2. Bấm đúp **KIEM TRA HE THONG.bat** → đọc KẾT LUẬN. Có dòng LỖI → xem `XU_LY_SU_CO.md`.
3. Bấm đúp **START PUNCH CALM.bat** → cửa sổ đen "PUNCH CALM - MAY CHU" mở, trình duyệt tự mở `http://localhost:8780/`.
   - Lần đầu Windows hỏi quyền mạng: chọn **Private networks** → **Allow** (cần cho điện thoại/LED kết nối; không cần nếu chỉ chơi trên máy này).
   - Đã chạy rồi mà bấm lại: chỉ mở thêm trình duyệt, không khởi động máy chủ thứ hai.
4. Giữ cửa sổ đen **mở** suốt buổi. Kết thúc: bấm **STOP PUNCH CALM.bat** (lưu dữ liệu rồi tắt) hoặc đóng cửa sổ.
5. macOS: bấm **START PUNCH CALM (Mac).command** (lần đầu: chuột phải → Open).

| Cách chơi | Cần mạng? | Địa chỉ |
|---|---|---|
| Chơi đơn (SOLO) trên máy chủ | Không | `http://localhost:8780/` (tự mở) |
| Điện thoại / iPad / máy khác trong phòng | Wi-Fi/LAN nội bộ, **không cần Internet** | `https://<IP-LAN>:8443/` — xem trang `http://<IP-LAN>:8780/ket-noi` |
| Màn LED / TV | như trên | `.../led.html?room=<mã phòng>` |

- **Không** mở trực tiếp tệp `app/index.html` (trình duyệt chặn camera & AI).
- Trình duyệt: Chrome / Edge (Windows, Android), Safari (iPhone, iPad). Lần đầu bấm **Cho phép** camera.
- **Dữ liệu:** kết quả thi đấu Arena ở `data/` (bền vững khi mất điện); thành tích chơi đơn trong trình duyệt của từng máy. Sao lưu: chép cả thư mục `data/` + Cài đặt → 💾 Sao lưu.
- **Đổi từ bản ≤ rc.3** (cổng 8765 → 8780): trình duyệt coi là trang khác → mở bản cũ, Cài đặt → 💾 Sao lưu; mở bản mới, ♻️ Khôi phục.
- **Không có khoá bản quyền / kiểm tra Internet** → không bao giờ bị khoá giữa sự kiện.

## 3. Bố trí khu chơi

- Camera đặt ngang ngực–vai người chơi, nhìn thẳng, không ngược sáng (không quay về cửa sổ/đèn sân khấu).
- Người chơi đứng sao cho **thấy rõ nửa người trên và hai tay giơ ngang** trong khung hình (thường 1,5–2,5 m, tuỳ ống kính — kiểm tra thực tế tại chỗ, không áp một con số cho mọi địa điểm).
- Khoảng trống quanh người chơi đủ duỗi thẳng tay hai bên; người xem đứng phía sau vạch giới hạn, không đứng gần sau lưng người chơi (camera có thể khoá nhầm người).
- Tuyệt đối **không đấm vào màn hình / camera**. Trẻ em chơi phải có người lớn giám sát; khởi động cổ tay, vai trước khi chơi.

## 4. Trong lúc chơi

- Nút **🏠** (góc trái): về trang chủ, chọn trò khác (ván dở không lưu điểm).
- Nút **⏸** : tạm dừng khẩn cấp. Camera mất tín hiệu → game tự dừng đồng hồ và khoá tính điểm.
- Góc dưới trái hiện **● CAMERA ĐANG BẬT** khi camera hoạt động. Ở menu quá 90 giây, camera tự tắt; bấm chơi là bật lại.
- Lỗi camera / AI → hộp thông báo giữa màn hình kèm hướng dẫn và nút **Thử lại / Chơi bằng chạm**.

- **Chất lượng đồ hoạ** (Cài đặt): Tự động / Thấp / Trung bình / Cao. Chỉ đổi hiệu ứng (mảnh vỡ, ánh sáng) — KHÔNG đổi luật, điểm, nhận diện camera. Máy yếu hoặc chạy cả ngày → chọn **Thấp**. Áp dụng từ ván sau.
- Màn TẠM DỪNG (xoay máy, chuyển ứng dụng, cuộc gọi, Esc): chỉ còn thông báo + nút **CHƠI TIẾP** ngay giữa màn hình; điểm và thời gian được giữ.

## 5. Xử lý sự cố nhanh

| Hiện tượng | Xử lý |
|---|---|
| Không bật được camera | Cho phép camera ở biểu tượng ổ khoá thanh địa chỉ; tắt Zoom/Teams/Meet; rút cắm lại camera; bấm Thử lại |
| Báo không tải được AI | Gói thiếu file → chép lại gói từ máy kỹ thuật, đối chiếu `CHECKSUMS.sha256` |
| Nhận sai người | Chỉ một người đứng trong vùng chơi; người khác lùi ra sau |
| Nhận diện chập chờn | Thêm ánh sáng phía trước người chơi, bớt đèn chớp/LED nhấp nháy phía sau |
| Cổng 8780 / 8443 đang bận | Chạy **STOP PUNCH CALM.bat**, hoặc đóng chương trình đang dùng cổng (KIEM TRA HE THONG báo) |
| Camera bị ứng dụng khác chiếm | Hộp lỗi báo "Camera đang bị ứng dụng khác dùng" → tắt Zoom/Teams/Meet/OBS → **Thử lại** |
| Máy nóng / giật sau nhiều giờ | Cài đặt → Chất lượng đồ hoạ **Thấp**; để máy thoáng, cắm sạc; tải lại trang giữa hai lượt (dữ liệu không mất) |
| Mất Internet giữa sự kiện | Không ảnh hưởng nếu đã **Chuẩn bị chơi offline** (hoặc chạy gói sự kiện). Game không có khoá bản quyền trực tuyến → không bị khoá giữa sự kiện |
| Mất điện / máy tắt đột ngột | Bật lại → mở lại bằng bộ khởi động. Lượt chơi đã kết thúc được lưu trong trình duyệt; ván đang dở bị huỷ (không tính) |

## 6. Dữ liệu & quyền riêng tư

- Camera xử lý **ngay trên máy**, không ghi hình, không gửi hình đi đâu. Điểm, tên võ sĩ lưu trong trình duyệt của máy đó.
- Sao lưu: trang quản trị → Sao lưu / Khôi phục (tệp JSON). Làm trước khi xoá dữ liệu trình duyệt hoặc đổi máy.

- **Sao lưu trước MỖI sự kiện và cuối mỗi ngày:** Cài đặt → 💾 Sao lưu (tệp `.json`: lượt chơi, sự kiện, thử thách, cài đặt). Lưu ra USB/ổ mạng.
- **Khôi phục:** Cài đặt → ♻️ Khôi phục từ file. Tệp hỏng / không phải bản sao lưu → báo lỗi, KHÔNG ghi đè dữ liệu đang có.

## 7. Cập nhật phiên bản & Rollback

- Cập nhật: chép gói mới sang **thư mục mới** (VD `PunchCalm-0.9.0-rc.2`), GIỮ thư mục gói cũ. Sao lưu dữ liệu trước khi mở bản mới.
- Rollback tại chỗ (dưới 2 phút): đóng cửa sổ máy chủ bản mới → mở bộ khởi động trong thư mục gói cũ. Dữ liệu trình duyệt dùng chung nếu cùng cổng; thư mục `data/` của Arena: chép từ gói mới sang gói cũ nếu cần giữ kết quả.
- Rollback mã nguồn: mỗi bản có tag git (`v0.9.0-rc.1`, `checkpoint-v0.8.9-pre-rc`, `v0.9.0-rc.2`, `v0.9.0-rc.3`, `v0.9.0-rc.4`) → `git checkout <tag>` rồi `npm run package:event`.

## 8. Thiết bị hỗ trợ (đề xuất — CHƯA nghiệm thu trên thiết bị thật)

| Loại | Cấu hình đề xuất | Trạng thái nghiệm thu |
|---|---|---|
| Laptop/PC Windows 10/11 | Chrome/Edge bản mới, CPU 4 nhân+, RAM 8 GB, webcam 720p+ | NOT TESTED trên máy thật |
| MacBook (Apple Silicon) | Chrome/Safari bản mới, webcam tích hợp | NOT TESTED |
| iPad (iPadOS 16+) | Safari, camera trước | NOT TESTED |
| iPhone (iOS 16+) | Safari, camera trước, xoay ngang | NOT TESTED |
| Android 10+ | Chrome bản mới, máy tầm trung trở lên | NOT TESTED |
| Màn LED / TV | Chỉ hiển thị (HDMI từ PC), 16:9 | NOT TESTED |

Chỉ coi một loại máy là "được hỗ trợ" sau khi chạy đủ bảng nghiệm thu trong báo cáo (camera vật lý, 100 lượt, 8 giờ).
