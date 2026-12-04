import "../net/installGuard";
/**
 * TRANG CHẨN ĐOÁN CAMERA (rc.8) — kiểm thử riêng từng phần để cô lập nguyên nhân trang bị đóng trên iPhone / trình duyệt nhúng:
 * A camera · B AI Hand · C AI Pose · D Hand+Pose · E đồ hoạ · F/G vào game với cấu hình SAFE / HIGH · H Arena · I Show Control.
 * Mỗi bài ghi dấu giai đoạn TRƯỚC khi chạy (nếu tiến trình bị giết, lần mở sau thấy bài nào gây sự cố).
 * Không lưu / gửi hình ảnh camera.
 */
import { bootPerf, diag, env, getCaps, BUILD_ID, currentProfile, profileReason } from "../perf/runtime";
import { cameraPlayable } from "../env/capabilities";
import { openCamera, stopCamera, streamInfo } from "../input/camera";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const D = diag();
bootPerf();
const video = $<HTMLVideoElement>("v");
const cv = $<HTMLCanvasElement>("cv");
const res = $("res");
let stream: MediaStream | null = null;
let busy = false;

$("build").textContent = `Build: ${BUILD_ID} · Hồ sơ: ${currentProfile().name}${currentProfile().delegate === "CPU" ? " + AI CPU" : ""} (${profileReason()})`;

function row(k: string, v: unknown, cls = ""): string {
  return `<tr><td>${k}</td><td class="${cls}">${String(v)}</td></tr>`;
}
function renderEnv(): void {
  const c = getCaps();
  const p = cameraPlayable(c);
  $("env").innerHTML = [
    row("Trình duyệt nhúng", env.inApp ?? "không (trình duyệt thường)"),
    row("Hệ điều hành", env.osVersion || (env.ios ? "iOS" : env.android ? "Android" : "máy tính")),
    row("WebView iOS", env.iosWebView ? "có" : "không"),
    row("HTTPS (secure context)", c.secureContext ? "có" : "KHÔNG", c.secureContext ? "ok" : "bad"),
    row("Camera (getUserMedia)", c.getUserMedia ? "có" : "KHÔNG", c.getUserMedia ? "ok" : "bad"),
    row("Khung hình video (rVFC)", c.videoFrameCallback ? "có" : "không (dùng rAF)", c.videoFrameCallback ? "ok" : "warn"),
    row("WebAssembly / SIMD", `${c.wasm ? "có" : "KHÔNG"} / ${c.wasmSimd ? "có" : "không"}`, c.wasm ? (c.wasmSimd ? "ok" : "warn") : "bad"),
    row("WebGL2", c.webgl2 ? "có" : "không (AI chạy CPU)", c.webgl2 ? "ok" : "warn"),
    row("Web Worker / WebSocket", `${c.worker ? "có" : "không"} / ${c.websocket ? "có" : "không"}`),
    row("Lưu trữ cục bộ", c.storage ? "có" : "không (log chỉ trong phiên)", c.storage ? "ok" : "warn"),
    row("CPU lõi / RAM", `${c.cores || "?"} / ${c.memoryGB ? c.memoryGB + " GB" : "?"}`),
    row("Màn hình / DPR", `${c.screen} / ${c.dpr}`),
    row("Chơi camera tại đây?", p.ok ? "ĐỦ ĐIỀU KIỆN" : `thiếu: ${p.missing.join(", ")}`, p.ok ? "ok" : "bad"),
  ].join("");
  const pv = D.previous;
  $("prev").innerHTML = pv
    ? `<div class="banner">⚠ Lần trước trang bị đóng đột ngột ở giai đoạn <b>${pv.phase}</b> (sau ${Math.round((pv.at - pv.startedAt) / 1000)} s, hồ sơ ${pv.profile ?? "?"}, AI ${pv.delegate ?? "?"}${pv.checkpoint ? `, ${JSON.stringify(pv.checkpoint)}` : ""}). Số lần trong 30 phút: ${D.recoveryLevel()}.</div>`
    : "";
}
function show(id: string, html: string, cls = ""): void {
  let el = document.getElementById(`r-${id}`);
  if (!el) {
    el = document.createElement("div");
    el.id = `r-${id}`;
    res.prepend(el);
  }
  el.className = cls;
  el.innerHTML = html;
}
function renderLog(): void {
  $<HTMLTextAreaElement>("log").value = exportText();
}
function exportText(): string {
  return D.export({ env, caps: getCaps(), profile: currentProfile(), reason: profileReason() });
}

