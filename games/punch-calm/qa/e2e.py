import asyncio, subprocess, time, json, re, sys
from playwright.async_api import async_playwright
BOT={"smash":"(()=>{const m=window.__qa.game.mode;return m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2}))})()",
     "boss":"(()=>{const m=window.__qa.game.mode,n=performance.now();return m.weak.filter(w=>w.open).map(w=>m.spot(w,n))})()",
     "bag":"(()=>{const m=window.__qa.game.mode,n=performance.now();return m.bags.filter(b=>b.state==='ready').map(b=>m.center(b,n))})()",
     "rush":"(()=>{const m=window.__qa.game.mode;return m.pads.filter(p=>p.state==='on').map(p=>({x:p.x,y:p.y}))})()",
     "hunt":"(()=>{const g=window.__qa.game;return g.rewards?g.rewards.items.filter(i=>i.state==='available').map(i=>({x:i.x,y:i.y})):[]})()",
     "clown":"(()=>{const g=window.__qa.game,b=g.boxes,n=performance.now();return b.boxes.map((_,i)=>{const h=b.head(i,n);return h&&b.targets[i]&&b.targets[i].visible&&h.lift>0.8?{x:h.cx,y:h.cy}:null}).filter(Boolean)})()",
     "dodge":"[]"}
KEYRE=re.compile(r"\b(play|result|hud|cam|err|stats|top|quit|menu|mode|admin|choose|fighter|tip|level)\.[a-zA-Z][a-zA-Z0-9]+\b")
async def main():
    vp=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (1920,1080)
    ps=[subprocess.Popen(["python3","-m","http.server",str(p),"-d",d],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) for p,d in [(8881,"/home/claude/demo-adult"),(8882,"/home/claude/demo-kids")]]; time.sleep(1)
    rows=[]
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for port,style in [(8881,"adult"),(8882,"kids")]:
            for lang in ["vi","en"]:
                ctx=await b.new_context(viewport={"width":vp[0],"height":vp[1]})
                pg=await ctx.new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
                await pg.goto(f"http://localhost:{port}/?qa"); await pg.wait_for_timeout(1300)
                await pg.locator(f'.lang-switch button:has-text("{lang.upper()}")').first.click(); await pg.wait_for_timeout(500)
                menu_txt=await pg.evaluate("document.body.innerText"); keys=set(KEYRE.findall(menu_txt))
                if lang=="vi" or True: await pg.screenshot(path=f"/home/claude/qa/ui/e2e_{style}_{lang}_menu_{vp[0]}.png")
                for mode in BOT:
                    n0=len(errs)
                    await pg.locator(f'.choose-card[data-mode="{mode}"] .choose-touch').click(); await pg.wait_for_timeout(250)
                    if await pg.locator(".fighter-dialog[open]").count():
                        await pg.locator(".fighter-dialog .fighter-input").fill("Nguyễn Văn Ánh"); await pg.locator(".fighter-go").click()
                    await pg.wait_for_timeout(3300); t0=time.time(); hits=0
                    while time.time()-t0<3.5:
                        if mode=="dodge": await pg.mouse.move(300+(hits%2)*1000, vp[1]*0.5); hits+=1; await pg.wait_for_timeout(300); continue
                        pts=await pg.evaluate(BOT[mode])
                        if pts: await pg.mouse.click(pts[0]["x"],pts[0]["y"]); hits+=1
                        await pg.wait_for_timeout(130)
                    txt=await pg.evaluate("document.body.innerText"); keys|=set(KEYRE.findall(txt))
                    score=await pg.evaluate("window.__qa.game.score.stats.score")
                    await pg.screenshot(path=f"/home/claude/qa/ui/e2e_{style}_{lang}_{mode}_{vp[0]}.png")
                    rows.append((style,lang,mode,hits,score,len(errs)-n0))
                    await pg.locator("#btn-home").click(); await pg.wait_for_timeout(150); await pg.locator(".quit-go").click(); await pg.wait_for_timeout(300)
                print(style,lang,"translation-keys-visible:",sorted(keys) or "none","errors:",errs[:2])
                await ctx.close()
        await b.close()
    for x in ps: x.kill()
    for r in rows: print("%-5s %-2s %-6s actions=%-3d score=%-6d jsErrors=%d"%r)
asyncio.run(main())
