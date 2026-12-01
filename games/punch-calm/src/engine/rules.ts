import { DEFAULT_LEVEL_SHARES, DEFAULT_WARMUP_S, LEVEL_PLAN, MIN_TARGET_SIZE, type LevelPlan } from "../config";
import { defaultCombo, normalizeCombo, type ComboRules } from "./combo";

/**
 * Luật chơi theo từng sự kiện: độ khó động (Phần 48) và bộ danh hiệu sau mỗi lượt (Phần 47).
 * Logic thuần — kiểm thử được, lưu cùng hồ sơ sự kiện.
 */

export interface DifficultyRules {
  /** Giai đoạn khởi động (giây). Ván ngắn tự rút xuống tối đa 20% thời lượng. */
  warmupS: number;
  /** Các cấp; cấp đầu là khởi động */
  levels: LevelPlan[];
  /** Tỉ lệ chia thời gian sau khởi động cho các cấp 2..n (độ dài = levels.length − 1) */
  shares: number[];
  /** PERFECT HIT: bật/tắt và điểm thưởng */
  perfect: { enabled: boolean; bonus: number };
  /** Phần 53: hệ thống Combo (mốc, thưởng, quy tắc mất combo) — lưu riêng theo từng sự kiện */
  combo: ComboRules;
}

export function defaultRules(): DifficultyRules {
  return {
    warmupS: DEFAULT_WARMUP_S,
    levels: LEVEL_PLAN.map((l) => ({ ...l, motions: { ...l.motions } })),
    shares: [...DEFAULT_LEVEL_SHARES],
    perfect: { enabled: true, bonus: 5 },
    combo: defaultCombo(),
  };
}

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export function normalizeRules(raw: unknown): DifficultyRules {
  const d = defaultRules();
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const lv: any[] = Array.isArray(r.levels) && r.levels.length >= 2 && r.levels.length <= 8 ? r.levels : d.levels;
  const levels: LevelPlan[] = lv.map((l, i) => {
    const base = d.levels[Math.min(i, d.levels.length - 1)];
    return {
      name: typeof l?.name === "string" && l.name.trim() ? l.name.slice(0, 30) : base.name,
      banner: typeof l?.banner === "string" && l.banner.trim() ? l.banner.slice(0, 24) : base.banner,
      size: num(l?.size, MIN_TARGET_SIZE, 1.2, base.size),
      showMs: num(l?.showMs, 400, 5000, base.showMs),
      gapMs: num(l?.gapMs, 100, 3000, base.gapMs),
      maxActive: Math.round(num(l?.maxActive, 1, 3, base.maxActive)),
      motions: l?.motions && typeof l.motions === "object" ? { ...l.motions } : { ...base.motions },
      tiltScale: num(l?.tiltScale, 0, 1, base.tiltScale),
    };
  });
  // khởi động luôn chỉ 1 chú hề
  levels[0].maxActive = 1;
  let shares: number[] = Array.isArray(r.shares) ? r.shares.map((x: unknown) => num(x, 0.01, 1, 0.25)) : [];
  if (shares.length !== levels.length - 1) shares = Array.from({ length: levels.length - 1 }, (_, i) => d.shares[i] ?? 1);
  const sum = shares.reduce((a, b) => a + b, 0);
  shares = shares.map((x) => x / sum);
  return {
    warmupS: num(r.warmupS, 0, 60, d.warmupS),
    levels,
    shares,
    perfect: { enabled: r.perfect?.enabled !== false, bonus: Math.round(num(r.perfect?.bonus, 0, 50, d.perfect.bonus)) },
    combo: normalizeCombo(r.combo),
  };
}

/** Thời gian khởi động thực tế: không quá 20% thời lượng (ván ngắn vẫn có đủ các cấp) */
export function warmupMs(rules: DifficultyRules, durationMs: number): number {
  return Math.min(rules.warmupS * 1000, durationMs * 0.2);
}

// ---------------- Danh hiệu sau mỗi lượt (Phần 47) ----------------

