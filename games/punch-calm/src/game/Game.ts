import { lockQuality } from "../render/quality";
import { currentProfile, env } from "../perf/runtime";
import { DEFAULT_RIMS } from "../theme/theme";
import { dark, light } from "../art/party";
import { preloadFonts } from "../ui/fonts";
import { fmtNum, t as tr } from "../i18n";
import { CONFIG, DEFAULT_DURATION_S, LEVEL_PLAN, STORAGE_KEYS, type DifficultyMode } from "../config";
import type { InputSource } from "../input/InputSource";
import type { Renderer } from "../render/renderer";
import type { PunchEvent } from "../types";
import type { Hud } from "../ui/hud";
import type { ComboMilestone } from "../engine/combo";
import { latency } from "../input/latency";
import { CharacterSet } from "../character/runtime";
import { CastPicker } from "../character/character";
import type { QuoteToast } from "../ui/quoteToast";
import { randomQuote } from "../data/quoteSource";
import { sfx } from "../audio/sfx";
import { BoxManager } from "./BoxManager";
import { resolvePunch } from "./resolvePunch";
import { DEFAULT_HIT } from "./BoxManager";
import { PlayClock } from "../engine/clock";
import { paramsAt } from "../engine/difficulty";
import { ScoreEngine, type RoundStats } from "../engine/score";
import { createRng, randomSeed } from "../engine/rng";
import { breadcrumb, logError } from "../telemetry/errorLog";
import { ContentPicker, defaultTheme, type Theme } from "../theme/theme";
import { defaultRules, type DifficultyRules } from "../engine/rules";
import { levelStarts, type LevelParams } from "../engine/difficulty";
import type { Challenge } from "../challenge/schema";
import { createMode } from "../modes/registry";
import type { ModeEngine, PunchProbe, Rect } from "../modes/types";
import { RewardSystem } from "../modes/rewards";
import { SalaryHunterMode } from "../modes/hunt";
import { drawItems } from "../modes/itemsDraw";
import { emptyModeStats } from "../engine/score";
import { StageBackdrop } from "../modes/stage";
import { GAME_TONE, zones } from "../ui/tokens";

/**
 * Trạng thái ván: menu → countdown → playing ⇄ (paused | recovering) → over.
 * Chỉ Game đổi trạng thái; camera/UI chỉ báo sự kiện vào (pause, setCameraHealth...).
 */
export type GameState = "menu" | "countdown" | "playing" | "paused" | "recovering" | "over";

export interface GameOptions {
  durationS: number;
  difficulty: DifficultyMode;
  /** Có seed → lịch bật chú hề lặp lại được (thi đấu). Không có → ngẫu nhiên. */
  seed?: number;
  /** Độ khó động theo sự kiện. Không có → mặc định. */
  rules?: DifficultyRules;
  /**
   * ARENA (thi đấu nhiều máy): mốc performance.now() mà ván BẮT ĐẦU tính điểm — do máy chủ quyết định, mọi máy
   * cùng bắt đầu. Chỉ áp dụng cho lần đếm ngược đầu tiên của ván. Không có → đếm ngược 3 s như chơi đơn.
   */
  playAtPerf?: number;
}

export interface RoundResult {
  stats: RoundStats;
  /** chế độ chơi + thử thách (phiên bản) dùng trong ván — null = Punch Clown theo giao diện sự kiện */
  mode: string;
  challengeId: string | null;
  challengeVersion: number | null;
  durationS: number;
  difficulty: DifficultyMode;
  seed: number;
  /** Thời gian thật từ lúc bắt đầu tới lúc kết thúc, tính cả tạm dừng (ms) */
  wallMs: number;
  best: number;
  prevBest: number;
  newRecord: boolean;
}

const COUNTDOWN_MS = 3000;
/** chất liệu mục tiêu của từng trò → kiểu va chạm (fx.impact) */
const MATERIAL: Partial<Record<string, import("../modes/fx").Material>> = { bag: "leather", rush: "energy", smash: "crystal", boss: "metal", hunt: "item", dodge: "cartoon" };
const DEFAULT_RULES = defaultRules();

function readBest(durationS: number): number {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEYS.bestPrefix + durationS));
    if (v) return v;
    // bản cũ chỉ có kỷ lục ván 60 giây
    return durationS === 60 ? Number(localStorage.getItem(STORAGE_KEYS.best)) || 0 : 0;
  } catch {
    return 0;
  }
}

function writeBest(durationS: number, v: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.bestPrefix + durationS, String(v));
  } catch {
    /* bộ nhớ trình duyệt bị chặn — bỏ qua */
  }
}

