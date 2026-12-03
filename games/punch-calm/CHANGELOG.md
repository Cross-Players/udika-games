# CHANGELOG

## Chưa phát hành — NÉ GĂNG LÒ XO: MẶT SƯNG & BẦM TÍM (2026-12-03)
- Lớp phủ mới trên mặt người chơi (src/modes/faceDamage.ts), tích luỹ suốt ván: bị găng trúng càng nhiều → mặt phồng to dần (phóng chính vùng mặt trong khung camera, mép mờ), má bên bị đấm sưng vù, vết bầm đỏ → tím → tím sẫm, mắt thâm từ cú thứ 3 cùng bên, u trán (≥6 cú), môi sưng (≥8 cú), băng cá nhân (≥10 cú; bản Trẻ em màu dịu, băng từ cú thứ 4). Nhịp "phồng" 450 ms mỗi cú trúng (tắt khi prefers-reduced-motion).
- Chơi bằng chuột: nhân vật to dần + vết bầm/băng.
- Builder: tuỳ chọn mới "Mặt sưng & bầm tím dần khi bị găng trúng" (gameplay.faceSwell, mặc định BẬT). Xử lý ngay trên máy, không lưu/gửi hình.
- ?fxtest: thêm nút "🤕 +1 sưng". Kiểm thử mới DODGE-02.
- Sửa .gitignore gốc (`data/` → `/data/`) để `src/data/quotes.ts`, `quoteSource.ts` được đưa vào repo (trước đây bị bỏ qua, build sạch từ git bị lỗi thiếu module).

## 0.9.0-rc.8 — P0 CAMERA RECOVERY CRASH FIX + IN-APP BROWSER ENGINE (2026-12-01)
Báo cáo: `docs/BAO_CAO_P0_CAMERA_RECOVERY_v0.9.0-rc.8.md`. Rollback: tag `v0.9.0-rc.7`. Không đổi luật/điểm/độ khó/mô hình/ngưỡng nhận diện.
- P0: watchdog cũ coi "AI không xử lý khung nào 3 s" là "camera mất hình" (ảnh iPhone thật: preview vẫn có hình khi thông báo hiện) rồi mở lại getUserMedia liên tục, có thể chồng lên tải/chuyển mô hình AI. Thay bằng máy trạng thái camera (11 trạng thái; tín hiệu camera: track ended/mute/khung video theo rVFC + currentTime; tín hiệu AI riêng) và bộ khôi phục: một khoá, token phiên stream, giải phóng trước khi mở, play → mở lại tối đa 3 lần (1,5/4/8 s), không mở lại khi mô hình đang tải, RECOVERY_FAILED → nút "KẾT NỐI LẠI CAMERA" trong game; AI chậm có thông báo riêng, không đụng camera; không cộng điểm khi chưa ổn; không reload.
- Trình duyệt nhúng (Zalo/Facebook/Messenger): phát hiện năng lực, hồ sơ SAFE/BALANCED/HIGH (WebView iOS khởi đầu SAFE + AI CPU — cùng mô hình), hạ có hysteresis, dấu giai đoạn chống vòng lặp sập + checkpoint điểm, trang `diag.html` (bài A–I, xuất log cục bộ, không hình ảnh).
- Bản web chạy được dưới `/punch-calm/` (đường dẫn tương đối, SW/manifest theo thư mục con, `check-base`), tự host WASM + 2 mô hình, Build ID trong HTML + `BUILD_INFO.json`; `npm run build:web` → `release/PunchCalm-Web-<ver>-punch-calm.zip`.
- Kiểm thử mới RC8-01…09. Thiết bị thật Zalo/Facebook: NOT TESTED/BLOCKED (hướng dẫn kiểm thử + xuất log trong báo cáo).

## 0.9.0-rc.7 — FINAL OFFLINE COMMERCIAL RELEASE GATE (2026-12-01)
Báo cáo: `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.7.md` · Lỗi còn tồn tại: `docs/LOI_CON_TON_TAI_v0.9.0-rc.7.md`. Không thêm tính năng game; không đổi luật/điểm/nhận diện.
- BỘ CHẠY OFFLINE THẬT: `TAO_BO_CHAY_OFFLINE.bat` chạy thành công trên Windows 10 thật (không cài Node/Python): 2 ZIP production Người lớn/Trẻ em (node.exe, WASM, 2 mô hình AI, phông, âm thanh), `npm test` 214/214 trên Windows. Cố định SHA-256 Node v22.20.0 + 2 mô hình (runtime/runtime.lock.json, scripts/assets.lock.json).
- Công cụ đóng gói: mã thoát theo bước (10/20/30/40/50/60), dọn ZIP cũ sang release\_cu, kiểm PHIEN_BAN.txt đúng phiên bản + phong cách, kiểm kích thước mô hình/node.exe, BAO_CAO_DONG_GOI.txt; chặn đóng gói nhầm bản build của phong cách khác; `npm test` không còn dựa vào wildcard của shell (scripts/run-tests.mjs).
- BẢO MẬT / OFFLINE: phát hiện trên máy thật MediaPipe tự gửi telemetry tới odml.pa.googleapis.com → bộ chặn mạng (src/net/netGuard.ts): luôn chặn telemetry; bản offline chỉ cho phép mạng nội bộ. audit-offline báo lỗi nếu thư viện có telemetry mà bản build thiếu bộ chặn.
- P0.2 CHẾ ĐỘ ENGINE RIÊNG (tuỳ chọn, thử nghiệm): cửa sổ ENGINE (Edge, không giảm tốc khi bị che) chạy game + camera; LED `display.html?view=mirror` chỉ trình chiếu (chụp cửa sổ ENGINE trên cùng máy, tự chọn nguồn). Đóng/tải lại/mở lại LED không chạm ván. Đo thật: engine 60 fps kể cả bị che hoàn toàn; LED +71–73 ms trung vị, 45–55 fps → mặc định giữ chế độ thường (cơ chế giữ ván rc.6).
- Kết quả/CSV: số lần + tổng thời gian mất kết nối của từng người chơi (cột "Kết nối" trong CSV, cờ tiếng Việt; bảng kết quả & trọng tài hiện "mất kết nối ×N (~s)").
- Kiểm thử mới: RC7-01/02 (bộ chặn mạng), MP-21 (mất kết nối trong kết quả/CSV), qa/engine_mode.py (7 kịch bản), qa/soak100.py chế độ `real` (đủ thời lượng, không tua).

