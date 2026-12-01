/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FEEDBACK_URL?: string;
  /** Địa chỉ trang khi deploy, dùng cho link chia sẻ và ảnh xem trước (og:image) */
  readonly VITE_SITE_URL?: string;
  /** Mã bản build (thời điểm build + commit), gửi kèm báo cáo lỗi — đặt tự động trong vite.config.ts */
  readonly VITE_BUILD_ID?: string;
  /** "1" = bản dành cho sự kiện: chỉ dùng tài nguyên tự host, thiếu là báo lỗi, không dùng CDN */
  readonly VITE_EVENT_BUILD?: string;
}

interface Window {
  /** Script bắt lỗi sớm trong <head> index.html */
  __pcEarly?: { sid: string };
  /** src/telemetry/errorLog.ts đã chạy — script trong <head> ngừng tự gửi */
  __pcLogger?: boolean;
  /** main.ts đã khởi động xong */
  __pcBooted?: boolean;
}
