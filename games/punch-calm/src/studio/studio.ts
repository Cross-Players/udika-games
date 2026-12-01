import { Renderer } from "../render/renderer";
import { BoxManager } from "../game/BoxManager";
import { STILL } from "../game/Target";
import { paramsAt } from "../engine/difficulty";
import { importImage, loadAsset, preload, type AssetKind } from "../theme/assets";
import {
  ContentPicker,
  DEFAULT_RIMS,
  FONT_CHOICES,
  IDLE_LABELS,
  cleanContents,
  defaultTheme,
  normalizeTheme,
  referencedAssets,
  SCORE_MODE_LABELS,
  defaultScoreUI,
  type IdleMode,
  type ScoreMode,
  type Theme,
} from "../theme/theme";
import {
  FREE_PLAY_ID,
  STATUS_LABELS,
  createEvent,
  duplicateEvent,
  getActiveId,
  getEvent,
  listEvents,
  saveEvent,
  setActiveId,
  trashEvent,
  type EventRecord,
  type EventStatus,
} from "../theme/events";
import { freeSpaceMB } from "../theme/db";
import { DEFAULT_HIT } from "../game/BoxManager";
import { defaultAwards, defaultRules, tierRanges, validateAwards, type AwardTier } from "../engine/rules";
import { levelStarts } from "../engine/difficulty";
import { CenterScore } from "../ui/centerScore";
import { CharacterStudio } from "./characterStudio";
import { CharacterSet } from "../character/runtime";
import { CastPicker } from "../character/character";
import { ComboFx } from "../ui/comboFx";
import { COMBO_FX_LABELS, MAX_COMBO_TIERS, defaultCombo, normalizeCombo, type ComboFx as ComboFxKind, type ComboRules, type ComboTier } from "../engine/combo";
import { comboAudio, comboVoiceKey } from "../audio/comboAudio";
import { customVoices } from "../audio/customVoices";
import { unlockAudio } from "../audio/sfx";

/**
 * THEME STUDIO — tuỳ chỉnh giao diện từng sự kiện, xem trước trực tiếp, chạy thử không cần camera.
 * Mọi chữ người dùng nhập được gán bằng textContent / value — không bao giờ chèn như HTML.
 */

const DEVICES = [
  { id: "laptop", label: "Laptop 16:9", w: 1280, h: 720 },
  { id: "phone", label: "Điện thoại dọc", w: 390, h: 844 },
  { id: "phone-l", label: "Điện thoại ngang", w: 844, h: 390 },
  { id: "tv", label: "TV Full HD", w: 1920, h: 1080 },
  { id: "led", label: "LED 4:1", w: 1920, h: 480 },
  { id: "proj", label: "Máy chiếu 4:3", w: 1024, h: 768 },
] as const;

interface Draft {
  ev: EventRecord;
}

type El = HTMLElement;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string>> = {},
  ...kids: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of kids) if (c) e.append(typeof c === "string" ? document.createTextNode(c) : c);
  return e;
}

export interface StudioHooks {
  /** Tên đối thủ trong cài đặt — dùng khi hộp chưa có nội dung riêng */
  fallbackName: (box: number) => string;
  /** Gọi khi đóng studio hoặc đổi sự kiện đang dùng → game nạp lại giao diện */
  onApply: () => void;
  /** Xem trước màn chúc mừng với điểm mẫu */
  previewAward: (ev: EventRecord, score: number, images: Map<string, HTMLImageElement>) => void;
}

export class ThemeStudio {
  private root: El;
  private canvas: HTMLCanvasElement;
  private renderer: Renderer;
  private bm = new BoxManager();
  private picker: ContentPicker;
  private images = new Map<string, HTMLImageElement>();
  private draft: Draft | null = null;
  private saved = "";
  private history: string[] = [];
  private future: string[] = [];
  private histTimer = 0;
  private device: (typeof DEVICES)[number] = DEVICES[0];
  private selBox = 0;
  private raf = 0;
  private demo = true;
  private nextDemo = 0;
  private status!: El;
  private controls!: El;
  private eventSel!: HTMLSelectElement;
  private frame!: El;
  /** Xem trước điểm giữa màn hình, cùng thành phần với game thật */
  private hudLayer!: El;
  private scorePreview!: CenterScore;
  private comboPreview!: ComboFx;
  private previewScore = 0;
  /** Phần 56: nhân vật của bản nháp (xem trước giống hệt game) + Character Studio */
  private readonly chars = new CharacterSet();
  private readonly cast = new CastPicker();
  private charsVer = 0;
  private charStudio: CharacterStudio;

