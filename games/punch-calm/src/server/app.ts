/**
 * API PUNCH CALM (Cloudflare Pages Functions + D1). Mọi quyền được kiểm Ở ĐÂY — giao diện chỉ ẩn/hiện cho tiện.
 * - Mỗi request đọc lại người dùng + quyền từ CSDL → thu hồi quyền / khoá tài khoản / khoá doanh nghiệp có hiệu lực NGAY.
 * - Mọi truy vấn dữ liệu doanh nghiệp lọc theo tenant_id của người gọi (Super Admin: toàn hệ thống).
 * - Mọi thay đổi ghi audit_logs.
 * - Kết quả lượt chơi: idempotent theo id lượt (máy trạm gửi lại khi mạng chập chờn không bị trùng).
 * - Dữ liệu thử thách luôn qua validateChallenge() (dùng CHUNG với trình duyệt).
 */
import { GAME_MODES, MODE_INFO, validateChallenge, newChallengeId, type Challenge } from "../challenge/schema";
import { ALL_PERMS, PERMISSIONS, ROLE_DEFAULTS, ROLE_NAME, ROLE_RANK, canGrant, effectivePerms, isPerm, isRole, type Actor, type Perm, type Role } from "./rbac";
import { MIGRATION_0001 } from "./schema.sql";

// ---------------------------------------------------------------- D1 tối thiểu (Cloudflare D1 và bộ chuyển SQLite trong test đều khớp)
export interface D1Stmt {
  bind(...v: unknown[]): D1Stmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface D1Like {
  prepare(sql: string): D1Stmt;
}
export interface Env {
  DB: D1Like;
  /** chỉ dùng MỘT lần để tạo Super Admin đầu tiên (đặt bằng `wrangler secret`, không bao giờ nằm trong frontend) */
  BOOTSTRAP_TOKEN?: string;
}

const SESSION_MS = 12 * 3600 * 1000;
const PBKDF2_ITER = 100_000;
const enc = new TextEncoder();

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
const deny = (m = "Bạn không có quyền thực hiện thao tác này.") => new HttpError(403, m);
const bad = (m: string) => new HttpError(400, m);
const notFound = (m = "Không tìm thấy.") => new HttpError(404, m);

function hex(buf: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomHex(n: number): string {
  return hex(crypto.getRandomValues(new Uint8Array(n)));
}
async function sha256(s: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
async function hashPassword(pw: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: PBKDF2_ITER }, key, 256);
  return hex(bits);
}
/** so sánh thời gian hằng (không lộ độ dài khớp qua thời gian) */
function safeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const id = (p: string) => `${p}_${randomHex(8)}`;
const str = (v: unknown, max = 120) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f‪-‮]/g, "").trim().slice(0, max) : "");

// ---------------------------------------------------------------- khởi tạo CSDL
let migrated = new WeakSet<D1Like>();
export async function migrate(db: D1Like): Promise<void> {
  if (migrated.has(db)) return;
  // từng câu lệnh một (D1 exec yêu cầu định dạng riêng; prepare().run() chạy giống nhau trên D1 và SQLite)
  for (const stmt of MIGRATION_0001.split(";").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean)) await db.prepare(stmt).run();
  for (const r of Object.keys(ROLE_RANK) as Role[]) {
    await db.prepare("INSERT OR IGNORE INTO roles (key, rank, name) VALUES (?, ?, ?)").bind(r, ROLE_RANK[r], ROLE_NAME[r]).run();
    for (const p of ROLE_DEFAULTS[r]) await db.prepare("INSERT OR IGNORE INTO role_permissions (role, perm) VALUES (?, ?)").bind(r, p).run();
  }
  for (const p of ALL_PERMS) await db.prepare("INSERT OR IGNORE INTO permissions (key, description) VALUES (?, ?)").bind(p, PERMISSIONS[p]).run();
  for (let i = 0; i < GAME_MODES.length; i++) {
    const k = GAME_MODES[i];
    await db.prepare("INSERT OR IGNORE INTO game_modes (key, name, enabled, ord) VALUES (?, ?, 1, ?)").bind(k, MODE_INFO[k].name, i).run();
  }
  migrated.add(db);
}
/** chỉ cho test: chạy migrate lại trên CSDL mới */
export function _resetMigrated(): void {
  migrated = new WeakSet();
}

async function audit(db: D1Like, a: Actor | null, action: string, target: string, detail: unknown = {}, tenantId: string | null = a?.tenantId ?? null): Promise<void> {
  await db.prepare("INSERT INTO audit_logs (at, user_id, tenant_id, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)").bind(Date.now(), a?.id ?? null, tenantId, action, target, JSON.stringify(detail)).run();
}

