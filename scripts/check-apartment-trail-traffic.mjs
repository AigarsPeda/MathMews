import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';
import { delayCatPlans, actorBones, actorRouteLegs, actorState, drawCat, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';

// Run everything, or one section: 30, 60, 120 (FPS), actor, mixed, corners, chair, sprint, furniture, arrivals, apartment, pivot, circuit, finish, transfers or layouts.
const section = process.argv[2];
const wanted = name => !section || section === String(name);
const load = createGameLoader();
const { createDefaultGameSave } = load('@/utils/game-storage');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { smoothStroke, trailMap } = load('@/utils/cat-trail/drawn-trail');
const { catCrawlClear, catFlightClear, catTopWalkClear } = load('@/utils/native-cat-clearance');
const { apartmentClearance } = load('@/utils/apartment-route');
const { fitApartmentToViewport } = load('@/utils/room-pack');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { moveRoomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { projectWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { createApartmentRoute } = load('@/utils/cat-trail/apartment-route');
const jump = load('@/constants/cat-jump.json');
const { CAT_GALLOP_SPEED } = load('@/utils/native-cat-gaits');
const { catMotionSample, catPathCosts } = load('@/utils/native-cat-locomotion');
const { catRunPassage, catTrailDetour, residentLanes, TRAIL_PATIENCE } = load('@/utils/native-cat-traffic');
const { catFloorFree, catFloorRoute, householdFloor, planScene, residents } = load('@/utils/household');
const { advanceTrailScene, avoidOccupant, beginScene, residentPoint } = load('@/utils/household-motion');

// Build the same seven room worlds and dining-room-relative traffic grid as the scene.
const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
const worlds = apartmentTestWorlds(load, frame);
const { objects } = apartmentObjects(worlds, 'diningRoom');
const floor = householdFloor(objects);
const home = id => translated(worlds[id].home, apartmentOffset(id));
const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const point = (x, z) => [x, FLOOR_Y, z];

const origin = PLAN_ROOMS.find(room => room.id === 'diningRoom');
function door(id) {
  const { x, z } = PLAN_ROOMS.find(room => room.id === id).door;
  return point(x - origin.x, z - origin.z);
}
assert.ok(objects.length >= 100 && PLAN_ROOMS.every(({ id }) => worlds[id].objects.length > 0));

// Optional microbenchmark. Include goals near cell corners, on a resident,
// inside furniture and across the apartment. Do not time scene setup.
if (section === 'grid') {
  let seed = 127399;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2**32;
  };
  const free = () => {
    for (let i = 0; i < 1000; i++) {
      const p = point(random()*16 - 7, random()*14 - 6);
      if (catFloorFree(floor, p)) return p;
    }
    assert.fail('no free floor in the apartment');
  };
  const samples = [], original = floor.dog.slice();
  let found = 0;
  for (let i = 0; i < 1200; i++) {
    const from = free();
    const goal = i%4 ? point(from[0] + random()*4 - 2, from[2] + random()*4 - 2) : free();
    const occupants = [free(), free(), i%8 === 1 ? goal : free()];
    const start = performance.now();
    const route = catFloorRoute(floor, from, goal, occupants);
    samples.push(performance.now() - start);
    if (i%8 === 1) assert.equal(route, undefined, 'occupied goal');
    if (!route) continue;
    found++;
    assert.equal(gap(from, route[0]), 0);
    assert.equal(gap(goal, route.at(-1)), 0);
  }
  assert.deepEqual(floor.dog, original);
  assert.ok(found > 0 && found < samples.length);
  samples.sort((a,b) => a-b);
  console.log(samples.length, 'grid searches,', found, 'paths, median / p95 ms',
    samples[600].toFixed(3), samples[1140].toFixed(3));
  process.exit(0);
}

// A phone swipe from the living room to the broad double bed can end
// well away from its arrow, with no free floor within paw reach.
{
  const room = 'livingRoom';
  const course = apartmentTrail(worlds[room], worlds[room].home, room, worlds);
  const view = trailLens(room, 360, 453, true, 360);
  const swipe = [[265,475],[265,470],[265,465],[261,459],[261,454],[261,449],[257,444],[257,438],
    [258,433],[253,428],[254,423],[254,417],[250,412],[250,407],[250,402],[246,396],[246,391],[246,386],[242,381]];
  for (const end of [[242,375],[250,372],[257,374],[261,380]]) {
    const ink = smoothStroke([...swipe,end].map(([x,y]) =>
      ({ x: (x-196.5)/view.scale, y: (y-406.5)/view.scale }))).map(view.read);
    const { result } = course.plan(undefined, ink, 360, view, true);
    const run = result.beats[0]?.native;
    assert.ok(!result.trimmed && run?.apartment === 'bedroom' && run.apartmentEntry[1] > FLOOR_Y && result.jumps);
  }
}

const plans = [];
function trail(from, to, ...via) {
  const offset = apartmentOffset(from);
  const scenePoint = p => translated(p, offset);
  const anchors = [home(from), ...via, home(to)].map(p => projectWorld(translated(p, offset, -1), frame.width));
  // A continuous stroke sampled at roughly 8 px, with small finger jitter.
  const ink = [anchors[0]];
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1], b = anchors[i];
    const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
    for (let j = 1; j < count; j++) {
      ink.push({ x: a.x + (b.x - a.x) * j / count + .5 * Math.sin(j), y: a.y + (b.y - a.y) * j / count });
    }
    ink.push(b);
  }
  const before = performance.now();
  const result = createApartmentRoute(worlds, from, worlds[from].home).plan(ink);
  plans.push(performance.now() - before);
  const travel = result.beats[0]?.native;
  assert.ok(travel && !result.trimmed && travel.apartment === to && !result.jumps, from + ' to ' + to);
  return { from, to, scenePoint, travel };
}
const east = trail('kidsRoom', 'bathroom', door('kidsRoom'), point(3.3, 3.29), point(4.96, 1.08));
const south = trail('bedroom', 'office', point(3.3, 1), point(3.3, 5.7), point(2.7, 9.3));

function traffic(cat, positions, goals = {}) {
  const tasks = Object.fromEntries(residents.map(id => [id, goals[id]
    ? ['diningRoom', id === 'maple' ? 'sniff' : 'look', ...goals[id]] : ['diningRoom', 'wait']]));
  let scene = planScene(floor, { tasks, chapter: 'afternoon', day: 1 }, cat, positions, { locations: {}, food: {} }, {});
  assert.ok(scene);
  let playback = beginScene(scene);
  return (cat, dt) => {
    playback = advanceTrailScene(scene, playback, dt, cat);
    if (playback.request && playback.request !== 'next') {
      ({ scene, playback } = avoidOccupant(floor, scene, playback, playback.request, cat));
    }
    const points = residents.map(id => id === 'maple' ? playback.actors[id].position :
      residentPoint(scene.trips[id], playback.actors[id], id));
    return residentLanes(scene, playback, points);
  };
}
const waiting = { alex: point(9, 7), mia: point(10.5, 7), maple: point(-6.5, 6.6) };

// Replay the recorded 360 x 460 starter loop from check-apartment-trail
// with Maple asleep in front of the pillow at global (11.15, 8.86).
const pet = fitApartmentToViewport(createDefaultGameSave().pet, frame);
const starter = apartmentTestWorlds(load, frame, id => previewHomeRoom(pet, id));
const living = starter.livingRoom, offset = apartmentOffset('livingRoom');
const starterFloor = householdFloor(apartmentObjects(starter, 'livingRoom').objects);
const course = apartmentTrail(living, living.home, 'livingRoom', starter);
const lens = trailLens('livingRoom', frame.width, frame.height, false, frame.width);
const loop = [[222,470],[266,466],[246,475],[229,489],[186,506],[144,492],[104,485],
  [85,464],[82,428],[91,373],[98,308],[108,289],[129,280],[144,301],[149,346],
  [148,397],[145,451],[146,504],[142,545]].map(([x,y]) => lens.read({ x: x - 196, y: y - 407 }));
const dog = point(11.15 - origin.x, 8.86 - origin.z);
const fixed = [point(0, -5), point(-6, -1), dog];
const starterLoops = [loop, [...loop].reverse()].map(line => ({
  from: 'livingRoom', to: 'livingRoom', scenePoint: p => translated(p, offset),
  travel: course.plan(undefined, smoothStroke(line), frame.width, lens).result.beats[0].native,
  grid: starterFloor, world: living, clearance: apartmentClearance(starter, living.catScale), fixed,
}));

