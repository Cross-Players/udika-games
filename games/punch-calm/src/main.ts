import "./net/installGuard";
import "./ui/style";
import { applyDom, lang, langSwitcher, onLang, renderRich, t, type I18nKey } from "./i18n";
// Phải import đầu tiên: bắt được cả lỗi xảy ra khi các module khác khởi tạo.
import { breadcrumb, isChunkLoadError, logError, markBooted, setContextProvider } from "./telemetry/errorLog";
import { IN_APP, IS_ANDROID, SYSTEM_BROWSER, chromeIntentUrl } from "./env/inApp";
import { bootPerf, diag, getCaps, onProfileChange, perfManager } from "./perf/runtime";
import { lowerQualityLive } from "./render/quality";
import { cameraPlayable } from "./env/capabilities";
import { Game } from "./game/Game";
import { MouseInput } from "./input/mouseInput";
import { Diagnostics } from "./ui/diagnostics";
import { startAutoSync, syncNow } from "./sync/sync";
import { requireStaff } from "./ui/staffPin";
import { ChoosePanel, cardsFor } from "./ui/choose";
import { preloadFonts } from "./ui/fonts";
import { cameraTips, showErrorDialog } from "./ui/errorDialog";
import { ModeHud } from "./ui/modeHud";
import { challengeAssets, localizeChallenge, newChallenge, validateChallenge, type EventModeSlot, type GameModeKey } from "./challenge/schema";
import { loadStation } from "./input/station";
import { CameraInput } from "./input/cameraInput";
import { CameraError, listCameras } from "./input/camera";
import { Renderer } from "./render/renderer";
import { Hud } from "./ui/hud";
import { comboAudio } from "./audio/comboAudio";
import { latency } from "./input/latency";
import { issueHelp } from "./input/quality";
import type { TrackBlock } from "./input/cameraInput";
import { Pwa } from "./pwa/pwa";
import { comboSignature } from "./engine/combo";
import { QuoteToast } from "./ui/quoteToast";
import { initSettings, loadGameOptions, loadSettings, loadTracking } from "./ui/settings";
import { sound, unlockAudio } from "./audio/sfx";
import { customVoices } from "./audio/customVoices";
import { initQuotes } from "./data/quoteSource";
import { Tips } from "./ui/tips";
import { initShare } from "./ui/share";
import { ResultPopup } from "./ui/result";
import { CONFIG, LEVEL_PLAN, STORAGE_KEYS } from "./config";
import { setStage, showRecovery } from "./ui/stage";
import { ThemeStudio } from "./studio/studio";
import { loadActiveEvent, type EventRecord } from "./theme/events";
import { loadAsset, preload } from "./theme/assets";
import { referencedAssets } from "./theme/theme";
import { awardFor } from "./engine/rules";
import { opportunityScale } from "./engine/opportunity";
import { listPlays, newMatchId, renamePlay, savePlay } from "./theme/plays";
import { askFighter, cleanFighterName, renameFighter, type Fighter } from "./ui/fighter";
import { setDodgeWarp } from "./modes/dodge";
import { Arena } from "./mp/arena";
import { Attract } from "./ui/attract";
import { rankBy, type RankRule } from "./engine/ranking";
import { freePlay } from "./theme/events";
import { initPanels, openLeaderboard, updateChips, cameraBlockedByFrame } from "./ui/home";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>("stage");
let pointerHead: { x: number; y: number } | null = null;
canvas.addEventListener("pointermove", (e) => {
  const r = canvas.getBoundingClientRect();
  pointerHead = { x: e.clientX - r.left, y: e.clientY - r.top };
});
canvas.addEventListener("pointerleave", () => (pointerHead = null));
const video = $<HTMLVideoElement>("cam");
const overlay = $("overlay");
const overlayText = $("overlay-text");
const modePick = $("mode-pick");
const btnCamera = $<HTMLButtonElement>("btn-camera");
const btnMouse = $<HTMLButtonElement>("btn-mouse");
const btnResume = $<HTMLButtonElement>("btn-resume");
const camWrap = $("cam-select-wrap");
const camSelect = $<HTMLSelectElement>("cam-select");
const status = $("status");
const START_TEXT = overlayText.innerHTML;

// rc.8 Universal Play Engine: chọn hồ sơ hiệu năng + đọc dấu sự cố phiên trước TRƯỚC khi tạo canvas
const perfBoot = bootPerf();
const renderer = new Renderer(canvas);
const hud = new Hud();
const quoteToast = new QuoteToast($("quote"));
const game = new Game(renderer, hud, quoteToast);
const mouse = new MouseInput(canvas);
let camera: CameraInput | null = null;
let mode: "none" | "camera" | "mouse" = "none";
let settings = loadSettings();
game.options = loadGameOptions();
/** Chế độ đang chọn trên màn hình CHOOSE YOUR CHALLENGE (null = Punch Clown) */
let selectedSlot: EventModeSlot | null = null;
/**
 * Thông số ván: Punch Clown lấy từ Cài đặt (thời lượng, độ khó); chế độ mới lấy từ THỬ THÁCH của sự kiện.
 * Mọi chỗ đổi game.options đều đi qua đây — không để Cài đặt ghi đè thời lượng của thử thách.
 */
function syncOptions(): void {
  const base = { ...loadGameOptions(), rules: activeEvent?.rules };
  const c = selectedSlot?.mode !== "clown" ? selectedSlot?.snapshot : null;
  game.options = c ? { ...base, durationS: c.durationS, difficulty: "auto" } : base;
}
setContextProvider(() => ({
  mode,
  state: game.state,
  elapsedS: Math.round(game.elapsed / 1000),
  score: hud.score,
  delegate: camera?.delegate || undefined,
  muted: sound.muted,
}));
renderer.setEnemies(settings.enemies);
void customVoices.loadAll();

/** Sự kiện đang dùng (giao diện, danh hiệu). Nạp lại khi đóng Theme Studio. */
let activeEvent: EventRecord | null = null;
let activeImages = new Map<string, HTMLImageElement>();
/** Nhân vật được gán vào hộp nhưng thiếu ảnh (để OFFLINE READY báo đúng) */
let missingCharacters: string[] = [];
async function applyActiveTheme(): Promise<void> {
  const ev = await loadActiveEvent();
  // tải và giải mã sẵn mọi ảnh trước khi áp — không tải ảnh trong lúc chơi
  const images = await preload(referencedAssets(ev.theme));
  // Phần 56: nhân vật được chuẩn bị (ảnh giải mã, vùng tính điểm, mặt nạ) MỘT LẦN ở đây — không trong lúc chơi
  if (game.state === "playing" || game.state === "countdown") return;
  const used = new Set(ev.theme.boxes.flatMap((b) => b.cast.ids));
  missingCharacters = await game.chars.prepare(ev.theme.characters, images, used);
  if (game.applyTheme(ev.theme, images, (i) => settings.enemies[i]?.name ?? "")) {
    activeEvent = ev;
    activeImages = images;
    game.options.rules = ev.rules;
    await renderChoices(ev, images);
    hud.center.configure(ev.theme.score, window.innerWidth, window.innerHeight);
    document.title = `${ev.theme.gameName}${ev.client ? ` – ${ev.client}` : ""}`;
    $("home-title").textContent = ev.theme.gameName.toUpperCase();
    const logo = $<HTMLImageElement>("home-logo");
    const logoImg = ev.theme.idle.logo ? images.get(ev.theme.idle.logo) : null;
    logo.hidden = !logoImg;
    if (logoImg) logo.src = logoImg.src;
    void updateChips(ev.id === "free" ? "" : t("home.chipEvent", { name: ev.name }));
  }
}
/** HUD riêng của các chế độ mới + màn hình chọn thử thách */
const modeHud = new ModeHud($("hud-layer"));
game.onModeHud = (g, now) => modeHud.update(g, now);
// màn hình chọn thử thách: toàn bề ngang, phía trên cụm nút chơi (không bị bó trong cột nút)
const homeStage = document.querySelector(".home-stage")!;
const choose = new ChoosePanel(homeStage.parentElement!, homeStage);
let challengeImages = new Map<string, HTMLImageElement>();
/** Tải sẵn phông Montserrat (mọi độ đậm) TRƯỚC khi vẽ chữ lên canvas — canvas không tự chờ phông, vẽ sớm sẽ ra phông dự phòng */
const fontsReady = preloadFonts();
const fontsOrTimeout = () => Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2500))]);
async function renderChoices(ev: EventRecord, themeImages: Map<string, HTMLImageElement>): Promise<void> {
  const ids = ev.modes.flatMap((m) => (m.enabled && m.snapshot ? challengeAssets(m.snapshot) : []));
  challengeImages = ids.length ? await preload(ids) : new Map();
  for (const [k, v] of themeImages) if (!challengeImages.has(k)) challengeImages.set(k, v);
  const cards = cardsFor(ev.modes, ev.theme.gameName, loadGameOptions().durationS);
  await fontsOrTimeout();
  choose.render(cards, ev.id === "free" ? "CHOOSE YOUR CHALLENGE" : ev.name.toUpperCase(), (id) => challengeImages.get(id)?.src ?? null);
  // chỉ một chế độ bật → vào thẳng chế độ đó; nhiều chế độ → giữ lựa chọn trước nếu còn
  selectSlot(choose.selected ?? cards[0]?.slot ?? null);
}
function selectSlot(slot: EventModeSlot | null): void {
  if (["playing", "countdown", "paused", "recovering"].includes(game.state)) return;
  selectedSlot = slot;
  // chữ theo ngôn ngữ đang chọn (bản tiếng Anh do quản trị nhập; thiếu → tiếng Việt). Luật / điểm không đổi.
  const c = slot && slot.mode !== "clown" && slot.snapshot ? localizeChallenge(slot.snapshot, lang()) : null;
  game.setChallenge(c, challengeImages);
  syncOptions();
  document.body.dataset.gameMode = c ? c.mode : "clown";
}
choose.onSelect = (slot) => selectSlot(slot);

