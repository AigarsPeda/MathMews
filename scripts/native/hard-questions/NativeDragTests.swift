import XCTest
final class NativeDragTests: XCTestCase {
 let app = XCUIApplication(bundleIdentifier: "com.mathmews.app")
 override func setUpWithError() throws {
  continueAfterFailure = false
  app.activate()
  XCTAssertTrue(app.staticTexts["Hard question review"].waitForExistence(timeout: 15))
 }
 func shot(_ name: String) {
  let item = XCTAttachment(screenshot: app.screenshot()); item.name = name; item.lifetime = .keepAlways; add(item)
 }
 func top() { app.swipeDown() }
 func testInferredFractionAndCounterexampleStayHidden() {
  app.buttons["Fractions"].tap()
  XCTAssertFalse(app.descendants(matching: .any)["1/3"].firstMatch.exists)
  shot("fraction-before")
  app.buttons["Wrong feedback"].tap()
  XCTAssertFalse(app.descendants(matching: .any)["1/3"].firstMatch.exists)
  app.buttons["Success feedback"].tap()
  XCTAssertTrue(app.descendants(matching: .any)["1/3"].firstMatch.waitForExistence(timeout: 3))
  top(); app.buttons["Claims"].tap()
  XCTAssertFalse(app.staticTexts["25 > 25"].exists)
  shot("claim-before")
  app.buttons["Wrong feedback"].tap()
  XCTAssertFalse(app.staticTexts["25 > 25"].exists)
  app.buttons["Success feedback"].tap()
  XCTAssertTrue(app.staticTexts["25 > 25"].waitForExistence(timeout: 3))
  top(); app.buttons["Fractions"].tap(); app.buttons["Latviski"].tap(); top()
  XCTAssertFalse(app.descendants(matching: .any)["1/3"].firstMatch.exists)
  shot("fraction-latvian-before")
  app.buttons["English"].tap(); top()
 }
 func testHardPromptsLeaveTheMethodToTheLearner() {
  app.buttons["Operations"].tap()
  XCTAssertTrue(app.staticTexts["Place operation signs between 11, 7 and 12 to make 95."].exists)
  XCTAssertTrue(app.staticTexts["Fill each gap, then check your answer."].exists)
  XCTAssertFalse(app.staticTexts["Fill each gap. Multiplication and division come first. Then check."].exists)
  shot("operations-before")
  app.buttons["Discount"].tap()
  XCTAssertTrue(app.staticTexts["This book is at half price. What does it cost now?"].exists)
  shot("discount-before")
  app.buttons["Estimate"].tap()
  XCTAssertTrue(app.staticTexts["Anna walks 48 m and then 33 m. Round the total distance to the nearest ten."].exists)
  shot("estimate-before")
  app.buttons["Area"].tap()
  XCTAssertFalse(app.staticTexts["8 × 6 = ?"].exists)
  shot("area-without-equation")
 }
}
