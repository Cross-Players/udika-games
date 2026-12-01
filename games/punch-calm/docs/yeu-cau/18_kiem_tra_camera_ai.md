# YÊU CẦU KIỂM TRA, SỬA LỖI VÀ TỐI ƯU TOÀN DIỆN HỆ THỐNG CAMERA AI – GAME PUNCH CALM

## I. VAI TRÒ VÀ NHIỆM VỤ

Bạn là chuyên gia cấp cao về:

- Computer Vision và Real-time Object/Pose Tracking.
- AI Hand Tracking, Human Pose Estimation và Motion Detection.
- Xử lý hình ảnh và video thời gian thực.
- Tối ưu hiệu năng camera trên Web, PWA và thiết bị di động.
- WebAssembly, Web Workers, WebGL/WebGPU và xử lý AI trên trình duyệt.
- Kiến trúc Offline-first, đồng bộ dữ liệu Online và quản lý giải đấu.
- Kiểm thử phần mềm đa thiết bị, đa hệ điều hành và đa trình duyệt.

Bạn đang được giao nhiệm vụ kiểm tra, sửa lỗi và hoàn thiện toàn diện hệ thống camera AI của game PUNCH CALM.

**Yêu cầu quan trọng: Không chỉ phân tích hoặc đề xuất giải pháp. Bạn phải trực tiếp kiểm tra mã nguồn, xác định nguyên nhân, thực hiện sửa chữa, tối ưu và chạy kiểm thử trong phạm vi môi trường được cung cấp.**

Không tự ý viết lại toàn bộ dự án nếu chưa có bằng chứng kiến trúc hiện tại không đáp ứng được yêu cầu. Ưu tiên bảo toàn các tính năng đang hoạt động tốt.

---

## II. BỐI CẢNH VÀ NGUYÊN LÝ HOẠT ĐỘNG CỦA GAME

PUNCH CALM là game tương tác boxing sử dụng camera để nhận diện chuyển động của người chơi.

Nguyên lý:

1. Người chơi đứng trước camera.
2. Hệ thống nhận diện người chơi và theo dõi hai cánh tay.
3. Người chơi đeo găng boxing thông thường, không có cảm biến điện tử.
4. Người chơi thực hiện các cú đấm bằng tay trái hoặc tay phải.
5. Hệ thống phân tích chuyển động và xác định cú đấm có thực sự trúng vùng mặt của nhân vật hay không.
6. Nếu cú đấm hợp lệ, hệ thống cộng điểm ngay lập tức.
7. Nếu người chơi đấm hụt, đấm vào tóc, trang phục hoặc vùng không hợp lệ thì không được cộng điểm.

Các đặc điểm cần giữ nguyên:

- Có thể sử dụng hai tay cùng lúc.
- Nhận diện được khi người chơi đeo cả hai găng boxing.
- Không yêu cầu găng boxing có cảm biến.
- Không yêu cầu người chơi cài thêm thiết bị nhận diện.
- Game có thể chạy trên máy tính, laptop, điện thoại và iPad.
- Hỗ trợ thi đấu Online và Offline.
- Ưu tiên xử lý hình ảnh trực tiếp trên thiết bị người chơi.
- Không làm chậm hoạt ảnh, hiệu ứng và trải nghiệm game.

**Đặc biệt:** Không được đồng nhất việc nhận diện bàn tay với việc nhận diện cú đấm. Một bàn tay xuất hiện gần nhân vật không có nghĩa là người chơi đã đấm trúng mục tiêu.

---

## III. GIAI ĐOẠN 1 – KIỂM TRA TOÀN BỘ MÃ NGUỒN HIỆN TẠI

Trước khi sửa, hãy đọc và kiểm tra toàn bộ các thành phần liên quan.

### 1. Kiểm tra camera

