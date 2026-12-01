/**
 * ĐO ĐỘ TRỄ CAMERA (Phần 54) — chỉ đếm, không cấp phát mỗi khung (vòng đệm cố định).
 * - frameAge: từ lúc camera chụp khung hình (captureTime của trình duyệt, nếu có) tới lúc AI bắt đầu xử lý
 * - inference: thời gian AI xử lý một khung
 * - punchToHit: từ khung hình chứa cú đấm tới lúc game cộng điểm (gồm AI + nhận diện cú đấm + va chạm)
 * - aiFps / camFps: số khung AI xử lý được / camera đưa tới mỗi giây; skipped: khung bị bỏ vì AI còn bận
 *   (chủ đích: luôn xử lý khung MỚI NHẤT, không xếp hàng).
 */
class Ring {
  private buf: Float64Array;
  private n = 0;
  private i = 0;
  constructor(size: number) {
    this.buf = new Float64Array(size);
  }
  push(v: number): void {
    if (!Number.isFinite(v) || v < 0) return;
    this.buf[this.i] = v;
    this.i = (this.i + 1) % this.buf.length;
    this.n = Math.min(this.n + 1, this.buf.length);
  }
  stats(): { avg: number; p95: number; n: number } | null {
    if (!this.n) return null;
    const a = Array.from(this.buf.subarray(0, this.n)).sort((x, y) => x - y);
    return { avg: a.reduce((s, v) => s + v, 0) / a.length, p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))], n: a.length };
  }
  clear(): void {
    this.n = 0;
    this.i = 0;
  }
}

export interface LatencyReport {
  inference: { avg: number; p95: number; n: number } | null;
  frameAge: { avg: number; p95: number; n: number } | null;
  punchToHit: { avg: number; p95: number; n: number } | null;
  aiFps: number;
  camFps: number;
  skipped: number;
}

export class LatencyMeter {
  readonly inference = new Ring(120);
  readonly frameAge = new Ring(120);
  readonly punchToHit = new Ring(60);
  private processed: number[] = [];
  private presented = 0;
  private presentedAt = 0;
  private camFps = 0;
  skipped = 0;

  frameProcessed(now: number): void {
    this.processed.push(now);
    while (this.processed.length && now - this.processed[0] > 1000) this.processed.shift();
  }

  /** presentedFrames của requestVideoFrameCallback: số khung camera đã đưa tới (kể cả khung bị bỏ qua) */
  framesPresented(count: number, now: number): void {
    if (!this.presentedAt) {
      this.presented = count;
      this.presentedAt = now;
      return;
    }
    if (now - this.presentedAt >= 1000) {
      this.camFps = ((count - this.presented) * 1000) / (now - this.presentedAt);
      this.presented = count;
      this.presentedAt = now;
    }
  }

  report(): LatencyReport {
    return {
      inference: this.inference.stats(),
      frameAge: this.frameAge.stats(),
      punchToHit: this.punchToHit.stats(),
      aiFps: this.processed.length,
      camFps: Math.round(this.camFps),
      skipped: this.skipped,
    };
  }

  reset(): void {
    this.inference.clear();
    this.frameAge.clear();
    this.punchToHit.clear();
    this.processed = [];
    this.presentedAt = 0;
    this.skipped = 0;
  }
}

export const latency = new LatencyMeter();
