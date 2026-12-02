/**
 * PUNCH CALM ARENA — kết nối tới máy chủ điều phối (WebSocket).
 * - Chỉ gửi: vào phòng, Sẵn sàng, lệnh chủ phòng, ĐIỂM (tối đa ~4 lần/giây). KHÔNG gửi video / ảnh / landmark.
 * - Tự kết nối lại (lùi dần 1 → 10 s), giữ phiên trong sessionStorage để tải lại trang vẫn vào đúng chỗ.
 * - Đồng bộ đồng hồ với máy chủ (ping/pong, lấy mẫu có độ trễ thấp nhất) → mọi máy bắt đầu / kết thúc cùng lúc.
 * - Không bao giờ chặn vòng chơi hay camera: mọi gửi/nhận đều bất đồng bộ, mất mạng thì vẫn chơi tiếp và gửi lại sau.
 */
export type ArenaState = "CREATED" | "WAITING" | "READY" | "COUNTDOWN" | "PLAYING" | "FINISHED" | "RESULT";
export type Format = "duel" | "ffa" | "team";
export interface ArenaSettings {
  game: string;
  durationS: number;
  difficulty: "auto" | "easy" | "medium" | "hard";
  format: Format;
  maxPlayers: number;
  teamCount: number;
  teams: { id: string; name: string; color: string }[];
  teamScoring: "sum" | "avg" | "best";
  assign: "manual" | "random";
  allowTouch: boolean;
  /** loa sân khấu: máy người chơi tắt tiếng game */
  muteDevices?: boolean;
  hostPlays: boolean;
  eventName: string;
}
export interface ArenaMember {
  id: string;
  fighter: string;
  name: string;
  role: "player" | "spectator" | "host-only";
  team: string | null;
  ready: boolean;
  camera: "ok" | "touch" | "none";
  connected: boolean;
  late: boolean;
  score: number;
  hits: number;
  combo: number;
  status: "ok" | "forfeit" | "void" | "absent";
  flags: string[];
  final: boolean;
}
export interface Standing {
  id: string;
  name: string;
  fighter?: string;
  team?: string | null;
  color?: string;
  score: number;
  rank: number | null;
  status: string;
  connected?: boolean;
  flags?: string[];
  /** số lần mất kết nối trong trận và tổng thời gian mất (ms) */
  drops?: number;
  lostMs?: number;
  hits?: number;
  combo?: number;
  members?: number;
  total?: number;
}
export interface Standings {
  players: Standing[];
  teams: Standing[];
  gap: number | null;
  teamScoring: string;
  format: Format;
}
export interface ArenaMatch {
  id: string;
  seed: number;
  startAt: number;
  endAt: number;
  pausedAt: number;
  resumeAt: number;
  settings: ArenaSettings;
  endedEarly: boolean;
}
export interface ArenaRoom {
  code: string;
  name: string;
  state: ArenaState;
  locked: boolean;
  hasPassword: boolean;
  hostId: string;
  settings: ArenaSettings;
  challengeTitle: string | null;
  members: ArenaMember[];
  warnings: string[];
  match: ArenaMatch | null;
  standings: Standings | null;
  result: (Standings & { confirmed: boolean; at: number; matchId: string }) | null;
  /** tăng mỗi khi chủ phòng đổi logo — 0/không có = không có logo */
  logoRev?: number;
  hasEventKey?: boolean;
}
/** địa chỉ HTTP(S) gốc của máy chủ ứng với địa chỉ WebSocket */
export const httpBase = (wsUrl: string) => wsUrl.replace(/^ws/, "http").replace(/\/arena\/ws.*$/, "");
export const logoUrl = (wsUrl: string, r: ArenaRoom) => (r.logoRev ? `${httpBase(wsUrl)}/arena/api/rooms/${r.code}/logo?v=${r.logoRev}` : "");
export interface You {
  id: string;
  token: string;
  role: string;
  host: boolean;
  fighter: string;
  name: string;
}
export type NetStatus = "connecting" | "online" | "reconnecting" | "offline";

const SESSION_KEY = "punchcalm.arena.session";

