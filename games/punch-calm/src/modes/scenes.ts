import type { Tone } from "../ui/tokens";

/**
 * KHÔNG GIAN RIÊNG CỦA TỪNG TRÒ — bản Người lớn (Premium Arcade, nền tối).
 * Vẽ bằng Canvas 2D, 2.5D: phần TĨNH vẽ một lần vào canvas đệm (gọi từ DarkStageBackdrop.paintStatic),
 * phần ĐỘNG rất nhẹ (vài đèn / hạt) vẽ mỗi khung. Vật trang trí dồn về hai mép và phía sau;
 * giữa màn (vùng chơi) chỉ có ánh sáng dịu — độ tương phản thấp để mục tiêu luôn nổi bật.
 *
 *  clown  — Rạp xiếc: rèm nhung đỏ hai bên, vòm đèn bóng tròn, vòng sàn diễn
 *  bag    — Phòng tập boxing: tường gạch, xà thép, dây đài, sàn gỗ ván
 *  rush   — Sảnh giá trị: lưới lục giác phát sáng, cột ánh sáng, sàn bóng gương
 *  smash  — Hầm pha lê năng lượng: tinh thể hai bên, tia sáng xiên, sàn lưới kỹ thuật
 *  boss   — Đấu trường công nghiệp: vách thép đinh tán, vạch cảnh báo, đèn xoay đỏ
 *  hunt   — Kho vàng ngày Tết: cửa két tròn, đèn lồng, núi xu hai bên
 *  dodge  — Võ đường: cột gỗ, chiếu tatami phối cảnh, vạch làn né
 */
export type Scene = "clown" | "bag" | "rush" | "smash" | "boss" | "hunt" | "dodge";

const rnd = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};

export function paintScene(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, scene: string, tone: Tone): void {
  const U = Math.min(w, h * 1.6) / 100;
  g.save();
  switch (scene as Scene) {
    case "clown":
      circus(g, w, h, floorY, U);
      break;
    case "bag":
      gym(g, w, h, floorY, U);
      break;
    case "rush":
      valuesHall(g, w, h, floorY, U, tone);
      break;
    case "smash":
      crystalCave(g, w, h, floorY, U);
      break;
    case "boss":
      factory(g, w, h, floorY, U);
      break;
    case "hunt":
      vault(g, w, h, floorY, U);
      break;
    case "dodge":
      dojo(g, w, h, floorY, U);
      break;
  }
  g.restore();
}

