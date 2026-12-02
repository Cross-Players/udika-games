// Kiểm tra camera AI: chất lượng hình (mờ / tối / ngược sáng) và MỘT người chơi giữa nhiều người.
// Dữ liệu tổng hợp — kiểm logic. Độ chính xác thật phải đo bằng video có nhãn trên thiết bị thật.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const Q = require(`${B}/input/quality.js`);
const P = require(`${B}/input/playerLock.js`);

// ---------- chất lượng hình
function img(w, h, fn) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fn(x, y);
    px.set([v, v, v, 255], (y * w + x) * 4);
  }
  return Q.frameStats(Q.toGray(px, w, h), w, h);
}
const W = 160, H = 90;
const sharp = (x, y) => (((x >> 2) + (y >> 2)) % 2 ? 200 : 60); // ô cờ nét
const blurred = (x, y) => 130 + 50 * Math.sin(x / 9) * Math.cos(y / 9); // chuyển màu mượt (ảnh nhoè)

test("chất lượng: hình nét, đủ sáng → đạt", () => {
  const v = Q.judgeQuality(img(W, H, sharp));
  assert.deepEqual(v, { ok: true, issues: [] });
});
test("chất lượng: hình nhoè → 'blurry' (đã / chưa hiệu chỉnh)", () => {
  const s = img(W, H, blurred);
  assert.ok(Q.judgeQuality(s).issues.includes("blurry"));
  const base = { sharpness: img(W, H, sharp).sharpness, brightness: 130 };
  assert.ok(Q.judgeQuality(s, base).issues.includes("blurry"));
  assert.ok(Q.judgeQuality(img(W, H, sharp), base).ok, "so với chuẩn của trạm: hình chuẩn vẫn đạt");
});
test("chất lượng: tối / chói / nhạt / ngược sáng", () => {
  assert.ok(Q.judgeQuality(img(W, H, (x, y) => (sharp(x, y) >> 3))).issues.includes("dark"));
  assert.ok(Q.judgeQuality(img(W, H, () => 250)).issues.includes("bright"));
  assert.ok(Q.judgeQuality(img(W, H, (x) => 120 + (x % 2))).issues.includes("lowContrast"));
  const backlit = img(W, H, (x, y) => (x > 48 && x < 112 && y > 18 && y < 72 ? 40 + (x % 3) * 10 : 240 - (y % 2) * 30));
  assert.ok(Q.judgeQuality(backlit).issues.includes("backlit"));
});
test("chất lượng: tối thì không báo thêm 'mờ' (tránh hướng dẫn sai)", () => {
  const v = Q.judgeQuality(img(W, H, () => 10));
  assert.ok(v.issues.includes("dark") && !v.issues.includes("blurry"));
});
test("cổng chất lượng: chỉ dừng khi xấu liên tục ≥ 2 s, hết dừng khi tốt liên tục ≥ 1 s", () => {
  const g = new Q.QualityGate(2000, 1000);
  const bad = { ok: false, issues: ["blurry"] }, good = { ok: true, issues: [] };
  assert.equal(g.push(bad, 0), false);
  assert.equal(g.push(good, 500), false, "một khung xấu lẻ không dừng ván");
  assert.equal(g.push(bad, 600), false);
  assert.equal(g.push(bad, 2700), true);
  assert.equal(g.push(good, 2800), true);
  assert.equal(g.push(good, 3900), false);
});

// ---------- một người chơi giữa nhiều người
const pt = (x, y, v = 0.9) => ({ x, y, v });
function body(cx, cy, w = 0.2, opts = {}) {
  const sL = pt(cx - w / 2, cy), sR = pt(cx + w / 2, cy);
  const fl = opts.fistL ?? { x: cx - w * 0.6, y: cy + 0.1, size: 0.05 };
  const fr = opts.fistR ?? { x: cx + w * 0.6, y: cy + 0.1, size: 0.05 };
  return {
    shoulderL: sL, shoulderR: sR, elbowL: pt(cx - w, cy + 0.1), elbowR: pt(cx + w, cy + 0.1),
    wristL: pt(fl.x, fl.y, opts.wv ?? 0.9), wristR: pt(fr.x, fr.y, opts.wv ?? 0.9), fistL: fl, fistR: fr,
  };
}

test("bắt đầu: chỉ khi trong vùng chơi có ĐÚNG MỘT người; người xem ngoài vùng không tính", () => {
  const lock = new P.PlayerLock();
  const player = body(0.5, 0.35);
  const fans = [body(0.07, 0.3, 0.12), body(0.93, 0.32, 0.14), body(0.1, 0.5, 0.1)];
  assert.deepEqual(lock.check([]), { ok: false, reason: "none" });
  assert.deepEqual(lock.check(fans), { ok: false, reason: "none" }, "chỉ có người xem ngoài vùng");
  assert.deepEqual(lock.check([player, ...fans]), { ok: true });
  assert.deepEqual(lock.check([player, body(0.62, 0.4, 0.18)]), { ok: false, reason: "many" }, "hai người trong vùng");
  assert.deepEqual(lock.lock([player, body(0.62, 0.4)], 0), { ok: false, reason: "many" });
  assert.equal(lock.state, "idle");
  assert.deepEqual(lock.lock([player, ...fans], 0), { ok: true });
  assert.equal(lock.state, "locked");
});

