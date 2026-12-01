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
  const pref = cameraPreference();
  const constraints = (id?: string): MediaStreamConstraints => ({
    audio: false,
    video: {
      deviceId: id ? { exact: id } : undefined,
      facingMode: id ? undefined : "user",
      width: { ideal: pref === "low" ? 640 : 1280 },
      height: { ideal: pref === "low" ? 480 : 720 },
      frameRate: { ideal: pref === "low" ? 30 : 60 },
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
