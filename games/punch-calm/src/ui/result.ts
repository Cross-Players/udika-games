import { fmtNum, t } from "../i18n";
import type { ComboRules } from "../engine/combo";
import type { RoundResult } from "../game/Game";
import { accuracy, median } from "../engine/score";
import type { AwardResult } from "../engine/rules";
import { Fireworks } from "./fireworks";
import { medalSvg } from "./medal";
import { renderShareTargets, resultShareText, SITE_URL } from "./share";

const $ = (id: string) => document.getElementById(id)!;

export interface ResultContext {
  eventName: string;
  logoSrc: string | null;
  playerName?: string;
  /** null = đã lưu; chuỗi = lỗi lưu (vẫn hiện kết quả nhưng báo rõ chưa lưu) */
  saveError: string | null;
  /** Xem trước trong Theme Studio — không lưu, không pháo hoa dài */
  preview?: boolean;
  /** Thể lệ combo của ván — để hiện tên các mốc đã đạt */
  combo?: ComboRules;
  /** Chế độ mới: lời thắng / kết thúc của thử thách, đơn vị tiền thưởng, thứ hạng trong sự kiện */
  modeText?: { title: string; win: string; end: string; unit: string };
  rank?: { score: { rank: number; total: number } | null; reward: { rank: number; total: number } | null };
}

/**
 * Màn hình CHÚC MỪNG toàn màn hình sau mỗi lượt: điểm lớn, danh hiệu, huy chương/cúp theo cấp,
 * lời chúc, thống kê, điểm còn thiếu tới danh hiệu tiếp theo. Mọi chữ gán bằng textContent.
 */
export class ResultPopup {
  private readonly el = $("result");
  private readonly fireworks = new Fireworks($("fireworks") as HTMLCanvasElement);
  private onReplay: () => void;
  private onMenu: () => void;

