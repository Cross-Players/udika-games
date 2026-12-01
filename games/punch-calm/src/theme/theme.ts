import { normalizeCast, normalizeCharacter, type BoxCast, type CharacterDef } from "../character/character";
import { ALL_BUILTIN_IDS } from "../character/builtins";

/**
 * Giao diện theo từng sự kiện (White Label). Mọi thứ nhận diện thương hiệu nằm ở đây — không cố định trong mã vẽ.
 * Ảnh (backdrop, logo, nhân vật) chỉ lưu MÃ tài nguyên (assetId); bản thân ảnh nằm trong IndexedDB (theme/assets.ts).
 * File này là logic thuần (không DOM) để kiểm thử tự động.
 */

export const BOX_COUNT = 5;

/** Mặt hộp khi chú hề CHƯA xuất hiện */
export type IdleMode = "question" | "logo" | "image" | "text" | "blank";
export const IDLE_LABELS: Record<IdleMode, string> = {
  question: "Dấu hỏi",
  logo: "Logo công ty (dùng chung)",
  image: "Ảnh riêng của hộp (nhà tài trợ, biểu tượng...)",
  text: "Chữ tuỳ chỉnh",
  blank: "Để trống",
};

export type BgMode = "default" | "color" | "gradient" | "image";

export interface BoxSlot {
  /** null = theo cài đặt chung (theme.idle.mode) */
  idle: IdleMode | null;
  /** Ảnh riêng của hộp (chế độ "image") */
  asset: string | null;
  /** Chữ riêng khi trống (chế độ "text"); trống thì dùng theme.idle.text */
  idleText: string;
  /** Các nội dung hiện khi chú hề bật lên. Rỗng → dùng tên đối thủ trong cài đặt. */
  contents: string[];
  /** Màu viền / vành hộp */
  rim: string;
  /** Ảnh nhân vật thay chú hề (linh vật). null = chú hề mặc định */
  character: string | null;
  /** Vùng mặt tính điểm chỉnh tay (Hitbox Editor). null = mặc định của nhân vật. Đơn vị: bán kính đầu. */
  hitbox: { ox: number; oy: number; rx: number; ry: number; perfect: number; px: number; py: number } | null;
  /** Phần 56: nhân vật xuất hiện ở hộp này (rỗng = chú hề mặc định của hộp) */
  cast: BoxCast;
}

export interface Theme {
  /** 2: cỡ nhân vật mặc định 60% (Phần 50) */
  version: 2;
  gameName: string;
  background: {
    mode: BgMode;
    color: string;
    gradient: [string, string];
    /** Ảnh cho màn hình ngang / dọc. Dọc không có thì dùng ảnh ngang. */
    landscape: string | null;
    portrait: string | null;
    fit: "cover" | "contain";
    /** Vị trí tâm ảnh 0..1 (kéo trên vùng xem trước) */
    x: number;
    y: number;
    /** Phóng to thêm (1 = vừa khung) */
    zoom: number;
    /** 0.3..1.7 — dưới 1 tối đi, trên 1 sáng lên */
    brightness: number;
    overlay: string;
    overlayOpacity: number;
  };
  idle: {
    mode: IdleMode;
    /** Logo công ty dùng chung cho cả 5 hộp */
    logo: string | null;
    text: string;
    /** Màu nền phía sau logo / dấu hỏi */
    bg: string;
  };
  text: {
    font: string;
    color: string;
    weight: 400 | 600 | 700 | 800 | 900;
    /** Nhân cỡ chữ tối đa (chữ vẫn tự thu nhỏ cho vừa bảng) */
    scale: number;
    /** Màu nền bảng chữ */
    panel: string;
    order: "random" | "sequence";
  };
  box: {
    body: string;
    /** Kích thước hộp */
    scale: number;
    /** Khoảng cách giữa các hộp */
    gap: number;
    /** Độ cao chú hề bật lên */
    popHeight: number;
    /** Dịch cả hàng hộp lên (−) / xuống (+), theo tỉ lệ chiều cao màn hình */
    offsetY: number;
    /** Kích thước nhân vật so với hộp */
    characterScale: number;
  };
  boxes: BoxSlot[];
  /** Điểm số lớn ở giữa màn hình (Phần 52) */
  score: ScoreUI;
  /** Phần 56: bộ nhân vật RIÊNG của sự kiện (bản sao — sửa ở sự kiện này không ảnh hưởng sự kiện khác) */
  characters: CharacterDef[];
}

