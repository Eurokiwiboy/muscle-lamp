import Foundation

/// Decides what the guide:// scheme answers: status, headers and which bytes to send.
/// Foundation only, so scripts/test_server_logic.sh can compile it with swiftc on macOS.
enum GuideFileServer {

    /// The answer to one request. Bytes are read only when `body()` is called.
    struct Reply: Equatable {
        let status: Int
        let headers: [String: String]
        /// File to read from. Nil for text replies and 416.
        let fileURL: URL?
        /// Bytes of `fileURL` to send. Nil means the whole file.
        let range: Range<Int64>?
        /// Body for short text replies such as 403 and 404.
        let text: String?

        func body() throws -> Data {
            if let text { return Data(text.utf8) }
            guard let fileURL else { return Data() }
            let handle = try FileHandle(forReadingFrom: fileURL)
            defer { try? handle.close() }
            if let range {
                try handle.seek(toOffset: UInt64(range.lowerBound))
                return try handle.read(upToCount: Int(range.count)) ?? Data()
            }
            return try handle.readToEnd() ?? Data()
        }
    }

    enum PathResult: Equatable {
        case file(String)
        case notFound
        case refused
    }

    enum RangeResult: Equatable {
        /// No usable Range header (or one we deliberately ignore): send the whole file with 200.
        case full
        case partial(Range<Int64>)
        case unsatisfiable
    }

    static func mimeType(forPath path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "glb": return "model/gltf-binary"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "jpg", "jpeg": return "image/jpeg"
        case "png": return "image/png"
        case "svg": return "image/svg+xml"
        case "wasm": return "application/wasm"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }

    /// Maps a URL path to a relative file path inside the guide folder.
    /// "/" and "" mean index.html. "..", encoded or not, and backslashes or NUL bytes are refused.
    /// Empty path segments (a double or trailing slash) are treated as not found.
    static func relativePath(for requestPath: String) -> PathResult {
        guard let decoded = requestPath.removingPercentEncoding,
              !decoded.contains("\0"), !decoded.contains("\\") else { return .refused }
        var path = decoded
        if path.hasPrefix("/") { path.removeFirst() }
        if path.isEmpty { return .file("index.html") }

        var kept: [String] = []
        for part in path.split(separator: "/", omittingEmptySubsequences: false) {
            if part == ".." { return .refused }
            if part == "." { continue }
            if part.isEmpty { return .notFound }
            kept.append(String(part))
        }
        return .file(kept.isEmpty ? "index.html" : kept.joined(separator: "/"))
    }

    /// Parses a single `bytes=` range. Multi-range and malformed headers are ignored (200 full), as RFC 9110 allows.
    static func parseRange(_ header: String?, size: Int64) -> RangeResult {
        guard let header = header?.trimmingCharacters(in: .whitespaces),
              header.lowercased().hasPrefix("bytes=") else { return .full }
        let spec = header.dropFirst("bytes=".count)
        guard !spec.contains(","), let dash = spec.firstIndex(of: "-") else { return .full }
        let first = spec[..<dash].trimmingCharacters(in: .whitespaces)
        let last = spec[spec.index(after: dash)...].trimmingCharacters(in: .whitespaces)
        if last.contains("-") { return .full }

        if first.isEmpty {
            // Suffix form "bytes=-N": the last N bytes.
            guard let suffix = Int64(last) else { return .full }
            guard suffix > 0, size > 0 else { return .unsatisfiable }
            return .partial(max(0, size - suffix)..<size)
        }
        guard let start = Int64(first) else { return .full }
        var end = size - 1
        if !last.isEmpty {
            guard let parsedEnd = Int64(last), parsedEnd >= start else { return .full }
            end = parsedEnd
        }
        guard start < size else { return .unsatisfiable }
        return .partial(start..<(min(end, size - 1) + 1))
    }

    static func reply(path: String, rangeHeader: String?, root: URL) -> Reply {
        let relative: String
        switch relativePath(for: path) {
        case .refused: return textReply(403, "Forbidden")
        case .notFound: return textReply(404, "Not found")
        case .file(let name): relative = name
        }

        // Build the file URL from the same standardized root. standardizedFileURL resolves
        // symlinks such as /tmp to /private/tmp only for paths that exist, so mixing the two breaks the prefix test.
        let rootURL = root.standardizedFileURL.resolvingSymlinksInPath()
        let fileURL = rootURL.appendingPathComponent(relative).standardizedFileURL.resolvingSymlinksInPath()
        guard fileURL.path.hasPrefix(rootURL.path + "/") else { return textReply(403, "Forbidden") }

        var isDirectory: ObjCBool = false
        guard FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDirectory),
              !isDirectory.boolValue,
              let attributes = try? FileManager.default.attributesOfItem(atPath: fileURL.path),
              let sizeNumber = attributes[.size] as? NSNumber else {
            return textReply(404, "Not found")
        }
        let size = sizeNumber.int64Value
        var headers = ["Content-Type": mimeType(forPath: relative), "Accept-Ranges": "bytes"]

        switch parseRange(rangeHeader, size: size) {
        case .full:
            headers["Content-Length"] = String(size)
            return Reply(status: 200, headers: headers, fileURL: fileURL, range: nil, text: nil)
        case .partial(let range):
            headers["Content-Range"] = "bytes \(range.lowerBound)-\(range.upperBound - 1)/\(size)"
            headers["Content-Length"] = String(range.count)
            return Reply(status: 206, headers: headers, fileURL: fileURL, range: range, text: nil)
        case .unsatisfiable:
            headers["Content-Range"] = "bytes */\(size)"
            headers["Content-Length"] = "0"
            return Reply(status: 416, headers: headers, fileURL: nil, range: nil, text: nil)
        }
    }

    private static func textReply(_ status: Int, _ text: String) -> Reply {
        Reply(status: status,
              headers: ["Content-Type": "text/plain; charset=utf-8",
                        "Content-Length": String(text.utf8.count)],
              fileURL: nil, range: nil, text: text)
    }
}
