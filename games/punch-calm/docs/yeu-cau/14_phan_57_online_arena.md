# PHẦN 57. PUNCH CALM ONLINE ARENA – HỆ THỐNG PHÂN QUYỀN, PHÒNG THI ĐẤU VÀ CỘNG ĐỒNG VÕ SĨ

## 57.1. Nhiệm vụ ưu tiên

Hiện tại chức năng thi đấu của PUNCH CALM chưa hoạt động như mong muốn.

Hãy kiểm tra trực tiếp toàn bộ mã nguồn phiên bản mới nhất, xác định nguyên nhân gốc và sửa lỗi trước khi phát triển thêm giao diện.

Kiểm tra:

- Nút Thi đấu.
- Event listener.
- Routing.
- API tạo phòng.
- Backend đã được triển khai hay chưa.
- Database.
- Database migration.
- Authentication.
- Authorization.
- Environment variables.
- CORS.
- HTTPS.
- WebSocket hoặc SSE nếu sử dụng.
- Khả năng kết nối giữa các thiết bị.
- Lỗi trình duyệt nhúng hoặc sandbox.
- Deployment configuration.

Trong bản ZIP ban đầu, worker.js chỉ có API /api/plays để đếm lượt chơi và src/ui/hud.ts chỉ lưu kỷ lục bằng LocalStorage.

Phải xác minh phiên bản hiện tại đã xây dựng backend giải đấu thực sự hay chưa.

Không chấp nhận chức năng thi đấu chỉ có giao diện, dữ liệu mẫu hoặc nút bấm không kết nối backend.

## 57.2. Mục tiêu phát triển

Xây dựng PUNCH CALM thành nền tảng game tương tác camera có:

- Chơi cá nhân tự do.
- Hồ sơ võ sĩ.
- Lịch sử thành tích cá nhân.
- Bảng xếp hạng cộng đồng.
- Hệ thống cấp quyền chủ sàn đấu.
- Phòng thi đấu trực tuyến.
- Phòng thi đấu riêng theo doanh nghiệp.
- Tham gia bằng QR.
- Tham gia bằng mã phòng.
- Tham gia bằng mã thành viên.
- Thi đấu cá nhân.
- Thi đấu đồng đội.
- Thi đấu tại nhiều trạm.
- Thi đấu đồng thời trên nhiều thiết bị.
- Thống kê.
- Chung kết.
- Vinh danh.
- Lưu trữ sự kiện.

Hỗ trợ quy mô 10, 20, 50, 100, 300, 500, 1.000 và 2.000 người tham gia.

Phân biệt rõ số người đăng ký, số người đang chơi đồng thời và số người kết nối xem bảng xếp hạng.

## 57.3. Phân quyền người dùng

Xây dựng hệ thống RBAC – Role Based Access Control.

Có tối thiểu bốn nhóm quyền.

SUPER ADMIN:

- Quản trị toàn bộ nền tảng.
- Tạo tài khoản chủ sàn.
- Cấp quyền chủ sàn.
- Thu hồi quyền.
- Tạm khóa tài khoản.
- Cấu hình thời hạn sử dụng.
- Giới hạn số phòng.
- Giới hạn số người tham gia.
- Theo dõi tất cả giải đấu trong phạm vi quyền quản trị.
- Quản lý nhật ký hệ thống.
- Quản lý chính sách dữ liệu.

ARENA OWNER – CHỦ SÀN:

- Đăng nhập tài khoản được cấp quyền.
- Tạo phòng thi đấu.
- Tạo sự kiện.
- Tùy chỉnh background, logo, nhân vật, hộp và nội dung.
- Chọn thời lượng, độ khó và luật thi đấu.
- Tạo QR và mã phòng.
- Quản lý thành viên.
- Chỉ định nhân viên vận hành.
- Mở và đóng phòng.
- Điều khiển giải đấu.
- Quản lý kết quả.
- Khóa bảng xếp hạng.
- Vinh danh.
- Xuất báo cáo.

STATION OPERATOR – NHÂN VIÊN VẬN HÀNH:

- Check-in thành viên.
- Điều khiển trạm chơi được phân công.
- Hỗ trợ camera.
- Xử lý lượt lỗi kỹ thuật trong phạm vi quyền được cấp.
- Không tự tạo phòng hoặc thay đổi kết quả chung cuộc.

FIGHTER – VÕ SĨ:

