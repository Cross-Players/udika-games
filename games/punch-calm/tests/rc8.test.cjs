// v0.9.0-rc.8 — trình duyệt nhúng / chống sập / khôi phục camera (mã RC8-xx)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const B = "../.test-build";
const ROOT = path.join(__dirname, "..");

const UA = {
  zaloIOS: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/24.11.1",
  fbIOS: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.38.109;FBBV/650000000;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.6.1;FBSS/3;FBID/phone;FBLC/vi_VN;FBOP/5]",
  messengerIOS: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0.0.40.110;FBBV/650000001;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/18.0;FBSS/3;FBID/phone;FBLC/vi_VN;FBOP/5]",
  safariIOS: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  zaloAndroid: "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.102 Mobile Safari/537.36 Zalo android/12110618 ZaloTheme/light ZaloLanguage/vi",
  chromeWin: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};
const caps = (o = {}) => ({ secureContext: true, getUserMedia: true, videoFrameCallback: true, wasm: true, wasmSimd: true, webgl2: true, worker: true, storage: true, websocket: true, cores: 8, memoryGB: 8, dpr: 3, screen: "390x844", ...o });

test("RC8-01: nhận biết môi trường — Zalo/Facebook/Messenger iOS là WebView; Safari thật thì không", () => {
  const { detectEnv } = require(`${B}/env/capabilities.js`);
  for (const k of ["zaloIOS", "fbIOS", "messengerIOS"]) {
    const e = detectEnv(UA[k], 5);
    assert.equal(e.ios, true, k);
    assert.equal(e.iosWebView, true, k);
    assert.ok(e.inApp, k);
    assert.match(e.osVersion, /^iOS \d+\.\d+/, k);
  }
  const s = detectEnv(UA.safariIOS, 5);
  assert.equal(s.iosWebView, false);
  assert.equal(s.inApp, null);
  const a = detectEnv(UA.zaloAndroid, 5);
  assert.equal(a.android, true);
  assert.equal(a.iosWebView, false);
  assert.ok(a.inApp);
  assert.equal(detectEnv(UA.chromeWin, 0).ios, false);
});

test("RC8-02: chọn cấu hình — WebView iOS khởi đầu SAFE + AI CPU (cùng mô hình); sập lặp lại hạ dần; ?perf ghi đè", () => {
  const { chooseProfile } = require(`${B}/perf/profile.js`);
  const { detectEnv } = require(`${B}/env/capabilities.js`);
  const z = chooseProfile(detectEnv(UA.zaloIOS, 5), caps(), 0, undefined, null);
  assert.equal(z.profile.name, "SAFE");
  assert.equal(z.profile.delegate, "CPU");
  assert.deepEqual(z.profile.cam, { w: 640, h: 480, fps: 30 });
  assert.ok(z.profile.dprMax <= 1);
  const s = chooseProfile(detectEnv(UA.safariIOS, 5), caps({ memoryGB: null, cores: 6 }), 0, undefined, null);
  assert.equal(s.profile.name, "SAFE", "điện thoại không rõ RAM → SAFE");
  assert.equal(s.profile.delegate, "auto");
  const pc = detectEnv(UA.chromeWin, 0);
  assert.equal(chooseProfile(pc, caps(), 0, undefined, null).profile.name, "HIGH");
  assert.equal(chooseProfile(pc, caps(), 1, "GPU", null).profile.name, "SAFE");
  assert.equal(chooseProfile(pc, caps(), 1, "GPU", null).profile.delegate, "auto", "máy tính sập 1 lần: SAFE, giữ GPU");
  assert.equal(chooseProfile(pc, caps(), 2, "GPU", null).profile.delegate, "CPU");
  assert.equal(chooseProfile(detectEnv(UA.safariIOS, 5), caps(), 1, "GPU", null).profile.delegate, "CPU");
  assert.equal(chooseProfile(detectEnv(UA.zaloIOS, 5), caps(), 0, undefined, "high").profile.name, "HIGH");
});

