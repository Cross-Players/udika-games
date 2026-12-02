import { UI_FONT } from "../ui/fonts";
import { DISPLAY_FONT, EASE, TYPE } from "../ui/tokens";
import { QUALITY_SPEC, quality } from "../render/quality";

/**
 * FX MANAGER — MỘT module hiệu ứng duy nhất cho mọi chế độ mới. Các chế độ KHÔNG tự vẽ hiệu ứng riêng.
 *
 *  • Thông báo lớn (combo, thưởng, power, cấp mới): hàng đợi ưu tiên, mỗi lúc CHỈ MỘT; cấp cao hơn thay ngay,
 *    cùng cấp thì gộp (cập nhật chữ, giữ khung). Vị trí cố định ở 1/3 trên của VÙNG CHƠI — không bao giờ lên HUD
 *    hay vùng nhiệm vụ. Vào 180 ms (scale 0.6→1.08→1, out-back) · giữ 700 ms · ra 200 ms (mờ + bay lên 20 px).
 *    Dòng phụ ("+100 điểm thưởng") nằm trong CÙNG khối.
 *  • Điểm bay: tại điểm va chạm, cỡ H2, bay lên 40 px, mờ trong 600 ms; lệch ngang ngẫu nhiên ±24 px; tối đa 5 số.
 *  • Va chạm: (1) flash trắng trên vật — chế độ tự vẽ theo hitAt · (2) squash — chế độ co giãn vật của mình ·
 *    (3) vòng sóng màu game · (4) 8–12 hạt. Rung màn hình chỉ cho cú mạnh / hạ boss: ≤ 6 px, 150 ms.
 *  • Khoảnh khắc lớn: tối màn 30%, slow-motion 300 ms (hạt và chữ chạy chậm), nổ hạt gold.
 *  • Tôn trọng prefers-reduced-motion: không rung, không slow-motion, ít hạt, thông báo chỉ mờ vào/ra.
 *  • Giới hạn tổng số hạt; chỉ vẽ canvas (không DOM) → giữ 60 fps.
 */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  at: number;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  at: number;
  life: number;
  rot: number;
  vr: number;
  shape: "rect" | "circle" | "coin" | "shard" | "spark" | "star" | "puff";
  gravity: number;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  color: string;
  at: number;
  /** "pow" = tia hoạt hình · "double" = 2 vòng năng lượng · "thin" = vòng mảnh (kim loại / pha lê) */
  kind?: "pow" | "double" | "thin";
}
/** Chất liệu mục tiêu → kiểu va chạm riêng (không dùng chung một hiệu ứng cho mọi vật) */
export type Material = "leather" | "metal" | "energy" | "item" | "cartoon" | "crystal";
export interface Announcement {
  text: string;
  sub: string;
  color: string;
  /** ưu tiên: 1 thường (power, đợt…), 2 COMBO x10, 3 SUPER / phá lớp, 4 MONSTER / JACKPOT / hạ boss */
  level: number;
  at: number;
  /** tia sáng xoay phía sau (MONSTER / JACKPOT) */
  rays: boolean;
}

const MAX_PARTICLES = 90;
const MAX_FLOATS = 5;
const IN_MS = 180;
const HOLD_MS = 700;
const OUT_MS = 200;
const FLOAT_MS = 600;

