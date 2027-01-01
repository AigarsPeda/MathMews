/** Compare finger samples, the live line and the native cat at several rates. */
import assert from 'node:assert/strict';
import {openSkin,resetCatActor,drawCat,render,actorState,load,walking,idle,enableActorCrossfade} from './check-cat-turning.mjs';
const {drawTrail,smoothStroke,trailShape,markerPosition}=load('@/utils/cat-trail/drawn-trail');
const {FLOOR_Y,projectWorld}=load('@/utils/native-room-world');
const {catMotionSample}=load('@/utils/native-cat-locomotion');
enableActorCrossfade();openSkin('orange');
const width=361,project=p=>projectWorld(p,width),point=(x,z)=>[x,FLOOR_Y,z];
const arc=Array.from({length:101},(_,i)=>point(-1.6+i*.032,.78*Math.sin(i*Math.PI/50)));
const loop=Array.from({length:121},(_,i)=>point(1.2*Math.sin(i*Math.PI/60),1.2*Math.cos(i*Math.PI/60)));
const corner=[point(0,-1.7),point(0,.3),point(1.5,.3)];
const hairpin=[point(0,-1.4),point(0,.5),point(1.3,-.59)];
const reverse=[point(0,-1.4),point(0,.8),point(-.1,-.8)];
// The cat should already look and lean into either bend while its centre
// still travels straight, before the next paw swap at the corner.
for(const sign of [-1,1]) {
  const path=[corner[0],corner[1],point(sign*1.5,.3)];
  const world={width,height:420,catScale:.28548,radius:.297,home:path[0],objects:[]};
  const travel=drawTrail(world,path.map(project),true).beats[0].native;
  for(const fps of [30,60,120]) {
    let count=0;
    for(let i=0;i<fps*travel.duration;i++) {
      const s=catMotionSample(travel.legs,i/fps);
      if(Math.abs(s.position[0])>=.001 || s.position[2]<=.17 || s.position[2]>=.22) continue;
      assert.ok(sign*s.steer>.07 && sign*s.bank>.02 && sign*s.gaze[0]>.04,
        'Anticipate the turn before entering it at '+fps+' FPS');
      count++;
    }
    assert.ok(count>=2);
  }
}
function distance(p,line) {
  let d=Infinity;
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],x=b.x-a.x,y=b.y-a.y;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
    d=Math.min(d,Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y));
  }
  return d;
}
const shaky=Array.from({length:41},(_,i)=>({x:i*3,y:i%2?1:-1}));
assert.ok(smoothStroke(shaky).slice(3,-3).every(p=>Math.abs(p.y)<.6));
for(const [name,pts,limit,rate] of [['S',arc,1.7,2.6],['loop',loop,1.5,1.6],
  ['corner',corner,2,5],['130 degrees',hairpin,2,5],['return',reverse,.1,5]]) {
  const home=pts[0],world={width,height:420,catScale:.28548,radius:.297,home,objects:[]};
  const line=pts.map(project),filtered=smoothStroke(line);
  const {preview,beats}=drawTrail(world,filtered,true),travel=beats[0].native;
  if(pts===arc || pts===loop) {
    const walk=drawTrail(world,filtered,false).beats[0].native;
    assert.ok(travel.duration<.65*walk.duration);
    console.log(name,'run',travel.duration.toFixed(2),'walk',walk.duration.toFixed(2));
  }
  // A clear 130-degree bend can now run through. A full reversal or
  // a careful walk still needs planted steps.
  const pivot=pts===reverse;
  if(pts===hairpin) {
    const walk=drawTrail(world,filtered,false).beats[0].native;
    assert.ok(walk.legs[1].turnDuration>.5);
  }
  assert.equal(travel.legs.length,pivot?2:1);
  if(pivot)assert.ok(travel.legs[1].turnDuration>.5);
  const error=Math.max(...line.map(p=>distance(p,preview)),...preview.map(p=>distance(p,line)));
  assert.ok(error<limit,name+' deviation '+error);
  assert.ok(Math.hypot(preview.at(-1).x-line.at(-1).x,preview.at(-1).y-line.at(-1).y)<1e-5);
  for(const fps of [30,60,120]) {
    resetCatActor();render({active:true,world,playback:idle});drawCat(1/fps);
    render({active:true,world,playback:walking,activityKey:'drawn',travel});
    let prev,peak=0,backward=0,off=0,side=0,runFrames=0;
    for(let i=0;i<fps*(travel.duration+4);i++){
      drawCat(1/fps);
      const s=actorState(),sample=catMotionSample(travel.legs,s.elapsed),p=s.position,hd=s.heading;
      off=Math.max(off,distance(project(p),preview));
      if(s.gait==='run')runFrames++;
      if(prev && s.elapsed>.1){
        const dx=p[0]-prev.p[0],dz=p[2]-prev.p[2];
        const v=Math.atan2(Math.sin(hd-prev.hd),Math.cos(hd-prev.hd))*fps;
        peak=Math.max(peak,Math.abs(v));
        side=Math.max(side,Math.hypot(dx,dz)*fps*Math.abs(v));
        if(Math.hypot(dx,dz)>1e-4) {
          backward+=Math.max(0,-dx*Math.sin(hd)-dz*Math.cos(hd));
        }
      }
      prev={p:[...p],hd,kind:sample.kind};
      if(s.elapsed>=travel.duration)break;
    }
    assert.ok(actorState().elapsed>=travel.duration-1e-5,name+' finish');
    if(pts===arc || pts===loop)assert.ok(runFrames>fps*.25,name+' actually runs');
    assert.ok(off<.01 && peak<rate && backward<.001 && side<5.2,JSON.stringify({name,fps,off,peak,backward,side}));
    console.log(name,fps,'FPS. Touch error',error.toFixed(3),'pt. Actor error',off.toFixed(4),'pt. Peak',peak.toFixed(2),'rad/s. Lateral',side.toFixed(2),'m/s²');
  }
}

