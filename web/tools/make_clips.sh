#!/bin/bash
# Build, render, check and encode exercise clips, one after another. Stops at the first clip that fails a check.
#   bash tools/make_clips.sh BASE.blend WORK_DIR [id ...]      (no ids: every demo in poses.js)
# BASE.blend is tools/build_squat.py's output. WORK_DIR holds the scenes, frames and logs.
# A step passes only on exit 0 AND its own success line in the log: on 12 Dec two colour checks exited 0 with an empty
# log because Blender never ran the script, and the exit code alone would have called them passes.
set -u
PAGE="$(cd "$(dirname "$0")/.." && pwd)"; T="$PAGE/tools"
BL=(/Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1)
BASE="$1"; WORK="$2"; shift 2
SAMPLES="${SAMPLES:-64}"
mkdir -p "$WORK"
node "$T/pose_frames.cjs" "$WORK/frames.json" > /dev/null || exit 1
IDS=("$@")
if [ ${#IDS[@]} -eq 0 ]; then
  IDS=($(node -e "console.log(require('$PAGE/poses.js').DEMOS.map(d => d.id).join(' '))"))
fi
step() {  # step NAME LOG PATTERN command...
  local name="$1" log="$2" pat="$3"; shift 3
  "$@" > "$log" 2>&1; local rc=$?
  if [ $rc -eq 0 ] && ! grep -qE "$pat" "$log"; then rc=3; fi
  echo "  $name: exit $rc ($(grep -E '^(PASS|FAIL|COLOURS|frames|POSED|ROLES|VIEW|DEFORM|/)' "$log" | tail -3 | cut -c1-200 | tr '\n' ' '))"
  if [ $rc -eq 3 ]; then echo "  $name: no line matching '$pat' in $log, so the step did not really run"; fi
  return $rc
}
for id in "${IDS[@]}"; do
  echo "== $id $(date +%H:%M:%S)"
  F="$WORK/frames-$id"; mkdir -p "$F"
  N=$(node -e "console.log(require('$WORK/frames.json').demos['$id'].frames.length)")
  if ! [ "$N" -gt 0 ] 2>/dev/null; then echo "  no frames for $id in $WORK/frames.json"; exit 1; fi
  step build "$WORK/$id-build.log" '^VIEW best' "${BL[@]}" "$BASE" --disable-autoexec --python "$T/build_clip.py" -- "$WORK/frames.json" "$id" "$WORK/$id.blend" || exit 1
  step render "$WORK/$id-render.log" '^FRAME' "${BL[@]}" "$WORK/$id.blend" --python "$T/render_clip.py" -- --out "$F" --samples "$SAMPLES" || exit 1
  got=$(ls "$F" | grep -c '^f_[0-9]*\.png$')
  if [ "$got" -ne "$N" ]; then echo "  render: $got frames in $F, the clip has $N"; exit 1; fi
  step loop "$WORK/$id-loop.log" '^PASS' python3 "$T/check_loop.py" "$F" || exit 1
  step colours "$WORK/$id-colours.log" '^PASS' "${BL[@]}" "$WORK/$id.blend" --python "$T/check_colours.py" -- "$F" || exit 1
  step tears "$WORK/$id-deform.log" '^DEFORM' "${BL[@]}" "$WORK/$id.blend" --python "$T/check_deform.py" -- $((N / 2))   # recorded; read with the frames
  step encode "$WORK/$id-encode.log" "$id-light-poster" python3 "$T/encode_clip.py" "$F" "$PAGE/clips" --name "$id" || exit 1
  for theme in dark light; do
    step "video $theme" "$WORK/$id-video-$theme.log" '^PASS' python3 "$T/check_loop.py" --video "$PAGE/clips/$id-$theme.mp4" || exit 1
  done
done
echo "== done $(date +%H:%M:%S)"
