// 6 chế độ + Reward / Power-up + thử thách. Kiểm LUẬT (không vẽ). Toạ độ cú đấm lấy từ chính hitbox của chế độ.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const S = require(`${B}/challenge/schema.js`);
const R = require(`${B}/modes/rewards.js`);
const REG = require(`${B}/modes/registry.js`);
const { emptyModeStats } = require(`${B}/engine/score.js`);
const { createRng } = require(`${B}/engine/rng.js`);
const { rankBy } = require(`${B}/engine/ranking.js`);

const AREA = { x: 40, y: 200, w: 1200, h: 520 };
function start(mode, mut = (c) => c) {
  const c = mut(S.validateChallenge(S.newChallenge(mode)).value);
  const m = REG.createMode(mode);
  m.start({ w: 1280, h: 760, rng: createRng(7), challenge: c, images: new Map(), area: AREA }, 1000);
  return { m, c };
}
const probe = (x, y, t = 0) => ({ x, y, pad: 0, time: t, dir: 1 });

// ---------------------------------------------------------------- thử thách
test("CHALLENGE-01: thử thách mẫu của cả 7 chế độ hợp lệ; GAME_MODES có đúng 7 mã cố định", () => {
  assert.deepEqual(S.GAME_MODES, ["clown", "bag", "rush", "smash", "boss", "hunt", "dodge"]);
  for (const m of S.GAME_MODES) {
    const v = S.validateChallenge(S.newChallenge(m), { forPublish: true });
    assert.equal(v.ok, true, `${m}: ${v.errors.join(",")}`);
    assert.equal(v.value.mode, m);
  }
});