// ---------------------------------------------------------------- xác thực
async function actorFrom(req: Request, db: D1Like): Promise<Actor> {
  const h = req.headers.get("authorization") ?? "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!/^[0-9a-f]{64}$/.test(token)) throw new HttpError(401, "Chưa đăng nhập.");
  const row = await db
    .prepare(
      `SELECT u.id, u.tenant_id, u.role, u.status, s.expires_at, t.status AS tstatus FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN tenants t ON t.id = u.tenant_id WHERE s.token_hash = ?`,
    )
    .bind(await sha256(token))
    .first<{ id: string; tenant_id: string | null; role: string; status: string; expires_at: number; tstatus: string | null }>();
  if (!row || row.expires_at < Date.now()) throw new HttpError(401, "Phiên đăng nhập đã hết hạn.");
  if (row.status !== "active") throw new HttpError(403, "Tài khoản đã bị khoá.");
  if (row.tenant_id && row.tstatus !== "active") throw new HttpError(403, "Doanh nghiệp của bạn đang bị khoá.");
  if (!isRole(row.role)) throw new HttpError(403, "Vai trò không hợp lệ.");
  const ov = await db.prepare("SELECT perm, effect FROM user_permissions WHERE user_id = ?").bind(row.id).all<{ perm: string; effect: string }>();
  return { id: row.id, tenantId: row.tenant_id, role: row.role, perms: effectivePerms(row.role, ov.results) };
}

function need(a: Actor, p: Perm): void {
  if (!a.perms.has(p)) throw deny(`Thiếu quyền: ${PERMISSIONS[p]}.`);
}
/** dữ liệu của doanh nghiệp `tenantId` — người gọi phải cùng doanh nghiệp (Super Admin: mọi nơi) */
function sameTenant(a: Actor, tenantId: string | null): void {
  if (a.role === "SUPER_ADMIN") return;
  if (!tenantId || tenantId !== a.tenantId) throw notFound(); // không tiết lộ dữ liệu đơn vị khác tồn tại
}

// ---------------------------------------------------------------- router
type Handler = (ctx: { req: Request; env: Env; db: D1Like; params: string[]; body: Record<string, unknown>; url: URL }) => Promise<unknown>;
const routes: [string, RegExp, Handler][] = [];
function route(method: string, path: string, h: Handler): void {
  routes.push([method, new RegExp("^" + path.replace(/:\w+/g, "([A-Za-z0-9_-]+)") + "$"), h]);
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  try {
    await migrate(env.DB);
    for (const [m, re, h] of routes) {
      if (m !== req.method) continue;
      const mm = url.pathname.match(re);
      if (!mm) continue;
      let body: Record<string, unknown> = {};
      if (req.method !== "GET" && req.method !== "DELETE") {
        const text = await req.text();
        if (text.length > 2_000_000) throw bad("Dữ liệu quá lớn.");
        try {
          body = text ? JSON.parse(text) : {};
        } catch {
          throw bad("JSON không hợp lệ.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) throw bad("Dữ liệu phải là object JSON.");
      }
      return json(200, await h({ req, env, db: env.DB, params: mm.slice(1), body, url }));
    }
    return json(404, { error: "Không có API này." });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    return json(500, { error: "Lỗi máy chủ." });
  }
}

// ---------------------------------------------------------------- khởi tạo Super Admin đầu tiên
route("POST", "/api/setup", async ({ env, db, body }) => {
  if (!env.BOOTSTRAP_TOKEN || env.BOOTSTRAP_TOKEN.length < 24) throw deny("Máy chủ chưa đặt BOOTSTRAP_TOKEN (≥ 24 ký tự).");
  if (!safeEq(str(body.token, 200), env.BOOTSTRAP_TOKEN)) throw deny("Sai mã khởi tạo.");
  const n = await db.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
  if ((n?.n ?? 0) > 0) throw deny("Hệ thống đã có tài khoản — không khởi tạo lại.");
  const u = await createUserRow(db, null, { email: body.email, name: body.name, password: body.password, role: "SUPER_ADMIN" }, "setup");
  await audit(db, null, "setup.super_admin", u, {}, null);
  return { ok: true, userId: u };
});

async function createUserRow(db: D1Like, tenantId: string | null, b: Record<string, unknown>, by: string): Promise<string> {
  const email = str(b.email, 120).toLowerCase();
  const password = typeof b.password === "string" ? b.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad("Email không hợp lệ.");
  if (password.length < 10) throw bad("Mật khẩu tối thiểu 10 ký tự.");
  if (!isRole(b.role)) throw bad("Vai trò không hợp lệ.");
  const exists = await db.prepare("SELECT 1 AS x FROM users WHERE email = ?").bind(email).first();
  if (exists) throw bad("Email đã được dùng.");
  const uid = id("u");
  const salt = randomHex(16);
  await db
    .prepare("INSERT INTO users (id, tenant_id, email, name, role, pass_hash, pass_salt, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)")
    .bind(uid, tenantId, email, str(b.name, 80) || email, b.role, await hashPassword(password, salt), salt, Date.now(), by)
    .run();
  return uid;
}

// ---------------------------------------------------------------- đăng nhập
route("POST", "/api/auth/login", async ({ db, body }) => {
  const email = str(body.email, 120).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const since = Date.now() - 15 * 60 * 1000;
  const fails = await db.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE email = ? AND at > ?").bind(email, since).first<{ n: number }>();
  if ((fails?.n ?? 0) >= 5) throw new HttpError(429, "Sai quá nhiều lần — thử lại sau 15 phút.");
  const u = await db.prepare("SELECT id, pass_hash, pass_salt, status, tenant_id FROM users WHERE email = ?").bind(email).first<{ id: string; pass_hash: string; pass_salt: string; status: string; tenant_id: string | null }>();
  const ok = u ? safeEq(await hashPassword(password, u.pass_salt), u.pass_hash) : (await hashPassword(password, "x"), false);
  if (!u || !ok) {
    await db.prepare("INSERT INTO login_attempts (email, at) VALUES (?, ?)").bind(email, Date.now()).run();
    throw new HttpError(401, "Sai email hoặc mật khẩu.");
  }
  if (u.status !== "active") throw deny("Tài khoản đã bị khoá.");
  const token = randomHex(32);
  await db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), u.id, Date.now() + SESSION_MS, Date.now()).run();
  await db.prepare("DELETE FROM login_attempts WHERE email = ?").bind(email).run();
  await audit(db, { id: u.id, tenantId: u.tenant_id, role: "STATION_OPERATOR", perms: new Set() }, "auth.login", u.id);
  return { token, expiresIn: SESSION_MS / 1000 };
});

