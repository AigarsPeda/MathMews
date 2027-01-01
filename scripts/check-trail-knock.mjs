/** Run from repo root. Test the same contact samples and transforms used by Filament. */
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { drawCat, idle, load, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';

const { FLOOR_Y, NATIVE_MODEL_CATALOG: catalog } = load('@/utils/native-room-geometry');
const { restoredFall, roomWithFallenProps, trailKnockable, trailKnockPlan, advanceTrailKnock, advanceTrailProp, trailKnockPose, trailBookPose, trailProps } = load('@/utils/native-trail-knock');
const radius = .42;
function item(id, x, y, z, scale, heading = 0, owner) {
  const { min, max } = catalog[id];
  const c = Math.cos(heading), s = Math.sin(heading);
  const a = scale * (min[0] + max[0])/2, b = scale * (min[2] + max[2])/2;
  const w = scale * (max[0] - min[0])/2, d = scale * (max[2] - min[2])/2;
  const rx = w*Math.abs(c) + d*Math.abs(s), rz = w*Math.abs(s) + d*Math.abs(c);
  return { instanceId:id, modelId:id, scale, heading, supportId:owner?.instanceId, solid:true, movable:false,
    position:[x-a*c-b*s,y-scale*min[1],z+a*s-b*c], min:[x-rx,y,z-rz], max:[x+rx,y+scale*(max[1]-min[1]),z+rz] };
}
function pass(plan, y, z, paws = []) {
  const start = advanceTrailKnock(plan, undefined, [-.32,y,z], paws, radius, 1/30);
  return advanceTrailKnock(plan, start, [.08,y,z], paws, radius, 1/30);
}
const shelf = item('shelfWood',0,FLOOR_Y,0,.8);
const top = shelf.max[1]+.002;
const vase = item('japaneseVase',0,top,0,.52,0,shelf);
const plan = trailKnockPlan(vase,[vase,shelf]);
assert.ok(trailKnockable(vase) && !trailKnockable(shelf));
assert.ok(!trailKnockable({...vase,wallAxis:2}) && !trailKnockable({...vase,movable:true}));
assert.ok(!pass(plan,FLOOR_Y,0).fall && !pass(plan,vase.max[1]+.25,0).fall);
const boardY = shelf.position[1] + catalog.shelfWood.supportSurfaces[0].max[1] * shelf.scale + .002;
const low = item('booksPile',0,boardY,0,.24,0,shelf);
const lowPlan = trailKnockPlan(low,[low,shelf]);
assert.ok(!pass(lowPlan,FLOOR_Y,0).fall,'No contact through a low board');
assert.ok(pass(lowPlan,boardY,0).fall.exit.z > .99,'Slide out of the open face');
assert.ok(!pass(plan,top,plan.halfX+.39*radius).fall);
assert.ok(pass(plan,top,plan.halfX+.37*radius).fall);
assert.ok(pass(plan,top,.7,[[0,top+.05,.1]]).fall);
assert.ok(!pass(plan,top,.7,[[0,top-.3,.1]]).fall);
const still = {cat:[0,top,0],paws:[]};
assert.ok(!advanceTrailKnock(plan,still,still.cat,[],radius,1/30).fall);
assert.ok(!advanceTrailKnock(plan,still,[1,top,0],[],radius,1/30).fall);
// All eight animated colliders can independently strike or clear the vase.
// A root footprint alone must never trigger the fall in this mode.
for(let index=0;index<8;index++) {
  const sensors=Array.from({length:8},()=>[0,top+.05,.9]);
  const prior={cat:[-.08,top,0],paws:sensors};
  const next=[.08,top,0];
  assert.ok(!advanceTrailKnock(plan,prior,next,sensors,radius,1/60).fall);
  const contact=sensors.map((p,i)=>i===index?[0,top+.05,.11]:p);
  const expected=advanceTrailKnock(plan,prior,next,contact,radius,1/60);
  assert.ok(expected.fall);
  const frames = {};
  const ready = advanceTrailProp(plan,undefined,frames,1,{value:prior.cat},{value:sensors},radius,1/60);
  assert.deepEqual(advanceTrailProp(plan,ready,frames,2,{value:next},{value:contact},radius,1/60),expected);
}

// Babel captures worklet helpers at declaration time. Run the entire
// serialized chain to catch missing helpers hidden by TS function hoisting.
const require = createRequire(import.meta.url);
const { code } = transformFileSync('utils/native-trail-knock.ts', { caller: { name: 'metro', platform: 'ios' } });
const compiled = {};
vm.runInNewContext(code, { exports: compiled, global: { Error },
  require: id => id.startsWith('@/') ? load(id) : require(id) });
function revive(fn) {
  const closure = {};
  for (const [key, value] of Object.entries(fn.__closure ?? {})) {
    assert.notEqual(value, undefined, key);
    closure[key] = typeof value === 'function' ? revive(value) : value;
  }
  return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: closure });
}
const nativeStep = revive(compiled.advanceTrailProp);

