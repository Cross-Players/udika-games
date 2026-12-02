// PUNCH CALM — SHOW CONTROL (điều khiển chương trình sự kiện, hai màn hình) — chạy trong máy chủ cục bộ, KHÔNG cần Internet.
//
// Nguồn trạng thái chuẩn DUY NHẤT nằm ở đây:
//   DraftState      (PREVIEW)  — bản nháp im lặng: chọn cảnh, sửa tên đội, logo, KV…  → CHỈ gửi cho bàn điều khiển
//   ProgramState    (PROGRAM)  — nội dung đang phát trên LED; chỉ đổi khi TAKE (nguyên tử)
//   DisplayFlags               — giữ hình (freeze), blackout — chỉ ảnh hưởng LED, không dừng trận
//   AudioState                 — nguồn âm thanh sân khấu duy nhất, âm lượng từng nhóm, tắt tiếng khẩn cấp
//   MatchState / PlayerState   — Arena (server/arena.mjs) hoặc ván SOLO trên LED (stage); TAKE không bao giờ reset trận
// Màn LED (DISPLAY) KHÔNG BAO GIỜ nhận DraftState → thao tác chuẩn bị không thể lọt lên LED trước khi TAKE.
//
// Mỗi lệnh: { id (commandId), op, args, baseRev? } → ACK { ok:true, rev } / NACK { ok:false, code }.
//   • id trùng → trả lại đúng kết quả cũ, KHÔNG thực thi lần hai (chống bấm đúp / gửi lại khi mạng chập chờn)
//   • baseRev / draftRev lệch → NACK "stale" (không ghi đè thao tác của người khác, không TAKE nhầm bản nháp)
//   • quyền kiểm tra Ở MÁY CHỦ theo vai trò; lệnh thay đổi chương trình cần GIỮ QUYỀN ĐIỀU KHIỂN (lease 30 s, tự gia hạn)
// Nhật ký thao tác: data/show-audit.jsonl (không ghi mã PIN / phiên).
import crypto from "node:crypto";

export const SCENES = ["standby", "welcome", "kv", "video", "guide", "lobby", "teams", "countdown", "gameplay", "leaderboard", "result", "honor", "break", "end"];
export const ROLES = ["admin", "operator", "referee", "display"];
const GAMES = ["clown", "bag", "rush", "smash", "boss", "hunt", "dodge"];
const ASPECTS = ["auto", "16:9", "16:10", "4:3", "21:9", "32:9", "custom"];
export const SHOW_LIMITS = { leaseMs: 30_000, endConfirmMs: 10_000, dedupe: 400, msgPerSec: 40, maxThumb: 90_000, maxText: 120 };

// vai trò → nhóm lệnh được phép
const CAN = {
  admin: new Set(["*"]),
  operator: new Set(["claim", "release", "takeover", "ping", "draft", "take", "display", "audio", "layout", "bind", "match", "stage", "media"]),
  referee: new Set(["ping", "result"]),
  display: new Set(["ping", "report"]),
};
const groupOf = (op) => op.split(".")[0];
// nhóm lệnh làm thay đổi chương trình → bắt buộc giữ quyền điều khiển
const NEEDS_LEASE = new Set(["draft", "take", "display", "audio", "layout", "bind", "match", "stage"]);

const str = (v, n = SHOW_LIMITS.maxText) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const color = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : d);
const mediaId = (v) => (/^[a-f0-9]{16,64}\.(png|jpg|jpeg|webp|mp4|webm|mp3|m4a|ogg|wav)$/i.test(String(v ?? "")) ? String(v) : "");
const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
const clone = (o) => JSON.parse(JSON.stringify(o));