- Cơ chế khởi tạo camera.
- Cơ chế xin quyền truy cập camera.
- Cơ chế lựa chọn camera trước/sau.
- Cơ chế lựa chọn webcam tích hợp và webcam USB.
- Độ phân giải hình ảnh.
- FPS thực tế.
- Khả năng lấy nét và chất lượng hình ảnh.
- Cơ chế theo dõi người chơi.
- Khả năng duy trì camera trong suốt trận đấu.
- Cơ chế xử lý khi camera bị ngắt kết nối.
- Cơ chế giải phóng camera khi kết thúc trận.

### 2. Kiểm tra AI nhận diện

- Model AI đang sử dụng.
- Phiên bản model và thư viện.
- Cơ chế nhận diện cơ thể.
- Cơ chế nhận diện hai tay.
- Cơ chế theo dõi cổ tay, khuỷu tay và vai.
- Cơ chế nhận diện găng boxing.
- Cơ chế phân tích hướng và tốc độ chuyển động.
- Cơ chế xác định cú đấm.
- Cơ chế xác định điểm va chạm.
- Cơ chế loại bỏ các chuyển động không hợp lệ.
- Ngưỡng confidence hiện tại.
- Tình trạng bỏ sót và nhận diện nhầm.

### 3. Kiểm tra hiệu năng

- CPU và RAM sử dụng.
- GPU acceleration nếu có.
- Thời gian xử lý mỗi khung hình.
- Độ trễ từ lúc camera ghi nhận chuyển động đến lúc hệ thống xác nhận cú đấm.
- Tình trạng nghẽn luồng xử lý.
- Tình trạng rò rỉ bộ nhớ.
- Khả năng chạy liên tục trong 30–90 phút.
- Tình trạng nóng máy và giảm hiệu năng.

### 4. Kiểm tra hệ thống Offline và Online

- Model AI có thực sự chạy offline không?
- Có phụ thuộc CDN, API hoặc Internet để tải model không?
- Tài nguyên nào chưa được lưu cục bộ?
- Kết quả thi được lưu ở đâu?
- Có mất kết quả khi đóng trình duyệt không?
- Có ghi trùng lượt thi không?
- Khi mất mạng rồi kết nối lại, dữ liệu có đồng bộ chính xác không?
- Nhiều người thi đồng thời có gây xung đột dữ liệu không?

Sau khi kiểm tra, lập danh sách lỗi theo 4 mức:

- CRITICAL: Lỗi khiến không thể thi hoặc làm sai kết quả nghiêm trọng.
- HIGH: Lỗi ảnh hưởng đến độ chính xác, tốc độ và trải nghiệm.
- MEDIUM: Lỗi tương thích hoặc hiệu năng.
- LOW: Lỗi giao diện và tối ưu nhỏ.

Không được kết luận một tính năng đang hoạt động tốt nếu chưa kiểm tra bằng mã nguồn hoặc thử nghiệm thực tế.

---

## IV. GIAI ĐOẠN 2 – TỐI ƯU HỆ THỐNG CAMERA

### 1. Tự động lựa chọn cấu hình camera phù hợp

Thiết kế cơ chế tự động phát hiện khả năng camera của thiết bị.

Cấu hình mục tiêu:

- Độ phân giải ưu tiên: 1280 × 720.
- FPS mục tiêu: 60 FPS khi thiết bị hỗ trợ.
- FPS tối thiểu để thi đấu: 30 FPS ổn định.
- Tự động điều chỉnh cấu hình khi thiết bị yếu.
- Không ép camera sử dụng cấu hình mà thiết bị không hỗ trợ.

Sử dụng cơ chế thử cấu hình theo thứ tự ưu tiên:

1. Thử cấu hình tối ưu.
2. Nếu không hỗ trợ, tự động chuyển sang cấu hình tương thích.
3. Đo chất lượng hình ảnh và FPS thực tế.
4. Nếu không đạt tiêu chuẩn, cảnh báo người chơi.
5. Không cho bắt đầu thi khi điều kiện không đảm bảo.

Không chỉ dựa vào thông số camera được khai báo. Phải đo FPS thực tế và độ ổn định trong một khoảng thời gian.

### 2. Phát hiện camera bị mờ

Xây dựng Camera Quality Detection để đánh giá:

- Độ nét.
- Độ sáng.
- Độ tương phản.
- Tình trạng thiếu sáng.
- Tình trạng ngược sáng.
- Tình trạng nhòe chuyển động.
- Độ ổn định của hình ảnh.
- Khả năng nhận diện người chơi và hai tay.

Có thể sử dụng các phương pháp đánh giá độ sắc nét như Variance of Laplacian hoặc phương pháp phù hợp hơn với kiến trúc hiện tại.

Không sử dụng một ngưỡng cố định thiếu kiểm chứng cho mọi thiết bị. Hãy hiệu chỉnh ngưỡng bằng hình ảnh thử nghiệm thực tế.

Nếu hình ảnh không đạt:

- Hiển thị cảnh báo camera đang bị mờ.
- Hướng dẫn lau ống kính.
- Hướng dẫn tăng ánh sáng.
- Hướng dẫn điều chỉnh khoảng cách.
- Hướng dẫn thay đổi góc camera.
- Cho phép kiểm tra lại.

Không được âm thầm sử dụng hình ảnh chất lượng thấp để tiếp tục tính điểm.

### 3. Tự động hiệu chỉnh vị trí người chơi

Khi mở camera:

- Xác định người chơi chính.
- Xác định vị trí đầu, vai, thân trên và hai cánh tay.
- Kiểm tra người chơi có nằm trong khung hình không.
- Kiểm tra hai tay có thể được theo dõi không.
- Kiểm tra khoảng cách và góc đứng.
- Khóa đối tượng người chơi trong phiên thi.

Nếu có người khác đi ngang qua, không được tự động chuyển đối tượng nhận diện sang người đó.

Nếu người chơi ra khỏi khung hình hoặc bị mất theo dõi:

- Tạm dừng tính điểm.
- Hiển thị hướng dẫn đứng lại vị trí.
- Khôi phục theo dõi khi nhận diện lại được đúng người chơi.
- Không tính điểm cho chuyển động trong thời gian mất theo dõi.

Không sử dụng nhận diện danh tính khuôn mặt để xác định người chơi. Chỉ cần theo dõi đối tượng trong phiên thi bằng mã phiên hoặc tracking ID.

---

## V. GIAI ĐOẠN 3 – TỐI ƯU AI NHẬN DIỆN CÚ ĐẤM

Đây là phần quan trọng nhất của toàn bộ dự án.

### 1. Theo dõi hai tay độc lập

Phải theo dõi được:

- Tay trái.
- Tay phải.
- Cổ tay.
- Khuỷu tay.
- Vai.
- Hướng chuyển động.
- Tốc độ chuyển động.
- Quỹ đạo di chuyển của tay.

Không phụ thuộc hoàn toàn vào nhận diện từng ngón tay vì găng boxing có thể che khuất các điểm đặc trưng.

Ưu tiên kết hợp Human Pose Estimation, Wrist/Arm Tracking và Hand Tracking nếu phù hợp với model hiện tại.

Phải kiểm tra thực tế khả năng nhận diện khi người chơi đeo găng boxing thông thường.

Nếu model hiện tại không đủ khả năng nhận diện găng boxing, phải xác định rõ giới hạn và đề xuất phương án cải thiện. Không được giả định model chắc chắn nhận diện được găng khi chưa thử nghiệm.

### 2. Phân biệt chuyển động tay và cú đấm hợp lệ

Thiết kế cơ chế phân tích theo chuỗi thời gian, không quyết định chỉ từ một khung hình.

Một cú đấm cần được phân tích qua các trạng thái:

- READY: Tay ở trạng thái sẵn sàng.
- WINDUP: Bắt đầu chuyển động đấm.
- PUNCHING: Tay tăng tốc hướng về mục tiêu.
- IMPACT: Quỹ đạo đi vào vùng mục tiêu hợp lệ.
- RECOVERY: Tay rút khỏi vùng mục tiêu và chuẩn bị cho cú đấm tiếp theo.

Các trạng thái phải được hiệu chỉnh dựa trên chuyển động thực tế và model hiện tại. Không áp dụng máy móc nếu không phù hợp với kiến trúc nhận diện.

