/**
 * CAMERA HEALTH (rc.8 — P0 camera recovery crash fix).
 *
 * Lỗi cũ (đã xác minh bằng mã nguồn + ảnh thiết bị thật): watchdog coi "AI không xử lý khung nào trong 3 s" là
 * "camera mất hình", trong khi khung hình camera vẫn chạy (preview vẫn hiện người chơi). Sau đó cứ mỗi giây thử
 * khôi phục một lần, từ lần 2 trở đi TẮT và MỞ LẠI getUserMedia — kể cả khi mô hình AI đang tải / đang chuyển CPU.
 *
 * Module này THUẦN (không DOM) để kiểm thử: nhận các tín hiệu đo được, trả về trạng thái + hành động.
 * Nguyên tắc: không đánh đồng "không thấy tay" / "AI chậm" với "camera mất"; chỉ mở lại camera khi có bằng chứng
 * từ chính camera (track ended / mute kéo dài / video không tiến) và có giãn cách, có giới hạn.
 */
export type CameraState =
  | "INITIALIZING"
  | "CAMERA_READY"
  | "AI_WARMUP"
  | "TRACKING"
  | "NO_HAND_DETECTED"
  | "LOW_CONFIDENCE"
  | "INFERENCE_SLOW"
  | "FRAME_STALLED"
  | "CAMERA_INTERRUPTED"
  | "RECOVERING"
  | "RECOVERY_FAILED";

/** Trạng thái do CAMERA (cần dừng đồng hồ vì không có hình) */
export const CAMERA_FAULT: ReadonlySet<CameraState> = new Set(["FRAME_STALLED", "CAMERA_INTERRUPTED", "RECOVERING", "RECOVERY_FAILED"]);
/** Trạng thái do AI (camera vẫn tốt; dừng tính điểm nhưng KHÔNG đụng tới camera) */
export const AI_HOLD: ReadonlySet<CameraState> = new Set(["AI_WARMUP", "INFERENCE_SLOW"]);

export interface HealthSignals {
  now: number;
  visible: boolean;
  /** readyState của track video: "live" | "ended" | "none" (không có stream) */
  track: "live" | "ended" | "none";
  /** track.muted liên tục từ thời điểm này (ms), -1 nếu không mute */
  mutedSince: number;
  /** lần cuối thấy KHUNG CAMERA mới (rVFC hoặc video.currentTime tiến) — độc lập với AI */
  lastVideoFrameAt: number;
  /** lần cuối AI suy luận xong một khung */
  lastInferAt: number;
  /** mô hình AI đang tải / đang chuyển backend → AI chưa thể chạy, không phải lỗi camera */
  modelBusy: boolean;
}

export const HEALTH = {
  /** video không có khung mới chừng này → FRAME_STALLED (thử play lại, không mở lại camera) */
  FRAME_STALL_MS: 2500,
  /** video không có khung mới chừng này → CAMERA_INTERRUPTED (được phép mở lại camera) */
  INTERRUPT_MS: 6000,
  /** track bị mute liên tục chừng này → CAMERA_INTERRUPTED (iOS mute khi cuộc gọi / app khác dùng camera) */
  MUTE_MS: 1500,
  /** camera chạy nhưng AI không xong khung nào chừng này → INFERENCE_SLOW */
  INFER_SLOW_MS: 2000,
  /** số lần mở lại camera tối đa cho một sự cố */
  MAX_REOPENS: 3,
  /** giãn cách giữa các lần thử (ms): lần 1, 2, 3 … */
  BACKOFF_MS: [1500, 4000, 8000],
  /** khung camera mới hơn chừng này = camera chắc chắn đang ra hình */
  FRESH_MS: 1000,
  /** số lần play() lại video tối đa cho một sự cố trước khi chờ bằng chứng mạnh hơn */
  MAX_PLAYS: 2,
  /** camera phải TRACKING liên tục chừng này mới coi là ổn định để đặt lại bộ đếm khôi phục (tránh reset sớm khi camera chập chờn) */
  STABLE_RESET_MS: 15_000,
  /** cửa sổ trượt (ms): trong khoảng này tổng số lần tự mở lại camera không bao giờ vượt quá MAX_REOPENS */
  REOPEN_WINDOW_MS: 60_000,
} as const;

/** Phân loại tình trạng từ tín hiệu đo được. Không bao giờ trả về NO_HAND/LOW_CONFIDENCE (đó là việc của cổng tính điểm). */
export function classify(s: HealthSignals): CameraState {
  if (s.track === "none") return "INITIALIZING";
  if (s.track === "ended") return "CAMERA_INTERRUPTED";
  if (s.mutedSince >= 0 && s.now - s.mutedSince >= HEALTH.MUTE_MS) return "CAMERA_INTERRUPTED";
  const videoIdle = s.now - s.lastVideoFrameAt;
  if (videoIdle >= HEALTH.INTERRUPT_MS) return "CAMERA_INTERRUPTED";
  if (videoIdle >= HEALTH.FRAME_STALL_MS) return "FRAME_STALLED";
  // camera vẫn ra hình từ đây trở xuống
  if (s.modelBusy) return "AI_WARMUP";
  // "AI chậm" chỉ khi camera CHẮC CHẮN đang ra hình (khung mới < 1 s). Video vừa ngừng thì để phép đo camera
  // quyết định (FRAME_STALLED sau 2,5 s) — không báo nhầm thành lỗi AI.
  if (s.now - s.lastInferAt >= HEALTH.INFER_SLOW_MS && videoIdle < HEALTH.FRESH_MS) return "INFERENCE_SLOW";
  return "TRACKING";
}

