/** Independently integrate the motor pulse and compare navigation, playback
 * and the unloaded flight of a point mass. No display or GLB required. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { hindPush, planCatJump, catFlightPoint } = load('@/utils/cat-takeoff');
const { supportForces, METRES_PER_RIG_UNIT: scale } = load('@/utils/cat-muscle-dynamics');
const { catJumpPoint, catMotionSample } = load('@/utils/native-cat-locomotion');
const { walkReady } = load('@/constants/cat-jump.json');
const { catFlightClear } = load('@/utils/native-cat-clearance');
const near = (a,b,tol=1e-7) => assert.ok(Math.abs(a-b)<tol, a+' vs '+b);
const distance = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
const g = 9.81, floor = [0,.068,0], top = [.42,.398,.68];

const samples = Array.from({ length: 17 }, (_, i) => hindPush(i / 16));
if (process.argv.includes('--write')) {
  writeFileSync('constants/cat-push.json', '[\n' + samples.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n]\n');
  console.log('Updated push samples. Run again without --write to verify flight dynamics.');
  process.exit(0);
}
const table = load('@/constants/cat-push.json');
assert.equal(table.length, samples.length);
let last = 0;
for (const [i, pulse] of samples.entries()) {
  near(table[i].impulse, pulse.impulse);
  assert.equal(table[i].forces.length, pulse.forces.length);
  pulse.forces.forEach((force, j) => near(table[i].forces[j], force));
  assert.ok(pulse.impulse > last && pulse.forces.every(f=>f>=0));
  near(pulse.impulse, pulse.forces.reduce((s,n)=>s+n,0)/120);
  last = pulse.impulse;
}
const plan = planCatJump(floor,top,.24,scale);
const weaker = planCatJump(floor,top,.24,scale,{strength:.7});
const heavier = planCatJump(floor,top,.24,scale,{mass:5});
for (const other of [weaker,heavier]) {
  assert.ok(other.launch.drive > plan.launch.drive);
  assert.ok(other.flightSeconds < plan.flightSeconds && other.arcHeight < plan.arcHeight);
}
for (const options of [{strength:0},{strength:.45},{mass:8},{maxFlight:.2},{mass:NaN}])
  assert.equal(planCatJump(floor,top,.24,scale,options),undefined);
assert.equal(planCatJump(floor,[0,3,1],.3,scale),undefined);
const roof = {instanceId:'roof',solid:true,min:[-.4,.87,0],max:[.8,.93,.8]};
assert.equal(catFlightClear(floor,top,plan.arcHeight,{catScale:scale,objects:[roof]},true),false);

for (const [from,to,minimum,unit,options] of [
  [floor,top,.24,scale,{}], [top,floor,.24,scale,{}],
  [floor,top,.24,scale,{strength:.7}], [floor,top,.24,scale,{mass:5}],
  [floor,[0,.068,1.4],.15,scale,{}], [floor,[0,.80,0],.25,scale,{}],
  [floor,[0,.55,.76],.95,scale,{}], [floor,[0,.65,1.1],.32,.48,{tight:true}],
]) {
  const p = planCatJump(from,to,minimum,unit,options);
  const {launch,duration,flightSeconds:T} = p;
  const {mass,velocity:v,pushSeconds:push} = launch;
  const k = scale/unit;
  assert.ok(p.arcHeight >= minimum-1e-8 && v[1]-g*T<=1e-6);
  near(distance(catFlightPoint(from,launch,1),to),0);
  near(launch.impulse, mass*Math.hypot(v[0],v[1]+g*push,v[2]));
  // The chosen activation also reproduces the impulse in the un-tabulated model.
  near(hindPush(launch.drive).impulse*(options.strength??1),launch.impulse,.02);
  // The actor may already be crouching, or start walking before the
  // resting pose. Both abbreviated contacts must retain the full impulse.
  const pushWindow=.08;
  let prepared=0, walking=0;
  const compressed = {...p,kind:'hop',path:[from,to],landingWalk:true,duration:duration*walkReady};
  const takeoffTime=catMotionSample([compressed],0).takeoffTime;
  const recovery=compressed.duration-takeoffTime-T;
  for(let i=0;i<600;i++) {
    const u=(i+.5)/600;
    for(const pushing of [true,false]) {
      const sinceTakeoff=pushing ? (u-1)*pushWindow : T+u*recovery;
      const phase=catMotionSample([compressed],takeoffTime+sinceTakeoff).progress;
      const load=supportForces([1,1,1,1],{phase,duration,launch,takeoffTime,sinceTakeoff,pushWindow,landingWalk:true});
      const net=load.reduce((s,n)=>s+n,0)-mass*g;
      if(pushing) prepared+=net*pushWindow/600;
      else walking+=net*recovery/600;
    }
  }
  near(prepared,mass*v[1]);
  near(walking,mass*(g*T-v[1]),.0001);
  const leg = {...p,kind:'hop',path:[from,to]};
  const start = catMotionSample([leg],0).takeoffTime;
  const landing = start+T;
  const force = time => {
    const phase = catMotionSample([leg],time).progress;
    return supportForces([1,1,1,1],{phase,duration,launch,takeoffTime:start,sinceTakeoff:time-start})
      .reduce((sum,f)=>sum+f,0);
  };
  let launchImpulse=0, impactImpulse=0;
  for(let i=0;i<600;i++) {
    const u=(i+.5)/600;
    launchImpulse+=(force(start-push+u*push)-mass*g)*push/600;
    impactImpulse+=(force(landing+u*(duration-landing))-mass*g)*(duration-landing)/600;
  }
  near(launchImpulse,mass*v[1]);
  near(impactImpulse,mass*(g*T-v[1]),.0001);
  for (const fps of [30,60,120]) {
    const dt=1/fps;
    for (let t=dt; t<T-dt; t+=dt) {
      assert.equal(force(start+t),0);
      const [a,b,c]=[-dt,0,dt].map(offset=>catMotionSample([leg],start+t+offset).position);
      near(distance(b,catJumpPoint(from,to,t/T,p.arcHeight,true)),0);
      for (let axis=0;axis<3;axis++) {
        near((c[axis]-2*b[axis]+a[axis])*k/(dt*dt),axis===1?-g:0);
        near((c[axis]-a[axis])*k/(2*dt),v[axis]-(axis===1?g*t:0));
      }
    }
  }
}
// A changed approach to a shelf must never turn the cat in free flight.
const { paceTrailLaunches } = load('@/utils/cat-trail/climb');
const { turnOnLanding } = load('@/utils/cat-trail/drawn-trail');
for (const angle of [-1.4, -.9, .9, 1.4, 2.2]) {
  const heading = Math.atan2(top[0], top[2]);
  const end = [top[0]+.3*Math.sin(heading+angle),top[1],top[2]+.3*Math.cos(heading+angle)];
  const hop = { ...plan, kind:'hop', animation:'jumpOn', path:[floor,top] };
  const step = { kind:'walk', path:[top,end], supportId:'shelf', turnDuration:.6, duration:1.2 };
  paceTrailLaunches([hop,step],scale);
  turnOnLanding(hop,step);
  if (Math.abs(angle) > Math.PI/2) {
    assert.ok(step.turnDuration && !hop.landingTurn, 'keep a separate pivot for a reversal');
    continue;
  }
  assert.ok(!step.turnDuration);
  const touchdown = hop.gatherSeconds + hop.flightSeconds;
  let prior = heading;
  for (let i=0; i<=240; i++) {
    const time = i*hop.duration/240;
    const sample = catMotionSample([hop],time);
    if (time <= touchdown) near(sample.heading,heading);
    assert.ok(Math.abs(sample.heading-prior)*240/hop.duration <= 4.74, 'landing yaw exceeds the support limit');
    prior = sample.heading;
  }
  near(prior,heading+angle);
}
console.log('Verified muscle recruitment, force integrals, sensitivity to strength and mass, rejected launches, clearance, ballistic motion and supported landing turns.');
