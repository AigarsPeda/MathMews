import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
// Replay the recorded shelf turn and approach through the stools with the displayed skin.
// The flight cylinder alone can miss the face and wrists at the counter lip.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skinVertices } from './cat-skin-vertices.mjs';
import { createGameLoader } from './game-loader.mjs';
import { officeLoop, kitchenIsland } from './apartment-trail-strokes.mjs';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';

const load = createGameLoader();
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { transformRoomObject } = load('@/utils/room-support');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
const worlds = apartmentTestWorlds(load, frame);
const living = worlds.livingRoom, kitchen = worlds.kitchen;
const lens = trailLens('livingRoom', 361, 453, true, 360);
const editor = apartmentTrail(living, living.home, 'livingRoom', worlds);
const curve = [[256,430],[247,437],[238,441],[225,448],[215,452],[204,454],[194,455],
  [185,454],[176,451],[168,447],[157,441],[150,435],[143,428]];
function drawCircuit(bend, course = editor) {
  let drawing;
  for (const stroke of [[[237,452]], [[256,430]], bend, [[112,394]], [[169,358]], [[259,367]], [[237,394]]]) {
    const ink = stroke.map(([x,y]) => lens.read({ x: (x-196.5)/lens.scale, y: (y-406.5)/lens.scale }));
    drawing = course.plan(drawing, ink, 361, lens, true);
  }
  assert.ok(!drawing.result.trimmed);
  return drawing.result.beats[0].native;
}
const route = drawCircuit(curve);
// Both leftward strokes now leave on the dining-room side. Also draw
// the return to the right of the shelf to exercise the opposite launch.
const fartherLeft = drawCircuit(curve.map(([x,y],i) => i ? [x-2,y+2] : [x,y]));
const otherSide = drawCircuit(curve.map(([x,y],i) => i ? [x+3,y+3] : [x,y]));
// Reproduce the saved apartment's 8.5 degree approach. The unmodified
// furniture pack lands almost parallel to the shelf and misses this case.
const sofa = living.objects.find(o => o.modelId === 'sofaBlueClassic');
const [sx,sy,sz] = sofa.position;
const moved = transformRoomObject(sofa,[sx+.246,sy,sz+.106],sofa.heading,sofa.scale*.953);
const furnished = { ...living, objects: living.objects.map(o => o === sofa ? moved : o) };
const diagonal = drawCircuit(curve, apartmentTrail(furnished,furnished.home,'livingRoom',worlds));
const island = kitchen.objects.find(o => o.modelId === 'kitchenModernIslandSage');
const stools = kitchen.objects.filter(o => o.modelId === 'kitchenBarStoolOak');
const index = route.legs.findIndex(l => l.supportId === 'kitchen:' + island.instanceId);
const up = route.legs[index], run = route.legs[index - 1];
assert.ok(up.animation === 'jumpOn' && !up.turnDuration && run.gait === 'run');
const offset = translated(apartmentOffset('livingRoom'), apartmentOffset('kitchen'), -1);
// Replay just the incoming sprint and ascent in kitchen coordinates. The
// office tap above keeps the paired catch used on the complete circuit.
const off = route.legs[index+1];
assert.equal(off.animation,'jumpOff');
const legs = [run, up, off].map(leg => ({ ...leg, path: leg.path.map(p => translated(p, offset)) }));
const path = [...legs[0].path, legs[1].path[1], legs[2].path[1]];
const { pathLength } = load('@/utils/native-room-navigation');
const travel = { ...route, apartment: 'kitchen', apartmentEntry: path.at(-1), path, legs,
  distance: pathLength(path), duration: run.duration + up.duration + off.duration };