export interface AwardTier {
  id: string;
  enabled: boolean;
  name: string;
  /** Điểm tối thiểu (chuẩn ván 60 giây). Mức cao nhất không có trần. */
  min: number;
  message: string;
  /** Màu chủ đạo màn chúc mừng */
  color: string;
  /** 1..5 — độ hoành tráng của hiệu ứng (pháo giấy, cúp, vương miện) */
  fx: number;
  /** Ảnh huy chương/cúp tuỳ chỉnh (mã ảnh), null = vẽ sẵn */
  medal: string | null;
}

export interface AwardRules {
  tiers: AwardTier[];
  /**
   * Thời lượng khác 60 giây:
   * - "normalized" (mặc định): ngưỡng nhân theo SỐ CƠ HỘI ghi điểm (số chú hề dự kiến xuất hiện) so với ván 60 giây.
   * - "fixed": dùng nguyên ngưỡng.
   * - "custom": dùng bảng ngưỡng riêng theo thời lượng (customMins[giây]).
   */
  durationMode: "normalized" | "fixed" | "custom";
  customMins: Record<string, number[]>;
  /** Đổi mỗi khi bộ danh hiệu thay đổi — lưu cùng mỗi lượt để mở lại vẫn đúng danh hiệu lúc trao */
  version: number;
}

