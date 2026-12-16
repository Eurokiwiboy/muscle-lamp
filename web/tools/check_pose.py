"""Pose check on a built clip scene: forearm twist steps and body through the floor or a prop.

Run: Blender -b --python-exit-code 1 CLIP.blend --python tools/check_pose.py -- [--plant-twist-jump]
Prints POSE ... and PASS, or FAIL lines and exits 1.
Why: the push-up and incline passed seam, colour and encode checks with a forearm that spun 146 degrees in six frames
(12 Dec 2026). --plant-twist-jump turns one keyframe's radius 90 degrees to prove the twist check fails.
"""
import bpy, math, sys
from mathutils import Quaternion

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == "ARMATURE")
fails = []

if "--plant-twist-jump" in args:
    pb = arm.pose.bones["radius.l"]; f = (sc.frame_start + sc.frame_end) // 2
    sc.frame_set(f); pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion((0, 1, 0), math.radians(90))
    pb.keyframe_insert("rotation_quaternion", frame=f)

# 1. twist: angle of each radius bone's local rotation, frame to frame, round the loop
frames = list(range(sc.frame_start, sc.frame_end + 1))
worst = {}
for s in "lr":
    qs = []
    for f in frames:
        sc.frame_set(f); qs.append(arm.pose.bones[f"radius.{s}"].rotation_quaternion.copy())
    steps = [math.degrees(qs[i].rotation_difference(qs[(i + 1) % len(qs)]).angle) for i in range(len(qs))]
    worst[s] = max(steps)
    if worst[s] > 12:
        k = steps.index(worst[s]); fails.append(f"forearm twist {s} jumps {worst[s]:.0f} degrees between frames {frames[k]} and {frames[(k + 1) % len(frames)]} (limit 12)")

# 2. body below the floor or inside the bench, on every sixth frame
bench = sc.objects.get("bench")
bb = None
if bench:
    pts = [bench.matrix_world @ __import__("mathutils").Vector(c) for c in bench.bound_box]
    bb = (min(p.x for p in pts), max(p.x for p in pts), min(p.y for p in pts), max(p.y for p in pts), max(p.z for p in pts))
fl = sc.objects.get("Floor")
floor = (fl.matrix_world @ fl.data.vertices[0].co).z if fl else None
body = [o for o in sc.objects if o.type == "MESH" and o.find_armature() is arm and not o.hide_render]
low, inside, where = 9.0, 0, {}
for f in frames[::6]:
    sc.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
    for o in body:
        e = o.evaluated_get(dg); m = e.to_mesh(); W = o.matrix_world
        for v in m.vertices:
            p = W @ v.co; low = min(low, p.z)
            if bb and bb[0] + 0.01 < p.x < bb[1] - 0.01 and bb[2] + 0.01 < p.y < bb[3] - 0.01 and p.z < bb[4] - 0.012:
                inside += 1; d = bb[4] - p.z; c, dm, ff = where.get(o.name, (0, 0, f)); where[o.name] = (c + 1, max(dm, d), ff if dm >= d else f)
        e.to_mesh_clear()
ground = floor
if ground is not None and low < ground - 0.01:
    fails.append(f"body goes {1000 * (ground - low):.0f} mm below the floor (limit 10)")
if inside:
    fails.append(f"{inside} body vertices sit more than 12 mm inside the bench")

print(f"POSE twist step max l {worst['l']:.1f} r {worst['r']:.1f} deg | lowest body point {low:.3f} m"
      + (f" floor {ground:.3f}" if ground is not None else "") + f" | inside bench {inside}")
for n, (c, dm, ff) in sorted(where.items(), key=lambda kv: -kv[1][1])[:8]:
    print(f"  inside bench: {n} {c} vertices, deepest {1000 * dm:.0f} mm at frame {ff}")
for line in fails:
    print("FAIL:", line)
if fails:
    sys.exit(1)
print("PASS")
