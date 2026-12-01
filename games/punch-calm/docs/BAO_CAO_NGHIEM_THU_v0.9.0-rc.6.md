# Báo cáo nghiệm thu PUNCH CALM 0.9.0-rc.6 – FINAL OFFLINE & SHOW CONTROL STABILITY FIX

**Ngày:** 2026-12-01

**Môi trường kiểm thử:**
- Máy chủ cục bộ thật (`server/arena-server.mjs`).
- Chromium tự động (Playwright) trên Linux sandbox.
- **Không** có GPU, camera, LED/HDMI vật lý, router, điện thoại hay Internet.

**Cách đọc trạng thái:**
- **PASS:** đã kiểm thử tự động, có bằng chứng.
- **PARTIAL:** đạt một phần, ghi rõ phần thiếu.
- **BLOCKED:** không thể làm trong môi trường này.
- **NOT TESTED:** chưa kiểm.

Chơi trong kiểm thử bằng chạm/chuột. **Không có mục camera nào được ghi PASS.**

**Kết luận:** rc.6 **CHƯA đủ điều kiện phát hành thương mại.** Các P0 về camera thật, bộ chạy Windows thật, HDMI/router thật và 8 giờ đang BLOCKED / NOT TESTED. Phần mềm không còn lỗi P0 nào đã biết mà chưa sửa.
- Danh sách lỗi và hạn chế: `docs/LOI_CON_TON_TAI_v0.9.0-rc.6.md`.
- Kịch bản nghiệm thu thiết bị thật: `docs/KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md`.

## 1. Danh mục kiểm tra của chủ đầu tư
| Mục | Trạng thái | Bằng chứng / ghi chú |
|---|---|---|
| Bộ chạy Windows offline đầy đủ | **PARTIAL / BLOCKED** | Có công cụ một-nhấp `TAO_BO_CHAY_OFFLINE.bat` + `builder/tao-bo-chay-offline.ps1` và luồng đóng gói `package:event` (đã dùng từ rc.4). **ZIP chạy thật (node.exe + mô hình AI) chưa tạo được ở đây** vì không có Internet. Tệp .bat/.ps1 **chưa chạy trên Windows** (D1) |
| Khởi động không cần Internet, không cache | **PASS (sandbox)** · máy Windows sạch **NOT TESTED** | Mọi kịch bản chặn và đếm yêu cầu ra ngoài: 0 yêu cầu (show_e2e T27, show_mp_flow x-8). Kịch bản O2–O6 |
| Camera nhận diện chính xác hai tay | **NOT TESTED** | Logic hai tay ở engine: PASS (CL-4, CL-5). Camera thật: C1–C2 |
| Nhận diện găng boxing | **NOT TESTED** | Chế độ mặc định "Theo cổ tay (Pose)" không cần thấy ngón tay. Kịch bản C3 |
| Chơi đủ 7 trò bằng camera thật | **NOT TESTED** | 7 trò bằng chạm: PASS (e2e_m 28/28: 7 trò × 2 phiên bản × VI/EN, có điểm, 0 lỗi JS; show_e2e T22 trên LED) |
| Thi đấu LAN 1 vs 1 | **PASS** (một máy, nhiều trình duyệt) · router thật NOT TESTED | show_mp_flow duel 7/7, mp_e2e duel |
| Thi đấu LAN 4 người và 2 vs 2 | **PASS** (như trên) | show_mp_flow ffa 8/8, team 8/8; mp_e2e ffa, team |
| Hai màn hình vật lý độc lập | **PARTIAL** | Hai cửa sổ thật độc lập: PASS (show_e2e 28/28). Màn vật lý: L1 |
| Rút và cắm HDMI không mất ván | **PARTIAL** | Đổi độ phân giải cửa sổ LED giữa ván: PASS (R4). Đóng/mở lại LED: PASS (R1). HDMI vật lý: L2 |
| Đóng và mở lại LED không mất ván SOLO | **PASS** (cửa sổ trình duyệt) | R1, R2, R3, R6, R7. Camera khởi động lại cùng cửa sổ (D3) |
| Khôi phục kết nối mạng ổn định | **PASS** (proxy giả lập router) · router thật NOT TESTED | mp_netcut 8/8, mp_chaos 13/13 (C06 PASS), srv_restart_solo 3/3 |
| Âm thanh sân khấu không bị trùng | **PASS** (kỹ thuật) · nghe thực tế NOT TESTED | Bàn điều khiển có 0 nguồn âm thanh (T25). Tắt tiếng máy người chơi: PASS (x-2) |
| Chạy liên tiếp 100 lượt | **PASS** (tự động, tua đồng hồ) · camera thật NOT TESTED | soak100: Người lớn 100/100, Trẻ em 100/100 (mục 6) |
| Vận hành liên tục 8 giờ | **NOT TESTED** | Kịch bản D2 |
| Bàn giao mã nguồn và bộ chạy hoàn chỉnh | **PARTIAL** | Mã nguồn đầy đủ + lockfile + test + công cụ tạo bộ chạy: có. Bộ chạy đã đóng sẵn: BLOCKED (D1) |

