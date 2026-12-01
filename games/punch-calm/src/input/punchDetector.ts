import { PUNCH, type Sensitivity } from "../config";

interface Sample {
  /** Thời điểm khung hình (ms) */
  t: number;
  /** Vị trí theo tỉ lệ màn hình 0..1 */
  x: number;
  y: number;
  /** Kích thước tay theo tỉ lệ chiều rộng */
  size: number;
}

export interface PunchHit {
  key: string;
  /** 0..1 */
  strength: number;
  /**
   * Điểm đầu quỹ đạo (tỉ lệ 0..1) để kiểm va chạm quét. Chỉ có khi mọi khung hình trong cửa sổ đo
   * đều liền mạch (không mất dấu) — không nối quỹ đạo qua khoảng mất dấu dài.
   */
  from?: { x: number; y: number };
}

interface HandState {
  history: Sample[];
  lastSeen: number;
  lastPunch: number;
  /** false sau mỗi cú: phải thu tay về / chậm lại / đổi hướng mới cho cú tiếp theo */
  armed: boolean;
  /** Hướng cú vừa đấm (để nhận ra lúc tay đổi hướng thu về) */
  dir: { x: number; y: number; grow: number };
}

/** Khung hình trong cửa sổ đo cách nhau quá chừng này (ms) thì quỹ đạo không còn tin cậy cho va chạm quét */
const MAX_TRUSTED_FRAME_GAP = 90;

/**
 * Nhận diện cú đấm từ chuỗi vị trí tay, mỗi tay một trạng thái riêng:
 * - tay lao nhanh (ngang/dọc), hoặc tay to lên nhanh (đấm thẳng về phía camera) → một cú;
 * - sau đó phải "thu về" (chậm lại, đổi hướng, hoặc quá rearmTimeoutMs) mới tính cú tiếp — chống đếm trùng;
 * - mất dấu tay ngắn (< lostGraceMs) vẫn giữ lịch sử, dài hơn thì bắt đầu lại.
 */
export class PunchDetector {
  private hands = new Map<string, HandState>();
  /** Cố định mức vừa — người chơi không chỉnh nữa */
  sensitivity: Sensitivity = "medium";

  /** Đưa vào một mẫu, trả về cú đấm nếu có. */
  push(key: string, s: Sample): PunchHit | null {
    let st = this.hands.get(key);
    if (!st || s.t - st.lastSeen > PUNCH.lostGraceMs) {
      // tay mới xuất hiện hoặc mất dấu quá lâu: không dùng lịch sử cũ (tránh nhận nhầm khi tay vừa hiện ra)
      st = { history: [], lastSeen: s.t, lastPunch: st?.lastPunch ?? -Infinity, armed: true, dir: { x: 0, y: 0, grow: 0 } };
      this.hands.set(key, st);
    }
    if (s.t <= st.lastSeen && st.history.length) return null; // khung cũ / trùng thời điểm → bỏ
    st.lastSeen = s.t;
    const h = st.history;
    h.push(s);
    while (h.length > 2 && s.t - h[0].t > PUNCH.windowMs) h.shift();

    const speedTh = PUNCH.speed[this.sensitivity];
    const growTh = PUNCH.grow[this.sensitivity];

    // Tốc độ tức thời (2 mẫu cuối) để biết tay đã thu về / chậm lại chưa
    if (!st.armed && h.length >= 2) {
      const a = h[h.length - 2];
      const dt = (s.t - a.t) / 1000;
      if (dt > 0) {
        const vx = (s.x - a.x) / dt;
        const vy = (s.y - a.y) / dt;
        const vg = (s.size / Math.max(a.size, 1e-4) - 1) / dt;
        const slow = Math.hypot(vx, vy) < speedTh * PUNCH.rearmSpeedRatio && vg < growTh * PUNCH.rearmSpeedRatio;
        const reversed = vx * st.dir.x + vy * st.dir.y + vg * st.dir.grow * 0.05 < 0;
        if (slow || reversed) st.armed = true;
      }
    }
    if (!st.armed && s.t - st.lastPunch >= PUNCH.rearmTimeoutMs) st.armed = true;

    const first = h[0];
    const dt = (s.t - first.t) / 1000;
    if (dt < (PUNCH.windowMs * 0.5) / 1000) return null;
    if (!st.armed || s.t - st.lastPunch < PUNCH.cooldownMs) return null;

    const dx = s.x - first.x;
    const dy = s.y - first.y;
    const speed = Math.hypot(dx, dy) / dt;
    const grow = (s.size / Math.max(first.size, 1e-4) - 1) / dt;
    if (speed < speedTh && grow < growTh) return null;

    let trusted = true;
    for (let i = 1; i < h.length; i++) if (h[i].t - h[i - 1].t > MAX_TRUSTED_FRAME_GAP) trusted = false;

    st.lastPunch = s.t;
    st.armed = false;
    st.dir = { x: dx / dt, y: dy / dt, grow };
    st.history = [s];
    const strength = Math.min(1, Math.max(speed / speedTh, grow / growTh) / 2);
    return { key, strength, from: trusted ? { x: first.x, y: first.y } : undefined };
  }

  /** Quên tay đã mất dấu quá lâu (giữ lại tay chỉ mất dấu vài khung hình) */
  prune(now: number): void {
    for (const [k, st] of this.hands) if (now - st.lastSeen > PUNCH.lostGraceMs) this.hands.delete(k);
  }

  reset(): void {
    this.hands.clear();
  }
}
