# Turn the base squat scene (tools/build_squat.py output) into one exercise clip scene.
# The motion comes from poses.js through tools/pose_frames.cjs, re-solved on our rig's own bone lengths.
# Muscle roles come from muscles.js (the same list the guide's legend shows): 2 = main, 1 = helping, 0 = other.
#   blender -b squat-rebuild.blend --disable-autoexec --python tools/build_clip.py -- FRAMES.json ID OUT.blend
import bpy, bmesh, json, math, os, sys, time
import numpy as np
from mathutils import Vector, Matrix

T0 = time.time()
HERE = os.path.dirname(os.path.abspath(__file__)); PAGE = os.path.dirname(HERE)
FRAMES, ID, OUT = sys.argv[sys.argv.index("--") + 1:][:3]
data = json.load(open(FRAMES)); demo = data["demos"][ID]; LEN = data["LEN"]; FPS = data["fps"]
fr = [{k: np.array(v, float) for k, v in f.items()} for f in demo["frames"]]
N = len(fr)
scene = bpy.context.scene
rig = bpy.data.objects["Rig"]; ad = rig.data; pose = rig.pose.bones
rig.animation_data_clear()
for pb in pose:
    pb.rotation_mode = "QUATERNION"; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

# ---------- rest joints, read back from the rig ----------
B = ad.bones
def head(b): return np.array(B[b].head_local, float)
def tail(b): return np.array(B[b].tail_local, float)
R0 = {}
for s in "lr":
    R0[f"hip.{s}"], R0[f"knee.{s}"], R0[f"ankle.{s}"], R0[f"ball.{s}"] = head(f"thigh.{s}"), tail(f"thigh.{s}"), tail(f"shin.{s}"), tail(f"foot.{s}")
    R0[f"shoulder.{s}"], R0[f"elbow.{s}"], R0[f"wrist.{s}"] = head(f"upperarm.{s}"), tail(f"upperarm.{s}"), tail(f"forearm.{s}")
    R0[f"palm.{s}"] = R0[f"wrist.{s}"] + 0.45 * (tail(f"hand.{s}") - R0[f"wrist.{s}"])
    R0[f"radhead.{s}"], R0[f"ulnhead.{s}"] = head(f"radius.{s}"), tail(f"radius.{s}")      # forearm twist axis
    R0[f"knuckle.{s}"], R0[f"pip.{s}"] = head(f"finger1.{s}"), tail(f"finger1.{s}")
R0["hipmid"] = head("pelvis")
GIRDLE = "girdle.l" in B                     # base4 and later: a clavicle-and-scapula bone between the chest and each arm
if GIRDLE:
    for s in "lr":
        R0[f"sc.{s}"] = head(f"girdle.{s}")
SM0 = (R0["shoulder.l"] + R0["shoulder.r"]) / 2
L = lambda a, b: float(np.linalg.norm(R0[a] - R0[b]))
RIG = dict(thigh=L("hip.l", "knee.l"), shin=L("knee.l", "ankle.l"), upper=L("shoulder.l", "elbow.l"), fore=L("elbow.l", "palm.l"))
# which way each palm faces; the forearm turns (radius over ulna) towards it, within its range. Sides are the body's own.
# "flat:head" / "flat:front": the hand lies flat on a bench or the floor, fingers towards the head or the front, and the wrist
# bends back to let it (without this the fingers pointed into the bench, as the rig's hand otherwise carries straight on)
PALMS = {"pushup": "medial", "incline": "flat:head", "ohp": "forward", "pullapart": "up", "row": "medial", "curl": None, "yraise": "medial",
         "angel": "down", "hollowtuck": "down", "hollowlong": "down", "hollow": "medial", "deadbug": "medial",
         "sideplank": {"L": "medial", "R": "flat:front"}, "squat": "down", "splitsquat": "medial", "rdl": "back", "bridge": "down"}
# finger bend at each of the two finger joints, degrees: closed round a handle or band, flat on the floor or bench, else relaxed
GRIP = {"pushup": 85, "ohp": 85, "row": 85, "curl": 85, "rdl": 85, "pullapart": 85, "incline": -12, "sideplank": {"L": 20, "R": -12}}
# (-12 straightens the rest curl so flat fingers lie on the bench: at 0 the tips sank 24 mm into it, 12 Dec)
TWIST = {"l": (-10, 170), "r": (-170, 10)}      # degrees; positive turns the left palm inwards (pronation), negative the right
K = (RIG["thigh"] + RIG["shin"]) / (LEN["thigh"] + LEN["shin"])      # authored metres -> rig metres

unit = lambda v: v / max(np.linalg.norm(v), 1e-9)
def frame3(u, v):
    u = unit(u); v = unit(v - u * (v @ u)); return np.column_stack([u, v, np.cross(u, v)])
