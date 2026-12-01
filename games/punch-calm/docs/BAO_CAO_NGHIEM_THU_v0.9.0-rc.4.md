# Báo cáo nghiệm thu PUNCH CALM 0.9.0-rc.4 — Tích hợp ARENA + OFFLINE FIRST

Ngày: 2026-11-30. Môi trường kiểm thử: máy chủ Linux trong sandbox, Chromium tự động (Playwright), **không có camera vật lý, không có điện thoại/iPad thật, không có Internet** (npm ci/tải mô hình AI/node.exe không thực hiện được tại đây).

## Kết quả
| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| `npm test` (unit + máy chủ thật qua WebSocket/HTTP/HTTPS) | PASS 203/203 | MP-01..19, MP-W1..W3, ST-01..07, RC2/RC3 |
| TS2488 / DOM.Iterable | PASS | tsconfig.test.json; Array.from |
| E2E 7 trò × 2 phong cách × VI/EN (chơi chạm) | PASS 28/28, 0 lỗi JS | qa/e2e_m.py |
| Arena 1v1 / 4 FFA / 2v2 qua máy chủ mới | PASS — điểm máy chủ = điểm từng máy, kết quả giống nhau mọi máy, QR = LAN HTTPS | qa/mp_e2e.py, ảnh `qa/ui/mp_*` |
| Arena sự cố (13 kịch bản: reload, mất mạng, restart server, 2 phòng song song…) | PASS 13/13 | qa/mp_chaos.py |
| Gói offline: giải nén sạch → KIEM TRA → START → STOP; checksum phát hiện tệp hỏng; 0 request ra Internet (HTTP & HTTPS) | PASS với **tài nguyên AI giả lập** (FIXTURE) | /tmp/pkgt, netaudit |
| Gói offline với MediaPipe/mô hình/node.exe THẬT | **BLOCKED** | cần máy build có Internet: `npm ci && npm run package:event` |
| HTTPS LAN: CA nội bộ, chứng chỉ có IP LAN, tin cậy khi cài CA, bị chặn khi chưa cài | PASS (Node TLS, curl) | MP-W3, ST-07 |
| HTTPS LAN trên iPhone/iPad Safari, Android Chrome, Windows Chrome | **NOT TESTED** (không có thiết bị) | |
| Camera thật, tay trần/găng, ánh sáng yếu, FPS/độ trễ thật | **NOT TESTED** | |
| 100 lượt / 8 giờ trên máy thật; tải 2…1000 client | 100 lượt: PASS (rc.2, giả lập); 8 giờ: NOT TESTED; tải: PASS giả lập (`docs/arena-loadtest-result.txt`) | |

Không công bố thương mại: còn BLOCKED/NOT TESTED ở camera, thiết bị thật, gói offline với tài nguyên thật.
