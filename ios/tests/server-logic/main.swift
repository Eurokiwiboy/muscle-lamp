import Foundation

// Asserts for GuideFileServer, built by scripts/test_server_logic.sh with swiftc on macOS.
// Exit 0 when every check passes, 1 otherwise.
// GUIDE_TEST_PLANT_FAILURE=1 makes one expectation wrong on purpose, to prove the harness can fail.

let plant = ProcessInfo.processInfo.environment["GUIDE_TEST_PLANT_FAILURE"] == "1"
let base: URL = ProcessInfo.processInfo.environment["GUIDE_TEST_DIR"]
    .map { URL(fileURLWithPath: $0, isDirectory: true) }
    ?? FileManager.default.temporaryDirectory.appendingPathComponent("guide-server-tests-\(getpid())", isDirectory: true)
let root = base.appendingPathComponent("Guide", isDirectory: true)

let pattern = Data((0..<1000).map { UInt8($0 % 256) })
do {
    try FileManager.default.createDirectory(at: root.appendingPathComponent("model"), withIntermediateDirectories: true)
    try FileManager.default.createDirectory(at: root.appendingPathComponent("clips"), withIntermediateDirectories: true)
    try pattern.write(to: root.appendingPathComponent("file.bin"))
    try Data("<!doctype html>".utf8).write(to: root.appendingPathComponent("index.html"))
    try Data("console.log(1)".utf8).write(to: root.appendingPathComponent("app.js"))
    try Data("{}".utf8).write(to: root.appendingPathComponent("model/muscles.json"))
    try Data("glb".utf8).write(to: root.appendingPathComponent("model/muscles.glb"))
    try pattern.write(to: root.appendingPathComponent("clips/squat-dark.mp4"))
    try Data("TOP SECRET".utf8).write(to: base.appendingPathComponent("secret.txt"))
} catch {
    print("FAIL could not create fixtures in \(base.path): \(error)")
    exit(1)
}

var passed = 0
var failed = 0

func check(_ ok: Bool, _ name: String, _ detail: @autoclosure () -> String = "") {
    if ok {
        passed += 1
        print("PASS \(name)")
    } else {
        failed += 1
        print("FAIL \(name) \(detail())")
    }
}

func reply(_ path: String, _ range: String? = nil) -> GuideFileServer.Reply {
    GuideFileServer.reply(path: path, rangeHeader: range, root: root)
}

func bytes(_ r: GuideFileServer.Reply) -> Data {
    (try? r.body()) ?? Data()
}

// Whole file.
let whole = reply("/file.bin")
check(whole.status == 200, "whole file is 200", "got \(whole.status)")
check(whole.headers["Content-Length"] == "1000", "whole file Content-Length is 1000", "got \(whole.headers["Content-Length"] ?? "nil")")
check(bytes(whole) == pattern, "whole file bytes match the fixture")

// bytes=0-99: the planted failure changes this expectation.
let firstLength = plant ? 101 : 100
let first = reply("/file.bin", "bytes=0-99")
check(first.status == 206, "bytes=0-99 is 206", "got \(first.status)")
check(first.headers["Content-Range"] == "bytes 0-99/1000", "bytes=0-99 Content-Range", "got \(first.headers["Content-Range"] ?? "nil")")
check(first.headers["Content-Length"] == String(firstLength), "bytes=0-99 Content-Length is \(firstLength)", "got \(first.headers["Content-Length"] ?? "nil")")
check(bytes(first) == Data(pattern.prefix(100)), "bytes=0-99 body is the first 100 bytes")

// bytes=100- : open end.
let open = reply("/file.bin", "bytes=100-")
check(open.status == 206, "bytes=100- is 206", "got \(open.status)")
check(open.headers["Content-Range"] == "bytes 100-999/1000", "bytes=100- Content-Range", "got \(open.headers["Content-Range"] ?? "nil")")
check(bytes(open) == Data(pattern.suffix(from: 100)), "bytes=100- body runs to the end")

// bytes=-50 : suffix.
let suffix = reply("/file.bin", "bytes=-50")
check(suffix.status == 206, "bytes=-50 is 206", "got \(suffix.status)")
check(suffix.headers["Content-Range"] == "bytes 950-999/1000", "bytes=-50 Content-Range", "got \(suffix.headers["Content-Range"] ?? "nil")")
check(bytes(suffix) == Data(pattern.suffix(50)), "bytes=-50 body is the last 50 bytes")

// End beyond the file is clamped.
let clamped = reply("/file.bin", "bytes=0-5000")
check(clamped.headers["Content-Range"] == "bytes 0-999/1000", "bytes=0-5000 clamps to 999", "got \(clamped.headers["Content-Range"] ?? "nil")")

// Out of range: 416.
let outOfRange = reply("/file.bin", "bytes=5000-")
check(outOfRange.status == 416, "bytes=5000- is 416", "got \(outOfRange.status)")
check(outOfRange.headers["Content-Range"] == "bytes */1000", "416 carries Content-Range bytes */1000", "got \(outOfRange.headers["Content-Range"] ?? "nil")")

// Range parser edge cases.
check(GuideFileServer.parseRange("bytes=0-99,200-299", size: 1000) == .full, "multi-range header is ignored")
check(GuideFileServer.parseRange("bytes=9-3", size: 1000) == .full, "reversed range is ignored")
check(GuideFileServer.parseRange("bytes=-0", size: 1000) == .unsatisfiable, "zero suffix is unsatisfiable")

// MIME types.
check(GuideFileServer.mimeType(forPath: "boot.js").hasPrefix("text/javascript"), "MIME .js is text/javascript")
check(GuideFileServer.mimeType(forPath: "module.mjs").hasPrefix("text/javascript"), "MIME .mjs is text/javascript")
check(GuideFileServer.mimeType(forPath: "model/muscles.glb") == "model/gltf-binary", "MIME .glb is model/gltf-binary")
check(GuideFileServer.mimeType(forPath: "clips/squat-dark.mp4") == "video/mp4", "MIME .mp4 is video/mp4")
check(GuideFileServer.mimeType(forPath: "model/muscles.json").hasPrefix("application/json"), "MIME .json is application/json")
check(GuideFileServer.mimeType(forPath: "x.unknownext") == "application/octet-stream", "unknown extension is octet-stream")
check(reply("/clips/squat-dark.mp4").headers["Content-Type"] == "video/mp4", "served .mp4 carries video/mp4")

// Root and missing files.
let root200 = reply("/")
check(root200.status == 200 && bytes(root200) == Data("<!doctype html>".utf8), "/ serves index.html")
check(reply("/nope.js").status == 404, "missing file is 404", "got \(reply("/nope.js").status) \(reply("/nope.js").headers)")

// Path escapes are refused with 403 and never leak the file outside Guide.
for escape in ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/%2e%2e%2fsecret.txt", "/clips/../../secret.txt"] {
    let r = reply(escape)
    check(r.status == 403 && !(bytes(r).elementsEqual("TOP SECRET".utf8)), "escape \(escape) is refused", "got \(r.status)")
}
// A double slash is not an escape but is not a file either.
check(reply("//etc/passwd").status == 404, "double slash path is 404")

// Summary.
print("\(passed) passed, \(failed) failed\(plant ? " (planted failure active)" : "")")
exit(failed == 0 ? 0 : 1)