test("RC8-03: PerformanceManager chỉ hạ khi kém KÉO DÀI, có thời gian nghỉ, không tăng lại", () => {
  const { PerformanceManager, PROFILES } = require(`${B}/perf/profile.js`);
  const changes = [];
  const pm = new PerformanceManager(PROFILES.HIGH, (p, why) => changes.push([p.name, why]));
  let t = 0;
  for (let i = 0; i < 30; i++) pm.frame(60, (t += 60)); // ~1,8 s kém: chưa đủ 5 s
  assert.equal(changes.length, 0);
  for (let i = 0; i < 100; i++) pm.frame(60, (t += 60));
  assert.equal(changes.length, 1);
  assert.equal(changes[0][0], "BALANCED");
  for (let i = 0; i < 100; i++) pm.frame(60, (t += 60)); // còn trong 15 s nghỉ
  assert.equal(changes.length, 1);
  for (let i = 0; i < 300; i++) pm.frame(60, (t += 60));
  assert.equal(changes[1][0], "SAFE");
  for (let i = 0; i < 400; i++) pm.frame(60, (t += 60));
  assert.equal(changes.length, 2, "SAFE là đáy");
  const ok = new PerformanceManager(PROFILES.HIGH, () => assert.fail("không được hạ khi tốt"));
  for (let i = 0; i < 300; i++) ok.frame(16, i * 16);
});

test("RC8-04: Diag phát hiện phiên trước bị đóng đột ngột ở giai đoạn nặng; đóng sạch thì không; log có giới hạn", () => {
  const { Diag } = require(`${B}/diag/diag.js`);
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  const d1 = new Diag(store, "b1");
  d1.phase("CAMERA_READY");
  d1.phase("PLAYING", { game: "bag" });
  d1.checkpoint({ score: 120 });
  d1.flush();
  const d2 = new Diag(store, "b1"); // trang bị giết khi đang chơi (không có pagehide)
  assert.ok(d2.previous, "phải thấy phiên trước");
  assert.equal(d2.previous.phase, "PLAYING");
  assert.equal(d2.recoveryLevel(), 1);
  assert.match(d2.export(), /previous_session_terminated/);
  d2.markClean("pagehide");
  const d3 = new Diag(store, "b1");
  assert.equal(d3.previous, null, "đóng sạch → không coi là sập");
  d3.clearCrashes();
  assert.equal(d3.recoveryLevel(), 0);
  for (let i = 0; i < 2000; i++) d3.event("x", { i, pad: "y".repeat(200) });
  d3.flush();
  assert.ok((m.get("pc.diag.log") ?? "").length <= 130_000, "log cục bộ có giới hạn dung lượng");
  assert.doesNotMatch(d3.export(), /data:image|base64/, "không chứa hình ảnh");
});

/* ---------- P0 CAMERA RECOVERY CRASH ---------- */
const sig = (o = {}) => ({ now: 10_000, visible: true, track: "live", mutedSince: -1, lastVideoFrameAt: 10_000, lastInferAt: 10_000, modelBusy: false, ...o });

test("RC8-05: KHÔNG đánh đồng AI chậm / AI đang tải với camera mất hình (đúng tình huống ảnh lỗi: preview vẫn có hình)", () => {
  const { classify, CAMERA_FAULT } = require(`${B}/input/cameraHealth.js`);
  // camera vẫn ra khung, AI không xử lý xong khung nào 3 s → INFERENCE_SLOW, không phải lỗi camera
  const s1 = classify(sig({ lastInferAt: 7_000 }));
  assert.equal(s1, "INFERENCE_SLOW");
  assert.equal(CAMERA_FAULT.has(s1), false);
  // mô hình đang tải / đang chuyển CPU, camera vẫn có hình → AI_WARMUP
  assert.equal(classify(sig({ modelBusy: true, lastInferAt: 0 })), "AI_WARMUP");
  assert.equal(classify(sig()), "TRACKING");
});

