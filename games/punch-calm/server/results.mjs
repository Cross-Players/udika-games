// Bảng xếp hạng & xuất CSV (mở được bằng Excel — có BOM UTF-8 để giữ đúng dấu tiếng Việt).
// Luôn tách theo cấu hình: trò chơi · thời lượng · độ khó · thể thức (không trộn điểm khác luật).
const GAME_VI = { clown: "Punch Clown", bag: "Đấm bay điều tiêu cực", rush: "Chinh phục giá trị cốt lõi", smash: "Phá vỡ rào cản", boss: "Đánh bại thách thức", hunt: "Săn lương tháng 13", dodge: "Né găng lò xo" };
const STATUS_VI = { ok: "Hoàn thành", forfeit: "Bỏ cuộc", void: "Trọng tài huỷ", absent: "Vắng / chưa sẵn sàng" };

const FLAG_VI = {"fast_gain": "điểm tăng quá nhanh", "hit_rate": "số cú/giây bất thường", "pts_per_hit": "điểm/cú bất thường", "combo_gt_hits": "combo > số cú", "score_drop": "điểm giảm", "hits_decreased": "số cú giảm", "bad_score": "dữ liệu điểm sai", "camera_blocked": "camera bị che / gián đoạn", "early_finish": "hoàn thành sớm", "no_final": "thiếu điểm chốt", "disconnected": "mất kết nối"};
const conn = (p) => (p.drops ? `Mất kết nối ${p.drops} lần (~${Math.round((p.lostMs ?? 0) / 1000)} s)${p.final === false ? ", không gửi điểm chốt" : ""}` : p.flags?.includes("disconnected") ? "Mất kết nối" : "Ổn định");
const cell = (v) => {
  let s = v == null ? "" : String(v);
  // chống "CSV injection" khi mở bằng Excel
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(records) {
  const head = ["Thời gian", "Sự kiện", "Phòng", "Tên phòng", "Mã trận", "Trò chơi", "Thời lượng (s)", "Độ khó", "Thể thức", "Cách tính điểm đội", "Đội", "Điểm đội", "Hạng đội", "Fighter ID", "Võ sĩ", "Điểm", "Hạng", "Cú trúng", "Combo cao nhất", "Chính xác %", "Nhập liệu", "Trạng thái", "Kết nối", "Cờ cảnh báo", "Trọng tài xác nhận"];
  const lines = [head.map(cell).join(",")];
  for (const r of records) {
    const teams = new Map((r.teams ?? []).map((t) => [t.id, t]));
    for (const p of r.players ?? []) {
      const t = teams.get(p.team);
      lines.push(
        [r.at, r.eventName, r.room, r.roomName, r.match, GAME_VI[r.game] ?? r.game, r.durationS, r.difficulty, r.format, r.format === "team" ? r.teamScoring : "", t?.name ?? "", t?.score ?? "", t?.rank ?? "", p.fighter, p.name, p.score, p.rank ?? "", p.hits, p.combo, p.acc, p.camera === "touch" ? "Chạm/chuột" : "Camera", STATUS_VI[p.status] ?? p.status, conn(p), (p.flags ?? []).map((f) => FLAG_VI[f] ?? f).join("; "), r.confirmed ? "Có" : "Chưa"]
          .map(cell)
          .join(","),
      );
    }
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

export function leaderboard(records, q = {}) {
  const want = (r) =>
    (!q.game || r.game === q.game) &&
    (!q.durationS || String(r.durationS) === String(q.durationS)) &&
    (!q.difficulty || r.difficulty === q.difficulty) &&
    (!q.format || r.format === q.format) &&
    (!q.room || r.room === q.room) &&
    (!q.event || r.eventName === q.event);
  const rs = records.filter(want);
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 10));
  const players = rs
    .flatMap((r) => (r.players ?? []).filter((p) => p.status === "ok").map((p) => ({ name: p.name, fighter: p.fighter, score: p.score, game: r.game, durationS: r.durationS, difficulty: r.difficulty, format: r.format, room: r.room, at: r.at, confirmed: r.confirmed })))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  const teams = rs
    .flatMap((r) => (r.teams ?? []).map((t) => ({ name: t.name, color: t.color, score: t.score, teamScoring: r.teamScoring, game: r.game, room: r.room, at: r.at, confirmed: r.confirmed })))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return { filter: q, matches: rs.length, players, teams };
}
