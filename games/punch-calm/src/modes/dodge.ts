import { UI_FONT } from "../ui/fonts";
import { t } from "../i18n";
import type { GameModeKey } from "../challenge/schema";
import { drawBuddy } from "../art/party";
import { KIDS } from "../ui/style";
import { BaseMode } from "./base";
import { drawDizzy, drawGiftBox, drawGlove, drawSpring } from "./glovesFx";
import { FaceDamage } from "./faceDamage";
import type { ModeEngine, ModeEvent, ModeOutcome, ModeTick, Rect, TrackInput } from "./types";

/**
 * NÉ ĐÒN (Dodge Master) — chế độ thứ 7.
 * Hai găng lò xo (đỏ trái, xanh phải) bật ra từ hai hộp quà ở đáy màn hình, nhắm vào má người chơi.
 * Mỗi cú: BÁO TRƯỚC 400 ms (hộp rung, găng lùi lấy đà, dấu "!") → LAO TỚI 110 ms → chạm → THU VỀ nảy lò xo 350 ms.
 * Lúc chạm: nếu đầu người chơi vẫn ở chỗ găng nhắm → TRÚNG (mất combo + hiệu ứng); đã rời đi → NÉ ĐƯỢC (+điểm, +combo).
 * Không thấy rõ mặt (thiếu điểm mốc / độ tin cậy thấp) → găng nằm chờ, KHÔNG chấm điểm, không đoán bừa.
 * Riêng tư: chỉ dùng vị trí điểm mốc khuôn mặt ngay trên máy; không nhận diện danh tính, không lưu, không gửi hình.
 */
type Phase = "idle" | "windup" | "strike" | "impact" | "retract";
interface Glove {
  side: -1 | 1;
  phase: Phase;
  at: number;
  /** điểm nhắm (toạ độ màn hình) — chốt ngay lúc bắt đầu BÁO TRƯỚC */
  tx: number;
  ty: number;
  /** vị trí lúc bắt đầu lao (sau lấy đà) */
  fx: number;
  fy: number;
  /** id cú đấm (chấm điểm một lần) */
  id: number;
  bornAt: number;
  /** kết quả cú này: đã chấm chưa */
  done: boolean;
}

const WINDUP = 400;
const STRIKE = 110;
const IMPACT = 70;
const RETRACT = 350;

/** người chơi tự bật "méo mặt" trước ván (mặc định tắt) — main.ts đặt theo lựa chọn ở hộp thoại tên võ sĩ */
let playerWarpOptIn = false;
export function setDodgeWarp(on: boolean): void {
  playerWarpOptIn = on;
}

export class DodgeMode extends BaseMode implements ModeEngine {
  readonly key: GameModeKey = "dodge";
  private gloves: Glove[] = [];
  private nextAt = 0;
  private queue: (-1 | 1)[] = [];
  private seq = 1;
  private events: ModeEvent[] = [];
  private spawned = 0;
  private input: TrackInput | null = null;
  /** đầu người chơi trên MÀN HÌNH (đã quy đổi) */
  private head: { x: number; y: number; r: number } | null = null;
  private hurtAt = -1e9;
  private hurtSide: -1 | 1 = 1;
  private hurtStreak = 0;
  private dizzyUntil = 0;
  /** vết đỏ trên má: mức 0–3, nhạt dần 2 s */
  private blush = { L: 0, R: 0, atL: -1e9, atR: -1e9 };
  private dodges = 0;
  private hurts = 0;
  /** mặt sưng + bầm tím tích luỹ theo số cú trúng trong ván */
  readonly face = new FaceDamage();
  private boxB = 100;

  protected onStart(now: number): void {
    this.gloves = ([-1, 1] as const).map((side) => ({ side, phase: "idle" as Phase, at: now, tx: 0, ty: 0, fx: 0, fy: 0, id: 0, bornAt: now, done: true }));
    this.nextAt = now + 1200;
    this.queue = [];
    this.events = [];
    this.dodges = 0;
    this.hurts = 0;
    this.hurtStreak = 0;
    this.blush = { L: 0, R: 0, atL: -1e9, atR: -1e9 };
    this.face.reset();
  }

