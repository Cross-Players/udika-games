import { currentProfile, maxDpr } from "../perf/runtime";
import { QUALITY_SPEC, quality } from "./quality";
import { liveScene, paintScene } from "../modes/scenes";
import { GAME_TONE } from "../ui/tokens";
import { UI_FONT } from "../ui/fonts";
import { KIDS } from "../ui/style";
import { PALETTE, dark, drawBuddy, light } from "../art/party";
import { StageBackdrop } from "../modes/stage";
import { PunchGloves } from "./punchGloves";
import { drawGlove } from "../modes/glovesFx";
import type { BoxManager } from "../game/BoxManager";
import type { BoxRect, EnemyProfile, HandPoint } from "../types";
import { CLOWN_SPRITES, FACE_IN_HEAD } from "../config";
import type { CharacterSet } from "../character/runtime";
import { defaultTheme, fitContain, placeBackground, resolveIdle, type Theme } from "../theme/theme";

interface Mark {
  x: number;
  y: number;
  t: number;
  hit: boolean;
  points: number;
  perfect: boolean;
  fromX?: number;
  fromY?: number;
}

const MARK_MS = 450;

/** Vẽ toàn bộ khung cảnh lên canvas. Không giữ logic game. */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private avatars: (HTMLImageElement | null)[] = [];
  private names: string[] = [];
  /** Nguồn vị trí tay (camera) để vẽ con trỏ; null khi chơi bằng chuột */
  handsSource: (() => HandPoint[]) | null = null;
  /** Video camera để vẽ khung xem trước nhỏ ở góc */
  preview: HTMLVideoElement | null = null;
  /** Ẩn khung xem trước nhỏ / con trỏ tay (dùng cho Né đòn vì video đã phủ toàn màn hình) */
  hidePreview = false;
  hideHands = false;
  private marks: Mark[] = [];
  /** Chế độ kỹ thuật viên: vẽ vùng mặt tính điểm, vùng PERFECT, điểm tác động và quỹ đạo cú đấm. KHÔNG bật cho người chơi. */
  debug = false;
  /** Dòng số đo độ trễ camera/AI (chỉ hiện ở chế độ kỹ thuật viên) */
  perfLines: string[] = [];
  /** Số đếm ngược 3-2-1 đang hiện (null = không đếm) */
  countdown: number | null = null;
  /** Băng chữ chuyển cấp — vẽ ở dải trên cùng, không che mục tiêu, không dừng thời gian */
  private banner: { text: string; sub: string; at: number } | null = null;
  /** Giao diện sự kiện đang dùng + ảnh đã giải mã sẵn (mã ảnh → ảnh) */
  private theme: Theme = defaultTheme();
  private themeBgSig = JSON.stringify(defaultTheme().background);
  private images = new Map<string, HTMLImageElement>();
  /** Lớp nền vẽ sẵn (chỉ vẽ lại khi đổi kích thước / giao diện / bố cục hộp — không vẽ lại mỗi khung hình) */
  private bgCache: HTMLCanvasElement | null = null;
  private bgKey = "";
  /** Ảnh chú hề theo hộp; null khi chưa tải xong (khi đó vẽ chú hề đơn giản bằng code) */
  private sprites: (HTMLImageElement | null)[] = CLOWN_SPRITES.map(() => null);

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D không khả dụng");
    this.ctx = ctx;
    CLOWN_SPRITES.forEach((sp, i) => {
      const img = new Image();
      img.onload = () => (this.sprites[i] = img);
      img.src = sp.src;
    });
  }

  /** Đổi giao diện. images phải chứa sẵn ảnh đã giải mã (theme/assets.preload). */
  setTheme(theme: Theme, images: Map<string, HTMLImageElement>): void {
    this.theme = theme;
    this.themeBgSig = JSON.stringify(theme.background);
    this.images = images;
    this.bgKey = "";
  }

  private img(id: string | null): HTMLImageElement | null {
    return id ? (this.images.get(id) ?? null) : null;
  }

  /** Phần 56: nhân vật đã chuẩn bị (ảnh giải mã sẵn + vị trí + vùng tính điểm) */
  chars: CharacterSet | null = null;
  /** Nhân vật của hộp đang vẽ (đặt trong vòng vẽ, đọc từ Target — ảnh và chữ cùng một trạng thái) */
  private curChar: string | null = null;

  /** Ảnh + tỉ lệ vẽ sao cho mặt nhân vật khớp vùng trúng đòn bán kính r */
  private spriteFor(i: number, r: number) {
    const ch = this.chars?.get(this.curChar);
    if (ch) {
      // cùng công thức placeCharacter dùng cho vùng tính điểm → ảnh và hitbox luôn khớp
      const img = ch.img;
      const s = (r * FACE_IN_HEAD) / (ch.place.face.r * img.naturalWidth);
      const w = img.naturalWidth * s;
      const h = img.naturalHeight * s;
      return { img, x: -ch.place.face.x * w, y: -ch.place.face.y * h, w, h, faceR: r * FACE_IN_HEAD, neck: ch.place.neck * r, spring: ch.def.spring };
    }
    const k = i % CLOWN_SPRITES.length;
    // Linh vật tuỳ chỉnh: coi tâm ảnh là "mặt", mặt chiếm ~30% bề rộng ảnh
    const custom = this.img(this.theme.boxes[i]?.character ?? null);
    const img = custom ?? this.sprites[k];
    if (!img) return null;
    const face = custom ? { x: 0.5, y: 0.45, r: 0.3 } : CLOWN_SPRITES[k].face;
    const s = (r * FACE_IN_HEAD) / (face.r * img.naturalWidth);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    return { img, x: -face.x * w, y: -face.y * h, w, h, faceR: r * FACE_IN_HEAD, neck: (-face.y * h + h) * 0.85, spring: true };
  }

  resize(w: number, h: number): void {
    // Giới hạn số điểm ảnh vẽ theo hồ sơ hiệu năng (SAFE 1,2 tr · BALANCED 2,4 tr · HIGH 3,5 tr) và DPR tối đa của hồ sơ:
    // điện thoại DPR 3 hay TV 4K không phải vẽ đủ độ phân giải vật lý. Chỉ ảnh hưởng độ nét, không đổi vùng va chạm.
    const dpr = Math.max(0.75, Math.min(maxDpr(), Math.sqrt(currentProfile().maxPixels / Math.max(1, w * h))));
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setEnemies(list: EnemyProfile[]): void {
    this.names = list.map((e) => e.name);
    this.avatars = list.map(() => null);
    list.forEach((e, i) => {
      if (!e.avatar) return;
      const img = new Image();
      img.onload = () => (this.avatars[i] = img);
      img.src = e.avatar;
    });
  }

  showBanner(text: string, sub: string, now: number): void {
    this.banner = { text, sub, at: now };
    // băng cấp độ nằm cùng dải với ô ĐIỂM giữa màn → làm mờ ô điểm trong lúc băng hiện (không chữ chồng chữ)
    document.body.classList.add("level-banner-on");
  }

  private drawBanner(now: number, boxes: BoxRect[]): void {
    const b = this.banner;
    if (!b) return;
    const t = now - b.at;
    const DUR = 1800;
    if (t > DUR) {
      this.banner = null;
      document.body.classList.remove("level-banner-on");
      return;
    }
    const { ctx } = this;
    const fade = Math.min(1, t / 200, (DUR - t) / 300);
    const slide = (1 - Math.min(1, t / 250)) * 40;
    // dải trên cùng, dưới thanh HUD; không vượt quá đỉnh thấp nhất mà chú hề có thể bật tới
    const y = Math.min(this.h * 0.2, 96);
    const size = Math.max(22, Math.min(this.w * 0.06, 56));
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade) * 0.95;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 ${Math.round(size)}px ${UI_FONT}`;
    ctx.lineWidth = size * 0.12;
    ctx.strokeStyle = "#150c32";
    ctx.strokeText(b.text, this.w / 2 + slide, y);
    ctx.fillStyle = "#ffcc29";
    ctx.fillText(b.text, this.w / 2 + slide, y);
    ctx.font = `700 ${Math.round(size * 0.42)}px ${UI_FONT}`;
    ctx.lineWidth = size * 0.08;
    ctx.strokeText(b.sub.toUpperCase(), this.w / 2 - slide, y + size * 0.72);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(b.sub.toUpperCase(), this.w / 2 - slide, y + size * 0.72);
    ctx.restore();
    void boxes;
  }

  private drawPerf(): void {
    if (!this.perfLines.length) return;
    const { ctx } = this;
    ctx.save();
    ctx.font = "600 13px ui-monospace, Menlo, Consolas, monospace";
    const w = Math.max(...this.perfLines.map((l) => ctx.measureText(l).width)) + 16;
    const y0 = this.h - 18 * this.perfLines.length - 16;
    ctx.fillStyle = "rgba(0,0,0,.7)";
    ctx.fillRect(8, y0, w, 18 * this.perfLines.length + 8);
    ctx.fillStyle = "#a7f3d0";
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    this.perfLines.forEach((l, i) => ctx.fillText(l, 16, y0 + 6 + i * 18));
    ctx.restore();
  }

  addMark(x: number, y: number, t: number, hit: boolean, points = 0, perfect = false, fromX?: number, fromY?: number): void {
    this.marks.push({ x, y, t, hit, points, perfect, fromX, fromY });
    if (this.marks.length > 24) this.marks.shift(); // giới hạn hiệu ứng
  }

  /**
   * Các chế độ mới (Boxing Bag, Target Rush, Smash Breaker, Boss Fight, Salary Hunter) vẽ qua lớp này:
   * dùng chung nền sự kiện, dấu cú đấm, tay, đếm ngược — chỉ thay phần mục tiêu. null = Punch Clown.
   */
  modeLayer: ((ctx: CanvasRenderingContext2D, now: number) => void) | null = null;

  /** Bản TRẺ EM: Punch Clown dùng "Bục lò xo vui nhộn" — nền Party, bục tròn bóng đèn, bạn mũm mĩm bật lên */
  private readonly kidsStage = new StageBackdrop();
  /** Găng lò xo của người chơi bắn ra theo mỗi cú đấm (giống clip tham khảo) */
  readonly gloves = new PunchGloves();
  private kidsFloorY = 0;
  private kidsWorld(): boolean {
    return KIDS && this.theme.background.mode === "default";
  }
  /** Mục tiêu là "bạn mũm mĩm" khi không có nhân vật/ảnh riêng (nhân vật tuỳ chỉnh, linh vật, ảnh đối thủ vẫn giữ nguyên) */
  private kidsBuddy(i: number): boolean {
    return KIDS && !this.chars?.get(this.curChar) && !this.theme.boxes[i]?.character && !this.avatars[i];
  }

  draw(bm: BoxManager, now: number): void {
    const { ctx } = this;
    if (this.modeLayer) {
      // chế độ mới: nền sân khấu + băng cấp độ do lớp chế độ vẽ (FX Manager) — không vẽ banner cấp ở đây
      this.banner = null;
      this.modeLayer(ctx, now);
      if (this.debug) this.drawPerf();
      // MỘT lớp hiệu ứng: ở 5 trò mới, chữ trúng/điểm do FX Manager vẽ → ở đây chỉ vẽ dấu va chạm, không vẽ "BỐP!" / "+điểm"
      this.drawMarks(now, false);
      if (!this.hidePreview) this.drawPreview();
      this.gloves.draw(ctx, this.w, this.h, now);
      if (this.handsSource && !this.hideHands) this.drawHands(this.handsSource(), now);
      if (this.countdown !== null) this.drawCountdown(this.countdown);
      return;
    }
    if (this.kidsWorld()) {
      this.kidsStage.theme = "clown";
      const floorY = bm.boxes.length ? Math.max(...bm.boxes.map((b) => this.padFloor(b))) : this.h * 0.85;
      this.kidsFloorY = floorY;
      this.kidsStage.draw(ctx, this.w, this.h, undefined as never, floorY, now);
    } else this.drawBackground(bm.boxes);
    // Băng chuyển cấp vẽ NGAY SAU NỀN — nằm dưới hộp và chú hề, không bao giờ che mục tiêu
    this.drawBanner(now, bm.boxes);

    // Hàng sau (y nhỏ hơn) vẽ trước để hàng trước che lên
    const order = bm.boxes.map((_, i) => i).sort((a, b) => bm.boxes[a].y - bm.boxes[b].y);
    for (const i of order) {
      const box = bm.boxes[i];
      const target = bm.targets[i];
      if (KIDS) this.drawPadBack(box, i);
      else this.drawBoxBack(box, i);
      const head = bm.head(i, now);
      if (head && target) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.w, box.y + box.h * 0.06);
        ctx.clip();
        const sin = Math.sin(head.angle);
        const cos = Math.cos(head.angle);
        // Đỉnh lò xo nằm dưới cổ áo, theo hướng nghiêng
        this.curChar = target.charId;
        const sp = this.spriteFor(i, head.r);
        const neck = this.kidsBuddy(i) ? head.r * 1.05 : sp ? sp.neck : head.r * 0.8;
        if (!sp || sp.spring) this.drawSpring(box, head.cx - sin * neck, head.cy + cos * neck);
        this.drawHead(i, head.cx, head.cy, head.r, target.dizzy(now), target.hitDir, head.angle);
        this.curChar = null;
        ctx.restore();
      }
      // Chữ đọc CÙNG trạng thái với chú hề (target.visible) — hiện/ẩn trong cùng khung hình
      const label = target?.visible ? target.label || this.names[i] || "" : "";
      if (KIDS) this.drawPadFront(box, i, target?.visible && head ? Math.max(0.01, head.lift) : 0, label, now);
      else this.drawBoxFront(box, i, target?.visible && head ? Math.max(0.01, head.lift) : 0, label);
    }

    if (this.debug) {
      this.drawHitboxes(bm, now);
      this.drawPerf();
    }
    this.drawMarks(now);
    this.drawPreview();
    this.gloves.draw(ctx, this.w, this.h, now);
    if (this.handsSource) this.drawHands(this.handsSource(), now);
    if (this.countdown !== null) this.drawCountdown(this.countdown);
  }

  /** Debug: ellipse vùng mặt (xanh), vùng PERFECT (vàng) — đúng hình học mà va chạm dùng */
  private drawHitboxes(bm: BoxManager, now: number): void {
    const { ctx } = this;
    bm.boxes.forEach((_, i) => {
      const h = bm.head(i, now);
      if (!h) return;
      const s = bm.hitShapes[i];
      ctx.save();
      ctx.translate(h.cx, h.cy);
      ctx.rotate(h.angle * 0.6);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "#22c55e";
      const ch = this.chars?.get(bm.targets[i]?.charId);
      if (ch) {
        // vùng tính điểm của nhân vật tuỳ chỉnh — đúng hình học va chạm dùng
        const g = ch.place.hit;
        ctx.beginPath();
        if (g.kind === "polygon") g.poly.forEach(([x, y], k) => (k ? ctx.lineTo(x * h.r, y * h.r) : ctx.moveTo(x * h.r, y * h.r)));
        else ctx.ellipse(g.ox * h.r, g.oy * h.r, g.rx * h.r, g.ry * h.r, g.rot, 0, Math.PI * 2);
        ctx.closePath();
        ctx.stroke();
        if (g.pr > 0) {
          ctx.strokeStyle = "#ffcc29";
          ctx.beginPath();
          ctx.arc(g.px * h.r, g.py * h.r, g.pr * h.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.ellipse(s.ox * h.r, s.oy * h.r, s.rx * h.r, s.ry * h.r, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (s.perfect > 0) {
        ctx.strokeStyle = "#ffcc29";
        ctx.beginPath();
        ctx.arc(s.px * h.r, s.py * h.r, s.perfect * h.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  private drawCountdown(n: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = "rgba(10,4,30,0.35)";
    ctx.fillRect(0, 0, this.w, this.h);
    const size = Math.min(this.w, this.h) * 0.32;
    ctx.font = `900 ${Math.round(size)}px ${UI_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = size * 0.06;
    ctx.strokeStyle = "#6925ba";
    ctx.strokeText(String(n), this.w / 2, this.h * 0.4);
    ctx.fillStyle = "#ffcc29";
    ctx.fillText(String(n), this.w / 2, this.h * 0.4);
    ctx.restore();
  }

  private drawPreview(): void {
    const v = this.preview;
    if (!v || v.readyState < 2) return;
    const { ctx } = this;
    const w = Math.min(180, this.w * 0.22);
    const h = (w * v.videoHeight) / Math.max(1, v.videoWidth);
    const x = this.w - w - 12;
    const y = this.h - h - 12;
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.translate(x + w, y);
    ctx.scale(-1, 1); // lật gương
    ctx.drawImage(v, 0, 0, w, h);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  private drawHands(hands: HandPoint[], now: number): void {
    const { ctx } = this;
    for (const h of hands) {
      const r = Math.max(22, Math.min(70, h.size * 0.5));
      const k = h.lastPunch ? Math.min(1, (now - h.lastPunch) / 250) : 1;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = k < 1 ? "rgba(250,204,21,0.55)" : "rgba(255,255,255,0.18)";
      ctx.strokeStyle = h.hand === "left" ? "#38bdf8" : "#f472b6";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(h.x, h.y, r * (k < 1 ? 1.3 - 0.3 * k : 1), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // con trỏ tay = găng 3D nhỏ (thay emoji)
      const side = h.hand === "left" ? -1 : 1;
      drawGlove(ctx, h.x, h.y, r * 0.5, -side * 0.3, side < 0 ? "#E8384F" : "#3D8BFF", side);
    }
  }

  /** Nền: lấy từ lớp vẽ sẵn; chỉ vẽ lại khi kích thước, giao diện hoặc vị trí hộp đổi */
  private drawBackground(boxes: BoxRect[]): void {
    const key = `${this.w}x${this.h}|${this.themeBgSig}|${boxes.map((b) => `${b.x | 0},${b.y | 0},${b.w | 0}`).join(";")}|${this.images.size}`;
    if (key !== this.bgKey || !this.bgCache) {
      this.bgKey = key;
      const dpr = this.canvas.width / Math.max(1, this.w);
      const c = this.bgCache ?? document.createElement("canvas");
      c.width = Math.max(1, Math.round(this.w * dpr));
      c.height = Math.max(1, Math.round(this.h * dpr));
      const bctx = c.getContext("2d");
      if (bctx) {
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.paintBackground(bctx, boxes);
      }
      this.bgCache = c;
    }
    this.ctx.drawImage(this.bgCache, 0, 0, this.w, this.h);
    if (!KIDS && this.theme.background.mode === "default") {
      const floorY = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) - 6 : this.h * 0.82;
      liveScene(this.ctx, this.w, this.h, floorY, "clown", performance.now(), false);
    }
  }

  private paintBackground(ctx: CanvasRenderingContext2D, boxes: BoxRect[]): void {
    const { w, h } = this;
    const bg = this.theme.background;
    const portrait = h > w;
    const photo = bg.mode === "image" ? this.img((portrait && bg.portrait) || bg.landscape || bg.portrait) : null;

    if (photo) {
      ctx.fillStyle = bg.color;
      ctx.fillRect(0, 0, w, h);
      const p = placeBackground(photo.naturalWidth, photo.naturalHeight, w, h, bg.fit, bg.zoom, bg.x, bg.y);
      ctx.drawImage(photo, p.x, p.y, p.w, p.h);
    } else if (bg.mode === "color") {
      ctx.fillStyle = bg.color;
      ctx.fillRect(0, 0, w, h);
    } else if (bg.mode === "gradient") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, bg.gradient[0]);
      g.addColorStop(1, bg.gradient[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else {
      // mặc định: tím toả sáng ở giữa + sàn
      ctx.fillStyle = "#1a0b3b";
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.75);
      g.addColorStop(0, "#5b21b6");
      g.addColorStop(0.45, "#3b0f7a");
      g.addColorStop(1, "#14072e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const floorY = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) - 6 : h * 0.82;
      const fg = ctx.createLinearGradient(0, floorY, 0, h);
      fg.addColorStop(0, "rgba(124,58,237,0.35)");
      fg.addColorStop(1, "rgba(20,7,46,0.6)");
      ctx.fillStyle = fg;
      ctx.fillRect(0, floorY, w, h - floorY);
      // bản Người lớn: không gian RẠP XIẾC riêng của Punch Clown (rèm nhung, vòm đèn, vòng sàn diễn)
      if (!KIDS) paintScene(ctx, w, h, floorY, "clown", GAME_TONE.clown);
    }

    // độ sáng: tối đi = phủ đen, sáng lên = phủ trắng (chạy được trên mọi trình duyệt)
    if (bg.brightness < 1) {
      ctx.fillStyle = `rgba(0,0,0,${(1 - bg.brightness).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    } else if (bg.brightness > 1) {
      ctx.fillStyle = `rgba(255,255,255,${((bg.brightness - 1) * 0.6).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (bg.overlayOpacity > 0) {
      ctx.globalAlpha = bg.overlayOpacity;
      ctx.fillStyle = bg.overlay;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    // vầng sáng dưới chân từng hộp
    for (const b of boxes) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, b.w * 0.75);
      rg.addColorStop(0, "rgba(251,191,36,0.45)");
      rg.addColorStop(0.5, "rgba(245,158,11,0.15)");
      rg.addColorStop(1, "rgba(245,158,11,0)");
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.3);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, b.w * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Miệng hộp: vành màu đối thủ bao quanh lòng hộp tối — vẽ trước lò xo/đầu */
  private rim(i: number): string {
    return this.theme.boxes[i]?.rim ?? "#ef4444";
  }

  /** Hình học bục lò xo trong khung hộp: miệng hố ở cùng độ cao miệng hộp (để lò xo/đầu khớp va chạm) */
  private padGeo(b: BoxRect) {
    const cx = b.x + b.w / 2;
    const y = b.y + b.h * 0.06;
    const rx = b.w * 0.52;
    const ry = rx * 0.3;
    const ph = Math.min(b.h * 0.6, rx * 1.05);
    return { cx, y, rx, ry, ph, hr: rx * 0.76, hry: ry * 0.7, hy: y + ry * 0.05 };
  }
  private padFloor(b: BoxRect): number {
    const g = this.padGeo(b);
    return g.y + g.ph + g.ry * 0.9;
  }
  private drawPadBack(b: BoxRect, i: number): void {
    const { ctx } = this;
    const c = this.rim(i);
    const { cx, y, rx, ry, ph, hr, hry, hy } = this.padGeo(b);
    // hàng sau (điện thoại dọc): bục đứng trên đảo cỏ nổi — không lơ lửng giữa trời
    if (this.kidsFloorY && this.padFloor(b) < this.kidsFloorY - rx * 0.3) {
      const iy = y + ph + ry * 0.35;
      const ir = rx * 1.3;
      const ith = ry * 1.1;
      const side = ctx.createLinearGradient(0, iy, 0, iy + ith + ry);
      side.addColorStop(0, "#ff9a3c");
      side.addColorStop(1, "#d95f00");
      ctx.fillStyle = side;
      ctx.beginPath();
      ctx.ellipse(cx, iy + ith, ir, ry * 1.25, 0, 0, Math.PI);
      ctx.lineTo(cx - ir, iy);
      ctx.ellipse(cx, iy, ir, ry * 1.25, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#8be04e";
      ctx.beginPath();
      ctx.ellipse(cx, iy, ir, ry * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.35)";
      ctx.lineWidth = Math.max(2, rx * 0.03);
      ctx.stroke();
    }
    // bóng đổ trên sàn
    ctx.fillStyle = "rgba(40,60,0,.25)";
    ctx.beginPath();
    ctx.ellipse(cx, y + ph + ry * 0.45, rx * 1.15, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    // thân trụ bóng
    const sg = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    sg.addColorStop(0, dark(c, 0.3));
    sg.addColorStop(0.35, light(c, 0.25));
    sg.addColorStop(0.6, c);
    sg.addColorStop(1, dark(c, 0.4));
    ctx.beginPath();
    ctx.moveTo(cx - rx, y);
    ctx.lineTo(cx - rx, y + ph);
    ctx.ellipse(cx, y + ph, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(cx + rx, y);
    ctx.closePath();
    ctx.fillStyle = sg;
    ctx.fill();
    // mặt trên + lòng hố
    ctx.beginPath();
    ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
    const tg = ctx.createLinearGradient(0, y - ry, 0, y + ry);
    tg.addColorStop(0, light(c, 0.55));
    tg.addColorStop(1, light(c, 0.1));
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, hy, hr, hry, 0, 0, Math.PI * 2);
    const hg = ctx.createLinearGradient(0, y - ry, 0, y + ry);
    hg.addColorStop(0, "#2a0a40");
    hg.addColorStop(1, "#5a1f7a");
    ctx.fillStyle = hg;
    ctx.fill();
  }
  private drawPadFront(b: BoxRect, i: number, lift: number, label: string, now: number): void {
    const { ctx } = this;
    const c = this.rim(i);
    const { cx, y, rx, ry, ph, hr, hry, hy } = this.padGeo(b);
    // mép trước miệng hố (che phần dưới lò xo / nhân vật)
    ctx.beginPath();
    ctx.ellipse(cx, hy, hr, hry, 0, 0, Math.PI);
    ctx.ellipse(cx, y, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    const lg = ctx.createLinearGradient(0, y, 0, y + ry);
    lg.addColorStop(0, light(c, 0.3));
    lg.addColorStop(1, c);
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.6)";
    ctx.lineWidth = Math.max(2, rx * 0.04);
    ctx.beginPath();
    ctx.ellipse(cx, y, rx * 0.98, ry * 0.95, 0, Math.PI * 1.05, Math.PI * 1.6);
    ctx.stroke();
    // vòng bóng đèn nhấp nháy quanh thân
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.1 + (k / 6) * 0.8);
      const bx = cx - Math.cos(a) * rx * 0.92;
      const by = y + ph * 0.13 + Math.sin(a) * ry * 0.75;
      const on = (Math.floor(now / 300) + k) % 2;
      ctx.fillStyle = on ? "#fffbd0" : "#ffd23a";
      ctx.beginPath();
      ctx.arc(bx, by, rx * 0.055, 0, Math.PI * 2);
      ctx.fill();
      if (on) {
        ctx.fillStyle = "rgba(255,250,200,.35)";
        ctx.beginPath();
        ctx.arc(bx, by, rx * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // biển tên trắng: tên đối thủ khi bật lên; lúc trống theo cài đặt mặt hộp (? / chữ / logo / trống)
    const showLabel = lift > 0 && !!label;
    const idle = showLabel ? null : resolveIdle(this.theme, i);
    if (idle?.mode === "blank") return;
    const fs = Math.max(12, rx * 0.3);
    const pw = rx * 1.62;
    const phh = fs * 1.55;
    const px = cx - pw / 2;
    const py = y + ph * 0.52;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, phh, fs * 0.45);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = Math.max(2, fs * 0.15);
    ctx.strokeStyle = dark(c, 0.25);
    ctx.stroke();
    if (idle && (idle.mode === "logo" || idle.mode === "image")) {
      const logo = this.img(idle.asset);
      if (logo) {
        const f = fitContain(logo.naturalWidth, logo.naturalHeight, pw - fs * 0.5, phh - fs * 0.3);
        ctx.drawImage(logo, px + fs * 0.25 + f.x, py + fs * 0.15 + f.y, f.w, f.h);
      }
      return;
    }
    const text = showLabel ? label : idle?.mode === "text" && idle.text ? idle.text : "?";
    ctx.save();
    ctx.translate(cx, py + phh / 2);
    if (showLabel) {
      const pop = 0.85 + 0.15 * Math.min(1, lift);
      ctx.scale(pop, pop);
    }
    ctx.fillStyle = "#3b1478";
    fillFitted(ctx, text, pw - fs * 0.6, phh - fs * 0.2, UI_FONT, 900, fs * (text === "?" ? 1.15 : 1));
    ctx.restore();
  }

  private drawBoxBack(b: BoxRect, i: number): void {
    const { ctx } = this;
    const color = this.rim(i);
    const cx = b.x + b.w / 2;
    const my = b.y + b.h * 0.06;
    const rx = b.w * 0.52;
    const ry = b.w * 0.13;
    ctx.fillStyle = shade(color, -0.25);
    ctx.beginPath();
    ctx.ellipse(cx, my, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    const inner = ctx.createLinearGradient(0, my - ry, 0, my + ry);
    inner.addColorStop(0, "#05020d");
    inner.addColorStop(1, "#2a1846");
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.ellipse(cx, my - ry * 0.05, rx * 0.88, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Thân hộp vàng bóng: vành màu có bóng đèn + ngôi sao, khung tên tối viền màu
   * ("?" khi trống, tên đối thủ khi đầu bật ra — lift 0..1 để chữ nảy lên), hoa văn sao ở đáy.
   */
  private drawBoxFront(b: BoxRect, i: number, lift: number, label: string): void {
    const { ctx } = this;
    const color = this.rim(i);
    const body0 = this.theme.box.body;
    const cx = b.x + b.w / 2;
    const top = b.y + b.h * 0.06;
    const bodyH = b.h - b.h * 0.06;
    const rad = b.w * 0.1;

    // thân
    const body = ctx.createLinearGradient(0, top, 0, top + bodyH);
    body.addColorStop(0, shade(body0, 0.45));
    body.addColorStop(0.25, body0);
    body.addColorStop(0.8, shade(body0, -0.12));
    body.addColorStop(1, shade(body0, -0.4));
    ctx.fillStyle = body;
    roundRect(ctx, b.x, top, b.w, bodyH, rad);
    ctx.fill();
    // bóng sáng mép trái + tối mép phải cho có khối
    const side = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
    side.addColorStop(0, "rgba(255,255,255,0.28)");
    side.addColorStop(0.18, "rgba(255,255,255,0)");
    side.addColorStop(0.82, "rgba(0,0,0,0)");
    side.addColorStop(1, "rgba(120,53,15,0.3)");
    ctx.fillStyle = side;
    roundRect(ctx, b.x, top, b.w, bodyH, rad);
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, b.w * 0.012);
    ctx.strokeStyle = shade(body0, -0.55);
    ctx.stroke();

    // vành màu phía trên, rộng hơn thân một chút
    const rimH = b.w * 0.13;
    const rimX = b.x - b.w * 0.025;
    const rimW = b.w * 1.05;
    const rim = ctx.createLinearGradient(0, top, 0, top + rimH);
    rim.addColorStop(0, shade(color, 0.35));
    rim.addColorStop(0.5, color);
    rim.addColorStop(1, shade(color, -0.3));
    ctx.fillStyle = rim;
    roundRect(ctx, rimX, top, rimW, rimH, rimH * 0.45);
    ctx.fill();
    // bóng đèn trên vành
    const bulbs = 6;
    const bulbY = top + rimH * 0.5;
    const bulbR = Math.max(1.8, b.w * 0.022);
    ctx.save();
    if (QUALITY_SPEC[quality()].shadow) {
      ctx.shadowColor = "#fef08a";
      ctx.shadowBlur = Math.min(8, bulbR * 2.5);
    }
    ctx.fillStyle = "#fef9c3";
    for (let k = 0; k < bulbs; k++) {
      const bx = rimX + rimW * (0.09 + (0.82 * k) / (bulbs - 1));
      if (Math.abs(bx - cx) < b.w * 0.12) continue; // chừa chỗ ngôi sao
      ctx.beginPath();
      ctx.arc(bx, bulbY, bulbR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // ngôi sao giữa vành
    this.goldStar(cx, top + rimH * 0.62, b.w * 0.1);

    // khung tên
    const pTop = top + rimH * 1.35;
    const pH = bodyH * 0.5;
    const pX = b.x + b.w * 0.08;
    const pW = b.w * 0.84;
    const pR = b.w * 0.07;
    const bw = Math.max(2.5, b.w * 0.035);
    const border = ctx.createLinearGradient(0, pTop, 0, pTop + pH);
    border.addColorStop(0, shade(color, 0.3));
    border.addColorStop(1, shade(color, -0.25));
    ctx.fillStyle = border;
    roundRect(ctx, pX, pTop, pW, pH, pR);
    ctx.fill();
    // Đang có chú hề → bảng chữ. Trống → mặt hộp theo cài đặt (dấu hỏi / logo / ảnh / chữ / để trống).
    // Hai trạng thái loại trừ nhau trong cùng một lần vẽ: logo và chữ không bao giờ chồng lên nhau.
    const t = this.theme.text;
    const showLabel = lift > 0 && !!label;
    const idle = showLabel ? null : resolveIdle(this.theme, i);
    const inX = pX + bw;
    const inY = pTop + bw;
    const inW = pW - bw * 2;
    const inH = pH - bw * 2;
    const panelBase = showLabel ? t.panel : this.theme.idle.bg;
    const panel = ctx.createLinearGradient(0, pTop, 0, pTop + pH);
    panel.addColorStop(0, shade(panelBase, -0.15));
    panel.addColorStop(1, shade(panelBase, 0.12));
    ctx.fillStyle = panel;
    roundRect(ctx, inX, inY, inW, inH, pR * 0.7);
    ctx.fill();

    const pad = b.w * 0.03;
    const cy = pTop + pH / 2;
    if (idle && (idle.mode === "logo" || idle.mode === "image")) {
      const logo = this.img(idle.asset);
      if (logo) {
        // giữ đúng tỉ lệ, không méo, không cắt, không tràn khỏi bảng
        const f = fitContain(logo.naturalWidth, logo.naturalHeight, inW - pad * 2, inH - pad * 2);
        ctx.save();
        roundRect(ctx, inX, inY, inW, inH, pR * 0.7);
        ctx.clip();
        ctx.drawImage(logo, inX + pad + f.x, inY + pad + f.y, f.w, f.h);
        ctx.restore();
      }
    } else if (idle?.mode !== "blank") {
      // vệt bóng kính trên khung
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      roundRect(ctx, pX + bw * 1.6, pTop + bw * 1.6, pW - bw * 3.2, (pH - bw * 2) * 0.38, pR * 0.5);
      ctx.fill();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = t.color;
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowOffsetY = Math.max(1, b.w * 0.01);
      if (showLabel) {
        const pop = 0.8 + 0.2 * Math.min(1, lift);
        ctx.scale(pop, pop);
        fillFitted(ctx, label, inW - b.w * 0.05, inH - b.w * 0.04, t.font, t.weight, inH * 0.62 * t.scale);
      } else if (idle?.mode === "text" && idle.text) {
        fillFitted(ctx, idle.text, inW - b.w * 0.05, inH - b.w * 0.04, t.font, t.weight, inH * 0.5 * t.scale);
      } else {
        ctx.font = `900 ${Math.round(pH * 0.62)}px ${t.font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", 0, pH * 0.03);
      }
      ctx.restore();
    }

    // hoa văn đáy: hai đường cong + ngôi sao nhỏ
    const oy = top + bodyH * 0.87;
    const ow = b.w * 0.3;
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = Math.max(1.2, b.w * 0.012);
    ctx.lineCap = "round";
    for (const s2 of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s2 * b.w * 0.07, oy);
      ctx.bezierCurveTo(cx + s2 * ow * 0.45, oy + b.w * 0.03, cx + s2 * ow * 0.7, oy - b.w * 0.035, cx + s2 * ow, oy);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    this.goldStar(cx, oy, b.w * 0.045);
  }

  private goldStar(x: number, y: number, r: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    if (QUALITY_SPEC[quality()].shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = Math.min(8, r * 0.35);
      ctx.shadowOffsetY = r * 0.12;
    }
    starPath(ctx, r);
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, "#fef08a");
    g.addColorStop(1, "#eab308");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.strokeStyle = "#b45309";
    ctx.stroke();
    ctx.restore();
  }

  /** Lò xo kim loại (xoắn 3D: nửa sau tối, nửa trước sáng) từ đáy miệng hộp tới (topX, topY) — có thể nghiêng */
  private drawSpring(b: BoxRect, topX: number, topY: number): void {
    const { ctx } = this;
    const cx = b.x + b.w / 2;
    const bottom = b.y + b.h * 0.1;
    if (topY >= bottom) return;
    const dx = topX - cx;
    const dy = topY - bottom;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // Pháp tuyến để các vòng lò xo vuông góc với trục
    const nx = -uy;
    const ny = ux;
    const coils = 6;
    const amp = b.w * 0.16;
    const tilt = b.w * 0.05; // độ dẹt của vòng xoắn
    const thick = Math.max(3, b.w * 0.055);
    const steps = coils * 24;
    const pt = (k: number) => {
      const th = (k / steps) * coils * Math.PI * 2;
      const t = k / steps;
      return {
        x: cx + dx * t + nx * Math.cos(th) * amp + ux * Math.sin(th) * tilt,
        y: bottom + dy * t + ny * Math.cos(th) * amp + uy * Math.sin(th) * tilt,
        front: Math.sin(th) < 0,
      };
    };
    ctx.lineCap = "round";
    for (const front of [false, true]) {
      for (const [color, w] of front
        ? ([["#6b7280", thick], ["#e5e7eb", thick * 0.7], ["#ffffff", thick * 0.25]] as const)
        : ([["#374151", thick * 0.9]] as const)) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        let drawing = false;
        for (let k = 0; k <= steps; k++) {
          const p = pt(k);
          if (p.front === front) {
            if (!drawing) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
            drawing = true;
          } else drawing = false;
        }
        ctx.stroke();
      }
    }
    ctx.lineCap = "butt";
  }

  private drawHead(i: number, cx: number, cy: number, r: number, hp: number, dir: number, angle = 0): void {
    const avatar = this.avatars[i] ?? null;
    const color = this.rim(i);
    const dizzy = hp >= 0;
    const { ctx } = this;
    ctx.save();
    ctx.translate(cx, cy);
    if (angle) ctx.rotate(angle * 0.6);
    if (dizzy) {
      const shake = Math.sin(hp * Math.PI * 6) * (1 - hp) * r * 0.25;
      ctx.translate(shake * dir, 0);
      ctx.rotate(dir * 0.5 * Math.sin(hp * Math.PI));
    }

    if (this.kidsBuddy(i)) {
      // bạn mũm mĩm: thân ≈ vùng trúng đòn (bán kính r), bẹp-nảy khi trúng
      const s = r * 2.4;
      const sq = dizzy ? Math.sin(hp * Math.PI * 3) * 0.7 * (1 - hp) : 0;
      const now = performance.now();
      drawBuddy(ctx, 0, s * 0.5, s, {
        color: PALETTE[(i * 2 + 1) % PALETTE.length],
        squash: sq,
        face: dizzy ? "hit" : "happy",
        hat: (["helmet", "party", "crown", "ears", "guard"] as const)[i % 5],
        hatColor: PALETTE[(i + 3) % PALETTE.length],
        now,
        wave: !dizzy,
        noShadow: true,
        look: Math.sin(now / 500 + i),
      });
      if (dizzy) this.drawDizzyStars(r, -r * 1.45, hp, true);
      ctx.restore();
      return;
    }
    const sp = this.spriteFor(i, r);
    if (sp) {
      if (dizzy) {
        // bẹp rồi nảy lại khi trúng đòn
        const sq = Math.sin(hp * Math.PI * 3) * 0.14 * (1 - hp);
        ctx.scale(1 + sq, 1 - sq);
        this.drawDizzyStars(sp.faceR, -sp.faceR * 1.25, hp, false);
      }
      ctx.drawImage(sp.img, sp.x, sp.y, sp.w, sp.h);
      if (avatar) {
        // dán ảnh đối thủ lên mặt, giữ mũ + tóc của chú hề
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, sp.faceR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatar, -sp.faceR, -sp.faceR, sp.faceR * 2, sp.faceR * 2);
        ctx.restore();
        ctx.lineWidth = Math.max(2, r * 0.05);
        ctx.strokeStyle = "#fff";
        ctx.beginPath();
        ctx.arc(0, 0, sp.faceR, 0, Math.PI * 2);
        ctx.stroke();
        this.drawNose(sp.faceR * 0.8);
      }
      if (dizzy) this.drawDizzyStars(sp.faceR, -sp.faceR * 1.25, hp, true);
      ctx.restore();
      return;
    }

    // Dự phòng khi ảnh chưa tải xong: chú hề vẽ bằng code
    this.drawHair(r, color);

    // mặt
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.closePath();
    if (avatar) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(avatar, -r, -r, r * 2, r * 2);
      ctx.restore();
      ctx.lineWidth = Math.max(3, r * 0.07);
      ctx.strokeStyle = "#fff";
      ctx.stroke();
    } else {
      const skin = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
      skin.addColorStop(0, "#fffaf5");
      skin.addColorStop(0.7, "#fde8d8");
      skin.addColorStop(1, "#f5cdb4");
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.04);
      ctx.strokeStyle = "rgba(120,53,15,0.25)";
      ctx.stroke();
      this.drawClownFace(r, dizzy, color);
    }

    this.drawNose(r);
    this.drawHat(r, color);
    if (dizzy) {
      this.drawDizzyStars(r, -r * 1.3, hp, false);
      this.drawDizzyStars(r, -r * 1.3, hp, true);
    }
    ctx.restore();
  }

  /** Hai búi tóc xoăn hai bên đầu */
  private drawHair(r: number, color: string): void {
    const { ctx } = this;
    const puffs: [number, number, number][] = [
      [0.86, -0.42, 0.26],
      [1.02, -0.12, 0.27],
      [0.95, 0.18, 0.22],
      [0.72, -0.62, 0.2],
    ];
    for (const s of [-1, 1]) {
      for (const [x, y, rr] of puffs) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(s * x * r, y * r, rr * r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.beginPath();
        ctx.arc(s * x * r - rr * r * 0.3, y * r - rr * r * 0.3, rr * r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Mũ chóp nhỏ có quả bông, đội lệch */
  private drawHat(r: number, color: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(r * 0.18, -r * 0.86);
    ctx.rotate(0.22);
    const w = r * 0.62;
    const h = r * 0.78;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(0, -h);
    ctx.lineTo(w / 2, 0);
    ctx.closePath();
    ctx.fill();
    // sọc trắng
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = r * 0.08;
    for (const k of [0.3, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(-w, -h * k + w * 0.3);
      ctx.lineTo(w, -h * k - w * 0.3);
      ctx.stroke();
    }
    ctx.restore();
    // vành mũ
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.58, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    // quả bông
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(0, -h, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawNose(r: number): void {
    const { ctx } = this;
    const g = ctx.createRadialGradient(-r * 0.05, r * 0.06, r * 0.02, 0, r * 0.12, r * 0.17);
    g.addColorStop(0, "#fca5a5");
    g.addColorStop(0.35, "#ef4444");
    g.addColorStop(1, "#b91c1c");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawClownFace(r: number, dizzy: boolean, color: string): void {
    const { ctx } = this;
    const ink = "#1e293b";

    // má hồng
    ctx.fillStyle = "rgba(244,114,182,0.35)";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * r * 0.55, r * 0.2, r * 0.17, r * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of [-1, 1]) {
      const ex = s * r * 0.34;
      const ey = -r * 0.18;
      // vệt hoá trang hình thoi trên mắt, màu theo đối thủ
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(ex, ey - r * 0.36);
      ctx.lineTo(ex + r * 0.07, ey - r * 0.22);
      ctx.lineTo(ex, ey - r * 0.16);
      ctx.lineTo(ex - r * 0.07, ey - r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      if (dizzy) {
        // mắt xoắn ốc
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1.5, r * 0.035);
        ctx.beginPath();
        for (let t = 0; t < Math.PI * 4; t += 0.25) {
          const rr = (t / (Math.PI * 4)) * r * 0.13;
          const px = ex + Math.cos(t) * rr;
          const py = ey + Math.sin(t) * rr;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        // lòng trắng
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1.5, r * 0.03);
        ctx.beginPath();
        ctx.ellipse(ex, ey, r * 0.12, r * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // con ngươi nhìn hơi vào giữa
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(ex - s * r * 0.025, ey + r * 0.02, r * 0.075, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(ex - s * r * 0.045, ey - r * 0.015, r * 0.025, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // miệng
    ctx.lineJoin = "round";
    if (dizzy) {
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.ellipse(0, r * 0.52, r * 0.13, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f472b6";
      ctx.beginPath();
      ctx.ellipse(0, r * 0.6, r * 0.08, r * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // nụ cười rộng: viền môi trắng + miệng đỏ + lưỡi
      const mouth = (scale: number) => {
        ctx.beginPath();
        ctx.moveTo(-r * 0.4 * scale, r * 0.36);
        ctx.quadraticCurveTo(0, r * (0.36 + 0.5 * scale), r * 0.4 * scale, r * 0.36);
        ctx.quadraticCurveTo(0, r * (0.36 + 0.14 * scale), -r * 0.4 * scale, r * 0.36);
        ctx.closePath();
      };
      ctx.fillStyle = "#fff";
      mouth(1.12);
      ctx.fill();
      ctx.fillStyle = "#b91c1c";
      mouth(1);
      ctx.fill();
      ctx.save();
      mouth(1);
      ctx.clip();
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.ellipse(0, r * 0.66, r * 0.16, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Choáng váng: vòng sao vàng xoay quanh phía trên đầu (ngang vành mũ).
   * Vẽ 2 lượt: front=false là nửa vòng phía sau (vẽ trước, nhỏ và mờ hơn), true là nửa phía trước.
   * faceR: bán kính mặt; cy: tâm vòng sao (tính từ tâm mặt, âm = phía trên).
   */
  private drawDizzyStars(faceR: number, cy: number, hp: number, front: boolean): void {
    const { ctx } = this;
    const n = 5;
    const rx = faceR * 1.85;
    const ry = faceR * 0.42;
    const spin = hp * Math.PI * 2 * 1.6;
    const fade = hp > 0.8 ? 1 - (hp - 0.8) / 0.2 : Math.min(1, hp * 8);
    for (let k = 0; k < n; k++) {
      const a = spin + (k * Math.PI * 2) / n;
      const depth = Math.sin(a); // >0: phía trước mặt
      if (depth > 0 !== front) continue;
      const size = faceR * (0.3 + 0.1 * depth);
      ctx.save();
      ctx.globalAlpha = fade * (0.7 + 0.3 * (depth + 1) / 2);
      ctx.translate(Math.cos(a) * rx, cy + depth * ry);
      ctx.rotate(spin * 1.5 + k);
      if (QUALITY_SPEC[quality()].shadow) {
        ctx.shadowColor = "rgba(253,224,71,0.9)";
        ctx.shadowBlur = Math.min(10, size * 0.6);
      }
      starPath(ctx, size);
      ctx.lineWidth = Math.max(2, size * 0.28);
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.restore();
    }
  }

  private drawMarks(now: number, words = true): void {
    const { ctx } = this;
    ctx.save();
    try {
      this.drawMarksInner(now, words);
    } finally {
      // luôn trả độ trong suốt về 1 — nếu rò rỉ, nền khung sau vẽ mờ và các khung chồng lên nhau (bóng ma)
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  private drawMarksInner(now: number, words: boolean): void {
    const { ctx } = this;
    this.marks = this.marks.filter((m) => now - m.t < MARK_MS);
    for (const m of this.marks) {
      const k = (now - m.t) / MARK_MS;
      ctx.globalAlpha = 1 - k;
      if (this.debug && m.fromX !== undefined && m.fromY !== undefined) {
        ctx.strokeStyle = m.hit ? "#22c55e" : "#ff4262";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.fromX, m.fromY);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (m.hit && !words) {
        ctx.globalAlpha = 1;
        continue;
      }
      if (m.hit) {
        if (m.perfect) {
          ctx.fillStyle = "#ffcc29";
          ctx.font = `900 ${Math.round(22 + k * 8)}px ${UI_FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("PERFECT!", m.x, m.y - 70 - k * 40);
        }
        ctx.fillStyle = "#fde047";
        ctx.font = `900 ${Math.round(28 + k * 20)}px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(m.perfect ? "" : "BỐP!", m.x, m.y - k * 30);
        if (m.points) {
          ctx.font = `900 ${Math.round(24 + k * 6)}px ${UI_FONT}`;
          ctx.fillStyle = "#ffffff";
          ctx.fillText(`+${m.points}`, m.x, m.y - 40 - k * 50);
        }
      } else {
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 10 + k * 25, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const fittedCache = new Map<string, { lines: string[]; px: number }>();

/**
 * Viết chữ vào giữa (0,0) cho vừa khung maxW × maxH: thu nhỏ cỡ chữ,
 * tên dài thì ngắt thành 2 dòng ở khoảng trắng. (Có cache để không gọi measureText lặp 60 fps.)
 */
function fillFitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxH: number,
  family = UI_FONT,
  weight: number = 800,
  maxPx = Infinity,
): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const font = (px: number) => `${weight} ${px}px ${family}`;
  const ckey = `${text}|${Math.round(maxW)}|${Math.round(maxH)}|${family}|${weight}|${Number.isFinite(maxPx) ? Math.round(maxPx) : 9999}`;
  let cached = fittedCache.get(ckey);
  if (!cached) {
    if (fittedCache.size > 160) fittedCache.clear();
    const fits = (lines: string[], px: number) => {
      ctx.font = font(px);
      return lines.length * px * 1.15 <= maxH && lines.every((l) => ctx.measureText(l).width <= maxW);
    };
    const words = text.split(/\s+/);
    const options: string[][] = [[text]];
    if (words.length > 1) {
      // cách ngắt 2 dòng cân nhất
      let best: string[] = [];
      let diff = Infinity;
      for (let k = 1; k < words.length; k++) {
        const a = words.slice(0, k).join(" ");
        const b = words.slice(k).join(" ");
        const d = Math.abs(a.length - b.length);
        if (d < diff) [best, diff] = [[a, b], d];
      }
      options.push(best);
    }
    let pick = options[0];
    let px = 8;
    for (const lines of options) {
      let size = Math.floor(Math.min(maxPx, maxH / (lines.length * 1.15)));
      while (size > 8 && !fits(lines, size)) size--;
      if (size > px) [pick, px] = [lines, size];
    }
    cached = { lines: pick, px };
    fittedCache.set(ckey, cached);
  }
  ctx.font = font(cached.px);
  const lh = cached.px * 1.15;
  cached.lines.forEach((l, k) => ctx.fillText(l, 0, (k - (cached.lines.length - 1) / 2) * lh));
}

/** Ngôi sao 5 cánh tâm (0,0), bán kính ngoài r */
function starPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.lineJoin = "round";
}

/** Làm sáng (amt > 0) hoặc tối (amt < 0) một màu hex #rrggbb */
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt)),
  );
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}
