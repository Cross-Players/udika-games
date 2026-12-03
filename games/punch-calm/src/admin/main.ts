/**
 * QUẢN TRỊ PUNCH CALM — Game Library · Custom Challenge Builder · Gán vào sự kiện · Tài khoản & quyền · Nhật ký.
 * Trang RIÊNG (admin.html), không trộn vào màn hình chơi, không tải camera / AI.
 *
 * Hai nơi lưu:
 *  - MÁY CHỦ (đăng nhập): phân quyền nhiều cấp, nhiều doanh nghiệp — quyền kiểm ở API (src/server/app.ts).
 *  - TRÊN MÁY (offline): một chủ máy, khoá bằng PIN nhân viên — KHÔNG phải phân quyền (xem CONFLICTS C6).
 * Nội dung người dùng chỉ đi qua textContent / value — không innerHTML.
 */
import {
  GAME_MODES,
  MODE_FIELDS,
  MODE_INFO,
  MODE_WINS,
  POSITIONS,
  RANK_BY,
  SOUNDS,
  TARGET_FIELDS,
  MAX_TARGETS,
  newChallenge,
  newItem,
  newTarget,
  punchesToBreak,
  validateChallenge,
  assignToSlot,
  enabledModes,
  type Challenge,
  type ChallengeTarget,
  type GameModeKey,
  type GameplaySettings,
  type ItemKind,
  type RewardItem,
} from "../challenge/schema";
import * as local from "../challenge/store";
import { listEvents, saveEvent, type EventRecord } from "../theme/events";
import { importImage, loadAsset } from "../theme/assets";
import { requireStaff } from "../ui/staffPin";
import { api, ApiError, login, logout, token, type Me } from "./api";

// ---------------------------------------------------------------- tiện ích DOM
type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "text") el.textContent = String(v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k in el && typeof v !== "string") (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
const $main = document.getElementById("ad-main")!;
const $tabs = document.querySelector(".ad-tabs")!;
const $who = document.querySelector(".ad-who")!;
const $toast = document.getElementById("ad-toast")!;
let toastTimer = 0;
function toast(msg: string, err = false): void {
  $toast.textContent = msg;
  $toast.classList.toggle("err", err);
  $toast.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $toast.classList.remove("on"), err ? 6000 : 3000);
}
async function guard<T>(p: Promise<T>, ok?: string): Promise<T | null> {
  try {
    const r = await p;
    if (ok) toast(ok);
    return r;
  } catch (e) {
    toast((e as Error).message || "Lỗi.", true);
    return null;
  }
}

// ---------------------------------------------------------------- nơi lưu (máy chủ / trên máy) — cùng một giao diện
interface Backend {
  kind: "local" | "remote";
  label: string;
  can(p: string): boolean;
  list(): Promise<Challenge[]>;
  get(id: string): Promise<Challenge | null>;
  create(c: Challenge): Promise<string>;
  save(c: Challenge, ifUpdatedAt?: number): Promise<{ updatedAt: number; warnings: string[] }>;
  publish(id: string): Promise<number>;
  duplicate(id: string, title?: string): Promise<string>;
  archive(id: string): Promise<void>;
  versions(id: string): Promise<{ version: number; published_at: number }[]>;
}

const LOCAL_USER = "Chủ máy";
const localBackend: Backend = {
  kind: "local",
  label: "Dữ liệu trên máy (offline)",
  can: () => true,
  list: () => local.listChallenges(),
  get: (id) => local.getChallenge(id),
  create: async (c) => (await local.saveDraft(c, LOCAL_USER)).challenge.id,
  save: async (c, if_) => {
    const r = await local.saveDraft(c, LOCAL_USER, if_);
    return { updatedAt: r.challenge.updatedAt, warnings: r.warnings };
  },
  publish: async (id) => (await local.publishChallenge(id, LOCAL_USER)).version,
  duplicate: async (id, title) => (await local.duplicateChallenge(id, LOCAL_USER, title)).id,
  archive: (id) => local.archiveChallenge(id, LOCAL_USER),
  versions: async (id) => (await local.listVersions(id)).map((v) => ({ version: v.version, published_at: v.publishedAt })),
};

function remoteBackend(me: Me): Backend {
  return {
    kind: "remote",
    label: `Máy chủ · ${me.email} (${me.role})`,
    can: (p) => me.permissions.includes(p),
    list: () => api<Challenge[]>("GET", "/api/challenges"),
    get: (id) => api<Challenge>("GET", `/api/challenges/${id}`),
    create: async (c) => (await api<{ id: string }>("POST", "/api/challenges", { challenge: c })).id,
    save: (c, if_) => api("PUT", `/api/challenges/${c.id}`, { challenge: c, ifUpdatedAt: if_ }),
    publish: async (id) => (await api<{ version: number }>("POST", `/api/challenges/${id}/publish`)).version,
    duplicate: async (id, title) => (await api<{ id: string }>("POST", `/api/challenges/${id}/duplicate`, { title })).id,
    archive: async (id) => void (await api("DELETE", `/api/challenges/${id}`)),
    versions: (id) => api("GET", `/api/challenges/${id}/versions`),
  };
}

let be: Backend | null = null;
let me: Me | null = null;

// ---------------------------------------------------------------- khởi động: chọn nơi lưu
async function boot(): Promise<void> {
  if (token()) {
    const m = await api<Me>("GET", "/api/me").catch(() => null);
    if (m) return enter(remoteBackend(m), m);
  }
  renderStart();
}

function renderStart(): void {
  $tabs.replaceChildren();
  $who.replaceChildren();
  const email = h("input", { type: "email", placeholder: "email@doanhnghiep.vn", autocomplete: "username", required: true });
  const pw = h("input", { type: "password", placeholder: "Mật khẩu", autocomplete: "current-password", required: true });
  const form = h(
    "form",
    {
      class: "ad-card",
      onsubmit: async (e: Event) => {
        e.preventDefault();
        if (!(await guard(login(email.value, pw.value)))) return;
        const m = await guard(api<Me>("GET", "/api/me"));
        if (m) enter(remoteBackend(m), m);
      },
    },
    h("h2", { text: "Đăng nhập máy chủ" }),
    h("p", { class: "hint", text: "Phân quyền nhiều cấp, nhiều doanh nghiệp. Quyền được kiểm trên máy chủ." }),
    h("label", {}, "Email", email),
    h("label", {}, "Mật khẩu", pw),
    h("button", { class: "primary", type: "submit", text: "ĐĂNG NHẬP" }),
  );
  const off = h(
    "div",
    { class: "ad-card" },
    h("h2", { text: "Dữ liệu trên máy (offline)" }),
    h("p", { class: "hint", text: "Dùng khi không có mạng / không có máy chủ. Một chủ máy, khoá bằng PIN nhân viên — đây KHÔNG phải phân quyền nhiều cấp." }),
    h("button", {
      class: "primary",
      text: "MỞ DỮ LIỆU TRÊN MÁY",
      onclick: async () => {
        if (await requireStaff("Quản trị trên máy cần mã PIN nhân viên.")) enter(localBackend, null);
      },
    }),
  );
  $main.replaceChildren(h("section", { class: "ad-start" }, h("h1", { text: "PUNCH CALM — Quản trị trò chơi" }), h("div", { class: "ad-grid2" }, form, off)));
}

type Tab = "library" | "challenges" | "events" | "users" | "audit";
let tab: Tab = "library";
function enter(b: Backend, m: Me | null): void {
  be = b;
  me = m;
  $who.replaceChildren(
    h("span", { text: b.label }),
    h("button", {
      text: b.kind === "remote" ? "Đăng xuất" : "Thoát",
      onclick: async () => {
        if (b.kind === "remote") await logout();
        be = null;
        renderStart();
      },
    }),
  );
  const tabs: [Tab, string, boolean][] = [
    ["library", "THƯ VIỆN TRÒ CHƠI", b.can("library.view")],
    ["challenges", "THỬ THÁCH", b.can("library.view")],
    ["events", "SỰ KIỆN", b.can("event.manage") || b.can("challenge.assign")],
    ["users", "TÀI KHOẢN & QUYỀN", b.kind === "remote" && (b.can("user.manage") || b.can("tenant.manage"))],
    ["audit", "NHẬT KÝ", b.kind === "remote" && b.can("audit.view")],
  ];
  $tabs.replaceChildren(
    ...tabs
      .filter((t) => t[2])
      .map(([k, label]) => h("button", { role: "tab", "aria-selected": String(k === tab), text: label, onclick: () => go(k) })),
  );
  go(tabs.find((t) => t[0] === tab && t[2]) ? tab : "library");
}

