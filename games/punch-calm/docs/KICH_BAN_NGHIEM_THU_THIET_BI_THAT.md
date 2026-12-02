# PUNCH CALM 0.9.0-rc.7 – KỊCH BẢN NGHIỆM THU THIẾT BỊ THẬT

> Những mục dưới đây **không thể kiểm thử trong môi trường phát triển**: không có camera, HDMI, router, điện thoại, Internet để tải runtime/mô hình, và không thể chạy 8 giờ.
> Trong báo cáo rc.6 chúng được ghi **BLOCKED** hoặc **NOT TESTED**. Bản thương mại chỉ được phát hành khi mọi mục **P0** dưới đây đạt **PASS** với bằng chứng thật (video quay bằng điện thoại, ghi số đo).
> Ghi kết quả vào cột cuối: PASS / FAIL / PARTIAL, kèm tên tệp video hoặc ảnh. **FAIL thì ghi rõ hiện tượng, thời điểm, trò, máy.**

## 0. Chuẩn bị
- Máy Windows **sạch** (chưa từng chạy PUNCH CALM, hoặc đã xoá dữ liệu trang `localhost`), Chrome hoặc Edge mới.
- Webcam USB 1080p. Màn LED hoặc màn hình thứ hai qua HDMI. Router riêng **không có đường Internet**. 4 thiết bị người chơi (laptop/Android/iPhone/iPad).
- Đôi găng boxing. Đèn có thể giảm sáng.
- Quay video **màn hình điều khiển + màn LED + người chơi** trong cùng khung (điện thoại đặt chân máy).

## 1. P0 OFFLINE
| # | Bước | Kỳ vọng | Kết quả / bằng chứng |
|---|---|---|---|
| O1 | Máy có Internet: bấm `TAO_BO_CHAY_OFFLINE.bat` | Chạy hết 6 bước, ra 2 ZIP + `SHA256SUMS.txt`, "XONG" | |
| O2 | Chép ZIP sang máy sạch, **rút mạng**, giải nén, `KIEM TRA HE THONG.bat` | Checksum toàn bộ tệp đạt, cổng trống | |
| O3 | `START PUNCH CALM.bat` (vẫn không mạng) | Máy chủ chạy, Bàn điều khiển mở, không lỗi | |
| O4 | Mở game → Shift+C → Chẩn đoán | "Model AI … · **offline**", camera chạy | |
| O5 | Chơi đủ **7 trò bằng camera thật** (không chạm, không chuột), mỗi trò 1 lượt đủ giờ | Nhận đòn, ra điểm, kết thúc bình thường. Ghi điểm từng trò | clown · bag · rush · smash · boss · hunt · dodge |
| O6 | Lặp O3–O5 với bản **Trẻ em** | Như trên | |

## 2. P0 CAMERA và hiệu năng (số đo lấy ở Shift+C, đọc sau ≥ 30 giây chơi)
| # | Điều kiện | Ghi: FPS camera / FPS AI / "Khung → cộng điểm" avg & p95 / cú nhận được trên 20 cú | Kết quả |
|---|---|---|---|
| C1 | Windows, tay trần, chế độ Theo cổ tay, ánh sáng tốt | | |
| C2 | Windows, tay trần, chế độ Theo khớp ngón | | |
| C3 | Windows, **găng boxing**, Theo cổ tay | | |
| C4 | Ánh sáng yếu (tắt nửa đèn) | | |
| C5 | Đấm nhanh liên tục 10 giây | | |
| C6 | Che khuất (người khác đi ngang trước camera 2 giây) | Game tự tạm dừng an toàn hoặc giữ đúng người chơi; không tính điểm cho người đi ngang | |
| C7 | Người thứ hai đứng ngoài vùng chơi | Không bị nhận làm người chơi | |
| C8 | Đi hẳn ra khỏi khung | Tự tạm dừng. Bàn điều khiển (nếu SOLO trên LED) báo MẤT NHẬN DIỆN. Quay lại thì chơi tiếp | |
| C9 | Android / iPhone / iPad (qua LAN HTTPS, đã cài chứng chỉ) | Ghi như C1 trên từng máy | |
| C10 | **Độ trễ thật bằng video**: quay 240 fps cả tay và màn hình. Đếm số khung từ lúc tay chạm điểm xa nhất tới lúc mục tiêu phản hồi, chia cho 240 | Ghi ms (10 cú, lấy trung bình) | |
| C11 | FPS và độ trễ SOLO trên LED khi **mở** và **đóng** Bàn điều khiển | Chênh lệch không đáng kể (ghi cả hai) | |

### Tỉ lệ nhận diện (mục 26 RC7) — đếm tay từ video
Quay video người chơi và màn hình cùng khung, 60 fps trở lên. Mỗi điều kiện C1–C8: người chơi đấm **50 cú có chủ đích** vào mục tiêu, cộng thêm **20 động tác không phải cú đấm** (vẫy tay, gãi đầu, chỉnh găng). Xem lại video và đếm:
- **Đúng (TP):** cú đấm thật được game ghi nhận.
- **Bỏ sót (FN):** cú đấm thật không được ghi nhận.
- **Nhầm (FP):** game ghi nhận khi không có cú đấm, hoặc ghi nhận người khác trong khung.
- Tỉ lệ đúng = TP/50 · Tỉ lệ bỏ sót = FN/50 · Nhầm = FP/20.
- Ghi lại chế độ AI (Pose/Hand), tay trần hay găng, độ sáng (Shift+C).

