/**
 * GĂNG BOXING LÒ XO — vẽ bằng Canvas 2D (không ảnh, không thư viện, không dùng hình thương hiệu khác):
 * hộp quà 3D ở hai góc dưới, lò xo kim loại dãn/nén theo khoảng cách, găng bóng có cổ găng + đường may.
 */
import { dark, light, printOn, softShadow, starPath } from "../art/party";

type C = CanvasRenderingContext2D;

/** Hộp quà 3D: mặt trên + mặt trước sọc + ngôi sao + nhãn. (x = tâm, y = mép dưới) */
export function drawGiftBox(c: C, x: number, y: number, B: number, col: string, label: string, shake: number, now: number): { mouthX: number; mouthY: number } {
  const sx = shake ? Math.sin(now / 22) * shake : 0;
  const w = B;
  const h = B * 0.72;
  const d = B * 0.26;
  const left = x - w / 2 + sx;
  const top = y - h;
  softShadow(c, x, y + B * 0.02, w * 0.7, B * 0.1, 0.35);
  // mặt trước
  c.beginPath();
  c.roundRect(left, top, w, h, [0, 0, B * 0.12, B * 0.12]);
  const fg = c.createLinearGradient(left, 0, left + w, 0);
  fg.addColorStop(0, dark(col, 0.2));
  fg.addColorStop(0.45, light(col, 0.15));
  fg.addColorStop(1, dark(col, 0.35));
  c.fillStyle = fg;
  c.fill();
  // sọc chéo
  c.save();
  c.beginPath();
  c.roundRect(left, top, w, h, [0, 0, B * 0.12, B * 0.12]);
  c.clip();
  c.fillStyle = "rgba(255,255,255,.18)";
  for (let i = -4; i < 8; i++) {
    c.beginPath();
    c.moveTo(left + i * B * 0.2, top + h);
    c.lineTo(left + i * B * 0.2 + B * 0.1, top + h);
    c.lineTo(left + i * B * 0.2 + B * 0.1 + h * 0.6, top);
    c.lineTo(left + i * B * 0.2 + h * 0.6, top);
    c.fill();
  }
  c.restore();
  // mặt trên (miệng hộp mở)
  c.beginPath();
  c.moveTo(left, top);
  c.lineTo(left + w, top);
  c.lineTo(left + w - B * 0.08, top - d);
  c.lineTo(left + B * 0.08, top - d);
  c.closePath();
  c.fillStyle = light(col, 0.4);
  c.fill();
  c.beginPath();
  c.ellipse(x + sx, top - d * 0.5, w * 0.32, d * 0.34, 0, 0, Math.PI * 2);
  c.fillStyle = "#2a0a40";
  c.fill();
  // viền vàng mép miệng
  c.fillStyle = "#ffd23a";
  c.fillRect(left, top - B * 0.02, w, B * 0.05);
  // ngôi sao phía trước
  c.save();
  c.translate(x + sx, top + h * 0.38);
  starPath(c, B * 0.17);
  const sg = c.createRadialGradient(-B * 0.05, -B * 0.05, 1, 0, 0, B * 0.17);
  sg.addColorStop(0, "#fffbd0");
  sg.addColorStop(1, "#ffb300");
  c.fillStyle = sg;
  c.fill();
  c.lineWidth = B * 0.025;
  c.strokeStyle = "#fff";
  c.stroke();
  c.restore();
  // chữ in lên mặt trước hộp quà (dưới ngôi sao), tự co vừa mặt hộp
  if (label) printOn(c, label, x + sx, top + h * 0.78, w * 0.9, h * 0.36, { fill: "#ffffff", stroke: dark(col, 0.5), maxPx: Math.max(12, B * 0.16), minPx: 9, maxLines: 2 });
  return { mouthX: x + sx, mouthY: top - d * 0.5 };
}

const SPRING_COILS = 14;
const SPRING_N = SPRING_COILS * 10;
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

/** Găng 3D (nhìn từ phía trước, nắm đấm hướng theo `angle`); G = bán kính nắm tay */
export function drawGlove(c: C, x: number, y: number, G: number, angle: number, col: string, side: -1 | 1): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  // cổ găng (cuff)
  c.beginPath();
  c.roundRect(-G * 0.62, G * 0.55, G * 1.24, G * 0.95, G * 0.18);
  const cg = c.createLinearGradient(-G * 0.62, 0, G * 0.62, 0);
  cg.addColorStop(0, dark(col, 0.35));
  cg.addColorStop(0.4, light(col, 0.15));
  cg.addColorStop(1, dark(col, 0.4));
  c.fillStyle = cg;
  c.fill();
  c.fillStyle = "#f4f7fb";
  c.fillRect(-G * 0.62, G * 0.62, G * 1.24, G * 0.2);
  // đường may
  c.strokeStyle = "rgba(255,255,255,.65)";
  c.lineWidth = Math.max(1, G * 0.03);
  c.setLineDash([G * 0.08, G * 0.06]);
  c.beginPath();
  c.moveTo(-G * 0.55, G * 1.05);
  c.lineTo(G * 0.55, G * 1.05);
  c.stroke();
  c.setLineDash([]);
  // nắm tay
  c.beginPath();
  c.ellipse(0, 0, G, G * 0.95, 0, 0, Math.PI * 2);
  const g = c.createRadialGradient(-G * 0.35, -G * 0.4, G * 0.08, 0, 0, G * 1.05);
  g.addColorStop(0, light(col, 0.55));
  g.addColorStop(0.45, col);
  g.addColorStop(1, dark(col, 0.45));
  c.fillStyle = g;
  c.fill();
  // ngón cái
  c.beginPath();
  c.ellipse(side * G * 0.78, G * 0.2, G * 0.32, G * 0.5, side * -0.35, 0, Math.PI * 2);
  const tg = c.createRadialGradient(side * G * 0.7, 0, 1, side * G * 0.78, G * 0.2, G * 0.5);
  tg.addColorStop(0, light(col, 0.35));
  tg.addColorStop(1, dark(col, 0.35));
  c.fillStyle = tg;
  c.fill();
  // khe ngón (đường gấp)
  c.strokeStyle = dark(col, 0.45);
  c.lineWidth = Math.max(1.5, G * 0.05);
  c.beginPath();
  c.moveTo(-G * 0.55, -G * 0.05);
  c.quadraticCurveTo(0, G * 0.12, G * 0.5, -G * 0.05);
  c.stroke();
  // ánh viền + phản quang
  c.save();
  c.beginPath();
  c.ellipse(0, 0, G, G * 0.95, 0, 0, Math.PI * 2);
  c.clip();
  const rim = c.createLinearGradient(G * 0.3, 0, G, 0);
  rim.addColorStop(0, "rgba(255,255,255,0)");
  rim.addColorStop(1, "rgba(255,255,255,.4)");
  c.fillStyle = rim;
  c.fillRect(0, -G, G, G * 2);
  c.restore();
  c.fillStyle = "rgba(255,255,255,.8)";
  c.beginPath();
  c.ellipse(-G * 0.38, -G * 0.5, G * 0.3, G * 0.13, -0.6, 0, Math.PI * 2);
  c.fill();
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
