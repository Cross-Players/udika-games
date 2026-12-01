import { STORES, del, get, getAll, put, StorageError } from "../theme/db";
import { isBuiltin, normalizeCharacter, type CharacterDef } from "./character";
import { ALL_BUILTINS } from "./builtins";

/**
 * THƯ VIỆN NHÂN VẬT (Phần 56.4) — kho dùng chung trên máy này, không giới hạn 5 nhân vật.
 * Sự kiện KHÔNG trỏ thẳng vào thư viện: khi gán, nhân vật được SAO CHÉP vào giao diện của sự kiện
 * (theme.characters). Vì thế sửa / xoá trong thư viện không làm đổi hay mất nhân vật của sự kiện cũ
 * (CHARACTER-16, 17). Ảnh có mã theo nội dung và không bao giờ bị xoá khi còn sự kiện dùng.
 */

export function newCharacterId(): string {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return `ch-${Date.now().toString(36)}-${r[0].toString(36)}${r[1].toString(36)}`.slice(0, 40);
}

export async function listLibrary(): Promise<CharacterDef[]> {
  const raw = await getAll<unknown>(STORES.characters).catch(() => []);
  const custom = raw.map(normalizeCharacter).filter((c): c is CharacterDef => !!c && !isBuiltin(c.id));
  custom.sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt);
  // nhân vật tự tạo lên đầu (mới nhất trước), nhân vật có sẵn ở sau
  return [...custom, ...ALL_BUILTINS];
}

/** Lưu vào thư viện — ghi xong đọc lại kiểm tra */
export async function saveToLibrary(c: CharacterDef): Promise<CharacterDef> {
  if (isBuiltin(c.id)) throw new StorageError("Nhân vật có sẵn không sửa được — hãy Nhân bản rồi sửa bản sao.");
  const rec = { ...c, updatedAt: Date.now(), createdAt: c.createdAt || Date.now() };
  await put(STORES.characters, rec);
  const back = await get<CharacterDef>(STORES.characters, rec.id);
  if (!back || back.version !== rec.version) throw new StorageError("Lưu nhân vật thất bại (đọc lại không khớp).");
  return rec;
}

/** Xoá khỏi THƯ VIỆN. Sự kiện đang dùng nhân vật này vẫn giữ bản sao + ảnh của nó. */
export async function deleteFromLibrary(id: string): Promise<void> {
  if (isBuiltin(id)) throw new StorageError("Không xoá được nhân vật có sẵn.");
  await del(STORES.characters, id);
}

/** Nhân bản: id mới, phiên bản 1, dùng lại ảnh (ảnh bất biến nên an toàn) */
export function duplicateCharacter(c: CharacterDef, name?: string): CharacterDef {
  const now = Date.now();
  return { ...structuredClone(c), id: newCharacterId(), name: name ?? `${c.name} (bản sao)`.slice(0, 40), favorite: false, version: 1, createdAt: now, updatedAt: now };
}

// ---------------------------------------------------------------- xuất / nhập bộ nhân vật

export const PACK_FORMAT = "punchcalm-characters";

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

/** Bộ nhân vật tự đủ: định nghĩa + vùng tính điểm + mọi ảnh (đã xử lý, gốc, ảnh nhỏ) nhúng base64 */
export async function exportPack(chars: CharacterDef[], name: string): Promise<Blob> {
  const custom = chars.filter((c) => !isBuiltin(c.id));
  const ids = [...new Set(custom.flatMap((c) => [c.sprite, c.original, c.thumb]).filter((x): x is string => !!x && !isBuiltin(x)))];
  const assets = [];
  for (const id of ids) {
    const a = await get<Record<string, unknown> & { blob: Blob }>(STORES.assets, id);
    if (!a) throw new StorageError(`Thiếu ảnh ${id} trong máy — không xuất được bộ nhân vật đầy đủ.`);
    assets.push({ ...a, blob: await blobToDataUrl(a.blob) });
  }
  return new Blob([JSON.stringify({ format: PACK_FORMAT, version: 1, name, createdAt: new Date().toISOString(), characters: custom, assets })], { type: "application/json" });
}

/**
 * Nhập bộ nhân vật vào thư viện. Kiểm tra ĐỦ ẢNH trước khi ghi bất cứ thứ gì (CHARACTER-18): thiếu ảnh nào là
 * từ chối cả bộ, không nhập nửa vời. Nhân vật trùng id được nhập thành bản mới (không ghi đè nhân vật đang có).
 */
export async function importPack(file: Blob): Promise<CharacterDef[]> {
  let data: { format?: string; characters?: unknown[]; assets?: (Record<string, unknown> & { blob: string })[] };
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new StorageError("File không phải bộ nhân vật Punch Calm.");
  }
  if (data.format !== PACK_FORMAT) throw new StorageError("File không phải bộ nhân vật Punch Calm.");
  const chars = (data.characters ?? []).map(normalizeCharacter).filter((c): c is CharacterDef => !!c && !isBuiltin(c.id));
  const assets = new Map((data.assets ?? []).filter((a) => typeof a?.id === "string" && typeof a.blob === "string").map((a) => [a.id as string, a]));
  for (const c of chars) {
    for (const id of [c.sprite, c.original, c.thumb]) {
      if (id && !assets.has(id) && !(await get(STORES.assets, id))) throw new StorageError(`Bộ nhân vật thiếu ảnh của “${c.name}” — không nhập.`);
    }
  }
  for (const a of assets.values()) await put(STORES.assets, { ...a, blob: dataUrlToBlob(a.blob) });
  const existing = new Set((await getAll<{ id: string }>(STORES.characters)).map((x) => x.id));
  const out: CharacterDef[] = [];
  for (const c of chars) {
    const rec = existing.has(c.id) ? duplicateCharacter(c, c.name) : { ...c, updatedAt: Date.now() };
    await put(STORES.characters, rec);
    out.push(rec);
  }
  return out;
}
