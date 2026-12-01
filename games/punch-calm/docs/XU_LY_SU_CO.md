# PUNCH CALM – Xử lý sự cố (bản 0.9.0-rc.4, offline)

Bước đầu tiên luôn là: bấm **KIEM TRA HE THONG.bat** và đọc dòng LỖI / CẢNH BÁO.

| Hiện tượng | Nguyên nhân thường gặp | Xử lý |
|---|---|---|
| START báo "Thiếu runtime\node.exe" | Gói chép thiếu / bị antivirus cách ly | Chép lại gói đầy đủ; KIEM TRA → dòng "Toàn vẹn gói". Không tắt antivirus — thêm thư mục PUNCH CALM vào danh sách cho phép nếu IT đồng ý |
| "Không mở được cổng 8780: EADDRINUSE" | PUNCH CALM đang chạy ở cửa sổ khác / chương trình khác dùng cổng | STOP PUNCH CALM.bat rồi START lại |
| "Toàn vẹn gói: N tệp sai" | Chép USB lỗi | Chép lại gói, giải nén lại |
| "Thư mục dữ liệu: EACCES/EPERM" | Chạy trong tệp zip / thư mục chỉ đọc (Program Files) | Giải nén ra `D:\PunchCalm` hoặc Desktop |
| "ổ sắp đầy" / `/arena/health` báo lưu trữ LỖI | Ổ đầy, mất quyền ghi | Giải phóng ổ. Kết quả chưa ghi được giữ trong bộ nhớ, tự ghi lại 5 giây/lần; KHÔNG tắt máy chủ cho tới khi hết lỗi |
| Điện thoại không mở được trang | Khác Wi-Fi, Wi-Fi khách, tường lửa | Cùng Wi-Fi; MO TUONG LUA (Admin).bat; mạng Private; thử `http://<IP>:8780/ket-noi` |
| Điện thoại báo "Kết nối không riêng tư" | Chưa cài / chưa tin cậy CA | `HUONG_DAN_KET_NOI_THIET_BI.md` mục 4 (iPhone: nhớ bước "Cài đặt tin cậy chứng nhận") |
| QR trong phòng chờ trỏ sai địa chỉ | Máy chủ có nhiều card mạng (VPN, máy ảo) | Tắt VPN/card ảo; trang `/ket-noi` liệt kê mọi IP — chọn IP cùng dải Wi-Fi |
| Báo "không tải được AI" | Gói thiếu mô hình | Chép lại gói; KIEM TRA dòng "Tệp game + AI offline" |
| Mất Wi-Fi giữa trận | — | Máy vẫn chơi tiếp, tự nối lại khi có mạng; điểm chốt gửi trong thời gian ân hạn |
| Máy chủ tắt / khởi động lại giữa trận | Mất điện, đóng nhầm | START lại: phòng & trận được khôi phục, các máy tự kết nối lại; kết quả đã xác nhận không mất |
| Mất điện máy chủ | — | Kết quả đã ghi (fsync) còn nguyên; dòng ghi dở bị bỏ qua khi đọc; `rooms.json` hỏng được cất sang `rooms.json.corrupt-*` và khởi động sạch |
| Camera / nhận diện | — | Xem `HUONG_DAN_VAN_HANH_SU_KIEN.md` mục 5 |

Nhật ký: cửa sổ máy chủ; `data/audit.jsonl` (sự kiện phòng, cờ điểm bất thường). Gửi kèm khi báo lỗi cho kỹ thuật.

**Lưu ý về chống gian lận:** máy chủ kiểm tra tính hợp lý của điểm (tốc độ tăng điểm, số cú/giây, điểm/cú, combo, điểm chốt sớm, điểm trong lúc tạm dừng) và **gắn cờ** để trọng tài xem — đây KHÔNG phải chống gian lận tuyệt đối (điểm do máy người chơi tính). Trọng tài quyết định cuối cùng.
