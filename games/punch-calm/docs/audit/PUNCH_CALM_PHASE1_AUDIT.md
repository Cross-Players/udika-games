# PUNCH CALM — PHASE 1: FULL AUDIT

Ngày kiểm toán: 28/11/2026. Bản mã: commit `ec940d7` (6 commit trong lịch sử Git). Có thêm 3 file mới chưa commit (xem mục 0).

## 0. Phạm vi và giới hạn — nói rõ trước

**Đã đọc:**
- Toàn bộ `src/` (≈13.800 dòng TypeScript), `worker.js`, `functions/api/plays.js`, `wrangler.jsonc`, `scripts/`, `public/sw.js`, `tests/` (9 file test).
- `docs/` (ARCHITECTURE, BUG_REGISTER, FIX_REPORT, TEST_RESULTS, HUONG_DAN_LAP_TRINH_VIEN).
- `docs/yeu-cau/01…19`: bản sao các prompt đã nhận.
- Các yêu cầu gửi trong cuộc hội thoại này: Đa chế độ + Builder + phân quyền; Salary Hunt & Power-up; Salary Hunter là chế độ 6; Master Audit.
- `git log` (6 commit).

**Không đọc được:**
- **Phần 54 bị cắt** ở dòng 118 (`11_phan_54_..._BI_CAT.md`). Phần còn lại tôi chưa từng nhận.
- **Phần 60** chưa từng nhận.
- Không có lịch sử prompt nào ngoài repo và cuộc hội thoại này.

**Không có thiết bị thật:** mọi kiểm thử chạy trên Linux + Chromium headless, camera giả (`--use-fake-device-for-media-stream`). Không có iPhone, iPad, Android, webcam ngoài, găng boxing hay video thật. Mọi mục "trên thiết bị thật" đều là **NOT VERIFIED**.

**Thay đổi chưa commit lúc bắt đầu audit:** chỉ thêm, không phá.
- `src/challenge/schema.ts` (mới).
- `src/modes/types.ts` (mới).
- `src/engine/score.ts`: thêm `bonus()`, `finalBonus()`, tham số `basePoints` / `scoreMult` (giá trị mặc định giữ nguyên hành vi cũ) và trường `modeBonus` / `ext`.

## 1. Kiến trúc hiện tại (thực tế trong mã)

```
index.html (1 trang, người chơi + Studio chung một bundle)
 └─ src/main.ts ── điều phối UI
     ├─ input/   camera.ts (getUserMedia) → cameraInput.ts (1 CameraInput) → handTracker.ts (MediaPipe Pose | Hand)
     │           → fistMath.ts → punchDetector.ts (FSM cú đấm) ; playerLock.ts (khoá 1 người) ; quality.ts (cổng chất lượng)
     │           mouseInput.ts (chuột/chạm)
     ├─ game/    Game.ts (vòng lặp, trạng thái, blockers) → BoxManager.ts (5 hộp) → resolvePunch.ts (hitbox mặt)
     ├─ engine/  score.ts (ScoreEngine — nguồn điểm duy nhất), combo.ts, rules.ts, difficulty.ts, ranking.ts
     ├─ render/  renderer.ts (Canvas 2D)
     ├─ theme/   theme.ts, events.ts (sự kiện LOCAL), plays.ts (kết quả LOCAL), db.ts (IndexedDB), assets.ts
     ├─ studio/  studio.ts (Theme Studio), characterStudio.ts, characterEditor.ts (Phần 56)
     ├─ character/ (thư viện nhân vật, xử lý ảnh)
     ├─ pwa/     pwa.ts, backup.ts ; public/sw.js
     └─ ui/      hud, result, home (bảng xếp hạng local), diagnostics (Kiểm tra camera) ...
Backend: worker.js + functions/api/plays.js — CHỈ đếm số lượt chơi (KV "QUOTA"). Không có DB, tài khoản, tenant.
Bên ngoài: Google Apps Script (FEEDBACK_URL) — nhận báo lỗi/góp ý, cấp danh sách câu "keep calm".
```

## 2. Bảng kiểm toán

Trạng thái: **DONE AND VERIFIED** · **IMPLEMENTED BUT NOT VERIFIED** · **PARTIALLY IMPLEMENTED** · **NOT IMPLEMENTED** · **BROKEN** · **CONFLICTING REQUIREMENTS**.

