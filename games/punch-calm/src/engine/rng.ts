/**
 * Bộ sinh số ngẫu nhiên có seed (mulberry32). Cùng seed → cùng lịch bật chú hề,
 * dùng cho thi đấu chính thức để mọi người chơi có cơ hội như nhau.
 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return (Math.random() * 2 ** 32) >>> 0;
}