## 0.9.0-rc.6 — OFFLINE & SHOW CONTROL STABILITY FIX (2026-12-01)
Chi tiết, bằng chứng, trạng thái PASS/FAIL/PARTIAL/BLOCKED/NOT TESTED: `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.6.md`. Lỗi còn tồn tại: `docs/LOI_CON_TON_TAI_v0.9.0-rc.6.md`. Rollback: tag `v0.9.0-rc.5`. Không thêm trò, không đổi luật/điểm/độ khó/nhận diện.
- OFFLINE: `TAO_BO_CHAY_OFFLINE.bat` — bấm một lần trên máy Windows có Internet (không cần cài Node): Node portable cố định + kiểm SHA-256 → `npm ci` theo lockfile → `npm test` → đóng gói bản Người lớn & Trẻ em (node.exe, WASM, 2 mô hình AI, phông, âm thanh, máy chủ) → kiểm nội dung ZIP + SHA256SUMS. Gói kèm hướng dẫn khởi động, camera, LED, LAN offline, kịch bản nghiệm thu thiết bị thật.
- LED không làm mất ván SOLO: LED báo trạng thái ván mỗi 0,4 s (và khi đóng trang); đóng/tải lại/mở lại LED hoặc máy chủ khởi động lại → máy chủ giữ điểm, trúng/trượt, combo, thời gian còn lại; LED mở lại ở "SẴN SÀNG CHƠI TIẾP" → RESUME / KẾT THÚC (chốt điểm đã giữ) / Huỷ. "Tải lại LED" không còn bị chặn khi có ván SOLO. Cách nhập (camera/chạm) được giữ.
- Mất nhận diện giữa ván: tự tạm dừng an toàn; bàn điều khiển cảnh báo đỏ MẤT NHẬN DIỆN (LED chỉ hiện tạm dừng trung tính).
- Mạng: điều tra C06 — kết nối treo nửa vời (socket CLOSING, không có sự kiện đóng) khiến máy báo "online" mà không gửi được; thêm heartbeat 2 chiều (người chơi: ping 2 s, coi là chết sau 7 s; bàn điều khiển/LED: 3 s / 9 s; máy chủ trả pong). Điểm cuối ván được giữ và gửi lại tới khi máy chủ xác nhận (trước đây bỏ sau 3 s). Gia hạn quyền điều khiển sửa lỗi ngừng gia hạn sau 30 s.
- Arena: nhận điểm cuối của người hoàn thành thử thách sớm (gắn cờ early_finish) thay vì từ chối (làm mất điểm). Hoà điểm: đồng hạng 1 → LED vinh danh "ĐỒNG VÔ ĐỊCH".
- Bàn điều khiển: thanh thao tác cố định (TAKE, GIỮ HÌNH, BLACKOUT, TẮT TIẾNG, START/PAUSE/RESUME/KẾT THÚC) + ô cảnh báo kỹ thuật, tối ưu 1366×768 & 1920×1080, cấu hình nâng cao tách riêng; chọn màn LED thủ công (phải/trái màn chính, toạ độ X/Y/W/H) khi không có Window Management API; "Tắt tiếng máy người chơi" khi dùng loa sân khấu. Sửa ô PROGRAM không cập nhật dữ liệu trực tiếp.
- LED: thông tin chính to hơn (điểm, đồng hồ, tên, thanh đội); logo không đè vùng gameplay.
- Kiểm thử mới: `qa/show_resilience.py`, `qa/clown_score.py` (T22: nguyên nhân là bài test click ngẫu nhiên), `qa/mp_netcut.py` + `qa/netcut.py` (mất mạng 5/10/30/60 s qua proxy TCP), `qa/c06_investigate.py`, `qa/show_mp_flow.py` (1v1 / 4 người / 2v2 đầu cuối), `qa/soak100.py` (100 lượt × 2 phiên bản); MP-20 hoà điểm.

