# PHẦN 51. MOBILE FIRST – TỐI ƯU PUNCH CALM CHO ĐIỆN THOẠI, IPAD VÀ LAPTOP

## 51.1. Định hướng phát triển

Điện thoại và iPad là hai nhóm thiết bị sử dụng chủ yếu của PUNCH CALM.

Hãy chuyển toàn bộ hệ thống giao diện sang kiến trúc Mobile First, sau đó mở rộng cho laptop, máy tính, TV, LED và máy chiếu.

Không sử dụng giao diện desktop rồi thu nhỏ toàn bộ xuống điện thoại.

Phải xây dựng bố cục responsive thực sự, phù hợp với kích thước, tỷ lệ màn hình, hướng camera và vùng tương tác của từng thiết bị.

## 51.2. Thiết bị và tỷ lệ màn hình

Hỗ trợ:

- iPhone.
- Điện thoại Android.
- iPad Mini.
- iPad.
- iPad Air.
- iPad Pro.
- Máy tính bảng Android.
- Laptop.
- Máy tính để bàn.
- TV.
- Màn hình LED.
- Máy chiếu.

Kiểm thử các tỷ lệ:

- 9:16.
- 19.5:9.
- 20:9.
- 16:9.
- 16:10.
- 4:3.
- Tỷ lệ màn hình LED tùy chỉnh.

Không chỉ phân biệt thiết bị bằng tên hoặc hệ điều hành. Cần dựa trên kích thước viewport, tỷ lệ màn hình và khả năng phần cứng thực tế.

## 51.3. Giao diện điện thoại ngang

Đây là bố cục ưu tiên cho chế độ chơi bằng camera.

- Bố trí năm hộp trên một hàng nếu kích thước màn hình cho phép.
- Căn đều khoảng cách.
- Giữ đủ không gian cho chú hề bật lên.
- Không để chú hề chồng lên nhau.
- Đồng hồ, điểm số và combo hiển thị phía trên.
- Thanh tiến trình năm cấp độ rõ ràng.
- Hạn chế các nút không cần thiết.
- Không có thanh cuộn.
- Không để thông báo hướng dẫn che vùng chơi.
- Có hướng dẫn đặt điện thoại cố định trước khi chơi.

Nếu màn hình ngang quá nhỏ, sử dụng bố cục thay thế đã được kiểm thử.

## 51.4. Giao diện điện thoại dọc

Không ép năm hộp nhỏ vào cùng một hàng.

Ưu tiên thử nghiệm bố cục:

- Ba hộp ở hàng trên.
- Hai hộp ở hàng dưới.
- Khoảng cách đủ để nhân vật bật lên không che các hộp khác.
- Đồng hồ và điểm số đặt ở phía trên.
- Các thành phần tự căn chỉnh theo vùng an toàn.

Nếu bố cục dọc khiến người chơi không thể tiếp cận đầy đủ năm mục tiêu bằng camera, đề xuất xoay ngang để chơi.

Không bắt buộc khóa hướng màn hình nếu trình duyệt không hỗ trợ.

## 51.5. Giao diện iPad

Tận dụng kích thước màn hình lớn hơn điện thoại.

Ưu tiên bố cục năm hộp trên một hàng khi sử dụng ngang.

Khi sử dụng dọc, áp dụng bố cục phù hợp với vùng tương tác.

Không để giao diện có quá nhiều khoảng trống hoặc các thành phần quá nhỏ.

Hỗ trợ camera trước ở cả hai hướng thiết bị.

Kiểm tra vị trí camera khác nhau giữa các dòng iPad.

Kiểm tra trường hợp sử dụng Split View, thay đổi kích thước cửa sổ và kết nối màn hình ngoài.

## 51.6. Giao diện laptop

Thiết kế theo phong cách arcade sân khấu chuyên nghiệp.

- Năm hộp nằm trên một hàng.
- Nhân vật căn giữa từng hộp.
- Đồng hồ lớn.
- Điểm số lớn.
- Combo rõ ràng.
- Thanh tiến trình cấp độ.
- Hỗ trợ fullscreen.
- Hỗ trợ camera tích hợp và webcam USB.
- Hỗ trợ trình chiếu qua HDMI.

Tách màn hình chơi và trang quản trị khi cần thiết.

## 51.7. Kích thước nhân vật

Giữ nguyên yêu cầu ở Phần 50:

- Giảm kích thước chú hề mặc định 40% so với phiên bản cũ.
- Chỉ tính điểm khi đấm trúng vùng mặt.
- Không tính điểm khi chạm tóc, mũ, trang phục, lò xo hoặc hộp.
- Từ giây thứ 10 bắt đầu tăng độ khó.
- Thu nhỏ nhân vật theo cấp độ.
- Tăng tốc độ và số mục tiêu đồng thời.

