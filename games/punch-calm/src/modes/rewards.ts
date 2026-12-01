import type { RewardItem, RewardSettings } from "../challenge/schema";
import type { ModeStats } from "../engine/score";
import { probeHitsCircle, type PunchProbe, type Rect } from "./types";

/**
 * REWARD SYSTEM + POWER-UP SYSTEM — dùng chung cho mọi chế độ (Salary Hunter là chế độ chỉ có vật phẩm).
 * Quy tắc cứng:
 * - Vật phẩm có đúng một trạng thái: available → collected | expired. Đã collected / expired thì không bao giờ cộng lại.
 * - Chỉ collect() khi Game gọi với cú đấm hợp lệ trúng hitbox (Game đã kiểm khoá người chơi + id cú đấm).
 * - Ba hệ số tách riêng: damageMult (sát thương), scoreMult (điểm), rewardMult (giá trị thưởng).
 * - Không cộng dồn hệ số nếu chưa bật `stack`: lấy hệ số cao hơn + làm mới thời hạn.
 * - Tổng thưởng bị kẹp trong [0, maxTotal].
 */
export type ItemState = "available" | "collected" | "expired";

export interface LiveItem {
  uid: number;
  def: RewardItem;
  x: number;
  y: number;
  r: number;
  /** vị trí đích khi rơi ra (tung lên rồi rơi xuống) */
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  bornAt: number;
  /** tung xong lúc này (trước đó vẫn đấm được — vật phẩm đã AVAILABLE ngay khi xuất hiện) */
  landAt: number;
  expireAt: number;
  state: ItemState;
  doneAt: number;
  /** giá trị thực nhận (đã nhân GOLD) — để vẽ chữ bay */
  gained: number;
  dropped: boolean;
}

interface Boost {
  mult: number;
  /** hết hạn theo thời gian (performance.now), 0 = không dùng */
  until: number;
  /** còn bao nhiêu lượt (cú trúng / vật phẩm), -1 = không dùng */
  left: number;
  name: string;
  color: string;
}

export interface CollectResult {
  item: LiveItem;
  /** giá trị thưởng cộng (đã × GOLD, đã kẹp trần) */
  value: number;
  /** điểm thu thập (chưa nhân scoreMult — Game nhân) */
  points: number;
  /** hiệu ứng kích hoạt */
  activated: "power" | "gold" | "super" | null;
  energyFull: boolean;
}

const MAX_LIVE = 12;
const MAX_LOG = 300;

export class RewardSystem {
  readonly items: LiveItem[] = [];
  private uid = 1;
  private nextSpawnAt = 0;
  private spawnedOf = new Map<string, number>();
  damage: Boost = none();
  score: Boost = none();
  gold: Boost = none();
  energy = 0;
  /** các mục tiêu tránh đặt vật phẩm đè lên (vùng mục tiêu của chế độ) */
  avoid: Rect[] = [];
  area: Rect = { x: 0, y: 0, w: 1, h: 1 };
  unitPx = 40;

  constructor(
    readonly cfg: RewardSettings,
    private readonly rng: () => number,
    readonly stats: ModeStats,
  ) {}

  /** bật vật phẩm thưởng (rewards.enabled) hoặc chế độ Salary Hunter */
  get anyEnabled(): boolean {
    return this.cfg.enabled || this.cfg.powerEnabled;
  }

  private allowed(def: RewardItem): boolean {
    if (!def.enabled) return false;
    if (def.kind === "reward") return this.cfg.enabled;
    if (def.kind === "gold") return this.cfg.enabled;
    if (def.kind === "energy") return this.cfg.powerEnabled && this.cfg.energy.enabled;
    return this.cfg.powerEnabled;
  }

  /** chọn ngẫu nhiên theo trọng số (tôn trọng maxPerRound và appearFrom) */
  pick(frac: number, filter: (d: RewardItem) => boolean = () => true): RewardItem | null {
    const pool = this.cfg.items.filter(
      (d) => this.allowed(d) && d.weight > 0 && filter(d) && frac * 100 >= d.appearFrom && (d.maxPerRound === 0 || (this.spawnedOf.get(d.id) ?? 0) < d.maxPerRound),
    );
    const total = pool.reduce((a, d) => a + d.weight, 0);
    if (total <= 0) return null;
    let r = this.rng() * total;
    for (const d of pool) {
      r -= d.weight;
      if (r <= 0) return d;
    }
    return pool[pool.length - 1];
  }