def reach(start, target, a, b, pole):
    to = target - start; want = np.linalg.norm(to); d = min(max(want, abs(a - b) + 1e-4), a + b - 1e-4)
    di = to / want; along = (a * a - b * b + d * d) / (2 * d); out = math.sqrt(max(a * a - along * along, 0))
    side = unit(pole - di * (pole @ di))
    return start + di * along + side * out, start + di * d, want - d
def hinge(line, pole):
    line = unit(line); p = pole - line * (pole @ line); return unit(np.cross(line, p))

FWD0, BACK0, LEFT0 = np.array([0, -1.0, 0]), np.array([0, 1.0, 0]), np.array([1.0, 0, 0])
TRUNK0 = frame3(SM0 - R0["hipmid"], LEFT0)
REST = {}
for s in "lr":
    a_leg = hinge(R0[f"ankle.{s}"] - R0[f"hip.{s}"], FWD0); a_arm = hinge(R0[f"wrist.{s}"] - R0[f"shoulder.{s}"], BACK0); REST[f"a_arm.{s}"] = a_arm
    REST[f"thigh.{s}"] = frame3(R0[f"knee.{s}"] - R0[f"hip.{s}"], a_leg)
    REST[f"shin.{s}"] = frame3(R0[f"ankle.{s}"] - R0[f"knee.{s}"], a_leg)
    REST[f"foot.{s}"] = frame3(R0[f"ball.{s}"] - R0[f"ankle.{s}"], R0[f"knee.{s}"] - R0[f"ankle.{s}"])
    REST[f"upperarm.{s}"] = frame3(R0[f"elbow.{s}"] - R0[f"shoulder.{s}"], a_arm)

def rot_about(axis, ang):
    return np.array(Matrix.Rotation(ang, 3, Vector(unit(axis).tolist())))
def palm_at(s, th):
    """Rest-pose palm point once the radius has turned th radians about its axis."""
    return R0[f"radhead.{s}"] + rot_about(R0[f"ulnhead.{s}"] - R0[f"radhead.{s}"], th) @ (R0[f"palm.{s}"] - R0[f"radhead.{s}"])
def wrist_at(s, th):
    return R0[f"radhead.{s}"] + rot_about(R0[f"ulnhead.{s}"] - R0[f"radhead.{s}"], th) @ (R0[f"wrist.{s}"] - R0[f"radhead.{s}"])
def spec_of(S):
    spec = PALMS.get(ID); return spec.get(S) if isinstance(spec, dict) else spec
def palm_goal(S, R):
    spec = spec_of(S)
    if spec is None or spec.startswith("flat"):
        return None
    lat, fwd = R @ LEFT0, R @ FWD0
    return {"down": np.array([0, 0, -1.0]), "up": np.array([0, 0, 1.0]), "forward": fwd, "back": -fwd, "medial": -lat if S == "L" else lat}[spec]
def flat_hand(S, s, R):
    """World rotation for a hand lying flat (palm down), fingers along the floor towards the head or the front."""
    spec = spec_of(S)
    if not (spec or "").startswith("flat"):
        return None
    d = R @ (unit(SM0 - R0["hipmid"]) if spec.endswith("head") else FWD0); d = unit(np.array([d[0], d[1], 0.0]))
    d0 = unit(R0[f"knuckle.{s}"] - R0[f"wrist.{s}"])
    return frame3(d, np.array([0, 0, -1.0])) @ frame3(d0, FWD0).T

# ---------- 1. which limb ends stay put: those get one fixed correction, the rest keep their authored offset ----------
def planted(key):
    return all(np.linalg.norm(f[key] - fr[0][key]) < 1e-3 for f in fr)
PLANT = {k: planted(k) for k in ("hL", "hR", "fL", "fR")}

def trunk(f):
    spine = unit(f["chest"] - f["P"]); R = frame3(spine, f["lat"]) @ TRUNK0.T
    Rn = frame3(unit(f["head"] - f["chest"]), f["lat"]) @ TRUNK0.T
    return R, Rn

