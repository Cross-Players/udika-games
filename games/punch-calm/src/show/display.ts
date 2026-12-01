/**
 * MÀN LED (Display) — CHỈ ĐỌC. Không menu, không con trỏ, không thông báo quản trị, không dữ liệu riêng tư, không stack trace.
 * Chỉ hiển thị PROGRAM do máy chủ công bố (không bao giờ nhận PREVIEW). Đóng / tải lại bàn điều khiển không ảnh hưởng LED.
 * SOLO: game thật chạy trong khung nhúng (index.html?stage) NGAY trên cửa sổ này — camera mở một lần, không truyền video đi đâu;
 * chuyển cảnh chỉ phủ cảnh lên trên, game/camera/điểm/đồng hồ vẫn chạy bên dưới.
 */
import { ShowClient, type Live, type ShowState } from "./client";
import { renderScene } from "./scenes";
import { BASE_URL, assetUrl } from "../baseUrl";

type StageApi = {
  load(o: Record<string, unknown>): Promise<void>;
  arm(i: "camera" | "touch"): Promise<void>;
  start(): Promise<void>;
  pause(): void;
  resume(): void;
  abort(): void;
  end(): void;
  setAudio(m: boolean): void;
  info(): Record<string, unknown> & { state: string; final: unknown };
  canvas(): HTMLCanvasElement;
};

let errors = 0;
// lỗi bất ngờ: đếm & báo về bàn điều khiển — KHÔNG BAO GIỜ hiện lên LED
window.addEventListener("error", (e) => {
  errors++;
  e.preventDefault();
});
window.addEventListener("unhandledrejection", (e) => {
  errors++;
  e.preventDefault();
});

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const box = $<HTMLDivElement>("box");
const stageWrap = $<HTMLDivElement>("stage");
const sceneEl = $<HTMLDivElement>("scene");
const freezeCv = $<HTMLCanvasElement>("freeze");
const black = $<HTMLDivElement>("black");
const tag = $<HTMLDivElement>("tag");
const bgm = $<HTMLAudioElement>("bgm");

const client = new ShowClient("display", "", "LED");
let st: ShowState | null = null;
let shown: { rev: number; scene: string; sig: string } | null = null;
let updater: ((l: Live) => void) | null = null;
let frozen = false;
let lastSeq = -1;
let iframe: HTMLIFrameElement | null = null;
let joinBase: string | null = null;
let audioCtx: AudioContext | null = null;
let offlineSince = 0;