function go(t: Tab, opt?: { mode?: GameModeKey }): void {
  tab = t;
  [...$tabs.children].forEach((b) => b.setAttribute("aria-selected", String((b as HTMLElement).textContent === TAB_LABEL[t])));
  if (t === "library") void renderLibrary();
  else if (t === "challenges") void renderList(opt?.mode);
  else if (t === "events") void renderEvents();
  else if (t === "users") void renderUsers();
  else void renderAudit();
}
const TAB_LABEL: Record<Tab, string> = { library: "THƯ VIỆN TRÒ CHƠI", challenges: "THỬ THÁCH", events: "SỰ KIỆN", users: "TÀI KHOẢN & QUYỀN", audit: "NHẬT KÝ" };

// ---------------------------------------------------------------- GAME LIBRARY (6 chế độ)
const MODE_ART: Record<GameModeKey, string> = { clown: "🤡", bag: "🥊", rush: "🎯", smash: "🧱", boss: "👾", hunt: "💰", dodge: "🥊" };

async function renderLibrary(): Promise<void> {
  const b = be!;
  const all = (await guard(b.list())) ?? [];
  let modes: { key: string; enabled: number }[] = GAME_MODES.map((k) => ({ key: k, enabled: 1 }));
  if (b.kind === "remote") modes = (await guard(api<{ key: string; enabled: number }[]>("GET", "/api/modes"))) ?? modes;
  const cards = GAME_MODES.map((k, i) => {
    const info = MODE_INFO[k];
    const n = all.filter((c) => c.mode === k).length;
    const on = !!modes.find((m) => m.key === k)?.enabled;
    const toggle =
      b.kind === "remote" && b.can("mode.manage")
        ? h("label", { class: "switch" }, h("input", { type: "checkbox", checked: on, onchange: async (e: Event) => guard(api("PATCH", `/api/modes/${k}`, { enabled: (e.target as HTMLInputElement).checked }), "Đã đổi trạng thái chế độ.") }), on ? " Đang bật" : " Đang tắt")
        : h("span", { class: on ? "tag ok" : "tag", text: on ? "Đang bật" : "Đang tắt (toàn hệ thống)" });
    return h(
      "article",
      { class: "lib-card" },
      h("div", { class: `lib-art m-${k}`, text: MODE_ART[k] }, h("span", { class: "lib-no", text: String(i + 1).padStart(2, "0") })),
      h(
        "div",
        { class: "lib-body" },
        h("h3", {}, info.name, h("small", { text: ` · ${info.nameVi}` })),
        h("p", { text: info.description }),
        h("div", { class: "lib-meta" }, toggle, h("span", { class: "tag", text: `${n} thử thách` })),
        h(
          "div",
          { class: "row" },
          h("button", { text: "XEM", onclick: () => preview(newChallenge(k, b.kind === "remote" ? me!.email : LOCAL_USER)) , disabled: k === "clown" }),
          h("button", {
            class: "primary",
            text: "TẠO THỬ THÁCH",
            disabled: !b.can("challenge.create") || k === "clown",
            title: k === "clown" ? "Punch Clown tuỳ biến trong Theme Studio (tên game, nhân vật, câu, màu, thời gian, combo)" : !b.can("challenge.create") ? "Tài khoản chưa được cấp quyền tạo thử thách" : "",
            onclick: () => openBuilder(newChallenge(k, b.kind === "remote" ? me!.email : LOCAL_USER), true),
          }),
          h("button", { text: "QUẢN LÝ", onclick: () => go("challenges", { mode: k }) }),
        ),
        k === "clown" ? h("p", { class: "hint", text: "Punch Clown tuỳ biến trong Theme Studio của sự kiện (trang chơi → QUẢN LÝ SỰ KIỆN)." }) : null,
      ),
    );
  });
  $main.replaceChildren(h("h1", { text: "GAME LIBRARY – THƯ VIỆN TRÒ CHƠI" }), h("div", { class: "lib-grid" }, ...cards));
}

// ---------------------------------------------------------------- danh sách thử thách
async function renderList(mode?: GameModeKey): Promise<void> {
  const b = be!;
  const all = ((await guard(b.list())) ?? []).filter((c) => !mode || c.mode === mode);
  const sel = h("select", { onchange: (e: Event) => renderList(((e.target as HTMLSelectElement).value || undefined) as GameModeKey | undefined) }, h("option", { value: "", text: "Tất cả chế độ" }), ...GAME_MODES.filter((m) => m !== "clown").map((m) => h("option", { value: m, text: MODE_INFO[m].name, selected: m === mode })));
  const rows = all.map((c) =>
    h(
      "tr",
      {},
      h("td", {}, h("b", { text: c.title }), h("div", { class: "hint", text: [c.company, c.program].filter(Boolean).join(" · ") })),
      h("td", { text: `${MODE_ART[c.mode]} ${MODE_INFO[c.mode].name}` }),
      h("td", {}, h("span", { class: c.status === "published" ? "tag ok" : "tag", text: c.status === "published" ? `Đã xuất bản v${c.version}` : c.version ? `Nháp (đã có v${c.version})` : "Nháp" }), c.scope === "system" ? h("span", { class: "tag sys", text: "MẪU HỆ THỐNG" }) : null),
      h("td", { text: c.updatedAt ? new Date(c.updatedAt).toLocaleString("vi-VN") : "" }),
      h(
        "td",
        { class: "row" },
        h("button", { text: "Sửa", disabled: !b.can("challenge.edit") || (c.scope === "system" && !b.can("template.system")), onclick: async () => openBuilder((await guard(b.get(c.id)))!, false) }),
        h("button", { text: "Xem trước", onclick: () => preview(c) }),
        h("button", { text: "Nhân bản", disabled: !b.can("challenge.duplicate"), onclick: async () => (await guard(b.duplicate(c.id), "Đã nhân bản.")) && renderList(mode) }),
        h("button", {
          text: "Lưu trữ",
          disabled: !b.can("challenge.delete") || (c.scope === "system" && !b.can("template.system")),
          onclick: async () => {
            if (confirm(`Lưu trữ “${c.title}”? Sự kiện đã gán vẫn giữ bản đã chụp.`)) (await guard(b.archive(c.id).then(() => true), "Đã lưu trữ.")) && renderList(mode);
          },
        }),
      ),
    ),
  );
  $main.replaceChildren(
    h("div", { class: "row between" }, h("h1", { text: "THỬ THÁCH" }), h("div", { class: "row" }, sel)),
    all.length ? h("table", { class: "ad-table" }, h("thead", {}, h("tr", {}, ...["Thử thách", "Chế độ", "Trạng thái", "Cập nhật", ""].map((x) => h("th", { text: x })))), h("tbody", {}, ...rows)) : h("p", { class: "hint", text: "Chưa có thử thách. Vào THƯ VIỆN TRÒ CHƠI → TẠO THỬ THÁCH." }),
  );
}

// ---------------------------------------------------------------- XEM TRƯỚC (đúng giao diện người chơi, không lưu)
let previewFrame: HTMLIFrameElement | null = null;
let previewReady = false;
let pending: Challenge | null = null;
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || (e.data as { type?: string })?.type !== "punchcalm-preview-ready") return;
  previewReady = true;
  if (pending) send(pending);
});
function send(c: Challenge): void {
  previewFrame?.contentWindow?.postMessage({ type: "punchcalm-preview", challenge: c }, location.origin);
}
function preview(c: Challenge): void {
  const v = validateChallenge(c);
  if (!v.ok) return toast(`Chưa xem trước được: ${v.errors.join(" ")}`, true);
  let dlg = document.querySelector<HTMLDialogElement>("dialog.pv");
  if (!dlg) {
    previewFrame = h("iframe", { src: "index.html?preview=1", title: "Xem trước", allow: "fullscreen" });
    previewReady = false;
    dlg = h("dialog", { class: "pv" }, h("div", { class: "row between" }, h("b", { text: "XEM TRƯỚC — đúng màn hình người chơi (chuột / chạm, không lưu kết quả)" }), h("button", { text: "Quay lại chỉnh sửa", onclick: () => dlg!.close() })), previewFrame);
    document.body.append(dlg);
  }
  dlg.showModal();
  pending = v.value;
  if (previewReady) send(v.value);
}

// ---------------------------------------------------------------- BUILDER
let draft: Challenge;
let draftIsNew = false;
let lastSavedAt: number | undefined;
let dirty = false;

function openBuilder(c: Challenge, isNew: boolean): void {
  draft = structuredClone(validateChallenge(c).value);
  draftIsNew = isNew;
  lastSavedAt = isNew ? undefined : c.updatedAt;
  dirty = isNew;
  renderBuilder();
}

function set(fn: () => void, rerender = false): void {
  fn();
  dirty = true;
  if (rerender) renderBuilder();
}

