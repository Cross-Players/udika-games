// PUNCH CALM ARENA — logic phòng & trận (thuần, không I/O mạng → kiểm thử được bằng node:test).
// Máy chủ CHỈ nhận dữ liệu điều phối + điểm. Không nhận video, ảnh hay landmark.
//
// Trạng thái phòng: CREATED → WAITING → READY → COUNTDOWN → PLAYING → FINISHED → RESULT (→ WAITING khi chơi trận mới)
import crypto from "node:crypto";

export const GAMES = ["clown", "bag", "rush", "smash", "boss", "hunt", "dodge"];
export const DIFFS = ["auto", "easy", "medium", "hard"];
export const FORMATS = ["duel", "ffa", "team"];
export const TEAM_SCORING = ["sum", "avg", "best"];
const TEAM_COLORS = ["#2f6fd6", "#d23a55", "#1f9d6b", "#d99a1e"];
const TEAM_NAMES = ["Blue", "Red", "Green", "Gold"];

export const LIMITS = {
  maxRooms: 200,
  maxPlayers: 16,
  maxSpectators: 40,
  nameLen: 24,
  roomNameLen: 40,
  msgPerSec: 25, // vượt → bỏ tin + cảnh báo; vượt gấp đôi → ngắt
  scorePerSec: 12,
  maxScore: 10_000_000,
  /** điểm tăng quá nhanh (điểm/giây, trung bình 3 s) → gắn cờ bất thường cho trọng tài xem (không tự huỷ) */
  anomalyPtsPerSec: 4000,
  /** người thật đấm 2 tay: ~6–8 cú/giây là rất nhanh; > 12 cú/giây trung bình cả trận → gắn cờ */
  maxHitsPerSec: 12,
  /** điểm trung bình mỗi cú trúng vượt mức này (gồm thưởng) → gắn cờ */
  maxPtsPerHit: 2500,
  /** điểm CHỐT chỉ được gửi trong 1,5 s cuối trận (lệch đồng hồ máy khách) trở đi */
  earlyFinalMs: 1500,
  countdownMs: 6000, // thời gian chuẩn bị + đếm ngược 3 s trên máy khách
  finalGraceMs: 5000, // nhận điểm CHỐT tối đa 5 s sau giờ kết thúc (mạng chậm)
  heartbeatMs: 15000,
  hostGraceMs: 30000, // chủ phòng mất kết nối quá 30 s → chuyển quyền cho người chơi đang kết nối
  idleRoomMs: 3 * 3600_000,
  challengeBytes: 48 * 1024,
  /** tin lớn nhất: thử thách + logo */
  maxMsgBytes: 160 * 1024,
};

