/**
 * PHÂN QUYỀN = VAI TRÒ (mặc định) + QUYỀN RIÊNG từng tài khoản (cấp thêm / thu hồi). Máy chủ là nguồn duy nhất.
 */
export type Role = "SUPER_ADMIN" | "TENANT_OWNER" | "EVENT_MANAGER" | "STATION_OPERATOR";
export const ROLE_RANK: Record<Role, number> = { SUPER_ADMIN: 100, TENANT_OWNER: 80, EVENT_MANAGER: 60, STATION_OPERATOR: 40 };
export const ROLE_NAME: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin – Quản trị nền tảng",
  TENANT_OWNER: "Chủ sàn / Chủ đơn vị",
  EVENT_MANAGER: "Quản lý sự kiện",
  STATION_OPERATOR: "Nhân sự vận hành trạm",
};

export const PERMISSIONS = {
  "library.view": "Xem thư viện trò chơi",
  "challenge.create": "Tạo thử thách mới",
  "challenge.edit": "Chỉnh sửa thử thách",
  "challenge.duplicate": "Nhân bản thử thách",
  "challenge.publish": "Xuất bản thử thách",
  "challenge.delete": "Xoá (lưu trữ) thử thách",
  "challenge.assign": "Gán thử thách vào sự kiện",
  "template.system": "Tạo / sửa mẫu HỆ THỐNG",
  "event.manage": "Tạo và quản lý sự kiện",
  "event.results": "Xem kết quả / bảng điểm",
  "event.export": "Xuất báo cáo",
  "station.operate": "Vận hành trạm, gửi kết quả",
  "user.manage": "Tạo / khoá tài khoản trong đơn vị",
  "permission.grant": "Cấp / thu hồi quyền",
  "tenant.manage": "Quản lý doanh nghiệp / chủ sàn",
  "mode.manage": "Bật / tắt chế độ chơi toàn hệ thống",
  "audit.view": "Xem lịch sử thao tác",
} as const;
export type Perm = keyof typeof PERMISSIONS;
export const ALL_PERMS = Object.keys(PERMISSIONS) as Perm[];

/**
 * Quyền mặc định theo vai trò. LƯU Ý: chủ sàn KHÔNG mặc định được tạo/sửa/xuất bản thử thách —
 * Super Admin phải cấp riêng (yêu cầu "nếu được cấp quyền tạo trò chơi").
 */
export const ROLE_DEFAULTS: Record<Role, Perm[]> = {
  SUPER_ADMIN: ALL_PERMS,
  TENANT_OWNER: ["library.view", "event.manage", "event.results", "event.export", "station.operate", "user.manage", "permission.grant", "audit.view"],
  EVENT_MANAGER: ["library.view", "event.manage", "event.results", "event.export", "challenge.assign"],
  STATION_OPERATOR: ["station.operate"],
};

/** Chỉ Super Admin có các quyền cấp nền tảng — không thể cấp cho tài khoản thuộc một doanh nghiệp */
export const PLATFORM_ONLY: Perm[] = ["tenant.manage", "mode.manage", "template.system"];

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && v in ROLE_RANK;
}
export function isPerm(v: unknown): v is Perm {
  return typeof v === "string" && v in PERMISSIONS;
}

/** Quyền hiệu lực = mặc định của vai trò ∪ cấp thêm − thu hồi */
export function effectivePerms(role: Role, overrides: { perm: string; effect: string }[]): Set<Perm> {
  const s = new Set<Perm>(ROLE_DEFAULTS[role]);
  for (const o of overrides) {
    if (!isPerm(o.perm)) continue;
    if (role !== "SUPER_ADMIN" && PLATFORM_ONLY.includes(o.perm)) continue;
    if (o.effect === "grant") s.add(o.perm);
    else if (o.effect === "revoke") s.delete(o.perm);
  }
  return s;
}

export interface Actor {
  id: string;
  tenantId: string | null;
  role: Role;
  perms: Set<Perm>;
}

/**
 * Được phép cấp / thu hồi quyền `perm` cho `target` không:
 * - phải có permission.grant VÀ chính quyền đó (không cấp quyền mình không có);
 * - không tự sửa quyền mình; không sửa người cùng cấp hoặc cấp cao hơn;
 * - cùng doanh nghiệp (trừ Super Admin); quyền cấp nền tảng không cấp cho tài khoản doanh nghiệp.
 */
export function canGrant(actor: Actor, target: { id: string; tenantId: string | null; role: Role }, perm: Perm): string | null {
  if (actor.id === target.id) return "Không được tự sửa quyền của chính mình.";
  if (!actor.perms.has("permission.grant")) return "Bạn không có quyền cấp quyền.";
  if (actor.role !== "SUPER_ADMIN") {
    if (actor.tenantId !== target.tenantId) return "Không được thao tác tài khoản của đơn vị khác.";
    if (!actor.perms.has(perm)) return "Không được cấp quyền mà bạn không có.";
  }
  if (ROLE_RANK[target.role] >= ROLE_RANK[actor.role]) return "Không được sửa quyền của tài khoản cùng cấp hoặc cấp cao hơn.";
  if (target.role !== "SUPER_ADMIN" && PLATFORM_ONLY.includes(perm)) return "Quyền cấp nền tảng chỉ dành cho Super Admin.";
  return null;
}
