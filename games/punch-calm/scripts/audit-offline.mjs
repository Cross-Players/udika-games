// KIỂM TRA BẢN SỰ KIỆN OFFLINE: quét toàn bộ dist/ — mọi tài nguyên trình duyệt sẽ TỰ TẢI (script, style, phông,
// ảnh, wasm, mô hình, fetch, import, WebSocket) phải nằm trên máy chủ cục bộ. Còn tham chiếu ra Internet → exit 1.
// Liên kết người dùng bấm (thẻ <a>) và chuỗi định danh (xmlns, chuẩn) không phải "tự tải" nên không chặn,
// nhưng vẫn liệt kê để người kiểm thử biết.
//   node scripts/audit-offline.mjs dist
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, extname } from "node:path";

const dist = resolve(process.argv[2] || "dist");
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const TEXT = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".svg"]);

// tên miền / mẫu mà bản sự kiện TUYỆT ĐỐI không được gọi tới
const BANNED = [/cdn\.jsdelivr\.net/, /unpkg\.com/, /storage\.googleapis\.com/, /fonts\.googleapis\.com/, /fonts\.gstatic\.com/, /cloudflareinsights\.com/, /googletagmanager\.com/, /google-analytics\.com/, /script\.google\.com/, /cdnjs\.cloudflare\.com/];
// các cách trình duyệt tự tải một URL tuyệt đối
const AUTO_LOAD = [
  /<script[^>]+src=["']https?:\/\//gi,
  /<link[^>]+href=["']https?:\/\/[^"']+["'][^>]*rel=["']?(stylesheet|preload|modulepreload|icon|manifest)/gi,
  /<link[^>]+rel=["']?(stylesheet|preload|modulepreload|icon|manifest)["']?[^>]+href=["']https?:\/\//gi,
  /<(img|source|video|audio|iframe)[^>]+src=["']https?:\/\//gi,
  /url\(\s*["']?https?:\/\//gi,
  /@import\s+["']https?:\/\//gi,
  /\bimport\s*\(\s*["'`]https?:\/\//gi,
  /\bfrom\s*["']https?:\/\//gi,
  /\bfetch\s*\(\s*["'`]https?:\/\//gi,
  /new\s+WebSocket\s*\(\s*["'`]wss?:\/\/(?!localhost|127\.)/gi,
  /importScripts\s*\(\s*["'`]https?:\/\//gi,
];
const IGNORE_URL = /^https?:\/\/(www\.)?w3\.org\//;

// thư viện có tự gửi số liệu ra ngoài (không qua fetch("http…") nên mẫu trên không bắt được) → chỉ ĐẠT khi bản build có bộ chặn mạng
const TELEMETRY = [/odml\.pa\.googleapis\.com/];
const GUARD_MARK = "PUNCH CALM: chặn yêu cầu ra Internet";
let hasGuard = false;
const telemetryIn = [];
const fails = [];
const notes = new Map();
for (const f of walk(dist)) {
  if (!TEXT.has(extname(f).toLowerCase()) || statSync(f).size > 30_000_000) continue;
  const rel = relative(dist, f);
  const s = readFileSync(f, "utf8");
  if (s.includes(GUARD_MARK)) hasGuard = true;
  for (const re of TELEMETRY) if (re.test(s)) telemetryIn.push(`${rel} (${re.source.replace(/\\/g, "")})`);
  for (const re of BANNED) if (re.test(s)) fails.push(`${rel}: còn tham chiếu ${re.source.replace(/\\/g, "")}`);
  for (const re of AUTO_LOAD) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(s))) fails.push(`${rel}: tự tải tài nguyên ngoài mạng → ${s.slice(m.index, m.index + 110).replace(/\s+/g, " ")}`);
  }
  for (const m of s.matchAll(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/gi)) if (!IGNORE_URL.test(m[0])) notes.set(m[0], (notes.get(m[0]) ?? new Set()).add(rel));
}
console.log(`Kiểm tra offline: ${dist}`);
if (telemetryIn.length && !hasGuard) fails.push(`Thư viện tự gửi số liệu ra Internet mà bản build KHÔNG có bộ chặn mạng (src/net/netGuard.ts): ${telemetryIn.join(", ")}`);
else if (telemetryIn.length) console.log(`  Telemetry thư viện (${telemetryIn.length} tệp) — đã bị bộ chặn mạng chặn khi chạy.`);
if (notes.size) {
  console.log("  Tên miền ngoài còn xuất hiện dạng chuỗi/liên kết (không tự tải — kiểm tra bằng mắt):");
  for (const [u, fs] of notes) console.log(`   · ${u}  (${[...fs].slice(0, 3).join(", ")}${fs.size > 3 ? "…" : ""})`);
}
if (fails.length) {
  console.error(`✗ KHÔNG ĐẠT — ${fails.length} chỗ phụ thuộc Internet:\n  - ` + [...new Set(fails)].join("\n  - "));
  process.exit(1);
}
console.log("✓ ĐẠT — không có tài nguyên nào tự tải từ Internet.");