const slab = island.collisionBoxes.find(box => Math.abs(box.max[1]-up.path[1][1]) < 1e-5 && box.max[0]-box.min[0] > .9);
assert.ok(slab && stools.length === 2);
const groups = [[slab], ...stools.map(o => o.collisionBoxes)];
// The mills are part of the island mesh, not separate decorations.
// Check every solid above the slab through both catch and departure.
const counter = island.collisionBoxes.filter(b => b !== slab && b.min[1] >= slab.max[1] - .001);
const accessories = [counter.filter(b=>b.max[1]>slab.max[1]+.17),counter.filter(b=>b.max[1]<=slab.max[1]+.17)];
assert.ok(accessories.every(group => group.length > 0));
openSkin('orange');
enableActorCrossfade();
const vertices = skinVertices('orange');
function startActor(world, travel) {
  const [a,b] = travel.path;
  resetCatActor();
  render({ world, active: true, playback: idle, initialPosition: a, trailAnchor: a,
    initialHeading: Math.atan2(b[0]-a[0], b[2]-a[2]) });
  drawCat(0);
  render({ world, active: true, playback: walking, activityKey: 'trail-1-0', travel });
}

// The island exit has a small change of bearing onto a stool, another
// turn to the floor, then a short supported reversal on the cream sofa.
// Exercise all three at game speed, including the actor's blend clock.
function kitchenCircuit() {
  const { trailMarkers } = load('@/utils/cat-trail/drawn-trail');
  const course = apartmentTrail(kitchen, kitchen.home, 'kitchen', worlds);
  let drawing;
  for (const [id, model] of [['kitchen', 'kitchenModernIslandSage'], ['diningRoom', 'sofaCreamCloud'],
    ['livingRoom', 'sofaBlueClassic'], ['livingRoom', 'shelfWood'], ['office', 'deskOffice']]) {
    const pad = trailMarkers(worlds[id]).find(p => worlds[id].objects.some(o => o.instanceId === p.id && o.modelId === model));
    const field = trailLens('kitchen', 360, 460, false, 360, id, true);
    const tap = trailLens(id, 360, 460, false, 360, id, true).show(pad);
    drawing = course.plan(drawing, [field.read(tap)], 360, field, true);
    assert.ok(!drawing.result.trimmed && drawing.result.beats.length, model);
  }
  return drawing.result.beats[0].native;
}

function checkKitchenExit(fps, trip) {
  const [counter, stool, floor, run, seat, stride, leave] = trip.legs;
  assert.ok(counter.supportId === island.instanceId && stools.some(o => o.instanceId === stool.supportId));
  assert.ok(stool.path[1][1] > floor.path[1][1] && !stool.turnDuration && !floor.turnDuration);
  assert.ok(seat.supportId === stride.supportId && stride.initialRate > 0 && (leave.turnDuration ?? 0) < .45);
  const contact = leg => leg.duration - (leg.turnDuration ?? 0) - leg.gatherSeconds - leg.flightSeconds;
  const timings = [contact(counter) + stool.gatherSeconds, contact(stool) + floor.gatherSeconds,
    contact(seat) + stride.duration + (leave.turnDuration ?? 0) + leave.gatherSeconds];
  assert.ok(timings[0] < .40 && timings[1] < .45 && timings[2] < 1.45);
  const until = counter.duration + stool.duration + floor.duration + run.duration + seat.duration +
    stride.duration + (leave.turnDuration ?? 0) + leave.gatherSeconds;
  startActor(kitchen, trip);
  const targets = [counter, stool, seat, stride].map(l => l.path.at(-1));
  let prior, peak = 0, next = 0;
  for (let frame = 0; frame < (until + 2) * fps; frame++) {
    drawCat(1/fps);
    const { position, heading, elapsed } = actorState();
    if (elapsed > until) break;
    if (next < targets.length && pathLength([position, targets[next]]) < .003) next++;
    if (prior !== undefined) peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(heading-prior), Math.cos(heading-prior))) * fps);
    prior = heading;
  }
  console.log(fps, 'FPS, island, stool and sofa contact to launch (s)', timings.map(t => t.toFixed(3)),
    'pads reached', next, 'peak yaw', peak.toFixed(2), 'rad/s');
  assert.ok(actorState().elapsed >= until && next === targets.length && peak < 4.8);
}
const viaSofas = kitchenCircuit();
{
  const { turn } = load('@/utils/cat-trail/floor-bends');
  const shelf = living.objects.find(o => o.modelId === 'shelfWood');
  const j = viaSofas.legs.findIndex(l => l.supportId === 'livingRoom:' + shelf.instanceId);
  const [approach, seat, shelfHop] = viaSofas.legs.slice(j - 2, j + 1);
  assert.ok(approach.gait === 'run' && seat.animation === 'jumpOn' && shelfHop.animation === 'jumpOn');
  const pivot = turn(approach.path.at(-2), seat.path[0], seat.path[1]);
  const landing = turn(seat.path[0], seat.path[1], shelfHop.path[1]);
  assert.ok(pivot < 1.8 && landing <= Math.PI / 2 && !shelfHop.turnDuration,
    'ran beyond the seat or moved the reversal onto the sofa');
  console.log('Sofa takeoff and onward turn in degrees', Math.round(pivot * 180 / Math.PI), Math.round(landing * 180 / Math.PI));
}