- Tạo hồ sơ cá nhân.
- Chơi tự do.
- Tham gia phòng được phép.
- Xem thành tích.
- Xem bảng xếp hạng được công khai.
- Không có quyền tạo phòng nếu chưa được cấp quyền chủ sàn.

Tất cả quyền phải được kiểm tra ở backend.

Không chỉ ẩn nút tạo phòng trên giao diện để coi là đã bảo mật.

Không cho phép chủ sàn truy cập trái phép dữ liệu của chủ sàn khác.

Không lưu khóa Super Admin hoặc mật khẩu quản trị trong frontend.

## 57.4. Quản lý cấp quyền chủ sàn

Tạo trang ARENA ADMIN dành cho Super Admin.

Cho phép:

- Thêm chủ sàn.
- Cấp quyền bằng tài khoản hoặc lời mời an toàn.
- Thiết lập ngày bắt đầu và ngày hết hạn.
- Thiết lập số phòng được tạo.
- Thiết lập số lượng người tối đa.
- Giới hạn số phòng hoạt động đồng thời.
- Gia hạn.
- Tạm khóa.
- Thu hồi quyền.
- Xem lịch sử sử dụng.
- Xem nhật ký thao tác.

Khi quyền hết hạn, không cho tạo phòng mới.

Có chính sách rõ ràng với phòng đang tổ chức để tránh tự động làm gián đoạn giải đấu giữa chừng.

Việc thu hồi quyền phải có hiệu lực trên backend, không phụ thuộc trạng thái giao diện cũ.

## 57.5. Hồ sơ võ sĩ

Mọi người chơi, kể cả chơi tự do và chơi offline, cần có hồ sơ võ sĩ.

Khi truy cập lần đầu, yêu cầu nhập tên võ sĩ hoặc biệt danh.

Thông tin gồm:

- Fighter ID duy nhất.
- Tên võ sĩ.
- Ảnh đại diện tùy chọn.
- Ngày tạo.
- Kỷ lục.
- Tổng số lượt chơi.
- Tổng số trận hợp lệ.
- Tổng cú đấm trúng.
- Tổng điểm.
- Combo cao nhất.
- Danh hiệu đã đạt.
- Danh sách giải đấu đã tham gia.
- Lịch sử thi đấu.

Không sử dụng tên võ sĩ làm khóa định danh duy nhất.

Cho phép nhiều người trùng tên nhưng Fighter ID phải khác nhau.

Ghi nhớ hồ sơ trên thiết bị để người chơi không phải nhập lại tên mỗi lần.

Hỗ trợ hồ sơ khách, mã khôi phục an toàn hoặc liên kết tài khoản để người chơi có thể sử dụng cùng hồ sơ trên nhiều thiết bị.

Fighter ID công khai không được sử dụng như mật khẩu hoặc thông tin xác thực.

Không bắt buộc cung cấp số điện thoại, email hoặc thông tin cá nhân không cần thiết để chơi tự do.

Cho phép lựa chọn không công khai thành tích trên bảng xếp hạng cộng đồng.

## 57.6. Các chế độ chơi

A. QUICK PLAY – Chơi tự do.

Không cần phòng thi đấu.

Người chơi có thể chơi ngay sau khi tạo hồ sơ võ sĩ.

Lưu thành tích cá nhân sau mỗi lượt.

Khi có Internet, đồng bộ kết quả đủ điều kiện lên bảng xếp hạng cộng đồng.

B. ONLINE CHAMPIONSHIP – Thi đấu trực tuyến.

Chủ sàn tạo phòng.

Người chơi tham gia bằng QR, mã phòng hoặc link.

Mỗi người sử dụng camera trên thiết bị của mình.

C. EVENT ARENA – Thi đấu tại sự kiện.

Hỗ trợ một hoặc nhiều trạm do ban tổ chức quản lý.

Có thể sử dụng LAN nội bộ, không bắt buộc Internet.

D. TEAM BATTLE – Thi đấu đồng đội.

Có bảng xếp hạng cá nhân và đội riêng.

E. SUPER FINAL – Chung kết.

Lựa chọn người có thành tích tốt nhất bước vào vòng cuối.

Kết quả chơi thử, chơi tự do và thi đấu chính thức phải được phân biệt.

## 57.7. Tạo phòng thi đấu

Chỉ Super Admin và chủ sàn được cấp quyền mới có thể tạo phòng.

