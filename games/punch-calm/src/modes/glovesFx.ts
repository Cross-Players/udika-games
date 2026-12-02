/**
 * GĂNG BOXING LÒ XO — vẽ bằng Canvas 2D (không ảnh, không thư viện, không dùng hình thương hiệu khác):
 * hộp quà 3D ở hai góc dưới, lò xo kim loại dãn/nén theo khoảng cách, găng bóng có cổ găng + đường may.
 */
import { maxDpr } from "../perf/runtime";
import { dark, light, printOn, softShadow, starPath } from "../art/party";

type C = CanvasRenderingContext2D;

interface CachedSprite {
  cv: HTMLCanvasElement;
  lw: number;
  lh: number;
  ax: number;
  ay: number;
}
const giftBoxCache = new Map<string, CachedSprite>();
const gloveCache = new Map<string, CachedSprite>();
const GLOVE_BASE = 72;

/** Hộp quà 3D: mặt trên + mặt trước sọc + ngôi sao + nhãn. (x = tâm, y = mép dưới). Vẽ sẵn vào canvas đệm → bỏ clip/gradient mỗi khung. */
export function drawGiftBox(c: C, x: number, y: number, B: number, col: string, label: string, shake: number, now: number): { mouthX: number; mouthY: number } {
  const sx = shake ? Math.sin(now / 22) * shake : 0;
  const h = B * 0.72;
  const d = B * 0.26;
  const mouthX = x + sx;
  const mouthY = y - h - d * 0.5;
  if (typeof document === "undefined") return { mouthX, mouthY };
  const dpr = maxDpr();
  const qB = Math.max(24, Math.round(B));
  const key = `${qB}|${col}|${label}|${dpr}`;
  let spr = giftBoxCache.get(key);
  if (!spr) {
    if (giftBoxCache.size > 24) giftBoxCache.clear();
    const bw = qB;
    const bh = qB * 0.72;
    const bd = qB * 0.26;
    const ax = Math.ceil(qB * 0.76);
    const ay = Math.ceil(qB * 1.06);
    const lw = ax * 2;
    const lh = ay + Math.ceil(qB * 0.18);
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(lw * dpr));
    cv.height = Math.max(1, Math.round(lh * dpr));
    const g = cv.getContext("2d")!;
    g.scale(dpr, dpr);
    const left = ax - bw / 2;
    const top = ay - bh;
    softShadow(g, ax, ay + qB * 0.02, bw * 0.7, qB * 0.1, 0.35);
    // mặt trước
    g.beginPath();
    g.roundRect(left, top, bw, bh, [0, 0, qB * 0.12, qB * 0.12]);
    const fg = g.createLinearGradient(left, 0, left + bw, 0);
    fg.addColorStop(0, dark(col, 0.2));
    fg.addColorStop(0.45, light(col, 0.15));
    fg.addColorStop(1, dark(col, 0.35));
    g.fillStyle = fg;
    g.fill();
    // sọc chéo
    g.save();
    g.beginPath();
    g.roundRect(left, top, bw, bh, [0, 0, qB * 0.12, qB * 0.12]);
    g.clip();
    g.fillStyle = "rgba(255,255,255,.18)";
    for (let i = -4; i < 8; i++) {
      g.beginPath();
      g.moveTo(left + i * qB * 0.2, top + bh);
      g.lineTo(left + i * qB * 0.2 + qB * 0.1, top + bh);
      g.lineTo(left + i * qB * 0.2 + qB * 0.1 + bh * 0.6, top);
      g.lineTo(left + i * qB * 0.2 + bh * 0.6, top);
      g.fill();
    }
    g.restore();
    // mặt trên (miệng hộp mở)
    g.beginPath();
    g.moveTo(left, top);
    g.lineTo(left + bw, top);
    g.lineTo(left + bw - qB * 0.08, top - bd);
    g.lineTo(left + qB * 0.08, top - bd);
    g.closePath();
    g.fillStyle = light(col, 0.4);
    g.fill();
    g.beginPath();
    g.ellipse(ax, top - bd * 0.5, bw * 0.32, bd * 0.34, 0, 0, Math.PI * 2);
    g.fillStyle = "#2a0a40";
    g.fill();
    // viền vàng mép miệng
    g.fillStyle = "#ffd23a";
    g.fillRect(left, top - qB * 0.02, bw, qB * 0.05);
    // ngôi sao phía trước
    g.save();
    g.translate(ax, top + bh * 0.38);
    starPath(g, qB * 0.17);
    const sg = g.createRadialGradient(-qB * 0.05, -qB * 0.05, 1, 0, 0, qB * 0.17);
    sg.addColorStop(0, "#fffbd0");
    sg.addColorStop(1, "#ffb300");
    g.fillStyle = sg;
    g.fill();
    g.lineWidth = qB * 0.025;
    g.strokeStyle = "#fff";
    g.stroke();
    g.restore();
    if (label) printOn(g, label, ax, top + bh * 0.78, bw * 0.9, bh * 0.36, { fill: "#ffffff", stroke: dark(col, 0.5), maxPx: Math.max(12, qB * 0.16), minPx: 9, maxLines: 2 });
    spr = { cv, lw, lh, ax, ay };
    giftBoxCache.set(key, spr);
  }
  const sc = B / qB;
  c.drawImage(spr.cv, x + sx - spr.ax * sc, y - spr.ay * sc, spr.lw * sc, spr.lh * sc);
  return { mouthX, mouthY };
}