route("POST", "/api/auth/logout", async ({ req, db }) => {
  const h = req.headers.get("authorization") ?? "";
  if (h.startsWith("Bearer ")) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(h.slice(7))).run();
  return { ok: true };
});

route("GET", "/api/me", async ({ req, db }) => {
  const a = await actorFrom(req, db);
  const u = await db.prepare("SELECT email, name FROM users WHERE id = ?").bind(a.id).first<{ email: string; name: string }>();
  return { id: a.id, tenantId: a.tenantId, role: a.role, email: u?.email, name: u?.name, permissions: [...a.perms].sort() };
});

// ---------------------------------------------------------------- doanh nghiệp (Super Admin)
route("GET", "/api/tenants", async ({ req, db }) => {
  const a = await actorFrom(req, db);
  need(a, "tenant.manage");
  return (await db.prepare("SELECT id, name, status, created_at FROM tenants ORDER BY created_at").all()).results;
});
route("POST", "/api/tenants", async ({ req, db, body }) => {
  const a = await actorFrom(req, db);
  need(a, "tenant.manage");
  const name = str(body.name, 100);
  if (!name) throw bad("Chưa có tên doanh nghiệp.");
  const tid = id("t");
  await db.prepare("INSERT INTO tenants (id, name, status, created_at, created_by) VALUES (?, ?, 'active', ?, ?)").bind(tid, name, Date.now(), a.id).run();
  await audit(db, a, "tenant.create", tid, { name }, tid);
  return { id: tid };
});
route("PATCH", "/api/tenants/:id", async ({ req, db, body, params }) => {
  const a = await actorFrom(req, db);
  need(a, "tenant.manage");
  const status = body.status === "locked" ? "locked" : body.status === "active" ? "active" : null;
  if (!status) throw bad("Trạng thái không hợp lệ.");
  const r = await db.prepare("UPDATE tenants SET status = ? WHERE id = ?").bind(status, params[0]).run();
  if (!r.meta.changes) throw notFound();
  await audit(db, a, `tenant.${status === "locked" ? "lock" : "unlock"}`, params[0], {}, params[0]);
  return { ok: true };
});

