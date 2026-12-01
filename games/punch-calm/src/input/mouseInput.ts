import type { InputSource } from "./InputSource";
import type { PunchEvent } from "../types";
import { nextPunchId } from "./punchId";

/** Click chuột hoặc chạm màn hình = một cú đấm. Dùng để test khi chưa có camera. */
export class MouseInput implements InputSource {
  private cb: ((e: PunchEvent) => void) | null = null;
  private readonly handler = (ev: PointerEvent) => {
    if (!this.cb) return;
    const rect = this.el.getBoundingClientRect();
    this.cb({
      id: nextPunchId(),
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
      time: performance.now(),
      strength: 1,
      source: "mouse",
    });
  };

  constructor(private readonly el: HTMLElement) {}

  start(): void {
    this.el.addEventListener("pointerdown", this.handler);
  }

  stop(): void {
    this.el.removeEventListener("pointerdown", this.handler);
  }

  onPunch(cb: (e: PunchEvent) => void): void {
    this.cb = cb;
  }
}