"VERIFIED" ở đây nghĩa là: có test tự động hoặc kiểm thử headless đã chạy và đạt. Không có nghĩa là đã thử trên thiết bị thật.

### 2.1 Camera và AI

| Hạng mục | Yêu cầu | Trạng thái thực tế | Bằng chứng / lỗi / phần thiếu | Ưu tiên |
|---|---|---|---|---|
| Camera thường | getUserMedia, chọn camera | IMPLEMENTED BUT NOT VERIFIED | `input/camera.ts` (ưu tiên 1280×720@60, chế độ máy yếu 640×480). Chỉ chạy với camera giả. | P1 |
| Găng boxing | không phụ thuộc ngón tay | IMPLEMENTED BUT NOT VERIFIED | `handTracker.ts` PoseTracker + `fistMath.poseFist` (cổ tay + ngón trỏ/út của Pose, không dùng khớp ngón Hand). **Chưa có video găng thật.** | P0 |
| Trái / phải | phân biệt tay | IMPLEMENTED BUT NOT VERIFIED | `fistMath.poseToBody` (đã lật gương). | P1 |
| Cổ tay, khuỷu, vai, quỹ đạo | | IMPLEMENTED | `playerLock.ts` Body có vai/khuỷu/cổ tay; `punchDetector.ts` có quỹ đạo `from→to`. | — |
| Cú đấm thật | không chỉ "tay di chuyển" | IMPLEMENTED, chỉ test tổng hợp | FSM vận tốc + phải thu tay về mới tính cú tiếp (`punchDetector.ts`); `tests/punchDetector.test.cjs` dùng chuỗi toạ độ tổng hợp. **Chưa đo trên video có nhãn.** | P0 |
| Không cộng khi trượt | | DONE AND VERIFIED | `resolvePunch.ts` chỉ vùng mặt; `tests/engine.test.cjs`; QA headless Phần 56 (hitbox). | — |
| Không cộng một cú nhiều lần | | DONE AND VERIFIED | `ScoreEngine.registerPunch` (punch id) + `scoredTargets`; test engine. | — |
| Không nhận tay người xem | | **PARTIALLY IMPLEMENTED** | Chế độ **Pose**: `PlayerLock` + vùng chơi, test tổng hợp `tests/camera-audit.test.cjs`. Chế độ **Hand** (`cameraInput.ts`, nhánh `mode==="hand"`) **không có** khoá người chơi → có thể nhận tay người xem. | **P0** |
| Một Active Player, khoá ID | | IMPLEMENTED BUT NOT VERIFIED | MediaPipe không cấp tracking ID, nên ID do `PlayerLock` tự gán bằng liên kết vị trí + kích thước vai. Không tự chuyển sang người khác; mất dấu quá 3 s thì phải nhân viên khoá lại. | P0 |
| Mất tracking → dừng tính điểm | | IMPLEMENTED, test tổng hợp | `TrackBlock` → `Game.setBlocker("track")` dừng đồng hồ + khoá điểm. | P0 |
| Không nhận diện khuôn mặt | | DONE | Không có model khuôn mặt. `imageOps.skinFaceBox` chỉ dùng để gợi ý hitbox khi sửa **ảnh nhân vật**, không chạy trên camera. | — |
| Khởi tạo trước (pre-warm) | | PARTIALLY IMPLEMENTED | Có `CameraInput.standby()`. **Chưa có** luồng trạm: tự bật chờ khi mở trang → CHƠI NGAY 1 chạm → tự quay về chờ. | P1 |
| ≤ 5 giây, 95% lượt | | NOT IMPLEMENTED (đo lường) | Chưa đo thời gian vào chơi. | P1 |
| Độ nét / sáng / ngược sáng | | IMPLEMENTED BUT NOT VERIFIED | `input/quality.ts` (Laplacian, độ sáng, tương phản, tỉ lệ ngược sáng) + test. Ngưỡng **chưa hiệu chỉnh** bằng camera thật. | P1 |
| FPS / độ trễ | | IMPLEMENTED BUT NOT VERIFIED | `input/latency.ts`, bảng Kiểm tra camera `ui/diagnostics.ts` (Shift+C). | P1 |
| Đo nhận nhầm / bỏ sót | video gắn nhãn, TP/FP/FN | **NOT IMPLEMENTED** | Chưa có công cụ, chưa có video. | **P0** |
| CPU/GPU, chạy dài | | NOT VERIFIED | Chưa chạy thử 8 giờ liên tục. | P1 |
| Thiết bị mục tiêu | iPhone/iPad/Android/webcam | NOT VERIFIED | Chưa kiểm thử. | P0 |

