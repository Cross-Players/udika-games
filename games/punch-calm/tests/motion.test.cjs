// Motion Recognition Engine — kiểm LOGIC theo chuỗi khung hình tổng hợp (không phải độ chính xác thật).
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../.test-build/motion/motion.js");

const P = (x, y, v = 0.95) => ({ x, y, v });
/** người đứng giữa khung: vai y=0.35, hông y=0.6, gối 0.75, cổ chân 0.9 */
function body(o = {}) {
  const dy = o.dy ?? 0; // dịch cả người theo chiều dọc (nhảy: âm)
  const lean = o.lean ?? 0; // lệch vai theo x
  const lowV = o.lowerV ?? 0.95;
  const b = {
    shoulderL: P(0.42 + lean, 0.35 + dy), shoulderR: P(0.58 + lean, 0.35 + dy),
    // giơ tay thật thì khuỷu cũng lên gần ngang vai
    elbowL: P(0.38 + lean, (o.wly !== undefined && o.wly < 0.3 ? 0.3 : 0.47) + dy), elbowR: P(0.62 + lean, (o.wry !== undefined && o.wry < 0.3 ? 0.3 : 0.47) + dy),
    wristL: P(o.wlx ?? 0.4 + lean, o.wly ?? 0.55 + dy), wristR: P(o.wrx ?? 0.6 + lean, o.wry ?? 0.55 + dy),
    fistL: null, fistR: null,
    extra: {
      nose: P(0.5 + lean, 0.25 + dy),
      earL: P(0.46 + lean, 0.24 + dy + (o.tilt ?? 0)), earR: P(0.54 + lean, 0.24 + dy - (o.tilt ?? 0)),
      hipL: P(0.45, 0.6 + dy + (o.squat ?? 0)), hipR: P(0.55, 0.6 + dy + (o.squat ?? 0)),
      kneeL: P(0.45, (o.kneeLy ?? 0.75) + dy, lowV), kneeR: P(0.55, 0.75 + dy, lowV),
      ankleL: P(0.45, 0.9 + (o.ankleDy ?? dy), lowV), ankleR: P(0.55, 0.9 + (o.ankleDy ?? dy), lowV),
    },
  };
  return b;
}
function run(eng, frames, t0 = 0, dt = 33) {
  const ev = [];
  frames.forEach((b, i) => ev.push(...eng.update(b, t0 + i * dt)));
  return ev.map((e) => e.id);
}
const rep = (b, n) => Array.from({ length: n }, () => b);

test("MOTION-01: NHẢY — đứng → bật lên (hông + cổ chân rời sàn) → tiếp đất = ĐÚNG 1 lần; đứng yên không tính", () => {
  const e = new M.MotionEngine();
  const ids = run(e, [...rep(body(), 20), ...rep(body({ dy: -0.08 }), 6), ...rep(body(), 10)]);
  assert.deepEqual(ids.filter((x) => x === "JUMP"), ["JUMP"]);
  assert.deepEqual(run(new M.MotionEngine(), rep(body(), 60)).filter((x) => x === "JUMP"), []);
});

test("MOTION-02: KHÔNG thấy chân (cổ chân/gối mờ) → KHÔNG nhận nhảy; không được bắt đầu chế độ toàn thân", () => {
  const e = new M.MotionEngine();
  const ids = run(e, [...rep(body({ lowerV: 0.2 }), 20), ...rep(body({ dy: -0.08, lowerV: 0.2 }), 6), ...rep(body({ lowerV: 0.2 }), 10)]);
  assert.deepEqual(ids.filter((x) => x === "JUMP"), []);
  assert.equal(M.visibleBody(body({ lowerV: 0.2 })), "upper");
  assert.equal(M.canStartMode(body({ lowerV: 0.2 }), "full").ok, false);
  assert.equal(M.canStartMode(body({ lowerV: 0.2 }), "upper").ok, true);
  assert.equal(M.canStartMode(body(), "full").ok, true);
});

