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

// A worklet captures its local helpers when declared. TypeScript hoists
// later functions, but a nested call can still be undefined in Filament.
function checkCaptures(fn, path, seen = new Set()) {
  if (!fn?.__closure || seen.has(fn)) return;
  seen.add(fn);
  for (const [name, value] of Object.entries(fn.__closure)) {
    assert.notEqual(value, undefined, path + '.' + name);
    checkCaptures(value, path + '.' + name, seen);
  }
}

function nativeFunction(file, key) {
  const {code} = transformFileSync('utils/'+file+'.ts', {caller:{name:'metro',platform:'ios'}});
  const exports = {};
  vm.runInNewContext(code,{exports,global:{Error},require:id=>id.startsWith('@/') ? load(id) : require(id)});
  const fn=exports[key];
  checkCaptures(fn, key);
  // Default arguments run before the compiler restores this.__closure.
  // Leave module globals unavailable as on the separate drawing thread.
  const native=vm.runInNewContext('('+fn.__initData.code+')');
  return native.bind({__closure:fn.__closure});
}
nativeFunction('household-motion', 'advanceTrailScene');
{
  const departure = nativeFunction('native-cat-traffic','departureArc');
  const legs = [{kind:'walk',duration:2,path:[[0,0,0],[0,0,-2]]}];
  // Reverse from facing +Z through +X. The wall is parallel to the
  // outbound path and must constrain the entire arc, not just its end.
  const turn = wall => departure(legs, {
    x:0,z:-2,step:.05,width:12,blocked:('0'.repeat(wall)+'1'.repeat(12-wall)).repeat(45),
  },undefined,0,Math.PI,.28);
  assert.ok(turn(12).x>.39,'short push on open floor');
  assert.ok(turn(7).x<.32,'wide push through a wall');
  assert.equal(turn(4),undefined,'no room to step sideways');
}
const forces=nativeFunction('cat-muscle-dynamics','supportForces');
const reactions=nativeFunction('cat-ground-motor','catGroundReactions');
const push = nativeFunction('native-cat-skid','skidPush');
const dust = nativeFunction('native-cat-skid','skidDustPose');
{
  const visibility = nativeFunction('native-cat-skid','skidDustVisibility');
  const pitch = nativeFunction('native-room-camera','roomPitch');
  for (const lift of [0,.5,1,1.13]) {
    const sin = Math.sin(pitch(lift)), cos = Math.cos(pitch(lift));
    const d = .32 * cos * Math.SQRT1_2;
    near(visibility(d,.32*sin,d,.23,sin,cos),.1);
    near(visibility(-d,-.32*sin,-d,.23,sin,cos),1);
    near(visibility(.6,0,-.6,.23,sin,cos),1);
  }
}
// The first braking wrist can be the sole support while all three
// other paws recover. Exercise the actual Metro closure on that frame.
{
  const stop = nativeFunction('native-cat-stop','stepCatStop');
  const pad=[0,0,0];
  const paws=[0,1,2,3].map(i=>({pad,from:pad,pace:pad,since:.9,lands:.75,
    height:.02,rise:.01,to:i ? pad : undefined}));
  const pose=stop(paws,.8,scale,()=>({position:[0,0,1],sin:0,cos:1}));
  assert.equal(pose[0],pad);
  assert.ok(pose.slice(1).every(p=>p[1]>0));

  // Only the left wrist needs to step. The hind pair reaches the end
  // of its support before, during or after the allowed swing interval.
  for (const [support, swing] of [[.055,.092],[.115,.12],[.2,.15]]) {
    const feet = [-1,1,-1,1].map((side,i) => {
      const pad = [side*.18*scale,0,i===0 ? 0 : i===1 ? .4*scale : -.9*scale+support];
      return { pad,from:pad,pace:[0,0,0],since:.9,lands:.9,height:0,rise:0 };
    });
    const probes = new Set();
    stop(feet,.8,scale,t => {
      probes.add(t);
      return {position:[0,0,.8-t],sin:0,cos:1};
    });
    near(.8-feet[0].lands,swing);
    assert.ok(probes.size<=11,'unnecessary braking samples');
  }

  // At a wall, finish the slide across the heading even when the last
  // frame lands exactly on the flag. Neither hind paw may cross over.
  for (const sign of [-1,1]) {
    const wall = t => ({position:[0,0,-t*scale],sin:sign,cos:0});
    const feet = [-1,1,-1,1].map((side,i)=>{
      const pad = [sign*(i<2 ? .4 : -.43)*scale,0,(-sign*.215*side-.12)*scale];
      return { pad,from:pad,pace:[0,0,0],since:.21,lands:.21,height:0,rise:0,lastPosition:wall(.12).position };
    });
    for (const t of [.09,.06,.03,0]) {
      const pads = stop(feet,t,scale,left => {
        assert.ok(left<=t,'resampled the previous support');
        return wall(left);
      },true);
      for (const i of [2,3]) near(pads[i][2],((i===2?1:-1)*sign*.215-t)*scale);
    }
  }
}
const dustWalls = nativeFunction('cat-trail/dust-clearance','dustWalls');
const containDust = nativeFunction('cat-trail/dust-clearance','containDust');
const walls = [-.23,-4,0,4,1.216, -4,-.23,4,0,1.216];
const { APARTMENT_DUST_WALLS, APARTMENT_ORIGIN } = load('@/utils/apartment-world');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const anchor = PLAN_ROOMS.find(room=>room.id===APARTMENT_ORIGIN);
// Exterior cutaway at the second loop of the apartment figure eight.
assert.ok(dustWalls(8.05-anchor.x,4.4-anchor.z,APARTMENT_DUST_WALLS).length>=6);
for (const wake of [false,true]) {
  const hit = {x:.15,y:.08,z:.18,dx:-.7,dz:-.7,forwardX:-1,forwardZ:0,power:1};
  const planes = dustWalls(hit.x,hit.z,walls), stretch = wake ? 1.48 : 1.14;
  assert.equal(planes.length,6);
  for (let frame=1;frame<54;frame++) {
    const pose = dust(hit,frame/120,3,wake);
    const open = {...pose};
    containDust(dustWalls(2,2,walls),hit,open,stretch);
    assert.deepEqual(open,{...pose});
    containDust(planes,hit,pose,stretch);
    assert.ok(pose.radius*stretch <= Math.min(pose.x,pose.z)+1e-6);
    assert.ok(pose.radius>.05 && pose.radius<=open.radius);
  }
}
for (const fps of [24,30,60,120]) {
  let spent = 0;
  for (let i=0;i<fps;i++) spent+=push({grip:.4,yaw:-.2},1/fps,spent);
  near(spent,.07);
  spent=0;
  for (let i=0;i<fps;i++) spent+=push({grip:.9,yaw:.4},1/fps,spent,true);
  near(spent,.19);
  near(push({grip:.8,yaw:.25},1/fps,0),0);
  near(push({grip:.4,yaw:.01},1/fps,0),0);
}
for (const index of [0,1,2,3,4,5,6,7]) {
  const hit = { x: 2, y: .1, z: 3, dx: 1, dz: 0, power: .9, forwardX: 0, forwardZ: 1 };
  near(dust(hit,0,index).opacity,0);
  const first=dust(hit,.06,index), last=dust(hit,.22,index);
  assert.ok(last.x>first.x && last.y>first.y && last.radius>first.radius);
  assert.ok(last.opacity>first.opacity && first.opacity>0);
  near(dust(hit,.04,index).opacity,0);
  for (const wake of [true,false]) {
    assert.ok(dust(hit,.08,index,wake).opacity < .10,'cloud hides the paw at push-off');
    assert.ok(dust(hit,.22,index,wake).y-hit.y < .11,'plume rises above the lower leg');
    assert.ok(dust(hit,.18,index,wake).opacity > .35,'cloud never builds after the release');
  }
  assert.ok(dust(hit,.15,index,true).z>hit.z+.15);
  assert.ok(dust(hit,.12,index,true).z>hit.z+.22,'fine dust fell behind the first push');
  assert.ok(dust(hit,.4,index,true).z<hit.z+.39,'wake followed the cat beyond the contact');
  assert.ok(dust(hit,.39,index).opacity>0);
  assert.equal(dust(hit,.46,index,true),undefined);
  assert.equal(dust(hit,.60,index),undefined);
}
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