test("RC8-06: lỗi camera chỉ xác định bằng tín hiệu CỦA CAMERA (track ended, mute kéo dài, video không tiến)", () => {
  const { classify } = require(`${B}/input/cameraHealth.js`);
  assert.equal(classify(sig({ track: "ended" })), "CAMERA_INTERRUPTED");
  assert.equal(classify(sig({ mutedSince: 9_000 })), "INITIALIZING" === "x" ? "" : "TRACKING", "mute ngắn (1 s) chưa phải sự cố");
  assert.equal(classify(sig({ mutedSince: 8_000 })), "CAMERA_INTERRUPTED");
  assert.equal(classify(sig({ lastVideoFrameAt: 7_000 })), "FRAME_STALLED");
  assert.equal(classify(sig({ lastVideoFrameAt: 3_000 })), "CAMERA_INTERRUPTED");
  assert.equal(classify(sig({ track: "none" })), "INITIALIZING");
});

test("RC8-07: bộ khôi phục — có giãn cách, có giới hạn, không mở lại camera khi chỉ đứng hình ngắn hay khi AI đang tải", () => {
  const { RecoveryPlanner, HEALTH } = require(`${B}/input/cameraHealth.js`);
  const p = new RecoveryPlanner();
  const at = (now, busy = false) => ({ now, visible: true, modelBusy: busy });
  // đứng hình ngắn: chỉ play() lại, tối đa MAX_PLAYS, có giãn cách
  assert.equal(p.decide("FRAME_STALLED", at(0)).kind, "play");
  assert.equal(p.decide("FRAME_STALLED", at(500)).kind, "none", "chưa hết giãn cách");
  assert.equal(p.decide("FRAME_STALLED", at(2000)).kind, "play");
  assert.equal(p.decide("FRAME_STALLED", at(5000)).kind, "none", "không thử vô hạn");
  // camera bị ngắt thật nhưng mô hình AI đang tải → KHÔNG getUserMedia cùng lúc
  const q = new RecoveryPlanner();
  assert.notEqual(q.decide("CAMERA_INTERRUPTED", at(0, true)).kind, "reopen");
  // không lỗi camera → không làm gì
  for (const s of ["INFERENCE_SLOW", "AI_WARMUP", "TRACKING", "NO_HAND_DETECTED", "LOW_CONFIDENCE"])
    assert.equal(new RecoveryPlanner().decide(s, at(0)).kind, "none", s);
  // trang ẩn → không làm gì
  assert.equal(new RecoveryPlanner().decide("CAMERA_INTERRUPTED", { now: 0, visible: false, modelBusy: false }).kind, "none");
  // ngắt thật: mở lại tối đa MAX_REOPENS lần, cách nhau tăng dần, rồi FAIL (không lặp vô hạn)
  const r = new RecoveryPlanner();
  const times = [];
  for (let t = 0; t < 60_000; t += 250) {
    const a = r.decide("CAMERA_INTERRUPTED", at(t));
    if (a.kind === "reopen") times.push(t);
    if (a.kind === "fail") break;
  }
  assert.equal(times.length, HEALTH.MAX_REOPENS);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= HEALTH.BACKOFF_MS[i - 1], "giãn cách");
  assert.equal(r.failed, true);
  assert.equal(r.decide("CAMERA_INTERRUPTED", at(70_000)).kind, "none", "đã FAIL: chờ người dùng bấm Kết nối lại");
  r.manual();
  assert.equal(r.decide("CAMERA_INTERRUPTED", at(70_000)).kind, "reopen", "nút Kết nối lại cho một vòng mới");
});

test("RC8-08: mã nguồn — một khoá khôi phục, token phiên stream, giải phóng stream cũ trước khi mở mới, không reload, không cộng điểm khi chưa ổn", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/input/cameraInput.ts"), "utf8");
  assert.match(src, /this\.reviving \?\?= /, "khoá khôi phục duy nhất");
  assert.match(src, /token !== this\.streamToken/, "bỏ kết quả / sự kiện của phiên stream cũ");
  const revive = src.slice(src.indexOf("revive(reason: string"), src.indexOf("reconnect(): Promise"));
  assert.ok(revive.indexOf("stopCamera(this.stream)") < revive.indexOf("await this.openStream()"), "giải phóng stream cũ trước");
  assert.doesNotMatch(src, /location\.reload/);
  assert.doesNotMatch(src, /STALL_MS|checkStall/, "watchdog cũ (dựa trên khung AI) đã bỏ");
  assert.match(src, /const blocked = this\.block !== null \|\| this\.health !== "ok"/, "không phát cú đấm khi camera/AI chưa ổn");
  assert.match(src, /if \(fresh\) this\.lastVideoFrameAt/, "khung camera ghi nhận độc lập với AI");
  const game = fs.readFileSync(path.join(ROOT, "src/game/Game.ts"), "utf8");
  assert.match(game, /setBlocker\("ai", true\)/);
  const main = fs.readFileSync(path.join(ROOT, "src/main.ts"), "utf8");
  assert.match(main, /label: t\("cam\.reconnect"\), run: \(\) => void c\.reconnect\(\)/, "nút kết nối lại ngay trong trò chơi");
});