/** Vòng lặp chính: nhận cú đấm, cập nhật hộp/chú hề, tính điểm, vẽ. */
export class Game {
  state: GameState = "menu";
  readonly boxes = new BoxManager();
  score = new ScoreEngine(LEVEL_PLAN.length);
  options: GameOptions = { durationS: DEFAULT_DURATION_S, difficulty: "auto" };
  private clock = new PlayClock(DEFAULT_DURATION_S * 1000, CONFIG.suspendGapMs);
  private input: InputSource | null = null;
  private hitsSinceQuote = 0;
  private raf = 0;
  private level = 0;
  private countdownEnd = 0;
  /** Cú đấm xảy ra trước mốc này (bắt đầu / chơi tiếp sau tạm dừng) không được tính */
  private acceptPunchesFrom = Infinity;
  private seed = 0;
  private startedWall = 0;
  private best = 0;
  private starting = false;
  private size = { w: 0, h: 0 };
  /** Chọn nội dung chữ cho mỗi lần bật (theo giao diện sự kiện) */
  readonly picker = new ContentPicker(defaultTheme(), () => "");
  /** Gọi khi vào một cấp (kể cả cấp 1 lúc bắt đầu). count = tổng số cấp. */
  onLevelUp?: (p: LevelParams, count: number) => void;
  onRoundEnd?: (r: RoundResult) => void;
  /** Phần 53: vừa đạt mốc combo (chỉ mốc cao nhất nếu đạt nhiều mốc cùng lúc) */
  onCombo?: (m: ComboMilestone, combo: number, bonus: number) => void;
  onStateChange?: (s: GameState) => void;
  /** Phần 56: nhân vật đã chuẩn bị của giao diện đang dùng (main.ts gọi chars.prepare trước applyTheme) */
  readonly chars = new CharacterSet();
  private readonly cast = new CastPicker();
  private theme: Theme | null = null;
  /** CHẾ ĐỘ MỚI đang chọn (null = Punch Clown) — chỉ đổi khi không có ván đang chạy */
  challenge: Challenge | null = null;
  mode: ModeEngine | null = null;
  rewards: RewardSystem | null = null;
  private modeImages = new Map<string, CanvasImageSource>();
  private modeArea: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private floorY = 0;
  private readonly stage = new StageBackdrop();
  /** Né đòn: nguồn vị trí đầu người chơi (camera hoặc con trỏ) — main.ts gán */
  trackSource: (() => import("../modes/types").TrackInput | null) | null = null;
  /** HUD của chế độ (tiền thưởng, POWER, năng lượng, tiến độ) — main gắn */
  onModeHud?: (g: Game, now: number) => void;
  /** báo sự kiện lớn cho âm thanh / UI: "power" | "gold" | "super" | "jackpot" | "break" | "win" | "wrong" | "blocked" | "collect" */
  onModeEvent?: (kind: string, detail?: unknown) => void;

  constructor(
    private readonly renderer: Renderer,
    private readonly hud: Hud,
    private readonly quote: QuoteToast,
  ) {
    this.loop = this.loop.bind(this);
    this.boxes.labelFor = (box) => this.picker.next(box);
    // Phần 56: nhân vật theo hộp — chỉ chọn trong số nhân vật ĐÃ chuẩn bị sẵn (ảnh giải mã xong);
    // nhân vật thiếu ảnh → chú hề mặc định của hộp, không bao giờ bật lên ô trống
    this.boxes.castFor = (box, level) => {
      const id = this.cast.pick(box, this.theme?.boxes[box]?.cast, level);
      return id && this.chars.get(id) ? id : null;
    };
    this.boxes.charOf = (id) => this.chars.get(id);
    this.renderer.chars = this.chars;
  }

  /**
   * Áp giao diện sự kiện: nền, màu, nội dung, bố cục. Bố cục ảnh hưởng vị trí/cỡ mục tiêu,
   * nên KHÔNG đổi khi đang chơi (công bằng) — chỉ áp khi ván không chạy.
   */
  applyTheme(theme: Theme, images: Map<string, HTMLImageElement>, fallbackName: (box: number) => string): boolean {
    if (this.state === "playing" || this.state === "countdown") return false;
    this.theme = theme;
    this.renderer.setTheme(theme, images);
    this.picker.setTheme(theme);
    this.picker.fallback = fallbackName;
    const b = theme.box;
    this.boxes.opts = { scale: b.scale, gap: b.gap, offsetY: b.offsetY, popHeight: b.popHeight, characterScale: b.characterScale };
    this.boxes.hitShapes = theme.boxes.map((x) => ({ ...DEFAULT_HIT, ...(x.hitbox ?? {}) }));
    if (this.size.w) {
      this.boxes.layout(this.size.w, this.size.h);
      this.hud.setLayout(this.boxes.boxes, this.boxes.obstacles(), this.boxes.layoutKind);
    }
    this.ensureLoop();
    return true;
  }

  /**
   * Chọn chế độ chơi cho các ván tiếp theo. c = null → Punch Clown.
   * Không khởi tạo lại camera / model: chỉ đổi phần mục tiêu + luật. Từ chối khi đang có ván.
   */
  setChallenge(c: Challenge | null, images: Map<string, CanvasImageSource> = new Map()): boolean {
    if (this.state === "playing" || this.state === "countdown" || this.state === "paused" || this.state === "recovering") return false;
    this.challenge = c && c.mode !== "clown" ? c : null;
    this.modeImages = images;
    this.mode = this.challenge ? createMode(this.challenge.mode) : null;
    this.renderer.gloves.enabled = this.challenge?.mode !== "dodge";
    this.renderer.hidePreview = this.challenge?.mode === "dodge";
    this.renderer.hideHands = this.challenge?.mode === "dodge";
    this.renderer.gloves.clear();
    this.rewards = null;
    this.reservedTop = 0;
    this.moneyTarget = null;
    this.renderer.modeLayer = this.mode ? (ctx, now) => this.drawMode(ctx, now) : null;
    if (this.size.w) this.layoutMode();
    this.ensureLoop();
    return true;
  }

  /** Mép dưới thật của HUD + khối nhiệm vụ (DOM) — vùng CHƠI không bao giờ bắt đầu cao hơn mức này */
  private reservedTop = 0;
  /** tỉ lệ chiều cao tối đa dành cho HUD + khối nhiệm vụ phía trên (chơi đơn 0,4; Arena 0,5 vì có dải điểm) */
  reserveCap = 0.4;
  /** toạ độ bộ đếm tiền thưởng trên ModeHud (cập nhật kèm nhịp đo bố cục, tránh ép layout reflow khi nhặt xu) */
  moneyTarget: { x: number; y: number } | null = null;
  setReservedTop(px: number): void {
    const active = this.state === "playing" || this.state === "countdown" || this.state === "paused" || this.state === "recovering";
    // Trong lúc đang chơi: chỉ nới xuống nếu HUD cao hơn, KHÔNG co ngược lên khi chip POWER/gợi ý tắt
    // (tránh tường gạch nhảy lên xuống & kích hoạt onResize liên tục giữa ván).
    const next = active ? Math.max(this.reservedTop, px) : px;
    if (Math.abs(next - this.reservedTop) < 4) return;
    this.reservedTop = next;
    if (this.size.w && this.mode) this.layoutMode();
  }

