/** Một cú đấm, từ bất kỳ nguồn nào: chuột, camera, hay iPhone qua WebSocket. */
export interface PunchEvent {
  /** Mã cú đấm duy nhất — một cú chỉ được xử lý một lần */
  id: number;
  /** Toạ độ trên canvas, đơn vị CSS pixel */
  x: number;
  y: number;
  /**
   * Điểm đầu quỹ đạo (camera): vị trí tay ở đầu cửa sổ đo tốc độ. Có thì va chạm được kiểm theo cả đoạn
   * (from → x,y), không chỉ điểm cuối. Chỉ đặt khi các khung hình ở giữa đều thấy tay (quỹ đạo tin cậy).
   */
  fromX?: number;
  fromY?: number;
  /** performance.now() lúc khung hình camera chứa cú đấm được chụp (không phải lúc AI xử lý xong) */
  time: number;
  /** 0..1 — lực/tốc độ, chuột luôn là 1 */
  strength: number;
  hand?: "left" | "right";
  /** Cú đấm từ camera thì vùng trúng rộng hơn */
  source?: "mouse" | "camera";
}

/** Vị trí một bàn tay trên canvas, để vẽ con trỏ */
export interface HandPoint {
  x: number;
  y: number;
  /** Kích thước tay (px) */
  size: number;
  hand: "left" | "right";
  /** performance.now() của cú đấm gần nhất, 0 nếu chưa */
  lastPunch: number;
}

export interface EnemyProfile {
  name: string;
  /** dataURL ảnh đã thu nhỏ, hoặc null để dùng mặt hề mặc định */
  avatar: string | null;
}

export interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
