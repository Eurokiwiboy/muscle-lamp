import Foundation
import WebKit

/// Answers guide:// requests from the bundled Guide folder. The decisions live in GuideFileServer;
/// this class only moves bytes to WebKit, off the main thread, and never calls WebKit after a stop.
final class GuideSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL
    /// Tasks still waiting for an answer. Only touched on the main thread.
    private var live = Set<ObjectIdentifier>()
    private let worker = DispatchQueue(label: "guide.scheme.reads", qos: .userInitiated, attributes: .concurrent)

    init(root: URL) {
        self.root = root
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let id = ObjectIdentifier(urlSchemeTask)
        live.insert(id)
        let path = urlSchemeTask.request.url?.path(percentEncoded: true) ?? "/"
        let rangeHeader = urlSchemeTask.request.value(forHTTPHeaderField: "Range")
        let root = self.root

        worker.async { [weak self] in
            let reply = GuideFileServer.reply(path: path, rangeHeader: rangeHeader, root: root)
            let body = Result { try reply.body() }
            DispatchQueue.main.async {
                guard let self, self.live.remove(id) != nil else { return }
                self.deliver(urlSchemeTask, reply: reply, body: body)
            }
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        live.remove(ObjectIdentifier(urlSchemeTask))
    }

    private func deliver(_ task: WKURLSchemeTask, reply: GuideFileServer.Reply, body: Result<Data, Error>) {
        guard let url = task.request.url,
              let response = HTTPURLResponse(url: url, statusCode: reply.status,
                                             httpVersion: "HTTP/1.1", headerFields: reply.headers) else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        task.didReceive(response)
        switch body {
        case .success(let data):
            if !data.isEmpty { task.didReceive(data) }
            task.didFinish()
        case .failure(let error):
            task.didFailWithError(error)
        }
    }
}
