# PHẦN 55. INSTALLABLE PWA – LƯU GAME VỀ MÀN HÌNH CHÍNH KHÔNG CẦN APP STORE

## 55.1. Mục tiêu

Xây dựng PUNCH CALM dưới dạng Progressive Web App (PWA).

Người chơi chỉ cần truy cập đường link lần đầu, sau đó có thể lưu biểu tượng game trực tiếp lên màn hình chính của điện thoại, iPad hoặc laptop.

Không yêu cầu:

- Tải ứng dụng từ App Store.
- Tải ứng dụng từ Google Play.
- Cài đặt APK.
- Cài đặt phần mềm camera.
- Cài đặt phần mềm AI.
- Cài đặt thêm tiện ích trình duyệt.
- Nhập lại đường link mỗi lần chơi.

Sau khi lưu, người chơi chỉ cần bấm vào biểu tượng PUNCH CALM để mở game giống như một ứng dụng thông thường.

## 55.2. Nút lưu ứng dụng

Bổ sung trên màn hình chào và trang cài đặt:

- LƯU GAME VỀ THIẾT BỊ.
- THÊM VÀO MÀN HÌNH CHÍNH.
- CHUẨN BỊ CHƠI OFFLINE.

Tự động nhận biết nền tảng và hiển thị hướng dẫn phù hợp.

Trên Android và Chrome/Edge tương thích, sử dụng cơ chế cài đặt PWA của trình duyệt.

Trên iPhone và iPad, hiển thị hướng dẫn trực quan cách thêm ứng dụng vào màn hình chính bằng Safari.

Không giả lập thông báo đã cài đặt thành công nếu người dùng chưa thực hiện thao tác cài đặt.

Khi phát hiện ứng dụng đang chạy ở chế độ standalone, không tiếp tục hiển thị lời mời cài đặt không cần thiết.

## 55.3. Nhận diện ứng dụng

Thiết kế:

- Icon PUNCH CALM chuyên nghiệp.
- Biểu tượng găng tay đấm bốc 3D.
- Màu tím và vàng mặc định.
- Splash Screen phù hợp với nền tảng.
- Tên ứng dụng.
- Tên rút gọn.
- Biểu tượng phù hợp nhiều độ phân giải.

Bổ sung Web App Manifest với các cấu hình phù hợp:

- name.
- short_name.
- id.
- description.
- start_url.
- scope.
- display: standalone.
- background_color.
- theme_color.
- icons.
- Maskable icons.

Hỗ trợ Apple Touch Icon.

Không phụ thuộc vào emoji làm biểu tượng chính thức của ứng dụng.

## 55.4. Chế độ mở ứng dụng độc lập

Khi mở game từ màn hình chính:

- Hiển thị giao diện giống ứng dụng độc lập.
- Hạn chế thanh địa chỉ trình duyệt.
- Tận dụng tối đa diện tích màn hình.
- Hỗ trợ điện thoại dọc và ngang.
- Hỗ trợ iPad.
- Hỗ trợ laptop.
- Hỗ trợ Safe Area.
- Không để tai thỏ che điểm số.
- Không bắt buộc mở thêm tab trình duyệt.

Cho phép fullscreen khi nền tảng hỗ trợ.

Không giả định tất cả trình duyệt đều hỗ trợ fullscreen và khóa hướng màn hình giống nhau.

## 55.5. Camera trong chế độ PWA

Đây là yêu cầu P0 tuyệt đối.

Camera phải hoạt động ổn định khi người chơi mở game từ biểu tượng trên màn hình chính.

Kiểm thử riêng:

- Camera trước iPhone.
- Camera trước Android.
- Camera trước iPad.
- Camera laptop.
- Webcam USB.
- Tay không.
- Hai tay đeo găng đấm bốc thông thường.

Triển khai website bằng HTTPS và secure context phù hợp.

Xin quyền camera đúng quy trình của hệ điều hành và trình duyệt.

Không yêu cầu quyền camera liên tục nếu quyền vẫn còn hiệu lực.

Nếu camera bị hệ điều hành thu hồi quyền hoặc gián đoạn, phải có cơ chế khôi phục an toàn.

Không tự động đưa người chơi về trang chủ.

Giữ nguyên toàn bộ yêu cầu Ultra Low Latency Camera Engine tại Phần 54.

## 55.6. Tải và lưu toàn bộ tài nguyên offline

Sử dụng Service Worker, Cache Storage và IndexedDB phù hợp.

Tải và lưu:

- Mã nguồn game.
- JavaScript.
- CSS.
- Font chữ.
- AI model.
- MediaPipe và WASM nếu sử dụng.
- Web Worker.
- Năm chú hề.
- Năm hộp.
- Background.
- Logo doanh nghiệp.
- Nội dung tùy chỉnh.
- Hiệu ứng Combo.
- Âm thanh.
- Nhạc nền.
- Hình ảnh huy chương.
- Màn hình vinh danh.
- Cấu hình sự kiện.
- Dữ liệu người chơi đã chuẩn bị.

Bổ sung hiển thị tiến trình tải thực tế.

Chỉ báo OFFLINE READY khi tất cả tài nguyên bắt buộc đã đầy đủ, tương thích và khởi tạo thành công.

Sau khi hoàn thành, người chơi có thể đóng ứng dụng, tắt Internet và mở lại game từ màn hình chính.

