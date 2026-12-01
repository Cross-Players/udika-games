# PUNCH CALM ARENA (Multiplayer) — Báo cáo kiểm kê, triển khai & nghiệm thu

Nhánh `feature/multiplayer` (đã gộp `v0.9.0-rc.3`). **Chưa gộp vào bản phát hành.** Ngày 30/11/2026.

## 0. Kết luận ngắn

- **P0 đã có và chạy được:**
  - phòng 2 và 4 người; thể thức 1 vs 1, 4 người tự do, 2 vs 2 (đến 16 người / 4 đội);
  - mỗi người một thiết bị; máy chủ điều phối thật;
  - đồng bộ trận theo giờ máy chủ, điểm trực tiếp, kết quả, trọng tài, CSV;
  - màn LED / khán giả, kết nối lại, chống trùng / phát lại.
- **Bằng chứng:** trình duyệt độc lập thật (Chromium, mỗi trình duyệt một ngữ cảnh riêng) chạy **game thật** và kết nối máy chủ thật qua WebSocket. Đầu vào là chuột / chạm, vì máy kiểm thử **không có camera**.
- **Chưa có:**
  - ảnh / video **thiết bị camera thật** cùng thi đấu (BLOCKED);
  - chế độ **dùng chung một camera** (P2 — chưa làm);
  - **tiếp sức / nhiều vòng / nhiều game / giải đấu vòng bảng** (P1–P2 — chưa làm);
  - logo đội.
- **Không công bố thương mại cho multiplayer** khi chưa nghiệm thu camera thật trên ≥ 2 và ≥ 4 thiết bị.

## 1. Kiểm kê trước khi làm

| Hạng mục | Trước | Sau |
|---|---|---|
| Phòng / mã phòng / QR / Ready / chủ phòng | Chưa có (nút "THI ĐẤU – Sắp có") | **Đã có** |
| Máy chủ điều phối, WebSocket, heartbeat, reconnect | Chưa có (chỉ có API Cloudflare D1 cho bảng xếp hạng) | **Đã có** — `server/arena*.mjs`, không phụ thuộc thư viện |
| Đồng bộ đồng hồ, vòng đời trận | Chưa có | **Đã có** — CREATED→WAITING→READY→COUNTDOWN→PLAYING→FINISHED→RESULT |
| Bảng xếp hạng | Có (cục bộ, theo trò / thời lượng / độ khó) | + bảng xếp hạng Arena (cá nhân / phòng / đội / trò / sự kiện), CSV |
| Màn khán giả / LED | Chưa có | **Đã có** — `led.html` |
| Seed để cùng điều kiện sinh mục tiêu | **Có sẵn** trong `GameOptions.seed` | Tận dụng |
| 7 trò, camera, điểm | Có | **Không đổi** (chỉ thêm `playAtPerf`, `finishNow()`, `reserveCap` vào Game) |

## 2. Kiến trúc & quyết định kỹ thuật (cần UDIKA duyệt)

| Mô-đun | Tệp | Vai trò |
|---|---|---|
| Camera / AI, Gameplay, Rendering | (sẵn có) | Không đổi. Arena chỉ "điều khiển từ xa" một ván chơi đơn |
| Multiplayer (máy khách) | `src/mp/client.ts` | WebSocket, kết nối lại (lùi 1→10 s), phiên trong sessionStorage, đồng bộ đồng hồ (lấy mẫu RTT thấp nhất), gửi điểm ≤ 4 lần/giây, điểm CHỐT gửi lại khi có mạng |
| Room Management + Match Sync + Leaderboard | `server/arena.mjs` | Logic thuần (kiểm thử được): phòng, quyền, luật, đồng hồ máy chủ, xếp hạng, chống gian lận, nhật ký |
| Transport | `server/ws.mjs` | WebSocket RFC 6455 tự viết (không cần `npm install` ở máy sự kiện) |
| Máy chủ | `server/arena-server.mjs` | HTTP(S) + WS + tệp tĩnh + REST (health, leaderboard, CSV), lưu phòng mỗi 2 s để khôi phục |
| Spectator | `led.html`, `src/mp/led.ts` | Không camera, 16:9 |
| Administration | Lệnh chủ phòng / trọng tài + `audit.jsonl` | — |
| UI | `src/mp/arena.ts`, `src/mp/qr.ts` | Tạo phòng, phòng chờ, dải điểm, kết quả. Mã QR tự viết, kiểm tra bằng bộ giải mã OpenCV |