// Missing placement metadata must not crash either the marker planner
// or the native worklet. Only a supported lamp with a clear exit can fall.
const lamp = item('lampTableCeramic',0,top,0,.52,.67,shelf);
const meta = catalog.lampTableCeramic, hull = meta.placementHull;
let light;
try {
  delete meta.placementHull;
  light = trailProps([shelf,lamp]).get(lamp.instanceId);
  assert.ok(light?.exits.every(e => Number.isFinite(e.side) && Math.abs(e.side-light.halfX)<1e-6));
} finally {
  meta.placementHull = hull;
}
assert.ok(!trailProps([lamp]).size && !trailKnockable({...lamp,supportId:undefined}));
assert.ok(!trailProps([shelf,lamp,{...shelf,instanceId:'blocked'}]).has(lamp.instanceId));
function sweepLamp(height,offset,rig=true) {
  const frames = {};
  const sample = (state,t,x) => {
    const joints = rig ? Array.from({length:8},(_,i) => i===0 ? [x,top+height,offset] : [x,top,.9]) : [];
    return nativeStep(light,state,frames,t,{value:[x,top,0]},{value:joints},radius,1/60);
  };
  return sample(sample(undefined,0,-.34),1,.34);
}
assert.ok(!sweepLamp(.08,.2,false)?.fall,'No root-only trigger on an unready actor');
assert.ok(!sweepLamp(.08,.2)?.fall,'Pass under the wide shade and beside the foot');
assert.ok(!sweepLamp(.415,.20)?.fall,'Pass beside the narrow upper shade');
assert.ok(sweepLamp(.25,.2)?.fall,'The same sweep at the woven rim must hit');
assert.ok(sweepLamp(.08,.15)?.fall,'Swept contact with the ceramic base');

// Both ends of the moving paw miss the vase. Only the segment intersects.
const samples = x => Array.from({length:8},()=>[x,top+.05,0]);
const frames = {};
const stepProp = (p,state,t,x,dt=1/60) =>
  nativeStep(p,state,frames,t,{value:[x,top,0]},{value:samples(x)},radius,dt);
const ready = stepProp(plan,undefined,0,-.4);
assert.equal(stepProp(plan,ready,1,2,0),ready,'pause preserves the last contact sample');
const hit = stepProp(plan,ready,2,.4);
assert.ok(hit.fall && hit.fall.time===0,'swept contact');
assert.equal(stepProp(plan,undefined,2,.4),null,'a new run cannot inherit the last crossing');
const shared = frames.value;
// Any narrow-phase test here would read the old contacts. Only bounds
// should be needed even when more props join the same Filament callback.
shared.previous = new Proxy(shared.previous,{ get() { assert.fail('distant prop read contact data'); } });
for (const [x,y,z] of [[5,0,0],[-5,0,0],[0,5,0],[0,-5,0],[0,0,5],[0,0,-5]]) {
  const remote = {...plan,center:[x,top+y,z]};
  assert.equal(stepProp(remote,ready,2,.4),null);
  assert.equal(frames.value,shared,'all props reuse the same sweep');
}
let falling = hit;
for (let t=3;t<180 && !falling.fall.settled;t++) falling=stepProp(plan,falling,t,20);
assert.ok(falling.fall.settled,'falls continue outside the sweep');

