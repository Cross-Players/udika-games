import { t } from "../i18n";
import type { InputSource } from "./InputSource";
import type { HandPoint, PunchEvent } from "../types";
import type { Sensitivity } from "../config";
import { openCamera, stopCamera, streamInfo, visibleStable, waitVisibleStable } from "./camera";
import type { FistTracker, TrackingMode } from "./handTracker";
import { latency } from "./latency";
import { PunchDetector } from "./punchDetector";
import { nextPunchId } from "./punchId";
import { breadcrumb, logError } from "../telemetry/errorLog";
import { PlayerLock, type Body, type StartCheck } from "./playerLock";
import { QualityGate, frameStats, judgeQuality, toGray, type FrameStats, type QualityVerdict } from "./quality";
import { loadStation } from "./station";
import { currentProfile, diag, env, getCaps, perfManager } from "../perf/runtime";
import { AI_HOLD, CAMERA_FAULT, classify, HEALTH, isFreshFrame, RecoveryPlanner, type CameraState } from "./cameraHealth";

/**
 * Lý do KHÔNG được tính điểm lúc này (cổng tính điểm). Game tạm dừng đồng hồ + khoá điểm khi khác null.
 * Nguyên tắc: không đủ điều kiện thì dừng, không đoán.
 */
export type TrackBlock =
  | { reason: "no-player" | "many" | "ambiguous" | "left-zone" | "expired" | "no-hands" }
  | { reason: "quality"; issues: QualityVerdict["issues"] };

/** Mất người chơi / mơ hồ liên tục chừng này mới chặn (một vài khung lỗi / cú đấm nhanh không dừng ván) */
const PLAYER_HOLD_MS = 1000;
/** Có người chơi nhưng không thấy tay nào liên tục chừng này → chặn (chỉ ở chế độ trạm / thi chính thức) */
const HANDS_HOLD_MS = 3500;
/** Lấy mẫu chất lượng hình (ms) — giãn nhịp để tránh ép GPU readback liên tục trên Chrome */
const QUALITY_SAMPLE_MS = 1500;
/** Đủ điều kiện liên tục chừng này mới bỏ chặn */
const CLEAR_MS = 300;

/** Vùng giữa khung hình được dãn ra cả màn hình, để không phải với tay ra tận mép. */
const REGION = { x0: 0.12, x1: 0.88, y0: 0.08, y1: 0.85 };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** một lần suy luận dài hơn chừng này được ghi vào nhật ký kỹ thuật (bằng chứng cho INFERENCE_SLOW / treo luồng chính) */
const SLOW_FRAME_MS = 700;
/** chu kỳ kiểm tra tình trạng camera */
const CHECK_MS = 500;
/** hết sự cố camera phải có hình liên tục chừng này mới cho chơi tiếp */
const CLEAR_FAULT_MS = 800;
/**
 * Sau khi track bị ngắt, chờ chừng này rồi mới mở lại camera. Log Zalo iOS: track "ended" thường đến ~1 s TRƯỚC khi
 * trang bị ẩn (WebView/OS đang giành camera) — mở lại ngay lập tức (2 ms) là xin quyền đúng lúc trang sắp ẩn → treo.
 */
const ENDED_GRACE_MS = 1200;
/** Số lần nhận diện lỗi liên tiếp trước khi chuyển MediaPipe sang CPU */
const MAX_DETECT_ERRORS = 3;

/**
 * Model AI dùng chung cho cả phiên: đổi camera, chơi lại, chuyển người chơi đều KHÔNG tải lại model.
 * Chỉ tạo lại khi GPU hỏng (chuyển sang CPU).
 */
const sharedTrackers = new Map<TrackingMode, Promise<FistTracker>>();
/** Mốc thời gian tăng dần nghiêm ngặt dùng chung cho MediaPipe across các phiên CameraInput */
let sharedLastDetectTs = 0;
/** Khi trình duyệt tạm ngưng rVFC một lần trong phiên, giữ rAF cho các ván sau để không khựng 600 ms đầu ván */
let preferRaf = false;
/**
 * AI MODEL MANAGER (rc.8): mỗi chế độ nhận diện chỉ MỘT mô hình cho cả trang (khoá khởi tạo bằng lời hứa dùng chung);
 * đổi chế độ Pose ↔ Hand thì ĐÓNG mô hình kia trước khi tạo mô hình mới (mỗi mô hình MediaPipe là một vùng nhớ WASM riêng —
 * giữ cả hai trên iPhone dễ bị hệ điều hành đóng trang). Backend theo hồ sơ hiệu năng (CPU = không tạo WebGL cho AI).
 */
async function getTracker(mode: TrackingMode): Promise<FistTracker> {
  let p = sharedTrackers.get(mode);
  if (!p) {
    for (const [m, other] of [...sharedTrackers]) {
      if (m === mode) continue;
      sharedTrackers.delete(m);
      void other.then((tr) => {
        tr.close();
        diag().counts.modelsClosed++;
        diag().event("model_closed", { mode: m, reason: "đổi chế độ nhận diện" });
      }).catch(() => {});
    }
    const cpuOnly = currentProfile().delegate === "CPU";
    const st = loadStation();
    // trạm sự kiện / thi chính thức cần 3 người để phát hiện người lạ; chơi web cá nhân (Windows/macOS/điện thoại) chỉ cần 1 người
    const numPoses = st.stationMode || st.official ? 3 : 1;
    const d = diag();
    d.phase("MODEL_LOADING", { mode, delegate: cpuOnly ? "CPU" : "GPU", numPoses });
    const t0 = performance.now();
    p = (async () => {
      const { createTracker, withTimeout, MODEL_TIMEOUT_MS } = await import("./handTracker");
      const tr = await withTimeout(
        createTracker(mode, cpuOnly, numPoses),
        MODEL_TIMEOUT_MS,
        t("cam.modelSlow"),
      );
      d.counts.modelsCreated++;
      d.setInfo("delegate", tr.delegate);
      d.phase("MODEL_READY", { mode, delegate: tr.delegate, source: tr.source, loadMs: Math.round(performance.now() - t0), models: d.counts.modelsCreated - d.counts.modelsClosed });
      return tr;
    })();
    sharedTrackers.set(mode, p);
    // lỗi thì lần sau bấm thử lại sẽ tải từ đầu
    p.catch((e) => {
      sharedTrackers.delete(mode);
      d.event("model_failed", { mode, msg: String((e as Error)?.message ?? e).slice(0, 200) });
    });
  }
  return p;
}

