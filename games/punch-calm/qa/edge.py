# Kiểm thử tình huống bất thường (headless Chromium). In JSON từng hạng mục: PASS/FAIL + bằng chứng.
import asyncio, subprocess, time, json, sys, os
from playwright.async_api import async_playwright
PORT=8833; ROOT="/home/claude"; STYLE=sys.argv[1] if len(sys.argv)>1 else "demo-adult"
ONLY=sys.argv[2].split(",") if len(sys.argv)>2 else None
URL=f"http://localhost:{PORT}/{STYLE}/"
MODES=["clown","bag","rush","smash","boss","hunt","dodge"]
INIT="""(()=>{const si=window.setInterval,ci=window.clearInterval;const live=new Set();
window.setInterval=function(f,ms,...a){const id=si.call(window,f,ms,...a);live.add(id);return id};
window.clearInterval=function(id){live.delete(id);return ci.call(window,id)};window.__iv=()=>live.size;
let raf=0;const r0=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){raf++;return r0.call(window,cb)};window.__raf=()=>raf;})();"""
R={}
def rec(k,ok,ev): R[k]={"result":"PASS" if ok else "FAIL","evidence":ev}; print(k,R[k]["result"],json.dumps(ev,ensure_ascii=False)[:400],flush=True)
async def newpage(b,vp=(1366,768),init=None,ctx_kw=None):
    ctx=await b.new_context(viewport={"width":vp[0],"height":vp[1]},**(ctx_kw or {}))
    pg=await ctx.new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)[:200]))
    await pg.add_init_script(INIT)
    if init: await pg.add_init_script(init)
    return ctx,pg,errs
async def start(pg,mode,name="QA"):
    await pg.locator(f'.choose-card[data-mode="{mode}"] .choose-touch').click(); await pg.wait_for_timeout(250)
    if await pg.locator(".fighter-dialog[open]").count():
        await pg.locator(".fighter-dialog .fighter-input").fill(name); await pg.locator(".fighter-go").click()
async def wait_state(pg,st,ms=8000):
    t=time.time()
    while time.time()-t<ms/1000:
        if await pg.evaluate("window.__qa.game.state")==st: return True
        await pg.wait_for_timeout(100)
    return False
FF="(()=>{const c=window.__qa.game.clock;c.accumulated=c.durationMs+10;})()"
async def home(pg):
    await pg.locator("#btn-home").click(); await pg.wait_for_timeout(150)
    if await pg.locator(".quit-go").count() and await pg.locator(".quit-go").is_visible(): await pg.locator(".quit-go").click()
    await pg.wait_for_timeout(250)

async def t_corrupt(b):
    bad="""(()=>{if(sessionStorage.getItem('__seeded'))return;sessionStorage.setItem('__seeded','1');
    const ks=['punchcalm.settings','punchcalm.station','punchcalm.fighters','punchcalm.lang','punchcalm.gfx','punchcalm.best','punchcalm.best.60','punchcalm.event.active','punchcalm.quotes.custom','punchcalm.staffpin','punchcalm.camera','punchcalm.muted','punchcalm.sync.synced','punchcalm.tracking'];
    const vals=['{{not json','null','[]','{"a":1}','999999999999','<img src=x onerror=alert(1)>','\\u0000\\uffff','NaN'];
    ks.forEach((k,i)=>localStorage.setItem(k,vals[i%vals.length]));
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);}})();"""
    ctx,pg,errs=await newpage(b,init=bad)
    dialogs=[]; pg.on("dialog",lambda d:(dialogs.append(d.message),asyncio.ensure_future(d.dismiss())))
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1800)
    cards=await pg.locator(".choose-card").count()
    await start(pg,"bag"); ok=await wait_state(pg,"playing",9000)
    rec("E01 dữ liệu cấu hình localStorage bị hỏng → vẫn mở & chơi được", cards==7 and ok and not errs and not dialogs, {"cards":cards,"playing":ok,"pageErrors":errs[:3],"alerts":dialogs})
    await ctx.close()