def solve(f, c0, prev, fixed=None):
    """Rig joint positions and bone rotations (armature space) for one authored frame. prev: last frame's forearm twist.
    fixed: the twist to use ({"L": rad, "R": rad}); without it, tw returns the twist each side asks for (or None)."""
    R, Rn = trunk(f); P = K * f["P"]
    j, rot, miss, tw = {"hipmid": P}, {"trunk": R, "neck": Rn}, {}, {}
    gird = {"L": 0.0, "R": 0.0}
    for S, s in (("L", "l"), ("R", "r")):
        hp = P + R @ (R0[f"hip.{s}"] - R0["hipmid"]); sh = P + R @ (R0[f"shoulder.{s}"] - R0["hipmid"])
        ft = K * f["f" + S] + c0["f" + S] if PLANT["f" + S] else hp + K * (f["f" + S] - f["hp" + S])
        ht = K * f["h" + S] + c0["h" + S] if PLANT["h" + S] else sh + K * (f["h" + S] - f["sh" + S])
        kpole, epole = f["k" + S], f["e" + S]      # poses.js gives these as bend directions (knee and elbow hints), not places
        Rg = R
        if GIRDLE:
            # scapulohumeral rhythm, simplified: past 90 degrees of arm elevation the girdle turns up a third as far (30 at
            # 180), lifting the shoulder. Below 90 it stays with the chest, so clips with lower arms are unchanged.
            # Without it the overhead press pulled the arms away from the trunk (4303 torn edges, 12 Dec).
            sc = P + R @ (R0[f"sc.{s}"] - R0["hipmid"])
            el0, _, _ = reach(sh, ht, RIG["upper"], RIG["fore"], epole)
            down = R @ unit(R0["hipmid"] - SM0)
            elev = math.degrees(math.acos(np.clip(unit(el0 - sh) @ down, -1, 1)))
            g = math.radians(min(max((elev - 90) / 3, 0), 30))
            if g > 0:
                v = sh - sc; ax = unit(np.cross(v, -down)); Rgl = rot_about(ax, g)
                sh2 = sc + Rgl @ v
                if not PLANT["h" + S]:
                    ht = ht + (sh2 - sh)               # the hand keeps its place relative to the shoulder
                sh, Rg = sh2, Rgl @ R
            gird[S] = math.degrees(g)
        rot[f"girdle.{s}"] = Rg
        kn, an, miss["f" + S] = reach(hp, ft, RIG["thigh"], RIG["shin"], kpole)
        goal, Rh_flat = palm_goal(S, R), flat_hand(S, s, R)
        u0 = R0[f"ulnhead.{s}"] - R0[f"radhead.{s}"]
        th = fixed[S] if fixed else prev[S]
        if fixed is None and goal is None and Rh_flat is None:
            th = 0.0
        want = None                               # the twist this frame asks for (None: the palm goal lies along the forearm)
        for _ in range(4):                       # the twist moves the palm, so solve the arm and the twist together
            if Rh_flat is None:
                pr = palm_at(s, th)
                el, pa, miss["h" + S] = reach(sh, ht, RIG["upper"], float(np.linalg.norm(pr - R0[f"elbow.{s}"])), epole)
                a_arm = hinge(pa - sh, epole)
                Rf = frame3(pa - el, a_arm) @ frame3(pr - R0[f"elbow.{s}"], REST[f"a_arm.{s}"]).T
            else:                                # flat hand: reach the wrist, so the palm lands on the authored hand point
                wr0 = wrist_at(s, th); wt = ht - Rh_flat @ (R0[f"palm.{s}"] - R0[f"wrist.{s}"])
                el, wr, miss["h" + S] = reach(sh, wt, RIG["upper"], float(np.linalg.norm(wr0 - R0[f"elbow.{s}"])), epole)
                a_arm = hinge(wr - sh, epole)
                Rf = frame3(wr - el, a_arm) @ frame3(wr0 - R0[f"elbow.{s}"], REST[f"a_arm.{s}"]).T
                pa = wr + Rh_flat @ (R0[f"palm.{s}"] - R0[f"wrist.{s}"])
            if fixed is not None or (goal is None and Rh_flat is None):
                break
            u = unit(Rf @ u0)
            if Rh_flat is None:                  # turn the palm towards the goal
                a = Rf @ FWD0; b = goal
            else:                                # turn the wrist's bending axis to the flat hand's, so the wrist only bends back
                lat0 = np.cross(unit(R0[f"knuckle.{s}"] - R0[f"wrist.{s}"]), FWD0); a = Rf @ lat0; b = Rh_flat @ lat0
            a = a - u * (a @ u); b = b - u * (b @ u)
            if np.linalg.norm(b) < 0.25:
                want = None; break
            t = math.atan2(u @ np.cross(a, b), a @ b); t += 2 * math.pi * round((th - t) / (2 * math.pi))
            lo_, hi_ = (math.radians(x) for x in TWIST[s]); t = min(max(t, lo_), hi_); want = t
            if abs(t - th) < 1e-5:
                break
            th = t
        tw[S] = th if fixed is not None else want
        a_leg = hinge(an - hp, kpole)
        toe = an + K * f["toe" + S]
        rot[f"thigh.{s}"] = frame3(kn - hp, a_leg) @ REST[f"thigh.{s}"].T
        rot[f"shin.{s}"] = frame3(an - kn, a_leg) @ REST[f"shin.{s}"].T
        rot[f"foot.{s}"] = frame3(toe - an, kn - an) @ REST[f"foot.{s}"].T
        rot[f"upperarm.{s}"] = frame3(el - sh, a_arm) @ REST[f"upperarm.{s}"].T
        rot[f"forearm.{s}"] = Rf
        rot[f"radius.{s}"] = Rr = rot_about(Rf @ u0, th) @ Rf
        rot[f"hand.{s}"] = Rh = Rh_flat if Rh_flat is not None else Rr
        g = GRIP.get(ID, 20); g = math.radians(g.get(S, 20) if isinstance(g, dict) else g)
        ax = Rh @ np.cross(unit(R0[f"pip.{s}"] - R0[f"knuckle.{s}"]), FWD0)      # bends the fingers towards the palm
        rot[f"finger1.{s}"] = rot_about(ax, g) @ Rh; rot[f"finger2.{s}"] = rot_about(ax, 2 * g) @ Rh
        # where a handle or band sits in the closed hand: inside the hook of the fingers, just short of the knuckles, on the palm side
        kn0 = R0[f"knuckle.{s}"]; hd0 = unit(kn0 - R0[f"wrist.{s}"])
        j[f"grip.{s}"] = pa + Rh @ (kn0 - R0[f"palm.{s}"] - 0.02 * hd0 + 0.024 * FWD0)
        j.update({f"hip.{s}": hp, f"shoulder.{s}": sh, f"knee.{s}": kn, f"ankle.{s}": an, f"elbow.{s}": el, f"palm.{s}": pa, f"toe.{s}": toe})
    j["twist"] = np.array([tw["L"] or 0.0, tw["R"] or 0.0, 0.0]); j["girdle"] = np.array([gird["L"], gird["R"], 0.0])
    return j, rot, miss, tw

