import { CONFIG } from "../config";
import type { PunchEvent } from "../types";
import type { BoxManager } from "./BoxManager";

export type PunchResolution =
  | { kind: "hit"; index: number; cx: number; perfect: boolean }
  | { kind: "duplicate" }
  | { kind: "whiff" };

/**
 * Cú đấm trúng chú hề nào (không đổi trạng thái — chỉ quyết định):
 * - chỉ tính vùng MẶT (ellipse theo từng nhân vật, xoay theo góc nghiêng); tóc, mũ, cổ áo, lò xo, hộp = trượt;
 * - điểm tác động là tâm nắm tay (không dùng khung bao bàn tay/găng → găng to không có lợi thế);
 * - chỉ xét chú hề đang đấm được LÚC cú đấm xảy ra (e.time), vị trí đầu cũng tính tại e.time;
 * - camera có quỹ đạo tin cậy → kiểm cả đoạn (va chạm quét), không chỉ điểm cuối;
 * - một cú chỉ tính cho MỘT chú hề (gần tâm mặt nhất); PERFECT là kiểu của cú HIT đó, không phải lần tính thứ hai;
 * - trượt nhưng trúng mặt chú hề vừa bị đấm trong duplicateWindowMs → "duplicate" (VD hai tay cùng lúc).
 */
export function resolvePunch(bm: BoxManager, e: PunchEvent, now: number): PunchResolution {
  const swept = e.fromX !== undefined && e.fromY !== undefined;
  let best: { index: number; d: number; cx: number; perfect: boolean } | null = null;
  bm.targets.forEach((t, i) => {
    if (!t.punchableAt(e.time)) return;
    const h = bm.headAt(i, e.time);
    if (!h) return;
    const hit = bm.faceHit(i, h, e.x, e.y, swept ? e.fromX : undefined, swept ? e.fromY : undefined);
    if (hit && (!best || hit.d < best.d)) best = { index: i, d: hit.d, cx: h.cx, perfect: hit.perfect };
  });
  if (best) {
    const b = best as { index: number; d: number; cx: number; perfect: boolean };
    return { kind: "hit", index: b.index, cx: b.cx, perfect: b.perfect };
  }

  const dup = bm.targets.some((t, i) => {
    if (t.outcome !== "hit" || e.time - t.hitAt > CONFIG.duplicateWindowMs) return false;
    const h = bm.head(i, now);
    return !!h && !!bm.faceHit(i, h, e.x, e.y);
  });
  return dup ? { kind: "duplicate" } : { kind: "whiff" };
}
