import "../net/installGuard";
/**
 * BÀN ĐIỀU KHIỂN (Show Control) — chạy trên laptop của kỹ thuật viên. PREVIEW | PROGRAM | TAKE.
 * Mọi thay đổi ở đây chỉ sửa PREVIEW (bản nháp trên máy chủ); LED chỉ đổi khi bấm TAKE (máy chủ kiểm revision).
 * Điểm và đồng hồ của trận đang phát tự cập nhật trên LED, không cần TAKE.
 * Đóng / tải lại trang này KHÔNG ảnh hưởng LED hay trận đang chạy.
 */
import { ShowClient, SCENE_LIST, type Ack, type Params, type Role, type Scene, type ShowState } from "./client";
import { GAME_NAME, renderScene } from "./scenes";

const SCENE_LABEL: Record<Scene, string> = {
  welcome: "Chào mừng",
  kv: "KV / Logo",
  video: "Video",
  guide: "Hướng dẫn",
  lobby: "QR / Phòng chờ",
  teams: "Giới thiệu đội",
  countdown: "Đếm ngược",
  gameplay: "Gameplay",
  leaderboard: "Xếp hạng",
  result: "Kết quả",
  honor: "Vinh danh",
  break: "Tạm nghỉ",
  end: "Kết thúc",
  standby: "Chờ (an toàn)",
};
const CODE_TEXT: Record<string, string> = {
  stale: "Bản nháp vừa thay đổi — kiểm tra PREVIEW rồi TAKE lại.",
  lease_held: "Người khác đang giữ quyền điều khiển.",
  no_lease: "Chưa nhận quyền điều khiển.",
  forbidden: "Vai trò của bạn không có quyền này.",
  result_unconfirmed: "Vinh danh cần trọng tài XÁC NHẬN kết quả trước.",
  no_room_bound: "Chưa gắn phòng Arena.",
  no_such_room: "Không thấy phòng.",
  not_ready: "Chưa đủ người chơi Sẵn sàng.",
  bad_state: "Trạng thái trận không cho phép thao tác này.",
  confirm_expired: "Hết hạn xác nhận — bấm lại.",
  take_gameplay_first: "TAKE cảnh Gameplay (SOLO) trước khi bắt đầu.",
  stage_offline: "Màn LED chưa sẵn sàng (chưa mở / chưa nạp game).",
  solo_running: "Ván SOLO đang chạy trên LED.",
  timeout: "Máy chủ không trả lời (mất kết nối?) — lệnh sẽ không chạy hai lần khi gửi lại.",
  already: "Đã xác nhận trước đó.",
  uneven_sum: "Các đội lệch số người khi tính TỔNG điểm.",
  teams: "Còn đội chưa có người.",
  duel: "1 vs 1 cần đúng 2 người.",
};

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
type Attrs = Record<string, unknown>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, a: Attrs = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "text") e.textContent = String(v);
    else if (k === "class") e.className = String(v);
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && typeof v !== "string") (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null && c !== false && c !== undefined) e.append(c);
  return e;
}

// ------------------------------------------------------------------ đăng nhập
const app = $<HTMLDivElement>("#app");
const toastBox = $<HTMLDivElement>("#toast");
function toast(msg: string, kind: "ok" | "err" | "info" = "info"): void {
  const t = h("div", { class: `toast ${kind}`, text: msg });
  toastBox.append(t);
  setTimeout(() => t.remove(), kind === "err" ? 6000 : 3000);
}
function explain(a: Ack): string {
  return CODE_TEXT[a.code ?? ""] ?? `Không thực hiện được (${a.code ?? "lỗi"})`;
}

async function login(): Promise<void> {
  let pin = "";
  let role: Role = "operator";
  try {
    const r = await fetch("/show/api/local-pins", { cache: "no-store" });
    if (r.ok) pin = (await r.json()).operator ?? ""; // chính máy chủ: tự điền mã (thiết bị khác trong LAN phải nhập)
  } catch {
    /* bỏ qua */
  }
  const name = (() => {
    try {
      return localStorage.getItem("pc.show.name") || "Kỹ thuật viên";
    } catch {
      return "Kỹ thuật viên";
    }
  })();
  if (pin) return begin(role, pin, name);
  const pinIn = h("input", { class: "in", type: "password", inputmode: "numeric", autocomplete: "off", placeholder: "Mã PIN 6 số" });
  const nameIn = h("input", { class: "in", value: name, maxLength: 40 });
  const roleSel = h("select", { class: "in" }, h("option", { value: "operator", text: "Kỹ thuật viên điều khiển" }), h("option", { value: "admin", text: "Quản trị" }));
  app.replaceChildren(
    h(
      "form",
      {
        class: "login",
        onsubmit: (e: Event) => {
          e.preventDefault();
          role = roleSel.value as Role;
          try {
            localStorage.setItem("pc.show.name", nameIn.value);
          } catch {
            /* bỏ qua */
          }
          begin(role, pinIn.value.trim(), nameIn.value.trim() || "KTV");
        },
      },
      h("h1", { text: "PUNCH CALM · SHOW CONTROL" }),
      h("label", {}, h("span", { text: "Tên của bạn" }), nameIn),
      h("label", {}, h("span", { text: "Vai trò" }), roleSel),
      h("label", {}, h("span", { text: "Mã PIN (hiện trong cửa sổ máy chủ)" }), pinIn),
      h("button", { class: "btn take", type: "submit", text: "Vào bàn điều khiển" }),
    ),
  );
  pinIn.focus();
}

// ------------------------------------------------------------------ bàn điều khiển
let client: ShowClient;
let st: ShowState | null = null;
let local: { scene: Scene; p: Params } | null = null; // bản nháp đang sửa trên máy này (gửi máy chủ sau 250 ms)
let dirty = false;
let sendTimer = 0;
let previewUp: ((l: ShowState["live"]) => void) | null = null;
let programUp: ((l: ShowState["live"]) => void) | null = null;
let previewSig = "";
let programSig = "";
let endToken: { token: string; target: string; until: number } | null = null;

