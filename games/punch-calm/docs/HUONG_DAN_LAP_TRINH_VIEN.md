# PUNCH CALM — HƯỚNG DẪN BÀN GIAO CHO LẬP TRÌNH VIÊN (v0.4.0 · 28/11/2026)

## 1. Đọc gì trước
1. `docs/yeu-cau/` — toàn bộ yêu cầu gốc của chủ dự án (Phần 1–55 + Gen Z UI; file Phần 54 bị cắt ở mục 54.6) và ảnh tham chiếu (`anh/`).
2. `docs/BUG_REGISTER.md` — trạng thái từng hạng mục: đã làm / đã kiểm thử tự động / **chưa kiểm thử trên thiết bị thật** / chưa làm.
3. `docs/ARCHITECTURE.md` — sơ đồ module, luồng một cú đấm, state machine.
4. `docs/TEST_RESULTS.md`, `docs/FIX_REPORT.md`, `CHANGELOG.md`.

## 2. Chạy dự án
```bash
npm install
npm run dev          # http://localhost:5173 (camera chạy được trên localhost)
npm run dev:https    # thử camera trên điện thoại cùng Wi-Fi (HTTPS tự ký)
npm test             # 84 kiểm thử logic (Node ≥ 22, không cần trình duyệt)
npm run build        # bản web + service worker (danh sách file offline sinh tự động)
npm run build:event  # bản sự kiện: thiếu model AI là DỪNG build, không dùng CDN
```
`npm run dev/build` tự chép WASM MediaPipe và tải 2 model (Pose lite + Hand) vào `public/mediapipe/`.
Sau `vite build`, `scripts/build-sw.mjs` liệt kê mọi file trong `dist/` và chèn vào `dist/sw.js` (Phần 55).

> Lưu ý quan trọng: bản v0.2–v0.4 được viết trong môi trường KHÔNG có mạng — **chưa chạy `npm install` / `npm run build` lần nào**.
> Việc đầu tiên: chạy `npm install && npm run build && npm test`, sửa lỗi build nếu có (TypeScript đã sạch, trừ các lỗi
> "thiếu module" do chưa cài thư viện).

## 3. Cấu trúc mã
| Thư mục | Nội dung |
|---|---|
| `src/engine/` | Logic thuần, có test: `clock` (đồng hồ ván không phụ thuộc FPS), `difficulty` (5 cấp, khởi động 10s), `rules` (luật độ khó + danh hiệu theo sự kiện), `score` (tính điểm một nguồn, chống trùng), `ranking`, `opportunity` (chuẩn hoá ngưỡng danh hiệu theo thời lượng), `rng` (seed). |
| `src/game/` | `Game` (state machine ván), `BoxManager` (bố cục 5 hộp: 1 hàng / dọc 3+2, sinh mục tiêu, **hitbox ellipse vùng mặt**), `Target` (state machine từng hộp), `resolvePunch` (quyết định trúng/trượt/PERFECT). |
| `src/input/` | Camera + MediaPipe: **Pose Landmarker lite (mặc định, chạy với găng)** hoặc Hand Landmarker (tay trần) — `handTracker.ts` (`FistTracker`), `fistMath.ts` (nắm tay từ khung xương), `latency.ts` (đo độ trễ), `punchDetector` (chu kỳ đấm–thu, cooldown 170ms), chuột/chạm. |
| `src/render/renderer.ts` | Canvas 2D: nền (cache), hộp, chú hề sprite, lò xo, hiệu ứng, debug hitbox. |
| `src/theme/` | White Label: `theme.ts` (schema giao diện), `events.ts` (hồ sơ sự kiện), `assets.ts` (ảnh tải lên → WebP → IndexedDB), `plays.ts` (lưu từng lượt), `db.ts` (IndexedDB `punchcalm-data`). |
| `src/studio/studio.ts` | Theme Studio (🎨 / Quản lý sự kiện). |
| `src/ui/` | Màn hình chào, HUD, **điểm giữa màn hình** (`centerScore`, `scoreLayout`), **thông báo combo** (`comboFx`, `comboPlacement`), kết quả/chúc mừng, bảng xếp hạng, huy chương SVG. |
| `src/engine/combo.ts` | Phần 53: mốc combo, thưởng, quy tắc mất combo, giới hạn — nằm trong thể lệ từng sự kiện. |
| `src/audio/comboAudio.ts` | Kèn chiến thắng (Web Audio) + giọng cổ vũ (file tải lên → giọng cài sẵn của máy), không phát chồng. |
| `src/pwa/` | Phần 55: `pwa.ts` (cài app, chuẩn bị offline, OFFLINE READY, cập nhật), `backup.ts` (sao lưu/khôi phục file). `public/sw.js`, `public/manifest.webmanifest`, `public/icons/`. |
| `public/img/clowns/` | 5 ảnh chú hề nền trong suốt (đã bỏ lò xo). Toạ độ mặt: `CLOWN_SPRITES` trong `src/config.ts`. |

