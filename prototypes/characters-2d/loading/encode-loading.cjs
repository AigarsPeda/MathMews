// Run via render-loading.sh from the project root, with sharp >= 0.34 installed.
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const path = require('node:path');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const fromRoot = createRequire(path.resolve('package.json'));
const sharp = fromRoot('sharp');
const { filmGrain } = require('../film-grain.cjs');
const out = process.argv[2];
const w = 720, h = 516;
const bytes = w*h*4;
const file = (name) => path.join(out, name);
const live = (name) => path.resolve('components/branding/media', name);

const mix = (a, b, c, d, t) => // Catmull-Rom
  b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));

async function cropFrame(stage, frame) {
  const {data, info} = await sharp(file(stage+'/'+String(frame).padStart(4,'0')+'.png'))
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width, w);
  assert.equal(info.height, 600);
  const t = stage === 'rise' ? Math.min(1,Math.max(0,(frame-14)/17)) : 1;
  const zoom = 1+.38*(1-t*t*(3-2*t));
  const pixels = zoom === 1 ? Buffer.from(data.subarray(0,bytes)) : enlarge(data, zoom);
  // The close-up ends in a rounded edge.
  for (let x=0; x<w; x++) {
    const u = Math.abs((x+.5)/360-1);
    const edge = 505-140*Math.pow(u,2.6)-51*Math.pow(u,19);
    for (let y=Math.max(0,Math.floor(edge)-1); y<h; y++) {
      const i = (y*w+x)*4+3;
      pixels[i] = Math.round(pixels[i]*Math.min(1,Math.max(0,edge-y)));
    }
  }
  return pixels;
}

// Scale about the middle of the bottom edge, with sub-pixel steps so that the camera never jitters.
function enlarge(data, zoom) {
  const dot = (x, y, k) => {
    const i = (Math.min(599,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x)))*4;
    return k === 3 ? data[i+3] : data[i+k]*data[i+3]/255;
  };
  const wide = new Float32Array(w*600*4);
  for (let x=0; x<w; x++) {
    const at = 360+(x+.5-360)/zoom-.5, x0 = Math.floor(at), t = at-x0;
    for (let y=0; y<600; y++) for (let k=0; k<4; k++) {
      wide[(y*w+x)*4+k] = mix(dot(x0-1,y,k),dot(x0,y,k),dot(x0+1,y,k),dot(x0+2,y,k),t);
    }
  }
  const out = Buffer.alloc(bytes);
  const row = y => Math.min(599,Math.max(0,y))*w*4;
  for (let y=0; y<h; y++) {
    const at = 505+(y+.5-505)/zoom-.5, y0 = Math.floor(at), t = at-y0;
    const rows = [row(y0-1),row(y0),row(y0+1),row(y0+2)];
    for (let x=0; x<w; x++) {
      const v = [0,1,2,3].map(k => mix(...rows.map(r => wide[r+x*4+k]),t));
      const a = Math.min(255,Math.max(0,v[3])), i = (y*w+x)*4;
      out[i+3] = Math.round(a);
      for (let k=0; k<3; k++) out[i+k] = a < .5 ? 0 : Math.min(255,Math.max(0,Math.round(v[k]*255/a)));
    }
  }
  return out;
}

async function check(name) {
  const ref = await sharp(live(name),{animated:true}).metadata();
  const got = await sharp(file(name),{animated:true}).metadata();
  for (const key of ['width','height','pages','pageHeight','hasAlpha','loop','delay']) {
    assert.deepEqual(got[key], ref[key], name + ' differs on ' + key);
  }
  console.log(name,got.width,got.pageHeight||got.height,got.pages||1,
    got.delay?.reduce((a,b)=>a+b),got.loop,got.hasAlpha,fs.statSync(file(name)).size);
}

async function render(stage, name, n, settle) {
  const grain = await filmGrain(w, h);
  const {delay,loop} = await sharp(live(name),{animated:true}).metadata();
  assert.equal(n,delay.length);
  const buffer = Buffer.alloc(bytes*n);
  for (let i=0; i<n; i++) {
    const frame = 1+i*(stage==='rise'?1:2);
    const pixels = await cropFrame(stage,frame);
    settle?.(pixels,i);
    // The first idle frame carries the grain of the last launch frame.
    buffer.set(grain(pixels,stage==='rise' ? i : i || 143),i*bytes);
    if (stage==='rise' && frame===136) {
      await sharp(buffer.subarray(i*bytes,(i+1)*bytes),{raw:{width:w,height:h,channels:4}})
        .webp({quality:90}).toFile(file('paslepes-still.webp'));
      await check('paslepes-still.webp');
    }
  }
  const raw = {width:w, height:h*n, channels:4, pageHeight:h};
  await sharp(buffer,{raw}).webp({quality:87,effort:4,delay,loop}).toFile(file(name));
  await check(name);
  return Buffer.from(stage==='rise' ? buffer.subarray(-bytes) : buffer.subarray(0,bytes));
}

// The hairs of the pets lie differently in the two renders. Compare the poses
// without them, then let one coat pass into the other over the last still frames.
async function meeting() {
  const from = await cropFrame('rise',144), to = await cropFrame('idle',1);
  const [a,b] = await Promise.all([from,to].map(image =>
    sharp(image,{raw:{width:w,height:h,channels:4}}).flatten({background:'#f3e6d7'})
      .resize(90,64,{fit:'fill'}).raw().toBuffer()));
  const error = a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0)/a.length;
  assert.ok(error < 0.5, 'The launch and idle poses do not match: ' + error);
  return (pixels,i) => {
    const share = (i-133)/10;
    if (share <= 0) return;
    if (share === 1) { to.copy(pixels); return; }
    for (let k=0; k<bytes; k+=4) {
      const a = Math.min(255,Math.max(0,pixels[k+3]+share*(to[k+3]-from[k+3])));
      for (let c=k; c<k+3 && a; c++) {
        const colour = pixels[c]*pixels[k+3]+share*(to[c]*to[k+3]-from[c]*from[k+3]);
        pixels[c] = Math.min(255,Math.max(0,Math.round(colour/a)));
      }
      pixels[k+3] = Math.round(a);
    }
  };
}
(async()=>{
  assert.ok(path.resolve(out)!==path.dirname(live('paslepes.webp')));
  const settle = await meeting();
  const [last,first] = await Promise.all([
    render('rise','paslepes.webp',144,settle),
    render('idle','paslepes-idle.webp',90),
  ]);
  assert.ok(first.equals(last),'Mismatched end and beginning frames');
  console.log('The intro and idle meet with identical RGBA pixels before WebP encoding.');
})();
