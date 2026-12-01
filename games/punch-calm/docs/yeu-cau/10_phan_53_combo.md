# PHẦN 53. COMBO SYSTEM – CHUỖI ĐẤM LIÊN HOÀN VÀ ĐIỂM THƯỞNG

Bổ sung hệ thống Combo vào ứng dụng PUNCH CALM nhằm tăng tính hấp dẫn, tạo cảm xúc, khuyến khích người chơi phối hợp cả hai tay và duy trì chuỗi cú đấm chính xác liên tiếp.

Không chỉ đơn thuần hiển thị điểm số khi người chơi đấm trúng. Cần có các cột mốc thành tích, hiệu ứng hình ảnh, âm thanh cổ vũ và điểm thưởng.

## 53.1. Các mốc Combo mặc định

| Combo liên tiếp | Hiệu ứng hiển thị | Điểm thưởng thêm |
|---|---|---:|
| 5 | PERFECT! – Hoàn hảo! | 0 |
| 8 | MEGA COMBO! – Phản xạ siêu đỉnh! | 0 |
| 10 | SUPER COMBO! – Chuỗi đấm xuất sắc! | +50 |
| 15 | UNSTOPPABLE! – Không thể ngăn cản! | +75 |
| 20 | MONSTER COMBO! – Bùng nổ sức mạnh! | +100 |
| 30 | LEGENDARY! – Huyền thoại võ đài! | +200 |

Các mức điểm thưởng được cộng thêm ngoài điểm của cú đấm hợp lệ.

Ví dụ: Nếu một cú đấm được 20 điểm, khi người chơi thực hiện cú đấm thứ 10 liên tiếp thì được cộng 20 điểm của cú đấm và 50 điểm thưởng Combo, tổng cộng 70 điểm.

Các thông số trên phải có thể tùy chỉnh trong trang quản trị.

## 53.2. Quy tắc tính Combo

- Mỗi cú đấm hợp lệ trúng vùng khuôn mặt chú hề được tăng Combo thêm 1.
- Nhận diện độc lập cả hai tay.
- Hai tay đấm đồng thời vào hai mục tiêu hợp lệ được tăng Combo thêm 2.
- Hai tay đấm cùng một mục tiêu chỉ được tính một lần.
- Không tính Combo khi chạm vào tóc, mũ, cổ áo, lò xo hoặc hộp.
- Không tính Combo khi giữ tay đứng yên trước mục tiêu.
- Không tính Combo khi chú hề chưa xuất hiện hoặc đã biến mất.
- Không tính nhiều Combo cho cùng một cú đấm.
- Không reset Combo khi chuyển Level.
- Không reset điểm số đã đạt được khi mất Combo.

Nếu người chơi đấm trượt hoặc bỏ lỡ mục tiêu hợp lệ, chuỗi Combo trở về 0 theo thể lệ mặc định.

Cho phép quản trị viên lựa chọn quy tắc reset Combo:

- Reset khi đấm trượt.
- Reset khi bỏ lỡ mục tiêu.
- Reset khi xảy ra một trong hai trường hợp trên.
- Reset sau một khoảng thời gian không ghi được điểm.

Không coi lỗi mất nhận diện camera hoặc dữ liệu AI thiếu độ tin cậy là cú đấm trượt của người chơi.

## 53.3. Quy tắc điểm thưởng

Mỗi mốc Combo chỉ được nhận điểm thưởng một lần trong cùng một chuỗi Combo.

Không cộng lại 50 điểm thưởng ở mỗi frame khi Combo đang bằng 10.

Nếu người chơi mất Combo rồi xây dựng lại một chuỗi mới, cho phép nhận lại phần thưởng khi đạt mốc tương ứng, nếu thể lệ cho phép.

Không bỏ sót mốc thưởng khi hai tay ghi điểm đồng thời. Ví dụ Combo tăng từ 9 lên 11 thì vẫn phải nhận thưởng của mốc 10.

Cho phép quản trị viên giới hạn số lần nhận thưởng hoặc tổng điểm thưởng Combo trong một ván.

Lưu riêng:

- Điểm cơ bản.
- Điểm thưởng Combo.
- Điểm thưởng độ chính xác nếu có.
- Tổng điểm cuối cùng.
- Combo hiện tại.
- Combo cao nhất.
- Số lần đạt từng mốc Combo.

## 53.4. Thiết kế hiệu ứng Combo

Sử dụng hình ảnh tham chiếu được cung cấp.

Phong cách thiết kế:

- Game arcade trẻ trung.
- Chữ 3D nổi bật.
- Màu sắc rực rỡ.
- Viền neon.
- Tia sét.
- Ngôi sao.
- Hiệu ứng lửa.
- Vương miện.
- Ánh sáng vàng.
- Pháo giấy ở các mốc cao.

Mỗi mốc Combo phải có thiết kế riêng, mức độ ấn tượng tăng dần.

Combo 5: PERFECT! xuất hiện với hiệu ứng ngôi sao.

Combo 8: MEGA COMBO! xuất hiện với hiệu ứng tia sét.

Combo 10: SUPER COMBO ×10 xuất hiện kèm dòng +50 ĐIỂM THƯỞNG.

Combo 15: UNSTOPPABLE! xuất hiện với hiệu ứng tăng tốc.

Combo 20: MONSTER COMBO! xuất hiện với hiệu ứng lửa và ánh sáng.

Combo 30: LEGENDARY! xuất hiện với vương miện và hiệu ứng chiến thắng.

Chỉ hiển thị hiệu ứng của mốc vừa đạt được, không hiển thị đồng thời toàn bộ các mốc như trong ảnh minh họa.

## 53.5. Vị trí hiển thị

Điểm tổng luôn hiển thị lớn ở chính giữa màn hình theo yêu cầu tại Phần 52.

Thông báo Combo ưu tiên xuất hiện ngay phía trên hoặc bên cạnh điểm tổng.

Không che khuất:

- Điểm tổng.
- Đồng hồ.
- Khuôn mặt chú hề.
- Năm hộp.
- Nội dung chữ.
- Các mục tiêu đang xuất hiện.

Thông báo Combo chỉ xuất hiện ngắn khoảng 0,8–1,2 giây rồi tự biến mất.

Không dừng trò chơi để hiển thị Combo.

Không làm gián đoạn quá trình nhận diện camera.

Nếu nhiều mốc đạt được trong thời gian ngắn, quản lý hiệu ứng theo mức độ ưu tiên, không tạo hàng đợi animation kéo dài.

## 53.6. Hiệu ứng cộng điểm trung tâm

Khi đạt Combo 10:

- Hiển thị SUPER COMBO ×10.
- Xuất hiện dòng +50 ĐIỂM THƯỞNG.
- Điểm tổng ở giữa màn hình cập nhật ngay lập tức.
- Số điểm có hiệu ứng nảy nhẹ.
- Phát âm thanh chiến thắng ngắn.
- Sau đó trở về trạng thái gameplay bình thường.

Áp dụng tương tự cho các mốc Combo khác.

Không để animation đếm điểm làm chậm việc hiển thị điểm thực tế.

Điểm giữa màn hình và điểm lưu vào kết quả phải đồng nhất.

## 53.7. Âm thanh và giọng nói cổ vũ

Bổ sung âm thanh hoặc giọng đọc:

- Perfect!
- Mega Combo!
- Super Combo!
- Unstoppable!
- Monster Combo!
- Legendary!
- Tuyệt vời!
- Quá xuất sắc!
- Bạn thật đỉnh!

Cho phép lựa chọn tiếng Việt hoặc tiếng Anh.

Tất cả âm thanh phải được lưu nội bộ, tải trước và hoạt động offline.

Không sử dụng dịch vụ đọc chữ trực tuyến trong quá trình chơi.

Không để nhiều giọng nói phát chồng lên nhau.

## 53.8. Tùy chỉnh trong trang quản trị

Tạo mục COMBO SETTINGS trong Theme Studio hoặc Event Settings.

Cho phép:

- Bật hoặc tắt hệ thống Combo.
- Thêm mốc Combo.
- Xóa mốc Combo.
- Chỉnh số cú đấm liên tiếp.
- Chỉnh tên Combo.
- Chỉnh nội dung cổ vũ.
- Chỉnh số điểm thưởng.
- Chỉnh màu chữ.
- Chỉnh hình ảnh hiệu ứng.
- Chỉnh âm thanh.
- Chỉnh thời gian hiển thị.
- Chỉnh quy tắc mất Combo.
- Chỉnh giới hạn điểm thưởng.
- Xem trước hiệu ứng.
- Khôi phục cấu hình mặc định.

Toàn bộ cấu hình phải được lưu riêng cho từng sự kiện trong Event Library.

## 53.9. Responsive và hiệu năng

Ưu tiên điện thoại và iPad, đồng thời hỗ trợ laptop, TV, màn hình LED và máy chiếu.

Hiệu ứng Combo phải đẹp nhưng nhẹ.

- Sử dụng sprite hoặc hình ảnh dựng sẵn.
- Preload tài nguyên trước khi bắt đầu.
- Không tải hình ảnh hoặc âm thanh qua mạng khi đạt Combo.
- Không tạo thêm game loop.
- Không tích lũy particle.
- Không tạo animation quá nặng.
- Không làm giảm tốc độ nhận diện hai tay.
- Không làm tăng độ trễ cú đấm.
- Có chế độ hiệu ứng đơn giản dành cho thiết bị yếu.

Mất Internet không được ảnh hưởng đến hệ thống Combo.

## 53.10. Thống kê và vinh danh

Bổ sung vào màn hình kết quả:

- Tổng cú đấm trúng.
- Combo cao nhất.
- Tổng điểm thưởng Combo.
- Số lần đạt Perfect.
- Số lần đạt Super Combo.
- Số lần đạt Legendary.
- Danh hiệu cá nhân đạt được.

Trong chế độ giải đấu, bổ sung danh hiệu VUA COMBO hoặc BẬC THẦY LIÊN HOÀN dành cho người đạt chuỗi Combo cao nhất theo thể lệ.

Phân biệt rõ danh hiệu Combo cá nhân với danh hiệu vô địch toàn giải.

## 53.11. Các lỗi nghiêm trọng phải kiểm thử

- COMBO-01: Đấm trúng nhưng không tăng Combo.
- COMBO-02: Đấm trượt vẫn tăng Combo.
- COMBO-03: Một cú đấm làm tăng nhiều Combo.
- COMBO-04: Hai tay đấm hai mục tiêu nhưng chỉ tính một.
- COMBO-05: Hai tay đấm cùng mục tiêu bị tính trùng.
- COMBO-06: Đạt Combo 10 nhưng không cộng 50 điểm.
- COMBO-07: Cộng điểm thưởng nhiều lần tại cùng một mốc.
- COMBO-08: Bỏ sót mốc thưởng khi Combo tăng đồng thời.
- COMBO-09: Mất Combo làm mất toàn bộ điểm đã đạt.
- COMBO-10: Chuyển Level làm reset Combo.
- COMBO-11: Mất mạng làm reset Combo.
- COMBO-12: Mất camera làm mất Combo ngoài quy định.
- COMBO-13: Chơi lại vẫn giữ Combo của người trước.
- COMBO-14: Hiệu ứng che khuôn mặt chú hề.
- COMBO-15: Hiệu ứng làm giật lag camera.
- COMBO-16: Âm thanh phát chồng lên nhau.
- COMBO-17: Điểm tổng không khớp điểm thưởng.
- COMBO-18: Điểm trên màn hình khác dữ liệu lưu trữ.
- COMBO-19: Cộng điểm thưởng sau khi hết giờ.
- COMBO-20: Cấu hình Combo của sự kiện này ảnh hưởng sự kiện khác.
- COMBO-21: Thay đổi luật Combo giữa giải đấu chính thức.
- COMBO-22: Vinh danh nhầm người có Combo cao nhất.

Bổ sung các lỗi trên vào Bug Register, Unit Test và Regression Test.

Giữ nguyên toàn bộ 52 phần yêu cầu trước đó.

Phải sửa trực tiếp mã nguồn, kiểm thử và xác nhận hệ thống Combo hoạt động chính xác trước khi bàn giao.