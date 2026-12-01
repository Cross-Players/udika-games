import { drawGiftBox, drawGlove, drawSpring } from "../modes/glovesFx";

/**
 * GĂNG LÒ XO CỦA NGƯỜI CHƠI (v0.8.3) — giống clip tham khảo: hai hộp quà ở hai góc dưới, găng ló đầu chờ sẵn.
 * Mỗi cú đấm (camera / chuột / chạm) bắn găng gần nhất ra theo lò xo tới đúng điểm đấm → va chạm (bẹp + vòng sóng)
 * → co về có nảy. Chỉ là HÌNH ẢNH: điểm số/va chạm vẫn tính ở vị trí cú đấm như cũ, không đổi luật chơi.
 */
type Side = -1 | 1;
interface Shot {
  side: Side;
  tx: number;
  ty: number;
  t0: number;
  hit: boolean;
}

const COL: Record<Side, string> = { [-1]: "#E8384F", [1]: "#3D8BFF" } as Record<Side, string>;
const BOX: Record<Side, string> = { [-1]: "#ff4fb8", [1]: "#22d3ee" } as Record<Side, string>;
/** thời gian các pha (ms) */
const EXT = 90;
const IMPACT = 80;
const BACK = 340;

export class PunchGloves {
  /** tắt ở trò Né đòn (găng ở đó là của đối thủ) */
  enabled = true;
  reduce = false;
  private shots: Shot[] = [];

  /** Gọi khi có cú đấm được xử lý (trúng hoặc hụt) */
  fire(x: number, y: number, w: number, now: number, hit: boolean): void {
    if (!this.enabled) return;
    const side: Side = x < w / 2 ? -1 : 1;
    this.shots = this.shots.filter((s) => s.side !== side);
    this.shots.push({ side, tx: x, ty: y, t0: now, hit });
  }

  clear(): void {
    this.shots = [];
  }

  private size(w: number, h: number): number {
    return Math.max(48, Math.min(w, h) * 0.105);
  }

  draw(c: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    if (!this.enabled) return;
    const B = this.size(w, h);
    for (const side of [-1, 1] as Side[]) {
      const bx = side < 0 ? B * 0.78 : w - B * 0.78;
      const by = h - B * 0.06;
      const shot = this.shots.find((s) => s.side === side);
      const t = shot ? now - shot.t0 : Infinity;
      if (shot && t > EXT + IMPACT + BACK) this.shots = this.shots.filter((s) => s !== shot);
      const firing = t < EXT + IMPACT + BACK;
      const m = drawGiftBox(c, bx, by, B, BOX[side], "", firing && t < EXT ? B * 0.03 : 0, now);
      // vị trí nghỉ: găng ló khỏi miệng hộp, nghiêng vào trong, nhún nhẹ
      const bob = this.reduce ? 0 : Math.sin(now / 420 + side) * B * 0.03;
      const restX = m.mouthX - side * B * 0.12;
      const restY = m.mouthY - B * 0.42 + bob;
      let gx = restX;
      let gy = restY;
      let k = 0; // 0 nghỉ → 1 vươn hết
      let squash = 0;
      if (firing && shot) {
        if (t < EXT) k = 1 - Math.pow(1 - t / EXT, 3);
        else if (t < EXT + IMPACT) {
          k = 1;
          squash = Math.sin(((t - EXT) / IMPACT) * Math.PI);
        } else {
          const u = (t - EXT - IMPACT) / BACK;
          // co về có nảy (lò xo tắt dần)
          k = Math.max(0, (1 - u) * (1 - u) * Math.cos(u * Math.PI * 1.5) * 1.0);
        }
        gx = restX + (shot.tx - restX) * k;
        gy = restY + (shot.ty - restY) * k;
      }
      const G = B * 0.4 * (1 + k * 0.55) * (1 - squash * 0.12);
      const ang = firing && shot && k > 0.02 ? Math.atan2(gy - m.mouthY, gx - m.mouthX) + Math.PI / 2 : -side * 0.35;
      const cuffX = gx + Math.sin(ang) * -G * 1.2;
      const cuffY = gy + Math.cos(ang) * G * 1.2;
      drawSpring(c, m.mouthX, m.mouthY, cuffX, cuffY, B * 0.17 * (1 + k * 0.3));
      // vòng sóng va chạm
      if (shot && t >= EXT && t < EXT + IMPACT + 160) {
        const p = (t - EXT) / (IMPACT + 160);
        c.save();
        c.globalAlpha = (1 - p) * (shot.hit ? 0.9 : 0.45);
        c.strokeStyle = shot.hit ? "#fff59d" : "#ffffff";
        c.lineWidth = Math.max(3, G * 0.18 * (1 - p));
        c.beginPath();
        c.arc(shot.tx, shot.ty, G * (0.9 + p * 1.6), 0, Math.PI * 2);
        c.stroke();
        if (shot.hit) {
          // tia toả
          c.lineCap = "round";
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + side * 0.2;
            const r0 = G * (1.1 + p * 1.2);
            const r1 = r0 + G * 0.6 * (1 - p);
            c.beginPath();
            c.moveTo(shot.tx + Math.cos(a) * r0, shot.ty + Math.sin(a) * r0);
            c.lineTo(shot.tx + Math.cos(a) * r1, shot.ty + Math.sin(a) * r1);
            c.stroke();
          }
        }
        c.restore();
      }
      c.save();
      if (squash > 0) {
        c.translate(gx, gy);
        c.rotate(ang);
        c.scale(1 + squash * 0.22, 1 - squash * 0.18);
        c.rotate(-ang);
        c.translate(-gx, -gy);
      }
      drawGlove(c, gx, gy, G, ang, COL[side], side);
      c.restore();
    }
  }
}
