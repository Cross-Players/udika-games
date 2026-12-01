# PHẦN BỔ SUNG BẮT BUỘC: QUICK PLAY 5 SECONDS & HAND-FIRST AI RECOGNITION

## I. MỤC TIÊU VẬN HÀNH THỰC TẾ TẠI CÁC KHU MINI GAME

PUNCH CALM được triển khai tại các khu mini game trong sự kiện, nơi có thể có hàng trăm hoặc hàng nghìn người tham gia.

Người chơi thường đứng thành hàng và luân phiên tham gia. Vì vậy, thủ tục vào game càng lâu thì năng suất phục vụ càng thấp, gây ùn tắc và ảnh hưởng đến trải nghiệm sự kiện.

**YÊU CẦU BẮT BUỘC: TỐI ĐA KHOẢNG 5 GIÂY TỪ KHI NGƯỜI CHƠI TIẾP CẬN TRẠM ĐẾN KHI GAME SẴN SÀNG BẮT ĐẦU.**

Đây là thời gian tham gia và khởi động lượt chơi, không bao gồm thời lượng thi đấu 30, 60 hoặc 90 giây.

Mục tiêu đo lường:
- Thời gian tham gia trung vị: không quá 3 giây.
- 95% người chơi có thể bắt đầu trong tối đa 5 giây.
- Không yêu cầu thao tác kỹ thuật hoặc hướng dẫn dài.
- Không để người chơi phải chờ camera khởi động hoặc model AI tải lại.

## II. THIẾT KẾ LUỒNG THAM GIA SIÊU NHANH

### 1. Chuẩn bị sẵn sàng tại trạm

Khi trạm mini game được bật:

- Camera tự khởi tạo.
- Model AI được tải và khởi tạo trước.
- Camera liên tục kiểm tra chất lượng hình ảnh.
- AI chạy chế độ theo dõi nhẹ trong trạng thái chờ.
- Hệ thống xác định vùng chơi.
- Giao diện hiển thị nút CHƠI NGAY.
- Không phải khởi tạo lại camera hoặc tải lại model mỗi khi có người mới.

Khi kết thúc lượt trước, hệ thống tự động trở về trạng thái chờ người tiếp theo.

### 2. Luồng tham gia của người chơi

Thiết kế tối đa một thao tác chính:

1. Người chơi bước vào vị trí chơi.
2. Chạm nút CHƠI NGAY.
3. Camera xác nhận người chơi và khả năng theo dõi hai tay.
4. Game bắt đầu ngay khi điều kiện đạt yêu cầu.

Có thể thiết kế chế độ tự động bắt đầu khi phát hiện người chơi thực hiện cử chỉ sẵn sàng trong vùng chơi, nhưng phải có cơ chế chống kích hoạt nhầm bởi người đi ngang qua.

Không bắt buộc:
- Đăng ký tài khoản.
- Đăng nhập.
- Nhập email.
- Nhập số điện thoại.
- Quét QR.
- Nhập mã thành viên.
- Chọn đội.
- Điền thông tin cá nhân.
- Hiệu chỉnh camera thủ công từng người.
- Chờ tải AI.

### 3. Quản lý tên võ sĩ

Không để việc nhập tên làm chậm lượt thi.

Thiết kế:
- Tự tạo Fighter ID cho mỗi lượt/người chơi.
- Có thể nhập biệt danh ngắn nếu người chơi muốn xuất hiện tên trên bảng xếp hạng.
- Nếu bỏ qua, tự cấp tên mặc định như Võ sĩ 001, Võ sĩ 002...
- Không bắt buộc tên phải duy nhất.
- Cho phép cập nhật tên sau khi thi đấu.
- Không yêu cầu người chơi tạo tài khoản để lưu kết quả.

Đối với chế độ offline, kết quả phải tự động lưu ngay sau trận.

## III. THAY ĐỔI TRỌNG TÂM NHẬN DIỆN AI: HAND-FIRST RECOGNITION

Không thiết kế hệ thống phụ thuộc quá nhiều vào việc nhận diện khuôn mặt hoặc toàn bộ cơ thể.

Trong game boxing, yếu tố quyết định là chuyển động của hai tay.

Hãy thiết kế hệ thống nhận diện theo thứ tự ưu tiên:

### Ưu tiên 1: Chuyển động hai tay

Đây là nguồn dữ liệu quan trọng nhất để nhận diện cú đấm.

Phải theo dõi:
- Vị trí tay trái.
- Vị trí tay phải.
- Cổ tay trái và phải.
- Khuỷu tay trái và phải.
- Hướng chuyển động.
- Tốc độ chuyển động.
- Gia tốc.
- Quỹ đạo đấm.
- Điểm bắt đầu và kết thúc chuyển động.
- Thời điểm tay tiến vào và rời vùng mục tiêu.

