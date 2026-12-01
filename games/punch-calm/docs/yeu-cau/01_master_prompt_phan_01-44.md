# MASTER DEVELOPMENT PROMPT
# PUNCH CALM – PROFESSIONAL EVENT & CHAMPIONSHIP EDITION

## PHẦN 01. VAI TRÒ VÀ NHIỆM VỤ

Hãy đóng vai trò một đội ngũ phát triển sản phẩm game chuyên nghiệp, bao gồm:

- Senior Software Architect.
- Senior Game Developer.
- Computer Vision Engineer.
- AI Motion Tracking Engineer.
- UI/UX Designer.
- Game Artist.
- Web Performance Engineer.
- Backend Engineer.
- Database Engineer.
- Security Engineer.
- QA/QC Engineer.
- Chuyên gia vận hành hệ thống sự kiện.

Nhiệm vụ của bạn là đọc toàn bộ mã nguồn PUNCH CALM hiện tại, phân tích kiến trúc, rà soát lỗi, cải tiến thuật toán, thiết kế lại giao diện và hoàn thiện sản phẩm thành một hệ thống game tương tác camera chuyên nghiệp có khả năng thương mại hóa.

Ứng dụng được sử dụng tại các chương trình Team Building, Family Day, Gala Dinner, hội nghị, triển lãm, trung tâm thương mại và các giải đấu tương tác quy mô từ 10–500 người hoặc lớn hơn.

Không chỉ đưa ra hướng dẫn hoặc mã minh họa. Phải thực hiện thay đổi trực tiếp vào mã nguồn, chạy kiểm thử và bàn giao sản phẩm có thể triển khai.

Không tự ý xóa các tính năng đang hoạt động tốt.

Không phát triển các chức năng chỉ có giao diện nhưng không hoạt động thực tế.

---

# PHẦN 02. NGHIÊN CỨU THỊ TRƯỜNG VÀ PHÒNG NGỪA LỖI

Tham khảo các sản phẩm tương tự:

- Nex Playground – Whac-a-Mole.
- Active Arcade.
- Kinect Sports Boxing.
- Starri.
- Các game tương tác sử dụng webcam và MediaPipe.
- Các hệ thống motion-controlled arcade game.

Nguồn tham khảo:

https://apps.apple.com/us/app/active-arcade/id1553158383?see-all=reviews

https://www.slashgear.com/1508454/nex-playground-review-living-room-android-console-gaming-vr-play/

https://support.nexplayground.com/en/articles/13146601-my-movements-are-lagging-or-delayed-in-the-games

https://support.nexplayground.com/en/articles/13146668-my-movements-are-not-being-detected-properly

https://support.nexplayground.com/en/articles/13139469-how-does-the-nex-playground-track-my-movements

Các nhóm vấn đề đã được ghi nhận ở một số sản phẩm trên thị trường:

1. Camera không theo kịp chuyển động tay nhanh.
2. Đấm trúng nhưng không được tính điểm.
3. Đánh trượt nhưng vẫn được cộng điểm.
4. Độ nhạy camera thiếu nhất quán.
5. Mất dấu tay khi chuyển động nhanh.
6. Nhận nhầm người đứng phía sau.
7. Nhận diện kém khi ánh sáng không phù hợp.
8. Phông nền và trang phục ảnh hưởng tracking.
9. Đứng hình khi chơi.
10. Crash sau khi chơi nhiều lượt.
11. Giật lag khi trình chiếu không dây.
12. Độ trễ do TV xử lý hình ảnh.
13. Hiệu năng giảm trong quá trình cập nhật phần mềm.
14. Thời gian thiết lập và khởi động kéo dài.
15. Camera không nhận diện hoặc game không phản hồi.

Hãy sử dụng các vấn đề trên làm nhóm kiểm thử hồi quy bắt buộc.

Không được khẳng định đây là các lỗi phổ biến nhất theo tỷ lệ thống kê nếu không có dữ liệu đủ tin cậy.

Mục tiêu là tránh lặp lại những nhược điểm đã được ghi nhận ở các sản phẩm tương tự, đồng thời giữ ưu điểm về tính trực quan, sự hấp dẫn và khả năng chơi không cần thiết bị điều khiển.

---

# PHẦN 03. KIỂM TRA MÃ NGUỒN HIỆN TẠI

Trước khi phát triển, hãy tạo bản sao lưu hoặc nhánh mã nguồn riêng.

Rà soát toàn bộ repository, cấu trúc thư mục, package.json, dependencies, build scripts, deployment configuration và các chức năng hiện có.

Đặc biệt kiểm tra:

- src/input/cameraInput.ts.
- src/input/camera.ts.
- src/input/handTracker.ts.
- src/input/punchDetector.ts.
- src/game/Game.ts.
- src/game/BoxManager.ts.
- src/game/Enemy.ts.
- src/game/collision.ts.
- src/render/renderer.ts.
- src/config.ts.
- src/main.ts.
- src/telemetry/errorLog.ts.
- src/ui/result.ts.
- src/ui/settings.ts.
- src/ui/hud.ts.
- scripts/prepare-assets.mjs.
- worker.js.

Các vấn đề đã phát hiện hoặc cần xác minh lại từ phiên bản ZIP trước:

- Camera được mở trước rồi mới khởi tạo AI.
- Model AI có thể tải từ CDN bên ngoài.
- Có HEAD request kiểm tra model nội bộ.
- Quá trình tải model thiếu timeout rõ ràng.
- Build có thể tiếp tục khi tải model thất bại.
- detectForVideo chạy đồng bộ trên luồng xử lý chính.
- Có location.reload() khi xử lý lỗi tải module.
- Cơ chế revive camera có thể không mở lại stream nếu track vẫn báo live dù hình ảnh đứng.
- Cooldown cú đấm đang ở mức 320 ms.
- Cửa sổ phân tích chuyển động đang ở mức 120 ms.
- Lịch sử chuyển động bị xóa ngay khi mất dấu tay.
- Thuật toán đang phụ thuộc vào Hand Landmarker.
- Đồng hồ giới hạn delta time ở 100 ms, có nguy cơ kéo dài thời lượng thực tế khi FPS giảm.
- Thời lượng đang được cấu hình cố định 60 giây.
- Kiến trúc mục tiêu hiện tại cần mở rộng để hỗ trợ nhiều chú hề đồng thời.
- Hệ thống offline chưa đầy đủ.
- Hệ thống thi đấu nhiều người chưa hoàn chỉnh.

Tên file và nội dung có thể đã thay đổi trong phiên bản mới. Phải kiểm tra lại mã nguồn thực tế, không sửa máy móc theo số dòng cũ.

Phân loại rõ:

- Lỗi đã tái hiện.
- Lỗi phát hiện từ mã nguồn.
- Rủi ro tiềm ẩn.
- Chức năng chưa được triển khai.
- Chức năng đã hoàn thành nhưng chưa nghiệm thu.

---

# PHẦN 04. KIẾN TRÚC OFFLINE-FIRST

Đây là yêu cầu P0.

Toàn bộ quá trình chơi phải hoạt động trực tiếp trên thiết bị.

Internet không được là điều kiện bắt buộc để camera, AI, va chạm, tính điểm và đồ họa hoạt động sau khi đã chuẩn bị đủ tài nguyên.

## 4.1. Các chức năng hoạt động offline

- Nhận diện camera.
- Nhận diện hai tay.
- Nhận diện chuyển động khi đeo găng.
- Xác định cú đấm.
- Xử lý va chạm.
- Hiển thị năm chú hề.
- Hiển thị năm hộp.
- Âm thanh.
- Nhạc nền.
- Đồng hồ.
- Tính điểm.
- Combo.
- Chuyển cấp độ.
- Lưu kết quả.
- Bảng xếp hạng nội bộ.
- Quản lý danh sách người chơi.
- Thi đấu.
- Vinh danh.
- Xuất báo cáo nội bộ.
- Trình chiếu qua kết nối có dây.

Không gửi hình ảnh camera lên máy chủ để xử lý.

## 4.2. Đóng gói tài nguyên

Sử dụng PWA, Service Worker, Cache Storage và IndexedDB phù hợp.

Lưu nội bộ đầy đủ:

- JavaScript.
- CSS.
- Font chữ.
- AI model.
- WASM.
- Worker.
- Hình ảnh.
- Sprite.
- Âm thanh.
- Nhạc nền.
- Hiệu ứng.
- Cấu hình trò chơi.
- Danh sách nội dung.

Không phụ thuộc vào CDN, Google Fonts, Google Sheets hoặc dịch vụ âm thanh trực tuyến trong quá trình chơi.

Kiểm tra tương thích giữa phiên bản thư viện, model AI và WASM.

Production build dành cho sự kiện phải báo lỗi nếu thiếu tài nguyên bắt buộc.

Không âm thầm chuyển sang CDN khi tài nguyên nội bộ bị thiếu.

## 4.3. Offline Ready

Bổ sung chức năng CHUẨN BỊ OFFLINE.

Hiển thị tiến trình tải thực tế, dung lượng, trạng thái model, hình ảnh, âm thanh và bộ nhớ đệm.

Chỉ báo OFFLINE READY sau khi:

- Tài nguyên đầy đủ.
- Phiên bản tương thích.
- Model AI khởi tạo thử thành công.
- Có thể mở game mà không cần mạng.
- Bộ nhớ lưu kết quả hoạt động.

Nếu trình duyệt xóa cache, phải phát hiện và cảnh báo trước khi bắt đầu sự kiện.

## 4.4. Hai hình thức triển khai

Phát triển trên cùng một bộ mã nguồn:

A. Web/PWA:

- Truy cập bằng link.
- Hỗ trợ điện thoại, laptop và máy tính bảng.
- Có thể chơi offline sau khi tải đủ tài nguyên.

B. Event Offline:

- Bản dành riêng cho laptop Windows.
- Đóng gói sẵn đầy đủ tài nguyên.
- Không cần Internet để khởi động và tổ chức sự kiện.
- Có thể chạy bằng localhost hoặc desktop wrapper phù hợp.

Không giả định điện thoại truy cập HTTP qua địa chỉ IP LAN sẽ được phép sử dụng camera. Phải xử lý secure context và HTTPS đúng yêu cầu trình duyệt.

---

# PHẦN 05. KHẮC PHỤC LOADING LÂU VÀ TỰ THOÁT

Hiện tượng mở game phải chờ lâu hoặc vào được vài giây rồi bị đẩy ra ngoài là lỗi cần ưu tiên cao nhất.

## 5.1. Quy trình khởi động

Mở ứng dụng → Hiện giao diện → Kiểm tra tài nguyên → Mở camera và khởi tạo AI → Hiệu chỉnh → Đếm ngược → Bắt đầu.

Tải trước tài nguyên phù hợp.

Mở camera và khởi tạo AI song song khi thiết bị hỗ trợ.

Không tải lại model giữa các lượt chơi.

Có timeout cho từng giai đoạn, retry giới hạn và nút thử lại.

Phân biệt thời gian người dùng chưa trả lời quyền camera với lỗi khởi tạo kỹ thuật.

Không để màn hình loading chạy vô thời hạn.

## 5.2. Quản lý phiên

Rà soát:

- location.reload().
- Redirect.
- Dynamic import.
- Token hết hạn nếu có hệ thống đăng nhập.
- Service Worker update.
- visibilitychange.
- pageshow/pagehide.
- Camera lifecycle.
- Worker lifecycle.
- Replay.
- Pause/resume.

Không tự động reload khi đang chơi.

Nếu có bản cập nhật, chỉ thực hiện sau khi ván đã kết thúc và dữ liệu đã lưu an toàn.

Nếu ứng dụng hiện tại không có đăng nhập người chơi thì không cần xây dựng hệ thống tài khoản phức tạp.

Người chơi tại sự kiện chỉ cần được chọn tên hoặc mã người chơi.

Trang quản trị cần có cơ chế bảo vệ phù hợp.

---

# PHẦN 06. CAMERA VÀ AI TỐC ĐỘ CAO

## 6.1. Thiết bị hỗ trợ

- Camera trước iPhone.
- Camera trước Android.
- Camera máy tính bảng.
- Camera tích hợp laptop.
- Webcam USB.
- Camera ngoài tương thích.

Mặc định ưu tiên camera trước trên điện thoại.

Cho phép chọn camera thủ công.

Không để deviceId cũ khiến ứng dụng chọn nhầm camera.

Không yêu cầu quyền microphone nếu không sử dụng.

## 6.2. Cấu hình đề xuất

- Camera mặc định: 640 × 480.
- Camera FPS mục tiêu: 30.
- Hỗ trợ 60 FPS nếu thiết bị thực sự đáp ứng.
- Render mục tiêu: 60 FPS trên thiết bị phù hợp.
- Nhận diện hai tay độc lập.

Có thể tự giảm độ phân giải camera trên máy yếu, nhưng phải xác minh không làm giảm khả năng nhận diện dưới tiêu chuẩn.

Không sử dụng camera 2K hoặc 4K mặc định.

## 6.3. Kiến trúc xử lý

Tách các thành phần:

- Camera Capture.
- Frame Scheduler.
- AI Inference.
- Motion Tracking.
- Punch Detection.
- Collision Engine.
- Game Engine.
- Render Engine.
- Audio Engine.
- Data Sync.

Ưu tiên đưa AI sang Web Worker khi tương thích.

Benchmark cả GPU và CPU, không giả định GPU luôn nhanh hơn.

Nếu trình duyệt không hỗ trợ phương án Worker tương ứng, sử dụng fallback đã kiểm thử.

Chỉ xử lý frame camera mới nhất.

Không tích lũy frame cũ trong hàng đợi.

Sử dụng timestamp của frame thực tế.

Loại bỏ kết quả inference quá cũ hoặc trả về không đúng thứ tự.

Không để phản hồi từ ván cũ tác động sang ván mới.

Quản lý đúng vòng đời MediaStream, Worker, VideoFrame, ImageBitmap, timer và event listener.

---

# PHẦN 07. NHẬN DIỆN GĂNG TAY ĐẤM BỐC THÔNG THƯỜNG

Đây là nội dung cần hiểu chính xác.

Găng tay đấm bốc trong PUNCH CALM chỉ là đạo cụ tạo cảm giác nhập vai.

Găng tay:

- Không có cảm biến.
- Không có chip.
- Không có Bluetooth.
- Không có thiết bị điện tử.
- Không cần kết nối ứng dụng.
- Không cần marker.
- Không yêu cầu màu sắc đặc biệt.

Ứng dụng không cần xác định chính xác người chơi đang sử dụng loại găng tay nào.

Mục tiêu là nhận diện đúng chuyển động của hai nắm đấm, bất kể có đeo găng hay không.

## 7.1. Phương án ưu tiên

Benchmark giải pháp nhẹ nhất có hiệu quả:

- Body Pose Tracking.
- Motion Tracking.
- Theo dõi cổ tay.
- Theo dõi khuỷu tay và vai.
- Ước lượng vị trí đầu nắm đấm.
- Collision Detection.

Hand Tracking chỉ là phương pháp hỗ trợ nếu phù hợp.

Chỉ bổ sung Object Tracking, Optical Flow hoặc mô hình nhận diện găng chuyên biệt nếu phương án cơ bản không đạt KPI.

Không chạy nhiều model AI đồng thời chỉ để tăng độ phức tạp.

Không bắt buộc nhận diện các khớp ngón tay khi người chơi đeo găng kín.

Ưu tiên cơ chế tự động thống nhất cho tay không và tay đeo găng.

Có tùy chọn hiệu chỉnh thủ công dành cho kỹ thuật viên nếu cần.

## 7.2. Các trường hợp bắt buộc kiểm thử

- Hai tay không đeo găng.
- Hai tay đeo găng thông thường.
- Hai găng cùng màu.
- Hai găng khác màu.
- Găng màu đỏ.
- Găng màu xanh.
- Găng màu đen.
- Găng màu trắng.
- Găng người lớn.
- Găng trẻ em.
- Găng kích thước lớn.
- Một tay có găng, một tay không.
- Người mặc áo dài tay.
- Người có chiều cao khác nhau.

Không được đưa ra kết luận hỗ trợ găng đấm bốc nếu chỉ kiểm tra bằng tay không.

---

# PHẦN 08. THUẬT TOÁN NHẬN DIỆN CÚ ĐẤM

Nhận diện dựa trên tổ hợp các đặc điểm phù hợp:

- Vị trí cổ tay.
- Tâm nắm đấm.
- Hướng chuyển động.
- Vận tốc.
- Quỹ đạo.
- Độ mở rộng cánh tay.
- Sự thay đổi kích thước vùng nắm đấm.
- Trạng thái đấm ra và thu tay về.

Không được yêu cầu người chơi đấm mạnh.

Chỉ cần phản xạ nhanh và tác động đúng mục tiêu ảo.

## 8.1. Theo dõi hai tay độc lập

Mỗi tay có:

- Tracking ID.
- Vị trí hiện tại.
- Vị trí trước đó.
- Timestamp.
- Vận tốc.
- Confidence.
- Trạng thái chuyển động.
- Punch ID.

Hỗ trợ:

- Đấm thẳng.
- Đấm chéo.
- Đấm luân phiên.
- Đấm liên tục.
- Đấm đồng thời bằng hai tay.
- Hai tay giao nhau.

Hạn chế đổi nhầm ID trái/phải khi hai tay giao nhau.

Giữ lịch sử chuyển động ngắn hạn khi mất dấu một vài frame.

Không sử dụng kết quả dự đoán thiếu tin cậy để cộng điểm.

## 8.2. Tối ưu độ nhạy

Rà soát windowMs, cooldownMs, speed threshold và tracking history.

Benchmark mức cooldown khoảng 150–180 ms so với cấu hình 320 ms hiện tại.

Không áp dụng một ngưỡng cứng cho mọi người chơi và mọi thiết bị nếu thử nghiệm không phù hợp.

Ưu tiên cơ chế xác nhận chu kỳ đấm ra – thu tay về để tránh ghi nhận trùng.

Không nhận diện sai khi người chơi:

- Giơ tay.
- Giữ tay đứng yên.
- Thu tay về.
- Vẫy tay không hợp lệ.
- Chỉnh lại găng.
- Đi ngang qua camera.

## 8.3. Chống bỏ sót cú đấm

Sử dụng swept collision detection hoặc phương pháp tương đương để kiểm tra quỹ đạo giữa các frame.

Chỉ kiểm tra đoạn quỹ đạo đáng tin cậy.

Không nối quỹ đạo qua khoảng mất dấu quá dài rồi tự cộng điểm.

Sử dụng timestamp để đối chiếu thời điểm cú đấm với thời điểm mục tiêu hoạt động.

Không để độ trễ AI khiến một cú đấm cũ được tính vào mục tiêu mới.

---

# PHẦN 09. HIỆU CHỈNH NGƯỜI CHƠI

Thiết kế màn hình Calibration trước khi chơi.

Hệ thống kiểm tra:

- Camera có frame mới.
- Người chơi chính.
- Vị trí cơ thể.
- Tay trái.
- Tay phải.
- Khoảng cách.
- Ánh sáng.
- Vùng tương tác.
- Khả năng nhận diện cú đấm thử.

