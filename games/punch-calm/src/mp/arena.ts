/**
 * PUNCH CALM ARENA — giao diện thi đấu nhiều máy (mỗi người một thiết bị + camera riêng).
 * Tạo phòng · Vào phòng (mã / QR) · Phòng chờ · Trong trận (điểm trực tiếp) · Kết quả · Trọng tài.
 *
 * NGUYÊN TẮC: chế độ SOLO không đổi. Arena chỉ "điều khiển từ xa" đúng một ván chơi đơn:
 * cùng trò, cùng thời lượng, cùng độ khó, cùng seed, cùng giờ bắt đầu (giờ máy chủ). Camera/AI vẫn xử lý trên máy.
 * Mạng chậm / mất mạng KHÔNG chặn vòng chơi: điểm được gửi bất đồng bộ.
 */
import type { Game, RoundResult } from "../game/Game";
import { lang } from "../i18n";
import { ArenaClient, defaultArenaUrl, httpBase, loadSession, logoUrl, type Hello, type ArenaMember, type ArenaRoom, type ArenaSettings, type NetStatus, type Standing, type Standings } from "./client";
import { qrSvg } from "./qr";
import { sound } from "../audio/sfx";

export interface ArenaHooks {
  game: Game;
  /** chỗ gắn dải điểm Arena (bên trong khối nhiệm vụ → vùng chơi tự lùi xuống, không đè mục tiêu) */
  stripHost: HTMLElement;
  fighterName(): string;
  /** thử thách thiết bị NÀY đang dùng cho trò đó (chủ phòng gửi cho mọi máy để cùng luật) */
  challengeFor(game: string): unknown;
  /** áp thử thách nhận từ máy chủ; trả về tên hiển thị. Không hợp lệ → dùng thử thách sẵn có của trò */
  applyChallenge(game: string, raw: unknown): string;
  /** mở camera + nạp AI (chưa tính điểm). Lỗi → ném lỗi có thông báo dễ hiểu */
  checkCamera(): Promise<void>;
  useTouch(): void;
  /** đang dùng camera hay chạm cho ván tới */
  inputKind(): "camera" | "touch" | "none";
  hideHome(): void;
  showHome(): void;
  unlockAudio(): void;
}

