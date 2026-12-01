import asyncio, subprocess, time, json, shutil, sys
from playwright.async_api import async_playwright
PORT=8795; DATA="/tmp/show-smoke"; U=f"http://localhost:{PORT}/"
async def main():
    shutil.rmtree(DATA,ignore_errors=True)
    srv=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir","/home/claude/demo-m","--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    time.sleep(1.2)
    errs={}
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        c=await ctx.new_page(); errs["control"]=[]; c.on("pageerror",lambda e: errs["control"].append(str(e)[:300])); c.on("console",lambda m: m.type=="error" and errs["control"].append("console:"+m.text[:200]))
        d=await ctx.new_page(); errs["display"]=[]; d.on("pageerror",lambda e: errs["display"].append(str(e)[:300])); d.on("console",lambda m: m.type=="error" and errs["display"].append("console:"+m.text[:200]))
        await d.set_viewport_size({"width":1920,"height":1080})
        await c.goto(U+"control.html"); await d.goto(U+"display.html?qa")
        await c.wait_for_timeout(2000)
        await c.screenshot(path="/home/claude/qa/show/smoke_control.png")
        await d.screenshot(path="/home/claude/qa/show/smoke_display.png")
        print(json.dumps(errs,ensure_ascii=False))
        print(await c.locator("#net").inner_text(), "|", await c.locator("#leds").inner_text())
        await b.close()
    finally:
        srv.kill()
asyncio.run(main())