## 0.9.0-rc.5 — SHOW CONTROL: Bàn điều khiển + màn LED tách biệt, PREVIEW / PROGRAM / TAKE (2026-11-30)
Chi tiết & bằng chứng: `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.5.md`, hướng dẫn: `docs/HUONG_DAN_HAI_MAN_HINH.md`. Rollback: tag `v0.9.0-rc.4`.
- Trang mới (offline, phục vụ bởi máy chủ cục bộ): `/control` (bàn điều khiển), `/display` (màn LED chỉ đọc: không menu, không con trỏ, không thông báo quản trị, không stack trace), `/referee` (trọng tài).
- Máy chủ là nguồn trạng thái duy nhất: DraftState (PREVIEW) / ProgramState (LED) / cờ LED / âm thanh / bố cục. **LED không bao giờ nhận dữ liệu nháp.** TAKE nguyên tử, kiểm revision bản nháp (không TAKE nhầm), TAKE lặp không phát lại, không reset trận/camera.
- Lệnh có commandId + ACK/NACK, chống thực thi lặp (gửi lại sau mất mạng giữ id cũ); quyền ADMIN/OPERATOR/REFEREE/DISPLAY kiểm ở máy chủ (mã PIN riêng, so sánh thời gian hằng); một người giữ quyền điều khiển (lease 30 s, trả ngay khi đóng tab, Quản trị giành được); nhật ký thao tác `data/show-audit.jsonl` (không ghi PIN).
- Nút: TAKE · START/PAUSE/RESUME · KẾT THÚC 2 bước (máy chủ cấp mã xác nhận 10 s) · Huỷ ván · GIỮ HÌNH · BLACKOUT · TẮT TIẾNG · chuẩn bị nhanh Xếp hạng/Vinh danh/Chờ · mở/mở lại LED đúng màn hình (Window Management API khi có) · tải lại LED (chặn khi có ván SOLO).
- 13 cảnh + Chờ an toàn: chào mừng, KV/logo, video, hướng dẫn 7 trò, QR/phòng chờ, giới thiệu đội, đếm ngược, gameplay SOLO/ARENA, xếp hạng, kết quả, vinh danh, nghỉ, kết thúc. VI/EN; mọi tỉ lệ (tự động, 16:9, 16:10, 4:3, 21:9, 32:9, tuỳ chỉnh) + vùng an toàn; chữ dài tự xuống dòng/thu nhỏ, không cắt.
- SOLO trên LED: game thật chạy trong cửa sổ LED (`index.html?stage`), camera mở một lần trên máy nối LED, không truyền video; chuyển cảnh/giữ hình/blackout phủ lên trên, game-camera-điểm-đồng hồ vẫn chạy. Kết quả SOLO lên LED bằng TAKE; bảng thành tích SOLO lưu bền.
- ARENA trên LED: bảng điểm/đồng hồ trực tiếp từ máy chủ (không cần TAKE); LED chỉ nhận dữ liệu công khai (không cờ bất thường/camera). VINH DANH chỉ phát sau khi TRỌNG TÀI xác nhận; kết quả chưa xác nhận ghi "KẾT QUẢ TẠM".
- Âm thanh sân khấu: nguồn duy nhất là cửa sổ LED; PREVIEW/bàn điều khiển không phát tiếng; âm lượng riêng nhạc/hiệu ứng/đếm ngược/vinh danh; chọn thiết bị ra (setSinkId nếu trình duyệt hỗ trợ).
- Phục hồi: đóng/tải lại bàn điều khiển không ảnh hưởng LED; mất kết nối → LED giữ cảnh + "ĐIỂM TẠM THỜI"; máy chủ khởi động lại khôi phục chương trình & kết quả đã chốt, ván SOLO dở không tự chạy tiếp; đổi màn hình/độ phân giải → cảnh báo trên bàn điều khiển.
- Thư viện media cục bộ (`data/media`): nhận dạng tệp theo nội dung (PNG/JPG/WebP/MP4/WebM/MP3/M4A/OGG/WAV), giới hạn 400 MB, phục vụ có Range (video tua được).
- START PUNCH CALM mở bàn điều khiển. Arena: thêm `staffAction` cho bàn điều khiển/trọng tài (trả mã lỗi thật cho ACK/NACK).
- Sửa: khởi tạo chủ đề ghi đè trò/thời lượng vừa nạp (ảnh hưởng LED); service worker trả nhầm index.html cho control/display/referee khi offline.
- Kiểm thử: `npm test` 212/212 (+9 SC Show Control); `qa/show_e2e.py` 28/28 hai cửa sổ thật.

## 0.9.0-rc.4 — Tích hợp ARENA + OFFLINE FIRST (2026-11-30)
Chi tiết & bằng chứng: `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.4.md`. Rollback: tag `v0.9.0-rc.3`.
- Hợp nhất RC3 + ARENA vào một nhánh (master), phiên bản đồng bộ 0.9.0-rc.4. SOLO chạy không cần máy chủ Arena.
- P0: sửa TS2488 (DOM.Iterable); `npm test` chạy trực tiếp: 203 test (RC3 174 + ARENA + rc.4). `build:event` đa nền tảng (không còn cú pháp biến môi trường của bash).
- OFFLINE: máy chủ cục bộ hợp nhất (game + Arena + HTTPS LAN tự cấp chứng chỉ từ CA nội bộ, cấp lại khi đổi IP, trang /ket-noi có QR + tải chứng chỉ iOS/Android/Windows). Bản sự kiện bỏ Cloudflare analytics, gửi lỗi/góp ý, nút mạng xã hội, URL CDN; `audit-offline` chặn build nếu còn tài nguyên tự tải từ Internet. Khoá SHA-256 mô hình AI & Node runtime. Gói Windows có node.exe, START / STOP / KIEM TRA HE THONG / MO TUONG LUA, .zip.
- Arena: không nhận điểm khi tạm dừng / đếm ngược chơi tiếp / sau điểm chốt; điểm chốt sớm, số cú trúng giảm bị từ chối; gắn cờ bất thường ngay từ bản tin đầu (tốc độ điểm, cú/giây, điểm/cú, combo). Không tuyên bố chống gian lận tuyệt đối.
- Bảo mật: kiểm tra đường dẫn bằng path.relative (thay startsWith); URL hỏng → 400; phiên gửi qua header Authorization (bỏ token trên URL); bảng xếp hạng/CSV chỉ trong phạm vi phòng / Mã sự kiện / khoá quản trị; dừng máy chủ cục bộ bằng khoá điều khiển chỉ từ loopback.
- Lưu trữ: hàng đợi ghi tuần tự + fsync kết quả; lỗi ghi/ổ đầy giữ trong bộ nhớ và thử lại; dòng hỏng bỏ qua; rooms.json ghi nguyên tử, tệp hỏng được cất riêng; tắt an toàn lưu hết.
- Arena UI: QR phòng chờ & LED dùng địa chỉ LAN HTTPS thật; bảng điểm thay chỗ tiêu đề trò (vùng chơi bằng SOLO), ẩn nút chồng chéo khi thi đấu, chữ to hơn; logo doanh nghiệp + Mã sự kiện; thông báo lỗi VI/EN theo mã; tải CSV có xác thực.
- Sửa: tải lại trang giữa trận bị coi là "giảm số cú trúng" (mất điểm tới khi vượt số cũ); người chơi Arena không tự bấm tạm dừng riêng (ẩn tab vẫn tự dừng như cũ).

