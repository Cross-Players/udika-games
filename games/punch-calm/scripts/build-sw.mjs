// Sau `vite build`: liệt kê MỌI file game cần để chơi offline và chèn vào dist/sw.js (Phần 55).
// Mã phiên bản = băm nội dung các file → đổi bất kỳ file nào cũng ra phiên bản mới, không đổi thì giữ nguyên.
// Dùng: node scripts/build-sw.mjs [thư-mục-build]   (mặc định dist)
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const dir = resolve(process.argv[2] ?? "dist");
const SKIP = [/^sw\.js$/, /^_headers$/, /^_redirects$/, /\.map$/, /^og\.png$/, /(^|\/)\./];
const files = [];
(function walk(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const rel = relative(dir, p).split(sep).join("/");
      if (!SKIP.some((r) => r.test(rel))) files.push(rel);
    }
  }
})(dir);
files.sort();

const required = ["index.html", "manifest.webmanifest", "icons/icon-192.png"];
const missing = required.filter((f) => !files.includes(f));
if (missing.length) {
  console.error(`✗ Thiếu file bắt buộc cho PWA: ${missing.join(", ")}`);
  process.exit(1);
}
const models = files.filter((f) => f.endsWith(".task"));
if (process.env.VITE_EVENT_BUILD === "1" && models.length < 2) {
  console.error("✗ Bản sự kiện cần đủ 2 mô hình AI trong public/mediapipe để chơi offline (PWA-10).");
  process.exit(1);
}

const h = createHash("sha256");
let bytes = 0;
for (const f of files) {
  const buf = readFileSync(join(dir, f));
  bytes += buf.length;
  h.update(f).update(buf);
}
const version = h.digest("hex").slice(0, 12);
const swPath = join(dir, "sw.js");
if (!existsSync(swPath)) {
  console.error("✗ Không thấy sw.js trong thư mục build");
  process.exit(1);
}
const body = readFileSync(swPath, "utf8").replace(/^self\.__VERSION=.*\n/m, "").replace(/^self\.__PRECACHE=.*\n/m, "");
// rc.8: đường dẫn TƯƠNG ĐỐI (SW tự ghép với phạm vi) → bản build chạy được ở "/" và ở thư mục con "/punch-calm/"
const urls = files.map((f) => f);
writeFileSync(swPath, `self.__VERSION=${JSON.stringify(version)};\nself.__PRECACHE=${JSON.stringify(urls)};\n` + body);
writeFileSync(join(dir, "offline-manifest.json"), JSON.stringify({ version, files: urls, bytes }, null, 1));
console.log(`✓ Service worker ${version}: ${urls.length} file, ${(bytes / 1048576).toFixed(1)} MB (${models.length} mô hình AI)`);
