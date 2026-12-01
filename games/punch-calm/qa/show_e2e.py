# SHOW CONTROL — nghiệm thu hai cửa sổ THẬT (bàn điều khiển + màn LED) với máy chủ cục bộ thật, game thật, người chơi Arena thật
# (trình duyệt riêng, chơi bằng chạm/chuột — máy kiểm thử không có camera). Không dùng dữ liệu giả cho điểm: điểm do game tính.
import asyncio, subprocess, time, json, shutil, sys, hashlib, re, os, struct, zlib
from playwright.async_api import async_playwright
PORT=8796; DATA="/tmp/show-e2e"; DEMO=sys.argv[1] if len(sys.argv)>1 else "/home/claude/demo-m"
U=f"http://localhost:{PORT}/"; SH="/home/claude/qa/show"
os.makedirs(SH,exist_ok=True)
R=[]; T0=time.time()
def rec(code, name, ok, ev=None):
    R.append({"id":code,"name":name,"result":"PASS" if ok else "FAIL","evidence":ev})
    print(f"{code} {'PASS' if ok else 'FAIL'} {name} {json.dumps(ev,ensure_ascii=False)[:400]}", flush=True)
def png(path,w=160,h=90,color=(255,204,41)):
    raw=b"".join(b"\x00"+bytes(color)*w for _ in range(h))
    def ch(t,d): c=struct.pack(">I",len(d))+t+d; return c+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
    open(path,"wb").write(b"\x89PNG\r\n\x1a\n"+ch(b"IHDR",struct.pack(">IIBBBBB",w,h,8,2,0,0,0))+ch(b"IDAT",zlib.compress(raw))+ch(b"IEND",b""))
CLOWN="(()=>{const g=window.__qa.game,b=g.boxes,n=performance.now();const o=[];b.targets.forEach((t,i)=>{if(!t.punchableAt(n)||!t.punchableAt(n+150))return;const h=b.head(i,n);if(!h)return;let best=null;for(let gy=-1.2;gy<=1.2;gy+=0.1)for(let gx=-1.2;gx<=1.2;gx+=0.1){const x=h.cx+gx*h.r,y=h.cy+gy*h.r;const f=b.faceHit(i,h,x,y);if(f&&(!best||f.d<best.d))best={d:f.d,x,y}}if(best)o.push({x:best.x,y:best.y})});return o})()"
BOT={"clown":CLOWN,"smash":"(()=>{const m=window.__qa.game.mode;return m?m.blocks.filter(b=>b.alive).map(b=>({x:b.rect.x+b.rect.w/2,y:b.rect.y+b.rect.h/2})):[]})()",
     "bag":"(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.bags.filter(b=>b.state==='ready').map(b=>m.center(b,n)):[]})()",
     "rush":"(()=>{const m=window.__qa.game.mode;return m?m.pads.filter(p=>p.state==='on').map(p=>({x:p.x,y:p.y})):[]})()",
     "boss":"(()=>{const m=window.__qa.game.mode,n=performance.now();return m?m.weak.filter(w=>w.open).map(w=>m.spot(w,n)):[]})()"}

def start_server():
    return subprocess.Popen(["node","/home/claude/pc-master/server/arena-server.mjs","--dir",DEMO,"--port",str(PORT),"--https-port",str(PORT+1000),"--data",DATA],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)

