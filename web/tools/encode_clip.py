# Put a clip's transparent frames on a soft backdrop and write the page's clip files.
#   python3 tools/encode_clip.py FRAMES_DIR OUT_DIR --name ID [--fps 30] [--poster N]
# Writes NAME-dark.mp4 / NAME-light.mp4 (H.264, plays in every browser) and a poster JPEG for each, one per page
# theme, so the clip sits on the panel colour instead of a box. The poster is the frame furthest from the first
# (the bottom of a squat, the top of a bridge) unless --poster names one; reduced motion shows only it.
import sys, os, glob, subprocess, tempfile
import numpy as np
from PIL import Image

frames, out = sys.argv[1], sys.argv[2]
arg = lambda flag, default: sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else default
fps, name, poster = arg("--fps", "30"), arg("--name", None), arg("--poster", None)
if not name:
    sys.exit("--name is required")
files = sorted(glob.glob(os.path.join(frames, "f_*.png")))
if not files:
    sys.exit("no frames")
W, H = Image.open(files[0]).size
# crop round everything the figure covers in the loop (6% margin), centred across on the first frame's body, not
# the reaching arms, so the figure fills the page's stage. Shape between 4:5 (standing) and 19:10 (lying down).
solid = lambda f: np.asarray(Image.open(f))[..., 3] > 128
ys, xs = np.where(np.logical_or.reduce([solid(f) for f in files]))
cx = (lambda c: (c.min() + c.max()) / 2)(np.where(solid(files[0]))[1])
pad = 0.06 * max(ys.max() - ys.min(), xs.max() - xs.min())
hw, hh = max(cx - xs.min(), xs.max() - cx) + pad, (ys.max() - ys.min()) / 2 + pad
hw, hh = max(hw, 0.4 * hh), max(hh, hw / 1.9)
w, h = int(min(2 * hw, W)) // 2 * 2, int(min(2 * hh, H)) // 2 * 2
cy = (ys.min() + ys.max()) / 2
x0, y0 = int(np.clip(cx - w / 2, 0, W - w)), int(np.clip(cy - h / 2, 0, H - h))
xx, yy = np.meshgrid(np.arange(w), np.arange(h))
edge = np.minimum.reduce([xx, w - 1 - xx, yy, h - 1 - yy])   # distance to the nearest side
fade = np.clip(edge / (0.06 * w), 0, 1) ** 2   # the floor shadow runs past the crop: fade it out so its cut edge cannot show
# (squared: a linear fade left the shadow 4 levels off white at the edge once the codec smeared it, 12 Dec push-up)
def framed(f):
    a = np.asarray(Image.open(f).convert("RGBA"), dtype=np.float32)[y0:y0 + h, x0:x0 + w]
    a[..., 3] *= fade
    return Image.fromarray(a.round().astype(np.uint8))
y, x = np.mgrid[0:h, 0:w]
r = np.clip(np.hypot((x - w / 2) / (0.5 * w), (y - h / 2) / (0.5 * h)), 0, 1)
r = (r * r * (3 - 2 * r))[..., None]   # reaches the panel colour at every edge of the video, so the stage shows no seam
THEMES = {"dark": ((0x26, 0x31, 0x3c), (0x18, 0x21, 0x2a)),   # edge = dark --panel #18212a
          "light": ((0xff, 0xff, 0xff), (0xff, 0xff, 0xff))}  # light --panel is plain white
if poster is None:   # the frame furthest from the first
    a0 = np.asarray(Image.open(files[0]), dtype=np.float32)
    poster = int(np.argmax([np.abs(np.asarray(Image.open(f), dtype=np.float32) - a0).mean() for f in files[::3]]) * 3)
pick = os.path.join(frames, f"f_{int(poster):04d}.png")
# where the end hold starts: a keyframe there makes the loop's last frame as clean as its first (no pop at the loop point)
last = np.asarray(Image.open(files[-1]), dtype=np.float32)
hold = len(files) - 1   # Cycles leaves stray pixels between still frames, so "the same" is under 0.01 levels on average
while hold > 0 and np.abs(np.asarray(Image.open(files[hold - 1]), dtype=np.float32) - last).mean() < 0.01:
    hold -= 1
os.makedirs(out, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    for k, f in enumerate(files):
        framed(f).save(os.path.join(tmp, f"c_{k:04d}.png"))
    for theme, (centre, edge) in THEMES.items():
        bg = (np.array(centre) * (1 - r) + np.array(edge) * r).astype(np.uint8)
        back = os.path.join(tmp, theme + ".png"); Image.fromarray(bg).save(back)
        mp4 = os.path.join(out, f"{name}-{theme}.mp4")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-framerate", fps, "-i", back, "-framerate", fps, "-start_number", "0",
                        "-i", os.path.join(tmp, "c_%04d.png"), "-filter_complex", "[0][1]overlay=shortest=1,format=yuv420p",
                        "-frames:v", str(len(files)), "-r", fps, "-force_key_frames", f"expr:eq(n,0)+eq(n,{hold})", "-an", "-c:v", "libx264", "-crf", "20", "-preset", "slow", "-movflags", "+faststart", mp4], check=True)
        jpg = os.path.join(out, f"{name}-{theme}-poster.jpg")
        figure = framed(pick)
        Image.alpha_composite(Image.fromarray(bg).convert("RGBA"), figure).convert("RGB").save(jpg, quality=85)
        # measure the file, not the command: a looped still once set the clock to 25 fps and dropped 15 frames
        got = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries",
                              "stream=r_frame_rate,nb_read_frames", "-of", "csv=p=0", mp4], capture_output=True, text=True).stdout.split()[0]
        if got != f"{fps}/1,{len(files)}":
            sys.exit(f"FAIL {mp4}: {got} (rate,frames), expected {fps}/1,{len(files)}")
        for p in (mp4, jpg):
            print(p, os.path.getsize(p), "bytes", f"{got} (rate,frames), {w}x{h} cropped at {x0},{y0}, keyframes at 0 and {hold}" if p == mp4 else "")