const SPRING_COILS = 14;
const SPRING_N = SPRING_COILS * 6;
const springX = new Float32Array(SPRING_N + 1);
const springY = new Float32Array(SPRING_N + 1);
const springFront = new Uint8Array(SPRING_N + 1);

/** Lò xo kim loại 3D (xoắn ốc liền mạch) từ (ax,ay) tới (bx,by): 14 vòng cố định — giãn ra thì thưa, nén lại thì dày.
 *  Đoạn phía sau vẽ tối (khuất), đoạn phía trước sáng + vệt phản quang → cảm giác chiều sâu kim loại. */
export function drawSpring(c: C, ax: number, ay: number, bx: number, by: number, width: number): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const step = len / SPRING_COILS;
  const ry = width;
  const amp = Math.min(step * 0.35, ry * 0.4);
  const lw = Math.max(2.5, width * 0.24);
  for (let i = 0; i <= SPRING_N; i++) {
    const t = i / SPRING_N;
    const th = t * SPRING_COILS * Math.PI * 2;
    const s = Math.sin(th);
    springX[i] = t * len + s * amp;
    springY[i] = Math.cos(th) * ry;
    springFront[i] = s > 0 ? 1 : 0;
  }
  c.save();
  c.translate(ax, ay);
  c.rotate(Math.atan2(dy, dx));
  c.lineCap = "round";
  const pass = (front: number) => {
    c.beginPath();
    for (let i = 1; i <= SPRING_N; i++) {
      if (springFront[i] !== front) continue;
      c.moveTo(springX[i - 1], springY[i - 1]);
      c.lineTo(springX[i], springY[i]);
    }
    c.strokeStyle = front ? "#56607a" : "#2f3646";
    c.lineWidth = lw * 1.4;
    c.stroke();
    c.strokeStyle = front ? "#eef2f8" : "#8a95aa";
    c.lineWidth = lw;
    c.stroke();
    if (front) {
      c.strokeStyle = "rgba(255,255,255,.95)";
      c.lineWidth = lw * 0.3;
      c.stroke();
    }
  };
  pass(0);
  pass(1);
  c.restore();
}

