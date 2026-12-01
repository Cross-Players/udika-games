import { SCORE } from "../config";
import { defaultCombo, type ComboMilestone, type ComboRules } from "./combo";

export type Hand = "left" | "right" | "mouse";

/** Kết quả một ván — HUD, màn hình kết quả và mọi thứ lưu về sau đều lấy từ đây (một nguồn duy nhất). */
export interface RoundStats {
  score: number;
  combo: number;
  maxCombo: number;
  /** Chú hề đã xuất hiện hợp lệ (không tính chú bị huỷ vì tạm dừng / lỗi camera / hết giờ) */
  targetsShown: number;
  /** Chú hề bị huỷ do tạm dừng, lỗi camera, hết giờ — không tính vào mẫu số */
  targetsCancelled: number;
  targetsHit: number;
  targetsMissed: number;
  /** Cú đấm hợp lệ (trong lúc đang chơi) */
  punches: number;
  /** Cú đấm không trúng chú hề nào */
  whiffs: number;
  /** Cú đấm thứ hai vào chú hề vừa bị đấm (VD hai tay cùng lúc) — không cộng điểm, không tính trượt */
  duplicates: number;
  /** Cú PERFECT (trúng vùng giữa mặt, gần mũi) — nằm trong targetsHit, không phải lần tính thứ hai */
  perfects: number;
  hitsLeft: number;
  hitsRight: number;
  hitsMouse: number;
  /** Thời gian từ lúc chú hề bắt đầu bật ra tới lúc trúng (ms) — có cả độ trễ camera/AI/màn hình */
  reactionMs: number[];
  /** Số cú trúng theo từng cấp */
  hitsByLevel: number[];
  /** Phần 53 — tách điểm: score = baseScore + perfectBonus + comboBonus */
  baseScore: number;
  /** Điểm thưởng độ chính xác (PERFECT HIT gần mũi) */
  perfectBonus: number;
  /** Điểm thưởng các mốc combo */
  comboBonus: number;
  /** Số lần đạt từng mốc combo: "10" → 2 */
  comboMilestones: Record<string, number>;
  /** Số lần chuỗi combo bị mất */
  comboBreaks: number;
  /** Điểm thưởng của chế độ chơi (phá xong mục tiêu, khối đặc biệt, chiến thắng, thời gian còn lại, điểm thu thập vật phẩm) */
  modeBonus: number;
  /** Đấm trúng CÁI GÌ, bao nhiêu lần: nhãn mục tiêu → số cú trúng (+ số lần phá vỡ). Mọi trò. */
  hitsBy?: Record<string, { label: string; color: string; hits: number; broke: number }>;
  /** Chỉ số riêng của các chế độ mới (Boxing Bag, Target Rush, Smash Breaker, Boss Fight, Salary Hunter) */
  ext?: ModeStats;
}

/**
 * HAI CHỈ SỐ TÁCH RIÊNG:
 * - ĐIỂM (RoundStats.score): điểm trò chơi / điểm phá huỷ — giải "Võ sĩ mạnh nhất";
 * - LƯƠNG THƯỞNG (rewardTotal): tiền ẢO thu thập từ vật phẩm — giải "Thợ săn lương thưởng". KHÔNG cộng vào điểm.
 */
export interface ModeStats {
  mode: string;
  /** tổng sát thương gây ra */
  damage: number;
  /** số mục tiêu đã phá (bao bay đi / khối vỡ / giai đoạn Boss) */
  destroyed: number;
  /** thắng (dọn sạch / hạ Boss / đủ số cú) trước khi hết giờ */
  won: boolean;
  /** thời điểm thắng (ms đã chơi), 0 = không thắng */
  wonAtMs: number;
  /** cú đấm nhầm mục tiêu đang tắt (Target Rush) / đấm vào Boss khi đang thủ */
  wrong: number;
  blocked: number;
  rewardTotal: number;
  salaryTotal: number;
  bonusTotal: number;
  itemsCollected: number;
  itemsExpired: number;
  /** giá trị theo vật phẩm: id → {name, count, value} */
  byItem: Record<string, { name: string; count: number; value: number }>;
  powerUps: number;
  superPunches: number;
  goldBoosts: number;
  /** cao nhất đạt được */
  maxMultiplier: number;
  /** lịch sử thu thập (giới hạn 300 dòng) — để đối soát */
  log: { t: number; item: string; kind: string; value: number; points: number }[];
}

