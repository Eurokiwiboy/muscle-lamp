# Muscle Lamp (iOS app)

A SwiftUI iPhone app that shows the 3D muscle training guide from `../web` fully offline, including its exercise clips, in light and dark mode. It is for use during training, beside any watch. There is no watch link and no network use.

The app does not read the guide from the network. A build script copies the guide into the app bundle, and a custom URL scheme (`guide://`) serves those files to the web view. Plain `file://` loading does not work for ES modules or `fetch`, which is why the scheme exists.

## What is in this folder

| Path | Purpose |
| --- | --- |
| `MuscleLamp.xcodeproj` | Xcode project (Xcode 16 or later, iOS 17.0 minimum, iPhone only). Shared scheme `MuscleLamp`. |
| `MuscleLamp/MuscleLampApp.swift` | App entry point. |
| `MuscleLamp/GuideScreen.swift` | Full-screen layout, panel colours, keep-awake, missing-guide message. |
| `MuscleLamp/GuideWebView.swift` | `WKWebView` wrapper, web configuration, links open in Safari. |
| `MuscleLamp/GuideSchemeHandler.swift` | Serves `guide://` requests from the bundled `Guide` folder. |
| `MuscleLamp/GuideFileServer.swift` | Foundation-only decisions: MIME types, path safety, HTTP Range. Tested on macOS. |
| `MuscleLamp/Assets.xcassets` | App icon (1024 px, single size) and the launch background colour. |
| `MuscleLampUITests/MuscleLampUITests.swift` | Two UI tests: the guide loads, and a session reaches a video element. They do not check that the clip has drawn. |
| `scripts/sync_guide.sh` | Build phase script. Copies the guide into the app and checks it. |
| `scripts/guide_sync_check.py` | Helper for the sync script: forces iCloud downloads, checks sizes and clips. |
| `scripts/test_server_logic.sh` | Compiles and runs the Range, MIME and path-safety tests with `swiftc`. |
| `scripts/verify.sh` | Build, UI tests, install, launch and screenshot in the Simulator. Needs full Xcode. |
| `scripts/make_icon.py` | Makes the app icon from the squat poster (Pillow). |
| `tests/server-logic/main.swift` | Asserts for `GuideFileServer`. |

## One-time Xcode setup

1. Install Xcode from the App Store. Command Line Tools alone are not enough.
2. Open Xcode once and accept the licence. When asked, download the iOS platform (Xcode, Settings, Platforms).
3. Go to Xcode, Settings, Accounts, and add your Apple ID with the plus button.
4. Open `MuscleLamp.xcodeproj`. Select the `MuscleLamp` target, then Signing and Capabilities, and choose your Personal Team in the Team menu. The project leaves the team empty on purpose, so your Apple ID is not written into the repository.

## Run on the Simulator

1. Open the project and pick an iPhone simulator (for example iPhone 17) in the device menu.
2. Press Run (Command R).

Or from a terminal, run `SIM_NAME="iPhone 17" scripts/verify.sh` to build, test, install, launch and take a screenshot. The output is in `build/verify`.

## Install on your iPhone with a free Apple ID

Quickest: do Xcode setup steps 1 to 3 above, plug in the phone, turn on Developer Mode, and run `scripts/install.sh`. It does not write your team into the project. With two iPhones paired, choose one: `PHONE="iPhone 14 Pro Max" scripts/install.sh`. Or by hand:

1. Connect the iPhone by cable and trust the Mac when asked.
2. On the iPhone, turn on Developer Mode (Settings, Privacy and Security, Developer Mode) and restart when asked.
3. In Xcode, choose your iPhone in the device menu and press Run.
4. On the iPhone, open Settings, General, VPN and Device Management, tap your Apple ID under Developer App, and tap Trust.
5. Open Muscle Lamp from the home screen.

Free provisioning profiles expire after 7 days. When the app stops opening, connect the phone and press Run again in Xcode. Re-installing with the same bundle identifier should keep the guide's saved settings, but this has not been checked on a device yet.

## How new clips get in

The guide is copied at build time, not kept in this folder. To add or change a clip:

1. Add the clip files to `../web/clips` (`<id>-dark.mp4` and `<id>-light.mp4`).
2. Add the id to the `CLIPS` object in `../web/app.js`, for example `squat: 'clips/squat'`.
3. Press Run in Xcode, or run `scripts/sync_guide.sh` on its own to check. The script prints a summary line with the file count, the total size in MB and the clip ids. It fails, naming the file, if a clip has no files, a required file is missing, or an iCloud file did not download within the time limit (`GUIDE_SYNC_TIMEOUT`, default 300 seconds).

The script never writes into `../web`. It reads that folder and copies from it. It skips `tools/`, `*.md`, `.DS_Store` and dot files.

## Tests

- `scripts/test_server_logic.sh` compiles `GuideFileServer.swift` with `swiftc` and runs its asserts. It needs only the Command Line Tools. Pass `--plant-failure` to check that the harness fails when it should.
- `scripts/verify.sh` runs the UI tests and the Simulator steps. It needs full Xcode.

## Limits

- The screen stays awake only while the app is in front.
- Web links open in Safari. The guide itself does not use the network.
- Checked on 16 Dec 2026 with Xcode 27.3 on an iPhone 17 simulator (iOS 27.3): `scripts/verify.sh` passes, both UI tests pass, and the incline push-up clip plays in light and dark. Not checked on a real iPhone.
- The UI tests pass even if the clip box stays empty. Look at the clip yourself after a change.
- On a freshly booted simulator the first clip took several seconds to appear; later runs showed it within about 2 seconds.
- Switching light or dark in the middle of a set keeps the old clip background until the next step.
