import { STORES, getAll, put, StorageError } from "../theme/db";

/**
 * SAO LƯU / KHÔI PHỤC (Phần 55.7) — hệ điều hành hoặc trình duyệt vẫn có thể xoá dữ liệu website,
 * nên người tổ chức cần một file sao lưu cầm tay được.
 * Gồm: hồ sơ sự kiện (giao diện, thể lệ, combo, danh hiệu), ảnh (logo, nền, nhân vật), lịch sử / kết quả,
 * và cài đặt trong localStorage của game. Ảnh được nhúng dạng base64 nên file tự đủ, mở offline được.
 */

export const BACKUP_FORMAT = "punchcalm-backup";
export const BACKUP_VERSION = 1;

interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  app: string;
  events: unknown[];
  plays: unknown[];
  assets: (Record<string, unknown> & { blob: string })[];
  /** Phần 56: thư viện nhân vật của máy (nhân vật của từng sự kiện đã nằm trong hồ sơ sự kiện) */
  characters?: unknown[];
  /** bản 0.6: thử thách (nháp/hiện hành) + các phiên bản đã xuất bản */
  challenges?: unknown[];
  challengeVersions?: unknown[];
  local: Record<string, string>;
}

async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

function dataUrlToBlob(u: string): Blob {
  const m = /^data:([^;,]+);base64,(.*)$/.exec(u);
  if (!m) throw new Error("ảnh hỏng");
  const bin = atob(m[2]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1] });
}

export async function createBackup(appVersion: string): Promise<Blob> {
  const [events, plays, assets, characters, challenges, challengeVersions] = await Promise.all([
    getAll<unknown>(STORES.events),
    getAll<unknown>(STORES.plays),
    getAll<Record<string, unknown> & { blob: Blob }>(STORES.assets),
    getAll<unknown>(STORES.characters).catch(() => []),
    getAll<unknown>(STORES.challenges).catch(() => []),
    getAll<unknown>(STORES.challengeVersions).catch(() => []),
  ]);
  const local: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("punchcalm")) local[k] = localStorage.getItem(k) ?? "";
    }
  } catch {
    /* localStorage bị chặn — vẫn sao lưu phần còn lại */
  }
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    app: appVersion,
    events,
    plays,
    assets: await Promise.all(assets.map(async (a) => ({ ...a, blob: await blobToDataUrl(a.blob) }))),
    characters,
    challenges,
    challengeVersions,
    local,
  };
  return new Blob([JSON.stringify(file)], { type: "application/json" });
}

export function downloadBlob(b: Blob, name: string): void {
  const url = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export interface RestoreReport {
  characters: number;
  events: number;
  plays: number;
  assets: number;
  skippedPlays: number;
}

/**
 * Khôi phục: GỘP vào dữ liệu đang có. Sự kiện và ảnh cùng mã được ghi đè bằng bản sao lưu
 * (ảnh có mã theo nội dung nên giống hệt); kết quả lượt chơi đã có thì KHÔNG ghi đè (giữ nguyên lịch sử).
 */
export async function restoreBackup(file: Blob): Promise<RestoreReport> {
  let data: BackupFile;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new StorageError("File không phải bản sao lưu Punch Calm.");
  }
  if (data?.format !== BACKUP_FORMAT || typeof data.version !== "number") throw new StorageError("File không phải bản sao lưu Punch Calm.");
  if (data.version > BACKUP_VERSION) throw new StorageError("Bản sao lưu từ phiên bản mới hơn — hãy cập nhật game trước.");
  const rep: RestoreReport = { characters: 0, events: 0, plays: 0, assets: 0, skippedPlays: 0 };
  for (const a of data.assets ?? []) {
    if (typeof a?.id !== "string" || typeof a.blob !== "string") continue;
    await put(STORES.assets, { ...a, blob: dataUrlToBlob(a.blob) });
    rep.assets++;
  }
  for (const c of data.characters ?? []) {
    if (!c || typeof (c as { id?: unknown }).id !== "string") continue;
    await put(STORES.characters, c);
    rep.characters++;
  }
  for (const c of data.challenges ?? []) if (c && typeof (c as { id?: unknown }).id === "string") await put(STORES.challenges, c);
  // phiên bản đã xuất bản: không ghi đè bản đang có (bất biến)
  const haveV = new Set((await getAll<{ key: string }>(STORES.challengeVersions).catch(() => [])).map((v) => v.key));
  for (const v of data.challengeVersions ?? []) {
    const k = (v as { key?: unknown })?.key;
    if (typeof k === "string" && !haveV.has(k)) await put(STORES.challengeVersions, v);
  }
  for (const e of data.events ?? []) {
    if (!e || typeof (e as { id?: unknown }).id !== "string") continue;
    await put(STORES.events, e);
    rep.events++;
  }
  const existing = new Set((await getAll<{ id: string }>(STORES.plays)).map((p) => p.id));
  for (const p of data.plays ?? []) {
    const id = (p as { id?: unknown })?.id;
    if (typeof id !== "string") continue;
    if (existing.has(id)) {
      rep.skippedPlays++;
      continue;
    }
    await put(STORES.plays, p);
    rep.plays++;
  }
  try {
    for (const [k, v] of Object.entries(data.local ?? {})) if (k.startsWith("punchcalm") && typeof v === "string") localStorage.setItem(k, v);
  } catch {
    /* bỏ qua */
  }
  return rep;
}
