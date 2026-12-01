import { DEFAULT_ZONE, type Zone } from "./playerLock";
import type { QualityBaseline } from "./quality";

/**
 * CẤU HÌNH TRẠM (thiết lập MỘT LẦN trước sự kiện bởi kỹ thuật viên, lưu trên thiết bị của trạm):
 * vùng chơi, chuẩn chất lượng hình, chế độ trạm (Quick Play). Không phải chỉnh lại cho từng người chơi.
 */
export interface StationConfig {
  /** vùng chơi trong khung camera (toạ độ 0..1, đã lật gương) */
  zone: Zone;
  /** độ nét / độ sáng chuẩn đo lúc hình đạt — null: chưa hiệu chỉnh (chỉ bắt trường hợp rõ ràng) */
  baseline: QualityBaseline | null;
  /** chế độ trạm mini game: camera + AI bật sẵn, CHƠI NGAY một chạm, tự về chờ người sau */
  stationMode: boolean;
  /** giây hiện kết quả trước khi tự về màn chờ (chế độ trạm) */
  resultSeconds: number;
  /** thi chính thức: tắt chế độ kỹ thuật (Shift+D), không cho chơi bằng chuột/chạm */
  official: boolean;
  /** mã trạm (gộp kết quả nhiều trạm) */
  stationId: string;
}

const KEY = "punchcalm.station";

export function defaultStation(): StationConfig {
  return { zone: DEFAULT_ZONE, baseline: null, stationMode: false, resultSeconds: 8, official: false, stationId: "" };
}

export function normalizeStation(raw: unknown): StationConfig {
  const d = defaultStation();
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const zone =
    Array.isArray(r.zone) && r.zone.length >= 3 && r.zone.length <= 12 && r.zone.every((p: unknown) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
      ? (r.zone as [number, number][])
      : d.zone;
  const b = r.baseline;
  return {
    zone,
    baseline: b && Number.isFinite(b.sharpness) && b.sharpness > 0 && Number.isFinite(b.brightness) ? { sharpness: b.sharpness, brightness: b.brightness } : null,
    stationMode: r.stationMode === true,
    resultSeconds: Math.min(60, Math.max(3, Number(r.resultSeconds) || d.resultSeconds)),
    official: r.official === true,
    stationId: typeof r.stationId === "string" ? r.stationId.replace(/[^\w-]/g, "").slice(0, 24) : "",
  };
}

export function loadStation(): StationConfig {
  try {
    return normalizeStation(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return defaultStation();
  }
}

export function saveStation(s: StationConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* bỏ qua */
  }
}
