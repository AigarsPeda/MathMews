/** Ground forces and the serialized code that actually runs in Filament. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const require = createRequire(import.meta.url);
const { catStancePulse, catGroundMotor, PAW_GRIP } = load('@/utils/cat-ground-motor');
const { catMotionSample, catPacedPath, catPathCosts, catWalkTiming } = load('@/utils/native-cat-locomotion');
const { CAT_MASS_KG: mass, METRES_PER_RIG_UNIT: scale } = load('@/utils/cat-muscle-dynamics');
const near = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<tol, a+' vs '+b);
const sum = a => a.reduce((s,n)=>s+n,0);

function nativeFunction(file, key) {
  const {code} = transformFileSync('utils/'+file+'.ts', {caller:{name:'metro',platform:'ios'}});
  const exports = {};
  vm.runInNewContext(code,{exports,global:{Error},require:id=>id.startsWith('@/') ? load(id) : require(id)});
  const fn=exports[key];
  // Default arguments run before the compiler restores this.__closure.
  // Leave module globals unavailable as on the separate drawing thread.
  const native=vm.runInNewContext('('+fn.__initData.code+')');
  return native.bind({__closure:fn.__closure});
}
const forces=nativeFunction('cat-muscle-dynamics','supportForces');
const reactions=nativeFunction('cat-ground-motor','catGroundReactions');
const solver = nativeFunction('cat-musculotendon', 'createMuscleSolver')();
const muscles = load('@/utils/cat-musculotendon');
for (const m of [...muscles.FORE_MUSCLES, ...muscles.HIND_MUSCLES, ...muscles.AXIAL_MUSCLES]) {
  let state;
  for (const q of [0, .15, -.1]) {
    const args = [m, state, muscles.pathLength(m, q), .65, 1 / 120, 1];
    state = muscles.stepMuscle(...args);
    assert.deepEqual({ ...solver.stepMuscle(...args) }, { ...state });
  }
}
const feet=[1,1,1,1];
near(sum(forces(feet)),mass*9.81);
near(sum(forces(feet,undefined,5)),5*9.81);
near(sum(forces(feet,{phase:.5,duration:1,arc:.2,rise:.4})),0);

for (const contacts of [feet,[1,0,0,1],[0,0,1,0],[1,.3,0,.2],[0,0,0,0]]) {
  for (const [speed,acceleration,turnRate] of [[.51,0,0],[.4,2,0],[.8,-2,1.3],[2,5,-4]]) {
    const loads=reactions(contacts,{speed,acceleration,turnRate});
    const supported=sum(contacts)>0 ? mass : 0;
    const gain=Math.min(1,PAW_GRIP*9.81/Math.hypot(acceleration,speed*turnRate));
    near(sum(loads.map(p=>p.normal)),supported*9.81);
    near(sum(loads.map(p=>p.forward)),supported*gain*acceleration);
    near(sum(loads.map(p=>p.side)),supported*gain*speed*turnRate);
    for(const [i,p] of loads.entries()) {
      if (!contacts[i]) near(p.normal,0);
      assert.ok(Math.hypot(p.forward,p.side)<=p.normal*PAW_GRIP+1e-7);
    }
  }
}
const steady=reactions(feet,{speed:.51,acceleration:0,turnRate:0});
assert.ok(steady[0].forward<0 && steady[2].forward>0);
assert.throws(()=>catStancePulse('walk',0,true,.45),/positive speed/);
assert.throws(()=>catGroundMotor('walk',false,{mass:0}),/positive mass/);
const hind=catStancePulse('walk',1.8*scale,true,.45);
// PMID 25155217, magnitudes of one hindlimb's peak propulsive force and impulse.
near(hind.peak/mass,1.08,.13);
near(hind.impulse/mass,.18,.03);
assert.ok(catStancePulse('walk',1.8*scale,true,.25).impulse<hind.impulse);
console.log('Native worklets and contact forces passed. Hind paw', (hind.peak/mass).toFixed(3),'N/kg,',(hind.impulse/mass).toFixed(3),'N·s/kg');

function checkStraight(path,timing,motor,label) {
  const leg={...timing,path,costs:catPathCosts(path,timing.paces),kind:'walk'};
  for(const hz of [30,60,120,240]) {
    let last=path[0][2], speed=0;
    for(let i=1;i<=Math.ceil(hz*timing.duration)+1;i++) {
      const at=catMotionSample([leg],i/hz).position[2];
      const v=(at-last)*hz;
      assert.ok(v>=-1e-7 && v<=motor.cruise+1e-6);
      const accel=(v-speed)*hz;
      assert.ok(accel<=motor.propel+1e-6 && accel>=-motor.brake-1e-6,label+' at '+hz+' Hz, acceleration '+accel);
      last=at;
      speed=v;
    }
    near(last,path.at(-1)[2]);
    near(speed,0);
  }
}

const path=catPacedPath([[0,0,-1.9],[0,0,1.9]],scale);
for(const [gait,burst] of [['walk',false],['trot',false],['run',false],['run',true]]) {
  const time = conditions=>catWalkTiming(path,scale,gait,undefined,false,burst,conditions);
  const normal=time();
  for(const conditions of [{strength:.7},{mass:5},{grip:.12}]) {
    const timing=time(conditions);
    assert.ok(timing.duration>normal.duration);
    checkStraight(path, timing, catGroundMotor(gait,burst,conditions), gait);
  }
  console.log(burst?'burst':gait,'3.8 m, normal / 70% strength',normal.duration.toFixed(3),time({strength:.7}).duration.toFixed(3),'s');
}

// Changing the route length changes the spacing on either side of the
// launch ramp. Exercise the transition with different grip and strength.
for (const grip of [.12,.24,.45,.65]) for (const strength of [.7,1]) {
  const conditions = {grip,strength};
  const motor = catGroundMotor('run','gallop',conditions);
  for (const metres of [.9,1,1.26,1.85,2.1,2.6,3,4.7,5.25,6.1,7,8.36]) {
    const route = catPacedPath([[0,0,0],[0,0,metres]],scale,true);
    const timing = catWalkTiming(route,scale,'run',()=>true,false,'gallop',conditions);
    checkStraight(route,timing,motor,`sprint ${metres} m, grip ${grip}, strength ${strength}`);
  }
}

// A sprint brakes to rest in one go. Measure over 1/30 s, as on film. The
// force must not fade to a coast and then bite again before the cat stops.
const bend=Array.from({length:61},(_,i)=>[2*(1-Math.cos(i*Math.PI/120)),0,2*Math.sin(i*Math.PI/120)]);
for(const [name,points] of [['2 m',[[0,0,0],[0,0,2]]],['6 m',[[0,0,0],[0,0,6]]],['bend',[[0,0,-3],...bend,[4,0,2]]]]) {
  const route=catPacedPath(points,scale,true), motor=catGroundMotor('run','gallop');
  const leg={kind:'walk',path:route,...catWalkTiming(route,scale,'run',()=>true,false,'gallop')};
  // The end of the launch ramp used to add a short coast between
  // pushes. Measure the actual displacement in successive film frames.
  let prior=0, first=route[0], weakest=Infinity;
  for(let i=1;i<=10;i++) {
    const at=catMotionSample([leg],i/30).position;
    const speed=30*Math.hypot(at[0]-first[0],at[2]-first[2]);
    const acceleration=(speed-prior)*30;
    if(i>=4) weakest=Math.min(weakest,acceleration);
    assert.ok(acceleration<=motor.propel+1e-6,name+' pushes too hard on launch');
    first=at;
    prior=speed;
  }
  assert.ok(weakest>1.9,name+' hesitates after the first push, '+weakest+' m/s²');
  console.log('sprint',name,'minimum acceleration over frames 4–10',weakest.toFixed(2),'m/s²');
  const hz=240, count=Math.floor(.8*hz), speeds=[];
  let last;
  for(let i=0;i<=count;i++) {
    const {position}=catMotionSample([leg],leg.duration-(count-i)/hz);
    if(last) speeds.push(Math.hypot(position[0]-last[0],position[2]-last[2])*hz);
    last=position;
  }
  for(let i=1;i<speeds.length;i++) assert.ok((speeds[i-1]-speeds[i])*hz<=motor.brake+1e-6,name+' brakes too hard');
  const force=speeds.slice(8).map((v,i)=>(speeds[i]-v)*hz/8);
  let fade=0;
  for(let i=0;i<force.length;i++)
    fade=Math.max(fade,Math.min(Math.max(...force.slice(0,i+1)),Math.max(...force.slice(i)))-force[i]);
  assert.ok(fade<.3*motor.brake,name+' stop coasts, force fades by '+fade.toFixed(2)+' m/s²');
  console.log('sprint',name,'stop from',speeds[0].toFixed(2),'m/s, largest fade',fade.toFixed(2),'m/s²');
}
