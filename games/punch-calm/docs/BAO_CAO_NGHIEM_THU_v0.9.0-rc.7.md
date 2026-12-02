# Báo cáo nghiệm thu PUNCH CALM 0.9.0-rc.7 – FINAL OFFLINE COMMERCIAL RELEASE GATE

**Ngày:** 2026-12-01

**Môi trường kiểm thử:**
- **(A) Máy Windows 10 thật của khách hàng** (19045, x64, RAM 15,9 GB, 6 luồng CPU, GPU tích hợp Intel, Edge cài sẵn), điều khiển từ xa.
  - Không cài Node.js hay Python cho bộ chạy: bộ chạy dùng `node.exe` đóng kèm.
  - **Không có webcam** (trình duyệt thấy 0 camera).
- **(B) Môi trường phát triển Linux:** Chromium headless (Playwright), máy chủ cục bộ thật. Không GPU, không camera, không Internet.

**Cách đọc trạng thái:**
- **PASS:** đã kiểm, có bằng chứng.
- **PARTIAL:** đạt một phần, ghi rõ phần thiếu.
- **BLOCKED:** thiếu thiết bị hoặc điều kiện.
- **NOT TESTED:** chưa kiểm.

Mọi lượt chơi trong kiểm thử đều bằng chạm/chuột. **Không mục camera nào được ghi PASS.**

**Kết luận:** rc.7 **CHƯA đủ điều kiện phát hành thương mại.**
- Lý do: camera thật, LED/HDMI vật lý, router và điện thoại thật, 8 giờ vẫn BLOCKED / NOT TESTED.
- Đã có **bộ chạy offline production thật** (build và chạy trên Windows thật).
- Danh sách lỗi và hạn chế: `docs/LOI_CON_TON_TAI_v0.9.0-rc.7.md`.
- Kịch bản cho thiết bị thật: `docs/KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md`.

## P0.1 – Bàn giao bộ chạy offline thật
| # | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| 1–3 | Hai ZIP production, đóng sẵn node.exe, MediaPipe, WASM, 2 mô hình AI, phông, âm thanh | **PASS** | Bản Người lớn và Trẻ em, mỗi gói 52,4 MB, 97 tệp; SHA-256 trong `SHA256SUMS.txt`. Có `runtime/node.exe` (85,6 MB), `hand_landmarker.task` (7,8 MB), `pose_landmarker_lite.task` (5,8 MB), 2 tệp WASM (14,7 MB), phông, âm thanh. `PHIEN_BAN.txt` đúng phiên bản và phong cách. Bản Trẻ em có `data-ui-style="kids"` |
| 4 | Chạy TAO_BO_CHAY_OFFLINE.bat và PowerShell trên Windows thật | **PASS** | 3 lần chạy trên máy (A). Lần 1 dừng đúng ở bước 4 với **mã 40** do lỗi kiểu TypeScript (công cụ báo lỗi đúng). Đã sửa, lần 2 và 3 mã thoát 0. Nhật ký: `tao-bo-chay.log`, ảnh `windows_builder_*.jpg` |
| 5 | npm ci, npm test, build:event, package:event, package:event:kids | **PASS** | `npm ci` theo lockfile. `npm test` trên Windows **216/216**. build:event cùng audit-offline: "ĐẠT" cho cả 2 bản |
| 6 | Checksum và toàn vẹn tài nguyên | **PASS** | Node v22.20.0 khớp SHASUMS256 của nodejs.org (bb819d6e…). 2 mô hình đã khoá SHA-256 (`scripts/assets.lock.json`), node.exe đã khoá (`runtime/runtime.lock.json`). KIỂM TRA HỆ THỐNG trên bộ chạy vừa giải nén: **95/95 tệp khớp CHECKSUMS**. Trong trình duyệt, mã băm mô hình tải từ máy chủ khớp tệp khoá |
| 7 | Máy Windows sạch, không Node, không Python, không cache | **PARTIAL** | Bộ chạy giải nén vào thư mục mới và chạy bằng `node.exe` đóng kèm (syscheck: "đóng gói sẵn"). Máy (A) có phần mềm khác (Office, trình duyệt) nhưng bộ chạy không dùng. Chưa thử trên máy vừa cài Windows |
| 8 | Ngắt Internet trước lần khởi động đầu | **PARTIAL** | Không thể ngắt mạng máy (A), vì đó là đường điều khiển từ xa. Thay thế: đo toàn bộ yêu cầu mạng của trang game. Kết quả: 100% tới `localhost:8780`, **0 yêu cầu ra ngoài**, kể cả sau khi khởi tạo và đóng mô hình AI. Phải làm thêm: kịch bản O2 (rút mạng) |
| 9 | Chơi đủ 7 trò bằng camera thật | **BLOCKED** | Máy (A) không có webcam. Kịch bản O5 |
| 10 | Không tải tài nguyên khi vận hành | **PASS** | Như mục 8. Bộ chặn mạng chặn telemetry MediaPipe (`odml.pa.googleapis.com`), **phát hiện trên chính máy (A)** |

