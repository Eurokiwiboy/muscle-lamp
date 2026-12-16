# Read-only look at Z-Anatomy before the rig build: material slots on muscle meshes,
# modifiers, and the skeleton names the joint fit needs.
# blender -b Startup.blend --disable-autoexec --python tools/inspect_source.py
import bpy, re, collections

mus = bpy.data.collections["4: Muscular system"]
mats, mods, users = collections.Counter(), collections.Counter(), collections.Counter()
verts = 0
for o in mus.all_objects:
    if o.type != "MESH" or o.name.endswith((".g", ".j")):
        continue
    verts += len(o.data.vertices)
    users[o.data.users > 1] += 1
    for m in o.modifiers:
        mods[m.type] += 1
    names = [s.material.name if s.material else None for s in o.material_slots]
    if len(names) > 1:
        counts = collections.Counter(names[p.material_index] for p in o.data.polygons)
        for n, c in counts.items():
            mats[n] += c
    elif names:
        mats[names[0]] += len(o.data.polygons)
print("MUSCULAR verts", verts, "shared data", dict(users), "modifiers", dict(mods))
print("MUSCULAR face materials", mats.most_common(20))

sk = bpy.data.collections["1: Skeletal system"]
names = sorted(o.name for o in sk.all_objects if o.type == "MESH" and not o.name.endswith((".g", ".j")))
want = r"femur|hip bone|coxal|ilium|pubis|ischium|talus|metatars|humerus|radius|ulna|metacarp|vertebra|atlas|axis|sacrum|parietal|scapula|clavicle|patella|tibia|fibula|calcan|navicular|cuboid|cuneiform|phalanx"
print("SKELETON matches", [n for n in names if re.search(want, n.lower()) and not n.endswith(".r")])
print("SKELETON other sample", [n for n in names if not re.search(want, n.lower())][:80])
smods = collections.Counter(m.type for o in sk.all_objects if o.type == "MESH" for m in o.modifiers)
print("SKELETON modifiers", dict(smods))
