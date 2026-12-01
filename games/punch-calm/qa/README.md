# Kiểm thử tự động bằng trình duyệt (Playwright, Python)

Chạy trên bản build xem thử (`/home/claude/demo-adult`, `/home/claude/demo-kids` trong máy kiểm thử — sửa đường dẫn cho máy bạn).
`pip install playwright && playwright install chromium`

| Script | Nội dung |
|---|---|
| `e2e.py` | 7 trò × 2 phong cách × 2 ngôn ngữ, đếm lỗi JS |
| `edge.py <demo-dir-name> [mã,...]` | E01–E11 tình huống bất thường (dữ liệu hỏng, chuyển trò, xoay, ẩn trang, tên dài, camera bận, offline, khôi phục, ảnh giả, hai tay, 100 lượt) |
| `stress.py` | bấm chơi 2 lần, 15 lần tạm dừng, 30 vòng vào/ra, đếm bộ đếm giờ / listener |
| `heap100.py N` | N lượt liên tiếp, ép GC đo heap (phát hiện rò rỉ) |
| `perf.py <dir> smash <tag>` | FPS / frame time trong 10 s đấm liên tục (headless — chỉ so sánh trước/sau) |
| `wall6.py` | ảnh 6 trạng thái tường pha lê |
| `solo_land.py` | đếm chồng lấn thanh nút / HUD ở 5 kích thước × 2 phong cách |
| `rot.py` | vị trí nút CHƠI TIẾP sau khi xoay máy |

## rc.6 — Show Control, LED, mạng, độ bền (máy chủ cục bộ thật `server/arena-server.mjs` + bản build xem thử `/home/claude/demo-m`, `/home/claude/m-adult`, `/home/claude/m-kids`)
Chơi bằng chạm/chuột (máy kiểm thử không có camera) — **không thay nghiệm thu camera thật** (`docs/KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md`). Kết quả JSON trong `qa/show/`.
| Script | Nội dung |
|---|---|
| `show_e2e.py` | 28 kịch bản hai cửa sổ thật (Bàn điều khiển + LED): PREVIEW/PROGRAM/TAKE, quyền, giữ hình, blackout, 7 trò SOLO trên LED (có điểm), Arena, trọng tài, vinh danh, khởi động lại máy chủ |
| `show_mp_flow.py duel\|ffa\|team` | Thi đấu đầu cuối qua Bàn điều khiển: phòng → QR → READY → START → PAUSE → RESUME → KẾT THÚC 2 bước → trọng tài → vinh danh; tổng điểm đội; rớt người giữa trận; tắt tiếng máy người chơi. `VIDEO=<thư mục>` để quay video |
| `show_resilience.py` | Đóng / tải lại / lệnh tải lại / đổi độ phân giải LED giữa ván SOLO → không mất ván; mất nhận diện → tạm dừng an toàn + cảnh báo; KẾT THÚC / Huỷ khi LED chưa mở lại |
| `srv_restart_solo.py` | Tắt máy chủ 3 s giữa ván SOLO: ván chạy tiếp, điểm không mất, kỹ thuật viên tự nhận lại quyền, kết quả lên bảng đúng 1 lần |
| `clown_score.py` | Punch Clown: trúng → điểm/hit/combo tăng; trượt; liên tục; hai tay (T22) |
| `netcut.py` + `mp_netcut.py` | Proxy TCP "giữ kết nối treo" như router mất sóng: mất mạng 5/10/30/60 s, mọi người rớt cùng lúc, mất đúng lúc chốt điểm, kỹ thuật viên mất mạng |
| `c06_investigate.py` | Điều tra C06 (ghi dòng thời gian từng phía) |
| `mp_chaos.py` | 13 sự cố Arena (C01–C13) |
| `soak100.py adult\|kids [N]` | N lượt SOLO liên tiếp qua Bàn điều khiển → LED, xoay 7 trò; heap, RAM/CPU máy chủ, FPS, lỗi JS; khởi động lại máy chủ → bảng điểm còn đủ |
| `show_perf_rc6.py` | FPS game trên LED khi Bàn điều khiển mở / đóng, so với trang game thường (cùng trò) |
