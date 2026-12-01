import asyncio, subprocess, time
from playwright.async_api import async_playwright
async def main():
    srv=subprocess.Popen(["python3","-m","http.server","8841","-d","/home/claude"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for st in ["demo-adult","demo-kids"]:
          for vp0,vp1 in [((390,844),(844,390)),((1920,1080),(390,844))]:
            pg=await b.new_page(viewport={"width":vp0[0],"height":vp0[1]})
            await pg.goto(f"http://localhost:8841/{st}/?qa"); await pg.wait_for_timeout(1400)
            await pg.locator('.choose-card[data-mode="bag"] .choose-touch').click(); await pg.wait_for_timeout(300)
            if await pg.locator(".fighter-dialog[open]").count():
                await pg.locator(".fighter-dialog .fighter-input").fill("QA"); await pg.locator(".fighter-go").click()
            await pg.wait_for_timeout(4500)
            await pg.set_viewport_size({"width":vp1[0],"height":vp1[1]}); await pg.wait_for_timeout(900)
            info=await pg.evaluate("""(()=>{const r=document.getElementById('btn-resume');const b=r.getBoundingClientRect();const ov=document.getElementById('overlay');return {state:window.__qa.game.state,bodyState:document.body.dataset.state,resumeHidden:r.hidden,resumeVisible:!!r.offsetParent,rect:[b.x|0,b.y|0,b.width|0,b.height|0],vh:innerHeight,overlayHidden:ov?ov.hidden:null,overlayScroll:ov?[ov.scrollHeight,ov.clientHeight]:null}})()""")
            print(st,vp0,"->",vp1,info)
            await pg.screenshot(path=f"/home/claude/qa/ui/rot_{st}_{vp1[0]}.png")
            await pg.close()
        await b.close()
    srv.kill()
asyncio.run(main())
