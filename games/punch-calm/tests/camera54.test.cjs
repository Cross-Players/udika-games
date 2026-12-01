// Phần 54 — phần kiểm được không cần camera thật: vị trí nắm tay từ khung xương (găng tay), đo độ trễ,
// bộ nhận diện cú đấm với mốc thời gian chụp khung. Độ trễ / độ chính xác THẬT phải đo trên thiết bị.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const { poseFist, POSE_IDX } = require(`${B}/input/fistMath.js`);
const { LatencyMeter } = require(`${B}/input/latency.js`);
const { PunchDetector } = require(`${B}/input/punchDetector.js`);

function skeleton(side, wrist, elbow, vis = 0.9) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  const k = POSE_IDX[side];
  lm[k.wrist] = { ...wrist, visibility: vis };
  lm[k.elbow] = { ...elbow, visibility: 0.9 };
  lm[k.index] = { x: wrist.x + 0.02, y: wrist.y - 0.05, visibility: 0.3 }; // ngón bị găng che: độ tin thấp vẫn dùng
  lm[k.pinky] = { x: wrist.x - 0.02, y: wrist.y - 0.05, visibility: 0.3 };
  return lm;
}

test("găng tay: nắm tay nằm phía trước cổ tay theo hướng cẳng tay, có cỡ > 0", () => {
  const lm = skeleton("left", { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.7 });
  const f = poseFist(lm, "left");
  assert.ok(f);
  assert.ok(f.y < 0.5, "nắm tay ở trên cổ tay khi cẳng tay dựng đứng");
  assert.ok(Math.abs(f.x - 0.5) < 1e-9);
  assert.ok(f.size > 0.05);
  assert.equal(poseFist(lm, "right"), null, "tay kia không thấy → không bịa vị trí");
});

test("găng tay: cổ tay độ tin thấp (ra khỏi khung / bị che) → bỏ, không tạo cú đấm ma", () => {
  assert.equal(poseFist(skeleton("right", { x: 0.3, y: 0.4 }, { x: 0.3, y: 0.6 }, 0.2), "right"), null);
});

test("găng tay: hai tay độc lập, đúng bên", () => {
  const lm = skeleton("left", { x: 0.7, y: 0.5 }, { x: 0.75, y: 0.7 });
  const r = skeleton("right", { x: 0.3, y: 0.5 }, { x: 0.25, y: 0.7 });
  for (const k of Object.values(POSE_IDX.right)) lm[k] = r[k];
  assert.ok(poseFist(lm, "left").x > 0.6);
  assert.ok(poseFist(lm, "right").x < 0.4);
});

test("độ trễ: trung bình / p95, đếm khung bị bỏ, reset khi bật camera lại", () => {
  const m = new LatencyMeter();
  for (let i = 1; i <= 100; i++) m.inference.push(i);
  const r = m.report().inference;
  assert.equal(r.n, 100);
  assert.equal(Math.round(r.avg), 51);
  assert.equal(r.p95, 96);
  m.inference.push(-5);
  m.inference.push(NaN);
  assert.equal(m.report().inference.n, 100, "giá trị lỗi bị bỏ");
  m.skipped = 7;
  m.reset();
  assert.equal(m.report().inference, null);
  assert.equal(m.report().skipped, 0);
});

test("độ trễ: vòng đệm cố định — chơi lâu không tăng bộ nhớ, chỉ giữ số đo mới nhất", () => {
  const m = new LatencyMeter();
  for (let i = 0; i < 10000; i++) m.frameAge.push(i < 9880 ? 1000 : 10);
  assert.equal(m.report().frameAge.n, 120);
  assert.equal(m.report().frameAge.avg, 10);
});

test("nhận diện cú đấm: khung cũ / trùng thời điểm bị bỏ (latest frame, không xử lý lặp)", () => {
  const d = new PunchDetector();
  let hits = 0;
  const feed = (t, x) => d.push("left0", { t, x, y: 0.5, size: 0.1 }) && hits++;
  feed(1000, 0.2);
  feed(1033, 0.2);
  feed(1033, 0.9); // cùng khung → bỏ
  feed(1020, 0.9); // khung cũ hơn → bỏ
  assert.equal(hits, 0);
  feed(1066, 0.2);
  feed(1100, 0.55); // lao nhanh → 1 cú
  assert.equal(hits, 1);
});