/** phần động — rẻ: ≤ 24 hình nhỏ mỗi khung */
export function liveScene(c: CanvasRenderingContext2D, w: number, h: number, floorY: number, scene: string, now: number, reduce: boolean): void {
  const U = Math.min(w, h * 1.6) / 100;
  const t = reduce ? 0 : now;
  c.save();
  if (scene === "clown") {
    // vòm đèn bóng chạy đuổi
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / (n - 1));
      const x = w / 2 - Math.cos(a) * w * 0.42;
      const y = h * 0.2 - Math.sin(a) * h * 0.11;
      const on = reduce ? i % 2 === 0 : Math.floor(t / 160 + i) % 3 === 0;
      c.fillStyle = on ? "#ffe9a8" : "#7a5a1e";
      c.globalAlpha = on ? 0.95 : 0.55;
      c.beginPath();
      c.arc(x, y, U * 0.45, 0, Math.PI * 2);
      c.fill();
    }
  } else if (scene === "boss") {
    // hai đèn xoay cảnh báo ở hai góc trên
    for (const [fx, ph] of [
      [0.06, 0],
      [0.94, Math.PI],
    ] as const) {
      const x = w * fx;
      const y = h * 0.16;
      const a = t / 420 + ph;
      c.fillStyle = "rgba(255,60,60,.16)";
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, U * 16, a - 0.35, a + 0.35);
      c.closePath();
      c.fill();
      c.globalCompositeOperation = "source-over";
      c.fillStyle = "#ff3b3b";
      c.beginPath();
      c.arc(x, y, U * 0.9, 0, Math.PI * 2);
      c.fill();
    }
  } else if (scene === "hunt") {
    // đèn lồng đung đưa
    for (const [fx, fy, k] of [
      [0.09, 0.13, 1],
      [0.2, 0.08, 0.8],
      [0.8, 0.08, 0.8],
      [0.91, 0.13, 1],
    ] as const) {
      const sway = Math.sin(t / 1100 + fx * 9) * 0.06;
      lantern(c, w * fx, h * fy, U * 2.4 * k, sway);
    }
  } else if (scene === "rush" || scene === "smash") {
    // hạt năng lượng bay lên ở hai mép
    const r = rnd(scene === "rush" ? 7 : 11);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? r() * 0.16 : 0.84 + r() * 0.16;
      const sp = 0.02 + r() * 0.03;
      const y = (((r() - (t / 1000) * sp) % 1) + 1) % 1;
      const yy = floorY * (0.1 + y * 0.9);
      c.globalAlpha = 0.25 + 0.35 * Math.sin(y * Math.PI);
      c.fillStyle = scene === "rush" ? "#7df3ff" : "#b8f1ff";
      c.beginPath();
      c.arc(w * side, yy, U * (0.18 + r() * 0.3), 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ từng không gian

function circus(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, U: number): void {
  // vòng sàn diễn
  g.fillStyle = "rgba(255,190,90,.08)";
  g.beginPath();
  g.ellipse(w / 2, floorY + (h - floorY) * 0.35, w * 0.38, (h - floorY) * 0.42, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(255,200,110,.28)";
  g.lineWidth = U * 0.5;
  g.stroke();
  // rèm nhung đỏ hai bên (nếp gấp = dải gradient)
  for (const side of [1, -1]) {
    // side: hướng vào trong màn (trái → +1, phải → −1)
    const x0 = side > 0 ? 0 : w;
    const cw = w * 0.13;
    const folds = 5;
    for (let i = 0; i < folds; i++) {
      const fx = x0 + side * (i / folds) * cw;
      const fw = cw / folds;
      const gr = g.createLinearGradient(fx, 0, fx + side * fw, 0);
      gr.addColorStop(0, "#5c0b17");
      gr.addColorStop(0.5, "#b3172c");
      gr.addColorStop(1, "#3d0710");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(fx, 0);
      g.lineTo(fx + side * fw, 0);
      g.quadraticCurveTo(fx + side * fw * (1.4 + i * 0.25), h * 0.5, fx + side * fw * (0.6 + i * 0.5), h);
      g.lineTo(fx - side * fw * 0.2, h);
      g.closePath();
      g.fill();
    }
    // dây vén rèm vàng
    g.strokeStyle = "#d9a441";
    g.lineWidth = U * 0.6;
    g.beginPath();
    g.moveTo(x0, h * 0.48);
    g.quadraticCurveTo(x0 + side * cw * 0.7, h * 0.52, x0 + side * cw * 1.05, h * 0.47);
    g.stroke();
  }
  // diềm rèm trên cùng
  g.fillStyle = "#8e1022";
  const sw = w / 14;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    g.moveTo(i * sw, 0);
    g.lineTo((i + 1) * sw, 0);
    g.lineTo((i + 1) * sw, h * 0.035);
    g.quadraticCurveTo((i + 0.5) * sw, h * 0.075, i * sw, h * 0.035);
    g.fill();
  }
  g.fillStyle = "#d9a441";
  g.fillRect(0, h * 0.033, w, U * 0.35);
}

function gym(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, U: number): void {
  // tường gạch tối phía sau (mờ dần lên trên)
  const bw = U * 7;
  const bh = U * 2.6;
  for (let row = 0, y = floorY - bh; y > h * 0.1; row++, y -= bh) {
    const fade = Math.max(0, Math.min(1, (y - h * 0.1) / (floorY - h * 0.1)));
    g.globalAlpha = 0.12 + 0.18 * fade;
    for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
      g.fillStyle = (Math.floor(x / bw) + row) % 3 ? "#5a2a26" : "#4a221f";
      g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
    }
  }
  g.globalAlpha = 1;
  // khung dây đài phía sau (đỏ / trắng / xanh)
  const cols = ["#d92f3f", "#e9e4df", "#2d5fd6"];
  cols.forEach((col, i) => {
    const y = floorY - U * (3 + i * 3.2);
    g.strokeStyle = col;
    g.globalAlpha = 0.55;
    g.lineWidth = U * 0.55;
    g.beginPath();
    g.moveTo(w * 0.04, y);
    g.lineTo(w * 0.96, y);
    g.stroke();
  });
  g.globalAlpha = 1;
  for (const x of [w * 0.04, w * 0.96]) {
    const gr = g.createLinearGradient(x - U, 0, x + U, 0);
    gr.addColorStop(0, "#2b2b33");
    gr.addColorStop(0.5, "#8d8d99");
    gr.addColorStop(1, "#2b2b33");
    g.fillStyle = gr;
    g.fillRect(x - U * 0.8, floorY - U * 11.5, U * 1.6, U * 11.5);
  }
  // sàn gỗ ván phối cảnh
  const fl = g.createLinearGradient(0, floorY, 0, h);
  fl.addColorStop(0, "rgba(120,70,35,.55)");
  fl.addColorStop(1, "rgba(40,20,10,.85)");
  g.fillStyle = fl;
  g.fillRect(0, floorY, w, h - floorY);
  g.strokeStyle = "rgba(0,0,0,.35)";
  g.lineWidth = 1;
  for (let i = -10; i <= 10; i++) {
    g.beginPath();
    g.moveTo(w / 2 + i * w * 0.05, floorY);
    g.lineTo(w / 2 + i * w * 0.13, h);
    g.stroke();
  }
  // đèn treo phòng tập
  for (const fx of [0.25, 0.75]) {
    const x = w * fx;
    g.strokeStyle = "#333";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h * 0.06);
    g.stroke();
    g.fillStyle = "#26262e";
    g.beginPath();
    g.moveTo(x - U * 3, h * 0.08);
    g.lineTo(x + U * 3, h * 0.08);
    g.lineTo(x + U * 1.2, h * 0.06);
    g.lineTo(x - U * 1.2, h * 0.06);
    g.closePath();
    g.fill();
    const cone = g.createLinearGradient(x, h * 0.08, x, floorY);
    cone.addColorStop(0, "rgba(255,225,170,.16)");
    cone.addColorStop(1, "rgba(255,225,170,0)");
    g.fillStyle = cone;
    g.beginPath();
    g.moveTo(x - U * 3, h * 0.08);
    g.lineTo(x + U * 3, h * 0.08);
    g.lineTo(x + w * 0.16, floorY);
    g.lineTo(x - w * 0.16, floorY);
    g.closePath();
    g.fill();
  }
}