test("CHALLENGE-02: làm sạch dữ liệu: ký tự điều khiển/bidi, chữ quá dài, màu sai, ảnh là URL ngoài, số ngoài khoảng", () => {
  const raw = S.newChallenge("bag");
  raw.title = "ĐẤM‮ BAY\u0000 " + "X".repeat(200);
  raw.targets[0].color = "red; background:url(x)";
  raw.targets[0].image = "https://evil.example/a.png";
  raw.targets[0].hp = -5;
  raw.gameplay.bagCount = 99;
  raw.durationS = 1;
  const v = S.validateChallenge(raw);
  assert.ok(!/[‮\u0000]/.test(v.value.title));
  assert.ok(Array.from(v.value.title).length <= S.LIMITS.title);
  assert.match(v.value.targets[0].color, /^#[0-9a-f]{6}$/);
  assert.equal(v.value.targets[0].image, null);
  assert.equal(v.value.targets[0].hp, 1);
  assert.equal(v.value.gameplay.bagCount, 5);
  assert.equal(v.value.durationS, S.LIMITS.durationMin);
  assert.ok(v.warnings.length > 0);
});

test("CHALLENGE-03: thiếu tên thử thách / tên mục tiêu → lỗi chặn lưu; Salary Hunter cần ≥1 vật phẩm thưởng bật", () => {
  const a = S.newChallenge("rush");
  a.title = "  ";
  a.targets[1].label = "";
  const v = S.validateChallenge(a);
  assert.equal(v.ok, false);
  assert.equal(v.errors.length, 2);
  const h = S.newChallenge("hunt");
  h.rewards.items.forEach((i) => (i.enabled = false));
  assert.equal(S.validateChallenge(h).ok, false);
});

test("CHALLENGE-04: điều kiện thắng không hợp với chế độ → về giá trị hợp lệ (Boss chỉ 'hạ Boss')", () => {
  const b = S.newChallenge("boss");
  b.gameplay.winCondition = "hits";
  assert.equal(S.validateChallenge(b).value.gameplay.winCondition, "clear");
});

test("CHALLENGE-05: SNAPSHOT — gán vào sự kiện là bản đóng băng; sửa mẫu sau đó không đổi sự kiện", () => {
  const c = S.validateChallenge(S.newChallenge("smash")).value;
  assert.throws(() => S.assignToSlot(S.defaultEventModes(), c), /XUẤT BẢN/);
  c.status = "published";
  c.version = 3;
  const slots = S.assignToSlot(S.defaultEventModes(), c);
  c.title = "ĐÃ SỬA SAU KHI GÁN";
  c.targets[0].label = "khác";
  const slot = slots.find((s) => s.mode === "smash");
  assert.equal(slot.enabled, true);
  assert.equal(slot.version, 3);
  assert.notEqual(slot.snapshot.title, c.title);
  // sự kiện lưu xuống / đọc lên: snapshot vẫn đúng
  const back = S.normalizeEventModes(JSON.parse(JSON.stringify(slots)));
  assert.equal(back.find((s) => s.mode === "smash").snapshot.targets[0].label, "Tư duy cũ");
});

test("CHALLENGE-06: sự kiện cũ (không có modes) / mặc định cũ 0.6 → mở khoá đủ 6 trò bằng thử thách mẫu; admin tắt thì giữ tắt; snapshot sai chế độ bị loại", () => {
  const all = ["clown", "bag", "rush", "smash", "boss", "hunt", "dodge"];
  assert.deepEqual(S.enabledModes(S.normalizeEventModes(undefined)).map((x) => x.mode), all);
  // danh sách lưu từ 0.6 chưa ai cấu hình (chỉ clown bật) → mở khoá
  const old = S.defaultEventModes();
  assert.deepEqual(S.enabledModes(S.normalizeEventModes(old)).map((x) => x.mode), all);
  // quản trị viên đã cấu hình (bật boss, tắt bag) → tôn trọng lựa chọn
  const chosen = S.normalizeEventModes([{ mode: "clown", enabled: true }, { mode: "boss", enabled: true }, { mode: "bag", enabled: false }]);
  assert.equal(chosen.find((x) => x.mode === "bag").enabled, false);
  assert.equal(chosen.find((x) => x.mode === "boss").enabled, true);
  // snapshot sai chế độ bị loại → trò Boss vẫn chạy bản mẫu Boss, không nhận dữ liệu của Bag
  const wrong = S.normalizeEventModes([{ mode: "boss", enabled: true, snapshot: S.newChallenge("bag") }]);
  assert.equal(wrong.find((x) => x.mode === "boss").snapshot.mode, "boss");
});

test("HP-01: số cú = ⌈HP / (sát thương × hệ số)⌉ — bảng của yêu cầu", () => {
  assert.deepEqual([1, 2, 3, 4].map((k) => S.punchesToBreak(1000, 100, k)), [10, 5, 4, 3]);
  assert.deepEqual([1, 2, 3, 4].map((k) => S.punchesToBreak(2000, 100, k)), [20, 10, 7, 5]);
});

// ---------------------------------------------------------------- Smash Breaker
function smashOne(hp, damage) {
  const { m } = start("smash", (c) => {
    c.targets = [Object.assign(S.newTarget("smash", "Khối", 0, "k1"), { hp })];
    c.gameplay.columns = 2;
    c.gameplay.rows = 1;
    return c;
  });
  const b = m.blocks[0];
  // kiểm công thức HP cơ bản → ép khối THƯỜNG (khối đá / thép ngẫu nhiên có HP ×2,5 / ×5 — xem SMASH-04)
  b.tier = 0;
  b.hp = b.maxHp = hp;
  const cx = b.rect.x + b.rect.w / 2, cy = b.rect.y + b.rect.h / 2;
  let n = 0;
  for (;;) {
    n++;
    const o = m.punch(probe(cx, cy, 1000 + n), 1000 + n, damage, 0);
    assert.equal(o.kind, "hit");
    if (o.broke) break;
    assert.ok(n < 100);
  }
  return { n, block: b, m };
}

test("SMASH-01: khối 1.000 HP: x1=10 cú, x2=5, x3=4, x4=3; 2.000 HP: 20/10/7/5 — chỉ vỡ khi HP thực tế ≤ 0", () => {
  assert.deepEqual([100, 200, 300, 400].map((d) => smashOne(1000, d).n), [10, 5, 4, 3]);
  assert.deepEqual([100, 200, 300, 400].map((d) => smashOne(2000, d).n), [20, 10, 7, 5]);
  const { block, m } = smashOne(1000, 300);
  assert.equal(block.alive, false);
  // đấm vào chỗ khối đã vỡ → trượt, không tính thêm
  const cx = block.rect.x + block.rect.w / 2, cy = block.rect.y + block.rect.h / 2;
  assert.notEqual(m.punch(probe(cx, cy), 2000, 300, 0).kind, "hit");
});

test("SMASH-04: có khối CỨNG lâu vỡ — đá ×2,5 HP, thép ×5 HP; lớp sau nhiều khối cứng hơn; khối vàng luôn thường", () => {
  const { m } = start("smash", (c) => {
    c.targets = [Object.assign(S.newTarget("smash", "A", 0, "a"), { hp: 300 }), Object.assign(S.newTarget("smash", "V", 1, "v"), { hp: 300, special: true })];
    c.gameplay.columns = 5;
    c.gameplay.rows = 4;
    c.gameplay.ramp = 0.5;
    return c;
  });
  const tiers = { 0: 0, 1: 0, 2: 0 };
  for (let layer = 0; layer < 5; layer++) {
    m.layer = layer;
    m.buildWall(1000);
    for (const b of m.blocks) {
      tiers[b.tier]++;
      if (b.target.special) assert.equal(b.tier, 0);
      const base = Math.round(300 * (1 + layer * 0.2 * (0.5 - 0.5)));
      assert.equal(b.maxHp, Math.round(base * [1, 2.5, 5][b.tier]));
    }
  }
  assert.ok(tiers[1] > 0 && tiers[2] > 0, JSON.stringify(tiers));
});

test("SMASH-03: phá hết các lớp tường → THẮNG (điều kiện 'clear')", () => {
  const { m } = start("smash", (c) => {
    c.targets = [Object.assign(S.newTarget("smash", "A", 0, "a"), { hp: 100 })];
    c.gameplay.columns = 2;
    c.gameplay.rows = 1;
    c.gameplay.layers = 2;
    c.gameplay.winCondition = "clear";
    return c;
  });
  let t = 1000;
  for (let layer = 0; layer < 2; layer++) {
    // lớp sau bền hơn (tăng độ khó theo lớp) → sát thương đủ lớn để phá một cú
    for (const b of m.blocks) m.punch(probe(b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2, t), t, 1000, 0);
    assert.equal(m.update((t += 16), 0, 60000, 1).won, layer === 1);
    for (let k = 0; k < 60; k++) m.update((t += 16), 0, 60000, 1);
  }
});

test("SMASH-02: đấm ngoài khối = trượt", () => {
  const { m } = start("smash");
  assert.equal(m.punch(probe(5, 5), 1100, 100, 0).kind, "whiff");
});

// ---------------------------------------------------------------- Target Rush
test("RUSH-01: chỉ ô ĐANG SÁNG được tính; đấm ô tắt = SAI; ô hết giờ = bỏ lỡ; ô vừa trúng không tính lần 2", () => {
  const { m, c } = start("rush");
  let t = 1000;
  for (; t < 3000 && !m.pads.some((p) => p.state === "on"); t += 16) m.update(t, 0, 30000, 1);
  const on = m.pads.find((p) => p.state === "on");
  const off = m.pads.find((p) => p.state === "off");
  assert.ok(on && off);
  assert.equal(m.punch(probe(off.x, off.y, t), t, 100, 0).kind, "wrong");
  const hit = m.punch(probe(on.x, on.y, t), t, 100, 0);
  assert.equal(hit.kind, "hit");
  assert.equal(m.punch(probe(on.x, on.y, t + 5), t + 5, 100, 0).kind, "wrong");
  // một ô sáng rồi hết giờ → missed
  let missed = 0;
  for (let k = 0; k < 400; k++) missed += m.update((t += 16), 0, 30000, 1).missed;
  assert.ok(missed > 0);
  assert.ok(c.gameplay.lifeMs > 0);
});

test("RUSH-02: cú đấm xảy ra TRƯỚC lúc ô sáng (khung hình cũ) không được tính", () => {
  const { m } = start("rush");
  let t = 1000;
  for (; !m.pads.some((p) => p.state === "on"); t += 16) m.update(t, 0, 30000, 1);
  const on = m.pads.find((p) => p.state === "on");
  assert.notEqual(m.punch(probe(on.x, on.y, on.onAt - 50), t, 100, 0).kind, "hit");
});

// ---------------------------------------------------------------- Boxing Bag
test("BAG-01: bao 800 HP, sát thương 100 → 8 cú thì bay đi; lúc bay không đấm được; bao mới (thông điệp mới) trở lại", () => {
  const { m } = start("bag", (c) => ((c.gameplay.bagCount = 1), c));
  let t = 1000;
  for (; m.bags[0].state !== "ready"; t += 16) m.update(t, 0, 30000, 1);
  const first = m.bags[0].target.label;
  let n = 0, broke = false;
  while (!broke) {
    const ctr = m.center(m.bags[0], t);
    const o = m.punch(probe(ctr.x, ctr.y, t), t, 100, 0);
    assert.equal(o.kind, "hit");
    broke = o.broke;
    n++;
    t += 50;
  }
  assert.equal(n, 8);
  const ctr = m.center(m.bags[0], t);
  assert.equal(m.punch(probe(ctr.x, ctr.y, t), t, 100, 0).kind, "whiff");
  for (let k = 0; k < 120; k++) m.update((t += 16), 0, 30000, 1);
  assert.equal(m.bags[0].state, "ready");
  assert.notEqual(m.bags[0].target.label, first); // danh sách xáo trộn, lần lượt hết mới lặp
});

test("BAG-02: điều kiện thắng 'đủ N cú'", () => {
  const { m } = start("bag", (c) => ((c.gameplay.winCondition = "hits"), (c.gameplay.targetHits = 5), (c.gameplay.bagCount = 1), c));
  let t = 1000;
  for (; m.bags[0].state !== "ready"; t += 16) m.update(t, 0, 30000, 1);
  for (let i = 0; i < 5; i++) {
    const ctr = m.center(m.bags[0], t);
    m.punch(probe(ctr.x, ctr.y, t), t, 1, 0);
  }
  assert.equal(m.update(t + 16, 0, 30000, 1).won, true);
});

// ---------------------------------------------------------------- Boss Fight
test("BOSS-01: đấm thân Boss khi không có điểm yếu mở = CHẶN; điểm yếu mở = trúng; hạ đủ giai đoạn = thắng", () => {
  const { m, c } = start("boss", (c) => {
    c.targets = [Object.assign(S.newTarget("boss", "Deadline", 0, "b1"), { hp: 300 }), Object.assign(S.newTarget("boss", "Áp lực", 1, "b2"), { hp: 200 })];
    return c;
  });
  assert.equal(m.punch(probe(m.cx, m.cy, 1000), 1000, 100, 0).kind, "blocked");
  let t = 1000, hits = 0, final = false;
  while (!final && t < 60000) {
    m.update((t += 16), 0, 60000, 1);
    const w = m.weak.find((x) => x.open);
    if (!w) continue;
    const s = m.spot(w, t);
    const o = m.punch(probe(s.x, s.y, t), t, 100, 0);
    assert.equal(o.kind, "hit");
    hits++;
    final = !!o.final;
  }
  assert.equal(hits, 5); // 300/100 + 200/100
  assert.equal(m.defeated, true);
  assert.equal(m.update(t + 1000, 0, 60000, 1).won, true);
  assert.equal(c.targets.length, 2);
});

test("BOSS-02: SUPER COMBO nhân sát thương khi combo đạt ngưỡng", () => {
  const { m } = start("boss", (c) => ((c.gameplay.superComboAt = 3), (c.gameplay.superMultiplier = 2), (c.targets = [Object.assign(S.newTarget("boss", "X", 0, "b"), { hp: 10000 })]), c));
  let t = 1000, o;
  while (!o) {
    m.update((t += 16), 0, 60000, 1);
    const w = m.weak.find((x) => x.open);
    if (w) {
      const s = m.spot(w, t);
      o = m.punch(probe(s.x, s.y, t), t, 100, 2);
    }
  }
  assert.equal(o.superCombo, true);
  assert.equal(o.damage, 200);
});

// ---------------------------------------------------------------- Reward / Power-up
function rs(mut = (r) => r, seed = 1) {
  const r = S.validateChallenge(S.newChallenge("smash")).value.rewards;
  const st = emptyModeStats("smash");
  const sys = new R.RewardSystem(mut(r), createRng(seed), st);
  sys.area = AREA;
  return { sys, st };
}
const item = (sys, id) => sys.cfg.items.find((i) => i.id === id);

test("REWARD-01: vật phẩm chỉ thu thập MỘT lần; hết hạn thì không thu được; đấm trượt không cộng", () => {
  const { sys, st } = rs();
  const it = sys.spawn(item(sys, "salary_bag"), 0);
  assert.equal(sys.hitTest(probe(5, 5), 10), null);
  assert.equal(sys.hitTest(probe(it.x, it.y), 10), it);
  assert.equal(sys.collect(it, 10, 10).value, 100000);
  assert.equal(sys.collect(it, 11, 11), null);
  assert.equal(sys.hitTest(probe(it.x, it.y), 12), null);
  assert.equal(st.rewardTotal, 100000);
  assert.equal(st.salaryTotal, 100000);
  assert.equal(st.itemsCollected, 1);
  const it2 = sys.spawn(item(sys, "coin_gold"), 100);
  sys.update(100 + it2.def.lifeMs + 1, 0.5);
  assert.equal(it2.state, "expired");
  assert.equal(sys.collect(it2, 200000, 0), null);
  assert.equal(st.itemsExpired, 1);
  assert.equal(st.rewardTotal, 100000);
});

test("POWER-01: POWER x2/x3/x4 nhân SÁT THƯƠNG và ĐIỂM; không nhân giá trị thưởng; hết thời hạn về x1", () => {
  for (const [id, k] of [["power_x2", 2], ["power_x3", 3], ["power_x4", 4]]) {
    const { sys, st } = rs((r) => ((r.power.mode = "time"), (r.power.seconds = 5), r));
    const p = sys.spawn(item(sys, id), 0);
    sys.collect(p, 0, 0);
    assert.deepEqual(sys.punchMultipliers(1000), { damage: k, score: k });
    const coin = sys.spawn(item(sys, "coin_gold"), 1000);
    assert.equal(sys.collect(coin, 1000, 1000).value, 50000); // thưởng KHÔNG bị nhân bởi POWER
    sys.update(5001, 0.5);
    assert.deepEqual(sys.punchMultipliers(5001), { damage: 1, score: 1 });
    assert.equal(st.powerUps, 1);
  }
});

test("POWER-02: không cộng dồn mặc định: x2 rồi x3 → x3; x3 rồi x2 → giữ x3 + làm mới hạn; bật stack mới nhân (x2·x3=x6)", () => {
  const { sys } = rs();
  sys.collect(sys.spawn(item(sys, "power_x2"), 0), 0, 0);
  sys.collect(sys.spawn(item(sys, "power_x3"), 100), 100, 100);
  assert.equal(sys.damage.mult, 3);
  sys.collect(sys.spawn(item(sys, "power_x2"), 4000), 4000, 4000);
  assert.equal(sys.damage.mult, 3);
  assert.equal(sys.damage.until, 9000);
  const s2 = rs((r) => ((r.power.stack = true), r)).sys;
  s2.collect(s2.spawn(item(s2, "power_x2"), 0), 0, 0);
  s2.collect(s2.spawn(item(s2, "power_x3"), 0), 0, 0);
  assert.equal(s2.damage.mult, 6);
});

test("POWER-03: hiệu lực theo SỐ CÚ: 3 cú trúng tiếp theo được x2 rồi về x1", () => {
  const { sys } = rs((r) => ((r.power.mode = "punches"), (r.power.punches = 3), r));
  sys.collect(sys.spawn(item(sys, "power_x2"), 0), 0, 0);
  const got = [1, 2, 3, 4].map(() => sys.punchMultipliers(10).damage);
  assert.deepEqual(got, [2, 2, 2, 1]);
});

test("ENERGY-01: năng lượng đầy → SUPER PUNCH (hệ số cấu hình), thanh về 0", () => {
  const { sys, st } = rs((r) => ((r.energy.max = 100), (r.energy.multiplier = 4), (r.energy.mode = "punches"), (r.energy.punches = 2), r));
  const e = item(sys, "energy"); // +25
  for (let i = 0; i < 3; i++) assert.equal(sys.collect(sys.spawn(e, i), i, i).energyFull, false);
  const last = sys.collect(sys.spawn(e, 9), 9, 9);
  assert.equal(last.energyFull, true);
  assert.equal(last.activated, "super");
  assert.equal(sys.energy, 0);
  assert.equal(st.superPunches, 1);
  assert.deepEqual([1, 2, 3].map(() => sys.punchMultipliers(20).damage), [4, 4, 1]);
});

test("GOLD-01: GOLD x2 chỉ nhân GIÁ TRỊ THƯỞNG (không đổi sát thương / điểm) — ba hệ số tách riêng", () => {
  const { sys, st } = rs((r) => {
    r.items.find((i) => i.id === "gold_x2").enabled = true;
    r.gold.mode = "punches";
    r.gold.punches = 1;
    return r;
  });
  sys.collect(sys.spawn(item(sys, "gold_x2"), 0), 0, 0);
  assert.deepEqual(sys.punchMultipliers(1), { damage: 1, score: 1 });
  assert.equal(sys.collect(sys.spawn(item(sys, "coin_gold"), 1), 1, 1).value, 100000);
  assert.equal(sys.collect(sys.spawn(item(sys, "coin_gold"), 2), 2, 2).value, 50000);
  assert.equal(st.rewardTotal, 150000);
});

test("REWARD-02: tổng thưởng bị kẹp trong giới hạn, không âm", () => {
  const { sys, st } = rs((r) => ((r.maxTotal = 120000), r));
  sys.collect(sys.spawn(item(sys, "salary_bag"), 0), 0, 0);
  sys.collect(sys.spawn(item(sys, "salary_bag"), 0), 0, 0);
  assert.equal(st.rewardTotal, 120000);
});

test("DROP-01: rơi thưởng theo tỉ lệ cấu hình; thưởng rơi ra KHÔNG tự cộng (phải đấm nhặt)", () => {
  const { sys, st } = rs((r) => ((r.drops.chanceNormal = 100), (r.drops.maxPerBreak = 1), r));
  const drops = sys.drop(600, 300, false, 0, 0.5);
  assert.equal(drops.length, 1);
  assert.equal(st.rewardTotal, 0);
  const none = rs((r) => ((r.drops.chanceNormal = 0), r)).sys.drop(600, 300, false, 0, 0.5);
  assert.equal(none.length, 0);
  const off = rs((r) => ((r.drops.enabled = false), r)).sys.drop(600, 300, true, 0, 0.5);
  assert.equal(off.length, 0);
});

test("HUNT-01: Jackpot chỉ xuất hiện từ % thời gian cấu hình (giai đoạn cuối) và tối đa 1 lần / lượt", () => {
  const h = S.validateChallenge(S.newChallenge("hunt")).value;
  const only = h.rewards;
  only.items.forEach((i) => (i.weight = i.id === "jackpot" ? 1 : 0));
  const sys = new R.RewardSystem(only, createRng(3), emptyModeStats("hunt"));
  sys.area = AREA;
  assert.equal(sys.pick(0.5), null);
  assert.equal(sys.pick(0.75).id, "jackpot");
  sys.spawn(sys.pick(0.75), 0);
  assert.equal(sys.pick(0.9), null);
});

test("HUNT-02: Salary Hunter mặc định KHÔNG bật POWER/ENERGY (không bắt buộc Power-up); chế độ phá không bật GOLD", () => {
  const h = S.newChallenge("hunt").rewards.items;
  assert.ok(h.filter((i) => i.kind === "power" || i.kind === "energy").every((i) => !i.enabled));
  const s = S.newChallenge("smash").rewards.items;
  assert.ok(s.filter((i) => i.kind === "gold").every((i) => !i.enabled));
});

// ---------------------------------------------------------------- Xếp hạng
test("RANK-01: Thợ săn lương thưởng: thưởng → nhiều vật phẩm hơn → xong sớm hơn; Võ sĩ mạnh nhất xếp theo điểm — HAI bảng độc lập", () => {
  const mk = (id, score, reward, items, finishedAt) => ({ id, score, finishedAt, stats: { score, targetsHit: 0, punches: 1, duplicates: 0, ext: { rewardTotal: reward, itemsCollected: items } } });
  const plays = [mk("A", 900, 100000, 5, 3), mk("B", 300, 500000, 9, 5), mk("C", 300, 500000, 12, 9), mk("D", 300, 500000, 12, 7)];
  assert.deepEqual(rankBy(plays, "reward").map((x) => x.play.id), ["D", "C", "B", "A"]);
  assert.deepEqual(rankBy(plays, "score").map((x) => x.play.id).slice(0, 1), ["A"]);
  assert.deepEqual(rankBy(plays, "items").map((x) => x.play.id), ["D", "C", "B", "A"]);
});

// ---------------------------------------------------------------- NÉ ĐÒN (chế độ 7)
function dodgeRun(moveAway, withHead = true) {
  const { m } = start("dodge", (c) => ((c.gameplay.comboChance = 0), c));
  let head = withHead ? { x: 640, y: 300 } : null;
  const evs = [];
  let t = 1000;
  m.track(head ? { kind: "pointer", head } : { kind: "pointer", head: null }, t);
  m.test("left", t);
  if (!withHead) m.head = null;
  for (let i = 0; i < 80; i++) {
    t += 16;
    // né: rời đầu đi xa trong lúc găng đang báo trước
    if (moveAway && t > 1200 && head) head = { x: 640 + 400, y: 300 };
    m.track(head ? { kind: "pointer", head } : { kind: "pointer", head: null }, t);
    const tick = m.update(t, t - 1000, 60000, 1);
    evs.push(...(tick.events || []));
  }
  return evs;
}
test("DODGE-01: đứng yên → TRÚNG (mất combo); rời đi trong lúc găng báo trước → NÉ ĐƯỢC (+điểm); không thấy mặt → không chấm", () => {
  assert.deepEqual(dodgeRun(false).map((e) => e.kind), ["hurt"]);
  assert.deepEqual(dodgeRun(true).map((e) => e.kind), ["dodge"]);
  assert.deepEqual(dodgeRun(false, false).map((e) => e.kind), []);
});

test("DODGE-02: mặt sưng & bầm tím — mặc định bật, tích luỹ theo số cú trúng từng bên, reset khi ván mới", () => {
  const { m, c } = start("dodge", (c) => ((c.gameplay.comboChance = 0), c));
  assert.equal(c.gameplay.faceSwell, true);
  assert.equal(S.validateChallenge({ ...S.newChallenge("dodge"), gameplay: { ...S.newChallenge("dodge").gameplay, faceSwell: false } }).value.gameplay.faceSwell, false);
  const FD = require(`${B}/modes/faceDamage.js`).FaceDamage;
  const f = new FD();
  assert.equal(f.swell(), 0);
  f.hit(-1, 0);
  const s1 = f.swell();
  f.hit(-1, 10);
  f.hit(1, 20);
  assert.ok(f.swell() > s1 && f.swell() <= 1);
  assert.deepEqual([f.L, f.R, f.total], [2, 1, 3]);
  for (let i = 0; i < 30; i++) f.hit(1, 30 + i);
  assert.equal(f.swell(), 1);
  f.reset();
  assert.equal(f.total, 0);
  // trong ván: đứng yên bị trúng → bộ đếm sưng tăng
  let t = 1000;
  const head = { x: 640, y: 300 };
  m.track({ kind: "pointer", head }, t);
  m.test("left", t);
  for (let i = 0; i < 80; i++) {
    t += 16;
    m.track({ kind: "pointer", head }, t);
    m.update(t, t - 1000, 60000, 1);
  }
  assert.equal(m.face.L, 1);
  m.start({ w: 1280, h: 760, rng: createRng(7), challenge: c, images: new Map(), area: AREA }, t);
  assert.equal(m.face.total, 0);
});
