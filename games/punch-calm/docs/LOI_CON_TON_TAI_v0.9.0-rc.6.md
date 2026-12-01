# PUNCH CALM 0.9.0-rc.6 – DANH SÁCH LỖI / HẠN CHẾ CÒN TỒN TẠI

Mức độ: **P0** chặn phát hành thương mại · **P1** cần sửa trước sự kiện lớn · **P2** cải tiến.
Kết luận: **rc.6 CHƯA đủ điều kiện phát hành thương mại.** Các mục P0 dưới đây đang **BLOCKED / NOT TESTED** vì cần thiết bị thật. Chưa phát hiện lỗi P0 *đã xác nhận* trong phần mềm.

| # | Mức | Hạng mục | Trạng thái | Mô tả / việc cần làm |
|---|---|---|---|---|
| D1 | P0 | Bộ chạy Windows offline thật | **BLOCKED** | Môi trường phát triển không có Internet nên chưa tải được `node.exe` và 2 mô hình AI. **Chưa tạo ra ZIP chạy được thật.** Đã có công cụ một-nhấp `TAO_BO_CHAY_OFFLINE.bat`: luồng đóng gói đã chạy nhiều lần từ rc.4, nhưng **bản thân tệp .bat và .ps1 chưa chạy trên Windows nào** (môi trường không có PowerShell). Lần chạy đầu cần người kiểm tra theo dõi. Kịch bản O1–O6 |
| D2 | P0 | Camera thật (2 tay, găng, ánh sáng yếu, nhanh, che khuất, người ngoài vùng, Windows/Android/iPhone/iPad, độ trễ thật) | **NOT TESTED** | Không có camera. Mọi kiểm thử tự động dùng chạm/chuột, **không thay được nghiệm thu camera**. Kịch bản C1–C11. Công cụ đo có sẵn: Shift+C |
| D3 | P0 | Engine/camera SOLO tách khỏi cửa sổ LED | **PARTIAL** | Đã đạt: **ván không mất** khi đóng / tải lại / mở lại LED hoặc khởi động lại máy chủ. Máy chủ giữ điểm và thời gian, kỹ thuật viên RESUME (8/8 + 3/3 test). Chưa đạt: engine game và camera **vẫn chạy trong cửa sổ LED**. Vì vậy đóng LED thì camera dừng; mở lại thì camera khởi động lại (vài giây), sau đó ván chạy tiếp từ điểm đã giữ. Tách hẳn engine ra tiến trình hoặc cửa sổ riêng (LED chỉ nhận hình) là thay đổi kiến trúc lớn. Chưa làm ở rc.6 để không ảnh hưởng nhận diện. Đề xuất cho rc.7 nếu kết quả L3/L4 trên máy thật chưa chấp nhận được |
| D4 | P0 | Rút HDMI vật lý, LED vật lý, âm thanh loa thật | **NOT TESTED** | Mới thử bằng cửa sổ trình duyệt (đổi kích thước, đóng, tải lại). Kịch bản L1–L8 |
| D5 | P0 | Mất mạng với router và điện thoại thật | **NOT TESTED** | Đã thử 5/10/30/60 giây và nhiều máy rớt cùng lúc bằng proxy TCP giữ kết nối treo (giống router mất sóng): 8/8 PASS. Kịch bản N1–N5 |
| D6 | P0 | Vận hành 8 giờ | **NOT TESTED** | Mới chạy 100 lượt × 2 phiên bản (tua đồng hồ, ~2 giây chơi mỗi lượt). Kịch bản D2 |
| D7 | P1 | Khoá SHA-256 mô hình AI | Hạn chế | Chưa có tệp khoá từ trước (chưa tải lần nào). Lần build đầu tin tệp tải qua HTTPS từ `storage.googleapis.com`, rồi khoá lại. Sau lần build đầu nên giữ `scripts/assets.lock.json` cho các lần sau |
| D8 | P1 | `npm test` trong công cụ build trên Windows | Rủi ro | Script test dùng mẫu `tests/*.test.mjs`, dựa vào Node 22 tự mở rộng mẫu tệp (cmd.exe không làm việc này). Nếu bước 3 báo "không tìm thấy test", gửi nhật ký `release\tao-bo-chay.log` |
| D9 | P2 | Người chơi rớt hẳn giữa trận | Đã xử lý một phần | Kết quả giữ điểm gửi gần nhất. Theo mã, máy chủ gắn cờ `disconnected` cho trọng tài, nhưng màn LED và CSV chưa ghi chữ "rớt mạng" cạnh tên |
| D10 | P2 | Bài độ bền 100 lượt | Hạn chế phương pháp | Engine, LED và bàn điều khiển chạy cùng một tiến trình trình duyệt headless. Heap đo được là của cả trang. Không có GPU, không camera |

## Đã sửa trong rc.6 (trước đây là lỗi)
- C06: kết nối treo nửa vời (socket CLOSING không có sự kiện đóng) làm máy báo "online" mà không gửi được → thêm heartbeat 2 chiều.
- Điểm cuối ván bị bỏ sau 3 giây khi mất mạng → giữ và gửi lại tới khi máy chủ xác nhận.
- Người hoàn thành thử thách sớm bị từ chối điểm cuối (mất điểm) → nhận điểm và gắn cờ `early_finish`.
- Quyền điều khiển ngừng gia hạn sau 30 giây (bàn điều khiển không cập nhật hạn).
- Máy chủ khởi động lại thì kỹ thuật viên mất quyền điều khiển mà không biết → tự nhận lại khi nối lại (nếu không ai khác giữ), và có cảnh báo "Chưa ai giữ quyền điều khiển".
- Ô PROGRAM và thanh trận trên bàn điều khiển không cập nhật điểm trực tiếp.
- Đóng hoặc tải lại LED làm mất ván SOLO.
- T22 Punch Clown 0 điểm: lỗi của bài test (click ngẫu nhiên, sai hàm chọn mục tiêu), không phải lỗi tính điểm. Bài test mới xác nhận điểm, hit, combo, trượt, liên tục, hai tay.