  constructor(private readonly hooks: StudioHooks) {
    this.canvas = h("canvas", { class: "studio-canvas" });
    this.renderer = new Renderer(this.canvas);
    this.picker = new ContentPicker(defaultTheme(), hooks.fallbackName);
    this.bm.labelFor = (b) => this.picker.next(b);
    this.bm.castFor = (b, lvl) => {
      const id = this.cast.pick(b, this.draft?.ev.theme.boxes[b]?.cast, lvl);
      return id && this.chars.get(id) ? id : null;
    };
    this.bm.charOf = (id) => this.chars.get(id);
    this.renderer.chars = this.chars;
    this.charStudio = new CharacterStudio({
      theme: () => this.theme,
      change: (mut) => this.change((t) => mut(t), true),
      locked: () => {
        const st = this.draft?.ev.status;
        // CHARACTER-25: giải đang tổ chức / đã xong → khoá nhân vật và vùng tính điểm (công bằng)
        return st === "in_progress" || st === "completed" || st === "archived"
          ? "Sự kiện đang tổ chức hoặc đã kết thúc: nhân vật và vùng tính điểm bị khoá để bảo đảm công bằng. Nhân bản sự kiện để sửa."
          : null;
      },
      addImage: (id, img) => this.images.set(id, img),
      save: () => this.save(),
      applyToGame: async () => {
        if (!this.draft) return;
        setActiveId(this.draft.ev.id);
        await this.refreshEventList();
        this.hooks.onApply();
      },
      playTest: () => {
        this.charStudio.close();
        this.demo = true;
        this.setStatus("Đang chơi thử bộ nhân vật trên khung xem trước (không ghi kết quả). Bấm “Bật / đấm” để thử.", "ok");
      },
    });
    this.root = this.build();
    document.body.append(this.root);
    this.loop = this.loop.bind(this);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  async open(): Promise<void> {
    this.root.hidden = false;
    document.body.classList.add("studio-open");
    await this.loadEvent(getActiveId());
    const free = await freeSpaceMB();
    if (free !== null && free < 100) this.setStatus(`Cảnh báo: bộ nhớ trình duyệt chỉ còn khoảng ${free} MB.`, "warn");
    this.raf ||= requestAnimationFrame(this.loop);
  }

  async close(force = false): Promise<void> {
    if (!force && this.dirty) {
      this.confirm("Bạn có thay đổi chưa lưu.", [
        ["Lưu rồi đóng", async () => (await this.save()) && this.close(true)],
        ["Bỏ thay đổi", () => this.close(true)],
        ["Ở lại", () => {}],
      ]);
      return;
    }
    this.root.hidden = true;
    document.body.classList.remove("studio-open");
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.hooks.onApply();
  }

  private get dirty(): boolean {
    return !!this.draft && JSON.stringify(this.draft.ev) !== this.saved;
  }

  private get theme(): Theme {
    return this.draft!.ev.theme;
  }

  // ---------- dữ liệu ----------

  private async loadEvent(id: string): Promise<void> {
    let ev: EventRecord | null = null;
    try {
      ev = await getEvent(id);
    } catch (e) {
      this.setStatus((e as Error).message, "err");
    }
    ev ??= (await getEvent(FREE_PLAY_ID).catch(() => null)) ?? null;
    if (!ev) return;
    this.draft = { ev };
    this.saved = JSON.stringify(ev);
    this.history = [];
    this.future = [];
    // tải sẵn và giải mã mọi ảnh của sự kiện; báo ảnh bị thiếu
    const ids = referencedAssets(ev.theme);
    this.images = await preload(ids);
    const missing = ids.filter((x) => !this.images.has(x));
    if (missing.length) this.setStatus(`Thiếu ${missing.length} ảnh của sự kiện này trên máy (có thể do trình duyệt đã xoá bộ nhớ). Hãy tải lại ảnh.`, "warn");
    else this.setStatus("");
    await this.refreshEventList();
    this.renderControls();
    this.applyPreview();
  }

  private async refreshEventList(): Promise<void> {
    let list: EventRecord[] = [];
    try {
      list = await listEvents();
    } catch (e) {
      this.setStatus((e as Error).message, "err");
    }
    const active = getActiveId();
    this.eventSel.replaceChildren(
      ...list.map((e) => {
        const o = new Option(`${e.id === active ? "● " : ""}${e.name}${e.client ? ` — ${e.client}` : ""}`, e.id);
        return o;
      }),
    );
    if (this.draft) this.eventSel.value = this.draft.ev.id;
  }

  /** Ghi nhận một thay đổi: cập nhật xem trước, lưu bước hoàn tác (gộp các thay đổi liên tục của thanh trượt) */
  private change(mut: (t: Theme, ev: EventRecord) => void, rerender = false): void {
    if (!this.draft) return;
    const before = JSON.stringify(this.draft.ev);
    mut(this.draft.ev.theme, this.draft.ev);
    this.draft.ev.theme = normalizeTheme(this.draft.ev.theme);
    if (!this.histTimer) this.history.push(before);
    if (this.history.length > 80) this.history.shift();
    this.future = [];
    clearTimeout(this.histTimer);
    this.histTimer = window.setTimeout(() => (this.histTimer = 0), 400);
    this.applyPreview();
    if (rerender) this.renderControls();
    this.updateDirty();
  }

  private undo(): void {
    const prev = this.history.pop();
    if (!prev || !this.draft) return;
    this.future.push(JSON.stringify(this.draft.ev));
    this.draft.ev = JSON.parse(prev);
    this.renderControls();
    this.applyPreview();
    this.updateDirty();
  }

  private redo(): void {
    const next = this.future.pop();
    if (!next || !this.draft) return;
    this.history.push(JSON.stringify(this.draft.ev));
    this.draft.ev = JSON.parse(next);
    this.renderControls();
    this.applyPreview();
    this.updateDirty();
  }

  /** Lưu. Chỉ báo thành công khi đã ghi và đọc lại được. */
  private async save(): Promise<boolean> {
    if (!this.draft) return false;
    this.setStatus("Đang lưu...");
    try {
      const ev = await saveEvent(this.draft.ev);
      this.draft.ev = ev;
      this.saved = JSON.stringify(ev);
      const t = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      this.setStatus(`Đã lưu lúc ${t} ✓`, "ok");
      await this.refreshEventList();
      this.updateDirty();
      if (ev.id === getActiveId()) this.hooks.onApply();
      return true;
    } catch (e) {
      this.setStatus(`Chưa lưu được: ${(e as Error).message}`, "err");
      return false;
    }
  }

  private async upload(file: File | undefined, kind: AssetKind, apply: (id: string) => void): Promise<void> {
    if (!file) return;
    this.setStatus("Đang xử lý ảnh...");
    try {
      const id = await importImage(file, kind);
      const img = await loadAsset(id);
      if (img) this.images.set(id, img);
      this.change((t) => apply.call(null, id) ?? t, true);
      this.setStatus("Đã tải ảnh lên (nhớ bấm Lưu).", "ok");
    } catch (e) {
      this.setStatus((e as Error).message, "err");
    }
  }

  // ---------- xem trước ----------

  private applyPreview(): void {
    if (!this.draft) return;
    const t = this.theme;
    this.renderer.setTheme(t, this.images);
    this.picker.setTheme(t);
    this.bm.opts = { scale: t.box.scale, gap: t.box.gap, offsetY: t.box.offsetY, popHeight: t.box.popHeight, characterScale: t.box.characterScale };
    this.bm.hitShapes = t.boxes.map((x) => ({ ...DEFAULT_HIT, ...(x.hitbox ?? {}) }));
    this.scorePreview.configure(t.score, this.device.w, this.device.h);
    this.fitPreview();
    // chuẩn bị nhân vật (ảnh đã giải mã sẵn trong this.images) — chỉ lấy kết quả của lần gọi mới nhất
    const ver = ++this.charsVer;
    const used = new Set(t.boxes.flatMap((b) => b.cast.ids));
    const next = new CharacterSet();
    void next.prepare(t.characters, this.images, used).then(() => {
      if (ver !== this.charsVer) return;
      this.chars.adopt(next);
    });
  }

  private fitPreview(): void {
    const d = this.device;
    this.renderer.resize(d.w, d.h);
    this.bm.layout(d.w, d.h);
    const area = this.frame.getBoundingClientRect();
    const k = Math.min((area.width - 24) / d.w, (area.height - 24) / d.h, 1);
    this.canvas.style.transform = `scale(${k})`;
    this.canvas.style.transformOrigin = "top left";
    const wrap = this.canvas.parentElement!;
    wrap.style.width = `${d.w * k}px`;
    wrap.style.height = `${d.h * k}px`;
    this.hudLayer.style.width = `${d.w}px`;
    this.hudLayer.style.height = `${d.h}px`;
    this.hudLayer.style.transform = `scale(${k})`;
    this.scorePreview.resize(d.w, d.h);
  }

  /** Cộng điểm mẫu trên vùng xem trước khi chú hề "bị đấm" — xem được hiệu ứng cộng điểm */
  private previewHit(perfect: boolean): void {
    this.previewScore = this.previewScore > 9000 ? 0 : this.previewScore + (perfect ? 15 : 10);
    this.scorePreview.set(this.previewScore);
  }

  private loop(now: number): void {
    this.raf = 0;
    if (this.root.hidden) return;
    try {
      if (this.demo) this.demoTick(now);
      else for (const t of this.bm.targets) t.update(now);
      this.renderer.draw(this.bm, now);
      const heads = [];
      for (let i = 0; i < this.bm.targets.length; i++) {
        const hd = this.bm.targets[i].visible ? this.bm.head(i, now) : null;
        if (hd) heads.push(hd);
      }
      this.scorePreview.avoid(heads);
    } catch {
      /* xem trước lỗi không được làm hỏng studio */
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  /** Chạy thử: chú hề bật lên/thụt xuống như khi chơi, một nửa số chú tự "bị đấm" để xem hiệu ứng choáng */
  private demoTick(now: number): void {
    const p = paramsAt(30_000, 60_000);
    for (const t of this.bm.targets) {
      t.update(now);
      if (t.state === "active" && !t.hitDir && now - t.spawnAt > 700 && t.instanceId % 2 === 0) {
        t.hit(now, 1);
        this.previewHit(t.instanceId % 4 === 0);
      }
    }
    if (now >= this.nextDemo) {
      this.bm.update(now, { ...p, maxActive: 2, showMs: 1500 }, 60_000);
      this.nextDemo = now + 200;
    }
  }

  private popBox(i: number, size = 1): void {
    const now = performance.now();
    const t = this.bm.targets[i];
    t.cancel(now);
    t.popOut(now, 4000, STILL, 0, this.picker.next(i), size);
  }

  // ---------- giao diện studio ----------

  private setStatus(text: string, kind: "" | "ok" | "err" | "warn" = ""): void {
    this.status.textContent = text;
    this.status.dataset.kind = kind;
  }

  private updateDirty(): void {
    this.root.classList.toggle("dirty", this.dirty);
  }

  /** Hộp thoại xác nhận ngay trong trang (trình duyệt có thể chặn confirm()) */
  private confirm(message: string, actions: [string, () => void | Promise<unknown>][]): void {
    const box = h("div", { class: "studio-confirm", role: "dialog", "aria-modal": "true" });
    const card = h("div", { class: "card" }, h("p", { text: message }));
    const row = h("div", { class: "row-end" });
    actions.forEach(([label, fn], k) => {
      const b = h("button", { type: "button", class: k === 0 ? "primary" : "", text: label });
      b.onclick = async () => {
        box.remove();
        await fn();
      };
      row.append(b);
    });
    card.append(row);
    box.append(card);
    this.root.append(box);
    (row.firstChild as HTMLButtonElement)?.focus();
  }

  private prompt(message: string, value: string, done: (v: string) => void): void {
    const box = h("div", { class: "studio-confirm", role: "dialog", "aria-modal": "true" });
    const input = h("input", { type: "text", maxlength: "80" });
    input.value = value;
    const ok = h("button", { type: "button", class: "primary", text: "Đồng ý" });
    const cancel = h("button", { type: "button", text: "Huỷ" });
    ok.onclick = () => {
      box.remove();
      done(input.value.trim());
    };
    cancel.onclick = () => box.remove();
    input.onkeydown = (e) => e.key === "Enter" && ok.click();
    box.append(h("div", { class: "card" }, h("p", { text: message }), input, h("div", { class: "row-end" }, ok, cancel)));
    this.root.append(box);
    input.focus();
    input.select();
  }

  private build(): El {
    const root = h("div", { id: "studio", class: "studio", hidden: "" });
    root.hidden = true;

    // thanh trên: sự kiện + hành động
    this.eventSel = h("select", { "aria-label": "Sự kiện" });
    this.eventSel.onchange = () => {
      const target = this.eventSel.value;
      const go = () => this.loadEvent(target);
      if (this.dirty)
        this.confirm("Sự kiện đang sửa có thay đổi chưa lưu.", [
          ["Lưu rồi chuyển", async () => (await this.save()) && go()],
          ["Bỏ thay đổi", go],
          ["Ở lại", () => {
            this.eventSel.value = this.draft!.ev.id;
          }],
        ]);
      else void go();
    };
    const btn = (text: string, fn: () => void, cls = "", title = "") => {
      const b = h("button", { type: "button", class: cls, text, title });
      b.onclick = fn;
      return b;
    };
    this.status = h("span", { class: "studio-status", role: "status" });
    const top = h(
      "div",
      { class: "studio-top" },
      h("strong", { class: "studio-title", text: "🎨 Theme Studio" }),
      this.eventSel,
      btn("+ Sự kiện mới", () =>
        this.prompt("Tên sự kiện mới", "", async (name) => {
          try {
            const ev = await createEvent(name || "Sự kiện mới");
            await this.loadEvent(ev.id);
            this.setStatus("Đã tạo sự kiện mới (giao diện mặc định).", "ok");
          } catch (e) {
            this.setStatus((e as Error).message, "err");
          }
        }),
      ),
      btn("Nhân bản", () => {
        if (!this.draft) return;
        this.prompt("Tên bản sao (chỉ sao chép thiết kế và nội dung, không sao chép kết quả)", `${this.draft.ev.name} (bản sao)`, async (name) => {
          try {
            const ev = await duplicateEvent(this.draft!.ev, name);
            await this.loadEvent(ev.id);
            this.setStatus("Đã nhân bản. Sự kiện gốc giữ nguyên.", "ok");
          } catch (e) {
            this.setStatus((e as Error).message, "err");
          }
        });
      }),
      btn("🎭 Nhân vật", () => void this.charStudio.open(), "", "Character Studio — thay khuôn mặt / nhân vật"),
      btn("Dùng cho game", async () => {
        if (!this.draft) return;
        if (this.dirty && !(await this.save())) return;
        setActiveId(this.draft.ev.id);
        await this.refreshEventList();
        this.hooks.onApply();
        this.setStatus(`Game đang dùng giao diện “${this.draft.ev.name}”.`, "ok");
      }, "primary"),
      h("span", { class: "spacer" }),
      btn("↶", () => this.undo(), "icon", "Hoàn tác (Ctrl+Z)"),
      btn("↷", () => this.redo(), "icon", "Làm lại (Ctrl+Y)"),
      btn("Lưu", () => void this.save(), "primary save-btn", "Lưu (Ctrl+S)"),
      btn("Đóng", () => void this.close(), "", "Đóng studio"),
    );

    this.controls = h("div", { class: "studio-controls" });

    // vùng xem trước
    const devices = h("div", { class: "studio-devices", role: "tablist" });
    for (const d of DEVICES) {
      const b = h("button", { type: "button", role: "tab", text: d.label });
      b.setAttribute("aria-selected", String(d === this.device));
      b.onclick = () => {
        this.device = d;
        devices.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
        this.fitPreview();
      };
      devices.append(b);
    }
    const demoBtn = btn("⏸ Dừng chạy thử", () => {
      this.demo = !this.demo;
      demoBtn.textContent = this.demo ? "⏸ Dừng chạy thử" : "▶ Chạy thử animation";
      if (!this.demo) this.bm.cancelAll(performance.now());
    });
    const popBtn = btn("Bật chú hề ở hộp đang chọn", () => {
      this.demo = false;
      demoBtn.textContent = "▶ Chạy thử animation";
      this.popBox(this.selBox);
    });
    const hitBtn = btn("Đấm thử", () => {
      const now = performance.now();
      for (const t of this.bm.targets) if (t.punchable) t.hit(now, 1);
      this.previewHit(false);
    });
    this.hudLayer = h("div", { class: "studio-hud-layer" });
    this.scorePreview = new CenterScore(this.hudLayer, { preview: true });
    this.scorePreview.set(0, false);
    this.comboPreview = new ComboFx(this.hudLayer);
    const wrap = h("div", { class: "studio-canvas-wrap" }, this.canvas, this.hudLayer);
    this.frame = h("div", { class: "studio-frame" }, wrap);
    this.bindDrag();
    const preview = h(
      "div",
      { class: "studio-preview" },
      devices,
      this.frame,
      h("div", { class: "studio-preview-actions" }, demoBtn, popBtn, hitBtn),
      h("p", { class: "hint", text: "Kéo trên vùng xem trước: kéo nền (khi dùng ảnh nền) hoặc kéo hàng hộp lên/xuống. Chạy thử không cần camera." }),
    );

    root.append(top, h("div", { class: "studio-body" }, this.controls, preview), h("div", { class: "studio-foot" }, this.status));
    window.addEventListener("resize", () => this.isOpen && this.fitPreview());
    window.addEventListener("keydown", (e) => {
      if (!this.isOpen) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void this.save();
      } else if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      } else if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        this.redo();
      }
    });
    return root;
  }

