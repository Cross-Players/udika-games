// TẢI NODE RUNTIME (một lần, trên MÁY BUILD có Internet) để gói sự kiện chạy được trên máy KHÔNG cài Node / không có Internet.
//   node scripts/fetch-runtime.mjs                 → runtime/win-x64/node.exe (mặc định)
//   node scripts/fetch-runtime.mjs win-x64 darwin-arm64 darwin-x64
// Bảo đảm:
//   • Phiên bản cố định (RUNTIME_NODE_VERSION), đối chiếu SHA-256 với SHASUMS256.txt của nodejs.org.
//   • Lần tải đầu ghi mã băm vào runtime/runtime.lock.json (đưa vào git) — các lần sau phải KHỚP lock, lệch là dừng.
//   • Có sẵn tệp thì không tải lại → build lại được khi không có mạng.
//   • Không có mạng / không có lock: báo rõ, exit 1 (không đóng gói thiếu runtime).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join, resolve } from "node:path";
import { unzipOne, untarOne } from "./archive.mjs";

export const RUNTIME_NODE_VERSION = process.env.PC_NODE_VERSION || "v22.20.0";
const root = resolve(import.meta.dirname, "..");
const outRoot = join(root, "runtime");
const lockPath = join(outRoot, "runtime.lock.json");
const targets = process.argv.slice(2).filter((a) => !a.startsWith("-"));
if (!targets.length) targets.push("win-x64");

const ARCHIVE = {
  "win-x64": { file: `node-${RUNTIME_NODE_VERSION}-win-x64.zip`, entry: `node-${RUNTIME_NODE_VERSION}-win-x64/node.exe`, out: "node.exe" },
  "darwin-arm64": { file: `node-${RUNTIME_NODE_VERSION}-darwin-arm64.tar.gz`, entry: `node-${RUNTIME_NODE_VERSION}-darwin-arm64/bin/node`, out: "node" },
  "darwin-x64": { file: `node-${RUNTIME_NODE_VERSION}-darwin-x64.tar.gz`, entry: `node-${RUNTIME_NODE_VERSION}-darwin-x64/bin/node`, out: "node" },
};
const sha = (b) => createHash("sha256").update(b).digest("hex");
const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, "utf8")) : {};

async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
}
let failed = false;
for (const tgt of targets) {
  const a = ARCHIVE[tgt];
  if (!a) {
    console.error(`✗ Không hỗ trợ ${tgt} (có: ${Object.keys(ARCHIVE).join(", ")})`);
    failed = true;
    continue;
  }
  const dir = join(outRoot, tgt);
  const outFile = join(dir, a.out);
  const key = `${RUNTIME_NODE_VERSION}/${tgt}`;
  if (existsSync(outFile) && lock[key]?.binSha256 === sha(readFileSync(outFile))) {
    console.log(`✓ ${tgt}: ${a.out} ${RUNTIME_NODE_VERSION} đã có, khớp lock`);
    continue;
  }
  try {
    const base = `https://nodejs.org/dist/${RUNTIME_NODE_VERSION}/`;
    const sums = (await get(base + "SHASUMS256.txt")).toString();
    const want = sums.split("\n").find((l) => l.trim().endsWith(" " + a.file))?.split(/\s+/)[0];
    if (!want) throw new Error(`SHASUMS256 không có ${a.file}`);
    if (lock[key] && lock[key].archiveSha256 !== want) throw new Error(`SHASUMS256 KHÁC lock (${lock[key].archiveSha256}) — dừng, kiểm tra lại nguồn tải`);
    const arc = await get(base + a.file);
    if (sha(arc) !== want) throw new Error("SHA-256 tệp tải về không khớp SHASUMS256 — tệp hỏng hoặc bị thay đổi");
    const bin = a.file.endsWith(".zip") ? unzipOne(arc, a.entry) : untarOne(arc, a.entry);
    mkdirSync(dir, { recursive: true });
    writeFileSync(outFile, bin);
    if (a.out === "node") chmodSync(outFile, 0o755);
    lock[key] = { archive: a.file, archiveSha256: want, binSha256: sha(bin), fetchedAt: new Date().toISOString() };
    console.log(`✓ ${tgt}: ${a.file} (SHA-256 khớp) → runtime/${tgt}/${a.out}`);
  } catch (e) {
    console.error(`✗ ${tgt}: ${e.message}\n  Máy build cần Internet MỘT lần để tải Node runtime. Sau đó gói sự kiện chạy offline hoàn toàn.`);
    failed = true;
  }
}
mkdirSync(outRoot, { recursive: true });
writeFileSync(lockPath, JSON.stringify(lock, null, 2) + "\n");
process.exit(failed ? 1 : 0);
