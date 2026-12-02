import { fmtNum } from "../i18n";
import { UI_FONT } from "../ui/fonts";
import type { RewardSystem, LiveItem } from "./rewards";
import { coin, crown, dark, light, softShadow, starPath } from "../art/party";

type C = CanvasRenderingContext2D;

/**
 * VẬT PHẨM 3D (dùng chung mọi trò) — mỗi loại một hình riêng, nhận ra ngay từ xa:
 *  thưởng thường = xu vàng có độ dày · thưởng "bonus" = phong bì đỏ · cực hiếm = rương báu
 *  POWER = quả cầu bóng có chữ x2/x3 · GOLD = huy hiệu sao vàng · ENERGY = pin tia chớp · SUPER = găng đỏ.
 * Giá trị ghi trên nhãn trắng bo tròn bên dưới; vòng trắng quanh vật = thời gian còn lại.
 */
export function drawItems(c: C, rs: RewardSystem, now: number, images: Map<string, CanvasImageSource>): void {
  for (const it of rs.items) {
    const d = it.def;
    if (it.state === "collected") {
      const k = Math.min(1, (now - it.doneAt) / 350);
      if (k >= 1) continue;
      c.save();
      c.globalAlpha = 1 - k;
      c.translate(it.x, it.y - k * it.r);
      c.scale(1 + k * 0.6, 1 + k * 0.6);
      drawShape(c, it, 0, 0, it.r, now, images);
      c.restore();
      continue;
    }
    if (it.state === "expired") {
      const k = Math.min(1, (now - it.doneAt) / 300);
      if (k >= 1) continue;
      c.save();
      c.globalAlpha = (1 - k) * 0.6;
      c.translate(it.x, it.y + k * it.r);
      c.scale(1 - k * 0.5, 1 - k * 0.5);
      drawShape(c, it, 0, 0, it.r, now, images);
      c.restore();
      continue;
    }
    const left = it.expireAt - now;
    const blink = left < 700 && Math.floor(now / 90) % 2 === 0;
    const bob = Math.sin((now + it.uid * 300) / 260) * it.r * 0.08;
    const x = it.x;
    const y = it.y + bob;
    const r = it.r;
    c.save();
    if (blink) c.globalAlpha = 0.5;
    softShadow(c, x, it.y + r * 1.05, r * 0.85, r * 0.18, 0.28);
    if (d.rarity !== "common") {
      const glow = c.createRadialGradient(x, y, r * 0.4, x, y, r * (d.rarity === "epic" ? 2 : 1.6));
      glow.addColorStop(0, d.rarity === "epic" ? "rgba(255,240,150,.85)" : "rgba(255,255,255,.7)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = glow;
      c.beginPath();
      c.arc(x, y, r * 2, 0, Math.PI * 2);
      c.fill();
    }
    drawShape(c, it, x, y, r, now, images);
    // vòng thời gian còn lại
    const life = Math.max(1, it.expireAt - it.landAt);
    const k = Math.max(0, Math.min(1, left / life));
    c.lineCap = "round";
    c.lineWidth = Math.max(3, r * 0.1);
    c.strokeStyle = "rgba(255,255,255,.45)";
    c.beginPath();
    c.arc(x, y, r * 1.18, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = k > 0.3 ? "#ffffff" : "#ff3b4f";
    c.beginPath();
    c.arc(x, y, r * 1.18, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
    c.stroke();
    // nhãn giá trị
    const label = d.kind === "reward" ? fmtNum(d.value) : d.name;
    pill(c, label, x, y + r * 1.55, Math.max(12, r * 0.42), d.kind === "reward" ? "#ffb300" : d.color);
    c.restore();
  }
}

const pillWCache = new Map<string, number>();

function pill(c: C, text: string, x: number, y: number, size: number, border: string): void {
  const px = Math.round(size);
  c.font = `900 ${px}px ${UI_FONT}`;
  const pk = `${text}|${px}`;
  let tw = pillWCache.get(pk);
  if (tw === undefined) {
    if (pillWCache.size > 120) pillWCache.clear();
    tw = c.measureText(text).width;
    pillWCache.set(pk, tw);
  }
  const w = tw + size * 1.1;
  const h = size * 1.45;
  c.beginPath();
  c.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  c.fillStyle = "#fff";
  c.fill();
  c.lineWidth = Math.max(2, size * 0.16);
  c.strokeStyle = border;
  c.stroke();
  c.fillStyle = "#3b1478";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y + size * 0.04);
}

function orb(c: C, x: number, y: number, r: number, col: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
  g.addColorStop(0, light(col, 0.7));
  g.addColorStop(0.45, col);
  g.addColorStop(1, dark(col, 0.4));
  c.fillStyle = g;
  c.fill();
  c.lineWidth = Math.max(2, r * 0.08);
  c.strokeStyle = "#fff";
  c.stroke();
  c.fillStyle = "rgba(255,255,255,.75)";
  c.beginPath();
  c.ellipse(x - r * 0.38, y - r * 0.45, r * 0.25, r * 0.12, -0.7, 0, Math.PI * 2);
  c.fill();
}

function bolt(c: C, x: number, y: number, s: number, col = "#fff"): void {
  c.beginPath();
  c.moveTo(x + s * 0.15, y - s * 0.6);
  c.lineTo(x - s * 0.3, y + s * 0.08);
  c.lineTo(x, y + s * 0.08);
  c.lineTo(x - s * 0.15, y + s * 0.6);
  c.lineTo(x + s * 0.3, y - s * 0.1);
  c.lineTo(x, y - s * 0.1);
  c.closePath();
  c.fillStyle = col;
  c.fill();
  c.lineWidth = s * 0.06;
  c.strokeStyle = "rgba(0,0,0,.25)";
  c.stroke();
}

function drawShape(c: C, it: LiveItem, x: number, y: number, r: number, now: number, images: Map<string, CanvasImageSource>): void {
  const d = it.def;
  const img = d.image ? images.get(d.image) : null;
  if (img) {
    orb(c, x, y, r, d.color);
    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.84, 0, Math.PI * 2);
    c.clip();
    c.drawImage(img, x - r * 0.84, y - r * 0.84, r * 1.68, r * 1.68);
    c.restore();
    return;
  }
  if (d.kind === "reward") {
    if (d.rarity === "epic") return chest(c, x, y, r, now);
    if (d.category === "bonus") return envelope(c, x, y, r);
    return coin(c, x, y, r, 0.75 + 0.25 * Math.cos((now + it.uid * 400) / 380), "đ");
  }
  if (d.kind === "power") {
    orb(c, x, y, r, d.color || "#3d8bff");
    const m = Math.max(d.damageMult, d.scoreMult);
    c.font = `900 ${Math.round(r * 0.8)}px ${UI_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = r * 0.16;
    c.strokeStyle = dark(d.color || "#3d8bff", 0.5);
    c.strokeText(`x${m}`, x, y + r * 0.05);
    c.fillStyle = "#fff";
    c.fillText(`x${m}`, x, y + r * 0.05);
    return;
  }
  if (d.kind === "gold") {
    c.save();
    c.translate(x, y);
    c.rotate(Math.sin(now / 400) * 0.15);
    starPath(c, r * 1.05);
    const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, "#fffbd0");
    g.addColorStop(0.5, "#ffd23a");
    g.addColorStop(1, "#e08a00");
    c.fillStyle = g;
    c.fill();
    c.lineWidth = r * 0.12;
    c.strokeStyle = "#fff";
    c.stroke();
    c.font = `900 ${Math.round(r * 0.48)}px ${UI_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#8a4a00";
    c.fillText(`x${d.rewardMult}`, 0, r * 0.08);
    c.restore();
    return;
  }
  if (d.kind === "energy") {
    // pin năng lượng
    c.beginPath();
    c.roundRect(x - r * 0.55, y - r * 0.85, r * 1.1, r * 1.7, r * 0.25);
    const g = c.createLinearGradient(x - r * 0.55, 0, x + r * 0.55, 0);
    g.addColorStop(0, "#0ea5c4");
    g.addColorStop(0.4, "#a5f3fc");
    g.addColorStop(1, "#0b7a92");
    c.fillStyle = g;
    c.fill();
    c.lineWidth = r * 0.1;
    c.strokeStyle = "#fff";
    c.stroke();
    c.fillStyle = "#fff";
    c.fillRect(x - r * 0.22, y - r * 1.02, r * 0.44, r * 0.2);
    bolt(c, x, y, r * 1.1, "#ffe14d");
    return;
  }
  // SUPER: găng đỏ trên quả cầu tím
  orb(c, x, y, r, "#a45cff");
  c.save();
  c.translate(x, y);
  c.rotate(-0.3);
  c.beginPath();
  c.ellipse(0, -r * 0.05, r * 0.5, r * 0.42, 0, 0, Math.PI * 2);
  const gg = c.createRadialGradient(-r * 0.2, -r * 0.2, 1, 0, 0, r * 0.5);
  gg.addColorStop(0, "#ff9a9a");
  gg.addColorStop(0.5, "#ff2d3d");
  gg.addColorStop(1, "#9e0016");
  c.fillStyle = gg;
  c.fill();
  c.fillStyle = "#fff";
  c.fillRect(-r * 0.32, r * 0.3, r * 0.64, r * 0.16);
  c.restore();
}

export function envelope(c: C, x: number, y: number, r: number): void {
  const w = r * 1.5;
  const h = r * 1.9;
  c.save();
  c.translate(x, y);
  c.rotate(-0.12);
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, r * 0.16);
  const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, "#ff4d5e");
  g.addColorStop(0.5, "#e8142e");
  g.addColorStop(1, "#a3001a");
  c.fillStyle = g;
  c.fill();
  c.lineWidth = r * 0.08;
  c.strokeStyle = "#ffd23a";
  c.stroke();
  c.beginPath();
  c.moveTo(-w / 2, -h / 2 + r * 0.1);
  c.quadraticCurveTo(0, -h * 0.05, w / 2, -h / 2 + r * 0.1);
  c.strokeStyle = "rgba(255,210,58,.9)";
  c.stroke();
  c.beginPath();
  c.arc(0, h * 0.05, r * 0.34, 0, Math.PI * 2);
  c.fillStyle = "#ffd23a";
  c.fill();
  c.fillStyle = "#b80018";
  c.font = `900 ${Math.round(r * 0.45)}px ${UI_FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("福", 0, h * 0.06);
  c.fillStyle = "rgba(255,255,255,.35)";
  c.fillRect(-w / 2 + r * 0.14, -h / 2 + r * 0.14, r * 0.14, h * 0.6);
  c.restore();
}

export function chest(c: C, x: number, y: number, r: number, now: number): void {
  const w = r * 2;
  const h = r * 1.35;
  c.save();
  c.translate(x, y + r * 0.15);
  // thân rương
  c.beginPath();
  c.roundRect(-w / 2, -h * 0.15, w, h * 0.75, r * 0.12);
  const g = c.createLinearGradient(0, -h * 0.15, 0, h * 0.6);
  g.addColorStop(0, "#c0742e");
  g.addColorStop(1, "#7a3f0e");
  c.fillStyle = g;
  c.fill();
  // nắp mở + ánh vàng
  const glow = c.createRadialGradient(0, -h * 0.2, 1, 0, -h * 0.2, r * 1.3);
  glow.addColorStop(0, "rgba(255,245,170,.95)");
  glow.addColorStop(1, "rgba(255,245,170,0)");
  c.fillStyle = glow;
  c.beginPath();
  c.arc(0, -h * 0.2, r * 1.3, Math.PI, 0);
  c.fill();
  for (let i = -2; i <= 2; i++) coin(c, i * r * 0.32, -h * 0.2 - Math.abs(i) * -r * 0.04, r * 0.3, 0.8);
  c.beginPath();
  c.roundRect(-w / 2, -h * 0.65, w, h * 0.32, [r * 0.4, r * 0.4, r * 0.08, r * 0.08]);
  const lg = c.createLinearGradient(0, -h * 0.65, 0, -h * 0.33);
  lg.addColorStop(0, "#e08a3c");
  lg.addColorStop(1, "#9a5216");
  c.fillStyle = lg;
  c.fill();
  c.fillStyle = "#ffd23a";
  for (const fx of [-0.36, 0.36]) c.fillRect(fx * w - r * 0.08, -h * 0.65, r * 0.16, h * 1.1);
  c.beginPath();
  c.roundRect(-r * 0.18, -h * 0.25, r * 0.36, r * 0.36, r * 0.06);
  c.fill();
  c.restore();
  crown(c, x, y - r * 1.15 + Math.sin(now / 200) * r * 0.05, r * 0.42);
}