## 3. P0 LED / HDMI
| # | Bước (đang giữa ván SOLO trên LED, camera thật) | Kỳ vọng | Kết quả |
|---|---|---|---|
| L1 | Hai màn hình chế độ **Extend**. Mở LED đúng màn hình (tự động hoặc thủ công) | Bàn điều khiển ở laptop, LED chỉ có nội dung trình chiếu | |
| L2 | **Rút HDMI** 10 giây, cắm lại | Ván không mất. Bàn điều khiển cảnh báo đổi màn hình. Mở lại LED đúng màn, điểm và đồng hồ đúng | |
| L3 | **Đóng cửa sổ LED** (Alt+F4) giữa ván | Bàn điều khiển báo "VÁN SOLO BỊ GIÁN ĐOẠN — đã giữ X điểm". Mở lại LED → RESUME → chơi tiếp từ điểm cũ | |
| L4 | F5 trên LED giữa ván | Như L3 | |
| L5 | Đổi độ phân giải màn LED giữa ván | Ván không dừng, cảnh báo trên bàn điều khiển | |
| L6 | GIỮ HÌNH / BLACKOUT giữa ván | LED đứng hoặc đen. Game, điểm, đồng hồ vẫn chạy. Bỏ thì đúng số liệu mới | |
| L7 | Màn 21:9 hoặc 32:9 (nếu có) | Chữ không cắt, logo không che mục tiêu | |
| L8 | Âm thanh: chỉ loa LED phát. Laptop điều khiển im lặng. Không nghe tiếng đôi | | |

## 4. P0 MẠNG (router thật, không Internet)
| # | Bước (trận ARENA 4 máy đang chạy) | Kỳ vọng | Kết quả |
|---|---|---|---|
| N1 | Tắt Wi-Fi 1 máy **5 s**, rồi **10 s**, **30 s**, **60 s** | Máy đó chơi tiếp, tự nối lại; điểm cuối khớp, không cộng trùng | |
| N2 | **Tắt router 30 s** (mọi máy mất cùng lúc) | Như N1 cho cả 4 máy | |
| N3 | Mất mạng đúng lúc hết giờ | Điểm cuối vẫn về máy chủ | |
| N4 | Rút mạng máy **kỹ thuật viên** đang giữ quyền | Sau ~30 giây máy khác Nhận quyền được. Máy cũ nối lại không giật quyền của người mới | |
| N5 | Tắt và chạy lại máy chủ giữa trận | Các máy tự nối lại. Kết quả đã chốt vẫn còn | |

## 5. P1 THI ĐẤU (camera thật trên từng máy)
1 vs 1 · 4 người tự do · 2 vs 2, mỗi trận đủ: tạo phòng → QR → READY → START → PAUSE → RESUME → KẾT THÚC → trọng tài xác nhận → Vinh danh. Ghi điểm từng người, điểm đội, ảnh màn Vinh danh.

## 6. P0 ĐỘ BỀN
| # | Bước | Ghi | Kết quả |
|---|---|---|---|
| D1 | 100 lượt SOLO liên tiếp bằng camera thật (xoay 7 trò, cả 2 phiên bản) | Task Manager: RAM Chrome + Node ở lượt 1, 50, 100; FPS ở Shift+C | |
| D2 | **8 giờ liên tục** (sự kiện thật hoặc chạy thử): LED bật, Attract Mode xen giữa các lượt | RAM, CPU mỗi giờ. Số lần treo / lỗi. Nhiệt độ máy | |
| D3 | Sau D2: tắt hẳn máy chủ, chạy lại | Bảng điểm SOLO, kết quả ARENA đã xác nhận còn đủ | |

## 7. Chế độ ENGINE RIÊNG (rc.7, tuỳ chọn)
| # | Bước | Kỳ vọng | Kết quả |
|---|---|---|---|
| G1 | `START PUNCH CALM - ENGINE RIENG (thu nghiem).bat`, cho phép camera trong cửa sổ ENGINE, mở LED từ Bàn điều khiển | LED tự hiện hình ENGINE, không hỏi chọn cửa sổ | |
| G2 | Giữa ván SOLO (camera thật): đóng LED 10 giây, mở lại | Ván KHÔNG dừng, camera không tắt, điểm vẫn chạy | |
| G3 | Rút HDMI giữa ván | Như G2 | |
| G4 | Đo độ trễ thật (video 240 fps): chế độ thường so với ENGINE RIÊNG | Ghi ms cả hai, chênh lệch chấp nhận được không | |

**Kết luận phát hành:** chỉ ký "0.9.0-rc.7 OFFLINE STABLE – đạt thương mại" khi O1–O6, C1–C11, L1–L8, N1–N5, D1–D3 đều PASS.
