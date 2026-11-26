"""Build: inline shader + core + presets into AIBlob_v1.html (player) and index.html (gallery). Run: python3 build.py"""
import json, glob, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rd = lambda p: open(p, encoding="utf-8").read()
presets = sorted((json.load(open(f)) for f in glob.glob("presets/*.json")), key=lambda d: (d.get("order", 999), d["id"]))
pj = json.dumps(presets, separators=(",", ":"))
frag = rd("src/blob.frag.glsl"); core = rd("src/core.js")
assert "`" not in frag and "${" not in frag
for tpl, js, out in [("src/player.html", "src/player.js", "AIBlob_v1.html"), ("src/gallery.html", "src/gallery.js", "index.html")]:
    if not os.path.exists(tpl): continue
    html = rd(tpl).replace("{{FRAG}}", frag).replace("{{CORE}}", core).replace("{{PRESETS}}", pj).replace("{{PLAYER}}", rd(js)).replace("{{GALLERY}}", rd(js))
    open(out, "w", encoding="utf-8").write(html); print("wrote", out, len(html)//1024, "KB")