// Sweep the two centres together, including between frame endpoints.
function sweptGap(a, b, p, q) {
  const x = a[0] - p[0], z = a[2] - p[2];
  const dx = b[0] - q[0] - x, dz = b[2] - q[2] - z;
  const t = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x + t * dx, z + t * dz);
}

const globalPoint = p => point(p[0] + origin.x, p[2] + origin.z);
const grounded = p => Math.abs(p[1] - FLOOR_Y) < 1e-6;
function checkLegs(legs, scenePoint, world, clearance, context, rooms = worlds) {
  const source = trailMap(world).world;
  for (let leg of legs) {
    const remote = PLAN_ROOMS.find(room => leg.supportId?.startsWith(room.id + ':'));
    const solid = remote ? trailMap(rooms[remote.id]).world : source;
    if (remote) {
      const local = p => translated(scenePoint(p),apartmentOffset(remote.id),-1);
      leg = { ...leg, path: leg.path.map(local), stepTo: leg.stepTo && local(leg.stepTo) };
    }
    if (leg.kind === 'hop') {
      assert.ok(catFlightClear(leg.path[0], leg.path.at(-1), leg.arcHeight, solid, true), context + ' unsafe arc');
      if (leg.stepTo) assert.ok(catTopWalkClear(leg.path.at(-1), leg.stepTo, solid), context + ' unsafe catch');
    } else for (let i = 1; i < leg.path.length; i++) {
      const a = leg.path[i - 1], b = leg.path[i];
      if (leg.animation === 'crawl') assert.ok(catCrawlClear(a, b, solid), context + ' unsafe crawl');
      else if (leg.supportId) assert.ok(catTopWalkClear(a, b, solid), context + ' unsafe step');
      else assert.ok(clearance.clear(globalPoint(scenePoint(a)), globalPoint(scenePoint(b))), context + ' unsafe floor segment');
    }
  }
}

const furnished = apartmentClearance(worlds, worlds.bedroom.catScale);
const times = [], ticks = [], searches = [];
function simulate({ from, to, travel, scenePoint, fixed, grid = floor, world = worlds[from], clearance = furnished },
  fps, positions, goals, label, mode = goals ? 'crossing' : 'blocked') {
  const context = [from, to, label, fps + ' FPS', mode].join(' ');
  const release = mode === 'reopening', climb = mode === 'climb';
  const dt = 1 / fps;
  const destination = scenePoint(travel.path.at(-1));
  let step = fixed ? () => fixed : traffic(home(from), positions, release ? {} : goals);
  const supports = legs => Array.from(legs).filter(l => l.kind === 'hop' && !grounded(l.path.at(-1))).map(l => l.supportId);
  let released = false, retried = false, retryAt = 0, detours = 0;
  const cache = legs => legs.map(leg => ({ ...leg, costs: catPathCosts(leg.path, leg.paces) }));
  let legs = cache(travel.legs);
  checkLegs(legs, scenePoint, world, clearance, context);
  let local = travel.path[0], cat = scenePoint(local), lanes = step(cat, 0);
  let passage, elapsed = 0, slowest = 1, peak = 0, minimum = Infinity;
  const deadline = (travel.duration + TRAIL_PATIENCE + 5) * fps;
  for (let i = 0; i < deadline; i++) {
    if (release && !released && passage?.speed === 0 && passage.delay > .6) {
      step = traffic(cat, positions, goals);
      released = true;
    }
    if (i >= retryAt && detours < 8 && passage?.speed === 0 && passage.delay > .45) {
      retryAt = i + fps * 1.2;
      retried = true;
      const before = performance.now();
      // Match the native actor. A blocked launch or a narrow apartment
      // aisle can use the full search on the first attempt.
      const detour = catTrailDetour(grid, legs, elapsed, local, lanes.slice(0, 3),
        apartmentOffset(from), world.catScale, world);
      searches.push(performance.now() - before);
      if (mode === 'blocked') assert.equal(detour, undefined, context);
      if (mode === 'detour') assert.ok(detour, context + ' detour unavailable');
      if (detour) {
        assert.ok(gap(detour.path[0], local) < 1e-6, context + ' must start at stopped pose');
        detours++;
        if (climb) {
          const remaining = legs.slice(catMotionSample(legs, elapsed).index);
          assert.deepEqual(supports(detour.legs), supports(remaining), context + ' skipped a perch');
        } else {
          const keep = fixed ? 5 : 40;
          assert.ok(travel.path.slice(-keep).every((p, i) => p === detour.path.at(i - keep)), context + ' changed trail after rejoining');
        }
        checkLegs(detour.legs, scenePoint, world, clearance, context);
        travel = detour;
        legs = cache(travel.legs);
        elapsed = 0;
        passage = undefined;
      }
    }
    const start = performance.now();
    const next = step(cat, dt);
    const before = performance.now();
    passage = catRunPassage(passage, legs, elapsed, dt, next, scenePoint, local, true);
    times.push(performance.now() - before);
    const rate = passage?.speed ?? 1;
    elapsed += dt * rate;
    local = catMotionSample(legs, elapsed).position;
    const end = scenePoint(local);
    ticks.push(performance.now() - start);
    slowest = Math.min(slowest, rate);
    peak = Math.max(peak, gap(cat, end) * fps);
    assert.ok(peak <= CAT_GALLOP_SPEED + 1e-6, context + ' sped up to ' + peak);
    if (grounded(end)) assert.ok(clearance.free(globalPoint(end)), context + ' through furniture');
    else assert.ok(gap(cat, end) * fps <= jump.horizontalSpeed * world.catScale + 1e-6, context + ' airborne speed');
    for (let j = 0; j < 3; j++) minimum = Math.min(minimum, sweptGap(cat, end, lanes[j], next[j]));
    // Household walkers brake at .59 m. The cat yields earlier to a fixed blocker.
    assert.ok(minimum >= (goals ? .59 : .65), context + ' crossed a resident, gap ' + minimum);
    cat = end;
    lanes = next;
    if (!rate && passage.held > TRAIL_PATIENCE) {
      assert.ok(mode === 'blocked' && retried && gap(cat, positions[label]) < .8, context + ' unexpected blockage');
      return minimum;
    }
    if (elapsed >= travel.duration) {
      if (release) assert.ok(released, context + ' never yielded');
      if (climb) {
        assert.ok(detours && detours <= 2 && Math.hypot(...cat.map((v, k) => v - destination[k])) < .001,
          context + ' failed to detour to the shelf');
        return minimum;
      }
      assert.ok(goals || mode === 'detour' && retried, context + ' passed a blocked door');
      assert.ok(peak > 2 && gap(cat, destination) < .001, context + ' missed endpoint');
      if (mode === 'distant') {
        assert.ok(minimum > 1 && (label === 'maple' || slowest === 1), context + ' braked for a distant reservation');
      } else assert.ok(slowest < .9 && minimum < 1.01, context + ' missed crossing');
      for (const id of Object.keys(goals ?? {})) assert.ok(gap(lanes[residents.indexOf(id)], positions[id]) > 2, id + ' did not move');
      return minimum;
    }
  }
  assert.fail(context + ' deadlock');
}