// Simulate the indexed-only arrays supplied by the native worklet bridge.
const tidy = revive(compiled.cleanupTrailProp);
const key = 'livingRoom:japaneseVase:japaneseVase';
const other = {id:'office:cup:japaneseCup'};
let jobs = [other], writes = 0;
const queue = {
  get value() { return { ...jobs, length: jobs.length }; },
  set value(next) { jobs = next; writes++; },
};
const floor = tidy(key, plan, falling, queue);
assert.equal(jobs.length, 2);
assert.deepEqual([...jobs[1].from], [...trailKnockPose(plan, falling.fall).position]);
{
  const { createDefaultGameSave, parseGameSaveFromValue } = createGameLoader()('@/utils/game-storage');
  const save = createDefaultGameSave();
  const record = { id:key, from:[...jobs[1].from], dx:floor.fall.exit.x, dz:floor.fall.exit.z };
  save.pet.fallenProps = [null, { ...record, from:[0,0] }, record, record, { ...record, id:'bad', from:[Infinity,1,1] }];
  const loaded = parseGameSaveFromValue(JSON.stringify(save)).save.pet.fallenProps;
  assert.equal(loaded.length, 1);
  const { withSavedFalls } = load('@/utils/native-trail-knock');
  const remote = { ...vase, instanceId: 'livingRoom:japaneseVase', apartmentTarget: { room: 'livingRoom', id: vase.instanceId } };
  const blocked = new Map();
  const retained = withSavedFalls(blocked, [shelf, remote], loaded);
  assert.equal(blocked.size, 0, 'A saved fall never opens a blocked exit for the cat');
  assert.deepEqual([...restoredFall(retained.get(remote.instanceId), loaded[0]).fall.held], record.from);
  assert.equal(withSavedFalls(blocked, [shelf], loaded), blocked, 'Do not recreate a removed item');
  const resumed = restoredFall({ ...plan, exits:[...plan.exits].reverse() }, loaded[0]);
  assert.deepEqual([...resumed.fall.held], record.from);
  assert.equal(resumed.fall.exit, floor.fall.exit);
  const fresh = { value:[] };
  tidy(key, plan, resumed, fresh);
  assert.deepEqual([...fresh.value[0].from], record.from, 'Rebuild the pickup from the save');
}
for (let frame=0; frame<3600; frame++) assert.equal(tidy(key, plan, floor, queue), floor);
assert.equal(writes, 1, 'No timeout, duplicate job or per-frame write for a resting object');
const vaseWorld = {objects:[shelf,vase]};
const navigation = () => roomWithFallenProps(vaseWorld,'livingRoom',[0,0,0],queue.value);
assert.equal(navigation().objects[1].min[1], FLOOR_Y);
assert.equal(navigation(),roomWithFallenProps(vaseWorld,'livingRoom',[0,0,0],JSON.parse(JSON.stringify(queue.value))));
assert.equal(vase.supportId, shelf.instanceId);
jobs[1] = {...jobs[1], position:[1,1.2,2], lift:1, turn:0};
const carried = tidy(key, plan, floor, queue);
assert.equal(navigation().objects.length, 1, 'Carried vase clears both endpoints');
assert.equal(trailKnockPose(plan, carried.fall).angle, 0);
jobs[1].turn = .8;
assert.equal(tidy(key, plan, carried, queue).fall.turn, .8);
jobs[1].done = true;
assert.equal(navigation(), vaseWorld);
assert.equal(tidy(key, plan, carried, queue), undefined);
assert.equal(jobs.length, 1);
assert.equal(jobs[0], other);
console.log('Verified fallen, carried and returned props with another room waiting.');

