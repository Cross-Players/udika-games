# PUNCH CALM v0.9.0-rc.8: BÁO CÁO P0 "CAMERA TẠM MẤT HÌNH → TRANG BỊ THOÁT" + ENGINE TƯƠNG THÍCH TRÌNH DUYỆT NHÚNG

Trạng thái dùng trong báo cáo: **PASS** (có bằng chứng), **FAIL**, **PARTIAL**, **BLOCKED** (thiếu thiết bị hoặc quyền), **NOT TESTED**.
Không mục nào được đánh PASS chỉ dựa trên headless hay Playwright WebKit.

## 1. Bằng chứng lỗi
Ảnh chụp từ iPhone thật (Zalo/Facebook → games.udika.com.vn/punch-calm/, 16:52):
- Ván Khởi động đang chạy. Hộp đỏ hiện "Camera tạm mất hình — đang khôi phục. Đồng hồ đã dừng, điểm được giữ nguyên."
- **Cùng thời điểm đó, khung preview camera ở góc dưới phải VẪN HIỆN người chơi.** Vậy camera vẫn đang ra hình.
- Ngay sau đó trang bị đóng, Safari/WebView báo trang gặp sự cố liên tục.

## 2. Truy vết mã nguồn
Chuỗi thông báo nằm ở `src/i18n/vi.ts` với khoá `cam.stalled`. Luồng thực thi (bản rc.7 và các bản trước, cùng logic với bản production 0.8.x):

1. `CameraInput.checkStall()` chạy mỗi 1 giây (`setInterval`).
2. Nó đo `idle = now - lastFrameAt`. Nếu `idle ≥ STALL_MS (3000)` thì gọi `onHealth("stalled")`. Hàm này hiện thông báo trên và dừng đồng hồ.
3. **`lastFrameAt` chỉ được cập nhật khi AI xử lý xong một khung.** Trong `tick()` điều kiện là `readyState ≥ 2 && khung mới && this.tracker && !this.switchingCpu`. Vì vậy:
   - mô hình đang tải (`tracker` = null),
   - đang chuyển GPU → CPU (`switchingCpu`),
   - một lần suy luận chiếm luồng chính lâu (thường gặp ở lần chạy GPU đầu tiên trên iPhone),
   - hoặc `requestVideoFrameCallback` không gọi lại

   thì cả bốn trường hợp đều bị coi là "camera mất hình", **dù camera vẫn ra khung.**
4. Sau khi đã báo "stalled", mỗi giây `checkStall` gọi `revive("watchdog", revives >= 2)`. Từ lần thứ 2 trở đi là `forceReopen`: `stopCamera` rồi `openCamera` tức là gọi **getUserMedia lại**. Tối đa 5 lần, **không có giãn cách** ngoài chu kỳ 1 s cùng ân hạn 3 s sau mỗi lần thử.
5. Các lần mở lại không cần biết mô hình AI có đang tải hay đang chuyển CPU hay không. Hai việc nặng bộ nhớ nhất của trang (khởi tạo WASM hoặc WebGL cho MediaPipe, và luồng camera mới) có thể chạy chồng lên nhau.

Trả lời các câu hỏi điều tra:

