import { t as tr } from "../i18n";
import { maxDpr } from "../perf/runtime";
import { UI_FONT } from "../ui/fonts";
import type { GameModeKey } from "../challenge/schema";
import { BaseMode } from "./base";
import { roundRect, shade } from "./fx";
import { GAME_TONE } from "../ui/tokens";
import { KIDS } from "../ui/style";
import { drawBuddy } from "../art/party";
import { probeHitsCircle, type ModeEngine, type ModeOutcome, type ModeTick, type PunchProbe, type Rect } from "./types";

/**
 * BOSS FIGHT — Boss hoạt hình (robot / quái vật / blob, hoặc ảnh tải lên đã xác nhận không phải người thật).
 * Mỗi mục tiêu của thử thách = MỘT GIAI ĐOẠN (tên Boss, HP, điểm, màu).
 * Boss thủ (đấm vào = CHẶN, không điểm) → mở điểm yếu trong weakWindowMs → đấm điểm yếu để trừ HP.
 * Combo ≥ superComboAt → SUPER COMBO: sát thương × superMultiplier.
 * Hạ giai đoạn cuối → THẮNG. Hết giờ mà Boss còn HP → THUA.
 */
interface Weak {
  /** vị trí tương đối trên thân Boss (-1..1) */
  rx: number;
  ry: number;
  openAt: number;
  closeAt: number;
  open: boolean;
}

const SPOTS: [number, number][] = [
  [0, -0.62], // đầu
  [0, 0.05], // ngực
  [-0.62, 0.0], // vai trái
  [0.62, 0.0], // vai phải
  [0, 0.55], // bụng
];

export class BossFightMode extends BaseMode implements ModeEngine {
  readonly key: GameModeKey = "boss";
  phase = 0;
  hp = 1;
  maxHp = 1;
  private weak: Weak[] = [];
  private nextOpenAt = 0;
  private cx = 0;
  private cy = 0;
  private R = 100;
  private hitAt = 0;
  defeated = false;
  private defeatedAt = 0;
  private guardFlashAt = 0;
  /** HP hiển thị "vệt trắng trễ" kiểu game đối kháng: đứng yên 380 ms rồi trượt về HP thật */
  private trailHp = 1;
  private trailHoldUntil = 0;
  private lastDraw = 0;
  private mechCache: HTMLCanvasElement | null = null;
  private mechKey = "";
  private hpLabelKey = "";
  private hpLabelText = "";

  protected onStart(now: number): void {
    this.phase = 0;
    this.defeated = false;
    this.setPhase(now);
    this.onResize();
  }

  private setPhase(now: number): void {
    const t = this.c.targets[this.phase];
    this.maxHp = this.hp = Math.max(1, t?.hp ?? 1000);
    this.trailHp = this.maxHp;
    this.weak = [];
    this.nextOpenAt = now + 900;
  }

  protected onResize(): void {
    const a = this.area;
    const scale = this.c?.gameplay.bossScale ?? 1;
    const portrait = this.h > this.w * 1.1;
    // Boss + thanh HP (≈1,62R phía trên tâm) + bóng (≈1,08R phía dưới) luôn nằm gọn trong vùng CHƠI
    this.R = Math.min(a.w * (portrait ? 0.34 : 0.2), a.h / 2.8) * scale;
    this.R = Math.min(this.R, a.h / 2.8, a.w / 2.6);
    this.cx = a.x + a.w / 2;
    this.cy = a.y + this.R * 1.62 + Math.max(0, a.h - this.R * 2.7) * 0.5;
  }

  private bob(now: number): number {
    return Math.sin(now / 420) * this.R * 0.04;
  }

  private spot(wk: Weak, now: number): { x: number; y: number; r: number } {
    return { x: this.cx + wk.rx * this.R, y: this.cy + this.bob(now) + wk.ry * this.R, r: this.R * 0.24 * (this.c.gameplay.targetScale || 1) };
  }

  update(now: number, _e: number, _d: number, speed: number): ModeTick {
    // chờ hoạt cảnh Boss gục (0,9 s) rồi mới kết thúc ván
    if (this.defeated) return { spawned: 0, missed: 0, won: now - this.defeatedAt > 900 };
    const g = this.c.gameplay;
    let missed = 0;
    let spawned = 0;
    for (const w of this.weak)
      if (w.open && now >= w.closeAt) {
        w.open = false;
        missed++;
      }
    this.weak = this.weak.filter((w) => w.open);
    // cấp cao: mở 2 điểm yếu cùng lúc
    const maxOpen = speed >= 1.5 ? 2 : 1;
    if (now >= this.nextOpenAt && this.weak.length < maxOpen) {
      const used = new Set(this.weak.map((w) => `${w.rx},${w.ry}`));
      const free = SPOTS.filter(([x, y]) => !used.has(`${x},${y}`));
      const [rx, ry] = free[Math.floor(this.ctx.rng() * free.length)];
      const win = g.weakWindowMs / Math.max(0.7, speed);
      this.weak.push({ rx, ry, openAt: now, closeAt: now + win, open: true });
      spawned++;
      this.nextOpenAt = now + win * 0.4 + g.weakGapMs / speed;
    }
    return { spawned, missed, won: false };
  }