/**
 * XEM TRƯỚC từ trình tạo thử thách (admin.html mở trang này trong khung ?preview): nhận thử thách qua postMessage
 * CÙNG NGUỒN, chạy đúng giao diện người chơi bằng chuột/chạm, KHÔNG lưu kết quả.
 */
const PREVIEW = new URLSearchParams(location.search).has("preview");
/** cửa sổ LED của Show Control (display.html nhúng) — không menu, không hộp thoại trên LED */
const STAGE = new URLSearchParams(location.search).has("stage");
if (PREVIEW) {
  document.body.classList.add("preview-mode");
  window.addEventListener("message", async (e) => {
    if (e.origin !== location.origin) return;
    const d = e.data as { type?: string; challenge?: unknown };
    if (d?.type !== "punchcalm-preview") return;
    const v = validateChallenge(d.challenge);
    if (!v.value || v.value.mode === "clown") return;
    game.abort();
    result.hide();
    const c = v.value;
    const ids = challengeAssets(c);
    challengeImages = ids.length ? await preload(ids) : new Map();
    selectSlot({ mode: c.mode, enabled: true, order: 0, challengeId: c.id, version: c.version, snapshot: c });
    btnMouse.click();
  });
  parent.postMessage({ type: "punchcalm-preview-ready" }, location.origin);
}
choose.onPlay = (slot, input) => {
  selectSlot(slot);
  (input === "touch" ? btnMouse : btnCamera).click();
};
// ---- NGÔN NGỮ: gắn chữ tĩnh, nút 🇻🇳/🇬🇧 trên thanh trên + trang chủ. Đổi ngôn ngữ không reset ván / cấu hình.
document.documentElement.lang = lang();
applyDom(document);
document.querySelector(".topbar")?.prepend(langSwitcher());
document.querySelector(".home-chips")?.append(langSwitcher());
onLang(() => {
  // chỉ vẽ lại chữ; thử thách đang chơi giữ nguyên (đổi tên mục tiêu giữa ván là không công bằng) — áp cho ván sau
  if (activeEvent && !["playing", "countdown", "paused", "recovering"].includes(game.state)) void renderChoices(activeEvent, activeImages);
  else if (activeEvent) void renderChoices(activeEvent, activeImages).catch(() => {});
  hud.relabel();
  if (game.state === "menu") showOverlay(START_TEXT, false);
});
// đồng bộ kết quả lên máy chủ (chỉ khi trạm đã đăng nhập; không có mạng thì để dành, không mất)
startAutoSync(() => loadStation().stationId);
/** chủ đề sự kiện nạp xong (chọn trò mặc định + thời lượng) — màn LED Show Control chờ mốc này rồi mới nạp ván */
const themeReady = applyActiveTheme().catch(() => {});
const studio = new ThemeStudio({
  fallbackName: (i) => settings.enemies[i]?.name ?? "",
  onApply: () => void applyActiveTheme(),
  previewAward: (ev, score, images) => {
    const award = awardFor(score, ev.awards, 60, 1);
    const logo = ev.theme.idle.logo ? images.get(ev.theme.idle.logo) : null;
    const stats = { ...game.score.stats, score, targetsHit: Math.round(score / 14), maxCombo: 8, punches: Math.round(score / 12), duplicates: 0, reactionMs: [650] };
    result.show(
      { stats, durationS: 60, difficulty: "auto", seed: 0, wallMs: 60000, best: score, prevBest: 0, newRecord: false, mode: "clown", challengeId: null, challengeVersion: null },
      award,
      { eventName: ev.id === "free" ? ev.theme.gameName : ev.name, logoSrc: logo?.src ?? null, saveError: null, preview: true, combo: ev.rules.combo },
    );
  },
});
void initQuotes();

const tips = new Tips($("tip"), (action) => {
  if (action === "settings") $("btn-settings").click();
  else window.open("/feedback.html", "_blank");
});
const LEVEL_UP_TEXT: Record<number, I18nKey> = {
  2: "play.lvl2",
  3: "play.lvl3",
  4: "play.lvl4",
  5: "play.lvl5",
};
game.onLevelUp = (p, count) => {
  hud.setLevel(p.index, game.levelStarts, game.options.durationS * 1000, (game.options.rules?.levels ?? []).map((l, i) => levelLabel(l.name, i)));
  if (p.index > 0 && count) tips.show({ text: t("play.levelUp", { n: p.index + 1, name: p.name, tip: LEVEL_UP_TEXT[p.index + 1] ? t(LEVEL_UP_TEXT[p.index + 1]) : "" }) });
};
setStage("menu");
// Phần 55: PWA — cài vào màn hình chính, chơi offline, cập nhật chỉ khi KHÔNG trong ván
const pwa = new Pwa({
  busy: () => ["countdown", "playing", "paused", "recovering"].includes(game.state),
  embedded: cameraBlockedByFrame(),
  appVersion: "0.8.0",
  // OFFLINE READY chỉ khi MỌI ảnh của sự kiện đang dùng (nền, logo, nhân vật) có trong máy và mở được
  extraCheck: async () => {
    const ev = activeEvent ?? (await loadActiveEvent());
    const ids = referencedAssets(ev.theme);
    const bad: string[] = [];
    for (const id of ids) if (!(await loadAsset(id).catch(() => null))) bad.push(id);
    if (bad.length) return `Thiếu ${bad.length} ảnh của sự kiện “${ev.name}” (nền / logo / nhân vật). Mở Theme Studio để tải lại.`;
    if (missingCharacters.length) return `Thiếu ảnh của ${missingCharacters.length} nhân vật được gán vào hộp. Mở Character Studio để sửa.`;
    return null;
  },
});
pwa.init();
game.onStateChange = (s) => {
  setStage(s);
  camera?.setPaused(s === "paused");
  // dấu giai đoạn cho chẩn đoán / chống crash-loop (iOS có thể đóng trang không báo trước)
  if (s === "playing") diag().phase("PLAYING", { game: game.challenge?.mode ?? "clown", input: mode });
  else if (s === "over" || s === "menu") {
    if (diag().currentPhase === "PLAYING") diag().phase("IDLE", { state: s, score: Math.round(game.score.stats.score) });
  }
  if (s !== "recovering") showRecovery(null);
  if (s === "menu" || s === "over") pwa.idle();
};