export function defaultParams() {
  return {
    lang: "vi",
    title: "PUNCH CALM",
    subtitle: "",
    message: "",
    logo: "",
    kv: "",
    video: "",
    videoLoop: true,
    bgm: "",
    game: "smash",
    durationS: 60,
    difficulty: "auto",
    playerName: "",
    countdownS: 10,
    mode: "arena", // arena | solo
    teams: [
      { name: "Đội Xanh", color: "#2f6fd6", logo: "" },
      { name: "Đội Đỏ", color: "#d23a55", logo: "" },
    ],
    showQr: true,
    honorTop: 3,
  };
}
/** làm sạch tham số cảnh (mọi đầu vào từ mạng đều coi là không tin cậy) */
export function cleanParams(raw, prev = defaultParams()) {
  const p = { ...prev };
  const r = raw && typeof raw === "object" ? raw : {};
  if ("lang" in r) p.lang = r.lang === "en" ? "en" : "vi";
  for (const k of ["title", "subtitle", "message", "playerName"]) if (k in r) p[k] = str(r[k], k === "message" ? 240 : 80);
  for (const k of ["logo", "kv", "video", "bgm"]) if (k in r) p[k] = mediaId(r[k]);
  if ("videoLoop" in r) p.videoLoop = !!r.videoLoop;
  if ("game" in r && GAMES.includes(r.game)) p.game = r.game;
  if ("durationS" in r) p.durationS = Math.round(num(r.durationS, 10, 600, 60));
  if ("difficulty" in r && ["auto", "easy", "medium", "hard"].includes(r.difficulty)) p.difficulty = r.difficulty;
  if ("countdownS" in r) p.countdownS = Math.round(num(r.countdownS, 3, 600, 10));
  if ("mode" in r) p.mode = r.mode === "solo" ? "solo" : "arena";
  if ("showQr" in r) p.showQr = !!r.showQr;
  if ("honorTop" in r) p.honorTop = Math.round(num(r.honorTop, 1, 10, 3));
  if (Array.isArray(r.teams)) p.teams = r.teams.slice(0, 8).map((t, i) => ({ name: str(t?.name, 40) || `Team ${i + 1}`, color: color(t?.color, "#888888"), logo: mediaId(t?.logo) }));
  return p;
}
export function cleanLayout(raw, prev) {
  const l = { ...prev };
  const r = raw && typeof raw === "object" ? raw : {};
  if (ASPECTS.includes(r.aspect)) l.aspect = r.aspect;
  if (r.custom) l.custom = { w: Math.round(num(r.custom.w, 320, 15360, 1920)), h: Math.round(num(r.custom.h, 180, 8640, 1080)) };
  if (r.safe) l.safe = { t: num(r.safe.t, 0, 20, 3), r: num(r.safe.r, 0, 20, 3), b: num(r.safe.b, 0, 20, 3), l: num(r.safe.l, 0, 20, 3) };
  if ("gameAspect" in r) l.gameAspect = ["fill", "16:9", "4:3"].includes(r.gameAspect) ? r.gameAspect : "16:9";
  if ("scale" in r) l.scale = num(r.scale, 0.6, 1.6, 1);
  if ("thumbs" in r) l.thumbs = !!r.thumbs;
  return l;
}

/** dữ liệu trận cho LED: bỏ cờ bất thường, camera, mã nội bộ — chỉ tên, điểm, hạng, đội */
/** trạng thái ván SOLO đang diễn ra (cần giữ khi LED gặp sự cố) */
const LIVE_SOLO = new Set(["playing", "paused", "countdown", "recovering"]);

export function publicLive(live) {
  const strip = (x) => ({ id: x.id, name: x.name, score: x.score, rank: x.rank ?? null, team: x.team ?? null, color: x.color, connected: x.connected, members: x.members, status: x.status === "ok" ? undefined : x.status });
  const sd = (s) => (s ? { ...s, players: (s.players ?? []).map(strip), teams: (s.teams ?? []).map(strip) } : s);
  const a = live.arena ? { ...live.arena, standings: sd(live.arena.standings), result: live.arena.result ? { ...sd(live.arena.result), confirmed: live.arena.result.confirmed } : null } : null;
  const solo = live.solo ? { ...live.solo, camera: undefined } : null;
  return { arena: a, solo, soloBoard: live.soloBoard };
}

export class ShowControl {
  constructor({ now = () => Date.now(), send = () => {}, arena = null, audit = () => {}, persist = () => {}, pins = {} } = {}) {
    this.now = now;
    this.sendRaw = send;
    this.arena = arena;
    this.audit = audit;
    this.persist = persist;
    this.pins = pins; // { admin, operator, referee } — chỉ lưu trên máy chủ
    this.conns = new Map(); // connId → { role, name, clientId, rate, displayInfo, sid }
    this.done = new Map(); // commandId → kết quả (chống thực thi lặp)
    this.endPending = null; // { token, by, until, target }
    this.rev = 0;
    this.lease = null; // { connId, clientId, name, role, until }
    this.live = { solo: null, thumbs: {} };
    this.s = {
      draft: { rev: 0, scene: "welcome", p: defaultParams() },
      program: { rev: 0, scene: "standby", p: defaultParams(), takenAt: 0, takenBy: "", recovered: false },
      flags: { frozen: false, blackout: false },
      audio: { muted: false, output: "display", vol: { music: 0.6, sfx: 0.9, countdown: 0.9, honor: 0.9 }, sinkId: "" },
      layout: { aspect: "auto", custom: { w: 1920, h: 1080 }, safe: { t: 3, r: 3, b: 3, l: 3 }, gameAspect: "16:9", scale: 1, thumbs: false },
      bind: { room: "" },
      stage: { seq: 0, op: "", args: null, at: 0 },
      // bảng thành tích các ván SOLO trên LED (lưu bền — có trên cảnh Xếp hạng / Vinh danh chế độ SOLO)
      soloBoard: [],
      /** ván SOLO bị gián đoạn do LED (đóng/tải lại/mất kết nối) — chờ mở lại LED + RESUME */
      soloResume: null,
    };
  }

