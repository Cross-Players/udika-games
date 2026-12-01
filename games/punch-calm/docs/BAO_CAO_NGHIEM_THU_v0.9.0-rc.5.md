# Báo cáo nghiệm thu PUNCH CALM 0.9.0-rc.5 — OFFLINE SHOW CONTROL (P0)

Ngày: 2026-11-30 · Môi trường kiểm thử: máy chủ cục bộ thật (Node), Chromium tự động (Playwright) trên Linux sandbox, **không GPU, không camera, không LED/HDMI vật lý, không Internet**.
Bằng chứng: `qa/show_e2e.py` (28 kịch bản, hai cửa sổ thật: Bàn điều khiển + LED, người chơi Arena là trình duyệt riêng chơi game thật bằng chạm), ảnh `qa/show/*.png`, kết quả `qa/show/show_e2e_result.json`, `tests/show.test.mjs` (SC-01..09), `qa/show/perf.json`.

## 1. Ma trận đã có / thiếu / lỗi (đối chiếu tài liệu với mã RC4 trước khi làm)
| Yêu cầu | Trước rc.5 | rc.5 |
|---|---|---|
| Tách màn quản trị / màn LED | Không — LED dùng chung cửa sổ game (Duplicate lộ thao tác) | `/control`, `/display`, `/referee`; LED không menu/con trỏ/thông báo quản trị |
| PREVIEW – PROGRAM – TAKE | Không có | Có; máy chủ giữ Draft/Program; LED không nhận Draft |
| Lệnh commandId/revision/ACK-NACK, quyền máy chủ, lease | Không có | Có |
| 13 cảnh, media cục bộ | Chỉ trang LED bảng điểm Arena | Có |
| Giữ hình / Blackout / Tắt tiếng / Mở lại LED | Không | Có |
| Vinh danh cần trọng tài | Xác nhận do chủ phòng | Trang trọng tài + chặn ở máy chủ |
| SOLO trên LED không lộ menu | Không | Game thật chạy trong cửa sổ LED chế độ stage |
| Lỗi phát hiện trong lúc làm | — | Khởi tạo chủ đề ghi đè trò/thời lượng đã nạp (sửa); SW trả nhầm trang (sửa); logo đè vùng game (sửa); lease bị "treo" khi đóng tab (sửa: trả quyền khi đóng tab) |

