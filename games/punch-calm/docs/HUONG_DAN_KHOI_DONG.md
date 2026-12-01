# PUNCH CALM 0.9.0-rc.6 – HƯỚNG DẪN KHỞI ĐỘNG (bản sự kiện offline, Windows)

## A. Tạo bộ chạy offline — làm MỘT lần, trên máy Windows CÓ Internet
1. Giải nén ZIP mã nguồn vào thư mục ngắn, không dấu, ví dụ `C:\PunchCalm-src`.
2. Bấm đúp **`TAO_BO_CHAY_OFFLINE.bat`**. Không cần cài Node, Git hay Visual Studio.
   Công cụ tự làm 6 bước, ghi nhật ký vào `release\tao-bo-chay.log`:
   1. Tải Node v22.20.0 bản portable vào `.build-tools\` (không cài vào máy) và đối chiếu SHA-256 với `SHASUMS256.txt` của nodejs.org.
   2. `npm ci`: cài thư viện đúng phiên bản trong `package-lock.json`.
   3. `npm test`: chạy bộ test tự động. Nếu test lỗi thì dừng, không đóng gói.
   4. Đóng gói bản **Người lớn**, gồm:
      - tải 2 mô hình AI MediaPipe. Lần tải đầu tiên ghi mã SHA-256 vào `scripts/assets.lock.json`; các lần build sau phải khớp, lệch là dừng. Nên giữ tệp khoá này lại cho những lần build sau;
      - chép WASM;
      - tải `node.exe` (đối chiếu SHA-256);
      - kiểm tra không còn tài nguyên nào phải tải từ Internet.
   5. Đóng gói bản **Trẻ em**.
   6. Kiểm tra mỗi ZIP có đủ node.exe, máy chủ, WASM và 2 mô hình AI, rồi ghi `release\SHA256SUMS.txt`.
3. Kết quả nằm ở `release\PunchCalm-Offline-0.9.0-rc.6-NguoiLon.zip` và `...-TreEm.zip`.

> Lỗi mạng hoặc tường lửa công ty chặn `nodejs.org`, `registry.npmjs.org` hoặc `storage.googleapis.com`: đổi mạng rồi chạy lại. Tệp đã tải đúng sẽ không phải tải lại.

## B. Trên máy sự kiện — KHÔNG cần Internet
1. Chép ZIP sang máy (USB), **giải nén** (không chạy thẳng trong ZIP), ví dụ vào `D:\PunchCalm`.
2. **Ngắt Internet** (tuỳ chọn, để chắc chắn chạy offline).
3. Bấm đúp **`START PUNCH CALM.bat`**.
   - Lần đầu, Windows có thể hỏi tường lửa. Chọn **Private network** nếu cần điện thoại hoặc máy khác trong LAN.
     Hoặc chạy `MO TUONG LUA (Admin).bat`.
   - Cửa sổ máy chủ hiện địa chỉ LAN và mã PIN. **Giữ cửa sổ này mở suốt sự kiện.**
   - Trình duyệt mở **Bàn điều khiển** (`http://localhost:8780/control`).
4. Kiểm tra nhanh: bấm `KIEM TRA HE THONG.bat`. Nó kiểm tra checksum toàn bộ tệp (phát hiện tệp hỏng khi chép USB), cổng, dung lượng đĩa và chứng chỉ LAN.
5. Tắt: `STOP PUNCH CALM.bat`, hoặc đóng cửa sổ máy chủ.

## C. Kiểm tra "máy sạch, không cache" (bắt buộc trước sự kiện thương mại)
1. Máy Windows chưa từng chạy PUNCH CALM, hoặc xoá dữ liệu trang `localhost:8780`:
   - Chrome/Edge → Cài đặt → Quyền riêng tư → Dữ liệu trang web → xoá `localhost`.
   - Hoặc dùng cửa sổ InPrivate/Ẩn danh.
2. Rút cáp mạng, tắt Wi-Fi.
3. Giải nén ZIP → START. Mở lần lượt 7 trò bằng camera thật (xem `HUONG_DAN_KET_NOI_CAMERA.md`).
4. Ghi kết quả vào phiếu trong `docs/KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md`.

## D. Dữ liệu
`data\` gồm kết quả, phòng, bảng điểm SOLO, cấu hình Show Control, mã PIN, chứng chỉ LAN, media và nhật ký.
**Sao lưu cả thư mục này sau mỗi sự kiện.** Không xoá `data\tls\`: nếu xoá, các điện thoại đã cài chứng chỉ phải cài lại.
