// Sau khi biên dịch logic game để kiểm thử (tsconfig.test.json → .test-build), thêm đuôi .js
// vào import tương đối để Node chạy được trực tiếp dạng ES module.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../.test-build");
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : [];
  });
for (const file of walk(root)) {
  const src = readFileSync(file, "utf8");
  const out = src.replace(/(from\s+["'])(\.{1,2}\/[^"']+?)(["'])/g, (m, a, path, b) => {
    if (path.endsWith(".js")) return m;
    // "../i18n" là thư mục → "../i18n/index.js"
    const asDir = join(file, "..", path);
    const isDir = (() => { try { return statSync(asDir).isDirectory(); } catch { return false; } })();
    return isDir ? `${a}${path}/index.js${b}` : `${a}${path}.js${b}`;
  });
  if (out !== src) writeFileSync(file, out);
}
