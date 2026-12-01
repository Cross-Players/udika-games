import type { Challenge, ChallengeTarget, GameModeKey } from "../challenge/schema";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Cú đấm đã qua cổng camera (đúng người chơi, cú đấm hợp lệ) — chế độ chỉ kiểm hitbox */
export interface PunchProbe {
  x: number;
  y: number;
  fromX?: number;
  fromY?: number;
  /** nới vùng trúng (px) — tâm nắm tay camera có sai số; chuột = 0 */
  pad: number;
  time: number;
  /** -1 đấm từ phải sang, 1 từ trái sang (hướng bật của bao / rung khối) */
  dir: number;
}

export interface ModeCtx {
  w: number;
  h: number;
  rng: () => number;
  challenge: Challenge;
  /** ảnh đã giải mã của thử thách (id ảnh → ảnh) */
  images: Map<string, CanvasImageSource>;
  /** vùng chơi (trừ thanh HUD trên) */
  area: Rect;
}

export type ModeOutcome =
  | {
      kind: "hit";
      /** id duy nhất của LẦN trúng này (ScoreEngine chỉ cộng một lần cho mỗi id) */
      hitId: number;
      target: ChallengeTarget;
      x: number;
      y: number;
      /** sát thương thực tế đã trừ */
      damage: number;
      /** mục tiêu vừa bị phá (HP về 0) */
      broke: boolean;
      /** vị trí rơi thưởng khi phá */
      dropX: number;
      dropY: number;
      /** thời điểm mục tiêu bắt đầu đấm được (cho thời gian phản xạ) */
      since: number;
      superCombo?: boolean;
      /** Boss: phá xong giai đoạn cuối */
      final?: boolean;
    }
  | { kind: "wrong"; x: number; y: number }
  | { kind: "blocked"; x: number; y: number }
  | { kind: "whiff"; hadTarget: boolean };

export interface ModeTick {
  spawned: number;
  missed: number;
  /** điều kiện thắng vừa đạt */
  won: boolean;
  /** Sự kiện chấm điểm không đến từ cú đấm (Né đòn: né được / bị trúng) */
  events?: ModeEvent[];
}

export type ModeEvent =
  | { kind: "dodge"; id: number; x: number; y: number; since: number; label?: string; color?: string }
  | { kind: "hurt"; x: number; y: number; label?: string; color?: string };

/**
 * Vị trí đầu người chơi mỗi khung (Né đòn). Camera: toạ độ CHUẨN HOÁ 0..1 của khung hình đã lật gương
 * (chế độ tự vẽ video phủ màn và tự quy đổi cùng phép "cover"). Chuột/cảm ứng: toạ độ màn hình của con trỏ.
 * head = null khi không thấy rõ mặt → chế độ KHÔNG chấm điểm, không đoán bừa.
 */
export type TrackInput =
  | { kind: "camera"; video: HTMLVideoElement | null; head: { x: number; y: number; r: number; v: number } | null }
  | { kind: "pointer"; head: { x: number; y: number } | null };

/**
 * MỘT CHẾ ĐỘ CHƠI. Dùng chung camera, khoá người chơi, phát hiện cú đấm, bộ tính điểm, vật phẩm, combo, HUD.
 * Chế độ chỉ lo: mục tiêu xuất hiện ở đâu, hitbox, HP, vẽ. Thêm chế độ thứ 7 = viết một class theo giao diện này
 * và đăng ký trong registry.ts — không đổi camera / điểm / lưu kết quả / Builder.
 */
export interface ModeEngine {
  readonly key: GameModeKey;
  start(ctx: ModeCtx, now: number): void;
  resize(area: Rect, w: number, h: number): void;
  /** speed: hệ số tốc độ theo cấp độ + độ khó (1 = cơ bản) */
  update(now: number, elapsedMs: number, durationMs: number, speed: number): ModeTick;
  /** Kiểm hitbox + trừ HP. damage = sát thương cơ bản × hệ số POWER (do Game tính). combo = combo hiện tại. */
  punch(p: PunchProbe, now: number, damage: number, combo: number): ModeOutcome;
  /** (tuỳ chọn) nhận vị trí đầu người chơi mỗi khung — chế độ Né đòn */
  track?(input: TrackInput | null, now: number): void;
  /** Tạm dừng / mất camera: huỷ mục tiêu đang chờ (không tính trượt). Trả về số mục tiêu bị huỷ. */
  cancel(now: number): number;
  /** có mục tiêu đấm được (cho quy tắc mất combo khi vung tay) */
  punchable(now: number): boolean;
  draw(c: CanvasRenderingContext2D, now: number): void;
  /** vùng HUD nên tránh che */
  obstacles(): Rect[];
  /** thanh tiến độ (Boss HP, tường còn lại...) */
  progress(): { label: string; value: number; color: string } | null;
  /** chữ "mục tiêu tiếp theo" cho HUD */
  nextHint(elapsedMs: number, durationMs: number): string;
}

/** va chạm đoạn thẳng (quỹ đạo nắm tay) với hình tròn */
export function segHitsCircle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / l2 : 1;
  t = Math.max(0, Math.min(1, t));
  const px = ax + t * dx - cx;
  const py = ay + t * dy - cy;
  return px * px + py * py <= r * r;
}

/** điểm cuối cú đấm trúng hình tròn (có nới pad); có quỹ đạo thì chỉ xét NỬA CUỐI (nắm tay đang lao tới, không phải lúc rút về) */
export function probeHitsCircle(p: PunchProbe, cx: number, cy: number, r: number): boolean {
  const rr = r + p.pad;
  if (p.fromX === undefined || p.fromY === undefined) return (p.x - cx) ** 2 + (p.y - cy) ** 2 <= rr * rr;
  const mx = (p.fromX + p.x) / 2;
  const my = (p.fromY + p.y) / 2;
  return segHitsCircle(mx, my, p.x, p.y, cx, cy, rr);
}

export function probeHitsRect(p: PunchProbe, r: Rect): boolean {
  const pts: [number, number][] = [[p.x, p.y]];
  if (p.fromX !== undefined && p.fromY !== undefined) {
    const mx = (p.fromX + p.x) / 2;
    const my = (p.fromY + p.y) / 2;
    pts.push([mx, my], [(mx + p.x) / 2, (my + p.y) / 2]);
  }
  return pts.some(([x, y]) => x >= r.x - p.pad && x <= r.x + r.w + p.pad && y >= r.y - p.pad && y <= r.y + r.h + p.pad);
}

/** khoảng cách bình phương từ điểm cuối tới tâm (chọn mục tiêu gần nhất khi trúng nhiều) */
export function dist2(p: PunchProbe, x: number, y: number): number {
  return (p.x - x) ** 2 + (p.y - y) ** 2;
}
