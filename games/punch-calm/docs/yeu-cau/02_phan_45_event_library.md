# PHẦN 45. EVENT LIBRARY – HỆ THỐNG QUẢN LÝ VÀ LƯU TRỮ HỒ SƠ SỰ KIỆN

Xây dựng module Event Library để quản lý toàn bộ các chương trình PUNCH CALM đã tổ chức, đang tổ chức và chuẩn bị tổ chức.

Mỗi sự kiện phải là một hồ sơ độc lập, có dữ liệu, thiết kế, cấu hình và kết quả riêng.

## 45.1. Quản lý sự kiện

Cho phép:

- Tạo sự kiện mới.
- Đổi tên sự kiện.
- Tìm kiếm.
- Lọc theo khách hàng.
- Lọc theo ngày, tháng, năm.
- Lọc theo trạng thái.
- Nhân bản sự kiện.
- Mở lại sự kiện.
- Chỉnh sửa sự kiện chưa khóa.
- Lưu trữ sự kiện.
- Sao lưu.
- Khôi phục.
- Xóa sự kiện có xác nhận.
- Khôi phục sự kiện từ thùng rác.
- Xuất toàn bộ hồ sơ.

Mỗi sự kiện sử dụng Event ID duy nhất.

Một sự kiện có thể chứa nhiều giải đấu, nhiều vòng thi đấu và nhiều trạm.

Phân cấp dữ liệu:

Event → Tournament → Round → Match → Result.

Các sự kiện không được sử dụng chung dữ liệu kết quả một cách ngoài ý muốn.

## 45.2. Thông tin sự kiện

Lưu:

- Tên sự kiện.
- Tên khách hàng.
- Logo.
- Địa điểm.
- Ngày tổ chức.
- Người phụ trách.
- Quy mô người chơi.
- Số trạm.
- Ghi chú vận hành.
- Ngày tạo.
- Ngày cập nhật.
- Trạng thái.

Trạng thái gồm:

- Draft – Bản nháp.
- Preparing – Đang chuẩn bị.
- Ready – Sẵn sàng.
- In Progress – Đang tổ chức.
- Paused – Tạm dừng.
- Completed – Hoàn thành.
- Archived – Đã lưu trữ.
- Trash – Thùng rác.

## 45.3. Lưu toàn bộ cấu hình thiết kế

Mỗi sự kiện lưu riêng:

- Logo khách hàng.
- Background.
- Màu sắc.
- Font chữ.
- Bộ năm chú hề.
- Bộ năm hộp.
- Nội dung chữ.
- Nhạc nền.
- Hiệu ứng âm thanh.
- Thiết kế bảng xếp hạng.
- Thiết kế lễ vinh danh.
- Danh hiệu giải thưởng.

Khi cập nhật tài nguyên thiết kế chung của ứng dụng, không làm thay đổi hình ảnh của các sự kiện cũ đã lưu trữ.

Sử dụng cơ chế asset versioning hoặc snapshot tài nguyên phù hợp.

Có thể tái sử dụng tài nguyên giống nhau để tiết kiệm bộ nhớ, nhưng không được xóa tài nguyên vẫn đang được sự kiện khác tham chiếu.

## 45.4. Lưu toàn bộ cấu hình thi đấu

- Thời lượng.
- Độ khó.
- Năm cấp độ.
- Tốc độ xuất hiện mục tiêu.
- Luật tính điểm.
- Combo.
- Số lượt chơi.
- Số vòng.
- Quy tắc xếp hạng.
- Quy tắc bằng điểm.
- Số người vào chung kết.
- Danh hiệu.
- Cấu hình camera.
- Cấu hình trình chiếu.
- Phiên bản thể lệ.
- Phiên bản ứng dụng.

Lưu snapshot cấu hình của từng lượt thi đấu để có thể kiểm tra lại sau này.

## 45.5. Lưu lịch sử và kết quả

