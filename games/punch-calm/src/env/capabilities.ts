/**
 * NHẬN DIỆN MÔI TRƯỜNG + KHẢ NĂNG THẬT (rc.8 — Universal Play Engine).
 * Không chỉ dựa vào user agent: trình duyệt nhúng (Zalo, Facebook, Messenger…) có thể đổi / giấu UA → mọi quyết định
 * quan trọng dựa trên KHẢ NĂNG đo được (secure context, getUserMedia, WebAssembly, SIMD, WebGL2, Worker, lưu trữ).
 * UA chỉ dùng để: (1) ghi log chẩn đoán, (2) chọn cấu hình khởi đầu an toàn hơn cho WebView iOS (bộ nhớ thấp hơn Safari).
 */
import { detectInApp } from "./inApp";

export interface Env {
  inApp: string | null;
  ios: boolean;
  ipad: boolean;
  android: boolean;
  /** WKWebView của app khác trên iOS (Zalo/Facebook/Messenger… hoặc UA không có "Safari/") */
  iosWebView: boolean;
  osVersion: string;
  ua: string;
}

export function detectEnv(ua = typeof navigator !== "undefined" ? navigator.userAgent : "", touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0): Env {
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const ios = /iPhone|iPod/.test(ua) || ipad;
  const android = /Android/i.test(ua);
  const inApp = detectInApp(ua);
  // Safari thật có "Safari/xxx" và "Version/x"; WKWebView của app khác thường thiếu "Safari/" hoặc có token của app
  const iosWebView = ios && (!!inApp || !/Safari\//.test(ua));
  const m = ua.match(/OS (\d+)[_.](\d+)(?:[_.](\d+))? like Mac OS X/) ?? ua.match(/Android (\d+(?:\.\d+)*)/);
  const osVersion = !m ? "" : /like Mac/.test(m[0]) ? `iOS ${m[1]}.${m[2]}${m[3] ? "." + m[3] : ""}` : `Android ${m[1]}`;
  return { inApp, ios, ipad, android, iosWebView, osVersion, ua };
}

export interface Caps {
  secureContext: boolean;
  getUserMedia: boolean;
  videoFrameCallback: boolean;
  wasm: boolean;
  wasmSimd: boolean;
  webgl2: boolean;
  /** WebGL2 chạy giả lập phần mềm (SwiftShader / Microsoft Basic Render Driver trên Windows) — AI nên dùng CPU WASM SIMD */
  softwareWebgl?: boolean;
  worker: boolean;
  storage: boolean;
  websocket: boolean;
  cores: number;
  memoryGB: number | null;
  dpr: number;
  screen: string;
}

/** Mô-đun WASM nhỏ nhất có lệnh SIMD (i8x16.splat) — validate() = true nếu trình duyệt hỗ trợ SIMD */
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

let cached: Caps | null = null;
export function detectCaps(): Caps {
  if (cached) return cached;
  const g = globalThis as typeof globalThis & { WebAssembly?: typeof WebAssembly };
  let wasm = false;
  let wasmSimd = false;
  try {
    wasm = typeof g.WebAssembly === "object" && typeof g.WebAssembly.instantiate === "function";
    wasmSimd = wasm && g.WebAssembly.validate(SIMD_PROBE);
  } catch {
    /* không hỗ trợ */
  }
  let webgl2 = false;
  let softwareWebgl = false;
  try {
    // KHÔNG giữ context: tạo, kiểm tra, huỷ ngay (tránh tốn bộ nhớ GPU trên iPhone)
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") as WebGL2RenderingContext | null;
    webgl2 = !!gl;
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info") as { UNMASKED_RENDERER_WEBGL: number } | null;
      const ren = String((dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? "");
      softwareWebgl = /SwiftShader|llvmpipe|Microsoft Basic Render|Software Renderer|ANGLE.*SwiftShader/i.test(ren);
    }
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    /* không hỗ trợ */
  }
  let storage = false;
  try {
    localStorage.setItem("pc.cap", "1");
    localStorage.removeItem("pc.cap");
    storage = true;
  } catch {
    /* chế độ riêng tư / bị chặn */
  }
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { deviceMemory?: number }) : null;
  cached = {
    secureContext: typeof window !== "undefined" && window.isSecureContext,
    getUserMedia: !!nav?.mediaDevices && typeof nav.mediaDevices.getUserMedia === "function",
    videoFrameCallback: typeof HTMLVideoElement !== "undefined" && "requestVideoFrameCallback" in HTMLVideoElement.prototype,
    wasm,
    wasmSimd,
    webgl2,
    softwareWebgl,
    worker: typeof Worker === "function",
    storage,
    websocket: typeof WebSocket === "function",
    cores: nav?.hardwareConcurrency ?? 0,
    memoryGB: nav?.deviceMemory ?? null,
    dpr: typeof devicePixelRatio === "number" ? devicePixelRatio : 1,
    screen: typeof screen !== "undefined" ? `${screen.width}x${screen.height}` : "",
  };
  return cached;
}

/** Đủ điều kiện chơi bằng camera ngay trong môi trường hiện tại? (không cần chuyển trình duyệt) */
export function cameraPlayable(c: Caps = detectCaps()): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!c.secureContext) missing.push("https");
  if (!c.getUserMedia) missing.push("getUserMedia");
  if (!c.wasm) missing.push("WebAssembly");
  return { ok: missing.length === 0, missing };
}