// Follow the actual turn through the doorway. A straight pass parallel
// to the partition misses the few frames where the nose meets the post.
function checkStudyDoor(fps, trip) {
  const { catMotionSample } = load('@/utils/native-cat-locomotion');
  const { APARTMENT_LOW_WALLS, fitApartment, trailCameraAt } = load('@/utils/apartment-world');
  const { sideViewClearance, trackSideTilt, configureRoomCamera, apartmentGroundY } = load('@/utils/native-room-camera');
  const lens = fitApartment('diningRoom', 361, 450), offset = apartmentOffset('kitchen');
  let state, tilt = { lift: 0, release: 0 }, eye, samples = 0, hidden = 0;
  for (let frame = 0; frame < trip.duration * fps; frame++) {
    const sample = catMotionSample(trip.legs, frame / fps);
    const cat = translated(sample.position, offset);
    state = trailCameraAt(state, 100, lens, cat, 361, 450, 1 / fps, false);
    tilt = trackSideTilt(tilt, sideViewClearance(APARTMENT_LOW_WALLS, cat, tilt.lift, 1 / fps, state), 1 / fps);
    if (cat[0] > -2.62 || cat[2] < 7.6 || cat[2] > 9.8) continue;
    configureRoomCamera({ setProjection() {}, lookAt(p) { eye = p; } }, 361 / 450, state.frame, 361,
      apartmentGroundY(361, 450, state.frame.scale), undefined, tilt.lift);
    const dx = sample.ahead[0] - sample.position[0], dz = sample.ahead[2] - sample.position[2];
    for (const [front, y] of [[0, .23], [.20, .34]]) {
      const step = front / Math.max(1e-6, Math.hypot(dx, dz));
      const x = cat[0] + dx * step, z = cat[2] + dz * step;
      const t = (-2.615 - x) / (eye[0] - x);
      if (t <= 0 || z + t * (eye[2] - z) > 9.285) continue;
      samples++;
      if (y + t * (eye[1] - y) <= 1.216) hidden++;
    }
  }
  console.log(fps, 'FPS, study doorway, hidden rays', hidden, 'of', samples);
  assert.ok(samples > fps && !hidden);
}
for (const fps of [24,30,60,120]) checkStudyDoor(fps, viaSofas);
for (const fps of [24,30,60,120]) checkKitchenExit(fps, viaSofas);