## 0.9.0-rc.3 — Đồ hoạ & cảm giác đấm cho cả 7 trò (Premium Graphics + Final Game Feel) (2026-11-30)
Chi tiết & bằng chứng: `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.3.md`. Rollback: tag `v0.9.0-rc.2`.
- Mỗi trò một KHÔNG GIAN riêng (bản Người lớn): Rạp xiếc · Phòng tập boxing · Sảnh giá trị · Hầm pha lê · Đấu trường công nghiệp · Kho vàng ngày Tết · Võ đường. Bản Trẻ em: Phá vỡ rào cản đổi sang trời băng pha lê (trước trùng màu Punch Clown).
- VA CHẠM THEO CHẤT LIỆU (hình + âm thanh): da (bụi phấn, tiếng bịch), kim loại (tia lửa, tiếng keng), năng lượng (vòng sáng, hợp âm đi lên — không "phá huỷ" giá trị tích cực), pha lê, vật phẩm (lấp lánh, leng keng), hoạt hình.
- Bao cát: chất da có đường may & chỉ khâu, xích thép + xà thép (Người lớn), bóng đổ trên sàn. Boss: mảnh giáp kim loại, khói từ vết nứt, tia điện khi yếu, giáp sụp đổ khi hạ. Săn lương: xu bay về bộ đếm tiền. Né găng: tâm ngắm cảnh báo tại điểm găng sẽ tới, hiệu ứng né thành công.
- CAO TRÀO 10 GIÂY CUỐI (cả 7 trò): viền đỏ nhịp 1 Hz (không chớp nháy), đồng hồ đỏ, tích tắc mỗi giây, thông báo "10 GIÂY CUỐI!". Không đổi tốc độ / điểm.
- CHẾ ĐỘ CHỜ SỰ KIỆN (tuỳ chọn, mặc định TẮT): trình chiếu 7 trò + logo + lời mời (+ bảng thành tích nếu bật); không bật camera, không âm thanh; chạm là thoát (không bấm nhầm nút bên dưới).
- Sửa: băng "WARM UP" của Punch Clown chồng chữ lên ô ĐIỂM.
- Hiệu năng: decor động tắt ở mức đồ hoạ Thấp; tối ưu nét vẽ xích / đường may / đèn xoay. +2 unit test (174/174).

## 0.9.0-rc.2 — Release Candidate đợt 2: Game 04 tường pha lê + chất lượng đồ hoạ + rà soát edge case (2026-11-30)
Chi tiết, bằng chứng, điều kiện phát hành: `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.2.md`. Rollback: tag `v0.9.0-rc.1`.
- Game 04 PHÁ VỠ RÀO CẢN: tường pha lê năng lượng nhiều lớp có chiều sâu; 5 trạng thái hư hại theo % HP (nguyên → nứt nhẹ → nứt vừa → sắp vỡ → vỡ); vết nứt tại đúng điểm đấm; mảnh vỡ bay theo hướng cú đấm, để lại khoảng trống thật; khối đá / thép / vàng đặc biệt; âm thanh pha lê theo độ cứng. Luật, HP, điểm KHÔNG đổi (SMASH-01..04 vẫn đạt).
- Hệ chất lượng đồ hoạ Tự động / Thấp / Trung bình / Cao (Cài đặt; khoá khi bắt đầu ván; `?gfx=`). Bể mảnh vỡ cố định, không cấp phát thêm khi đấm dồn.
- P1: màn TẠM DỪNG (xoay máy, chuyển ứng dụng, Esc) hiện lại cả danh sách 7 trò, nút CHƠI TIẾP nằm dưới ~1.800 px → giờ chỉ còn thông báo + CHƠI TIẾP giữa màn.
- P1: máy tính bảng / điện thoại xoay ngang (641–1180 px): thanh nút góc phải đè lên ô HUD khi đang chơi → ẩn nút phụ khi chơi.
- P2: vật phẩm thưởng không còn rơi đè thanh HP của bao cát; `/api/plays` chỉ gọi khi có máy chủ (hết lỗi 404 mỗi ván); service worker trả đúng admin.html khi offline.
- Kiểm thử: +3 unit test (172/172); 12 kịch bản edge case × 2 phong cách (Playwright); 100 lượt liên tiếp × 2 phong cách; bộ nhớ sau GC ổn định.

