/**
 * SHOW CONTROL — kết nối tới máy chủ cục bộ (/show/ws). Dùng chung cho Bàn điều khiển, Màn LED, Trọng tài.
 * - Mỗi lệnh có commandId DUY NHẤT; mất mạng giữa chừng → gửi lại ĐÚNG id đó (máy chủ chống thực thi lặp).
 * - Kết nối lại: nhận ẢNH CHỤP mới nhất trước rồi mới cập nhật tiếp (không dùng dữ liệu cũ của phiên trước).
 * - Đồng hồ máy chủ: mỗi bản tin kèm giờ máy chủ → offset (đồng hồ đếm ngược / trận trên LED khớp máy chủ).
 */
export type Scene = "standby" | "welcome" | "kv" | "video" | "guide" | "lobby" | "teams" | "countdown" | "gameplay" | "leaderboard" | "result" | "honor" | "break" | "end";
export const SCENE_LIST: Scene[] = ["welcome", "kv", "video", "guide", "lobby", "teams", "countdown", "gameplay", "leaderboard", "result", "honor", "break", "end", "standby"];
export interface Team {
  name: string;
  color: string;
  logo: string;
}
export interface Params {
  lang: "vi" | "en";
  title: string;
  subtitle: string;
  message: string;
  logo: string;
  kv: string;
  video: string;
  videoLoop: boolean;
  bgm: string;
  game: string;
  durationS: number;
  difficulty: string;
  playerName: string;
  countdownS: number;
  mode: "arena" | "solo";
  teams: Team[];
  showQr: boolean;
  honorTop: number;
}
export interface Program {
  rev: number;
  scene: Scene;
  p: Params;
  takenAt: number;
  takenBy: string;
  recovered?: boolean;
  fromDraftRev?: number;
}
export interface Flags {
  frozen: boolean;
  blackout: boolean;
  frozenAt?: number;
}
export interface Audio {
  muted: boolean;
  output: "display" | "off";
  vol: { music: number; sfx: number; countdown: number; honor: number };
  sinkId: string;
}
export interface Layout {
  aspect: string;
  custom: { w: number; h: number };
  safe: { t: number; r: number; b: number; l: number };
  gameAspect: string;
  scale: number;
  /** ảnh nhỏ khung game SOLO gửi về ô PROGRAM (có thể chứa hình camera) — mặc định tắt */
  thumbs?: boolean;
}
export interface ArenaStanding {
  id: string;
  name: string;
  score: number;
  rank: number | null;
  team?: string | null;
  color?: string;
  connected?: boolean;
  status?: string;
  flags?: string[];
  /** số lần mất kết nối trong trận + tổng thời gian mất (ms) */
  drops?: number;
  lostMs?: number;
  members?: number;
}
export interface ArenaLive {
  code: string;
  name: string;
  state: string;
  settings: { game: string; format: "duel" | "ffa" | "team"; durationS: number; teams: { id: string; name: string; color: string }[]; eventName: string };
  logoRev: number;
  players: { id: string; name: string; team: string | null; ready: boolean; connected: boolean }[];
  match: { id: string; startAt: number; endAt: number; pausedAt: number; resumeAt: number } | null;
  standings: { format: string; players: ArenaStanding[]; teams: ArenaStanding[] } | null;
  result: { confirmed: boolean; players: ArenaStanding[]; teams: ArenaStanding[]; format: string; matchId: string } | null;
}
export interface SoloLive {
  state: string;
  game: string;
  title: string;
  name: string;
  score: number;
  combo: number;
  timeLeftMs: number;
  durationS: number;
  camera: string;
  final: { score: number; hits: number; maxCombo: number; acc: number; name: string; at: number } | null;
  roundId?: string;
  hits?: number;
  misses?: number;
  maxCombo?: number;
  at: number;
}
export interface Live {
  arena: ArenaLive | null;
  solo: SoloLive | null;
  soloBoard?: { name: string; score: number; game: string; at: number }[];
}
export interface StageCmd {
  seq: number;
  op: string;
  args: Record<string, unknown> | null;
  at: number;
}
export interface DisplayInfo {
  w: number;
  h: number;
  screenW: number;
  screenH: number;
  screenX: number;
  screenY: number;
  extended: boolean;
  fullscreen: boolean;
  visible: boolean;
  audioReady: boolean;
  fps: number;
  scene: string;
  programRev: number;
  frozen: boolean;
  errors: number;
  stage: string;
  screenChanged: boolean;
  /** rc.7: "full" = LED chạy cả game; "engine" = cửa sổ engine riêng; "mirror" = LED chỉ trình chiếu (chụp cửa sổ engine) */
  view?: "full" | "engine" | "mirror";
  mirror?: "" | "wait" | "ok" | "error";
  mirrorFps?: number;
  at: number;
}
export interface ShowState {
  rev: number;
  program: Program;
  flags: Flags;
  audio: Audio;
  layout: Layout;
  stage: StageCmd;
  live: Live;
  s: number;
  /** ván SOLO bị gián đoạn do sự cố LED (máy chủ giữ để khôi phục) */
  soloResume?: { roundId: string; game: string; name: string; timeLeftMs: number; durationS: number; score: number; hits: number; misses: number; maxCombo: number; at: number } | null;
  // chỉ bàn điều khiển / trọng tài nhận
  draft?: { rev: number; scene: Scene; p: Params };
  bind?: { room: string };
  lease?: { clientId: string; name: string; role: string; until: number } | null;
  displays?: { id: number; name: string; info: DisplayInfo | null; thumb: string | null }[];
  rooms?: { code: string; name: string; state: string; players: number; format: string; game: string }[];
}
export interface Ack {
  t: "ack" | "nack";
  id: string;
  op: string;
  ok: boolean;
  rev: number;
  code?: string;
  dup?: boolean;
  noop?: boolean;
  needConfirm?: boolean;
  token?: string;
  draftRev?: number;
  holder?: string | null;
}
export type Role = "admin" | "operator" | "referee" | "display";
export type Net = "connecting" | "online" | "offline" | "denied";