### 2.2 Sáu chế độ chơi

| Hạng mục | Trạng thái | Bằng chứng / thiếu | Ưu tiên |
|---|---|---|---|
| MODE 01 Punch Clown | DONE AND VERIFIED (headless) | `game/*`, `render/renderer.ts`. Test engine/combo/score-display/character; QA headless Phần 52/53/56. | — |
| MODE 02 Boxing Bag | NOT IMPLEMENTED | Mới có schema (`src/challenge/schema.ts`, chưa commit). | P1 |
| MODE 03 Target Rush | NOT IMPLEMENTED | như trên | P1 |
| MODE 04 Smash Breaker (HP) | NOT IMPLEMENTED | như trên | P1 |
| MODE 05 Boss Fight | NOT IMPLEMENTED | như trên | P1 |
| MODE 06 Salary Hunter | NOT IMPLEMENTED | như trên | P1 |
| Game Mode Engine chung | NOT IMPLEMENTED | `src/modes/types.ts` mới có giao diện. `Game.ts` gắn chặt `BoxManager`. | P1 |
| Đổi chế độ không khởi tạo lại camera | NOT IMPLEMENTED (chưa có chế độ) | Lưu ý: đổi **cách nhận diện** Pose↔Hand thì hiện tại tạo lại `CameraInput` + tải lại model (`main.ts`, nút camera). Đổi chế độ chơi phải dùng lại camera. | P1 |

### 2.3 Power-up, Reward, Salary Hunter

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| POWER x2/x3/x4, SUPER PUNCH, ENERGY, MEGA ENERGY | NOT IMPLEMENTED | Đã có schema; chưa có runtime. |
| 3 hệ số tách riêng (sát thương / điểm / giá trị thưởng) | NOT IMPLEMENTED | Schema: `damageMult`, `scoreMult` (POWER) và `rewardMult` (GOLD) là 3 trường riêng. |
| HP + làm tròn lên | NOT IMPLEMENTED | Schema có `punchesToBreak()`. |
| Reward Drop (bag/smash/boss) | NOT IMPLEMENTED | |
| Hai chỉ số: Điểm phá huỷ vs Lương thưởng | NOT IMPLEMENTED | `ModeStats` tách `rewardTotal` khỏi `score` (chưa commit). |
| Bảng xếp hạng thưởng, TOP 3 | NOT IMPLEMENTED | `engine/ranking.ts` chỉ xếp theo điểm → trúng → chính xác. |

### 2.4 Custom Challenge Builder

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| Tuỳ biến Punch Clown | PARTIALLY IMPLEMENTED | Theme Studio (`studio/studio.ts`): tên game, nền, logo, màu, chữ, nhân vật (Phần 56), thời gian, độ khó, combo (`engine/rules.ts`). **Thiếu:** "hiệu ứng khi đấm trúng" chỉ chỉnh được mức hiệu ứng combo. |
| Game Library, tạo/sửa/xoá/nhân bản/sắp xếp/xem trước/nháp/xuất bản/lưu mẫu/gán sự kiện cho 6 chế độ | NOT IMPLEMENTED | |
| Schema validation | PARTIALLY | `validateChallenge()` (chưa commit, chưa test). |
| Giao diện quản trị tách khỏi màn hình chơi | **NOT IMPLEMENTED** | Theme Studio hiện mở **ngay trong trang chơi** (`index.html`), cùng bundle. |

### 2.5 Phân quyền, đa doanh nghiệp

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| Tenant, user, role, permission, audit log | **NOT IMPLEMENTED** | `worker.js` chỉ có `/api/plays` (đếm lượt). Không DB, không đăng nhập. |
| Kiểm tra quyền ở backend | NOT IMPLEMENTED | — |
| Bảo vệ cài đặt trạm trên máy | **NOT IMPLEMENTED (lỗ hổng vận hành)** | Theme Studio, Character Studio, Kiểm tra camera và nút tắt "Thi chính thức" đều mở được bởi bất kỳ ai cầm máy. Ở chế độ thi chính thức, phím Shift+C bị tắt nhưng nút trong Cài đặt vẫn còn. Khoá trạng thái sự kiện trong Character Studio chỉ là khoá ở giao diện. |
| Nội dung không dùng chung giữa doanh nghiệp | **PARTIALLY / vi phạm** | Câu "keep calm" từ xa (`data/quoteSource.ts`) lấy từ **một** Google Sheet chung cho mọi máy, không theo sự kiện / doanh nghiệp. |

