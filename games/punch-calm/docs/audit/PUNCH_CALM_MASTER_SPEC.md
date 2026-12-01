# PUNCH CALM — MASTER SPEC (kiến trúc chính thức, hợp nhất)

> Tài liệu chuẩn sau khi hợp nhất tất cả yêu cầu (Phần 01–61, Camera Audit, Quick Play, Đa chế độ, Salary Hunt / Power-up, Salary Hunter, Master Audit).
> Mâu thuẫn và cách thống nhất: `PUNCH_CALM_REQUIREMENT_CONFLICTS.md`. Trạng thái từng yêu cầu: `PUNCH_CALM_REQUIREMENTS_TRACEABILITY.md`.

## 1. Kiến trúc chính thức

```
                ┌──────────── THIẾT BỊ CHƠI (PWA offline-first, index.html) ─────────────┐
 Camera ──► CameraInput (1, dùng chung, không khởi tạo lại khi đổi chế độ / người chơi)
            ├─ QualityGate (nét / sáng / ngược sáng)                     input/quality.ts
            ├─ Tracker: MediaPipe Pose (mặc định, găng) | Hand (chỉ chơi cá nhân)
            ├─ PlayerLock (vùng chơi + 1 Active Player)                 input/playerLock.ts
            └─ PunchDetector (FSM cú đấm, mỗi tay)                      input/punchDetector.ts
                    │ PunchEvent (id duy nhất, thời điểm khung hình, quỹ đạo)
                    ▼
            Game (vòng lặp, trạng thái, blockers, đồng hồ)              game/Game.ts
            ├─ Punch Clown: BoxManager + resolvePunch (giữ nguyên)      game/*
            └─ ModeEngine (5 chế độ mới, cùng một giao diện)            modes/*
                 BoxingBag · TargetRush · SmashBreaker · BossFight · SalaryHunter
            ├─ RewardSystem (vật phẩm AVAILABLE→COLLECTED|EXPIRED,
            │                POWER / GOLD / ENERGY / SUPER PUNCH)       modes/rewards.ts
            ├─ ScoreEngine (nguồn điểm duy nhất; combo; bonus)          engine/score.ts
            └─ ModeStats (lương thưởng TÁCH khỏi điểm)                  engine/score.ts
                    ▼
            Kết quả → IndexedDB (plays) → Xếp hạng (theo luật của thử thách)
            Cấu hình: Sự kiện (Theme + Rules + EventModeSlot[] snapshot thử thách)
                └──────────────────────────────────────────────────────────────────────┘
                ┌──────────── QUẢN TRỊ (admin.html — tách riêng màn hình chơi) ───────────┐
            Game Library (6 chế độ) · Custom Challenge Builder · Preview (dùng chính ModeEngine)
            Kho: Local (IndexedDB, chế độ thiết bị riêng + PIN) | Remote (API, có phân quyền)
                └──────────────────────────────────────────────────────────────────────┘
                ┌──────────── MÁY CHỦ (Cloudflare Pages Functions + D1) ──────────────────┐
            Auth (phiên, PBKDF2) → RBAC + quyền riêng từng tài khoản → cách ly tenant
            challenges / versions (bất biến) / events / event_game_modes (snapshot)
            results (idempotency key) / audit_logs
                └──────────────────────────────────────────────────────────────────────┘
```

**Nguyên tắc:** một camera, một bộ theo dõi tay, một bộ phát hiện cú đấm, một bộ khoá người chơi, một ScoreEngine, một Game Mode Engine, một Reward / Power-up System, một Builder, một hệ phân quyền (máy chủ).

**Thêm chế độ thứ 7** chỉ cần 3 việc:
1. Viết class theo giao diện `ModeEngine`.
2. Thêm vào `modes/registry.ts`.
3. Thêm vào `GAME_MODES` / `MODE_INFO` / `MODE_FIELDS` trong `challenge/schema.ts`.

Builder tự hiện đúng trường; không phải sửa camera, điểm, lưu trữ hay phân quyền.

## 2. Sáu chế độ (mã kỹ thuật cố định, tên hiển thị lấy từ thử thách)

