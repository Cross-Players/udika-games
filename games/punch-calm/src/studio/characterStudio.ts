import { UI_FONT } from "../ui/fonts";
import { isBuiltin, placeCharacter, type CastOrder, type CharacterDef, type CharMode } from "../character/character";
import { BUILTIN_CLOWNS, BUILTIN_CLOWN_IDS, builtinSrc } from "../character/builtins";
import { deleteFromLibrary, duplicateCharacter, exportPack, importPack, listLibrary, newCharacterId, saveToLibrary } from "../character/library";
import { loadAsset, readImageFile } from "../theme/assets";
import { DEFAULT_RIMS, type Theme } from "../theme/theme";
import { CharacterEditor } from "./characterEditor";
/** C9: ghép mặt người thật — tắt mặc định ở bản thương mại; bật bằng biến build VITE_ALLOW_REAL_FACES=1 (Super Admin quyết định) */
const ALLOW_REAL_FACES = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_ALLOW_REAL_FACES === "1";

/**
 * CHARACTER STUDIO (Phần 56.9) — thư viện nhân vật, thay mặt / thay đầu / thay toàn bộ nhân vật,
 * gán nhân vật vào 5 hộp, xem trước bật lên – nghiêng – trúng đòn – thu xuống (không cần camera).
 * Chỉ sửa BẢN NHÁP của sự kiện đang mở trong Theme Studio; lưu / áp dụng đi qua Theme Studio.
 * Xem trước không ghi kết quả nào.
 */

export interface CharStudioHooks {
  theme(): Theme;
  change(mut: (t: Theme) => void): void;
  /** lý do khoá (giải đang tổ chức / đã kết thúc) hoặc null */
  locked(): string | null;
  /** đưa ảnh mới (đã giải mã) vào bộ ảnh của bản nháp để xem trước ngay */
  addImage(id: string, img: HTMLImageElement): void;
  save(): Promise<boolean>;
  applyToGame(): Promise<void>;
  playTest(): void;
}

type El = HTMLElement;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: (Node | string | null | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of kids) if (c) e.append(typeof c === "string" ? document.createTextNode(c) : c);
  return e;
}

const BOX_NAMES = ["Hộp đỏ", "Hộp xanh dương", "Hộp vàng", "Hộp xanh lá", "Hộp tím"];
const MODE_LABEL: Record<CharMode, string> = { face: "Thay mặt", head: "Thay đầu", full: "Nhân vật" };

export class CharacterStudio {
  readonly root: El;
  private lib: CharacterDef[] = [];
  private selected: string = BUILTIN_CLOWN_IDS[0];
  private query = "";
  private onlyFav = false;
  private catFilter = "";
  private grid!: El;
  private boxesEl!: El;
  private status!: El;
  private preview!: HTMLCanvasElement;
  private raf = 0;
  private t0 = 0;
  private imgs = new Map<string, HTMLImageElement>();
  private showHit = true;
  private pendingUpload: CharMode | null = null;
  private fileInput: HTMLInputElement;
  private cameraInput: HTMLInputElement;
  private packInput: HTMLInputElement;

