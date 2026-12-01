// Tiếng kêu do người chơi tự ghi (1 tiếng mỗi đối thủ): lưu dạng PCM trong IndexedDB, không gửi đi đâu.
// Lưu PCM thay vì file nén để khi mở lại game không cần giải mã — tránh lỗi codec và lỗi
// "AudioContext chưa được phép chạy" trước khi người chơi bấm gì.
import { ac, sound } from "./sfx";
import type { Pcm } from "./recorder";

const DB = "punchcalm";
const STORE = "voicesPcm";
const MAX_SECONDS = 2.5;

/** enemyIndex → AudioBuffer sẵn sàng phát */
const buffers = new Map<number, AudioBuffer>();

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (d.objectStoreNames.contains("voices")) d.deleteObjectStore("voices"); // bản cũ dùng Blob
      if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Cắt khoảng lặng đầu/cuối và chuẩn hoá âm lượng, để tiếng phát ra ngay khi trúng đòn. */
function trim({ samples, sampleRate }: Pcm): Pcm {
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  if (peak < 0.005) throw new Error("silent");
  const th = peak * 0.1;
  let start = samples.findIndex((v) => Math.abs(v) > th);
  let end = samples.length - 1;
  while (end > start && Math.abs(samples[end]) <= th) end--;
  const pad = Math.floor(sampleRate * 0.015);
  start = Math.max(0, start - pad);
  end = Math.min(samples.length, end + pad * 6, start + Math.floor(sampleRate * MAX_SECONDS));
  const gain = Math.min(8, 0.9 / peak);
  const out = new Float32Array(Math.max(1, end - start));
  for (let i = 0; i < out.length; i++) out[i] = samples[start + i] * gain;
  return { samples: out, sampleRate };
}

function toBuffer(p: Pcm): AudioBuffer {
  const buf = new AudioBuffer({ length: p.samples.length, sampleRate: p.sampleRate, numberOfChannels: 1 });
  buf.copyToChannel(p.samples as Float32Array<ArrayBuffer>, 0);
  return buf;
}

export class SilentRecordingError extends Error {}

export const customVoices = {
  /** Nạp tiếng đã lưu khi mở game (không cần AudioContext) */
  async loadAll(): Promise<void> {
    try {
      const keys = (await tx("readonly", (s) => s.getAllKeys())) as number[];
      for (const k of keys) {
        const p = await tx<Pcm>("readonly", (s) => s.get(k));
        if (p?.samples?.length) buffers.set(Number(k), toBuffer(p));
      }
    } catch (e) {
      console.warn("Không đọc được tiếng đã lưu", e);
    }
  },

  /** Lưu bản ghi PCM (từ micro) */
  async savePcm(enemy: number, raw: Pcm): Promise<void> {
    let p: Pcm;
    try {
      p = trim(raw);
    } catch {
      throw new SilentRecordingError("Không nghe thấy tiếng — nói to hơn hoặc kiểm tra micro nhé.");
    }
    buffers.set(enemy, toBuffer(p));
    try {
      await tx("readwrite", (s) => s.put(p, enemy));
    } catch {
      /* không lưu lâu dài được — vẫn dùng trong phiên này */
    }
  },

  /** Lưu từ file âm thanh (mp3, m4a, wav...) — giải mã một lần rồi lưu PCM */
  async saveFile(enemy: number, file: Blob): Promise<void> {
    const a = ac();
    if (!a) throw new Error("Không có Web Audio");
    const buf = await a.decodeAudioData(await file.arrayBuffer());
    await this.savePcm(enemy, { samples: buf.getChannelData(0), sampleRate: buf.sampleRate });
  },

  async remove(enemy: number): Promise<void> {
    buffers.delete(enemy);
    try {
      await tx("readwrite", (s) => s.delete(enemy));
    } catch {
      /* bỏ qua */
    }
  },

  has(enemy: number): boolean {
    return buffers.has(enemy);
  },

  /** Phát tiếng của đối thủ. Trả về false nếu chưa ghi. */
  play(enemy: number, vary = true): boolean {
    const buf = buffers.get(enemy);
    if (buf && sound.muted && vary) return true; // đang tắt tiếng: coi như đã phát, không đọc giọng mặc định
    const a = ac();
    if (!buf || !a) return false;
    const src = a.createBufferSource();
    src.buffer = buf;
    if (vary) src.playbackRate.value = 0.94 + Math.random() * 0.12; // đổi nhẹ cao độ cho đỡ nhàm
    const g = a.createGain();
    g.gain.value = 1.2;
    src.connect(g).connect(a.destination);
    src.start();
    return true;
  },

  /** Bản ghi đã nạp sẵn trong bộ nhớ (không đọc đĩa / mạng lúc chơi) */
  buffer(key: number): AudioBuffer | null {
    return buffers.get(key) ?? null;
  },
};