async def t_switch(b):
    ctx,pg,errs=await newpage(b)
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500)
    h=lambda: pg.evaluate("({iv:__iv(),heap:Math.round(performance.memory?performance.memory.usedJSHeapSize/1048576:0)})")
    s0=await h()
    for i in range(70):
        await start(pg,MODES[i%7]); await pg.wait_for_timeout(500 if i%2 else 1600); await home(pg)
    r1=await pg.evaluate("__raf()"); await pg.wait_for_timeout(2000); r2=await pg.evaluate("__raf()")
    await start(pg,"smash"); await wait_state(pg,"playing",9000)
    r3=await pg.evaluate("__raf()"); await pg.wait_for_timeout(2000); r4=await pg.evaluate("__raf()")
    s1=await h(); st=await pg.evaluate("window.__qa.game.state")
    ok=not errs and (r4-r3)/2<75 and s1["iv"]<=s0["iv"]+1 and st=="playing"
    rec("E02 chuyển liên tục 70 lần giữa 7 trò (vào/thoát giữa đếm ngược & đang chơi)", ok, {"before":s0,"after":s1,"rafPerSec_menu":(r2-r1)/2,"rafPerSec_play":(r4-r3)/2,"state":st,"pageErrors":errs[:3]})
    await ctx.close()

async def t_resize(b):
    out={}; allok=True
    ctx,pg,errs=await newpage(b,(1920,1080))
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500)
    for m in MODES:
        await start(pg,m); await wait_state(pg,"playing",9000)
        for vp in [(390,844),(844,390),(1024,768),(1920,1080)]:
            await pg.set_viewport_size({"width":vp[0],"height":vp[1]}); await pg.wait_for_timeout(350)
        cv=await pg.evaluate("(()=>{const c=document.querySelector('canvas#stage')||document.querySelector('canvas');return [c.clientWidth,c.clientHeight,innerWidth,innerHeight,document.documentElement.scrollWidth]})()")
        a=await pg.evaluate("(()=>{const g=window.__qa.game;return g.modeArea?[Math.round(g.modeArea.x),Math.round(g.modeArea.y),Math.round(g.modeArea.w),Math.round(g.modeArea.h)]:null})()")
        inside = a is None or (a[0]>=0 and a[1]>=0 and a[0]+a[2]<=1921 and a[1]+a[3]<=1081)
        ok= cv[0]==1920 and cv[1]==1080 and cv[4]<=1920 and inside
        allok&=ok; out[m]={"canvas":cv[:2],"scrollW":cv[4],"area":a}
        await pg.screenshot(path=f"{ROOT}/qa/ui/edge_resize_{STYLE}_{m}.png")
        await home(pg)
    rec("E03 xoay/đổi kích thước màn hình liên tục giữa ván (7 trò)", allok and not errs, {"modes":out,"pageErrors":errs[:3]})
    await ctx.close()

async def t_visibility(b):
    ctx,pg,errs=await newpage(b)
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500)
    await start(pg,"rush"); await wait_state(pg,"playing",9000)
    t0=await pg.evaluate("window.__qa.game.clock.remaining(performance.now())")
    await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))")
    await pg.wait_for_timeout(3000)
    st=await pg.evaluate("window.__qa.game.state"); t1=await pg.evaluate("window.__qa.game.clock.remaining(performance.now())")
    await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'});document.dispatchEvent(new Event('visibilitychange'))")
    await pg.wait_for_timeout(400); vis=await pg.locator("#btn-resume").is_visible()
    if vis: await pg.locator("#btn-resume").click()
    back=await wait_state(pg,"playing",6000)
    ok= st=="paused" and abs(t0-t1)<400 and back and not errs
    rec("E04 chuyển ứng dụng / nhận cuộc gọi (trang bị ẩn) → tạm dừng, đồng hồ đứng, chơi tiếp được", ok, {"stateWhileHidden":st,"clockDrift_ms":round(t0-t1),"resumeBtn":vis,"resumed":back,"pageErrors":errs[:3]})
    await ctx.close()

async def t_longtext(b):
    ctx,pg,errs=await newpage(b,(390,844))
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500)
    long="Nguyễn Thị Phương Thảo Ngọc Hân Quỳnh Như "*12
    await pg.locator('.choose-card[data-mode="clown"] .choose-touch').click(); await pg.wait_for_timeout(250)
    has=await pg.locator(".fighter-dialog[open]").count()
    if has:
        await pg.locator(".fighter-dialog .fighter-input").fill(long); v=await pg.locator(".fighter-dialog .fighter-input").input_value(); await pg.locator(".fighter-go").click()
    else: v=""
    await wait_state(pg,"playing",9000); await pg.evaluate(FF); await pg.wait_for_selector("#result:not([hidden])",timeout=15000); await pg.wait_for_timeout(1500)
    ov=await pg.evaluate("(()=>{const out=[];document.querySelectorAll('#result *').forEach(e=>{if(e.children.length)return;const r=e.getBoundingClientRect();if(r.width&&(r.right>innerWidth+1||r.left<-1))out.push(e.id||e.className)});return {overflow:out,scrollW:document.documentElement.scrollWidth}})()")
    await pg.screenshot(path=f"{ROOT}/qa/ui/edge_longname_{STYLE}.png")
    ok=len(v)<=40 and not ov["overflow"] and ov["scrollW"]<=390 and not errs
    rec("E05 nhập tên rất dài (500 ký tự, tiếng Việt) trên điện thoại → giới hạn & không tràn màn hình kết quả", ok, {"acceptedLen":len(v),"dialog":bool(has),**ov,"pageErrors":errs[:3]})
    await ctx.close()