function txt(label: string, get: () => string, put: (v: string) => void, opts: { max?: number; area?: boolean; placeholder?: string; hint?: string } = {}): HTMLElement {
  const el = opts.area ? h("textarea", { rows: 3, maxLength: opts.max ?? 400, placeholder: opts.placeholder ?? "" }) : h("input", { type: "text", maxLength: opts.max ?? 80, placeholder: opts.placeholder ?? "" });
  (el as HTMLInputElement).value = get();
  el.addEventListener("input", () => set(() => put((el as HTMLInputElement).value)));
  return h("label", { class: "fld" }, h("span", { text: label }), el, opts.hint ? h("small", { class: "hint", text: opts.hint }) : null);
}
function bi(label: string, get: () => string, put: (v: string) => void, getEn: () => string, putEn: (v: string) => void, opts: { max?: number; area?: boolean } = {}): HTMLElement {
  return h("div", { class: "bi" }, txt(`${label} 🇻🇳`, get, put, opts), txt(`${label} 🇬🇧 (để trống = dùng bản tiếng Việt)`, getEn, putEn, opts));
}
function num(label: string, get: () => number, put: (v: number) => void, min: number, max: number, step = 1, hint = ""): HTMLElement {
  const el = h("input", { type: "number", min, max, step });
  el.value = String(get());
  el.addEventListener("change", () => set(() => put(Math.min(max, Math.max(min, Number(el.value) || 0))), true));
  return h("label", { class: "fld" }, h("span", { text: label }), el, hint ? h("small", { class: "hint", text: hint }) : null);
}
function pick<T extends string>(label: string, get: () => T, put: (v: T) => void, opts: [T, string][], rerender = true): HTMLElement {
  const el = h("select", {}, ...opts.map(([v, l]) => h("option", { value: v, text: l, selected: v === get() })));
  el.addEventListener("change", () => set(() => put(el.value as T), rerender));
  return h("label", { class: "fld" }, h("span", { text: label }), el);
}
function chk(label: string, get: () => boolean, put: (v: boolean) => void, rerender = false): HTMLElement {
  const el = h("input", { type: "checkbox", checked: get() });
  el.addEventListener("change", () => set(() => put(el.checked), rerender));
  return h("label", { class: "chk" }, el, h("span", { text: label }));
}
function color(label: string, get: () => string, put: (v: string) => void): HTMLElement {
  const el = h("input", { type: "color", value: get() });
  el.addEventListener("input", () => set(() => put(el.value)));
  return h("label", { class: "fld color" }, h("span", { text: label }), el);
}
function image(label: string, get: () => string | null, put: (v: string | null) => void): HTMLElement {
  const thumb = h("img", { class: "thumb", alt: "" });
  const id = get();
  if (id) void loadAsset(id).then((im) => im && (thumb.src = im.src));
  const remote = be!.kind === "remote";
  const input = h("input", {
    type: "file",
    accept: "image/*",
    hidden: true,
    onchange: async (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      const nid = await guard(importImage(f, "background"));
      if (nid) set(() => put(nid), true);
    },
  });
  return h(
    "div",
    { class: "fld img" },
    h("span", { text: label }),
    h("div", { class: "row" }, id ? thumb : h("span", { class: "hint", text: "Chưa có ảnh" }), remote ? h("small", { class: "hint", text: "Tải ảnh: chỉ ở chế độ trên máy (máy chủ chưa có kho ảnh — xem GAP)" }) : h("label", { class: "btn" }, "Tải ảnh lên", input), id ? h("button", { text: "Bỏ ảnh", onclick: () => set(() => put(null), true) }) : null),
  );
}
const sec = (title: string, open: boolean, ...kids: Child[]) => h("details", { class: "sec", open }, h("summary", { text: title }), h("div", { class: "sec-body" }, ...kids));

const GP_LABEL: Partial<Record<keyof GameplaySettings, string>> = {
  bagCount: "Số bao cát cùng lúc",
  bagShape: "Hình bao cát",
  spawnMs: "Nhịp sáng mục tiêu (ms, cấp đầu)",
  lifeMs: "Mục tiêu sáng bao lâu (ms, cấp đầu)",
  simultaneous: "Số mục tiêu sáng cùng lúc",
  columns: "Số khối mỗi hàng",
  rows: "Số hàng mỗi bức tường",
  layers: "Số lớp tường",
  blockShape: "Kiểu khối",
  bossLook: "Hình Boss",
  bossScale: "Kích thước Boss",
  weakWindowMs: "Điểm yếu mở bao lâu (ms)",
  weakGapMs: "Nghỉ giữa hai lần mở (ms)",
  superComboAt: "SUPER COMBO khi combo đạt",
  superMultiplier: "Hệ số sát thương SUPER COMBO",
  baseDamage: "Sát thương mỗi cú (x1)",
  ramp: "Tốc độ tăng độ khó (0,5–2)",
  targetScale: "Kích thước mục tiêu (0,6–1,6)",
  targetHits: "Đủ bao nhiêu cú thì thắng",
  huntPattern: "Cách vật phẩm xuất hiện",
  waveSize: "Số vật phẩm mỗi đợt",
  waveEveryMs: "Thời gian giữa các đợt (ms)",
  comboChance: "Tỉ lệ găng đấm liền 2–3 cú (0–0,8)",
  labelScale: "Cỡ chữ in trên vật thể (0,7–1,4)",
  rushLook: "Kiểu mục tiêu bật lên",
  wallHardness: "Độ cứng tường (0 = không khối cứng · 1 = vừa · 2 = rất cứng)",
  faceWarp: "Cho phép người chơi bật hiệu ứng méo mặt",
  faceSwell: "Mặt sưng & bầm tím dần khi bị găng trúng",
};