| Câu hỏi | Kết luận | Căn cứ |
|---|---|---|
| Điều kiện nào kích hoạt thông báo? | AI không xử lý xong khung nào trong 3 s | mã `checkStall` / `tick` (mục 2) |
| Có nhầm "mất nhận diện / AI chậm" với "mất video frame" không? | **CÓ**. Watchdog dùng thời điểm AI xử lý xong, không dùng tín hiệu từ camera | mã + ảnh: preview vẫn có hình khi thông báo hiện |
| Camera thật sự bị ngắt, hay chỉ inference chậm/dừng? | Theo ảnh: camera **không** bị ngắt (preview có hình). Còn AI dừng vì lý do nào (tải mô hình / chuyển CPU / suy luận GPU treo) thì **CHƯA XÁC MINH**: cần log thiết bị thật (mục 6) | |
| Watchdog có timeout quá ngắn không? | 3 s là ngắn so với lần suy luận GPU đầu tiên và việc tải mô hình CPU trên iPhone. Vấn đề chính vẫn là **đo sai tín hiệu**, không nằm ở con số | |
| Có gọi getUserMedia nhiều lần không? | **CÓ**. Từ lần khôi phục thứ 2, mỗi lần đều tắt rồi xin lại camera (tối đa 4 lần mở lại trong khoảng 15 s) | mã `checkStall` |
| Có tự khởi tạo lại MediaPipe không? | Chỉ khi có ≥ 3 lỗi suy luận liên tiếp (chuyển CPU, đã đóng GPU trước). Watchdog không tạo lại mô hình | mã `onDetectError` |
| Có nhiều tiến trình recovery chạy đồng thời không? | Không. Đã có khoá `reviving` nhưng các lần thử **nối tiếp nhau** liên tục | mã |
| Có giải phóng tài nguyên cũ trước khi tạo mới không? | Có `stopCamera` trước, nhưng **không** gỡ `video.srcObject`, và **không** bỏ được stream mở muộn của phiên cũ (chưa có token phiên) | mã |
| Có vòng lặp reload trang không? | Không. `CameraInput` không gọi `location.reload` (đã có test RC8-08). Thông báo "sự cố liên tục" là do **WebKit** tự tải lại sau khi tiến trình WebContent hoặc GPU bị kết thúc | |
| Bộ nhớ có tăng đột ngột sau khi recovery chạy không? | **CHƯA ĐO ĐƯỢC** (iOS không có `performance.memory`; cần Web Inspector qua cáp Mac hoặc log thiết bị) | |

**Nguyên nhân gốc đã xác minh:** bộ giám sát nhận định sai trạng thái camera (đánh đồng AI không chạy với camera mất hình), rồi kích hoạt chuỗi mở lại camera liên tục, không giãn cách, có thể chồng lên việc tải hoặc chuyển mô hình AI.

**Chưa xác minh (cần log iPhone thật):**
1. Vì sao AI ngừng xử lý trong khoảng 2–3 s đầu ván.
2. Thứ trực tiếp khiến WebKit giết tiến trình: lần getUserMedia lặp lại, việc tạo mô hình CPU, hay tiến trình GPU tự sập. Báo cáo WebKit 321693 (PoseLandmarker GPU cùng camera làm tiến trình GPU bị kết thúc) cho thấy khả năng thứ ba có thật, nhưng chưa có log của chính thiết bị này.

## 3. Sửa đổi (rc.8)

### 3.1. Trạng thái camera tách biệt (`src/input/cameraHealth.ts`, mô-đun thuần, có kiểm thử)
Các trạng thái: INITIALIZING, CAMERA_READY, AI_WARMUP, TRACKING, NO_HAND_DETECTED, LOW_CONFIDENCE, INFERENCE_SLOW, FRAME_STALLED, CAMERA_INTERRUPTED, RECOVERING, RECOVERY_FAILED.
- **Tín hiệu camera** (đo độc lập với AI):
  - `track.readyState` (ended → INTERRUPTED);
  - `mute` kéo dài ≥ 1,5 s (iOS mute track khi có cuộc gọi hoặc Siri);
  - khung mới đo bằng hai nguồn: `requestVideoFrameCallback` **và** `video.currentTime` tăng. Nguồn thứ hai vẫn đúng khi AI đang chiếm luồng chính.
  - Không có khung mới ≥ 2,5 s → FRAME_STALLED; ≥ 6 s → CAMERA_INTERRUPTED.
- **Tín hiệu AI:**
  - mô hình đang tải hoặc đổi backend → AI_WARMUP;
  - camera có hình nhưng AI không xong khung nào ≥ 2 s → INFERENCE_SLOW.
- NO_HAND_DETECTED và LOW_CONFIDENCE vẫn do cổng tính điểm xử lý như trước (không tay, chất lượng hình kém). Chúng **không bao giờ** dẫn tới việc khởi động lại camera.

