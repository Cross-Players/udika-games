import type { EnemyProfile } from "./types";
import { assetUrl } from "./baseUrl";

// Mọi con số chỉnh độ khó ở đây — sửa trực tiếp, không cần đụng code khác.
/** Thời lượng ván (giây): các mức chọn nhanh, mặc định, và giới hạn khi tự nhập */
export const DURATION_PRESETS_S = [30, 60, 90, 120, 180] as const;
export const DEFAULT_DURATION_S = 60;
export const DURATION_LIMITS_S = { min: 10, max: 600 } as const;

/** Kiểu chuyển động của đầu khi bật ra (xem MOTIONS bên dưới) */
export type MotionKind = "straight" | "lean" | "sway" | "wobble" | "sweep" | "zigzag";

export interface LevelPlan {
  /** Tên tiếng Việt và nhãn tiếng Anh hiện khi chuyển cấp */
  name: string;
  banner: string;
  /**
   * Kích thước đầu + vùng mặt so với cỡ nhân vật của sự kiện (Theme Studio, mặc định 60% cỡ cũ).
   * 1 / .95 / .9 / .85 / .8 → 60 / 57 / 54 / 51 / 48% cỡ cũ (Phần 50). Chỉ áp cho chú bật ra SAU khi lên cấp.
   */
  size: number;
  /** Thời gian chú hề ở ngoài, tính cho chơi bằng camera (ms) */
  showMs: number;
  /** Khoảng nghỉ trước lần bật tiếp theo (ms) */
  gapMs: number;
  /** Số chú hề cùng lúc tối đa */
  maxActive: number;
  /** Tỉ lệ chọn từng kiểu chuyển động (không cần cộng lại = 100) */
  motions: Partial<Record<MotionKind, number>>;
  /** Nhân vào góc nghiêng / biên độ lắc của MOTIONS */
  tiltScale: number;
}

/**
 * Cấp 1 = khởi động (mặc định 10 giây đầu). Thời gian còn lại chia cho cấp 2..5 theo `shares` (20/30/30/20%).
 * Số liệu là đề xuất để thử nghiệm thực tế, CHƯA nghiệm thu với camera thật. Chỉnh được theo từng sự kiện.
 */
export const LEVEL_PLAN: readonly LevelPlan[] = [
  { name: "Khởi động", banner: "WARM UP", size: 1, showMs: 2000, gapMs: 800, maxActive: 1, motions: { straight: 1 }, tiltScale: 0 },
  { name: "Tăng tốc", banner: "SPEED UP", size: 0.95, showMs: 1500, gapMs: 500, maxActive: 2, motions: { straight: 50, lean: 35, sway: 15 }, tiltScale: 0.55 },
  { name: "Thử thách", banner: "CHALLENGE", size: 0.9, showMs: 1200, gapMs: 300, maxActive: 2, motions: { straight: 15, lean: 30, sway: 25, wobble: 15, sweep: 15 }, tiltScale: 0.8 },
  { name: "Bứt phá", banner: "SUPER COMBO", size: 0.85, showMs: 900, gapMs: 200, maxActive: 3, motions: { straight: 10, lean: 20, sway: 20, wobble: 15, sweep: 20, zigzag: 15 }, tiltScale: 0.9 },
  { name: "Cao trào", banner: "FINAL RUSH", size: 0.8, showMs: 700, gapMs: 150, maxActive: 3, motions: { straight: 10, lean: 20, sway: 20, wobble: 15, sweep: 20, zigzag: 15 }, tiltScale: 1 },
];

/** Thời gian khởi động mặc định (giây) và tỉ lệ chia phần còn lại cho các cấp sau */
export const DEFAULT_WARMUP_S = 10;
export const DEFAULT_LEVEL_SHARES = [0.2, 0.3, 0.3, 0.2] as const;
/** Không bao giờ thu nhỏ đầu (và vùng trúng) dưới mức này — dưới nữa camera khó nhận chính xác */
export const MIN_TARGET_SIZE = 0.5;

export type DifficultyMode = "auto" | "easy" | "medium" | "hard";

/**
 * Auto: đi hết 5 cấp theo thời gian. Easy/Medium/Hard: vẫn tăng dần 5 cấp nhưng nhân thời gian hiện/nghỉ
 * và giới hạn số chú hề cùng lúc.
 */