function renderBuilder(): void {
  const c = draft;
  const m = c.mode;
  const fields = new Set(MODE_FIELDS[m]);
  const g = c.gameplay;
  const v = validateChallenge(c);

  // A. THÔNG TIN CƠ BẢN
  const basic = sec(
    "A. THÔNG TIN CƠ BẢN",
    true,
    bi("Tên thử thách *", () => c.title, (x) => (c.title = x), () => c.en.title, (x) => (c.en.title = x), { max: 60 }),
    bi("Tên trò chơi trên màn hình", () => c.displayName, (x) => (c.displayName = x), () => c.en.displayName, (x) => (c.en.displayName = x), { max: 60 }),
    h("div", { class: "grid3" }, txt("Tên chương trình", () => c.program, (x) => (c.program = x)), txt("Tên doanh nghiệp", () => c.company, (x) => (c.company = x)), h("div", { class: "fld" }, h("span", { text: "Người tạo / sửa" }), h("b", { text: `${c.createdBy || "—"} / ${c.updatedBy || "—"}` }))),
    bi("Mô tả", () => c.description, (x) => (c.description = x), () => c.en.description, (x) => (c.en.description = x), { area: true }),
    bi("Thông điệp chính", () => c.mainMessage, (x) => (c.mainMessage = x), () => c.en.mainMessage, (x) => (c.en.mainMessage = x)),
    h(
      "div",
      { class: "grid3" },
      h("div", { class: "fld" }, h("span", { text: "Chế độ chơi" }), h("b", { text: `${MODE_ART[m]} ${MODE_INFO[m].name} (không đổi sau khi tạo)` })),
      pick("Thời gian chơi", () => String([5, 10, 15, 30, 60, 90].includes(c.durationS) ? c.durationS : "custom"), (x) => x !== "custom" && (c.durationS = Number(x)), [["5", "5 giây"], ["10", "10 giây"], ["15", "15 giây"], ["30", "30 giây"], ["60", "60 giây"], ["90", "90 giây"], ["custom", "Tuỳ ý…"]]),
      num("Hoặc nhập số giây", () => c.durationS, (x) => (c.durationS = x), 5, 600),
    ),
    h("div", { class: "grid3" }, pick("Độ khó", () => c.difficulty, (x) => (c.difficulty = x), [["auto", "Tự động tăng dần"], ["easy", "Dễ"], ["normal", "Vừa"], ["hard", "Khó"]]), h("div", { class: "fld" }, h("span", { text: "Trạng thái" }), h("b", { text: c.status === "published" ? `Đã xuất bản v${c.version}` : `Nháp${c.version ? ` (đã có v${c.version})` : ""}` }))),
  );

  // B. NỘI DUNG (mục tiêu)
  const tf = new Set(TARGET_FIELDS[m]);
  const noun = MODE_INFO[m].targetNoun;
  const targetRow = (t: ChallengeTarget, i: number) =>
    h(
      "div",
      { class: "trow" },
      h("div", { class: "tnum", text: String(i + 1) }),
      h(
        "div",
        { class: "tfields" },
        h("div", { class: "bi" }, txt(`Tên ${noun} 🇻🇳 *`, () => t.label, (x) => (t.label = x), { max: 40 }), txt("🇬🇧 English", () => t.labelEn, (x) => (t.labelEn = x), { max: 40 })),
        tf.has("description") ? h("div", { class: "bi" }, txt("Mô tả 🇻🇳", () => t.description, (x) => (t.description = x)), txt("🇬🇧", () => t.descriptionEn, (x) => (t.descriptionEn = x))) : null,
        h(
          "div",
          { class: "grid4" },
          tf.has("icon") ? txt("Icon (emoji)", () => t.icon, (x) => (t.icon = x), { max: 4 }) : null,
          tf.has("color") ? color("Màu", () => t.color, (x) => (t.color = x)) : null,
          tf.has("points") ? num("Điểm mỗi cú", () => t.points, (x) => (t.points = x), 0, 1000) : null,
          tf.has("hp") ? num(m === "boss" ? "HP giai đoạn" : "Độ bền HP", () => t.hp, (x) => (t.hp = x), 1, 10_000_000, 100, `≈ ${punchesToBreak(t.hp, g.baseDamage)} cú (x1) · ${punchesToBreak(t.hp, g.baseDamage, 2)} (x2) · ${punchesToBreak(t.hp, g.baseDamage, 4)} (x4)`) : null,
          tf.has("size") ? num("Cỡ (0,6–1,6)", () => t.size, (x) => (t.size = x), 0.6, 1.6, 0.1) : null,
          tf.has("special") ? chk("Mục tiêu đặc biệt (thưởng lớn)", () => t.special, (x) => (t.special = x)) : null,
        ),
        tf.has("image") ? image("Ảnh", () => t.image, (x) => (t.image = x)) : null,
      ),
      h(
        "div",
        { class: "tact" },
        h("button", { title: "Lên", text: "▲", disabled: i === 0, onclick: () => set(() => c.targets.splice(i - 1, 0, ...c.targets.splice(i, 1)), true) }),
        h("button", { title: "Xuống", text: "▼", disabled: i === c.targets.length - 1, onclick: () => set(() => c.targets.splice(i + 1, 0, ...c.targets.splice(i, 1)), true) }),
        h("button", { title: "Nhân bản", text: "⧉", disabled: c.targets.length >= MAX_TARGETS[m], onclick: () => set(() => c.targets.splice(i + 1, 0, { ...structuredClone(t), id: `t${Date.now().toString(36)}` }), true) }),
        h("button", { title: "Xoá", text: "✕", onclick: () => set(() => c.targets.splice(i, 1), true) }),
      ),
    );
  const content =
    m === "hunt"
      ? sec("B. NỘI DUNG", true, h("p", { class: "hint", text: "Salary Hunter không có mục tiêu để phá — nội dung là các VẬT PHẨM lương thưởng (mục E bên dưới)." }))
      : sec(
          `B. NỘI DUNG — ${c.targets.length} ${noun}`,
          true,
          ...c.targets.map(targetRow),
          h("button", { class: "primary", text: `+ Thêm ${noun}`, disabled: c.targets.length >= MAX_TARGETS[m], onclick: () => set(() => c.targets.push(newTarget(m, `${noun} ${c.targets.length + 1}`, c.targets.length)), true) }),
        );

  // C. GAMEPLAY — chỉ các trường của chế độ này
  const gp: Child[] = [];
  if (fields.has("baseDamage")) gp.push(num(GP_LABEL.baseDamage!, () => g.baseDamage, (x) => (g.baseDamage = x), 1, 100000, 10));
  if (fields.has("bagCount")) gp.push(num(GP_LABEL.bagCount!, () => g.bagCount, (x) => (g.bagCount = x), 1, 5));
  if (fields.has("bagShape")) gp.push(pick(GP_LABEL.bagShape!, () => g.bagShape, (x) => (g.bagShape = x), [["classic", "Cổ điển"], ["round", "Tròn"], ["tall", "Dài"]]));
  if (fields.has("spawnMs")) gp.push(num((m === "dodge" ? "Khoảng cách giữa hai cú đấm của găng (ms, cấp đầu)" : GP_LABEL.spawnMs!), () => g.spawnMs, (x) => (g.spawnMs = x), 300, 5000, 50));
  if (fields.has("lifeMs")) gp.push(num(GP_LABEL.lifeMs!, () => g.lifeMs, (x) => (g.lifeMs = x), 400, 6000, 50));
  if (fields.has("simultaneous")) gp.push(num(GP_LABEL.simultaneous!, () => g.simultaneous, (x) => (g.simultaneous = x), 1, 3));
  if (fields.has("positions"))
    gp.push(h("div", { class: "fld" }, h("span", { text: "Vị trí xuất hiện" }), h("div", { class: "row" }, ...POSITIONS.map((p) => chk({ left: "Trái", right: "Phải", top: "Trên", bottom: "Dưới", center: "Giữa" }[p], () => g.positions.includes(p), (on) => (g.positions = on ? [...new Set([...g.positions, p])] : g.positions.filter((x) => x !== p)))))));
  if (fields.has("columns")) gp.push(num(GP_LABEL.columns!, () => g.columns, (x) => (g.columns = x), 2, 6));
  if (fields.has("rows")) gp.push(num(GP_LABEL.rows!, () => g.rows, (x) => (g.rows = x), 1, 4));
  if (fields.has("layers")) gp.push(num(GP_LABEL.layers!, () => g.layers, (x) => (g.layers = x), 1, 5));
  if (fields.has("blockShape")) gp.push(pick(GP_LABEL.blockShape!, () => g.blockShape, (x) => (g.blockShape = x), [["brick", "Gạch"], ["rounded", "Bo tròn"], ["glass", "Kính"], ["stone", "Đá"]]));
  if (fields.has("bossLook")) gp.push(pick(GP_LABEL.bossLook!, () => g.bossLook, (x) => (g.bossLook = x), [["robot", "Robot"], ["monster", "Quái vật"], ["blob", "Sinh vật"], ["image", "Ảnh tải lên"]]));
  if (fields.has("bossImage") && g.bossLook === "image") {
    gp.push(image("Ảnh Boss (KHÔNG dùng ảnh người thật)", () => g.bossImage, (x) => (g.bossImage = x)));
    gp.push(h("p", { class: "hint warn", text: "Chỉ dùng hình hoạt hình / robot / quái vật / logo. Không dùng ảnh chân dung người thật làm mục tiêu đấm." }));
  }
  if (fields.has("bossScale")) gp.push(num(GP_LABEL.bossScale!, () => g.bossScale, (x) => (g.bossScale = x), 0.6, 1.4, 0.1));
  if (fields.has("weakWindowMs")) gp.push(num(GP_LABEL.weakWindowMs!, () => g.weakWindowMs, (x) => (g.weakWindowMs = x), 400, 4000, 50));
  if (fields.has("weakGapMs")) gp.push(num(GP_LABEL.weakGapMs!, () => g.weakGapMs, (x) => (g.weakGapMs = x), 0, 4000, 50));
  if (fields.has("superComboAt")) gp.push(num(GP_LABEL.superComboAt!, () => g.superComboAt, (x) => (g.superComboAt = x), 3, 50));
  if (fields.has("superMultiplier")) gp.push(num(GP_LABEL.superMultiplier!, () => g.superMultiplier, (x) => (g.superMultiplier = x), 1, 5, 0.5));
  if (fields.has("huntPattern")) gp.push(pick(GP_LABEL.huntPattern!, () => g.huntPattern, (x) => (g.huntPattern = x), [["random", "Ngẫu nhiên liên tục"], ["waves", "Theo từng đợt"]]));
  if (fields.has("waveSize") && g.huntPattern === "waves") gp.push(num(GP_LABEL.waveSize!, () => g.waveSize, (x) => (g.waveSize = x), 2, 10));
  if (fields.has("waveEveryMs") && g.huntPattern === "waves") gp.push(num(GP_LABEL.waveEveryMs!, () => g.waveEveryMs, (x) => (g.waveEveryMs = x), 2000, 20000, 500));
  if (fields.has("rushLook")) gp.push(pick(GP_LABEL.rushLook!, () => g.rushLook, (x) => (g.rushLook = x), [["character", "Nhân vật dễ thương (Người lớn: mặc vest, kính râm)"], ["board", "Bảng hồng tâm (chỉ bản Người lớn)"]]));
  if (fields.has("labelScale")) gp.push(num(GP_LABEL.labelScale!, () => g.labelScale, (x) => (g.labelScale = x), 0.7, 1.4, 0.05));
  if (fields.has("wallHardness")) gp.push(num(GP_LABEL.wallHardness!, () => g.wallHardness, (x) => (g.wallHardness = x), 0, 2, 0.25));
  if (fields.has("comboChance")) gp.push(num(GP_LABEL.comboChance!, () => g.comboChance, (x) => (g.comboChance = x), 0, 0.8, 0.05));
  if (fields.has("faceSwell")) {
    gp.push(chk(GP_LABEL.faceSwell!, () => g.faceSwell, (x) => (g.faceSwell = x)));
    gp.push(h("p", { class: "hint", text: "Mặc định BẬT. Bị trúng càng nhiều, mặt người chơi trên màn hình càng phồng to, thâm tím, mắt gấu trúc, u trán, dán băng. Xử lý ngay trên máy, không lưu/gửi hình." }));
  }
  if (fields.has("faceWarp")) {
    gp.push(chk(GP_LABEL.faceWarp!, () => g.faceWarp, (x) => (g.faceWarp = x)));
    gp.push(h("p", { class: "hint", text: "Mặc định TẮT. Khi bật ở đây, người chơi vẫn phải TỰ CHỌN “Bật méo mặt” trước ván. Không lưu video, không gửi hình đi đâu." }));
  }
  gp.push(num(GP_LABEL.ramp!, () => g.ramp, (x) => (g.ramp = x), 0.5, 2, 0.1));
  gp.push(num(GP_LABEL.targetScale!, () => g.targetScale, (x) => (g.targetScale = x), 0.6, 1.6, 0.1));
  if (MODE_WINS[m].length > 1) gp.push(pick("Điều kiện chiến thắng", () => g.winCondition, (x) => (g.winCondition = x), MODE_WINS[m].map((w) => [w, { time: "Chơi hết giờ", clear: m === "bag" ? "Đấm bay hết các thông điệp" : "Phá hết các lớp tường", hits: "Đủ số cú trúng" }[w]] as [typeof w, string])));
  else gp.push(h("div", { class: "fld" }, h("span", { text: "Điều kiện chiến thắng" }), h("b", { text: m === "boss" ? "Hạ Boss trước khi hết giờ" : "Chơi hết giờ" })));
  if (fields.has("targetHits") && g.winCondition === "hits") gp.push(num(GP_LABEL.targetHits!, () => g.targetHits, (x) => (g.targetHits = x), 5, 999));
  gp.push(pick("Hiệu ứng", () => g.fx, (x) => (g.fx = x), [["full", "Đầy đủ"], ["simple", "Đơn giản (máy yếu / nhìn rõ mục tiêu)"]]));
  gp.push(chk("Âm thanh", () => g.sound, (x) => (g.sound = x)));
  const sc = c.scoring;
  const gameplay = sec(
    "C. CẤU HÌNH GAMEPLAY & ĐIỂM",
    false,
    h("div", { class: "grid3" }, ...gp),
    h(
      "div",
      { class: "grid3" },
      num("Điểm mặc định mỗi cú", () => sc.perPunch, (x) => (sc.perPunch = x), 1, 1000),
      chk("Thưởng combo (theo thể lệ combo của sự kiện)", () => sc.combo, (x) => (sc.combo = x)),
      m !== "hunt" ? num("Thưởng phá xong mục tiêu", () => sc.clearBonus, (x) => (sc.clearBonus = x), 0, 5000) : null,
      m !== "hunt" ? num("Thưởng mục tiêu đặc biệt", () => sc.specialBonus, (x) => (sc.specialBonus = x), 0, 5000) : null,
      m !== "hunt" ? num("Thưởng chiến thắng", () => sc.winBonus, (x) => (sc.winBonus = x), 0, 10000) : null,
      m !== "hunt" ? num("Thưởng mỗi giây còn lại khi thắng", () => sc.timeBonusPerS, (x) => (sc.timeBonusPerS = x), 0, 100) : null,
      pick("Xếp hạng theo", () => c.ranking, (x) => (c.ranking = x), RANK_BY.map((r) => [r, { score: "Điểm (Võ sĩ mạnh nhất)", reward: "Tổng lương thưởng (Thợ săn)", items: "Số vật phẩm", combined: "Điểm + lương thưởng" }[r]] as [typeof r, string])),
    ),
  );

  // D. GIAO DIỆN
  const look = sec(
    "D. TÙY CHỈNH GIAO DIỆN & ÂM THANH",
    false,
    h("div", { class: "grid3" }, color("Màu nhận diện chính", () => c.branding.primary, (x) => (c.branding.primary = x)), color("Màu phụ", () => c.branding.secondary, (x) => (c.branding.secondary = x))),
    h("div", { class: "grid3" }, image("Logo doanh nghiệp", () => c.branding.logo, (x) => (c.branding.logo = x)), image("Hình nền", () => c.branding.background, (x) => (c.branding.background = x)), image("Ảnh thẻ chọn trò chơi", () => c.branding.cardImage, (x) => (c.branding.cardImage = x))),
    h("div", { class: "grid3" }, chk("Sân khấu theo màu nhận diện (bản Người lớn)", () => c.branding.stageTint, (x) => (c.branding.stageTint = x)), chk("Hiện logo trên sàn sân khấu (bản Người lớn)", () => c.branding.logoOnStage, (x) => (c.branding.logoOnStage = x))),
    bi("Phụ đề", () => c.subtitle, (x) => (c.subtitle = x), () => c.en.subtitle, (x) => (c.en.subtitle = x)),
    bi("Hướng dẫn", () => c.instructions, (x) => (c.instructions = x), () => c.en.instructions, (x) => (c.en.instructions = x), { area: true }),
    bi("Nội dung khi chiến thắng", () => c.winText, (x) => (c.winText = x), () => c.en.winText, (x) => (c.en.winText = x)),
    bi("Nội dung khi kết thúc", () => c.endText, (x) => (c.endText = x), () => c.en.endText, (x) => (c.en.endText = x)),
    h("div", { class: "grid3" }, ...(["start", "score", "win"] as const).map((k) => pick({ start: "Âm thanh bắt đầu", score: "Âm thanh ghi điểm", win: "Âm thanh chiến thắng" }[k], () => c.sounds[k], (x) => (c.sounds[k] = x), SOUNDS.map((s) => [s, { default: "Mặc định", arcade: "Arcade", bell: "Chuông", drum: "Trống", none: "Tắt" }[s]] as [typeof s, string]), false))),
  );

  // E. PHẦN THƯỞNG & POWER-UP
  const r = c.rewards;
  const itemRow = (it: RewardItem) =>
    h(
      "tr",
      {},
      h("td", {}, h("input", { type: "checkbox", checked: it.enabled, onchange: (e: Event) => set(() => (it.enabled = (e.target as HTMLInputElement).checked)) })),
      h("td", {}, inline(() => it.name, (x) => (it.name = x), 40), inline(() => it.nameEn, (x) => (it.nameEn = x), 40, "English")),
      h("td", {}, inline(() => it.icon, (x) => (it.icon = x), 4)),
      h("td", {}, h("input", { type: "color", value: it.color, oninput: (e: Event) => set(() => (it.color = (e.target as HTMLInputElement).value)) })),
      it.kind === "reward"
        ? h("td", {}, inlineNum(() => it.value, (x) => (it.value = x), 0, 100_000_000), h("select", { onchange: (e: Event) => set(() => (it.category = (e.target as HTMLSelectElement).value as "salary" | "bonus")) }, h("option", { value: "salary", text: "Lương", selected: it.category === "salary" }), h("option", { value: "bonus", text: "Thưởng", selected: it.category === "bonus" })))
        : it.kind === "power"
          ? h("td", {}, h("small", { text: "Sát thương x" }), inlineNum(() => it.damageMult, (x) => (it.damageMult = x), 1, 4), h("small", { text: " Điểm x" }), inlineNum(() => it.scoreMult, (x) => (it.scoreMult = x), 1, 4))
          : it.kind === "gold"
            ? h("td", {}, h("small", { text: "Giá trị thưởng x" }), inlineNum(() => it.rewardMult, (x) => (it.rewardMult = x), 1, 4))
            : it.kind === "energy"
              ? h("td", {}, h("small", { text: "+năng lượng " }), inlineNum(() => it.energy, (x) => (it.energy = x), 1, 1000))
              : h("td", { text: "Kích hoạt SUPER PUNCH" }),
      h("td", {}, inlineNum(() => it.points, (x) => (it.points = x), 0, 10000)),
      h("td", {}, h("select", { onchange: (e: Event) => set(() => (it.rarity = (e.target as HTMLSelectElement).value as RewardItem["rarity"])) }, ...(["common", "rare", "epic"] as const).map((x) => h("option", { value: x, text: { common: "Thường", rare: "Hiếm", epic: "Cực hiếm" }[x], selected: it.rarity === x })))),
      h("td", {}, inlineNum(() => it.weight, (x) => (it.weight = x), 0, 1000, 0.5)),
      h("td", {}, inlineNum(() => it.maxPerRound, (x) => (it.maxPerRound = x), 0, 999)),
      h("td", {}, inlineNum(() => it.lifeMs, (x) => (it.lifeMs = x), 800, 10000, 100)),
      h("td", {}, inlineNum(() => it.appearFrom, (x) => (it.appearFrom = x), 0, 95)),
      h("td", {}, h("select", { onchange: (e: Event) => set(() => (it.fx = (e.target as HTMLSelectElement).value as RewardItem["fx"])) }, ...(["sparkle", "burst", "gold", "jackpot"] as const).map((x) => h("option", { value: x, text: x.toUpperCase(), selected: it.fx === x })))),
      h("td", {}, h("input", { type: "checkbox", checked: it.droppable, title: "Có thể rơi ra khi phá mục tiêu", onchange: (e: Event) => set(() => (it.droppable = (e.target as HTMLInputElement).checked)) })),
      h("td", { class: "row" }, h("button", { text: "⧉", title: "Nhân bản", onclick: () => set(() => r.items.splice(r.items.indexOf(it) + 1, 0, { ...structuredClone(it), id: `i${Date.now().toString(36)}` }), true) }), h("button", { text: "✕", title: "Xoá", onclick: () => set(() => r.items.splice(r.items.indexOf(it), 1), true) })),
    );
  const itemTable = (kinds: ItemKind[], add: [ItemKind, string][]) =>
    h(
      "div",
      { class: "scroll-x" },
      h(
        "table",
        { class: "ad-table items" },
        h("thead", {}, h("tr", {}, ...["Bật", "Tên 🇻🇳 / 🇬🇧", "Icon", "Màu", "Giá trị / Hệ số", "Điểm", "Độ hiếm", "Tỷ lệ", "Tối đa/lượt", "Tồn tại ms", "Từ % giờ", "Hiệu ứng", "Rơi ra", ""].map((x) => h("th", { text: x })))),
        h("tbody", {}, ...r.items.filter((i) => kinds.includes(i.kind)).map(itemRow)),
      ),
      h("div", { class: "row" }, ...add.map(([k, l]) => h("button", { text: `+ ${l}`, onclick: () => set(() => r.items.push(newItem(k, l)), true) }))),
    );
  const rewards =
    m === "clown"
      ? null
      : sec(
          m === "hunt" ? "E. VẬT PHẨM LƯƠNG THƯỞNG (SALARY HUNTER)" : "E. REWARD & POWER-UP SETTINGS",
          m === "hunt",
          m !== "hunt" ? h("div", { class: "row" }, chk("Bật SĂN LƯƠNG THƯỞNG (vật phẩm thưởng)", () => r.enabled, (x) => (r.enabled = x)), chk("Bật POWER-UP", () => r.powerEnabled, (x) => (r.powerEnabled = x))) : null,
          h("div", { class: "grid4" }, txt("Đơn vị thưởng (VD: đ, xu, điểm thưởng)", () => r.unit, (x) => (r.unit = x), { max: 16 }), num("Giới hạn tổng thưởng / lượt", () => r.maxTotal, (x) => (r.maxTotal = x), 1000, 1e12, 1000)),
          h("p", { class: "hint", text: "Giá trị là TIỀN ẢO trong trò chơi — không tự động là tiền doanh nghiệp phải chi trả." }),
          h("h4", { text: "TAB 1 · REWARD ITEMS" }),
          itemTable(["reward", "gold"], [["reward", "Vật phẩm thưởng"], ["gold", "GOLD x2"]]),
          m !== "hunt" ? h("h4", { text: "TAB 2 · POWER-UP ITEMS (hệ số SÁT THƯƠNG và ĐIỂM đặt riêng)" }) : h("h4", { text: "TAB 2 · POWER-UP (không bắt buộc với Salary Hunter)" }),
          itemTable(["power", "energy", "super"], [["power", "POWER x2"], ["energy", "ENERGY"], ["super", "SUPER PUNCH"]]),
          h(
            "div",
            { class: "grid4" },
            pick("POWER hiệu lực theo", () => r.power.mode, (x) => (r.power.mode = x), [["time", "Thời gian"], ["punches", "Số cú trúng"]]),
            r.power.mode === "time" ? pick("Số giây", () => String(r.power.seconds), (x) => (r.power.seconds = Number(x)), [["3", "3 giây"], ["5", "5 giây"], ["10", "10 giây"], ["15", "15 giây"]], false) : pick("Số cú", () => String(r.power.punches), (x) => (r.power.punches = Number(x)), [["3", "3 cú"], ["5", "5 cú"], ["10", "10 cú"]], false),
            chk("Cho phép NHÂN CHỒNG hệ số (x2·x3 = x6)", () => r.power.stack, (x) => (r.power.stack = x)),
            pick("GOLD hiệu lực theo", () => r.gold.mode, (x) => (r.gold.mode = x), [["time", "Thời gian (GOLD RUSH)"], ["punches", "Số vật phẩm tiếp theo"]]),
            r.gold.mode === "time" ? num("GOLD: số giây", () => r.gold.seconds, (x) => (r.gold.seconds = x), 1, 60) : num("GOLD: số vật phẩm", () => r.gold.punches, (x) => (r.gold.punches = x), 1, 50),
          ),
          h(
            "div",
            { class: "grid4" },
            chk("Thanh ENERGY → SUPER PUNCH", () => r.energy.enabled, (x) => (r.energy.enabled = x)),
            num("Năng lượng tối đa", () => r.energy.max, (x) => (r.energy.max = x), 10, 10000),
            num("Hệ số SUPER PUNCH", () => r.energy.multiplier, (x) => (r.energy.multiplier = x), 2, 4),
            pick("SUPER PUNCH theo", () => r.energy.mode, (x) => (r.energy.mode = x), [["punches", "Số cú"], ["time", "Thời gian"]]),
            r.energy.mode === "time" ? num("SUPER: số giây", () => r.energy.seconds, (x) => (r.energy.seconds = x), 1, 60) : num("SUPER: số cú", () => r.energy.punches, (x) => (r.energy.punches = x), 1, 50),
          ),
          h("h4", { text: "TAB 3 · DROP SETTINGS & XUẤT HIỆN" }),
          h(
            "div",
            { class: "grid4" },
            chk("Vật phẩm xuất hiện NGẪU NHIÊN", () => r.spawn.enabled, (x) => (r.spawn.enabled = x)),
            num("Nhịp xuất hiện (ms)", () => r.spawn.everyMs, (x) => (r.spawn.everyMs = x), 800, 30000, 100),
            num("Tối đa trên màn hình", () => r.spawn.maxOnScreen, (x) => (r.spawn.maxOnScreen = x), 1, 5),
            m !== "hunt" && m !== "rush" ? chk("Rơi vật phẩm khi PHÁ mục tiêu", () => r.drops.enabled, (x) => (r.drops.enabled = x)) : null,
            m !== "hunt" && m !== "rush" ? num("Tỷ lệ rơi — mục tiêu thường (%)", () => r.drops.chanceNormal, (x) => (r.drops.chanceNormal = x), 0, 100) : null,
            m !== "hunt" && m !== "rush" ? num("Tỷ lệ rơi — đặc biệt (%)", () => r.drops.chanceSpecial, (x) => (r.drops.chanceSpecial = x), 0, 100) : null,
            m !== "hunt" && m !== "rush" ? num("Tối đa vật phẩm mỗi lần phá", () => r.drops.maxPerBreak, (x) => (r.drops.maxPerBreak = x), 1, 8) : null,
            m === "boss" ? pick("Vật phẩm đặc biệt khi hạ Boss", () => (r.drops.bossItemId ?? "") as string, (x) => (r.drops.bossItemId = x || null), [["", "Không"], ...r.items.map((i) => [i.id, i.name] as [string, string])]) : null,
          ),
        );

  const status = h(
    "div",
    { class: `vstatus ${v.ok ? "ok" : "bad"}` },
    v.ok ? "✓ Hợp lệ — có thể lưu và xuất bản" : `✕ ${v.errors.join(" · ")}`,
    v.warnings.length ? h("div", { class: "hint", text: `Lưu ý: ${v.warnings.join(" · ")}` }) : null,
  );
  const b = be!;
  const bar = h(
    "div",
    { class: "builder-bar" },
    h("button", { text: "HỦY", onclick: () => (!dirty || confirm("Bỏ các thay đổi chưa lưu?")) && go("challenges", { mode: m }) }),
    h("button", { text: "XEM TRƯỚC", onclick: () => preview(draft) }),
    h("button", { text: "LƯU BẢN NHÁP", class: "primary", disabled: !(draftIsNew ? b.can("challenge.create") : b.can("challenge.edit")), onclick: () => void saveDraft() }),
    h("button", { text: "XUẤT BẢN", class: "gold", disabled: !b.can("challenge.publish"), onclick: () => void publish() }),
    h("button", { text: "NHÂN BẢN", disabled: draftIsNew || !b.can("challenge.duplicate"), onclick: async () => (await guard(b.duplicate(draft.id), "Đã nhân bản — đang mở bản sao.").then(async (id) => id && openBuilder((await b.get(id))!, false))) }),
  );
  $main.replaceChildren(h("h1", { text: `${draftIsNew ? "TẠO" : "SỬA"} THỬ THÁCH · ${MODE_INFO[m].name}` }), status, basic, content, gameplay, look, rewards ?? "", bar);
}

