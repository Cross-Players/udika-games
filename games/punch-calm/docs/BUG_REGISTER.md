# BUG REGISTER — PUNCH CALM

Cập nhật: 28/11/2026 (v0.4.0) · Đã làm: giai đoạn 1, 2 (mã nguồn), 4 (PWA), 5; White Label + Theme Studio; Phần 47, 48, 50, 51, 52, 53, 54 (phần làm được không cần camera), 55; Gen Z UI.

**Phân loại nguồn gốc:** `REPRO` = đã tái hiện · `CODE` = phát hiện khi đọc mã · `RISK` = rủi ro tiềm ẩn · `TODO` = chức năng chưa triển khai.
**Trạng thái:** OPEN · IN PROGRESS · FIXED · VERIFIED · BLOCKED · REOPENED.
`VERIFIED (unit)` = đã có kiểm thử tự động cho phần logic (xem `tests/`). Mọi thứ phụ thuộc camera, găng tay, TV/LED,
mạng thật đều **NOT YET VERIFIED** cho tới khi thử trên thiết bị vật lý.

> Môi trường phát triển của phiên này KHÔNG có mạng: chưa chạy được `npm install`, `npm run build`, chưa tải được model
> MediaPipe, không có camera. Kiểm tra đã làm: TypeScript (`tsc --noEmit`, chỉ còn lỗi thiếu thư viện chưa cài),
> 84 kiểm thử tự động (`npm test`), chơi tự động bằng chuột/chạm trên Chromium headless (5 cỡ màn hình), kiểm thử PWA offline / cập nhật trên Chromium.

## A. Các vấn đề đã nêu trong yêu cầu — kết quả rà soát