// The tap is beyond the lamp, almost 60 cm past the first foothold.
// Turning at that foothold would look faster but lose the player's target.
function checkShelf(fps, route, world = living) {
  const shelf = world.objects.find(o => o.modelId === 'shelfWood');
  const i = route.legs.findIndex(l => l.supportId === shelf.instanceId);
  const [rise, stride, leave] = route.legs.slice(i, i + 3);
  assert.ok(rise.animation === 'jumpOn' && stride.supportId === shelf.instanceId && leave.animation === 'jumpOff');
  assert.ok(stride.trailLength > .59 && Math.abs(leave.path[0][2] + 1.9293) < .001);
  const start = route.legs.slice(0,i).reduce((sum,l) => sum+l.duration,0);
  const contact = start + (rise.turnDuration ?? 0) + rise.gatherSeconds + rise.flightSeconds;
  const launch = start + rise.duration + stride.duration + (leave.turnDuration ?? 0) + leave.gatherSeconds;
  if (world === furnished) {
    const [a,b] = rise.path;
    const angle = Math.atan2(Math.abs(a[0]-b[0]),a[2]-b[2]);
    assert.ok(angle > .14 && angle < .16 && stride.initialRate > 0, 'braked on a shallow diagonal approach');
  }
  startActor(world, route);
  let prior, slow = 0, longest = 0, peak = 0, edge = Infinity, miss = Infinity, landed, launched;
  const loaded = new Set();
  for (let frame = 0; frame < (launch + 2)*fps; frame++) {
    drawCat(1/fps);
    const { position, heading, elapsed } = actorState();
    if (elapsed < contact) continue;
    landed ??= frame;
    if (elapsed > launch) { launched = frame; break; }
    miss = Math.min(miss, pathLength([position, leave.path[0]]));
    if (prior) {
      const yaw = heading - prior.heading;
      peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))*fps);
      slow = pathLength([position, prior.position])*fps < .1 ? slow + 1/fps : 0;
      longest = Math.max(longest, slow);
    }
    prior = { heading, position: [...position] };
    const bones = actorBones();
    for (const name of ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw']) {
      const m = bones[name];
      const [x,y,z] = [0,1,2].map(k => m[12+k] + .079*m[4+k] - .098*m[8+k]);
      if (Math.abs(y - shelf.max[1]) > .004) continue;
      loaded.add(name);
      edge = Math.min(edge, x-shelf.min[0], shelf.max[0]-x, z-shelf.min[2], shelf.max[2]-z);
    }
  }
  const measured = (launched-landed)/fps;
  console.log(fps, 'FPS, shelf contact to launch', measured.toFixed(3), 's, planned', (launch-contact).toFixed(3),
    's, landing x', leave.path[1][0].toFixed(2), 'longest below 0.1 m/s',
    longest.toFixed(3), 's, peak yaw', peak.toFixed(2), 'rad/s, sole centre margin', (edge*1000).toFixed(1), 'mm');
  assert.ok(actorState().elapsed > launch && miss < .003 && loaded.size === 4 && edge >= 0, 'lost shelf support or target');
  // The diagonal layout leaves through a sharper reversal around the sofa.
  const limit = world === furnished ? 1.65 : 1.55;
  assert.ok(launch-contact < limit && measured < limit && longest <= (world === furnished ? .72 : .62) && peak < 3.6,
    'hesitation or snap on shelf');
  return leave.path[1][0] - leave.path[0][0];
}