function start(role: Role, pin: string, name: string): void {
  client = new ShowClient(role, pin, name);
  if (new URLSearchParams(location.search).has("qa")) (window as unknown as { __show: unknown }).__show = { client, state: () => st };
  buildUi();
  let autoClaim = false;
  client.onNet = (n) => {
    // đang giữ quyền mà mất kết nối / máy chủ khởi động lại (quyền không lưu qua khởi động lại) → kết nối lại tự nhận lại quyền
    // (chỉ khi không ai khác đang giữ — máy chủ từ chối "claim" nếu quyền đang thuộc người khác)
    if (n !== "online" && hasLease()) autoClaim = true;
    $("#net").textContent = n === "online" ? "● Đã kết nối máy chủ" : n === "denied" ? "✕ Sai mã PIN" : "… Đang kết nối lại";
    $("#net").className = `net ${n}`;
    if (n === "denied") setTimeout(() => location.reload(), 2500);
  };
  autoClaim = (() => {
    try {
      const v = sessionStorage.getItem("pc.show.hadLease") === "1";
      sessionStorage.removeItem("pc.show.hadLease");
      return v;
    } catch {
      return false;
    }
  })();
  client.onState = (s) => {
    st = s;
    if (autoClaim && (!s.lease || s.lease.until < client.serverNow())) {
      autoClaim = false;
      void client.cmd("claim");
    }
    if (!local || !dirty) local = { scene: s.draft!.scene, p: structuredClone(s.draft!.p) };
    refresh();
  };
  // dữ liệu trận trực tiếp: cập nhật vào trạng thái đang dùng (trước rc.6 ô PROGRAM/trận dùng bản cũ → điểm không cập nhật)
  client.onLive = (l) => {
    if (st) st = { ...st, live: l };
    liveTick();
  };
  // giữ quyền điều khiển: gia hạn mỗi 10 s khi đang giữ
  setInterval(() => {
    if (!hasLease()) return;
    void client.cmd("ping").then((a) => {
      // máy chủ gia hạn quyền → cập nhật hạn trên máy này (nếu không, sau 30 s máy này tưởng đã hết quyền và ngừng gia hạn)
      const u = (a as { leaseUntil?: number }).leaseUntil;
      if (a.ok && u && st?.lease) st = { ...st, lease: { ...st.lease, until: u } };
    });
  }, 10_000);
  setInterval(liveTick, 250);
  // đóng / tải lại tab: trả quyền điều khiển ngay (không bắt người tiếp theo chờ 30 s). Tab bị treo → quyền tự hết hạn sau 30 s.
  addEventListener("pagehide", () => {
    if (!hasLease()) return;
    client.fire("release");
    try {
      sessionStorage.setItem("pc.show.hadLease", "1"); // tải lại CÙNG tab → tự nhận lại quyền
    } catch {
      /* bỏ qua */
    }
  });
}
const hasLease = () => !!st?.lease && st.lease.clientId === client.clientId && st.lease.until > client.serverNow();

async function run(op: string, args: Record<string, unknown> = {}, okMsg?: string): Promise<Ack> {
  const a = await client.cmd(op, args);
  if (a.ok) {
    if (okMsg) toast(a.noop ? `${okMsg} (đã ở trạng thái này)` : a.dup ? `${okMsg} (lệnh trùng — không chạy lại)` : okMsg, "ok");
  } else toast(explain(a) + (a.holder ? ` (${a.holder})` : ""), "err");
  return a;
}

function pushDraft(): void {
  dirty = true;
  clearTimeout(sendTimer);
  renderPreview();
  sendTimer = window.setTimeout(async () => {
    if (!local || !st?.draft) return;
    const a = await client.cmd("draft.set", { baseRev: st.draft.rev, scene: local.scene, p: local.p });
    if (!a.ok) {
      toast(explain(a), "err");
      if (a.code === "stale") {
        dirty = false;
        local = null;
      }
    } else dirty = false;
  }, 250);
}

function monitor(id: string, label: string, cls: string): HTMLElement {
  return h("section", { class: `mon ${cls}` }, h("header", {}, h("b", { text: label }), h("span", { id: `${id}-info` })), h("div", { class: "mon-screen" }, h("div", { id, class: "sc-frame" }), h("div", { id: `${id}-over`, class: "mon-over", hidden: true })));
}
function fld(label: string, input: HTMLElement, cls = ""): HTMLElement {
  return h("label", { class: `fld ${cls}` }, h("span", { text: label }), input);
}

