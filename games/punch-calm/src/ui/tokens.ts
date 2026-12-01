/**
 * DESIGN TOKENS (bản TS — cho canvas). Bản CSS tương ứng: src/tokens.css. Hai bản phải khớp nhau.
 *  - Nền sân khấu #0B0A1F → #1A1040 + vignette; nhấn thương hiệu gold #FFC53D.
 *  - Mỗi game MỘT màu chính, 3 sắc độ (sáng / gốc / tối). Không quá 3 màu trên một màn chơi.
 *  - Chữ: Montserrat 900 cho tiêu đề/số, 500–600 cho nội dung. 4 cỡ: Display, H1, H2, Body (co theo màn hình).
 *  - Bo góc 12 / 20 / 28; glow theo màu game; khoảng cách hệ 8pt.
 */
import type { GameModeKey } from "../challenge/schema";

export const STAGE = { top: "#0B0A1F", bottom: "#1A1040", gold: "#FFC53D", goldLight: "#FFE08A", goldDark: "#A87A0B", text: "#F5F3FF", muted: "#C4B5FD" } as const;

export interface Tone {
  light: string;
  base: string;
  dark: string;
}
export const GAME_TONE: Record<GameModeKey, Tone> = {
  clown: { light: "#FF9A6B", base: "#FF6B3D", dark: "#B8401C" },
  bag: { light: "#FF7A85", base: "#E8384F", dark: "#9E1830" },
  rush: { light: "#7DF3FF", base: "#22D3EE", dark: "#0E7C91" },
  smash: { light: "#F5A06B", base: "#D9692F", dark: "#8C3A14" },
  boss: { light: "#F08BFF", base: "#C13BE0", dark: "#6E1A87" },
  hunt: { light: "#FFE08A", base: "#FFC53D", dark: "#A87A0B" },
  dodge: { light: "#FF9BC4", base: "#FF4F8B", dark: "#A3165A" },
};

export const RADIUS = { sm: 12, md: 20, lg: 28 } as const;
export const SPACE = (n: number) => n * 8;

export const DISPLAY_FONT = `"Montserrat", "Segoe UI", "Helvetica Neue", Roboto, "Noto Sans", Tahoma, Arial, sans-serif`;

const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** 4 cỡ chữ duy nhất (px), co theo khung hình như clamp() của CSS */
export const TYPE = {
  display: (w: number, h: number) => clamp(44, Math.min(w, h * 1.6) * 0.06, 96),
  h1: (w: number, h: number) => clamp(26, Math.min(w, h * 1.6) * 0.028, 40),
  h2: (w: number, h: number) => clamp(20, Math.min(w, h * 1.6) * 0.018, 28),
  body: (w: number, h: number) => clamp(15, Math.min(w, h * 1.6) * 0.012, 18),
};

/** easing dùng chung */
export const EASE = {
  outBack: (k: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  },
  outCubic: (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3),
};

/**
 * BỐ CỤC 4 VÙNG (tỉ lệ chiều cao màn hình) — không phần tử nào tràn vùng khác:
 * HUD 8% · NHIỆM VỤ 12% (tên màn + 1 dòng + thanh tiến trình, không hiệu ứng nào được đè) · CHƠI 70% · SÀN 10%.
 * Điện thoại dọc: HUD cần 2 dòng → HUD 10%, nhiệm vụ 13%, chơi 67%.
 */
export function zones(w: number, h: number): { hud: number; mission: number; play: { x: number; y: number; w: number; h: number }; floorY: number } {
  const portrait = h > w * 1.1;
  const hud = Math.round(h * (portrait ? 0.1 : 0.08));
  const mission = Math.round(h * (portrait ? 0.13 : 0.12));
  const floorY = Math.round(h * 0.9);
  const padX = Math.round(w * 0.03);
  return { hud, mission, play: { x: padX, y: hud + mission, w: w - padX * 2, h: floorY - hud - mission }, floorY };
}