function inline(get: () => string, put: (v: string) => void, max: number, ph = ""): HTMLInputElement {
  const el = h("input", { type: "text", maxLength: max, placeholder: ph, class: "inl" });
  el.value = get();
  el.addEventListener("input", () => set(() => put(el.value)));
  return el;
}
function inlineNum(get: () => number, put: (v: number) => void, min: number, max: number, step = 1): HTMLInputElement {
  const el = h("input", { type: "number", min, max, step, class: "inl n" });
  el.value = String(get());
  el.addEventListener("change", () => set(() => put(Math.min(max, Math.max(min, Number(el.value) || 0)))));
  return el;
}

async function saveDraft(): Promise<boolean> {
  const b = be!;
  const v = validateChallenge(draft);
  if (!v.ok) {
    toast(v.errors.join(" "), true);
    return false;
  }
  if (draftIsNew) {
    const id = await guard(b.create(v.value));
    if (!id) return false;
    const c = await b.get(id);
    if (c) {
      draft = c;
      lastSavedAt = c.updatedAt;
    }
    draftIsNew = false;
  } else {
    const r = await guard(b.save(v.value, lastSavedAt));
    if (!r) return false;
    lastSavedAt = r.updatedAt;
    draft.status = "draft";
    draft.updatedAt = r.updatedAt;
  }
  dirty = false;
  toast("Đã lưu bản nháp.");
  renderBuilder();
  return true;
}