  private layoutMode(): void {
    const { w, h } = this.size;
    // BỐ CỤC 4 VÙNG: HUD · NHIỆM VỤ · CHƠI · SÀN (ui/tokens.ts) — mục tiêu và hiệu ứng chỉ ở vùng CHƠI
    const z = zones(w, h);
    const top = Math.max(z.play.y, Math.min(this.reservedTop, h * this.reserveCap));
    z.play = { ...z.play, y: top, h: z.floorY - top };
    this.modeArea = z.play;
    this.floorY = z.floorY;
    this.mode?.resize(this.modeArea, w, h);
    const fx = (this.mode as unknown as { fx?: import("../modes/fx").Fx } | null)?.fx;
    if (fx && this.challenge) {
      fx.zone = z.play;
      fx.accent = GAME_TONE[this.challenge.mode].base;
      // Boss: thanh HP nằm sát mép trên vùng chơi → thông báo lớn hạ xuống giữa thân Boss
      // Boss chiếm giữa màn → băng combo đặt dưới chân Boss; các trò khác: dải trên cùng vùng chơi
      fx.anchor = this.challenge.mode === "boss" ? 0.93 : 0.07;
    }
    if (this.rewards) {
      this.rewards.area = this.modeArea;
      this.rewards.unitPx = Math.max(22, Math.min(w, h) * 0.055) * (this.challenge?.gameplay.targetScale ?? 1);
    }
  }

  private drawMode(ctx: CanvasRenderingContext2D, now: number): void {
    const m = this.mode;
    if (!m) return;
    const fx = (m as unknown as { fx?: import("../modes/fx").Fx }).fx;
    const off = fx ? fx.offset(now) : { dx: 0, dy: 0 };
    if (this.challenge) {
      this.stage.reduce = !!fx?.reduce;
      this.stage.theme = this.challenge.mode;
      this.stage.image = this.challenge.branding.background ? this.modeImages.get(this.challenge.branding.background) ?? null : null;
      const br = this.challenge.branding;
      this.stage.logo = br.logoOnStage && br.logo ? this.modeImages.get(br.logo) ?? null : null;
      // bản Người lớn: tô sân khấu theo màu nhận diện của chương trình (bật trong quản trị)
      const tone = br.stageTint ? { light: light(br.primary, 0.35), base: dark(br.primary, 0), dark: dark(br.primary, 0.4) } : GAME_TONE[this.challenge.mode];
      this.stage.draw(ctx, this.size.w, this.size.h, tone, this.floorY, now);
    }
    ctx.save();
    ctx.translate(off.dx, off.dy);
    m.draw(ctx, now);
    if (this.rewards) drawItems(ctx, this.rewards, now, this.modeImages);
    ctx.restore();
    fx?.draw(ctx, now, this.size.w, this.size.h);
  }

  /** Đổi nguồn cú đấm (chuột / camera). Nguồn cũ được dừng. */
  setInput(input: InputSource, showFactor = 1): void {
    this.input?.stop();
    this.blockers.clear();
    this.input = input;
    this.boxes.showFactor = showFactor;
    input.onPunch((e) => this.onPunch(e));
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.reservedTop = 0;
    this.moneyTarget = null;
    this.renderer.resize(w, h);
    this.boxes.layout(w, h);
    this.hud.setLayout(this.boxes.boxes, this.boxes.obstacles(), this.boxes.layoutKind);
    this.layoutMode();
  }

  /** Thời gian đã chơi (ms) — chỉ để hiển thị/ghi lỗi */
  get elapsed(): number {
    return this.clock.elapsed(performance.now());
  }

  /** Mốc bắt đầu các cấp của ván hiện tại (cho thanh tiến trình) */
  get levelStarts(): number[] {
    return levelStarts(this.clock.durationMs, this.options.rules ?? DEFAULT_RULES);
  }

  /** Bắt đầu ván mới (có đếm ngược). Bấm liên tục cũng chỉ bắt đầu một ván. */
  async start(): Promise<void> {
    if (this.starting) return;
    this.starting = true;
    try {
      this.blockers.clear();
      // chữ trong thử thách vẽ bằng canvas → phải có phông đủ dấu tiếng Việt trước khi vẽ khung đầu tiên
      await Promise.race([preloadFonts(), new Promise((r) => setTimeout(r, 2500))]);
      await this.input?.start();
      lockQuality(); // mức đồ hoạ cố định suốt ván (không tự đổi giữa ván)
      const now = performance.now();
      const o = this.options;
      this.clock = new PlayClock(o.durationS * 1000, CONFIG.suspendGapMs);
      this.seed = o.seed ?? randomSeed();
      this.boxes.rng = createRng(this.seed);
      this.picker.setRng(createRng(this.seed ^ 0x9e3779b9));
      this.picker.reset();
      this.boxes.cancelAll(now);
      const levels = (o.rules ?? DEFAULT_RULES).levels.length;
      if (levels !== LEVEL_PLAN.length) this.score = new ScoreEngine(levels);
      this.score.reset();
      this.cast.reset(); // ván mới không tiếp nối thứ tự nhân vật của người trước
      // thể lệ combo chốt lúc bắt đầu ván — đổi cấu hình giữa ván không ảnh hưởng ván đang chơi
      this.score.combo = (o.rules ?? DEFAULT_RULES).combo;
      if (this.challenge && this.mode) {
        const c = this.challenge;
        // thử thách tắt combo → không thưởng mốc combo (chuỗi combo vẫn đếm để hiện)
        if (!c.scoring.combo) this.score.combo = { ...this.score.combo, enabled: false };
        this.score.stats.ext = emptyModeStats(c.mode);
        const rng = createRng(this.seed ^ 0x5bd1e995);
        this.layoutMode();
        this.mode.start({ w: this.size.w, h: this.size.h, rng, challenge: c, images: this.modeImages, area: this.modeArea }, now);
        this.rewards = new RewardSystem(c.rewards, createRng(this.seed ^ 0x27d4eb2f), this.score.stats.ext);
        if (this.mode instanceof SalaryHunterMode) this.mode.rewards = this.rewards;
        this.layoutMode();
      }
      this.hitsSinceQuote = 0;
      this.finalAnnounced = false;
      this.lastTickS = -1;
      this.setFinal(false);
      // -1: cấp 1 (khởi động) cũng được báo lúc bắt đầu chơi. Tạm dừng / khôi phục camera giữ nguyên cấp.
      this.level = -1;
      this.best = readBest(o.durationS);
      this.startedWall = now;
      this.hud.setTime(o.durationS * 1000);
      this.hud.show(this.score.stats, this.best);
      breadcrumb(`round start ${o.durationS}s ${o.difficulty} seed=${this.seed}`);
      this.beginCountdown(now);
    } finally {
      this.starting = false;
    }
  }

