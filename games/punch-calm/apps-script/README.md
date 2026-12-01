# Apps Script dùng chung cho Punch Calm và "Hôm nay ăn gì?"

File này giống hệt nhau ở 2 repo: `punch-calm/apps-script` và `an-gi-wheel/apps-script`.

Sheet: **Punch Calm – Dữ liệu (Quotes & Feedback)**
https://docs.google.com/spreadsheets/d/1qBQcF26tWR6gmva2ub9dDsQL6pZleyTnJLJRdem2270/edit

- Tab **Quotes**: câu nhắc "keep calm" cho Punch Calm, mỗi dòng một câu (cột A, từ dòng 2). Game tự lấy bản mới mỗi lần mở trang.
- Tab **Feedback**: góp ý Punch Calm (không gửi field `app`).
- Tab **Ăn gì**: góp ý của app vòng quay (gửi `app: "Ăn gì?"`). Thêm app khác: bổ sung vào `APP_SHEETS`.

- Tab **Punch calm errors**: lỗi / crash tự động từ Punch Calm (`src/telemetry/errorLog.ts`, gửi `kind: "error"`).
  Không gửi email, tối đa 300 dòng / 10 phút, mỗi máy tối đa 10 lỗi khác nhau / phiên.
  Cột quan trọng: **Trong app** (Messenger, Facebook, Zalo... — trống là trình duyệt thường),
  **Các bước trước lỗi** (thao tác của người chơi trước khi lỗi), **Trạng thái game**.
  Loại lỗi `BootFailed` = trang không khởi động được (thường do trình duyệt quá cũ / webview chặn).
  `CameraStall` = camera đứng hình khi đang chơi (game đã tự khởi động lại camera).

## Cài đặt

1. Mở Sheet → **Tiện ích mở rộng → Apps Script**.
2. Dán toàn bộ nội dung `Code.gs`, bấm **Lưu**.
3. Chọn hàm `setup` → **Chạy** → cấp quyền khi Google hỏi
   (chọn tài khoản → Nâng cao → Đi tới dự án → Cho phép). Các tab góp ý sẽ được tạo nếu chưa có.
4. **Triển khai → Triển khai mới** → loại **Ứng dụng web**:
   - Thực thi dưới dạng: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   → **Triển khai**, sao chép **URL ứng dụng web** (kết thúc bằng `/exec`).
5. Đưa cùng một URL vào cả 2 app:
   - **Punch Calm**: `.env.local` → `VITE_FEEDBACK_URL=https://script.google.com/macros/s/.../exec`
     (Cloudflare Pages: Settings → Environment variables → `VITE_FEEDBACK_URL`, rồi deploy lại).
   - **Ăn gì?**: `public/config.js` → `window.FEEDBACK_URL = "https://script.google.com/macros/s/.../exec";` rồi `npx wrangler deploy`.
6. Kiểm tra: mở `URL/exec?action=quotes` trên trình duyệt → thấy danh sách câu là đúng.

Sheet **không cần chia sẻ công khai**: người dùng chỉ đọc được danh sách câu qua script, không thấy góp ý.

Email báo góp ý mới gửi tới tài khoản Google sở hữu script, tiêu đề có tên app. Muốn tắt: đặt `SEND_EMAIL = false`.

**Lưu ý:** mỗi lần sửa `Code.gs`, vào **Triển khai → Quản lý triển khai → Sửa → Phiên bản mới**
thì code mới có hiệu lực (URL giữ nguyên). Sửa nội dung Sheet thì **không** cần triển khai lại.

Thứ tự Punch Calm chọn câu nhắc: câu người chơi tự nhập trong ⚙️ → câu từ Sheet → câu mặc định trong `src/data/quotes.ts`.
