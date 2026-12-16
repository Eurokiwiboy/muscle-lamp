import SwiftUI
import UIKit

/// The full-screen guide. Keeps the screen awake while the app is in front, since it is used mid-set.
struct GuideScreen: View {
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Group {
            if let root = GuideLocation.root {
                GuideWebView(root: root)
            } else {
                MissingGuideView()
            }
        }
        .background(Color(uiColor: GuideColours.page).ignoresSafeArea())
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onChange(of: scenePhase) { _, phase in
            UIApplication.shared.isIdleTimerDisabled = (phase == .active)
        }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}

/// The guide's page background (--bg in index.html), so the safe-area bands match the page: #0f151b dark, #eef1f4 light.
enum GuideColours {
    static let page = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 15.0 / 255, green: 21.0 / 255, blue: 27.0 / 255, alpha: 1)
            : UIColor(red: 238.0 / 255, green: 241.0 / 255, blue: 244.0 / 255, alpha: 1)
    }
}

/// Where the built guide lives in the app bundle (written by scripts/sync_guide.sh).
enum GuideLocation {
    static var root: URL? {
        guard let base = Bundle.main.resourceURL?.appendingPathComponent("Guide", isDirectory: true),
              FileManager.default.fileExists(atPath: base.appendingPathComponent("index.html").path) else {
            return nil
        }
        return base
    }
}

struct MissingGuideView: View {
    var body: some View {
        Text("The guide files are missing from this build. Build the app again so the sync script copies the guide into it.")
            .multilineTextAlignment(.center)
            .padding(32)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