export const DIFFICULTY: Record<DifficultyMode, { label: string; timeScale: number; maxActiveCap: number }> = {
  auto: { label: "Tự động", timeScale: 1, maxActiveCap: 3 },
  easy: { label: "Dễ", timeScale: 1.35, maxActiveCap: 1 },
  medium: { label: "Vừa", timeScale: 1.15, maxActiveCap: 2 },
  hard: { label: "Khó", timeScale: 0.85, maxActiveCap: 3 },
};

/** Điểm: mỗi chú hề trúng = base + thưởng combo (tăng step mỗi cú liên tiếp, tối đa maxBonus) */
export const SCORE = { base: 10, comboStep: 2, comboMaxBonus: 20 } as const;

/**
 * Thông số từng kiểu chuyển động (góc tính bằng radian, 0 = thẳng đứng; mỗi số là khoảng [min, max] random).
 * - lean: nghiêng hẳn sang một bên        - sway: nghiêng + lắc lư nhẹ
 * - wobble: đứng giữa, lắc qua lắc lại mạnh - sweep: quét từ bên này sang bên kia khi đang ở ngoài
 * - zigzag: nghiêng + rung nhanh
 */
export const MOTIONS: Record<Exclude<MotionKind, "straight">, {
  base: readonly [number, number];
  swayAmp?: readonly [number, number];
  swayHz?: readonly [number, number];
  /** sweep: quét qua phía bên kia bao nhiêu so với góc ban đầu (1 = đối xứng) */
  cross?: readonly [number, number];
}> = {
  lean: { base: [0.25, 0.8] },
  sway: { base: [0.1, 0.5], swayAmp: [0.1, 0.25], swayHz: [1.2, 2.4] },
  wobble: { base: [0, 0.12], swayAmp: [0.3, 0.6], swayHz: [1.4, 2.8] },
  sweep: { base: [0.4, 0.75], cross: [0.6, 1.1] },
  zigzag: { base: [0.15, 0.55], swayAmp: [0.12, 0.22], swayHz: [3.5, 5] },
};

/** Góc nghiêng tối đa (radian, ~49°) — nghiêng hơn thì đầu bị miệng hộp che mất */
export const MAX_TILT = 0.85;

export const CONFIG = {
  boxCount: 5,
  /** Thời gian đầu bật lên / thụt xuống (ms) */
  riseMs: 220,
  fallMs: 200,
  /** Bảng LEVEL_PLAN tính cho camera; chơi bằng chuột/chạm thì nhân thời gian hiện với hệ số này */
  mouseShowFactor: 0.7,
  /** Không bật chú hề mới nếu ván còn ít hơn chừng này (ms) — không đủ thời gian để đấm */
  minTimeLeftToSpawnMs: 900,
  /** Cú đấm đến muộn quá chừng này (ms) so với khung hình hiện tại thì bỏ (kết quả AI quá cũ) */
  maxPunchAgeMs: 250,
  /** Trong chừng này (ms) sau khi chú hề bị đấm, cú đấm thứ hai vào đúng chỗ đó không bị tính là đấm trượt */
  duplicateWindowMs: 200,
  /** Khung hình cách nhau quá chừng này (ms) = máy/trình duyệt bị treo, phần đó không tính vào thời gian ván */
  suspendGapMs: 1000,
  /** Thời gian hiệu ứng bị đấm — choáng váng, sao bay quanh đầu (ms) */
  hitMs: 700,
  /** Câu trích dẫn hiện bao lâu (ms) */
  quoteMs: 2600,
  /** Toast gợi ý: hiện ngẫu nhiên mỗi 10–30 giây khi đang chơi (ms) */
  tipEveryMs: [10_000, 30_000] as [number, number],
  tipMs: 5000,
  /** Hiện câu trích dẫn mỗi N cú trúng (1 = mỗi cú) */
  quoteEvery: 1,
  /** Bán kính đầu so với chiều rộng hộp */
  headRadiusRatio: 0.42,
  /** (cũ) dung sai vùng trúng — Phần 50 bỏ: chỉ tính đúng vùng mặt cho cả chuột và camera */
  cameraHitTolerance: 1,
} as const;

