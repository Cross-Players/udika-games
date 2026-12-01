// Kiểm thử logic game thuần (không cần trình duyệt/camera). Chạy: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";
const { PlayClock } = require(`${B}/engine/clock.js`);
const { levelStarts, paramsAt, levelIndexAt } = require(`${B}/engine/difficulty.js`);
const { ScoreEngine, accuracy, completion, median, pointsFor } = require(`${B}/engine/score.js`);
const { createRng } = require(`${B}/engine/rng.js`);
const { Target, STILL } = require(`${B}/game/Target.js`);
const { BoxManager } = require(`${B}/game/BoxManager.js`);
const { segmentHitsCircle, hitsCircle } = require(`${B}/game/collision.js`);
const { resolvePunch } = require(`${B}/game/resolvePunch.js`);
const { CONFIG } = require(`${B}/config.js`);

// ---------- Đồng hồ (P0-22, P0-23) ----------
test("clock: ván 60 giây dài đúng 60 giây đồng hồ ở mọi FPS", () => {
  for (const frameMs of [16.7, 33, 100, 250, 600]) {
    const c = new PlayClock(60_000, 1000);
    c.start(1000);
    let now = 1000;
    while (!c.done(now)) {
      now += frameMs;
      c.tick(now);
    }
    // xong trong vòng 1 khung hình sau mốc 60 giây
    assert.ok(now - 1000 >= 60_000 && now - 1000 < 60_000 + frameMs + 1, `fps ${1000 / frameMs}: ${now - 1000}`);
  }
});

test("clock: tạm dừng không bị tính", () => {
  const c = new PlayClock(30_000);
  c.start(0);
  for (let t = 20; t <= 5_000; t += 20) c.tick(t);
  c.pause(5_000);
  assert.equal(c.elapsed(20_000), 5_000);
  c.resume(20_000);
  for (let t = 20_020; t <= 21_000; t += 20) c.tick(t);
  assert.equal(c.elapsed(21_000), 6_000);
});

test("clock: máy treo (khoảng trống > 1 giây) không làm đồng hồ nhảy", () => {
  const c = new PlayClock(60_000, 1000);
  c.start(0);
  for (let t = 16; t <= 10_000; t += 16) c.tick(t);
  const before = c.elapsed(10_000);
  c.tick(15_000); // treo 5 giây
  assert.ok(Math.abs(c.elapsed(15_000) - before) < 20, `${c.elapsed(15_000)} vs ${before}`);
});

test("clock: không vượt quá thời lượng", () => {
  const c = new PlayClock(10_000);
  c.start(0);
  c.tick(500);
  assert.equal(c.elapsed(999_999), 10_000);
  assert.equal(c.remaining(999_999), 0);
});

// ---------- Độ khó 5 cấp ----------
test("difficulty: khởi động 10 giây, phần còn lại 20/30/30/20% → mốc 0/10/20/35/50 (ván 60s)", () => {
  assert.deepEqual(levelStarts(60_000), [0, 10_000, 20_000, 35_000, 50_000]);
  assert.equal(levelIndexAt(9_999, 60_000), 0);
  assert.equal(levelIndexAt(10_000, 60_000), 1, "sau 10 giây phải tăng độ khó");
  assert.equal(levelIndexAt(59_999, 60_000), 4);
  // ván ngắn: khởi động tự rút xuống 20% thời lượng, vẫn đủ 5 cấp
  assert.deepEqual(levelStarts(30_000), [0, 6_000, 10_800, 18_000, 25_200]);
  assert.equal(levelStarts(10_000).length, 5);
});

test("difficulty: thông số hợp lệ với mọi thời lượng và chế độ", () => {
  for (const dur of [10, 30, 60, 90, 120, 180, 600]) {
    for (const mode of ["auto", "easy", "medium", "hard"]) {
      let prevShow = Infinity;
      for (let t = 0; t < dur * 1000; t += 250) {
        const p = paramsAt(t, dur * 1000, mode);
        assert.ok(Number.isFinite(p.showMs) && p.showMs > 0 && p.gapMs > 0, `${dur}s ${mode} @${t}`);
        assert.ok(p.maxActive >= 1 && p.maxActive <= 3);
        // độ khó không giảm theo thời gian (thời gian hiện không dài ra)
        assert.ok(p.showMs <= prevShow + 1e-6, `${dur}s ${mode} @${t}: ${p.showMs} > ${prevShow}`);
        prevShow = p.showMs;
      }
    }
  }
  assert.equal(paramsAt(0, 60_000, "easy").maxActive, 1);
  assert.equal(paramsAt(55_000, 60_000, "auto").maxActive, 3);
});

