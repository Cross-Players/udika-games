// v0.9.0-rc.7 — chặn yêu cầu ra Internet (mã RC7-xx)
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";

test("RC7-01: telemetry MediaPipe (odml.pa.googleapis.com) LUÔN bị chặn; bản offline chỉ cho mạng nội bộ", () => {
  const { allowUrl, isPrivateHost } = require(`${B}/net/netGuard.js`);
  const base = "http://192.168.1.4:8780/";
  assert.equal(allowUrl("https://odml.pa.googleapis.com/v1/log", base, false), false, "bản web cũng chặn telemetry");
  assert.equal(allowUrl("https://odml.pa.googleapis.com/v1/log", base, true), false);
  assert.equal(allowUrl("https://example.com/x.js", base, false), true, "bản web: không chặn chung");
  assert.equal(allowUrl("https://storage.googleapis.com/m.task", base, true), false, "bản offline: chặn mọi địa chỉ Internet");
  for (const u of ["/mediapipe/hand_landmarker.task", "http://localhost:8780/a", "https://192.168.1.4:8443/arena/netinfo", "http://10.0.0.5:8780/", "http://172.20.1.1/", "http://may-chu.local:8780/", "data:text/plain,1", "blob:http://localhost/1"])
    assert.equal(allowUrl(u, base, true), true, u);
  assert.equal(isPrivateHost("8.8.8.8"), false);
  assert.equal(isPrivateHost("172.32.0.1"), false);
  assert.equal(isPrivateHost("127.0.0.1"), true);
});

test("RC7-02: bộ chặn bọc fetch — yêu cầu bị chặn trả lỗi NGAY (không chờ mạng) và được đếm; yêu cầu nội bộ đi bình thường", async () => {
  const { installNetGuard, netGuardStats } = require(`${B}/net/netGuard.js`);
  const calls = [];
  const fake = { fetch: async (u) => (calls.push(String(u)), { ok: true }) };
  installNetGuard(true, fake);
  installNetGuard(true, fake); // gọi lần 2 không bọc chồng
  const t0 = Date.now();
  await assert.rejects(fake.fetch("https://odml.pa.googleapis.com/v1/log", { method: "POST" }));
  await assert.rejects(fake.fetch("https://cdn.jsdelivr.net/x.wasm"));
  assert.ok(Date.now() - t0 < 50);
  await fake.fetch("http://localhost:8780/arena/health");
  assert.deepEqual(calls, ["http://localhost:8780/arena/health"]);
  assert.equal(netGuardStats.blocked, 2);
});
