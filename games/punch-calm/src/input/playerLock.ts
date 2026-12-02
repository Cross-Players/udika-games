/**
 * MỘT NGƯỜI CHƠI CHÍNH GIỮA NHIỀU NGƯỜI (Multi-person detection – One active player).
 * Logic thuần (không camera / AI) → kiểm thử được bằng dữ liệu khung xương tổng hợp.
 *
 * Nguyên tắc:
 * - Chỉ người có thân (trung điểm hai vai) nằm trong VÙNG CHƠI mới là ứng viên. Người xem ngoài vùng bị bỏ qua.
 * - Bắt đầu lượt: phải có ĐÚNG MỘT ứng viên → khoá. 0 hoặc ≥ 2 → không bắt đầu, báo lý do.
 * - Trong ván: mỗi khung hình chọn lại người chơi bằng LIÊN TỤC QUỸ ĐẠO (vị trí dự đoán + cỡ vai),
 *   không theo "người gần nhất / ở giữa / rõ mặt nhất". Hai thân cùng khớp → mơ hồ → không dùng khung đó.
 * - Không bao giờ thay người chơi bằng người khác: mất dấu thì chỉ nhận lại thân đi ra từ đúng chỗ cũ, cỡ tương tự,
 *   và trong vùng chơi chỉ có một ứng viên. Không chắc → tạm dừng tính điểm (không đoán).
 * - Hai tay lấy từ khung xương của chính người chơi; tay người khác sát tay người chơi → bỏ tay đó ở khung đó.
 * - Không dùng nhận diện khuôn mặt, không lưu hình ảnh: chỉ toạ độ khớp tạm thời trong phiên.
 */

export interface Pt {
  x: number;
  y: number;
  /** 0..1 — độ chắc chắn của mô hình cho điểm này */
  v: number;
}

/** Một người trong khung hình (toạ độ 0..1 theo khung đã lật gương — đúng như người chơi thấy) */
export interface Body {
  shoulderL: Pt;
  shoulderR: Pt;
  elbowL: Pt;
  elbowR: Pt;
  wristL: Pt;
  wristR: Pt;
  /** nắm tay đã tính sẵn (null nếu không đủ tin cậy) */
  fistL: { x: number; y: number; size: number } | null;
  fistR: { x: number; y: number; size: number } | null;
  /** đầu + thân dưới (Motion Engine: nghiêng, cúi, nhảy, nhún gối) — chỉ có ở Pose */
  extra?: BodyExtra;
}

export interface BodyExtra {
  nose: Pt;
  earL: Pt;
  earR: Pt;
  hipL: Pt;
  hipR: Pt;
  kneeL: Pt;
  kneeR: Pt;
  ankleL: Pt;
  ankleR: Pt;
}

export type Zone = readonly (readonly [number, number])[];

/** Vùng chơi mặc định: giữa khung hình, bỏ 18% mỗi bên (người xem thường đứng hai bên) */
export const DEFAULT_ZONE: Zone = [
  [0.18, 0.05],
  [0.82, 0.05],
  [0.82, 0.98],
  [0.18, 0.98],
];

export const LOCK = {
  /** độ tin cậy tối thiểu của hai vai để coi là một người */
  minShoulderV: 0.5,
  /** dịch chuyển tối đa giữa hai khung, theo bề rộng vai (đi nhanh / né vẫn giữ) */
  maxStep: 0.9,
  /** cỡ vai được phép thay đổi giữa hai khung (tiến / lùi) */
  sizeRatio: [0.7, 1.43] as const,
  /** nhận lại sau khi mất dấu: phải gần chỗ cũ trong bán kính này (theo bề rộng vai) — hẹp, để không nhận nhầm người lạ */
  reacquireRadius: 0.6,
  /** nhận lại: cỡ vai phải gần như cũ */
  reacquireSize: [0.8, 1.25] as const,
  /** mất dấu quá lâu → KHÔNG tự nhận lại nữa: cần nhân viên khoá lại / bắt đầu lượt mới (ms) */
  expireMs: 3000,
  /** quá thời gian này không thấy người chơi → báo mất người chơi (ms) */
  lostMs: 400,
  /** tay người khác gần tay người chơi hơn mức này (theo bề rộng vai người chơi) → tay mơ hồ */
  handClash: 0.35,
};