  /** Huỷ ván đang chạy, KHÔNG ghi kết quả (xem trước của quản trị, đổi thử thách khi xem trước) */
  abort(): void {
    this.blockers.clear();
    if (this.state === "menu") return;
    if (this.state === "over") {
      this.setState("menu");
      return;
    }
    const now = performance.now();
    this.score.locked = true;
    this.acceptPunchesFrom = Infinity;
    this.boxes.cancelAll(now);
    this.mode?.cancel(now);
    this.clock.pause(now);
    this.renderer.countdown = null;
    this.hud.clearCombo();
    this.setState("menu");
    this.input?.stop();
    this.blockers.clear();
  }

  /** Arena: máy chủ báo hết giờ / chủ phòng kết thúc trận → kết thúc ván NGAY (khoá điểm, ra màn kết quả). */
  finishNow(): void {
    if (this.state === "menu" || this.state === "over") return;
    this.end(performance.now());
  }

  pause(): void {
    if (this.state !== "playing" && this.state !== "countdown") return;
    this.suspend("paused");
  }

  /** Chơi tiếp sau tạm dừng: đếm ngược lại 3 giây */
  resume(): void {
    if (this.state !== "paused") return;
    this.beginCountdown(performance.now());
  }

  /** Camera báo đứng hình / hồi lại. Đang đứng thì dừng đồng hồ, khoá tính điểm, giữ nguyên điểm và cấp. */
  setCameraHealth(h: "ok" | "stalled" | "failed" | "ai-slow"): void {
    // camera mất hình thật ≠ AI chậm: hai lý do riêng, đều dừng đồng hồ + khoá điểm. Bật lý do mới TRƯỚC rồi mới tắt
    // lý do cũ, để chuyển giữa hai lý do không lọt một nhịp "chơi tiếp".
    const cam = h === "stalled" || h === "failed";
    const ai = h === "ai-slow";
    if (cam) this.setBlocker("camera", true);
    if (ai) this.setBlocker("ai", true);
    if (!cam) this.setBlocker("camera", false);
    if (!ai) this.setBlocker("ai", false);
  }

  /**
   * Các lý do KHÔNG được tính điểm (camera đứng, mất người chơi, nhiều người trong vùng, hình mờ/tối...).
   * Còn một lý do là còn tạm dừng (đồng hồ dừng, điểm + combo + cấp giữ nguyên); hết hết mới đếm ngược chơi tiếp.
   */
  private blockers = new Set<string>();
  setBlocker(key: string, on: boolean): void {
    if (on) {
      this.blockers.add(key);
      if (this.state === "playing" || this.state === "countdown") this.suspend("recovering");
    } else {
      this.blockers.delete(key);
      if (this.state === "recovering" && this.blockers.size === 0) this.beginCountdown(performance.now());
    }
  }

  get blocked(): boolean {
    return this.blockers.size > 0;
  }

  ensureLoop(): void {
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  }

  /** cao trào 10 giây cuối (đã báo trong ván này chưa / giây cuối đã tích tắc) */
  private finalOn = false;
  private finalAnnounced = false;
  private lastTickS = -1;
  private setFinal(on: boolean): void {
    if (this.finalOn === on) return;
    this.finalOn = on;
    document.body.classList.toggle("final10", on);
  }

  private setState(s: GameState): void {
    if (this.state === s) return;
    this.state = s;
    if (s === "over" || s === "menu") this.setFinal(false);
    breadcrumb(`state ${s}`);
    this.onStateChange?.(s);
  }

  private beginCountdown(now: number): void {
    const at = this.options.playAtPerf;
    // Arena: lần đếm ngược đầu tiên kết thúc đúng giờ máy chủ (dùng một lần — tạm dừng / mất camera vẫn đếm 3 s)
    this.countdownEnd = at && this.level === -1 && at > now ? at : now + COUNTDOWN_MS;
    this.acceptPunchesFrom = Infinity;
    this.score.locked = true;
    this.setState("countdown");
    this.ensureLoop();
    // còn lý do chặn (VD: chưa có người trong vùng chơi) → không đếm ngược, chờ đủ điều kiện
    if (this.blockers.size) this.suspend("recovering");
  }