for (const fps of [30, 60, 120].filter(wanted)) {
  const gaps = [];
  for (const id of residents) {
    // Cross the two trails in perpendicular directions, then let a stalled
    // resident leave the bedroom doorway before the timeout.
    // Start the slower walker a stride beyond the doorway so she reaches
    // the crossing at the same time as the faster approach.
    const crossing = door('bedroom');
    if (id === 'mia') crossing[2] += .65;
    gaps.push(simulate(east, fps, { ...waiting, [id]: crossing }, { [id]: [3.3, 6.6] }, id));
    gaps.push(simulate(south, fps, { ...waiting, [id]: point(-1, 3.3) }, { [id]: [6, 3.3] }, id, 'distant'));
    gaps.push(simulate(south, fps, { ...waiting, [id]: point(.3, 3.3) }, { [id]: [6, 3.3] }, id));
    gaps.push(simulate(south, fps, { ...waiting, [id]: door('bedroom') }, { [id]: [1.4, .4] }, id, 'reopening'));
    gaps.push(simulate(south, fps, { ...waiting, [id]: point(3.3, 4) }, undefined, id, 'detour'));
    for (const route of [east, south]) {
      gaps.push(simulate(route, fps, { ...waiting, [id]: door(route.from) }, undefined, id));
      gaps.push(simulate(route, fps, { ...waiting, [id]: door(route.to) }, undefined, id));
    }
  }
  gaps.push(simulate(south, fps, { alex: point(-1, 3.3), mia: point(10.5, 7), maple: point(6, .9) },
    { alex: [6, 3.3], mia: [6, 6], maple: [1, .6] }, 'all'));
  for (const route of starterLoops) gaps.push(simulate(route, fps, undefined, undefined, 'starter Maple', 'detour'));
  console.log(fps + ' FPS, ' + gaps.length + ' runs, minimum separation ' + Math.min(...gaps).toFixed(3) + ' m');
}
// The two taps stay the same as the shelf and its lamp move together.
// Replay at four frame rates so approach braking can stop on either side
// of a grid line. A blocked shared footfall may need a walk between hops.
function suiteRoute(x, z, turn) {
  const base = worlds.livingRoom;
  const object = id => base.objects.find(o => o.modelId === id);
  const shelf = object('shelfWood'), sofa = object('sofaBlueClassic');
  const [u, y, v] = shelf.position;
  const target = transformRoomObject(shelf, [u + x, y, v + z], shelf.heading + turn * Math.PI / 2);
  const moved = moveRoomSupportGroup(base.objects, shelf, target, [object('lampTableCeramic').instanceId]);
  const world = x ? { ...base, objects: base.objects.map(o => moved.find(p => p.instanceId === o.instanceId) ?? o) } : base;
  const rooms = { ...worlds, livingRoom: world };
  const course = apartmentTrail(world, world.home, 'livingRoom', rooms);
  const marker = item => course.perches.find(p => p.id === item.instanceId);
  const drawing = course.plan(course.plan(undefined, [marker(sofa)], 360), [marker(shelf)], 360);
  const travel = drawing.result.beats[0].native;
  assert.ok(!drawing.result.trimmed && travel.legs[1].supportId === sofa.instanceId &&
    travel.legs.at(-1).supportId === shelf.instanceId);
  return { drawing, travel, world, rooms, grid: householdFloor(apartmentObjects(rooms, 'livingRoom').objects),
    from: 'livingRoom', to: 'livingRoom', scenePoint: p => translated(p, offset),
    clearance: apartmentClearance(rooms, world.catScale) };
}
if (wanted('corners')) {
  const offset = apartmentOffset('livingRoom');
  const local = p => translated(p, offset, -1);
  const mid = point(3.6,3.4), start = point(3.6,1.4);
  for (const [degrees, minimum] of [[30,1.2],[45,1.2],[60,1.2],[90,1.2],[105,1.1],[120,.90],[135,.8],[150,.6],[155,.45],[160,.40],[165,.35]]) {
    const angle = degrees*Math.PI/180;
    const end = point(3.6 + 2*Math.sin(angle), 3.4 + 2*Math.cos(angle));
    const ink = [start,mid,end].map(p => projectWorld(local(p),frame.width));
    const result = createApartmentRoute(worlds,'livingRoom',local(start)).plan(ink);
    assert.ok(!result.trimmed && result.beats.length);
    const travel = result.beats[0].native;
    let previous = local(start), speed = Infinity, miss = Infinity;
    for (let i=1; i<=travel.duration*120; i++) {
      const now = catMotionSample(travel.legs,i/120).position;
      miss = Math.min(miss,gap(now,local(mid)));
      if (i>=60 && i<=(travel.duration-.5)*120) speed = Math.min(speed,120*gap(previous,now));
      previous = now;
    }
    console.log(degrees+'° open corner, minimum m/s',speed.toFixed(3),'vertex gap m',miss.toFixed(3));
    assert.ok(speed >= minimum && miss < .2 && gap(previous,local(end)) < .001);
  }
}

if (wanted('layouts')) {
  const first = [], shared = [];
  for (const layout of [[0, 0, 0], [.35, 0, 0], [1, 0, 0], [1.65, 0, 0], [2, .35, 1], [2.4, .45, 2],
    [2.9, .7, 1], [2.35, 3.2, 1], [3, 3.35, 2], [.35, 0, 2]]) {
    const route = suiteRoute(...layout);
    const [, up, down] = route.travel.legs;
    for (const fps of [15, 30, 60, 120]) {
      const block = (contact, name) => simulate({
        ...route, fixed: [route.scenePoint(contact), point(-7, -6), point(-8, -3)],
      }, fps, undefined, undefined, layout + ' ' + name, 'climb');
      first.push(block(up.path[0], 'takeoff'));
      if (down.animation === 'jumpOff') shared.push(block(down.path[1], 'shared landing'));
    }
  }
  assert.equal(first.length, 40);
  assert.equal(shared.length, 28);
  console.log(first.length, 'blocked takeoffs and', shared.length, 'blocked shared landings, minimum gaps',
    Math.min(...first).toFixed(3), Math.min(...shared).toFixed(3), 'm');
}
const p95 = values => values.sort((a, b) => a - b)[Math.floor(values.length * .95)].toFixed(3);
if (times.length) console.log(objects.length, 'objects, plans (ms)', plans.map(t => t.toFixed(1)), times.length,
  'frames, Node p95 (ms) passage', p95(times), 'household + passage + locomotion', p95(ticks), 'detour search', p95(searches));

// Drive the actual render callback through a sustained hold and a user
// release. The actor must report the stopped pose once and keep it there.
openSkin('orange');
if (wanted('actor')) for (const mode of ['manual', 'blocked', 'detour']) {
  const manual = mode === 'manual', bypass = mode === 'detour';
  resetCatActor();
  const { from, travel, scenePoint } = south;
  const blocker = bypass ? point(3.3, 4) : door('bedroom');
  const positions = { ...waiting, [bypass ? 'maple' : 'alex']: blocker };
  const trafficLanes = { value: traffic(home(from), positions)(home(from), 1 / 30) };
  const positionValue = { value: home(from) };
  const props = { active: true, world: worlds[from], apartmentOffset: apartmentOffset(from),
    readFloor: () => floor, trafficLanes, positionValue };
  render({ ...props, playback: idle });
  drawCat(0);
  const completed = [];
  const command = { ...props, playback: walking, activityKey: 'trail-1-0', travel,
    onRoomStepComplete: (key, p) => completed.push(scenePoint(p)) };
  render(command);
  let held = 0;
  for (let i = 0; i < 30 * (travel.duration + 25) && !completed.length; i++) {
    drawCat(1 / 30);
    assert.ok(gap(positionValue.value, blocker) > .65);
    if (actorState().passage?.speed === 0) held++;
    if (manual && held === 5) render({ ...command, stopTrail: true });
  }
  if (bypass) assert.ok(held <= 5 && actorState().detours && gap(actorState().routePath[0], travel.path[0]) > 1, 'never changed route around dog');
  else assert.ok(manual ? held >= 5 && held < 10 : held > 30 * (TRAIL_PATIENCE - 1) && actorState().passage.held > TRAIL_PATIENCE, 'unexpected hold ' + held);
  for (let i = 0; i < 5; i++) drawCat(1 / 30);
  assert.equal(completed.length, 1, 'one completion even if the UI has yet to clear the command');
  assert.ok(gap(positionValue.value, completed[0]) < .001);
  assert.ok(bypass ? gap(completed[0], home(south.to)) < .001 : gap(completed[0], blocker) < .8);
}
if (wanted('actor')) console.log('Verified manual and automatic doorway stops and a detour around Maple with the native actor.');

