/** Generate the native launch placeholders and app icons for the 2D intro. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'assets/images');
await fs.mkdir(out,{recursive:true});
const portrait = path.join(root, 'docs/art/launcher-cat.png');
const size = 1024;
const { expo } = JSON.parse(await fs.readFile(path.join(root, 'app.json'), 'utf8'));
const mint = expo.android.adaptiveIcon.backgroundColor;

// Keep the crop from the intro. Adaptive icons expose a smaller central
// window, so the Android foreground needs its own transparent margin.
async function catIcon(file, { adaptive = false, monochrome = false } = {}) {
  const height = adaptive ? 536 : 784;
  const belowCenter = adaptive ? 8 : 24;
  const background = adaptive ? '#00000000' : mint;
  const { data, info } = await sharp(portrait).resize({ height }).png().toBuffer({ resolveWithObject: true });
  const left = Math.round((size - info.width) / 2);
  const top = (size - height) / 2 + belowCenter;
  const layers = [{ input: data, left, top }];
  if (monochrome) {
    // The launcher tints the alpha mask. Cut out the features so they
    // remain readable when the OS replaces all fur colours with one tint.
    const mask = await fs.readFile(path.join(root, 'docs/art/launcher-details.svg'));
    const details = await sharp(mask).resize(info.width, height).png().toBuffer();
    layers.push({ input: details, left, top, blend: 'dest-out' });
  }
  const icon = await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite(layers).png().toBuffer();
  const output = sharp(icon);
  if (monochrome) output.linear([0, 0, 0, 1], [255, 255, 255, 0]);
  if (!adaptive) output.removeAlpha();
  await output.png({ compressionLevel: 9 }).toFile(path.join(out, file));
}
if (!process.argv.includes('--splash-only')) {
  await catIcon('icon.png');
  await catIcon('android-icon-foreground.png', { adaptive: true });
  await catIcon('android-icon-monochrome.png', { adaptive: true, monochrome: true });
}
const nativePortrait='docs/art/startup-cat-native.png';
await sharp(path.join(root,nativePortrait)).resize(192,192).png().toFile(path.join(root,'assets/3d/cat-splash.png'));

// Explicit transparent artwork keeps Android from substituting the launcher
// icon. Both native covers show only the configured mint background.
for (const [name, side] of [['splash-brand.png', 720], ['splash-launch.png', 960]]) {
  await sharp({ create: { width: side, height: side, channels: 4, background: '#00000000' } })
    .png().toFile(path.join(out, name));
}
console.log('Generated native launch placeholders.');