### 3.2. Bộ khôi phục (`RecoveryPlanner` + `CameraInput.check`)
- Mỗi lần kiểm tra chỉ chọn **một** hành động. Toàn trang có **một** khoá khôi phục (`reviving`).
- FRAME_STALLED: chỉ `play()` lại, tối đa 2 lần, cách nhau 1,5 s. **Không** mở lại camera.
- CAMERA_INTERRUPTED: mở lại camera tối đa **3 lần**, cách nhau **1,5 s → 4 s → 8 s**. **Không bao giờ** mở lại khi mô hình AI đang tải hoặc đổi backend.
- Hết số lần thử → RECOVERY_FAILED. Trong game hiện **nút "📷 KẾT NỐI LẠI CAMERA"**: không tải lại trang, không chuyển trình duyệt. Mỗi lần bấm cho một vòng thử mới, vẫn có giới hạn.
- INFERENCE_SLOW: không đụng tới camera hay mô hình. Nếu kéo dài ≥ 3 s thì chỉ khởi động lại **chuỗi xử lý khung** (chuỗi cũ tự dừng theo số hiệu), tối đa 1 lần / 3 s.
- Token phiên stream: stream mở xong sau khi phiên đã bị huỷ thì bị tắt ngay. Sự kiện `ended`/`mute` của track cũ bị bỏ qua.
- Thứ tự giải phóng: `stopCamera(cũ)` → `video.srcObject = null` → `getUserMedia` mới.
- Hết sự cố phải có hình liên tục ≥ 0,8 s mới cho chơi tiếp (không nhấp nháy dừng/chạy).
- Không cộng điểm khi chưa ổn: `CameraInput` không phát cú đấm khi health ≠ ok. Game dừng đồng hồ với **hai lý do riêng** ("camera" và "ai") và hiện thông báo khác nhau. AI chậm hiện: "AI đang xử lý chậm — camera vẫn bình thường…". Điểm được giữ nguyên.
- Không có reload trang ở bất kỳ nhánh nào.

### 3.3. Engine tương thích trình duyệt nhúng (yêu cầu "UNIVERSAL IN-APP BROWSER")
- Phát hiện năng lực: secure context, getUserMedia, rVFC, WASM, SIMD, WebGL2, Worker, storage, WebSocket. Không bắt buộc SAB, threads hay WebGPU.
- Hồ sơ hiệu năng SAFE / BALANCED / HIGH. WebView iOS (Zalo/Facebook/Messenger) khởi đầu **SAFE + AI chạy CPU** (WASM SIMD): camera 640×480 @30, DPR ≤ 1. **Cùng mô hình, cùng ngưỡng nhận diện**, chỉ khác nơi tính toán, nên độ nhạy không bị hạ.
- Chỉ hạ hồ sơ khi hiệu năng kém kéo dài (hysteresis 5 s, nghỉ 15 s).
- Mỗi chế độ chỉ một mô hình. Đổi Pose ↔ Hand thì đóng mô hình cũ trước. Camera có khoá mở và thử ràng buộc đơn giản dần có giới hạn; lỗi từ chối quyền thì dừng, không hỏi lặp.
- Chống vòng lặp sập:
  - dấu giai đoạn ghi đồng bộ trước mỗi việc nặng;
  - lần mở sau phát hiện được phiên trước bị đóng đột ngột ở giai đoạn nào;
  - sập 1 lần → SAFE; sập lại (hoặc iOS + GPU) → SAFE + CPU;
  - lưu checkpoint điểm 2 s / lần để báo lại cho người chơi;
  - **không tự reload**.
- Giai đoạn khởi động APP_READY → PERMISSION_REQUESTED → CAMERA_READY → MODEL_LOADING → MODEL_READY → AI_WARMUP → PLAY_READY → PLAYING, có thời gian thật (không thanh tiến trình giả).
- **Trang chẩn đoán `diag.html`** (`/punch-calm/diag.html`):
  - bảng năng lực thiết bị và cảnh báo phiên trước bị sập;
  - bài A (camera), B (AI tay), C (AI pose), D (cả hai), E (đồ hoạ);
  - F và G vào game với `?perf=safe` / `?perf=high`;
  - H và I cần máy chủ cục bộ;
  - Sao chép / Tải về / Chia sẻ log, Xoá dấu sự cố.
  - Log chỉ lưu cục bộ, giới hạn ~120 KB / 400 dòng. **Không chứa hình ảnh**, không gửi lên máy chủ.
- Chạy được dưới `/punch-calm/`: mọi tài nguyên dùng đường dẫn tương đối; service worker và manifest theo thư mục con. `scripts/check-base.mjs` chặn build nếu còn đường dẫn về gốc tên miền. Bản web **tự host WASM và 2 mô hình AI** nên không phụ thuộc CDN trong WebView.
- Build ID nằm trong `<meta name="pc-build">`, `BUILD_INFO.json` và trang chẩn đoán.

