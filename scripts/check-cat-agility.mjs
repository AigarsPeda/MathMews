/** Compare the planned speed with the gait actually displayed by the native actor. */
import assert from 'node:assert/strict';
import { actorState, drawCat, enableActorCrossfade, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';
import { createGameLoader } from './game-loader.mjs';
const load = createGameLoader();
const { shuffleRoom } = load('@/scripts/native/apartment-play/shuffle');
const { playOptions } = load('@/scripts/native/apartment-play/room');
const { drawTrail } = load('@/utils/cat-trail/drawn-trail');
const { catMotionSample, catPacedPath, catWalkTiming } = load('@/utils/native-cat-locomotion');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const { catJourneyGait } = load('@/utils/native-cat-gaits');
const { catGroundMotor } = load('@/utils/cat-ground-motor');
const { METRES_PER_RIG_UNIT: scale } = load('@/utils/cat-muscle-dynamics');

for (const distance of [.8, 1, 1.2, 1.8]) {
  const path = catPacedPath([[0,0,0],[distance,0,0]],scale);
  const [walk,trot,run] = ['walk','trot','run'].map(gait => catWalkTiming(path,scale,gait));
  assert.ok(trot.duration < .8*walk.duration, 'A short errand stays brisk');
  if (distance >= 1) {
    assert.equal(catJourneyGait('mouseChase',distance,scale),'run');
    assert.ok(run.duration < trot.duration, 'Playing reaches the target sooner');
  }
  for (const timing of [trot,run]) {
    const motor = catGroundMotor(timing.gait);
    const legs = [{ kind:'walk', path, ...timing }];
    let x = 0, speed = 0;
    for (let frame=1; frame<=Math.ceil(240*timing.duration)+1; frame++) {
      const next = catMotionSample(legs,frame/240).position[0];
      const v = (next-x)*240, acceleration = (v-speed)*240;
      assert.ok(v>=-1e-6 && v<=motor.cruise+1e-6);
      assert.ok(acceleration<=motor.propel+1e-6 && acceleration>=-motor.brake-1e-6,
        [distance,timing.gait,frame,acceleration].join(' '));
      x=next;
      speed=v;
    }
    assert.ok(Math.abs(distance-x)<1e-6 && Math.abs(speed)<1e-6);
  }
  console.log(distance,'m walk / trot / run (s)',...[walk,trot,run].map(t=>t.duration.toFixed(3)));
}

enableActorCrossfade();
openSkin('orange');
const motor = catGroundMotor('run',true);
// The launch solver subtracts the braking half-ramp. Even on a very
// short or slippery approach the remaining push must fit the grip budget.
for (const grip of [.12,.18,.24,.65]) {
  const conditions = {grip};
  const motor = catGroundMotor('run',true,conditions);
  const path = catPacedPath([[0,0,0],[.86,0,0]],scale,true);
  for (const fraction of [.5,.8,1]) {
    const timing = catWalkTiming(path,scale,'run',undefined,true,true,conditions,fraction);
    const duration = timing.duration-timing.ramp/2;
    const leg = {...timing,duration,path,kind:'walk',through:true};
    let x=0, speed=0;
    for (let frame=1; frame/240<duration; frame++) {
      const next = catMotionSample([leg],frame/240).position[0];
      const v = (next-x)*240;
      assert.ok(v>=speed-1e-6 && (v-speed)*240<=motor.propel+1e-6, 'Grip '+grip+' frame '+frame);
      x=next;
      speed=v;
    }
  }
}

// On a short chase the speed selector may keep the cat in brisk trot.
// Measure the displayed gait rather than treating the requested cap as a run.
for (const d of [.8,.93,1,1.2,1.8]) {
  const home=[0,FLOOR_Y,-d/2], end=[0,FLOOR_Y,d/2];
  const world={width:390,height:420,catScale:scale,radius:.3*scale,home,objects:[]};
  const path=catPacedPath([home,end],scale);
  const timing=catWalkTiming(path,scale,catJourneyGait('mouseChase',d,scale));
  const travel={path,...timing,distance:d,jump:false};
  for (const fps of [30,60,120]) {
    resetCatActor();
    render({world,active:true,playback:idle,travel:{path:[home],heading:0,duration:0,distance:0,jump:false}});
    for (let i=0;i<fps;i++) drawCat(1/fps);
    render({world,active:true,playback:walking,activityKey:'play',travel});
    let last=home[2], brisk=0, run=0, peak=0;
    for (let i=0;i<Math.ceil(fps*timing.duration);i++) {
      drawCat(1/fps);
      const state=actorState();
      const dz=state.position[2]-last;
      assert.ok(dz>=-1e-6);
      if (state.gait!=='walk') brisk+=dz;
      if (state.gait==='run') run+=dz;
      peak=Math.max(peak,dz*fps);
      last=state.position[2];
    }
    assert.ok(Math.abs(last-end[2])<1e-5 && brisk>d*.5 && peak>.8, 'Brisk chase '+d+' m at '+fps);
    if (d>=1.2) assert.ok(run>.35*d, 'Visible run '+d+' m at '+fps);
    console.log(d,'m chase',fps,'FPS, trot + run',brisk.toFixed(3),'m, run',run.toFixed(3),'m');
  }
}

for (const seed of [43359,20041,24612]) {
  const sample = shuffleRoom(seed);
  const world = playOptions(sample.pet).nativeWorld;
  const travel = drawTrail(world,sample.points,true,sample.preparedMap).beats[0].native;
  const [approach,jump] = travel.legs;
  assert.ok(approach.through && jump.runningPush && !approach.turnDuration, 'Running start '+seed);
  const unit = world.catScale/scale;
  const [start,b] = approach.path;
  const heading = Math.atan2(b[0]-start[0],b[2]-start[2]);
  const distance = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2])/unit;
  // A command may reach the renderer after it has advanced along the path.
  // Validate the actual shortened clock, including the stationary fallback.
  const rates=process.argv.includes('--all-rates') ? [30,60,120] : [seed===43359 ? 30 : seed===20041 ? 60 : 120];
  for (const fps of rates) for (const offset of [.10,.20,.35,.9]) {
    const home = [start[0]+Math.sin(heading)*offset*unit,start[1],start[2]+Math.cos(heading)*offset*unit];
    resetCatActor();
    render({world,active:true,playback:idle,travel:{path:[home],heading,duration:0,distance:0,jump:false}});
    drawCat(1/fps);
    render({world,active:true,playback:walking,activityKey:'drawn',travel});
    drawCat(1/fps);
    const state=actorState(), legs=state.routeLegs, [floor,hop]=legs;
    assert.equal(!!hop.runningPush,offset<=.2);
    const {mass,velocity,pushSeconds,impulse,flightSeconds}=hop.launch;
    const netY=velocity[1]+9.81*pushSeconds;
    const expected=mass*(hop.runningPush ? netY : Math.hypot(velocity[0],netY,velocity[2]));
    assert.ok(Math.abs(impulse-expected)<1e-6,'Rebased push supplies the required momentum');
    assert.ok(Math.abs(flightSeconds-jump.flightSeconds)<1e-8);
    assert.ok(Math.abs(state.routeDuration-legs.reduce((s,l)=>s+l.duration,0))<1e-6);
    assert.ok(distance(home,floor.path[0])<1e-6 && distance(floor.path.at(-1),hop.path[0])<1e-6);
    const end=floor.duration, at=t=>catMotionSample(legs,t).position;
    const v=distance(at(end),at(end-1/240))*240;
    const target=hop.runningPush ? Math.hypot(hop.launch.velocity[0],hop.launch.velocity[2]) : 0;
    assert.ok(Math.abs(v-target)<.025,'Displaced launch speed '+offset+' m');
    const limits = catGroundMotor(floor.gait,!!hop.runningPush);
    let speed=0, previous=home;
    for (let frame=1;frame/240<=end;frame++) {
      const p=at(frame/240), next=distance(previous,p)*240;
      const acceleration=(next-speed)*240;
      assert.ok(next<=limits.cruise+.001 && acceleration<=limits.propel+.001 && acceleration>=-limits.brake-.001,
        [seed,offset,frame,next,acceleration].join(' '));
      speed=next;
      previous=p;
    }
    let last=home, walkPeak=0, brisk=0, run=0;
    for (let frame=1; frame<(state.routeDuration+.2)*fps; frame++) {
      const current=actorState();
      if (current.elapsed<end) {
        const d=distance(last,current.position);
        if (current.gait==='walk') walkPeak=Math.max(walkPeak,d*fps);
        else brisk+=d;
        if (current.gait==='run') run+=d;
        last=[...current.position];
      }
      drawCat(1/fps);
    }
    const remaining=distance(home,hop.path[0]);
    assert.ok(walkPeak<=.80, 'Walk clip overspeed '+[seed,offset,fps,walkPeak]);
    if (offset<=.35) assert.ok(brisk>remaining*.5, 'Brisk approach '+[seed,offset,fps,brisk]);
    if (hop.runningPush) assert.ok(run>remaining*.25, 'Visible running launch '+[seed,offset,fps,run]);
    assert.ok(distance(actorState().position,travel.path.at(-1))<.001);
    console.log(seed,fps,'FPS start +'+offset+' m, walk peak / ground exit',walkPeak.toFixed(3),v.toFixed(3),'m/s, trot + run',brisk.toFixed(3),'m');
  }
  const at = t => catMotionSample(travel.legs,t).position;
  const end = approach.duration;
  const takeoff = at(end), last = at(end-1/240);
  for (const k of [0,2]) {
    const v = (takeoff[k]-last[k])*240/unit;
    assert.ok(Math.abs(v-jump.launch.velocity[k])<.025, 'Speed step at lift-off '+seed);
  }
  let previous=start, speed=0;
  for (let i=1; i/240<end; i++) {
    const p=at(i/240), v=distance(previous,p)*240;
    assert.ok(v>=speed-.001 && v<=motor.cruise+.001 && (v-speed)*240<=motor.propel+.001,
      'Run-up '+seed+' frame '+i+' speed '+v+' prev '+speed);
    previous=p;
    speed=v;
  }
  for (const fps of [30,60,120]) {
    resetCatActor();
    render({world,active:true,playback:idle,travel:{path:[start],heading,duration:0,distance:0,jump:false}});
    for (let i=0;i<fps;i++) drawCat(1/fps);
    render({world,active:true,playback:walking,activityKey:'drawn',travel});
    let last=start, runMetres=0;
    for (let i=1; i/fps<end; i++) {
      drawCat(1/fps);
      const state=actorState();
      if (state.gait==='run') runMetres+=distance(last,state.position);
      last=[...state.position];
    }
    const fraction=runMetres/distance(start,takeoff);
    console.log(seed,fps,'FPS',end.toFixed(3),'s before takeoff, run',runMetres.toFixed(3),'m',Math.round(100*fraction)+'%');
    assert.ok(fraction>.5, 'Most of the approach should visibly run '+seed);
  }
}
