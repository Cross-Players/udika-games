# Báo cáo đợt 1 — PUNCH CALM 0.9.0-rc.1 (Release Candidate, CHƯA phải bản thương mại)

Ngày 30/11/2026 · Checkpoint trước khi sửa: tag git `checkpoint-v0.8.9-pre-rc` · Bản này: tag `v0.9.0-rc.1`

## Môi trường kiểm thử (giới hạn thật)
- Máy làm việc Linux trên đám mây, Chromium headless (Playwright). **Không có camera vật lý, không có GPU thật, không có Windows/macOS/iOS/Android/Safari/Firefox.**
- Mạng bị chặn: **không cài được `@mediapipe/tasks-vision`, không tải được mô hình AI, không chạy được Vite build.**
- Vì vậy mọi hạng mục camera thật / AI thật / build production thật = **BLOCKED** hoặc **NOT TESTED**. Không có số liệu FPS camera, độ trễ, tỉ lệ nhận diện nào được đo — không ghi số giả.

## Bảng lỗi đợt 1

| Mã | Hạng mục | Mức | Hiện trạng trước sửa (đã tái hiện) | Nguyên nhân | Phương án | File | Kết quả kiểm thử | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| RC1-P0-01 | Gói "bản dựng sẵn" / link thử: camera | P0 | Bấm CHƠI NGAY → lỗi `Failed to resolve module specifier "@mediapipe/tasks-vision"`, camera không chạy | Bản dựng sẵn biên dịch bằng tsc (không bundler) nên còn bare import | Bản xem thử: trỏ import tới bản ESM chính thức (chỉ chạy khi có mạng); build-demo tự dừng nếu còn bare import. Bản sự kiện: dùng Vite (đóng gói thật) + bộ kiểm tra `package:event` | build-demo.sh, scripts/package-event.mjs | Không còn bare import (grep). Tải CDN thực tế: BLOCKED (sandbox không ra mạng) | PASS (import) / BLOCKED (camera chạy thật) |
| RC1-P0-02 | Báo lỗi camera/AI | P0 | Lỗi bị ghi vào dòng chữ ở y=1697px trên màn 900px → người chơi không thấy gì | `#status` nằm dưới màn chọn trò | Hộp báo lỗi giữa màn hình + hướng dẫn + nút Thử lại / Chơi bằng chạm / Tải lại trang | ui/errorDialog.ts, main.ts, style.css | Camera giả lập Chromium + AI không tải được → hộp hiện giữa màn, nút hoạt động (ảnh camfail.png) | PASS |
| RC1-P0-03 | Thông báo sai nguyên nhân | P0 | Mất mạng/không tải được AI → báo "Ứng dụng vừa có bản mới" | Lỗi import động bị xếp chung loại "bản mới" | Thông báo nêu cả hai khả năng + phân biệt khi máy offline | main.ts, i18n | Tái hiện lại → thông báo đúng | PASS |
| RC1-P0-04 | Quyền riêng tư camera | P0 | Camera vẫn BẬT khi đã về menu / khi khởi động lỗi; không có đèn báo | `stop()` chỉ dừng nhận diện, không tắt luồng video | `releaseStream()`: tắt camera khi về trang chủ, khi lỗi, khi ở menu/kết quả >90 s; giữ mô hình AI (không tải lại); đèn "● CAMERA ĐANG BẬT" | cameraInput.ts, main.ts | Đèn báo bật/tắt đúng trong kịch bản lỗi (ảnh). Camera thật: NOT TESTED | PASS (logic) / NOT TESTED (thiết bị) |
| RC1-P0-05 | Đóng gói offline cho nhân viên | P0 | Không có quy trình: zip chỉ có bản xem thử phụ thuộc mạng | — | `npm run package:event`: build + **kiểm tra bắt buộc** WASM, 2 mô hình, phông, âm thanh, không bare import + CHECKSUMS; bộ khởi động bấm đúp Windows (PowerShell, không cài thêm) / macOS (python3) | scripts/package-event.mjs, launcher/*, docs/HUONG_DAN_VAN_HANH_SU_KIEN.md | Bộ kiểm tra TỪ CHỐI đúng gói thiếu AI; nhánh thành công chạy với bộ file giả lập (chỉ để test bộ đóng gói); launcher macOS/Linux phục vụ đúng MIME wasm/task/woff/mp3, chặn ../ | PASS (packager, launcher mac/Linux) / NOT TESTED (launcher Windows, gói thật với AI thật) |
| RC1-P1-01 | Thống kê "Đấm trúng" sau hết giờ | P1 | `tally()` không kiểm tra khoá điểm | Thiếu điều kiện | Khoá → không ghi | engine/score.ts | Test RC1-02 | PASS |
| RC1-P1-02 | Song ngữ | P1 | Bản tiếng Anh hiện "LEVEL 1 · KHỞI ĐỘNG" | Tên cấp mặc định chỉ có tiếng Việt | Tên mặc định dịch theo ngôn ngữ; tên sự kiện tự đặt giữ nguyên | main.ts | Ảnh EN: "LEVEL 1 · WARM UP" | PASS |
| RC1-P1-03 | Hiệu ứng combo che vùng chơi | P1 | "SUPER COMBO!" ~15% chiều cao, đè điểm yếu Boss / bao cát | Cỡ & vị trí băng thông báo | Cỡ ≤ 8,5% vùng chơi; dải trên vùng chơi, Boss: dưới chân | modes/fx.ts, Game.ts | Ảnh Boss + bao cát sau sửa: không che mục tiêu | PASS |
| RC1-P2-01 | Mô tả thẻ chọn trò bị cắt "…" | P2 | Mô tả 2 dòng, tiếng Anh mất chữ | line-clamp 2 | 3 dòng | style.css | Ảnh menu | PASS |
| RC1-P2-02 | Vật phẩm đè thanh máu bao cát | P2 | Thấy trong ảnh E2E | Vị trí rơi vật phẩm không tránh thanh HP | — | modes/rewards.ts | — | FAIL (chưa sửa) |
| RC1-P2-03 | `/api/plays` 404 khi không có máy chủ | P2 | Ghi lỗi console mỗi lần mở | Gọi API đếm lượt khi chưa triển khai server | — | main.ts | — | FAIL (chưa sửa, vô hại) |

## Kết quả kiểm thử đã chạy thật
- **Unit test**: 169/169 PASS (164 cũ + 5 mới RC1-01…05).
- **E2E (Chromium headless, chạm/chuột)**: 7 trò × 2 phiên bản × 2 ngôn ngữ = 28/28 lượt ghi điểm, 0 lỗi JS, không lộ mã dịch.
- **Vòng đời**: bấm chơi 2 lần liền → 1 vòng lặp (đồng hồ 2,01 s/2 s, 60 rAF/s); 15 lần tạm dừng/tiếp tục liên tục → không lỗi; 30 vòng chơi → về trang chủ → timer 4→4, heap 3→5 MB, listener window/document không tăng.
- **Font**: Montserrat 5 độ đậm tải thành công, chuỗi nhiều dấu hiển thị đúng trong ảnh (VI). Chưa kiểm trên Windows/macOS thật.

## Chưa kiểm thử / bị chặn (BLOCKED / NOT TESTED)
Camera vật lý (tay trái/phải/hai tay, găng, ánh sáng, nhiều người, rút camera, khoá màn hình, xoay máy) · AI thật · Vite build production · launcher Windows · Safari/Firefox/iOS/Android/TV/LED · 3840/2560/1024/768/360 px (mới chụp 1920, 1600, 1366, 390) · stress 100 lượt có camera & 8 giờ · FPS/độ trễ/tỉ lệ nhận diện · bảo mật trên server thật.

## Kết luận
**Chưa đạt tiêu chí nghiệm thu thương mại** — tên phát hành đúng là `0.9.0-rc.1`. Bước bắt buộc tiếp theo cần máy thật: chạy `npm run package:event` trên máy có mạng, rồi nghiệm thu camera theo mục 19.6 trên thiết bị sự kiện.
