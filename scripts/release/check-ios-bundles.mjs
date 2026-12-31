// Compile both store profiles locally against the same Metro cache. Inspect
// the optimized JS before Hermes, without signing, installing or publishing it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { validateStoreConfig } from '../backend/release-config.cjs';

const profiles = JSON.parse(fs.readFileSync('eas.json', 'utf8')).build;
const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'math-mews-ios-'));
const system = ['PATH', 'HOME', 'USER', 'LANG', 'SHELL', 'TERM', 'LC_ALL'];
const config = Object.fromEntries(Object.entries(process.env)
  .filter(([name]) => system.includes(name) || name.startsWith('EXPO_PUBLIC_')));

function verify(profile, expected) {
  const output = path.join(cache, profile);
  const env = {
    ...config, ...profiles[profile].env,
    EXPO_NO_DOTENV: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1', NODE_ENV: 'production',
    EAS_BUILD_PROFILE: profile, EAS_BUILD_PLATFORM: 'ios', TMPDIR: cache,
  };
  validateStoreConfig(env, 'ios');
  assert.equal(env.EXPO_PUBLIC_APP_ENVIRONMENT, expected);
  console.log('Checking local iOS bundle for ' + profile);
  execFileSync('node_modules/.bin/expo', [
    'export', '--platform', 'ios', '--max-workers', '3', '--output-dir', output, '--no-bytecode', '--no-minify',
  ], { env, stdio: ['ignore', 'ignore', 'inherit'] });

  const folder = path.join(output, '_expo/static/js/ios');
  const js = fs.readdirSync(folder).filter(file => file.endsWith('.js'));
  assert.equal(js.length, 1, 'Expected one iOS entry bundle');
  execFileSync(process.execPath, ['scripts/release/verify-ios-js.mjs', path.join(folder, js[0]), expected],
    { stdio: 'inherit', env: { ...process.env, ...profiles[profile].env } });
  fs.rmSync(output, { recursive: true, force: true });
}

try {
  verify('store-sandbox', 'sandbox');
  verify('production', 'production');
} finally {
  fs.rmSync(cache, { recursive: true, force: true });
}
