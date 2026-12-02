/**
 * NHẬT KÝ CHẨN ĐOÁN + PHỤC HỒI PHIÊN (rc.8).
 * - Ghi CỤC BỘ (localStorage), vòng tròn tối đa MAX_ENTRIES mục / MAX_BYTES; không ảnh camera, không dữ liệu cá nhân,
 *   không gửi lên máy chủ. Người dùng tự "Xuất log kỹ thuật" (tải tệp JSON / sao chép) để gửi kỹ thuật viên.
 * - Mỗi giai đoạn khởi động/chơi được đánh dấu TRƯỚC khi làm việc nặng. iOS có thể kết thúc tiến trình WebContent mà
 *   JavaScript không nhận được sự kiện nào → lần mở sau đọc dấu cuối cùng để biết trang bị đóng ở giai đoạn nào
 *   (bằng chứng thay cho phỏng đoán) và chọn cấu hình an toàn hơn. KHÔNG tự tải lại trang.
 */
export type Phase =
  | "APP_READY"
  | "PERMISSION_REQUESTED"
  | "CAMERA_READY"
  | "MODEL_LOADING"
  | "MODEL_READY"
  | "AI_WARMUP"
  | "CALIBRATION_READY"
  | "PLAY_READY"
  | "PLAYING"
  | "IDLE";

/** Các giai đoạn "nặng": trang bị đóng đột ngột trong lúc này được coi là sự cố (crash / bị hệ điều hành giết) */
export const HEAVY: ReadonlySet<Phase> = new Set(["CAMERA_READY", "MODEL_LOADING", "MODEL_READY", "AI_WARMUP", "CALIBRATION_READY", "PLAY_READY", "PLAYING"]);

const LOG_KEY = "pc.diag.log";
const SES_KEY = "pc.diag.session";
const CRASH_KEY = "pc.diag.crashes";
const MAX_ENTRIES = 250;
const MAX_BYTES = 120_000;
/** Sự cố cách đây lâu hơn chừng này không còn ảnh hưởng tới cấu hình */
const CRASH_WINDOW_MS = 30 * 60_000;

export interface Session {
  id: string;
  startedAt: number;
  phase: Phase;
  at: number;
  /** true = trang được ẩn / đóng bình thường (pagehide, chuyển app) — không tính là sự cố */
  clean: boolean;
  profile?: string;
  delegate?: string;
  build?: string;
  checkpoint?: Record<string, unknown>;
}

export interface LogEntry {
  t: number;
  /** ms kể từ lúc trang khởi động */
  ms: number;
  type: string;
  data?: Record<string, unknown>;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const mem = new Map<string, string>();
const memStore: Store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };

export class Diag {
  readonly bootAt = Date.now();
  private readonly t0 = typeof performance !== "undefined" ? performance.now() : 0;
  private buf: LogEntry[] = [];
  /** mục mới sinh ở tab hiện tại, chưa gộp vào localStorage — tránh tab cũ (/diag) ghi đè mất log của tab game */
  private pending: LogEntry[] = [];
  private ses: Session;
  /** phiên trước bị đóng đột ngột (null nếu không) */
  readonly previous: Session | null = null;
  private phaseAt = new Map<Phase, number>();
  private lastPhaseMs = 0;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  readonly counts = { cameraOpens: 0, modelsCreated: 0, modelsClosed: 0 };

  constructor(
    private readonly store: Store = safeStore(),
    readonly build = "",
  ) {
    try {
      this.buf = JSON.parse(store.getItem(LOG_KEY) ?? "[]");
      if (!Array.isArray(this.buf)) this.buf = [];
    } catch {
      this.buf = [];
    }
    let prev: Session | null = null;
    try {
      prev = JSON.parse(store.getItem(SES_KEY) ?? "null");
    } catch {
      prev = null;
    }
    if (prev && !prev.clean && HEAVY.has(prev.phase) && this.bootAt - prev.at < CRASH_WINDOW_MS) {
      this.previous = prev;
      const list = this.crashTimes().concat(prev.at);
      this.store.setItem(CRASH_KEY, JSON.stringify(list.slice(-10)));
    }
    this.ses = { id: Math.random().toString(36).slice(2, 10), startedAt: this.bootAt, phase: "APP_READY", at: this.bootAt, clean: false, build };
    this.saveSession();
    if (this.previous)
      this.event("previous_session_terminated", {
        lastPhase: this.previous.phase,
        lastPhaseAgoS: Math.round((this.bootAt - this.previous.at) / 1000),
        sessionAgeS: Math.round((this.previous.at - this.previous.startedAt) / 1000),
        profile: this.previous.profile,
        delegate: this.previous.delegate,
        build: this.previous.build,
        checkpoint: this.previous.checkpoint,
      });
  }

  /** Số lần trang bị đóng đột ngột trong 30 phút gần nhất (kể cả lần vừa phát hiện) */
  recoveryLevel(): number {
    return this.crashTimes().length;
  }

  private crashTimes(): number[] {
    try {
      const a = JSON.parse(this.store.getItem(CRASH_KEY) ?? "[]");
      return Array.isArray(a) ? a.filter((x) => typeof x === "number" && this.bootAt - x < CRASH_WINDOW_MS) : [];
    } catch {
      return [];
    }
  }

