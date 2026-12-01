import { CONFIG, MAX_TILT, MOTIONS, type MotionKind } from "../config";
import type { LevelParams } from "../engine/difficulty";
import type { BoxRect } from "../types";
import { STILL, Target, type Motion } from "./Target";
import { insideGameHit } from "../character/character";
import { maskAt } from "../character/imageOps";
import type { PreparedChar } from "../character/runtime";

/** Chừa chỗ trên cùng cho thanh HUD (px) */
const HUD_ROOM = 90;
const MAX_BOX_W = 220;
/** Lúc nằm trong hộp, tâm mặt ở sâu dưới miệng hộp bao nhiêu bán kính (để mũ chóp cũng khuất) */
const SINK = 2;
/** Đỉnh mũ khi bật hết cao hơn miệng hộp (theo bề rộng hộp), tuỳ cỡ nhân vật và độ cao bật */
const headTop = (characterScale: number, popHeight: number) => 1.26 * characterScale + 0.52 * popHeight;
/** Cỡ mặt nhỏ nhất cho phép (so với cỡ gốc trước Phần 50) */
const MIN_FACE = 0.4;
/** Chiều cao hộp / bề rộng hộp */
const BOX_ASPECT = 0.92;

/** Bố cục tuỳ chỉnh theo sự kiện (Theme Studio). Mặc định = 1/1/0/1/1. */
export interface LayoutOptions {
  scale: number;
  gap: number;
  offsetY: number;
  popHeight: number;
  characterScale: number;
}
export const DEFAULT_LAYOUT: LayoutOptions = { scale: 1, gap: 1, offsetY: 0, popHeight: 1, characterScale: 1 };

/**
 * Vùng tính điểm = ELLIPSE ôm khuôn mặt (không phải cả ảnh): trán, mắt, mũi, má, miệng, cằm.
 * Mũ, chuông, tóc, tai, cổ áo, lò xo, hộp KHÔNG nằm trong vùng này.
 * Đơn vị: bán kính đầu r (Head.r), gốc ở tâm đầu, trước khi xoay theo góc nghiêng.
 */
export interface HitShape {
  /** Lệch tâm ellipse so với tâm đầu */
  ox: number;
  oy: number;
  /** Bán trục ngang / dọc */
  rx: number;
  ry: number;
  /** Bán kính vùng PERFECT quanh mũi (0 = tắt) và lệch tâm của nó */
  perfect: number;
  px: number;
  py: number;
}

/** Mặc định cho 5 ảnh chú hề: mặt chiếm 0.75r (FACE_IN_HEAD), mũi hơi dưới tâm mặt */
export const DEFAULT_HIT: HitShape = { ox: 0, oy: 0.02, rx: 0.7, ry: 0.76, perfect: 0.22, px: 0, py: 0.06 };

/** Góc xoay của hình đầu khi vẽ (renderer xoay angle × 0.6) — vùng va chạm xoay đúng theo */
export const DRAW_TILT = 0.6;

export interface Head {
  cx: number;
  cy: number;
  r: number;
  lift: number;
  angle: number;
}

/** Sự kiện của một khung hình update */
export interface BoxEvents {
  spawned: Target[];
  expired: Target[];
}

/**
 * Bố trí 5 hộp và điều phối nhiều chú hề cùng lúc. Mỗi hộp có một Target với trạng thái riêng.
 * Số ngẫu nhiên lấy từ `rng` (có seed khi thi đấu) để lịch bật có thể lặp lại.
 */
