# Máy chủ khởi động lại GIỮA ván SOLO trên LED: ván có tiếp tục / có mất điểm không; kết quả cuối có lên bảng không.
import asyncio, subprocess, time, json, shutil
from playwright.async_api import async_playwright
PORT=8890; DATA="/tmp/srv-restart"; U=f"http://localhost:{PORT}/"; DEMO="/home/claude/demo-m"
BAG="(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.bags.filter(b=>b.state==='ready').map(b=>m.center(b,n)):[]})()"
def srvp(): return subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir",DEMO,"--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
R=[]
def rec(k,n,ok,ev): R.append({"id":k,"name":n,"result":"PASS" if ok else "FAIL","evidence":ev}); print(k,"PASS" if ok else "FAIL",n,json.dumps(ev,ensure_ascii=False)[:400],flush=True)
async def main():
    shutil.rmtree(DATA,ignore_errors=True); s=srvp(); time.sleep(1.3); errs=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1366,"height":768})
        ctl=await ctx.new_page(); led=await ctx.new_page(); led.on("pageerror",lambda e:errs.append(str(e)[:200])); ctl.on("pageerror",lambda e:errs.append(str(e)[:200]))
        await led.set_viewport_size({"width":1920,"height":1080})
        await ctl.goto(U+"control.html?qa"); await led.goto(U+"display.html?qa"); await ctl.wait_for_timeout(1500)
        await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(400)
        fr=lambda: next((f for f in led.frames if "stage=1" in f.url),None)
        async def info():
            for _ in range(60):
                f=fr()
                if f:
                    try:
                        if await f.evaluate("!!window.__stage"): return await f.evaluate("window.__stage.info()")
                    except Exception: pass
                await led.wait_for_timeout(150)
        async def btn(t): await ctl.locator("#match button",has_text=t).first.evaluate("e=>e.click()"); await ctl.wait_for_timeout(400)
        ed=ctl.locator("#editor"); await ctl.locator(".scene-btn",has_text="Gameplay").click()
        await ed.locator(".fld",has_text="Chế độ").locator("select").select_option("solo")
        await ed.locator(".fld",has_text="Trò chơi").locator("select").select_option("bag")
        await ed.locator(".fld",has_text="Thời lượng").locator("input").fill("40"); await ed.locator(".fld",has_text="Thời lượng").locator("input").press("Tab")
        await ed.locator(".fld",has_text="Người chơi SOLO").locator("input").fill("Khách R"); await ctl.wait_for_timeout(400)
        await ctl.locator("#btn-take").click(); await info(); await btn("Dùng chạm/chuột"); await ctl.wait_for_timeout(600)
        await btn("START")
        for _ in range(60):
            i=await info()
            if i and i["state"]=="playing": break
            await led.wait_for_timeout(200)
        box=await led.evaluate("(()=>{const r=document.querySelector('#stage iframe').getBoundingClientRect();return {x:r.x,y:r.y}})()")
        async def play(sec):
            t0=time.time();n=0
            while time.time()-t0<sec:
                try:
                    pts=await fr().evaluate(BAG)
                    if pts: q=pts[n%len(pts)]; await led.mouse.click(box["x"]+q["x"],box["y"]+q["y"]); n+=1
                except Exception: pass
                await led.wait_for_timeout(120)
        await play(5); before=await info()
        s.kill(); s.wait(); t_down=time.time(); await led.wait_for_timeout(3000)
        during=await info()
        s=srvp(); await led.wait_for_timeout(5000)
        after=await info(); st=await ctl.evaluate("window.__show.state()")
        rec("RS1","Máy chủ tắt 3 s rồi chạy lại giữa ván SOLO: ván trên LED KHÔNG dừng, điểm không mất, máy chủ nhận lại trạng thái ván",
            before["state"]=="playing" and after["state"]=="playing" and after["score"]>=before["score"] and after["timeLeftMs"]<before["timeLeftMs"] and (st["live"].get("solo") or {}).get("state")=="playing",
            {"trước":[before["score"],before["timeLeftMs"]],"lúc_tắt":during and [during["state"],during["score"]],"sau":[after["state"],after["score"],after["timeLeftMs"]],"máy_chủ_thấy":(st["live"].get("solo") or {}).get("state")})
        await play(2)
        print("MATCH:", (await ctl.locator("#match").inner_text())[:300].replace("\n"," | "), "LEASE:", json.dumps((await ctl.evaluate("window.__show.state()")).get("lease"))[:200], "ALERTS:", (await ctl.locator("#alerts").inner_text())[:200].replace("\n"," | "))
        await btn("KẾT THÚC"); await btn("XÁC NHẬN KẾT THÚC"); await ctl.wait_for_timeout(1500)
        fin=await info(); st=await ctl.evaluate("window.__show.state()")
        bd=[x for x in st["live"].get("soloBoard",[]) if x["name"]=="Khách R"]
        rec("RS2","Kết thúc sau khi máy chủ khởi động lại: điểm cuối lên bảng thành tích đúng 1 lần, đúng điểm",len(bd)==1 and bd[0]["score"]==fin["score"],{"engine":fin and [fin["state"],fin["score"]],"bảng":bd})
        rec("RS3","Không lỗi JavaScript",not errs,{"errs":errs[:3]})
        await b.close()
    s.kill(); json.dump(R,open("/home/claude/qa/show/srv_restart_solo.json","w"),ensure_ascii=False,indent=1)
asyncio.run(main())
