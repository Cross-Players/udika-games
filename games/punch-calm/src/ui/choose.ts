import { drawCardArt } from "./cardArt";
import { KIDS } from "./style";
import { assetUrl } from "../baseUrl";
import { lang, t, type I18nKey } from "../i18n";
import { MODE_INFO, enabledModes, localizeChallenge, type EventModeSlot, type GameModeKey } from "../challenge/schema";

/**
 * CHOOSE YOUR CHALLENGE — màn hình người chơi chọn chế độ.
 * Tên, tên thử thách, mô tả, thời gian LẤY TỪ snapshot thử thách của sự kiện (không viết cứng).
 * Chế độ tắt trong sự kiện → không hiện. Chỉ một chế độ → không hiện màn hình chọn (vào thẳng).
 * Minh hoạ vẽ MỘT lần vào canvas tĩnh khi dựng thẻ (không chạy animation JS) → không ảnh hưởng FPS gameplay.
 */
export interface ChoiceCard {
  slot: EventModeSlot;
  name: string;
  title: string;
  desc: string;
  durationS: number;
  image: string | null;
  color: string;
}

const ART: Record<GameModeKey, { bg: string; art: string }> = {
  clown: { bg: "linear-gradient(135deg,#f59e0b,#ef4444)", art: "🤡" },
  bag: { bg: "linear-gradient(135deg,#16a34a,#065f46)", art: "🥊" },
  rush: { bg: "linear-gradient(135deg,#06b6d4,#1d4ed8)", art: "🎯" },
  smash: { bg: "linear-gradient(135deg,#f97316,#7c2d12)", art: "🧱" },
  boss: { bg: "linear-gradient(135deg,#7c3aed,#1e1b4b)", art: "👾" },
  hunt: { bg: "linear-gradient(135deg,#eab308,#a16207)", art: "💰" },
  dodge: { bg: "linear-gradient(135deg,#ff5f8f,#7b2ff7)", art: "🥊" },
};

export function cardsFor(slots: EventModeSlot[], clownName: string, clownDuration: number): ChoiceCard[] {
  return enabledModes(slots).map((slot) => {
    const c = slot.snapshot;
    if (slot.mode === "clown" || !c)
      return { slot, name: MODE_INFO.clown.name, title: clownName, desc: t("modeDesc.clown"), durationS: clownDuration, image: null, color: "#ef4444" };
    const lc = localizeChallenge(c, lang());
    return { slot, name: lc.displayName || MODE_INFO[c.mode].name, title: lc.title, desc: lc.description || t(`modeDesc.${c.mode}` as I18nKey), durationS: c.durationS, image: c.branding.cardImage, color: c.branding.primary };
  });
}

let clownImg: HTMLImageElement | null = null;
if (typeof Image !== "undefined") {
  clownImg = new Image();
  clownImg.src = assetUrl("img/clowns/clown-1.webp");
}

export class ChoosePanel {
  readonly root: HTMLElement;
  selected: EventModeSlot | null = null;
  onPlay?: (slot: EventModeSlot, input: "camera" | "touch") => void;
  onSelect?: (slot: EventModeSlot) => void;

  constructor(parent: HTMLElement, before: Element | null) {
    this.root = document.createElement("section");
    this.root.className = "choose";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", t("choose.aria"));
    parent.insertBefore(this.root, before);
  }

  render(cards: ChoiceCard[], heading: string, imageSrc: (id: string) => string | null): void {
    this.root.replaceChildren();
    // một chế độ → không cần chọn
    this.root.hidden = cards.length < 2;
    if (!cards.length) return;
    if (!this.selected || !cards.some((c) => c.slot.mode === this.selected!.mode)) this.selected = cards[0].slot;
    if (cards.length < 2) return;
    const h = document.createElement("h2");
    h.className = "choose-title";
    h.textContent = heading || t("choose.title");
    const grid = document.createElement("div");
    grid.className = "choose-grid";
    cards.forEach((card, i) => {
      const el = document.createElement("article");
      el.className = "choose-card";
      el.style.setProperty("--card-color", card.color);
      el.style.animationDelay = `${i * 60}ms`;
      el.dataset.mode = card.slot.mode;
      if (card.slot.mode === this.selected?.mode) el.classList.add("on");
      const art = document.createElement("div");
      art.className = "choose-art";
      const src = card.image ? imageSrc(card.image) : null;
      if (src) art.style.backgroundImage = `url("${src}")`;
      else {
        // minh hoạ 3D vẽ bằng code theo phong cách đang dùng (thay emoji)
        art.style.background = ART[card.slot.mode].bg;
        const cv = document.createElement("canvas");
        cv.width = 480;
        cv.height = 300;
        cv.className = "choose-canvas";
        art.append(cv);
        const paint = () => drawCardArt(cv, card.slot.mode, KIDS, clownImg);
        try {
          paint();
          if (card.slot.mode === "clown" && clownImg && !clownImg.complete) clownImg.addEventListener("load", paint, { once: true });
        } catch {
          art.textContent = ART[card.slot.mode].art;
        }
      }
      const no = document.createElement("span");
      no.className = "choose-no";
      no.textContent = String(i + 1).padStart(2, "0");
      art.append(no);
      const body = document.createElement("div");
      body.className = "choose-body";
      const name = document.createElement("small");
      name.textContent = card.name;
      const title = document.createElement("h3");
      title.textContent = card.title;
      const desc = document.createElement("p");
      desc.textContent = card.desc;
      const meta = document.createElement("span");
      meta.className = "choose-meta";
      meta.textContent = t("choose.duration", { n: card.durationS });
      const play = document.createElement("button");
      play.type = "button";
      play.className = "btn3d btn-gold choose-play";
      const ps = document.createElement("span");
      ps.textContent = t("choose.play");
      play.append(ps);
      play.onclick = (e) => {
        e.stopPropagation();
        this.pick(card.slot);
        this.onPlay?.(card.slot, "camera");
      };
      const touch = document.createElement("button");
      touch.type = "button";
      touch.className = "choose-touch";
      touch.textContent = t("choose.touch");
      touch.onclick = (e) => {
        e.stopPropagation();
        this.pick(card.slot);
        this.onPlay?.(card.slot, "touch");
      };
      // chân thẻ cố định ở đáy: [⏱ thời lượng] [CHƠI NGAY] — mọi nút cùng một hàng ngang trên mọi thẻ
      const foot = document.createElement("div");
      foot.className = "choose-foot";
      foot.append(meta, play);
      body.append(name, title, desc, foot, touch);
      el.append(art, body);
      el.onclick = () => this.pick(card.slot);
      grid.append(el);
    });
    this.root.append(h, grid);
  }

  pick(slot: EventModeSlot): void {
    this.selected = slot;
    this.root.querySelectorAll<HTMLElement>(".choose-card").forEach((c) => c.classList.toggle("on", c.dataset.mode === slot.mode));
    this.onSelect?.(slot);
  }
}
