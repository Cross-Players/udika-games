import { placeCharacter, type CharacterDef, type Placement } from "./character";
import { ALL_BUILTINS, builtinSrc } from "./builtins";
import { buildMask, type AlphaMask } from "./imageOps";

/**
 * NHÂN VẬT ĐÃ CHUẨN BỊ để chơi (Phần 56.10 — Camera First):
 * - ảnh đã tải + giải mã TRƯỚC khi bắt đầu (không tải khi nhân vật bật lên);
 * - vị trí / vùng tính điểm / điểm nối lò xo tính sẵn một lần;
 * - mặt nạ độ trong suốt 48 px tính một lần cho mỗi ảnh (tra cứu O(1) mỗi cú đấm).
 * Không tạo canvas mới trong lúc chơi, không xử lý ảnh trong vòng lặp game.
 */
export interface PreparedChar {
  id: string;
  def: CharacterDef;
  img: HTMLImageElement;
  place: Placement;
  mask: AlphaMask | null;
}

const maskCache = new Map<string, AlphaMask | null>();
const builtinImgs = new Map<string, Promise<HTMLImageElement>>();

function loadUrl(src: string): Promise<HTMLImageElement> {
  let p = builtinImgs.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => img.decode().then(() => resolve(img), () => resolve(img));
      img.onerror = () => reject(new Error(`Không tải được ${src}`));
      img.src = src;
    });
    builtinImgs.set(src, p);
    p.catch(() => builtinImgs.delete(src));
  }
  return p;
}

/** Mặt nạ alpha từ ảnh — dùng MỘT canvas nhỏ tạm thời, chỉ lúc chuẩn bị */
export function maskOf(key: string, img: HTMLImageElement): AlphaMask | null {
  if (maskCache.has(key)) return maskCache.get(key)!;
  let m: AlphaMask | null = null;
  try {
    const w = 96;
    const h = Math.max(4, Math.round((w * img.naturalHeight) / Math.max(1, img.naturalWidth)));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const a = new Uint8Array(w * h);
      for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
      m = buildMask(a, w, h, 48);
    }
  } catch {
    m = null; // ảnh khác nguồn / canvas bị chặn → không dùng mặt nạ, chỉ dùng hình vùng tính điểm
  }
  maskCache.set(key, m);
  return m;
}

export class CharacterSet {
  private map = new Map<string, PreparedChar>();

  get(id: string | null | undefined): PreparedChar | null {
    return id ? (this.map.get(id) ?? null) : null;
  }

  /** Nhận kết quả chuẩn bị của một bộ khác (đổi một lần, không có lúc nửa cũ nửa mới) */
  adopt(other: CharacterSet): void {
    this.map = other.map;
  }

  get size(): number {
    return this.map.size;
  }

  /**
   * Chuẩn bị mọi nhân vật mà giao diện dùng (cả nhân vật mẫu). images: ảnh sự kiện đã giải mã (theme/assets.preload).
   * Trả về id các nhân vật THIẾU ảnh (để báo, không im lặng chơi với ô trống).
   */
  async prepare(chars: CharacterDef[], images: Map<string, HTMLImageElement>, used: Set<string>): Promise<string[]> {
    const next = new Map<string, PreparedChar>();
    const missing: string[] = [];
    const all = [...ALL_BUILTINS, ...chars];
    await Promise.all(
      all.map(async (def) => {
        if (!used.has(def.id) && def.id.startsWith("builtin:")) return; // mẫu chưa dùng: khỏi tải
        let img: HTMLImageElement | null = null;
        const src = builtinSrc(def.sprite);
        if (src) img = await loadUrl(src).catch(() => null);
        else img = images.get(def.sprite) ?? null;
        if (!img) {
          if (used.has(def.id)) missing.push(def.id);
          return;
        }
        next.set(def.id, { id: def.id, def, img, place: placeCharacter(def), mask: def.hit.opaqueOnly ? maskOf(def.sprite, img) : null });
      }),
    );
    this.map = next;
    return missing;
  }
}
