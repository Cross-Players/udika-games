import { defineConfig, loadEnv } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { resolve } from "node:path";

// `npm run dev:https` bật HTTPS + mở ra mạng LAN để thử camera trên Safari iPhone.
export default defineConfig(({ mode }) => {
  // Địa chỉ trang dùng cho link chia sẻ / ảnh xem trước; mặc định là subdomain dự kiến.
  const env = loadEnv(mode, process.cwd(), "");
  // Đường dẫn gốc khi nhúng dưới subpath (VD: /punch-calm/); mặc định "/"
  const rawBase = process.env.VITE_BASE || env.VITE_BASE || "/";
  const base = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  // Bản sự kiện offline: link chia sẻ trỏ về chính máy chủ cục bộ (để trống → location.origin), không trỏ ra Internet
  if (mode.startsWith("event")) process.env.VITE_SITE_URL = "";
  else process.env.VITE_SITE_URL ||= env.VITE_SITE_URL || "https://punch-calm.crosstechedu.com";
  // Mã bản build gửi kèm báo cáo lỗi, để biết lỗi thuộc bản deploy nào.
  const sha = (process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || "").slice(0, 7);
  process.env.VITE_BUILD_ID ||= `${new Date().toISOString().slice(0, 16)}${sha ? ` ${sha}` : ""}`;
  // BẢN SỰ KIỆN OFFLINE (`vite build --mode event`, biến trong .env.event): bỏ mọi tài nguyên/tracking ngoài mạng
  const event = mode.startsWith("event") || process.env.VITE_EVENT_BUILD === "1";
  const stripCfAnalytics = event || !String(process.env.VITE_SITE_URL || "").includes("crosstechedu.com");
  const offlineHtml = {
    name: "punchcalm-offline-html",
    transform(code: string, id: string) {
      if (base === "/" || !id.endsWith(".css") || !code.includes('url("/fonts/')) return null;
      return code.replaceAll('url("/fonts/', `url("${base}fonts/`);
    },
    transformIndexHtml(html: string) {
      let out = html;
      if (stripCfAnalytics) {
        out = out.replace(/<!-- Cloudflare Web Analytics -->[\s\S]*?<!-- End Cloudflare Web Analytics -->/g, "");
      }
      if (base !== "/") {
        out = out
          .replaceAll('href="/manifest.webmanifest"', `href="${base}manifest.webmanifest"`)
          .replaceAll('href="/icons/', `href="${base}icons/`)
          .replaceAll('href="/feedback.html"', `href="${base}feedback.html"`)
          .replaceAll('src="/img/', `src="${base}img/`)
          .replaceAll('href="/"', `href="${base}"`);
      }
      return out;
    },
  };
  return {
  base,
  plugins: [offlineHtml, ...(mode === "https" ? [basicSsl()] : [])],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        feedback: resolve(__dirname, "feedback.html"),
        admin: resolve(__dirname, "admin.html"),
        led: resolve(__dirname, "led.html"),
        control: resolve(__dirname, "control.html"),
        display: resolve(__dirname, "display.html"),
        referee: resolve(__dirname, "referee.html"),
      },
    },
  },
  };
});