  /** Kéo trên vùng xem trước: gần hàng hộp → dịch hàng hộp; chỗ khác → dịch ảnh nền */
  private bindDrag(): void {
    let mode: "" | "bg" | "boxes" = "";
    let sx = 0;
    let sy = 0;
    let start = { x: 0.5, y: 0.5, off: 0 };
    const local = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * this.device.w, y: ((e.clientY - r.top) / r.height) * this.device.h, k: r.width / this.device.w };
    };
    this.canvas.addEventListener("pointerdown", (e) => {
      if (!this.draft) return;
      const p = local(e);
      const top = Math.min(...this.bm.boxes.map((b) => b.y));
      const t = this.theme;
      // bấm vào hộp nào thì chọn hộp đó để chỉnh
      const hit = this.bm.boxes.findIndex((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (hit >= 0 && hit !== this.selBox) {
        this.selBox = hit;
        this.renderControls();
      }
      mode = p.y >= top - 10 ? "boxes" : t.background.mode === "image" ? "bg" : "";
      if (!mode) return;
      sx = e.clientX;
      sy = e.clientY;
      start = { x: t.background.x, y: t.background.y, off: t.box.offsetY };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!mode) return;
      const k = this.canvas.getBoundingClientRect().width / this.device.w;
      const dx = (e.clientX - sx) / k / this.device.w;
      const dy = (e.clientY - sy) / k / this.device.h;
      if (mode === "boxes") this.change((t) => (t.box.offsetY = start.off + dy));
      else this.change((t) => {
        t.background.x = Math.min(1, Math.max(0, start.x - dx));
        t.background.y = Math.min(1, Math.max(0, start.y - dy));
      });
    });
    const end = () => {
      if (mode) this.renderControls();
      mode = "";
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);
  }

  // ---------- các ô điều khiển ----------

  private renderControls(): void {
    if (!this.draft) return;
    const t = this.theme;
    const ev = this.draft.ev;
    const c = this.controls;
    const scroll = c.scrollTop;
    c.replaceChildren();

    const section = (title: string, ...kids: (Node | null | false)[]) =>
      h("details", { class: "st-sec", open: "" }, h("summary", { text: title }), ...kids);
    const row = (label: string, input: Node, hint = "") =>
      h("label", { class: "st-row" }, h("span", { text: label }), input, hint ? h("small", { text: hint }) : null);
    const text = (value: string, on: (v: string) => void, max = 80, ph = "") => {
      const i = h("input", { type: "text", maxlength: String(max), placeholder: ph });
      i.value = value;
      i.oninput = () => on(i.value);
      return i;
    };
    const colorIn = (value: string, on: (v: string) => void) => {
      const i = h("input", { type: "color" });
      i.value = value;
      i.oninput = () => on(i.value);
      return i;
    };
    const range = (value: number, min: number, max: number, step: number, on: (v: number) => void, fmt = (v: number) => `${Math.round(v * 100)}%`) => {
      const i = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
      i.value = String(value);
      const out = h("output", { text: fmt(value) });
      i.oninput = () => {
        out.textContent = fmt(Number(i.value));
        on(Number(i.value));
      };
      return h("span", { class: "st-range" }, i, out);
    };
    const select = <T extends string | number>(value: T, opts: [T, string][], on: (v: T) => void) => {
      const s = h("select");
      for (const [v, l] of opts) s.add(new Option(l, String(v)));
      s.value = String(value);
      s.onchange = () => on((typeof value === "number" ? Number(s.value) : s.value) as T);
      return s;
    };
    const file = (label: string, kind: AssetKind, apply: (id: string) => void) => {
      const i = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: "" });
      i.onchange = () => {
        void this.upload(i.files?.[0], kind, apply);
        i.value = "";
      };
      const b = h("label", { class: "file-btn" }, label, i);
      return b;
    };
    const thumb = (id: string | null) => {
      const img = id ? this.images.get(id) : null;
      if (!img) return h("span", { class: "st-thumb empty", text: id ? "thiếu ảnh" : "chưa có" });
      const t2 = h("img", { class: "st-thumb", alt: "" });
      t2.src = img.src;
      return t2;
    };

    // --- Sự kiện ---
    c.append(
      section(
        "Thông tin sự kiện",
        ev.id === FREE_PLAY_ID
          ? h("p", { class: "hint", text: "“Chơi tự do” là giao diện mặc định khi không chọn sự kiện. Tạo sự kiện mới để có giao diện riêng cho từng khách hàng." })
          : null,
        row("Tên sự kiện", text(ev.name, (v) => this.change((_t, e) => (e.name = v)))),
        row("Khách hàng", text(ev.client, (v) => this.change((_t, e) => (e.client = v)))),
        row("Ngày tổ chức", (() => {
          const i = h("input", { type: "date" });
          i.value = ev.date;
          i.onchange = () => this.change((_t, e) => (e.date = i.value));
          return i;
        })()),
        ev.id !== FREE_PLAY_ID
          ? row("Trạng thái", select(ev.status, (Object.entries(STATUS_LABELS) as [EventStatus, string][]).filter(([k]) => k !== "trash"), (v) => this.change((_t, e) => (e.status = v))))
          : null,
        row("Tên game", text(t.gameName, (v) => this.change((x) => (x.gameName = v)), 60)),
        ev.id !== FREE_PLAY_ID
          ? (() => {
              const b = h("button", { type: "button", class: "danger", text: "Chuyển sự kiện vào thùng rác" });
              b.onclick = () =>
                this.confirm(`Chuyển “${ev.name}” vào thùng rác? (Vẫn khôi phục được.)`, [
                  ["Chuyển vào thùng rác", async () => {
                    try {
                      await trashEvent(ev);
                      if (getActiveId() === ev.id) setActiveId(FREE_PLAY_ID);
                      await this.loadEvent(FREE_PLAY_ID);
                      this.hooks.onApply();
                      this.setStatus("Đã chuyển vào thùng rác.", "ok");
                    } catch (e) {
                      this.setStatus((e as Error).message, "err");
                    }
                  }],
                  ["Huỷ", () => {}],
                ]);
              return b;
            })()
          : null,
      ),
    );

    // --- Nền ---
    const bg = t.background;
    c.append(
      section(
        "Nền (backdrop)",
        row("Kiểu nền", select(bg.mode, [["default", "Mặc định (tím)"], ["color", "Một màu"], ["gradient", "Chuyển màu"], ["image", "Ảnh backdrop / key visual"]], (v) => this.change((x) => (x.background.mode = v), true))),
        bg.mode === "color" ? row("Màu nền", colorIn(bg.color, (v) => this.change((x) => (x.background.color = v)))) : null,
        bg.mode === "gradient"
          ? h("div", { class: "st-pair" }, row("Màu trên", colorIn(bg.gradient[0], (v) => this.change((x) => (x.background.gradient[0] = v)))), row("Màu dưới", colorIn(bg.gradient[1], (v) => this.change((x) => (x.background.gradient[1] = v)))))
          : null,
        bg.mode === "image"
          ? h(
              "div",
              {},
              h("div", { class: "st-upload" }, thumb(bg.landscape), file("Tải ảnh màn ngang", "background", (id) => (this.theme.background.landscape = id))),
              h("div", { class: "st-upload" }, thumb(bg.portrait), file("Tải ảnh màn dọc (tuỳ chọn)", "background", (id) => (this.theme.background.portrait = id)),
                bg.portrait ? (() => { const b = h("button", { type: "button", class: "link-btn", text: "Bỏ" }); b.onclick = () => this.change((x) => (x.background.portrait = null), true); return b; })() : null),
              row("Cách đặt ảnh", select(bg.fit, [["cover", "Phủ kín màn hình (có thể cắt mép)"], ["contain", "Hiện trọn ảnh (có thể thừa viền)"]], (v) => this.change((x) => (x.background.fit = v)))),
              row("Phóng to", range(bg.zoom, 1, 3, 0.05, (v) => this.change((x) => (x.background.zoom = v)))),
              row("Vị trí ngang", range(bg.x, 0, 1, 0.01, (v) => this.change((x) => (x.background.x = v)))),
              row("Vị trí dọc", range(bg.y, 0, 1, 0.01, (v) => this.change((x) => (x.background.y = v)))),
              row("Màu viền thừa", colorIn(bg.color, (v) => this.change((x) => (x.background.color = v)))),
            )
          : null,
        row("Độ sáng", range(bg.brightness, 0.3, 1.7, 0.05, (v) => this.change((x) => (x.background.brightness = v)))),
        h("div", { class: "st-pair" }, row("Lớp phủ", colorIn(bg.overlay, (v) => this.change((x) => (x.background.overlay = v)))), row("Độ đậm lớp phủ", range(bg.overlayOpacity, 0, 0.9, 0.05, (v) => this.change((x) => (x.background.overlayOpacity = v))))),
        (() => {
          const b = h("button", { type: "button", text: "Khôi phục nền mặc định" });
          b.onclick = () => this.change((x) => (x.background = defaultTheme().background), true);
          return b;
        })(),
      ),
    );

    // --- Mặt hộp khi trống ---
    c.append(
      section(
        "Mặt hộp khi chú hề chưa xuất hiện",
        row("Hiển thị", select(t.idle.mode, (Object.entries(IDLE_LABELS) as [IdleMode, string][]), (v) => this.change((x) => (x.idle.mode = v), true)), "Áp dụng cho cả 5 hộp, trừ hộp có cài đặt riêng bên dưới."),
        h("div", { class: "st-upload" }, thumb(t.idle.logo), file("Tải logo công ty", "logo", (id) => {
          this.theme.idle.logo = id;
          if (this.theme.idle.mode === "question") this.theme.idle.mode = "logo";
        })),
        t.idle.mode === "text" ? row("Chữ hiển thị", text(t.idle.text, (v) => this.change((x) => (x.idle.text = v)), 40)) : null,
        row("Màu nền sau logo", colorIn(t.idle.bg, (v) => this.change((x) => (x.idle.bg = v)))),
        h("p", { class: "hint", text: "Khi chú hề bật lên, logo/dấu hỏi được thay bằng nội dung chữ; chú hề thụt xuống thì logo trở lại. Logo luôn giữ đúng tỉ lệ, không méo, không cắt." }),
      ),
    );

    // --- Từng hộp ---
    const tabs = h("div", { class: "st-tabs", role: "tablist" });
    t.boxes.forEach((b, i) => {
      const tb = h("button", { type: "button", role: "tab", text: `Hộp ${i + 1}` });
      tb.style.setProperty("--rim", b.rim);
      tb.setAttribute("aria-selected", String(i === this.selBox));
      tb.onclick = () => {
        this.selBox = i;
        this.renderControls();
      };
      tabs.append(tb);
    });
    const i = this.selBox;
    const b = t.boxes[i];
    const contents = h("textarea", { rows: "4", placeholder: `Mỗi dòng một nội dung. Để trống = “${this.hooks.fallbackName(i)}”` });
    contents.value = b.contents.join("\n");
    contents.oninput = () => this.change((x) => (x.boxes[i].contents = cleanContents(contents.value.split("\n"))));
    c.append(
      section(
        "Từng hộp: nội dung, logo riêng, màu, nhân vật",
        tabs,
        row(`Nội dung hộp ${i + 1} khi chú hề bật lên`, contents, `${b.contents.length} nội dung. Chọn ngẫu nhiên hay lần lượt ở mục “Chữ”.`),
        row("Mặt hộp khi trống", select<IdleMode | "inherit">(b.idle ?? "inherit", [["inherit", "Theo cài đặt chung"], ...(Object.entries(IDLE_LABELS) as [IdleMode, string][])], (v) => this.change((x) => (x.boxes[i].idle = v === "inherit" ? null : v), true))),
        h("div", { class: "st-upload" }, thumb(b.asset), file("Tải ảnh riêng (nhà tài trợ / biểu tượng)", "logo", (id) => {
          this.theme.boxes[i].asset = id;
          this.theme.boxes[i].idle = "image";
        })),
        (b.idle ?? t.idle.mode) === "text" ? row("Chữ riêng khi trống", text(b.idleText, (v) => this.change((x) => (x.boxes[i].idleText = v)), 40)) : null,
        row("Màu viền / vành hộp", colorIn(b.rim, (v) => this.change((x) => (x.boxes[i].rim = v)))),
        h("div", { class: "st-upload" }, thumb(b.character), file("Thay nhân vật (linh vật, PNG/WebP nền trong suốt)", "character", (id) => (this.theme.boxes[i].character = id)),
          b.character ? (() => { const x = h("button", { type: "button", class: "link-btn", text: "Dùng lại chú hề" }); x.onclick = () => this.change((y) => (y.boxes[i].character = null), true); return x; })() : null),
        this.hitboxEditor(i),
        (() => {
          const x = h("button", { type: "button", text: "Đặt lại màu viền mặc định cho 5 hộp" });
          x.onclick = () => this.change((y) => y.boxes.forEach((bb, k) => (bb.rim = DEFAULT_RIMS[k])), true);
          return x;
        })(),
      ),
    );

    // --- Chữ ---
    c.append(
      section(
        "Chữ trên bảng",
        row("Phông chữ", select(t.text.font, FONT_CHOICES.map((f) => [f.css, f.label] as [string, string]), (v) => this.change((x) => (x.text.font = v))), "Chỉ phông có sẵn trên máy — dùng được khi offline."),
        h("div", { class: "st-pair" }, row("Màu chữ", colorIn(t.text.color, (v) => this.change((x) => (x.text.color = v)))), row("Màu nền bảng chữ", colorIn(t.text.panel, (v) => this.change((x) => (x.text.panel = v))))),
        row("Độ đậm", select(t.text.weight, [[400, "Thường"], [600, "Hơi đậm"], [700, "Đậm"], [800, "Rất đậm"], [900, "Đậm nhất"]], (v) => this.change((x) => (x.text.weight = v)))),
        row("Cỡ chữ tối đa", range(t.text.scale, 0.6, 1.6, 0.05, (v) => this.change((x) => (x.text.scale = v))), "Chữ dài tự thu nhỏ và xuống dòng cho vừa bảng."),
        row("Thứ tự nội dung", select(t.text.order, [["random", "Ngẫu nhiên (không lặp liền nhau)"], ["sequence", "Lần lượt theo danh sách"]], (v) => this.change((x) => (x.text.order = v)))),
      ),
    );

    // --- Hộp & bố cục ---
    c.append(
      section(
        "Hộp và bố cục",
        row("Màu thân hộp", colorIn(t.box.body, (v) => this.change((x) => (x.box.body = v)))),
        row("Kích thước hộp", range(t.box.scale, 0.6, 1.4, 0.05, (v) => this.change((x) => (x.box.scale = v))), "Hộp không bao giờ tràn ra ngoài màn hình."),
        row("Khoảng cách giữa hộp", range(t.box.gap, 0.3, 2.5, 0.05, (v) => this.change((x) => (x.box.gap = v)))),
        row("Vị trí hàng hộp (lên/xuống)", range(t.box.offsetY, -0.25, 0.1, 0.01, (v) => this.change((x) => (x.box.offsetY = v)), (v) => `${Math.round(v * 100)}`)),
        row("Độ cao bật lên", range(t.box.popHeight, 0.7, 1.3, 0.05, (v) => this.change((x) => (x.box.popHeight = v)))),
        row("Cỡ nhân vật (so với cỡ gốc)", range(t.box.characterScale, 0.4, 1.2, 0.02, (v) => this.change((x) => (x.box.characterScale = v))), "Mặc định 60%. Vùng mặt tính điểm co giãn cùng nhân vật — luôn khớp với hình."),
        h("p", { class: "hint", text: "Kích thước và vị trí mục tiêu ảnh hưởng độ khó: chỉ đổi khi không có ván đang chơi; khi thi đấu chính thức cần khoá (giai đoạn Championship)." }),
        (() => {
          const x = h("button", { type: "button", text: "Khôi phục toàn bộ giao diện mặc định" });
          x.onclick = () =>
            this.confirm("Đưa toàn bộ giao diện của sự kiện này về mặc định? (Hoàn tác được bằng ↶)", [
              ["Khôi phục", () => this.change((y) => Object.assign(y, defaultTheme()), true)],
              ["Huỷ", () => {}],
            ]);
          return x;
        })(),
      ),
    );

    // Phần 56: tóm tắt nhân vật của 5 hộp + mở Character Studio
    {
      const names = t.boxes.map((b, i) => {
        const n = b.cast.ids.length;
        return `Hộp ${i + 1}: ${n === 0 ? "chú hề mặc định" : n === 1 ? "1 nhân vật" : `${n} nhân vật`}`;
      });
      const open = h("button", { type: "button", class: "primary", text: "🎭 MỞ CHARACTER STUDIO" });
      open.onclick = () => void this.charStudio.open();
      c.append(section("Nhân vật mục tiêu", h("p", { class: "hint", text: names.join(" · ") }), h("p", { class: "hint", text: `Bộ nhân vật riêng của sự kiện: ${t.characters.length} nhân vật.` }), open));
    }
    c.append(this.scoreSection(section, row, range, colorIn, select));
    c.append(this.comboSection(section, row, range, colorIn, select));
    c.append(this.difficultySection(section, row, range));
    c.append(this.awardsSection(section, row));
    c.scrollTop = scroll;
  }

  /** Xem trước một mốc combo trên khung xem trước (cùng thành phần với game thật) */
  private previewCombo(t: ComboTier, c: ComboRules): void {
    unlockAudio();
    const d = this.device;
    this.comboPreview.show(t, t.at, t.bonus, {
      displayMs: c.displayMs,
      simple: c.fxLevel === "simple",
      fontPx: this.scorePreview.fontPx,
      vw: d.w,
      vh: d.h,
      score: this.scorePreview.rect(),
      obstacles: this.bm.obstacles(),
      minTop: 60,
    });
    comboAudio.play(t, Math.max(0, c.tiers.indexOf(t)), c.language, c.voice);
  }

  /** Phần 53 — COMBO SETTINGS: lưu trong thể lệ của từng sự kiện */
  private comboSection(
    section: (title: string, ...kids: (Node | null | false)[]) => El,
    row: (label: string, input: Node, hint?: string) => El,
    range: (value: number, min: number, max: number, step: number, on: (v: number) => void, fmt?: (v: number) => string) => El,
    colorIn: (value: string, on: (v: string) => void) => El,
    select: <T extends string | number>(value: T, opts: [T, string][], on: (v: T) => void) => El,
  ): El {
    const c = this.draft!.ev.rules.combo;
    /** sửa rồi làm sạch ngay (mốc trùng / sai bị loại, sắp xếp lại) */
    const upd = (fn: (x: ComboRules) => void, rerender = false) =>
      this.change((_t, e) => {
        fn(e.rules.combo);
        e.rules.combo = normalizeCombo(e.rules.combo);
      }, rerender);
    const check = (label: string, value: boolean, on: (v: boolean) => void) => {
      const cb = h("input", { type: "checkbox" });
      cb.checked = value;
      cb.onchange = () => on(cb.checked);
      return h("label", { class: "st-check" }, cb, ` ${label}`);
    };
    const field = (value: string | number, type: string, on: (v: string) => void, attrs: Record<string, string> = {}) => {
      const i = h("input", { type, ...attrs });
      i.value = String(value);
      i.onchange = () => on(i.value);
      return i;
    };
    const list = h("div", { class: "st-tiers" });
    c.tiers.forEach((t, k) => {
      const set = (fn: (x: ComboTier) => void, rerender = false) => upd((x) => fn(x.tiers[k]), rerender);
      const voiceKey = comboVoiceKey(t.at, c.language);
      const has = customVoices.has(voiceKey);
      const file = h("input", { type: "file", accept: "audio/*", hidden: "" });
      file.onchange = async () => {
        const f = file.files?.[0];
        if (!f) return;
        if (f.size > 1_000_000) return this.setStatus("File âm thanh quá lớn (tối đa 1 MB).", "err");
        try {
          unlockAudio();
          await customVoices.saveFile(voiceKey, f);
          this.setStatus(`Đã lưu giọng cho mốc ${t.at} (${c.language === "vi" ? "tiếng Việt" : "tiếng Anh"}).`, "ok");
          this.renderControls();
        } catch {
          this.setStatus("Không đọc được file âm thanh này.", "err");
        }
      };
      const del = h("button", { type: "button", class: "link-btn", text: "Xoá mốc" });
      del.onclick = () => upd((x) => x.tiers.splice(k, 1), true);
      const prev = h("button", { type: "button", text: "▶ Xem trước" });
      prev.onclick = () => this.previewCombo(t, c);
      const rmVoice = h("button", { type: "button", class: "link-btn", text: "Bỏ giọng tải lên" });
      rmVoice.onclick = async () => {
        await customVoices.remove(voiceKey);
        this.renderControls();
      };
      list.append(
        h("div", { class: "st-tier" },
          h("div", { class: "st-pair" },
            row("Số cú liên tiếp", field(t.at, "number", (v) => set((x) => (x.at = Number(v)), true), { min: "2", max: "999" })),
            row("Điểm thưởng", field(t.bonus, "number", (v) => set((x) => (x.bonus = Number(v)), true), { min: "0", max: "10000" }))),
          row("Tên combo", field(t.title, "text", (v) => set((x) => (x.title = v)), { maxlength: "24" })),
          row("Lời cổ vũ", field(t.cheer, "text", (v) => set((x) => (x.cheer = v)), { maxlength: "40" })),
          h("div", { class: "st-pair" },
            row("Màu chữ", colorIn(t.color, (v) => set((x) => (x.color = v)))),
            row("Hiệu ứng", select<ComboFxKind>(t.fx, Object.entries(COMBO_FX_LABELS) as [ComboFxKind, string][], (v) => set((x) => (x.fx = v))))),
          h("div", { class: "st-pair" },
            row("Câu đọc tiếng Việt", field(t.voiceVi, "text", (v) => set((x) => (x.voiceVi = v)), { maxlength: "40" })),
            row("Câu đọc tiếng Anh", field(t.voiceEn, "text", (v) => set((x) => (x.voiceEn = v)), { maxlength: "40" }))),
          h("div", { class: "row-end" },
            prev,
            h("label", { class: "file-btn" }, has ? "🔊 Đổi file giọng" : "🔊 Tải file giọng", file),
            has ? rmVoice : null,
            del),
        ),
      );
    });
    const add = h("button", { type: "button", text: "+ Thêm mốc" });
    add.disabled = c.tiers.length >= MAX_COMBO_TIERS;
    add.onclick = () =>
      upd((x) => {
        const at = (x.tiers[x.tiers.length - 1]?.at ?? 0) + 10;
        x.tiers.push({ at, title: `COMBO ×${at}`, cheer: "Quá đỉnh!", bonus: 0, color: "#ffcc29", fx: "stars", voiceVi: "Quá đỉnh!", voiceEn: "Amazing!" });
      }, true);
    const reset = h("button", { type: "button", text: "Khôi phục cấu hình Combo mặc định" });
    reset.onclick = () => upd((x) => Object.assign(x, defaultCombo()), true);
    const off = !c.enabled;
    const offline = comboAudio.hasLocalVoice(c.language);
    return section(
      "Combo",
      check("Bật hệ thống Combo (mốc, điểm thưởng, thông báo)", c.enabled, (v) => upd((x) => (x.enabled = v), true)),
      off ? h("p", { class: "hint", text: "Đang tắt: vẫn đếm chuỗi trúng liên tiếp, nhưng không có mốc, thưởng hay thông báo." }) : null,
      off ? null : row("Mất combo khi", select(c.reset, [["either", "Đấm trượt hoặc bỏ lỡ chú hề (mặc định)"], ["whiff", "Chỉ khi đấm trượt"], ["miss", "Chỉ khi bỏ lỡ chú hề"], ["timeout", "Quá thời gian không ghi điểm"]], (v) => upd((x) => (x.reset = v), true)),
        "Mất camera / tạm dừng không làm mất combo. Vung tay lúc chưa có chú hề nào không tính là trượt."),
      off || c.reset !== "timeout" ? null : row("Thời gian giữ combo", range(c.timeoutS, 1, 30, 0.5, (v) => upd((x) => (x.timeoutS = v)), (v) => `${v}s`)),
      off ? null : h("div", { class: "st-pair" },
        row("Số lần thưởng mỗi mốc / ván", field(c.maxAwardsPerTier, "number", (v) => upd((x) => (x.maxAwardsPerTier = Number(v)), true), { min: "0", max: "99" }), "0 = không giới hạn"),
        row("Tổng thưởng tối đa / ván", field(c.maxBonusTotal, "number", (v) => upd((x) => (x.maxBonusTotal = Number(v)), true), { min: "0", max: "100000" }), "0 = không giới hạn")),
      off ? null : row("Thời gian hiện thông báo", range(c.displayMs, 600, 2000, 50, (v) => upd((x) => (x.displayMs = v)), (v) => `${(v / 1000).toFixed(2)}s`)),
      off ? null : row("Hiệu ứng", select(c.fxLevel, [["full", "Đầy đủ"], ["simple", "Đơn giản (máy yếu)"]], (v) => upd((x) => (x.fxLevel = v)))),
      off ? null : h("div", { class: "st-pair" },
        row("Ngôn ngữ giọng", select(c.language, [["vi", "Tiếng Việt"], ["en", "Tiếng Anh"]], (v) => upd((x) => (x.language = v), true))),
        check("Bật giọng cổ vũ", c.voice, (v) => upd((x) => (x.voice = v)))),
      off ? null : h("p", { class: "hint", text: `Âm thanh chạy offline: kèn chiến thắng tạo sẵn trong máy + giọng đọc. Giọng ưu tiên file bạn tải lên (lưu trên máy này, dùng chung mọi sự kiện); chưa có file thì dùng giọng cài sẵn của thiết bị${offline ? " (máy này có)" : " — máy này KHÔNG có giọng " + (c.language === "vi" ? "tiếng Việt" : "tiếng Anh") + " cài sẵn, nên chỉ phát kèn"}. Không dùng dịch vụ đọc chữ qua mạng.` }),
      off ? null : list,
      off ? null : add,
      reset,
    );
  }

  /** Phần 52 — cụm điểm lớn giữa màn hình (Gameplay UI) */
  private scoreSection(
    section: (title: string, ...kids: (Node | null | false)[]) => El,
    row: (label: string, input: Node, hint?: string) => El,
    range: (value: number, min: number, max: number, step: number, on: (v: number) => void, fmt?: (v: number) => string) => El,
    colorIn: (value: string, on: (v: string) => void) => El,
    select: <T extends string | number>(value: T, opts: [T, string][], on: (v: T) => void) => El,
  ): El {
    const s = this.theme.score;
    const check = (label: string, value: boolean, on: (v: boolean) => void) => {
      const cb = h("input", { type: "checkbox" });
      cb.checked = value;
      cb.onchange = () => on(cb.checked);
      return h("label", { class: "st-check" }, cb, ` ${label}`);
    };
    const off = !s.enabled;
    return section(
      "Điểm giữa màn hình",
      check("Hiện điểm lớn ở giữa màn hình khi chơi", s.enabled, (v) => this.change((x) => (x.score.enabled = v), true)),
      off ? h("p", { class: "hint", text: "Đang tắt: chỉ còn điểm nhỏ ở góc trên." }) : null,
      off ? null : row("Kiểu hiển thị", select<ScoreMode>(s.mode, Object.entries(SCORE_MODE_LABELS) as [ScoreMode, string][], (v) => this.change((x) => (x.score.mode = v), true))),
      off ? null : row("Vị trí", select(s.position, [["stage", "Giữa, dưới tiêu đề (mặc định)"], ["center", "Chính giữa màn hình"], ["upper", "Giữa, lệch lên trên"], ["custom", "Tự chỉnh"]], (v) => this.change((x) => (x.score.position = v), true))),
      off || s.position !== "custom"
        ? null
        : h("div", { class: "st-pair" },
            row("Ngang", range(s.x, 0.15, 0.85, 0.01, (v) => this.change((x) => (x.score.x = v)))),
            row("Dọc", range(s.y, 0.15, 0.85, 0.01, (v) => this.change((x) => (x.score.y = v))))),
      off ? null : row("Cỡ chữ", range(s.size, 0.5, 2, 0.05, (v) => this.change((x) => (x.score.size = v))), "Cỡ tự co giãn theo màn hình (điện thoại, iPad, TV, LED); thanh này nhân thêm."),
      off ? null : h("div", { class: "st-pair" },
        row("Màu số", colorIn(s.color, (v) => this.change((x) => (x.score.color = v)))),
        row("Màu viền", colorIn(s.stroke, (v) => this.change((x) => (x.score.stroke = v))))),
      off ? null : row("Độ đậm", select(s.weight, [[700, "Đậm"], [800, "Rất đậm"], [900, "Đậm nhất"]], (v) => this.change((x) => (x.score.weight = v)))),
      off ? null : row("Phát sáng (glow)", range(s.glow, 0, 1, 0.05, (v) => this.change((x) => (x.score.glow = v)))),
      off || s.mode === "glow" ? null : h("div", { class: "st-pair" },
        row("Màu nền", colorIn(s.bg, (v) => this.change((x) => (x.score.bg = v)))),
        s.mode === "solid" ? h("span") : row("Độ đậm nền", range(s.bgOpacity, 0, 0.9, 0.05, (v) => this.change((x) => (x.score.bgOpacity = v))))),
      off ? null : row("Hiệu ứng khi cộng điểm", select(s.anim, [["pop", "Nảy nhẹ"], ["none", "Không"]], (v) => this.change((x) => (x.score.anim = v)))),
      off ? null : check("Đổ bóng", s.shadow, (v) => this.change((x) => (x.score.shadow = v))),
      off ? null : check("Hiện nhãn “ĐIỂM”", s.showLabel, (v) => this.change((x) => (x.score.showLabel = v))),
      off ? null : check("Hiện “+10” bay lên cạnh điểm", s.showGain, (v) => this.change((x) => (x.score.showGain = v))),
      h("p", { class: "hint", text: "Điểm giữa không chặn cú đấm. Khi đầu chú hề chạm vào, điểm tự mờ đi để vẫn thấy rõ mục tiêu." }),
      (() => {
        const b = h("button", { type: "button", text: "Khôi phục điểm mặc định" });
        b.onclick = () => this.change((x) => (x.score = defaultScoreUI()), true);
        return b;
      })(),
    );
  }

  /** Hitbox Editor: vùng mặt tính điểm của hộp đang chọn (ellipse + vùng PERFECT), xem trực tiếp trên khung xem trước */
  private hitboxEditor(i: number): El {
    const b = this.theme.boxes[i];
    const hb = { ...DEFAULT_HIT, ...(b.hitbox ?? {}) };
    const box = h("div", { class: "st-hitbox" });
    const show = h("label", { class: "st-check" });
    const cb = h("input", { type: "checkbox" });
    cb.checked = this.renderer.debug;
    cb.onchange = () => {
      this.renderer.debug = cb.checked;
      if (cb.checked) this.popBox(i);
    };
    show.append(cb, " Hiện vùng tính điểm (chỉ kỹ thuật viên)");
    const slider = (label: string, key: keyof typeof hb, min: number, max: number) => {
      const inp = h("input", { type: "range", min: String(min), max: String(max), step: "0.01" });
      inp.value = String(hb[key]);
      const out = h("output", { text: Number(hb[key]).toFixed(2) });
      inp.oninput = () => {
        out.textContent = Number(inp.value).toFixed(2);
        this.change((x) => (x.boxes[i].hitbox = { ...DEFAULT_HIT, ...(x.boxes[i].hitbox ?? {}), [key]: Number(inp.value) }));
      };
      return h("label", { class: "st-row" }, h("span", { text: label }), h("span", { class: "st-range" }, inp, out));
    };
    const test = h("button", { type: "button", text: "Bật thử nhân vật hộp này" });
    test.onclick = () => {
      this.renderer.debug = true;
      cb.checked = true;
      this.popBox(i);
    };
    const reset = h("button", { type: "button", class: "link-btn", text: "Về vùng mặt mặc định" });
    reset.onclick = () => this.change((x) => (x.boxes[i].hitbox = null), true);
    box.append(
      h("p", { class: "st-subtitle", text: `Vùng tính điểm (hitbox) — hộp ${i + 1}` }),
      h("p", { class: "hint", text: "Chỉ mặt chú hề được tính điểm: mũ, tóc, tai, cổ áo, lò xo, hộp đều là trượt. Thay linh vật thì chỉnh lại vùng này cho khớp mặt linh vật." }),
      show,
      test,
      slider("Tâm ngang", "ox", -0.6, 0.6),
      slider("Tâm dọc", "oy", -0.6, 0.6),
      slider("Rộng", "rx", 0.3, 1.2),
      slider("Cao", "ry", 0.3, 1.2),
      slider("Vùng PERFECT (0 = tắt)", "perfect", 0, 0.5),
      slider("PERFECT – tâm dọc", "py", -0.6, 0.6),
      reset,
    );
    return box;
  }

  private difficultySection(section: (t: string, ...k: (Node | null | false)[]) => El, row: (l: string, n: Node, hint?: string) => El, range: (v: number, a: number, b: number, st: number, on: (v: number) => void, fmt?: (v: number) => string) => El): El {
    const r = this.draft!.ev.rules;
    const num = (value: number, min: number, max: number, step: number, on: (v: number) => void) => {
      const i = h("input", { type: "number", min: String(min), max: String(max), step: String(step) });
      i.value = String(value);
      i.onchange = () => on(Number(i.value));
      return i;
    };
    const starts = levelStarts(60_000, r);
    const table = h("table", { class: "st-table" });
    const head = h("tr");
    for (const t of ["Cấp", "Từ giây (ván 60s)", "Cỡ mặt", "Hiện (ms)", "Nghỉ (ms)", "Cùng lúc"]) head.append(h("th", { text: t }));
    table.append(head);
    r.levels.forEach((l, k) => {
      const tr = h("tr");
      tr.append(
        h("td", { text: `${k + 1}. ${l.name}` }),
        h("td", { text: `${Math.round(starts[k] / 1000)}` }),
        h("td", {}, num(Math.round(l.size * 100), 50, 120, 1, (v) => this.change((_t, e) => (e.rules.levels[k].size = v / 100)))),
        h("td", {}, num(l.showMs, 400, 5000, 50, (v) => this.change((_t, e) => (e.rules.levels[k].showMs = v)))),
        h("td", {}, num(l.gapMs, 100, 3000, 50, (v) => this.change((_t, e) => (e.rules.levels[k].gapMs = v)))),
        h("td", {}, num(l.maxActive, 1, 3, 1, (v) => this.change((_t, e) => (e.rules.levels[k].maxActive = k === 0 ? 1 : v)))),
      );
      table.append(tr);
    });
    const pe = h("label", { class: "st-check" });
    const pcb = h("input", { type: "checkbox" });
    pcb.checked = r.perfect.enabled;
    pcb.onchange = () => this.change((_t, e) => (e.rules.perfect.enabled = pcb.checked));
    pe.append(pcb, " Bật PERFECT HIT (trúng giữa mặt, gần mũi)");
    const reset = h("button", { type: "button", text: "Khôi phục độ khó mặc định" });
    reset.onclick = () => this.change((_t, e) => (e.rules = defaultRules()), true);
    return section(
      "Độ khó và PERFECT HIT",
      row("Khởi động (giây)", range(r.warmupS, 0, 30, 1, (v) => this.change((_t, e) => (e.rules.warmupS = v)), (v) => `${v}s`), "Ván ngắn tự rút khởi động xuống tối đa 20% thời lượng."),
      h("div", { class: "scroll" }, table),
      h("p", { class: "hint", text: "Cỡ mặt tính theo cỡ nhân vật của sự kiện (mặc định 60% cỡ gốc → 60/57/54/51/48%). Cỡ mới chỉ áp cho chú hề bật ra sau khi lên cấp. Số liệu cần thử với camera thật trước khi dùng thi đấu." }),
      pe,
      row("Điểm thưởng PERFECT", range(r.perfect.bonus, 0, 30, 1, (v) => this.change((_t, e) => (e.rules.perfect.bonus = v)), (v) => `+${v}`)),
      reset,
    );
  }

  private awardsSection(section: (t: string, ...k: (Node | null | false)[]) => El, row: (l: string, n: Node, hint?: string) => El): El {
    const a = this.draft!.ev.awards;
    const errs = validateAwards(a);
    const list = h("div", { class: "st-tiers" });
    const ranges = tierRanges(a);
    const rangeOf = (t: AwardTier) => {
      const r = ranges.find((x) => x.tier === t);
      return r ? (r.max === null ? `≥ ${r.min.toLocaleString("vi-VN")}` : `${r.min.toLocaleString("vi-VN")}–${r.max.toLocaleString("vi-VN")}`) : "tắt";
    };
    a.tiers.forEach((t, k) => {
      const upd = (fn: (x: AwardTier) => void, rerender = false) =>
        this.change((_t, e) => {
          fn(e.awards.tiers[k]);
          e.awards.version++;
        }, rerender);
      const name = h("input", { type: "text", maxlength: "40" });
      name.value = t.name;
      name.oninput = () => upd((x) => (x.name = name.value));
      const min = h("input", { type: "number", min: "0", step: "1" });
      min.value = String(t.min);
      min.onchange = () => upd((x) => (x.min = Math.max(0, Math.round(Number(min.value)))), true);
      const msg = h("textarea", { rows: "2", maxlength: "400" });
      msg.value = t.message;
      msg.oninput = () => upd((x) => (x.message = msg.value));
      const col = h("input", { type: "color" });
      col.value = t.color;
      col.oninput = () => upd((x) => (x.color = col.value));
      const fx = h("select");
      for (const [v, l] of [[1, "Huy chương"], [2, "Huy chương + pháo giấy"], [3, "Cúp"], [4, "Cúp + pháo giấy lớn"], [5, "Cúp + vương miện"]] as const) fx.add(new Option(l, String(v)));
      fx.value = String(t.fx);
      fx.onchange = () => upd((x) => (x.fx = Number(fx.value)));
      const en = h("input", { type: "checkbox" });
      en.checked = t.enabled;
      en.onchange = () => upd((x) => (x.enabled = en.checked), true);
      const del = h("button", { type: "button", class: "link-btn", text: "Xoá" });
      del.onclick = () => this.change((_t, e) => {
        e.awards.tiers.splice(k, 1);
        e.awards.version++;
      }, true);
      const prev = h("button", { type: "button", class: "link-btn", text: "Xem trước" });
      prev.onclick = () => this.hooks.previewAward(this.draft!.ev, Math.max(t.min, 0), this.images);
      list.append(
        h("div", { class: "st-tier" }, h("div", { class: "st-tier-head" }, h("label", { class: "st-check" }, en, h("strong", { text: rangeOf(t) })), prev, del), row("Tên danh hiệu", name), h("div", { class: "st-pair" }, row("Từ điểm", min), row("Màu", col)), row("Hiệu ứng", fx), row("Lời chúc mừng", msg)),
      );
    });
    const add = h("button", { type: "button", text: "+ Thêm danh hiệu" });
    add.onclick = () =>
      this.change((_t, e) => {
        const top = e.awards.tiers.reduce((m, x) => Math.max(m, x.min), 0);
        e.awards.tiers.push({ id: `t-${Date.now().toString(36)}`, enabled: true, name: "DANH HIỆU MỚI", min: top + 500, message: "Chúc mừng bạn!", color: "#ffcc29", fx: 3, medal: null });
        e.awards.version++;
      }, true);
    const reset = h("button", { type: "button", text: "Khôi phục danh hiệu mặc định" });
    reset.onclick = () => this.change((_t, e) => {
      const v = e.awards.version;
      e.awards = defaultAwards();
      e.awards.version = v + 1;
    }, true);
    const mode = h("select");
    for (const [v, l] of [["normalized", "Chuẩn hoá theo số cơ hội ghi điểm (khuyến nghị)"], ["fixed", "Dùng nguyên ngưỡng cho mọi thời lượng"]] as const) mode.add(new Option(l, v));
    mode.value = a.durationMode === "custom" ? "normalized" : a.durationMode;
    mode.onchange = () => this.change((_t, e) => {
      e.awards.durationMode = mode.value as "normalized" | "fixed";
      e.awards.version++;
    });
    return section(
      "Danh hiệu sau mỗi lượt",
      errs.length ? h("p", { class: "st-err", text: errs.join(" ") }) : null,
      h("p", { class: "hint", text: "Ngưỡng điểm tính cho ván 60 giây. Đây là danh hiệu giải trí sau từng lượt — khác với giải vô địch toàn giải (công bố sau khi ban tổ chức xác nhận)." }),
      row("Ván khác 60 giây", mode),
      list,
      h("div", { class: "st-upload" }, add, reset),
    );
  }
}