function buildUi(): void {
  app.replaceChildren(
    h(
      "header",
      { class: "top" },
      h("b", { class: "brand", text: "PUNCH CALM · SHOW CONTROL" }),
      h("span", { id: "net", class: "net", text: "… Đang kết nối" }),
      h("span", { id: "lease", class: "lease" }),
      h("button", { id: "btn-claim", class: "btn sm", text: "Nhận quyền điều khiển", onclick: () => void run(st?.lease && client.role === "admin" ? "takeover" : "claim", {}, "Đã nhận quyền điều khiển") }),
      h("span", { id: "leds", class: "leds" }),
      h("a", { class: "btn sm ghost", href: "/", target: "_blank", rel: "noopener", text: "Chơi một màn hình ↗" }),
      h("a", { class: "btn sm ghost", href: "/referee", target: "_blank", rel: "noopener", text: "Trọng tài ↗" }),
    ),
    // THANH THAO TÁC CHÍNH — luôn nằm ngay dưới tiêu đề, không bị cuộn mất (laptop 1366×768)
    h(
      "section",
      { id: "actionbar", class: "actionbar" },
      h(
        "div",
        { class: "bigbtns" },
        h("button", { id: "btn-take", class: "btn take", onclick: () => void take() }, h("b", { text: "TAKE" }), h("small", { text: "PHÁT LÊN LED" })),
        h("button", { id: "btn-freeze", class: "btn freeze", onclick: () => void run("display.freeze", { on: !st?.flags.frozen }) }, h("b", { text: "GIỮ HÌNH" }), h("small", { id: "freeze-st" })),
        h("button", { id: "btn-black", class: "btn black", onclick: () => void run("display.blackout", { on: !st?.flags.blackout }) }, h("b", { text: "BLACKOUT" }), h("small", { id: "black-st" })),
        h("button", { id: "btn-mute", class: "btn mute", onclick: () => void run("audio.set", { muted: !st?.audio.muted }) }, h("b", { text: "TẮT TIẾNG" }), h("small", { id: "mute-st" })),
      ),
      h("div", { id: "match", class: "match" }),
      h("div", { id: "alerts", class: "alerts" }),
    ),
    h(
      "main",
      { class: "grid" },
      h("div", { class: "col" }, monitor("pv", "PREVIEW · Chuẩn bị (không lên LED)", "pv"), h("div", { id: "scenes", class: "scenes" })),
      h(
        "div",
        { class: "col" },
        monitor("pg", "PROGRAM · Đang phát trên LED", "pg"),
        h("div", { class: "quick" }, h("span", { text: "Chuẩn bị nhanh (vẫn cần TAKE):" }), ...(["leaderboard", "honor", "standby"] as Scene[]).map((sc) => h("button", { class: "btn sm", text: `${SCENE_LABEL[sc]}`, onclick: () => setScene(sc) })), h("button", { class: "btn sm ghost", text: "Lấy lại từ PROGRAM", onclick: () => void run("draft.fromProgram").then(() => (dirty = false)) })),
        h("section", { id: "ledpanel", class: "panel" }),
      ),
      h("div", { id: "editor", class: "editor wide" }),
      // CẤU HÌNH NÂNG CAO — khu vực riêng, đóng mặc định
      h(
        "section",
        { class: "advanced wide" },
        h("h3", { text: "Cấu hình nâng cao" }),
        h("details", { class: "panel" }, h("summary", { text: "Âm thanh sân khấu" }), h("div", { id: "audio" })),
        h("details", { class: "panel" }, h("summary", { text: "Bố cục LED (tỉ lệ, vùng an toàn)" }), h("div", { id: "layout" })),
        h("details", { class: "panel" }, h("summary", { text: "Thư viện media (logo, KV, video, nhạc) — lưu trên máy" }), h("div", { id: "media" })),
      ),
    ),
  );
  const hh = () => document.documentElement.style.setProperty("--hh", `${(document.querySelector(".top") as HTMLElement).offsetHeight}px`);
  hh();
  addEventListener("resize", hh);
  new ResizeObserver(hh).observe(document.querySelector(".top") as HTMLElement);
  $("#scenes").replaceChildren(...SCENE_LIST.map((sc) => h("button", { class: "scene-btn", "data-scene": sc, text: SCENE_LABEL[sc], onclick: () => setScene(sc) })));
  void loadMedia();
}
function setScene(sc: Scene): void {
  if (!local) return;
  local.scene = sc;
  pushDraft();
  refresh();
}
async function take(): Promise<void> {
  if (!st?.draft) return;
  if (dirty) {
    // chờ bản nháp mới nhất lên máy chủ rồi mới TAKE (TAKE đúng cái đang thấy ở PREVIEW)
    clearTimeout(sendTimer);
    const a = await client.cmd("draft.set", { baseRev: st.draft.rev, scene: local!.scene, p: local!.p });
    dirty = false;
    if (!a.ok) return void toast(explain(a), "err");
    const r = await run("take", { draftRev: a.draftRev }, "Đã phát lên LED");
    void r;
    return;
  }
  await run("take", { draftRev: st.draft.rev }, "Đã phát lên LED");
}

// ------------------------------------------------------------------ vẽ lại
function aspectCss(): string {
  const l = st?.layout;
  const d = (st?.displays ?? []).find((x) => x.info?.view !== "engine")?.info;
  if (!l || l.aspect === "auto") return d && d.w && d.h ? `${d.w} / ${d.h}` : "16 / 9";
  if (l.aspect === "custom") return `${l.custom.w} / ${l.custom.h}`;
  return l.aspect.replace(":", " / ");
}
function renderPreview(): void {
  if (!st || !local) return;
  const el = $<HTMLDivElement>("#pv");
  el.style.aspectRatio = aspectCss();
  const sig = JSON.stringify([local, aspectCss(), st.layout.safe]);
  if (sig === previewSig) return;
  previewSig = sig;
  setSafe(el);
  // PREVIEW: im lặng, video dừng, không có dữ liệu đi ra ngoài máy này
  previewUp = renderScene(ensureInner(el), { scene: local.scene, p: local.p, takenAt: client.serverNow() }, st.live, { preview: true, serverNow: () => client.serverNow(), joinBase: `${location.origin}/`, stageHole: false });
  $("#pv-info").textContent = `${SCENE_LABEL[local.scene]}${dirty ? " · đang lưu…" : ""}`;
}
function setSafe(el: HTMLElement): void {
  const s = st!.layout.safe;
  el.style.setProperty("--safe-t", `${s.t}%`);
  el.style.setProperty("--safe-r", `${s.r}%`);
  el.style.setProperty("--safe-b", `${s.b}%`);
  el.style.setProperty("--safe-l", `${s.l}%`);
}
function ensureInner(el: HTMLElement): HTMLElement {
  return (el.firstElementChild as HTMLElement) ?? el.appendChild(h("div"));
}
function renderProgram(): void {
  if (!st) return;
  const el = $<HTMLDivElement>("#pg");
  el.style.aspectRatio = aspectCss();
  const pr = st.program;
  const sig = JSON.stringify([pr.rev, pr.scene, aspectCss(), st.layout.safe]);
  if (sig !== programSig) {
    programSig = sig;
    setSafe(el);
    programUp = renderScene(ensureInner(el), pr, st.live, { preview: false, muted: true, serverNow: () => client.serverNow(), joinBase: `${location.origin}/`, stageHole: false });
  }
  const over = $<HTMLDivElement>("#pg-over");
  const thumb = st.displays?.find((d) => d.thumb)?.thumb;
  const solo = pr.scene === "gameplay" && pr.p.mode === "solo";
  over.hidden = !(st.flags.blackout || st.flags.frozen || (solo && thumb));
  over.className = `mon-over${st.flags.blackout ? " black" : ""}`;
  over.innerHTML = st.flags.blackout ? "<b>BLACKOUT</b>" : st.flags.frozen ? "<b>⏸ GIỮ HÌNH</b>" : solo && thumb ? `<img src="${thumb}" alt="">` : "";
  $("#pg-info").textContent = `${SCENE_LABEL[pr.scene]} · rev ${pr.rev}${pr.takenBy ? ` · TAKE bởi ${pr.takenBy}` : ""}${pr.recovered ? " · ⚠ khôi phục sau khởi động lại — ván SOLO KHÔNG tự chạy tiếp" : ""}`;
}
function liveTick(): void {
  if (!st) return;
  previewUp?.(st.live);
  programUp?.(st.live);
  renderMatch();
}

