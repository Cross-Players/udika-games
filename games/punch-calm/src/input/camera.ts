import { t } from "../i18n";
import { currentProfile, diag } from "../perf/runtime";
import { IN_APP } from "../env/inApp";
export interface CameraInfo {
  deviceId: string;
  label: string;
}

/** Danh sách camera. Tên camera chỉ hiện sau khi người dùng đã cho phép quyền camera. */
export async function listCameras(): Promise<CameraInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "videoinput")
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
}

export class CameraError extends Error {}

/**
 * CAMERA MANAGER (rc.8): mỗi trang chỉ MỘT lần mở camera tại một thời điểm (khoá khởi tạo — bấm đúp / gọi đồng thời dùng
 * chung một lời hứa), cấu hình theo hồ sơ hiệu năng, thử cấu hình đơn giản hơn với SỐ LẦN GIỚI HẠN, chờ video có kích thước
 * và khung hình thật trước khi trả về. Không bao giờ xin micro. Không vòng lặp xin quyền.
 */
let opening: Promise<MediaStream> | null = null;

/**
 * rc.8-fix (log Zalo iOS 03/12): KHÔNG gọi getUserMedia khi trang chưa hiện ỔN ĐỊNH. WebView của Zalo bật hộp xin quyền
 * native mỗi lần mở lại camera sau khi track bị ngắt (trang nháy hidden/visible ~100 ms); gọi getUserMedia lúc trang
 * đang ẩn / vừa hiện lại thì treo hàng chục giây (AbortError) hoặc bị từ chối ngay (NotAllowedError) → kẹt màn đen.
 */
export const VISIBLE_SETTLE_MS = 700;
let visibleSince = typeof document === "undefined" || document.visibilityState === "visible" ? 0 : -1;
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    visibleSince = document.visibilityState === "visible" ? performance.now() : -1;
  });
}
export function visibleStable(settleMs = VISIBLE_SETTLE_MS): boolean {
  return document.visibilityState === "visible" && visibleSince >= 0 && performance.now() - visibleSince >= settleMs;
}
/** Chờ trang hiện liên tục ≥ settleMs. Trả false nếu bị huỷ (cancelled() = true) trong lúc chờ. */
export function waitVisibleStable(cancelled: () => boolean = () => false, settleMs = VISIBLE_SETTLE_MS): Promise<boolean> {
  return new Promise((res) => {
    const step = () => {
      if (cancelled()) return res(false);
      if (visibleStable(settleMs)) return res(true);
      setTimeout(step, 100);
    };
    step();
  });
}

/**
 * MỘT getUserMedia đang chờ tại một thời điểm. Hết giờ chờ của ta KHÔNG huỷ được yêu cầu trong WebKit (hộp xin quyền vẫn
 * còn) — trước đây ta xin chồng yêu cầu mới → WebKit huỷ/ từ chối cả hai. Nay lần mở sau DÙNG LẠI yêu cầu đang chờ.
 */
let pendingGum: Promise<MediaStream> | null = null;
/** Stream đến TRỄ (người dùng bấm Cho phép sau khi ta hết giờ chờ): giữ ngắn hạn để lần mở kế tiếp nhận luôn, khỏi hỏi lại */
let lateStream: MediaStream | null = null;
const LATE_KEEP_MS = 20_000;
/** stream đã được giao cho game — không bao giờ bị dọn như stream trễ */
const adopted = new WeakSet<MediaStream>();

function liveStream(s: MediaStream | null): s is MediaStream {
  return !!s?.getVideoTracks().some((t) => t.readyState === "live");
}

function requestStream(c: MediaStreamConstraints): Promise<MediaStream> {
  if (liveStream(lateStream)) {
    const s = lateStream;
    lateStream = null;
    diag().event("camera_late_adopted", {});
    return Promise.resolve(s);
  }
  lateStream = null;
  if (pendingGum) {
    diag().event("camera_gum_reuse", {});
    return pendingGum;
  }
  const p = navigator.mediaDevices.getUserMedia(c);
  pendingGum = p;
  const clear = () => {
    if (pendingGum === p) pendingGum = null;
  };
  p.then(clear, clear);
  return p;
}