  private place(r: number): { x: number; y: number } | null {
    const a = this.area;
    for (let k = 0; k < 14; k++) {
      const x = a.x + r + this.rng() * Math.max(1, a.w - 2 * r);
      const y = a.y + r + this.rng() * Math.max(1, a.h - 2 * r);
      const bad =
        this.avoid.some((o) => x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h) ||
        this.items.some((it) => it.state === "available" && (it.tx - x) ** 2 + (it.ty - y) ** 2 < (it.r + r) ** 2 * 1.4);
      if (!bad) return { x, y };
    }
    return null;
  }

  private sizeFor(def: RewardItem): number {
    const k = def.rarity === "epic" ? 1.25 : def.rarity === "rare" ? 1.1 : 1;
    return this.unitPx * k;
  }

  /** Thêm một vật phẩm (ngẫu nhiên vị trí). Trả về null nếu không còn chỗ / đủ số lượng. */
  spawn(def: RewardItem, now: number, lifeScale = 1): LiveItem | null {
    if (this.live() >= MAX_LIVE) return null;
    const r = this.sizeFor(def);
    const p = this.place(r);
    if (!p) return null;
    return this.add(def, now, p.x, p.y, p.x, p.y, 0, lifeScale, false);
  }

  private add(def: RewardItem, now: number, sx: number, sy: number, tx: number, ty: number, toss: number, lifeScale: number, dropped: boolean): LiveItem {
    this.spawnedOf.set(def.id, (this.spawnedOf.get(def.id) ?? 0) + 1);
    const it: LiveItem = {
      uid: this.uid++,
      def,
      x: sx,
      y: sy,
      r: this.sizeFor(def),
      tx,
      ty,
      sx,
      sy,
      bornAt: now,
      landAt: now + toss,
      expireAt: now + toss + def.lifeMs * lifeScale,
      state: "available",
      doneAt: 0,
      gained: 0,
      dropped,
    };
    this.items.push(it);
    return it;
  }

  live(): number {
    let n = 0;
    for (const it of this.items) if (it.state === "available") n++;
    return n;
  }

  /**
   * Phá xong mục tiêu → có thể rơi vật phẩm (theo tỉ lệ), tung lên từ (x,y) rồi rơi tới chỗ trống gần đó.
   * Thưởng KHÔNG tự cộng — người chơi phải đấm nhặt.
   */
  drop(x: number, y: number, special: boolean, now: number, frac: number, bossFinal = false): LiveItem[] {
    const d = this.cfg.drops;
    if (!d.enabled || !this.anyEnabled) return [];
    const out: LiveItem[] = [];
    if (bossFinal && d.bossItemId) {
      const def = this.cfg.items.find((i) => i.id === d.bossItemId && this.allowed(i));
      if (def) {
        const it = this.tossFrom(def, x, y, now);
        if (it) out.push(it);
      }
    }
    const chance = (special ? d.chanceSpecial : d.chanceNormal) / 100;
    if (this.rng() >= chance) return out;
    const n = special ? Math.max(1, Math.min(d.maxPerBreak, 1 + Math.floor(this.rng() * d.maxPerBreak))) : 1;
    for (let i = 0; i < n && out.length < d.maxPerBreak; i++) {
      const def = this.pick(frac, (it) => it.droppable);
      if (!def) break;
      const it = this.tossFrom(def, x, y, now);
      if (it) out.push(it);
    }
    return out;
  }

  private tossFrom(def: RewardItem, x: number, y: number, now: number): LiveItem | null {
    if (this.live() >= MAX_LIVE) return null;
    const r = this.sizeFor(def);
    const a = this.area;
    // rơi xuống vùng dưới / cạnh mục tiêu, không đè lên mục tiêu khác nếu tìm được chỗ
    let best: { x: number; y: number } | null = null;
    for (let k = 0; k < 12 && !best; k++) {
      const tx = clamp(x + (this.rng() - 0.5) * a.w * 0.5, a.x + r, a.x + a.w - r);
      const ty = clamp(y + a.h * (0.12 + this.rng() * 0.3), a.y + r, a.y + a.h - r);
      const bad =
        this.avoid.some((o) => tx + r > o.x && tx - r < o.x + o.w && ty + r > o.y && ty - r < o.y + o.h) ||
        this.items.some((it) => it.state === "available" && (it.tx - tx) ** 2 + (it.ty - ty) ** 2 < (it.r + r) ** 2);
      if (!bad) best = { x: tx, y: ty };
    }
    best ??= { x: clamp(x, a.x + r, a.x + a.w - r), y: clamp(a.y + a.h - r * 1.2, a.y + r, a.y + a.h - r) };
    return this.add(def, now, x, y, best.x, best.y, 450, 1, true);
  }

