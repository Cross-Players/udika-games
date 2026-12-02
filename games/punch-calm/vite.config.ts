import { defineConfig, loadEnv } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

// `npm run dev:https` bật HTTPS + mở ra mạng LAN để thử camera trên Safari iPhone.
/** mã nguồn giao dạng ZIP (không có .git): commit ghi trong BUILD_COMMIT.txt lúc đóng gói */
function readCommitFile(): string {
  try {
    return readFileSync(resolve(__dirname, "BUILD_COMMIT.txt"), "utf8").trim();
  } catch {
    return "";
  }
}

export default defineConfig(({ mode }) => {
  // Địa chỉ trang dùng cho link chia sẻ / ảnh xem trước; mặc định là subdomain dự kiến.
  const env = loadEnv(mode, process.cwd(), "");
  // Bản sự kiện offline: link chia sẻ trỏ về chính máy chủ cục bộ (để trống → location.origin), không trỏ ra Internet
  if (mode.startsWith("event")) process.env.VITE_SITE_URL = "";
  else process.env.VITE_SITE_URL ||= env.VITE_SITE_URL || "https://punch-calm.crosstechedu.com";
  // Mã bản build gửi kèm báo cáo lỗi, để biết lỗi thuộc bản deploy nào.
  const sha = (process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || process.env.PC_COMMIT || readCommitFile()).slice(0, 7);
  process.env.VITE_BUILD_ID ||= `${new Date().toISOString().slice(0, 16)}${sha ? ` ${sha}` : ""}`;
  // rc.8: phiên bản hiện trong Build ID (chẩn đoán, nhật ký) — lấy từ package.json
  process.env.VITE_APP_VERSION ||= JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf8")).version;
  // BẢN SỰ KIỆN OFFLINE (`vite build --mode event`, biến trong .env.event): bỏ mọi tài nguyên/tracking ngoài mạng
  const event = mode.startsWith("event") || process.env.VITE_EVENT_BUILD === "1";
  const offlineHtml = {
    name: "punchcalm-offline-html",
    transformIndexHtml(html: string) {
      // ghi phong cách build vào HTML (để công cụ đóng gói phát hiện đóng gói nhầm bản Người lớn/Trẻ em)
      const style = env.VITE_UI_STYLE === "kids" ? "kids" : "adult";
      html = html.replace(/data-ui-style="[a-z]+"/, `data-ui-style="${style}"`);
      // rc.8: Build ID đọc được ngay trong HTML (lập trình viên / hỗ trợ kỹ thuật xác minh bản đang chạy trên production)
      const bid = `${process.env.VITE_APP_VERSION} · ${process.env.VITE_BUILD_ID}`.replace(/"/g, "");
      html = html.replace("</head>", `  <meta name="pc-build" content="${bid}" />\n  </head>`);
      if (!event) return html;
      return html.replace(/<!-- Cloudflare Web Analytics -->[\s\S]*?<!-- End Cloudflare Web Analytics -->/g, "");
    },
  };
  return {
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
        diag: resolve(__dirname, "diag.html"),
      },
    },
  },
  };
});
