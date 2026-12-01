# PHẦN 59. OFFLINE ARENA & HYBRID GAME ENGINE – THI ĐẤU KHÔNG CẦN INTERNET

## 59.1. Mục tiêu bắt buộc

PUNCH CALM phải hoạt động bình thường dù có Internet, Internet yếu, kết nối chập chờn hoặc mất Internet hoàn toàn.

Người sử dụng chỉ cần truy cập website lần đầu, lưu PWA về màn hình chính của điện thoại, iPad hoặc laptop và chuẩn bị đầy đủ tài nguyên offline.

Sau đó chỉ cần bấm vào biểu tượng PUNCH CALM để mở game và sử dụng.

Không bắt buộc tải ứng dụng từ App Store hoặc Google Play.

Không yêu cầu cài đặt hai ứng dụng Online và Offline riêng biệt.

Sử dụng chung một bộ mã nguồn, một ứng dụng và một hệ thống gameplay.

## 59.2. Bốn chế độ chơi

Xây dựng đầy đủ:

1. QUICK PLAY – Chơi tự do.
2. OFFLINE ARENA – Thi đấu offline trên thiết bị.
3. LAN ARENA – Thi đấu nhiều thiết bị qua mạng nội bộ.
4. ONLINE ARENA – Thi đấu trực tuyến qua Internet.

Các chế độ phải sử dụng chung Camera Engine, Motion Tracking, Collision Engine, Score Engine, Combo Engine, Difficulty Engine và giao diện đồ họa.

Không phát triển phiên bản offline có chất lượng nhận diện thấp hơn phiên bản online.

## 59.3. QUICK PLAY – Chơi tự do

Người chơi nhập tên võ sĩ hoặc sử dụng hồ sơ đã lưu.

Không cần tạo phòng.

Không cần đăng nhập tài khoản trực tuyến để chơi offline.

Hỗ trợ:

- Chơi bằng camera.
- Hai tay đeo găng đấm bốc thông thường.
- Thời lượng 30, 60, 90 giây và tùy chỉnh.
- Tự động tăng độ khó từ giây thứ 10.
- Chỉ tính điểm khi đấm trúng vùng mặt.
- Điểm số lớn ở giữa màn hình.
- Hệ thống Combo.
- Danh hiệu cá nhân.
- Kỷ lục cá nhân.
- Lịch sử chơi.
- Thống kê thành tích.

Lưu toàn bộ kết quả cục bộ.

Khi có mạng, đồng bộ các thành tích đủ điều kiện lên hồ sơ cá nhân và bảng xếp hạng cộng đồng nếu người chơi lựa chọn.

## 59.4. OFFLINE ARENA – Tổ chức giải đấu không cần Internet

Cho phép chủ sàn đã được cấp quyền offline hợp lệ tạo và quản lý giải đấu trực tiếp trên thiết bị.

Hỗ trợ quy mô:

5, 10, 20, 50, 100, 300, 500, 1.000 và 2.000 người tham gia lần lượt.

Cho phép nhập số lượng tùy chỉnh trong giới hạn quyền được cấp và khả năng lưu trữ đã nghiệm thu.

Các chức năng phải hoạt động offline:

- Tạo sự kiện.
- Tạo giải đấu.
- Nhập tên chương trình.
- Upload backdrop.
- Upload logo khách hàng.
- Tùy chỉnh nhân vật.
- Tùy chỉnh năm hộp.
- Tùy chỉnh nội dung chữ.
- Import danh sách Excel hoặc CSV.
- Đăng ký người chơi thủ công.
- Tạo tên võ sĩ.
- Tạo mã thành viên.
- Quản lý hàng đợi.
- Chọn thời lượng.
- Chọn độ khó.
- Cấu hình Combo.
- Cài đặt số lượt thi đấu.
- Thi đấu cá nhân.
- Thi đấu đồng đội.
- Vòng loại.
- Chung kết.
- Tính điểm.
- Bảng xếp hạng.
- Thống kê.
- Vinh danh.
- Xuất báo cáo.
- Sao lưu.
- Lưu hồ sơ sự kiện.

Không yêu cầu truy cập máy chủ để thực hiện từng chức năng trên khi giải đấu đang vận hành offline.

## 59.5. Phân quyền chủ sàn offline

Chỉ người được Super Admin cấp quyền tổ chức mới có thể tạo giải đấu chính thức.

Khi còn Internet, cho phép chủ sàn tải và kích hoạt quyền sử dụng offline.

