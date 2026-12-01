// v0.9.0-rc.1 — kiểm thử bổ sung cho các lỗi/ tính năng mới (mã RC1-xx).
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const { ScoreEngine } = require(`${B}/engine/score.js`);
const { validateChallenge, newChallenge } = require(`${B}/challenge/schema.js`);
const sampleChallenge = (m) => JSON.parse(JSON.stringify(newChallenge(m, "", 0)));
const normalizeChallenge = (c) => validateChallenge(c).value;

test("RC1-01: thống kê 'Đấm trúng' đếm đúng theo nhãn (không phân biệt hoa thường), đếm phá vỡ riêng", () => {
  const se = new ScoreEngine(5);
  se.reset();
  se.locked = false;
  se.tally("Trì hoãn", "#f00");
  se.tally("trì hoãn", "#f00", true);
  se.tally("Áp lực", "#00f");
  const m = se.stats.hitsBy;
  assert.equal(m["trì hoãn"].hits, 2);
  assert.equal(m["trì hoãn"].broke, 1);
  assert.equal(m["trì hoãn"].label, "Trì hoãn", "giữ nhãn gốc lần đầu");
  assert.equal(m["áp lực"].hits, 1);
});

test("RC1-02: KHOÁ điểm (hết giờ / tạm dừng / mất camera) → KHÔNG ghi thống kê", () => {
  const se = new ScoreEngine(5);
  se.reset();
  se.locked = true;
  se.tally("Trì hoãn", "#f00");
  assert.equal(Object.keys(se.stats.hitsBy ?? {}).length, 0);
});

test("RC1-03: ván mới xoá sạch thống kê ván trước (không mang sang người sau)", () => {
  const se = new ScoreEngine(5);
  se.reset();
  se.locked = false;
  se.tally("Trì hoãn", "#f00");
  se.reset();
  assert.deepEqual(se.stats.hitsBy, {});
});

test("RC1-04: cài đặt mới labelScale / wallHardness / rushLook bị kẹp & kiểm tra giá trị (dữ liệu nhập sai không làm hỏng)", () => {
  const c = sampleChallenge("smash");
  c.gameplay.labelScale = 9;
  c.gameplay.wallHardness = -3;
  c.gameplay.rushLook = "<script>";
  const n = normalizeChallenge(c);
  assert.equal(n.gameplay.labelScale, 1.4);
  assert.equal(n.gameplay.wallHardness, 0);
  assert.equal(n.gameplay.rushLook, "character");
});

test("RC1-05: nhận diện doanh nghiệp: stageTint mặc định TẮT, logoOnStage mặc định BẬT, giá trị lạ → mặc định", () => {
  const c = sampleChallenge("bag");
  delete c.branding.stageTint;
  delete c.branding.logoOnStage;
  const n = normalizeChallenge(c);
  assert.equal(n.branding.stageTint, false);
  assert.equal(n.branding.logoOnStage, true);
  c.branding.stageTint = "yes";
  assert.equal(normalizeChallenge(c).branding.stageTint, false, "chỉ true thật mới bật");
});