// Rotate a rectangular footprint so its corner extends beyond both local
// half-widths. A partial rig still sweeps the root with its full reach.
const rotated = item('booksPile',0,FLOOR_Y,0,.42,Math.PI/4);
const corner = trailKnockPlan(rotated,[rotated]);
const edge = rotated.max[0]+.37*radius;
const z = (corner.halfZ-corner.halfX)*Math.SQRT1_2;
const root = [edge,FLOOR_Y,z], before = [edge+.12,FLOOR_Y,z];
const rootFrames = {};
const initial = advanceTrailProp(corner,undefined,rootFrames,0,{value:before},{value:[]},radius,1/60);
const clipped = advanceTrailProp(corner,initial,rootFrames,1,{value:root},{value:[]},radius,1/60);
assert.ok(clipped?.fall);
assert.deepEqual(clipped,advanceTrailKnock(corner,{cat:before,paws:[]},root,[],radius,1/60));

const blocker = item('shelfWood',0,FLOOR_Y,.8,1);
blocker.instanceId = 'neighbour';
const clear = pass(trailKnockPlan(vase,[vase,shelf,blocker]),top,0);
assert.ok(clear.fall.exit.z * clear.fall.exit.distance + Math.hypot(plan.halfX,plan.halfY) < blocker.min[2],
  'Use an unblocked face of the shelf');

// Find the COM crossing from the rendered position and the actual board,
// independently of the solver's timing or rotating clearance radius.
function checkRim(owner, prop, p) {
  const c = Math.cos(owner.heading), s = Math.sin(owner.heading);
  const bounds = catalog[owner.modelId];
  const overhang = ([x,,z]) => {
    const dx = x-owner.position[0], dz = z-owner.position[2];
    const u = dx*c-dz*s, v = dx*s+dz*c;
    return Math.max(u-bounds.max[0]*owner.scale, bounds.min[0]*owner.scale-u,
      v-bounds.max[2]*owner.scale, bounds.min[2]*owner.scale-v);
  };
  for (const exit of p.exits.filter(e=>e.cost<10)) {
    const {fall} = pass({...p,exits:[exit]},prop.min[1],0);
    const pose = time => trailKnockPose(p,{...fall,time});
    let lo = 0, hi = fall.slide;
    for (let i=0;i<35;i++) {
      const mid = (lo+hi)/2;
      if (overhang(pose(mid).position)<0) lo=mid;
      else hi=mid;
    }
    const before = pose(lo);
    assert.ok(Math.abs(before.angle)<1e-7 && Math.abs(before.position[1]-p.center[1])<1e-7,
      'The flat base stays supported until the centre reaches the rim');
    const early = pose(hi+1/30);
    assert.ok(early.angle>.04 && early.position[1]<p.center[1]-.0003,
      prop.modelId+' begins turning and descending within one frame of crossing');
    let prior = before;
    for (let i=1;i<=100;i++) {
      const next = pose(hi+(fall.slide-hi)*i/100);
      assert.ok(next.angle>prior.angle && next.position[1]<prior.position[1], 'Progressive tipping');
      // Project the board corner on the prop's rotated vertical axis.
      const gap = (next.position[1]-prop.min[1])*Math.cos(next.angle)
        + overhang(next.position)*Math.sin(next.angle) - p.halfY;
      assert.ok(gap>=-1e-7, 'Trailing base clears the shelf corner');
      prior=next;
    }
    const dt=1e-6;
    for (const key of [p=>p.position[1],p=>p.angle]) {
      const delta = key(pose(fall.slide-dt))+key(pose(fall.slide+dt))-2*key(pose(fall.slide));
      assert.ok(Math.abs(delta/dt)<.001,'Release preserves vertical and angular velocity');
    }
  }
}
for (const [id,size,table,scale] of [['booksPile',.309,'shelfWood',.513],
  ['japaneseVase',.43,'livingLowTable',.86], ['japaneseVase',.52,'shelfWood',.8]]) {
  const owner = item(table,0,FLOOR_Y,0,scale,.58);
  const prop = item(id,0,owner.max[1]+.002,0,size,.17,owner);
  checkRim(owner,prop,trailKnockPlan(prop,[prop,owner]));
}
checkRim(shelf,low,lowPlan);

