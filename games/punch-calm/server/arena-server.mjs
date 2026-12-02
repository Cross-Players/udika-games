#!/usr/bin/env node
// PUNCH CALM — MÁY CHỦ CỤC BỘ (OFFLINE FIRST). Node ≥ 18, KHÔNG cần cài thư viện, KHÔNG cần Internet.
// Một tiến trình phục vụ tất cả:
//   • Game (7 trò, Người lớn / Trẻ em) cho chính máy này:  http://localhost:8780/   (localhost = được bật camera)
//   • Thiết bị khác trong LAN (điện thoại, iPad, LED):     https://<IP-LAN>:8443/   (chứng chỉ do CA nội bộ ký)
//   • Trang kết nối & cài chứng chỉ cho thiết bị:            http://<IP-LAN>:8780/ket-noi
//   • ARENA (thi đấu nhiều máy) qua WebSocket /arena/ws trên cả hai cổng.
// Máy chủ chỉ nhận dữ liệu điều phối + điểm. Không nhận video, ảnh người chơi hay landmark.
//
//   node server/arena-server.mjs --dir app                          (mặc định: HTTP 8780 + HTTPS 8443 tự tạo chứng chỉ)
//   node server/arena-server.mjs --dir app --cert c.pem --key k.pem  (dùng chứng chỉ của bạn)
//   node server/arena-server.mjs --dir app --no-https                (chỉ HTTP — thiết bị LAN sẽ KHÔNG bật được camera)
// Biến môi trường: ARENA_ADMIN_KEY (xuất toàn bộ kết quả / bảng xếp hạng mọi sự kiện), ARENA_DATA (thư mục dữ liệu)
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { Arena, LIMITS, eventKeyHash } from "./arena.mjs";
import { acceptUpgrade } from "./ws.mjs";
import { toCsv, leaderboard } from "./results.mjs";
import { Store, safeJoin } from "./store.mjs";
import { loadOrCreateCA, issueServerCert, mobileconfig } from "./certs.mjs";
import { qrSvgServer } from "./qr-node.mjs";
import { ShowControl } from "./show.mjs";

const VERSION = "0.9.0-rc.7";
const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : "1") : d;
};
const PORT = Number(opt("port", process.env.PORT ?? 8780));
const HTTPS_PORT = Number(opt("https-port", 8443));
const NO_HTTPS = argv.includes("--no-https");
const DIR = opt("dir") ? path.resolve(opt("dir")) : null;
const DATA = path.resolve(opt("data", process.env.ARENA_DATA ?? "arena-data"));
const ADMIN_KEY = process.env.ARENA_ADMIN_KEY || opt("admin-key", "");
const OPEN = argv.includes("--open");

// khoá điều khiển cục bộ (dừng máy chủ an toàn từ "STOP PUNCH CALM") — chỉ đọc được trên chính máy này
fs.mkdirSync(DATA, { recursive: true });
const CONTROL_KEY = crypto.randomBytes(24).toString("hex");
try {
  fs.writeFileSync(path.join(DATA, "control.key"), CONTROL_KEY, { mode: 0o600 });
} catch {
  /* thư mục dữ liệu không ghi được — /arena/health sẽ báo */
}
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const store = new Store(DATA, { log: (m) => log(m) });
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

// ---------------------------------------------------------------- Arena
const conns = new Map();
let nextId = 1;
const arena = new Arena({
  send: (id, msg) => {
    const c = conns.get(id);
    if (!c) return;
    // máy quá chậm (Wi-Fi quá tải): bỏ bớt cập nhật điểm thay vì dồn bộ nhớ — trạng thái phòng vẫn gửi
    if (msg.t === "scores" && c.backlog > 256 * 1024) return;
    c.send(JSON.stringify(msg));
  },
  audit: (e) => store.append("audit.jsonl", e),
  // kết quả: ghi bền (fsync) — mất điện không mất kết quả đã ghi / đã xác nhận
  onResult: (r) => store.append("results.jsonl", r, true),
});
const saved = store.readJson("rooms.json");
if (saved) {
  arena.restore(saved);
  log(`[arena] khôi phục ${arena.rooms.size} phòng`);
}
setInterval(() => arena.sweep(), 250).unref();
setInterval(() => {
  if (!arena.dirty) return;
  arena.dirty = false;
  store.writeAtomic("rooms.json", JSON.stringify(arena.dump()), (e) => e && (arena.dirty = true));
}, 2000).unref();