function checkRunOut(fps) {
  const drops = route.legs.filter(l => l.animation === 'jumpOff' && l.stepTo && l.landingWalk);
  const objects = Object.values(worlds).flatMap(w => w.objects);
  assert.deepEqual(Array.from(drops, drop => objects.find(o => drop.supportId.endsWith(o.instanceId))?.modelId),
    ['shelfWood', 'deskOffice', 'kidsCottageBed', 'bedroomDoubleBed'], 'missing a linked floor stride');
  let minimum = Infinity, recovery = 0;
  for (const drop of drops) {
    const run = route.legs[route.legs.indexOf(drop)+1];
    assert.deepEqual(drop.stepTo, run.path[0]);
    assert.ok(run.initialRate > 0 && !run.turnDuration);
    const path = drop.path.concat(run.path);
    startActor(living, { ...route, legs: [drop,run], path, distance: pathLength(path),
      duration: drop.duration + run.duration });
    let last, landed, fast;
    for (let frame = 0; frame < (drop.duration + 1)*fps; frame++) {
      drawCat(1/fps);
      const { elapsed, position } = actorState();
      if (elapsed < drop.gatherSeconds + drop.flightSeconds) continue;
      landed ??= frame;
      if (last) {
        const speed = pathLength([last,position])*fps;
        minimum = Math.min(minimum, speed);
        assert.ok(speed < 3.51, 'speed spike after contact');
        if (speed >= 1.5) { fast = frame; break; }
      }
      last = [...position];
    }
    recovery = Math.max(recovery, (fast-landed)/fps);
  }
  console.log(fps, 'FPS, shelf, desk and bed catches, minimum m/s', minimum.toFixed(3), 'time to 1.5 m/s', recovery.toFixed(3));
  assert.ok(minimum > .1 && recovery < .7, 'stopped after an aligned drop');
}

function checkGap(label, world, travel, groups, start, end, fps, checkPose) {
  const minimum = groups.map(() => Infinity);
  startActor(world, travel);
  let samples = 0;
  for (let frame = 0; frame < (travel.duration + 2)*fps; frame++) {
    drawCat(1/fps);
    const { elapsed } = actorState();
    if (elapsed < start) continue;
    if (elapsed >= end) break;
    samples++;
    const bones = actorBones();
    checkPose?.(actorState(), bones);
    vertices(bones, (x,y,z) => {
      for (let i=0; i<groups.length; i++) for (const { min, max } of groups[i]) {
        const dx = Math.max(0,min[0]-x,x-max[0]), dy = Math.max(0,min[1]-y,y-max[1]), dz = Math.max(0,min[2]-z,z-max[2]);
        minimum[i] = Math.min(minimum[i], dx*dx+dy*dy+dz*dz);
      }
    });
  }
  console.log(fps, 'FPS, minimum skin gap in mm to', label, minimum.map(d => Math.round(Math.sqrt(d)*1000)));
  assert.ok(actorState().elapsed >= end && samples > fps && minimum[0] < .3 ** 2, 'missing approach to '+label);
  assert.ok(minimum.every(d => d > .01 ** 2), 'skin too close to '+label);
}

