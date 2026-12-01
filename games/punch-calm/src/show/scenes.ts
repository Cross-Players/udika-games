/**
 * CẢNH TRÌNH CHIẾU (dùng chung): Màn LED, ô PREVIEW và ô PROGRAM trên bàn điều khiển vẽ CÙNG một mã → điều thấy ở
 * PROGRAM đúng là điều đang trên LED. Mọi kích thước theo đơn vị container (cqw/cqh) → đúng mọi tỉ lệ 16:9 … 32:9, 4K.
 * Không có nút, menu, thông báo quản trị, dữ liệu riêng tư. Chữ do người dùng nhập luôn được thoát HTML.
 */
import type { ArenaLive, ArenaStanding, Live, Params, Program, Scene, SoloLive } from "./client";
import { qrSvg } from "../mp/qr";
import { assetUrl } from "../baseUrl";

export const GAME_NAME: Record<string, { vi: string; en: string }> = {
  smash: { vi: "Phá vỡ rào cản", en: "Smash Breaker" },
  bag: { vi: "Đấm bay điều tiêu cực", en: "Boxing Bag" },
  rush: { vi: "Chinh phục giá trị cốt lõi", en: "Target Rush" },
  boss: { vi: "Đánh bại thách thức", en: "Boss Fight" },
  hunt: { vi: "Săn lương tháng 13", en: "Salary Hunter" },
  dodge: { vi: "Né găng lò xo", en: "Dodge Master" },
  clown: { vi: "Punch Clown", en: "Punch Clown" },
};
const GAME_GOAL: Record<string, { vi: string; en: string }> = {
  clown: { vi: "Chú hề bật lên từ hộp quà — đấm trúng mặt trước khi chú thụt xuống.", en: "Clowns pop out of gift boxes — hit their face before they duck back in." },
  bag: { vi: "Đấm liên tục vào bao cát mang thông điệp — đủ số cú thì bao bay đi.", en: "Pound the message-carrying sandbags — enough hits and the bag flies off." },
  rush: { vi: "Mục tiêu sáng lên khắp màn hình — đấm đúng mục tiêu đang sáng thật nhanh.", en: "Targets light up all over the screen — hit the lit one fast." },
  smash: { vi: "Phá vỡ từng bức tường khối — khối cứng cần nhiều cú, khối vàng thưởng lớn.", en: "Smash wall after wall — tough blocks need more hits, golden blocks pay big." },
  boss: { vi: "Đấm vào điểm yếu khi Boss mở thủ, rút cạn năng lượng trước khi hết giờ.", en: "Strike the weak points when the Boss opens up and drain its energy in time." },
  hunt: { vi: "Túi lương, phong bì, xu vàng xuất hiện khắp nơi — đấm trúng để thu thập.", en: "Salary bags, envelopes and coins appear everywhere — punch them to collect." },
  dodge: { vi: "Nghiêng đầu hoặc cúi người để né găng lò xo, giữ chuỗi né thật dài.", en: "Lean or duck to dodge the spring gloves and keep your dodge streak going." },
};
const T = {
  vi: {
    welcome: "CHÀO MỪNG",
    guide: "CÁCH CHƠI",
    step1: "Đứng cách màn hình 1,5–2,5 m, thấy rõ nửa người trên",
    step3: "Đấm nhanh, chính xác — giữ combo để nhân điểm",
    scan: "Quét mã để tham gia",
    room: "MÃ PHÒNG",
    players: "người chơi",
    vs: "VS",
    get: "CHUẨN BỊ",
    leaderboard: "BẢNG XẾP HẠNG",
    result: "KẾT QUẢ",
    unconfirmed: "KẾT QUẢ TẠM — CHỜ TRỌNG TÀI XÁC NHẬN",
    confirmed: "KẾT QUẢ CHÍNH THỨC",
    honor: "VINH DANH",
    champion: "VÔ ĐỊCH",
    coChampion: "ĐỒNG VÔ ĐỊCH",
    break: "GIẢI LAO",
    end: "CẢM ƠN QUÝ VỊ",
    paused: "TẠM DỪNG",
    countdown: "BẮT ĐẦU SAU",
    live: "TRỰC TIẾP",
    provisional: "ĐIỂM TẠM THỜI",
    noData: "Chưa có kết quả",
    score: "ĐIỂM",
    combo: "COMBO",
    time: "THỜI GIAN",
    pts: "điểm",
    waiting: "Đang chờ người chơi…",
    next: "Lượt tiếp theo",
    ready: "SẴN SÀNG",
    standby: "",
  },
  en: {
    welcome: "WELCOME",
    guide: "HOW TO PLAY",
    step1: "Stand 1.5–2.5 m from the screen, upper body clearly visible",
    step3: "Punch fast and accurately — keep the combo to multiply points",
    scan: "Scan to join",
    room: "ROOM CODE",
    players: "players",
    vs: "VS",
    get: "GET READY",
    leaderboard: "LEADERBOARD",
    result: "RESULTS",
    unconfirmed: "PROVISIONAL — AWAITING REFEREE CONFIRMATION",
    confirmed: "OFFICIAL RESULTS",
    honor: "HALL OF FAME",
    champion: "CHAMPION",
    coChampion: "CO-CHAMPIONS",
    break: "BREAK TIME",
    end: "THANK YOU",
    paused: "PAUSED",
    countdown: "STARTING IN",
    live: "LIVE",
    provisional: "PROVISIONAL SCORE",
    noData: "No results yet",
    score: "SCORE",
    combo: "COMBO",
    time: "TIME",
    pts: "pts",
    waiting: "Waiting for players…",
    next: "Next player",
    ready: "READY",
    standby: "",
  },
};
type Dict = (typeof T)["vi"];

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const safeColor = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#6d5cff");
const media = (id: string) => (id && /^[a-f0-9]{16,64}\.[a-z0-9]+$/.test(id) ? assetUrl(`show/media/${id}`) : "");
const fmt = (n: number, lang: string) => Math.round(n).toLocaleString(lang === "en" ? "en-US" : "vi-VN");
const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export interface SceneOpts {
  /** PREVIEW: im lặng, video dừng ở khung đầu, đồng hồ đếm ngược đứng yên */
  preview: boolean;
  /** ô PROGRAM trên bàn điều khiển: chạy như LED nhưng KHÔNG phát tiếng (âm thanh chỉ từ LED) */
  muted?: boolean;
  serverNow: () => number;
  /** địa chỉ tham gia phòng (LAN HTTPS) cho QR */
  joinBase: string | null;
  /** cảnh gameplay SOLO trên LED: để trống vùng giữa cho cửa sổ game (iframe) phía dưới */
  stageHole: boolean;
}

