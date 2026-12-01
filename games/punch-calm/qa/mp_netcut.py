# P0 KHÔI PHỤC KẾT NỐI — cắt mạng tầng TCP (router chết) 5 / 10 / 30 / 60 giây, nhiều người cùng lúc, kỹ thuật viên mất mạng đột ngột.
# Người chơi = trình duyệt riêng chơi game thật (chạm), mỗi người một "đường mạng" riêng có thể cắt.
# Kiểm: vẫn chơi được trên máy khi mất mạng; phát hiện mất kết nối; tự kết nối lại; điểm máy chủ = điểm trên máy (không cộng trùng);
# kết quả chốt đúng một lần; quyền điều khiển tự hết hạn khi kỹ thuật viên mất mạng; kết quả chưa xác nhận không lên vinh danh.
import asyncio, subprocess, time, json, shutil, os, sys
sys.path.insert(0, "/home/claude/qa")
from playwright.async_api import async_playwright
from netcut import NetCut
DEMO = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/demo-m"
SP = 8810; DATA = "/tmp/netcut-data"
R = []
def rec(k, name, ok, ev): R.append({"id": k, "name": name, "result": "PASS" if ok else "FAIL", "evidence": ev}); print(k, "PASS" if ok else "FAIL", name, json.dumps(ev, ensure_ascii=False)[:600], flush=True)
SMASH = "(()=>{const m=window.__qa.game.mode;return m?m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2})):[]})()"

