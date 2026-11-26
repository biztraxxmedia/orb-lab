"""Offline deterministic render of the demo: audio features in Python (mimics WebAudio AnalyserNode),
frames from AIBlob_v1.html?render=1 in headless Chrome, piped to ffmpeg. usage: render_demo.py [--dry] [--fps 30] [--w 1920 --h 1080] [--start s --end s]"""
import json, sys, os, time, base64, subprocess, argparse, numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__)); from shot import browser
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument("--dry", action="store_true"); ap.add_argument("--fps", type=int, default=30)
ap.add_argument("--w", type=int, default=1920); ap.add_argument("--h", type=int, default=1080); ap.add_argument("--out", default="AIBlob_demo.mp4")
ap.add_argument("--start", type=float, default=0); ap.add_argument("--end", type=float, default=1e9); ap.add_argument("--tier", default="high")
a = ap.parse_args()
x, SR = sf.read("demo/audio_master.wav" if os.path.exists("demo/audio_master.wav") else "demo/demo_audio.wav"); x = x.astype(np.float64)
if x.ndim > 1: x = x.mean(1)
TL = json.load(open("demo/timeline.json")); total = TL["total"]; N = 2048; win = np.blackman(N)
freqs = np.fft.rfftfreq(N, 1 / SR)
def band(P, lo, hi):
    m = (freqs >= lo) & (freqs <= hi); return 10 * np.log10(P[m].sum() + 1e-12)
def raw_at(t):
    e = int(t * SR); s = e - N
    seg = x[max(0, s):e]; seg = np.pad(seg, (N - len(seg), 0))
    X = np.fft.rfft(seg * win) / N; P = np.abs(X) ** 2
    return dict(rmsDb=float(10 * np.log10(np.mean(seg ** 2) + 1e-12)), voiceDb=float(band(P, 200, 4000)), bassDb=float(band(P, 30, 160)), highDb=float(band(P, 4000, 11000)))
def seg_at(t):
    for s in TL["segments"]:
        if s["start"] <= t < s["end"]: return s
    return TL["segments"][-1]
def mood_at(t, s):
    i = TL["segments"].index(s)
    if s["kind"] == "shout": return "auto"
    if i == len(TL["segments"]) - 1: return 0.0
    if s["preset"] == "symbiote" and TL["segments"][i + 1]["kind"] == "shout":   # build-up
        return 0.3 + 0.35 * (t - s["start"]) / (s["end"] - s["start"])
    return "auto"
def expo_at(t):
    e = 1.0
    for s in TL["segments"][1:]:
        prev = TL["segments"][TL["segments"].index(s) - 1]
        if prev["preset"] != s["preset"]: e = min(e, min(1, abs(t - s["start"]) / 0.22) ** 0.7)
    return e * min(1, t / 0.5) * min(1, (total - t) / 0.6)
fps = a.fps; nf = int(total * fps)
with sync_playwright() as p:
    b = browser(p); pg = b.new_page(viewport={"width": a.w, "height": a.h})
    errs = []; pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") else None); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"file:///workspace/ai-blob/AIBlob_v1.html?render=1&w={a.w}&h={a.h}&quality={a.tier}")
    FD = "demo/frames"; os.makedirs(FD, exist_ok=True)
    cur = None; log = []; t0 = time.time()
    for k in range(nf):
        t = k / fps; s = seg_at(t); fp = f"{FD}/f{k:05d}.jpg"; draw = (a.start <= t < a.end) and not a.dry and not os.path.exists(fp)
        o = dict(dt=1 / fps, raw=raw_at(t), mood=mood_at(t, s), exposure=expo_at(t), draw=draw, sync=draw, tier=a.tier)
        if s["preset"] != cur: o["preset"] = s["preset"]; cur = s["preset"]
        if k == 0 or o.get("preset"): pg.evaluate("AIBlob.setMood('auto')")
        m = pg.evaluate("o=>{const m=AIBlob.renderFrame(o); const st=AIBlob.getState(); return [m,st.voice,st.autoMood,st.gate,st.loud,st.harsh,st.shortDb,st.longDb]}", o)
        log.append([round(t, 3)] + [round(v, 3) if v is not None else None for v in m])
        if draw:
            d = pg.evaluate("()=>document.getElementById('c').toDataURL('image/jpeg',0.94)")
            open(fp + ".tmp", "wb").write(base64.b64decode(d.split(",", 1)[1])); os.replace(fp + ".tmp", fp)
            if k % 30 == 0: print(f"frame {k}/{nf} t={t:.1f} mood={m[0]:.2f} {(time.time()-t0)/(k+1):.2f}s/f", flush=True)
    json.dump(log, open("demo/feature_log.json", "w")); print("errors:", errs)
    b.close()
if not a.dry and all(os.path.exists(f"demo/frames/f{k:05d}.jpg") for k in range(nf)):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i", "demo/frames/f%05d.jpg", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "demo/video_only.mp4"], check=True)
    tl = TL["segments"]; names = {"chrome-mercury": "Chrome Mercury", "plasma-core": "Plasma Core", "ink-bloom": "Ink Bloom", "lava-lamp": "Lava Lamp", "holo-prism": "Holo Prism", "spirit-aura": "Spirit Aura", "symbiote": "Symbiote"}
    dt = []; seen = set()
    for s in tl:
        if s["preset"] in seen: continue
        seen.add(s["preset"]); end = max(x["end"] for x in tl if x["preset"] == s["preset"])
        label = names[s["preset"]] + ("  ·  calm → angry" if s["preset"] == "symbiote" else "")
        dt.append(f"drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='{label}':x=64:y=h-96:fontsize=34:fontcolor=white@0.78:enable='between(t,{s['start']+0.3:.2f},{end-0.25:.2f})'")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "demo/video_only.mp4", "-i", "demo/demo_audio.wav", "-vf", ",".join(dt),
                    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", a.out], check=True)
    print("wrote", a.out)
