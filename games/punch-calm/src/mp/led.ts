/**
 * PUNCH CALM ARENA — MÀN HÌNH LED / KHÁN GIẢ (không cần camera).
 * Vào phòng với vai trò khán giả: tên chương trình, trận, điểm cá nhân / đội, xếp hạng trực tiếp, đồng hồ,
 * đội dẫn đầu, kết quả, Top 3/5/10, vinh danh. Không phát video người chơi (máy chủ không có video).
 * led.html?room=123456[&top=5][&arena=wss://…]
 */
import { ArenaClient, defaultArenaUrl, httpBase, logoUrl, type ArenaRoom, type Standing, type Standings } from "./client";
import { qrSvg } from "./qr";

const $led = document.getElementById("led")!;
const q = new URLSearchParams(location.search);
const TOP = Math.min(20, Math.max(3, Number(q.get("top")) || 10));
const en = q.get("lang") === "en";
const T = en
  ? { join: "Enter room code", go: "SHOW", wait: "WAITING FOR PLAYERS", ready: "READY", cd: "GET READY", play: "LIVE", fin: "FINISHING", res: "RESULT", scan: "Scan to join with your phone", lead: "leads by", tie: "Tied", off: "Reconnecting…", nf: "Room not found", players: "players" }
  : { join: "Nhập mã phòng", go: "HIỂN THỊ", wait: "CHỜ NGƯỜI CHƠI", ready: "SẴN SÀNG", cd: "CHUẨN BỊ", play: "TRỰC TIẾP", fin: "ĐANG CHỐT ĐIỂM", res: "KẾT QUẢ", scan: "Quét mã bằng điện thoại để vào phòng", lead: "dẫn trước", tie: "Đang hoà", off: "Đang kết nối lại…", nf: "Không tìm thấy phòng", players: "người chơi" };
const GAME: Record<string, string> = { clown: "Punch Clown", bag: en ? "Boxing Bag" : "Đấm bay điều tiêu cực", rush: en ? "Target Rush" : "Chinh phục giá trị cốt lõi", smash: en ? "Smash Breaker" : "Phá vỡ rào cản", boss: en ? "Boss Fight" : "Đánh bại thách thức", hunt: en ? "Salary Hunter" : "Săn lương tháng 13", dodge: en ? "Dodge Master" : "Né găng lò xo" };
const fmt = (n: number) => n.toLocaleString(en ? "en-US" : "vi-VN");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

let client: ArenaClient | null = null;
let lanJoin: string | null = null;
if (/^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol !== "https:")
  fetch(`${httpBase(defaultArenaUrl())}/arena/netinfo`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const u = j?.lanHttps?.[0];
      if (typeof u === "string" && /^https:\/\//.test(u)) lanJoin = u;
    })
    .catch(() => {});
let room: ArenaRoom | null = null;
let live: Standings | null = null;

function askCode(err = ""): void {
  $led.innerHTML = `<div class="join"><div class="brand">PUNCH CALM ARENA</div><input id="c" inputmode="numeric" maxlength="6" placeholder="862491" aria-label="${esc(T.join)}" value="${esc(q.get("room") ?? "")}"/><button id="g">${esc(T.go)}</button><p class="hint net">${esc(err)}</p></div>`;
  const inp = document.getElementById("c") as HTMLInputElement;
  inp.focus();
  const go = () => {
    const c = inp.value.replace(/\D/g, "");
    if (c.length !== 6) return;
    const u = new URL(location.href);
    u.searchParams.set("room", c);
    history.replaceState(null, "", u);
    start(c);
  };
  document.getElementById("g")!.onclick = go;
  inp.onkeydown = (e) => e.key === "Enter" && go();
}

function start(code: string): void {
  client?.close();
  const c = new ArenaClient(defaultArenaUrl());
  client = c;
  c.onRoom = (r) => {
    room = r;
    if (r.standings) live = r.standings;
    render();
  };
  c.onScores = (s) => {
    live = s;
    render();
  };
  c.onStatus = () => render();
  c.onError = (codeErr, msg) => {
    if (codeErr === "no_such_room" || codeErr === "bad_password") {
      c.close();
      askCode(codeErr === "no_such_room" ? T.nf : msg);
    }
  };
  // màn LED không giữ phiên (mỗi lần mở là một khán giả mới) — không dùng sessionStorage của người chơi
  c.connect({ name: "LED", role: "spectator", room: code, password: q.get("pw") ?? undefined });
}

