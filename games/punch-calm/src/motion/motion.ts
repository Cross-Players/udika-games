/**
 * MOTION RECOGNITION ENGINE (nền tảng cho các chế độ 07–11). DÙNG CHUNG khung xương Pose đã có — KHÔNG thêm model.
 *
 * Nguyên tắc (yêu cầu "nhận diện bền vững"):
 *  - Không quyết định từ MỘT khung hình: mỗi động tác là một máy trạng thái chạy theo chuỗi thời gian
 *    (trung tính → bắt đầu → giữ đủ thời gian → hoàn thành → phải TRỞ VỀ trung tính mới tính lần sau).
 *  - Điểm mốc dưới ngưỡng tin cậy → coi như KHÔNG CÓ, không đoán. Thiếu điểm cần thiết → INSUFFICIENT_DATA, không ghi nhận.
 *  - Mọi ngưỡng đo theo kích thước người chơi (bề rộng vai / chiều dài thân) → không phụ thuộc khoảng cách tới camera.
 *  - Ngưỡng là GIÁ TRỊ KHỞI ĐIỂM, CHƯA hiệu chỉnh bằng dữ liệu thật — phải đo bằng video gắn nhãn trước khi dùng thương mại.
 *  - Động tác nhẹ, an toàn: nghiêng đầu ~12°, nghiêng người ~10°, nhảy chỉ cần nhấc hông ~12% chiều dài thân.
 * Toạ độ: 0..1, đã lật gương (trái màn hình = bên trái người xem), y hướng xuống.
 */
import type { Body, BodyExtra, Pt } from "../input/playerLock";

export type MotionGroup = "arm" | "head" | "body" | "leg" | "boxing";
export type MotionId =
  | "BOTH_ARMS_RAISE"
  | "LEFT_ARM_RAISE"
  | "RIGHT_ARM_RAISE"
  | "LEFT_TO_RIGHT_SWIPE"
  | "RIGHT_TO_LEFT_SWIPE"
  | "HEAD_TILT_LEFT"
  | "HEAD_TILT_RIGHT"
  | "LEAN_LEFT"
  | "LEAN_RIGHT"
  | "SQUAT"
  | "JUMP"
  | "LEFT_KNEE_RAISE"
  | "RIGHT_KNEE_RAISE";

/** Camera cần nhìn thấy gì */
export type BodyNeed = "upper" | "full";

export interface MotionDef {
  id: MotionId;
  vi: string;
  en: string;
  group: MotionGroup;
  need: BodyNeed;
  /** điểm mốc bắt buộc */
  points: (keyof Body | keyof BodyExtra)[];
  /** giữ tư thế tối thiểu (ms) trước khi tính */
  minHoldMs: number;
  /** quá thời gian này mà chưa hoàn thành → huỷ chu kỳ */
  maxMs: number;
  /** nghỉ tối thiểu giữa hai lần ghi nhận (ms) */
  cooldownMs: number;
  /** an toàn: động tác có nhảy / tác động mạnh (tắt được bằng chế độ Low Impact) */
  impact: boolean;
}

