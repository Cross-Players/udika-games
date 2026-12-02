// Máy chủ điều phối PUNCH CALM ARENA — kiểm thử logic phòng / trận / điểm (mã MP-xx). Không dùng dữ liệu giả lập
// để "báo cáo thành công": mọi kịch bản chạy qua đúng API máy chủ thật dùng.
import test from "node:test";
import assert from "node:assert/strict";
import { Arena, LIMITS } from "../server/arena.mjs";
import { toCsv, leaderboard } from "../server/results.mjs";

function rig() {
  let t = 1_000_000;
  const out = new Map(); // connId → [msg]
  const results = [];
  const audit = [];
  let r = 0.42;
  const a = new Arena({ now: () => t, send: (id, m) => (out.get(id) ?? out.set(id, []).get(id)).push(m), onResult: (x) => results.push(x), audit: (e) => audit.push(e), random: () => ((r = (r * 9301 + 49297) % 233280 / 233280), r) });
  let cid = 0;
  const conn = () => {
    const id = ++cid;
    a.connect(id);
    return {
      id,
      say: (m) => a.handle(id, JSON.stringify(m)),
      last: (type) => [...(out.get(id) ?? [])].reverse().find((m) => !type || m.t === type),
      all: (type) => (out.get(id) ?? []).filter((m) => m.t === type),
    };
  };
  // thời gian trôi; máy khách còn kết nối gửi nhịp tim 5 s/lần như máy thật
  const adv = (ms) => {
    while (ms > 0) {
      const d = Math.min(ms, 5000);
      t += d;
      ms -= d;
      for (const id of [...a.conns.keys()]) if (!dead.has(id)) a.handle(id, JSON.stringify({ t: "ping", c: t }));
      a.sweep();
    }
  };
  const dead = new Set();
  const drop = (id) => (dead.add(id), a.disconnect(id));
  return { a, conn, results, audit, adv, drop, now: () => t };
}
function room(rg, settings = {}, n = 2) {
  const host = rg.conn();
  host.say({ t: "hello", name: "Chủ phòng", create: { name: "Phòng test", settings } });
  const code = host.last("welcome").room.code;
  const ps = [host];
  for (let i = 1; i < n; i++) {
    const c = rg.conn();
    c.say({ t: "hello", room: code, name: `Người ${i + 1}` });
    ps.push(c);
  }
  return { code, host, ps, room: rg.a.rooms.get(code) };
}
const idOf = (c) => c.last("welcome").you.id;
const readyAll = (ps, camera = "ok") => ps.forEach((p) => p.say({ t: "ready", ready: true, camera }));

test("MP-01: tạo phòng → mã 6 số duy nhất, chủ phòng có quyền, người khác vào bằng mã; trạng thái CREATED → WAITING", () => {
  const rg = rig();
  const h = rg.conn();
  h.say({ t: "hello", name: "An", create: { name: "Giải UDIKA", settings: { format: "duel", game: "smash", durationS: 60 } } });
  const w = h.last("welcome");
  assert.match(w.room.code, /^\d{6}$/);
  assert.equal(w.you.host, true);
  assert.equal(w.room.state, "CREATED");
  assert.ok(w.you.token.length >= 16);
  const p = rg.conn();
  p.say({ t: "hello", room: w.room.code, name: "Bình" });
  assert.equal(p.last("welcome").you.host, false);
  rg.adv(300);
  assert.equal(h.last("room").room.state, "WAITING");
  assert.equal(h.last("room").room.members.length, 2);
  const codes = new Set();
  for (let i = 0; i < 50; i++) {
    const c = rg.conn();
    c.say({ t: "hello", name: "x", create: {} });
    codes.add(c.last("welcome").room.code);
  }
  assert.equal(codes.size, 50, "mã phòng không trùng");
});