test("trong ván: giữ đúng người chơi khi người xem đứng / đi ngang phía sau / giơ tay", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  let t = 0;
  for (let k = 0; k < 60; k++) {
    t += 33;
    const px = 0.5 + Math.sin(k / 10) * 0.03; // người chơi né qua lại
    const passer = body(0.05 + k * 0.015, 0.25, 0.1); // người đi ngang phía sau (nhỏ hơn: ở xa)
    const fan = body(0.9, 0.3, 0.13, { fistR: { x: 0.95, y: 0.1, size: 0.04 } }); // người xem giơ tay
    const f = lock.update([fan, body(px, 0.35), passer], t);
    if (f.body) assert.ok(Math.abs(f.body.shoulderL.x + 0.1 - px) < 1e-9, `khung ${k}: đúng người chơi`);
    for (const h of f.fists) assert.ok(Math.abs(h.x - px) < 0.2, "tay thuộc người chơi");
  }
  assert.equal(lock.state, "locked");
});

test("hai thân chồng lên vị trí người chơi → mơ hồ → không tính khung đó", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  const f = lock.update([body(0.5, 0.35), body(0.53, 0.36)], 33);
  assert.equal(f.body, null);
  assert.equal(f.issue, "ambiguous");
  assert.equal(f.fists.length, 0);
});

test("mất dấu → không tính; KHÔNG lấy người khác thay thế; nhận lại đúng người ở chỗ cũ", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  let f = lock.update([], 33);
  assert.equal(f.body, null);
  f = lock.update([], 600);
  assert.equal(lock.state, "lost");
  // một người khác bước vào ở vị trí xa → không nhận
  f = lock.update([body(0.75, 0.4, 0.26)], 700);
  assert.equal(f.body, null, "người lạ không được thay người chơi");
  // người chơi quay lại đúng chỗ cũ, chỉ một ứng viên trong vùng
  f = lock.update([body(0.52, 0.36)], 800);
  assert.ok(f.body);
  assert.equal(lock.state, "locked");
  assert.equal(lock.stats.reacquired, 1);
});

test("nhận lại khi có HAI người trong vùng → không đoán", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  lock.update([], 600);
  const f = lock.update([body(0.51, 0.35), body(0.7, 0.35)], 700);
  assert.equal(f.body, null);
  assert.equal(f.issue, "ambiguous");
});

test("người chơi bước ra khỏi vùng chơi → tạm dừng tính điểm", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.25, 0.35)], 0);
  let t = 0, issue = null;
  for (let x = 0.25; x > 0.05; x -= 0.03) {
    t += 33;
    issue = lock.update([body(x, 0.35)], t).issue;
  }
  assert.equal(issue, "left-zone");
});

test("tay người xem sát tay người chơi → bỏ tay đó (không chắc là tay ai), tay kia vẫn dùng", () => {
  const lock = new P.PlayerLock();
  const player = body(0.5, 0.35);
  lock.lock([player], 0);
  const intruder = body(0.85, 0.3, 0.12, { fistL: { x: player.fistR.x + 0.01, y: player.fistR.y, size: 0.04 } });
  const f = lock.update([player, intruder], 33);
  assert.deepEqual(f.fists.map((x) => x.side), ["left"]);
  assert.equal(lock.stats.handClash, 1);
});

test("hết lượt: xoá dữ liệu theo dõi; người mới có mã phiên mới", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  const id = lock.activeId;
  lock.release();
  assert.equal(lock.state, "idle");
  assert.equal(lock.update([body(0.5, 0.35)], 100).body, null, "không còn khoá → không tính điểm");
  lock.lock([body(0.48, 0.35)], 200);
  assert.equal(lock.activeId, id + 1);
});

test("vai không chắc chắn (bị che) → không coi là người", () => {
  const b = body(0.5, 0.35);
  b.shoulderL.v = 0.2;
  assert.equal(P.torso(b), null);
  assert.deepEqual(new P.PlayerLock().check([b]), { ok: false, reason: "none" });
});

test("mất dấu quá 3 giây → không tự nhận lại ai nữa, cần nhân viên khoá lại (đúng một người trong vùng)", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  lock.update([], 500);
  let f = lock.update([body(0.5, 0.35)], 3600);
  assert.equal(f.issue, "expired");
  assert.equal(f.body, null, "kể cả người đứng đúng chỗ cũ");
  assert.deepEqual(lock.relock([body(0.5, 0.35), body(0.6, 0.35)], 3700), { ok: false, reason: "many" });
  assert.deepEqual(lock.relock([body(0.5, 0.35)], 3800), { ok: true });
  f = lock.update([body(0.5, 0.35)], 3833);
  assert.ok(f.body);
});

test("shiftTime bù thời gian AI/camera tạm dừng để không làm hết hạn khoá người chơi", () => {
  const lock = new P.PlayerLock();
  lock.lock([body(0.5, 0.35)], 0);
  lock.update([], 500);
  lock.shiftTime(5000);
  const f = lock.update([body(0.5, 0.35)], 5600);
  assert.notEqual(f.issue, "expired");
  assert.ok(f.body);
});
