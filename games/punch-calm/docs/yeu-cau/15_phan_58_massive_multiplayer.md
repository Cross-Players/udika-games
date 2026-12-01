# PHẦN 58. MASSIVE MULTIPLAYER ARENA – THI ĐẤU ĐỒNG THỜI 2.000 THIẾT BỊ

## 58.1. Mục tiêu

Xây dựng hệ thống PUNCH CALM có khả năng cho nhiều thiết bị độc lập tham gia cùng một phòng thi đấu tại cùng một thời điểm.

Hỗ trợ các quy mô:

- 5 thiết bị.
- 10 thiết bị.
- 20 thiết bị.
- 50 thiết bị.
- 100 thiết bị.
- 300 thiết bị.
- 500 thiết bị.
- 1.000 thiết bị.
- 2.000 thiết bị.

Đây là số thiết bị thực sự kết nối và thi đấu đồng thời, không chỉ là số người đăng ký hoặc thi đấu lần lượt.

## 58.2. Kiến trúc bắt buộc

Sử dụng kiến trúc phân tán:

**Client xử lý:**

- Camera.
- AI.
- Nhận diện hai tay.
- Nhận diện găng tay thông thường.
- Chuyển động.
- Va chạm.
- Điểm số tức thời.
- Combo.
- Đồ họa.
- Âm thanh.
- Đồng hồ trong ván.
- Lưu kết quả tạm thời.

**Server xử lý:**

- Phân quyền chủ sàn.
- Tạo phòng.
- Quản lý người chơi.
- QR và mã phòng.
- Cấp lượt thi đấu.
- Đồng bộ thời điểm bắt đầu.
- Trạng thái phòng.
- Kiểm tra kết quả.
- Lưu dữ liệu.
- Bảng xếp hạng.
- Vinh danh.

Tuyệt đối không truyền video camera về máy chủ trung tâm.

Không truyền tọa độ tay ở từng frame qua mạng.

Không gọi API cho từng cú đấm.

Không để tốc độ phản hồi camera phụ thuộc vào độ trễ Internet hoặc số lượng thiết bị đang thi đấu.

## 58.3. Hệ thống phòng chờ

Sau khi chủ sàn tạo phòng, người chơi quét QR hoặc nhập mã phòng.

Yêu cầu người chơi tạo tên võ sĩ hoặc sử dụng hồ sơ đã có.

Mỗi người có Fighter ID duy nhất.

Hiển thị cho chủ sàn:

- Tổng người tham gia.
- Số người đang tải tài nguyên.
- Số người đã cấp quyền camera.
- Số người đã hiệu chỉnh.
- Số người sẵn sàng.
- Số người mất kết nối.
- Số người không đủ điều kiện thi đấu.

Không chờ tất cả người chơi vô thời hạn.

Cho phép chủ sàn khóa đăng ký và bắt đầu với nhóm đã sẵn sàng.

## 58.4. Đồng bộ bắt đầu trận đấu

Không sử dụng cách gửi lệnh START đến từng máy rồi bắt đầu ngay khi nhận được, vì mỗi thiết bị có độ trễ mạng khác nhau.

Máy chủ phải phát một thời điểm bắt đầu chung trong tương lai.

Ví dụ: bắt đầu sau 5–10 giây.

Các thiết bị:

- Đồng bộ thời gian với máy chủ.
- Ước lượng độ lệch đồng hồ.
- Chuẩn bị đầy đủ tài nguyên.
- Xác nhận sẵn sàng.
- Tự đếm ngược.
- Bắt đầu tại thời điểm đã thống nhất.

Không để đồng hồ gameplay phụ thuộc việc nhận dữ liệu liên tục từ server.

Có chính sách xử lý thiết bị nhận lệnh quá muộn hoặc chưa sẵn sàng.

Đo độ lệch thời điểm bắt đầu thực tế giữa các thiết bị.

## 58.5. Công bằng thi đấu

Tất cả võ sĩ trong cùng hạng mục phải sử dụng:

- Cùng thời lượng.
- Cùng luật tính điểm.
- Cùng hệ thống Combo.
- Cùng kích thước mục tiêu tương đương.
- Cùng mức độ khó.
- Cùng cơ hội ghi điểm.
- Cùng phiên bản thể lệ.

Có thể sử dụng seeded schedule để tạo lịch xuất hiện mục tiêu tương đương.

Không để người chơi gặp quá nhiều mục tiêu dễ hoặc khó hơn chỉ vì yếu tố ngẫu nhiên.

Không thay đổi thể lệ giữa trận.

Không cho phép chuyển sang chuột hoặc cảm ứng để ghi điểm trong trận đấu camera chính thức.

## 58.6. Live Leaderboard

Bổ sung bảng xếp hạng tạm thời trong khi thi đấu.

Chỉ gửi điểm tổng hợp theo chu kỳ hợp lý, đề xuất 1–2 giây/lần hoặc khi kết thúc lượt.

Không gửi từng cú đấm.

Không gửi toàn bộ danh sách 2.000 người đến tất cả thiết bị ở mỗi lần cập nhật.

Ưu tiên gửi:

- Top 10.
- Top 20.
- Thứ hạng cá nhân.
- Thông tin thay đổi.
- Trạng thái phòng.

Sử dụng cơ chế snapshot, delta update và phân trang phù hợp.

Cho phép chủ sàn mở bảng xếp hạng trên một màn hình LED riêng.

Không để cập nhật leaderboard chặn Main Thread hoặc AI camera.

## 58.7. Xử lý khi 2.000 người gửi kết quả đồng thời

Thiết kế Result Ingestion Engine.

Yêu cầu:

- Attempt ID duy nhất.
- Idempotency.
- Ghi dữ liệu an toàn.
- Hàng đợi xử lý phù hợp.
- Batch processing khi cần.
- Retry có exponential backoff và jitter.
- Chống ghi trùng.
- Kiểm tra tính toàn vẹn.
- Xác nhận đã lưu thực sự.
- Xử lý xung đột.
- Không mất điểm khi server quá tải.

Chỉ báo kết quả đã đồng bộ khi dữ liệu đã được tiếp nhận bền vững theo cơ chế lưu trữ đã thiết kế.

## 58.8. Mạng yếu và mất mạng

Nếu người chơi đã được cấp lượt và đang thi đấu:

- Tiếp tục xử lý camera cục bộ.
- Tiếp tục tính điểm.
- Tiếp tục Combo.
- Tiếp tục đồng hồ.
- Lưu kết quả vào IndexedDB.
- Gửi lại khi kết nối phục hồi.

Không tự reload hoặc đưa người chơi về trang chủ.

Hiển thị trạng thái chờ đồng bộ.

Nếu chủ sàn đã đóng trận trong thời gian thiết bị mất kết nối, kết quả gửi muộn phải được đối soát theo chính sách giải đấu.

Không tự động chấp nhận mọi kết quả offline vào bảng xếp hạng chính thức.

Nếu không thể nhận lệnh dừng từ máy chủ do mất mạng, phải có thời hạn lượt thi đấu đã được cấp trước và quy trình xử lý kết quả sau khi kết nối lại.

## 58.9. Quản lý máy chủ

Nếu dự án đang sử dụng Cloudflare, đánh giá:

- Workers.
- Durable Objects.
- WebSocket Hibernation.
- D1.
- R2.
- Queues.
- CDN.

Có thể sử dụng PostgreSQL hoặc giải pháp backend khác nếu đáp ứng tốt hơn.

Không thay đổi công nghệ tùy tiện khi chưa đánh giá mã nguồn và khả năng vận hành.

Không xây dựng phòng thi đấu 2.000 người chỉ bằng LocalStorage hoặc dữ liệu JavaScript cục bộ.

## 58.10. Kiểm thử chịu tải thực tế

Sử dụng Grafana k6 hoặc công cụ tương đương để kiểm thử trên môi trường được phép.