test("MP-02: sai mã / sai mật khẩu / phòng đủ người / phòng khoá / tên trùng", () => {
  const rg = rig();
  const h = rg.conn();
  h.say({ t: "hello", name: "An", create: { password: "1234", settings: { format: "duel" } } });
  const code = h.last("welcome").room.code;
  const x = rg.conn();
  x.say({ t: "hello", room: "000000", name: "A" });
  assert.equal(x.last("error").code, "no_such_room");
  x.say({ t: "hello", room: code, name: "A", password: "999" });
  assert.equal(x.last("error").code, "bad_password");
  x.say({ t: "hello", room: code, name: "an", password: "1234" });
  assert.equal(x.last("welcome").you.name, "an 2", "tên trùng (không phân biệt hoa thường) → thêm số");
  const y = rg.conn();
  y.say({ t: "hello", room: code, name: "C", password: "1234" });
  assert.equal(y.last("error").code, "room_full", "1 vs 1 tối đa 2 người chơi");
  const s = rg.conn();
  s.say({ t: "hello", room: code, name: "LED", password: "1234", role: "spectator" });
  assert.equal(s.last("welcome").you.role, "spectator", "khán giả / màn LED vẫn vào được");
  h.say({ t: "host", a: "settings", settings: { format: "ffa", maxPlayers: 4 } });
  h.say({ t: "host", a: "lock", on: true });
  y.say({ t: "hello", room: code, name: "C", password: "1234" });
  assert.equal(y.last("error").code, "locked");
});

test("MP-03: chỉ chủ phòng điều khiển; Sẵn sàng bắt buộc kiểm tra camera; chạm chỉ khi chủ phòng cho phép", () => {
  const rg = rig();
  const { host, ps } = room(rg, { format: "duel" });
  ps[1].say({ t: "host", a: "start" });
  assert.equal(ps[1].last("error").code, "not_host");
  ps[1].say({ t: "ready", ready: true, camera: "none" });
  assert.equal(ps[1].last("error").code, "no_camera");
  ps[1].say({ t: "ready", ready: true, camera: "touch" });
  assert.equal(ps[1].last("error").code, "touch_not_allowed");
  host.say({ t: "host", a: "start" });
  assert.equal(host.last("error").code, "not_ready");
  readyAll(ps);
  rg.adv(300);
  assert.equal(host.last("room").room.state, "READY");
});

test("MP-04: vòng đời trận theo GIỜ MÁY CHỦ: READY → COUNTDOWN → PLAYING → FINISHED → RESULT; không nhận điểm ngoài giờ", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "duel", durationS: 30 });
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(100);
  const mt = host.last("room").room.match;
  assert.equal(host.last("room").room.state, "COUNTDOWN");
  assert.equal(mt.endAt - mt.startAt, 30_000);
  // điểm gửi trong đếm ngược → bỏ
  ps[0].say({ t: "score", match: mt.id, seq: 1, score: 500 });
  assert.equal(r.members.get(idOf(ps[0])).score, 0);
  rg.adv(LIMITS.countdownMs);
  assert.equal(r.state, "PLAYING");
  ps[0].say({ t: "score", match: mt.id, seq: 1, score: 300, hits: 10 });
  ps[1].say({ t: "score", match: mt.id, seq: 1, score: 250, hits: 9 });
  rg.adv(300);
  const sc = host.last("scores");
  assert.equal(sc.players[0].score, 300);
  assert.equal(sc.gap, 50);
  rg.adv(30_000);
  assert.equal(r.state, "FINISHED");
  // điểm thường sau giờ → bỏ; điểm CHỐT trong thời gian ân hạn → nhận
  ps[0].say({ t: "score", match: mt.id, seq: 2, score: 9999 });
  assert.equal(r.members.get(idOf(ps[0])).score, 300);
  ps[0].say({ t: "score", match: mt.id, seq: 3, score: 320, final: true });
  ps[1].say({ t: "score", match: mt.id, seq: 3, score: 320, final: true });
  assert.equal(r.state, "RESULT", "đủ điểm chốt → có kết quả ngay");
  const res = r.result;
  assert.deepEqual(res.players.map((p) => p.rank), [1, 1], "bằng điểm → HOÀ, cùng hạng 1");
  assert.equal(rg.results.length, 1, "ghi kết quả");
});