### 2.6 Sự kiện, Offline, Online

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| Sự kiện local (tạo/nhân bản/thùng rác/trạng thái) | DONE AND VERIFIED | `theme/events.ts`, `tests/theme.test.cjs`. |
| PWA offline (cài, mở lại không mạng, cập nhật an toàn) | DONE AND VERIFIED (Chromium) | `pwa/pwa.ts`, `public/sw.js`, QA `pwa55.py`. **iOS Safari chưa thử.** |
| Lưu kết quả local, không ghi đè | DONE AND VERIFIED | `theme/plays.ts` (đọc lại sau khi ghi). |
| Sao lưu / khôi phục file | DONE AND VERIFIED (headless) | `pwa/backup.ts` |
| Snapshot cấu hình khi xuất bản sự kiện | PARTIALLY | Nhân vật được chép vào `theme.characters` (Phần 56). Chưa có snapshot thử thách. |
| Đồng bộ online, idempotency, retry, nhiều trạm | NOT IMPLEMENTED | |
| Offline Arena (giải đấu, lượt/người, xếp hạng best/sum/avg, xuất file, gộp trạm) — Phần 59/61 | NOT IMPLEMENTED | `home.ts` chỉ có bảng xếp hạng local + Vua Combo. |
| Online Arena 2000 thiết bị — Phần 57/58 | NOT IMPLEMENTED | Nút "THI ĐẤU" đang tắt "Sắp có" (`index.html:122`). |

### 2.7 Giao diện người chơi

| Hạng mục | Trạng thái |
|---|---|
| CHOOSE YOUR CHALLENGE (6 thẻ, tên lấy từ cấu hình, ẩn chế độ tắt, bỏ qua khi chỉ 1 chế độ) | NOT IMPLEMENTED |
| Responsive (Punch Clown) | DONE AND VERIFIED headless (5 kích thước). Thiết bị thật: NOT VERIFIED. |

## 3. Trả lời 20 câu hỏi kiểm toán kiến trúc (mục X)

1. **Nhiều hệ thống tính điểm?** Không. Chỉ có `ScoreEngine`. Lệch nhỏ: kỷ lục cá nhân lưu ở localStorage theo thời lượng (`Game.readBest`), tách khỏi kho kết quả IndexedDB. Hai nguồn này có thể lệch nhau sau khi khôi phục backup.
2. **Nhiều hệ thống camera?** Không. Chỉ có `CameraInput`; bảng Kiểm tra camera dùng lại chính đối tượng đó.
3. **Nhiều thuật toán cú đấm?** Một `PunchDetector`. Có **hai bộ theo dõi tay** (Pose / Hand) cấp đầu vào cho nó. Bộ Hand không có khoá người chơi → xem xung đột C8.
4. **Hardcode?** Không có tên khách hàng trong mã. Phần cố định: 5 hộp, danh sách câu mặc định, URL Apps Script.
5. **Dữ liệu trùng?** Bản chép nhân vật trong từng sự kiện là cố ý (snapshot). Cài đặt trạm (vùng chơi, chuẩn hình) lưu theo **thiết bị**, đúng ý đồ.
6. **Quyền chỉ ở frontend?** Có. Khoá Character Studio theo trạng thái sự kiện và chế độ thi chính thức chỉ là khoá giao diện. Hiện chưa có quyền ở backend nào.
7. **Race condition?** Đã có: chống bấm bắt đầu 2 lần (`Game.starting`), guard phiên bản khi áp giao diện / nhân vật, PWA không cập nhật giữa ván. Rủi ro mới cần test: mở bảng Kiểm tra camera (gọi `standby()`) đúng lúc người chơi bấm vào chơi.
8. **Cộng điểm hai lần?** Đã chặn bằng punch id và target id; có test.
9. **Tracking nhầm người?** Có rủi ro ở chế độ Hand (P0).
10. **Reset lượt?** `start()` reset điểm, combo, thứ tự nhân vật; `stop()` xoá khoá người chơi. Đã test.
11. **Đổi chế độ giữa hai lượt?** Chưa có chế độ để kiểm.
12. **Chuyển sự kiện?** `applyTheme` bị từ chối khi đang chơi; có test.
13. **Cấu hình đổi giữa ván?** Thể lệ combo chốt lúc bắt đầu ván; có test.
14. **Mất mạng?** Lúc chơi không gọi mạng. Gọi `/api/plays` và tải câu đều bỏ qua khi lỗi; tải câu có timeout 6 s.
15. **Đồng bộ?** Chưa có.
16. **Bảo mật dữ liệu:**
    - `innerHTML` chỉ dùng với chuỗi tĩnh; nội dung người dùng đi qua `textContent` hoặc canvas.
    - Báo lỗi gửi breadcrumb (không ảnh, không video) lên Apps Script công khai.
    - `/api/plays` POST không xác thực, có thể bị spam số đếm (tác động thấp).