| ID | Mức | Nguồn | Vấn đề | File | Trạng thái | Ghi chú / phương án |
|---|---|---|---|---|---|---|
| A-01 | P1 | CODE | Camera mở xong mới tải AI (tuần tự) | input/cameraInput.ts | FIXED · NOT YET VERIFIED | Tải model và xin quyền camera chạy song song. Hiện trạng thái riêng: "chờ cho phép camera" ≠ "đang khởi động AI". |
| A-02 | P0 | CODE | Model AI có thể tải từ CDN ngoài | input/handTracker.ts, scripts/prepare-assets.mjs | FIXED (bản sự kiện) · NOT YET VERIFIED | `npm run build:event` (VITE_EVENT_BUILD=1): chỉ dùng file tự host, thiếu model → build dừng / app báo lỗi rõ, không âm thầm dùng CDN. Bản web thường vẫn cho phép CDN dự phòng. |
| A-03 | P2 | CODE | HEAD request kiểm tra model | input/handTracker.ts | FIXED | Bỏ HEAD; tải thẳng, lỗi thì sang nguồn tiếp theo. |
| A-04 | P0 | CODE | Tải model không có timeout (loading vô hạn) | input/handTracker.ts, cameraInput.ts | FIXED · NOT YET VERIFIED | Timeout 30 giây → báo lỗi tiếng Việt, bấm lại nút camera để thử lại (lần thử sau tải lại từ đầu). |
| A-05 | P1 | CODE | Build vẫn qua khi tải model lỗi | scripts/prepare-assets.mjs | FIXED (bản sự kiện) | Bản sự kiện `exit(1)`; bản web giữ cảnh báo. |
| A-06 | P1 | CODE | `detectForVideo` chạy đồng bộ trên luồng chính | input/cameraInput.ts | OPEN | Cần đo trên máy thật trước; chuyển sang Web Worker ở giai đoạn 3 (Motion Engine). |
| A-07 | P0 | CODE | `location.reload()` khi lỗi tải module | main.ts, telemetry/errorLog.ts | FIXED | Không còn tự tải lại trang. Báo người dùng tự F5 khi chưa vào ván. (`reloadOnce` vẫn còn trong errorLog nhưng không được gọi.) |
| A-08 | P0 | CODE | Camera báo "live" nhưng đứng hình → không mở lại stream | input/cameraInput.ts | FIXED · NOT YET VERIFIED | Watchdog dựa trên khung hình thật (`video.currentTime` thay đổi), không chỉ `track.readyState`. Lần 1: play lại; từ lần 2: mở lại hẳn stream. Tối đa 5 lần rồi báo "failed". |
| A-09 | P1 | CODE | Cooldown cú đấm 320 ms | config.ts, input/punchDetector.ts | FIXED · VERIFIED (unit) | 170 ms + chu kỳ "đấm ra – thu về" (rearm) chống đếm trùng. Test: đấm liên tục ~4 cú/giây đếm đủ; một cú dài chỉ 1. Cần chỉnh lại trên camera thật. |
| A-10 | P2 | CODE | Cửa sổ phân tích 120 ms | config.ts | OPEN (giữ nguyên) | Chưa có dữ liệu camera thật để đổi. Đưa vào benchmark giai đoạn 3. |
| A-11 | P1 | CODE | Lịch sử chuyển động bị xoá ngay khi mất dấu tay 1 khung | input/punchDetector.ts | FIXED · VERIFIED (unit) | Giữ lịch sử khi mất dấu < 200 ms; lâu hơn thì bỏ, không nối quỹ đạo. |
| A-12 | P0 | CODE | Phụ thuộc Hand Landmarker — **găng tay kín rất có thể không nhận** | input/handTracker.ts | OPEN · NOT YET VERIFIED | Hand Landmarker cần thấy ngón tay. Hướng xử lý: Pose Landmarker (cổ tay/khuỷu/vai) làm nguồn chính — giai đoạn 3. **Chưa thể khẳng định hỗ trợ găng.** |
| A-13 | P0 | CODE | Đồng hồ kẹp delta 100 ms → ván dài ra khi FPS thấp | game/Game.ts → engine/clock.ts | FIXED · VERIFIED (unit) | Đồng hồ theo thời gian thực; test 1,7–60 FPS đều đúng 60 giây. Khoảng treo > 1 giây (khoá màn hình) không bị tính. |
| A-14 | P1 | CODE | Thời lượng cố định 60 giây | config.ts, ui/settings.ts | FIXED · VERIFIED (unit) | 30/60/90/120/180 giây hoặc tự nhập 10–600. Lưu cho lần sau. Kỷ lục lưu riêng theo thời lượng. |
| A-15 | P1 | CODE | Chỉ một chú hề tại một thời điểm | game/BoxManager.ts, game/Target.ts | FIXED · VERIFIED (unit) | Mỗi hộp một state machine riêng; 1–3 chú cùng lúc theo cấp. |
| A-16 | P0 | TODO | Offline chưa đầy đủ (PWA, Service Worker, Offline Ready) | — | OPEN | Giai đoạn 4. Hiện trạng: cần mạng lần đầu; Google Sheet câu nhắc/telemetry không chặn gameplay khi mất mạng. |
| A-17 | P1 | TODO | Thi đấu nhiều người chưa có | — | OPEN | Giai đoạn 7. |

## B. P0-01 … P0-60 (danh mục bắt buộc kiểm tra)