| Mã | Tên | Luật chính | Thắng |
|---|---|---|---|
| `clown` | Punch Clown | 5 hộp, đấm mặt chú hề (hitbox mặt, PERFECT), combo | hết giờ |
| `bag` | Boxing Bag | 1–5 bao cát mang thông điệp. Mỗi cú trừ HP, bao lắc / bật / méo. HP về 0 → bao bay đi, thông điệp mới tới | hết giờ / phá hết thông điệp / đủ N cú |
| `rush` | Target Rush | 5 vị trí (trái / phải / trên / dưới / giữa). Chỉ mục tiêu ĐANG SÁNG được tính; đấm mục tiêu tắt = sai (không điểm, mất combo theo thể lệ). Tăng tốc theo cấp | hết giờ / đủ N cú |
| `smash` | Smash Breaker | Tường khối nhiều lớp, mỗi khối có HP. Hiện vết nứt ở 75/50/25%, vỡ ở 0. Khối đặc biệt thưởng lớn | hết giờ / phá hết các lớp |
| `boss` | Boss Fight | Boss hoạt hình (robot / quái vật / blob / ảnh không phải người thật), nhiều giai đoạn, thanh HP. Chỉ điểm yếu ĐANG MỞ nhận sát thương; đấm lúc Boss thủ = chặn. SUPER COMBO nhân sát thương | hạ Boss (hết giờ = thua) |
| `hunt` | Salary Hunter | Vật phẩm lương thưởng xuất hiện ngẫu nhiên hoặc theo đợt, có hạn tồn tại. Đấm trúng → thu thập 1 lần. Có vật phẩm hiếm, Jackpot giai đoạn cuối, GOLD x2/x3 | hết giờ; xếp hạng theo lương thưởng |

## 3. Sát thương, điểm, phần thưởng — ba hệ số tách riêng

- `damage = baseDamage × damageMult` (POWER / SUPER PUNCH).
- `points = target.points × scoreMult` (POWER / SUPER PUNCH). Thưởng combo / PERFECT / phá xong **không** nhân.
- `reward = item.value × rewardMult` (chỉ GOLD x2 / x3 / GOLD RUSH).
- Số cú cần = ⌈HP / damage⌉. Mục tiêu chỉ vỡ khi HP thực tế ≤ 0.
- Nhặt POWER khi đang có POWER: lấy hệ số **cao hơn** và **làm mới** thời hạn. Nhân chồng chỉ khi bật `stack`.
- Hết hạn (theo giây hoặc theo số cú trúng) → trở về x1.
- ENERGY đầy → SUPER PUNCH (hệ số và thời hạn riêng), năng lượng về 0.

**Hai chỉ số kết quả:**
- **Điểm** (`score`): giải *Võ sĩ mạnh nhất*.
- **Lương thưởng** (`ext.rewardTotal`, tiền ảo): giải *Thợ săn lương thưởng*.
- Lương thưởng **không** cộng vào điểm. Thu thập vật phẩm có thể cho thêm "điểm thu thập" riêng (`item.points`).

**Vật phẩm:**
- Trạng thái: `AVAILABLE → COLLECTED | EXPIRED`. Chỉ cú đấm hợp lệ (qua khoá người chơi) trúng hitbox mới thu thập được.
- Một cú đấm chỉ cho một kết quả. Vật phẩm được ưu tiên trước mục tiêu.
- Thưởng rơi ra **phải đấm để nhặt**, không tự cộng.

## 4. Thử thách (Challenge) — `src/challenge/schema.ts`

**Các trường:**
- id, tenantId, scope (system / tenant / local), mode.
- displayName, title, subtitle, program, company, description, mainMessage, instructions, winText, endText.
- branding (màu, logo, nền, ảnh thẻ).
- targets[] (label, mô tả, icon, màu, ảnh, điểm, HP, đặc biệt, cỡ).
- gameplay (theo chế độ), scoring, sounds, rewards (vật phẩm, xuất hiện, rơi, power, gold, energy), ranking.
- durationS, difficulty, status (draft / published / archived), version, parentId / parentVersion, createdBy / updatedBy / createdAt / updatedAt.

**Kiểm tra dữ liệu:**
- `validateChallenge()` chạy ở trình duyệt, ở API và trong test.
- Cắt chuỗi, bỏ ký tự điều khiển / bidi, màu dạng `#rrggbb`.
- Ảnh chỉ nhận id kho ảnh (không URL ngoài).
- Số được kẹp khoảng; trường không thuộc chế độ đưa về mặc định.

