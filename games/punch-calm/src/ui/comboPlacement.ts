import type { Rect } from "./scoreLayout";

/**
 * Chọn chỗ đặt thông báo combo (tâm, px). Logic thuần — kiểm thử được.
 *
 * Thứ tự ưu tiên: ngay trên điểm tổng → ngay dưới → bên phải → bên trái → dải trống lớn nhất
 * trên/dưới hàng hộp. Chọn ứng viên nằm trọn trong màn hình (dưới thanh HUD) và ít che nhất:
 * che điểm tổng bị phạt rất nặng (không bao giờ đè lên điểm nếu còn chỗ khác), che vùng hộp +
 * vùng chú hề bật lên bị phạt theo diện tích. Bằng nhau thì giữ thứ tự ưu tiên.
 */
export function pickComboSpot(
  size: { w: number; h: number },
  vw: number,
  vh: number,
  minTop: number,
  score: Rect | null,
  obstacles: Rect[],
): { x: number; y: number } {
  const gap = Math.max(6, size.h * 0.06);
  const sr = score ?? { x: vw / 2, y: vh * 0.45, w: 0, h: 0 };
  const scx = sr.x + sr.w / 2;
  const scy = sr.y + sr.h / 2;
  const cands: { x: number; y: number }[] = [
    { x: scx, y: sr.y - gap - size.h / 2 },
    { x: scx, y: sr.y + sr.h + gap + size.h / 2 },
    { x: sr.x + sr.w + gap + size.w / 2, y: scy },
    { x: sr.x - gap - size.w / 2, y: scy },
  ];
  for (const band of freeBands(vh, minTop, obstacles)) cands.push({ x: vw / 2, y: band.y + band.h / 2 });

  let best: { x: number; y: number } | null = null;
  let bestCost = Infinity;
  for (const c of cands) {
    // kéo vào trong màn hình
    const x = clamp(c.x, size.w / 2 + 4, vw - size.w / 2 - 4);
    const y = clamp(c.y, minTop + size.h / 2, vh - size.h / 2 - 4);
    if (Math.abs(x - c.x) > size.w * 0.25 || Math.abs(y - c.y) > size.h * 0.35) continue; // phải dời quá xa → bỏ
    const r = { x: x - size.w / 2, y: y - size.h / 2, w: size.w, h: size.h };
    let cost = score ? overlap(r, score) * 50 : 0;
    for (const o of obstacles) cost += overlap(r, o);
    if (cost < bestCost - 1) {
      bestCost = cost;
      best = { x, y };
    }
  }
  return best ?? { x: vw / 2, y: clamp(minTop + size.h / 2, 0, vh) };
}

/** Các dải ngang không có hộp / chú hề, từ dưới thanh HUD tới đáy màn hình — lớn trước */
export function freeBands(vh: number, minTop: number, obstacles: Rect[]): Rect[] {
  const spans = obstacles.map((o) => [o.y, o.y + o.h] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out: Rect[] = [];
  let y = minTop;
  for (const [a, b] of spans) {
    if (a > y) out.push({ x: 0, y, w: 0, h: a - y });
    y = Math.max(y, b);
  }
  if (vh > y) out.push({ x: 0, y, w: 0, h: vh - y });
  return out.sort((p, q) => q.h - p.h);
}

export function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

const clamp = (v: number, lo: number, hi: number) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