Cấu hình phòng gồm:

- Room ID.
- Tournament ID.
- Event ID.
- Owner ID.
- Tên phòng.
- Logo.
- Background.
- Bộ nhân vật.
- Nội dung hộp.
- Quy mô tối đa.
- Thời gian mở đăng ký.
- Thời gian bắt đầu.
- Thời gian kết thúc.
- Thời lượng mỗi lượt.
- Độ khó.
- Luật Combo.
- Điểm thưởng.
- Số lượt mỗi thành viên.
- Cách tính thành tích.
- Quy tắc bằng điểm.
- Số người vào chung kết.
- Danh hiệu vinh danh.
- Chế độ tham gia.
- Quyền xem bảng xếp hạng.

Có lựa chọn nhanh 10, 20, 50, 100, 300, 500, 1.000 và 2.000 người.

Có thể cấu hình quy mô khác trong phạm vi quyền được cấp và khả năng chịu tải đã nghiệm thu.

Phòng có trạng thái:

- DRAFT.
- REGISTRATION_OPEN.
- READY.
- RUNNING.
- PAUSED.
- CLOSED.
- REVIEWING.
- FINALIZED.
- ARCHIVED.

## 57.8. Ba hình thức tổ chức phòng

Hình thức 1: OPEN ARENA.

Chủ sàn mở giải trong một khoảng thời gian.

Thành viên có thể tham gia bất kỳ lúc nào trong thời gian đó.

Không cần tất cả người chơi bắt đầu đồng thời.

Hình thức 2: LIVE ARENA.

Các thành viên vào phòng chờ.

Hệ thống kiểm tra trạng thái camera và AI của từng người.

Chủ sàn bấm bắt đầu.

Người chơi bắt đầu theo hiệu lệnh chung.

Không chờ tất cả 2.000 người sẵn sàng vô thời hạn.

Có chính sách xử lý người vào muộn, chưa cấp quyền camera hoặc mất kết nối.

Sử dụng thời điểm bắt đầu thống nhất và ghi nhận độ lệch đồng hồ nếu tổ chức đồng thời.

Hình thức 3: STATION ARENA.

Người chơi thi đấu lần lượt tại các trạm được phân công.

Kết quả tổng hợp về bảng xếp hạng chung.

Mặc định đề xuất OPEN ARENA, mỗi người có ba lượt và lấy điểm cao nhất.

## 57.9. QR, mã phòng và mã thành viên

Sau khi tạo phòng thành công, tự động sinh:

- Đường link tham gia.
- QR Code dẫn đến link tham gia.
- Mã phòng dễ nhập.
- Mã mời riêng nếu cần.

Người chơi có thể:

- Quét QR.
- Nhập mã phòng.
- Truy cập link trực tiếp.
- Nhập mã thành viên được ban tổ chức cung cấp.

Nếu giải đấu có danh sách đăng ký trước, hỗ trợ import Excel hoặc CSV.

Hệ thống đối chiếu mã thành viên với danh sách hợp lệ.

Mã phòng không phải thông tin xác thực cá nhân.

QR chung không được chứa quyền quản trị.

Mã thành viên chỉ là mã đối chiếu danh sách; nếu cần xác thực danh tính, sử dụng mã mời riêng hoặc cơ chế phù hợp.

Chống đoán mã hàng loạt, tham gia trái phép và đăng ký trùng.

## 57.10. Quy trình tham gia phòng

1. Quét QR hoặc nhập mã.
2. Kiểm tra phòng tồn tại.
3. Kiểm tra phòng còn mở.
4. Kiểm tra quyền tham gia.
5. Kiểm tra giới hạn số lượng.
6. Tạo hoặc chọn hồ sơ võ sĩ.
7. Đối chiếu mã thành viên nếu cần.
8. Kiểm tra số lượt còn lại.
9. Tải cấu hình và tài nguyên sự kiện.
10. Kiểm tra Offline Ready.
11. Kiểm tra camera.
12. Hiệu chỉnh hai tay.
13. Cấp lượt thi đấu.
14. Đếm ngược.
15. Bắt đầu chơi.
16. Tính điểm cục bộ.
17. Lưu kết quả.
18. Đồng bộ máy chủ.
19. Cập nhật bảng xếp hạng.
20. Hiển thị thứ hạng và danh hiệu.

Không yêu cầu người chơi nhập lại thông tin nhiều lần nếu hồ sơ đã được lưu.

