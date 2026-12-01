# Punch Calm 🥊

Trò chơi web: đầu đối thủ bật ra từ 5 hộp (kiểu jack-in-the-box), đấm trúng mặt nó và nhận một câu nhắc "giữ bình tĩnh".

- Chơi bằng **tay thật qua camera** (MediaPipe Hand Landmarker, chạy ngay trên trình duyệt) hoặc bằng chuột / chạm.
- **5 đối thủ** — mỗi hộp một người, tự đặt tên và ảnh. Mỗi người một giọng kêu "ứ, á, ựa, hự" khi trúng đòn.
- Trang góp ý gửi về Google Sheet + mã QR ủng hộ.
- Bản sau (tuỳ chọn): iPhone nhận diện và gửi cú đấm qua WebSocket (chỉ cần thêm một `InputSource`).

## Chạy thử

```bash
npm install
npm run dev        # http://localhost:5173 — camera chạy được trên localhost
npm run build      # xuất ra dist/
```

`npm run dev` / `npm run build` tự chạy `scripts/prepare-assets.mjs`: chép file WASM của MediaPipe và tải model
nhận diện tay (~7,5 MB) vào `public/mediapipe/` để tự host. Nếu không tải được, game tự dùng CDN của Google.

### Dùng camera iPhone
- **iPhone làm webcam cho Mac (Continuity Camera):** đặt iPhone nằm ngang, khoá màn hình, camera sau hướng về bạn.
  Trên màn hình đầu game chọn iPhone trong ô **Camera** (danh sách hiện khi máy có từ 2 camera và đã cho phép quyền camera một lần).
  Có thể đổi camera cả lúc tạm dừng; game nhớ lựa chọn cho lần sau.
- **Chơi thẳng trên Safari iPhone (cùng Wi-Fi):** chạy `npm run dev:https`, mở địa chỉ `https://192.168.x.x:5173` mà terminal in ra
  trên iPhone → Safari báo chứng chỉ không tin cậy → *Hiển thị chi tiết → truy cập trang web này*. Camera chỉ chạy qua HTTPS.

### Nhận diện cú đấm
Tay được tính là "đấm" khi trong ~120 ms nó **lao nhanh** (móc/vung) hoặc **to lên nhanh** (đấm thẳng vào camera).
Chỉnh ngưỡng trong `PUNCH` ở `src/config.ts`, hoặc trong game: ⚙️ → Độ nhạy.

## Cấu trúc

```
index.html / feedback.html   2 trang
src/config.ts                mọi con số chỉnh độ khó
src/input/                   nguồn cú đấm (InputSource): chuột, camera + MediaPipe, bộ nhận diện cú đấm
src/game/                    vòng lặp, hộp, đầu, va chạm
src/render/renderer.ts       vẽ canvas
src/ui/                      HUD, câu trích dẫn, cài đặt đối thủ
src/data/quotes.ts           danh sách câu nhắc (tự sửa thoải mái)
src/audio/                   tiếng bốp + tiếng kêu ứ/á/ựa tổng hợp bằng Web Audio (không cần file)
src/feedback/                trang góp ý
apps-script/                 script Google Sheet nhận góp ý + hướng dẫn cài
public/img/donate-qr.jpg     mã QR ủng hộ
public/_headers              header cache cho Cloudflare Pages
```

## Góp ý về Google Sheet

Xem `apps-script/README.md`, rồi đặt `VITE_FEEDBACK_URL` trong `.env.local` (chạy local) hoặc biến môi trường trên Cloudflare Pages.

## Deploy lên Cloudflare Pages

1. Đẩy repo này lên GitHub.
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → chọn repo.
3. Build command: `npm run build` · Output directory: `dist`.
   Environment variables: `VITE_FEEDBACK_URL` (URL Apps Script), `VITE_SITE_URL` (VD `https://punch-calm.crosstechedu.com`, dùng cho link chia sẻ + ảnh xem trước `public/og.png`), `NODE_VERSION` = `22`.
4. Custom domains → `punch-calm.crosstechedu.com`.