// Combine an uneven render clock with late route answers and several obstacles.
if (wanted('mixed')) for (const [latency, solve] of [
  [.08,0],[.30,0],[.08,.08],[.02,.15],[.02,.25],[.02,.40],[.15,.15],[.30,.40],
]) {
  const { from, travel, scenePoint } = south;
  const points = travel.path.map(scenePoint), costs = catPathCosts(points);
  const at = f => points[costs.findIndex(d => d >= f * costs.at(-1))];
  for (const [label, positions, goals, release] of [
    ['three blockers', { alex: at(.28), mia: at(.50), maple: at(.72) }],
    ['opposing walker and dog at corner', { ...waiting, alex: point(3.3,6.4), maple: at(.80) }, { alex: [3.3,2.2] }],
    ['office door reopens', { ...waiting, maple: at(.85) }, undefined, true],
  ]) {
    resetCatActor();
    delayCatPlans(latency, solve);
    const lanes = traffic(home(from), positions, goals);
    const trafficLanes = { value: lanes(home(from), 0) }, positionValue = { value: home(from) };
    const props = { active: true, world: worlds[from], apartmentOffset: apartmentOffset(from),
      readFloor: () => floor, trafficLanes, positionValue };
    render({ ...props, playback: idle });
    drawCat(0);
    const done = [];
    render({ ...props, playback: walking, activityKey: 'trail-1-0', travel,
      onRoomStepComplete: (_, p) => done.push(scenePoint(p)) });
    let time = 0, held = 0, slow = 0, revision = 0, minimum = Infinity, peak = 0;
    const steps = [1/30, 1/60, 1/120, 1/15, 1/60];
    for (let i=0; time<35 && !done.length; i++) {
      const dt = steps[i % steps.length], before = positionValue.value, last = trafficLanes.value;
      time += dt;
      trafficLanes.value = lanes(before, dt);
      if (release && held >= 1) trafficLanes.value[2] = waiting.maple;
      drawCat(dt);
      const now = positionValue.value, state = actorState();
      if (state.passage?.speed === 0) held += dt;
      const speed = gap(now, before)/dt;
      if (speed < .6) slow += dt;
      peak = Math.max(peak, speed);
      for (let j=0; j<3; j++) {
        const a = last[j], b = trafficLanes.value[j];
        if (gap(a,b) < 1) minimum = Math.min(minimum, sweptGap(before,now,a,b));
      }
      assert.ok(furnished.clear(globalPoint(before),globalPoint(now)), label + ' through furniture');
      if (state.detours !== revision) {
        revision = state.detours;
        checkLegs(actorRouteLegs(),scenePoint,worlds[from],furnished,label);
      }
    }
    console.log(label, latency + ' s dispatch, ' + solve + ' s solving', {time,held,slow,revision,minimum,peak});
    assert.ok(done.length === 1 && gap(done[0],home(south.to)) < .001, label + ' missed finish');
    assert.ok(minimum >= .59 && peak <= CAT_GALLOP_SPEED+1e-6 && peak > 3.2, label);
    assert.ok(slow < 3 && time < travel.duration + 4, label + ' crept through the detour');
    assert.equal(actorState().localDetours, 0, label + ' exhausted retries in a previous aisle');
    assert.ok(release ? held >= 1 && held < 1.3 : revision > 0 && held < 1, label + ' stalled');
  }
}

// Measure actual render callback positions across each moving join.
if (wanted('sprint') || wanted('chair')) {
  const { from, travel, scenePoint } = south;
  const points = travel.path.map(scenePoint), costs = catPathCosts(points);
  const tests = wanted('sprint') ? [.28,.35,.42,.50,.58,.70,.72,.78,.80,.90].map(fraction => ({ fraction })) : [];
  if (wanted('chair')) {
    const office = worlds.office, chair = office.objects.find(o => o.modelId === 'chairOfficeMain');
    for (const [x,z] of [[.9,.15],[.65,.15],[.5,.4],[.65,.65],[.9,.8],[.8,1.1]]) {
      const moved = transformRoomObject(chair, [x,chair.position[1],z], chair.heading + Math.PI/2);
      const rooms = { ...worlds, office: { ...office, objects: office.objects.map(o => o === chair ? moved : o) } };
      const clearance = apartmentClearance(rooms,worlds[from].catScale);
      const grid = householdFloor(apartmentObjects(rooms,from).objects);
      assert.ok(points.every(p => clearance.free(globalPoint(p))), 'chair obstructs the original line');
      tests.push({ fraction: .90, grid, clearance, chair: [x,z] });
    }
  }
  for (const { fraction, grid = floor, clearance = furnished, chair } of tests) {
    const corner = fraction > .72;
    const blocker = points[costs.findIndex(d => d >= fraction * costs.at(-1))];
    resetCatActor();
    const trafficLanes = { value: traffic(home(from), { ...waiting, maple: blocker })(home(from), 1/30) };
    const positionValue = { value: home(from) };
    const props = { active: true, world: worlds[from], apartmentOffset: apartmentOffset(from),
      readFloor: () => grid, trafficLanes, positionValue };
    render({ ...props, playback: idle });
    drawCat(0);
    const completed = [];
    render({ ...props, playback: walking, activityKey: 'trail-1-0', travel,
      onRoomStepComplete: (_, p) => completed.push(scenePoint(p)) });
    let previous = positionValue.value, speed = 0, peak = 0, joined = false, minimum = Infinity;
    for (let i=0; i<30*(travel.duration+(corner ? 4.5 : 1.5)) && !completed.length; i++) {
      drawCat(1/30);
      const now = positionValue.value, state = actorState(), next = gap(now,previous)*30;
      minimum = Math.min(minimum, sweptGap(previous,now,blocker,blocker));
      assert.ok(clearance.clear(globalPoint(previous),globalPoint(now)) && minimum >= .73, 'unsafe sprint at ' + fraction);
      assert.notEqual(state.passage?.speed, 0, 'stopped at ' + fraction);
      if (state.detours && !joined) {
        console.log('Maple at', fraction, chair ?? '', 'join m/s', speed.toFixed(2), next.toFixed(2));
        assert.ok(speed > (corner ? .45 : 1.5) && Math.abs(next-speed) < .25, 'speed discontinuity at ' + fraction);
        const route = actorRouteLegs();
        assert.ok(route.length);
        checkLegs(route,scenePoint,worlds[from],clearance,'sprint at '+fraction);
        joined = true;
      }
      peak = Math.max(peak,next);
      speed = next;
      previous = now;
    }
    assert.ok(joined && actorState().detours === 1 && peak > 3.4 && peak <= CAT_GALLOP_SPEED+1e-6);
    assert.ok(completed.length === 1 && gap(completed[0],home(south.to)) < .001, 'late finish at ' + fraction);
  }
}