  /** lớp phủ mặt sưng/bầm bật? (Builder có thể tắt; mặc định bật) */
  private swellOn(): boolean {
    return this.c.gameplay.faceSwell !== false;
  }

  protected onResize(): void {
    this.boxB = Math.min(this.w, this.h) * (this.h > this.w ? 0.24 : 0.17);
  }

  /** phép "cover" lật gương: khung video phủ kín màn hình, giữ tỉ lệ (chỉ khi video đã có khung hình sẵn sàng) */
  private cover(): { s: number; ox: number; oy: number; vw: number; vh: number } | null {
    const v = this.input?.kind === "camera" ? this.input.video : null;
    if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return null;
    const s = Math.max(this.w / v.videoWidth, this.h / v.videoHeight);
    return { s, ox: (this.w - v.videoWidth * s) / 2, oy: (this.h - v.videoHeight * s) / 2, vw: v.videoWidth, vh: v.videoHeight };
  }

  track(input: TrackInput | null, _now: number): void {
    this.input = input;
    if (!input || !input.head) {
      this.head = null;
      return;
    }
    if (input.kind === "pointer") {
      this.head = { x: input.head.x, y: input.head.y, r: Math.min(this.w, this.h) * 0.09 };
      return;
    }
    const cv = this.cover();
    if (!cv) {
      this.head = null;
      return;
    }
    // toạ độ chuẩn hoá đã lật gương → màn hình (cùng phép cover với video vẽ phủ)
    const h = input.head;
    this.head = { x: cv.ox + h.x * cv.vw * cv.s, y: cv.oy + h.y * cv.vh * cv.s, r: Math.max(20, h.r * cv.vw * cv.s) };
  }

  private boxPos(side: -1 | 1): { x: number; y: number } {
    const portrait = this.h > this.w;
    return { x: this.w * (side < 0 ? (portrait ? 0.2 : 0.12) : portrait ? 0.8 : 0.88), y: this.h - this.boxB * 0.08 };
  }

  private restPos(g: Glove, now: number): { x: number; y: number } {
    const b = this.boxPos(g.side);
    const B = this.boxB;
    return { x: b.x + g.side * B * 0.05, y: b.y - B * 1.25 + Math.sin(now / 420 + g.side) * B * 0.03 };
  }

  private aim(side: -1 | 1): { x: number; y: number } {
    const h = this.head!;
    // găng trái (hộp trái) đánh má bên trái màn hình, găng phải đánh má phải
    return { x: h.x + side * h.r * 0.75, y: h.y + h.r * 0.2 };
  }