const result = new ResultPopup(
  async () => {
    unlockAudio();
    // CHƠI LẠI: hỏi lại tên (điền sẵn võ sĩ vừa chơi → một chạm), người kế tiếp nhập tên mình
    if (!(await ensureFighter())) {
      goHome();
      return;
    }
    try {
      if (mode === "camera") setupCameraInput();
      await game.start();
      recordPlay();
      overlay.hidden = true;
      tips.start();
    } catch (e) {
      console.error(e);
      goHome();
      const msg =
        e instanceof CameraError
          ? e.message
          : (e as Error)?.name === "ModelLoadError"
            ? t("cam.retryModel", { msg: (e as Error).message })
            : t("cam.modelFailed");
      setStatus(msg, true);
    }
  },
  () => {
    goHome();
  },
);
/**
 * Hết ván: xét danh hiệu theo bộ danh hiệu của sự kiện, LƯU lượt chơi rồi mới công bố.
 * Lưu lỗi vẫn hiện kết quả cho người chơi nhưng báo rõ "chưa lưu".
 */
game.onRoundEnd = async (r) => {
  arena.roundEnded(r); // ván Arena → gửi điểm CHỐT lên máy chủ (không ảnh hưởng chơi đơn)
  if (STAGE) {
    // màn LED (Show Control): KHÔNG mở hộp kết quả / chia sẻ trên LED — kết quả lên LED bằng cảnh "Kết quả" khi kỹ thuật viên TAKE
    // ván đã khôi phục sau sự cố LED: cộng phần đã chơi trước sự cố (điểm, cú trúng, cú trượt, combo cao nhất)
    const b = stageBase ?? { score: 0, hits: 0, misses: 0, maxCombo: 0 };
    const hits = b.hits + r.stats.targetsHit;
    const misses = b.misses + r.stats.targetsMissed;
    stageFinal = { score: Math.round(b.score + r.stats.score), hits, maxCombo: Math.max(b.maxCombo, r.stats.maxCombo), acc: Math.round((hits / Math.max(1, hits + misses)) * 100), name: fighter?.name ?? "", at: Date.now(), roundId: stageRound } as typeof stageFinal;
    stageBase = null;
    tips.stop();
    result.hide();
    overlay.hidden = true;
    return;
  }
  bestShown = r.best;
  tips.stop();
  const ev = activeEvent ?? freePlay();
  const scale = opportunityScale(r.durationS, ev.rules, r.difficulty);
  const award = awardFor(r.stats.score, ev.awards, r.durationS, scale);
  let saveError: string | null = null;
  const playId = newMatchId();
  if (PREVIEW) {
    // xem trước của quản trị: không lưu kết quả, không vào bảng xếp hạng
    const ch = game.challenge;
    result.show(r, award, { eventName: "PREVIEW", logoSrc: null, saveError: null, preview: true, combo: game.score.combo, modeText: ch ? { title: ch.title, win: ch.winText, end: ch.endText, unit: ch.rewards.unit } : undefined });
    return;
  }
  try {
    await savePlay({
      id: playId,
      eventId: ev.id,
      eventName: ev.name,
      participantId: fighter?.id ?? null,
      playerName: fighter?.name ?? "",
      kind: "quick",
      durationS: r.durationS,
      difficulty: r.difficulty,
      seed: r.seed,
      score: r.stats.score,
      stats: r.stats,
      award: award.tier ? { id: award.tier.id, name: award.tier.name, message: award.tier.message, version: ev.awards.version } : null,
      personalBest: r.best,
      newRecord: r.newRecord,
      finishedAt: Date.now(),
      appVersion: "0.8.0",
      comboSig: comboSignature(game.score.combo),
      mode: r.mode,
      challengeId: r.challengeId,
      challengeVersion: r.challengeVersion,
      challengeTitle: game.challenge?.title ?? null,
      rankBy: game.challenge?.ranking ?? "score",
    });
  } catch (e) {
    saveError = (e as Error)?.message ?? t("common.unknownError");
    logError(e, "warn", { where: "savePlay" });
  }
  const logoId = ev.theme.idle.logo;
  const logo = logoId ? activeImages.get(logoId) : null;
  if (!saveError) void syncNow(loadStation().stationId).catch(() => {});
  const ch = game.challenge;
  let rank: { score: { rank: number; total: number } | null; reward: { rank: number; total: number } | null } | undefined;
  if (ch && !saveError) {
    // thứ hạng trong sự kiện, CÙNG thử thách + phiên bản (luật giống nhau mới so được)
    const same = (await listPlays(ev.id).catch(() => [])).filter((p) => p.challengeId === ch.id && p.challengeVersion === ch.version);
    const at = (rule: RankRule) => {
      const list = rankBy(same, rule);
      const i = list.findIndex((x) => x.play.id === playId);
      return i >= 0 ? { rank: list[i].rank, total: list.length } : null;
    };
    rank = { score: at("score"), reward: r.stats.ext && (r.stats.ext.itemsCollected > 0 || ch.mode === "hunt") ? at("reward") : null };
  }
  result.show(r, award, {
    eventName: ev.id === "free" ? ev.theme.gameName : ev.name,
    logoSrc: logo?.src ?? null,
    saveError,
    combo: game.score.combo,
    modeText: ch ? { title: ch.title, win: ch.winText, end: ch.endText, unit: ch.rewards.unit } : undefined,
    rank,
  });
  showPlayer(saveError ? null : playId);
};

// ---- TÊN VÕ SĨ (Phần 61): bắt buộc trước mỗi lượt, kể cả Chơi tự do; sửa được sau trận
let fighter: Fighter | null = null;
async function ensureFighter(): Promise<boolean> {
  if (PREVIEW) return true;
  const ch = game.challenge;
  const warpOption = !!ch && ch.mode === "dodge" && ch.gameplay.faceWarp;
  const f = await askFighter(fighter, { warpOption, warpDefault: false });
  if (!f) return false;
  setDodgeWarp(warpOption && !!f.warp);
  fighter = f;
  return true;
}
let lastPlayId: string | null = null;
function showPlayer(playId: string | null): void {
  lastPlayId = playId;
  const row = $("rs-player");
  row.hidden = !fighter;
  $("rs-player-name").textContent = fighter?.name ?? "";
  $("rs-player-name").hidden = false;
  ($("rs-player-input") as HTMLInputElement).hidden = true;
  $("rs-rename").hidden = !playId;
}
$("rs-rename").addEventListener("click", async () => {
  const input = $("rs-player-input") as HTMLInputElement;
  const nameEl = $("rs-player-name");
  if (input.hidden) {
    input.value = fighter?.name ?? "";
    input.hidden = false;
    nameEl.hidden = true;
    $("rs-rename").textContent = "✔";
    input.focus();
    input.select();
    return;
  }
  const n = cleanFighterName(input.value);
  if (n && fighter && lastPlayId) {
    try {
      await renamePlay(lastPlayId, n);
      renameFighter(fighter.id, n);
      fighter = { ...fighter, name: n };
      setStatus(t("fighter.renamed"));
    } catch (e) {
      logError(e, "warn", { where: "renamePlay" });
    }
  }
  nameEl.textContent = fighter?.name ?? "";
  input.hidden = true;
  nameEl.hidden = false;
  $("rs-rename").textContent = t("fighter.rename");
});
($("rs-player-input") as HTMLInputElement).addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("rs-rename").click();
});
let bestShown = 0;