Phải phân biệt:

- Đấm trúng mặt.
- Đấm hụt.
- Đấm vào tóc.
- Đấm vào trang phục.
- Đấm vào vùng ngoài mục tiêu.
- Đưa tay lên thủ.
- Vung tay không có ý định đấm.
- Di chuyển tay thông thường.
- Đứng yên.
- Hai tay chuyển động đồng thời.

### 3. Xác định vùng tính điểm chính xác

Vùng tính điểm chỉ bao gồm vùng mặt được thiết lập trên nhân vật.

Không tính điểm khi chạm:

- Tóc.
- Mũ.
- Trang phục.
- Cổ.
- Vai.
- Phần thân.
- Các vùng ngoài vùng mục tiêu.

Phải sử dụng tọa độ chuẩn hóa hoặc hệ tọa độ thống nhất giữa camera và game.

Nếu nhân vật di chuyển, thu nhỏ, phóng to hoặc thay đổi vị trí thì vùng mục tiêu phải cập nhật theo đúng animation và vị trí hiện tại.

Không sử dụng vùng va chạm cố định nếu nhân vật có hoạt ảnh thay đổi vị trí hoặc kích thước.

### 4. Cơ chế chống cộng điểm sai

Bắt buộc triển khai:

- Mỗi cú đấm hợp lệ chỉ tạo một sự kiện cộng điểm.
- Không cộng điểm liên tục khi tay nằm trong vùng mục tiêu.
- Không tính lại một cú đấm do nhiều frame liên tiếp cùng nhận diện.
- Không tính điểm khi confidence thấp.
- Không tính điểm khi mất tracking.
- Không tính điểm khi camera bị mờ nghiêm trọng.
- Không tính điểm khi tay chỉ đi ngang qua vùng mặt nhưng không đáp ứng điều kiện cú đấm.
- Có thời gian phục hồi hợp lý để phân biệt các cú đấm liên tiếp.
- Không bỏ sót hai cú đấm liên tiếp bằng hai tay.

Mỗi cú đấm phải có Punch Event ID duy nhất để chống ghi trùng.

Ưu tiên độ chính xác hơn số điểm. Khi hệ thống không đủ chắc chắn, phải bỏ qua sự kiện thay vì cộng điểm sai.

### 5. Tối ưu độ chính xác

Không chỉ dựa vào một giá trị confidence.

Hãy kết hợp:

- Độ tin cậy của tracking.
- Tốc độ chuyển động.
- Hướng chuyển động.
- Quỹ đạo tay.
- Vị trí tương đối với vùng mặt.
- Tính liên tục giữa các frame.
- Trạng thái trước và sau cú đấm.

Sử dụng smoothing hoặc temporal filtering phù hợp để giảm nhiễu nhưng không làm mất các cú đấm nhanh.

Không để bộ lọc khiến hệ thống phản hồi quá chậm.

---

## VI. GIAI ĐOẠN 4 – TỐI ƯU TỐC ĐỘ VÀ HIỆU NĂNG

Mục tiêu là nhận diện nhanh, hình ảnh mượt và không làm gián đoạn gameplay.

### 1. Mục tiêu hiệu năng

Các chỉ tiêu dưới đây là mục tiêu nghiệm thu cần đo thực tế, không được tự nhận là đã đạt nếu chưa có kết quả kiểm thử.

- Camera duy trì tối thiểu 30 FPS trên thiết bị được công bố hỗ trợ.
- Ưu tiên 60 FPS trên thiết bị đủ năng lực.
- Độ trễ nhận diện cú đấm P95 mục tiêu không quá 100 ms trên thiết bị chuẩn.
- Không xuất hiện tình trạng xử lý AI làm đứng giao diện.
- Không tích lũy hàng đợi frame cũ.
- Không giật, lag khi người chơi đấm liên tục.
- Không tăng RAM liên tục trong quá trình thi dài.
- Không để hoạt ảnh nhân vật, hiệu ứng điểm và âm thanh bị chậm theo camera.

