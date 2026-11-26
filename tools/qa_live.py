"""Live-mode QA: real rAF loop, file audio through WebAudio, UI panel, API + postMessage, fps."""
import sys, os, json, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__)); from shot import browser
res = {}
with sync_playwright() as p:
    b = browser(p)
    for (w, h) in [(1440, 900), (390, 844)]:
        pg = b.new_page(viewport={"width": w, "height": h}, has_touch=(w < 500)); errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://127.0.0.1:8799/ai-blob/AIBlob_v1.html?preset=chrome-mercury&quality=low")
        pg.wait_for_timeout(1500)
        # audio file through the real analyser (song has vocals)
        pg.evaluate("AIBlob.useFile('/return_to_me/song.wav')")
        pg.wait_for_timeout(500); pg.evaluate("document.querySelector('audio')&&0")
        seek = pg.evaluate("()=>{const a=[...document.querySelectorAll('audio')][0]; return !!a}")
        samples = []
        for i in range(12): pg.wait_for_timeout(500); samples.append(pg.evaluate("AIBlob.getState()"))
        pg.mouse.move(w / 2, h / 2); pg.wait_for_timeout(900)
        pg.screenshot(path=f"qa/player_ui_{w}x{h}.png")
        # API + postMessage
        pg.evaluate("AIBlob.stopAudio(); AIBlob.setPreset('symbiote'); AIBlob.speak('start')")
        pg.evaluate("window.postMessage({aiblob:{setMood:'angry', setEffects:['lightning','halo']}},'*')"); pg.wait_for_timeout(2500)
        st = pg.evaluate("AIBlob.getState()"); pg.evaluate("AIBlob.setClean(true)"); pg.wait_for_timeout(200)
        pg.screenshot(path=f"qa/player_clean_angry_{w}x{h}.png")
        pg.evaluate("AIBlob.setLevel(0.8); AIBlob.setMood('calm'); AIBlob.speak('stop')")
        # keyboard shortcuts
        pg.keyboard.press("Escape"); pg.keyboard.press("4"); pg.keyboard.press("Shift+Digit2"); pg.wait_for_timeout(300)
        st2 = pg.evaluate("AIBlob.getState()")
        pg.mouse.move(10, 10); pg.wait_for_timeout(900); pg.screenshot(path=f"qa/player_ui_holo_thinking_{w}x{h}.png")
        res[f"{w}x{h}"] = dict(errors=errs, audio_voice_max=max(s["voice"] for s in samples), audio_gate_max=max(s["gate"] for s in samples),
                               fps=[round(s["fps"]) for s in samples][-3:], tier=samples[-1]["tier"], after_api=dict(preset=st["preset"], mood=round(st["mood"], 2), auto=st["auto"]),
                               after_keys=dict(style=st2["style"], auto=st2["auto"]))
        pg.close()
    b.close()
print(json.dumps(res, indent=1)); json.dump(res, open("qa/live_qa.json", "w"), indent=1)
