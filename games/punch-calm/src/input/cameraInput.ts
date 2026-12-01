import { t } from "../i18n";
import type { InputSource } from "./InputSource";
import type { HandPoint, PunchEvent } from "../types";
import type { Sensitivity } from "../config";
import { openCamera, stopCamera, streamInfo } from "./camera";
import type { FistTracker, TrackingMode } from "./handTracker";
import { latency } from "./latency";
import { PunchDetector } from "./punchDetector";
import { nextPunchId } from "./punchId";
import { breadcrumb, logError } from "../telemetry/errorLog";
import { PlayerLock, type Body, type StartCheck } from "./playerLock";
import { QualityGate, frameStats, judgeQuality, toGray, type FrameStats, type QualityVerdict } from "./quality";
import { loadStation } from "./station";
import { IS_IOS } from "../render/quality";

/** Trên iPhone/iPad: tối đa ~20 fps suy luận AI (~50 ms/lần) để tránh nghẽn main thread khi chạy CPU */
const IOS_MIN_DETECT_MS = 50;
const QUALITY_SAMPLE_MS = IS_IOS ? 2000 : 500;

/**
 * Lý do KHÔNG được tính điểm lúc này (cổng tính điểm). Game tạm dừng đồng hồ + khoá điểm khi khác null.
 * Nguyên tắc: không đủ điều kiện thì dừng, không đoán.
 */
export type TrackBlock =
  | { reason: "no-player" | "many" | "ambiguous" | "left-zone" | "expired" | "no-hands" }
  | { reason: "quality"; issues: QualityVerdict["issues"] };

/** Mất người chơi / mơ hồ liên tục chừng này mới chặn (một vài khung lỗi không dừng ván) */
const PLAYER_HOLD_MS = 500;
/** Có người chơi nhưng không thấy tay nào liên tục chừng này → chặn */
const HANDS_HOLD_MS = 1500;
/** Đủ điều kiện liên tục chừng này mới bỏ chặn */
const CLEAR_MS = 300;

/** Vùng giữa khung hình được dãn ra cả màn hình, để không phải với tay ra tận mép. */
const REGION = { x0: 0.12, x1: 0.88, y0: 0.08, y1: 0.85 };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Không có khung hình mới trong chừng này (ms) khi trang đang hiện → coi như camera đứng, tự bật lại */
const STALL_MS = 3000;
/** Số lần nhận diện lỗi liên tiếp trước khi chuyển MediaPipe sang CPU */
const MAX_DETECT_ERRORS = 3;
/** Sau khi bị đứng, cần chừng này khung hình liên tiếp mới coi là camera đã ổn lại */
const RECOVER_FRAMES = 15;
/** Số lần tự khôi phục tối đa trong một lần đứng — quá thì báo lỗi, không thử vô hạn */
const MAX_REVIVES = 5;

/**
 * Model AI dùng chung cho cả phiên: đổi camera, chơi lại, chuyển người chơi đều KHÔNG tải lại model.
 * Chỉ tạo lại khi GPU hỏng (chuyển sang CPU).
 */
const sharedTrackers = new Map<TrackingMode, Promise<FistTracker>>();
async function getTracker(mode: TrackingMode): Promise<FistTracker> {
  let p = sharedTrackers.get(mode);
  if (!p) {
    p = (async () => {
      const { createTracker, withTimeout, MODEL_TIMEOUT_MS } = await import("./handTracker");
      return withTimeout(
        createTracker(mode),
        MODEL_TIMEOUT_MS,
        t("cam.modelSlow"),
      );
    })();
    sharedTrackers.set(mode, p);
    // lỗi thì lần sau bấm thử lại sẽ tải từ đầu
    p.catch(() => sharedTrackers.delete(mode));
  }
  return p;
}

