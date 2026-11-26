import sys, os, json
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__)); from shot import browser
with sync_playwright() as p:
    b = browser(p); pg = b.new_page(viewport={"width": 800, "height": 500}); errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") else None); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:8799/ai-blob/AIBlob_v1.html?quality=low"); pg.wait_for_timeout(800)
    r = pg.evaluate("""async()=>{ const o={}; const A=window.AIBlob;
      o.methods=Object.keys(A).filter(k=>typeof A[k]==='function');
      A.setPreset('buddy'); A.setStyle('holo'); A.setColors({primary:'#ff0000'}); A.setEffects(['rings','sparkles']); A.setEyes(true);
      A.setLevel(0.9); A.speak('start'); A.setMood('excited'); A.setQuality('medium'); A.setSensitivity(1.4); A.setBackground('transparent');
      await new Promise(r=>setTimeout(r,600)); const p=A.getPreset(); const s=A.getState();
      o.direct={style:p.style,primary:p.colors.primary,effects:p.effects,eyes:p.eyes.enabled,bg:p.background,mood:+s.mood.toFixed(2),tier:s.tier};
      window.postMessage({aiblob:'setStyle',value:'plasma'},'*'); window.postMessage(JSON.stringify({aiblob:{setMood:'angry',setPreset:'symbiote'}}),'*');
      window.postMessage({aiblob:{cmd:'setEffects',value:['lightning']}},'*');
      await new Promise(r=>setTimeout(r,1200)); const s2=A.getState(), p2=A.getPreset();
      o.postMessage={preset:s2.preset,mood:+s2.mood.toFixed(2),effects:p2.effects};
      A.setMood('auto'); o.auto=A.getState().auto; A.speak('stop'); A.setBackground('black'); return o; }""")
    print(json.dumps(r, indent=1)); print("errors:", errs); b.close()
