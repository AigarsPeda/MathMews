// Run via render-loading.sh from the project root, with @napi-rs/canvas and sharp >= 0.34 installed.
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const path = require('node:path');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const fromRoot = createRequire(path.resolve('package.json'));
const { createCanvas, loadImage } = fromRoot('@napi-rs/canvas');
const sharp = fromRoot('sharp');
const out = process.argv[2];
const w = 720, h = 516;
const photo = createCanvas(w, h);
const c = photo.getContext('2d');
const bytes = w*h*4;
const file = (name) => path.join(out, name);
const live = (name) => path.resolve('components/branding/media', name);

async function cropFrame(stage, frame) {
  const img = await loadImage(file(stage+'/'+String(frame).padStart(4,'0')+'.png'));
  assert.equal(img.width, w);
  assert.equal(img.height, 600);
  c.clearRect(0,0,w,h);
  c.save();
  c.beginPath();
  c.moveTo(0,0); c.lineTo(w,0);
  for (let x=w; x>=0; x--) {
    const t = Math.abs(x/360-1);
    c.lineTo(x,505-140*Math.pow(t,2.6)-51*Math.pow(t,19));
  }
  c.closePath();
  c.clip();
  const t = stage === 'rise' ? Math.min(1,Math.max(0,(frame-14)/17)) : 1;
  const zoom = 1+.38*(1-t*t*(3-2*t));
  c.translate(360,505); c.scale(zoom,zoom); c.translate(-360,-505);
  c.imageSmoothingQuality='high';
  c.drawImage(img,0,0,w,600);
  c.restore();
  return c.getImageData(0,0,w,h).data;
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

async function render(stage, name, n, sharedFrame) {
  const {delay,loop} = await sharp(live(name),{animated:true}).metadata();
  assert.equal(n,delay.length);
  const buffer = Buffer.alloc(bytes*n);
  for (let i=0; i<n; i++) {
    const frame = 1+i*(stage==='rise'?1:2);
    const pixels = await cropFrame(stage,frame);
    if (i===0 && sharedFrame) {
      // The two Blender processes can round a few texture samples differently.
      // Reject any pose change before sharing one decoded contact frame.
      let error = 0;
      for (let k=0; k<bytes; k++) error += Math.abs(pixels[k] - sharedFrame[k]);
      assert.ok(error < 64, 'The launch and idle poses do not match');
      buffer.set(sharedFrame,0);
    } else {
      buffer.set(pixels,i*bytes);
    }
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
(async()=>{
  assert.ok(path.resolve(out)!==path.dirname(live('paslepes.webp')));
  const last = await render('rise','paslepes.webp',144);
  const first = await render('idle','paslepes-idle.webp',90,last);
  assert.ok(first.equals(last),'Mismatched end and beginning frames');
  console.log('The intro and idle meet with identical RGBA pixels before WebP encoding.');
})();
