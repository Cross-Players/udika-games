import { ac, sound } from "./sfx";
import { customVoices } from "./customVoices";
import { detectEnv } from "../env/capabilities";
import type { ComboTier } from "../engine/combo";

/** Trên iOS (WKWebView / Safari), `speechSynthesis.speak()` chiếm `AVAudioSession` và làm đứt camera (`camera_track_ended` ngay mốc Combo x5). */
const IOS_NO_SPEECH = detectEnv().ios;

/**
 * ÂM THANH COMBO (Phần 53.7) — hoàn toàn offline:
 * 1. Kèn chiến thắng ngắn tạo bằng Web Audio (không cần file, độ trễ ~0). Mốc càng cao kèn càng dài/rộn.
 * 2. Giọng cổ vũ: ưu tiên bản ghi âm / file người tổ chức tải lên (lưu trong máy, nạp sẵn khi mở game);
 *    nếu chưa có thì dùng giọng đọc CÀI SẴN TRONG MÁY (chỉ giọng localService — không gọi dịch vụ đọc
 *    chữ trực tuyến); máy không có giọng đó thì chỉ phát kèn.
 * Không bao giờ phát chồng: tiếng mới dừng tiếng combo cũ trước khi phát.
 */

/** Khoá lưu giọng combo trong kho tiếng (tách hẳn khỏi khoá 0..4 của tiếng kêu đối thủ) */
export function comboVoiceKey(at: number, lang: "vi" | "en"): number {
  return 5000 + at * 2 + (lang === "en" ? 1 : 0);
}

let current: AudioScheduledSourceNode[] = [];

function stopAll(): void {
  for (const n of current) {
    try {
      n.stop();
    } catch {
      /* đã dừng */
    }
  }
  current = [];
  if (!IOS_NO_SPEECH) {
    try {
      const s = window.speechSynthesis;
      if (s && (s.speaking || s.pending)) s.cancel();
    } catch {
      /* bỏ qua */
    }
  }
}

function fanfare(level: number): void {
  const a = ac();
  if (!a) return;
  // các nốt đi lên; mốc cao thêm nốt và hợp âm
  const notes = [523, 659, 784, 1047, 1319, 1568].slice(0, Math.min(6, 3 + level));
  const t0 = a.currentTime + 0.01;
  const step = 0.075;
  notes.forEach((f, i) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = i === notes.length - 1 ? "triangle" : "square";
    o.frequency.value = f;
    const st = t0 + i * step;
    const len = i === notes.length - 1 ? 0.35 : step * 1.2;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(0.09, st + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, st + len);
    o.connect(g).connect(a.destination);
    o.start(st);
    o.stop(st + len + 0.02);
    current.push(o);
  });
}

let localVoices: Record<"vi" | "en", SpeechSynthesisVoice | null> = { vi: null, en: null };
function pickVoices(): void {
  const all = window.speechSynthesis?.getVoices() ?? [];
  const find = (p: string) => all.find((v) => v.localService && v.lang.toLowerCase().replace("_", "-").startsWith(p)) ?? null;
  localVoices = { vi: find("vi"), en: find("en") };
}
if (!IOS_NO_SPEECH && typeof window !== "undefined" && window.speechSynthesis) {
  pickVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", pickVoices);
}

export const comboAudio = {
  /** level: thứ tự mốc (0 = thấp nhất) */
  play(tier: ComboTier, level: number, lang: "vi" | "en", withVoice: boolean): void {
    if (sound.muted) return;
    stopAll();
    fanfare(level);
    if (!withVoice) return;
    const a = ac();
    const buf = customVoices.buffer(comboVoiceKey(tier.at, lang));
    if (buf && a) {
      const src = a.createBufferSource();
      src.buffer = buf;
      src.connect(a.destination);
      src.start(a.currentTime + 0.12);
      current.push(src);
      return;
    }
    if (IOS_NO_SPEECH) return;
    const text = lang === "en" ? tier.voiceEn : tier.voiceVi;
    const v = localVoices[lang];
    if (!text || !v || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 1.15;
    window.speechSynthesis.speak(u);
  },
  /** Có giọng đọc cài sẵn (offline) cho ngôn ngữ này không — hiện trong Studio */
  hasLocalVoice(lang: "vi" | "en"): boolean {
    return !IOS_NO_SPEECH && !!localVoices[lang];
  },
  stop: stopAll,
};
