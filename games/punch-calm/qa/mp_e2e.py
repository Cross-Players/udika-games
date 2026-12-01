# ARENA end-to-end: máy chủ điều phối THẬT + nhiều trình duyệt độc lập (mỗi trình duyệt = 1 thiết bị, chạy game thật).
# Đầu vào: chạm/chuột (máy kiểm thử không có camera vật lý) — phòng bật "cho phép chạm". KHÔNG có dữ liệu giả:
# điểm do game thật tính trên từng trình duyệt rồi gửi lên máy chủ; script so điểm máy chủ với điểm của từng máy.
import asyncio, subprocess, time, json, sys, os, shutil
from playwright.async_api import async_playwright
PORT=8790; DATA="/tmp/arena-e2e"; DEMO=sys.argv[1] if len(sys.argv)>1 else "/home/claude/demo"
FMT=sys.argv[2] if len(sys.argv)>2 else "team"   # duel | ffa | team
N={"duel":2,"ffa":4,"team":4}[FMT]
GAME=sys.argv[3] if len(sys.argv)>3 else "smash"
DUR=int(sys.argv[4]) if len(sys.argv)>4 else 20
TAG=f"{FMT}_{GAME}"
SHOT=f"/home/claude/qa/ui/mp_{TAG}"
U=f"http://localhost:{PORT}/"
BOT={"smash":"(()=>{const m=window.__qa.game.mode;return m?m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2})):[]})()",
     "bag":"(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.bags.filter(b=>b.state==='ready').map(b=>m.center(b,n)):[]})()",
     "rush":"(()=>{const m=window.__qa.game.mode;return m?m.pads.filter(p=>p.state==='on').map(p=>({x:p.x,y:p.y})):[]})()",
     "boss":"(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.weak.filter(w=>w.open).map(w=>m.spot(w,n)):[]})()"}
VP=[(1366,768),(390,844),(844,390),(1024,768)]
log={}
def rec(k,v): log[k]=v; print(k, json.dumps(v,ensure_ascii=False)[:600], flush=True)