Đo riêng:

1. Camera capture latency.
2. AI inference latency.
3. Tracking latency.
4. Hit validation latency.
5. Score update latency.
6. End-to-end latency.

### 2. Tối ưu kỹ thuật

Kiểm tra khả năng sử dụng:

- Web Workers.
- OffscreenCanvas nếu được hỗ trợ.
- WebAssembly.
- WebGL hoặc WebGPU khi khả dụng.
- GPU acceleration.
- CPU fallback.
- Adaptive resolution.
- Frame skipping có kiểm soát.
- Model inference scheduling.
- Memory management.

Không xử lý AI nặng trực tiếp trên luồng giao diện chính nếu có thể tách riêng.

Không tạo quá nhiều tác vụ AI cùng lúc.

Không xử lý một frame đã quá cũ nếu đã có frame mới hơn.

Không khởi tạo lại model trong mỗi lần nhận diện.

Model phải được khởi tạo một lần, tái sử dụng trong suốt phiên thi và giải phóng tài nguyên đúng lúc.

Khi GPU không hỗ trợ hoặc gặp lỗi, hệ thống phải có phương án CPU fallback. Nếu hiệu năng không đủ để thi, phải thông báo rõ ràng thay vì tiếp tục tính điểm không đảm bảo.

---

## VII. GIAI ĐOẠN 5 – TƯƠNG THÍCH ĐA HỆ ĐIỀU HÀNH

Phải kiểm tra thực tế các nhóm thiết bị sau:

### Windows
- Windows 10.
- Windows 11.
- Chrome.
- Microsoft Edge.
- Webcam tích hợp.
- Webcam USB.

### macOS
- Safari.
- Chrome.
- Camera tích hợp.
- Camera ngoài.

### Android
- Chrome.
- Nhiều kích thước màn hình.
- Nhiều cấu hình camera.
- Thiết bị cấu hình thấp và cao.

### iPhone
- Safari.
- Camera trước và sau.
- Cơ chế xin quyền camera.
- Hạn chế của trình duyệt trên iOS.
- Khả năng duy trì camera khi ứng dụng chuyển trạng thái.

### iPad
- Safari.
- Camera trước và sau.
- Màn hình ngang và dọc.
- Khả năng xử lý liên tục.

### Firefox
- Kiểm tra khả năng truy cập camera, WebAssembly và hiệu năng nếu dự án công bố hỗ trợ.

Yêu cầu kỹ thuật:

- Ưu tiên Feature Detection thay vì chỉ kiểm tra User Agent.
- Xử lý quyền camera trên từng nền tảng.
- Kiểm tra HTTPS và secure context.
- Xử lý khi camera đang được ứng dụng khác sử dụng.
- Xử lý khi người dùng từ chối quyền camera.
- Xử lý khi thiết bị không có camera.
- Xử lý khi người dùng đổi camera.
- Xử lý khi trình duyệt chuyển sang background.
- Xử lý khi màn hình khóa hoặc thiết bị chuyển trạng thái.
- Không để nhiều luồng camera hoạt động trùng nhau.

Không được tuyên bố hỗ trợ toàn bộ hệ điều hành nếu chưa kiểm thử trên thiết bị thực tế.

---

## VIII. GIAI ĐOẠN 6 – ĐẢM BẢO OFFLINE VÀ ONLINE

### 1. Chế độ Offline

Game phải hoạt động độc lập khi không có Internet.

Các thành phần bắt buộc phải có khả năng lưu cục bộ:

- Model AI.
- File WASM.
- JavaScript cần thiết.
- Hình ảnh.
- Âm thanh.
- Animation.
- Tài nguyên game.
- Cấu hình trò chơi.

Kiểm tra Service Worker và PWA Cache.

Không phụ thuộc CDN hoặc API bên ngoài trong lúc thi offline.

Người chơi chỉ cần nhập tên võ sĩ và bắt đầu thi. Không bắt buộc tài khoản, email, số điện thoại, QR hoặc mã thành viên.

