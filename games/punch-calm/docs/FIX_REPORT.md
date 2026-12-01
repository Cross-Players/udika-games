# FIX REPORT — giai đoạn 1, 2, 5 (27/11/2026)

## Đã thay đổi
- **Đồng hồ ván** (`engine/clock.ts`): theo thời gian thực, không cộng delta; tạm dừng/treo máy không tính.
- **5 hộp chạy độc lập** (`game/Target.ts`, `game/BoxManager.ts`): state machine từng hộp, 1–3 chú cùng lúc, mã lần bật duy nhất,
  không bật chú mới khi còn < 0,9 giây; chữ trên hộp đọc cùng trạng thái với chú hề.
- **5 cấp độ theo %** + Easy/Medium/Hard (`engine/difficulty.ts`, `config.ts → LEVEL_PLAN, DIFFICULTY`), chuyển dần trong cấp.
- **Thời lượng tuỳ chọn** 30/60/90/120/180 giây hoặc 10–600 giây; kỷ lục lưu riêng theo thời lượng.
- **Tính điểm một nguồn** (`engine/score.ts`): punch ID, target ID, khoá điểm khi không chơi; thống kê trúng/trượt/huỷ, tay trái/phải,
  combo cao nhất, độ chính xác, tỉ lệ hoàn thành, thời gian phản hồi (có ghi rõ gồm độ trễ camera/AI/màn hình).
- **Quyết định cú đấm** (`game/resolvePunch.ts`): tính tại thời điểm khung hình, va chạm quét, một cú một chú, cú trùng không tính trượt.
- **Nhận diện cú đấm** (`input/punchDetector.ts`): cooldown 170 ms, chu kỳ đấm–thu, giữ lịch sử khi mất dấu ngắn.
- **Camera** (`input/cameraInput.ts`): xin quyền + tải AI song song, model dùng chung cả phiên, watchdog theo khung hình thật,
  mở lại stream khi "live nhưng đứng", giới hạn 5 lần, báo trạng thái cho game.
- **AI model** (`input/handTracker.ts`): bỏ HEAD request, timeout 30 giây, bản sự kiện không dùng CDN.
- **Không tự reload trang** khi lỗi tải module.
- **Giao diện**: đếm ngược 3-2-1; băng "đang khôi phục camera"; màn hình kết quả có thống kê; cài đặt thời lượng + độ khó;
  phím Space (tạm dừng/tiếp tục), F (toàn màn hình), M (âm thanh), Esc/P (tạm dừng).
- **Nội dung mặc định**: DEADLINE, KPI, ÁP LỰC, HỌP HÀNH, TĂNG CA (người chơi chưa đổi tên thì tự chuyển).
- **Kiểm thử**: `npm test` — 31 test.

## Cần người dùng quyết định / cung cấp
1. **Ảnh chú hề**: đặc tả yêu cầu Xanh dương = nháy mắt, Vàng = cười rạng rỡ. Bộ ảnh hiện có: ảnh áo xanh là mặt ngạc nhiên,
   ảnh nháy mắt có cổ áo vàng. Cần 1 ảnh mới "cười rạng rỡ" cho hộp vàng (hoặc đồng ý gán lại).
2. **Găng tay**: cần chuyển sang nhận diện tư thế cơ thể (Pose). Cần buổi thử với găng thật để nghiệm thu.
3. **Vẫy tay ngang có tính là đấm không** (C-02).

## Thứ tự các giai đoạn tiếp theo
3 Motion Engine (Pose Landmarker, Worker, khoá người chơi chính, hiệu chỉnh) → 4 Offline Engine + lưu trữ IndexedDB
(nền cho Event Library) → 6 UI/Stage Mode → 7 Championship + Event Library (Phần 45) → 8 Award Ceremony → 9 Production QA.
