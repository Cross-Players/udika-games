// Phần 53 — hệ thống Combo. Mỗi test ghi mã lỗi COMBO-xx trong Bug Register.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const { ScoreEngine, pointsFor } = require(`${B}/engine/score.js`);
const C = require(`${B}/engine/combo.js`);
const R = require(`${B}/engine/rules.js`);
const { comboKing } = require(`${B}/engine/ranking.js`);
const P = require(`${B}/ui/comboPlacement.js`);

function engine(combo = C.defaultCombo()) {
  const se = new ScoreEngine(5);
  se.reset();
  se.combo = combo;
  se.locked = false;
  return se;
}
let tid = 1;
const hitN = (se, n) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(se.hit(tid++, i % 2 ? "left" : "right", 400, 1));
  return out;
};

test("COMBO-01/03: mỗi cú trúng +1 combo, đúng một lần; cùng chú hề / cùng cú không tính lại", () => {
  const se = engine();
  hitN(se, 3);
  assert.equal(se.stats.combo, 3);
  const id = tid++;
  assert.ok(se.hit(id, "left", 400, 1) > 0);
  assert.equal(se.hit(id, "right", 400, 1), 0, "tay kia đấm cùng chú hề → 0");
  assert.equal(se.stats.combo, 4);
  assert.equal(se.registerPunch(77), true);
  assert.equal(se.registerPunch(77), false, "cùng một cú đấm không xử lý hai lần");
});

test("COMBO-02: đấm trượt khi có chú hề → mất combo; vung tay khi chưa có chú nào → không mất", () => {
  const se = engine();
  hitN(se, 4);
  assert.equal(se.whiff(false), false);
  assert.equal(se.stats.combo, 4);
  assert.equal(se.whiff(true), true);
  assert.equal(se.stats.combo, 0);
  assert.equal(se.stats.whiffs, 2);
});

test("COMBO-04/05: hai tay trúng hai chú hề = +2; cùng một chú = +1", () => {
  const se = engine();
  se.hit(tid++, "left", 300, 1);
  se.hit(tid++, "right", 300, 1);
  assert.equal(se.stats.combo, 2);
  const same = tid++;
  se.hit(same, "left", 300, 1);
  se.hit(same, "right", 300, 1);
  assert.equal(se.stats.combo, 3);
});

test("COMBO-06: cú thứ 10 = điểm cú đấm + 50 thưởng", () => {
  const se = engine();
  hitN(se, 9);
  const before = se.stats.score;
  const pts = se.hit(tid++, "left", 400, 1);
  assert.equal(pts, pointsFor(10) + 50);
  assert.equal(se.stats.score - before, pts);
  assert.equal(se.last.comboBonus, 50);
  assert.equal(se.last.milestones.at(-1).tier.at, 10);
});

test("COMBO-07: mỗi mốc chỉ thưởng một lần trong một chuỗi", () => {
  const se = engine();
  hitN(se, 30);
  assert.equal(se.stats.comboBonus, 50 + 75 + 100 + 200);
  for (const at of [5, 8, 10, 15, 20, 30]) assert.equal(se.stats.comboMilestones[String(at)], 1);
  hitN(se, 20); // combo 31..50 — không nhận lại
  assert.equal(se.stats.comboBonus, 425);
});

test("COMBO-08: không bỏ sót mốc khi hai tay cùng ghi điểm (9 → 11)", () => {
  const se = engine();
  hitN(se, 9);
  se.hit(tid++, "left", 300, 1);
  se.hit(tid++, "right", 300, 1);
  assert.equal(se.stats.combo, 11);
  assert.equal(se.stats.comboMilestones["10"], 1);
  assert.equal(se.stats.comboBonus, 50);
});

test("COMBO-08b: cấu hình lệch (mốc ≤ combo hiện tại chưa nhận) vẫn nhận đủ, mốc cao nhất báo sau cùng", () => {
  const se = engine();
  hitN(se, 12);
  // đổi luật giữa chừng chỉ để kiểm tra vòng lặp; Game không bao giờ đổi giữa ván
  se.combo = C.normalizeCombo({ tiers: [{ at: 11, bonus: 1 }, { at: 13, bonus: 2 }] });
  se.hit(tid++, "left", 300, 1);
  assert.deepEqual(se.last.milestones.map((m) => m.tier.at), [11, 13]);
});