| ID | Tình huống | Trạng thái | Ghi chú |
|---|---|---|---|
| P0-01 | Không mở được ứng dụng | NOT YET VERIFIED | Chưa build được trong môi trường này. |
| P0-02 | Loading vô thời hạn | FIXED · NOT YET VERIFIED | A-04. |
| P0-03 | Tự thoát sau vài giây | NOT YET VERIFIED | Chưa tái hiện được (cần thiết bị). Đã loại bỏ nguyên nhân mã nguồn duy nhất tìm thấy: reload (A-07). |
| P0-04 | Tự reload giữa ván | FIXED | A-07. |
| P0-05 | Camera không khởi động | NOT YET VERIFIED | Thông báo lỗi tiếng Việt theo từng nguyên nhân đã có sẵn. |
| P0-06/07 | Camera đen / đứng / live nhưng không có khung | FIXED · NOT YET VERIFIED | A-08. |
| P0-08 | AI khởi tạo thất bại | FIXED · NOT YET VERIFIED | Thử GPU → CPU, tự host → CDN (bản web). Lỗi rõ ràng + thử lại. |
| P0-09 | Camera và AI khởi tạo nhiều lần | FIXED · NOT YET VERIFIED | Model dùng chung cả phiên; đổi camera/chơi lại không tải lại model. `start()` chặn bấm liên tục. |
| P0-10 | Không nhận hai tay đeo găng | OPEN | A-12. |
| P0-11 | Đấm nhanh bị bỏ sót | FIXED (logic) · VERIFIED (unit) | Va chạm quét theo quỹ đạo giữa 2 khung hình; cooldown 170 ms. Cần đo trên camera thật. |
| P0-12 | Độ trễ tích lũy do hàng đợi khung | Không có lỗi | Đã kiểm: chỉ xử lý khung mới nhất (`requestVideoFrameCallback`, bỏ khung trùng `currentTime`), không có hàng đợi. |
| P0-13 | Đấm trúng không tính | FIXED (logic) · VERIFIED (unit) | Vị trí đầu tính tại thời điểm khung hình chứa cú đấm, không phải lúc xử lý. |
| P0-14 | Đấm trượt vẫn tính | VERIFIED (unit) | |
| P0-15 | Một cú tính nhiều lần | FIXED · VERIFIED (unit) | Punch ID duy nhất + bộ nhớ ID đã xử lý. |
| P0-16 | Hai tay cộng trùng một mục tiêu | FIXED · VERIFIED (unit) | Target instance ID chỉ tính 1 lần; cú thứ hai = "trùng" (không trượt, không điểm). |
| P0-17 | Ghi điểm khi chưa xuất hiện | FIXED · VERIFIED (unit) | Chỉ tính từ nửa chặng bật lên. |
| P0-18 | Ghi điểm khi đã biến mất | FIXED · VERIFIED (unit) | |
| P0-19 | Ghi điểm sau hết giờ | FIXED · VERIFIED (unit) | Khoá điểm trước khi huỷ chú hề ở giây cuối. |
| P0-20 | Nhận nhầm người phía sau | OPEN | Cần khoá người chơi chính (giai đoạn 3, Pose). |
| P0-21 | Hitbox lệch vị trí hiển thị | VERIFIED (unit, logic) | Renderer và va chạm dùng chung một hàm hình học (`BoxManager.geometry`). Lệch do camera/gương: NOT YET VERIFIED. |
| P0-22 | Camera lỗi nhưng đồng hồ vẫn chạy | FIXED · NOT YET VERIFIED | Trạng thái `recovering`: dừng đồng hồ, khoá điểm, giữ điểm/cấp; ổn lại thì đếm ngược 3 giây rồi chơi tiếp. |
| P0-23 | FPS thấp làm sai thời lượng | FIXED · VERIFIED (unit) | A-13. |
| P0-24 | Chuyển Level mất điểm | VERIFIED (unit) | Lên cấp chỉ đổi thông số sinh mục tiêu. |
| P0-25 | Tạm dừng mất trạng thái | FIXED | Tạm dừng giữ điểm/combo/cấp; chú hề đang hiện bị huỷ (không tính trượt, không vào mẫu số). |
| P0-26 | Mất Internet làm ngừng game | Một phần | Gameplay không gọi mạng; nhưng lần đầu cần tải model. Đầy đủ ở giai đoạn 4. |
| P0-27/28/29 | Offline Ready / cache / cập nhật phiên bản | OPEN | Giai đoạn 4. |
| P0-30 | Chơi lại tạo thêm game loop | VERIFIED (code) | Một `requestAnimationFrame` duy nhất (`ensureLoop`), `start()` chặn gọi chồng. |
| P0-31 | Rò rỉ bộ nhớ | OPEN | Cần soak test 8 giờ trên thiết bị. Đã giới hạn số hiệu ứng "BỐP" (24). |
| P0-32/33 | Xoay màn hình / thoát fullscreen làm mất ván | Một phần | Resize không reset ván (bố cục tính lại). Chưa tạm dừng để hiệu chỉnh lại khi đổi màn hình. |
| P0-34…P0-55 | Lưu kết quả, giải đấu, nhiều trạm, xếp hạng, vinh danh, quản trị | OPEN | Giai đoạn 4, 7, 8. Hiện chỉ lưu kỷ lục cá nhân trong localStorage. |
| P0-56 | Camera truyền hình ra ngoài | Không có lỗi | Đã kiểm: không gửi khung hình đi đâu; telemetry không chứa ảnh. |
| P0-57/58 | Dừng khẩn cấp | OPEN | Giai đoạn 6/7 (trang quản trị). |
| P0-59 | Kết quả cũ làm thay đổi ván mới | FIXED · VERIFIED (unit, logic) | Bỏ cú đấm xảy ra trước lúc bắt đầu/chơi tiếp, hoặc kết quả AI cũ > 250 ms. Mỗi lần bật chú hề có mã mới. |
| P0-60 | Kết quả sai vẫn báo hợp lệ | OPEN | Cần trạng thái hợp lệ/không hợp lệ cho lượt thi đấu (giai đoạn 7). |

