/**
 * TRẠM ↔ MÁY CHỦ (offline-first):
 *  1. Nhân viên đăng nhập tài khoản STATION_OPERATOR trên máy trạm (một lần mỗi ngày sự kiện).
 *  2. "Tải gói sự kiện": tải snapshot các thử thách đã gán → lưu thành sự kiện trên máy → chơi được KHÔNG cần mạng.
 *  3. Kết quả lưu IndexedDB trước (không bao giờ mất khi rớt mạng), rồi đẩy lên máy chủ theo lô.
 *     Mỗi lượt có id duy nhất → máy chủ bỏ qua bản trùng (idempotent) → gửi lại bao nhiêu lần cũng không trùng.
 *  4. Tự thử lại khi có mạng trở lại và mỗi 60 giây.
 */
import { normalizeEventModes } from "../challenge/schema";
import { getEvent, saveEvent, setActiveId, freePlay, type EventRecord } from "../theme/events";
import { getAll, STORES } from "../theme/db";
import type { PlayRecord } from "../theme/plays";

const TOKEN = "punchcalm.stationToken";
const SYNCED = "punchcalm.synced";
const BATCH = 50;

export function stationToken(): string | null {
  try {
    return localStorage.getItem(TOKEN);
  } catch {
    return null;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const t = stationToken();
  const res = await fetch(path, { method, headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = (await res.json().catch(() => null)) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401) localStorage.removeItem(TOKEN);
    throw new Error(data?.error ?? `Lỗi máy chủ (${res.status})`);
  }
  return data;
}

export async function stationLogin(email: string, password: string): Promise<void> {
  const r = await call<{ token: string }>("POST", "/api/auth/login", { email, password });
  localStorage.setItem(TOKEN, r.token);
}

export function stationLogout(): void {
  localStorage.removeItem(TOKEN);
}

export async function serverEvents(): Promise<{ id: string; name: string; client: string }[]> {
  return call("GET", "/api/events");
}

/** Tải gói sự kiện về máy. Giữ giao diện (Theme) đã thiết lập trên máy nếu sự kiện đã có. */
export async function downloadPackage(eventId: string): Promise<EventRecord> {
  const pkg = await call<{ event: { id: string; name: string; client: string; date: string }; modes: unknown[] }>("GET", `/api/events/${eventId}/package`);
  const prev = await getEvent(pkg.event.id);
  const base = prev ?? { ...freePlay(), id: pkg.event.id, status: "ready" as const, createdAt: Date.now() };
  const ev: EventRecord = { ...base, name: pkg.event.name, client: pkg.event.client, date: pkg.event.date, updatedAt: Date.now(), modes: normalizeEventModes(pkg.modes) };
  await saveEvent(ev);
  setActiveId(ev.id);
  return ev;
}

function syncedSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SYNCED) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function markSynced(ids: string[]): void {
  const s = syncedSet();
  for (const i of ids) s.add(i);
  // giữ 20.000 id gần nhất (đủ cho nhiều ngày sự kiện)
  localStorage.setItem(SYNCED, JSON.stringify([...s].slice(-20000)));
}

/** Lượt chưa đồng bộ — chỉ lượt thuộc sự kiện tải từ máy chủ (id "ev_…") */
export async function pendingPlays(): Promise<PlayRecord[]> {
  const done = syncedSet();
  return (await getAll<PlayRecord>(STORES.plays)).filter((p) => p.eventId.startsWith("ev_") && !done.has(p.id));
}

let running = false;
export async function syncNow(stationId = ""): Promise<{ sent: number; accepted: number; duplicates: number; rejected: number; left: number }> {
  const out = { sent: 0, accepted: 0, duplicates: 0, rejected: 0, left: 0 };
  if (running || !stationToken() || !navigator.onLine) {
    out.left = (await pendingPlays()).length;
    return out;
  }
  running = true;
  try {
    const all = await pendingPlays();
    for (let i = 0; i < all.length; i += BATCH) {
      const chunk = all.slice(i, i + BATCH);
      const r = await call<{ accepted: number; duplicates: number; rejected: { id: string }[] }>("POST", "/api/results", {
        results: chunk.map((p) => ({ id: p.id, eventId: p.eventId, stationId, mode: p.mode ?? "clown", challengeId: p.challengeId ?? null, challengeVersion: p.challengeVersion ?? null, playerName: p.playerName, score: p.score, rewardTotal: p.stats.ext?.rewardTotal ?? 0, items: p.stats.ext?.itemsCollected ?? 0, finishedAt: p.finishedAt, stats: p.stats })),
      });
      const bad = new Set(r.rejected.map((x) => x.id));
      markSynced(chunk.filter((p) => !bad.has(p.id)).map((p) => p.id));
      out.sent += chunk.length;
      out.accepted += r.accepted;
      out.duplicates += r.duplicates;
      out.rejected += bad.size;
    }
  } finally {
    running = false;
  }
  out.left = (await pendingPlays()).length;
  return out;
}

/** Tự đồng bộ: khi có mạng trở lại, sau mỗi lượt, và mỗi 60 giây */
export function startAutoSync(stationId: () => string): void {
  const go = () => void syncNow(stationId()).catch(() => {});
  window.addEventListener("online", go);
  window.setInterval(go, 60_000);
  go();
}
