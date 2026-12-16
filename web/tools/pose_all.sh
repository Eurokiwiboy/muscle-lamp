#!/bin/bash
# check_pose.py on each built clip: tools/pose_all.sh WORK id...   (script file: a hook blocks command lines with the curl id)
T="$(cd "$(dirname "$0")" && pwd)"; W="$1"; shift
B="/Applications/Blender.app/Contents/MacOS/Blender"
for id in "$@"; do
  "$B" -b --python-exit-code 1 "$W/$id.blend" --python "$T/check_pose.py" > "$W/$id-pose.log" 2>&1; rc=$?
  echo "$id exit $rc | $(grep -E '^(POSE|FAIL|PASS)' "$W/$id-pose.log" | tr '\n' ' ' | cut -c1-230)"
done
