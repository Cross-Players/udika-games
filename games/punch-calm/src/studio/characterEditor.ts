import { UI_FONT } from "../ui/fonts";
import {
  defaultHitFor,
  insideGameHit,
  placeCharacter,
  type CharHit,
  type CharMode,
  type CharacterDef,
  type FaceFit,
  type HitKind,
} from "../character/character";
import { BUILTIN_CLOWNS, builtinSrc } from "../character/builtins";
import { brightnessContrast, brush, buildMask, maskAt, opaqueBBox, removeBackground, skinFaceBox, type AlphaMask } from "../character/imageOps";
import { saveCanvasAsset } from "../theme/assets";
import { CLOWN_SPRITES } from "../config";

/**
 * TRÌNH CHỈNH NHÂN VẬT (Phần 56.3, 56.6). Mọi xử lý chạy trên thiết bị, chỉ trong Studio — không bao giờ lúc chơi.
 * Kết quả lưu thành ảnh đã xử lý (≤ 512 / 768 px, nền trong suốt) + ảnh gốc + ảnh nhỏ → game chỉ việc vẽ.
 */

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

/** Cạnh dài của ảnh làm việc (đủ nét để chỉnh, nhẹ để xử lý tức thì) */
const WORK_MAX = 900;
const SPRITE_MAX: Record<CharMode, number> = { face: 520, head: 512, full: 768 };

interface ImgState {
  bright: number;
  contrast: number;
  rot: number; // độ
  flip: boolean;
  crop: { x: number; y: number; w: number; h: number } | null; // theo ảnh làm việc
}

interface Snapshot {
  img: ImgState;
  alpha: Uint8Array;
  face: FaceFit | null;
  hit: CharHit;
  anchorY: number;
  spring: boolean;
  size: number;
  name: string;
}

export interface EditorResult {
  def: CharacterDef;
  bytes: number;
}

type Tab = "image" | "face" | "hit" | "spring";

export class CharacterEditor {
  readonly root: El;
  private view: HTMLCanvasElement;
  private vctx: CanvasRenderingContext2D;
  private panel: El;
  private tab: Tab = "image";
  private tool: "none" | "crop" | "erase" | "restore" | "test" | "move-face" | "poly" = "none";
  private brushSize = 24;

  // ảnh làm việc
  private work = document.createElement("canvas");
  private basePx!: Uint8ClampedArray;
  private origAlpha!: Uint8Array;
  private alpha!: Uint8Array;
  private img: ImgState = { bright: 0, contrast: 0, rot: 0, flip: false, crop: null };
  private tol = 0.14;

  // kết quả đã xử lý (ảnh dùng trong game)
  private sprite = document.createElement("canvas");
  private spriteMask: AlphaMask | null = null;
  private base: HTMLImageElement | null = null; // chú hề gốc (chế độ thay mặt)
  private processed = document.createElement("canvas"); // ảnh sau xử lý, trước khi ghép

  private def: CharacterDef;
  private undo: Snapshot[] = [];
  private redo: Snapshot[] = [];
  private tests: { u: number; v: number; ok: boolean; perfect: boolean }[] = [];
  private fists = [
    { u: 0.38, v: 0.45, side: "T" },
    { u: 0.62, v: 0.45, side: "P" },
  ];
  private drag: ((u: number, v: number, end?: boolean) => void) | null = null;
  private status: El;
  private onDone: (r: EditorResult | null) => void = () => {};

  constructor(def: CharacterDef, private readonly source: HTMLImageElement | null) {
    this.def = structuredClone(def);
    this.view = h("canvas", { class: "ce-view" });
    this.vctx = this.view.getContext("2d", { willReadFrequently: true })!;
    this.panel = h("div", { class: "ce-panel" });
    this.status = h("p", { class: "ce-status", role: "status" });
    const tabs = h("div", { class: "ce-tabs", role: "tablist" });
    const mkTab = (t: Tab, label: string) => {
      const b = h("button", { type: "button", class: "ce-tab", "data-tab": t, text: label });
      b.onclick = () => this.setTab(t);
      return b;
    };
    tabs.append(mkTab("image", "🖼️ Ảnh"), ...(this.def.mode === "face" ? [mkTab("face", "🙂 Thay mặt")] : []), mkTab("hit", "🎯 Vùng tính điểm"), mkTab("spring", "🌀 Lò xo & cỡ"));
    const btn = (label: string, fn: () => void, cls = "") => {
      const b = h("button", { type: "button", class: cls, text: label });
      b.onclick = fn;
      return b;
    };
    const bar = h(
      "div",
      { class: "ce-bar" },
      btn("↶ Hoàn tác", () => this.doUndo()),
      btn("↷ Làm lại", () => this.doRedo()),
      btn("⟲ Ảnh gốc", () => this.resetOriginal()),
      h("span", { class: "ce-spacer" }),
      btn("Huỷ", () => this.finish(null), "ghost"),
      btn("💾 LƯU NHÂN VẬT", () => void this.save(), "primary"),
    );
    this.root = h(
      "div",
      { class: "ce-root", role: "dialog", "aria-label": "Chỉnh nhân vật" },
      h("div", { class: "ce-head" }, h("b", { text: this.def.mode === "face" ? "THAY KHUÔN MẶT" : this.def.mode === "head" ? "THAY TOÀN BỘ PHẦN ĐẦU" : "THAY TOÀN BỘ NHÂN VẬT" }), tabs),
      h("div", { class: "ce-body" }, h("div", { class: "ce-stage" }, this.view), this.panel),
      this.status,
      bar,
    );
    this.bindPointer();
  }