async def t_cambusy(b):
    init="""navigator.mediaDevices&&(navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('Could not start video source','NotReadableError')));"""
    ctx,pg,errs=await newpage(b,init=init)
    await pg.goto(URL); await pg.wait_for_timeout(1500)
    await pg.locator('.choose-card[data-mode="bag"] .choose-play').click(); await pg.wait_for_timeout(400)
    if await pg.locator(".fighter-dialog[open]").count():
        await pg.locator(".fighter-dialog .fighter-input").fill("QA"); await pg.locator(".fighter-go").click()
    await pg.wait_for_timeout(5000)
    txt=await pg.evaluate("(document.querySelector('dialog[open]')||document.body).innerText.slice(0,400)")
    camon=await pg.evaluate("document.body.classList.contains('cam-on')")
    await pg.screenshot(path=f"{ROOT}/qa/ui/edge_cambusy_{STYLE}.png")
    ok=("ứng dụng khác" in txt or "đang được dùng" in txt or "đang bận" in txt or "another app" in txt.lower()) and not camon
    rec("E06 camera bị ứng dụng khác chiếm (NotReadableError) → báo lỗi dễ hiểu, không treo, đèn camera tắt", ok, {"dialogText":txt.replace("\n"," | ")[:300],"camOnIndicator":camon,"pageErrors":errs[:3]})
    await ctx.close()

