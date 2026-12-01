# PUNCH CALM ARENA — Hướng dẫn triển khai thi đấu nhiều máy (Online / LAN / Offline)

> Nhánh `feature/multiplayer`. **Chưa** nghiệm thu trên thiết bị camera thật. Xem `docs/BAO_CAO_MULTIPLAYER.md`.

## 0. Nguyên lý

- **Mỗi người chơi một thiết bị + camera riêng** (mặc định). Camera/AI chạy **trên từng máy**.
- Máy chủ điều phối (`server/arena-server.mjs`) chỉ nhận dữ liệu điều phối: vào phòng, Sẵn sàng, lệnh chủ phòng, **điểm số** (≤ 4 lần/giây). Không có video, ảnh hay landmark.
- Máy chủ quyết định **giờ bắt đầu và giờ kết thúc**. Mọi máy đồng bộ đồng hồ với máy chủ (ping/pong), cùng trò, cùng thời lượng, cùng độ khó, cùng *seed* (cùng điều kiện sinh mục tiêu ban đầu).
- Mất mạng giữa trận: máy vẫn chơi tiếp, tự kết nối lại và gửi điểm sau. Mạng **không bao giờ** chặn vòng chơi / camera.

## 1. Yêu cầu

| Thành phần | Yêu cầu |
|---|---|
| Máy chủ điều phối | Node.js ≥ 18 (không cần `npm install` — không dùng thư viện ngoài). 1 CPU / 512 MB RAM là đủ cho vài trăm người (xem báo cáo tải) |
| Máy người chơi | Trình duyệt Chrome / Edge / Safari bản mới, camera, **trang mở qua HTTPS** (hoặc `localhost`) — trình duyệt chặn camera trên `http://<IP>` |
| Màn LED / TV | Chỉ trình duyệt, không cần camera: `led.html?room=<mã>` |

## 2. ONLINE ARENA (qua Internet)

1. Build bản web: `npm ci && npm run build` → thư mục `dist/`.
2. Trên máy chủ có tên miền + chứng chỉ TLS (VD Caddy / Nginx làm HTTPS và chuyển tiếp tới Node):
   ```bash
   ARENA_ADMIN_KEY=<chuỗi bí mật> node server/arena-server.mjs --dir dist --port 8780 --data /var/lib/punchcalm-arena
   ```
   Cấu hình proxy chuyển cả `/arena/ws` (WebSocket — cần `Upgrade`/`Connection` header) và các đường dẫn tĩnh tới cổng 8780.
3. Người chơi mở `https://<tên-miền>/` → **THI ĐẤU** → Tạo phòng / Vào phòng (mã 6 số hoặc quét QR).
4. Màn LED: `https://<tên-miền>/led.html?room=<mã>`; bảng xếp hạng sự kiện: `led.html?board=1&game=smash&durationS=60&event=<tên>`.

> Nếu trang game được phục vụ từ nơi khác (VD Cloudflare Pages), thêm `?arena=wss://<máy-chủ>/arena/ws` vào link (hoặc nhập ở mục "Máy chủ điều phối" khi tạo/vào phòng).

## 3. LAN ARENA (mạng nội bộ, không cần Internet)

1. Chuẩn bị **một lần** trên máy có mạng: build `dist/` và tạo chứng chỉ HTTPS cho IP/tên máy chủ trong LAN.
   Khuyến nghị **mkcert**: `mkcert -install && mkcert 192.168.1.20 punchcalm.local`. Sau đó **cài chứng chỉ gốc của mkcert lên từng máy người chơi** (iOS: Cài đặt → Cấu hình → tin cậy chứng chỉ). Không có bước này, điện thoại sẽ không bật được camera.
2. Tại sự kiện (máy chủ cắm cùng Wi-Fi/LAN):
   ```bash
   node server/arena-server.mjs --dir dist --port 8443 --cert 192.168.1.20+1.pem --key 192.168.1.20+1-key.pem
   ```
   Máy chủ in ra địa chỉ LAN, VD `https://192.168.1.20:8443/`.
3. Người chơi mở địa chỉ đó (hoặc quét QR trong phòng chờ). Tài nguyên AI, font, âm thanh, hình ảnh đều do máy chủ LAN phục vụ (gói offline).
4. Wi-Fi: dùng router riêng cho sự kiện; mỗi máy chơi chỉ cần ~6 KB/s nhận + < 1 KB/s gửi.

**Không** giả định `http://<IP-nội-bộ>` dùng được camera — trình duyệt luôn chặn.

## 4. OFFLINE ARENA (một máy)

- Hiện tại: chơi **luân phiên** trên một máy bằng chế độ chơi đơn + Bảng xếp hạng sự kiện (đã có từ trước, tách theo trò/thời lượng/độ khó).
- **Dùng chung một camera cho nhiều người cùng lúc: CHƯA triển khai** (P2 — cần nghiên cứu: phân vùng an toàn, ID ổn định, không nhầm người xem, che khuất…). Không bật chế độ này khi chưa nghiệm thu với 2 người thật trước 4 người.

