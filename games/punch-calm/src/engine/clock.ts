/**
 * Đồng hồ ván chơi theo thời gian thực (performance.now), KHÔNG cộng dồn delta từng khung hình.
 *
 * - FPS thấp không làm ván dài ra: ván 60 giây luôn là 60 giây đồng hồ.
 * - Tạm dừng / khôi phục camera: thời gian dừng không bị tính.
 * - Máy/trình duyệt treo hẳn (khoảng trống giữa 2 khung hình > suspendGapMs, VD khoá màn hình mà không có
 *   sự kiện visibilitychange): khoảng trống đó không bị tính — tránh đồng hồ tự nhảy.
 */
export class PlayClock {
  private accumulated = 0;
  private runningSince: number | null = null;
  private lastTick = 0;

  constructor(
    readonly durationMs: number,
    private readonly suspendGapMs = 1000,
  ) {}

  get running(): boolean {
    return this.runningSince !== null;
  }

  start(now: number): void {
    this.accumulated = 0;
    this.runningSince = now;
    this.lastTick = now;
  }

  pause(now: number): void {
    if (this.runningSince === null) return;
    this.accumulated += Math.max(0, now - this.runningSince);
    this.runningSince = null;
  }

  resume(now: number): void {
    if (this.runningSince !== null) return;
    this.runningSince = now;
    this.lastTick = now;
  }

  /**
   * Gọi mỗi khung hình. Nếu khoảng cách tới khung trước > suspendGapMs thì coi như bị treo:
   * khoảng đó không tính vào thời gian chơi. Trả về số ms đã bỏ (0 nếu bình thường).
   */
  tick(now: number): number {
    if (this.runningSince === null) {
      this.lastTick = now;
      return 0;
    }
    const gap = now - this.lastTick;
    this.lastTick = now;
    if (gap > this.suspendGapMs) {
      // dời mốc bắt đầu chạy lên để bỏ khoảng treo
      this.runningSince += gap;
      return gap;
    }
    return 0;
  }

  /** Thời gian đã chơi (ms), không vượt quá thời lượng ván */
  elapsed(now: number): number {
    const live = this.runningSince === null ? 0 : Math.max(0, now - this.runningSince);
    return Math.min(this.durationMs, this.accumulated + live);
  }

  remaining(now: number): number {
    return Math.max(0, this.durationMs - this.elapsed(now));
  }

  done(now: number): boolean {
    return this.elapsed(now) >= this.durationMs;
  }
}
