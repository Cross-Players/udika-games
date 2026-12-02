// rc.8 — Đóng gói bản WEB production (thư mục con, VD /punch-calm/) thành ZIP cho lập trình viên deploy.
//   node scripts/package-web.mjs /punch-calm/
// Kết quả: release/PunchCalm-Web-<phiên bản>-punch-calm.zip + BUILD_INFO.json trong dist (Build ID, commit, base, mã băm).
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const base = (process.argv[2] || "/punch-calm/").replace(/\/?$/, "/");
const dist = join(root, "dist");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
let commit = process.env.PC_COMMIT || "";
try {
  commit ||= readFileSync(join(root, "BUILD_COMMIT.txt"), "utf8").trim();
} catch {}
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk(dist).filter((f) => !f.endsWith("BUILD_INFO.json"));
const html = readFileSync(join(dist, "index.html"), "utf8");
const buildId = (html.match(/<meta name="pc-build" content="([^"]+)"/) || [])[1] || null;
if (!buildId) {
  console.error("✗ index.html thiếu <meta name=\"pc-build\"> (Build ID)");
  process.exit(1);
}
const need = ["index.html", "diag.html", "sw.js", "manifest.webmanifest", "mediapipe/pose_landmarker_lite.task", "mediapipe/hand_landmarker.task"];
const missing = need.filter((n) => !existsSync(join(dist, n)));
if (!walk(join(dist, "mediapipe")).some((f) => f.endsWith(".wasm"))) missing.push("mediapipe/wasm/*.wasm");
if (missing.length) {
  console.error("✗ Bản web thiếu: " + missing.join(", "));
  process.exit(1);
}
const info = {
  app: "PUNCH CALM",
  version,
  commit: commit || "(không rõ)",
  base,
  builtAt: new Date().toISOString(),
  buildId,
  files: files.length,
  sha256: Object.fromEntries(
    need.filter((n) => !n.startsWith("mediapipe/wasm")).map((n) => [n, createHash("sha256").update(readFileSync(join(dist, n))).digest("hex")]),
  ),
};
writeFileSync(join(dist, "BUILD_INFO.json"), JSON.stringify(info, null, 2));
const rel = join(root, "release");
mkdirSync(rel, { recursive: true });
const name = `PunchCalm-Web-${version}-${base.replace(/\//g, "") || "root"}.zip`;
const zip = join(rel, name);
rmSync(zip, { force: true });
// ZIP: thư mục gốc trong ZIP là tên thư mục con (punch-calm/…) để giải nén thẳng vào web root
const stage = join(rel, "_web", base.replace(/\//g, "") || "root");
rmSync(join(rel, "_web"), { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(dist, stage, { recursive: true });
const zipCmd =
  process.platform === "win32"
    ? // tar.exe (bsdtar, có sẵn trên Windows 10+) ghi đường dẫn bằng "/" — Compress-Archive của PowerShell 5 ghi "\\" (máy chủ Linux giải nén sai)
      ["tar", ["-a", "-c", "-f", zip, "-C", join(rel, "_web"), base.replace(/\//g, "") || "root"]]
    : ["sh", ["-c", `cd '${join(rel, "_web")}' && zip -qr '${zip}' .`]];
execFileSync(zipCmd[0], zipCmd[1], { stdio: "inherit" });
rmSync(join(rel, "_web"), { recursive: true, force: true });
const h = createHash("sha256").update(readFileSync(zip)).digest("hex");
writeFileSync(join(rel, name + ".sha256.txt"), `${h}  ${name}\n`);
console.log(`✓ ${relative(root, zip)} (${(statSync(zip).size / 1e6).toFixed(1)} MB, ${files.length} tệp) SHA-256 ${h}`);
console.log(`  base ${base} · version ${version} · commit ${info.commit}`);