/** Vẽ một cảnh vào root; trả về hàm cập nhật dữ liệu trực tiếp (điểm, đồng hồ) — không vẽ lại cả cảnh */
export function renderScene(root: HTMLElement, prog: Pick<Program, "scene" | "p" | "takenAt">, live: Live, o: SceneOpts): (live: Live) => void {
  const p = prog.p;
  const L = T[p.lang === "en" ? "en" : "vi"];
  const kv = media(p.kv);
  const logo = media(p.logo);
  const bg = kv ? `<div class="sc-bg" style="background-image:url('${kv}')"></div>` : `<div class="sc-bg sc-bg-default"></div>`;
  const logoHtml = logo ? `<img class="sc-logo" src="${logo}" alt="">` : "";
  root.className = `sc sc-${prog.scene}`;
  root.dataset.scene = prog.scene;
  const body = SCENES[prog.scene] ? SCENES[prog.scene](p, live, L, o, prog) : { html: "" };
  root.innerHTML = `${prog.scene === "gameplay" && o.stageHole ? "" : bg}<div class="sc-safe">${prog.scene === "kv" || prog.scene === "video" || prog.scene === "standby" || (prog.scene === "gameplay" && o.stageHole) ? "" : `<div class="sc-top">${logoHtml}</div>`}${body.html}</div>`;
  fitAll(root);
  const up = body.update;
  if (up) up(root, live);
  return (l) => {
    if (up) up(root, l);
  };
}

interface Built {
  html: string;
  update?: (root: HTMLElement, live: Live) => void;
}
type SceneFn = (p: Params, live: Live, L: Dict, o: SceneOpts, prog: Pick<Program, "scene" | "p" | "takenAt">) => Built;