// ---------- Tính điểm (P0-15..P0-19) ----------
test("score: một chú hề chỉ tính một lần, một cú đấm chỉ xử lý một lần", () => {
  const s = new ScoreEngine(5);
  s.locked = false;
  assert.ok(s.registerPunch(1));
  assert.ok(!s.registerPunch(1), "cùng punch ID");
  assert.equal(s.hit(100, "left", 500, 0), pointsFor(1));
  assert.equal(s.hit(100, "right", 500, 0), 0, "cùng target ID");
  assert.equal(s.stats.score, pointsFor(1));
  assert.equal(s.stats.targetsHit, 1);
});

test("score: khoá (tạm dừng / hết giờ) thì không cộng gì", () => {
  const s = new ScoreEngine(5);
  s.locked = true;
  assert.ok(!s.registerPunch(5));
  assert.equal(s.hit(1, "left", 0, 0), 0);
  s.targetShown();
  s.targetMissed();
  assert.equal(s.stats.score, 0);
  assert.equal(s.stats.targetsShown, 0);
});

test("score: combo, trượt mất combo, công thức tỉ lệ an toàn khi mẫu số = 0", () => {
  const s = new ScoreEngine(5);
  assert.equal(accuracy(s.stats), null);
  assert.equal(completion(s.stats), null);
  s.locked = false;
  for (let i = 1; i <= 3; i++) {
    s.targetShown();
    s.registerPunch(i);
    s.hit(i, "left", 400, 0);
  }
  assert.equal(s.stats.score, pointsFor(1) + pointsFor(2) + pointsFor(3));
  s.targetShown();
  s.targetMissed();
  assert.equal(s.stats.combo, 0);
  assert.equal(s.stats.maxCombo, 3);
  s.registerPunch(9);
  s.whiff();
  assert.equal(accuracy(s.stats), 3 / 4);
  assert.equal(completion(s.stats), 3 / 4);
  // chú hề bị huỷ (tạm dừng) không tính vào mẫu số
  s.targetShown();
  s.targetCancelled();
  assert.equal(completion(s.stats), 3 / 4);
  assert.equal(median([300, 100, 200]), 200);
  assert.equal(median([]), null);
});

// ---------- Trạng thái chú hề + chữ (Phần 13) ----------
test("target: HIDDEN → POPPING → ACTIVE → EXPIRED → RETRACTING → HIDDEN, hết giờ báo đúng 1 lần", () => {
  const t = new Target(0);
  assert.equal(t.visible, false);
  t.popOut(0, 1000, STILL, 0);
  assert.equal(t.state, "popping");
  assert.equal(t.visible, true, "chữ hiện ngay khung đầu tiên");
  const events = [];
  for (let now = 0; now <= 3000; now += 10) {
    const r = t.update(now);
    if (r) events.push([r, now]);
  }
  assert.deepEqual(
    events.map((e) => e[0]),
    ["expired", "done"],
  );
  assert.equal(t.state, "hidden");
  assert.equal(t.visible, false, "chữ ẩn cùng lúc chú hề thụt hẳn");
  assert.equal(t.lift(3000), 0);
});

test("target: chỉ đấm được từ nửa chặng bật lên tới hết giờ hiện", () => {
  const t = new Target(0);
  t.popOut(1000, 1000, STILL, 0);
  assert.ok(!t.punchableAt(1000), "vừa bắt đầu bật");
  assert.ok(t.punchableAt(1000 + CONFIG.riseMs * 0.5));
  assert.ok(t.punchableAt(1000 + CONFIG.riseMs + 999));
  assert.ok(!t.punchableAt(1000 + CONFIG.riseMs + 1001), "đã hết giờ");
  assert.ok(!t.punchableAt(500), "trước khi xuất hiện");
});

test("target: huỷ thì chú hề + chữ biến mất trong cùng khung; mỗi lần bật một mã mới", () => {
  const t = new Target(0);
  t.popOut(0, 1000, STILL, 0);
  const id1 = t.instanceId;
  assert.ok(t.cancel(100));
  assert.equal(t.visible, false);
  assert.equal(t.outcome, "cancelled");
  t.popOut(200, 1000, STILL, 0);
  assert.notEqual(t.instanceId, id1);
  assert.equal(t.outcome, null, "kết quả lần cũ không dính sang lần mới");
});

