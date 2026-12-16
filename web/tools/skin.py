# Skin weights for muscles and tendons: one smooth 3D field per body region.
# Each grid cell leans to the rig bone whose own bone surface is nearest (power P), the field is
# blurred (about SIGMA_CM), and every vertex samples it. Muscles stacked in one place get the same
# weights, so layers move together; blending only happens in a band around each joint.
import re
import numpy as np
from mathutils.kdtree import KDTree

H, P, BOX_R, PASSES = 0.01, 6.0, 2, 3       # 1 cm cells, 3 box passes of radius 2 = sigma about 2.5 cm
LEG_KW = ["gluteus","piriformis","obturator","gemellus","quadratus femoris","tensor fasciae latae","psoas",
          "iliacus","iliopsoas","sartorius","gracilis","adductor longus","adductor brevis","adductor magnus",
          "adductor minimus","pectineus","rectus femoris","biceps femoris","semitendinosus","semimembranosus","iliotibial"]

def split(name):
    m = re.match(r"^(.*)\.([lr])$", name)
    return (m.group(1), m.group(2)) if m else (name, "c")

# Channels are rig bones, or "bone:part" for part of a bone's meshes (the vertex group is the bone).
# Arm muscles see the shoulder girdle bone, not the ribs (a hanging elbow sits next to the ribs), and
# trunk muscles see only the upper humerus (the elbow sits next to the waist).
def candidates(region, s):
    if region == "leg": return ["pelvis", "lowerback"] + [f"{b}.{s}" for b in ("thigh", "shin", "foot")]
    if region == "arm": return [f"girdle.{s}"] + [f"{b}.{s}" for b in ("upperarm", "forearm", "radius", "hand", "finger1", "finger2")]
    sides = "lr" if s == "c" else s
    return ["pelvis", "lowerback", "spine", "chest", "neck", "head"] + [c for x in sides for c in (f"girdle.{x}", f"upperarm.{x}:upper", f"thigh.{x}")]

def channels(rigid):
    """rigid: list of (object name, rig bone, verts). Returns {channel: verts}."""
    out = {}
    for name, b, P_ in rigid:
        out.setdefault(b, []).append(P_)
        n = name.lower()
        if b.startswith("upperarm") and "humerus" in n:
            mid = (P_[:, 2].min() + P_[:, 2].max()) / 2
            out.setdefault(b + ":upper", []).append(P_[P_[:, 2] > mid])
    return {k: np.vstack(v) for k, v in out.items()}

def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get("co", a); return a.reshape(-1, 3)

def box(a, axis, r):
    pad = [(0, 0)] * a.ndim; pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad), axis=axis)
    n = a.shape[axis]
    return (np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, range(0, n), axis=axis)) / (2 * r + 1)

LEG_BLUR = (3, 4)   # radius 3, 4 passes: sigma about 4 cm, spreads joint stretch over more muscle (all regions)

def blur(a, r=BOX_R, passes=PASSES):
    for _ in range(passes):
        for ax in range(3):
            a = box(a, ax, r)
    return a

def kdtree(P_):
    t = KDTree(len(P_))
    for i, p in enumerate(P_):
        t.insert(p, i)
    t.balance(); return t

def skin_objects(objs, bone_pts):
    """objs: muscle and tendon objects (world-space meshes). bone_pts: {rig bone: (N,3) bone-mesh vertices}."""
    trees = {b: kdtree(p) for b, p in bone_pts.items()}
    V = {o.name: verts(o) for o in objs}
    allv = np.vstack(list(V.values())); lo = allv.min(0) - 0.05
    shape = tuple(np.ceil((allv.max(0) + 0.05 - lo) / H).astype(int) + 1)
    occ = np.zeros(shape, np.float32)
    ij = np.floor((allv - lo) / H).astype(int); occ[ij[:, 0], ij[:, 1], ij[:, 2]] = 1
    mask = blur(occ, *LEG_BLUR) > 1e-6                      # cells within about 12 cm of any muscle
    cells = np.argwhere(mask); pts = (lo + cells * H).tolist()
    D = {b: np.array([t.find(p)[2] for p in pts], np.float32) for b, t in trees.items()}
    fields, regions = {}, {"leg": 0, "arm": 0, "trunk": 0}
    for o in objs:
        base, s = split(o.name); P_ = V[o.name]; c = P_.mean(0)
        other = {"l": ".r", "r": ".l"}.get(s)
        near = min((b for b in trees if ":" not in b and not (other and b.endswith(other))), key=lambda b: trees[b].find(c)[2])
        region = "leg" if near.split(".")[0] in ("thigh", "shin", "foot") else "arm" if near.split(".")[0] in ("upperarm", "forearm", "radius", "hand", "finger1", "finger2") else "trunk"
        if any(k in base.lower() for k in LEG_KW):
            region = "leg"
        if s == "c" and region != "trunk":
            s = "l" if c[0] > 0 else "r"
        regions[region] += 1
        cand = candidates(region, s); key = (region, s)
        if key not in fields:
            W = np.stack([np.maximum(D[b], 0.004) ** -P for b in cand], 1); W /= W.sum(1, keepdims=True)
            G = np.zeros(shape + (len(cand),), np.float32); G[mask] = W
            G = np.stack([blur(G[..., j], *LEG_BLUR) for j in range(len(cand))], -1)
            G /= np.maximum(G.sum(-1, keepdims=True), 1e-9)
            fields[key] = G
        G = fields[key]
        f = (P_ - lo) / H; i0 = np.clip(np.floor(f).astype(int), 0, np.array(shape) - 2); t = f - i0
        Wv = np.zeros((len(P_), len(cand)))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
                    Wv += w[:, None] * G[i0[:, 0] + dx, i0[:, 1] + dy, i0[:, 2] + dz]
        Wv[Wv < 0.01] = 0; Wv /= np.maximum(Wv.sum(1, keepdims=True), 1e-9)
        o.vertex_groups.clear()
        for j, b in enumerate(cand):
            q = np.round(Wv[:, j] * 500).astype(int)
            if q.max() == 0:
                continue
            vg = o.vertex_groups.new(name=b.split(":")[0])
            for lvl in np.unique(q[q > 0]):
                vg.add(np.nonzero(q == lvl)[0].tolist(), lvl / 500.0, "REPLACE")
    return regions, len(pts)
