// API phân quyền đa doanh nghiệp — chạy THẬT trên SQLite (node:sqlite) qua lớp giả lập D1.
// Kiểm: Super Admin cấp quyền, chủ sàn không quyền thì không tạo được, cách ly Tenant A/B, thu hồi có hiệu lực ngay,
// không tự nâng quyền, snapshot sự kiện, kết quả idempotent, khoá doanh nghiệp, audit log.
// GIỚI HẠN: đây không phải Cloudflare D1 thật và không có kiểm thử tải.
const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const B = "../.test-build";
const APP = require(`${B}/server/app.js`);
const S = require(`${B}/challenge/schema.js`);

function d1() {
  const db = new DatabaseSync(":memory:");
  return {
    prepare(sql) {
      let args = [];
      const st = {
        bind(...v) { args = v.map((x) => (x === undefined ? null : x)); return st; },
        async first() { return db.prepare(sql).get(...args) ?? null; },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async run() { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
      };
      return st;
    },
  };
}
const TOKEN = "x".repeat(32);
function server() {
  APP._resetMigrated();
  const env = { DB: d1(), BOOTSTRAP_TOKEN: TOKEN };
  const call = async (method, path, body, token) => {
    const res = await APP.handle(new Request("https://pc.test" + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, data: await res.json() };
  };
  return { env, call };
}
async function login(call, email, password = "MatKhau@12345") {
  const r = await call("POST", "/api/auth/login", { email, password });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data.token;
}
async function world() {
  const s = server();
  const { call } = s;
  assert.equal((await call("POST", "/api/setup", { token: "sai", email: "a@b.vn", password: "MatKhau@12345" })).status, 403);
  assert.equal((await call("POST", "/api/setup", { token: TOKEN, email: "root@udika.vn", password: "MatKhau@12345", name: "Root" })).status, 200);
  assert.equal((await call("POST", "/api/setup", { token: TOKEN, email: "x@udika.vn", password: "MatKhau@12345" })).status, 403);
  const su = await login(call, "root@udika.vn");
  const A = (await call("POST", "/api/tenants", { name: "Doanh nghiệp A" }, su)).data.id;
  const Bt = (await call("POST", "/api/tenants", { name: "Doanh nghiệp B" }, su)).data.id;
  const mk = async (email, role, tenantId, tok = su) => {
    const r = await call("POST", "/api/users", { email, role, tenantId, password: "MatKhau@12345", name: email }, tok);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return r.data.id;
  };
  const ownerA = await mk("owner@a.vn", "TENANT_OWNER", A);
  const ownerB = await mk("owner@b.vn", "TENANT_OWNER", Bt);
  return { ...s, su, A, B: Bt, ownerA, ownerB, mk, tA: await login(call, "owner@a.vn"), tB: await login(call, "owner@b.vn") };
}
const bagChallenge = () => S.newChallenge("bag");

test("RBAC-01: chủ sàn CHƯA được cấp quyền thì không tạo được thử thách; Super Admin cấp → tạo được; thu hồi → bị chặn NGAY", async () => {
  const w = await world();
  assert.equal((await w.call("POST", "/api/challenges", { challenge: bagChallenge() }, w.tA)).status, 403);
  const g = await w.call("PUT", `/api/users/${w.ownerA}/permissions`, { grant: ["challenge.create", "challenge.edit", "challenge.publish", "challenge.duplicate", "challenge.assign"] }, w.su);
  assert.equal(g.status, 200, JSON.stringify(g.data));
  const me = (await w.call("GET", "/api/me", null, w.tA)).data;
  assert.ok(me.permissions.includes("challenge.create"));
  assert.equal((await w.call("POST", "/api/challenges", { challenge: bagChallenge() }, w.tA)).status, 200);
  await w.call("PUT", `/api/users/${w.ownerA}/permissions`, { revoke: ["challenge.create"] }, w.su);
  assert.equal((await w.call("POST", "/api/challenges", { challenge: bagChallenge() }, w.tA)).status, 403); // cùng phiên đăng nhập
});

test("RBAC-02: không tự nâng quyền; không cấp quyền mình không có; không cấp quyền nền tảng; không tạo tài khoản cùng/cao cấp", async () => {
  const w = await world();
  assert.equal((await w.call("PUT", `/api/users/${w.ownerA}/permissions`, { grant: ["challenge.create"] }, w.tA)).status, 403);
  const mgr = await w.mk("mgr@a.vn", "EVENT_MANAGER", w.A, w.tA);
  assert.equal((await w.call("PUT", `/api/users/${mgr}/permissions`, { grant: ["challenge.create"] }, w.tA)).status, 403); // chủ sàn chưa có quyền này
  assert.equal((await w.call("PUT", `/api/users/${mgr}/permissions`, { grant: ["tenant.manage"] }, w.su)).status, 403);
  assert.equal((await w.call("POST", "/api/users", { email: "o2@a.vn", role: "TENANT_OWNER", password: "MatKhau@12345" }, w.tA)).status, 403);
  assert.equal((await w.call("POST", "/api/users", { email: "s@a.vn", role: "SUPER_ADMIN", password: "MatKhau@12345" }, w.tA)).status, 403);
  const tM = await login(w.call, "mgr@a.vn");
  assert.equal((await w.call("PATCH", `/api/users/${mgr}`, { role: "TENANT_OWNER" }, tM)).status, 403);
  assert.equal((await w.call("GET", "/api/tenants", null, w.tA)).status, 403);
});

test("TENANT-01: Tenant A KHÔNG thấy / sửa / gán / xuất bản dữ liệu của Tenant B (trả 404, không lộ tồn tại)", async () => {
  const w = await world();
  for (const [u, t] of [[w.ownerA, w.tA], [w.ownerB, w.tB]]) await w.call("PUT", `/api/users/${u}/permissions`, { grant: ["challenge.create", "challenge.edit", "challenge.publish", "challenge.duplicate", "challenge.assign"] }, w.su);
  const ca = (await w.call("POST", "/api/challenges", { challenge: { ...bagChallenge(), title: "BÍ MẬT CỦA A" } }, w.tA)).data.id;
  const listB = (await w.call("GET", "/api/challenges", null, w.tB)).data;
  assert.ok(!listB.some((c) => c.id === ca));
  assert.equal((await w.call("GET", `/api/challenges/${ca}`, null, w.tB)).status, 404);
  assert.equal((await w.call("PUT", `/api/challenges/${ca}`, { challenge: bagChallenge() }, w.tB)).status, 404);
  assert.equal((await w.call("POST", `/api/challenges/${ca}/publish`, {}, w.tB)).status, 404);
  assert.equal((await w.call("POST", `/api/challenges/${ca}/duplicate`, {}, w.tB)).status, 404);
  await w.call("POST", `/api/challenges/${ca}/publish`, {}, w.tA);
  const evB = (await w.call("POST", "/api/events", { name: "Sự kiện B" }, w.tB)).data.id;
  assert.equal((await w.call("PUT", `/api/events/${evB}/modes/bag`, { challengeId: ca }, w.tB)).status, 404);
  const evA = (await w.call("POST", "/api/events", { name: "Sự kiện A" }, w.tA)).data.id;
  assert.equal((await w.call("GET", `/api/events/${evA}/package`, null, w.tB)).status, 404);
  assert.equal((await w.call("GET", `/api/events/${evA}/leaderboard`, null, w.tB)).status, 404);
  const usersB = (await w.call("GET", "/api/users", null, w.tB)).data;
  assert.ok(usersB.every((u) => u.tenant_id === w.B));
  assert.equal((await w.call("PATCH", `/api/users/${w.ownerA}`, { status: "locked" }, w.tB)).status, 404);
  const auditB = (await w.call("GET", "/api/audit", null, w.tB)).data;
  assert.ok(auditB.every((l) => l.tenant_id === w.B));
});

test("CHALLENGE-API: nháp → xuất bản v1 → gán sự kiện (snapshot) → sửa + xuất bản v2: sự kiện VẪN v1 cho tới khi chủ động gán lại", async () => {
  const w = await world();
  await w.call("PUT", `/api/users/${w.ownerA}/permissions`, { grant: ["challenge.create", "challenge.edit", "challenge.publish", "challenge.assign"] }, w.su);
  const c = bagChallenge();
  const id = (await w.call("POST", "/api/challenges", { challenge: c }, w.tA)).data.id;
  const ev = (await w.call("POST", "/api/events", { name: "Year End" }, w.tA)).data.id;
  assert.equal((await w.call("PUT", `/api/events/${ev}/modes/bag`, { challengeId: id }, w.tA)).status, 400); // chưa xuất bản
  assert.equal((await w.call("PUT", `/api/events/${ev}/modes/bag`, { enabled: true }, w.tA)).status, 400); // chưa gán
  assert.equal((await w.call("POST", `/api/challenges/${id}/publish`, {}, w.tA)).data.version, 1);
  assert.equal((await w.call("PUT", `/api/events/${ev}/modes/bag`, { challengeId: id }, w.tA)).status, 200);
  const cur = (await w.call("GET", `/api/challenges/${id}`, null, w.tA)).data;
  const stale = await w.call("PUT", `/api/challenges/${id}`, { challenge: { ...cur, title: "ĐÃ ĐỔI" }, ifUpdatedAt: cur.updatedAt - 1 }, w.tA);
  assert.equal(stale.status, 409); // chống ghi đè khi 2 người cùng sửa
  await w.call("PUT", `/api/challenges/${id}`, { challenge: { ...cur, title: "ĐÃ ĐỔI" }, ifUpdatedAt: cur.updatedAt }, w.tA);
  assert.equal((await w.call("POST", `/api/challenges/${id}/publish`, {}, w.tA)).data.version, 2);
  let pkg = (await w.call("GET", `/api/events/${ev}/package`, null, w.tA)).data;
  let bag = pkg.modes.find((m) => m.mode === "bag");
  assert.equal(bag.version, 1);
  assert.equal(bag.snapshot.title, c.title);
  await w.call("PUT", `/api/events/${ev}/modes/bag`, { challengeId: id, version: 2 }, w.tA);
  pkg = (await w.call("GET", `/api/events/${ev}/package`, null, w.tA)).data;
  bag = pkg.modes.find((m) => m.mode === "bag");
  assert.equal(bag.version, 2);
  assert.equal(bag.snapshot.title, "ĐÃ ĐỔI");
  // dữ liệu không hợp lệ bị chặn ở API
  const badC = { ...bagChallenge(), title: "" };
  assert.equal((await w.call("POST", "/api/challenges", { challenge: badC }, w.tA)).status, 400);
});

test("TEMPLATE-01: mẫu HỆ THỐNG — chủ sàn thấy bản đã xuất bản, KHÔNG sửa được, nhân bản về đơn vị mình (ghi mẫu gốc)", async () => {
  const w = await world();
  const sys = (await w.call("POST", "/api/challenges", { challenge: S.newChallenge("smash"), scope: "system" }, w.su)).data.id;
  assert.ok(!(await w.call("GET", "/api/challenges", null, w.tA)).data.some((c) => c.id === sys)); // nháp hệ thống: chưa thấy
  await w.call("POST", `/api/challenges/${sys}/publish`, {}, w.su);
  assert.ok((await w.call("GET", "/api/challenges", null, w.tA)).data.some((c) => c.id === sys));
  await w.call("PUT", `/api/users/${w.ownerA}/permissions`, { grant: ["challenge.edit", "challenge.duplicate"] }, w.su);
  assert.equal((await w.call("PUT", `/api/challenges/${sys}`, { challenge: S.newChallenge("smash") }, w.tA)).status, 403);
  const copy = (await w.call("POST", `/api/challenges/${sys}/duplicate`, { title: "PHÁ VỠ RÀO CẢN 2027" }, w.tA)).data.id;
  const c = (await w.call("GET", `/api/challenges/${copy}`, null, w.tA)).data;
  assert.equal(c.parentId, sys);
  assert.equal(c.parentVersion, 1);
  assert.equal(c.tenantId, w.A);
  assert.equal(c.status, "draft");
});

test("RESULTS-01: trạm gửi kết quả IDEMPOTENT (gửi lại không trùng); trạm đơn vị khác không gửi vào sự kiện của A; vận hành viên không sửa được thử thách", async () => {
  const w = await world();
  const ev = (await w.call("POST", "/api/events", { name: "E" }, w.tA)).data.id;
  await w.mk("st@a.vn", "STATION_OPERATOR", w.A, w.tA);
  await w.mk("st@b.vn", "STATION_OPERATOR", w.B, w.tB);
  const sA = await login(w.call, "st@a.vn");
  const sB = await login(w.call, "st@b.vn");
  const r = { id: "m-0001-abc", eventId: ev, mode: "hunt", score: 500, rewardTotal: 1200000, items: 14, finishedAt: 1, playerName: "Võ sĩ 001" };
  assert.deepEqual((await w.call("POST", "/api/results", { results: [r, r] }, sA)).data, { accepted: 1, duplicates: 1, rejected: [] });
  assert.equal((await w.call("POST", "/api/results", { results: [r] }, sA)).data.duplicates, 1);
  const x = (await w.call("POST", "/api/results", { results: [{ ...r, id: "m-0002-abc" }] }, sB)).data;
  assert.equal(x.accepted, 0);
  assert.equal(x.rejected.length, 1);
  assert.equal((await w.call("POST", "/api/challenges", { challenge: bagChallenge() }, sA)).status, 403);
  assert.equal((await w.call("PUT", `/api/events/${ev}/modes/bag`, { enabled: true }, sA)).status, 403);
  const lb = (await w.call("GET", `/api/events/${ev}/leaderboard?by=reward`, null, w.tA)).data;
  assert.equal(lb.results.length, 1);
  assert.equal(lb.results[0].reward_total, 1200000);
});

test("SECURITY-01: khoá doanh nghiệp / khoá tài khoản có hiệu lực ngay; sai mật khẩu 5 lần bị chặn; token giả bị từ chối", async () => {
  const w = await world();
  assert.equal((await w.call("GET", "/api/me", null, w.tA)).status, 200);
  await w.call("PATCH", `/api/tenants/${w.A}`, { status: "locked" }, w.su);
  assert.equal((await w.call("GET", "/api/me", null, w.tA)).status, 403);
  await w.call("PATCH", `/api/tenants/${w.A}`, { status: "active" }, w.su);
  await w.call("PATCH", `/api/users/${w.ownerA}`, { status: "locked" }, w.su);
  assert.equal((await w.call("GET", "/api/me", null, w.tA)).status, 401); // phiên bị xoá khi khoá
  for (let i = 0; i < 5; i++) assert.equal((await w.call("POST", "/api/auth/login", { email: "owner@b.vn", password: "sai-mat-khau" })).status, 401);
  assert.equal((await w.call("POST", "/api/auth/login", { email: "owner@b.vn", password: "MatKhau@12345" })).status, 429);
  assert.equal((await w.call("GET", "/api/me", null, "f".repeat(64))).status, 401);
  assert.equal((await w.call("GET", "/api/me", null, "' OR 1=1 --")).status, 401);
  const log = (await w.call("GET", "/api/audit", null, w.su)).data.map((l) => l.action);
  for (const a of ["tenant.lock", "tenant.unlock", "user.lock", "user.create", "tenant.create"]) assert.ok(log.includes(a), a);
});