## 0.9.0-rc.1 — Release Candidate đợt 1: P0 camera/đóng gói + lỗi xác minh được (2026-11-30)
Chi tiết, nguyên nhân, kết quả kiểm thử: `docs/BAO_CAO_KIEM_THU_v0.9.0-rc.1.md`. Rollback: tag `checkpoint-v0.8.9-pre-rc`.
- P0: bản xem thử không còn bare import MediaPipe; hộp báo lỗi camera/AI giữa màn hình (Thử lại / Chơi bằng chạm / Tải lại); báo đúng nguyên nhân khi mất mạng; tắt camera khi về trang chủ / lỗi / rảnh >90 s + đèn "● CAMERA ĐANG BẬT".
- P0: `npm run package:event` (build + kiểm tra bắt buộc WASM, 2 mô hình AI, phông, âm thanh, checksum) + bộ khởi động bấm đúp Windows/macOS + hướng dẫn vận hành sự kiện.
- P1: thống kê "Đấm trúng" không ghi khi đã khoá điểm; tên cấp mặc định song ngữ; băng combo nhỏ lại và không che mục tiêu (Boss: dưới chân).
- P2: mô tả thẻ chọn trò 3 dòng.
- Tài liệu: hướng dẫn vận hành, danh sách giấy phép tài nguyên (đánh dấu mục CẦN XÁC NHẬN), báo cáo kiểm thử. +5 unit test (169/169).

## 0.8.9 — Nhân vật "văn phòng" cho bản Người lớn + thống kê đủ 7 trò + nút 🏠 bên trái (2026-11-29)
- Chinh phục giá trị cốt lõi (Người lớn): mục tiêu là NHÂN VẬT mũm mĩm phong cách doanh nhân — vest tối, sơ mi trắng, cà vạt theo màu mục tiêu, kính râm + cười nhếch tự tin (`Face "cool"`, `BuddyOpts.suit`), quầng neon khi sáng; trúng đòn → rơi kính, mặt nhăn. Cài đặt mới **Kiểu mục tiêu bật lên**: Nhân vật (mặc định) / Bảng hồng tâm.
- Thống kê "Đấm trúng" đủ 7 trò: Né găng lò xo ghi "🛡️ Né được · {găng}" và "💥 Bị trúng · {găng}"; Chinh phục giá trị cốt lõi bỏ chữ "phá" thừa.
- Nút 🏠 chuyển sang BÊN TRÁI: máy tính → góc trên-trái (hàng điểm dời sang phải); điện thoại → ghim góc trên-trái, khi đang chơi ẩn 🎨 / 📤 để thanh nút không tràn màn.
- Kiểm tra headless: 7/7 trò có thống kê; nút 🏠 về trang chủ → chơi trò khác OK (máy tính + điện thoại). 164/164 test.

## 0.8.8 — Thống kê "đấm trúng cái gì" + nút về trang chủ khi đang chơi (2026-11-29)
- `RoundStats.hitsBy` + `ScoreEngine.tally()`: đếm số cú trúng theo TỪNG mục tiêu (nhãn), kèm số lần phá vỡ; mọi trò (Punch Clown theo nhãn hộp, bao cát, mục tiêu, khối, Boss, vật phẩm). Lưu cùng kết quả ván.
- Màn kết quả: khối "🥊 ĐẤM TRÚNG — Tổng N cú trúng", mỗi mục tiêu một dòng: tên (đủ chữ, tối đa 2 dòng) · "24 cú · phá 3", thanh tỉ lệ theo màu mục tiêu; xếp nhiều → ít; luôn hiện (không giấu trong "Xem thêm"). 2 phong cách.
- Nút 🏠 trên thanh nút góc phải (chỉ hiện khi đang trong thử thách): tạm dừng → hộp xác nhận "Về trang chủ?" (ván dở KHÔNG lưu điểm) → [Chơi tiếp] / [Về trang chủ] → màn chọn trò, chọn trò khác ngay. Kiểu riêng: Người lớn viền vàng phát sáng; Trẻ em nút cam bóng.
- Kiểm tra headless: 3 trường hợp (trẻ em máy tính, người lớn Punch Clown, trẻ em điện thoại) → về trang chủ → chơi trò khác thành công, 0 lỗi; ván bao cát 30 s đếm đúng từng mục tiêu. 164/164 test.

## 0.8.7 — Bản Trẻ em theo đúng mẫu Party (2026-11-29)
- HUD trẻ em (màn ≥ 700px): viên to bóng có biểu tượng tròn (⏱️ ⭐ 🔥 🏆), nhãn nhỏ + số lớn, ô ĐIỂM to nhất hơi nghiêng — như mẫu Party.
- Boss trẻ em: khi chọn kiểu "robot" (mặc định) → bạn mũm mĩm khổng lồ đội vương miện, đeo găng, thắt đai, đứng trên bục tím nhiều tầng; mặt la hét → choáng khi máu thấp, nứt dần theo máu. Kiểu quái vật / slime / ảnh riêng vẫn dùng được. Màu Boss = màu mục tiêu (tuỳ chỉnh).
- Hai phiên bản hoàn chỉnh: NGƯỜI LỚN (doanh nghiệp: sân khấu tối, neon, màu & logo thương hiệu theo chương trình) và TRẺ EM (Party 3D tươi sáng).

