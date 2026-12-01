// MP-W: máy chủ điều phối thật (tiến trình riêng, WebSocket thật qua TCP) — 4 máy khách cùng một phòng.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 18780 + Math.floor(Math.random() * 500);
let srv;
const data = fs.mkdtempSync(path.join(os.tmpdir(), "arena-"));
const appDir = fs.mkdtempSync(path.join(os.tmpdir(), "arena-app-"));
fs.writeFileSync(path.join(appDir, "index.html"), "<h1>APP</h1>");
fs.writeFileSync(path.join(data, "secret.txt"), "SECRET");
test.before(async () => {
  srv = spawn(process.execPath, ["server/arena-server.mjs", "--port", String(PORT), "--https-port", String(PORT + 1000), "--data", data, "--dir", appDir], { env: { ...process.env, ARENA_ADMIN_KEY: "admin-test-key-123" }, stdio: ["ignore", "pipe", "pipe"] });
  srv.stderr.on("data", () => {});
  /*, */
  await new Promise((res, rej) => {
    srv.stdout.on("data", (d) => String(d).includes("ĐANG CHẠY") && res());
    srv.on("exit", (c) => rej(new Error("exit " + c)));
    setTimeout(() => rej(new Error("timeout")), 5000);
  });
});
test.after(() => srv?.kill());

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/arena/ws`);
  const box = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    box.push(m);
    for (const w of [...waiters]) if (w.f(m)) (waiters.splice(waiters.indexOf(w), 1), w.res(m));
  };
  const opened = new Promise((r) => (ws.onopen = r));
  return {
    ws,
    box,
    opened,
    send: (m) => ws.send(JSON.stringify(m)),
    wait: (f, ms = 4000) =>
      new Promise((res, rej) => {
        const hit = box.find(f);
        if (hit) return res(hit);
        waiters.push({ f, res });
        setTimeout(() => rej(new Error("timeout waiting")), ms);
      }),
  };
}

test("MP-W1: 4 máy khách qua WebSocket thật: tạo phòng 2 vs 2, Sẵn sàng, trận theo giờ máy chủ, điểm trực tiếp, kết quả + CSV", async () => {
  const cs = [client(), client(), client(), client()];
  await Promise.all(cs.map((c) => c.opened));
  cs[0].send({ t: "hello", name: "Lan", create: { name: "Arena WS", settings: { format: "team", maxPlayers: 4, teamCount: 2, durationS: 10 } } });
  const w0 = await cs[0].wait((m) => m.t === "welcome");
  for (const [i, c] of cs.slice(1).entries()) c.send({ t: "hello", room: w0.room.code, name: `Người ${i + 2}` });
  await Promise.all(cs.slice(1).map((c) => c.wait((m) => m.t === "welcome")));
  // đồng hồ: ping/pong
  const t0 = Date.now();
  cs[1].send({ t: "ping", c: t0 });
  const pong = await cs[1].wait((m) => m.t === "pong");
  assert.equal(pong.c, t0);
  assert.ok(Math.abs(pong.s - Date.now()) < 1000);
  cs.forEach((c) => c.send({ t: "ready", ready: true, camera: "ok" }));
  await cs[0].wait((m) => m.t === "room" && m.room.state === "READY");
  cs[0].send({ t: "host", a: "start" });
  const cd = await cs[3].wait((m) => m.t === "room" && m.room.state === "COUNTDOWN");
  const mt = cd.room.match;
  assert.ok(mt.seed > 0);
  await cs[3].wait((m) => m.t === "room" && m.room.state === "PLAYING", 9000);
  cs.forEach((c, i) => c.send({ t: "score", match: mt.id, seq: 1, score: (i + 1) * 100, hits: i + 1 }));
  const sc = await cs[2].wait((m) => m.t === "scores" && m.players.every((p) => p.score > 0));
  assert.equal(sc.teams.reduce((a, t) => a + t.score, 0), 1000);
  await cs[0].wait((m) => m.t === "room" && m.room.state === "FINISHED", 12000);
  cs.forEach((c, i) => c.send({ t: "score", match: mt.id, seq: 2, score: (i + 1) * 110, final: true }));
  const res = await cs[1].wait((m) => m.t === "room" && m.room.state === "RESULT", 8000);
  assert.deepEqual(
    res.room.result.players.map((p) => p.score),
    [440, 330, 220, 110],
  );
  const tok = w0.you.token;
  const base = `http://127.0.0.1:${PORT}`;
  const auth = { headers: { Authorization: `Bearer ${tok}` } };
  const csv = await (await fetch(`${base}/arena/api/rooms/${w0.room.code}/results.csv`, auth)).text();
  assert.ok(csv.includes("Người 4") && csv.includes("440"));
  // token trong URL KHÔNG còn được chấp nhận (rc.4)
  assert.equal((await fetch(`${base}/arena/api/rooms/${w0.room.code}/results.csv?token=${tok}`)).status, 403);
  assert.equal((await fetch(`${base}/arena/api/rooms/${w0.room.code}/results.csv`, { headers: { Authorization: "Bearer sai" } })).status, 403);
  // bảng xếp hạng: cần phiên/mã sự kiện/khoá quản trị
  assert.equal((await fetch(`${base}/arena/api/leaderboard?game=smash`)).status, 403);
  const lb = await (await fetch(`${base}/arena/api/leaderboard?game=smash&durationS=10`, auth)).json();
  assert.equal(lb.players[0].score, 440);
  const lbA = await (await fetch(`${base}/arena/api/leaderboard?game=smash`, { headers: { Authorization: "Admin admin-test-key-123" } })).json();
  assert.equal(lbA.players[0].score, 440);
  cs.forEach((c) => c.ws.close());
});

