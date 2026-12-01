/**
 * PHẦN 56 — CHARACTER STUDIO: mô hình nhân vật, vùng tính điểm, gán nhân vật vào hộp.
 * Logic thuần (không DOM) → kiểm thử tự động được.
 *
 * HỆ TOẠ ĐỘ ẢNH ("u"): x, y tính theo BỀ RỘNG ảnh (x ∈ 0..1, y ∈ 0..H/W). Cùng một đơn vị cho hai trục
 * nên hình tròn vẫn tròn, xoay không méo.
 *
 * QUY TẮC CHUẨN HOÁ: vùng tính điểm của MỌI nhân vật được quy về cùng một "bán kính tương đương"
 * (đường tròn cùng diện tích) như mặt chú hề mặc định. Nhờ vậy nhân vật mới không dễ hơn / khó hơn
 * chú hề, dù ảnh to nhỏ hay vùng mặt chiếm bao nhiêu phần ảnh. Muốn khác thì chỉnh `size` của nhân vật.
 */

export type CharMode = "face" | "head" | "full";
export type HitKind = "circle" | "ellipse" | "polygon";

export interface CharHit {
  kind: HitKind;
  /** tâm + bán kính (u). circle dùng rx. */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** góc xoay ellipse (radian) */
  rot: number;
  /** đa giác (u), ≥ 3 điểm khi kind = polygon */
  points: [number, number][];
  /** vùng PERFECT HIT: tâm + bán kính (u); pr = 0 là tắt */
  px: number;
  py: number;
  pr: number;
  /** chỉ tính điểm trên phần ảnh không trong suốt (chạm nền trong suốt = trượt) */
  opaqueOnly: boolean;
}

/** Thông số ghép mặt (chế độ face): đặt ảnh mặt lên mặt chú hề gốc */
export interface FaceFit {
  /** chú hề gốc 0..4 (giữ mũ, tóc, cổ áo, lò xo) */
  base: number;
  /** dời tâm ảnh mặt, theo bán kính mặt chú hề */
  dx: number;
  dy: number;
  /** 1 = ảnh mặt vừa khít đường tròn mặt */
  scale: number;
  rot: number;
  /** làm mềm viền 0..0.5 (tỉ lệ bán kính) */
  feather: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  category: string;
  favorite: boolean;
  mode: CharMode;
  /** ảnh dùng trong game (đã xử lý, WebP/PNG nền trong suốt, ≤ 768 px) — asset id */
  sprite: string;
  /** ảnh gốc để chỉnh lại sau — asset id */
  original: string | null;
  /** ảnh nhỏ cho thư viện — asset id */
  thumb: string | null;
  /** tỉ lệ cao/rộng của sprite */
  aspect: number;
  face: FaceFit | null;
  hit: CharHit;
  /** điểm nối lò xo (u, toạ độ y trong ảnh) */
  anchorY: number;
  spring: boolean;
  /** nhân thêm vào kích thước (sau chuẩn hoá). 1 = cỡ chú hề mặc định */
  size: number;
  /** tăng mỗi lần sửa — biết ván nào dùng bản nào */
  version: number;
  createdAt: number;
  updatedAt: number;
}

/** Nhân vật có sẵn: 5 chú hề + 3 mẫu vẽ sẵn. id dạng "builtin:..." — không xoá được, không cần IndexedDB. */
export const BUILTIN_PREFIX = "builtin:";
export const isBuiltin = (id: string) => id.startsWith(BUILTIN_PREFIX);

/** Cách chọn nhân vật khi một hộp có nhiều nhân vật */
export type CastOrder = "random" | "sequence" | "level";

export interface BoxCast {
  /** id nhân vật; rỗng = chú hề mặc định của hộp */
  ids: string[];
  order: CastOrder;
}

// ---------------------------------------------------------------- hình học vùng tính điểm