  // ------------------------------------------------------------ lưu / khôi phục
  dump() {
    return { v: 1, rev: this.rev, s: this.s };
  }
  restore(d) {
    if (!d || d.v !== 1 || !d.s) return;
    const s = d.s;
    this.rev = Number(d.rev) || 0;
    if (s.draft?.scene && SCENES.includes(s.draft.scene)) this.s.draft = { rev: Number(s.draft.rev) || 0, scene: s.draft.scene, p: cleanParams(s.draft.p) };
    if (s.program?.scene && SCENES.includes(s.program.scene)) {
      this.s.program = { ...this.s.program, rev: Number(s.program.rev) || 0, scene: s.program.scene, p: cleanParams(s.program.p), takenAt: Number(s.program.takenAt) || 0, takenBy: str(s.program.takenBy, 40) };
      // máy chủ khởi động lại: ván SOLO trên LED không còn → KHÔNG tự chơi tiếp trận không rõ trạng thái; LED giữ cảnh an toàn
      this.s.program.recovered = s.program.scene === "gameplay" && this.s.program.p.mode === "solo";
    }
    this.s.flags = { frozen: false, blackout: !!s.flags?.blackout }; // giữ hình không giữ qua khởi động lại (ảnh cũ không còn)
    if (s.audio) this.s.audio = { muted: !!s.audio.muted, output: s.audio.output === "off" ? "off" : "display", vol: { ...this.s.audio.vol, ...Object.fromEntries(Object.entries(s.audio.vol ?? {}).map(([k, v]) => [k, num(v, 0, 1, 0.8)])) }, sinkId: str(s.audio.sinkId, 200) };
    if (s.layout) this.s.layout = cleanLayout(s.layout, this.s.layout);
    if (s.bind?.room && /^\d{6}$/.test(s.bind.room)) this.s.bind.room = s.bind.room;
    if (Array.isArray(s.soloBoard)) this.s.soloBoard = s.soloBoard.slice(0, 300).map((x) => ({ name: str(x?.name, 40), score: Math.round(num(x?.score, 0, 1e9, 0)), game: GAMES.includes(x?.game) ? x.game : "", at: num(x?.at, 0, 1e15, 0) }));
    const r = s.soloResume;
    if (r && typeof r === "object" && GAMES.includes(r.game))
      this.s.soloResume = { roundId: str(r.roundId, 40), game: r.game, name: str(r.name, 40), timeLeftMs: Math.round(num(r.timeLeftMs, 0, 3.6e6, 0)), durationS: Math.round(num(r.durationS, 0, 3600, 0)), score: Math.round(num(r.score, 0, 1e9, 0)), hits: Math.round(num(r.hits, 0, 1e6, 0)), misses: Math.round(num(r.misses, 0, 1e6, 0)), maxCombo: Math.round(num(r.maxCombo, 0, 1e6, 0)), at: num(r.at, 0, 1e15, 0) };
    this.s.stageInput = s.stageInput === "touch" ? "touch" : "camera";
    // lệnh stage cũ không được chạy lại sau khởi động lại
    this.s.stage = { seq: Number(s.stage?.seq) || 0, op: "", args: null, at: 0 };
  }

  // ------------------------------------------------------------ kết nối
  connect(connId) {
    this.conns.set(connId, { role: null, rate: { t: 0, n: 0 } });
  }
  disconnect(connId) {
    const c = this.conns.get(connId);
    this.conns.delete(connId);
    if (c?.role === "display") {
      delete this.live.thumbs[connId];
      // cửa sổ LED đóng / tải lại / mất kết nối GIỮA ván SOLO → GIỮ ván (điểm, đồng hồ, cú trúng) để khôi phục khi mở lại LED
      const so = this.live.solo;
      if (so && so.conn === connId && LIVE_SOLO.has(so.state) && so.roundId) {
        this.s.soloResume = { roundId: so.roundId, game: so.game, name: so.name, timeLeftMs: so.timeLeftMs, durationS: so.durationS, score: so.score, hits: so.hits, misses: so.misses, maxCombo: so.maxCombo, at: this.now() };
        this.live.solo = { ...so, state: "interrupted" };
        this.audit({ at: new Date(this.now()).toISOString(), kind: "solo_interrupted", score: so.score, timeLeftMs: so.timeLeftMs });
        this.rev++;
        this.persist(this.dump());
        return this.push();
      }
      this.pushControls();
    }
    // quyền điều khiển KHÔNG mất ngay khi rớt mạng (lease hết hạn sau 30 s) — để kỹ thuật viên kết nối lại giữ quyền
  }
  send(connId, msg) {
    this.sendRaw(connId, msg);
  }
  /** xác thực vai trò bằng PIN (so sánh thời gian hằng) */
  authed(role, pin) {
    if (role === "display") return true; // màn hình chỉ đọc chương trình công khai
    const want = this.pins[role];
    if (!want) return false;
    const a = Buffer.from(String(pin ?? ""));
    const b = Buffer.from(String(want));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  handle(connId, text) {
    const c = this.conns.get(connId);
    if (!c) return false;
    const now = this.now();
    if (now - c.rate.t > 1000) c.rate = { t: now, n: 0 };
    if (++c.rate.n > SHOW_LIMITS.msgPerSec) return c.rate.n < SHOW_LIMITS.msgPerSec * 3; // quá nhanh: bỏ qua, quá nhiều → đóng
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return true;
    }
    if (!msg || typeof msg !== "object") return true;
    if (msg.t === "hello") return this.hello(connId, c, msg), true;
    if (msg.t === "ping") return this.send(connId, { t: "pong", s: now }), true; // nhịp tim: máy khách tự phát hiện kết nối "treo"
    if (!c.role) return this.send(connId, { t: "nack", id: msg.id ?? null, code: "not_authenticated" }), true;
    if (msg.t === "snapshot") return this.sendSnapshot(connId, c), true;
    if (msg.t === "cmd") return this.command(connId, c, msg), true;
    return true;
  }
  hello(connId, c, msg) {
    const role = ROLES.includes(msg.role) ? msg.role : null;
    if (!role || !this.authed(role, msg.pin)) {
      this.audit({ at: new Date(this.now()).toISOString(), kind: "auth_fail", role: String(msg.role).slice(0, 20) });
      return this.send(connId, { t: "denied", code: "bad_pin" });
    }
    c.role = role;
    c.name = str(msg.name, 40) || role.toUpperCase();
    c.clientId = str(msg.clientId, 64) || `c${connId}`;
    this.send(connId, { t: "welcome", role, clientId: c.clientId, s: this.now() });
    this.sendSnapshot(connId, c);
    if (role === "display") this.pushControls();
  }

