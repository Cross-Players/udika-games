/**
 * THỬ THÁCH (Custom Challenge) — một nguồn dữ liệu duy nhất cho cả 5 chế độ chơi.
 * File này KHÔNG dùng DOM: chạy được ở trình duyệt (Builder, game), ở Cloudflare (API) và trong test Node.
 * Mọi dữ liệu thử thách — từ người dùng nhập, từ file, từ API, từ IndexedDB — đều đi qua validateChallenge()
 * trước khi được lưu hoặc dùng để chơi. Không có tên thử thách / tên mục tiêu nào được viết cứng trong màn hình.
 */

export type GameModeKey = "clown" | "bag" | "rush" | "smash" | "boss" | "hunt" | "dodge";
export const GAME_MODES: readonly GameModeKey[] = ["clown", "bag", "rush", "smash", "boss", "hunt", "dodge"];

export interface GameModeInfo {
  key: GameModeKey;
  /** Tên chế độ (tên kỹ thuật — tên hiển thị cho người chơi lấy từ thử thách) */
  name: string;
  nameVi: string;
  description: string;
  icon: string;
  /** Tên trường "mục tiêu" trong Builder theo chế độ */
  targetNoun: string;
}

export const MODE_INFO: Record<GameModeKey, GameModeInfo> = {
  clown: { key: "clown", name: "PUNCH CLOWN", nameVi: "Đấm chú hề", icon: "🤡", targetNoun: "câu trên bảng", description: "Chú hề bật lên từ 5 hộp quà — đấm trúng mặt trước khi chú thụt xuống." },
  bag: { key: "bag", name: "BOXING BAG", nameVi: "Đấm bao cát", icon: "🥊", targetNoun: "bao cát", description: "Đấm liên tục vào bao cát mang thông điệp — đủ số cú thì bao bay đi, thông điệp mới xuất hiện." },
  rush: { key: "rush", name: "TARGET RUSH", nameVi: "Đấm mục tiêu", icon: "🎯", targetNoun: "mục tiêu", description: "Mục tiêu sáng lên ở trái, phải, trên, dưới, giữa — đấm đúng mục tiêu đang sáng thật nhanh." },
  smash: { key: "smash", name: "SMASH BREAKER", nameVi: "Đập vỡ mục tiêu", icon: "🧱", targetNoun: "khối", description: "Phá vỡ từng bức tường khối — khối cứng cần nhiều cú, khối vàng được thưởng lớn." },
  boss: { key: "boss", name: "BOSS FIGHT", nameVi: "Đấu trùm", icon: "👾", targetNoun: "giai đoạn Boss", description: "Đấm vào điểm yếu khi Boss mở thủ, rút cạn thanh năng lượng trước khi hết giờ." },
  dodge: { key: "dodge", name: "DODGE MASTER", nameVi: "Né đòn", icon: "🥊", targetNoun: "hộp găng", description: "Hai găng lò xo bật ra từ hộp quà và đấm vào mặt bạn — nghiêng đầu hoặc cúi người để né. Né được cộng điểm và combo." },
  hunt: { key: "hunt", name: "SALARY HUNTER", nameVi: "Thợ săn lương thưởng", icon: "💰", targetNoun: "vật phẩm", description: "Túi lương, phong bì, xu vàng xuất hiện khắp màn hình — đấm trúng để thu thập nhiều lương thưởng nhất." },
};

export type ChallengeStatus = "draft" | "published" | "archived";
export type ChallengeScope = "system" | "tenant" | "local";
export type Difficulty = "easy" | "normal" | "hard" | "auto";
export type Position = "left" | "right" | "top" | "bottom" | "center";
export const POSITIONS: readonly Position[] = ["left", "right", "top", "bottom", "center"];
export type SoundKey = "default" | "arcade" | "bell" | "drum" | "none";
export const SOUNDS: readonly SoundKey[] = ["default", "arcade", "bell", "drum", "none"];
export type WinCondition = "time" | "clear" | "hits";
export type BagShape = "classic" | "round" | "tall";
export type BlockShape = "brick" | "rounded" | "glass" | "stone";
export type BossLook = "robot" | "monster" | "blob" | "image";

export interface ChallengeTarget {
  id: string;
  /** Chữ hiện trên mục tiêu (bao cát / mục tiêu / khối / tên Boss của giai đoạn) */
  label: string;
  description: string;
  /** 1 emoji hoặc ký hiệu ngắn */
  icon: string;
  color: string;
  /** id ảnh trong kho ảnh của thiết bị / máy chủ (băm nội dung, không đổi) */
  image: string | null;
  /** điểm mỗi cú trúng mục tiêu này */
  points: number;
  /** ĐỘ BỀN (HP). Mỗi cú trúng trừ gameplay.baseDamage × hệ số POWER. Hết HP → bao bay đi / khối vỡ / Boss qua giai đoạn */
  hp: number;
  /** mục tiêu đặc biệt: cộng thêm scoring.specialBonus khi phá */
  special: boolean;
  /** hệ số cỡ 0.6–1.6 */
  size: number;
  /** bản tiếng Anh do quản trị nhập (trống → dùng tiếng Việt) */
  labelEn: string;
  descriptionEn: string;
}

export interface GameplaySettings {
  /** Boxing Bag: số bao cùng lúc */
  bagCount: number;
  bagShape: BagShape;
  /** Target Rush: thời gian giữa hai lần mục tiêu sáng (ms, cấp đầu) */
  spawnMs: number;
  /** Target Rush: mục tiêu sáng bao lâu thì tắt (ms, cấp đầu) */
  lifeMs: number;
  positions: Position[];
  /** Target Rush: số mục tiêu sáng cùng lúc */
  simultaneous: number;
  /** Smash Breaker: số khối mỗi hàng, số hàng mỗi tường, số tường (lớp) */
  columns: number;
  rows: number;
  layers: number;
  blockShape: BlockShape;
  /** Boss */
  bossLook: BossLook;
  bossImage: string | null;
  bossScale: number;
  /** điểm yếu mở bao lâu (ms) và nghỉ giữa hai lần mở (ms) */
  weakWindowMs: number;
  weakGapMs: number;
  /** số cú liên tiếp để vào SUPER COMBO, và hệ số sát thương khi SUPER COMBO */
  superComboAt: number;
  superMultiplier: number;
  /** Né đòn: tỉ lệ găng đấm liền 2–3 cú (0–1) */
  comboChance: number;
  /** Chinh phục giá trị cốt lõi: mục tiêu là nhân vật (mặc định) hay hồng tâm */
  rushLook: "character" | "board";
  /** Cỡ chữ in trên vật thể (bao cát, khối, bục, hộp quà): 0,7–1,4 (1 = tự vừa khít, đẹp nhất) */
  labelScale: number;
  /** Đập vỡ: độ cứng tường — 0 = không có khối cứng, 1 = vừa (mặc định), 2 = rất cứng (nhiều khối đá/thép) */
  wallHardness: number;
  /** Né đòn: làm méo vùng má khi trúng đòn — CHỈ khi người chơi tự bật trước ván (mặc định tắt) */
  faceWarp: boolean;
  /** Né đòn: lớp phủ MẶT SƯNG & BẦM TÍM tích luỹ theo số cú bị trúng (mặc định bật) */
  faceSwell: boolean;
  /** Salary Hunter: vật phẩm ra liên tục ngẫu nhiên hay theo từng đợt */
  huntPattern: "random" | "waves";
  waveSize: number;
  waveEveryMs: number;
  /** sát thương của một cú đấm thường (x1) */
  baseDamage: number;
  /** tốc độ tăng độ khó 0.5 (chậm) – 2 (nhanh) */
  ramp: number;
  /** cỡ mục tiêu chung 0.6–1.6 */
  targetScale: number;
  winCondition: WinCondition;
  /** winCondition = "hits": đủ bao nhiêu cú thì thắng */
  targetHits: number;
  sound: boolean;
  fx: "full" | "simple";
}