## 2. Ma trận nghiệm thu bắt buộc (mục 06 tài liệu)
| Kịch bản | Kết quả bắt buộc | Trạng thái | Bằng chứng |
|---|---|---|---|
| Sửa logo, tên đội, mở cài đặt | LED không đổi trước TAKE | **PASS** | T04: DOM & điểm ảnh LED giống hệt trước/sau; SC-01: LED không nhận chuỗi nháp nào |
| TAKE liên tiếp / lệnh trùng | Không reset trận, không thực thi trùng | **PASS** | T07, SC-02 (id trùng trả kết quả cũ; bản nháp cũ bị từ chối) |
| Chuyển cảnh khi chơi | Camera, điểm, đồng hồ tiếp tục | **PASS** (điểm/đồng hồ) · camera **NOT TESTED** | T12 (Arena), T23 (SOLO): trận & đồng hồ chạy tiếp. Không có camera thật |
| Freeze / Blackout | Chỉ ảnh hưởng LED; restore đúng cảnh | **PASS** | T13, T14, SC-04 |
| Pause / Resume / End | Đúng trạng thái; không cộng điểm sai | **PASS** | T15 (điểm đứng yên khi dừng), T17 (END 2 bước), SC-05 |
| Đóng / reload Admin | LED tiếp tục nếu server còn chạy | **PASS** | T05, T16, T16b |
| Rút / cắm HDMI; đổi độ phân giải | Không dừng game; khôi phục đúng màn | **PARTIAL** | Đổi kích thước/tỉ lệ cửa sổ LED: PASS (T21). Cảnh báo "đổi màn hình" có trong mã (theo `screen.*`) nhưng **rút HDMI vật lý: NOT TESTED** |
| Mất LAN / reconnect / restart server | Fallback an toàn; không mất kết quả đã chốt | **PASS** (restart) · mất LAN: PASS ở Arena (rc.4 C06), Show: nhãn "ĐIỂM TẠM THỜI" có trong mã, **chưa có kịch bản tự động riêng** | T20, SC-07 |
| Hai operator / player gửi lệnh trái quyền | Từ chối theo quyền | **PASS** | T08, SC-03, SC-06 (máy chủ kiểm, không chỉ ẩn nút) |
| Âm thanh Preview / Program | Không phát trùng, mute đúng nguồn | **PASS** (bàn điều khiển 0 nguồn âm thanh) · nghe thực tế **NOT TESTED** | T25 |
| 7 game, SOLO và ARENA 2/4 người | Không che mục tiêu; không suy giảm camera | SOLO 7 trò **PASS** (T22, đúng trò, có điểm); ARENA 2 người qua bàn điều khiển **PASS** (T10–T19), 4 người qua máy chủ mới **PASS** (mp_e2e team); camera **NOT TESTED** | ảnh `t22_led_solo_*.png` |
| VI/EN; 16:9, 21:9, custom | Không lỗi dấu, cắt chữ, méo | **PASS** | T21 (21:9, 32:9, 4:3, tuỳ chỉnh; chữ không tràn) |
| Máy sạch, xoá cache, ngắt WAN | Khởi động & chơi đầy đủ offline | **PASS** trong sandbox (0 request ra Internet, T27) · gói Windows với MediaPipe/node.exe thật **BLOCKED** (cần máy build có Internet) | |
| 100 lượt và 8 giờ | Ghi FPS, độ trễ, lỗi, RAM | **NOT TESTED** | |

## 3. Số đo (sandbox, chỉ để so sánh tương đối — KHÔNG phải số đo trên máy thật)
- TAKE → LED đổi cảnh: 89 ms (cùng máy, localhost).
- FPS vòng vẽ game, **cùng trò Punch Clown**: trong cửa sổ LED 59–60 fps (kể cả khi bàn điều khiển mở) vs trang game thường 60 fps. (Một lần đo khác trò — smash 54 vs clown 59 — là so sánh sai, đã loại.)
- Không tuyên bố độ trễ bằng 0. Phải đo camera trước/sau trên thiết bị thật.

## 4. Giới hạn nói rõ
- Trình duyệt bắt buộc **một lần bấm lên cửa sổ LED** để vào toàn màn hình và bật âm thanh; bàn điều khiển cảnh báo cho tới khi làm.
- Ván SOLO chạy trong cửa sổ LED: **đóng cửa sổ LED giữa ván SOLO sẽ mất ván đó** (máy chủ chặn lệnh "tải lại LED" khi có ván SOLO). Trận ARENA không bị ảnh hưởng.
- Đặt cửa sổ LED đúng màn hình tự động cần Window Management API (Chrome/Edge, có hỏi quyền); không có thì kéo tay.
- Không có chức năng sửa điểm tay (chỉ trọng tài huỷ kết quả một người) — cố ý, để không có đường sửa điểm lên LED.
- Âm thanh Arena: máy người chơi vẫn có tiếng game riêng (phản hồi cú đấm).
- `mp_chaos` C06 (mất mạng 6 s) lặp lại 3 lần: 1 PASS / 2 FAIL do bộ giả lập mất mạng của Playwright không chặn ổn định kết nối lại localhost; mã kết nối Arena không đổi từ rc.4 (rc.4: 2/2 PASS). Cần thử rút Wi-Fi thật.

**Không công bố thương mại:** còn NOT TESTED/BLOCKED ở camera thật, LED/HDMI vật lý, gói offline Windows với tài nguyên thật, 8 giờ. Video hai màn hình vật lý theo mục 07 chưa quay được trong môi trường này.
