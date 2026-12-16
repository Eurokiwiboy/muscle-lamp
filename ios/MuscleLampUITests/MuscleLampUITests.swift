import XCTest

/// UI tests drive the guide inside WKWebView. Web content is exposed to XCUITest through the
/// accessibility tree, so each check looks for an element by its visible label.
final class MuscleLampUITests: XCTestCase {

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    /// The app loads the bundled guide and shows its heading.
    /// "Muscle Lamp" is the h1 in index.html. It is static HTML, so it shows before any
    /// module script runs, which makes it a clean check that the scheme handler served the page.
    func testGuideLoadsFromBundleAndShowsHeading() throws {
        let app = XCUIApplication()
        app.launch()

        let web = app.webViews["guideWebView"]
        XCTAssertTrue(web.waitForExistence(timeout: 20), "guide web view did not appear within 20 s")

        let heading = web.descendants(matching: .any)
            .matching(NSPredicate(format: "label CONTAINS %@", "Muscle Lamp"))
            .firstMatch
        XCTAssertTrue(heading.waitForExistence(timeout: 20), "the guide heading is not visible")
    }

    /// Starts a session and steps through it until the first rendered clip is on screen.
    /// index.html gives the video the label "Rendered muscle model doing the exercise...", and
    /// app.js shows it only for exercises whose demo id has a CLIPS entry .
    /// Reaching that screen depends on the plan's date, so this test can fail for reasons
    /// unrelated to the video. It is not verified yet.
    func testClipVideoIsPresentDuringSession() throws {
        let app = XCUIApplication()
        app.launch()

        let web = app.webViews["guideWebView"]
        XCTAssertTrue(web.waitForExistence(timeout: 20), "guide web view did not appear within 20 s")

        let start = web.buttons["Start session"]
        XCTAssertTrue(start.waitForExistence(timeout: 20),
                      "no 'Start session' button: the day view shows no session for the selected date")
        start.tap()

        let clip = web.descendants(matching: .any)
            .matching(NSPredicate(format: "label CONTAINS %@", "Rendered muscle model doing the exercise"))
            .firstMatch

        let advanceLabels = ["Set done", "Skip rest", "Skip exercise", "Start hold", "Start 5 min timer", "Done, continue"]
        var taps = 0
        while !clip.exists && taps < 80 {
            guard let next = advanceLabels.lazy.map({ web.buttons[$0] }).first(where: { $0.exists && $0.isHittable }) else {
                break
            }
            next.tap()
            taps += 1
        }
        XCTAssertTrue(clip.waitForExistence(timeout: 5),
                      "no clip video element after \(taps) taps through the session")
    }
}
