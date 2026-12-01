import { t } from "../i18n";
import type { RoundStats } from "../engine/score";
import { CenterScore } from "./centerScore";
import { circleHitsRect, formatScore, scoreFontPx, type Rect } from "./scoreLayout";
import { ComboFx } from "./comboFx";
import type { ComboRules, ComboTier } from "../engine/combo";

const $ = (id: string) => document.getElementById(id)!;

/**
 * Thanh điểm/thời gian trên cùng. Chỉ HIỂN THỊ — điểm, combo lấy từ ScoreEngine (một nguồn duy nhất),
 * nên HUD, màn hình kết quả và dữ liệu lưu luôn khớp nhau.
 */
export class Hud {
  private shownSec = -1;
  score = 0;
  /** Điểm lớn giữa màn hình (Phần 52) — cùng nhận số từ show() như điểm góc trên */
  readonly center: CenterScore;

  /** Thông báo mốc combo (Phần 53) */
  readonly combo: ComboFx;
  private obstacles: Rect[] = [];
  private vw = 0;
  private vh = 0;

  constructor(private readonly layer: HTMLElement = $("hud-layer")) {
    this.center = new CenterScore(layer);
    this.combo = new ComboFx(layer);
  }

  /**
   * Bố cục hộp vừa đổi (đổi cỡ màn hình / giao diện). Điện thoại dọc 3+2: "chính giữa" của điểm
   * dời vào khe giữa hai hàng hộp — đúng tâm màn hình rơi vào giữa hàng hộp trên, che chữ trên mặt hộp.
   */
  setLayout(boxes: Rect[], obstacles: Rect[], kind: string): void {
    this.obstacles = obstacles;
    this.vw = this.layer.clientWidth || window.innerWidth;
    this.vh = this.layer.clientHeight || window.innerHeight;
    let autoY: number | null = null;
    if (kind === "portrait" && boxes.length > 1) {
      const top = Math.min(...boxes.map((b) => b.y));
      const row1 = boxes.filter((b) => b.y < top + 4);
      const row2 = boxes.filter((b) => b.y >= top + 4);
      if (row2.length) autoY = (Math.max(...row1.map((b) => b.y + b.h)) + Math.min(...row2.map((b) => b.y))) / 2;
    }
    this.center.autoY = autoY;
    this.center.resize(this.vw, this.vh);
  }

  /** Mỗi khung hình khi đang chơi: điểm giữa + thông báo combo tự mờ khi đầu chú hề chạm vào */
  avoidTargets(heads: readonly { cx: number; cy: number; r: number }[]): void {
    if (!this.center.measured) this.center.minTop = this.hudBottom();
    this.center.avoid(heads);
    if (this.combo.visible) this.combo.avoid((r) => heads.some((h) => circleHitsRect(h.cx, h.cy, h.r, r)));
  }

  private hudBottom(): number {
    const r = $("hud").getBoundingClientRect();
    const b = r.height ? r.bottom + 6 : 8;
    // câu trích dẫn đặt ngay dưới thanh HUD (trước đây đè lên HUD trên điện thoại dọc)
    if (r.height) document.documentElement.style.setProperty("--hud-bottom", `${Math.round(b)}px`);
    return b;
  }

  /** Hiện mốc combo — gọi ngay trong lúc xử lý cú đấm, sau khi điểm đã cập nhật */
  showCombo(tier: ComboTier, combo: number, bonus: number, rules: ComboRules): void {
    const vw = this.layer.clientWidth || window.innerWidth;
    const vh = this.layer.clientHeight || window.innerHeight;
    const score = this.center.rect();
    const fontPx = score ? this.center.fontPx : scoreFontPx(vw, vh, { mode: "large", size: 1 });
    this.combo.show(tier, combo, bonus, {
      displayMs: rules.displayMs,
      simple: rules.fxLevel === "simple",
      fontPx,
      vw,
      vh,
      score,
      obstacles: this.obstacles,
      minTop: this.hudBottom(),
    });
  }

  /** Hết ván / tạm dừng: tắt ngay thông báo combo */
  clearCombo(): void {
    this.combo.hide();
  }

  /** Hiện thời gian còn lại; đỏ nhấp nháy khi còn ≤10 giây */
  setTime(remainingMs: number): void {
    const sec = Math.max(0, Math.ceil(remainingMs / 1000));
    if (sec === this.shownSec) return;
    this.shownSec = sec;
    const el = $("timer");
    el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    el.classList.toggle("urgent", sec <= 10);
  }

  /** Thanh tiến trình cấp độ: các đoạn theo độ dài thật của từng cấp, đoạn hiện tại sáng lên */
  setLevel(index: number, starts: number[], durationMs: number, names: string[]): void {
    const bar = document.getElementById("level-bar");
    if (!bar) return;
    if (bar.childElementCount !== starts.length) {
      bar.replaceChildren(
        ...starts.map((st, i) => {
          const seg = document.createElement("span");
          seg.style.flexGrow = String(Math.max(1, (starts[i + 1] ?? durationMs) - st));
          seg.title = names[i] ?? "";
          return seg;
        }),
      );
    }
    [...bar.children].forEach((c, i) => {
      c.classList.toggle("done", i < index);
      c.classList.toggle("on", i === index);
    });
    this.lastLevel = { index, names };
    const label = document.getElementById("level-name");
    if (label) label.textContent = index >= 0 ? t("hud.level", { n: index + 1, name: names[index] ?? "" }) : "";
  }

  private lastLevel: { index: number; names: string[] } | null = null;
  /** Đổi ngôn ngữ: vẽ lại nhãn (không đổi số / trạng thái ván) */
  relabel(): void {
    this.center.relabel();
    const l = this.lastLevel;
    const label = document.getElementById("level-name");
    if (l && label) label.textContent = l.index >= 0 ? t("hud.level", { n: l.index + 1, name: l.names[l.index] ?? "" }) : "";
  }

  show(s: RoundStats, best: number): void {
    // một lần gọi cập nhật CẢ điểm góc trên và điểm giữa từ cùng một số → không thể lệch nhau
    this.score = s.score;
    $("score").textContent = formatScore(s.score);
    this.center.set(s.score, s.score > 0);
    $("combo").textContent = s.combo > 1 ? `x${s.combo}` : "0";
    $("best").textContent = formatScore(Math.max(best, s.score));
  }
}