function refresh(): void {
  if (!st || !local) return;
  const lease = st.lease && st.lease.until > client.serverNow() ? st.lease : null;
  const mine = hasLease();
  $("#lease").textContent = lease ? (mine ? "🎛 BẠN đang giữ quyền điều khiển" : `🔒 ${lease.name} đang điều khiển`) : "Chưa ai giữ quyền điều khiển";
  $("#lease").className = `lease ${mine ? "mine" : lease ? "other" : ""}`;
  $<HTMLButtonElement>("#btn-claim").hidden = mine;
  $<HTMLButtonElement>("#btn-claim").textContent = lease && client.role === "admin" ? "Giành quyền (Quản trị)" : "Nhận quyền điều khiển";
  document.body.classList.toggle("readonly", !mine);
  document.querySelectorAll<HTMLButtonElement>(".scene-btn").forEach((b) => {
    b.classList.toggle("pv", b.dataset.scene === local!.scene);
    b.classList.toggle("pg", b.dataset.scene === st!.program.scene);
  });
  const same = st.program.fromDraftRev === st.draft!.rev && !dirty;
  const tb = $<HTMLButtonElement>("#btn-take");
  tb.disabled = !mine;
  tb.classList.toggle("same", same);
  ($("small", tb) as HTMLElement).textContent = same ? "PREVIEW = PROGRAM" : "PHÁT LÊN LED";
  $("#freeze-st").textContent = st.flags.frozen ? "ĐANG GIỮ — bấm để bỏ" : "";
  $("#btn-freeze").classList.toggle("on", st.flags.frozen);
  $("#black-st").textContent = st.flags.blackout ? "ĐANG CHE — bấm để khôi phục" : "";
  $("#btn-black").classList.toggle("on", st.flags.blackout);
  $("#mute-st").textContent = st.audio.muted ? "ĐANG TẮT — bấm để bật" : "";
  $("#btn-mute").classList.toggle("on", st.audio.muted);
  renderLeds();
  renderPreview();
  renderProgram();
  renderEditor();
  renderMatch();
  renderLedPanel();
  renderAudio();
  renderLayout();
}

function renderLeds(): void {
  const all = st!.displays ?? [];
  const eng = all.filter((d) => d.info?.view === "engine");
  const ds = all.filter((d) => d.info?.view !== "engine");
  const box = $("#leds");
  const engChips = eng.map((d) => h("span", { class: "chip ok", title: "Cửa sổ ENGINE riêng: chạy game + camera; LED chỉ trình chiếu", text: `ENGINE ${d.info ? `${d.info.fps} fps` : ""} · OK` }));
  if (!ds.length) return void box.replaceChildren(h("span", { class: "chip bad", text: "⚠ CHƯA CÓ MÀN LED KẾT NỐI" }), ...engChips);
  box.replaceChildren(
    ...engChips,
    ...ds.map((d) => {
      const i = d.info;
      const warn: string[] = [];
      if (!i) warn.push("chờ báo cáo");
      else {
        if (!i.fullscreen) warn.push("chưa toàn màn hình");
        if (!i.audioReady) warn.push("âm thanh chưa kích hoạt");
        if (!i.visible) warn.push("bị ẩn/thu nhỏ");
        if (i.screenChanged) warn.push("ĐỔI MÀN HÌNH/ĐỘ PHÂN GIẢI — kiểm tra LED");
        if (i.errors) warn.push(`${i.errors} lỗi`);
        if (i.programRev !== st!.program.rev) warn.push("chưa nhận bản mới");
        if (i.view === "mirror" && i.mirror !== "ok") warn.push(i.mirror === "wait" ? "đang chờ chọn cửa sổ ENGINE" : "MẤT HÌNH ENGINE");
      }
      return h("span", { class: `chip ${warn.length ? "warn" : "ok"}`, title: warn.join(" · "), text: `LED${i?.view === "mirror" ? " (trình chiếu)" : ""} ${i ? `${i.w}×${i.h} · ${i.fps} fps${i.view === "mirror" ? ` · hình game ${i.mirrorFps ?? 0} fps` : ""}` : ""}${warn.length ? ` · ${warn[0]}` : " · OK"}` });
    }),
  );
}

