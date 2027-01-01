import SwiftUI
import WebKit

@main
struct AvyDarApp: App {
    init() { _ = Tracker.shared }
    var body: some Scene {
        WindowGroup { MapScreen().ignoresSafeArea().preferredColorScheme(.dark) }
    }
}

struct MapScreen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> MapController { MapController() }
    func updateUIViewController(_ c: MapController, context: Context) {}
}

final class MapController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    private let files = WebFiles()
    private var web: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()
        let dark = UIColor(red: 13 / 255, green: 19 / 255, blue: 25 / 255, alpha: 1)
        view.backgroundColor = dark
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(files, forURLScheme: "avydar")
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        let shim = try! String(contentsOf: Bundle.main.url(forResource: "shim", withExtension: "js")!, encoding: .utf8)
        c.userContentController.addUserScript(WKUserScript(source: shim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "avy")
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = dark
        view.addSubview(web)
        web.load(URLRequest(url: WebFiles.home))

        let t = Tracker.shared
        t.onFix = { [weak self] p in self?.call("_pos", p) }
        t.onDenied = { [weak self] in self?.call("_err", [1]) }
        files.onUpdate = { [weak self] in self?.call("_update", []) }
        files.checkForUpdate()
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.files.checkForUpdate()
        }
    }

    private func call(_ f: String, _ a: [Double]) {
        web.evaluateJavaScript("window.AvyNative&&AvyNative.\(f)([\(a.map { String($0) }.joined(separator: ","))])", completionHandler: nil)
    }

    // MARK: messages from the map

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == "avydar",
              let b = m.body as? [String: Any], let n = b["n"] as? String else { return replyHandler(nil, "Not allowed") }
        let t = Tracker.shared
        switch n {
        case "geo": t.wantsFix = b["on"] as? Bool ?? false
        case "start": t.start(b["id"] as? String ?? "")
        case "pause": t.pause()
        case "stop": t.stop()
        case "since":
            guard let id = b["id"] as? String, id == t.id, let from = b["from"] as? Int, from >= 0, from < t.points.count else { return replyHandler([], nil) }
            return replyHandler(Array(t.points[from..<min(t.points.count, from + 2000)]), nil)
        case "share": share(b)
        case "log": NSLog("AVYLOG %@", String((b["t"] as? String ?? "").prefix(300)))
        case "reload":
            files.useNewest()
            web.load(URLRequest(url: WebFiles.home))
        default: return replyHandler(nil, "Unknown")
        }
        replyHandler(true, nil)
    }

    private func share(_ b: [String: Any]) {
        var items: [Any] = []
        if let text = b["text"] as? String, !text.isEmpty { items.append(text) }
        if let s = b["url"] as? String, let u = URL(string: s) { items.append(u) }
        if let name = b["file"] as? String, let data = b["data"] as? String {
            let u = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
            try? Data(data.utf8).write(to: u)
            items = [u]
        }
        guard !items.isEmpty else { return }
        let s = UIActivityViewController(activityItems: items, applicationActivities: nil)
        s.popoverPresentationController?.sourceView = view
        s.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 1, height: 1)
        present(s, animated: true)
    }

    // MARK: web view

    /// Only AvyDar itself opens in here. Links such as the CAIC forecast open in the browser.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if u.scheme == "avydar" || u.scheme == "about" || u.scheme == "blob" { return decisionHandler(.allow) }
        if u.scheme == "https" || u.scheme == "tel" { UIApplication.shared.open(u) }
        decisionHandler(.cancel)
    }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, u.scheme == "https" { UIApplication.shared.open(u) }
        return nil
    }

    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(type == .camera && f.isMainFrame ? .grant : .deny)
    }

    func webView(_ w: WKWebView, requestDeviceOrientationAndMotionPermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(f.isMainFrame ? .grant : .deny)
    }

    /// iPhone can drop the map to save memory while another app is open. Tracking is separate and carries on.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        NSLog("AVYLOG the map was dropped, opening it again")
        w.load(URLRequest(url: WebFiles.home))
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { NSLog("AVYLOG loaded") }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { NSLog("AVYLOG load failed %@", e.localizedDescription) }
}
