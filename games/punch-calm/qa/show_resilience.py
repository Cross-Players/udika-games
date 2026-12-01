# P0 — KHÔNG MẤT VÁN KHI LED GẶP SỰ CỐ (hai cửa sổ thật: Bàn điều khiển + LED, máy chủ cục bộ thật, game thật, chơi bằng chạm).
# Đóng LED / tải lại LED / lệnh "Tải lại LED" / đổi độ phân giải giữa ván SOLO; KẾT THÚC hoặc Huỷ khi LED chưa mở lại;
# mất nhận diện (bơm lý do chặn vào engine — mô phỏng camera mất tín hiệu, KHÔNG thay nghiệm thu camera thật).
import asyncio, subprocess, time, json, shutil, sys, os
VID = os.environ.get("VIDEO")
from playwright.async_api import async_playwright
DEMO = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/demo-m"
PORT = 8840; DATA = "/tmp/show-res"; U = f"http://localhost:{PORT}/"; SH = "/home/claude/qa/show"
R = []
def rec(k, name, ok, ev): R.append({"id": k, "name": name, "result": "PASS" if ok else "FAIL", "evidence": ev}); print(k, "PASS" if ok else "FAIL", name, json.dumps(ev, ensure_ascii=False)[:500], flush=True)
BAG = "(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.bags.filter(b=>b.state==='ready').map(b=>m.center(b,n)):[]})()"

