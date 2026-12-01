import { vi, type I18nKey } from "./vi";
import { en } from "./en";

/**
 * i18n TẬP TRUNG cho toàn nền tảng. Tiếng Việt mặc định, tiếng Anh đầy đủ tương đương.
 * - Từ điển đóng gói cùng mã (không tải qua mạng) → dùng được offline.
 * - `en` có kiểu Record<khoá của vi> → thiếu một khoá tiếng Anh là LỖI BIÊN DỊCH, không bao giờ hiện khoá thô.
 * - Đổi ngôn ngữ KHÔNG tải lại trang, không reset ván / điểm / cấu hình — chỉ vẽ lại chữ.
 * - Nội dung riêng của sự kiện (tên thử thách, mục tiêu, phần thưởng...) KHÔNG dịch tự động: lấy bản tiếng Anh
 *   do quản trị nhập (Challenge.en), thiếu thì dùng bản tiếng Việt (xem challenge/localize.ts).
 */
export type Lang = "vi" | "en";
export type { I18nKey };
const DICTS: Record<Lang, Record<string, string>> = { vi, en };
const KEY = "punchcalm.lang";

function initial(): Lang {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "vi") return q;
    const s = localStorage.getItem(KEY);
    if (s === "en" || s === "vi") return s;
  } catch {
    /* bỏ qua */
  }
  return "vi"; // mặc định tiếng Việt cho phiên mới
}

let current: Lang = typeof window === "undefined" ? "vi" : initial();
const listeners = new Set<(l: Lang) => void>();
const warned = new Set<string>();

export function lang(): Lang {
  return current;
}

/** Dịch một khoá. vars: {n} {name}... Tiếng Anh "nhiều|một" chọn theo vars.n. Thiếu khoá → dùng tiếng Việt, không hiện khoá. */
export function t(key: I18nKey, vars?: Record<string, string | number>): string {
  let s = DICTS[current][key] ?? DICTS.vi[key];
  if (s === undefined) {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(`[i18n] thiếu khoá: ${key}`);
    }
    return "";
  }
  if (s.includes("|")) {
    const [many, one] = s.split("|");
    s = vars && Number(vars.n) === 1 && one !== undefined ? one : many;
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (typeof vars[k] === "number" ? fmtNum(vars[k] as number) : String(vars[k])) : m));
  return s;
}

/** Số theo ngôn ngữ: 1.000.000 (vi) / 1,000,000 (en) */
export function fmtNum(n: number): string {
  return Math.round(n).toLocaleString(current === "vi" ? "vi-VN" : "en-US");
}

export function setLang(l: Lang): void {
  if (l === current) return;
  current = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* bỏ qua */
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = l;
    applyDom(document);
  }
  for (const f of listeners) f(l);
}

export function onLang(f: (l: Lang) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Chữ có **đậm** → nút <b> (tạo bằng DOM, không innerHTML — an toàn với mọi nội dung) */
export function renderRich(el: Element, text: string): void {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  el.replaceChildren(
    ...parts.map((p, i) => {
      if (i % 2 === 0) return document.createTextNode(p);
      const b = document.createElement("b");
      b.textContent = p;
      return b;
    }),
  );
}

/**
 * Gắn chữ cho mọi phần tử có data-i18n (textContent), data-i18n-rich (có **đậm**),
 * data-i18n-title, data-i18n-placeholder, data-i18n-aria. Gọi lại khi đổi ngôn ngữ.
 */
export function applyDom(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const v = t(el.dataset.i18n as I18nKey);
    if (v && el.textContent !== v) el.textContent = v;
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-rich]").forEach((el) => renderRich(el, t(el.dataset.i18nRich as I18nKey)));
  root.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => (el.title = t(el.dataset.i18nTitle as I18nKey)));
  root.querySelectorAll<HTMLElement>("[data-i18n-placeholder]").forEach((el) => el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder as I18nKey)));
  root.querySelectorAll<HTMLElement>("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria as I18nKey)));
}

/** Nút đổi ngôn ngữ (🇻🇳 VI / 🇬🇧 EN) */
export function langSwitcher(): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "lang-switch";
  wrap.setAttribute("role", "group");
  wrap.dataset.i18nAria = "lang.switch";
  for (const l of ["vi", "en"] as const) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.lang = l;
    b.textContent = l === "vi" ? "🇻🇳 VI" : "🇬🇧 EN";
    b.title = t(l === "vi" ? "lang.vi" : "lang.en");
    b.setAttribute("aria-pressed", String(l === current));
    b.onclick = () => setLang(l);
    wrap.append(b);
  }
  onLang((l) => wrap.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === l))));
  return wrap;
}