export type RecoveryAction = { kind: "none" } | { kind: "play" } | { kind: "reopen"; attempt: number } | { kind: "fail" };

/**
 * Kế hoạch khôi phục cho MỘT sự cố camera: một hành động mỗi lần, có giãn cách, có giới hạn.
 * Không hành động khi đang có tiến trình khôi phục (khoá ở phía gọi), khi trang ẩn, hay khi lỗi chỉ ở phía AI.
 */
export class RecoveryPlanner {
  plays = 0;
  reopens = 0;
  private nextAt = 0;
  private stableSince = -1;
  private reopenTimes: number[] = [];
  failed = false;

  reset(): void {
    this.plays = this.reopens = 0;
    this.nextAt = 0;
    this.stableSince = -1;
    this.reopenTimes = [];
    this.failed = false;
  }

  /** người dùng bấm "Kết nối lại camera": cho phép một vòng thử mới */
  manual(): void {
    this.reset();
  }

  /**
   * Theo dõi độ ổn định sau khôi phục: KHÔNG đặt lại bộ đếm ngay khi vừa thấy lại 1 khung hình hay sau 0,8 s.
   * Chỉ đặt lại `plays` và các lượt `reopen` đã ra ngoài cửa sổ trượt 60 s sau khi TRACKING liên tục ≥ 15 s.
   */
  observe(state: CameraState, now: number): void {
    if (state !== "TRACKING") {
      this.stableSince = -1;
      return;
    }
    if (this.stableSince < 0) this.stableSince = now;
    if (now - this.stableSince < HEALTH.STABLE_RESET_MS) return;
    this.plays = 0;
    this.reopenTimes = this.reopenTimes.filter((t) => now - t < HEALTH.REOPEN_WINDOW_MS);
    this.reopens = this.reopenTimes.length;
    if (this.reopens < HEALTH.MAX_REOPENS) this.failed = false;
  }

  /**
   * Ghi nhận một lần mở lại camera do sự kiện bên ngoài (`visibilitychange`, `resume`, `pageshow`) để không vượt quá
   * giới hạn `MAX_REOPENS` trong cửa sổ 60 s (tránh lặp hộp xin quyền native vô hạn trên WebView Zalo).
   */
  noteExternalReopen(now: number): boolean {
    if (this.failed) return false;
    this.stableSince = -1;
    this.reopenTimes = this.reopenTimes.filter((t) => now - t < HEALTH.REOPEN_WINDOW_MS);
    if (this.reopens >= HEALTH.MAX_REOPENS || this.reopenTimes.length >= HEALTH.MAX_REOPENS) {
      this.failed = true;
      return false;
    }
    this.reopenTimes.push(now);
    const attempt = ++this.reopens;
    this.nextAt = now + HEALTH.BACKOFF_MS[Math.min(attempt, HEALTH.BACKOFF_MS.length) - 1];
    return true;
  }

  decide(state: CameraState, s: Pick<HealthSignals, "now" | "visible" | "modelBusy">): RecoveryAction {
    if (!s.visible || this.failed) return { kind: "none" };
    if (state !== "FRAME_STALLED" && state !== "CAMERA_INTERRUPTED") return { kind: "none" };
    this.stableSince = -1;
    if (s.now < this.nextAt) return { kind: "none" };
    // không mở lại camera khi mô hình AI đang tải / đổi backend (hai việc nặng bộ nhớ cùng lúc trên iPhone)
    if (state === "FRAME_STALLED" || s.modelBusy) {
      if (this.plays >= HEALTH.MAX_PLAYS) return { kind: "none" }; // chờ: hoặc hồi lại, hoặc thành INTERRUPTED
      this.plays++;
      this.nextAt = s.now + HEALTH.BACKOFF_MS[0];
      return { kind: "play" };
    }
    this.reopenTimes = this.reopenTimes.filter((t) => s.now - t < HEALTH.REOPEN_WINDOW_MS);
    if (this.reopens >= HEALTH.MAX_REOPENS || this.reopenTimes.length >= HEALTH.MAX_REOPENS) {
      this.failed = true;
      return { kind: "fail" };
    }
    this.reopenTimes.push(s.now);
    const attempt = ++this.reopens;
    this.nextAt = s.now + HEALTH.BACKOFF_MS[Math.min(attempt, HEALTH.BACKOFF_MS.length) - 1];
    return { kind: "reopen", attempt };
  }
}

/**
 * Xác định khung video có phải khung MỚI để tránh chạy AI lặp lại trên cùng một khung.
 * Safari (WebKit) thường giữ meta.mediaTime === 0 trên MediaStream trực tiếp dù rVFC chỉ gọi khi có khung mới
 * và meta.presentedFrames tăng dần — nên khi có meta từ rVFC phải xét presentedFrames trước.
 */
export function isFreshFrame(p: {
  readyState: number;
  videoWidth: number;
  paused: boolean;
  currentTime: number;
  streamAlive: boolean;
  lastVideoTime: number;
  lastRvfcFrames: number;
  meta?: { mediaTime: number; presentedFrames: number };
}): boolean {
  if (p.readyState < 2 || p.videoWidth <= 0 || p.paused || !p.streamAlive) return false;
  if (p.meta) {
    if (p.meta.presentedFrames !== p.lastRvfcFrames) return true;
    if (p.meta.mediaTime > 0 && p.meta.mediaTime !== p.lastVideoTime) return true;
    return p.meta.presentedFrames === 0;
  }
  return p.currentTime !== p.lastVideoTime || p.currentTime === 0;
}
