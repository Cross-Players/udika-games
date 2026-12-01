# PHẦN 54. ULTRA LOW LATENCY CAMERA ENGINE – YÊU CẦU ƯU TIÊN TUYỆT ĐỐI

## 54.1. Yêu cầu quan trọng nhất của toàn bộ dự án

CẦN ĐẶC BIỆT LƯU Ý:

PUNCH CALM là trò chơi tương tác chủ yếu bằng camera, không phải trò chơi điều khiển bằng chuột hoặc màn hình cảm ứng.

Người chơi sử dụng chuyển động thực tế của hai tay, có thể đeo hai găng tay đấm bốc thông thường để tạo cảm giác nhập vai.

Vì vậy, tốc độ nhận diện camera, độ chính xác, độ nhạy và độ trễ phản hồi là yếu tố quyết định chất lượng của toàn bộ sản phẩm.

Đây là yêu cầu P0 tuyệt đối, có quyền ưu tiên cao hơn giao diện, hiệu ứng, âm thanh, bảng xếp hạng và các tính năng bổ sung.

Không được đánh đổi hiệu năng camera để lấy giao diện đẹp.

## 54.2. Nguyên tắc phản hồi tức thời

Khi người chơi thực hiện cú đấm hợp lệ vào vùng mặt chú hề:

- Camera phải ghi nhận chuyển động nhanh nhất có thể.
- AI xác định vị trí và quỹ đạo nắm đấm.
- Collision Engine xác nhận va chạm.
- Điểm số ở giữa màn hình cập nhật ngay.
- Combo tăng ngay.
- Chú hề phản ứng ngay.
- Âm thanh va chạm phát ngay.
- Hiệu ứng điểm thưởng xuất hiện đồng bộ.

Không được để người chơi đã thu tay về nhưng chú hề vẫn chưa phản ứng.

Không được chờ animation kết thúc mới cộng điểm.

Không được chờ máy chủ xác nhận mới cộng điểm.

Không được chờ bảng xếp hạng cập nhật mới xử lý cú đấm tiếp theo.

## 54.3. Xây dựng kiến trúc xử lý độ trễ thấp

Tách biệt các thành phần:

- Camera Capture Engine.
- AI Inference Engine.
- Motion Tracking Engine.
- Punch Detection Engine.
- Collision Engine.
- Score Engine.
- Render Engine.
- Audio Engine.
- Data Sync Engine.

Ưu tiên xử lý AI bằng Web Worker khi trình duyệt và thư viện tương thích.

Benchmark GPU, CPU và các phương án tăng tốc phần cứng phù hợp.

Không mặc định sử dụng nhiều mô hình AI đồng thời nếu không cần thiết.

Lựa chọn phương án nhẹ nhất nhưng đạt độ chính xác và tốc độ tốt nhất trên thiết bị thực tế.

## 54.4. Tuyệt đối không tích lũy khung hình camera

Áp dụng Latest Frame Processing.

- Chỉ xử lý khung hình mới nhất khi AI sẵn sàng.
- Không tạo hàng đợi frame kéo dài.
- Bỏ qua các frame cũ không còn giá trị.
- Không xử lý lặp lại cùng một frame.
- Sử dụng timestamp chính xác.
- Loại bỏ kết quả AI đã quá cũ.
- Không sử dụng kết quả từ ván trước cho ván mới.
- Không để độ trễ tăng dần theo thời gian chơi.

Nếu AI xử lý chậm hơn tốc độ camera, không được xếp hàng tất cả khung hình để xử lý lần lượt.

Phải ưu tiên dữ liệu chuyển động mới nhất.

## 54.5. Nhận diện hai tay tốc độ cao

Theo dõi độc lập tay trái và tay phải.

Hỗ trợ:

- Hai tay không đeo găng.
- Hai tay đeo găng thông thường.
- Hai găng cùng màu.
- Hai găng khác màu.
- Đấm nhanh liên tục.
- Đấm luân phiên.
- Đấm đồng thời.
- Đấm chéo.
- Hai tay giao nhau.
- Chuyển động có motion blur.

Không phụ thuộc hoàn toàn vào nhận diện khớp ngón tay.

Ưu tiên benchmark Body Pose Tracking, Wrist Tracking và Motion Tracking.

Không yêu cầu găng tay điện tử, Bluetooth, cảm biến hoặc marker.

Giữ lịch sử chuyển động ngắn hạn để tránh mất cú đấm khi một vài frame bị bỏ qua.

Không làm mượt tọa độ quá mức khiến vị trí nắm đấm hiển thị chậm hơn chuyển động thực tế.

Cân bằng giữa lọc nhiễu và độ trễ.

## 54.6. Nhận diện chính xác vùng mặt

Chỉ tính điểm khi cú đấm hợp lệ đi vào vùng khuôn mặt chú hề.

Không tính điểm khi tác động vào:

- Tóc.
- Mũ.
- Tai.
- Trang phục.
- Cổ áo.
- Lò xo.
- H