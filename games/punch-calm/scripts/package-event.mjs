// ĐÓNG GÓI BẢN SỰ KIỆN OFFLINE (Windows trước) — người vận hành KHÔNG cần Node, npm, terminal hay Internet.
//   npm run package:event            (= build:event + fetch-runtime + đóng gói)
//   node scripts/package-event.mjs [dist] [thư mục ra] [--no-runtime] [--no-zip]
// Kết quả: release/PunchCalm-Offline-<phiên bản>/  +  release/PunchCalm-Offline-<phiên bản>.zip
//   app/        game đã build (7 trò, 2 phong cách, VI/EN, MediaPipe WASM + 2 mô hình AI, phông, âm thanh)
//   server/     máy chủ cục bộ (game + Arena LAN + HTTPS LAN + kiểm tra hệ thống) — không thư viện ngoài
//   runtime/    node.exe (Windows) [+ node macOS nếu đã tải]
//   data/       dữ liệu sự kiện (tạo khi chạy): kết quả, phòng, chứng chỉ LAN, nhật ký
//   START / STOP / KIEM TRA HE THONG / MO TUONG LUA (.bat), START (Mac).command, hướng dẫn tiếng Việt
// KIỂM TRA BẮT BUỘC: thiếu WASM / mô hình / phông / âm thanh / runtime, hoặc còn tài nguyên tải từ Internet → DỪNG (exit 1).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve, relative } from "node:path";
import { zipFiles } from "./archive.mjs";

const root = resolve(import.meta.dirname, "..");
const argv = process.argv.slice(2);
const si = argv.indexOf("--style");
const STYLE = si >= 0 ? argv.splice(si, 2)[1] : "adult";
const args = argv.filter((a) => !a.startsWith("--"));
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const VERSION = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const dist = resolve(args[0] || join(root, "dist"));
const out = resolve(args[1] || join(root, "release", `PunchCalm-Offline-${VERSION}-${STYLE === "kids" ? "TreEm" : "NguoiLon"}`));
const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);