Hệ thống tự tạo:

- Fighter ID.
- Event ID.
- Attempt ID.
- Punch Event ID.

Kết quả tự động lưu bằng IndexedDB hoặc cơ chế lưu trữ cục bộ đáng tin cậy.

Phải kiểm tra trường hợp:

- Đóng tab.
- Tải lại trang.
- Tắt trình duyệt.
- Mất điện.
- Thiết bị khởi động lại.
- Bộ nhớ gần đầy.
- Dữ liệu bị lỗi.

Không thông báo hoàn thành lượt thi khi kết quả chưa được lưu thành công.

Lưu ý: Các thiết bị offline độc lập không thể tự động chia sẻ kết quả nếu không có kết nối giữa chúng. Hãy bảo đảm có cơ chế xuất/nhập và hợp nhất dữ liệu, hoặc phương án LAN nếu kiến trúc hiện tại hỗ trợ.

### 2. Chế độ Online

Camera và AI tiếp tục xử lý trực tiếp trên thiết bị người chơi.

Không gửi video camera liên tục lên máy chủ nếu không thực sự cần thiết.

Chỉ đồng bộ:

- Tên hoặc Fighter ID.
- Event ID.
- Attempt ID.
- Điểm số.
- Thời gian thi.
- Số cú đấm hợp lệ.
- Combo.
- Accuracy.
- Danh hiệu.
- Trạng thái lượt thi.

Xây dựng:

- Queue lưu kết quả khi mất mạng.
- Retry có kiểm soát.
- Idempotency Key.
- Chống gửi trùng.
- Chống ghi đè kết quả.
- Đồng bộ khi kết nối trở lại.
- Kiểm tra tính toàn vẹn dữ liệu.
- Log lỗi đồng bộ.

Khi hàng trăm hoặc hàng nghìn người cùng thi, không được để việc cập nhật bảng xếp hạng làm ảnh hưởng đến tốc độ nhận diện camera.

---

## IX. GIAI ĐOẠN 7 – KIỂM THỬ ĐỘ CHÍNH XÁC

Không được chỉ kiểm thử bằng cách mở camera và đấm thử vài lần.

Phải xây dựng bộ kiểm thử có nhãn kết quả rõ ràng.

### 1. Bộ tình huống nhận diện

- Đấm trúng mặt.
- Đấm hụt.
- Đấm vào tóc.
- Đấm vào trang phục.
- Đấm ngoài vùng mục tiêu.
- Đưa tay lên thủ.
- Vung tay không trúng.
- Đấm nhanh.
- Đấm chậm.
- Đấm liên tục.
- Hai tay đấm liên tiếp.
- Hai tay đấm đồng thời.
- Đeo găng boxing.
- Tay bị che khuất.
- Người chơi di chuyển khỏi vị trí.

### 2. Bộ tình huống camera

- Camera rõ.
- Camera mờ.
- Camera thiếu sáng.
- Camera ngược sáng.
- Camera rung.
- Camera có FPS thấp.
- Camera bị ngắt giữa trận.
- Camera thay đổi độ phân giải.
- Người chơi đứng quá gần.
- Người chơi đứng quá xa.
- Người chơi đứng lệch góc.

### 3. Chỉ số đánh giá

Phải đo:

- True Positive: Cú đấm hợp lệ được nhận diện đúng.
- False Positive: Không có cú đấm hợp lệ nhưng hệ thống vẫn cộng điểm.
- False Negative: Có cú đấm hợp lệ nhưng hệ thống bỏ sót.
- Precision.
- Recall.
- F1 Score.
- FPS thực tế.
- P50/P95 inference latency.
- End-to-end latency.
- Tỷ lệ mất tracking.

Mục tiêu nghiệm thu đề xuất:

- Không có False Positive trong bộ kiểm thử âm tính đã thống nhất.
- Recall tối thiểu 99% trong bộ kiểm thử cú đấm hợp lệ ở điều kiện camera đạt chuẩn.
- Không tính điểm khi camera hoặc tracking không đủ điều kiện.
- Độ trễ P95 mục tiêu không quá 100 ms trên thiết bị chuẩn.
- Không ghi trùng một Punch Event.
- Không mất kết quả sau khi hoàn thành lượt thi.