## 4. Kiểm thử

| Mục | Trạng thái | Bằng chứng |
|---|---|---|
| Kiểm thử đơn vị (227, gồm RC8-01…11) | PASS (Linux + Windows 10) | `npm test` |
| RC8-05/06: AI chậm hoặc đang tải ≠ camera mất; lỗi camera chỉ từ tín hiệu camera | PASS | tests/rc8.test.cjs |
| RC8-07: giãn cách, giới hạn 3 lần, không mở lại khi mô hình đang tải, FAIL → nút kết nối lại | PASS | tests/rc8.test.cjs |
| RC8-08: một khoá, token phiên, giải phóng trước khi mở, không reload, không cộng điểm khi chưa ổn | PASS (kiểm mã) | tests/rc8.test.cjs |
| **Tích hợp trên Chromium thật** (`qa/camera_recovery.py`): CameraInput thật, camera giả của Chromium, mô hình AI giả | **PASS 6/6** | `qa/show/camera_recovery_rc8.txt` |
| ↳ S2 (**đúng tình huống ảnh lỗi**): camera vẫn có hình, AI ngừng xử lý 7 s | PASS: không báo "camera mất hình", không gọi lại getUserMedia (1 lần duy nhất); chỉ báo "AI đang xử lý chậm", hết thì chơi tiếp | |
| ↳ S3: track camera bị kết thúc | PASS: báo mất hình → mở lại 1 lần → chơi tiếp sau ~1,5 s | |
| ↳ S4: camera không mở lại được | PASS: 3 lần mở lại, cách ~1,9 s rồi ~4 s, sau đó RECOVERY_FAILED (nút kết nối lại); bấm khi camera rảnh → chơi tiếp | |
| ↳ S5: video tạm dừng | PASS: chỉ play() lại, không xin camera mới | |
| ↳ Tài nguyên | PASS: 1 mô hình suốt bài, không lỗi trang, không reload | |
| Lỗi do chính kiểm thử tích hợp phát hiện (đã sửa trước khi đóng gói) | mở lại thất bại làm stream = null → trạng thái rơi về INITIALIZING → bộ khôi phục dừng, game có thể chạy tiếp khi không có camera. Sửa: đang chạy mà không có stream = CAMERA_INTERRUPTED (RC8-11). Video vừa ngừng bị báo "AI chậm" 0,5 s trước "camera đứng": sửa (RC8-10) | |
| Build Windows 10 thật (commit bddc1a9): `npm test` 227/227, 2 gói offline (kiểm offline ĐẠT, đủ node.exe + WASM + 2 mô hình), bản web /punch-calm/ (check-base ĐẠT) | PASS | `BAO_CAO_DONG_GOI.txt`, mã thoát 0 |
| Trình duyệt trên máy Windows (khung trình duyệt của Claude): `diag.html` và game tải đúng dưới `/punch-calm/`, Build ID đúng, mọi tài nguyên nằm dưới `/punch-calm/` (trừ `/api/plays` — bộ đếm lượt tuỳ chọn, 404 một lần rồi tự tắt) | PASS | |
| ↳ Bài A–D trên máy đó | BLOCKED: trình duyệt không thấy camera nào (`enumerateDevices` chỉ có loa). Ghi nhận đúng hành vi: thử 3 ràng buộc rồi báo "Không tìm thấy camera nào", không lặp, có log | |
| Đăng ký service worker dưới `/punch-calm/` trên trình duyệt thật | NOT TESTED: khung trình duyệt từ chối đăng ký SW ("unknown error"); tệp sw.js phục vụ đúng (200, danh sách tài nguyên tương đối) | |
| **iPhone thật trong Zalo** | **NOT TESTED / BLOCKED**: không có iPhone điều khiển được từ phiên này | |
| **iPhone thật trong Facebook / Messenger** | **NOT TESTED / BLOCKED** | |
| Android thật trong Zalo / Facebook | **NOT TESTED / BLOCKED** | |
| Video quay màn hình trong Zalo/FB trước / sau | **BLOCKED**: cần người kiểm thử | |