Kích thước nhân vật phải được tính tương đối theo vùng chơi của từng thiết bị.

Không áp dụng một kích thước pixel cố định cho mọi màn hình.

Không thu nhỏ nhân vật nhiều lần do kết hợp sai giữa responsive scale và difficulty scale.

Phải đặt giới hạn kích thước vùng mặt tối thiểu dựa trên khả năng nhận diện camera thực tế.

Nếu mục tiêu quá nhỏ để nhận diện chính xác, cần điều chỉnh bố cục hoặc giới hạn độ khó phù hợp trước khi bắt đầu.

Không thu nhỏ hộp và chữ theo mức độ khó.

## 51.8. Camera trước và hệ tọa độ

Ưu tiên camera trước trên điện thoại và iPad.

Xử lý chính xác:

- Camera lật gương.
- Portrait.
- Landscape.
- Camera crop.
- Camera aspect ratio.
- Viewport.
- Canvas.
- Screen orientation.
- Letterbox.
- Fullscreen.
- Hitbox.

Tách riêng tọa độ camera, tọa độ game logic và tọa độ hiển thị.

Khi người chơi đấm vào mặt chú hề trên màn hình, vị trí tác động phải trùng khớp với hitbox thực tế.

Không được xảy ra hiện tượng hiển thị nhân vật ở một nơi nhưng vùng tính điểm nằm ở nơi khác.

Khi thay đổi hướng màn hình làm thay đổi vùng tương tác, tạm dừng ván, bảo toàn điểm và thời gian, hiệu chỉnh lại trước khi tiếp tục.

## 51.9. Tối ưu giao diện dành cho giới trẻ

Phong cách GEN Z ARCADE:

- Trẻ trung.
- Năng động.
- Typography cá tính.
- Hình ảnh 3D đẹp.
- Nút bấm lớn.
- Hiệu ứng chuyển cảnh mượt.
- Điểm số nổi bật.
- Màu sắc có thể tùy chỉnh.
- Bố cục dễ hiểu.
- Không sử dụng popup sơ sài.

Màn hình chào có:

- Logo PUNCH CALM hoặc logo tùy chỉnh.
- Nhân vật đại diện.
- Nút CHƠI NGAY BẰNG CAMERA.
- Nút THI ĐẤU.
- Nút CHƠI THỬ.
- Nút THÀNH TÍCH.
- Nút HƯỚNG DẪN.
- Khu vực quản trị riêng.

Sử dụng nút thao tác cảm ứng đủ lớn, khuyến nghị vùng chạm tối thiểu khoảng 44–48 CSS pixel.

Không đặt nút quan trọng quá sát mép màn hình.

Không hiển thị nội dung kỹ thuật, đường dẫn mã nguồn hoặc lệnh npm trước người chơi.

## 51.10. Tối ưu hiệu năng điện thoại

Điện thoại có giới hạn CPU, GPU, RAM và nhiệt độ.

Yêu cầu:

- Ưu tiên camera và AI trước đồ họa trang trí.
- Sử dụng sprite 3D dựng sẵn.
- Nén hình ảnh phù hợp.
- Tải trước và decode ảnh.
- Cache background.
- Hạn chế blur và shadow động.
- Hạn chế particle.
- Không render theo toàn bộ độ phân giải vật lý nếu không cần thiết.
- Điều chỉnh DPR.
- Không mặc định render 4K.
- Không xử lý nhiều model AI đồng thời nếu không cần.
- Không tích lũy hàng đợi frame.
- Không tải tài nguyên trong lúc chơi.
- Không khởi tạo lại AI mỗi lượt.

Đồ họa hướng tới 60 FPS trên thiết bị đủ khả năng.

Với điện thoại yếu, ưu tiên duy trì 30 FPS ổn định thay vì cố đạt 60 FPS rồi giật liên tục.

Không giảm hitbox hoặc thay đổi luật thi đấu do thiết bị yếu.

## 51.11. PWA dành cho điện thoại và iPad

Hỗ trợ thêm ứng dụng ra màn hình chính khi trình duyệt cho phép.

Sau khi đã chuẩn bị đủ tài nguyên:

- Có thể mở và chơi offline.
- Không cần nhập lại đường link mỗi lần.
- Hạn chế ảnh hưởng của thanh địa chỉ trình duyệt.
- Lưu cấu hình.
- Lưu sự kiện.
- Lưu kết quả thi đấu.

