import { t } from "../i18n";
import type { ChallengeTarget, GameModeKey, Position } from "../challenge/schema";
import { BaseMode } from "./base";
import { dark, drawBuddy, light, mix, outBack, printOn, softShadow, starPath } from "../art/party";
import { KIDS } from "../ui/style";
import { probeHitsCircle, type ModeEngine, type ModeOutcome, type ModeTick, type PunchProbe, type Rect } from "./types";

/**
 * TARGET RUSH — 5 ô vị trí (trái, phải, trên, dưới, giữa; chọn được trong Builder).
 * Chỉ ô ĐANG SÁNG mới tính điểm. Đấm ô đang tắt = "sai": không điểm, mất combo theo thể lệ.
 * Ô sáng tắt sau lifeMs nếu không bị đấm (= bỏ lỡ). Tốc độ sáng và thời gian sáng nhanh dần theo cấp.
 */
interface Pad {
  pos: Position;
  x: number;
  y: number;
  r: number;
  target: ChallengeTarget | null;
  /** đang sáng từ / tới */
  onAt: number;
  offAt: number;
  state: "off" | "on" | "hit" | "missed";
  stateAt: number;
}

const LAYOUT: Record<Position, [number, number]> = {
  left: [0.16, 0.55],
  right: [0.84, 0.55],
  top: [0.5, 0.22],
  bottom: [0.5, 0.86],
  center: [0.5, 0.55],
};

export class TargetRushMode extends BaseMode implements ModeEngine {
  readonly key: GameModeKey = "rush";
  private pads: Pad[] = [];
  private nextAt = 0;
  private hits = 0;
  private lastPos: Position | null = null;

  protected onStart(now: number): void {
    this.hits = 0;
    this.pads = this.c.gameplay.positions.map((pos) => ({ pos, x: 0, y: 0, r: 0, target: null, onAt: 0, offAt: 0, state: "off", stateAt: 0 }));
    this.onResize();
    this.nextAt = now + 300;
  }

  protected onResize(): void {
    const a = this.area;
    const base = Math.min(a.w * 0.13, a.h * 0.17) * (this.c?.gameplay.targetScale ?? 1);
    for (const p of this.pads) {
      const [fx, fy] = LAYOUT[p.pos];
      p.r = base * (p.target?.size ?? 1);
      p.x = a.x + a.w * fx;
      p.y = a.y + a.h * fy;
      // giữ trong vùng chơi
      p.x = Math.max(a.x + p.r, Math.min(a.x + a.w - p.r, p.x));
      p.y = Math.max(a.y + p.r, Math.min(a.y + a.h - p.r, p.y));
    }
  }

  update(now: number, _elapsed: number, _dur: number, speed: number): ModeTick {
    const g = this.c.gameplay;
    let missed = 0;
    let spawned = 0;
    for (const p of this.pads) {
      if (p.state === "on" && now >= p.offAt) {
        p.state = "missed";
        p.stateAt = now;
        missed++;
      }
      if ((p.state === "hit" || p.state === "missed") && now - p.stateAt > 260) {
        p.state = "off";
        p.target = null;
      }
    }
    const lit = this.pads.filter((p) => p.state === "on").length;
    if (now >= this.nextAt && lit < Math.min(g.simultaneous, this.pads.length)) {
      const free = this.pads.filter((p) => p.state === "off" && p.pos !== this.lastPos);
      const pool = free.length ? free : this.pads.filter((p) => p.state === "off");
      if (pool.length) {
        const p = pool[Math.floor(this.ctx.rng() * pool.length)];
        const nt = this.nextTarget();
        p.target = nt?.t ?? null;
        p.state = "on";
        p.onAt = p.stateAt = now;
        p.offAt = now + g.lifeMs / speed;
        this.lastPos = p.pos;
        this.onResize();
        spawned++;
      }
      this.nextAt = now + (g.spawnMs / speed) * (0.8 + this.ctx.rng() * 0.4);
    }
    const won = g.winCondition === "hits" && this.hits >= g.targetHits;
    return { spawned, missed, won };
  }