  update(now: number, _elapsed: number, _dur: number, speed: number): ModeTick {
    const out: ModeTick = { spawned: this.spawned, missed: 0, won: false, events: this.events };
    this.spawned = 0;
    this.events = [];
    const g0 = this.c.gameplay;
    // lên lịch cú mới (chỉ khi thấy rõ mặt)
    if (this.head && now >= this.nextAt && !this.queue.length) {
      const first: -1 | 1 = this.ctx.rng() < 0.5 ? -1 : 1;
      this.queue.push(first);
      if (this.ctx.rng() < g0.comboChance) {
        this.queue.push(first === -1 ? 1 : -1);
        if (this.ctx.rng() < 0.4) this.queue.push(first);
      }
      this.nextAt = now + Math.max(550, g0.spawnMs / Math.max(0.5, speed)) * (0.8 + this.ctx.rng() * 0.4);
    }
    if (this.queue.length && this.head) {
      const side = this.queue[0];
      const g = this.gloves.find((x) => x.side === side)!;
      if (g.phase === "idle") {
        this.queue.shift();
        g.phase = "windup";
        g.at = now;
        // CHỐT điểm nhắm NGAY khi báo trước → người chơi có 400 ms + 110 ms để rời khỏi chỗ đó
        const a0 = this.aim(side);
        g.tx = a0.x;
        g.ty = a0.y;
        g.id = this.seq++;
        g.bornAt = now;
        g.done = false;
        this.spawned++;
        this.fx.reduce || this.fx.shake(now, this.u * 0.05);
        // cú kế tiếp trong chuỗi: cách 250 ms
        if (this.queue.length) this.nextAt = Math.max(this.nextAt, now + 250);
      }
    }
    for (const g of this.gloves) {
      const age = now - g.at;
      if (g.phase === "windup" && age >= WINDUP) {
        const r = this.restPos(g, now);
        const back = { x: g.tx, y: g.ty };
        const dx = r.x - back.x;
        const dy = r.y - back.y;
        const L = Math.hypot(dx, dy) || 1;
        g.fx = r.x + (dx / L) * this.boxB * 0.25;
        g.fy = r.y + (dy / L) * this.boxB * 0.25;
        g.phase = "strike";
        g.at = now;
      } else if (g.phase === "strike" && age >= STRIKE) {
        g.phase = "impact";
        g.at = now;
        this.judge(g, now);
      } else if (g.phase === "impact" && age >= IMPACT) {
        g.phase = "retract";
        g.at = now;
      } else if (g.phase === "retract" && age >= RETRACT) {
        g.phase = "idle";
        g.at = now;
      }
    }
    if (this.blush.L && now - this.blush.atL > 2000) this.blush.L = 0;
    if (this.blush.R && now - this.blush.atR > 2000) this.blush.R = 0;
    out.spawned += this.spawned;
    this.spawned = 0;
    out.events = [...(out.events ?? []), ...this.events];
    this.events = [];
    return out;
  }

  /** Lúc găng chạm: đầu còn ở chỗ găng nhắm → TRÚNG; đã rời → NÉ ĐƯỢC. Không thấy mặt → không chấm. */
  private judge(g: Glove, now: number): void {
    if (g.done) return;
    g.done = true;
    const h = this.head;
    if (!h) return;
    const d = Math.hypot(h.x - g.tx, h.y - g.ty);
    if (d < h.r * 1.05) {
      this.hurts++;
      this.hurtStreak++;
      this.hurtAt = now;
      this.hurtSide = g.side;
      if (g.side < 0) {
        this.blush.L = Math.min(3, this.blush.L + 1);
        this.blush.atL = now;
      } else {
        this.blush.R = Math.min(3, this.blush.R + 1);
        this.blush.atR = now;
      }
      this.face.hit(g.side, now);
      if (this.hurtStreak >= 5) {
        this.dizzyUntil = now + 2000;
        this.hurtStreak = 0;
      }
      this.fx.shake(now, Math.min(10, this.u * 0.25));
      this.fx.hit(g.tx, g.ty, g.side < 0 ? "#E8384F" : "#3D8BFF", now, true);
      this.fx.float(g.tx, g.ty - h.r * 0.6, KIDS ? "BỐP!" : "BỤP!", "#ffffff", now, 1.3);
      this.events.push({ kind: "hurt", x: g.tx, y: g.ty, ...this.who(g.side) });
    } else {
      this.dodges++;
      this.hurtStreak = 0;
      this.fx.float(h.x, h.y - h.r * 1.6, t("dodge.nice"), "#7DF3FF", now, 1);
      // né thành công: vệt gió lướt qua chỗ găng nhắm + vòng năng lượng quanh đầu
      this.fx.impact("energy", h.x, h.y, "#7DF3FF", now, 0, false);
      this.events.push({ kind: "dodge", id: g.id, x: h.x, y: h.y - h.r * 1.1, since: g.bornAt, ...this.who(g.side) });
    }
  }