17. **Giấy phép thư viện / AI model:**
    - `@mediapipe/tasks-vision`: Apache-2.0.
    - File model `.task` (pose_landmarker_lite, hand_landmarker): tải từ storage.googleapis.com. Điều khoản thương mại của chính **bundle model** chưa được Google ghi rõ trên trang hướng dẫn; đã có người hỏi đúng câu này trên diễn đàn Google AI. → **Cần pháp lý xác nhận** trước khi bán.
18. **Tài nguyên hình / âm thanh:** repo **không có hồ sơ nguồn gốc** cho `public/img/clowns/*.webp` và `public/audio/grunts/*.m4a`. Ảnh mẫu `public/img/characters/*` là ảnh tự vẽ trong Phần 56. → Cần UDIKA xác nhận quyền sử dụng.
19. **Chạy dài:** chưa thử ngâm 8 giờ. Bộ đệm (marks, mask nhân vật) có giới hạn, nhưng chưa đo bộ nhớ thực tế.
20. **Nhiều trạm đồng thời:** mỗi trạm độc lập, không có gộp. Không giả định tự đồng bộ.

## 4. Thứ tự sửa chữa đề xuất (an toàn, không phá)

| # | Việc | Lý do | Rủi ro phá vỡ |
|---|---|---|---|
| 1 | **P0** — Chế độ Hand bị chặn ở trạm / thi chính thức (bắt buộc Pose có khoá người chơi); có cảnh báo trong Cài đặt | đóng lỗ hổng nhận tay người xem | thấp |
| 2 | **P0** — Mã PIN nhân viên trên máy, khoá Studio / Kiểm tra camera / tắt thi chính thức (ghi rõ: tiện vận hành, **không phải** bảo mật) | khách không tự đổi cài đặt trạm | thấp |
| 3 | P1 — Game Mode Engine + Reward / Power-up System + 5 chế độ mới (Clown giữ nguyên đường cũ) | lõi sản phẩm | trung bình — có test hồi quy |
| 4 | P1 — Challenge schema + kho local + snapshot vào sự kiện + CHOOSE YOUR CHALLENGE | | thấp (chỉ thêm trường mới) |
| 5 | P1 — Ứng dụng quản trị riêng `admin.html` (Game Library + Builder + Preview) | tách quản trị khỏi màn hình chơi | thấp |
| 6 | P1 — Backend RBAC + tenant + audit (Cloudflare Pages Functions + D1), test cách ly A/B bằng SQLite | phân quyền thật | không đụng frontend chơi |
| 7 | P2 — Luồng trạm Quick Play + đo thời gian vào chơi | 5 s | thấp |
| 8 | P2 — Công cụ đo độ chính xác bằng video gắn nhãn | yêu cầu không tuyên bố 100% | không |
| 9 | P2 — Offline Arena (Phần 59/61) | | trung bình |
| 10 | P3 — Online Arena thời gian thực (Phần 57/58) + test tải | cần hạ tầng thật | — |

Database: IndexedDB chỉ **thêm** kho mới (v2 → v3), không đổi kho cũ. D1 là CSDL mới, không có dữ liệu cũ để di chuyển. Rollback: sao lưu file trước khi nâng cấp (đã có nút sao lưu).