test("target: bị đấm rồi thì không đấm được nữa, choáng rồi thụt xuống", () => {
  const t = new Target(0);
  t.popOut(0, 1000, STILL, 0);
  t.update(CONFIG.riseMs);
  assert.ok(t.hit(400, 1));
  assert.ok(!t.hit(410, 1));
  assert.ok(!t.punchableAt(420));
  let now = 400;
  while (t.state !== "hidden" && now < 5000) t.update((now += 10));
  assert.equal(t.state, "hidden");
  assert.ok(now - 400 < CONFIG.hitMs + CONFIG.fallMs + 50);
});

// ---------- Hộp: bố cục và số chú cùng lúc ----------
const SCREENS = [
  [390, 760, "điện thoại dọc"],
  [844, 390, "điện thoại ngang"],
  [1024, 768, "máy chiếu 4:3"],
  [1280, 720, "laptop 16:9"],
  [1440, 900, "laptop 16:10"],
  [1920, 1080, "TV Full HD"],
  [3840, 2160, "TV 4K"],
  [2560, 640, "LED dài"],
  [375, 667, "iPhone SE dọc"],
  [430, 932, "iPhone lớn dọc"],
  [768, 1024, "iPad Mini dọc"],
  [1180, 820, "iPad Air ngang"],
  [1024, 1366, "iPad Pro dọc"],
];

test("layout: 5 hộp nằm trong màn hình, không chồng nhau, đủ lớn", () => {
  for (const [w, h, name] of SCREENS) for (const cs of [0.6, 1]) {
    const bm = new BoxManager();
    bm.opts.characterScale = cs;
    bm.layout(w, h);
    assert.equal(bm.boxes.length, 5, name);
    for (const b of bm.boxes) {
      assert.ok(b.x >= 0 && b.x + b.w <= w && b.y >= 0 && b.y + b.h <= h, `${name}: hộp tràn ${JSON.stringify(b)}`);
      assert.ok(b.w >= 60, `${name}: hộp quá nhỏ (${b.w.toFixed(0)}px)`);
    }
    // hộp cùng hàng không chồng ngang
    for (let i = 0; i < 5; i++)
      for (let j = i + 1; j < 5; j++) {
        const a = bm.boxes[i];
        const b = bm.boxes[j];
        if (Math.abs(a.y - b.y) < 1) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x, `${name}: hộp ${i} và ${j} chồng nhau`);
      }
    if (bm.layoutKind === "portrait") {
      // dọc: 3 hộp trên, 2 hộp dưới, chú hề hàng dưới bật lên không đè hộp hàng trên
      const top = bm.boxes.slice(0, 3);
      const bot = bm.boxes.slice(3);
      assert.ok(top.every((b) => b.y === top[0].y) && bot.every((b) => b.y === bot[0].y), name);
      const headTop = (1.26 * bm.opts.characterScale + 0.52 * bm.opts.popHeight) * bot[0].w;
      assert.ok(bot[0].y - headTop >= top[0].y + top[0].h - 1, `${name}: chú hề hàng dưới đè hàng trên`);
    } else {
      // chỉ số hộp đánh từ trái sang phải
      for (let i = 1; i < 5; i++) assert.ok(bm.boxes[i].x > bm.boxes[i - 1].x, name);
    }
    // đỉnh mũ khi bật hết không bị cắt khỏi màn hình
    for (const b of bm.boxes) {
      const headTop = (1.26 * bm.opts.characterScale + 0.52 * bm.opts.popHeight) * b.w;
      assert.ok(b.y - headTop >= 0, `${name}: chú hề bị cắt mất đầu`);
    }
  }
});

test("layout: điện thoại dọc dùng bố cục 3+2; ngang / laptop / iPad ngang dùng một hàng", () => {
  const kind = (w, h) => {
    const bm = new BoxManager();
    bm.opts.characterScale = 0.6;
    bm.layout(w, h);
    return bm.layoutKind;
  };
  for (const [w, h] of [[390, 844], [375, 667], [430, 932], [768, 1024], [820, 1180]]) assert.equal(kind(w, h), "portrait", `${w}x${h}`);
  for (const [w, h] of [[844, 390], [667, 375], [1024, 768], [1180, 820], [1366, 768], [1920, 1080]]) assert.equal(kind(w, h), "row", `${w}x${h}`);
});

