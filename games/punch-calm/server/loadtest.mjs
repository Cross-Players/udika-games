#!/usr/bin/env node
// KIỂM THỬ TẢI máy chủ điều phối Arena bằng CLIENT MÔ PHỎNG (không phải thiết bị camera thật).
// Mỗi client mô phỏng = 1 kết nối WebSocket thật, vào phòng, Sẵn sàng, gửi điểm 4 lần/giây như máy thật.
// Đo: độ trễ đồng bộ (gửi điểm → nhận lại bảng điểm có điểm đó), CPU/RAM máy chủ, băng thông, kết nối rớt.
//   node server/loadtest.mjs 2,4,20,50,100,300,500,1000
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const LEVELS = (process.argv[2] ?? "2,4,20,50,100").split(",").map(Number);
const PER_ROOM = Number(process.env.PER_ROOM ?? 8);
const DUR = Number(process.env.DUR ?? 15);
const PORT = 19000 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (a, p) => (a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : null);

// CPU thật trong từng giây (chênh lệch utime+stime trong /proc), không phải trung bình từ lúc khởi động như `ps`
let lastCpu = null;
function cpuOf(pid) {
  try {
    const st = fs.readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
    const ticks = Number(st[11]) + Number(st[12]);
    const now = performance.now();
    const rss = Number(fs.readFileSync(`/proc/${pid}/statm`, "utf8").split(" ")[1]) * 4096;
    let cpu = null;
    if (lastCpu && lastCpu.pid === pid) cpu = Math.round((((ticks - lastCpu.ticks) / 100) / ((now - lastCpu.now) / 1000)) * 1000) / 10;
    lastCpu = { pid, ticks, now };
    return { cpu, rssMB: Math.round(rss / 1048576) };
  } catch {
    return { cpu: null, rssMB: null };
  }
}

class Sim {
  constructor(id) {
    this.id = id;
    this.box = [];
    this.rx = 0;
    this.lat = [];
    this.sent = new Map(); // score → time
    this.closed = false;
  }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/arena/ws`);
      this.ws.onopen = res;
      this.ws.onerror = rej;
      this.ws.onclose = () => (this.closed = true);
      this.ws.onmessage = (e) => {
        this.rx += e.data.length;
        const m = JSON.parse(e.data);
        if (m.t === "welcome") this.welcome = m;
        if (m.t === "room") this.room = m.room;
        if (m.t === "scores" && this.me) {
          const p = m.players.find((x) => x.id === this.me);
          const t0 = p && this.sent.get(p.score);
          if (t0) {
            this.lat.push(performance.now() - t0);
            this.sent.delete(p.score);
          }
        }
      };
    });
  }
  send(m) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  async until(f, ms = 15000) {
    const t = Date.now();
    while (!f()) {
      if (Date.now() - t > ms) throw new Error("timeout " + this.id);
      await sleep(20);
    }
  }
}

async function level(n) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "arena-load-"));
  const srv = spawn(process.execPath, ["server/arena-server.mjs", "--port", String(PORT), "--data", data], { stdio: "ignore" });
  await sleep(700);
  const rooms = Math.ceil(n / PER_ROOM);
  const sims = [];
  const t0 = Date.now();
  let failedJoin = 0;
  for (let r = 0; r < rooms; r++) {
    const host = new Sim(`r${r}h`);
    await host.open();
    host.send({ t: "hello", name: `Host ${r}`, create: { name: `Load ${r}`, settings: { format: "ffa", maxPlayers: Math.min(16, PER_ROOM), durationS: DUR, allowTouch: true } } });
    await host.until(() => host.welcome);
    host.me = host.welcome.you.id;
    sims.push(host);
    const code = host.welcome.room.code;
    const k = Math.min(PER_ROOM, n - r * PER_ROOM);
    const joins = [];
    for (let i = 1; i < k; i++) {
      const s = new Sim(`r${r}p${i}`);
      joins.push(
        s
          .open()
          .then(() => {
            s.send({ t: "hello", room: code, name: `P${r}-${i}` });
            return s.until(() => s.welcome);
          })
          .then(() => ((s.me = s.welcome.you.id), sims.push(s)))
          .catch(() => failedJoin++),
      );
    }
    await Promise.all(joins);
  }
  const joinMs = Date.now() - t0;
  for (const s of sims) s.send({ t: "ready", ready: true, camera: "touch" });
  await sleep(600 + n);
  const hosts = sims.filter((s) => s.id.endsWith("h"));
  for (const h of hosts) h.send({ t: "host", a: "start" });
  // chờ vào PLAYING
  await Promise.all(hosts.map((h) => h.until(() => h.room?.state === "PLAYING", 20000).catch(() => null)));
  const rx0 = sims.reduce((a, s) => a + s.rx, 0);
  const cpu = [];
  const tPlay = Date.now();
  let score = 0;
  const timer = setInterval(() => {
    score++;
    for (const s of sims) {
      const sc = score * 10 + (s.id.length % 7);
      s.sent.set(sc, performance.now());
      s.send({ t: "score", match: s.room?.match?.id, seq: Date.now() * 10 + (score % 10), score: sc, hits: score });
    }
  }, 250);
  while (Date.now() - tPlay < (DUR - 2) * 1000) {
    cpu.push(cpuOf(srv.pid));
    await sleep(1000);
  }
  clearInterval(timer);
  const secs = (Date.now() - tPlay) / 1000;
  const rx1 = sims.reduce((a, s) => a + s.rx, 0);
  const lat = sims.flatMap((s) => s.lat);
  const dropped = sims.filter((s) => s.closed).length;
  await sleep((2 + 6) * 1000);
  const finished = hosts.filter((h) => ["FINISHED", "RESULT"].includes(h.room?.state)).length;
  for (const s of sims) s.ws.close();
  srv.kill();
  const c = cpu.filter((x) => x.cpu != null);
  return {
    clients: n,
    rooms,
    connected: sims.length,
    failedJoin,
    joinAllMs: joinMs,
    syncLatencyMs: { p50: Math.round(pct(lat, 0.5)), p95: Math.round(pct(lat, 0.95)), p99: Math.round(pct(lat, 0.99)), samples: lat.length },
    serverCpuPct: { avg: Math.round(c.reduce((a, x) => a + x.cpu, 0) / Math.max(1, c.length)), max: Math.max(...c.map((x) => x.cpu)) },
    serverRssMB: Math.max(...c.map((x) => x.rssMB)),
    downKBpsPerClient: Math.round(((rx1 - rx0) / secs / Math.max(1, sims.length) / 1024) * 10) / 10,
    droppedConnections: dropped,
    roomsFinished: `${finished}/${rooms}`,
  };
}

const out = [];
console.log(`# Kiểm thử tải — CLIENT MÔ PHỎNG (Node WebSocket), ${PER_ROOM} người/phòng, trận ${DUR}s, gửi điểm 4 lần/giây/client. Máy: ${os.cpus().length} CPU, ${Math.round(os.totalmem() / 2 ** 30)} GB RAM`);
for (const n of LEVELS) {
  try {
    const r = await level(n);
    out.push(r);
    console.log(JSON.stringify(r));
  } catch (e) {
    console.log(JSON.stringify({ clients: n, error: String(e) }));
  }
}
fs.writeFileSync("arena-loadtest.json", JSON.stringify(out, null, 1));