test("MP-W2: tin quá lớn → máy chủ đóng kết nối đó, máy chủ & phòng khác vẫn chạy", async () => {
  const bad = client();
  await bad.opened;
  const closed = new Promise((r) => (bad.ws.onclose = (e) => r(e.code)));
  bad.send({ t: "hello", name: "x".repeat(200_000) });
  assert.equal(await closed, 1009);
  const ok = client();
  await ok.opened;
  ok.send({ t: "hello", name: "OK", create: {} });
  await ok.wait((m) => m.t === "welcome");
  const h = await (await fetch(`http://127.0.0.1:${PORT}/arena/health`)).json();
  assert.equal(h.ok, true);
  ok.ws.close();
});

test("MP-W3 (rc.4): máy chủ cục bộ — đường dẫn an toàn, URL hỏng, kết quả cô lập giữa khách hàng, CA/HTTPS LAN", async () => {
  const base = `http://127.0.0.1:${PORT}`;
  const raw = (p) =>
    new Promise((res) => {
      const net = globalThis.process.getBuiltinModule("node:net");
      const s = net.connect(PORT, "127.0.0.1", () => s.write(`GET ${p} HTTP/1.0\r\n\r\n`));
      let b = "";
      s.on("data", (d) => (b += d));
      s.on("end", () => res(b));
    });
  for (const p of ["/../secret.txt", "/..%2f..%2fsecret.txt", "/..%5c..%5csecret.txt", "/%2e%2e/%2e%2e/etc/passwd", "/a/../../../etc/hosts.txt"]) {
    const r = await raw(p);
    assert.ok(!r.includes("SECRET") && !r.includes("root:"), p);
  }
  assert.ok((await raw("/%E0%A4%A")).startsWith("HTTP/1.1 400"));
  assert.ok((await (await fetch(`${base}/`)).text()).includes("APP"));
  // khách hàng B (phòng khác, sự kiện khác) KHÔNG xem được kết quả phòng A
  const b = client();
  await b.opened;
  b.send({ t: "hello", name: "B", create: { name: "Khach B", eventKey: "su-kien-B" } });
  const wb = await b.wait((m) => m.t === "welcome");
  const lbB = await (await fetch(`${base}/arena/api/leaderboard`, { headers: { Authorization: `Bearer ${wb.you.token}` } })).json();
  assert.equal(lbB.players.length, 0);
  const lbE = await (await fetch(`${base}/arena/api/leaderboard`, { headers: { Authorization: "EventKey su-kien-khac" } })).json();
  assert.equal(lbE.players.length, 0);
  b.ws.close();
  // CA nội bộ + HTTPS LAN: tin cậy được khi cài CA, bị chặn khi chưa cài
  const der = Buffer.from(await (await fetch(`${base}/arena/ca.crt`)).arrayBuffer());
  const crypto = globalThis.process.getBuiltinModule("node:crypto");
  const https = globalThis.process.getBuiltinModule("node:https");
  const ca = new crypto.X509Certificate(der);
  assert.ok(ca.ca);
  const get = (opts) => new Promise((res) => https.get({ host: "127.0.0.1", port: PORT + 1000, path: "/", servername: "localhost", ...opts }, (r) => res(r.statusCode)).on("error", (e) => res(e.code)));
  assert.equal(await get({ ca: ca.toString() }), 200);
  assert.notEqual(await get({}), 200);
  assert.ok((await (await fetch(`${base}/arena/ca.mobileconfig`)).text()).includes("com.apple.security.root"));
  const ni = await (await fetch(`${base}/arena/netinfo`)).json();
  assert.equal(ni.httpsPort, PORT + 1000);
  const h = await (await fetch(`${base}/arena/health`)).json();
  assert.equal(h.storage.ok, true);
});
