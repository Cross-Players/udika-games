import type { ComboFx as FxKind, ComboTier } from "../engine/combo";
import { formatScore, type Rect } from "./scoreLayout";
import { pickComboSpot } from "./comboPlacement";

/**
 * THÔNG BÁO COMBO (Phần 53.4–53.6).
 * - Một phần tử DOM dựng sẵn, dùng lại cho mọi mốc: không tạo hàng đợi, không tích luỹ particle.
 *   Mốc mới đến khi mốc cũ còn hiện → thay ngay (mốc mới luôn là mốc cao hơn trong cùng chuỗi).
 * - Chỉ transform/opacity (GPU), không thêm game loop, không chặn chuột/chạm.
 * - Chữ/biểu tượng là CSS + SVG nội tuyến có sẵn trong mã — không tải ảnh qua mạng.
 * - Vị trí: ưu tiên ngay trên điểm tổng; chọn chỗ ít che hộp / mặt chú hề / điểm / đồng hồ nhất.
 */

const STAR = `<svg viewBox="0 0 24 24"><path d="M12 1.8l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.6 5.7 21.2l1.5-7.1L1.8 9.2 9 8.4z" fill="#ffd84a" stroke="#7a3d00" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const BOLT = `<svg viewBox="0 0 24 40"><path d="M15 1L2 23h8l-3 16 15-24h-8l4-14z" fill="#ffe14a" stroke="#ff7a00" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const CROWN = `<svg viewBox="0 0 48 32"><path d="M3 10l10 8 11-15 11 15 10-8-4 20H7z" fill="#ffcc29" stroke="#8a4b00" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="4" r="3" fill="#ff4262"/><circle cx="3" cy="10" r="2.5" fill="#20b9f0"/><circle cx="45" cy="10" r="2.5" fill="#20b9f0"/></svg>`;
const FLAME = `<svg viewBox="0 0 64 80"><path d="M32 2c4 16 22 22 22 44a22 22 0 01-44 0c0-10 6-16 10-22 2 8 6 10 8 10-4-14 2-24 4-32z" fill="#ff5a1f"/><path d="M32 30c3 10 12 13 12 26a12 12 0 01-24 0c0-8 6-12 8-18 1 4 3 5 4 5-2-6 0-10 0-13z" fill="#ffd84a"/></svg>`;
const GIFT = `<svg viewBox="0 0 32 32"><rect x="4" y="12" width="24" height="17" rx="2" fill="#ffcc29" stroke="#8a4b00" stroke-width="1.5"/><rect x="2" y="8" width="28" height="6" rx="2" fill="#ff4262"/><rect x="14" y="8" width="4" height="21" fill="#ff4262"/><path d="M16 8c-4-6-10-4-7 0M16 8c4-6 10-4 7 0" fill="none" stroke="#ff4262" stroke-width="2"/></svg>`;

/** Trang trí theo từng kiểu — chỉ là chuỗi SVG hằng trong mã, không chứa dữ liệu người dùng */
const DECO: Record<FxKind, string> = {
  stars: `<i class="d st l">${STAR}</i><i class="d st r">${STAR}</i><i class="d crown sm">${CROWN}</i>`,
  lightning: `<i class="d bolt l">${BOLT}</i><i class="d bolt r">${BOLT}</i>`,
  super: `<i class="d st l">${STAR}</i><i class="d st r">${STAR}</i><i class="d crown">${CROWN}</i><i class="d gift">${GIFT}</i>`,
  speed: `<i class="d speed"></i>`,
  fire: `<i class="d flame">${FLAME}</i>`,
  crown: `<i class="d rays"></i><i class="d crown big">${CROWN}</i><i class="d st l">${STAR}</i><i class="d st r">${STAR}</i>`,
};
const CONFETTI_FX: FxKind[] = ["super", "fire", "crown"];