function hexPath(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.closePath();
}

function valuesHall(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, U: number, tone: Tone): void {
  // lưới lục giác phát sáng phía sau (mạnh ở hai mép, mờ ở giữa)
  const r = U * 3.2;
  const dx = r * Math.sqrt(3);
  for (let row = 0, y = r; y < floorY; row++, y += r * 1.5) {
    for (let x = row % 2 ? dx / 2 : 0; x < w + dx; x += dx) {
      const edge = Math.abs(x / w - 0.5) * 2;
      const a = 0.04 + 0.16 * edge * edge * (1 - y / floorY / 1.4);
      g.strokeStyle = `rgba(125,243,255,${a.toFixed(3)})`;
      g.lineWidth = 1;
      hexPath(g, x, y, r * 0.92);
      g.stroke();
    }
  }
  // cột ánh sáng (giá trị doanh nghiệp "vươn lên")
  for (const fx of [0.08, 0.2, 0.8, 0.92]) {
    const x = w * fx;
    const gr = g.createLinearGradient(x - U * 2, 0, x + U * 2, 0);
    gr.addColorStop(0, "rgba(34,211,238,0)");
    gr.addColorStop(0.5, `${tone.light}2a`);
    gr.addColorStop(1, "rgba(34,211,238,0)");
    g.fillStyle = gr;
    g.fillRect(x - U * 2, h * 0.08, U * 4, floorY - h * 0.08);
  }
  // sàn bóng: vòng phản chiếu
  for (let k = 1; k <= 3; k++) {
    g.strokeStyle = `rgba(125,243,255,${0.18 / k})`;
    g.lineWidth = U * 0.25;
    g.beginPath();
    g.ellipse(w / 2, floorY + (h - floorY) * 0.4, w * 0.12 * k, (h - floorY) * 0.12 * k, 0, 0, Math.PI * 2);
    g.stroke();
  }
}