function showPlays(n: unknown) {
  if (typeof n !== "number" || n < 1000) return;
  const text = t("home.plays", { n });
  document.querySelectorAll<HTMLElement>(".plays-badge").forEach((el) => {
    el.textContent = text;
    el.hidden = false;
  });
}
// Bộ đếm lượt chơi chỉ có khi chạy cùng máy chủ. Bản sự kiện / offline / máy chủ tĩnh: không gọi
// (tránh lỗi 404 lặp lại mỗi ván trong nhật ký và không gửi gì ra mạng giữa sự kiện).
let playsApi = import.meta.env.VITE_EVENT_BUILD !== "1" && location.protocol.startsWith("http");
if (playsApi)
  fetch("/api/plays")
    .then((r) => {
      if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) throw new Error("no api");
      return r.json();
    })
    .then((j) => showPlays(j.plays))
    .catch(() => (playsApi = false));
function recordPlay() {
  if (!playsApi || !navigator.onLine) return;
  fetch("/api/plays", { method: "POST" })
    .then((r) => r.json())
    .then((j) => showPlays(j.plays))
    .catch(() => {});
}

let landscape = window.innerWidth >= window.innerHeight;
function fit() {
  const nowLandscape = window.innerWidth >= window.innerHeight;
  // Xoay màn hình giữa ván: vùng chơi + vị trí hộp đổi → tạm dừng (giữ điểm, thời gian), đếm ngược lại khi chơi tiếp
  if (nowLandscape !== landscape && (game.state === "playing" || game.state === "countdown")) {
    game.pause();
    tips.stop();
    showOverlay(t("home.rotated"), true);
  }
  landscape = nowLandscape;
  game.resize(window.innerWidth, window.innerHeight);
  hud.center.resize(window.innerWidth, window.innerHeight);
  game.ensureLoop();
}
// Phần 53: đạt mốc combo → thông báo + kèn/giọng cổ vũ (offline). Điểm đã cộng trước khi gọi.
game.onCombo = (m, combo, bonus) => {
  const rules = game.score.combo;
  quoteToast.hide();
  // chế độ mới: mốc combo hiện bằng băng chữ trong sân chơi (không dùng popup DOM của Punch Clown — tránh đè HUD chế độ)
  const fx = (game.mode as unknown as { fx?: import("./modes/fx").Fx } | null)?.fx;
  if (fx) {
    // bậc combo theo đặc tả: x10 trắng+vàng · x20 SUPER vàng · x30+ MONSTER màu game + tia xoay
    const lvl = combo >= 30 ? 4 : combo >= 20 ? 3 : combo >= 10 ? 2 : 1;
    const col = combo >= 30 ? fx.accent : "#FFC53D";
    fx.announce(m.tier.title, bonus > 0 ? t("play.comboBonus", { n: bonus }) : `Combo x${combo}`, col, performance.now(), lvl, combo >= 30);
  }
  else hud.showCombo(m.tier, combo, bonus, rules);
  comboAudio.play(m.tier, Math.max(0, rules.tiers.indexOf(m.tier)), rules.language, rules.voice);
};
window.addEventListener("resize", fit);
fit();
// phiên trước bị đóng đột ngột (iOS giết tiến trình, không báo trước): báo nhẹ, KHÔNG tự tải lại, KHÔNG chặn người chơi
if (diag().previous) {
  const pv = diag().previous!;
  const cp = pv.checkpoint as { score?: number } | undefined;
  setStatus(t("perf.recovered", { phase: pv.phase, score: cp?.score ? t("perf.recoveredScore", { score: String(cp.score) }) : "" }));
  breadcrumb(`recovered from abrupt close at ${pv.phase} → ${perfBoot.profile.name} (${perfBoot.reason})`);
}
// hồ sơ hiệu năng bị hạ giữa phiên (máy quá tải kéo dài) → hạ hiệu ứng ngay, giải phóng GPU cho AI (chuyển CPU) + vẽ lại
onProfileChange((p) => {
  lowerQualityLive(p.gfx);
  if (camera?.delegate === "GPU") camera.preferCpu("profile_lowered");
  fit();
});
// theo dõi hiệu năng khi chơi + lưu checkpoint điểm 5 giây/lần (còn lại nếu trang bị đóng đột ngột)
{
  let last = 0;
  let lastCp = 0;
  let lastPerfLog = 0;
  game.onFrame = (now) => {
    if (last) perfManager.frame(now - last, now);
    last = now;
    if (now - lastCp > 5000) {
      lastCp = now;
      const st = game.score.stats;
      diag().checkpoint({ game: game.challenge?.mode ?? "clown", score: Math.round(st.score), hits: st.targetsHit, timeLeftS: Math.round(game.timeLeftMs(now) / 1000), input: mode });
      const ps = perfManager.stats();
      if ((ps.frameAvg > 38 || ps.inferMed > 60) && now - lastPerfLog > 10_000) {
        lastPerfLog = now;
        diag().event("perf_slow", {
          game: game.challenge?.mode ?? "clown",
          frameMs: Math.round(ps.frameAvg),
          inferMs: Math.round(ps.inferMed),
          delegate: camera?.delegate ?? mode,
          profile: perfManager.profile.name,
        });
      }
    }
  };
}
// Kiểm thử tự động (?qa): cho script kiểm thử đọc trạng thái game. Không ảnh hưởng người chơi.
if (new URLSearchParams(location.search).has("qa")) (window as unknown as Record<string, unknown>).__qa = { game, hud };

function setStatus(text: string, err = false) {
  status.textContent = text;
  status.classList.toggle("err", err);
}

function showOverlay(text: string, resume: boolean) {
  overlayText.innerHTML = text;
  modePick.hidden = resume;
  btnResume.hidden = !resume;
  // tạm dừng (xoay máy, chuyển ứng dụng, Esc, cài đặt…): ẩn danh sách 7 trò để nút CHƠI TIẾP nằm ngay trong màn hình,
  // không bắt người chơi cuộn xuống tìm (lỗi rc.2: nút nằm dưới ~1.800 px trên điện thoại xoay ngang)
  overlay.classList.toggle("is-paused", resume);
  setStatus("");
  overlay.hidden = false;
  overlay.scrollTop = 0;
  if (resume) requestAnimationFrame(() => btnResume.focus({ preventScroll: true }));
}

function savedCamera(): string | undefined {
  try {
    return localStorage.getItem(STORAGE_KEYS.camera) || undefined;
  } catch {
    return undefined;
  }
}

function currentCameraId(): string | undefined {
  return video.srcObject instanceof MediaStream
    ? video.srcObject.getVideoTracks()[0]?.getSettings().deviceId
    : undefined;
}

/** Hiện danh sách camera khi có từ 2 camera trở lên (tên chỉ có sau khi đã cho phép quyền camera). */
async function fillCameraList() {
  const cams = (await listCameras()).filter((c) => c.deviceId);
  camWrap.hidden = cams.length < 2;
  if (cams.length < 2) return;
  camSelect.innerHTML = "";
  for (const c of cams) camSelect.add(new Option(c.label, c.deviceId));
  const want = currentCameraId() ?? savedCamera();
  if (want && cams.some((c) => c.deviceId === want)) camSelect.value = want;
  else {
    // Chưa chọn gì: ưu tiên iPhone nếu có
    const iphone = cams.find((c) => /iphone/i.test(c.label));
    if (iphone) camSelect.value = iphone.deviceId;
  }
}
void fillCameraList();
navigator.mediaDevices?.addEventListener?.("devicechange", () => void fillCameraList());

/** Đổi camera ngay cả khi đang tạm dừng. */
camSelect.addEventListener("change", async () => {
  try {
    localStorage.setItem(STORAGE_KEYS.camera, camSelect.value);
  } catch {
    /* bỏ qua */
  }
  if (!camera) return; // chưa chơi bằng camera: sẽ dùng lựa chọn này khi bấm nút
  setStatus(t("cam.switching"));
  camera.dispose();
  camera = new CameraInput(video, canvas, camSelect.value, effectiveTracking());
  wireCamera(camera);
  game.setInput(camera, 1);
  breadcrumb("switch camera");
  try {
    await camera.start();
    setStatus(t("cam.switched"));
  } catch (e) {
    logError(e, "warn", { where: "switchCamera", errName: (e as Error)?.name });
    setStatus(e instanceof CameraError ? e.message : t("cam.cannotOpenThis"), true);
  }
});

