import asyncio, subprocess, time, json
from playwright.async_api import async_playwright
INIT = """(()=>{const si=window.setInterval,ci=window.clearInterval,st=window.setTimeout,ct=window.clearTimeout;const live=new Set();
window.setInterval=function(f,ms,...a){const id=si.call(window,f,ms,...a);live.add(id);return id};
window.clearInterval=function(id){live.delete(id);return ci.call(window,id)};
window.__liveIntervals=()=>live.size;
let L=0;const ae=EventTarget.prototype.addEventListener,re=EventTarget.prototype.removeEventListener;
EventTarget.prototype.addEventListener=function(...a){L++;return ae.apply(this,a)};EventTarget.prototype.removeEventListener=function(...a){L--;return re.apply(this,a)};
window.__listeners=()=>L;
let raf=0;const r0=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){raf++;return r0.call(window,cb)};window.__raf=()=>raf;})();"""
MODES=["clown","bag","rush","smash","boss","hunt","dodge"]
async def start(pg,mode):
    await pg.locator(f'.choose-card[data-mode="{mode}"] .choose-touch').click()
    await pg.wait_for_timeout(250)
    if await pg.locator(".fighter-dialog[open]").count():
        await pg.locator(".fighter-dialog .fighter-input").fill("Stress"); await pg.locator(".fighter-go").click()
async def home(pg):
    await pg.locator("#btn-home").click(); await pg.wait_for_timeout(150)
    await pg.locator(".quit-go").click(); await pg.wait_for_timeout(250)
async def main():
    srv=subprocess.Popen(["python3","-m","http.server","8871","-d","/home/claude/demo-adult"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--enable-precise-memory-info","--js-flags=--expose-gc"])
        pg=await b.new_page(viewport={"width":1366,"height":768}); errs=[]
        pg.on("pageerror",lambda e: errs.append(str(e)))
        await pg.add_init_script(INIT)
        await pg.goto("http://localhost:8871/?qa"); await pg.wait_for_timeout(1500)
        snap=lambda: pg.evaluate("(()=>{window.gc&&gc();return {iv:__liveIntervals(),ls:__listeners(),heap:Math.round(performance.memory.usedJSHeapSize/1048576)}})()")
        s0=await snap(); print("baseline",s0)
        # 1) bấm chơi 2 lần liên tiếp → 1 ván, đồng hồ chạy đúng tốc độ
        await pg.locator('.choose-card[data-mode="bag"] .choose-touch').click(); await pg.locator('.choose-card[data-mode="bag"] .choose-touch').click(force=True)
        await pg.wait_for_timeout(250)
        if await pg.locator(".fighter-dialog[open]").count():
            await pg.locator(".fighter-dialog .fighter-input").fill("Stress"); await pg.locator(".fighter-go").click()
        await pg.wait_for_timeout(4200)
        t1=await pg.evaluate("window.__qa.game.clock.remaining(performance.now())"); r1=await pg.evaluate("__raf()")
        await pg.wait_for_timeout(2000)
        t2=await pg.evaluate("window.__qa.game.clock.remaining(performance.now())"); r2=await pg.evaluate("__raf()")
        print("double-start: clock drop in 2s =",round((t1-t2)/1000,2),"s; rAF/s =",round((r2-r1)/2))
        # 2) tạm dừng / tiếp tục 15 lần nhanh
        for i in range(15):
            await pg.keyboard.press("Escape") if False else None
            await pg.locator("#btn-pause").click(force=True); await pg.wait_for_timeout(60)
            if await pg.locator("#btn-resume").is_visible(): await pg.locator("#btn-resume").click(); await pg.wait_for_timeout(60)
        st=await pg.evaluate("window.__qa.game.state"); print("after 15 pause/resume: state",st)
        await home(pg)
        # 3) 30 vòng chơi → về trang chủ
        for i in range(30):
            m=MODES[i%7]; await start(pg,m); await pg.wait_for_timeout(1200); await home(pg)
        st=await pg.evaluate("window.__qa.game.state"); s1=await snap()
        await pg.wait_for_timeout(2000); r3=await pg.evaluate("__raf()"); await pg.wait_for_timeout(1000); r4=await pg.evaluate("__raf()")
        print("after 30 cycles: state",st,s1,"rAF/s in menu =",r4-r3)
        print("errors:",errs[:3])
        await b.close()
    srv.kill()
asyncio.run(main())
