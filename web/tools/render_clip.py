# Render frames of a clip scene on the Mac GPU. A frame that repeats an earlier pose (the scene's "dup" list,
# written by build_clip.py) is copied from that frame instead of rendered again.
#   blender -b CLIP.blend --python tools/render_clip.py -- --out DIR [--frames all | 0:89 | 48 | 0,22,45,67]
#           [--cam cam_main] [--samples 128] [--pct 100] [--name f_]
import bpy, sys, os, time, argparse, shutil

p = argparse.ArgumentParser()
p.add_argument("--out", required=True); p.add_argument("--frames", default="all"); p.add_argument("--cam", default="cam_main")
p.add_argument("--samples", type=int, default=128); p.add_argument("--pct", type=int, default=100); p.add_argument("--name", default="f_")
a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])

sc = bpy.context.scene
if a.frames == "all":
    frames = range(sc.frame_start, sc.frame_end + 1)
elif ":" in a.frames:
    lo, hi, *st = (int(x) for x in a.frames.split(":")); frames = range(lo, hi + 1, st[0] if st else 1)
else:
    frames = [int(x) for x in a.frames.split(",")]

prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"; prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "METAL"
sc.cycles.device = "GPU"; sc.render.use_persistent_data = True; sc.camera = bpy.data.objects[a.cam]
sc.cycles.samples = a.samples; sc.render.resolution_percentage = a.pct
print("DEVICES", [(d.name, d.type, d.use) for d in prefs.devices])
os.makedirs(a.out, exist_ok=True)
dup = list(sc.get("dup", []))
for f in frames:
    t = time.time(); path = os.path.join(a.out, f"{a.name}{f:04d}.png")
    src = os.path.join(a.out, f"{a.name}{dup[f]:04d}.png") if f < len(dup) and dup[f] != f else None
    if src and os.path.exists(src):
        if os.path.exists(path): os.remove(path)
        os.link(src, path); print(f"FRAME {f} linked to {dup[f]}", flush=True); continue   # same pixels, no extra disk
    sc.frame_set(f); sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"FRAME {f} {time.time() - t:.1f}s", flush=True)
