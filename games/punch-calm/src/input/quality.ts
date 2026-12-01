import { t, type I18nKey } from "../i18n";
/**
 * ĐÁNH GIÁ CHẤT LƯỢNG HÌNH CAMERA (kiểm tra camera AI — giai đoạn 2).
 * Hàm thuần trên ảnh xám nhỏ (VD 160×90) → kiểm thử được. Lấy mẫu ~2 lần/giây NGOÀI đường xử lý cú đấm.
 *
 * Ngưỡng: mặc định CHỈ bắt trường hợp rõ ràng (tối hẳn, mờ hẳn) để không báo nhầm. Độ nhạy thật được
 * hiệu chỉnh TẠI TRẠM: kỹ thuật viên bấm "Đặt làm chuẩn" khi hình đạt (Camera Diagnostics) → độ nét sau đó
 * so với chuẩn của chính camera + ánh sáng đó. Ngưỡng tuyệt đối không thể đúng cho mọi camera.
 */

export interface FrameStats {
  /** độ sáng trung bình 0..255 */
  brightness: number;
  /** độ lệch chuẩn độ sáng (tương phản) */
  contrast: number;
  /** phương sai Laplacian — đo độ nét (càng cao càng nét) */
  sharpness: number;
  /** vùng giữa tối hơn hẳn viền (người đứng trước nguồn sáng) — tỉ lệ sáng giữa / viền */
  centerToEdge: number;
}

/** RGBA → xám (BT.601) */
export function toGray(px: Uint8ClampedArray | Uint8Array, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  return g;
}

export function frameStats(gray: Float32Array, w: number, h: number): FrameStats {
  let sum = 0;
  let sq = 0;
  let cSum = 0;
  let cN = 0;
  let eSum = 0;
  let eN = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x];
      sum += v;
      sq += v * v;
      const center = x > w * 0.3 && x < w * 0.7 && y > h * 0.2 && y < h * 0.8;
      const edge = x < w * 0.12 || x > w * 0.88 || y < h * 0.12;
      if (center) {
        cSum += v;
        cN++;
      } else if (edge) {
        eSum += v;
        eN++;
      }
    }
  }
  const n = w * h;
  const mean = sum / n;
  // Laplacian 4 lân cận
  let lSum = 0;
  let lSq = 0;
  let ln = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
      lSum += l;
      lSq += l * l;
      ln++;
    }
  }
  const lMean = lSum / Math.max(1, ln);
  return {
    brightness: mean,
    contrast: Math.sqrt(Math.max(0, sq / n - mean * mean)),
    sharpness: lSq / Math.max(1, ln) - lMean * lMean,
    centerToEdge: eN && cN ? cSum / cN / Math.max(1, eSum / eN) : 1,
  };
}

export type QualityIssue = "dark" | "bright" | "lowContrast" | "blurry" | "backlit";

export interface QualityVerdict {
  ok: boolean;
  issues: QualityIssue[];
}

/** Chuẩn của trạm (đặt khi hình đạt). null = chưa hiệu chỉnh → dùng ngưỡng tuyệt đối bảo thủ */
export interface QualityBaseline {
  sharpness: number;
  brightness: number;
}

/** Ngưỡng tuyệt đối (chỉ trường hợp rõ ràng) — ảnh xám 160 px bề ngang */
export const QUALITY_LIMITS = {
  darkBelow: 35,
  brightAbove: 235,
  minContrast: 12,
  /** chưa hiệu chỉnh: dưới mức này gần như chắc chắn nhoè / ống kính bẩn */
  absBlurBelow: 18,
  /** đã hiệu chỉnh: dưới 35% độ nét chuẩn của trạm */
  relBlur: 0.35,
  backlitBelow: 0.45,
} as const;

export function judgeQuality(s: FrameStats, base: QualityBaseline | null = null): QualityVerdict {
  const issues: QualityIssue[] = [];
  if (s.brightness < QUALITY_LIMITS.darkBelow) issues.push("dark");
  else if (s.brightness > QUALITY_LIMITS.brightAbove) issues.push("bright");
  if (s.contrast < QUALITY_LIMITS.minContrast) issues.push("lowContrast");
  // độ nét phụ thuộc độ tương phản: hình tối/nhạt thì Laplacian thấp dù ống kính nét → chỉ xét khi sáng đủ
  if (!issues.includes("dark") && !issues.includes("lowContrast")) {
    const lim = base ? base.sharpness * QUALITY_LIMITS.relBlur : QUALITY_LIMITS.absBlurBelow;
    if (s.sharpness < lim) issues.push("blurry");
  }
  if (s.centerToEdge < QUALITY_LIMITS.backlitBelow && s.brightness > 60) issues.push("backlit");
  return { ok: issues.length === 0, issues };
}

/** Lời nhắc theo ngôn ngữ đang chọn (i18n) */
export function issueHelp(i: QualityIssue): string {
  return t(`q.${i}` as I18nKey);
}

/** Bản tiếng Việt (giữ cho tương thích) — giao diện dùng issueHelp() */
export const ISSUE_HELP: Record<QualityIssue, string> = {
  dark: "Hình quá tối — bật thêm đèn chiếu vào người chơi.",
  bright: "Hình quá chói — giảm đèn hoặc tránh nắng chiếu thẳng vào camera.",
  lowContrast: "Hình bị nhạt / mờ sương — lau ống kính camera.",
  blurry: "Camera đang bị mờ — lau ống kính, giữ camera cố định, tăng ánh sáng.",
  backlit: "Người chơi bị ngược sáng — đổi hướng camera để không có cửa sổ / đèn sau lưng người chơi.",
};

/**
 * Bộ làm mượt quyết định theo thời gian: chỉ báo "không đạt" khi đã liên tục không đạt ≥ holdMs,
 * và chỉ hết báo khi đã liên tục đạt ≥ clearMs (tránh nhấp nháy, tránh dừng ván vì một khung hình xấu).
 */
export class QualityGate {
  private badSince = -1;
  private goodSince = -1;
  bad = false;
  last: QualityVerdict = { ok: true, issues: [] };
  constructor(private holdMs = 2000, private clearMs = 1000) {}

  push(v: QualityVerdict, now: number): boolean {
    this.last = v;
    if (!v.ok) {
      this.goodSince = -1;
      if (this.badSince < 0) this.badSince = now;
      if (!this.bad && now - this.badSince >= this.holdMs) this.bad = true;
    } else {
      this.badSince = -1;
      if (this.goodSince < 0) this.goodSince = now;
      if (this.bad && now - this.goodSince >= this.clearMs) this.bad = false;
    }
    return this.bad;
  }

  reset(): void {
    this.badSince = this.goodSince = -1;
    this.bad = false;
  }
}