  constructor(private readonly hooks: CharStudioHooks) {
    this.fileInput = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: "" });
    this.cameraInput = h("input", { type: "file", accept: "image/*", capture: "user", hidden: "" });
    this.packInput = h("input", { type: "file", accept: "application/json,.json", hidden: "" });
    for (const inp of [this.fileInput, this.cameraInput]) inp.onchange = () => void this.onFile(inp);
    this.packInput.onchange = () => void this.onPack();
    this.root = this.build();
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  async open(): Promise<void> {
    this.root.hidden = false;
    await this.reload();
    this.t0 = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tick);
  }

  close(): void {
    this.root.hidden = true;
    cancelAnimationFrame(this.raf);
  }

  private say(t: string, kind: "ok" | "err" | "warn" | "" = ""): void {
    this.status.textContent = t;
    this.status.dataset.kind = kind;
  }

  /** Mọi nhân vật hiển thị = có sẵn + thư viện máy + nhân vật riêng của sự kiện (chưa có trong thư viện) */
  private all(): CharacterDef[] {
    const ev = this.hooks.theme().characters;
    const seen = new Set(this.lib.map((c) => c.id));
    return [...this.lib.map((c) => ev.find((e) => e.id === c.id) ?? c), ...ev.filter((c) => !seen.has(c.id))];
  }

  private find(id: string): CharacterDef | null {
    return this.all().find((c) => c.id === id) ?? null;
  }

  private async reload(): Promise<void> {
    try {
      this.lib = await listLibrary();
    } catch (e) {
      this.say((e as Error).message, "err");
    }
    await this.loadImages();
    this.renderGrid();
    this.renderBoxes();
    const lock = this.hooks.locked();
    this.root.classList.toggle("locked", !!lock);
    if (lock) this.say(lock, "warn");
  }

  /** Tải sẵn ảnh nhỏ / ảnh nhân vật (một lần, ngoài lúc chơi) */
  private async loadImages(): Promise<void> {
    await Promise.all(
      this.all().map(async (c) => {
        const key = c.thumb ?? c.sprite;
        if (this.imgs.has(c.sprite) && this.imgs.has(key)) return;
        const src = builtinSrc(c.sprite);
        const sprite = src ? await loadUrl(src).catch(() => null) : await loadAsset(c.sprite);
        if (sprite) {
          this.imgs.set(c.sprite, sprite);
          if (!src) this.hooks.addImage(c.sprite, sprite);
        }
        if (c.thumb) {
          const t = await loadAsset(c.thumb);
          if (t) this.imgs.set(c.thumb, t);
        }
      }),
    );
  }

  // ------------------------------------------------------------ dựng giao diện

  private build(): El {
    const btn = (icon: string, label: string, fn: () => void, cls = "") => {
      const b = h("button", { type: "button", class: `cs-tool ${cls}` }, h("span", { class: "ic", text: icon }), h("span", { text: label }));
      b.onclick = fn;
      return b;
    };
    const tools = h(
      "div",
      { class: "cs-tools" },
      btn("⬆️", "Upload ảnh", () => this.askUpload("full")),
      // C9 (bản thương mại): TẮT ghép mặt người thật / chụp chân dung — chỉ bật khi build với VITE_ALLOW_REAL_FACES=1
      ...(ALLOW_REAL_FACES
        ? [
            btn("🙂", "Thay mặt", () => this.askUpload("face"), "gold"),
            btn("📷", "Chụp từ camera", () => {
              this.pendingUpload = "face";
              this.cameraInput.click();
            }),
          ]
        : []),
      btn("🧑", "Thay toàn bộ phần đầu", () => this.askUpload("head")),
      btn("✥", "Căn vị trí", () => void this.editSelected("face")),
      btn("⌾", "Hitbox khuôn mặt", () => void this.editSelected("hit")),
      btn("🌀", "Lò xo & cỡ", () => void this.editSelected("spring")),
      btn("💾", "Lưu mẫu", () => void this.saveSelectedToLibrary(), "green"),
    );
    const search = h("input", { type: "search", placeholder: "Tìm nhân vật...", "aria-label": "Tìm nhân vật" });
    search.oninput = () => {
      this.query = search.value.trim().toLowerCase();
      this.renderGrid();
    };
    const fav = h("button", { type: "button", class: "cs-chipbtn", text: "★ Yêu thích" });
    fav.onclick = () => {
      this.onlyFav = !this.onlyFav;
      fav.classList.toggle("on", this.onlyFav);
      this.renderGrid();
    };
    const cat = h("select", { "aria-label": "Nhóm" });
    cat.onfocus = () => {
      const cats = [...new Set(this.all().map((c) => c.category).filter(Boolean))];
      cat.replaceChildren(new Option("Mọi nhóm", ""), ...cats.map((c) => new Option(c, c)));
      cat.value = this.catFilter;
    };
    cat.append(new Option("Mọi nhóm", ""));
    cat.onchange = () => {
      this.catFilter = cat.value;
      this.renderGrid();
    };
    const exp = h("button", { type: "button", class: "cs-chipbtn", text: "⇩ Xuất bộ" });
    exp.onclick = () => void this.exportSet();
    const imp = h("button", { type: "button", class: "cs-chipbtn", text: "⇧ Nhập bộ" });
    imp.onclick = () => this.packInput.click();

    this.grid = h("div", { class: "cs-grid", role: "listbox", "aria-label": "Thư viện nhân vật" });
    this.boxesEl = h("div", { class: "cs-boxes" });
    this.preview = h("canvas", { class: "cs-preview", "aria-label": "Xem trước nhân vật" });
    this.preview.onclick = () => (this.t0 = performance.now() - 1500); // nhảy tới lúc trúng đòn
    this.status = h("p", { class: "cs-status", role: "status" });
    const hitT = h("input", { type: "checkbox", checked: "" });
    hitT.onchange = () => (this.showHit = hitT.checked);

    const foot = (label: string, fn: () => void, cls: string) => {
      const b = h("button", { type: "button", class: `btn3d btn-sm ${cls}`, text: label });
      b.onclick = fn;
      return b;
    };
    const close = h("button", { type: "button", class: "cs-close", "aria-label": "Đóng", text: "✕" });
    close.onclick = () => this.close();

    return h(
      "div",
      { class: "cs-root", role: "dialog", "aria-label": "Character Studio" },
      this.fileInput,
      this.cameraInput,
      this.packInput,
      h("div", { class: "cs-title" }, h("span", { class: "star", text: "★" }), h("b", { text: "THAY NHÂN VẬT" }), h("span", { class: "star", text: "★" }), close),
      h(
        "div",
        { class: "cs-main" },
        tools,
        h("div", { class: "cs-libwrap" }, h("div", { class: "cs-filter" }, search, fav, cat, exp, imp), this.grid),
        h("div", { class: "cs-side" }, this.preview, h("label", { class: "st-check" }, hitT, " Hiện vùng tính điểm (xanh) + PERFECT (vàng)"), h("p", { class: "hint", text: "Chạm khung xem trước để xem phản ứng trúng đòn." })),
      ),
      h("h3", { class: "cs-sub", text: "GÁN NHÂN VẬT VÀO 5 HỘP — chọn nhân vật rồi chạm vào hộp, hoặc kéo thả" }),
      this.boxesEl,
      h("p", { class: "cs-info" }, h("b", { text: "ⓘ " }), "Chỉ thay phần khuôn mặt / nhân vật. Hệ thống hộp, lò xo, hiệu ứng và gameplay vẫn giữ nguyên. Ảnh được xử lý MỘT LẦN ở đây, lưu trên máy, chơi offline được. Chỉ dùng ảnh người đã đồng ý."),
      this.status,
      h(
        "div",
        { class: "cs-foot" },
        foot("▶ CHƠI THỬ", () => this.hooks.playTest(), "btn-violet"),
        foot("💾 LƯU NHÂN VẬT", () => void this.saveSelectedToLibrary(), "btn-ghost"),
        foot("✓ ÁP DỤNG CHO SỰ KIỆN", () => void this.applyEvent(), "btn-gold"),
        foot("↺ KHÔI PHỤC MẶC ĐỊNH", () => this.restoreDefault(), "btn-ghost"),
      ),
    );
  }

  private renderGrid(): void {
    const used = new Set(this.hooks.theme().boxes.flatMap((b) => b.cast.ids));
    const list = this.all().filter(
      (c) =>
        (!this.query || c.name.toLowerCase().includes(this.query) || c.category.toLowerCase().includes(this.query)) &&
        (!this.onlyFav || c.favorite) &&
        (!this.catFilter || c.category === this.catFilter),
    );
    this.grid.replaceChildren(
      ...list.map((c) => {
        const card = h("div", { class: "cs-card", role: "option", tabindex: "0", draggable: "true", "data-id": c.id });
        card.classList.toggle("on", c.id === this.selected);
        card.setAttribute("aria-selected", String(c.id === this.selected));
        const img = this.imgs.get(c.thumb ?? c.sprite) ?? this.imgs.get(c.sprite);
        const pic = h("div", { class: "cs-pic" });
        if (img) pic.append(h("img", { src: img.src, alt: "" }));
        pic.append(h("i", { class: "cs-spring" }), h("i", { class: "cs-minibox" }));
        const star = h("button", { type: "button", class: "cs-fav", "aria-label": "Yêu thích", text: c.favorite ? "★" : "☆" });
        star.onclick = (e) => {
          e.stopPropagation();
          void this.toggleFav(c);
        };
        card.append(
          c.id === this.selected ? h("span", { class: "cs-check", text: "✓" }) : "",
          isBuiltin(c.id) ? "" : star,
          pic,
          h("span", { class: "cs-name", text: c.name }),
          h("small", { text: `${isBuiltin(c.id) ? "Có sẵn" : MODE_LABEL[c.mode]}${used.has(c.id) ? " · đang dùng" : ""}` }),
        );
        card.onclick = () => {
          this.selected = c.id;
          this.renderGrid();
        };
        card.ondblclick = () => void this.editSelected("image");
        card.ondragstart = (e) => e.dataTransfer?.setData("text/plain", c.id);
        card.oncontextmenu = (e) => {
          e.preventDefault();
          this.selected = c.id;
          this.renderGrid();
          this.cardMenu(c, card);
        };
        const more = h("button", { type: "button", class: "cs-more", "aria-label": "Tuỳ chọn", text: "⋯" });
        more.onclick = (e) => {
          e.stopPropagation();
          this.selected = c.id;
          this.cardMenu(c, card);
        };
        card.append(more);
        return card;
      }),
    );
  }

  private cardMenu(c: CharacterDef, anchor: El): void {
    this.root.querySelector(".cs-menu")?.remove();
    const item = (label: string, fn: () => void, disabled = false) => {
      const b = h("button", { type: "button", text: label });
      if (disabled) b.setAttribute("disabled", "");
      b.onclick = () => {
        menu.remove();
        fn();
      };
      return b;
    };
    const builtin = isBuiltin(c.id);
    const menu = h(
      "div",
      { class: "cs-menu", role: "menu" },
      item("✏️ Chỉnh sửa", () => void this.editSelected("image"), builtin),
      item("🔤 Đổi tên", () => void this.rename(c), builtin),
      item("⧉ Nhân bản", () => void this.duplicate(c)),
      item("🗑️ Xoá khỏi thư viện", () => void this.remove(c), builtin),
    );
    anchor.append(menu);
    setTimeout(() => document.addEventListener("click", () => menu.remove(), { once: true }), 0);
  }

  private renderBoxes(): void {
    const t = this.hooks.theme();
    this.boxesEl.replaceChildren(
      ...t.boxes.map((b, i) => {
        const slot = h("div", { class: "cs-slot", tabindex: "0", "aria-label": `${BOX_NAMES[i]}: chạm để gán nhân vật đang chọn` });
        slot.style.setProperty("--rim", b.rim || DEFAULT_RIMS[i]);
        const chips = b.cast.ids.length
          ? b.cast.ids.map((id) => {
              const c = this.find(id);
              const img = c ? (this.imgs.get(c.thumb ?? c.sprite) ?? this.imgs.get(c.sprite)) : null;
              const x = h("button", { type: "button", class: "x", "aria-label": "Bỏ", text: "×" });
              x.onclick = (e) => {
                e.stopPropagation();
                this.edit((th) => (th.boxes[i].cast.ids = th.boxes[i].cast.ids.filter((v) => v !== id)));
              };
              return h("span", { class: "cs-chip", title: c?.name ?? id }, img ? h("img", { src: img.src, alt: "" }) : "", h("span", { text: c?.name ?? "?" }), x);
            })
          : [h("span", { class: "cs-chip default", text: `Mặc định: ${BUILTIN_CLOWNS[i].name}` })];
        const order = h("select", { "aria-label": "Cách xuất hiện" });
        (
          [
            ["random", "Ngẫu nhiên"],
            ["sequence", "Lần lượt"],
            ["level", "Theo cấp độ"],
          ] as [CastOrder, string][]
        ).forEach(([v, l]) => order.append(new Option(l, v)));
        order.value = b.cast.order;
        order.disabled = b.cast.ids.length < 2;
        order.onclick = (e) => e.stopPropagation();
        order.onchange = () => this.edit((th) => (th.boxes[i].cast.order = order.value as CastOrder));
        const add = h("button", { type: "button", class: "cs-add", text: "+ Gán nhân vật đang chọn" });
        add.onclick = (e) => {
          e.stopPropagation();
          assign(this.selected);
        };
        slot.append(h("b", { text: BOX_NAMES[i] }), h("div", { class: "cs-chips" }, ...chips), add, order);
        const assign = (id: string) => this.edit((th) => {
          const ids = th.boxes[i].cast.ids;
          if (!ids.includes(id) && ids.length < 12) ids.push(id);
        }, id);
        slot.onclick = () => assign(this.selected);
        slot.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === " ") assign(this.selected);
        };
        slot.ondragover = (e) => {
          e.preventDefault();
          slot.classList.add("drop");
        };
        slot.ondragleave = () => slot.classList.remove("drop");
        slot.ondrop = (e) => {
          e.preventDefault();
          slot.classList.remove("drop");
          const id = e.dataTransfer?.getData("text/plain");
          if (id) assign(id);
        };
        return slot;
      }),
      (() => {
        const all = h("button", { type: "button", class: "cs-chipbtn", text: "Dùng nhân vật đang chọn cho cả 5 hộp" });
        all.onclick = () => this.edit((th) => th.boxes.forEach((b) => (b.cast = { ids: [this.selected], order: "random" })), this.selected);
        return all;
      })(),
    );
  }

  /** Sửa bản nháp. Gán nhân vật riêng (chưa có trong sự kiện) → sao chép vào sự kiện trước (cô lập theo sự kiện) */
  private edit(mut: (t: Theme) => void, ensureId?: string): void {
    const lock = this.hooks.locked();
    if (lock) return this.say(lock, "warn");
    const def = ensureId ? this.find(ensureId) : null;
    this.hooks.change((t) => {
      if (def && !isBuiltin(def.id) && !t.characters.some((c) => c.id === def.id)) t.characters.push(structuredClone(def));
      mut(t);
    });
    this.renderBoxes();
    this.renderGrid();
  }

  private restoreDefault(): void {
    this.edit((t) => t.boxes.forEach((b) => (b.cast = { ids: [], order: "random" })));
    this.say("5 hộp trở về 5 chú hề mặc định (nhân vật vẫn còn trong thư viện).", "ok");
  }

  // ------------------------------------------------------------ thêm / sửa nhân vật

  private askUpload(mode: CharMode): void {
    if (this.hooks.locked()) return this.say(this.hooks.locked()!, "warn");
    if (!ALLOW_REAL_FACES && mode === "face") return this.say("Ghép mặt người thật đã tắt ở bản thương mại.", "warn");
    // không dùng ảnh chân dung người thật làm mục tiêu đấm — người tải ảnh phải xác nhận
    if (!ALLOW_REAL_FACES && !confirm("Xác nhận: ảnh này là mascot / logo / nhân vật hoạt hình / robot — KHÔNG phải ảnh chân dung người thật.\n\nPUNCH CALM không cho dùng ảnh người thật làm mục tiêu đấm.")) return;
    this.pendingUpload = mode;
    this.fileInput.click();
  }

  private async onFile(inp: HTMLInputElement): Promise<void> {
    const f = inp.files?.[0];
    inp.value = "";
    const mode = this.pendingUpload ?? "full";
    if (!f) return;
    try {
      this.say("Đang đọc ảnh...");
      const img = await readImageFile(f);
      const now = 0;
      const def: CharacterDef = {
        id: newCharacterId(),
        name: (f.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 30) || "Nhân vật mới").replace(/[_-]+/g, " "),
        category: mode === "face" ? "Khuôn mặt" : "",
        favorite: false,
        mode,
        sprite: "pending",
        original: null,
        thumb: null,
        aspect: 1,
        // ảnh chân dung thường có mặt ở phần trên: phóng to + dời xuống để mặt vào giữa vòng mặt (kéo / chỉnh lại được)
        face: mode === "face" ? { base: 0, dx: 0, dy: 0.35, scale: 1.7, rot: 0, feather: 0.12 } : null,
        hit: { kind: "ellipse", cx: 0.5, cy: 0.5, rx: 0.25, ry: 0.3, rot: 0, points: [], px: 0.5, py: 0.5, pr: 0.06, opaqueOnly: true },
        anchorY: 0.95,
        spring: true,
        size: 1,
        version: 0,
        createdAt: now,
        updatedAt: now,
      };
      this.say("");
      await this.runEditor(def, img, mode === "face" ? "face" : "image");
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async editSelected(tab: "image" | "face" | "hit" | "spring"): Promise<void> {
    const c = this.find(this.selected);
    if (!c) return;
    if (this.hooks.locked()) return this.say(this.hooks.locked()!, "warn");
    if (isBuiltin(c.id)) {
      // nhân vật có sẵn: chỉnh trên BẢN SAO
      const copy = duplicateCharacter(c, `${c.name} (tuỳ chỉnh)`);
      copy.version = 0;
      const src = builtinSrc(c.sprite);
      const img = src ? await loadUrl(src) : null;
      return this.runEditor({ ...copy, sprite: "pending" }, img, tab === "face" ? "hit" : tab);
    }
    const orig = c.original ? await loadAsset(c.original) : null;
    const src = orig ?? (await loadAsset(c.sprite));
    if (!src) return this.say("Thiếu ảnh của nhân vật này trên máy — hãy tải ảnh lại.", "err");
    if (c.mode === "face" && !orig) return this.say("Không còn ảnh gốc khuôn mặt — hãy dùng “Thay mặt” để tạo lại.", "err");
    await this.runEditor(c, src, c.mode !== "face" && tab === "face" ? "image" : tab);
  }

  private async runEditor(def: CharacterDef, img: HTMLImageElement | null, _tab: string): Promise<void> {
    cancelAnimationFrame(this.raf);
    const ed = new CharacterEditor(def, img);
    const r = await ed.run(this.root);
    this.raf = requestAnimationFrame(this.tick);
    if (!r) return;
    const c = r.def;
    // ảnh mới: đưa vào bộ ảnh xem trước + thư viện + sự kiện
    const sprite = await loadAsset(c.sprite);
    if (sprite) {
      this.imgs.set(c.sprite, sprite);
      this.hooks.addImage(c.sprite, sprite);
    }
    if (c.thumb) {
      const t = await loadAsset(c.thumb);
      if (t) this.imgs.set(c.thumb, t);
    }
    try {
      await saveToLibrary(c);
    } catch (e) {
      this.say(`Đã sửa trong sự kiện, nhưng chưa lưu được vào thư viện: ${(e as Error).message}`, "warn");
    }
    this.lib = await listLibrary().catch(() => this.lib);
    // sự kiện: cập nhật bản sao nếu đã có, hoặc thêm mới
    this.hooks.change((t) => {
      const k = t.characters.findIndex((x) => x.id === c.id);
      if (k >= 0) t.characters[k] = structuredClone(c);
      else t.characters.push(structuredClone(c));
    });
    this.selected = c.id;
    this.renderGrid();
    this.renderBoxes();
    this.say(`Đã lưu “${c.name}” (${Math.round(r.bytes / 1024)} KB). Chạm vào hộp để gán, rồi bấm ÁP DỤNG CHO SỰ KIỆN.`, "ok");
  }

  private async saveSelectedToLibrary(): Promise<void> {
    const c = this.find(this.selected);
    if (!c) return;
    if (isBuiltin(c.id)) return this.say("Nhân vật có sẵn đã nằm trong thư viện.", "ok");
    try {
      await saveToLibrary({ ...c, version: c.version });
      this.lib = await listLibrary();
      this.renderGrid();
      this.say(`Đã lưu “${c.name}” vào thư viện của máy này.`, "ok");
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async toggleFav(c: CharacterDef): Promise<void> {
    try {
      await saveToLibrary({ ...c, favorite: !c.favorite });
      this.lib = await listLibrary();
      this.renderGrid();
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async rename(c: CharacterDef): Promise<void> {
    const name = window.prompt("Tên mới cho nhân vật:", c.name)?.trim();
    if (!name) return;
    const n = { ...c, name: name.slice(0, 40) };
    try {
      await saveToLibrary(n);
      this.lib = await listLibrary();
      this.hooks.change((t) => t.characters.forEach((x) => x.id === c.id && (x.name = n.name)));
      this.renderGrid();
      this.renderBoxes();
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async duplicate(c: CharacterDef): Promise<void> {
    try {
      const d = duplicateCharacter(c);
      if (isBuiltin(c.id)) {
        this.say("Nhân vật có sẵn: dùng “Chỉnh sửa” để tạo bản tuỳ chỉnh.", "warn");
        return;
      }
      await saveToLibrary(d);
      this.lib = await listLibrary();
      this.selected = d.id;
      this.renderGrid();
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async remove(c: CharacterDef): Promise<void> {
    const inEvent = this.hooks.theme().characters.some((x) => x.id === c.id);
    if (!window.confirm(`Xoá “${c.name}” khỏi thư viện của máy này?${inEvent ? "\nSự kiện đang mở vẫn giữ bản sao của nhân vật này." : ""}`)) return;
    try {
      await deleteFromLibrary(c.id);
      this.lib = await listLibrary();
      if (this.selected === c.id) this.selected = BUILTIN_CLOWN_IDS[0];
      this.renderGrid();
      this.say("Đã xoá khỏi thư viện. Ảnh vẫn được giữ cho các sự kiện đang dùng.", "ok");
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async exportSet(): Promise<void> {
    const custom = this.all().filter((c) => !isBuiltin(c.id));
    if (!custom.length) return this.say("Chưa có nhân vật tự tạo để xuất.", "warn");
    try {
      const b = await exportPack(custom, "Bộ nhân vật Punch Calm");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `punch-calm-nhan-vat-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      this.say(`Đã xuất ${custom.length} nhân vật (kèm ảnh + vùng tính điểm).`, "ok");
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async onPack(): Promise<void> {
    const f = this.packInput.files?.[0];
    this.packInput.value = "";
    if (!f) return;
    try {
      const added = await importPack(f);
      this.lib = await listLibrary();
      await this.loadImages();
      this.renderGrid();
      this.say(`Đã nhập ${added.length} nhân vật vào thư viện.`, "ok");
    } catch (e) {
      this.say((e as Error).message, "err");
    }
  }

  private async applyEvent(): Promise<void> {
    if (await this.hooks.save()) {
      await this.hooks.applyToGame();
      this.say("Đã lưu và áp dụng nhân vật cho sự kiện. Ván tiếp theo dùng bộ nhân vật này.", "ok");
    }
  }

  // ------------------------------------------------------------ xem trước (không camera, không ghi kết quả)

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    if (this.root.hidden) return;
    const cv = this.preview;
    const w = cv.clientWidth || 260;
    const hh = cv.clientHeight || 320;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(hh * dpr);
    }
    const c = cv.getContext("2d")!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, hh);
    const ch = this.find(this.selected);
    const img = ch ? this.imgs.get(ch.sprite) : null;
    // chu kỳ 3 giây: bật lên (0-.35) – nghiêng lắc (.35-1.5) – trúng đòn (1.5-2.2) – thu xuống (2.2-2.6) – nghỉ
    const t = ((now - this.t0) / 1000) % 3;
    const lift = t < 0.35 ? easeOut(t / 0.35) : t < 2.2 ? 1 : t < 2.6 ? 1 - (t - 2.2) / 0.4 : 0;
    const tilt = t >= 0.35 && t < 1.5 ? Math.sin((t - 0.35) * 5) * 0.25 : 0;
    const hitP = t >= 1.5 && t < 2.2 ? (t - 1.5) / 0.7 : -1;
    const boxW = w * 0.5;
    const boxX = (w - boxW) / 2;
    const boxY = hh * 0.68;
    const r = boxW * 0.34 * (ch?.size ?? 1);
    const cx = w / 2;
    const cy = boxY - lift * hh * 0.36;
    c.save();
    c.beginPath();
    c.rect(0, 0, w, boxY + 4);
    c.clip();
    if (ch && img) {
      const pl = placeCharacter(ch);
      const s = (r * 0.75) / (pl.face.r * img.naturalWidth);
      const iw = img.naturalWidth * s;
      const ih = img.naturalHeight * s;
      if (ch.spring && lift > 0) drawSpring(c, cx, cy + pl.neck * r, boxY + 6);
      c.translate(cx, cy);
      c.rotate(tilt);
      if (hitP >= 0) {
        const sq = Math.sin(hitP * Math.PI * 3) * 0.14 * (1 - hitP);
        c.translate(Math.sin(hitP * Math.PI * 6) * (1 - hitP) * r * 0.2, 0);
        c.scale(1 + sq, 1 - sq);
      }
      c.drawImage(img, -pl.face.x * iw, -pl.face.y * ih, iw, ih);
      if (this.showHit) {
        const g = pl.hit;
        c.lineWidth = 2;
        c.setLineDash([5, 4]);
        c.strokeStyle = "#22c55e";
        c.beginPath();
        if (g.kind === "polygon") g.poly.forEach(([x, y], k) => (k ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)));
        else c.ellipse(g.ox * r, g.oy * r, g.rx * r, g.ry * r, g.rot, 0, Math.PI * 2);
        c.closePath();
        c.stroke();
        if (g.pr > 0) {
          c.strokeStyle = "#ffcc29";
          c.beginPath();
          c.arc(g.px * r, g.py * r, g.pr * r, 0, Math.PI * 2);
          c.stroke();
        }
      }
      if (hitP >= 0) {
        // sao choáng
        c.setLineDash([]);
        for (let k = 0; k < 4; k++) {
          const a = hitP * 9 + (k * Math.PI) / 2;
          c.fillStyle = "#ffcc29";
          c.font = `${r * 0.35}px ${UI_FONT}`;
          c.fillText("★", Math.cos(a) * r * 0.9 - r * 0.1, -r * 1.05 + Math.sin(a) * r * 0.25);
        }
      }
    }
    c.restore();
    // hộp
    c.fillStyle = "#fbbf24";
    c.strokeStyle = "#7a4300";
    c.lineWidth = 3;
    roundRect(c, boxX, boxY, boxW, boxW * 0.8, 14);
    c.fill();
    c.stroke();
    c.fillStyle = "#2a0b52";
    roundRect(c, boxX + boxW * 0.12, boxY + boxW * 0.22, boxW * 0.76, boxW * 0.3, 8);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `900 ${Math.round(boxW * 0.13)}px ${UI_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    // chữ chỉ hiện khi nhân vật đang lên (đồng bộ chữ – nhân vật như trong game)
    c.fillText(lift > 0.01 ? "KPI" : "?", w / 2, boxY + boxW * 0.37);
  };
}

function easeOut(x: number): number {
  return 1 - (1 - x) * (1 - x);
}
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function drawSpring(c: CanvasRenderingContext2D, x: number, top: number, bottom: number): void {
  c.save();
  c.strokeStyle = "#cbd5e1";
  c.lineWidth = 5;
  c.beginPath();
  const n = 9;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const xx = x + Math.sin(t * Math.PI * 2 * n) * 14;
    const yy = top + (bottom - top) * t;
    if (i) c.lineTo(xx, yy);
    else c.moveTo(xx, yy);
  }
  c.stroke();
  c.restore();
}
const urlCache = new Map<string, Promise<HTMLImageElement>>();
function loadUrl(src: string): Promise<HTMLImageElement> {
  let p = urlCache.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(src));
      i.src = src;
    });
    urlCache.set(src, p);
  }
  return p;
}