export type CameraPhase = "permission" | "model" | "ready";
/** báo cho game: ok · stalled (camera mất hình thật) · failed (hết lượt tự khôi phục) · ai-slow (camera tốt, AI chưa chạy kịp) */
export type CameraHealth = "ok" | "stalled" | "failed" | "ai-slow";

/** Camera + MediaPipe → cú đấm. Tay cũng được lộ ra để vẽ con trỏ. */
export class CameraInput implements InputSource {
  hands: HandPoint[] = [];
  /**
   * Né đòn: vị trí đầu NGƯỜI CHƠI ĐÃ KHOÁ (mũi + khoảng cách 2 tai), toạ độ chuẩn hoá 0..1 đã lật gương.
   * null khi không thấy rõ mặt. Chỉ là vị trí điểm mốc — không nhận diện danh tính, không lưu, xoá khi hết lượt.
   */
  head: { x: number; y: number; r: number; v: number } | null = null;
  readonly detector = new PunchDetector();
  private cb: ((e: PunchEvent) => void) | null = null;
  private tracker: FistTracker | null = null;
  private stream: MediaStream | null = null;
  private running = false;
  private lastVideoTime = -1;
  private lastRvfcFrames = -1;
  /** Mỗi chuỗi tick có một số; bắt đầu chuỗi mới thì chuỗi cũ tự dừng (tránh chạy 2 chuỗi song song) */
  private chain = 0;
  private detectErrors = 0;
  private switchingCpu = false;
  private reviving: Promise<void> | null = null;
  private watchdog = 0;
  /** --- CAMERA HEALTH (rc.8): tín hiệu riêng cho camera và cho AI --- */
  private state: CameraState = "INITIALIZING";
  private health: CameraHealth = "ok";
  private readonly planner = new RecoveryPlanner();
  /** khung CAMERA mới gần nhất (rVFC hoặc video.currentTime tiến) — không phụ thuộc AI */
  private lastVideoFrameAt = 0;
  private lastCurTime = -1;
  /** AI xử lý xong khung gần nhất */
  private lastInferAt = 0;
  private mutedSince = -1;
  private faultClearSince = -1;
  private slowSince = -1;
  private lastChainRestart = 0;
  private slowFrames = 0;
  private warmGpuFrames = 0;
  private paused = false;
  private useRaf = false;
  private rvfcWaitSince = 0;
  private lastProcessAt = 0;
  private lastInferStart = 0;
  private lastInferDur = 0;
  private strictStation = false;
  /** phiên stream: kết quả mở camera / sự kiện track của phiên cũ bị bỏ qua */
  private streamToken = 0;
  /** thời điểm track camera bị ngắt gần nhất (để chờ ân hạn trước khi mở lại) */
  private endedAt = -Infinity;
  /** chi tiết trạng thái (Diagnostics / màn hình nhân viên) */
  onState: ((s: CameraState) => void) | null = null;
  /** Trạng thái khởi động (đang chờ quyền camera / đang tải AI / sẵn sàng) để hiện cho người dùng */
  onPhase: ((p: CameraPhase) => void) | null = null;
  /** Camera đứng / hồi lại / hỏng hẳn — game dùng để dừng đồng hồ và khoá tính điểm */
  onHealth: ((h: CameraHealth) => void) | null = null;
  /** Cổng tính điểm: lý do đang chặn (null = đủ điều kiện) */
  onTrack: ((b: TrackBlock | null) => void) | null = null;

  /** Một người chơi chính giữa nhiều người (chế độ Pose). Hand mode không phân biệt được người. */
  readonly lock = new PlayerLock();
  /** mọi người trong khung hình mới nhất (Pose) */
  bodies: Body[] = [];
  /** đang tính điểm (khoá người chơi + phát cú đấm) hay chỉ chờ (theo dõi nhẹ) */
  private scoring = false;
  private frameCount = 0;
  private issueSince = -1;
  private handsMissingSince = -1;
  private okSince = -1;
  private block: TrackBlock | null = null;
  /** chất lượng hình */
  readonly quality = new QualityGate(2000, 1000);
  lastStats: FrameStats | null = null;
  private qTimer = 0;
  private qCanvas: HTMLCanvasElement | null = null;

  constructor(
    readonly video: HTMLVideoElement,
    private readonly canvas: HTMLElement,
    readonly deviceId?: string,
    /** "pose" (mặc định, chạy được khi đeo găng) hoặc "hand" (tay trần, theo khớp ngón) */
    readonly mode: TrackingMode = "pose",
  ) {}

  set sensitivity(s: Sensitivity) {
    this.detector.sensitivity = s;
  }

  /** Tạm dừng suy luận AI khi ván đang Pause (giữ stream ấm để Chơi tiếp ngay, không đốt pin/GPU ngầm trên iPhone) */
  setPaused(p: boolean): void {
    this.paused = p;
    if (!p && this.running) {
      const now = performance.now();
      this.lastVideoFrameAt = Math.max(this.lastVideoFrameAt, now);
      this.lastInferAt = Math.max(this.lastInferAt, now);
    }
  }

  get delegate(): string {
    return this.tracker?.delegate ?? "";
  }

  /** Chuyển AI từ GPU sang CPU (WASM SIMD) khi PerformanceManager phát hiện khung/GPU quá tải kéo dài */
  preferCpu(reason: string): void {
    this.switchToCpu(reason);
  }

  onPunch(cb: (e: PunchEvent) => void): void {
    this.cb = cb;
  }

