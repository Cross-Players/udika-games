// SHOW CONTROL — PREVIEW / PROGRAM / TAKE, quyền, chống lặp, LED không bao giờ nhận bản nháp.
import test from "node:test";
import assert from "node:assert/strict";
import { ShowControl } from "../server/show.mjs";
import { Arena } from "../server/arena.mjs";

function rig() {
  let t = 1_000_000;
  const out = new Map();
  const arena = new Arena({ now: () => t, send: () => {} });
  const sc = new ShowControl({ now: () => t, arena, send: (id, m) => (out.get(id) ?? out.set(id, []).get(id)).push(m), pins: { admin: "999999", operator: "111111", referee: "222222" } });
  let n = 0;
  const conn = (role, pin, name) => {
    const id = ++n;
    sc.connect(id);
    sc.handle(id, JSON.stringify({ t: "hello", role, pin, name, clientId: `${role}-${id}` }));
    let k = 0;
    return {
      id,
      msgs: () => out.get(id) ?? [],
      last: (t2) => [...(out.get(id) ?? [])].reverse().find((m) => m.t === t2),
      cmd: (op, args = {}, id2) => {
        const cid = id2 ?? `k${++k}`;
        sc.handle(id, JSON.stringify({ t: "cmd", id: cid, op, args }));
        return [...out.get(id)].reverse().find((m) => (m.t === "ack" || m.t === "nack") && m.id === cid);
      },
    };
  };
  return { sc, arena, conn, adv: (ms) => (t += ms), out };
}

test("SC-01: LED không bao giờ nhận bản nháp; sửa logo / tên đội / cảnh chỉ đổi PREVIEW, LED không đổi trước TAKE", () => {
  const { conn } = rig();
  const led = conn("display");
  const op = conn("operator", "111111", "KTV1");
  assert.equal(op.cmd("claim").ok, true);
  const before = JSON.stringify(led.last("state").program);
  const n0 = led.msgs().length;
  const r = op.cmd("draft.set", { scene: "teams", p: { teams: [{ name: "ĐỘI BÍ MẬT", color: "#ff0000" }, { name: "B", color: "#00ff00" }], title: "TIÊU ĐỀ NHÁP" } });
  assert.equal(r.ok, true);
  // LED có nhận bản cập nhật (rev tăng) nhưng chương trình y nguyên, và KHÔNG có dữ liệu nháp ở bất kỳ đâu
  const allLed = JSON.stringify(led.msgs().slice(n0));
  assert.ok(!allLed.includes("ĐỘI BÍ MẬT") && !allLed.includes("TIÊU ĐỀ NHÁP"));
  assert.equal(JSON.stringify(led.last("state").program), before);
  assert.equal(led.last("state").draft, undefined);
  // TAKE → LED đổi đúng nội dung đã xác nhận
  const take = op.cmd("take", { draftRev: r.draftRev });
  assert.equal(take.ok, true);
  assert.equal(led.last("state").program.scene, "teams");
  assert.equal(led.last("state").program.p.teams[0].name, "ĐỘI BÍ MẬT");
});

test("SC-02: TAKE lặp / lệnh trùng id → không thực thi lần hai; TAKE bản nháp cũ (người khác vừa sửa) → từ chối", () => {
  const { conn } = rig();
  const op = conn("operator", "111111", "KTV1");
  op.cmd("claim");
  const d = op.cmd("draft.set", { scene: "leaderboard" });
  const t1 = op.cmd("take", { draftRev: d.draftRev }, "TAKE-1");
  const rev1 = t1.rev;
  const dup = op.cmd("take", { draftRev: d.draftRev }, "TAKE-1");
  assert.equal(dup.dup, true);
  assert.equal(dup.rev, rev1);
  const again = op.cmd("take", { draftRev: d.draftRev });
  assert.equal(again.noop, true);
  op.cmd("draft.set", { p: { title: "mới" } });
  assert.equal(op.cmd("take", { draftRev: d.draftRev }).code, "stale");
});

