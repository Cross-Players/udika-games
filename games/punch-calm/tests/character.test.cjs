// Phần 56 — Character Studio: vùng tính điểm, chuẩn hoá cỡ, ghép vào game, xử lý ảnh, gán nhân vật vào hộp.
// Mỗi test ghi mã lỗi CHARACTER-xx trong Bug Register.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const C = require(`${B}/character/character.js`);
const IO = require(`${B}/character/imageOps.js`);
const BI = require(`${B}/character/builtins.js`);
const { BoxManager } = require(`${B}/game/BoxManager.js`);
const { STILL } = require(`${B}/game/Target.js`);
const { CONFIG } = require(`${B}/config.js`);
const T = require(`${B}/theme/theme.js`);

/** nhân vật tuỳ chỉnh: ảnh vuông 1:1, mặt ellipse ở giữa-trên, phần dưới là "áo" */
function def(over = {}) {
  return C.normalizeCharacter({
    id: "ch-test", name: "Test", mode: "head", sprite: "a-sprite", aspect: 1,
    hit: { kind: "ellipse", cx: 0.5, cy: 0.4, rx: 0.2, ry: 0.25, px: 0.5, py: 0.42, pr: 0.05, opaqueOnly: false },
    anchorY: 0.95, ...over,
  });
}
/** "nhân vật đã chuẩn bị" như CharacterSet tạo ra (ảnh giả chỉ cần kích thước) */
function prepared(d, mask = null) {
  return { id: d.id, def: d, img: { naturalWidth: 512, naturalHeight: Math.round(512 * d.aspect) }, place: C.placeCharacter(d), mask };
}
/** dựng BoxManager có hộp 0 đang hiện nhân vật ch ở cỡ size */
function arena(ch, size = 1, angle = 0) {
  const bm = new BoxManager();
  bm.layout(1280, 720);
  bm.charOf = (id) => (id === ch.id ? ch : null);
  const t = bm.targets[0];
  const motion = { ...STILL, base: angle };
  t.popOut(0, 5000, motion, 0, "KPI", size, ch.id);
  t.update(CONFIG.riseMs + 50);
  const h = bm.head(0, CONFIG.riseMs + 50);
  return { bm, h };
}
/** toạ độ màn hình của một điểm (u, v·aspect) trên ảnh nhân vật — đúng công thức Renderer dùng để vẽ */
function screenOf(ch, h, ux, uy, angle = 0) {
  const { face, k } = ch.place;
  const lx = (ux - face.x) * k * h.r;
  const ly = (uy - face.y * ch.def.aspect) * k * h.r;
  const a = angle * 0.6;
  return { x: h.cx + lx * Math.cos(a) - ly * Math.sin(a), y: h.cy + lx * Math.sin(a) + ly * Math.cos(a) };
}

test("chuẩn hoá: mọi nhân vật có vùng tính điểm cùng diện tích với mặt chú hề (không dễ / khó hơn)", () => {
  for (const hit of [
    { kind: "circle", cx: 0.5, cy: 0.5, rx: 0.1 },
    { kind: "ellipse", cx: 0.3, cy: 0.6, rx: 0.4, ry: 0.15 },
    { kind: "polygon", points: [[0.2, 0.2], [0.8, 0.25], [0.7, 0.8], [0.25, 0.7]] },
  ]) {
    const p = C.placeCharacter({ hit: C.normalizeHit(hit, 1), aspect: 1, anchorY: 0.9 });
    const g = p.hit;
    const area = g.kind === "polygon" ? Math.abs(g.poly.reduce((a, [x, y], i, P) => a + (P[(i + P.length - 1) % P.length][0] + x) * (P[(i + P.length - 1) % P.length][1] - y), 0) / 2) : Math.PI * g.rx * g.ry;
    assert.ok(Math.abs(Math.sqrt(area / Math.PI) - C.REF_HIT_R) < 1e-6, hit.kind);
  }
});

test("chú hề có sẵn: vùng tính điểm trùng mặt chú hề mặc định (rx .7, ry .76 theo r)", () => {
  for (const c of BI.BUILTIN_CLOWNS) {
    const p = C.placeCharacter(c);
    assert.ok(Math.abs(p.hit.rx - 0.7) < 1e-6 && Math.abs(p.hit.ry - 0.76) < 1e-6, c.id);
    assert.ok(Math.abs(p.hit.pr - 0.22) < 1e-6);
  }
  assert.equal(BI.ALL_BUILTIN_IDS.length, 8);
});