const GAMES: { key: string; vi: string; en: string }[] = [
  { key: "smash", vi: "Phá vỡ rào cản", en: "Smash Breaker" },
  { key: "bag", vi: "Đấm bay điều tiêu cực", en: "Boxing Bag" },
  { key: "rush", vi: "Chinh phục giá trị cốt lõi", en: "Target Rush" },
  { key: "boss", vi: "Đánh bại thách thức", en: "Boss Fight" },
  { key: "hunt", vi: "Săn lương tháng 13", en: "Salary Hunter" },
  { key: "dodge", vi: "Né găng lò xo", en: "Dodge Master" },
  { key: "clown", vi: "Punch Clown", en: "Punch Clown" },
];
const L = {
  vi: {
    arena: "THI ĐẤU ARENA",
    sub: "Mỗi người một thiết bị & camera riêng · điểm trực tiếp",
    create: "TẠO PHÒNG",
    join: "VÀO PHÒNG",
    led: "MÀN HÌNH LED / KHÁN GIẢ",
    code: "Mã phòng (6 số)",
    password: "Mật khẩu phòng (nếu có)",
    yourName: "Tên võ sĩ",
    server: "Máy chủ điều phối",
    back: "Quay lại",
    close: "Đóng",
    roomName: "Tên phòng",
    eventName: "Tên chương trình (hiện trên LED)",
    eventKey: "Mã sự kiện (gộp bảng xếp hạng nhiều phòng — tuỳ chọn)",
    logo: "Logo doanh nghiệp / sự kiện (PNG, JPG, WebP)",
    logoBad: "Không đọc được ảnh logo — chọn tệp PNG/JPG/WebP khác.",
    csvFail: "Không tải được CSV — kiểm tra kết nối với máy chủ.",
    game: "Trò chơi",
    time: "Thời gian (giây)",
    diff: "Độ khó",
    format: "Thể thức",
    duel: "1 vs 1",
    ffa: "Tự do (xếp hạng cá nhân)",
    team: "Đồng đội",
    players: "Số người tối đa",
    teamCount: "Số đội",
    scoring: "Cách tính điểm đội",
    sum: "Tổng điểm",
    avg: "Trung bình",
    best: "Thành viên xuất sắc nhất",
    allowTouch: "Cho phép chơi bằng chạm/chuột (luyện tập — kết quả ghi rõ)",
    hostPlays: "Chủ phòng cũng thi đấu",
    makeRoom: "TẠO PHÒNG",
    joinRoom: "VÀO PHÒNG",
    lobby: "PHÒNG CHỜ",
    scanToJoin: "Quét để vào phòng",
    copy: "Sao chép link",
    copied: "Đã sao chép",
    inRoom: "đã vào",
    ready: "Sẵn sàng",
    notReady: "Chưa sẵn sàng",
    camOk: "Camera OK",
    camTouch: "Chạm/chuột",
    camNone: "Chưa kiểm tra camera",
    online: "Đang kết nối",
    offline: "Mất kết nối",
    checkCam: "KIỂM TRA CAMERA & SẴN SÀNG",
    checking: "Đang mở camera & AI…",
    readyTouch: "Sẵn sàng (chạm/chuột)",
    unready: "Bỏ sẵn sàng",
    start: "BẮT ĐẦU TRẬN ĐẤU",
    startForce: "Vẫn bắt đầu",
    lock: "Khoá phòng",
    unlock: "Mở khoá",
    shuffle: "Chia đội ngẫu nhiên",
    edit: "Sửa cấu hình",
    save: "LƯU CẤU HÌNH",
    kick: "Mời ra",
    makeHost: "Chuyển chủ phòng",
    leave: "Rời phòng",
    host: "Chủ phòng",
    you: "Bạn",
    spectator: "Khán giả",
    late: "Vào trận sau",
    waitingHost: "Chờ chủ phòng bắt đầu…",
    playingNow: "Trận đang diễn ra — bạn sẽ vào trận sau.",
    pause: "Tạm dừng",
    resume: "Chơi tiếp",
    end: "Kết thúc",
    hostPaused: "Chủ phòng tạm dừng trận",
    lead: "dẫn",
    behind: "kém",
    tie: "Hoà",
    result: "KẾT QUẢ TRẬN ĐẤU",
    rank: "Hạng",
    confirm: "Trọng tài xác nhận kết quả",
    confirmed: "✓ Đã xác nhận",
    unconfirmed: "Chờ trọng tài xác nhận",
    voidP: "Huỷ kết quả",
    unvoid: "Khôi phục",
    again: "TRẬN MỚI",
    csv: "Tải CSV (Excel)",
    forfeit: "Bỏ cuộc",
    void: "Trọng tài huỷ",
    absent: "Vắng",
    finalWait: "Đang chờ điểm chốt từ các máy…",
    warn_uneven_sum: "Các đội lệch số người mà đang tính TỔNG điểm — nên chọn Trung bình.",
    warn_empty_team: "Có đội chưa có người.",
    warn_no_team: "Có người chưa được xếp đội.",
    warn_duel_needs_2: "1 vs 1 cần đúng 2 người chơi.",
    warn_touch_players: "Có người dùng chạm/chuột — kết quả được ghi rõ.",
    flag_fast_gain: "điểm tăng bất thường",
    flag_no_final: "thiếu điểm chốt",
    flag_disconnected: "mất kết nối",
    flag_bad_score: "dữ liệu điểm sai",
    flag_camera_blocked: "camera gián đoạn",
    flag_early_finish: "hoàn thành sớm",
    flag_hit_rate: "số cú/giây bất thường",
    flag_pts_per_hit: "điểm/cú bất thường",
    flag_combo_gt_hits: "combo > số cú",
    flag_score_drop: "điểm giảm",
    flag_hits_decreased: "số cú giảm",
    camFail: "Chưa bật được camera",
    httpsNeeded: "Trình duyệt chỉ cho bật camera trên HTTPS (hoặc localhost). Hãy mở bằng địa chỉ https:// của máy chủ.",
    noServer: "Không kết nối được máy chủ điều phối. Kiểm tra máy chủ Arena đã chạy và địa chỉ đúng.",
    gap: "Chênh lệch",
    leading: "Đang dẫn",
    total: "Tổng",
    members: "thành viên",
    climax: "10 GIÂY CUỐI!",
    privacy: "Camera xử lý ngay trên máy này. Máy chủ chỉ nhận tên, trạng thái và điểm — không nhận hình ảnh.",
  },
  en: {} as Record<string, string>,
};
L.en = {
  arena: "ARENA BATTLE",
  sub: "One device & camera per player · live scores",
  create: "CREATE ROOM",
  join: "JOIN ROOM",
  led: "LED / SPECTATOR SCREEN",
  code: "Room code (6 digits)",
  password: "Room password (if any)",
  yourName: "Fighter name",
  server: "Coordination server",
  back: "Back",
  close: "Close",
  roomName: "Room name",
  eventName: "Event name (shown on LED)",
  eventKey: "Event code (combines leaderboards across rooms — optional)",
  logo: "Company / event logo (PNG, JPG, WebP)",
  logoBad: "Could not read the logo image — pick another PNG/JPG/WebP file.",
  csvFail: "Could not download the CSV — check the connection to the server.",
  game: "Game",
  time: "Time (seconds)",
  diff: "Difficulty",
  format: "Format",
  duel: "1 vs 1",
  ffa: "Free for all",
  team: "Teams",
  players: "Max players",
  teamCount: "Teams",
  scoring: "Team score",
  sum: "Total",
  avg: "Average",
  best: "Best member",
  allowTouch: "Allow touch/mouse (practice — marked in results)",
  hostPlays: "Host also plays",
  makeRoom: "CREATE ROOM",
  joinRoom: "JOIN ROOM",
  lobby: "LOBBY",
  scanToJoin: "Scan to join",
  copy: "Copy link",
  copied: "Copied",
  inRoom: "joined",
  ready: "Ready",
  notReady: "Not ready",
  camOk: "Camera OK",
  camTouch: "Touch/mouse",
  camNone: "Camera not checked",
  online: "Connected",
  offline: "Disconnected",
  checkCam: "CHECK CAMERA & READY",
  checking: "Opening camera & AI…",
  readyTouch: "Ready (touch/mouse)",
  unready: "Not ready",
  start: "START MATCH",
  startForce: "Start anyway",
  lock: "Lock room",
  unlock: "Unlock",
  shuffle: "Random teams",
  edit: "Edit settings",
  save: "SAVE SETTINGS",
  kick: "Remove",
  makeHost: "Make host",
  leave: "Leave room",
  host: "Host",
  you: "You",
  spectator: "Spectator",
  late: "Next match",
  waitingHost: "Waiting for the host to start…",
  playingNow: "A match is in progress — you will join the next one.",
  pause: "Pause",
  resume: "Resume",
  end: "End",
  hostPaused: "Host paused the match",
  lead: "ahead",
  behind: "behind",
  tie: "Tied",
  result: "MATCH RESULT",
  rank: "Rank",
  confirm: "Referee: confirm result",
  confirmed: "✓ Confirmed",
  unconfirmed: "Awaiting referee",
  voidP: "Void",
  unvoid: "Restore",
  again: "NEW MATCH",
  csv: "Download CSV (Excel)",
  forfeit: "Forfeit",
  void: "Voided",
  absent: "Absent",
  finalWait: "Waiting for final scores…",
  warn_uneven_sum: "Teams have different sizes but score by TOTAL — consider Average.",
  warn_empty_team: "A team has no players.",
  warn_no_team: "Someone has no team.",
  warn_duel_needs_2: "1 vs 1 needs exactly 2 players.",
  warn_touch_players: "Someone plays with touch/mouse — marked in results.",
  flag_fast_gain: "unusual score jump",
  flag_no_final: "no final score",
  flag_disconnected: "disconnected",
  flag_bad_score: "invalid score data",
  flag_camera_blocked: "camera interrupted",
  flag_early_finish: "finished early",
  flag_hit_rate: "unusual hits per second",
  flag_pts_per_hit: "unusual points per hit",
  flag_combo_gt_hits: "combo > hits",
  flag_score_drop: "score decreased",
  flag_hits_decreased: "hit count decreased",
  camFail: "Camera could not start",
  httpsNeeded: "Browsers only allow the camera on HTTPS (or localhost). Open the server's https:// address.",
  noServer: "Cannot reach the coordination server. Check that the Arena server is running and the address is right.",
  gap: "Gap",
  leading: "Leading",
  total: "Total",
  members: "members",
  climax: "FINAL 10 SECONDS!",
  privacy: "The camera is processed on this device. The server only receives names, status and scores — never images.",
};
const tx = (k: keyof (typeof L)["vi"]) => (lang() === "en" ? L.en[k] : L.vi[k]) ?? L.vi[k];
const gameName = (k: string) => {
  const g = GAMES.find((x) => x.key === k);
  return g ? (lang() === "en" ? g.en : g.vi) : k;
};
// biểu tượng vẽ bằng SVG (không phụ thuộc phông emoji của thiết bị)
const ICON_PAUSE = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1" fill="currentColor"/><rect x="9.5" y="2" width="3.5" height="12" rx="1" fill="currentColor"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>';
const ICON_STOP = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor"/></svg>';
/** thông báo lỗi theo mã (máy chủ gửi tiếng Việt — giao diện EN không được lẫn tiếng Việt) */
const ERR_EN: Record<string, string> = {
  rate: "Sending too fast.",
  bad_json: "Invalid data.",
  no_room: "Not in a room yet.",
  already: "Already in a room.",
  session_gone: "Your previous session has expired.",
  full_server: "The server has reached its room limit.",
  no_such_room: "Room not found — check the room code.",
  bad_password: "Wrong room password.",
  locked: "The room is locked — no new players.",
  room_full: "The room is full.",
  touch_not_allowed: "This room is camera-only — check your camera, then press Ready.",
  no_camera: "Camera not checked yet.",
  not_host: "Only the host can do this.",
  locked_in_match: "Cannot change this during a match.",
  not_ready: "Not everyone is ready.",
  teams: "A team has no players, or a player has no team.",
  duel: "1 vs 1 needs exactly 2 players.",
  uneven_sum: "Teams are uneven while scoring by TOTAL — switch to Average or confirm to start anyway.",
  url: "Invalid server address.",
};
const errText = (code: string, msg: string) => (lang() === "en" ? ERR_EN[code] ?? "Something went wrong — please try again." : msg);
const fmt = (n: number) => n.toLocaleString(lang() === "en" ? "en-US" : "vi-VN");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") e.className = String(v);
    else if (k === "text") e.textContent = String(v);
    else if (k === "html") e.innerHTML = String(v);
    else if (k in e && typeof v !== "string") (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of kids) if (c != null && c !== false) e.append(c);
  return e;
}

