import XCTest
final class NativeDragTests: XCTestCase {
 let app = XCUIApplication(bundleIdentifier: "com.mathmews.app")
 override func setUpWithError() throws {
  continueAfterFailure = false
  app.activate()
  XCTAssertTrue(app.staticTexts["Practice variety review"].waitForExistence(timeout: 15))
 }
 func shot(_ name: String) {
  let item = XCTAttachment(screenshot: app.screenshot()); item.name = name; item.lifetime = .keepAlways; add(item)
 }
 func solve(_ answer: String) {
  let socket = app.buttons["machine-rule-socket"], gap = app.buttons["pattern-next-gap"]
  if app.buttons["response-key-0"].exists {
   for digit in answer { app.buttons["response-key-" + String(digit)].tap() }
  } else if app.buttons[answer].exists {
   app.buttons[answer].tap()
  } else if socket.exists {
   app.buttons["machine-rule-" + answer].tap()
  } else if gap.exists {
   app.buttons[answer].tap()
  } else {
   let choice = app.buttons.matching(NSPredicate(format: "label == %@ OR label == %@", "Answer \(answer)", "Atbilde \(answer)")).firstMatch
   XCTAssertTrue(choice.waitForExistence(timeout: 3), app.debugDescription)
   choice.tap()
  }
  app.buttons["Check"].tap()
  XCTAssertTrue(app.staticTexts["Correct answer"].waitForExistence(timeout: 3))
 }
 func next() { app.buttons["Next activity"].tap() }
 func testPatternMissionsChangeRulesAndInteraction() {
  app.buttons["Music boss"].tap()
  solve("31"); next(); solve("+1"); next()
  XCTAssertTrue(app.buttons["response-key-0"].exists)
  shot("music-boss-missing-beat"); solve("25")
  app.buttons["Signal boss"].tap()
  solve("8"); next(); solve("146"); next()
  XCTAssertTrue(app.buttons["pattern-next-gap"].exists)
  shot("signal-boss-missing-code"); solve("50")
 }
 func testPatternsChangeRulesAndInteractionWithinTheLesson() {
  app.buttons["Hard"].tap()
  XCTAssertTrue(app.staticTexts["Anna saves coins every week. What comes next?"].exists)
  XCTAssertFalse(app.staticTexts["Every step uses ×3. What comes next?"].exists)
  solve("80"); next()
  shot("hard-missing-term"); solve("125"); next()
  XCTAssertTrue(app.buttons["Yes"].exists)
  shot("hard-missing-number"); solve("Yes"); next()
  shot("hard-final-pattern"); solve("166")
  app.buttons["Easy"].tap()
  solve("Star"); next(); solve("Yes"); next()
  XCTAssertTrue(app.buttons["Answer Balloon"].exists)
  shot("easy-missing-number"); solve("Balloon"); next(); solve("Ball")
  app.buttons["More Hard"].tap(); app.buttons["Latviski"].tap()
  XCTAssertTrue(app.staticTexts["Anna katru nedēļu skaita ūdensrozes dīķī. Kurš skaitlis turpina rindu?"].exists)
  solve("48"); next(); solve("10"); next()
  XCTAssertTrue(app.buttons["Atbilde 20"].exists)
  shot("latvian-missing-number"); solve("20"); next(); solve("112")
  app.buttons["English"].tap()
 }
}
