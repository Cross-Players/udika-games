// Chọn câu nhắc: câu người chơi tự nhập (nếu có) → câu từ Google Sheet → câu mặc định.
import { STORAGE_KEYS } from "../config";
import { FEEDBACK_URL } from "../feedback/config";
import { DEFAULT_QUOTES } from "./quotes";

let remote: string[] = [];
let custom: string[] = [];
let last = "";

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Tách ô nhập: mỗi câu cách nhau bằng dấu phẩy hoặc xuống dòng */
export function parseQuotes(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

export function getCustomText(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.customQuotes) ?? "";
  } catch {
    return "";
  }
}

export function setCustomText(text: string): void {
  custom = parseQuotes(text);
  try {
    localStorage.setItem(STORAGE_KEYS.customQuotes, text);
  } catch {
    /* bỏ qua */
  }
}

/** Gọi khi mở game: dùng bản đã lưu ngay, rồi tải bản mới từ Google Sheet (qua Apps Script) ở nền. */
export async function initQuotes(): Promise<void> {
  custom = parseQuotes(getCustomText());
  remote = readJson<string[]>(STORAGE_KEYS.remoteQuotes) ?? [];
  if (!FEEDBACK_URL) return;
  try {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`${FEEDBACK_URL}?action=quotes`, { signal: ctrl.signal });
    window.clearTimeout(t);
    const data = (await res.json()) as { quotes?: unknown };
    const list = Array.isArray(data.quotes)
      ? data.quotes.map(String).map((s) => s.trim()).filter((s) => s.length > 1)
      : [];
    if (list.length) {
      remote = list;
      localStorage.setItem(STORAGE_KEYS.remoteQuotes, JSON.stringify(list));
    }
  } catch {
    /* mất mạng hoặc chưa cấu hình — dùng bản đã lưu / mặc định */
  }
}

export function randomQuote(): string {
  const pool = custom.length ? custom : remote.length ? remote : DEFAULT_QUOTES;
  let q = pool[Math.floor(Math.random() * pool.length)];
  if (q === last && pool.length > 1) q = pool[(pool.indexOf(q) + 1) % pool.length];
  last = q;
  return q;
}
