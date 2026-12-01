// Nhận biết trình duyệt nhúng trong app (Messenger, Facebook, Zalo...) — ở đây camera hay bị chặn
// hoặc chập chờn, nên cần nhắc người chơi mở bằng Safari/Chrome.

const UA = navigator.userAgent;

export function detectInApp(ua = UA): string | null {
  if (/MessengerForiOS|MessengerLite|Orca-Android|FB_IAB\/MESSENGER/i.test(ua)) return "Messenger";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "Facebook";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/Zalo/i.test(ua)) return "Zalo";
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return "TikTok";
  if (/\bLine\//i.test(ua)) return "Line";
  if (/; wv\)/.test(ua)) return "WebView"; // Android WebView của app khác
  return null;
}

export const IN_APP = detectInApp();
export const IS_ANDROID = /Android/i.test(UA);
export const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
/** Trình duyệt nên mở thay thế */
export const SYSTEM_BROWSER = IS_IOS ? "Safari" : "Chrome";

/** Link Android mở thẳng trang này bằng Chrome (không có Chrome thì mở link thường) */
export function chromeIntentUrl(href = location.href): string {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
}