test("MP-05: chống trùng / phát lại / sai thứ tự / điểm trận cũ / điểm sai kiểu / gửi dồn dập", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "duel" });
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  const mt = r.match;
  const me = r.members.get(idOf(ps[0]));
  ps[0].say({ t: "score", match: mt.id, seq: 5, score: 100 });
  ps[0].say({ t: "score", match: mt.id, seq: 5, score: 900 });
  ps[0].say({ t: "score", match: mt.id, seq: 4, score: 800 });
  assert.equal(me.score, 100, "seq trùng / cũ bị bỏ");
  ps[0].say({ t: "score", match: "khac", seq: 6, score: 700 });
  assert.equal(me.score, 100, "mã trận khác bị bỏ");
  ps[0].say({ t: "score", match: mt.id, seq: 7, score: -5 });
  ps[0].say({ t: "score", match: mt.id, seq: 8, score: 1.5 });
  ps[0].say({ t: "score", match: mt.id, seq: 9, score: "1e99" });
  assert.equal(me.score, 100);
  assert.ok(me.flags.includes("bad_score"));
  for (let i = 0; i < 40; i++) ps[0].say({ t: "score", match: mt.id, seq: 100 + i, score: 200 + i });
  assert.ok(me.score < 240, "quá 12 tin điểm/giây → bỏ phần vượt");
  // spam > 2× giới hạn tin/giây → máy chủ yêu cầu ngắt
  let keep = true;
  for (let i = 0; i < LIMITS.msgPerSec * 3 && keep; i++) keep = ps[1].say({ t: "ping", c: i });
  assert.equal(keep, false);
});

test("MP-06: điểm tăng bất thường → gắn cờ cho trọng tài; trọng tài huỷ kết quả / xác nhận; kết quả ghi lại", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "duel", durationS: 10 });
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  const mt = r.match;
  ps[1].say({ t: "score", match: mt.id, seq: 1, score: 10 });
  rg.adv(1500);
  ps[1].say({ t: "score", match: mt.id, seq: 2, score: 50_000 });
  const cheat = r.members.get(idOf(ps[1]));
  assert.ok(cheat.flags.includes("fast_gain"));
  rg.adv(10_000);
  rg.adv(LIMITS.finalGraceMs + 10);
  assert.equal(r.state, "RESULT");
  assert.ok(r.result.players.find((p) => p.id === cheat.id).flags.includes("no_final"), "không gửi điểm chốt → gắn cờ");
  host.say({ t: "host", a: "void", member: cheat.id, on: true });
  assert.equal(r.result.players.find((p) => p.id === cheat.id).status, "void");
  assert.equal(r.result.players[0].id, idOf(ps[0]), "người bị huỷ xuống cuối, không có hạng");
  host.say({ t: "host", a: "confirm" });
  assert.equal(r.result.confirmed, true);
  assert.equal(rg.results.at(-1).confirmed, true);
  assert.ok(rg.audit.some((e) => e.kind === "void") && rg.audit.some((e) => e.kind === "confirm"), "nhật ký quản trị");
});

test("MP-07: 2 vs 2 cộng điểm đội đúng ví dụ tài liệu: Blue 1.250 + 1.300 = 2.550; Red 1.180 + 1.220 = 2.400; dẫn 150", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "team", maxPlayers: 4, teamCount: 2, teams: [{ name: "Blue" }, { name: "Red" }] }, 4);
  const ids = ps.map(idOf);
  host.say({ t: "host", a: "team", member: ids[0], team: "T1" });
  host.say({ t: "host", a: "team", member: ids[1], team: "T1" });
  host.say({ t: "host", a: "team", member: ids[2], team: "T2" });
  host.say({ t: "host", a: "team", member: ids[3], team: "T2" });
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  const mt = r.match;
  [1250, 1300, 1180, 1220].forEach((s, i) => ps[i].say({ t: "score", match: mt.id, seq: 1, score: s }));
  rg.adv(300);
  const sc = host.last("scores");
  assert.deepEqual(
    sc.teams.map((t) => [t.name, t.score, t.rank]),
    [
      ["Blue", 2550, 1],
      ["Red", 2400, 2],
    ],
  );
  assert.equal(sc.gap, 150);
  // không cho đổi đội / đổi luật giữa trận
  host.say({ t: "host", a: "team", member: ids[0], team: "T2" });
  assert.equal(host.last("error").code, "locked_in_match");
  host.say({ t: "host", a: "settings", settings: { teamScoring: "avg" } });
  assert.equal(r.settings.teamScoring, "sum");
});