test("layout: cỡ mặt tính theo vùng chơi, có mức tối thiểu cho camera; không co hai lần", () => {
  const bm = new BoxManager();
  bm.opts.characterScale = 0.6;
  bm.layout(390, 844);
  const b = bm.boxes[0];
  const r1 = bm.headRadius(b, 1);
  const r08 = bm.headRadius(b, 0.8);
  assert.ok(Math.abs(r1 - b.w * CONFIG.headRadiusRatio * 0.6) < 1e-9 || r1 === Math.min(390, 844) * 0.03);
  assert.ok(Math.abs(r08 / r1 - 0.8) < 1e-9 || r08 === Math.min(390, 844) * 0.03, "cấp độ chỉ nhân thêm một lần");
  assert.ok(bm.headRadius(b, 0.01) >= Math.min(390, 844) * 0.03 - 1e-9, "không nhỏ hơn mức tối thiểu");
});

function simulate({ durationMs = 60_000, mode = "auto", frameMs = 16, seed = 7 } = {}) {
  const bm = new BoxManager();
  bm.layout(1280, 720);
  bm.rng = createRng(seed);
  bm.reset(0, 400);
  const clock = new PlayClock(durationMs);
  clock.start(0);
  let maxSeen = 0;
  let spawns = 0;
  let lastSpawn = 0;
  const overLimit = [];
  for (let now = 0; !clock.done(now); now += frameMs) {
    clock.tick(now);
    const p = paramsAt(clock.elapsed(now), durationMs, mode);
    const ev = bm.update(now, p, clock.remaining(now));
    spawns += ev.spawned.length;
    if (ev.spawned.length) lastSpawn = now;
    const live = bm.targets.filter((t) => t.punchable).length;
    maxSeen = Math.max(maxSeen, live);
    if (live > p.maxActive) overLimit.push([now, live, p.maxActive]);
  }
  return { maxSeen, spawns, lastSpawn, overLimit, bm };
}

test("spawner: không vượt số chú cùng lúc của từng cấp, cấp cuối có nhiều chú", () => {
  const r = simulate();
  assert.deepEqual(r.overLimit, []);
  assert.equal(r.maxSeen, 3);
  assert.ok(r.spawns > 25, `chỉ ${r.spawns} chú trong 60 giây`);
  const easy = simulate({ mode: "easy" });
  assert.equal(easy.maxSeen, 1);
});

test("spawner: không bật chú mới khi ván sắp hết", () => {
  const r = simulate({ durationMs: 30_000 });
  assert.ok(30_000 - r.lastSpawn >= CONFIG.minTimeLeftToSpawnMs - 20, `bật lúc ${r.lastSpawn}`);
});

test("spawner: cùng seed → cùng lịch bật (công bằng khi thi đấu)", () => {
  const a = simulate({ seed: 42 });
  const b = simulate({ seed: 42 });
  const c = simulate({ seed: 43 });
  assert.equal(a.spawns, b.spawns);
  assert.deepEqual(
    a.bm.targets.map((t) => t.spawnAt),
    b.bm.targets.map((t) => t.spawnAt),
  );
  assert.notDeepEqual(
    a.bm.targets.map((t) => t.spawnAt),
    c.bm.targets.map((t) => t.spawnAt),
  );
});

// ---------- Va chạm + quyết định cú đấm (P0-13, P0-14, P0-16, P0-17, P0-18, P0-21) ----------
test("collision: va chạm quét bắt được cú đấm nhảy qua mặt chú hề giữa 2 khung hình", () => {
  // tâm (100,100) r 20; tay đi từ (40,100) tới (160,100) — cả 2 đầu đều ngoài vùng trúng
  assert.ok(!hitsCircle(160, 100, 100, 100, 20, 1));
  assert.ok(segmentHitsCircle(40, 100, 160, 100, 100, 100, 20, 1));
  assert.ok(!segmentHitsCircle(40, 200, 160, 200, 100, 100, 20, 1));
});

function setupBoard() {
  const bm = new BoxManager();
  bm.layout(1280, 720);
  return bm;
}
const punch = (id, x, y, time, extra = {}) => ({ id, x, y, time, strength: 1, source: "camera", hand: "right", ...extra });

