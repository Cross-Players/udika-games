import { STAGE, type Tone } from "../ui/tokens";
import { liveScene, paintScene } from "./scenes";
import { MAX_DPR, quality } from "../render/quality";

/**
 * NỀN SÂN KHẤU dùng chung mọi game (chỉ đổi màu theo game): gradient tối, 2–3 luồng spotlight quét chậm,
 * hạt bụi sáng bay nhẹ, vignette, sàn phối cảnh có ánh phản chiếu. Độ sáng tối đa ~20% — không làm rối vùng chơi.
 * Phần tĩnh (gradient, sàn, vignette) vẽ MỘT lần vào canvas đệm; mỗi khung chỉ vẽ spotlight + bụi (rẻ).
 */
interface Dust {
  x: number;
  y: number;
  r: number;
  s: number;
  p: number;
}

export class DarkStageBackdrop {
  private cache: HTMLCanvasElement | null = null;
  private key = "";
  private dust: Dust[] = [];
  image: CanvasImageSource | null = null;
  /** logo doanh nghiệp phát sáng trên sàn LED (bản Người lớn) */
  logo: CanvasImageSource | null = null;
  reduce = false;
  /** không gian riêng của trò (scenes.ts) — "" = sân khấu chung */
  scene = "";

  draw(c: CanvasRenderingContext2D, w: number, h: number, tone: Tone, floorY: number, now: number): void {
    const dpr = typeof devicePixelRatio === "number" ? Math.min(MAX_DPR, devicePixelRatio) : 1;
    const key = `${w}x${h}|${tone.base}|${floorY}|${this.image ? 1 : 0}|${this.logo ? 1 : 0}|${this.scene}`;
    if (key !== this.key || !this.cache) {
      this.key = key;
      const cv = this.cache ?? document.createElement("canvas");
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      const g = cv.getContext("2d");
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.paintStatic(g, w, h, tone, floorY);
      }
      this.cache = cv;
      this.dust = Array.from({ length: 28 }, () => ({ x: Math.random(), y: Math.random() * 0.85, r: 0.6 + Math.random() * 1.8, s: 0.004 + Math.random() * 0.01, p: Math.random() * 6 }));
    }
    c.drawImage(this.cache, 0, 0, w, h);
    // spotlight quét chậm (2–3 luồng), độ sáng thấp
    c.save();
    c.globalCompositeOperation = "lighter";
    const beams = 3;
    for (let i = 0; i < beams; i++) {
      const base = (i + 0.5) / beams;
      const sway = this.reduce ? 0 : Math.sin(now / (5200 + i * 900) + i * 2.1) * 0.14;
      const topX = w * (base + sway * 0.3);
      const botX = w * (base + sway);
      const grd = c.createLinearGradient(topX, 0, botX, floorY);
      grd.addColorStop(0, `${tone.light}2e`);
      grd.addColorStop(1, `${tone.light}00`);
      c.fillStyle = grd;
      c.beginPath();
      c.moveTo(topX - w * 0.015, 0);
      c.lineTo(topX + w * 0.015, 0);
      c.lineTo(botX + w * 0.12, floorY);
      c.lineTo(botX - w * 0.12, floorY);
      c.closePath();
      c.fill();
    }
    // bụi sáng
    if (!this.reduce) {
      for (const d of this.dust) {
        d.y -= d.s * 0.016;
        if (d.y < 0) d.y = 0.85;
        const x = (d.x + Math.sin(now / 2400 + d.p) * 0.01) * w;
        c.globalAlpha = 0.25 + 0.2 * Math.sin(now / 900 + d.p);
        c.fillStyle = STAGE.goldLight;
        c.beginPath();
        c.arc(x, d.y * h, d.r, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
    // phần động trang trí: tắt ở mức đồ hoạ Thấp (giảm trang trí trước, không đụng tới camera / gameplay)
    if (this.scene && quality() !== "low") liveScene(c, w, h, floorY, this.scene, now, this.reduce);
  }

  private paintStatic(g: CanvasRenderingContext2D, w: number, h: number, tone: Tone, floorY: number): void {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, STAGE.top);
    bg.addColorStop(1, STAGE.bottom);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // ánh màu game rất nhẹ ở giữa (≤ 20% độ sáng)
    const glow = g.createRadialGradient(w / 2, floorY * 0.6, 10, w / 2, floorY * 0.6, Math.max(w, h) * 0.6);
    glow.addColorStop(0, `${tone.base}33`);
    glow.addColorStop(1, `${tone.base}00`);
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    if (this.image) {
      // ảnh nền của doanh nghiệp: phủ mờ để không rối vùng chơi
      const iw = (this.image as HTMLImageElement).width || w;
      const ih = (this.image as HTMLImageElement).height || h;
      const s = Math.max(w / iw, h / ih);
      g.globalAlpha = 0.22;
      g.drawImage(this.image, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
      g.globalAlpha = 1;
    }
    // sàn sân khấu phối cảnh
    const fg = g.createLinearGradient(0, floorY, 0, h);
    fg.addColorStop(0, `${tone.dark}aa`);
    fg.addColorStop(1, "#05040f");
    g.fillStyle = fg;
    g.beginPath();
    g.moveTo(w * 0.08, floorY);
    g.lineTo(w * 0.92, floorY);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.closePath();
    g.fill();
    // vạch phối cảnh + mép sàn phát sáng
    g.strokeStyle = `${tone.light}22`;
    g.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      g.beginPath();
      g.moveTo(w / 2 + i * w * 0.07, floorY);
      g.lineTo(w / 2 + i * w * 0.16, h);
      g.stroke();
    }
    for (let k = 1; k < 4; k++) {
      const y = floorY + (h - floorY) * Math.pow(k / 4, 1.6);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    const edge = g.createLinearGradient(0, floorY - 2, 0, floorY + 6);
    edge.addColorStop(0, `${tone.light}00`);
    edge.addColorStop(0.5, `${tone.light}88`);
    edge.addColorStop(1, `${tone.light}00`);
    g.fillStyle = edge;
    g.fillRect(w * 0.08, floorY - 2, w * 0.84, 8);
    if (this.scene) paintScene(g, w, h, floorY, this.scene, tone);
    if (this.logo) {
      // LOGO DOANH NGHIỆP: màn ngang → tấm kính góc trên-trái (dưới hàng điểm); màn dọc → giữa sàn LED
      const iw = (this.logo as HTMLImageElement).naturalWidth || (this.logo as HTMLImageElement).width || 1;
      const ih = (this.logo as HTMLImageElement).naturalHeight || (this.logo as HTMLImageElement).height || 1;
      const landscape = w > h;
      const maxH = landscape ? Math.max(40, h * 0.075) : (h - floorY) * 0.55;
      const maxW = landscape ? w * 0.14 : w * 0.4;
      const k = Math.min(maxH / ih, maxW / iw);
      const lw = iw * k;
      const lh = ih * k;
      const lx = landscape ? Math.max(16, w * 0.012) + lh * 0.25 : w / 2 - lw / 2;
      const ly = landscape ? Math.max(62, h * 0.065) : floorY + (h - floorY - lh) * 0.45;
      if (lh > 8) {
        g.save();
        if (landscape) {
          const pad = lh * 0.25;
          g.beginPath();
          g.roundRect(lx - pad, ly - pad, lw + pad * 2, lh + pad * 2, pad * 1.2);
          g.fillStyle = "rgba(255,255,255,.07)";
          g.fill();
          g.lineWidth = 1.5;
          g.strokeStyle = `${tone.light}55`;
          g.stroke();
        }
        g.shadowColor = tone.light;
        g.shadowBlur = lh * 0.2;
        g.drawImage(this.logo, lx, ly, lw, lh);
        g.restore();
      }
    }
    // vignette 4 góc
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,.62)");
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  }
}