// Climb the sofa and the bookcase in the starter living room while people
// get in the way. Play it through the native actor, as the user sees it.
if (wanted('finish') || wanted('furniture') || wanted('arrivals') || wanted('apartment') || wanted('pivot') || wanted('circuit')) {
  const perch = id => course.perches.find(p => p.id === id);
  const ink = p => projectWorld(p, frame.width);
  const start = point(1.7, 1.5), aside = point(-.2, .3);
  const drawn = apartmentTrail(living, start, 'livingRoom', starter);
  const sofa = drawn.plan(undefined, [ink(start), perch('starter-sofa')], 360);
  const down = drawn.plan(sofa, [perch('starter-sofa'), ink(aside)], 360);
  const both = drawn.plan(down, [ink(aside), perch('starter-shelf')], 360);
  const away = [point(0, -6), point(-7, -6), point(-8, -3)];
  const scene = p => translated(p, offset);
  const ends = d => d.result.beats[0].native.legs.filter(leg => leg.kind === 'hop').map(leg => [scene(leg.path[0]), scene(leg.path.at(-1))]);
  const [[launch], [, landing]] = ends(both);
  assert.equal(both.result.jumps, 3);

  function play(label, drawing, lanesAt, { expect = 'reached', stopAt, detour, wait = 0, rooms = starter, ridge, onMetrics, latency = 0, fps = 30, shelfY, timeout = 45, reader } = {}) {
    resetCatActor();
    const planning = [];
    delayCatPlans(latency,0,ms => planning.push(ms));
    const travel = drawing.result.beats[0].native, goal = travel.path.at(-1);
    const trafficLanes = { value: lanesAt(0, scene(travel.path[0])) }, positionValue = { value: scene(travel.path[0]) };
    const world = rooms.livingRoom;
    const layout = householdFloor(apartmentObjects(rooms, 'livingRoom').objects);
    const props = { active: true, world: { ...world, home: travel.path[0] }, apartmentOffset: offset,
      readFloor: () => layout, trafficLanes, positionValue };
    render({ ...props, playback: idle });
    drawCat(0);
    const completed = [];
    const command = { ...props, playback: walking, activityKey: 'trail-1-0', travel, onRoomStepComplete: (key, p) => completed.push(p) };
    render(command);
    const clearance = apartmentClearance(rooms, world.catScale);
    let revision = -1, planted = 0, frames = 0, slowFloor = 0, slowShelf = 0, onShelf = 0;
    let slow = 0, streak = 0, longest = 0;
    let minimum = Infinity, held = 0, peak = 0, stopped = false, before = positionValue.value;
    for (let i = 0; i < fps * timeout && !completed.length; i++) {
      frames++;
      const lastLanes = trafficLanes.value;
      trafficLanes.value = lanesAt(i / fps, before);
      drawCat(1 / fps);
      const now = positionValue.value, state = actorState();
      // The centre can clear a sleeve while the head swings into it
      // during the linked landing turn. Measure the actual head joint.
      if (reader && gap(now,reader)<.65 && now[1]<.85 && gap(trafficLanes.value[1],reader)<.01) {
        const head = actorBones().head;
        const clearance = gap(scene([head[12],head[13],head[14]]),reader);
        assert.ok(clearance > .40,label+' turned into the reader at '+i/fps+' s, gap '+clearance);
      }
      // Include pivots and gathers on every surface, including the sofa.
      // A vertical jump with little horizontal travel still counts as motion.
      if (Math.hypot(gap(now,before),now[1]-before[1])*fps < .1) {
        slow += 1/fps;
        streak += 1/fps;
        longest = Math.max(longest, streak);
      } else streak = 0;
      if (grounded(now) && grounded(before) && gap(now,before)*fps < .1) slowFloor += 1/fps;
      if (shelfY !== undefined && Math.abs(now[1]-shelfY) < .001 && Math.abs(before[1]-shelfY) < .001) {
        onShelf += 1/fps;
        if (gap(now,before)*fps < .1) slowShelf += 1/fps;
      }
      if (ridge && state.detours && Math.abs(state.position[1] - ridge.max[1]) < .001) {
        const pads = actorBones();
        // Measure the GLB sole centres independently of the route root.
        let loaded = 0;
        for (const name of ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw']) {
          const m = pads[name];
          const foot = translated([0,1,2].map(k => m[12+k] + .079*m[4+k] - .098*m[8+k]), offset, -1);
          if (Math.abs(foot[1] - ridge.max[1]) > .004) continue;
          assert.ok(ridge.collisionBoxes.some(({ min, max }) => Math.abs(max[1]-ridge.max[1]) < .015 &&
            [0,2].every(k => foot[k] >= min[k] && foot[k] <= max[k])), label + ' unsupported paw ' + foot);
          loaded++;
        }
        if (loaded === 4) planted++;
      }
      if (state.detours !== revision) {
        revision = state.detours;
        const active = actorRouteLegs();
        assert.ok(active.length, label + ' has no active route');
        checkLegs(active, scene, world, clearance, label, rooms);
      }
      if (grounded(state.position)) assert.ok(clearance.free(globalPoint(now)), label + ' through furniture');
      else assert.ok(gap(now, before) * fps <= jump.horizontalSpeed * world.catScale + 1e-6, label + ' airborne speed');
      for (let j = 0; j < 3; j++) {
        const a = lastLanes[j], b = trafficLanes.value[j];
        // Some fixtures add or remove a blocker instantly. Only sweep real steps.
        minimum = Math.min(minimum, gap(a,b) > 1 ? gap(now,b) : sweptGap(before,now,a,b));
      }
      peak = Math.max(peak, gap(now, before) * fps);
      if (actorState().passage?.speed === 0) held++;
      if (stopAt && held >= stopAt * fps && !stopped) { stopped = true; render({ ...command, stopTrail: true }); }
      before = now;
    }
    const context = label + ', gap ' + minimum.toFixed(2) + ' m, held ' + (held / fps).toFixed(2) + ' s, ' + actorState().detours + ' detours';
    assert.equal(completed.length, 1, context + ' hangs');
    const reached = Math.hypot(...goal.map((v, k) => v - completed[0][k])) < .02;
    assert.equal(reached, expect === 'reached', context + (reached ? ' reached the finish' : ' gave up'));
    assert.ok(minimum >= .49 && peak <= CAT_GALLOP_SPEED + 1e-6, context + ' walked through someone or teleported, ' + peak);
    assert.ok(held / fps >= wait && held / fps < TRAIL_PATIENCE + 2 + wait, context);
    if (ridge) assert.ok(planted && held <= 5, context + ' no quick four-paw transfer');
    if (detour) assert.ok(actorState().detours > 0, context + ' never changed route');
    if (stopAt) assert.ok(stopped && held / fps < stopAt + .2, context + ' ignored Stop');
    onMetrics?.(minimum, frames / fps, slowFloor, planning, onShelf, slowShelf, slow, longest);
    console.log(context);
    return held / fps;
  }
  const stands = p => () => [p, away[1], away[2]];
  const leaves = (p, seconds) => t => t < seconds ? [p, away[1], away[2]] : away;
  const normal = suiteRoute(0, 0, 0), rotated = suiteRoute(3, 3.35, 2);
  // The exact finish cannot be bypassed. Someone who has completed
  // their job can step clear while their partner is still on the way.
  if (wanted('finish')) for (const id of ['alex','mia','maple']) for (const fps of [8,30,60,120]) {
    const destination = scene(aside);
    const grid = householdFloor(apartmentObjects(starter,'diningRoom').objects);
    const tasks = { alex:['diningRoom','look',-2,2], mia:['diningRoom','look',-2,2], maple:['diningRoom','wait'] };
    tasks[id] = ['livingRoom','wait'];
    const positions = { alex:point(2,-2), mia:point(2,-2), maple:scene(point(-1.5,1.3)), [id]:destination };
    const drawing = drawn.plan(undefined,[ink(start),ink(aside)],360);
    let plan = planScene(grid,{tasks,chapter:'afternoon',day:1},scene(start),positions,{locations:{},food:{}},{});
    if (id === 'maple') plan.trips.maple = { ...plan.trips.maple, activity:'sniff', goal:destination, path:[destination] };
    let playback = beginScene(plan), last = 0, requests = 0;
    if (id === 'maple') Object.assign(playback.actors.maple, {position:destination,done:false,ready:true,elapsed:0});
    const held = play('flag occupied by '+id+' at '+fps+' FPS',drawing,(t,cat) => {
      playback = advanceTrailScene(plan,playback,t-last,cat);
      last = t;
      if (playback.request && playback.request !== 'next') {
        if (playback.crowded) {
          assert.equal(playback.request,id);
          assert.ok(playback.actors[id].ready && (id === 'maple' || playback.actors[id].done));
          requests++;
        }
        ({ scene:plan, playback } = avoidOccupant(grid,plan,playback,playback.request,cat));
      }
      return residentLanes(plan,playback,residents.map(key => playback.actors[key].position));
    },{fps});
    assert.equal(requests,1);
    assert.ok(held < .25 && gap(playback.actors[id].position,destination) > .85);
    if (id === 'maple' && fps === 30) {
      // Interrupt sniffing only when the cat is about to run into
      // the dog. A near miss, a retreat or a distant cat can pass.
      for (const [distance,vx,dz,yieldNow] of [[.98,2,0,true],[.98,2,.35,false],[.98,-2,0,false],[1.5,2,0,false]]) {
        const state = beginScene(plan);
        const cat = point(destination[0]-distance,destination[2]+dz);
        const maple = {...plan.trips.maple,activity:'sniff',goal:destination,path:[destination]};
        Object.assign(state.actors.maple, {position:destination,done:false,ready:true,elapsed:0});
        state.cat={point:point(cat[0]-vx/fps,cat[2]),vx,vz:0};
        const frame=advanceTrailScene({...plan,trips:{...plan.trips,maple}},state,1/fps,cat);
        assert.equal(frame.request==='maple' && !!frame.crowded,yieldNow,'dog interrupted for the wrong approach');
      }
    }
    if (id !== 'maple' && fps === 30) {
      // Moving past the flag, heading away or approaching someone
      // still busy must not make them leave their station.
      for (const [done,vx,dz] of [[true,3,.65],[true,-3,0],[false,3,0],[true,3,0]]) {
        const state = beginScene(plan);
        const cat = point(destination[0]-1.6,destination[2]+dz);
        const trip = {...plan.trips[id],goal:destination,path:[destination]};
        Object.assign(state.actors[id], {position:destination,done,ready:true});
        state.cat={point:point(cat[0]-vx/fps,cat[2]),vx,vz:0};
        const frame=advanceTrailScene({...plan,trips:{...plan.trips,[id]:trip}},state,1/fps,cat);
        assert.equal(frame.request===id && !!frame.crowded,done && vx>0 && !dz,id+' moved for the wrong approach');
      }
    }
  }
  if (wanted('circuit')) {
    // Recorded sofa and bookcase taps, curved finger path to the island
    // and a tap on the desk. Continue past the old 65 m cutoff, through
    // three sets of doors and back onto the dining sofa.
    const lens = trailLens('livingRoom',361,453,true,360);
    const editor = apartmentTrail(normal.world,normal.world.home,'livingRoom',normal.rooms);
    const curve = [[256,430],[247,437],[238,441],[225,448],[215,452],[204,454],[194,455],
      [185,454],[176,451],[168,447],[157,441],[150,435],[143,428]];
    const rooms = ['livingRoom','livingRoom','kitchen','office','kidsRoom','bedroom','diningRoom'];
    const targets = [];
    let drawing, office;
    for (const stroke of [[[237,452]],[[256,430]],curve,[[112,394]],[[169,358]],[[259,367]],[[237,394]]]) {
      const ink = stroke.map(([x,y])=>lens.read({x:(x-196.5)/lens.scale,y:(y-406.5)/lens.scale}));
      drawing = editor.plan(drawing,ink,361,lens,true);
      const { result } = drawing, run = result.beats[0]?.native;
      assert.ok(!result.trimmed && run?.apartment === rooms[targets.length], 'cut short at ' + stroke.at(-1));
      targets.push(scene(run.path.at(-1)));
      if (run.apartment === 'office') office = drawing;
    }
    const route = drawing.result.beats[0].native;
    assert.ok(route.distance > 65 && drawing.result.jumps === 12);
    // In the night replay the cat reached the bed but the floor catch
    // was occupied. Exercise the exact end of that route independently
    // of how long the residents take to walk across the other rooms.
    const index = route.legs.findIndex(l => l.animation === 'jumpOff' && l.supportId?.startsWith('bedroom:'));
    const legs = route.legs.slice(index), drop = legs[0];
    assert.ok(index > 0 && drop.stepTo && drop.landingWalk && legs[1].initialRate);
    const path = legs.flatMap((leg,i) => leg.path.slice(i ? 1 : 0).concat(leg.stepTo ? [leg.stepTo] : []));
    const native = { ...route, legs, path, distance:path.reduce((s,p,i) => i ? s+gap(p,path[i-1]) : 0,0),
      duration:legs.reduce((s,l) => s+l.duration,0) };
    const bed = { ...drawing, result:{ ...drawing.result, beats:[{native}] } };
    const foot = scene(drop.path[1]), step = scene(drop.stepTo);
    const direction = Math.atan2(step[0]-foot[0],step[2]-foot[2]);
    const beyond = point(step[0]+.68*Math.sin(direction),step[2]+.68*Math.cos(direction));
    assert.ok(gap(foot,beyond) > .73 && gap(step,beyond) < .73);
    const obstacles = [[foot,24,.12],[step,30,.12],[beyond,60,.12]];
    // Sweep both sides of the catch, including behind the departing cat.
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      const spot=point(foot[0]+.35*Math.cos(a),foot[2]+.35*Math.sin(a));
      obstacles.push([spot,[15,30,60,120][i%4],[0,.12,.24][i%3]]);
    }
    for (const [spot,fps,latency] of obstacles) {
      const held = play('dog at bedroom landing '+spot.map(n=>n.toFixed(2))+', '+fps+' FPS',bed,() => [away[0],away[1],spot],
        { rooms:normal.rooms, fps, latency, detour:true });
      assert.ok(held < .4 && actorState().detours === 1, 'stalled on the bed or replanned the same catch twice');
    }
    // The device bridge charges for each read. A short supported step
    // must not search the combined path for a nearby point every frame.
    let scans = 0;
    const middle = String(Math.floor(route.path.length / 2));
    route.path = new Proxy(route.path, { get(points,key) {
      if (key === middle) scans++;
      return Reflect.get(points,key);
    } });
    // Vary the first stride across landing, approach and doorway entry.
    // A turn started just as the cat entered used to seal both exits.
    for (const [label, course, delay, count] of [
      ['six-room circuit',drawing,12,targets.length], ['island crossing',office,14,4],
      ['landing crossing',office,14.75,4], ['late crossing',office,15,4],
      ['door approach',office,15.5,4], ['door entry',office,16,4], ['inside door',office,16.25,4],
    ]) {
      const run = course.result.beats[0].native;
      let visited = 0, clock = 0, walkerProgress = 0;
      const crossing = traffic(scene(run.path[0]), {alex:point(-4.2,9.3), mia:away[1], maple:point(1.7,2.1)},
        {alex:[1.5,9.3], maple:[2,6]});
      const held = play(label, course, (t,cat) => {
        const goal = targets[visited];
        if (goal && Math.hypot(...goal.map((v,k) => v-cat[k])) < .1) visited++;
        const now = Math.max(0,t-delay);
        const lanes = crossing(cat,now-clock);
        walkerProgress = Math.max(walkerProgress, lanes[0][0] + 4.2);
        clock = now;
        return lanes;
      }, { rooms:normal.rooms, fps:24, latency:.12, timeout:run.duration + 13, onMetrics:(minimum,seconds,...rest) => {
        console.log('Circuit',run.distance.toFixed(1),'m,',seconds.toFixed(2),'s, stops visited',visited);
        assert.ok(seconds < run.duration + (course === office ? 5 : 12) && minimum >= .59);
        if (course === office) assert.ok(rest.at(-1) < 1.2, 'pivoted in place beside the island');
      } });
      assert.ok(held < 1 && visited === count, 'skipped a landing or stalled');
      assert.ok(walkerProgress > 1, label + ' left the walker frozen outside the door');
      if (delay >= 15.5) assert.equal(held, 0, label + ' blocked an already committed crossing');
    }
    assert.ok(scans <= 1, 'repeated scans of the complete apartment path: ' + scans);
  }
  if (wanted('apartment') || wanted('pivot')) {
    // Replay the four strokes recorded on the iPhone 15 overview.
    const lens = trailLens('livingRoom',361,453,true,360);
    const editor = apartmentTrail(normal.world,normal.world.home,'livingRoom',normal.rooms);
    const touches = [[237,452],[256,430],[177,459],[237,394]];
    let drawing;
    for (const [i,[x,y]] of touches.entries()) {
      const [a,b] = i < 2 ? [x,y] : touches[i-1];
      const stroke = Array.from({length:i < 2 ? 1 : 16},(_,j) => lens.read({
        x:(a+(x-a)*j/15-196.5)/lens.scale, y:(b+(y-b)*j/15-406.5)/lens.scale,
      }));
      drawing = editor.plan(drawing,stroke,361,lens,true);
    }
    const travel = drawing.result.beats[0].native;
    assert.ok(!drawing.result.trimmed && travel.apartment === 'diningRoom' && drawing.result.jumps >= 4);
    const launch = scene(travel.legs.filter(l => l.kind === 'hop').at(-1).path[0]);
    const shelfY = Math.max(...travel.path.map(p => p[1]));
    const metrics = (minimum,seconds,slowFloor,planning,onShelf,slowShelf,slow,longest) => {
      console.log('Dining sofa finish',seconds.toFixed(2),'s, planned',travel.duration.toFixed(2),'s, slow floor',slowFloor.toFixed(2),'s, shelf',onShelf.toFixed(2),'s, slow shelf',slowShelf.toFixed(2),'s');
      if (planning.length) console.log('Actor planner calls',planning.length,'max ms in Node',Math.max(...planning).toFixed(2));
      console.log('Below 0.1 m/s on all surfaces, total',slow.toFixed(2),'s, longest',longest.toFixed(2),'s');
      // Include pivots, braking and gathers. Never skip the drawn shelf.
      assert.ok(onShelf > 1 && onShelf < 2.6 && slowShelf < 1.6, 'shelf transfer stalled or skipped');
      assert.ok(longest < 1.2 && slow < 7, 'prolonged stop or repeated pauses on the apartment route');
      assert.ok(slowFloor < 4, 'long pause outside the furniture transfer');
      assert.ok(minimum >= .59 && seconds < travel.duration + 5, 'minimum gap '+minimum+' m, finish '+seconds+' s, planned '+travel.duration+' s');
    };
    // During a recorded replay a resident stood on the return point.
    // The turn is part of the drawing, but it is not the final destination.
    if (wanted('pivot')) {
      const turn = travel.legs.find((leg,i) => leg.turnDuration && !leg.supportId &&
        leg.kind === 'walk' && travel.legs[i-1]?.kind === 'walk');
      assert.ok(turn, 'expected a floor reversal on the way to the dining sofa');
      const apex = scene(turn.path[0]);
      for (const [x,z,fps] of [[0,0,30], [.2,-.18,15], [-.24,.1,60]]) {
        const obstacle = point(apex[0]+x,apex[2]+z);
        const held = play('resident on return '+[x,z]+' at '+fps+' FPS',drawing,stands(obstacle),
          { rooms:normal.rooms, shelfY, latency:.08, detour:true, fps, onMetrics:(minimum,...rest) => {
            metrics(minimum,...rest);
            assert.ok(minimum < 1.15, 'bypass erased the return instead of rounding its tip');
          } });
        assert.ok(held < .5, 'waited on an occupied turn');
      }
    }
    if (wanted('apartment')) {
      play('shelf to dining sofa without traffic',drawing,() => away,
        { rooms:normal.rooms, shelfY, onMetrics:metrics });
      // Let Maple approach the final takeoff using the household's own path,
      // gait, reservations and avoidance response as the cat comes around.
      const startDog = point(launch[0]+2,launch[2]+.5);
      // Also reveal the errand mid-sprint. A late crossing can block
      // the run-up or arrive after the cat already has a clear jump.
      // Fifty milliseconds either side of the late crossing can mean a
      // different launch or a clear original flight with no turn at all.
      for (const [startAt,fps,hidden,reroute] of [[14,30,false,true],[13.2,24,true,true],
        [13.55,30,true,true],[13.6,30,true,true],[13.65,30,true,false],[14.4,60,true,false],
        // The brake bottoms out at another pace on a slower clock. A
        // takeoff that stays clear must not cost a detour either.
        [13.6,24,true,true],[13.62,30,true,false]]) {
        const errand = traffic(scene(travel.path[0]), {alex:away[0],mia:away[1],maple:startDog},
          {maple:[launch[0],launch[2]]});
        let clock = 0, moved = 0;
        const waitingForDog = play('Maple sniffs by the dining sofa at '+startAt+' s, '+fps+' FPS',drawing,(t,cat) => {
          const time = Math.max(0,t-startAt);
          const lanes = hidden && t < startAt ? [away[0],away[1],startDog] : errand(cat,time-clock);
          clock = time;
          moved = Math.max(moved,gap(lanes[2],startDog));
          return lanes;
        }, { rooms:normal.rooms, shelfY, fps, latency:.08, detour:reroute, onMetrics:(...values) => {
          metrics(...values);
          assert.ok(values[3].length <= 12, 'repeated jump searches while Maple is crossing');
        } });
        assert.ok(moved > 1, 'Maple must actually walk during the run');
        assert.ok(waitingForDog < .25, 'waited for Maple to leave the launch');
        if (hidden) assert.equal(actorState().detours, reroute ? 1 : 0, 'unnecessary changes of launch');
      }
      for (const [x,z,fps,moving] of [[0,0,30],[.35,.2,30],[-.3,.35,30],[0,0,8],
        [0,0,30,true],[0,0,8,true],[.15,-.1,60,true],[-.15,.1,120,true]]) {
        const dog = point(launch[0]+x,launch[2]+z);
        const lanes = t => [away[0],away[1],moving ? point(dog[0]+.30*Math.sin(t*1.6),dog[2]) : dog];
        const held = play('shelf to dining sofa with '+(moving?'moving ':'')+'dog '+[x,z]+' at '+fps+' FPS',drawing,lanes,
          { rooms:normal.rooms, latency:.08, detour:true, fps, shelfY, onMetrics:metrics });
        assert.ok(held < 1);
      }
    }
  }
  const ridge = normal.world.objects.find(o => o.modelId === 'sofaBlueClassic');
  const reading = planScene(normal.grid, { tasks: { alex: ['diningRoom','wait'], mia: ['livingRoom','book'],
    maple: ['diningRoom','wait'] }, chapter: 'afternoon', day: 1 }, scene(normal.travel.legs[1].path.at(-1)),
    { ...waiting, alex: away[0], mia: scene(point(.6,-1.3)), maple: away[2] }, { locations: {}, food: {} }, {});
  const sitter = reading.trips.mia.support;
  assert.ok(sitter && reading.trips.mia.sit.cushion);
  if (wanted('arrivals')) for (const [x,z,delay,latency = 0] of [
    [1,1.3,0],[1,1.3,.3],[1.2,1.1,0],[1,1,0,.12],[1,1,.3,.12],[1,1,0,.30],[1,1,.3,.30],
  ]) {
    const agenda = { tasks: { alex:['diningRoom','wait'], mia:['livingRoom','book'], maple:['diningRoom','wait'] },
      chapter:'afternoon', day:1 };
    const position = scene(point(x,z));
    let plan = planScene(normal.grid,agenda,scene(normal.travel.path[0]),
      { alex:away[0], mia:position, maple:away[2] },{ locations:{}, food:{} },{});
    let playback = beginScene(plan), clock = delay;
    const held = play('Mia arrives '+[x,z,delay]+' with '+latency+' s dispatch',normal.drawing,(t,cat) => {
      if (t < delay) return [away[0],position,away[2]];
      playback = advanceTrailScene(plan,playback,t-clock,cat);
      clock = t;
      if (playback.request && playback.request !== 'next')
        ({ scene:plan, playback } = avoidOccupant(normal.grid,plan,playback,playback.request,cat));
      return residentLanes(plan,playback,residents.map(id => id === 'maple' ? playback.actors[id].position :
        residentPoint(plan.trips[id],playback.actors[id],id)));
    },{rooms:normal.rooms,latency});
    assert.ok(held <= latency + .08 && actorState().detours <= 1,
      'choose a clear takeoff and backrest before the reader sits down');
  }
  if (wanted('furniture')) {
    for (const [label, occupant] of [['reading on sofa', sitter], ['deeper on sofa', scene(point(-1.58,-.19))]]) {
      play(label, normal.drawing, t => t > 2.9 ? [away[0], occupant, away[2]] : away,
        { rooms: normal.rooms, detour: true, ridge, reader: occupant });
    }
    const lateReader = scene(point(-1.58,-.19));
    for (const fps of [30,60,120]) {
      play('reader gets up before second jump '+fps, normal.drawing,
        t => t>2.9 && t<3.35 ? [away[0], lateReader, away[2]] : away,
        { rooms: normal.rooms, reader: lateReader, fps });
    }
    for (const [label, occupant] of [['near reader', sitter], ['far reader', scene(point(-1.47,.87))]]) {
      assert.ok(play(label + ' already seated', normal.drawing, stands(occupant),
        { rooms: normal.rooms, detour: true }) < .25);
    }
    play('middle cushion blocked, use the far end and backrest', normal.drawing, stands(scene(point(-1.44,-.03))),
      { rooms: normal.rooms, detour: true, ridge });
    play('suite, Alex on first takeoff', normal.drawing, stands(scene(point(-.869, .690))),
      { rooms: normal.rooms, detour: true });
    play('suite, Alex on shared landing', rotated.drawing, stands(scene(point(-.213, 1.178))),
      { rooms: rotated.rooms, detour: true });
    const shelfEnd = scene(normal.travel.path.at(-1));
    assert.ok(normal.travel.legs.at(-1).kind === 'walk');
    play('suite, shelf occupied beyond the landing', normal.drawing, stands(shelfEnd),
      { rooms: normal.rooms, expect: 'stopped', wait: TRAIL_PATIENCE - .1 });
    play('sofa, clear', sofa, () => away);
    play('sofa, person on the takeoff', sofa, stands(launch), { detour: true });
    play('sofa and bookcase, person on the first takeoff', both, stands(launch), { detour: true });
    play('sofa and bookcase, dog beside the takeoff', both, () => [away[0], away[1], [launch[0], FLOOR_Y, launch[2] + .45]], { detour: true });
    play('sofa and bookcase, person leaves the shared landing', both,
      leaves([landing[0] + .1, FLOOR_Y, landing[2]], 9));
    // The finish is taken for good. End safely where the cat is waiting.
    const finish = scene(sofa.result.beats[0].native.path.at(-1));
    play('sofa, seat taken', sofa, stands(finish), { expect: 'stopped', wait: TRAIL_PATIENCE - .1 });
    play('sofa, seat taken, Stop', sofa, stands(finish), { expect: 'stopped', stopAt: 1 });
    // Several times longer than the old limit, but the way opens in the end.
    play('sofa, seat free after nine seconds', sofa, leaves(finish, 9), { wait: 3 });
    // Hold on the cushion until the floor below is free, and obey Stop there.
    const rest = apartmentTrail(living, sofa.result.beats[0].native.path.at(-1), 'livingRoom', starter);
    const descent = rest.plan(undefined, [perch('starter-sofa'), ink(aside)], 360);
    const [[top, floorSpot]] = ends(descent);
    assert.ok(top[1] > FLOOR_Y + .1 && floorSpot[1] === FLOOR_Y);
    assert.ok(play('off the sofa, landing busy', descent, stands(floorSpot), { detour: true }) < .25);
    // A synchronous reroute now leaves after one frame. Exercise Stop
    // both with an answer queued for that frame and with JS still busy.
    play('off the sofa, Stop before joining', descent, stands(floorSpot), { expect: 'stopped', stopAt: 1/30 });
    play('off the sofa, landing busy, Stop', descent, stands(floorSpot), { expect: 'stopped', stopAt: .06, latency: .12 });

    // Actual errands across the run-up. The first one for Maple used to end
    // the trail after several short waits.
    let waits = 0, crossings = 0;
    for (const id of residents) for (const [x, z] of [[-1.8, 0], [-1.8, .4], [0, 1.2], [0, -1.2]]) {
      const from = [launch[0] + x, FLOOR_Y, launch[2] + z];
      const tasks = Object.fromEntries(residents.map(who => [who, who === id
        ? ['livingRoom', id === 'maple' ? 'sniff' : 'look', launch[0] - x, launch[2] - z] : ['livingRoom', 'wait']]));
      let scenePlan = planScene(starterFloor, { tasks, chapter: 'afternoon', day: 1 }, scene(start),
        { alex: away[0], mia: away[1], maple: away[2], [id]: from }, { locations: {}, food: {} }, {});
      let playback = beginScene(scenePlan), clock = 0;
      waits += play('sofa, ' + id + ' walks across from ' + x + ', ' + z, sofa, (t, cat) => {
        playback = advanceTrailScene(scenePlan, playback, t - clock, cat);
        clock = t;
        if (playback.request && playback.request !== 'next')
          ({ scene: scenePlan, playback } = avoidOccupant(starterFloor, scenePlan, playback, playback.request, cat));
        return residentLanes(scenePlan, playback, residents.map(who => who === 'maple' ? playback.actors[who].position :
          residentPoint(scenePlan.trips[who], playback.actors[who], who)));
      }, { onMetrics(minimum) {
        assert.ok(minimum >= .59, 'unsafe crossing for ' + id);
        if (minimum < 1) crossings++;
      } });
      assert.ok(actorState().detours <= 2, 'repeatedly replanned for the same walker');
    }
    assert.ok(crossings >= 2 && waits < 3, 'expected close live crossings with little waiting, held ' + waits);
  }
}

