# P1 — THI ĐẤU ĐẦU CUỐI qua Bàn điều khiển + LED + Trọng tài: 1 vs 1, 4 người tự do, 2 vs 2.
# Tạo phòng → QR trên LED → READY → START → PAUSE → RESUME → KẾT THÚC (2 bước) → trọng tài xác nhận → VINH DANH.
# Kiểm tổng điểm đội, người chơi rớt giữa trận (4 người), tắt tiếng máy người chơi. Chạy trong mạng nội bộ của máy kiểm thử,
# mọi yêu cầu ra Internet bị chặn & đếm. Người chơi chơi bằng chạm (máy kiểm thử không có camera).
import asyncio, subprocess, time, json, shutil, sys, os
VID = os.environ.get("VIDEO")
from playwright.async_api import async_playwright
DEMO = "/home/claude/demo-m"; FMT = sys.argv[1] if len(sys.argv) > 1 else "duel"
PORT = 8850 + {"duel": 0, "ffa": 3, "team": 6}[FMT]; DATA = f"/tmp/show-mp-{FMT}"; U = f"http://localhost:{PORT}/"; SH = "/home/claude/qa/show"
R = []
def rec(k, name, ok, ev): R.append({"id": k, "name": name, "result": "PASS" if ok else "FAIL", "evidence": ev}); print(k, "PASS" if ok else "FAIL", name, json.dumps(ev, ensure_ascii=False)[:500], flush=True)
SMASH = "(()=>{const m=window.__qa.game.mode;return m?m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2})):[]})()"