## 2. Đối chiếu từng mục tài liệu RC6
| # | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| 1–4 | Bộ chạy Windows offline, đủ runtime/AI/phông/âm thanh, không npm khi vận hành, một nút START | **PARTIAL** | `package-event.mjs` chặn đóng gói nếu thiếu: WASM, 2 mô hình (>1 MB), phông, âm thanh, node.exe, hoặc còn URL Internet (`audit-offline`). `START PUNCH CALM.bat` một nút. Tạo gói: `TAO_BO_CHAY_OFFLINE.bat`. Chưa ra được ZIP thật (BLOCKED) |
| 5 | Máy Windows sạch, xoá cache, ngắt Internet | **BLOCKED** | O2–O6 |
| 6–7 | 7 trò bằng camera thật offline, không dùng click thay camera | **NOT TESTED** | O5 |
| 8, 11 | Tách vòng đời engine/camera khỏi cửa sổ LED | **PARTIAL** | Trạng thái ván nằm ở máy chủ. Engine/camera vẫn chạy trong cửa sổ LED (D3) |
| 9–10 | LED không phải nơi duy nhất giữ trạng thái; đóng/tải lại/mở lại không mất trận | **PASS** | R1–R3, R6–R7; srv_restart_solo RS1–RS2 |
| 12 | Không chạy trùng AI/camera | **PASS** (cấu trúc) | Bàn điều khiển: 0 iframe, 0 video, 0 script MediaPipe, không gọi camera (`perf_rc6.json`). LED: một engine. Mở lại LED tạo engine mới thay engine cũ (cửa sổ cũ đã đóng) |
| 13 | Khôi phục đúng cảnh, điểm, đồng hồ | **PASS** | R1: máy chủ giữ 525 điểm / 33,2 s → LED mở lại 525 điểm / 33,0 s (làm tròn xuống giây). RESUME chơi tiếp |
| 14 | Mất nhận diện → tạm dừng an toàn + báo riêng kỹ thuật viên | **PASS** (mô phỏng lý do chặn trong engine) | R5: đồng hồ và điểm đứng yên; cảnh báo đỏ "MẤT NHẬN DIỆN" chỉ ở bàn điều khiển |
| 15 | Rút HDMI, đóng LED, tải lại LED, đổi độ phân giải | **PASS** trừ HDMI vật lý (NOT TESTED) | R1–R4 |
| 16–17 | Điều tra C06, không đổ lỗi công cụ khi chưa có bằng chứng | **PASS** | Mục 4 |
| 18 | Router và thiết bị thật | **NOT TESTED** | N1–N5 |
| 19 | Reconnect, heartbeat, session, quyền điều khiển, đồng bộ điểm | **PASS** | mp_netcut; N-OP; srv_restart_solo (tự nhận lại quyền sau khi máy chủ khởi động lại) |
| 20 | 5 / 10 / 30 / 60 giây | **PASS** | N05, N10, N30, N60-ALL: phát hiện mất kết nối sau 7,5–9 s, nối lại 0,3 s sau khi có mạng, điểm chốt khớp |
| 21 | Nhiều người mất cùng lúc | **PASS** | N60-ALL (4 máy, 60 s) |
| 22 | Không cộng trùng điểm | **PASS** | N-FINAL: điểm máy chủ = điểm trên từng máy, 1 bản ghi kết quả mỗi trận. RS2: 1 dòng bảng điểm |
| 23 | Không công bố kết quả chưa xác nhận | **PASS** | N-HONOR; show_mp_flow x-7 (vinh danh bị chặn trước xác nhận) |
| 24 | Kỹ thuật viên mất mạng đột ngột | **PASS** | N-OP: máy khác nhận quyền sau 22,5 s (≤ 30 s). Máy cũ nối lại không giật quyền |
| 25–29 | Camera thật nhiều nền tảng, hai tay, găng, ánh sáng, nhanh, che khuất, người ngoài vùng, độ trễ thật | **NOT TESTED** | C1–C10. Đo bằng Shift+C và video 240 fps |
| 30 | FPS/độ trễ khi mở và đóng Show Control | **PASS** (FPS vòng vẽ, headless) · độ trễ camera NOT TESTED | Cùng trò Punch Clown, 3 lần. LED khi bàn điều khiển MỞ: 59,8 / 59,5 / 60,0 fps; ĐÓNG: 60,1 / 59,9 / 57,5 fps. Trang game thường: 59,5 / 58,7 / 60,1 fps |
| 31 | Preview/Program không tạo vòng AI | **PASS** | perf_rc6: bàn điều khiển không có video, không có MediaPipe, không gọi camera |
| 32 | Ưu tiên camera/gameplay hơn trang trí | **PASS** (thiết kế) | Logo ẩn khi đang gameplay; khi phát Gameplay SOLO, LED chỉ còn thanh góc, không phủ toàn khung lên game. Cài đặt "Chất lượng đồ hoạ" có sẵn |
| 33–37 | T22 Punch Clown | **PASS** | Nguyên nhân: **bài test** click ngẫu nhiên và chọn mục tiêu bằng `punchable` thay vì `punchableAt(now)`. Logic tính điểm không lỗi. CL-1..6: trúng (điểm/hit/combo tăng), trượt, 15 cú liên tục, hai tay hai mục tiêu (+2), hai tay một mục tiêu (+1, cú kia "duplicate"), một cú báo hai lần (+1). T22 giờ chỉ PASS khi điểm > 0 và đúng trò |
| 38–41 | 1v1, 4 người, 2v2 đầu cuối | **PASS** | show_mp_flow: phòng → QR trên LED → READY → START → PAUSE (điểm đứng yên) → RESUME → KẾT THÚC 2 bước → trọng tài → vinh danh |
| 42 | Tổng điểm đội | **PASS** | team-6: Blue 1.595 = 985 + 610; Red 1.210 = 635 + 575. MP-07 |
| 43 | Hoà điểm | **PASS** | MP-20 (1v1 hoà: cả hai hạng 1; 2v2 2400–2400: hai đội hạng 1). LED hiện "ĐỒNG VÔ ĐỊCH" |
| 44 | Người chơi mất kết nối giữa trận | **PASS** | ffa-6: đóng hẳn máy → kết quả giữ 120 điểm đã gửi, 3 máy còn lại không ảnh hưởng. Mất mạng tạm thời: mục 20–21 |
| 45 | LAN không Internet | **PASS** (sandbox) | 0 yêu cầu ra ngoài |
| 46 | Giữ PREVIEW–PROGRAM–TAKE | **PASS** | show_e2e 28/28 chạy lại sau mọi thay đổi |
| 47–49 | Bàn điều khiển 1366×768 / 1920×1080, nút chính luôn thấy, cấu hình nâng cao riêng | **PASS** | Thanh thao tác cố định ở đỉnh (sticky). Video `1v1_hai_cua_so` quay ở 1366×768 |
| 50 | Không nội dung quản trị trên LED | **PASS** | T04, T27; LED nhận `publicLive` (không cờ, không camera) |
| 51 | Thông tin LED lớn hơn | **PASS** | Điểm 20cqmin, đồng hồ 11cqmin. Ảnh `mp_*_2_live.png` |
| 52 | Logo không che mục tiêu | **PASS** | Logo ẩn ở vùng gameplay; ảnh T22 |
| 53–54 | VI/EN không cắt chữ; 16:9 / 21:9 / 32:9 / tuỳ chỉnh | **PASS** | T21, e2e_m (không lộ khoá dịch) |
| 55 | Chọn màn hình thủ công | **PASS** (giao diện + toạ độ) · màn vật lý NOT TESTED | Nút trái/phải màn chính, X/Y/W/H |
| 56 | Âm thanh thực tế, không trùng | **PARTIAL** | Kỹ thuật PASS; nghe bằng loa L8 NOT TESTED |
| 57 | Tắt tiếng thiết bị người chơi | **PASS** | x-2: 2/4/4 máy đều tắt tiếng |
| 58 | Giữ hình / Blackout không đổi gameplay | **PASS** | T13, T14 |
| 59 | 100 lượt liên tiếp | **PASS** (tự động) | Mục 6 |
| 60 | 8 giờ | **NOT TESTED** | D2 |
| 61 | CPU, RAM, FPS, độ trễ camera, lỗi JS | **PARTIAL** | Có CPU/RAM máy chủ, heap, FPS, lỗi JS. Độ trễ camera cần camera |
| 62 | Bộ nhớ không tăng bất thường | **PASS** (100 lượt) | Heap 4,1 → 6,0 MB sau 40 lượt (khởi động bộ đệm), rồi phẳng 6,0–6,2 MB tới lượt 100. RAM máy chủ 62 → 69 MB, phẳng từ lượt 40 |
| 63 | Khôi phục sau khi máy chủ khởi động lại | **PASS** | srv_restart_solo, mp_chaos C08, show_e2e T20 |
| 64 | Kết quả đã xác nhận không mất | **PASS** | soak: 100/100 dòng bảng điểm còn sau khởi động lại (mỗi phiên bản). Store fsync (rc.4) |
| 65 | 7 trò × 2 phiên bản | **PASS** (chạm) | soak100 cả hai phiên bản xoay 7 trò; e2e_m |