// Check the actual lower corners of the fanned books, including the lowest
// board, where the spreading spines can reach the floor before the root.
const lowFall = pass(lowPlan,boardY,0).fall;
for (let frame=0;frame<=320;frame++) {
  const fall = {...lowFall,time:lowFall.slide+lowFall.flight*frame/200};
  const { position, angle } = trailKnockPose(lowPlan,fall);
  for (let i=0;i<4;i++) {
    const {offset,spin,tilt} = trailBookPose(fall,i);
    const yaw = spin+.08*i;
    for (const x of [-.5,.5]) for (const z of [-.34,.34]) for (const y of [-.09,.09]) {
      const depth = z*Math.cos(yaw)-x*Math.sin(yaw);
      const h = offset[1]+(i-1.5)*.17 + y*Math.cos(tilt)-depth*Math.sin(tilt);
      const d = offset[2]+depth*Math.cos(tilt)+y*Math.sin(tilt);
      assert.ok(position[1]+low.scale*(h*Math.cos(angle)-d*Math.sin(angle))>=FLOOR_Y-1e-6);
      assert.ok(position[2]+low.scale*(d*Math.cos(angle)+h*Math.sin(angle))>=shelf.max[2]-1e-6);
    }
  }
}

let count = 0, clearance = Infinity, peak = 0;
for (const id of ['booksPile','booksNotebooks','japaneseVase','japaneseCup','kitchenLoftJar','officePencilHolder']) {
  for (const furniture of ['shelfWood','livingLowTable',undefined]) for (const scale of [.19,.42,.65]) {
    const owner = furniture && item(furniture,0,FLOOR_Y,0,.85,.58);
    const y = owner ? owner.max[1]+.002 : FLOOR_Y;
    const prop = item(id,0,y,0,scale,.17,owner);
    const p = trailKnockPlan(prop,owner ? [prop,owner] : [prop]);
    let reference;
    const samples = [];
    for (const fps of [30,60,120]) {
      let state = pass(p,y,0);
      assert.ok(state.fall);
      const {slide,flight,exit} = state.fall;
      assert.equal(advanceTrailKnock(p,state,still.cat,[],radius,0),state,'pause');
      if (owner) {
        const distance = time => {
          const [x,,z] = trailKnockPose(p,{...state.fall,time}).position;
          return x*exit.x + z*exit.z;
        };
        const dt = 1e-5;
        const speed = t => (distance(t+dt)-distance(t))/dt;
        for (const boundary of [slide,slide+flight,slide+1.6*flight]) {
          assert.ok(Math.abs(speed(boundary-dt)-speed(boundary))<.001,'Continuous horizontal speed');
        }
        assert.ok(speed(0)>speed(slide) && speed(0)<2.5,'Bounded initial push');
      }
      for (let frame=0;frame<fps*3 && !state.fall.settled;frame++) {
        state = advanceTrailKnock(p,state,still.cat,[],radius,1/fps);
        const pose = trailKnockPose(p,state.fall);
        assert.ok(pose.position.every(Number.isFinite));
        // Compare poses at common elapsed times, including the edge and rebounds.
        if ((frame+1)%(fps/30)===0) {
          const index = (frame+1)/(fps/30)-1;
          const values = [...pose.position,pose.angle];
          if (fps===30) samples.push(values);
          else assert.ok(values.every((v,i)=>Math.abs(v-samples[index][i])<1e-8), 'Same motion at every FPS');
        }
        if (owner && state.fall.time >= slide) {
          const [x,,z] = pose.position, c = Math.cos(owner.heading), s = Math.sin(owner.heading);
          const d = Math.max(Math.abs(x*c-z*s)-catalog[furniture].max[0]*owner.scale,
            Math.abs(x*s+z*c)-catalog[furniture].max[2]*owner.scale);
          const r = Math.hypot(p.halfY,p.halfX,p.round ? 0 : p.halfZ);
          clearance = Math.min(clearance,d-r);
          assert.ok(d >= r - 1e-6,'Clear all lower shelves before descending');
        }
      }
      const end = trailKnockPose(p,state.fall);
      assert.ok(state.fall.settled && Math.abs(end.angle-(exit.books ? Math.PI : Math.PI/2))<1e-7);
      assert.ok(Math.abs(end.position[1]-(exit.books ? p.halfY : exit.side)-FLOOR_Y)<1e-6,'Rest on the floor');
      assert.equal(advanceTrailKnock(p,state,[0,y,0],[],radius,1/fps),state,'Remain fallen');
      if (owner && id==='booksPile') {
        assert.equal(exit.books?.length,4);
        for (let i=0;i<4;i++) {
          const stacked = trailBookPose({...state.fall, lift:1}, i);
          assert.ok(stacked.spin === 0 && stacked.offset.every(n => n === 0), 'Books collected for carrying');
          const start = trailBookPose({...state.fall,time:slide},i);
          assert.ok(start.spin===0 && start.offset.every(v=>v===0),'Books move together on the shelf');
          const {offset,spin} = trailBookPose(state.fall,i);
          const airborne = trailBookPose({...state.fall,time:slide+flight*.6},i);
          assert.ok(Math.abs(airborne.tilt)>.06);
          if (i) {
            const previous = trailBookPose({...state.fall,time:slide+flight*.6},i-1);
            assert.ok(airborne.tilt-previous.tilt>.13 && airborne.offset[1]-previous.offset[1]>.17);
          }
          assert.ok(Math.abs(airborne.spin)>.12 && Math.abs(airborne.spin)<Math.abs(spin));
          const bounce = trailBookPose({...state.fall,time:slide+flight*1.22},i);
          if (i<3) assert.ok(bounce.offset[1]<offset[1]-.03);
          assert.deepEqual(offset,exit.books[i]);
          if (i) {
            const prior = exit.books[i-1];
            assert.ok(.17+offset[1]-prior[1]>=.18-1e-6,'No overlapping spines at rest');
            assert.ok(Math.hypot(offset[0]-prior[0],offset[2]-prior[2])>.25,'Exposed covers');
          }
        }
      }
      if (reference) assert.deepEqual(end,reference);
      reference = end;
      const at = t => trailKnockPose(p,{...state.fall,time:slide+flight*t}).position[1];
      assert.ok(at(1.22)>at(1) && at(1.22)>at(1.52) && at(1.52)>at(1));
      if (owner) {
        // On short drops an individual cover can already be on the ground at mid-flight.
        const mid = exit.books && p.drop<scale ? .15 : .4;
        const g = (2*at(mid)-at(mid-.1)-at(mid+.1))/(.1*flight)**2;
        assert.ok(Math.abs(g-9.81)<1e-5,'Ballistic descent');
        peak = Math.max(peak,at(1.22)-at(1));
      }
      count++;
    }
  }
}