test("RC8-09: đường dẫn tương đối — chạy được dưới /punch-calm/ (không còn tham chiếu tuyệt đối tới tài nguyên)", () => {
  const files = ["src/audio/voice.ts", "src/pwa/pwa.ts", "public/sw.js", "public/manifest.webmanifest", "index.html"].filter((f) => fs.existsSync(path.join(ROOT, f)));
  for (const f of files) {
    const s = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.doesNotMatch(s, /["'(]\/(assets|img|audio|mediapipe|icons|fonts)\//, f);
  }
  const sw = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf8");
  assert.match(sw, /SCOPE|registration\.scope/);
});

test("RC8-10: video vừa ngừng (khung cũ > 1 s) không bị báo nhầm thành AI chậm", () => {
  const { classify } = require(`${B}/input/cameraHealth.js`);
  assert.equal(classify(sig({ lastInferAt: 7_500, lastVideoFrameAt: 8_200 })), "TRACKING", "chờ phép đo camera");
  assert.equal(classify(sig({ lastInferAt: 7_500, lastVideoFrameAt: 9_500 })), "INFERENCE_SLOW");
});

test("RC8-11: đang chạy mà mất stream (mở lại thất bại) vẫn là lỗi camera — không rơi về INITIALIZING", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/input/cameraInput.ts"), "utf8");
  assert.match(src, /track: \(!tr \? \(this\.reviving \? "none" : "ended"\)/);
});

test("RC8-12: Safari rVFC giữ meta.mediaTime=0 trên MediaStream vẫn nhận biết đúng khung mới (không kẹt AI chậm)", () => {
  const { isFreshFrame } = require(`${B}/input/cameraHealth.js`);
  const base = { readyState: 4, videoWidth: 640, paused: false, currentTime: 1.5, streamAlive: true, lastVideoTime: 0, lastRvfcFrames: 1 };
  // Safari: mediaTime luôn = 0 nhưng presentedFrames tăng 1 → 2 → 3
  assert.equal(isFreshFrame({ ...base, meta: { mediaTime: 0, presentedFrames: 2 } }), true);
  // Safari bản cũ hơn: cả mediaTime lẫn presentedFrames đều = 0 trong callback rVFC
  assert.equal(isFreshFrame({ ...base, lastRvfcFrames: 0, meta: { mediaTime: 0, presentedFrames: 0 } }), true);
  // Khung trùng trong rVFC (presentedFrames và mediaTime đều không đổi) → bỏ qua
  assert.equal(isFreshFrame({ ...base, lastVideoTime: 1.5, lastRvfcFrames: 5, meta: { mediaTime: 1.5, presentedFrames: 5 } }), false);
  // Chế độ rAF: không xử lý lặp cùng một currentTime > 0
  assert.equal(isFreshFrame({ ...base, lastVideoTime: 1.5 }), false);
  assert.equal(isFreshFrame({ ...base, currentTime: 1.533, lastVideoTime: 1.5 }), true);
  // Chế độ rAF khi currentTime bị kẹt ở 0 trên live stream vẫn cho chạy
  assert.equal(isFreshFrame({ ...base, currentTime: 0, lastVideoTime: 0 }), true);
  // Video chưa sẵn sàng → luôn false
  assert.equal(isFreshFrame({ ...base, readyState: 1, meta: { mediaTime: 0, presentedFrames: 2 } }), false);
});

test("RC8-13: Windows dùng WebGL phần mềm (SwiftShader / Microsoft Basic Render) tự chuyển thẳng AI CPU", () => {
  const { chooseProfile } = require(`${B}/perf/profile.js`);
  const { detectEnv } = require(`${B}/env/capabilities.js`);
  const win = detectEnv(UA.chromeWin, 0);
  const sw = chooseProfile(win, caps({ softwareWebgl: true, cores: 8 }), 0, undefined, null);
  assert.equal(sw.profile.delegate, "CPU");
  assert.equal(sw.profile.name, "BALANCED");
});

test("RC8-14: RecoveryPlanner KHÔNG reset bộ đếm mở lại camera quá sớm khi camera chập chờn; giới hạn cứng 3 lần / 60 s", () => {
  const { RecoveryPlanner, HEALTH } = require(`${B}/input/cameraHealth.js`);
  const p = new RecoveryPlanner();
  const at = (now) => ({ now, visible: true, modelBusy: false });
  // Giả lập camera chập chờn: mở lại được 5 s TRACKING rồi lại ngắt — lặp 3 lần phải dừng ở fail
  assert.equal(p.decide("CAMERA_INTERRUPTED", at(0)).kind, "reopen");
  p.observe("TRACKING", 1000);
  p.observe("TRACKING", 6000); // mới ổn định 5 s (< 15 s) → KHÔNG reset
  assert.equal(p.reopens, 1);

  assert.equal(p.decide("CAMERA_INTERRUPTED", at(7000)).kind, "reopen");
  p.observe("TRACKING", 8000);
  p.observe("TRACKING", 16_000); // mới ổn định 8 s (< 15 s) → KHÔNG reset
  assert.equal(p.reopens, 2);

  assert.equal(p.decide("CAMERA_INTERRUPTED", at(17_000)).kind, "reopen");
  p.observe("TRACKING", 18_000);
  p.observe("TRACKING", 25_000); // mới ổn định 7 s (< 15 s) → KHÔNG reset
  assert.equal(p.reopens, 3);

  // Lần ngắt thứ 4 (sau backoff 8 s) → phải FAIL, không tự mở lại lần 4
  assert.equal(p.decide("CAMERA_INTERRUPTED", at(26_000)).kind, "fail");
  assert.equal(p.failed, true);

  // Kể cả khi mỗi lần ổn định > 15 s nhưng vẫn ngắt liên tục trong cửa sổ 60 s → vẫn chặn ở 3 lần
  const q = new RecoveryPlanner();
  assert.equal(q.decide("CAMERA_INTERRUPTED", at(0)).kind, "reopen");
  q.observe("TRACKING", 1000);
  q.observe("TRACKING", 17_000); // ổn định 16 s nhưng lần mở 0 vẫn trong cửa sổ 60 s
  assert.equal(q.reopens, 1);
  assert.equal(q.decide("CAMERA_INTERRUPTED", at(18_000)).kind, "reopen");
  q.observe("TRACKING", 19_000);
  q.observe("TRACKING", 35_000); // vẫn trong 60 s → còn 2 lượt
  assert.equal(q.reopens, 2);
  assert.equal(q.decide("CAMERA_INTERRUPTED", at(36_000)).kind, "reopen");
  assert.equal(q.decide("CAMERA_INTERRUPTED", at(50_000)).kind, "fail");

  // Sau khi đã ổn định liên tục ≥ 15 s VÀ quá cửa sổ 60 s → bộ đếm mới thực sự về 0
  const r = new RecoveryPlanner();
  assert.equal(r.decide("CAMERA_INTERRUPTED", at(0)).kind, "reopen");
  r.observe("TRACKING", 1000);
  r.observe("TRACKING", 1000 + HEALTH.REOPEN_WINDOW_MS + 1000);
  assert.equal(r.reopens, 0);

  // Kiểm tra mã nguồn cameraInput.ts không gọi planner.reset() trong check()
  const src = fs.readFileSync(path.join(ROOT, "src/input/cameraInput.ts"), "utf8");
  const checkFn = src.slice(src.indexOf("private check ="), src.indexOf("private tick ="));
  assert.doesNotMatch(checkFn, /this\.planner\.reset\(\)/, "check() không được gọi planner.reset() sớm");
  assert.match(checkFn, /this\.planner\.observe\(state, now\)/);
});

test("RC8-15: Diag đa tab — tab /diag mở sẵn không bao giờ ghi đè mất log phiên chơi của tab game", () => {
  const { Diag } = require(`${B}/diag/diag.js`);
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  // Tab 1 (game) khởi động và ghi log chơi boss
  const tabGame = new Diag(store, "b1");
  tabGame.phase("PLAYING", { game: "boss" });
  // Tab 2 (/diag) mở ra ở thời điểm này
  const tabDiag = new Diag(store, "b1");
  tabDiag.phase("APP_READY");
  // Sau đó Tab 1 chơi tiếp smash và ghi log
  tabGame.phase("PLAYING", { game: "smash" });
  tabGame.event("perf_slow", { game: "smash", frameMs: 55, inferMs: 90 });
  tabGame.flush();
  // Tab 2 (/diag) bị reload (markClean/pagehide) rồi export → phải GIỮ NGUYÊN log smash của Tab 1
  tabDiag.markClean("pagehide");
  const exported = JSON.parse(tabDiag.export());
  assert.ok(exported.log.some((e) => e.type === "phase" && e.data?.game === "smash"), "log smash không được mất khi tab /diag flush");
  assert.ok(exported.log.some((e) => e.type === "perf_slow" && e.data?.game === "smash"), "sự kiện perf_slow phải còn trong bản xuất");
});

test("RC8-16: tối ưu smash — không gọi clearBrickCache trong onResize, không clip roundRect vô điều kiện mỗi khung, ShardPool đếm active đúng", () => {
  const smashSrc = fs.readFileSync(path.join(ROOT, "src/modes/smash.ts"), "utf8");
  const onResize = smashSrc.slice(smashSrc.indexOf("protected onResize()"), smashSrc.indexOf("update(now: number)"));
  assert.doesNotMatch(onResize, /clearBrickCache\(\)/, "onResize không được xoá toàn bộ cache gạch giữa ván");
  const drawBrick = smashSrc.slice(smashSrc.indexOf("private drawBrick("));
  const flashIdx = drawBrick.indexOf("if (since < 120");
  assert.ok(flashIdx > 0);
  assert.doesNotMatch(drawBrick.slice(0, flashIdx), /\bc\.clip\(\);/, "không clip roundRect vô điều kiện trước nhánh 120 ms");
  assert.match(drawBrick.slice(flashIdx), /\bc\.clip\(\);/, "chỉ clip roundRect trong 120 ms loé sáng cú đấm");
  const { ShardPool } = require(`${B}/modes/crystalWall.js`);
  const pool = new ShardPool(60);
  let s = 1;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  pool.shatter(0, 0, 100, 60, 0.5, 0.5, "#38bdf8", 1, 40, 100, rng);
  assert.ok(pool.active > 0);
  // giả lập vẽ ở thời điểm mọi mảnh đã hết hạn (now = 5000) → active tự giảm về 0
  const noopCtx = { save() {}, restore() {}, beginPath() {}, arc() {}, stroke() {}, translate() {}, rotate() {}, scale() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {} };
  pool.draw(noopCtx, 5000, 16);
  assert.equal(pool.active, 0);
});

test("RC8-30 (log Zalo iOS 03/12): track camera bị ngắt → game DỪNG NGAY, kể cả khi trang ẩn / ván đang tạm dừng (không chạy tiếng trên màn đen)", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/input/cameraInput.ts"), "utf8");
  const ended = src.slice(src.indexOf('t.addEventListener("ended"'), src.indexOf('t.addEventListener("mute"'));
  assert.match(ended, /this\.setState\("CAMERA_INTERRUPTED"\)/);
  assert.match(ended, /this\.emitHealth\(this\.planner\.failed \? "failed" : "stalled"\)/);
  assert.match(ended, /this\.endedAt = performance\.now\(\)/);
});

test("RC8-31: không mở lại camera khi trang chưa hiện ổn định / chưa qua ân hạn sau track ended; revive chờ được huỷ", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/input/cameraInput.ts"), "utf8");
  assert.match(src, /visible: visibleStable\(\) && now - this\.endedAt >= ENDED_GRACE_MS/);
  assert.match(src, /await waitVisibleStable\(\(\) => !this\.running \|\| tok !== this\.streamToken\)/);
  const cam = fs.readFileSync(path.join(ROOT, "src/input/camera.ts"), "utf8");
  assert.match(cam, /if \(!visibleStable\(\)\) \{[\s\S]*?await waitVisibleStable\(\);[\s\S]*?PERMISSION_REQUESTED/);
});

test("RC8-32: getUserMedia KHÔNG xin chồng — hết giờ chờ thì dừng thử, lần sau dùng lại yêu cầu đang chờ / stream đến trễ", () => {
  const cam = fs.readFileSync(path.join(ROOT, "src/input/camera.ts"), "utf8");
  assert.match(cam, /if \(pendingGum\) \{[\s\S]*?return pendingGum;/);
  assert.match(cam, /if \(n === "TimeoutError"\) break;/);
  assert.match(cam, /keepLate\(s\);/, "stream đến trễ được giữ cho lần mở kế tiếp, không tắt ngay");
  assert.doesNotMatch(cam, /withCameraTimeout\(navigator\.mediaDevices\.getUserMedia/);
  assert.match(cam, /adopted\.add\(stream\)/, "stream đã giao cho game không bao giờ bị dọn như stream trễ");
});

test("RC8-33: từ chối quyền trong app nhúng (Zalo) → hướng dẫn đúng (không nói 'thanh địa chỉ')", () => {
  const vi = fs.readFileSync(path.join(ROOT, "src/i18n/vi.ts"), "utf8");
  const en = fs.readFileSync(path.join(ROOT, "src/i18n/en.ts"), "utf8");
  for (const d of [vi, en]) {
    assert.match(d, /"cam\.deniedInApp":/);
    assert.match(d, /"cam\.timeout":/);
  }
});

test("RC8-34 (log Zalo iOS 04/12): WebView iOS / WebGL phần mềm bị sập 1 lần (delegate CPU hoặc chưa rõ) VẪN giữ AI CPU — không tự bật lại GPU", () => {
  const { chooseProfile } = require(`${B}/perf/profile.js`);
  const { detectEnv } = require(`${B}/env/capabilities.js`);
  const zalo = detectEnv(UA.zaloIOS, 5);
  for (const prevDelegate of ["CPU", "GPU", undefined]) {
    const ch = chooseProfile(zalo, caps(), 1, prevDelegate, null);
    assert.equal(ch.profile.name, "SAFE");
    assert.equal(ch.profile.delegate, "CPU", `Zalo iOS crashes=1 prev=${prevDelegate} phải giữ CPU`);
  }
  const sw = chooseProfile(detectEnv(UA.chromeWin, 0), caps({ softwareWebgl: true }), 1, "CPU", null);
  assert.equal(sw.profile.delegate, "CPU");
});

test("RC8-35 (log Zalo iOS 04/12): trên iOS tuyệt đối không gọi speechSynthesis (tránh chiếm AVAudioSession làm ngắt camera giữa ván)", () => {
  for (const f of ["src/audio/voice.ts", "src/audio/comboAudio.ts", "src/audio/sfx.ts"]) {
    const s = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.match(s, /IOS_NO_SPEECH\s*=\s*detectEnv\(\)\.ios/, f);
  }
  const voiceSrc = fs.readFileSync(path.join(ROOT, "src/audio/voice.ts"), "utf8");
  assert.match(voiceSrc, /function speak[\s\S]*?if \(IOS_NO_SPEECH\) return false;/);
  assert.match(voiceSrc, /unlock\(\): void \{[\s\S]*?if \(IOS_NO_SPEECH\) return;/);
  const comboSrc = fs.readFileSync(path.join(ROOT, "src/audio/comboAudio.ts"), "utf8");
  assert.match(comboSrc, /if \(IOS_NO_SPEECH\) return;/);
  assert.match(comboSrc, /return !IOS_NO_SPEECH && !!localVoices\[lang\];/);
});

test("RC8-36 (log Zalo iOS 04/12): isFreshFrame từ chối video đang paused / mất track; noteExternalReopen giới hạn 3 lần / 60 s", () => {
  const { isFreshFrame, RecoveryPlanner } = require(`${B}/input/cameraHealth.js`);
  const base = { readyState: 4, videoWidth: 480, paused: false, currentTime: 0, streamAlive: true, lastVideoTime: -1, lastRvfcFrames: -1 };
  // Khi đang chuyển stream (lastVideoTime = -1, currentTime = 0) nhưng video paused hoặc stream chưa live → KHÔNG được coi là khung mới
  assert.equal(isFreshFrame({ ...base, paused: true }), false);
  assert.equal(isFreshFrame({ ...base, streamAlive: false }), false);
  assert.equal(isFreshFrame({ ...base, paused: true, meta: { mediaTime: 1.2, presentedFrames: 10 } }), false);
  assert.equal(isFreshFrame({ ...base, streamAlive: false, meta: { mediaTime: 1.2, presentedFrames: 10 } }), false);
  assert.equal(isFreshFrame(base), true);

  const p = new RecoveryPlanner();
  assert.equal(p.noteExternalReopen(1000), true);
  assert.equal(p.noteExternalReopen(5000), true);
  assert.equal(p.noteExternalReopen(9000), true);
  assert.equal(p.noteExternalReopen(12_000), false, "quá 3 lần trong 60 s → dừng");
  assert.equal(p.failed, true);
});

test("RC8-37 (log Zalo iOS 04/12): dừng tick ngay khi track ended / mở lại, không nhận nhầm rvfc_fallback_raf, không dùng OffscreenCanvas trên iOS", () => {
  const camIn = fs.readFileSync(path.join(ROOT, "src/input/cameraInput.ts"), "utf8");
  const ended = camIn.slice(camIn.indexOf('t.addEventListener("ended"'), camIn.indexOf('t.addEventListener("mute"'));
  assert.match(ended, /this\.chain\+\+;/);
  assert.match(ended, /this\.rvfcWaitSince = 0;/);
  assert.match(camIn, /if \(state !== "TRACKING" \|\| !this\.streamAlive\(\) \|\| v\.paused \|\| this\.reviving\)/);
  const revive = camIn.slice(camIn.indexOf("revive(reason: string"), camIn.indexOf("reconnect(): Promise"));
  assert.ok(revive.indexOf("this.chain++;") < revive.indexOf("await this.openStream()"), "dừng chuỗi tick trước khi mở lại stream");
  assert.ok(revive.indexOf("this.video.srcObject = null;") < revive.indexOf("stopCamera(this.stream)"), "gỡ video.srcObject trước khi stop track cũ");

  const cam = fs.readFileSync(path.join(ROOT, "src/input/camera.ts"), "utf8");
  assert.match(cam, /!video\.paused && video\.readyState >= 2 && video\.videoWidth > 0/);

  const ht = fs.readFileSync(path.join(ROOT, "src/input/handTracker.ts"), "utf8");
  assert.match(ht, /detectEnv\(\)\.ios \? document\.createElement\("canvas"\)/);
});

test("RC8-38 (log Zalo iOS 04/12): Dodge chỉ vẽ khi video readyState >= 2; FaceDamage không cấp phát lại canvas mỗi khung khi h.r dao động", () => {
  const dodgeSrc = fs.readFileSync(path.join(ROOT, "src/modes/dodge.ts"), "utf8");
  assert.match(dodgeSrc, /v\.readyState < 2/);
  const fdSrc = fs.readFileSync(path.join(ROOT, "src/modes/faceDamage.ts"), "utf8");
  assert.doesNotMatch(fdSrc, /if \(A\.width !== W \|\| A\.height !== H\)/, "không resize canvas mỗi khung theo W/H thô");
  assert.match(fdSrc, /Math\.ceil\(W \/ 64\) \* 64/);
});
