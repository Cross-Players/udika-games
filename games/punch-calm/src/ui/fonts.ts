/**
 * PHÔNG CHỮ DÙNG CHUNG (DOM + canvas). Montserrat (đóng sẵn trong public/fonts): đủ dấu tiếng Việt (ă â ê ô ơ ư đ, dấu chồng) ở mọi độ đậm.
 * File phông TỰ HOST trong /fonts (scripts/prepare-assets.mjs tải về lúc build, Service Worker cache → chạy offline).
 * Dự phòng: Arial (có đủ dấu tiếng Việt trên Windows/macOS/iOS/Android). KHÔNG dùng Impact / Arial Black (thiếu dấu).
 */
/** Dự phòng khi phông chưa tải: KHÔNG để Arial đứng trước — trên Windows "Arial" đậm 900 bị đổi thành Arial Black (thiếu dấu
 *  tiếng Việt → chữ có dấu trộn phông, vỡ). Segoe UI (Windows), Helvetica Neue (Apple), Roboto/Noto (Android) đều đủ dấu ở mọi độ đậm. */
export const UI_FONT = `"Montserrat", "Segoe UI", "Helvetica Neue", Roboto, "Noto Sans", Tahoma, Arial, sans-serif`;
/** emoji: phông UI trước (chữ), emoji hệ thống sau */
export const EMOJI_FONT = `"Montserrat", "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;

/** Phông chính đã tải và vẽ được chữ Việt có dấu chưa (cho Kiểm tra camera / OFFLINE READY) */
export function vietFontReady(): boolean {
  try {
    return document.fonts.check(`900 20px "Montserrat"`, "Ệ") && document.fonts.check(`400 20px "Montserrat"`, "ữ");
  } catch {
    return false;
  }
}

/** Tải sẵn các độ đậm dùng trên canvas trước khi vẽ (canvas không tự chờ phông) */
export async function preloadFonts(): Promise<boolean> {
  try {
    await Promise.all(["400", "600", "700", "800", "900"].map((w) => document.fonts.load(`${w} 20px "Montserrat"`, "Ệữđ")));
  } catch {
    /* không có phông → dùng Arial */
  }
  return vietFontReady();
}