export class BoxManager {
  boxes: BoxRect[] = [];
  targets: Target[] = Array.from({ length: CONFIG.boxCount }, (_, i) => new Target(i));
  /** Nhân vào thời gian hiện (chuột/chạm nhanh hơn camera) */
  showFactor = 1;
  rng: () => number = Math.random;
  /** Bố cục tuỳ chỉnh — đổi thì gọi lại layout() */
  opts: LayoutOptions = { ...DEFAULT_LAYOUT };
  /** Vùng mặt tính điểm của từng hộp (theo ảnh nhân vật / chỉnh tay trong Hitbox Editor) */
  hitShapes: HitShape[] = Array.from({ length: CONFIG.boxCount }, () => ({ ...DEFAULT_HIT }));
  /** Nội dung chữ cho lần bật tiếp theo của hộp i */
  labelFor: (box: number) => string = () => "";
  /** Phần 56: chọn nhân vật cho lần bật (null = chú hề mặc định) và tra nhân vật đã chuẩn bị */
  castFor: (box: number, level: number) => string | null = () => null;
  charOf: (id: string | null) => PreparedChar | null = () => null;
  private nextSpawnAt = 0;
  private lastBox = -1;
  private lastMotion: MotionKind = "straight";
  private width = 0;
  private height = 0;
  /** Kiểu bố cục đang dùng: một hàng / so le (cũ) / dọc 3+2 */
  layoutKind: "row" | "stagger" | "portrait" = "row";

  /**
   * Màn rộng: một hàng. Màn hẹp (điện thoại dọc) mà hộp quá nhỏ: hai hàng so le —
   * hàng trước ceil(n/2) hộp, hàng sau nâng cao lên, nằm giữa các khe.
   * Chỉ số hộp luôn đánh từ trái sang phải.
   */
  layout(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const o = this.opts;
    const n = CONFIG.boxCount;
    const gap = Math.min(48, width * 0.04) * o.gap;
    const bottomPad = Math.max(40, height * 0.08);
    const room = Math.max(120, height - bottomPad - HUD_ROOM + Math.min(0, o.offsetY) * height);
    const top = headTop(o.characterScale, o.popHeight);
    // Đơn vị theo bề rộng hộp w: hộp cao BOX_ASPECT·w, đỉnh mũ khi bật hết cao hơn miệng hộp top·w.
    // Kích thước tuỳ chỉnh (scale) KHÔNG được làm hộp tràn màn hình: luôn lấy min với giới hạn vừa khít.
    const fitW = (count: number, extraRows: number) =>
      Math.min(
        MAX_BOX_W * o.scale,
        (width - gap * (count + 1)) / count,
        room / (BOX_ASPECT + top + BOX_ASPECT * extraRows),
      );
    const singleW = fitW(n, 0);
    const front = Math.ceil(n / 2);
    const back = n - front;
    const lift = 1.05; // hàng sau nâng lên hơn một chiều cao hộp để mặt hộp (chỗ hiện tên) không bị che
    const twoW = fitW(front, lift);
    const useTwo = n > 3 && singleW < 110 && twoW > singleW * 1.15;

    this.layoutKind = useTwo ? "stagger" : "row";

    const rowOf = (count: number, w: number, y: number): BoxRect[] => {
      const x0 = (width - (count * w + (count - 1) * gap)) / 2;
      return Array.from({ length: count }, (_, i) => ({ x: x0 + i * (w + gap), y, w, h: w * BOX_ASPECT }));
    };
    const shift = (y: number, h: number) => Math.min(height - h - 4, Math.max(4, y + o.offsetY * height));

    // Màn dọc (điện thoại / iPad dọc): 3 hộp hàng trên, 2 hộp hàng dưới, giữa hai hàng chừa đủ chỗ cho
    // chú hề hàng dưới bật lên mà không che hộp hàng trên (Phần 51).
    if (n === 5 && height > width * 1.15) {
      const rowH = (w: number) => w * (BOX_ASPECT + top) + gap;
      const gW = Math.min(MAX_BOX_W * o.scale, (width - gap * 4) / 3, (room - gap) / (2 * (BOX_ASPECT + top)));
      if (gW >= 60) {
        const h = gW * BOX_ASPECT;
        // căn cả cụm 2 hàng vào giữa khoảng trống giữa HUD và đáy (không dồn hết xuống dưới)
        const groupH = rowH(gW) + h + gW * top;
        const free = Math.max(0, height - bottomPad - HUD_ROOM - groupH);
        const yBottom = shift(height - h - bottomPad - free / 2, h);
        const yTop = yBottom - rowH(gW);
        this.boxes = [...rowOf(3, gW, yTop), ...rowOf(2, gW, yBottom)];
        this.layoutKind = "portrait";
        return;
      }
    }

    if (!useTwo) {
      this.boxes = rowOf(n, singleW, shift(height - singleW * BOX_ASPECT - bottomPad, singleW * BOX_ASPECT));
      return;
    }
    const yFront = shift(height - twoW * BOX_ASPECT - bottomPad, twoW * BOX_ASPECT);
    const boxes = [...rowOf(front, twoW, yFront), ...rowOf(back, twoW, yFront - twoW * BOX_ASPECT * lift)];
    this.boxes = boxes.sort((a, b) => a.x - b.x);
  }