# fixed corrections for planted ends, worked out on frame 0 (the authored end, moved with its joint)
R_, _ = trunk(fr[0]); P_ = K * fr[0]["P"]
c0 = {}
for S, s in (("L", "l"), ("R", "r")):
    c0["f" + S] = P_ + R_ @ (R0[f"hip.{s}"] - R0["hipmid"]) - K * fr[0]["hp" + S]
    c0["h" + S] = P_ + R_ @ (R0[f"shoulder.{s}"] - R0["hipmid"]) - K * fr[0]["sh" + S]

PARENT = {"pelvis": None, "lowerback": "pelvis", "spine": "lowerback", "chest": "spine", "neck": "chest", "head": "neck"}
WORLD = {"pelvis": "trunk", "lowerback": "trunk", "spine": "trunk", "chest": "trunk", "neck": "neck", "head": "neck"}
for s in "lr":
    PARENT.update({f"thigh.{s}": "pelvis", f"shin.{s}": f"thigh.{s}", f"foot.{s}": f"shin.{s}",
                   f"upperarm.{s}": f"girdle.{s}" if GIRDLE else "chest", f"forearm.{s}": f"upperarm.{s}", f"radius.{s}": f"forearm.{s}", f"hand.{s}": f"radius.{s}",
                   f"finger1.{s}": f"hand.{s}", f"finger2.{s}": f"finger1.{s}"})
    WORLD.update({f"thigh.{s}": f"thigh.{s}", f"shin.{s}": f"shin.{s}", f"foot.{s}": f"foot.{s}",
                  f"upperarm.{s}": f"upperarm.{s}", f"forearm.{s}": f"forearm.{s}", f"radius.{s}": f"radius.{s}", f"hand.{s}": f"hand.{s}",
                  f"finger1.{s}": f"finger1.{s}", f"finger2.{s}": f"finger2.{s}"})
    if GIRDLE:
        PARENT[f"girdle.{s}"] = "chest"; WORLD[f"girdle.{s}"] = f"girdle.{s}"
ML = {b: np.array(B[b].matrix_local.to_3x3()) for b in PARENT}

bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
# forearm twist in two passes: ask each frame what twist it wants, fill frames where the goal runs along the forearm from
# their neighbours (round the loop, so the last frame meets the first), smooth single-frame jitter, then solve with it.
# One pass snapped the incline's forearm from 0 to 146 degrees in six frames and left the loop 135 degrees apart.
asked, prev = {"L": [], "R": []}, {"L": 0.0, "R": 0.0}
for f in fr:
    _, _, _, w = solve(f, c0, prev)
    for S in "LR":
        asked[S].append(w[S]);  prev[S] = w[S] if w[S] is not None else prev[S]