async function publish(): Promise<void> {
  if (dirty && !(await saveDraft())) return;
  const ver = await guard(be!.publish(draft.id));
  if (!ver) return;
  toast(`Đã XUẤT BẢN phiên bản ${ver}. Vào tab SỰ KIỆN để gán vào sự kiện.`);
  const c = await be!.get(draft.id);
  if (c) openBuilder(c, false);
}

// ---------------------------------------------------------------- SỰ KIỆN: bật/tắt chế độ, gán bản đã xuất bản
async function renderEvents(): Promise<void> {
  const b = be!;
  if (b.kind === "remote") return renderRemoteEvents();
  const events = (await guard(listEvents())) ?? [];
  const published = ((await guard(local.listChallenges())) ?? []).filter((c) => c.version > 0);
  const card = (ev: EventRecord) => {
    const rows = ev.modes.map((slot) => {
      const opts = published.filter((c) => c.mode === slot.mode);
      const cur = slot.snapshot;
      const latest = cur ? published.find((c) => c.id === cur.id) : null;
      const sel = h("select", {}, h("option", { value: "", text: slot.mode === "clown" ? "(theo Theme Studio)" : "— chọn thử thách đã xuất bản —" }), ...opts.map((c) => h("option", { value: c.id, text: `${c.title} · v${c.version}`, selected: c.id === slot.challengeId })));
      sel.disabled = slot.mode === "clown";
      return h(
        "tr",
        {},
        h("td", { text: `${MODE_ART[slot.mode]} ${MODE_INFO[slot.mode].name}` }),
        h("td", {}, h("input", { type: "checkbox", checked: slot.enabled, disabled: slot.mode !== "clown" && !cur, onchange: async (e: Event) => saveSlots(ev, ev.modes.map((s) => (s.mode === slot.mode ? { ...s, enabled: (e.target as HTMLInputElement).checked } : s))) })),
        h("td", {}, sel, cur ? h("div", { class: "hint", text: `Đang dùng: ${cur.title} · v${slot.version}` }) : null),
        h(
          "td",
          { class: "row" },
          h("button", {
            text: "Gán",
            disabled: slot.mode === "clown",
            onclick: async () => {
              const c = opts.find((x) => x.id === sel.value);
              if (!c) return toast("Chọn một thử thách đã xuất bản.", true);
              const ver = await local.getVersion(c.id, c.version);
              if (ver) await saveSlots(ev, assignToSlot(ev.modes, { ...ver, status: "published" }));
            },
          }),
          latest && slot.version !== null && latest.version > slot.version
            ? h("button", {
                class: "gold",
                text: `Cập nhật lên v${latest.version}`,
                title: "Sự kiện đang dùng bản cũ. Bản mới chỉ áp dụng khi bạn bấm.",
                onclick: async () => {
                  const ver = await local.getVersion(latest.id, latest.version);
                  if (ver && confirm(`Cập nhật “${latest.title}” từ v${slot.version} lên v${latest.version} cho sự kiện này?`)) await saveSlots(ev, assignToSlot(ev.modes, { ...ver, status: "published" }));
                },
              })
            : null,
          cur ? h("button", { text: "Nhân bản về thử thách", title: "Tạo thử thách mới từ bản đang dùng trong sự kiện (dùng lại cho sự kiện mới)", onclick: async () => (await guard(local.importChallenge(cur, LOCAL_USER), "Đã tạo thử thách nháp từ sự kiện.")) && renderEvents() }) : null,
        ),
      );
    });
    const on = enabledModes(ev.modes).length;
    return h("article", { class: "ad-card" }, h("h3", { text: `${ev.name}${ev.client ? ` · ${ev.client}` : ""}` }), h("p", { class: "hint", text: `${on} chế độ đang bật · ${on <= 1 ? "người chơi vào thẳng trò chơi" : "người chơi thấy màn hình CHOOSE YOUR CHALLENGE"}` }), h("table", { class: "ad-table" }, h("tbody", {}, ...rows)));
  };
  $main.replaceChildren(h("h1", { text: "SỰ KIỆN — chọn trò chơi & thử thách" }), h("p", { class: "hint", text: "Sự kiện tạo trong trang chơi → QUẢN LÝ SỰ KIỆN. Gán = chụp lại bản ĐÃ XUẤT BẢN (snapshot); sửa thử thách sau đó KHÔNG đổi sự kiện cho tới khi bạn bấm “Cập nhật lên vN”." }), ...(events.length ? events.map(card) : [h("p", { text: "Chưa có sự kiện trên máy này." })]));
}