  // ------------------------------------------------------------ trạng thái gửi đi
  /** ảnh chụp cho LED: KHÔNG có draft, không có danh sách thiết bị, không có nhật ký */
  displayView() {
    return { rev: this.rev, program: this.s.program, flags: this.s.flags, audio: this.s.audio, layout: this.s.layout, stage: this.s.stage, stageInput: this.s.stageInput ?? "camera", soloResume: this.s.soloResume ?? null, live: publicLive(this.liveData()), s: this.now() };
  }
  controlView() {
    const displays = [...this.conns.entries()].filter(([, c]) => c.role === "display").map(([id, c]) => ({ id, name: c.name, info: c.displayInfo ?? null, thumb: this.live.thumbs[id] ?? null }));
    return {
      rev: this.rev,
      draft: this.s.draft,
      program: this.s.program,
      flags: this.s.flags,
      audio: this.s.audio,
      layout: this.s.layout,
      bind: this.s.bind,
      stage: this.s.stage,
      soloResume: this.s.soloResume ?? null,
      lease: this.lease && this.lease.until > this.now() ? { clientId: this.lease.clientId, name: this.lease.name, role: this.lease.role, until: this.lease.until } : null,
      displays,
      live: this.liveData(),
      rooms: this.arena ? [...this.arena.rooms.values()].map((r) => ({ code: r.code, name: r.name, state: r.state, players: [...r.members.values()].filter((m) => m.role === "player").length, format: r.settings.format, game: r.settings.game })) : [],
      s: this.now(),
    };
  }
  /** dữ liệu trận ĐANG CHẠY (tự cập nhật trên LED, không cần TAKE): Arena đã gắn + ván SOLO trên LED */
  liveData() {
    let arena = null;
    const r = this.s.bind.room && this.arena?.rooms.get(this.s.bind.room);
    if (r) {
      const mt = r.match;
      const st = mt ? this.arena.standings(r) : null;
      arena = {
        code: r.code,
        name: r.name,
        state: r.state,
        settings: { game: r.settings.game, format: r.settings.format, durationS: r.settings.durationS, teams: r.settings.teams, eventName: r.settings.eventName },
        logoRev: r.logo ? r.logoRev ?? 1 : 0,
        players: [...r.members.values()].filter((m) => m.role === "player").map((m) => ({ id: m.id, name: m.name, team: m.team, ready: m.ready, connected: m.connected })),
        match: mt ? { id: mt.id, startAt: mt.startAt, endAt: mt.endAt, pausedAt: mt.pausedAt, resumeAt: mt.resumeAt } : null,
        standings: st,
        // kết quả: CHỈ trường cần hiển thị + trạng thái xác nhận của trọng tài
        result: r.result ? { confirmed: !!r.result.confirmed, players: r.result.players, teams: r.result.teams, format: r.result.format, matchId: r.result.matchId } : null,
      };
    }
    return { arena, solo: this.live.solo, soloBoard: this.s.soloBoard.slice(0, 60) };
  }
  sendSnapshot(connId, c) {
    this.send(connId, { t: "state", full: true, ...(c.role === "display" ? this.displayView() : this.controlView()) });
  }
  /** phát trạng thái mới: LED nhận bản LED, bàn điều khiển nhận bản đầy đủ */
  push() {
    const dv = this.displayView();
    const cv = this.controlView();
    for (const [id, c] of this.conns) {
      if (!c.role) continue;
      this.send(id, { t: "state", full: true, ...(c.role === "display" ? dv : cv) });
    }
  }
  pushControls() {
    const cv = this.controlView();
    for (const [id, c] of this.conns) if (c.role && c.role !== "display") this.send(id, { t: "state", full: true, ...cv });
  }
  /** gọi định kỳ (4 Hz) — đẩy điểm/đồng hồ trận đang gắn khi có thay đổi */
  tickLive() {
    // tình trạng màn LED (kích thước, toàn màn hình, âm thanh, FPS, đổi màn hình…) → bàn điều khiển
    const dsig = JSON.stringify([...this.conns.values()].filter((c) => c.role === "display").map((c) => (c.displayInfo ? { ...c.displayInfo, at: 0, fps: Math.round(c.displayInfo.fps / 5) } : null)));
    if (dsig !== this.dispSig) {
      this.dispSig = dsig;
      this.pushControls();
    }
    const sig = JSON.stringify(this.liveData());
    if (sig === this.liveSig) return;
    this.liveSig = sig;
    const live = JSON.parse(sig);
    const pub = publicLive(live);
    for (const [id, c] of this.conns) if (c.role) this.send(id, { t: "live", live: c.role === "display" ? pub : live, rev: this.rev, s: this.now() });
  }

