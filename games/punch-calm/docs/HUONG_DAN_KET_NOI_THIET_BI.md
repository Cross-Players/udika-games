# PUNCH CALM – Kết nối điện thoại, iPad, máy tính, màn LED (mạng nội bộ, KHÔNG cần Internet)

> Bản 0.9.0-rc.4. Phần cài chứng chỉ trên iPhone/iPad/Android **chưa được nghiệm thu trên thiết bị thật** (máy kiểm thử không có thiết bị). Làm thử đầy đủ một lần trước sự kiện.

## 1. Vì sao phải cài chứng chỉ?
Trình duyệt **chỉ cho bật camera trên trang HTTPS** (hoặc `localhost`). Điện thoại mở game từ máy chủ trong phòng nên cần HTTPS.
Máy chủ PUNCH CALM tự tạo một **chứng chỉ gốc nội bộ (CA) riêng cho máy này** ở lần chạy đầu (lưu trong `data/tls/`, hạn 10 năm)
và tự cấp chứng chỉ cho địa chỉ LAN hiện tại (tự cấp lại khi đổi Wi-Fi / đổi IP).
- Mỗi thiết bị cài CA **một lần**. Không cần tắt bảo mật trình duyệt, không cần "bỏ qua cảnh báo".
- CA chỉ dùng trong mạng nội bộ của sự kiện; khoá riêng không rời máy chủ. Sau sự kiện có thể gỡ CA khỏi thiết bị (mục 6).
- **Đừng xoá `data/tls/`** — xoá là tạo CA mới, mọi thiết bị phải cài lại.

## 2. Chuẩn bị mạng
- Máy chủ và mọi thiết bị **cùng một Wi-Fi / router** (không cần Internet — router không cắm WAN vẫn chạy).
- Tránh Wi-Fi khách/"Guest" và Wi-Fi công cộng: thường **chặn các máy nói chuyện với nhau** (client isolation) → điện thoại không thấy máy chủ.
- Windows: Wi-Fi/LAN của máy chủ đặt là **Private** (Settings → Network → chọn mạng → Private). Nếu điện thoại không vào được: chuột phải **MO TUONG LUA (Admin).bat** → Run as administrator (mở cổng 8780, 8443 chỉ cho mạng Private).
- Router nên đặt IP cố định (DHCP reservation) cho máy chủ để địa chỉ không đổi giữa các buổi.

## 3. Trang kết nối
Trên điện thoại, mở **`http://<IP-LAN>:8780/ket-noi`** (IP hiện trong cửa sổ máy chủ, trong "KIEM TRA HE THONG" và trên trang chủ phòng thi đấu).
Trang có: nút tải chứng chỉ, hướng dẫn từng hệ điều hành, mã QR mở game qua HTTPS.

## 4. Cài chứng chỉ (một lần mỗi thiết bị)
**iPhone / iPad (Safari — bắt buộc dùng Safari để tải):**
1. Trang kết nối → **Tải hồ sơ chứng chỉ (iPhone/iPad)** → Cho phép.
2. Cài đặt → *Đã tải về hồ sơ* → Cài đặt → nhập mật mã máy.
3. Cài đặt → Cài đặt chung → Giới thiệu → **Cài đặt tin cậy chứng nhận** → bật **PUNCH CALM LAN CA**. (Thiếu bước này Safari vẫn báo không an toàn.)

**Android (Chrome):** tải **chứng chỉ (.crt)** → Cài đặt → Bảo mật → Mã hoá & thông tin xác thực → Cài đặt chứng chỉ → **Chứng chỉ CA** → chọn tệp. (Tên menu khác nhau theo hãng; Android yêu cầu máy có khoá màn hình.)

**Windows (máy khác / máy LED):** mở tệp `.crt` → Install Certificate → Local Machine → *Trusted Root Certification Authorities*.

**macOS:** mở tệp `.crt` → Keychain *System* → mở chứng chỉ → Trust → *Always Trust*.

## 5. Vào game / phòng thi đấu
- Quét **QR trên màn hình phòng chờ** (máy chủ tạo QR từ địa chỉ LAN HTTPS thật — không dùng dịch vụ rút gọn link) hoặc nhập mã phòng 6 số.
- Màn LED: mở `https://<IP-LAN>:8443/led.html?room=<mã>` trên máy nối LED (hoặc `http://localhost:8780/led.html?room=<mã>` nếu LED cắm vào chính máy chủ — không cần chứng chỉ).

## 6. Giới hạn nền tảng (nói rõ, không có cách vượt)
| Trường hợp | Ảnh hưởng | Cách làm |
|---|---|---|
| Không cài chứng chỉ | Trang HTTPS báo "không riêng tư"; camera có thể bị chặn | Cài CA (mục 4). Không hướng dẫn khách bỏ qua cảnh báo bảo mật |
| Thiết bị do công ty quản lý (MDM) cấm cài CA | Không bật được camera qua LAN | Dùng thiết bị khác, hoặc chơi trực tiếp trên máy chủ (localhost) |
| Wi-Fi có client isolation | Không kết nối được | Dùng router riêng của sự kiện |
| Đổi mạng giữa buổi | Máy chủ tự cấp chứng chỉ mới cho IP mới; QR tự đổi | Thiết bị quét lại QR (CA không phải cài lại) |
| Gỡ CA sau sự kiện | — | iOS: Cài đặt → Cài đặt chung → VPN & Quản lý thiết bị → xoá hồ sơ. Android: Thông tin xác thực người dùng → xoá |