function crystal(g: CanvasRenderingContext2D, x: number, base: number, cw: number, ch: number, tilt: number): void {
  g.save();
  g.translate(x, base);
  g.rotate(tilt);
  const gr = g.createLinearGradient(-cw / 2, 0, cw / 2, 0);
  gr.addColorStop(0, "rgba(70,150,230,.30)");
  gr.addColorStop(0.5, "rgba(190,235,255,.42)");
  gr.addColorStop(1, "rgba(40,90,180,.30)");
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(-cw / 2, 0);
  g.lineTo(-cw / 2, -ch * 0.75);
  g.lineTo(0, -ch);
  g.lineTo(cw / 2, -ch * 0.75);
  g.lineTo(cw / 2, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(200,240,255,.45)";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, -ch);
  g.lineTo(0, 0);
  g.stroke();
  g.restore();
}

function crystalCave(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, U: number): void {
  // ánh lạnh xanh lam đè lên tông cam của sân khấu
  const cool = g.createRadialGradient(w / 2, floorY * 0.45, 0, w / 2, floorY * 0.45, w * 0.7);
  cool.addColorStop(0, "rgba(40,120,220,.20)");
  cool.addColorStop(1, "rgba(10,20,60,0)");
  g.fillStyle = cool;
  g.fillRect(0, 0, w, h);
  // tia sáng xiên
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const x = w * (0.15 + i * 0.22);
    g.fillStyle = "rgba(150,210,255,.045)";
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + w * 0.05, 0);
    g.lineTo(x + w * 0.2, floorY);
    g.lineTo(x + w * 0.1, floorY);
    g.closePath();
    g.fill();
  }
  g.globalCompositeOperation = "source-over";
  // cụm tinh thể hai bên
  const r = rnd(42);
  for (const side of [0, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side ? w * (0.86 + r() * 0.13) : w * (0.01 + r() * 0.13);
      crystal(g, x, floorY + U * 0.5, U * (2 + r() * 2.6), U * (6 + r() * 12), (r() - 0.5) * 0.5);
    }
  }
  // sàn lưới kỹ thuật
  g.strokeStyle = "rgba(140,210,255,.10)";
  g.lineWidth = 1;
  for (let k = 0; k < 7; k++) {
    const y = floorY + (h - floorY) * Math.pow(k / 7, 1.5);
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
}

function factory(g: CanvasRenderingContext2D, w: number, _h: number, floorY: number, U: number): void {
  // vách thép: tấm panel + đinh tán (hai bên đậm, giữa mờ)
  const pw = U * 12;
  const ph = U * 8;
  for (let y = 0; y < floorY; y += ph) {
    for (let x = 0; x < w; x += pw) {
      const edge = Math.abs((x + pw / 2) / w - 0.5) * 2;
      g.globalAlpha = 0.1 + 0.3 * edge;
      const gr = g.createLinearGradient(x, y, x + pw, y + ph);
      gr.addColorStop(0, "#3a3f4d");
      gr.addColorStop(1, "#1d2029");
      g.fillStyle = gr;
      g.fillRect(x + 1, y + 1, pw - 2, ph - 2);
      g.fillStyle = "#6d7384";
      for (const [rx, ry] of [
        [0.08, 0.1],
        [0.92, 0.1],
        [0.08, 0.9],
        [0.92, 0.9],
      ])
        g.fillRect(x + pw * rx - 1.5, y + ph * ry - 1.5, 3, 3);
    }
  }
  g.globalAlpha = 1;
  // vạch cảnh báo vàng đen ở mép sàn
  const sh = U * 1.4;
  g.save();
  g.beginPath();
  g.rect(0, floorY - sh, w, sh);
  g.clip();
  g.fillStyle = "#1a1a1a";
  g.fillRect(0, floorY - sh, w, sh);
  g.fillStyle = "rgba(240,190,30,.75)";
  for (let x = -sh; x < w + sh; x += sh * 2) {
    g.beginPath();
    g.moveTo(x, floorY);
    g.lineTo(x + sh, floorY - sh);
    g.lineTo(x + sh * 2, floorY - sh);
    g.lineTo(x + sh, floorY);
    g.closePath();
    g.fill();
  }
  g.restore();
  // ống dẫn hai bên
  for (const x of [w * 0.03, w * 0.97]) {
    const gr = g.createLinearGradient(x - U * 1.2, 0, x + U * 1.2, 0);
    gr.addColorStop(0, "#1f222b");
    gr.addColorStop(0.5, "#5b6070");
    gr.addColorStop(1, "#1f222b");
    g.fillStyle = gr;
    g.fillRect(x - U * 1.2, 0, U * 2.4, floorY - sh);
  }
}

