# Loop check on rendered frames (PNG, RGBA): the seam (last frame to first) must be no bigger than
# an ordinary step, and the clip must really move and really contain the figure.
#   python3 tools/check_loop.py FRAMES_DIR [--bottom N]
import sys, glob, os
import numpy as np
from PIL import Image

if "--video" in sys.argv:  # the shipped MP4: its last frame must match its first apart from codec grain
    import subprocess       #   python3 tools/check_loop.py --video clips/squat-dark.mp4
    v = sys.argv[sys.argv.index("--video") + 1]
    n = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries",
                            "stream=nb_read_frames", "-of", "csv=p=0", v], capture_output=True, text=True).stdout)
    grab = lambda k: np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", v, "-vf", f"select=eq(n\\,{k})", "-frames:v", "1",
                                                   "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout, np.uint8)
    a, z = grab(0).astype(np.int16), grab(n - 1).astype(np.int16)
    if not a.size or a.size != z.size:
        sys.exit(f"FAIL could not read frames 0 and {n - 1} of {v}")
    a, z = a.reshape(-1, 3), z.reshape(-1, 3)
    fig = (a[:, 0] > a[:, 2] + 4) | (z[:, 0] > z[:, 2] + 4)   # figure pixels lean red; the dark backdrop leans blue, white is neutral
    frac = float((np.abs(a - z).max(1)[fig] > 16).mean())
    # unit: share of figure pixels. Two keyframes of the same picture differ on 0.87% (the codec's own grain, crf 18);
    # the first encode, which let the end hold copy a moving frame, popped on 4.85%.
    # a clip that keeps moving through the loop point (no end hold, e.g. the pull-apart) differs there by one ordinary step,
    # so compare the seam with the steps beside it too: a pop is a seam step clearly bigger than its neighbours
    def step(p, q):
        p, q = p.reshape(-1, 3), q.reshape(-1, 3); m = (p[:, 0] > p[:, 2] + 4) | (q[:, 0] > q[:, 2] + 4)
        return float((np.abs(p - q).max(1)[m] > 16).mean())
    # with an end hold one neighbour is still (under 1%): keep the 2% limit. Only a loop moving on both sides of the seam
    # may differ there by up to 1.5x its bigger neighbouring step (the pull-apart turns at its loop point)
    # steps one frame away from the seam, so a planted or real pop at frame n-1 cannot widen its own limit
    s1, s2 = step(grab(n - 3).astype(np.int16), grab(n - 2).astype(np.int16)), step(grab(1).astype(np.int16), grab(2).astype(np.int16))
    beside = max(s1, s2) if min(s1, s2) > 0.01 else 0.0
    limit = max(0.02, 1.5 * beside)
    print(f"{v}: {n} frames, last vs first: {frac:.2%} of figure pixels ({fig.mean():.1%} of the frame) differ by more than 16 levels"
          f" (limit {limit:.2%}: 2%, or 1.5x the bigger step beside a moving seam, {beside:.2%})")
    fails = [] if frac <= limit else ["the loop point pops; put a keyframe where the end hold starts (tools/encode_clip.py)"]
    # the video's outer pixels must be the page's panel colour, or the stage shows a seam round the clip
    import re
    light, dark = re.findall(r"--panel:#([0-9a-f]{6})", open(os.path.join(os.path.dirname(__file__), "..", "index.html")).read())[:2]
    panel = np.array([int((dark if "-dark" in v else light)[i:i + 2], 16) for i in (0, 2, 4)])
    W, H = (int(x) for x in subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                                            "-of", "csv=p=0", v], capture_output=True, text=True).stdout.split(","))
    off = 0
    for k in range(0, n, 10):
        f = grab(k).reshape(H, W, 3).astype(np.int16)
        off = max(off, int(np.abs(np.concatenate([f[0], f[-1], f[:, 0], f[:, -1]]) - panel).max()))
    print(f"border vs panel #{dark if '-dark' in v else light}: worst {off} levels (limit 3)")
    if off > 3: fails.append("the clip's edge does not match the panel colour, so the stage shows a seam")
    print("FAIL: " + "; ".join(fails) if fails else "PASS")
    sys.exit(1 if fails else 0)
d = sys.argv[1]
files = sorted(glob.glob(os.path.join(d, "f_*.png")))
if len(files) < 10:
    sys.exit(f"FAIL only {len(files)} frames in {d}")
if "--self-test" in sys.argv:  # prove the check fails on a loop cut mid-move (a seam jump) and on an empty render
    import subprocess, tempfile, shutil
    cut = (int(sys.argv[sys.argv.index("--bottom") + 1]) if "--bottom" in sys.argv else int(len(files) * 0.54)) + 12
    with tempfile.TemporaryDirectory() as t:
        for case in ("seam", "empty"):
            c = os.path.join(t, case); os.makedirs(c)
            for k, f in enumerate(files[:cut] if case == "seam" else files):
                dst = os.path.join(c, os.path.basename(f))
                if case == "empty": Image.new("RGBA", Image.open(f).size).save(dst)
                else: shutil.copy(f, dst)
            r = subprocess.run([sys.executable, __file__, c], capture_output=True, text=True)
            print(f"self-test {case}: exit {r.returncode}, {r.stdout.strip().splitlines()[-1]}")
            if r.returncode != 1: sys.exit(f"self-test {case} did not fail")
img = [np.asarray(Image.open(f).convert("RGBA"), dtype=np.float32) / 255 for f in files]
lum = [i[..., :3].mean(2) * i[..., 3] for i in img]          # premultiplied brightness
steps = [float(np.abs(lum[k + 1] - lum[k]).mean()) for k in range(len(lum) - 1)]
seam = float(np.abs(lum[0] - lum[-1]).mean())
cover = min(float((i[..., 3] > 0.5).mean()) for i in img)
travel = max(float(np.abs(l - lum[0]).mean()) for l in lum[::3])   # how far the pose gets from the first frame
med, mx = float(np.median(steps)), max(steps)
near = max(steps[0], steps[-1])   # the seam should look like the steps either side of it (zero in a hold)
fails = []
if seam > max(1.5 * near, 1e-4): fails.append(f"seam jump {seam:.5f} is bigger than the steps beside it ({near:.5f})")
if travel < 0.002: fails.append("no frame differs much from the first: is it moving?")
if cover < 0.03: fails.append("figure covers under 3% of some frame")
print(f"frames {len(img)}  seam {seam:.5f}  beside it {near:.5f}  step median {med:.5f}  step max {mx:.5f}  furthest from first {travel:.5f}  min cover {cover:.3f}")
print("FAIL: " + "; ".join(fails) if fails else "PASS")
sys.exit(1 if fails else 0)