  /** Mở trình chỉnh; resolve khi Lưu (kèm nhân vật mới) hoặc Huỷ (null) */
  async run(host: El): Promise<EditorResult | null> {
    host.append(this.root);
    await this.init();
    return new Promise((resolve) => (this.onDone = resolve));
  }

  private finish(r: EditorResult | null): void {
    this.root.remove();
    this.onDone(r);
  }

  private say(t: string, kind: "ok" | "err" | "" = ""): void {
    this.status.textContent = t;
    this.status.dataset.kind = kind;
  }

  // ------------------------------------------------------------ khởi tạo

  private async init(): Promise<void> {
    if (this.def.mode === "face") {
      const src = CLOWN_SPRITES[this.def.face?.base ?? 0].src;
      this.base = await loadImg(src);
    }
    const src = this.source ?? (builtinSrc(this.def.sprite) ? await loadImg(builtinSrc(this.def.sprite)!) : null);
    if (!src) {
      this.say("Không có ảnh để chỉnh.", "err");
      return;
    }
    const k = Math.min(1, WORK_MAX / Math.max(src.naturalWidth, src.naturalHeight));
    this.work.width = Math.max(1, Math.round(src.naturalWidth * k));
    this.work.height = Math.max(1, Math.round(src.naturalHeight * k));
    const wctx = this.work.getContext("2d", { willReadFrequently: true })!;
    wctx.drawImage(src, 0, 0, this.work.width, this.work.height);
    this.basePx = wctx.getImageData(0, 0, this.work.width, this.work.height).data;
    this.origAlpha = new Uint8Array(this.work.width * this.work.height);
    for (let i = 0; i < this.origAlpha.length; i++) this.origAlpha[i] = this.basePx[i * 4 + 3];
    this.alpha = this.origAlpha.slice();
    this.rebuild(true);
    this.setTab(this.def.mode === "face" && this.source ? "face" : "image");
    window.addEventListener("resize", this.onResize);
  }

  private onResize = () => this.paint();

  // ------------------------------------------------------------ xử lý ảnh

  /** Ảnh làm việc → (sáng/tương phản, nền đã xoá, cắt, xoay, lật, bỏ viền trong suốt) → processed */
  private process(): void {
    const W = this.work.width;
    const H = this.work.height;
    const px = new Uint8ClampedArray(this.basePx);
    brightnessContrast(px, this.img.bright, this.img.contrast);
    for (let i = 0; i < this.alpha.length; i++) px[i * 4 + 3] = Math.min(this.origAlpha[i], this.alpha[i]);
    const tmp = document.createElement("canvas");
    tmp.width = W;
    tmp.height = H;
    tmp.getContext("2d")!.putImageData(new ImageData(px, W, H), 0, 0);
    const c = this.img.crop ?? { x: 0, y: 0, w: W, h: H };
    const rad = (this.img.rot * Math.PI) / 180;
    const bw = Math.abs(c.w * Math.cos(rad)) + Math.abs(c.h * Math.sin(rad));
    const bh = Math.abs(c.w * Math.sin(rad)) + Math.abs(c.h * Math.cos(rad));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.ceil(bw));
    out.height = Math.max(1, Math.ceil(bh));
    const o = out.getContext("2d", { willReadFrequently: true })!;
    o.translate(out.width / 2, out.height / 2);
    o.rotate(rad);
    if (this.img.flip) o.scale(-1, 1);
    o.drawImage(tmp, c.x, c.y, c.w, c.h, -c.w / 2, -c.h / 2, c.w, c.h);
    // bỏ phần trong suốt thừa quanh hình (căn giữa tự động)
    const d = o.getImageData(0, 0, out.width, out.height).data;
    const a = new Uint8Array(out.width * out.height);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    const bb = opaqueBBox(a, out.width, out.height) ?? { x: 0, y: 0, w: out.width, h: out.height };
    const pad = Math.round(Math.max(bb.w, bb.h) * 0.02);
    const x0 = Math.max(0, bb.x - pad);
    const y0 = Math.max(0, bb.y - pad);
    const x1 = Math.min(out.width, bb.x + bb.w + pad);
    const y1 = Math.min(out.height, bb.y + bb.h + pad);
    this.processed.width = x1 - x0;
    this.processed.height = y1 - y0;
    this.processed.getContext("2d")!.drawImage(out, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
  }