/** Trạng thái khởi động camera và tình trạng khung hình → giao diện + game */
function wireCamera(c: CameraInput) {
  c.onPhase = (p) => {
    if (p === "permission") setStatus(t("cam.waitPermission"));
    else if (p === "model") setStatus(c.mode === "pose" ? t("cam.loadingPose") : t("cam.loadingHand"));
    else setStatus("");
  };
  c.onHealth = (h) => {
    game.setCameraHealth(h);
    camMsg = h === "stalled" ? t("cam.stalled") : h === "failed" ? t("cam.failed") : h === "ai-slow" ? t("cam.aiSlow") : null;
    camFailed = h === "failed";
    renderBlockMessage(c);
  };
  // Cổng tính điểm: không đủ điều kiện (mất người chơi, nhiều người, hình mờ...) → dừng tính điểm, nói rõ vì sao
  c.onTrack = (b) => {
    game.setBlocker("track", !!b);
    trackMsg = b;
    renderBlockMessage(c);
  };
}

/**
 * Chế độ "Hand" (khớp ngón tay) KHÔNG có khoá người chơi — có thể nhận tay người xem. Ở trạm sự kiện và thi chính thức
 * luôn dùng Pose (có vùng chơi + khoá một người). Hand chỉ còn cho chơi cá nhân.
 */
function effectiveTracking(): "pose" | "hand" {
  const st = loadStation();
  return st.stationMode || st.official ? "pose" : loadTracking();
}

let camMsg: string | null = null;
let camFailed = false;
let trackMsg: TrackBlock | null = null;
const TRACK_KEY: Record<Exclude<TrackBlock["reason"], "quality">, I18nKey> = {
  "no-player": "track.noPlayer",
  many: "track.many",
  ambiguous: "track.ambiguous",
  "left-zone": "track.leftZone",
  expired: "track.expired",
  "no-hands": "track.noHands",
};
const TRACK_TEXT = new Proxy({} as Record<keyof typeof TRACK_KEY, string>, { get: (_o, k: string) => t(TRACK_KEY[k as keyof typeof TRACK_KEY]) });
function renderBlockMessage(c: CameraInput): void {
  if (camMsg && camFailed)
    // RECOVERY_FAILED: nút kết nối lại ngay trong trò chơi (không tải lại trang, không chuyển trình duyệt)
    return showRecovery(camMsg, { label: t("cam.reconnect"), run: () => void c.reconnect() });
  if (camMsg) return showRecovery(camMsg);
  const b = trackMsg;
  if (!b) return showRecovery(null);
  if (b.reason === "quality") return showRecovery(t("track.quality", { issues: [...new Set(b.issues)].map((i) => issueHelp(i)).join(" ") }));
  if (b.reason === "expired")
    return showRecovery(TRACK_TEXT.expired, {
      label: t("track.relock"),
      run: () => {
        const r = c.relockPlayer();
        if (!r.ok) showRecovery(r.reason === "many" ? TRACK_TEXT.many : TRACK_TEXT["no-player"], { label: t("track.retry"), run: () => renderBlockMessage(c) });
      },
    });
  showRecovery(TRACK_TEXT[b.reason]);
}

/** Gắn camera làm đầu vào của ván (KHÔNG bắt đầu ván) — dùng chung cho chơi đơn và Arena */
function setupCameraInput(): CameraInput {
  mode = "camera";
  const wanted = (camWrap.hidden ? undefined : camSelect.value) || savedCamera();
  // chỉ tạo lại khi thật sự đổi camera hoặc đổi chế độ nhận diện (không huỷ oan khi vừa tắt stream về trang chủ)
  const diffCam = wanted !== undefined && (camera?.streamLive() ? wanted !== currentCameraId() : wanted !== camera?.deviceId);
  if (camera && (diffCam || camera.mode !== effectiveTracking())) {
    camera.dispose();
    camera = null;
  }
  camera ??= new CameraInput(video, canvas, wanted, effectiveTracking());
  camMsg = null;
  camFailed = false;
  trackMsg = null;
  showRecovery(null);
  wireCamera(camera);
  game.setInput(camera, 1);
  renderer.handsSource = () => camera?.hands ?? [];
  // Né đòn: vị trí đầu người chơi đã khoá + video để vẽ phủ màn
  game.trackSource = () => ({ kind: "camera", video: camera ? camera.video : null, head: camera?.head ?? null });
  renderer.preview = video;
  mouse.stop();
  return camera;
}
/** Gắn chuột / cảm ứng làm đầu vào (KHÔNG bắt đầu ván) */
function setupTouchInput(): void {
  mode = "mouse";
  camera?.dispose();
  camera = null;
  camMsg = null;
  camFailed = false;
  trackMsg = null;
  showRecovery(null);
  document.body.classList.remove("cam-on");
  renderer.handsSource = null;
  renderer.preview = null;
  // Né đòn bằng chuột / cảm ứng: "đầu" là con trỏ — rê chuột / kéo ngón tay để né
  game.trackSource = () => ({ kind: "pointer", head: pointerHead });
  game.setInput(mouse, CONFIG.mouseShowFactor);
}

btnCamera.addEventListener("click", async () => {
  unlockAudio();
  breadcrumb("click camera mode");
  if (!(await ensureFighter())) return;
  btnCamera.disabled = btnMouse.disabled = true;
  setStatus(t("cam.opening"));
  try {
    setupCameraInput();
    await game.start();
    recordPlay();
    overlay.hidden = true;
    tips.start();
    try {
      const id = currentCameraId();
      if (id) localStorage.setItem(STORAGE_KEYS.camera, id);
    } catch {
      /* bỏ qua */
    }
    void fillCameraList();
  } catch (e) {
    console.error(e);
    camera?.releaseStream(); // lỗi khi khởi động → không để camera bật vô ích (quyền riêng tư)
    // Tab mở từ trước khi deploy bản mới: file JS cũ đã mất. KHÔNG tự tải lại trang — báo để người dùng tự bấm.
    if (isChunkLoadError(e)) {
      // Không phân biệt chắc được "vừa có bản mới" hay "mất mạng / bị chặn tải thư viện AI" → nói cả hai, có nút xử lý
      setStatus(t("cam.newVersion"), true);
      logError(e, "warn", { where: "startCamera", kind: "chunk", online: navigator.onLine });
      showErrorDialog({
        title: t("err.modelTitle"),
        body: navigator.onLine ? t("err.chunkBody") : t("err.offlineBody"),
        tips: cameraTips(),
        actions: [
          { label: t("err.retry"), primary: true, run: () => btnCamera.click() },
          { label: t("err.reload"), run: () => location.reload() },
          { label: t("err.touch"), run: () => btnMouse.click() },
        ],
      });
      return;
    }
    // Lỗi camera bị từ chối quyền là bình thường — vẫn ghi lại (mức warn) để biết webview nào chặn camera
    logError(e, e instanceof CameraError ? "warn" : "error", { where: "startCamera", errName: (e as Error)?.name });
    let msg =
      e instanceof CameraError
        ? e.message
        : (e as Error)?.name === "ModelLoadError"
          ? t("cam.retryModel", { msg: (e as Error).message })
          : t("cam.modelFailed");
    if (IN_APP) msg += t("cam.inappBlocks", { app: IN_APP, browser: SYSTEM_BROWSER });
    setStatus(msg, true);
    // P0: báo lỗi NGAY GIỮA MÀN HÌNH (trước đây chỉ có dòng trạng thái nằm khuất dưới màn chọn trò)
    showErrorDialog({
      title: e instanceof CameraError ? t("err.camTitle") : t("err.modelTitle"),
      body: msg,
      tips: cameraTips(),
      actions: [
        { label: t("err.retry"), primary: true, run: () => btnCamera.click() },
        { label: t("err.touch"), run: () => btnMouse.click() },
        { label: t("err.close"), run: () => {} },
      ],
    });
  } finally {
    btnCamera.disabled = btnMouse.disabled = false;
  }
});

