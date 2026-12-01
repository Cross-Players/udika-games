# Đo hiệu năng HEADLESS (Chromium phần mềm, không GPU) — chỉ để so sánh trước/sau trên CÙNG máy, không phải số liệu thiết bị thật.
import asyncio, subprocess, time, sys, json
from playwright.async_api import async_playwright
d=sys.argv[1]; mode=sys.argv[2] if len(sys.argv)>2 else "smash"; tag=sys.argv[3] if len(sys.argv)>3 else "x"
BOT={"smash":"(()=>{const m=window.__qa.game.mode;return m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2}))})()"}
INIT="""(()=>{const fr=[];let last=0;function loop(t){if(last)fr.push(t-last);last=t;requestAnimationFrame(loop)}requestAnimationFrame(loop);window.__fr=fr;})();"""
async def main():
    srv=subprocess.Popen(["python3","-m","http.server","8891","-d",d],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--enable-precise-memory-info"])
        pg=await b.new_page(viewport={"width":1920,"height":1080}); await pg.add_init_script(INIT)
        await pg.goto("http://localhost:8891/?qa"); await pg.wait_for_timeout(1300)
        await pg.locator(f'.choose-card[data-mode="{mode}"] .choose-touch').click(); await pg.wait_for_timeout(250)
        if await pg.locator(".fighter-dialog[open]").count():
            await pg.locator(".fighter-dialog .fighter-input").fill("Perf"); await pg.locator(".fighter-go").click()
        await pg.wait_for_timeout(3300)
        await pg.evaluate("window.__fr.length=0")
        h0=await pg.evaluate("performance.memory.usedJSHeapSize")
        t0=time.time(); n=0
        while time.time()-t0<10:
            pts=await pg.evaluate(BOT[mode])
            if pts: await pg.mouse.click(pts[n%len(pts)]["x"],pts[n%len(pts)]["y"]); n+=1
            await pg.wait_for_timeout(110)
        fr=await pg.evaluate("window.__fr.slice()"); h1=await pg.evaluate("performance.memory.usedJSHeapSize")
        fr.sort(); avg=sum(fr)/len(fr)
        print(json.dumps({"tag":tag,"punches":n,"frames":len(fr),"fps_avg":round(1000/avg,1),"frame_ms_p50":round(fr[len(fr)//2],1),"frame_ms_p95":round(fr[int(len(fr)*0.95)],1),"frame_ms_max":round(fr[-1],1),"heap_MB_start":round(h0/1048576,1),"heap_MB_end":round(h1/1048576,1),"layer":await pg.evaluate("window.__qa.game.mode.layer")}))
        await b.close()
    srv.kill()
asyncio.run(main())
