# P1 — PUNCH CLOWN: xác nhận CƠ CHẾ TÍNH ĐIỂM (không chỉ đếm số lần bấm).
# T22 của rc.5 bấm ngẫu nhiên 52 lần → 0 trúng, 0 điểm vẫn PASS (lỗi của bài test). Bài này nhắm đúng vùng MẶT chú hề
# (toạ độ lấy từ chính BoxManager — cùng hàm va chạm game dùng) và kiểm: trúng, trượt, liên tục, hai tay.
# Hai tay: bơm sự kiện cú đấm vào engine (hand=left/right, source=camera) — đây là kiểm thử LOGIC, KHÔNG thay nghiệm thu camera thật.
import asyncio, subprocess, time, json, sys
from playwright.async_api import async_playwright
DEMO = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/demo-m"
R = []
def rec(k, name, ok, ev): R.append({"id": k, "name": name, "result": "PASS" if ok else "FAIL", "evidence": ev}); print(k, "PASS" if ok else "FAIL", name, json.dumps(ev, ensure_ascii=False)[:400], flush=True)
# điểm đấm = điểm GẦN TÂM VÙNG MẶT nhất, tìm bằng chính hàm va chạm của game (faceHit) — không đoán toạ độ
HEADS = """(()=>{const g=window.__qa.game,b=g.boxes,n=performance.now();const o=[];b.targets.forEach((t,i)=>{if(!t.punchableAt(n)||!t.punchableAt(n+150))return;const h=b.head(i,n);if(!h)return;let best=null;for(let gy=-1.2;gy<=1.2;gy+=0.1)for(let gx=-1.2;gx<=1.2;gx+=0.1){const x=h.cx+gx*h.r,y=h.cy+gy*h.r;const f=b.faceHit(i,h,x,y);if(f&&(!best||f.d<best.d))best={d:f.d,x,y}}if(best&&best.d<0.5)o.push({i,x:best.x,y:best.y,r:h.r,d:best.d})});return o})()"""
STATS = "(()=>{const s=window.__qa.game.score.stats;return {score:Math.round(s.score),hits:s.targetsHit,miss:s.targetsMissed,combo:s.combo,maxCombo:s.maxCombo,whiffs:s.whiffs??null}})()"