## P0.2 – Tách camera và gameplay khỏi LED
| # | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| 11–13 | Engine độc lập; LED chỉ nhận dữ liệu để trình chiếu | **PASS (chế độ tuỳ chọn)** | Chế độ ENGINE RIÊNG: `display.html?view=engine` chạy game + camera; `display.html?view=mirror` chỉ vẽ cảnh + hình chụp cửa sổ engine trên cùng máy. Launcher `START PUNCH CALM - ENGINE RIENG (thu nghiem).bat` |
| 14 | Đóng / tải lại / mở lại LED không reset gameplay | **PASS** (headless + Windows thật, chạm) | `qa/engine_mode.py` 7/7: đóng LED thì ván vẫn chạy, điểm tăng, không bị đánh dấu "gián đoạn"; mở lại và tải lại giữ cùng mã ván; lệnh "Tải lại LED" không tải lại ENGINE. **Windows thật:** "Tải lại LED" giữa ván 90 s → LED kết nối mới (5→7), ENGINE giữ nguyên (2), cùng mã ván, đồng hồ chạy tiếp 73,7 → 67,3 s, LED tự chụp lại engine sau dưới 1,5 s |
| 15 | Không chạy trùng camera / AI | **PASS** | LED mirror không có khung game (0 iframe), không mở camera, không chạy AI (E1). Chế độ thường: Bàn điều khiển không chạy AI (rc.6) |
| 16 | Không truyền video camera qua LAN | **PASS** | Hình chụp engine dùng `getDisplayMedia` trên cùng máy, không qua mạng. Camera chỉ mở trong cửa sổ engine |
| 17 | Độ trễ và FPS trước/sau | **PASS** (đo trên Windows thật, không camera) | Engine **60 fps**, kể cả khi bị che hoàn toàn 18 s (30 mẫu liên tục 60–61). LED nhận hình **43–57 fps**, độ trễ chụp thêm **71–73 ms trung vị, p95 85–86 ms** (300 mẫu, đo bằng mã thời gian 32 bit vẽ trên engine). Chế độ thường không đổi so với rc.6 |
| 18 | Nếu làm giảm chất lượng, giữ phương án rc.6 và báo giới hạn | **PASS** | Vì LED trễ thêm khoảng 70 ms, **mặc định vẫn là chế độ thường** (giữ ván kiểu rc.6). ENGINE RIÊNG là tuỳ chọn. Giới hạn đã ghi trong `HUONG_DAN_HAI_MAN_HINH.md` §7 và mục D6–D8 của danh sách lỗi |
| 19 | Rút HDMI, đóng/mở LED, đổi độ phân giải | **PARTIAL** | Đóng, tải lại, mở lại: PASS. Đổi độ phân giải (chế độ thường): PASS (rc.6 R4). Rút HDMI vật lý: NOT TESTED (G3, L2) |

## P0.3 – Nghiệm thu camera thật
| # | Yêu cầu | Trạng thái |
|---|---|---|
| 20–26 | Hai tay, tay trần/găng, nhanh, ánh sáng yếu/thay đổi, che khuất, người ngoài vùng, 4 nền tảng, độ trễ vật lý, tỉ lệ đúng/bỏ sót/nhầm | **BLOCKED**: không có camera. Đã làm: mô hình AI khởi tạo trên Windows thật (GPU, nguồn "local", Pose 137–249 ms, Hand 181–194 ms). Đã có phương pháp đếm đúng/bỏ sót/nhầm bằng video (kịch bản C1–C11 + "Tỉ lệ nhận diện") |
| 27 | Không dùng chạm/giả lập thay camera | **Tuân thủ**: không mục camera nào ghi PASS |

## P0.4 – LAN offline và Show Control
| # | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| 28 | Router Wi-Fi thật, không WAN | **NOT TESTED** | N1–N5 |
| 29 | 1v1, 4 người, 2v2 | **PASS** (headless) | show_mp_flow duel 7/7 · team 8/8 (chạy lại sau rc.7) · ffa 8/8 (rc.6) |
| 30 | Camera qua LAN HTTPS trên thiết bị thật | **BLOCKED** | C9 |
| 31–32 | Mất Wi-Fi 5/10/30/60 s; không mất / không trùng điểm | **PASS** (proxy giả lập) · thiết bị thật NOT TESTED | mp_netcut 8/8, mp_chaos 13/13 (3/3 lần, rc.6). MP-21: người mất kết nối giữa trận được ghi số lần và thời gian, điểm không trùng |
| 33 | Laptop và LED vật lý độc lập | **PARTIAL** | Hai cửa sổ độc lập trên Windows thật (engine + LED). Màn LED vật lý: NOT TESTED |
| 34–36 | PREVIEW–PROGRAM–TAKE, Blackout, Freeze, Pause, Resume, không nội dung quản trị trên LED | **PASS** | show_e2e 28/28 (chạy lại sau rc.7) |
| 37 | Loa thật, không trùng âm | **PARTIAL** | Kỹ thuật: engine không phát nhạc/tiếng cảnh (E4); chế độ thường như rc.6. Nghe thực tế: NOT TESTED |
| 38 | Tắt tiếng thiết bị người chơi | **PASS** | show_mp_flow x-2 |

