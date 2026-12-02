/** Tính vị trí nắm tay từ điểm mốc Pose — thuần, kiểm thử được không cần camera / MediaPipe. */
export interface Lm {
  x: number;
  y: number;
  visibility?: number;
}
/** Chỉ số điểm mốc Pose Landmarker (theo cơ thể người chơi, không theo ảnh) */
export const POSE_IDX = {
  left: { elbow: 13, wrist: 15, pinky: 17, index: 19 },
  right: { elbow: 14, wrist: 16, pinky: 18, index: 20 },
} as const;
export const MIN_VISIBILITY = 0.32;

/**
 * Nắm tay ≈ 30% cổ tay + 70% trung điểm gốc ngón trỏ/út (mô hình suy ra từ cẳng tay kể cả khi bị găng che),
 * đẩy thêm 15% cẳng tay về phía trước để gần giữa nắm găng. null nếu mô hình không chắc về cổ tay.
 */
export function poseFist(lm: readonly Lm[], side: "left" | "right"): { x: number; y: number; size: number } | null {
  const k = POSE_IDX[side];
  const w = lm[k.wrist];
  const ix = lm[k.index];
  const pk = lm[k.pinky];
  if (!w || !ix || !pk || (w.visibility ?? 1) < MIN_VISIBILITY) return null;
  const kx = (ix.x + pk.x) / 2;
  const ky = (ix.y + pk.y) / 2;
  let x = w.x * 0.3 + kx * 0.7;
  let y = w.y * 0.3 + ky * 0.7;
  const e = lm[k.elbow];
  if (e && (e.visibility ?? 1) >= MIN_VISIBILITY) {
    x += (w.x - e.x) * 0.15;
    y += (w.y - e.y) * 0.15;
  }
  return { x, y, size: Math.hypot(w.x - kx, w.y - ky) * 2 };
}

import type { Body } from "./playerLock";

/**
 * Khung xương Pose → Body cho bộ khoá người chơi. Toạ độ LẬT GƯƠNG (x → 1 − x) để trùng với hình người chơi
 * nhìn thấy và với vùng chơi. Tay trái của người chơi (điểm 11/13/15…) hiện bên trái màn hình.
 */
export function poseToBody(lm: readonly Lm[]): Body {
  const p = (i: number) => {
    const q = lm[i];
    return q ? { x: 1 - q.x, y: q.y, v: q.visibility ?? 1 } : { x: 0, y: 0, v: 0 };
  };
  const fist = (side: "left" | "right") => {
    const f = poseFist(lm, side);
    return f ? { x: 1 - f.x, y: f.y, size: f.size } : null;
  };
  return {
    shoulderL: p(11),
    shoulderR: p(12),
    elbowL: p(POSE_IDX.left.elbow),
    elbowR: p(POSE_IDX.right.elbow),
    wristL: p(POSE_IDX.left.wrist),
    wristR: p(POSE_IDX.right.wrist),
    fistL: fist("left"),
    fistR: fist("right"),
    extra: { nose: p(0), earL: p(7), earR: p(8), hipL: p(23), hipR: p(24), kneeL: p(25), kneeR: p(26), ankleL: p(27), ankleR: p(28) },
  };
}