test("SC-03: quyền ở máy chủ — sai PIN bị từ chối; LED / trọng tài không điều khiển chương trình; 2 kỹ thuật viên không ghi đè nhau", () => {
  const { conn, adv } = rig();
  const bad = conn("operator", "000000");
  assert.equal(bad.last("denied").code, "bad_pin");
  const led = conn("display");
  assert.equal(led.cmd("take", { draftRev: 0 }).code, "forbidden");
  assert.equal(led.cmd("display.blackout", { on: true }).code, "forbidden");
  const ref = conn("referee", "222222");
  assert.equal(ref.cmd("match.end").code, "forbidden");
  const a = conn("operator", "111111", "KTV A");
  const b = conn("operator", "111111", "KTV B");
  assert.equal(a.cmd("claim").ok, true);
  const nb = b.cmd("claim");
  assert.equal(nb.code, "lease_held");
  assert.equal(nb.holder, "KTV A");
  assert.equal(b.cmd("draft.set", { scene: "end" }).code, "lease_held");
  assert.equal(b.cmd("takeover").code, "lease_held"); // operator không giật quyền khi quyền cũ còn hạn
  // A im lặng 31 s → quyền hết hạn, B nhận được
  adv(31_000);
  assert.equal(b.cmd("claim").ok, true);
  assert.equal(a.cmd("draft.set", { scene: "end" }).code, "lease_held");
  // ADMIN giành quyền ngay
  const adm = conn("admin", "999999", "ADMIN");
  assert.equal(adm.cmd("takeover").ok, true);
  assert.equal(b.cmd("draft.set", { scene: "end" }).code, "lease_held");
});

test("SC-04: giữ hình / blackout chỉ là cờ LED, không đổi chương trình; khôi phục giữ nguyên cảnh và trạng thái giữ hình", () => {
  const { conn } = rig();
  const led = conn("display");
  const op = conn("operator", "111111");
  op.cmd("claim");
  const d = op.cmd("draft.set", { scene: "welcome" });
  op.cmd("take", { draftRev: d.draftRev });
  op.cmd("display.freeze", { on: true });
  op.cmd("display.blackout", { on: true });
  let st = led.last("state");
  assert.deepEqual([st.flags.frozen, st.flags.blackout, st.program.scene], [true, true, "welcome"]);
  op.cmd("display.blackout", { on: false });
  st = led.last("state");
  assert.deepEqual([st.flags.frozen, st.flags.blackout, st.program.scene], [true, false, "welcome"]);
});

test("SC-05: START/PAUSE/RESUME/END Arena qua bàn điều khiển; END cần xác nhận 2 bước; điểm không nhận khi tạm dừng / sau chốt", () => {
  const { conn, arena, adv } = rig();
  // dựng phòng 2 người sẵn sàng
  const sent = [];
  arena.sendRaw = (id, m) => sent.push([id, m]);
  arena.connect(1);
  arena.handle(1, JSON.stringify({ t: "hello", name: "A", create: { name: "R", settings: { format: "duel", durationS: 30 } } }));
  const code = [...arena.rooms.keys()][0];
  arena.connect(2);
  arena.handle(2, JSON.stringify({ t: "hello", name: "B", room: code }));
  for (const id of [1, 2]) arena.handle(id, JSON.stringify({ t: "ready", ready: true, camera: "ok" }));
  const op = conn("operator", "111111");
  op.cmd("claim");
  assert.equal(op.cmd("match.start").code, "no_room_bound");
  assert.equal(op.cmd("bind.room", { room: code }).ok, true);
  assert.equal(op.cmd("match.start").ok, true);
  assert.equal(arena.rooms.get(code).state, "COUNTDOWN");
  assert.equal(op.cmd("match.start").ok, false); // START lặp không khởi động lại trận
  adv(6000);
  arena.sweep();
  assert.equal(arena.rooms.get(code).state, "PLAYING");
  const mid = arena.rooms.get(code).match.id;
  assert.equal(op.cmd("match.pause").ok, true);
  arena.handle(1, JSON.stringify({ t: "score", match: mid, seq: 5, score: 100, hits: 2 }));
  assert.equal(arena.rooms.get(code).members.get([...arena.rooms.get(code).members.keys()][0]).score, 0);
  assert.equal(op.cmd("match.resume").ok, true);
  const e1 = op.cmd("match.end");
  assert.equal(e1.needConfirm, true);
  assert.equal(arena.rooms.get(code).state, "PLAYING"); // lần 1 chưa kết thúc
  assert.equal(op.cmd("match.end", { confirm: "sai" }).code, "confirm_expired");
  const e2 = op.cmd("match.end");
  adv(11_000);
  assert.equal(op.cmd("match.end", { confirm: e2.token }).code, "confirm_expired"); // quá 10 s
  const e3 = op.cmd("match.end");
  assert.equal(op.cmd("match.end", { confirm: e3.token }).ok, true);
  assert.notEqual(arena.rooms.get(code).state, "PLAYING");
});