export type ScoreMode = "large" | "translucent" | "solid" | "glow" | "compact";
/**
 * stage (mặc định từ bản 0.6): chính giữa ngang, MÉP TRÊN ở 14,5% chiều cao sân khấu — ngay dưới tiêu đề,
 * phía trên chú hề ở hộp giữa (đúng ảnh tham chiếu 1718×864: left 703, top 126, rộng 313, cao 233).
 */
export type ScorePosition = "stage" | "center" | "upper" | "custom";

export interface ScoreUI {
  enabled: boolean;
  mode: ScoreMode;
  position: ScorePosition;
  /** 2 = đã có vị trí "stage" (bản 0.6). Thiếu → dữ liệu cũ, "center" được hiểu là mặc định cũ */
  layoutVersion?: number;
  /** Vị trí tâm khi "custom", 0..1 theo bề ngang / chiều cao màn hình */
  x: number;
  y: number;
  /** Nhân thêm vào cỡ chữ tự tính theo màn hình */
  size: number;
  color: string;
  stroke: string;
  weight: 700 | 800 | 900;
  /** 0..1 */
  glow: number;
  shadow: boolean;
  bg: string;
  /** Độ đậm nền (chế độ trong mờ / lớn / gọn). "solid" luôn đậm, "glow" không nền. */
  bgOpacity: number;
  anim: "pop" | "none";
  showLabel: boolean;
  /** Hiện "+10" bay lên cạnh điểm */
  showGain: boolean;
}

export const SCORE_MODE_LABELS: Record<ScoreMode, string> = {
  large: "Lớn ở giữa (mặc định)",
  translucent: "Nền trong mờ",
  solid: "Nền đặc",
  glow: "Chỉ chữ phát sáng",
  compact: "Gọn (nhỏ)",
};

export function defaultScoreUI(): ScoreUI {
  return {
    enabled: true,
    mode: "large",
    position: "stage",
    layoutVersion: 2,
    x: 0.5,
    y: 0.5,
    size: 1,
    color: "#ffcc29",
    stroke: "#150c32",
    weight: 900,
    glow: 0.6,
    shadow: true,
    bg: "#1a0b3b",
    bgOpacity: 0.3,
    anim: "pop",
    showLabel: true,
    showGain: true,
  };
}

export const DEFAULT_RIMS = ["#ef4444", "#3b82f6", "#facc15", "#22c55e", "#a855f7"];

/**
 * Phông chữ dùng được khi offline. Mặc định Montserrat (đóng sẵn, đủ dấu tiếng Việt).
 * Các phông còn lại là phông có sẵn trên máy và đều có dấu tiếng Việt. Đã BỎ Impact (thiếu dấu tiếng Việt —
 * chữ Ệ, ữ hiển thị sai): sự kiện cũ đang dùng Impact / "Hệ thống" tự chuyển sang Montserrat.
 */
export const FONT_CHOICES: { label: string; css: string }[] = [
  { label: "Montserrat (mặc định, đủ dấu tiếng Việt, đóng sẵn trong app)", css: `"Montserrat", "Segoe UI", "Helvetica Neue", Roboto, "Noto Sans", Tahoma, Arial, sans-serif` },
  { label: "Arial", css: "Arial, Helvetica, sans-serif" },
  { label: "Tahoma", css: "Tahoma, Verdana, sans-serif" },
  { label: "Verdana", css: "Verdana, Tahoma, sans-serif" },
  { label: "Trebuchet", css: "'Trebuchet MS', Arial, sans-serif" },
  { label: "Georgia (có chân)", css: "Georgia, 'Times New Roman', serif" },
  { label: "Times New Roman", css: "'Times New Roman', Times, serif" },
];

