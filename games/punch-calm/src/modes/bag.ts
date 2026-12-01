import { t } from "../i18n";
import type { ChallengeTarget, GameModeKey } from "../challenge/schema";
import { BaseMode } from "./base";
import { dark, drawFace, light, printOn } from "../art/party";
import { KIDS } from "../ui/style";
import type { ModeEngine, ModeOutcome, ModeTick, PunchProbe, Rect } from "./types";

/**
 * BOXING BAG — bao cát treo, mỗi bao mang một thông điệp (mục tiêu của thử thách).
 * Mỗi cú trúng trừ HP, bao lắc theo hướng cú đấm (con lắc lò xo), méo khi bị đấm.
 * HP về 0 → bao BAY ĐI (không đấm được trong lúc bay) → bao mới với thông điệp tiếp theo rơi xuống.
 */
interface Bag {
  anchorX: number;
  anchorY: number;
  len: number;
  bw: number;
  bh: number;
  angle: number;
  vel: number;
  squash: number;
  target: ChallengeTarget | null;
  hp: number;
  maxHp: number;
  state: "in" | "ready" | "fly";
  stateAt: number;
  since: number;
  flyDir: number;
  hitFlash: number;
}

const FLY_MS = 650;
const IN_MS = 450;

export class BoxingBagMode extends BaseMode implements ModeEngine {
  readonly key: GameModeKey = "bag";
  private bags: Bag[] = [];
  private cleared = new Set<string>();
  private totalHits = 0;
  private swayT = 0;

  protected onStart(now: number): void {
    this.cleared.clear();
    this.totalHits = 0;
    const n = Math.max(1, Math.min(this.c.gameplay.bagCount, 5));
    this.bags = Array.from({ length: n }, () => this.blankBag());
    this.onResize();
    for (const b of this.bags) this.load(b, now);
  }

  private blankBag(): Bag {
    return { anchorX: 0, anchorY: 0, len: 0, bw: 0, bh: 0, angle: 0, vel: 0, squash: 0, target: null, hp: 1, maxHp: 1, state: "in", stateAt: 0, since: 0, flyDir: 1, hitFlash: 0 };
  }

  protected onResize(): void {
    const a = this.area;
    const n = this.bags.length || 1;
    const gp = this.c?.gameplay;
    const scale = gp?.targetScale ?? 1;
    const shapeK = gp?.bagShape === "round" ? { w: 1, h: 1.1 } : gp?.bagShape === "tall" ? { w: 0.7, h: 2 } : { w: 0.78, h: 1.6 };
    const slot = a.w / n;
    let bw = Math.min(slot * 0.62, a.h * 0.32) * scale;
    let bh = bw * shapeK.h / shapeK.w;
    const maxH = a.h * 0.62;
    if (bh > maxH) {
      bw *= maxH / bh;
      bh = maxH;
    }
    this.bags.forEach((b, i) => {
      b.anchorX = a.x + slot * (i + 0.5);
      b.anchorY = a.y;
      b.len = a.h * 0.14;
      b.bw = bw * (b.target?.size ?? 1);
      b.bh = bh * (b.target?.size ?? 1);
    });
  }

  private load(b: Bag, now: number): void {
    const nt = this.nextTarget();
    b.target = nt?.t ?? null;
    b.maxHp = b.hp = Math.max(1, b.target?.hp ?? 100);
    b.state = "in";
    b.stateAt = now;
    b.angle = 0;
    b.vel = 0;
    this.onResize();
  }

  /** tâm bao (đã tính góc lắc) */
  private center(b: Bag, now: number): { x: number; y: number } {
    let drop = 0;
    if (b.state === "in") drop = -(1 - Math.min(1, (now - b.stateAt) / IN_MS)) * (b.len + b.bh + this.area.y + 40);
    const L = b.len + b.bh / 2;
    let x = b.anchorX + Math.sin(b.angle) * L;
    let y = b.anchorY + Math.cos(b.angle) * L + drop;
    if (b.state === "fly") {
      const k = (now - b.stateAt) / FLY_MS;
      x += b.flyDir * k * this.w * 0.7;
      y -= Math.sin(k * Math.PI * 0.8) * this.h * 0.35;
    }
    return { x, y };
  }

