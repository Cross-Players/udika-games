# ARCHITECTURE — PUNCH CALM

## Hiện trạng (sau giai đoạn 1, 2, 5)

```
index.html ── main.ts (ghép nối UI, chọn chế độ, phím tắt)
                 │
   ┌─────────────┼───────────────────────────────┐
   │ Input       │ Game                          │ Render / UI
   │ cameraInput ─┤ Game.ts  (state machine ván) │ render/renderer.ts (Canvas 2D)
   │  handTracker │   ├ engine/clock.ts          │ ui/hud.ts (chỉ hiển thị)
   │  punchDetector│  ├ engine/difficulty.ts     │ ui/result.ts, settings.ts,
   │  punchId     │   ├ engine/score.ts          │ ui/stage.ts (băng khôi phục)
   │ mouseInput  ─┤   ├ engine/rng.ts (seed)     │
   │             │   ├ game/BoxManager.ts (5 hộp, bố cục, sinh mục tiêu)
   │             │   ├ game/Target.ts (state machine từng hộp)
   │             │   └ game/resolvePunch.ts + collision.ts (va chạm quét)
   └─────────────┴───────────────────────────────┘
```

### Luồng một cú đấm
camera frame (t) → MediaPipe → `PunchDetector` (mỗi tay một trạng thái, chu kỳ đấm–thu) → `PunchEvent {id, time=t, from→to}`
→ `Game.handlePunch`: bỏ nếu không đang chơi / xảy ra trước lúc bắt đầu / cũ hơn 250 ms / trùng ID
→ `resolvePunch`: chú hề nào đấm được **tại thời điểm t**, vị trí đầu **tại t**, va chạm theo đoạn quỹ đạo → chọn chú gần nhất
→ `Target.hit` + `ScoreEngine.hit(instanceId)` (một mục tiêu chỉ tính một lần) → HUD đọc từ `ScoreEngine.stats`.

### Trạng thái ván (`Game.state`)
`menu → countdown(3s) → playing ⇄ paused | recovering → over`. Chỉ Game đổi trạng thái.
Tạm dừng / camera đứng: dừng đồng hồ, khoá điểm, huỷ chú hề đang hiện (không tính trượt, không vào mẫu số), giữ điểm/combo/cấp.
Chơi tiếp: đếm ngược lại 3 giây.

### Trạng thái từng hộp (`Target`)
`hidden → popping → active → (hit | expired) → retracting → hidden`. Chữ trên hộp = `target.visible` — cùng một trạng thái
với hình chú hề, không có timer riêng, nên luôn hiện/ẩn cùng khung hình. Mỗi lần bật có `instanceId` mới.

### Độ khó
5 cấp theo % thời lượng (20/25/25/20/10). Mỗi cấp: thời gian hiện, khoảng nghỉ, số chú cùng lúc (1/2/2/3/3), kiểu lắc.
Easy/Medium/Hard nhân thời gian và giới hạn số chú. Seed cố định → lịch bật lặp lại (thi đấu công bằng).

## Mục tiêu (chưa làm) — 6 module
Game Engine ✔ (lõi) · Motion Engine (Pose + Worker) · Offline Engine (PWA) · Championship · Award Ceremony · Event Library.
Dữ liệu dự kiến: IndexedDB, phân cấp Event → Tournament → Round → Match → Result, mỗi bản ghi có ID duy nhất,
kết quả gốc không bị ghi đè, snapshot cấu hình theo từng lượt.
