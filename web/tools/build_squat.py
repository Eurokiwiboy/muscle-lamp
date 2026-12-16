# Build the base scene every exercise clip starts from (tools/build_clip.py): our own Z-Anatomy copy (CC BY-SA 4.0),
# rigged, skinned and shaded, with a stand-in squat animation that build_clip.py replaces.
# Clean-room: joint centres are fitted to Z-Anatomy's bone meshes, weights come from the
# distance to each rig bone's own bone surfaces. Nothing from any paid model is used.
#   blender -b Z-Anatomy/Startup.blend --disable-autoexec --python tools/build_squat.py -- OUT.blend
import bpy, bmesh, re, json, math, os, sys, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion

T0 = time.time()
HERE = os.path.dirname(os.path.abspath(__file__)); PAGE = os.path.dirname(HERE)
OUT = sys.argv[sys.argv.index("--") + 1]
FPS, N = 30, 90                       # 3 s loop
ANG = dict(P=25, LB=5, T=-78, S=28, NECK=-12, HEAD=-8, ARM=-50, ELBOW=-12)  # degrees at the bottom

EXC = ["bursa","fascia","sheath","tendon","septum","compartment","layer","aponeurosis","ligament",
       "retinaculum","tarsus","tract","arch","ring","raphe","capsule","membrane","insertion","linea"]
FORCE_IN = {"Tensor fasciae latae"}   # same muscle filter as export_muscles.py
TENDON_KW = ["tendon", "aponeurosis", "tract", "retinaculum", "linea", "ligament"]
DROP_KW = ["sheath", "bursa", "insertion", "fascia"]

def split(name):
    m = re.match(r"^(.*)\.([lr])$", name)
    return (m.group(1), m.group(2)) if m else (name, "c")

def kind_of(o, coll):
    if o.type != "MESH" or re.search(r"\.[gji]$", o.name):
        return None
    base = split(o.name)[0]; b = base.lower()
    if coll == "mus":
        if base in FORCE_IN or not any(k in b for k in EXC):
            return "muscle"
        if any(k in b for k in TENDON_KW) and not any(k in b for k in DROP_KW):
            return "tendon"
        return None
    return None if ("sinus" in b or "cells of ethmoid" in b) else "bone"

# ---------- 1. collect and bake world-space meshes ----------
scene = bpy.context.scene
keep = {}
for key, cname in (("mus", "4: Muscular system"), ("skel", "1: Skeletal system")):
    for o in bpy.data.collections[cname].all_objects:
        k = kind_of(o, key)
        if k and o.name not in keep:
            keep[o.name] = (o, k)
for o in bpy.data.objects:
    if o.type == "MESH" and re.match(r"^(Sclera|Cornea)\.[lr]$", o.name):
        keep[o.name] = (o, "eye")

had_sub = set()
for o, k in keep.values():
    for md in list(o.modifiers):
        if md.type in ("HOOK", "WIREFRAME"):
            o.modifiers.remove(md)
        elif md.type == "SUBSURF":
            md.show_viewport = False; had_sub.add(o.name)
    if o.name not in scene.collection.objects:
        scene.collection.objects.link(o)
    o.hide_viewport = False; o.hide_set(False)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
fig = bpy.data.collections.new("Figure"); scene.collection.children.link(fig)
made = []
for name, (o, k) in keep.items():
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    if not len(me.vertices):
        continue
    me.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0:
        me.flip_normals()
    ob = bpy.data.objects.new("~" + name, me); fig.objects.link(ob)
    made.append((ob, name, k))
for o in list(bpy.data.objects):
    if o.name not in fig.objects:
        bpy.data.objects.remove(o, do_unlink=True)
for c in list(bpy.data.collections):
    if c != fig:
        bpy.data.collections.remove(c)
for ob, name, k in made:
    ob.name = name
    me = ob.data
    names = [m.name if m else "" for m in me.materials]
    if "Bursa" in names:                       # fluid sacs are not shown on an ecorche
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] == "Bursa"], context="FACES")
        bm.to_mesh(me); bm.free()
