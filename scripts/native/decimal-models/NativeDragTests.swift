import XCTest
final class NativeLaunchTests: XCTestCase {
 func testHomeReady() {
  let app = XCUIApplication(bundleIdentifier: "com.mathmews.app"); app.activate()
  let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  if springboard.buttons["Open"].waitForExistence(timeout: 2) { springboard.buttons["Open"].tap() }
  if app.buttons["Open"].exists { app.buttons["Open"].tap() }
  let developerIntro = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'This is the developer menu'")).firstMatch
  if developerIntro.waitForExistence(timeout: 15), app.buttons["Continue"].exists { app.buttons["Continue"].tap() }
  let reload = app.buttons["Reload"]
  if reload.exists {
   let window = app.windows.firstMatch.frame
   let close = app.buttons.allElementsBoundByIndex.first { $0.isHittable && $0.frame.midX > window.width * 0.8 && $0.frame.maxY <= reload.frame.minY && $0.frame.minY > window.height * 0.25 }
   XCTAssertNotNil(close); close?.tap()
  }
  let settings = app.buttons.matching(NSPredicate(format: "label == 'Open settings' OR label == 'Atvērt iestatījumus'")).firstMatch
  // The isolated reward fixture supplies onboarding and progress itself.
  // A fresh simulator may stop at onboarding; never create a cloud save for QA.
  let onboarding = app.textFields.firstMatch
  let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
   (settings.exists && settings.isHittable) || (onboarding.exists && onboarding.isHittable) || app.buttons["pilot-next"].exists
  }, object: nil)
  XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 60), .completed)
 }
}
final class NativeDragTests: XCTestCase {
 let app = XCUIApplication(bundleIdentifier: "com.mathmews.app")
 func expect(_ text: String) { XCTAssertTrue(app.staticTexts[text].waitForExistence(timeout: 8), "Missing \(text)\n\(app.debugDescription)") }
 func tap(_ id: String, _ times: Int = 1) {
  let button=app.buttons[id]; XCTAssertTrue(button.waitForExistence(timeout: 8), id)
  for _ in 0..<times {
   for _ in 0..<3 { if button.isHittable { break }; app.scrollViews.firstMatch.swipeUp() }
   XCTAssertTrue(button.isEnabled, id); XCTAssertTrue(button.isHittable, id); button.tap()
  }
 }
 func gridCell(_ count: Int, _ scale: Int) {
  let grid=app.descendants(matching: .any)["decimal-grid"].firstMatch
  XCTAssertTrue(grid.waitForExistence(timeout: 8)); XCTAssertTrue(grid.isHittable)
  XCTAssertEqual(grid.frame.width, grid.frame.height, accuracy: 1, "The grid must be a square whole")
  grid.coordinate(withNormalizedOffset: CGVector(dx: (Double((count-1)%10)+0.5)/10, dy: scale == 10 ? 0.5 : (Double((count-1)/10)+0.5)/10)).tap()
 }
 func shot(_ name: String) { let a=XCTAttachment(screenshot: app.screenshot()); a.name=name; a.lifetime = .keepAlways; add(a) }
 func next() { tap("pilot-next"); app.scrollViews.firstMatch.swipeDown() }
 func openRoute(_ path: String) {
  XCUIDevice.shared.system.open(URL(string: "mathmews://" + path)!)
  let dialog = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Open"]
  if dialog.exists { dialog.tap() }
 }
 func column(_ unit: String, has count: Int) {
  let cell = app.descendants(matching: .any)["decimal-column-" + unit].firstMatch
  let match = NSPredicate(format: "label ENDSWITH %@", ": " + String(count))
  XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: match, object: cell)], timeout: 5), .completed, unit)
 }
 func testBuildCatalogBlocks() {
  continueAfterFailure = false
  let checks = ["en": "Check answer", "lv": "Pārbaudīt atbildi", "ru": "Проверить ответ"]
  defer { openRoute("/decimal-models-qa") }
  for (slot, locale, tenths, hundredths) in [("7-4", "en", 7, 0), ("8-4", "en", 2, 4), ("8-4", "lv", 2, 4), ("8-4", "ru", 2, 4)] {
   openRoute("puzzle-layout-qa?example=v2-medium-fractions-explore-" + slot + "&locale=" + locale)
   let check = app.buttons[checks[locale]!]
   XCTAssertTrue(check.waitForExistence(timeout: 20)); XCTAssertFalse(check.isEnabled)
   column("tenths", has: 0); shot("w22a-block-" + slot + "-" + locale + "-empty")
   tap("decimal-add-tenths"); column("tenths", has: 1); XCTAssertTrue(check.isEnabled)
   shot("w22a-block-" + slot + "-" + locale + "-part")
   tap("decimal-remove-tenths"); column("tenths", has: 0)
   tap("decimal-add-tenths", tenths)
   if hundredths > 0 { tap("decimal-add-hundredths", hundredths); column("hundredths", has: hundredths) }
   column("tenths", has: tenths); check.tap()
   let equation = app.descendants(matching: .any)["play-proof-equation"].firstMatch
   XCTAssertTrue(equation.waitForExistence(timeout: 16))
   let target = hundredths == 0 ? "0.7" : locale == "en" ? "0.24" : "0,24"
   XCTAssertTrue(equation.label.hasSuffix("= " + target), equation.label)
   shot("w22a-block-" + slot + "-" + locale + "-checked")
  }
 }
 func testDecimalModels() {
  continueAfterFailure=false; app.activate()
  openRoute("/decimal-models-qa")
  XCTAssertTrue(app.buttons["pilot-next"].waitForExistence(timeout: 20))
  XCTAssertFalse(app.buttons["pilot-check"].isEnabled)
  gridCell(1,10); expect("Grid 1"); tap("pilot-check"); expect("Try again")
  for cell in 2...4 { gridCell(cell,10) }
  expect("Grid 4"); shot("en-grid-tenths"); tap("pilot-check"); expect("Correct")
  next()
  let tenths = app.descendants(matching: .any)["decimal-tenths-board"].firstMatch
  XCTAssertTrue(tenths.waitForExistence(timeout: 8))
  for column in 0..<3 {
   tenths.coordinate(withNormalizedOffset: CGVector(dx: (Double(column) + 0.5) / 10, dy: 0.5)).tap()
  }
  expect("Columns 0/3/0"); shot("en-build-tenths"); tap("pilot-check"); expect("Correct")
  next(); tap("pilot-language"); XCTAssertEqual(app.buttons["pilot-language"].label,"English")
  gridCell(76,100); expect("Grid 1"); gridCell(76,100); expect("Grid 0")
  for cell in 1...9 { gridCell(cell,100) }
  expect("Grid 9"); shot("lv-small-hundredths"); tap("pilot-check"); expect("Correct")
  next(); tap("decimal-add-hundredths",5); expect("Columns 0/0/5"); shot("lv-build-decimal"); tap("pilot-check"); expect("Correct")
  next(); XCTAssertFalse(app.buttons["pilot-check"].isEnabled)
  shot("lv-before-exchange"); tap("decimal-exchange"); expect("Columns 1/4/6")
  let exchange = app.buttons["decimal-exchange"]
  let finished = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == true AND enabled == false"), object: exchange)
  XCTAssertEqual(XCTWaiter.wait(for: [finished], timeout: 8), .completed)
  tap("decimal-place-reset"); expect("Columns none/none/none"); XCTAssertFalse(app.buttons["pilot-check"].isEnabled)
  tap("decimal-exchange"); shot("lv-after-exchange"); tap("pilot-check"); expect("Correct")
  next(); tap("decimal-exchange"); expect("Columns 1/4/13"); shot("lv-split-tenth"); tap("pilot-check"); expect("Correct")
  next(); tap("decimal-add-ones"); tap("decimal-add-hundredths",4); expect("Columns 1/0/4")
  shot("lv-zero-placeholder"); tap("pilot-check"); expect("Correct")
 }
}