Cho phép người chơi thực hiện vài chuyển động thử trước khi bắt đầu.

Khoảng cách tham khảo 1–1,5 m nhưng phải điều chỉnh theo camera, chiều cao và điều kiện thực tế.

Không sử dụng một khoảng cách cố định cho tất cả thiết bị.

Khóa người chơi chính để tránh nhận nhầm:

- Khán giả.
- MC.
- Nhân viên kỹ thuật.
- Người đi ngang qua.
- Người đứng phía sau.

Chỉ bắt đầu đếm ngược khi camera và AI hoạt động ổn định.

Hỗ trợ trẻ em và người lớn với vùng chơi phù hợp tầm với.

Giữ vùng vận động an toàn, không yêu cầu người chơi đấm trực tiếp vào TV, LED hoặc camera.

---

# PHẦN 10. THIẾT KẾ GIAO DIỆN CAO CẤP

Concept:

PUNCH CALM – 3D CARNIVAL ARCADE.

Thông điệp:

GIẢI TỎA ÁP LỰC – THÁCH THỨC PHẢN XẠ – CHINH PHỤC VINH QUANG.

Phong cách:

- Game arcade thương mại.
- Đồ họa 3D vui nhộn.
- Màu sắc nổi bật.
- Chiều sâu thị giác.
- Ánh sáng sân khấu.
- Font chữ lớn.
- Bố cục chuyên nghiệp.
- Không giống bản demo lập trình.

Màu chủ đạo:

- Tím đêm: #150C32.
- Tím neon: #6925BA.
- Vàng ánh kim: #FFCC29.
- Xanh điện: #20B9F0.
- Đỏ neon: #FF4262.

Không sử dụng emoji làm nhân vật hoặc đồ họa chính.

Thiết kế đồng bộ:

1. Màn hình chào.
2. Menu chọn chế độ.
3. Cài đặt thời lượng.
4. Cài đặt độ khó.
5. Chuẩn bị offline.
6. Kiểm tra camera.
7. Hiệu chỉnh.
8. Đếm ngược.
9. Gameplay.
10. Chuyển Level.
11. Tạm dừng.
12. Khôi phục camera.
13. Kết quả.
14. Bảng xếp hạng.
15. Thi đấu.
16. Quản lý người chơi.
17. Trang quản trị.
18. Vinh danh.
19. Chẩn đoán kỹ thuật.

---

# PHẦN 11. BỘ NĂM CHÚ HỀ

Sử dụng đúng bộ ảnh tham chiếu được cung cấp.

Giữ cấu trúc:

- Đầu hề tròn.
- Tóc xoăn.
- Mũ ba chóp.
- Chuông vàng.
- Họa tiết ngôi sao.
- Mũi đỏ.
- Má hồng.
- Cổ áo bèo.
- Lò xo.

Không thêm thân người, tay chân, bóng bay hoặc phụ kiện không cần thiết.

Cả năm chú hề phải có biểu cảm tích cực, vui tươi.

Không sử dụng biểu cảm khóc, buồn bã, giận dữ hoặc đáng sợ.

Phân biệt năm nhân vật bằng màu sắc và biểu cảm:

- Đỏ: Cười sảng khoái.
- Xanh dương: Nháy mắt tinh nghịch.
- Vàng: Cười rạng rỡ.
- Xanh lá: Cười nhẹ đáng yêu.
- Tím: Cười vui, mắt long lanh.

Ưu tiên giữ nguyên thiết kế ảnh đã cung cấp.

Xóa nền trắng để đưa vào game.

Sử dụng ảnh nền trong suốt, giữ độ sắc nét và không có viền trắng.

Tách lò xo nếu cần để chuyển động độc lập.

Không cắt ảnh thành avatar hình tròn làm mất mũ hoặc cổ áo.

---

# PHẦN 12. THIẾT KẾ NĂM HỘP 3D

Sử dụng mẫu thiết kế hộp đã cung cấp.

Yêu cầu:

- Thân hộp vàng ánh kim.
- Kiểu dáng 3D cao cấp.
- Bo góc mềm mại.
- Miệng hộp tối màu.
- Chi tiết ngôi sao.
- Trang trí vừa phải.
- Có bảng chữ lớn ở mặt trước.

Năm màu viền:

- Đỏ.
- Xanh dương.
- Vàng.
- Xanh lá.
- Tím.

Tất cả hộp thống nhất kích thước, tỷ lệ và chất liệu.

Không sử dụng hộp hình chữ nhật đơn điệu như bản demo.

Trên laptop và màn hình ngang, ưu tiên bố trí năm hộp trên một hàng.

Trên điện thoại dọc, tự bố trí lại để kích thước hộp và vùng tương tác đủ lớn.

Không để hộp bị cắt, tràn hoặc chồng lên nhau.

## 12.1. Nội dung chữ

Bảng chữ mặt trước:

- Nền tối.
- Chữ trắng đậm.
- Tương phản cao.
- Hỗ trợ tiếng Việt có dấu.
- Căn giữa.
- Tự xuống dòng.
- Cỡ chữ tối thiểu phù hợp màn hình lớn.

Chữ được tạo động bằng mã nguồn.

Không in chữ cố định vào hình ảnh hộp.

Không đặt chữ trên đầu chú hề.

Nội dung mặc định:

- DEADLINE.
- KPI.
- ÁP LỰC.
- HỌP HÀNH.
- TĂNG CA.

Cho phép thay đổi toàn bộ nội dung theo khách hàng.

---

# PHẦN 13. ĐỒNG BỘ CHÚ HỀ, CHỮ VÀ HITBOX

Đây là yêu cầu bắt buộc.

Khi chú hề xuất hiện, chữ phải xuất hiện đồng thời.

Khi chú hề biến mất, chữ cũng phải biến mất đồng thời.

Mỗi hộp có một state machine thống nhất:

HIDDEN → POPPING_UP → ACTIVE → HIT hoặc EXPIRED → RETRACTING → HIDDEN.

Quy tắc:

HIDDEN:

- Không hiển thị chú hề.
- Không hiển thị nội dung.
- Hiển thị dấu hỏi.
- Không có hitbox hoạt động.

POPPING_UP:

- Chú hề bắt đầu xuất hiện.
- Nội dung xuất hiện ngay trong cùng khung hình hiển thị.
- Hitbox chỉ hoạt động khi mục tiêu đã đủ điều kiện tương tác.

ACTIVE:

- Chú hề và chữ đều hiển thị.
- Có thể ghi điểm khi nhận cú đấm hợp lệ.

HIT:

- Khóa target ID ngay lập tức.
- Cộng điểm một lần.
- Phát âm thanh và hiệu ứng va chạm.
- Chú hề thu xuống.

RETRACTING:

- Chữ duy trì đồng bộ với phần nhân vật còn nhìn thấy.
- Khi nhân vật biến mất hoàn toàn, chữ cũng biến mất.
- Không tiếp tục tính điểm.

Sau đó hộp trở về dấu hỏi.

Nếu chọn hiệu ứng nhân vật biến mất tức thời, chữ cũng phải biến mất tức thời trong cùng khung hình.

Không sử dụng hai timer riêng cho chữ và chú hề.

Không để callback animation cũ xóa nhầm nội dung của mục tiêu mới.

Khi nhiều chú hề xuất hiện, mỗi hộp phải có ID và trạng thái độc lập.

---

# PHẦN 14. QUẢN TRỊ NỘI DUNG

Cho phép:

- Thêm nội dung.
- Sửa nội dung.
- Xóa nội dung.
- Tìm kiếm.
- Đổi thứ tự.
- Gán nội dung cho từng chú hề.
- Gán nội dung cho từng hộp.
- Chọn ngẫu nhiên.
- Chọn theo thứ tự.
- Xem trước.
- Lưu bộ nội dung theo khách hàng.
- Nhân bản bộ cấu hình.
- Khôi phục mặc định.

Lưu nội bộ để sử dụng offline.

Hỗ trợ nhập tiếng Việt và các ngôn ngữ phù hợp.

Kiểm tra nội dung dài, ký tự đặc biệt và dữ liệu không hợp lệ.

Không chèn nội dung tùy chỉnh dưới dạng HTML không an toàn.

---

# PHẦN 15. THỜI LƯỢNG TÙY CHỈNH

Cho phép lựa chọn:

- 30 giây.
- 60 giây.
- 90 giây.
- 120 giây.
- 180 giây.
- Thời lượng tùy chỉnh từ 10–600 giây.

Mặc định 60 giây.

Lưu cấu hình cho những lượt tiếp theo.

Không tính thời gian:

- Loading.
- Xin quyền camera.
- Khởi tạo AI.
- Hiệu chỉnh.
- Đếm ngược.
- Tạm dừng kỹ thuật hợp lệ.

Sử dụng performance.now() và đồng hồ thời gian chơi độc lập với FPS.

Không sử dụng delta time bị giới hạn để tính tổng thời lượng ván.

Khi chuyển tab, khóa màn hình hoặc hệ điều hành làm ngừng tiến trình, phải xử lý trạng thái rõ ràng, tránh việc đồng hồ tự nhảy sai.

Không để ván 60 giây kéo dài thành 80–90 giây chỉ vì thiết bị bị lag.

---

# PHẦN 16. HỆ THỐNG TỰ ĐỘNG TĂNG ĐỘ KHÓ

Bốn chế độ:

- Auto.
- Easy.
- Medium.
- Hard.

Mặc định Auto.

Tự động phân bổ theo phần trăm thời gian:

| Level | Tên | Tỷ lệ |
|---|---|---:|
| 1 | Khởi động – Warm Up | 20% |
| 2 | Tăng tốc – Speed Up | 25% |
| 3 | Thử thách – Challenge | 25% |
| 4 | Bứt phá – Super Combo | 20% |
| 5 | Cao trào – Final Rush | 10% |

Ví dụ ván 60 giây:

- Level 1: 0–12 giây.
- Level 2: 12–27 giây.
- Level 3: 27–42 giây.
- Level 4: 42–54 giây.
- Level 5: 54–60 giây.

Cấu hình thử nghiệm:

| Level | Thời gian hiện | Khoảng nghỉ | Số mục tiêu đồng thời tối đa |
|---|---:|---:|---:|
| 1 | 2.000 ms | 800 ms | 1 |
| 2 | 1.600 ms | 600 ms | 2 |
| 3 | 1.200 ms | 400 ms | 2 |
| 4 | 900 ms | 300 ms | 3 |
| 5 | 700 ms | 200 ms | 3 |

Đây là thông số đề xuất để benchmark, chưa phải cấu hình đã nghiệm thu.

Không tăng độ khó đến mức camera không theo kịp hoặc người chơi không có đủ thời gian phản ứng.

Với thời lượng quá ngắn, cần bảo đảm mỗi cấp độ có thời gian hợp lý hoặc sử dụng đường tăng độ khó liên tục tương đương.

Không sinh thêm mục tiêu sát cuối ván nếu không còn đủ thời gian tương tác theo thể lệ.

Không thay đổi độ khó bất thường khi chuyển Level.

Không reset điểm, combo hoặc tạo thêm game loop.

Trong thi đấu chính thức, phải khóa cấu hình để người chơi có cơ hội tương đương.

---

# PHẦN 17. TÍNH ĐIỂM VÀ CHỐNG GHI ĐIỂM SAI

Rà soát luật tính điểm hiện có.

Cho phép quản trị viên cấu hình điểm mỗi mục tiêu và combo.

Mỗi mục tiêu xuất hiện có target instance ID duy nhất.

Mỗi cú đấm có punch ID duy nhất.

Nguyên tắc:

- Một mục tiêu chỉ ghi điểm một lần.
- Một cú đấm không ghi nhận trùng do nhiều frame.
- Hai tay đấm cùng một mục tiêu không được cộng hai lần.
- Hai tay đấm hai mục tiêu độc lập có thể cộng điểm riêng.
- Không cộng điểm khi mục tiêu chưa hoạt động.
- Không cộng điểm khi mục tiêu đã biến mất.
- Không cộng điểm khi hết thời gian.
- Không cộng điểm khi giữ tay đứng yên.
- Không cộng điểm từ dữ liệu inference cũ.
- Không cộng điểm trong trạng thái paused hoặc recovering.

Định nghĩa rõ một cú đấm có được phép tác động nhiều mục tiêu hay không. Mặc định chỉ tính một mục tiêu hợp lệ cho mỗi cú đấm.

Điểm trên HUD, màn hình kết quả, cơ sở dữ liệu, bảng xếp hạng và báo cáo phải xuất phát từ cùng một nguồn dữ liệu.

Bổ sung kiểm tra tự động các tình huống va chạm đúng thời điểm mục tiêu xuất hiện hoặc hết hạn.

---

# PHẦN 18. HIỆU ỨNG VÀ ÂM THANH

Bổ sung:

- PERFECT HIT.
- GREAT HIT.
- COMBO x2.
- COMBO x3.
- COMBO x5.
- LEVEL UP.
- FINAL RUSH.
- NEW RECORD.

Hiệu ứng gồm:

- Chú hề bật lò xo.
- Chú hề rung nhẹ khi trúng.
- Ngôi sao.
- Tia sáng.
- Điểm số bay lên.
- Pháo giấy khi phá kỷ lục.
- Hiệu ứng chuyển Level.

Không sử dụng hiệu ứng che mục tiêu khác.

Không nhấp nháy mạnh liên tục.

Không tạo hiệu ứng gây tụt FPS kéo dài.

Âm thanh:

- Bắt đầu.
- Đếm ngược.
- Chú hề bật lên.
- Đấm trúng.
- Combo.
- Chuyển cấp.
- Final Rush.
- Kết thúc.
- Chiến thắng.

Toàn bộ âm thanh phải lưu nội bộ và preload phù hợp.

Không phát nhiều âm thanh cho cùng một cú đấm.

Có âm lượng nhạc và hiệu ứng độc lập.

Xử lý autoplay trên Safari và Chrome.

Nếu âm thanh lỗi, gameplay vẫn tiếp tục.

---

# PHẦN 19. RESPONSIVE VÀ STAGE MODE

Ứng dụng phải hoạt động trên:

- Điện thoại dọc 9:16.
- Điện thoại ngang 16:9.
- Máy tính bảng.
- Laptop 16:9.
- Laptop 16:10.
- Máy tính để bàn.
- Máy chiếu 4:3.
- TV Full HD.
- TV 4K.
- LED tỷ lệ đặc biệt.

Không kéo giãn một layout cố định cho mọi thiết bị.

Tách hệ tọa độ:

- Camera.
- Game logic.
- Hitbox.
- Render.
- Màn hình trình chiếu.

Kiểm tra lật gương, crop, resize, rotation, fullscreen, letterbox và safe area.

Không để người chơi đấm vào vị trí nhìn thấy nhưng hitbox nằm ở vị trí khác.

## 19.1. Stage Mode

Bổ sung chế độ sân khấu:

- Toàn màn hình.
- Điểm số lớn.
- Đồng hồ lớn.
- Chữ trên hộp rõ.
- Hộp và chú hề sắc nét.
- Ẩn nút kỹ thuật.
- Ẩn thông báo lỗi không quan trọng.
- Bật hoặc tắt camera preview.
- Vẫn duy trì AI khi preview bị ẩn.
- Hỗ trợ màn hình phụ.
- Hỗ trợ tỷ lệ hiển thị tùy chỉnh.

Ưu tiên kết nối HDMI có dây.

Khuyến nghị bật Game Mode trên TV nếu hỗ trợ.

Kết nối không dây là lựa chọn bổ sung, không được cam kết loại bỏ hoàn toàn độ trễ của AirPlay, Chromecast hoặc Miracast.

Khi rút HDMI, thay đổi màn hình, xoay điện thoại hoặc thoát fullscreen, không làm mất dữ liệu ván.

Nếu thay đổi màn hình ảnh hưởng đến vùng tương tác, phải tạm dừng để hiệu chỉnh lại trước khi tiếp tục.

Nếu sử dụng cửa sổ điều khiển và cửa sổ trình chiếu riêng, cần bảo đảm việc trình chiếu không làm trình duyệt vô hiệu hóa hoặc giảm nhịp game loop ngoài dự kiến.

---

# PHẦN 20. TỐI ƯU ĐỒ HỌA VÀ HIỆU NĂNG

Ưu tiên Canvas 2D kết hợp sprite 3D dựng sẵn.

Không sử dụng mô hình 3D thời gian thực nếu không cần thiết.

Tối ưu:

- WebP hoặc định dạng ảnh phù hợp có alpha.
- Tải và decode ảnh trước ván.
- Cache background.
- Cache thành phần tĩnh.
- Tái sử dụng buffer.
- Tái sử dụng object.
- Giảm cấp phát bộ nhớ.
- Giới hạn particle.
- Giới hạn blur và shadow động.
- Giới hạn DPR.
- Giới hạn độ phân giải render.
- Quản lý bộ nhớ ảnh sau decode.

Không mặc định render 4K nhân DPR 2.

Bốn chế độ chất lượng:

- Auto.
- Low.
- Medium.
- High.

Mặc định Auto.

Low: Ưu tiên 720p và 30 FPS.

Medium: Ưu tiên 1080p và 30–60 FPS.

High: Ưu tiên 1080p hoặc cao hơn nếu đủ hiệu năng.

Khi thiết bị quá tải:

1. Giảm hiệu ứng trang trí.
2. Giảm particle.
3. Giảm ánh sáng động.
4. Giảm DPR.
5. Giảm độ phân giải render.
6. Điều chỉnh inference trong giới hạn đã kiểm thử.
7. Tạm dừng nếu không còn đủ khả năng nhận diện chính xác.

Không tự thay đổi điểm, thời gian, hitbox hoặc luật thi đấu khi giảm chất lượng đồ họa.

Không chạy bảng xếp hạng, thống kê nặng hoặc đồng bộ dữ liệu trong vòng render chính.

---

# PHẦN 21. CHẾ ĐỘ THI ĐẤU

Xây dựng PUNCH CALM CHAMPIONSHIP.

Có bốn chế độ:

A. Quick Play – Chơi nhanh.

B. Championship – Thi đấu cá nhân.

C. Team Battle – Thi đấu theo đội.

D. Super Final – Đại chiến chung kết.

Cho phép tổ chức:

10 – 20 – 50 – 100 – 300 – 500 người.

Có lựa chọn quy mô tùy chỉnh.

Phân biệt rõ 500 người thi đấu lần lượt với 500 thiết bị chơi đồng thời.

Không tuyên bố hỗ trợ 500 thiết bị đồng thời nếu chưa load test.

---

# PHẦN 22. QUẢN LÝ GIẢI ĐẤU VÀ NGƯỜI CHƠI

Mỗi giải đấu có:

- Tournament ID.
- Tên chương trình.
- Logo khách hàng.
- Ngày tổ chức.
- Danh sách người chơi.
- Thể lệ.
- Thời lượng.
- Độ khó.
- Số lượt thi đấu.
- Số trạm.
- Danh hiệu.
- Trạng thái.
- Kết quả độc lập.

Mỗi người chơi có:

- Participant ID.
- Họ tên.
- Mã nhân viên nếu có.
- Phòng ban.
- Đội.
- Ảnh đại diện tùy chọn.
- Trạng thái check-in.
- Số lượt đã chơi.
- Kết quả.

Cho phép:

- Nhập thủ công.
- Đăng ký nhanh.
- Import Excel.
- Import CSV.
- Tìm kiếm.
- Phân đội.
- Kiểm tra trùng mã.
- Sửa thông tin.
- Lọc người chưa chơi.
- Lọc người đã hoàn thành.

Không dùng họ tên làm khóa dữ liệu duy nhất.

Mã nhân viên được lưu dưới dạng chuỗi để không mất số 0 đầu.

Không bắt buộc mỗi người chơi có tài khoản hoặc đăng nhập riêng.

---

# PHẦN 23. QUẢN LÝ LƯỢT THI ĐẤU

Trạng thái người chơi:

- Chưa đến.
- Đã check-in.
- Đang chờ.
- Đang chuẩn bị.
- Đang thi đấu.
- Đã hoàn thành.
- Lỗi kỹ thuật.
- Cần thi đấu lại.
- Vào chung kết.

Hiển thị người đang chơi và người tiếp theo.

Cho phép gọi tên trên màn hình sân khấu.

Mỗi lượt có Match ID riêng.

Khóa danh tính người chơi trước khi bắt đầu.

Chỉ chuyển người tiếp theo sau khi kết quả đã được lưu thành công.

Không khởi tạo lại toàn bộ model AI giữa các lượt.

Có thể chọn thể thức:

- Một lượt.
- Nhiều lượt lấy điểm cao nhất.
- Điểm trung bình.
- Tổng điểm.
- Vòng loại.
- Chung kết.
- Theo bảng.
- Theo đội.

Khi đã bắt đầu giải, khóa các cấu hình ảnh hưởng tới tính công bằng.

Dùng lịch xuất hiện có seed hoặc phương pháp cân bằng để bảo đảm cơ hội ghi điểm tương đương.

Nếu có lượt lỗi kỹ thuật, lưu kết quả gốc, đánh dấu không hợp lệ và cấp lại lượt theo thể lệ.

Không ghi đè dữ liệu cũ.

---

# PHẦN 24. THỐNG KÊ THÀNH TÍCH

Mỗi lượt lưu:

- Tổng điểm.
- Tổng mục tiêu hợp lệ xuất hiện.
- Tổng cú đấm hợp lệ.
- Cú đấm trúng.
- Cú đấm trượt.
- Mục tiêu bỏ lỡ.
- Mục tiêu bị hủy do lỗi kỹ thuật.
- Số cú trúng tay trái.
- Số cú trúng tay phải.
- Combo cao nhất.
- Tỷ lệ đánh trúng.
- Tỷ lệ hoàn thành mục tiêu.
- Thời gian phản xạ.
- Kết quả từng Level.
- Thời lượng thực tế.
- Station ID.
- Phiên bản ứng dụng.
- Phiên bản thể lệ.
- Trạng thái xác nhận.

Công thức:

Tỷ lệ đánh trúng = Số cú đấm trúng / Tổng cú đấm hợp lệ.

Tỷ lệ hoàn thành mục tiêu = Số mục tiêu trúng / Tổng mục tiêu hợp lệ xuất hiện.

Không tính mục tiêu bị hủy do lỗi kỹ thuật vào mẫu số.

Xử lý trường hợp mẫu số bằng 0.

Chỉ thống kê phản xạ khi có phương pháp đo đủ tin cậy.

Không khẳng định thời gian phản xạ đo được là phản xạ sinh học thuần túy vì còn ảnh hưởng của camera, AI và màn hình.

Không tuyên bố đo lực đấm bằng camera thông thường.

Không tạo dữ liệu thống kê giả.

---

# PHẦN 25. LIVE LEADERBOARD

Bảng xếp hạng cập nhật sau mỗi lượt thi đấu đã lưu hợp lệ.

Hỗ trợ:

- Top 3.
- Top 5.
- Top 10.
- Top 20.
- Top 50.
- Top 100.
- Toàn bộ người chơi.

Hiển thị:

- Thứ hạng.
- Họ tên.
- Phòng ban.
- Đội.
- Điểm.
- Độ chính xác.
- Combo.
- Danh hiệu.

Quy tắc đề xuất:

1. Điểm cao hơn.
2. Số mục tiêu đánh trúng nhiều hơn.
3. Tỷ lệ đánh trúng cao hơn.
4. Thời gian phản xạ thấp hơn nếu dữ liệu đủ tin cậy và các thiết bị tương đương.
5. Đồng hạng hoặc thi đấu phụ nếu vẫn bằng nhau.

Công bố quy tắc trước giải.

Không sử dụng tiêu chí bí mật hoặc thay đổi tiêu chí giữa giải.

Không xếp chung lượt 30 giây với lượt 90 giây nếu không có thể thức chuẩn hóa đã xác định.

Tách kết quả chơi thử khỏi thi đấu chính thức.

Bảng xếp hạng phải thống nhất với báo cáo xuất file.

---

# PHẦN 26. THI ĐẤU ĐỘI VÀ CHUNG KẾT

Cho phép tạo đội theo:

- Phòng ban.
- Nhóm.
- Đơn vị.
- Màu đội.
- Danh sách thành viên.

Cách tính điểm:

- Tổng điểm.
- Điểm trung bình.
- Tổng điểm Top N.
- Điểm đối kháng.

Với đội có số thành viên khác nhau, sử dụng phương án công bằng đã thống nhất trước.

Chung kết:

- Top 3.
- Top 5.
- Top 10.
- Top 20.
- Số lượng tùy chỉnh.

Cho phép:

- Bắt đầu chung kết từ 0 điểm.
- Giữ điểm vòng loại.
- Kết hợp điểm theo tỷ trọng.

Mặc định đề xuất chung kết bắt đầu từ 0 điểm.

Khóa snapshot vòng loại trước khi chọn ứng viên.

Không để kết quả chung kết ghi đè vòng loại.

---

# PHẦN 27. HỆ THỐNG VINH DANH TAY ĐẤM

Xây dựng Achievement Engine.

Danh hiệu mặc định:

| Danh hiệu | Điều kiện |
|---|---|
| TAY ĐẤM VĨ ĐẠI | Hạng nhất |
| CHIẾN BINH THÉP | Hạng nhì |
| VÕ SĨ HUYỀN THOẠI | Hạng ba |
| NẮM ĐẤM TIA CHỚP | Phản xạ nhanh nhất trong nhóm đủ điều kiện |
| BẬC THẦY CHÍNH XÁC | Tỷ lệ đánh trúng cao nhất |
| ÔNG VUA COMBO | Combo dài nhất |
| NGÔI SAO BỨT PHÁ | Tiến bộ tốt nhất giữa các lượt tương đương |
| ĐỘI QUÂN BẤT BẠI | Đội vô địch |

Cho phép thêm, sửa, xóa, đổi tên, bật hoặc tắt danh hiệu.

Quy định số lần đánh trúng tối thiểu hoặc số lượt hợp lệ tối thiểu đối với giải dựa trên tỷ lệ và tốc độ.

Không trao giải chính xác nhất cho người chỉ thực hiện một cú đấm mà không đáp ứng điều kiện tối thiểu.

Cho phép cấu hình một người nhận nhiều danh hiệu hoặc chỉ một danh hiệu.

Không tạo danh hiệu dựa trên lực đấm nếu không có thiết bị đo lực thực tế.

---

# PHẦN 28. AWARD CEREMONY MODE

Thiết kế màn hình vinh danh sân khấu chuyên nghiệp.

Sử dụng:

- Cúp vàng 3D.
- Găng tay đấm bốc 3D.
- Huy chương.
- Vương miện.
- Bục chiến thắng.
- Ánh sáng.
- Pháo giấy.
- Nhạc chiến thắng.

Các màn hình:

- Công bố Top 10.
- Công bố Top 5.
- Vinh danh Top 3.
- Công bố các danh hiệu đặc biệt.
- Công bố nhà vô địch.
- Vinh danh đội xuất sắc.
- Tổng kết.

Hiển thị:

- Danh hiệu.
- Tên người chơi.
- Ảnh nếu có.
- Phòng ban.
- Điểm số.
- Thành tích nổi bật.

Cho phép kỹ thuật viên:

- Xem trước.
- Bắt đầu.
- Công bố tiếp theo.
- Quay lại.
- Tạm dừng.
- Phát lại hiệu ứng.
- Kết thúc.

Không tự động công bố nhà vô địch trước khi quản trị viên xác nhận và khóa kết quả.

Dữ liệu vinh danh phải lấy từ snapshot chính thức.

Không cho hiệu ứng hoặc tải ảnh làm đứng màn hình vinh danh.

---

# PHẦN 29. VẬN HÀNH NHIỀU TRẠM

Hỗ trợ:

- Một trạm độc lập.
- Hai trạm.
- Năm trạm.
- Mười trạm.
- Mở rộng nếu hạ tầng cho phép.

Mỗi trạm tự xử lý:

- Camera.
- AI.
- Tracking.
- Va chạm.
- Gameplay.
- Tính điểm.

Không truyền video camera về máy chủ trung tâm.

Chỉ gửi dữ liệu người chơi, trạng thái và kết quả.

Hỗ trợ máy chủ LAN nội bộ để không cần Internet.

Khi mất LAN:

- Từng trạm tiếp tục chơi theo danh sách đã phân bổ.
- Kết quả lưu nội bộ.
- Đánh dấu chưa đồng bộ.
- Khi có kết nối, gửi lại.
- Chống gửi trùng bằng Match ID.