**Bảng tương thích thiết bị:** chưa có dòng nào được xác nhận trên máy thật. Không khẳng định tương thích với bất kỳ phiên bản Zalo/Facebook nào cho tới khi có log từ mục 6.

### 4b. Gói đã build (commit bddc1a9)
| Tệp | SHA-256 |
|---|---|
| PunchCalm-Web-0.9.0-rc.8-punch-calm.zip (21,2 MB, 74 tệp) | 28628e5dfe7b26ec92724b5e407fbd34a9ca4a4cd9c96d44f4aa49bf270ae112 |
| PunchCalm-Offline-0.9.0-rc.8-NguoiLon.zip (52,4 MB) | 2458ac4bf8c9aa0617a20ee35f3f2ce59f29f5b5d7c363763d361933744ca867 |
| PunchCalm-Offline-0.9.0-rc.8-TreEm.zip (52,4 MB) | 6030259b88aa319756d9c5de0ce747644ca9b7b2b8b9ea7702de0abdd01cf8b6 |

## 5. Tệp thay đổi chính
- Mới:
  - `src/input/cameraHealth.ts`, `src/env/capabilities.ts`, `src/perf/profile.ts`, `src/perf/runtime.ts`
  - `src/diag/diag.ts`, `src/diag/page.ts`, `diag.html`
  - `scripts/check-base.mjs`, `scripts/package-web.mjs`, `tests/rc8.test.cjs`
- Sửa:
  - `src/input/cameraInput.ts` (watchdog → health/recovery engine), `src/input/camera.ts` (khoá mở, ràng buộc theo hồ sơ, thử giới hạn)
  - `src/game/Game.ts` (lý do dừng "camera" / "ai"), `src/main.ts` (nút kết nối lại, giai đoạn, checkpoint, khôi phục sau sập)
  - `src/render/*`, `src/ui/fireworks.ts`, `src/modes/*`, `src/art/party.ts` (DPR theo hồ sơ)
  - i18n vi/en; đường dẫn tương đối (`voice.ts`, `builtins.ts`, `config.ts`, `choose.ts`, `handTracker.ts`, `pwa.ts`, `*.html`)
  - `public/sw.js`, `public/manifest.webmanifest`, `scripts/build-sw.mjs`
  - `vite.config.ts` (Build ID, trang diag), `package.json` (`build:web`), `builder/tao-bo-chay-offline.ps1` (bước 70 bản web khi `PC_WEB=1`)
- Không đổi: luật, điểm, độ khó, mô hình và ngưỡng nhận diện.

## 6. Hướng dẫn kiểm thử trên iPhone thật (người kiểm thử làm, khoảng 10 phút)
1. Lập trình viên deploy ZIP `PunchCalm-Web-0.9.0-rc.8-punch-calm.zip` vào `games.udika.com.vn/punch-calm/`. Mở `…/punch-calm/BUILD_INFO.json` để xác nhận đúng phiên bản và commit.
2. Gửi link **`https://games.udika.com.vn/punch-calm/diag.html`** qua Zalo. Mở **trong Zalo** (không chuyển Safari). Bấm lần lượt A → B → C → D → E. Mỗi bài ghi lại kết quả hiện trên màn hình.
3. Bấm F (game, hồ sơ SAFE). Chơi 1 ván đủ thời gian. Quay màn hình (Trung tâm điều khiển → Ghi màn hình).
4. Nếu trang bị đóng: mở lại link `diag.html`. Banner "Lần trước trang bị đóng đột ngột ở giai đoạn …" sẽ hiện. Bấm **Chia sẻ log** hoặc **Sao chép** rồi gửi lại cho kỹ thuật.
5. Lặp lại bước 2–4 trong Facebook / Messenger.
6. Gửi video và log. Từ log sẽ xác định được hai điểm "chưa xác minh" ở mục 2.

## 7. Rollback
- Web: deploy lại thư mục `/punch-calm/` bản production đang chạy (0.8.0 của lập trình viên; **giữ một bản sao trước khi deploy rc.8**). Service worker rc.8 dùng tên bộ nhớ đệm theo phiên bản; bản cũ ghi đè `sw.js` thì trình duyệt cập nhật ở lần mở kế tiếp.
- Mã nguồn: tag `v0.9.0-rc.7`.
- Offline: dùng lại ZIP rc.7 (SHA-256 trong báo cáo rc.7).
