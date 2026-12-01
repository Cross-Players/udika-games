# PHẦN 50. PRECISION PUNCH – THU NHỎ NHÂN VẬT VÀ TĂNG ĐỘ CHÍNH XÁC CỦA CÚ ĐẤM

Hiện tại, kích thước chú hề quá lớn và vùng nhận diện va chạm quá rộng. Người chơi chỉ cần chạm vào tóc, mũ hoặc trang phục của chú hề đã được tính điểm, khiến trò chơi quá dễ.

Yêu cầu sửa trực tiếp Collision Engine, Hitbox Engine, PunchDetector, Renderer và Difficulty Engine.

## 50.1. Thu nhỏ kích thước nhân vật

- Giảm kích thước mặc định của cả năm chú hề xuống 60% so với kích thước hiện tại, tương đương giảm 40%.
- Giữ nguyên tỷ lệ hình ảnh, không làm méo nhân vật.
- Không làm mất mũ, tóc hoặc các chi tiết đồ họa.
- Căn chính giữa miệng hộp.
- Điều chỉnh lò xo phù hợp với kích thước mới.
- Giữ nguyên kích thước năm hộp, logo và bảng chữ.
- Không thu nhỏ chữ trên mặt hộp.
- Cho phép tùy chỉnh kích thước nhân vật trong Theme Studio.

## 50.2. Thiết kế lại vùng va chạm

Không sử dụng toàn bộ hình chữ nhật bao quanh ảnh nhân vật làm hitbox.

Chỉ sử dụng vùng khuôn mặt chú hề làm vùng tính điểm hợp lệ.

Vùng mặt bao gồm:

- Trán.
- Mắt.
- Mũi.
- Má.
- Miệng.
- Cằm.

Không tính điểm khi tác động vào:

- Mũ.
- Chuông.
- Tóc.
- Tai.
- Cổ áo.
- Trang phục.
- Lò xo.
- Thân hộp.
- Logo.
- Bảng chữ.
- Vùng nền trong suốt của ảnh.

Ưu tiên sử dụng hitbox hình ellipse hoặc polygon bám sát vùng khuôn mặt.

Mỗi ảnh nhân vật phải có cấu hình hitbox riêng theo tọa độ chuẩn hóa, tránh áp dụng một vùng va chạm sai lệch cho cả năm hình ảnh.

Hitbox phải tự động đồng bộ với vị trí, kích thước, góc nghiêng và animation thực tế của nhân vật.

## 50.3. Xác định điểm tác động của nắm đấm

Không sử dụng toàn bộ bounding box của bàn tay hoặc găng tay để kiểm tra va chạm.

Ưu tiên xác định tâm vùng nắm đấm hoặc điểm tiếp xúc ảo có độ tin cậy cao.

Găng đấm bốc chỉ là đạo cụ bình thường. Không được để người chơi sử dụng găng lớn có lợi thế ghi điểm vì vùng va chạm được mở rộng quá mức.

Phải xử lý nhất quán giữa tay không và tay đeo găng.

Chỉ ghi điểm khi có chuyển động đấm hợp lệ kết hợp với việc điểm tác động đi vào vùng mặt chú hề.

Không ghi điểm chỉ vì bàn tay hoặc găng đang chạm hay đứng yên trong vùng mặt.

## 50.4. Phân loại độ chính xác

Bổ sung ba trạng thái:

**MISS**

Cú đấm không đi vào vùng khuôn mặt. Không cộng điểm.

**HIT**

Cú đấm hợp lệ đi vào vùng khuôn mặt. Cộng điểm theo luật hiện tại.

**PERFECT HIT**

Cú đấm hợp lệ đi vào vùng trung tâm khuôn mặt, gần vị trí mũi.

Cho phép bật hoặc tắt PERFECT HIT và tùy chỉnh điểm thưởng.

Không được cộng đồng thời cả HIT và PERFECT HIT thành hai lần ghi điểm cho cùng một mục tiêu.

## 50.5. Điều chỉnh độ khó từ giây thứ 10

Cấu hình mới thay thế cấu hình kích thước nhân vật ở Phần 48.

| Level | Kích thước so với bản hiện tại | Thời gian xuất hiện | Khoảng nghỉ | Mục tiêu đồng thời tối đa |
|---|---:|---:|---:|---:|
| 1 | 60% | 2.000 ms | 800 ms | 1 |
| 2 | 57% | 1.500 ms | 500 ms | 2 |
| 3 | 54% | 1.200 ms | 300 ms | 2 |
| 4 | 51% | 900 ms | 200 ms | 3 |
| 5 | 48% | 700 ms | 150 ms | 3 |

