// v0.9.0-rc.3 — đồ hoạ & game feel (mã RC3-xx)
const test = require("node:test");
const assert = require("node:assert/strict");
const B = "../.test-build";

test("RC3-01: va chạm theo chất liệu — mọi loại đều chạy, số hạt không vượt trần khi đấm dồn (2 tay, 500 cú)", () => {
  const { Fx } = require(`${B}/modes/fx.js`);
  const fx = new Fx();
  for (let i = 0; i < 500; i++) for (const m of ["leather", "metal", "energy", "item", "cartoon", "crystal"]) fx.impact(m, 100, 100, "#f00", i, i % 2 ? 1 : -1, i % 7 === 0);
  assert.ok(fx.parts.length <= 90, `parts=${fx.parts.length}`);
  assert.ok(fx.rings.length <= 8);
  fx.toCounter(10, 10, 200, 20, "#ffc53d", 0, 100);
  assert.ok(fx.flyers.length <= 24);
  fx.clear();
  assert.equal(fx.parts.length + fx.flyers.length, 0, "hết ván: dọn sạch hiệu ứng");
});

test("RC3-02: Chế độ chờ sự kiện MẶC ĐỊNH TẮT; dữ liệu lưu sai → tắt, thời gian chờ kẹp 20–600 s", () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
  const { loadAttract, saveAttract } = require(`${B}/ui/attract.js`);
  assert.deepEqual(loadAttract(), { on: false, idleS: 60, board: false });
  store["punchcalm.attract"] = "{broken";
  assert.equal(loadAttract().on, false);
  saveAttract({ on: true, idleS: 5, board: true });
  assert.equal(loadAttract().idleS, 20);
  store["punchcalm.attract"] = JSON.stringify({ on: "yes", idleS: 99999 });
  assert.equal(loadAttract().on, false, "chỉ true thật mới bật");
  assert.equal(loadAttract().idleS, 600);
  delete globalThis.localStorage;
});
