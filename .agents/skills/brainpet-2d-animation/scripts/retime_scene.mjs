import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { frameTimes } from '../../../../components/puzzle/result-scenes/timing.js';

// ANMF stores a 24-bit millisecond exposure after x, y, width and height.
// Change only those bytes. The compressed pixels, alpha and disposal flags
// must survive a timing pass without an extra lossy encode.
export function retimeScene(path, frames) {
  const file = readFileSync(path);
  if (file.toString('ascii', 8, 12) !== 'WEBP' || file.readUInt32LE(4) + 8 !== file.length) {
    throw Error('Invalid WebP container: ' + path);
  }
  const offsets = [];
  for (let offset = 12; offset < file.length;) {
    const size = file.readUInt32LE(offset + 4);
    if (offset + 8 + size > file.length) throw Error('Truncated chunk: ' + path);
    if (file.toString('ascii', offset, offset + 4) === 'ANMF') {
      if (size < 16) throw Error('Truncated frame: ' + path);
      offsets.push(offset + 20);
    }
    offset += 8 + size + size % 2;
  }
  if (!offsets.length || (frames !== undefined && frames !== offsets.length)) {
    throw Error('Unexpected animation frame count in ' + path + ': ' + offsets.length);
  }
  const times = frameTimes(basename(path, '.webp'), offsets.length);
  offsets.forEach((offset, i) => file.writeUIntLE(times[i + 1] - times[i], offset, 3));
  writeFileSync(path, file);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const path of process.argv.slice(2)) retimeScene(path);
}