  update(now: number, _elapsedMs: number, _durationMs: number, speed: number): ModeTick {
    const dt = 16 / 1000;
    this.swayT += dt;
    // dao động: lò xo xoắn + cản, và gió nhẹ tăng theo cấp (bao di chuyển = khó hơn)
    const sway = Math.min(0.12, (speed - 1) * 0.08) * this.c.gameplay.ramp;
    for (const b of this.bags) {
      const target = Math.sin(this.swayT * 1.3 + b.anchorX) * sway;
      b.vel += (-(b.angle - target) * 18 - b.vel * 3.2) * dt;
      b.angle += b.vel * dt;
      b.angle = Math.max(-0.9, Math.min(0.9, b.angle));
      b.squash *= 0.86;
      if (b.state === "in" && now - b.stateAt >= IN_MS) {
        b.state = "ready";
        b.since = now;
      }
      if (b.state === "fly" && now - b.stateAt >= FLY_MS) this.load(b, now);
    }
    const g = this.c.gameplay;
    let won = false;
    if (g.winCondition === "hits") won = this.totalHits >= g.targetHits;
    else if (g.winCondition === "clear") won = this.c.targets.length > 0 && this.c.targets.every((t) => this.cleared.has(t.id));
    return { spawned: 0, missed: 0, won };
  }

