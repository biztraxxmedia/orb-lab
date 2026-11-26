import sys, time, json, base64
from playwright.sync_api import sync_playwright
ARGS=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--autoplay-policy=no-user-gesture-required","--use-fake-ui-for-media-stream"]
def browser(p): return p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=ARGS)
if __name__=="__main__":
    preset, mood, out, w, h = sys.argv[1], float(sys.argv[2]), sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
    with sync_playwright() as p:
        b=browser(p); pg=b.new_page(viewport={"width":w,"height":h})
        errs=[]; pg.on("console", lambda m: errs.append(m.type+": "+m.text) if m.type in("error","warning") else None); pg.on("pageerror", lambda e: errs.append("pageerror: "+str(e)))
        pg.goto(f"file:///workspace/ai-blob/AIBlob_v1.html?render=1&w={w}&h={h}&preset={preset}")
        t=time.time()
        raw={"rmsDb":-20,"voiceDb":-22,"bassDb":-30,"highDb":-40}
        for i in range(40): pg.evaluate("([m,r])=>AIBlob.renderFrame({dt:1/30,mood:m,raw:r})",[mood,raw])
        dt=(time.time()-t)/40
        pg.screenshot(path=out); print("ms/frame", round(dt*1000), errs)
        b.close()