// Opposite bends on open floor used to aim past each other. The kink on
// the straight between them stopped the sprint, even with room to spare.
const {floorRuns}=load('@/utils/cat-trail/floor-bends');
const {paceCatLegs}=load('@/utils/native-room-navigation');
// Exact retraces have no preferred lead. The apex must remain on the
// stroke, with no side excursion when the shoulder lane is blocked.
for (const sign of [-1,1]) {
  const at=point(40,40), tip=point(40+sign*2,40), outAndBack=[at,tip,at];
  const runs=floorRuns(outAndBack,.28548,()=>true,false);
  assert.equal(runs.length,1);
  assert.ok(runs[0].some(p=>Math.hypot(p[0]-tip[0],p[2]-tip[2])<.01));
  assert.ok(runs[0].every(p=>Math.abs(p[2]-40)<.19));
  const narrow=floorRuns(outAndBack,.28548,(a,b)=>Math.max(Math.abs(a[2]-40),Math.abs(b[2]-40))<.08,false);
  assert.equal(narrow.length,2);
  assert.ok(narrow.flat().every(p=>p[2]===40));
  assert.equal(floorRuns(outAndBack,.28548,()=>true,true).length,2);
}
for(const [degrees,length,seconds,slowest] of [[90,1.8,4.4,1.25],[110,1.8,4.8,1.05],[130,1.8,5,.85],[130,1.2,4.3,.55]]) {
  // Far from any door, so only the shape of the line limits the cat.
  const zigzag=[point(40,40)];
  for(let i=0,heading=0;i<4;heading+=(i++%2?-1:1)*degrees*Math.PI/180) {
    const [x,,z]=zigzag.at(-1);
    zigzag.push(point(x+length*Math.sin(heading),z+length*Math.cos(heading)));
  }
  const runs=floorRuns(zigzag,.28548,()=>true,false);
  const legs=paceCatLegs(runs.map(path=>({kind:'walk',path})),.28548,'toyPlay',false,()=>true,'run','gallop');
  const flat=([x,,z])=>({x,y:z}), drawn=zigzag.map(flat), route=runs.flat().map(flat);
  const error=Math.max(...drawn.map(p=>distance(p,route)),...route.map(p=>distance(p,drawn)));
  const {duration}=legs[0];
  let minimum=Infinity;
  for(let i=Math.ceil(.6*120);i<(duration-.6)*120;i++) {
    const a=catMotionSample(legs,(i-1)/120).position, b=catMotionSample(legs,i/120).position;
    minimum=Math.min(minimum,120*Math.hypot(b[0]-a[0],b[2]-a[2]));
  }
  console.log('Clear zigzag',degrees+'° × '+length+' m',duration.toFixed(2)+' s. Slowest',minimum.toFixed(2),'m/s. Line error',error.toFixed(3),'m');
  assert.ok(legs.length===1 && error<.19 && duration<seconds && minimum>slowest,'Stalled between two open bends');
}

