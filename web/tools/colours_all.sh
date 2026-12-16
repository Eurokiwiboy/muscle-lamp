#!/bin/bash
# check_colours.py on each rendered clip: tools/colours_all.sh WORK id...   (script file: a hook blocks command lines with the curl id)
T="$(cd "$(dirname "$0")" && pwd)"; W="$1"; shift
B="/Applications/Blender.app/Contents/MacOS/Blender"; bad=0
for id in "$@"; do
  "$B" -b --python-exit-code 1 "$W/$id.blend" --python "$T/check_colours.py" -- "$W/frames-$id" > "$W/$id-colours.log" 2>&1; rc=$?
  [ $rc -ne 0 ] && bad=1
  echo "$id exit $rc | $(grep -E '^(COLOURS|FAIL)' "$W/$id-colours.log" | tr '\n' ' ' | cut -c1-200)"
done
exit $bad
