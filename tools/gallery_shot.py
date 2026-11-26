import sys, os, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__)); from shot import browser
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
with sync_playwright() as p:
    b=browser(p)
    for (w,h) in [(1440,900),(390,844)]:
        pg=b.new_page(viewport={"width":w,"height":h}); errs=[]
        pg.on("console", lambda m: errs.append(m.text) if m.type in ("error","warning") else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://127.0.0.1:8799/ai-blob/index.html"); pg.wait_for_timeout(9000)
        pg.screenshot(path=f"{out}/gallery_{w}x{h}.png")
        pg.mouse.wheel(0, 1400 if w>500 else 2400); pg.wait_for_timeout(6000)
        pg.screenshot(path=f"{out}/gallery_{w}x{h}_scrolled.png")
        print(w,h,"fps:",pg.inner_text("#fps"),"errors:",errs); pg.close()
    b.close()