Không cho cùng một người thi đấu đồng thời tại hai trạm trong cùng lượt chính thức.

Khi các trạm mất kết nối, sử dụng danh sách đã phân trạm trước và đối soát xung đột sau khi phục hồi.

Có thể bổ sung backend online nhưng gameplay không được phụ thuộc vào phản hồi server.

Phải kiểm tra tính tương đương giữa các trạm, đặc biệt camera FPS, độ trễ và cấu hình độ khó.

---

# PHẦN 30. QUẢN LÝ DỮ LIỆU VÀ OFFLINE SYNC

Lưu kết quả bằng IndexedDB hoặc cơ sở dữ liệu nội bộ phù hợp.

Sử dụng cơ chế giao dịch an toàn.

Mỗi kết quả có mã duy nhất.

Idempotency để gửi lại không tạo bản ghi trùng.

Có retry giới hạn, exponential backoff và hàng đợi đồng bộ.

Chỉ xác nhận đã đồng bộ sau khi hệ thống trung tâm ghi dữ liệu thành công.

Có trạng thái:

- Saved Locally.
- Pending Sync.
- Synced.
- Sync Failed.
- Conflict.
- Invalidated.

Nếu xung đột kết quả, không tự ghi đè im lặng.

Đưa vào danh sách cần quản trị viên xác nhận.

Không xác nhận kết quả chung cuộc nếu còn lượt hợp lệ chưa đồng bộ hoặc chưa được đối soát.

Có backup và restore.

Có migration dữ liệu khi cập nhật phiên bản.

Nếu bộ nhớ đầy, phải cảnh báo rõ và không cho bắt đầu lượt thi đấu chính thức khi không thể lưu kết quả an toàn.

Cho phép xuất:

- Excel.
- CSV.
- JSON backup.
- Hình ảnh bảng xếp hạng.
- Danh sách vinh danh.

---

# PHẦN 31. STATE MACHINE VÀ TỰ KHÔI PHỤC

Xây dựng trạng thái toàn ứng dụng:

- INITIALIZING.
- LOADING.
- CAMERA_PERMISSION.
- CALIBRATING.
- READY.
- COUNTDOWN.
- PLAYING.
- PAUSED.
- RECOVERING.
- ERROR.
- GAME_OVER.
- EMERGENCY_STOP.

Không để các thành phần tự thay đổi trạng thái xung đột.

## 31.1. Lỗi camera

Khi camera đứng hình, không có frame mới, mất stream hoặc AI lỗi:

- Tạm dừng thời gian.
- Khóa tính điểm.
- Giữ điểm.
- Giữ cấp độ.
- Giữ thông tin người chơi.
- Kiểm tra stream thực tế.
- Khôi phục camera.
- Khởi tạo lại AI nếu cần.
- Xác minh tracking.
- Hiệu chỉnh lại.
- Tiếp tục khi đủ điều kiện.

Không chỉ dựa vào track.readyState.

Có watchdog kiểm tra sự xuất hiện của frame thực tế.

Có retry giới hạn, không khôi phục vô hạn.

## 31.2. Bảo đảm công bằng

Trong chơi giải trí, có thể tự khôi phục an toàn.

Trong thi đấu chính thức, sự cố nghiêm trọng cần ghi nhận và có quy tắc tiếp tục hoặc thi đấu lại.

Không để người chơi lợi dụng việc che camera hoặc rời vị trí để được thêm thời gian nghỉ tùy ý.

Khi mất tính toàn vẹn của ván, đánh dấu không hợp lệ thay vì cố tạo kết quả.

Nếu hệ điều hành đóng ứng dụng, ưu tiên phục hồi các kết quả đã hoàn thành. Ván dang dở cần kiểm tra tính hợp lệ trước khi tiếp tục hoặc cấp lại lượt.

---

# PHẦN 32. NÚT DỪNG KHẨN CẤP VÀ AN TOÀN

Bổ sung Emergency Stop dành riêng cho kỹ thuật viên.

Khi kích hoạt:

- Dừng sinh mục tiêu.
- Dừng đồng hồ.
- Khóa tính điểm.
- Dừng hiệu ứng gây xao nhãng.
- Bảo toàn dữ liệu.
- Ghi nhật ký sự cố.

Không tự động tiếp tục.

Chỉ cho phép bắt đầu lại sau khi ban tổ chức xác nhận an toàn.

Các tình huống phải dừng:

- Người chơi đứng quá gần thiết bị.
- Người chơi đấm trực tiếp vào màn hình.
- Khán giả đi vào vùng vung tay.
- Hai người cùng vào vùng chơi một người.
- Người chơi bị ngã hoặc có biểu hiện bất thường.
- Camera bị đổ.
- Dây điện hoặc dây HDMI gây nguy hiểm.
- Thiết bị quá nhiệt nghiêm trọng.
- Không còn khả năng nhận diện đáng tin cậy.

Không dựa hoàn toàn vào AI để phát hiện nguy hiểm vật lý.

Cần có nhân sự giám sát trực tiếp tại sự kiện.

---

# PHẦN 33. CÁC LỖI P0 BẮT BUỘC KHẮC PHỤC

Lập Bug Register riêng cho các lỗi sau.

| Mã lỗi | Tình huống nghiêm trọng |
|---|---|
| P0-01 | Không mở được ứng dụng |
| P0-02 | Loading vô thời hạn |
| P0-03 | Tự thoát sau vài giây |
| P0-04 | Tự reload giữa ván |
| P0-05 | Camera không khởi động |
| P0-06 | Camera đen hoặc đứng hình |
| P0-07 | Camera báo live nhưng không có frame |
| P0-08 | AI khởi tạo thất bại |
| P0-09 | Camera và AI bị khởi tạo nhiều lần |
| P0-10 | Không nhận diện được hai tay đeo găng |
| P0-11 | Đấm nhanh bị bỏ sót nghiêm trọng |
| P0-12 | Độ trễ tích lũy do frame queue |
| P0-13 | Đấm trúng không tính điểm |
| P0-14 | Đấm trượt vẫn tính điểm |
| P0-15 | Một cú đấm tính nhiều lần |
| P0-16 | Hai tay cộng điểm trùng cùng mục tiêu |
| P0-17 | Ghi điểm khi chưa xuất hiện mục tiêu |
| P0-18 | Ghi điểm khi mục tiêu đã biến mất |
| P0-19 | Ghi điểm sau khi hết giờ |
| P0-20 | Nhận nhầm người đứng phía sau |
| P0-21 | Hitbox lệch vị trí hiển thị |
| P0-22 | Camera lỗi nhưng đồng hồ vẫn chạy |
| P0-23 | FPS thấp khiến thời lượng ván sai |
| P0-24 | Chuyển Level làm mất điểm |
| P0-25 | Tạm dừng làm mất trạng thái |
| P0-26 | Mất Internet làm ngừng game |
| P0-27 | Báo Offline Ready không đúng |
| P0-28 | Cache thiếu tài nguyên bắt buộc |
| P0-29 | Cập nhật gây xung đột phiên bản |
| P0-30 | Chơi lại tạo thêm game loop |
| P0-31 | Rò rỉ bộ nhớ gây crash |
| P0-32 | Xoay màn hình làm reset ván |
| P0-33 | Thoát fullscreen làm mất ván |
| P0-34 | Mất kết quả sau khi chơi |
| P0-35 | Lưu kết quả nhầm người |
| P0-36 | Ghi đè lượt thi đấu trước |
| P0-37 | Trộn kết quả giữa các giải |
| P0-38 | Trộn kết quả vòng loại và chung kết |
| P0-39 | Chơi thử được tính vào giải chính thức |
| P0-40 | Người chơi vượt số lượt cho phép |
| P0-41 | Một người thi đấu trùng tại hai trạm |
| P0-42 | Nhiều trạm ghi kết quả làm mất dữ liệu |
| P0-43 | Gửi lại kết quả tạo bản ghi trùng |
| P0-44 | Mất LAN làm tất cả trạm dừng |
| P0-45 | Mất điện làm mất dữ liệu đã lưu |
| P0-46 | Bộ nhớ đầy nhưng báo lưu thành công |
| P0-47 | Bảng xếp hạng sai thứ tự |
| P0-48 | Xếp hạng sai khi bằng điểm |
| P0-49 | Bảng xếp hạng khác báo cáo |
| P0-50 | Vinh danh nhầm người |
| P0-51 | Công bố khi còn kết quả chưa đồng bộ |
| P0-52 | Thay đổi thể lệ giữa giải không kiểm soát |
| P0-53 | Người chơi tự sửa điểm |
| P0-54 | Người ngoài truy cập trang quản trị |
| P0-55 | Lộ dữ liệu người tham gia |
| P0-56 | Camera truyền hình ảnh ra ngoài trái yêu cầu |
| P0-57 | Dừng khẩn cấp không khóa tính điểm |
| P0-58 | Tiếp tục sau sự cố an toàn khi chưa xác nhận |
| P0-59 | Kết quả cũ trả về làm thay đổi ván mới |
| P0-60 | Kết quả sai nhưng hệ thống vẫn báo hợp lệ |

Đây là danh mục tình huống bắt buộc kiểm tra, không phải khẳng định cả 60 lỗi đều đang tồn tại trong mã nguồn.

Không được bỏ qua lỗi chỉ vì khó tái hiện.

---

# PHẦN 34. CÁC LỖI P1 CẦN PHÒNG NGỪA

Kiểm tra thêm:

- Camera nhận lúc nhanh, lúc chậm.
- Hai tay giao nhau bị đổi ID.
- Găng đen khó nhận diện.
- Nhận diện kém khi áo trùng màu nền.
- Tracking bị ảnh hưởng bởi ánh sáng sân khấu.
- Hiệu chỉnh quá lâu.
- Bắt người chơi đứng sai khoảng cách.
- Chuyển động bị rung.
- Đồ họa không theo kịp cú đấm.
- Âm thanh phát chậm.
- Nhạc nền chạy chồng.
- Hiệu ứng làm giảm FPS.
- Tải sprite khi đang chơi.
- Hình ảnh quá lớn.
- Canvas 4K gây quá tải.
- Máy nóng dần theo thời gian.
- AI chạy khi không cần thiết.
- Camera vẫn hoạt động sau khi thoát ứng dụng.
- Chú hề xuất hiện nhưng chữ không hiện.
- Chú hề biến mất nhưng chữ còn.
- Chữ xuất hiện sai hộp.
- Chữ quá nhỏ khi chiếu LED.
- Font tiếng Việt bị lỗi.
- Hình ảnh bị cắt.
- Hộp bị chồng lên nhau.
- Hiệu ứng che mục tiêu.
- Thiết bị tự ngủ.
- Trình chiếu không dây bị lag.
- Tự điều chỉnh chất lượng quá thường xuyên.
- Bảng xếp hạng làm chậm gameplay.
- Quản lý danh sách lớn bị chậm.
- Vinh danh bị đứng hình.
- Kết nối lại nhưng không đồng bộ.
- Camera mất kết nối khi chuyển ứng dụng.
- Camera USB bị rút rồi cắm lại không hoạt động.
- Dữ liệu báo cáo thiếu cột hoặc sai định dạng.
- Thông báo lỗi kỹ thuật hiện trước khán giả.

Nếu bất kỳ lỗi P1 nào ảnh hưởng trực tiếp đến tính công bằng hoặc khả năng ghi điểm của giải đấu, nâng thành P0.

---

# PHẦN 35. PERFORMANCE MONITOR VÀ ERROR CENTER

Bổ sung công cụ chẩn đoán dành cho kỹ thuật viên.

Hiển thị:

- Camera FPS.
- AI inference FPS.
- Render FPS.
- Frame interval.
- Inference latency.
- End-to-end latency nếu đo được.
- Frame drop.
- Long tasks.
- Tracking confidence.
- Trạng thái tay trái/phải.
- Độ phân giải camera.
- Độ phân giải render.
- DPR.
- GPU/CPU delegate.
- Trạng thái offline.
- Phiên bản cache.
- Phiên bản build.
- Số lần camera lỗi.
- Số lần khôi phục.
- Số lần Worker lỗi.
- Trạng thái đồng bộ.
- Mức sử dụng bộ nhớ khi API cho phép.

Error Center phải có:

- Mã lỗi.
- Thời điểm.
- Thiết bị.
- Trình duyệt.
- Station ID.
- Match ID.
- Phiên bản ứng dụng.
- Nguyên nhân hoặc dữ liệu chẩn đoán.
- Kết quả khôi phục.

Cho phép xuất log.

Không gửi ảnh hoặc video người chơi trong log mặc định.

Không để bảng chẩn đoán làm giảm hiệu năng hoặc xuất hiện trên màn hình sân khấu.

---

# PHẦN 36. BẢO MẬT VÀ CHỐNG GIAN LẬN

- Bảo vệ quyền quản trị.
- Không lưu khóa bí mật ở frontend.
- Sanitize nội dung người dùng nhập.
- Kiểm tra file import.
- Ngăn công thức độc hại khi xuất Excel/CSV.
- Không cho chỉnh điểm tùy tiện.
- Khóa input chuột hoặc chạm trong giải đấu camera chính thức.
- Kiểm tra số lượt.
- Kiểm tra Match ID.
- Kiểm tra Station ID.
- Kiểm tra Tournament ID.
- Khóa phiên bản thể lệ.
- Lưu audit log.
- Giữ dữ liệu kết quả gốc.
- Không cho thay đổi dữ liệu đã chốt mà không có lịch sử.
- Không thu thập thông tin cá nhân ngoài mục đích sử dụng.
- Không lưu video người chơi nếu chưa được đồng ý phù hợp.

Phải thừa nhận rằng ứng dụng offline không thể chống gian lận tuyệt đối nếu người chơi có toàn quyền kiểm soát thiết bị.

Giải đấu chính thức nên sử dụng thiết bị do ban tổ chức quản lý.

---

# PHẦN 37. KIỂM THỬ CHỦ ĐỘNG CÁC TÌNH HUỐNG XẤU

Thực hiện Fault Injection Testing.

Mô phỏng:

1. Mạng rất yếu.
2. Mất Internet trước khi bắt đầu.
3. Mất Internet giữa ván.
4. Mất và có mạng liên tục.
5. Server không phản hồi.
6. Server trả lỗi.
7. CDN không hoạt động.
8. Model AI bị thiếu.
9. Model AI bị hỏng.
10. WASM không tương thích.
11. Camera bị từ chối quyền.
12. Camera bị chiếm.
13. Camera đen.
14. Camera đứng hình.
15. Camera bị ngắt USB.
16. Worker bị crash.
17. GPU context lost.
18. AI xử lý chậm.
19. Hai tay giao nhau.
20. Mất dấu người chơi.
21. Người khác đi vào vùng chơi.
22. FPS giảm mạnh.
23. Bộ nhớ thấp.
24. Bộ nhớ lưu trữ đầy.
25. IndexedDB ghi thất bại.
26. Trình duyệt reload.
27. Hệ điều hành đóng ứng dụng.
28. Rút HDMI.
29. Xoay điện thoại.
30. Thay đổi tỷ lệ màn hình.
31. Chuyển sang ứng dụng khác.
32. Khóa và mở màn hình.
33. Bấm bắt đầu liên tục.
34. Bấm chơi lại liên tục.
35. Nhiều trạm gửi đồng thời.
36. Gửi trùng kết quả.
37. Kết quả trả về sai thứ tự.
38. Thi đấu lại sau lỗi.
39. Công bố giải khi còn dữ liệu thiếu.
40. Cập nhật phiên bản giữa giải đấu.

Mỗi tình huống phải có kết quả mong muốn rõ ràng.

Không được xử lý tất cả lỗi bằng cách yêu cầu người dùng F5.

---

# PHẦN 38. BỘ KIỂM THỬ CHUYÊN SÂU

## 38.1. Unit Test

Kiểm thử:

- PunchDetector.
- Motion Tracking.
- Collision Engine.
- Target State Machine.
- Score Engine.
- Combo Engine.
- Timer.
- Difficulty Engine.
- Ranking Engine.
- Achievement Engine.
- Đồng bộ trạng thái chú hề và chữ.
- Công thức thống kê.
- Tie-break.
- Kiểm tra dữ liệu đầu vào.

## 38.2. Integration Test

Kiểm thử:

- Camera và AI.
- AI và PunchDetector.
- PunchDetector và Collision Engine.
- Collision Engine và Score Engine.
- Score Engine và lưu dữ liệu.
- Game Engine và Renderer.
- Tournament Engine và Leaderboard.
- Leaderboard và Award Ceremony.
- Offline storage và đồng bộ nhiều trạm.

## 38.3. End-to-End Test

Kiểm thử toàn bộ quy trình:

Tạo giải → Import danh sách → Phân trạm → Check-in → Hiệu chỉnh → Thi đấu → Lưu điểm → Xếp hạng → Chung kết → Khóa kết quả → Vinh danh → Xuất báo cáo.

## 38.4. Video Replay Test

Nếu có dữ liệu kiểm thử phù hợp, xây dựng bộ video hoặc chuỗi frame đã được gắn nhãn để phát lại các tình huống:

- Tay không.
- Hai găng cùng màu.
- Hai găng khác màu.
- Đấm nhanh.
- Đấm chéo.
- Đấm đồng thời.
- Hai tay giao nhau.
- Giữ tay đứng yên.
- Người đứng phía sau.

Sử dụng dữ liệu được phép sử dụng và không thu thập video người chơi trái yêu cầu quyền riêng tư.

Bộ kiểm thử phải phát hiện được việc một bản nâng cấp mới làm giảm chất lượng nhận diện so với bản trước.

Không dùng video replay thay cho toàn bộ kiểm thử camera vật lý.

---

# PHẦN 39. KPI NGHIỆM THU

Các KPI dưới đây là mục tiêu đề xuất cho thiết bị chuẩn, phải benchmark trước khi cam kết thương mại.

| Hạng mục | Mục tiêu |
|---|---|
| Mở giao diện đã lưu offline | Không quá 2 giây |
| Camera đã cấp quyền | Khoảng 1–2 giây |
| Camera | 30 FPS hoặc cao hơn nếu hỗ trợ |
| Đồ họa laptop phù hợp | 60 FPS |
| Đồ họa điện thoại phổ thông | 30–60 FPS |
| Độ trễ lý tưởng | Không quá 100 ms |
| End-to-end latency P95 | Không quá 150 ms |
| Nhận diện cú đấm hợp lệ | Tối thiểu 95% |
| Ghi nhận nhầm | Không quá 2% trên tập kiểm thử xác định |
| Nhận diện hai găng thông thường | Bắt buộc |
| Ghi điểm trùng | 0 trong bộ kiểm thử xác định |
| Tự reload giữa ván | 0 trong bài kiểm thử |
| Mất kết quả đã lưu | 0 trong bài kiểm thử |
| Vinh danh sai | 0 trong bài kiểm thử |
| Mất Internet | Không gián đoạn gameplay khi đã Offline Ready |
| Chơi lại | 100 lượt liên tiếp |
| Soak test | 8 giờ |
| Quy mô dữ liệu | Tối thiểu 500 người |