def settle(vals):
    n = len(vals); known = [i for i, v in enumerate(vals) if v is not None]
    if not known:
        return [0.0] * n
    out = list(vals)
    for k, i in enumerate(known):
        j_ = known[(k + 1) % len(known)]; gap = (j_ - i) % n or n
        for d in range(1, gap):
            out[(i + d) % n] = vals[i] + (vals[j_] - vals[i]) * d / gap
    # 9-frame mean: 5 frames left the snow angel's forearm turning 14 degrees in one frame as the arms swept (13 Dec)
    return [sum(out[(i + d) % n] for d in range(-4, 5)) / 9 for i in range(n)]
TW = {S: settle(asked[S]) for S in "LR"}
# a planted hand the straight arm cannot reach (the flat hand moves the wrist target) is moved in along the arm by the worst
# miss, so it stays put on its bench or floor every frame instead of hovering at full stretch (incline missed by 34 mm)
for _ in range(3):
    sols = [solve(f, c0, None, {S: TW[S][i] for S in "LR"}) for i, f in enumerate(fr)]
    moved = False
    for S, s in (("L", "l"), ("R", "r")):
        if not PLANT["h" + S]:
            continue
        k = max(range(N), key=lambda i: sols[i][2]["h" + S])
        if sols[k][2]["h" + S] > 0.002:
            jk = sols[k][0]; c0["h" + S] = c0["h" + S] - sols[k][2]["h" + S] * unit(jk[f"palm.{s}"] - jk[f"shoulder.{s}"]); moved = True
    if not moved:
        break
if moved:
    sols = [solve(f, c0, None, {S: TW[S][i] for S in "LR"}) for i, f in enumerate(fr)]
JOINTS, MISS = [], []
for i, f in enumerate(fr):
    j, rot, miss, _ = sols[i]; JOINTS.append(j); MISS.append(max(abs(v) for v in miss.values()))
    for b, p in PARENT.items():
        Rb = rot[WORLD[b]]; Rp = rot[WORLD[p]] if p else np.eye(3)
        basis = ML[b].T @ Rp.T @ Rb @ ML[b]
        pose[b].rotation_quaternion = Matrix(basis.tolist()).to_quaternion()
        pose[b].keyframe_insert("rotation_quaternion", frame=i)
    pose["pelvis"].location = Vector((ML["pelvis"].T @ (j["hipmid"] - R0["hipmid"])).tolist())
    pose["pelvis"].keyframe_insert("location", frame=i)
tws = np.degrees(np.array([j["twist"][:2] for j in JOINTS])); gds = np.array([j["girdle"][:2] for j in JOINTS])
print("POSED", N, "frames, worst reach miss", round(max(MISS) * 1000, 1), "mm, planted", PLANT, "forearm twist deg L/R",
      tws.min(0).round(0).tolist(), tws.max(0).round(0).tolist(), "girdle lift deg max L/R", gds.max(0).round(1).tolist(), round(time.time() - T0), "s")

# ---------- 2. roles from muscles.js, by label and side ----------
labels = {m["blender"]: (m["label"], m["side"]) for m in json.load(open(os.path.join(PAGE, "model", "muscles.json")))}
parts = demo["parts"]; CODE = {"p": 2, "s": 1}
roles = {0: 0, 1: 0, 2: 0}
for ob in bpy.data.objects:
    if ob.type == "MESH" and "role" in ob.keys():
        lab, side = labels.get(ob.name, (None, None))
        r = CODE.get(parts.get(f"{lab}|{side}") or parts.get(lab), 0) if lab else 0
        ob["role"] = r; roles[r] += 1
print("ROLES", ID, roles)

# ---------- 3. muscle colour: main red, helping amber, the rest plain tissue (the page's --prim and --sec) ----------
m = bpy.data.materials["sq_Muscle"]; nt = m.node_tree; Lk = nt.links.new
from_role = lambda n: any(l.from_node.type == "ATTRIBUTE" and l.from_node.attribute_name == "role" for l in n.inputs[0].links)
for n in [n for n in nt.nodes if n.type == "HUE_SAT" or (n.type == "MAP_RANGE" and from_role(n))]:
    nt.nodes.remove(n)                                    # the old brightness-only role shading
