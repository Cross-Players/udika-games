/**
 * MẶT SƯNG & BẦM TÍM (Né găng lò xo) — lớp phủ lên mặt người chơi, TÍCH LUỸ suốt ván:
 * bị găng trúng càng nhiều → mặt càng phồng to, má bên bị đấm sưng vù, thâm tím, mắt gấu trúc, u trán, môi sưng, băng cá nhân.
 *
 *  • Camera: phóng to chính vùng mặt trong khung camera (mép mờ dần, không viền cứng) + các "u" cục bộ (má, trán, môi),
 *    rồi tô vết bầm bằng chế độ trộn multiply để giữ vân da thật.
 *  • Chuột / cảm ứng: chỉ tô vết bầm + băng lên nhân vật (nhân vật tự to dần theo `swell()`).
 *  • Riêng tư: chỉ xử lý khung hình ngay trên máy, không lưu, không gửi. Không có trạng thái gì ngoài số lần trúng.
 *  • Bản Trẻ em: màu dịu (hồng/tím nhạt), không mắt thâm đen, băng cá nhân nhiều màu.
 */

export interface HeadPos {
  x: number;
  y: number;
  r: number;
}

export interface CoverInfo {
  s: number;
  ox: number;
  oy: number;
  vw: number;
  vh: number;
}

/** số lần trúng để đạt mức sưng tối đa */
const FULL_TOTAL = 10;
const FULL_SIDE = 5;
/** nhịp "phồng" ngay khi trúng (ms) */
const POP_MS = 450;
/** vết mới đỏ tươi rồi chuyển tím trong khoảng này (ms) */
const FRESH_MS = 1400;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
/** dễ thấy ngay từ vài cú đầu, chậm dần về sau */
function easeOut(x: number): number {
  const k = clamp01(x);
  return 1 - (1 - k) * (1 - k);
}

function makeCanvas(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  return document.createElement("canvas");
}

export class FaceDamage {
  /** số lần trúng theo bên (-1 = má trái màn hình, 1 = má phải) */
  L = 0;
  R = 0;
  private atL = -1e9;
  private atR = -1e9;
  private lastAt = -1e9;
  private a: HTMLCanvasElement | null = null;
  private b: HTMLCanvasElement | null = null;

  reset(): void {
    this.L = 0;
    this.R = 0;
    this.atL = this.atR = this.lastAt = -1e9;
  }

  hit(side: -1 | 1, now: number): void {
    if (side < 0) {
      this.L++;
      this.atL = now;
    } else {
      this.R++;
      this.atR = now;
    }
    this.lastAt = now;
  }

  get total(): number {
    return this.L + this.R;
  }

  /** mức sưng toàn mặt 0..1 */
  swell(): number {
    return easeOut(this.total / FULL_TOTAL);
  }

  private side(side: -1 | 1): number {
    return easeOut((side < 0 ? this.L : this.R) / FULL_SIDE);
  }

  /** nhịp phồng tắt dần sau mỗi cú trúng (0..1) */
  private pop(now: number, reduce: boolean): number {
    const age = now - this.lastAt;
    if (reduce || age < 0 || age > POP_MS) return 0;
    return Math.sin((age / POP_MS) * Math.PI) * Math.exp(-age / 260);
  }

  /** hình học khuôn mặt từ tâm mũi + bán kính đầu */
  private geo(h: HeadPos) {
    const r = h.r;
    return {
      fx: h.x,
      fy: h.y - r * 0.12,
      rx: r * 0.92,
      ry: r * 1.2,
      cheek: (s: -1 | 1) => ({ x: h.x + s * r * 0.56, y: h.y + r * 0.08 }),
      eye: (s: -1 | 1) => ({ x: h.x + s * r * 0.36, y: h.y - r * 0.36 }),
      brow: { x: h.x - r * 0.18, y: h.y - r * 0.82 },
      lip: { x: h.x, y: h.y + r * 0.55 },
    };
  }