## 0.8.6 — Bản Người lớn chuyên nghiệp + nhận diện doanh nghiệp theo chương trình (2026-11-29)
- Chinh phục giá trị cốt lõi (Người lớn): bục kim loại tối + vòng neon miệng bục + dải LED chân bục; chữ trên **màn hình LED** gắn thân bục (vừa khít, không méo); hồng tâm 3D mới (độ dày, viền vàng kim, vòng màu xen xanh than, tâm vàng phát sáng có sao, quầng neon nhịp). Vòng đếm giờ mảnh, tinh tế hơn. Bản Trẻ em: chữ trên bục bớt uốn, không tràn mép.
- Nhận diện doanh nghiệp (mỗi thử thách, trang quản trị → Nhận diện):
  - **Sân khấu theo màu nhận diện** (`branding.stageTint`, mặc định tắt): đèn sân khấu, sàn LED, mép sàn theo Màu nhận diện chính.
  - **Hiện logo trên sân khấu** (`branding.logoOnStage`, mặc định bật nếu có logo): màn ngang → tấm kính góc trên-trái dưới hàng điểm; màn dọc → giữa sàn.
  - Áp dụng cho 6 trò dùng sân khấu chung (Punch Clown giữ Theme Studio riêng).
- 164/164 test; kiểm tra headless (logo + màu thử). Chưa kiểm thử trên máy thật.

## 0.8.5 — Chữ tiếng Việt chuẩn mọi nơi + chữ in lên vật thể + khối tường 3D (2026-11-29)
- Phông: dự phòng không còn để Arial đứng đầu (Windows đổi Arial 900 → Arial Black thiếu dấu); chồng phông: Montserrat → Segoe UI → Helvetica Neue → Roboto → Noto Sans → Tahoma → Arial.
- `preloadFonts()` nay ĐƯỢC GỌI: trước khi vẽ thẻ chọn trò và trước mỗi ván (tối đa 2,5 s) → chữ vẽ trên canvas trong thử thách luôn là Montserrat đủ dấu. Trang góp ý cũng dùng Montserrat.
- `printOn()` (art/party.ts): chữ IN LÊN vật thể — tự chọn cỡ lớn nhất vừa khung, 1–3 dòng ngắt cân đối theo từ, viền màu đậm của vật thể, bóng in nổi; uốn theo thân trụ cho bao cát / bục. Áp dụng: bao cát (in trên thân, dưới mặt), khối tường, bục mục tiêu (thân trước), hộp quà Né đòn. Bỏ biển trắng dán lệch và emoji trên vật thể.
- Bao cát: bỏ dòng gợi ý lặp lại tên các bao (chữ đã nằm trên bao).
- Phá vỡ rào cản: khối đồ chơi 3D (mặt trên + mặt bên + mặt trước bóng; trẻ em có núm như gạch đồ chơi, người lớn viền phát sáng); thanh máu mảnh sát đáy.
- Cài đặt mới trong trang quản trị: **Cỡ chữ in trên vật thể** (0,7–1,4; bao cát, mục tiêu, khối) và **Độ cứng tường** (0 = không khối cứng · 1 = vừa · 2 = rất cứng).
- 164/164 test; kiểm tra headless 2 phong cách × máy tính/điện thoại. Chưa kiểm thử trên máy thật.

## 0.8.4 — Sửa lỗi phông chữ tiếng Việt (2026-11-29)
- Nguyên nhân: file phông Be Vietnam Pro phải tải lúc build (cần mạng) nên bản thử không có → máy người chơi dùng Arial; trên Windows chữ đậm 900 thành Arial Black (thiếu dấu) → chữ có dấu bị trộn phông, lệch, vỡ.
- Sửa: dùng **Montserrat** (SIL OFL 1.1) ĐÓNG SẴN trong repo `public/fonts/montserrat-{400,600,700,800,900}.woff` (Latin + đủ dấu tiếng Việt, ~80 KB/file). Không cần mạng, không phụ thuộc phông của máy, Service Worker cache → chạy offline.
- Đổi toàn bộ chồng phông (trang chơi, canvas, quản trị, Theme Studio) sang Montserrat; sự kiện cũ đang lưu Be Vietnam Pro tự chuyển sang Montserrat. `prepare-assets` không còn tải phông, chỉ kiểm tra file có đủ.
- Kiểm tra headless: 4 độ đậm Montserrat tải thành công ở trang chơi + quản trị, chữ "Ệ ữ đ" đúng; 164/164 test.

## 0.8.3 — Găng lò xo khi người chơi đấm (2026-11-29)
- `src/render/punchGloves.ts`: hai hộp quà ở hai góc dưới, găng ló đầu chờ sẵn (đỏ trái / xanh phải). Mỗi cú đấm (camera / chuột / chạm) bắn găng phía gần nhất theo lò xo tới đúng điểm đấm trong 90 ms → bẹp + vòng sóng (trúng có tia toả) → co về có nảy (~0,5 s).
- Chỉ là hình ảnh: điểm và va chạm vẫn tính ở vị trí cú đấm, không đổi luật. Tắt ở trò Né đòn (găng ở đó là của đối thủ).
- Con trỏ tay camera: emoji 🥊 → găng 3D nhỏ.
- Áp dụng cả 2 phong cách, mọi trò trừ Né đòn. Kiểm tra headless (Punch Clown 2 bản, Bao cát trên điện thoại), 0 lỗi JS; 164/164 test. Chưa kiểm thử camera thật.

