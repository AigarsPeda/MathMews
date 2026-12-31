/** Check the exported animation, independently of Blender's pose generator. */
import assert from 'node:assert/strict';
import clips from './3d/clips.json' with {type:'json'};
import gaits from '../constants/cat-gaits.json' with {type:'json'};
import { openSkin, sampleCatClip } from './check-cat-turning.mjs';

const sides=['L','R'], feet=['L.front','R.front','L.rear','R.rear'];
const axis=(matrix,column)=>matrix.slice(column*4,column*4+3);
const size=(matrix,column)=>Math.hypot(...axis(matrix,column));
const distance=(bones,a,b)=>Math.hypot(...axis(bones[a],3).map((v,i)=>v-bones[b][12+i]));
const width=(bones,foot)=>distance(bones,foot+'.D2.3',foot+'.D5.3');
const span=values=>Math.max(...values)-Math.min(...values);
function angle(bones,a,b) {
  const x=bones[a],y=bones[b];
  const dot=axis(x,1).reduce((sum,v,i)=>sum+v*y[4+i],0)/(size(x,1)*size(y,1));
  return Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI;
}
const groups=['triceps','biceps','quadriceps','hamstrings','gastrocnemius','longissimus','abdominal'];
const chains=[...['C','T','L'].map(region=>Array.from({length:region==='T'?13:7},(_,i)=>region+(i+1))),['L7','sacrum']];
for(const foot of feet) for(let d=foot.endsWith('front')?1:2;d<=5;d++)
  chains.push(Array.from({length:d===1?2:3},(_,j)=>foot+'.D'+d+'.'+(j+1)));
const links=chains.flatMap(chain=>chain.slice(1).map((name,i)=>[chain[i],name]));

for(const coat of ['orange','grey','white']) {
  openSkin(coat);
  const rest=sampleCatClip('idle',0);
  const lengths=links.map(([a,b])=>distance(rest,a,b));
  const muscles=sides.flatMap(s=>groups.map(group=>s+'.'+group));
  let error=0,volumeError=0,interpolatedError=0;
  for(const clip of ['walk','trot','run','jumpOn','jumpOff','hop']) {
    const cycle=Array.from({length:121},(_,i)=>sampleCatClip(clip,i/120));
    for(const [frame,bones] of cycle.entries()) {
      links.forEach(([a,b],i)=>{
        error=Math.max(error,Math.abs(distance(bones,a,b)-lengths[i]));
      });
      for(const name of muscles) {
        const m=bones[name];
        const [x,y,z]=[0,1,2].map(k=>size(m,k));
        assert.ok(y>.80 && y<1.07 && Math.abs(x-z)<1e-4,coat+' '+clip+' '+name+' fibre strain '+y);
        const drift=Math.abs(x*y*z-1);
        if(frame%2) interpolatedError=Math.max(interpolatedError,drift);
        else volumeError=Math.max(volumeError,drift);
      }
    }
    if(clip in gaits) {
      const {offsets,stance}=gaits[clip];
      for(const [i,foot] of feet.entries()) {
        const loaded=sampleCatClip(clip,(offsets[i]+stance/2)%1);
        assert.ok(width(loaded,foot)>width(rest,foot)+.005,coat+' '+clip+' '+foot+' spreads under load');
        for(const d of [2,3,4,5]) {
          const digit=foot+'.D'+d;
          const motion=span(cycle.map(b=>angle(b,digit+'.1',digit+'.3')));
          assert.ok(motion>5 && motion<40,coat+' '+clip+' '+digit+' bends during recovery '+motion);
        }
      }
      for(const name of muscles) {
        const excursion=span(cycle.map(b=>size(b[name],1)));
        assert.ok(excursion>.015,coat+' '+clip+' '+name+' remains static '+excursion);
      }
      // Count distinct shortening bursts around the loop, excluding the
      // duplicated end sample. A passing contraction must clear 2%.
      for(const side of sides) {
        const fibre=cycle.slice(0,-1).map(b=>size(b[side+'.longissimus'],1));
        const bursts=fibre.filter((v,i)=>v<.98 && fibre[(i+fibre.length-1)%fibre.length]>=.98);
        assert.equal(bursts.length,clip==='run'?1:2,coat+' '+clip+' '+side+' lumbar rhythm');
      }
      const back=span(cycle.map(b=>angle(b,'L1','L7')));
      assert.ok(clip==='run'?back>12:back<6,coat+' '+clip+' lumbar excursion '+back);
      console.log(coat,clip,'lumbar excursion',back.toFixed(2),'degrees');
    }
  }
  assert.ok(error<.0001,coat+' segment length error '+error);
  // Linear interpolation between sampled keys gives a small volume residual.
  assert.ok(volumeError<.0001,coat+' muscle volume error '+volumeError);
  assert.ok(interpolatedError<.002,coat+' interpolated muscle volume error '+interpolatedError);
  // Both paws reach in featherChase. In batToy the left is lifted by the
  // runtime target solver, exercised in check-cat-paw-contact instead.
  const [frames,fps]=clips.featherChase;
  for(const [i,side] of sides.entries()) {
    const foot=side+'.front',hit=[.29,.48][i];
    const sample=offset=>sampleCatClip('featherChase',(hit+offset)*frames/fps);
    const reach=sample(-.10),fan=sample(-.02),grip=sample(.05);
    assert.ok(width(fan,foot)>width(reach,foot)+.015 && width(fan,foot)>width(grip,foot)+.022,
      coat+' '+foot+' opens before closing on the toy');
    for(const d of [1,2,3,4,5]) {
      const ray=foot+'.D'+d;
      // The tip crosses the straight position. Compare its direction in the
      // proximal phalanx frame, since unsigned bend loses that crossing.
      const direction=b=>[0,1,2].map(k=>axis(b[ray+'.1'],k).reduce(
        (sum,v,n)=>sum+v*b[ray+(d===1?'.2':'.3')][4+n],0));
      const extended=direction(reach),closed=direction(grip);
      const arc=Math.acos(Math.min(1,extended.reduce((sum,v,n)=>sum+v*closed[n],0)))*180/Math.PI;
      assert.ok(arc>(d===1?8:20) && arc<34,coat+' '+ray+' curls after reach '+arc);
    }
    assert.ok(rest[foot+'.D1.2'][13]>rest[foot+'.D3.3'][13]+.08,coat+' raised dewclaw');
  }
  console.log(coat,'fixed spinal and digit links, max length error',error.toFixed(7),
    'max muscle volume drift',(100*volumeError).toFixed(3)+'% at keys,',
    (100*interpolatedError).toFixed(3)+'% between keys');
}