// ---------------------------------------------------------------- SHOW CONTROL (bàn điều khiển + màn LED)
// Mã PIN vai trò: tạo ngẫu nhiên lần đầu, lưu data/show-config.json (chỉ máy này đọc); biến môi trường ghi đè được.
function loadPins() {
  const f = "show-config.json";
  let cfg = store.readJson(f) ?? {};
  const gen = () => String(crypto.randomInt(100000, 1000000));
  let changed = false;
  for (const k of ["operator", "referee", "admin"]) {
    if (!/^\d{6,12}$/.test(String(cfg[k] ?? ""))) {
      cfg[k] = gen();
      changed = true;
    }
  }
  if (changed) {
    store.writeAtomicSync(f, JSON.stringify(cfg, null, 2));
    try {
      fs.chmodSync(path.join(DATA, f), 0o600);
    } catch {
      /* Windows */
    }
  }
  return { operator: process.env.SHOW_OPERATOR_PIN || cfg.operator, referee: process.env.SHOW_REFEREE_PIN || cfg.referee, admin: process.env.SHOW_ADMIN_PIN || cfg.admin };
}
const PINS = loadPins();
const showConns = new Map();
let showSaveTimer = null;
const show = new ShowControl({
  arena,
  pins: PINS,
  send: (id, msg) => showConns.get(id)?.send(JSON.stringify(msg)),
  audit: (e) => store.append("show-audit.jsonl", e),
  persist: (d) => {
    clearTimeout(showSaveTimer);
    showSaveTimer = setTimeout(() => store.writeAtomic("show.json", JSON.stringify(d)), 200);
  },
});
show.restore(store.readJson("show.json"));
setInterval(() => show.tickLive(), 250).unref();
const MEDIA = path.join(DATA, "media");
fs.mkdirSync(MEDIA, { recursive: true });
/** nhận dạng tệp theo NỘI DUNG (không tin đuôi tệp / content-type do trình duyệt gửi) */
function sniff(b) {
  const h = b.subarray(0, 16);
  const hex = h.toString("hex");
  if (hex.startsWith("89504e47")) return ["png", "image/png"];
  if (hex.startsWith("ffd8ff")) return ["jpg", "image/jpeg"];
  if (h.toString("latin1", 0, 4) === "RIFF" && h.toString("latin1", 8, 12) === "WEBP") return ["webp", "image/webp"];
  if (h.toString("latin1", 0, 4) === "RIFF" && h.toString("latin1", 8, 12) === "WAVE") return ["wav", "audio/wav"];
  if (h.toString("latin1", 4, 8) === "ftyp") return h.toString("latin1", 8, 11) === "M4A" ? ["m4a", "audio/mp4"] : ["mp4", "video/mp4"];
  if (hex.startsWith("1a45dfa3")) return ["webm", "video/webm"];
  if (h.toString("latin1", 0, 3) === "ID3" || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return ["mp3", "audio/mpeg"];
  if (h.toString("latin1", 0, 4) === "OggS") return ["ogg", "audio/ogg"];
  return null;
}
const MEDIA_MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav" };
const pinRole = (req) => {
  const v = /^Pin\s+(\d{6,12})$/i.exec(req.headers.authorization || "")?.[1];
  return v ? (["admin", "operator"].find((r) => crypto.timingSafeEqual(Buffer.from(v.padEnd(12)), Buffer.from(String(PINS[r]).padEnd(12)))) ?? null) : null;
};
const isLoop = (req) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);

/** mỗi trận chỉ giữ bản ghi MỚI nhất (bản đã xác nhận / sau khi trọng tài huỷ kết quả một người) */
const latest = (rs) => [...new Map(rs.map((r) => [r.match, r])).values()];

// ---------------------------------------------------------------- mạng LAN
function lanIPs() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254."))
    .map((i) => i.address);
}
let ips = lanIPs();
let tls = null;
let ca = null;
function makeCert() {
  if (NO_HTTPS) return null;
  if (opt("cert") && opt("key")) return { cert: fs.readFileSync(opt("cert")), key: fs.readFileSync(opt("key")) };
  ca ??= loadOrCreateCA(path.join(DATA, "tls"));
  if (ca.created) log("[https] đã tạo CA nội bộ PUNCH CALM (lưu trong", path.join(DATA, "tls") + ")");
  ca.created = false;
  return issueServerCert(ca, ["localhost", "127.0.0.1", ...ips, `${os.hostname().toLowerCase()}.local`]);
}