## 57.11. Quản lý lượt thi đấu

Mỗi lượt có Attempt ID duy nhất.

Gắn với:

- Fighter ID.
- Participant ID nếu có.
- Room ID nếu có.
- Event ID nếu có.
- Rule Version.
- Device hoặc Station ID phù hợp.
- Thời lượng.
- Difficulty Profile.
- Thời điểm bắt đầu và kết thúc.
- Kết quả.
- Trạng thái đồng bộ.
- Trạng thái xác minh.

Trong giải đấu chính thức, backend phải kiểm soát số lượt được cấp.

Mỗi lượt chính thức sử dụng quyền thi đấu hoặc attempt token phù hợp.

Không cho phép refresh trang để tạo thêm lượt miễn phí.

Không cho phép gửi lại một lượt nhiều lần để nhân điểm.

Nếu lỗi kỹ thuật, chủ sàn có thể hủy lượt và cấp lại lượt theo thể lệ.

Lưu lịch sử thao tác, không xóa kết quả gốc tùy tiện.

## 57.12. Bảng xếp hạng cộng đồng – Global Leaderboard

Ngay cả khi không tạo phòng thi đấu, người chơi vẫn có thể tham gia PUNCH CALM và ghi nhận thành tích cá nhân.

Xây dựng bảng xếp hạng:

- Hôm nay.
- Tuần này.
- Tháng này.
- Năm nay.
- Mọi thời đại.

Bộ lọc:

- Ván 30 giây.
- Ván 60 giây.
- Ván 90 giây.
- Thể lệ chuẩn.
- Độ khó.
- Chế độ camera.
- Nhóm thiết bị nếu cần đảm bảo công bằng.

Hỗ trợ Top 3, Top 10, Top 50, Top 100 và Top 1.000.

Luôn cho phép người chơi xem thứ hạng của mình ngay cả khi không thuộc Top 100.

Không tải toàn bộ danh sách hàng nghìn người trên mọi thiết bị.

Sử dụng phân trang và truy vấn đã tối ưu.

Không trộn kết quả chơi bằng chuột/chạm với thi đấu bằng camera.

Không trộn kết quả có thời lượng, luật điểm, kích thước mục tiêu hoặc cơ hội ghi điểm khác biệt đáng kể.

## 57.13. Bảng xếp hạng từng phòng

Mỗi phòng thi đấu có bảng xếp hạng riêng biệt.

Hỗ trợ:

- Điểm cao nhất.
- Điểm trung bình.
- Tổng điểm.
- Combo cao nhất.
- Tỷ lệ chính xác.
- Cá nhân.
- Đồng đội.
- Vòng loại.
- Chung kết.

Điểm và thứ hạng phải cập nhật sau khi máy chủ đã ghi nhận kết quả hợp lệ.

Không tự công bố kết quả chung cuộc trong lúc còn dữ liệu cần đối soát.

Cho phép chủ sàn hiển thị bảng xếp hạng trên màn hình LED riêng.

## 57.14. Hồ sơ thành tích cá nhân

Tạo màn hình MY FIGHTER – HỒ SƠ VÕ SĨ.

Hiển thị:

- Tên võ sĩ.
- Fighter ID.
- Ảnh đại diện.
- Danh hiệu hiện tại.
- Kỷ lục từng thời lượng.
- Tổng số trận.
- Điểm trung bình.
- Combo cao nhất.
- Tổng cú đấm trúng.
- Biểu đồ tiến bộ.
- Lịch sử lượt chơi.
- Lịch sử giải đấu.
- Bộ sưu tập huy chương.
- Danh hiệu cá nhân.
- Thứ hạng cộng đồng.
- Thành tích trong từng sự kiện.

Mỗi lượt chơi phải được lưu thành một bản ghi độc lập.

Không chỉ lưu điểm cao nhất.

Cho phép người chơi xem các thành tích đã đạt được trước đây.

Không làm mất hồ sơ khi cập nhật game hoặc mở từ biểu tượng PWA.

## 57.15. Danh hiệu và vinh danh

Giữ nguyên hệ thống danh hiệu sau từng lượt chơi:

- Võ sĩ tiềm năng.
- Võ sĩ hạng nặng.
- Võ sĩ chuyên nghiệp.
- Huyền thoại võ đài.

Bổ sung hệ thống vinh danh theo thành tích cộng đồng và giải đấu:

- TAY ĐẤM VĨ ĐẠI.
- VÕ SĨ CỦA NGÀY.
- VÕ SĨ CỦA TUẦN.
- VÕ SĨ CỦA THÁNG.
- NẮM ĐẤM TIA CHỚP.
- BẬC THẦY CHÍNH XÁC.
- VUA COMBO.
- NHÀ VÔ ĐỊCH ĐẤU TRƯỜNG.

Các danh hiệu cộng đồng phải được tính dựa trên kết quả hợp lệ và thể lệ công khai.

Các danh hiệu chung cuộc của một sự kiện chỉ được trao sau khi chủ sàn xác nhận và khóa kết quả.

## 57.16. Kiến trúc backend

Rà soát kiến trúc hiện có trước khi chọn giải pháp.

Không xây dựng hệ thống quản lý 2.000 người chỉ bằng biến JavaScript trong trình duyệt hoặc LocalStorage.

Cần backend và cơ sở dữ liệu bền vững.

Các nhóm dữ liệu tối thiểu:

- Accounts.
- Roles.
- OwnerLicenses.
- Fighters.
- Events.
- Tournaments.
- Rooms.
- RoomMembers.
- Stations.
- RuleVersions.
- Attempts.
- Results.
- PersonalRecords.
- Leaderboards.
- Achievements.
- SyncQueue.
- AuditLogs.

Thiết lập unique constraints, indexes, transactions và kiểm tra toàn vẹn dữ liệu.

Nếu repository tiếp tục sử dụng Cloudflare, đánh giá Workers, Durable Objects, D1 hoặc cơ sở dữ liệu phù hợp.

Không bắt buộc thay đổi nền tảng triển khai nếu kiến trúc hiện tại đáp ứng được yêu cầu.

Lựa chọn công nghệ dựa trên khả năng vận hành, chi phí, độ ổn định và kết quả load test.

## 57.17. API bắt buộc

Xây dựng API hoạt động thực sự cho:

- Đăng nhập quản trị.
- Cấp quyền chủ sàn.
- Thu hồi quyền.
- Tạo hồ sơ võ sĩ.
- Khôi phục hồ sơ.
- Tạo phòng.
- Cập nhật phòng.
- Tham gia phòng.
- Kiểm tra mã phòng.
- Check-in thành viên.
- Cấp lượt thi đấu.
- Gửi kết quả.
- Kiểm tra trạng thái đồng bộ.
- Xem bảng xếp hạng.
- Xem thành tích cá nhân.
- Khóa kết quả.
- Vinh danh.
- Xuất báo cáo.

Kiểm tra quyền đối với từng API.

Không tin tưởng Owner ID, Fighter ID hoặc điểm số do client tự khai báo mà không xác minh phù hợp.

## 57.18. Hỗ trợ 1.000–2.000 người đồng thời

Toàn bộ camera, AI, nhận diện chuyển động, va chạm, đồ họa và tính điểm tức thời phải chạy trực tiếp trên thiết bị người chơi.

Không gửi video camera lên backend.

Không gửi tọa độ bàn tay ở mỗi frame.

Không gọi API cho từng cú đấm.

Chỉ gửi những dữ liệu cần thiết:

- Thông tin tham gia.
- Trạng thái sẵn sàng.
- Trạng thái lượt chơi.
- Kết quả.
- Dữ liệu kiểm tra tính hợp lệ ở mức cần thiết.
- Nhật ký kỹ thuật phù hợp.

Dùng WebSocket, SSE hoặc polling thích ứng cho trạng thái phòng và bảng xếp hạng tùy kiến trúc.

Không cập nhật bảng xếp hạng toàn bộ ở mỗi frame.

Gộp cập nhật, giới hạn tần suất broadcast và chỉ truyền dữ liệu cần thiết.

Phòng thi đấu, bảng xếp hạng và các tác vụ mạng không được chặn vòng lặp camera hoặc gameplay.

Load test riêng tình huống 2.000 người cùng vào phòng, cùng bắt đầu và cùng gửi kết quả trong thời gian ngắn.

Không được tuyên bố hỗ trợ 2.000 người đồng thời nếu chưa có kết quả kiểm thử tương ứng.

## 57.19. Offline-first và đồng bộ

Chơi tự do phải hoạt động offline sau khi đã chuẩn bị đầy đủ tài nguyên.