  punch(p: PunchProbe, now: number, damage: number): ModeOutcome {
    let best: Pad | null = null;
    let bd = Infinity;
    for (const pad of this.pads) {
      if (!probeHitsCircle(p, pad.x, pad.y, pad.r)) continue;
      const d = (p.x - pad.x) ** 2 + (p.y - pad.y) ** 2;
      if (d < bd) {
        bd = d;
        best = pad;
      }
    }
    // chỉ ô đang sáng LÚC cú đấm xảy ra (p.time) — ô vừa tắt trước cú đấm không tính
    if (best && best.state === "on" && p.time >= best.onAt && p.time <= best.offAt) {
      const t = best.target!;
      best.state = "hit";
      best.stateAt = now;
      this.hits++;
      this.fx.burst(best.x, best.y, t.color, now, 14, "circle", 1.1);
      return { kind: "hit", hitId: this.hitSeq++, target: t, x: best.x, y: best.y, damage, broke: true, dropX: best.x, dropY: best.y, since: best.onAt };
    }
    if (best && best.state !== "on") return { kind: "wrong", x: best.x, y: best.y };
    return { kind: "whiff", hadTarget: this.pads.some((x) => x.state === "on") };
  }

  cancel(now: number): number {
    let n = 0;
    for (const p of this.pads)
      if (p.state === "on") {
        p.state = "off";
        p.target = null;
        n++;
      }
    this.nextAt = now + 600;
    return n;
  }

  punchable(): boolean {
    return this.pads.some((p) => p.state === "on");
  }

  obstacles(): Rect[] {
    return this.pads.map((p) => ({ x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 }));
  }

  progress(): { label: string; value: number; color: string } | null {
    const g = this.c.gameplay;
    return g.winCondition === "hits" ? { label: t("play.rushHits", { n: this.hits, total: g.targetHits }), value: this.hits / g.targetHits, color: "#22c55e" } : null;
  }

  nextHint(): string {
    const on = this.pads.filter((p) => p.state === "on" && p.target);
    return on.length ? t("play.hitThese", { list: on.map((p) => p.target!.label).join(" · ") }) : t("play.waitLit");
  }

