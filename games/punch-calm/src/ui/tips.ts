import { CONFIG } from "../config";

type Action = "settings" | "feedback";
interface Tip {
  text: string;
  action?: Action;
}

const TIPS: Tip[] = [
  { text: "Bạn có thể đổi tên & thay avatar kẻ thù đó, vào cài đặt ⚙️!", action: "settings" },
  { text: "Sáng tạo tiếng kêu “thảm thiết” cho kẻ thù, vào cài đặt ⚙️!", action: "settings" },
  { text: "Thấy hay để lại feedback cho mình thêm động lực nhé! 💬", action: "feedback" },
  { text: "Hay hông? Hay hông? Vào feedback rồi buy me a coffee Nuôn Lào ☕", action: "feedback" },
  { text: "Tự viết câu nhắc “keep calm” của riêng bạn trong cài đặt ⚙️", action: "settings" },
  { text: "Chơi bằng camera: đứng cách màn hình 1–1,5 m cho thấy rõ hai tay 📷" },
  { text: "Đấm thẳng về phía camera hoặc vung thật nhanh mới tính là cú đấm 🥊" },
  { text: "Dùng iPhone làm camera cho Mac: chọn iPhone ở ô Camera khi tạm dừng ⏸" },
  { text: "Đủ sáng thì camera nhận tay chuẩn hơn đó 💡" },
  { text: "Mỗi ván có 5 cấp — càng về cuối chú hề càng nhanh và bật nhiều chú cùng lúc!" },
  { text: "Đổi thời lượng ván (30 giây – 10 phút) và độ khó trong cài đặt ⚙️", action: "settings" },
];

/** Toast gợi ý nhỏ ở góc dưới, hiện ngẫu nhiên mỗi 10–30 giây khi đang chơi. Bấm vào để mở mục liên quan. */
export class Tips {
  private timer = 0;
  private hideTimer = 0;
  private queue: Tip[] = [];
  private current: Tip | null = null;

  constructor(
    private readonly el: HTMLElement,
    private readonly onAction: (a: Action) => void,
  ) {
    el.addEventListener("click", () => {
      if (this.current?.action) this.onAction(this.current.action);
      this.hide();
    });
  }

  start(): void {
    window.clearTimeout(this.timer);
    const [a, z] = CONFIG.tipEveryMs;
    this.timer = window.setTimeout(() => {
      this.show(this.next());
      this.start();
    }, a + Math.random() * (z - a));
  }

  stop(): void {
    window.clearTimeout(this.timer);
    this.hide();
  }

  /** Hiện một thông báo bất kỳ (VD: lên cấp) */
  show(tip: Tip): void {
    this.current = tip;
    this.el.textContent = tip.text;
    this.el.classList.toggle("clickable", !!tip.action);
    this.el.classList.add("show");
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hide(), CONFIG.tipMs);
  }

  private hide(): void {
    this.el.classList.remove("show");
    this.current = null;
  }

  /** Lần lượt hết các gợi ý (xáo trộn) rồi mới lặp lại */
  private next(): Tip {
    if (!this.queue.length) this.queue = [...TIPS].sort(() => Math.random() - 0.5);
    return this.queue.pop()!;
  }
}