export class Arena {
  private root: HTMLElement;
  private panel: HTMLElement;
  private strip: HTMLElement;
  private banner: HTMLElement;
  private resultBox: HTMLElement;
  client: ArenaClient | null = null;
  private view: "hub" | "create" | "edit" | "lobby" | "match" | "result" | "closed" = "closed";
  private playingMatch: string | null = null;
  private finalSent: string | null = null;
  private tickTimer = 0;
  private wasPaused = false;
  /** vào lại GIỮA trận (tải lại trang / mất mạng lâu): điểm máy chủ đã ghi được cộng nền, không mất điểm */
  private base = 0;
  /** số cú trúng đã được máy chủ ghi trước khi tải lại trang — cộng vào để không bị coi là "giảm số cú trúng" */
  private baseHits = 0;
  private pendingForce = false;
  private lastErr = "";
  private readyBusy = false;

  constructor(private readonly hk: ArenaHooks) {
    this.root = h("div", { class: "arena", hidden: true, role: "dialog", "aria-modal": "true", "aria-label": "Arena" });
    this.panel = h("div", { class: "arena-panel" });
    this.root.append(this.panel);
    this.strip = h("div", { class: "arena-strip", hidden: true, "aria-live": "polite" });
    this.banner = h("div", { class: "arena-banner", hidden: true });
    this.resultBox = h("div", { class: "arena-result", hidden: true, role: "dialog", "aria-modal": "true" });
    document.body.append(this.root, this.banner, this.resultBox);
    hk.stripHost.append(this.strip);
    // vào phòng bằng link / QR: ?room=123456
    const q = new URLSearchParams(location.search);
    const code = q.get("room");
    const sess = loadSession();
    if (sess) setTimeout(() => this.resume(sess), 0);
    else if (code && /^\d{6}$/.test(code)) setTimeout(() => this.open(code), 0);
  }

  get active(): boolean {
    return !!this.client;
  }
  /** đang ở trong một trận Arena (để main.ts không cho đổi trò / về menu tự do) */
  get inMatch(): boolean {
    return !!this.playingMatch;
  }

  // ------------------------------------------------------------ mở / đóng
  open(code = ""): void {
    if (this.client) return this.show("lobby");
    this.show("hub", code);
  }
  private show(v: Arena["view"], arg?: string): void {
    this.view = v;
    this.root.hidden = v === "closed" || v === "match" || v === "result";
    if (v === "hub") this.renderHub(arg ?? "");
    else if (v === "create" || v === "edit") this.renderCreate(v === "edit");
    else if (v === "lobby") this.renderLobby();
  }
  private closeUi(): void {
    this.root.hidden = true;
    this.view = "closed";
  }

  private serverField(): HTMLInputElement {
    return h("input", { class: "arena-in", value: defaultArenaUrl(), spellcheck: false, "aria-label": tx("server") });
  }

  private renderHub(code: string): void {
    const name = h("input", { class: "arena-in", maxLength: 24, value: this.hk.fighterName(), "aria-label": tx("yourName") });
    const codeIn = h("input", { class: "arena-in arena-code-in", inputMode: "numeric", maxLength: 6, value: code, placeholder: "862491", "aria-label": tx("code") });
    const pass = h("input", { class: "arena-in", type: "password", maxLength: 40, "aria-label": tx("password") });
    const srv = this.serverField();
    const msg = h("p", { class: "arena-msg", role: "status", text: this.lastErr });
    const go = (fn: () => void) => () => {
      try {
        localStorage.setItem("punchcalm.arena.url", srv.value.trim());
      } catch {
        /* bỏ qua */
      }
      fn();
    };
    this.panel.replaceChildren(
      h("header", { class: "arena-head" }, h("h2", { text: tx("arena") }), h("p", { text: tx("sub") }), h("button", { class: "arena-x", "aria-label": tx("close"), text: "✕", onclick: () => this.closeUi() })),
      h(
        "div",
        { class: "arena-cols" },
        h(
          "section",
          { class: "arena-card" },
          h("h3", { text: tx("join") }),
          lbl(tx("code"), codeIn),
          lbl(tx("yourName"), name),
          lbl(tx("password"), pass),
          h("button", {
            class: "btn3d btn-gold arena-big",
            text: tx("joinRoom"),
            onclick: go(() => {
              const c = codeIn.value.replace(/\D/g, "");
              if (c.length !== 6) return (msg.textContent = tx("code"));
              this.connect(srv.value.trim(), { name: name.value, room: c, password: pass.value || undefined, role: "player" });
            }),
          }),
          h("button", {
            class: "btn3d btn-ghost",
            text: tx("led"),
            onclick: () => {
              const c = codeIn.value.replace(/\D/g, "");
              const u = new URL("led.html", location.href);
              if (c) u.searchParams.set("room", c);
              if (srv.value.trim() !== defaultArenaUrl()) u.searchParams.set("arena", srv.value.trim());
              window.open(u.toString(), "_blank", "noopener");
            },
          }),
        ),
        h("section", { class: "arena-card" }, h("h3", { text: tx("create") }), h("p", { class: "arena-hint", text: tx("privacy") }), h("button", { class: "btn3d btn-violet arena-big", text: tx("create"), onclick: go(() => this.show("create")) })),
      ),
      h("details", { class: "arena-adv" }, h("summary", { text: tx("server") }), srv),
      msg,
    );
    codeIn.focus();
  }