const stateText = (s: string) => ({ CREATED: T.wait, WAITING: T.wait, READY: T.ready, COUNTDOWN: T.cd, PLAYING: T.play, FINISHED: T.fin, RESULT: T.res })[s] ?? s;

function clock(): string {
  const mt = room?.match;
  if (!mt || !client) return "";
  const now = mt.pausedAt || client.serverNow();
  const ms = room!.state === "COUNTDOWN" ? mt.startAt - now : Math.max(0, mt.endAt - now);
  if (room!.state === "RESULT" || room!.state === "FINISHED") return "0:00";
  const s = Math.max(0, Math.ceil(ms / 1000));
  return room!.state === "COUNTDOWN" ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function rows(list: Standing[], teams: { id: string; color: string; name: string }[], isTeam: boolean): string {
  const max = Math.max(1, ...list.map((x) => x.score));
  return list
    .slice(0, TOP)
    .map((p) => {
      const color = isTeam ? p.color : (teams.find((t) => t.id === p.team)?.color ?? "#6d5cff");
      const sub = isTeam ? `${p.members ?? 0} ${T.players}` : [p.fighter, teams.find((t) => t.id === p.team)?.name].filter(Boolean).join(" · ");
      return `<div class="row${p.connected === false ? " off" : ""}" style="--c:${esc(color)}"><span class="rk">${p.rank ?? "–"}</span><span class="nm">${esc(p.name)}<small>${esc(sub)}</small></span><span class="sc">${fmt(p.score)}</span><span class="bar" style="transform:scaleX(${(p.score / max).toFixed(3)})"></span></div>`;
    })
    .join("");
}

function render(): void {
  if (!room || !client) return;
  const r = room;
  const s = r.match?.settings ?? r.settings;
  const st = r.state === "RESULT" && r.result ? r.result : (live ?? r.standings);
  const isTeam = s.format === "team";
  const waiting = ["CREATED", "WAITING", "READY"].includes(r.state);
  let body = "";
  if (waiting) {
    const ps = r.members.filter((m) => m.role === "player");
    body = `<div class="board">${ps
      .map((m) => {
        const t = s.teams.find((x) => x.id === m.team);
        return `<div class="row" style="--c:${esc(t?.color ?? "#6d5cff")}"><span class="rk">${m.ready ? "✓" : "…"}</span><span class="nm">${esc(m.name)}<small>${esc([m.fighter, t?.name, m.camera === "ok" ? "Camera OK" : ""].filter(Boolean).join(" · "))}</small></span><span class="sc" style="font-size:3vmin">${m.ready ? T.ready : ""}</span></div>`;
      })
      .join("")}</div>`;
  } else if (st) {
    const list = isTeam ? st.teams : st.players;
    let podium = "";
    if (r.state === "RESULT" && list.length >= 2) {
      const order = [list[1], list[0], list[2]].filter(Boolean);
      const hgt = (x: Standing) => (x === list[0] ? 26 : x === list[1] ? 19 : 14);
      podium = `<div class="podium">${order.map((x) => `<div class="pd" style="--c:${esc(isTeam ? x.color : "#ffcc29")}"><span class="n">${esc(x.name)}</span><span class="s">${fmt(x.score)}</span><div class="blk" style="height:${hgt(x)}vmin">${x.rank ?? ""}</div></div>`).join("")}</div>`;
    }
    const lead = st.gap != null && list[0] ? (st.gap === 0 ? T.tie : `${esc(list[0].name)} ${T.lead} ${fmt(st.gap)}`) : "";
    body = `<div class="board">${podium}${lead ? `<div class="lead">${lead}</div>` : ""}${rows(list, s.teams, isTeam)}${isTeam && r.state !== "RESULT" ? `<div style="height:1vmin"></div>${rows(st.players, s.teams, false)}` : ""}</div>`;
  }
  const joinUrl = (() => {
    // LED thường mở trên chính máy chủ (localhost) → QR phải là địa chỉ LAN HTTPS thật do máy chủ báo
    const u = new URL(lanJoin ?? new URL("./", location.href).toString());
    u.searchParams.set("room", r.code);
    if (!lanJoin && q.get("arena")) u.searchParams.set("arena", q.get("arena")!);
    return u.toString();
  })();
  const aside = waiting ? `<aside><div class="qr">${qrSvg(joinUrl)}</div><div class="code">${r.code.slice(0, 3)} ${r.code.slice(3)}</div><div class="hint">${esc(T.scan)}</div></aside>` : "";
  const ck = clock();
  const hot = r.state === "PLAYING" && r.match && r.match.endAt - client.serverNow() <= 10_000;
  const logo = logoUrl(client.url, r);
  $led.innerHTML = `<header>${logo ? `<img class="ev-logo" src="${esc(logo)}" alt="">` : ""}<div><div class="brand">${esc(s.eventName || r.name)}</div><div class="ev">${esc(GAME[s.game] ?? s.game)} · ${s.durationS}s · ${s.format === "duel" ? "1 vs 1" : s.format === "team" ? s.teams.map((t) => esc(t.name)).join(" vs ") : `${r.members.filter((m) => m.role === "player").length} ${T.players}`}</div></div><span class="state">${esc(stateText(r.state))}</span><span class="clock${hot ? " hot" : ""}">${ck}</span></header><main>${body}${aside}</main><footer><span>PUNCH CALM ARENA · ${r.code}</span><span class="${client.status === "online" ? "" : "net"}">${client.status === "online" ? "● LIVE" : T.off}</span></footer>`;
}
setInterval(() => {
  if (room && ["COUNTDOWN", "PLAYING"].includes(room.state)) {
    const el = $led.querySelector(".clock");
    if (el) {
      el.textContent = clock();
      el.classList.toggle("hot", room.state === "PLAYING" && !!room.match && room.match.endAt - (client?.serverNow() ?? 0) <= 10_000);
    }
  }
}, 250);

/**
 * BẢNG XẾP HẠNG SỰ KIỆN (không cần phòng): led.html?board=1[&game=smash][&durationS=60][&difficulty=auto][&format=duel][&event=Tên]
 * Chỉ so điểm CÙNG cấu hình (trò · thời lượng · độ khó · thể thức). Tự làm mới 5 s/lần.
 */
async function board(): Promise<void> {
  const f = new URLSearchParams();
  for (const k of ["game", "durationS", "difficulty", "format", "event", "room"]) if (q.get(k)) f.set(k, q.get(k)!);
  f.set("limit", String(TOP));
  const base = defaultArenaUrl().replace(/^ws/, "http").replace(/\/arena\/ws.*$/, "");
  const draw = async () => {
    try {
      const r = (await (await fetch(`${base}/arena/api/leaderboard?${f}`, { cache: "no-store" })).json()) as { matches: number; players: (Standing & { game: string; durationS: number; confirmed: boolean })[]; teams: (Standing & { teamScoring: string })[] };
      const ps = r.players.map((p, i) => ({ ...p, id: String(i), rank: i + 1, status: "ok" }));
      const title = [q.get("event"), q.get("game") ? GAME[q.get("game")!] : "", q.get("durationS") ? `${q.get("durationS")}s` : ""].filter(Boolean).join(" · ");
      $led.innerHTML = `<header><div><div class="brand">${esc(en ? "LEADERBOARD" : "BẢNG XẾP HẠNG")}</div><div class="ev">${esc(title || "PUNCH CALM ARENA")} · ${r.matches} ${en ? "matches" : "trận"}</div></div><span class="state">TOP ${TOP}</span></header><main><div class="board">${ps.length ? rows(ps, [], false) : `<p class="hint">${en ? "No results yet" : "Chưa có kết quả"}</p>`}</div></main><footer><span>PUNCH CALM ARENA</span><span>${new Date().toLocaleTimeString(en ? "en-US" : "vi-VN")}</span></footer>`;
    } catch {
      $led.querySelector("footer span:last-child")?.classList.add("net");
    }
  };
  await draw();
  setInterval(draw, 5000);
}

const code0 = (q.get("room") ?? "").replace(/\D/g, "");
if (q.has("board")) void board();
else if (code0.length === 6) start(code0);
else askCode();