**Các quyết định cần UDIKA duyệt:**

- **Giờ thi đấu:** điểm chỉ được tính trong khung giờ máy chủ.
  - Máy nào tự tạm dừng (chuyển tab, mất camera) thì **thời gian của máy đó vẫn trôi**, vì trận chung theo giờ máy chủ.
  - Chỉ khi chủ phòng tạm dừng thì đồng hồ cả trận mới dừng.
- **Luật thử thách:** chủ phòng gửi thử thách (luật / mục tiêu) đang dùng trên máy mình cho mọi máy, để mọi máy cùng luật. Ảnh riêng của thử thách không gửi qua máy chủ.
- **Điểm và gian lận:** điểm do máy khách tính (AI cục bộ). Máy chủ kiểm tra:
  - khung giờ, thứ tự, trùng lặp, kiểu dữ liệu, tần suất;
  - gắn cờ khi điểm tăng bất thường (> 4.000 điểm/giây, trung bình 3 s).

  Trọng tài là chốt cuối. **Không thể chống gian lận tuyệt đối.**
- **Luật xếp hạng / hoà / bỏ cuộc / mất kết nối / vào muộn:** xem `docs/ARENA_HUONG_DAN_TRIEN_KHAI.md` §6.

## 3. Bằng chứng kiểm thử

### 3.1 Unit + WebSocket thật (`npm test` → 190/190)

- **MP-01..14 (logic máy chủ):**
  - tạo / vào phòng, mã duy nhất, sai mã / mật khẩu, phòng đầy / khoá, tên trùng;
  - chỉ chủ phòng điều khiển; Ready bắt buộc kiểm tra camera; vòng đời theo giờ máy chủ;
  - chống trùng / phát lại / sai thứ tự / sai kiểu / dồn dập; gắn cờ bất thường + trọng tài huỷ / xác nhận;
  - **2 vs 2 đúng ví dụ tài liệu** (Blue 1.250 + 1.300 = 2.550; Red 1.180 + 1.220 = 2.400; dẫn 150); đội lệch người;
  - kết nối lại + một phiên / người; chuyển quyền chủ phòng; tạm dừng / kết thúc sớm / bỏ cuộc / vào muộn;
  - khôi phục sau khi máy chủ khởi động lại; CSV có BOM và chống CSV injection; không lưu ảnh / landmark.
- **MP-W1/W2:** máy chủ chạy tiến trình riêng, 4 máy khách WebSocket thật làm cả trận 2 vs 2 + CSV + leaderboard; tin quá lớn → đóng đúng kết nối đó, máy chủ vẫn chạy.

### 3.2 End-to-end: trình duyệt thật + game thật + máy chủ thật (`qa/mp_e2e.py`)

| Kịch bản | Thiết bị (khung nhìn) | Chênh lệch bắt đầu | Kết quả giống nhau mọi máy | Điểm máy chủ = điểm game | Lỗi JS |
|---|---|---|---|---|---|
| 1 vs 1 · Bao cát 15 s | 1366×768 + 390×844 (cảm ứng) | 12 ms | PASS | PASS (1205/1205, 1115/1115) | 0 |
| 4 người tự do · Phá vỡ rào cản 15 s | 4 kích thước | 133 ms | PASS | PASS (4/4) | 0 |
| 2 vs 2 · Phá vỡ rào cản 20 s | 4 kích thước + màn LED | 125 ms | PASS (Blue 3.505 – Red 2.620) | PASS (4/4) | 0 |

Mỗi kịch bản còn kiểm tra:
- QR trỏ đúng link vào phòng (`http://…/?room=<mã>`);
- nút Bắt đầu chỉ bật khi đủ Sẵn sàng;
- trọng tài xác nhận → mọi máy thấy;
- CSV đúng số dòng;
- TRẬN MỚI → mọi máy về phòng chờ.

Ảnh: `evidence/mp_*`.
Chênh lệch bắt đầu đo bằng thời điểm game vào trạng thái "playing" trên từng trình duyệt (Date.now cùng máy), độ phân giải 25 ms. 4 trình duyệt chạy chung một máy 2 CPU nên con số cao hơn khi chạy trên thiết bị riêng.

### 3.3 Tình huống bất thường (`qa/mp_chaos.py` — 5 trình duyệt + máy chủ thật): **13/13 PASS**