  private renderCreate(edit: boolean): void {
    const r = this.client?.room;
    const s: Partial<ArenaSettings> = edit && r ? r.settings : { game: this.hk.game.challenge?.mode ?? "smash", durationS: this.hk.game.options.durationS || 60, difficulty: "auto", format: "duel", maxPlayers: 2, teamCount: 2, teamScoring: "sum", allowTouch: false, hostPlays: true };
    const name = h("input", { class: "arena-in", maxLength: 40, value: edit && r ? r.name : "PUNCH CALM ARENA" });
    const ev = h("input", { class: "arena-in", maxLength: 60, value: s.eventName ?? "" });
    const myName = h("input", { class: "arena-in", maxLength: 24, value: this.hk.fighterName() });
    const game = sel(GAMES.map((g) => [g.key, gameName(g.key)]), s.game ?? "smash");
    const dur = h("input", { class: "arena-in", type: "number", min: 10, max: 600, step: 1, value: String(s.durationS ?? 60) });
    const diff = sel(
      [
        ["auto", lang() === "en" ? "Auto (5 levels)" : "Tự động (5 cấp)"],
        ["easy", lang() === "en" ? "Easy" : "Dễ"],
        ["medium", lang() === "en" ? "Medium" : "Vừa"],
        ["hard", lang() === "en" ? "Hard" : "Khó"],
      ],
      s.difficulty ?? "auto",
    );
    const format = sel(
      [
        ["duel", tx("duel")],
        ["ffa", tx("ffa")],
        ["team", tx("team")],
      ],
      s.format ?? "duel",
    );
    const maxP = h("input", { class: "arena-in", type: "number", min: 2, max: 16, value: String(s.maxPlayers ?? 4) });
    const teamCount = sel(
      [
        ["2", "2"],
        ["3", "3"],
        ["4", "4"],
      ],
      String(s.teamCount || 2),
    );
    const scoring = sel(
      [
        ["sum", tx("sum")],
        ["avg", tx("avg")],
        ["best", tx("best")],
      ],
      s.teamScoring ?? "sum",
    );
    const defT = [
      ["Team Blue", "#2f6fd6"],
      ["Team Red", "#d23a55"],
      ["Team Green", "#1f9d6b"],
      ["Team Gold", "#d99a1e"],
    ];
    const teamRows = [0, 1, 2, 3].map((i) => {
      const t = s.teams?.[i];
      const n = h("input", { class: "arena-in", maxLength: 20, value: t?.name ?? defT[i][0] });
      const c = h("input", { type: "color", value: t?.color ?? defT[i][1] });
      return { row: h("div", { class: "arena-team-row" }, c, n), n, c };
    });
    const pass = h("input", { class: "arena-in", type: "password", maxLength: 40, placeholder: edit ? "••••" : "" });
    const evKey = h("input", { class: "arena-in", maxLength: 60, autocomplete: "off" });
    const logoIn = h("input", { class: "arena-in", type: "file", accept: "image/png,image/jpeg,image/webp" }) as HTMLInputElement;
    let logo: string | undefined;
    logoIn.addEventListener("change", () => {
      const f = logoIn.files?.[0];
      if (!f) return;
      shrinkLogo(f).then(
        (d) => (logo = d),
        () => this.flashMsg(tx("logoBad")),
      );
    });
    const touch = h("input", { type: "checkbox", checked: !!s.allowTouch });
    const hostPlays = h("input", { type: "checkbox", checked: s.hostPlays !== false, disabled: edit });
    const srv = this.serverField();
    const teamBox = h("div", { class: "arena-teams" }, lbl(tx("teamCount"), teamCount), lbl(tx("scoring"), scoring), ...teamRows.map((x) => x.row));
    const maxBox = lbl(tx("players"), maxP);
    const sync = () => {
      teamBox.hidden = format.value !== "team";
      maxBox.hidden = format.value === "duel";
      teamRows.forEach((x, i) => (x.row.hidden = i >= Number(teamCount.value)));
    };
    format.addEventListener("change", sync);
    teamCount.addEventListener("change", sync);
    sync();
    const collect = (): Partial<ArenaSettings> => ({
      game: game.value,
      durationS: Number(dur.value),
      difficulty: diff.value as ArenaSettings["difficulty"],
      format: format.value as ArenaSettings["format"],
      maxPlayers: format.value === "duel" ? 2 : Number(maxP.value),
      teamCount: Number(teamCount.value),
      teams: teamRows.slice(0, Number(teamCount.value)).map((x, i) => ({ id: `T${i + 1}`, name: x.n.value, color: x.c.value })),
      teamScoring: scoring.value as ArenaSettings["teamScoring"],
      allowTouch: touch.checked,
      hostPlays: hostPlays.checked,
      eventName: ev.value,
    });
    this.panel.replaceChildren(
      h("header", { class: "arena-head" }, h("h2", { text: edit ? tx("edit") : tx("create") }), h("button", { class: "arena-x", "aria-label": tx("back"), text: "✕", onclick: () => this.show(edit ? "lobby" : "hub") })),
      h(
        "div",
        { class: "arena-form" },
        lbl(tx("roomName"), name),
        lbl(tx("eventName"), ev),
        !edit && lbl(tx("yourName"), myName),
        lbl(tx("game"), game),
        lbl(tx("time"), dur),
        lbl(tx("diff"), diff),
        lbl(tx("format"), format),
        maxBox,
        teamBox,
        !edit && lbl(tx("password"), pass),
        !edit && lbl(tx("eventKey"), evKey),
        lbl(tx("logo"), logoIn),
        h("label", { class: "arena-chk" }, touch, h("span", { text: tx("allowTouch") })),
        !edit && h("label", { class: "arena-chk" }, hostPlays, h("span", { text: tx("hostPlays") })),
        !edit && h("details", { class: "arena-adv" }, h("summary", { text: tx("server") }), srv),
      ),
      h("p", { class: "arena-msg", role: "status", text: this.lastErr }),
      h("div", { class: "arena-actions" }, h("button", { class: "btn3d btn-ghost", text: tx("back"), onclick: () => this.show(edit ? "lobby" : "hub") }), h("button", {
        class: "btn3d btn-gold arena-big",
        text: edit ? tx("save") : tx("makeRoom"),
        onclick: () => {
          const st = collect();
          const challenge = this.hk.challengeFor(st.game!);
          if (edit) {
            this.client?.host("settings", { settings: st, name: name.value, challenge, ...(logo ? { logo } : {}) });
            this.show("lobby");
          } else {
            try {
              localStorage.setItem("punchcalm.arena.url", srv.value.trim());
            } catch {
              /* bỏ qua */
            }
            this.connect(srv.value.trim(), { name: myName.value, role: "player", create: { name: name.value, password: pass.value || undefined, eventKey: evKey.value.trim() || undefined, logo, settings: st, challenge } });
          }
        },
      })),
    );
  }

