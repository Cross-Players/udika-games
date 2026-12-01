// Chuẩn bị file MediaPipe để tự host (không phụ thuộc CDN khi khách ở VN mở game).
// Chạy tự động trước `npm run dev` và `npm run build`.
// Bản sự kiện: `node scripts/prepare-assets.mjs --event` — thiếu tài nguyên là DỪNG; mã băm mô hình khoá trong
// scripts/assets.lock.json (đưa vào git): lần sau tải lại phải KHỚP, lệch là dừng (tránh tệp hỏng / bị thay).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

if (process.argv.includes("--event")) process.env.VITE_EVENT_BUILD = "1";
const lockPath = resolve(import.meta.dirname, "assets.lock.json");
const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, "utf8")) : {};
const sha = (b) => createHash("sha256").update(b).digest("hex");
const checkLock = (name, buf) => {
  const h = sha(buf);
  if (lock[name] && lock[name] !== h) {
    console.error(`✗ ${name}: SHA-256 ${h.slice(0, 12)}… KHÁC khoá ${lock[name].slice(0, 12)}… (scripts/assets.lock.json) — tệp hỏng hoặc đã bị thay. Dừng.`);
    process.exit(1);
  }
  lock[name] = h;
};

const root = resolve(import.meta.dirname, "..");
const outDir = resolve(root, "public/mediapipe");
const wasmSrc = resolve(root, "node_modules/@mediapipe/tasks-vision/wasm");
// Hai mô hình: Pose (mặc định — nhận cổ tay, chạy được khi đeo găng) và Hand (tay trần, theo khớp ngón)
const MODELS = [
  ["pose_landmarker_lite.task", "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"],
  ["hand_landmarker.task", "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"],
];
mkdirSync(resolve(outDir, "wasm"), { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  if (!existsSync(resolve(wasmSrc, f))) {
    console.error(`✗ Thiếu node_modules/@mediapipe/tasks-vision/wasm/${f} — chạy "npm ci" trước.`);
    process.exit(1);
  }
}
// chép TOÀN BỘ thư mục wasm (kể cả bản *nosimd* cho trình duyệt cũ không có SIMD) — không tải gì lúc chạy
for (const f of readdirSync(wasmSrc)) copyFileSync(resolve(wasmSrc, f), resolve(outDir, "wasm", f));
console.log("✓ MediaPipe wasm → public/mediapipe/wasm");

for (const [file, url] of MODELS) {
  const modelPath = resolve(outDir, file);
  if (existsSync(modelPath) && statSync(modelPath).size > 1_000_000) {
    checkLock(file, readFileSync(modelPath));
    console.log(`✓ ${file} đã có sẵn (SHA-256 khớp khoá)`);
    continue;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1_000_000) throw new Error(`tệp quá nhỏ (${buf.length} byte)`);
    checkLock(file, buf);
    writeFileSync(modelPath, buf);
    console.log(`✓ Đã tải ${file} → public/mediapipe/`);
  } catch (e) {
    if (process.env.VITE_EVENT_BUILD === "1") {
      // Bản sự kiện phải chạy offline: thiếu model là dừng build, không âm thầm dựa vào CDN.
      console.error(`✗ Không tải được ${file} (${e.message}). Bản sự kiện (VITE_EVENT_BUILD=1) cần đủ tài nguyên — dừng build.`);
      process.exit(1);
    }
    // Bản web thường: không chặn build, game sẽ tự tải model từ Google khi chạy.
    console.warn(`⚠ Không tải được ${file} (${e.message}). Game sẽ dùng bản trên CDN của Google.`);
  }
}

// ---- Phông Montserrat: ĐÓNG SẴN trong repo (public/fonts/montserrat-*.woff, SIL OFL 1.1) — không cần tải.
const fontDir = resolve(root, "public/fonts");
const fontMissing = [400, 600, 700, 800, 900].filter((w) => !existsSync(resolve(fontDir, `montserrat-${w}.woff`))).length;
if (fontMissing) {
  console.error(`✗ Thiếu ${fontMissing} file phông Montserrat trong public/fonts — chữ tiếng Việt sẽ lỗi dấu. Lấy lại từ git.`);
  if (process.env.VITE_EVENT_BUILD === "1") process.exit(1);
} else console.log("✓ Phông Montserrat (đóng sẵn) → public/fonts");

writeFileSync(lockPath, JSON.stringify(lock, null, 2) + "\n");