Phải báo cáo số lượng mẫu thử, điều kiện thử, thiết bị thử và kết quả thực tế. Không được tự tạo số liệu hoặc khẳng định đạt 100% nếu chưa có bằng chứng.

**Không được cam kết sai sót tuyệt đối bằng lời nói. Phải chứng minh bằng dữ liệu kiểm thử.**

---

## X. GIAI ĐOẠN 8 – TẠO CHẾ ĐỘ CAMERA DIAGNOSTICS

Bổ sung một màn hình kiểm tra kỹ thuật dành cho quản trị viên hoặc kỹ thuật viên.

Hiển thị:

- Camera đang sử dụng.
- Trạng thái cấp quyền.
- Độ phân giải.
- FPS thực tế.
- Độ sáng.
- Độ nét.
- Trạng thái tracking người chơi.
- Trạng thái tay trái.
- Trạng thái tay phải.
- Model AI đã tải hay chưa.
- CPU/GPU backend đang sử dụng nếu có thể xác định.
- Inference latency.
- Tracking confidence.
- Trạng thái Online/Offline.
- Các lỗi camera và AI.

Có thể hiển thị vùng tracking và vùng nhận diện cú đấm trong chế độ DEBUG.

Chế độ DEBUG phải có thể tắt khi tổ chức thi chính thức.

Không để các thông tin kỹ thuật xuất hiện làm ảnh hưởng giao diện người chơi.

---

## XI. GIAI ĐOẠN 9 – KIỂM THỬ VẬN HÀNH THỰC TẾ

Phải kiểm thử liên tục trong các tình huống:

1. Một người thi trong 30 giây.
2. Một người thi trong 60 giây.
3. Một người thi trong 90 giây.
4. Nhiều người thi liên tiếp trên cùng thiết bị.
5. Thi liên tục trong 30 phút.
6. Thi liên tục trong 60 phút.
7. Thi offline hoàn toàn.
8. Thi online khi mạng ổn định.
9. Thi online khi mạng chập chờn.
10. Nhiều thiết bị cùng tham gia một giải đấu.

Kiểm tra việc tăng nhiệt độ, giảm FPS, tăng RAM và suy giảm tốc độ nhận diện theo thời gian.

Không được chỉ kiểm tra trạng thái ngay sau khi mở game.

---

## XII. GIAI ĐOẠN 10 – NGUYÊN TẮC THỰC HIỆN

Bắt buộc tuân thủ:

1. Đọc mã nguồn trước khi thay đổi.
2. Xác định nguyên nhân gốc của từng lỗi.
3. Lập kế hoạch sửa theo mức độ ưu tiên.
4. Không xóa tính năng đang hoạt động nếu không có lý do kỹ thuật.
5. Không thay đổi thiết kế giao diện ngoài phạm vi cần thiết.
6. Không thay đổi luật tính điểm nếu chưa xác định rõ tác động.
7. Không tạo dữ liệu giả để báo cáo đã kiểm thử.
8. Không bỏ qua lỗi chỉ vì ứng dụng vẫn chạy.
9. Không chỉ sửa giao diện mà bỏ qua lỗi xử lý AI.
10. Không cài thêm thư viện nặng nếu chưa đánh giá ảnh hưởng.
11. Không để camera và AI làm nghẽn giao diện.
12. Không để kết quả thi bị mất hoặc ghi trùng.
13. Phải chạy lại các bài kiểm thử sau khi sửa.
14. Phải lưu lại trạng thái và phương án khôi phục trước các thay đổi lớn.

Nếu cần thay đổi kiến trúc, hãy giải thích lý do, ảnh hưởng và phương án triển khai trước khi thực hiện.

Nếu phát hiện thiếu dữ liệu huấn luyện hoặc model không đáp ứng được việc nhận diện găng boxing, hãy nêu rõ giới hạn, đề xuất bộ dữ liệu và phương án cải thiện. Không được che giấu giới hạn bằng cách giảm ngưỡng nhận diện để làm cho game có vẻ nhạy hơn.

