#!/usr/bin/env node
// PUNCH CALM — KIỂM TRA HỆ THỐNG / ĐIỀU KHIỂN MÁY CHỦ CỤC BỘ (không cần Internet).
//   node server/syscheck.mjs              → kiểm tra đầy đủ, in PASS / CẢNH BÁO / LỖI bằng tiếng Việt
//   node server/syscheck.mjs --running    → exit 0 nếu PUNCH CALM đang chạy trên máy này (launcher dùng)
//   node server/syscheck.mjs --stop       → dừng máy chủ an toàn (lưu dữ liệu trước khi tắt)
// Tuỳ chọn: --dir app --data data --port 8780 --https-port 8443
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const DIR = path.resolve(ROOT, opt("dir", "app"));
const DATA = path.resolve(ROOT, opt("data", "data"));
const PORT = Number(opt("port", 8780));
const HTTPS_PORT = Number(opt("https-port", 8443));

async function health() {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/arena/health`, { signal: AbortSignal.timeout(1500) });
    return r.ok || r.status === 503 ? await r.json() : null;
  } catch {
    return null;
  }
}

if (argv.includes("--running")) process.exit((await health()) ? 0 : 1);

if (argv.includes("--stop")) {
  let key = "";
  try {
    key = fs.readFileSync(path.join(DATA, "control.key"), "utf8").trim();
  } catch {
    /* không có */
  }
  if (!(await health())) {
    console.log("PUNCH CALM không chạy trên máy này.");
    process.exit(0);
  }
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/arena/control/stop`, { method: "POST", headers: { Authorization: `Control ${key}` }, signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error(String(r.status));
  } catch (e) {
    console.log(`✗ Không dừng được (${e.message}). Đóng cửa sổ "PUNCH CALM - MAY CHU" bằng nút X — dữ liệu đã ghi vẫn an toàn.`);
    process.exit(1);
  }
  for (let i = 0; i < 30 && (await health()); i++) await new Promise((r) => setTimeout(r, 200));
  console.log("✓ Đã dừng PUNCH CALM an toàn (dữ liệu đã lưu).");
  process.exit(0);
}

// ------------------------------------------------------------------ kiểm tra đầy đủ
const rows = [];
const add = (st, name, info = "") => rows.push([st, name, info]);
const PASS = "PASS",
  WARN = "CẢNH BÁO",
  FAIL = "LỖI";

const major = Number(process.versions.node.split(".")[0]);
add(major >= 18 ? PASS : FAIL, "Node runtime", `v${process.versions.node} (${process.execPath.includes("runtime") ? "đóng gói sẵn" : "cài trên máy"})`);
add(PASS, "Hệ điều hành", `${os.type()} ${os.release()} · ${os.arch()} · RAM ${(os.totalmem() / 2 ** 30).toFixed(1)} GB · CPU ${os.cpus().length} luồng`);

// tệp ứng dụng + tài nguyên AI offline
const need = [
  ["index.html", 1000],
  ["led.html", 300],
  ["control.html", 300],
  ["display.html", 300],
  ["mediapipe/wasm/vision_wasm_internal.js", 50_000],
  ["mediapipe/wasm/vision_wasm_internal.wasm", 1_000_000],
  ["mediapipe/pose_landmarker_lite.task", 1_000_000],
  ["mediapipe/hand_landmarker.task", 1_000_000],
];
const missing = need.filter(([f, min]) => {
  try {
    return fs.statSync(path.join(DIR, f)).size < min;
  } catch {
    return true;
  }
});
add(missing.length ? FAIL : PASS, "Tệp game + AI offline (WASM, 2 mô hình)", missing.length ? "thiếu/hỏng: " + missing.map((m) => m[0]).join(", ") : DIR);

// đối chiếu checksum gói (phát hiện tệp hỏng khi chép USB)
const sumFile = path.join(ROOT, "CHECKSUMS.sha256");
if (fs.existsSync(sumFile)) {
  let bad = 0,
    total = 0;
  for (const line of fs.readFileSync(sumFile, "utf8").split("\n")) {
    const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line.trim());
    if (!m) continue;
    total++;
    try {
      if (crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, m[2]))).digest("hex") !== m[1]) bad++;
    } catch {
      bad++;
    }
  }
  add(bad ? FAIL : PASS, "Toàn vẹn gói (CHECKSUMS)", bad ? `${bad}/${total} tệp sai — chép lại gói` : `${total} tệp khớp`);
} else add(WARN, "Toàn vẹn gói (CHECKSUMS)", "không có tệp CHECKSUMS.sha256 (bản nguồn / bản dev)");

