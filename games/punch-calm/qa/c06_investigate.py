# ĐIỀU TRA C06: Playwright "offline" + đóng WebSocket → máy khách có thật sự kết nối lại được trong lúc "mất mạng" không?
# Ghi đồng thời: dòng thời gian phía trình duyệt (trạng thái socket, trạng thái mạng hiển thị) và nhật ký mở/đóng kết nối phía máy chủ.
import asyncio, subprocess, time, json, shutil, os, re, sys
sys.path.insert(0,"/home/claude/qa")
from playwright.async_api import async_playwright
PORT=8802; DATA="/tmp/c06"; DEMO="/home/claude/demo-m"; U=f"http://localhost:{PORT}/"
async def main():
    shutil.rmtree(DATA,ignore_errors=True)
    log=open("/tmp/c06_server.log","w")
    srv=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir",DEMO,"--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=log,stderr=subprocess.STDOUT,env={**os.environ,"ARENA_DEBUG":"1"}); time.sleep(1.2)
    import mp_chaos as M
    M.U=U
    out=[]
    async with async_playwright() as p:
        b=await p.chromium.launch()
        d=await M.dev(b,"Bình")
        code=await M.create(d,fmt="ffa",n=4,dur=600)
        await d["pg"].add_init_script("")
        await d["pg"].evaluate("""(()=>{window.__tl=[];const c=window.__qa.arena.client;const t0=performance.now();
          setInterval(()=>{const w=c.ws;window.__tl.push([Math.round(performance.now()-t0),w?w.readyState:'-',c.status,document.body.dataset.arenaNet||''])},250)})()""")
        for trial in range(8):
            await asyncio.sleep(3)
            mark=open("/tmp/c06_server.log").read().count("[ws]")
            t_off=await d["pg"].evaluate("performance.now()")
            await d["ctx"].set_offline(True)
            await d["pg"].evaluate("window.__qa.arena.client.ws&&window.__qa.arena.client.ws.close()")
            await asyncio.sleep(6)
            tl=await d["pg"].evaluate("window.__tl.splice(0)")
            srvlog=open("/tmp/c06_server.log").read()
            ev=re.findall(r"\[ws\] [^\n]*",srvlog)[mark:]
            net=await d["pg"].evaluate("document.body.dataset.arenaNet||''")
            await d["ctx"].set_offline(False); await asyncio.sleep(5)
            net2=await d["pg"].evaluate("document.body.dataset.arenaNet||''")
            states=[x[2] for x in tl]
            out.append({"trial":trial,"net_at_6s":net,"after":net2,"server_events_during_offline":ev,"client_status_sequence":[s for i,s in enumerate(states) if i==0 or s!=states[i-1]]})
            print(json.dumps(out[-1],ensure_ascii=False),flush=True)
        await b.close()
    srv.kill()
    json.dump(out,open("/home/claude/qa/show/c06_investigation.json","w"),ensure_ascii=False,indent=1)
asyncio.run(main())
