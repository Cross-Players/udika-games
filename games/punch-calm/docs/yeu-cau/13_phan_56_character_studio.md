# PHẦN 56. CHARACTER STUDIO – TÙY CHỈNH KHUÔN MẶT VÀ NHÂN VẬT MỤC TIÊU

## 56.1. Mục tiêu

Nâng cấp PUNCH CALM để người quản trị có thể thay thế năm chú hề mặc định bằng bất kỳ hình ảnh hoặc nhân vật phù hợp nào mà không cần chỉnh sửa mã nguồn.

Ví dụ:

- Hình ảnh khuôn mặt người.
- Hình ảnh cá nhân được phép sử dụng.
- Nhân vật hoạt hình.
- Linh vật doanh nghiệp.
- Mascot chương trình.
- Robot.
- Nhân vật Giáng sinh.
- Hình ảnh sản phẩm.
- Biểu tượng vui nhộn.
- Các nhân vật do khách hàng cung cấp.

Không giới hạn ứng dụng chỉ sử dụng năm chú hề mặc định.

## 56.2. Ba chế độ thay thế nhân vật

**Chế độ 1 – Thay khuôn mặt (Face Replacement)**

- Giữ nguyên mũ, tóc, cổ áo và lò xo của chú hề.
- Cho phép upload ảnh khuôn mặt khác vào vùng mặt chú hề.
- Tự động hoặc thủ công căn chỉnh khuôn mặt.
- Cho phép phóng to, thu nhỏ, di chuyển và xoay khuôn mặt.
- Làm mềm đường viền để khuôn mặt ghép tự nhiên.
- Không tự ý thay đổi đặc điểm khuôn mặt gốc.

**Chế độ 2 – Thay toàn bộ phần đầu (Head Replacement)**

- Thay thế toàn bộ đầu chú hề bằng hình ảnh khác.
- Không giữ lại mũ, tóc hoặc cổ áo nếu người quản trị không lựa chọn.
- Giữ nguyên hệ thống lò xo và hộp.
- Cho phép điều chỉnh điểm kết nối giữa hình ảnh và lò xo.

**Chế độ 3 – Thay toàn bộ nhân vật (Character Replacement)**

- Thay thế chú hề bằng một mascot, robot, nhân vật hoạt hình hoặc hình ảnh tùy chỉnh.
- Cho phép bật hoặc tắt lò xo.
- Nhân vật vẫn có hiệu ứng xuất hiện, thu xuống, rung và phản ứng khi đấm trúng.
- Giữ nguyên cơ chế gameplay, hộp, nội dung chữ, logo và tính điểm.

## 56.3. Công cụ upload và chỉnh sửa hình ảnh

Hỗ trợ các định dạng:

- JPG.
- JPEG.
- PNG.
- WebP.

Bổ sung công cụ chỉnh sửa trực tiếp:

- Upload ảnh từ thiết bị.
- Chụp ảnh từ camera nếu người dùng chủ động lựa chọn.
- Cắt ảnh.
- Tách nền tự động nếu có giải pháp phù hợp.
- Xóa nền thủ công.
- Khôi phục vùng ảnh đã xóa.
- Phóng to.
- Thu nhỏ.
- Xoay ảnh.
- Lật ảnh.
- Điều chỉnh vị trí.
- Điều chỉnh độ sáng.
- Điều chỉnh độ tương phản.
- Căn giữa.
- Hoàn tác.
- Làm lại.
- Khôi phục ảnh gốc.

Ưu tiên xử lý ảnh trực tiếp trên thiết bị để bảo vệ quyền riêng tư.

Nếu tính năng tách nền cần sử dụng dịch vụ trực tuyến, phải thông báo rõ và chỉ thực hiện khi người dùng đồng ý. Ảnh sau khi xử lý phải được lưu nội bộ để chơi offline.

Không thực hiện tách nền hoặc xử lý ảnh nặng trong lúc đang chơi.

## 56.4. Thư viện nhân vật – Character Library

Xây dựng kho lưu trữ nhân vật riêng.

Cho phép:

- Thêm nhân vật.
- Đổi tên nhân vật.
- Xóa nhân vật.
- Nhân bản nhân vật.
- Tìm kiếm.
- Phân loại.
- Xem trước.
- Chỉnh sửa.
- Chọn nhân vật yêu thích.
- Tạo bộ nhân vật theo chủ đề.
- Xuất bộ nhân vật.
- Nhập bộ nhân vật.
- Khôi phục năm chú hề mặc định.

Không giới hạn thư viện chỉ có năm nhân vật.

Năm hộp trong gameplay có thể lựa chọn nhân vật từ toàn bộ thư viện.

Mỗi nhân vật có ID riêng, ảnh gốc, ảnh đã xử lý, cấu hình kích thước, điểm neo, hitbox và phiên bản tài nguyên.