/** Diện tích vùng tính điểm (u²) */
export function hitArea(h: CharHit): number {
  if (h.kind === "polygon" && h.points.length >= 3) {
    let a = 0;
    for (let i = 0, j = h.points.length - 1; i < h.points.length; j = i++) {
      a += (h.points[j][0] + h.points[i][0]) * (h.points[j][1] - h.points[i][1]);
    }
    return Math.abs(a / 2);
  }
  if (h.kind === "circle") return Math.PI * h.rx * h.rx;
  return Math.PI * h.rx * h.ry;
}

/** Tâm vùng tính điểm (u): trọng tâm đa giác hoặc tâm hình */
export function hitCenter(h: CharHit): { x: number; y: number } {
  if (h.kind === "polygon" && h.points.length >= 3) {
    let a = 0;
    let x = 0;
    let y = 0;
    for (let i = 0, j = h.points.length - 1; i < h.points.length; j = i++) {
      const [x0, y0] = h.points[j];
      const [x1, y1] = h.points[i];
      const f = x0 * y1 - x1 * y0;
      a += f;
      x += (x0 + x1) * f;
      y += (y0 + y1) * f;
    }
    if (Math.abs(a) > 1e-9) return { x: x / (3 * a), y: y / (3 * a) };
    const n = h.points.length;
    return { x: h.points.reduce((s, p) => s + p[0], 0) / n, y: h.points.reduce((s, p) => s + p[1], 0) / n };
  }
  return { x: h.cx, y: h.cy };
}

