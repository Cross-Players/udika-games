import type { Challenge, ChallengeTarget } from "../challenge/schema";
import { Fx } from "./fx";
import type { ModeCtx, ModeEngine, ModeOutcome, ModeTick, PunchProbe, Rect } from "./types";

/** Phần chung của các chế độ mới: ngữ cảnh, vùng chơi, bộ đếm id cú trúng, chọn mục tiêu theo vòng. */
export abstract class BaseMode implements Partial<ModeEngine> {
  protected ctx!: ModeCtx;
  protected c!: Challenge;
  protected area: Rect = { x: 0, y: 0, w: 1, h: 1 };
  protected w = 1;
  protected h = 1;
  protected hitSeq = 1;
  protected order: number[] = [];
  protected orderPos = 0;
  /** đơn vị kích thước theo màn hình */
  protected u = 40;
  readonly fx = new Fx();

  start(ctx: ModeCtx, now: number): void {
    this.ctx = ctx;
    this.c = ctx.challenge;
    this.hitSeq = 1;
    this.orderPos = 0;
    this.order = this.shuffle(this.c.targets.map((_, i) => i));
    this.fx.clear();
    this.fx.simple = this.c.gameplay.fx === "simple";
    this.resize(ctx.area, ctx.w, ctx.h);
    this.onStart(now);
  }

  resize(area: Rect, w: number, h: number): void {
    this.area = area;
    this.w = w;
    this.h = h;
    this.u = Math.max(18, Math.min(w, h) * 0.06);
    this.fx.unit = this.u;
    this.onResize();
  }

  protected abstract onStart(now: number): void;
  protected onResize(): void {}

  /** mục tiêu kế tiếp: lần lượt hết danh sách (xáo trộn) rồi lặp lại — mọi thông điệp đều được xuất hiện */
  protected nextTarget(): { t: ChallengeTarget; index: number } | null {
    const n = this.c.targets.length;
    if (!n) return null;
    if (this.orderPos >= this.order.length) {
      this.order = this.shuffle(this.c.targets.map((_, i) => i));
      this.orderPos = 0;
    }
    const index = this.order[this.orderPos++];
    return { t: this.c.targets[index], index };
  }

  protected shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  protected img(id: string | null): CanvasImageSource | null {
    return id ? this.ctx.images.get(id) ?? null : null;
  }

  abstract update(now: number, elapsedMs: number, durationMs: number, speed: number): ModeTick;
  abstract punch(p: PunchProbe, now: number, damage: number, combo: number): ModeOutcome;
}