// ------------------------------------------------------------------ trình sửa bản nháp
let editorSig = "";
let mediaList: { id: string; kind: string; size: number }[] = [];
function mediaSel(kind: "image" | "video" | "audio", value: string, on: (v: string) => void): HTMLSelectElement {
  const s = h("select", { class: "in", onchange: () => on(s.value) }, h("option", { value: "", text: "— không —" }), ...mediaList.filter((m) => m.kind === kind).map((m) => h("option", { value: m.id, text: `${m.id.slice(0, 8)}… (${Math.round(m.size / 1024)} KB)` })));
  s.value = value;
  return s;
}
function renderEditor(): void {
  if (!local) return;
  const ed = $("#editor");
  if (ed.contains(document.activeElement)) return; // đang gõ — không vẽ lại
  const sig = JSON.stringify([local, mediaList.length, st?.rooms]);
  if (sig === editorSig) return;
  editorSig = sig;
  const p = local.p;
  const set = <K extends keyof Params>(k: K, v: Params[K]) => {
    local!.p[k] = v;
    pushDraft();
  };
  const txt = (k: "title" | "subtitle" | "message" | "playerName", max = 80) => h("input", { class: "in", value: p[k], maxLength: max, oninput: (e: Event) => set(k, (e.target as HTMLInputElement).value) });
  const numIn = (k: "durationS" | "countdownS" | "honorTop", lo: number, hi: number) => h("input", { class: "in", type: "number", min: lo, max: hi, value: String(p[k]), onchange: (e: Event) => set(k, Number((e.target as HTMLInputElement).value)) });
  const sel = (k: keyof Params, opts: [string, string][]) => {
    const s = h("select", { class: "in", onchange: () => set(k, s.value as never) }, ...opts.map(([v, t]) => h("option", { value: v, text: t })));
    s.value = String(p[k]);
    return s;
  };
  ed.replaceChildren(
    h("h3", { text: `Nội dung cảnh "${SCENE_LABEL[local.scene]}" (bản nháp)` }),
    h(
      "div",
      { class: "fields" },
      fld("Ngôn ngữ LED", sel("lang", [["vi", "Tiếng Việt"], ["en", "English"]])),
      fld("Chế độ", sel("mode", [["arena", "Thi đấu ARENA (nhiều máy)"], ["solo", "SOLO trên LED"]])),
      fld("Tiêu đề", txt("title")),
      fld("Dòng phụ", txt("subtitle")),
      fld("Thông điệp", txt("message", 240), "wide"),
      fld("Trò chơi", sel("game", Object.entries(GAME_NAME).map(([k, v]) => [k, v.vi]))),
      fld("Thời lượng (giây)", numIn("durationS", 10, 600)),
      fld("Độ khó", sel("difficulty", [["auto", "Tự động"], ["easy", "Dễ"], ["medium", "Vừa"], ["hard", "Khó"]])),
      fld("Người chơi SOLO", txt("playerName", 40)),
      fld("Đếm ngược (giây)", numIn("countdownS", 3, 600)),
      fld("Số người vinh danh", numIn("honorTop", 1, 10)),
      fld("Logo", mediaSel("image", p.logo, (v) => set("logo", v))),
      fld("KV / nền", mediaSel("image", p.kv, (v) => set("kv", v))),
      fld("Video", mediaSel("video", p.video, (v) => set("video", v))),
      fld("Nhạc nền", mediaSel("audio", p.bgm, (v) => set("bgm", v))),
      fld("Hiện QR tham gia", h("input", { type: "checkbox", checked: p.showQr, onchange: (e: Event) => set("showQr", (e.target as HTMLInputElement).checked) })),
    ),
    h("h3", { text: "Đội (Giới thiệu đội)" }),
    h(
      "div",
      { class: "teams" },
      ...p.teams.map((t, i) =>
        h(
          "div",
          { class: "team-row" },
          h("input", { type: "color", value: t.color, onchange: (e: Event) => ((local!.p.teams[i].color = (e.target as HTMLInputElement).value), pushDraft()) }),
          h("input", { class: "in", value: t.name, maxLength: 40, oninput: (e: Event) => ((local!.p.teams[i].name = (e.target as HTMLInputElement).value), pushDraft()) }),
          mediaSel("image", t.logo, (v) => ((local!.p.teams[i].logo = v), pushDraft())),
          h("button", { class: "btn sm ghost", text: "✕", title: "Bỏ đội", disabled: p.teams.length <= 1, onclick: () => ((local!.p.teams.splice(i, 1), pushDraft()), (editorSig = ""), renderEditor()) }),
        ),
      ),
      p.teams.length < 8 && h("button", { class: "btn sm", text: "+ Thêm đội", onclick: () => (local!.p.teams.push({ name: `Đội ${p.teams.length + 1}`, color: "#1f9d6b", logo: "" }), pushDraft(), (editorSig = ""), renderEditor()) }),
    ),
  );
}