test("COMBO-09: mất combo không làm mất điểm; chuỗi mới nhận lại thưởng", () => {
  const se = engine();
  hitN(se, 10);
  const score = se.stats.score;
  se.targetMissed();
  assert.equal(se.stats.combo, 0);
  assert.equal(se.stats.score, score);
  assert.equal(se.stats.maxCombo, 10);
  hitN(se, 10);
  assert.equal(se.stats.comboMilestones["10"], 2);
  assert.equal(se.stats.comboBonus, 100);
  assert.equal(se.stats.comboBreaks, 1);
});

test("COMBO-10/11/12: lên cấp, khoá do mất camera / tạm dừng, chú hề bị huỷ → không mất combo", () => {
  const se = engine();
  hitN(se, 6);
  se.hit(tid++, "left", 300, 3); // cấp khác
  assert.equal(se.stats.combo, 7);
  se.locked = true; // khôi phục camera / tạm dừng / mất mạng
  assert.equal(se.whiff(true), false);
  assert.equal(se.targetMissed(), false);
  se.targetCancelled();
  se.locked = false;
  assert.equal(se.stats.combo, 7);
  se.hit(tid++, "left", 300, 3);
  assert.equal(se.stats.combo, 8);
});

test("COMBO-13: ván mới không giữ combo / mốc của người trước", () => {
  const se = engine();
  hitN(se, 12);
  se.reset();
  se.locked = false;
  assert.equal(se.stats.combo, 0);
  assert.equal(se.stats.comboBonus, 0);
  assert.deepEqual(se.stats.comboMilestones, {});
  hitN(se, 10);
  assert.equal(se.stats.comboBonus, 50, "mốc 10 nhận lại được ở ván mới");
});

test("COMBO-17/18: tổng điểm = cơ bản + PERFECT + thưởng combo, ở mọi thời điểm", () => {
  const se = engine();
  for (let i = 0; i < 40; i++) {
    se.hit(tid++, "left", 300, 2, i % 3 === 0 ? 5 : 0);
    const s = se.stats;
    assert.equal(s.score, s.baseScore + s.perfectBonus + s.comboBonus);
    if (i === 17) se.whiff(true);
  }
});

test("COMBO-19: hết giờ (khoá) → không cộng điểm / thưởng", () => {
  const se = engine();
  hitN(se, 9);
  se.locked = true;
  assert.equal(se.hit(tid++, "left", 300, 1), 0);
  assert.equal(se.stats.comboBonus, 0);
  assert.equal(se.stats.combo, 9);
});

test("quy tắc mất combo: chỉ trượt / chỉ bỏ lỡ / theo thời gian", () => {
  let se = engine(C.normalizeCombo({ reset: "whiff" }));
  hitN(se, 3);
  se.targetMissed();
  assert.equal(se.stats.combo, 3);
  se.whiff(true);
  assert.equal(se.stats.combo, 0);

  se = engine(C.normalizeCombo({ reset: "miss" }));
  hitN(se, 3);
  se.whiff(true);
  assert.equal(se.stats.combo, 3);
  se.targetMissed();
  assert.equal(se.stats.combo, 0);

  se = engine(C.normalizeCombo({ reset: "timeout", timeoutS: 2 }));
  se.tick(1000);
  hitN(se, 3);
  se.whiff(true);
  se.targetMissed();
  assert.equal(se.stats.combo, 3, "timeout: trượt / bỏ lỡ không làm mất");
  assert.equal(se.tick(2900), false);
  assert.equal(se.tick(3100), true);
  assert.equal(se.stats.combo, 0);
});

test("giới hạn thưởng: mỗi mốc tối đa N lần, tổng thưởng tối đa", () => {
  let se = engine(C.normalizeCombo({ maxAwardsPerTier: 1 }));
  hitN(se, 10);
  se.targetMissed();
  hitN(se, 10);
  assert.equal(se.stats.comboBonus, 50, "lần hai không thưởng");
  assert.equal(se.stats.comboMilestones["10"], 2, "nhưng vẫn ghi nhận đạt mốc");

  se = engine(C.normalizeCombo({ maxBonusTotal: 120 }));
  hitN(se, 20); // 50 + 75 + 100 → kẹp 120
  assert.equal(se.stats.comboBonus, 120);
  assert.equal(se.stats.score, se.stats.baseScore + se.stats.comboBonus);
});

test("tắt hệ thống combo: không mốc, không thưởng, vẫn đếm chuỗi", () => {
  const se = engine(C.normalizeCombo({ enabled: false }));
  hitN(se, 12);
  assert.equal(se.stats.combo, 12);
  assert.equal(se.stats.comboBonus, 0);
  assert.equal(se.last.milestones.length, 0);
});

