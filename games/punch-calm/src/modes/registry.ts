import type { GameModeKey } from "../challenge/schema";
import { BoxingBagMode } from "./bag";
import { BossFightMode } from "./boss";
import { DodgeMode } from "./dodge";
import { SalaryHunterMode } from "./hunt";
import { TargetRushMode } from "./rush";
import { SmashBreakerMode } from "./smash";
import type { ModeEngine } from "./types";

/**
 * ĐĂNG KÝ CHẾ ĐỘ. Thêm chế độ thứ 7: viết class theo ModeEngine, thêm một dòng ở đây,
 * thêm khoá vào GAME_MODES / MODE_INFO / MODE_FIELDS (challenge/schema.ts). Không phải sửa camera, điểm, lưu, Builder.
 * Punch Clown ("clown") chạy đường cũ (BoxManager) — không đăng ký ở đây để không đụng tới chế độ đang ổn định.
 */
const FACTORIES: Partial<Record<GameModeKey, () => ModeEngine>> = {
  bag: () => new BoxingBagMode(),
  rush: () => new TargetRushMode(),
  smash: () => new SmashBreakerMode(),
  boss: () => new BossFightMode(),
  hunt: () => new SalaryHunterMode(),
  dodge: () => new DodgeMode(),
};

export function createMode(key: GameModeKey): ModeEngine | null {
  return FACTORIES[key]?.() ?? null;
}

export function isEngineMode(key: GameModeKey): boolean {
  return key in FACTORIES;
}
