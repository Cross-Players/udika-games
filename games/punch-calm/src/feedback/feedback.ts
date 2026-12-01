import { COOLDOWN_MS, FEEDBACK_URL } from "./config";

const KEY = "punchcalm.lastFeedback";
const form = document.getElementById("fb-form") as HTMLFormElement;
const btn = document.getElementById("fb-submit") as HTMLButtonElement;
const status = document.getElementById("fb-status")!;

function setStatus(text: string, kind: "ok" | "err" | "" = "") {
  status.textContent = text;
  status.className = `status ${kind}`;
}

function lastSent(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const data = new FormData(form);
  const message = String(data.get("message") ?? "").trim();

  if (String(data.get("website") ?? "")) return; // bot
  if (message.length < 3) return setStatus("Bạn viết thêm chút nội dung nhé.", "err");
  if (!FEEDBACK_URL) return setStatus("Trang góp ý chưa được cấu hình. Vui lòng thử lại sau.", "err");

  const wait = lastSent() + COOLDOWN_MS - Date.now();
  if (wait > 0) return setStatus(`Bạn vừa gửi rồi, thử lại sau ${Math.ceil(wait / 1000)} giây nhé.`, "err");

  const payload = {
    type: String(data.get("type") ?? "other"),
    message,
    contact: String(data.get("contact") ?? "").trim(),
    page: location.href,
    userAgent: navigator.userAgent,
  };

  btn.disabled = true;
  setStatus("Đang gửi...");
  try {
    // text/plain + no-cors: Apps Script nhận được mà không cần cấu hình CORS.
    await fetch(FEEDBACK_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* bỏ qua */
    }
    form.reset();
    setStatus("Cảm ơn bạn! Góp ý đã được gửi 🙏", "ok");
  } catch {
    setStatus("Không gửi được, bạn kiểm tra mạng rồi thử lại nhé.", "err");
  } finally {
    btn.disabled = false;
  }
});
