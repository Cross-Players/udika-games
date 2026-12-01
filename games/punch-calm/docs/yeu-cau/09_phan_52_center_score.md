# PHẦN 52. CENTER SCORE DISPLAY – HIỂN THỊ ĐIỂM SỐ LỚN Ở CHÍNH GIỮA MÀN HÌNH

Cập nhật giao diện gameplay của PUNCH CALM.

## 52.1. Yêu cầu bắt buộc

Điểm số hiện tại phải luôn hiển thị **liên tục ở chính giữa màn hình**, với kích thước lớn, rõ ràng và dễ nhìn để người chơi có thể theo dõi ngay trong lúc chơi.

Không chỉ để điểm ở góc trên trái như hiện tại.

Phần điểm số trung tâm phải:

- luôn hiển thị trong suốt ván chơi
- cập nhật theo thời gian thực ngay khi cộng điểm
- dễ đọc trên điện thoại, iPad, laptop, TV, LED và máy chiếu
- không bị mờ nhòe hoặc quá nhỏ
- không bị che bởi popup, hiệu ứng hoặc animation khác

## 52.2. Cách hiển thị

Thiết kế một cụm hiển thị điểm trung tâm gồm:

- nhãn nhỏ: "ĐIỂM"
- số điểm lớn ở dưới
- kiểu chữ đậm, hiện đại, trẻ trung
- màu nổi bật, tương phản cao với background
- có thể dùng viền, đổ bóng và glow nhẹ

Điểm số trung tâm phải là thành phần HUD độc lập, không phải text vẽ tạm thời.

## 52.3. Vị trí

Ưu tiên đặt score ở **chính giữa màn hình**.

Cho phép trong trang quản trị hoặc Theme Studio cấu hình:
- center exact: đúng giữa màn hình
- upper center: giữa nhưng lệch lên trên một chút
- custom position: chỉnh tay nếu cần

Mặc định dùng center exact theo yêu cầu hiện tại.

## 52.4. Hiệu ứng cập nhật điểm

Mỗi khi điểm tăng:
- số điểm trung tâm cập nhật ngay
- có hiệu ứng pop nhẹ hoặc scale nhẹ
- có thể hiện số điểm cộng thêm dạng +10, +20 bay lên ngắn gọn
- không được gây giật lag
- không che quá nhiều vùng xuất hiện mục tiêu

Không sử dụng animation quá nặng.

## 52.5. Không che gameplay

Dù score đặt ở giữa màn hình, cần bảo đảm:
- không làm người chơi khó quan sát mục tiêu
- có thể dùng nền mờ nhẹ hoặc độ trong suốt hợp lý
- lớp score phải đủ nổi bật nhưng không lấn át toàn bộ màn hình

Cho phép bật/tắt các chế độ:
- solid
- translucent
- glow only
- compact
- large center

Mặc định: large center, nền trong mờ nhẹ.

## 52.6. Responsive theo thiết bị

Thiết kế Mobile First.

### Điện thoại
- số điểm phải đủ to
- không bị che bởi tai thỏ hoặc thanh trình duyệt
- vẫn rõ khi chơi bằng camera trước

### iPad
- score trung tâm lớn hơn điện thoại
- vẫn giữ cân đối với vùng chơi

### Laptop / TV / LED
- điểm số phải rất rõ khi nhìn từ xa
- có thể tăng thêm kích thước so với mobile

Không dùng cùng một cỡ chữ cố định cho mọi thiết bị.
Dùng responsive scale theo viewport.

## 52.7. Đồng bộ dữ liệu

Điểm hiển thị ở trung tâm, điểm ở HUD trên cùng, điểm trong kết quả cuối cùng và điểm lưu vào hệ thống phải lấy từ cùng một nguồn dữ liệu.

Không được xảy ra tình trạng:
- điểm giữa màn hình khác điểm góc trên
- điểm hiển thị chậm hơn điểm thật
- animation cũ làm hiện sai điểm
- refresh UI làm nhảy về điểm cũ

## 52.8. Tùy chỉnh quản trị

Trong Theme Studio / Gameplay UI Settings, cho phép chỉnh:
- bật/tắt score trung tâm
- kích thước chữ
- màu chữ
- màu viền
- độ đậm
- glow
- đổ bóng
- độ trong suốt nền
- vị trí
- animation khi cộng điểm
- hiện hoặc ẩn nhãn "ĐIỂM"

Có chế độ preview trực tiếp.

## 52.9. Các lỗi bắt buộc kiểm thử

- điểm không hiện ở giữa màn hình
- điểm hiện nhưng quá nhỏ
- điểm bị che bởi popup hoặc hiệu ứng
- điểm cập nhật chậm
- điểm giữa màn hình khác điểm trên HUD
- animation điểm gây tụt FPS
- điểm bị lệch trên điện thoại dọc/ngang
- điểm bị tai thỏ che
- điểm bị mờ trên LED hoặc máy chiếu
- score layer chặn hitbox hoặc tương tác gameplay
- điểm biến mất khi chuyển level
- điểm bị reset sai khi pause/resume
- điểm hiển thị đè quá mạnh làm khó nhìn mục tiêu

## 52.10. Yêu cầu cuối cùng

Giữ nguyên toàn bộ các chức năng trước đó:
- Offline-first
- camera nhanh
- nhận diện 2 tay
- chỉ tính điểm khi đấm trúng mặt chú hề
- tăng độ khó từ giây thứ 10
- responsive cho điện thoại và laptop
- Theme Studio
- Event Library
- Championship
- hệ thống chúc mừng

Phải sửa trực tiếp mã nguồn và kiểm thử thực tế, không chỉ thêm mockup giao diện.