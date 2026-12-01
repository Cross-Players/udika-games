/**
 * Dán URL Web App của Google Apps Script vào đây (kết thúc bằng /exec).
 * Hướng dẫn tạo: xem apps-script/README.md
 * Có thể đặt qua biến môi trường VITE_FEEDBACK_URL khi build thay vì sửa file.
 */
// Bản sự kiện offline: LUÔN tắt (không gửi gì ra Internet, kể cả khi máy build có đặt biến môi trường)
export const FEEDBACK_URL: string = import.meta.env.VITE_EVENT_BUILD === "1" ? "" : (import.meta.env.VITE_FEEDBACK_URL ?? "");

/** Khoảng cách tối thiểu giữa hai lần gửi từ cùng một trình duyệt (ms) */
export const COOLDOWN_MS = 30_000;
