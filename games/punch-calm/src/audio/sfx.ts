// Âm thanh tạo bằng Web Audio — không cần file mp3, độ trễ gần như 0.
import { voice } from "./voice";
import { STORAGE_KEYS } from "../config";
import { detectEnv } from "../env/capabilities";

const IOS_NO_SPEECH = detectEnv().ios;

let ctx: AudioContext | null = null;

/** Tắt/bật toàn bộ âm thanh của game (nút 🔊 ở góc trên) */
export const sound = {
  muted: (() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.muted) === "1";
    } catch {
      return false;
    }
  })(),
  toggle(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_KEYS.muted, this.muted ? "1" : "0");
    } catch {
      /* bỏ qua */
    }
    if (this.muted && !IOS_NO_SPEECH) window.speechSynthesis?.cancel();
    return this.muted;
  },
};

export function ac(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    // Safari báo "interrupted" sau khi chuyển app / có cuộc gọi — cũng phải resume, không thì mất tiếng luôn.
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/** Gọi trong sự kiện click đầu tiên để trình duyệt cho phép phát âm thanh. */
export function unlockAudio(): void {
  ac();
  voice.unlock();
}

function tone(freq: number, endFreq: number, ms: number, type: OscillatorType, gain: number) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(endFreq, t + ms / 1000);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000);
}

let noiseBuf: { ctx: AudioContext; buf: AudioBuffer } | null = null;
function getNoiseBuf(a: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.ctx === a) return noiseBuf.buf;
  const len = Math.max(1, Math.floor(a.sampleRate * 0.35));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = { ctx: a, buf };
  return buf;
}

function noise(ms: number, gain: number) {
  const a = ac();
  if (!a) return;
  const dur = Math.min(0.35, Math.max(0.01, ms / 1000));
  const t = a.currentTime;
  const src = a.createBufferSource();
  const g = a.createGain();
  src.buffer = getNoiseBuf(a);
  g.gain.setValueAtTime(Math.max(0.0001, gain), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(g).connect(a.destination);
  src.start(t, 0, dur);
}

/* tiếng pha lê / đá / thép (Game 04) — tạo bằng Web Audio, không dùng file ngoài; chống chồng tiếng khi đấm nhanh 2 tay */
let lastCrystal = 0;
function ping(freq: number, ms: number, gain: number, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.82, t + ms / 1000);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

let lastMat = 0;
const matGate = () => {
  const now = performance.now();
  if (sound.muted || now - lastMat < 40) return false; // hai tay đấm cùng lúc: không chồng tiếng
  lastMat = now;
  return true;
};

export const sfx = {
  /** bao da: tiếng "bịch" trầm, đục (nặng hơn khi văng bao) */
  leather(strong = false) {
    if (!matGate()) return;
    noise(strong ? 120 : 70, strong ? 0.5 : 0.34);
    tone(strong ? 95 : 120, 45, strong ? 180 : 110, "sine", 0.5);
  },
  /** kim loại (Boss): tiếng "keng" sáng + rền */
  metal(strong = false) {
    if (!matGate()) return;
    noise(35, 0.25);
    ping(620, strong ? 420 : 240, 0.13);
    ping(1310, strong ? 300 : 160, 0.07, 0.004);
    if (strong) tone(110, 50, 350, "sawtooth", 0.12);
  },
  /** năng lượng (giá trị tích cực được kích hoạt): hợp âm đi lên, không có tiếng "vỡ" */
  energy(strong = false) {
    if (!matGate()) return;
    ping(660, 160, 0.09);
    ping(990, 180, 0.07, 0.05);
    if (strong) ping(1320, 260, 0.08, 0.1);
  },
  /** tiền / vật phẩm: leng keng */
  coin(big = false) {
    if (!matGate()) return;
    ping(1760, 120, 0.08);
    ping(2350, 160, 0.07, 0.06);
    if (big) for (let i = 0; i < 4; i++) ping(1500 + i * 300, 140, 0.05, 0.12 + i * 0.05);
  },
  /** 10 giây cuối: tiếng tích tắc mỗi giây, 3 giây cuối cao & rõ hơn (âm lượng vừa phải) */
  tick(urgent: boolean) {
    if (sound.muted) return;
    ping(urgent ? 1180 : 880, 90, urgent ? 0.1 : 0.06);
  },
  /** đấm trúng viên gạch chưa vỡ: pha lê "keng" (càng nứt càng trầm, có tiếng rạn) · đá: tiếng thụp · thép: tiếng kim loại */
  crystalHit(tier: number, state: number) {
    if (sound.muted) return;
    const now = performance.now();
    if (now - lastCrystal < 45) return;
    lastCrystal = now;
    noise(40, tier === 0 ? 0.18 : 0.32);
    if (tier === 2) {
      ping(1250, 160, 0.12);
      ping(1870, 120, 0.06, 0.005);
    } else if (tier === 1) tone(180, 70, 120, "triangle", 0.28);
    else {
      ping(2400 - state * 260, 140, 0.1);
      if (state >= 3) tone(900, 500, 90, "triangle", 0.08);
    }
  },
  /** viên gạch vỡ: pha lê vỡ vụn nhiều tiếng leng keng; đá: ầm; thép: choang */
  crystalBreak(tier: number) {
    if (sound.muted) return;
    const now = performance.now();
    if (now - lastCrystal < 30) return;
    lastCrystal = now;
    noise(tier === 1 ? 260 : 200, 0.42);
    if (tier === 1) tone(140, 45, 260, "triangle", 0.35);
    else if (tier === 2) {
      ping(980, 320, 0.14);
      ping(1460, 260, 0.08, 0.02);
    } else for (let i = 0; i < 4; i++) ping(2600 + Math.random() * 1600, 180 + Math.random() * 120, 0.06, i * 0.025);
  },
  /** Tiếng bốp + tiếng kêu của đối thủ (giọng khác nhau theo hộp) */
  punch(enemyIndex = 0) {
    if (sound.muted) return;
    noise(90, 0.5);
    tone(180, 60, 120, "sine", 0.6);
    voice.grunt(enemyIndex);
  },
  whiff() {
    if (sound.muted) return;
    tone(500, 250, 80, "triangle", 0.08);
  },
  pop() {
    if (sound.muted) return;
    tone(300, 900, 120, "square", 0.05);
  },
};