  /** Người dùng / kỹ thuật viên xoá dấu sự cố (VD: sau khi đã cập nhật bản sửa) */
  clearCrashes(): void {
    this.store.removeItem(CRASH_KEY);
    this.event("crash_marks_cleared");
  }

  nowMs(): number {
    return Math.round((typeof performance !== "undefined" ? performance.now() : 0) - this.t0);
  }

  event(type: string, data?: Record<string, unknown>): void {
    const entry: LogEntry = { t: Date.now(), ms: this.nowMs(), type, ...(data ? { data } : {}) };
    this.buf.push(entry);
    if (this.buf.length > MAX_ENTRIES) this.buf.splice(0, this.buf.length - MAX_ENTRIES);
    this.pending.push(entry);
    if (this.pending.length > MAX_ENTRIES) this.pending.splice(0, this.pending.length - MAX_ENTRIES);
    this.scheduleFlush();
  }

  /**
   * Đánh dấu giai đoạn — ghi NGAY (đồng bộ) trước khi làm việc nặng, để nếu tiến trình bị giết thì dấu vẫn còn.
   * Trả về thời gian (ms) từ giai đoạn trước.
   */
  phase(p: Phase, extra?: Record<string, unknown>): number {
    const now = this.nowMs();
    const dt = now - this.lastPhaseMs;
    this.lastPhaseMs = now;
    this.phaseAt.set(p, now);
    this.ses.phase = p;
    this.ses.at = Date.now();
    this.ses.clean = false;
    if (extra?.profile) this.ses.profile = String(extra.profile);
    if (extra?.delegate) this.ses.delegate = String(extra.delegate);
    this.saveSession();
    this.event("phase", { phase: p, sinceBootMs: now, sincePrevMs: dt, ...extra });
    this.flush();
    return dt;
  }

  phaseTime(p: Phase): number | undefined {
    return this.phaseAt.get(p);
  }

  get currentPhase(): Phase {
    return this.ses.phase;
  }

  /** Lưu điểm / trạng thái ván (gọi thưa, VD 2 giây/lần) — còn lại sau khi trang bị đóng đột ngột */
  checkpoint(data: Record<string, unknown>): void {
    this.ses.checkpoint = data;
    this.ses.at = Date.now();
    this.saveSession();
  }

  /** Trang bị ẩn / đóng bình thường → không tính là sự cố */
  markClean(reason: string): void {
    this.ses.clean = true;
    this.ses.at = Date.now();
    this.saveSession();
    this.event("page_hidden", { reason, phase: this.ses.phase });
    this.flush();
  }

  markActive(): void {
    if (!this.ses.clean) return;
    this.ses.clean = false;
    this.ses.at = Date.now();
    this.saveSession();
    this.event("page_visible", { phase: this.ses.phase });
  }

  setInfo(k: "profile" | "delegate", v: string): void {
    this.ses[k] = v;
    this.saveSession();
  }

  entries(): readonly LogEntry[] {
    return this.buf;
  }

  /** Nội dung "Xuất log kỹ thuật" */
  export(extra: Record<string, unknown> = {}): string {
    this.flush();
    return JSON.stringify(
      {
        kind: "punchcalm-diag",
        exportedAt: new Date().toISOString(),
        build: this.build,
        session: this.ses,
        previous: this.previous,
        recoveryLevel: this.recoveryLevel(),
        counts: this.counts,
        ...extra,
        log: this.buf,
      },
      null,
      1,
    );
  }

  clearLog(): void {
    this.buf = [];
    this.pending = [];
    this.store.removeItem(LOG_KEY);
  }

  private saveSession(): void {
    try {
      this.store.setItem(SES_KEY, JSON.stringify(this.ses));
    } catch {
      /* đầy bộ nhớ: bỏ qua */
    }
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      const ric = (globalThis as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
      if (ric) ric(() => this.flush(), { timeout: 2000 });
      else this.flush();
    }, 5000);
  }

  private readStoredLog(): LogEntry[] | null {
    try {
      const raw = this.store.getItem(LOG_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  flush(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    try {
      const stored = this.readStoredLog();
      // Không có mục mới ở tab hiện tại → chỉ đồng bộ bản mới nhất từ các tab khác, KHÔNG ghi đè localStorage
      if (this.pending.length === 0) {
        if (stored) this.buf = stored.slice(-MAX_ENTRIES);
        return;
      }
      const merged = (stored ?? []).concat(this.pending);
      this.pending = [];
      if (merged.length > 1) merged.sort((a, b) => a.t - b.t);
      if (merged.length > MAX_ENTRIES) merged.splice(0, merged.length - MAX_ENTRIES);
      let s = JSON.stringify(merged);
      while (s.length > MAX_BYTES && merged.length > 20) {
        merged.splice(0, Math.ceil(merged.length / 4));
        s = JSON.stringify(merged);
      }
      this.buf = merged;
      this.store.setItem(LOG_KEY, s);
    } catch {
      /* đầy bộ nhớ: bỏ qua */
    }
  }
}

function safeStore(): Store {
  try {
    const s = globalThis.localStorage;
    s.setItem("pc.t", "1");
    s.removeItem("pc.t");
    return s;
  } catch {
    return memStore;
  }
}