if (wanted('transfers')) {
  const { rotate } = load('@/utils/native-room-physics');
  const normal = suiteRoute(0,0,0);
  const legs = normal.travel.legs.slice(2);
  const seat = legs[0].path[0];
  const base = normal.world;
  const blocker = point(-1.44,-.21);
  for (let i=0; i<4; i++) {
    const yaw = i*Math.PI/2, turn = p => rotate(p, yaw);
    const world = { ...base, objects: base.objects.map(o => transformRoomObject(o,turn(o.position),o.heading+yaw)) };
    const plan = legs.map(leg => ({ ...leg, path: leg.path.map(turn) }));
    const occupied = [turn(blocker)];
    const sofa = world.objects.find(o => o.modelId==='sofaBlueClassic');
    const detour = catTrailDetour(floor,plan,.01,turn(seat),occupied,undefined,world.catScale,world);
    assert.ok(detour && detour.legs.filter(l=>l.kind==='hop').length===2, 'missing sofa transfer at '+i);
    assert.equal(detour.legs[0].supportId,sofa.instanceId);
    assert.ok(Math.abs(detour.legs[0].path[1][1]-sofa.max[1])<.001);
    assert.deepEqual(detour.path.at(-1),plan.at(-1).path.at(-1));
    for (const leg of detour.legs) {
      if (leg.kind==='hop') assert.ok(catFlightClear(...leg.path,leg.arcHeight,trailMap(world).world,true));
      assert.ok(sweptGap(leg.path[0],leg.path.at(-1),occupied[0],occupied[0])>=.5);
    }
    assert.equal(catTrailDetour(floor, plan, .01,turn(seat),[],undefined,world.catScale,world),undefined);
    assert.equal(catTrailDetour(floor, plan, (plan[0].turnDuration??0)+.5,catMotionSample(plan,(plan[0].turnDuration??0)+.5).position,
      occupied,undefined,world.catScale,world),undefined, 'no redirect in flight');
  }
  // Enter the living room from another room. Both the motion path and
  // furniture names now differ from the local climb graph.
  for (const from of ['bedroom','diningRoom','kitchen']) {
    const origin = apartmentOffset(from), delta = translated(offset, origin, -1);
    const move = p => translated(p, delta);
    const plan = legs.map(l => ({ ...l, path: l.path.map(move), supportId: 'livingRoom:' + l.supportId }));
    const result = catTrailDetour(floor,plan,.01,move(seat),[translated(blocker,offset)],origin,base.catScale,worlds[from]);
    assert.ok(result && result.legs.filter(l => l.kind === 'hop').length === 2, 'missing remote transfer from '+from);
    assert.ok(result.legs.every(l => l.supportId?.startsWith('livingRoom:')));
    assert.ok(gap(result.path[0],move(seat)) < 1e-6 && gap(result.path.at(-1),plan.at(-1).path.at(-1)) < 1e-6);
    // A later room can reuse a local furniture ID. The remote solver
    // must not rename that untouched leg or round-trip its coordinates.
    const tail = { ...legs.at(-1), path: [plan.at(-1).path.at(-1), move(legs.at(-1).path[0])] };
    const extended = catTrailDetour(floor,[...plan,tail],.01,move(seat),[translated(blocker,offset)],origin,base.catScale,worlds[from]);
    assert.equal(extended.legs.at(-1).supportId,tail.supportId);
    assert.deepEqual(extended.legs.at(-1).path,tail.path);
  }
  console.log('Verified four sofa orientations, clear routes and committed flights.');
}