  constructor(onReplay: () => void, onMenu: () => void) {
    this.onReplay = onReplay;
    this.onMenu = onMenu;
    $("btn-replay").addEventListener("click", () => {
      const preview = this.el.classList.contains("preview");
      this.hide();
      if (!preview) this.onReplay();
    });
    $("btn-result-menu").addEventListener("click", () => {
      const preview = this.el.classList.contains("preview");
      this.hide();
      if (!preview) this.onMenu();
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(r: RoundResult, award: AwardResult, ctx: ResultContext): void {
    const st = r.stats;
    const tier = award.tier;
    const color = tier?.color ?? "#ffcc29";
    this.el.style.setProperty("--tier", color);
    this.el.classList.toggle("preview", !!ctx.preview);
    this.el.dataset.fx = String(tier?.fx ?? 1);

    $("rs-event").textContent = ctx.eventName;
    const logo = $("rs-logo") as HTMLImageElement;
    logo.hidden = !ctx.logoSrc;
    if (ctx.logoSrc) logo.src = ctx.logoSrc;
    $("result-score").textContent = fmtNum(st.score);
    $("result-title").textContent = tier?.name ?? t("result.done");
    $("rs-message").textContent = tier?.message ?? "";
    $("rs-next").textContent =
      award.next && award.toNext !== null
        ? t("result.toNext", { n: award.toNext, name: award.next.name })
        : tier
          ? t("result.topAward")
          : "";
    $("rs-medal").replaceChildren(medalSvg(color, tier?.fx ?? 1));
    $("result-best").textContent = r.newRecord
      ? r.prevBest > 0
        ? t("result.newRecord", { prev: r.prevBest, s: r.durationS })
        : t("result.firstRecord", { s: r.durationS })
      : t("result.best", { s: r.durationS, best: r.best });
    const save = $("rs-save");
    save.textContent = ctx.preview ? t("result.preview") : ctx.saveError ? t("result.notSaved", { err: ctx.saveError }) : "";
    save.classList.toggle("err", !!ctx.saveError);

    const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
    const react = median(st.reactionMs);
    const rows: [string, string][] = [
      [t("result.hits"), fmtNum(st.targetsHit)],
      [t("result.maxCombo"), `x${st.maxCombo}`],
      [t("result.accuracy"), pct(accuracy(st))],
      [t("result.reaction"), react === null ? "—" : `${(react / 1000).toFixed(2)} s`],
    ];
    // Phần 53.10: điểm thưởng combo và số lần đạt từng mốc (tên mốc theo thể lệ của sự kiện)
    const ext = st.ext;
    if (ext) {
      const money = (v: number) => `${fmtNum(v)} ${ctx.modeText?.unit ?? ""}`.trim();
      const head: [string, string][] = [];
      if (ext.mode !== "hunt") head.push([t("result.outcome"), ext.won ? t("result.won", { s: (ext.wonAtMs / 1000).toFixed(1) }) : t("result.timeUp")]);
      head.push([t("result.gameScore"), fmtNum(st.score)]);
      if (ext.itemsCollected > 0 || ext.mode === "hunt") {
        head.push([t("result.rewardTotal"), money(ext.rewardTotal)]);
        if (ext.salaryTotal > 0) head.push([t("result.salary"), money(ext.salaryTotal)]);
        if (ext.bonusTotal > 0) head.push([t("result.bonus"), money(ext.bonusTotal)]);
        head.push([t("result.items"), fmtNum(ext.itemsCollected)]);
      }
      if (ext.powerUps) head.push([t("result.powerUps"), t("result.powerUpsVal", { n: ext.powerUps, max: ext.maxMultiplier })]);
      if (ext.superPunches) head.push([t("result.superPunch"), t("result.times", { n: ext.superPunches })]);
      if (ext.destroyed) head.push([ext.mode === "boss" ? t("result.destroyedBoss") : ext.mode === "bag" ? t("result.destroyedBag") : t("result.destroyedBlock"), fmtNum(ext.destroyed)]);
      if (ext.damage) head.push([t("result.damage"), fmtNum(ext.damage)]);
      if (ext.wrong) head.push([t("result.wrong"), fmtNum(ext.wrong)]);
      if (ext.blocked) head.push([t("result.blocked"), fmtNum(ext.blocked)]);
      if (ctx.rank?.score) head.push([t("result.rankScore"), `${ctx.rank.score.rank}/${ctx.rank.score.total}`]);
      if (ctx.rank?.reward) head.push([t("result.rankReward"), `${ctx.rank.reward.rank}/${ctx.rank.reward.total}`]);
      rows.unshift(...head);
      if (ctx.modeText) {
        $("result-title").textContent = ext.mode === "hunt" ? money(ext.rewardTotal) : ext.won ? t("result.victory") : tier?.name ?? t("result.done");
        $("rs-message").textContent = ext.won || ext.mode === "hunt" ? ctx.modeText.win : ctx.modeText.end;
        $("rs-event").textContent = `${ctx.eventName} · ${ctx.modeText.title}`;
      }
    }
    const combo = ctx.combo;
    if (combo?.enabled) {
      rows.push([t("result.comboBonus"), `+${fmtNum(st.comboBonus ?? 0)}`]);
      for (const tier of combo.tiers) {
        const n = st.comboMilestones?.[String(tier.at)] ?? 0;
        if (n > 0) rows.push([`${tier.title.replace(/!+$/, "")} (×${tier.at})`, t("result.times", { n })]);
      }
    }
    if ((st.perfectBonus ?? 0) > 0) rows.push([t("result.perfect"), `+${fmtNum(st.perfectBonus)}`]);
    const cell = ([k, v]: [string, string]) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = k;
      dd.textContent = v;
      row.append(dd, dt);
      return row;
    };
    // Chỉ 8 ô quan trọng nhất hiện ngay (đọc được từ xa); phần còn lại trong "Xem thêm chỉ số"
    const MAIN = 8;
    $("result-stats").replaceChildren(...rows.slice(0, MAIN).map(cell));
    let more = document.getElementById("result-more") as HTMLDetailsElement | null;
    if (!more) {
      more = document.createElement("details");
      more.id = "result-more";
      more.className = "result-more";
      const sum = document.createElement("summary");
      const dl = document.createElement("dl");
      dl.className = "result-stats";
      more.append(sum, dl);
      $("result-stats").after(more);
    }
    more.open = false;
    more.hidden = rows.length <= MAIN;
    (more.querySelector("summary") as HTMLElement).textContent = t("result.more", { n: rows.length - MAIN });
    (more.querySelector("dl") as HTMLElement).replaceChildren(...rows.slice(MAIN).map(cell));

    // ĐẤM TRÚNG GÌ, BAO NHIÊU LẦN — luôn hiện (không giấu trong "Xem thêm"), xếp nhiều → ít
    let hb = document.getElementById("result-hits");
    if (!hb) {
      hb = document.createElement("section");
      hb.id = "result-hits";
      hb.className = "result-hits";
      $("result-stats").before(hb);
    }
    const list = Object.values(st.hitsBy ?? {}).filter((x) => x.hits > 0).sort((a, b) => b.hits - a.hits);
    hb.hidden = !list.length;
    if (list.length) {
      const total = list.reduce((a, x) => a + x.hits, 0);
      const max = list[0].hits;
      const h = document.createElement("h4");
      h.textContent = t("result.hitsTitle");
      const sub = document.createElement("small");
      sub.textContent = t("result.hitsTotal", { n: total });
      h.append(" ", sub);
      const ul = document.createElement("ul");
      for (const x of list.slice(0, 12)) {
        const li = document.createElement("li");
        li.style.setProperty("--hc", x.color || "#ffc53d");
        const name = document.createElement("span");
        name.className = "rh-name";
        name.textContent = x.label;
        const bar = document.createElement("i");
        bar.className = "rh-bar";
        bar.style.width = `${Math.max(6, (x.hits / max) * 100)}%`;
        const n = document.createElement("b");
        n.textContent = t("result.hitsN", { n: x.hits }) + (x.broke ? ` · ${t("result.hitsBroke", { n: x.broke })}` : "");
        li.append(name, bar, n);
        ul.append(li);
      }
      hb.replaceChildren(h, ul);
    }

    if (!ctx.preview) {
      const text = resultShareText(st.score, r.best, r.newRecord);
      renderShareTargets($("result-share-list"), $("result-share-status"), text, SITE_URL);
    }

    this.el.hidden = false;
    // càng cao càng hoành tráng; giới hạn thời gian để không tốn máy
    const fx = tier?.fx ?? 1;
    if (fx >= 2 || r.newRecord) this.fireworks.start(Math.min(7000, 1500 + fx * 1200));
    ($("btn-replay") as HTMLButtonElement).focus();
  }

  hide(): void {
    this.el.hidden = true;
    this.fireworks.stop();
  }
}
