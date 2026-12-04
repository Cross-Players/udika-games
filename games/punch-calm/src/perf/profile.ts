/**
 * ADAPTIVE PERFORMANCE ENGINE (rc.8): SAFE · BALANCED · HIGH.
 * - Cấu hình chỉ đổi phần NẶNG MÀ KHÔNG CẦN cho nhận diện: độ phân giải vẽ (DPR), hiệu ứng trang trí, độ phân giải camera
 *   (640×480 đủ cho Pose/Hand — mô hình chỉ nhận ảnh 256×256 / 224×224), backend AI GPU/CPU.
 *   KHÔNG đổi ngưỡng nhận diện, số tay/người, vùng va chạm, luật tính điểm.
 * - Chọn lúc khởi động: tham số ?perf=… > trang bị đóng đột ngột gần đây (crash guard) > WebView iOS (Zalo/Facebook…) > máy.
 * - Trong lúc chơi chỉ HẠ cấu hình (không tăng lại trong phiên) với độ trễ ổn định (hysteresis) → không nhảy qua lại gây giật.
 */
import type { Caps, Env } from "../env/capabilities";

export type ProfileName = "SAFE" | "BALANCED" | "HIGH";
export interface Profile {
  name: ProfileName;
  /** camera: lý tưởng (ideal) — máy không hỗ trợ sẽ tự chọn gần nhất */
  cam: { w: number; h: number; fps: number };
  /** DPR tối đa cho canvas vẽ */
  dprMax: number;
  /** "auto" = thử GPU rồi CPU; "CPU" = chỉ CPU (không tạo WebGL cho AI) */
  delegate: "auto" | "CPU";
  /** mức hiệu ứng trang trí (ánh xạ sang render/quality) */
  gfx: "low" | "medium" | "high";
  /** tổng số điểm ảnh tối đa của canvas chính */
  maxPixels: number;
}

export const PROFILES: Record<ProfileName, Profile> = {
  SAFE: { name: "SAFE", cam: { w: 640, h: 480, fps: 30 }, dprMax: 1, delegate: "auto", gfx: "low", maxPixels: 1_200_000 },
  BALANCED: { name: "BALANCED", cam: { w: 640, h: 480, fps: 30 }, dprMax: 1.25, delegate: "auto", gfx: "medium", maxPixels: 1_800_000 },
  HIGH: { name: "HIGH", cam: { w: 640, h: 480, fps: 30 }, dprMax: 1.5, delegate: "auto", gfx: "high", maxPixels: 2_400_000 },
};

const ORDER: ProfileName[] = ["SAFE", "BALANCED", "HIGH"];

export interface Choice {
  profile: Profile;
  reason: string;
}

/**
 * crashes: số lần trang bị đóng đột ngột trong 30 phút gần nhất; lastCrashDelegate: backend AI lúc đó.
 * Lần 1 → SAFE. Lần 2 trở đi (đã SAFE mà vẫn bị) → SAFE + AI chỉ CPU (không tạo WebGL cho AI).
 */
