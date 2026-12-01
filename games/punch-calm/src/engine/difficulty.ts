import { DIFFICULTY, MIN_TARGET_SIZE, type DifficultyMode, type LevelPlan } from "../config";
import { defaultRules, warmupMs, type DifficultyRules } from "./rules";

export interface LevelParams {
  /** Chỉ số cấp, bắt đầu từ 0 */
  index: number;
  name: string;
  banner: string;
  /** Kích thước đầu + vùng trúng của chú hề bật ra lúc này */
  size: number;
  showMs: number;
  gapMs: number;
  maxActive: number;
  motions: LevelPlan["motions"];
  tiltScale: number;
}

const DEFAULT = defaultRules();

/**
 * Mốc bắt đầu (ms) của từng cấp: cấp 1 = khởi động (tối đa 20% ván), phần còn lại chia theo rules.shares.
 * Ván 60 giây mặc định: 0 / 10 / 20 / 35 / 50 giây. Không viết riêng cho từng thời lượng.
 */
export function levelStarts(durationMs: number, rules: DifficultyRules = DEFAULT): number[] {
  const warm = warmupMs(rules, durationMs);
  const rest = durationMs - warm;
  const starts = [0];
  let acc = warm;
  for (let i = 1; i < rules.levels.length; i++) {
    starts.push(Math.round(acc));
    acc += rest * (rules.shares[i - 1] ?? 0);
  }
  return starts;
}

export function levelIndexAt(elapsedMs: number, durationMs: number, rules: DifficultyRules = DEFAULT): number {
  const starts = levelStarts(durationMs, rules);
  let idx = 0;
  for (let i = 0; i < starts.length; i++) if (elapsedMs >= starts[i]) idx = i;
  return idx;
}

/**
 * Thông số tại thời điểm elapsedMs. Trong mỗi cấp, thời gian hiện/nghỉ chuyển dần về phía cấp sau
 * (nửa sau của cấp, tối đa nửa đường) để không có bước nhảy đột ngột. Kích thước giữ cố định theo cấp.
 */
export function paramsAt(
  elapsedMs: number,
  durationMs: number,
  mode: DifficultyMode = "auto",
  rules: DifficultyRules = DEFAULT,
): LevelParams {
  const d = DIFFICULTY[mode];
  const plan = rules.levels;
  const starts = levelStarts(durationMs, rules);
  const i = levelIndexAt(elapsedMs, durationMs, rules);
  const cur = plan[i];
  const next = plan[i + 1];
  let show = cur.showMs;
  let gap = cur.gapMs;
  if (next) {
    const len = (starts[i + 1] ?? durationMs) - starts[i];
    const k = len > 0 ? (elapsedMs - starts[i]) / len : 0;
    const blend = Math.max(0, Math.min(1, (k - 0.5) / 0.5)) * 0.5;
    show += (next.showMs - cur.showMs) * blend;
    gap += (next.gapMs - cur.gapMs) * blend;
  }
  return {
    index: i,
    name: cur.name,
    banner: cur.banner,
    size: Math.max(MIN_TARGET_SIZE, cur.size),
    showMs: show * d.timeScale,
    gapMs: gap * d.timeScale,
    maxActive: Math.min(cur.maxActive, d.maxActiveCap),
    motions: cur.motions,
    tiltScale: cur.tiltScale,
  };
}