// ---------------------------------------------------------------- tài khoản + quyền
route("GET", "/api/users", async ({ req, db, url }) => {
  const a = await actorFrom(req, db);
  need(a, "user.manage");
  const tenant = a.role === "SUPER_ADMIN" ? url.searchParams.get("tenant") : a.tenantId;
  const rows = tenant
    ? await db.prepare("SELECT id, tenant_id, email, name, role, status, created_at FROM users WHERE tenant_id = ? ORDER BY created_at").bind(tenant).all()
    : await db.prepare("SELECT id, tenant_id, email, name, role, status, created_at FROM users ORDER BY created_at").all();
  const out = [];
  for (const u of rows.results as { id: string; role: Role }[]) {
    const ov = await db.prepare("SELECT perm, effect FROM user_permissions WHERE user_id = ?").bind(u.id).all<{ perm: string; effect: string }>();
    out.push({ ...u, overrides: ov.results, permissions: [...effectivePerms(u.role, ov.results)].sort() });
  }
  return out;
});
route("POST", "/api/users", async ({ req, db, body }) => {
  const a = await actorFrom(req, db);
  need(a, "user.manage");
  if (!isRole(body.role)) throw bad("Vai trò không hợp lệ.");
  if (ROLE_RANK[body.role] >= ROLE_RANK[a.role]) throw deny("Không được tạo tài khoản cùng cấp hoặc cấp cao hơn bạn.");
  const tenantId = a.role === "SUPER_ADMIN" ? str(body.tenantId, 40) : a.tenantId;
  if (!tenantId) throw bad("Tài khoản phải thuộc một doanh nghiệp.");
  const t = await db.prepare("SELECT id FROM tenants WHERE id = ?").bind(tenantId).first();
  if (!t) throw notFound("Không có doanh nghiệp này.");
  const uid = await createUserRow(db, tenantId, body, a.id);
  await audit(db, a, "user.create", uid, { role: body.role, email: str(body.email) }, tenantId);
  return { id: uid };
});
async function targetUser(db: D1Like, a: Actor, uid: string): Promise<{ id: string; tenantId: string | null; role: Role }> {
  const u = await db.prepare("SELECT id, tenant_id, role FROM users WHERE id = ?").bind(uid).first<{ id: string; tenant_id: string | null; role: string }>();
  if (!u || !isRole(u.role)) throw notFound();
  if (a.role !== "SUPER_ADMIN" && u.tenant_id !== a.tenantId) throw notFound();
  return { id: u.id, tenantId: u.tenant_id, role: u.role };
}
route("PATCH", "/api/users/:id", async ({ req, db, body, params }) => {
  const a = await actorFrom(req, db);
  need(a, "user.manage");
  const t = await targetUser(db, a, params[0]);
  if (t.id === a.id) throw deny("Không được tự khoá / đổi vai trò của chính mình.");
  if (ROLE_RANK[t.role] >= ROLE_RANK[a.role]) throw deny("Không được sửa tài khoản cùng cấp hoặc cấp cao hơn.");
  if (body.status === "locked" || body.status === "active") {
    await db.prepare("UPDATE users SET status = ? WHERE id = ?").bind(body.status, t.id).run();
    if (body.status === "locked") await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(t.id).run();
    await audit(db, a, `user.${body.status === "locked" ? "lock" : "unlock"}`, t.id, {}, t.tenantId);
  }
  if (body.role !== undefined) {
    if (!isRole(body.role) || ROLE_RANK[body.role] >= ROLE_RANK[a.role]) throw deny("Không được nâng vai trò lên ngang hoặc cao hơn bạn.");
    await db.prepare("UPDATE users SET role = ? WHERE id = ?").bind(body.role, t.id).run();
    await audit(db, a, "user.role", t.id, { role: body.role }, t.tenantId);
  }
  return { ok: true };
});
/** body: { grant: Perm[], revoke: Perm[], reset: Perm[] } — reset = bỏ ghi đè, về mặc định của vai trò */
route("PUT", "/api/users/:id/permissions", async ({ req, db, body, params }) => {
  const a = await actorFrom(req, db);
  const t = await targetUser(db, a, params[0]);
  const lists = { grant: body.grant, revoke: body.revoke, reset: body.reset };
  for (const [effect, list] of Object.entries(lists)) {
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw bad(`${effect} phải là danh sách.`);
    for (const p of list) {
      if (!isPerm(p)) throw bad(`Quyền không tồn tại: ${String(p)}`);
      const why = canGrant(a, t, p);
      if (why) throw deny(why);
      if (effect === "reset") await db.prepare("DELETE FROM user_permissions WHERE user_id = ? AND perm = ?").bind(t.id, p).run();
      else
        await db
          .prepare("INSERT INTO user_permissions (user_id, perm, effect, granted_by, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, perm) DO UPDATE SET effect = excluded.effect, granted_by = excluded.granted_by, created_at = excluded.created_at")
          .bind(t.id, p, effect, a.id, Date.now())
          .run();
      await audit(db, a, `permission.${effect}`, t.id, { perm: p }, t.tenantId);
    }
  }
  return { ok: true };
});