export const MOTIONS: Record<MotionId, MotionDef> = {
  BOTH_ARMS_RAISE: { id: "BOTH_ARMS_RAISE", vi: "Giơ hai tay lên cao", en: "Raise both arms", group: "arm", need: "upper", points: ["shoulderL", "shoulderR", "wristL", "wristR", "elbowL", "elbowR"], minHoldMs: 250, maxMs: 3000, cooldownMs: 500, impact: false },
  LEFT_ARM_RAISE: { id: "LEFT_ARM_RAISE", vi: "Giơ tay trái", en: "Raise left arm", group: "arm", need: "upper", points: ["shoulderL", "shoulderR", "wristL", "elbowL"], minHoldMs: 250, maxMs: 3000, cooldownMs: 500, impact: false },
  RIGHT_ARM_RAISE: { id: "RIGHT_ARM_RAISE", vi: "Giơ tay phải", en: "Raise right arm", group: "arm", need: "upper", points: ["shoulderL", "shoulderR", "wristR", "elbowR"], minHoldMs: 250, maxMs: 3000, cooldownMs: 500, impact: false },
  LEFT_TO_RIGHT_SWIPE: { id: "LEFT_TO_RIGHT_SWIPE", vi: "Quét tay trái → phải", en: "Swipe left → right", group: "arm", need: "upper", points: ["shoulderL", "shoulderR"], minHoldMs: 0, maxMs: 600, cooldownMs: 350, impact: false },
  RIGHT_TO_LEFT_SWIPE: { id: "RIGHT_TO_LEFT_SWIPE", vi: "Quét tay phải → trái", en: "Swipe right → left", group: "arm", need: "upper", points: ["shoulderL", "shoulderR"], minHoldMs: 0, maxMs: 600, cooldownMs: 350, impact: false },
  HEAD_TILT_LEFT: { id: "HEAD_TILT_LEFT", vi: "Nghiêng đầu trái", en: "Tilt head left", group: "head", need: "upper", points: ["shoulderL", "shoulderR", "earL", "earR"], minHoldMs: 300, maxMs: 3000, cooldownMs: 500, impact: false },
  HEAD_TILT_RIGHT: { id: "HEAD_TILT_RIGHT", vi: "Nghiêng đầu phải", en: "Tilt head right", group: "head", need: "upper", points: ["shoulderL", "shoulderR", "earL", "earR"], minHoldMs: 300, maxMs: 3000, cooldownMs: 500, impact: false },
  LEAN_LEFT: { id: "LEAN_LEFT", vi: "Nghiêng người trái", en: "Lean left", group: "body", need: "full", points: ["shoulderL", "shoulderR", "hipL", "hipR"], minHoldMs: 250, maxMs: 3000, cooldownMs: 400, impact: false },
  LEAN_RIGHT: { id: "LEAN_RIGHT", vi: "Nghiêng người phải", en: "Lean right", group: "body", need: "full", points: ["shoulderL", "shoulderR", "hipL", "hipR"], minHoldMs: 250, maxMs: 3000, cooldownMs: 400, impact: false },
  SQUAT: { id: "SQUAT", vi: "Cúi / nhún người", en: "Squat / duck", group: "body", need: "full", points: ["shoulderL", "shoulderR", "hipL", "hipR", "kneeL", "kneeR"], minHoldMs: 200, maxMs: 3000, cooldownMs: 500, impact: false },
  JUMP: { id: "JUMP", vi: "Nhảy tại chỗ", en: "Jump", group: "leg", need: "full", points: ["hipL", "hipR", "kneeL", "kneeR", "ankleL", "ankleR", "shoulderL", "shoulderR"], minHoldMs: 0, maxMs: 1200, cooldownMs: 350, impact: true },
  LEFT_KNEE_RAISE: { id: "LEFT_KNEE_RAISE", vi: "Nâng gối trái", en: "Raise left knee", group: "leg", need: "full", points: ["hipL", "hipR", "kneeL"], minHoldMs: 150, maxMs: 2000, cooldownMs: 300, impact: false },
  RIGHT_KNEE_RAISE: { id: "RIGHT_KNEE_RAISE", vi: "Nâng gối phải", en: "Raise right knee", group: "leg", need: "full", points: ["hipL", "hipR", "kneeR"], minHoldMs: 150, maxMs: 2000, cooldownMs: 300, impact: false },
};

/** Ngưỡng (theo bề rộng vai `sw` hoặc chiều dài thân `tl`). Chỉnh được theo thiết bị / trạm. */
export interface MotionThresholds {
  minVisibility: number;
  /** cổ tay cao hơn vai bao nhiêu (× tl) mới là "giơ tay" */
  raise: number;
  /** quét: cổ tay đi ngang ≥ bao nhiêu × sw trong maxMs */
  swipe: number;
  /** nghiêng đầu (độ) so với đường vai */
  headTiltDeg: number;
  /** nghiêng người (độ) của trục thân */
  leanDeg: number;
  /** cúi: hông hạ ≥ bao nhiêu × tl so với lúc đứng */
  squat: number;
  /** nhảy: hông + cổ chân nhấc ≥ bao nhiêu × tl so với lúc đứng */
  jump: number;
  /** nâng gối: gối cao hơn mức (hông + x × tl) */
  knee: number;
}
export const DEFAULT_THRESHOLDS: MotionThresholds = { minVisibility: 0.5, raise: 0.15, swipe: 0.9, headTiltDeg: 12, leanDeg: 10, squat: 0.22, jump: 0.12, knee: 0.25 };

