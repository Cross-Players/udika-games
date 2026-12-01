# PHẦN 61. ONE-CLICK OFFLINE PLAY – THI ĐẤU OFFLINE TỐI GIẢN

## Mục tiêu

Tối ưu trải nghiệm thi đấu offline để người chơi không phải thực hiện các bước đăng ký phức tạp.

Nguyên tắc:

**NHẬP TÊN – BẤM BẮT ĐẦU – THI ĐẤU – TỰ ĐỘNG LƯU ĐIỂM – TỰ ĐỘNG XẾP HẠNG.**

## 1. Quy trình người chơi

Khi mở OFFLINE ARENA:

- Hiển thị ô nhập tên võ sĩ.
- Chỉ yêu cầu tên võ sĩ là thông tin bắt buộc.
- Có nút BẮT ĐẦU THI ĐẤU.
- Không yêu cầu đăng nhập.
- Không yêu cầu email.
- Không yêu cầu số điện thoại.
- Không yêu cầu mã thành viên.
- Không yêu cầu QR.
- Không yêu cầu chọn đội.
- Không yêu cầu nhập thông tin cá nhân khác.

Sau khi nhập tên và bấm bắt đầu, chuyển thẳng vào giao diện gameplay.

## 2. Tự động tạo dữ liệu

Hệ thống tự tạo:

- Fighter ID.
- Attempt ID.
- Event ID.
- Thời gian bắt đầu.
- Thời gian kết thúc.
- Điểm số.
- Combo.
- Số cú đấm hợp lệ.
- Tỷ lệ chính xác.
- Danh hiệu.
- Trạng thái hoàn thành.

Người chơi không phải nhập các dữ liệu này.

## 3. Xử lý tên trùng

Cho phép nhiều người có cùng tên hiển thị.

Hệ thống vẫn tạo Fighter ID riêng để phân biệt.

Nếu tên đã tồn tại, hiển thị lựa chọn đơn giản:

- Tiếp tục với võ sĩ đã có.
- Tạo võ sĩ mới cùng tên.

Không bắt buộc người chơi thực hiện bước này nếu tên không bị trùng.

Nếu người chơi quay lại thi đấu, cho phép sử dụng hồ sơ cũ để lưu lịch sử thành tích.

## 4. Tự động lưu kết quả

Ngay khi kết thúc lượt:

- Lưu điểm.
- Lưu Combo cao nhất.
- Lưu số cú đấm hợp lệ.
- Lưu thời lượng.
- Lưu thứ hạng tạm thời.
- Lưu lịch sử lượt chơi.

Sử dụng IndexedDB hoặc giải pháp lưu trữ cục bộ phù hợp.

Không chỉ lưu trong bộ nhớ tạm hoặc LocalStorage.

Không yêu cầu người chơi bấm nút lưu.

Chỉ thông báo hoàn thành khi dữ liệu đã được lưu thành công.

## 5. Tự động xếp hạng

Mặc định:

- Mỗi Fighter ID là một võ sĩ.
- Nếu một võ sĩ chơi nhiều lượt, lưu toàn bộ lịch sử.
- Điểm cao nhất được dùng làm điểm xếp hạng mặc định.
- Không cộng dồn nhiều lượt nếu chưa được chủ sàn lựa chọn.
- Cho phép chủ sàn chuyển sang cách tính tổng điểm hoặc điểm trung bình.

Tự động cập nhật:

- Top 3.
- Top 10.
- Top 100.
- Bảng xếp hạng toàn giải.
- Danh hiệu.
- Võ sĩ có Combo cao nhất.

Cho phép lọc và tìm kiếm theo tên võ sĩ.

## 6. Quản lý số lượt chơi

Chủ sàn có thể cấu hình:

- Mỗi võ sĩ 1 lượt.
- Mỗi võ sĩ 2 lượt.
- Mỗi võ sĩ 3 lượt.
- Mỗi võ sĩ 5 lượt.
- Không giới hạn lượt theo cấu hình phòng.

Hệ thống tự theo dõi số lượt của từng Fighter ID.

Nếu đã hết lượt được phép, hiển thị thông báo và không cho bắt đầu lượt mới.

Nếu lượt gặp lỗi kỹ thuật, chủ sàn được quyền cấp lại lượt và hệ thống ghi nhật ký.

## 7. Bảng điều khiển chủ sàn

Hiển thị đơn giản:

- Tổng số võ sĩ.
- Tổng số lượt.
- Số lượt hoàn thành.
- Số lượt đang chơi.
- Số lượt lỗi.
- Top 3.
- Top 10.
- Top 100.
- Danh sách thành tích.

Có bộ lọc:

- Tất cả.
- Đã thi đấu.
- Chưa thi đấu.
- Lượt lỗi.
- Theo điểm số.

Nếu không có danh sách đăng ký trước, không tự suy diễn danh sách người chưa thi đấu từ những người chưa xuất hiện trong dữ liệu.

## 8. Kết thúc giải

Chủ sàn bấm KẾT THÚC GIẢI ĐẤU.

Hệ thống tự động:

- Tổng hợp tất cả kết quả.
- Đối soát lượt.
- Xếp hạng.
- Xác định người vô địch.
- Hiển thị Top 3, Top 10 và Top 100.
- Tạo danh sách vinh danh.
- Lưu hồ sơ sự kiện.
- Cho phép xuất Excel, CSV và PDF.
- Cho phép sao lưu và khôi phục dữ liệu.

## 9. Yêu cầu trải nghiệm

Không tạo thêm nhiều màn hình đăng ký.

Không bắt người chơi nhập nhiều thông tin.

Không yêu cầu Internet.

Không yêu cầu người chơi xác nhận lưu kết quả.

Không làm gián đoạn gameplay vì thống kê.

Không làm chậm camera.

Toàn bộ việc quản lý dữ liệu phải chạy tự động phía sau.

## 10. Kiểm thử

Kiểm tra:

- 1.000 người nhập tên và thi đấu lần lượt.
- Hai người trùng tên.
- Một người chơi nhiều lượt.
- Người chơi đóng game giữa trận.
- Mất điện.
- Mất bộ nhớ.
- Lưu kết quả nhiều lượt liên tiếp.
- Xếp hạng chính xác.
- Xuất báo cáo.
- Mở lại ứng dụng vẫn còn dữ liệu.

**YÊU CẦU CUỐI CÙNG:**

OFFLINE ARENA PHẢI CỰC KỲ ĐƠN GIẢN ĐỐI VỚI NGƯỜI CHƠI NHƯNG ĐẦY ĐỦ VÀ CHÍNH XÁC ĐỐI VỚI CHỦ SÀN.

NGƯỜI CHƠI CHỈ CẦN NHẬP TÊN VÀ THI ĐẤU. MỌI THỨ CÒN LẠI HỆ THỐNG TỰ ĐỘNG XỬ LÝ.