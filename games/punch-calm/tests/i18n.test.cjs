// i18n: tiếng Anh đủ khoá, cùng biến, không rỗng, không còn chữ Việt; t() không bao giờ trả khoá thô; số nhiều; định dạng số.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const { vi } = require(`${B}/i18n/vi.js`);
const { en } = require(`${B}/i18n/en.js`);
const I = require(`${B}/i18n/index.js`);
const S = require(`${B}/challenge/schema.js`);

test("I18N-01: tiếng Anh có ĐỦ mọi khoá của tiếng Việt, không thừa, không rỗng, cùng biến {..}", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(vi).sort());
  for (const k of Object.keys(vi)) {
    assert.ok(en[k].trim().length > 0, k);
    const vars = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(",");
    assert.equal(vars(en[k]), vars(vi[k]), k);
  }
});

test("I18N-02: bản tiếng Anh không còn chữ tiếng Việt có dấu (trừ tên ngôn ngữ 'Tiếng Việt')", () => {
  const viChars = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  const bad = Object.entries(en).filter(([k, v]) => k !== "lang.vi" && viChars.test(v));
  assert.deepEqual(bad, []);
});

test("I18N-03: t() — biến, số nhiều tiếng Anh, định dạng số theo ngôn ngữ, khoá lạ không hiện thô", () => {
  assert.equal(I.lang(), "vi");
  assert.equal(I.t("mh.items", { n: 3 }), "🎁 3 vật phẩm");
  assert.equal(I.t("home.plays", { n: 12000 }), "🥊 Đã có 12.000 lượt chơi!");
  I.setLang("en");
  assert.equal(I.t("mh.items", { n: 1 }), "🎁 1 item");
  assert.equal(I.t("mh.items", { n: 2 }), "🎁 2 items");
  assert.equal(I.t("home.plays", { n: 12000 }), "🥊 12,000 rounds played!");
  assert.equal(I.t("no.such.key"), "");
  I.setLang("vi");
});

test("I18N-04: nội dung thử thách song ngữ: có bản EN → dùng; thiếu → giữ tiếng Việt (không rỗng); luật/điểm không đổi", () => {
  const c = S.validateChallenge(S.newChallenge("bag")).value;
  const e = S.localizeChallenge(c, "en");
  assert.equal(e.title, "PUNCH AWAY THE NEGATIVES");
  assert.equal(e.targets[0].label, "Pressure");
  c.targets[1].labelEn = "";
  c.en.winText = "";
  const e2 = S.localizeChallenge(c, "en");
  assert.equal(e2.targets[1].label, c.targets[1].label);
  assert.equal(e2.winText, c.winText);
  assert.deepEqual(e2.targets.map((t) => [t.id, t.hp, t.points]), c.targets.map((t) => [t.id, t.hp, t.points]));
  assert.equal(S.localizeChallenge(c, "vi"), c);
  // bản EN cũng được làm sạch
  const raw = S.newChallenge("rush");
  raw.en.title = "X‮Y";
  assert.equal(S.validateChallenge(raw).value.en.title, "XY");
});
