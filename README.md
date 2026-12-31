# Math Mews

Educational math puzzle game with a virtual cat companion. Built with Expo SDK 57 and React Native.

## Getting started

```bash
npm install
```

### iOS (simulator or device)

The `ios/` folder is generated locally (gitignored). After a fresh clone or if you deleted `ios/`, regenerate the native project, then build:

```bash
npx expo prebuild --platform ios
npx expo run:ios
```

If the native project is out of date (e.g. app name or plugins changed), regenerate from scratch:

```bash
npx expo prebuild --platform ios --clean
npx expo run:ios
```

Open the simulator first through **Xcode → Open Developer Tool → Device Hub** on Xcode 27, or **Simulator** on earlier Xcode versions. If `run:ios` fails with a code signing error, add your Apple ID in **Xcode → Settings → Accounts**, then set **Team** on the **MathMews** target in `ios/MathMews.xcworkspace`.

MathMews requires iOS 17.0 or later and enables scene support for Xcode 27. When Expo regenerates `ios/`, it applies `expo.ios.deploymentTarget` from `app.json` to the Xcode project, app target and CocoaPods resource bundles.

For day-to-day JS changes after the dev build is installed:

```bash
npx expo start --dev-client
```

Press **`i`** to open on the simulator. If Expo reports a simulator-launch timeout with Device Hub, open **Math Mews** directly in the booted device while Metro is running.