Không chỉ lưu đường link mà phải lưu đủ tài nguyên để chơi thực sự.

## 55.7. Lưu dữ liệu bền vững

Lưu trên thiết bị:

- Thành tích cá nhân.
- Kỷ lục.
- Danh hiệu.
- Lịch sử chơi.
- Hồ sơ sự kiện.
- Danh sách người chơi.
- Kết quả thi đấu.
- Bảng xếp hạng.
- Cấu hình Theme Studio.
- Background và logo.
- Nội dung năm hộp.

Không phụ thuộc hoàn toàn vào LocalStorage.

Sử dụng IndexedDB hoặc cơ chế lưu trữ phù hợp.

Kiểm tra dung lượng lưu trữ.

Sử dụng persistent storage khi trình duyệt hỗ trợ và cấp phép.

Bổ sung backup và export dữ liệu vì hệ điều hành hoặc trình duyệt vẫn có thể xóa dữ liệu website.

Không để việc cài đặt PWA hoặc cập nhật ứng dụng làm mất dữ liệu sự kiện.

## 55.8. Cập nhật ứng dụng

Khi có phiên bản mới:

- Kiểm tra cập nhật ngoài thời gian thi đấu.
- Hiển thị thông báo cập nhật.
- Cho phép cập nhật khi thuận tiện.
- Tải tài nguyên mới an toàn.
- Kiểm tra tính tương thích.
- Giữ nguyên hồ sơ sự kiện.
- Giữ nguyên thành tích và cấu hình.
- Có cơ chế phục hồi nếu cập nhật thất bại.

Tuyệt đối không tự động tải lại game giữa ván.

Không xóa cache phiên bản đang sử dụng khi tài nguyên phiên bản mới chưa hoàn chỉnh.

Không để cập nhật làm tăng độ trễ camera.

## 55.9. Các lỗi nghiêm trọng phải phòng ngừa

- PWA-01: Không thể thêm game vào màn hình chính.
- PWA-02: Lưu thành công nhưng mở game bị màn hình trắng.
- PWA-03: Mở ứng dụng offline nhưng vẫn yêu cầu Internet.
- PWA-04: Chỉ lưu shortcut mà chưa lưu tài nguyên.
- PWA-05: Camera hoạt động trên trình duyệt nhưng không hoạt động trong PWA.
- PWA-06: Mở ứng dụng liên tục phải cấp lại quyền camera không cần thiết.
- PWA-07: Đóng ứng dụng rồi mở lại bị mất dữ liệu.
- PWA-08: Cập nhật làm mất thành tích.
- PWA-09: Cập nhật làm mất hồ sơ sự kiện.
- PWA-10: Cache thiếu model AI.
- PWA-11: Cache thiếu hình ảnh hoặc âm thanh.
- PWA-12: Báo Offline Ready sai.
- PWA-13: Camera chậm hơn khi chạy PWA.
- PWA-14: Chơi vài giây bị văng ra ngoài.
- PWA-15: Xoay màn hình làm reset ván.
- PWA-16: Thanh hệ thống che điểm số.
- PWA-17: Tự tải lại giữa trận.
- PWA-18: Bộ nhớ đầy nhưng vẫn báo lưu thành công.
- PWA-19: Mất background và logo khi offline.
- PWA-20: Phiên bản trình duyệt và PWA lưu dữ liệu không nhất quán.

Bổ sung toàn bộ các lỗi này vào Bug Register và Regression Test.

## 55.10. Kiểm thử nghiệm thu

Thực hiện quy trình sau trên iPhone, Android, iPad và laptop:

1. Truy cập đường link PUNCH CALM.
2. Lưu ứng dụng vào màn hình chính.
3. Tải đầy đủ tài nguyên offline.
4. Đóng ứng dụng.
5. Tắt Wi-Fi và dữ liệu di động.
6. Mở lại game từ biểu tượng trên màn hình chính.
7. Khởi động camera trước.
8. Nhận diện cả hai tay đeo găng thông thường.
9. Chơi ván 30, 60 và 90 giây.
10. Kiểm tra điểm số trung tâm.
11. Kiểm tra các mốc Combo.
12. Kiểm tra tăng độ khó từ giây thứ 10.
13. Kiểm tra hitbox vùng mặt chú hề.
14. Kiểm tra danh hiệu và lời chúc mừng.
15. Lưu kết quả.
16. Đóng ứng dụng và mở lại.
17. Kiểm tra lịch sử và thành tích.
18. Bật lại Internet.
19. Kiểm tra đồng bộ kết quả nếu có.
20. Kiểm tra khả năng cập nhật phiên bản mới.

Không đánh dấu hoàn thành nếu chỉ kiểm thử bằng chuột hoặc mô phỏng trên trình duyệt desktop.

Giữ nguyên toàn bộ 54 phần yêu cầu trước đó.

Ưu tiên tuyệt đối tốc độ nhận diện camera, độ trễ thấp, tính chính xác, khả năng chơi offline và sự ổn định trên điện thoại, iPad.

MỤC TIÊU: MỞ LINK MỘT LẦN – LƯU VỀ MÀN HÌNH – BẤM ICON LÀ CHƠI – KHÔNG CẦN APP STORE – KHÔNG CẦN INTERNET TRONG LÚC CHƠI SAU KHI ĐÃ CHUẨN BỊ OFFLINE.