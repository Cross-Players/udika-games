import { maxDpr } from "../perf/runtime";
import { dark, light, mix } from "../art/party";
import { QUALITY_SPEC, quality } from "../render/quality";

/**
 * TƯỜNG PHA LÊ NĂNG LƯỢNG (Game 04, v0.9.0-rc.2) — chỉ phần HÌNH ẢNH; luật (HP, số khối, lớp, điểm) giữ nguyên trong smash.ts.
 * - Viên gạch 2.5D: mặt trước pha lê nhiều mặt cắt + 2 mặt bên (độ dày) — VẼ SẴN 1 LẦN vào canvas phụ (cache theo màu/cỡ/loại).
 * - Vết nứt mọc từ ĐÚNG điểm đấm; 5 trạng thái theo % HP còn lại.
 * - Mảnh vỡ / mảnh vụn / sóng xung kích dùng BỂ CỐ ĐỊNH (object pool), giới hạn theo mức đồ hoạ.
 * Toàn bộ vẽ nằm TRONG khung va chạm của viên gạch (mặt bên nằm bên trong hình chữ nhật) → va chạm khớp hình.
 */
export type Tier = 0 | 1 | 2;

/** Trạng thái hư hại theo % HP: 1 nguyên vẹn · 2 nhẹ (>2/3) · 3 trung bình (>1/3) · 4 sắp vỡ · 5 đã vỡ */
export function crackState(hp: number, maxHp: number): 1 | 2 | 3 | 4 | 5 {
  if (hp <= 0) return 5;
  const k = hp / Math.max(1, maxHp);
  if (k >= 1) return 1;
  if (k > 2 / 3) return 2;
  if (k > 1 / 3) return 3;
  return 4;
}

/** Độ dày (px) của viên gạch theo cỡ */
export function brickDepth(w: number, h: number): number {
  return Math.max(4, Math.min(w, h) * 0.11);
}

/** Toạ độ mặt trước bên trong khung va chạm (mặt bên dày `d` lệch xuống phải) */
export function faceOf(w: number, h: number): { fw: number; fh: number; dx: number; dy: number; r: number } {
  const d = brickDepth(w, h);
  const dx = d * 0.7;
  const dy = d;
  const fw = w - dx;
  const fh = h - dy;
  return { fw, fh, dx, dy, r: Math.min(fw, fh) * 0.13 };
}

const sprites = new Map<string, HTMLCanvasElement>();
export function clearBrickCache(): void {
  sprites.clear();
}

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