## P0.5 – Độ bền
| # | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| 39 | 100 lượt thật, không tua đồng hồ | **PARTIAL** | `qa/soak100.py <style> 100 real`: mỗi lượt chơi **đủ 30 s**, không tua đồng hồ, đi qua Bàn điều khiển → TAKE → LED → START → hết giờ → bảng điểm, xoay 7 trò, chạm liên tục (máy kiểm thử không có camera). Môi trường kiểm thử dừng tiến trình sau khoảng 32 phút: hoàn thành **39 lượt Người lớn + 39 lượt Trẻ em = 78 lượt thật**, cả 78 có kết quả trên bảng điểm lưu bền, **0 lỗi JS**. Ngoài ra rc.6 đã chạy 100/100 × 2 phiên bản ở chế độ tua đồng hồ. Còn thiếu 100 lượt liên tục bằng camera thật (D1 trong kịch bản) |
| 40 | 8 giờ | **NOT TESTED** | D2 |
| 41 | CPU, RAM, GPU, FPS, độ trễ camera, nhiệt độ | **PARTIAL** | CPU/RAM máy chủ, heap, FPS, lỗi JS: có (mục 39). GPU, độ trễ camera, nhiệt độ: cần máy thật |
| 42 | Rò rỉ bộ nhớ | **PASS** (trong phạm vi đã chạy) | Heap trang LED/engine: 4,4 MB (lượt 1) → 6,2 (lượt 10) → 6,3 (lượt 20) → 6,3 MB (lượt 30), đi ngang sau khi khởi động bộ đệm. RAM máy chủ 62 → 67 → 71 → 71 MB. FPS engine 61. Lần chạy 100 lượt (rc.6, tua đồng hồ): đi ngang từ lượt 40 tới 100 |
| 43 | Camera không mất kết nối bất thường | **BLOCKED** | Không có camera |
| 44 | Không treo / tự thoát | **PASS** (headless) | 200 lượt, 0 lỗi JS, không treo |
| 45 | Kết quả còn sau khởi động lại máy chủ | **PASS** | soak rc.6: bảng điểm sau khởi động lại 100/100 mỗi phiên bản; srv_restart_solo 3/3 |

## P1 – Công cụ vận hành
| # | Yêu cầu | Trạng thái | Bằng chứng |
|---|---|---|---|
| 46 | Script đóng gói trên Windows | **PASS** | Như mục 4 |
| 47 | Không phụ thuộc wildcard của Windows | **PASS** | `scripts/run-tests.mjs` tự liệt kê test; `npm test` chạy được trên Windows (216/216) |
| 48 | Cố định checksum mô hình và runtime | **PASS** | `scripts/assets.lock.json`, `runtime/runtime.lock.json` (có trong git) |
| 49 | Không dùng nhầm ZIP cũ | **PASS** | Bước 0 chuyển ZIP cũ sang `release\_cu\<ngày-giờ>`. Bước 6 chỉ chấp nhận đúng tên phiên bản và kiểm `PHIEN_BAN.txt`. package-event chặn đóng gói bản build của phong cách khác (`data-ui-style`) |
| 50 | Báo lỗi rõ, trả mã lỗi | **PASS** | Mã 10/20/30/40/50/60. Đã thấy thật mã 40 ở lần 1. `.bat` trả đúng `%ERRORLEVEL%` |
| 51 | Mất kết nối trong bảng kết quả và CSV | **PASS** | MP-21. CSV có cột "Kết nối" ("Mất kết nối 1 lần (~12 s)" / "Ổn định") và cờ tiếng Việt. Bảng kết quả và trang trọng tài hiện "mất kết nối ×N (~s)" |
| 52 | Giữ phông VI/EN và giao diện rc.6 | **PASS** | e2e_m 28/28 (rc.6), show_e2e 28/28; không đổi CSS gameplay |

## Bằng chứng (ZIP bằng chứng)
- `evidence/windows_builder_buoc1-3.jpg`, `windows_builder_loi_40_lan1.jpg`, `windows_builder_thanh_cong.jpg`, `windows_builder_final_thanh_cong.jpg`: cửa sổ công cụ trên Windows thật.
- `evidence/windows_runner_may_chu_an_pin.jpg`: máy chủ bộ chạy khởi động (đã che mã PIN).
- `evidence/p02_engine_mirror_windows.jpg`, `windows_engine_profile_moi_khong_popup.jpg`, `windows_engine_mode.json`: đo P0.2 trên Windows.
- `final/tao-bo-chay.log`, `BAO_CAO_DONG_GOI.txt`, `SHA256SUMS.txt`: nhật ký build thật.
- `qa/show/*.json`: kết quả kiểm thử tự động (headless).
- **Video camera thật, video hai màn hình vật lý, video LAN không Internet, báo cáo 8 giờ: BLOCKED** (không có thiết bị). Không tạo video giả.