  /** vị trí găng hiện tại */
  private glovePos(g: Glove, now: number): { x: number; y: number; k: number } {
    const r = this.restPos(g, now);
    const age = now - g.at;
    if (g.phase === "idle") return { ...r, k: 0 };
    if (g.phase === "windup") {
      const k = Math.min(1, age / WINDUP);
      const pull = Math.sin(k * Math.PI * 0.5) * this.boxB * 0.25;
      const jitter = Math.sin(now / 25) * this.boxB * 0.02 * k;
      return { x: r.x + jitter, y: r.y + pull, k: 0 };
    }
    if (g.phase === "strike") {
      const k = Math.min(1, age / STRIKE);
      const e = 1 - Math.pow(1 - k, 3);
      return { x: g.fx + (g.tx - g.fx) * e, y: g.fy + (g.ty - g.fy) * e, k: e };
    }
    if (g.phase === "impact") return { x: g.tx, y: g.ty, k: 1 };
    // thu về: dao động tắt dần quanh vị trí nghỉ (lò xo + giảm chấn, 2–3 nhịp)
    const tt = Math.min(1, age / RETRACT);
    const amp = Math.cos(tt * Math.PI * 2.5) * Math.exp(-tt * 4.2);
    return { x: r.x + (g.tx - r.x) * amp, y: r.y + (g.ty - r.y) * amp, k: Math.max(0, amp) };
  }

  /** BẢNG THỬ HIỆU ỨNG (?fxtest): găng trái / phải / combo 3 cú / sao choáng — xem trước không cần chơi */
  test(kind: "left" | "right" | "combo" | "dizzy" | "swell", now: number): void {
    if (!this.head) this.head = { x: this.w / 2, y: this.h * 0.42, r: Math.min(this.w, this.h) * 0.09 };
    if (kind === "dizzy") {
      this.dizzyUntil = now + 2000;
      return;
    }
    if (kind === "swell") {
      this.face.hit(this.face.L <= this.face.R ? -1 : 1, now);
      return;
    }
    const seq: (-1 | 1)[] = kind === "left" ? [-1] : kind === "right" ? [1] : [-1, 1, -1];
    this.queue.length = 0;
    this.queue.push(...seq);
    this.nextAt = now;
  }

  punch(): ModeOutcome {
    // trò này người chơi NÉ, không đấm — vung tay không làm mất combo
    return { kind: "whiff", hadTarget: false };
  }

  cancel(now: number): number {
    for (const g of this.gloves) {
      g.phase = "idle";
      g.at = now;
      g.done = true;
    }
    this.queue = [];
    return 0;
  }

  punchable(): boolean {
    return false;
  }

  obstacles(): Rect[] {
    const B = this.boxB;
    return ([-1, 1] as const).map((s) => {
      const b = this.boxPos(s);
      return { x: b.x - B * 0.6, y: b.y - B * 1.9, w: B * 1.2, h: B * 1.9 };
    });
  }

  progress(): { label: string; value: number; color: string } | null {
    return null;
  }

  nextHint(): string {
    if (!this.head) return t(this.input?.kind === "pointer" ? "dodge.pointerHint" : "dodge.noFace");
    return t("dodge.hint", { ok: this.dodges, hit: this.hurts });
  }

  /** nhãn + màu của găng (theo hộp trái / phải) — cho thống kê "né được / bị trúng" */
  private who(side: number): { label: string; color: string } {
    const tg = this.c.targets[side < 0 ? 0 : 1] ?? this.c.targets[0];
    return { label: tg?.label || (side < 0 ? "L" : "R"), color: tg?.color ?? (side < 0 ? "#E8384F" : "#3D8BFF") };
  }