C01 tên trùng · C02 mời ra · C03 phòng đầy · C04 phòng khoá · C05 **tải lại trang giữa trận** (vào lại đúng trận, giữ điểm) · C06 **mất mạng 6 s** (vẫn chơi, tự kết nối lại) · C07 **chuyển tab / cuộc gọi** · C08 **máy chủ khởi động lại giữa trận** · C09 kết quả vẫn đúng & giống nhau sau mọi sự cố · C10 máy đang tạm dừng vẫn được kết thúc & gửi điểm chốt · C11 **chủ phòng đóng trình duyệt** → tự chuyển quyền sau 30 s · C12 **hai phòng song song** không lẫn · C13 0 lỗi JS.

### 3.4 Kiểm thử tải — CLIENT MÔ PHỎNG (không phải thiết bị camera) — `server/loadtest.mjs`

Máy kiểm thử: 2 CPU / 8 GB. 8 người/phòng, mỗi client gửi điểm 4 lần/giây. Đầy đủ: `docs/arena-loadtest-result.txt`.

| Client | Phòng | Vào phòng (toàn bộ) | Độ trễ đồng bộ p50 / p95 / p99 | CPU máy chủ TB / max | RAM | Băng thông nhận / client | Rớt | Trận kết thúc |
|---|---|---|---|---|---|---|---|---|
| 2 | 1 | 68 ms | 235 / 241 / 241 ms | 1 / 2 % | 49 MB | 1,8 KB/s | 0 | 1/1 |
| 4 | 1 | 51 ms | 246 / 253 / 255 | 1 / 2 % | 49 MB | 3,1 KB/s | 0 | 1/1 |
| 20 | 3 | 295 ms | 248 / 254 / 257 | 1 / 3 % | 55 MB | 5,4 KB/s | 0 | 3/3 |
| 50 | 7 | 402 ms | 203 / 243 / 246 | 2 / 5 % | 57 MB | 5,8 KB/s | 0 | 7/7 |
| 100 | 13 | 704 ms | 27 / 228 / 230 | 3 / 7 % | 62 MB | 5,8 KB/s | 0 | 13/13 |
| 300 | 38 | 1,8 s | 213 / 238 / 258 | 5 / 10 % | 72 MB | 6,0 KB/s | 0 | 38/38 |
| 500 | 63 | 3,0 s | 211 / 227 / 236 | 7 / 10 % | 84 MB | 6,1 KB/s | 0 | 63/63 |
| 1.000 | 125 | 5,9 s | 141 / 155 / 218 | 11 / 12 % | 107 MB | 6,1 KB/s | 0 | 125/125 |

"Độ trễ đồng bộ" là thời gian từ lúc gửi điểm tới lúc nhận lại bảng điểm có điểm đó. Nó gồm **chu kỳ phát bảng điểm 250 ms** của máy chủ (cố ý gộp để tiết kiệm băng thông), nên giá trị nằm trong khoảng 0–250 ms. Mạng thật (Wi-Fi sự kiện, Internet) sẽ cộng thêm và **chưa đo**.

## 4. Đối chiếu từng mục của tài liệu

