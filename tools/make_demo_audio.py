"""Demo soundtrack: TTS lines (calm) + a shouted angry section, 48 kHz mono + timeline JSON."""
import asyncio, json, os, subprocess, numpy as np, soundfile as sf
import edge_tts
SR = 48000; OUT = "demo"
VOICE = "en-US-AvaNeural"
SEG = [  # (preset, seconds, line, kind)
 ("chrome-mercury", 5.0, "Hey. I'm online, and I'm listening.", "calm"),
 ("plasma-core",    4.6, "I can run on pure energy,", "calm"),
 ("ink-bloom",      4.4, "drift like ink in water,", "calm"),
 ("lava-lamp",      4.4, "melt like a lava lamp,", "calm"),
 ("holo-prism",     4.4, "shimmer like a hologram,", "calm"),
 ("spirit-aura",    4.6, "or just glow, calm and quiet.", "calm"),
 ("symbiote",       3.4, "But if you keep pushing me,", "calm"),
 ("symbiote",       5.6, "I get ANGRY! Back off! Right now!", "shout"),
 ("symbiote",       3.6, "Okay. I'm calm again.", "calm"),
]
def tts(text, path, kind):
    kw = dict(rate="+12%", pitch="+8Hz", volume="+30%") if kind == "shout" else dict(rate="-2%")
    for i in range(3):
        try: asyncio.run(edge_tts.Communicate(text, VOICE, **kw).save(path)); return
        except Exception as e: print("retry", e)
    raise SystemExit("tts failed")
def load(mp3):
    wav = mp3.replace(".mp3", ".wav"); subprocess.run(["ffmpeg","-y","-loglevel","error","-i",mp3,"-ac","1","-ar",str(SR),wav], check=True)
    x, _ = sf.read(wav); return x.astype(np.float32)
os.makedirs(OUT, exist_ok=True)
total = sum(s[1] for s in SEG); mix = np.zeros(int(total * SR) + SR, np.float32)
t = 0.0; tl = []
for i, (pid, dur, line, kind) in enumerate(SEG):
    mp3 = f"{OUT}/line{i}.mp3"
    if not os.path.exists(mp3): tts(line, mp3, kind)
    x = load(mp3)
    x = x / (np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2)) + 1e-9) * 10 ** (-20 / 20)   # -20 dBFS active
    if kind == "shout":
        x = np.tanh(x * 6.0) * 0.55                       # hot + harsh
        n = len(x); tt = np.arange(n) / SR
        x += 0.10 * np.sin(2 * np.pi * 55 * tt) * np.minimum(1, tt * 4) * np.minimum(1, (n / SR - tt) * 4)   # menace rumble
    st = int((t + 0.35) * SR); mix[st:st + len(x)] += x[: len(mix) - st]
    tl.append(dict(preset=pid, start=t, end=t + dur, kind=kind, line=line, speech_end=t + 0.35 + len(x) / SR))
    t += dur
mix = mix[: int(total * SR)]
mix = mix / max(1e-6, np.abs(mix).max()) * 0.89
sf.write(f"{OUT}/demo_audio.wav", mix, SR)
json.dump(dict(total=total, segments=tl), open(f"{OUT}/timeline.json", "w"), indent=1)
for s in tl: print(f"{s['start']:5.1f}-{s['end']:5.1f} {s['preset']:15s} speech_end {s['speech_end']:.1f} {s['line']}")
