# Orb Lab: AIBlob audio-reactive voice orb

**Live gallery:** https://biztraxxmedia.github.io/orb-lab/ · **Player:** https://biztraxxmedia.github.io/orb-lab/AIBlob_v1.html · **Demo video:** [AIBlob_demo.mp4](AIBlob_demo.mp4)

![All presets, calm and angry](qa/contact_sheet.jpg)

A liquid, Siri-style orb for local AI voice agents. It's one offline HTML file (raw WebGL2 + GLSL, no libraries and no internet), with a raymarched 3D metaball body, real lighting (fresnel, studio reflections, specular, subsurface glow, bloom-style halo), 6 styles, a mood system that turns calm liquid into symbiote spikes and whipping tendrils, and an agent API.

| File | What it is |
|---|---|
| `AIBlob_v1.html` | **The player.** Open it in any browser. Full-screen blob, control panel, mic/file input, recording, agent API. |
| `index.html` | **Gallery.** Scroll through all presets with live previews. Tap one to open it in the player. (GitHub Pages home.) |
| `presets/*.json` | One file per blob. New blob = new preset. |
| `PRESET_SCHEMA.json` | Every preset field, with ranges. |
| `PROMPT_TEMPLATE.md` | Fill-in-the-blanks prompt for Claude or another coding AI, which returns a new preset. |
| `src/` | Source: `blob.frag.glsl` (shader), `core.js` (renderer, sim, audio), `player.*`, `gallery.*`. |
| `build.py` | Inlines `src/` and `presets/` into the two HTML files. Run `python3 build.py` after any edit. |
| `tools/` | QA and demo scripts (headless screenshots, contact sheet, demo video render). |
| `v1/` | Frozen copy of v1 before later edits. |

## Use it
* Double-click `AIBlob_v1.html` (Chrome, Edge, Safari or Firefox). The mic needs `https://` or `localhost`, so for the mic serve the folder with `python -m http.server 8790` and open `http://localhost:8790/AIBlob_v1.html`. File, demo and agent input also work straight from disk.
* URL options: `?preset=symbiote&mood=angry&style=holo&bg=transparent&quality=high&clean=1&sens=1.3&ws=ws://localhost:8791&audio=song.mp3`
* **Inputs:** 🎙 Mic, File… (or drag-drop an audio/video file), Demo talk / Demo shout (a built-in synth voice), Speak (procedural talking with no audio), or the API.
* **Clean mode** (`C`) hides all UI for OBS or screen capture. Double-tap or `Esc` brings it back. **Record** (`R`) saves a .webm with the audio (.mp4 on Safari).
* **Transparent background:** `bg=transparent`, for an OBS browser source over your own scene.
* **Quality:** `auto` measures fps and steps between low, medium and high. `ultra` renders at full DPR with more raymarch steps.

### Keys
`1-7` style · `Shift+1..5` calm/thinking/speaking/excited/angry · `A` auto-mood · `↑/↓` mood ±0.1 · `←/→` preset · `M` mic · `T` demo talk · `Y` demo shout · `O` open file · `Space` speak / pause file · `E` eyes · `Q` quality · `H` hide panel · `C` clean · `F` fullscreen · `R` record · `G` gallery

On iPad, tap to show the panel. It hides itself after 3.5 s.

## Mood system
`mood` runs from 0 to 1: calm 0, thinking 0.14 (adds a slow scanning light), speaking 0.32, excited 0.62, angry 1. Moods blend smoothly (`mood.attack` and `mood.release` seconds). From `spikeStart` (default 0.5) the surface grows sharp icicle or symbiote spikes that thrust with the voice. From `tendrilStart` (0.72) whipping blood-bending tendrils come out. Motion speeds up, the blob jitters, and the palette darkens toward `colors.anger`, with red rims, tips and veins.

**Auto mood** (default on) reads the audio. Gated speech sits around 0.3. Sustained loud speech, judged against that voice's own running baseline, plus harsh high-frequency energy (shouting, distortion) pushes it toward 1. Choosing a mood by hand (button, key or API) turns auto off. `setMood('auto')` turns it back on.

