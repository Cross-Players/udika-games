# NÂNG CẤP HỆ THỐNG TÙY CHỈNH GIAO DIỆN PUNCH CALM THEO TỪNG SỰ KIỆN

Hãy giữ nguyên phong cách đồ họa, năm chú hề 3D và năm hộp theo hình ảnh tham chiếu tôi cung cấp.

Tuy nhiên, không được cố định bất kỳ thành phần nhận diện thương hiệu nào trong mã nguồn. Xây dựng hệ thống tùy chỉnh giao diện White Label để tôi có thể sử dụng cùng một ứng dụng cho nhiều khách hàng khác nhau.

## 1. Background tùy chỉnh

Phần background màu tím hiện tại chỉ là background mặc định.

Bổ sung chức năng:

- Upload backdrop hoặc key visual của chương trình trực tiếp từ máy tính.
- Thay thế toàn bộ background màu tím.
- Hỗ trợ JPG, PNG và WebP.
- Chọn màu nền hoặc gradient.
- Co giãn, cắt ảnh, kéo vị trí và căn chỉnh background.
- Điều chỉnh độ sáng, độ tối và lớp phủ.
- Khôi phục background mặc định.
- Thiết lập background riêng cho màn hình ngang và màn hình dọc.
- Xem trước trên laptop, điện thoại, TV, LED và máy chiếu.

Không để background mới làm thay đổi vị trí hitbox hoặc ảnh hưởng đến tốc độ camera.

## 2. Logo trên mặt năm hộp

Tại mỗi hộp, bổ sung các lựa chọn hiển thị khi chú hề chưa xuất hiện:

- Dấu hỏi mặc định.
- Logo công ty.
- Logo nhà tài trợ.
- Hình ảnh tùy chỉnh.
- Biểu tượng tùy chỉnh.
- Chữ tùy chỉnh.
- Để trống.

Cho phép upload logo công ty một lần và áp dụng cho cả năm hộp.

Đồng thời cho phép tùy chỉnh logo riêng của từng hộp.

Logo phải giữ đúng tỷ lệ, không méo, không bị cắt và không tràn khỏi bảng hiển thị.

Có thể tùy chỉnh màu nền phía sau logo để phù hợp nhận diện khách hàng.

## 3. Logic hiển thị bắt buộc

Khi chú hề chưa xuất hiện:

- Hiển thị logo công ty hoặc dấu hỏi.
- Không hiển thị nội dung chữ.

Khi chú hề xuất hiện:

- Logo hoặc dấu hỏi được thay bằng nội dung chữ.
- Chú hề và chữ xuất hiện đồng thời.

Khi chú hề biến mất:

- Nội dung chữ cũng biến mất đồng thời.
- Logo công ty hoặc dấu hỏi xuất hiện trở lại.

Áp dụng logic này cho cả trường hợp đấm trúng và trường hợp hết thời gian xuất hiện.

Không để chữ và logo chồng lên nhau.

Không sử dụng timer độc lập cho nhân vật, logo và chữ.

Mỗi hộp sử dụng một state machine thống nhất.

## 4. Tùy chỉnh nội dung chữ

Cho phép chỉnh sửa trực tiếp nội dung từng hộp.

Không cố định các chữ Deadline, KPI, Áp lực, Họp hành hoặc Tăng ca trong mã nguồn.

Cho phép:

- Thêm, sửa, xóa nội dung.
- Nhập nhiều nội dung cho mỗi hộp.
- Hiển thị ngẫu nhiên hoặc theo thứ tự.
- Gán nội dung theo từng nhân vật.
- Chỉnh font chữ.
- Chỉnh màu chữ.
- Chỉnh cỡ chữ.
- Chỉnh độ đậm.
- Chỉnh màu nền bảng chữ.
- Chỉnh màu viền.
- Tự động xuống dòng.
- Tự động căn chỉnh cỡ chữ.

Chữ phải hỗ trợ tiếng Việt có dấu, đủ lớn và dễ đọc khi trình chiếu màn hình LED.

## 5. Tùy chỉnh toàn bộ thành phần đồ họa

Cho phép thay đổi:

- Tên game.
- Logo game.
- Logo khách hàng.
- Background.
- Hình ảnh chú hề.
- Linh vật thay thế chú hề.
- Hình ảnh lò xo.
- Hình ảnh năm hộp.
- Màu thân hộp.
- Màu viền từng hộp.
- Kích thước hộp.
- Kích thước nhân vật.
- Khoảng cách giữa các hộp.
- Vị trí các hộp.
- Chiều cao nhân vật bật lên.
- Vị trí đồng hồ.
- Vị trí bảng điểm.
- Màu sắc giao diện.
- Nhạc nền.
- Âm thanh va chạm.
- Hiệu ứng ghi điểm.
- Thiết kế bảng xếp hạng.
- Thiết kế lễ vinh danh.

Không gộp các thành phần này vào một ảnh nền duy nhất.

Sử dụng các lớp đồ họa độc lập.

## 6. Trang quản trị thiết kế – Theme Studio

Xây dựng trang tùy chỉnh giao diện có vùng xem trước trực tiếp.

Cho phép người quản trị kéo thả, co giãn, căn chỉnh vị trí các thành phần mà không cần biết lập trình.

Có chức năng hoàn tác, làm lại, lưu mẫu và khôi phục mặc định.

Có chế độ chạy thử animation chú hề, logo và chữ mà không cần mở camera.

Có thể xem trước toàn bộ giao diện trước khi đưa vào sử dụng chính thức.

## 7. Lưu thiết kế riêng cho từng sự kiện

Kết nối với Event Library.

Mỗi sự kiện phải có bộ background, logo, nội dung, nhân vật, hộp, màu sắc, âm thanh và bố cục độc lập.

Ví dụ:

- Sự kiện A sử dụng backdrop và logo của công ty A.
- Sự kiện B sử dụng backdrop và logo của công ty B.
- Chế độ chơi tự do sử dụng background tím và dấu hỏi mặc định.

Khi mở lại sự kiện A, hệ thống phải khôi phục chính xác thiết kế của sự kiện A.

Không để việc chỉnh sửa sự kiện B làm thay đổi sự kiện A.

Có chức năng nhân bản thiết kế để tái sử dụng cho các chương trình sau.

## 8. Tối ưu hiệu năng

Toàn bộ hình ảnh tùy chỉnh phải được lưu nội bộ để chơi offline.

Tối ưu ảnh tải lên, tạo phiên bản phù hợp với độ phân giải thiết bị.

Preload và decode toàn bộ tài nguyên trước khi chơi.

Không tải lại background, logo, nhân vật hoặc font chữ trong mỗi frame.

Không để ảnh backdrop dung lượng lớn làm chậm AI hoặc giảm FPS.

Ưu tiên giao diện đẹp nhưng nhẹ, sử dụng sprite 3D dựng sẵn.

Khóa các thay đổi bố cục, kích thước mục tiêu và cấu hình ảnh hưởng đến tính công bằng trong lúc thi đấu.

## 9. Kiểm thử bắt buộc

Kiểm tra các lỗi:

- Background bị mất khi offline.
- Logo bị méo.
- Logo sai công ty.
- Chữ xuất hiện nhầm hộp.
- Logo và chữ chồng lên nhau.
- Chú hề biến mất nhưng chữ không biến mất.
- Hộp không trở lại logo ban đầu.
- Thay nhân vật gây lệch hitbox.
- Thay background gây giật lag.
- Mở lại sự kiện bị sai thiết kế.
- Nhân bản sự kiện làm mất tài nguyên cũ.
- Upload ảnh lớn làm treo ứng dụng.
- Thay đổi tỷ lệ màn hình làm cắt mất hộp.
- Lưu thất bại nhưng vẫn thông báo thành công.

Phải kiểm thử và sửa trực tiếp mã nguồn.

Giữ nguyên toàn bộ các yêu cầu đã thống nhất trước đó về offline, camera nhanh, nhận diện hai tay đeo găng đấm bốc thông thường, thời lượng tùy chỉnh, năm cấp độ, giải đấu 10–500 người, bảng xếp hạng, vinh danh và lưu trữ sự kiện.

Mục tiêu là tôi chỉ cần tạo sự kiện mới, upload backdrop, upload logo, nhập nội dung và bấm lưu là có ngay một phiên bản game mang thương hiệu của khách hàng, không cần chỉnh sửa mã nguồn.