/** Găng 3D (nhìn từ phía trước, nắm đấm hướng theo `angle`); G = bán kính nắm tay. Vẽ sẵn 1 lần theo màu/bên. */
export function drawGlove(c: C, x: number, y: number, G: number, angle: number, col: string, side: -1 | 1): void {
  if (typeof document === "undefined" || !(G > 0)) return;
  const dpr = maxDpr();
  const key = `${col}|${side}|${dpr}`;
  let spr = gloveCache.get(key);
  if (!spr) {
    if (gloveCache.size > 24) gloveCache.clear();
    const R = GLOVE_BASE;
    const ax = Math.ceil(R * 1.38);
    const ay = Math.ceil(R * 1.15);
    const lw = ax * 2;
    const lh = ay + Math.ceil(R * 1.65);
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(lw * dpr));
    cv.height = Math.max(1, Math.round(lh * dpr));
    const g = cv.getContext("2d")!;
    g.scale(dpr, dpr);
    g.translate(ax, ay);
    // cổ găng (cuff)
    g.beginPath();
    g.roundRect(-R * 0.62, R * 0.55, R * 1.24, R * 0.95, R * 0.18);
    const cg = g.createLinearGradient(-R * 0.62, 0, R * 0.62, 0);
    cg.addColorStop(0, dark(col, 0.35));
    cg.addColorStop(0.4, light(col, 0.15));
    cg.addColorStop(1, dark(col, 0.4));
    g.fillStyle = cg;
    g.fill();
    g.fillStyle = "#f4f7fb";
    g.fillRect(-R * 0.62, R * 0.62, R * 1.24, R * 0.2);
    // đường may
    g.strokeStyle = "rgba(255,255,255,.65)";
    g.lineWidth = Math.max(1, R * 0.03);
    g.setLineDash([R * 0.08, R * 0.06]);
    g.beginPath();
    g.moveTo(-R * 0.55, R * 1.05);
    g.lineTo(R * 0.55, R * 1.05);
    g.stroke();
    g.setLineDash([]);
    // nắm tay
    g.beginPath();
    g.ellipse(0, 0, R, R * 0.95, 0, 0, Math.PI * 2);
    const fg = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R * 1.05);
    fg.addColorStop(0, light(col, 0.55));
    fg.addColorStop(0.45, col);
    fg.addColorStop(1, dark(col, 0.45));
    g.fillStyle = fg;
    g.fill();
    // ngón cái
    g.beginPath();
    g.ellipse(side * R * 0.78, R * 0.2, R * 0.32, R * 0.5, side * -0.35, 0, Math.PI * 2);
    const tg = g.createRadialGradient(side * R * 0.7, 0, 1, side * R * 0.78, R * 0.2, R * 0.5);
    tg.addColorStop(0, light(col, 0.35));
    tg.addColorStop(1, dark(col, 0.35));
    g.fillStyle = tg;
    g.fill();
    // khe ngón (đường gấp)
    g.strokeStyle = dark(col, 0.45);
    g.lineWidth = Math.max(1.5, R * 0.05);
    g.beginPath();
    g.moveTo(-R * 0.55, -R * 0.05);
    g.quadraticCurveTo(0, R * 0.12, R * 0.5, -R * 0.05);
    g.stroke();
    // ánh viền + phản quang
    g.save();
    g.beginPath();
    g.ellipse(0, 0, R, R * 0.95, 0, 0, Math.PI * 2);
    g.clip();
    const rim = g.createLinearGradient(R * 0.3, 0, R, 0);
    rim.addColorStop(0, "rgba(255,255,255,0)");
    rim.addColorStop(1, "rgba(255,255,255,.4)");
    g.fillStyle = rim;
    g.fillRect(0, -R, R, R * 2);
    g.restore();
    g.fillStyle = "rgba(255,255,255,.8)";
    g.beginPath();
    g.ellipse(-R * 0.38, -R * 0.5, R * 0.3, R * 0.13, -0.6, 0, Math.PI * 2);
    g.fill();
    spr = { cv, lw, lh, ax, ay };
    gloveCache.set(key, spr);
  }
  const s = G / GLOVE_BASE;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.drawImage(spr.cv, -spr.ax * s, -spr.ay * s, spr.lw * s, spr.lh * s);
  c.restore();
}

/** Vòng sao choáng xoay quanh đỉnh đầu */
export function drawDizzy(c: C, x: number, y: number, r: number, now: number, alpha: number): void {
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = "rgba(255,210,58,.8)";
  c.lineWidth = Math.max(2, r * 0.05);
  c.beginPath();
  c.ellipse(x, y, r * 1.1, r * 0.3, 0, 0, Math.PI * 2);
  c.stroke();
  for (let i = 0; i < 4; i++) {
    const a = now / 260 + (i * Math.PI) / 2;
    const sx = x + Math.cos(a) * r * 1.1;
    const sy = y + Math.sin(a) * r * 0.3;
    c.save();
    c.translate(sx, sy);
    c.rotate(a * 2);
    starPath(c, r * (0.2 + 0.06 * Math.sin(a)));
    c.fillStyle = i % 2 ? "#ffd23a" : "#fff59d";
    c.fill();
    c.lineWidth = Math.max(1, r * 0.03);
    c.strokeStyle = "#fff";
    c.stroke();
    c.restore();
  }
  c.restore();
}
