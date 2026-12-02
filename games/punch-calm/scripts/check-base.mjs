// rc.8 — Kiểm bản build cho thư mục con (VD /punch-calm/): mọi tài nguyên trình duyệt tự tải phải nằm DƯỚI thư mục đó.
// Còn đường dẫn tuyệt đối trỏ về gốc tên miền (/assets/, /fonts/, /icons/, /img/, /audio/, /mediapipe/, /sw.js, /manifest)
// → trên production sẽ 404 (WASM / mô hình AI không tải được) → exit 1.
//   node scripts/check-base.mjs dist /punch-calm/
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";
const dir = process.argv[2] || "dist";
const base = (process.argv[3] || "/").replace(/\/?$/, "/");
if (base === "/") {
  console.log("✓ base = / — không cần kiểm thư mục con");
  process.exit(0);
}
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const ROOTS = ["assets", "fonts", "icons", "img", "audio", "mediapipe"];
const bad = [];
for (const f of walk(dir)) {
  const ext = extname(f);
  if (![".html", ".css", ".js", ".webmanifest"].includes(ext) || statSync(f).size > 5_000_000) continue;
  const s = readFileSync(f, "utf8");
  for (const r of ROOTS) {
    // tham chiếu bắt đầu bằng "/<thư mục>/" ngay sau dấu nháy / url( / = (không phải base + thư mục)
    const re = new RegExp(`(["'\`(=]\\s*)/${r}/`, "g");
    let m;
    while ((m = re.exec(s))) bad.push(`${relative(dir, f)}: …${s.slice(Math.max(0, m.index - 20), m.index + 40).replace(/\s+/g, " ")}…`);
  }
  for (const p of ['"/sw.js"', '"/manifest.webmanifest"']) if (s.includes(p)) bad.push(`${relative(dir, f)}: ${p}`);
}
if (bad.length) {
  console.error(`✗ Bản build cho ${base} còn ${bad.length} đường dẫn về gốc tên miền:\n  - ` + [...new Set(bad)].slice(0, 40).join("\n  - "));
  process.exit(1);
}
console.log(`✓ Mọi tài nguyên tự tải nằm dưới ${base}`);