## C. Phát hiện thêm khi rà soát

| ID | Mức | Nguồn | Vấn đề | Trạng thái |
|---|---|---|---|---|
| C-01 | P1 | CODE | Nhãn trái/phải của MediaPipe có thể đổi khi hai tay giao nhau → khoá ID tay theo nhãn có thể nhầm | OPEN — giai đoạn 3 (gán ID theo vị trí liên tục). |
| C-02 | P1 | CODE | Vẫy tay nhanh ngang được tính là cú đấm (thiết kế cũ coi "vung/móc" là đấm) | OPEN — cần quyết định thể lệ + dữ liệu camera thật. |
| C-03 | P2 | CODE | `fetch("/api/plays")` và câu nhắc Google Sheet gọi mạng khi mở trang | Không chặn gameplay (đều có catch). Tắt ở bản sự kiện: giai đoạn 4. |
| C-04 | P2 | CODE | Cloudflare analytics script trong index.html | Bỏ ở bản sự kiện: giai đoạn 4. |
| C-05 | P1 | CODE | Bộ ảnh chú hề: ảnh xanh dương là biểu cảm "ngạc nhiên" (miệng chữ O) — đặc tả yêu cầu xanh dương "nháy mắt", vàng "cười rạng rỡ" | OPEN — cần ảnh mới (xem FIX_REPORT). |

## D. Event Library (Phần 45) — ARCHIVE-01 … ARCHIVE-20

Toàn bộ **OPEN / TODO** — module chưa triển khai. Đã xếp vào giai đoạn 4 (lưu trữ IndexedDB, backup) và 7–8
(Event → Tournament → Round → Match → Result). Các lỗi mất dữ liệu, trộn sự kiện, khôi phục sai được xếp P0 theo yêu cầu.


## E. White Label / Theme Studio
| ID | Tình huống | Trạng thái |
|---|---|---|
| WL-01 | Background mất khi offline | FIXED · NOT YET VERIFIED — ảnh lưu IndexedDB (WebP), không tải lại mỗi khung |
| WL-02 | Logo bị méo / cắt / tràn | VERIFIED (unit) — `fitContain` |
| WL-03 | Logo sai công ty / mở lại sự kiện sai thiết kế | FIXED — mỗi sự kiện một bản ghi riêng; ảnh theo mã băm, không bao giờ bị sửa |
| WL-04 | Chữ hiện nhầm hộp, logo và chữ chồng nhau, chú hề mất mà chữ còn, hộp không trở lại logo | VERIFIED (unit + ảnh chụp) — một trạng thái `Target` duy nhất |
| WL-05 | Thay nhân vật / background / tỉ lệ màn hình làm lệch hitbox | VERIFIED (unit) — va chạm và vẽ dùng chung hình học; nền chỉ là lớp vẽ |
| WL-06 | Upload ảnh lớn làm treo | FIXED · NOT YET VERIFIED — giới hạn 30 MB, thu nhỏ cạnh dài (nền 3840, logo 1024) |
| WL-07 | Nhân bản sự kiện làm mất tài nguyên cũ | FIXED — ảnh dùng chung, không xoá ảnh đang được tham chiếu (chưa có chức năng xoá ảnh) |
| WL-08 | Lưu thất bại nhưng báo thành công | FIXED — chờ tx.oncomplete + đọc lại |
| WL-09 | Bảng IndexedDB xung đột với kho tiếng kêu tự ghi (cùng tên "punchcalm") → "object store not found" | **REPRO + FIXED** — tách cơ sở dữ liệu `punchcalm-data`. Phát hiện nhờ chạy thử tự động. |
| WL-10 | Bố cục riêng theo thiết bị, kéo thả đồng hồ/điểm/logo, nhạc nền tuỳ chỉnh | OPEN |

