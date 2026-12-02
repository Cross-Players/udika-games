import { t } from "../i18n";
import { currentProfile, diag } from "../perf/runtime";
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
  d.phase("PERMISSION_REQUESTED", { cam: `${cam.w}x${cam.h}@${cam.fps}` });
  const tAsk = performance.now();
  let stream: MediaStream | null = null;
  let lastErr: unknown = null;
  for (const [id, c] of attempts) {
    try {
      stream = await withCameraTimeout(navigator.mediaDevices.getUserMedia(constraints(id, c)), 15_000);
      break;
    } catch (e) {
      lastErr = e;
      const n = (e as DOMException).name;
      d.event("camera_attempt_failed", { name: n, want: c ? `${c.w}x${c.h}@${c.fps}` : "default", device: !!id });
      // chỉ thử cấu hình khác khi lỗi do cấu hình / thiết bị; từ chối quyền thì dừng ngay (không hỏi lại)
      if (n !== "OverconstrainedError" && n !== "NotFoundError" && n !== "NotReadableError" && n !== "AbortError") break;
    }
  }
  if (!stream) {
    const name = (lastErr as DOMException)?.name;
    d.event("camera_failed", { name });
    if (name === "NotAllowedError") throw new CameraError(t("cam.denied"));
    if (name === "NotFoundError") throw new CameraError(t("cam.notFound"));
    if (name === "NotReadableError") throw new CameraError(t("cam.busy"));
    throw new CameraError(t("cam.openFailed", { name }));
  }
  const tGranted = performance.now();
  d.counts.cameraOpens++;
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
  // chờ khung hình thật (có kích thước) trước khi cho AI chạy — không suy luận trên khung rỗng
  const ok = await waitFor(() => video.readyState >= 2 && video.videoWidth > 0, 5000);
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
      reject(Object.assign(new Error("getUserMedia timeout"), { name: "AbortError" }));
    }, ms);
    p.then(
      (s) => {
        clearTimeout(timer);
        if (settled) {
          stopCamera(s); // đến trễ sau timeout → tắt ngay tránh rò đèn camera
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
