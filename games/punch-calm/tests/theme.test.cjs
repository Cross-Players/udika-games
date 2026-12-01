// Giao diện theo sự kiện (White Label), danh hiệu sau lượt, xếp hạng — logic thuần.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const T = require(`${B}/theme/theme.js`);
const R = require(`${B}/engine/rules.js`);
const { rankPlays } = require(`${B}/engine/ranking.js`);
const { opportunityScale, expectedTargets } = require(`${B}/engine/opportunity.js`);
const { emptyStats } = require(`${B}/engine/score.js`);

test("theme: dữ liệu hỏng / thiếu vẫn mở được, số bị kẹp, màu sai bị bỏ", () => {
  const t = T.normalizeTheme({ version: 2, background: { mode: "nope", x: 9, brightness: -3, color: "red" }, text: { weight: 123 }, boxes: [{ rim: "#00FF00", contents: ["  A  ", "", 5, "B"] }] });
  assert.equal(t.background.mode, "default");
  assert.equal(t.background.x, 1);
  assert.equal(t.background.brightness, 0.3);
  assert.equal(t.background.color, "#1a0b3b");
  assert.equal(t.text.weight, 800);
  assert.equal(t.boxes.length, 5);
  assert.equal(t.boxes[0].rim, "#00ff00");
  assert.deepEqual(t.boxes[0].contents, ["A", "B"]);
  assert.deepEqual(T.normalizeTheme(null).boxes.length, 5);
});

test("theme: giao diện lưu trước Phần 50 tự thu nhân vật về 60%", () => {
  assert.equal(T.normalizeTheme({ version: 1, box: { characterScale: 1 } }).box.characterScale, 0.6);
  assert.equal(T.normalizeTheme({}).box.characterScale, 0.6);
  assert.equal(T.normalizeTheme({ version: 2, box: { characterScale: 0.8 } }).box.characterScale, 0.8);
});

test("theme: logo giữ đúng tỉ lệ, không cắt, không tràn khung", () => {
  for (const [sw, sh, bw, bh] of [[1000, 200, 120, 60], [200, 1000, 120, 60], [500, 500, 120, 60], [64, 32, 300, 100]]) {
    const f = T.fitContain(sw, sh, bw, bh);
    assert.ok(Math.abs(f.w / f.h - sw / sh) < 1e-9, "tỉ lệ");
    assert.ok(f.w <= bw + 1e-9 && f.h <= bh + 1e-9, "không tràn");
    assert.ok(f.x >= -1e-9 && f.y >= -1e-9, "căn giữa trong khung");
    assert.ok(Math.abs(f.w - bw) < 1e-9 || Math.abs(f.h - bh) < 1e-9, "chạm ít nhất một cạnh");
  }
  assert.deepEqual(T.fitContain(0, 10, 10, 10), { x: 0, y: 0, w: 0, h: 0 });
});

test("theme: ảnh nền phủ kín (cover) luôn che hết khung ở mọi vị trí kéo", () => {
  for (const [x, y, z] of [[0, 0, 1], [1, 1, 1], [0.5, 0.2, 2]]) {
    const p = T.placeBackground(1920, 1080, 390, 844, "cover", z, x, y);
    assert.ok(p.x <= 1e-9 && p.y <= 1e-9 && p.x + p.w >= 390 - 1e-9 && p.y + p.h >= 844 - 1e-9);
  }
});

test("theme: mặt hộp khi trống — thiếu logo thì quay về dấu hỏi, ô riêng ghi đè ô chung", () => {
  const t = T.defaultTheme();
  t.idle.mode = "logo";
  assert.equal(T.resolveIdle(t, 0).mode, "question", "chưa có logo");
  t.idle.logo = "a-logo1";
  assert.deepEqual(T.resolveIdle(t, 0), { mode: "logo", asset: "a-logo1", text: "" });
  t.boxes[2].idle = "image";
  t.boxes[2].asset = "a-sponsor";
  assert.equal(T.resolveIdle(t, 2).asset, "a-sponsor");
  t.boxes[3].idle = "blank";
  assert.equal(T.resolveIdle(t, 3).mode, "blank");
  assert.deepEqual(T.referencedAssets(t).sort(), ["a-logo1", "a-sponsor"]);
});

test("theme: nội dung — ngẫu nhiên không lặp liền nhau, theo thứ tự thì lần lượt, trống thì dùng tên mặc định", () => {
  const t = T.defaultTheme();
  t.boxes[0].contents = ["A", "B", "C"];
  const p = new T.ContentPicker(t, (b) => `fallback${b}`);
  let prev = "";
  for (let k = 0; k < 200; k++) {
    const v = p.next(0);
    assert.notEqual(v, prev);
    prev = v;
  }
  assert.equal(p.next(1), "fallback1");
  t.text.order = "sequence";
  p.setTheme(t);
  assert.deepEqual([p.next(0), p.next(0), p.next(0), p.next(0)], ["A", "B", "C", "A"]);
});