export function defaultTheme(): Theme {
  return {
    version: 2,
    gameName: "Punch Calm",
    background: {
      mode: "default",
      color: "#1a0b3b",
      gradient: ["#5b21b6", "#14072e"],
      landscape: null,
      portrait: null,
      fit: "cover",
      x: 0.5,
      y: 0.5,
      zoom: 1,
      brightness: 1,
      overlay: "#000000",
      overlayOpacity: 0,
    },
    idle: { mode: "question", logo: null, text: "", bg: "#2b1d1a" },
    text: { font: FONT_CHOICES[0].css, color: "#ffffff", weight: 800, scale: 1, panel: "#2b1d1a", order: "random" },
    box: { body: "#fbbf24", scale: 1, gap: 1, popHeight: 1, offsetY: 0, characterScale: 0.6 },
    boxes: DEFAULT_RIMS.map((rim) => ({ idle: null, asset: null, idleText: "", contents: [], rim, character: null, hitbox: null, cast: { ids: [], order: "random" } })),
    score: defaultScoreUI(),
    characters: [],
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const color = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : d);
const str = (v: unknown, d: string, max = 200) => (typeof v === "string" ? v.slice(0, max) : d);
const id = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{4,80}$/i.test(v) ? v : null);
const oneOf = <T extends string | number>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

/** Làm sạch nội dung: bỏ dòng trống, cắt độ dài, tối đa 50 mục. Chỉ là chữ — không bao giờ được chèn như HTML. */
export function cleanContents(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, 60) : ""))
    .filter(Boolean)
    .slice(0, 50);
}

/**
 * Chuẩn hoá dữ liệu giao diện đọc từ bộ nhớ / file nhập: thiếu trường thì lấy mặc định, sai kiểu thì bỏ,
 * số nằm ngoài khoảng thì kẹp lại. Không bao giờ ném lỗi — dữ liệu hỏng vẫn mở được.
 */
export function normalizeTheme(raw: unknown): Theme {
  const d = defaultTheme();
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const bg = r.background ?? {};
  const idle = r.idle ?? {};
  const tx = r.text ?? {};
  const bx = r.box ?? {};
  const boxes: any[] = Array.isArray(r.boxes) ? r.boxes : [];
  // Giao diện lưu trước Phần 50 (version 1): cỡ nhân vật cũ × 0.6
  const csRaw = Number(bx.characterScale);
  const cs = r.version === 2 ? csRaw : Number.isFinite(csRaw) ? csRaw * 0.6 : 0.6;
  // Phần 56: nhân vật riêng của sự kiện (bỏ bản hỏng, bỏ trùng id, tối đa 60)
  const characters: CharacterDef[] = [];
  for (const c of Array.isArray(r.characters) ? r.characters.slice(0, 120) : []) {
    const n = normalizeCharacter(c);
    if (n && !characters.some((x) => x.id === n.id) && !n.id.startsWith("builtin:")) characters.push(n);
    if (characters.length >= 60) break;
  }
  const known = (cid: string) => ALL_BUILTIN_IDS.includes(cid) || characters.some((c) => c.id === cid);
  return {
    version: 2,
    gameName: str(r.gameName, d.gameName, 60) || d.gameName,
    background: {
      mode: oneOf(bg.mode, ["default", "color", "gradient", "image"] as const, d.background.mode),
      color: color(bg.color, d.background.color),
      gradient: [
        color(bg.gradient?.[0], d.background.gradient[0]),
        color(bg.gradient?.[1], d.background.gradient[1]),
      ],
      landscape: id(bg.landscape),
      portrait: id(bg.portrait),
      fit: oneOf(bg.fit, ["cover", "contain"] as const, "cover"),
      x: clamp(bg.x, 0, 1, 0.5),
      y: clamp(bg.y, 0, 1, 0.5),
      zoom: clamp(bg.zoom, 1, 3, 1),
      brightness: clamp(bg.brightness, 0.3, 1.7, 1),
      overlay: color(bg.overlay, d.background.overlay),
      overlayOpacity: clamp(bg.overlayOpacity, 0, 0.9, 0),
    },
    idle: {
      mode: oneOf(idle.mode, ["question", "logo", "image", "text", "blank"] as const, "question"),
      logo: id(idle.logo),
      text: str(idle.text, "", 40),
      bg: color(idle.bg, d.idle.bg),
    },
    text: {
      font: FONT_CHOICES.some((f) => f.css === tx.font) ? tx.font : d.text.font,
      color: color(tx.color, d.text.color),
      weight: oneOf(Number(tx.weight), [400, 600, 700, 800, 900] as const, 800),
      scale: clamp(tx.scale, 0.6, 1.6, 1),
      panel: color(tx.panel, d.text.panel),
      order: oneOf(tx.order, ["random", "sequence"] as const, "random"),
    },
    box: {
      body: color(bx.body, d.box.body),
      scale: clamp(bx.scale, 0.6, 1.4, 1),
      gap: clamp(bx.gap, 0.3, 2.5, 1),
      popHeight: clamp(bx.popHeight, 0.7, 1.3, 1),
      offsetY: clamp(bx.offsetY, -0.25, 0.1, 0),
      characterScale: clamp(cs, 0.4, 1.2, 0.6),
    },
    boxes: d.boxes.map((def, i) => {
      const b = boxes[i] ?? {};
      return {
        idle: b.idle === null || b.idle === undefined ? null : oneOf(b.idle, ["question", "logo", "image", "text", "blank"] as const, "question"),
        asset: id(b.asset),
        idleText: str(b.idleText, "", 40),
        contents: cleanContents(b.contents),
        rim: color(b.rim, def.rim),
        character: id(b.character),
        hitbox:
          b.hitbox && typeof b.hitbox === "object"
            ? {
                ox: clamp(b.hitbox.ox, -0.6, 0.6, 0),
                oy: clamp(b.hitbox.oy, -0.6, 0.6, 0.02),
                rx: clamp(b.hitbox.rx, 0.3, 1.2, 0.7),
                ry: clamp(b.hitbox.ry, 0.3, 1.2, 0.76),
                perfect: clamp(b.hitbox.perfect, 0, 0.5, 0.22),
                px: clamp(b.hitbox.px, -0.6, 0.6, 0),
                py: clamp(b.hitbox.py, -0.6, 0.6, 0.06),
              }
            : null,
        // nhân vật đã bị xoá khỏi sự kiện thì tự rơi khỏi hộp (không trỏ tới nhân vật không tồn tại)
        cast: normalizeCast(b.cast, known),
      };
    }),
    score: normalizeScoreUI(r.score),
    characters,
  };
}