---

## XIII. KẾT QUẢ BẮT BUỘC PHẢI BÀN GIAO

Sau khi hoàn thành, hãy báo cáo theo cấu trúc:

### A. Kiểm tra ban đầu
- Kiến trúc camera hiện tại.
- Model AI đang sử dụng.
- Các lỗi đã phát hiện.
- Nguyên nhân gốc.
- Mức độ nghiêm trọng.

### B. Các hạng mục đã sửa
- Camera.
- AI tracking.
- Nhận diện cú đấm.
- Nhận diện hai tay.
- Xử lý camera mờ.
- Tối ưu hiệu năng.
- Tương thích hệ điều hành.
- Offline.
- Online.
- Lưu trữ và đồng bộ dữ liệu.

### C. Các file đã thay đổi
Ghi rõ:
- Tên file.
- Chức năng.
- Nội dung thay đổi.
- Lý do thay đổi.

### D. Kết quả kiểm thử
Lập bảng gồm:

| Hạng mục | Thiết bị/môi trường | Kết quả | Trạng thái |
|---|---|---|---|
| Camera | ... | ... | Đạt/Không đạt/Chưa thử |
| AI tracking | ... | ... | ... |
| Boxing gloves | ... | ... | ... |
| Punch detection | ... | ... | ... |
| Offline | ... | ... | ... |
| Online | ... | ... | ... |
| Performance | ... | ... | ... |
| Cross-platform | ... | ... | ... |

Phải phân biệt rõ:
- Đã kiểm thử thành công.
- Đã kiểm thử nhưng chưa đạt.
- Chưa thể kiểm thử do thiếu thiết bị.
- Cần dữ liệu thực tế bổ sung.

### E. Các vấn đề còn tồn tại
Liệt kê những vấn đề chưa thể khắc phục, nguyên nhân và phương án giải quyết.

### F. Hướng dẫn sử dụng và vận hành
- Cách kiểm tra camera.
- Cách cấp quyền camera.
- Cách xử lý khi camera bị mờ.
- Cách xử lý khi FPS thấp.
- Cách chạy offline.
- Cách kiểm tra trạng thái AI.
- Cách khôi phục khi xảy ra lỗi.

---

## XIV. YÊU CẦU CUỐI CÙNG

Hãy bắt đầu bằng việc kiểm tra toàn bộ mã nguồn dự án hiện tại.

Sau đó thực hiện theo thứ tự:

1. Phân tích kiến trúc hiện tại.
2. Xác định lỗi nghiêm trọng.
3. Lập danh sách ưu tiên.
4. Trực tiếp sửa lỗi.
5. Tối ưu camera và AI.
6. Kiểm tra tương thích đa thiết bị.
7. Kiểm tra Offline và Online.
8. Chạy kiểm thử.
9. Sửa tiếp các lỗi được phát hiện.
10. Báo cáo kết quả cuối cùng.

**MỤC TIÊU CAO NHẤT:**

PUNCH CALM phải trở thành một game boxing tương tác có khả năng nhận diện cú đấm nhanh, chính xác, ổn định và hoạt động trên nhiều thiết bị.

Người chơi có thể đeo găng boxing thông thường, đứng trước camera và thực hiện các cú đấm tự nhiên mà không phải học cách di chuyển theo một quy tắc máy móc.

Hệ thống phải ưu tiên nhận diện chính xác, không cộng điểm sai, hạn chế tối đa bỏ sót cú đấm hợp lệ và tự động cảnh báo khi điều kiện camera không đảm bảo.

Không được đánh đổi độ chính xác để lấy tốc độ, cũng không được đánh đổi trải nghiệm mượt mà bằng việc xử lý AI quá nặng.

**Hãy triển khai thực tế trên mã nguồn hiện tại, không dừng lại ở việc đưa ra bản kế hoạch hoặc lời khuyên kỹ thuật.**