  // ------------------------------------------------------------ kết nối
  private connect(url: string, hello: Hello): void {
    this.lastErr = "";
    this.client?.close();
    const c = new ArenaClient(url);
    this.wire(c);
    c.connect(hello);
    this.client = c;
  }
  private resume(sess: { url: string; room: string; token: string }): void {
    const c = new ArenaClient(sess.url);
    this.wire(c);
    this.client = c;
    c.connect(null, sess);
  }
  private wire(c: ArenaClient): void {
    let welcomed = false;
    c.onRoom = (r) => {
      if (!welcomed) {
        welcomed = true;
        if (this.view === "hub" || this.view === "create" || this.view === "closed") this.show("lobby");
      }
      this.onRoom(r);
    };
    c.onScores = (s) => this.renderStrip(s);
    c.onStatus = (s) => this.onStatus(s);
    c.onError = (code, msg) => {
      if (code === "uneven_sum") this.pendingForce = true;
      msg = errText(code, msg);
      this.lastErr = msg;
      if (code === "session_gone" || code === "no_such_room" || code === "bad_password" || code === "room_full" || code === "locked") {
        if (!welcomed) {
          c.close();
          this.client = null;
          this.show("hub", "");
        }
      }
      this.flashMsg(msg);
    };
    c.onKicked = (msg) => {
      this.lastErr = msg;
      this.exitArena();
      this.show("hub", "");
      this.flashMsg(msg);
    };
  }
  private onStatus(s: NetStatus): void {
    document.body.dataset.arenaNet = s;
    if (s === "reconnecting" && !this.client?.room) this.flashMsg(tx("noServer"));
    if (this.view === "lobby") this.renderLobby();
    this.renderStrip(this.client?.scores ?? null);
  }
  private flashMsg(msg: string): void {
    const m = this.panel.querySelector(".arena-msg");
    if (m) m.textContent = msg;
    if (this.view === "match" || this.view === "result") {
      this.banner.textContent = msg;
      this.banner.hidden = false;
      setTimeout(() => (this.banner.hidden = true), 3500);
    }
  }

  // ------------------------------------------------------------ phòng thay đổi
  private me(r: ArenaRoom | null = this.client?.room ?? null): ArenaMember | null {
    const id = this.client?.you?.id;
    return r?.members.find((m) => m.id === id) ?? null;
  }
  /** tiếng máy này trước khi bàn điều khiển yêu cầu tắt (trả lại khi rời phòng / bỏ yêu cầu) */
  private mutedBefore: boolean | null = null;
  private applyDeviceMute(on: boolean): void {
    if (on && this.mutedBefore === null) {
      this.mutedBefore = sound.muted;
      sound.muted = true;
    } else if (!on && this.mutedBefore !== null) {
      sound.muted = this.mutedBefore;
      this.mutedBefore = null;
    }
  }
  private onRoom(r: ArenaRoom): void {
    this.applyDeviceMute(!!r.settings.muteDevices);
    const me = this.me(r);
    const playing = me?.role === "player" && !me.late;
    const mt = r.match;
    // trận mới bắt đầu → vào ván (chỉ người chơi đã Sẵn sàng)
    if ((r.state === "COUNTDOWN" || r.state === "PLAYING") && mt && playing && this.playingMatch !== mt.id && me.status === "ok") {
      void this.beginMatch(r);
    }
    // chủ phòng tạm dừng / chơi tiếp
    if (this.playingMatch && mt) {
      if (mt.pausedAt && !this.wasPaused) {
        this.wasPaused = true;
        this.hk.game.pause();
        this.banner.textContent = `⏸ ${tx("hostPaused")}`;
        this.banner.hidden = false;
      } else if (!mt.pausedAt && this.wasPaused) {
        this.wasPaused = false;
        this.banner.hidden = true;
        this.hk.game.resume();
      }
    }
    if ((r.state === "FINISHED" || r.state === "RESULT") && this.playingMatch) this.hk.game.finishNow();
    if (r.state === "RESULT") this.renderResult(r);
    else this.resultBox.hidden = true;
    if (["WAITING", "READY", "CREATED"].includes(r.state) && (this.playingMatch || this.view === "result" || this.view === "match")) {
      // trận mới / huỷ trận → về phòng chờ
      this.endMatchUi();
      this.hk.showHome();
      this.show("lobby");
    }
    if (this.view === "lobby") this.renderLobby();
    if (r.standings) this.renderStrip({ ...r.standings, state: r.state });
  }