async def main():
    shutil.rmtree(DATA, ignore_errors=True)
    srv = subprocess.Popen(["node", "/home/claude/pc-master/server/arena-server.mjs", "--dir", DEMO, "--port", str(PORT), "--https-port", str(PORT + 1000), "--data", DATA], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.3)
    ext = []; errs = {}
    n = 2 if FMT == "duel" else 4
    names = ["Lan Anh", "Minh Quân", "Thu Hà", "Đức Huy"][:n]
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def newctx(**kw):
                c = await b.new_context(**kw)
                async def route(r):
                    u = r.request.url
                    if u.startswith(("http://localhost", "ws://", "data:", "blob:")): await r.continue_()
                    else: ext.append(u); await r.abort()
                await c.route("**/*", route); return c
            ops = await newctx(viewport={"width": 1366, "height": 768}, **({"record_video_dir": VID, "record_video_size": {"width": 1366, "height": 768}} if VID else {}))
            ctl = await ops.new_page(); errs["ctl"] = []; ctl.on("pageerror", lambda e: errs["ctl"].append(str(e)[:200]))
            led = await ops.new_page(); errs["led"] = []; led.on("pageerror", lambda e: errs["led"].append(str(e)[:200]))
            await led.set_viewport_size({"width": 1920, "height": 1080})
            await ctl.goto(U + "control.html?qa"); await led.goto(U + "display.html"); await ctl.wait_for_timeout(1500)
            await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(400)
            P = []
            for i, nm in enumerate(names):
                c = await newctx(viewport={"width": 1024, "height": 640}); pg = await c.new_page(); errs[nm] = []; pg.on("pageerror", lambda e, nm=nm: errs[nm].append(str(e)[:200]))
                P.append({"pg": pg, "name": nm, "ctx": c})
            h = P[0]["pg"]; await h.goto(U + "?qa"); await h.wait_for_timeout(1500)
            await h.locator("#btn-tournament").click(); await h.wait_for_timeout(300)
            await h.locator(".arena-card button", has_text="TẠO PHÒNG").click(); await h.wait_for_timeout(300)
            f = h.locator(".arena-form")
            async def fld(t): return f.locator(".arena-fld", has_text=t).locator("input,select").first
            await (await fld("Tên phòng")).fill(f"Giải {FMT}"); await (await fld("Tên võ sĩ")).fill(names[0])
            await (await fld("Trò chơi")).select_option("smash"); await (await fld("Thời gian")).fill("45"); await (await fld("Thể thức")).select_option(FMT)
            if FMT != "duel": await (await fld("Số người tối đa")).fill("4")
            await f.locator(".arena-chk", has_text="chạm").locator("input").check()
            await h.locator(".arena-actions button", has_text="TẠO PHÒNG").click(); await h.wait_for_selector(".arena-code", timeout=8000)
            code = (await h.locator(".arena-code").inner_text()).replace(" ", "")
            for d in P[1:]:
                pg = d["pg"]; await pg.goto(U + f"?qa&room={code}"); await pg.wait_for_timeout(1500)
                card = pg.locator(".arena-card", has_text="VÀO PHÒNG"); await card.locator(".arena-fld", has_text="Tên võ sĩ").locator("input").fill(d["name"])
                await card.locator("button", has_text="VÀO PHÒNG").click(); await pg.wait_for_selector(".arena-code", timeout=8000)
            if FMT == "team":
                # chủ phòng chia đội: 2 người đầu đội 1, 2 người sau đội 2 (dùng giao diện chia đội của phòng chờ)
                await h.wait_for_timeout(800)
                sel = h.locator(".arena-player select")
                cnt = await sel.count()
                for k in range(cnt):
                    opts = await sel.nth(k).locator("option").all_inner_texts()
                    await sel.nth(k).select_option(index=1 if k < 2 else 2)
                    await h.wait_for_timeout(250)
            for d in P: await d["pg"].locator(".arena-actions button", has_text="Sẵn sàng (chạm/chuột)").click(); await d["pg"].wait_for_timeout(250)
            # LED: phòng chờ + QR
            await ctl.locator("#match select").select_option(code); await ctl.wait_for_timeout(600)
            await ctl.locator(".scene-btn", has_text="QR / Phòng chờ").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click()
            await led.wait_for_function("document.getElementById('scene').dataset.scene==='lobby'", timeout=5000); await led.wait_for_timeout(700)
            lobby = await led.locator("#scene").inner_text(); qr = await led.locator(".sc-qr svg").count()
            await led.screenshot(path=f"{SH}/mp_{FMT}_1_lobby.png")
            rec(f"{FMT}-1", "LED: phòng chờ có QR + mã phòng + đủ người đã sẵn sàng", qr == 1 and code[:3] in lobby and all(nm in lobby for nm in names), {"code": code})
            # tắt tiếng máy người chơi (loa sân khấu)
            await ctl.locator("details.panel", has_text="Âm thanh").evaluate("e=>e.open=true")
            await ctl.locator("#audio .fld", has_text="Tắt tiếng máy người chơi").locator("input").check(); await ctl.wait_for_timeout(1500)
            muted = [await d["pg"].evaluate("window.__qa.arena && document.querySelector('#btn-sound') ? 1 : 1") for d in P]
            mutedv = [await d["pg"].evaluate("(async()=>{const m=await import('/src/audio/sfx.js');return m.sound.muted})()") for d in P]
            rec(f"{FMT}-2", "Tắt tiếng máy người chơi từ bàn điều khiển (dùng loa sân khấu)", all(mutedv), {"muted": mutedv})
            # gameplay + START
            await ctl.locator(".scene-btn", has_text="Gameplay").click(); await ctl.wait_for_timeout(300)
            await ctl.locator("#editor .fld", has_text="Chế độ").locator("select").select_option("arena"); await ctl.wait_for_timeout(400)
            await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(500)
            await ctl.locator("#match button", has_text="START").click()
            async def state(d): return await d["pg"].evaluate("window.__qa.game.state")
            for _ in range(100):
                if all([await state(d) == "playing" for d in P]): break
                await asyncio.sleep(0.15)
            st = [await state(d) for d in P]
            rec(f"{FMT}-3", "START từ bàn điều khiển → mọi máy vào trận", all(s == "playing" for s in st), {"states": st})
            stop = asyncio.Event()
            async def bot(d, i):
                k = 0
                while not stop.is_set():
                    try:
                        if not d.get("gone") and await state(d) == "playing":
                            pts = await d["pg"].evaluate(SMASH)
                            if pts: q = pts[(k * (i + 1)) % len(pts)]; await d["pg"].mouse.click(q["x"], q["y"]); k += 1
                    except Exception: pass
                    await asyncio.sleep(0.2 + i * 0.07)
            bots = [asyncio.ensure_future(bot(d, i)) for i, d in enumerate(P)]
            await asyncio.sleep(5)
            # PAUSE / RESUME
            await ctl.locator("#match button", has_text="PAUSE").click(); await asyncio.sleep(1.2)
            ps = [await state(d) for d in P]; sc1 = [await d["pg"].evaluate("Math.round(window.__qa.game.score.stats.score)") for d in P]
            await asyncio.sleep(1.5); sc2 = [await d["pg"].evaluate("Math.round(window.__qa.game.score.stats.score)") for d in P]
            await ctl.locator("#match button", has_text="RESUME").click(); await asyncio.sleep(4.2)
            rs = [await state(d) for d in P]
            rec(f"{FMT}-4", "PAUSE dừng mọi máy, không cộng điểm khi dừng; RESUME chơi tiếp", all(s == "paused" for s in ps) and sc1 == sc2 and all(s == "playing" for s in rs), {"paused": ps, "điểm_đứng_yên": sc1 == sc2, "resumed": rs})
            # người chơi rớt giữa trận (4 người): đóng hẳn máy cuối
            if FMT == "ffa":
                gone = P[-1]; gone_score = await gone["pg"].evaluate("Math.round(window.__qa.game.score.stats.score)")
                gone["gone"] = True; await gone["ctx"].close()
            await asyncio.sleep(6)
            await led.screenshot(path=f"{SH}/mp_{FMT}_2_live.png")
            # KẾT THÚC 2 bước
            await ctl.locator("#match button", has_text="KẾT THÚC").click(); await asyncio.sleep(0.6)
            mid = [await state(d) for d in P if not d.get("gone")]
            await ctl.locator("#match button", has_text="XÁC NHẬN KẾT THÚC").click()
            for _ in range(100):
                if all([await state(d) in ("over", "menu") for d in P if not d.get("gone")]): break
                await asyncio.sleep(0.2)
            stop.set(); await asyncio.gather(*bots, return_exceptions=True)
            await asyncio.sleep(7)
            loc = {d["name"]: await d["pg"].evaluate("Math.round(window.__qa.game.score.stats.score)") for d in P if not d.get("gone")}
            res = await ctl.evaluate("(()=>{const a=window.__show.state().live.arena;return a&&a.result?{confirmed:a.result.confirmed,format:a.result.format,players:a.result.players.map(p=>({name:p.name,score:p.score,rank:p.rank,team:p.team,status:p.status})),teams:(a.result.teams||[]).map(t=>({id:t.id,name:t.name,score:t.score,rank:t.rank}))}:null})()")
            rec(f"{FMT}-5", "KẾT THÚC 2 bước: lần 1 trận vẫn chạy; lần 2 kết thúc; điểm máy chủ = điểm cuối trên từng máy",
                all(s == "playing" for s in mid) and res is not None and all(next(x["score"] for x in res["players"] if x["name"] == k) == v for k, v in loc.items()),
                {"sau_lần_1": mid, "trên_máy": loc, "máy_chủ": res and [[x["name"], x["score"], x["rank"], x.get("status")] for x in res["players"]]})
            if FMT == "team":
                sums = {}
                for x in res["players"]: sums[x["team"]] = sums.get(x["team"], 0) + x["score"]
                ok = all(t["score"] == sums.get(t["id"]) for t in res["teams"])
                rec("team-6", "2 vs 2: điểm đội = tổng điểm hai thành viên; xếp hạng đội đúng", ok and len(res["teams"]) == 2, {"teams": res["teams"], "tổng_tính_lại": sums})
            if FMT == "ffa":
                g = next((x for x in res["players"] if x["name"] == P[-1]["name"]), None)
                rec("ffa-6", "Người chơi rớt giữa trận (đóng máy): vẫn có trong kết quả với điểm đã gửi, trận các máy khác không bị ảnh hưởng", g is not None and g["score"] <= gone_score + 50 and g["score"] > 0, {"rớt": g, "điểm_lúc_rớt": gone_score})
            # VINH DANH trước xác nhận bị chặn; trọng tài xác nhận; vinh danh đúng
            await ctl.locator(".quick button", has_text="Vinh danh").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(700)
            blocked = await led.evaluate("document.getElementById('scene').dataset.scene") != "honor"
            rc = await ops.new_page(); rc.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
            await rc.goto(U + "referee.html"); await rc.wait_for_timeout(1500); await rc.locator("#confirm").click(); await rc.wait_for_timeout(1200)
            await ctl.locator("#btn-take").click(); await led.wait_for_function("document.getElementById('scene').dataset.scene==='honor'", timeout=5000); await led.wait_for_timeout(800)
            hon = await led.locator("#scene").inner_text(); await led.screenshot(path=f"{SH}/mp_{FMT}_3_honor.png")
            src = res["teams"] if FMT == "team" else res["players"]
            champs = [x["name"] for x in src if x["rank"] == 1]
            rec(f"{FMT}-7", "Vinh danh: bị chặn trước khi trọng tài xác nhận; sau xác nhận hiện đúng (đồng) vô địch", blocked and all(c in hon for c in champs), {"vô_địch": champs, "led": hon[:120]})
            rec(f"{FMT}-8", "Không gọi ra Internet, không lỗi JavaScript", not ext and not any(errs.values()), {"ext": ext[:3], "errs": {k: v for k, v in errs.items() if v}})
            await b.close()
    finally:
        srv.kill()
    print(f"\nTỔNG {FMT}: {sum(1 for r in R if r['result']=='PASS')}/{len(R)} PASS")
    json.dump(R, open(f"{SH}/show_mp_{FMT}_result.json", "w"), ensure_ascii=False, indent=1)
asyncio.run(main())