// ---------------------------------------------------------------- chế độ chơi
route("GET", "/api/modes", async ({ req, db }) => {
  const a = await actorFrom(req, db);
  need(a, "library.view");
  return (await db.prepare("SELECT key, name, enabled, ord FROM game_modes ORDER BY ord").all()).results;
});
route("PATCH", "/api/modes/:key", async ({ req, db, body, params }) => {
  const a = await actorFrom(req, db);
  need(a, "mode.manage");
  const r = await db.prepare("UPDATE game_modes SET enabled = ? WHERE key = ?").bind(body.enabled ? 1 : 0, params[0]).run();
  if (!r.meta.changes) throw notFound();
  await audit(db, a, "mode.toggle", params[0], { enabled: !!body.enabled }, null);
  return { ok: true };
});

// ---------------------------------------------------------------- thử thách
interface ChRow {
  id: string;
  tenant_id: string | null;
  scope: string;
  mode: string;
  status: string;
  version: number;
  data: string;
  parent_id: string | null;
  parent_version: number | null;
  updated_at: number;
}
async function loadChallenge(db: D1Like, a: Actor, cid: string, write: boolean): Promise<ChRow> {
  const r = await db.prepare("SELECT * FROM challenge_templates WHERE id = ?").bind(cid).first<ChRow>();
  if (!r || r.status === "archived") throw notFound();
  if (r.scope === "system") {
    if (write && !a.perms.has("template.system")) throw deny("Mẫu hệ thống chỉ Super Admin (hoặc người được cấp quyền mẫu hệ thống) mới sửa được.");
    if (!write && r.status !== "published" && !a.perms.has("template.system")) throw notFound();
  } else sameTenant(a, r.tenant_id);
  return r;
}
function rowOut(r: ChRow): Challenge {
  return { ...(JSON.parse(r.data) as Challenge), id: r.id, tenantId: r.tenant_id, scope: r.scope as Challenge["scope"], status: r.status as Challenge["status"], version: r.version, parentId: r.parent_id, parentVersion: r.parent_version, updatedAt: r.updated_at };
}

