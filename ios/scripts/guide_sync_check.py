#!/usr/bin/env python3
"""Helper for sync_guide.sh (run with python3 -I).

Modes:
  materialise TIMEOUT SRC LIST
      Reads every listed file with `cat`, so iCloud downloads any dataless copy.
      Each read is killed after TIMEOUT seconds, so a stuck download cannot hang the build.
  verify SRC DEST LIST
      Checks each copied file against its source size, checks every clip in app.js CLIPS
      has its -dark.mp4 and -light.mp4 in DEST, and prints the summary line.

Exit codes: 0 ok, 1 CLIPS not found in app.js, 2 read or download failed or timed out,
            3 copied size differs from source, 4 clip file missing.
"""
import os
import re
import subprocess
import sys


def read_list(path):
    """Relative paths from rsync --out-format='%n'. Directory lines end with '/' and are skipped."""
    with open(path, encoding="utf-8") as f:
        lines = [line.rstrip("\n") for line in f]
    return [line for line in lines if line.strip() and not line.endswith("/")]


SF_DATALESS = 0x40000000  # macOS stat flag: the file exists in iCloud but its bytes are not on this Mac

# Child process: reads every byte, so the File Provider has to deliver the file. Run in a child so
# the timeout can kill a read that is stuck waiting for iCloud.
READ_ALL = (
    "import sys\n"
    "with open(sys.argv[1], 'rb') as f:\n"
    "    while f.read(1 << 20):\n"
    "        pass\n"
)


def materialise(timeout, src, list_path):
    files = read_list(list_path)
    for rel in files:
        full = os.path.join(src, rel)
        try:
            result = subprocess.run([sys.executable, "-I", "-c", READ_ALL, full],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=timeout)
        except subprocess.TimeoutExpired:
            print(f"sync_guide: error: download timed out after {timeout}s (iCloud may be offline): {rel}",
                  file=sys.stderr)
            return 2
        if result.returncode != 0:
            detail = result.stderr.decode("utf-8", "replace").strip().splitlines()[-1:] or ["unknown error"]
            print(f"sync_guide: error: could not read {rel}: {detail[0]}", file=sys.stderr)
            return 2
        flags = getattr(os.stat(full), "st_flags", 0)
        if flags & SF_DATALESS:
            print(f"sync_guide: error: still not on this Mac after reading it (iCloud placeholder): {rel}",
                  file=sys.stderr)
            return 2
    print(f"sync_guide: read {len(files)} source files (iCloud downloads forced)")
    return 0


def clip_pairs(src):
    """Return (id, base) pairs from `const CLIPS = { id: 'base', ... }` in app.js, or None."""
    with open(os.path.join(src, "app.js"), encoding="utf-8") as f:
        text = f.read()
    match = re.search(r"const\s+CLIPS\s*=\s*\{(.*?)\}\s*;", text, re.S)
    if not match:
        return None
    return re.findall(r"([A-Za-z_][\w-]*)\s*:\s*['\"]([^'\"]+)['\"]", match.group(1))


def verify(src, dest, list_path):
    files = read_list(list_path)
    total = 0
    for rel in files:
        source_size = os.path.getsize(os.path.join(src, rel))
        copied = os.path.join(dest, rel)
        if not os.path.isfile(copied):
            print(f"sync_guide: error: not copied: {rel}", file=sys.stderr)
            return 3
        copied_size = os.path.getsize(copied)
        total += copied_size
        if copied_size != source_size:
            word = "smaller" if copied_size < source_size else "larger"
            print(f"sync_guide: error: {rel} is {word} in the output ({copied_size} bytes) "
                  f"than in the source ({source_size} bytes)", file=sys.stderr)
            return 3

    # Reverse check: nothing in the output that the listing did not name (the rsync excludes and the find rules must agree).
    expected = set(files)
    extra = []
    for dirpath, _dirnames, filenames in os.walk(dest):
        for name in filenames:
            rel = os.path.relpath(os.path.join(dirpath, name), dest).replace(os.sep, "/")
            if rel not in expected:
                extra.append(rel)
    if extra:
        for rel in sorted(extra)[:20]:
            print(f"sync_guide: error: output has a file the source listing does not name: {rel}", file=sys.stderr)
        return 3

    pairs = clip_pairs(src)
    if pairs is None:
        print("sync_guide: error: CLIPS = { ... } not found in app.js", file=sys.stderr)
        return 1
    missing = []
    for clip_id, base in pairs:
        for theme in ("dark", "light"):
            rel = f"{base}-{theme}.mp4"
            if not os.path.isfile(os.path.join(dest, rel)):
                missing.append(f"clip '{clip_id}' needs {rel}")
    if missing:
        for line in missing:
            print(f"sync_guide: error: {line}", file=sys.stderr)
        return 4

    ids = [clip_id for clip_id, _ in pairs]
    print(f"sync_guide: copied {len(files)} files, {total / 1_000_000:.1f} MB to {dest}; "
          f"clip ids: {', '.join(ids) if ids else 'none'}")
    return 0


def main(argv):
    if len(argv) >= 5 and argv[1] == "materialise":
        return materialise(float(argv[2]), argv[3], argv[4])
    if len(argv) >= 5 and argv[1] == "verify":
        return verify(argv[2], argv[3], argv[4])
    print("usage: guide_sync_check.py materialise TIMEOUT SRC LIST | verify SRC DEST LIST", file=sys.stderr)
    return 5


if __name__ == "__main__":
    sys.exit(main(sys.argv))