/** Kiểm tra camera & thiết lập trạm (Shift+C hoặc nút trong Cài đặt) — camera mở ở chế độ chờ, không tính điểm */
const diagnostics = new Diagnostics(
  () => camera,
  async () => {
    if (!camera) {
      camera = new CameraInput(video, canvas, savedCamera(), effectiveTracking());
      wireCamera(camera);
    }
    if (game.state !== "playing" && game.state !== "countdown") await camera.standby();
    return camera;
  },
);
document.getElementById("btn-diagnostics")?.addEventListener("click", async () => {
  if (await requireStaff(t("staff.diag"))) diagnostics.open();
});

btnMouse.addEventListener("click", async () => {
  // Thi chính thức: chỉ chơi bằng camera (không cho dùng chuột / chạm để lấy điểm)
  if (loadStation().official) return setStatus(t("home.officialOnlyCamera"), true);
  unlockAudio();
  if (!(await ensureFighter())) return;
  breadcrumb("click mouse mode");
  setupTouchInput();
  await game.start();
  recordPlay();
  overlay.hidden = true;
  tips.start();
});

btnResume.addEventListener("click", () => {
  unlockAudio();
  breadcrumb("resume");
  overlay.hidden = true;
  void camera?.revive("resume"); // camera có thể đã bị dừng khi trang ở nền
  game.resume();
  tips.start();
});

/** system = tạm dừng do hệ thống (ẩn tab, cuộc gọi) — vẫn áp dụng trong Arena (máy đó không thể chơi khi bị ẩn) */
function pause(system = false) {
  if (game.state !== "playing") return;
  // Arena: đồng hồ do máy chủ giữ — người chơi không tự bấm dừng riêng (chủ phòng dừng cả phòng qua dải điểm)
  if (!system && document.body.classList.contains("arena-playing")) return;
  breadcrumb("pause");
  game.pause();
  tips.stop();
  showOverlay(t("home.paused"), true);
}
$("btn-pause").addEventListener("click", () => pause());

/** Tên cấp: tên MẶC ĐỊNH (tiếng Việt) → dịch theo ngôn ngữ đang dùng; tên do sự kiện tự đặt → giữ nguyên */
function levelLabel(name: string, i: number): string {
  const plan = LEVEL_PLAN[i];
  if (!plan || name !== plan.name || lang() === "vi") return name;
  return plan.banner.charAt(0) + plan.banner.slice(1).toLowerCase();
}

/* NÚT 🏠 (v0.8.8): đang chơi → tạm dừng + hỏi xác nhận → huỷ ván (không lưu) → về màn chọn trò */
function goHome(): void {
  breadcrumb("go home");
  result.hide();
  game.abort();
  camera?.releaseStream(); // thoát chế độ chơi → TẮT camera ngay (quyền riêng tư); mô hình AI vẫn giữ để lần sau vào nhanh
  camMsg = null;
  camFailed = false;
  trackMsg = null;
  showRecovery(null);
  document.body.classList.remove("cam-on");
  tips.stop();
  setStage("menu");
  showOverlay(START_TEXT, false);
  pwa.idle();
}
let quitDlg: HTMLDialogElement | null = null;
let quitPaused = false;
function askQuit(): void {
  if (["menu", "over"].includes(game.state)) return goHome();
  quitPaused = game.state === "playing" || game.state === "countdown";
  if (quitPaused) game.pause();
  if (!quitDlg) {
    quitDlg = document.createElement("dialog");
    quitDlg.className = "quit-dialog";
    const h = document.createElement("h3");
    const p = document.createElement("p");
    const row = document.createElement("div");
    row.className = "quit-row";
    const stay = document.createElement("button");
    stay.type = "button";
    stay.className = "btn3d btn-ghost quit-stay";
    const go = document.createElement("button");
    go.type = "button";
    go.className = "btn3d btn-gold quit-go";
    row.append(stay, go);
    quitDlg.append(h, p, row);
    document.body.append(quitDlg);
    stay.addEventListener("click", () => {
      quitDlg!.close();
      if (quitPaused && game.state === "paused") game.resume();
      quitPaused = false;
    });
    go.addEventListener("click", () => {
      quitPaused = false;
      quitDlg!.close();
      goHome();
    });
  }
  (quitDlg.querySelector("h3") as HTMLElement).textContent = t("quit.title");
  (quitDlg.querySelector("p") as HTMLElement).textContent = t("quit.body");
  (quitDlg.querySelector(".quit-stay") as HTMLElement).textContent = t("quit.stay");
  (quitDlg.querySelector(".quit-go") as HTMLElement).textContent = t("quit.go");
  quitDlg.showModal();
}
$("btn-home").addEventListener("click", askQuit);

/*
 * NÚT BACK CỦA TRÌNH DUYỆT / VUỐT BACK (Android, iOS):
 * - đang trong một trò (đếm ngược / đang chơi / tạm dừng) → KHÔNG rời trang, hiện hộp hỏi "Chơi tiếp / Về trang chủ" (như nút 🏠)
 * - màn kết quả → về màn chọn trò
 * - màn chọn trò có hộp thoại đang mở → đóng hộp thoại
 * - màn chọn trò → về trang danh sách game (https://games.udika.com.vn/) khi chạy dưới /punch-calm/; bản offline → back bình thường
 * Cách làm: giữ 2 mục lịch sử cùng URL ("base" + "top"); bấm Back rơi xuống "base" → xử lý rồi đẩy lại "top".
 * Chrome bỏ qua mục lịch sử tạo ra khi người dùng CHƯA thao tác → chỉ đẩy "top" khi có chạm / phím.
 */
const NAV_KEY = "pcNav";
const SITE_ROOT = location.pathname.startsWith("/punch-calm/") ? `${location.origin}/` : null;
function navState(): string | undefined {
  const s = history.state as Record<string, unknown> | null;
  return s && typeof s === "object" ? (s[NAV_KEY] as string | undefined) : undefined;
}
function pushTop(): void {
  if (navState() === "base") history.pushState({ [NAV_KEY]: "top" }, "");
}
if (!STAGE && !PREVIEW && window.self === window.top) {
  if (navState() !== "top" && navState() !== "base") {
    const prev = history.state && typeof history.state === "object" ? history.state : {};
    history.replaceState({ ...prev, [NAV_KEY]: "base" }, "");
  }
  // đẩy "top" ở lần chạm / phím đầu tiên (và lại sau mỗi lần Back đã được xử lý)
  window.addEventListener("pointerdown", pushTop, true);
  window.addEventListener("keydown", pushTop, true);
  window.addEventListener("popstate", () => {
    if (navState() !== "base") return;
    breadcrumb(`browser back (${game.state})`);
    // đang hỏi thoát → giữ nguyên hộp hỏi
    if (quitDlg?.open) return pushTop();
    // phòng Arena: không rời phòng vì lỡ tay bấm Back (rời phòng bằng nút "Rời phòng")
    if (arena.active) return pushTop();
    if (["playing", "countdown", "paused", "recovering"].includes(game.state)) {
      pushTop();
      askQuit();
      return;
    }
    if (game.state === "over" || overlay.hidden) {
      pushTop();
      goHome();
      return;
    }
    const dlg = document.querySelector<HTMLDialogElement>("dialog[open]");
    if (dlg) {
      pushTop();
      // giống bấm Esc: để hộp thoại tự dọn (cancel) rồi mới đóng
      if (dlg.dispatchEvent(new Event("cancel", { cancelable: true }))) dlg.close();
      return;
    }
    // màn chọn trò → trang danh sách game
    if (SITE_ROOT) location.replace(SITE_ROOT);
    else history.back();
  });
}