route("GET", "/api/challenges", async ({ req, db, url }) => {
  const a = await actorFrom(req, db);
  need(a, "library.view");
  const mode = url.searchParams.get("mode");
  const rows =
    a.role === "SUPER_ADMIN"
      ? await db.prepare("SELECT * FROM challenge_templates WHERE status != 'archived' ORDER BY updated_at DESC").all<ChRow>()
      : await db
          .prepare("SELECT * FROM challenge_templates WHERE status != 'archived' AND (tenant_id = ? OR (scope = 'system' AND status = 'published')) ORDER BY updated_at DESC")
          .bind(a.tenantId)
          .all<ChRow>();
  return rows.results.filter((r) => !mode || r.mode === mode).map(rowOut);
});
route("GET", "/api/challenges/:id", async ({ req, db, params }) => {
  const a = await actorFrom(req, db);
  need(a, "library.view");
  return rowOut(await loadChallenge(db, a, params[0], false));
});
route("POST", "/api/challenges", async ({ req, db, body }) => {
  const a = await actorFrom(req, db);
  need(a, "challenge.create");
  const system = body.scope === "system";
  if (system) need(a, "template.system");
  if (!system && !a.tenantId) throw bad("Super Admin tạo thử thách cho doanh nghiệp: dùng tài khoản của doanh nghiệp, hoặc tạo mẫu hệ thống.");
  const v = validateChallenge(body.challenge);
  if (!v.ok) throw bad(v.errors.join(" "));
  const cid = newChallengeId();
  const now = Date.now();
  const c = { ...v.value, id: cid, status: "draft" as const, version: 0, createdBy: a.id, updatedBy: a.id, createdAt: now, updatedAt: now };
  await db
    .prepare("INSERT INTO challenge_templates (id, tenant_id, scope, mode, status, version, data, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'draft', 0, ?, ?, ?, ?, ?)")
    .bind(cid, system ? null : a.tenantId, system ? "system" : "tenant", c.mode, JSON.stringify(c), a.id, a.id, now, now)
    .run();
  await audit(db, a, "challenge.create", cid, { mode: c.mode, title: c.title, scope: system ? "system" : "tenant" });
  return { id: cid, warnings: v.warnings };
});
/** Lưu nháp. ifUpdatedAt: chống ghi đè khi hai người cùng sửa. Sửa bản đã xuất bản → bản nháp mới (sự kiện đang dùng bản cũ KHÔNG đổi). */
route("PUT", "/api/challenges/:id", async ({ req, db, body, params }) => {
  const a = await actorFrom(req, db);
  need(a, "challenge.edit");
  const r = await loadChallenge(db, a, params[0], true);
  if (body.ifUpdatedAt !== undefined && Number(body.ifUpdatedAt) !== r.updated_at) throw new HttpError(409, "Thử thách vừa được người khác sửa — tải lại trước khi lưu.");
  const v = validateChallenge(body.challenge);
  if (!v.ok) throw bad(v.errors.join(" "));
  if (v.value.mode !== r.mode) throw bad("Không đổi được chế độ chơi của thử thách đã tạo — hãy tạo thử thách mới.");
  const now = Date.now();
  const c = { ...v.value, id: r.id, status: "draft" as const, version: r.version, updatedBy: a.id, updatedAt: now };
  await db.prepare("UPDATE challenge_templates SET data = ?, status = 'draft', updated_by = ?, updated_at = ? WHERE id = ?").bind(JSON.stringify(c), a.id, now, r.id).run();
  await audit(db, a, "challenge.edit", r.id, { title: c.title }, r.tenant_id);
  return { ok: true, updatedAt: now, warnings: v.warnings };
});
route("POST", "/api/challenges/:id/publish", async ({ req, db, params }) => {
  const a = await actorFrom(req, db);
  need(a, "challenge.publish");
  const r = await loadChallenge(db, a, params[0], true);
  const v = validateChallenge(JSON.parse(r.data), { forPublish: true });
  if (!v.ok) throw bad(v.errors.join(" "));
  const version = r.version + 1;
  const now = Date.now();
  const c = { ...v.value, id: r.id, tenantId: r.tenant_id, scope: r.scope as Challenge["scope"], status: "published" as const, version, updatedAt: now, updatedBy: a.id };
  // phiên bản là BẤT BIẾN (khoá chính challenge_id + version, không có lệnh UPDATE nào cho bảng này)
  await db.prepare("INSERT INTO challenge_versions (challenge_id, version, data, published_by, published_at) VALUES (?, ?, ?, ?, ?)").bind(r.id, version, JSON.stringify(c), a.id, now).run();
  await db.prepare("UPDATE challenge_templates SET status = 'published', version = ?, data = ?, updated_by = ?, updated_at = ? WHERE id = ?").bind(version, JSON.stringify(c), a.id, now, r.id).run();
  await audit(db, a, "challenge.publish", r.id, { version }, r.tenant_id);
  return { ok: true, version };
});
route("POST", "/api/challenges/:id/duplicate", async ({ req, db, params, body }) => {
  const a = await actorFrom(req, db);
  need(a, "challenge.duplicate");
  const r = await loadChallenge(db, a, params[0], false);
  const toSystem = body.scope === "system";
  if (toSystem) need(a, "template.system");
  if (!toSystem && !a.tenantId) throw bad("Tài khoản không thuộc doanh nghiệp nào.");
  const src = rowOut(r);
  const cid = newChallengeId();
  const now = Date.now();
  const c = { ...src, id: cid, title: str(body.title, 60) || `${src.title} (bản sao)`, status: "draft" as const, version: 0, parentId: r.id, parentVersion: r.version, createdBy: a.id, updatedBy: a.id, createdAt: now, updatedAt: now };
  await db
    .prepare("INSERT INTO challenge_templates (id, tenant_id, scope, mode, status, version, data, parent_id, parent_version, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'draft', 0, ?, ?, ?, ?, ?, ?, ?)")
    .bind(cid, toSystem ? null : a.tenantId, toSystem ? "system" : "tenant", r.mode, JSON.stringify(c), r.id, r.version, a.id, a.id, now, now)
    .run();
  await audit(db, a, "challenge.duplicate", cid, { from: r.id, fromVersion: r.version });
  return { id: cid };
});
route("DELETE", "/api/challenges/:id", async ({ req, db, params }) => {
  const a = await actorFrom(req, db);
  need(a, "challenge.delete");
  const r = await loadChallenge(db, a, params[0], true);
  // lưu trữ, không xoá cứng: sự kiện đã gán vẫn giữ snapshot, kết quả cũ vẫn tra được
  await db.prepare("UPDATE challenge_templates SET status = 'archived', updated_by = ?, updated_at = ? WHERE id = ?").bind(a.id, Date.now(), r.id).run();
  await audit(db, a, "challenge.archive", r.id, {}, r.tenant_id);
  return { ok: true };
});
route("GET", "/api/challenges/:id/versions", async ({ req, db, params }) => {
  const a = await actorFrom(req, db);
  need(a, "library.view");
  await loadChallenge(db, a, params[0], false);
  return (await db.prepare("SELECT version, published_by, published_at FROM challenge_versions WHERE challenge_id = ? ORDER BY version DESC").bind(params[0]).all()).results;
});

