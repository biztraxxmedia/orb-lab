"""Render every preset calm + angry in one browser session, build a contact sheet.
usage: python3 tools/sheet.py OUTDIR W H [presets...]"""
import sys, os, json, glob, time
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__)); from shot import browser
out, W, H = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
ids = sys.argv[4:] or [json.load(open(f))["id"] for f in sorted(glob.glob("presets/*.json"), key=lambda f: json.load(open(f))["order"])]
MOODS = [("calm", 0.0, {"rmsDb":-24,"voiceDb":-26,"bassDb":-34,"highDb":-50}), ("angry", 1.0, {"rmsDb":-10,"voiceDb":-12,"bassDb":-18,"highDb":-20})]
errs = []
with sync_playwright() as p:
    b = browser(p); pg = b.new_page(viewport={"width": W, "height": H})
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error","warning") else None); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"file:///workspace/ai-blob/AIBlob_v1.html?render=1&w={W}&h={H}&quality=high")
    for pid in ids:
        for mn, mv, raw in MOODS:
            pg.evaluate("p=>AIBlob.setPreset(p)", pid)
            t = time.time()
            # speech-ish wiggle so voice features are non-zero
            for i in range(75):
                r = dict(raw); r["voiceDb"] += (6 if (i // 4) % 2 else -4); r["rmsDb"] += (6 if (i // 4) % 2 else -4)
                pg.evaluate("([m,r,d])=>AIBlob.renderFrame({dt:1/30,mood:m,raw:r,draw:d,sync:d})", [mv, r, i>=73])
            pg.screenshot(path=f"{out}/{pid}_{mn}_{W}x{H}.png")
            print(pid, mn, f"{(time.time()-t)/2*1000:.0f}ms/f", flush=True)
    b.close()
print("console errors:", errs)
# contact sheet
tw = 360; th = int(tw * H / W)
cols = 4; cells = [(pid, mn) for pid in ids for mn, _, _ in MOODS]
rows = (len(cells) + cols - 1) // cols
sheet = Image.new("RGB", (cols * tw, rows * (th + 22)), (8, 8, 10)); d = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 14)
except Exception: font = None
for i, (pid, mn) in enumerate(cells):
    im = Image.open(f"{out}/{pid}_{mn}_{W}x{H}.png").convert("RGB").resize((tw, th), Image.LANCZOS)
    x, y = (i % cols) * tw, (i // cols) * (th + 22); sheet.paste(im, (x, y + 22))
    d.text((x + 8, y + 3), f"{pid} · {mn}", fill=(220, 225, 235) if mn == "calm" else (255, 120, 130), font=font)
sheet.save(f"{out}/contact_sheet_{W}x{H}.png"); print("sheet", f"{out}/contact_sheet_{W}x{H}.png")