## F. Phần 47 — Danh hiệu sau lượt
| ID | Tình huống | Trạng thái |
|---|---|---|
| AW-01 | Sai danh hiệu tại 199/200/499/500/600/601/1000/1001/1499/1500 | VERIFIED (unit) |
| AW-02 | Khoảng điểm chồng lấn / bỏ trống | VERIFIED (unit) — `validateAwards` + cảnh báo trong Studio |
| AW-03 | Màn kết quả dùng dữ liệu người trước | FIXED — dữ liệu lấy từ bản sao thống kê của ván vừa kết thúc |
| AW-04 | Công bố trước khi lưu | FIXED — lưu lượt rồi mới hiện; lưu lỗi thì hiện kèm "Chưa lưu được" |
| AW-05 | Thay bộ danh hiệu làm sai hồ sơ cũ | FIXED — tên + lời chúc + phiên bản lưu nguyên văn cùng lượt |
| AW-06 | Ván ngắn bị bất lợi | FIXED — chuẩn hoá theo số chú hề dự kiến (mô phỏng), không nhân thẳng theo thời gian |
| AW-07 | Lời chúc bằng giọng đọc, âm thanh / ảnh huy chương tải lên | OPEN |
| AW-08 | Phân biệt danh hiệu lượt và vô địch giải | FIXED (ghi rõ trên màn hình); giải vô địch: giai đoạn Championship |

## G. Phần 48 + 50 — Độ khó động, Precision Punch
| ID | Tình huống | Trạng thái |
|---|---|---|
| DC-01 | Sau 10 giây không tăng độ khó | VERIFIED (unit) — mốc 0/10/20/35/50s; ván ngắn tự co |
| DC-02 | Thu nhỏ nhưng hitbox không đổi / hitbox lệch / thu nhỏ khi đang bị đấm | VERIFIED (unit) |
| DC-03 | Level mới mất điểm, tạo thêm timer/game loop | VERIFIED (unit, code) |
| DC-04 | Chữ trên hộp nhỏ theo nhân vật | Không xảy ra — bảng chữ theo cỡ hộp |
| DC-05 | Final Rush sinh mục tiêu không đủ thời gian | VERIFIED (unit) |
| DC-06 | Khôi phục camera reset độ khó | FIXED — giữ cấp khi tạm dừng/khôi phục |
| PP-01 | Đấm tóc / mũ / tai / cổ áo / lò xo / hộp / logo vẫn tính | VERIFIED (unit + ảnh debug) — ellipse vùng mặt |
| PP-02 | Một cú tính cả HIT và PERFECT | VERIFIED (unit) |
| PP-03 | Găng to có lợi thế | FIXED (logic) · NOT YET VERIFIED — chỉ dùng tâm khớp ngón, không dùng khung bao tay. Với găng kín: xem A-12 |
| PP-04 | Tay đứng yên trong mặt vẫn tính | VERIFIED (unit) — cần chuyển động đấm |
| PP-05 | Mục tiêu nhỏ tới mức AI không nhận ổn | Một phần — mức tối thiểu 40% cỡ gốc và 3% cạnh ngắn màn hình; cần đo với camera thật |
| PP-06 | Hitbox Editor + Debug | FIXED — Studio (từng hộp) + Shift+D trong game, không hiện với người chơi |

