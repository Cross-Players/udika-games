# NOTES – trạng thái dự án (đọc file này đầu mỗi phiên làm việc)

## Đã xong (bước 1–5)
- Vite + TypeScript thuần, Canvas 2D, không framework. MediaPipe tải lười (chỉ khi chọn chơi bằng camera).
- Game: 3 hộp, 3 đối thủ (mỗi hộp một người: tên, ảnh, màu tóc, giọng riêng), nhanh dần mỗi cú trúng.
- Camera: `input/cameraInput.ts` (MediaPipe HandLandmarker, GPU→CPU), `input/punchDetector.ts`
  (tốc độ tay hoặc tay to lên nhanh), con trỏ 🥊 cho từng tay, khung xem trước camera ở góc, chọn camera (iPhone Continuity).
- Chọn camera ở màn hình đầu và lúc tạm dừng, ưu tiên iPhone, nhớ lựa chọn (`punchcalm.camera`). `npm run dev:https` để thử trên Safari iPhone.
- Tiếng kêu tự ghi: ⚙️ → 🎙️ (3 tiếng/đối thủ, tối đa 2 giây, hoặc 📁 chọn file ≤1 MB), lưu IndexedDB, tự cắt khoảng lặng + chuẩn hoá âm lượng (`audio/recorder.ts`, `audio/customVoices.ts`, `ui/voiceSlots.ts`).
- Âm thanh: tiếng bốp + "ứ, á, ựa, hự" tổng hợp formant theo thanh điệu (`audio/voice.ts`), tắt được trong ⚙️.
- Cài đặt: 3 đối thủ, độ nhạy (thấp/vừa/cao), bật/tắt tiếng kêu. Lưu localStorage.
- Trang /feedback.html → Apps Script → Google Sheet + email. QR Vietcombank 25.000đ.
- Deploy: Cloudflare Pages (`npm run build` → `dist`), `public/_headers` cache.

## Cập nhật 13/11
- 1 tiếng kêu tự ghi mỗi đối thủ, ghi PCM thô (ScriptProcessor) → lưu IndexedDB store `voicesPcm` (sửa lỗi tiếng ghi không phát do codec/AudioContext).
- Đối thủ mặc định: Deadline, Sếp hãm, Hết tiền (tên mặc định cũ tự đổi).
- Câu nhắc: ô tự nhập trong ⚙️ (phẩy/xuống dòng) → Google Sheet tab Quotes (qua Apps Script `?action=quotes`, cache localStorage) → mặc định.
  Sheet: https://docs.google.com/spreadsheets/d/1qBQcF26tWR6gmva2ub9dDsQL6pZleyTnJLJRdem2270/edit
- Cấp độ theo điểm 100/300/600/900 (`LEVELS` trong config), toast "Lên cấp".
- Toast gợi ý mỗi 10–30 giây khi chơi (`ui/tips.ts`), bấm để mở cài đặt/feedback.

## Chưa kiểm tra được trong môi trường của Claude
- Nhận diện tay thật (không có camera/mạng tới Google ở đó). Đã test bộ nhận diện cú đấm bằng dữ liệu giả.
  → Cần thử trên máy thật, chỉnh `PUNCH` trong config nếu nhạy/khó quá.

## Ý tưởng tiếp
- Option B: `input/wsInput.ts` + app iPhone gửi PunchEvent qua WebSocket (VPS gdata làm relay).
- Chế độ tính giờ 60 giây, bảng xếp hạng.

## Quy ước
- Mọi hằng số trong src/config.ts. Game chỉ nhận PunchEvent qua InputSource.

## Cập nhật 27/11
- 5 hộp / 5 đối thủ (thêm "Họp hành", "Tắc đường"), mỗi đối thủ một màu (`ENEMY_COLORS`).
- Bố trí: màn rộng 1 hàng 5 hộp; màn hẹp (điện thoại dọc) 2 hàng so le 3 trước + 2 sau (`BoxManager.layout`). Chỉ số hộp đánh trái → phải.
- Tên đối thủ hiện trên mặt hộp (thay dấu "?") khi đầu bật ra, tự thu nhỏ / xuống 2 dòng cho vừa; bỏ nhãn tên trên đầu.
- Vẽ lại chú hề: tóc xoăn, mũ chóp, mắt có lòng trắng, má hồng, mũi bóng, miệng cười; bị đấm thì mắt xoắn ốc + miệng chữ O.

## Cập nhật 27/11 (tối) — chú hề bằng ảnh
- 5 ảnh chú hề (public/img/clowns/clown-1..5.webp, nền trong suốt, đã cắt bỏ lò xo), mỗi hộp một ảnh. Toạ độ mặt trong `CLOWN_SPRITES` (config.ts) để mặt khớp vùng trúng đòn; `FACE_IN_HEAD` chỉnh độ to.
- Ảnh đối thủ tự chọn được dán lên mặt chú hề (giữ mũ + tóc). Ảnh chưa tải xong thì dùng chú hề vẽ bằng code.
- Lò xo kim loại xoắn 3D vẽ bằng code (renderer.drawSpring), gắn dưới cổ áo.
- Trúng đòn: đầu bẹp-nảy, lắc, 5 ngôi sao viền trắng xoay quanh vành mũ (drawDizzyStars). hitMs 450 → 700 ms cho thấy rõ.
- Màu dải nắp hộp theo màu áo: đỏ, xanh dương, vàng, xanh lá, tím.

## Cập nhật 27/11 (khuya) — hộp theo mẫu thiết kế
- Hộp vẽ lại theo ảnh mẫu: thân vàng bóng có khối, vành màu đối thủ với bóng đèn + ngôi sao, miệng hộp tối lộ phía trên,
  khung tên tối viền màu luôn hiện ("?" khi trống, tên khi đầu bật ra), hoa văn sao ở đáy.
- Nền tím toả sáng giữa màn hình, sàn và vầng sáng cam dưới chân mỗi hộp (renderer.drawBackground).
- Hộp cao hơn: BOX_ASPECT = 0.92 (trước 0.8) trong BoxManager.
