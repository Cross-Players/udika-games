# PUNCH CALM — CÁC YÊU CẦU MÂU THUẪN

Không âm thầm bỏ yêu cầu nào. Mỗi mục gồm:
- Hai yêu cầu xung đột.
- Phương án tôi đề xuất (đang dùng làm mặc định khi code).
- Việc cần UDIKA quyết định (nếu có).

| ID | Yêu cầu A | Yêu cầu B | Phương án đề xuất (mặc định đang áp dụng) | Cần UDIKA quyết? |
|---|---|---|---|---|
| C1 | Master Audit / Quick Play: "không yêu cầu QR để bắt đầu lượt chơi" | Phần 57: màn hình quét QR để vào phòng | QR **chỉ** dùng để vào phòng Online Arena. Quick Play và Offline Arena không bao giờ cần QR. | Không |
| C2 | Phần 61: Nhập tên → bắt đầu | Quick Play 5 s: tên tuỳ chọn, mặc định "Võ sĩ 001" | Tên **tuỳ chọn** ở Quick Play. Giải đấu có thể bật "bắt buộc nhập tên" theo cấu hình giải. | Không |
| C3 | Power-up: SUPER PUNCH "tăng sức mạnh x4" | Phải tách 3 hệ số (sát thương / điểm / giá trị thưởng) | SUPER PUNCH có hệ số riêng, áp cho **sát thương và điểm** (cấu hình được), **không bao giờ** nhân giá trị thưởng. GOLD x2/x3 là vật phẩm riêng, chỉ nhân giá trị thưởng. | Không |
| C4 | Prompt "Salary Hunt": thu tiền là tính năng phụ trong Bag / Smash | Prompt sau: Salary Hunter là **chế độ 6 độc lập** | Làm **cả hai**, như Master Audit mục V: (A) Salary Hunter là chế độ riêng; (B) Reward Drop là tính năng tuỳ chọn trong Bag / Smash / Boss. Hai thứ dùng chung một Reward System. | Không |
| C5 | Clown: "không tính tóc, quần áo" | Phần 56: quản trị viên tự vẽ hitbox (có thể vẽ trùm tóc) | Mặc định hitbox chỉ vùng mặt. Hitbox Editor chỉ dành cho quản trị. Sẽ thêm cảnh báo khi hitbox vượt vùng mặt mặc định. | Không |
| C6 | "Phân quyền phải kiểm tra ở Backend, không chỉ ẩn nút" | Offline-first: chơi và **chỉnh sự kiện** khi không có Internet, không đăng nhập | **Online:** máy chủ là nguồn quyền duy nhất, mọi thao tác kiểm quyền ở API. **Offline:** máy trạm nhận *gói sự kiện đã xuất bản* (chỉ đọc). Chỉnh sửa trên máy chỉ có ở "chế độ thiết bị riêng", khoá bằng PIN — ghi rõ PIN **không phải** bảo mật. Phân quyền nhiều cấp thật sự **chỉ có khi online**. | **Có**: UDIKA có chấp nhận "offline = 1 chủ máy + PIN" không? Hay cần giấy phép chủ sàn ký số (Phần 59)? |
| C7 | Phần 57: hồ sơ võ sĩ có đăng nhập | Player: không cần đăng nhập | Hồ sơ võ sĩ là **tuỳ chọn**, chỉ cho Online Arena. | Không |
| C8 | Không phụ thuộc ngón tay (găng) | Có tuỳ chọn "Hand — tay trần, theo khớp ngón" | Giữ Hand cho chơi tại nhà / tay trần. **Cấm** dùng ở chế độ trạm và thi chính thức, vì chế độ này không có khoá người chơi. | Không |
| C9 | Phần 56: thay khuôn mặt bằng ảnh người (có sự cho phép) | Boss Fight / Master Audit: "không dùng hình ảnh người thật làm mục tiêu đấm" | Boss: chỉ dùng hình minh hoạ (robot / quái vật / blob) hoặc ảnh tải lên **kèm xác nhận "không phải ảnh người thật"**. Clown: giữ tính năng Phần 56, nhưng đây là mâu thuẫn chính sách. | **Có**: có tắt tính năng ghép mặt người thật ở Punch Clown cho bản thương mại không? |
| C10 | Phần 54 (độ trễ thấp) | — | **File bị cắt** ở dòng 118. Phần sau chưa nhận. | **Có**: gửi lại Phần 54 đầy đủ |
| C11 | Phần 60 | — | Chưa từng nhận. | **Có**: Phần 60 có tồn tại không? |
| C12 | Xếp hạng Clown: điểm → số trúng → chính xác | Salary Hunter: thưởng → số vật phẩm → xong sớm hơn. Phần 57: best / avg / sum | Luật xếp hạng là **cấu hình của từng thử thách / giải**, lưu kèm kết quả. Hai giải tách biệt: "Võ sĩ mạnh nhất" (điểm) và "Thợ săn lương thưởng" (thưởng). | Không |
| C13 | "Không lưu video" | Công cụ đo độ chính xác cần video gắn nhãn | Công cụ chỉ chạy trên máy kỹ thuật viên, bấm ghi chủ động, không bao giờ chạy trong sự kiện, không tải lên đâu. | Không |
| C14 | Nội dung không dùng chung giữa doanh nghiệp | Câu "keep calm" tải từ một Google Sheet chung | Câu chung chỉ dùng cho **Chơi tự do**. Sự kiện / thử thách dùng nội dung riêng của mình. | Không |
| C15 | "Mỗi chế độ có HP 1.000 / 2.000" (Smash) | Boxing Bag "số lần đấm" | Thống nhất một mô hình: **HP + sát thương cơ bản** cho mọi mục tiêu phá được. "Số cú" = ⌈HP / (sát thương × hệ số)⌉, Builder hiện sẵn con số này. | Không |
