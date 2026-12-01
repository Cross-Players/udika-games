/**
 * MIGRATION 0001 — CSDL máy chủ (Cloudflare D1 / SQLite). Chỉ TẠO bảng mới (IF NOT EXISTS) — không có dữ liệu cũ để phá.
 * Bản .sql tương ứng: migrations/0001_init.sql (sinh từ hằng này bằng scripts/build-migrations.mjs).
 */
export const MIGRATION_0001 = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL, created_by TEXT
);
CREATE TABLE IF NOT EXISTS roles (key TEXT PRIMARY KEY, rank INTEGER NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS permissions (key TEXT PRIMARY KEY, description TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS role_permissions (role TEXT NOT NULL, perm TEXT NOT NULL, PRIMARY KEY (role, perm));
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, tenant_id TEXT REFERENCES tenants(id), email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  role TEXT NOT NULL REFERENCES roles(key), pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, created_by TEXT
);
CREATE TABLE IF NOT EXISTS user_permissions (
  user_id TEXT NOT NULL REFERENCES users(id), perm TEXT NOT NULL, effect TEXT NOT NULL CHECK (effect IN ('grant','revoke')),
  granted_by TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, perm)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (email TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS game_modes (key TEXT PRIMARY KEY, name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, ord INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS challenge_templates (
  id TEXT PRIMARY KEY, tenant_id TEXT REFERENCES tenants(id), scope TEXT NOT NULL, mode TEXT NOT NULL REFERENCES game_modes(key),
  status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL,
  parent_id TEXT, parent_version INTEGER,
  created_by TEXT NOT NULL, updated_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ch_tenant ON challenge_templates(tenant_id, mode);
CREATE TABLE IF NOT EXISTS challenge_versions (
  challenge_id TEXT NOT NULL REFERENCES challenge_templates(id), version INTEGER NOT NULL, data TEXT NOT NULL,
  published_by TEXT NOT NULL, published_at INTEGER NOT NULL, PRIMARY KEY (challenge_id, version)
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), name TEXT NOT NULL, client TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS event_game_modes (
  event_id TEXT NOT NULL REFERENCES events(id), mode TEXT NOT NULL REFERENCES game_modes(key), enabled INTEGER NOT NULL DEFAULT 0,
  ord INTEGER NOT NULL DEFAULT 0, challenge_id TEXT, version INTEGER, snapshot TEXT,
  assigned_by TEXT, assigned_at INTEGER, PRIMARY KEY (event_id, mode)
);
CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, event_id TEXT NOT NULL, station_id TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL, challenge_id TEXT, challenge_version INTEGER, started_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS game_results (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), event_id TEXT NOT NULL REFERENCES events(id),
  station_id TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL, challenge_id TEXT, challenge_version INTEGER,
  player_name TEXT NOT NULL DEFAULT '', score INTEGER NOT NULL, reward_total INTEGER NOT NULL DEFAULT 0,
  items INTEGER NOT NULL DEFAULT 0, finished_at INTEGER NOT NULL, data TEXT NOT NULL,
  received_at INTEGER NOT NULL, submitted_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_res_event ON game_results(event_id, challenge_id, challenge_version);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, user_id TEXT, tenant_id TEXT,
  action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_logs(tenant_id, at);
`;