Quyền offline cần có:

- Owner ID.
- Mã định danh quyền sử dụng.
- Thời hạn hiệu lực.
- Số lượng sự kiện hoặc phòng được phép tạo.
- Quy mô người chơi tối đa.
- Phạm vi chức năng.
- Chữ ký số hoặc cơ chế xác minh phù hợp.

Không lưu mật khẩu Super Admin hoặc khóa bí mật trong frontend.

Không cho người chơi tự sửa LocalStorage để trở thành chủ sàn.

Không bắt buộc chủ sàn kết nối Internet mỗi lần mở giải đấu offline nếu quyền đã được cấp và vẫn hợp lệ.

Phải thừa nhận giới hạn bảo mật của môi trường offline do người dùng kiểm soát.

Việc thu hồi quyền từ xa chỉ có thể được cập nhật khi thiết bị kết nối lại. Cần có thời hạn quyền offline để giới hạn rủi ro.

Nếu quyền hết hạn giữa một giải đang tổ chức hợp lệ, áp dụng chính sách đã quy định trước để tránh làm mất kết quả hoặc gián đoạn ván đang chơi.

## 59.6. LAN ARENA – Thi đấu nhiều máy không cần Internet

Bổ sung khả năng vận hành nhiều thiết bị thông qua mạng nội bộ LAN.

Hỗ trợ kết nối:

- Điện thoại.
- iPad.
- Máy tính bảng Android.
- Laptop.
- Máy tính để bàn.

Sử dụng một máy chủ nội bộ phù hợp để quản lý giải đấu.

Mỗi thiết bị tự xử lý:

- Camera.
- AI.
- Nhận diện hai tay.
- Nhận diện cú đấm.
- Va chạm.
- Combo.
- Điểm số.
- Hiệu ứng.
- Âm thanh.

Máy chủ LAN chỉ xử lý:

- Quản lý phòng.
- Quản lý thành viên.
- QR tham gia.
- Cấp lượt thi đấu.
- Đồng bộ bắt đầu.
- Tiếp nhận kết quả.
- Bảng xếp hạng.
- Vinh danh.

Cho phép nhiều máy tham gia đồng thời mà không cần Internet.

Có thể sử dụng Wi-Fi nội bộ hoặc router riêng tại sự kiện.

Phải xử lý HTTPS và secure context phù hợp để điện thoại có thể cấp quyền camera khi truy cập qua LAN.

Không mặc định rằng chỉ cần truy cập địa chỉ IP HTTP của laptop là camera điện thoại sẽ hoạt động.

Cung cấp hướng dẫn triển khai máy chủ nội bộ thực tế.

Nếu chưa có hạ tầng LAN phù hợp, cho phép sử dụng chế độ offline độc lập và hợp nhất kết quả sau.

## 59.7. ONLINE ARENA

Giữ nguyên toàn bộ yêu cầu thi đấu trực tuyến quy mô từ 5 đến 2.000 thiết bị đồng thời.

Chỉ sử dụng Internet cho:

- Xác thực.
- Phân quyền.
- Tạo phòng.
- Tham gia phòng.
- Đồng bộ trạng thái.
- Gửi kết quả.
- Bảng xếp hạng.
- Thống kê.
- Sao lưu trực tuyến.

Không sử dụng Internet để xử lý hình ảnh camera.

Không gửi video camera lên máy chủ.

Không gọi API cho mỗi cú đấm.

## 59.8. Hybrid Connection Engine

Xây dựng cơ chế quản lý trạng thái kết nối:

- ONLINE.
- OFFLINE.
- LAN_CONNECTED.
- RECONNECTING.
- SYNC_PENDING.
- SYNCED.

Khi mất Internet:

- Không dừng camera.
- Không dừng game.
- Không reset điểm.
- Không reset Combo.
- Không reset Level.
- Không tải lại ứng dụng.
- Không đưa người chơi về trang chủ.
- Không tự động chuyển sang chế độ chuột hoặc cảm ứng.
- Không hiển thị popup lỗi mạng che khu vực chơi.

Các lượt thi đấu online đã được cấp phép có thể tiếp tục cục bộ nếu thể lệ cho phép.

Khi kết nối trở lại, tự động đồng bộ kết quả hợp lệ.

Không tự chuyển giải đấu online thành giải offline khác hoặc thay đổi thể lệ giữa ván.

Phân biệt trạng thái đang chơi với trạng thái đồng bộ dữ liệu.

