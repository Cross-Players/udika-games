import { normalizeEventModes, sampleEventModes, type EventModeSlot } from "../challenge/schema";
import { STORES, del, get, getAll, put, StorageError } from "./db";
import { defaultTheme, normalizeTheme, type Theme } from "./theme";
import { defaultAwards, defaultRules, normalizeAwards, normalizeRules, type AwardRules, type DifficultyRules } from "../engine/rules";

/**
 * Hồ sơ sự kiện (bản đầu của Event Library). Mỗi sự kiện có mã riêng và bộ giao diện riêng.
 * "Chơi tự do" (id "free") luôn tồn tại, dùng nền tím + dấu hỏi mặc định.
 * Phần giải đấu / kết quả của sự kiện sẽ được thêm ở giai đoạn Championship.
 */
export type EventStatus = "draft" | "preparing" | "ready" | "in_progress" | "paused" | "completed" | "archived" | "trash";
export const STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Bản nháp",
  preparing: "Đang chuẩn bị",
  ready: "Sẵn sàng",
  in_progress: "Đang tổ chức",
  paused: "Tạm dừng",
  completed: "Hoàn thành",
  archived: "Đã lưu trữ",
  trash: "Thùng rác",
};

export interface EventRecord {
  id: string;
  name: string;
  client: string;
  date: string;
  status: EventStatus;
  createdAt: number;
  updatedAt: number;
  theme: Theme;
  /** Độ khó động (Phần 48) — khoá khi thi đấu chính thức */
  rules: DifficultyRules;
  /** Bộ danh hiệu sau mỗi lượt (Phần 47) */
  awards: AwardRules;
  /** 6 chế độ: bật/tắt + bản chụp (snapshot) thử thách đã xuất bản. Mẫu gốc đổi KHÔNG làm đổi sự kiện. */
  modes: EventModeSlot[];
}

export const FREE_PLAY_ID = "free";
const ACTIVE_KEY = "punchcalm.activeEvent";

function newId(): string {
  const r = crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `ev-${r}`;
}

export function freePlay(): EventRecord {
  return { id: FREE_PLAY_ID, name: "Chơi tự do", client: "", date: "", status: "ready", createdAt: 0, updatedAt: 0, theme: defaultTheme(), rules: defaultRules(), awards: defaultAwards(), modes: sampleEventModes() };
}

function normalizeEvent(raw: any): EventRecord {
  return {
    id: String(raw.id),
    name: String(raw.name ?? "Sự kiện").slice(0, 80),
    client: String(raw.client ?? "").slice(0, 80),
    date: String(raw.date ?? "").slice(0, 10),
    status: (raw.status in STATUS_LABELS ? raw.status : "draft") as EventStatus,
    createdAt: Number(raw.createdAt) || 0,
    updatedAt: Number(raw.updatedAt) || 0,
    theme: normalizeTheme(raw.theme),
    rules: normalizeRules(raw.rules),
    awards: normalizeAwards(raw.awards),
    // sự kiện cũ (trước bản 0.6) chưa có trường này → mở khoá cả 6 trò với thử thách mẫu.
    // "Chơi tự do" luôn mở đủ 6 trò (dữ liệu lưu từ bản cũ từng khiến chỉ còn Punch Clown).
    modes: String(raw.id) === FREE_PLAY_ID ? normalizeEventModes(raw.modes).map((s) => ({ ...s, enabled: true })) : normalizeEventModes(raw.modes),
  };
}

export async function listEvents(includeTrash = false): Promise<EventRecord[]> {
  const all = (await getAll<any>(STORES.events)).map(normalizeEvent);
  const free = all.find((e) => e.id === FREE_PLAY_ID) ?? freePlay();
  const rest = all
    .filter((e) => e.id !== FREE_PLAY_ID && (includeTrash || e.status !== "trash"))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return [free, ...rest];
}

export async function getEvent(id: string): Promise<EventRecord | null> {
  if (id === FREE_PLAY_ID) {
    const saved = await get<any>(STORES.events, FREE_PLAY_ID).catch(() => undefined);
    return saved ? normalizeEvent(saved) : freePlay();
  }
  const r = await get<any>(STORES.events, id);
  return r ? normalizeEvent(r) : null;
}

/** Lưu sự kiện. Chỉ resolve khi đã ghi xong VÀ đọc lại khớp — không báo thành công khi lưu hỏng. */
export async function saveEvent(ev: EventRecord): Promise<EventRecord> {
  const rec = { ...ev, theme: normalizeTheme(ev.theme), rules: normalizeRules(ev.rules), awards: normalizeAwards(ev.awards), updatedAt: Date.now() };
  await put(STORES.events, rec);
  const check = await get<any>(STORES.events, rec.id);
  if (!check || check.updatedAt !== rec.updatedAt) throw new StorageError("Dữ liệu chưa được lưu đúng — hãy thử lại.");
  return normalizeEvent(check);
}

export async function createEvent(name: string, client = "", date = ""): Promise<EventRecord> {
  const now = Date.now();
  return saveEvent({
    id: newId(),
    name: name.trim() || "Sự kiện mới",
    client,
    date,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    theme: defaultTheme(),
    rules: defaultRules(),
    awards: defaultAwards(),
    modes: sampleEventModes(),
  });
}

/**
 * Nhân bản: sao chép thiết kế, nội dung, cấu hình. KHÔNG sao chép điểm, lịch sử, xếp hạng (khi các phần đó có).
 * Ảnh không bị sao chép mà dùng chung mã (ảnh không bao giờ bị sửa) → sự kiện gốc không bị ảnh hưởng.
 */
export async function duplicateEvent(src: EventRecord, name?: string): Promise<EventRecord> {
  const now = Date.now();
  return saveEvent({
    id: newId(),
    name: name ?? `${src.name} (bản sao)`,
    client: src.client,
    date: "",
    status: "draft",
    createdAt: now,
    updatedAt: now,
    theme: normalizeTheme(JSON.parse(JSON.stringify(src.theme))),
    rules: normalizeRules(JSON.parse(JSON.stringify(src.rules))),
    awards: normalizeAwards(JSON.parse(JSON.stringify(src.awards))),
    modes: normalizeEventModes(JSON.parse(JSON.stringify(src.modes ?? []))),
  });
}

/** Xoá = chuyển vào thùng rác (khôi phục được). Không xoá được "Chơi tự do". */
export async function trashEvent(ev: EventRecord): Promise<void> {
  if (ev.id === FREE_PLAY_ID) return;
  await saveEvent({ ...ev, status: "trash" });
}

export async function restoreEvent(ev: EventRecord): Promise<void> {
  await saveEvent({ ...ev, status: "draft" });
}

/** Xoá hẳn (chỉ dùng cho sự kiện đã ở thùng rác) */
export async function purgeEvent(ev: EventRecord): Promise<void> {
  if (ev.id === FREE_PLAY_ID || ev.status !== "trash") return;
  await del(STORES.events, ev.id);
}

export function getActiveId(): string {
  try {
    return localStorage.getItem(ACTIVE_KEY) || FREE_PLAY_ID;
  } catch {
    return FREE_PLAY_ID;
  }
}

export function setActiveId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* bỏ qua */
  }
}

/** Giao diện đang dùng cho game. Lỗi bộ nhớ → giao diện mặc định (game vẫn chơi được). */
export async function loadActiveEvent(): Promise<EventRecord> {
  try {
    return (await getEvent(getActiveId())) ?? freePlay();
  } catch {
    return freePlay();
  }
}
