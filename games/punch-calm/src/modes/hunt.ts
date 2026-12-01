import { fmtNum, t } from "../i18n";
import type { GameModeKey } from "../challenge/schema";
import { BaseMode } from "./base";
import type { RewardSystem } from "./rewards";
import type { ModeEngine, ModeOutcome, ModeTick, PunchProbe, Rect } from "./types";

/**
 * SALARY HUNTER — chế độ ĐỘC LẬP. Không có mục tiêu để phá: toàn bộ màn hình là vật phẩm lương thưởng.
 * Vật phẩm xuất hiện ngẫu nhiên (liên tục) hoặc theo đợt; vật phẩm hiếm / Jackpot theo "xuất hiện từ % thời gian".
 * Thu thập do RewardSystem xử lý (Game kiểm vật phẩm TRƯỚC khi hỏi chế độ) — chế độ này chỉ điều khiển nhịp xuất hiện.
 */
export class SalaryHunterMode extends BaseMode implements ModeEngine {
  readonly key: GameModeKey = "hunt";
  rewards: RewardSystem | null = null;
  private nextWaveAt = 0;
  private wave = 0;

  protected onStart(now: number): void {
    this.wave = 0;
    this.nextWaveAt = now + 300;
  }

  update(now: number, elapsedMs: number, durationMs: number, speed: number): ModeTick {
    const rs = this.rewards;
    if (!rs) return { spawned: 0, missed: 0, won: false };
    const g = this.c.gameplay;
    const frac = durationMs > 0 ? elapsedMs / durationMs : 0;
    let spawned = 0;
    if (g.huntPattern === "waves" && now >= this.nextWaveAt && rs.live() === 0) {
      this.wave++;
      spawned = rs.wave(g.waveSize, now, frac, 1);
      this.fx.announce(t("play.wave", { n: this.wave }), "", "#FFC53D", now, 1);
      this.nextWaveAt = now + g.waveEveryMs / speed;
    }
    // ngẫu nhiên: RewardSystem tự sinh theo rewards.spawn (Game gọi rs.update với speed)
    return { spawned, missed: 0, won: false };
  }

  punch(_p: PunchProbe, now: number): ModeOutcome {
    return { kind: "whiff", hadTarget: (this.rewards?.live() ?? 0) > 0 && now > 0 };
  }

  cancel(now: number): number {
    this.nextWaveAt = now + 600;
    return 0;
  }

  punchable(): boolean {
    return (this.rewards?.live() ?? 0) > 0;
  }

  obstacles(): Rect[] {
    return [];
  }

  progress(): null {
    return null;
  }

  nextHint(elapsedMs: number, durationMs: number): string {
    const rs = this.rewards;
    if (!rs) return "";
    const frac = durationMs > 0 ? elapsedMs / durationMs : 0;
    const sp = rs.nextSpecial(frac);
    if (sp) {
      const s = Math.max(0, Math.ceil(((sp.appearFrom / 100) * durationMs - elapsedMs) / 1000));
      return t("play.huntNext", { icon: sp.icon, name: sp.name, s, value: sp.value ? ` (${fmtNum(sp.value)} ${rs.cfg.unit})` : "" });
    }
    return "";
  }

  draw(): void {
    /* vật phẩm do lớp vẽ vật phẩm chung vẽ */
  }
}