  /**
   * Mỗi khung: sinh vật phẩm ngẫu nhiên (nếu bật), hết hạn vật phẩm, hết hạn POWER / GOLD theo thời gian.
   * Trả về số vật phẩm vừa hết hạn.
   */
  update(now: number, frac: number, speed = 1): number {
    const sp = this.cfg.spawn;
    if (sp.enabled && this.anyEnabled && now >= this.nextSpawnAt) {
      this.nextSpawnAt = now + (sp.everyMs / Math.max(0.5, speed)) * (0.7 + this.rng() * 0.6);
      if (this.live() < sp.maxOnScreen) {
        const def = this.pick(frac);
        if (def) this.spawn(def, now);
      }
    }
    let expired = 0;
    for (const it of this.items) {
      if (it.state !== "available") continue;
      // vị trí khi đang tung (parabol)
      if (now < it.landAt) {
        const k = (now - it.bornAt) / Math.max(1, it.landAt - it.bornAt);
        it.x = it.sx + (it.tx - it.sx) * k;
        it.y = it.sy + (it.ty - it.sy) * k - Math.sin(Math.PI * k) * this.unitPx * 2.2;
      } else {
        it.x = it.tx;
        it.y = it.ty;
      }
      if (now >= it.expireAt) {
        it.state = "expired";
        it.doneAt = now;
        expired++;
        this.stats.itemsExpired++;
      }
    }
    // dọn vật phẩm đã xong hiệu ứng (giữ mảng nhỏ)
    for (let i = this.items.length - 1; i >= 0; i--) if (this.items[i].state !== "available" && now - this.items[i].doneAt > 1200) this.items.splice(i, 1);
    for (const b of [this.damage, this.score, this.gold]) if (b.until && now >= b.until) Object.assign(b, none());
    return expired;
  }

  /** Vật phẩm AVAILABLE bị cú đấm trúng (gần tâm nhất). Không đổi trạng thái. */
  hitTest(p: PunchProbe, now: number): LiveItem | null {
    let best: LiveItem | null = null;
    let bd = Infinity;
    for (const it of this.items) {
      if (it.state !== "available" || now >= it.expireAt) continue;
      if (!probeHitsCircle(p, it.x, it.y, it.r)) continue;
      const d = (p.x - it.x) ** 2 + (p.y - it.y) ** 2;
      if (d < bd) {
        bd = d;
        best = it;
      }
    }
    return best;
  }

  /** Thu thập (CHỈ một lần). Trả về null nếu vật phẩm không còn AVAILABLE. */
  collect(it: LiveItem, now: number, elapsedMs: number): CollectResult | null {
    if (it.state !== "available") return null;
    it.state = "collected";
    it.doneAt = now;
    const s = this.stats;
    const def = it.def;
    let value = 0;
    let activated: CollectResult["activated"] = null;
    let energyFull = false;
    if (def.kind === "reward") {
      const mult = this.consume(this.gold, now);
      value = Math.max(0, Math.min(def.value * mult, this.cfg.maxTotal - s.rewardTotal));
      value = Math.round(value);
      s.rewardTotal += value;
      if (def.category === "salary") s.salaryTotal += value;
      else s.bonusTotal += value;
    } else if (def.kind === "power") {
      this.boost(this.damage, def.damageMult, def.name, def.color, now, this.cfg.power);
      this.boost(this.score, def.scoreMult, def.name, def.color, now, this.cfg.power);
      s.powerUps++;
      activated = "power";
    } else if (def.kind === "gold") {
      this.boost(this.gold, def.rewardMult, def.name, def.color, now, this.cfg.gold);
      s.goldBoosts++;
      activated = "gold";
    } else if (def.kind === "energy") {
      this.energy = Math.min(this.cfg.energy.max, this.energy + def.energy);
      if (this.energy >= this.cfg.energy.max) {
        energyFull = true;
        this.superPunch(now);
        activated = "super";
      }
    } else if (def.kind === "super") {
      this.superPunch(now);
      activated = "super";
    }
    it.gained = value;
    s.itemsCollected++;
    const b = (s.byItem[def.id] ??= { name: def.name, count: 0, value: 0 });
    b.count++;
    b.value += value;
    s.maxMultiplier = Math.max(s.maxMultiplier, this.damage.mult, this.score.mult, this.gold.mult);
    if (s.log.length < MAX_LOG) s.log.push({ t: Math.round(elapsedMs), item: def.name, kind: def.kind, value, points: def.points });
    return { item: it, value, points: def.points, activated, energyFull };
  }

