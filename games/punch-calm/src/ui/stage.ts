import type { GameState } from "../game/Game";

/** Ghi trạng thái game lên <body data-state> để CSS ẩn/hiện phần giao diện phù hợp */
export function setStage(s: GameState): void {
  document.body.dataset.state = s;
}

/** Băng thông báo khôi phục camera (null = ẩn). Dùng textContent — không chèn HTML. */
export function showRecovery(text: string | null, action?: { label: string; run: () => void }): void {
  const el = document.getElementById("recover-banner");
  if (!el) return;
  el.textContent = text ?? "";
  if (text && action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "recover-action";
    b.textContent = action.label;
    b.onclick = action.run;
    el.append(" ", b);
  }
  el.hidden = !text;
}
