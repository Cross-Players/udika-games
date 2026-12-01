/**
 * Kết nối máy chủ (API phân quyền). Token phiên lưu ở sessionStorage (đóng trình duyệt là hết) — KHÔNG có mật khẩu
 * hay khoá bí mật nào trong frontend. Mọi quyền do máy chủ quyết định; giao diện chỉ ẩn nút cho gọn.
 */
const KEY = "punchcalm.adminToken";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function token(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const t = token();
  let res: Response;
  try {
    res = await fetch(path, { method, headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Không kết nối được máy chủ (mất mạng?). Có thể dùng chế độ “Dữ liệu trên máy”.");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* không phải JSON */
  }
  if (!res.ok) {
    if (res.status === 401) sessionStorage.removeItem(KEY);
    throw new ApiError(res.status, (data as { error?: string })?.error ?? `Lỗi máy chủ (${res.status}).`);
  }
  return data as T;
}

export async function login(email: string, password: string): Promise<void> {
  const r = await api<{ token: string }>("POST", "/api/auth/login", { email, password });
  sessionStorage.setItem(KEY, r.token);
}

export async function logout(): Promise<void> {
  await api("POST", "/api/auth/logout").catch(() => {});
  sessionStorage.removeItem(KEY);
}

export interface Me {
  id: string;
  tenantId: string | null;
  role: string;
  email: string;
  name: string;
  permissions: string[];
}