async function ensureCamera(): Promise<void> {
  if (stream && stream.getVideoTracks().some((t) => t.readyState === "live")) return;
  stream = await openCamera(video, undefined);
}
function releaseCamera(): void {
  stopCamera(stream);
  stream = null;
  video.srcObject = null;
}
/** đếm khung camera thật trong ms */
function measureCamera(ms: number): Promise<number> {
  return new Promise((resolve) => {
    let n = 0;
    const t0 = performance.now();
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => void };
    const step = () => {
      n++;
      if (performance.now() - t0 < ms) v.requestVideoFrameCallback ? v.requestVideoFrameCallback(step) : requestAnimationFrame(step);
      else resolve((n * 1000) / (performance.now() - t0));
    };
    v.requestVideoFrameCallback ? v.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  });
}
async function runAI(modes: ("hand" | "pose")[], ms: number): Promise<string> {
  const { createTracker } = await import("../input/handTracker");
  const cpu = currentProfile().delegate === "CPU";
  const trackers = [];
  const parts: string[] = [];
  try {
    for (const m of modes) {
      D.phase("MODEL_LOADING", { test: true, mode: m, delegate: cpu ? "CPU" : "GPU" });
      const t0 = performance.now();
      const tr = await createTracker(m, cpu, 1);
      D.counts.modelsCreated++;
      const load = Math.round(performance.now() - t0);
      D.phase("MODEL_READY", { test: true, mode: m, delegate: tr.delegate, source: tr.source, loadMs: load });
      trackers.push(tr);
      parts.push(`${m}: tải ${load} ms (${tr.delegate}/${tr.source})`);
    }
    D.phase("AI_WARMUP", { test: true });
    const times: number[] = [];
    let ts = performance.now();
    const t0 = performance.now();
    let found = 0;
    while (performance.now() - t0 < ms) {
      await new Promise((r) => setTimeout(r, 30));
      if (video.readyState < 2 || !video.videoWidth) continue;
      ts = Math.max(performance.now(), ts + 1);
      const a = performance.now();
      for (const tr of trackers) found += tr.detectFists(video, ts).length;
      times.push(performance.now() - a);
    }
    times.sort((a, b) => a - b);
    const med = times[times.length >> 1] ?? 0;
    const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
    const fps = times.length / (ms / 1000);
    D.event("test_ai", { modes, delegate: trackers.map((t) => t.delegate), inferMedMs: Math.round(med), inferP95Ms: Math.round(p95), inferFps: Math.round(fps), handsSeen: found });
    parts.push(`suy luận: trung vị ${med.toFixed(0)} ms · p95 ${p95.toFixed(0)} ms · ${fps.toFixed(0)} lần/giây · thấy tay ${found} lần`);
    return parts.join("<br>");
  } finally {
    for (const tr of trackers) {
      tr.close();
      D.counts.modelsClosed++;
    }
    D.phase("IDLE", { test: true });
  }
}
function graphics(ms: number, heavy: boolean): Promise<number> {
  cv.hidden = false;
  const dpr = heavy ? Math.min(devicePixelRatio || 1, 2) : 1;
  const w = cv.clientWidth || 360;
  const h = 220;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const parts = Array.from({ length: heavy ? 400 : 120 }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: Math.random() * 4 - 2, vy: Math.random() * 4 - 2, r: 2 + Math.random() * 6 }));
  return new Promise((resolve) => {
    let n = 0;
    const t0 = performance.now();
    const step = () => {
      n++;
      g.fillStyle = "#1a0f3a";
      g.fillRect(0, 0, w, h);
      for (const p of parts) {
        p.x = (p.x + p.vx + w) % w;
        p.y = (p.y + p.vy + h) % h;
        g.fillStyle = `hsl(${(p.x + n) % 360} 80% 60%)`;
        if (heavy) {
          g.shadowColor = g.fillStyle;
          g.shadowBlur = 12;
        }
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, 7);
        g.fill();
      }
      g.shadowBlur = 0;
      if (performance.now() - t0 < ms) requestAnimationFrame(step);
      else resolve((n * 1000) / (performance.now() - t0));
    };
    requestAnimationFrame(step);
  });
}

