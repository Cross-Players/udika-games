/**
 * CHẾ ĐỘ CHỜ SỰ KIỆN (Attract Mode) — TÙY CHỌN, MẶC ĐỊNH TẮT (Cài đặt → "Chế độ chờ sự kiện").
 * Khi màn chọn trò đứng yên quá N giây: trình chiếu giới thiệu 7 trò (hình minh hoạ vẽ sẵn), tên / logo chương trình,
 * lời mời trải nghiệm, bảng thành tích (chỉ khi được bật). Thoát NGAY khi chạm / bấm phím / di chuột.
 * KHÔNG bật camera, KHÔNG phát âm thanh, không đụng vào vòng chơi. Chỉ một setInterval 6 s khi đang hiện.
 */
import { drawCardArt } from "./cardArt";
import { KIDS } from "./style";
import { lang } from "../i18n";
import type { GameModeKey } from "../challenge/schema";

const KEY = "punchcalm.attract";
export interface AttractCfg {
  on: boolean;
  idleS: number;
  board: boolean;
}
export function loadAttract(): AttractCfg {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<AttractCfg> | null;
    return { on: v?.on === true, idleS: Math.min(600, Math.max(20, Number(v?.idleS) || 60)), board: v?.board === true };
  } catch {
    return { on: false, idleS: 60, board: false };
  }
}
export function saveAttract(c: AttractCfg): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* bỏ qua */
  }
}

export interface AttractHooks {
  /** đang ở màn chọn trò, không có hộp thoại / ván chơi nào */
  idleScreen(): boolean;
  /** top điểm để hiện (chỉ gọi khi cfg.board) */
  topScores(): Promise<{ name: string; score: number }[]>;
}

export class Attract {
  private root: HTMLDivElement;
  private last = Date.now();
  private showing = false;
  private slide = 0;
  private timer = 0;
  private cards: { mode: GameModeKey; title: string; desc: string }[] = [];
  private board: { name: string; score: number }[] = [];

  constructor(private readonly hk: AttractHooks) {
    this.root = document.createElement("div");
    this.root.className = "attract";
    this.root.hidden = true;
    this.root.setAttribute("role", "button");
    this.root.setAttribute("aria-label", lang() === "en" ? "Tap to play" : "Chạm để chơi");
    document.body.append(this.root);
    const wake = (e: Event) => {
      this.last = Date.now();
      if (!this.showing) return;
      // giữ lớp phủ thêm một nhịp để cú chạm đánh thức KHÔNG lọt xuống bấm nhầm nút bên dưới
      if (e.type === "keydown") this.hide();
      else window.setTimeout(() => this.hide(), 320);
    };
    this.root.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    for (const ev of ["pointerdown", "keydown", "touchstart", "wheel"]) window.addEventListener(ev, wake, { capture: true, passive: true });
    window.addEventListener("pointermove", () => (this.last = Date.now()), { passive: true });
    window.setInterval(() => this.check(), 2000);
  }

  private check(): void {
    const cfg = loadAttract();
    if (!cfg.on || this.showing) return;
    if (!this.hk.idleScreen()) {
      this.last = Date.now();
      return;
    }
    if (Date.now() - this.last >= cfg.idleS * 1000) void this.show(cfg);
  }

  async show(cfg = loadAttract()): Promise<void> {
    this.cards = Array.from(document.querySelectorAll<HTMLElement>(".choose-card")).map((el) => ({
      mode: el.dataset.mode as GameModeKey,
      title: el.querySelector("h3")?.textContent ?? "",
      desc: el.querySelector(".choose-body p")?.textContent ?? "",
    }));
    if (!this.cards.length) return;
    this.board = cfg.board ? await this.hk.topScores().catch(() => []) : [];
    this.showing = true;
    this.slide = 0;
    this.root.hidden = false;
    document.body.classList.add("attract-on");
    this.render();
    this.timer = window.setInterval(() => {
      this.slide++;
      this.render();
    }, 6000);
  }

  hide(): void {
    this.showing = false;
    clearInterval(this.timer);
    this.root.hidden = true;
    this.root.replaceChildren();
    document.body.classList.remove("attract-on");
  }

  private render(): void {
    const en = lang() === "en";
    const n = this.cards.length + (this.board.length ? 1 : 0);
    const i = this.slide % n;
    const title = document.getElementById("home-title")?.textContent ?? "PUNCH CALM";
    const logo = document.getElementById("home-logo") as HTMLImageElement | null;
    const head = document.createElement("header");
    head.className = "at-head";
    if (logo && !logo.hidden && logo.src) {
      const im = document.createElement("img");
      im.src = logo.src;
      im.alt = "";
      head.append(im);
    }
    const h1 = document.createElement("h1");
    h1.textContent = title;
    head.append(h1);
    const stage = document.createElement("div");
    stage.className = "at-slide";
    if (i < this.cards.length) {
      const c = this.cards[i];
      const cv = document.createElement("canvas");
      cv.width = 960;
      cv.height = 600;
      cv.className = "at-art";
      try {
        drawCardArt(cv, c.mode, KIDS, null);
      } catch {
        /* minh hoạ lỗi → chỉ hiện chữ */
      }
      const no = document.createElement("span");
      no.className = "at-no";
      no.textContent = `${String(i + 1).padStart(2, "0")} / ${String(this.cards.length).padStart(2, "0")}`;
      const t = document.createElement("h2");
      t.textContent = c.title;
      const p = document.createElement("p");
      p.textContent = c.desc;
      stage.append(cv, no, t, p);
    } else {
      const t = document.createElement("h2");
      t.textContent = en ? "TOP FIGHTERS" : "BẢNG THÀNH TÍCH";
      const ol = document.createElement("ol");
      ol.className = "at-board";
      for (const r of this.board.slice(0, 5)) {
        const li = document.createElement("li");
        const b = document.createElement("b");
        b.textContent = r.name || "—";
        const s = document.createElement("span");
        s.textContent = r.score.toLocaleString(en ? "en-US" : "vi-VN");
        li.append(b, s);
        ol.append(li);
      }
      stage.append(t, ol);
    }
    const cta = document.createElement("p");
    cta.className = "at-cta";
    cta.textContent = en ? "👊 TAP ANYWHERE TO PLAY" : "👊 CHẠM VÀO MÀN HÌNH ĐỂ CHƠI";
    const dots = document.createElement("div");
    dots.className = "at-dots";
    for (let k = 0; k < n; k++) {
      const d = document.createElement("i");
      if (k === i) d.className = "on";
      dots.append(d);
    }
    this.root.replaceChildren(head, stage, cta, dots);
  }
}
