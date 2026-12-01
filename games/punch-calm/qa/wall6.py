import asyncio, subprocess, time, sys
from playwright.async_api import async_playwright
PORT=8817
PTS="(()=>{const m=window.__qa.game.mode;return m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2,hp:b.hp}))})()"
async def run(b,style,vp):
    d=f"/home/claude/qa/ui/wall_{style}_{vp[0]}"
    pg=await b.new_page(viewport={"width":vp[0],"height":vp[1]})
    errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
    await pg.goto(f"http://localhost:{PORT}/{style}/?qa"); await pg.wait_for_timeout(1400)
    await pg.locator('.choose-card[data-mode="smash"] .choose-touch').click(); await pg.wait_for_timeout(300)
    if await pg.locator(".fighter-dialog[open]").count():
        await pg.locator(".fighter-dialog .fighter-input").fill("Lan Anh"); await pg.locator(".fighter-go").click()
    await pg.wait_for_timeout(3600)
    await pg.screenshot(path=d+"_1_intact.png")
    # crack: hit several distinct blocks once-twice (high hp ones)
    pts=await pg.evaluate(PTS); multi=[p for p in pts if p["hp"]>1] or pts
    for p in multi[:4]:
        await pg.mouse.click(p["x"]-8,p["y"]+5); await pg.wait_for_timeout(120)
    await pg.wait_for_timeout(250); await pg.screenshot(path=d+"_2_cracked.png")
    pts=await pg.evaluate(PTS); p=pts[0]; n0=len(pts)
    for _ in range(40):
        await pg.mouse.click(p["x"],p["y"]); await pg.wait_for_timeout(70)
        if len(await pg.evaluate(PTS))<n0: break
    await pg.wait_for_timeout(60); await pg.screenshot(path=d+"_3_breaking.png")
    for i in range(6):
        pts=await pg.evaluate(PTS)
        if not pts: break
        n0=len(pts)
        for _ in range(40):
            await pg.mouse.click(pts[-1]["x"],pts[-1]["y"]); await pg.wait_for_timeout(50)
            if len(await pg.evaluate(PTS))<n0: break
    await pg.wait_for_timeout(700); await pg.screenshot(path=d+"_4_partial.png")
    layer0=await pg.evaluate("window.__qa.game.mode.layer"); shot=False
    for i in range(900):
        pts=await pg.evaluate(PTS)
        if await pg.evaluate("window.__qa.game.mode.layer")!=layer0 and not shot:
            await pg.wait_for_timeout(200); await pg.screenshot(path=d+"_5_layer.png"); shot=True; break
        if pts: await pg.mouse.click(pts[0]["x"],pts[0]["y"])
        await pg.wait_for_timeout(35)
    await pg.wait_for_selector("#result:not([hidden]), .result[open], #screen-result.active", timeout=70000)
    await pg.wait_for_timeout(1800); await pg.screenshot(path=d+"_6_result.png")
    print(style,vp,"layerShot",shot,"errs",errs[:2])
    await pg.close()
async def main():
    srv=subprocess.Popen(["python3","-m","http.server",str(PORT),"-d","/home/claude"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for st in ["demo-adult","demo-kids"]:
            for vp in [(1920,1080),(390,844)]: await run(b,st,vp)
        await b.close()
    srv.kill()
asyncio.run(main())