## H. Phần 51 — Mobile First
| ID | Tình huống | Trạng thái |
|---|---|---|
| MB-01 | Năm hộp quá nhỏ trên điện thoại dọc | FIXED · VERIFIED (unit + ảnh) — bố cục 3 trên / 2 dưới |
| MB-02 | Chú hề bị cắt đầu | VERIFIED (unit) cho 13 kích thước màn hình |
| MB-03 | Xoay màn hình mất điểm | FIXED — tạm dừng, giữ điểm/thời gian, đếm ngược lại |
| MB-04 | Tai thỏ / thanh địa chỉ che giao diện | FIXED (CSS safe-area) · NOT YET VERIFIED trên máy thật |
| MB-05 | Gợi ý che vùng chơi | FIXED — ẩn gợi ý khi đang chơi; băng chuyển cấp vẽ phía sau chú hề |
| MB-06 | Render quá nặng trên điện thoại DPR 3 / TV 4K | FIXED — giới hạn ~3,5 triệu điểm ảnh |
| MB-07 | PWA / thêm vào màn hình chính / offline | FIXED (v0.4) — xem mục K · NOT YET VERIFIED trên máy thật |
| MB-08 | Kiểm thử trên iPhone, Android, iPad thật | NOT YET VERIFIED |

## I. Phần 52 — Điểm lớn giữa màn hình
| ID | Tình huống | Trạng thái |
|---|---|---|
| SC-01 | Điểm không hiện giữa màn hình / quá nhỏ | FIXED · VERIFIED (unit + headless 5 màn hình: 66px điện thoại → 184px TV, cỡ theo màn hình) |
| SC-02 | Điểm giữa khác điểm góc trên / chậm hơn điểm thật | FIXED · VERIFIED (headless: 0 lần lệch / ~600 lần đo, 1 lần gọi Hud.show cập nhật cả hai) |
| SC-03 | Hiệu ứng làm hiện sai số / tụt FPS | FIXED — số gán ngay, hiệu ứng chỉ transform; headless 60 fps |
| SC-04 | Lớp điểm chặn cú đấm / chuột | FIXED · VERIFIED (headless: elementFromPoint ở tâm điểm = canvas) |
| SC-05 | Điểm đè chữ trên mặt hộp (điện thoại dọc 3+2) | REPRO (ảnh chụp) → FIXED — "chính giữa" dời vào khe giữa hai hàng hộp |
| SC-06 | Điểm che mặt chú hề | FIXED — đầu chú hề chạm vào thì điểm mờ còn 28% |
| SC-07 | Mất điểm khi chuyển cấp / pause-resume | VERIFIED (headless: pause giữ nguyên số) |
| SC-08 | Tai thỏ che điểm khi đặt cao | FIXED — không cho lên trên thanh HUD · NOT YET VERIFIED trên máy thật |
| SC-09 | Mờ trên LED / máy chiếu | NOT YET VERIFIED (cần màn hình thật) |
| SC-10 | Câu trích dẫn đè lên thanh HUD trên điện thoại (lỗi có từ trước) | REPRO → FIXED — câu trích dẫn đặt dưới HUD, ẩn khi có thông báo combo |

