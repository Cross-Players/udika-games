import { accuracy, type RoundStats } from "./score";

export interface Rankable {
  id: string;
  score: number;
  stats: RoundStats;
}

/**
 * Xếp hạng theo quy tắc công bố trước: 1) điểm, 2) số mục tiêu trúng, 3) tỉ lệ đánh trúng.
 * Bằng nhau cả ba → ĐỒNG HẠNG (cùng số thứ hạng, hạng sau nhảy cóc kiểu 1-1-3).
 * Thời gian phản xạ chưa dùng vì chưa đo được đủ tin cậy giữa các thiết bị.
 */
export function rankPlays<T extends Rankable>(plays: T[]): { rank: number; play: T }[] {
  const key = (p: T) => [p.score, p.stats.targetsHit, accuracy(p.stats) ?? 0] as const;
  const sorted = [...plays].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) if (kb[i] !== ka[i]) return kb[i] - ka[i];
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; // thứ tự hiển thị ổn định, không ảnh hưởng hạng
  });
  const out: { rank: number; play: T }[] = [];
  sorted.forEach((p, i) => {
    const prev = out[i - 1];
    const same = prev && key(prev.play).every((v, k) => v === key(p)[k]);
    out.push({ rank: same ? prev.rank : i + 1, play: p });
  });
  return out;
}

/**
 * DANH HIỆU CÁ NHÂN "VUA COMBO" (Phần 53.10) — tách biệt với hạng / vô địch toàn giải.
 * Người có chuỗi combo cao nhất; bằng nhau → điểm cao hơn; vẫn bằng → người đạt trước (finishedAt nhỏ hơn).
 * Không có ai đạt combo ≥ 2 → không trao.
 */
export function comboKing<T extends Rankable & { finishedAt: number }>(plays: T[]): T | null {
  let best: T | null = null;
  for (const p of plays) {
    if (p.stats.maxCombo < 2) continue;
    if (
      !best ||
      p.stats.maxCombo > best.stats.maxCombo ||
      (p.stats.maxCombo === best.stats.maxCombo &&
        (p.score > best.score || (p.score === best.score && p.finishedAt < best.finishedAt)))
    )
      best = p;
  }
  return best;
}

/**
 * XẾP HẠNG THEO LUẬT CỦA THỬ THÁCH (bản 0.6). Hai giải tách biệt:
 * - "score"  : Võ sĩ mạnh nhất — điểm → số cú trúng → độ chính xác.
 * - "reward" : Thợ săn lương thưởng — tổng lương thưởng → số vật phẩm → xong SỚM hơn.
 * - "items"  : số vật phẩm → tổng lương thưởng → xong sớm hơn.
 * - "combined": điểm + lương thưởng / 1.000 → lương thưởng → xong sớm hơn.
 * Bằng nhau mọi tiêu chí → đồng hạng (1-1-3).
 */
export type RankRule = "score" | "reward" | "items" | "combined";

export function rankBy<T extends Rankable & { finishedAt: number }>(plays: T[], rule: RankRule): { rank: number; play: T }[] {
  const ext = (p: T) => p.stats.ext;
  const key = (p: T): number[] => {
    const e = ext(p);
    const reward = e?.rewardTotal ?? 0;
    const items = e?.itemsCollected ?? 0;
    switch (rule) {
      case "reward":
        return [reward, items, -p.finishedAt];
      case "items":
        return [items, reward, -p.finishedAt];
      case "combined":
        return [p.score + Math.floor(reward / 1000), reward, -p.finishedAt];
      default:
        return [p.score, p.stats.targetsHit, accuracy(p.stats) ?? 0];
    }
  };
  const keys = new Map(plays.map((p) => [p, key(p)]));
  const sorted = [...plays].sort((a, b) => {
    const ka = keys.get(a)!;
    const kb = keys.get(b)!;
    for (let i = 0; i < ka.length; i++) if (kb[i] !== ka[i]) return kb[i] - ka[i];
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const out: { rank: number; play: T }[] = [];
  sorted.forEach((p, i) => {
    const prev = out[i - 1];
    const same = prev && keys.get(prev.play)!.every((v, k) => v === keys.get(p)![k]);
    out.push({ rank: same ? prev.rank : i + 1, play: p });
  });
  return out;
}
