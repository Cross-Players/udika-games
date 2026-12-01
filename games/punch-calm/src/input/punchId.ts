let next = 1;
/** Mã cú đấm tăng dần, dùng chung cho mọi nguồn (chuột, camera...) */
export function nextPunchId(): number {
  return next++;
}
