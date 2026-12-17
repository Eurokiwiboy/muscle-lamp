import UIKit
import WebKit

/// Offers the backup file to Files, AirDrop and the like.
final class GuideShare: NSObject, WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let text = message.body as? String, let web = message.webView,
              var top = web.window?.rootViewController else { return }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("muscle-lamp-backup.json")
        guard (try? text.write(to: file, atomically: true, encoding: .utf8)) != nil else { return }
        while let next = top.presentedViewController { top = next }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = web
        sheet.popoverPresentationController?.sourceRect = CGRect(x: web.bounds.midX, y: web.bounds.midY, width: 1, height: 1)
        top.present(sheet, animated: true)
    }
}

/// When the install stops opening, read from the profile the build carries. Nil in the simulator.
enum GuideExpiry {
    static let date: Date? = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let start = data.range(of: Data("<?xml".utf8)),
              let end = data.range(of: Data("</plist>".utf8), in: start.lowerBound..<data.endIndex),
              let plist = try? PropertyListSerialization.propertyList(from: data.subdata(in: start.lowerBound..<end.upperBound), format: nil) as? [String: Any]
        else { return nil }
        return plist["ExpirationDate"] as? Date
    }()
}