// ------------------------------------------------------------------ điều khiển trận
let matchSig = "";
function renderMatch(): void {
  if (!st) return;
  const box = $("#match");
  // đích điều khiển theo CHẾ ĐỘ đang phát (đổi sang cảnh Xếp hạng giữa ván SOLO vẫn điều khiển ván SOLO)
  const solo = st.program.p.mode === "solo" || !!st.soloResume;
  const a = st.live.arena;
  const so = st.live.solo;
  const now = client.serverNow();
  renderAlerts();
  const sig = JSON.stringify([solo, !!st.soloResume, st.bind, a?.state, a?.match?.pausedAt, so?.state, so?.camera, st.rooms?.map((r) => r.code + r.state), endToken && endToken.until > now]);
  // dòng trạng thái cập nhật liên tục; nút chỉ vẽ lại khi trạng thái đổi
  const line = solo
    ? so
      ? `SOLO trên LED · ${so.state} · ${so.name || "—"} · ${so.score} điểm · còn ${Math.ceil(so.timeLeftMs / 1000)} s · camera: ${so.camera}`
      : "SOLO: LED chưa nạp game"
    : a
      ? `Phòng ${a.code} · ${a.state}${a.match?.pausedAt ? " (TẠM DỪNG)" : ""} · ${a.players.length} người · ${a.result ? (a.result.confirmed ? "kết quả ĐÃ xác nhận" : "kết quả CHỜ trọng tài") : ""}`
      : "Chưa gắn phòng Arena";
  if (sig === matchSig) {
    const l = box.querySelector(".mline");
    if (l) l.textContent = line;
    return;
  }
  matchSig = sig;
  const target = solo ? "solo" : "arena";
  const end = async () => {
    if (endToken && endToken.until > client.serverNow() && endToken.target === target) {
      const tok = endToken.token;
      endToken = null;
      await run("match.end", { target, confirm: tok }, "Đã kết thúc trận");
    } else {
      const r = await run("match.end", { target });
      if (r.ok && r.needConfirm && r.token) {
        endToken = { token: r.token, target, until: client.serverNow() + 9500 };
        toast("Bấm KẾT THÚC lần nữa trong 10 giây để xác nhận.", "info");
        setTimeout(() => ((endToken = null), (matchSig = ""), renderMatch()), 9600);
      }
    }
    matchSig = "";
    renderMatch();
  };
  const roomSel = h("select", { class: "in", onchange: (e: Event) => void run("bind.room", { room: (e.target as HTMLSelectElement).value }, "Đã gắn phòng") }, h("option", { value: "", text: "— chọn phòng Arena —" }), ...(st.rooms ?? []).map((r) => h("option", { value: r.code, text: `${r.code} · ${r.name} · ${r.state} · ${r.players} người` })));
  roomSel.value = st.bind?.room ?? "";
  box.replaceChildren(
    ...([
    h("div", { class: "mhead" }, h("b", { text: solo ? "SOLO trên LED" : "ARENA" }), !solo && roomSel, h("span", { class: "mline", text: line })),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn go", text: "START", onclick: () => void run("match.start", { target }, solo ? "Bắt đầu ván SOLO" : "Bắt đầu trận") }),
      h("button", { class: "btn", text: "PAUSE", onclick: () => void run("match.pause", { target }, "Đã tạm dừng") }),
      h("button", { class: "btn", text: "RESUME", onclick: () => void run("match.resume", { target }, "Chơi tiếp") }),
      h("button", { class: `btn danger${endToken && endToken.target === target ? " armed" : ""}`, text: endToken && endToken.target === target ? "XÁC NHẬN KẾT THÚC" : "KẾT THÚC", onclick: () => void end() }),
      h("button", { class: "btn ghost", text: "Huỷ ván", onclick: () => confirm("Huỷ trận đang chạy (không lưu kết quả)?") && void run("match.cancel", { target }, "Đã huỷ") }),
      solo && h("button", { class: "btn ghost", text: "Bật lại camera", onclick: () => void run("stage.arm", { input: "camera" }, "Đang mở camera trên LED") }),
      solo && h("button", { class: "btn ghost", text: "Dùng chạm/chuột", onclick: () => void run("stage.arm", { input: "touch" }, "Chuyển sang chạm") }),
    ),
    ].filter(Boolean) as HTMLElement[]),
  );
}

/** CẢNH BÁO RIÊNG cho kỹ thuật viên (không bao giờ hiện trên LED) */
let alertSig = "";
function renderAlerts(): void {
  if (!st) return;
  const out: [string, string][] = [];
  const so = st.live.solo;
  const R = st.soloResume;
  const all = st.displays ?? [];
  const eng = all.filter((d) => d.info?.view === "engine");
  const ds = all.filter((d) => d.info?.view !== "engine");
  const mirrors = ds.filter((d) => d.info?.view === "mirror");
  if (mirrors.length && !eng.length) out.push(["bad", "LED đang ở chế độ TRÌNH CHIẾU nhưng cửa sổ ENGINE chưa chạy — không có hình game. Mở 'START PUNCH CALM - ENGINE RIENG.bat' hoặc mở LED thường."]);
  for (const d of mirrors) if (eng.length && d.info?.mirror === "error") out.push(["bad", "LED mất hình cửa sổ ENGINE (chia sẻ bị dừng) — LED tự thử lại; ván vẫn chạy trên ENGINE."]);
  if (!ds.length) out.push(["bad", "LED chưa kết nối — bấm 'Mở / mở lại LED'." + (eng.length ? " Ván SOLO vẫn chạy bình thường trên cửa sổ ENGINE (camera không bị gián đoạn)." : R ? " Ván SOLO đang được GIỮ, sẽ khôi phục khi mở lại." : "")]);
  if (R) out.push(["bad", `Ván SOLO bị gián đoạn do LED: ĐÃ GIỮ ${R.score} điểm, còn ${Math.ceil(R.timeLeftMs / 1000)} s (${R.name || "—"}). ${ds.length ? (so?.state === "resume_ready" ? "Đã khôi phục trên LED — bấm RESUME để chơi tiếp." : "Đang khôi phục… (TAKE lại Gameplay SOLO nếu LED đang ở cảnh khác)") : "Mở lại LED để khôi phục."} Huỷ ván = bỏ; KẾT THÚC = chốt điểm đã có.`]);
  if (so?.state === "recovering") out.push(["bad", "MẤT NHẬN DIỆN (camera / người chơi) — ván đã tự tạm dừng an toàn, đồng hồ và điểm giữ nguyên. Kiểm tra camera, người chơi vào lại vùng chơi."]);
  if (so?.camera === "error") out.push(["bad", "Camera trên máy LED lỗi — kiểm tra cắm camera / quyền camera, bấm 'Bật lại camera'."]);
  for (const d of ds) {
    const i = d.info;
    if (!i) continue;
    if (i.view === "mirror" && i.mirror === "wait") out.push(["warn", "LED đang chờ chọn cửa sổ 'PUNCH CALM ENGINE' để trình chiếu — chọn trong bảng chia sẻ của trình duyệt (chỉ một lần)."]);
    if (i.screenChanged) out.push(["warn", "LED đổi màn hình / độ phân giải (rút–cắm HDMI?) — kiểm tra LED; trận không bị dừng."]);
    if (!i.fullscreen) out.push(["warn", "LED chưa toàn màn hình — bấm 1 lần lên cửa sổ LED."]);
    if (!i.audioReady && !st.audio.muted && st.audio.output === "display") out.push(["warn", "Âm thanh LED chưa kích hoạt — bấm 1 lần lên cửa sổ LED."]);
  }
  if (!st.lease || st.lease.until <= client.serverNow()) out.push(["warn", "Chưa ai giữ quyền điều khiển — bấm 'Nhận quyền điều khiển' trước khi TAKE / START."]);
  if (st.lease && st.lease.clientId !== client.clientId && st.lease.until > client.serverNow()) out.push(["warn", `${st.lease.name} đang giữ quyền điều khiển (tự hết hạn 30 s sau khi người đó mất kết nối).`]);
  const sig = JSON.stringify(out);
  if (sig === alertSig) return;
  alertSig = sig;
  $("#alerts").replaceChildren(...out.map(([k, t]) => h("div", { class: `alert ${k}`, text: `⚠ ${t}` })));
}