export function showUrl(): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/show/ws`;
}
const rid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

export class ShowClient {
  state: ShowState | null = null;
  net: Net = "connecting";
  offset = 0; // giờ máy chủ − giờ máy này
  readonly clientId: string;
  onState?: (s: ShowState) => void;
  onLive?: (l: Live) => void;
  onNet?: (n: Net) => void;
  private ws: WebSocket | null = null;
  private waits = new Map<string, { res: (a: Ack) => void; msg: string; at: number }>();
  private backoff = 500;
  private closed = false;
  constructor(
    readonly role: Role,
    private pin: string,
    readonly name: string,
    readonly url = showUrl(),
  ) {
    // clientId giữ qua tải lại trang (cùng tab) → giữ quyền điều khiển & chống lặp lệnh khi tải lại
    let id = "";
    try {
      id = sessionStorage.getItem(`pc.show.cid.${role}`) ?? "";
      if (!id) sessionStorage.setItem(`pc.show.cid.${role}`, (id = `${role}-${rid()}`));
    } catch {
      id = `${role}-${rid()}`;
    }
    this.clientId = id;
    this.open();
  }
  serverNow(): number {
    return Date.now() + this.offset;
  }
  private setNet(n: Net): void {
    if (this.net === n) return;
    this.net = n;
    this.onNet?.(n);
  }
  private open(): void {
    if (this.closed) return;
    this.setNet(this.net === "denied" ? "denied" : "connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      return this.retry();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.backoff = 500;
      this.lastRx = Date.now();
      clearInterval(this.hb);
      // nhịp tim 3 s; 9 s không nhận được gì → coi như mất kết nối, bỏ socket "treo", kết nối lại ngay
      this.hb = window.setInterval(() => {
        if (this.ws !== ws) return clearInterval(this.hb);
        if (Date.now() - this.lastRx > 9000) return this.dropDead(ws);
        try {
          ws.send('{"t":"ping"}');
        } catch {
          /* bỏ qua */
        }
      }, 3000);
      ws.send(JSON.stringify({ t: "hello", role: this.role, pin: this.pin, name: this.name, clientId: this.clientId }));
    };
    ws.onmessage = (e) => {
      this.lastRx = Date.now();
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (typeof m.s === "number") this.offset = m.s - Date.now();
      if (m.t === "welcome") {
        this.setNet("online");
        // lệnh chưa có trả lời từ phiên trước → gửi lại với ĐÚNG id cũ (máy chủ trả kết quả cũ nếu đã chạy)
        for (const w of this.waits.values()) ws.send(w.msg);
      } else if (m.t === "denied") {
        this.setNet("denied");
        this.closed = true;
        ws.close();
      } else if (m.t === "state") {
        this.state = m as unknown as ShowState;
        this.onState?.(this.state);
      } else if (m.t === "live" && this.state) {
        this.state = { ...this.state, live: m.live as Live };
        this.onLive?.(this.state.live);
      } else if (m.t === "ack" || m.t === "nack") {
        const w = this.waits.get(String(m.id));
        if (w) {
          this.waits.delete(String(m.id));
          w.res({ ...(m as unknown as Ack), ok: m.t === "ack" });
        }
      }
    };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      if (this.closed) return;
      this.setNet("offline");
      this.retry();
    };
    ws.onerror = () => ws.close();
  }
  private hb = 0;
  private lastRx = 0;
  private dropDead(ws: WebSocket): void {
    clearInterval(this.hb);
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try {
      ws.close();
    } catch {
      /* bỏ qua */
    }
    if (this.ws === ws) this.ws = null;
    if (this.closed) return;
    this.setNet("offline");
    this.retry();
  }
  private retry(): void {
    if (this.closed) return;
    setTimeout(() => this.open(), this.backoff);
    this.backoff = Math.min(5000, this.backoff * 1.6);
  }
  /** gửi lệnh → Promise ACK/NACK. Mất mạng: chờ kết nối lại rồi gửi lại cùng id; quá 15 s → NACK "timeout" */
  cmd(op: string, args: Record<string, unknown> = {}): Promise<Ack> {
    const id = rid();
    const msg = JSON.stringify({ t: "cmd", id, op, args });
    return new Promise((res) => {
      this.waits.set(id, { res, msg, at: Date.now() });
      if (this.ws?.readyState === WebSocket.OPEN && this.net === "online") this.ws.send(msg);
      setTimeout(() => {
        if (this.waits.delete(id)) res({ t: "nack", id, op, ok: false, rev: -1, code: "timeout" });
      }, 15_000);
    });
  }
  /** gửi không cần chờ (báo cáo định kỳ của LED) */
  fire(op: string, args: Record<string, unknown> = {}): void {
    if (this.ws?.readyState === WebSocket.OPEN && this.net === "online") this.ws.send(JSON.stringify({ t: "cmd", id: rid(), op, args }));
  }
  close(): void {
    this.closed = true;
    this.ws?.close();
  }
}