  /**
   * Mở camera và tải model SONG SONG. Ném lỗi có thông báo tiếng Việt nếu thất bại.
   * Lỗi quyền camera (người dùng chưa trả lời / từ chối) tách riêng với lỗi tải model.
   */
  async start(): Promise<void> {
    if (this.running) {
      // đang ở chế độ chờ (camera + AI đã sẵn) → vào ván ngay, không mở lại camera / tải lại model
      await this.revive("start");
      this.beginScoring();
      return;
    }
    const trackerP = this.tracker ? Promise.resolve(this.tracker) : getTracker(this.mode);
    trackerP.catch(() => {}); // tránh "unhandled" nếu camera lỗi trước
    if (!this.stream || !this.streamAlive()) {
      if (this.stream) {
        this.video.pause();
        this.video.srcObject = null;
        stopCamera(this.stream);
        this.stream = null;
      }
      this.onPhase?.("permission");
      await this.openStream();
    } else {
      if (this.video.srcObject !== this.stream) this.video.srcObject = this.stream;
      if (this.video.paused) await this.video.play().catch(() => {});
    }
    const startToken = this.streamToken;
    if (!this.tracker) {
      this.onPhase?.("model");
      this.tracker = await trackerP;
      breadcrumb(`hand tracker ready (${this.tracker.delegate}/${this.tracker.source})`);
    }
    // nếu người chơi đã thoát về trang chủ / tắt camera trong lúc chờ tải model → dừng sạch, không bật lại camera
    if (startToken !== this.streamToken || !this.streamAlive()) {
      throw Object.assign(new Error("camera start cancelled"), { name: "AbortError" });
    }
    this.onPhase?.("ready");
    this.warmup();
    this.running = true;
    this.paused = false;
    this.warmGpuFrames = 0;
    this.health = "ok";
    this.block = null;
    this.state = "INITIALIZING";
    this.lastVideoTime = -1;
    this.lastRvfcFrames = -1;
    this.lastCurTime = -1;
    this.slowSince = -1;
    this.faultClearSince = -1;
    this.useRaf = preferRaf;
    this.rvfcWaitSince = 0;
    this.planner.reset();
    this.lastVideoFrameAt = this.lastInferAt = performance.now();
    this.beginScoring();
    this.startChain();
    this.watchdog ||= window.setInterval(this.check, CHECK_MS);
    this.qTimer ||= window.setInterval(this.sampleQuality, QUALITY_SAMPLE_MS);
  }

  stop(): void {
    this.running = false;
    this.paused = false;
    this.warmGpuFrames = 0;
    this.scoring = false;
    this.chain++;
    this.hands = [];
    this.lastProcessAt = 0;
    this.lastVideoTime = -1;
    this.lastRvfcFrames = -1;
    this.rvfcWaitSince = 0;
    this.lastInferStart = 0;
    this.lastInferDur = 0;
    this.slowSince = -1;
    this.faultClearSince = -1;
    this.planner.reset();
    window.clearInterval(this.watchdog);
    this.watchdog = 0;
    window.clearInterval(this.qTimer);
    this.qTimer = 0;
    this.lock.release(); // hết lượt: xoá dữ liệu theo dõi của người chơi cũ
    this.state = "INITIALIZING";
    this.emitHealth("ok");
    this.setBlock(null);
  }

  /**
   * CHẾ ĐỘ CHỜ (trạm mini game): camera + AI vẫn chạy nhẹ (1/3 số khung, không phát cú đấm) để biết có người
   * trong vùng chơi, sẵn sàng bắt đầu ngay. Không tắt camera, không tải lại model giữa các lượt.
   */
  async standby(): Promise<void> {
    if (!this.tracker || !this.stream || !this.streamAlive()) {
      this.onPhase?.("permission");
      if (!this.stream || !this.streamAlive()) {
        if (this.stream) {
          this.video.pause();
          this.video.srcObject = null;
          stopCamera(this.stream);
          this.stream = null;
        }
        await this.openStream();
      }
      const startToken = this.streamToken;
      this.onPhase?.("model");
      this.tracker ??= await getTracker(this.mode);
      if (startToken !== this.streamToken || !this.streamAlive()) return;
      this.onPhase?.("ready");
    }
    this.warmup();
    this.running = true;
    this.scoring = false;
    this.lastVideoTime = -1;
    this.lastRvfcFrames = -1;
    this.useRaf = preferRaf;
    this.lastVideoFrameAt = this.lastInferAt = performance.now();
    this.lock.release();
    const st = loadStation();
    this.strictStation = st.stationMode || st.official;
    this.lock.zone = st.zone;
    this.startChain();
    this.watchdog ||= window.setInterval(this.check, CHECK_MS);
    this.qTimer ||= window.setInterval(this.sampleQuality, QUALITY_SAMPLE_MS);
  }

  private warmed = false;
  /** AI_WARMUP: chạy thử MỘT lần trên khung thật, đo thời gian (lần suy luận đầu thường chậm nhất) */
  private warmup(): void {
    if (this.warmed || !this.tracker || this.video.readyState < 2 || !this.video.videoWidth) return;
    this.warmed = true;
    const d = diag();
    d.phase("AI_WARMUP");
    const t0 = performance.now();
    let failed = false;
    try {
      sharedLastDetectTs = Math.round(Math.max(performance.now(), sharedLastDetectTs + 1));
      if (this.tracker.detectBodies) this.tracker.detectBodies(this.video, sharedLastDetectTs);
      else this.tracker.detectFists(this.video, sharedLastDetectTs);
    } catch (e) {
      failed = true;
      d.event("warmup_failed", { msg: String((e as Error)?.message ?? e).slice(0, 200) });
    }
    const firstMs = Math.round(performance.now() - t0);
    d.phase("PLAY_READY", { firstInferenceMs: firstMs, delegate: this.tracker.delegate });
    if (this.tracker.delegate === "GPU" && (failed || firstMs >= 1500)) {
      this.switchToCpu(failed ? "warmup_error" : "warmup_slow");
    }
  }

  /** Thông tin camera đang chạy (Diagnostics) */
  get info() {
    return streamInfo(this.stream);
  }

  get modelReady(): boolean {
    return !!this.tracker;
  }

  get modelSource(): string {
    return this.tracker?.source ?? "";
  }

  /** Có nhận biết được nhiều người không (chỉ chế độ Pose) */
  get multiPerson(): boolean {
    return !!this.tracker?.detectBodies;
  }

  /** Kiểm tra vùng chơi lúc bấm CHƠI NGAY: đúng một người? (không khoá) */
  checkPlayer(): StartCheck {
    if (!this.multiPerson) return { ok: true };
    return this.lock.check(this.bodies);
  }

