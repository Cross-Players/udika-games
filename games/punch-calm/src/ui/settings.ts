import {
  CLOWN_SPRITES,
  DEFAULT_DURATION_S,
  DEFAULT_ENEMIES,
  DIFFICULTY,
  DURATION_LIMITS_S,
  DURATION_PRESETS_S,
  OLD_DEFAULT_NAMES,
  STORAGE_KEYS,
  type DifficultyMode,
} from "../config";
import type { GameOptions } from "../game/Game";
import { QUOTE_SUGGESTIONS } from "../data/quotes";
import { getCustomText, parseQuotes, setCustomText } from "../data/quoteSource";
import type { EnemyProfile } from "../types";
import { refreshMicSelect, renderVoiceSlot } from "./voiceSlots";
import { qualityPref, setQualityPref, type QualityPref } from "../render/quality";
import { loadAttract, saveAttract } from "./attract";

const AVATAR_PX = 256;

export interface Settings {
  enemies: EnemyProfile[];
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function loadSettings(): Settings {
  let enemies = read<EnemyProfile[]>(STORAGE_KEYS.enemies);
  if (!enemies) {
    // Chuyển dữ liệu bản cũ (1 đối thủ) sang đối thủ số 1
    const old = read<EnemyProfile>(STORAGE_KEYS.enemy);
    enemies = old ? [old] : [];
  }
  const merged = DEFAULT_ENEMIES.map((d, i) => {
    const e = { ...d, ...(enemies?.[i] ?? {}) };
    if (OLD_DEFAULT_NAMES.includes(e.name)) e.name = d.name; // đổi tên mặc định cũ sang mới
    return e;
  });
  return { enemies: merged };
}

/** Chuẩn hoá thời lượng: số nguyên giây trong giới hạn cho phép */
export function clampDuration(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return DEFAULT_DURATION_S;
  return Math.min(DURATION_LIMITS_S.max, Math.max(DURATION_LIMITS_S.min, n));
}

const TRACKING_KEY = "punchcalm.tracking";
/** Cách nhận diện tay (Phần 54.5) — cài đặt của THIẾT BỊ, không theo sự kiện. Mặc định theo cổ tay (chạy được với găng). */
export function loadTracking(): "pose" | "hand" {
  try {
    return localStorage.getItem(TRACKING_KEY) === "hand" ? "hand" : "pose";
  } catch {
    return "pose";
  }
}
function saveTracking(m: string): void {
  try {
    localStorage.setItem(TRACKING_KEY, m === "hand" ? "hand" : "pose");
  } catch {
    /* bỏ qua */
  }
}

export function loadGameOptions(): GameOptions {
  const o = read<Partial<GameOptions>>(STORAGE_KEYS.gameOptions) ?? {};
  const difficulty = (o.difficulty && o.difficulty in DIFFICULTY ? o.difficulty : "auto") as DifficultyMode;
  return { durationS: clampDuration(o.durationS ?? DEFAULT_DURATION_S), difficulty };
}

function saveGameOptions(o: GameOptions): void {
  try {
    localStorage.setItem(STORAGE_KEYS.gameOptions, JSON.stringify({ durationS: o.durationS, difficulty: o.difficulty }));
  } catch {
    /* bỏ qua */
  }
}

function save(s: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.enemies, JSON.stringify(s.enemies));
  } catch {
    /* ảnh quá lớn hoặc bộ nhớ bị chặn — vẫn dùng được trong phiên này */
  }
}

/** Cắt ảnh thành hình vuông ở giữa và thu nhỏ còn 256px để lưu gọn. */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = AVATAR_PX;
      c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, AVATAR_PX, AVATAR_PX);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("Không đọc được ảnh"));
    img.src = url;
  });
}

/** Tạo khối nhập liệu cho từng đối thủ trong hộp thoại cài đặt. */
function buildEnemyRows(container: HTMLElement, draft: Settings): void {
  container.innerHTML = "";
  draft.enemies.forEach((e, i) => {
    const row = document.createElement("div");
    row.className = "enemy-row";
    row.innerHTML = `
      <span class="box-no">Hộp ${i + 1}</span>
      <img class="avatar" alt="" />
      <div class="enemy-fields">
        <input class="enemy-name" maxlength="24" placeholder="Tên đối thủ" />
        <div class="enemy-actions">
          <label class="file-btn">📷 Chọn ảnh<input type="file" accept="image/*" hidden /></label>
          <button type="button" class="link-btn">Mặt hề</button>
        </div>
        <span class="avatar-err"></span>
        <div class="voice-slots"></div>
      </div>`;
    const img = row.querySelector("img")!;
    const name = row.querySelector<HTMLInputElement>(".enemy-name")!;
    const file = row.querySelector<HTMLInputElement>("input[type=file]")!;
    const err = row.querySelector<HTMLElement>(".avatar-err")!;
    const show = () => {
      img.src = e.avatar ?? CLOWN_SPRITES[i % CLOWN_SPRITES.length].src;
      img.classList.toggle("empty", !e.avatar);
    };
    name.value = e.name;
    name.addEventListener("input", () => (e.name = name.value));
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      if (!f) return;
      // Báo lỗi bằng dòng chữ, không dùng setCustomValidity: lỗi đó không tự xoá
      // nên ô tên bị kẹt "không hợp lệ" và form chặn nút Lưu — chọn ảnh khác cũng không lưu được.
      err.textContent = "";
      try {
        e.avatar = await shrinkImage(f);
        show();
      } catch (ex) {
        file.value = ""; // cho phép chọn lại đúng file đó
        err.textContent = `${(ex as Error).message} — chọn ảnh JPG/PNG khác nhé.`;
      }
    });
    row.querySelector(".link-btn")!.addEventListener("click", () => {
      e.avatar = null;
      file.value = "";
      err.textContent = "";
      show();
    });
    show();
    renderVoiceSlot(row.querySelector(".voice-slots")!, i);
    container.append(row);
  });
}