test("MP-08: đội lệch người + tính TỔNG → cảnh báo, chủ phòng phải xác nhận; tính TRUNG BÌNH thì không cần", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "team", maxPlayers: 4, teamCount: 2 }, 3);
  readyAll(ps);
  rg.adv(300);
  assert.ok(host.last("room").room.warnings.includes("uneven_sum"));
  host.say({ t: "host", a: "start" });
  assert.equal(host.last("error").code, "uneven_sum");
  host.say({ t: "host", a: "settings", settings: { teamScoring: "avg" } });
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  assert.equal(r.state, "COUNTDOWN");
  rg.adv(LIMITS.countdownMs + 10);
  const byTeam = (t) => ps.filter((p) => r.members.get(idOf(p)).team === t);
  byTeam("T1").forEach((p, i) => p.say({ t: "score", match: r.match.id, seq: 1, score: [1000, 2000][i] }));
  byTeam("T2").forEach((p) => p.say({ t: "score", match: r.match.id, seq: 1, score: 1400 }));
  const st = r.result ?? rg.a.standings(r);
  const t1 = st.teams.find((t) => t.id === "T1");
  assert.equal(t1.score, byTeam("T1").length === 2 ? 1500 : 1400);
});

test("MP-09: mất kết nối / tải lại trang → vào lại bằng phiên cũ, giữ điểm; mở tab thứ hai → tab cũ bị thay (một phiên/người)", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "duel" });
  const tok = ps[1].last("welcome").you.token;
  const id = idOf(ps[1]);
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  ps[1].say({ t: "score", match: r.match.id, seq: 1, score: 400 });
  rg.drop(ps[1].id);
  assert.equal(r.members.get(id).connected, false);
  const again = rg.conn();
  again.say({ t: "hello", token: tok });
  assert.equal(idOf(again), id, "cùng thành viên");
  assert.equal(r.members.get(id).score, 400, "điểm giữ nguyên");
  again.say({ t: "score", match: r.match.id, seq: 2, score: 450 });
  assert.equal(r.members.get(id).score, 450);
  const tab2 = rg.conn();
  tab2.say({ t: "hello", token: tok });
  assert.equal(again.last("replaced")?.t, "replaced");
  again.say({ t: "score", match: r.match.id, seq: 3, score: 9999 });
  assert.equal(r.members.get(id).score, 450, "phiên cũ không gửi điểm được nữa");
  assert.equal([...r.members.values()].length, 2, "không tạo thành viên mới");
});

test("MP-10: chủ phòng mất kết nối > 30 s → tự chuyển quyền; trận vẫn chạy theo giờ máy chủ; một máy lỗi không làm sập phòng", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "ffa", maxPlayers: 4 }, 3);
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  rg.drop(host.id);
  for (let k = 0; k < 7; k++) {
    rg.adv(5000);
    ps.slice(1).forEach((p) => p.say({ t: "ping", c: k })); // máy khách gửi nhịp tim 5 s/lần
  }
  assert.notEqual(r.hostId, idOf(host));
  assert.equal(r.state, "PLAYING");
  // máy khách gửi rác
  ps[2].say("not json");
  rg.a.handle(ps[2].id, "{bad");
  rg.a.handle(ps[2].id, JSON.stringify({ t: "host", a: "kick", member: "x" }));
  assert.equal(r.state, "PLAYING");
  for (let k = 0; k < 8; k++) {
    rg.adv(5000);
    ps.slice(1).forEach((p) => p.say({ t: "ping", c: k }));
  }
  assert.equal(r.state, "RESULT");
  assert.ok(r.result.players.find((p) => p.id === idOf(host)).flags.includes("disconnected"));
});

test("MP-11: tạm dừng / chơi tiếp cộng thời gian vào giờ kết thúc; kết thúc sớm; huỷ trận; bỏ cuộc; vào muộn", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "ffa", maxPlayers: 4, durationS: 60 }, 2);
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  const end0 = r.match.endAt;
  host.say({ t: "host", a: "pause" });
  rg.adv(10_000);
  assert.equal(r.state, "PLAYING");
  host.say({ t: "host", a: "resume" });
  assert.equal(r.match.endAt, end0 + 13_000);
  const late = rg.conn();
  late.say({ t: "hello", room: r.code, name: "Muộn" });
  assert.equal(r.members.get(idOf(late)).late, true, "vào giữa trận → chờ trận sau, không xếp hạng trận này");
  ps[1].say({ t: "forfeit" });
  host.say({ t: "host", a: "end" });
  rg.adv(LIMITS.finalGraceMs + 300);
  assert.equal(r.state, "RESULT");
  assert.equal(r.result.players.length, 2);
  assert.equal(r.result.players.find((p) => p.id === idOf(ps[1])).status, "forfeit");
  host.say({ t: "host", a: "again" });
  assert.equal(r.state, "WAITING");
  assert.equal(r.members.get(idOf(late)).late, false, "trận sau được chơi");
});