export function pointInPolygon(x: number, y: number, pts: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------- quy đổi sang hệ toạ độ của game

/**
 * Bán kính tương đương của mặt chú hề mặc định trong vùng trúng đòn, theo đơn vị "r" của game
 * (DEFAULT_HIT rx .7 × ry .76 → √(.532) ≈ .729). Mọi nhân vật được chuẩn hoá về con số này.
 */
export const REF_HIT_R = Math.sqrt(0.7 * 0.76);
/** Mặt chú hề vẽ ra bằng 0,75 r (FACE_IN_HEAD) */
export const FACE_IN_HEAD = 0.75;

/** Hình vùng trúng đòn theo đơn vị r của game, gốc toạ độ = tâm đầu (đã bỏ góc nghiêng) */
export interface GameHit {
  kind: HitKind;
  ox: number;
  oy: number;
  rx: number;
  ry: number;
  rot: number;
  poly: [number, number][];
  px: number;
  py: number;
  pr: number;
  opaqueOnly: boolean;
}

export interface Placement {
  /** "mặt" theo kiểu CLOWN_SPRITES: x, y tỉ lệ theo rộng / cao ảnh, r tỉ lệ theo rộng — để Renderer đặt ảnh */
  face: { x: number; y: number; r: number };
  /** số đơn vị r của game ứng với 1 đơn vị u */
  k: number;
  hit: GameHit;
  /** điểm nối lò xo, đơn vị r, tính từ tâm đầu xuống */
  neck: number;
}

/**
 * Đặt nhân vật vào game: tâm vùng tính điểm trùng tâm đầu, bán kính tương đương = REF_HIT_R.
 * Ảnh, vùng tính điểm, điểm nối lò xo cùng dùng một phép biến đổi → luôn khớp nhau khi phóng to / thu nhỏ /
 * xoay / nghiêng (CHARACTER-09, 12, 13).
 */
export function placeCharacter(c: Pick<CharacterDef, "hit" | "aspect" | "anchorY">): Placement {
  const h = c.hit;
  const ctr = hitCenter(h);
  const req = Math.max(1e-4, Math.sqrt(hitArea(h) / Math.PI));
  const k = REF_HIT_R / req; // r trên mỗi u
  // Renderer vẽ ảnh sao cho face.r × rộng ảnh = FACE_IN_HEAD × r → face.r (u) = FACE_IN_HEAD / k
  const face = { x: ctr.x, y: ctr.y / Math.max(1e-4, c.aspect), r: FACE_IN_HEAD / k };
  const hit: GameHit = {
    kind: h.kind,
    ox: (h.cx - ctr.x) * k,
    oy: (h.cy - ctr.y) * k,
    rx: h.rx * k,
    ry: (h.kind === "circle" ? h.rx : h.ry) * k,
    rot: h.kind === "ellipse" ? h.rot : 0,
    poly: h.kind === "polygon" ? h.points.map(([x, y]) => [(x - ctr.x) * k, (y - ctr.y) * k]) : [],
    px: (h.px - ctr.x) * k,
    py: (h.py - ctr.y) * k,
    pr: h.pr * k,
    opaqueOnly: h.opaqueOnly,
  };
  return { face, k, hit, neck: (c.anchorY - ctr.y) * k };
}

/**
 * Kiểm tra một điểm (đơn vị r, toạ độ của đầu) có nằm trong vùng tính điểm không.
 * Trả về khoảng cách chuẩn hoá (≤ 1 là trúng; đa giác: theo bán kính tương đương) hoặc null.
 */
export function insideGameHit(g: GameHit, x: number, y: number): number | null {
  if (g.kind === "polygon") {
    if (g.poly.length < 3 || !pointInPolygon(x, y, g.poly)) return null;
    return Math.min(1, Math.hypot(x, y) / REF_HIT_R);
  }
  let dx = x - g.ox;
  let dy = y - g.oy;
  if (g.rot) {
    const c = Math.cos(-g.rot);
    const s = Math.sin(-g.rot);
    [dx, dy] = [dx * c - dy * s, dx * s + dy * c];
  }
  const d = Math.hypot(dx / g.rx, dy / g.ry);
  return d <= 1 ? d : null;
}

// ---------------------------------------------------------------- mặc định + làm sạch dữ liệu

/** Vùng tính điểm mặc định cho ảnh mới: ellipse ở phần trên-giữa của phần ảnh có hình (thường là mặt) */
export function defaultHitFor(bbox: { x: number; y: number; w: number; h: number }, mode: CharMode): CharHit {
  const cx = bbox.x + bbox.w / 2;
  const cy = mode === "full" ? bbox.y + bbox.h * 0.3 : bbox.y + bbox.h * 0.5;
  const rx = bbox.w * (mode === "full" ? 0.28 : 0.36);
  const ry = Math.min(bbox.h * (mode === "full" ? 0.22 : 0.4), rx * 1.25);
  return { kind: "ellipse", cx, cy, rx, ry, rot: 0, points: [], px: cx, py: cy + ry * 0.1, pr: rx * 0.3, opaqueOnly: true };
}

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const str = (v: unknown, d: string, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : d);
const assetId = (v: unknown) => (typeof v === "string" && /^[a-z0-9:_-]{3,80}$/i.test(v) ? v : null);

export function normalizeHit(raw: unknown, aspect: number): CharHit {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const maxY = Math.max(0.05, aspect);
  const kind: HitKind = ["circle", "ellipse", "polygon"].includes(r.kind) ? r.kind : "ellipse";
  const points: [number, number][] = Array.isArray(r.points)
    ? r.points
        .slice(0, 64)
        .filter((p: unknown) => Array.isArray(p) && p.length === 2)
        .map((p: unknown[]) => [num(p[0], 0, 1, 0.5), num(p[1], 0, maxY, maxY / 2)] as [number, number])
    : [];
  const h: CharHit = {
    kind: kind === "polygon" && points.length < 3 ? "ellipse" : kind,
    cx: num(r.cx, 0, 1, 0.5),
    cy: num(r.cy, 0, maxY, maxY / 2),
    rx: num(r.rx, 0.02, 0.8, 0.25),
    ry: num(r.ry, 0.02, 0.8, 0.3),
    rot: num(r.rot, -Math.PI, Math.PI, 0),
    points,
    px: num(r.px, 0, 1, 0.5),
    py: num(r.py, 0, maxY, maxY / 2),
    pr: num(r.pr, 0, 0.4, 0.06),
    opaqueOnly: r.opaqueOnly !== false,
  };
  return h;
}

export function normalizeCharacter(raw: unknown): CharacterDef | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, any>;
  const id = typeof r.id === "string" && /^[a-z0-9:_-]{3,60}$/i.test(r.id) ? r.id : null;
  const sprite = assetId(r.sprite);
  if (!id || !sprite) return null;
  const aspect = num(r.aspect, 0.2, 5, 1);
  const mode: CharMode = ["face", "head", "full"].includes(r.mode) ? r.mode : "head";
  const f = r.face && typeof r.face === "object" ? r.face : null;
  return {
    id,
    name: str(r.name, "", 40) || "Nhân vật",
    category: str(r.category, "", 30),
    favorite: r.favorite === true,
    mode,
    sprite,
    original: assetId(r.original),
    thumb: assetId(r.thumb),
    aspect,
    face:
      mode === "face" && f
        ? {
            base: Math.round(num(f.base, 0, 4, 0)),
            dx: num(f.dx, -1, 1, 0),
            dy: num(f.dy, -1, 1, 0),
            scale: num(f.scale, 0.3, 3, 1),
            rot: num(f.rot, -Math.PI, Math.PI, 0),
            feather: num(f.feather, 0, 0.5, 0.12),
          }
        : null,
    hit: normalizeHit(r.hit, aspect),
    anchorY: num(r.anchorY, 0, aspect, aspect * 0.92),
    spring: r.spring !== false,
    size: num(r.size, 0.5, 1.6, 1),
    version: Math.max(1, Math.round(num(r.version, 1, 1e6, 1))),
    createdAt: num(r.createdAt, 0, 9e15, 0),
    updatedAt: num(r.updatedAt, 0, 9e15, 0),
  };
}

