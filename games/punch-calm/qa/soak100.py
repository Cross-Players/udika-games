# P0 ĐỘ BỀN — 100 lượt SOLO liên tiếp qua đường vận hành sự kiện thật: Bàn điều khiển → TAKE → LED (engine sân khấu) → START → kết thúc → bảng điểm.
# Xoay vòng đủ 7 trò. Theo dõi heap JS (sau GC) của engine/LED/điều khiển, RAM + CPU máy chủ Node, FPS engine, lỗi JavaScript.
# Cuối cùng: khởi động lại máy chủ → kiểm tra bảng điểm/kết quả không mất.
# LƯU Ý TRUNG THỰC: mỗi lượt chơi ~2 giây bằng click rồi tua đồng hồ tới hết giờ để đủ 100 lượt trong thời gian hợp lý —
# đây là kiểm thử VÒNG ĐỜI lượt chơi (tạo/huỷ engine, bộ nhớ, ghi kết quả), KHÔNG thay thế 8 giờ vận hành thật, KHÔNG dùng camera.
import asyncio, subprocess, time, json, shutil, sys, os, random
from playwright.async_api import async_playwright
STYLE = sys.argv[1] if len(sys.argv) > 1 else "adult"; N = int(sys.argv[2]) if len(sys.argv) > 2 else 100
REAL = len(sys.argv) > 3 and sys.argv[3] == "real"  # rc.7: chơi ĐỦ thời lượng mỗi lượt, KHÔNG tua đồng hồ
DEMO = f"/home/claude/m-{STYLE}"; PORT = 8870 + (0 if STYLE == "adult" else 5) + (20 if REAL else 0); DATA = f"/tmp/soak-{STYLE}{'-real' if REAL else ''}"; U = f"http://localhost:{PORT}/"; SH = "/home/claude/qa/show"
GAMES = ["clown", "bag", "rush", "smash", "boss", "hunt", "dodge"]
FF = "(()=>{const c=window.__qa.game.clock;c.accumulated=c.durationMs+10;})()"
def start_srv():
    return subprocess.Popen(["node", "/home/claude/pc-master/server/arena-server.mjs", "--dir", DEMO, "--port", str(PORT), "--https-port", str(PORT + 1000), "--data", DATA], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def proc(pid):
    rss = int(open(f"/proc/{pid}/status").read().split("VmRSS:")[1].split()[0]) // 1024
    st = open(f"/proc/{pid}/stat").read().split(); cpu = (int(st[13]) + int(st[14])) / os.sysconf("SC_CLK_TCK")
    return rss, cpu

async def main():
    shutil.rmtree(DATA, ignore_errors=True); srv = start_srv(); time.sleep(1.3)
    errs = []; rows = []; rounds = []; t_start = time.time()
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--enable-precise-memory-info", "--js-flags=--expose-gc"])
        ctx = await b.new_context(viewport={"width": 1366, "height": 768})
        ctl = await ctx.new_page(); ctl.on("pageerror", lambda e: errs.append("ctl:" + str(e)[:200]))
        led = await ctx.new_page(); led.on("pageerror", lambda e: errs.append("led:" + str(e)[:200]))
        await led.set_viewport_size({"width": 1920, "height": 1080})
        await ctl.goto(U + "control.html?qa"); await led.goto(U + "display.html?qa"); await ctl.wait_for_timeout(1800)
        await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(400)
        def frame(): return next((f for f in led.frames if "stage=1" in f.url), None)
        hooked = set()
        async def info():
            for _ in range(100):
                f = frame()
                if f:
                    if id(f) not in hooked: hooked.add(id(f))
                    try:
                        if await f.evaluate("!!window.__stage"): return await f.evaluate("window.__stage.info()")
                    except Exception: pass
                await led.wait_for_timeout(120)
            return None
        async def wait_state(want, tmo=15):
            t0 = time.time()
            while time.time() - t0 < tmo:
                i = await info()
                if i and i["state"] in want: return i
                await led.wait_for_timeout(150)
            return await info()
        async def btn(t): await ctl.locator("#match button", has_text=t).first.click(); await ctl.wait_for_timeout(300)
        async def heap(pg):
            try:
                await pg.evaluate("gc();gc()"); await pg.wait_for_timeout(200)
                return round(await pg.evaluate("performance.memory.usedJSHeapSize/1048576"), 1)
            except Exception: return None
        async def fps(f):
            return await f.evaluate("new Promise(r=>{let n=0;const t0=performance.now();const s=()=>{n++;if(performance.now()-t0<1000)requestAnimationFrame(s);else r(n)};requestAnimationFrame(s)})")
        ed = ctl.locator("#editor")
        await ctl.locator(".scene-btn", has_text="Gameplay").click()
        await ed.locator(".fld", has_text="Chế độ").locator("select").select_option("solo")
        cpu0 = proc(srv.pid)[1]
        for i in range(N):
            g = GAMES[i % 7]; nm = f"Lượt {i + 1:03d}"
            await ed.locator(".fld", has_text="Trò chơi").locator("select").select_option(g)
            await ed.locator(".fld", has_text="Thời lượng").locator("input").fill("30"); await ed.locator(".fld", has_text="Thời lượng").locator("input").press("Tab")
            await ed.locator(".fld", has_text="Người chơi SOLO").locator("input").fill(nm); await ctl.wait_for_timeout(300)
            await ctl.locator("#btn-take").click()
            r = await wait_state(["ready", "armed", "idle", "menu", "loaded"], 15)
            if i == 0: await btn("Dùng chạm/chuột"); await ctl.wait_for_timeout(600)
            await btn("START"); pl = await wait_state(["playing"], 15)
            ok_game = bool(pl and pl.get("game") == g)
            box = await led.evaluate("(()=>{const r=document.querySelector('#stage iframe').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()")
            t0 = time.time()
            if REAL:
                # chơi đủ 30 s bằng chạm liên tục (không camera trong máy kiểm thử), không tua đồng hồ
                ov = None
                while time.time() - t0 < 50:
                    await led.mouse.click(box["x"] + box["w"] * random.uniform(.2, .8), box["y"] + box["h"] * random.uniform(.2, .8)); await led.wait_for_timeout(110)
                    if int((time.time() - t0) * 10) % 10 == 0:
                        cur = await info()
                        if cur and cur["state"] == "over": ov = cur; break
                if not ov: ov = await wait_state(["over"], 20)
                rounds_len = round(time.time() - t0, 1)
            else:
                while time.time() - t0 < 2.0:
                    await led.mouse.click(box["x"] + box["w"] * random.uniform(.25, .75), box["y"] + box["h"] * random.uniform(.25, .75)); await led.wait_for_timeout(90)
                f = frame()
                try: await f.evaluate(FF)
                except Exception as e: errs.append(f"ff{i}:{e}"[:150])
                ov = await wait_state(["over"], 15)
                rounds_len = 0
            await ctl.wait_for_timeout(700)
            s = await ctl.evaluate("window.__show.state()")
            board = [x for x in s["live"].get("soloBoard", []) if x["name"] == nm]
            rounds.append({"i": i + 1, "game": g, "đúng_trò": ok_game, "kết_thúc": bool(ov and ov["state"] == "over"), "điểm": ov and ov.get("score"), "thời_gian_chơi_s": rounds_len, "lên_bảng": len(board) == 1 and board[0]["score"] == (ov and ov.get("score"))})
            if (i + 1) % 10 == 0 or i == 0:
                f = frame(); rss, cpu = proc(srv.pid)
                row = {"lượt": i + 1, "phút": round((time.time() - t_start) / 60, 1), "heap_engine_MB": await heap(f), "heap_LED_MB": await heap(led), "heap_điều_khiển_MB": await heap(ctl),
                       "fps_engine": await fps(f), "RAM_máy_chủ_MB": rss, "CPU_máy_chủ_s": round(cpu - cpu0, 1), "lỗi_JS": len(errs)}
                rows.append(row); print(json.dumps(row, ensure_ascii=False), flush=True)
        bad = [r for r in rounds if not (r["đúng_trò"] and r["kết_thúc"] and r["lên_bảng"])]
        await led.screenshot(path=f"{SH}/soak_{STYLE}_led_end.png")
        n_board = len((await ctl.evaluate("window.__show.state()"))["live"]["soloBoard"])
        await b.close()
    # khởi động lại máy chủ
    srv.kill(); srv.wait(); time.sleep(0.5); srv = start_srv(); time.sleep(1.5)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); await pg.goto(U + "control.html?qa"); await pg.wait_for_timeout(1800)
        after = len((await pg.evaluate("window.__show.state()"))["live"]["soloBoard"]); await b.close()
    srv.kill()
    # bảng điểm đầy đủ trong tệp lưu bền của máy chủ (màn hình điều khiển chỉ nhận TOP 60 theo điểm → lượt 0 điểm cuối danh sách không hiện ở đó)
    sb = (lambda j: j.get("soloBoard") or j.get("s", {}).get("soloBoard") or [])(json.load(open(f"{DATA}/show.json"))); sc = {x["name"]: x["score"] for x in sb}
    for r in rounds: r["lên_bảng"] = sc.get(f"Lượt {r['i']:03d}") == r["điểm"]
    bad = [r for r in rounds if not (r["đúng_trò"] and r["kết_thúc"] and r["lên_bảng"])]; after = len(sb)
    h = [r["heap_engine_MB"] for r in rows if r["heap_engine_MB"] is not None]
    res = {"style": STYLE, "rounds": N, "lượt_lỗi": bad[:10], "số_lượt_lỗi": len(bad), "lỗi_JS": errs[:10], "bảng_trước_restart": n_board, "bảng_sau_restart": after,
           "heap_engine_đầu_cuối": [h[0], h[-1]] if h else None, "mẫu": rows, "thời_gian_phút": round((time.time() - t_start) / 60, 1)}
    json.dump({**res, "chế_độ": "đủ thời lượng, không tua" if REAL else "tua đồng hồ", "chi_tiết_lượt": rounds}, open(f"{SH}/soak_{STYLE}{'_real' if REAL else ''}.json", "w"), ensure_ascii=False, indent=1)
    print("KẾT QUẢ", json.dumps({k: v for k, v in res.items() if k != "mẫu"}, ensure_ascii=False))
asyncio.run(main())
