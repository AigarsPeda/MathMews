import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(file, 'utf8');
const { build } = JSON.parse(read('eas.json'));
const { expo } = JSON.parse(read('app.json'));

function cacheVersion(env) {
  const module = { exports: {} };
  const require = name => {
    if (name === 'node:crypto') return { createHash };
    assert.equal(name, 'expo/metro-config');
    return { getDefaultConfig: () => ({ cacheVersion: 'base', resolver: { assetExts: [] } }) };
  };
  vm.runInNewContext(read('metro.config.js'), { module, require, __dirname: '.', process: { env } });
  return module.exports.cacheVersion;
}

test('TEST and App Store builds cannot reuse stale inlined public settings', () => {
  const sandbox = build['store-sandbox'].env;
  const production = build.production.env;
  assert.equal(sandbox.EXPO_PUBLIC_APP_ENVIRONMENT, 'sandbox');
  assert.equal(production.EXPO_PUBLIC_APP_ENVIRONMENT, 'production');
  for (const profile of [sandbox, production]) assert.equal(profile.EXPO_PUBLIC_APPLE_AUTH_ENABLED, 'true');
  assert.notEqual(cacheVersion(sandbox), cacheVersion(production));
  assert.notEqual(cacheVersion(production), cacheVersion({ ...production, EXPO_PUBLIC_APPLE_AUTH_ENABLED: 'false' }));
  assert.equal(cacheVersion(production), cacheVersion({ APPLE_PRIVATE_KEY: 'test-fixture', ...production }));
  assert.equal(cacheVersion(production), cacheVersion(Object.fromEntries(Object.entries(production).reverse())));
});

test('native Apple build declares the three game languages and linked data types', () => {
  const { ios, plugins } = expo;
  assert.equal(ios.bundleIdentifier, 'com.mathmews.app');
  assert.equal(ios.usesAppleSignIn, true);
  assert.ok(plugins.includes('expo-apple-authentication'));
  assert.equal(plugins.find(p => p[0] === 'expo-secure-store')[1].faceIDPermission, false);
  assert.deepEqual(plugins.find(p => p[0] === 'expo-localization')[1].supportedLocales, ['en', 'lv', 'ru']);
  assert.equal(ios.privacyManifests.NSPrivacyTracking, false);
  const items = ios.privacyManifests.NSPrivacyCollectedDataTypes;
  for (const name of ['EmailAddress', 'GameplayContent', 'UserID', 'PurchaseHistory']) {
    const item = items.find(row => row.NSPrivacyCollectedDataType === 'NSPrivacyCollectedDataType' + name);
    assert.ok(item?.NSPrivacyCollectedDataTypeLinked, name);
    assert.equal(item.NSPrivacyCollectedDataTypeTracking, false);
    assert.ok(item.NSPrivacyCollectedDataTypePurposes.includes('NSPrivacyCollectedDataTypePurposeAppFunctionality'));
  }
});