## 3. Kiểm thử hồi quy rc.6 (chạy lại sau thay đổi cuối)
| Bộ | Kết quả |
|---|---|
| `npm test` | 213/213 |
| `qa/show_e2e.py` | 28/28 |
| `qa/show_mp_flow.py` duel / ffa / team | 7/7 · 8/8 · 8/8 |
| `qa/show_resilience.py` | 8/8 |
| `qa/srv_restart_solo.py` | 3/3 |
| `qa/clown_score.py` | 7/7 |
| `qa/mp_netcut.py` | 8/8 |
| `qa/mp_chaos.py` | 13/13 ở **3/3 lần chạy** liên tiếp (C06 PASS cả 3; rc.5: 1/3) |
| `qa/mp_e2e.py` duel / ffa / team | điểm máy chủ = điểm trên máy, kết quả giống nhau mọi máy, 0 lỗi JS |
| `qa/e2e_m.py` | 28/28 lượt có điểm, 0 lỗi JS, không lộ khoá dịch |
| `qa/soak100.py` | Người lớn 100/100 · Trẻ em 100/100 |

## 4. C06 – điều tra (mục 16–17)
- **Hiện tượng rc.5:** 1 PASS / 2 FAIL. Máy người chơi vẫn báo "online" suốt lúc mất mạng.
- **Bằng chứng:** `qa/show/c06/`. Dòng thời gian phía người chơi cho thấy `readyState = 2` (CLOSING) kéo dài 6 giây, không có sự kiện `close`. Máy chủ cũng không ghi nhận đóng kết nối.
- **Kết luận:** lỗi **thật của phần mềm**, không phải của công cụ. Router mất sóng tạo đúng trạng thái "nửa mở" này: ứng dụng không nhận được tín hiệu đóng nên tin là còn kết nối.
- **Sửa:**
  - Heartbeat hai chiều. Người chơi ping mỗi 2 s, không nhận gì trong 7 s thì coi là chết và chủ động nối lại. Bàn điều khiển/LED: 3 s / 9 s. Máy chủ trả `pong`.
  - Điểm cuối được giữ và gửi lại tới khi máy chủ xác nhận.
