import { STORES, get, getAll, put, StorageError } from "./db";

/**
 * Ảnh tải lên (backdrop, logo, nhân vật) được thu nhỏ, đổi sang WebP và lưu trong IndexedDB để chơi offline.
 * Mã ảnh = mã băm nội dung → cùng một ảnh dùng cho nhiều sự kiện chỉ lưu một lần, và ảnh đã lưu KHÔNG bao giờ
 * bị sửa (sự kiện cũ luôn giữ đúng hình của nó). Ảnh chỉ được xoá khi không còn sự kiện nào tham chiếu.
 */

export type AssetKind = "background" | "logo" | "character" | "original" | "thumb";

/** Cạnh dài tối đa sau khi thu nhỏ — đủ nét cho TV 4K/LED nhưng không làm nặng máy */
const MAX_EDGE: Record<AssetKind, number> = { background: 3840, logo: 1024, character: 1024, original: 2048, thumb: 256 };
const MAX_UPLOAD_MB = 30;
const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

interface StoredAsset {
  id: string;
  kind: AssetKind;
  type: string;
  width: number;
  height: number;
  blob: Blob;
  createdAt: number;
}

export class AssetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssetError";
  }
}

async function hashBlob(b: Blob): Promise<string> {
  const buf = await b.arrayBuffer();
  if (crypto?.subtle) {
    const h = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(h).slice(0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
  }
  // dự phòng (trang không chạy HTTPS): FNV-1a 2 lượt
  const u = new Uint8Array(buf);
  let a = 0x811c9dc5;
  let c = 0x01000193;
  for (let i = 0; i < u.length; i++) {
    a = Math.imul(a ^ u[i], 0x01000193) >>> 0;
    c = Math.imul(c ^ u[u.length - 1 - i], 0x811c9dc5) >>> 0;
  }
  return `${a.toString(16)}${c.toString(16)}${u.length.toString(16)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new AssetError("Không đọc được ảnh — file hỏng hoặc không phải ảnh."));
    img.src = src;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, q: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, q));
}

/** Kiểm tra, thu nhỏ, nén và lưu ảnh. Trả về mã ảnh. */
export async function importImage(file: File, kind: AssetKind): Promise<string> {
  if (!ACCEPT.includes(file.type)) throw new AssetError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
  if (file.size > MAX_UPLOAD_MB * 1048576) throw new AssetError(`Ảnh lớn hơn ${MAX_UPLOAD_MB} MB — hãy xuất ảnh nhỏ hơn.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const max = MAX_EDGE[kind];
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new AssetError("Thiết bị không xử lý được ảnh.");
    ctx.drawImage(img, 0, 0, w, h);
    // logo / nhân vật cần nền trong suốt → WebP (có alpha); nền → WebP chất lượng cao hơn một chút
    let blob = await toBlob(canvas, "image/webp", kind === "background" ? 0.86 : 0.92);
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, kind === "background" ? "image/jpeg" : "image/png", 0.88);
    if (!blob) throw new AssetError("Không nén được ảnh.");
    const id = `a-${await hashBlob(blob)}`;
    const existing = await get<StoredAsset>(STORES.assets, id).catch(() => undefined);
    if (!existing) {
      await put<StoredAsset>(STORES.assets, { id, kind, type: blob.type, width: w, height: h, blob, createdAt: Date.now() });
      // đọc lại để chắc chắn đã ghi (không báo thành công khi ghi hỏng)
      const check = await get<StoredAsset>(STORES.assets, id);
      if (!check || check.blob.size !== blob.size) throw new StorageError("Ảnh chưa được lưu đúng — hãy thử lại.");
    }
    cache.delete(id);
    return id;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Phần 56: lưu một canvas đã xử lý (sprite nhân vật, ảnh gốc, ảnh nhỏ). Nền trong suốt → WebP có alpha
 * (Safari không mã hoá được WebP → PNG). Ghi xong đọc lại kiểm tra; báo lỗi rõ khi bộ nhớ đầy.
 */
export async function saveCanvasAsset(canvas: HTMLCanvasElement, kind: AssetKind, quality = 0.86): Promise<{ id: string; bytes: number }> {
  let blob = await toBlob(canvas, "image/webp", quality);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, kind === "original" ? "image/jpeg" : "image/png", 0.9);
  if (!blob) throw new AssetError("Không nén được ảnh.");
  const id = `a-${await hashBlob(blob)}`;
  const existing = await get<StoredAsset>(STORES.assets, id).catch(() => undefined);
  if (!existing) {
    await put<StoredAsset>(STORES.assets, { id, kind, type: blob.type, width: canvas.width, height: canvas.height, blob, createdAt: Date.now() });
    const check = await get<StoredAsset>(STORES.assets, id);
    if (!check || check.blob.size !== blob.size) throw new StorageError("Ảnh chưa được lưu đúng — hãy thử lại.");
  }
  cache.delete(id);
  return { id, bytes: blob.size };
}

/** Đọc + kiểm tra file ảnh người dùng chọn (định dạng, dung lượng), giải mã một lần */
export async function readImageFile(file: File): Promise<HTMLImageElement> {
  if (!ACCEPT.includes(file.type)) throw new AssetError("Chỉ nhận ảnh JPG, JPEG, PNG hoặc WebP.");
  if (file.size > MAX_UPLOAD_MB * 1048576) throw new AssetError(`Ảnh lớn hơn ${MAX_UPLOAD_MB} MB — hãy chọn ảnh nhỏ hơn.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    await img.decode?.().catch(() => {});
    if (img.naturalWidth * img.naturalHeight > 60e6) throw new AssetError("Ảnh quá lớn (trên 60 triệu điểm ảnh).");
    return img;
  } finally {
    // giữ URL tới khi ảnh đã giải mã xong, rồi giải phóng
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

const cache = new Map<string, Promise<HTMLImageElement | null>>();

/** Ảnh đã giải mã sẵn (decode) để vẽ — mỗi ảnh chỉ tải và giải mã một lần, không tải lại mỗi khung hình */
export function loadAsset(id: string | null): Promise<HTMLImageElement | null> {
  if (!id) return Promise.resolve(null);
  let p = cache.get(id);
  if (!p) {
    p = (async () => {
      try {
        const a = await get<StoredAsset>(STORES.assets, id);
        if (!a) return null;
        const img = await loadImage(URL.createObjectURL(a.blob));
        await img.decode?.().catch(() => {});
        return img;
      } catch {
        return null;
      }
    })();
    cache.set(id, p);
  }
  return p;
}

/** Tải sẵn nhiều ảnh, trả về bảng mã → ảnh (ảnh thiếu sẽ không có trong bảng) */
export async function preload(ids: string[]): Promise<Map<string, HTMLImageElement>> {
  const out = new Map<string, HTMLImageElement>();
  await Promise.all(
    ids.map(async (id) => {
      const img = await loadAsset(id);
      if (img) out.set(id, img);
    }),
  );
  return out;
}

/** Danh sách mã ảnh đang có trong bộ nhớ (để kiểm tra ảnh bị thiếu khi mở sự kiện / chuẩn bị offline) */
export async function listAssetIds(): Promise<string[]> {
  return (await getAll<StoredAsset>(STORES.assets)).map((a) => a.id);
}