test("SC-06: VINH DANH Arena chỉ phát khi trọng tài đã xác nhận; trọng tài xác nhận được, kỹ thuật viên thì không", () => {
  const { conn, arena, adv } = rig();
  arena.connect(1);
  arena.handle(1, JSON.stringify({ t: "hello", name: "A", create: { name: "R", settings: { format: "duel", durationS: 10 } } }));
  const code = [...arena.rooms.keys()][0];
  arena.connect(2);
  arena.handle(2, JSON.stringify({ t: "hello", name: "B", room: code }));
  for (const id of [1, 2]) arena.handle(id, JSON.stringify({ t: "ready", ready: true, camera: "ok" }));
  const op = conn("operator", "111111");
  op.cmd("claim");
  op.cmd("bind.room", { room: code });
  op.cmd("match.start");
  adv(6000);
  arena.sweep();
  adv(11_000);
  arena.sweep();
  adv(6000);
  arena.sweep();
  assert.equal(arena.rooms.get(code).state, "RESULT");
  const d = op.cmd("draft.set", { scene: "honor", p: { mode: "arena" } });
  assert.equal(op.cmd("take", { draftRev: d.draftRev }).code, "result_unconfirmed");
  assert.equal(op.cmd("result.confirm").code, "forbidden");
  const ref = conn("referee", "222222", "Trọng tài");
  assert.equal(ref.cmd("result.confirm").ok, true);
  assert.equal(ref.cmd("result.confirm").code, "already");
  assert.equal(op.cmd("take", { draftRev: d.draftRev }).ok, true);
});

test("SC-07: khởi động lại máy chủ — khôi phục chương trình đã phát; ván SOLO không tự chạy tiếp; lệnh stage cũ không chạy lại", () => {
  const a = rig();
  const op = a.conn("operator", "111111");
  op.cmd("claim");
  const d = op.cmd("draft.set", { scene: "gameplay", p: { mode: "solo", game: "bag", playerName: "Lan" } });
  op.cmd("take", { draftRev: d.draftRev });
  assert.equal(a.sc.s.stage.op, "load");
  const dump = JSON.parse(JSON.stringify(a.sc.dump()));
  const b = rig();
  b.sc.restore(dump);
  assert.equal(b.sc.s.program.scene, "gameplay");
  assert.equal(b.sc.s.program.recovered, true);
  assert.equal(b.sc.s.stage.op, "");
  assert.equal(b.sc.s.flags.frozen, false);
});

test("SC-08: dữ liệu vào bị làm sạch (ký tự điều khiển, độ dài, màu, media lạ); cảnh lạ bị từ chối", () => {
  const { conn, sc } = rig();
  const op = conn("operator", "111111");
  op.cmd("claim");
  assert.equal(op.cmd("draft.set", { scene: "hack" }).code, "bad_scene");
  op.cmd("draft.set", { p: { title: "A\u0000B".padEnd(500, "x"), logo: "../../etc/passwd", teams: [{ name: "<b>x</b>", color: "red" }] } });
  const p = sc.s.draft.p;
  assert.ok(p.title.length <= 80 && !p.title.includes("\u0000"));
  assert.equal(p.logo, "");
  assert.equal(p.teams[0].color, "#888888");
});

test("SC-09: LED chỉ nhận dữ liệu trận công khai (không cờ bất thường / camera / bản nháp / danh sách thiết bị)", () => {
  const { conn, arena, sc } = rig();
  arena.connect(1);
  arena.handle(1, JSON.stringify({ t: "hello", name: "A", create: { name: "R", settings: { format: "duel", durationS: 10 } } }));
  const code = [...arena.rooms.keys()][0];
  const m = [...arena.rooms.get(code).members.values()][0];
  m.flags.push("fast_gain");
  arena.rooms.get(code).match = { id: "x", startAt: 0, endAt: 1, pausedAt: 0, resumeAt: 0 };
  const op = conn("operator", "111111");
  op.cmd("claim");
  op.cmd("bind.room", { room: code });
  const led = conn("display");
  sc.tickLive();
  const all = JSON.stringify(led.msgs());
  assert.ok(!all.includes("fast_gain"));
  assert.ok(!all.includes('"draft"') && !all.includes('"displays"') && !all.includes('"lease"'));
  assert.ok(JSON.stringify(op.msgs()).includes("fast_gain")); // bàn điều khiển / trọng tài vẫn thấy
});
