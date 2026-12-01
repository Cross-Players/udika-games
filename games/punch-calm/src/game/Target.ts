import { CONFIG } from "../config";

/**
 * Chuyển động góc của lò xo trong một lần bật:
 * góc(t) = base + drift × tiến độ (0→1 trong lúc ở ngoài) + swayAmp × sin(2π·swayHz·t + phase)
 */
export interface Motion {
  base: number;
  drift: number;
  swayAmp: number;
  swayHz: number;
  phase: number;
}

export const STILL: Motion = { base: 0, drift: 0, swayAmp: 0, swayHz: 0, phase: 0 };

/**
 * HIDDEN → POPPING_UP → ACTIVE → (HIT | EXPIRED) → RETRACTING → HIDDEN.
 * EXPIRED chỉ là kết quả (outcome) — chuyển ngay sang RETRACTING trong cùng lần update.
 */
export type TargetState = "hidden" | "popping" | "active" | "hit" | "retracting";
export type TargetOutcome = "hit" | "expired" | "cancelled";

const easeOutBack = (t: number) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

let nextId = 1;

/**
 * Một hộp và chú hề trong hộp. Chữ trên mặt hộp, hình chú hề và vùng trúng đòn đều đọc
 * CÙNG trạng thái này — không có timer riêng cho chữ, nên chữ luôn hiện/ẩn đúng khung hình với chú hề.
 */
export class Target {
  state: TargetState = "hidden";
  /** Mã lần xuất hiện, mỗi lần bật ra một mã mới — chống tính điểm trùng và callback cũ xoá nhầm mục tiêu mới */
  instanceId = 0;
  outcome: TargetOutcome | null = null;
  /** Cấp độ lúc bật ra (để thống kê theo cấp) */
  level = 0;
  /**
   * Kích thước đầu + vùng trúng của LẦN bật này. Cố định từ lúc bật tới lúc thụt xuống:
   * lên cấp chỉ ảnh hưởng chú hề bật ra sau đó, không thu nhỏ chú đang bị đấm.
   */
  sizeScale = 1;
  /** Nội dung chữ của LẦN bật này — chọn một lần lúc bật, hiện/ẩn theo đúng trạng thái của chú hề */
  label = "";
  /** Phần 56: nhân vật của lần bật này (null = chú hề mặc định của hộp). Ảnh, chữ, vùng tính điểm cùng đọc. */
  charId: string | null = null;
  motion: Motion = STILL;
  /** Hướng bị đấm (để vẽ đầu nghiêng) */
  hitDir = 0;
  spawnAt = 0;
  hitAt = 0;
  private stateAt = 0;
  private showMs = 1000;
  private frozenAngle: number | null = null;

  constructor(readonly box: number) {}

  /** Chữ trên mặt hộp hiện khi và chỉ khi chú hề còn nhìn thấy được */
  get visible(): boolean {
    return this.state !== "hidden";
  }

  get punchable(): boolean {
    return this.state === "popping" || this.state === "active";
  }

  /** Thời điểm hết được đấm (ms) */
  get activeUntil(): number {
    return this.spawnAt + CONFIG.riseMs + this.showMs;
  }

  /** Chỉ được tính điểm từ nửa chặng bật lên (đầu đã lộ khỏi hộp) tới hết thời gian hiện */
  punchableAt(t: number): boolean {
    return this.punchable && t >= this.spawnAt + CONFIG.riseMs * 0.5 && t <= this.activeUntil;
  }

  popOut(now: number, showMs: number, motion: Motion, level: number, label = "", sizeScale = 1, charId: string | null = null): void {
    this.instanceId = nextId++;
    this.sizeScale = sizeScale;
    this.label = label;
    this.charId = charId;
    this.outcome = null;
    this.showMs = showMs;
    this.motion = motion;
    this.level = level;
    this.frozenAngle = null;
    this.hitDir = 0;
    this.hitAt = 0;
    this.spawnAt = now;
    this.set("popping", now);
  }

  hit(now: number, dir: number): boolean {
    if (!this.punchable) return false;
    this.hitDir = dir;
    this.frozenAngle = this.angle(now);
    this.hitAt = now;
    this.outcome = "hit";
    this.set("hit", now);
    return true;
  }

  /** Huỷ ngay (tạm dừng, lỗi camera, hết giờ): chú hề và chữ biến mất trong cùng khung hình */
  cancel(now: number): boolean {
    if (this.state === "hidden") return false;
    const wasLive = this.punchable;
    if (wasLive) this.outcome = "cancelled";
    this.set("hidden", now);
    return wasLive;
  }

  /**
   * Gọi mỗi khung hình. Trả về "expired" đúng một lần khi chú hề hết giờ mà chưa bị đấm,
   * "done" khi vừa thụt hẳn vào hộp, null nếu không có gì.
   */
  update(now: number): "expired" | "done" | null {
    const t = now - this.stateAt;
    switch (this.state) {
      case "popping":
        if (t >= CONFIG.riseMs) this.set("active", now);
        return null;
      case "active":
        if (now >= this.activeUntil) {
          this.outcome = "expired";
          this.set("retracting", now);
          return "expired";
        }
        return null;
      case "hit":
        if (t >= CONFIG.hitMs * 0.6) this.set("retracting", now);
        return null;
      case "retracting":
        if (t >= CONFIG.fallMs) {
          this.set("hidden", now);
          return "done";
        }
        return null;
      default:
        return null;
    }
  }

  /** 0 = nằm trong hộp, 1 = bật ra hết */
  lift(now: number): number {
    const t = now - this.stateAt;
    switch (this.state) {
      case "popping":
        return easeOutBack(Math.min(1, Math.max(0, t / CONFIG.riseMs)));
      case "active":
      case "hit":
        return 1;
      case "retracting":
        return 1 - Math.min(1, t / CONFIG.fallMs);
      default:
        return 0;
    }
  }

  /** Lift tại một thời điểm t (để kiểm tra va chạm đúng lúc cú đấm xảy ra, không phải lúc xử lý) */
  liftAt(t: number): number {
    if (t < this.spawnAt) return 0;
    if (t < this.spawnAt + CONFIG.riseMs) return easeOutBack((t - this.spawnAt) / CONFIG.riseMs);
    return 1;
  }

  /** Góc nghiêng hiện tại (radian) */
  angle(now: number): number {
    if (this.frozenAngle !== null) return this.frozenAngle;
    const m = this.motion;
    const t = (now - this.spawnAt) / 1000;
    const progress = Math.min(1, Math.max(0, (now - this.spawnAt) / (CONFIG.riseMs + this.showMs)));
    return m.base + m.drift * progress + (m.swayAmp ? m.swayAmp * Math.sin(t * Math.PI * 2 * m.swayHz + m.phase) : 0);
  }

  /** 0..1 tiến độ hiệu ứng choáng sau khi bị đấm (kéo qua cả lúc thụt xuống), -1 nếu không */
  dizzy(now: number): number {
    if (this.outcome !== "hit" || this.state === "hidden") return -1;
    return Math.min(1, (now - this.hitAt) / (CONFIG.hitMs * 0.6 + CONFIG.fallMs));
  }

  private set(s: TargetState, now: number): void {
    this.state = s;
    this.stateAt = now;
  }
}
