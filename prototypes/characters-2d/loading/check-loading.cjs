const assert = require('node:assert/strict');
const path = require('node:path');
const fromRoot = require('node:module').createRequire(path.resolve('package.json'));
const sharp = fromRoot('sharp');
const out = process.argv[2];
const file = (name)=>path.join(out,name);
const w=216, h=155;
const frames=[];
let last;
function distance(a,b) {
  let total=0;
  for(let i=0;i<a.length;i+=4) {
    for(let k=0;k<3;k++) {
      const px = (frame)=>255+(frame[i+k]-255)*frame[i+3]/255;
      total+=Math.abs(px(a)-px(b));
    }
  }
  return total/(w*h*3);
}
async function scan(name,n,times) {
  const img = await sharp(file(name),{animated:true}).resize(w,h,{fit:'fill'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(img.info.height,h*n);
  let min=Infinity,max=0,first;
  for(let i=0;i<n;i++) {
    const input=img.data.subarray(4*i*w*h,4*(i+1)*w*h);
    if(!first) first=input;
    if(last) {
      const delta=distance(last,input);
      if(!i) console.log('Mean composited intro-to-idle pixel change', delta);
      else {
        max=Math.max(max,delta); min=Math.min(min,delta);
      }
    }
    last=input;
    let opaque=0;
    for(let j=3;j<input.length;j+=4)if(input[j]>232) opaque++;
    if(name==='paslepes.webp' && i<2)assert.ok(opaque<40,'Expected early reveal below viewport');else assert.ok(opaque>150,name+' '+i+' nearly empty');
    assert.equal(input[3],0,'Upper-left background needs alpha');
    assert.equal(input[input.length-1],0,'Lower-right background needs alpha');
    if(times.includes(i+1)) {
      frames.push({input,raw:{width:w,height:h,channels:4},left:frames.length%5*w,top:Math.floor(frames.length/5)*h});
    }
  }
  console.log(name, 'min and max change',min,max);
  if(name.includes('idle')) console.log('Mean idle loop change',distance(last,first));
}
(async()=>{
  await scan('paslepes.webp',144,[1,7,12,21,30,38,50,59,66,76,85,94,105,116,144]);
  // The idle export uses every other Blender frame, starting at frame 1.
  await scan('paslepes-idle.webp',90,[1,14,18,21,26,40,49,61,76,90]);
  await sharp({create:{width:w*5,height:h*5,channels:3,background:'#e7faf4'}})
    .composite(frames).png().toFile(file('Cadri.png'));
})();
