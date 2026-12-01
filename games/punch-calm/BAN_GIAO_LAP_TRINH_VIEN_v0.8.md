# PUNCH CALM v0.8.0 — Bàn giao (2 phong cách: NGƯỜI LỚN & TRẺ EM)

Đọc kèm `BAN_GIAO_LAP_TRINH_VIEN_v0.7.md` (triển khai máy chủ, RBAC, kiểm thử) — mọi nội dung đó vẫn đúng.

## 1. Hai phong cách — MỘT mã nguồn
| | Người lớn (`adult`) | Trẻ em (`kids`) |
|---|---|---|
| Nền | Sân khấu game-show tối, spotlight quét, sàn neon | Không gian Party 3D tươi sáng, mỗi trò một chủ đề (trời xanh, nắng cam, kho báu hồng…) |
| Mục tiêu | Bia 3D, bao cát bóng không mặt, khối kẹo, Boss robot | Nhân vật mũm mĩm có biểu cảm (cười / hét / choáng), bao cát có mặt |
| HUD | Viên thuốc kính tối, viền neon | Viên thuốc trắng sáng, viền màu, bóng khối |

Luật chơi, điểm, dữ liệu, Builder, RBAC: GIỐNG HỆT nhau.

Chọn phong cách:
- Khi build: `VITE_UI_STYLE=adult npm run build` hoặc `VITE_UI_STYLE=kids npm run build` (mặc định `adult`).
- Không build lại: sửa `index.html` → `<html lang="vi" data-ui-style="kids">`.
- Thử nhanh: thêm `?style=kids` hoặc `?style=adult` vào địa chỉ.
Mã: `src/ui/style.ts` (`UI_STYLE`, `KIDS`), CSS theo `html[data-ui-style="…"]`, bộ vẽ 3D chung `src/art/party.ts`,
nền tối `src/modes/stageDark.ts`, nền Party `src/modes/stage.ts`.

## 2. Trò thứ 7 — NÉ ĐÒN (Dodge Master)
- `src/modes/dodge.ts` (luật) + `src/modes/glovesFx.ts` (hộp quà, lò xo xoắn 3D, găng). Đăng ký ở `src/modes/registry.ts`.
- Vị trí đầu người chơi: `CameraInput.head` (mũi + 2 tai của người đã khoá, chỉ toạ độ điểm mốc, không nhận diện, xoá khi hết lượt).
  Chơi bằng chuột / cảm ứng: "đầu" = con trỏ (để thử trên máy không có camera).
- Nhịp: báo trước 400 ms (hộp rung, dấu "!", găng lùi lấy đà; điểm nhắm CHỐT ngay lúc này) → lao 110 ms → chạm → thu về nảy lò xo 350 ms.
  Né = +điểm, +combo. Trúng = mất combo + rung ≤10 px, loé mép, vệt nhoè hướng tâm, vết đỏ trên má (3 mức, nhạt sau 2 s), "BỐP!",
  5 cú trúng liền → sao choáng 2 s. Không thấy rõ mặt → găng nằm chờ, KHÔNG chấm điểm.
- Méo mặt: mặc định TẮT. Chỉ hoạt động khi (1) quản trị bật "Cho phép người chơi bật hiệu ứng méo mặt" trong Builder
  VÀ (2) người chơi tự tick ô ở hộp thoại tên võ sĩ. Cách làm: vẽ lại vùng má từ khung camera, nén 150 ms rồi đàn hồi 300 ms.
- Builder: khoảng cách giữa hai cú, tỉ lệ combo 2–3 cú, tốc độ tăng độ khó, nhãn + màu 2 hộp quà, bật/tắt méo mặt.
- Bảng thử hiệu ứng: thêm `?fxtest` vào địa chỉ → 4 nút (đấm trái, đấm phải, combo 3 cú, sao choáng).
- Kiểm thử: `tests/modes.test.cjs` DODGE-01 (đứng yên → trúng, rời đi khi báo trước → né, không thấy mặt → không chấm).

## 3. Thay đổi khác
- Smash Breaker: khối ĐÁ (×2,5 HP) và THÉP (×5 HP) có huy hiệu "còn N cú", lớp sau nhiều khối cứng hơn (SMASH-04).
- Sửa lỗi globalAlpha rò rỉ (bản 0.7.1) làm khung hình mờ / bóng ma.

## 4. CHƯA KIỂM THỬ (bắt buộc làm trước khi bán)
- Né đòn với CAMERA THẬT: độ chính xác vị trí đầu, ngưỡng né (bán kính 1,05 × đầu), độ trễ, nhiều người trong khung, ánh sáng yếu.
- Méo mặt trên máy thật (hiệu năng, cảm nhận người chơi). Phông Be Vietnam Pro (môi trường dựng không có mạng → đang dùng phông dự phòng).
- Mọi điểm "chưa kiểm thử" ở bản 0.7 (máy chủ, tải, bảo mật, thiết bị thật, bản quyền MediaPipe / ảnh / âm thanh).