const SCENES: Record<Scene, SceneFn> = {
  standby: (p) => ({ html: `<div class="sc-center sc-standby">${media(p.logo) ? `<img class="sc-logo-xl" src="${media(p.logo)}" alt="">` : `<div class="sc-brand fit" data-max="9">${esc(p.title || "PUNCH CALM")}</div>`}</div>` }),
  welcome: (p, _l, L) => ({
    html: `<div class="sc-center"><div class="sc-kicker">${L.welcome}</div><div class="sc-title fit" data-max="11">${esc(p.title)}</div>${p.subtitle ? `<div class="sc-sub fit" data-max="4.2">${esc(p.subtitle)}</div>` : ""}${p.message ? `<div class="sc-msg">${esc(p.message)}</div>` : ""}</div>`,
  }),
  kv: (p) => ({ html: `<div class="sc-kv">${media(p.kv) ? `<img src="${media(p.kv)}" alt="">` : `<div class="sc-title fit" data-max="10">${esc(p.title)}</div>`}${media(p.logo) ? `<img class="sc-kv-logo" src="${media(p.logo)}" alt="">` : ""}</div>` }),
  video: (p, _l, _L, o) => ({
    html: media(p.video)
      ? `<video class="sc-video" src="${media(p.video)}" ${o.preview ? "muted preload=metadata" : `autoplay muted playsinline ${p.videoLoop ? "loop" : ""}`}></video>`
      : `<div class="sc-center"><div class="sc-title fit" data-max="9">${esc(p.title)}</div></div>`,
  }),
  guide: (p, _l, L) => {
    const lang = p.lang === "en" ? "en" : "vi";
    const g = GAME_NAME[p.game]?.[lang] ?? p.game;
    return {
      html: `<div class="sc-guide"><div class="sc-kicker">${L.guide}</div><div class="sc-title fit" data-max="8">${esc(g)}</div><ol class="sc-steps"><li><b>1</b><span>${L.step1}</span></li><li><b>2</b><span>${esc(GAME_GOAL[p.game]?.[lang] ?? "")}</span></li><li><b>3</b><span>${L.step3}</span></li></ol></div>`,
    };
  },
  lobby: (p, live, L, o) => {
    const a = live.arena;
    const join = a && o.joinBase ? `${o.joinBase}${o.joinBase.includes("?") ? "&" : "?"}room=${a.code}` : "";
    let qr = "";
    try {
      qr = p.showQr && join ? qrSvg(join) : "";
    } catch {
      qr = "";
    }
    return {
      html: `<div class="sc-lobby"><div class="sc-lobby-main"><div class="sc-kicker">${esc(a ? (GAME_NAME[a.settings.game]?.[p.lang === "en" ? "en" : "vi"] ?? "") : "")}</div><div class="sc-title fit" data-max="7">${esc(p.title)}</div><div class="sc-plist" data-live="plist"></div></div>${a ? `<aside class="sc-join">${qr ? `<div class="sc-qr">${qr}</div><div class="sc-hint">${L.scan}</div>` : ""}<div class="sc-hint">${L.room}</div><div class="sc-code">${esc(a.code.slice(0, 3))} ${esc(a.code.slice(3))}</div></aside>` : ""}</div>`,
      update: (root, l) => {
        const box = root.querySelector<HTMLElement>('[data-live="plist"]');
        if (!box) return;
        const ps = l.arena?.players ?? [];
        box.innerHTML = ps.length ? ps.map((x) => `<div class="sc-pchip${x.ready ? " ready" : ""}${x.connected ? "" : " off"}">${esc(x.name)}${x.ready ? ` <i>✓</i>` : ""}</div>`).join("") : `<div class="sc-hint">${L.waiting}</div>`;
      },
    };
  },
  teams: (p, _l, L) => {
    const ts = p.teams.slice(0, 8);
    const card = (t: Params["teams"][number]) => `<div class="sc-team" style="--c:${safeColor(t.color)}">${media(t.logo) ? `<img src="${media(t.logo)}" alt="">` : ""}<div class="sc-tname fit" data-max="7" data-lines="2">${esc(t.name)}</div></div>`;
    return { html: `<div class="sc-teams n${ts.length}">${ts.map((t, i) => (i ? `<div class="sc-vs">${L.vs}</div>` : "") + card(t)).join("")}</div>` };
  },
  countdown: (p, _l, L, o, prog) => {
    const end = (prog.takenAt || o.serverNow()) + p.countdownS * 1000;
    return {
      html: `<div class="sc-center"><div class="sc-kicker">${esc(p.title)}</div><div class="sc-sub">${L.countdown}</div><div class="sc-count" data-live="count">${o.preview ? p.countdownS : ""}</div></div>`,
      update: (root) => {
        if (o.preview) return;
        const el = root.querySelector<HTMLElement>('[data-live="count"]');
        if (!el) return;
        const left = end - o.serverNow();
        const v = left > 0 ? (left > 60_000 ? clock(left) : String(Math.ceil(left / 1000))) : L.get;
        if (el.textContent !== v) el.textContent = v;
      },
    };
  },
  gameplay: (p, live, L, o) => (p.mode === "solo" ? soloGameplay(p, L, o) : arenaGameplay(p, live, L, o)),
  leaderboard: (p, _live, L) => ({
    html: `<div class="sc-board-wrap"><div class="sc-kicker">${L.leaderboard}</div><div class="sc-title fit" data-max="5.5">${esc(p.title)}</div><div class="sc-board" data-live="board"></div><div class="sc-note" data-live="note"></div></div>`,
    update: (root, l) => boardUpdate(root, l, p, L, "board"),
  }),
  result: (p, _live, L) => ({
    html: `<div class="sc-board-wrap"><div class="sc-kicker" data-live="rk">${L.result}</div><div class="sc-title fit" data-max="5.5">${esc(p.title)}</div><div class="sc-board" data-live="board"></div><div class="sc-note" data-live="note"></div></div>`,
    update: (root, l) => boardUpdate(root, l, p, L, "result"),
  }),
  honor: (p, live, L) => {
    const all = honorList(p, live);
    // HOÀ ĐIỂM hạng nhất → đồng vô địch (không chọn bừa một người)
    const champs = all.filter((x, i) => (x.rank ?? i + 1) === 1);
    const top = all.slice(0, Math.max(p.honorTop, champs.length));
    const w = champs.length > 1 ? { name: champs.map((c) => c.name).join(" · "), score: champs[0].score, color: champs[0].color } : top[0];
    const rest = top.slice(Math.max(1, champs.length));
    return {
      html: `<div class="sc-honor"><div class="sc-confetti" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i style="--i:${i};left:${(i * 37) % 100}%;animation-duration:${(2.6 + ((i * 53) % 17) / 10).toFixed(1)}s;animation-delay:-${((i * 29) % 40) / 10}s"></i>`).join("")}</div><div class="sc-kicker">${L.honor}</div>${
        w ? `<div class="sc-champ" style="--c:${safeColor(w.color ?? "#ffcc29")}"><div class="sc-crown">🏆 ${champs.length > 1 ? L.coChampion : L.champion}</div><div class="sc-title fit" data-max="10">${esc(w.name)}</div><div class="sc-score">${fmt(w.score, p.lang)} <small>${L.pts}</small></div></div>` : `<div class="sc-sub">${L.noData}</div>`
      }${rest.length ? `<div class="sc-podium">${rest.map((x, i) => `<div class="sc-pod"><b>${x.rank ?? i + 2}</b><span class="fit" data-max="3.2">${esc(x.name)}</span><em>${fmt(x.score, p.lang)}</em></div>`).join("")}</div>` : ""}</div>`,
    };
  },
  break: (p, _l, L, o) => ({
    html: `<div class="sc-center"><div class="sc-kicker">${L.break}</div><div class="sc-title fit" data-max="9">${esc(p.message || p.title)}</div><div class="sc-clock" data-live="wall"></div></div>`,
    update: (root) => {
      const el = root.querySelector<HTMLElement>('[data-live="wall"]');
      if (el) el.textContent = new Date(o.serverNow()).toLocaleTimeString(p.lang === "en" ? "en-GB" : "vi-VN", { hour: "2-digit", minute: "2-digit" });
    },
  }),
  end: (p, _l, L) => ({ html: `<div class="sc-center"><div class="sc-title fit" data-max="10">${L.end}</div><div class="sc-sub fit" data-max="4.5">${esc(p.title)}</div>${p.message ? `<div class="sc-msg">${esc(p.message)}</div>` : ""}</div>` }),
};

function honorList(p: Params, live: Live): { name: string; score: number; color?: string; rank?: number | null }[] {
  if (p.mode === "solo") return (live.soloBoard ?? []).filter((x) => !p.game || x.game === p.game).map((x, i) => ({ name: x.name, score: x.score, rank: i + 1 }));
  const r = live.arena?.result;
  if (!r || !r.confirmed) return []; // máy chủ cũng chặn TAKE vinh danh khi chưa xác nhận
  const list = r.format === "team" ? r.teams : r.players;
  return list.filter((x) => x.rank != null).map((x) => ({ name: x.name, score: x.score, color: x.color, rank: x.rank }));
}

function boardUpdate(root: HTMLElement, l: Live, p: Params, L: Dict, kind: "board" | "result"): void {
  const box = root.querySelector<HTMLElement>('[data-live="board"]');
  const note = root.querySelector<HTMLElement>('[data-live="note"]');
  if (!box) return;
  let rows: { name: string; score: number; rank: number | null; color?: string }[] = [];
  let noteText = "";
  if (p.mode === "solo") {
    rows = (l.soloBoard ?? []).filter((x) => !p.game || x.game === p.game).slice(0, 10).map((x, i) => ({ name: x.name, score: x.score, rank: i + 1 }));
    if (kind === "result" && l.solo?.final) rows = [{ name: l.solo.final.name || l.solo.name, score: l.solo.final.score, rank: null }];
  } else if (l.arena) {
    const a = l.arena;
    const src = kind === "result" ? a.result : (a.result ?? a.standings);
    if (src) {
      const list: ArenaStanding[] = src.format === "team" ? src.teams : src.players;
      rows = list.map((x) => ({ name: x.name, score: x.score, rank: x.rank, color: x.color }));
    }
    if (kind === "result") noteText = a.result ? (a.result.confirmed ? L.confirmed : L.unconfirmed) : "";
    else noteText = a.result ? (a.result.confirmed ? L.confirmed : L.unconfirmed) : a.state === "PLAYING" ? L.provisional : "";
  }
  const max = Math.max(1, ...rows.map((r) => r.score));
  const html = rows.length
    ? rows.slice(0, 10).map((r, i) => `<div class="sc-row${i === 0 && r.rank === 1 ? " first" : ""}" style="--c:${safeColor(r.color ?? "#6d5cff")}"><b class="rk">${r.rank ?? "–"}</b><span class="nm">${esc(r.name)}</span><em class="sc">${fmt(r.score, p.lang)}</em><i class="bar" style="transform:scaleX(${(r.score / max).toFixed(3)})"></i></div>`).join("")
    : `<div class="sc-hint">${L.noData}</div>`;
  if (box.dataset.sig !== html) {
    box.innerHTML = html;
    box.dataset.sig = html;
  }
  if (note) {
    note.textContent = noteText;
    note.classList.toggle("warn", noteText === L.unconfirmed || noteText === L.provisional);
  }
}