export function defaultAwards(): AwardRules {
  const t = (id: string, name: string, min: number, color: string, fx: number, message: string): AwardTier => ({
    id,
    enabled: true,
    name,
    min,
    message,
    color,
    fx,
    medal: null,
  });
  return {
    durationMode: "normalized",
    customMins: {},
    version: 1,
    tiers: [
      t("rookie", "TÂN BINH QUYỀN ANH", 0, "#20b9f0", 1, "Chúc mừng bạn đã hoàn thành thử thách đầu tiên! Mọi nhà vô địch đều bắt đầu từ những cú đấm đầu tiên. Hãy tiếp tục luyện tập nhé!"),
      t("promising", "VÕ SĨ TRIỂN VỌNG", 200, "#22c55e", 2, "Tuyệt vời! Bạn đang sở hữu những phản xạ ấn tượng. Chỉ cần thêm một chút luyện tập, võ đài sẽ là của bạn!"),
      t("potential", "VÕ SĨ TIỀM NĂNG", 500, "#a855f7", 2, "Chúc mừng! Bạn đã đạt đến cấp độ Võ sĩ tiềm năng. Với phản xạ như thế này, bạn đã sẵn sàng bước vào đấu trường PUNCH CALM rồi đấy!"),
      t("heavy", "VÕ SĨ HẠNG NẶNG", 601, "#ff4262", 3, "Quá xuất sắc! Tốc độ, sự chính xác và phản xạ của bạn thật đáng kinh ngạc. Bạn đang trên đường trở thành một võ sĩ hạng nặng của PUNCH CALM!"),
      t("pro", "VÕ SĨ CHUYÊN NGHIỆP", 1001, "#f97316", 4, "Chúc mừng! Bạn đã chính thức chinh phục cấp độ Võ sĩ chuyên nghiệp. Một màn trình diễn đầy bản lĩnh với những cú đấm khiến đối thủ phải dè chừng!"),
      t("legend", "HUYỀN THOẠI VÕ ĐÀI", 1500, "#ffcc29", 5, "Không thể tin nổi! Bạn đã tạo nên một màn trình diễn đẳng cấp huyền thoại. Võ đài hôm nay đã tìm được chủ nhân thực sự!"),
    ],
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function normalizeAwards(raw: unknown): AwardRules {
  const d = defaultAwards();
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const src: any[] = Array.isArray(r.tiers) && r.tiers.length ? r.tiers.slice(0, 20) : d.tiers;
  const tiers: AwardTier[] = src.map((t, i) => ({
    id: typeof t?.id === "string" && t.id ? t.id.slice(0, 40) : `tier-${i}`,
    enabled: t?.enabled !== false,
    name: typeof t?.name === "string" && t.name.trim() ? t.name.trim().slice(0, 40) : `Danh hiệu ${i + 1}`,
    min: Math.round(num(t?.min, 0, 1_000_000, 0)),
    message: typeof t?.message === "string" ? t.message.slice(0, 400) : "",
    color: typeof t?.color === "string" && HEX.test(t.color) ? t.color : "#ffcc29",
    fx: Math.round(num(t?.fx, 1, 5, 1)),
    medal: typeof t?.medal === "string" && /^[a-z0-9-]{4,80}$/i.test(t.medal) ? t.medal : null,
  }));
  tiers.sort((a, b) => a.min - b.min);
  const customMins: Record<string, number[]> = {};
  if (r.customMins && typeof r.customMins === "object")
    for (const [k, v] of Object.entries(r.customMins)) if (Array.isArray(v)) customMins[k] = v.map((x) => Math.round(num(x, 0, 1_000_000, 0)));
  return {
    tiers,
    durationMode: ["normalized", "fixed", "custom"].includes(r.durationMode) ? r.durationMode : "normalized",
    customMins,
    version: Math.max(1, Math.round(num(r.version, 1, 1e9, 1))),
  };
}

/**
 * Kiểm tra bộ danh hiệu: ngưỡng phải tăng dần, không trùng (khoảng điểm không chồng lấn),
 * mức thấp nhất bắt đầu từ 0 (không bỏ trống). Trả về danh sách lỗi (rỗng = hợp lệ).
 */
export function validateAwards(a: AwardRules): string[] {
  const on = a.tiers.filter((t) => t.enabled);
  const errs: string[] = [];
  if (!on.length) errs.push("Cần ít nhất một danh hiệu đang bật.");
  else if (on[0].min !== 0) errs.push("Danh hiệu thấp nhất phải bắt đầu từ 0 điểm, nếu không sẽ có người không nhận được danh hiệu.");
  for (let i = 1; i < on.length; i++) if (on[i].min <= on[i - 1].min) errs.push(`“${on[i].name}” trùng ngưỡng với “${on[i - 1].name}”.`);
  return errs;
}

/** Khoảng điểm của từng danh hiệu (để hiển thị "0–199", "200–499", "≥ 1.500") */
export function tierRanges(a: AwardRules): { tier: AwardTier; min: number; max: number | null }[] {
  const on = a.tiers.filter((t) => t.enabled);
  return on.map((t, i) => ({ tier: t, min: t.min, max: on[i + 1] ? on[i + 1].min - 1 : null }));
}

export interface AwardResult {
  tier: AwardTier | null;
  /** Ngưỡng đã áp (sau khi chuẩn hoá theo thời lượng) */
  mins: number[];
  next: AwardTier | null;
  /** Điểm còn thiếu để đạt danh hiệu tiếp theo (null nếu đã cao nhất) */
  toNext: number | null;
}

/**
 * Danh hiệu cho một điểm số.
 * scale: hệ số ngưỡng theo thời lượng (1 cho ván 60 giây) — xem opportunityScale.
 */
export function awardFor(score: number, a: AwardRules, durationS = 60, scale = 1): AwardResult {
  const on = a.tiers.filter((t) => t.enabled);
  let mins = on.map((t) => t.min);
  if (durationS !== 60) {
    const custom = a.customMins[String(durationS)];
    if (a.durationMode === "custom" && custom && custom.length === on.length) mins = custom;
    else if (a.durationMode !== "fixed") mins = mins.map((m) => (m === 0 ? 0 : Math.round(m * scale)));
  }
  let idx = -1;
  for (let i = 0; i < on.length; i++) if (score >= mins[i]) idx = i;
  const tier = idx >= 0 ? on[idx] : null;
  const next = on[idx + 1] ?? null;
  return { tier, mins, next, toNext: next ? Math.max(0, mins[idx + 1] - score) : null };
}