/** Ảnh viên gạch đã vẽ sẵn (không gồm chữ / vết nứt / HP — những thứ thay đổi theo thời gian) */
export function brickSprite(col: string, w: number, h: number, tier: Tier, special: boolean, kids: boolean): HTMLCanvasElement {
  const dpr = maxDpr();
  const q = quality();
  const key = `${col}|${Math.round(w)}|${Math.round(h)}|${tier}|${special ? 1 : 0}|${kids ? 1 : 0}|${q}|${dpr}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  if (sprites.size > 120) sprites.clear();
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.ceil(w * dpr));
  cv.height = Math.max(1, Math.ceil(h * dpr));
  const c = cv.getContext("2d")!;
  c.scale(dpr, dpr);
  const { fw, fh, dx, dy, r } = faceOf(w, h);
  const base = special ? "#f5b81c" : tier === 2 ? mix(col, "#8b95a8", 0.78) : tier === 1 ? mix(col, "#4b5262", 0.55) : col;

  // --- 2 mặt bên (độ dày): phải tối hơn, dưới tối vừa — tạo khối nổi
  c.fillStyle = dark(base, 0.42);
  c.beginPath();
  c.moveTo(fw - r * 0.3, r * 0.6);
  c.lineTo(fw + dx, dy + r * 0.6);
  c.lineTo(fw + dx, fh + dy - r * 0.4);
  c.lineTo(fw - r * 0.3, fh - r * 0.4);
  c.closePath();
  c.fill();
  const bg = c.createLinearGradient(0, fh, 0, fh + dy);
  bg.addColorStop(0, dark(base, 0.25));
  bg.addColorStop(1, dark(base, 0.5));
  c.fillStyle = bg;
  c.beginPath();
  c.moveTo(r * 0.6, fh - r * 0.3);
  c.lineTo(fw - r * 0.3, fh - r * 0.3);
  c.lineTo(fw + dx - r * 0.2, fh + dy);
  c.lineTo(dx + r * 0.6, fh + dy);
  c.closePath();
  c.fill();

  // --- mặt trước
  rr(c, 0, 0, fw, fh, r);
  const g = c.createLinearGradient(0, 0, fw, fh);
  if (tier === 2) {
    g.addColorStop(0, "#eef2f8");
    g.addColorStop(0.45, base);
    g.addColorStop(1, dark(base, 0.35));
  } else {
    g.addColorStop(0, light(base, kids ? 0.45 : 0.38));
    g.addColorStop(0.5, base);
    g.addColorStop(1, dark(base, kids ? 0.18 : 0.3));
  }
  c.fillStyle = g;
  c.fill();
  c.save();
  rr(c, 0, 0, fw, fh, r);
  c.clip();
  // vát cạnh: 4 hình thang giữa viền ngoài và "mặt bàn" bên trong → cảm giác pha lê mài nhiều mặt
  const p = Math.min(fw, fh) * 0.16;
  const bevel = (pts: number[], fill: string) => {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  bevel([0, 0, fw, 0, fw - p, p, p, p], "rgba(255,255,255,.30)");
  bevel([0, 0, p, p, p, fh - p, 0, fh], "rgba(255,255,255,.16)");
  bevel([0, fh, p, fh - p, fw - p, fh - p, fw, fh], "rgba(0,0,0,.20)");
  bevel([fw, 0, fw, fh, fw - p, fh - p, fw - p, p], "rgba(0,0,0,.12)");
  // mặt bàn bên trong: gradient ngược chiều → khúc xạ
  const tg = c.createLinearGradient(0, p, 0, fh - p);
  if (tier === 1) {
    tg.addColorStop(0, dark(base, 0.05));
    tg.addColorStop(1, light(base, 0.08));
  } else {
    tg.addColorStop(0, dark(base, 0.12));
    tg.addColorStop(1, light(base, tier === 2 ? 0.15 : 0.22));
  }
  rr(c, p, p, fw - p * 2, fh - p * 2, r * 0.5);
  c.fillStyle = tg;
  c.globalAlpha = 0.85;
  c.fill();
  c.globalAlpha = 1;
  if (tier === 0 && q !== "low") {
    // vệt khúc xạ chéo bên trong pha lê
    c.fillStyle = "rgba(255,255,255,.10)";
    c.beginPath();
    c.moveTo(fw * 0.18, 0);
    c.lineTo(fw * 0.36, 0);
    c.lineTo(fw * 0.12, fh);
    c.lineTo(-fw * 0.06, fh);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(255,255,255,.06)";
    c.beginPath();
    c.moveTo(fw * 0.52, 0);
    c.lineTo(fw * 0.6, 0);
    c.lineTo(fw * 0.4, fh);
    c.lineTo(fw * 0.32, fh);
    c.closePath();
    c.fill();
  }
  if (tier === 1) {
    // ĐÁ CÔNG NGHỆ: rãnh ngang + vân tấm
    c.strokeStyle = "rgba(0,0,0,.22)";
    c.lineWidth = Math.max(1, fh * 0.02);
    for (const yy of [0.36, 0.68]) {
      c.beginPath();
      c.moveTo(p * 0.5, fh * yy);
      c.lineTo(fw - p * 0.5, fh * yy);
      c.stroke();
    }
    c.strokeStyle = "rgba(255,255,255,.14)";
    for (const yy of [0.36, 0.68]) {
      c.beginPath();
      c.moveTo(p * 0.5, fh * yy + c.lineWidth);
      c.lineTo(fw - p * 0.5, fh * yy + c.lineWidth);
      c.stroke();
    }
  }
  if (tier === 2) {
    // LÕI THÉP: vân xước kim loại + đinh tán 4 góc
    c.strokeStyle = "rgba(255,255,255,.18)";
    c.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.moveTo(fw * (0.1 + i * 0.14), fh * 0.08);
      c.lineTo(fw * (0.02 + i * 0.14), fh * 0.92);
      c.stroke();
    }
    const rv = Math.max(2.5, Math.min(fw, fh) * 0.055);
    for (const [ux, uy] of [[0.08, 0.14], [0.92, 0.14], [0.08, 0.86], [0.92, 0.86]]) {
      const rg = c.createRadialGradient(fw * ux - rv * 0.3, fh * uy - rv * 0.3, 0.5, fw * ux, fh * uy, rv);
      rg.addColorStop(0, "#ffffff");
      rg.addColorStop(1, "#4a5366");
      c.fillStyle = rg;
      c.beginPath();
      c.arc(fw * ux, fh * uy, rv, 0, Math.PI * 2);
      c.fill();
    }
  }
  // điểm phản quang góc trên-trái
  if (q !== "low") {
    c.fillStyle = "rgba(255,255,255,.55)";
    c.beginPath();
    c.ellipse(p * 1.25, p * 0.75, Math.min(fw * 0.12, p * 1.4), p * 0.28, -0.25, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  // viền sáng tinh tế (ánh sáng mép) + viền tối mảnh bên ngoài
  rr(c, 0.75, 0.75, fw - 1.5, fh - 1.5, r);
  c.lineWidth = 1.5;
  c.strokeStyle = special ? "#fff3b0" : light(base, tier === 2 ? 0.5 : 0.55);
  c.stroke();
  if (special) {
    // KHỐI ĐẶC BIỆT: viền vàng kim dày + ngôi sao nhận diện
    rr(c, 1.5, 1.5, fw - 3, fh - 3, r);
    const gg = c.createLinearGradient(0, 0, fw, fh);
    gg.addColorStop(0, "#fff7c2");
    gg.addColorStop(0.5, "#f59e0b");
    gg.addColorStop(1, "#b45309");
    c.lineWidth = Math.max(3, Math.min(fw, fh) * 0.06);
    c.strokeStyle = gg;
    c.stroke();
  }
  rr(c, 0, 0, fw, fh, r);
  c.lineWidth = 1;
  c.strokeStyle = dark(base, 0.55);
  c.stroke();
  sprites.set(key, cv);
  return cv;
}

/* ============================ VẾT NỨT ============================ */
export interface Impact {
  /** toạ độ điểm đấm trên mặt trước (0..1) */
  x: number;
  y: number;
  /** các tia nứt: dãy điểm (0..1) */
  rays: number[][];
}

/** Sinh vết nứt mới tại điểm đấm (gọi lúc đấm — không sinh lại mỗi khung) */
export function makeImpact(x: number, y: number, rng: () => number): Impact {
  const detail = QUALITY_SPEC[quality()].crackDetail;
  const n = Math.round(4 + rng() * 2 * detail);
  const rays: number[][] = [];
  const a0 = rng() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.6;
    const len = 0.32 + rng() * 0.4;
    const pts: number[] = [x, y];
    let px = x;
    let py = y;
    const segs = 3 + Math.round(rng() * 2 * detail);
    for (let s = 1; s <= segs; s++) {
      const aa = a + (rng() - 0.5) * 0.9;
      const step = len / segs;
      px = Math.max(0.02, Math.min(0.98, px + Math.cos(aa) * step));
      py = Math.max(0.02, Math.min(0.98, py + Math.sin(aa) * step * 1.4));
      pts.push(px, py);
    }
    rays.push(pts);
  }
  return { x, y, rays };
}

export interface CrackCache {
  key: string;
  main: Path2D;
  web: Path2D | null;
  glowCol: string;
}

/** Vẽ vết nứt theo trạng thái (trong hệ toạ độ mặt trước, gốc ở góc trên-trái). Hỗ trợ đệm Path2D để không dựng lại mỗi khung. */
export function drawCracks(
  c: CanvasRenderingContext2D,
  impacts: Impact[],
  state: number,
  fw: number,
  fh: number,
  col: string,
  tier: Tier,
  u: number,
  cache?: CrackCache | null,
): CrackCache | null {
  if (state < 2 || !impacts.length) return null;
  const frac = state === 2 ? 0.38 : state === 3 ? 0.72 : 1;
  const spec = QUALITY_SPEC[quality()];
  const lineCol = tier === 0 ? "rgba(255,255,255,.88)" : "rgba(20,12,30,.78)";
  let nextCache = cache ?? null;
  if (typeof Path2D !== "undefined") {
    const last = impacts[impacts.length - 1];
    const key = `${impacts.length}|${Math.round(last.x * 1000)}|${Math.round(last.y * 1000)}|${state}|${Math.round(fw)}|${Math.round(fh)}|${col}|${tier}`;
    if (!nextCache || nextCache.key !== key) {
      const main = new Path2D();
      for (const imp of impacts) {
        for (const ray of imp.rays) {
          const segs = ray.length / 2 - 1;
          const upto = segs * frac;
          main.moveTo(ray[0] * fw, ray[1] * fh);
          for (let s = 1; s <= Math.ceil(upto); s++) {
            const t = Math.min(1, upto - (s - 1));
            const x0 = ray[(s - 1) * 2];
            const y0 = ray[(s - 1) * 2 + 1];
            const x1 = ray[s * 2];
            const y1 = ray[s * 2 + 1];
            main.lineTo((x0 + (x1 - x0) * t) * fw, (y0 + (y1 - y0) * t) * fh);
          }
        }
      }
      let web: Path2D | null = null;
      if (state === 4) {
        web = new Path2D();
        for (const imp of impacts) {
          const rn = imp.rays.length;
          for (let i = 0; i < rn; i++) {
            const a = imp.rays[i];
            const b = imp.rays[(i + 1) % rn];
            web.moveTo(a[a.length - 2] * fw, a[a.length - 1] * fh);
            web.lineTo(b[b.length - 2] * fw, b[b.length - 1] * fh);
          }
        }
      }
      nextCache = { key, main, web, glowCol: tier === 2 ? "#ffd27a" : light(col, 0.75) };
    }
    c.save();
    c.lineJoin = "round";
    c.lineCap = "round";
    if (state >= 3 && spec.glow) {
      c.strokeStyle = nextCache.glowCol;
      c.globalAlpha = state === 4 ? 0.75 : 0.5;
      c.lineWidth = Math.max(2.5, u * 0.09);
      c.stroke(nextCache.main);
      c.globalAlpha = 1;
    }
    c.strokeStyle = lineCol;
    c.lineWidth = Math.max(1, u * (state === 4 ? 0.045 : 0.03));
    c.stroke(nextCache.main);
    if (nextCache.web) {
      c.globalAlpha = 0.55;
      c.lineWidth = Math.max(1, u * 0.025);
      c.stroke(nextCache.web);
    }
    c.restore();
    return nextCache;
  }
  const glowCol = tier === 2 ? "#ffd27a" : light(col, 0.75);
  const path = () => {
    c.beginPath();
    for (const imp of impacts) {
      for (const ray of imp.rays) {
        const segs = ray.length / 2 - 1;
        const upto = segs * frac;
        c.moveTo(ray[0] * fw, ray[1] * fh);
        for (let s = 1; s <= Math.ceil(upto); s++) {
          const t = Math.min(1, upto - (s - 1));
          const x0 = ray[(s - 1) * 2];
          const y0 = ray[(s - 1) * 2 + 1];
          const x1 = ray[s * 2];
          const y1 = ray[s * 2 + 1];
          c.lineTo((x0 + (x1 - x0) * t) * fw, (y0 + (y1 - y0) * t) * fh);
        }
      }
    }
  };
  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  if (state >= 3 && spec.glow) {
    // ánh sáng năng lượng lọt ra từ đường nứt
    path();
    c.strokeStyle = glowCol;
    c.globalAlpha = state === 4 ? 0.75 : 0.5;
    c.lineWidth = Math.max(2.5, u * 0.09);
    c.stroke();
    c.globalAlpha = 1;
  }
  path();
  c.strokeStyle = lineCol;
  c.lineWidth = Math.max(1, u * (state === 4 ? 0.045 : 0.03));
  c.stroke();
  if (state === 4) {
    // sắp vỡ: nối đầu các tia → bề mặt tách thành nhiều mảnh rõ rệt
    c.beginPath();
    for (const imp of impacts) {
      const rn = imp.rays.length;
      for (let i = 0; i < rn; i++) {
        const a = imp.rays[i];
        const b = imp.rays[(i + 1) % rn];
        c.moveTo(a[a.length - 2] * fw, a[a.length - 1] * fh);
        c.lineTo(b[b.length - 2] * fw, b[b.length - 1] * fh);
      }
    }
    c.globalAlpha = 0.55;
    c.lineWidth = Math.max(1, u * 0.025);
    c.stroke();
  }
  c.restore();
  return null;
}

/* ============================ MẢNH VỠ (object pool) ============================ */
interface Shard {
  on: boolean;
  chip: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  /** đa giác cục bộ quanh (x,y): 3 đỉnh [x0,y0,x1,y1,x2,y2] cấp phát 1 lần */
  pts: Float32Array;
  col: string;
  at: number;
  life: number;
  /** 2.5D: mảnh bay về phía người xem → to dần */
  grow: number;
  g: number;
}
interface Ring {
  on: boolean;
  x: number;
  y: number;
  at: number;
  r: number;
  col: string;
}

export class ShardPool {
  private shards: Shard[] = [];
  private rings: Ring[] = [];
  private used = 0;
  private cursor = 0;
  constructor(capacity = 220) {
    for (let i = 0; i < capacity; i++)
      this.shards.push({ on: false, chip: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, pts: new Float32Array(6), col: "#fff", at: 0, life: 0, grow: 0, g: 0 });
    for (let i = 0; i < 10; i++) this.rings.push({ on: false, x: 0, y: 0, at: 0, r: 0, col: "#fff" });
  }
  private take(): Shard | null {
    const cap = QUALITY_SPEC[quality()].maxParticles;
    const len = this.shards.length;
    if (this.used < cap) {
      for (let k = 0; k < len; k++) {
        const idx = (this.cursor + k) % len;
        const s = this.shards[idx];
        if (!s.on) {
          s.on = true;
          this.used++;
          this.cursor = (idx + 1) % len;
          return s;
        }
      }
    }
    let oldest: Shard | null = null;
    for (const s of this.shards) {
      if (s.on && (!oldest || s.at < oldest.at)) oldest = s;
    }
    return oldest;
  }
  ring(x: number, y: number, r: number, col: string, now: number): void {
    const slot = this.rings.find((q) => !q.on) ?? this.rings.reduce((a, b) => (a.at < b.at ? a : b));
    slot.on = true;
    slot.x = x;
    slot.y = y;
    slot.r = r;
    slot.col = col;
    slot.at = now;
  }
  /** mảnh vụn nhỏ lúc đấm (chưa vỡ) */
  chips(x: number, y: number, col: string, dir: number, u: number, now: number, rng: () => number): void {
    const n = QUALITY_SPEC[quality()].chips;
    for (let i = 0; i < n; i++) {
      const s = this.take();
      if (!s) return;
      const a = -Math.PI / 2 + (rng() - 0.5) * 2.4;
      const sp = u * (0.012 + rng() * 0.02);
      const k = u * (0.08 + rng() * 0.1);
      s.chip = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * sp + dir * u * 0.006;
      s.vy = Math.sin(a) * sp;
      s.rot = rng() * 6;
      s.vr = (rng() - 0.5) * 0.02;
      s.pts[0] = 0;
      s.pts[1] = -k;
      s.pts[2] = k * 0.8;
      s.pts[3] = k * 0.6;
      s.pts[4] = -k * 0.7;
      s.pts[5] = k * 0.5;
      s.col = col;
      s.at = now;
      s.life = 380 + rng() * 200;
      s.grow = 0.2;
      s.g = u * 0.00005;
    }
  }
  /** VỠ: chia mặt viên gạch thành các mảnh hình quạt quanh điểm đấm, bay ra xa điểm đấm + theo hướng đấm */
  shatter(fx0: number, fy0: number, fw: number, fh: number, ix: number, iy: number, col: string, dir: number, u: number, now: number, rng: () => number): void {
    const n = QUALITY_SPEC[quality()].shards;
    // điểm trên chu vi (theo góc quanh điểm đấm)
    const per: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const t = (i + rng() * 0.6) / n;
      const L = 2 * (fw + fh);
      let d = t * L;
      let px: number;
      let py: number;
      if (d < fw) [px, py] = [d, 0];
      else if ((d -= fw) < fh) [px, py] = [fw, d];
      else if ((d -= fh) < fw) [px, py] = [fw - d, fh];
      else [px, py] = [0, fh - (d - fw)];
      per.push([fx0 + px, fy0 + py]);
    }
    const cx = fx0 + ix * fw;
    const cy = fy0 + iy * fh;
    for (let i = 0; i < n; i++) {
      const s = this.take();
      if (!s) return;
      const a = per[i];
      const b = per[(i + 1) % n];
      const mx = (cx + a[0] + b[0]) / 3;
      const my = (cy + a[1] + b[1]) / 3;
      const vx0 = mx - cx;
      const vy0 = my - cy;
      const len = Math.hypot(vx0, vy0) || 1;
      const sp = u * (0.018 + rng() * 0.022);
      s.chip = false;
      s.x = mx;
      s.y = my;
      s.vx = (vx0 / len) * sp + dir * u * 0.012;
      s.vy = (vy0 / len) * sp - u * 0.01;
      s.rot = 0;
      s.vr = (rng() - 0.5) * 0.012;
      s.pts[0] = cx - mx;
      s.pts[1] = cy - my;
      s.pts[2] = a[0] - mx;
      s.pts[3] = a[1] - my;
      s.pts[4] = b[0] - mx;
      s.pts[5] = b[1] - my;
      s.col = col;
      s.at = now;
      s.life = 650 + rng() * 350;
      s.grow = 0.5 + rng() * 0.5;
      s.g = u * 0.00009;
    }
    this.ring(cx, cy, Math.max(fw, fh) * 0.8, light(col, 0.5), now);
  }
  get active(): number {
    return this.used;
  }
  clear(): void {
    for (const s of this.shards) s.on = false;
    for (const r of this.rings) r.on = false;
    this.used = 0;
    this.cursor = 0;
  }
  draw(c: CanvasRenderingContext2D, now: number, dtMs: number): void {
    const glow = QUALITY_SPEC[quality()].glow;
    for (const r of this.rings) {
      if (!r.on) continue;
      const t = (now - r.at) / 280;
      if (t >= 1) {
        r.on = false;
        continue;
      }
      c.save();
      c.globalAlpha = (1 - t) * 0.8;
      c.strokeStyle = r.col;
      c.lineWidth = Math.max(2, r.r * 0.08 * (1 - t));
      c.beginPath();
      c.arc(r.x, r.y, r.r * (0.25 + t), 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    if (this.used === 0) return;
    const dt = Math.min(48, Math.max(0, dtMs));
    for (const s of this.shards) {
      if (!s.on) continue;
      const age = now - s.at;
      if (age >= s.life) {
        s.on = false;
        this.used = Math.max(0, this.used - 1);
        continue;
      }
      s.vy += s.g * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
      const k = age / s.life;
      const sc = 1 + s.grow * k;
      c.save();
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      c.translate(s.x, s.y);
      c.rotate(s.rot);
      c.scale(sc, sc);
      const pts = s.pts;
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      c.lineTo(pts[2], pts[3]);
      c.lineTo(pts[4], pts[5]);
      c.closePath();
      c.fillStyle = s.col;
      c.fill();
      if (glow && !s.chip) {
        c.strokeStyle = "rgba(255,255,255,.7)";
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();
    }
  }
}

/** Khung tường năng lượng: 2 trụ + thanh ray trên / dưới (không lấp khe giữa gạch → chỗ vỡ là KHOẢNG TRỐNG thật) */
export function drawWallFrame(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent: string, kids: boolean, now: number): void {
  const pw = Math.max(10, w * 0.014);
  const pad = Math.max(10, h * 0.05);
  const glow = QUALITY_SPEC[quality()].glow;
  // trường năng lượng mờ phía sau (rất nhẹ — không che nền, không làm giảm độ đọc chữ)
  const fg = c.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, `${dark(accent, 0)}00`);
  fg.addColorStop(0.5, `${dark(accent, 0)}${kids ? "10" : "16"}`);
  fg.addColorStop(1, `${dark(accent, 0)}00`);
  c.fillStyle = fg;
  c.fillRect(x, y - pad, w, h + pad * 2);
  for (const sx of [x - pw * 1.6, x + w + pw * 0.6]) {
    const g = c.createLinearGradient(sx, 0, sx + pw, 0);
    g.addColorStop(0, kids ? "#c9b6ff" : "#3a3f5c");
    g.addColorStop(0.5, kids ? "#ffffff" : "#8d93b3");
    g.addColorStop(1, kids ? "#9b7ae8" : "#262a40");
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(sx, y - pad * 1.4, pw, h + pad * 2.8, pw * 0.4);
    c.fill();
    // dải đèn chạy dọc trụ (không dùng shadowBlur để tránh giảm fps trên Chrome)
    const pulse = 0.55 + 0.45 * Math.sin(now / 420 + sx);
    c.save();
    c.fillStyle = accent;
    if (glow) {
      c.globalAlpha = (0.18 + 0.14 * pulse);
      c.fillRect(sx + pw * 0.12, y - pad, pw * 0.76, h + pad * 2);
    }
    c.globalAlpha = 0.6 + 0.4 * pulse;
    c.fillRect(sx + pw * 0.38, y - pad, pw * 0.24, h + pad * 2);
    c.restore();
  }
  // ray trên / dưới mảnh
  c.save();
  c.globalAlpha = 0.85;
  c.fillStyle = kids ? "#ffffff" : "#5b6180";
  c.fillRect(x - pw * 1.6, y - pad * 1.4, w + pw * 3.2, Math.max(3, pad * 0.18));
  c.fillRect(x - pw * 1.6, y + h + pad * 1.2, w + pw * 3.2, Math.max(3, pad * 0.18));
  c.restore();
}