/* Camera: đèn báo "● CAMERA ĐANG BẬT" + tự tắt camera khi ở menu / kết quả quá 90 giây không chơi */
let camIdleSince = 0;
setInterval(() => {
  const live = !!camera?.streamLive();
  document.body.classList.toggle("cam-on", live);
  if (live) document.body.dataset.camLabel = t("cam.live");
  const idle = game.state === "menu" || game.state === "over";
  if (!live || !idle) {
    camIdleSince = 0;
    return;
  }
  camIdleSince ||= performance.now();
  if (performance.now() - camIdleSince > 90_000) {
    breadcrumb("camera idle release");
    camera?.releaseStream();
    camIdleSince = 0;
  }
}, 1000);
initPanels();
$("btn-leaderboard").addEventListener("click", () => void openLeaderboard(activeEvent ?? freePlay()));
$("btn-events").addEventListener("click", async () => {
  if (await requireStaff(t("staff.studio"))) void studio.open();
});
$("btn-home-settings").addEventListener("click", () => $("btn-settings").click());
// Camera bị chặn trong khung nhúng: nút camera chỉ dẫn mở ngoài, chơi bằng chạm vẫn được
if (cameraBlockedByFrame()) {
  btnCamera.disabled = true;
  btnCamera.title = t("home.cameraBlockedTitle");
}
$("btn-studio").addEventListener("click", async () => {
  pause();
  if (await requireStaff(t("staff.studio"))) void studio.open();
});
// ẩn trang / chuyển app / khoá màn hình / cuộc gọi đến: đánh dấu "đóng bình thường" (không tính là sự cố)
window.addEventListener("pagehide", () => diag().markClean("pagehide"));
document.addEventListener("visibilitychange", () => {
  breadcrumb(`visibility ${document.visibilityState}`);
  if (document.hidden) diag().markClean("hidden");
  else diag().markActive();
  if (document.hidden) pause(true);
  else {
    void camera?.revive("visible");
    game.ensureLoop();
  }
});
// iOS khôi phục trang từ bộ nhớ đệm (back/forward) — vòng vẽ và camera cần chạy lại
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  breadcrumb("pageshow (bfcache)");
  void camera?.revive("pageshow");
  game.ensureLoop();
});
window.addEventListener("keydown", (e) => {
  // không bắt phím khi đang gõ vào ô nhập hoặc chọn
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === "Escape" || e.key === "p") pause();
  else if (e.key === " ") {
    e.preventDefault();
    if (game.state === "playing" || game.state === "countdown") pause();
    else if (game.state === "paused" && !btnResume.hidden) btnResume.click();
  } else if (e.key === "C" && e.shiftKey && !loadStation().official) {
    void requireStaff(t("staff.diag")).then((ok) => ok && diagnostics.open());
  } else if (e.key === "D" && e.shiftKey && !loadStation().official) {
    // chế độ kỹ thuật viên — không có nút trên giao diện người chơi
    renderer.debug = !renderer.debug;
    tips.show({ text: renderer.debug ? "Debug: vùng tính điểm + độ trễ camera" : "Debug: tắt" });
  } else if (e.key === "f") {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }
});

// Phần 54: số đo độ trễ camera → AI → cú đấm, hiện ở góc dưới khi bật chế độ kỹ thuật viên (Shift+D)
setInterval(() => {
  if (!renderer.debug) return;
  const r = latency.report();
  const f = (x: { avg: number; p95: number } | null) => (x ? `${x.avg.toFixed(0)} / p95 ${x.p95.toFixed(0)} ms` : "—");
  renderer.perfLines = camera
    ? [
        `AI: ${camera.mode === "pose" ? "Pose (cổ tay/găng)" : "Hand (khớp ngón)"} · ${camera.delegate || "?"}`,
        `Camera ${r.camFps} fps · AI ${r.aiFps} fps · bỏ ${r.skipped} khung cũ`,
        `Xử lý AI      ${f(r.inference)}`,
        `Tuổi khung    ${f(r.frameAge)}`,
        `Khung→cộng điểm ${f(r.punchToHit)}`,
      ]
    : ["Đang chơi bằng chuột/chạm — chưa có số đo camera"];
}, 500);

let wasPlaying = false;
initSettings(
  (s) => {
    settings = s;
    renderer.setEnemies(s.enemies);
    syncOptions();
  },
  () => {
    wasPlaying = game.state === "playing";
    game.pause();
    tips.stop();
  },
  () => {
    if (wasPlaying) showOverlay(t("home.afterSettings"), true);
    game.ensureLoop();
  },
  async () => {
    const st = loadStation();
    return st.stationMode || st.official ? requireStaff(t("staff.settings")) : true;
  },
);

// Chia sẻ: tạm dừng game khi hộp chia sẻ mở
let wasPlayingShare = false;
initShare(
  () => ({ score: hud.score, best: Math.max(bestShown, hud.score) }),
  () => {
    wasPlayingShare = game.state === "playing";
    if (wasPlayingShare) {
      game.pause();
      tips.stop();
    }
  },
  () => {
    breadcrumb("share closed");
    void camera?.revive("share");
    if (wasPlayingShare) showOverlay(t("home.afterShare"), true);
  },
);

// Mở trong Messenger / Facebook / Zalo...: camera hay bị chặn hoặc chập chờn → nhắc mở bằng trình duyệt
// rc.8: KHÔNG nhắc mở trình duyệt khác khi môi trường hiện tại đủ điều kiện chơi camera (Zalo/Facebook/Messenger có camera
// vẫn chơi ngay tại chỗ). Chỉ nhắc khi thiếu khả năng thật (không HTTPS / không getUserMedia / không WebAssembly).
const playable = cameraPlayable(getCaps());
if (!playable.ok) diag().event("not_playable_here", { missing: playable.missing, inApp: IN_APP });
if (IN_APP && !playable.ok) {
  const warn = $("inapp-warn");
  const renderWarn = () => {
    renderRich(warn, t("home.inapp", { app: IN_APP ?? "", browser: IS_ANDROID ? "Chrome" : "Safari (⋯ / ⋮)" }));
    if (IS_ANDROID) {
      const link = document.createElement("a");
      link.href = chromeIntentUrl();
      link.textContent = " → Chrome";
      warn.append(link);
    }
  };
  renderWarn();
  onLang(renderWarn);
  warn.hidden = false;
}

// Nút tắt/bật toàn bộ âm thanh
const btnSound = $<HTMLButtonElement>("btn-sound");
const renderSound = () => {
  btnSound.textContent = sound.muted ? "🔇" : "🔊";
  btnSound.title = sound.muted ? t("top.soundOn") : t("top.soundOff");
};
const toggleSound = () => {
  sound.toggle();
  unlockAudio();
  renderSound();
};
btnSound.addEventListener("click", toggleSound);
window.addEventListener("keydown", (e) => {
  if (e.key === "m" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) toggleSound();
});
renderSound();

markBooted();

// Chỉ khi dev: tua thời gian để thử nhanh, VD trong console: __game.elapsed = 170_000
if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;

// BẢNG THỬ HIỆU ỨNG cho Né đòn: thêm ?fxtest vào địa chỉ → nút xem trước cú đấm trái/phải, combo 3 cú, sao choáng, +1 mức sưng mặt
if (new URLSearchParams(location.search).has("fxtest")) {
  const panel = document.createElement("div");
  panel.className = "fx-test";
  const items: [string, "left" | "right" | "combo" | "dizzy" | "swell"][] = [["🥊 Đấm trái", "left"], ["🥊 Đấm phải", "right"], ["💥 Combo 3 cú", "combo"], ["💫 Sao choáng", "dizzy"], ["🤕 +1 sưng", "swell"]];
  for (const [label, kind] of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", () => {
      const m = game.mode as unknown as { test?: (k: string, n: number) => void } | null;
      m?.test?.(kind, performance.now());
    });
    panel.append(b);
  }
  document.body.append(panel);
}