  /**
   * Bục lò xo 3D nổi giữa không trung (5 vị trí). Ô SÁNG = một bạn mũm mĩm bật lên cầm bảng nhãn;
   * ô tắt = bục trống tối màu. Trúng: nén-dãn + mặt choáng rồi thụt xuống; bỏ lỡ: mặt buồn thụt xuống.
   */
  draw(c: CanvasRenderingContext2D, now: number): void {
    const sorted = [...this.pads].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const t = p.target;
      const col = t?.color ?? "#9b8cff";
      const r = p.r;
      const px = p.x;
      const top = p.y + r * 0.55;
      const rx = r * 0.95;
      const ry = rx * 0.34;
      const ph = r * 0.62;
      const on = p.state === "on";
      const live = on || p.state === "hit" || p.state === "missed";
      const padCol = live ? col : KIDS ? "#b7a9e8" : "#5b6385";
      // người lớn: thân kim loại tối, màu mục tiêu chỉ ở đèn neon
      const bodyCol = KIDS ? padCol : live ? mix(col, "#14122a", 0.7) : "#2b2f48";
      c.save();
      softShadow(c, px, top + ph + ry * 0.6, rx * 1.15, ry * 0.9, 0.22);
      // thân trụ
      const sg = c.createLinearGradient(px - rx, 0, px + rx, 0);
      sg.addColorStop(0, dark(bodyCol, 0.3));
      sg.addColorStop(0.35, light(bodyCol, KIDS ? 0.25 : 0.18));
      sg.addColorStop(0.6, bodyCol);
      sg.addColorStop(1, dark(bodyCol, 0.45));
      c.beginPath();
      c.moveTo(px - rx, top);
      c.lineTo(px - rx, top + ph);
      c.ellipse(px, top + ph, rx, ry, 0, Math.PI, 0, true);
      c.lineTo(px + rx, top);
      c.closePath();
      c.fillStyle = sg;
      c.fill();
      // người lớn: dải LED chạy quanh chân bục (vẽ hai nét thay shadowBlur để giữ 60 fps ổn định trên Chrome)
      if (!KIDS) {
        c.save();
        c.beginPath();
        c.ellipse(px, top + ph * 0.92, rx * 0.995, ry, 0, 0.05 * Math.PI, 0.95 * Math.PI);
        if (live) {
          c.globalAlpha = 0.28;
          c.lineWidth = Math.max(5, r * 0.11);
          c.strokeStyle = col;
          c.stroke();
          c.globalAlpha = 1;
        }
        c.lineWidth = Math.max(2, r * 0.035);
        c.strokeStyle = live ? light(col, 0.25) : "rgba(120,200,255,.35)";
        c.stroke();
        c.restore();
      }
      // đèn quanh bục (nhấp nháy khi sáng) — bản trẻ em
      for (let i = 0; i < (KIDS ? 7 : 0); i++) {
        const a = Math.PI * (0.1 + (i / 6) * 0.8);
        const bx = px - Math.cos(a) * rx * 0.92;
        const by = top + ph * 0.12 + Math.sin(a) * ry * 0.75;
        const lit = on && (Math.floor(now / 160) + i) % 2 === 0;
        c.fillStyle = lit ? "#fffbd0" : live ? "#ffd23a" : "rgba(255,255,255,.45)";
        c.beginPath();
        c.arc(bx, by, Math.max(2, rx * 0.05), 0, Math.PI * 2);
        c.fill();
      }
      // CHỮ IN LÊN THÂN BỤC (uốn theo thân trụ) — luôn thấy mục tiêu của bục, không còn biển dán chìa ra ngoài
      // mặt trên + miệng hố
      c.beginPath();
      c.ellipse(px, top, rx, ry, 0, 0, Math.PI * 2);
      const tg = c.createLinearGradient(0, top - ry, 0, top + ry);
      tg.addColorStop(0, KIDS ? light(padCol, 0.55) : light(bodyCol, 0.35));
      tg.addColorStop(1, KIDS ? light(padCol, 0.1) : bodyCol);
      c.fillStyle = tg;
      c.fill();
      const hr = rx * 0.74;
      const hry = ry * 0.68;
      const hy = top + ry * 0.06;
      c.beginPath();
      c.ellipse(px, hy, hr, hry, 0, 0, Math.PI * 2);
      c.fillStyle = KIDS ? "#3a1460" : "#0b0a1d";
      c.fill();
      // viền neon quanh miệng bục (vẽ hai nét nhẹ thay cho shadowBlur tốn GPU)
      if (!KIDS) {
        c.save();
        c.beginPath();
        c.ellipse(px, top, rx * 0.97, ry * 0.95, 0, 0, Math.PI * 2);
        if (live) {
          c.globalAlpha = 0.28;
          c.lineWidth = Math.max(6, r * 0.14);
          c.strokeStyle = col;
          c.stroke();
          c.globalAlpha = 1;
        }
        c.lineWidth = Math.max(2, r * 0.05);
        c.strokeStyle = live ? light(col, 0.35) : "rgba(140,210,255,.45)";
        c.stroke();
        c.restore();
      }
      if (live && t?.label) {
        const ly = top + ry * 1.45 + (ph - ry * 0.45) * 0.5;
        if (KIDS) printOn(c, t.label.toUpperCase(), px, ly, rx * 1.45, ph * 0.66, { fill: "#ffffff", stroke: dark(padCol, 0.5), maxPx: Math.max(12, r * 0.28) * (this.c.gameplay.labelScale ?? 1), minPx: 9, maxLines: 2 }, 0.45);
        else {
          // màn hình LED trên thân bục: nền kính tối, viền neon, chữ sắc nét — không dùng shadowBlur mỗi khung
          const sw = rx * 1.5;
          const sh = Math.min(ph * 0.62, r * 0.36);
          c.save();
          c.beginPath();
          c.roundRect(px - sw / 2, ly - sh / 2, sw, sh, sh * 0.3);
          const sgr = c.createLinearGradient(0, ly - sh / 2, 0, ly + sh / 2);
          sgr.addColorStop(0, "rgba(8,6,24,.92)");
          sgr.addColorStop(1, "rgba(24,18,50,.92)");
          c.fillStyle = sgr;
          c.fill();
          c.globalAlpha = 0.28;
          c.lineWidth = Math.max(4, r * 0.07);
          c.strokeStyle = col;
          c.stroke();
          c.globalAlpha = 1;
          c.lineWidth = Math.max(1.5, r * 0.025);
          c.strokeStyle = light(col, 0.3);
          c.stroke();
          c.restore();
          printOn(c, t.label.toUpperCase(), px, ly, sw * 0.88, sh * 0.84, { fill: "#ffffff", stroke: dark(col, 0.35), maxPx: Math.max(12, r * 0.26) * (this.c.gameplay.labelScale ?? 1), minPx: 9, maxLines: 2 });
        }
      }
      // nhân vật bật lên
      if (live && t) {
        const age = now - (on ? p.onAt : p.stateAt);
        let rise = on ? Math.min(1, age / 170) : Math.max(0, 1 - age / 240);
        rise = on ? outBack(rise) : rise;
        const s = r * 1.55;
        const feet = hy + (1 - rise) * s * 1.05 - s * 0.12;
        const sq = p.state === "hit" ? Math.sin(Math.min(1, age / 240) * Math.PI * 2) * 0.6 : on ? Math.max(0, 1 - age / 220) * -0.3 : 0;
        c.save();
        c.beginPath();
        c.rect(px - s * 1.4, hy - s * 2.4, s * 2.8, s * 2.4);
        c.ellipse(px, hy, hr, hry, 0, 0, Math.PI);
        c.clip();
        // lò xo
        if (feet < hy + hry) {
          c.strokeStyle = "#d5dbe6";
          c.lineWidth = Math.max(2, s * 0.045);
          c.lineJoin = "round";
          c.beginPath();
          for (let i = 0; i <= 5; i++) c.lineTo(px + (i % 2 ? 1 : -1) * s * 0.14, feet + ((hy + hry - feet) * i) / 5);
          c.stroke();
        }
        const img = this.img(t.image);
        if (!KIDS && this.c.gameplay.rushLook === "board") drawBoard(c, px, feet, s, col, p.state, age, !!img);
        else if (!KIDS) {
          // BẢN NGƯỜI LỚN: nhân vật "văn phòng" — vest tối, sơ mi trắng, cà vạt màu mục tiêu, kính râm; quầng sáng nhẹ phía sau
          if (on) {
            c.save();
            c.globalAlpha = 0.22;
            c.fillStyle = col;
            c.beginPath();
            c.arc(px, feet - s * 0.52, s * 0.52, 0, Math.PI * 2);
            c.fill();
            c.restore();
          }
          drawBuddy(c, px, feet, s, { color: mix(col, "#e9e4f5", 0.18), squash: sq, face: p.state === "hit" ? "hit" : p.state === "missed" ? "sad" : "cool", hat: "none", suit: light(col, 0.1), noShadow: true, wave: on, now, noArms: !!img });
        } else drawBuddy(c, px, feet, s, { color: col, squash: sq, face: p.state === "hit" ? "hit" : p.state === "missed" ? "sad" : "happy", hat: (["party", "crown", "ears", "helmet", "guard"] as const)[(p.pos.length + Math.floor(p.onAt / 1000)) % 5], hatColor: "#22d3ee", noShadow: true, wave: on, now, noArms: !!img });
        if (img) {
          c.save();
          c.beginPath();
          c.arc(px, feet - s * 0.55, s * 0.3, 0, Math.PI * 2);
          c.clip();
          c.drawImage(img, px - s * 0.3, feet - s * 0.85, s * 0.6, s * 0.6);
          c.restore();
        }
        c.restore();
        // bảng nhãn trước bụng + vòng đếm ngược
        if (on) {
          const k = Math.max(0, (p.offAt - now) / Math.max(1, p.offAt - p.onAt));
          c.lineCap = "round";
          c.lineWidth = Math.max(3, r * (KIDS ? 0.08 : 0.05));
          c.strokeStyle = KIDS ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.16)";
          c.beginPath();
          c.ellipse(px, top, rx * 1.12, ry * 1.4, 0, 0, Math.PI * 2);
          c.stroke();
          c.strokeStyle = k > 0.35 ? "#ffd23a" : "#ff3b4f";
          c.beginPath();
          c.ellipse(px, top, rx * 1.12, ry * 1.4, 0, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
          c.stroke();
        }
      }
      // mép trước miệng hố
      c.beginPath();
      c.ellipse(px, hy, hr, hry, 0, 0, Math.PI);
      c.ellipse(px, top, rx, ry, 0, Math.PI, 0, true);
      c.closePath();
      c.fillStyle = light(padCol, 0.3);
      c.fill();
      c.restore();
    }
  }
}