test("CHARACTER-09/11: trúng mặt = tính, tóc / áo / ngoài mặt = trượt", () => {
  const ch = prepared(def());
  const { bm, h } = arena(ch);
  const at = (ux, uy) => screenOf(ch, h, ux, uy);
  let p = at(0.5, 0.4);
  assert.ok(bm.faceHit(0, h, p.x, p.y), "giữa mặt");
  p = at(0.5, 0.12);
  assert.equal(bm.faceHit(0, h, p.x, p.y), null, "tóc phía trên");
  p = at(0.5, 0.8);
  assert.equal(bm.faceHit(0, h, p.x, p.y), null, "áo phía dưới");
  p = at(0.75, 0.4);
  assert.equal(bm.faceHit(0, h, p.x, p.y), null, "tai bên cạnh");
  p = at(0.5, 0.42);
  assert.equal(bm.faceHit(0, h, p.x, p.y).perfect, true, "PERFECT");
});

test("CHARACTER-10: bật 'chỉ phần có hình' → chạm chỗ trong suốt trong vùng tính điểm = trượt", () => {
  // mặt nạ: nửa trái ảnh trong suốt
  const w = 20, hh = 20, a = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 10; x < w; x++) a[y * w + x] = 255;
  const mask = IO.buildMask(a, w, hh, 20);
  const ch = prepared(def({ hit: { kind: "ellipse", cx: 0.5, cy: 0.4, rx: 0.2, ry: 0.25, opaqueOnly: true } }), mask);
  const { bm, h } = arena(ch);
  let p = screenOf(ch, h, 0.4, 0.4);
  assert.equal(bm.faceHit(0, h, p.x, p.y), null, "trong vùng nhưng trong suốt");
  p = screenOf(ch, h, 0.6, 0.4);
  assert.ok(bm.faceHit(0, h, p.x, p.y), "trong vùng và có hình");
});

test("CHARACTER-12: thu nhỏ theo cấp / cỡ riêng → ảnh và vùng tính điểm thu nhỏ cùng nhau", () => {
  const ch = prepared(def({ size: 1.3 }));
  const big = arena(ch, 1);
  const small = arena(ch, 0.6);
  assert.ok(Math.abs(small.h.r / big.h.r - 0.6) < 0.05, "cùng một r cho vẽ và va chạm");
  // điểm mép mặt ở cỡ to: vẫn là mép mặt (theo tỉ lệ) ở cỡ nhỏ
  for (const s of [big, small]) {
    const p = screenOf(ch, s.h, 0.5 + 0.19, 0.4);
    assert.ok(s.bm.faceHit(0, s.h, p.x, p.y), "mép trong");
    const q = screenOf(ch, s.h, 0.5 + 0.22, 0.4);
    assert.equal(s.bm.faceHit(0, s.h, q.x, q.y), null, "ngoài mép");
  }
  // cỡ riêng 1.3 thật sự áp vào lúc bật lên
  const bm = new BoxManager();
  bm.layout(1280, 720);
  bm.charOf = (id) => (id === ch.id ? ch : null);
  bm.castFor = () => ch.id;
  const lp = { index: 0, size: 1, showMs: 2000, gapMs: 100, maxActive: 1, motions: ["still"], tiltScale: 0 };
  for (let now = 0; now < 3000 && !bm.targets.some((x) => x.visible); now += 50) bm.update(now, lp, 60000);
  const t = bm.targets.find((x) => x.visible);
  assert.ok(t && Math.abs(t.sizeScale - 1.3) < 1e-9 && t.charId === ch.id);
});

test("CHARACTER-13: nghiêng / xoay → vùng tính điểm xoay theo ảnh", () => {
  const ch = prepared(def({ hit: { kind: "ellipse", cx: 0.5, cy: 0.4, rx: 0.08, ry: 0.3, opaqueOnly: false } }));
  const ang = 0.5;
  const { bm, h } = arena(ch, 1, ang);
  const top = screenOf(ch, h, 0.5, 0.4 - 0.25, h.angle);
  assert.ok(bm.faceHit(0, h, top.x, top.y), "đầu trên ellipse dọc, đã xoay theo góc vẽ");
  const wrong = screenOf(ch, h, 0.5, 0.4 - 0.25, 0);
  if (Math.abs(h.angle) > 0.05) assert.equal(bm.faceHit(0, h, wrong.x, wrong.y), null, "không xoay thì lệch");
});

