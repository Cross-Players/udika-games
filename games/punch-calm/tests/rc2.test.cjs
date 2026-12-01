// v0.9.0-rc.2 — Game 04 tường pha lê + hệ chất lượng (mã RC2-xx).
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const W = require(`${B}/modes/crystalWall.js`);
const Q = require(`${B}/render/quality.js`);

test("RC2-01: crackState — 5 trạng thái theo % HP, chỉ 'vỡ' khi HP ≤ 0", () => {
  assert.equal(W.crackState(10, 10), 1);
  assert.equal(W.crackState(8, 10), 2);
  assert.equal(W.crackState(5, 10), 3);
  assert.equal(W.crackState(1, 10), 4);
  assert.equal(W.crackState(0.01, 10), 4, "còn HP thì KHÔNG được coi là vỡ");
  assert.equal(W.crackState(0, 10), 5);
  assert.equal(W.crackState(-3, 10), 5);
  assert.equal(W.crackState(1, 0), 1, "maxHp lỗi không chia cho 0");
});

test("RC2-02: ShardPool không bao giờ vượt trần hạt của mức đồ hoạ (kể cả bị đấm dồn dập)", () => {
  for (const lv of ["low", "medium", "high"]) {
    globalThis.localStorage = { getItem: () => lv, setItem() {} };
    Q.lockQuality();
    assert.equal(Q.quality(), lv);
    const pool = new W.ShardPool(220);
    let s = 1;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 300; i++) {
      pool.shatter(0, 0, 100, 60, 0.5, 0.5, "#8cf", 1, 1000, i, rng);
      pool.chips(50, 30, "#8cf", -1, 1000, i, rng);
    }
    assert.ok(pool.active <= Q.QUALITY_SPEC[lv].maxParticles, `${lv}: ${pool.active}`);
    pool.clear();
    assert.equal(pool.active, 0, "clear() giải phóng toàn bộ (không rò rỉ giữa các ván)");
  }
  delete globalThis.localStorage;
});

test("RC2-03: mức đồ hoạ khoá khi bắt đầu ván; giá trị lưu sai → về Auto (không crash)", () => {
  globalThis.localStorage = { getItem: () => "ultra<script>", setItem() {} };
  assert.equal(Q.qualityPref(), "auto");
  const q = Q.lockQuality();
  assert.ok(["low", "medium", "high"].includes(q));
  globalThis.localStorage = { getItem: () => { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(Q.qualityPref(), "auto", "localStorage bị chặn (chế độ riêng tư) vẫn chạy");
  Q.setQualityPref("high");
  delete globalThis.localStorage;
});