ramp = next(n for n in nt.nodes if n.type == "VALTORGB" and n.color_ramp.elements[0].color[0] < 0.2)
role = next(n for n in nt.nodes if n.type == "ATTRIBUTE" and n.attribute_name == "role")
bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
fac = ramp.inputs["Fac"].links[0].from_socket
# main and helping colours, set by measuring the render (tools/check_colours.py): with the base's wet coat at 0.45 and the
# first red, main muscles read as pink (saturation 0.36, 13% of pixels red); this red with the coat at 0.15 reads 78% red
PAL = {2: [(0.25, (0.198, 0.0027, 0.0023)), (0.5, (0.504, 0.0081, 0.0063)), (0.78, (0.90, 0.0225, 0.0158))],
       1: [(0.25, (0.20, 0.068, 0.0032)), (0.5, (0.40, 0.152, 0.008)), (0.78, (0.64, 0.272, 0.02))],
       0: [(0.25, (0.06, 0.03, 0.027)), (0.5, (0.13, 0.07, 0.062)), (0.78, (0.24, 0.13, 0.115))]}
def set_ramp(rp, stops):
    el = rp.color_ramp.elements
    while len(el) > 2:
        el.remove(el[-1])
    el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1); el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, col in stops[1:-1]:
        el.new(p).color = (*col, 1)
ramps = {}
for r, stops in PAL.items():
    rp = ramp if r == 2 else nt.nodes.new("ShaderNodeValToRGB"); set_ramp(rp, stops); Lk(fac, rp.inputs["Fac"]); ramps[r] = rp
    rp.name = rp.label = f"role{r}"
col = ramps[0].outputs["Color"]
for r in (1, 2):
    cmp_ = nt.nodes.new("ShaderNodeMath"); cmp_.operation = "COMPARE"; cmp_.inputs[1].default_value = r; cmp_.inputs[2].default_value = 0.5
    Lk(role.outputs["Fac"], cmp_.inputs[0])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"
    Lk(cmp_.outputs[0], mx.inputs["Factor"]); Lk(col, mx.inputs[6]); Lk(ramps[r].outputs["Color"], mx.inputs[7]); col = mx.outputs[2]
Lk(col, bsdf.inputs["Base Color"])
bsdf.inputs["Coat Weight"].default_value = 0.15           # a lighter wet sheen, so the role colours are not washed out

# ---------- 4. floor: shift every frame so the lowest point of the body touches it ----------
skinned = [o for o in scene.objects if o.type == "MESH" and o.modifiers.get("Armature")]
zfloor = bpy.data.objects["Floor"].data.vertices[0].co.z
lows, cloud = [], []
for i in range(N):
    scene.frame_set(i); dg = bpy.context.evaluated_depsgraph_get(); pts = []
    for o in skinned:
        me = o.evaluated_get(dg).data; a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", a); pts.append(a.reshape(-1, 3))
    P = np.vstack(pts); lows.append(float(P[:, 2].min())); cloud.append(P[::25].copy())
shift = [zfloor - z for z in lows]
for i in range(N):
    scene.frame_set(i)
    loc = Vector(pose["pelvis"].location) + Matrix(ML["pelvis"].T.tolist()) @ Vector((0, 0, shift[i]))
    pose["pelvis"].location = loc; pose["pelvis"].keyframe_insert("location", frame=i)
    cloud[i][:, 2] += shift[i]
    for k in JOINTS[i]:
        if k not in ("twist", "girdle"):
            JOINTS[i][k] = JOINTS[i][k] + np.array([0, 0, shift[i]])
CLOUD = np.vstack(cloud)
print("FLOOR shift mm min/max", round(min(shift) * 1000, 1), round(max(shift) * 1000, 1), round(time.time() - T0), "s")

# ---------- 5. props: band, push-up handles, bench (neutral slate, never red or amber) ----------
def mat(name, rgb, rough):
    mt = bpy.data.materials.new("sq_" + name); mt.use_nodes = True
    b = mt.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    return mt
fig = rig.users_collection[0]
def mesh_obj(name, bm, material):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(material)
    ob = bpy.data.objects.new(name, me); fig.objects.link(ob); return ob
def box(name, lo, hi, material):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector([(lo[i] + hi[i]) / 2 + v.co[i] * (hi[i] - lo[i]) for i in range(3)])
    return mesh_obj(name, bm, material)
def tube(name, a, b, r, material):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=r, depth=1.0)
    d = Vector((b - a).tolist()); q = d.to_track_quat("Z", "Y")
    for v in bm.verts:
        v.co = Vector(((a + b) / 2).tolist()) + q @ Vector((v.co.x, v.co.y, v.co.z * d.length))
    return mesh_obj(name, bm, material)

