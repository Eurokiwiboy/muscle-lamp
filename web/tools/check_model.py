"""Check the exported muscle model against its index and the guide's exercise list,
and that every element app.js looks up by id exists in index.html.
Run: python3 -I tools/check_model.py [model_dir] [page_dir]     exits 1 on any failure.
"""
import json
import os
import subprocess
import re
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
model = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "model"
page = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE
NOT_MUSCLE = ["bursa", "fascia", "tendon", "sheath", "ligament", "retinaculum", "aponeurosis", "septum"]
ALLOWED = {"Tensor fasciae latae"}
problems = []

raw = (model / "muscles.glb").read_bytes()
magic, _, total = struct.unpack("<4sII", raw[:12])
assert magic == b"glTF" and total == len(raw), "not a complete GLB file"
size, kind = struct.unpack("<I4s", raw[12:20])
gltf = json.loads(raw[20:20 + size])
mesh_nodes = [n["name"] for n in gltf["nodes"] if "mesh" in n]
verts = sum(gltf["accessors"][p["attributes"]["POSITION"]]["count"] for m in gltf["meshes"] for p in m["primitives"])

index = json.loads((model / "muscles.json").read_text())
names = [m["node"] for m in index]
if sorted(names) != sorted(mesh_nodes):
    problems.append(f"index has {len(names)} parts, model has {len(mesh_nodes)}; they differ")
if len(set(names)) != len(names):
    problems.append("duplicate part names in the index")
for m in index:
    if m["label"] not in ALLOWED and any(k in m["label"].lower() for k in NOT_MUSCLE):
        problems.append("not a muscle: " + m["label"])

# every muscle muscles.js names (the legend, the tap model and the clips all colour by it) must be in the model
import subprocess
plans = json.loads(subprocess.run(["node", "-e", "const M=require('./muscles.js').EXERCISE_MUSCLES;"
                                   "process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(M).map(([k,v])=>[k,v.parts]))))"],
                                  cwd=HERE, capture_output=True, text=True, check=True).stdout)
have = {(m["label"], m["side"]) for m in index} | {(m["label"], None) for m in index}
used = set()
for ex, parts in plans.items():
    if not any(r == "p" for r in parts.values()):
        problems.append(f"{ex}: no main muscle")
    for key in parts:
        label, _, side = key.partition("|"); used.add(label)
        if (label, side or None) not in have:
            problems.append(f"{ex}: muscles.js names '{key}', which the model does not have")

ids = set(re.findall(r'id="([^"]+)"', (page / "index.html").read_text()))
app = (page / "app.js").read_text()
looked_up = set(re.findall(r"\$\('([A-Za-z]\w*)'\)", app))
for arr in re.findall(r"of \[([^\]]*)\]\) \$\(id\)", app):  # for (const id of ['a', 'b']) $(id)
    looked_up.update(re.findall(r"'([A-Za-z]\w*)'", arr))
for name in sorted(looked_up - ids):
    problems.append(f"app.js looks up #{name}, which index.html does not have")

stated = re.search(r"MODEL_MB = ([\d.]+)", (page / "muscle3d.js").read_text())
mb = f"{len(raw) / 1e6:.1f}"
if not stated or stated.group(1) != mb:
    problems.append(f"muscle3d.js MODEL_MB says {stated and stated.group(1)} but the model is {mb} MB (the loading caption shows it)")
for said in re.findall(r"model is ([\d.]+) MB", (page / "index.html").read_text()):
    if said != mb:
        problems.append(f"index.html says the model is {said} MB but it is {mb} MB")
played = re.findall(r"(\w+): '(clips/[\w-]+)'", app)
demo_ids = subprocess.run(["node", "-e", "process.stdout.write(require('./poses.js').DEMOS.map(d => d.id).join(' '))"],
                          cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))), capture_output=True, text=True, check=True).stdout.split()
for d in sorted(set(demo_ids) - {k for k, _ in played}):
    problems.append(f"poses.js has demo {d} but app.js CLIPS has no clip for it")
for clip in [c for _, c in played]:  # CLIPS in app.js: every theme's video and poster must be there
    for f in (f"{clip}-{t}{ext}" for t in ("dark", "light") for ext in (".mp4", "-poster.jpg")):
        if not (page / f).is_file():
            problems.append(f"app.js plays {clip} but {f} is missing; run tools/encode_clip.py")
prims = [pr for m in gltf["meshes"] for pr in m["primitives"]]
if any("_TENDON" not in pr["attributes"] for pr in prims):
    problems.append("some model parts lack the _TENDON attribute; re-run tools/export_muscles.py (the tissue shader whitens tendon by it)")

print(f"model {len(raw) / 1e6:.1f} MB, {len(mesh_nodes)} parts, {verts:,} vertices; muscles.js names {len(used)} muscles across {len(plans)} exercises")
for p in problems:
    print("FAIL", p)
sys.exit(1 if problems else 0)
