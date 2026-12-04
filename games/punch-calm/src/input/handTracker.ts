import "../net/installGuard";
import { FilesetResolver, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { breadcrumb } from "../telemetry/errorLog";
import { detectEnv } from "../env/capabilities";
import { poseFist, poseToBody } from "./fistMath";

/**
 * MediaPipe mặc định tạo `OffscreenCanvas` cho WebGL2 khi UA không có chữ `"Safari"` — trúng toàn bộ WKWebView trên iOS
 * (Zalo, Facebook, Messenger…). Trên iOS 17 WebKit, `OffscreenCanvas` WebGL2 + `texImage2D(HTMLVideoElement)` dễ sập tiến trình
 * khi mở lại `MediaStream` → truyền `HTMLCanvasElement` thường trên iOS như MediaPipe đã làm cho Safari.
 */
function makeGlCanvas(): HTMLCanvasElement | undefined {
  return typeof document !== "undefined" && detectEnv().ios ? document.createElement("canvas") : undefined;
}
import type { Body } from "./playerLock";

// rc.8: đường dẫn TƯƠNG ĐỐI theo trang → chạy được ở "/" (offline, LED) và ở thư mục con "/punch-calm/" (web production)
const LOCAL_WASM = new URL("mediapipe/wasm", document.baseURI).href.replace(/\/$/, "");
const LOCAL_MODEL = new URL("mediapipe/hand_landmarker.task", document.baseURI).href;
const LOCAL_POSE = new URL("mediapipe/pose_landmarker_lite.task", document.baseURI).href;
// Bản sự kiện offline: các địa chỉ CDN bị thay bằng chuỗi rỗng NGAY KHI BUILD (Vite thay import.meta.env, minify gập
// biểu thức) → gói sự kiện không chứa URL Internet nào (scripts/audit-offline.mjs kiểm tra lại sau build).
const OFFLINE_ONLY = import.meta.env.VITE_EVENT_BUILD === "1";
const CDN_WASM = OFFLINE_ONLY ? "" : "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const CDN_MODEL = OFFLINE_ONLY ? "" : "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const CDN_POSE = OFFLINE_ONLY ? "" : "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

/**
 * Cách nhận diện tay (Phần 54.5):
 * - "pose": theo dõi cơ thể → cổ tay / nắm tay. Chạy được khi ĐEO GĂNG đấm bốc (không cần thấy ngón tay),
 *   chỉ khoá 1 người chơi nổi bật nhất. Mặc định.
 * - "hand": theo dõi khớp ngón tay — chính xác hơn với tay trần, nhưng găng kín gần như không nhận được.
 */
export type TrackingMode = "pose" | "hand";

/** Một nắm tay, toạ độ chuẩn hoá 0..1 theo khung video gốc (chưa lật gương). side = tay thật của người chơi. */
export interface RawFist {
  x: number;
  y: number;
  /** Cỡ tay (tỉ lệ bề ngang khung) — to lên nhanh = đấm thẳng về camera */
  size: number;
  side: "left" | "right";
}

/** Bộ nhận diện dùng trong game: chỉ trả vị trí nắm tay, không phụ thuộc loại mô hình */
export interface FistTracker {
  readonly kind: TrackingMode;
  readonly delegate: "GPU" | "CPU";
  readonly source: "local" | "cdn";
  detectFists(video: HTMLVideoElement, timeMs: number): RawFist[];
  /** Mọi người trong khung (chỉ Pose) — để khoá MỘT người chơi giữa nhiều người */
  detectBodies?(video: HTMLVideoElement, timeMs: number): Body[];
  close(): void;
}

/** Một bàn tay đã nhận diện, toạ độ chuẩn hoá 0..1 theo khung video (chưa lật gương). */
export interface RawHand {
  landmarks: { x: number; y: number; z: number }[];
  label: "Left" | "Right";
}

/**
 * Bản dành cho sự kiện (build với VITE_EVENT_BUILD=1): chỉ dùng file tự host, thiếu là báo lỗi rõ ràng,
 * KHÔNG âm thầm chuyển sang CDN (sự kiện có thể không có Internet).
 */
const EVENT_BUILD = import.meta.env.VITE_EVENT_BUILD === "1";

/** Tải model quá chừng này (ms) thì báo lỗi để người dùng bấm thử lại, không treo màn hình chờ mãi */
export const MODEL_TIMEOUT_MS = 30_000;

export class ModelLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelLoadError";
  }
}