Định nghĩa rõ cách đo:

- Độ trễ trung vị.
- P95.
- FPS thực tế.
- Tỷ lệ bỏ sót.
- Tỷ lệ ghi nhận nhầm.
- Tỷ lệ ghi nhận trùng.
- Thời gian khởi động.
- Tốc độ phục hồi camera.

Đo thời gian từ chuyển động vật lý của người chơi đến phản hồi hình ảnh thực tế.

Không lấy riêng inference latency làm end-to-end latency.

Có thể sử dụng camera tốc độ cao ghi đồng thời người chơi và màn hình để benchmark độ trễ.

Đo riêng khi trình chiếu HDMI và trình chiếu không dây.

Kiểm thử nhiều mức ánh sáng, khoảng cách, màu găng, chiều cao và tốc độ đấm.

Báo cáo rõ model thiết bị, hệ điều hành, trình duyệt và cấu hình.

Không tuyên bố đạt KPI nếu chưa đo.

---

# PHẦN 40. KIỂM THỬ VẬN HÀNH SỰ KIỆN

Kiểm thử các quy mô:

- 10 người.
- 20 người.
- 50 người.
- 100 người.
- 300 người.
- 500 người.

Kiểm thử:

- Một trạm.
- Hai trạm.
- Năm trạm.
- Mười trạm.

Đo:

- Thời gian chuyển người.
- Tốc độ lưu kết quả.
- Tốc độ cập nhật bảng xếp hạng.
- Tốc độ đồng bộ.
- Khả năng phục hồi sau mất mạng.
- RAM, CPU và GPU.
- Nhiệt độ thiết bị nếu có công cụ đo.
- Số lỗi trong quá trình vận hành.

Tách rõ kiểm thử dữ liệu 500 người, kiểm thử nhiều trạm và kiểm thử 500 thiết bị đồng thời.

Không sử dụng kết quả mô phỏng để khẳng định đã vận hành thực tế 500 người.

---

# PHẦN 41. TRANG QUẢN TRỊ VẬN HÀNH

Thiết kế trang quản trị dễ dùng cho nhân sự không có kiến thức lập trình.

Bao gồm:

- Tạo chương trình.
- Upload logo.
- Quản lý người chơi.
- Import danh sách.
- Chọn thời lượng.
- Chọn độ khó.
- Chọn nội dung.
- Chọn nhân vật.
- Chọn camera.
- Hiệu chỉnh độ nhạy.
- Hiệu chỉnh vùng chơi.
- Chọn chất lượng đồ họa.
- Chọn chế độ trình chiếu.
- Chọn âm lượng.
- Kiểm tra offline.
- Kiểm tra hiệu năng.
- Chơi thử.
- Tạo giải đấu.
- Phân trạm.
- Xem bảng xếp hạng.
- Tạo chung kết.
- Khóa kết quả.
- Vinh danh.
- Xuất báo cáo.
- Sao lưu.
- Khôi phục.
- Xem nhật ký lỗi.
- Dừng khẩn cấp.

Phím tắt:

- Space: Tạm dừng hoặc tiếp tục.
- F: Fullscreen.
- M: Tắt hoặc bật âm thanh.
- R: Chơi lại có xác nhận.
- Esc: Thoát trình chiếu hoặc mở menu.

Không để phím tắt kích hoạt khi người quản trị đang nhập nội dung vào ô văn bản.

Không để thao tác nhầm làm mất lượt thi đấu.

---

# PHẦN 42. THỨ TỰ TRIỂN KHAI

Không thực hiện tất cả thay đổi lớn trong một lần mà không kiểm thử trung gian.

Chia thành các giai đoạn độc lập.

Giai đoạn 1 – Baseline và Audit:

- Sao lưu.
- Đọc mã nguồn.
- Chạy build.
- Ghi số liệu hiện trạng.
- Tạo Bug Register.

Giai đoạn 2 – Stability:

- Sửa loading.
- Sửa tự thoát.
- Sửa camera lifecycle.
- Sửa game loop.
- Sửa lỗi bộ nhớ.

Giai đoạn 3 – Motion Engine:

- Nhận diện hai tay.
- Hỗ trợ găng thông thường.
- Tối ưu cú đấm.
- Giảm độ trễ.
- Chống ghi điểm nhầm.

Giai đoạn 4 – Offline Engine:

- Đóng gói tài nguyên.
- Offline Ready.
- Local storage.
- Sync.
- Event Offline.

Giai đoạn 5 – Gameplay:

- Năm chú hề.
- Năm hộp.
- Chữ động.
- Đồng bộ trạng thái.
- Thời lượng tùy chỉnh.
- Năm Level.
- Tính điểm.

Giai đoạn 6 – UI/UX và Stage Mode:

- Thiết kế giao diện.
- Responsive.
- Trình chiếu.
- Âm thanh.
- Hiệu ứng.
- Tối ưu đồ họa.

Giai đoạn 7 – Championship:

- Quản lý giải.
- Quản lý người chơi.
- Nhiều trạm.
- Bảng xếp hạng.
- Thi đấu đội.
- Chung kết.

Giai đoạn 8 – Award Ceremony:

- Danh hiệu.
- Thống kê.
- Vinh danh.
- Báo cáo.

Giai đoạn 9 – Production QA:

- Regression test.
- Offline test.
- Fault injection.
- Performance test.
- Load test.
- Security test.
- Soak test.

Sau mỗi giai đoạn:

- Chạy build.
- Chạy test.
- Ghi danh sách thay đổi.
- Xác nhận chức năng cũ không bị phá vỡ.
- Tạo checkpoint có thể khôi phục.

Nếu có lỗi chặn giai đoạn tiếp theo, giải quyết trước khi tiếp tục.

---

# PHẦN 43. HỒ SƠ BÀN GIAO

Cung cấp:

1. Toàn bộ source code đã sửa.
2. Production build.
3. Web/PWA.
4. Event Offline Windows.
5. Hướng dẫn cài đặt.
6. Hướng dẫn chuẩn bị offline.
7. Hướng dẫn kết nối camera.
8. Hướng dẫn kết nối HDMI.
9. Hướng dẫn trình chiếu TV, LED, máy chiếu.
10. Hướng dẫn tạo giải đấu.
11. Hướng dẫn quản lý nhiều trạm.
12. Hướng dẫn vinh danh.
13. Hướng dẫn xử lý sự cố.
14. Hướng dẫn backup và restore.

Tạo các tài liệu:

- ARCHITECTURE.md.
- BUG_REGISTER.md.
- ROOT_CAUSE_ANALYSIS.md.
- FIX_REPORT.md.
- TEST_CASES.md.
- TEST_RESULTS.md.
- PERFORMANCE_REPORT.md.
- OFFLINE_TEST_REPORT.md.
- LOAD_TEST_REPORT.md.
- SECURITY_REPORT.md.
- EVENT_OPERATION_GUIDE.md.
- INCIDENT_RESPONSE.md.
- RELEASE_CHECKLIST.md.
- CHANGELOG.md.

Mỗi lỗi phải có:

- ID.
- Mức độ.
- Nguyên nhân gốc.
- File liên quan.
- Bước tái hiện.
- Kết quả thực tế.
- Kết quả mong muốn.
- Phương án sửa.
- Kiểm thử sau sửa.
- Trạng thái.

Trạng thái:

OPEN – IN PROGRESS – FIXED – VERIFIED – BLOCKED – REOPENED.

Chỉ đánh dấu VERIFIED khi có kiểm thử phù hợp.

---

# PHẦN 44. ĐIỀU KIỆN HOÀN THÀNH SẢN PHẨM

Chỉ được đánh giá READY FOR EVENT khi:

- Không còn lỗi P0 chưa xử lý.
- Không còn lỗi P1 ảnh hưởng chức năng chính.
- Camera hoạt động ổn định.
- Hai tay đeo găng bình thường vẫn chơi được.
- Độ trễ đạt tiêu chuẩn đã nghiệm thu.
- Chơi offline thành công.
- Không tự thoát trong các bài test.
- Không ghi điểm sai.
- Không mất kết quả đã lưu.
- Chú hề và chữ đồng bộ.
- Giao diện đẹp, dễ đọc.
- Trình chiếu ổn định.
- Thi đấu 10–500 người theo mô hình đã kiểm thử.
- Bảng xếp hạng chính xác.
- Vinh danh đúng người.
- Có quy trình dừng khẩn cấp.
- Có cơ chế backup.
- Production build thành công.
- Regression test đạt.
- Có hướng dẫn vận hành.

Nếu chưa có thiết bị vật lý để nghiệm thu camera, găng tay, TV hoặc LED, phải ghi rõ NOT YET VERIFIED.

Không sử dụng dữ liệu giả để báo cáo đã kiểm thử thành công.

Không tự tuyên bố sản phẩm đã đủ điều kiện thương mại hóa chỉ vì TypeScript check hoặc production build thành công.

Hãy bắt đầu bằng việc rà soát toàn bộ repository, lập bản đồ kiến trúc, tạo Bug Register và xác định số liệu baseline. Sau đó trực tiếp sửa mã nguồn theo thứ tự đã quy định.

Mục tiêu cuối cùng:

PUNCH CALM phải trở thành một sản phẩm game tương tác camera thương mại chuyên nghiệp, đẹp, nhanh, nhạy, ổn định, hoạt động offline, hỗ trợ găng tay đấm bốc thông thường, trình chiếu sân khấu và tổ chức giải đấu có thống kê, bảng xếp hạng, chung kết và lễ vinh danh.

Ưu tiên cao nhất luôn là độ ổn định, độ nhạy camera, tính chính xác của kết quả và trải nghiệm người chơi.