## 0.8.2 — Punch Clown bản Trẻ em = "Bục lò xo vui nhộn" (2026-11-29)
- Chỉ áp dụng khi `UI_STYLE=kids` và nền sự kiện để mặc định: nền Party nắng cam + tia nắng + bóng bay + khối 3D + sàn cỏ caro (`THEMES.clown`).
- Hộp quà → bục tròn bóng 3D theo màu từng hộp, vòng bóng đèn nhấp nháy, biển tên trắng chữ tím (giữ cài đặt mặt hộp ?/chữ/logo/trống).
- Mục tiêu mặc định → "bạn mũm mĩm" (đội mũ khác nhau, vẫy tay, bẹp-nảy + mặt nhăn khi trúng). Nhân vật tuỳ chỉnh, linh vật, ảnh đối thủ vẫn hiển thị như cũ. Vùng tính điểm KHÔNG đổi.
- Màn dọc (điện thoại): hàng bục phía sau đứng trên đảo cỏ nổi. Bảng điểm giữa màn thành thẻ trắng trong mờ.
- Bản Người lớn không đổi. Kiểm tra headless 1920×1080 + 390×844, bấm trúng 8 lần, 0 lỗi JS; 164/164 test. Chưa kiểm thử camera thật.

## 0.8.1 — Màn chọn trò thiết kế lại (2026-11-29)
- Thay emoji bằng minh hoạ 3D vẽ bằng code cho từng trò (`src/ui/cardArt.ts`), 2 phong cách: Người lớn (sân khấu tối, đèn rọi) / Trẻ em (trời tươi, tia nắng, nhân vật).
- Lưới cố định: 4 cột trên máy tính (7 trò = 4 + 3 căn giữa), 3 cột ≤900px, 2 cột trên điện thoại; bảng có nền riêng, không còn đè lên hộp chú hề phía sau.
- Thẻ cao bằng nhau, tiêu đề và mô tả tối đa 2 dòng, nút CHƠI NGAY thẳng hàng; "chơi thử bằng chạm" thành nút viền rõ ràng.
- Kiểm tra headless 2000×1080, 1366×768, 390×844 cả 2 phong cách: nút thẳng hàng, 0 lỗi JS. 164/164 test. Chưa kiểm thử trên TV/điện thoại thật.

## 0.8.0 — 29/11/2026
- HAI PHONG CÁCH từ một mã nguồn: NGƯỜI LỚN (game-show tối, neon, vật thể 3D trưởng thành) và TRẺ EM (Party 3D tươi sáng, nhân vật mũm mĩm có biểu cảm). Chọn khi build: VITE_UI_STYLE=adult|kids; thử nhanh ?style=kids.
- Trò thứ 7 NÉ ĐÒN (Dodge Master): găng lò xo 3D đỏ/xanh bật từ hộp quà, báo trước 400 ms, lao 110 ms, thu về nảy lò xo; né = +điểm/+combo, trúng = mất combo + rung, loé mép, vết đỏ trên má, sao choáng sau 5 cú; camera phủ màn hình; chơi được bằng chuột/cảm ứng; méo mặt TUỲ CHỌN (quản trị cho phép + người chơi tự bật; mặc định tắt); bảng thử hiệu ứng ?fxtest.
- Smash Breaker: khối ĐÁ CỨNG (×2,5 HP) và THÉP tán đinh (×5 HP) có huy hiệu "còn N cú"; lớp sau nhiều khối cứng hơn.
- Vẽ lại vật phẩm (xu, phong bì, rương báu, POWER, GOLD, ENERGY), bao cát bóng, bục lò xo Target Rush, khối kẹo 3D.
- Sửa lỗi rò độ trong suốt (globalAlpha) làm khung hình bị mờ/bóng ma ở 5 trò từ bản 0.7.1.

## 0.7.1 — 28/11/2026
- TÊN VÕ SĨ bắt buộc trước mỗi lượt (kể cả Chơi tự do, Phần 61): võ sĩ gần đây chạm-1-lần, tên trùng → "tiếp tục / tạo mới", Fighter ID tự sinh, sửa tên sau trận; tên hiện trên màn kết quả và bảng xếp hạng.
- Mở khoá đủ 6 trò mặc định (cả dữ liệu lưu từ bản cũ).
- Màn kết quả: nền đặc (không xuyên thấu), phần đầu không bị đẩy mất, tối đa 8 ô chỉ số + "Xem thêm".
- Một lớp hiệu ứng: bỏ chữ "BỐP!" trùng ở 5 trò mới; thông báo lớn đo chữ thật để không tràn mép điện thoại; Boss: thông báo hạ xuống giữa thân, không đè thanh máu; hết ván dừng mọi chữ bay ("JACKPOT!" không còn đè màn kết quả).
- Smash Breaker: 4 lớp, khối cứng dần (trước: máy phá xong trong 12,6 s); điện thoại dọc tối đa 3 cột, chữ trên gạch cùng cỡ, tối đa 2 dòng, không cắt chữ.
- prototypes/party/: bản mẫu phong cách 3D tươi sáng (3 màn + bảng thử hiệu ứng) để duyệt hướng mỹ thuật.