async def main():
    shutil.rmtree(DATA,ignore_errors=True)
    srv=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir",DEMO,"--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
    time.sleep(1.2)
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch(args=["--enable-precise-memory-info"])
        devs=[]
        for i in range(N):
            ctx=await b.new_context(viewport={"width":VP[i][0],"height":VP[i][1]},has_touch=(i in (1,2)),ignore_https_errors=(i>0))
            pg=await ctx.new_page(); errs=[]; pg.on("pageerror",lambda e,errs=errs: errs.append(str(e)[:200]))
            devs.append({"pg":pg,"errs":errs,"name":["Lan Anh","Minh Quân","Thu Hà","Đức Huy"][i]})
        host=devs[0]["pg"]
        await host.goto(U+"?qa"); await host.wait_for_timeout(1500)
        await host.locator("#btn-tournament").click(); await host.wait_for_timeout(300)
        await host.screenshot(path=f"{SHOT}_0_hub.png")
        await host.get_by_role("button",name="TẠO PHÒNG").first.click(); await host.wait_for_timeout(300)
        form=host.locator(".arena-form")
        flds=form.locator(".arena-fld")
        async def fld(label): return form.locator(".arena-fld",has_text=label).locator("input,select").first
        await (await fld("Tên phòng")).fill("Giải UDIKA Arena")
        await (await fld("Tên chương trình")).fill("UDIKA Family Day")
        await (await fld("Tên võ sĩ")).fill(devs[0]["name"])
        await (await fld("Trò chơi")).select_option(GAME)
        await (await fld("Thời gian")).fill(str(DUR))
        await (await fld("Thể thức")).select_option(FMT)
        if FMT!="duel": await (await fld("Số người tối đa")).fill(str(N))
        await form.locator(".arena-chk",has_text="chạm").locator("input").check()
        await host.screenshot(path=f"{SHOT}_1_create.png")
        await host.locator(".arena-actions button",has_text="TẠO PHÒNG").click()
        await host.wait_for_selector(".arena-code",timeout=8000)
        code=(await host.locator(".arena-code").inner_text()).replace(" ","")
        rec("room_code",code)
        # QR trên màn hình trỏ đúng link vào phòng
        qr_title=await host.locator(".arena-qr").get_attribute("title")
        rec("qr_url",qr_title)
        import re as _re
        rec("qr_is_lan_https", bool(_re.match(r"https://\d+\.\d+\.\d+\.\d+:\d+/\?room=\d{6}$",qr_title)))
        # máy kiểm thử: không định tuyến được tới IP LAN giả lập từ trình duyệt → dùng 127.0.0.1 (cùng chứng chỉ, có SAN 127.0.0.1)
        qr_title=_re.sub(r"https://[\d.]+:","https://127.0.0.1:",qr_title)
        # LED
        lctx=await b.new_context(viewport={"width":1920,"height":1080}); led=await lctx.new_page(); led_errs=[]; led.on("pageerror",lambda e: led_errs.append(str(e)[:200]))
        await led.goto(U+f"led.html?room={code}"); await led.wait_for_timeout(1200)
        # người chơi vào bằng link (như quét QR)
        for d in devs[1:]:
            pg=d["pg"]; await pg.goto(qr_title.replace("?","?qa&")); await pg.wait_for_timeout(1500)
            await pg.locator(".arena-card",has_text="VÀO PHÒNG").locator(".arena-fld",has_text="Tên võ sĩ").locator("input").fill(d["name"])
            await pg.locator(".arena-card button",has_text="VÀO PHÒNG").click()
            await pg.wait_for_selector(".arena-code",timeout=8000)
        await host.wait_for_timeout(800)
        # 2v2: chủ phòng xếp đội thủ công (Lan Anh+Minh Quân = Blue, Thu Hà+Đức Huy = Red)
        if FMT=="team":
            await host.wait_for_timeout(500)
            for nm,team in [("Minh Quân","T1"),("Thu Hà","T2"),("Đức Huy","T2")]:
                await host.locator(".arena-member",has_text=nm).locator("select").select_option(team); await host.wait_for_timeout(350)
        for d in devs:
            await d["pg"].locator(".arena-actions button",has_text="Sẵn sàng (chạm/chuột)").click(); await d["pg"].wait_for_timeout(250)
        await host.wait_for_timeout(900)
        await host.screenshot(path=f"{SHOT}_2_lobby_host.png"); await devs[1]["pg"].screenshot(path=f"{SHOT}_2_lobby_phone.png")
        await led.screenshot(path=f"{SHOT}_2_led_wait.png")
        st=await host.locator(".arena-start").is_enabled(); rec("start_enabled_when_all_ready",st)
        await host.locator(".arena-start").click()
        t_click=time.time()
        # thời điểm vào trạng thái "playing" trên từng máy (đồng bộ)
        async def play_at(pg):
            for _ in range(200):
                if await pg.evaluate("window.__qa.game.state")=="playing": return await pg.evaluate("Date.now()")
                await pg.wait_for_timeout(25)
            return None
        starts=await asyncio.gather(*[play_at(d["pg"]) for d in devs])
        rec("play_start_epoch_ms",starts); rec("start_spread_ms",(max(starts)-min(starts)) if all(starts) else None)
        await led.wait_for_timeout(300)
        # đánh thật trên từng máy (mỗi máy nhịp khác nhau → điểm khác nhau)
        async def bot(d,i):
            pg=d["pg"]; n=0
            while True:
                stt=await pg.evaluate("window.__qa.game.state")
                if stt!="playing": break
                pts=await pg.evaluate(BOT.get(GAME,"[]"))
                if pts:
                    q=pts[(n*(i+1))%len(pts)]
                    await pg.mouse.click(q["x"],q["y"]); n+=1
                await pg.wait_for_timeout(120+i*70)
            return n
        mid=asyncio.ensure_future(asyncio.sleep(DUR*0.55))
        bots=asyncio.gather(*[bot(d,i) for i,d in enumerate(devs)])
        await mid
        for i,d in enumerate(devs): await d["pg"].screenshot(path=f"{SHOT}_3_play_dev{i+1}.png")
        await led.screenshot(path=f"{SHOT}_3_led_live.png")
        clicks=await bots
        rec("clicks_per_device",clicks)
        local=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in devs]
        rec("local_scores",local)
        for d in devs: await d["pg"].wait_for_selector(".arena-result:not([hidden])",timeout=15000)
        await host.wait_for_timeout(800)
        res=[await d["pg"].evaluate("[...document.querySelectorAll('.ar-players .ar-row')].map(r=>[r.querySelector('.ar-rank').textContent,r.querySelector('.ar-name b').textContent,r.querySelector('.ar-score').textContent])") for d in devs]
        rec("result_on_each_device",res[0]); rec("results_identical_on_all_devices",all(x==res[0] for x in res))
        srvscores={r[1]:int(r[2].replace(".","").replace(",","")) for r in res[0]}
        rec("server_equals_local",{d["name"]:(srvscores.get(d["name"]),local[i]) for i,d in enumerate(devs)})
        if FMT=="team":
            teams=await host.evaluate("[...document.querySelectorAll('.ar-team')].map(r=>[r.querySelector('b').textContent,r.querySelector('.ar-score').textContent])")
            rec("teams",teams)
        for i,d in enumerate(devs): await d["pg"].screenshot(path=f"{SHOT}_4_result_dev{i+1}.png")
        await led.wait_for_timeout(600); await led.screenshot(path=f"{SHOT}_4_led_result.png")
        await host.locator(".arena-result button",has_text="xác nhận").click(); await host.wait_for_timeout(700)
        conf=await devs[1]["pg"].locator(".ar-confirm").inner_text(); rec("confirm_visible_to_players",conf)
        # CSV
        tok=await host.evaluate("JSON.parse(sessionStorage.getItem('punchcalm.arena.session')).token")
        rec("csv_token_in_url_rejected", await host.evaluate(f"fetch('/arena/api/rooms/{code}/results.csv?token='+encodeURIComponent({json.dumps(tok)})).then(r=>r.status)"))
        async with host.expect_download() as dl:
            await host.evaluate("window.__qa.arena.downloadCsv()")
        d=await dl.value; csv=open(await d.path(),encoding="utf-8-sig").read()
        open(f"{SHOT}_results.csv","w").write(csv); rec("csv_lines",len(csv.strip().splitlines()))
        # trận mới
        await host.locator(".arena-result button",has_text="TRẬN MỚI").click(); await host.wait_for_timeout(1000)
        back=[await d["pg"].evaluate("!!document.querySelector('.arena:not([hidden]) .arena-code')") for d in devs]
        rec("all_back_in_lobby_after_new_match",back)
        rec("page_errors",{d["name"]:d["errs"] for d in devs}|{"LED":led_errs})
        await b.close()
    finally:
        srv.terminate()
        out=srv.communicate(timeout=3)[0]
        rec("server_log_tail",out.strip().splitlines()[-4:])
        rec("audit_lines",sum(1 for _ in open(f"{DATA}/audit.jsonl")) if os.path.exists(f"{DATA}/audit.jsonl") else 0)
    json.dump(log,open(f"/home/claude/qa/mp_{TAG}.json","w"),ensure_ascii=False,indent=1)
asyncio.run(main())
