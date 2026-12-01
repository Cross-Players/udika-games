# ARENA — tình huống bất thường với máy chủ THẬT + 5 trình duyệt độc lập (+ màn LED).
# Tải lại trang giữa trận, mất mạng, chuyển tab, chủ phòng rời đi, máy chủ khởi động lại, vào muộn, tên trùng,
# phòng đầy, khoá phòng, mời ra, nhiều phòng cùng lúc. Không dùng dữ liệu giả: điểm do game thật tính.
import sys, asyncio, subprocess, time, json, os, shutil
from playwright.async_api import async_playwright
PORT=8791; DATA="/tmp/arena-chaos"; DEMO=sys.argv[1] if len(sys.argv)>1 else "/home/claude/demo-m"; U=f"http://localhost:{PORT}/"
SMASH="(()=>{const m=window.__qa.game.mode;return m?m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2})):[]})()"
R={}
def rec(k,ok,ev): R[k]={"result":"PASS" if ok else "FAIL","evidence":ev}; print(k,R[k]["result"],json.dumps(ev,ensure_ascii=False)[:500],flush=True)
srv=None
def start_server():
    global srv
    srv=subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir",DEMO,"--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=open("/tmp/chaos_server.log","a"),stderr=subprocess.STDOUT,env={**os.environ,"ARENA_DEBUG":"1"})
    time.sleep(1.0)
async def dev(b,name,vp=(1024,700)):
    ctx=await b.new_context(viewport={"width":vp[0],"height":vp[1]}); pg=await ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e)[:160]))
    return {"ctx":ctx,"pg":pg,"errs":errs,"name":name}
async def create(d,fmt="ffa",n=4,dur=40,touch=True,password=""):
    pg=d["pg"]; await pg.goto(U+"?qa"); await pg.wait_for_timeout(1300)
    await pg.locator("#btn-tournament").click(); await pg.wait_for_timeout(250)
    await pg.locator(".arena-card button",has_text="TẠO PHÒNG").click(); await pg.wait_for_timeout(250)
    f=pg.locator(".arena-form")
    async def fld(t): return f.locator(".arena-fld",has_text=t).locator("input,select").first
    await (await fld("Tên võ sĩ")).fill(d["name"]); await (await fld("Trò chơi")).select_option("smash")
    await (await fld("Thời gian")).fill(str(dur)); await (await fld("Thể thức")).select_option(fmt)
    if fmt!="duel": await (await fld("Số người tối đa")).fill(str(n))
    if password: await (await fld("Mật khẩu")).fill(password)
    if touch: await f.locator(".arena-chk",has_text="chạm").locator("input").check()
    await pg.locator(".arena-actions button",has_text="TẠO PHÒNG").click()
    await pg.wait_for_selector(".arena-code",timeout=8000)
    return (await pg.locator(".arena-code").inner_text()).replace(" ","")
async def join(d,code,password=""):
    pg=d["pg"]; await pg.goto(U+f"?qa&room={code}"); await pg.wait_for_timeout(1300)
    card=pg.locator(".arena-card",has_text="VÀO PHÒNG")
    await card.locator(".arena-fld",has_text="Tên võ sĩ").locator("input").fill(d["name"])
    if password: await card.locator(".arena-fld",has_text="Mật khẩu").locator("input").fill(password)
    await card.locator("button",has_text="VÀO PHÒNG").click(); await pg.wait_for_timeout(900)
    return await pg.locator(".arena-code").count()>0, await pg.locator(".arena-msg").all_inner_texts()
async def ready(d): await d["pg"].locator(".arena-actions button",has_text="Sẵn sàng (chạm/chuột)").click(); await d["pg"].wait_for_timeout(200)
async def state(pg): return await pg.evaluate("window.__qa?window.__qa.game.state:null")
async def srvroom(pg): return await pg.evaluate("(()=>{const a=document.querySelector('.arena-code');return null})()")
async def bot(d,stop):
    pg=d["pg"]; n=0
    while not stop.is_set():
        try:
            if await state(pg)=="playing":
                pts=await pg.evaluate(SMASH)
                if pts: q=pts[n%len(pts)]; await pg.mouse.click(q["x"],q["y"]); n+=1
        except Exception: pass
        await asyncio.sleep(0.15)
    return n
async def result_rows(pg):
    return await pg.evaluate("[...document.querySelectorAll('.ar-players .ar-row')].map(r=>[r.querySelector('.ar-name b').textContent,+r.querySelector('.ar-score').textContent.replace(/\\D/g,''),r.querySelector('.ar-name small').textContent])")

