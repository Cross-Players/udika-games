/**
 * HAI PHONG CÁCH GIAO DIỆN — cùng một mã nguồn, cùng luật chơi, cùng dữ liệu:
 *  "adult" (Người lớn): sân khấu game-show tối, đèn neon, vật thể 3D trưởng thành (không mặt hoạt hình).
 *  "kids"  (Trẻ em):    không gian Party 3D tươi sáng, nhân vật mũm mĩm có biểu cảm.
 * Chọn khi build: VITE_UI_STYLE=adult | kids (mặc định adult); thử nhanh bằng ?style=kids trên địa chỉ.
 */
export type UiStyle = "adult" | "kids";

function detect(): UiStyle {
  try {
    const q = new URLSearchParams(location.search).get("style");
    if (q === "adult" || q === "kids") return q;
  } catch {
    /* môi trường không có location */
  }
  const env = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_UI_STYLE;
  if (env === "adult" || env === "kids") return env;
  const attr = typeof document !== "undefined" ? document.documentElement.dataset.uiStyle : undefined;
  return attr === "kids" ? "kids" : "adult";
}

export const UI_STYLE: UiStyle = typeof document === "undefined" ? "adult" : detect();
export const KIDS = UI_STYLE === "kids";
if (typeof document !== "undefined") document.documentElement.dataset.uiStyle = UI_STYLE;
