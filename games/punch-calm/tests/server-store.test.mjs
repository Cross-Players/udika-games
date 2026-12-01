// rc.4 — lưu trữ máy chủ cục bộ, đường dẫn an toàn, chứng chỉ LAN.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { Store, safeJoin } from "../server/store.mjs";
import { loadOrCreateCA, issueServerCert, mobileconfig } from "../server/certs.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "pcst-"));
const until = async (f, ms = 3000) => {
  const t = Date.now();
  while (!f()) {
    if (Date.now() - t > ms) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 10));
  }
};

test("ST-01: 500 bản ghi đồng thời → không xen dòng, đủ 500, thứ tự giữ nguyên", async () => {
  const s = new Store(tmp(), { log: () => {} });
  for (let i = 0; i < 500; i++) s.append("r.jsonl", { i, pad: "x".repeat(i % 50) }, i % 7 === 0);
  await until(() => s.queue.length === 0);
  const rows = s.readLines("r.jsonl");
  assert.equal(rows.length, 500);
  assert.deepEqual(
    rows.map((r) => r.i),
    [...Array(500).keys()],
  );
});

test("ST-02: dòng hỏng (mất điện giữa lúc ghi) bị bỏ qua, các dòng còn lại vẫn đọc được", () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, "r.jsonl"), '{"a":1}\n{"a":2\n{"a":3}\n\u0000\u0000\n');
  const s = new Store(d, { log: () => {} });
  assert.deepEqual(
    s.readLines("r.jsonl").map((r) => r.a),
    [1, 3],
  );
});

test("ST-03: lỗi ghi (ổ đầy / mất quyền) → giữ trong bộ nhớ, báo degraded, vẫn xuất hiện khi đọc, tự ghi lại khi hết lỗi", async () => {
  const d = tmp();
  const s = new Store(d, { log: () => {} });
  fs.mkdirSync(path.join(d, "r.jsonl")); // giả lập tệp không ghi được (EISDIR)
  s.append("r.jsonl", { k: "KQ-1" }, true);
  await until(() => s.lastError);
  assert.equal(s.healthy, false);
  assert.equal(s.status().pending, 1);
  // kết quả chưa ghi xuống đĩa vẫn có trong bảng xếp hạng
  assert.ok(s.readLines("r.jsonl").some((r) => r.k === "KQ-1"));
  fs.rmdirSync(path.join(d, "r.jsonl")); // "giải phóng ổ đĩa"
  s.flush();
  await until(() => s.queue.length === 0);
  assert.equal(s.healthy, true);
  assert.ok(fs.readFileSync(path.join(d, "r.jsonl"), "utf8").includes("KQ-1"));
});

test("ST-04: rooms.json hỏng → cất sang *.corrupt-*, khởi động sạch; ghi nguyên tử không để lại tệp dở", async () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, "rooms.json"), '[{"code":"12');
  const s = new Store(d, { log: () => {} });
  assert.equal(s.readJson("rooms.json"), null);
  assert.ok(fs.readdirSync(d).some((f) => f.startsWith("rooms.json.corrupt-")));
  await new Promise((r) => s.writeAtomic("rooms.json", JSON.stringify([{ code: "123456" }]), r));
  assert.deepEqual(s.readJson("rooms.json"), [{ code: "123456" }]);
  assert.ok(!fs.existsSync(path.join(d, "rooms.json.tmp")));
});

test("ST-05: tắt máy chủ → drainSync ghi hết bản ghi còn chờ", () => {
  const d = tmp();
  const s = new Store(d, { log: () => {} });
  s.busy = true; // giả lập đang bận ghi bất đồng bộ
  s.append("r.jsonl", { z: 1 });
  s.append("r.jsonl", { z: 2 });
  s.drainSync();
  assert.equal(fs.readFileSync(path.join(d, "r.jsonl"), "utf8").trim().split("\n").length, 2);
});

test("ST-06: safeJoin — chặn ../, %00, đường dẫn tuyệt đối, \\\\ của Windows, thư mục anh em cùng tiền tố", () => {
  const root = tmp();
  assert.equal(safeJoin(root, "/index.html"), path.join(root, "index.html"));
  assert.equal(safeJoin(root, "/a/b/c.js"), path.join(root, "a/b/c.js"));
  const inside = (f) => f === null || (!path.relative(root, f).startsWith("..") && !path.isAbsolute(path.relative(root, f)));
  for (const bad of ["/../x", "/a/../../x", "/..\\..\\x", `/../${path.basename(root)}-evil/x`, "/../../../../etc/passwd"]) assert.ok(inside(safeJoin(root, bad)), bad);
  assert.equal(safeJoin(root, "/x\0.html"), null);
  // tiền tố giống nhưng là thư mục khác — startsWith cũ để lọt
  const sib = root + "-evil";
  assert.ok(!String(safeJoin(root, "/../" + path.basename(sib) + "/a")).startsWith(sib));
});

test("ST-07: CA nội bộ + chứng chỉ máy chủ: ký đúng, có IP LAN trong SAN, ≤ 397 ngày, CA dùng lại khi khởi động lại", () => {
  const d = tmp();
  const ca = loadOrCreateCA(d);
  assert.ok(ca.created);
  const leaf = issueServerCert(ca, ["localhost", "127.0.0.1", "192.168.1.23"]);
  const x = new crypto.X509Certificate(leaf.cert.split("-----END CERTIFICATE-----")[0] + "-----END CERTIFICATE-----\n");
  const caX = new crypto.X509Certificate(ca.certPem);
  assert.ok(x.verify(caX.publicKey));
  assert.ok(x.checkIP("192.168.1.23"));
  assert.ok(x.checkHost("localhost"));
  const days = (new Date(x.validTo) - new Date(x.validFrom)) / 864e5;
  assert.ok(days <= 397, String(days));
  assert.ok(caX.ca);
  const mode = fs.statSync(path.join(d, "punchcalm-ca.key.pem")).mode & 0o777;
  if (process.platform !== "win32") assert.equal(mode, 0o600);
  const again = loadOrCreateCA(d);
  assert.equal(again.created, false);
  assert.equal(again.certPem, ca.certPem);
  assert.ok(mobileconfig(ca).includes(ca.der.toString("base64")));
});