test("resolvePunch: trúng / trượt / chưa xuất hiện / đã biến mất", () => {
  const bm = setupBoard();
  const t = bm.targets[2];
  t.popOut(1000, 1000, STILL, 0);
  t.update(1000 + CONFIG.riseMs);
  const at = 1500;
  const h = bm.headAt(2, at);
  assert.equal(resolvePunch(bm, punch(1, h.cx, h.cy, at), at).kind, "hit");
  assert.equal(resolvePunch(bm, punch(2, h.cx + h.r * 3, h.cy, at), at).kind, "whiff");
  // cú đấm xảy ra TRƯỚC khi chú hề đấm được (kết quả AI đến muộn) → không tính
  assert.equal(resolvePunch(bm, punch(3, h.cx, h.cy, 1010), at).kind, "whiff");
  // sau khi hết giờ hiện
  const late = 1000 + CONFIG.riseMs + 1000 + 5;
  t.update(late);
  assert.equal(resolvePunch(bm, punch(4, h.cx, h.cy, late), late).kind, "whiff");
});

test("resolvePunch: hai tay cùng lúc vào một chú → một cú trúng, cú kia là trùng (không trượt, không cộng)", () => {
  const bm = setupBoard();
  const t = bm.targets[1];
  t.popOut(0, 1000, STILL, 0);
  t.update(CONFIG.riseMs);
  const h = bm.headAt(1, 500);
  const r1 = resolvePunch(bm, punch(1, h.cx, h.cy, 500), 500);
  assert.equal(r1.kind, "hit");
  t.hit(500, 1);
  const r2 = resolvePunch(bm, punch(2, h.cx + 3, h.cy, 520, { hand: "left" }), 520);
  assert.equal(r2.kind, "duplicate");
});

test("resolvePunch: một cú chỉ tính cho chú gần nhất; hai tay hai chú thì tính riêng", () => {
  const bm = setupBoard();
  for (const i of [1, 2]) {
    bm.targets[i].popOut(0, 1000, STILL, 0);
    bm.targets[i].update(CONFIG.riseMs);
  }
  const a = bm.headAt(1, 500);
  const b = bm.headAt(2, 500);
  // điểm lệch về phía chú 2 nhưng vẫn trong vùng (có dung sai) của cả hai nếu hai chú sát nhau
  const r = resolvePunch(bm, punch(1, b.cx - 2, b.cy, 500), 500);
  assert.equal(r.kind, "hit");
  assert.equal(r.index, 2);
  const ra = resolvePunch(bm, punch(2, a.cx, a.cy, 500, { hand: "left" }), 500);
  assert.equal(ra.index, 1);
});

test("resolvePunch: quỹ đạo quét trúng dù điểm cuối đã vượt qua mặt", () => {
  const bm = setupBoard();
  const t = bm.targets[0];
  t.popOut(0, 1000, STILL, 0);
  t.update(CONFIG.riseMs);
  const h = bm.headAt(0, 500);
  const far = h.r * CONFIG.cameraHitTolerance * 1.6;
  const ev = punch(1, h.cx + far, h.cy, 500, { fromX: h.cx - far, fromY: h.cy });
  assert.equal(resolvePunch(bm, { ...ev, fromX: undefined, fromY: undefined }, 500).kind, "whiff");
  assert.equal(resolvePunch(bm, ev, 500).kind, "hit");
});

// ---------- Precision Punch (Phần 50) + Dynamic Challenge (Phần 48) ----------
function oneTarget(i = 2, size = 1, angle = 0) {
  const bm = new BoxManager();
  bm.layout(1280, 720);
  bm.opts.characterScale = 0.6;
  bm.layout(1280, 720);
  const t = bm.targets[i];
  t.popOut(0, 2000, angle ? { base: angle, drift: 0, swayAmp: 0, swayHz: 0, phase: 0 } : STILL, 0, "X", size);
  t.update(CONFIG.riseMs);
  return { bm, t, h: bm.headAt(i, 500) };
}

test("hitbox: chỉ mặt được tính — mũ, tóc, tai, cổ áo, lò xo, hộp đều trượt", () => {
  const { bm, h } = oneTarget();
  const at = (dx, dy) => resolvePunch(bm, punch(1, h.cx + dx * h.r, h.cy + dy * h.r, 500), 500).kind;
  assert.equal(at(0, 0), "hit", "giữa mặt");
  assert.equal(at(0, -0.6), "hit", "trán");
  assert.equal(at(0, 0.6), "hit", "cằm");
  assert.equal(at(-0.55, 0.15), "hit", "má");
  assert.equal(at(0, -1.3), "whiff", "mũ");
  assert.equal(at(-1.15, -0.3), "whiff", "tóc trái");
  assert.equal(at(1.15, 0), "whiff", "tai/tóc phải");
  assert.equal(at(0, 1.25), "whiff", "cổ áo");
  assert.equal(at(0, 2.2), "whiff", "lò xo");
  const box = bm.boxes[2];
  assert.equal(resolvePunch(bm, punch(2, box.x + box.w / 2, box.y + box.h * 0.6, 500), 500).kind, "whiff", "mặt hộp / logo");
});

