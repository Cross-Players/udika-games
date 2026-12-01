/**
 * Xử lý ảnh NGAY TRÊN THIẾT BỊ (Phần 56.3) — không gửi ảnh đi đâu. Hàm thuần trên mảng điểm ảnh RGBA
 * → kiểm thử được, chạy giống nhau trên Safari / Chrome (không dùng ctx.filter, Safari không hỗ trợ).
 * Chỉ chạy trong Character Studio, KHÔNG BAO GIỜ trong lúc chơi.
 */

/** Độ sáng (-1..1) và tương phản (-1..1), sửa tại chỗ */
export function brightnessContrast(px: Uint8ClampedArray, brightness: number, contrast: number): void {
  if (!brightness && !contrast) return;
  const b = brightness * 255;
  const c = Math.max(-0.99, Math.min(0.99, contrast));
  const f = (1 + c) / (1 - c);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = f * (px[i] - 128) + 128 + b;
    px[i + 1] = f * (px[i + 1] - 128) + 128 + b;
    px[i + 2] = f * (px[i + 2] - 128) + 128 + b;
  }
}

/**
 * TÁCH NỀN TỰ ĐỘNG (nền trơn: trắng, xanh phông, một màu...). Loang từ mép ảnh vào trong qua các điểm
 * gần màu nền; điểm ở biên chuyển tiếp được làm mờ dần để viền không răng cưa.
 * Màu nền = trung vị các điểm ở mép ảnh. Trả về kênh alpha mới (0..255), không sửa ảnh gốc.
 * tolerance: 0..1 (mặc định 0.14 ≈ 36/255 khoảng cách màu).
 */
export function removeBackground(px: Uint8ClampedArray, w: number, h: number, tolerance = 0.14): Uint8Array {
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = px[i * 4 + 3];
  const border: number[][] = [];
  for (let x = 0; x < w; x++) border.push(rgbAt(px, x, 0, w), rgbAt(px, x, h - 1, w));
  for (let y = 0; y < h; y++) border.push(rgbAt(px, 0, y, w), rgbAt(px, w - 1, y, w));
  const med = [0, 1, 2].map((k) => {
    const v = border.map((c) => c[k]).sort((a, b) => a - b);
    return v[v.length >> 1];
  });
  const tol = Math.max(4, tolerance * 255);
  const soft = tol * 1.6;
  const dist = (i: number) => Math.hypot(px[i * 4] - med[0], px[i * 4 + 1] - med[1], px[i * 4 + 2] - med[2]);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!seen[i]) {
      seen[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    if (alpha[i] === 0) {
      // đã trong suốt sẵn (PNG nền trong) → coi là nền, loang tiếp
    } else {
      const d = dist(i);
      if (d > soft) continue; // gặp hình → dừng
      // trong ngưỡng → xoá hẳn; vùng chuyển tiếp → mờ dần theo khoảng cách màu
      alpha[i] = d <= tol ? 0 : Math.min(alpha[i], Math.round(((d - tol) / (soft - tol)) * 255));
      if (d > tol) continue; // điểm biên: làm mờ nhưng không loang qua
    }
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  return alpha;
}

function rgbAt(px: Uint8ClampedArray, x: number, y: number, w: number): number[] {
  const i = (y * w + x) * 4;
  return [px[i], px[i + 1], px[i + 2]];
}

/** Cọ xoá (value 0) / khôi phục (value 255) trên kênh alpha, viền cọ mềm */
export function brush(alpha: Uint8Array, w: number, h: number, cx: number, cy: number, r: number, value: 0 | 255, original?: Uint8Array): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d > 1) continue;
      const strength = d < 0.7 ? 1 : (1 - d) / 0.3;
      const i = y * w + x;
      // khôi phục: trả về độ trong suốt GỐC của ảnh (không tạo nền trắng ở chỗ ảnh vốn trong)
      const target = value === 0 ? 0 : original ? original[i] : 255;
      alpha[i] = Math.round(alpha[i] + (target - alpha[i]) * strength);
    }
  }
}