// ---------------------------------------------------------------- HTTP
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wasm": "application/wasm", ".task": "application/octet-stream", ".tflite": "application/octet-stream", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };
const SEC = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Permissions-Policy": "camera=(self), microphone=(self)" };
const json = (res, code, obj) => {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SEC });
  res.end(JSON.stringify(obj));
};
const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || "")?.[1] ?? "").trim();
/** phòng mà phiên (token) này thuộc về */
function roomOfToken(tok) {
  if (!tok || tok.length < 16) return null;
  const h = sha(tok);
  for (const r of arena.rooms.values()) for (const m of r.members.values()) if (m.tokenHash === h) return r;
  return null;
}
function netinfo(secure) {
  const https = !NO_HTTPS && tls ? ips.map((ip) => `https://${ip}:${HTTPS_PORT}/`) : [];
  return { version: VERSION, ips, port: PORT, httpsPort: NO_HTTPS ? null : HTTPS_PORT, lanHttps: https, connectPage: ips.map((ip) => `http://${ip}:${PORT}/ket-noi`), secure, devices: conns.size };
}

function handle(req, res, secure) {
  let url;
  let p;
  try {
    url = new URL(req.url || "/", "http://x");
    p = decodeURIComponent(url.pathname);
  } catch {
    return json(res, 400, { error: "URL không hợp lệ" });
  }
  if (p === "/arena/health")
    return json(res, store.healthy ? 200 : 503, { ok: store.healthy, version: VERSION, rooms: arena.rooms.size, devices: conns.size, uptimeS: Math.round(process.uptime()), storage: store.status(), net: netinfo(secure), limits: { maxPlayers: LIMITS.maxPlayers } });
  if (p === "/arena/netinfo") return json(res, 200, netinfo(secure));
  // ---- SHOW CONTROL
  if (p === "/show/api/local-pins") {
    // chỉ trên CHÍNH máy chủ (bàn điều khiển mở trên laptop sự kiện tự điền mã) — thiết bị LAN phải nhập PIN
    if (!isLoop(req)) return json(res, 403, { error: "forbidden" });
    return json(res, 200, { operator: PINS.operator, referee: PINS.referee });
  }
  if (p === "/show/api/media" && req.method === "GET") {
    if (!pinRole(req)) return json(res, 403, { error: "Cần mã PIN điều khiển" });
    const list = fs.readdirSync(MEDIA).filter((f) => /^[a-f0-9]{16,64}\.[a-z0-9]+$/.test(f)).map((f) => ({ id: f, size: fs.statSync(path.join(MEDIA, f)).size, kind: MEDIA_MIME[f.split(".").pop()]?.split("/")[0] ?? "other" }));
    return json(res, 200, { media: list });
  }
  if (p === "/show/api/media" && req.method === "POST") return uploadMedia(req, res);
  let mm = p.match(/^\/show\/media\/([a-f0-9]{16,64}\.(png|jpg|jpeg|webp|mp4|webm|mp3|m4a|ogg|wav))$/);
  if (mm) return serveMedia(req, res, path.join(MEDIA, mm[1]), MEDIA_MIME[mm[2]]);
  if (p === "/arena/control/stop" && req.method === "POST") {
    const loop = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
    if (!loop || (req.headers.authorization || "") !== `Control ${CONTROL_KEY}`) return json(res, 403, { error: "forbidden" });
    json(res, 200, { ok: true });
    return setTimeout(() => shutdown("STOP"), 100);
  }
  // ---- chứng chỉ CA nội bộ (công khai — chỉ có khoá công khai)
  if (p === "/arena/ca.crt" && ca) {
    res.writeHead(200, { "Content-Type": "application/x-x509-ca-cert", "Content-Disposition": 'attachment; filename="PunchCalm-LAN-CA.crt"', ...SEC });
    return res.end(ca.der);
  }
  if (p === "/arena/ca.mobileconfig" && ca) {
    res.writeHead(200, { "Content-Type": "application/x-apple-aspen-config", "Content-Disposition": 'attachment; filename="PunchCalm-LAN.mobileconfig"', ...SEC });
    return res.end(mobileconfig(ca));
  }
  if (p === "/ket-noi" || p === "/connect") return connectPage(req, res);
  // ---- logo phòng (ảnh công khai của sự kiện)
  let m = p.match(/^\/arena\/api\/rooms\/(\d{6})\/logo$/);
  if (p === "/control" || p === "/display" || p === "/referee") p = `${p}.html`;
  if (m) {
    const r = arena.rooms.get(m[1]);
    const mm = r?.logo && /^data:(image\/[a-z]+);base64,(.+)$/.exec(r.logo);
    if (!mm) return json(res, 404, { error: "không có logo" });
    res.writeHead(200, { "Content-Type": mm[1], "Cache-Control": "public, max-age=86400", ...SEC });
    return res.end(Buffer.from(mm[2], "base64"));
  }
  // ---- dữ liệu kết quả: xác thực qua header Authorization (không qua URL), mỗi khách hàng chỉ thấy dữ liệu của mình
  m = p.match(/^\/arena\/api\/rooms\/(\d{6})\/results\.csv$/);
  if (m) {
    const r = roomOfToken(bearer(req));
    if (!r || r.code !== m[1]) return json(res, 403, { error: "Cần phiên thành viên của phòng này (Authorization: Bearer <phiên>)." });
    const rows = latest(store.readLines("results.jsonl")).filter((x) => x.room === m[1]);
    res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="punchcalm-phong-${m[1]}.csv"`, "Cache-Control": "no-store", ...SEC });
    return res.end(toCsv(rows));
  }
  if (p === "/arena/api/leaderboard") {
    const q = Object.fromEntries(url.searchParams);
    const auth = req.headers.authorization || "";
    let scope = null; // hàm lọc bản ghi được phép xem
    if (ADMIN_KEY && auth === `Admin ${ADMIN_KEY}`) scope = () => true;
    else if (/^EventKey\s+/i.test(auth)) {
      const h = eventKeyHash(auth.replace(/^EventKey\s+/i, ""));
      scope = (x) => x.eventKeyHash === h;
    } else {
      const r = roomOfToken(bearer(req));
      if (r) scope = r.eventKeyHash ? (x) => x.eventKeyHash === r.eventKeyHash : (x) => x.room === r.code;
    }
    if (!scope) return json(res, 403, { error: "Cần phiên của một phòng, Mã sự kiện hoặc khoá quản trị." });
    return json(res, 200, leaderboard(latest(store.readLines("results.jsonl")).filter(scope), q));
  }
  if (p === "/arena/api/results.csv") {
    if (!ADMIN_KEY || (req.headers.authorization || "") !== `Admin ${ADMIN_KEY}`) return json(res, 403, { error: "Cần ARENA_ADMIN_KEY (Authorization: Admin <khoá>)." });
    res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="punchcalm-arena-ket-qua.csv"', ...SEC });
    return res.end(toCsv(latest(store.readLines("results.jsonl"))));
  }
  if (p.startsWith("/arena/")) return json(res, 404, { error: "not found" });
  if (!DIR) return json(res, 404, { error: "không phục vụ tệp game (thiếu --dir)" });
  // ---- tệp tĩnh của game — chỉ trong thư mục DIR
  let f = safeJoin(DIR, p.endsWith("/") ? p + "index.html" : p);
  if (!f) return json(res, 403, { error: "forbidden" });
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) {
      if (path.extname(p)) return json(res, 404, { error: "not found" });
      f = path.join(DIR, "index.html");
    }
    const ext = path.extname(f).toLowerCase();
    const rs = fs.createReadStream(f);
    rs.on("error", () => {
      if (!res.headersSent) json(res, 500, { error: "không đọc được tệp" });
      else res.destroy();
    });
    rs.once("open", () => {
      res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream", "Cache-Control": ext === ".html" || f.endsWith("sw.js") ? "no-cache" : "public, max-age=3600", ...SEC });
      rs.pipe(res);
    });
  });
}

function uploadMedia(req, res) {
  if (!pinRole(req)) return json(res, 403, { error: "Cần mã PIN điều khiển" });
  const LIMIT = 400 * 1024 * 1024;
  const tmp = path.join(MEDIA, `.up-${process.pid}-${crypto.randomBytes(6).toString("hex")}`);
  const out = fs.createWriteStream(tmp);
  const hash = crypto.createHash("sha256");
  let size = 0;
  let head = Buffer.alloc(0);
  let failed = false;
  const fail = (code, msg) => {
    if (failed) return;
    failed = true;
    out.destroy();
    fs.rm(tmp, { force: true }, () => {});
    if (!res.headersSent) json(res, code, { error: msg });
    req.resume();
  };
  req.on("data", (d) => {
    size += d.length;
    if (size > LIMIT) return fail(413, "Tệp quá lớn (tối đa 400 MB)");
    if (head.length < 16) head = Buffer.concat([head, d.subarray(0, 16)]);
    hash.update(d);
  });
  req.on("error", () => fail(400, "tải lên bị gián đoạn"));
  out.on("error", (e) => fail(507, `Không ghi được tệp (${e.code}) — ổ đĩa đầy?`));
  req.pipe(out);
  out.on("finish", () => {
    if (failed) return;
    const kind = sniff(head);
    if (!kind) return fail(415, "Chỉ nhận ảnh PNG/JPG/WebP, video MP4/WebM, âm thanh MP3/M4A/OGG/WAV");
    const id = `${hash.digest("hex").slice(0, 32)}.${kind[0]}`;
    fs.rename(tmp, path.join(MEDIA, id), (e) => {
      if (e) return fail(507, `Không lưu được tệp (${e.code})`);
      json(res, 200, { id, size, kind: kind[1].split("/")[0] });
    });
  });
}
function serveMedia(req, res, f, mime) {
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) return json(res, 404, { error: "not found" });
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    let start = 0;
    let end = st.size - 1;
    if (range) {
      start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) {
        res.writeHead(416, { "Content-Range": `bytes */${st.size}` });
        return res.end();
      }
    }
    const rs = fs.createReadStream(f, { start, end });
    rs.on("error", () => res.destroy());
    res.writeHead(range ? 206 : 200, { "Content-Type": mime, "Content-Length": end - start + 1, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=31536000, immutable", ...(range ? { "Content-Range": `bytes ${start}-${end}/${st.size}` } : {}), ...SEC });
    rs.pipe(res);
  });
}

function connectPage(req, res) {
  const host = (req.headers.host || "").split(":")[0];
  const ip = ips.includes(host) ? host : ips[0];
  const httpsUrl = ip && !NO_HTTPS ? `https://${ip}:${HTTPS_PORT}/` : null;
  const room = /^\d{6}$/.test(new URL(req.url, "http://x").searchParams.get("room") || "") ? new URL(req.url, "http://x").searchParams.get("room") : "";
  const target = httpsUrl ? httpsUrl + (room ? `?room=${room}` : "") : "";
  const qr = target ? qrSvgServer(target) : "";
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...SEC });
  res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PUNCH CALM – Kết nối thiết bị</title><style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:#0d0a24;color:#f4f1ff;line-height:1.5}
