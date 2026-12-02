import { maxDpr } from "../perf/runtime";
/**
 * BỘ VẼ "PARTY 3D" — phong cách 3D stylized tươi sáng dùng chung cho mọi trò.
 * Mọi hình vẽ bằng Canvas 2D (gradient nhiều lớp, phản quang, ánh viền, bóng đổ mềm) — không ảnh, không thư viện.
 * Nhân vật là thiết kế riêng của Punch Calm (thân mũm mĩm, mắt to) — không sao chép nhân vật thương hiệu khác.
 */
import { UI_FONT } from "../ui/fonts";

type C = CanvasRenderingContext2D;

export const PALETTE = ["#ff8a1f", "#3d8bff", "#ff4fb8", "#7ed321", "#a45cff", "#ffd23a", "#22d3ee"] as const;

export function mix(hex: string, to: string, k: number): string {
  const p = (h: string) => {
    const s = h.replace("#", "");
    const f = s.length === 3 ? s.split("").map((x) => x + x).join("") : s.slice(0, 6);
    return parseInt(f, 16);
  };
  const a = p(hex);
  const b = p(to);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
export const light = (h: string, k = 0.45) => mix(h, "#ffffff", k);
export const dark = (h: string, k = 0.35) => mix(h, "#000000", k);
export const outBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

/** Chữ arcade 3D: khối đùn + viền dày + mặt chuyển sắc */
export function atext(c: C, t: string, x: number, y: number, size: number, o: { fill?: [string, string, string]; stroke?: string; stroke2?: string; sw?: number; align?: CanvasTextAlign; skew?: boolean; white?: boolean; maxW?: number } = {}): void {
  const fill = o.fill || ["#fff9c4", "#ffd23a", "#ff9a0a"];
  const st = o.stroke || "#6b1fd1";
  const st2 = o.stroke2 || dark(st, 0.35);
  c.save();
  c.translate(x, y);
  if (o.skew !== false) c.transform(1, 0, -0.13, 1, 0, 0);
  c.font = `900 ${Math.round(size)}px ${UI_FONT}`;
  if (o.maxW) {
    const tw = c.measureText(t).width * 1.15;
    if (tw > o.maxW) {
      size *= o.maxW / tw;
      c.font = `900 ${Math.round(size)}px ${UI_FONT}`;
    }
  }
  c.textAlign = o.align || "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  const sw = size * (o.sw || 0.24);
  const ex = Math.max(2, Math.round(size * 0.1));
  c.fillStyle = st2;
  c.strokeStyle = st2;
  c.lineWidth = sw;
  for (let d = ex; d >= 1; d -= Math.max(1, ex / 4)) c.strokeText(t, 0, d);
  c.strokeStyle = st;
  c.strokeText(t, 0, 0);
  if (o.white) {
    c.lineWidth = sw * 0.32;
    c.strokeStyle = "rgba(255,255,255,.9)";
    c.strokeText(t, 0, -size * 0.02);
  }
  const g = c.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
  g.addColorStop(0, fill[0]);
  g.addColorStop(0.5, fill[1]);
  g.addColorStop(1, fill[2]);
  c.fillStyle = g;
  c.fillText(t, 0, 0);
  c.restore();
}

export function starPath(c: C, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.46 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
}

export function sunburst(c: C, x: number, y: number, R: number, color: string, n = 24, rot = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, R, t0, t0 + Math.PI / n);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Khối 3D bo góc: mặt trên sáng + mặt trước tô khối + bóng đổ */
export function block(c: C, x: number, y: number, w: number, h: number, d: number, top: string, side: string): void {
  const r = Math.min(w, h, d) * 0.22;
  c.beginPath();
  c.roundRect(x, y - d, w, d + r, r);
  const tg = c.createLinearGradient(0, y - d, 0, y);
  tg.addColorStop(0, light(top, 0.35));
  tg.addColorStop(1, top);
  c.fillStyle = tg;
  c.fill();
  c.beginPath();
  c.roundRect(x, y, w, h, [0, 0, r, r]);
  const sg = c.createLinearGradient(x, 0, x + w, 0);
  sg.addColorStop(0, dark(side, 0.12));
  sg.addColorStop(0.5, side);
  sg.addColorStop(1, dark(side, 0.25));
  c.fillStyle = sg;
  c.fill();
  c.fillStyle = "rgba(255,255,255,.35)";
  c.fillRect(x + r, y - d + 2, w - r * 2, Math.max(2, d * 0.12));
  const ao = c.createLinearGradient(0, y, 0, y + h * 0.35);
  ao.addColorStop(0, "rgba(0,0,0,.18)");
  ao.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = ao;
  c.fillRect(x, y, w, h * 0.35);
}

export function balloon(c: C, x: number, y: number, r: number, col: string): void {
  c.strokeStyle = "rgba(255,255,255,.7)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(x, y + r * 1.1);
  c.quadraticCurveTo(x - r * 0.4, y + r * 2, x, y + r * 2.8);
  c.stroke();
  c.beginPath();
  c.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2);
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, light(col, 0.6));
  g.addColorStop(0.5, col);
  g.addColorStop(1, dark(col, 0.25));
  c.fillStyle = g;
  c.fill();
  c.fillStyle = "rgba(255,255,255,.7)";
  c.beginPath();
  c.ellipse(x - r * 0.3, y - r * 0.4, r * 0.15, r * 0.25, -0.5, 0, Math.PI * 2);
  c.fill();
}

