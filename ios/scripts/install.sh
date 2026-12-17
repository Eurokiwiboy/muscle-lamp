#!/bin/bash
# Builds Muscle Lamp and puts it on a connected iPhone, without writing your Apple team into the project.
# Needs: your Apple ID added in Xcode, the phone plugged in and trusted, Developer Mode on.
# Usage: scripts/install.sh   (PHONE="iPhone 14 Pro Max" to choose a phone, TEAM=XXXXXXXXXX to choose a team)
set -euo pipefail
cd "$(dirname "$0")/.."

TEAM=${TEAM:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null | sed -n 's/.*teamID = \([A-Z0-9]\{10\}\);.*/\1/p' | head -1 || true)}
[ -n "$TEAM" ] || { echo "No Apple team found. Add your Apple ID in Xcode (Settings, Accounts), then run this again."; exit 2; }

json=$(mktemp)
xcrun devicectl list devices --json-output "$json" >/dev/null
# With more than one paired iPhone it asks which, so the app never lands on the wrong one: PHONE="iPhone 14 Pro Max" scripts/install.sh
DEVICE=$(PHONE=${PHONE:-} python3 -I -c 'import json,os,sys
found = []
for d in json.load(open(sys.argv[1]))["result"]["devices"]:
    h, p = d.get("hardwareProperties", {}), d.get("deviceProperties", {})
    if h.get("deviceType") == "iPhone" and h.get("reality") == "physical" and d.get("connectionProperties", {}).get("pairingState") == "paired":
        found.append((h["udid"], p.get("name", ""), h.get("marketingName", "")))
want = os.environ["PHONE"]
if want:
    found = [f for f in found if want in f]
if len(found) == 1:
    print(found[0][0])
else:
    for _, name, model in found:
        print(f"  {name} ({model})", file=sys.stderr)
    sys.exit(4 if found else 3)' "$json") || {
  code=$?
  if [ $code -eq 4 ]; then echo 'More than one iPhone. Run again with PHONE="model or name" from the list above.'
  else echo "No iPhone found${PHONE:+ matching \"$PHONE\"}. Plug it in, unlock it, tap Trust, and turn on Developer Mode."; fi
  exit $code
}

# a free account needs a bundle id nobody else has registered, so it includes your team id
BUNDLE="app.musclelamp.$(echo "$TEAM" | tr 'A-Z' 'a-z')"
xcodebuild -project MuscleLamp.xcodeproj -scheme MuscleLamp -destination "id=$DEVICE" -derivedDataPath build/device \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE" -quiet build
xcrun devicectl device install app --device "$DEVICE" build/device/Build/Products/Debug-iphoneos/MuscleLamp.app
echo "Installed. First time only: on the iPhone, Settings, General, VPN & Device Management, trust your Apple ID."
xcrun devicectl device process launch --device "$DEVICE" "$BUNDLE" || echo "Open Muscle Lamp from the home screen."
