const { Buffer } = require('node:buffer');
const fs = require('node:fs/promises');
const path = require('node:path');
const { IOSConfig, withAppBuildGradle, withFinalizedMod, withXcodeProject } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

// Shared vector lettering keeps the ribbon legible on small launchers without
// depending on the fonts installed on a developer Mac or an EAS worker.
const ribbons = {
  Dev: {
    color: '#2456C8',
    letters: 'M-157 -49V49H-123C-56 49 -56 -49 -123 -49Z M24 -49H-35V49H24 M-35 0H16 M66 -49L109 49L152 -49',
  },
  Test: {
    color: '#BA245B',
    letters: 'M-209 -49H-129 M-169 -49V49 M-25 -49H-85V49H-25 M-85 0H-32 M92 -40C64 -62 20 -50 20 -24C20 9 94 -7 94 24C94 52 50 61 17 38 M134 -49H214 M174 -49V49',
  },
};

async function badgedIcon(source, variant, adaptive = false, monochrome = false) {
  const sharp = require('sharp');
  const { color, letters } = ribbons[variant];
  // Android clips an adaptive layer to a much smaller central safe circle.
  const transform = adaptive ? 'translate(512 698) scale(0.61)' : 'translate(512 890)';
  const layer = shape => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
    <g transform="${transform}">${shape}</g></svg>`);
  const strip = layer(`<path fill="white" d="M-850 -111H850V560H-850Z"/>
    <path fill="${color}" d="M-850 -101H850V560H-850Z"/>`);
  const word = layer(`<path d="${letters}" stroke="white" fill="none" stroke-width="31"
    stroke-linejoin="round" stroke-linecap="round"/>`);
  const png = await sharp(source).resize(1024, 1024).composite([
    { input: strip },
    { input: word, blend: monochrome ? 'dest-out' : 'over' },
  ]).png().toBuffer();
  // App Store icons cannot have an alpha channel, even if fully opaque.
  return adaptive ? png : sharp(png).removeAlpha().png().toBuffer();
}

async function generateIos(config) {
  const { platformProjectRoot, projectName, projectRoot } = config.modRequest;
  const catalog = path.join(platformProjectRoot, projectName, 'Images.xcassets');
  for (const variant of Object.keys(ribbons)) {
    const folder = path.join(catalog, `AppIcon${variant}.appiconset`);
    await fs.mkdir(folder, { recursive: true });
    const icon = await badgedIcon(path.resolve(projectRoot, config.icon), variant);
    await fs.writeFile(path.join(folder, 'icon.png'), icon);
    await fs.writeFile(path.join(folder, 'Contents.json'), JSON.stringify({
      images: [{ filename: 'icon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
      info: { version: 1, author: 'expo' },
    }, null, 2));
  }
  return config;
}

async function generateAndroid(config) {
  const sharp = require('sharp');
  const { platformProjectRoot, projectRoot } = config.modRequest;
  const { foregroundImage, monochromeImage } = config.android.adaptiveIcon;
  const circle = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><circle cx="512" cy="512" r="512"/></svg>');
  for (const variant of Object.keys(ribbons)) {
    const base = await badgedIcon(path.resolve(projectRoot, config.icon), variant);
    const images = [
      ['ic_launcher', base, 48],
      ['ic_launcher_round', await sharp(base).composite([{ input: circle, blend: 'dest-in' }]).png().toBuffer(), 48],
      ['ic_launcher_foreground', await badgedIcon(path.resolve(projectRoot, foregroundImage), variant, true), 108],
      ['ic_launcher_monochrome', await badgedIcon(path.resolve(projectRoot, monochromeImage), variant, true, true), 108],
    ];
    for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
      const folder = path.join(platformProjectRoot, 'app/src', `mews${variant}`, 'res', `mipmap-${density}`);
      await fs.mkdir(folder, { recursive: true });
      await Promise.all(images.map(([name, data, size]) =>
        sharp(data).resize(size * scale).webp({ lossless: true }).toFile(path.join(folder, `${name}.webp`))));
    }
  }
  return config;
}

module.exports = function withBuildIcons(config) {
  // TestFlight/preview also use a native Release build. Use the same sandbox
  // selection as the game, with explicit native build settings taking priority.
  const profile = process.env.EAS_BUILD_PROFILE;
  const sandbox = profile === 'preview' || profile === 'store-sandbox' ||
    (!profile && process.env.EXPO_PUBLIC_APP_ENVIRONMENT === 'sandbox');
  const fallback = sandbox ? 'Test' : '';

  config = withFinalizedMod(config, ['ios', generateIos]);
  config = withXcodeProject(config, config => {
    const project = config.modResults;
    const { target } = IOSConfig.XcodeUtils.getApplicationNativeTarget({ project, projectName: config.modRequest.projectName });
    for (const [, build] of IOSConfig.XcodeUtils.getBuildConfigurationsForListId(project, target.buildConfigurationList)) {
      const settings = build.buildSettings;
      if (build.name === 'Debug') {
        settings.ASSETCATALOG_COMPILER_APPICON_NAME = 'AppIconDev';
      } else if (build.name === 'Release') {
        settings.MEWS_ICON_sandbox = 'AppIconTest';
        settings.MEWS_ICON_production = 'AppIcon';
        settings.ASSETCATALOG_COMPILER_APPICON_NAME = `"$(MEWS_ICON_$(EXPO_PUBLIC_APP_ENVIRONMENT):default=AppIcon${fallback})"`;
      }
    }
    return config;
  });

  config = withFinalizedMod(config, ['android', generateAndroid]);
  return withAppBuildGradle(config, config => {
    const gradle = config.modResults;
    gradle.contents = mergeContents({
      src: gradle.contents, tag: 'mews-build-icons', anchor: /^android\s*\{/, offset: 1, comment: '//',
      newSrc: `    sourceSets {
        debug.res.srcDir('src/mewsDev/res')
        debugOptimized.res.srcDir('src/mewsDev/res')
        if ((System.getenv('EXPO_PUBLIC_APP_ENVIRONMENT') ?: '${sandbox ? 'sandbox' : 'production'}') == 'sandbox') {
            release.res.srcDir('src/mewsTest/res')
        }
    }`,
    }).contents;
    return config;
  });
};
