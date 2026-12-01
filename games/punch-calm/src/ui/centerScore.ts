import { t } from "../i18n";
import { defaultScoreUI, type ScoreUI } from "../theme/theme";
import { circleHitsRect, formatScore, scoreAnchor, scoreFontPx, type Rect } from "./scoreLayout";

/**
 * CỤM ĐIỂM GIỮA MÀN HÌNH (Phần 52).
 *
 * Là phần tử HUD độc lập (DOM), không vẽ tạm trên canvas:
 * - chỉ HIỂN THỊ: số điểm do Hud.show() đưa vào, Hud.show() lấy từ ScoreEngine — cùng một nguồn với
 *   điểm góc trên, màn hình kết quả và dữ liệu lưu;
 * - `pointer-events: none` → không bao giờ chặn chuột / chạm / vùng tính điểm;
 * - số được gán ngay lập tức, hiệu ứng chỉ là transform/opacity (chạy trên GPU) nên không thể
 *   làm hiện sai số hay chậm hơn điểm thật;
 * - khi đầu chú hề chạm vào cụm điểm, cụm điểm tự mờ đi để người chơi vẫn nhìn rõ mục tiêu.
 */
export class CenterScore {
  readonly el: HTMLDivElement;
  private readonly num: HTMLElement;
  private readonly label: HTMLElement;
  private cfg: ScoreUI = defaultScoreUI();
  private vw = 0;
  private vh = 0;
  private value = -1;
  private digits = 0;
  private box: Rect | null = null;
  private behind = false;
  private pop: Animation | null = null;
  private gains: HTMLElement[] = [];
  private readonly reduceMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Cạnh trên tối thiểu (px) — giữ cụm điểm dưới thanh HUD / tai thỏ khi đặt cao */
  minTop = 0;
  /**
   * Toạ độ dọc (px) thay cho "chính giữa" khi bố cục có hộp nằm đúng giữa màn hình
   * (điện thoại dọc 3+2: dùng khe giữa hai hàng hộp, để không đè lên chữ trên mặt hộp). null = giữa thật.
   */
  autoY: number | null = null;

  constructor(private readonly container: HTMLElement, opts: { preview?: boolean } = {}) {
    this.label = document.createElement("span");
    this.label.className = "cs-label";
    this.label.textContent = t("score.label");
    this.num = document.createElement("b");
    this.num.className = "cs-num";
    this.num.textContent = "0";
    this.el = document.createElement("div");
    this.el.className = opts.preview ? "cscore force" : "cscore";
    this.el.setAttribute("role", "status");
    this.el.setAttribute("aria-label", t("hud.score"));
    this.el.append(this.label, this.num);
    container.append(this.el);
  }

  relabel(): void {
    this.label.textContent = t("score.label");
    this.el.setAttribute("aria-label", t("hud.score"));
    this.box = null;
  }

  /** Cỡ chữ số điểm hiện tại (px) */
  get fontPx(): number {
    return parseFloat(this.el.style.getPropertyValue("--cs-px")) || 60;
  }

  get measured(): boolean {
    return this.box !== null;
  }

  get score(): number {
    return Math.max(0, this.value);
  }

  configure(cfg: ScoreUI, w = this.vw, h = this.vh): void {
    this.cfg = cfg;
    this.resize(w, h);
  }

  resize(w: number, h: number): void {
    this.vw = w;
    this.vh = h;
    const c = this.cfg;
    const st = this.el.style;
    const a = scoreAnchor(c);
    st.setProperty("--cs-px", `${scoreFontPx(w, h, c)}px`);
    st.setProperty("--cs-color", c.color);
    st.setProperty("--cs-stroke", c.stroke);
    st.setProperty("--cs-weight", String(c.weight));
    st.setProperty("--cs-glow", String(c.glow));
    st.setProperty("--cs-bg", rgba(c.bg, c.mode === "solid" ? 0.92 : c.mode === "glow" ? 0 : c.bgOpacity));
    st.left = `${a.x * 100}%`;
    // điện thoại dọc (hộp 3+2): vào khe giữa hai hàng hộp như trước — không che hộp hàng trên
    const portraitGap = (c.position === "center" || c.position === "stage") && this.autoY !== null;
    st.top = portraitGap ? `${this.autoY}px` : `${a.y * 100}%`;
    // "stage": neo MÉP TRÊN (không phải tâm) để bảng luôn nằm dưới tiêu đề dù cỡ chữ thay đổi
    this.el.dataset.anchor = c.position === "stage" && !portraitGap ? "top" : "center";
    this.el.dataset.mode = c.mode;
    this.el.dataset.shadow = String(c.shadow);
    this.label.hidden = !c.showLabel;
    this.el.hidden = !c.enabled;
    this.box = null;
  }

