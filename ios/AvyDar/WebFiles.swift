import Foundation
import WebKit

/// Serves AvyDar's own files to the map from the phone, so it opens with no signal.
/// A newer version from the website is downloaded in full first, and used the next time the app opens.
final class WebFiles: NSObject, WKURLSchemeHandler {
    static let site = URL(string: "https://nomatting.github.io/Jones-pass/")!
    static let home = URL(string: "avydar://localhost/index.html")!

    private let store = UserDefaults.standard
    private let built = Bundle.main.url(forResource: "web", withExtension: nil)!
    private var root: URL
    private var checked = Date.distantPast
    var onUpdate: (() -> Void)?

    private static var base: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("web")
    }

    override init() {
        root = built
        super.init()
        // A freshly installed app starts from the files it came with.
        let v = Self.version(built) ?? ""
        if store.string(forKey: "builtWith") != v {
            store.set(v, forKey: "builtWith")
            store.removeObject(forKey: "webVersion")
            try? FileManager.default.removeItem(at: Self.base)
        }
        useNewest()
    }

    func useNewest() {
        guard let v = store.string(forKey: "webVersion") else { return }
        let dir = Self.base.appendingPathComponent(v)
        if Self.version(dir) == v { root = dir }
    }

    private static func version(_ dir: URL) -> String? {
        guard let s = try? String(contentsOf: dir.appendingPathComponent("sw.js"), encoding: .utf8) else { return nil }
        return match(s, "const V='avydar-([0-9a-f]+)'")
    }

    private static func match(_ s: String, _ pattern: String) -> String? {
        guard let re = try? NSRegularExpression(pattern: pattern),
              let m = re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)),
              let r = Range(m.range(at: 1), in: s) else { return nil }
        return String(s[r])
    }

    // MARK: updates

    func checkForUpdate() {
        guard Date().timeIntervalSince(checked) > 600 else { return }
        checked = Date()
        Task { await fetchUpdate() }
    }

    private func get(_ name: String) async throws -> Data {
        let q = URLRequest(url: Self.site.appendingPathComponent(name), cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 60)
        let (data, r) = try await URLSession.shared.data(for: q)
        guard (r as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return data
    }

    private func fetchUpdate() async {
        do {
            let sw = try await get("sw.js")
            guard let s = String(data: sw, encoding: .utf8), let v = Self.match(s, "const V='avydar-([0-9a-f]+)'"),
                  let list = Self.match(s, "FILES=(\\[[^\\]]*\\])"),
                  let names = try JSONSerialization.jsonObject(with: Data(list.utf8)) as? [String] else { return }
            if v == Self.version(root) || v == store.string(forKey: "webVersion") { return }
            let dir = Self.base.appendingPathComponent(v), fm = FileManager.default
            try? fm.removeItem(at: dir)
            try fm.createDirectory(at: dir, withIntermediateDirectories: true)
            for n in names where n != "./" {
                guard n.range(of: "^[A-Za-z0-9_-][A-Za-z0-9._-]*$", options: .regularExpression) != nil else { throw URLError(.badURL) }
                let d = try await get(n)
                if n == "index.html" {
                    let page = String(data: d, encoding: .utf8) ?? ""
                    guard page.contains(v), page.contains("AvyNative") else { throw URLError(.cannotParseResponse) }
                }
                try d.write(to: dir.appendingPathComponent(n))
            }
            // Written last: a folder with no sw.js is never used.
            try sw.write(to: dir.appendingPathComponent("sw.js"))
            store.set(v, forKey: "webVersion")
            for old in (try? fm.contentsOfDirectory(at: Self.base, includingPropertiesForKeys: nil)) ?? [] where old.lastPathComponent != v && old.path != root.path {
                try? fm.removeItem(at: old)
            }
            await MainActor.run { onUpdate?() }
        } catch {}
    }

    // MARK: serving

    private static let types = ["html": "text/html", "js": "text/javascript", "json": "application/json", "png": "image/png",
                                "woff2": "font/woff2", "webmanifest": "application/manifest+json"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let u = task.request.url!
        let name = u.lastPathComponent.isEmpty || u.lastPathComponent == "/" ? "index.html" : u.lastPathComponent
        guard let data = try? Data(contentsOf: root.appendingPathComponent(name)) else {
            task.didReceive(HTTPURLResponse(url: u, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            task.didFinish()
            return
        }
        let type = Self.types[(name as NSString).pathExtension] ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: u, statusCode: 200, httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": type, "Content-Length": "\(data.count)", "Cache-Control": "no-store"])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