// Feed actual world transforms from the shipped cat through the same contact test.
openSkin('orange');
resetCatActor();
const world = { width:390, height:420, catScale:radius/1.04, radius, home:[-1,FLOOR_Y,0], objects:[] };
const positionValue = { value:world.home }, pawPositions = { value:[] }, trailContacts = { value:[] };
const props = { active:true, world, positionValue, pawPositions, trailContacts };
render({...props,playback:idle});
drawCat(0);
render({...props,playback:walking,activityKey:'trail',travel:{path:[world.home,[1,FLOOR_Y,0]],distance:2,duration:1.9,jump:false}});
const books = item('booksPile',0,FLOOR_Y,0,.24);
const route = trailKnockPlan(books,[books]);
let state, reference, tracked;
const actorFrames = {};
for (let frame=0;frame<150;frame++) {
  drawCat(1/60);
  if (!state?.fall) state = advanceTrailKnock(route,state,positionValue.value,pawPositions.value,radius,1/60);
  assert.equal(trailContacts.value.length,8);
  reference = advanceTrailKnock(route,reference,positionValue.value,trailContacts.value,radius,1/60);
  tracked = advanceTrailProp(route,tracked,actorFrames,frame,positionValue,trailContacts,radius,1/60);
  assert.deepEqual(tracked?.fall,reference.fall,'same GLB contact, exit and fall timing on frame '+frame);
}
assert.ok(tracked?.fall?.settled);
assert.ok(state.fall && pawPositions.value.length === 2);
console.log(`Trail knock: ${count} throws, minimum shelf clearance ${clearance.toFixed(5)}, peak rebound ${peak.toFixed(3)}, GLB cat contact x=${state.cat[0].toFixed(3)}`);