print("BAKED", len(made), "objects,", sum(len(o.data.vertices) for o, _, _ in made), "verts", round(time.time() - T0), "s")

def V(name):
    ob = bpy.data.objects.get(name)
    if ob is None:
        return None
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)

# ---------- 2. fit joint centres to the bones ----------
def sphere_fit(P):
    A = np.c_[2 * P, np.ones(len(P))]; x = np.linalg.lstsq(A, (P ** 2).sum(1), rcond=None)[0]
    return x[:3], math.sqrt(max(0.0, x[3] + x[:3] @ x[:3]))

def ball(P, top):
    t = P[P[:, 2] > P[:, 2].max() - top]
    mp = t[np.argmin(np.abs(t[:, 0]))]            # most medial point of the proximal end is on the head
    return sphere_fit(P[np.linalg.norm(P - mp, axis=1) < 0.03])

J, fit = {}, {}
ORD = ["First", "Second", "Third", "Fourth", "Fifth"]
for s in "lr":
    F, H, R = V(f"Femur.{s}"), V(f"Humerus.{s}"), V(f"Radius.{s}")
    J[f"hip.{s}"], fit[f"hip.{s}"] = ball(F, 0.10)
    J[f"shoulder.{s}"], fit[f"shoulder.{s}"] = ball(H, 0.06)
    Cl = V(f"Clavicle.{s}")                            # shoulder girdle pivot: the clavicle's sternal end
    J[f"sc.{s}"] = Cl[np.argsort(np.abs(Cl[:, 0]))[:max(20, len(Cl) // 20)]].mean(0)
    k = F[F[:, 2] < F[:, 2].min() + 0.03].mean(0); k[2] = F[:, 2].min() + 0.022; J[f"knee.{s}"] = k
    T = V(f"Talus.{s}")
    if T is None:
        Tb = V(f"Tibia.{s}"); T = Tb[Tb[:, 2] < Tb[:, 2].min() + 0.02] - [0, 0, 0.015]
    J[f"ankle.{s}"] = T.mean(0)
    M = np.vstack([v for v in (V(f"{n} metatarsal bone.{s}") for n in ORD) if v is not None])
    J[f"ball.{s}"] = M[M[:, 1] < M[:, 1].min() + 0.03].mean(0)
    e = H[H[:, 2] < H[:, 2].min() + 0.025].mean(0); e[2] += 0.012; J[f"elbow.{s}"] = e
    J[f"wrist.{s}"] = R[R[:, 2] < R[:, 2].min() + 0.02].mean(0)
    U = V(f"Ulna.{s}")                                 # forearm twist axis: radial head to ulnar head
    J[f"radhead.{s}"] = R[R[:, 2] > R[:, 2].max() - 0.015].mean(0); J[f"ulnhead.{s}"] = U[U[:, 2] < U[:, 2].min() + 0.015].mean(0)
    C = np.vstack([v for v in (V(f"{n} metacarpal bone.{s}") for n in ORD[1:]) if v is not None])
    J[f"knuckle.{s}"] = C[C[:, 2] < C[:, 2].min() + 0.015].mean(0)
    # two finger joints (index to little finger together) so hands can close round a handle or band; the thumb stays on the hand
    def tips(kind, cut):
        ends = [v[v[:, 2] < v[:, 2].min() + cut].mean(0) for v in (V(f"{kind} phalanx of {n} finger of hand.{s}") for n in ("second", "third", "fourth", "fifth")) if v is not None]
        return np.mean(ends, 0)
    J[f"pip.{s}"], J[f"tip.{s}"] = tips("Proximal", 0.006), tips("Distal", 0.004)
for key, name in (("L5", "Vertebra L5"), ("L1", "Vertebra L1"), ("T7", "Vertebra T7"), ("C7", "Vertebra C7"), ("C1", "Atlas (C1)")):
    J[key] = V(name).mean(0)
J["hipmid"] = (J["hip.l"] + J["hip.r"]) / 2
J["top"] = np.array([J["C1"][0], J["C1"][1], max(V(n)[:, 2].max() for n in ("Parietal bone.l", "Parietal bone.r", "Frontal bone") if V(n) is not None)])
print("FIT radii (m)", {k: round(v, 4) for k, v in fit.items()})

# ---------- 3. armature ----------
BONES = [("pelvis", "hipmid", "L5", None), ("lowerback", "L5", "L1", "pelvis"), ("spine", "L1", "T7", "lowerback"),
         ("chest", "T7", "C7", "spine"), ("neck", "C7", "C1", "chest"), ("head", "C1", "top", "neck")]
for s in "lr":
    BONES += [(f"thigh.{s}", f"hip.{s}", f"knee.{s}", "pelvis"), (f"shin.{s}", f"knee.{s}", f"ankle.{s}", f"thigh.{s}"),
              (f"foot.{s}", f"ankle.{s}", f"ball.{s}", f"shin.{s}"),
              # the shoulder girdle (clavicle and scapula) lifts the shoulder when the arm goes overhead (tools/build_clip.py)
              (f"girdle.{s}", f"sc.{s}", f"shoulder.{s}", "chest"), (f"upperarm.{s}", f"shoulder.{s}", f"elbow.{s}", f"girdle.{s}"),
              (f"forearm.{s}", f"elbow.{s}", f"wrist.{s}", f"upperarm.{s}"), (f"radius.{s}", f"radhead.{s}", f"ulnhead.{s}", f"forearm.{s}"),
              (f"hand.{s}", f"wrist.{s}", f"knuckle.{s}", f"radius.{s}"),   # the hand turns with the radius (pronation)
              (f"finger1.{s}", f"knuckle.{s}", f"pip.{s}", f"hand.{s}"), (f"finger2.{s}", f"pip.{s}", f"tip.{s}", f"finger1.{s}")]
ad = bpy.data.armatures.new("Rig"); rig = bpy.data.objects.new("Rig", ad); fig.objects.link(rig)
bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for n, h, t, p in BONES:
    eb = ad.edit_bones.new(n); eb.head = Vector(J[h]); eb.tail = Vector(J[t]); eb.roll = 0
    if p:
        eb.parent = ad.edit_bones[p]; eb.use_connect = (J[h] is J[[b for b in BONES if b[0] == p][0][2]])
bpy.ops.object.mode_set(mode="OBJECT")
BN = [b[0] for b in BONES]

def add_mods(ob):
    md = ob.modifiers.new("Armature", "ARMATURE"); md.object = rig; md.use_deform_preserve_volume = True
    if ob.name in had_sub:
        sub = ob.modifiers.new("Subsurf", "SUBSURF"); sub.levels = sub.render_levels = 1
    ob.parent = rig

# ---------- 4. bones and eyes ride their rig bone rigidly ----------
LARYNX = ("hyoid", "thyroid", "cricoid", "arytenoid", "corniculate", "cuneiform cartilage", "epiglott", "trache")
def trunk_by_z(z):
    for bone, top in (("lowerback", J["L1"][2] - 0.01), ("spine", J["T7"][2]), ("chest", J["C7"][2]), ("neck", J["C1"][2] - 0.01)):
        if z < top:
            return bone
    return "head"

def bone_for(name, c):
    n = name.lower(); s = split(name)[1]
    s = s if s != "c" else ("l" if c[0] > 0 else "r")
    if any(k in n for k in LARYNX): return "neck"
    if "femur" in n: return f"thigh.{s}"
    if any(k in n for k in ("patella", "tibia", "fibula")): return f"shin.{s}"
    if "sesamoid" in n: return f"foot.{s}" if c[2] < 0.25 else f"hand.{s}"
    if any(k in n for k in ("talus", "calcane", "navicular", "cuboid", "cuneiform", "metatars", "of foot")): return f"foot.{s}"
    if "humerus" in n: return f"upperarm.{s}"
    if "radius" in n: return f"radius.{s}"
    if "ulna" in n: return f"forearm.{s}"
    if "phalanx" in n and "of hand" in n and "first finger" not in n: return f"finger1.{s}" if "proximal" in n else f"finger2.{s}"
    if any(k in n for k in ("scaphoid", "lunate", "triquetr", "pisiform", "trapez", "capitate", "hamate", "metacarp", "of hand")): return f"hand.{s}"
    if any(k in n for k in ("hip bone", "sacrum", "coccyx", "ilium", "ischium", "pubis")): return "pelvis"
    if "clavicle" in n or "scapula" in n: return f"girdle.{s}"
    if any(k in n for k in ("rib", "stern", "xiphoid", "manubrium")): return "chest"
    if "vertebra" in n or "atlas" in n or "axis (c2)" in n: return trunk_by_z(c[2])
    if c[2] > J["C7"][2]: return "head"                        # skull, jaw, teeth, nasal parts
    DEFAULTED.append(name)   # a name rule missed it (the wrist bones once rode on the lower back this way)
    return trunk_by_z(c[2])

rigid, DEFAULTED = [], []
for ob, name, k in made:
    if k in ("bone", "eye"):
        P = V(name); b = "head" if k == "eye" else bone_for(name, P.mean(0))
        ob.vertex_groups.new(name=b).add(list(range(len(P))), 1.0, "REPLACE"); add_mods(ob)
        if k == "bone":
            rigid.append((name, b, P))
if DEFAULTED:
    raise SystemExit(f"bone meshes below the neck that no name rule in bone_for() matched: {DEFAULTED}")
missing = set(BN) - {b for _, b, _ in rigid}
if missing:
    raise SystemExit(f"rig bones with no bone meshes: {missing}: check bone_for()")

# ---------- 5. muscles and tendons: smoothed nearest-bone-surface fields (tools/skin.py) ----------
sys.path.insert(0, HERE)
import skin
soft = [ob for ob, name, k in made if k in ("muscle", "tendon")]
regions, cells = skin.skin_objects(soft, skin.channels(rigid))
for ob in soft:
    P = V(ob.name); c = P.mean(0)
    w, v = np.linalg.eigh(np.cov((P - c).T)) if len(P) > 3 else (None, np.eye(3))
    Q = ((P - c) @ v[:, ::-1]).astype(np.float32)   # u along the muscle's long axis, then across
    ob.data.attributes.new("fib", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", Q.ravel())
    add_mods(ob)
print("REGIONS", regions, "grid cells", cells, round(time.time() - T0), "s")

# ---------- 6. muscle roles: every muscle starts as "other"; tools/build_clip.py sets each exercise's from muscles.js ----------
roles = {0: 0, 1: 0, 2: 0}
for ob, name, k in made:
    if k == "muscle":
        ob["role"] = 0; roles[0] += 1

# ---------- 7. materials ----------
def nd(nt, kind, x, y, **kw):
    n = nt.nodes.new(kind); n.location = (x, y)
    for a, b in kw.items():
        setattr(n, a, b)
    return n

def tissue(name, scale, stops, rough, sss, coat, bump, role=False):
    m = bpy.data.materials.new("sq_" + name)  # Z-Anatomy keeps its own "Bone", "Tendon" with fake users
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
    out = nd(nt, "ShaderNodeOutputMaterial", 900, 0); bs = nd(nt, "ShaderNodeBsdfPrincipled", 600, 0)
    at = nd(nt, "ShaderNodeAttribute", -900, 0, attribute_name="fib")
    f = None
    for i, (sc, w) in enumerate(((scale, 0.55), ((scale[0] / 4, scale[1] / 5, scale[2] / 5), 0.45))):
        mp = nd(nt, "ShaderNodeMapping", -700, 200 - 250 * i); mp.inputs["Scale"].default_value = sc
        nz = nd(nt, "ShaderNodeTexNoise", -500, 200 - 250 * i); nz.inputs["Detail"].default_value = 4; nz.inputs["Roughness"].default_value = 0.55
        L(at.outputs["Vector"], mp.inputs["Vector"]); L(mp.outputs["Vector"], nz.inputs["Vector"])
        if f is None:
            f = nz
        else:
            mx = nd(nt, "ShaderNodeMix", -300, 100, data_type="FLOAT"); mx.inputs[0].default_value = w
            L(f.outputs["Fac"], mx.inputs[2]); L(nz.outputs["Fac"], mx.inputs[3]); f = mx
    fo = f.outputs[0]
    ramp = nd(nt, "ShaderNodeValToRGB", -100, 200); el = ramp.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1); el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, col in stops[1:-1]:
        e = el.new(p); e.color = (*col, 1)
    L(fo, ramp.inputs["Fac"]); col = ramp.outputs["Color"]
    if role:
        ra = nd(nt, "ShaderNodeAttribute", -100, -150, attribute_type="OBJECT", attribute_name="role")
        hs = nd(nt, "ShaderNodeHueSaturation", 250, 150)
        for inp, lo, hi, y in (("Saturation", 0.75, 1.2, -250), ("Value", 0.72, 1.15, -400)):
            mr = nd(nt, "ShaderNodeMapRange", 80, y); mr.inputs["From Max"].default_value = 2
            mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = lo, hi
            L(ra.outputs["Fac"], mr.inputs["Value"]); L(mr.outputs["Result"], hs.inputs[inp])
        L(col, hs.inputs["Color"]); col = hs.outputs["Color"]
    L(col, bs.inputs["Base Color"])
    rr = nd(nt, "ShaderNodeMapRange", 250, -100); rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = rough
    L(fo, rr.inputs["Value"]); L(rr.outputs["Result"], bs.inputs["Roughness"])
    bp = nd(nt, "ShaderNodeBump", 400, -300); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = 0.0006
    L(fo, bp.inputs["Height"]); L(bp.outputs["Normal"], bs.inputs["Normal"])
    bs.subsurface_method = "RANDOM_WALK"
    bs.inputs["Subsurface Weight"].default_value = sss[0]; bs.inputs["Subsurface Radius"].default_value = sss[1]
    bs.inputs["Subsurface Scale"].default_value = sss[2]
    bs.inputs["Coat Weight"].default_value = coat[0]; bs.inputs["Coat Roughness"].default_value = coat[1]
    L(bs.outputs["BSDF"], out.inputs["Surface"])
    return m

MUSCLE = tissue("Muscle", (18, 420, 420), [(0.25, (0.085, 0.004, 0.004)), (0.5, (0.22, 0.014, 0.012)), (0.78, (0.40, 0.04, 0.03))],
                (0.50, 0.28), (0.12, (1.0, 0.25, 0.12), 0.005), (0.45, 0.08), 0.3, role=True)
TENDON = tissue("Tendon", (25, 900, 900), [(0.3, (0.45, 0.40, 0.33)), (0.75, (0.72, 0.66, 0.56))],
                (0.40, 0.22), (0.1, (1.0, 0.7, 0.5), 0.002), (0.45, 0.10), 0.15)
BONE = tissue("Bone", (60, 60, 60), [(0.3, (0.62, 0.55, 0.42)), (0.7, (0.82, 0.76, 0.62))], (0.65, 0.5), (0.05, (1.0, 0.8, 0.6), 0.003), (0.0, 0.3), 0.1)
TEETH = tissue("Teeth", (60, 60, 60), [(0.3, (0.82, 0.80, 0.72)), (0.7, (0.92, 0.90, 0.84))], (0.3, 0.2), (0.05, (1, 1, 1), 0.002), (0.3, 0.1), 0.05)
CART = tissue("Cartilage", (60, 60, 60), [(0.3, (0.62, 0.66, 0.68)), (0.7, (0.76, 0.80, 0.82))], (0.35, 0.25), (0.15, (1, 1, 1), 0.003), (0.3, 0.1), 0.05)
FILM = tissue("Film", (25, 900, 900), [(0.3, (0.55, 0.52, 0.47)), (0.75, (0.80, 0.76, 0.70))], (0.30, 0.18), (0.0, (1, 1, 1), 0.002), (0.5, 0.08), 0.1)
next(n for n in FILM.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Alpha"].default_value = 0.15   # the IT band is a thin sheet over red muscle
IRIS = tissue("Iris", (60, 60, 60), [(0.3, (0.03, 0.022, 0.018)), (0.7, (0.07, 0.05, 0.04))], (0.15, 0.1), (0.0, (1, 1, 1), 0.002), (0.9, 0.03), 0.0)
EYE = tissue("Eye", (60, 60, 60), [(0.3, (0.80, 0.78, 0.74)), (0.7, (0.88, 0.87, 0.84))], (0.2, 0.15), (0.1, (1, 0.6, 0.5), 0.002), (0.8, 0.05), 0.0)
for ob, name, k in made:
    me, n = ob.data, name.lower()
    if not len(me.materials):
        me.materials.append(None)
    for i, m in enumerate(me.materials):
        mn = m.name if m else ""
        if k in ("muscle", "tendon"):
            me.materials[i] = FILM if "iliotibial" in n else TENDON if (k == "tendon" or mn in ("Tendon", "Fascia")) else MUSCLE
        elif k == "eye":
            me.materials[i] = IRIS if name.startswith("Cornea") else EYE
        else:
            me.materials[i] = TEETH if re.search(r"incisor|canine|molar|tooth|teeth", n) else CART if "cartilage" in n else BONE
for m in list(bpy.data.materials):
    if not m.name.startswith("sq_"):
        bpy.data.materials.remove(m)
bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

# ---------- 8. the squat: forward kinematics, feet fixed, every frame keyed ----------
def phase(u):
    ease = lambda x: 0.5 - 0.5 * math.cos(math.pi * x)
    if u < 0.07 or u >= 0.95: return 0.0
    if u < 0.50: return ease((u - 0.07) / 0.43)
    if u < 0.58: return 1.0
    return 1.0 - ease((u - 0.58) / 0.37)

bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
rx = lambda d: Matrix.Rotation(math.radians(d), 3, "X")
H0, K0, A0, M0 = (Vector(J[k]) for k in ("hip.l", "knee.l", "ankle.l", "hipmid"))
Rp = ad.bones["pelvis"].matrix_local.to_3x3()
pose = rig.pose.bones
def setq(b, deg):
    pose[b].rotation_quaternion = Quaternion(ad.bones[b].matrix_local.to_3x3().inverted() @ Vector((1, 0, 0)), math.radians(deg))
for f in range(N + 1):
    s = phase((f % N) / N); a = {k: v * s for k, v in ANG.items()}
    Hn = A0 - rx(a["S"]) @ (A0 - K0) - rx(a["T"]) @ (K0 - H0)
    pose["pelvis"].location = Rp.inverted() @ (Hn - rx(a["P"]) @ (H0 - M0) - M0)
    for b, d in (("pelvis", a["P"]), ("lowerback", a["LB"]), ("spine", 0), ("chest", 0), ("neck", a["NECK"]), ("head", a["HEAD"])):
        setq(b, d)
    for x in "lr":
        for b, d in (("thigh", a["T"] - a["P"]), ("shin", a["S"] - a["T"]), ("foot", -a["S"]),
                     ("upperarm", a["ARM"] - a["P"] - a["LB"]), ("forearm", a["ELBOW"]), ("hand", 0)):
            setq(f"{b}.{x}", d)
    for b in BN:
        pose[b].keyframe_insert("rotation_quaternion", frame=f)
    pose["pelvis"].keyframe_insert("location", frame=f)

bottom = int(0.54 * N); scene.frame_set(bottom)
drift = {x: round((pose[f"foot.{x}"].head - Vector(J[f"ankle.{x}"])).length * 1000, 1) for x in "lr"}
low = {k: round(pose[b].head.z, 3) for k, b in (("hip_z", "thigh.l"), ("knee_z", "shin.l"))}
print("BOTTOM frame", bottom, "ankle drift mm", drift, low)
scene.frame_set(0)

# ---------- 9. stage: shadow-catcher floor, lights, cameras, render settings ----------
zfloor = min(V(name)[:, 2].min() for ob, name, k in made)   # the sole is the lowest point
fm = bpy.data.meshes.new("Floor"); fm.from_pydata([(-4, -4, zfloor), (4, -4, zfloor), (4, 4, zfloor), (-4, 4, zfloor)], [], [(0, 1, 2, 3)])
floor = bpy.data.objects.new("Floor", fm); fig.objects.link(floor); floor.is_shadow_catcher = True

TGT = Vector((0, -0.03, 0.92))
def aim(o, pos, tgt=TGT):
    o.location = pos; o.rotation_euler = (tgt - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
for nm, pos, e, sz, col in (("Key", (0.8, -4.2, 3.0), 1200, 2.5, (1.0, 0.95, 0.88)), ("RimA", (-2.6, 3.4, 2.6), 1300, 1.2, (0.85, 0.92, 1.0)),
                            ("RimB", (3.0, 3.0, 2.2), 900, 1.2, (0.85, 0.92, 1.0)), ("Fill", (-4.5, -2.5, 0.9), 150, 4.0, (1, 1, 1))):
    ld = bpy.data.lights.new(nm, "AREA"); ld.energy, ld.size, ld.color = e, sz, col
    lo = bpy.data.objects.new(nm, ld); fig.objects.link(lo); aim(lo, Vector(pos), Vector((0, 0, 0.9)))
az = math.radians(60)
for nm, pos in (("cam_main", TGT + 6.0 * Vector((-math.sin(az), -math.cos(az), 0)) + Vector((0, 0, 0.12))),
                ("cam_front", Vector((0, -6, 1.0))), ("cam_back", Vector((0, 6, 1.0))),
                ("cam_right", Vector((-6, 0, 1.0))), ("cam_left", Vector((6, 0, 1.0)))):
    cd = bpy.data.cameras.new(nm); cd.lens = 85
    co = bpy.data.objects.new(nm, cd); fig.objects.link(co); aim(co, pos)
scene.camera = bpy.data.objects["cam_main"]
w = bpy.data.worlds.new("Stage"); w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.022, 0.025, 1); scene.world = w
r = scene.render; cy = scene.cycles
r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = 864, 1080, 100
r.fps = FPS; scene.frame_start, scene.frame_end = 0, N - 1
r.film_transparent = True; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
# Z-Anatomy's scene draws Freestyle outlines and runs a compositor; neither belongs in this render
r.use_freestyle = False; r.use_compositing = False; r.use_sequencer = False
for vl in scene.view_layers:
    vl.use_freestyle = False
cy.samples = 128; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.01; cy.use_denoising = True
cy.max_bounces = 8; cy.diffuse_bounces = 3; cy.glossy_bounces = 3
scene.view_settings.view_transform = "Khronos PBR Neutral"; scene.view_settings.exposure = -0.3   # AgX bleaches saturated red

bpy.ops.wm.save_as_mainfile(filepath=OUT)
rep = dict(joints={k: [round(float(x), 4) for x in v] for k, v in J.items()}, fit_radius_m=fit, ankle_drift_mm=drift,
           bottom=low, bottom_frame=bottom, roles=roles, regions=regions, floor_z=zfloor, frames=N, fps=FPS, angles_deg=ANG)
json.dump(rep, open(os.path.splitext(OUT)[0] + "-report.json", "w"), indent=1)
print("SAVED", OUT, round(time.time() - T0), "s")