/** Trạng thái nhận diện chung (yêu cầu "robust camera") */
export type RecognitionState = "CLEAR" | "DEGRADED" | "RECOVERING" | "INSUFFICIENT_DATA" | "PLAYER_LOST";

/**
 * Hợp nhất trạng thái: chất lượng hình + khoá người chơi + đủ điểm mốc cần thiết.
 * Chỉ CLEAR và DEGRADED được phép tính động tác / điểm.
 */
export function recognitionState(o: { qualityOk: boolean; qualityMarginal: boolean; lock: "idle" | "locked" | "lost" | "expired"; hasNeededPoints: boolean }): RecognitionState {
  if (o.lock === "expired" || o.lock === "idle") return "PLAYER_LOST";
  if (o.lock === "lost") return "RECOVERING";
  if (!o.qualityOk) return "INSUFFICIENT_DATA";
  if (!o.hasNeededPoints) return "INSUFFICIENT_DATA";
  return o.qualityMarginal ? "DEGRADED" : "CLEAR";
}
export const SCORING_ALLOWED: Record<RecognitionState, boolean> = { CLEAR: true, DEGRADED: true, RECOVERING: false, INSUFFICIENT_DATA: false, PLAYER_LOST: false };

function pt(b: Body, k: string): Pt | undefined {
  return (b as unknown as Record<string, Pt | undefined>)[k] ?? (b.extra as unknown as Record<string, Pt | undefined> | undefined)?.[k];
}

/** Camera nhìn thấy được tới đâu: "full" (thấy hông-gối-cổ chân), "upper" (vai-khuỷu-cổ tay), "none" */
export function visibleBody(b: Body | null, minV = DEFAULT_THRESHOLDS.minVisibility): "full" | "upper" | "none" {
  if (!b) return "none";
  const ok = (...ks: string[]) => ks.every((k) => (pt(b, k)?.v ?? 0) >= minV);
  if (!ok("shoulderL", "shoulderR")) return "none";
  const upper = ok("elbowL", "elbowR") || ok("wristL", "wristR");
  const full = ok("hipL", "hipR", "kneeL", "kneeR", "ankleL", "ankleR");
  return full ? "full" : upper ? "upper" : "none";
}

/** Có được BẮT ĐẦU chế độ cần `need` không (VD không cho bắt đầu trò nhảy khi camera không thấy chân) */
export function canStartMode(b: Body | null, need: BodyNeed): { ok: boolean; reason: string } {
  const v = visibleBody(b);
  if (v === "none") return { ok: false, reason: "Không thấy người chơi — đứng vào giữa khung hình." };
  if (need === "full" && v !== "full") return { ok: false, reason: "Trò chơi này cần thấy TOÀN THÂN (hông, đầu gối, cổ chân). Lùi xa camera hoặc hạ camera thấp hơn." };
  return { ok: true, reason: "" };
}

export interface MotionEvent {
  id: MotionId;
  at: number;
  /** độ tin cậy nhỏ nhất của các điểm mốc dùng trong lần ghi nhận */
  confidence: number;
}

type Phase = "neutral" | "active" | "done";
interface Track {
  phase: Phase;
  since: number;
  lastEmit: number;
  /** quét: điểm bắt đầu */
  sx: number;
  st: number;
}

const deg = (r: number) => (r * 180) / Math.PI;
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });

/**
 * Bộ nhận diện chạy theo thời gian cho MỘT người chơi (khung xương của người đã khoá).
 * update(body, t) trả về các động tác vừa HOÀN THÀNH ở khung này (mỗi chu kỳ chỉ một lần).
 */
export class MotionEngine {
  th: MotionThresholds = { ...DEFAULT_THRESHOLDS };
  /** Low Impact: tắt các động tác có nhảy (thay bằng nâng gối / nhún nhẹ ở tầng trò chơi) */
  lowImpact = false;
  enabled: Set<MotionId> = new Set(Object.keys(MOTIONS) as MotionId[]);
  private tracks = new Map<MotionId, Track>();
  /** tư thế đứng chuẩn (cập nhật chậm khi người chơi đứng yên) */
  private stand: { hipY: number; ankleY: number; tl: number } | null = null;
  private wristHist: { t: number; lx: number; rx: number; lv: number; rv: number }[] = [];
  /** trạng thái gần nhất (để Motion Lab hiển thị) */
  last: { visible: "full" | "upper" | "none"; active: MotionId[] } = { visible: "none", active: [] };

  reset(): void {
    this.tracks.clear();
    this.stand = null;
    this.wristHist = [];
  }

  private tr(id: MotionId): Track {
    let x = this.tracks.get(id);
    if (!x) {
      x = { phase: "neutral", since: 0, lastEmit: -1e9, sx: 0, st: 0 };
      this.tracks.set(id, x);
    }
    return x;
  }

  private has(b: Body, id: MotionId): number {
    let m = 1;
    for (const k of MOTIONS[id].points) {
      const p = pt(b, k as string);
      if (!p || p.v < this.th.minVisibility) return 0;
      m = Math.min(m, p.v);
    }
    return m;
  }

  /**
   * Máy trạng thái chung cho động tác "giữ tư thế": neutral → (điều kiện đúng) active → giữ ≥ minHold → GHI NHẬN → done
   * → chỉ về neutral khi điều kiện SAI (đã trở về trung tính). Không ghi nhận lặp khi vẫn đang giữ.
   */
  private hold(id: MotionId, cond: boolean, conf: number, t: number, out: MotionEvent[]): void {
    const d = MOTIONS[id];
    const x = this.tr(id);
    if (conf <= 0) {
      // mất điểm mốc: huỷ chu kỳ đang dở, KHÔNG đoán
      if (x.phase === "active") x.phase = "neutral";
      return;
    }
    if (x.phase === "neutral") {
      if (cond && t - x.lastEmit >= d.cooldownMs) {
        x.phase = "active";
        x.since = t;
      }
    } else if (x.phase === "active") {
      if (!cond) x.phase = "neutral";
      else if (t - x.since > d.maxMs) x.phase = "done"; // giữ quá lâu mà chưa tính (không xảy ra với hold) — chờ trở về
      else if (t - x.since >= d.minHoldMs) {
        x.phase = "done";
        x.lastEmit = t;
        out.push({ id, at: t, confidence: conf });
      }
    } else if (!cond) x.phase = "neutral";
  }

