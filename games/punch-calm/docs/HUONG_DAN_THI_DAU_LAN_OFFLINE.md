# PUNCH CALM 0.9.0-rc.7 – THI ĐẤU LAN OFFLINE (1 vs 1 · 4 người tự do · 2 vs 2)

> Không cần Internet. Tất cả máy nằm trong **cùng một mạng LAN hoặc Wi-Fi nội bộ** (router riêng của sự kiện, không cần đường truyền ra ngoài).
> Đã kiểm thử tự động đầu cuối qua Show Control (xem báo cáo rc.6). **Chưa thử với router và điện thoại thật cho bản rc.6.**

## 1. Chuẩn bị mạng
1. Dùng **router riêng**. Tắt "AP/Client isolation" (cách ly thiết bị), vì nếu bật thì các máy không thấy nhau.
2. Laptop chủ (máy chạy `START PUNCH CALM.bat`): cắm **dây LAN** vào router nếu được. Đặt IP tĩnh hoặc giữ DHCP cố định.
3. Lần đầu: chạy `MO TUONG LUA (Admin).bat` để mở cổng 8780 (HTTP) và 8443 (HTTPS) cho mạng Private.

## 2. Kết nối máy người chơi
- Màn hình máy chủ và cảnh **QR / Phòng chờ** trên LED hiện **mã QR + địa chỉ LAN** (`https://<IP>:8443/...`).
- Điện thoại và máy tính bảng cần cài **chứng chỉ LAN một lần** để được dùng camera qua HTTPS. Trang **/ket-noi** hướng dẫn từng nền tảng (xem `HUONG_DAN_KET_NOI_THIET_BI.md`).
- Laptop hoặc máy tính khác có thể vào thẳng địa chỉ LAN.

## 3. Quy trình một trận (khớp với các nút trên Bàn điều khiển)
1. **Tạo phòng** trên máy chủ phòng (hoặc bất kỳ máy nào): Thi đấu → TẠO PHÒNG.
   - Chọn trò, thời gian, **Thể thức**: 1 vs 1 / Tự do (tối đa 4) / Đồng đội 2 vs 2.
2. Người chơi quét **QR** trên LED, hoặc nhập mã phòng 6 số → nhập tên → **Sẵn sàng (camera)**.
   - 2 vs 2: chủ phòng chia đội ở phòng chờ.
3. Bàn điều khiển → **Trận ARENA** → chọn phòng.
   - TAKE cảnh **QR / Phòng chờ**: LED hiện mã, QR và danh sách người đã sẵn sàng.
4. Nếu dùng loa sân khấu: Cấu hình nâng cao → Âm thanh → **Tắt tiếng máy người chơi**.
5. TAKE cảnh **Gameplay (ARENA)** → **START**: mọi máy đếm ngược và vào trận cùng lúc.
6. **PAUSE / RESUME** khi cần. Khi đang PAUSE, không máy nào được cộng điểm.
7. **KẾT THÚC** (bấm 2 lần trong 10 giây). Điểm chốt **một lần**, không nhận điểm sau khi chốt.
8. Cảnh **Kết quả** ghi "KẾT QUẢ TẠM – CHỜ TRỌNG TÀI XÁC NHẬN".
   - Trọng tài mở `/referee` (PIN trọng tài) → **Xác nhận** (hoặc Huỷ / Đấu lại).
9. **Vinh danh** chỉ phát được sau khi trọng tài xác nhận.
   - Đồng điểm hạng 1 thì hiện **ĐỒNG VÔ ĐỊCH**.
   - 2 vs 2 xếp theo **tổng điểm đội**; điểm đội = tổng điểm hai thành viên.

## 4. Sự cố mạng
| Tình huống | Hệ thống làm gì |
|---|---|
| Một hay nhiều máy mất Wi-Fi 5–60 giây | Máy đó tiếp tục chơi và giữ điểm tại chỗ. Phát hiện kết nối chết trong ≤ 7 giây và tự kết nối lại. Khi có mạng thì đồng bộ. **Không cộng trùng điểm** |
| Mất mạng đúng lúc hết giờ | Máy giữ điểm cuối và **gửi lại cho tới khi máy chủ xác nhận** |
| Người chơi đóng hẳn máy giữa trận | Giữ điểm đã gửi gần nhất trong kết quả. Trận của những người khác không bị ảnh hưởng |
| Kỹ thuật viên mất mạng đột ngột | Quyền điều khiển tự hết hạn sau ~30 giây. Máy khác bấm **Nhận quyền điều khiển**. QUẢN TRỊ có thể giành quyền ngay |
| Máy chủ khởi động lại | Phòng, kết quả đã chốt và cảnh LED được khôi phục. Các máy tự kết nối lại |

## 5. Lưu ý
- Kết quả **chưa được trọng tài xác nhận thì không lên Vinh danh**.
- Mỗi người chơi một thiết bị và một camera. Nhận diện chạy trên chính thiết bị đó; video không đi qua mạng.
