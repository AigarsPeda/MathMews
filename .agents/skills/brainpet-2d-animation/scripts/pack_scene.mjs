/** Encode a single transparent Blender shot and one still for BrainPet gameplay and the result gallery. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { retimeScene } from './retime_scene.mjs';

const { values } = parseArgs({ options: {
  frames: { type: 'string' }, range: { type: 'string' }, still: { type: 'string' },
  id: { type: 'string' }, out: { type: 'string' }, crop: { type: 'string' },
  bust: { type: 'boolean' },
} });
const { frames, range, id, out, crop } = values;
const [first, last] = (range ?? '').split('-').map(Number);
const still = Number(values.still);
if (!frames || !out || !/^[a-z0-9-]+$/.test(id ?? '') || !/^\d+-\d+$/.test(range ?? '')
  || !Number.isInteger(still) || first < 1 || first >= last || still < first || still > last
  || (crop !== undefined && !/^\d+:\d+$/.test(crop))) {
  throw Error('Usage: node pack_scene.mjs --frames DIR --range 1-102 --still 76 --id bumba --out DIR [--crop 640:400] [--bust]');
}
for (let i = first; i <= last; i++) {
  const name = join(frames, String(i).padStart(4, '0') + '.png');
  if (!existsSync(name)) throw Error('Missing frame ' + name);
}
// Reuse the curved lower edge of the 768 × 432 close-ups without adding a background.
const curve = values.bust
  ? "split[rgb][matte];[matte]alphaextract,geq=lum='p(X,Y)*clip((H-6-Y-106*pow(abs(2*X/W-1),2.6))/2,0,1)'[mask];[rgb][mask]alphamerge,format=rgba,"
  : '';
const pipeline = '[0:v]format=rgba,' + (crop ? 'crop=' + crop + ',' : '') + curve
  + 'split[clip][poster];[poster]select=eq(n\\,' + (still - first) + ')[still]';
// A failed encode or exposure check must leave the existing clip and poster intact.
mkdirSync(out, { recursive: true });
const staging = mkdtempSync(join(out, '.pack-'));
const clip = join(staging, id + '.webp');
const poster = join(staging, id + '-still.webp');
try {
  const encoded = spawnSync(process.env.FFMPEG || 'ffmpeg', [
    '-loglevel', 'error', '-framerate', '30', '-start_number', String(first), '-i', join(frames, '%04d.png'),
    '-filter_complex', pipeline, '-map', '[clip]', '-frames:v', String(last - first + 1),
    '-c:v', 'libwebp_anim', '-quality', '81', '-compression_level', '4', '-loop', '1', '-y', clip,
    '-map', '[still]', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '89', '-y', poster,
  ], { stdio: 'inherit' });
  if (encoded.error) throw encoded.error;
  if (encoded.status !== 0) throw Error('FFmpeg failed. Check libwebp_anim and the PNG sequence.');
  retimeScene(clip, last - first + 1);
  for (const path of [clip, poster]) {
    const bytes = readFileSync(path);
    if (bytes.toString('ascii', 8, 16) !== 'WEBPVP8X' || !(bytes[20] & 0x10)) throw Error('Missing alpha in ' + path);
  }
  for (const path of [clip, poster]) {
    const destination = join(out, basename(path));
    renameSync(path, destination);
    console.log(destination);
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}