  /** Khoá người chơi chính cho lượt mới — chỉ khi trong vùng chơi có ĐÚNG MỘT người */
  acquirePlayer(): StartCheck {
    if (!this.multiPerson) return { ok: true };
    return this.lock.lock(this.bodies, performance.now());
  }

  /** Nhân viên xác nhận khoá lại người chơi sau khi mất dấu lâu */
  relockPlayer(): StartCheck {
    if (!this.multiPerson) return { ok: true };
    const r = this.lock.relock(this.bodies, performance.now());
    if (r.ok) this.resetGate();
    return r;
  }

  private beginScoring(): void {
    this.detector.reset();
    latency.reset();
    this.scoring = true;
    this.lastProcessAt = 0;
    this.resetGate();
    const st = loadStation();
    this.strictStation = st.stationMode || st.official;
    this.lock.zone = st.zone;
  }

  private resetGate(): void {
    this.issueSince = this.handsMissingSince = this.okSince = -1;
    this.quality.reset();
    this.setBlock(null);
  }

  private setBlock(b: TrackBlock | null): void {
    const same = (b === null && this.block === null) || (b && this.block && b.reason === this.block.reason);
    this.block = b;
    if (!same) this.onTrack?.(b);
  }

  get trackBlock(): TrackBlock | null {
    return this.block;
  }

  /**
   * Cổng tính điểm, gọi mỗi khung đang tính điểm. issue: vấn đề người chơi ở khung này; handsSeen: số tay dùng được.
   * Một tay vẫn chơi được (tay kia bị che) — chỉ chặn khi KHÔNG còn tay nào.
   */
  private gate(issue: string | null, handsSeen: number, now: number): void {
    let want: TrackBlock | null = null;
    if (issue) {
      if (this.issueSince < 0) this.issueSince = now;
      this.handsMissingSince = -1;
      if (issue === "expired") want = { reason: "expired" };
      else if (now - this.issueSince >= PLAYER_HOLD_MS)
        want = { reason: issue === "missing" ? "no-player" : (issue as "many" | "ambiguous" | "left-zone") };
    } else {
      this.issueSince = -1;
      if (this.strictStation && handsSeen === 0) {
        if (this.handsMissingSince < 0) this.handsMissingSince = now;
        if (now - this.handsMissingSince >= HANDS_HOLD_MS) want = { reason: "no-hands" };
      } else this.handsMissingSince = -1;
    }
    if (!want && this.strictStation && this.quality.bad) want = { reason: "quality", issues: this.quality.last.issues };
    if (want) {
      this.okSince = -1;
      this.setBlock(want);
    } else if (this.block) {
      if (this.okSince < 0) this.okSince = now;
      if (now - this.okSince >= CLEAR_MS) this.setBlock(null);
    }
  }

  /** Lấy mẫu chất lượng hình 2 lần/giây trên ảnh 160×90 — tách khỏi đường xử lý cú đấm */
  private sampleQuality = (): void => {
    const v = this.video;
    // chơi web thường đang trong ván: bỏ qua getImageData để tránh ép GPU→CPU readback giữa luồng render & MediaPipe
    if (!this.running || v.readyState < 2 || document.hidden || (!this.strictStation && this.scoring)) return;
    try {
      const w = 160;
      const h = 90;
      this.qCanvas ??= Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = this.qCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      const st = frameStats(toGray(ctx.getImageData(0, 0, w, h).data, w, h), w, h);
      this.lastStats = st;
      this.quality.push(judgeQuality(st, loadStation().baseline), performance.now());
    } catch {
      /* khung chưa sẵn sàng */
    }
  };

  /** Tắt hẳn camera (đổi camera / chuyển sang chơi bằng chuột). Model AI được giữ lại cho lần sau. */
  /** camera còn đang phát hình không (để hiện đèn báo "camera đang bật") */
  streamLive(): boolean {
    return this.streamAlive();
  }

  /** Tắt camera (đèn camera tắt) nhưng GIỮ mô hình AI đã tải — lần chơi sau chỉ mở lại camera, không tải lại model */
  releaseStream(): void {
    this.stop();
    this.streamToken++;
    window.clearInterval(this.qTimer);
    this.qTimer = 0;
    this.video.pause();
    this.video.srcObject = null;
    stopCamera(this.stream);
    this.stream = null;
  }

  dispose(): void {
    this.stop();
    this.streamToken++;
    window.clearInterval(this.qTimer);
    this.qTimer = 0;
    this.video.pause();
    this.video.srcObject = null;
    stopCamera(this.stream);
    this.stream = null;
    this.tracker = null;
  }

