import type { Tone } from "../ui/tokens";
import { balloon, block, cloud, coin, coinStack, dark, light, sunburst } from "../art/party";
import { KIDS } from "../ui/style";
import { DarkStageBackdrop } from "./stageDark";
import { MAX_DPR } from "../render/quality";

/**
 * NỀN SÂN KHẤU "PARTY 3D" — mỗi trò một không gian riêng, tươi sáng, giàu năng lượng
 * (trời nắng / đấu trường sáng, tia nắng, khối 3D bo góc nổi hai bên, sàn caro có mặt trước tô khối).
 * Phần tĩnh vẽ MỘT lần vào canvas đệm; mỗi khung chỉ vẽ vài vật trôi nhẹ (bóng bay / mây / xu) → rẻ, 60 fps.
 * Hai bên giữa màn để TRỐNG (vùng chơi) — vật trang trí chỉ ở mép, không làm rối mục tiêu.
 */
type Theme = {
  sky: [string, string, string];
  rays: string;
  burstY: number;
  floorTop: [string, string];
  floorFront: [string, string];
  decor: "blocks" | "steps" | "coins" | "gold";
  live: "balloons" | "clouds" | "coins";
};

export const THEMES: Record<string, Theme> = {
  // Punch Clown (bản trẻ em): "Bục lò xo vui nhộn" — nắng cam, sàn cỏ caro, mặt trước cam
  clown: { sky: ["#ff9d1c", "#ffc93c", "#ffe68a"], rays: "rgba(255,255,255,.13)", burstY: 0.3, floorTop: ["#8be04e", "#6fcf2f"], floorFront: ["#ff9a3c", "#d95f00"], decor: "blocks", live: "balloons" },
  // Đấm bao cát: bầu trời xanh, mây trôi, bậc khối hai bên
  bag: { sky: ["#2f9bff", "#6cc8ff", "#d4f3ff"], rays: "rgba(255,255,255,.13)", burstY: 1.05, floorTop: ["#e8f7ff", "#bfe6ff"], floorFront: ["#5aa8ff", "#2c6fd6"], decor: "steps", live: "clouds" },
  // Mục tiêu tốc độ: đấu trường tím-xanh rực rỡ
  rush: { sky: ["#5b4bf7", "#8f7dff", "#e2dcff"], rays: "rgba(255,255,255,.12)", burstY: 0.32, floorTop: ["#8be04e", "#6fcf2f"], floorFront: ["#ff4fb8", "#b8107a"], decor: "blocks", live: "balloons" },
  // Phá vỡ rào cản: trời băng xanh pha lê (khác hẳn Punch Clown nắng cam)
  smash: { sky: ["#2f7dff", "#7fc8ff", "#e4f6ff"], rays: "rgba(255,255,255,.16)", burstY: 0.3, floorTop: ["#c9f0ff", "#9fdcff"], floorFront: ["#5a7dff", "#2f4fd6"], decor: "steps", live: "clouds" },
  // Boss: đấu trường kho báu hồng-tím, chồng xu
  boss: { sky: ["#b06bff", "#ff8fd8", "#ffd6f2"], rays: "rgba(255,255,255,.14)", burstY: 0.45, floorTop: ["#e2b8ff", "#c48bff"], floorFront: ["#8b3dff", "#5a16c8"], decor: "coins", live: "coins" },
  // Săn lương: kho báu ngọc lam + xu vàng (tương phản tốt với vật phẩm vàng)
  hunt: { sky: ["#0ea5b7", "#3dd6c6", "#d2fff4"], rays: "rgba(255,255,255,.13)", burstY: 0.35, floorTop: ["#ffe27a", "#ffc93c"], floorFront: ["#ff8a1f", "#c45a00"], decor: "gold", live: "coins" },
  // Né đòn: hoàng hôn hồng cam
  dodge: { sky: ["#ff5f8f", "#ff9a7a", "#ffd9a8"], rays: "rgba(255,255,255,.12)", burstY: 0.35, floorTop: ["#8be04e", "#6fcf2f"], floorFront: ["#7b2ff7", "#4a12a8"], decor: "blocks", live: "balloons" },
};

export class StageBackdrop {
  private cache: HTMLCanvasElement | null = null;
  private key = "";
  image: CanvasImageSource | null = null;
  logo: CanvasImageSource | null = null;
  reduce = false;
  /** khoá trò (bag/rush/smash/boss/hunt/dodge) → chủ đề không gian */
  theme = "smash";

  private readonly darkStage = new DarkStageBackdrop();