/** Gắn hộp thoại cài đặt. onChange chạy mỗi khi người dùng bấm Lưu. */
export function initSettings(onChange: (s: Settings) => void, onOpen: () => void, onClose: () => void, allow: () => Promise<boolean> = async () => true): void {
  const dialog = document.getElementById("settings-dialog") as HTMLDialogElement;
  const rows = document.getElementById("enemy-rows")!;
  const quotesBox = document.getElementById("custom-quotes") as HTMLTextAreaElement;
  const quotesCount = document.getElementById("quotes-count")!;
  const chips = document.getElementById("quote-chips")!;
  const durSel = document.getElementById("duration-select") as HTMLSelectElement;
  const durCustom = document.getElementById("duration-custom") as HTMLInputElement;
  const diffSel = document.getElementById("difficulty-select") as HTMLSelectElement;
  let draft = loadSettings();

  durSel.innerHTML = "";
  for (const d of DURATION_PRESETS_S) durSel.add(new Option(d < 60 ? `${d} giây` : `${d / 60} phút${d % 60 ? ` ${d % 60} giây` : ""}`, String(d)));
  durSel.add(new Option("Tự nhập...", "custom"));
  durCustom.min = String(DURATION_LIMITS_S.min);
  durCustom.max = String(DURATION_LIMITS_S.max);
  diffSel.innerHTML = "";
  for (const [k, v] of Object.entries(DIFFICULTY)) diffSel.add(new Option(v.label, k));
  const showOptions = () => {
    const o = loadGameOptions();
    const preset = (DURATION_PRESETS_S as readonly number[]).includes(o.durationS);
    durSel.value = preset ? String(o.durationS) : "custom";
    durCustom.value = String(o.durationS);
    durCustom.hidden = preset;
    diffSel.value = o.difficulty;
  };
  durSel.addEventListener("change", () => {
    durCustom.hidden = durSel.value !== "custom";
    if (!durCustom.hidden) durCustom.focus();
  });

  const countQuotes = () => {
    const n = parseQuotes(quotesBox.value).length;
    quotesCount.textContent = n ? `${n} câu của bạn sẽ được dùng` : "Đang dùng câu nhắc mặc định";
  };
  quotesBox.addEventListener("input", countQuotes);
  chips.innerHTML = "";
  for (const q of QUOTE_SUGGESTIONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = `+ ${q}`;
    b.onclick = () => {
      const cur = quotesBox.value.trim();
      quotesBox.value = cur ? `${cur.replace(/,$/, "")}, ${q}` : q;
      countQuotes();
    };
    chips.append(b);
  }

  document.getElementById("btn-settings")!.addEventListener("click", async () => {
    // trạm sự kiện / thi chính thức: Cài đặt (thời lượng, độ khó, nhận diện) chỉ dành cho nhân viên
    if (!(await allow())) return;
    draft = structuredClone(loadSettings());
    buildEnemyRows(rows, draft);
    void refreshMicSelect();
    quotesBox.value = getCustomText();
    countQuotes();
    showOptions();
    (document.getElementById("tracking-select") as HTMLSelectElement).value = loadTracking();
    const gfx = document.getElementById("gfx-select") as HTMLSelectElement | null;
    if (gfx) gfx.value = qualityPref();
    const at = loadAttract();
    const atOn = document.getElementById("attract-on") as HTMLInputElement | null;
    const atIdle = document.getElementById("attract-idle") as HTMLInputElement | null;
    const atBoard = document.getElementById("attract-board") as HTMLInputElement | null;
    if (atOn) atOn.checked = at.on;
    if (atIdle) atIdle.value = String(at.idleS);
    if (atBoard) atBoard.checked = at.board;
    onOpen();
    dialog.showModal();
  });

  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "save") {
      draft.enemies.forEach((e, i) => (e.name = e.name.trim() || DEFAULT_ENEMIES[i].name));
      save(draft);
      setCustomText(quotesBox.value.trim());
      saveGameOptions({
        durationS: clampDuration(durSel.value === "custom" ? durCustom.value : durSel.value),
        difficulty: diffSel.value as DifficultyMode,
      });
      saveTracking((document.getElementById("tracking-select") as HTMLSelectElement).value);
      const gfx = document.getElementById("gfx-select") as HTMLSelectElement | null;
      if (gfx) setQualityPref(gfx.value as QualityPref);
      const atOn = document.getElementById("attract-on") as HTMLInputElement | null;
      if (atOn)
        saveAttract({
          on: atOn.checked,
          idleS: Math.min(600, Math.max(20, Number((document.getElementById("attract-idle") as HTMLInputElement).value) || 60)),
          board: (document.getElementById("attract-board") as HTMLInputElement).checked,
        });
      onChange(draft);
    }
    onClose();
  });
}