function keepLate(s: MediaStream): void {
  if (adopted.has(s) || s === lateStream) return;
  if (lateStream && lateStream !== s) stopCamera(lateStream);
  lateStream = s;
  diag().event("camera_late_kept", {});
  setTimeout(() => {
    if (adopted.has(s)) return;
    if (lateStream === s) lateStream = null;
    stopCamera(s); // không ai nhận → tắt đèn camera (quyền riêng tư)
  }, LATE_KEEP_MS);
}

export async function openCamera(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
  if (opening) return opening;
  opening = openCameraInner(video, deviceId).finally(() => (opening = null));
  return opening;
}

async function openCameraInner(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new CameraError(t("cam.httpsOnly"));
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError(t("cam.unsupported"));
  }
  // Cấu hình theo hồ sơ hiệu năng (SAFE 640×480@30 · BALANCED 960×540@30 · HIGH 1280×720@60); "ideal" (không ép) để máy
  // không hỗ trợ tự chọn cấu hình gần nhất. "low" (Cài đặt): luôn 640×480@30. FPS / độ phân giải THẬT đo sau khi mở.
  const pref = cameraPreference();
  const cam = pref === "low" ? { w: 640, h: 480, fps: 30 } : currentProfile().cam;
  const constraints = (id: string | undefined, c: { w: number; h: number; fps: number } | null): MediaStreamConstraints => ({
    audio: false,
    video: c
      ? { deviceId: id ? { exact: id } : undefined, facingMode: id ? undefined : "user", width: { ideal: c.w }, height: { ideal: c.h }, frameRate: { ideal: c.fps } }
      : id
        ? { deviceId: { exact: id } }
        : { facingMode: "user" },
  });
  // các bước thử (giới hạn): cấu hình hồ sơ → camera mặc định → 640×480 → tối giản
  const attempts: [string | undefined, { w: number; h: number; fps: number } | null][] = [[deviceId, cam]];
  if (deviceId) attempts.push([undefined, cam]);
  if (cam.w > 640) attempts.push([undefined, { w: 640, h: 480, fps: 30 }]);
  attempts.push([undefined, null]);
  const d = diag();
  // trang đang ẩn / vừa hiện lại (hộp xin quyền native, chuyển app...) → chờ hiện ổn định rồi mới xin camera
  if (!visibleStable()) {
    d.event("camera_wait_visible", { state: document.visibilityState });
    await waitVisibleStable();
  }
  d.phase("PERMISSION_REQUESTED", { cam: `${cam.w}x${cam.h}@${cam.fps}` });
  const tAsk = performance.now();
  let stream: MediaStream | null = null;
  let lastErr: unknown = null;
  let aborts = 0;
  for (const [id, c] of attempts) {
    try {
      stream = await withCameraTimeout(requestStream(constraints(id, c)), 15_000);
      break;
    } catch (e) {
      lastErr = e;
      const n = (e as DOMException).name;
      d.event("camera_attempt_failed", { name: n, want: c ? `${c.w}x${c.h}@${c.fps}` : "default", device: !!id, vis: document.visibilityState });
      // hết giờ chờ = yêu cầu vẫn treo trong WebKit (thường là hộp xin quyền chưa trả lời) → KHÔNG xin chồng
      if (n === "TimeoutError") break;
      // AbortError: chỉ thử lại MỘT lần và chỉ khi trang đang hiện ổn định (bị ngắt do ẩn trang thì thử nữa cũng hỏng)
      if (n === "AbortError" && (++aborts > 1 || !visibleStable())) break;
      // chỉ thử cấu hình khác khi lỗi do cấu hình / thiết bị; từ chối quyền thì dừng ngay (không hỏi lại)
      if (n !== "OverconstrainedError" && n !== "NotFoundError" && n !== "NotReadableError" && n !== "AbortError") break;
    }
  }
  if (!stream) {
    const name = (lastErr as DOMException)?.name;
    d.event("camera_failed", { name });
    if (name === "NotAllowedError") throw Object.assign(new CameraError(IN_APP ? t("cam.deniedInApp", { app: IN_APP }) : t("cam.denied")), { name: "NotAllowedError" });
    if (name === "TimeoutError") throw Object.assign(new CameraError(t("cam.timeout")), { name: "TimeoutError" });
    if (name === "NotFoundError") throw new CameraError(t("cam.notFound"));
    if (name === "NotReadableError") throw new CameraError(t("cam.busy"));
    throw new CameraError(t("cam.openFailed", { name }));
  }
  const tGranted = performance.now();
  adopted.add(stream);
  if (lateStream === stream) lateStream = null;
  d.counts.cameraOpens++;
  // dọn sạch stream cũ trên <video> (nếu còn) TRƯỚC khi gắn stream mới — tránh WebKit giữ đồng thời 2 AVCaptureSession
  if (video.srcObject && video.srcObject !== stream) {
    const prev = video.srcObject as MediaStream;
    video.pause();
    video.srcObject = null;
    stopCamera(prev);
  }
  // gắn stream: video im lặng, phát tại chỗ (iOS), tự chạy
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("muted", "");
  video.autoplay = true;
  video.srcObject = stream;
  try {
    await Promise.race([video.play(), new Promise<void>((_, rej) => setTimeout(() => rej(Object.assign(new Error("video.play timeout"), { name: "AbortError" })), 5000))]);
  } catch (e) {
    // WebView đôi khi từ chối play() lần đầu dù đã có quyền → thử lại MỘT lần sau khi có dữ liệu
    d.event("video_play_rejected", { name: (e as DOMException)?.name });
    await waitFor(() => video.readyState >= 1, 2000);
    await Promise.race([video.play(), new Promise<void>((r) => setTimeout(r, 3000))]).catch(() => {});
  }
  // chờ khung hình thật ĐANG PHÁT (!paused, có kích thước) trước khi cho AI đọc lên WebGL texture — tránh sập ANGLE/Metal trên iOS 17
  const ok = await waitFor(() => !video.paused && video.readyState >= 2 && video.videoWidth > 0, 5000);
  const info = streamInfo(stream);
  d.phase("CAMERA_READY", {
    waitPermissionMs: Math.round(tGranted - tAsk),
    firstFrameMs: Math.round(performance.now() - tGranted),
    frame: `${video.videoWidth}x${video.videoHeight}`,
    settings: info ? `${info.width}x${info.height}@${info.frameRate}` : "",
    framesOk: ok,
    opens: d.counts.cameraOpens,
  });
  return stream;
}