function soloGameplay(p: Params, L: Dict, o: SceneOpts): Built {
  const lang = p.lang === "en" ? "en" : "vi";
  // LED: game thật chạy ở lớp dưới (khung giữa trống); PREVIEW/PROGRAM trên bàn điều khiển: thẻ thông tin + ảnh nhỏ
  return {
    html: `<div class="sc-solo${o.stageHole ? " hole" : ""}"><div class="sc-solo-bar"><span class="g">${esc(GAME_NAME[p.game]?.[lang] ?? p.game)}</span><span class="n" data-live="name">${esc(p.playerName)}</span></div>${o.stageHole ? "" : `<div class="sc-solo-card"><div class="sc-kicker">${esc(GAME_NAME[p.game]?.[lang] ?? "")}</div><div class="sc-score" data-live="score">0</div><div class="sc-sub" data-live="time">${clock(p.durationS * 1000)}</div><div class="sc-hint" data-live="st"></div></div>`}</div>`,
    update: (root, l) => {
      const s: SoloLive | null = l.solo;
      const set = (k: string, v: string) => {
        const el = root.querySelector<HTMLElement>(`[data-live="${k}"]`);
        if (el && el.textContent !== v) el.textContent = v;
      };
      if (!s) return set("st", L.waiting);
      if (s.name) set("name", s.name);
      set("score", fmt(s.score, p.lang));
      set("time", clock(s.timeLeftMs));
      set("st", s.state === "paused" ? L.paused : s.state === "playing" ? L.live : s.state === "countdown" ? L.get : s.state === "over" ? L.result : L.ready);
    },
  };
}