test("MP-12: máy chủ khởi động lại → khôi phục phòng; người chơi vào lại bằng phiên cũ", () => {
  const rg = rig();
  const { ps, room: r } = room(rg, { format: "duel" });
  const tok = ps[1].last("welcome").you.token;
  const dump = JSON.parse(JSON.stringify(rg.a.dump()));
  const rg2 = rig();
  rg2.a.restore(dump);
  const c = rg2.conn();
  c.say({ t: "hello", token: tok, room: r.code });
  assert.equal(c.last("welcome").room.code, r.code);
  assert.equal(c.last("welcome").you.id, idOf(ps[1]));
});

test("MP-13: CSV (Excel) có BOM, đúng dấu tiếng Việt, chống CSV injection; bảng xếp hạng tách theo cấu hình", () => {
  const rec = (game, dur, players) => ({ room: "123456", roomName: "P", match: game + dur, at: "2026-11-30T00:00:00Z", game, durationS: dur, difficulty: "auto", format: "duel", players, teams: [] });
  const rs = [rec("smash", 60, [{ name: "=HYPERLINK(1)", fighter: "F-01", score: 900, rank: 1, status: "ok", flags: [] }, { name: "Nguyễn Ánh", fighter: "F-02", score: 800, rank: 2, status: "ok", flags: [] }]), rec("bag", 30, [{ name: "B", score: 5000, status: "ok" }])];
  const csv = toCsv(rs);
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes("Nguyễn Ánh"));
  assert.ok(csv.includes("'=HYPERLINK(1)"));
  const lb = leaderboard(rs, { game: "smash", durationS: 60 });
  assert.deepEqual(lb.players.map((p) => p.score), [900, 800], "không trộn điểm của trò / thời lượng khác");
});

test("MP-14: máy chủ không nhận / không lưu dữ liệu hình ảnh — tin lớn bị từ chối, trường lạ bị bỏ", () => {
  const rg = rig();
  const { ps, room: r } = room(rg, { format: "duel" });
  ps[1].say({ t: "profile", name: "Lan", photo: "data:image/png;base64," + "A".repeat(1000), landmarks: [[1, 2, 3]] });
  const m = r.members.get(idOf(ps[1]));
  assert.equal(m.name, "Lan");
  assert.equal(JSON.stringify(rg.a.dump()).includes("base64"), false);
  assert.equal(JSON.stringify(rg.a.dump()).includes("landmarks"), false);
});

// ---------------------------------------------------------------- rc.4 (P0/P1)
function playing(rg, n = 2, settings = { format: n === 2 ? "duel" : "ffa", maxPlayers: n, durationS: 30 }) {
  const r = room(rg, settings, n);
  readyAll(r.ps);
  r.host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  return { ...r, mt: r.room.match, me: (i) => r.room.members.get(idOf(r.ps[i])) };
}
const sc = (rg, r, i, body) => rg.a.score(r.ps[i].id, r.room, r.me(i), { match: r.mt.id, seq: 1e12 + (sc.n = (sc.n ?? 0) + 1), ...body });

test("MP-15: TẠM DỪNG → mọi điểm mới bị từ chối; ĐẾM NGƯỢC chơi tiếp → vẫn từ chối; sau đó nhận lại", () => {
  const rg = rig();
  const r = playing(rg);
  assert.equal(sc(rg, r, 0, { score: 100, hits: 5 }), "ok");
  r.host.say({ t: "host", a: "pause" });
  assert.equal(sc(rg, r, 0, { score: 900, hits: 30 }), "paused");
  assert.equal(r.me(0).score, 100);
  rg.adv(4000);
  r.host.say({ t: "host", a: "resume" });
  assert.equal(sc(rg, r, 0, { score: 900, hits: 30 }), "resume_countdown");
  rg.adv(3100);
  assert.equal(sc(rg, r, 0, { score: 160, hits: 8 }), "ok");
  assert.equal(r.me(0).score, 160);
});

