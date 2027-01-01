import CoreLocation
import UIKit

/// Records where you go with iPhone's own location service. While a ski day is on, this keeps running
/// with the phone locked or another app open, and every point goes straight to a file, so nothing is lost.
final class Tracker: NSObject, CLLocationManagerDelegate {
    static let shared = Tracker()

    private let lm = CLLocationManager()
    private let store = UserDefaults.standard
    private var file: FileHandle?
    private var last: CLLocation?
    private(set) var points: [[Double]] = []
    private(set) var id = ""
    private(set) var recording = false

    /// The map on screen wants live positions.
    var wantsFix = false { didSet { apply() } }
    var onFix: (([Double]) -> Void)?
    var onDenied: (() -> Void)?

    private override init() {
        super.init()
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyBest
        lm.distanceFilter = kCLDistanceFilterNone
        lm.activityType = .otherNavigation
        lm.pausesLocationUpdatesAutomatically = false
        id = store.string(forKey: "recId") ?? ""
        if !id.isEmpty {
            load()
            recording = store.bool(forKey: "recOn")
        }
        for name in [UIApplication.didEnterBackgroundNotification, UIApplication.willEnterForegroundNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(moved(_:)), name: name, object: nil)
        }
    }

    private var inBackground = false
    @objc private func moved(_ n: Notification) {
        inBackground = n.name == UIApplication.didEnterBackgroundNotification
        apply()
    }

    private func url(_ id: String) -> URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("day-\(id).txt")
    }

    private func load() {
        points = []
        guard let text = try? String(contentsOf: url(id), encoding: .utf8) else { return }
        for line in text.split(separator: "\n") {
            let v = line.split(separator: ",").compactMap { Double($0) }
            if v.count == 7 { points.append(v) }
        }
    }

    func start(_ newId: String) {
        guard !newId.isEmpty, newId.allSatisfy({ $0.isNumber }) else { return }
        if newId != id {
            clear()
            id = newId
            load()
        }
        recording = true
        store.set(id, forKey: "recId")
        store.set(true, forKey: "recOn")
        apply()
    }

    func pause() {
        recording = false
        last = nil
        store.set(false, forKey: "recOn")
        apply()
    }

    /// The day is saved in AvyDar, so this copy can go.
    func stop() {
        recording = false
        clear()
        apply()
    }

    private func clear() {
        try? file?.close()
        file = nil
        last = nil
        if !id.isEmpty { try? FileManager.default.removeItem(at: url(id)) }
        id = ""
        points = []
        store.removeObject(forKey: "recId")
        store.set(false, forKey: "recOn")
    }

    private func apply() {
        let run = recording || (wantsFix && !inBackground)
        guard run else {
            lm.stopUpdatingLocation()
            lm.allowsBackgroundLocationUpdates = false
            return
        }
        switch lm.authorizationStatus {
        case .notDetermined:
            lm.requestWhenInUseAuthorization()
        case .denied, .restricted:
            onDenied?()
        default:
            if lm.accuracyAuthorization == .reducedAccuracy {
                lm.requestTemporaryFullAccuracyAuthorization(withPurposeKey: "Track")
            }
            lm.allowsBackgroundLocationUpdates = recording
            lm.showsBackgroundLocationIndicator = recording
            lm.startUpdatingLocation()
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if manager.authorizationStatus != .notDetermined { apply() }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if (error as? CLError)?.code == .denied { onDenied?() }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for l in locations {
            guard l.horizontalAccuracy >= 0, abs(l.timestamp.timeIntervalSinceNow) < 30 else { continue }
            let p = [(l.timestamp.timeIntervalSince1970 * 1000).rounded(), l.coordinate.latitude, l.coordinate.longitude,
                     l.horizontalAccuracy, l.verticalAccuracy > 0 ? l.altitude : -99999, l.verticalAccuracy, l.speed]
            if wantsFix && !inBackground { onFix?(p) }
            guard recording, l.horizontalAccuracy <= 100 else { continue }
            if let q = last, l.distance(from: q) < 5, l.timestamp.timeIntervalSince(q.timestamp) < 10 { continue }
            last = l
            points.append(p)
            write(p)
        }
    }

    private func write(_ p: [Double]) {
        if file == nil {
            let u = url(id)
            if !FileManager.default.fileExists(atPath: u.path) {
                FileManager.default.createFile(atPath: u.path, contents: nil,
                    attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
            }
            file = try? FileHandle(forWritingTo: u)
            _ = try? file?.seekToEnd()
        }
        try? file?.write(contentsOf: Data((p.map { String($0) }.joined(separator: ",") + "\n").utf8))
    }
}