## J. Phần 53 — Combo
Kiểm thử tự động: `tests/combo.test.cjs` (mỗi test ghi mã lỗi). Chơi tự động: đạt đủ 6 mốc trên 5 cỡ màn hình.
| ID | Tình huống | Trạng thái |
|---|---|---|
| COMBO-01 | Đấm trúng không tăng combo | VERIFIED (unit + headless) |
| COMBO-02 | Đấm trượt vẫn tăng combo | VERIFIED (unit). Quy ước: vung tay khi KHÔNG có chú hề nào đấm được thì không mất combo |
| COMBO-03 | Một cú tăng nhiều combo | VERIFIED (unit) |
| COMBO-04 | Hai tay hai mục tiêu chỉ tính một | VERIFIED (unit) |
| COMBO-05 | Hai tay cùng mục tiêu tính trùng | VERIFIED (unit) |
| COMBO-06 | Combo 10 không cộng 50 | VERIFIED (unit + headless) |
| COMBO-07 | Thưởng nhiều lần cùng mốc | VERIFIED (unit) |
| COMBO-08 | Bỏ sót mốc khi 9 → 11 | VERIFIED (unit) |
| COMBO-09 | Mất combo mất điểm | VERIFIED (unit + headless: mất chuỗi rồi nhận lại thưởng đúng) |
| COMBO-10 | Lên cấp reset combo | VERIFIED (unit + headless: combo 30 qua 3 cấp) |
| COMBO-11 | Mất mạng reset combo | VERIFIED — combo không phụ thuộc mạng; PWA chơi offline |
| COMBO-12 | Mất camera làm mất combo | VERIFIED (unit): khoá khi khôi phục camera, chú hề bị huỷ không tính bỏ lỡ · NOT YET VERIFIED với camera thật |
| COMBO-13 | Chơi lại giữ combo người trước | VERIFIED (unit) |
| COMBO-14 | Hiệu ứng che mặt chú hề / hộp / điểm | FIXED — chọn chỗ trống, mờ khi chạm đầu chú hề · VERIFIED (unit + headless: 0 px đè điểm, không đè HUD) |
| COMBO-15 | Hiệu ứng làm giật camera | Giảm thiểu: 1 phần tử DOM dùng lại, 12 mảnh pháo giấy cố định, chế độ "Đơn giản" · NOT YET VERIFIED với camera thật |
| COMBO-16 | Âm thanh chồng nhau | FIXED — tiếng combo mới dừng tiếng cũ · NOT YET VERIFIED trên máy thật |
| COMBO-17 | Tổng điểm không khớp thưởng | VERIFIED (unit + headless: score = cơ bản + PERFECT + thưởng combo mọi lúc) |
| COMBO-18 | Điểm màn hình khác dữ liệu lưu | VERIFIED — một nguồn ScoreEngine; kết quả lưu kèm cơ bản / thưởng / số lần đạt mốc |
| COMBO-19 | Cộng thưởng sau hết giờ | VERIFIED (unit) |
| COMBO-20 | Cấu hình sự kiện này ảnh hưởng sự kiện khác | VERIFIED (unit) — combo nằm trong thể lệ từng sự kiện |
| COMBO-21 | Đổi luật giữa giải | Giảm thiểu: luật chốt lúc bắt đầu ván; mỗi lượt lưu `comboSig` để đối chiếu. Khoá luật khi thi đấu: OPEN (chờ Championship) |
| COMBO-22 | Vinh danh nhầm Vua Combo | VERIFIED (unit) — chuỗi dài nhất → điểm → người đạt trước |
| COMBO-23 | Giọng cổ vũ: máy không có giọng đọc cài sẵn | Chỉ phát kèn; người tổ chức tải file giọng cho từng mốc (lưu trên máy, dùng chung mọi sự kiện) |