## 56.5. Gán nhân vật vào năm hộp

Cho phép quản trị viên lựa chọn độc lập:

- Hộp đỏ: Nhân vật A.
- Hộp xanh dương: Nhân vật B.
- Hộp vàng: Nhân vật C.
- Hộp xanh lá: Nhân vật D.
- Hộp tím: Nhân vật E.

Hỗ trợ các phương thức:

- Một nhân vật cố định cho mỗi hộp.
- Năm hộp sử dụng cùng một nhân vật.
- Nhiều nhân vật cho mỗi hộp.
- Nhân vật xuất hiện ngẫu nhiên.
- Nhân vật xuất hiện theo thứ tự.
- Nhân vật xuất hiện theo cấp độ khó.

Cho phép kéo thả nhân vật từ thư viện vào từng hộp.

Không yêu cầu người quản trị phải sửa mã nguồn khi thay đổi hình ảnh.

## 56.6. Hitbox Editor – Tùy chỉnh vùng tính điểm

Đây là yêu cầu P0 vì mỗi hình ảnh nhân vật mới có hình dạng và tỷ lệ khác nhau.

Không sử dụng toàn bộ khung chữ nhật của hình ảnh để tính điểm.

Bổ sung công cụ xác định vùng tính điểm trực quan ngay trên ảnh nhân vật.

Hỗ trợ:

- Hitbox hình tròn.
- Hitbox hình ellipse.
- Hitbox hình polygon tùy chỉnh.
- Di chuyển tâm hitbox.
- Thay đổi chiều rộng và chiều cao.
- Điều chỉnh vùng PERFECT HIT.
- Hiển thị đường viền hitbox khi chỉnh sửa.
- Xem trước điểm tác động của hai tay.
- Kiểm tra va chạm thử.

Nếu sử dụng hình ảnh khuôn mặt, mặc định chỉ vùng mặt được tính điểm.

Không tính điểm khi chạm vào tóc, mũ, tai, trang phục, lò xo, hộp hoặc phần nền trong suốt.

Nếu sử dụng robot, mascot, sản phẩm hoặc hình ảnh không có khuôn mặt, cho phép người quản trị xác định vùng mục tiêu hợp lệ.

Hitbox phải đồng bộ chính xác với:

- Kích thước nhân vật.
- Vị trí nhân vật.
- Góc xoay.
- Hiệu ứng nghiêng.
- Animation bật lên.
- Animation thu xuống.
- Cấp độ khó.
- Tỷ lệ màn hình.

Không để hình ảnh được thu nhỏ nhưng hitbox vẫn giữ kích thước cũ.

## 56.7. Kích thước và độ khó

Giữ nguyên yêu cầu giảm kích thước nhân vật mặc định 40% so với phiên bản cũ.

Từ giây thứ 10, hệ thống tiếp tục tự động tăng độ khó thông qua:

- Thu nhỏ mục tiêu.
- Tăng tốc độ xuất hiện.
- Giảm thời gian mục tiêu tồn tại.
- Tăng số lượng mục tiêu đồng thời.
- Thay đổi vị trí xuất hiện.

Cho phép chỉnh kích thước riêng của từng nhân vật.

Chuẩn hóa tỷ lệ ảnh và vùng tính điểm để nhân vật mới không quá dễ hoặc quá khó so với nhân vật mặc định.

Không làm giảm độ chính xác của camera khi thu nhỏ nhân vật.

Trong chế độ thi đấu chính thức, khóa cấu hình nhân vật và hitbox trước khi bắt đầu giải để đảm bảo công bằng.

## 56.8. Đồng bộ nhân vật, logo và nội dung chữ

Khi nhân vật chưa xuất hiện:

- Hộp hiển thị logo doanh nghiệp hoặc dấu hỏi.
- Không hiển thị nội dung mục tiêu.
- Không kích hoạt hitbox.

Khi nhân vật xuất hiện:

- Hình ảnh nhân vật bật lên.
- Logo hoặc dấu hỏi được thay bằng nội dung chữ.
- Nhân vật và chữ xuất hiện đồng thời.

Khi nhân vật biến mất:

- Nội dung chữ biến mất đồng thời.
- Hộp trở về logo hoặc dấu hỏi.
- Hitbox bị vô hiệu hóa.

Logic này phải hoạt động với tất cả nhân vật tùy chỉnh, không chỉ chú hề mặc định.

## 56.9. Giao diện Character Studio

Thiết kế giao diện quản trị hiện đại, trực quan, hỗ trợ điện thoại, iPad và laptop.

Bao gồm:

- Thư viện nhân vật.
- Nút THÊM NHÂN VẬT.
- Nút THAY KHUÔN MẶT.
- Nút THAY TOÀN BỘ NHÂN VẬT.
- Công cụ tách nền.
- Công cụ căn chỉnh.
- Công cụ chỉnh hitbox.
- Công cụ điều chỉnh lò xo.
- Khu vực gán nhân vật vào năm hộp.
- Khu vực xem trước gameplay.
- Nút CHƠI THỬ.
- Nút LƯU NHÂN VẬT.
- Nút ÁP DỤNG CHO SỰ KIỆN.
- Nút KHÔI PHỤC MẶC ĐỊNH.

Cho phép xem trước nhân vật bật lên, thu xuống, nghiêng và phản ứng khi đấm trúng mà không cần mở camera.

Chế độ xem trước không được ghi kết quả vào giải đấu chính thức.

## 56.10. Tối ưu hiệu năng – Camera First

Đây là yêu cầu ưu tiên tuyệt đối.

Việc thay đổi hình ảnh nhân vật không được làm chậm camera, tăng độ trễ, gây giật lag hoặc làm ứng dụng tự thoát.

Khi upload ảnh:

- Kiểm tra kích thước và định dạng.
- Tạo ảnh thumbnail.
- Tối ưu độ phân giải.
- Nén ảnh phù hợp.
- Tạo ảnh WebP có nền trong suốt nếu cần.
- Lưu ảnh đã tối ưu.
- Giữ ảnh gốc để chỉnh sửa sau này.

Ưu tiên kích thước tài nguyên khoảng 512 × 512 hoặc 768 × 768 pixel tùy nhu cầu hiển thị thực tế.

Hướng tới dung lượng khoảng 80–150 KB cho mỗi sprite nhân vật nếu vẫn bảo đảm chất lượng.

Không sử dụng trực tiếp ảnh chụp dung lượng hàng chục MB trong gameplay.

Tất cả nhân vật được sử dụng trong sự kiện phải được preload và decode trước khi bắt đầu chơi.

Không được:

- Tải ảnh mới khi nhân vật xuất hiện.
- Xử lý tách nền trong vòng lặp gameplay.
- Chạy AI ghép mặt trong mỗi frame.
- Giải mã lại hình ảnh liên tục.
- Tạo canvas mới cho mỗi nhân vật xuất hiện.
- Gửi ảnh lên máy chủ để xử lý mỗi lần chơi.
- Để việc thay ảnh làm ảnh hưởng tốc độ nhận diện hai tay.

Nếu cần, tự động giảm chất lượng hiệu ứng trang trí để ưu tiên camera.

## 56.11. Hoạt động offline và PWA

Tất cả hình ảnh nhân vật đã được chuẩn bị phải hoạt động offline.

Khi người chơi lưu PUNCH CALM về màn hình chính của điện thoại hoặc iPad:

- Nhân vật tùy chỉnh vẫn được lưu.
- Không mất hình ảnh khi tắt Internet.
- Không yêu cầu tải lại ảnh.
- Không mất cấu hình hitbox.
- Không mất danh sách nhân vật.
- Không mất cấu hình gán nhân vật vào hộp.

Đưa tài nguyên nhân vật vào quy trình xác minh OFFLINE READY.

Không báo sẵn sàng offline nếu còn thiếu ảnh nhân vật bắt buộc.

## 56.12. Lưu nhân vật theo từng sự kiện

Tích hợp Character Studio với Event Library và Theme Studio.

Mỗi sự kiện phải lưu riêng:

- Bộ nhân vật.
- Ảnh khuôn mặt.
- Hình ảnh gốc.
- Hình ảnh đã xử lý.
- Hitbox.
- Kích thước.
- Cấu hình lò xo.
- Nội dung chữ.
- Hộp được gán.
- Hiệu ứng.
- Phiên bản tài nguyên.

Ví dụ:

- Sự kiện A sử dụng năm chú hề mặc định.
- Sự kiện B sử dụng năm mascot doanh nghiệp.
- Sự kiện C sử dụng các khuôn mặt được cung cấp và cho phép sử dụng.
- Sự kiện D sử dụng các nhân vật Giáng sinh.

Không để thay đổi nhân vật ở sự kiện B làm ảnh hưởng sự kiện A.

Khi nhân bản sự kiện, cho phép sao chép toàn bộ bộ nhân vật nhưng không sao chép kết quả thi đấu.

Khi xuất backup, phải bao gồm hình ảnh và cấu hình hitbox cần thiết để khôi phục chính xác.

## 56.13. Quyền riêng tư và sử dụng hình ảnh

Chỉ sử dụng hình ảnh cá nhân được người sở hữu hoặc người có quyền cho phép.

Không tự động lấy hình ảnh từ Internet.

Không công khai ảnh cá nhân đã upload cho các sự kiện khác nếu chưa được cho phép.