  /** Cập nhật số điểm. `animate=false` khi đặt lại về 0 đầu ván. */
  set(score: number, animate = true): void {
    if (score === this.value) return;
    const gained = this.value >= 0 ? score - this.value : 0;
    this.value = score;
    const text = formatScore(score);
    this.num.textContent = text; // số đúng ngay lập tức, trước mọi hiệu ứng
    if (text.length !== this.digits) {
      this.digits = text.length;
      this.box = null; // bề ngang đổi → đo lại vùng che
    }
    if (!animate || gained <= 0 || !this.cfg.enabled || this.reduceMotion) return;
    if (this.cfg.anim === "pop" && typeof this.num.animate === "function") {
      this.pop?.cancel();
      this.pop = this.num.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.14)", offset: 0.35 }, { transform: "scale(1)" }],
        { duration: 200, easing: "ease-out" },
      );
    }
    if (this.cfg.showGain) this.flyGain(gained);
  }

  private flyGain(n: number): void {
    // tối đa 3 nhãn cùng lúc — không tích tụ phần tử khi đấm liên tục
    while (this.gains.length >= 3) this.gains.shift()?.remove();
    const g = document.createElement("span");
    g.className = "cs-gain";
    g.textContent = `+${n}`;
    this.el.append(g);
    this.gains.push(g);
    const done = () => {
      g.remove();
      this.gains = this.gains.filter((x) => x !== g);
    };
    if (typeof g.animate !== "function") {
      setTimeout(done, 700);
      return;
    }
    g.animate(
      [
        { transform: "translate(0, 0.2em) scale(0.8)", opacity: 0 },
        { transform: "translate(0, 0) scale(1)", opacity: 1, offset: 0.2 },
        { transform: "translate(0, -0.9em) scale(1)", opacity: 0 },
      ],
      { duration: 700, easing: "ease-out" },
    ).onfinish = done;
  }

  /** Vùng cụm điểm trong toạ độ của container (px, không tính phóng to của khung xem trước) */
  rect(): Rect | null {
    if (!this.cfg.enabled || this.el.hidden) return null;
    if (this.box) return this.box;
    const r = this.el.getBoundingClientRect();
    if (!r.width) return null; // đang ẩn (ngoài ván chơi)
    const cr = this.container.getBoundingClientRect();
    const k = this.container.offsetWidth ? cr.width / this.container.offsetWidth : 1;
    let box = { x: (r.left - cr.left) / k, y: (r.top - cr.top) / k, w: r.width / k, h: r.height / k };
    if (this.minTop > 0 && box.y < this.minTop) {
      // quá sát mép trên (vị trí tuỳ chỉnh / màn hình thấp) → hạ xuống dưới thanh HUD
      this.el.style.top = `${this.minTop + box.h / 2}px`;
      box = { ...box, y: this.minTop };
    }
    this.box = box;
    return box;
  }

  /** Gọi mỗi khung hình với đầu các chú hề đang hiện: đầu chạm cụm điểm → cụm điểm mờ đi */
  avoid(heads: readonly { cx: number; cy: number; r: number }[]): void {
    const rc = this.rect();
    let hit = false;
    if (rc) for (const h of heads) if (circleHitsRect(h.cx, h.cy, h.r, rc)) { hit = true; break; }
    if (hit !== this.behind) {
      this.behind = hit;
      this.el.classList.toggle("cs-behind", hit);
    }
  }
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
