/**
 * Khởi động Universal Play Engine (rc.8): nhận diện môi trường + khả năng, đọc dấu sự cố phiên trước, chọn cấu hình,
 * ghi nhật ký chẩn đoán. Dùng chung cho trang game, trang chẩn đoán (diag.html) và khung game trên LED.
 */
import { detectCaps, detectEnv, cameraPlayable, type Caps, type Env } from "../env/capabilities";
import { Diag } from "../diag/diag";
import { chooseProfile, PerformanceManager, type Profile } from "./profile";
import { setProfileGfx } from "../render/quality";

const ENV_VARS = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
export const APP_VERSION = ENV_VARS.VITE_APP_VERSION ?? "dev";
export const BUILD_ID = `${APP_VERSION} · ${ENV_VARS.VITE_BUILD_ID ?? ""}`.trim();

let D: Diag | null = null;
export function diag(): Diag {
  D ??= new Diag(undefined, BUILD_ID);
  return D;
}

export const env: Env = detectEnv();
let caps: Caps | null = null;
let profile: Profile | null = null;
let reason = "";
const listeners = new Set<(p: Profile, why: string) => void>();

export function getCaps(): Caps {
  caps ??= detectCaps();
  return caps;
}

/** Gọi MỘT lần sớm nhất khi trang khởi động */
export function bootPerf(): { profile: Profile; reason: string } {
  if (profile) return { profile, reason };
  const d = diag();
  const c = getCaps();
  let forced: string | null = null;
  try {
    forced = new URLSearchParams(location.search).get("perf");
  } catch {
    /* bỏ qua */
  }
  const ch = chooseProfile(env, c, d.recoveryLevel(), d.previous?.delegate, forced);
  profile = ch.profile;
  reason = ch.reason;
  d.setInfo("profile", `${profile.name}${profile.delegate === "CPU" ? "+CPU" : ""}`);
  d.event("boot", {
    build: BUILD_ID,
    url: location.pathname,
    env: { inApp: env.inApp, ios: env.ios, ipad: env.ipad, android: env.android, iosWebView: env.iosWebView, os: env.osVersion },
    caps: c,
    playable: cameraPlayable(c),
    profile: profile.name,
    delegate: profile.delegate,
    reason,
    recoveryLevel: d.recoveryLevel(),
    ua: env.ua,
  });
  d.phase("APP_READY", { profile: profile.name });
  return { profile, reason };
}

setProfileGfx(() => currentProfile().gfx);

export function currentProfile(): Profile {
  return profile ?? bootPerf().profile;
}
export function profileReason(): string {
  return reason;
}

/** DPR dùng cho mọi canvas vẽ (không vượt cấu hình hiện tại) */
export function maxDpr(): number {
  const d = typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(0.75, Math.min(d, currentProfile().dprMax));
}

export function onProfileChange(cb: (p: Profile, why: string) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Bộ theo dõi hiệu năng khi chơi — chỉ hạ cấu hình, có độ trễ ổn định */
export const perfManager = new PerformanceManager(currentProfileSafe(), (p, why) => {
  profile = p;
  diag().setInfo("profile", `${p.name}${p.delegate === "CPU" ? "+CPU" : ""}`);
  diag().event("profile_lowered", { to: p.name, why });
  for (const l of listeners) l(p, why);
});
function currentProfileSafe(): Profile {
  try {
    return currentProfile();
  } catch {
    return chooseProfile(env, detectCaps(), 0, undefined, null).profile;
  }
}
