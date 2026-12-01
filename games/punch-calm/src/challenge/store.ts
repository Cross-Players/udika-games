/**
 * KHO THỬ THÁCH TRÊN MÁY (offline). Dùng khi quản trị không kết nối máy chủ ("chế độ thiết bị riêng").
 * - "challenges": bản hiện hành (nháp hoặc đã xuất bản) — sửa được.
 * - "challengeVersions": mỗi lần XUẤT BẢN tạo một bản ghi `${id}@${version}` BẤT BIẾN (không bao giờ ghi đè).
 * Gán vào sự kiện = chép bản đã xuất bản vào EventRecord.modes (snapshot). Phân quyền nhiều cấp chỉ có ở máy chủ.
 */
import { STORES, get, getAll, put } from "../theme/db";
import { newChallengeId, validateChallenge, type Challenge, type GameModeKey } from "./schema";

export interface VersionRec {
  key: string;
  challengeId: string;
  version: number;
  data: Challenge;
  publishedAt: number;
  publishedBy: string;
}

export class ChallengeError extends Error {}

export async function listChallenges(mode?: GameModeKey): Promise<Challenge[]> {
  const all = (await getAll<Challenge>(STORES.challenges)).map((c) => validateChallenge(c).value);
  return all.filter((c) => c.status !== "archived" && (!mode || c.mode === mode)).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getChallenge(id: string): Promise<Challenge | null> {
  const c = await get<Challenge>(STORES.challenges, id);
  return c ? validateChallenge(c).value : null;
}

/** Lưu nháp. Sửa bản đã xuất bản → trở thành nháp (bản đã xuất bản cũ vẫn nằm nguyên trong challengeVersions). */
export async function saveDraft(raw: Challenge, by: string, ifUpdatedAt?: number): Promise<{ challenge: Challenge; warnings: string[] }> {
  const v = validateChallenge(raw);
  if (!v.ok) throw new ChallengeError(v.errors.join(" "));
  const prev = await get<Challenge>(STORES.challenges, v.value.id);
  if (prev && ifUpdatedAt !== undefined && prev.updatedAt !== ifUpdatedAt) throw new ChallengeError("Thử thách vừa được sửa ở cửa sổ khác — tải lại trước khi lưu.");
  if (prev && prev.mode !== v.value.mode) throw new ChallengeError("Không đổi được chế độ của thử thách đã tạo.");
  const now = Date.now();
  const c: Challenge = { ...v.value, scope: "local", status: "draft", version: prev?.version ?? 0, createdAt: prev?.createdAt ?? now, createdBy: prev?.createdBy || by, updatedAt: now, updatedBy: by };
  await put(STORES.challenges, c);
  const check = await get<Challenge>(STORES.challenges, c.id);
  if (!check || check.updatedAt !== now) throw new ChallengeError("Chưa lưu được — bộ nhớ trình duyệt có vấn đề.");
  return { challenge: c, warnings: v.warnings };
}

export async function publishChallenge(id: string, by: string): Promise<Challenge> {
  const cur = await getChallenge(id);
  if (!cur) throw new ChallengeError("Không tìm thấy thử thách.");
  const v = validateChallenge(cur, { forPublish: true });
  if (!v.ok) throw new ChallengeError(v.errors.join(" "));
  const version = cur.version + 1;
  const now = Date.now();
  const c: Challenge = { ...v.value, status: "published", version, updatedAt: now, updatedBy: by };
  const key = `${id}@${version}`;
  if (await get(STORES.challengeVersions, key)) throw new ChallengeError("Phiên bản này đã tồn tại.");
  await put<VersionRec>(STORES.challengeVersions, { key, challengeId: id, version, data: c, publishedAt: now, publishedBy: by });
  await put(STORES.challenges, c);
  return c;
}

export async function duplicateChallenge(id: string, by: string, title?: string): Promise<Challenge> {
  const src = await getChallenge(id);
  if (!src) throw new ChallengeError("Không tìm thấy thử thách.");
  const now = Date.now();
  const c: Challenge = { ...src, id: newChallengeId(), title: title || `${src.title} (bản sao)`.slice(0, 60), status: "draft", version: 0, parentId: src.id, parentVersion: src.version, createdBy: by, updatedBy: by, createdAt: now, updatedAt: now };
  await put(STORES.challenges, c);
  return c;
}

/** Lưu trữ (không xoá cứng): sự kiện đã gán vẫn giữ snapshot */
export async function archiveChallenge(id: string, by: string): Promise<void> {
  const c = await getChallenge(id);
  if (!c) return;
  await put(STORES.challenges, { ...c, status: "archived", updatedAt: Date.now(), updatedBy: by });
}

export async function listVersions(id: string): Promise<VersionRec[]> {
  return (await getAll<VersionRec>(STORES.challengeVersions)).filter((v) => v.challengeId === id).sort((a, b) => b.version - a.version);
}

export async function getVersion(id: string, version: number): Promise<Challenge | null> {
  const v = await get<VersionRec>(STORES.challengeVersions, `${id}@${version}`);
  return v ? validateChallenge(v.data).value : null;
}

/** Tạo thử thách từ bản mẫu (tuỳ chọn nhân bản từ snapshot của sự kiện cũ) */
export async function importChallenge(c: Challenge, by: string): Promise<Challenge> {
  const now = Date.now();
  const v = validateChallenge({ ...c, id: newChallengeId(), status: "draft", version: 0, parentId: c.id, parentVersion: c.version, createdAt: now, updatedAt: now, createdBy: by, updatedBy: by });
  if (!v.ok) throw new ChallengeError(v.errors.join(" "));
  await put(STORES.challenges, v.value);
  return v.value;
}