test("MP-16: điểm CHỐT khoá vĩnh viễn; chốt SỚM (phá đảo trước giờ) được nhận + gắn cờ cho trọng tài; chốt sau thời gian ân hạn bị từ chối", () => {
  const rg = rig();
  const r0 = playing(rg);
  // rc.6: người phá đảo trước giờ — điểm chốt được nhận (trước đây bị mất), có cờ "early_finish"
  assert.equal(sc(rg, r0, 1, { score: 50, hits: 2, final: true }), "ok");
  assert.ok(r0.me(1).flags.includes("early_finish"));
  assert.equal(r0.me(1).final, true);
  assert.equal(sc(rg, r0, 1, { score: 90, hits: 3 }), "already_final");
  const r = r0;
  rg.adv(30_000);
  assert.equal(sc(rg, r, 0, { score: 300, hits: 12, final: true }), "ok");
  assert.equal(sc(rg, r, 0, { score: 99_999, hits: 40, final: true }), "already_final", "đã chốt → không sửa được");
  assert.equal(sc(rg, r, 0, { score: 99_999, hits: 40 }), "already_final");
  assert.equal(r.me(0).score, 300);
  rg.adv(LIMITS.finalGraceMs + 50);
  assert.equal(sc(rg, r, 1, { score: 400, hits: 15, final: true }), "already_final", "trận đã ra kết quả → không nhận điểm muộn");
  assert.equal(r.room.state, "RESULT");
});

test("MP-17: điểm tăng đột biến bị gắn cờ NGAY TỪ BẢN TIN ĐẦU TIÊN; số cú trúng giảm bị từ chối; combo > số cú / điểm mỗi cú bất thường bị gắn cờ", () => {
  const rg = rig();
  const r = playing(rg);
  rg.adv(1500);
  assert.equal(sc(rg, r, 1, { score: 50_000, hits: 3 }), "ok");
  assert.ok(r.me(1).flags.includes("fast_gain"), "bản tin đầu đã gắn cờ");
  assert.ok(r.me(1).flags.includes("pts_per_hit"));
  assert.equal(sc(rg, r, 0, { score: 100, hits: 10, combo: 50 }), "ok");
  assert.ok(r.me(0).flags.includes("combo_gt_hits"));
  assert.equal(sc(rg, r, 0, { score: 120, hits: 4 }), "hits_decreased");
  assert.equal(sc(rg, r, 0, { score: 0, hits: 100 }), "ok");
  assert.ok(r.me(0).flags.includes("score_drop"));
  assert.ok(r.me(0).flags.includes("hit_rate"), "100 cú trong ~1,5 s");
});

test("MP-18: chủ phòng kết thúc sớm → điểm chốt đến ngay sau đó được nhận; nhiều điểm chốt đến đồng thời → chỉ ra kết quả MỘT lần", () => {
  const rg = rig();
  const r = playing(rg, 4);
  [100, 200, 300, 400].forEach((s, i) => sc(rg, r, i, { score: s, hits: i + 1 }));
  r.host.say({ t: "host", a: "end" });
  assert.equal(r.room.state, "FINISHED");
  for (let i = 0; i < 4; i++) assert.equal(sc(rg, r, i, { score: (i + 1) * 110, hits: i + 2, final: true }), "ok");
  assert.equal(r.room.state, "RESULT");
  assert.equal(rg.results.length, 1, "một bản ghi kết quả");
  rg.adv(10_000);
  assert.equal(rg.results.length, 1);
  assert.deepEqual(r.room.result.players.map((p) => p.score), [440, 330, 220, 110]);
});

test("MP-19: mất kết nối rồi vào lại sau khi hết giờ nhưng trong thời gian ân hạn → điểm chốt vẫn được nhận; quá hạn → dùng điểm cuối + cờ", () => {
  const rg = rig();
  const r = playing(rg);
  sc(rg, r, 0, { score: 500, hits: 20 });
  sc(rg, r, 1, { score: 400, hits: 15 });
  const tok = r.ps[1].last("welcome").you.token;
  rg.drop(r.ps[1].id);
  rg.adv(30_000);
  const back = rg.conn();
  back.say({ t: "hello", token: tok });
  assert.equal(rg.a.score(back.id, r.room, r.me(1), { match: r.mt.id, seq: Number.MAX_SAFE_INTEGER - 5, score: 420, hits: 16, final: true }), "ok");
  sc(rg, r, 0, { score: 510, hits: 21, final: true });
  assert.equal(r.room.state, "RESULT");
  assert.equal(r.room.result.players.find((p) => p.id === idOf(r.ps[1])).score, 420);
});