export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ModelLoadError(message)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

async function build(wasm: string, model: string, delegate: "GPU" | "CPU"): Promise<HandLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(wasm);
  const canvas = makeGlCanvas();
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: model, delegate },
    ...(canvas ? { canvas } : {}),
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

/** Thử lần lượt nguồn (tự host → CDN nếu không phải bản sự kiện) × GPU → CPU */
async function tryAll<T>(name: string, local: string, cdn: string, cpuOnly: boolean, make: (wasm: string, model: string, d: "GPU" | "CPU") => Promise<T>): Promise<{ v: T; d: "GPU" | "CPU"; src: "local" | "cdn" }> {
  const delegates: ("GPU" | "CPU")[] = cpuOnly ? ["CPU"] : ["GPU", "CPU"];
  const sources: { name: "local" | "cdn"; wasm: string; model: string }[] = [{ name: "local", wasm: LOCAL_WASM, model: local }];
  if (!EVENT_BUILD) sources.push({ name: "cdn", wasm: CDN_WASM, model: cdn });
  let lastErr: unknown = null;
  for (const src of sources) {
    for (const d of delegates) {
      try {
        const v = await make(src.wasm, src.model, d);
        breadcrumb(`${name} ${src.name}/${d}`);
        return { v, d, src: src.name };
      } catch (e) {
        lastErr = e;
        breadcrumb(`${name} ${src.name}/${d} failed: ${(e as Error)?.message ?? e}`);
      }
    }
  }
  throw new ModelLoadError(
    EVENT_BUILD
      ? "Thiếu file mô hình AI trong bản sự kiện (public/mediapipe). Chạy lại bước chuẩn bị offline."
      : `Không tải được mô hình nhận diện (${(lastErr as Error)?.message ?? "lỗi không rõ"}).`,
  );
}

/**
 * Nhận diện bằng Pose Landmarker (lite) — 1 người, chạy được khi đeo găng.
 * Nắm tay ≈ trọng tâm cổ tay + gốc ngón trỏ + gốc ngón út (mô hình suy ra từ cẳng tay kể cả khi bị găng che),
 * đẩy nhẹ ra trước theo hướng cẳng tay để gần mặt găng hơn.
 */
export class PoseTracker implements FistTracker {
  readonly kind = "pose" as const;
  private constructor(
    private readonly lm: PoseLandmarker,
    readonly delegate: "GPU" | "CPU",
    readonly source: "local" | "cdn",
  ) {}

  static async create(cpuOnly = false, numPoses = 3): Promise<PoseTracker> {
    const r = await tryAll("pose tracker", LOCAL_POSE, CDN_POSE, cpuOnly, async (wasm, model, d) => {
      const fileset = await FilesetResolver.forVisionTasks(wasm);
      const canvas = makeGlCanvas();
      return PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: model, delegate: d },
        ...(canvas ? { canvas } : {}),
        runningMode: "VIDEO",
        // trạm sự kiện nhận tới 3 người để phát hiện người lạ vào vùng chơi; chơi cá nhân trên điện thoại chỉ cần 1 người (giảm tải GPU/CPU)
        numPoses,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputSegmentationMasks: false,
      });
    });
    return new PoseTracker(r.v, r.d, r.src);
  }

  detectBodies(video: HTMLVideoElement, timeMs: number): Body[] {
    const res = this.lm.detectForVideo(video, timeMs);
    return res.landmarks.map((lm: { x: number; y: number; visibility?: number }[]) => poseToBody(lm));
  }

  detectFists(video: HTMLVideoElement, timeMs: number): RawFist[] {
    const res = this.lm.detectForVideo(video, timeMs);
    const lm = res.landmarks[0];
    if (!lm) return [];
    const out: RawFist[] = [];
    for (const side of ["left", "right"] as const) {
      const f = poseFist(lm, side);
      if (f) out.push({ ...f, side });
    }
    return out;
  }

  close(): void {
    try {
      this.lm.close();
    } catch {
      /* đã hỏng sẵn */
    }
  }
}