fetch(assetUrl("arena/netinfo"), { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => {
    joinBase = (j?.lanHttps?.[0] as string) || `${location.origin}${BASE_URL}`;
    if (st && !frozen) render(true);
  })
  .catch(() => (joinBase = `${location.origin}${BASE_URL}`));

// ------------------------------------------------------------------ bố cục: tỉ lệ khung, vùng an toàn
function aspectOf(): number | null {
  const l = st?.layout;
  if (!l || l.aspect === "auto") return null;
  if (l.aspect === "custom") return l.custom.w / l.custom.h;
  const [a, b] = l.aspect.split(":").map(Number);
  return a / b;
}
function layout(): void {
  const W = innerWidth;
  const H = innerHeight;
  const ar = aspectOf();
  let w = W;
  let h = H;
  if (ar) {
    if (W / H > ar) w = Math.round(H * ar);
    else h = Math.round(W / ar);
  }
  Object.assign(box.style, { width: `${w}px`, height: `${h}px`, left: `${Math.round((W - w) / 2)}px`, top: `${Math.round((H - h) / 2)}px` });
  const s = st?.layout.safe ?? { t: 3, r: 3, b: 3, l: 3 };
  box.style.setProperty("--safe-t", `${s.t}%`);
  box.style.setProperty("--safe-r", `${s.r}%`);
  box.style.setProperty("--safe-b", `${s.b}%`);
  box.style.setProperty("--safe-l", `${s.l}%`);
  // vùng game SOLO: giữ tỉ lệ (16:9 mặc định) để vật thể không méo, mục tiêu không bị cắt
  const ga = st?.layout.gameAspect ?? "16:9";
  let gw = w;
  let gh = h;
  if (ga !== "fill") {
    const r = ga === "4:3" ? 4 / 3 : 16 / 9;
    if (w / h > r) gw = Math.round(h * r);
    else gh = Math.round(w / r);
  }
  Object.assign(stageWrap.style, { width: `${gw}px`, height: `${gh}px`, left: `${Math.round((w - gw) / 2)}px`, top: `${Math.round((h - gh) / 2)}px` });
}
addEventListener("resize", () => {
  layout();
  if (!frozen) render(true);
});

// ------------------------------------------------------------------ hiển thị PROGRAM
function isSoloGameplay(s: ShowState | null): boolean {
  return !!s && s.program.scene === "gameplay" && s.program.p.mode === "solo";
}
function render(force = false): void {
  if (!st) return;
  const pr = st.program;
  const sig = JSON.stringify([pr.rev, pr.scene, st.layout, joinBase]);
  if (!force && shown?.sig === sig) return;
  const stage = isSoloGameplay(st);
  updater = renderScene(sceneEl, pr, st.live, { preview: false, serverNow: () => client.serverNow(), joinBase, stageHole: stage });
  sceneEl.classList.toggle("hole", stage);
  stageWrap.classList.toggle("on", stage);
  shown = { rev: pr.rev, scene: pr.scene, sig };
  applyAudio();
}
let lastScene = "";
function sceneSound(scene: string): void {
  if (scene === "honor") fanfare();
}
function applyFlags(): void {
  if (!st) return;
  black.hidden = !st.flags.blackout;
  if (st.flags.frozen && !frozen) {
    frozen = true;
    box.classList.add("frozen");
    // giữ hình: chụp khung game hiện tại (nếu đang hiện game) — game vẫn chạy bên dưới
    freezeCv.hidden = true;
    const api = stageApi();
    if (isSoloGameplay(st) && api) {
      try {
        const c = api.canvas();
        freezeCv.width = c.width;
        freezeCv.height = c.height;
        freezeCv.getContext("2d")?.drawImage(c, 0, 0);
        Object.assign(freezeCv.style, { left: stageWrap.style.left, top: stageWrap.style.top, width: stageWrap.style.width, height: stageWrap.style.height });
        freezeCv.hidden = false;
      } catch {
        /* bỏ qua */
      }
    }
    sceneEl.querySelectorAll("video").forEach((v) => v.pause());
  } else if (!st.flags.frozen && frozen) {
    frozen = false;
    box.classList.remove("frozen");
    freezeCv.hidden = true;
    render(true); // bỏ giữ hình → cập nhật ảnh chụp mới nhất
    sceneEl.querySelectorAll("video").forEach((v) => void v.play().catch(() => {}));
  }
}

client.onState = (s) => {
  const first = !st;
  st = s;
  layout();
  applyFlags();
  if (!frozen) {
    render();
    if (s.program.scene !== lastScene) {
      sceneSound(s.program.scene);
      lastScene = s.program.scene;
    }
  }
  applyAudio();
  void runStage(first);
};
client.onLive = (l) => {
  if (st) st.live = l;
  if (!frozen) updater?.(l);
};
client.onNet = (n) => {
  if (n === "online") offlineSince = 0;
  else if (!offlineSince) offlineSince = Date.now();
};
setInterval(() => {
  if (!frozen && st) updater?.(st.live);
  // mất kết nối > 3 s ở cảnh có điểm: đánh dấu "ĐIỂM TẠM THỜI" (không công bố như kết quả chính thức)
  const scoreScene = st && ["gameplay", "leaderboard", "result"].includes(st.program.scene) && !isSoloGameplay(st);
  tag.hidden = !(offlineSince && Date.now() - offlineSince > 3000 && scoreScene);
  tag.textContent = st?.program.p.lang === "en" ? "PROVISIONAL" : "ĐIỂM TẠM THỜI";
  countdownBeep();
}, 250);

// ------------------------------------------------------------------ ván SOLO trên LED (game thật trong khung nhúng)
function stageApi(): StageApi | null {
  try {
    return ((iframe?.contentWindow as unknown as { __stage?: StageApi })?.__stage as StageApi) ?? null;
  } catch {
    return null;
  }
}
function ensureIframe(): Promise<StageApi> {
  if (!iframe) {
    iframe = document.createElement("iframe");
    iframe.allow = "camera; autoplay; fullscreen";
    iframe.title = "game";
    iframe.src = new URL(`./index.html?stage=1${new URLSearchParams(location.search).has("qa") ? "&qa" : ""}`, location.href).toString();
    stageWrap.append(iframe);
  }
  return new Promise((res, rej) => {
    const t0 = Date.now();
    const poll = () => {
      const a = stageApi();
      if (a) return res(a);
      if (Date.now() - t0 > 20_000) return rej(new Error("stage_timeout"));
      setTimeout(poll, 100);
    };
    poll();
  });
}
const SEQ_KEY = "pc.display.stageSeq";
let stageBusy = Promise.resolve();
async function runStage(first: boolean): Promise<void> {
  if (!st) return;
  const cmd = st.stage;
  if (first) {
    // tải lại cửa sổ LED: KHÔNG chạy lại lệnh cũ; nếu đang ở cảnh gameplay SOLO thì chỉ CHUẨN BỊ lại (không bắt đầu)
    let saved = -1;
    try {
      saved = Number(sessionStorage.getItem(SEQ_KEY) ?? -1);
    } catch {
      /* bỏ qua */
    }
    lastSeq = Math.max(saved, cmd.seq);
    if (isSoloGameplay(st)) {
      // mở lại / tải lại LED giữa ván SOLO: máy chủ còn giữ ván → nạp KHÔI PHỤC (điểm, đồng hồ cũ; chờ RESUME); không thì chỉ chuẩn bị
      const p = st.program.p;
      const r = st.soloResume && st.soloResume.game === p.game ? st.soloResume : null;
      stageBusy = stageBusy.then(() => doStage("load", { game: p.game, durationS: p.durationS, difficulty: p.difficulty, name: r ? r.name : p.playerName, resume: r })).catch(() => {});
    }
    return;
  }
  if (cmd.seq <= lastSeq) return;
  lastSeq = cmd.seq;
  try {
    sessionStorage.setItem(SEQ_KEY, String(lastSeq));
  } catch {
    /* bỏ qua */
  }
  stageBusy = stageBusy.then(() => doStage(cmd.op, cmd.args ?? {})).catch(() => {});
}
async function doStage(op: string, args: Record<string, unknown>): Promise<void> {
  if (op === "reload") return location.reload();
  const api = await ensureIframe();
  applyAudio();
  if (op === "load") {
    await api.load(args);
    // cách nhập kỹ thuật viên đã chọn (mặc định camera); lỗi camera: báo về bàn điều khiển, KHÔNG hiện hộp thoại trên LED
    await api.arm(((st as { stageInput?: string } | null)?.stageInput === "touch" ? "touch" : "camera")).catch(() => {});
  } else if (op === "arm") await api.arm((args.input as "camera" | "touch") ?? "camera").catch(() => {});
  else if (op === "start") await api.start().catch(() => {});
  else if (op === "pause") api.pause();
  else if (op === "resume") api.resume();
  else if (op === "abort") api.abort();
  else if (op === "end") api.end();
  report(true);
}

// ------------------------------------------------------------------ âm thanh sân khấu (nguồn DUY NHẤT: cửa sổ LED)
function audioOn(): boolean {
  return !!st && !st.audio.muted && st.audio.output === "display";
}
function applyAudio(): void {
  if (!st) return;
  const on = audioOn();
  const v = st.audio.vol;
  stageApi()?.setAudio(!on);
  const media = (id: string) => (id && /^[a-f0-9]{16,64}\.[a-z0-9]+$/.test(id) ? assetUrl(`show/media/${id}`) : "");
  const want = on && !frozen && st.program.p.bgm && !["video", "gameplay"].includes(st.program.scene) ? media(st.program.p.bgm) : "";
  if (want) {
    if (!bgm.src.endsWith(want)) bgm.src = want;
    bgm.volume = v.music;
    if (bgm.paused) void bgm.play().catch(() => {});
  } else if (!bgm.paused) bgm.pause();
  sceneEl.querySelectorAll("video").forEach((vid) => {
    // video luôn bắt đầu im lặng (trình duyệt chặn tự phát có tiếng); chỉ bật tiếng khi LED đã được kích hoạt âm thanh
    vid.muted = !(on && audioCtx?.state === "running");
    vid.volume = v.music;
  });
  const sink = st.audio.sinkId;
  for (const el of [bgm, ...Array.from(sceneEl.querySelectorAll("video"))] as (HTMLMediaElement & { setSinkId?: (id: string) => Promise<void>; sinkId?: string })[])
    if (el.setSinkId && el.sinkId !== sink) void el.setSinkId(sink).catch(() => {});
  const ac = audioCtx as (AudioContext & { setSinkId?: (id: string) => Promise<void>; sinkId?: string }) | null;
  if (ac?.setSinkId && ac.sinkId !== sink) void ac.setSinkId(sink).catch(() => {});
}
function tone(freq: number, ms: number, gain: number): void {
  if (!audioCtx || !audioOn() || audioCtx.state !== "running") return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = "square";
  o.frequency.value = freq;
  g.gain.value = gain * 0.25;
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + ms / 1000);
  o.connect(g).connect(audioCtx.destination);
  o.start();
  o.stop(audioCtx.currentTime + ms / 1000);
}
let lastBeep = -1;
function countdownBeep(): void {
  if (!st || frozen || st.program.scene !== "countdown") return;
  const end = (st.program.takenAt || 0) + st.program.p.countdownS * 1000;
  const left = Math.ceil((end - client.serverNow()) / 1000);
  if (left === lastBeep || left > 5 || left < 0) return;
  lastBeep = left;
  tone(left === 0 ? 1320 : 880, left === 0 ? 700 : 160, st.audio.vol.countdown);
}
function fanfare(): void {
  if (!st) return;
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 260, st!.audio.vol.honor), i * 170));
}
// Trình duyệt chỉ cho phát tiếng sau MỘT lần bấm/chạm vào cửa sổ: bấm 1 lần lên LED → bật tiếng + toàn màn hình (bàn điều khiển nhắc)
function activate(): void {
  try {
    audioCtx ??= new AudioContext();
    void audioCtx.resume();
  } catch {
    /* bỏ qua */
  }
  if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
  applyAudio();
  report(true);
}
addEventListener("pointerdown", activate);
addEventListener("keydown", activate);