// ------------------------------------------------------------------ màn LED: mở / mở lại trên đúng màn hình
type ScreenDet = { screens: { label: string; left: number; top: number; width: number; height: number; isPrimary: boolean }[] };
let screens: ScreenDet["screens"] = [];
async function findScreens(): Promise<void> {
  const w = window as unknown as { getScreenDetails?: () => Promise<ScreenDet> };
  if (!w.getScreenDetails) return void toast("Trình duyệt không hỗ trợ chọn màn hình tự động — mở LED rồi kéo cửa sổ sang màn LED, bấm 1 lần lên LED để toàn màn hình.", "info");
  try {
    screens = (await w.getScreenDetails()).screens;
    renderLedPanel(true);
  } catch {
    toast("Chưa được cấp quyền 'quản lý cửa sổ' — dùng cách kéo cửa sổ thủ công.", "info");
  }
}
function openLed(i: number | null, manual?: { left: number; top: number; width: number; height: number }): void {
  const sc = manual ?? (i !== null ? screens[i] : null);
  const feat = sc ? `popup,left=${sc.left},top=${sc.top},width=${sc.width},height=${sc.height}` : "popup,width=1280,height=720";
  // có cửa sổ ENGINE riêng → LED chỉ trình chiếu (chụp engine); không có → LED chạy cả game như rc.6
  const engineOn = (st?.displays ?? []).some((d) => d.info?.view === "engine");
  const w = window.open(engineOn ? "/display.html?view=mirror" : "/display.html", "punchcalm-led", feat);
  if (!w) toast("Trình duyệt chặn cửa sổ bật lên — cho phép popup cho trang này.", "err");
  else toast("Đã mở LED. Bấm 1 lần lên cửa sổ LED để toàn màn hình + bật âm thanh.", "info");
}
let ledSig = "";
function renderLedPanel(force = false): void {
  const sig = JSON.stringify([screens.length, st?.displays?.length]);
  if (!force && sig === ledSig) return;
  ledSig = sig;
  $("#ledpanel").replaceChildren(
    h("h3", { text: "Màn LED" }),
    h("p", { class: "hint", text: "Windows + P → Extend (Mở rộng), KHÔNG Duplicate. Mở LED trên màn hình thứ hai; mở lại không làm mất trận." }),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn sm", text: "Tìm màn hình", onclick: () => void findScreens() }),
      ...screens.map((s, i) => h("button", { class: "btn sm", text: `Mở LED trên ${s.label || `màn ${i + 1}`}${s.isPrimary ? " (chính)" : ""} · ${s.width}×${s.height}`, onclick: () => openLed(i) })),
      h("button", { class: "btn sm", text: "Mở / mở lại LED (cửa sổ)", onclick: () => openLed(null) }),
      h("button", { class: "btn sm ghost", text: "Tải lại LED", onclick: () => confirm("Tải lại cửa sổ LED? Trận Arena không ảnh hưởng. Ván SOLO đang chơi sẽ được GIỮ (điểm, đồng hồ) và tạm dừng — bấm RESUME để chơi tiếp.") && void run("display.reload", {}, "Đã gửi lệnh tải lại LED") }),
    ),
    // CHỌN MÀN HÌNH THỦ CÔNG — khi trình duyệt không có API quản lý cửa sổ: màn mở rộng thường nằm bên phải màn chính
    h(
      "div",
      { class: "row manual" },
      h("span", { class: "hint", text: "Thủ công:" }),
      h("button", { class: "btn sm", text: "LED ở bên PHẢI màn chính", onclick: () => openLed(null, { left: screen.width, top: 0, width: 1920, height: 1080 }) }),
      h("button", { class: "btn sm", text: "LED ở bên TRÁI", onclick: () => openLed(null, { left: -1920, top: 0, width: 1920, height: 1080 }) }),
      (() => {
        const x = h("input", { class: "in sm", type: "number", value: String(screen.width), title: "Toạ độ X (px) của màn LED" });
        const y = h("input", { class: "in sm", type: "number", value: "0", title: "Toạ độ Y (px)" });
        const w = h("input", { class: "in sm", type: "number", value: "1920", title: "Rộng (px)" });
        const hh = h("input", { class: "in sm", type: "number", value: "1080", title: "Cao (px)" });
        return h("span", { class: "xy" }, "X", x, "Y", y, "W", w, "H", hh, h("button", { class: "btn sm", text: "Mở tại toạ độ", onclick: () => openLed(null, { left: Number(x.value), top: Number(y.value), width: Number(w.value), height: Number(hh.value) }) }));
      })(),
    ),
  );
}