// Keep the office reversal in the starting room's coordinate system, just
// like the live actor. Household props are separate from decorations.
const office = worlds.office;
const desk = office.objects.find(o => o.modelId === 'deskOffice');
const props = office.objects.filter(o => o.supportId === desk.instanceId);
const shift = translated(apartmentOffset('office'),apartmentOffset('livingRoom'),-1);
const boxes = props.map(o => [{ min: translated(o.min,shift), max: translated(o.max,shift) }]);
const { householdFloor } = load('@/utils/household');
const { furnishing } = load('@/utils/household-routine');
const { trailMap, smoothStroke } = load('@/utils/cat-trail/drawn-trail');
const { catTopWalkClear, catFlightClear } = load('@/utils/native-cat-clearance');
// This takeoff is inside the real kitchen but outside the old placement
// square. Falling back to a closer takeoff added a sharp V at the stools.
function fromStudy() {
  const { turn } = load('@/utils/cat-trail/floor-bends');
  const course = apartmentTrail(office, office.home, 'office', worlds);
  let drawing;
  for (const [id, stroke] of [['office',officeLoop],['kitchen',kitchenIsland],['diningRoom',[[281,387]]]]) {
    const view = trailLens('office',361,450,false,360,id,id !== 'office');
    const raw = stroke.map(([x,y]) => ({ x: (x-196.5)/view.scale, y: (y-408)/view.scale }));
    drawing = course.plan(drawing,smoothStroke(raw).map(view.read),361,view);
    assert.ok(!drawing.result.trimmed && drawing.result.beats.length, id);
  }
  const trip = drawing.result.beats[0].native;
  const shift = translated(apartmentOffset('office'),apartmentOffset('kitchen'),-1);
  const legs = trip.legs.slice(0,4).map(l => ({ ...l, path: l.path.map(p => translated(p,shift)),
    stepTo: l.stepTo && translated(l.stepTo,shift) }));
  const [approach, climb] = legs;
  const [from,to] = climb.path;
  assert.ok(climb.animation === 'jumpOn' && !climb.turnDuration && from[2] > 2.23);
  const angle = turn(approach.path.at(-2),from,to);
  assert.ok(angle < .77);
  const solid = trailMap(kitchen).world;
  assert.ok(!catFlightClear(from,to,climb.arcHeight,solid,true));
  assert.ok(catFlightClear(from,to,climb.arcHeight,solid,true,PLAN_ROOMS.find(room => room.id === 'kitchen')));
  console.log('Study to island, approach angle degrees', Math.round(angle*180/Math.PI));
  const path = legs.flatMap(l => l.path);
  return { ...trip, legs, path, apartment:'kitchen', apartmentEntry:path.at(-1),
    distance:pathLength(path), duration:legs.reduce((s,l) => s+l.duration,0) };
}
const study = fromStudy();
const buffer = readFileSync('assets/3d/household/props.glb');
const gltf = JSON.parse(buffer.subarray(20,20+buffer.readUInt32LE(12)));
const mesh = gltf.meshes[gltf.nodes.find(node => node.name === 'Prop Laptop').mesh];
const bounds = gltf.accessors[mesh.primitives[0].attributes.POSITION];