  private net: { url: string; lanHttps: string[] } | null = null;
  /** địa chỉ LAN HTTPS do máy chủ báo (tự phát hiện IP) — null nếu trang đang mở bằng địa chỉ LAN được rồi */
  private lanBase(wsUrl: string): string | null {
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol !== "https:";
    if (!local) return null;
    if (this.net?.url !== wsUrl) {
      this.net = { url: wsUrl, lanHttps: [] };
      fetch(`${httpBase(wsUrl)}/arena/netinfo`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j && Array.isArray(j.lanHttps) && this.net?.url === wsUrl) {
            this.net.lanHttps = j.lanHttps.filter((x: unknown) => typeof x === "string" && /^https:\/\//.test(x));
            if (this.net.lanHttps.length && this.view === "lobby") this.renderLobby();
          }
        })
        .catch(() => {});
    }
    return this.net.lanHttps[0] ?? null;
  }

  // ------------------------------------------------------------ phòng chờ
  private renderLobby(): void {
    const c = this.client;
    const r = c?.room;
    if (!c || !r) {
      this.panel.replaceChildren(h("p", { class: "arena-msg", text: c?.status === "reconnecting" ? tx("noServer") : "…" }), h("button", { class: "btn3d btn-ghost", text: tx("back"), onclick: () => (this.exitArena(), this.show("hub")) }));
      return;
    }
    const me = this.me(r);
    const isHost = c.you?.host;
    const s = r.settings;
    const joinUrl = (() => {
      // máy chủ trên localhost: QR phải trỏ tới địa chỉ LAN HTTPS thật (điện thoại không mở được "localhost")
      const lan = this.lanBase(c.url);
      const u = new URL(lan ?? location.href);
      u.search = "";
      u.hash = "";
      u.searchParams.set("room", r.code);
      if (!lan && c.url !== `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/arena/ws`) u.searchParams.set("arena", c.url);
      return u.toString();
    })();
    const players = r.members.filter((m) => m.role === "player");
    const readyN = players.filter((m) => m.ready).length;
    const card = (m: ArenaMember) => {
      const team = s.teams.find((t) => t.id === m.team);
      const mine = m.id === me?.id;
      return h(
        "div",
        { class: `arena-member${m.ready ? " is-ready" : ""}${m.connected ? "" : " is-off"}${mine ? " is-me" : ""}`, style: team ? `--team:${team.color}` : "" },
        h("div", { class: "am-top" }, h("span", { class: "am-id", text: m.fighter }), h("span", { class: `am-net ${m.connected ? "on" : "off"}`, title: m.connected ? tx("online") : tx("offline") }), r.hostId === m.id && h("span", { class: "am-tag", text: tx("host") })),
        h("b", { class: "am-name", text: m.name + (mine ? ` (${tx("you")})` : "") }),
        h("div", { class: "am-st" }, h("span", { class: `am-cam ${m.camera}`, text: m.camera === "ok" ? `📷 ${tx("camOk")}` : m.camera === "touch" ? `👆 ${tx("camTouch")}` : tx("camNone") }), h("span", { class: `am-ready ${m.ready ? "on" : ""}`, text: m.late ? tx("late") : m.ready ? `✓ ${tx("ready")}` : tx("notReady") })),
        isHost &&
          !mine &&
          h(
            "div",
            { class: "am-host" },
            s.format === "team" && m.role === "player" && sel(s.teams.map((t) => [t.id, t.name]), m.team ?? "", (v) => c.host("team", { member: m.id, team: v })),
            h("button", { class: "am-btn", text: tx("makeHost"), onclick: () => c.host("transfer", { member: m.id }) }),
            h("button", { class: "am-btn danger", text: tx("kick"), onclick: () => c.host("kick", { member: m.id }) }),
          ),
      );
    };
    let grid: HTMLElement;
    if (s.format === "team") {
      grid = h(
        "div",
        { class: "arena-teamgrid" },
        ...s.teams.map((t) => h("div", { class: "arena-teamcol", style: `--team:${t.color}` }, h("h4", { text: `${t.name} · ${players.filter((m) => m.team === t.id).length}` }), ...players.filter((m) => m.team === t.id).map(card))),
        players.some((m) => !m.team) && h("div", { class: "arena-teamcol" }, h("h4", { text: "—" }), ...players.filter((m) => !m.team).map(card)),
      );
    } else grid = h("div", { class: "arena-grid" }, ...players.map(card));
    const spectators = r.members.filter((m) => m.role !== "player");
    const warn = r.warnings.filter((w) => isHost || w === "touch_players").map((w) => h("li", { text: tx(`warn_${w}` as keyof (typeof L)["vi"]) ?? w }));
    const inMatch = ["COUNTDOWN", "PLAYING", "FINISHED"].includes(r.state);
    const myBar: (HTMLElement | false | null)[] = [];
    if (me?.role === "player" && !inMatch) {
      if (!me.ready) {
        myBar.push(
          h("button", { class: "btn3d btn-gold arena-big", text: this.readyBusy ? tx("checking") : tx("checkCam"), disabled: this.readyBusy, onclick: () => void this.readyCamera() }),
          s.allowTouch &&
            h("button", {
              class: "btn3d btn-ghost",
              text: tx("readyTouch"),
              onclick: () => {
                this.hk.useTouch();
                c.ready(true, "touch");
              },
            }),
        );
      } else myBar.push(h("button", { class: "btn3d btn-ghost", text: tx("unready"), onclick: () => c.ready(false, me.camera) }));
    }
    if (me?.late && inMatch) myBar.push(h("p", { class: "arena-hint", text: tx("playingNow") }));
    const hostBar: (HTMLElement | false | null)[] = [];
    if (isHost && !inMatch) {
      hostBar.push(
        h("button", {
          class: "btn3d btn-gold arena-big arena-start",
          text: this.pendingForce ? tx("startForce") : tx("start"),
          disabled: r.state !== "READY",
          onclick: () => {
            c.host("start", { force: this.pendingForce });
            this.pendingForce = false;
          },
        }),
      );
    }
    const tools =
      isHost && !inMatch
        ? h(
            "div",
            { class: "arena-tools" },
            h("button", { class: "am-btn", text: `⚙ ${tx("edit")}`, onclick: () => this.show("edit") }),
            s.format === "team" && h("button", { class: "am-btn", text: `🔀 ${tx("shuffle")}`, onclick: () => c.host("shuffle") }),
            h("button", { class: "am-btn", text: r.locked ? `🔓 ${tx("unlock")}` : `🔒 ${tx("lock")}`, onclick: () => c.host("lock", { on: !r.locked }) }),
          )
        : null;
    if (isHost && inMatch) hostBar.push(h("button", { class: "btn3d btn-ghost", text: tx("end"), onclick: () => c.host("end") }));
    this.panel.replaceChildren(
      h(
        "header",
        { class: "arena-head" },
        logoUrl(c.url, r) && h("img", { class: "arena-logo", src: logoUrl(c.url, r), alt: "" }),
        h("div", {}, h("h2", { text: `${tx("lobby")} · ${s.format === "duel" ? tx("duel") : s.format === "ffa" ? `${tx("ffa")}` : tx("team")}` }), h("p", { text: `${r.name}${s.eventName ? " · " + s.eventName : ""}` })),
        h("button", { class: "arena-x", "aria-label": tx("close"), text: "✕", onclick: () => this.closeUi() }),
      ),
      h(
        "div",
        { class: "arena-lobby" },
        h(
          "aside",
          { class: "arena-join" },
          h("p", { class: "arena-codelbl", text: lang() === "en" ? "ROOM CODE" : "MÃ PHÒNG" }),
          h("p", { class: "arena-code", text: `${r.code.slice(0, 3)} ${r.code.slice(3)}` }),
          h("div", { class: "arena-qr", html: safeQr(joinUrl), title: joinUrl }),
          h("p", { class: "arena-hint", text: tx("scanToJoin") }),
          h("button", {
            class: "am-btn",
            text: tx("copy"),
            onclick: async (e: Event) => {
              try {
                await navigator.clipboard.writeText(joinUrl);
                (e.target as HTMLElement).textContent = tx("copied");
              } catch {
                prompt(tx("copy"), joinUrl);
              }
            },
          }),
          h("ul", { class: "arena-facts" }, h("li", { text: `🎮 ${gameName(s.game)}${r.challengeTitle ? " — " + r.challengeTitle : ""}` }), h("li", { text: `⏱ ${s.durationS}s · ${s.difficulty}` }), s.format === "team" && h("li", { text: `👥 ${s.teams.length} · ${tx(s.teamScoring)}` }), h("li", { text: `${r.locked ? "🔒" : "🔓"} ${players.length}/${s.maxPlayers} ${tx("inRoom")} · ${readyN} ${tx("ready")}` }), s.allowTouch && h("li", { text: `👆 ${tx("allowTouch")}` })),
          h("p", { class: `arena-net ${c.status}`, text: c.status === "online" ? `● ${tx("online")}` : `○ ${tx("offline")}…` }),
        ),
        h("section", { class: "arena-main" }, tools, grid, spectators.length > 0 && h("p", { class: "arena-hint", text: `👀 ${spectators.map((m) => (m.role === "host-only" ? `${m.name} (${tx("host")})` : m.name)).join(", ")}` }), warn.length > 0 && h("ul", { class: "arena-warn" }, ...warn), h("p", { class: "arena-msg", role: "status", text: this.lastErr }), h("p", { class: "arena-hint", text: inMatch ? "" : isHost ? "" : tx("waitingHost") }), h("p", { class: "arena-hint small", text: tx("privacy") })),
      ),
      h("div", { class: "arena-actions" }, h("button", { class: "btn3d btn-ghost", text: tx("leave"), onclick: () => this.leave() }), ...myBar, ...hostBar),
    );
  }

  private async readyCamera(): Promise<void> {
    const c = this.client;
    if (!c || this.readyBusy) return;
    this.hk.unlockAudio();
    if (!window.isSecureContext) {
      this.lastErr = tx("httpsNeeded");
      return this.renderLobby();
    }
    this.readyBusy = true;
    this.renderLobby();
    try {
      await this.hk.checkCamera();
      c.ready(true, "ok");
      this.lastErr = "";
    } catch (e) {
      this.lastErr = `${tx("camFail")}: ${(e as Error)?.message ?? ""}`;
    } finally {
      this.readyBusy = false;
      this.renderLobby();
    }
  }

  // ------------------------------------------------------------ trong trận
  private async beginMatch(r: ArenaRoom): Promise<void> {
    const c = this.client!;
    const mt = r.match!;
    this.playingMatch = mt.id;
    this.finalSent = null;
    this.base = r.state === "PLAYING" ? (this.me(r)?.score ?? 0) : 0;
    this.baseHits = r.state === "PLAYING" ? (this.me(r)?.hits ?? 0) : 0;
    this.wasPaused = false;
    c.resetMatch();
    const g = this.hk.game;
    if (g.state !== "menu" && g.state !== "over") g.abort();
    if (this.hk.inputKind() === "none") {
      const me = this.me(r);
      if (me?.camera === "touch") this.hk.useTouch();
      else await this.hk.checkCamera().catch(() => this.hk.useTouch());
    }
    this.hk.applyChallenge(mt.settings.game, c.challenge);
    g.options = { ...g.options, durationS: mt.settings.durationS, difficulty: mt.settings.difficulty, seed: mt.seed, playAtPerf: c.toPerf(mt.startAt) };
    this.closeUi();
    this.view = "match";
    this.resultBox.hidden = true;
    this.hk.hideHome();
    document.body.classList.add("arena-playing");
    g.reserveCap = 0.5; // dải điểm Arena chiếm thêm chỗ phía trên → cho vùng cấm sâu hơn thay vì đè mục tiêu
    this.strip.hidden = false;
    await g.start();
    clearInterval(this.tickTimer);
    this.tickTimer = window.setInterval(() => this.tick(), 200);
  }
  private tick(): void {
    const c = this.client;
    const r = c?.room;
    const mt = r?.match;
    if (!c || !mt || mt.id !== this.playingMatch) return;
    const g = this.hk.game;
    const st = g.score.stats;
    // chỉ gửi khi đang thật sự chơi (tạm dừng / mất camera / đếm ngược: máy chủ cũng không nhận)
    if (g.state === "playing" && !mt.pausedAt) c.reportScore(mt.id, this.payload());
    // máy chủ quyết định hết giờ (kể cả khi máy này đang tạm dừng / mất camera)
    const now = c.serverNow();
    if (!mt.pausedAt && now >= mt.endAt && g.state !== "over" && g.state !== "menu") g.finishNow();
    document.body.classList.toggle("arena-climax", !mt.pausedAt && now >= mt.endAt - 10_000 && now < mt.endAt);
    void st;
  }
  private payload() {
    const st = this.hk.game.score.stats;
    const shown = st.targetsHit + st.targetsMissed;
    return { score: this.base + Math.max(0, Math.round(st.score)), hits: this.baseHits + st.targetsHit, combo: st.maxCombo, acc: shown ? Math.round((st.targetsHit / shown) * 100) : 0 };
  }
  /** main.ts gọi khi một ván kết thúc — nếu là ván Arena thì gửi điểm CHỐT */
  roundEnded(r: RoundResult): void {
    const c = this.client;
    const mt = c?.room?.match;
    if (!c || !mt || this.playingMatch !== mt.id || this.finalSent === mt.id) return;
    this.finalSent = mt.id;
    const p = this.payload();
    c.reportFinal(mt.id, { ...p, score: this.base + Math.max(0, Math.round(r.stats.score)) });
    clearInterval(this.tickTimer);
    document.body.classList.remove("arena-climax");
    this.banner.textContent = tx("finalWait");
    this.banner.hidden = false;
  }
  private endMatchUi(): void {
    this.playingMatch = null;
    clearInterval(this.tickTimer);
    document.body.classList.remove("arena-playing", "arena-climax");
    this.strip.hidden = true;
    this.banner.hidden = true;
    const g = this.hk.game;
    if (g.state !== "menu" && g.state !== "over") g.abort();
    g.options = { ...g.options, playAtPerf: undefined, seed: undefined };
    g.reserveCap = 0.4;
  }

  private renderStrip(s: (Standings & { state?: string }) | null): void {
    if (!s || !this.client || this.strip.hidden) return;
    const myId = this.client.you?.id;
    const me = s.players.find((p) => p.id === myId);
    const net = this.client.status === "online" ? "" : `<span class="as-net">⚠ ${esc(tx("offline"))}</span>`;
    let html = "";
    if (s.format === "team" && s.teams.length) {
      const max = Math.max(1, ...s.teams.map((t) => t.score));
      html = s.teams
        .map((t) => {
          const mine = me && me.team === t.id;
          return `<div class="as-team${mine ? " mine" : ""}" style="--team:${esc(t.color)}"><span class="as-n">${esc(t.name)}</span><span class="as-bar"><i style="width:${Math.round((t.score / max) * 100)}%"></i></span><b>${fmt(t.score)}</b></div>`;
        })
        .join("");
    } else {
      html = s.players
        .slice(0, 6)
        .map((p) => `<div class="as-p${p.id === myId ? " mine" : ""}${p.connected === false ? " off" : ""}"><span class="as-r">${p.rank ?? "–"}</span><span class="as-n">${esc(p.id === myId ? tx("you") : p.name)}</span><b>${fmt(p.score)}</b></div>`)
        .join("");
    }
    let gapTxt = "";
    if (me && me.status === "ok") {
      const list = s.format === "team" ? s.teams : s.players;
      const mine = s.format === "team" ? s.teams.find((t) => t.id === me.team) : me;
      const others = list.filter((x) => x !== mine && x.status === "ok");
      if (mine && others.length) {
        const best = Math.max(...others.map((o) => o.score));
        const d = mine.score - best;
        gapTxt = d === 0 ? tx("tie") : d > 0 ? `+${fmt(d)} ${tx("lead")}` : `${fmt(d)} ${tx("behind")}`;
      }
    }
    this.strip.innerHTML = `<div class="as-list">${html}</div>${gapTxt ? `<div class="as-gap">${esc(gapTxt)}</div>` : ""}${net}${this.client.you?.host ? `<button class="as-ctl" data-a="${this.client.room?.match?.pausedAt ? "resume" : "pause"}" title="${esc(this.client.room?.match?.pausedAt ? tx("resume") : tx("pause"))}" aria-label="${esc(this.client.room?.match?.pausedAt ? tx("resume") : tx("pause"))}">${this.client.room?.match?.pausedAt ? ICON_PLAY : ICON_PAUSE}</button><button class="as-ctl" data-a="end" title="${esc(tx("end"))}" aria-label="${esc(tx("end"))}">${ICON_STOP}</button>` : ""}`;
    this.strip.querySelectorAll<HTMLButtonElement>(".as-ctl").forEach((b) => (b.onclick = () => this.client?.host(b.dataset.a!)));
  }

  // ------------------------------------------------------------ kết quả
  private renderResult(r: ArenaRoom): void {
    const res = r.result;
    const c = this.client;
    if (!res || !c) return;
    this.banner.hidden = true;
    this.view = "result";
    const isHost = c.you?.host;
    const myId = c.you?.id;
    const s = r.match?.settings ?? r.settings;
    const status = (p: Standing) => (p.status === "ok" ? "" : tx(p.status as "forfeit"));
    const flags = (p: Standing) =>
      (p.flags ?? []).map((f) => (f === "disconnected" && p.drops ? `${tx("flag_disconnected")} ×${p.drops} (~${Math.round((p.lostMs ?? 0) / 1000)}s)` : tx(`flag_${f}` as keyof (typeof L)["vi"]) ?? f)).join(", ");
    const pRow = (p: Standing) =>
      h(
        "li",
        { class: `ar-row${p.id === myId ? " mine" : ""}${p.status !== "ok" ? " out" : ""}`, style: p.team ? `--team:${s.teams.find((t) => t.id === p.team)?.color ?? "#888"}` : "" },
        h("span", { class: "ar-rank", text: p.rank ? String(p.rank) : "–" }),
        h("span", { class: "ar-name" }, h("b", { text: p.name }), h("small", { text: [p.fighter, status(p), flags(p) && `⚠ ${flags(p)}`].filter(Boolean).join(" · ") })),
        h("span", { class: "ar-score", text: fmt(p.score) }),
        isHost && h("button", { class: "am-btn", text: p.status === "void" ? tx("unvoid") : tx("voidP"), onclick: () => c.host("void", { member: p.id, on: p.status !== "void" }) }),
      );
    const winner = s.format === "team" ? res.teams[0] : res.players[0];
    const tie = s.format === "team" ? res.teams.length > 1 && res.teams[1].rank === 1 : res.players.length > 1 && res.players[1].rank === 1;
    this.resultBox.replaceChildren(
      h(
        "div",
        { class: "ar-inner" },
        h("p", { class: "ar-kicker", text: `${r.name}${s.eventName ? " · " + s.eventName : ""} · ${gameName(s.game)} · ${s.durationS}s` }),
        h("h2", { class: "ar-title", text: tx("result") }),
        winner && h("p", { class: "ar-winner", style: winner.color ? `--team:${winner.color}` : "", text: tie ? `🤝 ${tx("tie")}` : `🏆 ${winner.name} — ${fmt(winner.score)}` }),
        res.gap != null && !tie && h("p", { class: "ar-gap", text: `${tx("gap")}: ${fmt(res.gap)}` }),
        s.format === "team" &&
          h(
            "ol",
            { class: "ar-teams" },
            ...res.teams.map((t) =>
              h("li", { class: "ar-team", style: `--team:${t.color}` }, h("span", { class: "ar-rank", text: String(t.rank ?? "–") }), h("b", { text: t.name }), h("small", { text: `${t.members ?? 0} ${tx("members")} · ${tx(res.teamScoring as "sum")}${res.teamScoring !== "sum" ? ` (${tx("total")} ${fmt(t.total ?? 0)})` : ""}` }), h("span", { class: "ar-score", text: fmt(t.score) })),
            ),
          ),
        h("ol", { class: "ar-players" }, ...res.players.map(pRow)),
        h("p", { class: `ar-confirm ${res.confirmed ? "ok" : ""}`, text: res.confirmed ? tx("confirmed") : tx("unconfirmed") }),
        h(
          "div",
          { class: "arena-actions" },
          isHost && !res.confirmed && h("button", { class: "btn3d btn-violet", text: tx("confirm"), onclick: () => c.host("confirm") }),
          isHost && h("button", { class: "btn3d btn-gold arena-big", text: tx("again"), onclick: () => c.host("again") }),
          h("button", { class: "btn3d btn-ghost", text: tx("csv"), onclick: () => this.downloadCsv() }),
          h("button", { class: "btn3d btn-ghost", text: tx("leave"), onclick: () => this.leave() }),
        ),
      ),
    );
    this.resultBox.hidden = false;
  }
  private async downloadCsv(): Promise<void> {
    const c = this.client;
    const r = c?.room;
    if (!c || !r) return;
    try {
      // phiên gửi trong header Authorization — không nằm trong URL (lịch sử trình duyệt, log máy chủ, proxy)
      const res = await fetch(`${httpBase(c.url)}/arena/api/rooms/${r.code}/results.csv`, { headers: { Authorization: `Bearer ${c.you?.token ?? ""}` }, cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `punchcalm-phong-${r.code}.csv`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      this.flashMsg(tx("csvFail"));
    }
  }

  // ------------------------------------------------------------ rời phòng
  leave(): void {
    if (this.playingMatch) this.client?.send({ t: "forfeit" });
    this.client?.leave();
    this.exitArena();
    this.closeUi();
    this.hk.showHome();
  }
  private exitArena(): void {
    this.applyDeviceMute(false);
    this.endMatchUi();
    this.client?.close();
    this.client = null;
    this.resultBox.hidden = true;
    delete document.body.dataset.arenaNet;
  }
}

function lbl(text: string, input: HTMLElement): HTMLElement {
  return h("label", { class: "arena-fld" }, h("span", { text }), input);
}
function sel(opts: string[][], value: string, onchange?: (v: string) => void): HTMLSelectElement {
  const s = h("select", { class: "arena-in" }, ...opts.map(([v, t]) => h("option", { value: v, text: t })));
  s.value = value;
  if (onchange) s.addEventListener("change", () => onchange(s.value));
  return s;
}
/** thu nhỏ logo trên máy (≤ 320 px, WebP/JPEG) để gửi máy chủ — ảnh doanh nghiệp, KHÔNG phải ảnh người chơi */
function shrinkLogo(f: File): Promise<string> {
  return new Promise((res, rej) => {
    if (f.size > 8 * 1024 * 1024) return rej(new Error("big"));
    const img = new Image();
    const u = URL.createObjectURL(f);
    img.onload = () => {
      URL.revokeObjectURL(u);
      const k = Math.min(1, 320 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.width * k));
      cv.height = Math.max(1, Math.round(img.height * k));
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      for (const q of [0.85, 0.7, 0.5]) {
        let d = cv.toDataURL("image/webp", q);
        if (!d.startsWith("data:image/webp")) d = cv.toDataURL("image/png");
        if (d.length <= 80000) return res(d);
      }
      rej(new Error("big"));
    };
    img.onerror = () => (URL.revokeObjectURL(u), rej(new Error("bad")));
    img.src = u;
  });
}
function safeQr(url: string): string {
  try {
    return qrSvg(url);
  } catch {
    return "";
  }
}