function reducedMotion(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export class Fx {
  private floats: FloatText[] = [];
  private parts: Particle[] = [];
  private rings: Ring[] = [];
  current: Announcement | null = null;
  private queue: Announcement[] = [];
  private shakeUntil = 0;
  private shakeAmp = 0;
  private flashUntil = 0;
  private flashColor = "#fff";
  private dimUntil = 0;
  private slowUntil = 0;
  private lastT = 0;
  simple = false;
  unit = 40;
  /** vùng chơi (Game đặt) — thông báo neo theo vùng này, không lên HUD / vùng nhiệm vụ */
  zone: Zone = { x: 0, y: 0, w: 1, h: 1 };
  /** màu chủ đạo của game */
  accent = "#FFC53D";
  /** tâm thông báo lớn theo tỉ lệ chiều cao vùng chơi (mặc định 1/6; Boss đặt thấp hơn để không đè thanh HP) */
  anchor = 1 / 6;
  /** Hết ván: dừng mọi thông báo / chữ bay còn treo (không để "JACKPOT!" bay đè màn kết quả) */
  stopTexts(): void {
    this.current = null;
    this.queue = [];
    this.floats = [];
  }
  readonly reduce = reducedMotion();

  /** Thông báo lớn. Cấp cao hơn → thay ngay; cùng cấp → gộp; thấp hơn → xếp hàng (tối đa 2). */
  announce(text: string, sub: string, color: string, now: number, level = 1, rays = false): void {
    const a: Announcement = { text, sub, color, level, at: now, rays: rays && !this.reduce };
    const c = this.current;
    if (!c || now - c.at > IN_MS + HOLD_MS + OUT_MS || level > c.level) {
      this.current = a;
      return;
    }
    if (level === c.level) {
      // gộp: giữ khung đang hiện (không chạy lại hoạt cảnh vào), cập nhật chữ, kéo dài thời gian giữ
      this.current = { ...a, at: Math.max(c.at, now - IN_MS - HOLD_MS * 0.4) };
      return;
    }
    if (this.queue.length < 2) this.queue.push(a);
  }

  /** API cũ của các chế độ: big → cấp 3 */
  show(text: string, sub: string, color: string, now: number, big = false, _life = 0): void {
    void _life;
    this.announce(text, sub, color, now, big ? 3 : 1, false);
  }

  float(x: number, y: number, text: string, color: string, now: number, scale = 1): void {
    if (this.floats.length >= MAX_FLOATS) this.floats.shift();
    this.floats.push({ x: x + (Math.random() * 48 - 24), y, text, color, scale, at: now });
  }

  /** Cú trúng: vòng sóng màu game + 8–12 hạt (+ rung nếu mạnh) */
  hit(x: number, y: number, color: string, now: number, strong = false): void {
    this.rings.push({ x, y, r: this.unit * (strong ? 1.6 : 1.1), color, at: now });
    if (this.rings.length > 8) this.rings.shift();
    this.burst(x, y, color, now, strong ? 12 : 8, "circle", strong ? 1.2 : 0.9);
    if (strong) this.shake(now, 6, 150);
  }

  /** Đồng xu / lì xì bay về BỘ ĐẾM tiền trên HUD (đường cong, 650 ms, so le) — chỉ hình ảnh */
  private flyers: { x0: number; y0: number; x1: number; y1: number; at: number; dur: number; color: string; r: number }[] = [];
  toCounter(x: number, y: number, tx: number, ty: number, color: string, now: number, n = 6): void {
    if (this.reduce) n = Math.min(n, 2);
    for (let i = 0; i < n && this.flyers.length < 24; i++)
      this.flyers.push({ x0: x + (Math.random() - 0.5) * this.unit * 0.8, y0: y + (Math.random() - 0.5) * this.unit * 0.5, x1: tx, y1: ty, at: now + i * 55, dur: 620 + Math.random() * 120, color, r: this.unit * (0.14 + Math.random() * 0.05) });
  }

  /**
   * VA CHẠM THEO CHẤT LIỆU — tại đúng điểm đấm, nghiêng theo hướng cú đấm (dir: −1 trái → phải, +1 ngược lại).
   * Chỉ hình ảnh: không đổi điểm / vùng va chạm. Số hạt theo trần MAX_PARTICLES (và giảm ở máy yếu / reduce-motion).
   */
  impact(mat: Material, x: number, y: number, color: string, now: number, dir = 0, strong = false): void {
    const u = this.unit;
    const few = this.simple || this.reduce;
    const add = (n: number, mk: (i: number) => Omit<Particle, "at">) => {
      for (let i = 0; i < (few ? Math.min(n, 4) : n) && this.parts.length < MAX_PARTICLES; i++) this.parts.push({ ...mk(i), at: now });
    };
    const ring = (r: number, col: string, kind?: Ring["kind"]) => {
      this.rings.push({ x, y, r, color: col, at: now, kind });
      if (this.rings.length > 8) this.rings.shift();
    };
    switch (mat) {
      case "leather": {
        // da thuộc: tiếng "bịch" đục — bụi phấn nhẹ toả theo hướng đấm + vài giọt mồ hôi, vòng sóng ngắn màu đất
        ring(u * (strong ? 1.3 : 0.9), "rgba(255,214,170,.75)");
        add(strong ? 10 : 7, () => {
          const a = Math.PI + (Math.random() - 0.5) * 1.6 + (dir > 0 ? Math.PI : 0);
          const v = u * 0.006 * (0.4 + Math.random());
          return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, r: u * (0.08 + Math.random() * 0.1), color: "rgba(235,215,190,.4)", life: 520 + Math.random() * 260, rot: 0, vr: 0, shape: "puff", gravity: -0.15 };
        });
        add(strong ? 6 : 3, () => {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
          const v = u * 0.016 * (0.5 + Math.random());
          return { x, y, vx: Math.cos(a) * v - dir * u * 0.004, vy: Math.sin(a) * v, r: u * 0.05, color: "#bfe8ff", life: 520, rot: 0, vr: 0, shape: "circle", gravity: 2 };
        });
        if (strong) this.shake(now, 5, 120);
        break;
      }
      case "metal": {
        // kim loại: tia lửa vàng-trắng bắn tung (vệt theo vận tốc) + chớp trắng mảnh
        ring(u * (strong ? 1.2 : 0.8), "rgba(255,255,255,.9)", "thin");
        add(strong ? 18 : 11, () => {
          const a = (dir >= 0 ? Math.PI : 0) + (Math.random() - 0.5) * 2.2 - Math.PI / 6;
          const v = u * 0.03 * (0.5 + Math.random());
          return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - u * 0.006, r: u * 0.035, color: Math.random() < 0.4 ? "#ffffff" : "#ffd35a", life: 260 + Math.random() * 260, rot: 0, vr: 0, shape: "spark", gravity: 1.6 };
        });
        if (strong) this.flash(now, "#fff7d6", 70);
        break;
      }
      case "energy": {
        // năng lượng (giá trị tích cực được KÍCH HOẠT — không phá huỷ): hai vòng sáng lan ra + hạt sáng bay LÊN
        ring(u * (strong ? 1.5 : 1.1), color, "double");
        add(strong ? 12 : 8, () => {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const v = u * 0.01 * (0.4 + Math.random());
          return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: u * (0.05 + Math.random() * 0.06), color: Math.random() < 0.5 ? "#ffffff" : color, life: 700 + Math.random() * 300, rot: 0, vr: 0, shape: "circle", gravity: -0.6 };
        });
        break;
      }
      case "item": {
        // vật phẩm / tiền: lấp lánh ngôi sao vàng
        ring(u * 0.9, "#ffe08a", "thin");
        add(strong ? 10 : 6, () => {
          const a = Math.random() * Math.PI * 2;
          const v = u * 0.012 * (0.4 + Math.random());
          return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - u * 0.004, r: u * (0.1 + Math.random() * 0.08), color: "#ffe08a", life: 650, rot: Math.random() * 6, vr: 0.01, shape: "star", gravity: 0.4 };
        });
        break;
      }
      case "cartoon": {
        // nhân vật hoạt hình: tia "POW" + sao nhỏ
        ring(u * (strong ? 1.4 : 1), "#ffe066", "pow");
        add(5, () => {
          const a = Math.random() * Math.PI * 2;
          const v = u * 0.012;
          return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: u * 0.12, color: "#ffffff", life: 480, rot: Math.random() * 6, vr: 0.02, shape: "star", gravity: 0.5 };
        });
        break;
      }
      case "crystal":
        // pha lê: mảnh vụn & nứt do crystalWall vẽ — ở đây chỉ một vòng lạnh mảnh
        ring(u * (strong ? 1.3 : 0.8), "rgba(200,240,255,.9)", "thin");
        break;
    }
  }

  burst(x: number, y: number, color: string, now: number, n = 10, shape: Particle["shape"] = "rect", power = 1): void {
    if (this.simple || this.reduce) n = Math.min(n, 4);
    for (let i = 0; i < n && this.parts.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.25 + Math.random() * 0.6) * this.unit * 0.02 * power;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.unit * 0.008, r: this.unit * (0.06 + Math.random() * 0.1), color, at: now, life: 600 + Math.random() * 400, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.02, shape, gravity: 1 });
    }
  }

  /** Mảnh vỡ có trọng lực (gạch vỡ, giáp Boss) */
  shards(x: number, y: number, w: number, h: number, colors: string[], now: number): void {
    const n = this.simple || this.reduce ? 4 : 14;
    for (let i = 0; i < n && this.parts.length < MAX_PARTICLES; i++) {
      const px = x + (Math.random() - 0.5) * w;
      const py = y + (Math.random() - 0.5) * h;
      this.parts.push({ x: px, y: py, vx: (px - x) * 0.006 + (Math.random() - 0.5) * 0.15, vy: -0.2 - Math.random() * 0.25, r: this.unit * (0.12 + Math.random() * 0.18), color: colors[i % colors.length], at: now, life: 900 + Math.random() * 400, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.03, shape: "shard", gravity: 2.2 });
    }
  }

  /** Khoảnh khắc lớn (phá xong lớp, hạ boss, hết giờ): tối 30% + slow-motion 300 ms + nổ hạt gold */
  bigMoment(x: number, y: number, now: number): void {
    this.dimUntil = now + 700;
    if (!this.reduce) this.slowUntil = now + 300;
    this.burst(x, y, "#FFC53D", now, 24, "coin", 1.8);
    this.burst(x, y, "#FFE08A", now, 12, "circle", 1.2);
  }

  shake(now: number, amp: number, ms = 150): void {
    if (this.simple || this.reduce) return;
    this.shakeUntil = now + Math.min(ms, 150);
    this.shakeAmp = Math.min(amp, 6);
  }

  flash(now: number, color: string, ms = 120): void {
    if (this.simple || this.reduce) return;
    this.flashUntil = now + ms;
    this.flashColor = color;
  }

  clear(): void {
    this.flyers.length = 0;
    this.floats = [];
    this.parts = [];
    this.rings = [];
    this.current = null;
    this.queue = [];
  }

  offset(now: number): { dx: number; dy: number } {
    if (now >= this.shakeUntil) return { dx: 0, dy: 0 };
    const k = (this.shakeUntil - now) / 150;
    return { dx: (Math.random() - 0.5) * 2 * this.shakeAmp * k, dy: (Math.random() - 0.5) * 2 * this.shakeAmp * k };
  }

  /** đang slow-motion (chế độ có thể làm chậm hoạt cảnh của mình) */
  slow(now: number): boolean {
    return now < this.slowUntil;
  }

  draw(c: CanvasRenderingContext2D, now: number, w: number, h: number): void {
    const dt = Math.min(48, Math.max(0, now - (this.lastT || now))) * (now < this.slowUntil ? 0.35 : 1);
    this.lastT = now;
    if (now < this.dimUntil) {
      const k = Math.min(1, (this.dimUntil - now) / 250);
      c.save();
      c.fillStyle = `rgba(5,3,15,${0.3 * k})`;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const k = (now - r.at) / 380;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      c.save();
      c.globalAlpha = 1 - k;
      c.strokeStyle = r.color;
      const rr = r.r * (0.4 + EASE.outCubic(k) * 0.9);
      if (r.kind === "pow") {
        // tia hoạt hình 10 cánh, tắt nhanh
        c.globalAlpha = Math.max(0, 1 - k * 1.6);
        c.fillStyle = r.color;
        c.beginPath();
        for (let j = 0; j < 20; j++) {
          const a = (j / 20) * Math.PI * 2;
          const rad = j % 2 ? rr * 0.45 : rr;
          if (j) c.lineTo(r.x + Math.cos(a) * rad, r.y + Math.sin(a) * rad);
          else c.moveTo(r.x + Math.cos(a) * rad, r.y + Math.sin(a) * rad);
        }
        c.closePath();
        c.fill();
      } else {
        c.lineWidth = Math.max(r.kind === "thin" ? 1.5 : 2, this.unit * (r.kind === "thin" ? 0.05 : 0.12) * (1 - k));
        c.beginPath();
        c.arc(r.x, r.y, rr, 0, Math.PI * 2);
        c.stroke();
        if (r.kind === "double") {
          c.globalAlpha = (1 - k) * 0.6;
          c.beginPath();
          c.arc(r.x, r.y, rr * 0.62, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.restore();
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      const k = (now - f.at) / f.dur;
      if (k < 0) continue;
      if (k >= 1) {
        this.flyers.splice(i, 1);
        continue;
      }
      const e = EASE.outCubic(k);
      // đường cong: bay lên rồi vào bộ đếm
      const mx = (f.x0 + f.x1) / 2;
      const my = Math.min(f.y0, f.y1) - this.unit * 2;
      const qx = (1 - e) * (1 - e) * f.x0 + 2 * (1 - e) * e * mx + e * e * f.x1;
      const qy = (1 - e) * (1 - e) * f.y0 + 2 * (1 - e) * e * my + e * e * f.y1;
      c.save();
      c.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
      const cg = c.createRadialGradient(qx - f.r * 0.3, qy - f.r * 0.3, 0, qx, qy, f.r);
      cg.addColorStop(0, "#fff6c7");
      cg.addColorStop(0.6, f.color);
      cg.addColorStop(1, "#8a5a0e");
      c.fillStyle = cg;
      c.beginPath();
      c.ellipse(qx, qy, f.r, f.r * (0.55 + 0.45 * Math.abs(Math.cos(now / 90 + i))), 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      const age = now - p.at;
      if (age > p.life) {
        this.parts.splice(i, 1);
        continue;
      }
      p.vy += this.unit * 0.0005 * p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.shape === "spark") {
        // vệt tia lửa theo vận tốc
        c.save();
        c.globalAlpha = 1 - age / p.life;
        c.strokeStyle = p.color;
        c.lineWidth = Math.max(1.2, p.r);
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 3.5, p.y - p.vy * 3.5);
        c.stroke();
        c.restore();
        continue;
      }
      c.save();
      c.globalAlpha = (1 - age / p.life) * (p.shape === "puff" ? 0.8 : 1);
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      if (p.shape === "circle") {
        c.beginPath();
        c.arc(0, 0, p.r, 0, Math.PI * 2);
        c.fill();
      } else if (p.shape === "coin") {
        c.beginPath();
        c.ellipse(0, 0, p.r * 1.2, p.r * 1.2 * Math.abs(Math.cos(p.rot * 3)) + 0.5, 0, 0, Math.PI * 2);
        c.fill();
      } else if (p.shape === "shard") {
        c.beginPath();
        c.moveTo(-p.r, -p.r * 0.4);
        c.lineTo(p.r * 0.8, -p.r * 0.7);
        c.lineTo(p.r * 0.5, p.r * 0.6);
        c.closePath();
        c.fill();
      } else if (p.shape === "puff") {
        // bụi: to dần, mờ dần
        c.beginPath();
        c.arc(0, 0, p.r * (1 + (age / p.life) * 1.6), 0, Math.PI * 2);
        c.fill();
      } else if (p.shape === "star") {
        c.beginPath();
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * Math.PI * 2;
          const rad = j % 2 ? p.r * 0.35 : p.r;
          if (j) c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        c.closePath();
        c.fill();
      } else c.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
      c.restore();
    }
    const fs = TYPE.h2(w, h);
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      const k = (now - f.at) / FLOAT_MS;
      if (k >= 1) {
        this.floats.splice(i, 1);
        continue;
      }
      c.save();
      c.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      c.font = `900 ${Math.round(fs * f.scale)}px ${DISPLAY_FONT}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const fy = f.y - EASE.outCubic(k) * 40;
      c.lineWidth = Math.max(2, fs * f.scale * 0.14);
      c.strokeStyle = "rgba(10,6,24,.75)";
      c.strokeText(f.text, f.x, fy);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, fy);
      c.restore();
    }
    this.drawAnnouncement(c, now, w, h);
    if (now < this.flashUntil) {
      c.save();
      c.globalAlpha = ((this.flashUntil - now) / 120) * 0.22;
      c.fillStyle = this.flashColor;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
  }

  private drawAnnouncement(c: CanvasRenderingContext2D, now: number, w: number, h: number): void {
    let a = this.current;
    if (a && now - a.at > IN_MS + HOLD_MS + OUT_MS) {
      a = this.current = this.queue.shift() ?? null;
      if (a) a.at = now;
    }
    if (!a) return;
    const t = now - a.at;
    let scale = 1;
    let alpha = 1;
    let lift = 0;
    if (t < IN_MS) {
      const k = t / IN_MS;
      // 0.6 → 1.08 (đỉnh out-back) → 1
      scale = this.reduce ? 1 : k < 0.7 ? 0.6 + 0.48 * EASE.outCubic(k / 0.7) : 1.08 - 0.08 * ((k - 0.7) / 0.3);
      alpha = Math.min(1, k * 1.6);
    } else if (t > IN_MS + HOLD_MS) {
      const k = (t - IN_MS - HOLD_MS) / OUT_MS;
      alpha = 1 - EASE.outCubic(k);
      lift = this.reduce ? 0 : 20 * EASE.outCubic(k);
    }
    const z = this.zone;
    // v0.9.0-rc.1: thu nhỏ (trước ≈ 15% chiều cao vùng chơi, che mục tiêu) → tối đa 8,5% và 55% cỡ tiêu đề lớn
    let size = Math.min(TYPE.display(w, h) * 0.55, z.h * 0.085);
    // ĐO CHỮ THẬT: luôn nằm gọn trong 88 % bề ngang vùng chơi (kể cả viền) — không tràn mép điện thoại
    c.font = `900 ${Math.round(size)}px ${DISPLAY_FONT}`;
    const tw = c.measureText(a.text).width * 1.12;
    if (tw > z.w * 0.88) size *= (z.w * 0.88) / tw;
    const cx = z.x + z.w / 2;
    const cy = z.y + Math.max(size * 0.7, z.h * this.anchor) - lift;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    c.scale(scale, scale);
    if (a.rays) {
      c.save();
      c.rotate((now / 1600) % (Math.PI * 2));
      c.globalAlpha = alpha * 0.3;
      c.fillStyle = a.color;
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(size * 2.4, -size * 0.16);
        c.lineTo(size * 2.4, size * 0.16);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
    c.font = `900 ${Math.round(size)}px ${DISPLAY_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    // chữ 3D: khối đùn (extrude) xuống dưới + viền tối + mặt chữ chuyển sắc có dải bóng
    const depth = Math.max(3, Math.round(size * 0.09));
    c.lineWidth = size * 0.12;
    c.strokeStyle = "rgba(11,10,31,.92)";
    for (let d = depth; d >= 1; d--) {
      c.fillStyle = shade(a.color, -0.45 - (d / depth) * 0.25);
      c.strokeText(a.text, 0, d);
      c.fillText(a.text, 0, d);
    }
    c.strokeText(a.text, 0, 0);
    const useGlow = !this.reduce && !this.simple && QUALITY_SPEC[quality()].shadow;
    if (useGlow) {
      c.shadowColor = a.color;
      c.shadowBlur = Math.min(14, size * (0.16 + a.level * 0.05));
    }
    const face = c.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
    face.addColorStop(0, shade(a.color, 0.55));
    face.addColorStop(0.48, shade(a.color, 0.15));
    face.addColorStop(0.52, a.color);
    face.addColorStop(1, shade(a.color, -0.2));
    c.fillStyle = face;
    c.fillText(a.text, 0, 0);
    c.shadowBlur = 0;
    if (a.sub) {
      c.shadowBlur = 0;
      let ss = TYPE.h2(w, h);
      c.font = `800 ${Math.round(ss)}px ${UI_FONT}`;
      const sw = c.measureText(a.sub).width + ss * 1.2;
      if (sw > z.w * 0.9) {
        ss *= (z.w * 0.9) / sw;
        c.font = `800 ${Math.round(ss)}px ${UI_FONT}`;
      }
      const tw = c.measureText(a.sub).width + ss * 1.2;
      const y = size * 0.78;
      c.fillStyle = "rgba(11,10,31,.8)";
      roundRect(c, -tw / 2, y - ss * 0.75, tw, ss * 1.5, ss * 0.75);
      c.fill();
      c.fillStyle = "#fff";
      c.fillText(a.sub, 0, y);
    }
    c.restore();
  }
}

/** Chữ vừa khung: thu nhỏ cỡ chữ, tối đa 2 dòng */
export function fitText(c: CanvasRenderingContext2D, text: string, maxW: number, maxH: number, weight = 900, family = UI_FONT): { lines: string[]; size: number } {
  let size = Math.max(10, Math.floor(maxH));
  const words = text.split(" ");
  for (; size >= 10; size -= 2) {
    c.font = `${weight} ${size}px ${family}`;
    if (c.measureText(text).width <= maxW) return { lines: [text], size };
    if (words.length > 1 && size * 2.1 <= maxH * 1.15) {
      let best: string[] | null = null;
      let bw = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(" ");
        const b = words.slice(i).join(" ");
        const m = Math.max(c.measureText(a).width, c.measureText(b).width);
        if (m < bw) {
          bw = m;
          best = [a, b];
        }
      }
      if (best && bw <= maxW) return { lines: best, size };
    }
  }
  return { lines: [text], size: 10 };
}

/** Bọc chữ tối đa 2 dòng ở MỘT cỡ cố định (gạch: mọi viên cùng cỡ); quá dài thì "…" — không bao giờ tràn */
export function wrapAt(c: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = 800, family = UI_FONT): { lines: string[]; size: number } {
  c.font = `${weight} ${size}px ${family}`;
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    const t = cur ? `${cur} ${w}` : w;
    if (c.measureText(t).width <= maxW || !cur) cur = t;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) {
    lines.length = 2;
    lines[1] = `${lines[1]}…`;
  }
  return {
    lines: lines.map((l) => {
      let s = l;
      while (c.measureText(s).width > maxW && s.length > 2) s = `${s.slice(0, -2)}…`;
      return s;
    }),
    size,
  };
}

export function drawLines(c: CanvasRenderingContext2D, f: { lines: string[]; size: number }, x: number, y: number, color: string, stroke = "rgba(20,6,50,.85)", weight = 900): void {
  c.save();
  c.font = `${weight} ${f.size}px ${UI_FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = Math.max(2, f.size * 0.16);
  c.strokeStyle = stroke;
  const lh = f.size * 1.08;
  const y0 = y - ((f.lines.length - 1) * lh) / 2;
  f.lines.forEach((l, i) => {
    if (stroke !== "none") c.strokeText(l, x, y0 + i * lh);
    c.fillStyle = color;
    c.fillText(l, x, y0 + i * lh);
  });
  c.restore();
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
