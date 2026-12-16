# Redo only the muscle and tendon weights in an existing squat.blend (fast iteration), then save it.
#   blender -b squat.blend --python tools/reskin.py
import bpy, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import skin

t0 = time.time()
soft = [o for o in bpy.data.objects if o.type == "MESH" and "fib" in o.data.attributes]
rigid = [(o.name, o.vertex_groups[0].name, skin.verts(o)) for o in bpy.data.objects
         if o.type == "MESH" and "fib" not in o.data.attributes and len(o.vertex_groups) == 1 and not o.name.startswith(("Sclera", "Cornea", "Floor"))]
regions, cells = skin.skin_objects(soft, skin.channels(rigid))
print("RESKIN", len(soft), "objects", regions, "grid cells", cells, round(time.time() - t0), "s")
bpy.ops.wm.save_mainfile()