// Collinear reversals used to disappear entirely during simplification.
const ink=[0,45,15,65].map(x=>({x:x-32,y:38}));
const {unprojectFloor}=load('@/utils/native-room-geometry');
const world={width,height:420,catScale:.28548,radius:.297,home:unprojectFloor(ink[0],FLOOR_Y,width),objects:[]};
const retraced=drawTrail(world,smoothStroke(ink),true).beats[0].native.legs;
assert.equal(retraced.length,3);
for(const [i,leg] of retraced.entries())assert.ok(Math.abs(project(leg.path.at(-1)).x-ink[i+1].x)<1e-5);
console.log('Retraced legs preserved.');

// A player's drawing time (including pauses, loops and a second stroke)
// must never change the planned gait, trajectory or launch timing.
const straight=Array.from({length:61},(_,i)=>project(point(-1.9+i*3.8/60,0)));
const scene={...world,home:point(-1.9,0)};
const timed=straight.map((p,i)=>({...p,ms:i*10+Math.min(23,Math.max(0,i-18))*55}));
const crossing=Array.from({length:101},(_,i)=>({x:55*Math.sin(i*Math.PI/50),y:22*Math.sin(i*Math.PI/25),
  ms:i*10+Math.min(28,Math.max(i-36,0))*50}));
for(const fast of [true,false]) {
  const normal=drawTrail(scene,straight,fast);
  for(const ms of [2,10,60,500]) {
    const mixed=straight.map((p,i)=>({...p,ms:i*10+Math.min(23,Math.max(0,i-18))*ms}));
    assert.deepEqual(drawTrail(scene,mixed,fast),normal);
    assert.deepEqual(drawTrail(scene,straight.map((p,i)=>({...p,ms:i*ms})),fast),normal);
  }
  assert.equal(normal.beats[0].native.legs[0].gait,fast?'run':'walk');
  for(const home of [{x:-60,y:30},{x:-60,y:-30},{x:0,y:-70}]) {
    const room={...world,home:unprojectFloor(home,FLOOR_Y,width)};
    for(const line of [timed,crossing,[...timed,{x:90,y:30},{x:110,y:60}],
      [...crossing,{x:15,y:20,ms:0,strokeStart:true},{x:27,y:32,ms:5000}]]) {
      const result=drawTrail(room,smoothStroke(line),fast);
      assert.equal(result.blocked,undefined);
      assert.deepEqual(result,drawTrail(room,smoothStroke(line.map(({x,y,strokeStart})=>({x,y,strokeStart}))),fast));
    }
  }
}
const duration=fast=>drawTrail(scene,timed,fast).beats[0].native.duration;
assert.ok(duration(true)<duration(false)*.55);
console.log('3.8 m straight. Run',duration(true).toFixed(2),'walk',duration(false).toFixed(2),'seconds regardless of hand speed');
assert.equal(trailShape(loop.map(project)),'loop');
assert.equal(trailShape(straight),undefined);
assert.equal(trailShape([0,1,2,3,4].map(i=>({x:i*15,y:i%2*32}))),'zigzag');
for(const x of [-176,0,176]) {
  const pos=markerPosition({x,y:-180},361,1,true);
  assert.ok(pos.left>=0 && pos.left<=335 && pos.top>=0 && Math.abs(pos.left+13-180.5-x)>30);
}
console.log('Finger timing independence, shape feedback and top-edge flags passed.');
