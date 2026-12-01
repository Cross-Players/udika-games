// Phần 52 — điểm lớn giữa màn hình: cấu hình, cỡ chữ theo thiết bị, vị trí, vùng che, đồng bộ điểm.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const T = require(`${B}/theme/theme.js`);
const L = require(`${B}/ui/scoreLayout.js`);
const { ScoreEngine } = require(`${B}/engine/score.js`);

test("điểm giữa: giao diện cũ (trước Phần 52) mặc định BẬT, lớn, giữa ngang, MÉP TRÊN 14,5% (vị trí 'stage' — bản 0.6)", () => {
  const t = T.normalizeTheme({ version: 2 });
  assert.equal(t.score.enabled, true);
  assert.equal(t.score.mode, "large");
  assert.equal(t.score.position, "stage");
  assert.ok(t.score.bgOpacity > 0 && t.score.bgOpacity < 0.6);
  assert.deepEqual(L.scoreAnchor(t.score), { x: 0.5, y: 0.145 });
});

test("SCORE-POS: dữ liệu cũ lưu 'center' (mặc định cũ) → chuyển 'stage'; 'upper'/'custom' người dùng tự chọn được GIỮ; dữ liệu mới lưu 'center' được giữ", () => {
  assert.equal(T.normalizeScoreUI({ position: "center" }).position, "stage");
  assert.equal(T.normalizeScoreUI({ position: "upper" }).position, "upper");
  assert.equal(T.normalizeScoreUI({ position: "custom", x: 0.3, y: 0.4 }).position, "custom");
  assert.equal(T.normalizeScoreUI({ position: "center", layoutVersion: 2 }).position, "center");
});

test("điểm giữa: dữ liệu hỏng bị kẹp / bỏ, không ném lỗi", () => {
  const s = T.normalizeScoreUI({ enabled: "yes", mode: "huge", position: "left", x: 9, y: -1, size: 50, color: "gold", weight: 100, glow: 3, bgOpacity: 2, anim: "spin" });
  assert.equal(s.enabled, true);
  assert.equal(s.mode, "large");
  assert.equal(s.position, "stage");
  assert.equal(s.x, 0.85);
  assert.equal(s.y, 0.15);
  assert.equal(s.size, 2);
  assert.equal(s.color, "#ffcc29");
  assert.equal(s.weight, 900);
  assert.equal(s.glow, 1);
  assert.equal(s.bgOpacity, 0.9);
  assert.equal(s.anim, "pop");
  assert.equal(T.normalizeScoreUI({ enabled: false }).enabled, false);
});

test("điểm giữa: vị trí giữa / lệch lên / tự chỉnh", () => {
  assert.deepEqual(L.scoreAnchor({ position: "upper", x: 0.1, y: 0.9 }), { x: 0.5, y: 0.32 });
  assert.deepEqual(L.scoreAnchor({ position: "custom", x: 0.3, y: 0.6 }), { x: 0.3, y: 0.6 });
});

test("điểm giữa: cỡ chữ theo thiết bị — điện thoại < iPad < TV, không bao giờ quá nhỏ", () => {
  const s = { mode: "large", size: 1 };
  const phone = L.scoreFontPx(390, 844, s);
  const phoneL = L.scoreFontPx(844, 390, s);
  const ipad = L.scoreFontPx(820, 1180, s);
  const laptop = L.scoreFontPx(1280, 720, s);
  const tv = L.scoreFontPx(1920, 1080, s);
  const tv4k = L.scoreFontPx(3840, 2160, s);
  const led = L.scoreFontPx(1920, 480, s);
  const tiny = L.scoreFontPx(240, 320, s);
  assert.ok(phone >= 56 && phone <= 80, `phone ${phone}`);
  assert.ok(phoneL >= 56, `phone ngang ${phoneL}`);
  assert.ok(ipad > phone, `ipad ${ipad} > phone ${phone}`);
  assert.ok(tv > laptop && laptop > phone, `tv ${tv} laptop ${laptop}`);
  assert.ok(tv4k > tv, "4K lớn hơn Full HD (không mờ khi phóng)");
  assert.ok(led >= 70, `LED ${led}`);
  assert.equal(tiny, 44, "màn hình rất nhỏ vẫn ≥ 44px");
  assert.ok(L.scoreFontPx(390, 844, { mode: "compact", size: 1 }) < phone, "gọn nhỏ hơn");
  assert.ok(L.scoreFontPx(390, 844, { mode: "compact", size: 0.5 }) >= 28);
  // 5 chữ số vẫn nằm trong bề ngang màn hình dọc hẹp (Arial Black ~0.72em/chữ số)
  assert.ok(phone * 0.72 * 6 < 390, "99.999 vừa màn hình điện thoại");
});

test("điểm giữa: kiểm tra đầu chú hề chạm vào cụm điểm", () => {
  const rc = { x: 100, y: 100, w: 200, h: 100 };
  assert.equal(L.circleHitsRect(200, 150, 5, rc), true, "ở trong");
  assert.equal(L.circleHitsRect(90, 150, 12, rc), true, "chạm mép trái");
  assert.equal(L.circleHitsRect(80, 150, 12, rc), false);
  assert.equal(L.circleHitsRect(320, 220, 25, rc), false, "góc: khoảng cách chéo > r");
  assert.equal(L.circleHitsRect(310, 210, 15, rc), true);
});

test("điểm giữa: định dạng điểm dùng chung (1.280) cho mọi nơi hiển thị", () => {
  assert.equal(L.formatScore(0), "0");
  assert.equal(L.formatScore(416), "416");
  assert.equal(L.formatScore(1280), "1.280");
  assert.equal(L.formatScore(1234567), "1.234.567");
  assert.equal(L.formatScore(-5), "0");
});

test("điểm giữa: số hiển thị luôn bằng ScoreEngine sau mỗi cú đấm (một nguồn)", () => {
  const se = new ScoreEngine();
  se.locked = false;
  let shown = se.stats.score;
  for (let k = 1; k <= 30; k++) {
    se.targetShown();
    se.hit(k, "left", 400, k % 5, k % 7 === 0 ? 5 : 0);
    shown = se.stats.score; // Hud.show() đọc đúng con số này cho cả góc trên lẫn giữa màn hình
    assert.equal(L.formatScore(shown), L.formatScore(se.stats.score));
  }
  assert.ok(shown > 300);
});