  /** Bắt đầu lượt bật mới sạch sẽ */
  reset(now: number, firstDelayMs = 600): void {
    this.lastBox = -1;
    this.nextSpawnAt = now + firstDelayMs;
  }

  get activeCount(): number {
    return this.targets.filter((t) => t.visible).length;
  }

  /** Huỷ mọi chú hề đang hiện (tạm dừng / lỗi camera / hết giờ). Trả về số chú đang đấm được bị huỷ. */
  cancelAll(now: number): number {
    let n = 0;
    for (const t of this.targets) if (t.cancel(now)) n++;
    this.nextSpawnAt = 0;
    return n;
  }

  /**
   * Gọi mỗi khung hình khi đang chơi.
   * remainingMs: thời gian ván còn lại — không bật chú mới nếu không đủ thời gian để đấm.
   */
  update(now: number, p: LevelParams, remainingMs: number): BoxEvents {
    const ev: BoxEvents = { spawned: [], expired: [] };
    for (const t of this.targets) {
      const r = t.update(now);
      if (r === "expired") ev.expired.push(t);
      // vừa có hộp trống: hẹn lượt sau ít nhất một khoảng nghỉ kể từ bây giờ
      if (r === "done" || r === "expired") this.nextSpawnAt = Math.max(this.nextSpawnAt, now + this.gap(p));
    }
    if (this.nextSpawnAt === 0) this.nextSpawnAt = now + this.gap(p);

    const live = this.targets.filter((t) => t.visible).length;
    const enoughTime = remainingMs >= CONFIG.minTimeLeftToSpawnMs;
    if (live < p.maxActive && now >= this.nextSpawnAt && enoughTime) {
      const t = this.spawn(now, p);
      if (t) ev.spawned.push(t);
      this.nextSpawnAt = now + this.gap(p);
    }
    return ev;
  }

  private gap(p: LevelParams): number {
    return p.gapMs * (0.75 + this.rng() * 0.5);
  }

  private spawn(now: number, p: LevelParams): Target | null {
    const free = this.targets.filter((t) => !t.visible).map((t) => t.box);
    if (!free.length) return null;
    // tránh bật lại đúng hộp vừa bật nếu còn hộp khác
    const pool = free.length > 1 ? free.filter((b) => b !== this.lastBox) : free;
    // ưu tiên phía đối diện hộp vừa bật (luân phiên trái–phải, cho cả hai tay cùng làm việc)
    // "phía" theo vị trí thật trên màn hình (đúng cả bố cục dọc 3+2), hộp giữa = 0
    const sideOf = (b: number) => {
      const r = this.boxes[b];
      if (!r) return 0;
      const c = r.x + r.w / 2 - this.width / 2;
      return Math.abs(c) < r.w * 0.5 ? 0 : Math.sign(c);
    };
    const lastSide = this.lastBox < 0 ? 0 : sideOf(this.lastBox);
    const weight = (b: number) => {
      const side = sideOf(b);
      return lastSide === 0 || side === 0 ? 1.5 : side !== lastSide ? 2 : 1;
    };
    let r = this.rng() * pool.reduce((sum, b) => sum + weight(b), 0);
    let box = pool[pool.length - 1];
    for (const b of pool) if ((r -= weight(b)) <= 0) {
      box = b;
      break;
    }
    this.lastBox = box;
    const t = this.targets[box];
    const rect = this.boxes[box];
    const size = p.size ?? 1;
    const motion = rect ? this.pickMotion(rect, p.motions, p.tiltScale, size) : STILL;
    // nhân vật chọn CÙNG lúc với chữ; cỡ riêng của nhân vật nhân vào cỡ theo cấp → ảnh và vùng tính điểm co giãn cùng nhau
    const charId = this.castFor(box, p.index);
    const ch = this.charOf(charId);
    t.popOut(now, p.showMs * this.showFactor, motion, p.index, this.labelFor(box), size * (ch ? ch.def.size : 1), ch ? charId : null);
    return t;
  }