function lantern(c: CanvasRenderingContext2D, x: number, y: number, s: number, sway: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(sway);
  c.strokeStyle = "#7a5212";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(0, -y);
  c.lineTo(0, 0);
  c.stroke();
  const glow = c.createRadialGradient(0, s * 1.1, 0, 0, s * 1.1, s * 2.4);
  glow.addColorStop(0, "rgba(255,90,40,.35)");
  glow.addColorStop(1, "rgba(255,90,40,0)");
  c.fillStyle = glow;
  c.beginPath();
  c.arc(0, s * 1.1, s * 2.4, 0, Math.PI * 2);
  c.fill();
  const body = c.createRadialGradient(-s * 0.3, s * 0.8, 0, 0, s * 1.1, s);
  body.addColorStop(0, "#ff7a4a");
  body.addColorStop(1, "#b3141f");
  c.fillStyle = body;
  c.beginPath();
  c.ellipse(0, s * 1.1, s * 0.82, s, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#e3b341";
  c.fillRect(-s * 0.45, s * 0.05, s * 0.9, s * 0.18);
  c.fillRect(-s * 0.45, s * 1.97, s * 0.9, s * 0.18);
  c.strokeStyle = "#e3b341";
  c.beginPath();
  c.moveTo(0, s * 2.15);
  c.lineTo(0, s * 2.8);
  c.stroke();
  c.restore();
}

function vault(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, U: number): void {
  // nền đỏ ấm ngày Tết
  const warm = g.createRadialGradient(w / 2, floorY * 0.5, 0, w / 2, floorY * 0.5, w * 0.65);
  warm.addColorStop(0, "rgba(180,30,30,.22)");
  warm.addColorStop(1, "rgba(60,0,0,0)");
  g.fillStyle = warm;
  g.fillRect(0, 0, w, h);
  // cửa két tròn mờ phía sau
  const R = Math.min(w, h) * 0.28;
  const cx = w / 2;
  const cy = floorY - R * 0.95;
  g.globalAlpha = 0.22;
  const door = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 0, cx, cy, R);
  door.addColorStop(0, "#e9c46a");
  door.addColorStop(1, "#6b4a12");
  g.fillStyle = door;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#ffe08a";
  g.lineWidth = U * 0.5;
  for (const k of [0.92, 0.6]) {
    g.beginPath();
    g.arc(cx, cy, R * k, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2);
    g.lineTo(cx + Math.cos(a) * R * 0.55, cy + Math.sin(a) * R * 0.55);
    g.stroke();
  }
  g.globalAlpha = 1;
  // núi xu hai bên
  const r = rnd(9);
  for (const side of [0, 1]) {
    for (let i = 0; i < 26; i++) {
      const x = side ? w * (0.84 + r() * 0.15) : w * (0.01 + r() * 0.15);
      const y = floorY - r() * U * 6 * (1 - Math.abs((side ? (x / w - 0.92) : x / w - 0.08)) * 4);
      const cr = U * (1 + r() * 0.6);
      const cg = g.createLinearGradient(x - cr, y - cr, x + cr, y + cr);
      cg.addColorStop(0, "#fff1b8");
      cg.addColorStop(0.5, "#e7b23a");
      cg.addColorStop(1, "#8a5a0e");
      g.fillStyle = cg;
      g.beginPath();
      g.ellipse(x, y, cr, cr * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function dojo(g: CanvasRenderingContext2D, w: number, h: number, floorY: number, U: number): void {
  // vách giấy shoji mờ phía sau
  g.strokeStyle = "rgba(255,220,190,.10)";
  g.lineWidth = 1;
  const cell = U * 6;
  for (let x = w * 0.12; x < w * 0.88; x += cell) {
    g.beginPath();
    g.moveTo(x, h * 0.12);
    g.lineTo(x, floorY);
    g.stroke();
  }
  for (let y = h * 0.12; y < floorY; y += cell) {
    g.beginPath();
    g.moveTo(w * 0.12, y);
    g.lineTo(w * 0.88, y);
    g.stroke();
  }
  // cột gỗ hai bên + xà ngang
  for (const x of [w * 0.06, w * 0.94]) {
    const gr = g.createLinearGradient(x - U * 2, 0, x + U * 2, 0);
    gr.addColorStop(0, "#2a160c");
    gr.addColorStop(0.5, "#6e3e20");
    gr.addColorStop(1, "#2a160c");
    g.fillStyle = gr;
    g.fillRect(x - U * 2, 0, U * 4, floorY);
  }
  g.fillStyle = "#4a2814";
  g.fillRect(0, h * 0.1, w, U * 1.6);
  // chiếu tatami phối cảnh + làn né (3 làn)
  const fl = g.createLinearGradient(0, floorY, 0, h);
  fl.addColorStop(0, "rgba(150,140,80,.30)");
  fl.addColorStop(1, "rgba(60,50,20,.65)");
  g.fillStyle = fl;
  g.fillRect(0, floorY, w, h - floorY);
  g.strokeStyle = "rgba(40,30,10,.5)";
  for (let i = -6; i <= 6; i++) {
    g.beginPath();
    g.moveTo(w / 2 + i * w * 0.08, floorY);
    g.lineTo(w / 2 + i * w * 0.2, h);
    g.stroke();
  }
  g.strokeStyle = "rgba(255,120,170,.35)";
  g.lineWidth = U * 0.3;
  for (const k of [-1, 1]) {
    g.beginPath();
    g.moveTo(w / 2 + k * w * 0.12, floorY);
    g.lineTo(w / 2 + k * w * 0.3, h);
    g.stroke();
  }
}