const REQUIRED = [
  ["index.html", 1_000],
  ["admin.html", 500],
  ["led.html", 300],
  ["control.html", 300],
  ["display.html", 300],
  ["referee.html", 300],
  ["sw.js", 500],
  ["mediapipe/wasm/vision_wasm_internal.js", 50_000],
  ["mediapipe/wasm/vision_wasm_internal.wasm", 1_000_000],
  ["mediapipe/pose_landmarker_lite.task", 1_000_000],
  ["mediapipe/hand_landmarker.task", 1_000_000],
  ...[400, 600, 700, 800, 900].map((w) => [`fonts/montserrat-${w}.woff`, 20_000]),
];
const SERVER = ["arena-server.mjs", "arena.mjs", "ws.mjs", "results.mjs", "store.mjs", "certs.mjs", "qr-node.mjs", "syscheck.mjs", "show.mjs"];
const problems = [];
if (!existsSync(dist)) problems.push(`Không thấy thư mục build: ${dist} (chạy "npm run build:event" trước)`);
else {
  for (const [f, min] of REQUIRED) {
    const p = join(dist, f);
    if (!existsSync(p)) problems.push(`THIẾU ${f}`);
    else if (statSync(p).size < min) problems.push(`Tệp quá nhỏ (hỏng?) ${f}: ${statSync(p).size} byte`);
  }
  for (const f of walk(dist).filter((f) => f.endsWith(".js") && !f.includes("mediapipe"))) {
    const s = readFileSync(f, "utf8");
    if (/from\s*["']@mediapipe\//.test(s) || /import\(\s*["']@mediapipe\//.test(s)) problems.push(`Còn bare import @mediapipe trong ${relative(dist, f)}`);
  }
  if (!walk(join(dist, "audio")).length) problems.push("THIẾU âm thanh (thư mục audio rỗng)");
  try {
    execFileSync(process.execPath, [join(root, "scripts/audit-offline.mjs"), dist], { stdio: "pipe" });
  } catch (e) {
    problems.push("Còn tài nguyên tải từ Internet:\n" + String(e.stdout) + String(e.stderr));
  }
}
// chống đóng gói nhầm bản build của phong cách khác / build cũ (dist còn sót từ lần trước)
if (existsSync(join(dist, "index.html"))) {
  const st = /data-ui-style="([a-z]+)"/.exec(readFileSync(join(dist, "index.html"), "utf8"))?.[1];
  if (st && st !== STYLE) problems.push(`Bản build trong ${dist} là phong cách "${st}", không phải "${STYLE}" — chạy lại build đúng phong cách`);
}
for (const f of SERVER) if (!existsSync(join(root, "server", f))) problems.push(`THIẾU server/${f}`);
const winNode = join(root, "runtime", "win-x64", "node.exe");
if (!flags.has("--no-runtime") && !existsSync(winNode)) problems.push('THIẾU runtime/win-x64/node.exe — chạy "npm run fetch:runtime" trên máy có Internet (một lần)');
if (problems.length) {
  console.error("✗ KHÔNG đóng gói được bản sự kiện:\n  - " + problems.join("\n  - "));
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "server"), { recursive: true });
mkdirSync(join(out, "data"), { recursive: true });
cpSync(dist, join(out, "app"), { recursive: true });
for (const f of SERVER) cpSync(join(root, "server", f), join(out, "server", f));
writeFileSync(join(out, "server", "package.json"), JSON.stringify({ type: "module", private: true }) + "\n");
if (existsSync(winNode)) cpSync(winNode, join(out, "runtime", "node.exe"));
for (const mac of ["darwin-arm64", "darwin-x64"]) if (existsSync(join(root, "runtime", mac, "node"))) cpSync(join(root, "runtime", mac, "node"), join(out, "runtime", mac, "node"));
for (const f of readdirSync(join(root, "launcher"))) cpSync(join(root, "launcher", f), join(out, f));
for (const f of ["HUONG_DAN_KHOI_DONG.md", "HUONG_DAN_KET_NOI_CAMERA.md", "HUONG_DAN_HAI_MAN_HINH.md", "HUONG_DAN_THI_DAU_LAN_OFFLINE.md", "HUONG_DAN_VAN_HANH_SU_KIEN.md", "HUONG_DAN_KET_NOI_THIET_BI.md", "XU_LY_SU_CO.md", "KICH_BAN_NGHIEM_THU_THIET_BI_THAT.md"]) if (existsSync(join(root, "docs", f))) cpSync(join(root, "docs", f), join(out, f));
writeFileSync(join(out, "data", "DOC_TRUOC.txt"), "Thu muc du lieu su kien: ket qua (results.jsonl), phong (rooms.json), chung chi LAN (tls/), nhat ky (audit.jsonl).\r\nSAO LUU: chep ca thu muc nay sang USB sau moi su kien. KHONG xoa thu muc tls/ (dien thoai da cai chung chi se phai cai lai).\r\n");
writeFileSync(join(out, "PHIEN_BAN.txt"), `PUNCH CALM ${VERSION} — ban su kien OFFLINE — phong cach ${STYLE === "kids" ? "TRE EM" : "NGUOI LON / DOANH NGHIEP"}\r\nDong goi: ${new Date().toISOString()}\r\nNode runtime: ${existsSync(winNode) ? "kem san (runtime/node.exe)" : "KHONG kem (--no-runtime) — may can cai Node 18+"}\r\n`);
// checksum toàn bộ (trừ data/) để "KIEM TRA HE THONG" phát hiện tệp hỏng khi chép USB
const files = walk(out).filter((f) => !relative(out, f).startsWith("data"));
const lines = files.map((f) => `${createHash("sha256").update(readFileSync(f)).digest("hex")}  ${relative(out, f).replace(/\\/g, "/")}`);
writeFileSync(join(out, "CHECKSUMS.sha256"), lines.join("\n") + "\n");
const total = files.reduce((a, f) => a + statSync(f).size, 0);
console.log(`✓ Bản sự kiện offline ${VERSION} → ${relative(root, out)} — ${lines.length} tệp, ${(total / 2 ** 20).toFixed(1)} MB (đủ WASM + 2 mô hình AI + phông + âm thanh${existsSync(winNode) ? " + node.exe" : ""}).`);

if (!flags.has("--no-zip")) {
  const top = relative(join(out, ".."), out).replace(/\\/g, "/");
  const all = walk(out).map((f) => {
    const rel = relative(out, f).replace(/\\/g, "/");
    return { name: `${top}/${rel}`, data: readFileSync(f), mode: rel.endsWith(".command") || rel.endsWith("/node") ? 0o755 : 0o644 };
  });
  const zipPath = `${out}.zip`;
  rmSync(zipPath, { force: true });
  writeFileSync(zipPath, zipFiles(all));
  console.log(`✓ ${relative(root, zipPath)} (${(statSync(zipPath).size / 2 ** 20).toFixed(1)} MB) — giải nén ra ổ đĩa rồi chạy "START PUNCH CALM.bat"`);
}
