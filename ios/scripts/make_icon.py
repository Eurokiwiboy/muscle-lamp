#!/usr/bin/env python3
"""Makes the 1024x1024 app icon from the squat poster (Pillow only).

The poster is 656x820 and the figure spans about x 175 to 610, so its centre sits right of the
poster centre. A plain square crop would cut the feet or the raised arm. Instead the poster is
placed on an 820x820 square so the figure is centred, and the extra background on the
sides is stretched from the poster's edge columns (the background there is plain panel colour).
No text. Output is opaque RGB, as App Store icons must be.

Usage: make_icon.py POSTER.jpg OUT.png
"""
import sys

from PIL import Image

FIGURE_CENTRE_X = (175 + 610) / 2  # measured from squat-dark-poster.jpg


def make_icon(poster_path, out_path):
    poster = Image.open(poster_path).convert("RGB")
    width, height = poster.size
    side = height
    offset = round(side / 2 - FIGURE_CENTRE_X)  # where the poster's left edge goes on the square
    if offset < 0 or offset + width > side:
        raise SystemExit(f"poster {width}x{height} does not fit a {side}px square at offset {offset}")

    canvas = Image.new("RGB", (side, side))
    canvas.paste(poster, (offset, 0))
    if offset > 0:
        left = poster.crop((0, 0, 1, height)).resize((offset, height), Image.NEAREST)
        canvas.paste(left, (0, 0))
    right_width = side - (offset + width)
    if right_width > 0:
        right = poster.crop((width - 1, 0, width, height)).resize((right_width, height), Image.NEAREST)
        canvas.paste(right, (offset + width, 0))

    icon = canvas.resize((1024, 1024), Image.LANCZOS)
    icon.save(out_path, format="PNG")
    print(f"wrote {out_path} ({icon.size[0]}x{icon.size[1]}, mode {icon.mode}, offset {offset}px)")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("usage: make_icon.py POSTER.jpg OUT.png")
    make_icon(sys.argv[1], sys.argv[2])