## Audio analysis
WebAudio `AnalyserNode` (2048 FFT, no smoothing). It reads the voice band (200-4000 Hz), bass (30-160 Hz) and highs (4-11 kHz). Each band has fast-attack, smooth-release followers (voice 20/110 ms, bass 15/120 ms, transient 10/80 ms). Adaptive gain uses a decaying per-band peak, with a 28 dB window under the peak. A noise gate sits at -60 to -44 dBFS. Onsets come from the positive slope of the voice band, with a 130 ms refractory. Voice morphs and ripples the surface, bass pulses the body, and each onset sends a ripple ring plus a droplet that flies out and gets pulled back in.

## Agent / TTS hook
```js
AIBlob.setMood('angry')          // or 0..1, or 'auto'
AIBlob.setStyle('holo')          // chrome plasma ink lava holo spirit custom
AIBlob.setPreset('symbiote')     // id, or a full preset object
AIBlob.setLevel(0.7)             // feed TTS amplitude 0..1 every frame (~60 Hz); falls back after 350 ms
AIBlob.speak('start')            // procedural talking when you have no amplitude; speak('stop')
AIBlob.setColors({primary:'#00ffcc', secondary:'#0044ff', accent:'#fff', anger:'#ff0030', eyes:'#fff'})
AIBlob.setEffects(['particles','rings','lightning','mist','halo','sparkles'])
AIBlob.setEyes(true); AIBlob.setQuality('auto'); AIBlob.setBackground('transparent'); AIBlob.setClean(true)
AIBlob.record(true) / record(false); AIBlob.getState(); AIBlob.getPreset()
```
**From another page or app (iframe):**
```js
iframe.contentWindow.postMessage({aiblob:{setMood:'thinking', setLevel:0.4}}, '*');
iframe.contentWindow.postMessage({aiblob:'setStyle', value:'plasma'}, '*');
```
**From a local Python agent (no browser code needed):** open `AIBlob_v1.html?ws=ws://localhost:8791` and push the same JSON over a WebSocket. The page reconnects every 3 s.
```python
# pip install websockets   — tiny bridge: your agent calls send({...})
import asyncio, json, websockets
clients = set()
async def handler(ws):
    clients.add(ws)
    try: await ws.wait_closed()
    finally: clients.discard(ws)
async def send(msg): websockets.broadcast(clients, json.dumps({"aiblob": msg}))
async def main():
    async with websockets.serve(handler, "localhost", 8791):
        await asyncio.sleep(2)
        await send({"setMood": "speaking", "speak": "start"})
        for a in [0.2, 0.8, 0.5, 0.9, 0.1]:          # e.g. RMS of each TTS audio chunk
            await send({"setLevel": a}); await asyncio.sleep(0.05)
        await send({"setMood": "angry"}); await asyncio.sleep(3)
        await send({"setMood": "calm", "speak": "stop"}); await asyncio.Future()
asyncio.run(main())
```
The simplest TTS hookup is to play your TTS audio through a virtual cable (VB-Cable or VoiceMeeter) and pick it as the mic. Auto-mood then works with no code.

## Presets and new blobs
Each preset is a small JSON file (see `PRESET_SCHEMA.json`). To make a new one, copy a file in `presets/`, change it, then run `python3 build.py` (or drag the .json onto the open player to try it straight away). **Export preset** in the panel saves whatever you've tweaked. For a whole new look, fill in `PROMPT_TEMPLATE.md` and paste it into Claude. Custom GLSL goes into the documented `shadeCustom` and `extraSDF` hooks (`style: "custom"`).

Included (17): Chrome Mercury, Liquid Gold, Ink Bloom, Abyss, Lava Lamp, Plasma Core, Solar Flare, Holo Prism, Neon Hologram, Spirit Aura, Guardian, Sanctuary, Buddy, Symbiote, Blood Bender, Storm Core, Frost Shard.

## Performance
Smooth at 60 fps on a decent desktop GPU at `high`, and `ultra` is fine on a 32 GB-VRAM card. Spikes and tendrils are the heaviest part. `auto` quality drops resolution and steps on weaker devices (iPad, laptops). The gallery draws every visible preview with a single WebGL context, so it stays light.

## Dev / QA
```
python3 build.py                          # rebuild HTML
python3 tools/sheet.py qa 1440 900        # every preset calm+angry + contact sheet (headless Chrome)
python3 tools/make_demo_audio.py && python3 tools/render_demo.py   # AIBlob_demo.mp4
```

## GitHub Pages
Served by GitHub Pages from `main`, root. `index.html` is the gallery.