Kết quả được lưu vào IndexedDB hoặc cơ sở dữ liệu nội bộ phù hợp.

Khi có mạng, hệ thống tự đồng bộ.

Trong phòng thi đấu trực tuyến:

- Cần kết nối để tham gia phòng mới và nhận cấu hình, trừ trường hợp đã phân bổ offline hợp lệ.
- Có thể tiếp tục lượt đã được cấp phép khi mạng bị mất nếu thể lệ cho phép.
- Lưu kết quả chưa đồng bộ.
- Hiển thị trạng thái chờ đồng bộ.
- Gửi lại khi kết nối phục hồi.
- Chống gửi trùng.
- Không tự mất điểm.
- Không tự thoát game.

Nếu phòng đã đóng khi kết quả được đồng bộ lại, kiểm tra thời gian, quyền thi đấu và chính sách chấp nhận kết quả trễ.

Không tự động cộng điểm không xác minh được vào giải chính thức.

Đối với thi đấu LAN, các trạm có thể hoạt động không cần Internet nhưng vẫn cần mạng nội bộ để cập nhật bảng xếp hạng chung theo thời gian thực.

## 57.20. Chống gian lận

Cần phân biệt:

- Thành tích cá nhân cục bộ.
- Thành tích cộng đồng tự khai báo hoặc đã qua kiểm tra.
- Thành tích giải đấu chính thức được xác minh theo thể lệ.

Kiểm tra:

- Điểm vượt giới hạn hợp lý.
- Số mục tiêu xuất hiện.
- Số mục tiêu đánh trúng.
- Điểm Combo.
- Thời lượng.
- Phiên bản thể lệ.
- Attempt ID.
- Lượt thi đấu trùng.
- Sửa điểm từ Developer Tools.
- Chơi bằng chuột thay vì camera.
- Dữ liệu replay.
- Gửi request giả.
- Gửi kết quả sai phòng.

Không coi điểm gửi từ trình duyệt cá nhân là bằng chứng tuyệt đối về thành tích thực tế.

Có thể đối soát nhật ký sự kiện gameplay, lịch xuất hiện mục tiêu và tính lại điểm trên server khi cần.

Tuy nhiên, không được tuyên bố chống gian lận tuyệt đối nếu người chơi kiểm soát hoàn toàn thiết bị.

Các giải đấu có giải thưởng giá trị cao nên sử dụng thiết bị do BTC quản lý hoặc cơ chế giám sát bổ sung.

## 57.21. Thống kê dành cho chủ sàn

Dashboard gồm:

- Tổng người đăng ký.
- Tổng người đã vào phòng.
- Số người đang thi đấu.
- Số người hoàn thành.
- Số người đang chờ.
- Tổng lượt chơi.
- Số lượt hợp lệ.
- Số lượt lỗi.
- Số lượt chưa đồng bộ.
- Điểm trung bình.
- Điểm cao nhất.
- Phân bố điểm số.
- Combo cao nhất.
- Tổng cú đấm trúng.
- Top võ sĩ.
- Thống kê đội.
- Thống kê phòng ban.
- Thống kê thiết bị.
- Tiến độ giải đấu.
- Danh sách vinh danh.

Cho phép tìm kiếm và lọc theo mã thành viên, tên võ sĩ, phòng ban hoặc đội.

Cho phép xuất Excel, CSV, PDF và backup sự kiện.

## 57.22. Bảo vệ dữ liệu và quyền riêng tư

- Không truyền video camera người chơi lên máy chủ.
- Không thu thập dữ liệu sinh trắc học không cần thiết.
- Không hiển thị công khai email, số điện thoại hoặc mã nhân viên.
- Cho phép sử dụng biệt danh.
- Kiểm tra tên võ sĩ và ảnh đại diện không phù hợp.
- Chống XSS.
- Giới hạn tần suất gửi request.
- Bảo vệ phiên đăng nhập.
- Bảo vệ mã khôi phục.
- Tách dữ liệu của từng chủ sàn.
- Kiểm tra quyền truy cập báo cáo.
- Có chính sách lưu trữ và xóa dữ liệu.
- Ghi nhật ký các thao tác quản trị quan trọng.

## 57.23. Các lỗi nghiêm trọng bắt buộc rà soát

