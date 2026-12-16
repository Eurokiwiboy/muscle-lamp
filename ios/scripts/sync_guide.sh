#!/bin/bash
# sync_guide.sh: copies the 3D muscle guide into the app bundle, or into a folder for tests.
#
# Xcode (Run Script phase, no arguments): writes to
#   $TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/Guide
# Standalone: scripts/sync_guide.sh /some/output/dir  writes /some/output/dir/Guide
#
# Env:
#   GUIDE_SRC           source folder (default: web beside ios)
#   GUIDE_SYNC_TIMEOUT  seconds allowed per file for an iCloud download (default 300)
#
# Exit codes: 0 ok, 1 required file or CLIPS problem, 2 read or iCloud download failed,
#             3 copied size differs from source, 4 clip file missing, 5 usage or tool error.
set -u

fail() {
  echo "sync_guide: error: $2" >&2
  exit "$1"
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SRC_ARG="${GUIDE_SRC:-$SCRIPT_DIR/../../web}"
[ -d "$SRC_ARG" ] || fail 5 "source folder not found: $SRC_ARG (set GUIDE_SRC)"
SRC="$(cd "$SRC_ARG" && pwd)"

if [ $# -ge 1 ]; then
  OUT_ROOT="$1"
else
  if [ -z "${TARGET_BUILD_DIR:-}" ] || [ -z "${UNLOCALIZED_RESOURCES_FOLDER_PATH:-}" ]; then
    fail 5 "no output folder given and TARGET_BUILD_DIR or UNLOCALIZED_RESOURCES_FOLDER_PATH is unset"
  fi
  OUT_ROOT="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"
fi
DEST="$OUT_ROOT/Guide"
TIMEOUT="${GUIDE_SYNC_TIMEOUT:-300}"

[ -z "$(find "$SRC" -type l)" ] || fail 1 "the source folder holds a symlink"
for required in index.html boot.js app.js model/muscles.glb model/muscles.json vendor/three/build/three.module.js LICENSE.txt MODEL-LICENCE.txt vendor/three/LICENSE; do
  [ -f "$SRC/$required" ] || fail 1 "required file missing from source: $required"
done

WORK="$(mktemp -d "${TMPDIR:-/tmp}/sync_guide.XXXXXX")" || fail 5 "cannot create a work folder"
trap 'rm -r "$WORK"' EXIT
LIST="$WORK/files.txt"

EXCL=(--exclude='tools/' --exclude='*.md' --exclude='.DS_Store' --exclude='.*')

# The file list comes from find, which reads metadata only. A dry-run rsync read evicted
# iCloud files and hung with no timeout, so it is not used for listing. The same rules as EXCL
# apply here, and verify checks the copied tree against this list.
(cd "$SRC" && find . \( \( -type d -name tools \) -o -name '.?*' \) -prune -o -type f ! -name '*.md' -print) > "$WORK/find.txt"
rc=$?
[ $rc -eq 0 ] || fail 5 "file listing failed (exit $rc)"
sed 's|^\./||' "$WORK/find.txt" > "$LIST"
[ -s "$LIST" ] || fail 1 "no files to copy in $SRC"

python3 -I "$SCRIPT_DIR/guide_sync_check.py" materialise "$TIMEOUT" "$SRC" "$LIST"
rc=$?
[ $rc -eq 0 ] || exit $rc

mkdir -p "$DEST" || fail 5 "cannot create $DEST"
rsync -a --delete "${EXCL[@]}" "$SRC/" "$DEST/" > "$WORK/copy.log" 2>&1
rc=$?
[ $rc -eq 0 ] || fail 5 "rsync copy failed (exit $rc): $(tail -n 5 "$WORK/copy.log")"

python3 -I "$SCRIPT_DIR/guide_sync_check.py" verify "$SRC" "$DEST" "$LIST"
rc=$?
[ $rc -eq 0 ] || exit $rc
exit 0
