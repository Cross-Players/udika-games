// Nút chia sẻ nhanh: điện thoại dùng bảng chia sẻ của hệ điều hành (Zalo, Messenger, Facebook...),
// máy tính hiện hộp chọn mạng xã hội + sao chép link.

import { BASE_URL } from "../baseUrl";

export const SITE_URL: string =
  import.meta.env.VITE_SITE_URL || `${location.origin}${BASE_URL === "/" ? "" : BASE_URL.replace(/\/$/, "")}`;

function shareText(score: number, best: number): string {
  if (score > 0)
    return `Mình vừa đấm được ${score} điểm ở Punch Calm 🥊 (kỷ lục ${best}). Xả stress cực đã — vào đấm thử xem!`;
  return "Punch Calm 🥊 — đặt tên & ảnh cho Deadline, Sếp hãm, Hết tiền rồi đấm bằng tay thật qua camera. Xả stress cực đã!";
}

/** Lời mời kèm kết quả một ván 60 giây */
export function resultShareText(score: number, best: number, newRecord: boolean): string {
  if (newRecord)
    return `🏆 Mình vừa lập kỷ lục mới ${score} điểm ở Punch Calm trong 60 giây! Có ai dám vào đấm thử, vượt mặt mình không? 🥊`;
  return `Mình vừa đấm được ${score} điểm trong 60 giây ở Punch Calm 🥊 (kỷ lục ${best}). Vào thách đấu mình đi, xả stress cực đã!`;
}

const enc = encodeURIComponent;
const TARGETS: { label: string; icon: string; url: (u: string, t: string) => string }[] = [
  { label: "Facebook", icon: "📘", url: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
  { label: "X / Twitter", icon: "✖️", url: (u, t) => `https://twitter.com/intent/tweet?text=${enc(t)}&url=${enc(u)}` },
  { label: "Telegram", icon: "✈️", url: (u, t) => `https://t.me/share/url?url=${enc(u)}&text=${enc(t)}` },
  { label: "LinkedIn", icon: "💼", url: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
  { label: "Threads", icon: "🧵", url: (u, t) => `https://www.threads.net/intent/post?text=${enc(`${t} ${u}`)}` },
];

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Gắn nút chia sẻ. getScore trả về điểm hiện tại và kỷ lục để đưa vào lời mời.
 * onOpen/onClose để tạm dừng game khi hộp chia sẻ mở.
 */
export function initShare(getScore: () => { score: number; best: number }, onOpen: () => void, onClose: () => void): void {
  const dialog = document.getElementById("share-dialog") as HTMLDialogElement;
  const list = document.getElementById("share-list")!;
  const status = document.getElementById("share-status")!;

  document.getElementById("btn-share")!.addEventListener("click", async () => {
    const { score, best } = getScore();
    const text = shareText(score, best);
    const url = SITE_URL;

    // Điện thoại / Safari: bảng chia sẻ của hệ điều hành — có cả Zalo, Messenger, Instagram...
    const coarse = matchMedia("(pointer: coarse)").matches;
    if (coarse && navigator.share) {
      onOpen();
      try {
        await navigator.share({ title: "Punch Calm", text, url });
      } catch {
        /* người dùng huỷ */
      }
      onClose();
      return;
    }

    renderShareTargets(list, status, text, url);
    status.textContent = "";
    onOpen();
    dialog.showModal();
  });

  dialog.addEventListener("close", onClose);
}

/** Vẽ các nút mạng xã hội + sao chép link vào list. Dùng chung cho hộp chia sẻ và popup kết quả. */
export function renderShareTargets(list: HTMLElement, status: HTMLElement, text: string, url = SITE_URL): void {
  list.innerHTML = "";
  // Bản sự kiện offline: không hiện liên kết mạng xã hội (không có Internet, tránh mở trang ngoài giữa sự kiện)
  for (const t of import.meta.env.VITE_EVENT_BUILD === "1" ? [] : TARGETS) {
    const a = document.createElement("a");
    a.className = "share-item";
    a.href = t.url(url, text);
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = `<span>${t.icon}</span>${t.label}`;
    list.append(a);
  }
  const cp = document.createElement("button");
  cp.type = "button";
  cp.className = "share-item";
  cp.innerHTML = `<span>🔗</span>Sao chép lời mời`;
  cp.onclick = async () => {
    status.textContent = (await copy(`${text} ${url}`))
      ? "Đã sao chép! Dán vào Zalo, Messenger hay bất cứ đâu nhé."
      : `Không sao chép tự động được — link: ${url}`;
  };
  list.append(cp);
  if (navigator.share) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "share-item";
    more.innerHTML = `<span>📤</span>Khác...`;
    more.onclick = () => navigator.share({ title: "Punch Calm", text, url }).catch(() => {});
    list.append(more);
  }
  status.textContent = "";
}