export function normalizeCast(raw: unknown, known: (id: string) => boolean): BoxCast {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const ids = Array.isArray(r.ids) ? [...new Set(r.ids.filter((x: unknown): x is string => typeof x === "string" && known(x)))].slice(0, 12) : [];
  return { ids, order: (["random", "sequence", "level"] as const).includes(r.order) ? r.order : "random" };
}

// ---------------------------------------------------------------- chọn nhân vật khi bật lên

/**
 * Chọn nhân vật cho một lần bật của hộp. Tách hàm thuần để kiểm thử:
 * - random: ngẫu nhiên, tránh lặp lại nhân vật vừa ra nếu hộp có ≥ 2 nhân vật
 * - sequence: lần lượt
 * - level: cấp 1 → nhân vật 1, cấp 2 → nhân vật 2 ... (vòng lại nếu ít nhân vật hơn số cấp)
 */
export class CastPicker {
  private seq = new Map<number, number>();
  private last = new Map<number, string>();
  constructor(private rand: () => number = Math.random) {}

  reset(): void {
    this.seq.clear();
    this.last.clear();
  }

  pick(box: number, cast: BoxCast | undefined, level: number): string | null {
    const ids = cast?.ids ?? [];
    if (!ids.length) return null;
    let id: string;
    if (ids.length === 1) id = ids[0];
    else if (cast!.order === "sequence") {
      const n = this.seq.get(box) ?? 0;
      id = ids[n % ids.length];
      this.seq.set(box, n + 1);
    } else if (cast!.order === "level") id = ids[Math.max(0, level) % ids.length];
    else {
      const prev = this.last.get(box);
      const pool = ids.filter((x) => x !== prev);
      id = pool[Math.floor(this.rand() * pool.length) % pool.length];
    }
    this.last.set(box, id);
    return id;
  }
}

/** Chữ ký nhân vật + vùng tính điểm (khoá khi thi đấu: CHARACTER-25) */
export function castSignature(chars: CharacterDef[], casts: BoxCast[]): string {
  const used = new Set(casts.flatMap((c) => c.ids));
  const s = JSON.stringify([
    casts.map((c) => [c.ids, c.order]),
    chars.filter((c) => used.has(c.id)).map((c) => [c.id, c.version, c.size, c.hit]),
  ]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
