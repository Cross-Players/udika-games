# rc.7 P0.2 — CHẾ ĐỘ ENGINE RIÊNG: game + camera ở cửa sổ ENGINE; LED (mirror) chỉ trình chiếu.
# Kiểm: ván SOLO chạy trên ENGINE; ĐÓNG / TẢI LẠI / MỞ LẠI LED giữa ván → ván KHÔNG dừng, không bị đánh dấu gián đoạn,
# điểm & đồng hồ tiếp tục; LED mirror không nhận lệnh ván, không báo ván; cảnh báo đúng trên bàn điều khiển; không phát nhạc cảnh ở engine.
# (Headless không chụp được cửa sổ → chỉ kiểm logic; hình chụp thật đã đo trên Windows bằng captest.)
import asyncio, subprocess, time, json, shutil
from playwright.async_api import async_playwright
PORT=8895; DATA="/tmp/engine-mode"; U=f"http://localhost:{PORT}/"; DEMO="/home/claude/demo-m"
BAG="(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.bags.filter(b=>b.state==='ready').map(b=>m.center(b,n)):[]})()"
R=[]
def rec(k,n,ok,ev): R.append({"id":k,"name":n,"result":"PASS" if ok else "FAIL","evidence":ev}); print(k,"PASS" if ok else "FAIL",n,json.dumps(ev,ensure_ascii=False)[:500],flush=True)
async def main():
    shutil.rmtree(DATA,ignore_errors=True)
    s=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir",DEMO,"--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.3)
    errs=[]
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1366,"height":768})
        ctl=await ctx.new_page(); eng=await ctx.new_page(); led=await ctx.new_page()
        for pg,n in ((ctl,"ctl"),(eng,"eng"),(led,"led")): pg.on("pageerror",lambda e,n=n:errs.append(n+":"+str(e)[:200]))
        await eng.set_viewport_size({"width":1280,"height":720}); await led.set_viewport_size({"width":1920,"height":1080})
        await ctl.goto(U+"control.html?qa"); await eng.goto(U+"display.html?view=engine&qa"); await led.goto(U+"display.html?view=mirror"); await ctl.wait_for_timeout(1800)
        await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(400)
        fr=lambda: next((f for f in eng.frames if "stage=1" in f.url),None)
        async def info():
            for _ in range(60):
                f=fr()
                if f:
                    try:
                        if await f.evaluate("!!window.__stage"): return await f.evaluate("window.__stage.info()")
                    except Exception: pass
                await eng.wait_for_timeout(150)
        async def btn(t): await ctl.locator("#match button",has_text=t).first.evaluate("e=>e.click()"); await ctl.wait_for_timeout(400)
        ed=ctl.locator("#editor"); await ctl.locator(".scene-btn",has_text="Gameplay").click()
        await ed.locator(".fld",has_text="Chế độ").locator("select").select_option("solo")
        await ed.locator(".fld",has_text="Trò chơi").locator("select").select_option("bag")
        await ed.locator(".fld",has_text="Thời lượng").locator("input").fill("60"); await ed.locator(".fld",has_text="Thời lượng").locator("input").press("Tab")
        await ed.locator(".fld",has_text="Người chơi SOLO").locator("input").fill("Khách E"); await ctl.wait_for_timeout(400)
        await ctl.locator("#btn-take").click(); await info(); await btn("Dùng chạm/chuột"); await ctl.wait_for_timeout(600); await btn("START")
        for _ in range(60):
            i=await info()
            if i and i["state"]=="playing": break
            await eng.wait_for_timeout(200)
        st=await ctl.evaluate("window.__show.state()")
        views=sorted((d.get("info") or {}).get("view","?") for d in st["displays"])
        led_iframes=await led.locator("iframe").count()
        rec("E1","ENGINE chạy ván SOLO; LED mirror KHÔNG tạo khung game / không chạy AI; máy chủ thấy 2 cửa sổ (engine + mirror)",
            i["state"]=="playing" and led_iframes==0 and views==["engine","mirror"],{"engine":i["state"],"led_iframe":led_iframes,"views":views})
        box=await eng.evaluate("(()=>{const r=document.querySelector('#stage iframe').getBoundingClientRect();return {x:r.x,y:r.y}})()")
        async def play(sec):
            t0=time.time();n=0
            while time.time()-t0<sec:
                try:
                    pts=await fr().evaluate(BAG)
                    if pts: q=pts[n%len(pts)]; await eng.mouse.click(box["x"]+q["x"],box["y"]+q["y"]); n+=1
                except Exception: pass
                await eng.wait_for_timeout(120)
        await play(4); a=await info()
        await led.close(); await ctl.wait_for_timeout(1500)
        await play(3); b2=await info(); st=await ctl.evaluate("window.__show.state()")
        alerts=await ctl.locator("#alerts").inner_text()
        rec("E2","ĐÓNG LED giữa ván: ván trên ENGINE VẪN CHẠY (không tạm dừng, không 'gián đoạn'), điểm tiếp tục tăng, đồng hồ chạy; bàn điều khiển báo LED chưa kết nối + ván vẫn chạy",
            b2["state"]=="playing" and b2["score"]>a["score"] and b2["timeLeftMs"]<a["timeLeftMs"] and not st.get("soloResume") and "vẫn chạy bình thường trên cửa sổ ENGINE" in alerts,
            {"trước":[a["score"],a["timeLeftMs"]],"sau":[b2["state"],b2["score"],b2["timeLeftMs"]],"soloResume":st.get("soloResume"),"alert":alerts[:160]})
        led=await ctx.new_page(); led.on("pageerror",lambda e:errs.append("led2:"+str(e)[:200])); await led.goto(U+"display.html?view=mirror"); await led.wait_for_timeout(1500)
        await eng.evaluate("window.__keep=1")
        await led.reload(); await led.wait_for_timeout(1500)
        await play(2); c=await info(); scn=await led.evaluate("document.getElementById('scene').dataset.scene")
        rec("E3","MỞ LẠI + TẢI LẠI LED giữa ván: ván không bị nạp lại (cùng mã ván), không mất điểm; LED trở lại đúng cảnh Gameplay",
            c["state"]=="playing" and c["roundId"]==a["roundId"] and c["score"]>=b2["score"] and scn=="gameplay",{"roundId":[a["roundId"],c["roundId"]],"điểm":c["score"],"cảnh_LED":scn})
        # lệnh "Tải lại LED" từ bàn điều khiển: chỉ tải lại LED, engine không bị nạp lại
        ctl.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await eng.evaluate("window.__keep=1"); await led.evaluate("window.__keepLed=1")
        await ctl.locator("#ledpanel button",has_text="Tải lại LED").click(); await ctl.wait_for_timeout(3000)
        d=await info(); kept=await eng.evaluate("window.__keep===1"); led_reloaded=await led.evaluate("window.__keepLed!==1")
        rec("E7","Lệnh 'Tải lại LED' từ bàn điều khiển: LED tải lại, ENGINE KHÔNG tải lại, ván tiếp tục",kept and led_reloaded and d["state"]=="playing" and d["roundId"]==a["roundId"] and d["score"]>=c["score"],{"engine_giữ_nguyên":kept,"led_đã_tải_lại":led_reloaded,"engine":[d["state"],d["score"]]})
        bgm_eng=await eng.evaluate("(()=>{const a=document.getElementById('bgm');return a?!a.paused:false})()")
        rec("E4","Engine không phát nhạc nền / tiếng cảnh (tránh trùng âm thanh với LED)", not bgm_eng, {"bgm_engine_playing":bgm_eng})
        await btn("KẾT THÚC"); await btn("XÁC NHẬN KẾT THÚC"); await ctl.wait_for_timeout(1500)
        fin=await info(); st=await ctl.evaluate("window.__show.state()")
        bd=[x for x in st["live"].get("soloBoard",[]) if x["name"]=="Khách E"]
        rec("E5","Kết thúc: điểm chốt từ ENGINE lên bảng thành tích đúng 1 lần",len(bd)==1 and bd[0]["score"]==fin["score"],{"engine":[fin["state"],fin["score"]],"bảng":bd})
        rec("E6","Không lỗi JavaScript",not errs,{"errs":errs[:4]})
        await b.close()
    finally: s.kill()
    json.dump(R,open("/home/claude/qa/show/engine_mode_result.json","w"),ensure_ascii=False,indent=1)
    print("TỔNG",sum(r["result"]=="PASS" for r in R),"/",len(R))
asyncio.run(main())