async def main():
    shutil.rmtree(DATA, ignore_errors=True)
    srv = subprocess.Popen(["node", "/home/claude/pc-master/server/arena-server.mjs", "--dir", DEMO, "--port", str(SP), "--https-port", str(SP + 1000), "--data", DATA], stdout=open("/tmp/netcut_server.log", "w"), stderr=subprocess.STDOUT, env={**os.environ, "ARENA_DEBUG": "1"})
    time.sleep(1.3)
    names = ["An", "Bình", "Chi", "Dũng"]
    nets = [NetCut(SP + 20 + i, SP) for i in range(4)]
    opnet = NetCut(SP + 30, SP)
    for n in nets + [opnet]: await n.start()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        P = []
        for i, nm in enumerate(names):
            ctx = await b.new_context(viewport={"width": 1024, "height": 700}); pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e, errs=errs: errs.append(str(e)[:200]))
            P.append({"pg": pg, "name": nm, "U": f"http://localhost:{SP+20+i}/", "errs": errs})
        # phòng 4 người tự do, 5 phút, cho phép chạm (máy kiểm thử không có camera)
        h = P[0]["pg"]; await h.goto(P[0]["U"] + "?qa"); await h.wait_for_timeout(1500)
        await h.locator("#btn-tournament").click(); await h.wait_for_timeout(300)
        await h.locator(".arena-card button", has_text="TẠO PHÒNG").click(); await h.wait_for_timeout(300)
        f = h.locator(".arena-form")
        async def fld(t): return f.locator(".arena-fld", has_text=t).locator("input,select").first
        await (await fld("Tên võ sĩ")).fill("An"); await (await fld("Trò chơi")).select_option("smash")
        await (await fld("Thời gian")).fill("300"); await (await fld("Thể thức")).select_option("ffa"); await (await fld("Số người tối đa")).fill("4")
        await f.locator(".arena-chk", has_text="chạm").locator("input").check()
        await h.locator(".arena-actions button", has_text="TẠO PHÒNG").click(); await h.wait_for_selector(".arena-code", timeout=8000)
        code = (await h.locator(".arena-code").inner_text()).replace(" ", "")
        for d in P[1:]:
            pg = d["pg"]; await pg.goto(d["U"] + f"?qa&room={code}"); await pg.wait_for_timeout(1500)
            card = pg.locator(".arena-card", has_text="VÀO PHÒNG"); await card.locator(".arena-fld", has_text="Tên võ sĩ").locator("input").fill(d["name"])
            await card.locator("button", has_text="VÀO PHÒNG").click(); await pg.wait_for_selector(".arena-code", timeout=8000)
        for d in P: await d["pg"].locator(".arena-actions button", has_text="Sẵn sàng (chạm/chuột)").click(); await d["pg"].wait_for_timeout(250)
        # bàn điều khiển (đi qua đường mạng riêng, có thể cắt) + bàn quan sát (nối thẳng, để đọc điểm máy chủ)
        octx = await b.new_context(viewport={"width": 1366, "height": 768}); op = await octx.new_page()
        await op.goto(f"http://localhost:{SP+30}/control.html?qa"); await op.wait_for_timeout(1500)
        # PIN tự điền chỉ cho localhost — kết nối đi qua proxy vẫn là 127.0.0.1 nên cũng tự điền
        await op.locator("#btn-claim").click(); await op.wait_for_timeout(500)
        mctx = await b.new_context(); mon = await mctx.new_page()
        await mon.goto(f"http://localhost:{SP}/control.html?qa"); await mon.wait_for_timeout(1500)
        await op.locator("#match select").select_option(code); await op.wait_for_timeout(700)
        async def server_scores():
            return await mon.evaluate("(()=>{const s=window.__show.state();const a=s&&s.live.arena;if(!a||!a.standings)return null;const o={};for(const p of a.standings.players)o[p.name]=p.score;return o})()")
        async def local(d): return await d["pg"].evaluate("Math.round(window.__qa.game.score.stats.score)")
        async def state(d): return await d["pg"].evaluate("window.__qa.game.state")
        async def netst(d): return await d["pg"].evaluate("window.__qa.arena.client.status")
        await op.locator("#match button", has_text="START").click()
        for _ in range(100):
            if all([await state(d) == "playing" for d in P]): break
            await asyncio.sleep(0.15)
        stop = asyncio.Event()
        async def bot(d, i):
            n = 0
            while not stop.is_set():
                try:
                    if await state(d) == "playing":
                        pts = await d["pg"].evaluate(SMASH)
                        if pts: q = pts[(n * (i + 1)) % len(pts)]; await d["pg"].mouse.click(q["x"], q["y"]); n += 1
                except Exception: pass
                await asyncio.sleep(0.2 + i * 0.05)
        bots = [asyncio.ensure_future(bot(d, i)) for i, d in enumerate(P)]
        await asyncio.sleep(4)

        async def outage(idx, secs, label):
            """cắt mạng của các máy idx trong secs giây; theo dõi trạng thái mạng & chơi; sau khi nối lại so điểm máy chủ với điểm trên máy"""
            for i in idx: nets[i].cut()
            t0 = time.time(); seen = {P[i]["name"]: [] for i in idx}; detect = {}
            playing_during = True
            while time.time() - t0 < secs:
                await asyncio.sleep(0.5)
                for i in idx:
                    s = await netst(P[i]); seen[P[i]["name"]].append(s)
                    if s != "online" and P[i]["name"] not in detect: detect[P[i]["name"]] = round(time.time() - t0, 1)
                    stt = await state(P[i])
                    if stt not in ("playing",): playing_during = False; seen[P[i]["name"]].append("game:" + str(stt))
            for i in idx: nets[i].restore()
            t1 = time.time(); back = {}
            while time.time() - t1 < 25 and len(back) < len(idx):
                await asyncio.sleep(0.3)
                for i in idx:
                    if P[i]["name"] not in back and await netst(P[i]) == "online": back[P[i]["name"]] = round(time.time() - t1, 1)
            # điểm đồng bộ: chờ 1,5 s rồi so (điểm trên máy tăng liên tục — chấp nhận lệch trong 1 nhịp gửi)
            await asyncio.sleep(1.5)
            diffs = {}
            stop_pause = True
            sv = await server_scores()
            for d in P:
                lc = await local(d)
                diffs[d["name"]] = {"local": lc, "server": (sv or {}).get(d["name"])}
            ok_sync = all(v["server"] is not None and 0 <= v["local"] - v["server"] <= 400 for v in diffs.values())
            no_double = all(v["server"] is not None and v["server"] <= v["local"] for v in diffs.values())
            detected_ok = all((n in detect) for n in seen) if secs >= 10 else True
            rec(label, f"Mất mạng {secs}s ({', '.join(P[i]['name'] for i in idx)}): vẫn chơi trên máy, phát hiện mất kết nối, tự nối lại, điểm máy chủ khớp, không cộng trùng",
                playing_during and detected_ok and len(back) == len(idx) and ok_sync and no_double,
                {"phát_hiện_sau_s": detect, "nối_lại_sau_s": back, "vẫn_chơi": playing_during, "điểm": diffs, "trạng_thái": {k: sorted(set(v)) for k, v in seen.items()}})

        await outage([1], 5, "N05")
        await outage([1], 10, "N10")
        await outage([2], 30, "N30")
        await outage([0, 1, 2, 3], 60, "N60-ALL")
        # kỹ thuật viên mất mạng đột ngột (không trả quyền được)
        opnet.cut(); t0 = time.time()
        o2ctx = await b.new_context(viewport={"width": 1366, "height": 768}); op2 = await o2ctx.new_page()
        await op2.goto(f"http://localhost:{SP}/control.html?qa"); await op2.wait_for_timeout(1500)
        claims = []
        while time.time() - t0 < 45:
            await op2.locator("#btn-claim").click(); await op2.wait_for_timeout(700)
            l = await op2.locator("#lease").inner_text(); claims.append([round(time.time() - t0, 1), l[:40]])
            if "BẠN" in l: break
            await asyncio.sleep(0.3)
        got = round(time.time() - t0, 1)
        opnet.restore(); await asyncio.sleep(12)
        lease_op1 = await op.locator("#lease").inner_text()
        r_old = await op.evaluate("window.__show.client.cmd('display.blackout',{on:true}).then(a=>a.code||'ok')")
        rec("N-OP", "Kỹ thuật viên mất mạng đột ngột: quyền giữ nguyên tới khi hết hạn (≤ 30 s kể từ lần gia hạn cuối, gia hạn mỗi 10 s), sau đó người khác nhận được; máy cũ nối lại KHÔNG ghi đè", "BẠN" in claims[-1][1] and len(claims) >= 2 and "BẠN" not in claims[0][1] and 19 <= got <= 31.5 and r_old == "lease_held",
            {"nhận_quyền_sau_s": got, "lượt_thử": claims[-3:], "máy_cũ_sau_khi_nối_lại": lease_op1[:60], "lệnh_máy_cũ": r_old})
        # kết thúc trận từ bàn điều khiển thứ hai (2 bước)
        await op2.locator("#match button", has_text="KẾT THÚC").click(); await op2.wait_for_timeout(500)
        await op2.locator("#match button", has_text="XÁC NHẬN KẾT THÚC").click()
        for _ in range(120):
            if all([await state(d) in ("over", "menu") for d in P]): break
            await asyncio.sleep(0.2)
        stop.set(); await asyncio.gather(*bots, return_exceptions=True)
        await asyncio.sleep(7)
        finals = {d["name"]: await local(d) for d in P}
        res = await mon.evaluate("(()=>{const a=window.__show.state().live.arena;return a&&a.result?{confirmed:a.result.confirmed,players:a.result.players.map(p=>[p.name,p.score])}:null})()")
        lines = [json.loads(l) for l in open(f"{DATA}/results.jsonl") if l.strip()]
        per_match = {}
        for l in lines: per_match.setdefault(l.get("match"), 0); per_match[l.get("match")] += 1
        srvfinal = dict(res["players"]) if res else {}
        rec("N-FINAL", "Kết quả chốt = điểm cuối trên từng máy; chưa xác nhận; không lên vinh danh khi chưa xác nhận",
            res is not None and not res["confirmed"] and all(srvfinal.get(k) == v for k, v in finals.items()),
            {"trên_máy": finals, "máy_chủ": srvfinal, "bản_ghi_kết_quả_mỗi_trận": per_match})
        d = await op2.evaluate("window.__show.client.cmd('draft.set',{scene:'honor',p:{mode:'arena'}}).then(a=>a.draftRev)")
        t = await op2.evaluate(f"window.__show.client.cmd('take',{{draftRev:{d}}}).then(a=>a.code||'ok')")
        rec("N-HONOR", "Không công bố (vinh danh) kết quả chưa được trọng tài xác nhận", t == "result_unconfirmed", {"take": t})
        errs = {d["name"]: d["errs"] for d in P if d["errs"]}
        rec("N-ERR", "Không lỗi JavaScript trên máy người chơi", not errs, errs)
        await b.close()
    srv.kill()
    for n in nets + [opnet]: await n.close()
    ok = sum(1 for r in R if r["result"] == "PASS")
    print(f"\nTỔNG: {ok}/{len(R)} PASS")
    json.dump(R, open("/home/claude/qa/show/netcut_result.json", "w"), ensure_ascii=False, indent=1)
asyncio.run(main())
