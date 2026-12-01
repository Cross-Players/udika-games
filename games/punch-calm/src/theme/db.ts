/**
 * IndexedDB của Punch Calm. Mọi hàm ghi chỉ resolve khi giao dịch đã HOÀN TẤT (tx.oncomplete) —
 * không bao giờ báo "đã lưu" khi dữ liệu chưa thực sự được ghi (bộ nhớ đầy, bị chặn...).
 */
/**
 * Tên riêng, KHÔNG dùng chung "punchcalm" (cơ sở dữ liệu tiếng kêu tự ghi, audio/customVoices.ts, đang ở v2):
 * hai nơi mở cùng tên với bộ bảng khác nhau thì nơi mở sau thiếu bảng → lỗi lưu.
 */
const DB_NAME = "punchcalm-data";
// v2 (Phần 56): thêm kho "characters" (thư viện nhân vật). Nâng cấp chỉ THÊM bảng, không đụng dữ liệu cũ.
// v3 (bản 0.6): thêm "challenges" (thử thách: bản nháp / hiện hành) và "challengeVersions" (các bản ĐÃ XUẤT BẢN, bất biến).
const DB_VERSION = 3;
export const STORES = { events: "events", assets: "assets", plays: "plays", characters: "characters", challenges: "challenges", challengeVersions: "challengeVersions" } as const;

let dbp: Promise<IDBDatabase> | null = null;

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageError";
  }
}

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      reject(new StorageError("Trình duyệt này không cho lưu dữ liệu (IndexedDB bị chặn)."));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.events)) db.createObjectStore(STORES.events, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.assets)) db.createObjectStore(STORES.assets, { keyPath: "id" });
      // lượt chơi (kết quả + danh hiệu)
      if (!db.objectStoreNames.contains(STORES.plays)) db.createObjectStore(STORES.plays, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.characters)) db.createObjectStore(STORES.characters, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.challenges)) db.createObjectStore(STORES.challenges, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.challengeVersions)) db.createObjectStore(STORES.challengeVersions, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new StorageError(`Không mở được bộ nhớ: ${req.error?.message ?? "lỗi không rõ"}`));
    req.onblocked = () => reject(new StorageError("Bộ nhớ đang bị một tab khác giữ. Đóng các tab Punch Calm khác rồi thử lại."));
  });
  dbp.catch(() => (dbp = null));
  return dbp;
}

function wrapError(e: unknown): StorageError {
  const name = (e as DOMException)?.name;
  if (name === "QuotaExceededError") return new StorageError("Bộ nhớ trình duyệt đã đầy — chưa lưu được. Xoá bớt sự kiện cũ hoặc dùng ảnh nhỏ hơn.");
  return new StorageError(`Lưu thất bại: ${(e as Error)?.message ?? name ?? "lỗi không rõ"}`);
}

export async function put<T>(store: string, value: T): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(value);
    } catch (e) {
      reject(wrapError(e));
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapError(tx.error));
    tx.onabort = () => reject(wrapError(tx.error));
  });
}

export async function get<T>(store: string, key: string): Promise<T | undefined> {
  const db = await open();
  return new Promise<T | undefined>((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(wrapError(req.error));
  });
}

export async function getAll<T>(store: string): Promise<T[]> {
  const db = await open();
  return new Promise<T[]>((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(wrapError(req.error));
  });
}

export async function del(store: string, key: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(wrapError(tx.error));
  });
}

/** Dung lượng còn trống (MB), null nếu trình duyệt không cho biết */
export async function freeSpaceMB(): Promise<number | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e?.quota) return null;
    return Math.round((e.quota - (e.usage ?? 0)) / 1048576);
  } catch {
    return null;
  }
}
