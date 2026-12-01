import asyncio, subprocess, time, json, sys
from playwright.async_api import async_playwright
N=int(sys.argv[1]) if len(sys.argv)>1 else 60
MODES=["clown","bag","rush","smash","boss","hunt","dodge"]
FF="(()=>{const c=window.__qa.game.clock;c.accumulated=c.durationMs+10;})()"
async def main():
    srv=subprocess.Popen(["python3","-m","http.server","8836","-d","/home/claude/demo-adult"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--enable-precise-memory-info","--js-flags=--expose-gc"])
        pg=await b.new_page(viewport={"width":1366,"height":768})
        await pg.goto("http://localhost:8836/?qa"); await pg.wait_for_timeout(1500)
        async def heap():
            await pg.evaluate("gc();gc()"); await pg.wait_for_timeout(300); await pg.evaluate("gc()")
            return await pg.evaluate("Math.round(performance.memory.usedJSHeapSize/1048576*10)/10")
        out={}
        for i in range(N):
            m=MODES[i%7]
            if i==0: 
                await pg.locator(f'.choose-card[data-mode="{m}"] .choose-touch').click(); await pg.wait_for_timeout(250)
                if await pg.locator(".fighter-dialog[open]").count():
                    await pg.locator(".fighter-dialog .fighter-input").fill("H"); await pg.locator(".fighter-go").click()
            else:
                await pg.locator("#btn-result-menu").click(); await pg.wait_for_timeout(250)
                await pg.locator(f'.choose-card[data-mode="{m}"] .choose-touch').click(); await pg.wait_for_timeout(250)
                if await pg.locator(".fighter-dialog[open]").count():
                    await pg.locator(".fighter-dialog .fighter-input").fill("H"); await pg.locator(".fighter-go").click()
            for _ in range(100):
                if await pg.evaluate("window.__qa.game.state")=="playing": break
                await pg.wait_for_timeout(100)
            for k in range(6): await pg.mouse.click(300+k*150,400); await pg.wait_for_timeout(60)
            await pg.evaluate(FF); await pg.wait_for_selector("#result:not([hidden])",timeout=10000); await pg.wait_for_timeout(300)
            if i in (6,20,34,48,62,76,90,99): out[i+1]=await heap(); print(i+1,out[i+1],flush=True)
        await b.close()
    srv.kill()
asyncio.run(main())