  /**
   * Bật lại camera sau khi trang bị ẩn (chuyển app, mở Messenger để chia sẻ, khoá màn hình...) hoặc khi bộ khôi phục
   * yêu cầu. MỘT tiến trình tại một thời điểm (khoá `reviving`); chỉ mở lại camera khi track đã kết thúc hoặc khi được
   * yêu cầu rõ (sự cố CAMERA_INTERRUPTED đã xác định). Track còn "live" thì chỉ play() lại — không tạo stream trùng.
   */
  revive(reason: string, forceReopen = false): Promise<void> {
    if (!this.running) return Promise.resolve();
    this.reviving ??= (async () => {
      const d = diag();
      const alive = this.streamAlive();
      const reopen = !alive || forceReopen;
      try {
        breadcrumb(`camera revive (${reason}) track=${alive ? "live" : "ended"} paused=${this.video.paused} reopen=${reopen}`);
        d.event("camera_revive", { reason, track: alive ? "live" : "ended", paused: this.video.paused, reopen, state: this.state, opens: d.counts.cameraOpens });
        if (reopen) {
          // dừng ngay vòng tick cũ TRƯỚC khi gỡ stream — không để rAF/rVFC đọc <video> đang chuyển giao lên WebGL texture
          this.chain++;
          this.rvfcWaitSince = 0;
          if (reason !== "manual" && reason !== "start") {
            if (this.planner.failed || (!reason.startsWith("interrupted#") && !this.planner.noteExternalReopen(performance.now()))) {
              this.setState("RECOVERY_FAILED");
              this.emitHealth("failed");
              return;
            }
          }
          // giải phóng ĐÚNG tài nguyên cũ trước khi xin camera mới (không giữ hai stream cùng lúc)
          this.video.pause();
          this.video.srcObject = null;
          stopCamera(this.stream);
          this.stream = null;
          this.lastVideoTime = -1;
          this.lastRvfcFrames = -1;
          const tok = this.streamToken;
          if (reason !== "manual" && reason !== "start") {
            const remGrace = ENDED_GRACE_MS - (performance.now() - this.endedAt);
            if (remGrace > 0) {
              await new Promise((r) => setTimeout(r, remGrace));
              if (!this.running || tok !== this.streamToken) return;
            }
          }
          // KHÔNG xin camera khi trang đang ẩn / vừa hiện lại (hộp xin quyền native của Zalo, chuyển app...):
          // chờ trang hiện ổn định; thoát game / đổi camera trong lúc chờ thì huỷ, không bật camera nữa
          if (!visibleStable()) {
            d.event("camera_revive_wait_visible", { reason, vis: document.visibilityState });
            if (!(await waitVisibleStable(() => !this.running || tok !== this.streamToken))) return;
          }
          await this.openStream();
        } else if (this.video.paused) {
          await this.video.play();
        }
        if (!this.running) return;
        // thời gian ân hạn: chờ khung mới trước khi kết luận lại
        const now = performance.now();
        this.lastVideoFrameAt = Math.max(this.lastVideoFrameAt, now);
        this.lastInferAt = Math.max(this.lastInferAt, now);
        this.startChain();
      } catch (e) {
        logError(e, "warn", { where: "CameraInput.revive", reason });
        const msg = String((e as Error)?.message ?? e);
        d.event("camera_revive_failed", { reason, name: (e as Error)?.name, msg: msg.slice(0, 200) });
        // người dùng từ chối quyền camera → dừng tự hỏi lại liên tục, chuyển sang nút "Kết nối lại camera"
        if ((e as DOMException)?.name === "NotAllowedError" || msg === t("cam.denied")) {
          this.planner.failed = true;
          this.setState("RECOVERY_FAILED");
          this.emitHealth("failed");
        }
      } finally {
        this.reviving = null;
      }
    })();
    return this.reviving;
  }

  /** Người dùng bấm "Kết nối lại camera" sau RECOVERY_FAILED: một vòng thử mới (vẫn có giới hạn) */
  reconnect(): Promise<void> {
    this.planner.manual();
    diag().event("camera_reconnect_manual", { state: this.state });
    this.setState("RECOVERING");
    return this.revive("manual", true).then(() => this.check());
  }

  private async openStream(): Promise<void> {
    const token = ++this.streamToken;
    const s = await openCamera(this.video, this.deviceId);
    if (token !== this.streamToken) {
      // phiên đã bị huỷ (tắt camera / đổi camera) trong lúc chờ quyền → bỏ stream vừa mở, không gắn vào game
      stopCamera(s);
      if (this.video.srcObject === s) this.video.srcObject = null;
      diag().event("camera_open_stale", { token });
      throw Object.assign(new Error("camera session superseded"), { name: "AbortError" });
    }
    this.stream = s;
    this.mutedSince = -1;
    for (const t of s.getVideoTracks()) {
      t.addEventListener("ended", () => {
        if (token !== this.streamToken) return;
        breadcrumb("camera track ended");
        this.endedAt = performance.now();
        // dừng ngay chuỗi tick hiện tại để rAF/rVFC không đọc <video> vừa mất track, và xoá rvfcWaitSince tránh nhận nhầm rvfc_fallback_raf
        this.chain++;
        this.rvfcWaitSince = 0;
        diag().event("camera_track_ended", {
          label: t.label.slice(0, 40),
          vis: document.visibilityState,
          focus: document.hasFocus(),
          paused: this.paused,
        });
        // Camera chắc chắn đã mất: báo game DỪNG NGAY (đồng hồ, điểm, âm thanh) kể cả khi trang đang ẩn / ván đang
        // tạm dừng. Trước đây check() bỏ qua khi ẩn/tạm dừng → có lúc ván vẫn chạy (có tiếng) trên màn camera đen.
        if (this.running) {
          this.setState("CAMERA_INTERRUPTED");
          this.faultClearSince = -1;
          this.emitHealth(this.planner.failed ? "failed" : "stalled");
        }
        this.check();
      });
      t.addEventListener("mute", () => {
        if (token !== this.streamToken) return;
        breadcrumb("camera track muted");
        this.mutedSince = performance.now();
        diag().event("camera_track_muted", {});
      });
      t.addEventListener("unmute", () => {
        if (token !== this.streamToken) return;
        this.mutedSince = -1;
        diag().event("camera_track_unmuted", {});
      });
    }
    breadcrumb("camera opened");
  }

  private streamAlive(): boolean {
    return !!this.stream?.getVideoTracks().some((t) => t.readyState === "live");
  }

  /** Chuỗi xử lý khung DUY NHẤT: chuỗi mới tăng số, chuỗi cũ tự dừng ở lần gọi kế tiếp */
  private startChain(): void {
    const id = ++this.chain;
    // ân hạn cho chuỗi mới: chưa xử lý khung nào không có nghĩa là AI chậm
    this.lastInferStart = 0;
    this.lastInferAt = Math.max(this.lastInferAt, performance.now());
    // hẹn sang khung kế tiếp thay vì chạy đồng bộ ngay trong setInterval(check) (tránh block luồng chính)
    requestAnimationFrame(() => this.tick(id));
  }

  private setState(next: CameraState): void {
    if (next === this.state) return;
    const prev = this.state;
    this.state = next;
    const v = this.video;
    const track = this.stream?.getVideoTracks()[0];
    diag().event("camera_state", {
      from: prev,
      to: next,
      videoIdleMs: Math.round(performance.now() - this.lastVideoFrameAt),
      aiIdleMs: Math.round(performance.now() - this.lastInferAt),
      track: track?.readyState ?? "none",
      muted: track?.muted,
      paused: v.paused,
      readyState: v.readyState,
      delegate: this.delegate,
      scoring: this.scoring,
      plays: this.planner.plays,
      reopens: this.planner.reopens,
    });
    this.onState?.(next);
  }

  private emitHealth(h: CameraHealth): void {
    if (h === this.health) return;
    this.health = h;
    this.onHealth?.(h);
  }

  get cameraState(): CameraState {
    return this.state;
  }

