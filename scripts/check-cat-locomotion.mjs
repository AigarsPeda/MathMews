/** Exercise the shipped planner and motion sampler, including multi-surface routes. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
const cache = new Map();
function load(id) {
  if (/\.(png|webp|glb|mp4)$/.test(id)) return id;
  const file = path.resolve(id.startsWith('@/') ? id.slice(2) : id);
  const resolved = fs.existsSync(file) ? file : ['.ts','.json'].map(ext => file + ext).find(fs.existsSync);
  assert.ok(resolved,id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} }; cache.set(resolved,module);
  if (resolved.endsWith('.json')) module.exports = JSON.parse(fs.readFileSync(resolved,'utf8'));
  else vm.runInNewContext(ts.transpileModule(fs.readFileSync(resolved,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,
    { module,exports:module.exports,require:load,Math,Date,Set,Map });
  return module.exports;
}
const w=load('@/utils/native-room-world'), motion=load('@/utils/native-cat-locomotion'), traversal=load('@/utils/native-cat-traversal');
const floor=w.FLOOR_Y;
const {catJumpBody}=load('@/utils/native-cat-jump');

// The support path must stop exactly at the contacts. The shoulders and
// pelvis still carry momentum through both of those instants.
for (const [rise, arc, length, ballistic=true] of [[2.14,.77,3.15],[-2.14,1.15,3.15],[0,.35,1],[-3,1.4,4],[2,3.87,3.06,false],[-2,3.87,3.06,false]]) {
  const from = [0,0,0], to = [0,rise,length];
  const duration = motion.catJumpDuration(from,to,arc,1);
  if (length === 3.15) {
    // At room scale, the two sofa arcs correspond to 22 and 33 cm
    // above their chord. The higher one takes 1.035 s including contacts.
    const expected = 2 * Math.sqrt(8 * arc * .28548 / 9.81);
    assert.ok(Math.abs(duration - expected) < .001, 'Sofa flight time follows its height');
  }
  const start = motion.CAT_JUMP_TAKEOFF, end = motion.CAT_JUMP_TOUCHDOWN;
  const torso = phase => {
    const root = motion.catJumpPoint(from,to,(phase-start)/(end-start),arc,ballistic);
    const pose = catJumpBody(phase,from,to,1,ballistic ? arc : undefined);
    const carry = ballistic ? 0 : motion.catLiftFirstCarry(phase,arc,1);
    return [root[1] + pose.lift + carry, root[2] + pose.forward];
  };
  for (const phase of [start,end]) {
    const dt = 1e-5, a = torso(phase-dt), b = torso(phase), c = torso(phase+dt);
    for (let k=0;k<2;k++) {
      const before = (b[k]-a[k])/dt, after = (c[k]-b[k])/dt;
      assert.ok(Math.abs(after-before)<.02, 'No torso velocity discontinuity at a change of support');
    }
  }
}

// Tall climbs must finish with a visible descent. The airborne pose follows
// the shifted apex without advancing contact or changing the root's path.
for (const scale of [.3, .8]) for (const height of [1, 2, 3]) {
  const rise = scale * height, arc = motion.catClimbArc(rise, scale);
  const apex = .5 + rise / (8 * arc);
  const top = motion.catJumpPoint([0,0,0], [0,rise,scale], apex, arc, true);
  assert.ok(Math.abs((top[1] - rise) / scale - .07) < 1e-6);
  const mid = (motion.CAT_JUMP_TAKEOFF + motion.CAT_JUMP_TOUCHDOWN) / 2;
  for (const delta of [rise, 0, -rise]) {
    let previous = -1;
    for (let frame = 0; frame <= 240; frame++) {
      const phase = frame / 240, pose = motion.catJumpPosePhase(phase, delta, arc);
      assert.ok(pose > previous, 'The jump pose never reverses or stalls');
      if (phase <= motion.CAT_JUMP_TAKEOFF || phase >= motion.CAT_JUMP_TOUCHDOWN || delta === 0)
        assert.equal(pose, phase, 'Both supported windows retain their original timing');
      previous = pose;
    }
    const atMid = motion.catJumpPosePhase(mid, delta, arc);
    assert.ok(delta > 0 ? atMid < mid : delta < 0 ? atMid > mid : atMid === mid);
  }
}

// Probe the actual room size and sample the same trajectory as Filament.
{
  const { roomCatSize } = load('@/constants/room-scale');
  const scale = w.buildNativeRoomWorld({ width: 361, height: 394, petSize: roomCatSize(361),
    sizeScale: 1.15, decorations: [], toys: [] }).catScale;
  for (const [span, rise] of [[1.5, 0], [3.5, 0], [2, .8], [2, -.8]]) {
    const from = [0, floor, 0], to = [0, floor + rise * scale, span * scale];
    const arcHeight = motion.catFlightArc(from, to, .24 * scale, scale);
    const duration = motion.catJumpDuration(from, to, arcHeight, scale);
    const leg = { kind: 'hop', path: [from, to], arcHeight, duration, ballistic: true };
    const flight = duration * (motion.CAT_JUMP_TOUCHDOWN - motion.CAT_JUMP_TAKEOFF);
    const dt = flight / 20;
    const points = Array.from({length: 21}, (_, i) =>
      motion.catMotionSample([leg], duration * motion.CAT_JUMP_TAKEOFF + dt * i).position);
    for (let i = 1; i < 20; i++) {
      const [a, b, c] = points.slice(i-1, i+2);
      assert.ok(Math.abs((c[2] - b[2]) / dt - to[2] / flight) < 1e-6, 'No mid-air braking');
      assert.ok(Math.abs((2*b[1] - a[1] - c[1]) / (dt*dt) - 9.81) < .01, 'Earth gravity');
    }
  }
}

const reversal = [[0, floor, 0], [0, floor, -1.6]];
const detour = motion.steerCatPath(reversal, reversal[0], 0, .4, (a, b) => a[0] <= .001 && b[0] <= .001, true);
assert.ok(detour?.some(p => p[0] < -.1), 'Use the open side when the other side is blocked');
assert.equal(motion.steerCatPath(reversal, reversal[0], 0, .4, () => false, true), undefined, 'Do not turn through furniture');

const world={width:390,height:420,catScale:.45,radius:.30,home:[-1.4,floor,0],objects:[]};
const barrier={instanceId:'books',modelId:'booksPile',scale:1,heading:0,position:[0,floor,0],solid:true,movable:false,
  min:[-.12,floor,-2.5],max:[.12,floor+.20,2.5]};
const blocked={...world,objects:[barrier]}, target=[1.4,floor,0];
assert.equal(w.findRoomPath(world.home,target,blocked).length,1,'The floor-only route is blocked');
const route=w.findCatRoomRoute(world.home,target,blocked);
assert.ok(route.legs?.some(leg=>leg.kind==='hop'),'A low obstacle is crossed as a route connection');
assert.deepEqual(Array.from(route.path.at(-1)),target);
for(const leg of route.legs.filter(leg=>leg.kind==='hop'))assert.ok(traversal.catFlightClear(leg.path[0],leg.path.at(-1),leg.arcHeight,blocked,leg.ballistic));
// A low rail allows ballistic travel. An overhang above the apex
// prevents the taller arc. A near-edge blocker needs lift first.
{
  const hop = route.legs.find(leg => leg.kind === 'hop');
  const [a, b] = hop.path;
  const test = (min, max) => ({ ...world, objects: [{ ...barrier, min, max }] });
  const roof = floor + 1.35 * world.catScale + .30 * world.catScale;
  assert.ok(!traversal.catFlightClear(a, b, .4 * world.catScale, test([-.2,roof,-.1],[.2,roof+.1,.1]), true));
  const edge = a[0] + (b[0]-a[0])*.1 + .32 * world.catScale;
  const lip = test([edge,floor,-.1],[edge+.015,floor+.19,.1]);
  assert.ok(traversal.catFlightClear(a,b,.38,lip));
  assert.ok(!traversal.catFlightClear(a,b,.38,lip,true));
  const low = { ...world,objects:[{...barrier,max:[.12,floor+.055,2.5]}] };
  assert.ok(w.findCatRoomRoute(world.home,target,low).legs.some(leg => leg.ballistic));
}
const tall={...blocked,objects:[{...barrier,max:[.12,2,2.5]}]};
assert.equal(w.findCatRoomRoute(world.home,target,tall).path.length,1,'An unsafe high obstacle has no invented jump');
const clear=w.findCatRoomRoute(world.home,target,world);
assert.equal(clear.legs,undefined,'A clear floor route does not add unnecessary jumps');

// Real mesh-derived seat/backrest colliders, with side walls preventing a floor detour.
for(const decorationId of ['kitchenChairWindsor','chairRockingOak'])for(const rotationDegrees of [0,90,180,270]) {
  const room=w.buildNativeRoomWorld({width:390,height:420,petSize:80,sizeScale:1.15,decorations:[{decorationId,instanceId:'chair',scale:1.5,offset:{x:0,y:0},rotationDegrees}],toys:[]});
  const chair=room.objects[0], s=Math.sin(chair.heading), c=Math.cos(chair.heading);
  const axis=Math.abs(s)>.5?2:0;
  const walls=[-1,1].map(sign=>({instanceId:'wall'+sign,modelId:'barrier',scale:1,heading:0,position:[0,0,0],solid:true,movable:false,
    min:axis===0?[sign<0?-2.5:chair.max[0]+.02,floor,chair.min[2]]:[chair.min[0],floor,sign<0?-2.5:chair.max[2]+.02],
    max:axis===0?[sign<0?chair.min[0]-.02:2.5,3,chair.max[2]]:[chair.max[0],3,sign<0?chair.min[2]-.02:2.5]}));
  const testWorld={...room,objects:[chair,...walls]};
  const start=[chair.seat[0]+s*1.5,floor,chair.seat[2]+c*1.5], end=[chair.seat[0]-s*1.5,floor,chair.seat[2]-c*1.5];
  assert.ok(w.isFree(start,testWorld)&&w.isFree(end,testWorld));
  assert.equal(w.findRoomPath(start,end,testWorld).length,1);
  const links=traversal.buildCatTraversalLinks(testWorld,p=>w.isFree(p,testWorld));
  const result=w.findCatRoomRoute(start,end,testWorld);
  assert.ok(result.legs?.filter(leg=>leg.kind==='hop').length>=2,`${rotationDegrees}: floor → seat → over backrest → floor (${links.length} links, cat ${room.catScale}, chair ${chair.scale})`);
  assert.ok(result.legs.some(leg=>leg.kind==='walk'&&leg.path[0][1]>floor+.1),'The cat repositions on the seat');
  for(const leg of result.legs.filter(leg=>leg.kind==='hop'))assert.ok(traversal.catFlightClear(leg.path[0],leg.path.at(-1),leg.arcHeight,testWorld,leg.ballistic));
  // Block the landing, keeping the same instance positions. Regenerate all links.
  const landing=result.legs.filter(leg=>leg.kind==='hop').at(-1).path.at(-1);
  const closed={...testWorld,objects:[...testWorld.objects,{...barrier,instanceId:'landing-blocker',min:[landing[0]-.3,floor,landing[2]-.3],max:[landing[0]+.3,3,landing[2]+.3]}]};
  assert.ok(!traversal.buildCatTraversalLinks(closed,p=>w.isFree(p,closed)).some(link=>w.pathLength([link.to,landing])<.05),'A new obstruction invalidates its previously valid landing');
}

const duration=route.legs.reduce((sum,leg)=>sum+leg.duration,0);
for(const fps of [30,60,120]) {
  let previous=world.home, greatest=0;
  for(let frame=0;frame<=Math.ceil(duration*fps);frame++) {
    const sample=motion.catMotionSample(route.legs,frame/fps);
    const distance=w.pathLength([previous,sample.position]);greatest=Math.max(greatest,distance);
    assert.ok(sample.position.every(Number.isFinite));
    assert.ok(distance<.15,'Traversal cannot teleport between legs');previous=sample.position;
  }
  assert.ok(w.hasNativeArrived(previous,target));
}
const progress=motion.catTravelProgress;
assert.equal(progress(0,2),0);assert.equal(progress(2,2),1);
assert.ok(progress(.05,2)<.05/2,'Movement accelerates gradually');
assert.ok(1-progress(1.95,2)<.05/2,'Movement brakes before arrival');
const corner=[[-1,floor,0],[0,floor,0],[0,floor,1]];
const rounded=motion.roundCatPath(corner,.2,()=>true);
assert.ok(rounded.length>corner.length);
const rejected=motion.roundCatPath(corner,.2,()=>false);
assert.deepEqual(JSON.parse(JSON.stringify(rejected)),corner,'Smoothing never cuts an obstructed corner');
assert.ok(motion.catWalkTiming(corner,.45).duration>motion.catWalkTiming([[-1,floor,0],[1,floor,0]],.45).duration,'Turns receive more time than a straight route of the same length');

// Repeatable room variations catch cases that a single carefully arranged room misses.
let seed=731;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
for(let run=0;run<24;run++) {
  const objects=Array.from({length:4},(_,index)=>{
    const x=random()*2.8-1.4,z=random()*2.8-1.4,width=.1+random()*.3,depth=.1+random()*.3;
    return {...barrier,instanceId:'obstacle-'+index,min:[x-width,floor,z-depth],max:[x+width,floor+.1+random()*.3,z+depth]};
  });
  const room={...world,objects},start=w.nearestFree([-1.7,floor,-1.5],room),end=w.nearestFree([1.7,floor,1.5],room);
  const result=w.findCatRoomRoute(start,end,room);
  if(result.legs)for(const leg of result.legs) {
    if(leg.kind==='hop')assert.ok(traversal.catFlightClear(leg.path[0],leg.path.at(-1),leg.arcHeight,room,leg.ballistic));
    else for(let i=1;i<leg.path.length;i++)for(let t=0;t<=1;t+=.05)
      assert.ok(w.isFree(leg.path[i-1].map((v,k)=>v+(leg.path[i][k]-v)*t),room),'Randomized walking legs remain outside furniture');
  }
  else for(let i=1;i<result.path.length;i++)for(let t=0;t<=1;t+=.05)
    assert.ok(w.isFree(result.path[i-1].map((v,k)=>v+(result.path[i][k]-v)*t),room),'Randomized routes never cut through an obstacle');
  assert.deepEqual(JSON.parse(JSON.stringify(w.findCatRoomRoute(start,end,JSON.parse(JSON.stringify(room))))),JSON.parse(JSON.stringify(result)),'Saving/reloading a layout preserves its route');
}
console.log('Verified floor/seat/backrest traversal, low hops, unsafe jumps, all four rotations, acceleration, braking, collision-safe corners and continuous 30/60/120 FPS trajectories.');
console.log('Verified 24 seeded obstacle layouts, collision-free walking/flight and deterministic routes after save/reload.');

// An overhead panel and separate legs expose real empty space below a table.
const panel={min:[-.13,floor+.78,-2.5],max:[.13,floor+.87,2.5]};
const supports=[-1,1].map(sign=>({min:[-.13,floor,sign<0?-2.5:2.3],max:[.13,floor+.78,sign<0?-2.3:2.5]}));
const table={...barrier,instanceId:'underpass',modelId:'tableCoffeeGlass',max:panel.max,collisionBoxes:[panel,...supports]};
const crawlWorld={...world,objects:[table]};
const under=w.findCatRoomRoute(world.home,target,crawlWorld);
assert.ok(under.legs?.some(leg=>leg.animation==='crawl'),'A real opening under a table is usable');
assert.deepEqual(Array.from(under.path.at(-1)),target);
for(const leg of under.legs.filter(leg=>leg.animation==='crawl')) {
  assert.ok(traversal.catCrawlClear(leg.path[0],leg.path.at(-1),crawlWorld),'Every low passage clears the torso, head and supports');
  for(const fps of [30,60,120])for(let frame=0;frame<=Math.ceil(leg.duration*fps);frame++) {
    const sample=motion.catMotionSample([leg],frame/fps);
    assert.equal(sample.animation,'crawl');assert.ok(sample.position.every(Number.isFinite));
  }
}
const lowered={...crawlWorld,objects:[{...table,collisionBoxes:[{...panel,min:[-.13,floor+.4,-2.5]},...supports]}]};
assert.ok(!traversal.buildCatTraversalLinks(lowered,p=>w.isFree(p,lowered)).some(link=>link.leg.animation==='crawl'),'A panel that is too low cannot produce a crawl');
const door={...barrier,instanceId:'door',modelId:'door',solid:false,collidable:true,min:[-.2,floor,-.2],max:[.2,floor+1,.2],interactionBoxes:[{min:[-.2,floor,-2.5],max:[.2,floor+1,2.5]}]};
assert.ok(!traversal.catCrawlClear([-1,floor,0],[1,floor,0],{...crawlWorld,objects:[table,door]}),'Open-door geometry blocks a passage too');
const plainLow={...barrier,modelId:'lowBench',instanceId:'low-unknown'};
assert.ok(traversal.buildCatTraversalLinks({...world,objects:[plainLow]},p=>w.isFree(p,{...world,objects:[plainLow]})).some(link=>link.leg.kind==='hop'),'Low safe obstacles do not need a model-name exception');
console.log('Verified low passages, full-body clearance, lowered ceilings, open doors, ordinary low obstacles and crawl sampling at 30/60/120 FPS.');

// A raised fridge door can be crossed only when the authored crouch fits.
const fridgeMotion = load('@/utils/native-fridge');
for (const hinge of ['left', 'right']) for (const heading of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
  const rotate = ([x, y, z]) => [Math.cos(heading) * x + Math.sin(heading) * z, y, -Math.sin(heading) * x + Math.cos(heading) * z];
  const corners = [-.62, .62].flatMap(x => [-.54, .58].map(z => rotate([x, floor, z])));
  const fridge = { instanceId: 'raised-fridge', modelId: 'kitchenModernFridgeNavy', scale: 1, heading,
    position: [0, floor, 0], solid: true, collidable: true, movable: false, fridgeOpen: true, fridgeHingeSide: hinge,
    min: [Math.min(...corners.map(p => p[0])), floor, Math.min(...corners.map(p => p[2]))],
    max: [Math.max(...corners.map(p => p[0])), floor + 2.64, Math.max(...corners.map(p => p[2]))] };
  const room = { ...world, fridgeDoorClearance: fridge.instanceId, objects: [fridge] };
  const passes = traversal.buildCatTraversalLinks(room, point => w.isFree(point, room)).filter(link => link.leg.animation === 'crawl');
  assert.ok(passes.length, `Raised fridge door exposes a crouching passage for ${hinge}/${heading}`);
  for (const pass of passes) {
    assert.ok(w.isFree(pass.from, room) && w.isFree(pass.to, room), 'Lower and raise the head outside the door swing');
    const midpoint = pass.from.map((v, i) => (v + pass.to[i]) / 2);
    assert.ok(!w.isFree(midpoint, room), 'Standing navigation cannot cut through the reserved door swing');
    assert.ok(traversal.catCrawlClear(pass.from, pass.to, room));
    const tooTall = { ...room, catScale: .6 };
    assert.ok(!traversal.catCrawlClear(pass.from, pass.to, tooTall), 'A cat whose crouched head is too tall cannot pass under the door');
    assert.ok(!traversal.catFlightClear(pass.from, pass.to, .2, room), 'A jump cannot bypass the door clearance');
    assert.ok(fridgeMotion.fridgeDoorGeometry(fridge).bottom > 1.45 * room.catScale);
  }
  const corridorWalls = [[-3, .6], [1.7, 3]].map(([near, far], index) => {
    const points = [-3, 3].flatMap(x => [near, far].map(z => rotate([x, floor, z])));
    return { ...barrier, instanceId: `corridor-${index}`, modelId: 'wall',
      min: [Math.min(...points.map(p => p[0])), floor, Math.min(...points.map(p => p[2]))],
      max: [Math.max(...points.map(p => p[0])), floor + 3, Math.max(...points.map(p => p[2]))] };
  });
  const corridor = { ...room, objects: [fridge, ...corridorWalls] }, pass = passes[0];
  assert.equal(w.findRoomPath(pass.from, pass.to, corridor).length, 1, 'The door closes the standing route through this corridor');
  const result = w.findCatRoomRoute(pass.from, pass.to, corridor);
  assert.ok(result.legs?.some(leg => leg.animation === 'crawl'), 'Route search discovers a valid passage beneath the raised door');
  assert.ok(w.pathLength([result.path.at(-1), pass.to]) < .001);
  assert.ok(!traversal.buildCatTraversalLinks({ ...room, catScale: .6 }, p => w.isFree(p, { ...room, catScale: .6 })).some(link => link.leg.animation === 'crawl'));
  const retro = { ...fridge, modelId: 'kitchenFridge' };
  assert.ok(!traversal.buildCatTraversalLinks({ ...room, objects: [retro] }, p => w.isFree(p, room)).some(link => link.leg.animation === 'crawl'), 'The floor-level retro door has no crawl passage');
}
console.log('Verified raised fridge crawl choices, both hinges and four headings, headroom rejection and no jumping through doors.');

const farFridge = { instanceId: 'far-fridge', modelId: 'kitchenModernFridgeNavy', scale: .5, heading: 0,
  position: [1.1, floor, -1], min: [.79, floor, -1.27], max: [1.41, floor + 1.32, -.71],
  solid: true, collidable: true, movable: false, fridgeOpen: true, fridgeHingeSide: 'left' };
const kitchenPassage = { ...crawlWorld, objects: [table, farFridge] };
const fridgePlan = { kind: 'fridgeInvestigate', targetInstanceId: farFridge.instanceId,
  steps: [{ animation: 'walk', position: { x: 0, y: 0 }, durationMs: 1000 }] };
const fridgeStep = w.prepareNativeStep(fridgePlan, fridgePlan.steps[0], w.catScreenPoint(world.home, kitchenPassage), kitchenPassage, floor);
assert.equal(fridgeStep.native.blocked, false, 'A kitchen approach accepts a destination reachable only beneath furniture');
assert.ok(fridgeStep.native.legs?.some(leg => leg.animation === 'crawl'), 'The accepted fridge command executes the crawl it found');
const lowKitchen = { ...kitchenPassage, objects: [lowered.objects[0], farFridge] };
assert.ok(w.prepareNativeStep(fridgePlan, fridgePlan.steps[0], w.catScreenPoint(world.home, lowKitchen), lowKitchen, floor).native.blocked,
  'Lowering the only passage rejects the command instead of walking through it');
console.log('Verified fridge approach discovery through furniture and rejection when that gap is too low.');
