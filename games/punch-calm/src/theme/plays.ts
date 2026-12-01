import { STORES, get, getAll, put, StorageError } from "./db";
import type { RoundStats } from "../engine/score";

/**
 * Hồ sơ mỗi lượt chơi. Danh hiệu và lời chúc được LƯU NGUYÊN VĂN cùng lượt (kèm phiên bản bộ danh hiệu),
 * nên sau này sửa bộ danh hiệu cũng không làm sai hồ sơ cũ. Không bao giờ ghi đè lượt đã lưu (Match ID duy nhất).
 */
export interface PlayRecord {
  id: string;
  eventId: string;
  eventName: string;
  /** Người chơi (giai đoạn Championship sẽ gắn Participant ID); chơi tự do = null */
  participantId: string | null;
  playerName: string;
  /** Chơi thử / thi đấu chính thức (giai đoạn Championship) */
  kind: "quick" | "official";
  durationS: number;
  difficulty: string;
  seed: number;
  score: number;
  stats: RoundStats;
  award: { id: string; name: string; message: string; version: number } | null;
  personalBest: number;
  newRecord: boolean;
  finishedAt: number;
  appVersion: string;
  /** Chữ ký thể lệ combo dùng trong ván (Phần 53) — đối chiếu khi thi đấu: mọi lượt phải cùng luật */
  comboSig?: string;
  /** Chế độ + thử thách + phiên bản dùng trong lượt (bản 0.6). Lượt cũ không có = Punch Clown. */
  mode?: string;
  challengeId?: string | null;
  challengeVersion?: number | null;
  challengeTitle?: string | null;
  rankBy?: string;
}

export function newMatchId(): string {
  return `m-${crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`}`;
}

/** Lưu lượt chơi. Chỉ resolve khi đã ghi và đọc lại được. Không ghi đè lượt có cùng Match ID. */
export async function savePlay(p: PlayRecord): Promise<void> {
  const existing = await get<PlayRecord>(STORES.plays, p.id);
  if (existing) throw new StorageError("Lượt chơi này đã được lưu trước đó (không ghi đè).");
  await put(STORES.plays, p);
  const check = await get<PlayRecord>(STORES.plays, p.id);
  if (!check || check.score !== p.score) throw new StorageError("Kết quả chưa được lưu đúng.");
}

/** Phần 61: "Cho phép cập nhật tên sau khi thi đấu" — chỉ đổi tên hiển thị, KHÔNG đổi điểm / id */
export async function renamePlay(id: string, playerName: string): Promise<void> {
  const p = await get<PlayRecord>(STORES.plays, id);
  if (!p) throw new StorageError("Không tìm thấy lượt chơi.");
  await put(STORES.plays, { ...p, playerName });
}

export async function listPlays(eventId: string): Promise<PlayRecord[]> {
  return (await getAll<PlayRecord>(STORES.plays)).filter((p) => p.eventId === eventId).sort((a, b) => b.finishedAt - a.finishedAt);
}