| Mã lỗi | Tình huống |
|---|---|
| ARENA-01 | Bấm Thi đấu nhưng không hoạt động |
| ARENA-02 | Tạo phòng nhưng không lưu vào database |
| ARENA-03 | Người không có quyền vẫn tạo phòng được |
| ARENA-04 | Chủ sàn hết quyền vẫn tạo phòng mới |
| ARENA-05 | Chủ sàn xem được dữ liệu chủ sàn khác |
| ARENA-06 | Mã QR dẫn sai phòng |
| ARENA-07 | Mã phòng không được nhận diện |
| ARENA-08 | Người chơi không tham gia được phòng |
| ARENA-09 | Thành viên trùng tên bị gộp hồ sơ |
| ARENA-10 | Đổi tên võ sĩ làm mất thành tích |
| ARENA-11 | Điểm người này lưu sang người khác |
| ARENA-12 | Một người sử dụng vượt số lượt |
| ARENA-13 | Refresh trang tạo thêm lượt |
| ARENA-14 | Điểm gửi trùng nhiều lần |
| ARENA-15 | Chơi tự do nhưng không lưu thành tích |
| ARENA-16 | Mất mạng làm mất kết quả |
| ARENA-17 | Mất mạng làm dừng camera |
| ARENA-18 | Bảng xếp hạng không cập nhật |
| ARENA-19 | Xếp chung các thời lượng không tương đương |
| ARENA-20 | Chơi chuột được tính vào giải camera |
| ARENA-21 | Máy chủ quá tải khi 2.000 người vào phòng |
| ARENA-22 | Máy chủ quá tải khi gửi điểm đồng thời |
| ARENA-23 | Bảng xếp hạng gây giật gameplay |
| ARENA-24 | Phòng đã đóng vẫn cấp lượt mới |
| ARENA-25 | Kết quả phòng này lẫn sang phòng khác |
| ARENA-26 | Vinh danh sai người |
| ARENA-27 | Kết quả chưa xác minh được công bố chính thức |
| ARENA-28 | Cập nhật phiên bản làm mất hồ sơ võ sĩ |
| ARENA-29 | PWA mở lại không nhận ra hồ sơ đã lưu |
| ARENA-30 | API cho phép chỉnh sửa điểm trái phép |
| ARENA-31 | Mã thành viên bị sử dụng nhiều lần trái thể lệ |
| ARENA-32 | Chủ sàn đóng giải nhưng các thiết bị không nhận trạng thái |
| ARENA-33 | Đồng bộ lại làm cộng điểm hai lần |
| ARENA-34 | Mất danh sách người chơi |
| ARENA-35 | Bảng xếp hạng khác báo cáo xuất file |

Tất cả lỗi liên quan đến quyền quản trị, mất dữ liệu, sai điểm, sai người chơi và tính công bằng của giải đấu phải được ưu tiên P0.

## 57.24. Kiểm thử chịu tải

Kiểm thử các mức:

- 100 người đồng thời.
- 300 người đồng thời.
- 500 người đồng thời.
- 1.000 người đồng thời.
- 2.000 người đồng thời.

Kiểm thử:

- Cùng mở QR.
- Cùng đăng ký.
- Cùng vào phòng.
- Cùng nhận hiệu lệnh bắt đầu.
- Cùng gửi kết quả.
- Cùng mở bảng xếp hạng.
- Mạng chập chờn.
- Mất mạng.
- Gửi lại dữ liệu.
- Reconnect đồng loạt.
- Máy chủ restart.
- Database gặp lỗi.
- Nhiều chủ sàn hoạt động đồng thời.

Đo:

- API response time P50, P95 và P99.
- Tỷ lệ lỗi.
- Số kết nối đồng thời.
- Tốc độ ghi kết quả.
- Tốc độ cập nhật bảng xếp hạng.
- Số kết quả bị thiếu.
- Số kết quả trùng.
- Khả năng phục hồi.
- Mức sử dụng tài nguyên backend.

Mục tiêu đề xuất: kết quả hợp lệ được ghi nhận an toàn, API trọng yếu đạt P95 dưới 500 ms và bảng xếp hạng cập nhật trong khoảng 1–2 giây khi hạ tầng và kết nối đáp ứng.

Các KPI backend này không được nhầm lẫn với độ trễ camera. Phải đo và nghiệm thu riêng.

## 57.25. Yêu cầu ưu tiên tuyệt đối về camera

Dù có 1.000 hay 2.000 người tham gia:

- Camera phải tiếp tục hoạt động độc lập trên từng thiết bị.
- Không chờ mạng để phản hồi cú đấm.
- Không chờ server để hiển thị điểm cục bộ.
- Không để bảng xếp hạng làm chậm AI.
- Không để đồng bộ làm giật hình.
- Không gửi video camera.
- Không chạy nhiều game loop.
- Không tích lũy frame.
- Không tự reload giữa ván.

Giữ nguyên KPI camera và hiệu năng đã quy định ở Phần 54.

Điện thoại và iPad vẫn là thiết bị ưu tiên.

CAMERA FIRST – PERFORMANCE FIRST – ACCURACY FIRST.

## 57.26. Giao diện cần hoàn thiện

Thiết kế các màn hình:

1. Màn hình chào.
2. Tạo hồ sơ võ sĩ.
3. Hồ sơ thành tích cá nhân.
4. Chơi tự do.
5. Bảng xếp hạng cộng đồng.
6. Đăng nhập chủ sàn.
7. Quản lý cấp quyền.
8. Tạo phòng.
9. QR tham gia.
10. Nhập mã phòng.
11. Nhập mã thành viên.
12. Phòng chờ.
13. Danh sách võ sĩ.
14. Gameplay.
15. Kết quả cá nhân.
16. Bảng xếp hạng trực tuyến.
17. Dashboard chủ sàn.
18. Chung kết.
19. Vinh danh.
20. Lưu trữ sự kiện.

Đồng bộ phong cách GEN Z ARCADE và White Label.

Tất cả phải responsive trên điện thoại, iPad, laptop và màn hình LED.

Không sử dụng dữ liệu giả trong môi trường production.

## 57.27. Thứ tự triển khai bắt buộc

Giai đoạn 1: Tái hiện và sửa lỗi chức năng thi đấu hiện tại.

Giai đoạn 2: Xây dựng backend, database, authentication và phân quyền.

Giai đoạn 3: Hồ sơ võ sĩ và lưu lịch sử thành tích.

Giai đoạn 4: Tạo phòng, QR, mã thành viên và quản lý lượt thi đấu.

Giai đoạn 5: Bảng xếp hạng phòng và bảng xếp hạng cộng đồng.

Giai đoạn 6: Offline sync và chống ghi trùng.

Giai đoạn 7: Dashboard, thống kê và vinh danh.

Giai đoạn 8: Load test 2.000 người đồng thời.

Giai đoạn 9: Kiểm thử hồi quy toàn bộ camera, gameplay, offline và PWA.

Sau mỗi giai đoạn phải chạy build, test và báo cáo kết quả.

## 57.28. Điều kiện nghiệm thu cuối cùng

Thực hiện một bài kiểm thử thực tế:

- Super Admin cấp quyền cho chủ sàn.
- Chủ sàn đăng nhập.
- Chủ sàn tạo phòng.
- Hệ thống sinh QR.
- Hai điện thoại khác nhau quét cùng QR.
- Hai người tạo hai tên võ sĩ.
- Hai người chơi bằng camera.
- Kết quả gửi về cùng một phòng.
- Bảng xếp hạng hiển thị chính xác hai người.
- Một người mất mạng và tiếp tục chơi.
- Khi có mạng, kết quả được đồng bộ đúng một lần.
- Chủ sàn khóa kết quả.
- Vinh danh đúng người.
- Hồ sơ sự kiện được lưu lại.
- Người chơi mở game tự do và xem được lịch sử thành tích của mình.

Sau khi bài kiểm thử này thành công, tiếp tục kiểm thử quy mô lớn.

Không xác nhận hoàn thành chỉ vì giao diện tạo phòng đã xuất hiện.

Phải cung cấp source code, hướng dẫn triển khai backend, database migration, cấu hình môi trường, tài liệu phân quyền và báo cáo load test.

Giữ nguyên toàn bộ 56 phần yêu cầu trước đó, trong đó phần mới này mở rộng quy mô thi đấu và bổ sung hồ sơ võ sĩ cộng đồng.

Mục tiêu cuối cùng: mỗi người có một hồ sơ võ sĩ lâu dài; chủ sàn được cấp quyền có thể tổ chức giải đấu chuyên nghiệp; bất kỳ người chơi nào cũng có thể tham gia tự do hoặc thi đấu qua QR, lưu thành tích và chinh phục bảng xếp hạng mà không làm ảnh hưởng tốc độ nhận diện camera.