export function defaultArenaUrl(): string {
  const q = new URLSearchParams(location.search).get("arena");
  if (q && /^wss?:\/\//.test(q)) return q;
  try {
    const saved = localStorage.getItem("punchcalm.arena.url");
    if (saved && /^wss?:\/\//.test(saved)) return saved;
  } catch {
    /* bỏ qua */
  }
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/arena/ws`;
}

export interface Session {
  url: string;
  room: string;
  token: string;
}
export function loadSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as Session | null;
    return s && typeof s.token === "string" && typeof s.url === "string" ? s : null;
  } catch {
    return null;
  }
}
function saveSession(s: Session | null): void {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* bỏ qua */
  }
}

export type Hello = { name: string; role?: "player" | "spectator"; room?: string; password?: string; create?: { name: string; password?: string; eventKey?: string; logo?: string; settings: Partial<ArenaSettings>; challenge?: unknown } };

export class ArenaClient {
  ws: WebSocket | null = null;
  status: NetStatus = "offline";
  room: ArenaRoom | null = null;
  you: You | null = null;
  challenge: unknown = null;
  scores: (Standings & { state: ArenaState }) | null = null;
  /** serverTime - Date.now() */
  offset = 0;
  rtt = 0;
  private samples: { rtt: number; off: number }[] = [];
  private hello: Hello | null = null;
  private retry = 0;
  private retryTimer = 0;
  private pingTimer = 0;
  private closedByUser = false;
  private seq = 0;
  private lastSent = { score: -1, at: 0 };
  private pendingFinal: Record<string, unknown> | null = null;
  private finalTimer = 0;

  onRoom?: (r: ArenaRoom) => void;
  onScores?: (s: Standings & { state: ArenaState }) => void;
  onStatus?: (s: NetStatus) => void;
  onError?: (code: string, msg: string) => void;
  onKicked?: (msg: string) => void;

  constructor(readonly url: string) {}

  serverNow(): number {
    return Date.now() + this.offset;
  }
  /** đổi giờ máy chủ → performance.now() của máy này */
  toPerf(serverMs: number): number {
    return performance.now() + (serverMs - this.serverNow());
  }

  /** tạo phòng / vào phòng / vào lại bằng phiên cũ */
  connect(hello: Hello | null, resume?: Session | null): void {
    this.hello = hello;
    this.closedByUser = false;
    if (resume) this.resumeToken = resume.token;
    this.open();
  }
  private resumeToken: string | null = null;

  private open(): void {
    clearTimeout(this.retryTimer);
    this.setStatus(this.retry ? "reconnecting" : "connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch (e) {
      this.onError?.("url", (e as Error).message);
      return this.scheduleRetry();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.lastRx = Date.now();
      const token = this.you?.token ?? this.resumeToken;
      if (token) this.send({ t: "hello", token, room: this.room?.code ?? loadSession()?.room });
      else if (this.hello) this.send({ t: "hello", ...this.hello });
      this.ping();
      clearInterval(this.pingTimer);
      // nhịp tim 2 s + canh mất kết nối: 7 s không nhận được gì từ máy chủ → coi như MẤT KẾT NỐI ngay
      // (mất mạng thật thường KHÔNG báo đóng socket: Wi-Fi còn nhưng router/đường truyền chết → socket "treo", onclose tới rất muộn)
      this.pingTimer = window.setInterval(() => {
        if (this.ws !== ws) return;
        if (Date.now() - this.lastRx > ArenaClient.DEAD_MS) return this.dropDead(ws);
        this.ping();
      }, 2000);
    };
    ws.onmessage = (e) => {
      this.lastRx = Date.now();
      this.receive(String(e.data));
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closedByUser) return this.setStatus("offline");
      this.scheduleRetry();
    };
    ws.onerror = () => {
      /* onclose sẽ xử lý */
    };
  }
  static DEAD_MS = 7000;
  private lastRx = 0;
  /** socket "treo" (không còn nhận được gì): bỏ hẳn — không chờ trình duyệt hoàn tất bắt tay đóng (có thể mất hàng phút) */
  private dropDead(ws: WebSocket): void {
    clearInterval(this.pingTimer);
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try {
      ws.close();
    } catch {
      /* bỏ qua */
    }
    if (this.ws === ws) this.ws = null;
    if (this.closedByUser) return this.setStatus("offline");
    this.scheduleRetry();
  }
  /** chủ động coi kết nối hiện tại là đã mất (VD người dùng/kiểm thử cắt kết nối) */
  dropConnection(): void {
    if (this.ws) this.dropDead(this.ws);
  }
  private scheduleRetry(): void {
    if (this.closedByUser) return;
    this.setStatus("reconnecting");
    const wait = Math.min(10_000, 1000 * 2 ** Math.min(this.retry++, 4));
    this.retryTimer = window.setTimeout(() => this.open(), wait);
  }
  private setStatus(s: NetStatus): void {
    if (this.status === s) return;
    this.status = s;
    this.onStatus?.(s);
  }
  private ping(): void {
    this.send({ t: "ping", c: Date.now() });
  }
  private receive(text: string): void {
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    switch (m.t) {
      case "pong": {
        const now = Date.now();
        const rtt = now - Number(m.c);
        const off = Number(m.s) - (Number(m.c) + rtt / 2);
        this.samples.push({ rtt, off });
        if (this.samples.length > 8) this.samples.shift();
        const best = [...this.samples].sort((a, b) => a.rtt - b.rtt)[0];
        this.offset = best.off;
        this.rtt = best.rtt;
        if (this.samples.length < 4) setTimeout(() => this.ping(), 150); // vài mẫu nhanh lúc mới vào
        break;
      }
      case "welcome": {
        this.you = m.you as You;
        this.room = m.room as ArenaRoom;
        this.challenge = m.challenge ?? null;
        this.resumeToken = null;
        saveSession({ url: this.url, room: this.room.code, token: this.you.token });
        this.setStatus("online");
        this.onRoom?.(this.room);
        if (this.pendingFinal) this.send(this.pendingFinal);
        break;
      }
      case "room": {
        this.room = m.room as ArenaRoom;
        if (this.you) this.you.host = this.room.hostId === this.you.id;
        // điểm CHỐT chỉ bỏ khi MÁY CHỦ xác nhận đã nhận (thành viên của mình final = true) hoặc trận đã sang kết quả
        if (this.pendingFinal) {
          const me = this.room.members.find((x) => x.id === this.you?.id);
          if (me?.final || this.room.state === "RESULT" || (this.room.match && this.room.match.id !== this.pendingFinal.match)) this.pendingFinal = null;
        }
        this.onRoom?.(this.room);
        break;
      }
      case "scores":
        this.scores = m as unknown as Standings & { state: ArenaState };
        this.onScores?.(this.scores);
        break;
      case "error":
        if (m.code === "session_gone") {
          saveSession(null);
          this.you = null;
        }
        this.onError?.(String(m.code), String(m.msg));
        break;
      case "kicked":
      case "replaced":
        saveSession(null);
        this.closedByUser = true;
        this.ws?.close();
        this.onKicked?.(String(m.msg));
        break;
    }
  }
  send(m: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(m));
      return true;
    } catch {
      return false;
    }
  }
  host(a: string, extra: Record<string, unknown> = {}): void {
    this.send({ t: "host", a, ...extra });
  }
  ready(ready: boolean, camera: "ok" | "touch" | "none"): void {
    this.send({ t: "ready", ready, camera });
  }

  /** Gửi điểm hiện tại — tự giới hạn ~4 lần/giây và chỉ khi điểm đổi (hoặc 2 s một lần để báo còn sống) */
  reportScore(matchId: string, s: { score: number; hits: number; combo: number; acc: number }, now = performance.now()): void {
    if (s.score === this.lastSent.score && now - this.lastSent.at < 2000) return;
    if (now - this.lastSent.at < 240) return;
    this.lastSent = { score: s.score, at: now };
    this.send({ t: "score", match: matchId, seq: this.nextSeq(), ...s });
  }
  /** Điểm CHỐT khi hết ván — gửi lại khi kết nối lại nếu đang mất mạng */
  reportFinal(matchId: string, s: { score: number; hits: number; combo: number; acc: number; blocked?: boolean }): void {
    const msg = { t: "score", match: matchId, seq: this.nextSeq(), final: true, ...s };
    // giữ lại cho tới khi máy chủ xác nhận (gửi lại mỗi 3 s và mỗi lần kết nối lại) — mạng "treo" thì send() vẫn báo thành công
    this.pendingFinal = msg;
    this.send(msg);
    clearInterval(this.finalTimer);
    this.finalTimer = window.setInterval(() => {
      if (!this.pendingFinal) return clearInterval(this.finalTimer);
      this.send(this.pendingFinal);
    }, 3000);
  }
  /** số thứ tự tăng dần kể cả sau khi tải lại trang (máy chủ bỏ tin có số thứ tự cũ → chống phát lại) */
  private nextSeq(): number {
    this.seq = Math.max(this.seq + 1, Date.now());
    return this.seq;
  }
  resetMatch(): void {
    this.lastSent = { score: -1, at: 0 };
    this.pendingFinal = null;
  }

  leave(): void {
    this.send({ t: "leave" });
    this.close();
  }
  close(): void {
    this.closedByUser = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    saveSession(null);
    this.ws?.close();
    this.ws = null;
    this.setStatus("offline");
  }
}