**Kế thừa:**
- Chuỗi: SYSTEM TEMPLATE → TENANT TEMPLATE (nhân bản, có `parentId` / `parentVersion`) → EVENT CONFIGURATION (`EventModeSlot.snapshot` đóng băng) → PLAYER SESSION (kết quả ghi `challengeId` + `version`).
- Mẫu gốc đổi **không** làm đổi sự kiện. Chỉ người có quyền bấm "Cập nhật lên bản mới" mới đổi.

## 5. Phân quyền (máy chủ là nguồn duy nhất)

| Vai trò | Mặc định | Ghi chú |
|---|---|---|
| SUPER_ADMIN | mọi quyền, mọi tenant | quản lý tenant, tài khoản, mẫu hệ thống, chế độ |
| TENANT_OWNER | quản lý tenant mình: user, sự kiện, kết quả | tạo / sửa / xuất bản thử thách **chỉ khi được cấp** |
| EVENT_MANAGER | sự kiện, gán thử thách đã xuất bản, kết quả, xuất báo cáo | |
| STATION_OPERATOR | vận hành trạm, gửi kết quả | |
| PLAYER | không tài khoản | |

**Quyền riêng:** `challenge.create / edit / duplicate / publish / delete / assign`, `template.system`, `library.view`, `event.manage`, `event.results`, `event.export`, `station.operate`, `user.manage`, `permission.grant`, `tenant.manage`, `audit.view`.

**Luật:**
- Quyền hiệu lực = quyền của vai trò + cấp thêm − thu hồi.
- Mỗi request đọc lại quyền từ DB, nên thu hồi có hiệu lực ngay.
- Không tự sửa quyền mình. Không cấp quyền mình không có. Không cấp vai trò cao hơn mình.
- Mọi truy vấn lọc theo `tenant_id` của người gọi, trừ SUPER_ADMIN.
- Mọi thay đổi ghi `audit_logs`.

**Offline:** máy trạm chạy *gói sự kiện đã xuất bản*. Chỉnh trên máy = "chế độ thiết bị riêng" + PIN nhân viên (không phải bảo mật). Xem C6.

## 6. Offline / Online

- **Chơi offline:** PWA cache toàn bộ app + model + ảnh của sự kiện. Kết quả lưu IndexedDB, đọc lại sau khi ghi, không ghi đè.
- **Đồng bộ:** hàng đợi kết quả. Mỗi kết quả có `idempotency key = id lượt chơi`. Máy chủ `INSERT … ON CONFLICT DO NOTHING`. Gửi lại khi có mạng, không trùng, không mất.
- **Nhiều trạm:** chỉ đồng bộ qua máy chủ, hoặc xuất / gộp file. Không giả định tự đồng bộ.

## 7. Giao diện

- **Người chơi** (`index.html`):
  - CHOOSE YOUR CHALLENGE: thẻ các chế độ đang bật trong sự kiện, tên / mô tả / thời gian lấy từ snapshot. Chỉ 1 chế độ → vào thẳng.
  - HUD theo chế độ: điểm, thời gian, lương thưởng, số vật phẩm, hệ số POWER + thời hạn còn, thanh ENERGY, thanh tiến độ (HP Boss / tường).
- **Quản trị** (`admin.html`): Game Library → Builder (tab Cơ bản / Nội dung / Gameplay / Thưởng & Power-up / Giao diện) → Preview chạy ModeEngine thật bằng chuột → Lưu nháp / Xuất bản / Nhân bản / Gán vào sự kiện.

## 8. Hiệu năng / an toàn

- Canvas 2D, không cấp phát lớn mỗi khung.
- Hạt hiệu ứng ≤ 80. Chế độ "simple" bỏ hạt.
- Nội dung người dùng chỉ đi qua `textContent` / `fillText`.
- Không gửi video / ảnh camera đi đâu. Không gọi API cho mỗi cú đấm.

## 9. Tiêu chí nghiệm thu

Xem `PUNCH_CALM_REQUIREMENTS_TRACEABILITY.md` (mỗi yêu cầu có ID, trạng thái, file, test).

**Không tuyên bố "READY FOR COMMERCIAL RELEASE"** khi chưa có đủ:
- Kiểm thử trên thiết bị mục tiêu.
- Video gắn nhãn đo FP/FN.
- Kiểm thử tải backend.
- Đánh giá bảo mật.
- Xác nhận giấy phép model / tài nguyên.