/** Phong cách NGƯỜI LỚN: bảng bia 3D (vòng đồng tâm, viền kim loại) bật lên trên cần — không mặt hoạt hình */
function drawBoard(c: CanvasRenderingContext2D, x: number, feet: number, s: number, col: string, state: string, age: number, hasImg: boolean): void {
  const R = s * 0.38;
  const cy = feet - s * 0.66;
  const tilt = state === "hit" ? Math.sin(Math.min(1, age / 260) * Math.PI) * 0.55 : 0;
  const pulse = state === "on" ? 0.6 + 0.4 * Math.sin(age / 140) : 0.4;
  // cần đỡ chrome + khớp nối
  const pole = c.createLinearGradient(x - s * 0.04, 0, x + s * 0.04, 0);
  pole.addColorStop(0, "#4a5266");
  pole.addColorStop(0.5, "#f2f5fa");
  pole.addColorStop(1, "#4a5266");
  c.fillStyle = pole;
  c.fillRect(x - s * 0.03, cy + R * 0.8, s * 0.06, feet - cy - R * 0.8);
  c.beginPath();
  c.arc(x, cy + R * 1.08, s * 0.055, 0, Math.PI * 2);
  c.fillStyle = "#c9d1de";
  c.fill();
  c.save();
  c.translate(x, cy);
  c.scale(Math.cos(tilt), 1);
  // quầng neon theo màu mục tiêu (nhịp khi đang sáng)
  const aura = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 1.7);
  const hex = dark(col, 0); // chuẩn hoá về #rrggbb
  aura.addColorStop(0, `${hex}${Math.round(pulse * 110).toString(16).padStart(2, "0")}`);
  aura.addColorStop(1, `${hex}00`);
  c.fillStyle = aura;
  c.beginPath();
  c.arc(0, 0, R * 1.7, 0, Math.PI * 2);
  c.fill();
  // độ dày bảng (mặt sau lệch xuống) → khối 3D
  c.beginPath();
  c.arc(0, R * 0.09, R * 1.12, 0, Math.PI * 2);
  c.fillStyle = "#1b1730";
  c.fill();
  // viền vàng kim vát cạnh
  c.beginPath();
  c.arc(0, 0, R * 1.12, 0, Math.PI * 2);
  const rim = c.createLinearGradient(0, -R * 1.12, 0, R * 1.12);
  rim.addColorStop(0, "#fff3b0");
  rim.addColorStop(0.45, "#ffc53d");
  rim.addColorStop(1, "#a86a00");
  c.fillStyle = rim;
  c.fill();
  // các vòng: màu mục tiêu xen xanh than, vạch trắng mảnh
  const rings = [col, "#171a33", col, "#171a33"];
  rings.forEach((rc, i) => {
    const rr = R * (1 - i * 0.2);
    c.beginPath();
    c.arc(0, 0, rr, 0, Math.PI * 2);
    const g = c.createRadialGradient(-rr * 0.35, -rr * 0.4, rr * 0.05, 0, 0, rr);
    g.addColorStop(0, rc === "#171a33" ? "#2c3156" : light(rc, 0.35));
    g.addColorStop(1, rc === "#171a33" ? "#0e1024" : dark(rc, 0.3));
    c.fillStyle = g;
    c.fill();
    c.lineWidth = Math.max(1, R * 0.025);
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.stroke();
  });
  // tâm vàng phát sáng + ngôi sao
  const cr = R * 0.2;
  c.save();
  c.globalAlpha = 0.35 * pulse;
  c.fillStyle = "#ffd23a";
  c.beginPath();
  c.arc(0, 0, cr * 1.75, 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = 1;
  c.beginPath();
  c.arc(0, 0, cr, 0, Math.PI * 2);
  const cg = c.createRadialGradient(-cr * 0.3, -cr * 0.3, 1, 0, 0, cr);
  cg.addColorStop(0, "#fffbd0");
  cg.addColorStop(1, "#ff9f0a");
  c.fillStyle = cg;
  c.fill();
  c.restore();
  starPath(c, cr * 0.62);
  c.fillStyle = "#fff";
  c.fill();
  // phản quang kính
  c.fillStyle = "rgba(255,255,255,.35)";
  c.beginPath();
  c.ellipse(-R * 0.38, -R * 0.55, R * 0.34, R * 0.12, -0.55, 0, Math.PI * 2);
  c.fill();
  if (state === "missed") {
    c.fillStyle = "rgba(10,6,24,.55)";
    c.beginPath();
    c.arc(0, 0, R * 1.12, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  void hasImg;
}