Không yêu cầu cài thêm ứng dụng nhận diện hoặc phần mềm camera bên ngoài.

Website triển khai chính thức phải có secure context phù hợp để sử dụng camera.

Kiểm thử riêng Safari iOS/iPadOS và Chrome Android.

Nếu chạy trong iframe hoặc trình duyệt nhúng không được cấp quyền camera, cung cấp nút mở ứng dụng bằng trình duyệt phù hợp.

Không mặc định chuyển người chơi sang chế độ chuột/chạm nếu camera gặp lỗi có thể khôi phục.

## 51.12. Chống gián đoạn trên thiết bị di động

Xử lý các tình huống:

- Có cuộc gọi đến.
- Có thông báo hệ thống.
- Chuyển ứng dụng.
- Khóa màn hình.
- Xoay màn hình.
- Mất quyền camera.
- Camera bị ứng dụng khác chiếm.
- Mất Internet.
- Wi-Fi chuyển sang 4G/5G.
- Mạng chập chờn.
- Điện thoại nóng.
- Pin yếu.
- Trình duyệt đóng tab do thiếu RAM.
- Kết nối hoặc ngắt kết nối màn hình ngoài.

Không tự động đưa người chơi về trang chủ.

Nếu camera bị gián đoạn, giữ điểm và thời gian, khôi phục an toàn theo quy định của chế độ chơi.

Trong thi đấu chính thức, áp dụng quy trình xử lý lỗi kỹ thuật và thi đấu lại nếu không thể bảo đảm tính công bằng.

## 51.13. Tùy chỉnh giao diện riêng theo thiết bị

Tích hợp Theme Studio.

Cho phép lưu riêng bố cục:

- Mobile Portrait.
- Mobile Landscape.
- Tablet Portrait.
- Tablet Landscape.
- Desktop.
- Stage Mode.

Người quản trị có thể upload backdrop ngang và backdrop dọc riêng.

Cho phép chỉnh:

- Vị trí logo.
- Kích thước logo.
- Vị trí năm hộp.
- Khoảng cách hộp.
- Kích thước nhân vật.
- Vị trí đồng hồ.
- Vị trí điểm số.
- Font chữ.
- Cỡ chữ.
- Màu sắc.
- Background.

Toàn bộ cấu hình được lưu riêng theo từng sự kiện trong Event Library.

## 51.14. Công bằng khi thi đấu trên nhiều thiết bị

Nếu điện thoại dọc, điện thoại ngang và laptop sử dụng bố cục khác nhau, phải kiểm chứng mức độ khó tương đương.

Nếu chưa chứng minh được tính tương đương, cần thống nhất một hướng màn hình và cấu hình thiết bị cho giải đấu chính thức hoặc tách bảng xếp hạng theo hạng mục.

Không so sánh trực tiếp kết quả của người chơi có điều kiện thi đấu khác biệt đáng kể.

## 51.15. Kiểm thử bắt buộc

Kiểm thử toàn bộ ứng dụng trên thiết bị thật:

- iPhone màn hình nhỏ.
- iPhone màn hình lớn.
- Android cấu hình thấp.
- Android cấu hình phổ thông.
- Android cấu hình cao.
- iPad Mini.
- iPad Air.
- iPad Pro.
- Laptop cấu hình thấp.
- Laptop phổ thông.

Kiểm thử cả màn hình dọc và ngang.

Kiểm thử tay không và hai tay đeo găng đấm bốc thông thường.

Kiểm thử offline, camera trước, độ trễ, độ chính xác, hitbox vùng mặt, hiệu ứng chúc mừng, bảng xếp hạng và trình chiếu.

Kiểm thử ván 30, 60, 90 giây và thời gian tùy chỉnh.

Đảm bảo độ khó tăng từ giây thứ 10 theo cấu hình mới nhất.

Không tuyên bố tương thích toàn bộ thiết bị nếu chưa kiểm thử tương ứng.

## 51.16. Yêu cầu cuối cùng

Giữ nguyên toàn bộ 50 phần yêu cầu trước đó.

Ưu tiên Mobile First, đặc biệt điện thoại và iPad.

Giao diện phải đẹp, dễ sử dụng, chữ dễ đọc, camera nhạy, phản hồi nhanh, không tự thoát và hoạt động offline sau khi chuẩn bị đủ tài nguyên.

Không được chỉ sửa CSS để giao diện vừa màn hình mà bỏ qua camera, hitbox, hiệu năng và tính công bằng.

Phải sửa trực tiếp mã nguồn và kiểm thử trước khi xác nhận hoàn thành.