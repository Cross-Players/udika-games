import { t } from "../i18n";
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

/** Mở camera vào thẻ video. Trả về stream để tắt về sau. */
export async function openCamera(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new CameraError(t("cam.httpsOnly"));
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError(t("cam.unsupported"));
  }
  // Ưu tiên 1280×720 @ 60 fps; dùng "ideal" (không ép) để máy không hỗ trợ tự chọn cấu hình gần nhất
  // (thường 720p@30 hoặc 640×480@30) thay vì báo lỗi. FPS / độ phân giải THẬT đo sau khi mở (Camera Diagnostics).
  // "low": máy yếu / chạy AI bằng CPU — 640×480@30 nhẹ hơn nhiều.
  // Trên iPhone/iPad ưu tiên 480×360@24fps (MediaPipe Pose nội bộ chỉ dùng 256×256) để giảm mạnh RAM/CPU & tránh sập tab.
  // Trên Safari macOS ưu tiên 640×480@30fps.
  const isIOS =
    typeof navigator !== "undefined" &&
    (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (/Macintosh/i.test(navigator.userAgent) && (navigator.maxTouchPoints ?? 0) > 1));
  const isMacSafari =
    typeof navigator !== "undefined" &&
    !isIOS &&
    /Safari/i.test(navigator.userAgent) &&
    !/Chrome|Chromium|Edg|OPR|Firefox|Android/i.test(navigator.userAgent);
  const pref = cameraPreference();
  const idealW = isIOS ? 480 : pref === "low" || isMacSafari ? 640 : 1280;
  const idealH = isIOS ? 360 : pref === "low" || isMacSafari ? 480 : 720;
  const idealFps = isIOS ? 24 : pref === "low" || isMacSafari ? 30 : 60;
  const constraints = (id?: string): MediaStreamConstraints => ({
    audio: false,
    video: {
      deviceId: id ? { exact: id } : undefined,
      facingMode: id ? undefined : "user",
      width: { ideal: idealW },
      height: { ideal: idealH },
      frameRate: { ideal: idealFps },
    },
  });
  let stream: MediaStream;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints(deviceId));
    } catch (e) {
      // Camera đã lưu không còn (VD: iPhone không ở gần) → dùng camera mặc định
      const n = (e as DOMException).name;
      if (!deviceId || (n !== "OverconstrainedError" && n !== "NotFoundError")) throw e;
      stream = await navigator.mediaDevices.getUserMedia(constraints());
    }
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === "NotAllowedError")
      throw new CameraError(t("cam.denied"));
    if (name === "NotFoundError") throw new CameraError(t("cam.notFound"));
    if (name === "NotReadableError") throw new CameraError(t("cam.busy"));
    throw new CameraError(t("cam.openFailed", { name }));
  }
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return stream;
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
