# rc.6 mục 30–31: FPS vòng vẽ của game SOLO trên LED khi Bàn điều khiển MỞ và ĐÓNG (cùng trò Punch Clown), và so với trang game thường.
# Headless, không GPU, không camera → chỉ so sánh TƯƠNG ĐỐI; số đo camera/độ trễ thật phải đo trên máy thật (Shift+C).
import asyncio, subprocess, time, json, shutil
from playwright.async_api import async_playwright
PORT=8798; U=f"http://localhost:{PORT}/"
FPS="new Promise(r=>{let n=0,t0=performance.now();const f=t=>{n++;if(t-t0<6000)requestAnimationFrame(f);else r(Math.round(n*1000/(t-t0)*10)/10)};requestAnimationFrame(f)})"
async def main():
    shutil.rmtree("/tmp/show-perf6",ignore_errors=True)
    srv=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir","/home/claude/demo-m","--port",str(PORT),"--https-port",str(PORT+1000),"--data","/tmp/show-perf6"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.2)
    out={"led_ctl_open":[],"led_ctl_closed":[],"standalone":[],"ai_loops_control_page":None}
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch()
        for run in range(3):
            ctx=await b.new_context(viewport={"width":1920,"height":1080})
            ctl=await ctx.new_page(); led=await ctx.new_page()
            await ctl.goto(U+"control.html?qa"); await led.goto(U+"display.html?qa"); await ctl.wait_for_timeout(1500)
            await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(500)
            await ctl.locator(".scene-btn",has_text="Gameplay").click()
            ed=ctl.locator("#editor"); await ed.locator(".fld",has_text="Chế độ").locator("select").select_option("solo")
            await ed.locator(".fld",has_text="Trò chơi").locator("select").select_option("clown")
            await ed.locator(".fld",has_text="Thời lượng").locator("input").fill("60"); await ed.locator(".fld",has_text="Thời lượng").locator("input").press("Tab")
            await ctl.wait_for_timeout(400); await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(3500)
            await ctl.locator("#match button",has_text="Dùng chạm/chuột").first.evaluate("e=>e.click()"); await ctl.wait_for_timeout(800)
            await ctl.locator("#match button",has_text="START").first.evaluate("e=>e.click()"); await ctl.wait_for_timeout(4500)
            fr=next(f for f in led.frames if "stage=1" in f.url)
            if run==0:
                # bàn điều khiển có tạo vòng AI / camera không? (PREVIEW/PROGRAM chỉ vẽ lại hình)
                out["ai_loops_control_page"]=await ctl.evaluate("({iframes:document.querySelectorAll('iframe').length, videos:document.querySelectorAll('video').length, mediapipeScripts:[...document.scripts].filter(s=>/mediapipe|vision/.test(s.src)).length, getUserMediaCalled: !!window.__gumCalled})")
            await led.bring_to_front()
            out["led_ctl_open"].append(await fr.evaluate(FPS))
            await ctl.close(); await led.wait_for_timeout(800)
            out["led_ctl_closed"].append(await fr.evaluate(FPS))
            await ctx.close()
            ctx=await b.new_context(viewport={"width":1920,"height":1080}); g=await ctx.new_page()
            await g.goto(U+"?qa"); await g.wait_for_timeout(1500)
            await g.locator('.choose-card[data-mode="clown"] .choose-touch').click(); await g.wait_for_timeout(400)
            fdlg=g.locator("dialog[open] input")
            if await fdlg.count(): await fdlg.first.fill("Perf"); await g.keyboard.press("Enter")
            await g.wait_for_timeout(4500)
            st=await g.evaluate("window.__qa.game.state+':'+window.__qa.game.mode?.constructor?.name")
            out["standalone"].append(await g.evaluate(FPS)); out.setdefault("standalone_state",[]).append(st)
            await ctx.close()
        await b.close()
    finally: srv.kill()
    print(json.dumps(out,ensure_ascii=False)); json.dump(out,open("/home/claude/qa/show/perf_rc6.json","w"),ensure_ascii=False,indent=1)
asyncio.run(main())