  draw(c: CanvasRenderingContext2D, w: number, h: number, _tone: Tone, floorY: number, now: number): void {
    if (!KIDS) {
      // phong cách NGƯỜI LỚN: sân khấu game-show tối, spotlight quét, sàn phối cảnh
      this.darkStage.image = this.image;
      this.darkStage.logo = this.logo;
      this.darkStage.reduce = this.reduce;
      this.darkStage.scene = this.theme;
      return this.darkStage.draw(c, w, h, _tone, floorY, now);
    }
    const th = THEMES[this.theme] ?? THEMES.smash;
    const dpr = typeof devicePixelRatio === "number" ? Math.min(MAX_DPR, devicePixelRatio) : 1;
    const key = `${w}x${h}|${this.theme}|${floorY}|${this.image ? 1 : 0}`;
    if (key !== this.key || !this.cache) {
      this.key = key;
      const cv = this.cache ?? document.createElement("canvas");
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      const g = cv.getContext("2d");
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.paintStatic(g, w, h, th, floorY);
      }
      this.cache = cv;
    }
    c.drawImage(this.cache, 0, 0, w, h);
    this.paintLive(c, w, h, th, now);
  }

  private paintLive(c: CanvasRenderingContext2D, w: number, h: number, th: Theme, now: number): void {
    const U = Math.min(w, h * 1.6) / 100;
    const t = this.reduce ? 0 : now;
    // chỉ ở hai mép trên — không lọt vào giữa vùng chơi
    const spots: [number, number][] = [[0.06, 0.24], [0.15, 0.33], [0.85, 0.3], [0.94, 0.22]];
    spots.forEach(([fx, fy], i) => {
      const x = w * fx + Math.sin(t / 1300 + i) * U * 1.2;
      const y = h * fy + Math.sin(t / 900 + i * 2) * U;
      if (th.live === "balloons") balloon(c, x, y, U * 1.9, ["#ff4fb8", "#22d3ee", "#7ed321", "#a45cff"][i]);
      else if (th.live === "clouds") cloud(c, ((w * fx + t * 0.008 * (i + 1)) % (w + 200)) - 100, h * (fy - 0.08), U * 2.4);
      else coin(c, x, y, U * 1.6, Math.cos(t / 500 + i));
    });
  }

  private paintStatic(g: CanvasRenderingContext2D, w: number, h: number, th: Theme, floorY: number): void {
    const U = Math.min(w, h * 1.6) / 100;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, th.sky[0]);
    sky.addColorStop(0.55, th.sky[1]);
    sky.addColorStop(1, th.sky[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    sunburst(g, w / 2, h * th.burstY, Math.hypot(w, h), th.rays, 22);
    const sun = g.createRadialGradient(w / 2, h * th.burstY, 0, w / 2, h * th.burstY, h * 0.55);
    sun.addColorStop(0, "rgba(255,255,235,.75)");
    sun.addColorStop(1, "rgba(255,255,235,0)");
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    if (this.image) {
      // ảnh nền của doanh nghiệp: phủ nhẹ, giữ không khí tươi sáng
      const iw = (this.image as HTMLImageElement).width || w;
      const ih = (this.image as HTMLImageElement).height || h;
      const s = Math.max(w / iw, h / ih);
      g.globalAlpha = 0.25;
      g.drawImage(this.image, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
      g.globalAlpha = 1;
    }
    // trang trí hai mép (khối 3D / bậc thang / chồng xu)
    const b = U * 5;
    if (th.decor === "blocks") {
      const cols: [number, number, string][] = [[0.03, 0.5, "#7ed321"], [0.1, 0.62, "#ff4fb8"], [0.02, 0.74, "#a45cff"], [0.9, 0.52, "#3d8bff"], [0.97, 0.64, "#ffd23a"], [0.92, 0.76, "#ff7a1a"]];
      cols.forEach(([fx, fy, col]) => block(g, w * fx - b / 2, Math.min(h * fy, floorY - b), b, b * 0.7, b * 0.45, col, dark(col, 0.25)));
    } else if (th.decor === "steps") {
      const tops = ["#ff9bd6", "#ffe066", "#8be04e", "#9fb6ff"];
      for (let i = 0; i < 4; i++) {
        const yy = floorY - b * (3.2 - i * 0.8);
        block(g, -b * 0.3 + i * b * 0.5, yy, b, b, b * 0.4, tops[i], dark(tops[i], 0.25));
        block(g, w - b * 0.7 - i * b * 0.5, yy, b, b, b * 0.4, tops[3 - i], dark(tops[3 - i], 0.25));
      }
    } else {
      const col = th.decor === "gold" ? "#ffc21a" : "#a45cff";
      const r = U * 2.6;
      ([[0.05, 12], [0.12, 8], [0.17, 5], [0.95, 13], [0.88, 9], [0.83, 5]] as const).forEach(([fx, n]) => coinStack(g, w * fx, floorY + r * 0.2, r, n, col));
    }
    // sàn: mặt trên caro + mặt trước tô khối
    const top = floorY - h * 0.035;
    const mx = w * 0.015;
    g.beginPath();
    g.moveTo(mx + w * 0.02, top);
    g.lineTo(w - mx - w * 0.02, top);
    g.lineTo(w - mx, floorY);
    g.lineTo(mx, floorY);
    g.closePath();
    g.fillStyle = th.floorTop[0];
    g.fill();
    g.save();
    g.clip();
    const tiles = 16;
    for (let i = 0; i < tiles; i++)
      for (let j = 0; j < 2; j++)
        if ((i + j) % 2) {
          g.fillStyle = th.floorTop[1];
          g.fillRect(mx + (i * (w - 2 * mx)) / tiles, top + (j * (floorY - top)) / 2, (w - 2 * mx) / tiles, (floorY - top) / 2);
        }
    g.fillStyle = "rgba(255,255,255,.3)";
    g.fillRect(0, top, w, (floorY - top) * 0.2);
    g.restore();
    const fg = g.createLinearGradient(0, floorY, 0, h);
    fg.addColorStop(0, th.floorFront[0]);
    fg.addColorStop(1, th.floorFront[1]);
    g.fillStyle = fg;
    g.fillRect(mx, floorY, w - 2 * mx, h - floorY);
    g.fillStyle = "rgba(255,255,255,.35)";
    g.fillRect(mx, floorY, w - 2 * mx, 3);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.05)";
      g.fillRect(mx + (i * (w - 2 * mx)) / 8, floorY + 3, (w - 2 * mx) / 8, h);
    }
    // bóng mép sàn trên nền trời
    g.fillStyle = light(th.sky[2], 0.3);
    g.globalAlpha = 0.0;
    g.globalAlpha = 1;
  }
}