export interface ScoringSettings {
  /** điểm mặc định mỗi cú (mục tiêu không đặt điểm riêng) */
  perPunch: number;
  /** bật thưởng combo (dùng thể lệ combo của sự kiện) */
  combo: boolean;
  /** thưởng khi phá mục tiêu đặc biệt */
  specialBonus: number;
  /** thưởng khi phá xong (bao bay đi / khối vỡ / hạ một giai đoạn Boss) */
  clearBonus: number;
  /** thưởng khi chiến thắng (dọn sạch tường / hạ Boss / đủ số cú) */
  winBonus: number;
  /** thưởng mỗi giây còn lại khi thắng trước giờ */
  timeBonusPerS: number;
}

export interface Challenge {
  id: string;
  /** null = mẫu hệ thống (Super Admin) hoặc dữ liệu chỉ có trên máy */
  tenantId: string | null;
  scope: ChallengeScope;
  mode: GameModeKey;
  /** Tên trò chơi trên màn hình (VD "ĐẤM BAO CÁT") */
  displayName: string;
  /** Tên thử thách (VD "ĐẤM BAY ÁP LỰC") */
  title: string;
  subtitle: string;
  program: string;
  company: string;
  description: string;
  mainMessage: string;
  instructions: string;
  winText: string;
  endText: string;
  /** BẢN TIẾNG ANH của nội dung tuỳ biến — trống thì hiển thị bản tiếng Việt (không tự dịch tên riêng / khẩu hiệu) */
  en: ChallengeTexts;
  branding: { primary: string; secondary: string; logo: string | null; background: string | null; cardImage: string | null; /** bản Người lớn: đèn sân khấu/sàn LED theo màu nhận diện */ stageTint: boolean; /** bản Người lớn: logo phát sáng trên sàn sân khấu */ logoOnStage: boolean };
  targets: ChallengeTarget[];
  gameplay: GameplaySettings;
  scoring: ScoringSettings;
  sounds: { start: SoundKey; score: SoundKey; win: SoundKey };
  /** SALARY HUNT + POWER-UP (không dùng cho Punch Clown) */
  rewards: RewardSettings;
  /** cách xếp hạng thử thách này */
  ranking: RankBy;
  durationS: number;
  difficulty: Difficulty;
  status: ChallengeStatus;
  version: number;
  /** mẫu gốc đã nhân bản ra thử thách này (kế thừa mẫu) */
  parentId: string | null;
  parentVersion: number | null;
  createdBy: string;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChallengeTexts {
  displayName: string;
  title: string;
  subtitle: string;
  description: string;
  mainMessage: string;
  instructions: string;
  winText: string;
  endText: string;
}
export const TEXT_FIELDS: readonly (keyof ChallengeTexts)[] = ["displayName", "title", "subtitle", "description", "mainMessage", "instructions", "winText", "endText"];
function emptyTexts(): ChallengeTexts {
  return { displayName: "", title: "", subtitle: "", description: "", mainMessage: "", instructions: "", winText: "", endText: "" };
}

export const LIMITS = {
  title: 60,
  shortText: 80,
  longText: 400,
  label: 40,
  targets: 30,
  durationMin: 5,
  durationMax: 600,
} as const;

/** Trường cấu hình nào dùng cho chế độ nào. Builder ẩn trường không áp dụng; validate đặt lại giá trị mặc định. */
export const MODE_FIELDS: Record<GameModeKey, readonly (keyof GameplaySettings)[]> = {
  clown: ["ramp", "targetScale", "sound", "fx"],
  bag: ["baseDamage", "bagCount", "bagShape", "labelScale", "ramp", "targetScale", "winCondition", "targetHits", "sound", "fx"],
  rush: ["spawnMs", "lifeMs", "positions", "simultaneous", "rushLook", "labelScale", "ramp", "targetScale", "winCondition", "targetHits", "sound", "fx"],
  smash: ["baseDamage", "columns", "rows", "layers", "wallHardness", "blockShape", "labelScale", "ramp", "targetScale", "winCondition", "sound", "fx"],
  hunt: ["huntPattern", "waveSize", "waveEveryMs", "ramp", "targetScale", "sound", "fx"],
  boss: ["baseDamage", "bossLook", "bossImage", "bossScale", "weakWindowMs", "weakGapMs", "superComboAt", "superMultiplier", "ramp", "winCondition", "sound", "fx"],
  dodge: ["spawnMs", "comboChance", "faceSwell", "faceWarp", "ramp", "sound", "fx"],
};
/** Điều kiện thắng hợp lệ theo chế độ */
export const MODE_WINS: Record<GameModeKey, readonly WinCondition[]> = {
  clown: ["time"],
  bag: ["time", "clear", "hits"],
  rush: ["time", "hits"],
  smash: ["time", "clear"],
  boss: ["clear"],
  hunt: ["time"],
  dodge: ["time"],
};
/** Trường mục tiêu nào có nghĩa theo chế độ */
export const TARGET_FIELDS: Record<GameModeKey, readonly (keyof ChallengeTarget)[]> = {
  clown: ["label"],
  bag: ["label", "description", "icon", "color", "image", "points", "hp", "special", "size"],
  rush: ["label", "description", "icon", "color", "image", "points", "special", "size"],
  smash: ["label", "description", "icon", "color", "image", "points", "hp", "special"],
  boss: ["label", "description", "color", "image", "points", "hp"],
  hunt: [],
  dodge: ["label", "color"],
};
export const MIN_TARGETS: Record<GameModeKey, number> = { clown: 0, bag: 1, rush: 1, smash: 1, boss: 1, hunt: 0, dodge: 2 };
export const MAX_TARGETS: Record<GameModeKey, number> = { clown: 30, bag: 30, rush: 20, smash: 30, boss: 6, hunt: 0, dodge: 2 };

export function defaultGameplay(): GameplaySettings {
  return {
    bagCount: 3,
    bagShape: "classic",
    spawnMs: 1100,
    lifeMs: 1400,
    positions: ["left", "right", "top", "bottom", "center"],
    simultaneous: 1,
    columns: 4,
    rows: 2,
    layers: 2,
    blockShape: "brick",
    bossLook: "robot",
    bossImage: null,
    bossScale: 1,
    weakWindowMs: 1300,
    weakGapMs: 700,
    superComboAt: 8,
    superMultiplier: 2,
    comboChance: 0.25,
    labelScale: 1,
    wallHardness: 1,
    rushLook: "character",
    faceWarp: false,
    faceSwell: true,
    baseDamage: 100,
    huntPattern: "random",
    waveSize: 4,
    waveEveryMs: 6000,
    ramp: 1,
    targetScale: 1,
    winCondition: "time",
    targetHits: 40,
    sound: true,
    fx: "full",
  };
}

export function defaultScoring(): ScoringSettings {
  return { perPunch: 10, combo: true, specialBonus: 50, clearBonus: 20, winBonus: 200, timeBonusPerS: 5 };
}

const PALETTE = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ec4899", "#14b8a6", "#f97316"];

/** Tạo mục tiêu mới với giá trị mặc định hợp lý cho chế độ */
export function newTarget(mode: GameModeKey, label: string, i = 0, id?: string): ChallengeTarget {
  return {
    id: id ?? `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    label,
    description: "",
    icon: mode === "rush" ? "⭐" : mode === "smash" ? "" : mode === "bag" ? "💥" : "",
    color: PALETTE[i % PALETTE.length],
    image: null,
    points: mode === "boss" ? 10 : mode === "smash" ? 15 : 10,
    // mặc định CHƠI ĐƯỢC trong 60 giây (≈ 3–9 cú mỗi khối); quản trị đặt 1.000 / 2.000 HP… tuỳ ý
    hp: mode === "bag" ? 800 : mode === "smash" ? 300 * (1 + (i % 3)) : mode === "boss" ? 3000 : 100,
    special: false,
    size: 1,
    labelEn: "",
    descriptionEn: "",
  };
}

/** Bản tiếng Anh của nội dung mẫu (giá trị khởi tạo — quản trị đổi được) */
export const SAMPLE_EN: Record<GameModeKey, { displayName: string; title: string; labels: string[]; win: string; desc?: string; how?: string }> = {
  clown: { displayName: "PUNCH CLOWN", title: "PUNCH CALM", labels: [], win: "You stayed so calm!" },
  bag: { displayName: "BOXING BAG", title: "PUNCH AWAY THE NEGATIVES", labels: ["Pressure", "Procrastination", "Fear of failure", "Fear of change", "Self-doubt", "Self-limits"], win: "You knocked every negative away!", desc: "Pound the message-carrying sandbags — enough hits and the bag flies off, revealing the next message.", how: "Stand in front of the camera, hands up at your chest. Punch straight at the bag — enough hits and it flies away!" },
  rush: { displayName: "TARGET RUSH", title: "CONQUER OUR CORE VALUES", labels: ["Proactive", "Creative", "Dedicated", "Responsible", "United"], win: "Amazing reflexes!", desc: "Targets light up left, right, top, bottom and center — hit the lit one fast.", how: "Only hit the target that is LIT. Hitting an unlit target scores nothing." },
  smash: { displayName: "SMASH BREAKER", title: "BREAK THE BARRIERS", labels: ["Old mindset", "Fear of challenges", "Lack of connection", "Fear of change", "Self-limits"], win: "Every barrier is broken!", desc: "Smash wall after wall — tough blocks need more hits, golden blocks pay big.", how: "Smash each block. Cracked blocks need more hits; golden blocks pay big." },
  boss: { displayName: "BOSS FIGHT", title: "DEFEAT THE CHALLENGE", labels: ["Deadline", "Market pressure", "Growth barriers", "Disconnection"], win: "You knocked out the challenge!", desc: "Strike the weak points when the Boss opens up and drain its energy before time runs out.", how: "Wait for the Boss to open a weak point (glowing ring), then punch fast. Chain hits for a SUPER COMBO!" },
  dodge: { displayName: "DODGE MASTER", title: "DODGE THE SPRING GLOVES", labels: ["Pressure", "Deadline"], win: "Lightning reflexes!", desc: "Two spring gloves pop out of gift boxes and punch at your face — lean or duck to dodge.", how: "Watch the box shake, then lean left/right or duck. Each dodge scores; getting hit breaks your combo." },
  hunt: { displayName: "SALARY HUNTER", title: "HUNT THE 13TH-MONTH BONUS", labels: [], win: "You are a top reward hunter!", desc: "Salary bags, envelopes and gold coins appear everywhere — punch them to collect the most rewards.", how: "Salary bags, envelopes and gold coins appear all over the screen. Punch to collect — items vanish when their time runs out." },
};

/** Nội dung mẫu ban đầu (theo ví dụ trong yêu cầu) — chỉ là giá trị khởi tạo, người dùng đổi được tất cả */
export const SAMPLE_CONTENT: Record<GameModeKey, { displayName: string; title: string; labels: string[]; win: string }> = {
  clown: { displayName: "ĐẤM CHÚ HỀ", title: "PUNCH CALM", labels: [], win: "Bạn thật bình tĩnh!" },
  bag: { displayName: "ĐẤM BAO CÁT", title: "ĐẤM BAY NHỮNG ĐIỀU TIÊU CỰC", labels: ["Áp lực", "Trì hoãn", "Sợ thất bại", "Ngại thay đổi", "Thiếu tự tin", "Giới hạn bản thân"], win: "Bạn đã đấm bay mọi điều tiêu cực!" },
  rush: { displayName: "ĐẤM MỤC TIÊU", title: "CHINH PHỤC GIÁ TRỊ CỐT LÕI", labels: ["Chủ động", "Sáng tạo", "Tận tâm", "Trách nhiệm", "Đồng lòng"], win: "Phản xạ tuyệt vời!" },
  smash: { displayName: "ĐẬP VỠ MỤC TIÊU", title: "PHÁ VỠ RÀO CẢN", labels: ["Tư duy cũ", "Ngại thử thách", "Thiếu kết nối", "Sợ thay đổi", "Giới hạn bản thân"], win: "Mọi rào cản đã bị phá vỡ!" },
  boss: { displayName: "ĐẤU TRÙM", title: "ĐÁNH BẠI THÁCH THỨC", labels: ["Deadline", "Áp lực thị trường", "Rào cản tăng trưởng", "Sự thiếu kết nối"], win: "Bạn đã hạ gục thách thức!" },
  hunt: { displayName: "THỢ SĂN LƯƠNG THƯỞNG", title: "SĂN LƯƠNG THÁNG 13", labels: [], win: "Bạn là thợ săn lương thưởng xuất sắc!" },
  dodge: { displayName: "NÉ ĐÒN", title: "NÉ GĂNG LÒ XO", labels: ["Áp lực", "Deadline"], win: "Phản xạ tia chớp!" },
};

export function newChallengeId(): string {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "").slice(0, 16) : Math.random().toString(36).slice(2, 18);
  return `ch_${r}`;
}

/** Thử thách mới cho một chế độ, điền sẵn nội dung mẫu */
export function newChallenge(mode: GameModeKey, by = "", now = Date.now()): Challenge {
  const s = SAMPLE_CONTENT[mode];
  const gp = defaultGameplay();
  if (mode === "boss") gp.winCondition = "clear";
  if (mode === "smash") {
    gp.winCondition = "clear";
    gp.columns = Math.min(5, Math.max(3, s.labels.length));
    // Đo thực tế: máy tự chơi phá hết 2 lớp trong 12,6 s / 60 s → quá dễ. 4 lớp, khối cứng dần theo lớp.
    gp.layers = 4;
    gp.ramp = 1.5;
  }
  const se = SAMPLE_EN[mode];
  const targets = s.labels.map((l, i) => ({ ...newTarget(mode, l, i, `t${i + 1}`), labelEn: se.labels[i] ?? "" }));
  if (mode === "smash" && targets.length) targets[targets.length - 1].special = true;
  return {
    id: newChallengeId(),
    tenantId: null,
    scope: "local",
    mode,
    displayName: s.displayName,
    title: s.title,
    subtitle: "",
    program: "",
    company: "",
    description: MODE_INFO[mode].description,
    mainMessage: "",
    instructions: defaultInstructions(mode),
    winText: s.win,
    endText: "Cảm ơn bạn đã tham gia!",
    en: { ...emptyTexts(), displayName: se.displayName, title: se.title, winText: se.win, endText: "Thanks for playing!", description: se.desc ?? "", instructions: se.how ?? "" },
    branding: { primary: "#7c3aed", secondary: "#fbbf24", logo: null, background: null, cardImage: null, stageTint: false, logoOnStage: true },
    targets,
    gameplay: gp,
    scoring: defaultScoring(),
    sounds: { start: "default", score: "default", win: "default" },
    rewards: defaultRewards(mode),
    ranking: mode === "hunt" ? "reward" : "score",
    durationS: mode === "boss" || mode === "smash" ? 60 : 30,
    difficulty: "auto",
    status: "draft",
    version: 0,
    parentId: null,
    parentVersion: null,
    createdBy: by,
    updatedBy: by,
    createdAt: now,
    updatedAt: now,
  };
}

export function defaultInstructions(mode: GameModeKey): string {
  switch (mode) {
    case "bag":
      return "Đứng trước camera, giơ hai tay lên trước ngực. Đấm thẳng vào bao cát — đủ số cú thì bao bay đi!";
    case "rush":
      return "Chỉ đấm mục tiêu ĐANG SÁNG. Đấm nhầm mục tiêu tắt không được điểm.";
    case "smash":
      return "Đấm vỡ từng khối. Khối có vết nứt cần thêm cú đấm; khối vàng thưởng lớn.";
    case "hunt":
      return "Túi lương, phong bì, xu vàng xuất hiện khắp màn hình. Đấm trúng để thu thập — vật phẩm hết giờ sẽ biến mất.";
    case "boss":
      return "Chờ Boss mở điểm yếu (vòng sáng) rồi đấm thật nhanh. Đánh liên tiếp để kích hoạt SUPER COMBO!";
    default:
      return "Đấm trúng mặt chú hề trước khi chú thụt xuống.";
  }
}

// ---------------------------------------------------------------- kiểm tra dữ liệu

export interface ValidationResult {
  ok: boolean;
  value: Challenge;
  /** lỗi chặn lưu / xuất bản (tiếng Việt, hiện cho người dùng) */
  errors: string[];
  /** giá trị đã bị sửa cho hợp lệ (cắt chữ dài, đưa về khoảng cho phép...) */
  warnings: string[];
}

// ký tự điều khiển, ký tự định hướng (bidi) có thể làm vỡ / đánh lừa hiển thị
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;

/** Chuỗi an toàn: bỏ ký tự điều khiển, gộp khoảng trắng, cắt độ dài (đếm theo ký tự, không cắt đôi emoji) */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== "string") return "";
  let s = v.replace(CONTROL, "").normalize("NFC");
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  s = s.trim();
  const chars = Array.from(s);
  return chars.length > max ? chars.slice(0, max).join("").trim() : s;
}

const COLOR_RE = /^#[0-9a-f]{6}$/i;
export function cleanColor(v: unknown, fallback: string): string {
  if (typeof v === "string" && /^#[0-9a-f]{3}$/i.test(v)) return "#" + v.slice(1).split("").map((c) => c + c).join("").toLowerCase();
  return typeof v === "string" && COLOR_RE.test(v) ? v.toLowerCase() : fallback;
}

/** id ảnh: chỉ chấp nhận id do kho ảnh sinh ra (chữ, số, gạch) — không nhận URL ngoài */
const ASSET_RE = /^[A-Za-z0-9_:-]{4,80}$/;
export function cleanAsset(v: unknown): string | null {
  return typeof v === "string" && ASSET_RE.test(v) ? v : null;
}

function num(v: unknown, lo: number, hi: number, fallback: number, int = true): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const c = Math.min(hi, Math.max(lo, n));
  return int ? Math.round(c) : Math.round(c * 100) / 100;
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Kiểm tra + chuẩn hoá. Không bao giờ ném lỗi: dữ liệu hỏng → giá trị mặc định + danh sách lỗi. */
export function validateChallenge(raw: unknown, opts: { forPublish?: boolean } = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const mode = pick(r.mode, GAME_MODES, "bag");
  if (r.mode !== mode) errors.push("Chế độ chơi không hợp lệ.");
  const base = newChallenge(mode, "", 0);
  const text = (k: string, max: number, multi = false) => {
    const v = cleanText(r[k], max, multi);
    if (typeof r[k] === "string" && Array.from((r[k] as string).trim()).length > max) warnings.push(`“${k}” dài quá ${max} ký tự — đã cắt bớt.`);
    return v;
  };

  const id = typeof r.id === "string" && ID_RE.test(r.id) ? r.id : newChallengeId();
  const title = text("title", LIMITS.title);
  if (!title) errors.push("Chưa có tên thử thách.");
  const displayName = text("displayName", LIMITS.title) || MODE_INFO[mode].nameVi.toUpperCase();

  const g = (r.gameplay && typeof r.gameplay === "object" ? r.gameplay : {}) as Record<string, unknown>;
  const d = base.gameplay;
  const positions = Array.isArray(g.positions) ? [...new Set(g.positions.filter((p): p is Position => POSITIONS.includes(p as Position)))] : d.positions;
  const gameplay: GameplaySettings = {
    bagCount: num(g.bagCount, 1, 5, d.bagCount),
    bagShape: pick(g.bagShape, ["classic", "round", "tall"] as const, d.bagShape),
    spawnMs: num(g.spawnMs, 300, 5000, d.spawnMs),
    lifeMs: num(g.lifeMs, 400, 6000, d.lifeMs),
    positions: positions.length ? positions : d.positions,
    simultaneous: num(g.simultaneous, 1, 3, d.simultaneous),
    columns: num(g.columns, 2, 6, d.columns),
    rows: num(g.rows, 1, 4, d.rows),
    layers: num(g.layers, 1, 5, d.layers),
    blockShape: pick(g.blockShape, ["brick", "rounded", "glass", "stone"] as const, d.blockShape),
    bossLook: pick(g.bossLook, ["robot", "monster", "blob", "image"] as const, d.bossLook),
    bossImage: cleanAsset(g.bossImage),
    bossScale: num(g.bossScale, 0.6, 1.4, d.bossScale, false),
    weakWindowMs: num(g.weakWindowMs, 400, 4000, d.weakWindowMs),
    weakGapMs: num(g.weakGapMs, 0, 4000, d.weakGapMs),
    superComboAt: num(g.superComboAt, 3, 50, d.superComboAt),
    superMultiplier: num(g.superMultiplier, 1, 5, d.superMultiplier, false),
    comboChance: num(g.comboChance, 0, 0.8, d.comboChance, false),
    labelScale: num(g.labelScale, 0.7, 1.4, d.labelScale, false),
    rushLook: pick(g.rushLook, ["character", "board"] as const, d.rushLook),
    wallHardness: num(g.wallHardness, 0, 2, d.wallHardness, false),
    faceWarp: g.faceWarp === true,
    faceSwell: g.faceSwell !== false,
    baseDamage: num(g.baseDamage, 1, 100000, d.baseDamage),
    huntPattern: pick(g.huntPattern, ["random", "waves"] as const, d.huntPattern),
    waveSize: num(g.waveSize, 2, 10, d.waveSize),
    waveEveryMs: num(g.waveEveryMs, 2000, 20000, d.waveEveryMs),
    ramp: num(g.ramp, 0.5, 2, d.ramp, false),
    targetScale: num(g.targetScale, 0.6, 1.6, d.targetScale, false),
    winCondition: pick(g.winCondition, MODE_WINS[mode], MODE_WINS[mode][0]),
    targetHits: num(g.targetHits, 5, 999, d.targetHits),
    sound: g.sound === undefined ? true : !!g.sound,
    fx: pick(g.fx, ["full", "simple"] as const, d.fx),
  };
  if (gameplay.bossLook === "image" && !gameplay.bossImage) gameplay.bossLook = "robot";
  if (positions.length === 0 && Array.isArray(g.positions)) warnings.push("Chưa chọn vị trí xuất hiện nào — dùng cả 5 vị trí.");
  if (gameplay.lifeMs < 400) gameplay.lifeMs = 400;

  const s = (r.scoring && typeof r.scoring === "object" ? r.scoring : {}) as Record<string, unknown>;
  const ds = base.scoring;
  const scoring: ScoringSettings = {
    perPunch: num(s.perPunch, 1, 1000, ds.perPunch),
    combo: s.combo === undefined ? true : !!s.combo,
    specialBonus: num(s.specialBonus, 0, 5000, ds.specialBonus),
    clearBonus: num(s.clearBonus, 0, 5000, ds.clearBonus),
    winBonus: num(s.winBonus, 0, 10000, ds.winBonus),
    timeBonusPerS: num(s.timeBonusPerS, 0, 100, ds.timeBonusPerS),
  };

  const rawTargets = Array.isArray(r.targets) ? r.targets : [];
  if (rawTargets.length > MAX_TARGETS[mode]) warnings.push(`Tối đa ${MAX_TARGETS[mode]} ${MODE_INFO[mode].targetNoun} — phần dư đã bỏ.`);
  const seen = new Set<string>();
  const targets: ChallengeTarget[] = [];
  rawTargets.slice(0, MAX_TARGETS[mode]).forEach((x, i) => {
    const t = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const dt = newTarget(mode, "", i, `t${i + 1}`);
    let tid = typeof t.id === "string" && ID_RE.test(t.id) ? t.id : `t${i + 1}`;
    while (seen.has(tid)) tid = `${tid}_${i}`;
    seen.add(tid);
    const label = cleanText(t.label, LIMITS.label);
    if (!label) {
      errors.push(`${cap(MODE_INFO[mode].targetNoun)} thứ ${i + 1} chưa có tên.`);
    }
    targets.push({
      id: tid,
      label,
      description: cleanText(t.description, LIMITS.shortText),
      icon: Array.from(cleanText(t.icon, 8)).slice(0, 2).join(""),
      color: cleanColor(t.color, dt.color),
      image: cleanAsset(t.image),
      points: num(t.points, 0, 1000, dt.points),
      hp: num(t.hp, 1, 10_000_000, dt.hp),
      special: !!t.special,
      size: num(t.size, 0.6, 1.6, 1, false),
      labelEn: cleanText(t.labelEn, LIMITS.label),
      descriptionEn: cleanText(t.descriptionEn, LIMITS.shortText),
    });
  });
  if (targets.length < MIN_TARGETS[mode]) errors.push(`Cần ít nhất ${MIN_TARGETS[mode]} ${MODE_INFO[mode].targetNoun}.`);

  const b = (r.branding && typeof r.branding === "object" ? r.branding : {}) as Record<string, unknown>;
  const snd = (r.sounds && typeof r.sounds === "object" ? r.sounds : {}) as Record<string, unknown>;
  const status = pick(r.status, ["draft", "published", "archived"] as const, "draft");
  const value: Challenge = {
    id,
    tenantId: typeof r.tenantId === "string" && ID_RE.test(r.tenantId) ? r.tenantId : null,
    scope: pick(r.scope, ["system", "tenant", "local"] as const, "local"),
    mode,
    displayName,
    title,
    subtitle: text("subtitle", LIMITS.shortText),
    program: text("program", LIMITS.shortText),
    company: text("company", LIMITS.shortText),
    description: text("description", LIMITS.longText, true),
    mainMessage: text("mainMessage", LIMITS.shortText),
    instructions: text("instructions", LIMITS.longText, true),
    winText: text("winText", LIMITS.shortText),
    endText: text("endText", LIMITS.shortText),
    en: (() => {
      const e = (r.en && typeof r.en === "object" ? r.en : {}) as Record<string, unknown>;
      const out = emptyTexts();
      for (const k of TEXT_FIELDS) out[k] = cleanText(e[k], k === "description" || k === "instructions" ? LIMITS.longText : k === "title" || k === "displayName" ? LIMITS.title : LIMITS.shortText, k === "description" || k === "instructions");
      return out;
    })(),
    branding: {
      primary: cleanColor(b.primary, base.branding.primary),
      secondary: cleanColor(b.secondary, base.branding.secondary),
      logo: cleanAsset(b.logo),
      background: cleanAsset(b.background),
      cardImage: cleanAsset(b.cardImage),
      stageTint: b.stageTint === true,
      logoOnStage: b.logoOnStage !== false,
    },
    targets,
    gameplay,
    scoring,
    sounds: { start: pick(snd.start, SOUNDS, "default"), score: pick(snd.score, SOUNDS, "default"), win: pick(snd.win, SOUNDS, "default") },
    rewards: validateRewards(r.rewards, mode, errors, warnings),
    ranking: pick(r.ranking, RANK_BY, mode === "hunt" ? "reward" : "score"),
    durationS: num(r.durationS, LIMITS.durationMin, LIMITS.durationMax, base.durationS),
    difficulty: pick(r.difficulty, ["easy", "normal", "hard", "auto"] as const, "auto"),
    status,
    version: num(r.version, 0, 1e6, 0),
    parentId: typeof r.parentId === "string" && ID_RE.test(r.parentId) ? r.parentId : null,
    parentVersion: r.parentVersion == null ? null : num(r.parentVersion, 0, 1e6, 0),
    createdBy: cleanText(r.createdBy, LIMITS.shortText),
    updatedBy: cleanText(r.updatedBy, LIMITS.shortText),
    createdAt: num(r.createdAt, 0, 1e14, 0),
    updatedAt: num(r.updatedAt, 0, 1e14, 0),
  };
  if (mode === "hunt" && !value.rewards.items.some((i) => i.enabled && i.kind === "reward" && i.weight > 0)) errors.push("Salary Hunter cần ít nhất 1 vật phẩm thưởng đang bật (tỷ lệ > 0).");
  if (opts.forPublish) {
    if (mode === "bag" && gameplay.winCondition === "clear" && !targets.length) errors.push("Điều kiện “phá hết bao” cần ít nhất 1 bao cát.");
    if (mode === "boss" && targets.reduce((a, t) => a + Math.ceil(t.hp / gameplay.baseDamage), 0) < 3) errors.push("Boss quá yếu (dưới 3 cú là hạ) — tăng HP hoặc giảm sát thương.");
  }
  return { ok: errors.length === 0, value, errors: [...new Set(errors)], warnings };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Dấu vân tay nội dung (để biết hai bản có giống nhau — VD sự kiện đang dùng bản cũ hơn mẫu) */
export function challengeFingerprint(c: Challenge): string {
  const { id: _i, status: _s, version: _v, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, tenantId: _t, scope: _sc, parentId: _p, parentVersion: _pv, ...content } = c;
  const json = JSON.stringify(content);
  let h = 2166136261;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** Ảnh mà thử thách cần (để tải về máy chơi offline) */
export function challengeAssets(c: Challenge): string[] {
  const out = [c.branding.logo, c.branding.background, c.branding.cardImage, c.gameplay.bossImage, ...c.targets.map((t) => t.image), ...c.rewards.items.map((t) => t.image)];
  return [...new Set(out.filter((x): x is string => !!x))];
}

// ---------------------------------------------------------------- cấu hình chế độ theo sự kiện

/** Một chế độ trong một sự kiện: bật/tắt + bản chụp (snapshot) thử thách đã xuất bản tại lúc gán */
export interface EventModeSlot {
  mode: GameModeKey;
  enabled: boolean;
  /** thứ tự hiện trên màn hình CHOOSE YOUR CHALLENGE */
  order: number;
  challengeId: string | null;
  /** phiên bản đã gán — mẫu gốc đổi sau đó KHÔNG làm đổi sự kiện, trừ khi người có quyền chủ động cập nhật */
  version: number | null;
  snapshot: Challenge | null;
}

export function defaultEventModes(): EventModeSlot[] {
  return GAME_MODES.map((m, i) => ({ mode: m, enabled: m === "clown", order: i, challengeId: null, version: null, snapshot: null }));
}

export function normalizeEventModes(raw: unknown): EventModeSlot[] {
  const arr = Array.isArray(raw) ? raw : [];
  // MỞ KHOÁ MẶC ĐỊNH: cả 6 trò bật sẵn với thử thách mẫu; trò nào chưa gán thử thách riêng thì chạy bản mẫu.
  // Quản trị viên vẫn tắt từng trò trong Admin (enabled=false được giữ nguyên).
  const out = sampleEventModes();
  if (!arr.length) return out;
  // Danh sách lưu từ bản 0.6 khi chưa ai cấu hình (mọi trò ngoài Punch Clown đều tắt, không gán thử thách)
  // là "mặc định cũ" chứ không phải lựa chọn của quản trị viên → mở khoá.
  const touched = arr.some((x) => !!x && typeof x === "object" && (x as Record<string, unknown>).mode !== "clown" && (!!(x as Record<string, unknown>).enabled || !!(x as Record<string, unknown>).snapshot));
  for (const x of arr) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const slot = out.find((s) => s.mode === o.mode);
    if (!slot) continue;
    if (touched || slot.mode === "clown") slot.enabled = !!o.enabled;
    slot.order = num(o.order, 0, 99, slot.order);
    if (o.snapshot && slot.mode !== "clown") {
      const v = validateChallenge(o.snapshot);
      // snapshot hỏng / sai chế độ → bỏ gán, KHÔNG đem dữ liệu hỏng vào game
      if (v.ok && v.value.mode === slot.mode) {
        slot.snapshot = { ...v.value, status: "published" };
        slot.challengeId = v.value.id;
        slot.version = v.value.version;
      }
    }
    if (slot.mode === "clown" && o.snapshot) {
      const v = validateChallenge(o.snapshot);
      if (v.value.mode === "clown") {
        slot.snapshot = { ...v.value, status: "published" };
        slot.challengeId = v.value.id;
        slot.version = v.value.version;
      }
    }
  }
  // chế độ mới mà chưa gán thử thách thì không thể bật
  for (const s of out) if (s.mode !== "clown" && !s.snapshot) s.enabled = false;
  out.sort((a, b) => a.order - b.order);
  return out;
}

/** Gán bản đã xuất bản vào sự kiện (tạo snapshot đóng băng) */
export function assignToSlot(slots: EventModeSlot[], c: Challenge): EventModeSlot[] {
  if (c.status !== "published") throw new Error("Chỉ gán được thử thách ĐÃ XUẤT BẢN.");
  return slots.map((s) => (s.mode === c.mode ? { ...s, enabled: true, challengeId: c.id, version: c.version, snapshot: structuredCloneSafe(c) } : s));
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function enabledModes(slots: EventModeSlot[]): EventModeSlot[] {
  return slots.filter((s) => s.enabled && (s.mode === "clown" || s.snapshot)).sort((a, b) => a.order - b.order);
}

// ---------------------------------------------------------------- SALARY HUNT & POWER-UP

/**
 * Vật phẩm trong game. Giá trị thưởng là TIỀN ẢO trong trò chơi — không tự động là tiền doanh nghiệp phải chi.
 * - reward: cộng vào TỔNG LƯƠNG THƯỞNG (tách riêng khỏi điểm phá huỷ);
 * - power: tăng HỆ SỐ SÁT THƯƠNG và HỆ SỐ ĐIỂM (đặt riêng từng hệ số) trong thời hạn cấu hình;
 * - gold: tăng HỆ SỐ GIÁ TRỊ LƯƠNG THƯỞNG (GOLD x2 / x3 / GOLD RUSH) — tách hẳn khỏi sát thương và điểm;
 * - energy: nạp thanh năng lượng; đầy → SUPER PUNCH;
 * - super: kích hoạt SUPER PUNCH ngay.
 */
export type ItemKind = "reward" | "power" | "gold" | "energy" | "super";
/**
 * Cách xếp hạng:
 * - reward: tổng giá trị lương thưởng (bằng nhau → nhiều vật phẩm hơn → xong sớm hơn)
 * - items: số vật phẩm thu thập
 * - score: điểm trò chơi (điểm phá huỷ / điểm thu thập)
 * - combined: điểm + lương thưởng (mỗi 1.000 đơn vị thưởng = 1 điểm)
 */
export type RankBy = "reward" | "items" | "score" | "combined";
export const RANK_BY: readonly RankBy[] = ["reward", "items", "score", "combined"];
/** Nhóm của phần thưởng: lương / thưởng — để báo cáo "tổng lương" và "tổng thưởng" riêng */
export type RewardCategory = "salary" | "bonus";
export type Rarity = "common" | "rare" | "epic";
export type ItemFx = "sparkle" | "burst" | "gold" | "jackpot";

export interface RewardItem {
  id: string;
  kind: ItemKind;
  name: string;
  /** tên tiếng Anh (trống → dùng tên tiếng Việt) */
  nameEn: string;
  icon: string;
  color: string;
  image: string | null;
  enabled: boolean;
  /** reward: giá trị thưởng ảo */
  value: number;
  /** điểm trò chơi khi thu thập ("điểm thu thập") */
  points: number;
  /** chỉ xuất hiện từ % thời gian lượt chơi trở đi (VD Jackpot ở giai đoạn cuối = 70) */
  appearFrom: number;
  category: RewardCategory;
  rarity: Rarity;
  /** trọng số xuất hiện tương đối (0 = không bao giờ xuất hiện ngẫu nhiên) */
  weight: number;
  /** tối đa bao nhiêu lần xuất hiện trong một lượt (0 = không giới hạn) */
  maxPerRound: number;
  /** tồn tại trên màn hình bao lâu nếu không bị đấm (ms) */
  lifeMs: number;
  fx: ItemFx;
  /** power: hệ số sát thương và hệ số điểm (1–4, đặt riêng) */
  damageMult: number;
  scoreMult: number;
  /** gold: hệ số giá trị lương thưởng (1–4) */
  rewardMult: number;
  /** energy: lượng năng lượng nạp */
  energy: number;
  /** có thể rơi ra khi phá mục tiêu */
  droppable: boolean;
}

export type PowerDuration = "time" | "punches";

export interface RewardSettings {
  /** bật SĂN LƯƠNG THƯỞNG (vật phẩm reward) */
  enabled: boolean;
  /** bật POWER-UP (power / energy / super) */
  powerEnabled: boolean;
  /** đơn vị hiển thị, VD "đ", "điểm thưởng", "xu" */
  unit: string;
  items: RewardItem[];
  /** A. vật phẩm xuất hiện ngẫu nhiên */
  spawn: { enabled: boolean; everyMs: number; maxOnScreen: number };
  /** B. vật phẩm rơi ra sau khi phá mục tiêu */
  drops: { enabled: boolean; chanceNormal: number; chanceSpecial: number; maxPerBreak: number; bossItemId: string | null };
  /** thời hạn POWER x2/x3/x4: theo giây hoặc theo số cú đấm trúng tiếp theo */
  power: { mode: PowerDuration; seconds: number; punches: number; stack: boolean };
  /** thời hạn GOLD x2/x3: theo giây (GOLD RUSH) hoặc theo số vật phẩm thu thập tiếp theo */
  gold: { mode: PowerDuration; seconds: number; punches: number };
  /** thanh năng lượng → SUPER PUNCH */
  energy: { enabled: boolean; max: number; multiplier: number; mode: PowerDuration; seconds: number; punches: number };
  /** giới hạn tổng thưởng một lượt (chống số quá lớn) */
  maxTotal: number;
}

let itemSeq = 0;
export function newItem(kind: ItemKind, name: string, over: Partial<RewardItem> = {}): RewardItem {
  return {
    id: over.id ?? `i${Date.now().toString(36)}${(itemSeq++).toString(36)}`,
    kind,
    name,
    nameEn: "",
    icon: kind === "power" ? "⚡" : kind === "gold" ? "✨" : kind === "energy" ? "🔋" : kind === "super" ? "💥" : "🪙",
    color: kind === "power" ? "#3b82f6" : kind === "gold" ? "#eab308" : kind === "energy" ? "#22d3ee" : kind === "super" ? "#ef4444" : "#f59e0b",
    image: null,
    enabled: true,
    value: kind === "reward" ? 50000 : 0,
    points: kind === "reward" ? 10 : 5,
    appearFrom: 0,
    category: "bonus",
    rarity: "common",
    weight: 10,
    maxPerRound: 0,
    lifeMs: 2500,
    fx: "sparkle",
    damageMult: kind === "power" ? 2 : 1,
    scoreMult: kind === "power" ? 2 : 1,
    rewardMult: kind === "gold" ? 2 : 1,
    energy: kind === "energy" ? 25 : 0,
    droppable: true,
    ...over,
  };
}

/** Danh mục mẫu (giá trị minh hoạ — quản trị viên đổi được tất cả) */
export function defaultRewardItems(): RewardItem[] {
  return [
    newItem("reward", "Xu đồng", { nameEn: "Bronze coin", id: "coin_bronze", icon: "🟤", color: "#b45309", value: 10000, weight: 30, category: "bonus" }),
    newItem("reward", "Xu bạc", { nameEn: "Silver coin", id: "coin_silver", icon: "⚪", color: "#94a3b8", value: 20000, weight: 22, category: "bonus" }),
    newItem("reward", "Xu vàng", { nameEn: "Gold coin", id: "coin_gold", icon: "🪙", color: "#f59e0b", value: 50000, weight: 16, category: "bonus" }),
    newItem("reward", "Túi lương", { nameEn: "Salary bag", id: "salary_bag", icon: "💰", color: "#16a34a", value: 100000, weight: 10, category: "salary", rarity: "rare", fx: "burst" }),
    newItem("reward", "Phong bì thưởng", { nameEn: "Bonus envelope", id: "envelope", icon: "🧧", color: "#dc2626", value: 200000, weight: 6, category: "bonus", rarity: "rare", fx: "burst" }),
    newItem("reward", "Hòm thưởng", { nameEn: "Reward chest", id: "chest", icon: "🎁", color: "#a855f7", value: 500000, weight: 2, category: "bonus", rarity: "epic", fx: "gold", lifeMs: 2200 }),
    newItem("reward", "Thưởng KPI", { nameEn: "KPI bonus", id: "kpi", icon: "📈", color: "#0ea5e9", value: 150000, weight: 7, category: "bonus", rarity: "rare", points: 15 }),
    newItem("reward", "Jackpot", { id: "jackpot", icon: "👑", color: "#eab308", value: 1000000, weight: 0.5, category: "bonus", rarity: "epic", fx: "jackpot", lifeMs: 2000, maxPerRound: 1, points: 100, appearFrom: 70 }),
    newItem("power", "POWER x2", { id: "power_x2", icon: "⚡", color: "#3b82f6", damageMult: 2, scoreMult: 2, weight: 6, rarity: "rare", fx: "burst" }),
    newItem("power", "POWER x3", { id: "power_x3", icon: "⚡", color: "#a855f7", damageMult: 3, scoreMult: 3, weight: 3, rarity: "rare", fx: "burst" }),
    newItem("power", "POWER x4", { id: "power_x4", icon: "⚡", color: "#ef4444", damageMult: 4, scoreMult: 4, weight: 1, rarity: "epic", fx: "gold" }),
    newItem("gold", "GOLD x2", { id: "gold_x2", icon: "✨", color: "#eab308", rewardMult: 2, weight: 3, rarity: "rare", fx: "burst" }),
    newItem("gold", "GOLD x3", { id: "gold_x3", icon: "🌟", color: "#f97316", rewardMult: 3, weight: 1, rarity: "epic", fx: "gold" }),
    newItem("energy", "ENERGY", { id: "energy", icon: "🔋", color: "#22d3ee", energy: 25, weight: 10 }),
    newItem("energy", "MEGA ENERGY", { id: "mega_energy", icon: "🔋", color: "#06b6d4", energy: 60, weight: 2, rarity: "rare", fx: "burst" }),
  ];
}

export function defaultRewards(mode: GameModeKey): RewardSettings {
  // Né đòn: người chơi né chứ không đấm → mặc định tắt vật phẩm (quản trị bật lại được)
  const on = mode !== "clown" && mode !== "dodge";
  const items = defaultRewardItems();
  // Salary Hunter: không bắt buộc Power-up (không có gì để phá) — mặc định chỉ GOLD; các chế độ phá: không bật GOLD
  for (const it of items) {
    if (mode === "hunt" && (it.kind === "power" || it.kind === "energy")) it.enabled = false;
    if (mode !== "hunt" && it.kind === "gold") it.enabled = false;
  }
  return {
    enabled: on,
    powerEnabled: on,
    unit: "đ",
    items,
    spawn: { enabled: mode === "bag" || mode === "rush" || mode === "hunt", everyMs: mode === "hunt" ? 900 : 3500, maxOnScreen: mode === "hunt" ? 5 : 2 },
    drops: { enabled: mode === "smash" || mode === "bag" || mode === "boss", chanceNormal: 30, chanceSpecial: 80, maxPerBreak: 3, bossItemId: "jackpot" },
    power: { mode: "time", seconds: 5, punches: 5, stack: false },
    gold: { mode: "time", seconds: 5, punches: 3 },
    energy: { enabled: mode !== "hunt", max: 100, multiplier: 4, mode: "punches", seconds: 5, punches: 5 },
    maxTotal: 1_000_000_000,
  };
}

const ITEM_KINDS: readonly ItemKind[] = ["reward", "power", "gold", "energy", "super"];

function validateRewards(raw: unknown, mode: GameModeKey, errors: string[], warnings: string[]): RewardSettings {
  const d = defaultRewards(mode);
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const itemsRaw = Array.isArray(r.items) ? r.items : raw === undefined ? d.items : [];
  if (itemsRaw.length > 40) warnings.push("Tối đa 40 vật phẩm — phần dư đã bỏ.");
  const seen = new Set<string>();
  const items: RewardItem[] = [];
  itemsRaw.slice(0, 40).forEach((x, i) => {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const kind = pick(o.kind, ITEM_KINDS, "reward");
    let id = typeof o.id === "string" && ID_RE.test(o.id) ? o.id : `item${i + 1}`;
    while (seen.has(id)) id = `${id}_${i}`;
    seen.add(id);
    const name = cleanText(o.name, LIMITS.label);
    if (!name) errors.push(`Vật phẩm thứ ${i + 1} chưa có tên.`);
    const di = newItem(kind, name, { id });
    items.push({
      id,
      kind,
      name,
      nameEn: cleanText(o.nameEn, LIMITS.label),
      icon: Array.from(cleanText(o.icon, 8)).slice(0, 2).join("") || di.icon,
      color: cleanColor(o.color, di.color),
      image: cleanAsset(o.image),
      enabled: o.enabled === undefined ? true : !!o.enabled,
      value: kind === "reward" ? num(o.value, 0, 100_000_000, 0) : 0,
      points: num(o.points, 0, 10000, di.points),
      appearFrom: num(o.appearFrom, 0, 95, 0),
      category: pick(o.category, ["salary", "bonus"] as const, "bonus"),
      rarity: pick(o.rarity, ["common", "rare", "epic"] as const, "common"),
      weight: num(o.weight, 0, 1000, di.weight, false),
      maxPerRound: num(o.maxPerRound, 0, 999, 0),
      lifeMs: num(o.lifeMs, 800, 10000, di.lifeMs),
      fx: pick(o.fx, ["sparkle", "burst", "gold", "jackpot"] as const, "sparkle"),
      // hệ số chỉ x1..x4 — không cho nhập x100; ba hệ số riêng, không tự dùng chung
      damageMult: kind === "power" ? num(o.damageMult ?? o.multiplier, 1, 4, 2) : 1,
      scoreMult: kind === "power" ? num(o.scoreMult ?? o.multiplier, 1, 4, 2) : 1,
      rewardMult: kind === "gold" ? num(o.rewardMult, 1, 4, 2) : 1,
      energy: kind === "energy" ? num(o.energy, 1, 1000, 25) : 0,
      droppable: o.droppable === undefined ? true : !!o.droppable,
    });
  });
  const sp = (r.spawn && typeof r.spawn === "object" ? r.spawn : {}) as Record<string, unknown>;
  const dr = (r.drops && typeof r.drops === "object" ? r.drops : {}) as Record<string, unknown>;
  const pw = (r.power && typeof r.power === "object" ? r.power : {}) as Record<string, unknown>;
  const en = (r.energy && typeof r.energy === "object" ? r.energy : {}) as Record<string, unknown>;
  const boss = typeof dr.bossItemId === "string" && items.some((i) => i.id === dr.bossItemId) ? (dr.bossItemId as string) : null;
  const flag = (v: unknown, def: boolean) => (v === undefined ? def : !!v);
  return {
    enabled: mode === "clown" ? false : mode === "hunt" ? true : flag(r.enabled, d.enabled),
    powerEnabled: mode === "clown" ? false : flag(r.powerEnabled, d.powerEnabled),
    unit: cleanText(r.unit, 16) || d.unit,
    items,
    spawn: { enabled: flag(sp.enabled, d.spawn.enabled), everyMs: num(sp.everyMs, 800, 30000, d.spawn.everyMs), maxOnScreen: num(sp.maxOnScreen, 1, 5, d.spawn.maxOnScreen) },
    drops: {
      enabled: flag(dr.enabled, d.drops.enabled),
      chanceNormal: num(dr.chanceNormal, 0, 100, d.drops.chanceNormal),
      chanceSpecial: num(dr.chanceSpecial, 0, 100, d.drops.chanceSpecial),
      maxPerBreak: num(dr.maxPerBreak, 1, 8, d.drops.maxPerBreak),
      bossItemId: boss,
    },
    power: { mode: pick(pw.mode, ["time", "punches"] as const, "time"), seconds: num(pw.seconds, 1, 60, 5), punches: num(pw.punches, 1, 50, 5), stack: !!pw.stack },
    gold: (() => {
      const gd = (r.gold && typeof r.gold === "object" ? r.gold : {}) as Record<string, unknown>;
      return { mode: pick(gd.mode, ["time", "punches"] as const, "time"), seconds: num(gd.seconds, 1, 60, 5), punches: num(gd.punches, 1, 50, 3) };
    })(),
    energy: {
      enabled: flag(en.enabled, d.energy.enabled),
      max: num(en.max, 10, 10000, 100),
      multiplier: num(en.multiplier, 2, 4, 4),
      mode: pick(en.mode, ["time", "punches"] as const, "punches"),
      seconds: num(en.seconds, 1, 60, 5),
      punches: num(en.punches, 1, 50, 5),
    },
    maxTotal: num(r.maxTotal, 1000, 1e12, d.maxTotal),
  };
}

/** Số cú cần để phá mục tiêu HP với sát thương × hệ số (làm tròn LÊN — chỉ vỡ khi HP thực tế về 0) */
export function punchesToBreak(hp: number, baseDamage: number, multiplier = 1): number {
  return Math.ceil(hp / Math.max(1, baseDamage * multiplier));
}

/**
 * CHƠI TỰ DO / bản demo: cả 6 chế độ bật, mỗi chế độ dùng thử thách mẫu (nội dung mẫu theo ví dụ yêu cầu).
 * Đây là dữ liệu khởi tạo hiển thị được đổi hết trong Builder — không phải dữ liệu "giả" của khách hàng.
 */
export function sampleEventModes(): EventModeSlot[] {
  return GAME_MODES.map((m, i) => {
    if (m === "clown") return { mode: m, enabled: true, order: i, challengeId: null, version: null, snapshot: null };
    const c = { ...newChallenge(m, "UDIKA", 0), id: `sample_${m}`, status: "published" as const, version: 1, scope: "system" as const };
    return { mode: m, enabled: true, order: i, challengeId: c.id, version: 1, snapshot: c };
  });
}

/**
 * Bản hiển thị theo ngôn ngữ. "en": trường tiếng Anh có nội dung thì dùng, trống thì GIỮ tiếng Việt (fallback rõ ràng,
 * không bao giờ ra chữ rỗng). Không đổi id / luật / điểm — chỉ chữ.
 */
export function localizeChallenge(c: Challenge, lang: "vi" | "en"): Challenge {
  if (lang === "vi") return c;
  const out: Challenge = JSON.parse(JSON.stringify(c));
  for (const k of TEXT_FIELDS) if (c.en?.[k]) out[k] = c.en[k];
  out.targets = c.targets.map((t) => ({ ...t, label: t.labelEn || t.label, description: t.descriptionEn || t.description }));
  out.rewards = { ...c.rewards, items: c.rewards.items.map((i) => ({ ...i, name: i.nameEn || i.name })) };
  return out;
}