For in-app purchases, use an [EAS development build](https://docs.expo.dev/develop/development-builds/introduction/) — IAP does not work in Expo Go.

### Launcher icons

The Expo plugin generates the ribbons from the original cat artwork during prebuild. The app name and identifiers stay the same across builds.

| Native build | EAS profile | Icon |
| --- | --- | --- |
| Debug | `development`, `development-device` | Blue DEV ribbon |
| Release with sandbox data | `preview`, `store-sandbox` | Pink TEST ribbon |
| Release with production data | `production` | Original cat |

For a local TestFlight build, pass `EXPO_PUBLIC_APP_ENVIRONMENT=sandbox` as an Xcode build setting on the `xcodebuild` command line. On Android, set the same environment variable when running Gradle. The store destination alone cannot select the icon. Rebuild the native app after changing icons or profiles.

## Puzzle learning

Choose a difficulty, topic, lesson and puzzle. Each topic has independent progress.
The catalog has 330 lessons and 3,300 puzzles per language in English, Latvian and Russian.
Each difficulty includes Time and schedules, Data and graphs, Shapes and spatial
reasoning, Money and shopping, and Capacity and volume, with ten lessons per topic.
Lessons use ten-step paths, with a timed or untimed final stretch starting at step eight.
The original story IDs remain for saved-progress compatibility. Three shared
lives limit scored mistakes. Learn with the cat remains available at zero lives,
with free supported exercises and no currency or completion rewards. The current
content revisions preserve existing puzzle IDs and earned progress.
See [curriculum authoring and verification](docs/puzzle-curriculum.md) for adding
content and applying the new puzzle reward registration migration.

Language selection is available during onboarding and in Settings. Russian UI
messages live in `locales/ru.json`, picture help in `locales/visual-help/ru.json`,
and puzzle translation templates in `locales/puzzle-text/ru.json`. Run
`npm run puzzles:build` after editing puzzle templates, then `npm run test:locales`.
The builder requires Russian translations for new puzzle and lesson text. All
languages share puzzle IDs, answers, rewards and saved progress. The three generated
files in `assets/puzzles/` each contain one record per puzzle, with translations
grouped within its display fields. The app resolves the requested language on demand.

## Connected cat rooms

The cat, rooms, furniture, toys, and store room previews now render with native **Filament** on iOS and Android. All 288 catalog models and all 35 cat actions in three coats retain their original IDs. Saved offsets, sizes, orientations, and room assignments are projected into the 3D scene without rewriting the save. Walking follows obstacle-aware routes; its paw cadence follows distance traveled. An orthographic camera keeps the cat the same size throughout the room.

Bullet handles movable toys, gravity, and contact with the cat, furniture, floor, and room edges. Sofas provide a real seat and an approach point for climbing and resting. See [native room engine notes](docs/native-room-engine.md) for collision behavior, asset regeneration, tests, and native rebuild requirements.

The cat has a living room, bedroom, bathroom, and kitchen. Each space keeps its own furniture, toys, background, and saved layout. Existing saves start in the living room with their furnishings intact.

Tap **Decorate**, then **Choose an item**. Under **Add a door**, choose its destination and move the door into place. Tap **Done**, then tap the door and choose **Go to** its destination. New spaces include a return door. In decoration mode, a door’s menu can change its destination, size, or wall orientation.

Use **Find furniture and toys** in the room tools to furnish the current space. Tap placed toys or sofas to start their available play or resting actions. Idle play uses the objects placed in that space. The room name above the scene also opens a room picker.

## Test suites

On pushes to `main` and on pull requests, CI runs `npm run lint` independently
of type checking, startup, account/wallet tests, catalog validation, release
checks, runtime asset verification and the essential game tests.
`npm run test:game` covers saved progress, answers, lives, rewards, purchases,
room edits, recovery and completion of cat commands. Each script covers multiple
scenarios. Use `npm run test:game -- --list` to see the current selection.

Detailed checks are available when the affected feature changes or before release:

| Command | Coverage |
| --- | --- |
| `npm run test:game:extended` | Detailed animation, renderer, catalog and performance audits, plus UI render/drag tests |
| `npm run test:game:all` | Essential and detailed game checks, plus UI render/drag tests |
| `npm run test:ui` | Screen-render and drag internals |
| `npm run test:puzzles` | Puzzle content, grading, progression, interactions and locales |
| `npm run test:puzzle-art` | Illustrated quantities, object counts, tray layouts and vector glyphs |
| `npm run test:topic-path-layout` | Lesson routes, callouts and narrow-screen bounds |

The **Detailed feature audits** GitHub workflow runs a selected audit manually.
For Blender previews, run the pose recorders directly as described in the
[cat animation guide](docs/cat-animations.md) and [motion study](docs/art/cat-motion-study.md).
Waking, spine and turn previews run separately from the game suites.

Keep raw QA screenshots, recordings and profiling logs in a temporary output
directory. Retain only captures linked from a design guide or review report in
`docs/qa/`. Native `build/` and `.cxx/` folders, Python caches and Blender backup
files are disposable; the next build recreates its generated outputs. Preserve
dependency sources, lockfiles and the original editable artwork.

Add a default check only when it protects a user action or saved data and is not
already covered. Use a representative case for shared behavior. Keep performance
measurements in the detailed suite and review small visual details in previews.
Curriculum validation covers function-machine answers. Asset verification checks
required native models. Store catalog tests run once in `test:backend`.

When adding or repairing a test:

- Name the user-visible failure it prevents. Prove it accepts a valid case and
  rejects a deliberately broken case, rather than only checking today's output.
- Use valid fixtures and create any temporary directories the test needs. Control
  clocks and asynchronous callbacks instead of depending on machine timing.
- Use the renderer's sizing rules for layout checks, with independent boundary
  examples. Keep mathematical answer expectations independent of the grader.
- Report the failing item, expected behavior and actual values. A message such as
  "diagram does not fit" is insufficient without the step, token and bounds.
- Run the affected CI command before reporting a fix. Keep unrelated visual and
  performance audits out of that verification unless the change affects them.

### Startup regression tests

```bash
npm run test:startup
```

This checks the real Expo launch-plugin order, generation of all three native PNG sizes, Xcode's resource-copy references and repeatable prebuilds. It also checks both image-decoding orders, the handoff to gameplay after the save loads, and recovery from slow or failed asset loads. The suite runs on pull requests and pushes to `main` through GitHub Actions. It uses temporary files and requires no simulator or generated `ios/` folder.

After building an iOS release, check the packaged app as well:

```bash
node scripts/check-splash-continuity.mjs /absolute/path/MathMews.app
```

That verifies the final Info.plist and the PNGs inside the app bundle. After Expo or iOS upgrades, also cold-launch the release and visually check that the cat appears during the opening transition, then animates with live progress. The Node tests do not exercise iOS's system renderer.

## In-app purchases (RevenueCat)

Math Mews sells **coin packs only**. Real money credits `wallet.coins`; store purchases and extra lives spend coins. Feeding and visual help are free. Click the cat or room objects for their actions; new games start with a food bowl. Wallet setup and admin adjustments: [supabase/README.md](supabase/README.md). Store release work: [RELEASE_PLAN.md](RELEASE_PLAN.md).

### Development with RevenueCat Test Store

Use [RevenueCat](https://www.revenuecat.com/) Test Store for simulated checkout.
On iOS, the parent must still link the guest game with Apple before buying.
Test Apple sign-in on an iPhone with a development profile for the app ID.

1. RevenueCat → **Apps & providers** → create **Test Store** (if not already present)
2. Add consumable products matching `constants/iap-products.ts` (e.g. `mathmews_coins_100`)
3. Assign the products to the three packages in `CoinPacksTEST`. The app checks all offerings.

When `__DEV__` is true, the app uses `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY`, with the existing key in `constants/revenuecat.ts` as a fallback. Purchases show a RevenueCat test modal (success / fail / cancel) instead of the real App Store or Play billing UI.

Test with an EAS **development** build on a simulator or device — not Expo Go (Preview API Mode mocks purchases only).

### Production — platform API keys required

Before submitting to the App Store or Play Store, set **platform-specific** RevenueCat keys (from RevenueCat → **Project Settings → API keys** — iOS and Android, **not** the Test Store key).

Copy `.env.example` to `.env` (gitignored) for local production builds:

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=appl_...
EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=goog_...
```

For remote EAS builds, set these public SDK keys and the existing Supabase public
configuration in the EAS production environment. The ignored local `.env` is not
uploaded automatically. Never add database passwords or the private webhook
Authorization value to the phone's `EXPO_PUBLIC_*` configuration.

`eas build --profile production` selects production data in the existing Supabase
project. Use `--profile store-sandbox` with the preview environment for TestFlight
or Google Play sandbox billing. Local development uses separate sandbox rows and
phone storage in that same project. No second database or Docker is needed.

### TestFlight / App Store (local Xcode)

See [the iOS release package](release/ios/README.md) and [release checklist](RELEASE_PLAN.md). On a Mac with the native workspace, distribution certificate and provisioning profile already configured, these commands run locally:

```bash
npm run release:ios:prepare
npm run release:ios:check
npm run release:ios:bundles
# Choose the intended profile when ready to create a signed local archive
npm run ios:archive:test
# npm run ios:archive:production
```

The two store profiles use distinct Xcode build directories. Metro separates compiled modules by public configuration. The archive commands verify signing and stop locally. Store submission and website deployment are separate actions.

### Release build safety

The production and store-sandbox EAS profiles reject missing or placeholder
Supabase configuration and platform RevenueCat keys before building. Runtime
configuration errors disable purchasing while keeping gameplay available.

Purchases never credit coins directly on the phone. The authenticated webhook
updates the server wallet, and the app refreshes it. Shop debits use the server
catalog; durable request and receipt IDs recover interrupted purchases. See the
wallet README for test/production isolation and admin SQL examples.

| Build                    | Billing configuration | Account needed before buying coins |
| ------------------------ | --------------------- | ---------------------------------- |
| iOS development          | Test Store (`test_…`) | Apple                              |
| iOS store sandbox        | App Store (`appl_…`)  | Apple                              |
| Android development      | Test Store (`test_…`) | Guest allowed                      |
| App Store / Play release | Platform keys via env | Apple / Google                     |

**Never** submit to the stores with a `test_` API key.

## Assets

The rooms, furniture, beds, toys and app graphics use the existing Blender models. The cat is original geometry built by `scripts/3d/original_cat.py`, with a connected body and anatomical skeleton. `scripts/3d/game_cat.py` adds coat textures, expressions and all 36 game clips. Its editable rig is [cat-orange.blend](prototypes/cat-model/cat-orange.blend). No paid or downloaded cat assets are required. The native world uses GLBs in `assets/3d/native/`; transparent catalog images and small animation strips supply store/editor thumbnails. The original catalog library remains in `../BrainPet-blender-assest`.

See [3D asset instructions](assets/3d/README.md) for editable models and regeneration. Run `npm run assets:verify` to check asset coverage and animation states, `npm run assets:native` to rebuild the native models, or `npm run assets:3d` to rebuild catalog thumbnails.

Room definitions live in `data/room-catalog.json`. Use `npm run catalog:build -- room31` after adding a room, or `npm run catalog:sync` for metadata and new server registrations. Current prices and timed promotions are managed in Supabase without another app update. See [shop catalog instructions](store-catalog.md).

The migration notes and verification results are in [HANDOFF.md](HANDOFF.md).

## Release account safeguards

With `EXPO_PUBLIC_APPLE_AUTH_ENABLED=true`, a new iOS player can choose Continue
with Apple or play as a guest before picking a cat. Apple sign-in requires the
parent check. Existing players can link or restore in Settings. A guest buying
coins on iOS must link their current account first, including in Test Store and
sandbox builds. Android sandbox still supports guest purchases. Cancelling
sign-in preserves the game. Purchases require a separate pack selection.

The local developer build uses the RevenueCat Test Store. Run
`npm run ios:archive:test` from a configured Mac to build a signed sandbox
archive under `~/Library/Developer/MathMews`. This selects sandbox data and
the TEST icon, verifies signing and Apple entitlements, and stops before upload.
Recheck an existing archive with `npm run ios:archive:test -- --verify /path/to/MathMews-Test.xcarchive`.
Use the App Store app's public RevenueCat SDK key. The server allowlist accepts
only sandbox grants for this Apple app. Never submit that archive for release.

The authenticated deletion endpoint is deployed. Live anonymous-account deletion
passed against Supabase and RevenueCat using an agent-created disposable fixture.
Apple revocation credentials are in Supabase Edge Function Secrets. Verify a
linked account on a physical iPhone before release. Cron remains disabled.
See [release status](RELEASE_PLAN.md) for the remaining submission requirements.

https://aigarspeda.github.io/MathMews/index.html