  /** Tạm dừng / khôi phục camera: huỷ chú hề đang hiện (không tính là trượt), dừng đồng hồ, khoá điểm */
  private suspend(to: "paused" | "recovering"): void {
    this.hud.clearCombo();
    const now = performance.now();
    this.clock.pause(now);
    const cancelled = this.boxes.cancelAll(now) + (this.mode && this.state === "playing" ? this.mode.cancel(now) : 0);
    for (let i = 0; i < cancelled; i++) this.score.targetCancelled();
    if (this.state === "playing") this.rewards?.cancel(now);
    this.score.locked = true;
    this.acceptPunchesFrom = Infinity;
    this.renderer.countdown = null;
    this.setState(to);
    this.ensureLoop();
  }

  /** rc.8: thời gian còn lại của ván (ms) — cho checkpoint chẩn đoán */
  timeLeftMs(now = performance.now()): number {
    return this.clock.remaining(now);
  }

  /** rc.8: gọi mỗi khung đang chơi (theo dõi hiệu năng / lưu checkpoint) — không ảnh hưởng luật chơi */
  onFrame: ((now: number) => void) | null = null;

  private lastLoopAt = 0;

  private loop(now: number): void {
    this.raf = 0;
    // điện thoại ở hồ sơ SAFE (vd iPhone Safari): giữ ổn định ~30 fps khi đang chơi để giảm 50% tải GPU Process & tránh nóng máy
    if ((env.ios || env.android) && currentProfile().name === "SAFE" && this.state === "playing" && this.lastLoopAt > 0 && now - this.lastLoopAt < 28) {
      this.ensureLoop();
      return;
    }
    this.lastLoopAt = now;
    try {
      this.frame(now);
      if (this.state === "playing") this.onFrame?.(now);
    } catch (e) {
      // Một lỗi lẻ không được làm đứng cả game: báo lỗi rồi chạy tiếp khung sau.
      logError(e, "error", { where: "Game.loop" });
    }
    if (this.state === "playing" || this.state === "countdown") this.ensureLoop();
  }

  private frame(now: number): void {
    if (this.state === "countdown") {
      const left = this.countdownEnd - now;
      if (left > 0) this.renderer.countdown = Math.ceil(left / 1000);
      else this.goLive(now);
    }
    if (this.state === "playing") {
      this.clock.tick(now);
      const remaining = this.clock.remaining(now);
      // CAO TRÀO 10 GIÂY CUỐI: đồng hồ & viền màn đỏ nhịp chậm (CSS), tích tắc mỗi giây, một lần thông báo.
      // Chỉ hình ảnh / âm thanh — không đổi tốc độ, độ khó, điểm.
      const fin = remaining > 0 && remaining <= 10_000 && this.clock.durationMs >= 20_000;
      this.setFinal(fin);
      if (fin) {
        const sLeft = Math.ceil(remaining / 1000);
        if (sLeft !== this.lastTickS) {
          this.lastTickS = sLeft;
          sfx.tick(sLeft <= 3);
        }
        if (!this.finalAnnounced) {
          this.finalAnnounced = true;
          const mfx = (this.mode as unknown as { fx?: import("../modes/fx").Fx } | null)?.fx;
          if (mfx) mfx.announce(tr("play.final10"), "", "#FF4262", now, 2);
          else this.renderer.showBanner(tr("play.final10"), "", now);
        }
      }
      this.hud.setTime(remaining);
      if (this.clock.done(now)) this.end(now);
      else {
        const elapsed = this.clock.elapsed(now);
        if (this.score.tick(elapsed)) this.hud.show(this.score.stats, this.best);
        const rules = this.options.rules ?? DEFAULT_RULES;
        const p = paramsAt(elapsed, this.clock.durationMs, this.options.difficulty, rules);
        if (p.index > this.level || this.level < 0) {
          // chỉ đổi thông số sinh mục tiêu — không reset điểm/combo, không tạo vòng lặp hay timer mới
          this.level = p.index;
          this.onLevelUp?.(p, rules.levels.length);
          // chế độ mới: băng cấp độ đi qua FX Manager (một thông báo mỗi lúc, không đè vùng nhiệm vụ)
          const mfx = (this.mode as unknown as { fx?: import("../modes/fx").Fx } | null)?.fx;
          if (mfx) mfx.announce(p.banner, p.name, "#FFC53D", now, 1);
          else this.renderer.showBanner(p.banner, p.name, now);
        }
        if (this.mode) {
          this.modeFrame(now, elapsed, p.index);
          if (this.state !== "playing") return this.renderer.draw(this.boxes, now);
        } else {
        const ev = this.boxes.update(now, p, remaining);
        for (let i = 0; i < ev.spawned.length; i++) {
          this.score.targetShown();
          sfx.pop();
        }
        if (ev.expired.length) {
          for (let i = 0; i < ev.expired.length; i++) this.score.targetMissed();
          this.hud.show(this.score.stats, this.best);
        }
        }
      }
    }
    this.renderer.draw(this.boxes, now);
    if (this.mode) this.onModeHud?.(this, now);
    if (this.state === "playing" && !this.mode) this.hud.avoidTargets(this.visibleHeads(now));
  }

  private heads: { cx: number; cy: number; r: number }[] = [];
  /** Đầu các chú hề đang hiện (dùng lại một mảng — không tạo rác mỗi khung hình) */
  private visibleHeads(now: number): readonly { cx: number; cy: number; r: number }[] {
    const out = this.heads;
    out.length = 0;
    for (let i = 0; i < this.boxes.targets.length; i++) {
      if (!this.boxes.targets[i].visible) continue;
      const hd = this.boxes.head(i, now);
      if (hd) out.push(hd);
    }
    return out;
  }