export function emptyModeStats(mode: string): ModeStats {
  return { mode, damage: 0, destroyed: 0, won: false, wonAtMs: 0, wrong: 0, blocked: 0, rewardTotal: 0, salaryTotal: 0, bonusTotal: 0, itemsCollected: 0, itemsExpired: 0, byItem: {}, powerUps: 0, superPunches: 0, goldBoosts: 0, maxMultiplier: 1, log: [] };
}

export function emptyStats(levels: number): RoundStats {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    targetsShown: 0,
    targetsCancelled: 0,
    targetsHit: 0,
    targetsMissed: 0,
    punches: 0,
    whiffs: 0,
    duplicates: 0,
    perfects: 0,
    hitsLeft: 0,
    hitsRight: 0,
    hitsMouse: 0,
    reactionMs: [],
    hitsByLevel: Array.from({ length: levels }, () => 0),
    baseScore: 0,
    perfectBonus: 0,
    comboBonus: 0,
    comboMilestones: {},
    comboBreaks: 0,
    modeBonus: 0,
    hitsBy: {},
  };
}

/** Điểm cho cú trúng thứ `combo` liên tiếp (combo bắt đầu từ 1) */
export function pointsFor(combo: number): number {
  return SCORE.base + Math.min((combo - 1) * SCORE.comboStep, SCORE.comboMaxBonus);
}

/**
 * Bộ tính điểm. Mọi quy tắc "một chú hề chỉ tính một lần", "một cú đấm chỉ tính một lần"
 * được kiểm ở đây, không phụ thuộc vào renderer hay camera.
 */
export class ScoreEngine {
  stats: RoundStats;
  private scoredTargets = new Set<number>();
  private seenPunches = new Set<number>();
  /** Chỉ cộng điểm khi mở khoá (đang chơi). Tạm dừng / khôi phục camera / hết giờ → khoá. */
  locked = true;
  /** Thể lệ combo của sự kiện — Game gán lúc bắt đầu ván, không đổi giữa ván */
  combo: ComboRules = defaultCombo();
  /** Mốc đã thưởng trong CHUỖI hiện tại (mất combo → xoá, chuỗi mới nhận lại được) */
  private chainAwarded = new Set<number>();
  /** Số lần đã NHẬN THƯỞNG của từng mốc trong ván (cho giới hạn) */
  private paidByAt = new Map<number, number>();
  /** Đồng hồ ván (ms, không tính tạm dừng) — cho quy tắc mất combo theo thời gian */
  private clockMs = 0;
  private lastHitMs = 0;
  /** Chi tiết cú trúng gần nhất: điểm từng phần và các mốc vừa đạt */
  last: { base: number; perfect: number; comboBonus: number; milestones: ComboMilestone[] } | null = null;

  constructor(private readonly levels: number) {
    this.stats = emptyStats(levels);
  }

  /** Ghi một cú trúng vào bảng "đấm trúng cái gì" (gọi SAU khi cú trúng đã được tính điểm) */
  tally(label: string, color: string, broke = false): void {
    if (this.locked) return; // hết giờ / tạm dừng / mất camera → không ghi thống kê (đồng bộ với điểm)
    const key = (label || "?").trim().toLowerCase();
    const m = (this.stats.hitsBy ??= {});
    const r = (m[key] ??= { label: label || "?", color, hits: 0, broke: 0 });
    r.hits++;
    if (broke) r.broke++;
  }

