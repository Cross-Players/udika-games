/**
 * Huy chương / cúp vẽ bằng SVG (không dùng emoji, chạy offline). fx 1–2: huy chương, 3–4: cúp, 5: cúp + vương miện.
 * Màu lấy từ danh hiệu. Trả về phần tử SVG (không chèn chuỗi HTML).
 */
const NS = "http://www.w3.org/2000/svg";

function el(tag: string, attrs: Record<string, string | number>, ...kids: SVGElement[]): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}

let uid = 0;

export function medalSvg(color: string, fx: number): SVGElement {
  const id = `md${++uid}`;
  const defs = el(
    "defs",
    {},
    el("linearGradient", { id: `${id}g`, x1: 0, y1: 0, x2: 0, y2: 1 }, el("stop", { offset: 0, "stop-color": "#fff6c2" }), el("stop", { offset: 0.45, "stop-color": "#ffcc29" }), el("stop", { offset: 1, "stop-color": "#c77a06" })),
    el("linearGradient", { id: `${id}c`, x1: 0, y1: 0, x2: 0, y2: 1 }, el("stop", { offset: 0, "stop-color": color }), el("stop", { offset: 1, "stop-color": "#150c32", "stop-opacity": 0.55 })),
  );
  const gold = `url(#${id}g)`;
  const svg = el("svg", { viewBox: "0 0 200 220", class: "medal-svg", role: "img", "aria-hidden": "true" }, defs);
  // vầng sáng
  svg.append(el("circle", { cx: 100, cy: 112, r: 96, fill: color, opacity: 0.18 }));
  const star = (cx: number, cy: number, r: number, fill: string) => {
    const pts: string[] = [];
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
    }
    return el("polygon", { points: pts.join(" "), fill, stroke: "#8a4b02", "stroke-width": 2, "stroke-linejoin": "round" });
  };

  if (fx <= 2) {
    // huy chương có dây
    svg.append(
      el("path", { d: "M62 10 L92 98 L108 98 L80 10 Z", fill: color }),
      el("path", { d: "M138 10 L108 98 L92 98 L120 10 Z", fill: color, opacity: 0.8 }),
      el("circle", { cx: 100, cy: 140, r: 58, fill: gold, stroke: "#8a4b02", "stroke-width": 4 }),
      el("circle", { cx: 100, cy: 140, r: 44, fill: "none", stroke: "#fff6c2", "stroke-width": 3, opacity: 0.8 }),
      star(100, 140, 30, `url(#${id}c)`),
    );
  } else {
    // cúp
    svg.append(
      el("path", { d: "M52 60 C20 60 20 110 62 116", fill: "none", stroke: gold, "stroke-width": 12, "stroke-linecap": "round" }),
      el("path", { d: "M148 60 C180 60 180 110 138 116", fill: "none", stroke: gold, "stroke-width": 12, "stroke-linecap": "round" }),
      el("path", { d: "M50 48 H150 V86 C150 124 126 146 100 146 C74 146 50 124 50 86 Z", fill: gold, stroke: "#8a4b02", "stroke-width": 4 }),
      el("rect", { x: 90, y: 146, width: 20, height: 26, fill: gold }),
      el("rect", { x: 62, y: 172, width: 76, height: 16, rx: 4, fill: gold, stroke: "#8a4b02", "stroke-width": 3 }),
      el("rect", { x: 52, y: 188, width: 96, height: 20, rx: 5, fill: `url(#${id}c)`, stroke: "#8a4b02", "stroke-width": 3 }),
      star(100, 92, 24, color),
      el("path", { d: "M62 56 Q66 96 86 122", fill: "none", stroke: "#fff", "stroke-width": 5, opacity: 0.45, "stroke-linecap": "round" }),
    );
    if (fx >= 5) {
      svg.append(
        el("path", { d: "M66 40 L74 14 L88 30 L100 8 L112 30 L126 14 L134 40 Z", fill: gold, stroke: "#8a4b02", "stroke-width": 3, "stroke-linejoin": "round" }),
        el("circle", { cx: 100, cy: 24, r: 5, fill: "#ff4262" }),
      );
    }
  }
  return svg;
}