  /** tốc độ theo cấp + độ khó + tốc độ tăng độ khó của thử thách */
  private modeSpeed(level: number): number {
    const c = this.challenge;
    if (!c) return 1;
    const diff = c.difficulty === "easy" ? 0.8 : c.difficulty === "hard" ? 1.25 : 1;
    return diff * (1 + level * 0.15 * c.gameplay.ramp);
  }

  private modeFrame(now: number, elapsed: number, level: number): void {
    const m = this.mode!;
    const rs = this.rewards;
    const dur = this.clock.durationMs;
    const speed = this.modeSpeed(level);
    if (rs) rs.avoid = m.obstacles();
    if (m.track) m.track(this.trackSource?.() ?? null, now);
    const t = m.update(now, elapsed, dur, speed);
    for (let i = 0; i < t.spawned; i++) this.score.targetShown();
    let changed = false;
    for (let i = 0; i < t.missed; i++) if (this.score.targetMissed() || true) changed = true;
    // Né đòn: điểm đến từ "né được" (không phải cú đấm); bị trúng = mất combo
    if (t.events?.length && this.challenge) {
      const fx = (m as unknown as { fx?: import("../modes/fx").Fx }).fx;
      for (const ev of t.events) {
        if (ev.kind === "dodge") {
          const pts = this.score.hit(1_500_000 + ev.id, "mouse", Math.max(0, now - ev.since), this.level, 0, this.challenge.scoring.perPunch, 1);
          this.score.tally(tr("stats.dodged", { name: ev.label ?? "" }), ev.color ?? "#22c55e");
          if (pts > 0) fx?.float(ev.x, ev.y, `+${pts}`, "#FFC53D", now, 1.1);
          const ms = this.score.last?.milestones;
          if (ms && ms.length) this.onCombo?.(ms[ms.length - 1], this.score.stats.combo, ms.reduce((a, x) => a + x.bonus, 0));
        } else {
          this.score.hurt();
          this.score.tally(tr("stats.hurt", { name: ev.label ?? "" }), "#ef4444");
        }
        changed = true;
      }
    }
    rs?.update(now, dur > 0 ? elapsed / dur : 0, speed);
    if (changed) this.hud.show(this.score.stats, Math.max(this.best, this.score.stats.score));
    if (t.won) this.end(now, true);
  }

  private goLive(now: number): void {
    this.rewards?.resume(now);
    this.renderer.countdown = null;
    if (this.clock.elapsed(now) === 0 && !this.clock.running) this.clock.start(now);
    else this.clock.resume(now);
    this.boxes.reset(now, 400);
    this.score.locked = false;
    this.acceptPunchesFrom = now;
    this.setState("playing");
  }

  private end(now: number, won = false): void {
    (this.mode as unknown as { fx?: import("../modes/fx").Fx } | null)?.fx?.stopTexts();
    // khoá điểm TRƯỚC khi huỷ chú hề: cú đấm đến sau giây cuối không được tính
    this.score.locked = true;
    this.acceptPunchesFrom = Infinity;
    const cancelled = this.boxes.cancelAll(now) + (this.mode ? this.mode.cancel(now) : 0);
    for (let i = 0; i < cancelled; i++) this.score.targetCancelled();
    const ext = this.score.stats.ext;
    if (this.mode && ext && this.challenge) {
      const sc = this.challenge.scoring;
      if (won) {
        ext.won = true;
        ext.wonAtMs = Math.round(this.clock.elapsed(now));
        const leftS = Math.max(0, Math.floor(this.clock.remaining(now) / 1000));
        this.score.finalBonus(sc.winBonus + leftS * sc.timeBonusPerS);
        this.onModeEvent?.("win", { leftS });
      }
      for (const it of this.rewards?.items ?? []) if (it.state === "available") it.state = "expired";
    }
    this.clock.pause(now);
    this.blockers.clear();
    this.input?.stop();
    const stats = this.score.stats;
    const prevBest = this.best;
    const newRecord = stats.score > prevBest;
    if (newRecord) {
      this.best = stats.score;
      writeBest(this.options.durationS, stats.score);
    }
    this.hud.show(stats, this.best);
    this.hud.clearCombo();
    this.setState("over");
    breadcrumb(`round end score=${stats.score}`);
    this.onRoundEnd?.({
      stats: { ...stats, reactionMs: [...stats.reactionMs], hitsByLevel: [...stats.hitsByLevel], comboMilestones: { ...stats.comboMilestones }, hitsBy: structuredClone(stats.hitsBy ?? {}), ext: stats.ext ? structuredClone(stats.ext) : undefined },
      mode: this.challenge?.mode ?? "clown",
      challengeId: this.challenge?.id ?? null,
      challengeVersion: this.challenge?.version ?? null,
      durationS: this.options.durationS,
      difficulty: this.options.difficulty,
      seed: this.seed,
      wallMs: Math.round(now - this.startedWall),
      best: this.best,
      prevBest,
      newRecord,
    });
  }

  private onPunch(e: PunchEvent): void {
    try {
      const now = performance.now();
      const r = this.handlePunch(e, now);
      // găng lò xo bắn ra tới điểm đấm (chỉ hình ảnh — điểm đã tính xong ở trên)
      if (r === "hit" || r === "whiff") this.renderer.gloves.fire(e.x, e.y, this.size.w, now, r === "hit");
    } catch (err) {
      logError(err, "error", { where: "Game.onPunch" });
    }
  }

