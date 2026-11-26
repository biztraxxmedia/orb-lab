# AIBlob preset prompt template

Copy everything between the lines into Claude (or any coding AI), fill in the blanks, and send. You get back one JSON preset. Save it as `presets/<id>.json` and run `python3 build.py`, or just drag the .json onto the open `AIBlob_v1.html` to try it.

---
You are designing a preset for **AIBlob**, an audio-reactive 3D liquid voice orb (raymarched WebGL2). Please return **only one JSON object** that follows the schema below. Use only fields from the schema. Colours are hex strings.

**My blob:**
- Name: ______
- Shape: ______ (e.g. one smooth drop / gooey with merging bubbles / lava-lamp blobs drifting apart / spiky crystal)
- Material / style: ______ (one of: chrome = liquid metal, plasma = energy with electric veins, ink = glass drop with swirling ink, lava = waxy glowing lava lamp, holo = iridescent thin-film hologram, spirit = ethereal soft glow, custom = write new shader code)
- Colors: ______ (main, second, highlight, the colour it turns when angry, eye colour)
- Eyes: ______ (none / friendly eyes / big angry eyes)
- Effects: ______ (any of: particles, rings, lightning, mist, halo, sparkles)
- Mood behaviour: ______ (e.g. "calm and glossy, only spikes when shouting" / "always a bit spiky, whips tendrils fast" / "never goes red, grows ice spikes instead")
- Background: ______ (black / gradient / transparent)
- Anything else: ______

**Rules**
1. `style` must be one of `chrome, plasma, ink, lava, holo, spirit, custom`.
2. Mood values run 0..1: calm 0, thinking 0.14, speaking 0.32, excited 0.62, angry 1. Spikes appear from `mood.spikeStart` and tendrils from `mood.tendrilStart`. `mood.tint` 0 keeps the palette when angry, and 1 darkens it fully toward `colors.anger`.
3. To keep a blob from ever spiking, set `shape.spikes: 0` and `shape.tendrils: 0`.
4. Only when style is `custom` (or extra geometry is wanted), add `"shader": {"shade": "...", "sdf": "..."}` with GLSL ES 3.00 **function bodies** (no function signature):
   - `shade` is the body of `vec3 shadeCustom(ShadeIn s)` and must `return` a linear HDR `vec3`. Available: `s.p` (world hit pos), `s.q` (object-space pos, rotates with the blob), `s.n` (normal), `s.rd` (ray dir), `s.r` (reflection dir), `s.ndv` (facing 0..1), `s.fr` (fresnel), `s.ao`, `s.thick`; uniforms `uC0 uC1 uC2` (primary/secondary/accent, linear), `uCA` (anger colour), `uVoice uBass uTrans` (0..1 audio), `uMood` (0..1), `uPhase` (animation time), `uTime`; helpers `noise(vec3)` (-1..1), `fbm(vec3)`, `hash13(vec3)`, `env(vec3 dir)` (studio reflection), `pal3(float)` (palette gradient), `gR` (body radius). Mood tinting and eyes are applied after your colour automatically.
   - `sdf` is the body of `float extraSDF(vec3 p)`, where `p` is object space and the blob radius is `gR`. Return a distance (use `1e9` for nothing). It is unioned with the body. Keep it cheap, because it runs every raymarch step.
   - JSON-escape the GLSL (newlines as `\n`, no backticks).
5. Keep numbers in the ranges given in the schema.

**Schema (aiblob-preset/1)**
```
id            string, lowercase-dashes (file name)
name, category ("liquid"|"energy"|"holographic"|"spirit"|"assistant"|"angry"|...), description
style         chrome | plasma | ink | lava | holo | spirit | custom
colors        { primary, secondary, accent, anger, eyes }   hex
shape         { radius .6-1.1 (.9), blobiness .1-.8 (.45), wobble 0-1.5 (.5), ripple 0-2 (1), pulse 0-2 (1),
                satellites 0-4 (3), spread .5-1.3 (.72), satSize .2-.5 (.36),
                spikes 0-24 (20), spikeLength .3-1.4 (.9), spikeWidth .1-.35 (.2), tendrils 0-6 (4), speed .3-2 (1) }
eyes          { enabled bool, size .6-1.5 (1), spacing .7-1.4 (1) }
effects       [ "particles" | "rings" | "lightning" | "mist" | "halo" | "sparkles" ]
fxIntensity   0-2 (1)      glow 0-2 (1)      exposure .5-2 (1)      scanlines bool      background black|gradient|transparent
mood          { default calm|thinking|speaking|excited|angry, auto bool (true), spikeBias 0-.3 (0), spikeStart .2-.9 (.5),
                tendrilStart .3-1 (.72), tint 0-1 (1), jitter 0-2 (1), attack s (.5), release s (1.6), sensitivity .3-3 (1) }
shader        null | { shade: "GLSL body", sdf: "GLSL body" }
```
(The full JSON Schema is in `PRESET_SCHEMA.json`.)
---