async function saveSlots(ev: EventRecord, modes: EventRecord["modes"]): Promise<void> {
  if (["in_progress", "completed", "archived"].includes(ev.status) && !confirm("Sự kiện đang diễn ra / đã kết thúc. Vẫn đổi trò chơi?")) return;
  await guard(saveEvent({ ...ev, modes }), "Đã lưu cấu hình sự kiện.");
  void renderEvents();
}

async function renderRemoteEvents(): Promise<void> {
  const b = be!;
  const events = (await guard(api<{ id: string; name: string; client: string; status: string }[]>("GET", "/api/events"))) ?? [];
  const chs = ((await guard(b.list())) ?? []).filter((c) => c.version > 0);
  const name = h("input", { placeholder: "Tên sự kiện", maxLength: 80 });
  const create = b.can("event.manage") ? h("div", { class: "row" }, name, h("button", { class: "primary", text: "+ Tạo sự kiện", onclick: async () => name.value.trim() && (await guard(api("POST", "/api/events", { name: name.value }), "Đã tạo sự kiện.")) && renderRemoteEvents() })) : null;
  const cards = await Promise.all(
    events.map(async (ev) => {
      const pkg = await api<{ modes: { mode: GameModeKey; enabled: boolean; challengeId: string | null; version: number | null; snapshot: Challenge | null }[] }>("GET", `/api/events/${ev.id}/package`).catch(() => null);
      const rows = (pkg?.modes ?? []).map((s) => {
        const opts = chs.filter((c) => c.mode === s.mode);
        const sel = h("select", {}, h("option", { value: "", text: "— thử thách đã xuất bản —" }), ...opts.map((c) => h("option", { value: c.id, text: `${c.title} · v${c.version}${c.scope === "system" ? " (mẫu hệ thống)" : ""}`, selected: c.id === s.challengeId })));
        const latest = opts.find((c) => c.id === s.challengeId);
        return h(
          "tr",
          {},
          h("td", { text: `${MODE_ART[s.mode]} ${MODE_INFO[s.mode].name}` }),
          h("td", {}, h("input", { type: "checkbox", checked: s.enabled, disabled: !b.can("event.manage"), onchange: async (e: Event) => (await guard(api("PUT", `/api/events/${ev.id}/modes/${s.mode}`, { enabled: (e.target as HTMLInputElement).checked }), "Đã lưu.")) ?? renderRemoteEvents() })),
          h("td", {}, s.mode === "clown" ? h("span", { class: "hint", text: "Theme Studio" }) : sel, s.snapshot ? h("div", { class: "hint", text: `Đang dùng: ${s.snapshot.title} · v${s.version}` }) : null),
          h(
            "td",
            { class: "row" },
            s.mode !== "clown" ? h("button", { text: "Gán", disabled: !b.can("challenge.assign"), onclick: async () => sel.value && (await guard(api("PUT", `/api/events/${ev.id}/modes/${s.mode}`, { challengeId: sel.value }), "Đã gán (snapshot).")) && renderRemoteEvents() }) : null,
            latest && s.version !== null && latest.version > s.version ? h("button", { class: "gold", text: `Cập nhật lên v${latest.version}`, onclick: async () => (await guard(api("PUT", `/api/events/${ev.id}/modes/${s.mode}`, { challengeId: latest.id, version: latest.version }), "Đã cập nhật.")) && renderRemoteEvents() }) : null,
          ),
        );
      });
      return h("article", { class: "ad-card" }, h("h3", { text: `${ev.name}${ev.client ? ` · ${ev.client}` : ""}` }), h("table", { class: "ad-table" }, h("tbody", {}, ...rows)));
    }),
  );
  $main.replaceChildren(h("h1", { text: "SỰ KIỆN (máy chủ)" }), create ?? "", ...cards);
}

