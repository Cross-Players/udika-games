// Ghi lỗi / crash gửi về Google Sheet (qua Apps Script, cùng URL với trang góp ý) — tab "Punch calm errors".
// Không gửi hình camera, tên/ảnh đối thủ hay câu nhắc người chơi tự nhập.
// Muốn chuyển sang Sentry sau này: chỉ cần thay phần thân logError/breadcrumb, nơi gọi giữ nguyên.
// Lỗi xảy ra trước khi file này chạy (bundle không tải/parse được) do script nhỏ trong <head> index.html bắt.
import { FEEDBACK_URL } from "../feedback/config";
import { IN_APP } from "../env/inApp";

export type Level = "fatal" | "error" | "warn";

/** Tối đa số báo cáo mỗi phiên — tránh một lỗi lặp mỗi khung hình làm ngập Sheet */
const MAX_REPORTS = 10;
const MAX_CRUMBS = 25;
const BUILD = import.meta.env.VITE_BUILD_ID ?? "";

const isLocalHost = /^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(location.hostname);
const enabled = !!FEEDBACK_URL && !import.meta.env.DEV && !isLocalHost;

const session = window.__pcEarly?.sid ?? Math.random().toString(36).slice(2, 10);
const t0 = performance.now();
const crumbs: string[] = [];
const seen = new Set<string>();
let sent = 0;
let contextProvider: () => Record<string, unknown> = () => ({});

const since = () => `${((performance.now() - t0) / 1000).toFixed(1)}s`;

/** Trạng thái game đính kèm mỗi báo cáo (chế độ chơi, đang chơi/tạm dừng, giây thứ mấy...) */
export function setContextProvider(fn: () => Record<string, unknown>): void {
  contextProvider = fn;
}

/** Các lỗi / cảnh báo gần đây (hiện trong Camera Diagnostics) */
export function recentProblems(): string[] {
  return crumbs.filter((c) => / (error|warn): /.test(c)).slice(-8);
}

/** Ghi lại một bước vừa xảy ra — gửi kèm khi có lỗi để biết lỗi xảy ra sau thao tác nào */
export function breadcrumb(msg: string): void {
  crumbs.push(`${since()} ${msg.slice(0, 140)}`);
  if (crumbs.length > MAX_CRUMBS) crumbs.shift();
}

function normalize(err: unknown): { name: string; message: string; stack: string } {
  if (err instanceof Error) return { name: err.name || "Error", message: err.message, stack: err.stack ?? "" };
  if (err && typeof err === "object") {
    const o = err as { name?: unknown; message?: unknown };
    return { name: String(o.name ?? "Object"), message: String(o.message ?? safeJson(err)), stack: "" };
  }
  return { name: "NonError", message: String(err), stack: "" };
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v).slice(0, 300);
  } catch {
    return String(v);
  }
}

function send(body: string): void {
  try {
    // text/plain: không cần CORS preflight, Apps Script đọc ở e.postData.contents
    if (navigator.sendBeacon?.(FEEDBACK_URL, new Blob([body], { type: "text/plain" }))) return;
  } catch {
    /* thử cách khác */
  }
  fetch(FEEDBACK_URL, {
    method: "POST",
    mode: "no-cors",
    keepalive: true,
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body,
  }).catch(() => {});
}

/** Báo một lỗi. Cùng một lỗi (tên + nội dung + dòng code) chỉ gửi một lần mỗi phiên. */
export function logError(err: unknown, level: Level = "error", extra?: Record<string, unknown>): void {
  try {
    const e = normalize(err);
    const top = e.stack.split("\n").find((l) => /:\d+:\d+/.test(l))?.trim() ?? "";
    const key = `${e.name}|${e.message}|${top}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (import.meta.env.DEV) console.warn(`[errorLog] ${level}`, err, extra ?? "");
    breadcrumb(`${level}: ${e.name}: ${e.message.slice(0, 80)}`);
    if (!enabled || sent >= MAX_REPORTS) return;
    sent++;

    let context: Record<string, unknown> = {};
    try {
      context = { ...contextProvider(), ...extra };
    } catch {
      context = { ...extra };
    }
    const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    send(
      JSON.stringify({
        kind: "error",
        app: "Punch Calm",
        level,
        name: e.name,
        message: e.message.slice(0, 500),
        stack: e.stack.slice(0, 2500),
        build: BUILD,
        session,
        inApp: IN_APP ?? "",
        page: location.origin + location.pathname,
        userAgent: navigator.userAgent,
        context: {
          ...context,
          uptime: since(),
          screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
          online: navigator.onLine,
          visibility: document.visibilityState,
          heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : undefined,
        },
        breadcrumbs: crumbs.join("\n"),
      }),
    );
  } catch {
    /* ghi lỗi không bao giờ được làm hỏng game */
  }
}

/** Lỗi tải file JS cũ sau khi deploy bản mới (tab mở lâu, file có hash cũ đã bị xoá) */
export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  // Chrome: "Failed to fetch dynamically imported module", Firefox: "error loading dynamically imported module",
  // Safari: "Importing a module script failed"
  return /dynamically imported module|Importing a module script failed/i.test(msg);
}

/** Tải lại trang một lần duy nhất mỗi phiên (để lấy bản mới). Trả false nếu đã thử rồi. */
export function reloadOnce(): boolean {
  const KEY = "punchcalm.reloadedForUpdate";
  try {
    if (sessionStorage.getItem(KEY)) return false;
    sessionStorage.setItem(KEY, "1");
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** Báo cho script trong <head> biết game đã khởi động xong (không thì nó gửi "BootFailed") */
export function markBooted(): void {
  window.__pcBooted = true;
  breadcrumb("booted");
}

// Bắt mọi lỗi chưa được xử lý. Từ lúc này script trong <head> nhường việc cho file này.
window.__pcLogger = true;
window.addEventListener("error", (ev) => {
  if (!(ev instanceof ErrorEvent)) return; // lỗi tải ảnh/script — không phải lỗi JS
  logError(ev.error ?? new Error(ev.message || "Script error"), "error", {
    where: "window.onerror",
    src: ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : undefined,
  });
});
window.addEventListener("unhandledrejection", (ev) => logError(ev.reason, "error", { where: "unhandledrejection" }));
breadcrumb(`start${IN_APP ? ` (in-app: ${IN_APP})` : ""}`);