  /** SUPER PUNCH: năng lượng về 0, hệ số sức mạnh (sát thương + điểm, KHÔNG nhân thưởng) theo cấu hình */
  superPunch(now: number): void {
    const e = this.cfg.energy;
    this.energy = 0;
    const dur = { mode: e.mode, seconds: e.seconds, punches: e.punches, stack: false };
    this.boost(this.damage, e.multiplier, "SUPER PUNCH", "#ef4444", now, dur);
    this.boost(this.score, e.multiplier, "SUPER PUNCH", "#ef4444", now, dur);
    this.stats.superPunches++;
    this.stats.maxMultiplier = Math.max(this.stats.maxMultiplier, e.multiplier);
  }

  private boost(b: Boost, mult: number, name: string, color: string, now: number, d: { mode: "time" | "punches"; seconds: number; punches: number; stack?: boolean }): void {
    if (mult <= 1) return;
    const active = b.mult > 1;
    // mặc định KHÔNG nhân chồng: dùng hệ số cao hơn; chỉ nhân chồng khi quản trị bật, tối đa x8
    const next = active && d.stack ? Math.min(8, b.mult * mult) : Math.max(active ? b.mult : 1, mult);
    if (next !== b.mult || mult >= b.mult) {
      b.name = name;
      b.color = color;
    }
    b.mult = next;
    // làm mới thời hạn theo cấu hình
    if (d.mode === "time") {
      b.until = now + d.seconds * 1000;
      b.left = -1;
    } else {
      b.until = 0;
      b.left = d.punches;
    }
  }

  /** Hệ số hiện hành của một boost; nếu hiệu lực theo lượt thì TRỪ một lượt. */
  private consume(b: Boost, now: number): number {
    if (b.mult <= 1) return 1;
    if (b.until && now >= b.until) {
      Object.assign(b, none());
      return 1;
    }
    const m = b.mult;
    if (b.left > 0 && --b.left === 0) Object.assign(b, none());
    return m;
  }

  /** Hệ số cho MỘT cú trúng mục tiêu: trả về sát thương / điểm và trừ lượt nếu tính theo cú. */
  punchMultipliers(now: number): { damage: number; score: number } {
    return { damage: this.consume(this.damage, now), score: this.consume(this.score, now) };
  }

  /** Xem hệ số (không trừ lượt) — cho HUD */
  peek(now: number): { damage: Boost; score: Boost; gold: Boost; energy: number; energyMax: number; nowMs: number } {
    for (const b of [this.damage, this.score, this.gold]) if (b.until && now >= b.until) Object.assign(b, none());
    return { damage: this.damage, score: this.score, gold: this.gold, energy: this.energy, energyMax: this.cfg.energy.max, nowMs: now };
  }

  /** Tạm dừng / mất camera: vật phẩm đang hiện bị huỷ (không tính hết hạn), boost theo thời gian được giữ nguyên thời lượng còn lại */
  cancel(now: number): void {
    for (const it of this.items) if (it.state === "available") {
      it.state = "expired";
      it.doneAt = now - 2000;
    }
    this.pausedAt = now;
  }
  private pausedAt = 0;
  /** chơi tiếp: dời hạn boost theo thời gian đã dừng */
  resume(now: number): void {
    if (!this.pausedAt) return;
    const gap = now - this.pausedAt;
    for (const b of [this.damage, this.score, this.gold]) if (b.until) b.until += gap;
    this.nextSpawnAt += gap;
    this.pausedAt = 0;
  }

  /** Salary Hunter theo đợt: rải n vật phẩm một lúc */
  wave(n: number, now: number, frac: number, lifeScale = 1): number {
    let k = 0;
    for (let i = 0; i < n; i++) {
      const def = this.pick(frac);
      if (def && this.spawn(def, now, lifeScale)) k++;
    }
    return k;
  }

  /** Vật phẩm đặc biệt kế tiếp sắp được phép xuất hiện (cho HUD "mục tiêu tiếp theo") */
  nextSpecial(frac: number): RewardItem | null {
    const up = this.cfg.items
      .filter((d) => this.allowed(d) && d.weight > 0 && d.appearFrom > frac * 100)
      .sort((a, b) => a.appearFrom - b.appearFrom);
    return up[0] ?? null;
  }
}

function none(): Boost {
  return { mult: 1, until: 0, left: -1, name: "", color: "#fff" };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Định dạng tiền thưởng kiểu Việt Nam: 100.000 */
export function formatMoney(v: number, unit = ""): string {
  const s = Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return unit ? `${s} ${unit}` : s;
}

/** Bảng thời hạn boost cho HUD: "x2 · 3.4s" hoặc "x2 · 3 cú" */
export function boostLabel(b: { mult: number; until: number; left: number }, now: number, unit = "cú"): string {
  if (b.mult <= 1) return "";
  if (b.until) return `x${b.mult} · ${Math.max(0, (b.until - now) / 1000).toFixed(1)}s`;
  return `x${b.mult} · ${b.left} ${unit}`;
}