PROP = mat("Prop", (0.09, 0.11, 0.13), 0.55); BAND = mat("Band", (0.17, 0.22, 0.28), 0.6)
j0 = JOINTS[0]
along = unit(np.array([*(j0["shoulder.l"] + j0["shoulder.r"] - j0["hip.l"] - j0["hip.r"])[:2], 0]))   # body axis on the floor
if "handles" in demo["props"]:
    for s in "lr":
        p = j0[f"grip.{s}"]; top = p[2]; a, b = p - along * 0.065, p + along * 0.065
        box(f"handle_base.{s}", [p[0] - 0.05, p[1] - 0.05, zfloor], [p[0] + 0.05, p[1] + 0.05, zfloor + 0.012], PROP)
        tube(f"handle_grip.{s}", np.array([*a[:2], top]), np.array([*b[:2], top]), 0.013, PROP)
        for e in (a, b):
            tube(f"handle_post.{s}", np.array([*e[:2], zfloor]), np.array([*e[:2], top]), 0.011, PROP)
if "bench" in demo["props"]:
    # palm point to bench top: the palm skin sits 41 mm below the palm point (22 mm sank palms 19 mm, 14 mm sank them 27 mm,
    # check_pose 12 Dec), so the top goes 40 mm down and the hands rest on it
    pm = (j0["palm.l"] + j0["palm.r"]) / 2; top = pm[2] - 0.040; side = unit(np.cross(along, [0, 0, 1]))
    c = pm[:2] + along[:2] * 0.20; half = abs(side[:2]) * 0.45 + abs(along[:2]) * 0.22
    box("bench", [c[0] - half[0], c[1] - half[1], zfloor], [c[0] + half[0], c[1] + half[1], top], PROP)
BAND_END = {"haL": "hand.l", "haR": "hand.r"}
def hand_empty(bone):
    s = bone[-1]; e = bpy.data.objects.new(f"band_{bone}", None); fig.objects.link(e)
    e.parent = rig; e.parent_type = "BONE"; e.parent_bone = bone
    scene.frame_set(0); bpy.context.view_layer.update()
    e.matrix_world = Matrix.Translation(Vector(JOINTS[0][f"grip.{s}"].tolist())); return e
def floor_empty(s):
    e = bpy.data.objects.new(f"band_foot.{s}", None); fig.objects.link(e)
    mid = (JOINTS[0][f"ankle.{s}"] + JOINTS[0][f"toe.{s}"]) / 2; e.location = (mid[0], mid[1], zfloor + 0.006); return e
for a_key, b_key in demo["band"]:
    if a_key.startswith("an"):
        A, Bn = floor_empty(a_key[-1].lower()), hand_empty(BAND_END[b_key])
    else:
        A, Bn = hand_empty(BAND_END[a_key]), hand_empty(BAND_END[b_key])
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.006, radius2=0.006, depth=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x, v.co.z + 0.5, v.co.y))                # along +Y, from 0 to 1
    ob = mesh_obj(f"band_{a_key}", bm, BAND)
    c1 = ob.constraints.new("COPY_LOCATION"); c1.target = A
    c2 = ob.constraints.new("STRETCH_TO"); c2.target = Bn; c2.rest_length = 1.0; c2.volume = "NO_VOLUME"

# ---------- 6. camera: the view that shows the most main (x2) and helping muscle, framed on all the body sweeps ----------
for o in [o for o in fig.objects if o.type == "MESH" and o.name.startswith(("handle", "bench"))]:
    CLOUD = np.vstack([CLOUD, [np.array(o.matrix_world @ Vector(c)) for c in o.bound_box]])
lo, hi = CLOUD.min(0), CLOUD.max(0); centre = (lo + hi) / 2
cam = bpy.data.objects["cam_main"]; cd = cam.data; cd.lens = 85; cd.sensor_width = 36; cd.sensor_fit = "AUTO"
r = scene.render
for nm in ("cam_front", "cam_back", "cam_right", "cam_left"):
    bpy.data.objects.remove(bpy.data.objects[nm], do_unlink=True)
def aim(o, pos, tgt):
    o.location = Vector(pos.tolist()); o.rotation_euler = Vector((tgt - pos).tolist()).to_track_quat("-Z", "Y").to_euler()
def fit(view):
    aim(cam, centre + view * 6, centre); bpy.context.view_layer.update()
    rel = (CLOUD - centre) @ np.array(cam.matrix_world.to_3x3())               # camera axes: x right, y up, z towards the camera
    ext = np.abs(rel[:, :2]).max(0) * 1.08 + 0.03
    aspect = min(max(ext[0] / ext[1], 0.6), 2.0)
    w = int(round(math.sqrt(1.0e6 * aspect) / 2) * 2); h = int(round(math.sqrt(1.0e6 / aspect) / 2) * 2)
    t = math.tan(math.atan(18 / 85)); tx, ty = (t, t * h / w) if w >= h else (t * w / h, t)
    dist = float(max(((np.abs(rel[:, 0]) * 1.08 + 0.03) / tx + rel[:, 2]).max(), ((np.abs(rel[:, 1]) * 1.08 + 0.03) / ty + rel[:, 2]).max()))
    aim(cam, centre + view * dist, centre); r.resolution_x, r.resolution_y = w, h
    return dist, w, h