  /** Tâm, bán kính và góc nghiêng của đầu ở hộp i tại thời điểm `now` (null nếu đang ẩn) */
  head(i: number, now: number): Head | null {
    const t = this.targets[i];
    const box = this.boxes[i];
    if (!box || !t || !t.visible) return null;
    return this.geometry(box, t.lift(now), t.angle(now), t.sizeScale);
  }

  /** Như head() nhưng tính theo lúc cú đấm xảy ra (t), để kiểm va chạm đúng thời điểm */
  headAt(i: number, t: number): Head | null {
    const target = this.targets[i];
    const box = this.boxes[i];
    if (!box || !target) return null;
    return this.geometry(box, target.liftAt(t), target.angle(t), target.sizeScale);
  }

  /** Bán kính vùng trúng đòn — dùng chung cho vẽ và va chạm, nên đổi cỡ nhân vật không làm lệch hitbox */
  headRadius(box: BoxRect, size = 1): number {
    // Cỡ = bề rộng hộp (đã co theo màn hình) × cỡ nhân vật × cỡ theo cấp — nhân MỘT lần, không chồng co giãn.
    // Không nhỏ hơn MIN_FACE (so với cỡ gốc), và không nhỏ hơn 3% cạnh ngắn màn hình (giới hạn cho camera).
    const r = box.w * CONFIG.headRadiusRatio * Math.max(MIN_FACE, this.opts.characterScale * size);
    const minPx = Math.min(this.width, this.height || this.width) * 0.03;
    return Math.max(r, minPx);
  }

