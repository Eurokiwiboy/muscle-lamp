import bpy, re, json, sys, os
from mathutils import Vector

OUT_DIR = os.environ.get("OUT_DIR") or sys.argv[sys.argv.index("--")+1]
TARGET_VERTS = 260000
EXC = ["bursa","fascia","sheath","tendon","septum","compartment","layer","aponeurosis",
       "ligament","retinaculum","tarsus","tract","arch","ring","raphe","capsule","membrane",
       "insertion","linea"]
FORCE_IN = {"Tensor fasciae latae"}

GROUPS = [
 ("traps", ["trapezius","rhomboid","levator scapulae"]),
 ("lats", ["latissimus"]),
 ("chest", ["pectoralis major","pectoralis minor","sternocostal head of pectoralis","abdominal part of pectoralis","clavicular part of pectoralis"]),
 ("shoulders", ["deltoid"]),  # shoulders means the deltoid; rotator cuff and teres stay "other"
 ("biceps", ["biceps brachii","brachialis","coracobrachialis"]),
 ("triceps", ["triceps brachii","anconeus"]),
 ("quads", ["rectus femoris","vastus","quadriceps femoris","articularis genus"]),
 ("hamstrings", ["biceps femoris","semitendinosus","semimembranosus"]),
 ("glutes", ["gluteus maximus","gluteus medius","gluteus minimus"]),
 ("hips", ["iliopsoas","psoas","iliacus","piriformis","obturator","gemellus","quadratus femoris","tensor fasciae latae"]),
 ("adductors", ["adductor longus","adductor brevis","adductor magnus","adductor minimus","gracilis","pectineus"]),
 ("calves", ["gastrocnemius","soleus","plantaris","triceps surae","popliteus","tibialis","fibularis","peroneus"]),
 ("abs", ["rectus abdominis","transversus abdominis","pyramidalis"]),
 ("obliques", ["abdominal oblique"]),
 ("lower_back", ["erector spinae","longissimus","iliocostalis","spinalis","multifidus","quadratus lumborum","semispinalis","interspinales","rotatores","levatores breves","levatores longi"]),
 ("forearm", ["carpi","pronator","supinator","palmaris","brachioradialis","digitorum superficialis","digitorum profundus","pollicis longus","pollicis brevis","extensor digitorum","extensor indicis","extensor digiti minimi","flexor pollicis"]),
]
HAND_FOOT = ["of foot","of hand","hallucis","digitorum brevis","digitorum longus","plantar","interossei","lumbricals","digiti minimi","pollicis brevis","adductor pollicis","tibialis"]

def group_of(base):
    b = base.lower()
    if any(k in b for k in ["of foot","hallucis","plantar interossei","adductor pollicis","of hand","interossei","lumbrical"]):
        return "other"
    for g, kws in GROUPS:
        if any(k in b for k in kws):
            if g == "forearm" and ("digitorum longus" in b or "digitorum brevis" in b):
                continue
            if g == "calves" and "tibialis" in b and "anterior" not in b and "posterior" not in b:
                continue
            if g == "lower_back" and ("colli" in b or "capitis" in b):  # neck parts of the spinal muscles
                continue
            return g
    return "other"

def is_muscle(base):
    if base in FORCE_IN: return True
    return not any(k in base.lower() for k in EXC)

col = bpy.data.collections["4: Muscular system"]
keep = []   # (obj, base, side)
unsuffixed = []
for o in col.objects:
    if o.type != 'MESH': continue
    m = re.match(r"^(.*)\.([lr])$", o.name)
    if m:
        base, side = m.group(1), m.group(2)
        if is_muscle(base): keep.append((o, base, side))
    elif not o.name.endswith((".g", ".j")):
        unsuffixed.append(o.name)
        if is_muscle(o.name): keep.append((o, o.name, "c"))

print("UNSUFFIXED", unsuffixed)
total_in = sum(len(o.data.vertices) for o,_,_ in keep)
print("KEPT meshes", len(keep), "verts before decimation", total_in)

kept_set = {o for o,_,_ in keep}
# keep world transforms, then drop every other object
for o,_,_ in keep:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
for o in list(bpy.data.objects):
    if o not in kept_set:
        bpy.data.objects.remove(o, do_unlink=True)

ratio = min(1.0, TARGET_VERTS / max(1, total_in))
print("decimate ratio", round(ratio, 4))

mat = bpy.data.materials.new("MuscleBase")
mat.diffuse_color = (0.62, 0.24, 0.22, 1.0)

manifest = []
used = set()
for o, base, side in keep:
    o.hide_set(False)
    o.hide_viewport = False
    o.hide_render = False
    if o.data.users > 1:
        o.data = o.data.copy()
    # tendon faces carry Z-Anatomy's "Tendon" or "Fascia" material; keep that as a 0/1 vertex value for the shader
    slot = [s.material.name if s.material else "" for s in o.material_slots]
    ten = [0.0] * len(o.data.vertices)
    for p in o.data.polygons:
        if slot and slot[min(p.material_index, len(slot) - 1)] in ("Tendon", "Fascia"):
            for v in p.vertices:
                ten[v] = 1.0
    o.data.attributes.new("_TENDON", "FLOAT", "POINT").data.foreach_set("value", ten)
    if ratio < 1.0:
        mod = o.modifiers.new("Decimate", 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.clear()
    o.data.materials.append(mat)
    label = re.sub(r"\s+muscle$", "", base, flags=re.I).strip()
    side_word = {"l": "left", "r": "right", "c": "centre"}[side]
    name = f"{label} ({side_word})"
    n, k = name, 2
    while n in used:
        n = f"{name} {k}"; k += 1
    used.add(n)
    manifest.append({"node": n, "blender": base if side == "c" else f"{base}.{side}", "label": label, "side": side_word, "group": group_of(base)})
    o.name = n
    o["zanatomy_name"] = base

final_verts = sum(len(o.data.vertices) for o,_,_ in keep)
print("final verts", final_verts, "objects", len(keep))
from collections import Counter
print("groups", dict(Counter(m["group"] for m in manifest)))

bpy.ops.object.select_all(action='DESELECT')
for o,_,_ in keep:
    o.select_set(True)
glb = os.path.join(OUT_DIR, "muscles.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True,
    export_yup=True, export_apply=False, export_extras=True, export_attributes=True, export_materials='EXPORT',
    export_image_format='NONE', export_cameras=False, export_lights=False)
json.dump(manifest, open(os.path.join(OUT_DIR, "muscles.json"), "w"), indent=1)
print("WROTE", glb, os.path.getsize(glb))
