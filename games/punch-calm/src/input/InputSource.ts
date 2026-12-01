import type { PunchEvent } from "../types";

/**
 * Nguồn cú đấm. Game chỉ biết interface này, nên đổi chuột → camera → iPhone
 * (WebSocket) chỉ là thêm một class mới, không sửa game.
 */
export interface InputSource {
  start(): Promise<void> | void;
  stop(): void;
  onPunch(cb: (e: PunchEvent) => void): void;
}
