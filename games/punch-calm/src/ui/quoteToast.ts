import { CONFIG } from "../config";

export class QuoteToast {
  private timer = 0;
  constructor(private readonly el: HTMLElement) {}

  show(text: string): void {
    this.el.textContent = text;
    this.el.classList.add("show");
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove("show"), CONFIG.quoteMs);
  }

  /** Ẩn ngay (VD khi có thông báo combo — câu trích dẫn không được tranh chỗ) */
  hide(): void {
    window.clearTimeout(this.timer);
    this.el.classList.remove("show");
  }
}
