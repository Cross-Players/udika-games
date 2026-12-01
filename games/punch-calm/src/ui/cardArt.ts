/**
 * MINH HOẠ THẺ CHỌN TRÒ — vẽ bằng Canvas 2D theo đúng phong cách đang dùng (Người lớn / Trẻ em), thay cho emoji.
 * Mỗi trò một cảnh nhỏ: nền chủ đề + vật thể 3D đặc trưng của trò đó. Không ảnh ngoài, không thương hiệu khác.
 */
import type { GameModeKey } from "../challenge/schema";
import { block, coin, coinStack, crown, dark, drawBuddy, drawFace, light, softShadow, starPath, sunburst } from "../art/party";
import { chest, envelope } from "../modes/itemsDraw";
import { drawGiftBox, drawGlove, drawSpring } from "../modes/glovesFx";
import { THEMES } from "../modes/stage";

const ADULT_BG: Record<GameModeKey, [string, string]> = {
  clown: ["#3b1450", "#120626"],
  bag: ["#0f2a5c", "#070d24"],
  rush: ["#0b3b4a", "#051824"],
  smash: ["#4a2210", "#170804"],
  boss: ["#3a0f5c", "#110424"],
  hunt: ["#4a3405", "#160f02"],
  dodge: ["#4a0f34", "#170412"],
};

