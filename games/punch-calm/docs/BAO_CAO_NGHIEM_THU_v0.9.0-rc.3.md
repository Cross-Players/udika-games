# PUNCH CALM 0.9.0-rc.3 — Báo cáo: Premium Graphics & Final Game Feel

Nhánh `master` · tag `v0.9.0-rc.3` · rollback `v0.9.0-rc.2`. Môi trường kiểm thử: Chromium headless (không GPU, không camera).

## 1. Đối chiếu yêu cầu (PREMIUM GRAPHICS + FINAL GAME FEEL)

| Yêu cầu | Trạng thái | Ghi chú / bằng chứng |
|---|---|---|
| Không gian riêng từng trò | **Đã làm** | `src/modes/scenes.ts`; ảnh `evidence/after_*` so với `before_*` |
| Va chạm theo chất liệu (da, pha lê, kim loại, vật phẩm, hoạt hình, năng lượng) | **Đã làm** | `Fx.impact()`; âm thanh `sfx.leather/metal/energy/coin` |
| Bao cát da, đường may, dây treo, bóng đổ | **Đã làm** | Chữ in trên bao không bị đường may đè (đường may sát mép) |
| Chinh phục giá trị: kích hoạt, không phá huỷ | **Đã làm** | Va chạm "năng lượng" (hạt bay lên, hợp âm đi lên) |
| Tường pha lê | **Đã làm (rc.2)** | — |
| Boss: giáp hư hại, tia điện, thất bại | **Đã làm** | Khói / tia điện theo HP, giáp sụp đổ |
| Săn lương: chuyển thưởng về bộ đếm | **Đã làm** | Xu bay về ô 💰 |
| Né găng: cảnh báo, né thành công | **Đã làm** | Tâm ngắm + vòng năng lượng |
| Punch Clown: bật lên, lò xo, biểu cảm, hướng đấm, choáng | **Đã có từ trước** | Không viết lại (yêu cầu F: không làm lại chức năng đang tốt) |
| Cao trào 10 giây cuối | **Đã làm** | `climax_attract.json`: lớp final10 bật trong 10 s cuối, tắt khi kết thúc — 4/4 PASS |
| Chế độ chờ sự kiện (tuỳ chọn) | **Đã làm** | mặc định tắt, hiện sau thời gian chờ, không bật camera, chạm thoát & không bấm nhầm — 2/2 PASS |
| Màn kết quả | **Giữ bố cục hiện có** | Đã hiển thị điểm, kỷ lục, combo, mục tiêu, lớp phá, phần thưởng; không có số liệu lực đấm/calorie |
| Auto/Low/Medium/High | **Đã có (rc.2)** + decor động tắt ở Thấp | — |
| Không đổi luật / điểm / camera | **PASS** | 174/174 unit test (gồm SMASH-01..04, combo, điểm) |
| Ảnh trước/sau 7 trò | **PASS** | `evidence/` |
| Video gameplay | **NOT TESTED** | Chỉ có ảnh chụp headless; cần quay trên thiết bị thật |
| Kiểm thử camera hai tay / găng / ánh sáng yếu sau nâng cấp | **BLOCKED** | Không có camera vật lý |
| FPS / độ trễ camera trên thiết bị thật | **BLOCKED** | Chỉ có số đo headless (bảng 3) |
| 8 giờ liên tục | **NOT TESTED** | — |

## 2. Hồi quy (bản rc.3)

- e2e 7 trò × 2 phong cách × 2 ngôn ngữ: **28/28, 0 lỗi JS**.
- Edge case Người lớn: E01, E02, E03, E04, E09, E10 (100 lượt liên tiếp, 0 lỗi), E11 → PASS.
- Edge case Trẻ em: E02, E03, E04, E09, E11 → PASS.
- HUD/topbar: 0 chồng lấn ở 10 tổ hợp kích thước.

## 3. Hiệu năng (headless, phần mềm, 1920×1080 — chỉ so sánh trước/sau trên cùng máy, sai số ±2 FPS)

| Trò (Người lớn) | rc.2 FPS | rc.3 FPS |
|---|---|---|
| Bao cát | 39,9 · 38,5 | 40,2 · 37,3 (sau tối ưu) |
| Boss | 48,0 | 47,5 |
| Phá vỡ rào cản | 49,4 | 50,1 |
| Săn lương | 59,8 | 60,0 |

Bản Trẻ em: không đổi đáng kể (bao cát 43,9 → 42,2; Boss 59,7 → 59,4).
Bộ nhớ: E10 100 lượt, heap 5,4 → 6,8 MB; số bộ đếm giờ cố định 5 (thêm 1 của Chế độ chờ, kiểm tra mỗi 2 s).
Đồ hoạ không chạm vào luồng camera / AI.

## 4. Còn tồn tại

- Bản Trẻ em đã có không gian riêng từ trước (bao cát, giá trị, Boss, săn lương, né găng); rc.3 chỉ đổi Phá vỡ rào cản.
- Băng cấp "FINAL RUSH" và "10 GIÂY CUỐI!" có thể trùng thời điểm ở Punch Clown. Băng hiện sau thay băng trước, không chồng chữ.
- Các mục BLOCKED / NOT TESTED như trên — **chưa đủ điều kiện công bố thương mại**.