  /**
   * KIỂM TRA TÌNH TRẠNG (mỗi 0,5 s + khi track ended): phân loại bằng NHIỀU tín hiệu — track.readyState, mute,
   * video.currentTime / rVFC (khung camera) và thời điểm AI xử lý xong (khung AI) — rồi quyết định MỘT hành động.
   */
  private check = (): void => {
    if (!this.running) return;
    const now = performance.now();
    const v = this.video;
    if (document.visibilityState !== "visible" || this.paused) {
      // trang ẩn hoặc ván đang Tạm dừng: không tính là sự cố AI/camera; khi chơi tiếp có thời gian ân hạn
      this.lastVideoFrameAt = this.lastInferAt = now;
      return;
    }
    // khung camera theo currentTime (vẫn đúng khi rVFC không gọi hoặc AI đang chiếm luồng chính)
    if (v.currentTime !== this.lastCurTime) {
      this.lastCurTime = v.currentTime;
      if (v.readyState >= 2 && !v.paused) this.lastVideoFrameAt = now;
    }
    // WebView / iOS / Windows đôi khi tự tạm dừng <video> dù track vẫn "live" → chủ động phát lại ngay, không chờ 2,5 s FRAME_STALLED
    if (v.paused && this.streamAlive() && !this.reviving) {
      void v.play().catch(() => {});
    }
    const tr = this.stream?.getVideoTracks()[0];
    const sig = {
      now,
      // chỉ cho phép hành động khôi phục khi trang đã hiện ỔN ĐỊNH và đã qua ân hạn sau khi track bị ngắt
      visible: visibleStable() && now - this.endedAt >= ENDED_GRACE_MS,
      // đang chạy mà không còn stream (lần mở lại vừa thất bại) = camera bị ngắt, KHÔNG phải "đang khởi tạo"
      // (nếu coi là khởi tạo thì bộ khôi phục dừng và game có thể chạy tiếp khi không có camera)
      track: (!tr ? (this.reviving ? "none" : "ended") : tr.readyState === "live" ? "live" : "ended") as "live" | "ended" | "none",
      mutedSince: tr?.muted ? (this.mutedSince >= 0 ? this.mutedSince : (this.mutedSince = now)) : -1,
      lastVideoFrameAt: this.lastVideoFrameAt,
      lastInferAt: this.lastInferAt,
      modelBusy: this.switchingCpu || !this.tracker,
    };
    if (!tr?.muted) this.mutedSince = -1;
    let state = classify(sig);
    if (this.planner.failed && CAMERA_FAULT.has(state)) state = "RECOVERY_FAILED";
    else if (this.reviving && CAMERA_FAULT.has(state)) state = "RECOVERING";
    this.setState(state);

    // --- báo cho game ---
    this.planner.observe(state, now);
    if (CAMERA_FAULT.has(state) || (this.reviving && state === "INITIALIZING")) {
      this.faultClearSince = -1;
      this.emitHealth(state === "RECOVERY_FAILED" ? "failed" : "stalled");
    } else if (this.health === "stalled" || this.health === "failed") {
      // hết sự cố camera: cần có hình liên tục một lúc mới cho chơi tiếp (không nhấp nháy dừng/chạy);
      // KHÔNG gọi planner.reset() ở đây — bộ đếm mở lại chỉ được xóa sau khi TRACKING ổn định ≥ 15 s (trong planner.observe)
      if (this.faultClearSince < 0) this.faultClearSince = now;
      if (now - this.faultClearSince >= CLEAR_FAULT_MS) {
        this.emitHealth(this.scoring && AI_HOLD.has(state) ? "ai-slow" : "ok");
      }
    } else {
      this.emitHealth(this.scoring && AI_HOLD.has(state) ? "ai-slow" : "ok");
    }

    // --- rVFC bị trình duyệt tạm ngưng (vd video bị tối ưu nền) trong khi video VẪN ĐANG TRACKING bình thường → chuyển sang rAF ---
    // (không xét khi camera vừa ngắt / đang dừng / đang mở lại — tránh nhận nhầm track ended thành rVFC treo như log Zalo iOS)
    if (state !== "TRACKING" || !this.streamAlive() || v.paused || this.reviving) {
      this.rvfcWaitSince = 0;
    } else if (!this.useRaf && this.rvfcWaitSince > 0 && now - this.rvfcWaitSince >= 600 && now - this.lastVideoFrameAt < HEALTH.FRESH_MS && !this.switchingCpu && this.tracker) {
      const waitMs = Math.round(now - this.rvfcWaitSince);
      this.useRaf = true;
      preferRaf = true;
      this.rvfcWaitSince = 0;
      diag().event("rvfc_fallback_raf", { waitMs });
      this.startChain();
    }

    // --- AI không chạy trong khi camera vẫn có hình: chuyển CPU nếu GPU chậm, hoặc khởi động lại chuỗi xử lý ---
    if (state === "INFERENCE_SLOW") {
      if (this.slowSince < 0) this.slowSince = now;
      if (now - this.slowSince >= 1500 && this.tracker?.delegate === "GPU" && !this.switchingCpu) {
        this.switchToCpu("inference_slow");
      } else if (now - this.slowSince >= 3000 && now - this.lastChainRestart >= 3000) {
        this.lastChainRestart = now;
        diag().event("ai_loop_restart", { aiIdleMs: Math.round(now - this.lastInferAt), delegate: this.delegate });
        this.startChain();
      }
    } else this.slowSince = -1;

    // --- khôi phục camera: một hành động, có giãn cách, có giới hạn, không chạy chồng ---
    if (this.reviving) return;
    const act = this.planner.decide(state, sig);
    if (act.kind === "play") void this.revive("frame-stalled", false);
    else if (act.kind === "reopen") {
      const err = new Error("Camera không có khung hình mới");
      err.name = "CameraInterrupted";
      logError(err, "warn", {
        where: "CameraInput.check",
        attempt: act.attempt,
        videoIdleMs: Math.round(now - this.lastVideoFrameAt),
        trackState: sig.track,
        trackMuted: tr?.muted,
        videoPaused: v.paused,
        videoReadyState: v.readyState,
        delegate: this.delegate,
      });
      void this.revive(`interrupted#${act.attempt}`, true);
    } else if (act.kind === "fail") {
      diag().event("camera_recovery_failed", { reopens: this.planner.reopens });
      this.setState("RECOVERY_FAILED");
      this.emitHealth("failed");
    }
  };

