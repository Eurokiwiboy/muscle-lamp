# Colour check on rendered clip frames: are the main muscles red, the helping muscles amber, and nothing else either?
# Renders exact role masks (tools/masks.py) with the clip's own camera, then reads the hue of the real render inside each.
#   blender -b CLIP.blend --python tools/check_colours.py -- FRAMES_DIR [--frames 0,31,63] [--plant-helpers-red]
# --plant-helpers-red recolours the helping muscles red and renders the frames itself, to prove the check fails.
# Also checks every muscle's role in the scene against muscles.js (via the parts saved in the scene). Exits 1 on any failure.
import bpy, sys, os, json, colorsys
import numpy as np

sys.dont_write_bytecode = True   # no __pycache__ in the page folder
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from masks import Masks

argv = sys.argv[sys.argv.index("--") + 1:]
src = argv[0]; plant = "--plant-helpers-red" in argv
sc = bpy.context.scene; N = sc.frame_end + 1
frames = [int(x) for x in argv[argv.index("--frames") + 1].split(",")] if "--frames" in argv else sorted({0, N // 4, N // 2, 3 * N // 4})
MIN_PX = 400                       # at least this many pixels of a class in some frame to call it visible
RED, AMBER = (-15, 15), (22, 52)   # hue windows in degrees; the page's --prim is about 3, --sec about 41
SAT, VAL = 0.45, 0.20

# ---- 1. roles in the scene against muscles.js ----
import subprocess
PAGE = os.path.dirname(HERE)
parts = json.loads(subprocess.run(["node", "-e", f"process.stdout.write(JSON.stringify(require('./muscles.js').EXERCISE_MUSCLES[{json.dumps(sc['clip_id'])}].parts))"],
                                  cwd=PAGE, capture_output=True, text=True, check=True).stdout)
labels = {m["blender"]: (m["label"], m["side"]) for m in json.load(open(os.path.join(os.path.dirname(HERE), "model", "muscles.json")))}
wrong = []
for o in sc.objects:
    if o.type == "MESH" and "role" in o.keys():
        lab, side = labels.get(o.name, (None, None))
        want = {"p": 2, "s": 1}.get(parts.get(f"{lab}|{side}") or parts.get(lab), 0) if lab else 0
        if int(o["role"]) != want:
            wrong.append(f"{o.name}: role {o['role']}, muscles.js says {want}")
named = {k.split("|")[0] for k in parts}; found = {labels[o.name][0] for o in sc.objects if o.name in labels}
missing = sorted(named - found)

# ---- 2. optional planted fault: helping muscles painted with the main red ----
if plant:
    nodes = bpy.data.materials["sq_Muscle"].node_tree.nodes
    for e_h, e_r in zip(nodes["role1"].color_ramp.elements, nodes["role2"].color_ramp.elements):
        e_h.position, e_h.color = e_r.position, e_r.color
    src = os.path.join(bpy.app.tempdir, "planted"); os.makedirs(src, exist_ok=True)
    sc.cycles.samples = 16
    for f in frames:
        sc.frame_set(f); sc.render.filepath = os.path.join(src, f"f_{f:04d}.png"); bpy.ops.render.render(write_still=True)

# ---- 3. hue inside each mask ----
def hsv(path):
    img = bpy.data.images.load(path, check_existing=False); w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]; bpy.data.images.remove(img)
    rgb = a[..., :3]; mx, mn = rgb.max(-1), rgb.min(-1); d = np.where(mx - mn > 1e-6, mx - mn, 1)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    hue = np.where(hue > 180, hue - 360, hue)
    return hue, np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0), mx, a[..., 3]

tot = {c: dict(n=0, red=0, amber=0) for c in (2, 1, 0)}
seen = {2: 0, 1: 0}
tmp = os.path.join(bpy.app.tempdir, "mask.png")
with Masks(sc) as mk:
    for f in frames:
        cls = mk.render(f, tmp)
        hue, sat, val, alpha = hsv(os.path.join(src, f"f_{f:04d}.png"))
        if hue.shape != cls.shape:
            sys.exit(f"frame {f}: render is {hue.shape[::-1]}, mask {cls.shape[::-1]}: not the same camera or size")
        good = (sat >= SAT) & (val >= VAL) & (alpha > 0.99)
        isred = good & (hue >= RED[0]) & (hue <= RED[1]); isamber = good & (hue >= AMBER[0]) & (hue <= AMBER[1])
        row = []
        for c in (2, 1, 0):
            m = cls == c; n = int(m.sum()); tot[c]["n"] += n; tot[c]["red"] += int((isred & m).sum()); tot[c]["amber"] += int((isamber & m).sum())
            if c in seen:
                seen[c] = max(seen[c], n)
            row.append(f"{'main' if c == 2 else 'help' if c == 1 else 'other'} {n:6d}px red {(isred & m).sum() / max(n, 1):.2f} amber {(isamber & m).sum() / max(n, 1):.2f}")
        print(f"frame {f:4d}: " + " | ".join(row))
has_help = any(v == "s" for v in parts.values())
share = {c: (tot[c]["red"] / max(tot[c]["n"], 1), tot[c]["amber"] / max(tot[c]["n"], 1)) for c in tot}
fail = []
if wrong: fail.append(f"{len(wrong)} muscles have the wrong role, e.g. {wrong[:3]}")
if missing: fail.append(f"muscles.js names muscles the scene does not have: {missing}")
if seen[2] < MIN_PX: fail.append(f"main muscles barely visible ({seen[2]} px at best)")
elif share[2][0] < 0.5: fail.append(f"main muscles are red on only {share[2][0]:.0%} of their pixels (need 50%)")
if has_help and seen[1] >= MIN_PX and share[1][1] < 0.5: fail.append(f"helping muscles are amber on only {share[1][1]:.0%} of their pixels (need 50%)")
if share[0][0] > 0.05 or share[0][1] > 0.05: fail.append(f"other muscles look red {share[0][0]:.0%} / amber {share[0][1]:.0%} (limit 5% each)")
note = "" if not has_help else (" (helping muscles not visible from this camera)" if seen[1] < MIN_PX else "")
print(f"COLOURS main red {share[2][0]:.0%} amber {share[2][1]:.0%} | helping red {share[1][0]:.0%} amber {share[1][1]:.0%}{note} | "
      f"other red {share[0][0]:.0%} amber {share[0][1]:.0%} | roles checked against muscles.js: {len(wrong)} wrong")
print("FAIL: " + "; ".join(fail) if fail else "PASS")
sys.exit(1 if fail else 0)