  /**
   * Phóng to vùng mặt trong khung camera. Gọi NGAY SAU khi vẽ video phủ màn hình (cùng phép cover + lật gương).
   */
  drawCamera(c: CanvasRenderingContext2D, v: HTMLVideoElement, cv: CoverInfo, h: HeadPos, w: number, now: number, reduce: boolean): void {
    const sw = this.swell();
    const pop = this.pop(now, reduce);
    if (sw <= 0 && pop <= 0) return;
    this.a ??= makeCanvas();
    this.b ??= makeCanvas();
    const A = this.a;
    const B = this.b;
    if (!A || !B) return;
    const ga = A.getContext("2d");
    const gb = B.getContext("2d");
    if (!ga || !gb) return;

    const g = this.geo(h);
    const S = 1 + 0.2 * sw + 0.07 * pop;
    // khung làm việc bao quanh mặt (đủ rộng cho mặt đã phồng)
    const bw = g.rx * 3;
    const bh = g.ry * 2.8;
    const bx0 = g.fx - bw / 2;
    const by0 = g.fy - bh / 2;
    // Giới hạn vùng đệm ≤ 320 px (đủ mịn cho viền mờ) và cấp phát canvas theo bậc 64 px (chỉ nới, không co giữa ván)
    // → tránh gán lại A.width/B.width mỗi khung khi h.r dao động (gây cấp phát lại 2 IOSurface liên tục trên iOS WebKit).
    const q = Math.min(1.5, 320 / Math.max(1, bw));
    const W = Math.max(1, Math.round(bw * q));
    const H = Math.max(1, Math.round(bh * q));
    const capW = Math.ceil(W / 64) * 64;
    const capH = Math.ceil(H / 64) * 64;
    if (A.width < capW || A.height < capH) {
      A.width = B.width = Math.max(A.width, capW);
      A.height = B.height = Math.max(A.height, capH);
    }
    // 1) cả khuôn mặt phóng to quanh tâm mặt (gói trong vùng 0..W × 0..H của canvas đệm)
    ga.setTransform(1, 0, 0, 1, 0, 0);
    ga.globalCompositeOperation = "source-over";
    ga.clearRect(0, 0, A.width, A.height);
    ga.save();
    ga.beginPath();
    ga.rect(0, 0, W, H);
    ga.clip();
    ga.setTransform(q, 0, 0, q, -bx0 * q, -by0 * q);
    ga.translate(g.fx, g.fy);
    ga.scale(S, S * (1 + 0.04 * sw));
    ga.translate(-g.fx, -g.fy);
    ga.translate(w, 0);
    ga.scale(-1, 1);
    ga.drawImage(v, w - cv.ox - cv.vw * cv.s, cv.oy, cv.vw * cv.s, cv.vh * cv.s);
    ga.restore();

    // 2) các "u" cục bộ — toạ độ màn hình → toạ độ khung làm việc (đã phóng S quanh tâm mặt)
    const toA = (p: { x: number; y: number }) => ({ x: (g.fx + (p.x - g.fx) * S - bx0) * q, y: (g.fy + (p.y - g.fy) * S - by0) * q });
    const bulge = (p: { x: number; y: number }, R: number, k: number) => {
      if (k <= 1.005) return;
      const pa = toA(p);
      const Rq = R * S * q;
      gb.setTransform(1, 0, 0, 1, 0, 0);
      gb.globalCompositeOperation = "source-over";
      gb.clearRect(0, 0, B.width, B.height);
      gb.translate(pa.x, pa.y);
      gb.scale(k, k);
      gb.translate(-pa.x, -pa.y);
      gb.drawImage(A, 0, 0, W, H, 0, 0, W, H);
      gb.setTransform(1, 0, 0, 1, 0, 0);
      gb.globalCompositeOperation = "destination-in";
      const m = gb.createRadialGradient(pa.x, pa.y, 0, pa.x, pa.y, Rq);
      m.addColorStop(0, "rgba(0,0,0,1)");
      m.addColorStop(0.55, "rgba(0,0,0,0.9)");
      m.addColorStop(1, "rgba(0,0,0,0)");
      gb.fillStyle = m;
      gb.fillRect(0, 0, W, H);
      gb.globalCompositeOperation = "source-over";
      ga.drawImage(B, 0, 0, W, H, 0, 0, W, H);
    };
    for (const s of [-1, 1] as const) {
      const k = this.side(s);
      const fresh = s < 0 ? now - this.atL : now - this.atR;
      const kick = !reduce && fresh >= 0 && fresh < POP_MS ? Math.sin((fresh / POP_MS) * Math.PI) * 0.12 : 0;
      bulge(g.cheek(s), h.r * (0.42 + 0.15 * k), 1 + 0.3 * k + kick);
    }
    if (this.total >= 6) bulge(g.brow, h.r * 0.32, 1 + 0.35 * clamp01((this.total - 5) / 4));
    if (this.total >= 8) bulge(g.lip, h.r * 0.3, 1 + 0.28 * clamp01((this.total - 7) / 4));

    // 3) viền mờ hình bầu dục → không lộ khung vuông, mặt phồng hoà vào nền thật
    ga.globalCompositeOperation = "destination-in";
    ga.setTransform(q, 0, 0, q, -bx0 * q, -by0 * q);
    ga.translate(g.fx, g.fy);
    ga.scale(1, g.ry / g.rx);
    const R = g.rx * S * 1.12;
    const m = ga.createRadialGradient(0, 0, 0, 0, 0, R);
    m.addColorStop(0, "rgba(0,0,0,1)");
    m.addColorStop(0.72, "rgba(0,0,0,1)");
    m.addColorStop(1, "rgba(0,0,0,0)");
    ga.fillStyle = m;
    ga.fillRect(-R, -R, R * 2, R * 2);
    ga.setTransform(1, 0, 0, 1, 0, 0);
    ga.globalCompositeOperation = "source-over";
    c.drawImage(A, 0, 0, W, H, bx0, by0, bw, bh);
  }

