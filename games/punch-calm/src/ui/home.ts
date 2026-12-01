import { listPlays, type PlayRecord } from "../theme/plays";
import { comboKing, rankBy, type RankRule } from "../engine/ranking";
import { fmtNum, lang, t } from "../i18n";
import { accuracy } from "../engine/score";
import type { EventRecord } from "../theme/events";

const $ = (id: string) => document.getElementById(id)!;

/** Mở / đóng các trang toàn màn hình (hướng dẫn, bảng xếp hạng) */
export function initPanels(): void {
  document.querySelectorAll<HTMLElement>(".panel").forEach((p) => {
    p.querySelector(".panel-close")?.addEventListener("click", () => (p.hidden = true));
    p.addEventListener("keydown", (e) => {
      if ((e as KeyboardEvent).key === "Escape") p.hidden = true;
    });
  });
  $("btn-guide").addEventListener("click", () => openPanel("panel-guide"));
}

export function openPanel(id: string): void {
  const p = $(id);
  p.hidden = false;
  p.querySelector<HTMLElement>("button, select")?.focus();
}

/**
 * BẢNG XẾP HẠNG từ các lượt đã lưu của sự kiện. Mỗi "trò chơi" (Punch Clown theo thời lượng; chế độ mới theo
 * thử thách + phiên bản — cùng luật mới so được) có HAI giải độc lập: Võ sĩ mạnh nhất (điểm) và Thợ săn lương thưởng.
 * TOP 3 vinh danh + danh sách đầy đủ + xuất CSV (mở bằng Excel). Chữ gán bằng textContent.
 */