export function drawCardArt(cv: HTMLCanvasElement, mode: GameModeKey, kids: boolean, clownImg?: HTMLImageElement | null): void {
  const c = cv.getContext("2d");
  if (!c) return;
  const W = cv.width;
  const H = cv.height;
  c.clearRect(0, 0, W, H);
  // nền
  if (kids) {
    const th = THEMES[mode === "clown" ? "smash" : mode] ?? THEMES.smash;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(0.6, th.sky[1]);
    g.addColorStop(1, th.sky[2]);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    sunburst(c, W / 2, H * 0.55, W, "rgba(255,255,255,.16)", 18);
    // sàn caro
    c.fillStyle = th.floorTop[0];
    c.fillRect(0, H * 0.82, W, H * 0.06);
    c.fillStyle = th.floorFront[0];
    c.fillRect(0, H * 0.88, W, H * 0.12);
  } else {
    const [a, b] = ADULT_BG[mode];
    const g = c.createRadialGradient(W / 2, H * 0.35, 10, W / 2, H * 0.5, W * 0.75);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // 2 spotlight
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const sx of [0.3, 0.7]) {
      const sg = c.createLinearGradient(W * sx, 0, W * sx, H);
      sg.addColorStop(0, "rgba(255,255,255,.14)");
      sg.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = sg;
      c.beginPath();
      c.moveTo(W * sx - 8, 0);
      c.lineTo(W * sx + 8, 0);
      c.lineTo(W * sx + W * 0.18, H);
      c.lineTo(W * sx - W * 0.18, H);
      c.fill();
    }
    c.restore();
    // sàn phát sáng
    const fg = c.createLinearGradient(0, H * 0.84, 0, H);
    fg.addColorStop(0, "rgba(255,255,255,.16)");
    fg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = fg;
    c.fillRect(0, H * 0.84, W, H * 0.16);
  }
  const fy = H * 0.86;
  const S = H * 0.62;
  switch (mode) {
    case "clown": {
      drawGiftBox(c, W / 2, fy, S * 0.75, "#ff6b3d", "", 0, 0);
      if (clownImg && clownImg.complete && clownImg.naturalWidth) {
        const s = (S * 0.85) / clownImg.naturalHeight;
        c.drawImage(clownImg, W / 2 - (clownImg.naturalWidth * s) / 2, fy - S * 0.62 - S * 0.75, clownImg.naturalWidth * s, clownImg.naturalHeight * s);
      } else if (kids) drawBuddy(c, W / 2, fy - S * 0.6, S * 0.7, { color: "#ffd23a", hat: "party", noShadow: true });
      break;
    }
    case "bag": {
      const bw = S * 0.42;
      const bh = S * 0.8;
      c.strokeStyle = "#fff";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(W / 2, 0);
      c.lineTo(W / 2, H * 0.12);
      c.stroke();
      const cx = W / 2;
      const cy = H * 0.12 + bh / 2;
      c.save();
      c.translate(cx, cy);
      c.rotate(-0.12);
      c.beginPath();
      c.roundRect(-bw / 2, -bh / 2, bw, bh, bw * 0.46);
      const col = kids ? "#3d8bff" : "#c81e3a";
      const gg = c.createRadialGradient(-bw * 0.22, -bh * 0.28, 4, 0, 0, bh * 0.62);
      gg.addColorStop(0, light(col, 0.55));
      gg.addColorStop(0.45, col);
      gg.addColorStop(1, dark(col, 0.4));
      c.fillStyle = gg;
      c.fill();
      c.fillStyle = dark(col, 0.45);
      c.fillRect(-bw / 2, -bh * 0.38, bw, bh * 0.07);
      c.fillRect(-bw / 2, bh * 0.32, bw, bh * 0.07);
      c.fillStyle = "rgba(255,255,255,.6)";
      c.beginPath();
      c.ellipse(-bw * 0.2, -bh * 0.28, bw * 0.1, bh * 0.05, -0.5, 0, Math.PI * 2);
      c.fill();
      if (kids) drawFace(c, 0, -bh * 0.12, bw * 0.95, bh * 0.62, col, "shout", 0.4);
      c.restore();
      drawGlove(c, cx - bw * 1.05, cy + bh * 0.05, S * 0.17, -1.2, "#E8384F", -1);
      break;
    }
    case "rush": {
      const R = S * 0.42;
      const cy = H * 0.46;
      const rings = kids ? ["#ff4fb8", "#ffffff", "#ff4fb8", "#ffffff", "#ffd23a"] : ["#22d3ee", "#ffffff", "#22d3ee", "#ffffff", "#ffc53d"];
      c.fillStyle = "#cfd6e2";
      c.fillRect(W / 2 - 4, cy, 8, fy - cy);
      rings.forEach((rc, i) => {
        const rr = R * (1 - i * 0.19);
        c.beginPath();
        c.arc(W / 2, cy, rr, 0, Math.PI * 2);
        const g = c.createRadialGradient(W / 2 - rr * 0.3, cy - rr * 0.35, 2, W / 2, cy, rr);
        g.addColorStop(0, light(rc, 0.4));
        g.addColorStop(1, rc === "#ffffff" ? "#dfe4ee" : dark(rc, 0.25));
        c.fillStyle = g;
        c.fill();
      });
      // phi tiêu / tia trúng
      c.save();
      c.translate(W / 2 + R * 0.08, cy - R * 0.05);
      c.rotate(-0.6);
      c.fillStyle = "#ffd23a";
      c.fillRect(0, -3, R * 1.1, 6);
      c.fillStyle = kids ? "#7ed321" : "#ff4f6a";
      c.beginPath();
      c.moveTo(R * 1.1, 0);
      c.lineTo(R * 1.35, -R * 0.14);
      c.lineTo(R * 1.35, R * 0.14);
      c.fill();
      c.restore();
      if (kids) drawBuddy(c, W * 0.2, fy, S * 0.5, { color: "#7ed321", hat: "ears", noShadow: false, wave: true, now: 300 });
      break;
    }
    case "smash": {
      const b = S * 0.3;
      const cols = kids ? ["#ff4fb8", "#3d8bff", "#ffd23a", "#7ed321", "#a45cff"] : ["#c81e3a", "#9aa8bd", "#d9692f", "#6b7486", "#ffc53d"];
      const pos: [number, number][] = [[-1.05, 0], [0, 0], [1.05, 0], [-0.52, -0.82], [0.52, -0.82]];
      pos.forEach(([px, py], i) => block(c, W / 2 + px * b - b / 2, fy - b * 0.7 + py * b, b, b * 0.7, b * 0.3, cols[i], dark(cols[i], 0.25)));
      // khối đang vỡ: mảnh văng
      c.fillStyle = cols[2];
      for (let i = 0; i < 6; i++) {
        c.save();
        c.translate(W / 2 + b * (0.2 + i * 0.22), fy - b * (1.6 + (i % 3) * 0.35));
        c.rotate(i);
        c.fillRect(-b * 0.08, -b * 0.06, b * 0.16, b * 0.12);
        c.restore();
      }
      break;
    }
    case "boss": {
      if (kids) drawBuddy(c, W / 2, fy, S * 0.95, { color: "#a45cff", hat: "crown", gloves: true, belt: true, armsUp: true, face: "shout", now: 0 });
      else {
        // biểu tượng trùm: vương miện vàng + thanh máu + 2 găng
        crown(c, W / 2, H * 0.36, S * 0.32);
        c.fillStyle = "#fff";
        c.beginPath();
        c.roundRect(W * 0.25, H * 0.56, W * 0.5, H * 0.08, H * 0.04);
        c.fill();
        const hg = c.createLinearGradient(W * 0.25, 0, W * 0.75, 0);
        hg.addColorStop(0, "#ff3b7a");
        hg.addColorStop(1, "#ffd23a");
        c.fillStyle = hg;
        c.beginPath();
        c.roundRect(W * 0.26, H * 0.57, W * 0.3, H * 0.06, H * 0.03);
        c.fill();
        drawGlove(c, W * 0.2, H * 0.72, S * 0.16, 0.6, "#E8384F", 1);
        drawGlove(c, W * 0.8, H * 0.72, S * 0.16, -0.6, "#3D8BFF", -1);
      }
      break;
    }
    case "hunt": {
      coinStack(c, W * 0.22, fy, S * 0.16, 6, "#ffc21a");
      coinStack(c, W * 0.8, fy, S * 0.16, 8, "#ffc21a");
      chest(c, W / 2, fy - S * 0.38, S * 0.3, 0);
      envelope(c, W * 0.3, H * 0.32, S * 0.15);
      coin(c, W * 0.72, H * 0.28, S * 0.13, 0.8, "đ");
      break;
    }
    case "dodge": {
      const m = drawGiftBox(c, W * 0.22, fy, S * 0.55, "#ff4fb8", "", 0, 0);
      drawSpring(c, m.mouthX, m.mouthY, W * 0.52, H * 0.36, S * 0.07);
      drawGlove(c, W * 0.6, H * 0.3, S * 0.2, Math.atan2(H * 0.3 - m.mouthY, W * 0.6 - m.mouthX) + Math.PI / 2, "#E8384F", -1);
      if (kids) drawBuddy(c, W * 0.82, fy, S * 0.55, { color: "#ffb347", face: "hit", hat: "party", noShadow: false });
      else {
        // vệt nhoè trúng đòn
        c.strokeStyle = "rgba(255,255,255,.6)";
        c.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = -0.6 + i * 0.25;
          c.beginPath();
          c.moveTo(W * 0.72 + Math.cos(a) * 20, H * 0.32 + Math.sin(a) * 20);
          c.lineTo(W * 0.72 + Math.cos(a) * 48, H * 0.32 + Math.sin(a) * 48);
          c.stroke();
        }
      }
      break;
    }
  }
  // lấp lánh
  c.save();
  for (let i = 0; i < 5; i++) {
    c.translate(0, 0);
    c.save();
    c.translate(W * ((i * 37) % 100) / 100, H * (0.1 + ((i * 23) % 40) / 100));
    starPath(c, 4 + (i % 3) * 2);
    c.fillStyle = "rgba(255,255,255,.75)";
    c.fill();
    c.restore();
  }
  c.restore();
  softShadow(c, W / 2, fy + 4, W * 0.3, 6, 0);
}