Lưu toàn bộ:

- Danh sách người đăng ký.
- Danh sách check-in.
- Các lượt chơi thử.
- Các lượt thi đấu chính thức.
- Các lượt lỗi kỹ thuật.
- Các lượt bị hủy.
- Các lượt thi đấu lại.
- Kết quả cá nhân.
- Kết quả đồng đội.
- Vòng loại.
- Chung kết.
- Bảng xếp hạng.
- Danh sách người nhận giải.
- Nhật ký điều chỉnh kết quả.
- Nhật ký vận hành.

Không chỉ lưu điểm cao nhất.

Phải có khả năng xem lại lịch sử chi tiết của từng người chơi.

## 45.6. Nhân bản sự kiện

Cho phép sao chép một sự kiện đã có để tạo sự kiện mới.

Mặc định sao chép:

- Thiết kế.
- Logo nếu được chọn.
- Nhân vật.
- Hộp.
- Nội dung.
- Thời lượng.
- Độ khó.
- Luật chơi.
- Danh hiệu.
- Cấu hình trình chiếu.

Không mặc định sao chép:

- Điểm số.
- Lịch sử thi đấu.
- Bảng xếp hạng.
- Người chiến thắng.
- Nhật ký sự kiện.

Danh sách người chơi chỉ được sao chép nếu quản trị viên chủ động lựa chọn.

Event ID mới phải hoàn toàn độc lập.

## 45.7. Auto Save và Auto Backup

Tự động lưu sau mỗi thay đổi cấu hình và mỗi lượt thi đấu hoàn thành.

Không báo lưu thành công nếu dữ liệu chưa được ghi thành công.

Có cơ chế checkpoint cho lượt đang chơi.

Tự động tạo backup định kỳ trong thời gian vận hành, không làm ảnh hưởng FPS hoặc AI nhận diện.

Có nút tạo backup thủ công.

Hỗ trợ lưu trữ:

- IndexedDB.
- Cơ sở dữ liệu nội bộ cho Event Offline.
- File backup độc lập.
- Máy chủ LAN.
- Cloud backup tùy chọn khi có Internet.

Không chỉ dựa vào LocalStorage để lưu kết quả quan trọng.

Kiểm tra dung lượng lưu trữ còn lại trước khi bắt đầu giải đấu.

## 45.8. Xuất toàn bộ hồ sơ sự kiện

Cho phép xuất một file ZIP gồm:

- Thông tin sự kiện.
- Cấu hình game.
- Tài nguyên thiết kế.
- Danh sách người chơi Excel.
- Kết quả chi tiết Excel.
- Bảng xếp hạng Excel.
- Danh sách vinh danh Excel.
- Báo cáo tổng kết PDF.
- Hình ảnh bảng xếp hạng.
- Hình ảnh vinh danh.
- Nhật ký kỹ thuật.
- File backup JSON.
- Manifest mô tả phiên bản dữ liệu.
- Checksum kiểm tra tính toàn vẹn của các file quan trọng.

Hỗ trợ xuất từng phần hoặc toàn bộ.

Không bắt buộc Internet khi xuất hồ sơ.

Không lưu hình ảnh hoặc video camera người chơi mặc định.

## 45.9. Nhập và khôi phục sự kiện

Cho phép nhập file backup từ thiết bị khác.

Kiểm tra:

- Phiên bản dữ liệu.
- Tính toàn vẹn.
- Tài nguyên bị thiếu.
- Event ID.
- Tournament ID.
- Participant ID.
- Match ID.
- Kết quả trùng.
- Xung đột dữ liệu.

Không ghi đè tự động sự kiện đang tồn tại.

Nếu phát hiện trùng Event ID, cung cấp các phương án phù hợp:

- Khôi phục bản sao độc lập.
- Hợp nhất dữ liệu có đối soát.
- Thay thế sau khi đã sao lưu và có xác nhận.

