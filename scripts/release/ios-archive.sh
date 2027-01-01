#!/bin/bash
# Local distribution archive only. No export, provisioning updates or upload.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."

case "$1" in
  test)       profile=store-sandbox; environment=sandbox; icon=AppIconTest; variant=Test ;;
  production) profile=production; environment=production; icon=AppIcon; variant=Production ;;
  *) echo "Choose test or production." >&2; exit 2 ;;
esac
shift
export EAS_BUILD_PROFILE="$profile" EAS_BUILD_PLATFORM=ios NODE_ENV=production
export EXPO_PUBLIC_APP_ENVIRONMENT="$environment" EXPO_PUBLIC_APPLE_AUTH_ENABLED=true
export EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1

if [[ $# == 0 ]]; then
  node --env-file-if-exists=.env scripts/backend/check-release.mjs --platform ios
  # A clean Expo prebuild uses the new name. Existing workspaces keep their scheme.
  scheme=Zinika
  if [[ ! -d ios/Zinika.xcworkspace && -d ios/MathMews.xcworkspace ]]; then scheme=MathMews; fi
  base="$HOME/Library/Developer/MathMews"
  mkdir -p "$base"
  output=$(mktemp -d "$base/$variant-XXXXXX")
  archive="$output/MathMews-$variant.xcarchive"
  derived="$base/BuildCache-$variant"
  echo "Building $archive"
  xcodebuild -quiet -workspace "ios/$scheme.xcworkspace" -scheme "$scheme" \
    -configuration Release -destination 'generic/platform=iOS' -jobs 3 \
    -derivedDataPath "$derived" -archivePath "$archive" \
    EXPO_PUBLIC_APP_ENVIRONMENT="$environment" EXPO_PUBLIC_APPLE_AUTH_ENABLED=true \
    EAS_BUILD_PROFILE="$profile" EAS_BUILD_PLATFORM=ios COMPILER_INDEX_STORE_ENABLE=NO archive

  # React Native leaves the exact JS input to Hermes in CONFIGURATION_BUILD_DIR.
  js="$derived/Build/Intermediates.noindex/ArchiveIntermediates/$scheme/BuildProductsPath/Release-iphoneos/main.jsbundle"
  node --env-file-if-exists=.env scripts/release/verify-ios-js.mjs "$js" "$environment"
elif [[ $# == 2 && $1 == --verify ]]; then
  archive="$2"
else
  echo "Use --verify /path/to/MathMews-$variant.xcarchive to inspect an existing archive." >&2
  exit 2
fi

app="$archive/Products/Applications/Zinika.app"
if [[ ! -d "$app" ]]; then app="$archive/Products/Applications/MathMews.app"; fi
codesign --verify --deep --strict "$app"
codesign -dv --verbose=4 "$app" 2>&1 | grep '^Authority=Apple Distribution:'
plist="$app/Info.plist"
test "$(plutil -extract CFBundleIdentifier raw "$plist")" = com.mathmews.app
if [[ $# == 0 ]]; then
  test "$(plutil -extract CFBundleDisplayName raw "$plist")" = "$(node -p "require('./app.json').expo.name")"
fi
test "$(plutil -extract CFBundleIcons.CFBundlePrimaryIcon.CFBundleIconName raw "$plist")" = "$icon"
test "$(plutil -extract 'CFBundleIcons~ipad.CFBundlePrimaryIcon.CFBundleIconName' raw "$plist")" = "$icon"
if [[ "$environment" == production ]]; then
  plutil -convert json -o - "$app/PrivacyInfo.xcprivacy" | node -e '
    const actual = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const expected = require("./app.json").expo.ios.privacyManifests;
    const assert = require("node:assert/strict");
    assert.equal(actual.NSPrivacyTracking, expected.NSPrivacyTracking);
    for (const type of expected.NSPrivacyCollectedDataTypes) {
      const item = actual.NSPrivacyCollectedDataTypes.find(t => t.NSPrivacyCollectedDataType === type.NSPrivacyCollectedDataType);
      assert.deepEqual(item, type, "Check the archived privacy disclosure for " + type.NSPrivacyCollectedDataType);
    }'
fi
executable=$(plutil -extract CFBundleExecutable raw "$plist")
test "$(dwarfdump --uuid "$app/$executable" | awk '{print $2}')" = \
  "$(dwarfdump --uuid "$archive/dSYMs/${app##*/}.dSYM" | awk '{print $2}')"
codesign -d --entitlements - --xml "$app" 2>/dev/null | plutil -convert json -o - - | node -e '
  const entitlements = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  if (entitlements["com.apple.developer.team-identifier"] !== "DA239J49X7" ||
      !entitlements["com.apple.developer.applesignin"]?.includes("Default") ||
      entitlements["get-task-allow"]) throw new Error("Unexpected distribution entitlements");'

node --env-file-if-exists=.env - "$app/main.jsbundle" <<'NODE'
const fs = require('node:fs');
const bundle = fs.readFileSync(process.argv[2]);
const key = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
if (!key?.startsWith('appl_') || !bundle.includes(key)) throw new Error('Missing Apple billing SDK key');
for (const name of ['BD_PASSWORD', 'REVENUECAT_WEBHOOK_AUTHORIZATION', 'REVENUECAT_SECRET_API_KEY', 'APPLE_PRIVATE_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
  const secret = process.env[name];
  if (secret && bundle.includes(secret)) throw new Error('Private configuration found in the app bundle: ' + name);
}
if (bundle.includes('-----BEGIN PRIVATE KEY-----')) throw new Error('Private key in app bundle');
NODE
echo "Verified signed $variant archive at $archive"