export function chooseProfile(env: Env, caps: Caps, crashes: number, lastCrashDelegate: string | undefined, forced: string | null): Choice {
  const f = (forced ?? "").toUpperCase();
  if (f === "SAFE-CPU") return { profile: { ...PROFILES.SAFE, delegate: "CPU" }, reason: "tham số ?perf=safe-cpu" };
  if (f === "SAFE" || f === "BALANCED" || f === "HIGH") return { profile: PROFILES[f], reason: `tham số ?perf=${f.toLowerCase()}` };
  const mustCpu = env.iosWebView || !!caps.softwareWebgl;
  if (crashes >= 2 || (crashes >= 1 && (mustCpu || (lastCrashDelegate === "GPU" && env.ios))))
    return { profile: { ...PROFILES.SAFE, delegate: "CPU" }, reason: `trang bị đóng đột ngột ${crashes} lần gần đây → SAFE + AI CPU` };
  if (crashes >= 1) return { profile: PROFILES.SAFE, reason: "trang bị đóng đột ngột lần trước → SAFE" };
  // WebView iOS (Zalo/Facebook/Messenger…): ngân sách bộ nhớ thấp hơn Safari; MediaPipe GPU delegate tạo thêm WebGL2 trong
  // tiến trình GPU của WebKit (đã có báo lỗi WebKit: tiến trình GPU bị kết thúc khi camera + PoseLandmarker GPU) →
  // khởi đầu SAFE + AI chạy CPU (WASM SIMD). Nhận diện giữ nguyên (cùng mô hình, cùng ngưỡng), chỉ khác nơi tính toán.
  if (env.iosWebView) return { profile: { ...PROFILES.SAFE, delegate: "CPU" }, reason: `trình duyệt nhúng iOS${env.inApp ? ` (${env.inApp})` : ""} → SAFE + AI CPU` };
  if (env.ios || env.android || env.inApp) {
    const strong = (caps.memoryGB ?? 4) >= 6 && caps.cores >= 6;
    return { profile: strong ? PROFILES.BALANCED : PROFILES.SAFE, reason: `điện thoại/máy tính bảng${strong ? " mạnh" : ""}` };
  }
  if (caps.cores && caps.cores <= 2) return { profile: caps.softwareWebgl ? { ...PROFILES.SAFE, delegate: "CPU" } : PROFILES.SAFE, reason: "máy ít lõi CPU" };
  // Windows không bật tăng tốc phần cứng (SwiftShader / Microsoft Basic Render Driver): WebGL2 chạy giả lập chậm hơn WASM SIMD 10–30 lần
  if (caps.softwareWebgl) {
    const base = caps.cores >= 8 ? PROFILES.BALANCED : PROFILES.SAFE;
    return { profile: { ...base, delegate: "CPU" }, reason: "WebGL phần mềm (SwiftShader/Basic Render) → AI CPU" };
  }
  return { profile: caps.cores >= 8 ? PROFILES.HIGH : PROFILES.BALANCED, reason: "máy tính" };
}

export function lower(p: Profile): Profile | null {
  const i = ORDER.indexOf(p.name);
  if (i <= 0) return null;
  return { ...PROFILES[ORDER[i - 1]], delegate: p.delegate };
}

/**
 * Theo dõi hiệu năng khi đang chơi và HẠ cấu hình một bậc khi kém kéo dài.
 * - Kém = thời gian khung vẽ trung bình > 40 ms (dưới 25 fps) hoặc thời gian AI trung vị > 80 ms trong 5 giây liền.
 * - Sau mỗi lần hạ phải chờ ít nhất 15 giây mới xét lần tiếp (ổn định). Không tự tăng lại trong phiên.
 */
export class PerformanceManager {
  private frames: number[] = [];
  private infer: number[] = [];
  private badSince = -1;
  private lastChange = -Infinity;
  readonly history: { at: number; from: ProfileName; to: ProfileName; why: string }[] = [];

  constructor(
    public profile: Profile,
    private readonly onChange: (p: Profile, why: string) => void,
    private readonly cfg = { frameMs: 40, inferMs: 80, holdMs: 5000, cooldownMs: 15000, window: 60 },
  ) {}

  frame(dtMs: number, now: number): void {
    if (!(dtMs > 0) || dtMs > 1000) return; // bỏ khung khi tab ẩn / tạm dừng
    this.frames.push(dtMs);
    if (this.frames.length > this.cfg.window) this.frames.shift();
    this.check(now);
  }

  inference(ms: number): void {
    if (!(ms >= 0)) return;
    this.infer.push(ms);
    if (this.infer.length > this.cfg.window) this.infer.shift();
  }

  stats(): { frameAvg: number; inferMed: number } {
    const avg = this.frames.length ? this.frames.reduce((a, b) => a + b, 0) / this.frames.length : 0;
    const s = [...this.infer].sort((a, b) => a - b);
    return { frameAvg: avg, inferMed: s.length ? s[s.length >> 1] : 0 };
  }

  private check(now: number): void {
    if (this.frames.length < 20) return;
    const { frameAvg, inferMed } = this.stats();
    const bad = frameAvg > this.cfg.frameMs || inferMed > this.cfg.inferMs;
    if (!bad) {
      this.badSince = -1;
      return;
    }
    if (this.badSince < 0) this.badSince = now;
    if (now - this.badSince < this.cfg.holdMs || now - this.lastChange < this.cfg.cooldownMs) return;
    const next = lower(this.profile);
    if (!next) return;
    const why = `khung ${frameAvg.toFixed(0)} ms, AI ${inferMed.toFixed(0)} ms`;
    this.history.push({ at: now, from: this.profile.name, to: next.name, why });
    this.profile = next;
    this.lastChange = now;
    this.badSince = -1;
    this.frames = [];
    this.infer = [];
    this.onChange(next, why);
  }
}