// ------------------------------------------------------------------ âm thanh
let audioSig = "";
async function outputs(): Promise<MediaDeviceInfo[]> {
  try {
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput");
  } catch {
    return [];
  }
}
function renderAudio(): void {
  const au = st!.audio;
  const sig = JSON.stringify(au);
  if (sig === audioSig || $("#audio").contains(document.activeElement)) return;
  audioSig = sig;
  const slider = (k: keyof typeof au.vol, label: string) =>
    fld(label, h("input", { type: "range", min: 0, max: 1, step: 0.05, value: String(au.vol[k]), onchange: (e: Event) => void run("audio.set", { vol: { [k]: Number((e.target as HTMLInputElement).value) } }) }));
  const out = h("select", { class: "in", onchange: (e: Event) => void run("audio.set", { output: (e.target as HTMLSelectElement).value }) }, h("option", { value: "display", text: "Màn LED (nguồn sân khấu duy nhất)" }), h("option", { value: "off", text: "Tắt toàn bộ âm thanh sân khấu" }));
  out.value = au.output;
  const sink = h("select", { class: "in", onchange: (e: Event) => void run("audio.set", { sinkId: (e.target as HTMLSelectElement).value }) }, h("option", { value: "", text: "Mặc định của máy" }));
  void outputs().then((ds) => {
    ds.forEach((d) => sink.append(h("option", { value: d.deviceId, text: d.label || d.deviceId.slice(0, 10) })));
    sink.value = au.sinkId;
  });
  $("#audio").replaceChildren(
    h("p", { class: "hint", text: "PREVIEW và bàn điều khiển không bao giờ phát tiếng. Âm thanh chỉ phát từ cửa sổ LED." }),
    h("div", { class: "fields" }, fld("Tắt tiếng máy người chơi (phòng Arena đang gắn)", h("input", { type: "checkbox", checked: !!(au as { playersMuted?: boolean }).playersMuted, onchange: (e: Event) => void run("audio.players", { on: (e.target as HTMLInputElement).checked }, "Đã cập nhật tiếng máy người chơi") })), fld("Nguồn phát", out), fld("Thiết bị ra (nếu trình duyệt hỗ trợ)", sink), slider("music", "Nhạc nền / video"), slider("sfx", "Hiệu ứng game"), slider("countdown", "Đếm ngược"), slider("honor", "Vinh danh")),
  );
}

// ------------------------------------------------------------------ bố cục
let layoutSig = "";
function renderLayout(): void {
  const l = st!.layout;
  const sig = JSON.stringify(l);
  if (sig === layoutSig || $("#layout").contains(document.activeElement)) return;
  layoutSig = sig;
  const send = (patch: Record<string, unknown>) => void run("layout.set", patch);
  const asp = h("select", { class: "in", onchange: (e: Event) => send({ aspect: (e.target as HTMLSelectElement).value }) }, ...["auto", "16:9", "16:10", "4:3", "21:9", "32:9", "custom"].map((v) => h("option", { value: v, text: v === "auto" ? "Tự theo màn LED" : v === "custom" ? "Tuỳ chỉnh" : v })));
  asp.value = l.aspect;
  const n = (v: number, on: (x: number) => void) => h("input", { class: "in", type: "number", value: String(v), onchange: (e: Event) => on(Number((e.target as HTMLInputElement).value)) });
  const ga = h("select", { class: "in", onchange: (e: Event) => send({ gameAspect: (e.target as HTMLSelectElement).value }) }, h("option", { value: "16:9", text: "Game 16:9 (khuyên dùng)" }), h("option", { value: "4:3", text: "Game 4:3" }), h("option", { value: "fill", text: "Game lấp đầy" }));
  ga.value = l.gameAspect;
  $("#layout").replaceChildren(
    h(
      "div",
      { class: "fields" },
      fld("Tỉ lệ khung LED", asp),
      fld("Rộng (px, tuỳ chỉnh)", n(l.custom.w, (w) => send({ custom: { ...l.custom, w } }))),
      fld("Cao (px, tuỳ chỉnh)", n(l.custom.h, (hh) => send({ custom: { ...l.custom, h: hh } }))),
      fld("Vùng an toàn trên %", n(l.safe.t, (t) => send({ safe: { ...l.safe, t } }))),
      fld("phải %", n(l.safe.r, (r) => send({ safe: { ...l.safe, r } }))),
      fld("dưới %", n(l.safe.b, (b) => send({ safe: { ...l.safe, b } }))),
      fld("trái %", n(l.safe.l, (x) => send({ safe: { ...l.safe, l: x } }))),
      fld("Khung game SOLO", ga),
      fld("Ảnh nhỏ PROGRAM (có thể chứa hình camera)", h("input", { type: "checkbox", checked: !!l.thumbs, onchange: (e: Event) => send({ thumbs: (e.target as HTMLInputElement).checked }) })),
    ),
  );
}

// ------------------------------------------------------------------ media
async function loadMedia(): Promise<void> {
  try {
    const r = await fetch("/show/api/media", { headers: { Authorization: `Pin ${pinOf()}` }, cache: "no-store" });
    if (r.ok) mediaList = (await r.json()).media;
  } catch {
    /* bỏ qua */
  }
  editorSig = "";
  renderEditor();
  const up = h("input", {
    type: "file",
    multiple: true,
    accept: "image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/ogg,audio/wav",
    onchange: async (e: Event) => {
      for (const f of Array.from((e.target as HTMLInputElement).files ?? [])) {
        const r = await fetch("/show/api/media", { method: "POST", headers: { Authorization: `Pin ${pinOf()}` }, body: f }).catch(() => null);
        const j = r ? await r.json().catch(() => ({})) : {};
        if (r?.ok) toast(`Đã thêm ${f.name}`, "ok");
        else toast(`${f.name}: ${j.error ?? "không tải lên được"}`, "err");
      }
      void loadMedia();
    },
  });
  $("#media").replaceChildren(
    h("p", { class: "hint", text: "Tệp được lưu trong thư mục data/media của máy chủ (offline). Chỉ dùng hình ảnh có quyền sử dụng." }),
    up,
    h("div", { class: "mlist" }, ...mediaList.map((m) => h("figure", {}, m.kind === "image" ? h("img", { src: `/show/media/${m.id}`, alt: "" }) : h("span", { text: m.kind === "video" ? "🎬" : "🎵" }), h("figcaption", { text: `${m.id.slice(0, 8)}… · ${Math.round(m.size / 1024)} KB` })))),
  );
}
// PIN dùng cho tải media (header Authorization — không đưa lên URL)
let PIN = "";
const pinOf = () => PIN;
function begin(role: Role, pin: string, name: string): void {
  PIN = pin;
  start(role, pin, name);
}
void login();