Mặc định 10 giây đầu là giai đoạn khởi động.

Từ giây thứ 10, hệ thống tự động tăng độ khó bằng cách giảm kích thước khuôn mặt, giảm thời gian xuất hiện, giảm khoảng nghỉ và tăng số lượng mục tiêu.

Không áp dụng việc giảm kích thước đột ngột đối với mục tiêu đang xuất hiện. Chỉ áp dụng cấu hình Level mới cho những mục tiêu tiếp theo.

Các thông số phải có thể tùy chỉnh và cần benchmark trước khi nghiệm thu.

## 50.6. Chống bỏ sót cú đấm nhanh

Áp dụng swept collision detection hoặc phương pháp kiểm tra quỹ đạo tương đương.

Kiểm tra đường chuyển động của điểm tác động nắm đấm giữa hai frame camera hợp lệ.

Nếu quỹ đạo đi qua vùng khuôn mặt trong thời gian mục tiêu hoạt động và đáp ứng điều kiện cú đấm hợp lệ, hệ thống được phép tính điểm.

Không suy diễn va chạm qua khoảng mất dấu quá dài hoặc từ tọa độ thiếu độ tin cậy.

Không mở rộng hitbox ra tóc hoặc trang phục để tăng độ nhạy giả tạo.

## 50.7. Hitbox Editor và Debug Mode

Bổ sung công cụ kỹ thuật cho phép:

- Hiện vùng hitbox thực tế.
- Chỉnh vị trí tâm hitbox.
- Chỉnh chiều rộng và chiều cao.
- Chọn ellipse hoặc polygon.
- Chỉnh vùng PERFECT HIT.
- Quan sát điểm tác động của tay trái và tay phải.
- Hiển thị quỹ đạo cú đấm.
- Chạy thử từng nhân vật.
- Lưu cấu hình riêng cho từng nhân vật.
- Tự động đồng bộ hitbox khi thay kích thước nhân vật.

Chế độ Debug chỉ dành cho kỹ thuật viên.

Không hiển thị đường hitbox trước người chơi trong chế độ thông thường.

Nếu thay chú hề bằng mascot doanh nghiệp, phải cho phép xác định lại vùng tính điểm chính xác của mascot mới.

## 50.8. Các lỗi bắt buộc kiểm thử

- Đấm trúng tóc vẫn được tính điểm.
- Đấm trúng mũ vẫn được tính điểm.
- Đấm vào cổ áo hoặc lò xo vẫn được tính điểm.
- Đấm vào hộp hoặc logo vẫn được tính điểm.
- Đấm ngoài vùng mặt vẫn cộng điểm.
- Đấm đúng mặt nhưng không được tính điểm.
- Thu nhỏ hình ảnh nhưng hitbox vẫn giữ nguyên kích thước cũ.
- Hitbox lệch khi nhân vật nghiêng.
- Hitbox lệch khi nhân vật bật lên hoặc thu xuống.
- Hitbox lệch khi thay background.
- Hitbox lệch khi thay tỷ lệ màn hình.
- Sử dụng găng lớn dễ được tính điểm hơn tay không.
- Hai tay đấm cùng mục tiêu gây cộng điểm trùng.
- Một cú đấm được tính cả HIT và PERFECT HIT.
- Tính điểm khi tay đứng yên trước mặt chú hề.
- Tính điểm khi chú hề đã biến mất.
- Tăng độ khó làm mục tiêu nhỏ đến mức AI không thể nhận diện ổn định.
- Thay mascot khiến hitbox không còn chính xác.
- Hiệu ứng va chạm che mất mục tiêu khác.

Bổ sung các trường hợp trên vào Bug Register và Regression Test.

## 50.9. Yêu cầu cuối cùng

Phải giữ nguyên toàn bộ các chức năng đã thống nhất trong 49 phần trước đó, bao gồm Offline-first, camera tốc độ cao, nhận diện hai tay đeo găng bình thường, Theme Studio, Event Library, thời lượng tùy chỉnh, giải đấu, bảng xếp hạng và hệ thống chúc mừng.

Mục tiêu là tăng độ khó bằng kích thước mục tiêu nhỏ hơn, phản xạ nhanh hơn và yêu cầu độ chính xác cao hơn, không phải bằng cách làm camera kém nhạy.

Phải sửa trực tiếp mã nguồn và kiểm thử thực tế trước khi xác nhận hoàn thành.