Hai tay phải được tracking độc lập.

Nếu tay trái bị che khuất trong một số frame thì vẫn phải tiếp tục theo dõi tay phải, và ngược lại.

Không để mất tracking một tay khiến toàn bộ hệ thống dừng hoạt động nếu tay còn lại vẫn được theo dõi đáng tin cậy.

### Ưu tiên 2: Nhận diện cánh tay và tư thế hỗ trợ

Sử dụng:
- Vai.
- Khuỷu tay.
- Cẳng tay.
- Cổ tay.
- Vị trí thân trên.

Các điểm này dùng để xác định chuyển động có xuất phát từ cánh tay và có quỹ đạo giống một cú đấm hay không.

Không cần bắt người chơi đứng đúng một tư thế cứng nhắc.

### Ưu tiên 3: Nhận diện người chơi

Chỉ cần xác định người đang tham gia trong vùng chơi.

Không yêu cầu nhận diện danh tính bằng khuôn mặt.

Không sử dụng Face Recognition làm điều kiện bắt buộc để bắt đầu game.

Có thể dùng Person Detection, Pose Estimation và Tracking ID để phân biệt người chơi chính với người đi ngang qua.

### Ưu tiên 4: Nhận diện găng boxing

Người chơi sử dụng găng boxing thông thường, không có cảm biến.

Không phụ thuộc vào nhận diện ngón tay vì găng boxing che khuất các điểm này.

Ưu tiên theo dõi cổ tay, cẳng tay, chuyển động của khối găng và quỹ đạo tay.

Phải thử nghiệm với:
- Găng boxing màu đỏ.
- Găng boxing màu xanh.
- Găng boxing màu đen.
- Găng boxing màu sáng.
- Các kích thước găng khác nhau.

Không được giả định model nhận diện tốt mọi màu găng khi chưa kiểm thử.

## IV. CƠ CHẾ NHẬN DIỆN CÚ ĐẤM

Hãy thiết kế AI theo chuỗi chuyển động liên tục thay vì nhận diện một hình ảnh đơn lẻ.

Một cú đấm hợp lệ phải được phân tích dựa trên:

1. Tay bắt đầu chuyển động.
2. Tay tăng tốc theo hướng đấm.
3. Quỹ đạo di chuyển hướng về vùng mặt của nhân vật.
4. Tay tiến vào vùng va chạm hợp lệ.
5. Hệ thống xác nhận cú đấm.
6. Tay rời khỏi vùng mục tiêu hoặc hoàn thành chu kỳ chuyển động.

Phải phân biệt:
- Đấm trúng mặt.
- Đấm hụt.
- Đấm vào tóc.
- Đấm vào trang phục.
- Đưa tay lên thủ.
- Vung tay.
- Di chuyển tay thông thường.
- Đấm liên tiếp.
- Hai tay đấm luân phiên.
- Hai tay chuyển động đồng thời.

Không cộng điểm chỉ vì cổ tay hoặc găng tay xuất hiện trong vùng mặt.

Kết hợp quỹ đạo, tốc độ, hướng di chuyển, tracking confidence và vùng va chạm để xác nhận.

Không tính trùng một cú đấm qua nhiều frame.

## V. KHÔNG HIỆU CHỈNH LẠI CAMERA CHO TỪNG NGƯỜI

Đây là yêu cầu rất quan trọng đối với mini game.

Tại mỗi trạm, camera được lắp cố định và phải được hiệu chỉnh trước khi mở cửa sự kiện.

Thực hiện một lần:
- Xác định vùng đứng.
- Xác định góc camera.
- Xác định vùng nhận diện.
- Xác định vùng hoạt động của hai tay.
- Xác định vùng mục tiêu của nhân vật.
- Kiểm tra chất lượng camera.
- Kiểm tra khả năng nhận diện găng boxing.

Khi người chơi mới bước vào:
- Tự động nhận diện vị trí.
- Tự động thiết lập tracking.
- Tự động theo dõi hai tay.
- Không bắt người chơi căn chỉnh camera.
- Không bắt người chơi làm bài kiểm tra kỹ thuật dài.

Nếu người chơi đứng sai vị trí, chỉ hiển thị một thông báo ngắn và dễ hiểu.

## VI. TỐI ƯU TỐC ĐỘ NHẬN DIỆN

Thiết kế theo hướng:

- Model AI luôn được khởi tạo sẵn.
- Không tải lại model giữa các lượt chơi.
- Không khởi động lại camera giữa các lượt chơi nếu không cần thiết.
- Không chạy các tác vụ AI nặng không cần thiết trong chế độ chờ.
- Ưu tiên xử lý chuyển động hai tay.
- Tách luồng AI khỏi giao diện game.
- Không xử lý frame cũ khi đã có frame mới hơn.
- Tối ưu tài nguyên sau mỗi lượt.
- Không để bộ nhớ tăng dần khi nhiều người chơi liên tiếp.

Mỗi lần kết thúc trận:
- Lưu kết quả.
- Giải phóng dữ liệu tạm của người chơi cũ.
- Reset trạng thái tracking.
- Không reset camera hoặc tải lại model nếu không cần.
- Chuyển ngay sang chế độ chờ người mới.

## VII. XỬ LÝ TRƯỜNG HỢP NHIỀU NGƯỜI ĐỨNG GẦN TRẠM

Các khu mini game thường đông người và có nhiều người đứng xem.

Phải bảo đảm:
- Chỉ một người được chọn làm người chơi chính trong một lượt.
- Người đứng xem không kích hoạt tính điểm.
- Người đi ngang không làm thay đổi tracking.
- Không chuyển tracking ID sang người khác giữa trận.
- Nếu người chơi chính rời vùng chơi, tạm dừng tính điểm.
- Người mới chỉ được bắt đầu khi lượt cũ đã kết thúc và dữ liệu đã được lưu.

Nếu cần, sử dụng vùng chơi được đánh dấu rõ ràng trên sàn hoặc trong giao diện.

## VIII. TIÊU CHUẨN KIỂM THỬ NGHIỆM THU

Bắt buộc kiểm thử các tình huống:

1. Người chơi mới bước đến và bắt đầu trong 5 giây.
2. Người chơi liên tiếp thay nhau tại cùng một trạm.
3. Người chơi đeo găng cả hai tay.
4. Người chơi chỉ sử dụng tay trái.
5. Người chơi chỉ sử dụng tay phải.
6. Người chơi đổi tay liên tục.
7. Người chơi đấm nhanh.
8. Người chơi đấm liên tục.
9. Người chơi đấm hụt.
10. Người chơi đưa tay lên thủ.
11. Người đứng xem di chuyển phía sau.
12. Hai người đứng gần nhau.
13. Người chơi bước ra khỏi vùng nhận diện.
14. Lượt thi kết thúc và người tiếp theo bắt đầu ngay.
15. Thi đấu offline liên tục nhiều lượt.

Chỉ số phải ghi nhận:
- Thời gian từ lúc người chơi tiếp cận đến khi bắt đầu.
- Thời gian nhận diện hai tay.
- Tỷ lệ mất tracking.
- Tỷ lệ nhận diện cú đấm hợp lệ.
- Tỷ lệ cộng điểm sai.
- Thời gian reset giữa hai lượt.
- FPS thực tế.
- Độ trễ từ cú đấm đến khi hiển thị điểm.

Không được chỉ thử nghiệm trên một người hoặc một loại găng.

## IX. KẾT QUẢ CẦN ĐẠT

PUNCH CALM phải đáp ứng các nguyên tắc:

1. Người chơi có thể tham gia trong tối đa khoảng 5 giây.
2. Không phải đăng nhập hay điền nhiều thông tin.
3. Camera luôn sẵn sàng tại trạm.
4. AI ưu tiên nhận diện chuyển động hai tay.
5. Nhận diện được khi người chơi đeo găng boxing thông thường.
6. Không bắt buộc nhận diện khuôn mặt.
7. Hai tay được theo dõi độc lập.
8. Không tính điểm cho chuyển động không hợp lệ.
9. Không bỏ qua cú đấm hợp lệ trong điều kiện thiết bị đạt chuẩn.
10. Kết thúc một lượt là sẵn sàng cho người tiếp theo.
11. Không mất kết quả thi đấu.
12. Hoạt động ổn định trong môi trường sự kiện đông người.

**YÊU CẦU TRIỂN KHAI:** Hãy kiểm tra mã nguồn hiện tại, tích hợp các yêu cầu trên vào kiến trúc đang có, trực tiếp sửa và kiểm thử. Không chỉ tạo thêm một màn hình giao diện nhanh mà phải tối ưu thực sự thời gian khởi tạo camera, tải model, tracking và chuyển tiếp giữa các lượt chơi.

Ưu tiên cao nhất: tốc độ tham gia nhanh, nhận diện hai tay chính xác, không cộng điểm sai và phục vụ liên tục nhiều người tại một trạm mini game.