export class ComboFx {
  readonly el: HTMLDivElement;
  private readonly chip: HTMLElement;
  private readonly title: HTMLElement;
  private readonly cheer: HTMLElement;
  private readonly ribbon: HTMLElement;
  private readonly deco: HTMLElement;
  private readonly confetti: HTMLElement;
  private anim: Animation | null = null;
  private timer = 0;
  private rect: Rect | null = null;
  private behind = false;
  private readonly reduceMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(container: HTMLElement) {
    const mk = (tag: string, cls: string) => {
      const e = document.createElement(tag);
      e.className = cls;
      return e;
    };
    this.el = mk("div", "cfx") as HTMLDivElement;
    this.el.setAttribute("aria-live", "polite");
    this.el.hidden = true;
    this.deco = mk("div", "cfx-deco");
    this.confetti = mk("div", "cfx-confetti");
    // 12 mảnh pháo giấy cố định, dùng lại mỗi lần — không sinh thêm
    for (let i = 0; i < 12; i++) {
      const c = mk("i", "");
      c.style.setProperty("--i", String(i));
      this.confetti.append(c);
    }
    this.chip = mk("span", "cfx-chip");
    this.title = mk("b", "cfx-title");
    this.cheer = mk("span", "cfx-cheer");
    this.ribbon = mk("span", "cfx-ribbon");
    this.el.append(this.confetti, this.deco, this.chip, this.title, this.cheer, this.ribbon);
    container.append(this.el);
  }

  /**
   * Hiện mốc vừa đạt. `fontPx`: cỡ số điểm giữa màn hình (thông báo co giãn theo).
   * `place`: khung màn hình + vật cản để chọn chỗ.
   */
  show(
    tier: ComboTier,
    combo: number,
    bonus: number,
    o: { displayMs: number; simple: boolean; fontPx: number; vw: number; vh: number; score: Rect | null; obstacles: Rect[]; minTop: number },
  ): void {
    this.anim?.cancel();
    clearTimeout(this.timer);
    const el = this.el;
    el.dataset.fx = tier.fx;
    el.dataset.simple = String(o.simple);
    el.style.setProperty("--cfx-color", tier.color);
    el.style.setProperty("--cfx-px", `${Math.round(Math.max(22, Math.min(o.fontPx * 0.45, o.vw * 0.085, 110)))}px`);
    this.chip.textContent = `COMBO ${combo}`;
    this.title.textContent = tier.title;
    this.cheer.textContent = tier.cheer;
    this.cheer.hidden = !tier.cheer;
    this.ribbon.textContent = bonus > 0 ? `+${formatScore(bonus)} ĐIỂM THƯỞNG` : "";
    this.ribbon.hidden = bonus <= 0;
    this.deco.innerHTML = o.simple ? "" : DECO[tier.fx];
    this.confetti.hidden = o.simple || !CONFETTI_FX.includes(tier.fx);
    // đo kích thước thật rồi chọn chỗ (chỉ lúc đạt mốc, không phải mỗi khung hình)
    el.style.opacity = "0";
    el.hidden = false;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const spot = pickComboSpot({ w, h }, o.vw, o.vh, o.minTop, o.score, o.obstacles);
    el.style.left = `${spot.x}px`;
    el.style.top = `${spot.y}px`;
    this.rect = { x: spot.x - w / 2, y: spot.y - h / 2, w, h };
    el.style.opacity = "";
    const dur = o.displayMs;
    if (typeof el.animate === "function" && !this.reduceMotion) {
      const tilt = o.simple ? 0 : -3;
      const kf: Keyframe[] = o.simple
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
        : [
            { opacity: 0, transform: `translate(-50%, -50%) scale(.35) rotate(${tilt * 2}deg)` },
            { opacity: 1, transform: `translate(-50%, -50%) scale(1.12) rotate(${tilt}deg)`, offset: 0.14 },
            { opacity: 1, transform: `translate(-50%, -50%) scale(1) rotate(${tilt}deg)`, offset: 0.24 },
            { opacity: 1, transform: `translate(-50%, -50%) scale(1) rotate(${tilt}deg)`, offset: 0.8 },
            { opacity: 0, transform: `translate(-50%, -60%) scale(1.04) rotate(${tilt}deg)` },
          ];
      this.anim = el.animate(kf, { duration: dur, easing: "ease-out", fill: "forwards" });
      this.anim.onfinish = () => this.hide();
    } else {
      this.timer = window.setTimeout(() => this.hide(), dur);
    }
  }

  hide(): void {
    this.anim?.cancel();
    this.anim = null;
    clearTimeout(this.timer);
    this.el.hidden = true;
    this.rect = null;
    if (this.behind) {
      this.behind = false;
      this.el.classList.remove("cs-behind");
    }
  }

  get visible(): boolean {
    return !this.el.hidden;
  }

  /** Như điểm giữa: đầu chú hề chạm vào thông báo → thông báo mờ đi */
  avoid(hit: (r: Rect) => boolean): void {
    if (!this.rect) return;
    const b = hit(this.rect);
    if (b !== this.behind) {
      this.behind = b;
      this.el.classList.toggle("cs-behind", b);
    }
  }
}