  update(b: Body | null, t: number): MotionEvent[] {
    const out: MotionEvent[] = [];
    this.last = { visible: visibleBody(b, this.th.minVisibility), active: [] };
    if (!b || this.last.visible === "none") {
      for (const x of this.tracks.values()) if (x.phase === "active") x.phase = "neutral";
      this.wristHist = [];
      return out;
    }
    const sL = b.shoulderL;
    const sR = b.shoulderR;
    const sw = Math.hypot(sL.x - sR.x, sL.y - sR.y) || 0.0001;
    const sm = mid(sL, sR);
    const e = b.extra;
    const hips = e && e.hipL.v >= this.th.minVisibility && e.hipR.v >= this.th.minVisibility ? mid(e.hipL, e.hipR) : null;
    const tl = hips ? Math.hypot(sm.x - hips.x, sm.y - hips.y) : sw * 1.6; // chiều dài thân (ước lượng khi không thấy hông)
    const on = (id: MotionId) => this.enabled.has(id) && !(this.lowImpact && MOTIONS[id].impact);

    // ---- giơ tay: cổ tay cao hơn vai ≥ raise × thân, khuỷu cũng cao hơn vai một chút
    const up = (w: Pt, el: Pt, s: Pt) => w.y < s.y - this.th.raise * tl && el.y < s.y + 0.05 * tl;
    const lUp = up(b.wristL, b.elbowL, sL);
    const rUp = up(b.wristR, b.elbowR, sR);
    if (on("BOTH_ARMS_RAISE")) this.hold("BOTH_ARMS_RAISE", lUp && rUp, this.has(b, "BOTH_ARMS_RAISE"), t, out);
    if (on("LEFT_ARM_RAISE")) this.hold("LEFT_ARM_RAISE", lUp && !rUp, this.has(b, "LEFT_ARM_RAISE"), t, out);
    if (on("RIGHT_ARM_RAISE")) this.hold("RIGHT_ARM_RAISE", rUp && !lUp, this.has(b, "RIGHT_ARM_RAISE"), t, out);

    // ---- quét tay: cổ tay (tay nào cũng được) đi ngang ≥ swipe × vai trong ≤ maxMs, cùng một hướng
    this.wristHist.push({ t, lx: b.wristL.x, rx: b.wristR.x, lv: b.wristL.v, rv: b.wristR.v });
    while (this.wristHist.length && t - this.wristHist[0].t > MOTIONS.LEFT_TO_RIGHT_SWIPE.maxMs) this.wristHist.shift();
    for (const [id, sign] of [["LEFT_TO_RIGHT_SWIPE", 1], ["RIGHT_TO_LEFT_SWIPE", -1]] as const) {
      if (!on(id)) continue;
      const x = this.tr(id);
      if (t - x.lastEmit < MOTIONS[id].cooldownMs) continue;
      for (const side of ["l", "r"] as const) {
        const hs = this.wristHist.filter((s) => (side === "l" ? s.lv : s.rv) >= this.th.minVisibility);
        if (hs.length < 3) continue;
        const xs = hs.map((s) => (side === "l" ? s.lx : s.rx));
        // phải đi một chiều (không phải rung qua lại): mọi bước cùng dấu hoặc gần 0
        let mono = true;
        for (let i = 1; i < xs.length; i++) if ((xs[i] - xs[i - 1]) * sign < -0.01) mono = false;
        if (mono && (xs[xs.length - 1] - xs[0]) * sign >= this.th.swipe * sw) {
          x.lastEmit = t;
          out.push({ id, at: t, confidence: Math.min(...hs.map((s) => (side === "l" ? s.lv : s.rv))) });
          this.wristHist = [];
          break;
        }
      }
    }

    if (e) {
      // ---- nghiêng đầu: đường tai lệch so với đường vai ≥ headTiltDeg, trong khi THÂN gần thẳng (phân biệt với nghiêng người)
      const shoulderAng = deg(Math.atan2(sR.y - sL.y, sR.x - sL.x));
      const earAng = deg(Math.atan2(e.earR.y - e.earL.y, e.earR.x - e.earL.x));
      const torsoAng = hips ? deg(Math.atan2(sm.x - hips.x, hips.y - sm.y)) : 0;
      const tilt = earAng - shoulderAng;
      const confHead = this.has(b, "HEAD_TILT_LEFT");
      const bodyStraight = Math.abs(torsoAng) < this.th.leanDeg * 0.6;
      // người chơi nghiêng đầu sang TRÁI của họ (bên phải màn hình đã lật gương) → tai trái hạ xuống
      if (on("HEAD_TILT_LEFT")) this.hold("HEAD_TILT_LEFT", bodyStraight && tilt <= -this.th.headTiltDeg, confHead, t, out);
      if (on("HEAD_TILT_RIGHT")) this.hold("HEAD_TILT_RIGHT", bodyStraight && tilt >= this.th.headTiltDeg, confHead, t, out);

      // ---- nghiêng người: trục vai-hông lệch ≥ leanDeg
      const confLean = this.has(b, "LEAN_LEFT");
      if (on("LEAN_LEFT")) this.hold("LEAN_LEFT", torsoAng <= -this.th.leanDeg, confLean, t, out);
      if (on("LEAN_RIGHT")) this.hold("LEAN_RIGHT", torsoAng >= this.th.leanDeg, confLean, t, out);

      // ---- tư thế đứng chuẩn: chỉ học khi thấy đủ chân và đứng yên tương đối
      const ankles = e.ankleL.v >= this.th.minVisibility && e.ankleR.v >= this.th.minVisibility ? mid(e.ankleL, e.ankleR) : null;
      if (hips && ankles) {
        if (!this.stand) this.stand = { hipY: hips.y, ankleY: ankles.y, tl };
        const jumpTr = this.tr("JUMP");
        const squatTr = this.tr("SQUAT");
        const stable = jumpTr.phase === "neutral" && squatTr.phase === "neutral";
        if (stable) {
          // trôi chậm theo người chơi (đổi vị trí đứng), không bị kéo bởi một cú nhảy
          this.stand.hipY += (hips.y - this.stand.hipY) * 0.05;
          this.stand.ankleY += (ankles.y - this.stand.ankleY) * 0.05;
          this.stand.tl += (tl - this.stand.tl) * 0.05;
        }
        const T = this.stand.tl;
        // ---- cúi / nhún: hông hạ ≥ squat × thân, cổ chân vẫn trên sàn
        if (on("SQUAT")) this.hold("SQUAT", hips.y > this.stand.hipY + this.th.squat * T && Math.abs(ankles.y - this.stand.ankleY) < 0.08 * T, this.has(b, "SQUAT"), t, out);
        // ---- nhảy: CẢ hông VÀ cổ chân nhấc lên ≥ jump × thân (rời mặt đất) → ghi nhận khi TIẾP ĐẤT trở lại
        if (on("JUMP")) {
          const conf = this.has(b, "JUMP");
          const air = hips.y < this.stand.hipY - this.th.jump * T && ankles.y < this.stand.ankleY - this.th.jump * T * 0.8;
          const landed = Math.abs(ankles.y - this.stand.ankleY) < 0.05 * T;
          if (conf <= 0) {
            if (jumpTr.phase === "active") jumpTr.phase = "neutral";
          } else if (jumpTr.phase === "neutral") {
            if (air && t - jumpTr.lastEmit >= MOTIONS.JUMP.cooldownMs) {
              jumpTr.phase = "active";
              jumpTr.since = t;
            }
          } else if (jumpTr.phase === "active") {
            if (t - jumpTr.since > MOTIONS.JUMP.maxMs) jumpTr.phase = "neutral"; // bay quá lâu = không phải nhảy (đổi chỗ đứng / mất dấu)
            else if (landed) {
              jumpTr.phase = "neutral";
              jumpTr.lastEmit = t;
              out.push({ id: "JUMP", at: t, confidence: conf });
            }
          }
        }
      } else {
        // không thấy chân: KHÔNG nhận nhảy / cúi (INSUFFICIENT_DATA) — huỷ chu kỳ đang dở
        for (const id of ["JUMP", "SQUAT"] as const) if (this.tr(id).phase === "active") this.tr(id).phase = "neutral";
      }
      // ---- nâng gối: đầu gối lên gần ngang hông
      if (hips) {
        if (on("LEFT_KNEE_RAISE")) this.hold("LEFT_KNEE_RAISE", e.kneeL.y < hips.y + this.th.knee * tl, this.has(b, "LEFT_KNEE_RAISE"), t, out);
        if (on("RIGHT_KNEE_RAISE")) this.hold("RIGHT_KNEE_RAISE", e.kneeR.y < hips.y + this.th.knee * tl, this.has(b, "RIGHT_KNEE_RAISE"), t, out);
      }
    }
    this.last.active = [...this.tracks.entries()].filter(([, x]) => x.phase !== "neutral").map(([k]) => k);
    return out;
  }
}
