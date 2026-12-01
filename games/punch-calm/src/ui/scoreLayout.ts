import type { ScoreMode, ScoreUI } from "../theme/theme";

/**
 * Tính toán thuần (không đụng DOM) cho cụm điểm giữa màn hình — dùng chung cho game và
 * vùng xem trước trong Theme Studio, và kiểm thử tự động được.
 */

/** Cỡ tương đối của từng chế độ so với "large" */
export const MODE_SCALE: Record<ScoreMode, number> = {
  large: 1,
  glow: 1,
  translucent: 0.8,
  solid: 0.8,
  compact: 0.5,
};

/**
 * Cỡ chữ số điểm (px) theo kích thước màn hình — không dùng một cỡ cố định cho mọi thiết bị.
 * Điện thoại dọc 390×844 ≈ 66px, iPad ≈ 130–180px, laptop 1280×720 ≈ 122px, TV 1920×1080 ≈ 184px.
 * Có cỡ tối thiểu để không bao giờ quá nhỏ, và tối đa theo bề ngang để số 4–5 chữ số không tràn.
 */
export function scoreFontPx(w: number, h: number, s: Pick<ScoreUI, "mode" | "size">): number {
  const base = Math.min(Math.min(w, h) * 0.17, w * 0.22);
  const min = s.mode === "compact" ? 28 : 44;
  return Math.round(Math.max(min, base * MODE_SCALE[s.mode] * s.size));
}

/** Tâm cụm điểm, 0..1 theo màn hình */
/** "stage": mép TRÊN của bảng điểm ở 14,5% chiều cao sân khấu (126 / 864 của ảnh tham chiếu) */
export const STAGE_TOP = 0.145;

export function scoreAnchor(s: Pick<ScoreUI, "position" | "x" | "y">): { x: number; y: number } {
  if (s.position === "stage") return { x: 0.5, y: STAGE_TOP };
  if (s.position === "upper") return { x: 0.5, y: 0.32 };
  if (s.position === "custom") return { x: s.x, y: s.y };
  return { x: 0.5, y: 0.5 };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Hình tròn (đầu chú hề) có chạm hình chữ nhật (cụm điểm) không */
export function circleHitsRect(cx: number, cy: number, r: number, rc: Rect): boolean {
  const nx = Math.max(rc.x, Math.min(cx, rc.x + rc.w));
  const ny = Math.max(rc.y, Math.min(cy, rc.y + rc.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

/** Số điểm có dấu chấm phân cách hàng nghìn (1.280) — dùng chung cho mọi nơi hiển thị điểm */
export function formatScore(n: number): string {
  const v = Math.max(0, Math.floor(n));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
