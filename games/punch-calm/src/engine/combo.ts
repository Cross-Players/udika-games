/**
 * PHẦN 53 — HỆ THỐNG COMBO: cấu hình (theo từng sự kiện) và bộ đếm mốc thưởng.
 * Logic thuần, không đụng DOM/âm thanh → kiểm thử tự động được.
 */

/** Kiểu hiệu ứng của mốc — mỗi mốc một thiết kế riêng, ấn tượng tăng dần */
export type ComboFx = "stars" | "lightning" | "super" | "speed" | "fire" | "crown";
export const COMBO_FX_LABELS: Record<ComboFx, string> = {
  stars: "Ngôi sao",
  lightning: "Tia sét",
  super: "Siêu sao + quà",
  speed: "Tăng tốc",
  fire: "Lửa + ánh sáng",
  crown: "Vương miện + pháo giấy",
};

export interface ComboTier {
  /** Số cú trúng liên tiếp để đạt mốc */
  at: number;
  /** Tên hiển thị lớn, VD "SUPER COMBO!" */
  title: string;
  /** Dòng cổ vũ nhỏ, VD "Chuỗi đấm xuất sắc!" */
  cheer: string;
  /** Điểm thưởng thêm (ngoài điểm cú đấm) */
  bonus: number;
  color: string;
  fx: ComboFx;
  /** Câu đọc tiếng Việt / tiếng Anh */
  voiceVi: string;
  voiceEn: string;
}

/**
 * Quy tắc mất combo:
 * - whiff: đấm trượt (chỉ khi lúc đó có chú hề đấm được — vung tay lúc chưa có chú nào không tính)
 * - miss: để chú hề thụt vào mà không đấm
 * - either: một trong hai (mặc định)
 * - timeout: chỉ mất khi quá `timeoutS` giây không ghi điểm (tính theo đồng hồ ván, tạm dừng không tính)
 */
export type ComboReset = "whiff" | "miss" | "either" | "timeout";

export interface ComboRules {
  enabled: boolean;
  tiers: ComboTier[];
  reset: ComboReset;
  timeoutS: number;
  /** Số lần tối đa nhận thưởng của MỖI mốc trong một ván (0 = không giới hạn; 1 = chỉ lần đầu) */
  maxAwardsPerTier: number;
  /** Tổng điểm thưởng combo tối đa trong một ván (0 = không giới hạn) */
  maxBonusTotal: number;
  /** Thời gian hiện thông báo (ms) */
  displayMs: number;
  /** Ngôn ngữ giọng cổ vũ */
  language: "vi" | "en";
  voice: boolean;
  /** "simple": chỉ chữ, không pháo giấy/glow — cho máy yếu */
  fxLevel: "full" | "simple";
}

export function defaultComboTiers(): ComboTier[] {
  return [
    { at: 5, title: "PERFECT!", cheer: "Hoàn hảo!", bonus: 0, color: "#ff4fb8", fx: "stars", voiceVi: "Tuyệt vời!", voiceEn: "Perfect!" },
    { at: 8, title: "MEGA COMBO!", cheer: "Phản xạ siêu đỉnh!", bonus: 0, color: "#ff8a1f", fx: "lightning", voiceVi: "Mega Combo!", voiceEn: "Mega Combo!" },
    { at: 10, title: "SUPER COMBO!", cheer: "Chuỗi đấm xuất sắc!", bonus: 50, color: "#ffcc29", fx: "super", voiceVi: "Quá xuất sắc!", voiceEn: "Super Combo!" },
    { at: 15, title: "UNSTOPPABLE!", cheer: "Không thể ngăn cản!", bonus: 75, color: "#38d9ff", fx: "speed", voiceVi: "Không thể ngăn cản!", voiceEn: "Unstoppable!" },
    { at: 20, title: "MONSTER COMBO!", cheer: "Bùng nổ sức mạnh!", bonus: 100, color: "#ff5a36", fx: "fire", voiceVi: "Bạn thật đỉnh!", voiceEn: "Monster Combo!" },
    { at: 30, title: "LEGENDARY!", cheer: "Huyền thoại võ đài!", bonus: 200, color: "#ffd84a", fx: "crown", voiceVi: "Huyền thoại!", voiceEn: "Legendary!" },
  ];
}

export function defaultCombo(): ComboRules {
  return {
    enabled: true,
    tiers: defaultComboTiers(),
    reset: "either",
    timeoutS: 3,
    maxAwardsPerTier: 0,
    maxBonusTotal: 0,
    displayMs: 1000,
    language: "vi",
    voice: true,
    fxLevel: "full",
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const txt = (v: unknown, d: string, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
export const MAX_COMBO_TIERS = 12;

/** Làm sạch cấu hình đọc từ bộ nhớ / file nhập. Mốc trùng số bị bỏ, sắp xếp tăng dần. Không ném lỗi. */
export function normalizeCombo(raw: unknown): ComboRules {
  const d = defaultCombo();
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  let tiers: ComboTier[] = d.tiers;
  if (Array.isArray(r.tiers)) {
    const seen = new Set<number>();
    tiers = [];
    for (const t of r.tiers.slice(0, MAX_COMBO_TIERS * 2)) {
      if (!t || typeof t !== "object") continue;
      const at = Math.round(Number(t.at));
      // mốc ngoài 2..999 là cấu hình sai → bỏ (không kẹp thành mốc khác người tổ chức không đặt)
      if (!Number.isFinite(at) || at < 2 || at > 999 || seen.has(at)) continue;
      seen.add(at);
      tiers.push({
        at,
        title: txt(t.title, "", 24) || `COMBO ×${at}`,
        cheer: txt(t.cheer, "", 40),
        bonus: Math.round(num(t.bonus, 0, 10000, 0)),
        color: typeof t.color === "string" && HEX.test(t.color) ? t.color.toLowerCase() : "#ffcc29",
        fx: oneOf(t.fx, ["stars", "lightning", "super", "speed", "fire", "crown"] as const, "stars"),
        voiceVi: txt(t.voiceVi, "", 40),
        voiceEn: txt(t.voiceEn, "", 40),
      });
    }
    tiers.sort((a, b) => a.at - b.at);
    tiers = tiers.slice(0, MAX_COMBO_TIERS);
  }
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : d.enabled,
    tiers,
    reset: oneOf(r.reset, ["whiff", "miss", "either", "timeout"] as const, d.reset),
    timeoutS: num(r.timeoutS, 1, 30, d.timeoutS),
    maxAwardsPerTier: Math.round(num(r.maxAwardsPerTier, 0, 99, d.maxAwardsPerTier)),
    maxBonusTotal: Math.round(num(r.maxBonusTotal, 0, 100000, d.maxBonusTotal)),
    displayMs: Math.round(num(r.displayMs, 600, 2000, d.displayMs)),
    language: oneOf(r.language, ["vi", "en"] as const, d.language),
    voice: typeof r.voice === "boolean" ? r.voice : d.voice,
    fxLevel: oneOf(r.fxLevel, ["full", "simple"] as const, d.fxLevel),
  };
}

/** Chữ ký ngắn của thể lệ combo — lưu kèm kết quả để biết ván nào chơi theo luật nào (giải đấu) */
export function comboSignature(c: ComboRules): string {
  const s = JSON.stringify([c.enabled, c.reset, c.timeoutS, c.maxAwardsPerTier, c.maxBonusTotal, c.tiers.map((t) => [t.at, t.bonus])]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Mốc vừa đạt trong một cú trúng */
export interface ComboMilestone {
  tier: ComboTier;
  /** Điểm thưởng thực nhận (có thể < tier.bonus do giới hạn) */
  bonus: number;
}