// ghi dữ liệu + dung lượng trống
try {
  fs.mkdirSync(DATA, { recursive: true });
  const t = path.join(DATA, `.write-test-${process.pid}`);
  fs.writeFileSync(t, "x");
  fs.unlinkSync(t);
  let free = "";
  try {
    const s = fs.statfsSync(DATA);
    const gb = (s.bavail * s.bsize) / 2 ** 30;
    free = `${gb.toFixed(1)} GB trống`;
    add(gb < 0.5 ? WARN : PASS, "Thư mục dữ liệu (ghi được)", `${DATA} · ${free}${gb < 0.5 ? " — ổ sắp đầy" : ""}`);
  } catch {
    add(PASS, "Thư mục dữ liệu (ghi được)", DATA);
  }
} catch (e) {
  add(FAIL, "Thư mục dữ liệu (ghi được)", `${DATA}: ${e.code} — chép gói ra ổ D:\\ hoặc Desktop, không chạy trực tiếp từ tệp .zip`);
}

// cổng
const running = await health();
const portFree = (p) =>
  new Promise((res) => {
    const s = net.createServer();
    s.once("error", (e) => res(e.code));
    s.listen(p, "0.0.0.0", () => s.close(() => res("free")));
  });
if (running) add(PASS, "Máy chủ PUNCH CALM", `đang chạy · ${running.version} · ${running.rooms} phòng · ${running.devices} thiết bị · lưu trữ ${running.storage?.ok ? "OK" : "LỖI: " + running.storage?.lastError}`);
else
  for (const p of [PORT, HTTPS_PORT]) {
    const st = await portFree(p);
    add(st === "free" ? PASS : FAIL, `Cổng ${p}`, st === "free" ? "trống" : `${st} — chương trình khác đang dùng cổng này`);
  }

// mạng LAN
const ifs = Object.entries(os.networkInterfaces()).flatMap(([n, l]) => (l || []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => ({ n, ip: i.address })));
const lan = ifs.filter((i) => !i.ip.startsWith("169.254."));
if (!lan.length) add(WARN, "Mạng LAN / Wi-Fi", "chưa có địa chỉ LAN — chỉ chơi được trên máy này (SOLO). Thi đấu nhiều máy cần chung Wi-Fi/LAN.");
else add(PASS, "Mạng LAN / Wi-Fi", lan.map((i) => `${i.ip} (${i.n})`).join(", "));
if (lan.length > 1) add(WARN, "Nhiều card mạng", "máy có nhiều địa chỉ — dùng địa chỉ cùng dải với Wi-Fi của điện thoại (trang /ket-noi liệt kê đủ).");
if (ifs.some((i) => i.ip.startsWith("169.254."))) add(WARN, "Địa chỉ 169.254.x.x", "một card mạng không nhận được IP từ router (DHCP) — kiểm tra dây/Wi-Fi.");

// chứng chỉ HTTPS LAN
const caCrt = path.join(DATA, "tls", "punchcalm-ca.crt.pem");
if (fs.existsSync(caCrt)) {
  const x = new crypto.X509Certificate(fs.readFileSync(caCrt));
  const days = Math.round((new Date(x.validTo) - Date.now()) / 864e5);
  add(days > 30 ? PASS : WARN, "Chứng chỉ CA nội bộ (HTTPS LAN)", `còn ${days} ngày · thiết bị đã cài CA một lần thì không cần cài lại`);
} else add(WARN, "Chứng chỉ CA nội bộ (HTTPS LAN)", "chưa tạo — tự tạo ở lần khởi động đầu tiên");

// HTTPS hoạt động thật (chỉ khi máy chủ đang chạy)
if (running && fs.existsSync(caCrt) && lan.length) {
  const https = await import("node:https");
  const ok = await new Promise((res) =>
    https
      .get({ host: lan[0].ip, port: HTTPS_PORT, path: "/arena/health", ca: fs.readFileSync(caCrt), timeout: 2000 }, (r) => res(r.statusCode === 200 ? "ok" : String(r.statusCode)))
      .on("error", (e) => res(e.code))
      .on("timeout", function () {
        this.destroy();
        res("timeout");
      }),
  );
  add(ok === "ok" ? PASS : FAIL, `HTTPS LAN https://${lan[0].ip}:${HTTPS_PORT}`, ok === "ok" ? "chứng chỉ hợp lệ với địa chỉ LAN" : `${ok} — xem Tường lửa`);
}
if (process.platform === "win32") add(WARN, "Tường lửa Windows", `lần đầu chạy, Windows hỏi quyền mạng: chọn "Private networks" → Allow. Nếu điện thoại không vào được: chạy "MO TUONG LUA (Admin).bat".`);

// ------------------------------------------------------------------ in kết quả
const w = Math.max(...rows.map((r) => r[1].length));
console.log("\n  PUNCH CALM — KIỂM TRA HỆ THỐNG (offline)\n");
for (const [st, n, info] of rows) console.log(`  [${st.padEnd(8)}] ${n.padEnd(w)}  ${info}`);
const fails = rows.filter((r) => r[0] === FAIL).length;
console.log(`\n  KẾT LUẬN: ${fails ? `${fails} LỖI — xử lý trước khi chạy sự kiện` : "sẵn sàng (vẫn phải thử camera thật trên từng máy)"}\n`);
if (argv.includes("--json")) console.log(JSON.stringify(rows));
process.exit(fails ? 1 : 0);