export type CameraPhase = "permission" | "model" | "ready";
export type CameraHealth = "ok" | "stalled" | "failed";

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
  /** Thời điểm truyền cho MediaPipe — phải tăng dần nghiêm ngặt */
  private lastDetectTs = 0;
  private stream: MediaStream | null = null;
  private running = false;
  private lastVideoTime = -1;
  /** Mỗi chuỗi tick có một số; bắt đầu chuỗi mới thì chuỗi cũ tự dừng (tránh chạy 2 chuỗi song song) */
  private chain = 0;
  private lastFrameAt = 0;
  private detectErrors = 0;
  private switchingCpu = false;
  private reviving: Promise<void> | null = null;
  private watchdog = 0;
  private stalled = false;
  private goodFrames = 0;
  private revives = 0;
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
    private readonly deviceId?: string,
    /** "pose" (mặc định, chạy được khi đeo găng) hoặc "hand" (tay trần, theo khớp ngón) */
    readonly mode: TrackingMode = "pose",
  ) {}

  set sensitivity(s: Sensitivity) {
    this.detector.sensitivity = s;
  }

  get delegate(): string {
    return this.tracker?.delegate ?? "";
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
      this.onPhase?.("permission");
      await this.openStream();
    }
    if (!this.tracker) {
      this.onPhase?.("model");
      this.tracker = await trackerP;
      breadcrumb(`hand tracker ready (${this.tracker.delegate}/${this.tracker.source})`);
    }
    this.onPhase?.("ready");
    this.running = true;
    this.stalled = false;
    this.revives = 0;
    this.beginScoring();
    this.startChain();
    this.watchdog ||= window.setInterval(this.checkStall, 1000);
    this.qTimer ||= window.setInterval(this.sampleQuality, QUALITY_SAMPLE_MS);
  }

  stop(): void {
    this.running = false;
    this.scoring = false;
    this.chain++;
    this.hands = [];
    window.clearInterval(this.watchdog);
    this.watchdog = 0;
    this.lock.release(); // hết lượt: xoá dữ liệu theo dõi của người chơi cũ
  }

  /**
   * CHẾ ĐỘ CHỜ (trạm mini game): camera + AI vẫn chạy nhẹ (1/3 số khung, không phát cú đấm) để biết có người
   * trong vùng chơi, sẵn sàng bắt đầu ngay. Không tắt camera, không tải lại model giữa các lượt.
   */
  async standby(): Promise<void> {
    if (!this.tracker || !this.stream || !this.streamAlive()) {
      this.onPhase?.("permission");
      if (!this.stream || !this.streamAlive()) await this.openStream();
      this.onPhase?.("model");
      this.tracker ??= await getTracker(this.mode);
      this.onPhase?.("ready");
    }
    this.running = true;
    this.scoring = false;
    this.lock.release();
    this.lock.zone = loadStation().zone;
    this.startChain();
    this.watchdog ||= window.setInterval(this.checkStall, 1000);
    this.qTimer ||= window.setInterval(this.sampleQuality, QUALITY_SAMPLE_MS);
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
    this.resetGate();
    this.lock.zone = loadStation().zone;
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
      if (handsSeen === 0) {
        if (this.handsMissingSince < 0) this.handsMissingSince = now;
        if (now - this.handsMissingSince >= HANDS_HOLD_MS) want = { reason: "no-hands" };
      } else this.handsMissingSince = -1;
    }
    if (!want && this.quality.bad) want = { reason: "quality", issues: this.quality.last.issues };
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
    if (!this.running || v.readyState < 2 || document.hidden) return;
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
    window.clearInterval(this.qTimer);
    this.qTimer = 0;
    stopCamera(this.stream);
    this.stream = null;
    this.video.srcObject = null;
  }

  dispose(): void {
    this.stop();
    window.clearInterval(this.qTimer);
    this.qTimer = 0;
    stopCamera(this.stream);
    this.stream = null;
    this.video.srcObject = null;
    this.tracker = null;
  }

  /**
   * Bật lại camera sau khi trang bị ẩn (chuyển app, mở Messenger để chia sẻ, khoá màn hình...).
   * iOS/Android thường dừng video hoặc kết thúc luôn track camera khi trang ở nền.
   */
  revive(reason: string, forceReopen = false): Promise<void> {
    if (!this.running) return Promise.resolve();
    this.reviving ??= (async () => {
      try {
        const alive = this.streamAlive();
        breadcrumb(`camera revive (${reason}) track=${alive ? "live" : "ended"} paused=${this.video.paused} force=${forceReopen}`);
        // Track báo "live" nhưng không có khung hình mới (hay gặp với webcam USB / Continuity Camera):
        // không tin readyState, mở lại stream.
        if (!alive || forceReopen) {
          stopCamera(this.stream);
          this.stream = null;
          await this.openStream();
        } else if (this.video.paused) {
          await this.video.play();
        }
        this.lastFrameAt = performance.now();
        this.startChain();
      } catch (e) {
        logError(e, "warn", { where: "CameraInput.revive", reason });
      } finally {
        this.reviving = null;
      }
    })();
    return this.reviving;
  }

  private async openStream(): Promise<void> {
    this.stream = await openCamera(this.video, this.deviceId);
    for (const t of this.stream.getVideoTracks()) {
      t.addEventListener("ended", () => breadcrumb("camera track ended"));
      t.addEventListener("mute", () => breadcrumb("camera track muted"));
    }
    breadcrumb("camera opened");
  }

  private streamAlive(): boolean {
    return !!this.stream?.getVideoTracks().some((t) => t.readyState === "live");
  }

  private startChain(): void {
    const id = ++this.chain;
    this.lastFrameAt = performance.now();
    this.tick(id);
  }

  private checkStall = () => {
    if (!this.running || this.reviving || document.visibilityState !== "visible") return;
    const idle = performance.now() - this.lastFrameAt;
    if (idle < STALL_MS) return;
    if (!this.stalled) {
      this.stalled = true;
      this.goodFrames = 0;
      this.onHealth?.("stalled");
    }
    if (this.revives >= MAX_REVIVES) {
      this.onHealth?.("failed");
      return;
    }
    this.revives++;
    const track = this.stream?.getVideoTracks()[0];
    const err = new Error("Camera không có khung hình mới");
    err.name = "CameraStall";
    logError(err, "warn", {
      where: "CameraInput.watchdog",
      idleMs: Math.round(idle),
      revives: this.revives,
      videoPaused: this.video.paused,
      videoReadyState: this.video.readyState,
      trackState: track?.readyState ?? "none",
      trackMuted: track?.muted,
      delegate: this.delegate,
    });
    // lần đầu thử play lại; từ lần hai mở lại hẳn stream
    void this.revive("watchdog", this.revives >= 2);
  };

  /** Có khung hình mới: nếu đang đứng thì đếm đủ khung liên tiếp mới báo đã ổn */
  private frameArrived(): void {
    if (!this.stalled) return;
    if (++this.goodFrames >= RECOVER_FRAMES) {
      this.stalled = false;
      this.revives = 0;
      this.onHealth?.("ok");
    }
  }

  /**
   * LATEST FRAME PROCESSING (Phần 54.4): requestVideoFrameCallback gọi một lần cho mỗi khung camera.
   * AI chạy đồng bộ ngay trong callback, nên khi AI chậm hơn camera, trình duyệt chỉ gọi lại với khung
   * MỚI NHẤT — các khung ở giữa bị bỏ, không bao giờ có hàng đợi, độ trễ không tăng dần theo thời gian.
   * Cùng một khung không bao giờ xử lý hai lần (so currentTime / mediaTime).
   */
  private lastProcessAt = 0;

  private tick = (id: number, now?: number, meta?: VideoFrameMeta) => {
    if (!this.running || id !== this.chain) return;
    const v = this.video;
    try {
      const mediaTime = meta?.mediaTime ?? v.currentTime;
      if (v.readyState >= 2 && mediaTime !== this.lastVideoTime && this.tracker && !this.switchingCpu) {
        this.lastVideoTime = mediaTime;
        const t = performance.now();
        this.lastFrameAt = t;
        if (meta) {
          latency.framesPresented(meta.presentedFrames, t);
          if (this.lastPresented && meta.presentedFrames - this.lastPresented > 1) latency.skipped += meta.presentedFrames - this.lastPresented - 1;
          this.lastPresented = meta.presentedFrames;
        }
        // Thời điểm camera CHỤP khung này (nếu trình duyệt cho biết) — dùng làm mốc thời gian của cú đấm,
        // để độ tuổi kết quả AI và độ trễ đo được là thật, không phải lúc xử lý xong.
        const capture = meta?.captureTime && meta.captureTime <= t && t - meta.captureTime < 1000 ? meta.captureTime : (now ?? t);
        latency.frameAge.push(t - capture);
        this.frameArrived();
        // Trên iOS: giới hạn nhịp gọi AI (~20 fps) để CPU kịp render mượt 60 fps và đỡ nóng máy
        if (!IS_IOS || t - this.lastProcessAt >= IOS_MIN_DETECT_MS) {
          this.lastProcessAt = t;
          this.process(capture);
          latency.inference.push(performance.now() - t);
          latency.frameProcessed(t);
        }
        this.detectErrors = 0;
      }
    } catch (e) {
      this.onDetectError(e);
    }
    // Luôn hẹn khung tiếp theo, kể cả khi vừa lỗi — không thì nhận diện tay chết hẳn.
    const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (n: number, m: VideoFrameMeta) => void) => void })
      .requestVideoFrameCallback;
    if (rvfc) rvfc.call(v, (n, m) => this.tick(id, n, m));
    else requestAnimationFrame(() => this.tick(id));
  };
  private lastPresented = 0;

  private onDetectError(e: unknown): void {
    this.detectErrors++;
    logError(e, "error", { where: "CameraInput.detect", delegate: this.delegate, count: this.detectErrors });
    if (this.detectErrors < MAX_DETECT_ERRORS || this.switchingCpu || this.tracker?.delegate === "CPU") return;
    // GPU hỏng giữa chừng (hay gặp: mất WebGL context trên điện thoại) → tạo lại bằng CPU
    this.switchingCpu = true;
    breadcrumb("switching hand tracker to CPU");
    void (async () => {
      try {
        const { createTracker } = await import("./handTracker");
        const next = await createTracker(this.mode, true);
        this.tracker?.close();
        this.tracker = next;
        sharedTrackers.set(this.mode, Promise.resolve(next));
        this.detectErrors = 0;
      } catch (err) {
        logError(err, "error", { where: "CameraInput.switchCpu" });
      } finally {
        this.switchingCpu = false;
      }
    })();
  }

  /** frameTime: thời điểm camera chụp khung (ms, cùng gốc performance.now) */
  private process(frameTime: number): void {
    // chế độ chờ: chỉ cần biết ai đang ở vùng chơi → xử lý 1/3 số khung, tiết kiệm pin / nhiệt
    if (!this.scoring && this.frameCount++ % 3 !== 0) return;
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    // MediaPipe cần mốc thời gian tăng dần nghiêm ngặt
    const ts = Math.max(performance.now(), this.lastDetectTs + 1);
    this.lastDetectTs = ts;
    // nắm tay đã lật gương (x như người chơi thấy)
    let fists: { side: "left" | "right"; x: number; y: number; size: number }[] = [];
    const tr = this.tracker!;
    if (tr.detectBodies) {
      const bodies = tr.detectBodies(this.video, ts);
      this.bodies = bodies;
      if (this.scoring && this.lock.state === "idle") {
        // chưa khoá (vào ván không qua bước CHƠI NGAY): tự khoá khi trong vùng có đúng một người
        const r = this.lock.lock(bodies, frameTime);
        if (!r.ok) this.gate(r.reason === "many" ? "many" : "missing", 0, frameTime);
      }
      if (this.scoring && this.lock.state !== "idle") {
        // CHỈ tay của người chơi đã khoá; khung mơ hồ / mất người → không có tay → không có cú đấm
        const f = this.lock.update(bodies, frameTime);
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
    const blocked = this.block !== null;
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