const KNUCKLES = [5, 9, 13, 17];

/**
 * Bọc MediaPipe HandLandmarker. Thử file tự host trước (không gửi HEAD request riêng — tải thẳng,
 * lỗi thì mới tính tiếp). Bản web thường: lỗi file tự host → CDN. Bản sự kiện: lỗi luôn.
 */
export class HandTracker implements FistTracker {
  readonly kind = "hand" as const;
  private constructor(
    private readonly lm: HandLandmarker,
    readonly delegate: "GPU" | "CPU",
    readonly source: "local" | "cdn",
  ) {}

  /** cpuOnly: dùng khi GPU lỗi giữa chừng (VD: mất WebGL context trên điện thoại) */
  static async create(cpuOnly = false): Promise<HandTracker> {
    const delegates: ("GPU" | "CPU")[] = cpuOnly ? ["CPU"] : ["GPU", "CPU"];
    const sources: { name: "local" | "cdn"; wasm: string; model: string }[] = [
      { name: "local", wasm: LOCAL_WASM, model: LOCAL_MODEL },
    ];
    if (!EVENT_BUILD) sources.push({ name: "cdn", wasm: CDN_WASM, model: CDN_MODEL });

    let lastErr: unknown = null;
    for (const src of sources) {
      for (const d of delegates) {
        try {
          const lm = await build(src.wasm, src.model, d);
          breadcrumb(`hand tracker ${src.name}/${d}`);
          return new HandTracker(lm, d, src.name);
        } catch (e) {
          lastErr = e;
          // Một số máy không có WebGL2 → thử CPU; file tự host thiếu → thử nguồn tiếp theo
          breadcrumb(`hand tracker ${src.name}/${d} failed: ${(e as Error)?.message ?? e}`);
        }
      }
    }
    throw new ModelLoadError(
      EVENT_BUILD
        ? "Thiếu file mô hình AI trong bản sự kiện (public/mediapipe). Chạy lại bước chuẩn bị offline."
        : `Không tải được mô hình nhận diện tay (${(lastErr as Error)?.message ?? "lỗi không rõ"}).`,
    );
  }

  detect(video: HTMLVideoElement, timeMs: number): RawHand[] {
    const res = this.lm.detectForVideo(video, timeMs);
    return res.landmarks.map((landmarks, i) => ({
      landmarks,
      label: (res.handedness[i]?.[0]?.categoryName as "Left" | "Right") ?? "Right",
    }));
  }

  /** Nắm tay = trung bình 4 khớp gốc ngón; tay trái/phải theo nhãn của MediaPipe (ảnh chưa lật gương) */
  detectFists(video: HTMLVideoElement, timeMs: number): RawFist[] {
    return this.detect(video, timeMs).map((h) => {
      const lm = h.landmarks;
      return {
        x: KNUCKLES.reduce((s, k) => s + lm[k].x, 0) / KNUCKLES.length,
        y: KNUCKLES.reduce((s, k) => s + lm[k].y, 0) / KNUCKLES.length,
        size: Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y),
        side: h.label === "Left" ? "right" : "left",
      };
    });
  }

  close(): void {
    try {
      this.lm.close();
    } catch {
      /* đã hỏng sẵn — bỏ qua */
    }
  }
}

/** Tạo bộ nhận diện theo chế độ */
export function createTracker(mode: TrackingMode, cpuOnly = false, numPoses = 3): Promise<FistTracker> {
  return mode === "pose" ? PoseTracker.create(cpuOnly, numPoses) : HandTracker.create(cpuOnly);
}