test("CHARACTER-09: đa giác + cú đấm nhanh xuyên qua mặt vẫn tính", () => {
  const ch = prepared(def({ hit: { kind: "polygon", points: [[0.4, 0.3], [0.6, 0.3], [0.6, 0.5], [0.4, 0.5]], opaqueOnly: false } }));
  const { bm, h } = arena(ch);
  const inP = screenOf(ch, h, 0.5, 0.4);
  const outP = screenOf(ch, h, 0.7, 0.4);
  assert.ok(bm.faceHit(0, h, inP.x, inP.y));
  assert.equal(bm.faceHit(0, h, outP.x, outP.y), null);
  const a = screenOf(ch, h, 0.1, 0.4);
  const b = screenOf(ch, h, 0.9, 0.4);
  assert.ok(bm.faceHit(0, h, b.x, b.y, a.x, a.y), "quỹ đạo quét qua mặt");
});

test("CHARACTER-15: nhân vật đã thụt vào → không tính", () => {
  const ch = prepared(def());
  const { bm, h } = arena(ch);
  bm.targets[0].cancel?.(9999);
  assert.equal(bm.head(0, 9999), null);
});

test("CHARACTER-08/19: gán nhân vật theo hộp — cố định, ngẫu nhiên không lặp, lần lượt, theo cấp, reset ván mới", () => {
  const p = new C.CastPicker(() => 0);
  assert.equal(p.pick(0, { ids: [], order: "random" }, 0), null, "rỗng → chú hề mặc định");
  assert.equal(p.pick(1, { ids: ["a"], order: "random" }, 3), "a");
  const seq = { ids: ["a", "b", "c"], order: "sequence" };
  assert.deepEqual([0, 1, 2, 3].map(() => p.pick(2, seq, 0)), ["a", "b", "c", "a"]);
  const lv = { ids: ["a", "b"], order: "level" };
  assert.deepEqual([0, 1, 2, 3, 4].map((l) => p.pick(3, lv, l)), ["a", "b", "a", "b", "a"]);
  const r = new C.CastPicker(Math.random);
  const rnd = { ids: ["a", "b", "c"], order: "random" };
  let prev = null;
  for (let i = 0; i < 200; i++) {
    const x = r.pick(4, rnd, 0);
    assert.notEqual(x, prev, "không ra trùng nhân vật vừa ra");
    prev = x;
  }
  p.reset();
  assert.equal(p.pick(2, seq, 0), "a", "ván mới bắt đầu lại từ đầu");
});

test("CHARACTER-16/17: nhân vật nằm trong hồ sơ từng sự kiện; nhân vật bị xoá tự rơi khỏi hộp", () => {
  const ch = { id: "ch-x1", name: "X", mode: "full", sprite: "a-111", original: "a-222", thumb: "a-333", aspect: 1.2, hit: { kind: "circle", cx: 0.5, cy: 0.4, rx: 0.2 } };
  const evA = T.normalizeTheme({ version: 2 });
  const evB = T.normalizeTheme({ version: 2, characters: [ch], boxes: [{ cast: { ids: ["ch-x1", "builtin:robot", "ch-ghost"], order: "sequence" } }] });
  assert.equal(evA.characters.length, 0);
  assert.deepEqual(evB.boxes[0].cast.ids, ["ch-x1", "builtin:robot"], "id không tồn tại bị loại");
  assert.ok(["a-111", "a-222", "a-333"].every((id) => T.referencedAssets(evB).includes(id)), "ảnh nhân vật được tính là đang dùng");
  const copy = T.normalizeTheme(JSON.parse(JSON.stringify(evB)));
  copy.characters[0].size = 1.5;
  assert.equal(evB.characters[0].size, 1, "sửa bản sao không đổi bản gốc");
  const gone = T.normalizeTheme({ ...evB, characters: [] });
  assert.deepEqual(gone.boxes[0].cast.ids, ["builtin:robot"]);
  assert.equal(T.normalizeTheme({ version: 2, characters: [{ ...ch, id: "builtin:robot" }] }).characters.length, 0, "không giả mạo nhân vật có sẵn");
});

test("dữ liệu nhân vật hỏng được làm sạch, không ném lỗi", () => {
  assert.equal(C.normalizeCharacter(null), null);
  assert.equal(C.normalizeCharacter({ id: "x" }), null, "không có ảnh");
  const c = C.normalizeCharacter({ id: "ch-1", sprite: "a-1", size: 99, aspect: -3, hit: { kind: "polygon", points: [[0, 0]] }, mode: "zzz" });
  assert.equal(c.size, 1.6);
  assert.equal(c.aspect, 0.2);
  assert.equal(c.hit.kind, "ellipse", "đa giác < 3 điểm → ellipse");
  assert.equal(c.mode, "head");
});