/** chọn trò + thử thách (dùng chung: Arena và màn LED của Show Control) */
function applyGameMode(g: string, raw: unknown): string {
  if (g === "clown") {
    selectSlot(null);
    return "Punch Clown";
  }
  const v = raw ? validateChallenge(raw) : null;
  const local = activeEvent?.modes.find((m) => m.mode === g && m.snapshot)?.snapshot ?? null;
  const c = v?.value && v.value.mode === g ? v.value : (local ?? newChallenge(g as GameModeKey));
  selectSlot({ mode: c.mode, enabled: true, order: 0, challengeId: c.id, version: c.version, snapshot: c });
  return c.title;
}

// ================================================================ THI ĐẤU ARENA (nhiều máy, mỗi người một camera)
// Arena chỉ điều khiển từ xa đúng một ván chơi đơn (cùng trò, thời lượng, độ khó, seed, giờ bắt đầu theo máy chủ).
const arena = new Arena({
  game,
  stripHost: $("hud-layer"),
  fighterName: () => fighter?.name ?? "",
  challengeFor: (g) => (g === "clown" ? null : (activeEvent?.modes.find((m) => m.mode === g && m.snapshot)?.snapshot ?? newChallenge(g as GameModeKey))),
  applyChallenge: (g, raw) => applyGameMode(g, raw),
  checkCamera: async () => {
    const cam = setupCameraInput();
    await cam.standby();
  },
  useTouch: () => setupTouchInput(),
  inputKind: () => (mode === "camera" && camera ? "camera" : mode === "mouse" ? "touch" : "none"),
  hideHome: () => {
    result.hide();
    overlay.hidden = true;
    tips.start();
  },
  showHome: () => {
    result.hide();
    goHome();
  },
  unlockAudio,
});
if (new URLSearchParams(location.search).has("qa")) Object.assign((window as unknown as { __qa: Record<string, unknown> }).__qa, { arena });
$("btn-tournament").addEventListener("click", () => {
  unlockAudio();
  arena.open();
});
// CHẾ ĐỘ CHỜ SỰ KIỆN (tuỳ chọn, mặc định tắt) — độc lập với vòng chơi, không bật camera, không âm thanh
new Attract({
  // không chen vào khi đang ở phòng Arena (phòng chờ có thể đứng yên lâu)
  idleScreen: () => !STAGE && (game.state === "menu" || game.state === "over") && !overlay.hidden && $("result").hidden && !document.querySelector("dialog[open]") && !arena.active,
  topScores: async () =>
    (await listPlays((activeEvent ?? freePlay()).id))
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((p) => ({ name: p.playerName, score: p.score })),
});

// ================================================================ SHOW CONTROL — CỬA SỔ LED CHẠY GAME THẬT (?stage)
// Màn LED (display.html) nhúng trang game này ở chế độ "stage": cùng engine, cùng camera (mở MỘT lần, ngay trên máy nối LED),
// không menu / hộp thoại / nút trên LED. Mọi lệnh tới từ bàn điều khiển qua máy chủ → display.ts → window.__stage.
let stageFinal: { score: number; hits: number; maxCombo: number; acc: number; name: string; at: number; roundId?: string } | null = null;
let stageLoaded = false;
/** phần ván đã chơi TRƯỚC khi cửa sổ LED bị đóng / tải lại (máy chủ giữ, trả lại khi mở LED) */
let stageBase: { score: number; hits: number; misses: number; maxCombo: number } | null = null;
let stageRound = "";
let stageResumeReady = false;
let stageArmed = false;
let stageCamErr = "";
if (STAGE) {
  document.documentElement.classList.add("stage");
  overlay.hidden = true;
  const S = {
    async load(o: { game: string; durationS: number; difficulty: string; name: string; resume?: { roundId: string; score: number; hits: number; misses: number; maxCombo: number; timeLeftMs: number } | null }) {
      await themeReady; // không để bước khởi tạo chủ đề ghi đè trò / thời lượng vừa nạp
      if (game.state !== "menu" && game.state !== "over") game.abort();
      result.hide();
      overlay.hidden = true;
      applyGameMode(o.game, null);
      game.options = { ...game.options, durationS: o.durationS || 60, difficulty: (o.difficulty as typeof game.options.difficulty) || "auto", seed: undefined, playAtPerf: undefined };
      if (o.name) fighter = { id: `stage-${Date.now().toString(36)}`, name: o.name, createdAt: Date.now(), lastAt: Date.now() };
      stageFinal = null;
      stageLoaded = true;
      stageBase = null;
      stageResumeReady = false;
      if (o.resume && o.resume.timeLeftMs > 1500) {
        // KHÔI PHỤC ván SOLO: đồng hồ = thời gian còn lại, điểm/cú trúng cũ làm nền; chờ kỹ thuật viên bấm RESUME
        game.options = { ...game.options, durationS: Math.max(2, Math.round(o.resume.timeLeftMs / 1000)) };
        stageBase = { score: o.resume.score, hits: o.resume.hits, misses: o.resume.misses, maxCombo: o.resume.maxCombo };
        stageRound = o.resume.roundId;
        stageResumeReady = true;
      }
      overlay.hidden = true;
    },
    async arm(input: "camera" | "touch") {
      stageCamErr = "";
      if (input === "touch") {
        setupTouchInput();
        stageArmed = true;
        return;
      }
      try {
        await setupCameraInput().standby();
        stageArmed = true;
      } catch (e) {
        stageArmed = false;
        stageCamErr = (e as Error)?.message?.slice(0, 120) || "camera";
        camera?.releaseStream();
        throw e;
      }
    },
    async start() {
      if (game.state === "playing" || game.state === "countdown") return;
      if (mode === "none") await S.arm("camera").catch(() => {});
      if (mode === "none") throw new Error("no_input");
      stageFinal = null;
      if (!stageResumeReady) {
        stageBase = null;
        stageRound = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      }
      stageResumeReady = false;
      unlockAudio();
      overlay.hidden = true;
      result.hide();
      await game.start();
      overlay.hidden = true;
    },
    pause() {
      if (game.state === "playing") game.pause();
    },
    resume() {
      if (game.state !== "paused") return;
      void camera?.revive("resume");
      overlay.hidden = true;
      game.resume();
    },
    abort() {
      if (game.state === "playing" || game.state === "countdown" || game.state === "paused" || game.state === "recovering") game.abort();
      stageBase = null;
      stageResumeReady = false;
      overlay.hidden = true;
    },
    end() {
      if (game.state === "playing" || game.state === "paused" || game.state === "recovering") game.finishNow();
    },
    setAudio(muted: boolean) {
      sound.muted = muted;
    },
    info() {
      const st = game.state;
      const clockObj = (game as unknown as { clock?: { remaining(now: number): number } }).clock;
      const playing = st === "playing" || st === "paused" || st === "countdown" || st === "recovering";
      return {
        state: playing || st === "over" ? st : stageResumeReady ? "resume_ready" : stageArmed ? "armed" : stageLoaded ? "ready" : "menu",
        roundId: stageRound,
        hits: (stageBase?.hits ?? 0) + (playing ? game.score.stats.targetsHit : 0),
        misses: (stageBase?.misses ?? 0) + (playing ? game.score.stats.targetsMissed : 0),
        maxCombo: Math.max(stageBase?.maxCombo ?? 0, playing ? game.score.stats.maxCombo : 0),
        game: game.challenge?.mode ?? "clown",
        title: game.challenge?.title ?? "Punch Clown",
        name: fighter?.name ?? "",
        score: st === "over" && stageFinal ? stageFinal.score : Math.round((stageBase?.score ?? 0) + (playing ? game.score.stats.score : 0)),
        combo: game.score.combo,
        timeLeftMs: playing && clockObj ? Math.max(0, Math.round(clockObj.remaining(performance.now()))) : st === "over" ? 0 : (game.options.durationS || 60) * 1000,
        durationS: game.options.durationS,
        camera: stageCamErr ? "error" : mode === "camera" && camera ? "ok" : mode === "mouse" ? "touch" : "none",
        cameraError: stageCamErr,
        final: stageFinal,
      };
    },
    canvas: () => canvas,
  };
  (window as unknown as { __stage: typeof S }).__stage = S;
}