  draw(c: CanvasRenderingContext2D, now: number): void {
    const cv = this.cover();
    const v = this.input?.kind === "camera" ? this.input.video : null;
    // 1) camera phủ kín màn hình (lật gương) — người chơi thấy chính mình như hiệu ứng AR
    if (v && cv) {
      c.save();
      c.translate(this.w, 0);
      c.scale(-1, 1);
      // lật gương: x' = w - x  → vẽ video tại ox phản chiếu
      c.drawImage(v, this.w - cv.ox - cv.vw * cv.s, cv.oy, cv.vw * cv.s, cv.vh * cv.s);
      c.restore();
      if (this.head && this.swellOn()) this.face.drawCamera(c, v, cv, this.head, this.w, now, this.fx.reduce);
      this.drawWarp(c, v, cv, now);
    }
    const h = this.head;
    // 2) không có camera (chơi bằng chuột): "đầu" là nhân vật theo con trỏ
    if (this.input?.kind === "pointer" && h) {
      const hit = now - this.hurtAt < 300;
      const grow = this.swellOn() ? 1 + 0.25 * this.face.swell() : 1;
      drawBuddy(c, h.x, h.y + h.r * 1.05, h.r * 2.1 * grow, {
        color: KIDS ? "#ffb347" : "#c9a98a",
        face: hit ? "hit" : now < this.dizzyUntil ? "dizzy" : "happy",
        hat: KIDS ? "party" : "none",
        squash: hit ? Math.sin(((now - this.hurtAt) / 300) * Math.PI * 2) * 0.5 : 0,
        noArms: false,
        now,
      });
    }
    // 3) vết bầm tích luỹ + vết đỏ ửng tức thời trên má (bám theo mặt)
    if (h && this.swellOn()) this.face.drawMarks(c, h, now, KIDS);
    if (h) {
      for (const side of [-1, 1] as const) {
        const lv = side < 0 ? this.blush.L : this.blush.R;
        const at = side < 0 ? this.blush.atL : this.blush.atR;
        if (!lv) continue;
        const k = Math.max(0, 1 - (now - at) / 2000);
        const bx = h.x + side * h.r * 0.55;
        const by = h.y + h.r * 0.25;
        const g = c.createRadialGradient(bx, by, 0, bx, by, h.r * 0.5);
        g.addColorStop(0, `rgba(255,40,70,${0.22 * lv * k + 0.05})`);
        g.addColorStop(1, "rgba(255,40,70,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(bx, by, h.r * 0.5, 0, Math.PI * 2);
        c.fill();
      }
      if (now < this.dizzyUntil) drawDizzy(c, h.x, h.y - h.r * 1.15, h.r * 1.1, now, Math.min(1, (this.dizzyUntil - now) / 300));
    }
    // 4) hộp quà + lò xo + găng
    const labels = this.c.targets;
    for (const g of this.gloves) {
      const b = this.boxPos(g.side);
      const tgt = labels[g.side < 0 ? 0 : 1] ?? labels[0];
      const boxCol = tgt?.color ?? (g.side < 0 ? "#ff4fb8" : "#22d3ee");
      const shake = g.phase === "windup" ? this.boxB * 0.03 : 0;
      const m = drawGiftBox(c, b.x, b.y, this.boxB, boxCol, (tgt?.label ?? "").toUpperCase(), shake, now);
      const p = this.glovePos(g, now);
      const G = this.boxB * 0.42 * (1 + p.k * 0.45);
      const ang = Math.atan2(p.y - m.mouthY, p.x - m.mouthX) + Math.PI / 2;
      const cuffX = p.x - Math.sin(ang) * -G * 1.2;
      const cuffY = p.y + Math.cos(ang) * G * 1.2;
      drawSpring(c, m.mouthX, m.mouthY, cuffX, cuffY, this.boxB * 0.16);
      drawGlove(c, p.x, p.y, G, ang, g.side < 0 ? "#E8384F" : "#3D8BFF", g.side);
      if (g.phase === "windup") {
        // TÂM NGẮM cảnh báo tại điểm găng sẽ tới (khép dần trong lúc báo trước) — người chơi biết cần né khỏi đâu
        const kk = Math.min(1, (now - g.at) / 400);
        const rr = this.boxB * (0.9 - kk * 0.45);
        c.save();
        c.globalAlpha = 0.5 + 0.4 * Math.sin(now / 60);
        c.strokeStyle = g.side < 0 ? "#ff5a6e" : "#5aa8ff";
        c.lineWidth = Math.max(2, this.boxB * 0.05);
        c.setLineDash([rr * 0.35, rr * 0.22]);
        c.beginPath();
        c.arc(g.tx, g.ty, rr, now / 300, now / 300 + Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        for (let q = 0; q < 4; q++) {
          const a = (q * Math.PI) / 2;
          c.beginPath();
          c.moveTo(g.tx + Math.cos(a) * rr * 0.55, g.ty + Math.sin(a) * rr * 0.55);
          c.lineTo(g.tx + Math.cos(a) * rr * 1.15, g.ty + Math.sin(a) * rr * 1.15);
          c.stroke();
        }
        c.restore();
        // dấu "!" cảnh báo
        const k = Math.min(1, (now - g.at) / 150);
        c.save();
        c.translate(p.x, p.y - G * 1.9);
        c.scale(k, k);
        c.beginPath();
        c.arc(0, 0, G * 0.42, 0, Math.PI * 2);
        c.fillStyle = "#ffd23a";
        c.fill();
        c.lineWidth = G * 0.08;
        c.strokeStyle = "#fff";
        c.stroke();
        c.fillStyle = "#7a0a2a";
        c.font = `900 ${Math.round(G * 0.6)}px ${UI_FONT}`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("!", 0, G * 0.03);
        c.restore();
      }
    }
    // 5) trúng đòn: mép màn hình loé trắng + vệt nhoè hướng tâm (giả lập zoom blur, rẻ)
    const ha = now - this.hurtAt;
    if (ha < 200 && !this.fx.reduce) {
      const k = 1 - ha / 200;
      const cx = this.w / 2;
      const cy = this.h / 2;
      const vg = c.createRadialGradient(cx, cy, Math.min(this.w, this.h) * 0.3, cx, cy, Math.hypot(this.w, this.h) * 0.6);
      vg.addColorStop(0, "rgba(255,255,255,0)");
      vg.addColorStop(1, `rgba(255,255,255,${0.75 * k})`);
      c.fillStyle = vg;
      c.fillRect(0, 0, this.w, this.h);
      c.save();
      c.strokeStyle = `rgba(255,255,255,${0.5 * k})`;
      c.lineWidth = 3;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r0 = Math.hypot(this.w, this.h) * (0.32 + 0.05 * Math.sin(i * 7));
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        c.lineTo(cx + Math.cos(a) * r0 * 1.5, cy + Math.sin(a) * r0 * 1.5);
        c.stroke();
      }
      c.restore();
    }
  }

  /**
   * MÉO MẶT (tuỳ chọn, mặc định TẮT): chỉ khi Builder cho phép VÀ người chơi tự bật trước ván.
   * Vẽ lại vùng má bị đấm từ chính khung camera, nén về phía tâm mặt (lõm 150 ms rồi đàn hồi 300 ms).
   */
  private drawWarp(c: CanvasRenderingContext2D, v: HTMLVideoElement, cv: { s: number; ox: number; oy: number; vw: number; vh: number }, now: number): void {
    if (!this.c.gameplay.faceWarp || !playerWarpOptIn || this.fx.reduce) return;
    const h = this.head;
    const age = now - this.hurtAt;
    if (!h || age > 450) return;
    const k = age < 150 ? age / 150 : Math.max(0, Math.cos(((age - 150) / 300) * Math.PI * 1.5) * Math.exp(-(age - 150) / 160));
    const cx = h.x + this.hurtSide * h.r * 0.55;
    const cy = h.y + h.r * 0.2;
    const R = h.r * 0.75;
    c.save();
    c.beginPath();
    c.ellipse(cx, cy, R, R * 1.15, 0, 0, Math.PI * 2);
    c.clip();
    c.translate(cx, cy);
    c.scale(1 - 0.32 * k, 1 + 0.06 * k);
    c.translate(-cx - this.hurtSide * R * 0.3 * k, -cy);
    c.translate(this.w, 0);
    c.scale(-1, 1);
    c.drawImage(v, this.w - cv.ox - cv.vw * cv.s, cv.oy, cv.vw * cv.s, cv.vh * cv.s);
    c.restore();
  }
}