  reset(): void {
    this.stats = emptyStats(this.levels);
    this.scoredTargets.clear();
    this.seenPunches.clear();
    this.locked = true;
    this.chainAwarded.clear();
    this.paidByAt.clear();
    this.clockMs = 0;
    this.lastHitMs = 0;
    this.last = null;
  }

  /** Ghi nhận một cú đấm. Trả về false nếu cú này đã được xử lý (trùng punch ID) hoặc đang khoá. */
  registerPunch(punchId: number): boolean {
    if (this.locked || this.seenPunches.has(punchId)) return false;
    this.seenPunches.add(punchId);
    this.stats.punches++;
    return true;
  }

  targetShown(): void {
    if (!this.locked) this.stats.targetsShown++;
  }

  targetCancelled(): void {
    this.stats.targetsCancelled++;
    this.stats.targetsShown = Math.max(0, this.stats.targetsShown - 1);
  }

  /** Cộng điểm cho chú hề targetId. Trả về số điểm cộng, 0 nếu không hợp lệ (đã tính rồi / đang khoá). */
  /**
   * perfectBonus: điểm thưởng thêm cho cú PERFECT (0 = không thưởng). Vẫn là MỘT lần ghi điểm cho mục tiêu.
   */
  /**
   * basePoints: điểm gốc theo chế độ (không có → bảng điểm Punch Clown theo combo). scoreMult: hệ số ĐIỂM (POWER) —
   * chỉ nhân điểm gốc, không nhân thưởng combo / PERFECT.
   */
  hit(targetId: number, hand: Hand, reactionMs: number, level: number, perfectBonus = 0, basePoints?: number, scoreMult = 1): number {
    if (this.locked || this.scoredTargets.has(targetId)) return 0;
    this.scoredTargets.add(targetId);
    const s = this.stats;
    s.targetsHit++;
    s.combo++; // đúng +1 cho mỗi chú hề — hai tay trúng hai chú = hai lần gọi = +2
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    const base = Math.max(0, Math.round((basePoints ?? pointsFor(s.combo)) * Math.max(1, scoreMult)));
    const perfect = Math.max(0, perfectBonus);
    if (perfect > 0) s.perfects++;
    const milestones = this.crossMilestones();
    const comboBonus = milestones.reduce((a, m) => a + m.bonus, 0);
    s.baseScore += base;
    s.perfectBonus += perfect;
    s.comboBonus += comboBonus;
    const pts = base + perfect + comboBonus;
    s.score += pts;
    this.lastHitMs = this.clockMs;
    this.last = { base, perfect, comboBonus, milestones };
    if (hand === "left") s.hitsLeft++;
    else if (hand === "right") s.hitsRight++;
    else s.hitsMouse++;
    if (reactionMs > 0) s.reactionMs.push(Math.round(reactionMs));
    if (s.hitsByLevel[level] !== undefined) s.hitsByLevel[level]++;
    return pts;
  }

  /**
   * Mọi mốc ≤ combo hiện tại mà chuỗi này chưa nhận → nhận (không bỏ sót khi tăng nhiều một lúc,
   * không nhận lại ở cùng một chuỗi). Điểm thưởng bị giới hạn theo thể lệ, nhưng mốc vẫn được ghi nhận.
   */
  private crossMilestones(): ComboMilestone[] {
    const c = this.combo;
    const s = this.stats;
    if (!c.enabled) return [];
    const out: ComboMilestone[] = [];
    for (const tier of c.tiers) {
      if (tier.at > s.combo) break;
      if (this.chainAwarded.has(tier.at)) continue;
      this.chainAwarded.add(tier.at);
      const key = String(tier.at);
      s.comboMilestones[key] = (s.comboMilestones[key] ?? 0) + 1;
      const paid = this.paidByAt.get(tier.at) ?? 0;
      let bonus = tier.bonus;
      if (c.maxAwardsPerTier > 0 && paid >= c.maxAwardsPerTier) bonus = 0;
      if (c.maxBonusTotal > 0) bonus = Math.max(0, Math.min(bonus, c.maxBonusTotal - s.comboBonus - out.reduce((a, m) => a + m.bonus, 0)));
      if (bonus > 0) this.paidByAt.set(tier.at, paid + 1);
      out.push({ tier, bonus });
    }
    return out;
  }