export function pointInZone(x: number, y: number, z: Zone): boolean {
  let inside = false;
  for (let i = 0, j = z.length - 1; i < z.length; j = i++) {
    const [xi, yi] = z[i];
    const [xj, yj] = z[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Thân = trung điểm hai vai; null nếu mô hình không chắc về vai */
export function torso(b: Body): { x: number; y: number; w: number } | null {
  if (b.shoulderL.v < LOCK.minShoulderV || b.shoulderR.v < LOCK.minShoulderV) return null;
  const w = Math.hypot(b.shoulderL.x - b.shoulderR.x, b.shoulderL.y - b.shoulderR.y);
  if (w < 0.02) return null;
  return { x: (b.shoulderL.x + b.shoulderR.x) / 2, y: (b.shoulderL.y + b.shoulderR.y) / 2, w };
}

export function candidates(bodies: Body[], zone: Zone): Body[] {
  return bodies.filter((b) => {
    const t = torso(b);
    return !!t && pointInZone(t.x, t.y, zone);
  });
}

export type LockState = "idle" | "locked" | "lost" | "expired";
export type StartCheck = { ok: true } | { ok: false; reason: "none" | "many" };

export interface PlayerFrame {
  /** người chơi ở khung này (null: không thấy / mơ hồ → KHÔNG tính điểm) */
  body: Body | null;
  /** lý do không có người chơi */
  issue: null | "missing" | "ambiguous" | "left-zone" | "expired";
  /** nắm tay dùng được (đã bỏ tay mơ hồ) */
  fists: { side: "left" | "right"; x: number; y: number; size: number }[];
}

export class PlayerLock {
  state: LockState = "idle";
  zone: Zone = DEFAULT_ZONE;
  private last: { x: number; y: number; w: number; t: number; vx: number; vy: number } | null = null;
  private lastSeenT = 0;
  /** mã người chơi trong phiên (không phải danh tính) — đổi mỗi lần khoá mới */
  activeId = 0;
  /** số lần khung hình mơ hồ / mất dấu (để báo cáo) */
  stats = { ambiguous: 0, missing: 0, handClash: 0, reacquired: 0 };

  /** Kiểm tra lúc bấm CHƠI NGAY (không khoá) */
  check(bodies: Body[]): StartCheck {
    const c = candidates(bodies, this.zone);
    if (c.length === 1) return { ok: true };
    return { ok: false, reason: c.length === 0 ? "none" : "many" };
  }

  /** Khoá người chơi — chỉ khi có đúng một ứng viên trong vùng chơi */
  lock(bodies: Body[], t: number): StartCheck {
    const r = this.check(bodies);
    if (!r.ok) return r;
    const tr = torso(candidates(bodies, this.zone)[0])!;
    this.last = { ...tr, t, vx: 0, vy: 0 };
    this.lastSeenT = t;
    this.state = "locked";
    this.activeId++;
    this.stats = { ambiguous: 0, missing: 0, handClash: 0, reacquired: 0 };
    return r;
  }

  /**
   * Nhân viên xác nhận khoá lại (sau khi báo "không xác định được người chơi"): lại phải có ĐÚNG MỘT người trong
   * vùng chơi. Giữ nguyên mã phiên (vẫn là lượt đó).
   */
  relock(bodies: Body[], t: number): StartCheck {
    const r = this.check(bodies);
    if (!r.ok) return r;
    const tr = torso(candidates(bodies, this.zone)[0])!;
    this.last = { ...tr, t, vx: 0, vy: 0 };
    this.lastSeenT = t;
    this.state = "locked";
    return r;
  }

  /** Hết lượt: xoá dữ liệu theo dõi tạm của người chơi cũ */
  release(): void {
    this.state = "idle";
    this.last = null;
  }

  /** Dịch mốc thời gian khi camera/AI tạm dừng để thời gian chờ không làm hết hạn khoá người chơi */
  shiftTime(deltaMs: number): void {
    if (!(deltaMs > 0) || !this.last) return;
    this.last.t += deltaMs;
    this.lastSeenT += deltaMs;
  }

  update(bodies: Body[], t: number): PlayerFrame {
    if (this.state === "idle" || !this.last) return { body: null, issue: "missing", fists: [] };
    if (this.state === "expired" || (this.state === "lost" && t - this.lastSeenT > LOCK.expireMs)) {
      this.state = "expired";
      return { body: null, issue: "expired", fists: [] };
    }
    const L = this.last;
    const dt = Math.max(0, Math.min(0.3, (t - L.t) / 1000));
    const px = L.x + L.vx * dt;
    const py = L.y + L.vy * dt;
    const lost = this.state === "lost";
    const radius = (lost ? LOCK.reacquireRadius : LOCK.maxStep) * L.w;
    const matches: { b: Body; tr: { x: number; y: number; w: number }; d: number }[] = [];
    for (const b of bodies) {
      const tr = torso(b);
      if (!tr) continue;
      const ratio = tr.w / L.w;
      const [lo, hi] = lost ? LOCK.reacquireSize : LOCK.sizeRatio;
      if (ratio < lo || ratio > hi) continue;
      const d = Math.hypot(tr.x - px, tr.y - py);
      if (d <= radius) matches.push({ b, tr, d });
    }
    if (matches.length !== 1) {
      // 0: không thấy; ≥2: hai thân cùng khớp vị trí người chơi (đứng sát / chồng hình) → không đoán
      const issue = matches.length === 0 ? "missing" : "ambiguous";
      if (issue === "ambiguous") this.stats.ambiguous++;
      else this.stats.missing++;
      if (t - this.lastSeenT > LOCK.lostMs) this.state = "lost";
      return { body: null, issue, fists: [] };
    }
    const m = matches[0];
    if (lost) {
      // nhận lại: thêm điều kiện trong vùng chơi chỉ có MỘT ứng viên (không lấy nhầm người mới bước vào)
      if (candidates(bodies, this.zone).length !== 1) {
        this.stats.ambiguous++;
        return { body: null, issue: "ambiguous", fists: [] };
      }
      this.stats.reacquired++;
    }
    if (!pointInZone(m.tr.x, m.tr.y, this.zone)) {
      if (t - this.lastSeenT > LOCK.lostMs) this.state = "lost";
      this.stats.missing++;
      return { body: null, issue: "left-zone", fists: [] };
    }
    const k = dt > 0 ? 0.5 : 0;
    this.last = {
      ...m.tr,
      t,
      vx: dt > 0 ? L.vx * (1 - k) + ((m.tr.x - L.x) / dt) * k : 0,
      vy: dt > 0 ? L.vy * (1 - k) + ((m.tr.y - L.y) / dt) * k : 0,
    };
    this.lastSeenT = t;
    this.state = "locked";
    // hai tay của CHÍNH người chơi; bỏ tay nào có tay người khác ở quá gần (không chắc là tay ai)
    const others = bodies.filter((b) => b !== m.b);
    const clash = (f: { x: number; y: number }) =>
      others.some((o) =>
        [o.wristL, o.wristR].some((w) => w.v >= 0.3 && Math.hypot(w.x - f.x, w.y - f.y) < LOCK.handClash * m.tr.w),
      );
    const fists: PlayerFrame["fists"] = [];
    for (const [side, f] of [
      ["left", m.b.fistL],
      ["right", m.b.fistR],
    ] as const) {
      if (!f) continue;
      if (clash(f)) {
        this.stats.handClash++;
        continue;
      }
      fists.push({ side, ...f });
    }
    return { body: m.b, issue: null, fists };
  }
}
