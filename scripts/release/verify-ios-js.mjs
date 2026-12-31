import assert from 'node:assert/strict';
import fs from 'node:fs';
import { argv, env } from 'node:process';

const privateNames = ['BD_PASSWORD', 'REVENUECAT_WEBHOOK_AUTHORIZATION', 'REVENUECAT_SECRET_API_KEY',
  'APPLE_PRIVATE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ACCESS_TOKEN'];

const [file, expected] = argv.slice(2);
assert.ok(file && ['sandbox', 'production'].includes(expected));
const bundle = fs.readFileSync(file, 'utf8');
const wallet = bundle.match(/function getWalletEnvironment\(\)\s*\{\s*return ['"](production|sandbox)['"]/);
assert.equal(wallet?.[1], expected, 'Unexpected compiled wallet for ' + expected);
assert.ok(/function isPlatformAuthEnabled\(\w+\)\s*\{\s*return \w+ === ['"]apple['"] \? true/.test(bundle),
  'Apple sign-in missing from ' + expected);
for (const name of ['EXPO_PUBLIC_REVENUECAT_IOS_API_KEY', 'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY', 'EXPO_PUBLIC_SUPPORT_EMAIL', 'EXPO_PUBLIC_PRIVACY_POLICY_URL']) {
  assert.ok(env[name] && bundle.includes(env[name]), 'Missing public setting ' + name);
}
for (const id of ['100', '500', '1200']) assert.ok(bundle.includes('mathmews_coins_' + id));
for (const name of [...privateNames, 'EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY']) {
  const value = env[name];
  assert.ok(!value || !bundle.includes(value), 'Unexpected setting in iOS bundle ' + name);
}
assert.ok(!/-----BEGIN (?:EC |RSA )?PRIVATE KEY-----|['"]test_\w{15,}['"]/.test(bundle),
  'Unexpected private key or RevenueCat Test Store key');
console.log('Verified wallet ' + expected + ', Apple sign-in, App Store SDK, three coin packs.');
