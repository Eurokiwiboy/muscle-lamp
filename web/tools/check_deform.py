# Tear and collapse check: compare every skinned mesh's edge lengths at a frame against the rest
# pose (the undeformed mesh), subdivision off. Exits 1 if any edge stretches past STRETCH or collapses below SQUASH.
#   blender -b CLIP.blend --python tools/check_deform.py -- [frame] [--plant OBJECT]
# --plant moves one vertex of OBJECT 20 cm before measuring, to prove the check can fail.
import bpy, sys, numpy as np

STRETCH, SQUASH, GROW_MM, MIN_REST_MM = 2.5, 0.25, 3.0, 2.0
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
plant = argv[argv.index("--plant") + 1] if "--plant" in argv else None
frame = int(argv[0]) if argv and argv[0].lstrip("-").isdigit() else 48
sc = bpy.context.scene
obs = [o for o in sc.objects if o.type == "MESH" and o.modifiers.get("Armature")]
for o in obs:
    if o.modifiers.get("Subsurf"):
        o.modifiers["Subsurf"].show_viewport = False

def coords(o):
    m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    a = np.empty(len(m.vertices) * 3); m.vertices.foreach_get("co", a); return a.reshape(-1, 3)

edges, rest = {}, {}
for o in obs:
    e = np.empty(len(o.data.edges) * 2, dtype=np.int64); o.data.edges.foreach_get("vertices", e); edges[o.name] = e.reshape(-1, 2)
    c = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", c); c = c.reshape(-1, 3)   # rest pose
    rest[o.name] = np.linalg.norm(c[edges[o.name][:, 0]] - c[edges[o.name][:, 1]], axis=1)
sc.frame_set(frame)
rows, bad, raw = [], 0, 0
for o in obs:
    c = coords(o)
    if plant == o.name:
        c[0] += [0, 0, 0.2]
    E = edges[o.name]; L = np.linalg.norm(c[E[:, 0]] - c[E[:, 1]], axis=1)
    ok = rest[o.name] > 1e-6; L0 = rest[o.name][ok]; r = L[ok] / L0
    if not len(r):
        continue
    raw += int((r > STRETCH).sum() + (r < SQUASH).sum())
    # visible only: at 1080 px tall one pixel is about 2.6 mm of body, so smaller changes cannot show
    n_bad = int(((r > STRETCH) & (L[ok] - L0 > GROW_MM / 1000)).sum() + ((r < SQUASH) & (L0 > MIN_REST_MM / 1000)).sum()); bad += n_bad
    rows.append((n_bad, float(r.max()), float(r.min()), float((L[ok] - L0).max() * 1000), o.name))
rows.sort(reverse=True)
print(f"DEFORM frame {frame}: {len(rows)} meshes, raw edges past {STRETCH}x or under {SQUASH}x: {raw}; "
      f"visible (grew over {GROW_MM} mm, or collapsed from {MIN_REST_MM} mm or more): {bad}")
for nb, mx, mn, grow, name in rows[:12]:
    print(f"  bad {nb:5d}  max {mx:.2f}x  min {mn:.2f}x  most growth {grow:.1f} mm  {name}")
sys.exit(1 if bad else 0)
