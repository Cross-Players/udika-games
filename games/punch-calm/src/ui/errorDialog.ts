import { t } from "../i18n";

/**
 * HỘP BÁO LỖI DÙNG CHUNG (v0.9.0-rc.1) — thay cho dòng trạng thái nằm khuất dưới màn hình.
 * Luôn hiện GIỮA màn hình, có: tiêu đề, nội dung dễ hiểu, gợi ý xử lý, và các nút hành động
 * (Thử lại / Chơi bằng chạm / Về trang chủ…). Chỉ dùng textContent → không có nguy cơ chèn HTML (XSS).
 */
export interface ErrorAction {
  label: string;
  primary?: boolean;
  run: () => void;
}
export interface ErrorInfo {
  title: string;
  body: string;
  tips?: string[];
  actions: ErrorAction[];
}

let dlg: HTMLDialogElement | null = null;

export function showErrorDialog(info: ErrorInfo): void {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "err-dialog";
    dlg.setAttribute("role", "alertdialog");
    document.body.append(dlg);
  }
  const d = dlg;
  const h = document.createElement("h3");
  h.textContent = info.title;
  const p = document.createElement("p");
  p.textContent = info.body;
  const parts: HTMLElement[] = [h, p];
  if (info.tips?.length) {
    const ul = document.createElement("ul");
    for (const tip of info.tips) {
      const li = document.createElement("li");
      li.textContent = tip;
      ul.append(li);
    }
    parts.push(ul);
  }
  const row = document.createElement("div");
  row.className = "err-row";
  for (const a of info.actions) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `btn3d ${a.primary ? "btn-gold" : "btn-ghost"}`;
    b.textContent = a.label;
    b.addEventListener("click", () => {
      d.close();
      a.run();
    });
    row.append(b);
  }
  parts.push(row);
  d.replaceChildren(...parts);
  if (!d.open) d.showModal();
}

export function closeErrorDialog(): void {
  if (dlg?.open) dlg.close();
}

/** Gợi ý xử lý chuẩn cho lỗi camera / AI */
export function cameraTips(): string[] {
  return [t("err.tipPermission"), t("err.tipOtherApp"), t("err.tipLight"), t("err.tipServe")];
}