Mọi con số chỉnh được nằm ở `src/config.ts` (mặc định) hoặc trong hồ sơ sự kiện (Theme Studio).

## 4. Quy tắc bắt buộc khi sửa
- Chữ trên hộp, hình chú hề và vùng tính điểm đọc CÙNG trạng thái `Target` — không thêm timer riêng.
- Vùng tính điểm = `BoxManager.faceHit` (ellipse mặt, xoay theo góc nghiêng). Renderer debug vẽ đúng hình này (Shift+D).
- Điểm chỉ cộng qua `ScoreEngine` (punch ID + target ID). HUD/kết quả/lưu trữ đều đọc từ đó.
- Đồng hồ ván: `PlayClock` (thời gian thực). Không cộng delta từng khung hình.
- Dữ liệu người dùng nhập luôn gán bằng `textContent` / `value`, không `innerHTML`.
- Lưu dữ liệu: chỉ báo "đã lưu" sau khi giao dịch IndexedDB hoàn tất và đọc lại khớp.
- Không tự `location.reload()` — ngoại lệ duy nhất: người dùng bấm Cập nhật ở màn hình chính / màn kết quả (`Pwa.applyUpdate`).
- Điểm giữa màn hình và điểm góc trên chỉ cập nhật qua `Hud.show()`. Thưởng combo chỉ cộng trong `ScoreEngine.hit()`.
- Không đổi cách tính điểm bằng hiệu ứng: hiệu ứng chỉ transform/opacity, không hàng đợi, không tạo phần tử mỗi khung.
- Camera: không làm mượt toạ độ, không xếp hàng khung hình, AI chạy trong `requestVideoFrameCallback`.

## 5. Việc còn lại (theo thứ tự đề xuất)
1. **Build + chạy thử thật** trên laptop, iPhone (Safari), Android (Chrome), iPad — kể cả cài ra màn hình chính (PWA) và chơi khi tắt mạng
   theo đúng 20 bước nghiệm thu Phần 55.10.
2. **Camera P0 (Phần 54)** — làm ngay khi có máy:
   - Đeo găng, bật Shift+D, chơi 60 giây ở chế độ "Găng tay" (Pose). Ghi lại: fps camera, fps AI, thời gian AI, "khung → cộng điểm" (p95).
   - So với chế độ "Tay trần" (Hand). Chỉnh hệ số nắm tay trong `src/input/fistMath.ts` nếu điểm trúng lệch khỏi găng.
   - Chỉnh `PUNCH` trong `src/config.ts` theo dữ liệu thật (đấm nhanh liên tục, đấm chéo, hai tay cùng lúc).
   - Thử camera 60 fps (`src/input/camera.ts`) và AI trong Web Worker; chỉ giữ nếu số đo p95 tốt hơn.
   - Khoá người chơi chính + màn hiệu chỉnh.
3. **Championship (giai đoạn 7)**: người chơi, check-in, lượt chính thức, **khoá thể lệ (kể cả combo — so `comboSig`)**, nhiều trạm, đội, chung kết,
   danh hiệu Vua Combo toàn giải (hàm `comboKing` đã có).
4. **Award Ceremony (giai đoạn 8)**, xuất Excel/ZIP/PDF.
5. Theme Studio: bố cục riêng theo thiết bị, kéo thả vị trí đồng hồ/logo, nhạc nền, ảnh huy chương tải lên, ảnh hiệu ứng combo tải lên
   (hiện hiệu ứng combo là CSS + SVG dựng sẵn, chọn kiểu và màu được).
6. Giọng cổ vũ combo: chuẩn bị sẵn file giọng đọc tiếng Việt / tiếng Anh thu âm chuyên nghiệp, đóng gói vào `public/audio/combo/`
   (hiện tại: file do người tổ chức tải lên trong Studio, hoặc giọng cài sẵn của máy, hoặc chỉ kèn).