// ------------------------------------------------------------------ báo cáo về bàn điều khiển
let frames = 0;
let fps = 0;
let fpsT = performance.now();
const tickFps = (t: number) => {
  frames++;
  if (t - fpsT >= 1000) {
    fps = Math.round((frames * 1000) / (t - fpsT));
    frames = 0;
    fpsT = t;
  }
  requestAnimationFrame(tickFps);
};
requestAnimationFrame(tickFps);
const scr = () => `${screen.width}x${screen.height}@${(screen as Screen & { availLeft?: number }).availLeft ?? 0},${devicePixelRatio}`;
let scrSig = scr();
let scrChangedAt = 0;
let lastThumb = 0;
let lastInfo: Record<string, unknown> | null = null;
function report(force = false): void {
  if (client.net !== "online") return;
  const s2 = scr();
  if (s2 !== scrSig) {
    scrSig = s2;
    scrChangedAt = Date.now(); // rút/cắm HDMI, đổi độ phân giải, cửa sổ bị hệ điều hành chuyển màn hình → báo bàn điều khiển
    layout();
    if (!frozen) render(true);
  }
  const api = stageApi();
  let thumb: string | undefined;
  // ảnh nhỏ cho ô PROGRAM: TẮT mặc định (có thể chứa hình camera) — chỉ khi kỹ thuật viên bật, 0,5 lần/giây
  if (api && st && isSoloGameplay(st) && st.layout.thumbs && Date.now() - lastThumb > 2000) {
    lastThumb = Date.now();
    try {
      const c = api.canvas();
      const t = document.createElement("canvas");
      t.width = 320;
      t.height = Math.round((320 * c.height) / Math.max(1, c.width));
      t.getContext("2d")?.drawImage(c, 0, 0, t.width, t.height);
      thumb = t.toDataURL("image/jpeg", 0.6);
    } catch {
      /* bỏ qua */
    }
  }
  let solo: unknown = undefined;
  try {
    solo = api ? api.info() : undefined;
  } catch {
    solo = undefined;
  }
  lastInfo = {
      w: innerWidth,
      h: innerHeight,
      screenW: screen.width,
      screenH: screen.height,
      screenX,
      screenY,
      extended: !!(screen as Screen & { isExtended?: boolean }).isExtended,
      fullscreen: !!document.fullscreenElement,
      visible: document.visibilityState === "visible",
      audioReady: audioCtx?.state === "running",
      fps,
      scene: st?.program.scene ?? "",
      programRev: st?.program.rev ?? 0,
      frozen,
      errors,
      stage: api ? String((solo as { state?: string })?.state ?? "") : "",
      screenChanged: !!scrChangedAt && Date.now() - scrChangedAt < 60_000,
  };
  client.fire("report", {
    info: lastInfo,
    ...(solo !== undefined ? { solo } : {}),
    ...(thumb ? { thumb } : {}),
    forceControls: force,
  });
}
setInterval(() => report(), 1000);
// trạng thái ván SOLO gửi dày hơn (400 ms) để nếu LED gặp sự cố, phần được giữ lại sát thời điểm sự cố nhất
setInterval(() => {
  const api = stageApi();
  if (!api || client.net !== "online") return;
  try {
    client.fire("report", { info: lastInfo ?? {}, solo: api.info() });
  } catch {
    /* bỏ qua */
  }
}, 400);
// đóng / tải lại cửa sổ LED: gửi trạng thái ván lần cuối ngay lập tức
addEventListener("pagehide", () => {
  const api = stageApi();
  if (api) {
    try {
      client.fire("report", { info: lastInfo ?? {}, solo: api.info() });
    } catch {
      /* bỏ qua */
    }
  }
});
document.addEventListener("visibilitychange", () => report(true));
layout();
