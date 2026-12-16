#!/bin/bash
# Builds Muscle Lamp and puts it on a connected iPhone, without writing your Apple team into the project.
# Needs: your Apple ID added in Xcode, the phone plugged in and trusted, Developer Mode on.
# Usage: scripts/install.sh            (or TEAM=XXXXXXXXXX scripts/install.sh)
set -euo pipefail
cd "$(dirname "$0")/.."

TEAM=${TEAM:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null | sed -n 's/.*teamID = \([A-Z0-9]\{10\}\);.*/\1/p' | head -1 || true)}
[ -n "$TEAM" ] || { echo "No Apple team found. Add your Apple ID in Xcode (Settings, Accounts), then run this again."; exit 2; }

json=$(mktemp)
xcrun devicectl list devices --json-output "$json" >/dev/null
DEVICE=$(python3 -I -c 'import json,sys
for d in json.load(open(sys.argv[1]))["result"]["devices"]:
    h = d.get("hardwareProperties", {})
    if h.get("deviceType") == "iPhone" and h.get("reality") == "physical" and d.get("connectionProperties", {}).get("pairingState") == "paired":
        print(h["udid"]); break' "$json")
[ -n "$DEVICE" ] || { echo "No iPhone found. Plug it in, unlock it, tap Trust, and turn on Developer Mode."; exit 3; }

# a free account needs a bundle id nobody else has registered, so it includes your team id
BUNDLE="app.musclelamp.$(echo "$TEAM" | tr 'A-Z' 'a-z')"
xcodebuild -project MuscleLamp.xcodeproj -scheme MuscleLamp -destination "id=$DEVICE" -derivedDataPath build/device \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE" -quiet build
xcrun devicectl device install app --device "$DEVICE" build/device/Build/Products/Debug-iphoneos/MuscleLamp.app
echo "Installed. First time only: on the iPhone, Settings, General, VPN & Device Management, trust your Apple ID."
xcrun devicectl device process launch --device "$DEVICE" "$BUNDLE" || echo "Open Muscle Lamp from the home screen."