export async function openLeaderboard(ev: EventRecord): Promise<void> {
  openPanel("panel-board");
  $("board-sub").textContent = ev.id === "free" ? t("board.free") : `${ev.name}${ev.client ? ` — ${ev.client}` : ""}`;
  const list = $("board-list");
  const sel = $("board-duration") as HTMLSelectElement;
  let plays: PlayRecord[] = [];
  try {
    plays = await listPlays(ev.id);
  } catch (e) {
    list.replaceChildren(li(t("board.readErr", { err: (e as Error).message })));
    return;
  }
  // nhóm theo trò chơi
  const groups = new Map<string, { label: string; plays: PlayRecord[]; rewards: boolean; rule: RankRule }>();
  for (const p of plays) {
    const k = !p.mode || p.mode === "clown" ? `clown:${p.durationS}` : `${p.challengeId}@${p.challengeVersion}`;
    const g = groups.get(k) ?? { label: !p.mode || p.mode === "clown" ? t("board.clownGame", { s: p.durationS }) : `${p.challengeTitle ?? p.mode} · v${p.challengeVersion}`, plays: [], rewards: false, rule: (p.rankBy as RankRule) || "score" };
    g.plays.push(p);
    if ((p.stats.ext?.itemsCollected ?? 0) > 0 || p.mode === "hunt") g.rewards = true;
    groups.set(k, g);
  }
  if (!groups.size) {
    sel.replaceChildren();
    list.replaceChildren(li(t("board.none")));
    return;
  }
  sel.replaceChildren(...[...groups.entries()].map(([k, g]) => new Option(`${g.label} (${g.plays.length})`, k)));
  const filters = sel.closest(".board-filters")!;
  let ruleSel = filters.querySelector<HTMLSelectElement>("select.board-rule");
  if (!ruleSel) {
    const lab = document.createElement("label");
    const sp = document.createElement("span");
    sp.dataset.i18n = "board.rankBy";
    sp.textContent = t("board.rankBy");
    ruleSel = document.createElement("select");
    ruleSel.className = "board-rule";
    lab.append(sp, " ", ruleSel);
    const exp = document.createElement("button");
    exp.type = "button";
    exp.className = "btn3d btn-ghost btn-sm board-export";
    exp.dataset.i18n = "board.export";
    exp.textContent = t("board.export");
    filters.append(lab, exp);
  }
  const rsel = ruleSel;
  const exportBtn = filters.querySelector<HTMLButtonElement>(".board-export")!;
  const hint = $("panel-board").querySelector<HTMLElement>(".hint[data-i18n='board.rule']");
  const timeOf = (p: PlayRecord) => new Date(p.finishedAt).toLocaleTimeString(lang() === "vi" ? "vi-VN" : "en-US", { hour: "2-digit", minute: "2-digit" });
  const nameOf = (p: PlayRecord) => p.playerName || t("board.round", { time: timeOf(p) });
  const fillRules = () => {
    const g = groups.get(sel.value)!;
    const opts: [RankRule, string][] = [["score", t("board.fighter")]];
    if (g.rewards) opts.push(["reward", t("board.hunter")], ["items", t("board.items")]);
    const keep = rsel.value;
    rsel.replaceChildren(...opts.map(([v, l]) => new Option(l, v)));
    rsel.value = opts.some((o) => o[0] === keep) ? keep : opts.some((o) => o[0] === g.rule) ? g.rule : "score";
  };
  let current: { rank: number; play: PlayRecord }[] = [];
  const render = () => {
    const g = groups.get(sel.value)!;
    const rule = rsel.value as RankRule;
    if (hint) hint.textContent = rule === "reward" ? t("board.ruleReward") : rule === "items" ? t("board.ruleItems") : t("board.ruleScore");
    current = rankBy(g.plays, rule);
    const rows: HTMLElement[] = [];
    // Vua Combo (Punch Clown) — danh hiệu cá nhân, không phải hạng
    const king = rule === "score" ? comboKing(g.plays) : null;
    if (king) {
      const k = document.createElement("li");
      k.className = "board-king";
      k.textContent = t("board.king", { name: nameOf(king), n: king.stats.maxCombo });
      rows.push(k);
    }
    // TOP 3 vinh danh
    const top = current.filter((x) => x.rank <= 3).slice(0, 3);
    if (top.length) {
      const pod = document.createElement("li");
      pod.className = "board-podium";
      for (const x of top) {
        const c = document.createElement("div");
        c.className = `pod p${x.rank}`;
        const medal = document.createElement("b");
        medal.textContent = ["🥇", "🥈", "🥉"][x.rank - 1] ?? "";
        const n = document.createElement("span");
        n.textContent = nameOf(x.play);
        const v = document.createElement("strong");
        v.textContent = rule === "score" ? fmtNum(x.play.score) : rule === "items" ? fmtNum(x.play.stats.ext?.itemsCollected ?? 0) : fmtNum(x.play.stats.ext?.rewardTotal ?? 0);
        c.append(medal, n, v);
        pod.append(c);
      }
      rows.push(pod);
    }
    for (const { rank, play } of current.slice(0, 200)) {
      const row = document.createElement("li");
      row.className = `board-row r${Math.min(rank, 4)}`;
      const e = play.stats.ext;
      const cells: [string, string][] = [
        ["b-rank", String(rank)],
        ["b-name", nameOf(play)],
        ["b-title", play.award?.name ?? ""],
        ["b-score", rule === "score" ? fmtNum(play.score) : fmtNum(rule === "items" ? e?.itemsCollected ?? 0 : e?.rewardTotal ?? 0)],
        ["b-meta", rule === "score" ? t("board.metaScore", { hits: play.stats.targetsHit, acc: Math.round((accuracy(play.stats) ?? 0) * 100), combo: play.stats.maxCombo }) : t("board.metaReward", { items: e?.itemsCollected ?? 0, score: play.score })],
      ];
      for (const [cls, text] of cells) {
        const span = document.createElement("span");
        span.className = cls;
        span.textContent = text;
        row.append(span);
      }
      rows.push(row);
    }
    list.replaceChildren(...rows);
  };
  exportBtn.onclick = () => {
    const g = groups.get(sel.value)!;
    const head = ["Hạng/Rank", "Người chơi/Player", "Điểm/Score", "Lương thưởng/Rewards", "Lương/Salary", "Thưởng/Bonus", "Vật phẩm/Items", "POWER", "Thời điểm/Finished"];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [head.map(esc).join(","), ...current.map(({ rank, play }) => {
      const e = play.stats.ext;
      return [rank, nameOf(play), play.score, e?.rewardTotal ?? 0, e?.salaryTotal ?? 0, e?.bonusTotal ?? 0, e?.itemsCollected ?? 0, e?.powerUps ?? 0, new Date(play.finishedAt).toISOString()].map(esc).join(",");
    })];
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `punchcalm-${(ev.name || "event").replace(/[^\w-]+/g, "_")}-${g.label.replace(/[^\w-]+/g, "_")}-${rsel.value}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  sel.onchange = () => {
    fillRules();
    render();
  };
  rsel.onchange = render;
  fillRules();
  render();
}

function li(text: string): HTMLLIElement {
  const e = document.createElement("li");
  e.className = "board-empty";
  e.textContent = text;
  return e;
}

/** Chip trạng thái camera / mạng ở màn hình chào */
export async function updateChips(eventLabel: string): Promise<void> {
  const cam = $("chip-camera");
  const net = $("chip-offline");
  const evc = $("chip-event");
  evc.textContent = eventLabel;
  evc.hidden = !eventLabel;
  const setNet = () => {
    net.dataset.state = navigator.onLine ? "online" : "offline";
    net.textContent = navigator.onLine ? "Đang online" : "Đang offline";
  };
  setNet();
  window.addEventListener("online", setNet);
  window.addEventListener("offline", setNet);

  const embedded = cameraBlockedByFrame();
  if (embedded) {
    cam.dataset.state = "blocked";
    cam.textContent = "Camera: bị chặn trong khung này";
    const warn = $("embed-warn");
    warn.hidden = false;
    ($("embed-open") as HTMLAnchorElement).href = location.href.split("#")[0];
    return;
  }
  try {
    const st = await navigator.permissions?.query({ name: "camera" as PermissionName });
    const map: Record<string, [string, string]> = {
      granted: ["ok", "Camera: đã cho phép"],
      denied: ["blocked", "Camera: đã bị chặn"],
      prompt: ["unknown", "Camera: sẽ hỏi quyền khi bấm chơi"],
    };
    const apply = () => {
      const [state, text] = map[st?.state ?? "prompt"] ?? map.prompt;
      cam.dataset.state = state;
      cam.textContent = text;
    };
    apply();
    if (st) st.onchange = apply;
  } catch {
    cam.textContent = typeof navigator.mediaDevices?.getUserMedia === "function" ? "Camera: sẵn sàng hỏi quyền" : "Camera: trình duyệt không hỗ trợ";
  }
}

/** Trang đang chạy trong khung nhúng mà camera bị chính sách trình duyệt chặn */
export function cameraBlockedByFrame(): boolean {
  let framed = false;
  try {
    framed = window.self !== window.top;
  } catch {
    framed = true;
  }
  if (!framed) return false;
  const pol = (document as Document & { permissionsPolicy?: { allowsFeature(f: string): boolean }; featurePolicy?: { allowsFeature(f: string): boolean } });
  const p = pol.permissionsPolicy ?? pol.featurePolicy;
  return p ? !p.allowsFeature("camera") : true;
}
