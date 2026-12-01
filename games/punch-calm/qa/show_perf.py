# FPS vòng vẽ game: chạy trong cửa sổ LED (stage, có cảnh phủ + báo cáo 1 lần/giây) so với trang game thường. Máy kiểm thử headless, không camera → chỉ là so sánh tương đối.
import asyncio, subprocess, time, json, shutil
from playwright.async_api import async_playwright
PORT=8797; U=f"http://localhost:{PORT}/"
FPS="new Promise(r=>{let n=0,t0=performance.now();const f=t=>{n++;if(t-t0<8000)requestAnimationFrame(f);else r(Math.round(n*1000/(t-t0)))};requestAnimationFrame(f)})"
async def main():
    shutil.rmtree("/tmp/show-perf",ignore_errors=True)
    srv=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir","/home/claude/demo-m","--port",str(PORT),"--https-port",str(PORT+1000),"--data","/tmp/show-perf"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.2)
    out={}
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch()
        for run in range(1):
            ctx=await b.new_context(viewport={"width":1920,"height":1080})
            ctl=await ctx.new_page(); led=await ctx.new_page()
            await ctl.goto(U+"control.html"); await led.goto(U+"display.html?qa"); await ctl.wait_for_timeout(1500)
            await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(600); print("lease", await ctl.locator("#lease").inner_text(), await ctl.locator("#toast").inner_text(), flush=True)
            await ctl.locator(".scene-btn",has_text="Gameplay").click()
            ed=ctl.locator("#editor"); await ed.locator(".fld",has_text="Chế độ").locator("select").select_option("solo")
            await ed.locator(".fld",has_text="Trò chơi").locator("select").select_option("clown"); await ed.locator(".fld",has_text="Thời lượng").locator("input").fill("30"); await ed.locator(".fld",has_text="Thời lượng").locator("input").press("Tab")
            await ctl.wait_for_timeout(500); await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(3500)
            await ctl.locator("#match button",has_text="Dùng chạm/chuột").click(); await ctl.wait_for_timeout(800)
            await ctl.locator("#match button",has_text="START").click(); await ctl.wait_for_timeout(4500)
            fr=next(f for f in led.frames if "stage=1" in f.url)
            out.setdefault("stage_fps_with_control_open",[]).append(await fr.evaluate(FPS)); await ctl.close()
            await led.bring_to_front()
            out.setdefault("stage_fps",[]).append(await fr.evaluate(FPS)); out["stage_game"]=await fr.evaluate("window.__qa.game.challenge?.mode")
            await ctx.close()
            ctx=await b.new_context(viewport={"width":1920,"height":1080}); g=await ctx.new_page()
            await g.goto(U+"?qa"); await g.wait_for_timeout(1500)
            await g.evaluate("window.__qa.game.options={...window.__qa.game.options,durationS:30}")
            await g.locator("#btn-mouse").click(); await g.wait_for_timeout(600)
            fdlg=g.locator("dialog[open] input")
            if await fdlg.count(): await fdlg.first.fill("Perf"); await g.keyboard.press("Enter")
            await g.wait_for_timeout(4500)
            out.setdefault("standalone_fps",[]).append(await g.evaluate(FPS))
            out.setdefault("standalone_state",[]).append(await g.evaluate("[window.__qa.game.state, window.__qa.game.challenge?.mode]"))
            await ctx.close()
        await b.close()
    finally: srv.kill()
    print(json.dumps(out))
asyncio.run(main())