  /** Xử lý một cú đấm. Tách riêng `now` để kiểm thử tự động. */
  handlePunch(e: PunchEvent, now: number): "hit" | "whiff" | "duplicate" | "ignored" {
    if (this.state !== "playing") return "ignored";
    // Cú đấm xảy ra trước lúc bắt đầu/chơi tiếp, hoặc kết quả AI quá cũ → bỏ (không ảnh hưởng ván mới)
    if (e.time < this.acceptPunchesFrom || now - e.time > CONFIG.maxPunchAgeMs) return "ignored";
    if (!this.score.registerPunch(e.id)) return "ignored";
    if (this.mode) return this.handleModePunch(e, now);

    const res = resolvePunch(this.boxes, e, now);
    if (res.kind !== "hit") {
      this.renderer.addMark(e.x, e.y, now, false);
      if (res.kind === "duplicate") {
        this.score.duplicate();
        return "duplicate";
      }
      // mất combo chỉ khi lúc đó có chú hề đấm được (vung tay lúc chưa có chú nào thì không tính)
      if (this.score.whiff(this.boxes.targets.some((t) => t.punchable))) this.hud.show(this.score.stats, this.best);
      sfx.whiff();
      if (this.renderer.debug) this.renderer.addMark(e.x, e.y, now, false, 0, false, e.fromX, e.fromY);
      return "whiff";
    }

    // độ trễ thật: từ khung hình camera chứa cú đấm tới lúc cộng điểm (Phần 54)
    if (e.source === "camera") latency.punchToHit.push(now - e.time);
    const { index: i, cx } = res;
    const t = this.boxes.targets[i];
    t.hit(now, e.x < cx ? 1 : -1);
    const pr = (this.options.rules ?? DEFAULT_RULES).perfect;
    const perfect = res.perfect && pr.enabled;
    const pts = this.score.hit(t.instanceId, e.hand ?? "mouse", e.time - t.spawnAt, t.level, perfect ? pr.bonus : 0);
    this.renderer.addMark(e.x, e.y, now, true, pts, perfect, e.fromX, e.fromY);
    this.score.tally(t.label || `#${i + 1}`, DEFAULT_RIMS[i % DEFAULT_RIMS.length]);
    sfx.punch(i);
    this.hud.show(this.score.stats, Math.max(this.best, this.score.stats.score));
    const ms = this.score.last?.milestones;
    if (ms && ms.length) {
      // nhiều mốc cùng lúc → chỉ hiện mốc cao nhất, thưởng thì đã cộng đủ cả các mốc
      this.onCombo?.(ms[ms.length - 1], this.score.stats.combo, ms.reduce((a, m) => a + m.bonus, 0));
    }
    if (++this.hitsSinceQuote >= CONFIG.quoteEvery) {
      this.hitsSinceQuote = 0;
      if (!this.hud.combo.visible) this.quote.show(randomQuote());
    }
    return "hit";
  }

