# PHẦN 48. DYNAMIC CHALLENGE – TĂNG ĐỘ KHÓ VÀ THU NHỎ MỤC TIÊU TỰ ĐỘNG

Cập nhật hệ thống Dynamic Difficulty Engine đã xây dựng trước đó.

Người chơi có thể sử dụng đồng thời hai tay và đeo hai găng tay đấm bốc thông thường, vì vậy không được thiết kế trò chơi quá dễ hoặc giữ nguyên độ khó trong toàn bộ thời gian chơi.

## 48.1. Giai đoạn khởi động

Mặc định 10 giây đầu tiên là giai đoạn khởi động.

- Chú hề có kích thước 100%.
- Xuất hiện chậm.
- Mỗi lần tối đa một chú hề.
- Người chơi làm quen với vị trí năm hộp và cơ chế nhận diện.

Từ giây thứ 10 trở đi, bắt đầu tự động tăng độ khó.

## 48.2. Cấu hình mặc định

| Level | Kích thước đầu hề | Thời gian xuất hiện | Khoảng nghỉ | Số mục tiêu đồng thời tối đa |
|---|---:|---:|---:|---:|
| 1 | 100% | 2.000 ms | 800 ms | 1 |
| 2 | 90% | 1.500 ms | 500 ms | 2 |
| 3 | 80% | 1.200 ms | 300 ms | 2 |
| 4 | 70% | 900 ms | 200 ms | 3 |
| 5 | 60% | 700 ms | 150 ms | 3 |

Đây là cấu hình ban đầu cần benchmark và cân đối sau khi kiểm thử thực tế.

Các thông số phải có thể tùy chỉnh trong trang quản trị.

## 48.3. Thu nhỏ nhân vật

Khi tăng Level:

- Thu nhỏ đầu chú hề.
- Điều chỉnh cổ áo tương ứng.
- Điều chỉnh tỷ lệ lò xo nếu cần.
- Thu nhỏ hitbox tương ứng với vùng đầu chú hề.
- Giữ vị trí nhân vật ở chính giữa hộp.
- Giữ nguyên kích thước năm hộp.
- Giữ nguyên kích thước bảng chữ.
- Giữ nguyên khả năng đọc nội dung và logo.

Không được chỉ thu nhỏ hình ảnh nhưng giữ nguyên hitbox lớn.

Không được thu nhỏ hitbox đến mức camera không thể nhận diện chính xác.

Kích thước vùng tiếp xúc của bàn tay hoặc găng phải được xử lý hợp lý và nhất quán để đảm bảo công bằng.

Chỉ áp dụng kích thước mới cho những mục tiêu xuất hiện tiếp theo. Không đột ngột thu nhỏ một mục tiêu đang được người chơi tương tác.

## 48.4. Tăng độ khó cho hai tay

Từ Level 2, cho phép nhiều chú hề xuất hiện đồng thời.

Tạo các tình huống:

- Hai chú hề xuất hiện ở hai phía.
- Hai chú hề xuất hiện gần nhau.
- Các mục tiêu xuất hiện luân phiên trái và phải.
- Ba mục tiêu xuất hiện lệch thời điểm.
- Chuỗi mục tiêu liên tục trong giai đoạn Final Rush.

Không yêu cầu người chơi phải đấm cả ba mục tiêu cùng một thời điểm khi chỉ có hai tay.

Không tạo thử thách vượt quá tầm với an toàn của người chơi.

Không tăng độ khó bằng cách giảm chất lượng AI hoặc giảm độ nhạy camera.

## 48.5. Tự động phân bổ thời gian

Áp dụng cho ván 30, 60, 90, 120, 180 giây và thời lượng tùy chỉnh.

Mặc định 10 giây khởi động.

Phân bổ thời gian còn lại:

- Level 2: 20%.
- Level 3: 30%.
- Level 4: 30%.
- Level 5: 20%.

Đối với ván quá ngắn, tự động điều chỉnh thời gian khởi động và các giai đoạn để vẫn tạo được đường tăng độ khó hợp lý.

Không hardcode riêng cho từng thời lượng.

## 48.6. Giao diện chuyển Level

Khi chuyển cấp độ, hiển thị hiệu ứng:

- WARM UP – KHỞI ĐỘNG.
- SPEED UP – TĂNG TỐC.
- CHALLENGE – THỬ THÁCH.
- SUPER COMBO – BỨT PHÁ.
- FINAL RUSH – CAO TRÀO.

Hiệu ứng chữ và âm thanh không được che khuất mục tiêu hoặc làm dừng thời gian chơi.

Có thanh tiến trình thể hiện Level hiện tại.

## 48.7. Tùy chỉnh quản trị

Cho phép điều chỉnh:

- Thời gian bắt đầu tăng độ khó.
- Số cấp độ.
- Kích thước nhân vật từng cấp độ.
- Thời gian mục tiêu xuất hiện.
- Khoảng nghỉ.
- Số mục tiêu đồng thời.
- Tốc độ animation.
- Điểm thưởng theo Level nếu thể lệ cho phép.
- Hiệu ứng chuyển cấp.
- Độ khó mặc định.

Có chức năng xem trước và chơi thử.

Lưu toàn bộ cấu hình riêng theo Event ID.

## 48.8. Tính công bằng trong giải đấu

Khóa cấu hình độ khó, kích thước nhân vật và hitbox trước khi bắt đầu giải đấu chính thức.

Tất cả người chơi trong cùng hạng mục phải sử dụng điều kiện tương đương.

Không giảm độ khó riêng cho thiết bị yếu trong chế độ thi đấu.

Nếu thiết bị không đạt yêu cầu nhận diện, tạm dừng hoặc xử lý lượt lỗi kỹ thuật theo thể lệ.

Cân đối lại các ngưỡng danh hiệu Võ sĩ tiềm năng, Võ sĩ hạng nặng, Võ sĩ chuyên nghiệp và Huyền thoại võ đài dựa trên điểm số thực tế của từng thời lượng và cấu hình.

## 48.9. Các lỗi nghiêm trọng cần kiểm thử

- Sau 10 giây không tăng độ khó.
- Chú hề thu nhỏ nhưng hitbox không thay đổi.
- Hitbox nhỏ hơn hình ảnh hiển thị.
- Thu nhỏ nhân vật làm lệch vị trí.
- Nhân vật bị thu nhỏ khi đang được đấm.
- Nhiều mục tiêu xuất hiện làm ghi điểm trùng.
- Tốc độ xuất hiện vượt khả năng camera.
- Không ghi nhận được hai cú đấm đồng thời.
- Level mới làm mất điểm cũ.
- Chuyển Level tạo thêm timer hoặc game loop.
- Thu nhỏ nhân vật làm chữ trên hộp nhỏ theo.
- Tăng độ khó làm FPS giảm.
- Cùng thời lượng nhưng người chơi có cơ hội ghi điểm không tương đương.
- Final Rush tạo mục tiêu không còn đủ thời gian tương tác.
- Khôi phục camera làm reset độ khó.

Bổ sung toàn bộ các trường hợp trên vào Bug Register và Regression Test.

Giữ nguyên toàn bộ yêu cầu về giao diện White Label, Offline-first, camera tốc độ cao, găng tay thông thường, Event Library, Championship, bảng xếp hạng và hệ thống vinh danh.

Phải sửa trực tiếp mã nguồn và kiểm thử, không chỉ bổ sung giao diện cài đặt.