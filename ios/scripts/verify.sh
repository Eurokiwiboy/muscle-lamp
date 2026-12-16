#!/bin/bash
# verify.sh: builds the app for the iOS Simulator, runs the UI tests, installs and launches it,
# and saves a screenshot. Needs full Xcode (not just Command Line Tools) on this Mac.
#
# Usage: scripts/verify.sh
# Env:   SIM_NAME    simulator name (default "iPhone 17")
#        VERIFY_OUT  output folder (default ios/build/verify)
# Each step writes its log to $VERIFY_OUT/logs. The script stops at the first failing step.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
IOS="$(cd "$HERE/.." && pwd)"
SIM_NAME="${SIM_NAME:-iPhone 17}"
OUT="${VERIFY_OUT:-$IOS/build/verify}"
LOG="$OUT/logs"
DD="$OUT/DerivedData"
APP="$DD/Build/Products/Debug-iphonesimulator/MuscleLamp.app"
BUNDLE_ID="com.example.musclelamp"
DEST="platform=iOS Simulator,name=$SIM_NAME"
RESULT="$OUT/UITests-$(date +%Y%m%d-%H%M%S).xcresult"

mkdir -p "$LOG" || { echo "verify: cannot create $LOG" >&2; exit 5; }

stop() {
  # $1 step, $2 exit code, $3 log file
  echo "verify: FAILED at '$1' (exit $2). Log: $3" >&2
  exit "$2"
}

echo "== 1/7 Xcode present"
xcodebuild -version > "$LOG/01-xcode-version.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "Xcode present" $rc "$LOG/01-xcode-version.log"
echo "   $(head -n 1 "$LOG/01-xcode-version.log")"

echo "== 2/7 build for simulator ($SIM_NAME)"
xcodebuild -project "$IOS/MuscleLamp.xcodeproj" -scheme MuscleLamp -destination "$DEST" \
  -derivedDataPath "$DD" build > "$LOG/02-build.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "build" $rc "$LOG/02-build.log"

echo "   checking the guide is inside the built app"
test -f "$APP/Guide/index.html"
rc=$?
[ $rc -eq 0 ] || stop "guide folder in app bundle" $rc "$APP"

echo "== 3/7 UI tests"
xcodebuild -project "$IOS/MuscleLamp.xcodeproj" -scheme MuscleLamp -destination "$DEST" \
  -derivedDataPath "$DD" -only-testing:MuscleLampUITests -resultBundlePath "$RESULT" test > "$LOG/03-uitests.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "UI tests" $rc "$LOG/03-uitests.log"

echo "== 4/7 boot simulator"
xcrun simctl bootstatus "$SIM_NAME" -b > "$LOG/04-boot.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "boot simulator" $rc "$LOG/04-boot.log"

echo "== 5/7 install"
xcrun simctl install "$SIM_NAME" "$APP" > "$LOG/05-install.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "install" $rc "$LOG/05-install.log"

echo "== 6/7 launch"
xcrun simctl launch "$SIM_NAME" "$BUNDLE_ID" > "$LOG/06-launch.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "launch" $rc "$LOG/06-launch.log"
sleep 8

echo "== 7/7 screenshot"
xcrun simctl io "$SIM_NAME" screenshot "$OUT/screenshot.png" > "$LOG/07-screenshot.log" 2>&1
rc=$?
[ $rc -eq 0 ] || stop "screenshot" $rc "$LOG/07-screenshot.log"

echo "verify: OK. Screenshot: $OUT/screenshot.png"
exit 0