Kiểm thử lần lượt:

5 → 10 → 50 → 100 → 300 → 500 → 1.000 → 2.000 kết nối đồng thời.

Kiểm thử các tình huống:

- Toàn bộ người chơi quét QR gần như cùng lúc.
- Tất cả cùng vào phòng.
- Tất cả cùng xác nhận camera sẵn sàng.
- Tất cả cùng nhận lệnh bắt đầu.
- Cùng cập nhật điểm tạm thời.
- Cùng gửi kết quả cuối trận.
- Mất mạng hàng loạt.
- Reconnect đồng loạt.
- Server restart.
- Database quá tải.
- Nhiều phòng cùng hoạt động.
- Chủ sàn mất kết nối.
- Gửi kết quả trùng.
- Gửi kết quả sai thứ tự.

Kiểm thử thêm mức tải cao hơn công suất mục tiêu để có dự phòng.

Báo cáo rõ:

- Số kết nối thực tế.
- API P50, P95, P99.
- Tỷ lệ lỗi.
- Độ lệch thời điểm bắt đầu.
- Thời gian đồng bộ bảng xếp hạng.
- Số kết quả mất.
- Số kết quả trùng.
- Chi phí và tài nguyên máy chủ.

## 58.11. KPI nghiệm thu đề xuất

- 2.000 kết nối đồng thời.
- API trọng yếu P95 dưới 500 ms trong điều kiện kiểm thử.
- Bảng xếp hạng tạm thời cập nhật trong khoảng 1–2 giây khi kết nối ổn định.
- Không mất kết quả đã lưu thành công.
- Không ghi trùng kết quả.
- Không sai danh tính võ sĩ.
- Không trộn dữ liệu các phòng.
- Không vinh danh nhầm người.
- Không để tải máy chủ làm giảm đáng kể hiệu năng camera cục bộ.

Giữ nguyên KPI nhận diện camera:

- Độ trễ trung vị mục tiêu không quá 100 ms.
- P95 end-to-end không quá 150 ms trên thiết bị chuẩn.
- Tỷ lệ nhận diện cú đấm hợp lệ tối thiểu 95%.
- Nhận diện được cả hai tay đeo găng thông thường.

Các KPI phải được kiểm chứng bằng benchmark, không tự tuyên bố đã đạt.

## 58.12. Phân quyền và bảo mật

Chỉ Super Admin hoặc chủ sàn được cấp quyền mới có thể tạo và điều khiển phòng.

Thành viên tham gia bằng QR, mã phòng hoặc mã thành viên.

Kiểm tra quyền ở backend.

Chống truy cập trái phép, sửa điểm, vượt số lượt, gửi trùng và thay đổi thể lệ.

Không coi kết quả từ trình duyệt người chơi là bằng chứng chống gian lận tuyệt đối.

Giải đấu có giải thưởng giá trị cao cần cơ chế giám sát hoặc xác minh bổ sung.

## 58.13. Yêu cầu cuối cùng

Giữ nguyên toàn bộ 57 phần yêu cầu trước đó.

Ưu tiên tuyệt đối camera, tốc độ phản hồi, độ chính xác và sự ổn định.

Không được để việc mở rộng lên 2.000 người khiến điện thoại hoặc iPad nhận diện chậm hơn do xử lý mạng, đồng bộ hoặc bảng xếp hạng.

Phải sửa trực tiếp mã nguồn, triển khai backend thực tế và chạy load test.

Không xác nhận hỗ trợ 2.000 thiết bị chỉ vì giao diện có thể chọn sức chứa 2.000 người.

Phải phân biệt kết quả load test backend bằng người dùng mô phỏng với kết quả kiểm thử camera trên thiết bị vật lý.

Mục tiêu cuối cùng: 2.000 võ sĩ có thể cùng tham gia một đấu trường, cùng bắt đầu thi đấu bằng camera, cùng ghi nhận thành tích và được xếp hạng chính xác mà gameplay không phụ thuộc vào tốc độ phản hồi của máy chủ.