async def main():
    shutil.rmtree(DATA, ignore_errors=True)
    srv = subprocess.Popen(["node", "/home/claude/pc-master/server/arena-server.mjs", "--dir", DEMO, "--port", str(PORT), "--https-port", str(PORT + 1000), "--data", DATA], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.3)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport={"width": 1366, "height": 768}, **({"record_video_dir": VID, "record_video_size": {"width": 1280, "height": 720}} if VID else {}))
            ctl = await ctx.new_page(); ctl.on("pageerror", lambda e: errs.append("ctl:" + str(e)[:200]))
            await ctl.goto(U + "control.html?qa"); await ctl.wait_for_timeout(1500)
            await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(400)
            led = None
            async def open_led():
                nonlocal led
                led = await ctx.new_page(); led.on("pageerror", lambda e: errs.append("led:" + str(e)[:200]))
                await led.set_viewport_size({"width": 1920, "height": 1080})
                await led.goto(U + "display.html?qa"); await led.wait_for_timeout(1500)
            def frame():
                return next((f for f in led.frames if "stage=1" in f.url), None)
            async def info():
                for _ in range(80):
                    f = frame()
                    if f:
                        try:
                            if await f.evaluate("!!window.__stage"): return await f.evaluate("window.__stage.info()")
                        except Exception: pass
                    await led.wait_for_timeout(150)
                return None
            async def wait_state(want, tmo=12):
                t0 = time.time()
                while time.time() - t0 < tmo:
                    i = await info()
                    if i and i["state"] in want: return i
                    await led.wait_for_timeout(200)
                return await info()
            async def play(sec):
                f = frame(); box = await led.evaluate("(()=>{const r=document.querySelector('#stage iframe').getBoundingClientRect();return {x:r.x,y:r.y}})()")
                t0 = time.time(); n = 0
                while time.time() - t0 < sec:
                    try:
                        pts = await f.evaluate(BAG)
                        if pts: q = pts[n % len(pts)]; await led.mouse.click(box["x"] + q["x"], box["y"] + q["y"]); n += 1
                    except Exception: pass
                    await led.wait_for_timeout(120)
                return n
            async def show(): return await ctl.evaluate("window.__show.state()")
            async def alerts(): return await ctl.locator("#alerts").inner_text()
            async def btn(t): await ctl.locator("#match button", has_text=t).first.click(); await ctl.wait_for_timeout(400)
            async def take_solo(game="bag", dur=40, name="Khách A"):
                await ctl.locator(".scene-btn", has_text="Gameplay").click()
                ed = ctl.locator("#editor")
                await ed.locator(".fld", has_text="Chế độ").locator("select").select_option("solo")
                await ed.locator(".fld", has_text="Trò chơi").locator("select").select_option(game)
                await ed.locator(".fld", has_text="Thời lượng").locator("input").fill(str(dur)); await ed.locator(".fld", has_text="Thời lượng").locator("input").press("Tab")
                await ed.locator(".fld", has_text="Người chơi SOLO").locator("input").fill(name)
                await ctl.wait_for_timeout(500); await ctl.locator("#btn-take").click()
                await info()
                await btn("Dùng chạm/chuột"); await ctl.wait_for_timeout(800)

            await open_led()
            await take_solo()
            await btn("START"); await wait_state(["playing"]); await play(6)
            before = await info()
            # ---------- R1: ĐÓNG cửa sổ LED giữa ván
            await led.close(); await ctl.wait_for_timeout(2500)
            s = await show(); al = await alerts()
            saved = s.get("soloResume")
            await ctl.screenshot(path=f"{SH}/r1_control_led_closed.png")
            await open_led(); i1 = await wait_state(["resume_ready"], 15)
            await led.screenshot(path=f"{SH}/r1_led_reopened_resume_ready.png")
            al2 = await alerts()
            await btn("RESUME"); i2 = await wait_state(["playing"], 10)
            await play(4); i3 = await info()
            ok = (saved is not None and abs(saved["score"] - before["score"]) <= 150 and i1 and i1["state"] == "resume_ready"
                  and i1["score"] == saved["score"] and i2 and i2["state"] == "playing" and i3["score"] > saved["score"]
                  and saved["timeLeftMs"] - 2500 <= i2["timeLeftMs"] <= saved["timeLeftMs"] + 1000 and "gián đoạn" in al)
            rec("R1", "ĐÓNG cửa sổ LED giữa ván SOLO → máy chủ GIỮ ván; mở lại LED → khôi phục điểm & đồng hồ, tạm dừng an toàn; RESUME chơi tiếp từ đúng chỗ",
                ok, {"trước_khi_đóng": {k: before[k] for k in ("score", "timeLeftMs", "hits")}, "máy_chủ_giữ": saved and {k: saved[k] for k in ("score", "timeLeftMs", "hits")},
                     "mở_lại": i1 and {k: i1[k] for k in ("state", "score", "timeLeftMs")}, "sau_RESUME": i2 and {k: i2[k] for k in ("state", "score", "timeLeftMs")},
                     "chơi_tiếp": i3 and {k: i3[k] for k in ("score", "timeLeftMs")}, "cảnh_báo_KTV": al[:160], "cảnh_báo_khi_mở_lại": al2[:160]})
            # ---------- R2: TẢI LẠI cửa sổ LED (F5) giữa ván
            b2 = await info(); await led.reload(); await led.wait_for_timeout(1500)
            j1 = await wait_state(["resume_ready"], 15); await btn("RESUME"); j2 = await wait_state(["playing"], 10)
            rec("R2", "TẢI LẠI cửa sổ LED giữa ván → khôi phục, RESUME chơi tiếp (điểm không mất)", j1 and j1["state"] == "resume_ready" and j1["score"] >= b2["score"] - 150 and j2 and j2["state"] == "playing",
                {"trước": b2 and {k: b2[k] for k in ("score", "timeLeftMs")}, "sau_tải_lại": j1 and {k: j1[k] for k in ("state", "score", "timeLeftMs")}})
            # ---------- R3: lệnh "Tải lại LED" từ bàn điều khiển giữa ván
            await play(2); b3 = await info()
            ctl.once("dialog", lambda d: asyncio.ensure_future(d.accept()))
            await ctl.locator("#ledpanel button", has_text="Tải lại LED").click(); await ctl.wait_for_timeout(3000)
            k1 = await wait_state(["resume_ready"], 15); await btn("RESUME"); k2 = await wait_state(["playing"], 10)
            rec("R3", "Lệnh 'Tải lại LED' từ bàn điều khiển giữa ván → không mất ván (khôi phục + RESUME)", k1 and k1["state"] == "resume_ready" and k1["score"] >= b3["score"] - 150 and k2 and k2["state"] == "playing",
                {"trước": b3 and {k: b3[k] for k in ("score", "timeLeftMs")}, "sau": k1 and {k: k1[k] for k in ("state", "score", "timeLeftMs")}})
            # ---------- R4: đổi độ phân giải / cửa sổ LED đổi kích thước giữa ván (giống rút–cắm HDMI sang màn khác)
            c0 = await info(); sizes = []
            for w, h in [(1280, 720), (2560, 1080), (1920, 1080)]:
                await led.set_viewport_size({"width": w, "height": h}); await play(1.5); ci = await info(); sizes.append([w, h, ci["state"], ci["score"]])
            rec("R4", "Đổi độ phân giải cửa sổ LED giữa ván (1280×720 → 2560×1080 → 1920×1080): ván không khởi động lại, điểm tiếp tục tăng",
                all(x[2] == "playing" for x in sizes) and sizes[-1][3] > c0["score"] and all(sizes[k][3] >= sizes[k - 1][3] for k in range(1, len(sizes))), {"trước": c0["score"], "các_bước": sizes})
            # ---------- R5: mất nhận diện (mô phỏng camera mất tín hiệu bằng lý do chặn của engine)
            f = frame()
            await f.evaluate("window.__qa.game.setBlocker('camera-test',true)"); await ctl.wait_for_timeout(2500)
            m1 = await info(); al5 = await alerts(); await ctl.wait_for_timeout(1500); m2 = await info()
            await ctl.screenshot(path=f"{SH}/r5_control_recognition_lost.png")
            await f.evaluate("window.__qa.game.setBlocker('camera-test',false)"); m3 = await wait_state(["playing"], 8)
            rec("R5", "Mất nhận diện giữa ván → ván TỰ TẠM DỪNG an toàn (đồng hồ & điểm đứng yên) + cảnh báo RIÊNG trên bàn điều khiển; hết sự cố → chơi tiếp",
                m1["state"] == "recovering" and m1["timeLeftMs"] == m2["timeLeftMs"] and m1["score"] == m2["score"] and "MẤT NHẬN DIỆN" in al5 and m3 and m3["state"] == "playing",
                {"khi_mất": {k: m1[k] for k in ("state", "score", "timeLeftMs")}, "1,5_s_sau": {k: m2[k] for k in ("state", "score", "timeLeftMs")}, "cảnh_báo": al5[:160], "sau": m3 and m3["state"]})
            # ---------- R6: LED đóng giữa ván, KHÔNG mở lại — KẾT THÚC chốt phần đã chơi
            await play(2); b6 = await info(); await led.close(); await ctl.wait_for_timeout(2500)
            saved6 = (await show()).get("soloResume")
            await btn("KẾT THÚC"); await btn("XÁC NHẬN KẾT THÚC"); await ctl.wait_for_timeout(800)
            s6 = await show()
            board = [x for x in s6["live"].get("soloBoard", []) if x["name"] == "Khách A"]
            rec("R6", "LED đóng, chưa mở lại → KẾT THÚC chốt đúng phần đã chơi (ghi bảng thành tích), không mất điểm",
                saved6 is not None and s6.get("soloResume") is None and any(x["score"] == saved6["score"] for x in board),
                {"trước_khi_đóng": b6["score"], "máy_chủ_giữ": saved6 and saved6["score"], "bảng_thành_tích": board[:3]})
            # ---------- R7: Huỷ ván bị gián đoạn
            await open_led(); await take_solo(name="Khách B"); await btn("START"); await wait_state(["playing"]); await play(2)
            await led.close(); await ctl.wait_for_timeout(2500)
            had = (await show()).get("soloResume") is not None
            ctl.once("dialog", lambda d: asyncio.ensure_future(d.accept()))
            await ctl.locator("#match button", has_text="Huỷ ván").click(); await ctl.wait_for_timeout(800)
            rec("R7", "LED đóng giữa ván → kỹ thuật viên chọn Huỷ ván → bỏ ván giữ tạm, không ghi kết quả", had and (await show()).get("soloResume") is None, {"đã_giữ": had})
            rec("R-ERR", "Không lỗi JavaScript ở bàn điều khiển / LED", not errs, errs[:5])
            await b.close()
    finally:
        srv.kill()
    print(f"\nTỔNG: {sum(1 for r in R if r['result']=='PASS')}/{len(R)} PASS")
    json.dump(R, open(f"{SH}/show_resilience_result.json", "w"), ensure_ascii=False, indent=1)
asyncio.run(main())