  /**
   * Cú đấm ở các chế độ mới. Thứ tự: (1) vật phẩm AVAILABLE trúng hitbox → thu thập, KẾT THÚC (một cú một kết quả);
   * (2) mục tiêu của chế độ (bao / ô / khối / điểm yếu Boss). Cú đấm đã qua cổng camera (đúng người chơi) và
   * đã được đăng ký id — không thể tính hai lần.
   */
  private handleModePunch(e: PunchEvent, now: number): "hit" | "whiff" | "duplicate" | "ignored" {
    const m = this.mode!;
    const c = this.challenge!;
    const rs = this.rewards;
    const ext = this.score.stats.ext!;
    const elapsed = this.clock.elapsed(now);
    const dur = this.clock.durationMs;
    const pad = e.source === "camera" ? Math.min(this.size.w, this.size.h) * 0.025 : 0;
    const probe: PunchProbe = { x: e.x, y: e.y, fromX: e.fromX, fromY: e.fromY, pad, time: e.time, dir: e.fromX !== undefined ? Math.sign(e.x - e.fromX) || 1 : e.hand === "left" ? 1 : -1 };
    if (e.source === "camera") latency.punchToHit.push(now - e.time);
    const fx = (m as unknown as { fx: import("../modes/fx").Fx }).fx;

    // (1) vật phẩm
    const item = rs?.hitTest(probe, now);
    if (rs && item) {
      const r = rs.collect(item, now, elapsed);
      if (r) {
        let pts = 0;
        if (r.points > 0) {
          if (c.mode === "hunt") {
            // Salary Hunter: thu thập vật phẩm là "cú trúng" (tính combo, điểm thu thập)
            const sm = rs.punchMultipliers(now).score;
            pts = this.score.hit(1_000_000 + item.uid, e.hand ?? "mouse", e.time - item.bornAt, this.level, 0, r.points, sm);
          } else pts = this.score.bonus(r.points);
        }
        const d = item.def;
        this.score.tally(d.name, d.color);
        if (r.value > 0) fx.float(item.x, item.y, `+${fmtNum(r.value)}`, "#fde047", now, d.rarity === "epic" ? 1.4 : 1.1);
        else if (pts > 0) fx.float(item.x, item.y, `+${pts}`, "#fff", now);
        fx.burst(item.x, item.y, d.color, now, d.rarity === "epic" ? 24 : 10, "coin", d.rarity === "epic" ? 1.6 : 1);
        sfx.coin(d.rarity === "epic" || d.fx === "jackpot");
        if (r.value > 0) {
          // tiền thưởng bay về bộ đếm "💰" trên khối nhiệm vụ (dùng toạ độ đã đệm từ ModeHud, tránh forced reflow)
          let pt = this.moneyTarget;
          if (!pt && typeof document !== "undefined") {
            const box = document.querySelector<HTMLElement>(".mh-money")?.getBoundingClientRect();
            if (box && box.width) pt = this.moneyTarget = { x: box.left + box.width * 0.25, y: box.top + box.height / 2 };
          }
          if (pt) fx.toCounter(item.x, item.y, pt.x, pt.y, "#ffc53d", now, d.rarity === "epic" ? 10 : 6);
        }
        if (d.fx === "jackpot") {
          fx.announce("JACKPOT!", d.name, "#FFC53D", now, 4, true);
          fx.bigMoment(item.x, item.y, now);
          this.onModeEvent?.("jackpot", d);
        } else if (d.fx === "gold" && r.value > 0) fx.announce(tr("play.goldBonus"), `${d.name} +${fmtNum(r.value)}`, "#FFC53D", now, 2);
        if (r.activated === "power") {
          const mult = rs.damage.mult;
          fx.announce(mult >= 4 ? "ULTRA POWER" : mult >= 3 ? "TRIPLE POWER" : "DOUBLE POWER", `x${mult}`, d.color, now, mult >= 4 ? 3 : 2);
          this.onModeEvent?.("power", mult);
        } else if (r.activated === "gold") {
          fx.announce(`GOLD x${rs.gold.mult}`, rs.cfg.gold.mode === "time" ? tr("play.goldTime", { n: rs.cfg.gold.seconds }) : tr("play.goldNext", { n: rs.cfg.gold.punches }), "#FFC53D", now, 2);
          this.onModeEvent?.("gold", rs.gold.mult);
        } else if (r.activated === "super") {
          fx.announce("SUPER PUNCH!", `x${rs.damage.mult}`, GAME_TONE[c.mode].light, now, 3, true);
          fx.flash(now, GAME_TONE[c.mode].light);
          this.onModeEvent?.("super", rs.damage.mult);
        } else this.onModeEvent?.("collect", d);
        this.renderer.addMark(e.x, e.y, now, true, 0, false, e.fromX, e.fromY);
        this.hud.show(this.score.stats, Math.max(this.best, this.score.stats.score));
        return "hit";
      }
    }

    // (2) mục tiêu — hệ số chỉ bị trừ lượt khi thật sự trúng mục tiêu
    const peekDamage = rs ? rs.damage.mult : 1;
    const base = c.gameplay.baseDamage;
    const out = m.punch(probe, now, base * Math.max(1, peekDamage), this.score.stats.combo);
    if (out.kind === "hit") {
      const mult = rs ? rs.punchMultipliers(now) : { damage: 1, score: 1 };
      ext.damage += out.damage;
      const t = out.target;
      const pts = this.score.hit(out.hitId, e.hand ?? "mouse", e.time - out.since, this.level, 0, t.points || c.scoring.perPunch, mult.score);
      this.score.tally(t.label, t.color, out.broke && c.mode !== "rush");
      let bonus = 0;
      if (out.broke) {
        if (c.mode !== "rush") ext.destroyed++;
        bonus += this.score.bonus(c.scoring.clearBonus + (t.special ? c.scoring.specialBonus : 0));
        rs?.drop(out.dropX, out.dropY, t.special || !!out.final, now, dur > 0 ? elapsed / dur : 0, !!out.final);
        this.onModeEvent?.("break", t);
        if (c.mode === "bag" && c.gameplay.fx === "full") fx.float(out.dropX, out.dropY - this.size.h * 0.05, tr("play.flyAway", { name: t.label.toUpperCase() }), "#fde047", now, 1.1);
      }
      fx.float(out.x, out.y, `+${pts + bonus}`, mult.score > 1 ? GAME_TONE[c.mode].light : "#FFC53D", now, mult.score > 1 ? 1.15 : 1);
      if (out.superCombo) fx.announce(tr("play.superCombo"), "", "#FFC53D", now, 2);
      // 4 lớp va chạm đồng bộ mọi game: flash + squash (chế độ tự vẽ trên vật) · vòng sóng + hạt (FX Manager)
      // va chạm theo CHẤT LIỆU từng trò (da · năng lượng · pha lê · kim loại · vật phẩm) — chỉ hình ảnh
      const strong = !!out.superCombo || (out.broke && (t.special || !!out.final));
      const dir = e.fromX != null ? Math.sign(e.x - e.fromX) : 0;
      fx.impact(MATERIAL[c.mode] ?? "cartoon", out.x, out.y, GAME_TONE[c.mode].base, now, dir, strong);
      this.renderer.addMark(e.x, e.y, now, true, 0, false, e.fromX, e.fromY);
      // ÂM THANH THEO CHẤT LIỆU: da (bao cát) · kim loại (Boss) · năng lượng (giá trị) · pha lê (Phá vỡ rào cản — smash tự phát)
      if (c.mode === "bag") sfx.leather(out.broke);
      else if (c.mode === "boss") sfx.metal(strong);
      else if (c.mode === "rush") sfx.energy(out.broke);
      else if (c.mode !== "smash") sfx.punch(out.hitId % 5);
      this.hud.show(this.score.stats, Math.max(this.best, this.score.stats.score));
      const ms = this.score.last?.milestones;
      if (ms && ms.length) this.onCombo?.(ms[ms.length - 1], this.score.stats.combo, ms.reduce((a, x) => a + x.bonus, 0));
      return "hit";
    }
    this.renderer.addMark(e.x, e.y, now, false);
    if (out.kind === "wrong") {
      ext.wrong++;
      fx.float(out.x, out.y, tr("play.wrong"), "#fca5a5", now, 0.9);
      if (this.score.whiff(true)) this.hud.show(this.score.stats, this.best);
      sfx.whiff();
      this.onModeEvent?.("wrong");
      return "whiff";
    }
    if (out.kind === "blocked") {
      ext.blocked++;
      fx.float(out.x, out.y, tr("play.blocked"), "#93c5fd", now, 0.9);
      // đấm vào Boss đang thủ không làm mất combo (không có điểm yếu nào mở)
      this.score.whiff(false);
      this.onModeEvent?.("blocked");
      return "whiff";
    }
    if (this.score.whiff(out.hadTarget)) this.hud.show(this.score.stats, this.best);
    sfx.whiff();
    return "whiff";
  }
}