Đảm bảo khôi phục không tạo điểm số trùng.

## 45.10. Khóa và lưu trữ sự kiện

Sau khi kết thúc, quản trị viên xác nhận và khóa kết quả chính thức.

Khi sự kiện đã khóa:

- Không thay đổi điểm tùy tiện.
- Không thay đổi người chiến thắng.
- Không thay đổi thể lệ.
- Không thêm lượt thi đấu vào kết quả chính thức.
- Vẫn được xem báo cáo.
- Vẫn được xuất dữ liệu.
- Vẫn được phát lại màn hình vinh danh.
- Vẫn được nhân bản cấu hình.

Nếu cần điều chỉnh kết quả sau khi khóa, phải có quyền phù hợp, lý do, nhật ký và phiên bản kết quả mới.

Giữ nguyên dữ liệu kết quả đã công bố trước đó.

## 45.11. Các lỗi nghiêm trọng cần phòng ngừa

- ARCHIVE-01: Tạo sự kiện mới làm mất sự kiện cũ.
- ARCHIVE-02: Kết quả bị trộn giữa hai sự kiện.
- ARCHIVE-03: Nhân bản sự kiện mang theo điểm cũ.
- ARCHIVE-04: Xóa tài nguyên làm mất hình ảnh sự kiện cũ.
- ARCHIVE-05: Cập nhật phần mềm làm mất hồ sơ.
- ARCHIVE-06: Backup bị thiếu kết quả.
- ARCHIVE-07: Backup bị hỏng nhưng vẫn báo thành công.
- ARCHIVE-08: Khôi phục tạo kết quả trùng.
- ARCHIVE-09: Import ghi đè sự kiện ngoài ý muốn.
- ARCHIVE-10: Mất dữ liệu khi mất mạng.
- ARCHIVE-11: Bộ nhớ đầy nhưng vẫn báo lưu thành công.
- ARCHIVE-12: Xóa nhầm toàn bộ sự kiện.
- ARCHIVE-13: Thay đổi điểm sau khi đã vinh danh mà không có nhật ký.
- ARCHIVE-14: Báo cáo khác với kết quả đã khóa.
- ARCHIVE-15: Xuất file làm giật game.
- ARCHIVE-16: Auto Backup làm giảm tốc độ camera.
- ARCHIVE-17: Không mở được sự kiện cũ sau khi cập nhật.
- ARCHIVE-18: Tài nguyên sự kiện không tương thích phiên bản mới.
- ARCHIVE-19: Người không có quyền truy cập được dữ liệu khách hàng.
- ARCHIVE-20: Khôi phục sự kiện cũ làm ảnh hưởng sự kiện đang tổ chức.

Các lỗi mất dữ liệu, sai kết quả, trộn sự kiện và khôi phục sai phải được phân loại P0.

## 45.12. Kiểm thử và nghiệm thu

Kiểm thử:

- Tạo 100 sự kiện độc lập.
- Một sự kiện có 500 người chơi.
- Nhiều giải đấu trong một sự kiện.
- Nhân bản sự kiện.
- Lưu trữ và mở lại.
- Xuất backup.
- Nhập backup trên máy khác.
- Mất mạng.
- Mất điện.
- Reload.
- Cập nhật phiên bản.
- Khôi phục sau lỗi.
- Khóa kết quả.
- Xuất báo cáo.
- Kiểm tra dữ liệu giữa các sự kiện.

Không để Event Library làm tăng độ trễ camera, giảm FPS hoặc gây treo gameplay.

Bổ sung module này vào Bug Register, Release Checklist và toàn bộ hệ thống kiểm thử trước khi bàn giao.

Mục tiêu: UDIKA có thể quản lý hàng trăm sự kiện trên cùng một ứng dụng, dễ dàng tìm lại kết quả, tái sử dụng thiết kế và lưu trữ hồ sơ chuyên nghiệp cho từng khách hàng.