| Mục | Yêu cầu | Trạng thái |
|---|---|---|
| 01 | Kiểm kê, tận dụng module, giữ luật / điểm / thời gian / độ khó | PASS (§1; luật lấy từ thử thách, không đổi) |
| 01 | P0: phòng 2 & 4, 1v1, 2v2, mỗi người một thiết bị | PASS (trình duyệt) · **BLOCKED (camera thật)** |
| 01 | P1: LED | Đã có (`led.html`, Top N, bục vinh danh, bảng xếp hạng sự kiện) · NOT TESTED trên LED thật |
| 01 | P1: nhiều đội | Đã có (2–4 đội) |
| 01 | P1: tiếp sức | **Chưa làm** |
| 01 | P2: giải đấu lớn | **Chưa làm** (vòng bảng / loại trực tiếp) |
| 01 | P2: dùng chung camera | **Chưa làm** — tắt, cần nghiên cứu & nghiệm thu 2 người trước |
| 02 | SOLO không cần máy chủ khi offline | PASS (hồi quy 28/28 + edge case) |
| 02 | Duel / 4 người: cùng game, thời gian, độ khó, điều kiện sinh mục tiêu; điểm đối thủ trực tiếp | PASS |
| 03 | 2v2 cộng điểm thời gian thực; 3v3 / 4v4 / tuỳ chỉnh | PASS (đến 16 người / 4 đội; MP-07, e2e) |
| 03 | LIVE BATTLE | PASS |
| 03 | FREE BATTLE / RELAY / STATION / TOURNAMENT | **Chưa làm** |
| 04 | Chủ phòng: tên, mã duy nhất, QR thật, mật khẩu, mã thành viên (Fighter ID); game / thời gian / độ khó / số người / số đội / tên & màu đội; chia đội thủ công / ngẫu nhiên; khoá; mời ra; chuyển quyền; bắt đầu / tạm dừng / kết thúc | PASS. **Logo đội: chưa làm** (máy chủ cố ý không nhận ảnh) |
| 04 | Người chơi: trình duyệt không cài app; Fighter ID; trạng thái camera / kết nối / Ready; số người đã vào; chỉ chủ phòng điều khiển | PASS (avatar: dùng Fighter ID, không ảnh) |
| 04 | Trong trận: điểm cá nhân / đối thủ / đội, hạng, thời gian, chênh lệch, kết nối, thanh so sánh, cao trào 10 s cuối, không che mục tiêu / HUD | PASS. Dải điểm nằm trong vùng cấm; điện thoại xoay ngang: gọn một dòng |
| 04 | Font Việt–Anh, responsive, Premium Arcade | PASS (Montserrat đóng gói; giao diện Arena song ngữ) |
| 05 | Online / LAN / Offline; LAN cần HTTPS tin cậy | Đã có hỗ trợ + hướng dẫn. **LAN HTTPS trên điện thoại thật: NOT TESTED** |
| 05 | AI cục bộ, không truyền video; máy chủ chỉ nhận dữ liệu điều phối | PASS (MP-14; giao thức chỉ có JSON nhỏ) |
| 06 | Vòng đời trận, máy chủ quyết định giờ, Ready sau kiểm tra camera, không tính điểm ngoài giờ, đồng bộ đồng hồ, chống trùng, sai thứ tự, reconnect, một phiên / người | PASS |
| 06 | Tách mô-đun, WebSocket, heartbeat, giới hạn tần suất, tải cao, không gửi landmark | PASS |
| 06 | Không đánh đổi camera / FPS | PASS trong headless (Arena chỉ thêm 1 setInterval 200 ms khi đang thi đấu). Thiết bị thật: BLOCKED |
| 07 | Cách tính điểm đội: Tổng / Trung bình / Xuất sắc nhất | PASS |
| 07 | Cách tính điểm: tiếp sức / nhiều vòng / nhiều game + chuẩn hoá | **Chưa làm** |
| 07 | Lệch người, hoà, bỏ cuộc, mất kết nối | PASS |
| 07 | Bảo mật: phiên, giới hạn, replay, bất thường, khoá luật, nhật ký, trọng tài | PASS |
| 08 | Bảng xếp hạng cá nhân / phòng / đội / game / sự kiện, phân biệt cấu hình; CSV | PASS (API + LED). **Nhiều vòng: chưa làm** |
| 08 | Spectator: tên chương trình, trận, điểm, xếp hạng, đồng hồ, đội dẫn đầu, kết quả, Top 3/5/10, vinh danh, 16:9, không video | PASS (logo chương trình: chưa) |
| 09 | Tải 2 → 1.000+ (client mô phỏng) | PASS (§3.4) · **thiết bị camera thật: BLOCKED** |
| 10 | Tình huống bất thường | 13/13 PASS (§3.3). Wi-Fi quá tải thật & LED mất kết nối thật: NOT TESTED (LED tự kết nối lại như máy khách) |
| 10 | Hai tay / găng / ánh sáng yếu / xoay / nóng máy / 100 lượt / 8 giờ (với Arena) | **BLOCKED / NOT TESTED** |
| 11 | Ảnh / video ≥ 2 và ≥ 4 **thiết bị độc lập** | **BLOCKED** — chỉ có ảnh của 2–5 trình duyệt độc lập trên một máy kiểm thử |

## 5. Kịch bản nghiệm thu cho UDIKA (thiết bị thật)

1. Dựng máy chủ LAN HTTPS (hướng dẫn §3). 2 điện thoại + 1 laptop + 1 TV LED.
2. 1 vs 1 bằng camera: so điểm trên 2 máy với LED và CSV. Thử rút Wi-Fi 10 s một máy, tải lại trang, xoay máy.
3. 2 vs 2 bằng camera (4 thiết bị), rồi 4 người tự do.
4. Quay video màn hình từng máy + LED. Ghi nhận độ trễ cảm nhận, FPS (Shift+D), nhiệt độ máy sau 30 phút.
