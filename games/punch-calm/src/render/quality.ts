/**
 * CHẤT LƯỢNG ĐỒ HOẠ (v0.9.0-rc.2): Auto · Low · Medium · High.
 * - Chỉ ảnh hưởng HIỆU ỨNG TRANG TRÍ (số mảnh vỡ, glow, bóng, độ chi tiết vết nứt). KHÔNG đổi vùng va chạm,
 *   KHÔNG đổi nhận diện camera.
 * - Chốt MỘT LẦN lúc bắt đầu ván (`lockQuality`) — không tự đổi giữa ván.
 * - Auto: đoán theo số lõi CPU / RAM / "giảm chuyển động" của hệ điều hành. Kỹ thuật viên có thể ép bằng `?gfx=low|medium|high`.
 */
export type QualityPref = "auto" | "low" | "medium" | "high";
export type Quality = "low" | "medium" | "high";

const KEY = "punchcalm.gfx";
let locked: Quality = "medium";

export function qualityPref(): QualityPref {
  try {
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("gfx") : null;
    if (q === "low" || q === "medium" || q === "high" || q === "auto") return q;
  } catch {
    /* bỏ qua */
  }
  try {
    const s = localStorage.getItem(KEY);
    if (s === "low" || s === "medium" || s === "high" || s === "auto") return s;
  } catch {
    /* bỏ qua */
  }
  return "auto";
}

export function setQualityPref(p: QualityPref): void {
  if (p !== "auto" && p !== "low" && p !== "medium" && p !== "high") p = "auto";
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* bỏ qua */
  }
}

/** Đoán mức phù hợp cho máy hiện tại (chỉ dùng khi chọn Auto) */
export function autoQuality(): Quality {
  // rc.8: hồ sơ hiệu năng (SAFE/BALANCED/HIGH — theo môi trường, sự cố phiên trước, hiệu năng đo được) quyết định trần
  const prof = profileGfx?.();
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "low";
  } catch {
    /* bỏ qua */
  }
  const cores = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
  const mem = (typeof navigator !== "undefined" && (navigator as Navigator & { deviceMemory?: number }).deviceMemory) || 4;
  const byMachine: Quality = cores <= 2 || mem <= 2 ? "low" : cores >= 8 && mem >= 8 ? "high" : "medium";
  if (!prof) return byMachine;
  const rank = { low: 0, medium: 1, high: 2 } as const;
  return rank[prof] < rank[byMachine] ? prof : byMachine;
}

/** Trần hiệu ứng theo hồ sơ hiệu năng (đăng ký từ perf/runtime để module này không phụ thuộc trình duyệt khi kiểm thử) */
let profileGfx: (() => Quality) | null = null;
export function setProfileGfx(fn: () => Quality): void {
  profileGfx = fn;
}

/** Gọi lúc bắt đầu ván — mức đồ hoạ cố định suốt ván */
export function lockQuality(): Quality {
  const p = qualityPref();
  locked = p === "auto" ? autoQuality() : p;
  return locked;
}

export function quality(): Quality {
  return locked;
}

/** Chỉ hạ mức đồ hoạ khi PerformanceManager phát hiện máy quá tải kéo dài (không bao giờ tăng giữa ván) */
export function lowerQualityLive(target: Quality): void {
  const rank = { low: 0, medium: 1, high: 2 } as const;
  if (rank[target] < rank[locked]) locked = target;
}

/** Bảng thông số dùng chung cho các trò */
export const QUALITY_SPEC: Record<Quality, { shards: number; chips: number; glow: boolean; shadow: boolean; crackDetail: number; maxParticles: number }> = {
  low: { shards: 6, chips: 3, glow: false, shadow: false, crackDetail: 0.6, maxParticles: 60 },
  medium: { shards: 11, chips: 6, glow: true, shadow: true, crackDetail: 0.85, maxParticles: 140 },
  high: { shards: 16, chips: 9, glow: true, shadow: true, crackDetail: 1, maxParticles: 220 },
};