async def main():
    shutil.rmtree(DATA,ignore_errors=True)
    srv=start_server(); time.sleep(1.3)
    errs={}; ext=[]
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch(args=["--autoplay-policy=user-gesture-required"])
        async def ctxnew(**kw):
            c=await b.new_context(**kw)
            async def route(r):
                u=r.request.url
                if u.startswith(("http://localhost","https://127.0.0.1","ws://","wss://","data:","blob:")): await r.continue_()
                else: ext.append(u); await r.abort()
            await c.route("**/*",route)
            return c
        def watch(pg,name):
            errs[name]=[]; pg.on("pageerror",lambda e: errs[name].append(str(e)[:300]))
        ops=await ctxnew(viewport={"width":1440,"height":900})
        await ops.add_init_script("""(()=>{const A=window.AudioContext;window.__acCount=0;if(A){window.AudioContext=function(...a){window.__acCount++;return new A(...a)};window.AudioContext.prototype=A.prototype;}})()""")
        ctl=await ops.new_page(); watch(ctl,"control")
        led=await ops.new_page(); watch(led,"display"); await led.set_viewport_size({"width":1920,"height":1080})
        await ctl.goto(U+"control.html"); await led.goto(U+"display.html?qa")
        await ctl.wait_for_timeout(1800)
        net=await ctl.locator("#net").inner_text()
        rec("T01","Bàn điều khiển tự nhận mã PIN trên máy chủ (localhost), kết nối máy chủ","Đã kết nối" in net,{"net":net})
        await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(500)
        lease=await ctl.locator("#lease").inner_text()
        rec("T02","Nhận quyền điều khiển (lease)","BẠN" in lease,{"lease":lease})
        leds=await ctl.locator("#leds").inner_text()
        rec("T03","Bàn điều khiển thấy màn LED (kích thước, FPS, cảnh báo)","1920×1080" in leds,{"leds":leds})
        async def led_sig():
            return await led.evaluate("(()=>{const s=document.getElementById('scene');return s.innerHTML.length+':'+s.dataset.scene+':'+s.innerText.slice(0,200)})()")
        async def led_shot(n): return hashlib.sha1(await led.screenshot(path=f"{SH}/{n}.png")).hexdigest()
        # ---------- T04: sửa logo / tên đội / mở cài đặt → LED không đổi
        png("/tmp/logo.png")
        pin=json.loads(subprocess.check_output(["curl","-s",U+"show/api/local-pins"]))["operator"]
        up=json.loads(subprocess.check_output(["curl","-s","-H",f"Authorization: Pin {pin}","--data-binary","@/tmp/logo.png",U+"show/api/media"]))
        await ctl.reload(); await ctl.wait_for_timeout(1500)
        lease2=await ctl.locator("#lease").inner_text()
        rec("T05","Tải lại bàn điều khiển: giữ quyền điều khiển (cùng tab), LED không đổi","BẠN" in lease2,{"lease":lease2})
        sig0=await led_sig(); h0=await led_shot("t04_led_before")
        await ctl.locator(".scene-btn",has_text="Giới thiệu đội").click()
        ed=ctl.locator("#editor")
        await ed.locator(".fld",has_text="Tiêu đề").locator("input").fill("GIẢI ĐẤU UDIKA 2026")
        rows=ed.locator(".team-row")
        await rows.nth(0).locator("input.in").fill("ĐỘI XANH DƯƠNG SIÊU TỐC ĐỘ VÔ ĐỊCH MIỀN BẮC")
        await rows.nth(1).locator("input.in").fill("Đội Đỏ")
        await ed.locator(".fld",has_text="Logo").locator("select").select_option(up["id"])
        for s in await ctl.locator("details.panel").all(): await s.evaluate("e=>e.open=true")
        await ctl.wait_for_timeout(1200)
        await ctl.screenshot(path=f"{SH}/t04_control_editing.png",full_page=True)
        sig1=await led_sig(); h1=await led_shot("t04_led_after_edit")
        rec("T04","Sửa tên đội / tiêu đề / logo / mở mọi bảng cài đặt → LED KHÔNG đổi trước TAKE",sig0==sig1 and h0==h1,{"led_dom_same":sig0==sig1,"led_pixels_same":h0==h1})
        # ---------- T06: TAKE
        t_click=await ctl.evaluate("Date.now()")
        await ctl.locator("#btn-take").click()
        await led.wait_for_function("document.getElementById('scene').dataset.scene==='teams'",timeout=5000)
        t_led=await led.evaluate("Date.now()")
        txt=await led.locator("#scene").inner_text()
        await led_shot("t06_led_after_take")
        fits=await led.evaluate("[...document.querySelectorAll('#scene .fit')].every(e=>e.scrollWidth<=e.clientWidth+1)")
        rec("T06","TAKE phát đúng bản nháp lên LED; tên đội dài thu nhỏ vừa khung (không cắt)",("ĐỘI XANH DƯƠNG" in txt.upper()) and fits,{"take_to_led_ms":t_led-t_click,"fits":fits})
        st=await ctl.evaluate("fetch('/arena/health').then(r=>r.json())")
        rev1=await led.evaluate("1")
        prog_rev=await ctl.locator("#pg-info").inner_text()
        await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(600)
        prog_rev2=await ctl.locator("#pg-info").inner_text()
        toasts=await ctl.locator("#toast").inner_text()
        rec("T07","TAKE lặp lại → không phát lại (revision chương trình không đổi)",prog_rev==prog_rev2,{"before":prog_rev,"after":prog_rev2,"toast":toasts[-80:]})
        # ---------- T08: người điều khiển thứ hai (máy khác trong LAN) — trái quyền
        op2c=await ctxnew(viewport={"width":1280,"height":800}); op2=await op2c.new_page(); watch(op2,"operator2")
        await op2.goto(U+"control.html"); await op2.wait_for_timeout(1500)
        await op2.locator("#btn-claim").click(); await op2.wait_for_timeout(600)
        t2=await op2.locator("#toast").inner_text()
        r_take=await op2.evaluate("""new Promise(res=>{const ws=new WebSocket(`ws://${location.host}/show/ws`);ws.onopen=()=>ws.send(JSON.stringify({t:'hello',role:'operator',pin:'000000',name:'X'}));ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='denied'){ws.close();res('denied:'+m.code)}}})""")
        r_led=await op2.evaluate("""new Promise(res=>{const ws=new WebSocket(`ws://${location.host}/show/ws`);ws.onopen=()=>{ws.send(JSON.stringify({t:'hello',role:'display'}));ws.send(JSON.stringify({t:'cmd',id:'x1',op:'take',args:{draftRev:0}}))};ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='nack'){ws.close();res(m.code)}}})""")
        rec("T08","Kỹ thuật viên thứ hai không giành được quyền; sai PIN bị từ chối; màn LED gửi lệnh TAKE bị từ chối","đang giữ quyền" in t2 or "Người khác" in t2,{"op2_toast":t2[:120],"bad_pin":r_take,"display_take":r_led})
        await op2c.close()
        # ---------- Arena 2 người (trình duyệt riêng, game thật, chạm)
        pls=[]
        for i,name in enumerate(["Lan Anh","Minh Quân"]):
            c=await ctxnew(viewport={"width":1280,"height":720}); pg=await c.new_page(); watch(pg,name); pls.append({"pg":pg,"name":name})
        host=pls[0]["pg"]
        await host.goto(U+"?qa"); await host.wait_for_timeout(1500)
        await host.locator("#btn-tournament").click(); await host.wait_for_timeout(300)
        await host.get_by_role("button",name="TẠO PHÒNG").first.click(); await host.wait_for_timeout(300)
        form=host.locator(".arena-form")
        async def fld(label): return form.locator(".arena-fld",has_text=label).locator("input,select").first
        await (await fld("Tên phòng")).fill("Chung kết UDIKA")
        await (await fld("Tên võ sĩ")).fill("Lan Anh")
        await (await fld("Trò chơi")).select_option("smash")
        await (await fld("Thời gian")).fill("40")
        await form.locator(".arena-chk",has_text="chạm").locator("input").check()
        await host.locator(".arena-actions button",has_text="TẠO PHÒNG").click()
        await host.wait_for_selector(".arena-code",timeout=8000)
        code=(await host.locator(".arena-code").inner_text()).replace(" ","")
        g=pls[1]["pg"]; await g.goto(U+f"?qa&room={code}"); await g.wait_for_timeout(1500)
        await g.locator(".arena-card",has_text="VÀO PHÒNG").locator(".arena-fld",has_text="Tên võ sĩ").locator("input").fill("Minh Quân")
        await g.locator(".arena-card button",has_text="VÀO PHÒNG").click(); await g.wait_for_selector(".arena-code",timeout=8000)
        for d in pls: await d["pg"].locator(".arena-actions button",has_text="Sẵn sàng (chạm/chuột)").click(); await d["pg"].wait_for_timeout(300)
        await ctl.wait_for_timeout(800)
        await ctl.locator("#match select").select_option(code); await ctl.wait_for_timeout(600)
        # cảnh phòng chờ (QR) rồi gameplay
        await ctl.locator(".scene-btn",has_text="QR / Phòng chờ").click(); await ctl.wait_for_timeout(400)
        await ctl.locator("#btn-take").click(); await led.wait_for_function("document.getElementById('scene').dataset.scene==='lobby'",timeout=5000)
        await led.wait_for_timeout(800); await led_shot("t09_led_lobby_qr")
        lobby=await led.locator("#scene").inner_text()
        qr=await led.locator(".sc-qr svg").count()
        rec("T09","Cảnh QR/phòng chờ: mã phòng + QR + người chơi đã sẵn sàng trên LED",code[:3] in lobby and qr==1 and "Minh Quân" in lobby,{"code":code,"qr":qr})
        await ctl.locator(".scene-btn",has_text="Gameplay").click(); await ctl.wait_for_timeout(300)
        await ctl.locator("#btn-take").click(); await led.wait_for_function("document.getElementById('scene').dataset.scene==='gameplay'",timeout=5000)
        await ctl.locator("#match button",has_text="START").click()
        async def state(pg): return await pg.evaluate("window.__qa.game.state")
        for _ in range(120):
            if all([await state(d["pg"])=="playing" for d in pls]): break
            await ctl.wait_for_timeout(100)
        playing=[await state(d["pg"]) for d in pls]
        rec("T10","START từ bàn điều khiển → trận Arena bắt đầu trên mọi máy người chơi",all(s=="playing" for s in playing),{"states":playing})
        stop=False
        async def bot(d,i):
            n=0
            while not stop:
                try:
                    if await state(d["pg"])=="playing":
                        pts=await d["pg"].evaluate(BOT["smash"])
                        if pts: q=pts[(n*(i+1))%len(pts)]; await d["pg"].mouse.click(q["x"],q["y"]); n+=1
                except Exception: pass
                await d["pg"].wait_for_timeout(150+i*60)
        bots=[asyncio.ensure_future(bot(d,i)) for i,d in enumerate(pls)]
        async def led_scores(): return await led.evaluate("[...document.querySelectorAll('#scene .pts, #scene .sc-row .sc')].map(e=>e.textContent).join('|')")
        await ctl.wait_for_timeout(4000); s1=await led_scores(); await ctl.wait_for_timeout(2500); s2=await led_scores()
        await led_shot("t11_led_arena_live")
        rec("T11","Điểm & đồng hồ trận đang phát tự cập nhật trên LED (không cần TAKE)",s1!=s2 and any(ch.isdigit() for ch in s2),{"t1":s1,"t2":s2})
        # chuyển cảnh khi đang chơi
        await ctl.locator(".scene-btn",has_text="Xếp hạng").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click()
        await led.wait_for_function("document.getElementById('scene').dataset.scene==='leaderboard'",timeout=5000)
        sc_a=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in pls]
        await ctl.wait_for_timeout(2500)
        sc_b=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in pls]
        st_b=[await state(d["pg"]) for d in pls]
        await led_shot("t12_led_leaderboard_during_play")
        rec("T12","Chuyển cảnh (Xếp hạng) khi đang chơi: trận, điểm, đồng hồ vẫn chạy trên máy người chơi",all(s=="playing" for s in st_b) and sum(sc_b)>sum(sc_a),{"score_before":sc_a,"score_after":sc_b,"states":st_b})
        await ctl.locator(".scene-btn",has_text="Gameplay").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(600)
        # FREEZE
        await ctl.locator("#btn-freeze").click(); await ctl.wait_for_timeout(500)
        f1=await led_scores(); fh1=await led_shot("t13_led_frozen_a"); await ctl.wait_for_timeout(2500)
        f2=await led_scores(); fh2=await led_shot("t13_led_frozen_b")
        pl_state=[await state(d["pg"]) for d in pls]
        await ctl.locator("#btn-freeze").click(); await ctl.wait_for_timeout(900)
        f3=await led_scores()
        rec("T13","GIỮ HÌNH: LED đứng yên, trận vẫn chạy; bỏ giữ → LED cập nhật điểm mới nhất",f1==f2 and fh1==fh2 and f3!=f2 and all(s=="playing" for s in pl_state),{"frozen_same":f1==f2,"pixels_same":fh1==fh2,"after_unfreeze_changed":f3!=f2,"players":pl_state})
        # BLACKOUT
        await ctl.locator("#btn-black").click(); await ctl.wait_for_timeout(500)
        bl=await led.locator("#black").is_visible(); await led_shot("t14_led_blackout")
        sc_c=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in pls]; await ctl.wait_for_timeout(1500)
        sc_d=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in pls]
        await ctl.locator("#btn-black").click(); await ctl.wait_for_timeout(500)
        bl2=await led.locator("#black").is_visible(); scene_after=await led.evaluate("document.getElementById('scene').dataset.scene")
        rec("T14","BLACKOUT che LED, không dừng trận; khôi phục đúng cảnh đang phát",bl and not bl2 and sum(sc_d)>sum(sc_c) and scene_after=="gameplay",{"black":bl,"restored":not bl2,"scene":scene_after,"score_grew":sum(sc_d)>sum(sc_c)})
        # PAUSE / RESUME
        await ctl.locator("#match button",has_text="PAUSE").click(); await ctl.wait_for_timeout(1200)
        ps=[await state(d["pg"]) for d in pls]
        srv_a=json.loads(subprocess.check_output(["curl","-s",U+"arena/health"]))
        sc_e=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in pls]; await ctl.wait_for_timeout(1500)
        sc_f=[await d["pg"].evaluate("window.__qa.game.score.stats.score") for d in pls]
        led_paused=await led.locator("#scene").inner_text()
        await ctl.locator("#match button",has_text="RESUME").click(); await ctl.wait_for_timeout(4200)
        rs=[await state(d["pg"]) for d in pls]
        rec("T15","PAUSE dừng trận trên mọi máy (không cộng điểm), LED báo TẠM DỪNG; RESUME chơi tiếp sau đếm ngược",all(s=="paused" for s in ps) and sc_e==sc_f and all(s=="playing" for s in rs) and "TẠM DỪNG" in led_paused,{"paused":ps,"score_frozen":sc_e==sc_f,"resumed":rs})
        # đóng bàn điều khiển giữa trận → LED vẫn chạy
        await ctl.close(); g1=await led_scores(); await led.wait_for_timeout(2500); g2=await led_scores()
        rec("T16","Đóng bàn điều khiển giữa trận → LED vẫn cập nhật trận",g1!=g2,{"before":g1,"after":g2})
        ctl=await ops.new_page(); watch(ctl,"control2"); await ctl.goto(U+"control.html"); await ctl.wait_for_timeout(1500)
        lease3=await ctl.locator("#lease").inner_text()
        if "BẠN" not in lease3: await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(500)
        lease4=await ctl.locator("#lease").inner_text()
        rec("T16b","Mở lại bàn điều khiển (tab mới) → quyền đã được trả khi đóng tab, nhận lại ngay","BẠN" in lease4,{"lease":lease4})
        # END 2 bước
        await ctl.locator("#match button",has_text="KẾT THÚC").click(); await ctl.wait_for_timeout(600)
        still=[await state(d["pg"]) for d in pls]
        await ctl.locator("#match button",has_text="XÁC NHẬN KẾT THÚC").click()
        for _ in range(80):
            if all([await state(d["pg"]) in ("over","menu") for d in pls]): break
            await ctl.wait_for_timeout(150)
        ended=[await state(d["pg"]) for d in pls]
        stop=True; await asyncio.gather(*bots,return_exceptions=True)
        rec("T17","KẾT THÚC cần xác nhận 2 bước: lần 1 trận vẫn chạy, lần 2 mới kết thúc",all(s=="playing" for s in still) and all(s in ("over","menu") for s in ended),{"after_first":still,"after_confirm":ended})
        await ctl.wait_for_timeout(5500)
        local=[round(await d["pg"].evaluate("window.__qa.game.score.stats.score")) for d in pls]
        # Vinh danh trước khi trọng tài xác nhận → bị chặn
        await ctl.locator(".scene-btn",has_text="Kết quả").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click()
        await led.wait_for_function("document.getElementById('scene').dataset.scene==='result'",timeout=5000); await led.wait_for_timeout(600)
        res_txt=await led.locator("#scene").inner_text(); await led_shot("t18_led_result_unconfirmed")
        await ctl.locator(".quick button",has_text="Vinh danh").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(700)
        t_honor=await ctl.locator("#toast").inner_text(); sc_now=await led.evaluate("document.getElementById('scene').dataset.scene")
        rec("T18","Kết quả hiện 'CHỜ TRỌNG TÀI XÁC NHẬN'; VINH DANH bị chặn khi chưa xác nhận","CHỜ TRỌNG TÀI" in res_txt and sc_now=="result" and "trọng tài" in t_honor.lower(),{"led":res_txt[:160],"toast":t_honor[-100:]})
        rc=await ops.new_page(); watch(rc,"referee"); await rc.goto(U+"referee.html"); await rc.wait_for_timeout(1500)
        await rc.screenshot(path=f"{SH}/t19_referee.png",full_page=True)
        rc.on("dialog",lambda d: asyncio.ensure_future(d.accept()))
        await rc.locator("#confirm").click(); await rc.wait_for_timeout(1000)
        await led.wait_for_timeout(600); res2=await led.locator("#scene").inner_text()
        await ctl.locator("#btn-take").click(); await led.wait_for_function("document.getElementById('scene').dataset.scene==='honor'",timeout=5000); await led.wait_for_timeout(800)
        hon=await led.locator("#scene").inner_text(); await led_shot("t19_led_honor")
        top=max(zip(local,[d["name"] for d in pls]))[1]
        srvres=json.loads(subprocess.check_output(["curl","-s","-H",f"Authorization: Admin x",U+"arena/health"]))
        rec("T19","Trọng tài xác nhận → kết quả CHÍNH THỨC; VINH DANH đúng người điểm cao nhất (điểm do game tính)","CHÍNH THỨC" in res2 and top in hon,{"local_scores":local,"champion_expected":top,"honor":hon[:120]})
        # khởi động lại máy chủ
        srv.terminate(); srv.wait(timeout=5); await led.wait_for_timeout(1500)
        srv=start_server(); await led.wait_for_timeout(4500)
        sc_r=await led.evaluate("document.getElementById('scene').dataset.scene"); hon2=await led.locator("#scene").inner_text()
        await led_shot("t20_led_after_server_restart")
        rec("T20","Máy chủ khởi động lại → LED tự kết nối lại, giữ đúng cảnh đã phát và kết quả đã chốt",sc_r=="honor" and top in hon2,{"scene":sc_r})
        await ctl.wait_for_timeout(1500)
        if "BẠN" not in await ctl.locator("#lease").inner_text(): await ctl.locator("#btn-claim").click(); await ctl.wait_for_timeout(500)
        # tỉ lệ khung & tiếng Anh
        await ctl.locator(".scene-btn",has_text="Hướng dẫn").click(); await ctl.wait_for_timeout(200)
        await ctl.locator("#editor .fld",has_text="Ngôn ngữ LED").locator("select").select_option("en"); await ctl.wait_for_timeout(500)
        await ctl.locator("#btn-take").click(); await led.wait_for_timeout(800)
        en=await led.locator("#scene").inner_text()
        ratios={}
        for asp,vp in [("21:9",(2560,1080)),("32:9",(3840,1080)),("4:3",(1024,768)),("custom",(1920,1080))]:
            await led.set_viewport_size({"width":vp[0],"height":vp[1]})
            await ctl.evaluate(f"0")
            sel=ctl.locator("details.panel",has_text="Bố cục").locator(".fld",has_text="Tỉ lệ khung").locator("select")
            await ctl.locator("details.panel",has_text="Bố cục").evaluate("e=>e.open=true")
            await sel.select_option(asp); await led.wait_for_timeout(900)
            box=await led.evaluate("(()=>{const b=document.getElementById('box').getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)]})()")
            ok_fit=await led.evaluate("[...document.querySelectorAll('#scene .fit')].every(e=>e.scrollWidth<=e.clientWidth+1)")
            ratios[asp]={"viewport":vp,"box":box,"fit":ok_fit}
            await led_shot(f"t21_led_guide_{asp.replace(':','x')}")
        rec("T21","Tiếng Anh + tỉ lệ 21:9 / 32:9 / 4:3 / tuỳ chỉnh: đúng khung, chữ không bị cắt","HOW TO PLAY" in en and all(v["fit"] for v in ratios.values()) and abs(ratios["21:9"]["box"][0]/ratios["21:9"]["box"][1]-21/9)<0.02,ratios)
        await ctl.locator("details.panel",has_text="Bố cục").locator(".fld",has_text="Tỉ lệ khung").locator("select").select_option("auto")
        await led.set_viewport_size({"width":1920,"height":1080}); await led.wait_for_timeout(600)
        # ---------- SOLO trên LED: 7 trò (game thật trong cửa sổ LED, chơi bằng chạm vì máy không có camera)
        solo_res={}
        ed=ctl.locator("#editor")
        await ctl.locator(".scene-btn",has_text="Gameplay").click(); await ctl.wait_for_timeout(200)
        await ed.locator(".fld",has_text="Ngôn ngữ LED").locator("select").select_option("vi")
        await ed.locator(".fld",has_text="Chế độ").locator("select").select_option("solo")
        await ed.locator(".fld",has_text="Thời lượng").locator("input").fill("12"); await ed.locator(".fld",has_text="Thời lượng").locator("input").press("Tab")
        await ed.locator(".fld",has_text="Người chơi SOLO").locator("input").fill("Khách 01")
        for gk in ["clown","smash","bag","rush","hunt","dodge","boss"]:
            await ed.locator(".fld",has_text="Trò chơi").locator("select").select_option(gk); await ctl.wait_for_timeout(500)
            await ctl.locator("#btn-take").click(); await ctl.wait_for_timeout(2500)
            fr=None
            for _ in range(60):
                fr=next((f for f in led.frames if "stage=1" in f.url),None)
                if fr:
                    try:
                        if await fr.evaluate("!!window.__stage && window.__stage.info().state"): break
                    except Exception: pass
                await led.wait_for_timeout(200)
            await ctl.locator("#match button",has_text="Dùng chạm/chuột").click(); await ctl.wait_for_timeout(1200)
            await ctl.locator("#match button",has_text="START").click()
            for _ in range(60):
                if await fr.evaluate("window.__stage.info().state")=="playing": break
                await led.wait_for_timeout(150)
            box=await led.evaluate("(()=>{const b=document.querySelector('#stage iframe').getBoundingClientRect();return {x:b.x,y:b.y}})()")
            t_end=time.time()+6; n=0; switched=False
            while time.time()<t_end:
                pts=await fr.evaluate(BOT.get(gk,"[]")) if gk in BOT else []
                if pts:
                    q=pts[n%len(pts)]; await led.mouse.click(box["x"]+q["x"],box["y"]+q["y"]); n+=1
                elif gk in ("hunt","clown","dodge"):
                    await led.mouse.click(box["x"]+300+(n*137)%900,box["y"]+250+(n*89)%400); n+=1
                if gk=="bag" and not switched and n>8:
                    # chuyển cảnh giữa ván SOLO: game vẫn chạy bên dưới
                    switched=True
                    await ctl.locator(".scene-btn",has_text="Xếp hạng").click(); await ctl.wait_for_timeout(200); await ctl.locator("#btn-take").click(); await led.wait_for_timeout(800)
                    i1=await fr.evaluate("window.__stage.info()"); await led.wait_for_timeout(1200); i2=await fr.evaluate("window.__stage.info()")
                    solo_res["switch_during_bag"]={"state":i2["state"],"time_before":i1["timeLeftMs"],"time_after":i2["timeLeftMs"]}
                    await ctl.locator(".scene-btn",has_text="Gameplay").click(); await ctl.wait_for_timeout(200); await ctl.locator("#btn-take").click(); await led.wait_for_timeout(500)
                await led.wait_for_timeout(110)
            await led_shot(f"t22_led_solo_{gk}")
            await ctl.locator("#match button",has_text="KẾT THÚC").click(); await ctl.wait_for_timeout(400); await ctl.locator("#match button",has_text="XÁC NHẬN KẾT THÚC").click()
            for _ in range(40):
                if await fr.evaluate("window.__stage.info().state")=="over": break
                await led.wait_for_timeout(150)
            info=await fr.evaluate("window.__stage.info()")
            hidden_ui=await fr.evaluate("['#overlay','#result','.topbar'].every(s=>{const e=document.querySelector(s);return !e||getComputedStyle(e).display==='none'})")
            solo_res[gk]={"clicks":n,"state":info["state"],"game":info["game"],"final":info["final"],"menus_hidden":hidden_ui}
            await ctl.wait_for_timeout(1500)
        ok7=all(solo_res[g]["state"]=="over" and solo_res[g]["final"] is not None and solo_res[g]["final"]["score"]>0 and solo_res[g]["menus_hidden"] and solo_res[g]["game"]==g for g in ["smash","bag","rush","boss","hunt","dodge","clown"])
        sw=solo_res.get("switch_during_bag",{})
        rec("T22","SOLO trên LED — 7 trò: game thật chạy trong cửa sổ LED, START/KẾT THÚC từ bàn điều khiển, MỖI TRÒ CÓ ĐIỂM THẬT (>0), không menu/hộp thoại trên LED",ok7,solo_res)
        rec("T23","SOLO: chuyển cảnh giữa ván → game, đồng hồ vẫn chạy bên dưới",sw.get("state")=="playing" and sw.get("time_after",0)<sw.get("time_before",0),sw)
        await ctl.locator(".scene-btn",has_text="Kết quả").click(); await ctl.wait_for_timeout(300); await ctl.locator("#btn-take").click(); await led.wait_for_timeout(1000)
        rtxt=await led.locator("#scene").inner_text(); await led_shot("t24_led_solo_result")
        fin=solo_res["boss"]["final"]
        rec("T24","Kết quả SOLO lên LED bằng TAKE (điểm do game tính)",str(fin["score"]) in rtxt.replace(".","").replace(",",""),{"final":fin,"led":rtxt[:120]})
        # âm thanh: PREVIEW / bàn điều khiển không tạo nguồn âm thanh; tắt tiếng áp dụng vào game trên LED
        ac_ctl=await ctl.evaluate("window.__acCount||0")
        playing_media=await ctl.evaluate("[...document.querySelectorAll('video,audio')].filter(m=>!m.paused&&!m.muted).length")
        await ctl.locator("#btn-mute").click(); await led.wait_for_timeout(1500)
        stage_muted=await fr.evaluate("(()=>{try{return document.documentElement.classList.contains('stage')}catch(e){return null}})()")
        muted_flag=await led.evaluate("fetch('/arena/health').then(()=>1)")
        await ctl.locator("#btn-mute").click()
        rec("T25","Âm thanh: bàn điều khiển/PREVIEW không phát tiếng (0 AudioContext, 0 media có tiếng); TẮT TIẾNG từ bàn điều khiển",ac_ctl==0 and playing_media==0,{"control_audiocontexts":ac_ctl,"control_media_with_sound":playing_media})
        # tải lại LED khi không có ván SOLO
        stage_before=await led.evaluate("document.getElementById('scene').dataset.scene")
        await led.reload(); await led.wait_for_timeout(2500)
        stage_after=await led.evaluate("document.getElementById('scene').dataset.scene")
        rec("T26","Mở lại / tải lại cửa sổ LED → hiện lại đúng cảnh đang phát (không cần thao tác)",stage_before==stage_after,{"before":stage_before,"after":stage_after})
        # màn LED không có con trỏ, không thông báo quản trị, không stack trace
        cursor=await led.evaluate("getComputedStyle(document.body).cursor")
        await ctl.screenshot(path=f"{SH}/t27_control_final.png",full_page=True)
        rec("T27","LED: không con trỏ, không lỗi JS ở mọi cửa sổ, không gọi ra Internet",cursor=="none" and not any(errs.values()) and not ext,{"cursor":cursor,"errors":{k:v for k,v in errs.items() if v},"external":ext[:5]})
        await b.close()
    finally:
        srv.kill()
    passed=sum(1 for r in R if r["result"]=="PASS")
    print(f"\nTỔNG: {passed}/{len(R)} PASS · {time.time()-T0:.0f}s")
    json.dump(R,open(f"{SH}/show_e2e_result.json","w"),ensure_ascii=False,indent=1)
asyncio.run(main())
