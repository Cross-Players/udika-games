import { UI_FONT } from "./fonts";
import type { CameraInput } from "../input/cameraInput";
import { latency } from "../input/latency";
import { issueHelp, judgeQuality } from "../input/quality";
import { candidates, DEFAULT_ZONE, torso, type Body } from "../input/playerLock";
import { loadStation, saveStation, type StationConfig } from "../input/station";
import { cameraPreference, setCameraPreference } from "../input/camera";
import { recentProblems } from "../telemetry/errorLog";
import { hasStaffPin, setStaffPin, validPin, lockStaffNow } from "./staffPin";
import { MOTIONS, MotionEngine, canStartMode, recognitionState, type MotionEvent } from "../motion/motion";
import { downloadPackage, pendingPlays, serverEvents, stationLogin, stationLogout, stationToken, syncNow } from "../sync/sync";

/**
 * CAMERA DIAGNOSTICS (kiểm tra camera AI — giai đoạn 8) + THIẾT LẬP TRẠM (làm một lần trước sự kiện).
 * Chỉ dành cho kỹ thuật viên; ở chế độ thi chính thức thì nút mở bị ẩn.
 * Không ghi hình, không gửi hình đi đâu: chỉ hiện số đo tại chỗ.
 */
export class Diagnostics {
  readonly root: HTMLElement;
  private view: HTMLCanvasElement;
  private info: HTMLElement;
  private timer = 0;
  private raf = 0;
  private cfg: StationConfig = loadStation();
  private dragging = -1;
  /** MOTION LAB: thử từng động tác với khung xương thật của người trong vùng chơi (không tính điểm) */
  private motion = new MotionEngine();
  private motionLog: MotionEvent[] = [];