## 5. Vận hành một trận

1. **Chủ phòng**: THI ĐẤU → Tạo phòng. Chọn tên phòng, tên chương trình, trò, thời gian, độ khó, thể thức (1 vs 1 · Tự do tối đa 16 · Đồng đội 2–4 đội), số người, tên/màu đội, cách tính điểm đội (Tổng · Trung bình · Thành viên xuất sắc nhất), mật khẩu (tuỳ chọn). Có thể cho phép chơi bằng chạm (luyện tập — kết quả ghi rõ).
2. Màn **Phòng chờ**: mã phòng to + QR. Chủ phòng có các thao tác sau:
   - xếp đội thủ công hoặc ngẫu nhiên;
   - khoá phòng, mời người ra, chuyển quyền chủ phòng;
   - sửa cấu hình (mọi người phải Sẵn sàng lại).
3. **Người chơi**: mở link/QR → nhập tên → **KIỂM TRA CAMERA & SẴN SÀNG** (mở camera + nạp AI trên máy đó).
4. Khi mọi người Sẵn sàng → **BẮT ĐẦU TRẬN ĐẤU**. Có 6 s chuẩn bị, rồi tất cả bắt đầu cùng lúc theo giờ máy chủ.
5. **Trong trận** có dải điểm trực tiếp ngay dưới khối nhiệm vụ (không đè mục tiêu): hạng, điểm từng người hoặc tổng đội, chênh lệch dẫn/kém, cảnh báo mất kết nối, cao trào 10 giây cuối. Chủ phòng có nút ⏸ ⏹.
6. **Kết quả**: xếp hạng giống nhau trên mọi máy. Trọng tài (chủ phòng) có các thao tác sau:
   - **huỷ kết quả** một người (VD cờ "điểm tăng bất thường");
   - **xác nhận** kết quả;
   - tải **CSV (Excel)**;
   - bấm **TRẬN MỚI**.

## 6. Luật xếp hạng (đã chốt trong mã, chỉnh được nếu UDIKA duyệt)

| Tình huống | Xử lý |
|---|---|
| Bằng điểm | Cùng hạng (hoà), hạng kế tiếp bỏ số (1, 1, 3) |
| Bỏ cuộc / rời phòng giữa trận | Trạng thái "Bỏ cuộc", không có hạng, xếp cuối |
| Mất kết nối & không quay lại | Giữ điểm cuối máy chủ nhận được, gắn cờ "mất kết nối" — trọng tài quyết định |
| Không gửi được điểm chốt | Dùng điểm cuối, gắn cờ "thiếu điểm chốt" |
| Vào muộn (sau khi bắt đầu) | Không tham gia trận đang chạy, vào trận sau |
| Đội lệch người + tính Tổng | Cảnh báo; chủ phòng phải chọn Trung bình hoặc xác nhận "Vẫn bắt đầu" |
| Đổi đội / đổi luật giữa trận | Bị khoá |
| Tải lại trang giữa trận | Tự vào lại đúng phòng & trận, điểm đã ghi trên máy chủ được giữ làm nền |

## 7. Bảo mật & quyền riêng tư

- **Phiên:** phiên là token ngẫu nhiên, máy chủ chỉ lưu giá trị băm. Mỗi thành viên chỉ có một phiên: mở tab thứ hai thì tab cũ bị thay.
- **Chống gian lận điểm:**
  - chống phát lại (số thứ tự tăng dần), bỏ điểm của trận khác, bỏ điểm ngoài khung giờ;
  - giới hạn tần suất (25 tin/giây; 12 tin điểm/giây);
  - gắn cờ khi điểm tăng bất thường;
  - **không tin tuyệt đối điểm do máy khách gửi**: AI chạy cục bộ nên không thể chống gian lận tuyệt đối, trọng tài là chốt cuối.
- **Nhật ký và dữ liệu:**
  - nhật ký quản trị lưu ở `arena-data/audit.jsonl`;
  - kết quả lưu ở `arena-data/results.jsonl`;
  - phòng được lưu ở `arena-data/rooms.json` để khôi phục khi máy chủ khởi động lại.
- **Tải CSV:**
  - CSV một phòng: cần phiên thành viên phòng đó;
  - CSV toàn bộ: cần `ARENA_ADMIN_KEY` (không nằm trong mã giao diện).
- **Không có:** video, ảnh, dữ liệu khuôn mặt hay landmark trên máy chủ.

## 8. Kiểm tra nhanh

```bash
node --test tests/arena.test.mjs tests/arena-ws.test.mjs     # logic + WebSocket thật
node server/loadtest.mjs 2,4,20,100                            # tải (client mô phỏng)
curl http://localhost:8780/arena/health
```
