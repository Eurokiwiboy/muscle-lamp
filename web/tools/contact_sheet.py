# One JPEG per clip with four frames side by side (first, quarter, half, three quarters), for checking pose, grip and
# colour by eye; the automatic checks cannot judge those.
#   python3 tools/contact_sheet.py WORK_DIR OUT_DIR [id ...]
import sys, os, glob
from PIL import Image

work, out = sys.argv[1], sys.argv[2]
ids = sys.argv[3:] or sorted(os.path.basename(d)[7:] for d in glob.glob(os.path.join(work, "frames-*")))
os.makedirs(out, exist_ok=True)
for cid in ids:
    files = sorted(glob.glob(os.path.join(work, f"frames-{cid}", "f_*.png")))
    if not files:
        print(f"{cid}: no frames"); continue
    n = len(files); pick = [files[k] for k in (0, n // 4, n // 2, 3 * n // 4)]
    ims = [Image.open(f).convert("RGBA") for f in pick]
    h = 480; ims = [i.resize((max(1, int(i.width * h / i.height)), h)) for i in ims]
    sheet = Image.new("RGBA", (sum(i.width for i in ims) + 10 * (len(ims) - 1), h), (24, 33, 42, 255)); x = 0
    for i in ims:
        sheet.alpha_composite(i, (x, 0)); x += i.width + 10
    path = os.path.join(out, f"{cid}.jpg"); sheet.convert("RGB").save(path, quality=86)
    print(path, f"{n} frames")