// ---------------------------------------------------------------- sự kiện
interface EvRow {
  id: string;
  tenant_id: string;
  name: string;
  client: string;
  date: string;
  status: string;
}
async function loadEvent(db: D1Like, a: Actor, eid: string): Promise<EvRow> {
  const e = await db.prepare("SELECT * FROM events WHERE id = ?").bind(eid).first<EvRow>();
  if (!e) throw notFound();
  sameTenant(a, e.tenant_id);
  return e;
}
route("GET", "/api/events", async ({ req, db }) => {
  const a = await actorFrom(req, db);
  if (!a.perms.has("event.manage") && !a.perms.has("station.operate") && !a.perms.has("event.results")) throw deny();
  return a.role === "SUPER_ADMIN"
    ? (await db.prepare("SELECT * FROM events ORDER BY created_at DESC").all()).results
    : (await db.prepare("SELECT * FROM events WHERE tenant_id = ? ORDER BY created_at DESC").bind(a.tenantId).all()).results;
});
route("POST", "/api/events", async ({ req, db, body }) => {
  const a = await actorFrom(req, db);
  need(a, "event.manage");
  const tenantId = a.role === "SUPER_ADMIN" ? str(body.tenantId, 40) : a.tenantId;
  if (!tenantId) throw bad("Sự kiện phải thuộc một doanh nghiệp.");
  const name = str(body.name, 80);
  if (!name) throw bad("Chưa có tên sự kiện.");
  const eid = id("ev");
  const now = Date.now();
  await db.prepare("INSERT INTO events (id, tenant_id, name, client, date, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?)").bind(eid, tenantId, name, str(body.client, 80), str(body.date, 10), a.id, now, now).run();
  for (let i = 0; i < GAME_MODES.length; i++) await db.prepare("INSERT INTO event_game_modes (event_id, mode, enabled, ord) VALUES (?, ?, ?, ?)").bind(eid, GAME_MODES[i], GAME_MODES[i] === "clown" ? 1 : 0, i).run();
  await audit(db, a, "event.create", eid, { name }, tenantId);
  return { id: eid };
});
/** Gán phiên bản ĐÃ XUẤT BẢN vào sự kiện → snapshot đóng băng. Mẫu đổi sau đó không ảnh hưởng sự kiện. */
route("PUT", "/api/events/:id/modes/:mode", async ({ req, db, body, params }) => {
  const a = await actorFrom(req, db);
  const e = await loadEvent(db, a, params[0]);
  const mode = params[1];
  if (!(GAME_MODES as readonly string[]).includes(mode)) throw bad("Chế độ không hợp lệ.");
  const gm = await db.prepare("SELECT enabled FROM game_modes WHERE key = ?").bind(mode).first<{ enabled: number }>();
  if (!gm?.enabled && body.enabled) throw deny("Chế độ này đang bị tắt trên toàn hệ thống.");
  if (body.challengeId !== undefined) {
    need(a, "challenge.assign");
    const ch = await loadChallenge(db, a, str(body.challengeId, 64), false);
    if (ch.mode !== mode) throw bad("Thử thách không thuộc chế độ này.");
    const ver = Number(body.version ?? ch.version);
    const v = await db.prepare("SELECT data FROM challenge_versions WHERE challenge_id = ? AND version = ?").bind(ch.id, ver).first<{ data: string }>();
    if (!v) throw bad("Chỉ gán được phiên bản ĐÃ XUẤT BẢN.");
    await db.prepare("UPDATE event_game_modes SET challenge_id = ?, version = ?, snapshot = ?, assigned_by = ?, assigned_at = ?, enabled = 1 WHERE event_id = ? AND mode = ?").bind(ch.id, ver, v.data, a.id, Date.now(), e.id, mode).run();
    await audit(db, a, "event.assign", e.id, { mode, challengeId: ch.id, version: ver }, e.tenant_id);
  }
  if (body.enabled !== undefined) {
    need(a, "event.manage");
    const row = await db.prepare("SELECT snapshot FROM event_game_modes WHERE event_id = ? AND mode = ?").bind(e.id, mode).first<{ snapshot: string | null }>();
    if (body.enabled && mode !== "clown" && !row?.snapshot) throw bad("Chưa gán thử thách — chưa bật được chế độ này.");
    await db.prepare("UPDATE event_game_modes SET enabled = ? WHERE event_id = ? AND mode = ?").bind(body.enabled ? 1 : 0, e.id, mode).run();
    await audit(db, a, "event.mode", e.id, { mode, enabled: !!body.enabled }, e.tenant_id);
  }
  return { ok: true };
});
/** Gói sự kiện để máy trạm tải về chơi OFFLINE (snapshot thử thách đã đóng băng) */
route("GET", "/api/events/:id/package", async ({ req, db, params }) => {
  const a = await actorFrom(req, db);
  if (!a.perms.has("station.operate") && !a.perms.has("event.manage")) throw deny();
  const e = await loadEvent(db, a, params[0]);
  const modes = (await db.prepare("SELECT mode, enabled, ord, challenge_id, version, snapshot FROM event_game_modes WHERE event_id = ? ORDER BY ord").bind(e.id).all<{ mode: string; enabled: number; ord: number; challenge_id: string | null; version: number | null; snapshot: string | null }>()).results;
  return { event: e, modes: modes.map((m) => ({ mode: m.mode, enabled: !!m.enabled, order: m.ord, challengeId: m.challenge_id, version: m.version, snapshot: m.snapshot ? JSON.parse(m.snapshot) : null })), generatedAt: Date.now() };
});

