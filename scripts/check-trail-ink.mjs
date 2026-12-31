import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { drawTrail, trailMap, trailShape } = load('@/utils/cat-trail/drawn-trail');
const { playOptions, playRoom } = load('@/scripts/native/apartment-play/room');
const { unprojectFloor, FLOOR_Y } = load('@/utils/native-room-geometry');
const room = playOptions(playRoom('pranks')).nativeWorld;
const floor = { ...room, objects:[], home:unprojectFloor({x:-60,y:30},FLOOR_Y,room.width) };
const map = trailMap(floor);
const point = (x,y) => ({x,y});
const sample = (n,at) => Array.from({length:n+1},(_,i)=>at(i/n));
const circle = (r,laps=1,n=90) => sample(n,t=>point(r*Math.cos(2*Math.PI*laps*t),40+r*Math.sin(2*Math.PI*laps*t)));

for(const line of [[],[point(0,40)],[point(5,20),point(5,20)],[point(0,0),point(0,-175)],
  [point(0,-175),point(0,-160),point(0,-150)], [point(0,-175),point(5,20),point(50,30)],
  [point(0,40),point(NaN,50)], [point(0,40),point(1e100,40)]]) {
  const result=drawTrail(room,line,true);
  assert.equal(result.blocked,0);
  assert.equal(result.beats.length,0);
  assert.equal(result.trimmed,undefined);
}

// Replanning the retained input must give the very same motion and tempo.
// The discarded tail starts with the shared original sample, even at a crossing.
function prefix(line,fast) {
  let plans=0;
  const {trimmed,...kept}=drawTrail(floor,line,fast,()=>{plans++;return map();});
  assert.ok(plans<=4);
  assert.equal(kept.blocked,undefined);
  assert.equal(kept.fault,undefined);
  assert.ok(kept.beats[0].native.duration<=100);
  assert.ok(trimmed?.length>=2);
  const count=line.length-trimmed.length+1;
  assert.ok(count>=2);
  assert.deepEqual(trimmed,line.slice(count-1));
  assert.equal(trimmed[0],line[count-1]);
  assert.deepEqual(kept,{...drawTrail(floor,line.slice(0,count),fast,map)});
  return {count,kept};
}
const timed=Array.from({length:61},(_,i)=>({x:-60+i*2,y:30,ms:i*10+Math.min(20,Math.max(i-20,0))*50}));
const valid=[...timed,point(70,30),{x:45,y:65,strokeStart:true,ms:0},{x:0,y:100,ms:35},{x:0,y:130,ms:55}];
assert.equal(drawTrail(floor,valid,true,map).trimmed,undefined);
for(const tail of [[point(0,140)],[point(0,140),point(0,150),point(-55,40)]]) {
  const {count,kept}=prefix([...valid,...tail],true);
  assert.equal(count,valid.length);
  assert.deepEqual(kept.beats,drawTrail(floor,valid.map(({x,y,strokeStart})=>({x,y,strokeStart})),true,map).beats);
}

// Many bends exhaust the target budget. Long straight reversals exhaust
// time even though they need only one target per turn.
for(const fast of [true,false]) {
  const {count}=prefix(circle(25,12,320),fast);
  assert.ok(count>50);
  const reversals=Array.from({length:fast ? 45 : 22},(_,i)=>point(i%2 ? 70 : -70,40));
  const result=prefix(reversals,fast);
  assert.ok(result.kept.beats[0].native.duration>70);
}
prefix(circle(25,60,12000),false);
prefix([...valid,point(1e100,0)],true);

for(const radius of [6,10,22,45]) {
  const loop=circle(radius);
  assert.equal(trailShape(loop),'loop');
  assert.equal(trailShape([point(-80,65),...loop,point(90,85)]),'loop');
  assert.equal(trailShape(circle(radius,3,200)),'loop');
}
assert.equal(trailShape(circle(40,3,120).map(p=>({...p,y:p.y/2}))),'loop');
for(const n of [32,160,320]) {
  const spiral=sample(n,t=>point((5+35*t)*Math.sin(4*Math.PI*t),(5+35*t)*Math.cos(4*Math.PI*t)));
  assert.equal(trailShape(spiral),'spiral');
  assert.equal(trailShape(spiral.reverse()),'spiral');
}
const zigzag=sample(4,t=>point(t*64,(t*4%2)*18));
assert.equal(trailShape(zigzag),'zigzag');
assert.equal(trailShape(sample(100,t=>point(t*64,18*Math.abs(1-t*4%2)))),'zigzag');
for(const plain of [timed,zigzag.slice(0,4),circle(2,3),circle(25,.65),
  [0,40,0,40,0].map(x=>point(x,30)),sample(60,t=>point(t*120,Math.sin(t*60))),
  sample(100,t=>point(t*120,20*Math.sin(2*Math.PI*t)))]) {
  assert.equal(trailShape(plain),undefined);
}
console.log('Playable prefixes, clocks, bounded retries and shape recognition passed.');