  /**
   * LATEST FRAME PROCESSING (Phần 54.4): requestVideoFrameCallback gọi một lần cho mỗi khung camera.
   * AI chạy đồng bộ ngay trong callback, nên khi AI chậm hơn camera, trình duyệt chỉ gọi lại với khung
   * MỚI NHẤT — các khung ở giữa bị bỏ, không bao giờ có hàng đợi, độ trễ không tăng dần theo thời gian.
   * Cùng một khung không bao giờ xử lý hai lần (so currentTime / mediaTime).
   */
  private tick = (id: number, now?: number, meta?: VideoFrameMeta) => {
    if (!this.running || id !== this.chain) return;
    this.rvfcWaitSince = 0;
    const v = this.video;
    try {
      const mediaTime = meta?.mediaTime ?? v.currentTime;
      const fresh = isFreshFrame({
        readyState: v.readyState,
        videoWidth: v.videoWidth,
        paused: v.paused,
        currentTime: v.currentTime,
        streamAlive: this.streamAlive(),
        lastVideoTime: this.lastVideoTime,
        lastRvfcFrames: this.lastRvfcFrames,
        meta,
      });
      // khung CAMERA mới — ghi nhận kể cả khi AI chưa sẵn sàng (không đánh đồng "AI chưa chạy" với "camera mất")
      if (fresh) this.lastVideoFrameAt = performance.now();
      if (this.paused) {
        this.lastInferAt = performance.now();
      } else if (fresh && this.tracker && !this.switchingCpu) {
        this.lastVideoTime = mediaTime;
        if (meta) this.lastRvfcFrames = meta.presentedFrames;
        const t = performance.now();
        // Giới hạn chu kỳ suy luận AI thích ứng + BẮT BUỘC chừa khoảng nghỉ ≥ 1 nhịp vsync sau khi suy luận xong
        // để tránh gl.readPixels() nghẽn luồng chính / GPU Process (đặc biệt trên macOS Chrome / iPhone nóng máy).
        const isMobile = env.ios || env.android;
        const baseGap = isMobile ? 55 : 40;
        const restGap = Math.max(isMobile ? 22 : 16, this.lastInferDur * (isMobile ? 0.65 : 0.55));
        if (t - this.lastInferStart >= baseGap && t - this.lastInferAt >= restGap) {
          this.lastInferStart = t;
          if (meta) {
            latency.framesPresented(meta.presentedFrames, t);
            if (this.lastPresented && meta.presentedFrames - this.lastPresented > 1) latency.skipped += meta.presentedFrames - this.lastPresented - 1;
            this.lastPresented = meta.presentedFrames;
          }
          // Thời điểm camera CHỤP khung này (nếu trình duyệt cho biết) — dùng làm mốc thời gian của cú đấm,
          // để độ tuổi kết quả AI và độ trễ đo được là thật, không phải lúc xử lý xong.
          const safeNow = typeof now === "number" && Math.abs(t - now) < 1000 ? now : t;
          const capture = meta?.captureTime && meta.captureTime <= t && t - meta.captureTime < 1000 ? meta.captureTime : safeNow;
          latency.frameAge.push(t - capture);
          this.process(capture);
          const inf = performance.now() - t;
          this.lastInferDur = inf;
          this.lastInferAt = performance.now();
          const slowLim = isMobile ? 500 : SLOW_FRAME_MS;
          if (inf >= slowLim) {
            diag().event("inference_slow_frame", { ms: Math.round(inf), delegate: this.delegate, scoring: this.scoring });
            if (this.tracker?.delegate === "GPU" && !this.switchingCpu && ++this.slowFrames >= 2) {
              this.switchToCpu("slow_frames");
            }
          } else {
            this.slowFrames = 0;
          }
          // GPU chậm kéo dài (macOS/Windows Chrome nghẽn gl.readPixels với Canvas2D hoặc iOS nóng máy) → tự chuyển CPU (WASM SIMD)
          if (this.tracker?.delegate === "GPU" && !this.switchingCpu) {
            const desktopSimd = !isMobile && getCaps().wasmSimd;
            const warmLim = isMobile ? 120 : desktopSimd ? 65 : 120;
            if (inf >= warmLim) {
              this.warmGpuFrames += inf >= (isMobile ? 240 : 140) ? 3 : 1;
              if (this.warmGpuFrames >= 8) {
                diag().event("inference_thermal_switch", { ms: Math.round(inf), delegate: this.delegate, mobile: isMobile, lim: warmLim });
                this.switchToCpu("thermal_gpu");
              }
            } else if (inf < warmLim * 0.75) {
              this.warmGpuFrames = Math.max(0, this.warmGpuFrames - 1);
            }
          }
          latency.inference.push(inf);
          if (this.scoring) perfManager.inference(inf);
          latency.frameProcessed(t);
          this.detectErrors = 0;
        }
      }
    } catch (e) {
      this.onDetectError(e);
    }
    // Luôn hẹn khung tiếp theo, kể cả khi vừa lỗi — không thì nhận diện tay chết hẳn.
    const rvfc = !this.useRaf
      ? (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (n: number, m: VideoFrameMeta) => void) => void }).requestVideoFrameCallback
      : undefined;
    if (rvfc) {
      this.rvfcWaitSince = performance.now();
      rvfc.call(v, (n, m) => this.tick(id, n, m));
    } else requestAnimationFrame(() => this.tick(id));
  };
  private lastPresented = 0;

  private onDetectError(e: unknown): void {
    this.detectErrors++;
    logError(e, "error", { where: "CameraInput.detect", delegate: this.delegate, count: this.detectErrors });
    if (this.detectErrors < MAX_DETECT_ERRORS) return;
    this.switchToCpu("detect_errors");
  }

  private switchToCpu(reason: string): void {
    if (this.switchingCpu || this.tracker?.delegate === "CPU") return;
    // GPU lỗi hoặc quá chậm → tạo lại bằng CPU (WASM SIMD)
    this.switchingCpu = true;
    this.slowFrames = 0;
    breadcrumb(`switching hand tracker to CPU (${reason})`);
    void (async () => {
      try {
        const { createTracker, withTimeout, MODEL_TIMEOUT_MS } = await import("./handTracker");
        diag().event("ai_switch_cpu", { reason, errors: this.detectErrors });
        // xoá khỏi bộ nhớ đệm dùng chung TRƯỚC khi đóng GPU tracker (tránh ván sau lấy phải tracker đã đóng)
        sharedTrackers.delete(this.mode);
        // giải phóng mô hình GPU TRƯỚC khi tạo mô hình CPU — không giữ hai backend cùng lúc
        this.tracker?.close();
        this.tracker = null;
        diag().counts.modelsClosed++;
        const numPoses = this.strictStation ? 3 : 1;
        const next = await withTimeout(createTracker(this.mode, true, numPoses), MODEL_TIMEOUT_MS, t("cam.modelSlow"));
        diag().counts.modelsCreated++;
        this.tracker = next;
        sharedTrackers.set(this.mode, Promise.resolve(next));
        this.detectErrors = 0;
        this.lastInferAt = performance.now();
      } catch (err) {
        logError(err, "error", { where: "CameraInput.switchCpu", reason });
      } finally {
        this.switchingCpu = false;
        if (this.running && this.tracker) this.startChain();
      }
    })();
  }

  /** frameTime: thời điểm camera chụp khung (ms, cùng gốc performance.now) */
  private process(frameTime: number): void {
    // chế độ chờ: chỉ cần biết ai đang ở vùng chơi → xử lý 1/3 số khung, tiết kiệm pin / nhiệt
    if (!this.scoring && this.frameCount++ % 3 !== 0) return;
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    // MediaPipe cần mốc thời gian tăng dần nghiêm ngặt (số nguyên ms, dùng chung cho model dùng lại)
    const ts = Math.round(Math.max(performance.now(), sharedLastDetectTs + 1));
    sharedLastDetectTs = ts;
    // nắm tay đã lật gương (x như người chơi thấy)
    let fists: { side: "left" | "right"; x: number; y: number; size: number }[] = [];
    const tr = this.tracker!;
    if (tr.detectBodies) {
      const bodies = tr.detectBodies(this.video, ts);
      this.bodies = bodies;
      if (this.scoring) {
        if (this.lastProcessAt > 0 && frameTime - this.lastProcessAt > 1000) {
          this.lock.shiftTime(frameTime - this.lastProcessAt);
        }
        this.lastProcessAt = frameTime;
      }
      if (this.scoring && this.lock.state === "idle") {
        // chưa khoá (vào ván không qua bước CHƠI NGAY): tự khoá khi trong vùng có đúng một người
        const r = this.lock.lock(bodies, frameTime);
        if (!r.ok) this.gate(r.reason === "many" ? "many" : "missing", 0, frameTime);
      }
      if (this.scoring && this.lock.state !== "idle") {
        // CHỈ tay của người chơi đã khoá; khung mơ hồ / mất người → không có tay → không có cú đấm
        let f = this.lock.update(bodies, frameTime);
        if (f.issue === "expired") {
          if (!this.strictStation && this.lock.relock(bodies, frameTime).ok) {
            f = this.lock.update(bodies, frameTime);
          }
        }
        fists = f.fists;
        const ex = f.body?.extra;
        if (ex && ex.nose.v > 0.5) {
          const ears = ex.earL.v > 0.3 && ex.earR.v > 0.3 ? Math.hypot(ex.earL.x - ex.earR.x, ex.earL.y - ex.earR.y) : 0;
          const sh = f.body ? Math.hypot(f.body.shoulderL.x - f.body.shoulderR.x, f.body.shoulderL.y - f.body.shoulderR.y) * 0.45 : 0;
          const width = ears > 0.01 ? ears : sh;
          this.head = width > 0.01 ? { x: ex.nose.x, y: ex.nose.y, r: width * 0.62, v: ex.nose.v } : null;
        } else this.head = null;
        this.gate(f.issue, fists.length, frameTime);
      }
    } else {
      // chế độ tay trần (Hand Landmarker): không gắn được tay với người → không phân biệt người xem
      fists = tr.detectFists(this.video, ts).map((f) => ({ side: f.side, x: 1 - f.x, y: f.y, size: f.size }));
      if (this.scoring) this.gate(null, fists.length, frameTime);
    }
    if (!this.scoring) {
      this.head = null;
      this.hands = [];
      return;
    }
    const next: HandPoint[] = [];
    const toScreen = (nx: number, ny: number) => ({
      x: clamp01((nx - REGION.x0) / (REGION.x1 - REGION.x0)),
      y: clamp01((ny - REGION.y0) / (REGION.y1 - REGION.y0)),
    });
    // camera / AI chưa ổn (đang khôi phục) → không phát cú đấm, không cộng điểm
    const blocked = this.block !== null || this.health !== "ok";
    fists.forEach((f, i) => {
      const p = toScreen(f.x, f.y);
      const hand = f.side;
      const key = `${hand}${fists.filter((o, j) => j < i && o.side === hand).length}`;
      const prev = this.hands.find((q) => q.hand === hand);
      const point: HandPoint = { x: p.x * W, y: p.y * H, size: f.size * W * 1.4, hand, lastPunch: prev?.lastPunch ?? 0 };
      // Không làm mượt toạ độ (làm mượt = trễ); lọc nhiễu nằm ở bộ nhận diện cú đấm (cần vận tốc + thu tay)
      const hit = this.detector.push(key, { t: frameTime, x: p.x, y: p.y, size: f.size });
      // đang bị chặn (hình kém / không chắc người chơi): vẫn theo dõi để nối quỹ đạo, nhưng KHÔNG phát cú đấm
      if (hit && !blocked) {
        point.lastPunch = frameTime;
        this.cb?.({
          id: nextPunchId(),
          x: point.x,
          y: point.y,
          fromX: hit.from ? hit.from.x * W : undefined,
          fromY: hit.from ? hit.from.y * H : undefined,
          time: frameTime,
          strength: hit.strength,
          hand,
          source: "camera",
        });
      }
      next.push(point);
    });

    this.detector.prune(frameTime);
    this.hands = next;
  }
}

interface VideoFrameMeta {
  presentedFrames: number;
  mediaTime: number;
  captureTime?: number;
  expectedDisplayTime?: number;
}