// ---------------------------------------------------------------- TÀI KHOẢN & QUYỀN (máy chủ)
interface UserRow {
  id: string;
  tenant_id: string | null;
  email: string;
  name: string;
  role: string;
  status: string;
  permissions: string[];
  overrides: { perm: string; effect: string }[];
}
const PERM_LABEL: Record<string, string> = {
  "library.view": "Xem thư viện",
  "challenge.create": "Tạo thử thách",
  "challenge.edit": "Sửa thử thách",
  "challenge.duplicate": "Nhân bản",
  "challenge.publish": "Xuất bản",
  "challenge.delete": "Lưu trữ / xoá",
  "challenge.assign": "Gán vào sự kiện",
  "template.system": "Mẫu hệ thống",
  "event.manage": "Quản lý sự kiện",
  "event.results": "Xem kết quả",
  "event.export": "Xuất báo cáo",
  "station.operate": "Vận hành trạm",
  "user.manage": "Quản lý tài khoản",
  "permission.grant": "Cấp quyền",
  "tenant.manage": "Quản lý doanh nghiệp",
  "mode.manage": "Bật/tắt chế độ",
  "audit.view": "Xem nhật ký",
};
async function renderUsers(): Promise<void> {
  const b = be!;
  const parts: Child[] = [h("h1", { text: "TÀI KHOẢN & QUYỀN" })];
  let tenants: { id: string; name: string; status: string }[] = [];
  if (b.can("tenant.manage")) {
    tenants = (await guard(api<typeof tenants>("GET", "/api/tenants"))) ?? [];
    const tn = h("input", { placeholder: "Tên doanh nghiệp / chủ sàn", maxLength: 100 });
    parts.push(
      h(
        "section",
        { class: "ad-card" },
        h("h3", { text: "Doanh nghiệp (Super Admin)" }),
        h("div", { class: "row" }, tn, h("button", { class: "primary", text: "+ Tạo doanh nghiệp", onclick: async () => tn.value.trim() && (await guard(api("POST", "/api/tenants", { name: tn.value }), "Đã tạo.")) && renderUsers() })),
        h("table", { class: "ad-table" }, h("tbody", {}, ...tenants.map((t) => h("tr", {}, h("td", { text: t.name }), h("td", { text: t.id }), h("td", {}, h("span", { class: t.status === "active" ? "tag ok" : "tag", text: t.status === "active" ? "Hoạt động" : "Đã khoá" })), h("td", {}, h("button", { text: t.status === "active" ? "Khoá" : "Mở khoá", onclick: async () => (await guard(api("PATCH", `/api/tenants/${t.id}`, { status: t.status === "active" ? "locked" : "active" }), "Đã cập nhật.")) && renderUsers() })))))),
      ),
    );
  }
  if (b.can("user.manage")) {
    const users = (await guard(api<UserRow[]>("GET", "/api/users"))) ?? [];
    const em = h("input", { type: "email", placeholder: "email" });
    const nm = h("input", { placeholder: "Họ tên" });
    const pw = h("input", { type: "password", placeholder: "Mật khẩu tạm (≥10 ký tự)", autocomplete: "new-password" });
    const roles = ["TENANT_OWNER", "EVENT_MANAGER", "STATION_OPERATOR"].filter((r) => me!.role === "SUPER_ADMIN" || (r !== "TENANT_OWNER" && !(me!.role === "EVENT_MANAGER" && r === "EVENT_MANAGER")));
    const role = h("select", {}, ...roles.map((r) => h("option", { value: r, text: r })));
    const ten = me!.role === "SUPER_ADMIN" ? h("select", {}, ...tenants.map((t) => h("option", { value: t.id, text: t.name }))) : null;
    parts.push(
      h(
        "section",
        { class: "ad-card" },
        h("h3", { text: "Tạo tài khoản" }),
        h("div", { class: "row wrap" }, em, nm, pw, role, ten, h("button", { class: "primary", text: "+ Tạo", onclick: async () => (await guard(api("POST", "/api/users", { email: em.value, name: nm.value, password: pw.value, role: role.value, tenantId: ten?.value }), "Đã tạo tài khoản.")) && renderUsers() })),
        h("p", { class: "hint", text: "Quyền riêng: tick để CẤP thêm, bỏ tick để THU HỒI. Có hiệu lực ngay ở lần thao tác kế tiếp của tài khoản đó. Không cấp được quyền bạn không có." }),
      ),
    );
    for (const u of users) {
      const grid = h(
        "div",
        { class: "perm-grid" },
        ...Object.keys(PERM_LABEL).map((p) => {
          const has = u.permissions.includes(p);
          const ov = u.overrides.find((o) => o.perm === p);
          const box = h("input", {
            type: "checkbox",
            checked: has,
            disabled: u.id === me!.id || !b.can("permission.grant") || (me!.role !== "SUPER_ADMIN" && !me!.permissions.includes(p)),
            onchange: async (e: Event) => (await guard(api("PUT", `/api/users/${u.id}/permissions`, (e.target as HTMLInputElement).checked ? { grant: [p] } : { revoke: [p] }), "Đã cập nhật quyền.")) ?? renderUsers(),
          });
          return h("label", { class: `perm ${ov ? `ov-${ov.effect}` : ""}`, title: ov ? (ov.effect === "grant" ? "Cấp thêm" : "Đã thu hồi") : "Theo vai trò" }, box, PERM_LABEL[p]);
        }),
      );
      parts.push(
        h(
          "section",
          { class: "ad-card" },
          h("div", { class: "row between" }, h("div", {}, h("b", { text: `${u.name} · ${u.email}` }), h("div", { class: "hint", text: `${u.role}${u.tenant_id ? ` · ${tenants.find((t) => t.id === u.tenant_id)?.name ?? u.tenant_id}` : ""}` })), h("div", { class: "row" }, h("span", { class: u.status === "active" ? "tag ok" : "tag", text: u.status === "active" ? "Hoạt động" : "Đã khoá" }), u.id !== me!.id ? h("button", { text: u.status === "active" ? "Khoá" : "Mở khoá", onclick: async () => (await guard(api("PATCH", `/api/users/${u.id}`, { status: u.status === "active" ? "locked" : "active" }), "Đã cập nhật.")) && renderUsers() }) : null)),
          grid,
        ),
      );
    }
  }
  $main.replaceChildren(...parts.filter(Boolean) as Node[]);
}

async function renderAudit(): Promise<void> {
  const logs = (await guard(api<{ id: number; at: number; user_id: string; tenant_id: string; action: string; target: string; detail: string }[]>("GET", "/api/audit"))) ?? [];
  $main.replaceChildren(
    h("h1", { text: "NHẬT KÝ THAO TÁC" }),
    h("table", { class: "ad-table" }, h("thead", {}, h("tr", {}, ...["Thời gian", "Người", "Thao tác", "Đối tượng", "Chi tiết"].map((x) => h("th", { text: x })))), h("tbody", {}, ...logs.map((l) => h("tr", {}, h("td", { text: new Date(l.at).toLocaleString("vi-VN") }), h("td", { text: l.user_id ?? "" }), h("td", { text: l.action }), h("td", { text: l.target }), h("td", { class: "mono", text: l.detail }))))),
  );
}

window.addEventListener("beforeunload", (e) => {
  if (dirty && document.querySelector(".builder-bar")) e.preventDefault();
});
void boot().catch((e: unknown) => toast(e instanceof ApiError ? e.message : String(e), true));
