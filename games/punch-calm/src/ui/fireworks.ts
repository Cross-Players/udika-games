// Pháo hoa ăn mừng kỷ lục mới — vẽ bằng canvas, tự dừng sau vài giây.
import { MAX_DPR } from "../render/quality";

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const COLORS = ["#f59e0b", "#facc15", "#f472b6", "#38bdf8", "#a78bfa", "#4ade80", "#fb7185"];

export class Fireworks {
  private readonly ctx: CanvasRenderingContext2D | null;
  private sparks: Spark[] = [];
  private raf = 0;
  private until = 0;
  private nextBurst = 0;
  private last = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
    this.tick = this.tick.bind(this);
  }

  /** Bắn pháo hoa trong durationMs */
  start(durationMs = 5000): void {
    if (!this.ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.round(innerWidth * dpr);
    this.canvas.height = Math.round(innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = performance.now();
    this.until = now + durationMs;
    this.nextBurst = now;
    this.last = now;
    this.sparks = [];
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.sparks = [];
    this.ctx?.clearRect(0, 0, innerWidth, innerHeight);
  }

  private burst(): void {
    const x = innerWidth * (0.15 + Math.random() * 0.7);
    const y = innerHeight * (0.12 + Math.random() * 0.4);
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const n = 60 + Math.floor(Math.random() * 30);
    const speed = 2.5 + Math.random() * 2.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = speed * (0.6 + Math.random() * 0.4);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color });
    }
  }

  private tick(now: number): void {
    const ctx = this.ctx!;
    const k = Math.min(3, (now - this.last) / 16.7); // chuẩn hoá theo 60fps
    this.last = now;
    if (now < this.until && now >= this.nextBurst) {
      this.burst();
      this.nextBurst = now + 280 + Math.random() * 420;
    }
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = "lighter";
    for (const s of this.sparks) {
      s.vy += 0.06 * k;
      s.vx *= 0.985;
      s.vy *= 0.985;
      s.x += s.vx * k;
      s.y += s.vy * k;
      s.life -= 0.012 * k;
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    this.sparks = this.sparks.filter((s) => s.life > 0);
    if (now < this.until || this.sparks.length) this.raf = requestAnimationFrame(this.tick);
    else this.raf = 0;
  }
}
