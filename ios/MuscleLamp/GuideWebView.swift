import SwiftUI
import UIKit
import WebKit

/// Shows the guide from guide://app/index.html, served from the bundle by GuideSchemeHandler.
struct GuideWebView: UIViewRepresentable {
    let root: URL

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let webView = WKWebView(frame: .zero, configuration: GuideWebConfig.makeConfiguration(root: root))
        webView.accessibilityIdentifier = "guideWebView"
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        // Match the page colour so nothing flashes white before the page paints.
        webView.isOpaque = true
        webView.backgroundColor = GuideColours.page
        webView.scrollView.backgroundColor = GuideColours.page
        webView.underPageBackgroundColor = GuideColours.page
        webView.load(URLRequest(url: GuideWebConfig.startURL))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        /// Guide pages stay in the app. Web links leave for Safari.
        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.cancel)
                return
            }
            switch url.scheme?.lowercased() ?? "" {
            case "guide", "about":
                decisionHandler(.allow)
            case "http", "https", "mailto", "tel":
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
                decisionHandler(.cancel)
            default:
                decisionHandler(.cancel)
            }
        }

        /// target="_blank" links: open http and https in Safari instead of a new web view.
        func webView(_ webView: WKWebView,
                     createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            return nil
        }
    }
}

enum GuideWebConfig {
    static let scheme = "guide"
    static let startURL = URL(string: "guide://app/index.html")!

    static func makeConfiguration(root: URL) -> WKWebViewConfiguration {
        let configuration = WKWebViewConfiguration()
        // Inline video, and no tap needed before a clip plays.
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        // Persistent store, so the guide's localStorage settings survive a relaunch.
        configuration.websiteDataStore = .default()
        configuration.userContentController.add(GuideHaptics(), name: "haptic")
        let voice = GuideVoice()
        configuration.userContentController.add(voice, name: "voice")
        configuration.userContentController.add(voice, name: "say")
        configuration.userContentController.add(GuideShare(), name: "share")
        if let expires = GuideExpiry.date {
            let script = "window.GUIDE_EXPIRES = \(Int(expires.timeIntervalSince1970 * 1000));"
            configuration.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        configuration.setURLSchemeHandler(GuideSchemeHandler(root: root), forURLScheme: scheme)
        return configuration
    }
}

/// The page asks for a buzz at the last seconds of a countdown and at its end.
final class GuideHaptics: NSObject, WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        if message.body as? String == "done" {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        } else {
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
    }
}
