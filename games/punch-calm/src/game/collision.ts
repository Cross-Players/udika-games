/** Điểm (px, py) có nằm trong hình tròn tâm (cx, cy) bán kính r (kèm dung sai) không. */
export function hitsCircle(
  px: number,
  py: number,
  cx: number,
  cy: number,
  r: number,
  tolerance = 1.15,
): boolean {
  const dx = px - cx;
  const dy = py - cy;
  const rr = r * tolerance;
  return dx * dx + dy * dy <= rr * rr;
}

/** Khoảng cách nhỏ nhất từ tâm (cx, cy) tới đoạn thẳng (ax, ay)–(bx, by) */
export function segmentDistance(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((cx - ax) * vx + (cy - ay) * vy) / len2)) : 0;
  return Math.hypot(ax + vx * k - cx, ay + vy * k - cy);
}

/**
 * Va chạm quét: quỹ đạo tay từ (ax, ay) tới (bx, by) giữa hai khung hình có cắt vùng trúng không.
 * Tay lao nhanh có thể "nhảy qua" mặt chú hề giữa hai khung hình — kiểm tra điểm cuối thôi sẽ bỏ sót.
 */
export function segmentHitsCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  r: number,
  tolerance = 1.15,
): boolean {
  return segmentDistance(ax, ay, bx, by, cx, cy) <= r * tolerance;
}