// Exercise a new route like the kitchen replay from the stool to the sink. Household
// props are separate meshes and do not occur in the furniture boxes.
function counterRun() {
  const { trailMarkers } = load('@/utils/cat-trail/drawn-trail');
  const { propsAt } = load('@/utils/household-props');
  const { beginScene } = load('@/utils/household-motion');
  const { FLOOR_Y, projectWorld } = load('@/utils/native-room-world');
  const origin = [2.09,FLOOR_Y,2.1];
  const course = apartmentTrail(kitchen,origin,'kitchen',worlds);
  const lens = trailLens('kitchen',360,460,false,360,'kitchen',true);
  const pads = trailMarkers(kitchen);
  const pick = model => kitchen.objects.filter(o=>o.modelId===model).sort((a,b)=>a.position[2]-b.position[2])[0];
  const tops = [pick('kitchenBarStoolOak'),island,pick('kitchenModernFloorShelfSage'),pick('kitchenModernCounterSage'),pick('kitchenModernSinkSage')];
  let drawing;
  for (const p of [...tops.map(o=>pads.find(p=>p.id===o.instanceId)), projectWorld(origin,360)]) {
    drawing = course.plan(drawing,[lens.read(lens.show(p))],360,lens);
    assert.ok(!drawing.result.trimmed && drawing.result.beats.length);
  }
  const trip = drawing.result.beats[0].native;
  const hops = Array.from(trip.legs).filter(l=>l.kind==='hop');
  assert.equal(hops.length,7);
  assert.deepEqual(hops.filter(l=>l.path.at(-1)[1]>FLOOR_Y+.01).map(l=>l.supportId), tops.map(o=>o.instanceId));
  const corner = trip.legs.indexOf(hops[3]), sink = trip.legs.indexOf(hops[5]);
  assert.equal(sink-corner,2,'extra steps between contiguous worktops');
  const elapsed = n=>trip.legs.slice(0,n).reduce((t,l)=>t+l.duration,0);
  const floor = householdFloor(apartmentObjects(worlds,'kitchen').objects);
  const { homes } = furnishing(floor);
  const wait = x=>({activity:'wait',facing:0,path:[[x,FLOOR_Y,-3]]});
  const scene = { trips:{alex:wait(-4),mia:wait(4),maple:wait(7)},
    inventory:{locations:{Can:homes.Can,Mug:homes.Mug},food:{}} };
  const rendered = propsAt(scene,beginScene(scene)).result;
  const boxes = ['Can','Mug'].map(item=>{
    const mesh = gltf.meshes[gltf.nodes.find(node=>node.name==='Prop '+item).mesh];
    const pose = rendered[item], center = translated(pose.p,apartmentOffset('kitchen'),-1);
    const c=Math.cos(pose.yaw), s=Math.sin(pose.yaw);
    return mesh.primitives.map(primitive=>{
      const {min,max}=gltf.accessors[primitive.attributes.POSITION];
      const corners=[];
      for(const x of [min[0],max[0]])for(const z of [min[2],max[2]])
        corners.push([center[0]+c*x+s*z,center[2]-s*x+c*z]);
      return {min:[Math.min(...corners.map(p=>p[0])),center[1]+min[1],Math.min(...corners.map(p=>p[1]))],
        max:[Math.max(...corners.map(p=>p[0])),center[1]+max[1],Math.max(...corners.map(p=>p[1]))]};
    });
  });
  const basket = pick('kitchenBreadBasket');
  assert.ok(basket.collisionBoxes.length && boxes.every(parts=>parts.length));
  boxes.push(basket.collisionBoxes);
  console.log('Kitchen chain s / corner to sink s',trip.duration.toFixed(2),(elapsed(sink+1)-elapsed(corner)).toFixed(2));
  const up = hops[3], across = hops[4];
  const start = elapsed(corner), contact = start + up.gatherSeconds + up.flightSeconds;
  const launch = start + up.duration + across.gatherSeconds;
  assert.ok(Math.abs(up.landingTurn) > Math.PI/2 && !across.turnDuration && launch-contact < .8);
  assert.ok(elapsed(sink+1)-start < 3.5, 'paused on the worktop');
  return {trip, boxes, start, end:elapsed(sink+2), contact, launch, top:up.path[1],
    catchTime:launch+across.flightSeconds, pushTime:elapsed(sink), nextLaunch:elapsed(sink)+hops[5].gatherSeconds};
}
const counterChain = counterRun();

for (const fps of [24,30,60,120]) {
  const { trip, boxes, start, end, contact, launch, top } = counterChain;
  const contacts = {};
  const { catchTime, pushTime, nextLaunch } = counterChain;
  let lowChest = Infinity, highest = -Infinity, dip = 0;
  let heading, peak = 0, drift = 0, samples = 0;
  checkGap('watering can, mug and bread basket', kitchen, trip, boxes, start, end, fps, (state, bones) => {
    // Measure the loaded shoulders at the catch, then check for a
    // second crouch as the next authored clip takes over the same paws.
    if (state.elapsed >= catchTime && state.elapsed < pushTime)
      lowChest = Math.min(lowChest, bones.chest[13] - top[1]);
    if (state.elapsed >= pushTime && state.elapsed <= nextLaunch) {
      highest = Math.max(highest, bones.chest[13]);
      dip = Math.max(dip, highest - bones.chest[13]);
    }
    if (state.elapsed < contact || state.elapsed > launch) return;
    samples++;
    const delta = state.heading - (heading ?? state.heading);
    peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))*fps);
    heading = state.heading;
    let planted = 0;
    for (const paw of ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw']) {
      const m = bones[paw];
      const height = m[13] - top[1] - .1*kitchen.catScale;
      assert.ok(height >= -.001, 'paw below counter');
      if (height > .001) { delete contacts[paw]; continue; }
      planted++;
      const anchor = contacts[paw] ??= [m[12],m[14]];
      drift = Math.max(drift,Math.hypot(m[12]-anchor[0],m[14]-anchor[1]));
    }
    assert.ok(planted, 'unsupported turn on worktop');
  });
  console.log(fps, 'FPS, corner turn s / peak rad/s / paw drift mm',
    (launch-contact).toFixed(3), peak.toFixed(3), (drift*1000).toFixed(3));
  assert.ok(samples > fps*.6 && peak <= 4.74 && drift < .002);
  console.log(fps, 'FPS, minimum chest height / second dip mm', (lowChest*1000).toFixed(1), (dip*1000).toFixed(1));
  assert.ok(lowChest > .12 && lowChest < .16 && Number.isFinite(highest) && dip < .01, 'double crouch on the counter');
}