const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const cleanText = (s, n) =>
  String(s ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const rid = (n = 12) => crypto.randomBytes(n).toString("base64url");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
/** logo doanh nghiệp / sự kiện: chỉ nhận ảnh nhỏ dạng data URL (PNG/JPEG/WebP ≤ 60 KB) — không phải ảnh người chơi */
export function cleanLogo(v) {
  if (typeof v !== "string" || v.length > 82_000) return null;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;
}
export const eventKeyHash = (k) => (k ? sha(`ek:${String(k).trim().slice(0, 60)}`) : null);
const isColor = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

export function normalizeSettings(raw, prev) {
  const s = raw && typeof raw === "object" ? raw : {};
  const p = prev ?? {};
  const format = FORMATS.includes(s.format) ? s.format : (p.format ?? "duel");
  const defMax = format === "duel" ? 2 : 4;
  let maxPlayers = clampInt(s.maxPlayers ?? p.maxPlayers ?? defMax, 2, LIMITS.maxPlayers, defMax);
  if (format === "duel") maxPlayers = 2;
  const teamCount = format === "team" ? clampInt(s.teamCount ?? p.teamCount ?? 2, 2, 4, 2) : 0;
  const tIn = Array.isArray(s.teams) ? s.teams : (p.teams ?? []);
  const teams = [];
  for (let i = 0; i < teamCount; i++) {
    const t = tIn[i] ?? {};
    teams.push({ id: `T${i + 1}`, name: cleanText(t.name, 20) || `Team ${TEAM_NAMES[i]}`, color: isColor(t.color) ? t.color : TEAM_COLORS[i] });
  }
  if (format === "team") maxPlayers = Math.max(maxPlayers, teamCount);
  return {
    game: GAMES.includes(s.game) ? s.game : (p.game ?? "smash"),
    durationS: clampInt(s.durationS ?? p.durationS ?? 60, 10, 600, 60),
    difficulty: DIFFS.includes(s.difficulty) ? s.difficulty : (p.difficulty ?? "auto"),
    format,
    maxPlayers,
    teamCount,
    teams,
    teamScoring: TEAM_SCORING.includes(s.teamScoring) ? s.teamScoring : (p.teamScoring ?? "sum"),
    assign: s.assign === "random" ? "random" : s.assign === "manual" ? "manual" : (p.assign ?? "manual"),
    allowTouch: typeof s.allowTouch === "boolean" ? s.allowTouch : (p.allowTouch ?? false),
    hostPlays: typeof s.hostPlays === "boolean" ? s.hostPlays : (p.hostPlays ?? true),
    eventName: cleanText(s.eventName ?? p.eventName, 60),
    // dùng loa sân khấu: tắt tiếng game trên máy người chơi (bàn điều khiển Show Control bật/tắt)
    muteDevices: typeof s.muteDevices === "boolean" ? s.muteDevices : (p.muteDevices ?? false),
  };
}

export class Arena {
  constructor({ now = () => Date.now(), send = () => {}, audit = () => {}, onResult = () => {}, random = Math.random } = {}) {
    this.now = now;
    this.sendRaw = send;
    this.audit = audit;
    this.onResult = onResult;
    this.random = random;
    this.rooms = new Map(); // code → room
    this.conns = new Map(); // connId → { roomCode, memberId, rate:{t,n} }
    this.dirty = false;
  }

  // ------------------------------------------------------------ tiện ích
  send(connId, msg) {
    this.sendRaw(connId, msg);
  }
  err(connId, code, msg) {
    this.send(connId, { t: "error", code, msg });
  }
  log(room, kind, data = {}) {
    this.audit({ at: new Date(this.now()).toISOString(), room: room?.code ?? null, kind, ...data });
  }
  newCode() {
    for (let i = 0; i < 200; i++) {
      // mã khó đoán (crypto) — không cho người ngoài dò mã phòng
      const c = String(crypto.randomInt(100000, 1000000));
      if (!this.rooms.has(c)) return c;
    }
    throw new Error("no code");
  }
  players(room) {
    return [...room.members.values()].filter((m) => m.role === "player");
  }
  active(room) {
    // người chơi tham gia trận hiện tại (không tính người vào muộn / bị loại / người xem)
    return this.players(room).filter((m) => !m.late);
  }

  // ------------------------------------------------------------ kết nối
  connect(connId) {
    this.conns.set(connId, { roomCode: null, memberId: null, rate: { t: 0, n: 0 }, scoreRate: { t: 0, n: 0 } });
  }
  disconnect(connId) {
    const c = this.conns.get(connId);
    this.conns.delete(connId);
    if (!c?.roomCode) return;
    const room = this.rooms.get(c.roomCode);
    const m = room?.members.get(c.memberId);
    if (!m || m.connId !== connId) return;
    m.connId = null;
    this.markLost(room, m, this.now());
    this.log(room, "disconnect", { member: m.id, name: m.name });
    this.touch(room);
  }

  /** Nhận một tin từ máy khách. Trả về false nếu nên ngắt kết nối (spam). */
  handle(connId, text) {
    const c = this.conns.get(connId);
    if (!c) return false;
    const now = this.now();
    if (now - c.rate.t > 1000) c.rate = { t: now, n: 0 };
    if (++c.rate.n > LIMITS.msgPerSec) {
      if (c.rate.n > LIMITS.msgPerSec * 2) return false;
      if (c.rate.n === LIMITS.msgPerSec + 1) this.err(connId, "rate", "Gửi quá nhanh.");
      return true;
    }
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      this.err(connId, "bad_json", "Dữ liệu không hợp lệ.");
      return true;
    }
    if (!msg || typeof msg !== "object" || typeof msg.t !== "string") return true;
    if (msg.t === "ping") {
      this.send(connId, { t: "pong", c: Number(msg.c) || 0, s: now });
      const m = this.memberOf(connId);
      if (m) this.alive(m.room, m.member, now);
      return true;
    }
    if (msg.t === "hello") return this.hello(connId, msg), true;
    const ctx = this.memberOf(connId);
    if (!ctx) return this.err(connId, "no_room", "Chưa vào phòng."), true;
    const { room, member } = ctx;
    this.alive(room, member, now);
    switch (msg.t) {
      case "ready":
        return this.ready(room, member, msg), true;
      case "score":
        return this.score(connId, room, member, msg), true;
      case "host":
        return this.hostAction(connId, room, member, msg), true;
      case "forfeit":
        return this.forfeit(room, member), true;
      case "leave":
        return this.leave(room, member), true;
      case "profile":
        return this.profile(room, member, msg), true;
      default:
        return true;
    }
  }

  alive(room, m, now) {
    m.lastSeen = now;
    if (!m.connected) {
      // máy bị đứng mạng rồi gửi lại được (không cần kết nối lại)
      this.markBack(m, now);
      this.touch(room);
    }
  }
  memberOf(connId) {
    const c = this.conns.get(connId);
    if (!c?.roomCode) return null;
    const room = this.rooms.get(c.roomCode);
    const member = room?.members.get(c.memberId);
    return room && member && member.connId === connId ? { room, member } : null;
  }

  // ------------------------------------------------------------ vào / tạo phòng
  hello(connId, msg) {
    if (this.memberOf(connId)) return this.err(connId, "already", "Đã ở trong phòng.");
    const now = this.now();
    // 1) vào lại bằng phiên cũ (tải lại trang / mất mạng) — mỗi thành viên chỉ một phiên
    if (typeof msg.token === "string" && msg.token.length >= 16) {
      for (const room of this.rooms.values())
        for (const m of room.members.values())
          if (m.tokenHash === sha(msg.token) && (!msg.room || msg.room === room.code)) {
            if (m.connId && m.connId !== connId) {
              this.send(m.connId, { t: "replaced", msg: "Tài khoản này vừa vào phòng từ thiết bị / tab khác." });
              this.conns.get(m.connId) && (this.conns.get(m.connId).roomCode = null);
            }
            this.bind(connId, room, m);
            this.markBack(m, this.now());
            this.log(room, "reconnect", { member: m.id, name: m.name });
            this.welcome(connId, room, m, msg.token);
            this.touch(room);
            return;
          }
      if (!msg.create && !msg.room) return this.err(connId, "session_gone", "Phiên cũ đã hết hạn.");
    }
    const role = msg.role === "spectator" ? "spectator" : "player";
    let room;
    let isHost = false;
    if (msg.create) {
      if (this.rooms.size >= LIMITS.maxRooms) return this.err(connId, "full_server", "Máy chủ đã đủ số phòng.");
      const settings = normalizeSettings(msg.create.settings);
      const challenge = this.cleanChallenge(msg.create.challenge, settings.game);
      room = {
        code: this.newCode(),
        id: rid(9),
        name: cleanText(msg.create.name, LIMITS.roomNameLen) || "PUNCH CALM ARENA",
        passHash: msg.create.password ? sha(`pc:${String(msg.create.password).slice(0, 40)}`) : null,
        // MÃ SỰ KIỆN (tuỳ chọn): gộp bảng xếp hạng nhiều phòng CÙNG một khách hàng / sự kiện. Chỉ lưu bản băm.
        eventKeyHash: msg.create.eventKey ? sha(`ek:${String(msg.create.eventKey).trim().slice(0, 60)}`) : null,
        logo: cleanLogo(msg.create.logo),
        settings,
        challenge,
        state: "CREATED",
        locked: false,
        hostId: null,
        members: new Map(),
        seq: 0,
        match: null,
        history: [],
        createdAt: now,
        updatedAt: now,
        nextFighter: 1,
      };
      this.rooms.set(room.code, room);
      isHost = true;
      this.log(room, "create", { name: room.name, settings });
    } else {
      const code = String(msg.room ?? "").replace(/\D/g, "");
      room = this.rooms.get(code);
      if (!room) return this.err(connId, "no_such_room", "Không tìm thấy phòng — kiểm tra lại mã phòng.");
      if (room.passHash && sha(`pc:${String(msg.password ?? "").slice(0, 40)}`) !== room.passHash) return this.err(connId, "bad_password", "Sai mật khẩu phòng.");
      if (role === "player") {
        if (room.locked) return this.err(connId, "locked", "Phòng đã khoá — không nhận thêm người chơi.");
        if (this.players(room).length >= room.settings.maxPlayers) return this.err(connId, "room_full", `Phòng đã đủ ${room.settings.maxPlayers} người chơi.`);
      } else if ([...room.members.values()].filter((m) => m.role === "spectator").length >= LIMITS.maxSpectators)
        return this.err(connId, "room_full", "Đã đủ số màn hình khán giả.");
    }
    const token = rid(18);
    const playing = isHost ? room.settings.hostPlays : role === "player";
    const m = {
      id: rid(6),
      // Fighter ID chỉ cấp cho NGƯỜI CHƠI (màn LED / khán giả không chiếm số)
      fighter: playing ? `F-${String(room.nextFighter++).padStart(2, "0")}` : role === "spectator" ? "LED" : "HOST",
      tokenHash: sha(token),
      name: this.uniqueName(room, cleanText(msg.name, LIMITS.nameLen) || (playing ? "Võ sĩ" : "Khán giả")),
      role: playing ? "player" : isHost ? "host-only" : "spectator",
      team: null,
      ready: false,
      camera: "none",
      connected: true,
      connId: null,
      lastSeen: now,
      lostAt: 0,
      late: ["COUNTDOWN", "PLAYING", "FINISHED"].includes(room.state) && playing,
      ...this.blankScore(),
      joinedAt: now,
    };
    room.members.set(m.id, m);
    if (isHost) room.hostId = m.id;
    if (m.role === "player") this.autoTeam(room, m);
    this.bind(connId, room, m);
    this.log(room, "join", { member: m.id, name: m.name, role: m.role });
    if (room.state === "CREATED" && this.players(room).length >= (room.settings.hostPlays ? 2 : 1)) room.state = "WAITING";
    this.welcome(connId, room, m, token);
    this.recompute(room);
    this.touch(room);
  }
  blankScore() {
    return { score: 0, hits: 0, combo: 0, acc: 0, seq: -1, final: false, status: "ok", flags: [], lastScoreAt: 0, samples: [], drops: 0, lostMs: 0, lostInMatch: false };
  }
  uniqueName(room, name) {
    const taken = new Set([...room.members.values()].map((m) => m.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; i < 99; i++) {
      const n = `${name.slice(0, LIMITS.nameLen - 3)} ${i}`;
      if (!taken.has(n.toLowerCase())) return n;
    }
    return `${name.slice(0, 16)} ${rid(2)}`;
  }
  bind(connId, room, m) {
    m.connId = connId;
    const c = this.conns.get(connId);
    if (c) {
      c.roomCode = room.code;
      c.memberId = m.id;
    }
  }
  welcome(connId, room, m, token) {
    this.send(connId, { t: "welcome", you: { id: m.id, token, role: m.role, host: room.hostId === m.id, fighter: m.fighter, name: m.name }, room: this.snapshot(room), challenge: room.challenge, s: this.now() });
  }
  cleanChallenge(raw, game) {
    if (!raw || typeof raw !== "object") return null;
    try {
      const txt = JSON.stringify(raw);
      if (txt.length > LIMITS.challengeBytes) return null;
      const c = JSON.parse(txt);
      if (c.mode !== game) return null;
      return c; // máy khách tự kiểm tra lại bằng validateChallenge trước khi dùng
    } catch {
      return null;
    }
  }
  autoTeam(room, m) {
    if (room.settings.format !== "team") return (m.team = null);
    const counts = new Map(room.settings.teams.map((t) => [t.id, 0]));
    for (const x of this.players(room)) if (x !== m && x.team && counts.has(x.team)) counts.set(x.team, counts.get(x.team) + 1);
    m.team = [...counts.entries()].sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  }

  // ------------------------------------------------------------ sẵn sàng / hồ sơ
  ready(room, m, msg) {
    if (m.role !== "player") return;
    if (!["WAITING", "READY", "CREATED", "RESULT"].includes(room.state)) return;
    const cam = msg.camera === "ok" ? "ok" : msg.camera === "touch" ? "touch" : "none";
    if (msg.ready && cam === "touch" && !room.settings.allowTouch)
      return this.err(m.connId, "touch_not_allowed", "Phòng này chỉ cho chơi bằng camera — hãy kiểm tra camera rồi bấm Sẵn sàng.");
    if (msg.ready && cam === "none") return this.err(m.connId, "no_camera", "Chưa kiểm tra camera.");
    m.ready = !!msg.ready;
    m.camera = cam;
    this.recompute(room);
    this.touch(room);
  }
  profile(room, m, msg) {
    if (room.state === "PLAYING" || room.state === "COUNTDOWN") return;
    const n = cleanText(msg.name, LIMITS.nameLen);
    if (n && n !== m.name) {
      m.name = "";
      m.name = this.uniqueName(room, n);
      this.touch(room);
    }
  }
  recompute(room) {
    if (!["CREATED", "WAITING", "READY"].includes(room.state)) return;
    const ps = this.players(room).filter((m) => m.connected);
    const enough = ps.length >= 2;
    room.state = enough && ps.every((m) => m.ready) ? "READY" : ps.length >= 1 && this.players(room).length >= 2 ? "WAITING" : room.state === "CREATED" ? "CREATED" : "WAITING";
  }
  warnings(room) {
    const w = [];
    const s = room.settings;
    const ps = this.players(room).filter((m) => !m.late);
    if (s.format === "team") {
      const sizes = s.teams.map((t) => ps.filter((m) => m.team === t.id).length);
      if (sizes.some((n) => n === 0)) w.push("empty_team");
      if (new Set(sizes).size > 1 && s.teamScoring === "sum") w.push("uneven_sum");
      if (ps.some((m) => !m.team)) w.push("no_team");
    }
    if (s.format === "duel" && ps.length !== 2) w.push("duel_needs_2");
    if (ps.some((m) => m.camera === "touch")) w.push("touch_players");
    return w;
  }

  // ------------------------------------------------------------ quyền chủ phòng
  hostAction(connId, room, m, msg, staff = false) {
    if (!staff && room.hostId !== m.id) return this.err(connId, "not_host", "Chỉ chủ phòng mới có quyền này.");
    const a = String(msg.a ?? "");
    const target = msg.member ? room.members.get(String(msg.member)) : null;
    const now = this.now();
    const inMatch = ["COUNTDOWN", "PLAYING", "FINISHED"].includes(room.state);
    switch (a) {
      case "settings": {
        if (inMatch) return this.err(connId, "locked_in_match", "Không đổi cấu hình khi trận đang diễn ra.");
        const before = room.settings;
        room.settings = normalizeSettings(msg.settings, room.settings);
        if (msg.challenge !== undefined || room.settings.game !== before.game) room.challenge = this.cleanChallenge(msg.challenge, room.settings.game);
        if (typeof msg.name === "string") room.name = cleanText(msg.name, LIMITS.roomNameLen) || room.name;
        if (msg.logo !== undefined) {
          room.logo = cleanLogo(msg.logo);
          room.logoRev = (room.logoRev ?? 1) + 1;
        }
        if (room.settings.format !== before.format || room.settings.teamCount !== before.teamCount) for (const p of this.players(room)) this.autoTeam(room, p);
        // đổi luật → mọi người xác nhận Sẵn sàng lại
        for (const p of this.players(room)) p.ready = false;
        this.log(room, "settings", { by: m.id, settings: room.settings });
        break;
      }
      case "team": {
        if (inMatch) return this.err(connId, "locked_in_match", "Không đổi đội giữa trận.");
        if (!target || target.role !== "player" || !room.settings.teams.some((t) => t.id === msg.team)) return;
        target.team = msg.team;
        this.log(room, "team", { by: m.id, member: target.id, team: msg.team });
        break;
      }
      case "shuffle": {
        if (inMatch || room.settings.format !== "team") return;
        const ps = this.players(room).filter((p) => !p.late);
        for (let i = ps.length - 1; i > 0; i--) {
          const j = Math.floor(this.random() * (i + 1));
          [ps[i], ps[j]] = [ps[j], ps[i]];
        }
        ps.forEach((p, i) => (p.team = room.settings.teams[i % room.settings.teams.length].id));
        this.log(room, "shuffle", { by: m.id });
        break;
      }
      case "kick": {
        if (!target || target.id === m.id) return;
        room.members.delete(target.id);
        if (target.connId) {
          this.send(target.connId, { t: "kicked", msg: "Chủ phòng đã mời bạn ra khỏi phòng." });
          const c = this.conns.get(target.connId);
          if (c) c.roomCode = null;
        }
        this.log(room, "kick", { by: m.id, member: target.id, name: target.name });
        break;
      }
      case "lock":
        room.locked = !!msg.on;
        this.log(room, "lock", { by: m.id, on: room.locked });
        break;
      case "transfer":
        if (!target || target.role === "spectator") return;
        room.hostId = target.id;
        this.log(room, "transfer", { by: m.id, to: target.id });
        break;
      case "start":
        return this.start(connId, room, m, !!msg.force);
      case "pause":
        if (room.state !== "PLAYING" || room.match.pausedAt) return;
        room.match.pausedAt = now;
        this.log(room, "pause", { by: m.id });
        break;
      case "resume":
        if (room.state !== "PLAYING" || !room.match.pausedAt) return;
        {
          // thời gian tạm dừng + 3 s đếm ngược chơi tiếp được cộng vào giờ kết thúc
          const lost = now - room.match.pausedAt + 3000;
          room.match.endAt += lost;
          room.match.resumeAt = now + 3000;
          room.match.pausedAt = 0;
          room.match.pausedMs += lost;
        }
        this.log(room, "resume", { by: m.id });
        break;
      case "end":
        if (!inMatch) return;
        this.log(room, "end_early", { by: m.id });
        room.match.endAt = Math.min(room.match.endAt, now);
        room.match.endedEarly = true;
        room.match.pausedAt = 0;
        this.tick(room, now);
        break;
      case "cancel":
        if (!inMatch) return;
        this.log(room, "cancel", { by: m.id });
        this.resetMatch(room, "cancelled");
        break;
      case "void":
        if (!target || target.role !== "player") return;
        target.status = msg.on ? "void" : target.final ? "ok" : target.status === "void" ? "ok" : target.status;
        this.log(room, "void", { by: m.id, member: target.id, on: !!msg.on });
        if (room.state === "RESULT") room.result = { ...room.result, ...this.standings(room), confirmed: false };
        break;
      case "confirm":
        if (room.state !== "RESULT" || !room.result) return;
        room.result.confirmed = true;
        room.result.confirmedAt = now;
        this.log(room, "confirm", { by: m.id });
        this.onResult(this.record(room));
        break;
      case "again":
        if (room.state !== "RESULT") return;
        this.resetMatch(room, "again");
        break;
      default:
        return;
    }
    this.recompute(room);
    this.touch(room);
  }

  /** bàn điều khiển sự kiện: tắt / bật tiếng game trên các máy người chơi của phòng (âm thanh chỉ từ loa sân khấu) */
  setMuteDevices(code, on) {
    const room = this.rooms.get(String(code ?? ""));
    if (!room) return { ok: false, code: "no_such_room" };
    room.settings = { ...room.settings, muteDevices: !!on };
    this.touch(room);
    return { ok: true };
  }

  /**
   * Điều khiển trận từ BÀN ĐIỀU KHIỂN SỰ KIỆN (Show Control) / TRỌNG TÀI — quyền đã được máy chủ Show kiểm tra.
   * Trả { ok } hoặc { ok:false, code } để Show Control trả ACK/NACK chính xác (không "thành công giả").
   */
  staffAction(code, a, by, extra = {}) {
    const room = this.rooms.get(String(code ?? ""));
    if (!room) return { ok: false, code: "no_such_room" };
    const mt = room.match;
    const st = room.state;
    const need = {
      start: () => st === "READY" || (st === "WAITING" ? "not_ready" : "bad_state"),
      pause: () => (st === "PLAYING" && !mt?.pausedAt) || "bad_state",
      resume: () => (st === "PLAYING" && !!mt?.pausedAt) || "bad_state",
      end: () => ["COUNTDOWN", "PLAYING", "FINISHED"].includes(st) || "bad_state",
      cancel: () => ["COUNTDOWN", "PLAYING", "FINISHED"].includes(st) || "bad_state",
      confirm: () => (st === "RESULT" && !!room.result && !room.result.confirmed) || (room.result?.confirmed ? "already" : "bad_state"),
      void: () => (st === "RESULT" && room.members.get(String(extra.member))?.role === "player") || "bad_state",
      again: () => st === "RESULT" || "bad_state",
    }[a];
    if (!need) return { ok: false, code: "bad_action" };
    const pre = need();
    if (pre !== true) return { ok: false, code: pre };
    let err = null;
    const saved = this.err;
    this.err = (_c, ec) => {
      err = ec;
    };
    try {
      this.hostAction(null, room, { id: `staff:${String(by).slice(0, 40)}` }, { ...extra, a }, true);
    } finally {
      this.err = saved;
    }
    return err ? { ok: false, code: err } : { ok: true, state: room.state };
  }

  start(connId, room, host, force) {
    if (room.state !== "READY") {
      const ps = this.players(room).filter((m) => m.connected);
      const why = ps.length < 2 ? "Cần ít nhất 2 người chơi." : "Chưa đủ người Sẵn sàng (đã kiểm tra camera).";
      return this.err(connId, "not_ready", why);
    }
    const w = this.warnings(room).filter((x) => x !== "touch_players");
    if (w.includes("empty_team") || w.includes("no_team")) return this.err(connId, "teams", "Còn đội chưa có người hoặc người chưa có đội.");
    if (w.includes("duel_needs_2")) return this.err(connId, "duel", "1 vs 1 cần đúng 2 người chơi.");
    if (w.includes("uneven_sum") && !force) return this.err(connId, "uneven_sum", "Các đội lệch số người mà đang tính TỔNG điểm — đổi sang Trung bình hoặc xác nhận vẫn bắt đầu.");
    const now = this.now();
    const s = room.settings;
    for (const p of this.players(room)) {
      Object.assign(p, this.blankScore());
      p.late = !p.connected || !p.ready;
      if (p.late) p.status = "absent";
    }
    room.match = {
      id: rid(8),
      seed: Math.floor(this.random() * 2 ** 31) >>> 0,
      startAt: now + LIMITS.countdownMs,
      endAt: now + LIMITS.countdownMs + s.durationS * 1000,
      pausedAt: 0,
      pausedMs: 0,
      resumeAt: 0,
      settings: { ...s, teams: s.teams.map((t) => ({ ...t })) },
      challengeId: room.challenge?.id ?? null,
      startedBy: host.id,
      endedEarly: false,
    };
    room.state = "COUNTDOWN";
    room.result = null;
    this.log(room, "start", { by: host.id, match: room.match.id, players: this.active(room).map((p) => p.id), force });
    this.touch(room);
  }

  resetMatch(room, why) {
    if (room.match && room.state !== "RESULT") room.history.push({ id: room.match.id, cancelled: why });
    room.match = null;
    room.result = null;
    for (const p of this.players(room)) {
      Object.assign(p, this.blankScore());
      p.ready = false;
      p.late = false;
    }
    room.state = "WAITING";
    this.recompute(room);
  }

  // ------------------------------------------------------------ điểm
  /**
   * Nhận điểm từ máy khách. Máy chủ KHÔNG tin tuyệt đối điểm của máy khách (AI & gameplay chạy trên trình duyệt):
   *  - TỪ CHỐI: sai trận, sai thứ tự / trùng (seq), sai kiểu, ngoài khung giờ hợp lệ, khi trận TẠM DỪNG hoặc đang
   *    ĐẾM NGƯỢC chơi tiếp, sau khi người đó đã CHỐT điểm, sau khi trận đã có kết quả, số cú trúng giảm.
   *  - GẮN CỜ cho trọng tài (không tự huỷ): điểm tăng đột biến (kể cả ngay bản tin đầu tiên), số cú trúng / giây vượt
   *    khả năng người thật, điểm trên mỗi cú trúng bất thường, combo lớn hơn số cú trúng, điểm giảm.
   * Trả về lý do bị từ chối (để kiểm thử) hoặc "ok".
   */
  score(connId, room, m, msg) {
    const c = this.conns.get(connId);
    const now = this.now();
    if (now - c.scoreRate.t > 1000) c.scoreRate = { t: now, n: 0 };
    if (++c.scoreRate.n > LIMITS.scorePerSec) return "rate"; // bỏ tin vượt tần suất (không ngắt)
    const mt = room.match;
    if (!mt || m.role !== "player" || m.late || m.status === "void" || m.status === "forfeit" || m.status === "absent") return "not_player";
    if (msg.match !== mt.id) return "other_match"; // điểm của trận cũ / trận khác → bỏ
    if (room.state === "RESULT" || m.final) return "already_final"; // đã chốt → không ai sửa được nữa
    const seq = Number(msg.seq);
    if (!Number.isSafeInteger(seq) || seq <= m.seq) return "replay"; // trùng / đến sai thứ tự → bỏ (chống phát lại)
    const score = Number(msg.score);
    const hits = Number(msg.hits ?? m.hits);
    if (!Number.isFinite(score) || score < 0 || score > LIMITS.maxScore || Math.round(score) !== score || !Number.isFinite(hits) || hits < 0) {
      this.flag(room, m, "bad_score");
      return "bad_value";
    }
    const final = !!msg.final;
    // KHUNG GIỜ HỢP LỆ theo giờ máy chủ
    if (now < mt.startAt) return "before_start";
    if (mt.pausedAt) return "paused"; // chủ phòng tạm dừng: không ghi điểm mới
    if (mt.resumeAt && now < mt.resumeAt) return "resume_countdown"; // đếm ngược chơi tiếp: chưa được ghi điểm
    if (room.state === "FINISHED" || now > mt.endAt) {
      // sau giờ kết thúc: chỉ nhận điểm CHỐT, trong thời gian ân hạn
      if (!final || now > mt.endAt + LIMITS.finalGraceMs) return "late";
    } else if (room.state !== "PLAYING") return "not_playing";
    else if (final && now < mt.endAt - LIMITS.earlyFinalMs) {
      // rc.6: chốt SỚM hợp lệ khi người chơi HOÀN THÀNH thử thách trước giờ (VD phá hết tường — điều kiện thắng "clear").
      // Trước đây bị từ chối → điểm cuối của người phá đảo bị mất. Nay nhận, nhưng GẮN CỜ để trọng tài xem (không phải chống gian lận tuyệt đối).
      this.flag(room, m, "early_finish");
    }
    if (hits < m.hits) {
      this.flag(room, m, "hits_decreased");
      return "hits_decreased";
    }
    // ---- kiểm tra tính hợp lý (gắn cờ) — tính từ lúc vào trận, nên phát hiện được cả bản tin ĐẦU TIÊN
    const playedMs = Math.max(1000, Math.min(now, mt.endAt) - mt.startAt - mt.pausedMs);
    if (!m.samples.length) m.samples.push([mt.resumeAt && mt.resumeAt > mt.startAt ? mt.resumeAt : mt.startAt, m.score]);
    m.samples.push([now, score]);
    while (m.samples.length > 2 && now - m.samples[0][0] > 3000) m.samples.shift();
    const [t0, s0] = m.samples[0];
    if (((score - s0) / Math.max(1000, now - t0)) * 1000 > LIMITS.anomalyPtsPerSec) this.flag(room, m, "fast_gain");
    if ((score / playedMs) * 1000 > LIMITS.anomalyPtsPerSec) this.flag(room, m, "fast_gain");
    if ((hits / playedMs) * 1000 > LIMITS.maxHitsPerSec) this.flag(room, m, "hit_rate");
    if (score > (hits + 3) * LIMITS.maxPtsPerHit) this.flag(room, m, "pts_per_hit");
    const combo = clampInt(msg.combo, 0, 1e5, m.combo);
    if (combo > hits + 1) this.flag(room, m, "combo_gt_hits");
    if (score < m.score) this.flag(room, m, "score_drop");
    m.seq = seq;
    m.score = score;
    m.hits = Math.round(hits);
    m.combo = combo;
    m.acc = clampInt(msg.acc, 0, 100, m.acc);
    m.lastScoreAt = now;
    if (final) {
      m.final = true;
      m.finalAt = now;
      if (msg.blocked) this.flag(room, m, "camera_blocked");
    }
    room.dirtyScore = true;
    if (final && room.state === "FINISHED" && this.active(room).every((p) => p.final || p.status !== "ok" || !p.connected)) this.finalize(room);
    return "ok";
  }
  /** Mất kết nối: ghi lại cho trọng tài / bảng kết quả / CSV nếu đang trong trận (đếm số lần + tổng thời gian mất). */
  markLost(room, m, now) {
    m.connected = false;
    m.lostAt = now;
    if (m.role === "player" && !m.late && ["COUNTDOWN", "PLAYING", "PAUSED"].includes(room.state) && m.status === "ok") {
      m.drops = (m.drops ?? 0) + 1;
      m.lostInMatch = true;
      this.flag(room, m, "disconnected");
    }
  }
  markBack(m, now) {
    if (m.lostInMatch && m.lostAt) m.lostMs = (m.lostMs ?? 0) + Math.max(0, now - m.lostAt);
    m.lostInMatch = false;
    m.connected = true;
    m.lostAt = 0;
  }
  flag(room, m, f) {
    if (m.flags.includes(f)) return;
    m.flags.push(f);
    this.log(room, "flag", { member: m.id, name: m.name, flag: f, score: m.score });
  }
  forfeit(room, m) {
    if (m.role !== "player" || !["COUNTDOWN", "PLAYING"].includes(room.state)) return;
    m.status = "forfeit";
    this.log(room, "forfeit", { member: m.id, name: m.name, score: m.score });
    this.touch(room);
  }
  leave(room, m) {
    const inMatch = ["COUNTDOWN", "PLAYING", "FINISHED"].includes(room.state);
    if (inMatch && m.role === "player" && !m.late) {
      m.status = m.status === "ok" ? "forfeit" : m.status;
      m.connected = false;
      if (m.connId) this.conns.get(m.connId) && (this.conns.get(m.connId).roomCode = null);
      m.connId = null;
    } else room.members.delete(m.id);
    if (room.hostId === m.id) this.pickHost(room);
    this.log(room, "leave", { member: m.id, name: m.name });
    if (room.members.size === 0) this.rooms.delete(room.code);
    else {
      this.recompute(room);
      this.touch(room);
    }
  }
  pickHost(room) {
    const next = this.players(room).find((p) => p.connected && p.id !== room.hostId) ?? [...room.members.values()].find((p) => p.connected && p.role !== "spectator" && p.id !== room.hostId);
    if (next) {
      this.log(room, "auto_transfer", { from: room.hostId, to: next.id });
      room.hostId = next.id;
    }
  }

  // ------------------------------------------------------------ xếp hạng
  standings(room) {
    const s = room.match?.settings ?? room.settings;
    const ps = this.active(room);
    const rank = (arr, key) => {
      // HOÀ: cùng điểm → cùng hạng (1, 1, 3…). Bỏ cuộc / bị huỷ / vắng xếp cuối, không có hạng số.
      const ok = arr.filter((x) => x.status === "ok").sort((a, b) => b[key] - a[key]);
      let last = null;
      ok.forEach((x, i) => {
        x.rank = last && last[key] === x[key] ? last.rank : i + 1;
        last = x;
      });
      return [...ok, ...arr.filter((x) => x.status !== "ok").map((x) => ({ ...x, rank: null }))];
    };
    const players = rank(
      ps.map((p) => ({ id: p.id, name: p.name, fighter: p.fighter, team: p.team, score: p.score, hits: p.hits, combo: p.combo, acc: p.acc, camera: p.camera, status: p.status, connected: p.connected, final: p.final, flags: [...p.flags], drops: p.drops ?? 0, lostMs: (p.lostMs ?? 0) + (p.lostInMatch && p.lostAt ? Math.max(0, this.now() - p.lostAt) : 0) })),
      "score",
    );
    let teams = [];
    if (s.format === "team") {
      teams = rank(
        s.teams.map((t) => {
          const mem = players.filter((p) => p.team === t.id && p.status !== "void" && p.status !== "absent");
          const sc = mem.map((p) => p.score);
          const total = sc.reduce((a, b) => a + b, 0);
          const value = s.teamScoring === "avg" ? (sc.length ? Math.round(total / sc.length) : 0) : s.teamScoring === "best" ? Math.max(0, ...sc) : total;
          return { id: t.id, name: t.name, color: t.color, score: value, total, members: mem.length, status: "ok" };
        }),
        "score",
      );
    }
    const lead = s.format === "team" ? teams : players;
    const gap = lead.length >= 2 && lead[0].status === "ok" && lead[1].status === "ok" ? lead[0].score - lead[1].score : null;
    return { players, teams, gap, teamScoring: s.teamScoring, format: s.format };
  }

  // ------------------------------------------------------------ đồng hồ máy chủ
  tick(room, now = this.now()) {
    const mt = room.match;
    if (!mt) return;
    if (room.state === "COUNTDOWN" && now >= mt.startAt) {
      room.state = "PLAYING";
      this.log(room, "playing", { match: mt.id });
      this.touch(room);
    }
    if (room.state === "PLAYING" && !mt.pausedAt && now >= mt.endAt) {
      room.state = "FINISHED";
      mt.finishedAt = now;
      this.log(room, "finished", { match: mt.id, early: mt.endedEarly });
      this.touch(room);
    }
    if (room.state === "COUNTDOWN" && mt.endedEarly) {
      room.state = "FINISHED";
      mt.finishedAt = now;
      this.touch(room);
    }
    if (room.state === "FINISHED" && (now >= mt.endAt + LIMITS.finalGraceMs || this.active(room).every((p) => p.final || p.status !== "ok"))) this.finalize(room);
  }
  finalize(room) {
    if (room.state !== "FINISHED") return;
    for (const p of this.active(room)) {
      if (p.status === "ok" && !p.final) this.flag(room, p, p.connected ? "no_final" : "disconnected");
    }
    room.state = "RESULT";
    room.result = { ...this.standings(room), at: this.now(), matchId: room.match.id, confirmed: false };
    room.history.push({ id: room.match.id, at: room.result.at });
    this.log(room, "result", { match: room.match.id, players: room.result.players.map((p) => [p.name, p.score, p.status]) });
    this.onResult(this.record(room));
    this.touch(room);
  }
  record(room) {
    const mt = room.match;
    return {
      room: room.code,
      roomName: room.name,
      eventName: mt.settings.eventName,
      eventKeyHash: room.eventKeyHash ?? null,
      match: mt.id,
      at: new Date(room.result.at).toISOString(),
      confirmed: !!room.result.confirmed,
      game: mt.settings.game,
      durationS: mt.settings.durationS,
      difficulty: mt.settings.difficulty,
      format: mt.settings.format,
      teamScoring: mt.settings.teamScoring,
      seed: mt.seed,
      challengeId: mt.challengeId,
      players: room.result.players,
      teams: room.result.teams,
    };
  }

  /** Gọi định kỳ (~4 lần/giây): chuyển trạng thái theo giờ máy chủ, heartbeat, chuyển quyền chủ phòng, dọn phòng cũ, phát điểm. */
  sweep() {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      this.tick(room, now);
      for (const m of room.members.values()) {
        if (m.connected && now - m.lastSeen > LIMITS.heartbeatMs) {
          this.markLost(room, m, now);
          this.log(room, "timeout", { member: m.id, name: m.name });
          this.touch(room);
        }
      }
      const host = room.members.get(room.hostId);
      if (host && !host.connected && host.lostAt && now - host.lostAt > LIMITS.hostGraceMs) {
        this.pickHost(room);
        this.touch(room);
      }
      if (now - room.updatedAt > LIMITS.idleRoomMs && ![...room.members.values()].some((m) => m.connected)) {
        this.log(room, "expire", {});
        this.rooms.delete(room.code);
        continue;
      }
      if (room.dirtyScore) {
        room.dirtyScore = false;
        this.broadcast(room, { t: "scores", ...this.liveScores(room), s: now });
      }
      if (room.pending) {
        room.pending = false;
        this.broadcast(room, { t: "room", room: this.snapshot(room), s: now });
      }
    }
  }
  liveScores(room) {
    return { state: room.state, ...this.standings(room) };
  }
  touch(room) {
    room.updatedAt = this.now();
    room.pending = true;
    this.dirty = true;
  }
  broadcast(room, msg) {
    for (const m of room.members.values()) if (m.connId) this.send(m.connId, msg);
  }

  snapshot(room) {
    const mt = room.match;
    return {
      code: room.code,
      name: room.name,
      state: room.state,
      locked: room.locked,
      hasPassword: !!room.passHash,
      hostId: room.hostId,
      settings: room.settings,
      challengeTitle: room.challenge?.title ?? null,
      // logo không gửi kèm mỗi lần cập nhật phòng (nặng) — máy khách tải 1 lần qua /arena/api/rooms/<mã>/logo?v=<logoRev>
      logoRev: room.logo ? room.logoRev ?? 1 : 0,
      hasEventKey: !!room.eventKeyHash,
      members: [...room.members.values()].map((m) => ({
        id: m.id,
        fighter: m.fighter,
        name: m.name,
        role: m.role,
        team: m.team,
        ready: m.ready,
        camera: m.camera,
        connected: m.connected,
        late: m.late,
        score: m.score,
        hits: m.hits,
        combo: m.combo,
        status: m.status,
        flags: m.flags,
        final: m.final,
      })),
      warnings: this.warnings(room),
      match: mt ? { id: mt.id, seed: mt.seed, startAt: mt.startAt, endAt: mt.endAt, pausedAt: mt.pausedAt, resumeAt: mt.resumeAt, settings: mt.settings, endedEarly: mt.endedEarly } : null,
      standings: mt ? this.standings(room) : null,
      result: room.result ?? null,
    };
  }

  // ------------------------------------------------------------ lưu / khôi phục (máy chủ khởi động lại)
  dump() {
    return [...this.rooms.values()].map((r) => ({ ...r, members: [...r.members.values()].map((m) => ({ ...m, connId: null, connected: false, lostAt: m.lostAt || this.now() })), pending: false }));
  }
  restore(list) {
    for (const r of list ?? []) {
      try {
        const room = { ...r, members: new Map(r.members.map((m) => [m.id, { ...m, lastSeen: this.now() }])) };
        this.rooms.set(room.code, room);
      } catch {
        /* bỏ phòng hỏng */
      }
    }
  }
}