  // ------------------------------------------------------------ lệnh
  command(connId, c, msg) {
    const id = str(msg.id, 64);
    if (!id) return this.send(connId, { t: "nack", id: null, code: "no_command_id" });
    const key = `${c.clientId}:${id}`;
    if (this.done.has(key)) return this.send(connId, { ...this.done.get(key), dup: true }); // lệnh trùng → kết quả cũ, không chạy lại
    const op = str(msg.op, 40);
    let res;
    try {
      res = this.exec(connId, c, op, msg.args && typeof msg.args === "object" ? msg.args : {}, msg);
    } catch (e) {
      res = { ok: false, code: "server_error" };
      this.audit({ at: new Date(this.now()).toISOString(), kind: "show_error", op, err: String(e?.message ?? e).slice(0, 200) });
    }
    if (res.changed) this.rev++;
    const { changed, controlsOnly, ...pub } = res;
    const reply = { t: res.ok ? "ack" : "nack", id, op, rev: this.rev, ...pub };
    if (op !== "report" && op !== "ping") this.done.set(key, reply);
    if (this.done.size > SHOW_LIMITS.dedupe) this.done.delete(this.done.keys().next().value);
    if (op !== "ping" && op !== "report")
      this.audit({ at: new Date(this.now()).toISOString(), kind: "show_cmd", by: c.name, role: c.role, op, ok: !!res.ok, code: res.code ?? null, rev: this.rev });
    if (op !== "report") this.send(connId, reply);
    if (changed) {
      this.persist(this.dump());
      this.push();
    } else if (controlsOnly) this.pushControls();
  }

  hasLease(c) {
    return this.lease && this.lease.until > this.now() && this.lease.clientId === c.clientId;
  }
  renew(c) {
    if (this.hasLease(c)) this.lease.until = this.now() + SHOW_LIMITS.leaseMs;
  }