## K. Phần 55 — PWA
Kiểm thử Chromium headless (`qa/pwa55.py` trong báo cáo): chuẩn bị offline → OFFLINE READY → tắt mạng → mở lại → chơi → cập nhật → sao lưu/khôi phục.
| ID | Tình huống | Trạng thái |
|---|---|---|
| PWA-01 | Không thêm được vào màn hình chính | FIXED (manifest, icon 192/512/maskable, apple-touch-icon; Chrome/Edge: nút cài; iPhone/iPad: hướng dẫn Safari; Zalo/Facebook: hướng dẫn mở bằng trình duyệt) · NOT YET VERIFIED trên máy thật |
| PWA-02 | Mở lên màn hình trắng | VERIFIED (Chromium offline): trang chính luôn trả từ cache |
| PWA-03 | Mở offline vẫn đòi Internet | VERIFIED (Chromium) |
| PWA-04 | Chỉ lưu shortcut | FIXED — service worker tải toàn bộ danh sách file sinh lúc build (`scripts/build-sw.mjs`) |
| PWA-05 | Camera chạy trong trình duyệt nhưng không chạy trong PWA | NOT YET VERIFIED — cần iPhone / Android / iPad thật |
| PWA-06 | Mở app lại phải cấp quyền camera | Do hệ điều hành quyết định; game không xin lại khi quyền còn · NOT YET VERIFIED |
| PWA-07 | Đóng mở lại mất dữ liệu | VERIFIED (Chromium): lịch sử còn sau khi tải lại offline |
| PWA-08/09 | Cập nhật mất thành tích / hồ sơ sự kiện | VERIFIED (Chromium): dữ liệu ở IndexedDB, service worker không đụng; 3/3 lượt chơi còn sau cập nhật |
| PWA-10 | Cache thiếu model AI | FIXED — model nằm trong danh sách cache; bản sự kiện dừng build nếu thiếu 2 model · cần build thật (`npm run build:event`) |
| PWA-11 | Thiếu hình / âm thanh | VERIFIED — danh sách tự sinh từ thư mục build, OFFLINE READY kiểm từng file |
| PWA-12 | Báo Offline Ready sai | FIXED — chỉ báo khi SW đang điều khiển + đủ 100% file + IndexedDB đọc được |
| PWA-13 | Camera chậm hơn khi chạy PWA | NOT YET VERIFIED — so số đo độ trễ (Shift+D) giữa trình duyệt và PWA |
| PWA-14 | Chơi vài giây bị văng | NOT YET VERIFIED trên máy thật |
| PWA-15 | Xoay màn hình reset ván | FIXED từ v0.3 (tạm dừng, giữ điểm) |
| PWA-16 | Thanh hệ thống che điểm | FIXED (safe-area, chế độ standalone) · NOT YET VERIFIED trên máy thật |
| PWA-17 | Tự tải lại giữa trận | VERIFIED (Chromium): bấm Cập nhật trong ván bị từ chối, chỉ tải lại khi hết ván / ở màn hình chính |
| PWA-18 | Bộ nhớ đầy vẫn báo lưu thành công | FIXED từ v0.3 (ghi xong đọc lại kiểm tra) + hiện dung lượng, xin lưu trữ bền vững |
| PWA-19 | Mất background / logo khi offline | Ảnh sự kiện ở IndexedDB (không cần mạng) · NOT YET VERIFIED trên máy thật |
| PWA-20 | Trình duyệt và PWA lưu dữ liệu khác nhau | RISK — iOS tách kho dữ liệu Safari và app ngoài màn hình chính. Cách xử lý: Sao lưu (file) ở Safari → Khôi phục trong app |
| PWA-21 | Bản cập nhật tải dở bị kích hoạt | FIXED — thiếu một file thì cài thất bại, bản cũ chạy tiếp, cache cũ chỉ xoá khi bản mới đã kích hoạt |

## L. Phần 54 — Camera độ trễ thấp (P0)
Lưu ý: file yêu cầu Phần 54 bị cắt ở mục 54.6 ("- H…"). Đã làm theo phần nhận được.
| ID | Tình huống | Trạng thái |
|---|---|---|
| CAM-01 | Găng đấm bốc không nhận được (Hand Landmarker cần khớp ngón) | FIXED (mã) — thêm Pose Landmarker lite (cổ tay + cẳng tay), mặc định; chọn trong Cài đặt · **NOT YET VERIFIED — ưu tiên số 1 khi có camera** |
| CAM-02 | Xếp hàng khung hình, trễ tăng dần | Đã đúng từ trước (AI chạy trong requestVideoFrameCallback → luôn khung mới nhất); nay đếm số khung bị bỏ |
| CAM-03 | Mốc thời gian cú đấm là lúc xử lý xong, không phải lúc chụp | FIXED — dùng `captureTime` của khung hình (nếu trình duyệt có) |
| CAM-04 | Không đo được độ trễ | FIXED — Shift+D hiện: fps camera, fps AI, thời gian AI, tuổi khung, khung → cộng điểm (trung bình + p95) |
| CAM-05 | Kết quả AI quá cũ / từ ván trước | Đã có: bỏ cú đấm > 250 ms và trước lúc bắt đầu ván |
| CAM-06 | AI trên Web Worker | OPEN — cần benchmark trên máy thật (GPU trong worker chưa ổn định trên iOS Safari) |
| CAM-07 | Camera 60 fps | OPEN — đang xin 640×480@30; thử 60 fps trên từng thiết bị bằng số đo Shift+D |
| CAM-08 | Người đứng sau làm nhiễu | Giảm thiểu: Pose chỉ theo 1 người nổi bật nhất. Khoá người chơi / hiệu chỉnh: OPEN |
| CAM-09 | Làm mượt quá mức gây trễ | Không làm mượt toạ độ; lọc nhiễu bằng điều kiện vận tốc + chu kỳ đấm–thu |