// ---------------------------------------------------------------- kết quả (idempotent) + bảng xếp hạng
route("POST", "/api/results", async ({ req, db, body }) => {
  const a = await actorFrom(req, db);
  need(a, "station.operate");
  const list = Array.isArray(body.results) ? body.results.slice(0, 200) : [];
  let accepted = 0;
  let duplicates = 0;
  const rejected: { id: string; error: string }[] = [];
  for (const raw of list as Record<string, unknown>[]) {
    const rid = str(raw.id, 80);
    try {
      if (!/^[A-Za-z0-9_-]{6,80}$/.test(rid)) throw bad("id lượt không hợp lệ.");
      const e = await loadEvent(db, a, str(raw.eventId, 64));
      const score = Math.max(0, Math.min(1e9, Math.round(Number(raw.score) || 0)));
      const reward = Math.max(0, Math.min(1e12, Math.round(Number(raw.rewardTotal) || 0)));
      const items = Math.max(0, Math.min(1e6, Math.round(Number(raw.items) || 0)));
      const mode = (GAME_MODES as readonly string[]).includes(String(raw.mode)) ? String(raw.mode) : "clown";
      const r = await db
        .prepare(
          `INSERT INTO game_results (id, tenant_id, event_id, station_id, mode, challenge_id, challenge_version, player_name, score, reward_total, items, finished_at, data, received_at, submitted_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
        )
        .bind(rid, e.tenant_id, e.id, str(raw.stationId, 24), mode, str(raw.challengeId, 64) || null, raw.challengeVersion == null ? null : Number(raw.challengeVersion), str(raw.playerName, 40), score, reward, items, Number(raw.finishedAt) || Date.now(), JSON.stringify(raw.stats ?? {}).slice(0, 20000), Date.now(), a.id)
        .run();
      if (r.meta.changes) accepted++;
      else duplicates++;
    } catch (err) {
      rejected.push({ id: rid, error: err instanceof HttpError ? err.message : "lỗi" });
    }
  }
  if (accepted) await audit(db, a, "results.submit", "", { accepted, duplicates });
  return { accepted, duplicates, rejected };
});
route("GET", "/api/events/:id/leaderboard", async ({ req, db, params, url }) => {
  const a = await actorFrom(req, db);
  need(a, "event.results");
  const e = await loadEvent(db, a, params[0]);
  const by = url.searchParams.get("by") === "reward" ? "reward" : "score";
  const ch = url.searchParams.get("challenge");
  const order = by === "reward" ? "reward_total DESC, items DESC, finished_at ASC" : "score DESC, finished_at ASC";
  const rows = ch
    ? await db.prepare(`SELECT id, player_name, mode, challenge_id, challenge_version, score, reward_total, items, finished_at, station_id FROM game_results WHERE event_id = ? AND challenge_id = ? ORDER BY ${order} LIMIT 200`).bind(e.id, ch).all()
    : await db.prepare(`SELECT id, player_name, mode, challenge_id, challenge_version, score, reward_total, items, finished_at, station_id FROM game_results WHERE event_id = ? ORDER BY ${order} LIMIT 200`).bind(e.id).all();
  return { by, results: rows.results };
});

route("GET", "/api/audit", async ({ req, db }) => {
  const a = await actorFrom(req, db);
  need(a, "audit.view");
  return a.role === "SUPER_ADMIN"
    ? (await db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 300").all()).results
    : (await db.prepare("SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY id DESC LIMIT 300").bind(a.tenantId).all()).results;
});
