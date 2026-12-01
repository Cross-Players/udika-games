import asyncio, subprocess, time
from playwright.async_api import async_playwright
OV="""(()=>{const tb=[...document.querySelectorAll('.topbar > *')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect());const hud=[...document.querySelectorAll('.hud > *')].filter(e=>e.offsetParent&&getComputedStyle(e).visibility!=='hidden').map(e=>e.getBoundingClientRect());let n=0;for(const a of tb)for(const b of hud)if(a.left<b.right-2&&a.right>b.left+2&&a.top<b.bottom-2&&a.bottom>b.top+2)n++;return n})()"""
async def main():
    srv=subprocess.Popen(["python3","-m","http.server","8842","-d","/home/claude"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for st in ["demo-adult","demo-kids"]:
            for vp in [(844,390),(1024,768),(1180,820),(390,844),(1366,768)]:
                pg=await b.new_page(viewport={"width":vp[0],"height":vp[1]},has_touch=True)
                await pg.goto(f"http://localhost:8842/{st}/?qa"); await pg.wait_for_timeout(1400)
                await pg.locator('.choose-card[data-mode="smash"] .choose-touch').click(); await pg.wait_for_timeout(300)
                if await pg.locator(".fighter-dialog[open]").count():
                    await pg.locator(".fighter-dialog .fighter-input").fill("QA"); await pg.locator(".fighter-go").click()
                await pg.wait_for_timeout(4500); await pg.screenshot(path=f"/home/claude/qa/ui/solo_land_{st}_{vp[0]}.png")
                print(st,vp,"topbar/HUD overlaps:",await pg.evaluate(OV))
                await pg.close()
        await b.close()
    srv.kill()
asyncio.run(main())