function withCameraTimeout(p: Promise<MediaStream>, ms: number): Promise<MediaStream> {
  return new Promise<MediaStream>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(Object.assign(new Error("getUserMedia timeout"), { name: "TimeoutError" }));
    }, ms);
    p.then(
      (s) => {
        clearTimeout(timer);
        if (settled) {
          // đến trễ sau timeout (người dùng vừa bấm Cho phép) → giữ 20 s cho lần mở kế tiếp; không ai nhận thì tự tắt
          keepLate(s);
          return;
        }
        settled = true;
        resolve(s);
      },
      (e) => {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        reject(e);
      },
    );
  });
}

function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  return new Promise((res) => {
    const t0 = performance.now();
    const step = () => {
      if (cond()) return res(true);
      if (performance.now() - t0 > ms) return res(false);
      setTimeout(step, 40);
    };
    step();
  });
}

export type CameraPref = "auto" | "low";
const PREF_KEY = "punchcalm.cameraPref";
export function cameraPreference(): CameraPref {
  try {
    return localStorage.getItem(PREF_KEY) === "low" ? "low" : "auto";
  } catch {
    return "auto";
  }
}
export function setCameraPreference(p: CameraPref): void {
  try {
    localStorage.setItem(PREF_KEY, p);
  } catch {
    /* bỏ qua */
  }
}

/** Cấu hình camera thật đang chạy (độ phân giải, fps khai báo, tên camera) */
export function streamInfo(stream: MediaStream | null): { label: string; width: number; height: number; frameRate: number; facing: string } | null {
  const t = stream?.getVideoTracks()[0];
  if (!t) return null;
  const st = t.getSettings();
  return { label: t.label, width: st.width ?? 0, height: st.height ?? 0, frameRate: Math.round(st.frameRate ?? 0), facing: st.facingMode ?? "" };
}

export function stopCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}
