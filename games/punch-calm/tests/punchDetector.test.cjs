// Kiểm thử bộ nhận diện cú đấm bằng chuỗi vị trí tay tổng hợp (KHÔNG thay cho kiểm thử camera thật).
const test = require("node:test");
const assert = require("node:assert/strict");
const { PunchDetector } = require("../.test-build/input/punchDetector.js");

const FPS = 30;
const DT = 1000 / FPS;

/** Chạy một quỹ đạo: path(t) → {x,y,size} (tỉ lệ màn hình), trả về các cú đấm */
function run(det, key, t0, t1, path, step = DT) {
  const hits = [];
  for (let t = t0; t <= t1; t += step) {
    const p = path(t);
    if (!p) continue; // mất dấu tay
    const h = det.push(key, { t, ...p });
    if (h) hits.push({ t, ...h });
  }
  return hits;
}

test("tay đứng yên / giơ tay chậm / rung nhẹ: không tính cú đấm", () => {
  assert.equal(run(new PunchDetector(), "r", 0, 3000, () => ({ x: 0.5, y: 0.5, size: 0.1 })).length, 0);
  // giơ tay từ dưới lên trong 1,5 giây
  assert.equal(run(new PunchDetector(), "r", 0, 1500, (t) => ({ x: 0.5, y: 0.8 - (0.4 * t) / 1500, size: 0.1 })).length, 0);
  assert.equal(run(new PunchDetector(), "r", 0, 3000, (t) => ({ x: 0.5 + 0.01 * Math.sin(t / 30), y: 0.5, size: 0.1 })).length, 0);
  // thu tay về từ từ (tay nhỏ lại)
  assert.equal(run(new PunchDetector(), "r", 0, 1000, (t) => ({ x: 0.5, y: 0.5, size: 0.15 - (0.05 * t) / 1000 })).length, 0);
});

test("đấm nhanh một cú: đúng 1 cú", () => {
  const d = new PunchDetector();
  // tay lao 0.4 màn hình trong 150 ms rồi dừng
  const hits = run(d, "r", 0, 1000, (t) => {
    const k = Math.min(1, Math.max(0, (t - 200) / 150));
    return { x: 0.3 + 0.4 * k, y: 0.5, size: 0.1 };
  });
  assert.equal(hits.length, 1);
});

test("đấm thẳng vào camera (tay to lên nhanh): đúng 1 cú", () => {
  const d = new PunchDetector();
  const hits = run(d, "r", 0, 1000, (t) => {
    const k = Math.min(1, Math.max(0, (t - 200) / 150));
    return { x: 0.5, y: 0.5, size: 0.08 * (1 + 1.2 * k) };
  });
  assert.equal(hits.length, 1);
});

test("một cú dài (tay lao liên tục 400 ms): không bị đếm thành nhiều cú", () => {
  const d = new PunchDetector();
  const hits = run(d, "r", 0, 1200, (t) => {
    const k = Math.min(1, Math.max(0, (t - 100) / 400));
    return { x: 0.1 + 0.8 * k, y: 0.5, size: 0.1 };
  });
  assert.equal(hits.length, 1);
});

test("đấm – thu – đấm liên tục (~4 cú/giây): đếm đủ từng cú", () => {
  const d = new PunchDetector();
  // mỗi chu kỳ 250 ms: 100 ms đấm ra, 100 ms thu về, 50 ms nghỉ
  const hits = run(d, "r", 0, 2000, (t) => {
    const c = t % 250;
    const k = c < 100 ? c / 100 : c < 200 ? 1 - (c - 100) / 100 : 0;
    return { x: 0.35 + 0.3 * k, y: 0.5, size: 0.1 };
  });
  assert.ok(hits.length >= 7 && hits.length <= 8, `${hits.length} cú`);
});

test("hai tay đấm cùng lúc: mỗi tay một cú, độc lập", () => {
  const d = new PunchDetector();
  const path = (dir) => (t) => {
    const k = Math.min(1, Math.max(0, (t - 200) / 150));
    return { x: 0.5 + dir * 0.35 * k, y: 0.5, size: 0.1 };
  };
  const hits = [];
  for (let t = 0; t <= 1000; t += DT) {
    for (const [key, p] of [["l", path(-1)], ["r", path(1)]]) {
      const h = d.push(key, { t, ...p(t) });
      if (h) hits.push(h.key);
    }
  }
  assert.deepEqual(hits.sort(), ["l", "r"]);
});

test("mất dấu tay ngắn (≤ 2 khung) vẫn bắt được cú đấm", () => {
  const d = new PunchDetector();
  const hits = run(d, "r", 0, 1000, (t) => {
    if (t > 230 && t < 300) return null; // mất 2 khung giữa cú đấm
    const k = Math.min(1, Math.max(0, (t - 200) / 150));
    return { x: 0.3 + 0.4 * k, y: 0.5, size: 0.1 };
  });
  assert.equal(hits.length, 1);
});

test("tay biến mất lâu rồi hiện ở chỗ khác: KHÔNG tính là cú đấm (không nối quỹ đạo qua khoảng mất dấu)", () => {
  const d = new PunchDetector();
  const hits = run(d, "r", 0, 1500, (t) => {
    if (t > 300 && t < 900) return null;
    return { x: t < 600 ? 0.2 : 0.8, y: 0.5, size: 0.1 };
  });
  assert.equal(hits.length, 0);
});

test("khung hình thưa (15 FPS): vẫn bắt được, nhưng không đưa quỹ đạo quét nếu khung cách quá xa", () => {
  const d = new PunchDetector();
  const hits = run(
    d,
    "r",
    0,
    1000,
    (t) => {
      const k = Math.min(1, Math.max(0, (t - 200) / 150));
      return { x: 0.3 + 0.4 * k, y: 0.5, size: 0.1 };
    },
    1000 / 15,
  );
  assert.equal(hits.length, 1);
  const d2 = new PunchDetector();
  const hits2 = run(d2, "r", 0, 1000, (t) => {
    const k = Math.min(1, Math.max(0, (t - 200) / 150));
    return { x: 0.3 + 0.4 * k, y: 0.5, size: 0.1 };
  });
  assert.ok(hits2[0].from, "30 FPS: có quỹ đạo tin cậy");
});