sys.dont_write_bytecode = True   # no __pycache__ in the page folder
sys.path.insert(0, HERE)
from masks import Masks
# start from figure.js's teaching view for this demo, so the form still reads, and turn up to 30 degrees towards the worked
# muscles only when that shows clearly more of them (20%). 90 degrees let the push-up swing round to a head-on view.
lying = (hi - lo)[2] < 0.9
az_def = math.degrees(math.atan2(demo["view"][1], demo["view"][0]))
# a high view (1.0 rad, 57 degrees down) suits lying demos whose limbs sweep along the floor (the snow angel), but it hides
# up-and-down movement: the Y-raise lift and the hollow hold's shape vanished in it (12 Dec). Measure where the limb ends travel.
ends = np.array([[JOINTS[i][k] for k in ("palm.l", "palm.r", "ankle.l", "ankle.r")] for i in range(N)])     # (N, 4, 3)
span = ends.max(0) - ends.min(0)
vert, horiz = float(span[:, 2].max()), float(np.linalg.norm(span[:, :2], axis=1).max())
high = lying and vert < 0.4 * horiz      # hollow hold: 0.32 up against 0.58 along still lost its shape at 0.6
print("MOTION vertical travel", round(vert, 3), "m, along the floor", round(horiz, 3), "m, high view", "allowed" if high else "not used")
cands = [(round(az_def + d) % 360, el) for el in ((0.2, 0.55, 1.0) if high else (0.2, 0.55)) for d in (-30, 0, 30)]
probe = sorted({N // 4, N // 2})
scores = []
tmp = os.path.join(os.path.dirname(os.path.abspath(OUT)), f".{ID}-probe.png")
with Masks(scene) as mk:
    for az, el in cands:
        v = np.array([math.cos(el) * math.cos(math.radians(az)), math.cos(el) * math.sin(math.radians(az)), math.sin(el)])
        fit(v); c = [mk.render(f, tmp, pct=20) for f in probe]
        scores.append((sum(2 * int((x == 2).sum()) + int((x == 1).sum()) for x in c), az, el))
os.remove(tmp)
best, az, el = max(scores)
home = max(sc_ for sc_ in scores if sc_[1] == round(az_def) % 360)
if best < 1.2 * home[0]:
    best, az, el = home
view = np.array([math.cos(el) * math.cos(math.radians(az)), math.cos(el) * math.sin(math.radians(az)), math.sin(el)])
dist, w, h = fit(view)
print("VIEW best azimuth", az, "elevation", el, "score", best, "of", sorted(scores, reverse=True)[:4], round(time.time() - T0), "s")
az0 = math.atan2(-0.5, -math.sin(math.radians(60)))                              # the squat camera these lights were set for
Rz = Matrix.Rotation(math.atan2(view[1], view[0]) - az0, 3, "Z")
for nm, pos in (("Key", (0.8, -4.2, 3.0)), ("RimA", (-2.6, 3.4, 2.6)), ("RimB", (3.0, 3.0, 2.2)), ("Fill", (-4.5, -2.5, 0.9))):
    p = Rz @ Vector((pos[0], pos[1], pos[2] - 0.9)) + Vector(centre.tolist())
    aim(bpy.data.objects[nm], np.array(p), centre)
scene.frame_start, scene.frame_end = 0, N - 1; r.fps = FPS

# ---------- 7. frames that repeat an earlier pose are copied at render time, not rendered again ----------
sig, dup = {}, []
for i in range(N):
    key = tuple(np.round(np.concatenate([np.concatenate([JOINTS[i][k] for k in sorted(JOINTS[i])])]), 6))
    dup.append(sig.setdefault(key, i))
scene["dup"] = dup; scene["clip_id"] = ID
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version = 0      # no .blend1 copy: the disk is nearly full
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
rep = dict(id=ID, frames=N, fps=FPS, unique=len(set(dup)), K=K, rig=RIG, planted=PLANT, roles=roles, reach_miss_mm=round(max(MISS) * 1000, 2),
           floor_shift_mm=[round(min(shift) * 1000, 1), round(max(shift) * 1000, 1)], resolution=[w, h], camera_distance_m=round(dist, 2),
           view_azimuth_elevation=[az, el], view_scores=sorted(scores, reverse=True)[:6], mirror=demo["mirror"], props=demo["props"], band=demo["band"])
json.dump(rep, open(os.path.splitext(OUT)[0] + "-report.json", "w"), indent=1)
print("SAVED", OUT, rep, round(time.time() - T0), "s")