  /** Mất chuỗi: combo về 0, ĐIỂM GIỮ NGUYÊN. Trả về true nếu thật sự có chuỗi bị mất. */
  private breakCombo(): boolean {
    this.chainAwarded.clear();
    if (this.stats.combo === 0) return false;
    this.stats.combo = 0;
    this.stats.comboBreaks++;
    return true;
  }

  /**
   * Gọi mỗi khung hình với thời gian đã chơi (ms). Quy tắc "timeout": quá N giây không ghi điểm → mất combo.
   * Trả về true nếu combo vừa bị mất (để HUD cập nhật).
   */
  tick(elapsedMs: number): boolean {
    this.clockMs = elapsedMs;
    if (this.locked || this.combo.reset !== "timeout" || this.stats.combo === 0) return false;
    if (elapsedMs - this.lastHitMs <= this.combo.timeoutS * 1000) return false;
    return this.breakCombo();
  }

  /**
   * Cú đấm không trúng mặt chú hề nào. `hadTarget`: lúc đó có chú hề đấm được không —
   * vung tay khi chưa có chú nào không làm mất combo. Trả về true nếu combo bị mất.
   */
  /** Né đòn: bị găng đánh trúng — luôn mất chuỗi (đúng luật trò), điểm giữ nguyên */
  hurt(): boolean {
    if (this.locked) return false;
    this.stats.targetsMissed++;
    return this.breakCombo();
  }

  whiff(hadTarget = true): boolean {
    if (this.locked) return false;
    this.stats.whiffs++;
    const r = this.combo.reset;
    return hadTarget && (r === "whiff" || r === "either") ? this.breakCombo() : false;
  }

  /** Điểm thưởng của chế độ (phá xong, đặc biệt, thắng...). Không đổi combo. */
  bonus(points: number): number {
    if (this.locked || !(points > 0)) return 0;
    const p = Math.min(Math.round(points), 1e9);
    this.stats.modeBonus += p;
    this.stats.score += p;
    return p;
  }

  /** Thưởng chiến thắng được cộng NGAY SAU khi khoá điểm lúc kết thúc */
  finalBonus(points: number): number {
    if (!(points > 0)) return 0;
    const p = Math.min(Math.round(points), 1e9);
    this.stats.modeBonus += p;
    this.stats.score += p;
    return p;
  }

  duplicate(): void {
    if (!this.locked) this.stats.duplicates++;
  }

  /** Chú hề thụt vào mà không bị đấm → mất combo (theo thể lệ). Bị huỷ do tạm dừng / mất camera KHÔNG đi qua đây. */
  targetMissed(): boolean {
    if (this.locked) return false;
    this.stats.targetsMissed++;
    const r = this.combo.reset;
    return r === "miss" || r === "either" ? this.breakCombo() : false;
  }
}

/** Tỉ lệ đánh trúng = cú trúng / cú đấm hợp lệ (không tính cú trùng). null nếu chưa đấm cú nào. */
export function accuracy(s: RoundStats): number | null {
  const valid = s.punches - s.duplicates;
  return valid > 0 ? s.targetsHit / valid : null;
}

/** Tỉ lệ hoàn thành = chú hề trúng / chú hề xuất hiện hợp lệ. null nếu chưa có chú nào. */
export function completion(s: RoundStats): number | null {
  return s.targetsShown > 0 ? s.targetsHit / s.targetsShown : null;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}