/** Khung bao phần ảnh không trong suốt (alpha > threshold); null nếu trống */
export function opaqueBBox(alpha: ArrayLike<number>, w: number, h: number, threshold = 24): { x: number; y: number; w: number; h: number } | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Mặt nạ độ trong suốt cỡ nhỏ (mặc định 48 px chiều rộng) để kiểm tra "chạm nền trong suốt" khi chơi:
 * tính MỘT LẦN lúc chuẩn bị nhân vật, tra cứu O(1) mỗi cú đấm. 1 = có hình.
 */
export interface AlphaMask {
  w: number;
  h: number;
  bits: Uint8Array;
}

export function buildMask(alpha: ArrayLike<number>, w: number, h: number, size = 48, threshold = 40): AlphaMask {
  const mw = Math.max(4, Math.min(size, w));
  const mh = Math.max(4, Math.round((mw * h) / w));
  const bits = new Uint8Array(mw * mh);
  for (let my = 0; my < mh; my++) {
    for (let mx = 0; mx < mw; mx++) {
      // một ô "có hình" nếu bất kỳ điểm nào trong ô vượt ngưỡng (rộng tay một chút, không gắt)
      const xa = Math.floor((mx * w) / mw);
      const xb = Math.max(xa + 1, Math.floor(((mx + 1) * w) / mw));
      const ya = Math.floor((my * h) / mh);
      const yb = Math.max(ya + 1, Math.floor(((my + 1) * h) / mh));
      let on = 0;
      for (let y = ya; y < yb && !on; y++) for (let x = xa; x < xb; x++) if (alpha[y * w + x] > threshold) { on = 1; break; }
      bits[my * mw + mx] = on;
    }
  }
  return { w: mw, h: mh, bits };
}

/** u, v: toạ độ 0..1 theo rộng / cao ảnh. Ngoài ảnh = trong suốt. */
export function maskAt(m: AlphaMask, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
  return m.bits[Math.floor(v * m.h) * m.w + Math.floor(u * m.w)] === 1;
}

/**
 * Ước lượng VÙNG MẶT trong ảnh chân dung (Phần 56.6: ảnh khuôn mặt → mặc định chỉ mặt được tính điểm).
 * Không dùng AI / mạng: tìm điểm ảnh màu da (YCbCr, áp dụng cho nhiều tông da), rồi lấy dải hàng có MẬT ĐỘ
 * da cao nhất phía trên (mặt), bỏ cổ / tay / áo ở dưới. Trả về null nếu không đủ điểm da (robot, mascot...).
 */
export function skinFaceBox(px: Uint8ClampedArray, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  const rows = new Uint32Array(h);
  const xs: number[][] = Array.from({ length: h }, () => []);
  let total = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < 128) continue;
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const Y = 0.299 * r + 0.587 * g + 0.114 * b;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (Y > 50 && cr >= 135 && cr <= 180 && cb >= 80 && cb <= 130 && r > b) {
        rows[y]++;
        if ((x & 3) === 0) xs[y].push(x);
        total++;
      }
    }
  }
  if (total < w * h * 0.01) return null;
  const max = Math.max(...rows);
  // khối hàng liền nhau đầu tiên (từ trên xuống) có mật độ da ≥ 35% hàng dày nhất = mặt
  const th = max * 0.35;
  let y0 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    if (rows[y] >= th) {
      if (y0 < 0) y0 = y;
      y1 = y;
    } else if (y0 >= 0 && y - y1 > h * 0.04) break; // hết khối (khe hở > 4% chiều cao)
  }
  if (y0 < 0 || y1 - y0 < h * 0.05) return null;
  // mặt không dài quá 1,5 lần bề ngang — cắt phần cổ nếu dính liền
  const all: number[] = [];
  for (let y = y0; y <= y1; y++) all.push(...xs[y]);
  all.sort((a, b) => a - b);
  const xa = all[Math.floor(all.length * 0.04)];
  const xb = all[Math.floor(all.length * 0.96)];
  const fw = Math.max(1, xb - xa);
  y1 = Math.min(y1, y0 + fw * 1.5);
  return { x: xa, y: y0, w: fw, h: y1 - y0 };
}