function arenaGameplay(p: Params, _live: Live, L: Dict, o: SceneOpts): Built {
  const lang = p.lang === "en" ? "en" : "vi";
  return {
    html: `<div class="sc-arena"><header class="sc-ahead"><span class="g" data-live="game"></span><span class="st" data-live="st"></span><span class="clk" data-live="clk">0:00</span></header><div class="sc-abody" data-live="body"></div><div class="sc-note" data-live="note"></div></div>`,
    update: (root, l) => {
      const a: ArenaLive | null = l.arena;
      const q = (k: string) => root.querySelector<HTMLElement>(`[data-live="${k}"]`);
      if (!a) {
        const b = q("body");
        if (b) b.innerHTML = `<div class="sc-hint">${L.waiting}</div>`;
        return;
      }
      const set = (k: string, v: string) => {
        const el = q(k);
        if (el && el.textContent !== v) el.textContent = v;
      };
      set("game", GAME_NAME[a.settings.game]?.[lang] ?? a.settings.game);
      const mt = a.match;
      const now = o.serverNow();
      let clk = clock(a.settings.durationS * 1000);
      let st = "";
      if (mt) {
        if (a.state === "COUNTDOWN") {
          clk = String(Math.max(0, Math.ceil((mt.startAt - now) / 1000)));
          st = L.get;
        } else if (mt.pausedAt) {
          clk = clock(mt.endAt - mt.pausedAt);
          st = L.paused;
        } else if (a.state === "PLAYING") {
          clk = clock(mt.endAt - now);
          st = L.live;
        } else clk = "0:00";
      }
      set("clk", clk);
      set("st", st);
      q("clk")?.classList.toggle("hot", a.state === "PLAYING" && !!mt && !mt.pausedAt && mt.endAt - now <= 10_000);
      const sd = a.standings ?? a.result;
      const fmtN = (n: number) => fmt(n, p.lang);
      let html = "";
      if (!sd) html = `<div class="sc-plist">${a.players.map((x) => `<div class="sc-pchip${x.ready ? " ready" : ""}">${esc(x.name)}</div>`).join("")}</div>`;
      else if (a.settings.format === "duel" && sd.players.length === 2) {
        const [x, y] = [...sd.players].sort((m, n) => (m.id < n.id ? -1 : 1));
        html = `<div class="sc-duel"><div class="side" style="--c:#2f6fd6"><div class="nm fit" data-max="6" data-lines="2">${esc(x.name)}</div><div class="pts">${fmtN(x.score)}</div></div><div class="sc-vs">${L.vs}</div><div class="side" style="--c:#d23a55"><div class="nm fit" data-max="6" data-lines="2">${esc(y.name)}</div><div class="pts">${fmtN(y.score)}</div></div></div>`;
      } else if (a.settings.format === "team") {
        const max = Math.max(1, ...sd.teams.map((t) => t.score));
        html = `<div class="sc-tbars">${sd.teams.map((t) => `<div class="tb" style="--c:${safeColor(t.color ?? "#888888")}"><span class="nm">${esc(t.name)}</span><span class="bar"><i style="transform:scaleX(${(t.score / max).toFixed(3)})"></i></span><b>${fmtN(t.score)}</b></div>`).join("")}</div>`;
      } else {
        const max = Math.max(1, ...sd.players.map((t) => t.score));
        html = `<div class="sc-board">${sd.players.slice(0, 8).map((r) => `<div class="sc-row${r.connected === false ? " off" : ""}"><b class="rk">${r.rank ?? "–"}</b><span class="nm">${esc(r.name)}</span><em class="sc">${fmtN(r.score)}</em><i class="bar" style="transform:scaleX(${(r.score / max).toFixed(3)})"></i></div>`).join("")}</div>`;
      }
      const body = q("body");
      if (body && body.dataset.sig !== html) {
        body.innerHTML = html;
        body.dataset.sig = html;
        fitAll(body);
      }
      const note = q("note");
      if (note) note.textContent = a.result ? (a.result.confirmed ? L.confirmed : L.unconfirmed) : "";
    },
  };
}

/** chữ dài (tên đội, tiêu đề): thu nhỏ đến khi vừa khung, KHÔNG cắt chữ, không xuống dòng vỡ bố cục */
export function fitAll(root: HTMLElement): void {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(".fit"))) fitText(el);
}
function fitText(el: HTMLElement): void {
  const max = Number(el.dataset.max) || 6; // đơn vị cqmin
  const lines = Number(el.dataset.lines) || 1; // tên đội dài: cho xuống tối đa N dòng trước khi thu nhỏ
  if (lines > 1) el.style.whiteSpace = "normal";
  let size = max;
  el.style.fontSize = `${size}cqmin`;
  const tooBig = () => el.scrollWidth > el.clientWidth + 1 || (lines > 1 ? el.scrollHeight > parseFloat(getComputedStyle(el).lineHeight) * lines + 2 : el.scrollHeight > el.clientHeight * 1.05 + 1);
  for (let i = 0; i < 30 && tooBig() && size > max * 0.25; i++) {
    size *= 0.9;
    el.style.fontSize = `${size}cqmin`;
  }
}