function checkLaptop(world) {
  const floor = householdFloor(apartmentObjects({ ...worlds, office: world }, 'livingRoom').objects);
  const laptop = furnishing(floor).homes.Laptop;
  assert.equal(laptop?.id, desk.instanceId, 'the laptop must still be reachable');
  const center = translated(laptop.point, apartmentOffset('office'), -1);
  const solid = trailMap(world, true).world;
  const support = solid.objects.find(o => o.instanceId === desk.instanceId);
  const pad = [center[0], support.max[1], center[2]];
  assert.ok(!catTopWalkClear(pad, pad, solid), 'laptop left open as a landing');
  const box = support.interactionBoxes.at(-1);
  const c = Math.cos(laptop.front+Math.PI), s = Math.sin(laptop.front+Math.PI);
  for (const x of [bounds.min[0],bounds.max[0]]) for (const y of [bounds.min[1],bounds.max[1]])
    for (const z of [bounds.min[2],bounds.max[2]]) {
      const corner = [center[0]+c*x+s*z,center[1]+y,center[2]-s*x+c*z];
      assert.ok(corner.every((v,k) => box.min[k] <= v && box.max[k] >= v), 'laptop outside reserved volume');
    }
  return { min: translated(box.min,shift), max: translated(box.max,shift) };
}
boxes.push([checkLaptop(office)]);
for (const angle of [Math.PI/2, Math.PI, -Math.PI/2]) {
  const turned = transformRoomObject(desk, [0, desk.position[1], 0], angle);
  checkLaptop({ ...office, objects: [turned] });
}
const turn = route.legs.findIndex(l => l.supportId === 'office:' + desk.instanceId);
const deskLegs = route.legs.slice(turn-1,turn+3);
const deskPath = deskLegs.flatMap((leg,i) => leg.path.slice(i ? 1 : 0));
const reversal = { ...route, legs: deskLegs, path: deskPath, distance: pathLength(deskPath),
  duration: deskLegs.reduce((sum,l) => sum+l.duration,0) };
const [approach, climb, drop] = deskLegs;
assert.ok(props.length === 4 && Math.abs(climb.landingTurn) > 2 && drop.animation === 'jumpOff');
for (const fps of [24,30,60,120]) {
  assert.ok(checkShelf(fps,route) < 0 && checkShelf(fps,fartherLeft) < 0, 'missed left shelf exit');
  assert.ok(checkShelf(fps,otherSide) > 0, 'missed right shelf exit');
  checkShelf(fps,diagonal,furnished);
  checkRunOut(fps);
  // Stop before intentional contact with the worktop on landing.
  const [incoming, jump] = study.legs;
  checkGap('study approach to island and stools', kitchen, study, groups, incoming.duration-1.4,
    incoming.duration+jump.gatherSeconds+jump.flightSeconds/2, fps);
  checkGap('island and stools', kitchen, travel, groups, run.duration-1.4,
    run.duration+up.gatherSeconds+up.flightSeconds/2, fps);
  checkGap('spice mills and other worktop items',kitchen,travel,accessories,
    run.duration+up.duration-.6,run.duration+up.duration+1,fps);
  checkGap('monitor, keyboard, speakers and open laptop', living, reversal, boxes, approach.duration-.2,
    approach.duration+climb.duration+drop.duration+.2, fps);
}
