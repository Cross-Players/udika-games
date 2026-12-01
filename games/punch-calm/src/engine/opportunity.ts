import { BoxManager } from "../game/BoxManager";
import { PlayClock } from "./clock";
import { paramsAt } from "./difficulty";
import { createRng } from "./rng";
import type { DifficultyRules } from "./rules";
import type { DifficultyMode } from "../config";

const cache = new Map<string, number>();

/** Số chú hề dự kiến xuất hiện trong một ván (mô phỏng lịch bật với vài seed cố định, không ai đấm) */
export function expectedTargets(durationS: number, rules: DifficultyRules, mode: DifficultyMode = "auto"): number {
  const key = `${durationS}|${mode}|${JSON.stringify(rules)}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let total = 0;
  const seeds = [11, 23, 37];
  for (const seed of seeds) {
    const bm = new BoxManager();
    bm.layout(1280, 720);
    bm.rng = createRng(seed);
    bm.reset(0, 400);
    const ms = durationS * 1000;
    const clock = new PlayClock(ms);
    clock.start(0);
    for (let now = 0; !clock.done(now); now += 33) {
      clock.tick(now);
      total += bm.update(now, paramsAt(clock.elapsed(now), ms, mode, rules), clock.remaining(now)).spawned.length;
    }
  }
  const v = total / seeds.length;
  cache.set(key, v);
  return v;
}

/**
 * Hệ số ngưỡng danh hiệu cho thời lượng khác 60 giây = cơ hội ghi điểm (số chú hề dự kiến) so với ván 60 giây.
 * Không nhân thẳng theo thời gian, vì số mục tiêu không tăng tuyến tính (khởi động, các cấp chia theo %).
 */
export function opportunityScale(durationS: number, rules: DifficultyRules, mode: DifficultyMode = "auto"): number {
  if (durationS === 60) return 1;
  const base = expectedTargets(60, rules, mode);
  return base > 0 ? expectedTargets(durationS, rules, mode) / base : 1;
}