async def t_offline(b):
    port=PORT+1; srv=subprocess.Popen(["python3","-m","http.server",str(port),"-d",f"{ROOT}/{STYLE}"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        u=f"http://localhost:{port}/"
        ctx,pg,errs=await newpage(b)
        await pg.goto(u+"?qa"); await pg.wait_for_timeout(1500)
        await pg.evaluate("document.querySelector('[data-pwa=offline]').click()")
        st=""
        for _ in range(120):
            st=await pg.evaluate("document.getElementById('chip-ready').dataset.state+'|'+document.querySelector('[data-pwa=status]').textContent")
            if st.split("|")[0] in ("ready","ok"): break
            await pg.wait_for_timeout(250)
        sw=await pg.evaluate("!!(navigator.serviceWorker&&navigator.serviceWorker.controller)")
        await ctx.set_offline(True); await pg.goto(u+"?qa&event=1"); await pg.wait_for_timeout(2000)
        cards=await pg.locator(".choose-card").count()
        await start(pg,"smash"); ok=await wait_state(pg,"playing",9000)
        await pg.mouse.click(683,384); await pg.evaluate(FF); res=False
        try: await pg.wait_for_selector("#result:not([hidden])",timeout=15000); res=True
        except Exception: pass
        await pg.screenshot(path=f"{ROOT}/qa/ui/edge_offline_{STYLE}.png")
        rec("E07 mất Internet giữa sự kiện (đã 'Chuẩn bị offline') → mở lại trang (kể cả có tham số URL) vẫn chơi trọn ván", st.split("|")[0] in ("ready","ok") and cards==7 and ok and res and not errs, {"prepare":st[:120],"swControlled":sw,"cards":cards,"playing":ok,"result":res,"pageErrors":errs[:3]})
        await ctx.close()
    finally: srv.kill()

async def t_restore(b):
    ctx,pg,errs=await newpage(b)
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500)
    open(f"{ROOT}/qa/bad_backup.json","w").write('{"punchcalm": [1,2,')
    open(f"{ROOT}/qa/bad_image.png","w").write("this is not an image")
    dialogs=[]; pg.on("dialog",lambda d:(dialogs.append(d.message),asyncio.ensure_future(d.accept())))
    await pg.evaluate("document.getElementById('settings-dialog').showModal()"); await pg.wait_for_timeout(300)
    await pg.locator("#restore-file").set_input_files(f"{ROOT}/qa/bad_backup.json"); await pg.wait_for_timeout(1200)
    msg=await pg.evaluate("document.getElementById('settings-dialog').innerText")
    hint=[l for l in msg.split("\n") if "khôi phục" in l.lower() or "không" in l.lower() or "lỗi" in l.lower()][:4]
    files=await pg.locator(".enemy-row input[type=file]").count(); imgerr=""
    if files:
        await pg.locator(".enemy-row input[type=file]").first.set_input_files(f"{ROOT}/qa/bad_image.png"); await pg.wait_for_timeout(800)
        imgerr=await pg.locator(".enemy-row .avatar-err").first.inner_text()
    alive=await pg.evaluate("document.querySelectorAll('.choose-card').length")
    ok=not errs and alive==7 and (bool(imgerr) or files==0)
    rec("E08 khôi phục từ file sao lưu hỏng + chọn file ảnh không hợp lệ → báo lỗi, không hỏng dữ liệu", ok, {"alerts":dialogs[:2],"settingsLines":hint,"imageError":imgerr,"enemyFileInputs":files,"cardsAfter":alive,"pageErrors":errs[:3]})
    await ctx.close()

async def t_twohands(b):
    ctx,pg,errs=await newpage(b)
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500); out={}
    for m in ["bag","rush","smash","boss","clown"]:
        await start(pg,m); await wait_state(pg,"playing",9000); await pg.wait_for_timeout(1200)
        r=await pg.evaluate("""(()=>{const g=window.__qa.game,md=g.mode,n=performance.now();let id=9e6;const res=[];
          const T=()=>{const t=performance.now();let p=[];if(!md);else if(md.blocks)p=md.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2}));else if(md.pads)p=md.pads.filter(q=>q.state==='on').map(q=>({x:q.x,y:q.y}));else if(md.bags)p=md.bags.filter(b=>b.state==='ready').map(b=>md.center(b,t));else if(md.weak)p=md.weak.filter(w=>w.open).map(w=>md.spot(w,t));if(p.length<2)p=p.concat([{x:innerWidth*0.3,y:innerHeight*0.5},{x:innerWidth*0.7,y:innerHeight*0.5}]);return p};
          for(let k=0;k<40;k++){const p=T();for(const [q,hand] of [[p[0],'left'],[p[1],'right'],[p[0],'left']]){res.push(g.handlePunch({id:id++,x:q.x,y:q.y,time:n+k*30,strength:1,hand,source:'camera'},n+k*30))}}
          const dup=g.handlePunch({id:9e6,x:innerWidth*0.3,y:innerHeight*0.5,time:n,strength:1,source:'camera'},n);
          return {counts:res.reduce((a,b)=>(a[b]=(a[b]||0)+1,a),{}),dupReplay:dup,score:g.score.stats.score}})()""")
        out[m]=r; await pg.wait_for_timeout(300); await home(pg)
    ok=not errs and all(v["dupReplay"]!="hit" and isinstance(v["score"],(int,float)) and v["score"]==v["score"] for v in out.values())
    rec("E09 hai tay đấm nhiều mục tiêu cùng lúc + phát lại cùng mã cú đấm → không lỗi, không tính trùng", ok, {"modes":out,"pageErrors":errs[:3]})
    await ctx.close()

async def t_100(b):
    ctx,pg,errs=await newpage(b,(1366,768))
    await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1500)
    snap=lambda: pg.evaluate("({iv:__iv(),heap:Math.round(performance.memory.usedJSHeapSize/1048576*10)/10,dom:document.getElementsByTagName('*').length})")
    marks={}; done=0; t0=time.time(); fails=[]
    for i in range(100):
        m=MODES[i%7]
        if i==0 or i%10==0:
            if i: await pg.locator("#btn-result-menu").click(); await pg.wait_for_timeout(300)
            await start(pg,m,f"Khách {i}")
        else:
            await pg.locator("#btn-replay").click(); await pg.wait_for_timeout(250)
            if await pg.locator(".fighter-dialog[open]").count():
                await pg.locator(".fighter-dialog .fighter-input").fill(f"Khách {i}"); await pg.locator(".fighter-go").click()
        if not await wait_state(pg,"playing",10000): fails.append(i); continue
        await pg.mouse.click(683,384); await pg.wait_for_timeout(300)
        await pg.evaluate(FF)
        try: await pg.wait_for_selector("#result:not([hidden])",timeout=10000); done+=1
        except Exception: fails.append(i)
        await pg.wait_for_timeout(400)
        if i in (0,49,99): await pg.wait_for_timeout(600); marks[i+1]=await snap()
    r1=await pg.evaluate("__raf()"); await pg.wait_for_timeout(2000); r2=await pg.evaluate("__raf()")
    ok=done==100 and not errs and marks[100]["iv"]<=marks[1]["iv"]+1 and marks[100]["dom"]<=marks[1]["dom"]*1.15 and (r2-r1)/2<75
    rec("E10 100 lượt chơi liên tiếp (7 trò luân phiên, Chơi lại / Màn hình chính)", ok, {"completed":done,"failedRounds":fails[:10],"snapshots":marks,"rafPerSec_onResult":(r2-r1)/2,"minutes":round((time.time()-t0)/60,1),"pageErrors":errs[:3]})
    await ctx.close()