## Worked example 1: preset only

**Filled in:** Name: Hornet · Shape: one tight glossy drop · Style: chrome · Colors: yellow, black, white highlight, angry orange, eyes white · Eyes: big angry eyes · Effects: lightning, sparkles · Mood: buzzes a little even when calm, and goes very spiky with short sharp spikes when loud · Background: black

**Output:**
```json
{
  "schema": "aiblob-preset/1",
  "id": "hornet",
  "name": "Hornet",
  "category": "angry",
  "description": "Glossy yellow-black liquid metal that bristles when loud.",
  "style": "chrome",
  "colors": {"primary": "#ffd21a", "secondary": "#1a1a1a", "accent": "#ffffff", "anger": "#ff6a00", "eyes": "#ffffff"},
  "shape": {"radius": 0.85, "blobiness": 0.35, "wobble": 0.4, "ripple": 1.2, "satellites": 1,
            "spikes": 24, "spikeLength": 0.6, "spikeWidth": 0.14, "tendrils": 0, "speed": 1.3},
  "eyes": {"enabled": true, "size": 1.2, "spacing": 1.0},
  "effects": ["lightning", "sparkles"],
  "fxIntensity": 0.8,
  "background": "black",
  "mood": {"default": "speaking", "auto": true, "spikeBias": 0.06, "spikeStart": 0.4, "tint": 0.5, "jitter": 1.6, "attack": 0.3, "release": 1.2}
}
```

## Worked example 2: custom shader + extra geometry

**Filled in:** Name: Galaxy · Shape: smooth orb with a thin ring around it like Saturn · Style: custom, a galaxy band of stars inside that brightens when it talks · Colors: deep violet, cyan, white, red, white · Eyes: none · Effects: particles, halo · Mood: calm, only spikes when really shouting, keeps its colours · Background: black

**Output:**
```json
{
  "schema": "aiblob-preset/1",
  "id": "galaxy",
  "name": "Galaxy",
  "category": "spirit",
  "description": "A pocket galaxy with a Saturn ring; the star band flares with speech.",
  "style": "custom",
  "colors": {"primary": "#5b2bff", "secondary": "#22d3ff", "accent": "#ffffff", "anger": "#ff2a4a", "eyes": "#ffffff"},
  "shape": {"satellites": 1, "wobble": 0.35, "spikes": 16, "spikeLength": 0.7, "tendrils": 0},
  "eyes": {"enabled": false},
  "effects": ["particles", "halo"],
  "mood": {"default": "calm", "auto": true, "spikeStart": 0.75, "tint": 0.3},
  "shader": {
    "shade": "vec3 q = normalize(s.q);\nfloat sw = fbm(s.q*1.8 + vec3(0., uPhase*.3, 0.));\nfloat band = 1. - smoothstep(0., .35, abs(q.y + .25*sw));\nvec3 stars = vec3(pow(hash13(floor(s.q*60.)), 40.)) * 3.;\nvec3 col = mix(uC0, uC1, .5 + .5*sw) * band * (.6 + 1.4*uVoice) + stars * (.4 + uTrans);\ncol += env(s.r) * s.fr * .6 + uC2 * pow(1. - s.ndv, 3.) * 1.2;\nreturn col;",
    "sdf": "vec2 t = vec2(length(p.xz) - gR*1.55, p.y);\nreturn length(t) - .018;"
  }
}
```
Both examples are tested. They're included as `examples/hornet.json` and `examples/galaxy.json`, so drag either onto the player to see it.
