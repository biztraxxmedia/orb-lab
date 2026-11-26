import json, sys, os
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__)); from shot import browser
with sync_playwright() as p:
    b = browser(p); pg = b.new_page(viewport={"width": 640, "height": 400}); errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") else None); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("file:///workspace/ai-blob/AIBlob_v1.html?render=1&w=640&h=400")
    for f in sys.argv[1:]:
        d = json.load(open(f)); pg.evaluate("p=>AIBlob.setPreset(p)", d)
        for mood in (0, 1):
            for i in range(40): pg.evaluate("([m,d])=>AIBlob.renderFrame({dt:1/30,mood:m,raw:{rmsDb:-20,voiceDb:-22+(Math.random()*10),bassDb:-30,highDb:-40},draw:d,sync:d})", [mood, i >= 38])
            pg.screenshot(path=f"qa/example_{d['id']}_{'angry' if mood else 'calm'}.png")
    print("errors:", errs); b.close()
