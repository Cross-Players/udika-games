import { customVoices, SilentRecordingError } from "../audio/customVoices";
import {
  MAX_RECORD_MS,
  RecorderError,
  chooseMic,
  listMics,
  saveMic,
  startRecording,
  type Recording,
} from "../audio/recorder";
import { unlockAudio } from "../audio/sfx";
import { GRUNT_WORDS, voice } from "../audio/voice";

let active: Recording | null = null;

/** Ô chọn micro trong cài đặt — chỉ hiện khi đã cấp quyền micro (trước đó trình duyệt giấu tên). */
export async function refreshMicSelect(): Promise<void> {
  const wrap = document.getElementById("mic-pick");
  const sel = document.getElementById("mic-select") as HTMLSelectElement | null;
  if (!wrap || !sel) return;
  try {
    const mics = await listMics();
    wrap.hidden = mics.length < 2;
    sel.innerHTML = "";
    for (const m of mics) sel.add(new Option(m.label, m.deviceId));
    const cur = await chooseMic();
    if (cur) sel.value = cur;
    sel.onchange = () => saveMic(sel.value);
  } catch {
    wrap.hidden = true;
  }
}

/** Ô tiếng kêu của một đối thủ: ghi âm / chọn file / nghe thử / xoá. Lưu ngay, không cần bấm Lưu. */
export function renderVoiceSlot(el: HTMLElement, enemy: number): void {
  el.innerHTML = `<span class="voice-label">Tiếng kêu:</span>`;
  const note = document.createElement("span");
  note.className = "voice-note";
  const fail = (msg: string) => {
    note.textContent = msg;
    note.classList.add("err");
  };

  if (customVoices.has(enemy)) {
    const play = button("▶ Nghe", "Nghe thử");
    const rerec = button("🎙️ Ghi lại", "Ghi đè tiếng mới");
    const del = button("✕", "Xoá, dùng tiếng mặc định");
    del.classList.add("x");
    play.onclick = () => {
      unlockAudio();
      customVoices.play(enemy, false);
    };
    del.onclick = async () => {
      await customVoices.remove(enemy);
      renderVoiceSlot(el, enemy);
    };
    rerec.onclick = () => record(rerec);
    el.append(play, rerec, del);
  } else {
    const def = button(`▶ ${GRUNT_WORDS.map((w) => w.replace("!", "")).join(" / ")}`, "Nghe tiếng mặc định");
    def.classList.add("voice-default");
    def.onclick = () => {
      unlockAudio();
      voice.preview(enemy);
    };
    const rec = button("🎙️ Ghi tiếng của bạn", `Ghi âm tối đa ${MAX_RECORD_MS / 1000} giây`);
    rec.onclick = () => record(rec);
    el.append(def, rec);
  }

  async function record(btn: HTMLButtonElement) {
    unlockAudio();
    if (active) return active.stop(); // bấm lần nữa để dừng sớm
    note.classList.remove("err");
    try {
      active = await startRecording();
      btn.classList.add("recording");
      btn.textContent = "⏺ Dừng";
      note.textContent = "Đang ghi... hét thật “thảm thiết” nào!";
      void refreshMicSelect(); // vừa cấp quyền micro → giờ mới có tên các micro
      const pcm = await active.result;
      try {
        await customVoices.savePcm(enemy, pcm);
      } catch (e) {
        if (e instanceof SilentRecordingError && active.micLabel)
          throw new SilentRecordingError(
            `Micro “${active.micLabel}” không thu được tiếng — nói to hơn, hoặc chọn micro khác ở ô 🎙️ Micro bên dưới.`,
          );
        throw e;
      }
      active = null;
      renderVoiceSlot(el, enemy);
      customVoices.play(enemy, false);
    } catch (e) {
      active = null;
      btn.classList.remove("recording");
      btn.textContent = "🎙️ Ghi lại";
      fail(e instanceof RecorderError || e instanceof SilentRecordingError ? e.message : "Không ghi được, thử lại nhé.");
    }
  }

  // Hoặc chọn file âm thanh có sẵn
  const file = document.createElement("label");
  file.className = "voice-file";
  file.title = "Chọn file âm thanh (mp3, m4a, wav — tối đa 1 MB)";
  file.innerHTML = `📁<input type="file" accept="audio/*" hidden />`;
  const input = file.querySelector("input")!;
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    if (f.size > 1_000_000) return fail("File quá lớn (tối đa 1 MB).");
    try {
      unlockAudio();
      await customVoices.saveFile(enemy, f);
      renderVoiceSlot(el, enemy);
      customVoices.play(enemy, false);
    } catch (e) {
      fail(e instanceof SilentRecordingError ? e.message : "Không đọc được file này.");
    }
  };
  el.append(file, note);
}

function button(text: string, title: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.title = title;
  return b;
}
