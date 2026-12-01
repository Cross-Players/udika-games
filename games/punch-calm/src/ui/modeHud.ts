import { fmtNum, t } from "../i18n";
import type { Game } from "../game/Game";
import { boostLabel } from "../modes/rewards";

/**
 * HUD của các chế độ mới (DOM, nhẹ, cập nhật ~8 lần/giây). Hiển thị to, đọc được từ xa trên TV/LED:
 * tên thử thách · lương thưởng · số vật phẩm · POWER (hệ số + thời hạn còn) · GOLD · thanh ENERGY · tiến độ · gợi ý tiếp theo.
 */
export class ModeHud {
  readonly root: HTMLElement;
  private title = el("div", "mh-title");
  private money = el("div", "mh-chip mh-money");
  private items = el("div", "mh-chip");
  private power = el("div", "mh-chip mh-power");
  private gold = el("div", "mh-chip mh-gold");
  private energy = el("div", "mh-energy");
  private energyFill = el("i", "");
  private prog = el("div", "mh-prog");
  private progFill = el("i", "");
  private progText = el("span", "");
  private hint = el("div", "mh-hint");
  private last = 0;
  private sig = "";

  constructor(parent: HTMLElement) {
    this.root = el("div", "mode-hud");
    this.root.hidden = true;
    this.energy.append(this.energyFill);
    this.prog.append(this.progFill, this.progText);
    const row = el("div", "mh-row");
    row.append(this.money, this.items, this.power, this.gold, this.energy);
    this.root.append(this.title, row, this.prog, this.hint);
    parent.append(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  update(g: Game, now: number): void {
    const c = g.challenge;
    if (!c || !g.mode) {
      this.root.hidden = true;
      return;
    }
    const show = g.state !== "menu";
    this.root.hidden = !show;
    if (!show || now - this.last < 120) return;
    this.last = now;
    // vùng NHIỆM VỤ nằm ngay dưới HUD thật (HUD có thể xuống 2 dòng trên điện thoại) — không đè lên nhau
    const hb = document.getElementById("hud")?.getBoundingClientRect();
    const top = Math.round(hb && hb.height ? hb.bottom + 6 : 8);
    if (this.root.style.top !== `${top}px`) this.root.style.top = `${top}px`;
    const rs = g.rewards;
    const ext = g.score.stats.ext;
    const set = (e: HTMLElement, text: string, hidden = false) => {
      if (e.textContent !== text) e.textContent = text;
      e.hidden = hidden;
    };
    set(this.title, c.title);
    const rewardsOn = !!rs && (rs.cfg.enabled || c.mode === "hunt");
    set(this.money, `💰 ${fmtNum(ext?.rewardTotal ?? 0)} ${rs?.cfg.unit ?? ""}`, !rewardsOn);
    set(this.items, t("mh.items", { n: ext?.itemsCollected ?? 0 }), !rewardsOn);
    if (rs) {
      const pk = rs.peek(now);
      const p = pk.damage.mult > 1 ? pk.damage : pk.score;
      const pl = boostLabel(p, now, t("mh.punches"));
      set(this.power, pl ? `⚡ ${p.name || "POWER"} ${pl}` : "", !pl);
      if (pl) this.power.style.setProperty("--c", p.color);
      const gl = boostLabel(pk.gold, now, t("mh.itemsUnit"));
      set(this.gold, gl ? `✨ GOLD ${gl}` : "", !gl);
      const energyOn = rs.cfg.powerEnabled && rs.cfg.energy.enabled;
      this.energy.hidden = !energyOn;
      if (energyOn) {
        const k = Math.min(1, pk.energy / Math.max(1, pk.energyMax));
        this.energyFill.style.width = `${Math.round(k * 100)}%`;
        this.energy.title = `ENERGY ${Math.round(k * 100)}%`;
        this.energy.dataset.label = t("mh.energy", { n: Math.round(k * 100) });
      }
    } else {
      this.power.hidden = this.gold.hidden = this.energy.hidden = true;
    }
    const pr = g.mode.progress();
    this.prog.hidden = !pr;
    if (pr) {
      this.progFill.style.width = `${Math.round(Math.max(0, Math.min(1, pr.value)) * 100)}%`;
      this.progFill.style.background = pr.color;
      set(this.progText, pr.label);
    }
    const hint = g.mode.nextHint(g.elapsed, g.options.durationS * 1000);
    const sig = hint;
    if (sig !== this.sig) {
      this.sig = sig;
      set(this.hint, hint, !hint);
    }
    // báo cho Game biết mép dưới khối nhiệm vụ → vùng CHƠI bắt đầu bên dưới (không gì được đè lên nhiệm vụ)
    const r = this.root.getBoundingClientRect();
    if (r.height) {
      // Arena: dải điểm trực tiếp nằm ngay dưới khối nhiệm vụ và cũng được tính vào vùng cấm → không đè mục tiêu
      const strip = document.querySelector<HTMLElement>(".arena-strip:not([hidden])");
      let bottom = r.bottom;
      if (strip) {
        const top = Math.round(r.bottom + 6);
        if (strip.style.top !== `${top}px`) strip.style.top = `${top}px`;
        bottom = top + strip.offsetHeight;
      }
      g.setReservedTop(Math.round(bottom + 8));
    }
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}
