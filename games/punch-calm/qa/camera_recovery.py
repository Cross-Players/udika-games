"""rc.8 — Kiểm thử TÍCH HỢP bộ khôi phục camera trên Chromium thật (camera giả --use-fake-device-for-media-stream).
Chạy CameraInput thật (bản xem thử không bundler, /home/claude/m-adult), thay handTracker bằng mô hình giả (không tải AI từ CDN),
để tái hiện đúng các tình huống. KHÔNG thay thế nghiệm thu iPhone/Zalo/Facebook thật.
  S1 bình thường · S2 (ĐÚNG ẢNH LỖI) camera vẫn có hình nhưng AI không xử lý 7 s · S3 track camera bị kết thúc
  S4 camera không mở lại được → giới hạn + giãn cách → RECOVERY_FAILED → bấm Kết nối lại · S5 video tạm dừng ngắn
"""
import asyncio, json, sys, threading, http.server, functools
from playwright.async_api import async_playwright
ROOT = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/m-adult"
PORT = 8977
STUB = """
export const MODEL_TIMEOUT_MS = 30000;
export function withTimeout(p){ return p; }
export async function createTracker(mode, cpuOnly){
  await new Promise(r=>setTimeout(r,300));
  window.__models = (window.__models||0)+1;
  return { delegate: cpuOnly ? "CPU" : "GPU", source: "stub", close(){ window.__closed=(window.__closed||0)+1; },
    detectFists(v, ts){ window.__infer=(window.__infer||0)+1; return [{side:"left",x:.5,y:.5,size:.1}]; } };
}
"""
HARNESS = """<!doctype html><html><body><video id=v playsinline muted style="width:320px;height:240px"></video><div id=c style="width:640px;height:480px"></div>
<script>window.__ENV={DEV:false};</script>
<script type=module>
const { CameraInput } = await import("./src/input/cameraInput.js");
const { diag } = await import("./src/perf/runtime.js");
const realGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
window.__gumCalls = 0; window.__gumFail = false;
navigator.mediaDevices.getUserMedia = async (c) => { window.__gumCalls++; if (window.__gumFail) { const e = new Error("busy"); e.name = "NotReadableError"; throw e; } return realGUM(c); };
const c = new CameraInput(document.getElementById("v"), document.getElementById("c"), undefined, "hand");
window.__health = []; window.__states = [];
c.onHealth = (h) => window.__health.push([Math.round(performance.now()), h]);
c.onState = (s) => window.__states.push([Math.round(performance.now()), s]);
window.cam = c; window.diag = diag;
await c.start();
window.__ready = true;
</script></body></html>"""

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split("?")[0]
        if p.endswith("/src/input/handTracker.js"): return self.send(STUB, "text/javascript")
        if p == "/__h.html": return self.send(HARNESS, "text/html")
        return super().do_GET()
    def send(self, body, ct):
        b = body.encode(); self.send_response(200); self.send_header("content-type", ct); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)

