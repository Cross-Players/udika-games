# PHẦN 47. BOXING ACHIEVEMENT – HỆ THỐNG CHÚC MỪNG VÀ DANH HIỆU SAU MỖI LƯỢT CHƠI

Xây dựng hệ thống tự động đánh giá thành tích, trao danh hiệu và hiển thị lời chúc mừng ngay sau khi người chơi hoàn thành lượt chơi PUNCH CALM.

## 47.1. Danh hiệu mặc định

**0–199 điểm: TÂN BINH QUYỀN ANH**

Chúc mừng bạn đã hoàn thành thử thách đầu tiên! Mọi nhà vô địch đều bắt đầu từ những cú đấm đầu tiên. Hãy tiếp tục luyện tập nhé!

**200–499 điểm: VÕ SĨ TRIỂN VỌNG**

Tuyệt vời! Bạn đang sở hữu những phản xạ ấn tượng. Chỉ cần thêm một chút luyện tập, võ đài sẽ là của bạn!

**500–600 điểm: VÕ SĨ TIỀM NĂNG**

Chúc mừng! Bạn đã đạt đến cấp độ Võ sĩ tiềm năng. Với phản xạ như thế này, bạn đã sẵn sàng bước vào đấu trường PUNCH CALM rồi đấy!

**601–1.000 điểm: VÕ SĨ HẠNG NẶNG**

Quá xuất sắc! Tốc độ, sự chính xác và phản xạ của bạn thật đáng kinh ngạc. Bạn đang trên đường trở thành một võ sĩ hạng nặng của PUNCH CALM!

**1.001–1.499 điểm: VÕ SĨ CHUYÊN NGHIỆP**

Chúc mừng! Bạn đã chính thức chinh phục cấp độ Võ sĩ chuyên nghiệp. Một màn trình diễn đầy bản lĩnh với những cú đấm khiến đối thủ phải dè chừng!

**Từ 1.500 điểm trở lên: HUYỀN THOẠI VÕ ĐÀI**

Không thể tin nổi! Bạn đã tạo nên một màn trình diễn đẳng cấp huyền thoại. Võ đài hôm nay đã tìm được chủ nhân thực sự!

Đây là các danh hiệu giải trí trong trò chơi, không phải chứng nhận trình độ boxing thực tế.

## 47.2. Thiết kế màn hình kết quả

Sau khi hoàn thành ván chơi, hiển thị màn hình chúc mừng toàn màn hình với:

- Tên chương trình.
- Logo khách hàng.
- Background sự kiện.
- Họ tên người chơi nếu có.
- Tiêu đề CHÚC MỪNG BẠN.
- Điểm số lớn.
- Danh hiệu đạt được.
- Huy chương hoặc cúp 3D.
- Lời chúc mừng tương ứng.
- Số cú đấm trúng.
- Combo cao nhất.
- Tỷ lệ chính xác.
- Kỷ lục cá nhân nếu có.
- Thứ hạng tạm thời nếu đang thi đấu.
- Số điểm còn thiếu để đạt danh hiệu tiếp theo.

Giao diện phải đẹp, sinh động, dễ đọc trên TV, LED, máy chiếu và điện thoại.

## 47.3. Hiệu ứng theo thành tích

Mỗi cấp độ có bộ hiệu ứng, màu sắc, huy chương, cúp và âm thanh riêng.

Điểm càng cao, hiệu ứng chúc mừng càng ấn tượng.

Hỗ trợ pháo giấy, ngôi sao, cúp vàng, vương miện, ánh sáng sân khấu và tiếng reo hò.

Không sử dụng hiệu ứng quá nặng gây treo ứng dụng.

Có tùy chọn phát lời chúc mừng bằng giọng đọc tiếng Việt từ tài nguyên âm thanh lưu nội bộ.

Không phụ thuộc dịch vụ Text-to-Speech trực tuyến trong chế độ offline.

