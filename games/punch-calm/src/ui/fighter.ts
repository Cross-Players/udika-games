import { t } from "../i18n";

/**
 * TÊN VÕ SĨ — Phần 61 (One-Click Offline): "NHẬP TÊN – BẤM BẮT ĐẦU – THI ĐẤU – TỰ ĐỘNG LƯU ĐIỂM – TỰ ĐỘNG XẾP HẠNG".
 * - Tên võ sĩ là thông tin BẮT BUỘC DUY NHẤT trước mỗi lượt (kể cả Chơi tự do). Không tài khoản / email / SĐT / QR.
 * - Hệ thống tự tạo Fighter ID; tên KHÔNG phải khoá định danh (cho phép trùng tên).
 * - Tên trùng → chọn "Tiếp tục với võ sĩ đã có" hoặc "Tạo võ sĩ mới cùng tên".
 * - Võ sĩ gần đây hiện thành nút chạm nhanh để không làm chậm lượt thi (Quick Play).
 * Lưu cục bộ trên máy trạm (localStorage) — chỉ tên hiển thị + id, không có dữ liệu cá nhân khác.
 */
export interface Fighter {
  id: string;
  name: string;
  createdAt: number;
  lastAt: number;
}

const KEY = "punchcalm.fighters.v1";
const MAX = 200;

/** Bỏ ký tự điều khiển / bidi, gộp khoảng trắng, tối đa 24 ký tự */
export function cleanFighterName(raw: string): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

function key(name: string): string {
  return cleanFighterName(name).toLocaleLowerCase("vi").normalize("NFC");
}

export function listFighters(): Fighter[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((f) => f && typeof f.id === "string" && typeof f.name === "string")
      .map((f) => ({ id: f.id, name: cleanFighterName(f.name), createdAt: Number(f.createdAt) || 0, lastAt: Number(f.lastAt) || 0 }))
      .filter((f) => f.name)
      .sort((a, b) => b.lastAt - a.lastAt);
  } catch {
    return [];
  }
}

function saveFighters(list: Fighter[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* bộ nhớ đầy / chế độ riêng tư — vẫn chơi được, chỉ không nhớ danh sách */
  }
}

export function newFighterId(): string {
  return `f-${crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`}`;
}

export function touchFighter(f: Fighter): Fighter {
  const list = listFighters().filter((x) => x.id !== f.id);
  const upd = { ...f, lastAt: Date.now() };
  saveFighters([upd, ...list]);
  return upd;
}

export function renameFighter(id: string, name: string): void {
  const n = cleanFighterName(name);
  if (!n) return;
  saveFighters(listFighters().map((f) => (f.id === id ? { ...f, name: n } : f)));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/**
 * Hỏi tên võ sĩ. Trả về võ sĩ đã chọn, hoặc null nếu người chơi huỷ.
 * `current`: võ sĩ của lượt vừa rồi (CHƠI LẠI → chỉ một chạm để tiếp tục).
 */
export function askFighter(current?: Fighter | null, opts: { warpOption?: boolean; warpDefault?: boolean } = {}): Promise<(Fighter & { warp?: boolean }) | null> {
  return new Promise((resolve) => {
    const dlg = el("dialog", "fighter-dialog");
    dlg.setAttribute("aria-labelledby", "fighter-title");
    const form = el("form");
    form.method = "dialog";
    const h = el("h3", "", t("fighter.title"));
    h.id = "fighter-title";
    const sub = el("p", "fighter-sub", t("fighter.sub"));
    const input = el("input", "fighter-input");
    input.type = "text";
    input.maxLength = 24;
    input.autocomplete = "off";
    input.enterKeyHint = "go";
    input.placeholder = t("fighter.placeholder");
    input.setAttribute("aria-label", t("fighter.title"));
    input.value = current?.name ?? "";
    const err = el("p", "fighter-err");
    err.setAttribute("role", "alert");
    err.hidden = true;
    const recentWrap = el("div", "fighter-recent");
    const recent = listFighters().slice(0, 6);
    let picked: Fighter | null = current ?? null;
    if (recent.length) {
      recentWrap.append(el("p", "fighter-recent-label", t("fighter.recent")));
      const row = el("div", "fighter-chips");
      for (const f of recent) {
        const b = el("button", "fighter-chip", f.name);
        b.type = "button";
        b.addEventListener("click", () => {
          picked = f;
          input.value = f.name;
          done(f);
        });
        row.append(b);
      }
      recentWrap.append(row);
    }
    // Né đòn: lựa chọn "méo mặt" — chỉ hiện khi quản trị cho phép; mặc định TẮT; người chơi tự quyết
    let warpBox: HTMLInputElement | null = null;
    const warpRow = el("label", "fighter-warp");
    if (opts.warpOption) {
      warpBox = el("input");
      warpBox.type = "checkbox";
      warpBox.checked = !!opts.warpDefault;
      warpRow.append(warpBox, el("span", "", t("fighter.warp")));
    }
    const dup = el("div", "fighter-dup");
    dup.hidden = true;
    const actions = el("div", "fighter-actions");
    const cancel = el("button", "btn-ghost", t("common.cancel"));
    cancel.type = "button";
    const go = el("button", "btn3d btn-gold fighter-go", t("fighter.start"));
    go.type = "submit";
    actions.append(cancel, go);
    form.append(h, sub, input, err, ...(opts.warpOption ? [warpRow] : []), dup, recentWrap, actions);
    dlg.append(form);
    document.body.append(dlg);

    let settled = false;
    const finish = (f: (Fighter & { warp?: boolean }) | null) => {
      if (settled) return;
      settled = true;
      dlg.close();
      dlg.remove();
      resolve(f);
    };
    const done = (f: Fighter) => finish({ ...touchFighter(f), warp: warpBox ? warpBox.checked : false });
    const create = (name: string) => done({ id: newFighterId(), name, createdAt: Date.now(), lastAt: Date.now() });

    input.addEventListener("input", () => {
      err.hidden = true;
      dup.hidden = true;
      if (picked && key(picked.name) !== key(input.value)) picked = null;
    });
    cancel.addEventListener("click", () => finish(null));
    dlg.addEventListener("cancel", (e) => {
      e.preventDefault();
      finish(null);
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = cleanFighterName(input.value);
      if (!name) {
        err.textContent = t("fighter.required");
        err.hidden = false;
        input.focus();
        return;
      }
      if (picked && key(picked.name) === key(name)) return done({ ...picked, name });
      const same = listFighters().filter((f) => key(f.name) === key(name));
      if (!same.length) return create(name);
      // tên trùng: hỏi một lần, hai lựa chọn đơn giản
      dup.replaceChildren();
      dup.append(el("p", "fighter-dup-title", t("fighter.dupTitle", { name })));
      const keep = el("button", "btn3d btn-gold", t("fighter.dupContinue"));
      keep.type = "button";
      keep.addEventListener("click", () => done({ ...same[0], name }));
      const fresh = el("button", "btn-ghost", t("fighter.dupNew"));
      fresh.type = "button";
      fresh.addEventListener("click", () => create(name));
      dup.append(keep, fresh);
      dup.hidden = false;
      keep.focus();
    });
    dlg.showModal();
    input.focus();
    if (input.value) input.select();
  });
}
