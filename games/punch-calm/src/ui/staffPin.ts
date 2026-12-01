import { t } from "../i18n";
/**
 * MÃ PIN NHÂN VIÊN trên máy trạm.
 * Mục đích: khách đứng chơi không tự mở Studio, Kiểm tra camera hay tắt "Thi chính thức".
 * ĐÂY KHÔNG PHẢI BẢO MẬT: ai có quyền vào trình duyệt (DevTools, xoá dữ liệu web) vẫn bỏ qua được.
 * Phân quyền thật (nhiều cấp, nhiều doanh nghiệp) chỉ có ở máy chủ — xem server/.
 * PIN lưu dạng băm SHA-256 + muối, không lưu chữ số gốc.
 */
const KEY = "punchcalm.staffPin";
/** đã nhập đúng → mở khoá trong 5 phút (không hỏi lại liên tục khi đang thiết lập) */
const GRACE_MS = 5 * 60 * 1000;
let unlockedUntil = 0;

interface Stored {
  salt: string;
  hash: string;
}

async function sha(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function read(): Stored | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null;
    return v && typeof v.salt === "string" && typeof v.hash === "string" ? v : null;
  } catch {
    return null;
  }
}

export function hasStaffPin(): boolean {
  return !!read();
}

export function validPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

export async function setStaffPin(pin: string | null): Promise<void> {
  if (pin === null) {
    localStorage.removeItem(KEY);
    return;
  }
  if (!validPin(pin)) throw new Error("PIN phải gồm 4–8 chữ số.");
  const salt = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(KEY, JSON.stringify({ salt, hash: await sha(salt + pin) }));
  unlockedUntil = Date.now() + GRACE_MS;
}

export async function checkStaffPin(pin: string): Promise<boolean> {
  const s = read();
  if (!s) return true;
  const ok = (await sha(s.salt + pin)) === s.hash;
  if (ok) unlockedUntil = Date.now() + GRACE_MS;
  return ok;
}

export function lockStaffNow(): void {
  unlockedUntil = 0;
}

/** Hỏi PIN (nếu đã đặt). Trả về true nếu được phép tiếp tục. */
export function requireStaff(reason: string): Promise<boolean> {
  if (!read() || Date.now() < unlockedUntil) return Promise.resolve(true);
  return new Promise((resolve) => {
    const dlg = document.createElement("dialog");
    dlg.className = "pin-dialog";
    const form = document.createElement("form");
    form.method = "dialog";
    const h = document.createElement("h3");
    h.textContent = t("staff.title");
    const p = document.createElement("p");
    p.textContent = reason;
    const input = document.createElement("input");
    input.type = "password";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.maxLength = 8;
    input.placeholder = t("staff.pin");
    input.setAttribute("aria-label", t("staff.pin"));
    const err = document.createElement("p");
    err.className = "pin-err";
    err.setAttribute("role", "alert");
    const row = document.createElement("div");
    row.className = "pin-row";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = t("common.cancel");
    const ok = document.createElement("button");
    ok.type = "submit";
    ok.className = "primary";
    ok.textContent = t("staff.unlock");
    row.append(cancel, ok);
    form.append(h, p, input, err, row);
    dlg.append(form);
    document.body.append(dlg);
    let tries = 0;
    const done = (v: boolean) => {
      dlg.close();
      dlg.remove();
      resolve(v);
    };
    cancel.onclick = () => done(false);
    dlg.addEventListener("cancel", (e) => {
      e.preventDefault();
      done(false);
    });
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (await checkStaffPin(input.value)) return done(true);
      tries++;
      input.value = "";
      err.textContent = tries >= 5 ? t("staff.tooMany") : t("staff.wrong");
      if (tries >= 5) setTimeout(() => done(false), 1200);
    };
    dlg.showModal();
    input.focus();
  });
}