/** Nhận diện cú đấm qua camera */
export const PUNCH = {
  /** Cửa sổ thời gian để đo tốc độ (ms) */
  windowMs: 120,
  /** Ngưỡng tốc độ ngang/dọc, đơn vị: chiều rộng màn hình mỗi giây */
  speed: { low: 2.6, medium: 1.9, high: 1.3 },
  /** Ngưỡng tay to lên (đấm thẳng vào camera), đơn vị: tỉ lệ tăng mỗi giây */
  grow: { low: 2.4, medium: 1.7, high: 1.2 },
  /** Nghỉ tối thiểu giữa 2 cú của cùng một tay (ms) — trước đây 320 ms */
  cooldownMs: 170,
  /**
   * Sau một cú đấm, tay phải "thu về" (chậm lại dưới tỉ lệ này của ngưỡng tốc độ, hoặc đổi hướng)
   * thì mới tính cú tiếp theo — chống một cú dài bị đếm thành nhiều cú.
   */
  rearmSpeedRatio: 0.45,
  /** Quá chừng này (ms) mà tay chưa thu về thì tự cho phép cú tiếp theo */
  rearmTimeoutMs: 450,
  /** Mất dấu tay ít hơn chừng này (ms) thì vẫn giữ lịch sử chuyển động */
  lostGraceMs: 200,
} as const;

export type Sensitivity = keyof typeof PUNCH.speed;

export const DEFAULT_ENEMIES: EnemyProfile[] = [
  { name: "DEADLINE", avatar: null },
  { name: "KPI", avatar: null },
  { name: "ÁP LỰC", avatar: null },
  { name: "HỌP HÀNH", avatar: null },
  { name: "TĂNG CA", avatar: null },
];

/** Tên mặc định của các bản cũ — người chơi chưa đổi tên thì tự chuyển sang tên mặc định mới */
export const OLD_DEFAULT_NAMES = ["Kẹt xe", "Hoá đơn", "Deadline", "Sếp hãm", "Hết tiền", "Họp hành", "Tắc đường"];

/** Màu dải nắp hộp + viền khung tên, hợp với màu áo từng chú hề */
export const ENEMY_COLORS = ["#ef4444", "#3b82f6", "#facc15", "#22c55e", "#a855f7"];

/**
 * Ảnh chú hề cho từng hộp (public/img/clowns, nền trong suốt, đã bỏ lò xo).
 * face: tâm mặt (x theo bề rộng, y theo chiều cao ảnh) và bán kính mặt (theo bề rộng) —
 * dùng để đặt mặt trùng vùng trúng đòn và để dán ảnh đối thủ tự chọn lên mặt.
 */
export const CLOWN_SPRITES = [
  { src: assetUrl("img/clowns/clown-1.webp"), face: { x: 0.485, y: 0.625, r: 0.217 } }, // cười híp mắt
  { src: assetUrl("img/clowns/clown-2.webp"), face: { x: 0.476, y: 0.592, r: 0.225 } }, // ngạc nhiên
  { src: assetUrl("img/clowns/clown-3.webp"), face: { x: 0.478, y: 0.625, r: 0.23 } }, // nháy mắt
  { src: assetUrl("img/clowns/clown-4.webp"), face: { x: 0.478, y: 0.558, r: 0.22 } }, // mỉm cười
  { src: assetUrl("img/clowns/clown-5.webp"), face: { x: 0.481, y: 0.561, r: 0.22 } }, // chống cằm
] as const;

/** Mặt chú hề chiếm bao nhiêu bán kính vùng trúng đòn (tóc xoăn toả ra ngoài) */
export const FACE_IN_HEAD = 0.75;

export const STORAGE_KEYS = {
  enemy: "punchcalm.enemy", // bản cũ: 1 đối thủ
  enemies: "punchcalm.enemies",
  muted: "punchcalm.muted",
  camera: "punchcalm.camera",
  mic: "punchcalm.mic",
  customQuotes: "punchcalm.customQuotes",
  remoteQuotes: "punchcalm.remoteQuotes",
  best: "punchcalm.best60", // kỷ lục ván 60 giây (bản cũ ván 3 phút lưu ở "punchcalm.best")
  /** Kỷ lục theo từng thời lượng: punchcalm.best.<giây> — không so ván 30 giây với ván 90 giây */
  bestPrefix: "punchcalm.best.",
  gameOptions: "punchcalm.gameOptions",
} as const;