test("COMBO-20: cấu hình combo nằm trong thể lệ từng sự kiện, sửa sự kiện này không đụng sự kiện khác", () => {
  const a = R.normalizeRules({});
  const b = R.normalizeRules(JSON.parse(JSON.stringify(a)));
  a.combo.tiers[2].bonus = 999;
  assert.equal(b.combo.tiers[2].bonus, 50);
  assert.equal(R.normalizeRules({ combo: { tiers: [{ at: 4, bonus: 7 }] } }).combo.tiers.length, 1);
  assert.equal(R.normalizeRules({}).combo.tiers.length, 6, "sự kiện cũ (chưa có combo) → mặc định");
});

test("COMBO-21: chữ ký thể lệ đổi khi luật đổi (để phát hiện đổi luật giữa giải)", () => {
  const a = C.defaultCombo();
  const b = C.normalizeCombo({ ...a, tiers: a.tiers.map((t) => ({ ...t, bonus: t.at === 10 ? 60 : t.bonus })) });
  assert.equal(C.comboSignature(a), C.comboSignature(C.defaultCombo()));
  assert.notEqual(C.comboSignature(a), C.comboSignature(b));
  assert.equal(C.comboSignature(a), C.comboSignature({ ...a, displayMs: 1800, language: "en" }), "đổi giao diện/giọng không đổi luật");
});

test("cấu hình combo: dữ liệu hỏng được làm sạch, mốc trùng bị bỏ, sắp xếp tăng dần", () => {
  const c = C.normalizeCombo({ tiers: [{ at: 20 }, { at: 5, title: "<b>x</b>" }, { at: 5 }, { at: 1 }, null, { at: "abc" }], displayMs: 50, reset: "x" });
  assert.deepEqual(c.tiers.map((t) => t.at), [5, 20]);
  assert.equal(c.tiers[0].title, "<b>x</b>", "giữ nguyên chữ — luôn gán bằng textContent, không chèn HTML");
  assert.equal(c.displayMs, 600);
  assert.equal(c.reset, "either");
  const d = C.defaultCombo();
  assert.deepEqual(d.tiers.map((t) => [t.at, t.bonus]), [[5, 0], [8, 0], [10, 50], [15, 75], [20, 100], [30, 200]]);
});

test("COMBO-22: Vua Combo đúng người — chuỗi dài nhất, rồi điểm cao hơn, rồi người đạt trước", () => {
  const mk = (id, maxCombo, score, finishedAt) => ({ id, score, finishedAt, stats: { maxCombo, targetsHit: 1, punches: 1, duplicates: 0 } });
  assert.equal(comboKing([mk("a", 12, 500, 1), mk("b", 15, 300, 2), mk("c", 15, 300, 1)]).id, "c");
  assert.equal(comboKing([mk("a", 15, 900, 5), mk("b", 15, 300, 1)]).id, "a");
  assert.equal(comboKing([mk("a", 1, 900, 5)]), null);
  assert.equal(comboKing([]), null);
});

test("COMBO-14: thông báo combo đặt ở chỗ không che điểm / hộp nếu còn chỗ trống", () => {
  // laptop 1280×720: điểm giữa 485..794 × 267..452, hộp + vùng bật 270..665
  const score = { x: 485, y: 267, w: 309, h: 185 };
  const obstacles = [0, 1, 2, 3, 4].map((i) => ({ x: 45 + i * 247, y: 300, w: 200, h: 365 }));
  const spot = P.pickComboSpot({ w: 420, h: 150 }, 1280, 720, 65, score, obstacles);
  const r = { x: spot.x - 210, y: spot.y - 75, w: 420, h: 150 };
  assert.equal(P.overlap(r, score), 0, "không đè điểm");
  assert.ok(r.y >= 65, "không đè thanh HUD / đồng hồ");
  assert.ok(spot.y < score.y, "ưu tiên phía trên điểm");

  // điện thoại dọc: điểm ở khe giữa hai hàng, chỗ trống duy nhất là dải dưới cùng
  const ps = { x: 111, y: 450, w: 167, h: 100 };
  const pob = [{ x: 15, y: 180, w: 360, h: 245 }, { x: 70, y: 470, w: 250, h: 210 }];
  const s2 = P.pickComboSpot({ w: 300, h: 120 }, 390, 844, 140, ps, pob);
  const r2 = { x: s2.x - 150, y: s2.y - 60, w: 300, h: 120 };
  assert.equal(P.overlap(r2, ps), 0);
  for (const o of pob) assert.equal(P.overlap(r2, o), 0, "không che hộp / chú hề");
});