## 59.9. Lưu game về màn hình chính

Giữ nguyên kiến trúc PWA.

Hỗ trợ:

- iPhone.
- iPad.
- Android.
- Laptop.
- Máy tính để bàn.

Người dùng chỉ cần mở link, chọn lưu game về thiết bị và chuẩn bị offline.

Sau khi hoàn thành, có thể:

- Đóng ứng dụng.
- Tắt Wi-Fi.
- Tắt 4G/5G.
- Mở game từ biểu tượng màn hình chính.
- Mở camera.
- Thi đấu bình thường.
- Lưu kết quả.
- Mở lại thành tích đã lưu.

Không yêu cầu truy cập Internet mỗi lần khởi động.

## 59.10. Đóng gói toàn bộ tài nguyên offline

Lưu đầy đủ:

- JavaScript.
- CSS.
- Font chữ.
- AI model.
- WASM.
- Web Worker.
- Background.
- Logo.
- Nhân vật tùy chỉnh.
- Hình ảnh khuôn mặt.
- Năm hộp.
- Nội dung chữ.
- Hiệu ứng Combo.
- Âm thanh.
- Nhạc nền.
- Huy chương.
- Cúp.
- Tài nguyên vinh danh.
- Cấu hình giải đấu.
- Hồ sơ võ sĩ.
- Danh sách thành viên đã chuẩn bị.

Sử dụng Service Worker, Cache Storage, IndexedDB hoặc cơ sở dữ liệu cục bộ phù hợp.

Không phụ thuộc CDN trong quá trình thi đấu.

Có kiểm tra tính toàn vẹn và phiên bản tài nguyên.

Không báo OFFLINE READY nếu còn thiếu tài nguyên hoặc chưa kiểm tra khởi tạo AI thành công.

## 59.11. Lưu kết quả offline

Mỗi lượt chơi phải có Attempt ID hoặc Match ID duy nhất.

Lưu:

- Fighter ID.
- Tên võ sĩ.
- Event ID.
- Tournament ID.
- Room ID nếu có.
- Điểm số.
- Tổng số cú đấm.
- Số cú đấm trúng.
- Combo cao nhất.
- Điểm thưởng.
- Danh hiệu.
- Thời lượng.
- Phiên bản thể lệ.
- Chế độ chơi.
- Trạng thái xác minh.
- Trạng thái đồng bộ.

Không chỉ lưu kỷ lục cao nhất.

Phải lưu toàn bộ lịch sử thành tích.

Sử dụng cơ chế lưu trữ bền vững, không chỉ sử dụng LocalStorage.

Không báo lưu thành công nếu dữ liệu chưa được ghi thành công.

## 59.12. Hợp nhất kết quả từ nhiều máy offline độc lập

Nếu tổ chức nhiều trạm hoàn toàn không kết nối mạng:

Mỗi trạm có thể sử dụng một bộ cấu hình giải đấu chung được chuẩn bị trước.

Cho phép xuất gói dữ liệu kết quả từ từng thiết bị.

Máy chủ hoặc máy quản trị có chức năng nhập kết quả từ các trạm để tổng hợp bảng xếp hạng.

Kiểm tra:

- Event ID.
- Tournament ID.
- Station ID.
- Fighter ID.
- Match ID.
- Phiên bản thể lệ.
- Số lượt.
- Kết quả trùng.
- Tính toàn vẹn dữ liệu.
- Xung đột kết quả.

Không cộng điểm trùng khi nhập lại cùng một file.

Không gộp kết quả của hai sự kiện khác nhau.

Không tự động ghi đè dữ liệu đã xác nhận.

Cho phép chủ sàn đối soát toàn bộ trước khi khóa bảng xếp hạng và vinh danh.

## 59.13. Đồng bộ khi có mạng trở lại

Xây dựng Sync Engine.

Các kết quả chưa đồng bộ được lưu vào hàng đợi bền vững.

Khi kết nối trở lại:

- Kiểm tra trạng thái máy chủ.
- Gửi kết quả hợp lệ.
- Retry có giới hạn.
- Sử dụng exponential backoff và jitter.
- Chống gửi trùng bằng Attempt ID.
- Xác minh quyền thi đấu.
- Kiểm tra phiên bản thể lệ.
- Đối soát xung đột.
- Xác nhận đã lưu thành công.

Không xóa kết quả cục bộ chỉ vì đã gửi request.

Chỉ đánh dấu Synced sau khi nhận được xác nhận lưu dữ liệu bền vững.