async def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(permissions=["camera"])
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(f"http://127.0.0.1:{PORT}/__h.html")
        await pg.wait_for_function("window.__ready === true", timeout=20000)
        st = lambda: pg.evaluate("({state: cam.cameraState, health: window.__health.slice(), gum: window.__gumCalls, models: window.__models, infer: window.__infer, opens: diag().counts.cameraOpens, tracks: cam.video.srcObject ? cam.video.srcObject.getVideoTracks().map(t=>t.readyState) : []})")
        # S1
        await pg.wait_for_timeout(3000); s = await st()
        res["S1_normal"] = {"ok": s["state"] == "TRACKING" and s["health"] == [] and s["gum"] == 1 and s["models"] == 1 and s["infer"] > 30, **s}
        # S2 — camera vẫn có hình, AI ngừng xử lý 7 s (mô phỏng: đang chuyển backend / AI treo)
        await pg.evaluate("window.__health = []; cam.switchingCpu = true")
        await pg.wait_for_timeout(7000)
        s_during = await st()
        await pg.evaluate("cam.switchingCpu = false"); await pg.wait_for_timeout(2500); s = await st()
        res["S2_ai_stall_camera_live"] = {"ok": s["gum"] == 1 and "stalled" not in [h for _, h in s["health"]] and s_during["state"] == "AI_WARMUP" and s["state"] == "TRACKING" and [h for _, h in s["health"]] == ["ai-slow", "ok"],
                                          "during": s_during["state"], "health": s["health"], "gumCalls": s["gum"], "note": "bản cũ: báo 'Camera tạm mất hình' + mở lại getUserMedia"}
        # S3 — track camera bị kết thúc (app khác lấy camera / hệ điều hành ngắt)
        await pg.evaluate("window.__health = []; cam.video.srcObject.getVideoTracks()[0].stop(); cam.video.srcObject.getVideoTracks()[0].dispatchEvent(new Event('ended'))")
        await pg.wait_for_timeout(6000); s = await st()
        hs = [h for _, h in s["health"]]
        res["S3_track_ended"] = {"ok": s["gum"] == 2 and hs[:1] == ["stalled"] and hs[-1] == "ok" and s["state"] == "TRACKING" and s["tracks"] == ["live"], "health": s["health"], "gumCalls": s["gum"], "state": s["state"]}
        # S4 — không mở lại được: tối đa 3 lần, giãn cách tăng dần, rồi RECOVERY_FAILED; bấm Kết nối lại khi camera rảnh
        await pg.evaluate("window.__health = []; window.__gumFail = true; window.__g0 = window.__gumCalls; cam.video.srcObject.getVideoTracks()[0].stop(); cam.video.srcObject.getVideoTracks()[0].dispatchEvent(new Event('ended'))")
        await pg.wait_for_timeout(25000); s = await st()
        attempts = await pg.evaluate("diag().export ? JSON.parse(diag().export()).log.filter(e=>e.type==='camera_revive' && e.data.reopen).slice(-3).map(e=>e.ms) : []")
        gaps = [attempts[i] - attempts[i-1] for i in range(1, len(attempts))]
        failed = s["state"] == "RECOVERY_FAILED" and s["health"][-1][1] == "failed"
        reopen_calls = await pg.evaluate("window.__gumCalls - window.__g0")
        await pg.evaluate("window.__gumFail = false; cam.reconnect()"); await pg.wait_for_timeout(4000); s2 = await st()
        res["S4_cannot_reopen"] = {"ok": failed and gaps and all(g >= 1400 for g in gaps) and gaps[-1] > gaps[0] and s2["state"] == "TRACKING" and s2["health"][-1][1] == "ok",
                                   "reopenAttemptsMs": attempts, "gapsMs": gaps, "gumCallsWhileFailing": reopen_calls, "stateAfter25s": s["state"], "afterReconnect": s2["state"], "health": s2["health"]}
        # S5 — video tạm dừng ngắn (khung đứng) → chỉ play() lại, không xin camera mới
        await pg.evaluate("window.__health = []; window.__g0 = window.__gumCalls; cam.video.pause()")
        await pg.wait_for_timeout(6000); s = await st()
        res["S5_video_paused"] = {"ok": (await pg.evaluate("window.__gumCalls - window.__g0")) == 0 and s["state"] == "TRACKING" and not (await pg.evaluate("cam.video.paused")), "health": s["health"], "state": s["state"]}
        # tài nguyên: một mô hình, một chuỗi, không reload
        res["resources"] = {"ok": (await pg.evaluate("window.__models")) == 1 and not errs, "models": await pg.evaluate("window.__models"), "pageErrors": errs[:3],
                            "chainIdMonotonic": await pg.evaluate("cam.chain")}
        await b.close()
    srv.shutdown()
    print(json.dumps(res, ensure_ascii=False, indent=1))
    print("TỔNG:", "PASS" if all(v["ok"] for v in res.values()) else "FAIL", f"({sum(v['ok'] for v in res.values())}/{len(res)})")
asyncio.run(main())
