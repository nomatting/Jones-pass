import CoreLocation
import XCTest

/// Starts a ski day, opens another app, goes up and down a slope twice, then comes back and checks both runs are there.
final class BackgroundTest: XCTestCase {
    let top = (39.770534, -105.888014), base = (39.764263, -105.902195)   // 1.4 km, 544 m of drop

    func go(_ a: (Double, Double), _ b: (Double, Double), seconds: Double) {
        let t0 = Date()
        while true {
            let f = min(1, Date().timeIntervalSince(t0) / seconds)
            let c = CLLocationCoordinate2D(latitude: a.0 + (b.0 - a.0) * f, longitude: a.1 + (b.1 - a.1) * f)
            XCUIDevice.shared.location = XCUILocation(location: CLLocation(coordinate: c, altitude: 3500, horizontalAccuracy: 5,
                verticalAccuracy: 5, course: 0, speed: 1400 / seconds, timestamp: Date()))
            if f == 1 { return }
            Thread.sleep(forTimeInterval: 1)
        }
    }

    func snap(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    func testRecordsWhileAnotherAppIsOpen() {
        continueAfterFailure = false
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: base.0, longitude: base.1))
        let app = XCUIApplication()
        app.launch()
        let open = app.webViews.buttons["Ski day tracker"]
        let opened = open.waitForExistence(timeout: 180)
        if !opened { for l in app.debugDescription.split(separator: "\n").prefix(150) { print("AVY", l) } }
        XCTAssertTrue(opened)
        snap("1 opened")
        open.tap()
        let start = app.webViews.buttons["Start ski day"]
        XCTAssertTrue(start.waitForExistence(timeout: 30), app.debugDescription)
        start.tap()
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow While Using App"]
        if allow.waitForExistence(timeout: 30) { allow.tap() }
        XCTAssertTrue(app.webViews.buttons["Finish"].waitForExistence(timeout: 30), app.debugDescription)
        Thread.sleep(forTimeInterval: 5)
        snap("2 recording")

        let other = XCUIApplication(bundleIdentifier: "com.apple.Maps")
        other.activate()
        Thread.sleep(forTimeInterval: 5)
        for _ in 0..<2 {
            go(base, top, seconds: 175)
            go(top, base, seconds: 100)
        }
        print("AVY state while away:", app.state.rawValue, "other app:", other.state.rawValue)
        snap("3 other app")
        XCTAssertNotEqual(app.state, .runningForeground)

        app.activate()
        Thread.sleep(forTimeInterval: 15)
        snap("4 back")
        let words = app.webViews.staticTexts.allElementsBoundByIndex.map { $0.label }
        print("AVY words:", words.joined(separator: " | "))
        XCTAssertTrue(words.contains { $0.contains("2 runs so far") || $0.hasPrefix("Run 2") }, words.joined(separator: " | "))
    }
}