  /**
   * Kiểm tra điểm (x, y) — hoặc đoạn quỹ đạo (fx, fy)→(x, y) — có đi vào vùng MẶT của đầu h ở hộp i không.
   * Trả về null nếu trượt; ngược lại khoảng cách chuẩn hoá (0 = tâm mặt, 1 = mép ellipse) và có PERFECT không.
   */
  faceHit(i: number, h: Head, x: number, y: number, fx?: number, fy?: number): { d: number; perfect: boolean } | null {
    const ch = this.charOf(this.targets[i]?.charId ?? null);
    if (ch) return this.charHit(ch, h, x, y, fx, fy);
    const s = this.hitShapes[i] ?? DEFAULT_HIT;
    const a = -h.angle * DRAW_TILT;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // đưa về hệ toạ độ của đầu (bỏ góc nghiêng), đơn vị r; co trục dọc để ellipse thành đường tròn bán kính rx
    const local = (px: number, py: number) => {
      const dx = px - h.cx;
      const dy = py - h.cy;
      const lx = (dx * cos - dy * sin) / h.r;
      const ly = (dx * sin + dy * cos) / h.r;
      return { x: lx, y: ly };
    };
    const end = local(x, y);
    const start = fx !== undefined && fy !== undefined ? local(fx, fy) : end;
    const k = s.rx / s.ry;
    // khoảng cách gần nhất từ tâm ellipse tới đoạn quỹ đạo (trong không gian đã co)
    const ax = start.x - s.ox;
    const ay = (start.y - s.oy) * k;
    const bx = end.x - s.ox;
    const by = (end.y - s.oy) * k;
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len2)) : 0;
    const qx = ax + vx * t;
    const qy = ay + vy * t;
    const d = Math.hypot(qx, qy) / s.rx;
    if (d > 1) return null;
    // điểm gần tâm nhất trên quỹ đạo, đổi lại toạ độ thật để xét vùng PERFECT quanh mũi
    const px = qx + s.ox;
    const py = qy / k + s.oy;
    const perfect = s.perfect > 0 && Math.hypot(px - s.px, py - s.py) <= s.perfect;
    return { d, perfect };
  }

  /**
   * Vùng tính điểm của nhân vật tuỳ chỉnh (Phần 56.6): circle / ellipse / polygon + tuỳ chọn "chỉ phần ảnh có hình".
   * Cùng phép biến đổi với lúc vẽ (tâm đầu, bán kính r, góc nghiêng × DRAW_TILT) → khớp ảnh khi thu nhỏ, xoay, bật lên.
   * Quỹ đạo cú đấm được lấy mẫu dày (≤ 0,12 r mỗi bước) để cú đấm nhanh xuyên qua mặt vẫn được tính.
   */
  private charHit(ch: PreparedChar, h: Head, x: number, y: number, fx?: number, fy?: number): { d: number; perfect: boolean } | null {
    const a = -h.angle * DRAW_TILT;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const local = (px: number, py: number) => {
      const dx = px - h.cx;
      const dy = py - h.cy;
      return { x: (dx * cos - dy * sin) / h.r, y: (dx * sin + dy * cos) / h.r };
    };
    const end = local(x, y);
    const start = fx !== undefined && fy !== undefined ? local(fx, fy) : end;
    const g = ch.place.hit;
    const { face, k } = ch.place;
    const aspect = ch.def.aspect;
    const n = Math.min(40, Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 0.12)));
    let best: { d: number; perfect: boolean } | null = null;
    for (let s = 0; s <= n; s++) {
      const t = n === 0 ? 1 : s / n;
      const px = start.x + (end.x - start.x) * t;
      const py = start.y + (end.y - start.y) * t;
      const d = insideGameHit(g, px, py);
      if (d === null) continue;
      if (g.opaqueOnly && ch.mask) {
        // r → toạ độ ảnh 0..1 (cùng công thức Renderer dùng để đặt ảnh)
        const u = face.x + px / k;
        const v = face.y + py / k / aspect;
        if (!maskAt(ch.mask, u, v)) continue; // chạm nền trong suốt = trượt
      }
      if (!best || d < best.d) best = { d, perfect: g.pr > 0 && Math.hypot(px - g.px, py - g.py) <= g.pr };
    }
    return best;
  }

  /**
   * Vị trí + bán kính đầu. size = kích thước theo cấp: thu nhỏ CẢ hình lẫn vùng trúng (cùng một r),
   * tâm vẫn ở giữa hộp và ở cùng độ cao như đầu cỡ 100% (lò xo bù phần đầu bị thu nhỏ).
   */
  private geometry(box: BoxRect, lift: number, angle: number, size = 1): Head {
    const r = this.headRadius(box, size);
    const rFull = this.headRadius(box);
    // Ở lift=0 cả đầu lẫn mũ chóp nằm khuất dưới miệng hộp, lift=1 thì đầu nằm trên lò xo (nghiêng theo angle).
    const d = lift * (this.reach(box) - (rFull - r) * SINK);
    const cx = box.x + box.w / 2 + d * Math.sin(angle);
    const cy = box.y + box.h * 0.1 + r * SINK - d * Math.cos(angle);
    return { cx, cy, r, lift, angle };
  }

  /**
   * Vùng mỗi hộp chiếm khi chơi: thân hộp + khoảng chú hề bật lên (đầu ở độ cao tối đa).
   * HUD dùng để đặt điểm / thông báo combo vào chỗ trống, không che hộp, chữ và mặt chú hề.
   */
  obstacles(): BoxRect[] {
    return this.boxes.map((box) => {
      const hd = this.geometry(box, 1, 0, 1);
      const top = Math.min(box.y, hd.cy - hd.r);
      const x0 = Math.min(box.x, hd.cx - hd.r);
      const x1 = Math.max(box.x + box.w, hd.cx + hd.r);
      return { x: x0, y: top, w: x1 - x0, h: box.y + box.h - top };
    });
  }

  /** Độ dài lò xo khi bật hết */
  private reach(box: BoxRect): number {
    return this.headRadius(box) * (1 + SINK) + box.w * 0.52 * this.opts.popHeight;
  }

  private rand(a: number, b: number): number {
    return a + this.rng() * (b - a);
  }

  /** Bốc ngẫu nhiên một kiểu chuyển động theo tỉ lệ của mức hiện tại (tránh lặp kiểu vừa rồi nếu có thể) */
  private pickKind(weights: Partial<Record<MotionKind, number>>): MotionKind {
    const all = Object.entries(weights).filter(([, w]) => (w ?? 0) > 0) as [MotionKind, number][];
    const pool = all.length > 1 ? all.filter(([k]) => k !== this.lastMotion || k === "straight") : all;
    let r = this.rng() * pool.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of pool) if ((r -= w) <= 0) return (this.lastMotion = k);
    return (this.lastMotion = pool[pool.length - 1]?.[0] ?? "straight");
  }

  /** Tạo chuyển động ngẫu nhiên, rồi thu nhỏ/lật hướng để đầu không văng ra khỏi màn hình. */
  private pickMotion(box: BoxRect, weights: Partial<Record<MotionKind, number>>, scale = 1, size = 1): Motion {
    const kind = this.pickKind(weights);
    if (kind === "straight" || scale <= 0) return STILL;
    const p = MOTIONS[kind];
    const s = this.rng() < 0.5 ? -1 : 1;
    const base = this.rand(...p.base) * scale;
    const m: Motion = {
      base: s * base,
      drift: p.cross ? -s * base * (1 + this.rand(...p.cross)) : 0, // sweep: quét qua phía bên kia
      swayAmp: p.swayAmp ? this.rand(...p.swayAmp) * scale : 0,
      swayHz: p.swayHz ? this.rand(...p.swayHz) : 0,
      phase: this.rng() * Math.PI * 2,
    };
    // Thử cả hướng ngược lại, chọn hướng phải thu nhỏ ít hơn
    const flipped: Motion = { ...m, base: -m.base, drift: -m.drift };
    const k1 = this.fitScale(box, m, size);
    const k2 = this.fitScale(box, flipped, size);
    const [best, k] = k1 >= 1 || k1 >= k2 ? [m, k1] : [flipped, k2];
    return k >= 1 ? best : { ...best, base: best.base * k, drift: best.drift * k, swayAmp: best.swayAmp * k };
  }

  /** Hệ số (≤1) cần nhân vào chuyển động để góc lớn nhất mỗi bên vẫn nằm trong màn hình và ≤ MAX_TILT */
  private fitScale(box: BoxRect, m: Motion, size = 1): number {
    const r = this.headRadius(box, size);
    const cx = box.x + box.w / 2;
    const len = this.reach(box);
    const allowed = (room: number) => Math.min(MAX_TILT, Math.asin(Math.min(1, Math.max(0, room) / len)));
    const right = Math.max(m.base, m.base + m.drift) + m.swayAmp;
    const left = -(Math.min(m.base, m.base + m.drift) - m.swayAmp);
    let k = 1;
    if (right > 0) k = Math.min(k, allowed(this.width - r - cx) / right);
    if (left > 0) k = Math.min(k, allowed(cx - r) / left);
    return k;
  }
}