async def main():
    srv = subprocess.Popen(["python3", "-m", "http.server", "8897", "-d", DEMO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1280, "height": 720})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto("http://localhost:8897/index.html?qa"); await pg.wait_for_timeout(1500)
        await pg.evaluate("window.__qa.game.options={...window.__qa.game.options,durationS:90}")
        await pg.evaluate("document.getElementById('btn-mouse').click()"); await pg.wait_for_timeout(700)
        if await pg.locator("dialog[open] input").count(): await pg.locator("dialog[open] input").first.fill("Kiểm thử"); await pg.keyboard.press("Enter")
        for _ in range(80):
            if await pg.evaluate("window.__qa.game.state") == "playing": break
            await pg.wait_for_timeout(100)
        mode = await pg.evaluate("window.__qa.game.challenge ? window.__qa.game.challenge.mode : 'clown'")
        async def wait_heads(n=1, tmo=6000):
            t0 = time.time()
            while time.time() - t0 < tmo / 1000:
                h = await pg.evaluate(HEADS)
                if len(h) >= n: return h
                await pg.wait_for_timeout(40)
            return []
        # H1 — một cú trúng mặt
        h = await wait_heads(); s0 = await pg.evaluate(STATS)
        await pg.mouse.click(h[0]["x"], h[0]["y"]); await pg.wait_for_timeout(120); s1 = await pg.evaluate(STATS)
        rec("CL-1", "Đấm TRÚNG mặt chú hề: cú trúng +1, điểm tăng, combo +1", mode == "clown" and s1["hits"] == s0["hits"] + 1 and s1["score"] > s0["score"] and s1["combo"] == s0["combo"] + 1, {"game": mode, "before": s0, "after": s1})
        # M1 — đấm trượt (chỗ trống xa mọi mặt chú hề)
        await pg.wait_for_timeout(300); s2 = await pg.evaluate(STATS)
        heads = await pg.evaluate(HEADS)
        spot = None
        for x, y in [(30, 700), (1250, 700), (640, 40), (30, 40), (1250, 40)]:
            if all(((x - q["x"]) ** 2 + (y - q["y"]) ** 2) ** 0.5 > q["r"] * 2.5 for q in heads): spot = (x, y); break
        await pg.mouse.click(*spot); await pg.wait_for_timeout(120); s3 = await pg.evaluate(STATS)
        rec("CL-2", "Đấm TRƯỢT (chỗ trống): không cộng cú trúng, không cộng điểm", s3["hits"] == s2["hits"] and s3["score"] == s2["score"], {"spot": spot, "before": s2, "after": s3})
        # C1 — đấm liên tục 15 cú trúng: mỗi cú điểm tăng, combo tăng dần
        seq = []; ok_mono = True; prev = await pg.evaluate(STATS)
        for k in range(15):
            h = await wait_heads()
            if not h: break
            await pg.mouse.click(h[0]["x"], h[0]["y"]); await pg.wait_for_timeout(90)
            cur = await pg.evaluate(STATS)
            if not (cur["hits"] == prev["hits"] + 1 and cur["score"] > prev["score"]): ok_mono = False
            seq.append([cur["hits"], cur["score"], cur["combo"]]); prev = cur
        rec("CL-3", "Đấm LIÊN TỤC 15 cú trúng: mỗi cú +1 cú trúng, điểm tăng mỗi cú, combo đạt ≥ 5", len(seq) == 15 and ok_mono and max(x[2] for x in seq) >= 5, {"hits_score_combo": seq[::3] + [seq[-1]] if seq else []})
        # T2 — HAI TAY cùng lúc vào HAI chú hề khác nhau (logic engine)
        h = await wait_heads(2, 15000); a = await pg.evaluate(STATS)
        r2 = await pg.evaluate("""(h)=>{const g=window.__qa.game,n=performance.now();return [g.handlePunch({id:9e6+1,x:h[0].x,y:h[0].y,time:n,strength:1,hand:'left',source:'camera'},n),g.handlePunch({id:9e6+2,x:h[1].x,y:h[1].y,time:n,strength:1,hand:'right',source:'camera'},n)]}""", h[:2]) if len(h) >= 2 else None
        b2 = await pg.evaluate(STATS)
        rec("CL-4", "HAI TAY cùng lúc trúng HAI chú hề: cả hai được tính (+2) — kiểm logic engine, không phải camera", r2 == ["hit", "hit"] and b2["hits"] == a["hits"] + 2, {"ket_qua": r2, "before": a, "after": b2})
        # T3 — HAI TAY cùng một chú hề cùng lúc: chỉ tính MỘT cú (cú còn lại là trùng)
        h = await wait_heads(); a = await pg.evaluate(STATS)
        r3 = await pg.evaluate("""(q)=>{const g=window.__qa.game,n=performance.now();return [g.handlePunch({id:9e6+3,x:q.x,y:q.y,time:n,strength:1,hand:'left',source:'camera'},n),g.handlePunch({id:9e6+4,x:q.x+2,y:q.y,time:n+5,strength:1,hand:'right',source:'camera'},n+5)]}""", h[0])
        b3 = await pg.evaluate(STATS)
        rec("CL-5", "HAI TAY cùng một chú hề: chỉ tính một cú, cú kia là trùng (không cộng đôi)", r3[0] == "hit" and r3[1] in ("duplicate", "whiff") and b3["hits"] == a["hits"] + 1, {"ket_qua": r3, "before": a, "after": b3})
        # cùng một mã cú đấm gửi hai lần (camera báo lặp) → chỉ một lần
        h = await wait_heads(); a = await pg.evaluate(STATS)
        r4 = await pg.evaluate("""(q)=>{const g=window.__qa.game,n=performance.now();return [g.handlePunch({id:9e6+5,x:q.x,y:q.y,time:n,strength:1,hand:'left',source:'camera'},n),g.handlePunch({id:9e6+5,x:q.x,y:q.y,time:n,strength:1,hand:'left',source:'camera'},n)]}""", h[0])
        b4 = await pg.evaluate(STATS)
        rec("CL-6", "Cùng một cú đấm báo hai lần → chỉ tính một lần", b4["hits"] == a["hits"] + 1, {"ket_qua": r4, "before": a, "after": b4})
        rec("CL-ERR", "Không lỗi JavaScript", not errs, errs)
        await b.close()
    srv.kill()
    print(f"\nTỔNG: {sum(1 for r in R if r['result']=='PASS')}/{len(R)} PASS")
    json.dump(R, open("/home/claude/qa/show/clown_score_result.json", "w"), ensure_ascii=False, indent=1)
asyncio.run(main())