test("MP-20 (rc.6): HOÀ ĐIỂM — 1 vs 1 bằng điểm → cùng hạng 1; 2 vs 2 tổng đội bằng nhau → cùng hạng 1", () => {
  const rg = rig();
  const r = playing(rg);
  sc(rg, r, 0, { score: 1500, hits: 50 });
  sc(rg, r, 1, { score: 1500, hits: 48 });
  rg.adv(300);
  const st = rg.a.standings(r.room);
  assert.deepEqual(st.players.map((p) => p.rank), [1, 1]);
  const rg2 = rig();
  const { host, ps, room: t } = room(rg2, { format: "team", maxPlayers: 4, teamCount: 2, teams: [{ name: "Blue" }, { name: "Red" }] }, 4);
  const ids = ps.map(idOf);
  ["T1", "T1", "T2", "T2"].forEach((tm, i) => host.say({ t: "host", a: "team", member: ids[i], team: tm }));
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg2.adv(LIMITS.countdownMs + 10);
  [1000, 1400, 1200, 1200].forEach((s, i) => ps[i].say({ t: "score", match: t.match.id, seq: 1, score: s }));
  rg2.adv(300);
  const s2 = host.last("scores");
  assert.deepEqual(s2.teams.map((x) => [x.name, x.score, x.rank]), [["Blue", 2400, 1], ["Red", 2400, 1]]);
});

test("MP-21 (rc.7): người chơi MẤT KẾT NỐI giữa trận rồi vào lại → kết quả và CSV ghi số lần mất kết nối + thời gian mất; người ổn định ghi 'Ổn định'", () => {
  const rg = rig();
  const { host, ps, room: r } = room(rg, { format: "duel", durationS: 30 });
  const tok = ps[1].last("welcome").you.token;
  readyAll(ps);
  host.say({ t: "host", a: "start" });
  rg.adv(LIMITS.countdownMs + 10);
  ps[1].say({ t: "score", match: r.match.id, seq: 1, score: 300, hits: 10 });
  rg.drop(ps[1].id);
  rg.adv(12_000);
  const again = rg.conn();
  again.say({ t: "hello", token: tok });
  again.say({ t: "score", match: r.match.id, seq: 2, score: 500, hits: 15 });
  host.say({ t: "score", match: r.match.id, seq: 1, score: 450, hits: 14 });
  rg.adv(r.match.endAt - rg.now() + 100);
  host.say({ t: "score", match: r.match.id, seq: 2, score: 450, hits: 14, final: true });
  again.say({ t: "score", match: r.match.id, seq: 3, score: 500, hits: 15, final: true });
  rg.adv(LIMITS.finalGraceMs + 500);
  assert.equal(r.state, "RESULT");
  const p = r.result.players.find((x) => x.name === "Người 2");
  assert.equal(p.drops, 1, "đếm 1 lần mất kết nối");
  assert.ok(p.lostMs >= 10_000 && p.lostMs <= 15_000, `thời gian mất ~12 s (thực: ${p.lostMs})`);
  assert.ok(p.flags.includes("disconnected"));
  assert.equal(p.score, 500, "điểm sau khi vào lại vẫn được tính, không cộng trùng");
  const csv = toCsv([rg.results.at(-1)]);
  const head = csv.split("\r\n")[0].replace(/^﻿/, "").split(",");
  const col = head.indexOf("Kết nối");
  assert.ok(col > 0, "CSV có cột Kết nối");
  const rows = csv.split("\r\n").slice(1, -1).map((l) => l.split(","));
  const r2 = rows.find((x) => x.includes("Người 2"));
  const r1 = rows.find((x) => x.includes("Chủ phòng"));
  assert.match(r2[col], /^Mất kết nối 1 lần \(~1[0-5] s\)$/);
  assert.equal(r1[col], "Ổn định");
  assert.match(r2[head.indexOf("Cờ cảnh báo")], /mất kết nối/);
});