  exec(connId, c, op, a, msg) {
    const g = groupOf(op);
    const allowed = CAN[c.role];
    if (!allowed.has("*") && !allowed.has(g) && !allowed.has(op)) return { ok: false, code: "forbidden" };
    if (NEEDS_LEASE.has(g) && !this.hasLease(c)) return { ok: false, code: this.lease && this.lease.until > this.now() ? "lease_held" : "no_lease", holder: this.lease?.until > this.now() ? this.lease.name : null };
    if (NEEDS_LEASE.has(g)) this.renew(c);
    const now = this.now();
    const S = this.s;
    switch (op) {
      // ---- quyền điều khiển (một người tại một thời điểm)
      case "claim":
        if (this.lease && this.lease.until > now && this.lease.clientId !== c.clientId) return { ok: false, code: "lease_held", holder: this.lease.name };
        this.lease = { clientId: c.clientId, name: c.name, role: c.role, until: now + SHOW_LIMITS.leaseMs };
        return { ok: true, controlsOnly: true, leaseUntil: this.lease.until };
      case "release":
        if (this.hasLease(c)) this.lease = null;
        return { ok: true, controlsOnly: true };
      case "takeover":
        // ADMIN giành quyền bất kỳ lúc nào; OPERATOR chỉ khi quyền cũ đã hết hạn (không giật quyền giữa chừng)
        if (c.role !== "admin" && this.lease && this.lease.until > now && this.lease.clientId !== c.clientId) return { ok: false, code: "lease_held", holder: this.lease.name };
        this.lease = { clientId: c.clientId, name: c.name, role: c.role, until: now + SHOW_LIMITS.leaseMs };
        return { ok: true, controlsOnly: true };
      case "ping":
        this.renew(c);
        return { ok: true, leaseUntil: this.hasLease(c) ? this.lease.until : 0 };

      // ---- PREVIEW (bản nháp) — không bao giờ tới LED
      case "draft.set": {
        if (a.baseRev !== undefined && Number(a.baseRev) !== S.draft.rev) return { ok: false, code: "stale", draftRev: S.draft.rev };
        const scene = a.scene !== undefined ? (SCENES.includes(a.scene) ? a.scene : null) : S.draft.scene;
        if (!scene) return { ok: false, code: "bad_scene" };
        S.draft = { rev: S.draft.rev + 1, scene, p: cleanParams(a.p, S.draft.p) };
        return { ok: true, changed: true, draftRev: S.draft.rev };
      }
      case "draft.fromProgram":
        S.draft = { rev: S.draft.rev + 1, scene: S.program.scene, p: clone(S.program.p) };
        return { ok: true, changed: true, draftRev: S.draft.rev };

      // ---- TAKE: công bố bản nháp ĐÃ XÁC NHẬN (đúng revision người điều khiển đang nhìn), nguyên tử
      case "take": {
        const want = Number(a.draftRev);
        if (!Number.isInteger(want) || want !== S.draft.rev) return { ok: false, code: "stale", draftRev: S.draft.rev };
        if (S.program.fromDraftRev === want && S.program.scene === S.draft.scene) return { ok: true, noop: true }; // TAKE lặp: không phát lại
        const p = clone(S.draft.p);
        if (S.draft.scene === "honor" && p.mode === "arena") {
          // VINH DANH chỉ với kết quả trọng tài đã xác nhận
          const r = S.bind.room && this.arena?.rooms.get(S.bind.room);
          if (!r?.result?.confirmed) return { ok: false, code: "result_unconfirmed" };
        }
        S.program = { rev: S.program.rev + 1, scene: S.draft.scene, p, takenAt: now, takenBy: c.name, fromDraftRev: want, recovered: false };
        // cảnh gameplay SOLO: NẠP ván trên LED (chuẩn bị trò + camera chờ) — KHÔNG bắt đầu; bắt đầu bằng START
        if (S.program.scene === "gameplay" && p.mode === "solo" && !LIVE_SOLO.has(this.live.solo?.state)) this.stageCmd("load", {});
        return { ok: true, changed: true };
      }

      // ---- LED: giữ hình / blackout / mở lại
      case "display.freeze":
        if (S.flags.frozen === !!a.on) return { ok: true, noop: true };
        S.flags = { ...S.flags, frozen: !!a.on, frozenAt: a.on ? now : 0 };
        return { ok: true, changed: true };
      case "display.blackout":
        if (S.flags.blackout === !!a.on) return { ok: true, noop: true };
        S.flags = { ...S.flags, blackout: !!a.on };
        return { ok: true, changed: true };
      case "display.reload":
        // tải lại cửa sổ LED (không reset trận — trận chạy trên máy chủ / ván SOLO được giữ bởi cửa sổ… nên chỉ cho khi không có ván SOLO đang chạy)
        S.stage = { seq: S.stage.seq + 1, op: "reload", args: null, at: now };
        return { ok: true, changed: true };

      // ---- âm thanh sân khấu
      case "audio.set": {
        const au = { ...S.audio, vol: { ...S.audio.vol } };
        if ("muted" in a) au.muted = !!a.muted;
        if ("output" in a) au.output = a.output === "off" ? "off" : "display";
        if (a.vol && typeof a.vol === "object") for (const k of Object.keys(au.vol)) if (k in a.vol) au.vol[k] = num(a.vol[k], 0, 1, au.vol[k]);
        if ("sinkId" in a) au.sinkId = str(a.sinkId, 200);
        S.audio = au;
        return { ok: true, changed: true };
      }
      case "audio.players": {
        // loa sân khấu: tắt tiếng game trên máy người chơi của phòng Arena đang gắn
        if (!S.bind.room) return { ok: false, code: "no_room_bound" };
        const r = this.arena.setMuteDevices(S.bind.room, !!a.on);
        if (!r.ok) return r;
        S.audio = { ...S.audio, playersMuted: !!a.on };
        return { ok: true, changed: true };
      }
      case "layout.set":
        S.layout = cleanLayout(a, S.layout);
        return { ok: true, changed: true };
      case "bind.room": {
        const code = str(a.room, 6);
        if (code && !this.arena?.rooms.has(code)) return { ok: false, code: "no_such_room" };
        S.bind = { room: code };
        return { ok: true, changed: true };
      }

      // ---- TRẬN: Arena đã gắn hoặc ván SOLO trên LED
      case "match.start":
      case "match.pause":
      case "match.resume":
      case "match.cancel": {
        const act = op.split(".")[1];
        if (a.target === "solo") return this.stageCmd(act === "cancel" ? "abort" : act, a);
        if (!S.bind.room) return { ok: false, code: "no_room_bound" };
        const r = this.arena.staffAction(S.bind.room, act, `show:${c.name}`, { force: !!a.force });
        return r.ok ? { ok: true, changed: true } : r;
      }
      case "match.end": {
        // END hai bước, máy chủ kiểm: lần 1 nhận mã xác nhận (10 s), lần 2 gửi đúng mã mới thực hiện
        const target = a.target === "solo" ? "solo" : `room:${S.bind.room}`;
        if (!a.confirm) {
          const token = crypto.randomBytes(6).toString("hex");
          this.endPending = { token, clientId: c.clientId, until: now + SHOW_LIMITS.endConfirmMs, target };
          return { ok: true, needConfirm: true, token };
        }
        const pe = this.endPending;
        if (!pe || pe.token !== a.confirm || pe.clientId !== c.clientId || pe.until < now || pe.target !== target) return { ok: false, code: "confirm_expired" };
        this.endPending = null;
        if (target === "solo") return this.stageCmd("end", a);
        if (!S.bind.room) return { ok: false, code: "no_room_bound" };
        const r = this.arena.staffAction(S.bind.room, "end", `show:${c.name}`);
        return r.ok ? { ok: true, changed: true } : r;
      }
      case "stage.load":
        // nạp ván SOLO trên LED (chưa bắt đầu): trò / thời lượng / độ khó / tên người chơi lấy từ tham số Program
        return this.stageCmd("load", a);
      case "stage.arm":
        // nhớ cách nhập đã chọn (camera / chạm) — LED mở lại / khôi phục ván dùng lại đúng cách nhập này
        S.stageInput = a.input === "touch" ? "touch" : "camera";
        return this.stageCmd("arm", { input: S.stageInput });

      // ---- TRỌNG TÀI
      case "result.confirm":
      case "result.void": {
        const room = str(a.room, 6) || S.bind.room;
        if (!room) return { ok: false, code: "no_room_bound" };
        const r = this.arena.staffAction(room, op === "result.confirm" ? "confirm" : "void", `referee:${c.name}`, { member: str(a.member, 20), on: !!a.on });
        return r.ok ? { ok: true, changed: true } : r;
      }

      // ---- báo cáo từ LED (kích thước màn, FPS, ván SOLO, ảnh nhỏ cho ô PROGRAM)
      case "report": {
        const info = a.info && typeof a.info === "object" ? a.info : {};
        c.displayInfo = {
          w: num(info.w, 0, 20000, 0),
          h: num(info.h, 0, 20000, 0),
          screenW: num(info.screenW, 0, 20000, 0),
          screenH: num(info.screenH, 0, 20000, 0),
          screenX: num(info.screenX, -40000, 40000, 0),
          screenY: num(info.screenY, -40000, 40000, 0),
          extended: !!info.extended,
          fullscreen: !!info.fullscreen,
          visible: !!info.visible,
          audioReady: !!info.audioReady,
          fps: num(info.fps, 0, 1000, 0),
          scene: SCENES.includes(info.scene) ? info.scene : "",
          programRev: num(info.programRev, 0, 1e9, 0),
          frozen: !!info.frozen,
          errors: num(info.errors, 0, 1e6, 0),
          stage: str(info.stage, 20),
          screenChanged: !!info.screenChanged,
          view: ["full", "engine", "mirror"].includes(info.view) ? info.view : "full",
          mirror: ["", "wait", "ok", "error"].includes(info.mirror) ? info.mirror : "",
          mirrorFps: num(info.mirrorFps, 0, 1000, 0),
          at: now,
        };
        if (typeof a.thumb === "string" && a.thumb.length <= SHOW_LIMITS.maxThumb && /^data:image\/(jpeg|webp);base64,/.test(a.thumb)) this.live.thumbs[connId] = a.thumb;
        if (a.solo && typeof a.solo === "object") {
          const so = a.solo;
          this.live.solo = {
            state: str(so.state, 20),
            game: GAMES.includes(so.game) ? so.game : "",
            title: str(so.title, 60),
            name: str(so.name, 40),
            score: Math.round(num(so.score, 0, 1e9, 0)),
            combo: Math.round(num(so.combo, 0, 1e6, 0)),
            timeLeftMs: Math.round(num(so.timeLeftMs, 0, 3.6e6, 0)),
            durationS: Math.round(num(so.durationS, 0, 3600, 0)),
            camera: str(so.camera, 20),
            roundId: str(so.roundId, 40),
            hits: Math.round(num(so.hits, 0, 1e6, 0)),
            misses: Math.round(num(so.misses, 0, 1e6, 0)),
            maxCombo: Math.round(num(so.maxCombo, 0, 1e6, 0)),
            conn: connId,
            final: so.final ? { score: Math.round(num(so.final.score, 0, 1e9, 0)), hits: Math.round(num(so.final.hits, 0, 1e6, 0)), maxCombo: Math.round(num(so.final.maxCombo, 0, 1e6, 0)), acc: Math.round(num(so.final.acc, 0, 100, 0)), name: str(so.final.name, 40), at: num(so.final.at, 0, 1e15, 0) } : (this.live.solo?.final ?? null),
            at: now,
          };
        } else if (a.solo === null) this.live.solo = null;
        const fin = this.live.solo?.final;
        // ván đã khôi phục chạy tiếp → bỏ điểm giữ tạm
        if (this.s.soloResume && this.live.solo && this.live.solo.roundId === this.s.soloResume.roundId && LIVE_SOLO.has(this.live.solo.state)) {
          this.s.soloResume = null;
          this.persist(this.dump());
          return { ok: true, changed: true };
        }
        if (fin && fin.at && fin.at !== this.lastFinalAt) {
          this.lastFinalAt = fin.at;
          if (!this.s.soloBoard.some((x) => x.at === fin.at)) {
            this.s.soloBoard = [{ name: fin.name || "—", score: fin.score, game: this.live.solo.game, at: fin.at }, ...this.s.soloBoard].sort((x, y) => y.score - x.score).slice(0, 300);
            return { ok: true, changed: true };
          }
        }
        return { ok: true, controlsOnly: !!a.thumb || !!a.forceControls };
      }
      default:
        return { ok: false, code: "bad_op" };
    }
  }
  /** chốt ván bị gián đoạn khi không chơi tiếp: điểm = phần đã chơi (ghi bảng thành tích như ván thường) */
  finishResume() {
    const R = this.s.soloResume;
    if (!R) return { ok: false, code: "bad_state" };
    const at = this.now();
    const fin = { score: R.score, hits: R.hits, maxCombo: R.maxCombo, acc: Math.round((R.hits / Math.max(1, R.hits + R.misses)) * 100), name: R.name, at };
    this.live.solo = { ...(this.live.solo ?? {}), state: "over", game: R.game, name: R.name, score: R.score, timeLeftMs: 0, final: fin, at };
    this.lastFinalAt = at;
    this.s.soloBoard = [{ name: R.name || "—", score: R.score, game: R.game, at }, ...this.s.soloBoard].sort((x, y) => y.score - x.score).slice(0, 300);
    this.s.soloResume = null;
    return { ok: true, changed: true };
  }
  /** lệnh cho ván SOLO chạy trong cửa sổ LED — LED thực hiện đúng MỘT lần theo seq (không chạy lại khi kết nối lại) */
  stageCmd(op, a) {
    const S = this.s;
    const solo = this.live.solo;
    const st = solo?.state ?? "none";
    const R = S.soloResume;
    // ván bị gián đoạn, LED chưa mở lại: Huỷ = bỏ ván; KẾT THÚC = chốt phần đã chơi; các lệnh khác chờ LED
    if (R && (st === "interrupted" || st === "none")) {
      if (op === "abort") {
        S.soloResume = null;
        this.live.solo = solo ? { ...solo, state: "menu" } : null;
        return { ok: true, changed: true };
      }
      if (op === "end") return this.finishResume();
      if (op !== "load") return { ok: false, code: "stage_offline" };
    }
    if (op === "resume" && st === "resume_ready") op = "start"; // RESUME ván đã khôi phục
    if (op === "end" && st === "resume_ready") return this.finishResume();
    if (op === "abort" && st === "resume_ready") S.soloResume = null;
    const ok = {
      load: () => !LIVE_SOLO.has(st) || "solo_running",
      arm: () => !["playing", "countdown"].includes(st) || "solo_running",
      start: () => S.program.scene === "gameplay" && S.program.p.mode === "solo" ? (["ready", "menu", "over", "armed", "resume_ready"].includes(st) || (st === "none" ? "stage_offline" : "bad_state")) : "take_gameplay_first",
      pause: () => st === "playing" || "bad_state",
      resume: () => st === "paused" || "bad_state",
      abort: () => LIVE_SOLO.has(st) || st === "resume_ready" || "bad_state",
      end: () => ["playing", "paused", "recovering"].includes(st) || "bad_state",
    }[op];
    if (!ok) return { ok: false, code: "bad_op" };
    const pre = ok();
    if (pre !== true) return { ok: false, code: pre };
    const p = S.program.p;
    // nạp ván: nếu có ván bị gián đoạn cùng trò → nạp ở chế độ KHÔI PHỤC (giữ điểm, đồng hồ; chờ RESUME)
    const resume = op === "load" && R && R.game === p.game ? R : null;
    const args = op === "load" ? { game: p.game, durationS: p.durationS, difficulty: p.difficulty, name: resume ? resume.name : p.playerName, resume } : op === "arm" ? a : null;
    S.stage = { seq: S.stage.seq + 1, op, args, at: this.now() };
    return { ok: true, changed: true };
  }
}
