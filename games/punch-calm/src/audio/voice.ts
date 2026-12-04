// Tiếng kêu mặc định khi trúng đòn: "Á", "Hự", "Ựa" — file thu sẵn bằng VieNeu-TTS (public/audio/grunts),
// mỗi đối thủ một giọng: Deadline = Adam bựa, Sếp hãm = Thiện Minh, Hết tiền = Trúc Ly.
// Chưa tải xong / trình duyệt không giải mã được → giọng tiếng Việt có sẵn của máy (speechSynthesis)
// → cuối cùng là tiếng kêu tổng hợp bằng Web Audio.
// Người chơi tự ghi tiếng trong ⚙️ thì tiếng đó được ưu tiên.
import { ac, sound } from "./sfx";
import { customVoices } from "./customVoices";
import { detectEnv } from "../env/capabilities";

/**
 * rc.8-fix (log Zalo iOS 04/12): trên iOS (đặc biệt WKWebView của Zalo/Facebook/Messenger), gọi `window.speechSynthesis`
 * (`AVSpeechSynthesizer`) làm iOS đổi cấu hình `AVAudioSession` và NGẮT NGAY `MediaStreamTrack` ("ended") của camera đang chạy.
 * Trên iOS chỉ dùng Web Audio (file thu sẵn `.m4a`, giọng tự ghi, hoặc bộ tổng hợp formant `synthOw`) — tuyệt đối không đụng speechSynthesis.
 */
const IOS_NO_SPEECH = detectEnv().ios;

/** Các tiếng kêu — mỗi cú trúng chọn ngẫu nhiên một tiếng */
export const GRUNT_WORDS = ["Á!", "Hự!", "Ựa!"];

/** Cao độ + tốc độ giọng của từng đối thủ (Deadline trầm, Sếp hãm vừa, Hết tiền chí chóe) */
const VOICE_STYLE = [
  { pitch: 0.5, rate: 0.9 },
  { pitch: 1.1, rate: 1.0 },
  { pitch: 2.0, rate: 1.15 },
];

let viVoice: SpeechSynthesisVoice | null = null;
let lastWord = -1;

/** Tên file theo thứ tự GRUNT_WORDS */
const CLIP_KEYS = ["a", "hu", "ua"];
/** clips[enemy][word] — AudioBuffer đã giải mã */
const clips: (AudioBuffer | null)[][] = [0, 1, 2].map(() => CLIP_KEYS.map(() => null));
let clipsLoading = false;

/** Tải và giải mã các file tiếng kêu (gọi sau lần bấm đầu tiên, khi đã có AudioContext). */
function loadClips(): void {
  const a = ac();
  if (!a || clipsLoading) return;
  clipsLoading = true;
  clips.forEach((row, e) =>
    CLIP_KEYS.forEach(async (k, w) => {
      try {
        const res = await fetch(`audio/grunts/${e}_${k}.m4a`);
        if (res.ok) row[w] = await a.decodeAudioData(await res.arrayBuffer());
      } catch {
        /* để null — dùng giọng máy thay thế */
      }
    }),
  );
}

/** Phát file tiếng kêu; cao độ lệch nhẹ ngẫu nhiên cho đỡ nhàm. Trả false nếu chưa có file. */
function playClip(i: number): boolean {
  const a = ac();
  const row = clips[i % clips.length];
  if (!a || row.every((b) => !b)) return false;
  let w = Math.floor(Math.random() * row.length);
  if (w === lastWord || !row[w]) w = (w + 1) % row.length;
  if (!row[w]) w = row.findIndex(Boolean);
  lastWord = w;
  const src = a.createBufferSource();
  src.buffer = row[w];
  src.playbackRate.value = 0.94 + Math.random() * 0.14;
  const g = a.createGain();
  g.gain.value = 0.9;
  src.connect(g).connect(a.destination);
  src.start();
  return true;
}

function pickVoice(): void {
  const all = window.speechSynthesis?.getVoices() ?? [];
  const vi = all.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("vi"));
  // Ưu tiên giọng chạy trên máy (localService) để phát ngay, không chờ mạng
  viVoice = vi.find((v) => v.localService) ?? vi[0] ?? null;
}

/** Chọn ngẫu nhiên, tránh lặp lại tiếng vừa kêu */
function nextWord(): string {
  let i = Math.floor(Math.random() * GRUNT_WORDS.length);
  if (i === lastWord) i = (i + 1) % GRUNT_WORDS.length;
  lastWord = i;
  return GRUNT_WORDS[i];
}
if (!IOS_NO_SPEECH && typeof window !== "undefined" && window.speechSynthesis) {
  pickVoice();
  window.speechSynthesis.addEventListener?.("voiceschanged", pickVoice);
}

function speak(i: number): boolean {
  if (IOS_NO_SPEECH) return false;
  const synth = window.speechSynthesis;
  if (!synth || !viVoice) return false;
  const g = VOICE_STYLE[i % VOICE_STYLE.length];
  synth.cancel(); // bỏ tiếng trước nếu đấm liên tục
  const u = new SpeechSynthesisUtterance(nextWord());
  u.voice = viVoice;
  u.lang = viVoice.lang;
  u.pitch = g.pitch;
  u.rate = g.rate;
  u.volume = 1;
  synth.speak(u);
  return true;
}

/** Dự phòng: tiếng kêu tổng hợp formant, cao độ khác nhau theo đối thủ */
function synthOw(i: number): void {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const f0 = [120, 170, 240][i % 3] * (0.9 + Math.random() * 0.2);
  const src = a.createOscillator();
  src.type = "sawtooth";
  src.frequency.setValueAtTime(f0 * 1.4, t);
  src.frequency.linearRampToValueAtTime(f0 * 0.8, t + 0.3);
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  out.connect(a.destination);
  ([[700, 1100], [1150, 800], [2600, 2400]] as const).forEach(([from, to], k) => {
    const bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 8 + k * 4;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.linearRampToValueAtTime(to, t + 0.25);
    const fg = a.createGain();
    fg.gain.value = [3, 1.5, 0.75][k];
    src.connect(bp).connect(fg).connect(out);
  });
  src.start(t);
  src.stop(t + 0.34);
}

export const voice = {
  /** Gọi trong lần bấm đầu tiên: iPhone chỉ cho đọc giọng nếu lần đầu xuất phát từ thao tác người dùng */
  unlock(): void {
    loadClips();
    if (IOS_NO_SPEECH) return;
    const synth = window.speechSynthesis;
    if (!synth || (voice as { unlocked?: boolean }).unlocked) return;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    synth.speak(u);
    (voice as { unlocked?: boolean }).unlocked = true;
    pickVoice();
  },

  /** Kêu khi đối thủ trúng đòn */
  grunt(enemyIndex: number): void {
    if (sound.muted) return;
    if (customVoices.play(enemyIndex)) return; // ưu tiên tiếng người chơi tự ghi
    if (!playClip(enemyIndex) && !speak(enemyIndex)) synthOw(enemyIndex);
  },

  /** Nghe thử tiếng mặc định của một đối thủ (trong cài đặt) */
  preview(enemyIndex: number): void {
    loadClips();
    if (!playClip(enemyIndex) && !speak(enemyIndex)) synthOw(enemyIndex);
  },
};