Không để quá trình đồng bộ ảnh hưởng đến FPS hoặc tốc độ nhận diện camera.

## 59.14. Bảng xếp hạng offline và online

Phân biệt:

- Kỷ lục cá nhân.
- Bảng xếp hạng trên thiết bị.
- Bảng xếp hạng giải đấu offline.
- Bảng xếp hạng LAN.
- Bảng xếp hạng phòng online.
- Bảng xếp hạng cộng đồng.

Khi offline, vẫn hiển thị đầy đủ các bảng xếp hạng có dữ liệu cục bộ.

Bảng xếp hạng cộng đồng hiển thị dữ liệu đã lưu lần gần nhất và thời điểm cập nhật.

Không giả lập rằng thứ hạng toàn cầu đang được cập nhật trực tiếp khi không có kết nối.

Kết quả chưa đồng bộ hoặc chưa xác minh phải được đánh dấu rõ ràng.

Không trộn kết quả chơi thử, chơi chuột và giải đấu camera chính thức.

## 59.15. Lưu trữ sự kiện offline

Event Library phải hoạt động hoàn chỉnh khi không có Internet.

Cho phép:

- Tạo sự kiện.
- Chỉnh sửa.
- Nhân bản.
- Lưu trữ.
- Mở lại.
- Xem báo cáo.
- Xuất kết quả.
- Vinh danh lại.
- Backup.
- Restore.

Toàn bộ dữ liệu và tài nguyên thiết kế của từng sự kiện phải được lưu riêng.

Không làm mất sự kiện cũ khi tạo sự kiện mới.

Cho phép xuất file backup đầy đủ để chuyển sang điện thoại, iPad hoặc laptop khác.

Đối với sự kiện quan trọng, khuyến nghị có bản sao lưu độc lập ngoài bộ nhớ trình duyệt.

## 59.16. Ưu tiên tuyệt đối CAMERA FIRST

Cả bốn chế độ chơi phải giữ nguyên chất lượng nhận diện camera.

Không được để Online nhanh hơn Offline hoặc ngược lại do cách thiết kế hệ thống xử lý hình ảnh không nhất quán.

Không được để những chức năng sau làm chậm camera:

- Đồng bộ kết quả.
- Bảng xếp hạng.
- Kiểm tra Internet.
- Backup.
- Xuất báo cáo.
- Lưu dữ liệu sự kiện.
- Kiểm tra quyền chủ sàn.
- Cập nhật PWA.
- Hiệu ứng vinh danh.

Mọi tác vụ mạng và dữ liệu không cần thiết phải tách khỏi đường xử lý cú đấm.

Mục tiêu:

- Độ trễ trung vị không quá 100 ms trên thiết bị chuẩn.
- P95 end-to-end không quá 150 ms.
- Độ chính xác nhận diện cú đấm hợp lệ tối thiểu 95%.
- Nhận diện được cả hai tay đeo găng thông thường.
- Không tích lũy độ trễ.
- Đồ họa hướng tới 60 FPS trên thiết bị phù hợp.

Các chỉ số phải được đo thực tế.

## 59.17. Các lỗi nghiêm trọng bắt buộc khắc phục

- OFFLINE-01: Đã lưu game nhưng không mở được khi mất mạng.
- OFFLINE-02: Chơi offline vẫn yêu cầu đăng nhập trực tuyến.
- OFFLINE-03: Mất mạng làm camera ngừng hoạt động.
- OFFLINE-04: Mất mạng làm game tự thoát.
- OFFLINE-05: Mất mạng làm reset điểm.
- OFFLINE-06: Mất mạng làm mất Combo.
- OFFLINE-07: AI model chưa được lưu.
- OFFLINE-08: Background hoặc logo bị mất.
- OFFLINE-09: Nhân vật tùy chỉnh không xuất hiện.
- OFFLINE-10: Âm thanh không hoạt động.
- OFFLINE-11: Không tạo được giải đấu offline dù có quyền.
- OFFLINE-12: Người không có quyền vẫn tạo được giải.
- OFFLINE-13: Không lưu được tên võ sĩ.
- OFFLINE-14: Không lưu được kết quả.
- OFFLINE-15: Không cập nhật bảng xếp hạng offline.
- OFFLINE-16: Không vinh danh được khi mất mạng.
- OFFLINE-17: Không xuất được báo cáo.
- OFFLINE-18: Đóng ứng dụng rồi mở lại bị mất hồ sơ.
- OFFLINE-19: Có mạng trở lại nhưng không đồng bộ.
- OFFLINE-20: Đồng bộ làm cộng điểm trùng.
- OFFLINE-21: Dữ liệu của các trạm bị trộn.
- OFFLINE-22: Không thể hợp nhất kết quả nhiều máy.
- OFFLINE-23: Cache bị xóa nhưng vẫn báo Offline Ready.
- OFFLINE-24: Cập nhật ứng dụng làm mất dữ liệu.
- OFFLINE-25: Bộ nhớ đầy nhưng vẫn báo lưu thành công.
- OFFLINE-26: Camera không hoạt động khi mở từ màn hình chính.
- OFFLINE-27: Camera điện thoại bị chặn khi kết nối LAN.
- OFFLINE-28: Đồng bộ làm giật lag gameplay.
- OFFLINE-29: Thi đấu offline chậm hơn do xử lý dữ liệu nặng.
- OFFLINE-30: Mất Internet làm thay đổi độ khó.
- OFFLINE-31: Sai thứ hạng giữa báo cáo và bảng xếp hạng.
- OFFLINE-32: Vinh danh sai người do kết quả chưa đối soát.