test("hitbox: PERFECT ở giữa mặt gần mũi, mép mặt là HIT thường — một cú chỉ một lần tính", () => {
  const { bm, h, t } = oneTarget();
  const r1 = resolvePunch(bm, punch(1, h.cx, h.cy + 0.06 * h.r, 500), 500);
  assert.equal(r1.kind, "hit");
  assert.equal(r1.perfect, true);
  const r2 = resolvePunch(bm, punch(2, h.cx + 0.55 * h.r, h.cy, 500), 500);
  assert.equal(r2.kind, "hit");
  assert.equal(r2.perfect, false);
  const s = new ScoreEngine(5);
  s.locked = false;
  s.registerPunch(1);
  const pts = s.hit(t.instanceId, "left", 400, 0, 5);
  assert.equal(pts, pointsFor(1) + 5);
  assert.equal(s.hit(t.instanceId, "left", 400, 0, 5), 0, "không cộng lần hai");
  assert.equal(s.stats.perfects, 1);
  assert.equal(s.stats.targetsHit, 1);
});

test("hitbox: thu nhỏ theo cấp thì vùng mặt nhỏ theo, tâm vẫn ở giữa hộp", () => {
  const big = oneTarget(2, 1);
  const small = oneTarget(2, 0.8);
  assert.ok(Math.abs(small.h.r / big.h.r - 0.8) < 1e-9, "bán kính vùng trúng co đúng tỉ lệ");
  assert.ok(Math.abs(small.h.cx - big.h.cx) < 1e-9, "giữa hộp");
  // điểm nằm trong mặt to nhưng ngoài mặt nhỏ → trượt với chú nhỏ
  const dx = 0.65 * big.h.r;
  assert.equal(resolvePunch(big.bm, punch(1, big.h.cx + dx, big.h.cy, 500), 500).kind, "hit");
  assert.equal(resolvePunch(small.bm, punch(1, small.h.cx + dx, small.h.cy, 500), 500).kind, "whiff");
});

test("hitbox: xoay theo góc nghiêng của chú hề", () => {
  const { bm, h } = oneTarget(2, 1, 0.6);
  const a = h.angle * 0.6;
  // điểm ở "cằm" theo hệ toạ độ đầu đã xoay
  const lx = 0;
  const ly = 0.62 * h.r;
  const x = h.cx + lx * Math.cos(a) - ly * Math.sin(a);
  const y = h.cy + lx * Math.sin(a) + ly * Math.cos(a);
  assert.equal(resolvePunch(bm, punch(1, x, y, 500), 500).kind, "hit");
});

test("cỡ cấp mới chỉ áp cho chú bật sau — chú đang hiện không bị thu nhỏ", () => {
  const bm = new BoxManager();
  bm.layout(1280, 720);
  bm.rng = createRng(3);
  bm.reset(0, 1);
  const p1 = paramsAt(5_000, 60_000);
  bm.update(5, p1, 60_000);
  const first = bm.targets.find((t) => t.visible);
  assert.equal(first.sizeScale, 1);
  const r0 = bm.head(first.box, 300).r;
  const p5 = paramsAt(55_000, 60_000);
  assert.equal(p5.size, 0.8);
  bm.update(400, p5, 5_000);
  assert.equal(first.sizeScale, 1, "chú đang hiện giữ nguyên cỡ");
  assert.equal(bm.head(first.box, 400).r, r0);
  const later = bm.targets.filter((t) => t.visible && t !== first);
  for (const t of later) assert.equal(t.sizeScale, 0.8);
});

test("hai cú đấm đồng thời vào hai chú khác nhau: cả hai được tính", () => {
  const bm = new BoxManager();
  bm.layout(1280, 720);
  for (const i of [0, 4]) {
    bm.targets[i].popOut(0, 2000, STILL, 0, "", 1);
    bm.targets[i].update(CONFIG.riseMs);
  }
  const a = bm.headAt(0, 500);
  const b = bm.headAt(4, 500);
  const ra = resolvePunch(bm, punch(1, a.cx, a.cy, 500, { hand: "left" }), 500);
  const rb = resolvePunch(bm, punch(2, b.cx, b.cy, 500, { hand: "right" }), 500);
  assert.equal(ra.index, 0);
  assert.equal(rb.index, 4);
});