export function cloud(c: C, x: number, y: number, r: number): void {
  c.fillStyle = "rgba(255,255,255,.92)";
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.arc(x + r * 0.9, y + r * 0.2, r * 0.75, 0, Math.PI * 2);
  c.arc(x - r * 0.9, y + r * 0.25, r * 0.7, 0, Math.PI * 2);
  c.arc(x + r * 0.3, y - r * 0.4, r * 0.7, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "rgba(170,210,255,.35)";
  c.beginPath();
  c.ellipse(x, y + r * 0.55, r * 1.6, r * 0.3, 0, 0, Math.PI * 2);
  c.fill();
}

export function coin(c: C, x: number, y: number, r: number, spin = 1, face = "★"): void {
  c.save();
  c.translate(x, y);
  c.scale(Math.max(0.15, Math.abs(spin)), 1);
  // cạnh xu (độ dày)
  c.beginPath();
  c.ellipse(r * 0.08, r * 0.06, r, r, 0, 0, Math.PI * 2);
  c.fillStyle = "#b86e00";
  c.fill();
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, "#fff7b0");
  g.addColorStop(0.55, "#ffcc1a");
  g.addColorStop(1, "#d98a00");
  c.fillStyle = g;
  c.fill();
  c.lineWidth = r * 0.12;
  c.strokeStyle = "#c27a00";
  c.stroke();
  c.beginPath();
  c.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  c.lineWidth = r * 0.06;
  c.strokeStyle = "rgba(255,255,255,.55)";
  c.stroke();
  c.fillStyle = "#b86e00";
  c.font = `900 ${r * 0.95}px ${UI_FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(face, 0, r * 0.05);
  c.fillStyle = "rgba(255,255,255,.6)";
  c.beginPath();
  c.ellipse(-r * 0.4, -r * 0.45, r * 0.22, r * 0.1, -0.7, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function coinStack(c: C, x: number, y: number, r: number, n: number, col: string): void {
  for (let i = 0; i < n; i++) {
    const yy = y - i * r * 0.28;
    c.beginPath();
    c.ellipse(x, yy, r, r * 0.34, 0, 0, Math.PI * 2);
    c.fillStyle = dark(col, 0.25);
    c.fill();
    c.beginPath();
    c.ellipse(x, yy - r * 0.08, r, r * 0.34, 0, 0, Math.PI * 2);
    c.fillStyle = i % 2 ? col : light(col, 0.15);
    c.fill();
  }
  const ty = y - (n - 1) * r * 0.28 - r * 0.08;
  c.beginPath();
  c.ellipse(x, ty, r * 0.62, r * 0.2, 0, 0, Math.PI * 2);
  c.strokeStyle = light(col, 0.5);
  c.lineWidth = r * 0.08;
  c.stroke();
}

export function crown(c: C, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(-s, s * 0.45);
  c.lineTo(-s, -s * 0.35);
  c.lineTo(-s * 0.5, s * 0.05);
  c.lineTo(0, -s * 0.6);
  c.lineTo(s * 0.5, s * 0.05);
  c.lineTo(s, -s * 0.35);
  c.lineTo(s, s * 0.45);
  c.closePath();
  const g = c.createLinearGradient(0, -s * 0.6, 0, s * 0.45);
  g.addColorStop(0, "#fffbd0");
  g.addColorStop(0.45, "#ffd23a");
  g.addColorStop(1, "#e08a00");
  c.fillStyle = g;
  c.fill();
  c.lineWidth = s * 0.12;
  c.strokeStyle = "#8a4a00";
  c.lineJoin = "round";
  c.stroke();
  for (const [gx, gc] of [[-0.5, "#22d3ee"], [0, "#ff3b7a"], [0.5, "#7ed321"]] as const) {
    c.beginPath();
    c.arc(gx * s, s * 0.2, s * 0.13, 0, Math.PI * 2);
    c.fillStyle = gc;
    c.fill();
  }
  c.restore();
}

/** Bóng đổ mềm trên mặt sàn */
export function softShadow(c: C, x: number, y: number, rx: number, ry: number, a = 0.25): void {
  const g = c.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, `rgba(50,20,80,${a})`);
  g.addColorStop(1, "rgba(50,20,80,0)");
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  c.translate(-x, -y);
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, rx, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Bảng nhãn trắng bo tròn (chữ đậm tím), luôn vừa khung: tối đa 2 dòng, cùng cỡ chữ cho mọi nhãn */
export function labelPlate(c: C, text: string, x: number, y: number, maxW: number, size: number, border: string): number {
  c.save();
  c.font = `900 ${Math.round(size)}px ${UI_FONT}`;
  const words = text.split(/\s+/);
  let lines = [text];
  if (c.measureText(text).width > maxW - size && words.length > 1) {
    let best = [text, ""];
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
    lines = best;
  }
  lines = lines.map((l) => {
    let s = l;
    while (s.length > 2 && c.measureText(s).width > maxW - size * 0.8) s = s.slice(0, -2) + "…";
    return s;
  });
  const tw = Math.min(maxW, Math.max(...lines.map((l) => c.measureText(l).width)) + size * 1.2);
  const th = lines.length * size * 1.08 + size * 0.55;
  c.beginPath();
  c.roundRect(x - tw / 2, y - th / 2, tw, th, size * 0.45);
  c.fillStyle = "#ffffff";
  c.shadowColor = "rgba(40,10,80,.35)";
  c.shadowOffsetY = size * 0.14;
  c.fill();
  c.shadowColor = "transparent";
  c.lineWidth = Math.max(2, size * 0.16);
  c.strokeStyle = border;
  c.stroke();
  c.fillStyle = "#3b1478";
  c.textAlign = "center";
  c.textBaseline = "middle";
  lines.forEach((l, i) => c.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.08 + size * 0.04));
  c.restore();
  return th;
}

// ------------------------------------------------------------------------------------------------
// NHÂN VẬT MŨM MĨM (x,y = giữa bàn chân; s = chiều cao)
// ------------------------------------------------------------------------------------------------
export type Face = "happy" | "hit" | "shout" | "sad" | "dizzy" | "cool";
export interface BuddyOpts {
  color?: string;
  squash?: number;
  face?: Face;
  hat?: "crown" | "helmet" | "party" | "ears" | "guard" | "none";
  hatColor?: string;
  look?: number;
  wave?: boolean;
  armsUp?: boolean;
  gloves?: boolean;
  noArms?: boolean;
  belt?: boolean;
  cracks?: number;
  noShadow?: boolean;
  /** bản Người lớn: mặc vest tối + sơ mi trắng + cà vạt màu này */
  suit?: string;
  now?: number;
}
function bodyPath(c: C, x: number, y: number, w: number, s: number): void {
  c.beginPath();
  c.moveTo(x - w / 2, y - s * 0.38);
  c.bezierCurveTo(x - w / 2, y - s * 1.04, x + w / 2, y - s * 1.04, x + w / 2, y - s * 0.38);
  c.bezierCurveTo(x + w / 2, y + s * 0.03, x - w / 2, y + s * 0.03, x - w / 2, y - s * 0.38);
  c.closePath();
}
function gloss(c: C, x: number, y: number, w: number, s: number, col: string): void {
  const g = c.createRadialGradient(x - w * 0.22, y - s * 0.78, s * 0.05, x, y - s * 0.45, s * 0.78);
  g.addColorStop(0, light(col, 0.55));
  g.addColorStop(0.45, col);
  g.addColorStop(1, dark(col, 0.38));
  c.fillStyle = g;
  c.fill();
}
export function drawBuddy(c: C, x: number, y: number, s: number, o: BuddyOpts = {}): void {
  const col = o.color || "#ff8a1f";
  const q = o.squash || 0;
  const w = s * 0.74;
  const now = o.now || 0;
  c.save();
  if (!o.noShadow) softShadow(c, x, y + s * 0.02, w * 0.7 * (1 + q * 0.4), s * 0.08, 0.3);
  c.translate(x, y);
  c.scale(1 + q * 0.32, 1 - q * 0.28);
  c.translate(-x, -y);
  if (!o.noArms) {
    const wave = o.wave ? Math.sin(now / 160) * 0.5 : 0;
    for (const sd of [-1, 1]) {
      c.save();
      c.translate(x + sd * w * 0.46, y - s * 0.46);
      c.rotate(sd * (0.6 + (sd > 0 ? wave : -wave * 0.3)) + (o.armsUp ? -sd * 2.2 : 0));
      c.beginPath();
      c.ellipse(sd * s * 0.1, 0, s * 0.16, s * 0.095, 0, 0, Math.PI * 2);
      const ga = c.createRadialGradient(sd * s * 0.06, -s * 0.04, 1, sd * s * 0.1, 0, s * 0.18);
      const armCol = o.suit ? "#2a3150" : col;
      ga.addColorStop(0, light(armCol, 0.4));
      ga.addColorStop(1, dark(armCol, 0.3));
      c.fillStyle = ga;
      c.fill();
      if (o.suit) {
        // bàn tay (màu thân) ló khỏi tay áo vest
        c.beginPath();
        c.arc(sd * s * 0.25, 0, s * 0.065, 0, Math.PI * 2);
        c.fillStyle = light(col, 0.15);
        c.fill();
      }
      if (o.gloves) {
        c.beginPath();
        c.arc(sd * s * 0.23, 0, s * 0.11, 0, Math.PI * 2);
        const gg = c.createRadialGradient(sd * s * 0.2, -s * 0.04, 1, sd * s * 0.23, 0, s * 0.12);
        gg.addColorStop(0, "#ff9a9a");
        gg.addColorStop(0.5, "#ff2d3d");
        gg.addColorStop(1, "#9e0016");
        c.fillStyle = gg;
        c.fill();
      }
      c.restore();
    }
  }
  bodyPath(c, x, y, w, s);
  gloss(c, x, y, w, s, col);
  c.save();
  bodyPath(c, x, y, w, s);
  c.clip();
  const rim = c.createLinearGradient(x + w * 0.22, 0, x + w * 0.52, 0);
  rim.addColorStop(0, "rgba(255,255,255,0)");
  rim.addColorStop(1, "rgba(255,255,255,.55)");
  c.fillStyle = rim;
  c.fillRect(x, y - s, w, s * 1.1);
  const ao = c.createLinearGradient(0, y - s * 0.25, 0, y);
  ao.addColorStop(0, "rgba(40,0,60,0)");
  ao.addColorStop(1, "rgba(40,0,60,.28)");
  c.fillStyle = ao;
  c.fillRect(x - w, y - s * 0.3, w * 2, s * 0.35);
  if (o.suit) {
    // VEST: thân dưới tối màu, cổ áo chữ V lộ sơ mi trắng, ve áo, cà vạt theo màu mục tiêu, 2 cúc
    const top = y - s * 0.4;
    const vg = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    vg.addColorStop(0, "#151a2e");
    vg.addColorStop(0.45, "#2c3456");
    vg.addColorStop(1, "#11152a");
    c.fillStyle = vg;
    c.fillRect(x - w, top, w * 2, s * 0.5);
    c.fillStyle = "#f4f6fb";
    c.beginPath();
    c.moveTo(x - w * 0.2, top - s * 0.01);
    c.lineTo(x + w * 0.2, top - s * 0.01);
    c.lineTo(x, y - s * 0.12);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(255,255,255,.22)";
    c.lineWidth = Math.max(1, s * 0.012);
    for (const sd of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + sd * w * 0.21, top);
      c.lineTo(x + sd * w * 0.04, y - s * 0.12);
      c.stroke();
    }
    c.fillStyle = dark(o.suit, 0.15);
    c.beginPath();
    c.moveTo(x - s * 0.03, top + s * 0.005);
    c.lineTo(x + s * 0.03, top + s * 0.005);
    c.lineTo(x + s * 0.022, top + s * 0.045);
    c.lineTo(x - s * 0.022, top + s * 0.045);
    c.closePath();
    c.fill();
    c.fillStyle = o.suit;
    c.beginPath();
    c.moveTo(x - s * 0.022, top + s * 0.045);
    c.lineTo(x + s * 0.022, top + s * 0.045);
    c.lineTo(x + s * 0.04, y - s * 0.17);
    c.lineTo(x, y - s * 0.12);
    c.lineTo(x - s * 0.04, y - s * 0.17);
    c.closePath();
    c.fill();
    c.fillStyle = "#c9a24a";
    for (const by of [0.1, 0.04]) {
      c.beginPath();
      c.arc(x + w * 0.09, y - s * by, s * 0.014, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (o.belt) {
    c.fillStyle = dark(col, 0.55);
    c.fillRect(x - w, y - s * 0.32, w * 2, s * 0.09);
    c.beginPath();
    c.roundRect(x - s * 0.08, y - s * 0.34, s * 0.16, s * 0.13, s * 0.03);
    c.fillStyle = "#ffd23a";
    c.fill();
  }
  if (o.cracks) {
    c.strokeStyle = "rgba(60,10,40,.55)";
    c.lineWidth = s * 0.018;
    c.lineCap = "round";
    const cr = [
      [-0.2, 0.75, -0.05, 0.6, -0.15, 0.45],
      [0.15, 0.4, 0.28, 0.3, 0.2, 0.18],
      [-0.05, 0.3, 0.08, 0.22, -0.02, 0.1],
    ];
    for (let i = 0; i < Math.min(3, o.cracks); i++) {
      const k = cr[i];
      c.beginPath();
      c.moveTo(x + k[0] * w, y - k[1] * s);
      c.lineTo(x + k[2] * w, y - k[3] * s);
      c.lineTo(x + k[4] * w, y - k[5] * s);
      c.stroke();
    }
  }
  c.restore();
  c.fillStyle = "rgba(255,255,255,.75)";
  c.beginPath();
  c.ellipse(x - w * 0.2, y - s * 0.84, w * 0.12, s * 0.055, -0.6, 0, Math.PI * 2);
  c.fill();
  drawFace(c, x, y - s * 0.66, w, s, col, o.face || "happy", o.look || 0);
  drawHat(c, x, y, w, s, o);
  c.restore();
}

/** Mặt to biểu cảm cường điệu: mắt tròn, lông mày, miệng há; tâm mắt tại (x, ey) */
export function drawFace(c: C, x: number, ey: number, w: number, s: number, col: string, face: Face, look = 0): void {
  const er = w * 0.15;
  if (face === "cool") {
    // KÍNH RÂM + nụ cười nhếch tự tin (nhân vật bản Người lớn)
    c.save();
    c.fillStyle = "#0c0e1a";
    c.strokeStyle = "#0c0e1a";
    c.lineWidth = s * 0.02;
    c.beginPath();
    c.moveTo(x - w * 0.06, ey - er * 0.35);
    c.lineTo(x + w * 0.06, ey - er * 0.35);
    c.stroke();
    for (const sd of [-1, 1]) {
      const ex = x + sd * w * 0.18;
      c.beginPath();
      c.roundRect(ex - er * 1.15, ey - er * 0.75, er * 2.3, er * 1.45, [er * 0.35, er * 0.35, er * 0.75, er * 0.75]);
      const lg = c.createLinearGradient(0, ey - er * 0.75, 0, ey + er * 0.7);
      lg.addColorStop(0, "#2b3350");
      lg.addColorStop(1, "#05060c");
      c.fillStyle = lg;
      c.fill();
      c.fillStyle = "rgba(255,255,255,.35)";
      c.beginPath();
      c.moveTo(ex - er * 0.8, ey - er * 0.5);
      c.lineTo(ex - er * 0.35, ey - er * 0.5);
      c.lineTo(ex - er * 0.75, ey + er * 0.35);
      c.lineTo(ex - er * 1.0, ey + er * 0.35);
      c.closePath();
      c.fill();
    }
    const my = ey + s * 0.22;
    c.strokeStyle = "#3a0a20";
    c.lineWidth = s * 0.028;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - w * 0.16, my);
    c.quadraticCurveTo(x + w * 0.02, my + s * 0.07, x + w * 0.2, my - s * 0.03);
    c.stroke();
    c.restore();
    return;
  }
  for (const sd of [-1, 1]) {
    const ex = x + sd * w * 0.17;
    if (face === "hit" || face === "dizzy") {
      c.strokeStyle = "#2a0a30";
      c.lineWidth = s * 0.03;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      if (face === "hit") {
        c.moveTo(ex - sd * er * 0.7, ey - er * 0.55);
        c.lineTo(ex + sd * er * 0.5, ey);
        c.lineTo(ex - sd * er * 0.7, ey + er * 0.55);
      } else {
        for (let a = 0; a < Math.PI * 3.2; a += 0.3) {
          const r = er * (a / (Math.PI * 3.2)) * 0.9;
          c.lineTo(ex + Math.cos(a) * r, ey + Math.sin(a) * r);
        }
      }
      c.stroke();
      continue;
    }
    const eg = c.createRadialGradient(ex - er * 0.3, ey - er * 0.3, er * 0.1, ex, ey, er);
    eg.addColorStop(0, "#fff");
    eg.addColorStop(0.8, "#f4f1ff");
    eg.addColorStop(1, "#c9bfe0");
    c.fillStyle = eg;
    c.beginPath();
    c.ellipse(ex, ey, er, er * 1.12, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgba(40,10,60,.35)";
    c.lineWidth = s * 0.008;
    c.stroke();
    const pr = er * (face === "shout" ? 0.32 : 0.48);
    c.fillStyle = "#1c0b2b";
    c.beginPath();
    c.arc(ex + look * er * 0.35, ey + er * 0.1, pr, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(ex + look * er * 0.35 - pr * 0.35, ey + er * 0.1 - pr * 0.4, pr * 0.35, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = dark(col, 0.6);
  c.lineWidth = s * 0.025;
  c.lineCap = "round";
  for (const sd of [-1, 1]) {
    const bx = x + sd * w * 0.17;
    const by = ey - er * 1.45;
    const tilt = face === "shout" ? sd * er * 0.3 : face === "sad" ? -sd * er * 0.3 : 0;
    c.beginPath();
    c.moveTo(bx - er * 0.6, by + tilt);
    c.quadraticCurveTo(bx, by - er * 0.3, bx + er * 0.6, by - tilt);
    c.stroke();
  }
  const my = ey + s * 0.23;
  const mw = w * (face === "hit" || face === "dizzy" ? 0.16 : 0.3);
  if (face === "sad") {
    c.beginPath();
    c.moveTo(x - mw, my + s * 0.05);
    c.quadraticCurveTo(x, my - s * 0.05, x + mw, my + s * 0.05);
    c.lineWidth = s * 0.03;
    c.strokeStyle = "#3a0a20";
    c.stroke();
    return;
  }
  c.beginPath();
  if (face === "hit" || face === "dizzy") c.ellipse(x, my + s * 0.02, mw, s * 0.08, 0, 0, Math.PI * 2);
  else {
    const d = face === "shout" ? 0.18 : 0.13;
    c.moveTo(x - mw, my - s * 0.03);
    c.quadraticCurveTo(x, my - s * 0.06, x + mw, my - s * 0.03);
    c.quadraticCurveTo(x + mw * 0.9, my + s * d, x, my + s * d);
    c.quadraticCurveTo(x - mw * 0.9, my + s * d, x - mw, my - s * 0.03);
  }
  c.fillStyle = "#7a0a2a";
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = "#ff6f91";
  c.beginPath();
  c.ellipse(x, my + s * 0.14, mw * 0.6, s * 0.07, 0, 0, Math.PI * 2);
  c.fill();
  if (face !== "hit" && face !== "dizzy") {
    c.fillStyle = "#fff";
    c.fillRect(x - mw, my - s * 0.06, mw * 2, s * 0.045);
  }
  c.restore();
}

function drawHat(c: C, x: number, y: number, w: number, s: number, o: BuddyOpts): void {
  const hy = y - s * 0.96;
  const hc = o.hatColor || "#22c55e";
  if (o.hat === "crown") crown(c, x, hy - s * 0.02, w * 0.36);
  else if (o.hat === "helmet") {
    c.save();
    bodyPath(c, x, y, w, s);
    c.clip();
    const hg = c.createLinearGradient(0, hy - s * 0.15, 0, hy + s * 0.1);
    hg.addColorStop(0, light(hc, 0.4));
    hg.addColorStop(1, dark(hc, 0.2));
    c.fillStyle = hg;
    c.fillRect(x - w, hy - s * 0.2, w * 2, s * 0.28);
    c.fillStyle = "rgba(255,255,255,.35)";
    c.fillRect(x - w * 0.08, hy - s * 0.2, w * 0.16, s * 0.28);
    c.restore();
  } else if (o.hat === "party") {
    c.beginPath();
    c.moveTo(x - w * 0.2, hy + s * 0.04);
    c.lineTo(x + w * 0.05, hy - s * 0.3);
    c.lineTo(x + w * 0.24, hy + s * 0.04);
    c.closePath();
    const pg = c.createLinearGradient(x - w * 0.2, 0, x + w * 0.24, 0);
    pg.addColorStop(0, "#22d3ee");
    pg.addColorStop(1, "#0a8fb8");
    c.fillStyle = pg;
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(x + w * 0.05, hy - s * 0.3, s * 0.04, 0, Math.PI * 2);
    c.fill();
  } else if (o.hat === "ears") {
    for (const sd of [-1, 1]) {
      c.save();
      c.translate(x + sd * w * 0.2, hy + s * 0.02);
      c.rotate(sd * 0.25);
      c.beginPath();
      c.ellipse(0, -s * 0.12, s * 0.06, s * 0.15, 0, 0, Math.PI * 2);
      gloss(c, 0, 0, s * 0.1, s * 0.3, o.hatColor || "#ff9bd6");
      c.restore();
    }
  } else if (o.hat === "guard") {
    c.save();
    bodyPath(c, x, y, w, s);
    c.clip();
    c.lineWidth = s * 0.11;
    c.strokeStyle = o.hatColor || "#ff3b4f";
    c.beginPath();
    c.ellipse(x, y - s * 0.62, w * 0.5, s * 0.36, 0, Math.PI * 1.05, Math.PI * 1.95);
    c.stroke();
    c.restore();
  }
}

/* =====================================================================
   CHỮ IN LÊN VẬT THỂ (v0.8.4) — dùng chung cho bao cát, khối tường, bục mục tiêu, hộp quà.
   - Tự chọn cỡ lớn nhất vừa khung (1–3 dòng, ngắt dòng cân đối theo từ) — không cắt ngang, không tràn.
   - Chữ đặc + viền màu đậm của vật thể + bóng đổ nhẹ; chỉ phủ tối hai mép (như in trên mặt cong).
   - curve > 0: uốn theo thân trụ (bao cát / bục tròn) bằng cách chia dải dọc + chiếu sin.
   - Ảnh chữ được đệm sẵn (cache theo nội dung + cỡ) → mỗi khung chỉ vẽ ảnh, rẻ.
   ===================================================================== */
export interface PrintInk {
  fill?: string;
  stroke: string;
  weight?: number;
  /** cỡ chữ tối đa (px) */
  maxPx?: number;
  /** cỡ chữ tối thiểu (px) — dưới mức này mới rút gọn "…" */
  minPx?: number;
  maxLines?: number;
  /** hệ số độ dày viền chữ (1 = mặc định; < 1 viền mảnh hơn) */
  strokeW?: number;
}
const printCache = new Map<string, HTMLCanvasElement>();
const fitCache = new Map<string, { px: number; lines: string[] }>();

function balanced(c: C, words: string[], n: number): string[] {
  if (n <= 1 || words.length < n) return [words.join(" ")];
  let best: string[] = [words.join(" ")];
  let bw = Infinity;
  const tryCut = (parts: string[]) => {
    const m = Math.max(...parts.map((p) => c.measureText(p).width));
    if (m < bw) {
      bw = m;
      best = parts;
    }
  };
  if (n === 2) for (let i = 1; i < words.length; i++) tryCut([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  else
    for (let i = 1; i < words.length - 1; i++)
      for (let j = i + 1; j < words.length; j++) tryCut([words.slice(0, i).join(" "), words.slice(i, j).join(" "), words.slice(j).join(" ")]);
  return best;
}

/** Chọn cỡ + cách xuống dòng lớn nhất vừa khung boxW × boxH (có cache tránh gọi measureText mỗi khung) */
export function fitText(c: C, text: string, boxW: number, boxH: number, weight = 900, maxPx = 64, minPx = 9, maxLines = 3): { px: number; lines: string[] } {
  const fkey = `${text}|${Math.round(boxW)}|${Math.round(boxH)}|${weight}|${Math.round(maxPx)}|${minPx}|${maxLines}`;
  const hit = fitCache.get(fkey);
  if (hit) return hit;
  if (fitCache.size > 240) fitCache.clear();
  const words = text.trim().split(/\s+/).filter(Boolean);
  for (let px = Math.floor(maxPx); px >= minPx; px--) {
    c.font = `${weight} ${px}px ${UI_FONT}`;
    for (let n = 1; n <= Math.min(maxLines, Math.max(1, words.length)); n++) {
      const lines = balanced(c, words, n);
      if (lines.length * px * 1.08 <= boxH && lines.every((l) => c.measureText(l).width <= boxW)) {
        const res = { px, lines };
        fitCache.set(fkey, res);
        return res;
      }
    }
  }
  // quá dài kể cả ở cỡ nhỏ nhất: 2 dòng + rút gọn có dấu "…"
  c.font = `${weight} ${minPx}px ${UI_FONT}`;
  const lines = balanced(c, words, Math.min(2, words.length)).map((l) => {
    let s = l;
    while (s.length > 1 && c.measureText(s).width > boxW) s = s.slice(0, -2) + "…";
    return s;
  });
  const res = { px: minPx, lines };
  fitCache.set(fkey, res);
  return res;
}

export function printOn(c: C, text: string, cx: number, cy: number, boxW: number, boxH: number, ink: PrintInk, curve = 0): void {
  if (!text || boxW < 8 || boxH < 6) return;
  const weight = ink.weight ?? 900;
  const fit = fitText(c, text, boxW, boxH, weight, ink.maxPx ?? Math.max(10, boxH * 0.6), ink.minPx ?? 9, ink.maxLines ?? 3);
  const dpr = maxDpr();
  const sw = ink.strokeW ?? 1;
  const cq = curve > 0.01 ? Math.round(curve * 100) : 0;
  const key = `${text}|${fit.px}|${fit.lines.length}|${ink.fill ?? "#fff"}|${ink.stroke}|${weight}|${Math.round(boxW)}|${dpr}|${sw}|c${cq}`;
  let cv = printCache.get(key);
  if (!cv) {
    if (printCache.size > 160) printCache.clear();
    const flat = document.createElement("canvas");
    const px = fit.px;
    const pad = Math.ceil(px * 0.25);
    const g0 = flat.getContext("2d")!;
    g0.font = `${weight} ${px}px ${UI_FONT}`;
    const tw = Math.ceil(Math.max(...fit.lines.map((l) => g0.measureText(l).width))) + pad * 2;
    const th = Math.ceil(fit.lines.length * px * 1.08) + pad * 2;
    flat.width = Math.max(1, Math.round(tw * dpr));
    flat.height = Math.max(1, Math.round(th * dpr));
    const g = flat.getContext("2d")!;
    g.scale(dpr, dpr);
    g.font = `${weight} ${px}px ${UI_FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const y0 = pad + px * 0.54;
    fit.lines.forEach((l, i) => {
      const y = y0 + i * px * 1.08;
      // bóng đổ nhẹ (in nổi)
      g.lineWidth = px * 0.26 * sw;
      g.strokeStyle = "rgba(20,5,40,.35)";
      g.strokeText(l, tw / 2, y + px * 0.07);
      g.strokeStyle = ink.stroke;
      g.strokeText(l, tw / 2, y);
      g.fillStyle = ink.fill ?? "#ffffff";
      g.fillText(l, tw / 2, y);
    });
    if (cq > 0) {
      // uốn theo mặt trụ MỘT LẦN vào canvas đệm → mỗi khung chỉ còn 1 lệnh drawImage (thay vì 28 lát/bao)
      const curved = document.createElement("canvas");
      const extraH = Math.ceil(th * 0.14);
      const cw = tw + 2;
      const ch = th + extraH;
      curved.width = Math.max(1, Math.round(cw * dpr));
      curved.height = Math.max(1, Math.round(ch * dpr));
      const cg = curved.getContext("2d")!;
      cg.scale(dpr, dpr);
      const N = 24;
      const theta = Math.min(1.25, (cq / 100) * 1.3);
      const half = tw / 2;
      const midX = cw / 2;
      for (let i = 0; i < N; i++) {
        const u0 = i / N;
        const u1 = (i + 1) / N;
        const a0 = (u0 - 0.5) * 2 * theta;
        const a1 = (u1 - 0.5) * 2 * theta;
        const x0 = (half * Math.sin(a0)) / Math.sin(theta);
        const x1 = (half * Math.sin(a1)) / Math.sin(theta);
        const am = (a0 + a1) / 2;
        const dy = (1 - Math.cos(am)) * th * 0.1;
        cg.globalAlpha = 0.75 + 0.25 * Math.cos(am);
        cg.drawImage(flat, u0 * flat.width, 0, (u1 - u0) * flat.width + 0.5, flat.height, midX + x0, dy, x1 - x0 + 0.6, th);
      }
      (curved as HTMLCanvasElement & { lw?: number; lh?: number; yOff?: number }).lw = cw;
      (curved as HTMLCanvasElement & { lw?: number; lh?: number; yOff?: number }).lh = ch;
      (curved as HTMLCanvasElement & { lw?: number; lh?: number; yOff?: number }).yOff = extraH / 2;
      cv = curved;
    } else {
      (flat as HTMLCanvasElement & { lw?: number; lh?: number }).lw = tw;
      (flat as HTMLCanvasElement & { lw?: number; lh?: number }).lh = th;
      cv = flat;
    }
    printCache.set(key, cv);
  }
  const meta = cv as HTMLCanvasElement & { lw?: number; lh?: number; yOff?: number };
  const lw = meta.lw ?? cv.width / dpr;
  const lh = meta.lh ?? cv.height / dpr;
  const yOff = meta.yOff ?? 0;
  c.drawImage(cv, cx - lw / 2, cy - lh / 2 + yOff, lw, lh);
}