  constructor(
    private readonly getCamera: () => CameraInput | null,
    private readonly ensureCamera: () => Promise<CameraInput>,
  ) {
    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };
    this.root = mk("div", "dg-root");
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-label", "Kiểm tra camera");
    const head = mk("div", "dg-head");
    head.append(mk("b", "", "🩺 KIỂM TRA CAMERA & THIẾT LẬP TRẠM"));
    const close = mk("button", "dg-close", "✕");
    close.setAttribute("aria-label", "Đóng");
    close.onclick = () => this.close();
    head.append(close);
    this.view = mk("canvas", "dg-view");
    this.info = mk("div", "dg-info");
    const btn = (label: string, fn: () => void) => {
      const b = mk("button", "", label);
      b.type = "button";
      b.onclick = fn;
      return b;
    };
    const check = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const l = mk("label", "st-check");
      const c = mk("input");
      c.type = "checkbox";
      c.checked = get();
      c.onchange = () => {
        set(c.checked);
        saveStation(this.cfg);
      };
      l.append(c, ` ${label}`);
      return l;
    };
    const res = mk("select");
    res.append(new Option("Tự động (ưu tiên 1280×720 @ 60)", "auto"), new Option("Máy yếu (640×480 @ 30)", "low"));
    res.value = cameraPreference();
    res.onchange = () => setCameraPreference(res.value as "auto" | "low");
    const resRow = mk("label", "st-row");
    resRow.append(mk("span", "", "Cấu hình camera (áp dụng khi mở lại camera)"), res);
    const station = mk("input");
    station.placeholder = "VD: TRAM-1";
    station.value = this.cfg.stationId;
    station.onchange = () => {
      this.cfg.stationId = station.value.replace(/[^\w-]/g, "").slice(0, 24);
      saveStation(this.cfg);
    };
    const stRow = mk("label", "st-row");
    stRow.append(mk("span", "", "Mã trạm (để gộp kết quả nhiều trạm)"), station);
    const tools = mk("div", "dg-tools");
    tools.append(
      btn("▶ Bật camera để kiểm tra", () => void this.ensureCamera().then(() => this.say("Camera + AI đã chạy (chế độ chờ)."), (e) => this.say(String(e?.message ?? e)))),
      btn("✓ Đặt làm chuẩn hình (khi hình đang đạt)", () => this.setBaseline()),
      btn("Bỏ chuẩn hình", () => {
        this.cfg.baseline = null;
        saveStation(this.cfg);
        this.say("Đã bỏ chuẩn — chỉ báo khi hình tối / mờ rõ ràng.");
      }),
      btn("↺ Vùng chơi mặc định", () => {
        this.cfg.zone = DEFAULT_ZONE.map((p) => [p[0], p[1]] as [number, number]);
        saveStation(this.cfg);
        this.applyZone();
      }),
      resRow,
      stRow,
      check("Chế độ trạm mini game (camera + AI bật sẵn, CHƠI NGAY một chạm, tự về chờ người sau; luôn dùng nhận diện Pose có khoá 1 người chơi)", () => this.cfg.stationMode, (v) => (this.cfg.stationMode = v)),
      check("Thi chính thức: tắt chế độ kỹ thuật (Shift+D), không cho chơi bằng chuột / chạm", () => this.cfg.official, (v) => (this.cfg.official = v)),
      btn(hasStaffPin() ? "🔒 Đổi / bỏ PIN nhân viên" : "🔒 Đặt PIN nhân viên", async () => {
        const v = prompt("PIN nhân viên mới (4–8 chữ số). Để trống = bỏ PIN.\nPIN chặn khách tự mở Studio / Kiểm tra camera trên máy trạm — không phải bảo mật dữ liệu.");
        if (v === null) return;
        if (v.trim() === "") {
          await setStaffPin(null);
          return this.say("Đã bỏ PIN nhân viên.");
        }
        if (!validPin(v.trim())) return this.say("PIN phải gồm 4–8 chữ số.");
        await setStaffPin(v.trim());
        this.say("Đã đặt PIN nhân viên. Studio và Kiểm tra camera sẽ hỏi PIN.");
      }),
      this.serverBox(),
      mk("p", "hint", "Kéo 4 góc vàng trên khung camera để đặt VÙNG CHƠI: chỉ người đứng trong vùng mới được chọn làm người chơi. Đặt một lần cho trạm; người chơi không phải chỉnh gì."),
    );
    this.root.append(head, mk("div", "dg-body"), tools);
    this.root.querySelector(".dg-body")!.append(this.view, this.info);
    this.bindZoneDrag();
    document.body.append(this.root);
  }

  /** Kết nối máy chủ: đăng nhập trạm, tải gói sự kiện về máy (chơi offline), đồng bộ kết quả (idempotent) */
  private serverBox(): HTMLElement {
    const box = document.createElement("fieldset");
    box.className = "dg-server";
    const lg = document.createElement("legend");
    lg.textContent = "Máy chủ: tải gói sự kiện & đồng bộ kết quả";
    const st = document.createElement("p");
    st.className = "hint";
    const body = document.createElement("div");
    body.className = "dg-tools";
    const refresh = async () => {
      const left = (await pendingPlays().catch(() => [])).length;
      st.textContent = stationToken() ? `Đã đăng nhập trạm · ${left} lượt chờ đồng bộ ${navigator.onLine ? "" : "(đang offline — sẽ tự gửi khi có mạng)"}` : "Chưa đăng nhập máy chủ — game vẫn chơi và lưu offline bình thường.";
      body.replaceChildren();
      if (!stationToken()) {
        const em = Object.assign(document.createElement("input"), { type: "email", placeholder: "email tài khoản trạm" });
        const pw = Object.assign(document.createElement("input"), { type: "password", placeholder: "mật khẩu", autocomplete: "current-password" });
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = "Đăng nhập trạm";
        b.onclick = async () => {
          try {
            await stationLogin(em.value, pw.value);
            this.say("Đã đăng nhập máy chủ.");
          } catch (e) {
            this.say((e as Error).message);
          }
          void refresh();
        };
        body.append(em, pw, b);
        return;
      }
      const sel = document.createElement("select");
      try {
        for (const e of await serverEvents()) sel.append(new Option(`${e.name}${e.client ? ` · ${e.client}` : ""}`, e.id));
      } catch (e) {
        this.say((e as Error).message);
      }
      const dl = document.createElement("button");
      dl.type = "button";
      dl.textContent = "⬇️ Tải gói sự kiện về máy (chơi offline)";
      dl.onclick = async () => {
        try {
          const ev = await downloadPackage(sel.value);
          this.say(`Đã tải “${ev.name}” — ${ev.modes.filter((m) => m.enabled).length} chế độ. Tải lại trang để áp dụng.`);
        } catch (e) {
          this.say((e as Error).message);
        }
      };
      const sy = document.createElement("button");
      sy.type = "button";
      sy.textContent = "⇅ Đồng bộ kết quả ngay";
      sy.onclick = async () => {
        try {
          const r = await syncNow(this.cfg.stationId);
          this.say(`Gửi ${r.sent} lượt: mới ${r.accepted}, trùng (đã có) ${r.duplicates}, bị từ chối ${r.rejected}. Còn chờ ${r.left}.`);
        } catch (e) {
          this.say(`Chưa đồng bộ được: ${(e as Error).message}. Kết quả vẫn an toàn trên máy.`);
        }
        void refresh();
      };
      const out = document.createElement("button");
      out.type = "button";
      out.textContent = "Đăng xuất trạm";
      out.onclick = () => {
        stationLogout();
        void refresh();
      };
      body.append(sel, dl, sy, out);
    };
    void refresh();
    box.append(lg, st, body);
    return box;
  }

  private say(t: string): void {
    const p = this.root.querySelector(".dg-msg") ?? this.root.querySelector(".dg-tools")!.appendChild(Object.assign(document.createElement("p"), { className: "dg-msg" }));
    p.textContent = t;
  }

  open(): void {
    this.cfg = loadStation();
    this.root.hidden = false;
    this.timer = window.setInterval(() => this.renderInfo(), 500);
    this.renderInfo();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.paint();
    };
    loop();
  }

  close(): void {
    lockStaffNow();
    this.root.hidden = true;
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
  }

  private applyZone(): void {
    const c = this.getCamera();
    if (c) c.lock.zone = this.cfg.zone;
  }

  private setBaseline(): void {
    const c = this.getCamera();
    const st = c?.lastStats;
    if (!st) return this.say("Chưa có hình — bấm “Bật camera để kiểm tra” trước.");
    const v = judgeQuality(st, null);
    if (!v.ok) return this.say(`Hình hiện tại chưa đạt (${v.issues.map((i) => issueHelp(i)).join(" ")}) — sửa trước rồi mới đặt chuẩn.`);
    this.cfg.baseline = { sharpness: st.sharpness, brightness: st.brightness };
    saveStation(this.cfg);
    this.say(`Đã đặt chuẩn hình của trạm (độ nét ${st.sharpness.toFixed(0)}, độ sáng ${st.brightness.toFixed(0)}). Từ giờ hình mờ hơn 35% chuẩn sẽ bị tạm dừng tính điểm.`);
  }

  private renderInfo(): void {
    const c = this.getCamera();
    const r = latency.report();
    const f = (x: { avg: number; p95: number } | null) => (x ? `${x.avg.toFixed(0)} ms (p95 ${x.p95.toFixed(0)})` : "—");
    const inf = c?.info;
    const st = c?.lastStats;
    const q = st ? judgeQuality(st, loadStation().baseline) : null;
    const bodies = c?.bodies ?? [];
    const cand = candidates(bodies, this.cfg.zone);
    const lock = c?.lock;
    const hands = c?.hands ?? [];
    const rows: [string, string, ("ok" | "bad" | "")?][] = [
      ["Camera", inf ? `${inf.label || "?"}${inf.facing ? ` (${inf.facing})` : ""}` : "chưa bật", inf ? "ok" : "bad"],
      ["Độ phân giải", inf ? `${inf.width}×${inf.height}, khai báo ${inf.frameRate} fps` : "—"],
      ["FPS camera thật", r.camFps ? `${r.camFps} fps` : "—", r.camFps >= 30 ? "ok" : r.camFps ? "bad" : ""],
      ["FPS AI thật", r.aiFps ? `${r.aiFps} fps · bỏ ${r.skipped} khung cũ` : "—", r.aiFps >= 24 ? "ok" : r.aiFps ? "bad" : ""],
      ["Model AI", c?.modelReady ? `${c.mode === "pose" ? "Pose (cổ tay, găng)" : "Hand (khớp ngón)"} · ${c.delegate} · ${c.modelSource === "local" ? "offline" : "CDN"}` : "chưa tải", c?.modelReady ? "ok" : "bad"],
      ["Thời gian AI / khung", f(r.inference), r.inference && r.inference.p95 < 40 ? "ok" : r.inference ? "bad" : ""],
      ["Khung → cộng điểm", f(r.punchToHit), r.punchToHit && r.punchToHit.p95 <= 150 ? "ok" : r.punchToHit ? "bad" : ""],
      ["Độ sáng", st ? st.brightness.toFixed(0) : "—", q ? (q.issues.some((i) => i === "dark" || i === "bright") ? "bad" : "ok") : ""],
      ["Độ nét", st ? `${st.sharpness.toFixed(0)}${loadStation().baseline ? ` / chuẩn ${loadStation().baseline!.sharpness.toFixed(0)}` : " (chưa đặt chuẩn)"}` : "—", q ? (q.issues.includes("blurry") ? "bad" : "ok") : ""],
      ["Chất lượng hình", q ? (q.ok ? "ĐẠT" : q.issues.map((i) => issueHelp(i)).join(" ")) : "—", q ? (q.ok ? "ok" : "bad") : ""],
      ["Người trong khung", !c ? "—" : c.multiPerson ? `${bodies.length} (trong vùng chơi: ${cand.length})` : "chế độ tay trần — không phân biệt người", !c ? "" : c.multiPerson ? (cand.length === 1 ? "ok" : "bad") : "bad"],
      ["Người chơi", lock ? { idle: "chưa khoá (chờ)", locked: `đã khoá · mã phiên ${lock.activeId}`, lost: "đang mất dấu", expired: "mất dấu lâu — cần khoá lại" }[lock.state] : "—", lock?.state === "locked" ? "ok" : ""],
      ["Tay trái", hands.some((h) => h.hand === "left") ? "đang theo dõi" : "không thấy", hands.some((h) => h.hand === "left") ? "ok" : ""],
      ["Tay phải", hands.some((h) => h.hand === "right") ? "đang theo dõi" : "không thấy", hands.some((h) => h.hand === "right") ? "ok" : ""],
      ["Cổng tính điểm", c?.trackBlock ? `ĐANG CHẶN: ${c.trackBlock.reason}` : "mở", c?.trackBlock ? "bad" : "ok"],
      ["Khung nhìn thấy", { full: "TOÀN THÂN (đủ cho nhảy / nghiêng / cúi)", upper: "THÂN TRÊN (đủ cho đấm / vung tay / nghiêng đầu)", none: "không thấy người" }[this.motion.last.visible], this.motion.last.visible === "none" ? "bad" : "ok"],
      ["Bắt đầu trò toàn thân?", canStartMode(cand.length === 1 ? cand[0] : null, "full").ok ? "được" : canStartMode(cand.length === 1 ? cand[0] : null, "full").reason, canStartMode(cand.length === 1 ? cand[0] : null, "full").ok ? "ok" : "bad"],
      ["Trạng thái nhận diện", recognitionState({ qualityOk: q ? q.ok : false, qualityMarginal: false, lock: lock?.state ?? "idle", hasNeededPoints: this.motion.last.visible !== "none" }), ""],
      ["Motion Lab — đang thực hiện", this.motion.last.active.map((m) => MOTIONS[m].vi).join(", ") || "—"],
      ["Motion Lab — vừa nhận", this.motionLog.map((m) => `${MOTIONS[m.id].vi} (${Math.round(m.confidence * 100)}%)`).join(" · ") || "— (thử giơ tay, nghiêng, nhảy...)"],
      ["Mạng", navigator.onLine ? "online" : "offline (game vẫn chơi được)"],
      ["Lỗi gần đây", recentProblems().join(" | ") || "không có"],
    ];
    this.info.replaceChildren(
      ...rows.map(([k, v, s]) => {
        const d = document.createElement("div");
        d.className = `dg-row ${s ?? ""}`;
        const a = document.createElement("span");
        a.textContent = k;
        const b = document.createElement("b");
        b.textContent = v;
        d.append(a, b);
        return d;
      }),
    );
  }

  /** Khung camera (lật gương) + vùng chơi + khung xương mọi người: xanh = người chơi / ứng viên, xám = người xem */
  private paint(): void {
    const cv = this.view;
    const w = cv.clientWidth || 480;
    const h = cv.clientHeight || 270;
    if (cv.width !== w) {
      cv.width = w;
      cv.height = h;
    }
    const ctx = cv.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    const c = this.getCamera();
    const v = c?.video;
    if (v && v.readyState >= 2) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(v, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = "#1e0b4b";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#c4b5fd";
      ctx.font = `16px ${UI_FONT}`;
      ctx.fillText("Camera chưa bật", 16, 28);
    }
    const z = this.cfg.zone;
    ctx.fillStyle = "rgba(255,204,41,.12)";
    ctx.strokeStyle = "#ffcc29";
    ctx.lineWidth = 3;
    ctx.beginPath();
    z.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const [x, y] of z) {
      ctx.fillStyle = "#ffcc29";
      ctx.beginPath();
      ctx.arc(x * w, y * h, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    const cands = candidates(c?.bodies ?? [], z);
    const inZone = new Set(cands);
    for (const b of c?.bodies ?? []) this.paintBody(ctx, b, w, h, inZone.has(b));
    // Motion Lab: chỉ khi đúng MỘT người trong vùng (giống luật khoá người chơi)
    const ev = this.motion.update(cands.length === 1 ? cands[0] : null, performance.now());
    if (ev.length) this.motionLog = [...ev, ...this.motionLog].slice(0, 6);
  }

  private paintBody(ctx: CanvasRenderingContext2D, b: Body, w: number, h: number, cand: boolean): void {
    const col = cand ? "#22c55e" : "#94a3b8";
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    const seg = (a: { x: number; y: number; v: number }, c: { x: number; y: number; v: number }) => {
      if (a.v < 0.3 || c.v < 0.3) return;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(c.x * w, c.y * h);
      ctx.stroke();
    };
    seg(b.shoulderL, b.shoulderR);
    seg(b.shoulderL, b.elbowL);
    seg(b.elbowL, b.wristL);
    seg(b.shoulderR, b.elbowR);
    seg(b.elbowR, b.wristR);
    const e = b.extra;
    if (e) {
      seg(b.shoulderL, e.hipL);
      seg(b.shoulderR, e.hipR);
      seg(e.hipL, e.hipR);
      seg(e.hipL, e.kneeL);
      seg(e.kneeL, e.ankleL);
      seg(e.hipR, e.kneeR);
      seg(e.kneeR, e.ankleR);
      seg(e.earL, e.earR);
    }
    for (const f of [b.fistL, b.fistR]) {
      if (!f) continue;
      ctx.fillStyle = cand ? "rgba(255,204,41,.8)" : "rgba(148,163,184,.6)";
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, Math.max(6, f.size * w * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    const t = torso(b);
    if (t) {
      ctx.fillStyle = col;
      ctx.font = `bold 13px ${UI_FONT}`;
      ctx.fillText(cand ? "ứng viên" : "người xem", t.x * w - 24, t.y * h - 10);
    }
  }

  private bindZoneDrag(): void {
    const pos = (e: PointerEvent) => {
      const r = this.view.getBoundingClientRect();
      return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    };
    this.view.addEventListener("pointerdown", (e) => {
      const p = pos(e);
      const r = this.view.getBoundingClientRect();
      this.dragging = this.cfg.zone.findIndex(([x, y]) => Math.hypot((x - p.x) * r.width, (y - p.y) * r.height) < 22);
      if (this.dragging >= 0) this.view.setPointerCapture(e.pointerId);
    });
    this.view.addEventListener("pointermove", (e) => {
      if (this.dragging < 0) return;
      const p = pos(e);
      const z = this.cfg.zone.map((q) => [q[0], q[1]] as [number, number]);
      z[this.dragging] = [p.x, p.y];
      this.cfg.zone = z;
    });
    const up = () => {
      if (this.dragging < 0) return;
      this.dragging = -1;
      saveStation(this.cfg);
      this.applyZone();
    };
    this.view.addEventListener("pointerup", up);
    this.view.addEventListener("pointercancel", up);
  }
}
