import { t } from "../i18n";
import type { ChallengeTarget, GameModeKey } from "../challenge/schema";
import { BaseMode } from "./base";
import { roundRect } from "./fx";
import { dark, light, printOn, starPath } from "../art/party";
import { UI_FONT } from "../ui/fonts";
import { KIDS } from "../ui/style";
import { sfx } from "../audio/sfx";
import { ShardPool, brickSprite, crackState, drawCracks, drawWallFrame, faceOf, makeImpact, clearBrickCache, type CrackCache, type Impact } from "./crystalWall";

import { probeHitsRect, type ModeEngine, type ModeOutcome, type ModeTick, type PunchProbe, type Rect } from "./types";

let specialGlowCache: HTMLCanvasElement | null = null;
function specialGlowSprite(): HTMLCanvasElement {
  if (specialGlowCache) return specialGlowCache;
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  const rg = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  rg.addColorStop(0, "rgba(255,246,200,1)");
  rg.addColorStop(1, "rgba(255,200,60,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  specialGlowCache = cv;
  return cv;
}

/**
 * SMASH BREAKER — tường khối nhiều lớp. Mỗi khối có HP riêng (từ mục tiêu của thử thách).
 * Trạng thái hiển thị: 100% nguyên vẹn → ≤75% nứt nhẹ → ≤50% nứt nhiều → ≤25% rung cảnh báo → 0 vỡ.
 * Khối chỉ vỡ khi HP thực tế ≤ 0 (số cú = ⌈HP / sát thương⌉).
 */
interface Block {
  rect: Rect;
  target: ChallengeTarget;
  hp: number;
  maxHp: number;
  alive: boolean;
  brokeAt: number;
  hitAt: number;
  since: number;
  /** độ cứng: 0 thường · 1 đá cứng (×2,5 HP) · 2 thép tán đinh (×5 HP) — nhìn là biết, có số cú còn lại */
  tier: 0 | 1 | 2;
  /** vết nứt thật tại các điểm đã đấm (tối đa 4) — chỉ hình ảnh */
  impacts: Impact[];
  /** bộ đệm đường Path2D vết nứt (chỉ dựng lại khi thêm vết nứt / đổi cỡ) */
  crackCache: CrackCache | null;
  /** hướng cú đấm cuối (-1 / 1) — mảnh vỡ bay theo */
  dir: number;
}

/** Hệ số HP theo độ cứng, và tỉ lệ xuất hiện khối cứng / khối thép theo lớp (lớp sau khó hơn) */
const TIER_HP = [1, 2.5, 5] as const;
const TIER_CHANCE: [number, number][] = [
  [0.15, 0],
  [0.25, 0.1],
  [0.3, 0.18],
  [0.3, 0.28],
  [0.3, 0.35],
];

export class SmashBreakerMode extends BaseMode implements ModeEngine {
  readonly key: GameModeKey = "smash";
  private blocks: Block[] = [];
  layer = 0;
  private layerCleared = false;
  private allCleared = false;
  private nextLayerAt = 0;
  destroyed = 0;
  private labelPx = 14;
  /** mảnh vỡ / mảnh vụn / sóng xung kích — bể cố định, tái sử dụng */
  private readonly pool = new ShardPool(220);
  private wallAt = 0;
  private lastDraw = 0;
  /** khung bao quanh toàn bộ tường (để vẽ trụ / ray) */
  private wallBox = { x: 0, y: 0, w: 0, h: 0 };

  protected onStart(now: number): void {
    this.layer = 0;
    this.destroyed = 0;
    this.pool.clear();
    clearBrickCache();
    this.allCleared = false;
    this.buildWall(now);
  }

  /** HP của khối ở lớp thứ k: tăng dần theo lớp nếu có tốc độ tăng độ khó */
  private hpFor(t: ChallengeTarget): number {
    return Math.round(t.hp * (1 + this.layer * 0.2 * (this.c.gameplay.ramp - 0.5)));
  }

  private buildWall(now: number): void {
    const g = this.c.gameplay;
    const cols = g.columns;
    const rows = g.rows;
    this.blocks = [];
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const nt = this.nextTarget();
        if (!nt) continue;
        // khối vàng (đặc biệt) luôn là khối thường; các khối khác có thể là đá cứng / thép
        const hard = this.c.gameplay.wallHardness ?? 1;
        const [pHard0, pSteel0] = TIER_CHANCE[Math.min(this.layer, TIER_CHANCE.length - 1)];
        const pHard = Math.min(0.6, pHard0 * hard);
        const pSteel = Math.min(0.5, pSteel0 * hard);
        const roll = this.ctx.rng();
        const tier: 0 | 1 | 2 = nt.t.special ? 0 : roll < pSteel ? 2 : roll < pSteel + pHard ? 1 : 0;
        const hp = Math.max(1, Math.round(this.hpFor(nt.t) * TIER_HP[tier]));
        this.blocks.push({ rect: { x: 0, y: 0, w: 0, h: 0 }, target: nt.t, hp, maxHp: hp, alive: true, brokeAt: 0, hitAt: 0, since: now, tier, impacts: [], crackCache: null, dir: 1 });
      }
    this.layerCleared = false;
    this.wallAt = now;
    this.onResize();
  }

  protected onResize(): void {
    const g = this.c?.gameplay;
    if (!g) return;
    const a = this.area;
    // Màn hẹp (điện thoại dọc): tối đa 3 cột, thêm hàng → gạch đủ lớn để đấm và đủ chỗ cho chữ
    const n = Math.max(1, this.blocks.length || g.columns * g.rows);
    const cols = a.w < 600 ? Math.min(g.columns, 3) : g.columns;
    const rows = Math.ceil(n / cols);
    // TƯỜNG LIỀN KHỐI: khe vữa mảnh giữa các viên; tường ở GIỮA vùng chơi (không dồn lên trên, không chừa trống dưới),
    // chừa 2 bên cho trụ khung. Vùng va chạm = đúng hình viên gạch.
    const gap = Math.max(3, Math.min(a.w, a.h) * 0.006);
    const side = Math.max(24, a.w * 0.045);
    const wallW = (a.w - side * 2) * 0.96 * Math.min(1.05, g.targetScale);
    const wallH = Math.min(a.h * 0.8, a.h * 0.24 * rows) * Math.min(1.05, g.targetScale);
    const bw = (wallW - gap * (cols - 1)) / cols;
    const bh = (wallH - gap * (rows - 1)) / rows;
    const x0 = a.x + (a.w - wallW) / 2;
    const y0 = a.y + Math.max(a.h * 0.04, (a.h - wallH) * 0.42);
    this.wallBox = { x: x0, y: y0, w: wallW, h: wallH };
    this.blocks.forEach((b, i) => {
      const r = Math.floor(i / cols);
      const k = i % cols;
      // hàng cuối thiếu gạch → căn giữa
      const inRow = r === rows - 1 ? n - r * cols : cols;
      const off = ((cols - inRow) * (bw + gap)) / 2;
      b.rect = { x: x0 + off + k * (bw + gap), y: y0 + r * (bh + gap), w: bw, h: bh };
    });
    // MỌI viên gạch cùng một cỡ chữ (theo viên nhỏ nhất), tối đa 2 dòng, quá dài thì "…" — không bao giờ cắt chữ
    this.labelPx = Math.max(12, Math.min(bh * 0.2, bw * 0.15, this.u * 0.75));
  }

  update(now: number): ModeTick {
    const g = this.c.gameplay;
    if (!this.layerCleared && this.blocks.length && this.blocks.every((b) => !b.alive)) {
      this.layerCleared = true;
      this.nextLayerAt = now + 700;
      if (this.layer + 1 >= g.layers) this.allCleared = true;
      this.fx.bigMoment(this.area.x + this.area.w / 2, this.area.y + this.area.h * 0.4, now);
      this.fx.show(this.allCleared ? t("play.cleared") : t("play.wallDown", { n: this.layer + 1 }), this.allCleared ? "" : t("play.nextWall"), "#fde047", now, true);
    }
    if (this.layerCleared && now >= this.nextLayerAt && !(this.allCleared && g.winCondition === "clear")) {
      this.layer++;
      this.buildWall(now);
    }
    return { spawned: 0, missed: 0, won: g.winCondition === "clear" && this.allCleared };
  }

  punch(p: PunchProbe, now: number, damage: number): ModeOutcome {
    let best: Block | null = null;
    let bd = Infinity;
    for (const b of this.blocks) {
      if (!b.alive || !probeHitsRect(p, b.rect)) continue;
      const cx = b.rect.x + b.rect.w / 2;
      const cy = b.rect.y + b.rect.h / 2;
      const d = (p.x - cx) ** 2 + (p.y - cy) ** 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    if (!best) return { kind: "whiff", hadTarget: this.blocks.some((b) => b.alive) };
    const b = best;
    const dealt = Math.min(b.hp, damage);
    b.hp -= damage;
    b.hitAt = now;
    const cx = b.rect.x + b.rect.w / 2;
    const cy = b.rect.y + b.rect.h / 2;
    const broke = b.hp <= 0;
    // ---- PHẢN HỒI HÌNH ẢNH (không ảnh hưởng luật) ----
    const f = faceOf(b.rect.w, b.rect.h);
    const ix = Math.max(0.06, Math.min(0.94, (p.x - b.rect.x) / f.fw));
    const iy = Math.max(0.08, Math.min(0.92, (p.y - b.rect.y) / f.fh));
    b.dir = p.dir || (p.x < cx ? 1 : -1);
    const col = this.colorOf(b);
    if (broke) {
      b.alive = false;
      b.brokeAt = now;
      this.destroyed++;
      // vỡ thành mảnh theo điểm + hướng đấm; để lại KHOẢNG TRỐNG thật (viên gạch không còn vẽ)
      this.pool.shatter(b.rect.x, b.rect.y, f.fw, f.fh, ix, iy, col, b.dir, this.u, now, this.ctx.rng);
      this.fx.burst(p.x, p.y, light(col, 0.4), now, b.target.special ? 16 : 8, "circle", 1.1);
      this.fx.shake(now, this.u * (b.target.special ? 0.35 : 0.18));
      sfx.crystalBreak(b.tier);
    } else {
      if (b.impacts.length >= 4) b.impacts.shift();
      b.impacts.push(makeImpact(ix, iy, this.ctx.rng));
      this.pool.chips(p.x, p.y, light(col, 0.25), b.dir, this.u, now, this.ctx.rng);
      this.pool.ring(p.x, p.y, this.u * 1.1, light(col, 0.6), now);
      sfx.crystalHit(b.tier, crackState(b.hp, b.maxHp));
    }
    return { kind: "hit", hitId: this.hitSeq++, target: b.target, x: p.x, y: p.y, damage: dealt, broke, dropX: cx, dropY: cy, since: b.since };
  }

  cancel(): number {
    return 0;
  }

  punchable(): boolean {
    return this.blocks.some((b) => b.alive);
  }

  obstacles(): Rect[] {
    return this.blocks.filter((b) => b.alive).map((b) => b.rect);
  }

  progress(): { label: string; value: number; color: string } | null {
    const g = this.c.gameplay;
    const alive = this.blocks.filter((b) => b.alive).length;
    const total = this.blocks.length || 1;
    const layers = g.winCondition === "clear" ? g.layers : g.layers;
    const done = Math.min(layers, this.layer) + (total - alive) / total;
    return { label: t("play.wall", { layer: Math.min(this.layer + 1, layers), layers, n: alive }), value: Math.min(1, done / layers), color: "#f97316" };
  }

  nextHint(): string {
    const sp = this.blocks.find((b) => b.alive && b.target.special);
    return sp ? t("play.specialBlock", { name: sp.target.label }) : "";
  }

  private colorOf(b: Block): string {
    return b.target.special ? "#f5b81c" : b.target.color;
  }

  draw(c: CanvasRenderingContext2D, now: number): void {
    const dt = this.lastDraw ? now - this.lastDraw : 16;
    this.lastDraw = now;
    const wb = this.wallBox;
    // khung tường năng lượng (trụ + ray) — vẽ trước, không lấp khe → chỗ vỡ là khoảng trống thật
    if (wb.w > 0) drawWallFrame(c, wb.x, wb.y, wb.w, wb.h, KIDS ? "#ff4fb8" : "#22d3ee", KIDS, now);
    // tường mới xuất hiện từ phía sau (380 ms): nhỏ → đúng cỡ, mờ → rõ. Va chạm vẫn theo vị trí cuối (không chặn đấm).
    const intro = Math.min(1, (now - this.wallAt) / 380);
    const ease = 1 - Math.pow(1 - intro, 3);
    c.save();
    if (intro < 1) {
      const cx = wb.x + wb.w / 2;
      const cy = wb.y + wb.h / 2;
      const sc = 0.82 + 0.18 * ease;
      c.translate(cx, cy);
      c.scale(sc, sc);
      c.translate(-cx, -cy);
      c.globalAlpha = ease;
    }
    for (const b of this.blocks) {
      if (!b.alive) continue;
      this.drawBrick(c, b, now);
    }
    c.restore();
    this.pool.draw(c, now, dt);
  }

  private drawBrick(c: CanvasRenderingContext2D, b: Block, now: number): void {
    const { x, y, w, h } = b.rect;
    const t = b.target;
    const col = this.colorOf(b);
    const state = crackState(b.hp, b.maxHp);
    const f = faceOf(w, h);
    // phản ứng: lún nhẹ 90 ms sau cú đấm + rung theo hướng đấm; sắp vỡ thì run nhẹ liên tục
    const since = now - b.hitAt;
    const sink = since < 90 ? 1 - since / 90 : 0;
    const jolt = since < 160 ? Math.sin(since / 12) * (1 - since / 160) * this.u * 0.07 * b.dir : 0;
    const tremble = state === 4 ? Math.sin(now / 28) * this.u * 0.03 : 0;
    c.save();
    c.translate(x + jolt + tremble + sink * f.dx * 0.25, y + sink * f.dy * 0.25);
    const spr = brickSprite(col, w, h, b.tier, !!t.special, KIDS);
    c.drawImage(spr, 0, 0, w, h);
    if (t.special) {
      // lõi năng lượng phát sáng (nhịp) dùng sprite đệm + sao nhận diện (không tạo radialGradient mỗi khung)
      const pulse = 0.55 + 0.45 * Math.sin(now / 260);
      const rad = Math.max(f.fw, f.fh) * 0.55;
      c.save();
      c.globalAlpha = 0.55 * pulse;
      c.drawImage(specialGlowSprite(), f.fw / 2 - rad, f.fh / 2 - rad, rad * 2, rad * 2);
      c.globalAlpha = 1;
      c.translate(Math.min(f.fw, f.fh) * 0.2, Math.min(f.fw, f.fh) * 0.2);
      c.rotate(now / 900);
      starPath(c, Math.min(f.fw, f.fh) * 0.1);
      c.fillStyle = "#fff";
      c.fill();
      c.restore();
    }
    // vết nứt (đã giới hạn trong 0.02..0.98 mặt trước → không cần c.clip() tốn GPU mỗi khung cho 10–15 gạch)
    if (state >= 2 && b.impacts.length) {
      b.crackCache = drawCracks(c, b.impacts, state, f.fw, f.fh, col, b.tier, this.u, b.crackCache);
    }
    if (since < 120 && b.impacts.length) {
      // loé sáng ngắn tại điểm đấm (chỉ clip đúng 120 ms sau cú đấm)
      const imp = b.impacts[b.impacts.length - 1];
      c.save();
      c.beginPath();
      c.roundRect(0, 0, f.fw, f.fh, f.r);
      c.clip();
      const fl = c.createRadialGradient(imp.x * f.fw, imp.y * f.fh, 1, imp.x * f.fw, imp.y * f.fh, this.u * 0.9);
      fl.addColorStop(0, `rgba(255,255,255,${0.75 * (1 - since / 120)})`);
      fl.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = fl;
      c.fillRect(0, 0, f.fw, f.fh);
      c.restore();
    }
    // CHỮ GẮN TRÊN MẶT GẠCH: đậm vừa (800), viền mảnh theo màu gạch, tự xuống 1–3 dòng, không méo theo vật thể
    const hpZone = Math.max(10, f.fh * 0.2);
    if (t.label)
      printOn(c, t.label.toUpperCase(), f.fw / 2, (f.fh - hpZone) / 2 + f.fh * 0.03, f.fw * (b.tier > 0 || t.special ? 0.7 : 0.84), (f.fh - hpZone) * 0.86, {
        fill: t.special ? "#fffbeb" : "#ffffff",
        stroke: t.special ? "#8a4b00" : dark(b.tier === 2 ? "#5b6577" : col, 0.62),
        weight: 800,
        strokeW: 0.55,
        maxPx: this.labelPx * (this.c.gameplay.labelScale ?? 1),
        minPx: 10,
      });
    // KHỐI CỨNG / THÉP: huy hiệu "còn N cú"
    if (b.tier > 0 && this.c.gameplay.baseDamage > 0) {
      const left = Math.max(1, Math.ceil(b.hp / this.c.gameplay.baseDamage));
      const br = Math.max(10, Math.min(f.fw, f.fh) * 0.15);
      const bx = f.fw - br * 0.85;
      const by = br * 0.85;
      c.beginPath();
      c.arc(bx, by, br, 0, Math.PI * 2);
      c.fillStyle = b.tier === 2 ? "#2f3646" : "#5a3a12";
      c.fill();
      c.lineWidth = Math.max(1.5, br * 0.14);
      c.strokeStyle = "rgba(255,255,255,.9)";
      c.stroke();
      c.fillStyle = "#fff";
      c.font = `800 ${Math.round(br * 1.0)}px ${UI_FONT}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(left), bx, by + br * 0.06);
    }
    // thanh độ bền mảnh, trong mặt trước, sát đáy
    const k = Math.max(0, b.hp / b.maxHp);
    const bw = f.fw * 0.62;
    const hh = Math.max(4, f.fh * 0.055);
    const hy = f.fh - hh - Math.max(4, f.fh * 0.07);
    c.fillStyle = "rgba(10,6,24,.42)";
    roundRect(c, (f.fw - bw) / 2 - 1.5, hy - 1.5, bw + 3, hh + 3, hh);
    c.fill();
    c.fillStyle = k > 0.66 ? "#4ade80" : k > 0.33 ? "#fbbf24" : "#f87171";
    roundRect(c, (f.fw - bw) / 2, hy, Math.max(hh, bw * k), hh, hh / 2);
    c.fill();
    c.restore();
  }
}