main{max-width:680px;margin:0 auto;padding:20px}h1{font-size:24px;color:#ffcc29;margin:.2em 0}
.card{background:#1b1440;border:1px solid #3b2f7a;border-radius:16px;padding:16px;margin:14px 0}
a.btn{display:block;text-align:center;padding:14px;border-radius:12px;background:#ffcc29;color:#2a1600;font-weight:800;text-decoration:none;margin:8px 0}
a.btn.alt{background:#6d4cff;color:#fff}code{background:#000;padding:2px 6px;border-radius:6px}.qr{background:#fff;border-radius:12px;max-width:240px;margin:auto}
ol{padding-left:20px}small{opacity:.75}</style></head><body><main>
<h1>PUNCH CALM — Kết nối thiết bị</h1>
<p>Máy chủ: <code>${ip ?? "chưa có mạng LAN"}</code> · phiên bản ${VERSION} · không cần Internet.</p>
<div class="card"><b>Bước 1 — Cài chứng chỉ mạng LAN (mỗi thiết bị MỘT lần)</b>
<p><small>Trình duyệt chỉ cho bật camera trên trang HTTPS. Chứng chỉ này do chính máy chủ sự kiện tạo, chỉ dùng trong mạng nội bộ.</small></p>
<p><b>iPhone / iPad (Safari):</b></p>
<a class="btn" href="/arena/ca.mobileconfig">Tải hồ sơ chứng chỉ (iPhone/iPad)</a>
<ol><li>Bấm “Cho phép” tải hồ sơ.</li><li>Cài đặt → <i>Đã tải về hồ sơ</i> → Cài đặt.</li><li>Cài đặt → Cài đặt chung → Giới thiệu → <i>Cài đặt tin cậy chứng nhận</i> → bật <b>PUNCH CALM LAN CA</b>.</li></ol>
<p><b>Android (Chrome) / Windows / macOS:</b></p>
<a class="btn alt" href="/arena/ca.crt">Tải chứng chỉ (.crt)</a>
<ol><li>Android: Cài đặt → Bảo mật → Mã hoá & thông tin xác thực → Cài đặt chứng chỉ → <i>Chứng chỉ CA</i> → chọn tệp vừa tải.</li>
<li>Windows: mở tệp → Cài đặt chứng chỉ → <i>Trusted Root Certification Authorities</i>.</li>
<li>macOS: mở tệp → Keychain “System” → mở chứng chỉ → Tin cậy: <i>Luôn tin cậy</i>.</li></ol></div>
<div class="card"><b>Bước 2 — Mở trò chơi</b>${httpsUrl ? `<a class="btn" href="${target}">${target}</a><div class="qr">${qr}</div>` : `<p>⚠ Chưa có địa chỉ HTTPS (máy chủ chạy --no-https hoặc chưa có mạng).</p>`}
<p><small>Nếu trình duyệt báo “Kết nối không riêng tư”: chứng chỉ chưa được tin cậy — làm lại Bước 1.</small></p></div>
</main></body></html>`);
}

// ---------------------------------------------------------------- WebSocket (chung cho HTTP & HTTPS)
function onUpgrade(req, socket) {
  if ((req.url || "").startsWith("/show/ws")) return onShowUpgrade(req, socket);
  if (!(req.url || "").startsWith("/arena/ws")) return socket.destroy();
  if (conns.size > 3000) return socket.end("HTTP/1.1 503 Busy\r\n\r\n");
  const ws = acceptUpgrade(req, socket, { maxPayload: LIMITS.maxMsgBytes });
  if (!ws) return;
  const id = nextId++;
  conns.set(id, ws);
  arena.connect(id);
  if (process.env.ARENA_DEBUG) log(`[ws] mở #${id} ${req.socket.remoteAddress}:${req.socket.remotePort}`);
  ws.onmessage = (text) => {
    if (!arena.handle(id, text)) ws.close(1008, "rate");
  };
  ws.onclose = () => {
    conns.delete(id);
    arena.disconnect(id);
    if (process.env.ARENA_DEBUG) log(`[ws] đóng #${id}`);
  };
}
let nextShowId = 1;
function onShowUpgrade(req, socket) {
  if (showConns.size > 200) return socket.end("HTTP/1.1 503 Busy\r\n\r\n");
  const ws = acceptUpgrade(req, socket, { maxPayload: 200 * 1024 });
  if (!ws) return;
  const id = nextShowId++;
  showConns.set(id, ws);
  show.connect(id);
  ws.onmessage = (text) => {
    if (!show.handle(id, text)) ws.close(1008, "rate");
  };
  ws.onclose = () => {
    showConns.delete(id);
    show.disconnect(id);
  };
}
const safe = (secure) => (req, res) => {
  try {
    handle(req, res, secure);
  } catch (e) {
    log("[http] lỗi xử lý:", e?.message);
    if (!res.headersSent) json(res, 500, { error: "lỗi máy chủ" });
  }
};

const httpServer = http.createServer(safe(false));
httpServer.on("upgrade", onUpgrade);
httpServer.on("clientError", (_e, s) => s.destroy());
let httpsServer = null;
function startHttps() {
  try {
    tls = makeCert();
  } catch (e) {
    log("[https] KHÔNG tạo được chứng chỉ:", e.message, "— chỉ chạy HTTP");
    tls = null;
  }
  if (!tls) return;
  if (httpsServer) return httpsServer.setSecureContext(tls);
  httpsServer = https.createServer(tls, safe(true));
  httpsServer.on("upgrade", onUpgrade);
  httpsServer.on("clientError", (_e, s) => s.destroy());
  httpsServer.on("error", (e) => log(`[https] cổng ${HTTPS_PORT} lỗi: ${e.code} — thiết bị LAN sẽ không vào được (đóng chương trình đang dùng cổng này)`));
  httpsServer.listen(HTTPS_PORT, "0.0.0.0");
}
httpServer.on("error", (e) => {
  log(`✗ Không mở được cổng ${PORT}: ${e.code}${e.code === "EADDRINUSE" ? " — PUNCH CALM đang chạy ở cửa sổ khác, hoặc chương trình khác dùng cổng này" : ""}`);
  process.exit(2);
});
httpServer.listen(PORT, "0.0.0.0", () => {
  startHttps();
  printBanner();
  try {
    fs.writeFileSync(path.join(DATA, "server.pid"), String(process.pid));
  } catch {
    /* bỏ qua */
  }
  // mở BÀN ĐIỀU KHIỂN (từ đó mở màn LED, hoặc mở game một màn hình) — --open game: mở thẳng game
  if (OPEN) openBrowser(`http://localhost:${PORT}/${opt("open", "1") === "game" ? "" : "control"}`);
});

function printBanner() {
  console.log("");
  console.log(`  PUNCH CALM ${VERSION} — MÁY CHỦ CỤC BỘ ĐANG CHẠY (không cần Internet)`);
  console.log(`  ► Chơi trên máy này:        http://localhost:${PORT}/`);
  for (const ip of ips) {
    if (tls) console.log(`  ► Điện thoại / iPad / LED: https://${ip}:${HTTPS_PORT}/`);
    console.log(`  ► Hướng dẫn kết nối:       http://${ip}:${PORT}/ket-noi`);
  }
  console.log(`  ► Bàn điều khiển (laptop):  http://localhost:${PORT}/control   ·  Màn LED: http://localhost:${PORT}/display`);
  console.log(`    Mã PIN — Điều khiển: ${PINS.operator} · Trọng tài: ${PINS.referee} · Quản trị: ${PINS.admin}  (chỉ người phụ trách được biết)`);
  if (!ips.length) console.log("  ⚠ Chưa có mạng LAN — chỉ chơi được trên máy này. Cắm dây LAN / bật Wi-Fi rồi khởi động lại.");
  if (!DIR) console.log("  (không phục vụ tệp game — chỉ điều phối; thêm --dir <thư mục app>)");
  console.log("  Giữ cửa sổ này MỞ trong suốt sự kiện. Đóng cửa sổ = dừng máy chủ.");
  console.log("");
}

// IP thay đổi (đổi Wi-Fi / router cấp lại) → cấp lại chứng chỉ & báo
setInterval(() => {
  const now = lanIPs();
  if (now.join() === ips.join()) return;
  log(`[mạng] địa chỉ LAN đổi: ${ips.join(", ") || "—"} → ${now.join(", ") || "—"}`);
  ips = now;
  if (!NO_HTTPS && !opt("cert")) startHttps();
  printBanner();
}, 10_000).unref();

function openBrowser(u) {
  const cmd = process.platform === "win32" ? `start "" "${u}"` : process.platform === "darwin" ? `open "${u}"` : `xdg-open "${u}"`;
  import("node:child_process").then((cp) => cp.exec(cmd, () => {}));
}

// ---------------------------------------------------------------- tắt an toàn / lỗi bất ngờ không làm sập máy chủ
function shutdown(sig) {
  log(`[arena] dừng (${sig}) — lưu dữ liệu…`);
  store.writeAtomicSync("rooms.json", JSON.stringify(arena.dump()));
  store.writeAtomicSync("show.json", JSON.stringify(show.dump()));
  store.drainSync();
  for (const f of ["server.pid", "control.key"])
    try {
      fs.unlinkSync(path.join(DATA, f));
    } catch {
      /* bỏ qua */
    }
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGBREAK", () => shutdown("SIGBREAK")); // Windows: đóng cửa sổ / Ctrl+Break
process.on("uncaughtException", (e) => log("[arena] lỗi bất ngờ (máy chủ vẫn chạy):", e?.stack || e));
process.on("unhandledRejection", (e) => log("[arena] lỗi bất ngờ (máy chủ vẫn chạy):", e));