  /** processed → sprite dùng trong game (ghép lên chú hề nếu là chế độ thay mặt) */
  private compose(): void {
    const mode = this.def.mode;
    const sp = this.sprite;
    const ctx = sp.getContext("2d", { willReadFrequently: true })!;
    if (mode === "face" && this.base) {
      const B = this.base;
      sp.width = B.naturalWidth;
      sp.height = B.naturalHeight;
      ctx.clearRect(0, 0, sp.width, sp.height);
      ctx.drawImage(B, 0, 0);
      const f = this.def.face!;
      const cf = CLOWN_SPRITES[f.base].face;
      const R = cf.r * B.naturalWidth;
      const cx = cf.x * B.naturalWidth + f.dx * R;
      const cy = cf.y * B.naturalHeight + f.dy * R;
      // lớp mặt riêng: đặt ảnh, cắt theo đường tròn mặt chú hề, làm mềm viền
      const layer = document.createElement("canvas");
      layer.width = sp.width;
      layer.height = sp.height;
      const l = layer.getContext("2d")!;
      const P = this.processed;
      const s = (2 * R * f.scale) / Math.max(1, Math.max(P.width, P.height));
      l.save();
      l.translate(cx, cy);
      l.rotate(f.rot);
      l.drawImage(P, (-P.width * s) / 2, (-P.height * s) / 2, P.width * s, P.height * s);
      l.restore();
      const fx = cf.x * B.naturalWidth;
      const fy = cf.y * B.naturalHeight;
      const g = l.createRadialGradient(fx, fy, R * Math.max(0, 1 - f.feather * 2), fx, fy, R * 1.02);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      l.globalCompositeOperation = "destination-in";
      l.fillStyle = g;
      l.fillRect(0, 0, layer.width, layer.height);
      ctx.drawImage(layer, 0, 0);
    } else {
      const P = this.processed;
      const max = SPRITE_MAX[mode];
      const k = Math.min(1, max / Math.max(P.width, P.height));
      sp.width = Math.max(1, Math.round(P.width * k));
      sp.height = Math.max(1, Math.round(P.height * k));
      ctx.clearRect(0, 0, sp.width, sp.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(P, 0, 0, sp.width, sp.height);
    }
    const aspect = sp.height / sp.width;
    const d = ctx.getImageData(0, 0, sp.width, sp.height).data;
    const a = new Uint8Array(sp.width * sp.height);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    this.spriteMask = buildMask(a, sp.width, sp.height, 48);
    // vùng mặt (màu da) trên ảnh dùng trong game, theo u — để đặt vùng tính điểm mặc định
    const fb = mode === "face" ? null : skinFaceBox(d, sp.width, sp.height);
    this.faceU = fb ? { x: fb.x / sp.width, y: fb.y / sp.width, w: fb.w / sp.width, h: fb.h / sp.width } : null;
    const prevAspect = this.def.aspect;
    this.def.aspect = aspect;
    return void (this.bboxU = (() => {
      const bb = opaqueBBox(a, sp.width, sp.height) ?? { x: 0, y: 0, w: sp.width, h: sp.height };
      return { x: bb.x / sp.width, y: bb.y / sp.width, w: bb.w / sp.width, h: bb.h / sp.width, prevAspect };
    })());
  }
  private bboxU = { x: 0, y: 0, w: 1, h: 1, prevAspect: 1 };
  private faceU: { x: number; y: number; w: number; h: number } | null = null;

  /** Vùng tính điểm mặc định: mặt người (màu da) nếu tìm thấy, không thì theo hình */
  private defaultHit(): CharHit {
    if (this.faceU && this.def.mode === "head") {
      const f = this.faceU;
      const cx = f.x + f.w / 2;
      const cy = f.y + f.h / 2;
      return { kind: "ellipse", cx, cy, rx: f.w * 0.46, ry: f.h * 0.48, rot: 0, points: [], px: cx, py: cy + f.h * 0.08, pr: f.w * 0.14, opaqueOnly: true };
    }
    return defaultHitFor(this.bboxU, this.def.mode);
  }

  /** Người quản trị đã tự chỉnh vùng tính điểm / điểm nối lò xo chưa */
  private hitTouched = false;

  /** Xử lý lại + ghép. Khi vùng tính điểm còn là mặc định, đặt lại theo ảnh mới (ảnh vừa cắt / tách nền thì toạ độ đổi) */
  private rebuild(first = false): void {
    this.process();
    this.compose();
    if (!first && !this.hitTouched && this.def.mode !== "face") {
      this.def.hit = this.defaultHit();
      this.def.anchorY = Math.min(this.def.aspect, this.bboxU.y + this.bboxU.h * 0.97);
    }
    if (first) {
      const isNew = !this.def.createdAt || this.def.sprite === "pending";
      if (this.def.mode === "face") {
        const bc = BUILTIN_CLOWNS[this.def.face?.base ?? 0];
        if (isNew) {
          this.def.hit = structuredClone(bc.hit);
          this.def.anchorY = bc.anchorY;
        }
      } else if (isNew) {
        this.def.hit = this.defaultHit();
        this.def.anchorY = Math.min(this.def.aspect, this.bboxU.y + this.bboxU.h * 0.97);
      }
    }
    this.def.anchorY = Math.min(this.def.anchorY, this.def.aspect);
    this.paint();
  }

  // ------------------------------------------------------------ hoàn tác

  private snap(): Snapshot {
    return {
      img: structuredClone(this.img),
      alpha: this.alpha.slice(),
      face: structuredClone(this.def.face),
      hit: structuredClone(this.def.hit),
      anchorY: this.def.anchorY,
      spring: this.def.spring,
      size: this.def.size,
      name: this.def.name,
    };
  }

  /** Gọi TRƯỚC mỗi thay đổi rời rạc */
  private record(): void {
    if (this.tab === "hit" || this.tab === "spring") this.hitTouched = true;
    this.undo.push(this.snap());
    if (this.undo.length > 25) this.undo.shift();
    this.redo = [];
  }

  private restore(s: Snapshot): void {
    this.img = s.img;
    this.alpha = s.alpha;
    Object.assign(this.def, { face: s.face, hit: s.hit, anchorY: s.anchorY, spring: s.spring, size: s.size, name: s.name });
    this.hitTouched = true; // giữ đúng vùng tính điểm của bản hoàn tác
    this.rebuild();
    this.renderPanel();
  }

  private doUndo(): void {
    const s = this.undo.pop();
    if (!s) return;
    this.redo.push(this.snap());
    this.restore(s);
  }

  private doRedo(): void {
    const s = this.redo.pop();
    if (!s) return;
    this.undo.push(this.snap());
    this.restore(s);
  }

  private resetOriginal(): void {
    this.record();
    this.img = { bright: 0, contrast: 0, rot: 0, flip: false, crop: null };
    this.alpha = this.origAlpha.slice();
    this.rebuild();
    this.renderPanel();
    this.say("Đã khôi phục ảnh gốc (hoàn tác được).");
  }

  // ------------------------------------------------------------ bảng điều khiển

  private setTab(t: Tab): void {
    this.tab = t;
    this.tool = t === "hit" ? "test" : t === "face" ? "move-face" : "none";
    this.root.querySelectorAll<HTMLElement>(".ce-tab").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    this.renderPanel();
    this.paint();
  }

  private renderPanel(): void {
    const p = this.panel;
    p.replaceChildren();
    const row = (label: string, input: Node, hint = "") => h("label", { class: "st-row" }, h("span", { text: label }), input, hint ? h("small", { text: hint }) : null);
    const slider = (v: number, min: number, max: number, step: number, on: (v: number) => void, live = true) => {
      const i = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
      i.value = String(v);
      let rec = false;
      i.oninput = () => {
        if (!rec) {
          this.record();
          rec = true;
        }
        on(Number(i.value));
        if (live) this.paint();
      };
      i.onchange = () => (rec = false);
      return i;
    };
    const btn = (label: string, fn: () => void, cls = "") => {
      const b = h("button", { type: "button", class: cls, text: label });
      b.onclick = fn;
      return b;
    };
    const toolBtn = (label: string, t: CharacterEditor["tool"]) => {
      const b = btn(label, () => {
        this.tool = this.tool === t ? "none" : t;
        this.renderPanel();
        this.paint();
      });
      b.classList.toggle("on", this.tool === t);
      return b;
    };
    const name = h("input", { type: "text", maxlength: "40" });
    name.value = this.def.name;
    name.onchange = () => {
      this.record();
      this.def.name = name.value.trim().slice(0, 40) || "Nhân vật";
    };
    const cat = h("input", { type: "text", maxlength: "30", placeholder: "VD: Mascot, Giáng sinh" });
    cat.value = this.def.category;
    cat.onchange = () => (this.def.category = cat.value.trim().slice(0, 30));
    p.append(row("Tên nhân vật", name), row("Nhóm", cat));

    if (this.tab === "image") {
      const tolS = slider(this.tol, 0.04, 0.4, 0.01, (v) => (this.tol = v), false);
      p.append(
        h("h4", { text: "Tách nền" }),
        h("div", { class: "row-start" },
          btn("🪄 Tách nền tự động", () => {
            this.record();
            const a = removeBackground(this.basePx, this.work.width, this.work.height, this.tol);
            for (let i = 0; i < a.length; i++) this.alpha[i] = Math.min(this.alpha[i], a[i]);
            this.rebuild();
            this.say("Đã tách nền (hợp với nền trơn: trắng, phông một màu). Dùng cọ để sửa chỗ còn sót.", "ok");
          }),
          toolBtn("🧽 Xoá nền", "erase"),
          toolBtn("🖌️ Khôi phục", "restore"),
        ),
        row("Độ nhạy tách nền", tolS, "Cao hơn = xoá được nền loang lổ hơn, nhưng dễ ăn vào hình"),
        row("Cỡ cọ", slider(this.brushSize, 6, 80, 1, (v) => (this.brushSize = v), false)),
        h("h4", { text: "Khung, góc, màu" }),
        h("div", { class: "row-start" },
          toolBtn("✂️ Cắt ảnh", "crop"),
          btn("Bỏ cắt", () => {
            this.record();
            this.img.crop = null;
            this.rebuild();
          }),
          btn("⇋ Lật", () => {
            this.record();
            this.img.flip = !this.img.flip;
            this.rebuild();
          }),
          btn("⟳ 90°", () => {
            this.record();
            this.img.rot = ((this.img.rot + 90 + 180) % 360) - 180;
            this.rebuild();
            this.renderPanel();
          }),
        ),
        row("Xoay", this.rebuildSlider(this.img.rot, -180, 180, 1, (v) => (this.img.rot = v)), "độ"),
        row("Độ sáng", this.rebuildSlider(this.img.bright, -0.5, 0.5, 0.02, (v) => (this.img.bright = v))),
        row("Tương phản", this.rebuildSlider(this.img.contrast, -0.5, 0.6, 0.02, (v) => (this.img.contrast = v))),
        h("p", { class: "hint", text: "Phần ảnh trong suốt thừa tự được cắt bỏ (căn giữa). Ảnh xử lý ngay trên máy này, không gửi đi đâu." }),
      );
    } else if (this.tab === "face") {
      const f = this.def.face!;
      const baseSel = h("select");
      CLOWN_SPRITES.forEach((_, i) => baseSel.append(new Option(BUILTIN_CLOWNS[i].name, String(i))));
      baseSel.value = String(f.base);
      baseSel.onchange = async () => {
        this.record();
        f.base = Number(baseSel.value);
        this.base = await loadImg(CLOWN_SPRITES[f.base].src);
        const bc = BUILTIN_CLOWNS[f.base];
        this.def.hit = structuredClone(bc.hit);
        this.def.anchorY = bc.anchorY;
        this.rebuild();
      };
      p.append(
        row("Giữ mũ, tóc, cổ áo của", baseSel),
        row("Phóng to / thu nhỏ", this.rebuildSlider(f.scale, 0.4, 2.5, 0.01, (v) => (f.scale = v), true)),
        row("Xoay mặt", this.rebuildSlider(f.rot, -1, 1, 0.01, (v) => (f.rot = v), true)),
        row("Làm mềm viền", this.rebuildSlider(f.feather, 0, 0.4, 0.01, (v) => (f.feather = v), true)),
        h("div", { class: "row-start" },
          btn("Căn giữa", () => {
            this.record();
            f.dx = 0;
            f.dy = 0;
            this.compose();
            this.paint();
          }),
        ),
        h("p", { class: "hint", text: "Kéo trên ảnh để di chuyển khuôn mặt. Chỉ ghép vào vùng mặt — không đổi nét mặt gốc. Mặc định chỉ vùng mặt được tính điểm." }),
      );
    } else if (this.tab === "hit") {
      const hit = this.def.hit;
      const kindSel = h("select");
      (
        [
          ["circle", "Hình tròn"],
          ["ellipse", "Ellipse"],
          ["polygon", "Đa giác (tự vẽ)"],
        ] as [HitKind, string][]
      ).forEach(([v, l]) => kindSel.append(new Option(l, v)));
      kindSel.value = hit.kind;
      kindSel.onchange = () => {
        this.record();
        const k = kindSel.value as HitKind;
        if (k === "polygon" && hit.points.length < 3) {
          // khởi tạo đa giác 8 cạnh theo ellipse hiện tại
          hit.points = Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return [hit.cx + Math.cos(a) * hit.rx, hit.cy + Math.sin(a) * hit.ry] as [number, number];
          });
        }
        hit.kind = k;
        if (k === "circle") hit.ry = hit.rx;
        this.renderPanel();
        this.paint();
      };
      const opaque = h("input", { type: "checkbox" });
      opaque.checked = hit.opaqueOnly;
      opaque.onchange = () => {
        this.record();
        hit.opaqueOnly = opaque.checked;
        this.paint();
      };
      const pl = placeCharacter(this.def);
      p.append(
        row("Hình vùng tính điểm", kindSel),
        hit.kind === "polygon"
          ? h("p", { class: "hint", text: "Kéo các điểm tròn để sửa. Chế độ “Thêm điểm”: chạm vào cạnh để chèn điểm. Nhấn đúp một điểm để xoá." })
          : h("p", { class: "hint", text: "Kéo tâm để di chuyển; kéo chấm trắng bên phải / bên dưới để đổi rộng / cao; chấm cam để xoay." }),
        hit.kind === "polygon" ? h("div", { class: "row-start" }, toolBtn("➕ Thêm điểm", "poly"), toolBtn("🥊 Thử đấm", "test")) : h("div", { class: "row-start" }, toolBtn("🥊 Thử đấm", "test")),
        row("Vùng PERFECT", slider(hit.pr, 0, 0.15, 0.005, (v) => (hit.pr = v)), "Kéo chấm vàng để đặt vị trí; 0 = tắt"),
        h("label", { class: "st-check" }, opaque, " Chỉ tính phần ảnh có hình (chạm nền trong suốt = trượt)"),
        h("div", { class: "row-start" },
          btn("Đặt lại theo hình", () => {
            this.record();
            if (this.def.mode === "face") this.def.hit = structuredClone(BUILTIN_CLOWNS[this.def.face?.base ?? 0].hit);
            else this.def.hit = this.defaultHit();
            this.renderPanel();
            this.paint();
          }),
          btn("Xoá điểm thử", () => {
            this.tests = [];
            this.paint();
          }),
        ),
        h("p", { class: "hint", text: `Hai nắm tay (T, P) kéo được để xem điểm tác động: xanh = trúng, đỏ = trượt. Chạm “Thử đấm” lên ảnh: dùng đúng công thức tính điểm của game. Vùng này được chuẩn hoá về cùng diện tích với mặt chú hề (x${(pl.k / 3).toFixed(2)}).` }),
      );
    } else {
      const sp = h("input", { type: "checkbox" });
      sp.checked = this.def.spring;
      sp.onchange = () => {
        this.record();
        this.def.spring = sp.checked;
        this.paint();
      };
      p.append(
        h("label", { class: "st-check" }, sp, " Có lò xo (tắt: nhân vật bật thẳng lên từ hộp)"),
        row("Cỡ nhân vật", slider(this.def.size, 0.5, 1.6, 0.05, (v) => (this.def.size = v)), "1 = cùng cỡ vùng mặt với chú hề mặc định. Cỡ vẫn nhỏ dần theo cấp độ khó."),
        h("p", { class: "hint", text: "Kéo đường vàng trên ảnh để đặt điểm nối lò xo (thường ở cổ / chân nhân vật)." }),
      );
    }
  }

  /** Thanh trượt đổi thông số ảnh → xử lý lại (gộp nhiều lần kéo vào 1 khung hình) */
  private rebuildSlider(v: number, min: number, max: number, step: number, on: (v: number) => void, composeOnly = false): HTMLInputElement {
    const i = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
    i.value = String(v);
    let rec = false;
    let pending = 0;
    i.oninput = () => {
      if (!rec) {
        this.record();
        rec = true;
      }
      on(Number(i.value));
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        if (composeOnly) {
          this.compose();
          this.paint();
        } else this.rebuild();
      });
    };
    i.onchange = () => (rec = false);
    return i;
  }

  // ------------------------------------------------------------ vẽ khung xem

  /** Hệ toạ độ khung xem: ảnh hiển thị vừa khung, toạ độ u (theo bề rộng ảnh) */
  private layout(): { s: number; ox: number; oy: number; imgW: number; imgH: number } {
    const cw = this.view.clientWidth || 480;
    const ch = this.view.clientHeight || 480;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.view.width !== Math.round(cw * dpr)) {
      this.view.width = Math.round(cw * dpr);
      this.view.height = Math.round(ch * dpr);
    }
    const showWork = this.tab === "image";
    const imgW = showWork ? this.work.width : this.sprite.width;
    const imgH = showWork ? this.work.height : this.sprite.height;
    const s = Math.min((cw - 24) / imgW, (ch - 24) / imgH);
    return { s: s * dpr, ox: ((cw - imgW * s) / 2) * dpr, oy: ((ch - imgH * s) / 2) * dpr, imgW, imgH };
  }

  private paint(): void {
    if (!this.basePx) return;
    const c = this.vctx;
    const L = this.layout();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.view.width, this.view.height);
    // nền ô cờ = trong suốt
    const sz = 14 * (window.devicePixelRatio > 1 ? 2 : 1);
    for (let y = 0; y < this.view.height; y += sz) for (let x = 0; x < this.view.width; x += sz) {
      c.fillStyle = ((x + y) / sz) % 2 ? "#3b2a63" : "#2c1f4d";
      c.fillRect(x, y, sz, sz);
    }
    c.setTransform(L.s, 0, 0, L.s, L.ox, L.oy);
    if (this.tab === "image") {
      // ảnh làm việc với nền đã xoá (chưa xoay / cắt — để cọ và khung cắt khớp ngón tay)
      const W = this.work.width;
      const H = this.work.height;
      const px = new Uint8ClampedArray(this.basePx);
      brightnessContrast(px, this.img.bright, this.img.contrast);
      for (let i = 0; i < this.alpha.length; i++) px[i * 4 + 3] = Math.min(this.origAlpha[i], this.alpha[i]);
      const t = document.createElement("canvas");
      t.width = W;
      t.height = H;
      t.getContext("2d")!.putImageData(new ImageData(px, W, H), 0, 0);
      c.drawImage(t, 0, 0);
      const cr = this.img.crop;
      if (cr) {
        c.fillStyle = "rgba(0,0,0,.55)";
        c.fillRect(0, 0, W, cr.y);
        c.fillRect(0, cr.y + cr.h, W, H - cr.y - cr.h);
        c.fillRect(0, cr.y, cr.x, cr.h);
        c.fillRect(cr.x + cr.w, cr.y, W - cr.x - cr.w, cr.h);
        c.strokeStyle = "#ffcc29";
        c.lineWidth = 2 / L.s;
        c.strokeRect(cr.x, cr.y, cr.w, cr.h);
      }
      // ô kết quả nhỏ ở góc
      c.setTransform(1, 0, 0, 1, 0, 0);
      const tw = Math.min(140, this.view.width * 0.25);
      const th = (tw * this.sprite.height) / this.sprite.width;
      c.fillStyle = "rgba(20,10,40,.8)";
      c.fillRect(this.view.width - tw - 16, 8, tw + 8, th + 26);
      c.drawImage(this.sprite, this.view.width - tw - 12, 12, tw, th);
      c.fillStyle = "#fff";
      c.font = `600 12px ${UI_FONT}`;
      c.fillText("Kết quả", this.view.width - tw - 10, th + 28);
      return;
    }
    const W = this.sprite.width;
    c.drawImage(this.sprite, 0, 0);
    // vẽ theo u: 1 u = W px
    c.save();
    c.scale(W, W);
    const lw = 2 / (L.s * W);
    if (this.tab === "hit" || this.tab === "face") this.paintHit(c, lw, this.tab === "hit");
    if (this.tab === "spring") {
      const y = this.def.anchorY;
      c.strokeStyle = "#ffcc29";
      c.lineWidth = lw * 2;
      c.setLineDash([lw * 6, lw * 4]);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(1, y);
      c.stroke();
      c.setLineDash([]);
      if (this.def.spring) {
        // lò xo minh hoạ dưới điểm nối
        const cx = placeCharacter(this.def).face.x;
        c.strokeStyle = "#cbd5e1";
        c.lineWidth = lw * 5;
        c.beginPath();
        for (let i = 0; i <= 40; i++) {
          const t = i / 40;
          const xx = cx + Math.sin(t * Math.PI * 10) * 0.06;
          const yy = y + t * 0.35;
          if (i) c.lineTo(xx, yy);
          else c.moveTo(xx, yy);
        }
        c.stroke();
      }
    }
    c.restore();
  }

  private paintHit(c: CanvasRenderingContext2D, lw: number, handles: boolean): void {
    const hit = this.def.hit;
    c.lineWidth = lw * 2;
    c.strokeStyle = "#22c55e";
    c.fillStyle = "rgba(34,197,94,.18)";
    c.beginPath();
    if (hit.kind === "polygon") hit.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    else c.ellipse(hit.cx, hit.cy, hit.rx, hit.kind === "circle" ? hit.rx : hit.ry, hit.kind === "ellipse" ? hit.rot : 0, 0, Math.PI * 2);
    c.closePath();
    c.fill();
    c.stroke();
    if (hit.pr > 0) {
      c.strokeStyle = "#ffcc29";
      c.beginPath();
      c.arc(hit.px, hit.py, hit.pr, 0, Math.PI * 2);
      c.stroke();
    }
    if (!handles) return;
    const dot = (x: number, y: number, col: string, r = lw * 7) => {
      c.fillStyle = col;
      c.strokeStyle = "#1e0b4b";
      c.lineWidth = lw * 1.5;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    };
    if (hit.kind === "polygon") hit.points.forEach(([x, y]) => dot(x, y, "#fff"));
    else {
      dot(hit.cx, hit.cy, "#22c55e");
      const [ex, ey] = rotPt(hit.rx, 0, hit.kind === "ellipse" ? hit.rot : 0);
      dot(hit.cx + ex, hit.cy + ey, "#fff");
      if (hit.kind === "ellipse") {
        const [fx, fy] = rotPt(0, hit.ry, hit.rot);
        dot(hit.cx + fx, hit.cy + fy, "#fff");
        const [rx2, ry2] = rotPt(-hit.rx * 0.7, -hit.ry * 0.7, hit.rot);
        dot(hit.cx + rx2, hit.cy + ry2, "#ff8a1f", lw * 5);
      }
    }
    if (hit.pr > 0) dot(hit.px, hit.py, "#ffcc29", lw * 5);
    // hai nắm tay: cỡ nắm tay thật trong game ≈ 0,35 r
    const fistU = 0.35 / placeCharacter(this.def).k;
    for (const f of this.fists) {
      const r = this.judge(f.u, f.v);
      c.fillStyle = r.ok ? (r.perfect ? "rgba(255,204,41,.55)" : "rgba(34,197,94,.5)") : "rgba(239,68,68,.5)";
      c.beginPath();
      c.arc(f.u, f.v, fistU, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `900 ${fistU}px ${UI_FONT}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(f.side, f.u, f.v);
    }
    for (const t of this.tests) {
      c.fillStyle = t.ok ? (t.perfect ? "#ffcc29" : "#22c55e") : "#ef4444";
      c.beginPath();
      c.arc(t.u, t.v, lw * 6, 0, Math.PI * 2);
      c.fill();
    }
  }

  /** Thử một điểm (u) bằng ĐÚNG công thức của game: placeCharacter → insideGameHit → mặt nạ trong suốt */
  private judge(u: number, v: number): { ok: boolean; perfect: boolean } {
    const pl = placeCharacter(this.def);
    const ctrX = pl.face.x;
    const ctrY = pl.face.y * this.def.aspect;
    const x = (u - ctrX) * pl.k;
    const y = (v - ctrY) * pl.k;
    const d = insideGameHit(pl.hit, x, y);
    if (d === null) return { ok: false, perfect: false };
    if (this.def.hit.opaqueOnly && this.spriteMask && !maskAt(this.spriteMask, u, v / this.def.aspect)) return { ok: false, perfect: false };
    return { ok: true, perfect: pl.hit.pr > 0 && Math.hypot(x - pl.hit.px, y - pl.hit.py) <= pl.hit.pr };
  }

  // ------------------------------------------------------------ thao tác chuột / chạm

  private toImage(e: PointerEvent): { px: number; py: number; u: number; v: number } {
    const r = this.view.getBoundingClientRect();
    const L = this.layout();
    const dpr = this.view.width / Math.max(1, r.width);
    const px = ((e.clientX - r.left) * dpr - L.ox) / L.s;
    const py = ((e.clientY - r.top) * dpr - L.oy) / L.s;
    return { px, py, u: px / L.imgW, v: py / L.imgW };
  }

  private bindPointer(): void {
    let last: { px: number; py: number } | null = null;
    let cropStart: { px: number; py: number } | null = null;
    this.view.addEventListener("pointerdown", (e) => {
      this.view.setPointerCapture(e.pointerId);
      const p = this.toImage(e);
      const W = this.work.width;
      const H = this.work.height;
      if (this.tab === "image") {
        if (this.tool === "erase" || this.tool === "restore") {
          this.record();
          last = p;
          brush(this.alpha, W, H, p.px, p.py, this.brushSize, this.tool === "erase" ? 0 : 255, this.origAlpha);
          this.paint();
          this.drag = (_u, _v, end) => {
            if (end) {
              this.rebuild();
              return;
            }
          };
        } else if (this.tool === "crop") {
          this.record();
          cropStart = { px: clampN(p.px, 0, W), py: clampN(p.py, 0, H) };
        }
        return;
      }
      const hit = this.def.hit;
      const near = (x: number, y: number, tol = 0.035) => Math.hypot(p.u - x, p.v - y) < tol;
      if (this.tab === "face") {
        this.record();
        const f = this.def.face!;
        const cf = CLOWN_SPRITES[f.base].face;
        const start = { u: p.u, v: p.v, dx: f.dx, dy: f.dy };
        this.drag = (u, v, end) => {
          f.dx = clampN(start.dx + (u - start.u) / cf.r, -1, 1);
          f.dy = clampN(start.dy + (v - start.v) / cf.r, -1, 1);
          this.compose();
          this.paint();
          if (end) this.renderPanel();
        };
        return;
      }
      if (this.tab === "spring") {
        this.record();
        this.drag = (_u, v) => {
          this.def.anchorY = clampN(v, 0, this.def.aspect);
          this.paint();
        };
        return;
      }
      // tab vùng tính điểm
      for (const f of this.fists) if (near(f.u, f.v, 0.05)) {
        this.drag = (u, v) => {
          f.u = u;
          f.v = v;
          this.paint();
        };
        return;
      }
      if (hit.pr > 0 && near(hit.px, hit.py)) {
        this.record();
        this.drag = (u, v) => {
          hit.px = u;
          hit.py = v;
          this.paint();
        };
        return;
      }
      if (hit.kind === "polygon") {
        const idx = hit.points.findIndex(([x, y]) => near(x, y));
        if (idx >= 0) {
          this.record();
          if (e.detail >= 2 && hit.points.length > 3) {
            hit.points.splice(idx, 1);
            this.paint();
            return;
          }
          this.drag = (u, v) => {
            hit.points[idx] = [u, v];
            this.paint();
          };
          return;
        }
        if (this.tool === "poly") {
          this.record();
          // chèn vào cạnh gần nhất
          let best = 0;
          let bd = Infinity;
          hit.points.forEach((a, i) => {
            const b = hit.points[(i + 1) % hit.points.length];
            const d = segDist(p.u, p.v, a[0], a[1], b[0], b[1]);
            if (d < bd) {
              bd = d;
              best = i + 1;
            }
          });
          hit.points.splice(best, 0, [p.u, p.v]);
          this.paint();
          return;
        }
      } else {
        const rot = hit.kind === "ellipse" ? hit.rot : 0;
        const [ex, ey] = rotPt(hit.rx, 0, rot);
        const [fx, fy] = rotPt(0, hit.ry, rot);
        const [qx, qy] = rotPt(-hit.rx * 0.7, -hit.ry * 0.7, rot);
        if (near(hit.cx + ex, hit.cy + ey)) {
          this.record();
          this.drag = (u, v) => {
            hit.rx = clampN(Math.hypot(u - hit.cx, v - hit.cy), 0.02, 0.8);
            if (hit.kind === "circle") hit.ry = hit.rx;
            this.paint();
          };
          return;
        }
        if (hit.kind === "ellipse" && near(hit.cx + fx, hit.cy + fy)) {
          this.record();
          this.drag = (u, v) => {
            hit.ry = clampN(Math.hypot(u - hit.cx, v - hit.cy), 0.02, 0.8);
            this.paint();
          };
          return;
        }
        if (hit.kind === "ellipse" && near(hit.cx + qx, hit.cy + qy)) {
          this.record();
          const a0 = Math.atan2(qy, qx) - hit.rot;
          this.drag = (u, v) => {
            hit.rot = Math.atan2(v - hit.cy, u - hit.cx) - a0;
            this.paint();
          };
          return;
        }
        if (near(hit.cx, hit.cy, 0.05)) {
          this.record();
          const st = { u: p.u, v: p.v, cx: hit.cx, cy: hit.cy, px: hit.px, py: hit.py };
          this.drag = (u, v) => {
            hit.cx = st.cx + u - st.u;
            hit.cy = st.cy + v - st.v;
            hit.px = st.px + u - st.u;
            hit.py = st.py + v - st.v;
            this.paint();
          };
          return;
        }
      }
      if (this.tool === "test") {
        const r = this.judge(p.u, p.v);
        this.tests.push({ u: p.u, v: p.v, ...r });
        if (this.tests.length > 30) this.tests.shift();
        this.say(r.ok ? (r.perfect ? "PERFECT HIT ✓" : "Trúng ✓") : "Trượt ✗ (ngoài vùng tính điểm hoặc vào nền trong suốt)", r.ok ? "ok" : "err");
        this.paint();
      }
    });
    this.view.addEventListener("pointermove", (e) => {
      if (!(e.buttons & 1)) return;
      const p = this.toImage(e);
      if (this.tab === "image") {
        if ((this.tool === "erase" || this.tool === "restore") && last) {
          // nét cọ liền mạch giữa hai sự kiện
          const steps = Math.max(1, Math.ceil(Math.hypot(p.px - last.px, p.py - last.py) / (this.brushSize * 0.3)));
          for (let s = 1; s <= steps; s++) {
            brush(this.alpha, this.work.width, this.work.height, last.px + ((p.px - last.px) * s) / steps, last.py + ((p.py - last.py) * s) / steps, this.brushSize, this.tool === "erase" ? 0 : 255, this.origAlpha);
          }
          last = p;
          this.paint();
        } else if (this.tool === "crop" && cropStart) {
          const x = clampN(p.px, 0, this.work.width);
          const y = clampN(p.py, 0, this.work.height);
          this.img.crop = { x: Math.min(x, cropStart.px), y: Math.min(y, cropStart.py), w: Math.abs(x - cropStart.px), h: Math.abs(y - cropStart.py) };
          this.paint();
        }
        return;
      }
      this.drag?.(p.u, p.v);
    });
    const up = (e: PointerEvent) => {
      const p = this.toImage(e);
      if (this.tab === "image") {
        if (last) {
          last = null;
          this.rebuild();
        }
        if (cropStart) {
          cropStart = null;
          if (this.img.crop && (this.img.crop.w < 8 || this.img.crop.h < 8)) this.img.crop = null;
          this.rebuild();
        }
      } else this.drag?.(p.u, p.v, true);
      this.drag = null;
    };
    this.view.addEventListener("pointerup", up);
    this.view.addEventListener("pointercancel", up);
  }

  // ------------------------------------------------------------ lưu

  private async save(): Promise<void> {
    try {
      this.say("Đang lưu...");
      const sprite = await saveCanvasAsset(this.sprite, "character", 0.86);
      // ảnh gốc: ảnh làm việc chưa chỉnh (để mở lại chỉnh tiếp); ảnh nhỏ cho thư viện
      const original = this.source ? await saveCanvasAsset(this.work, "original", 0.9) : null;
      const th = document.createElement("canvas");
      const k = Math.min(1, 192 / Math.max(this.sprite.width, this.sprite.height));
      th.width = Math.max(1, Math.round(this.sprite.width * k));
      th.height = Math.max(1, Math.round(this.sprite.height * k));
      th.getContext("2d")!.drawImage(this.sprite, 0, 0, th.width, th.height);
      const thumb = await saveCanvasAsset(th, "thumb", 0.8);
      const now = Date.now();
      const def: CharacterDef = {
        ...this.def,
        sprite: sprite.id,
        original: original?.id ?? this.def.original,
        thumb: thumb.id,
        aspect: this.sprite.height / this.sprite.width,
        version: (this.def.version || 0) + 1,
        createdAt: this.def.createdAt || now,
        updatedAt: now,
      };
      window.removeEventListener("resize", this.onResize);
      this.finish({ def, bytes: sprite.bytes });
    } catch (e) {
      this.say(`Không lưu được: ${(e as Error).message}`, "err");
    }
  }
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error(`Không tải được ${src}`));
    i.src = src;
  });
}

const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
function rotPt(x: number, y: number, a: number): [number, number] {
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const l = vx * vx + vy * vy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l)) : 0;
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}