## 0.7.0 — 28/11/2026
- 6 trò chơi độc lập + Game Mode Engine (thêm trò mới = 1 lớp + 1 dòng đăng ký); Salary Hunter là trò thứ 6.
- Custom Challenge Builder (admin.html), kế thừa SYSTEM→TENANT→EVENT→SESSION, phiên bản bất biến.
- API RBAC đa khách hàng (Cloudflare Pages Functions + D1), đồng bộ trạm idempotent.
- Phần thưởng/Power-up với 3 hệ số tách riêng; bảng xếp hạng 2 giải (Võ sĩ mạnh nhất / Thợ săn lương thưởng).
- Song ngữ VI/EN không tải lại trang; phông Be Vietnam Pro tự lưu trữ; sửa tận gốc lỗi cột chữ hẹp.
- Bảng điểm Punch Clown neo 14,5 % chiều cao sân khấu.
- Motion Recognition Engine (nền móng), trạng thái nhận diện, kiểm tra Upper/Full body.
- Giao diện game-show bước 2: design tokens, FX Manager duy nhất, nền sân khấu, bố cục 4 vùng, Boss 3D mẫu.
- Tắt ghép mặt người thật mặc định (C9).

## 0.4.0 — 28/11/2026
- Phần 52: điểm lớn giữa màn hình (phần tử HUD riêng, không chặn cú đấm), cỡ tự co giãn theo màn hình, 5 kiểu hiển thị,
  vị trí giữa / lệch lên / tự chỉnh, mờ đi khi đầu chú hề chạm vào; điện thoại dọc đặt vào khe giữa hai hàng hộp. Chỉnh trong Theme Studio.
- Phần 53: hệ thống Combo — 6 mốc mặc định (5/8/10/15/20/30), điểm thưởng một lần mỗi mốc mỗi chuỗi, không sót mốc khi hai tay cùng ghi điểm,
  4 quy tắc mất combo, giới hạn thưởng, thông báo riêng từng mốc tự tìm chỗ trống, kèn + giọng cổ vũ offline, mục COMBO trong Studio,
  thống kê combo trên màn kết quả, danh hiệu Vua Combo trên bảng thành tích. Lưu riêng điểm cơ bản / thưởng PERFECT / thưởng combo.
- Phần 54: nhận diện bằng Pose Landmarker (cổ tay, chạy được khi đeo găng) làm mặc định, chọn được trong Cài đặt; mốc thời gian theo lúc
  camera chụp khung; đo độ trễ từng khâu (Shift+D).
- Phần 55: PWA — manifest, biểu tượng găng 3D, service worker tải đủ tài nguyên kèm tiến trình, OFFLINE READY kiểm tra thật,
  lời mời cài theo nền tảng (Chrome/Edge, hướng dẫn iPhone/iPad, Zalo/Facebook), cập nhật an toàn (không bao giờ giữa ván),
  hiện dung lượng + xin lưu trữ bền vững, sao lưu / khôi phục dữ liệu bằng file.
- Sửa lỗi: câu trích dẫn đè lên thanh HUD trên điện thoại; mốc combo sai (< 2) bị kẹp thay vì loại.

## 0.3.0 — 27/11/2026
- White Label: giao diện riêng theo từng sự kiện (nền màu/gradient/ảnh ngang–dọc, logo trên mặt hộp, nội dung nhiều mục mỗi hộp,
  phông/màu/cỡ chữ, màu hộp, linh vật thay chú hề, bố cục). Ảnh lưu offline trong IndexedDB.
- Theme Studio: xem trước 6 loại màn hình, chạy thử không cần camera, kéo nền/hàng hộp, hoàn tác/làm lại, lưu có kiểm tra,
  tạo / nhân bản / thùng rác sự kiện.
- Phần 47: danh hiệu sau mỗi lượt (6 mức mặc định, sửa được theo sự kiện), màn hình CHÚC MỪNG toàn màn hình, lưu từng lượt.
- Phần 48 + 50: khởi động 10 giây, 5 cấp 20/30/30/20%, chú hề mặc định 60% và nhỏ dần 60→48%, vùng tính điểm chỉ ở MẶT,
  PERFECT HIT, Hitbox Editor + chế độ debug (Shift+D).
- Phần 51: bố cục điện thoại dọc 3+2, HUD gọn, vùng an toàn, xoay màn hình thì tạm dừng giữ điểm, giới hạn độ phân giải vẽ.
- Gen Z Arcade UI: màn hình chào toàn màn hình, logo 3D, găng tay SVG, nút nổi khối, hướng dẫn, bảng thành tích.
- Sửa lỗi: cơ sở dữ liệu sự kiện xung đột với kho tiếng kêu tự ghi.

## 0.2.0 — 27/11/2026
- Lõi gameplay mới: 5 hộp độc lập, nhiều chú hề cùng lúc, 5 cấp theo %, Easy/Medium/Hard, thời lượng 10–600 giây.
- Đồng hồ không phụ thuộc FPS; tạm dừng/khôi phục camera giữ điểm và dừng đồng hồ; đếm ngược 3 giây.
- Tính điểm một nguồn, chống tính trùng (punch ID, target ID), thống kê cuối ván.
- Nhận diện cú đấm: cooldown 170 ms, chu kỳ đấm–thu, va chạm quét, giữ lịch sử khi mất dấu ngắn.
- Camera/AI: song song, timeout, watchdog khung hình thật, không tải lại model giữa các lượt, bản sự kiện không dùng CDN.
- Bỏ tự tải lại trang. Nội dung mặc định DEADLINE / KPI / ÁP LỰC / HỌP HÀNH / TĂNG CA.
- Hộp 3D theo mẫu thiết kế, 5 chú hề dạng ảnh, hiệu ứng choáng có sao.
- Bộ kiểm thử tự động (`npm test`, 31 test).