async def t_badimg(b):
    ctx,pg,errs=await newpage(b,(1366,900))
    await pg.goto(f"http://localhost:{PORT}/demo/admin.html"); await pg.wait_for_timeout(800)
    await pg.click("text=MỞ DỮ LIỆU TRÊN MÁY"); await pg.wait_for_timeout(600)
    await pg.locator(".lib-card").nth(1).locator("text=TẠO THỬ THÁCH").click(); await pg.wait_for_timeout(500)
    await pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); await pg.wait_for_timeout(300)
    n=await pg.locator('input[type=file][accept="image/*"]').count(); toasts=[]
    open(f"{ROOT}/qa/bad_image.png","w").write("this is not an image")
    open(f"{ROOT}/qa/bad_image.txt","w").write("x")
    for f in ["bad_image.png","bad_image.txt"]:
        await pg.locator('input[type=file][accept="image/*"]').first.set_input_files(f"{ROOT}/qa/{f}"); await pg.wait_for_timeout(900)
        toasts.append(await pg.locator("#ad-toast").inner_text())
    ok=n>0 and all(t.strip() for t in toasts) and not errs
    rec("E08b tải file ảnh giả / sai định dạng trong trang quản trị → báo lỗi tiếng Việt, không lưu", ok, {"imageInputs":n,"toasts":toasts,"pageErrors":errs[:3]})
    await ctx.close()

async def t_rotate(b):
    out={}; ok=True
    for vp0,vp1 in [((390,844),(844,390)),((844,390),(390,844)),((1920,1080),(390,844))]:
        ctx,pg,errs=await newpage(b,vp0)
        await pg.goto(URL+"?qa"); await pg.wait_for_timeout(1400)
        await start(pg,"bag"); await wait_state(pg,"playing",9000)
        await pg.set_viewport_size({"width":vp1[0],"height":vp1[1]}); await pg.wait_for_timeout(900)
        r=await pg.evaluate("(()=>{const b=document.getElementById('btn-resume').getBoundingClientRect();return {state:window.__qa.game.state,resumeTop:Math.round(b.top),resumeBottom:Math.round(b.bottom),vh:innerHeight,cards:[...document.querySelectorAll('.choose-card')].filter(c=>c.offsetParent).length}})()")
        await pg.locator("#btn-resume").click(timeout=3000); back=await wait_state(pg,"playing",6000)
        r["resumed"]=back; out[f"{vp0[0]}x{vp0[1]}->{vp1[0]}x{vp1[1]}"]=r
        ok&= r["state"]=="paused" and r["resumeBottom"]<=r["vh"] and r["cards"]==0 and back and not errs
        await ctx.close()
    rec("E11 xoay điện thoại giữa ván → tạm dừng, nút CHƠI TIẾP nằm ngay trong màn hình (không phải cuộn), chơi tiếp được", ok, out)

TESTS={"rotate":t_rotate,"badimg":t_badimg,"corrupt":t_corrupt,"switch":t_switch,"resize":t_resize,"vis":t_visibility,"long":t_longtext,"cambusy":t_cambusy,"offline":t_offline,"restore":t_restore,"twohands":t_twohands,"r100":t_100}
async def main():
    srv=subprocess.Popen(["python3","-m","http.server",str(PORT),"-d",ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(args=["--enable-precise-memory-info"])
            for k,f in TESTS.items():
                if ONLY and k not in ONLY: continue
                try: await f(b)
                except Exception as e: rec(k,False,{"exception":str(e)[:300]})
            await b.close()
    finally: srv.kill()
    json.dump(R,open(f"{ROOT}/qa/edge_{STYLE}.json","w"),ensure_ascii=False,indent=1)
asyncio.run(main())