/** Giao diện lưu trước Phần 52 không có `score` → dùng mặc định (bật, lớn ở giữa) */
export function normalizeScoreUI(raw: unknown): ScoreUI {
  const d = defaultScoreUI();
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : d.enabled,
    mode: oneOf(s.mode, ["large", "translucent", "solid", "glow", "compact"] as const, d.mode),
    // bản cũ (chưa có layoutVersion) lưu "center" là MẶC ĐỊNH cũ → chuyển sang vị trí mới "stage";
    // người dùng đã tự chọn "upper"/"custom" thì giữ nguyên
    position: Number(s.layoutVersion) >= 2 ? oneOf(s.position, ["stage", "center", "upper", "custom"] as const, d.position) : s.position === "upper" || s.position === "custom" ? s.position : "stage",
    layoutVersion: 2,
    x: clamp(s.x, 0.15, 0.85, d.x),
    y: clamp(s.y, 0.15, 0.85, d.y),
    size: clamp(s.size, 0.5, 2, d.size),
    color: color(s.color, d.color),
    stroke: color(s.stroke, d.stroke),
    weight: oneOf(Number(s.weight), [700, 800, 900] as const, d.weight),
    glow: clamp(s.glow, 0, 1, d.glow),
    shadow: typeof s.shadow === "boolean" ? s.shadow : d.shadow,
    bg: color(s.bg, d.bg),
    bgOpacity: clamp(s.bgOpacity, 0, 0.9, d.bgOpacity),
    anim: oneOf(s.anim, ["pop", "none"] as const, d.anim),
    showLabel: typeof s.showLabel === "boolean" ? s.showLabel : d.showLabel,
    showGain: typeof s.showGain === "boolean" ? s.showGain : d.showGain,
  };
}

