// Ghi âm ngắn từ micro dưới dạng PCM thô (không qua codec), nên chạy giống nhau trên
// Chrome, Firefox và Safari — không phụ thuộc trình duyệt có giải mã được webm/mp4 hay không.
import { ac } from "./sfx";
import { STORAGE_KEYS } from "../config";

export const MAX_RECORD_MS = 2000;

export class RecorderError extends Error {}

export interface Pcm {
  samples: Float32Array;
  sampleRate: number;
}

export interface Recording {
  /** Gọi để dừng sớm; nếu không sẽ tự dừng sau MAX_RECORD_MS */
  stop(): void;
  result: Promise<Pcm>;
  /** Tên micro đang ghi — để báo người chơi khi ghi ra toàn im lặng */
  micLabel: string;
}

export interface MicInfo {
  deviceId: string;
  label: string;
}

/** Danh sách micro. Rỗng nếu chưa cấp quyền micro (lúc đó trình duyệt giấu tên thiết bị). */
export async function listMics(): Promise<MicInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "audioinput" && d.label)
    .map((d) => ({ deviceId: d.deviceId, label: d.label }));
}

export function getSavedMic(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.mic);
  } catch {
    return null;
  }
}

export function saveMic(deviceId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.mic, deviceId);
  } catch {
    /* bỏ qua */
  }
}

/**
 * Micro sẽ dùng: micro người chơi đã chọn → micro mặc định của hệ thống → micro thật đầu tiên.
 * Không để trình duyệt tự chọn: Chrome trên Mac có thể đưa micro ảo im lặng
 * (Background Music, Teams Audio...) nên ghi xong chỉ toàn khoảng lặng.
 */
export async function chooseMic(): Promise<string | undefined> {
  const mics = await listMics();
  if (!mics.length) return undefined;
  const saved = getSavedMic();
  if (saved && mics.some((m) => m.deviceId === saved)) return saved;
  if (mics.some((m) => m.deviceId === "default")) return "default";
  return (mics.find((m) => !/virtual|ảo/i.test(m.label)) ?? mics[0]).deviceId;
}

const micConstraints = (id?: string): MediaStreamConstraints => ({
  audio: {
    deviceId: id ? { exact: id } : undefined,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
});

async function openMic(): Promise<MediaStream> {
  let id = await chooseMic();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(micConstraints(id));
  } catch (e) {
    // Micro đã lưu không còn (VD: rút tai nghe) → dùng micro mặc định
    const n = (e as DOMException).name;
    if (!id || (n !== "OverconstrainedError" && n !== "NotFoundError")) throw e;
    id = undefined;
    stream = await navigator.mediaDevices.getUserMedia(micConstraints());
  }
  if (!id) {
    // Lần đầu: chưa có quyền nên chưa biết tên micro — giờ đã có, chọn lại cho đúng micro thật
    const want = await chooseMic();
    const cur = stream.getAudioTracks()[0]?.getSettings().deviceId;
    if (want && want !== cur) {
      try {
        const better = await navigator.mediaDevices.getUserMedia(micConstraints(want));
        stream.getTracks().forEach((t) => t.stop());
        stream = better;
      } catch {
        /* giữ micro đang mở */
      }
    }
  }
  return stream;
}

export async function startRecording(): Promise<Recording> {
  const a = ac();
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !a) {
    throw new RecorderError("Trình duyệt này không ghi âm được (cần HTTPS hoặc localhost).");
  }
  let stream: MediaStream;
  try {
    stream = await openMic();
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === "NotAllowedError") throw new RecorderError("Bạn chưa cho phép micro.");
    throw new RecorderError(`Không mở được micro (${name}).`);
  }
  if (a.state === "suspended") await a.resume();

  const source = a.createMediaStreamSource(stream);
  // ScriptProcessor đã cũ nhưng mọi trình duyệt đều hỗ trợ và không cần file worklet riêng.
  const proc = a.createScriptProcessor(4096, 1, 1);
  const mute = a.createGain();
  mute.gain.value = 0; // không phát tiếng micro ra loa
  const chunks: Float32Array[] = [];
  let total = 0;
  const maxSamples = Math.ceil((a.sampleRate * MAX_RECORD_MS) / 1000);
  let finish!: () => void;

  const result = new Promise<Pcm>((resolve, reject) => {
    let done = false;
    finish = () => {
      if (done) return;
      done = true;
      proc.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      if (!total) return reject(new RecorderError("Không ghi được gì."));
      const samples = new Float32Array(total);
      let o = 0;
      for (const c of chunks) {
        samples.set(c, o);
        o += c.length;
      }
      resolve({ samples, sampleRate: a.sampleRate });
    };
  });

  proc.onaudioprocess = (e) => {
    const input = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(input));
    total += input.length;
    if (total >= maxSamples) finish();
  };
  source.connect(proc);
  proc.connect(mute).connect(a.destination);
  const timer = window.setTimeout(() => finish(), MAX_RECORD_MS + 200);

  return {
    stop() {
      window.clearTimeout(timer);
      finish();
    },
    result,
    micLabel: stream.getAudioTracks()[0]?.label ?? "",
  };
}
