/** Review the actual encoded WebPs at equal time intervals, with the original frame numbers.
 * node prototypes/characters-2d/review-cafe.cjs <inspection-dir> <animation.webp> ...
 */
const { Buffer } = require('node:buffer');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const [out, ...files] = process.argv.slice(2);
if (!out || !files.length) throw Error('Provide an inspection directory and at least one animated WebP');
fs.mkdirSync(out, { recursive: true });

async function inspect(file) {
  const name = path.basename(file, '.webp');
  const meta = await sharp(file, { animated: true }).metadata();
  if (!meta.hasAlpha || !(meta.pages > 1)) throw Error('Expected transparent animation ' + name);
  const width = 224;
  const height = Math.round(width * meta.pageHeight / meta.width);
  const frames = await sharp(file, { animated: true })
    .resize(width, height, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  const stride = width * height * 4;
  if (frames.length !== stride * meta.pages) throw Error('Truncated animation ' + name);
  const ends = [];
  let elapsed = 0;
  for (const delay of meta.delay) ends.push(elapsed += delay);
  const selected = Array.from({ length: 20 }, (_, i) =>
    ends.findIndex(t => t > (elapsed - 1) * i / 19));
  const parts = [];
  for (const [pos, index] of selected.entries()) {
    const left = pos % 5 * width, top = Math.floor(pos / 5) * (height + 17);
    parts.push({input: frames.subarray(index*stride,(index+1)*stride),raw:{width,height,channels:4},left,top});
    const label = name + ' · ' + (index + 1) + ' · ' + (ends[index] - meta.delay[index]) + ' ms';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="224" height="17"><rect width="224" height="17" fill="#ffffff"/><text x="5" y="12" font-family="Helvetica" font-size="11" fill="#244751">'+label+'</text></svg>';
    parts.push({input:Buffer.from(svg),left,top:top+height});
  }
  await sharp({create:{width:width*5,height:4*(height+17),channels:3,background:'#e7faf4'}})
    .composite(parts).png().toFile(path.join(out,name+'.png'));
  console.log(name,meta.pages,elapsed,selected.map(i=>i+1).join(','));
}
(async()=>{for(const file of files) await inspect(file)})().catch(err=>{console.error(err);process.exitCode=1});