  punch(p: PunchProbe, now: number, damage: number, combo: number): ModeOutcome {
    if (this.defeated) return { kind: "whiff", hadTarget: false };
    let best: Weak | null = null;
    let bd = Infinity;
    for (const w of this.weak) {
      if (!w.open || p.time < w.openAt || p.time > w.closeAt) continue;
      const s = this.spot(w, now);
      if (!probeHitsCircle(p, s.x, s.y, s.r)) continue;
      const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2;
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    const t = this.c.targets[this.phase];
    if (best && t) {
      const g = this.c.gameplay;
      const superCombo = combo + 1 >= g.superComboAt;
      const dmg = Math.round(damage * (superCombo ? g.superMultiplier : 1));
      const dealt = Math.min(this.hp, dmg);
      this.hp -= dmg;
      best.open = false;
      this.weak = this.weak.filter((w) => w !== best);
      this.hitAt = now;
      // vệt trắng đứng yên 380 ms sau cú đầu của một chuỗi, không bị kéo dài mãi khi đấm liên tục
      if (now > this.trailHoldUntil + 400) this.trailHoldUntil = now + 380;
      const s = this.spot(best, now);
      // vòng sóng + hạt + rung do FX Manager vẽ (Game gọi fx.hit) — ở đây chỉ thêm mảnh giáp
      // mảnh giáp kim loại văng (khác hẳn hạt giấy màu của các trò khác)
      this.fx.burst(s.x, s.y, "#AEB8CC", now, superCombo ? 8 : 4, "shard", 1);
      this.nextOpenAt = Math.min(this.nextOpenAt, now + 250);
      let broke = false;
      let final = false;
      if (this.hp <= 0) {
        broke = true;
        this.phase++;
        this.fx.flash(now, "#fff");
        this.fx.bigMoment(this.cx, this.cy, now);
        if (this.phase >= this.c.targets.length) {
          final = true;
          this.defeated = true;
          this.defeatedAt = now;
          this.fx.burst(this.cx, this.cy, t.color, now, 24, "rect", 2);
          // giáp sụp đổ: mảnh thép rơi theo trọng lực + tia lửa lớn
          this.fx.shards(this.cx, this.cy, this.R * 1.6, this.R * 1.8, ["#9AA6BC", "#5B6478", "#D6DCE8", t.color], now);
          this.fx.impact("metal", this.cx, this.cy, t.color, now, 0, true);
        } else {
          const next = this.c.targets[this.phase];
          this.fx.announce(tr("play.bossDown", { name: t.label.toUpperCase() }), tr("play.bossNext", { n: this.phase + 1, name: next.label }), "#FFC53D", now, 3);
          this.setPhase(now);
        }
      }
      return { kind: "hit", hitId: this.hitSeq++, target: t, x: s.x, y: s.y, damage: dealt, broke, dropX: this.cx, dropY: this.cy, since: best.openAt, superCombo, final };
    }
    // đấm vào thân Boss khi không có điểm yếu mở = CHẶN
    if (probeHitsCircle(p, this.cx, this.cy + this.bob(now), this.R)) {
      this.guardFlashAt = now;
      return { kind: "blocked", x: p.x, y: p.y };
    }
    return { kind: "whiff", hadTarget: this.weak.some((w) => w.open) };
  }

  cancel(now: number): number {
    const n = this.weak.length;
    this.weak = [];
    this.nextOpenAt = now + 900;
    return n;
  }

  punchable(): boolean {
    return this.weak.some((w) => w.open);
  }

  obstacles(): Rect[] {
    return [{ x: this.cx - this.R * 1.25, y: this.cy - this.R * 1.65, w: this.R * 2.5, h: this.R * 2.8 }];
  }

  /** Thanh HP của Boss nằm ngay trên đầu Boss (kiểu game đối kháng) → không lặp lại thanh tiến độ ở vùng nhiệm vụ */
  progress(): { label: string; value: number; color: string } | null {
    return null;
  }

  nextHint(): string {
    return this.weak.some((w) => w.open) ? tr("play.bossOpen") : tr("play.bossGuard");
  }

  draw(c: CanvasRenderingContext2D, now: number): void {
    const t = this.c.targets[Math.min(this.phase, this.c.targets.length - 1)];
    if (!t) return;
    const dt = this.lastDraw ? Math.min(64, now - this.lastDraw) : 16;
    this.lastDraw = now;
    // vệt trắng trễ trượt về HP thật
    if (now > this.trailHoldUntil && this.trailHp > this.hp) this.trailHp = Math.max(this.hp, this.trailHp - this.maxHp * 0.0016 * dt);
    if (this.trailHp < this.hp) this.trailHp = this.hp;
    const R = this.R;
    const reduce = this.fx.reduce;
    const since = now - this.hitAt;
    // lùi lại khi bị đánh: 0 → lùi + co nhẹ → bật về (240 ms)
    const recoil = since < 240 ? Math.sin((since / 240) * Math.PI) : 0;
    const breathe = reduce ? 0 : Math.sin(now / 520);
    const x = this.cx;
    const y = this.cy + (reduce ? 0 : this.bob(now)) - recoil * R * 0.06;
    const ratio = this.defeated ? 0 : this.hp / this.maxHp;
    const face: "normal" | "hit" | "weak" = since < 260 ? "hit" : ratio <= 0.25 ? "weak" : "normal";
    c.save();
    if (this.defeated) {
      const k = Math.min(1, (now - this.defeatedAt) / 900);
      c.globalAlpha = 1 - k;
      c.translate(x, y + k * R);
      c.rotate(k * 0.5);
      c.translate(-x, -y);
    }
    if (KIDS) {
      // bục tím nhiều tầng dưới chân Boss (mẫu Party)
      const py = this.cy + R * 1.05;
      [[1.55, 0.3, "#7b2ff7", "#5a16c8"], [1.3, 0.24, "#9b5cff", "#6b1fd1"], [1.08, 0.18, "#c9a2ff", "#8b3dff"]].forEach(([k, hk, top, side], i) => {
        const rx = R * (k as number);
        const ry = R * (hk as number);
        const yy = py + R * 0.12 - i * R * 0.1;
        c.fillStyle = side as string;
        c.beginPath();
        c.ellipse(x, yy + R * 0.08, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = top as string;
        c.beginPath();
        c.ellipse(x, yy, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
      });
    }
    // bóng dưới chân
    c.fillStyle = "rgba(0,0,0,.35)";
    c.beginPath();
    c.ellipse(x, this.cy + R * 1.05, R * 0.95, R * 0.12, 0, 0, Math.PI * 2);
    c.fill();
    c.translate(x, y);
    c.scale(1 - recoil * 0.05, 1 - recoil * 0.04 + breathe * 0.012);
    c.translate(-x, -y);
    const look = this.c.gameplay.bossLook;
    const img = look === "image" ? this.img(this.c.gameplay.bossImage) : null;
    if (img) {
      const iw = (img as HTMLImageElement).width || 1;
      const ih = (img as HTMLImageElement).height || 1;
      const s = (R * 2.2) / Math.max(iw, ih);
      c.drawImage(img, x - (iw * s) / 2, y - (ih * s) / 2, iw * s, ih * s);
    } else if (KIDS && look === "robot") {
      // BẢN TRẺ EM (giống mẫu Party): Boss là bạn mũm mĩm khổng lồ đeo găng, đội vương miện, đứng trên bục tím
      const feet = this.cy + R * 1.05;
      drawBuddy(c, x, feet, R * 1.8, {
        color: t.color,
        squash: face === "hit" ? 0.35 : -breathe * 0.05,
        face: face === "hit" ? "hit" : face === "weak" ? "dizzy" : "shout",
        hat: "crown",
        hatColor: "#ffd23a",
        gloves: true,
        belt: true,
        now,
        noShadow: true,
        look: Math.sin(now / 700),
        cracks: ratio <= 0.25 ? 3 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 1 : 0,
      });
    } else if (look === "monster") this.drawMonster(c, x, y, R, t.color, now);
    else if (look === "blob") this.drawBlob(c, x, y, R, t.color, now);
    else this.drawMech(c, x, y, R, t.color, now, face, ratio, breathe);
    // lớp 1 của cú đánh: nháy trắng 80 ms trên thân
    if (since < 80) {
      c.globalCompositeOperation = "lighter";
      c.fillStyle = `rgba(255,255,255,${0.35 * (1 - since / 80)})`;
      c.beginPath();
      c.ellipse(x, y, R * 0.95, R * 1.05, 0, 0, Math.PI * 2);
      c.fill();
      c.globalCompositeOperation = "source-over";
    }
    // khiên xanh khi đấm vào lúc Boss đang thủ
    if (now - this.guardFlashAt < 220) {
      const k = 1 - (now - this.guardFlashAt) / 220;
      c.strokeStyle = `rgba(125,211,252,${k})`;
      c.lineWidth = R * 0.06;
      c.beginPath();
      c.ellipse(x, y, R * 1.12, R * 1.18, 0, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = `rgba(125,211,252,${k * 0.12})`;
      c.fill();
    }
    c.restore();
    for (const w of this.weak) this.drawWeak(c, w, now);
    if (!this.defeated) this.drawHpBar(c, t.label, t.color, now);
  }

  /** Điểm yếu: vòng nhấp nháy + vòng đếm ngược + số giây còn lại */
  private drawWeak(c: CanvasRenderingContext2D, w: Weak, now: number): void {
    const s = this.spot(w, now);
    const total = Math.max(1, w.closeAt - w.openAt);
    const k = Math.max(0, (w.closeAt - now) / total);
    const urgent = k < 0.35;
    const blink = this.fx.reduce ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(now / (urgent ? 70 : 140)));
    const grow = Math.min(1, (now - w.openAt) / 160);
    const r = s.r * (0.6 + 0.4 * grow);
    c.save();
    const g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    g.addColorStop(0, `rgba(255,245,200,${0.9 * blink})`);
    g.addColorStop(0.55, `rgba(255,197,61,${0.55 * blink})`);
    g.addColorStop(1, "rgba(255,197,61,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(s.x, s.y, r, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = Math.max(3, r * 0.12);
    c.strokeStyle = `rgba(255,255,255,${blink})`;
    c.beginPath();
    c.arc(s.x, s.y, r * 0.78, 0, Math.PI * 2);
    c.stroke();
    // vòng đếm ngược
    c.lineCap = "round";
    c.lineWidth = Math.max(4, r * 0.16);
    c.strokeStyle = "rgba(0,0,0,.45)";
    c.beginPath();
    c.arc(s.x, s.y, r * 1.08, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = urgent ? "#FF4D5E" : "#FFC53D";
    c.beginPath();
    c.arc(s.x, s.y, r * 1.08, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
    c.stroke();
    // tâm ngắm + số giây
    const secs = Math.max(0, (w.closeAt - now) / 1000);
    c.font = `900 ${Math.round(r * 0.62)}px ${UI_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = Math.max(2, r * 0.1);
    c.strokeStyle = "#3A1A00";
    const label = secs >= 1 ? secs.toFixed(0) : secs.toFixed(1);
    c.strokeText(label, s.x, s.y + r * 0.04);
    c.fillStyle = "#fff";
    c.fillText(label, s.x, s.y + r * 0.04);
    c.restore();
  }

  /** Thanh HP kiểu game đối kháng phía trên đầu Boss: khung kim loại, vệt trắng trễ, tên + số giai đoạn */
  private drawHpBar(c: CanvasRenderingContext2D, name: string, color: string, now: number): void {
    const R = this.R;
    const w = Math.min(this.area.w * 0.9, R * 2.5);
    const h = Math.max(12, R * 0.13);
    const x = this.cx - w / 2;
    const y = this.cy - R * 1.42;
    const ratio = Math.max(0, this.hp / this.maxHp);
    const trail = Math.max(0, this.trailHp / this.maxHp);
    c.save();
    // khung kim loại
    const m = c.createLinearGradient(0, y - h * 0.35, 0, y + h * 1.35);
    m.addColorStop(0, "#E8EEF7");
    m.addColorStop(0.45, "#8C97A8");
    m.addColorStop(1, "#3B4352");
    roundRect(c, x - h * 0.35, y - h * 0.35, w + h * 0.7, h * 1.7, h * 0.5);
    c.fillStyle = m;
    c.fill();
    roundRect(c, x, y, w, h, h * 0.3);
    c.fillStyle = "#14101F";
    c.fill();
    c.save();
    roundRect(c, x, y, w, h, h * 0.3);
    c.clip();
    // vệt trắng trễ
    c.fillStyle = "rgba(255,255,255,.9)";
    c.fillRect(x, y, w * trail, h);
    // HP thật: đỏ → cam → vàng ở mép, nháy đỏ khi sắp gục
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "#C81E3A");
    g.addColorStop(1, ratio > 0.25 ? "#FF7A45" : "#FF2D4A");
    c.fillStyle = g;
    c.fillRect(x, y, w * ratio, h);
    c.fillStyle = "rgba(255,255,255,.28)";
    c.fillRect(x, y, w * ratio, h * 0.38);
    // vạch chia 25 %
    c.fillStyle = "rgba(0,0,0,.35)";
    for (let i = 1; i < 4; i++) c.fillRect(x + (w * i) / 4 - 1, y, 2, h);
    if (ratio <= 0.25 && !this.fx.reduce && Math.sin(now / 90) > 0) {
      c.fillStyle = "rgba(255,80,80,.25)";
      c.fillRect(x, y, w, h);
    }
    c.restore();
    // tên Boss + giai đoạn (cùng khối, chữ H2 nhỏ)
    const n = this.c.targets.length;
    const label = n > 1 ? `${name.toUpperCase()} · ${Math.min(this.phase + 1, n)}/${n}` : name.toUpperCase();
    const fs = Math.max(13, Math.round(h * 1.05));
    c.font = `900 ${fs}px ${UI_FONT}`;
    c.textAlign = "left";
    c.textBaseline = "bottom";
    const lkey = `${label}|${fs}|${Math.round(w)}`;
    if (lkey !== this.hpLabelKey) {
      let s = label;
      while (c.measureText(s).width > w * 0.95 && s.length > 4) s = s.slice(0, -2) + "…";
      this.hpLabelKey = lkey;
      this.hpLabelText = s;
    }
    const txt = this.hpLabelText;
    c.lineWidth = Math.max(3, fs * 0.18);
    c.strokeStyle = "rgba(11,10,31,.9)";
    const dep = Math.max(2, Math.round(fs * 0.08));
    for (let d = dep; d >= 1; d--) {
      c.fillStyle = "#4B3B8F";
      c.strokeText(txt, x, y - h * 0.5 + d);
      c.fillText(txt, x, y - h * 0.5 + d);
    }
    c.strokeText(txt, x, y - h * 0.5);
    const tg = c.createLinearGradient(0, y - h * 0.5 - fs, 0, y - h * 0.5);
    tg.addColorStop(0, "#FFFFFF");
    tg.addColorStop(1, "#D9DEFF");
    c.fillStyle = tg;
    c.fillText(txt, x, y - h * 0.5);
    // chấm màu giai đoạn
    c.fillStyle = color;
    c.beginPath();
    c.arc(x + w - h * 0.4, y - h * 0.5 - fs * 0.45, fs * 0.28, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  /**
   * Tô một khối "3D": dải kim loại theo hướng sáng (trên-trái), vùng phản quang, bóng khối (dưới-phải),
   * ánh viền màu game (rim light từ đèn sân khấu) và đường viền mảnh. Không thư viện 3D — chỉ canvas 2D.
   */
  private lit(c: CanvasRenderingContext2D, p: Path2D, b: [number, number, number, number], tones: [string, string, string], rim: string, R: number, gloss = 0.55): void {
    const [bx, by, bw, bh] = b;
    const m = Math.max(bw, bh);
    const g = c.createLinearGradient(bx, by, bx + bw * 0.55, by + bh);
    g.addColorStop(0, tones[0]);
    g.addColorStop(0.5, tones[1]);
    g.addColorStop(1, tones[2]);
    c.fillStyle = g;
    c.fill(p);
    c.save();
    c.clip(p);
    // bóng khối phía dưới-phải
    const d = c.createRadialGradient(bx + bw * 0.9, by + bh * 1.05, 0, bx + bw * 0.9, by + bh * 1.05, m * 0.85);
    d.addColorStop(0, "rgba(2,6,24,.55)");
    d.addColorStop(1, "rgba(2,6,24,0)");
    c.fillStyle = d;
    c.fillRect(bx, by, bw, bh);
    // vùng phản quang (specular) phía trên-trái
    const s = c.createRadialGradient(bx + bw * 0.3, by + bh * 0.2, 0, bx + bw * 0.3, by + bh * 0.2, m * 0.5);
    s.addColorStop(0, `rgba(255,255,255,${gloss})`);
    s.addColorStop(0.35, `rgba(255,255,255,${gloss * 0.25})`);
    s.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = s;
    c.fillRect(bx, by, bw, bh);
    // ánh viền màu game ở mép phải
    c.translate(-R * 0.035, -R * 0.01);
    c.globalCompositeOperation = "lighter";
    c.lineWidth = R * 0.05;
    c.strokeStyle = rim;
    c.globalAlpha = 0.55;
    c.stroke(p);
    c.restore();
    c.lineWidth = Math.max(1.2, R * 0.014);
    c.strokeStyle = "rgba(4,8,26,.75)";
    c.stroke(p);
  }

  /** Bóng đổ mềm (ambient occlusion) của một khối lên khối phía sau */
  private ao(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a = 0.5): void {
    const g = c.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, `rgba(2,6,24,${a})`);
    g.addColorStop(1, "rgba(2,6,24,0)");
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

  /** Vẽ phần thân giáp tĩnh của Boss vào canvas đệm (1 lần cho mỗi kích thước / mức nứt) */
  private paintMechBody(c: CanvasRenderingContext2D, x: number, y: number, R: number, level: number): void {
    const STEEL: [string, string, string] = ["#F2F6FC", "#9AAAC2", "#2C3B58"];
    const DARK: [string, string, string] = ["#C9D3E2", "#5E6F8C", "#1A2438"];
    const BLUE: [string, string, string] = ["#7FA6FF", "#2F5BD3", "#0E1D55"];
    const IVORY: [string, string, string] = ["#FFFFFF", "#D8E1EE", "#7D8AA3"];
    const rim = GAME_TONE.boss.light;
    c.lineJoin = "round";
    c.lineCap = "round";
    // ---- tay (phía sau thân) ----
    for (const sd of [-1, 1]) {
      const arm = new Path2D();
      arm.moveTo(x + sd * R * 0.62, y - R * 0.14);
      arm.quadraticCurveTo(x + sd * R * 1.1, y + R * 0.08, x + sd * R * 1.0, y + R * 0.52);
      arm.lineTo(x + sd * R * 0.74, y + R * 0.5);
      arm.quadraticCurveTo(x + sd * R * 0.82, y + R * 0.2, x + sd * R * 0.5, y + R * 0.1);
      arm.closePath();
      this.lit(c, arm, [Math.min(x + sd * R * 0.5, x + sd * R * 1.1), y - R * 0.14, R * 0.6, R * 0.7], sd < 0 ? STEEL : DARK, rim, R);
      // khớp khuỷu
      const ex = x + sd * R * 0.93;
      const ey = y + R * 0.3;
      const elbow = new Path2D();
      elbow.arc(ex, ey, R * 0.075, 0, Math.PI * 2);
      this.lit(c, elbow, [ex - R * 0.075, ey - R * 0.075, R * 0.15, R * 0.15], DARK, rim, R, 0.8);
      // bàn tay vuốt (khối cầu)
      const hx = x + sd * R * 0.88;
      const hy = y + R * 0.6;
      const hand = new Path2D();
      hand.ellipse(hx, hy, R * 0.18, R * 0.14, 0, 0, Math.PI * 2);
      this.lit(c, hand, [hx - R * 0.18, hy - R * 0.14, R * 0.36, R * 0.28], BLUE, rim, R, 0.7);
      for (let i = -1; i <= 1; i++) {
        const cx = hx + i * R * 0.095;
        const claw = new Path2D();
        claw.moveTo(cx - R * 0.04, hy + R * 0.07);
        claw.quadraticCurveTo(cx + sd * R * 0.01, hy + R * 0.16, cx + sd * R * 0.03, hy + R * 0.28);
        claw.quadraticCurveTo(cx + R * 0.02, hy + R * 0.15, cx + R * 0.04, hy + R * 0.07);
        claw.closePath();
        this.lit(c, claw, [cx - R * 0.04, hy + R * 0.07, R * 0.08, R * 0.21], IVORY, rim, R, 0.9);
      }
    }
    // ---- thân (giáp ngực hình khiên, bo tròn) ----
    const torso = new Path2D();
    torso.moveTo(x - R * 0.6, y - R * 0.26);
    torso.quadraticCurveTo(x, y - R * 0.36, x + R * 0.6, y - R * 0.26);
    torso.quadraticCurveTo(x + R * 0.66, y + R * 0.1, x + R * 0.5, y + R * 0.45);
    torso.quadraticCurveTo(x, y + R * 0.98, x - R * 0.5, y + R * 0.45);
    torso.quadraticCurveTo(x - R * 0.66, y + R * 0.1, x - R * 0.6, y - R * 0.26);
    torso.closePath();
    this.lit(c, torso, [x - R * 0.66, y - R * 0.36, R * 1.32, R * 1.3], STEEL, rim, R, 0.6);
    // rãnh giáp (panel line) — khắc chìm: tối + sáng lệch 1 px
    const groove = (draw: (p: Path2D) => void) => {
      const p = new Path2D();
      draw(p);
      c.lineWidth = Math.max(1, R * 0.012);
      c.strokeStyle = "rgba(10,18,40,.55)";
      c.stroke(p);
      c.save();
      c.translate(R * 0.008, R * 0.008);
      c.strokeStyle = "rgba(255,255,255,.35)";
      c.stroke(p);
      c.restore();
    };
    groove((p) => {
      p.moveTo(x - R * 0.42, y - R * 0.18);
      p.quadraticCurveTo(x - R * 0.36, y + R * 0.2, x - R * 0.2, y + R * 0.36);
      p.moveTo(x + R * 0.42, y - R * 0.18);
      p.quadraticCurveTo(x + R * 0.36, y + R * 0.2, x + R * 0.2, y + R * 0.36);
    });
    // bụng xanh
    const belly = new Path2D();
    belly.moveTo(x - R * 0.3, y + R * 0.4);
    belly.quadraticCurveTo(x, y + R * 0.34, x + R * 0.3, y + R * 0.4);
    belly.quadraticCurveTo(x + R * 0.2, y + R * 0.72, x, y + R * 0.8);
    belly.quadraticCurveTo(x - R * 0.2, y + R * 0.72, x - R * 0.3, y + R * 0.4);
    belly.closePath();
    this.lit(c, belly, [x - R * 0.3, y + R * 0.34, R * 0.6, R * 0.46], BLUE, rim, R, 0.7);
    // hốc kim loại lõi ngực
    const cy0 = y + R * 0.08;
    const sockR = R * 0.15 * 1.38;
    const socket = new Path2D();
    socket.arc(x, cy0, sockR, 0, Math.PI * 2);
    this.lit(c, socket, [x - sockR, cy0 - sockR, sockR * 2, sockR * 2], DARK, rim, R, 0.5);
    // ---- giáp vai (khối cong) + gai ----
    for (const sd of [-1, 1]) {
      this.ao(c, x + sd * R * 0.6, y + R * 0.06, R * 0.32, R * 0.12, 0.45);
      const pad = new Path2D();
      pad.moveTo(x + sd * R * 0.38, y - R * 0.3);
      pad.quadraticCurveTo(x + sd * R * 0.92, y - R * 0.46, x + sd * R * 0.88, y - R * 0.02);
      pad.quadraticCurveTo(x + sd * R * 0.7, y + R * 0.06, x + sd * R * 0.5, y + R * 0.02);
      pad.closePath();
      this.lit(c, pad, [Math.min(x + sd * R * 0.38, x + sd * R * 0.92), y - R * 0.46, R * 0.54, R * 0.52], BLUE, rim, R, 0.75);
      const spike = new Path2D();
      spike.moveTo(x + sd * R * 0.64, y - R * 0.36);
      spike.lineTo(x + sd * R * 0.88, y - R * 0.6);
      spike.lineTo(x + sd * R * 0.8, y - R * 0.3);
      spike.closePath();
      this.lit(c, spike, [Math.min(x + sd * R * 0.64, x + sd * R * 0.88), y - R * 0.6, R * 0.24, R * 0.3], IVORY, rim, R, 0.9);
    }
    // ---- đầu ----
    const hy = y - R * 0.6;
    this.ao(c, x, hy + R * 0.34, R * 0.34, R * 0.1, 0.55);
    for (const sd of [-1, 1]) {
      const horn = new Path2D();
      horn.moveTo(x + sd * R * 0.2, hy - R * 0.2);
      horn.quadraticCurveTo(x + sd * R * 0.5, hy - R * 0.32, x + sd * R * 0.52, hy - R * 0.66);
      horn.quadraticCurveTo(x + sd * R * 0.38, hy - R * 0.36, x + sd * R * 0.31, hy - R * 0.08);
      horn.closePath();
      this.lit(c, horn, [Math.min(x + sd * R * 0.2, x + sd * R * 0.52), hy - R * 0.66, R * 0.32, R * 0.6], sd < 0 ? STEEL : DARK, rim, R, 0.85);
    }
    const helm = new Path2D();
    helm.moveTo(x - R * 0.34, hy + R * 0.1);
    helm.quadraticCurveTo(x - R * 0.4, hy - R * 0.32, x, hy - R * 0.34);
    helm.quadraticCurveTo(x + R * 0.4, hy - R * 0.32, x + R * 0.34, hy + R * 0.1);
    helm.quadraticCurveTo(x + R * 0.3, hy + R * 0.26, x + R * 0.2, hy + R * 0.32);
    helm.lineTo(x - R * 0.2, hy + R * 0.32);
    helm.quadraticCurveTo(x - R * 0.3, hy + R * 0.26, x - R * 0.34, hy + R * 0.1);
    helm.closePath();
    this.lit(c, helm, [x - R * 0.4, hy - R * 0.34, R * 0.8, R * 0.66], STEEL, rim, R, 0.7);
    // hốc mắt sâu (tối) dưới gờ trán
    const visor = new Path2D();
    visor.moveTo(x - R * 0.29, hy - R * 0.08);
    visor.lineTo(x, hy + R * 0.03);
    visor.lineTo(x + R * 0.29, hy - R * 0.08);
    visor.lineTo(x + R * 0.25, hy + R * 0.07);
    visor.lineTo(x - R * 0.25, hy + R * 0.07);
    visor.closePath();
    c.fillStyle = "#070B1C";
    c.fill(visor);
    groove((p) => {
      p.moveTo(x - R * 0.31, hy - R * 0.1);
      p.lineTo(x, hy + R * 0.01);
      p.lineTo(x + R * 0.31, hy - R * 0.1);
    });
    // ---- nứt giáp theo mức HP (75 / 50 / 25 %) ----
    if (level > 0) {
      const CR: [number, number, number, number, number, number][] = [
        [-0.22, -0.84, -0.12, -0.72, -0.17, -0.6],
        [0.36, -0.1, 0.23, 0.02, 0.3, 0.2],
        [-0.42, 0.12, -0.28, 0.22, -0.34, 0.38],
        [0.12, -0.78, 0.05, -0.66, 0.14, -0.54],
        [0.5, -0.2, 0.62, -0.08, 0.58, 0.02],
        [-0.12, 0.32, 0.02, 0.44, -0.06, 0.56],
      ];
      for (let i = 0; i < Math.min(CR.length, level * 2); i++) {
        const [a, b, d, e, f, g] = CR[i];
        const p = new Path2D();
        p.moveTo(x + a * R, y + b * R);
        p.lineTo(x + d * R, y + e * R);
        p.lineTo(x + f * R, y + g * R);
        c.lineWidth = Math.max(1.5, R * 0.02);
        c.strokeStyle = "rgba(4,8,22,.95)";
        c.stroke(p);
        c.save();
        c.translate(R * 0.01, R * 0.01);
        c.lineWidth = Math.max(1, R * 0.008);
        c.strokeStyle = "rgba(255,255,255,.55)";
        c.stroke(p);
        c.restore();
      }
    }
  }

  /**
   * Boss mặc định: robot-quái vật giáp xanh bạc — sừng, mắt đỏ, hàm răng, lõi ngực phát sáng, tay vuốt.
   * Phần giáp tĩnh (22 khối 3D lit/clip/gradient) được đệm vào offscreen canvas → mỗi khung chỉ 1 lệnh drawImage +
   * vẽ động lõi ngực, mắt, hàm răng và khói/tia điện (không shadowBlur).
   */
  private drawMech(c: CanvasRenderingContext2D, x: number, y: number, R: number, core: string, now: number, face: "normal" | "hit" | "weak", ratio: number, breathe: number): void {
    const reduce = this.fx.reduce;
    const level = ratio <= 0.25 ? 3 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 1 : 0;
    const dpr = maxDpr();
    const rq = Math.max(16, Math.round(R));
    const cw = Math.ceil(rq * 2.5);
    const ch = Math.ceil(rq * 2.45);
    const ox = cw * 0.5;
    const oy = rq * 1.35;
    const key = `${rq}|${level}|${dpr}`;
    if (typeof document !== "undefined") {
      if (key !== this.mechKey || !this.mechCache) {
        this.mechKey = key;
        const cv = this.mechCache ?? document.createElement("canvas");
        cv.width = Math.max(1, Math.round(cw * dpr));
        cv.height = Math.max(1, Math.round(ch * dpr));
        const g = cv.getContext("2d");
        if (g) {
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.clearRect(0, 0, cw, ch);
          this.paintMechBody(g, ox, oy, rq, level);
        }
        this.mechCache = cv;
      }
      c.drawImage(this.mechCache, x - ox * (R / rq), y - oy * (R / rq), cw * (R / rq), ch * (R / rq));
    } else {
      this.paintMechBody(c, x, y, R, level);
    }

    // ---- lõi ngực phát sáng (động theo nhịp thở) ----
    const cy0 = y + R * 0.08;
    const coreR = R * (0.15 + breathe * 0.008);
    const glow = c.createRadialGradient(x, cy0, 0, x, cy0, coreR * 3);
    glow.addColorStop(0, shade(core, 0.4));
    glow.addColorStop(0.35, core);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.55 + (reduce ? 0 : 0.15 * Math.sin(now / 260));
    c.fillStyle = glow;
    c.beginPath();
    c.arc(x, cy0, coreR * 3, 0, Math.PI * 2);
    c.fill();
    c.restore();
    const dome = c.createRadialGradient(x - coreR * 0.35, cy0 - coreR * 0.4, coreR * 0.05, x, cy0, coreR);
    dome.addColorStop(0, "#FFFFFF");
    dome.addColorStop(0.3, shade(core, 0.5));
    dome.addColorStop(0.8, core);
    dome.addColorStop(1, shade(core, -0.5));
    c.fillStyle = dome;
    c.beginPath();
    c.arc(x, cy0, coreR, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(255,255,255,.85)";
    c.beginPath();
    c.ellipse(x - coreR * 0.38, cy0 - coreR * 0.45, coreR * 0.28, coreR * 0.14, -0.6, 0, Math.PI * 2);
    c.fill();

    // ---- mắt đỏ phát sáng ----
    const hy = y - R * 0.6;
    const flicker = face === "weak" && !reduce && Math.sin(now / 55) > 0.4 ? 0.35 : 1;
    const eyeH = face === "hit" ? R * 0.016 : R * 0.055;
    for (const sd of [-1, 1]) {
      const ex = x + sd * R * 0.15;
      const ey = hy + R * 0.02;
      c.save();
      c.globalCompositeOperation = "lighter";
      const eg = c.createRadialGradient(ex, ey, 0, ex, ey, R * 0.16);
      eg.addColorStop(0, `rgba(255,60,60,${0.7 * flicker})`);
      eg.addColorStop(1, "rgba(255,0,0,0)");
      c.fillStyle = eg;
      c.beginPath();
      c.arc(ex, ey, R * 0.16, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.beginPath();
      c.moveTo(ex - sd * R * 0.1, ey - eyeH * 0.15);
      c.lineTo(ex + sd * R * 0.09, ey - eyeH - (face === "normal" ? R * 0.02 : 0));
      c.lineTo(ex + sd * R * 0.07, ey + eyeH * 0.55);
      c.closePath();
      c.fillStyle = `rgba(255,${face === "weak" ? 110 : 60},50,${flicker})`;
      c.fill();
    }

    // ---- hàm răng (gộp 1 đường vẽ thay vì 12 Path2D + 12 gradient mỗi khung) ----
    const open = face === "hit" ? R * 0.11 : face === "weak" ? R * 0.07 : R * 0.035 + (reduce ? 0 : Math.max(0, breathe) * R * 0.01);
    const my = hy + R * 0.19;
    const mw = R * 0.17;
    c.fillStyle = "#2A0614";
    roundRect(c, x - mw, my - open / 2, mw * 2, open, R * 0.015);
    c.fill();
    const teeth = 6;
    c.beginPath();
    for (let i = 0; i < teeth; i++) {
      const tx = x - mw + (i + 0.5) * ((mw * 2) / teeth);
      const tw = (mw * 2) / teeth / 2;
      for (const up of [1, -1]) {
        const edge = my - (up * open) / 2;
        c.moveTo(tx - tw, edge);
        c.lineTo(tx, edge + up * R * 0.05);
        c.lineTo(tx + tw, edge);
        c.closePath();
      }
    }
    c.fillStyle = "#DCE5F2";
    c.fill();

    // ---- khói & tia điện khi HP ≤ 50% (không shadowBlur) ----
    if (level >= 2 && !reduce) {
      c.save();
      for (let i = 0; i < 4; i++) {
        const ph = ((now / 1400 + i / 4) % 1 + 1) % 1;
        const [sx, sy] = i % 2 ? [0.3, 0.05] : [-0.2, -0.65];
        c.globalAlpha = 0.28 * (1 - ph);
        c.fillStyle = "#9aa3b5";
        c.beginPath();
        c.arc(x + (sx + Math.sin(ph * 6 + i) * 0.04) * R, y + (sy - ph * 0.5) * R, R * (0.05 + ph * 0.12), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      if (Math.sin(now / 40) > (level === 3 ? 0.7 : 0.93)) {
        c.save();
        const sx = x + R * 0.3;
        const sy = y + R * 0.05;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + R * 0.06, sy - R * 0.05);
        c.lineTo(sx + R * 0.02, sy - R * 0.08);
        c.lineTo(sx + R * 0.1, sy - R * 0.14);
        c.strokeStyle = "rgba(125,211,252,.45)";
        c.lineWidth = Math.max(4, R * 0.04);
        c.stroke();
        c.strokeStyle = "#CFF5FF";
        c.lineWidth = Math.max(1.5, R * 0.015);
        c.stroke();
        c.restore();
      }
    }
  }

  private drawMonster(c: CanvasRenderingContext2D, x: number, y: number, R: number, color: string, now: number): void {
    c.beginPath();
    c.ellipse(x, y, R * 0.95, R, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = R * 0.05;
    c.strokeStyle = shade(color, -0.6);
    c.stroke();
    c.fillStyle = "#f5f5f4";
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + s * R * 0.45, y - R * 0.8);
      c.lineTo(x + s * R * 0.75, y - R * 1.25);
      c.lineTo(x + s * R * 0.2, y - R * 0.92);
      c.fill();
    }
    const look = Math.sin(now / 700) * R * 0.04;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(x + s * R * 0.32, y - R * 0.38, R * 0.17, 0, Math.PI * 2);
      c.fillStyle = "#fff";
      c.fill();
      c.beginPath();
      c.arc(x + s * R * 0.32 + look, y - R * 0.36, R * 0.08, 0, Math.PI * 2);
      c.fillStyle = "#111";
      c.fill();
    }
    c.beginPath();
    c.arc(x, y - R * 0.05, R * 0.45, 0.15 * Math.PI, 0.85 * Math.PI);
    c.strokeStyle = "#1f0f0f";
    c.lineWidth = R * 0.07;
    c.stroke();
  }

  private drawBlob(c: CanvasRenderingContext2D, x: number, y: number, R: number, color: string, now: number): void {
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = R * (0.92 + Math.sin(a * 3 + now / 300) * 0.06);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.95;
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
    const g = c.createRadialGradient(x - R * 0.3, y - R * 0.4, R * 0.1, x, y, R);
    g.addColorStop(0, shade(color, 0.5));
    g.addColorStop(1, color);
    c.fillStyle = g;
    c.fill();
    c.beginPath();
    c.arc(x - R * 0.28, y - R * 0.3, R * 0.12, 0, Math.PI * 2);
    c.arc(x + R * 0.28, y - R * 0.3, R * 0.12, 0, Math.PI * 2);
    c.fillStyle = "#111";
    c.fill();
  }
}
