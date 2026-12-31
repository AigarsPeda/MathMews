import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import withBuildIcons from '../plugins/with-build-icons.js';

const { expo } = JSON.parse(await fs.readFile('app.json', 'utf8'));
assert.ok(expo.plugins.includes('./plugins/with-build-icons'));
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mews-build-icons-'));
const projectName = 'MathMews';
const ios = path.join(root, 'ios');
const android = path.join(root, 'android');
const modRequest = (platform, platformProjectRoot) => ({ projectRoot: process.cwd(), projectName, platform, platformProjectRoot });
const configurations = Object.fromEntries(['Debug', 'Release'].map(name =>
  [name, { isa: 'XCBuildConfiguration', name, buildSettings: {} }]));
const project = {
  getTarget: () => ({ target: { name: projectName, buildConfigurationList: 'app' } }),
  pbxXCConfigurationList: () => ({ app: { buildConfigurations: [{ value: 'Debug' }, { value: 'Release' }] } }),
  pbxXCBuildConfigurationSection: () => configurations,
};
const gradle = { language: 'groovy', contents: 'android {\n}\n' };
try {
  for (const profile of ['preview', 'store-sandbox', 'production', 'production']) {
    process.env.EAS_BUILD_PROFILE = profile;
    const config = withBuildIcons({ ...expo });
    const iosRequest = { ...config, modRequest: modRequest('ios', ios) };
    const androidRequest = { ...config, modRequest: modRequest('android', android) };
    await config.mods.ios.xcodeproj({ ...iosRequest, modResults: project });
    await config.mods.android.appBuildGradle({ ...androidRequest, modResults: gradle });
    const release = configurations.Release.buildSettings;
    assert.equal(configurations.Debug.buildSettings.ASSETCATALOG_COMPILER_APPICON_NAME, 'AppIconDev');
    assert.equal(release.MEWS_ICON_sandbox, 'AppIconTest');
    assert.equal(release.MEWS_ICON_production, 'AppIcon');
    assert.ok(release.ASSETCATALOG_COMPILER_APPICON_NAME.endsWith(
      profile === 'production' ? ':default=AppIcon)"' : ':default=AppIconTest)"'));
    assert.equal(gradle.contents.match(/@generated begin mews-build-icons/g)?.length, 1);
    assert.ok(gradle.contents.includes(profile === 'production' ? "?: 'production'" : "?: 'sandbox'"));
    if (profile === 'preview') {
      await config.mods.ios.finalized({ ...iosRequest, modResults: {} });
      await config.mods.android.finalized({ ...androidRequest, modResults: {} });
    }
  }

  const catalog = path.join(ios, projectName, 'Images.xcassets');
  assert.deepEqual((await fs.readdir(catalog)).sort(), ['AppIconDev.appiconset', 'AppIconTest.appiconset']);
  const portrait = file => sharp(file).extract({ left: 0, top: 0, width: 1024, height: 768 }).removeAlpha().raw().toBuffer();
  const original = await portrait(expo.icon);
  for (const variant of ['Dev', 'Test']) {
    const icon = path.join(catalog, `AppIcon${variant}.appiconset/icon.png`);
    const { width, height, hasAlpha } = await sharp(icon).metadata();
    assert.deepEqual([width, height, hasAlpha], [1024, 1024, false]);
    assert.ok(original.equals(await portrait(icon)), 'The cat above the ribbon must be unchanged');
    const strip = await sharp(icon).extract({ left: 0, top: 812, width: 1024, height: 160 }).raw().toBuffer();
    assert.ok(variant === 'Dev' ? strip[2] > strip[0] : strip[0] > strip[2], 'Wrong ribbon colour');
    assert.ok(strip.includes(Buffer.from([255, 255, 255])), 'Expected white lettering');
    const mipmaps = path.join(android, 'app/src', `mews${variant}/res/mipmap-xxxhdpi`);
    for (const [suffix, size] of [['', 192], ['_round', 192], ['_foreground', 432], ['_monochrome', 432]]) {
      const file = path.join(mipmaps, `ic_launcher${suffix}.webp`);
      const metadata = await sharp(file).metadata();
      assert.deepEqual([metadata.width, metadata.height], [size, size]);
    }
  }
  console.log('Verified launcher ribbons, opaque iOS icons, Android layers and production profile reset.');
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
