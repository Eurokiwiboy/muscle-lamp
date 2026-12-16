#!/bin/bash
# test_server_logic.sh: compiles GuideFileServer.swift with a test main on macOS (no iOS SDK) and runs it.
#
# Usage: scripts/test_server_logic.sh [--plant-failure]
#   --plant-failure  makes one expectation wrong on purpose. The run must then exit non-zero.
# Output folder: $GUIDE_TEST_OUT (default ${TMPDIR}/musclelamp-server-tests).
set -u

PLANT=0
for arg in "$@"; do
  case "$arg" in
    --plant-failure) PLANT=1 ;;
    *) echo "unknown argument: $arg" >&2; exit 5 ;;
  esac
done

HERE="$(cd "$(dirname "$0")" && pwd)"
IOS="$(cd "$HERE/.." && pwd)"
OUT="${GUIDE_TEST_OUT:-${TMPDIR:-/tmp}/musclelamp-server-tests}"
mkdir -p "$OUT" || { echo "cannot create $OUT" >&2; exit 5; }
BIN="$OUT/server_logic_tests"

swiftc -o "$BIN" "$IOS/MuscleLamp/GuideFileServer.swift" "$IOS/tests/server-logic/main.swift" > "$OUT/compile.log" 2>&1
rc=$?
if [ $rc -ne 0 ]; then
  echo "test_server_logic: compile failed (exit $rc), see $OUT/compile.log" >&2
  exit $rc
fi

if [ $PLANT -eq 1 ]; then
  GUIDE_TEST_PLANT_FAILURE=1 GUIDE_TEST_DIR="$OUT/fixture" "$BIN" > "$OUT/run.log" 2>&1
else
  GUIDE_TEST_DIR="$OUT/fixture" "$BIN" > "$OUT/run.log" 2>&1
fi
rc=$?
cat "$OUT/run.log"
if [ $rc -ne 0 ]; then
  echo "test_server_logic: FAILED (exit $rc)" >&2
  exit $rc
fi
echo "test_server_logic: PASSED (exit 0)"
exit 0
