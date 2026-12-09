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
   (settings.exists && settings.isHittable) || (onboarding.exists && onboarding.isHittable) || app.buttons["pilot-next"].exists || app.buttons["Level 1"].exists
  }, object: nil)
  XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 60), .completed)
 }
}

final class NativeDragTests: XCTestCase {
 let app = XCUIApplication(bundleIdentifier: "com.mathmews.app")
 let cases: [[String]] = [["The long hand points down. What time is it?","Answer 1:30","Answer 2:30","en"],["How many books did Anna and Max read altogether?","Answer 25","Answer 20","en"],["The mouse hops 1 square right. Where is it now?","grid-choice-5","grid-choice-6","en"],["Move the arrow 1 square right and 1 square down. Where does it stop?","grid-choice-13","grid-choice-12","en"],["Anna’s apples come in a pack of four. What does one apple cost?","Answer €0.50","Answer €0.45","en"],["Max pours water into the jug. How many cups is that?","Answer 1","Answer 2","en"],["How many unit cubes are in this single layer?","Answer 6","Answer 9","en"],["The clock shows when Max’s train leaves in the afternoon. How does a 24-hour timetable write that time?","Answer 15:15","Answer 3:15","en"],["Diagrammā dota vidējā vērtība. Cik grāmatu izlasīja Anna?","Atbilde 8","Atbilde 6","lv"],["Книга за полцены. Сколько она стоит теперь?","Ответ €4,00","Ответ €3,00","ru"],["Сколько бутылок по 500 мл нужно, чтобы вошло всё?","Ответ 2","Ответ 3","ru"]]
 func tap(_ id: String) {
  let b=app.buttons[id]; XCTAssertTrue(b.waitForExistence(timeout: 8), id)
  if !b.isHittable {
   let containing = app.scrollViews.containing(.button, identifier: id).allElementsBoundByIndex
   let scroll = containing.last ?? app.scrollViews.firstMatch
   for _ in 0..<5 {
    if b.isHittable { break }
    if b.frame.midY < scroll.frame.midY { scroll.swipeDown() } else { scroll.swipeUp() }
   }
  }
  XCTAssertTrue(b.isHittable, "\(id)\n\(app.debugDescription)"); b.tap()
 }
 func shot(_ name: String) { let a=XCTAttachment(screenshot: app.screenshot()); a.name=name; a.lifetime = .keepAlways; add(a) }
 func testBanknoteChoiceActsOnFirstTap() {
  continueAfterFailure = false
  let route = "mathmews://puzzle-layout-qa?example=v2-easy-money-lesson-6-2&locale=en"
  XCUIDevice.shared.system.open(URL(string: route)!)
  defer { XCUIDevice.shared.system.open(URL(string: "mathmews:///everyday-qa")!) }
  let check = app.buttons["Check answer"]
  XCTAssertTrue(check.waitForExistence(timeout: 20))
  XCTAssertFalse(check.isEnabled)
  for label in ["€1", "€2", "€5"] {
   let choice = app.buttons["Answer " + label]
   tap("Answer " + label)
   XCTAssertTrue(choice.isSelected)
   XCTAssertTrue(check.isEnabled)
  }
  check.tap()
  XCTAssertTrue(app.buttons["See result"].waitForExistence(timeout: 15))
 }
 func testPuzzleClarity() {
  continueAfterFailure=false; app.activate()
  let springboard=XCUIApplication(bundleIdentifier: "com.apple.springboard")
  if springboard.buttons["Open"].waitForExistence(timeout:2) { springboard.buttons["Open"].tap() }
  if app.buttons["Open"].exists { app.buttons["Open"].tap() }
  tap("pilot-clarity")
  for i in 0..<6 {
   shot("clarity-\(i)-en")
   if i == 0 {
    XCTAssertTrue(app.descendants(matching:.any).matching(NSPredicate(format:"label CONTAINS 'whole pack'")).firstMatch.waitForExistence(timeout:8))
    tap("pilot-help"); XCTAssertTrue(app.staticTexts["Find the price of one"].waitForExistence(timeout:8)); shot("clarity-pack-help"); tap("Try my puzzle")
   }
   if i == 1 || i == 2 {
    tap("pilot-language"); shot("clarity-container-\(i)-lv-320")
    tap("pilot-language"); shot("clarity-container-\(i)-ru-320")
    tap("pilot-language")
   }
   if i != 4 {
    let answer = ["€1.50","1","2","8","7","2 c"][i]
    tap("Answer " + answer); tap("pilot-check"); XCTAssertTrue(app.staticTexts["Correct"].exists)
   }
   if i == 4 {
    XCTAssertTrue(app.descendants(matching:.any)["4 in the tray"].exists)
    XCTAssertTrue(app.descendants(matching:.any)["3 to add"].exists)
    tap("Answer 7"); tap("pilot-check"); XCTAssertTrue(app.staticTexts["Correct"].exists)
    tap("pilot-language"); shot("clarity-shells-lv-320")
    tap("pilot-language"); shot("clarity-shells-ru-320")
    tap("pilot-language")
   }
   if i < 5 { tap("pilot-next") }
  }
  tap("pilot-language"); shot("clarity-coins-lv-320")
  tap("pilot-language"); shot("clarity-coins-ru-320")
 }
 func testShoppingItems() {
  continueAfterFailure=false; app.activate()
  let springboard=XCUIApplication(bundleIdentifier: "com.apple.springboard")
  if springboard.buttons["Open"].waitForExistence(timeout:2) { springboard.buttons["Open"].tap() }
  if app.buttons["Open"].exists { app.buttons["Open"].tap() }
  tap("pilot-shopping")
  XCTAssertTrue(app.staticTexts["Anna buys an apple and a cookie. What do they cost?"].waitForExistence(timeout:8))
  XCTAssertTrue(app.descendants(matching:.any)["Apple: €2. Cookie: €3."].exists)
  XCTAssertFalse(app.staticTexts["Practice money"].exists)
  shot("picnic-shopping-en")
  tap("Answer €5.00"); tap("pilot-check"); XCTAssertTrue(app.staticTexts["Correct"].exists)
  tap("pilot-help")
  XCTAssertTrue(app.staticTexts["Count the coins"].waitForExistence(timeout:8))
  XCTAssertTrue(app.descendants(matching:.any)["How much is 20 c plus 10 c?"].exists)
  shot("picnic-shopping-help")
  tap("Try my puzzle")
  tap("pilot-language")
  XCTAssertTrue(app.descendants(matching:.any)["Ābols: €2. Cepums: €3."].waitForExistence(timeout:5))
  shot("picnic-shopping-lv-320")
  tap("pilot-language")
  XCTAssertTrue(app.descendants(matching:.any)["Яблоко: €2. Печенье: €3."].waitForExistence(timeout:5))
  shot("picnic-shopping-ru-320")
 }
 func testEverydayTopics() {
  continueAfterFailure=false; app.activate()
  let springboard=XCUIApplication(bundleIdentifier: "com.apple.springboard")
  if springboard.buttons["Open"].waitForExistence(timeout: 2) { springboard.buttons["Open"].tap() }
  if app.buttons["Open"].exists { app.buttons["Open"].tap() }
  for (i, row) in cases.enumerated() {
   if i == 8 || i == 9 { tap("pilot-language") }
   XCTAssertTrue(app.staticTexts[row[0]].waitForExistence(timeout: 10), row[0])
   XCTAssertFalse(app.buttons["pilot-check"].isEnabled)
   shot("everyday-\(i)-\(row[3])")
   tap(row[2]); tap("pilot-check"); XCTAssertTrue(app.staticTexts["Try again"].exists)
   tap(row[1]); tap("pilot-check"); XCTAssertTrue(app.staticTexts["Correct"].exists)
   XCTAssertFalse(app.buttons["pilot-check"].isEnabled)
   if i == 0 || i == 8 || i == 10 {
    tap("pilot-help")
    let title = i == 0 ? "Count on the clock" : i == 8 ? "Atrodi trūkstošo vērtību" : "Посчитай стаканы"
    XCTAssertTrue(app.staticTexts[title].waitForExistence(timeout: 8)); shot("everyday-help-\(row[3])")
    let close = i == 0 ? "Try my puzzle" : i == 8 ? "Risināt savu uzdevumu" : "Перейти к моей задаче"
    tap(close)
   }
   if i < cases.count - 1 { tap("pilot-next") }
  }
 }
}