test("MOTION-03: chỉ nhấc tay/vai lên (cổ chân vẫn trên sàn) không phải nhảy; ngồi xổm xuống = SQUAT", () => {
  const e = new M.MotionEngine();
  const ids = run(e, [...rep(body(), 20), ...rep(body({ dy: -0.08, ankleDy: 0 }), 8), ...rep(body(), 6)]);
  assert.ok(!ids.includes("JUMP"));
  const s = new M.MotionEngine();
  const ids2 = run(s, [...rep(body(), 20), ...rep(body({ squat: 0.08 }), 12), ...rep(body(), 6)]);
  assert.deepEqual(ids2.filter((x) => x === "SQUAT"), ["SQUAT"]);
});

test("MOTION-04: NGHIÊNG người phải giữ đủ thời gian, và phải về trung tính mới tính lần sau", () => {
  const e = new M.MotionEngine();
  // nghiêng thoáng qua 2 khung (66 ms) < 250 ms → không tính
  assert.deepEqual(run(e, [...rep(body(), 5), ...rep(body({ lean: -0.06 }), 2), ...rep(body(), 5)]).filter((x) => x.startsWith("LEAN")), []);
  const e2 = new M.MotionEngine();
  const ids = run(e2, [...rep(body(), 5), ...rep(body({ lean: -0.06 }), 30), ...rep(body(), 20), ...rep(body({ lean: -0.06 }), 30)]);
  assert.deepEqual(ids.filter((x) => x.startsWith("LEAN")), ["LEAN_LEFT", "LEAN_LEFT"]); // giữ lâu vẫn chỉ 1 lần mỗi chu kỳ
});

test("MOTION-05: NGHIÊNG ĐẦU khác nghiêng người: đầu nghiêng khi thân thẳng = HEAD_TILT; cả thân nghiêng thì không tính là nghiêng đầu", () => {
  const e = new M.MotionEngine();
  const ids = run(e, [...rep(body(), 5), ...rep(body({ tilt: 0.02 }), 15), ...rep(body(), 5)]);
  assert.ok(ids.some((x) => x.startsWith("HEAD_TILT")));
  const e2 = new M.MotionEngine();
  const ids2 = run(e2, [...rep(body(), 5), ...rep(body({ lean: -0.08, tilt: 0.02 }), 15)]);
  assert.ok(!ids2.some((x) => x.startsWith("HEAD_TILT")));
});

test("MOTION-06: GIƠ HAI TAY / một tay; QUÉT TAY trái→phải theo một chiều (rung qua lại không tính)", () => {
  const e = new M.MotionEngine();
  assert.ok(run(e, [...rep(body(), 3), ...rep(body({ wly: 0.15, wry: 0.15 }), 12)]).includes("BOTH_ARMS_RAISE"));
  const s = new M.MotionEngine();
  const sweep = Array.from({ length: 10 }, (_, i) => body({ wrx: 0.3 + i * 0.05 }));
  assert.ok(run(s, sweep).includes("LEFT_TO_RIGHT_SWIPE"));
  const j = new M.MotionEngine();
  const jitter = Array.from({ length: 16 }, (_, i) => body({ wrx: 0.55 + (i % 2 ? 0.08 : -0.08) }));
  assert.ok(!run(j, jitter).some((x) => x.includes("SWIPE")));
});

test("MOTION-07: Low Impact tắt nhảy; trạng thái nhận diện: chỉ CLEAR/DEGRADED được tính điểm", () => {
  const e = new M.MotionEngine();
  e.lowImpact = true;
  assert.ok(!run(e, [...rep(body(), 20), ...rep(body({ dy: -0.08 }), 6), ...rep(body(), 10)]).includes("JUMP"));
  const S = (o) => M.recognitionState({ qualityOk: true, qualityMarginal: false, lock: "locked", hasNeededPoints: true, ...o });
  assert.equal(S({}), "CLEAR");
  assert.equal(S({ qualityMarginal: true }), "DEGRADED");
  assert.equal(S({ lock: "lost" }), "RECOVERING");
  assert.equal(S({ hasNeededPoints: false }), "INSUFFICIENT_DATA");
  assert.equal(S({ qualityOk: false }), "INSUFFICIENT_DATA");
  assert.equal(S({ lock: "expired" }), "PLAYER_LOST");
  for (const st of ["RECOVERING", "INSUFFICIENT_DATA", "PLAYER_LOST"]) assert.equal(M.SCORING_ALLOWED[st], false);
});