test("CHARACTER-04: tách nền trắng tự động — nền trong suốt, hình giữ nguyên, viền mềm", () => {
  const w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const inside = Math.hypot(x - 20, y - 20) < 12;
    px.set(inside ? [220, 40, 40, 255] : [250 + (x % 3), 250, 248, 255], i);
  }
  // một "lỗ" trắng ở giữa hình (mắt) KHÔNG nối với mép → phải giữ lại
  px.set([252, 252, 252, 255], (20 * w + 20) * 4);
  const a = IO.removeBackground(px, w, h);
  assert.equal(a[0], 0);
  assert.equal(a[w * h - 1], 0);
  assert.equal(a[20 * w + 14], 255, "trong hình");
  assert.equal(a[20 * w + 20], 255, "chỗ trắng bên trong hình không bị xoá");
  const bb = IO.opaqueBBox(a, w, h);
  assert.ok(bb.w >= 22 && bb.w <= 25 && bb.x >= 7 && bb.x <= 9, JSON.stringify(bb));
});

test("cọ xoá / khôi phục nền: khôi phục về độ trong suốt GỐC", () => {
  const w = 20, h = 20, orig = new Uint8Array(w * h).fill(255);
  orig[0] = 0;
  const a = orig.slice();
  IO.brush(a, w, h, 10, 10, 3, 0);
  assert.equal(a[10 * w + 10], 0);
  IO.brush(a, w, h, 10, 10, 3, 255, orig);
  assert.equal(a[10 * w + 10], 255);
  IO.brush(a, w, h, 0, 0, 2, 255, orig);
  assert.equal(a[0], 0, "chỗ vốn trong suốt không bị tô thành đặc");
});

test("độ sáng / tương phản (không dùng ctx.filter — chạy cả trên Safari)", () => {
  const px = new Uint8ClampedArray([100, 128, 200, 255]);
  IO.brightnessContrast(px, 0.1, 0);
  assert.deepEqual([...px], [126, 154, 226, 255]);
  const q = new Uint8ClampedArray([100, 128, 200, 77]);
  IO.brightnessContrast(q, 0, 0.5);
  assert.equal(q[1], 128);
  assert.ok(q[0] < 100 && q[2] > 200);
  assert.equal(q[3], 77, "không đụng alpha");
});

test("mặt nạ độ trong suốt: ngoài ảnh = trong suốt", () => {
  const m = IO.buildMask(new Uint8Array(16).fill(255), 4, 4);
  assert.equal(IO.maskAt(m, 0.5, 0.5), true);
  assert.equal(IO.maskAt(m, -0.1, 0.5), false);
  assert.equal(IO.maskAt(m, 0.5, 1.2), false);
});

test("CHARACTER-25: chữ ký nhân vật + vùng tính điểm đổi khi sửa vùng tính điểm", () => {
  const d = def();
  const casts = [{ ids: [d.id], order: "random" }];
  const s1 = C.castSignature([d], casts);
  const d2 = { ...d, hit: { ...d.hit, rx: 0.3 } };
  assert.notEqual(s1, C.castSignature([d2], casts));
  assert.equal(s1, C.castSignature([{ ...d, name: "đổi tên" }], casts), "đổi tên không đổi luật");
});

test("vùng mặt mặc định: tìm mặt theo màu da, bỏ tóc / cổ / áo; robot (không có da) → null", () => {
  const w = 100, h = 140, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let c = [0, 0, 0, 0];
    if (((x - 50) / 25) ** 2 + ((y - 45) / 30) ** 2 <= 1) c = [235, 190, 160, 255]; // mặt
    if (y < 30 && ((x - 50) / 28) ** 2 + ((y - 30) / 25) ** 2 <= 1) c = [60, 35, 20, 255]; // tóc
    if (y >= 72 && y < 90 && Math.abs(x - 50) < 9) c = [235, 190, 160, 255]; // cổ (hẹp)
    if (y >= 90) c = [40, 120, 220, 255]; // áo
    px.set(c, i);
  }
  const f = IO.skinFaceBox(px, w, h);
  assert.ok(f, "tìm thấy mặt");
  assert.ok(f.x >= 22 && f.x <= 30 && f.x + f.w >= 70 && f.x + f.w <= 78, `ngang ${JSON.stringify(f)}`);
  assert.ok(f.y >= 25 && f.y + f.h <= 82, `dọc không lấn cổ/áo ${JSON.stringify(f)}`);
  const robot = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) robot.set([200, 210, 230, 255], i * 4);
  assert.equal(IO.skinFaceBox(robot, w, h), null);
});