/** Mọi mã ảnh mà giao diện đang dùng — tài nguyên được dùng ở đâu thì không được xoá */
export function referencedAssets(t: Theme): string[] {
  const ids = [t.background.landscape, t.background.portrait, t.idle.logo];
  for (const b of t.boxes) ids.push(b.asset, b.character);
  // ảnh nhân vật (đã xử lý + gốc + ảnh nhỏ) — xoá nhân vật ở thư viện không làm mất ảnh sự kiện đang dùng
  for (const c of t.characters ?? []) if (!c.sprite.startsWith("builtin:")) ids.push(c.sprite, c.original, c.thumb);
  return [...new Set(ids.filter((x): x is string => !!x))];
}

/** Mặt hộp i hiển thị gì khi trống (đã giải quyết "theo chung" và trường hợp thiếu ảnh) */
export function resolveIdle(t: Theme, i: number): { mode: IdleMode; asset: string | null; text: string } {
  const b = t.boxes[i];
  const mode = b?.idle ?? t.idle.mode;
  if (mode === "logo") return t.idle.logo ? { mode, asset: t.idle.logo, text: "" } : { mode: "question", asset: null, text: "" };
  if (mode === "image") return b?.asset ? { mode, asset: b.asset, text: "" } : { mode: "question", asset: null, text: "" };
  if (mode === "text") return { mode, asset: null, text: b?.idleText || t.idle.text || "" };
  return { mode, asset: null, text: "" };
}

/** Đặt ảnh tỉ lệ srcW×srcH vào khung boxW×boxH, giữ đúng tỉ lệ, không cắt, căn giữa */
export function fitContain(srcW: number, srcH: number, boxW: number, boxH: number) {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) return { x: 0, y: 0, w: 0, h: 0 };
  const k = Math.min(boxW / srcW, boxH / srcH);
  const w = srcW * k;
  const h = srcH * k;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

/**
 * Đặt ảnh nền phủ khung (cover) hoặc vừa khung (contain), phóng thêm `zoom`, tâm ảnh theo (fx, fy) 0..1.
 * Trả về toạ độ vẽ ảnh trên khung W×H.
 */
export function placeBackground(
  srcW: number,
  srcH: number,
  W: number,
  H: number,
  fit: "cover" | "contain",
  zoom: number,
  fx: number,
  fy: number,
) {
  const base = fit === "cover" ? Math.max(W / srcW, H / srcH) : Math.min(W / srcW, H / srcH);
  const k = base * Math.max(1, zoom);
  const w = srcW * k;
  const h = srcH * k;
  // phần ảnh thừa ra ngoài khung được dịch theo fx/fy; ảnh nhỏ hơn khung thì căn giữa
  const x = w > W ? -(w - W) * fx : (W - w) / 2;
  const y = h > H ? -(h - H) * fy : (H - h) / 2;
  return { x, y, w, h };
}

/**
 * Chọn nội dung cho mỗi lần chú hề bật lên. Ngẫu nhiên: tránh lặp lại đúng nội dung vừa hiện ở hộp đó.
 * Theo thứ tự: lần lượt từng nội dung của hộp.
 */
export class ContentPicker {
  private idx = new Map<number, number>();
  private last = new Map<number, string>();

  constructor(
    private theme: Theme,
    public fallback: (box: number) => string,
    private rng: () => number = Math.random,
  ) {}

  setTheme(t: Theme): void {
    this.theme = t;
    this.reset();
  }

  setRng(rng: () => number): void {
    this.rng = rng;
  }

  reset(): void {
    this.idx.clear();
    this.last.clear();
  }

  next(box: number): string {
    const list = this.theme.boxes[box]?.contents ?? [];
    if (!list.length) return this.fallback(box);
    let pick: string;
    if (this.theme.text.order === "sequence") {
      const i = this.idx.get(box) ?? 0;
      pick = list[i % list.length];
      this.idx.set(box, i + 1);
    } else {
      const prev = this.last.get(box);
      const pool = list.length > 1 ? list.filter((s) => s !== prev) : list;
      pick = pool[Math.floor(this.rng() * pool.length)] ?? list[0];
    }
    this.last.set(box, pick);
    return pick;
  }
}