async function run(t: string): Promise<void> {
  if (busy) return; // chống bấm đúp / chạy chồng
  busy = true;
  document.querySelectorAll<HTMLButtonElement>("button[data-t]").forEach((b) => (b.disabled = true));
  D.event("test_start", { test: t });
  show(t, `<b>${t}</b> đang chạy…`);
  try {
    if (t === "A") {
      video.hidden = false;
      const t0 = performance.now();
      await ensureCamera();
      const open = Math.round(performance.now() - t0);
      const fps = await measureCamera(5000);
      const i = streamInfo(stream);
      D.event("test_camera", { openMs: open, fps: Math.round(fps), settings: i, frame: `${video.videoWidth}x${video.videoHeight}`, opens: D.counts.cameraOpens });
      show(t, `<b>A · Camera</b>: mở ${open} ms (gồm thời gian chờ cho phép) · ${video.videoWidth}×${video.videoHeight} · khai báo ${i?.frameRate ?? "?"} fps · đo được <b>${fps.toFixed(0)} fps</b> · số lần mở camera: ${D.counts.cameraOpens}`, "ok");
    } else if (t === "B" || t === "C" || t === "D") {
      video.hidden = false;
      await ensureCamera();
      const modes: ("hand" | "pose")[] = t === "B" ? ["hand"] : t === "C" ? ["pose"] : ["hand", "pose"];
      show(t, `<b>${t} · AI ${modes.join(" + ")}</b>: ${await runAI(modes, 6000)}`, "ok");
    } else if (t === "E") {
      const light = await graphics(3000, false);
      const heavy = await graphics(3000, true);
      D.event("test_graphics", { lightFps: Math.round(light), heavyFps: Math.round(heavy) });
      show(t, `<b>E · Đồ hoạ</b>: nhẹ ${light.toFixed(0)} fps · nặng ${heavy.toFixed(0)} fps`, "ok");
    } else if (t === "F" || t === "G") {
      releaseCamera();
      const perf = t === "F" ? (env.iosWebView ? "safe-cpu" : "safe") : "high";
      D.event("test_open_game", { perf });
      location.href = `./?perf=${perf}&diag=1`;
      return;
    } else if (t === "H") {
      show(t, "<b>H · Arena</b>: cần máy chủ thi đấu (bộ chạy offline / LAN). Mở trang chính → Thi đấu → vào phòng, rồi quay lại trang này xem nhật ký.", "warn");
    } else if (t === "I") {
      show(t, "<b>I · Show Control</b>: cần máy chủ cục bộ (bộ chạy offline). Mở /control trên máy chủ.", "warn");
    }
  } catch (e) {
    const err = e as Error;
    D.event("test_failed", { test: t, name: err?.name, msg: String(err?.message ?? e).slice(0, 300) });
    show(t, `<b>${t}</b> lỗi: ${err?.name ?? ""} ${err?.message ?? e}`, "bad");
  } finally {
    busy = false;
    document.querySelectorAll<HTMLButtonElement>("button[data-t]").forEach((b) => (b.disabled = false));
    renderLog();
  }
}

document.querySelectorAll<HTMLButtonElement>("button[data-t]").forEach((b) => b.addEventListener("click", () => void run(b.dataset.t!)));
$("copy").addEventListener("click", async () => {
  const txt = exportText();
  try {
    await navigator.clipboard.writeText(txt);
    $("copy").textContent = "Đã sao chép ✓";
  } catch {
    const ta = $<HTMLTextAreaElement>("log");
    ta.value = txt;
    ta.select();
    document.execCommand?.("copy");
    $("copy").textContent = "Đã chọn — giữ để sao chép";
  }
});
$("dl").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([exportText()], { type: "application/json" }));
  a.download = `punchcalm-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
$("share").addEventListener("click", async () => {
  const txt = exportText();
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    const file = new File([txt], "punchcalm-log.json", { type: "application/json" });
    if (nav.canShare?.({ files: [file] })) await nav.share({ files: [file], title: "Punch Calm log" });
    else if (nav.share) await nav.share({ title: "Punch Calm log", text: txt.slice(0, 60_000) });
    else throw new Error("no share");
  } catch {
    $("share").textContent = "Không chia sẻ được — dùng Sao chép";
  }
});
$("clear").addEventListener("click", () => {
  D.clearCrashes();
  renderEnv();
  renderLog();
});
addEventListener("pagehide", () => D.markClean("pagehide"));
document.addEventListener("visibilitychange", () => (document.hidden ? D.markClean("hidden") : D.markActive()));
renderEnv();
renderLog();