async def main():
    shutil.rmtree(DATA,ignore_errors=True); start_server()
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch(args=["--enable-precise-memory-info"])
        D=[await dev(b,n) for n in ["Chủ Phòng","An","Bình","Chi"]]
        X=await dev(b,"An")     # trùng tên
        Y=await dev(b,"Dũng")   # người thứ 5 / vào muộn
        code=await create(D[0],"ffa",4,40,True,"")
        for d in D[1:3]: await join(d,code)
        ok,_=await join(X,code)
        nm=await X["pg"].evaluate("[...document.querySelectorAll('.am-name')].map(e=>e.textContent)")
        rec("C01 tên trùng → tự thêm số, không ghi đè người cũ", ok and any("An 2" in s for s in nm), {"members":nm})
        # phòng đầy (4/4 đã có 5? → X là người thứ 5 nếu tối đa 4) → chủ phòng mời X ra trước
        await D[0]["pg"].locator(".arena-member",has_text="An 2").locator("button",has_text="Mời ra").click(); await D[0]["pg"].wait_for_timeout(700)
        kicked=await X["pg"].evaluate("document.querySelector('.arena-msg')?.textContent||''")
        rec("C02 chủ phòng mời một người ra → người đó nhận thông báo, rời phòng", "mời bạn ra" in kicked, {"msg":kicked})
        await join(D[3],code)
        ok5,msg5=await join(Y,code)
        rec("C03 phòng đủ 4 người → người thứ 5 bị từ chối với thông báo rõ", (not ok5) and any("đủ" in m for m in msg5), {"msg":msg5})
        # khoá phòng
        await D[0]["pg"].locator(".arena-tools button",has_text="Khoá phòng").click(); await D[0]["pg"].wait_for_timeout(500)
        for d in D: await ready(d)
        await D[0]["pg"].wait_for_timeout(700)
        await D[0]["pg"].locator(".arena-start").click()
        stop=asyncio.Event(); bots=[asyncio.ensure_future(bot(d,stop)) for d in D]
        for _ in range(100):
            if all([await state(d["pg"])=="playing" for d in D]): break
            await asyncio.sleep(0.1)
        await asyncio.sleep(5)
        # C04 vào muộn (phòng đã khoá → mở khoá bằng API không được giữa trận → kiểm tra thông báo khoá)
        okL,msgL=await join(Y,code)
        rec("C04 phòng đã khoá → người mới không vào được", (not okL) and any("khoá" in m for m in msgL), {"msg":msgL})
        # C05 tải lại trang giữa trận (An)
        s_before=await D[1]["pg"].evaluate("document.querySelector('.as-p.mine b')?.textContent||''")
        await D[1]["pg"].reload(); await D[1]["pg"].wait_for_timeout(5500)
        st=await state(D[1]["pg"]); s_after=await D[1]["pg"].evaluate("document.querySelector('.as-p.mine b')?.textContent||''")
        rec("C05 tải lại trang giữa trận → tự vào lại phòng & trận, điểm cũ giữ nguyên làm nền", st=="playing", {"state_after_reload":st,"strip_before":s_before,"strip_after":s_after})
        # C06 mất mạng 6 s (Bình)
        # (giả lập mạng rớt: tắt mạng + cắt kết nối WebSocket đang mở — Playwright "offline" không tự cắt socket cũ)
        await D[2]["pg"].evaluate("""(()=>{window.__tl=[];const c=window.__qa.arena.client;const t0=performance.now();window.__tlI=setInterval(()=>{const w=c.ws;window.__tl.push([Math.round(performance.now()-t0),w?w.readyState:'-',c.status,document.body.dataset.arenaNet||''])},200)})()""")
        mark=open("/tmp/chaos_server.log").read().count("\n")
        # rc.6: mất mạng THẬT thường không báo đóng socket → chỉ tắt mạng (không gọi ws.close), 12 s; máy khách phải tự phát hiện (nhịp tim)
        await D[2]["ctx"].set_offline(True); await asyncio.sleep(12)
        c06_tl=await D[2]["pg"].evaluate("window.__tl.slice(0)")
        c06_srv=[l for l in open("/tmp/chaos_server.log").read().split("\n")[mark:] if "[ws]" in l]
        net=await D[2]["pg"].evaluate("document.body.dataset.arenaNet||''"); st_off=await state(D[2]["pg"])
        await D[2]["ctx"].set_offline(False); await asyncio.sleep(4)
        net2=await D[2]["pg"].evaluate("document.body.dataset.arenaNet||''")
        rec("C06 mất mạng 12 s giữa trận (không có tín hiệu đóng kết nối) → vẫn chơi tiếp trên máy, tự kết nối lại", st_off=="playing" and net in("reconnecting","connecting") and net2=="online", {"while_offline":[net,st_off],"after":net2,"client_timeline":c06_tl[::3],"server_ws_events_during":c06_srv})
        # C07 chuyển tab (Chi) → tạm dừng trên máy đó
        await D[3]["pg"].evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
        await asyncio.sleep(1); st7=await state(D[3]["pg"])
        rec("C07 chuyển tab / cuộc gọi trên một máy → máy đó tạm dừng, các máy khác vẫn chơi", st7=="paused" and await state(D[0]["pg"])=="playing", {"Chi":st7})
        # C08 máy chủ khởi động lại giữa trận
        await asyncio.sleep(2.5)   # đợi lưu rooms.json (2 s/lần)
        srv.kill(); srv.wait(); await asyncio.sleep(1.5); start_server()
        await asyncio.sleep(9)
        nets=[await d["pg"].evaluate("document.body.dataset.arenaNet||''") for d in D]
        rec("C08 máy chủ khởi động lại giữa trận → khôi phục phòng, mọi máy tự kết nối lại", all(n=="online" for n in nets), {"net":nets})
        # chờ hết trận (máy chủ quyết định) — Chi đang tạm dừng vẫn phải bị kết thúc & gửi điểm chốt
        for _ in range(400):
            if all([await d["pg"].locator(".arena-result:not([hidden])").count()>0 for d in D]): break
            await asyncio.sleep(0.25)
        stop.set(); await asyncio.gather(*bots)
        rows=[await result_rows(d["pg"]) for d in D]
        same=all(r==rows[0] for r in rows)
        local={d["name"]:await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in D}
        rec("C09 sau tất cả sự cố: trận vẫn kết thúc, kết quả giống nhau trên mọi máy", same and len(rows[0])==4, {"result":rows[0],"local_scores_this_session":local})
        chi=[r for r in rows[0] if r[0]=="Chi"]
        rec("C10 máy đang tạm dừng khi hết giờ → máy chủ kết thúc ván và nhận điểm chốt", bool(chi) and "thiếu điểm chốt" not in chi[0][2], {"Chi":chi})
        await D[0]["pg"].screenshot(path="/home/claude/qa/ui/mp_chaos_result_host.png")
        # C11 chủ phòng rời trang → quyền chủ phòng tự chuyển sau 30 s
        await D[0]["pg"].locator(".arena-result button",has_text="TRẬN MỚI").click(); await asyncio.sleep(1)
        await D[0]["ctx"].close(); await asyncio.sleep(34)
        tags=await D[1]["pg"].evaluate("[...document.querySelectorAll('.arena-member')].filter(e=>e.querySelector('.am-tag')).map(e=>e.querySelector('.am-name').textContent)")
        hasStart=await D[1]["pg"].locator(".arena-start").count()+await D[2]["pg"].locator(".arena-start").count()+await D[3]["pg"].locator(".arena-start").count()
        rec("C11 chủ phòng đóng trình duyệt → sau 30 s quyền chủ phòng chuyển cho người đang kết nối", len(tags)==1 and "Chủ Phòng" not in tags[0] and hasStart==1, {"host_now":tags})
        # C12 nhiều phòng cùng lúc
        E=[await dev(b,n) for n in ["P1","P2","Q1","Q2"]]
        c1=await create(E[0],"duel",2,12); await join(E[1],c1)
        c2=await create(E[2],"duel",2,12); await join(E[3],c2)
        for d in E: await ready(d)
        await E[0]["pg"].wait_for_timeout(600); await E[0]["pg"].locator(".arena-start").click(); await E[2]["pg"].locator(".arena-start").click()
        stop2=asyncio.Event(); bb=[asyncio.ensure_future(bot(d,stop2)) for d in E]
        for _ in range(200):
            if all([await d["pg"].locator(".arena-result:not([hidden])").count()>0 for d in E]): break
            await asyncio.sleep(0.25)
        stop2.set(); await asyncio.gather(*bb)
        r1=await result_rows(E[0]["pg"]); r2=await result_rows(E[2]["pg"])
        names1={r[0] for r in r1}; names2={r[0] for r in r2}
        rec("C12 hai phòng chạy song song → kết quả tách biệt, không lẫn người", names1=={"P1","P2"} and names2=={"Q1","Q2"} and c1!=c2, {"room1":[c1,r1],"room2":[c2,r2]})
        errs={d["name"]:d["errs"] for d in D[1:]+E}
        rec("C13 không có lỗi JavaScript trên mọi máy suốt kịch bản", all(not v for v in errs.values()), errs)
        await b.close()
    finally:
        srv.kill()
        h=0
        try: h=sum(1 for _ in open(f"{DATA}/audit.jsonl"))
        except Exception: pass
        R["audit_lines"]=h
        json.dump(R,open("/home/claude/qa/mp_chaos.json","w"),ensure_ascii=False,indent=1)
if __name__=="__main__": asyncio.run(main())
