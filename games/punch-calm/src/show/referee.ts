import "../net/installGuard";
/**
 * TRỌNG TÀI — xác nhận kết quả chính thức của trận Arena đang gắn với chương trình (cảnh VINH DANH chỉ phát được sau bước này).
 * Thấy các cờ bất thường do máy chủ gắn (không phải chống gian lận tuyệt đối — trọng tài quyết định). Cần mã PIN trọng tài.
 */
import { ShowClient, type ArenaStanding, type ShowState } from "./client";
import { esc } from "./scenes";

const app = document.getElementById("app")!;
const toastBox = document.getElementById("toast")!;
const toast = (m: string, k = "info") => {
  const t = document.createElement("div");
  t.className = `toast ${k}`;
  t.textContent = m;
  toastBox.append(t);
  setTimeout(() => t.remove(), 4000);
};
const FLAG: Record<string, string> = {
  fast_gain: "điểm tăng quá nhanh",
  hit_rate: "số cú/giây bất thường",
  pts_per_hit: "điểm/cú bất thường",
  combo_gt_hits: "combo > số cú",
  score_drop: "điểm giảm",
  hits_decreased: "số cú giảm",
  bad_score: "dữ liệu điểm sai",
  camera_blocked: "camera bị che / gián đoạn",
  early_finish: "hoàn thành sớm",
  no_final: "thiếu điểm chốt",
  disconnected: "mất kết nối",
};

async function main(): Promise<void> {
  let pin = "";
  try {
    const r = await fetch("/show/api/local-pins", { cache: "no-store" });
    if (r.ok) pin = (await r.json()).referee ?? "";
  } catch {
    /* bỏ qua */
  }
  if (!pin) {
    app.innerHTML = `<form class="login"><h1>PUNCH CALM · TRỌNG TÀI</h1><label>Tên<input class="in" name="n" value="Trọng tài" maxlength="40"></label><label>Mã PIN trọng tài<input class="in" name="p" type="password" inputmode="numeric" autocomplete="off"></label><button class="btn take" type="submit">Vào</button></form>`;
    const f = app.querySelector("form")!;
    f.onsubmit = (e) => {
      e.preventDefault();
      go(String(new FormData(f).get("p") ?? ""), String(new FormData(f).get("n") ?? "Trọng tài"));
    };
    return;
  }
  go(pin, "Trọng tài");
}
function go(pin: string, name: string): void {
  const c = new ShowClient("referee", pin, name);
  let st: ShowState | null = null;
  c.onNet = (n) => {
    if (n === "denied") {
      toast("Sai mã PIN trọng tài", "err");
      setTimeout(() => location.reload(), 2000);
    }
  };
  const draw = () => {
    if (!st) return;
    const a = st.live.arena;
    if (!a) {
      app.innerHTML = `<div class="ref"><h2>Trọng tài</h2><p class="hint">Chưa có phòng Arena gắn với chương trình (kỹ thuật viên chọn ở bàn điều khiển).</p></div>`;
      return;
    }
    const r = a.result;
    const list: ArenaStanding[] = r ? r.players : (a.standings?.players ?? []);
    const teams = r?.format === "team" ? r.teams : [];
    app.innerHTML = `<div class="ref"><h2>Trọng tài · phòng ${esc(a.code)} · ${esc(a.name)}</h2>
      <p class="mline">Trạng thái: <b>${esc(a.state)}</b> · ${r ? (r.confirmed ? "<span style='color:#8dffc4'>KẾT QUẢ ĐÃ XÁC NHẬN</span>" : "<span class='warn'>KẾT QUẢ CHỜ XÁC NHẬN</span>") : "chưa có kết quả"}</p>
      ${teams.length ? `<table><tr><th>Hạng</th><th>Đội</th><th>Điểm</th></tr>${teams.map((t) => `<tr><td>${t.rank ?? "–"}</td><td>${esc(t.name)}</td><td>${t.score.toLocaleString("vi-VN")}</td></tr>`).join("")}</table>` : ""}
      <table><tr><th>Hạng</th><th>Người chơi</th><th>Điểm</th><th>Cờ (máy chủ gắn — cần xem xét)</th><th></th></tr>
      ${list.map((p) => `<tr><td>${p.rank ?? "–"}</td><td>${esc(p.name)}${p.status && p.status !== "ok" ? ` <small>(${esc(p.status)})</small>` : ""}</td><td>${p.score.toLocaleString("vi-VN")}</td><td class="flag">${(p.flags ?? []).map((f) => esc(f === "disconnected" && p.drops ? `${FLAG[f] ?? f} ×${p.drops} (~${Math.round((p.lostMs ?? 0) / 1000)} s)` : FLAG[f] ?? f)).join(", ")}</td><td>${r && !r.confirmed ? `<button class="btn sm ghost" data-void="${esc(p.id)}" data-on="${p.status === "void" ? "" : "1"}">${p.status === "void" ? "Bỏ huỷ" : "Huỷ kết quả"}</button>` : ""}</td></tr>`).join("")}</table>
      ${r && !r.confirmed ? `<button class="btn take" id="confirm">XÁC NHẬN KẾT QUẢ CHÍNH THỨC</button>` : ""}</div>`;
    app.querySelector<HTMLButtonElement>("#confirm")?.addEventListener("click", async () => {
      if (!confirm("Xác nhận kết quả chính thức? Sau khi xác nhận, kết quả được lưu và có thể vinh danh.")) return;
      const a2 = await c.cmd("result.confirm", { room: a.code });
      toast(a2.ok ? "Đã xác nhận kết quả" : `Không xác nhận được (${a2.code})`, a2.ok ? "ok" : "err");
    });
    app.querySelectorAll<HTMLButtonElement>("[data-void]").forEach((b) =>
      b.addEventListener("click", async () => {
        const a2 = await c.cmd("result.void", { room: a.code, member: b.dataset.void, on: !!b.dataset.on });
        toast(a2.ok ? "Đã cập nhật" : `Không thực hiện được (${a2.code})`, a2.ok ? "ok" : "err");
      }),
    );
  };
  c.onState = (s) => {
    st = s;
    draw();
  };
  let sig = "";
  c.onLive = (l) => {
    if (!st) return;
    st.live = l;
    const s2 = JSON.stringify([l.arena?.state, l.arena?.result, l.arena?.standings?.players.map((p) => [p.score, p.flags])]);
    if (s2 !== sig) {
      sig = s2;
      draw();
    }
  };
}
void main();
