import { renderRich, t } from "../i18n";
/**
 * PWA (Phần 55): cài vào màn hình chính, chuẩn bị chơi offline, cập nhật an toàn.
 *
 * - "OFFLINE READY" chỉ hiện khi KIỂM TRA THẬT: service worker đang điều khiển trang + mọi file trong danh sách
 *   (mã game, AI model, WASM, hình, âm thanh) có trong cache + IndexedDB đọc/ghi được. Không đoán.
 * - Không giả thông báo "đã cài": chỉ báo khi trình duyệt phát sự kiện appinstalled, hoặc khi đang chạy standalone.
 * - Cập nhật: bản mới tải đầy đủ ở nền; chỉ hỏi người dùng khi KHÔNG trong ván; không bao giờ tự tải lại giữa ván.
 */
import { createBackup, downloadBlob, restoreBackup } from "./backup";
import { listEvents } from "../theme/events";
import { BASE_URL, assetUrl } from "../baseUrl";

type Platform = "ios" | "android" | "desktop";

export function platform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS 13+ báo là Mac — nhận ra nhờ màn hình cảm ứng
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

export function isStandalone(): boolean {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Trình duyệt trong ứng dụng (Zalo, Facebook, Messenger...) không cài PWA được */
function inAppBrowser(): boolean {
  return /FBAN|FBAV|Instagram|Zalo|Line\/|MicroMessenger|TikTok/i.test(navigator.userAgent);
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaHooks {
  /** true khi đang trong ván (đếm ngược / chơi / tạm dừng / khôi phục camera) — không hỏi cập nhật, không tải lại */
  busy: () => boolean;
  embedded: boolean;
  appVersion: string;
  /** Kiểm tra thêm (Phần 56: ảnh logo / nền / nhân vật của sự kiện đang dùng). Trả về lời báo lỗi, hoặc null nếu đủ. */
  extraCheck?: () => Promise<string | null>;
}

const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const setText = (sel: string, t: string) => all(sel).forEach((e) => (e.textContent = t));

export class Pwa {
  private installEvt: BeforeInstallPromptEvent | null = null;
  private reg: ServiceWorkerRegistration | null = null;
  private ready = false;
  private updateWaiting: ServiceWorker | null = null;
  private reloadPending = false;
  private preparing = false;

  constructor(private readonly hooks: PwaHooks) {}

  get supported(): boolean {
    return "serviceWorker" in navigator && window.isSecureContext && !this.hooks.embedded;
  }

  init(): void {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault(); // tự hiện nút của game thay cho thanh mặc định
      this.installEvt = e as BeforeInstallPromptEvent;
      this.renderInstall();
    });
    window.addEventListener("appinstalled", () => {
      this.installEvt = null;
      this.renderInstall();
      this.status("Đã thêm Punch Calm vào thiết bị. Mở từ biểu tượng trên màn hình chính.");
    });
    all('[data-pwa="install"]').forEach((b) => b.addEventListener("click", () => void this.install()));
    all('[data-pwa="home"]').forEach((b) => b.addEventListener("click", () => void this.install()));
    all('[data-pwa="offline"]').forEach((b) => b.addEventListener("click", () => void this.prepareOffline()));
    document.getElementById("btn-update")?.addEventListener("click", () => this.applyUpdate());
    document.getElementById("btn-update-later")?.addEventListener("click", () => (document.getElementById("update-banner")!.hidden = true));
    this.bindBackup();
    this.renderInstall();
    void this.showStorage();

    if (!this.supported) {
      this.status(
        this.hooks.embedded
          ? "Chơi offline cần mở game trong trình duyệt đầy đủ."
          : !window.isSecureContext
            ? "Chơi offline cần địa chỉ HTTPS."
            : "Trình duyệt này không hỗ trợ chơi offline.",
      );
      all('[data-pwa="offline"]').forEach((b) => ((b as HTMLButtonElement).disabled = true));
      return;
    }
    navigator.serviceWorker.addEventListener("message", (e) => this.onMessage(e.data));
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      // bản mới vừa nhận quyền điều khiển (sau khi người dùng bấm Cập nhật) → tải lại khi không trong ván
      if (!this.reloadPending) return;
      if (!this.hooks.busy()) location.reload();
    });
    // Đã cài / đã chuẩn bị trước đây → đăng ký luôn để có kiểm tra và cập nhật
    // Mở từ màn hình chính (đã cài) → tự chuẩn bị offline luôn, có hiện tiến trình
    void navigator.serviceWorker.getRegistration().then((r) => {
      if (r) void this.register();
      else if (isStandalone()) void this.prepareOffline();
    });
    // kiểm tra cập nhật định kỳ, chỉ ngoài ván chơi
    setInterval(() => {
      if (this.reg && !this.hooks.busy() && navigator.onLine) void this.reg.update().catch(() => {});
    }, 30 * 60_000);
  }

  /** Gọi khi game về màn hình chính / kết thúc ván: lúc an toàn để hỏi / áp dụng cập nhật */
  idle(): void {
    if (this.reloadPending && !this.hooks.busy()) location.reload();
    if (this.updateWaiting) document.getElementById("update-banner")!.hidden = false;
  }

  private status(t: string): void {
    setText('[data-pwa="status"]', t);
  }

  private progress(done: number, total: number | null): void {
    for (const p of all('[data-pwa="progress"]')) {
      p.hidden = total === null;
      if (total) (p.firstElementChild as HTMLElement).style.width = `${Math.round((done / total) * 100)}%`;
    }
  }

  // ---------- cài vào màn hình chính ----------

  private renderInstall(): void {
    const show = !isStandalone() && (!!this.installEvt || platform() === "ios" || inAppBrowser());
    all('[data-pwa="install"]').forEach((b) => (b.hidden = !show));
    all('[data-pwa="home"]').forEach((b) => (b.hidden = isStandalone()));
    if (isStandalone()) this.status(this.ready ? "" : "Đang chạy như ứng dụng. Bấm “Chuẩn bị chơi offline” một lần khi có mạng.");
  }

  private async install(): Promise<void> {
    if (isStandalone()) return;
    if (this.installEvt) {
      const evt = this.installEvt;
      this.installEvt = null;
      await evt.prompt();
      const { outcome } = await evt.userChoice;
      // chỉ báo thành công khi trình duyệt xác nhận (appinstalled); "dismissed" = người dùng huỷ
      if (outcome === "dismissed") this.status("Bạn đã huỷ. Có thể lưu lại bất cứ lúc nào.");
      this.renderInstall();
      return;
    }
    this.openGuide();
  }

  /** Hướng dẫn thủ công theo nền tảng (iPhone/iPad không có nút cài tự động) */
  private openGuide(): void {
    const steps: string[] =
      inAppBrowser()
        ? [t("install.inapp1"), t("install.inapp2"), t("install.inapp3")]
        : platform() === "ios"
          ? [t("install.ios1"), t("install.ios2"), t("install.ios3"), t("install.ios4")]
          : platform() === "android"
            ? [t("install.and1"), t("install.and2"), t("install.and3"), t("install.and4")]
            : [t("install.pc1"), t("install.pc2"), t("install.pc3")];
    const ol = document.querySelector("[data-install-steps]")!;
    ol.replaceChildren(
      ...steps.map((s) => {
        const li = document.createElement("li");
        const sp = document.createElement("span");
        sp.className = "step-text";
        renderRich(sp, s);
        li.append(sp);
        return li;
      }),
    );
    const p = document.getElementById("panel-install")!;
    p.hidden = false;
  }

  // ---------- offline ----------

  private async register(): Promise<ServiceWorkerRegistration | null> {
    if (!this.supported) return null;
    if (this.reg) return this.reg;
    try {
      this.reg = await navigator.serviceWorker.register(assetUrl("sw.js"), { scope: BASE_URL });
    } catch (e) {
      this.status(`Không bật được chế độ offline: ${(e as Error).message}`);
      return null;
    }
    const reg = this.reg;
    const watch = (w: ServiceWorker | null) => {
      if (!w) return;
      w.addEventListener("statechange", () => {
        if (w.state === "installed") {
          if (navigator.serviceWorker.controller) {
            // đã có bản đang chạy → đây là BẢN CẬP NHẬT, đã tải đủ, chờ người dùng đồng ý
            this.updateWaiting = w;
            if (!this.hooks.busy()) document.getElementById("update-banner")!.hidden = false;
          }
        }
        if (w.state === "activated") void this.check();
        if (w.state === "redundant" && !navigator.serviceWorker.controller) {
          this.preparing = false;
          this.progress(0, null);
        }
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) {
      this.updateWaiting = reg.waiting;
      if (!this.hooks.busy()) document.getElementById("update-banner")!.hidden = false;
    }
    watch(reg.installing);
    reg.addEventListener("updatefound", () => watch(reg.installing));
    if (reg.active) void this.check();
    return reg;
  }

  async prepareOffline(): Promise<void> {
    if (this.preparing) return;
    if (!navigator.onLine && !this.reg) {
      this.status("Cần Internet cho lần chuẩn bị đầu tiên.");
      return;
    }
    this.preparing = true;
    this.status("Đang tải tài nguyên chơi offline...");
    this.progress(0, 1);
    // xin lưu trữ bền vững (trình duyệt có thể từ chối — vẫn chạy, chỉ báo rõ)
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* bỏ qua */
    }
    const reg = await this.register();
    if (!reg) {
      this.preparing = false;
      return;
    }
    if (reg.active) {
      // đã cài trước đó: kiểm tra đủ chưa, đồng thời hỏi máy chủ có bản mới không
      await this.check();
      void reg.update().catch(() => {});
      this.preparing = false;
    }
    void this.showStorage();
  }

  private onMessage(d: { type?: string; done?: number; total?: number; message?: string; missing?: string[]; version?: string }): void {
    if (d.type === "precache-progress" && d.total) {
      this.progress(d.done ?? 0, d.total);
      this.status(`Đang tải tài nguyên offline: ${d.done}/${d.total}`);
    } else if (d.type === "precache-done") {
      this.progress(1, 1);
      if (!navigator.serviceWorker.controller) this.status("Đã tải xong, đang kích hoạt...");
    } else if (d.type === "precache-error") {
      this.preparing = false;
      this.progress(0, null);
      this.setReady(false, `Tải tài nguyên offline lỗi (${d.message}). Bản trước (nếu có) vẫn dùng được. Kiểm tra mạng và thử lại.`);
    } else if (d.type === "status") {
      void this.finishCheck(d.missing ?? [], d.total ?? 0, d.version ?? "");
    }
  }

  /** Hỏi service worker xem đủ file chưa (kết quả về qua onMessage → finishCheck) */
  async check(): Promise<void> {
    const sw = navigator.serviceWorker.controller ?? this.reg?.active;
    if (!sw) return;
    sw.postMessage({ type: "STATUS" });
  }

  private async finishCheck(missing: string[], total: number, version: string): Promise<void> {
    this.preparing = false;
    this.progress(0, null);
    let dbOk = false;
    try {
      await listEvents();
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const controlled = !!navigator.serviceWorker.controller;
    const models = missing.filter((m) => m.endsWith(".task") || m.endsWith(".wasm"));
    let extra: string | null = null;
    if (!total) this.setReady(false, "Bản đang chạy chưa có danh sách tài nguyên offline (bản thử nghiệm).");
    else if (missing.length)
      this.setReady(false, `Còn thiếu ${missing.length}/${total} tài nguyên${models.length ? " (gồm mô hình AI)" : ""}. Bấm “Chuẩn bị chơi offline” khi có mạng.`);
    else if (!dbOk) this.setReady(false, "Bộ nhớ trình duyệt bị chặn (chế độ ẩn danh?) — không lưu được sự kiện và kết quả.");
    else if (!controlled) this.setReady(false, "Đã tải đủ. Mở lại game một lần để bật chế độ offline.");
    else if (this.hooks.extraCheck && (extra = await this.hooks.extraCheck().catch((e) => String(e?.message ?? e)))) this.setReady(false, extra);
    else this.setReady(true, `OFFLINE READY ✓ — đủ ${total} tài nguyên (bản ${version}). Có thể tắt mạng và mở game từ màn hình chính.`);
  }

  private setReady(ok: boolean, text: string): void {
    this.ready = ok;
    this.status(text);
    const chip = document.getElementById("chip-ready");
    if (chip) {
      chip.hidden = false;
      chip.dataset.state = ok ? "ok" : "unknown";
      chip.textContent = ok ? "OFFLINE READY" : "Chưa sẵn sàng offline";
    }
  }

  private async showStorage(): Promise<void> {
    const el = all('[data-pwa="storage"]');
    if (!el.length || !navigator.storage?.estimate) return;
    try {
      const [{ usage = 0, quota = 0 }, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? Promise.resolve(false)]);
      const mb = (n: number) => `${(n / 1048576).toFixed(0)} MB`;
      const text = `Đang dùng ${mb(usage)} / còn trống khoảng ${mb(Math.max(0, quota - usage))}. Lưu trữ bền vững: ${persisted ? "đã được cấp" : "chưa được cấp (trình duyệt có thể tự xoá khi máy đầy — hãy sao lưu)"}.`;
      el.forEach((e) => (e.textContent = text));
    } catch {
      /* bỏ qua */
    }
  }

  // ---------- cập nhật ----------

  private applyUpdate(): void {
    if (this.hooks.busy()) return; // tuyệt đối không cập nhật giữa ván
    const w = this.updateWaiting;
    document.getElementById("update-banner")!.hidden = true;
    if (!w) return;
    this.reloadPending = true;
    w.postMessage({ type: "SKIP_WAITING" });
  }

  // ---------- sao lưu ----------

  private bindBackup(): void {
    const st = document.getElementById("backup-status");
    document.getElementById("btn-backup")?.addEventListener("click", async () => {
      try {
        const b = await createBackup(this.hooks.appVersion);
        downloadBlob(b, `punch-calm-sao-luu-${new Date().toISOString().slice(0, 10)}.json`);
        if (st) st.textContent = `Đã tạo file sao lưu (${(b.size / 1048576).toFixed(1)} MB). Hãy cất file ở nơi an toàn (Drive, USB).`;
      } catch (e) {
        if (st) st.textContent = `Không sao lưu được: ${(e as Error).message}`;
      }
    });
    const input = document.getElementById("restore-file") as HTMLInputElement | null;
    input?.addEventListener("change", async () => {
      const f = input.files?.[0];
      input.value = "";
      if (!f) return;
      if (this.hooks.busy()) {
        if (st) st.textContent = "Không khôi phục khi đang chơi.";
        return;
      }
      try {
        const r = await restoreBackup(f);
        if (st)
          st.textContent = `Đã khôi phục ${r.events} sự kiện, ${r.characters} nhân vật thư viện, ${r.assets} ảnh, ${r.plays} lượt chơi${r.skippedPlays ? ` (bỏ qua ${r.skippedPlays} lượt đã có)` : ""}. Tải lại trang để áp dụng.`;
      } catch (e) {
        if (st) st.textContent = `Không khôi phục được: ${(e as Error).message}`;
      }
    });
  }
}