- **Kiểm lại:**
  - `c06_investigate.py`: 8/8 lần.
  - `mp_chaos` C06: PASS 3/3 lần chạy (rc.5: 1/3).
  - Proxy giữ kết nối treo (`netcut.py`, sát với router thật hơn chế độ offline của trình duyệt): N05–N60-ALL PASS.

## 5. Video (tự động, KHÔNG phải thiết bị thật)
- `PunchCalm_rc6_video_tudong_1v1_hai_cua_so.mp4`: Bàn điều khiển và LED cạnh nhau, trận 1 vs 1 từ phòng chờ tới vinh danh.
- `PunchCalm_rc6_video_tudong_LED_dong_mo_lai.mp4`: bàn điều khiển khi LED bị đóng/tải lại giữa ván SOLO. Thấy cảnh báo "VÁN SOLO BỊ GIÁN ĐOẠN — ĐÃ GIỮ …", RESUME, mất nhận diện.
- **Video thực tế hai màn hình và video chơi bằng camera thật: BLOCKED.** Cần quay theo kịch bản thiết bị thật.

## 6. Độ bền 100 lượt (`qa/show/soak_adult.json`, `soak_kids.json`)
**Cách chạy:**
- 100 lượt SOLO liên tiếp qua đường vận hành thật: Bàn điều khiển → TAKE → engine trong cửa sổ LED → START → hết giờ → bảng điểm.
- Xoay 7 trò. Mỗi lượt chơi ~2 s bằng click rồi **tua đồng hồ** tới hết giờ.
- Hai phiên bản chạy song song, mỗi phiên bản 36 phút.

**Kết quả:**

| Phiên bản | Lượt đạt | Heap trang LED (lượt 1 → 40 → 100) | RAM máy chủ (lượt 1 → 100) | CPU máy chủ (100 lượt) | FPS engine | Lỗi JS | Bảng điểm sau khởi động lại |
|---|---|---|---|---|---|---|---|
| Người lớn | 100/100 | 4,1 → 6,0 → 6,2 MB | 62 → 69 MB | 5,7 s | 60–61 | 0 | 100/100, đúng điểm |
| Trẻ em | 100/100 | 4,2 → 5,7 → 5,9 MB | 62 → 69 MB | 5,8 s | 61 | 0 | 100/100, đúng điểm |

**Ghi chú trung thực:**
- Lần chạy đầu báo nhầm 1 lượt (Người lớn) và 6 lượt (Trẻ em) "không lên bảng". Lý do: script so với khung TOP 60 của bàn điều khiển, mà các lượt 0 điểm nằm ngoài top. Đối chiếu tệp lưu bền thì đủ 100/100 và đúng điểm. Script đã sửa.
- Đây **không phải** bài 8 giờ, và không có camera.
