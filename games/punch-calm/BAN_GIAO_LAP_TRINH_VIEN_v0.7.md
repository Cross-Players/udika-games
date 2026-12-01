# PUNCH CALM v0.7.0 — Gói bàn giao cho lập trình viên

Ngày: 28/11/2026 · Bản chơi thử: https://claude.ai/artifact/AcAQBTmps87Lcnh5v1UKa7 (trang quản trị: thêm `admin.html` vào cùng địa chỉ gốc khi tự triển khai)

## 1. Trong gói có gì
- Toàn bộ mã nguồn (Vite + TypeScript, Canvas 2D, MediaPipe), lịch sử git đầy đủ (`git log`).
- `functions/` + `src/server/` + `migrations/`: API đa khách hàng (RBAC) chạy trên Cloudflare Pages Functions + D1.
- `admin.html` + `src/admin/`: giao diện quản trị tách riêng (Game Library, Custom Challenge Builder, phân quyền, nhật ký).
- `docs/audit/`: rà soát tổng thể, đặc tả chủ (MASTER_SPEC), mâu thuẫn yêu cầu C1–C15.
- `docs/ui/`: bước 2 nâng cấp giao diện game-show (Boss mẫu 3D) + ảnh trước/sau ở 3 kích thước.
- `docs/HUONG_DAN_LAP_TRINH_VIEN.md`, `docs/ARCHITECTURE.md`, `docs/BUG_REGISTER.md`, `docs/TEST_RESULTS.md`, `CHANGELOG.md`.

## 2. Chạy và kiểm thử
```
npm install
npm run dev          # tự tải phông Be Vietnam Pro + model MediaPipe (scripts/prepare-assets.mjs) — cần mạng lần đầu
npm test             # 162 bài kiểm thử (chế độ chơi, i18n, máy chủ RBAC trên SQLite, Motion Engine, điểm, combo…)
npm run build        # dist/ + service worker offline
npm run build:event  # bản sự kiện: bắt buộc có phông tự lưu trữ, thiếu thì build lỗi
```
Cờ build: `VITE_ALLOW_REAL_FACES=1` mới bật lại "ghép mặt người thật" trong Character Studio (mặc định TẮT ở bản thương mại — quyết định C9).

## 3. Triển khai máy chủ (chưa làm — việc của lập trình viên)
1. `npx wrangler d1 create punch-calm` → dán `database_id` vào `wrangler.jsonc` (đang là `THAY_BANG_ID_THAT`).
2. `npx wrangler d1 migrations apply punch-calm --remote`
3. `npx wrangler pages secret put BOOTSTRAP_TOKEN` (chuỗi ngẫu nhiên ≥ 24 ký tự, chỉ dùng một lần).
4. Gọi `POST /api/setup {token, email, name, password}` để tạo Super Admin đầu tiên, rồi xoá/đổi BOOTSTRAP_TOKEN.
5. Kiểm tra KV `QUOTA` id trong wrangler.jsonc có đúng tài khoản Cloudflare của UDIKA.
Không lưu mật khẩu/khóa bí mật ở frontend. Quyền được kiểm tra ở API mỗi request (thu hồi có hiệu lực ngay).

## 4. Trạng thái (trung thực)
| Hạng mục | Trạng thái |
|---|---|
| 6 trò độc lập (Punch Clown, Boxing Bag, Target Rush, Smash Breaker, Boss Fight, Salary Hunter) | Chạy được, kiểm tự động headless (chuột giả lập), **chưa kiểm thử camera thật** |
| Builder không cần code, nháp/xem trước/xuất bản/nhân bản/gán sự kiện | Kiểm tự động headless |
| RBAC 5 vai trò, cô lập khách hàng, nhật ký | 7 bài test trên SQLite; **chưa triển khai, chưa kiểm thử tải/bảo mật** |
| Phần thưởng & Power-up, 3 hệ số tách riêng, 2 giải thưởng | Kiểm tự động |
| Song ngữ VI/EN | Màn chơi đầy đủ; **Admin/Studio/Chẩn đoán còn chuỗi tiếng Việt cứng** |
| Phông Be Vietnam Pro tự lưu trữ | Có script; bản chơi thử dùng Arial dự phòng (môi trường dựng không có mạng) |
| Giao diện game-show 3D | **Chỉ màn Boss (mẫu, chờ duyệt)**; 5 màn còn lại chưa áp |
| Motion Engine (13 động tác, FSM) | Nền móng + test tổng hợp; **ngưỡng chưa hiệu chỉnh bằng video có nhãn**; chế độ 07–11 chưa làm |
| Camera kém sáng / nhiều người | Có cổng chất lượng + khóa người chơi; **chưa có ma trận đo trên thiết bị thật** |

**Không được ghi "READY FOR COMMERCIAL RELEASE"** cho tới khi xong mục 5.

## 5. Việc còn lại để thành bản thương mại (theo thứ tự)
P0
1. Triển khai D1 + API (mục 3), kiểm thử tải (≥ 50 trạm đồng bộ), rà bảo mật (cô lập tenant, tự nâng quyền, rate limit).
2. Kiểm thử trên thiết bị thật: iPhone/Android dọc, iPad, laptop + webcam, TV/LED 1080p/4K; đo FPS, độ trễ, tỷ lệ nhận cú đấm.
3. Áp phong cách 3D của màn Boss cho 5 màn còn lại + menu điện thoại (nút ⋯, minh họa SVG) — **sau khi chủ dự án duyệt mẫu**.
4. Tải ảnh lên từ Admin từ xa (cần R2) — hiện chỉ có ở Admin cục bộ.
5. Giấy phép: file model MediaPipe `.task`, ảnh chú hề, âm thanh grunt — xác nhận nguồn/quyền sử dụng.
P1
6. Dịch hết Admin/Studio/Chẩn đoán sang EN. 7. Công cụ đo độ chính xác bằng video có nhãn; hiệu chỉnh ngưỡng Motion.
8. Chế độ 07–11 theo thứ tự đã chốt: đấm + vung tay → nghiêng/né → nhảy/nhún gối → Dance Master → toàn thân.
P2
9. Offline Arena / Online Arena (Phần 57–61). 10. Câu hỏi mở: C6 (RBAC khi offline), toàn văn Phần 54, Phần 60, quyền ảnh Boss tham chiếu.

## 6. Về "3D"
Bản này dùng 3D giả lập bằng chiếu sáng trên Canvas 2D (nhẹ, chạy offline, 60 FPS đo được). Nếu muốn mô hình 3D thật xoay được:
three.js (~600 KB) + file `.glb` do họa sĩ 3D dựng (cần bản quyền), render vào cùng canvas qua `ModeEngine.draw`. Kiến trúc chế độ chơi đã cho phép thay lớp vẽ mà không đổi luật chơi.