// The clearance callback tests spare shoulder space, not whether the
// centreline is traversable. Neither jamb should trigger a walking step.
{
  const route=catPacedPath([[0,0,-3],[0,0,3]],scale,true);
  const gap = p => Math.abs(p[2]) > 1;
  for (const grip of [.12,.65]) {
    const motor=catGroundMotor('run','gallop',{grip});
    const open=catWalkTiming(route,scale,'run',()=>true,false,'gallop',{grip});
    for (const roomy of [gap,()=>false]) {
      const timing=catWalkTiming(route,scale,'run',roomy,false,'gallop',{grip});
      checkStraight(route,timing,motor,'narrow sprint');
      near(timing.duration,open.duration);
      assert.equal(timing.cutWindows,undefined);
      const leg={kind:'walk',path:route,...timing,trailLength:6};
      const mid=timing.duration/2, step=1/120;
      const at=t=>catMotionSample([leg],t);
      const speed=(at(mid+step).position[2]-at(mid).position[2])/step;
      if (grip===.65) near(speed,motor.cruise,1e-4);
      near(at(mid).bank,0);
    }
  }
}

// A sprint brakes to rest in one go. Measure over 1/30 s, as on film. The
// force must not fade to a coast and then bite again before the cat stops.
const bend=Array.from({length:61},(_,i)=>[2*(1-Math.cos(i*Math.PI/120)),0,2*Math.sin(i*Math.PI/120)]);
// The planner retimes a leg in place when a landing becomes a running
// start. Do not retain the old slide permission on the shortened path.
{
  const path=catPacedPath([[0,0,-3],...bend,[4,0,2]],scale,true);
  const leg=catWalkTiming(path,scale,'run',()=>true,false,'gallop');
  assert.deepEqual(Array.from(leg.cutWindows[0]),[0,1]);
  Object.assign(leg,catWalkTiming(path.slice(1),scale,'run',()=>true,false,'gallop',undefined,1,1.8));
  assert.ok(leg.initialRate>0 && !leg.cutWindows);
}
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
