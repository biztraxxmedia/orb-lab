"""Writes presets/*.json (source of truth). Edit here or edit the JSON files directly."""
import json, os
P = []
def add(id, name, category, style, colors, desc, shape=None, eyes=None, effects=None, mood=None, **kw):
    d = dict(schema="aiblob-preset/1", id=id, name=name, category=category, style=style, description=desc,
             colors=dict(zip(["primary","secondary","accent","anger","eyes"], colors)))
    if shape: d["shape"] = shape
    d["eyes"] = eyes or {"enabled": False}
    d["effects"] = effects if effects is not None else ["halo"]
    if mood: d["mood"] = mood
    d.update(kw); P.append(d)

add("chrome-mercury","Chrome Mercury","liquid","chrome",["#d6dde8","#7fb2ff","#ffffff","#ff2236","#ffffff"],
    "Polished liquid metal with studio reflections.", shape={"satellites":3,"blobiness":.5}, effects=["halo"])
add("liquid-gold","Liquid Gold","liquid","chrome",["#ffc35a","#ff8a2e","#fff1c9","#ff2a12","#fff6d8"],
    "Molten 24k gold, warm rim light and sparkles.", shape={"satellites":3,"wobble":.7}, effects=["sparkles","halo"], glow=.8)
add("ink-bloom","Ink Bloom","liquid","ink",["#2a3dff","#ff2fa4","#03040c","#ff1530","#ffffff"],
    "Glass drop with blue and magenta ink swirling inside.", shape={"satellites":2,"blobiness":.55}, effects=["mist"])
add("abyss-ink","Abyss","liquid","ink",["#00e5c7","#0b4bd1","#000207","#ff1e3c","#bffff4"],
    "Deep-sea teal ink in black water with drifting motes.", effects=["mist","particles"], fxIntensity=.8)
add("lava-lamp","Lava Lamp","liquid","lava",["#ff4d1a","#ffb02e","#ff2d6a","#ff0f1f","#fff0d0"],
    "Waxy glowing blobs that split and merge.", shape={"satellites":4,"spread":1.15,"satSize":.45,"blobiness":.6,"wobble":.8,"speed":.7}, effects=[], background="gradient")
add("plasma-core","Plasma Core","energy","plasma",["#3ccaff","#b45cff","#ffffff","#ff2848","#ffffff"],
    "Contained energy with electric veins and orbiting rings.", effects=["halo","rings","particles"], glow=1.2)
add("solar-flare","Solar Flare","energy","plasma",["#ff9a1f","#ffd23f","#fff6e0","#ff1a00","#fff6e0"],
    "A tiny sun: hot core, flare veins, sparks.", shape={"wobble":.9,"ripple":1.2}, effects=["halo","sparkles","lightning"], fxIntensity=.8, glow=1.3)
add("holo-prism","Holo Prism","holographic","holo",["#7df9ff","#ff7dfa","#fff27d","#ff2a4a","#ffffff"],
    "Thin-film iridescent soap-bubble chrome.", effects=["rings","sparkles"], fxIntensity=.7)
add("neon-hologram","Neon Hologram","holographic","holo",["#25ffd2","#2a7bff","#b6fff0","#ff2850","#c8fff4"],
    "Sci-fi projection with scanlines and a friendly face.", eyes={"enabled":True,"size":1,"spacing":1}, effects=["rings","halo"], scanlines=True)
add("spirit-aura","Spirit Aura","spirit","spirit",["#9fe8ff","#c7a6ff","#ffffff","#ff3a5a","#ffffff"],
    "Ethereal soft-glow presence with floating light motes.", shape={"wobble":.8,"satellites":2}, effects=["halo","particles","sparkles"], glow=1.3)
add("guardian","Guardian","spirit","spirit",["#ffe3a0","#ffbf5e","#fffaf0","#ff3b2a","#fff8e8"],
    "Warm golden guardian spirit with kind eyes.", eyes={"enabled":True,"size":1.05,"spacing":1}, effects=["halo","particles"], glow=1.2)
add("sanctuary","Sanctuary","spirit","spirit",["#5dffa8","#2fd7ff","#e8fff4","#ff3355","#e8fff4"],
    "Emerald mist spirit, calm and grounded.", effects=["mist","halo","sparkles"], fxIntensity=.9)
add("buddy","Buddy","assistant","chrome",["#9fc2ff","#58e1ff","#ffffff","#ff2c44","#e9fbff"],
    "Friendly assistant blob with eyes; Siri-style sheen.", eyes={"enabled":True,"size":1,"spacing":1}, effects=["halo","particles"], fxIntensity=.6)
add("symbiote","Symbiote","angry","chrome",["#0b0b12","#4a4a66","#ffffff","#ff1030","#ffffff"],
    "Black glossy goo; spikes and tendrils whip out when it gets loud.",
    shape={"spikes":22,"spikeLength":1.0,"spikeWidth":.22,"tendrils":5,"wobble":.9,"ripple":1.3},
    eyes={"enabled":True,"size":1.15,"spacing":1.05}, effects=["lightning"],
    mood={"default":"speaking","auto":True,"spikeBias":.08,"spikeStart":.4,"tendrilStart":.6,"tint":1,"jitter":1.2})
add("blood-bender","Blood Bender","angry","chrome",["#7a0010","#ff1e3c","#ffd0d6","#ff0018","#ffe0e0"],
    "Glossy crimson liquid pulled into whipping tendrils.",
    shape={"spikes":14,"spikeLength":.8,"tendrils":6,"satellites":3,"blobiness":.6,"wobble":.8},
    effects=["mist","halo"], mood={"default":"calm","auto":True,"spikeStart":.55,"tendrilStart":.45,"tint":.6,"jitter":.8})
add("storm-core","Storm Core","angry","plasma",["#6b5cff","#3ee8ff","#ffffff","#ff2a6a","#ffffff"],
    "Electric storm; lightning arcs and ice spikes when agitated.",
    shape={"spikes":24,"spikeLength":1.1,"spikeWidth":.16,"tendrils":0}, effects=["lightning","rings","halo"],
    mood={"default":"calm","auto":True,"spikeStart":.45,"tint":.8,"jitter":1.3}, glow=1.2)
add("frost-shard","Frost Shard","angry","holo",["#bfefff","#7fb7ff","#ffffff","#5ad1ff","#ffffff"],
    "Ice crystal; anger grows icicle spikes instead of going red.",
    shape={"spikes":24,"spikeLength":1.0,"spikeWidth":.15,"tendrils":0,"wobble":.4}, effects=["sparkles","halo"],
    mood={"default":"calm","auto":True,"spikeStart":.4,"tint":.35,"jitter":.6})

os.makedirs("presets", exist_ok=True)
for f in os.listdir("presets"):
    if f.endswith(".json"): os.remove(os.path.join("presets", f))
for i, d in enumerate(P):
    d["order"] = i
    json.dump(d, open(f"presets/{d['id']}.json","w"), indent=2)
print(len(P), "presets")