Không sử dụng ảnh nhân vật để huấn luyện AI ngoài mục đích đã được đồng ý.

Không thu thập dữ liệu sinh trắc học không cần thiết.

Khuyến khích sử dụng ảnh tự nguyện, mascot hoặc nhân vật hư cấu để giữ tinh thần vui vẻ, tránh biến trò chơi thành công cụ xúc phạm hoặc bắt nạt người khác.

## 56.14. Các lỗi nghiêm trọng cần phòng ngừa

| Mã lỗi | Tình huống cần kiểm tra |
|---|---|
| CHARACTER-01 | Upload ảnh lớn làm treo ứng dụng |
| CHARACTER-02 | Thay ảnh làm camera chậm |
| CHARACTER-03 | Ảnh mất khi chơi offline |
| CHARACTER-04 | Ảnh có nền trắng không được xử lý |
| CHARACTER-05 | Khuôn mặt bị kéo giãn |
| CHARACTER-06 | Nhân vật bị lệch khỏi miệng hộp |
| CHARACTER-07 | Lò xo không kết nối đúng nhân vật |
| CHARACTER-08 | Nhân vật xuất hiện sai hộp |
| CHARACTER-09 | Hitbox không khớp hình ảnh |
| CHARACTER-10 | Chạm vùng nền trong suốt vẫn tính điểm |
| CHARACTER-11 | Chạm tóc hoặc trang phục vẫn tính điểm |
| CHARACTER-12 | Thu nhỏ ảnh nhưng không thu nhỏ hitbox |
| CHARACTER-13 | Xoay ảnh làm lệch hitbox |
| CHARACTER-14 | Chữ và nhân vật không đồng bộ |
| CHARACTER-15 | Nhân vật biến mất nhưng vẫn tính điểm |
| CHARACTER-16 | Nhân vật sự kiện này xuất hiện ở sự kiện khác |
| CHARACTER-17 | Xóa ảnh làm mất dữ liệu sự kiện cũ |
| CHARACTER-18 | Nhập backup bị thiếu ảnh |
| CHARACTER-19 | Chơi lại sử dụng nhầm nhân vật cũ |
| CHARACTER-20 | Thay nhân vật làm mất điểm |
| CHARACTER-21 | Nhiều nhân vật xuất hiện gây tụt FPS |
| CHARACTER-22 | Xử lý ảnh làm đứng camera |
| CHARACTER-23 | Ảnh không tương thích trên Safari |
| CHARACTER-24 | PWA mở lại nhưng mất nhân vật |
| CHARACTER-25 | Thay hitbox giữa giải đấu gây mất công bằng |

Bổ sung toàn bộ các trường hợp trên vào Bug Register và Regression Test.

## 56.15. Kiểm thử nghiệm thu

Thực hiện kiểm thử:

- Năm chú hề mặc định.
- Năm khuôn mặt khác nhau.
- Một khuôn mặt sử dụng cho cả năm hộp.
- Robot.
- Mascot.
- Ảnh nền trong suốt.
- Ảnh có nền cần tách.
- Ảnh dung lượng lớn.
- Ảnh có tỷ lệ ngang và dọc.
- Thay nhân vật liên tục.
- Nhận diện hai tay đeo găng bình thường.
- Chỉ tính điểm trong vùng hitbox hợp lệ.
- Tăng độ khó từ giây thứ 10.
- Điểm số lớn ở giữa màn hình.
- Combo 5, 8, 10 và các mốc cao hơn.
- Chơi offline.
- Mở từ biểu tượng PWA.
- Chơi trên iPhone, Android, iPad và laptop.
- Trình chiếu TV, LED và máy chiếu.
- Lưu trữ và mở lại sự kiện.
- Xuất và nhập backup.
- Vận hành liên tục.

So sánh FPS, độ trễ camera và mức sử dụng bộ nhớ trước và sau khi thay nhân vật.

Không chấp nhận tính năng thay nhân vật nếu làm giảm đáng kể hiệu năng nhận diện camera.

## 56.16. Yêu cầu cuối cùng

Giữ nguyên toàn bộ 55 phần yêu cầu trước đó.

Character Studio phải thực sự hoạt động, không chỉ có giao diện upload ảnh để minh họa.

Người quản trị chỉ cần chọn hoặc upload hình ảnh, chỉnh sửa, xác định vùng tính điểm, gán vào hộp và lưu là có thể sử dụng ngay trong game.

Không cần chỉnh sửa mã nguồn.

Ưu tiên tuyệt đối:

CAMERA FIRST – PERFORMANCE FIRST – ACCURACY FIRST.

Phải sửa trực tiếp mã nguồn, kiểm thử và báo cáo kết quả thực tế trước khi xác nhận hoàn thành.