// Block both sides of the furniture, then fill the top as well. A low
// seat lacks the height for the ears even if its legs are far apart.
if (wanted('transfers')) {
  const { playRoom, playOptions } = load('@/scripts/native/apartment-play/room');
  const { catPacedPath, catWalkTiming } = load('@/utils/native-cat-locomotion');
  for (const name of ['underTable','underChair','onChair']) {
    const world = playOptions(playRoom(name)).nativeWorld, scale = world.catScale;
    const support = world.objects[0], [x,,z] = support.position, y = support.max[1];
    const at = (u,v) => point(x+u,z+v);
    const path = catPacedPath([at(1.1,-1.15),at(1.1,1.15)],scale,true);
    const legs = [{ kind:'walk', path, trailLength:2.3, ...catWalkTiming(path,scale,'run',undefined,false,'gallop') }];
    const obstacles = [at(1.1,0),at(-1.3,0),at(1.95,0)];
    const grid = householdFloor([]);
    const solve = room => catTrailDetour(grid,legs,0,path[0],obstacles,undefined,scale,room);
    const over = solve(world);
    assert.deepEqual(Array.from(over.legs, l => l.animation ?? l.kind), ['walk','jumpOn','jumpOff','walk']);
    const load = { ...support, modelId:'shelfWood', instanceId:'load', supportId:support.instanceId,
      collisionBoxes:undefined, min:[x-.62,y+.01,z-.62], max:[x+.62,y+.85,z+.62], position:[x,y+.01,z] };
    const under = solve({ ...world, objects:[...world.objects,load] });
    if (name === 'onChair') assert.equal(under,undefined);
    else assert.deepEqual(Array.from(under.legs, l => l.animation ?? l.kind), ['walk','crawl','walk']);
    for (const route of [over,under].filter(Boolean)) {
      assert.ok(gap(route.path.at(-1),path.at(-1)) < 1e-6 && grounded(route.path.at(-1)));
      for (const leg of route.legs) for (let i=1;i<leg.path.length;i++)
        for (const q of obstacles) assert.ok(sweptGap(leg.path[i-1],leg.path[i],q,q) >= .65);
    }
  }
  console.log('Verified jump, crawl and low-seat exclusion with both floor lanes occupied.');
}