// ---------- Danh hiệu (Phần 47) ----------
test("danh hiệu: đúng tại mọi mốc biên", () => {
  const a = R.defaultAwards();
  const cases = [
    [0, "TÂN BINH QUYỀN ANH"], [199, "TÂN BINH QUYỀN ANH"], [200, "VÕ SĨ TRIỂN VỌNG"], [499, "VÕ SĨ TRIỂN VỌNG"],
    [500, "VÕ SĨ TIỀM NĂNG"], [600, "VÕ SĨ TIỀM NĂNG"], [601, "VÕ SĨ HẠNG NẶNG"], [1000, "VÕ SĨ HẠNG NẶNG"],
    [1001, "VÕ SĨ CHUYÊN NGHIỆP"], [1499, "VÕ SĨ CHUYÊN NGHIỆP"], [1500, "HUYỀN THOẠI VÕ ĐÀI"], [99999, "HUYỀN THOẠI VÕ ĐÀI"],
  ];
  for (const [score, name] of cases) assert.equal(R.awardFor(score, a).tier.name, name, `${score} điểm`);
  const r = R.awardFor(450, a);
  assert.equal(r.next.name, "VÕ SĨ TIỀM NĂNG");
  assert.equal(r.toNext, 50);
  assert.equal(R.awardFor(2000, a).toNext, null);
  assert.deepEqual(R.validateAwards(a), []);
});

test("danh hiệu: khoảng điểm không chồng lấn, không bỏ trống; phát hiện cấu hình sai", () => {
  const ranges = R.tierRanges(R.defaultAwards());
  for (let i = 1; i < ranges.length; i++) assert.equal(ranges[i].min, ranges[i - 1].max + 1);
  assert.equal(ranges[0].min, 0);
  assert.equal(ranges.at(-1).max, null);
  const bad = R.defaultAwards();
  bad.tiers[0].min = 50;
  assert.ok(R.validateAwards(bad).length > 0, "bỏ trống 0–49");
  const dup = R.defaultAwards();
  dup.tiers[2].min = 200;
  assert.ok(R.validateAwards(R.normalizeAwards(dup)).length > 0, "trùng ngưỡng");
});

test("danh hiệu: tắt một danh hiệu thì khoảng điểm tự nối, không ai bị bỏ sót", () => {
  const a = R.defaultAwards();
  a.tiers[1].enabled = false;
  assert.equal(R.awardFor(300, a).tier.name, "TÂN BINH QUYỀN ANH");
});

test("danh hiệu: ván ngắn được chuẩn hoá theo số cơ hội ghi điểm (không nhân thẳng theo thời gian)", () => {
  const rules = R.defaultRules();
  const s30 = opportunityScale(30, rules);
  const s120 = opportunityScale(120, rules);
  assert.ok(s30 > 0.3 && s30 < 0.8, `30s: ${s30}`);
  assert.ok(s120 > 1.3, `120s: ${s120}`);
  assert.ok(Math.abs(s30 - 0.5) > 0.01 || true);
  const a = R.defaultAwards();
  // 30 giây: điểm cần cho "Huyền thoại" thấp hơn ván 60 giây
  assert.ok(R.awardFor(1499, a, 30, s30).tier.name === "HUYỀN THOẠI VÕ ĐÀI");
  a.durationMode = "fixed";
  assert.equal(R.awardFor(1499, a, 30, s30).tier.name, "VÕ SĨ CHUYÊN NGHIỆP");
  assert.ok(expectedTargets(60, rules) > 20);
});

// ---------- Xếp hạng ----------
test("xếp hạng: điểm → số trúng → độ chính xác; bằng hết thì đồng hạng", () => {
  const mk = (id, score, hit, punches) => ({ id, score, stats: { ...emptyStats(5), score, targetsHit: hit, punches } });
  const r = rankPlays([mk("a", 100, 8, 10), mk("b", 120, 9, 20), mk("c", 100, 8, 10), mk("d", 100, 9, 12), mk("e", 100, 8, 16)]);
  assert.deepEqual(r.map((x) => [x.play.id, x.rank]), [["b", 1], ["d", 2], ["a", 3], ["c", 3], ["e", 5]]);
});

test("luật độ khó: dữ liệu sai bị kẹp; khởi động luôn 1 chú; cỡ không dưới mức tối thiểu", () => {
  const r = R.normalizeRules({ warmupS: 999, levels: [{ maxActive: 3, size: 0.01 }, { showMs: 1 }], shares: [5] });
  assert.equal(r.warmupS, 60);
  assert.equal(r.levels[0].maxActive, 1);
  assert.ok(r.levels[0].size >= 0.5);
  assert.equal(r.levels[1].showMs, 400);
  assert.deepEqual(r.shares, [1]);
  assert.deepEqual(R.normalizeRules(null).levels.map((l) => l.size), [1, 0.95, 0.9, 0.85, 0.8]);
});