Bổ sung toàn bộ các lỗi này vào Bug Register, Fault Injection Test và Regression Test.

## 59.18. Kiểm thử nghiệm thu bắt buộc

Thực hiện trên iPhone, Android, iPad và laptop:

1. Mở website.
2. Lưu PWA về màn hình chính.
3. Chuẩn bị đầy đủ tài nguyên offline.
4. Cấp quyền chủ sàn offline.
5. Đóng ứng dụng.
6. Tắt Wi-Fi và dữ liệu di động.
7. Mở game từ màn hình chính.
8. Tạo giải đấu offline.
9. Đăng ký người chơi.
10. Tạo tên võ sĩ.
11. Chơi bằng camera.
12. Đeo hai găng tay đấm bốc thông thường.
13. Kiểm tra độ nhạy.
14. Kiểm tra điểm số.
15. Kiểm tra Combo.
16. Kiểm tra tăng độ khó.
17. Hoàn thành lượt chơi.
18. Lưu kết quả.
19. Cập nhật bảng xếp hạng.
20. Vinh danh người chiến thắng.
21. Xuất báo cáo Excel.
22. Xuất backup.
23. Đóng ứng dụng và mở lại.
24. Kiểm tra dữ liệu còn đầy đủ.
25. Bật lại Internet.
26. Kiểm tra đồng bộ.
27. Kiểm tra kết quả không trùng.

Kiểm thử thêm:

- 5 máy kết nối LAN.
- 10 máy kết nối LAN.
- Nhiều thiết bị offline độc lập.
- Hợp nhất kết quả các trạm.
- Mất LAN giữa trận.
- Mất Internet giữa trận.
- Mạng chập chờn liên tục.
- Giải đấu quy mô 1.000–2.000 người.
- Mất điện.
- Cập nhật ứng dụng.
- Khôi phục backup.
- Kiểm thử camera khi điện thoại đã nóng.

Phân biệt kiểm thử 2.000 người tham gia lần lượt với 2.000 thiết bị đồng thời.

## 59.19. Yêu cầu cuối cùng

Giữ nguyên toàn bộ 58 phần yêu cầu trước đó.

Không yêu cầu người chơi cài thêm ứng dụng khác.

Không để Internet trở thành điều kiện bắt buộc của gameplay.

Không tạo phiên bản offline bị cắt giảm các tính năng chính.

Không chấp nhận chỉ lưu biểu tượng website về màn hình chính mà không lưu đủ tài nguyên chơi game.

Phải sửa trực tiếp mã nguồn, xây dựng chức năng hoạt động thực tế, kiểm thử và báo cáo kết quả.

MỤC TIÊU CUỐI CÙNG:

MỞ LINK MỘT LẦN – LƯU GAME VỀ MÁY – CHƠI MỌI LÚC.

CÓ MẠNG VẪN CHƠI.
MẤT MẠNG VẪN CHƠI.
MẠNG YẾU VẪN CHƠI.
THI ĐẤU OFFLINE VẪN CÓ ĐIỂM SỐ, BẢNG XẾP HẠNG, THỐNG KÊ VÀ VINH DANH.

CAMERA FIRST – PERFORMANCE FIRST – OFFLINE FIRST – ACCURACY FIRST.