  punch(p: PunchProbe, now: number, damage: number): ModeOutcome {
    let best: Bag | null = null;
    let bd = Infinity;
    for (const b of this.bags) {
      if (b.state !== "ready") continue;
      const c = this.center(b, p.time);
      // hitbox: ellipse thân bao (không tính dây xích / móc treo)
      const rx = b.bw / 2 + p.pad;
      const ry = b.bh / 2 + p.pad;
      const pts: [number, number][] = [[p.x, p.y]];
      if (p.fromX !== undefined && p.fromY !== undefined) pts.push([(p.fromX + p.x) / 2, (p.fromY + p.y) / 2]);
      const inside = pts.some(([x, y]) => ((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2 <= 1);
      if (!inside) continue;
      const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    if (!best) return { kind: "whiff", hadTarget: this.bags.some((b) => b.state === "ready") };
    const b = best;
    const t = b.target!;
    const c = this.center(b, now);
    const dealt = Math.min(b.hp, damage);
    b.hp -= damage;
    b.vel += p.dir * (2.2 + Math.min(2, damage / Math.max(1, b.maxHp)) * 2);
    b.squash = 1;
    b.hitFlash = now;
    this.totalHits++;
    const broke = b.hp <= 0;
    if (broke) {
      b.state = "fly";
      b.stateAt = now;
      b.flyDir = p.dir || 1;
      this.cleared.add(t.id);
      this.fx.burst(c.x, c.y, t.color, now, 22, "rect", 1.4);
    }
    return { kind: "hit", hitId: this.hitSeq++, target: t, x: p.x, y: p.y, damage: dealt, broke, dropX: c.x, dropY: c.y, since: b.since };
  }

  cancel(): number {
    return 0; // bao không "hết hạn" — tạm dừng không làm mất gì
  }

  punchable(): boolean {
    return this.bags.some((b) => b.state === "ready");
  }

  obstacles(): Rect[] {
    // gồm cả thanh HP dưới đáy bao + biên lắc ngang — vật phẩm thưởng không rơi đè lên thanh HP
    const pad = this.u * 0.25;
    return this.bags.map((b) => ({ x: b.anchorX - b.bw / 2 - pad, y: b.anchorY, w: b.bw + pad * 2, h: b.len + b.bh + this.u * 0.95 }));
  }

  progress(): { label: string; value: number; color: string } | null {
    const g = this.c.gameplay;
    if (g.winCondition === "hits") return { label: t("play.bagHits", { n: this.totalHits, total: g.targetHits }), value: this.totalHits / g.targetHits, color: "#f59e0b" };
    if (g.winCondition === "clear") return { label: t("play.bagCleared", { n: this.cleared.size, total: this.c.targets.length }), value: this.cleared.size / Math.max(1, this.c.targets.length), color: "#ef4444" };
    return null;
  }

  nextHint(): string {
    // chữ đã in ngay trên từng bao → không lặp lại danh sách ở dòng gợi ý (đỡ rối, đỡ che màn)
    return "";
  }

  draw(c: CanvasRenderingContext2D, now: number): void {
    // xà treo: thanh kẹo hồng bóng
    const a = this.area;
    const by = a.y - this.u * 0.1;
    c.save();
    c.beginPath();
    c.roundRect(a.x + a.w * 0.03, by - this.u * 0.32, a.w * 0.94, this.u * 0.5, this.u * 0.25);
    const g = c.createLinearGradient(0, by - this.u * 0.32, 0, by + this.u * 0.18);
    if (KIDS) {
      g.addColorStop(0, "#ffb3e6");
      g.addColorStop(0.5, "#ff4fb8");
      g.addColorStop(1, "#b8107a");
    } else {
      // Người lớn: xà thép phòng tập (kim loại xước + đinh tán)
      g.addColorStop(0, "#c9ced8");
      g.addColorStop(0.45, "#6b7080");
      g.addColorStop(1, "#2a2d36");
    }
    c.fillStyle = g;
    c.fill();
    c.fillStyle = KIDS ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.28)";
    c.fillRect(a.x + a.w * 0.05, by - this.u * 0.26, a.w * 0.9, this.u * 0.1);
    if (!KIDS) {
      c.fillStyle = "#1c1e25";
      for (let x = a.x + a.w * 0.06; x < a.x + a.w * 0.95; x += a.w * 0.08) {
        c.beginPath();
        c.arc(x, by - this.u * 0.07, Math.max(1.5, this.u * 0.06), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
    // bóng đổ trên sàn dưới mỗi bao (nhỏ & nhạt khi bao lắc xa / bay) — vật không lơ lửng vô lý
    const floor = a.y + a.h;
    for (const b of this.bags) {
      if (!b.target || b.state === "fly") continue;
      const ctr = this.center(b, now);
      const dist = Math.max(0, floor - (ctr.y + b.bh / 2));
      const k = Math.max(0.25, 1 - dist / (a.h * 0.9));
      c.save();
      c.globalAlpha = 0.28 * k;
      c.fillStyle = "#000";
      c.beginPath();
      c.ellipse(ctr.x, floor - this.u * 0.2, b.bw * 0.6 * (0.6 + 0.4 * k), this.u * 0.28, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    for (const b of this.bags) this.drawBag(c, b, now);
  }

  /** Bao cát mũm mĩm 3D có mặt biểu cảm: cười → hét (HP < 60%) → choáng khi trúng / bay */
  private drawBag(c: CanvasRenderingContext2D, b: Bag, now: number): void {
    const t = b.target;
    if (!t) return;
    const ctr = this.center(b, now);
    const topX = ctr.x - Math.sin(b.angle) * (b.bh / 2);
    const topY = ctr.y - Math.cos(b.angle) * (b.bh / 2);
    if (b.state !== "fly" && !KIDS) {
      // Người lớn: xích thép (mắt xích xen kẽ ngang / dọc)
      const len = Math.hypot(topX - b.anchorX, topY - b.anchorY);
      const ang = Math.atan2(topY - b.anchorY, topX - b.anchorX);
      const link = Math.max(6, this.u * 0.34);
      c.save();
      c.translate(b.anchorX, b.anchorY);
      c.rotate(ang);
      c.lineWidth = Math.max(1.5, this.u * 0.06);
      // 2 nét vẽ cho cả sợi xích (mắt ngang / mắt dọc) — không vẽ từng mắt một lần
      for (const odd of [0, 1]) {
        c.strokeStyle = odd ? "#8d92a0" : "#c9ced8";
        c.beginPath();
        for (let d = 0, i = 0; d < len; d += link * 0.78, i++) {
          if (i % 2 !== odd) continue;
          c.moveTo(d + link, 0);
          c.ellipse(d + link / 2, 0, link / 2, link * (odd ? 0.12 : 0.28), 0, 0, Math.PI * 2);
        }
        c.stroke();
      }
      c.restore();
    }
    if (b.state !== "fly") {
      c.save();
      c.strokeStyle = "#ffffff";
      c.lineWidth = Math.max(3, this.u * 0.1);
      c.beginPath();
      c.moveTo(b.anchorX, b.anchorY);
      if (KIDS) c.lineTo(topX, topY);
      c.stroke();
      c.fillStyle = "#ffd23a";
      c.beginPath();
      c.arc(b.anchorX, b.anchorY, Math.max(4, this.u * 0.16), 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    const flying = b.state === "fly";
    // vệt sáng khi văng
    if (flying) {
      const k = Math.min(1, (now - b.stateAt) / 650);
      c.save();
      c.globalAlpha = 0.55 * (1 - k);
      c.strokeStyle = "#fff";
      c.lineCap = "round";
      c.lineWidth = b.bw * 0.7;
      c.beginPath();
      c.moveTo(ctr.x - b.flyDir * b.bw * 1.4, ctr.y + b.bh * 0.3);
      c.lineTo(ctr.x, ctr.y);
      c.stroke();
      c.restore();
    }
    c.save();
    c.translate(ctr.x, ctr.y);
    c.rotate(-b.angle + (flying ? (now - b.stateAt) * 0.01 * b.flyDir : 0));
    const sq = b.squash;
    c.scale(1 + sq * 0.14, 1 - sq * 0.1);
    const w = b.bw;
    const h = b.bh;
    const col = t.color;
    const img = this.img(t.image);
    const shape = this.c.gameplay.bagShape;
    const path = () => {
      c.beginPath();
      if (shape === "round") c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      else c.roundRect(-w / 2, -h / 2, w, h, w * 0.46);
    };
    path();
    const gg = c.createRadialGradient(-w * 0.22, -h * 0.28, w * 0.05, 0, 0, Math.max(w, h) * 0.62);
    gg.addColorStop(0, light(col, 0.55));
    gg.addColorStop(0.45, col);
    gg.addColorStop(1, dark(col, 0.38));
    c.fillStyle = gg;
    c.fill();
    c.save();
    path();
    c.clip();
    if (img) {
      const iw = (img as HTMLImageElement).width || w;
      const ih = (img as HTMLImageElement).height || h;
      const s = Math.max(w / iw, h / ih) * 0.9;
      c.globalAlpha = 0.9;
      c.drawImage(img, (-iw * s) / 2, (-ih * s) / 2, iw * s, ih * s);
      c.globalAlpha = 1;
    }
    // CHỮ IN LÊN THÂN BAO (uốn theo thân trụ, nằm dưới lớp phản quang → như in thật). Trẻ em: dưới mặt; người lớn: giữa thân.
    if (t.label) {
      const face = !img && KIDS;
      printOn(c, t.label.toUpperCase(), 0, face ? h * 0.185 : 0, w * 0.86, face ? h * 0.27 : h * 0.62, { fill: "#ffffff", stroke: dark(col, 0.5), maxPx: Math.max(12, Math.min(this.u * 0.9, w * 0.24)) * (this.c.gameplay.labelScale ?? 1), minPx: 9 }, shape === "round" ? 0.6 : 0.85);
    }
    const rim = c.createLinearGradient(w * 0.2, 0, w * 0.5, 0);
    rim.addColorStop(0, "rgba(255,255,255,0)");
    rim.addColorStop(1, "rgba(255,255,255,.5)");
    c.fillStyle = rim;
    c.fillRect(0, -h / 2, w / 2, h);
    // đai trên / dưới
    c.fillStyle = dark(col, 0.45);
    c.fillRect(-w / 2, -h * 0.4, w, h * 0.07);
    c.fillRect(-w / 2, h * 0.34, w, h * 0.07);
    c.fillStyle = "rgba(255,255,255,.25)";
    c.fillRect(-w / 2, -h * 0.4, w, h * 0.02);
    // CHẤT DA: 2 đường may dọc + chỉ khâu nét đứt trên đai (bản Trẻ em nhạt hơn)
    c.save();
    c.setLineDash([Math.max(2, w * 0.04), Math.max(2, w * 0.035)]);
    c.lineWidth = Math.max(1, w * 0.012);
    c.strokeStyle = KIDS ? "rgba(255,255,255,.28)" : "rgba(255,240,220,.38)";
    // một nét vẽ cho tất cả đường may (rẻ hơn 6 nét đứt riêng)
    c.beginPath();
    for (const sx of [-0.42, 0.42]) {
      c.moveTo(sx * w, -h * 0.33);
      c.quadraticCurveTo(sx * w * 1.06, 0, sx * w, h * 0.33);
    }
    for (const sy of [-0.395, -0.335, 0.345, 0.405]) {
      c.moveTo(-w / 2, sy * h);
      c.lineTo(w / 2, sy * h);
    }
    c.stroke();
    c.restore();
    // nếp da theo chiều dọc (bóng tối mảnh)
    if (!KIDS) {
      c.fillStyle = "rgba(0,0,0,.12)";
      for (const sx of [-0.12, 0.14]) c.fillRect(sx * w, -h * 0.33, w * 0.02, h * 0.66);
    }
    // vết nứt theo HP
    const k = b.maxHp > 0 ? b.hp / b.maxHp : 1;
    const cracks = k <= 0.3 ? 3 : k <= 0.6 ? 2 : k < 1 ? 1 : 0;
    c.strokeStyle = "rgba(60,10,40,.5)";
    c.lineWidth = Math.max(1.5, w * 0.02);
    c.lineCap = "round";
    const CR = [[-0.3, -0.25, -0.12, -0.1, -0.22, 0.05], [0.28, 0.02, 0.12, 0.14, 0.22, 0.28], [-0.1, 0.18, 0.04, 0.26, -0.06, 0.32]];
    for (let i = 0; i < cracks; i++) {
      const q = CR[i];
      c.beginPath();
      c.moveTo(q[0] * w, q[1] * h);
      c.lineTo(q[2] * w, q[3] * h);
      c.lineTo(q[4] * w, q[5] * h);
      c.stroke();
    }
    c.restore();
    // phản quang
    c.fillStyle = "rgba(255,255,255,.7)";
    c.beginPath();
    c.ellipse(-w * 0.22, -h * 0.3, w * 0.1, h * 0.045, -0.5, 0, Math.PI * 2);
    c.fill();
    // mặt
    if (!img && KIDS) {
      const face = flying || now - b.hitFlash < 260 ? (flying ? "dizzy" : "hit") : k < 0.6 ? "shout" : "happy";
      drawFace(c, 0, -h * 0.23, w * 0.9, h * 0.5, col, face, Math.sin(now / 600 + b.anchorX) * 0.6);
    }
    // chớp trắng khi trúng
    if (now - b.hitFlash < 90) {
      c.fillStyle = "rgba(255,255,255,.4)";
      path();
      c.fill();
    }
    c.restore();
    // thanh HP dạng viên thuốc trắng
    if (b.state === "ready" && b.maxHp > 0) {
      const bw = w * 0.9;
      const y = ctr.y + h / 2 + this.u * 0.35;
      const hh = Math.max(8, this.u * 0.3);
      const kk = Math.max(0, b.hp / b.maxHp);
      c.save();
      c.beginPath();
      c.roundRect(ctr.x - bw / 2 - 3, y - 3, bw + 6, hh + 6, hh);
      c.fillStyle = "#fff";
      c.fill();
      c.beginPath();
      c.roundRect(ctr.x - bw / 2, y, bw * kk, hh, hh / 2);
      const hg = c.createLinearGradient(ctr.x - bw / 2, 0, ctr.x + bw / 2, 0);
      hg.addColorStop(0, kk > 0.5 ? "#45c80f" : kk > 0.25 ? "#ff9a0a" : "#ff3b4f");
      hg.addColorStop(1, kk > 0.5 ? "#a6f05a" : kk > 0.25 ? "#ffd23a" : "#ff8a9a");
      c.fillStyle = hg;
      c.fill();
      c.restore();
    }
  }
}