  /** Vết bầm, mắt thâm, u trán, băng cá nhân — vẽ SAU mặt (camera hoặc nhân vật). */
  drawMarks(c: CanvasRenderingContext2D, h: HeadPos, now: number, kids: boolean): void {
    if (!this.total) return;
    const g = this.geo(h);
    const S = 1 + 0.2 * this.swell();
    const at = (p: { x: number; y: number }) => ({ x: g.fx + (p.x - g.fx) * S, y: g.fy + (p.y - g.fy) * S });
    const r = h.r * S;
    c.save();
    c.globalCompositeOperation = "multiply";
    const spot = (p: { x: number; y: number }, rad: number, rgb: [number, number, number], a: number, sx = 1, sy = 1) => {
      if (a <= 0.01) return;
      c.save();
      c.translate(p.x, p.y);
      c.scale(sx, sy);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, rad);
      gr.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
      gr.addColorStop(0.5, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.7})`);
      gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      c.fillStyle = gr;
      c.beginPath();
      c.arc(0, 0, rad, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    // màu: vết mới đỏ → bầm tím → tím xanh khi nặng
    const fresh: [number, number, number] = kids ? [255, 120, 150] : [220, 40, 60];
    const purple: [number, number, number] = kids ? [190, 130, 220] : [110, 40, 120];
    const deep: [number, number, number] = kids ? [160, 120, 230] : [60, 30, 110];
    const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
    ];
    for (const s of [-1, 1] as const) {
      const n = s < 0 ? this.L : this.R;
      if (!n) continue;
      const k = this.side(s);
      const age = now - (s < 0 ? this.atL : this.atR);
      const f = clamp01(age / FRESH_MS);
      const col = mix(mix(fresh, purple, f), deep, clamp01((n - 2) / 4));
      const p = at(g.cheek(s));
      spot(p, r * (0.32 + 0.2 * k), col, (kids ? 0.35 : 0.45) + 0.4 * k, 1.1, 0.9);
      // vết lấm tấm phụ (bầm loang) — vị trí cố định theo số thứ tự cú trúng
      for (let i = 1; i < Math.min(n, 5); i++) {
        const ang = i * 2.4 + (s < 0 ? 0 : 1.3);
        const d = r * 0.18 * (0.6 + (i % 3) * 0.3);
        spot({ x: p.x + Math.cos(ang) * d, y: p.y + Math.sin(ang) * d * 0.8 }, r * 0.12, deep, kids ? 0.2 : 0.35);
      }
      // mắt thâm (mắt gấu trúc) từ cú thứ 3 bên đó — bản Trẻ em chỉ ửng nhẹ
      if (n >= 3) {
        const e = at(g.eye(s));
        const ek = clamp01((n - 2) / 3);
        spot({ x: e.x, y: e.y + r * 0.05 }, r * (0.2 + 0.06 * ek), kids ? purple : deep, (kids ? 0.25 : 0.5) + 0.35 * ek, 1.25, 0.95);
      }
    }
    // u trán: ửng đỏ tím phía trên
    if (this.total >= 6) {
      const k = clamp01((this.total - 5) / 4);
      spot(at(g.brow), r * (0.2 + 0.08 * k), mix(fresh, purple, 0.5), 0.4 + 0.3 * k);
    }
    // môi sưng: đỏ sẫm
    if (this.total >= 8) spot(at(g.lip), r * 0.2, kids ? fresh : [150, 20, 40], 0.35);
    c.restore();

    // điểm bóng trên u trán (cục u nhô lên)
    if (this.total >= 6) {
      const b = at(g.brow);
      const k = clamp01((this.total - 5) / 4);
      c.save();
      c.globalAlpha = 0.35 + 0.25 * k;
      const hl = c.createRadialGradient(b.x - r * 0.05, b.y - r * 0.07, 0, b.x - r * 0.05, b.y - r * 0.07, r * 0.12);
      hl.addColorStop(0, "rgba(255,255,255,0.9)");
      hl.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = hl;
      c.beginPath();
      c.arc(b.x - r * 0.05, b.y - r * 0.07, r * 0.12, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    // băng cá nhân chéo: bản Người lớn từ cú thứ 10, Trẻ em từ cú thứ 4 (nhiều màu)
    const bandFrom = kids ? 4 : 10;
    if (this.total >= bandFrom) {
      const worse: -1 | 1 = this.L >= this.R ? -1 : 1;
      const cp = at(g.cheek(worse));
      this.bandage(c, cp.x + worse * r * 0.08, cp.y - r * 0.12, r * 0.42, worse * 0.6, kids ? "#ffd1e8" : "#f2c9a0");
      if (this.total >= bandFrom + 4) {
        const b = at(g.brow);
        this.bandage(c, b.x + r * 0.05, b.y, r * 0.36, -0.35, kids ? "#c9f2ff" : "#f2c9a0");
      }
    }
  }

  private bandage(c: CanvasRenderingContext2D, x: number, y: number, len: number, rot: number, col: string): void {
    const wd = len * 0.32;
    c.save();
    c.translate(x, y);
    for (const a of [rot, rot + Math.PI / 2]) {
      c.save();
      c.rotate(a);
      c.fillStyle = col;
      c.strokeStyle = "rgba(120,80,50,0.55)";
      c.lineWidth = Math.max(1, len * 0.03);
      c.beginPath();
      c.roundRect(-len / 2, -wd / 2, len, wd, wd / 2);
      c.fill();
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.55)";
      c.fillRect(-wd * 0.55, -wd * 0.38, wd * 1.1, wd * 0.76);
      c.fillStyle = "rgba(120,80,50,0.35)";
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        c.beginPath();
        c.arc(i * len * 0.16, 0, wd * 0.06, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }
}