## 47.4. Tùy chỉnh toàn bộ danh hiệu

Trong trang quản trị, cho phép:

- Thêm danh hiệu.
- Xóa danh hiệu.
- Đổi tên.
- Chỉnh sửa ngưỡng điểm tối thiểu và tối đa.
- Chỉnh sửa lời chúc mừng.
- Upload hình ảnh huy chương.
- Upload hình ảnh cúp.
- Upload file âm thanh.
- Tùy chỉnh màu sắc.
- Tùy chỉnh hiệu ứng.
- Bật hoặc tắt từng danh hiệu.
- Xem trước màn hình chúc mừng.
- Khôi phục danh hiệu mặc định.

Không hardcode danh hiệu và lời chúc mừng trong mã nguồn.

Cho phép lưu bộ danh hiệu riêng cho từng sự kiện.

## 47.5. Danh hiệu theo thời lượng chơi

Các ngưỡng điểm mặc định được thiết lập cho ván 60 giây và luật tính điểm chuẩn.

Khi chơi 30, 90, 120 giây hoặc thời lượng tùy chỉnh, cho phép quản trị viên:

- Thiết lập bộ ngưỡng điểm riêng theo thời lượng.
- Sử dụng điểm chuẩn hóa theo cơ hội ghi điểm.
- Sử dụng ngưỡng điểm cố định nếu chương trình yêu cầu.

Mặc định phải bảo đảm người chơi không gặp bất lợi chỉ vì lựa chọn thời lượng ngắn hơn.

Không tự động nhân ngưỡng điểm theo thời gian nếu số lượng mục tiêu và độ khó không tăng tuyến tính.

## 47.6. Phân biệt danh hiệu thành tích và giải thưởng

Danh hiệu thành tích được xét ngay sau từng lượt chơi.

Danh hiệu vô địch như Tay đấm vĩ đại, Chiến binh thép và các giải chung cuộc chỉ được công bố sau khi ban tổ chức xác nhận kết quả toàn giải.

Không được nhầm lẫn hai hệ thống.

## 47.7. Lưu trữ thành tích

Lưu cùng hồ sơ mỗi lượt chơi:

- Điểm số.
- Danh hiệu đạt được.
- Phiên bản bộ danh hiệu.
- Nội dung lời chúc mừng.
- Thời điểm hoàn thành.
- Kỷ lục cá nhân.
- Event ID.
- Participant ID.
- Match ID.

Khi mở lại sự kiện cũ, phải hiển thị đúng danh hiệu đã được trao tại thời điểm đó.

## 47.8. Phòng ngừa lỗi

Kiểm tra và khắc phục:

- Sai danh hiệu tại các mốc 199, 200, 499, 500, 600, 601, 1.000, 1.001, 1.499 và 1.500 điểm.
- Khoảng điểm bị chồng lấn hoặc bỏ trống.
- Người chơi không nhận được lời chúc mừng.
- Danh hiệu hiển thị không đúng điểm.
- Màn hình kết quả dùng dữ liệu người chơi trước.
- Âm thanh chúc mừng phát trùng.
- Pháo giấy gây giảm FPS hoặc crash.
- Không lưu được thành tích.
- Tự phát chúc mừng khi người chơi chưa hoàn thành.
- Trao danh hiệu cho lượt bị hủy do lỗi kỹ thuật.
- Nhầm danh hiệu cá nhân với chức vô địch giải đấu.
- Thay đổi danh hiệu mới làm sai hồ sơ sự kiện cũ.
- Không hiển thị được màn hình chúc mừng khi mất Internet.

Chỉ công bố kết quả chính thức sau khi dữ liệu lượt chơi được lưu thành công.

Toàn bộ chức năng phải hoạt động offline, giữ nguyên khả năng tùy chỉnh thương hiệu, lưu trữ sự kiện, trình chiếu và tổ chức giải đấu đã thống nhất trước đó.