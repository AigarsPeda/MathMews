import { skinVertices } from './cat-skin-vertices.mjs';
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';
import { delayCatPlans, actorBones, actorRouteLegs, actorState, startDuringFrame, drawCat, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';

// Run everything, or selected sections in one process (e.g. dogFlag eight replay extension): 30, 60, 120 (FPS), actor, mixed, corners, eight, replay, reversal, wallFinish, dogFlag, freehand, chair, sprint, furniture, arrivals, apartment, pivot, circuit, finish, transfers or layouts.
const sections = process.argv.slice(2);
const wanted = name => !sections.length || sections.includes(String(name));
const load = createGameLoader();
const { createDefaultGameSave } = load('@/utils/game-storage');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { apartmentTrail, trailLens, trailStartHeading } = load('@/utils/cat-trail/apartment-trail');
const { smoothStroke, trailMap } = load('@/utils/cat-trail/drawn-trail');
const { catCrawlClear, catFlightClear, catTopWalkClear } = load('@/utils/native-cat-clearance');
const { apartmentClearance, apartmentFlightClear } = load('@/utils/apartment-route');
const { fitApartmentToViewport } = load('@/utils/room-pack');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { moveRoomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { projectWorld, unprojectFloor, FLOOR_Y } = load('@/utils/native-room-world');
const { createApartmentRoute } = load('@/utils/cat-trail/apartment-route');
const jump = load('@/constants/cat-jump.json');
const { CAT_GALLOP_SPEED } = load('@/utils/native-cat-gaits');
const { skidDustPose } = load('@/utils/native-cat-skid');
const { catMotionSample, catPathCosts, catWalkTiming } = load('@/utils/native-cat-locomotion');
const { catRunPassage, catTrailDetour, residentLanes, trailDeparture, TRAIL_PATIENCE } = load('@/utils/native-cat-traffic');
const { catFloorFree, catFloorRoute, householdFloor, planScene, residents } = load('@/utils/household');
const { advanceTrailScene, avoidOccupant, beginScene, makeRoomForTrail, residentPoint, TRAIL_DEPARTURE_SECONDS } = load('@/utils/household-motion');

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
if (sections.length===1 && wanted('grid')) {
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
const cache = legs => legs.map(leg => ({ ...leg, costs: catPathCosts(leg.path, leg.paces) }));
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
      const [from, to] = leg.path;
      if (leg.animation === 'jumpOff' && grounded(to)) {
        // A drop can land in the aisle beyond the editor's placement square.
        // Check the whole flight, then the actual floor under the first step.
        const room = remote ?? PLAN_ROOMS.find(r => gap(apartmentOffset(r.id), scenePoint(point(0, 0))) < .001);
        const global = p => [p[0] + room.x, p[1], p[2] + room.z];
        assert.ok(apartmentFlightClear(global(from), global(to), solid.catScale), context + ' through wall');
        assert.ok(catFlightClear(from, to, leg.arcHeight, solid, true, room), context + ' unsafe drop');
        assert.ok(clearance.free(global(to)), context + ' blocked landing');
        if (leg.stepTo) assert.ok(clearance.clear(global(to), global(leg.stepTo)), context + ' unsafe run-out');
      } else {
        assert.ok(catFlightClear(from, to, leg.arcHeight, solid, true), context + ' unsafe arc');
        if (leg.stepTo) assert.ok(catTopWalkClear(to, leg.stepTo, solid), context + ' unsafe catch');
      }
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
      } else if (mode === 'early') {
        // The faster cat clears Alex and Maple before they step in.
        if (label === 'maple') assert.ok(slowest === 1 && minimum > .73 && minimum < 1.01, context);
        else assert.ok(slowest > .95 && minimum > 1.1 && minimum < 1.2, context);
      } else if (mode === 'check') {
        assert.ok(slowest > .6 && slowest < .9 && minimum > 1 && minimum < 1.2, context);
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
    // Keep the original approaches, then move the resident one stride
    // closer so each arrives at the crossing during the sprint.
    if (id !== 'mia') gaps.push(simulate(east, fps, { ...waiting, [id]: door('bedroom') }, { [id]: [3.3, 6.6] }, id, 'early'));
    // Keep the original .65 m crossings. Include a short check for
    // both people and a closer crossing where Mia must have priority.
    const shifts = id === 'alex' ? [.1,.65] : id === 'mia' ? [.65,.8] : [.65];
    for (const shift of shifts) {
      const crossing = door('bedroom');
      crossing[2] += shift;
      const check = id === 'alex' && shift === .1 || id === 'mia' && shift === .65;
      gaps.push(simulate(east, fps, { ...waiting, [id]: crossing }, { [id]: [3.3, 6.6] }, id, check ? 'check' : 'crossing'));
    }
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
if (wanted('freehand')) {
  // Side-view screenshot, 31 Dec. Draw through both sofas and the shelf,
  // then carry the speed from the last drop around the left edge.
  openSkin('orange');
  const world = worlds.livingRoom;
  const view = trailLens('livingRoom',360,417,false,360,'livingRoom',false,{x:78.7,y:23.6});
  const screen = (x,y) => ({x:(x-311)*.6,y:(y-33)*.6-view.height/2});
  const start = unprojectFloor(view.read(screen(357,577)),FLOOR_Y,360);
  const course = apartmentTrail(world,start,'livingRoom',worlds);
  const line = [[341,395],[349,381],[377,356],[400,322],[446,288],[447,276],[437,258],
    [393,233],[363,224],[353,201],[348,173],[345,105],[282,178],[219,266],[166,350],
    [130,376],[92,389],[41,415],[29,421],[51,434],[83,448],[130,478],[175,494],[231,512]];
  for (const [fps,spacing] of [[30,7],[60,4],[120,3]]) {
    const samples = [];
    for (let i=1;i<line.length;i++) {
      const [x,y]=line[i-1], dx=line[i][0]-x, dy=line[i][1]-y;
      const steps=Math.ceil(Math.hypot(dx,dy)/spacing);
      for (let j=0;j<steps;j++) samples.push(screen(x+dx*j/steps,y+dy*j/steps));
    }
    samples.push(screen(...line.at(-1)));
    const {result}=course.plan(undefined,smoothStroke(samples).map(view.read),view.size,view,false,view);
    assert.ok(!result.trimmed && result.blocked===undefined);
    const travel=result.beats[0].native;
    const tops=travel.legs.filter(leg=>leg.animation==='jumpOn');
    const id=(room,model)=>worlds[room].objects.find(o=>o.modelId===model).instanceId;
    assert.deepEqual(Array.from(tops,t=>t.supportId),[id('livingRoom','sofaBlueClassic'),
      id('livingRoom','shelfWood'),'diningRoom:'+id('diningRoom','sofaCreamCloud')]);
    const [a,b]=travel.legs[0].path;
    resetCatActor();
    render({world,active:true,playback:idle,trailAnchor:a,initialPosition:a,initialHeading:Math.atan2(b[0]-a[0],b[2]-a[2])});
    drawCat(0);
    const done=[];
    render({world,active:true,playback:walking,activityKey:'trail-1-0',travel,
      onRoomStepComplete:(_,p)=>done.push(p)});
    const down = travel.legs[travel.legs.indexOf(tops[1])+2];
    assert.ok(down.animation==='jumpOff' && !down.turnDuration,'planted an extra pivot at the shelf edge');
    let waiting=0, longest=0, heading;
    let prior=a, slowest=Infinity, peak=0, entry=0, exit=0, landed=0, outward=0, firstSlide=0;
    for (let i=0;i<(travel.duration+2)*fps && !done.length;i++) {
      drawCat(1/fps);
      const state=actorState(), p=state.position, speed=gap(prior,p)*fps;
      prior=p;
      // During a landing turn the feet are busy even when the centre
      // barely advances. Count only quiet frames between the two jumps.
      const turnSpeed=Math.abs(Math.atan2(Math.sin(state.heading-heading),Math.cos(state.heading-heading)))*fps;
      heading=state.heading;
      const shelf=Math.abs(p[1]-down.path[0][1])<.001;
      waiting=shelf && speed<.1 && turnSpeed<.3 ? waiting+1/fps : 0;
      longest=Math.max(longest,waiting);
      if (landed<tops.length) {
        const target=tops[landed].path.at(-1);
        if (gap(p,target)<.1 && Math.abs(p[1]-target[1])<.05) landed++;
        continue;
      }
      const x=311+view.show(projectWorld(p,360)).x/.6;
      if (x<85) {
        assert.equal(state.gait,'run','dropped out of the running gait during the turn');
        slowest=Math.min(slowest,speed);
        peak=Math.max(peak,state.skid?.yaw ?? 0);
        const {chest,pelvis}=actorBones();
        outward=Math.max(outward,(chest[12]-pelvis[12])*Math.cos(state.heading)-
          (chest[14]-pelvis[14])*Math.sin(state.heading));
      } else if (x<225 && !peak) {
        entry=Math.max(entry,speed);
        firstSlide=Math.max(firstSlide,-(state.skid?.yaw ?? 0));
      }
      else if (peak) exit=Math.max(exit,speed);
    }
    console.log('Freehand',fps,'Hz entry / apex / exit m/s and slide °',
      ...[entry,slowest,exit,peak*180/Math.PI].map(v=>v.toFixed(2)));
    console.log('Longest still interval on shelf (s)',longest.toFixed(3));
    assert.ok(longest>0 && longest<.26,'paused on shelf');
    assert.equal(landed,3,'missed a furniture landing');
    assert.ok(entry>2.9 && Number.isFinite(slowest) && slowest>1.7 && exit>2.8);
    assert.ok(firstSlide>.08 && firstSlide<peak,'failed to change leads between the two bends');
    assert.ok(peak>.38 && peak<.5 && outward>.12,'the hips did not slide outwards after the drop');
    assert.ok(done.length===1 && gap(done[0],travel.legs.at(-1).path.at(-1))<.001,
      'missed finish '+JSON.stringify([done,prior,travel.legs.at(-1).path.at(-1)]));
  }
  // An aligned drop shares its first floor step with the landing. The
  // shorter path needs new slide windows after that protected step.
  const sofa=course.perches.find(p=>p.id===world.objects.find(o=>o.modelId==='sofaBlueClassic').instanceId);
  const floorRun=createApartmentRoute(worlds,'livingRoom',sofa.at);
  const route=floorRun.plan([sofa.at,point(1,2.5),point(-2,2.5)].map(p=>projectWorld(p,360)));
  const travel=route.beats[0].native, [drop,run]=travel.legs;
  assert.ok(!route.trimmed && drop.stepTo && run.initialRate && run.cutWindows?.[0][0]>0);
  const [a,b]=drop.path;
  resetCatActor();
  render({world,active:true,playback:idle,trailAnchor:a,initialPosition:a,initialHeading:Math.atan2(b[0]-a[0],b[2]-a[2])});
  drawCat(0);
  render({world,active:true,playback:walking,activityKey:'trail-1-0',travel});
  let slide=0;
  for(let i=0;i<60*(travel.duration+1);i++) {
    drawCat(1/60);
    const yaw=Math.abs(actorState().skid?.yaw ?? 0);
    if(i/60<drop.duration+.4) assert.equal(yaw,0,'slid while landing');
    slide=Math.max(slide,yaw);
  }
  assert.ok(slide>.37 && slide<.56 && gap(actorState().position,point(-2,2.5))<.001);
  console.log('Slide after a running landing, degrees',(slide*180/Math.PI).toFixed(2));
}
if (wanted('wallFinish') || wanted('replay')) {
  openSkin('orange');
  const coat = skinVertices('orange');
  const world = worlds.diningRoom;
  // The short diagonal walk ends with a sideways adjustment, without
  // entering the gallop's braking steps. Check both hind feet at rest.
  for (const [x,z,wall,axis,offset=0] of [
    [3,-1,6.65,0],[2,-1,0,2],[6,-2,6.65,0],[3,-2.8,0,2],[3,-3.3,0,2],
    [6,-2,6.65,0,-.08125],[6,-2,6.65,0,.08125],
    [3.4,-3.3,0,2,-.4],[3.4,-3.3,0,2,.4],
  ]) {
    const start = point(x-origin.x,z-origin.z), touch = [...start];
    const edge = wall - (axis === 0 ? origin.x : origin.z);
    touch[axis] = edge;
    touch[2-axis] += offset;
    const plan = createApartmentRoute(worlds,'diningRoom',start);
    const travel = plan.plan([start,touch].map(p=>projectWorld(p,360))).beats[0].native;
    const flag = travel.path.at(-1);
    if (gap(start,flag)>2) {
      // The final few centimetres should travel along the wall. A
      // straight approach with only the body turned slides sideways.
      const last = travel.path.at(-2);
      assert.ok(Math.abs(last[axis]-flag[axis])<.25*gap(last,flag),'missed the wall tangent');
      assert.ok(!offset || (flag[2-axis]-last[2-axis])*offset>0,'turned against the stroke');
    }
    // A landing probe can skip lookahead for gaze and skids. Compare
    // both sides of the time when the wrists take the final load.
    for (const left of [0,.10,.289,.29,.291,.42,.55,.72]) {
      const t = Math.max(0,travel.duration-left);
      const full = catMotionSample(travel.legs,t);
      const probe = catMotionSample(travel.legs,t,true);
      assert.ok(gap(full.position,probe.position)<1e-8 && gap(full.ahead,probe.ahead)<1e-8,
        'braking probe changed the predicted stance');
    }
    // At 50 Hz the last support exchange can fall between the checks
    // at 30 and 60 Hz. Keep this case for the perpendicular approach.
    const rates = x===3 && z===-1 ? [20,30,50,60,120] : [20,30,60,120];
    for (const fps of rates) {
      const props = {world,active:true,initialPosition:start,initialHeading:axis===0 ? Math.PI/2 : 0};
      resetCatActor();
      render({...props,playback:idle,trailAnchor:start});
      drawCat(0);
      render({...props,playback:walking,activityKey:'trail-1',travel});
      let margin=Infinity, reach=0, fastYaw=0, peakTurn=0;
      for(let i=0;i<fps*(travel.duration+.4);i++) {
        // The last two pairs can exchange support in a single slow
        // frame. Alternate 30/15 Hz to cover that handoff as well.
        const before = actorState().position;
        const previousHeading = actorState().heading;
        const dt = fps===20 ? (i%2 ? 1/30 : 1/15) : 1/fps;
        drawCat(dt);
        const state = actorState();
        if (state.elapsed > travel.duration-.8 && gap(state.position,before)/dt > 1.5) {
          const direction = Math.atan2(state.position[0]-before[0],state.position[2]-before[2]);
          fastYaw = Math.max(fastYaw,Math.acos(Math.cos(state.heading-direction)));
        }
        if (state.elapsed < travel.duration-.55) continue;
        const turn = state.heading-previousHeading;
        peakTurn = Math.max(peakTurn, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))/dt);
        const bones = actorBones();
        // A pad left behind the hips can stretch a leg parallel to
        // the wall and still pass the partition clearance check.
        for (const name of ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw']) {
          const paw = bones[name];
          reach = Math.max(reach,gap([paw[12],0,paw[14]],actorState().position));
        }
        coat(bones,(a,_,b)=>{margin=Math.min(margin,edge-(axis===0?a:b));});
      }
      const {heading,position,stopSlide} = actorState();
      const finalPose = actorBones();
      for (const [i,name] of ['L.rear.paw','R.rear.paw'].entries()) {
        const paw = finalPose[name];
        const across = (paw[12]-position[0])*Math.cos(heading)-(paw[14]-position[2])*Math.sin(heading);
        const side = (i ? 1 : -1)*across/world.catScale;
        assert.ok(side>0 && side<.36,'crossed or stretched a hind paw at the wall');
        if (stopSlide) assert.ok(Math.abs(side-.215)<.05,'failed to gather the slipping paws');
      }
      // The apartment's widest partition trim extends .1175 m on each side.
      if (gap(start,flag)>2) assert.ok(peakTurn < 3.7, 'abrupt wall turn at '+fps+' Hz, rad/s '+peakTurn);
      assert.ok(margin > .1175, 'wall finish clipped at '+fps+' Hz, margin '+margin);
      assert.ok(fastYaw < Math.PI/4, 'turned sideways too early in wall braking at '+fps+' Hz, yaw '+fastYaw);
      assert.ok(reach < 1.2*world.catScale, 'braking leg stretched at '+fps+' Hz, reach '+reach);
      console.log('Wall finish',fps,x,z,'trim clearance / paw reach mm',Math.round((margin-.1175)*1000),Math.round(reach*1000));
      assert.ok(gap(actorState().position,flag)<.001,'missed the wall flag');
    }
  }
}
if (wanted('eight') || wanted('busyEight') || wanted('firstTurn')) {
  // The actual 213 touch samples from a bedroom eight, a retrace and
  // a wall finish. The second lobe passes the same person three times.
  openSkin('orange');
  const frame = { width:370, height:464, sizeScale:roomObjectScale(370) };
  const pet = fitApartmentToViewport(createDefaultGameSave().pet,frame);
  const rooms = apartmentTestWorlds(load,frame,id=>({
    ...previewHomeRoom(pet,id),placedDecorations:[],placedToys:[],bedId:undefined,
  }));
  const lens = trailLens('bedroom',370,464,false,370,'bedroom',true);
  const samples = [[119,155]];
  function line(n,x,y) {
    const [a,b] = samples.at(-1);
    for(let i=1;i<=n;i++) samples.push([Math.round(a+(x-a)*i/n),Math.round(b+(y-b)*i/n)]);
  }
  line(8,67,103);
  line(11,4,18);
  for (let i=1;i<=86;i++) {
    const k=(i-1)%43;
    for (const step of k<5 || k>=38 ? [i-.5,i] : [i]) {
      const t=step*Math.PI/43;
      samples.push([Math.round(4-115*Math.sin(t)),Math.round(18-54*Math.sin(2*t))]);
    }
  }
  for(const segment of [[10,-60,-53],[8,-121,-10],[17,9,98],[17,-121,-10],
    [12,-36,65],[7,19,41],[16,-93,141]]) line(...segment);
  const stroke=samples.map(([x,y])=>({x:x/lens.scale,y:y/lens.scale}));
  const pencil=samples.map(([x,y])=>point(x,y));
  function inkDistance(p) {
    const {x,y}=lens.show(projectWorld(p,frame.width));
    const pixel=point(x*lens.scale,y*lens.scale);
    let nearest=Infinity;
    for (let j=1;j<pencil.length;j++)
      nearest=Math.min(nearest,sweptGap(pencil[j-1],pencil[j],pixel,pixel));
    return nearest;
  }
  const world=rooms.bedroom, offset=apartmentOffset('bedroom');
  const floor=householdFloor(apartmentObjects(rooms,'livingRoom').objects);
  const gate=apartmentTrail(world,world.home,'bedroom',rooms)
    .plan(undefined,[lens.read(stroke[0])],lens.size,lens).result.beats[0].native.path.at(-1);
  const course=apartmentTrail(world,gate,'bedroom',rooms);
  const ink=course.plan(undefined,smoothStroke(stroke).map(lens.read),lens.size,lens,false,lens);
  const flag=ink.result.beats[0].native.path.at(-1);
  const travel=course.replay(ink,flag).result.beats[0].native;
  // Measure the posed back, not just the root's planned heading. The
  // wall used to release the pelvis in one beat on the way out of the turn.
  for (const cadence of [[1/30], [1/60], [1/120], [.040,.025,.042,.025,.045,.043,.017,.057,.017,.055]]) {
    const skidContact={value:undefined};
    const props = {world,apartmentOffset:offset,active:true,readFloor:()=>floor,skidContact,
      trafficLanes:{value:[point(-4.51,7.64),point(1.16,-6.67),point(-5.1,7.38)]}};
    resetCatActor();
    render({...props,playback:idle,trailAnchor:flag,initialPosition:flag,initialHeading:travel.legs.at(-1).exitHeading});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1',readTrail:()=>travel});
    const kicks=[];
    let crouch=Infinity;
    let prior=flag, axis, peak=0, departure=0, t=0, distance=0, gateMiss=Infinity, slowest=Infinity;
    for (let i=0;t<2.5;i++) {
      const dt=cadence[i%cadence.length];
      drawCat(dt);
      t+=dt;
      const p=actorState().position;
      const step=gap(prior,p);
      assert.ok(step<3.51*dt,'replay jumped forward');
      if (t<.3) crouch=Math.min(crouch,actorBones().chest[13]-p[1]);
      if (skidContact.value) {
        const hit=skidContact.value, state=actorState();
        assert.ok(!state.stopPaws && state.sharpSlip>=.16 && step/dt>.45,'premature smoke');
        const paw=state.gaitContacts[state.skid.yaw<0 ? 3 : 2];
        assert.ok(paw && gap(translated(paw,offset),[hit.x,hit.y,hit.z])<.001,'smoke missed the outside paw');
        kicks.push({hit,t});
        skidContact.value=undefined;
      }
      if (!departure && gap(p,flag)>.1) departure=t;
      gateMiss=Math.min(gateMiss,gap(p,gate));
      if (t>=1.6 && t<2.4) {
        const {chest,pelvis}=actorBones();
        const yaw=Math.atan2(chest[12]-pelvis[12],chest[14]-pelvis[14]);
        if (axis!==undefined) peak=Math.max(peak,Math.acos(Math.cos(yaw-axis))*180/Math.PI);
        axis=yaw;
        distance+=step;
        slowest=Math.min(slowest,step/dt);
      }
      prior=p;
    }
    console.log('Replay launch / gate miss / first turn degrees / distance / minimum speed',
      cadence.length===1 ? 1/cadence[0] : 'irregular',departure,gateMiss,peak,distance,slowest);
    assert.ok(crouch<.18,'upright swivel at launch');
    console.log('Sharp cut smoke', kicks.map(k=>k.t.toFixed(2)));
    assert.ok(kicks.length>=1 && kicks.length<=3 && kicks.every(k=>k.t>1.65 && k.t<2.25));
    if (cadence.length===1 && cadence[0]===1/30) {
      // The first hairpin should produce two connected puffs. Check
      // the midpoint between their measured contacts on the floor.
      assert.equal(kicks.length,2);
      const [a,b]=kicks, x=(a.hit.x+b.hit.x)/2, z=(a.hit.z+b.hit.z)/2;
      const smoke=kicks.flatMap(({hit,t})=>[false,true].map((wake,i)=>skidDustPose(hit,b.t-t+.18,i,wake)));
      assert.ok(smoke.some(p=>p && p.opacity>.08 && Math.hypot(p.x-x,p.z-z)<.75*p.radius),'broken hairpin plume');
    }
    assert.ok(departure>0 && departure<.38 && gateMiss<.06,'delayed launch or missed replay start');
    assert.ok(distance>1.55 && slowest>1.75,'lost momentum on first turn');
    assert.ok(peak>0 && peak<(cadence.length===1 ? 19 : 30),'pelvis snapped out from wall');
  }
  if (sections.length===1 && wanted('firstTurn')) process.exit(0);
  // An idle resident can leave the line before the first crossing.
  // Keep the fixed obstacles too, including a person who cannot move.
  const at=translated(point(.8,1.1),offset), start=translated(flag,offset);
  const tasks={alex:['livingRoom','wait'],mia:['bedroom','wait'],maple:['diningRoom','wait']};
  const base=planScene(floor,{tasks,chapter:'afternoon',day:1},start,
    {alex:point(-4.51,7.64),mia:at,maple:point(-5.1,7.38)},{locations:{},food:{}},{});
  const before=beginScene(base);
  Object.assign(before.actors.mia,{position:at,ready:true,done:true});
  const path=travel.legs[0].path;
  const carrying={...base,trips:{...base.trips,mia:{...base.trips.mia,carrying:true}}};
  const coat=skinVertices('orange');
  const wall=PLAN_ROOMS.find(room=>room.id==='bedroom').left-origin.x;
  for (const busy of [carrying,{...base,night:true},{...base,topic:'talk'}])
    assert.equal(makeRoomForTrail(floor,busy,before,start,path,offset),undefined);
  assert.equal(makeRoomForTrail(floor,base,before,start,path.slice(0,1000),offset),undefined);
  for (const [x,z,fps,yielding] of [[1.1,-1.5,30],[.8,1.1,24],[.8,1.1,30],[.8,1.1,60],
    [.8,1.1,30,true],[.8,1.1,60,true]]) {
    const person=point(x,z);
    let household=yielding && makeRoomForTrail(floor,base,before,start,path,offset);
    if (yielding) assert.ok(household);
    const trafficLanes={value:[point(-4.51,7.64),translated(person,offset),point(-5.1,7.38)]};
    const skidTrack={value:undefined};
    const props={world,apartmentOffset:offset,trafficLanes,skidTrack,readFloor:()=>floor,active:true};
    resetCatActor();
    delayCatPlans(.08,.02);
    render({...props,playback:idle,trailAnchor:flag,initialPosition:flag,initialHeading:travel.legs.at(-1).exitHeading});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1',readTrail:()=>travel});
    let prior=flag, stopped=0, longest=0, closest=Infinity, miss=Infinity, done=0, deviation=0;
    // A turn in place can happen well away from the original blocker.
    // Measure travel through each sharp turn over the entire run.
    const steps = [], window = Math.round(fps*.4);
    let distance = 0, least = Infinity, slide = 0, previousDetour = 0, slowSlide = 0;
    const slides = [0,0,0,0];
    let trim=Infinity, wallSlide=0;
    for (let i=1;i<=fps*25;i++) {
      const oldPerson=household?.playback.actors.mia.position;
      if (household) {
        const cat=translated(prior,offset);
        const {scene}=household;
        const playback=advanceTrailScene(scene,household.playback,1/fps,cat);
        household=playback.request && playback.request!=='next'
          ? avoidOccupant(floor,scene,playback,playback.request,cat) : {scene,playback};
        trafficLanes.value=residentLanes(household.scene,household.playback,
          residents.map(id=>household.playback.actors[id].position));
      }
      drawCat(1/fps);
      const state=actorState(), p=state.position;
      if (!yielding && z>0 && p[0]+offset[0]-wall<.70) {
        // The detour returns to the wall with the opposite lead. Test
        // the posed whiskers and tail, not just the navigation circle.
        coat(actorBones(),x=>{trim=Math.min(trim,x-wall-.1175);});
        if (state.detours===3 && skidTrack.value) wallSlide+=1/fps;
      }
      skidTrack.value=undefined;
      if (household) {
        if (state.routeDuration-state.elapsed<.6 && steps.length) {
          const delta=state.heading-steps.at(-1).heading;
          assert.ok(Math.acos(Math.cos(delta))*fps<4.2,'snapped sideways at the wall');
        }
        const next=household.playback.actors.mia.position;
        assert.ok(gap(oldPerson,next)*fps<2,'resident teleported');
        assert.equal(state.detours,0,'shifted a loop after the resident stepped aside');
        closest=Math.min(closest,sweptGap(translated(prior,offset),translated(p,offset),oldPerson,next));
      } else closest=Math.min(closest,sweptGap(prior,p,person,person));
      miss=Math.min(miss,gap(p,gate));
      // Exclude the automatic run-up and forced detours around a fixed person.
      if (yielding && miss<.08) deviation=Math.max(deviation,inkDistance(p));
      const near=household ? gap(translated(p,offset),household.playback.actors.mia.position) : gap(p,person);
      stopped=near<1.6 && gap(p,prior)*fps<.05 ? stopped+1/fps : 0;
      longest=Math.max(longest,stopped);
      assert.ok(gap(p,prior)*fps<4,'jumped at a moving join');
      // The first loop already drifts on the unmodified stroke. Check
      // each of the two occupied turns independently.
      if (state.detours !== previousDetour) slide = 0;
      previousDetour = state.detours;
      slide = state.gait === 'run' && Math.abs(state.skid?.yaw ?? 0) > .35 ? slide+1/fps : 0;
      slides[state.detours] = Math.max(slides[state.detours] ?? 0,slide);
      if (z < 0 && Math.abs(state.skid?.yaw ?? 0) > .35 && gap(p,prior)*fps < .6) {
        assert.equal(state.gait,'run','planted the rear paws during a loaded reversal');
        slowSlide += 1/fps;
      }
      distance+=gap(p,prior);
      const old=steps[i-window-1];
      if (old && i>fps*1.5 && state.routeDuration-state.elapsed>.75 &&
          Math.cos(state.heading-old.heading)<.5) least=Math.min(least,distance-old.distance);
      steps.push({ heading:state.heading, distance });
      prior=[...p];
      if (i>fps*3 && state.elapsed>=state.routeDuration-.001) { done=i/fps; break; }
    }
    console.log(yielding?'Yielding eight':'Busy eight',x,z,fps,'duration / hold / clearance / gate',done,longest,closest,miss);
    assert.ok(done && gap(prior,flag)<.001 && miss<.08,'lost the replay gate or finish');
    assert.ok(closest>.82 && longest<.05,'stalled beside a resident');
    console.log('Least travel in a 60 degree turn over 400 ms',least,
      'longest continuous slide (s) by detour count, starting at zero',slides.slice(0,previousDetour+1));
    assert.ok(Number.isFinite(least) && least>.16,'turned in place on the bypass');
    if (yielding) {
      console.log('Maximum distance to the raw stroke in pixels',deviation);
      assert.ok(deviation<10,'widened a retrace into a loop');
      assert.ok(gap(household.playback.actors.mia.position,at)>1 && closest>.85);
      assert.ok(slides[0]>.45,'lost the sliding stride on the original line');
    } else if (z > 0) {
      console.log('Third bypass',fps,'Hz, sliding beside wall / trim clearance',wallSlide,trim);
      assert.ok(Number.isFinite(trim) && trim>0 && wallSlide>.15,'lost the wall skid or brushed the trim');
      assert.ok(least>.6,'lost momentum on the running reversal');
      assert.ok(slides[2]>.5 && slides[3]>.45,'lost a sliding stride on the two return loops');
    } else {
      console.log('Time sliding below 0.6 m/s with running gait (s)',slowSlide);
      assert.ok(slowSlide>.15,'did not exercise a slow sliding stride');
    }
  }
  // The next household activity can call the dog back just after the
  // launch reservation expires. Greet from the side of the lane.
  const departure=trailDeparture(travel,offset);
  for (const fps of [24,30,60]) {
    const dog=point(start[0]+.71,start[2]-.25);
    const maple={...base.trips.maple,activity:'greet',goal:dog,path:[dog]};
    const mia={...base.trips.mia,path:[point(1.16,-6.67)]};
    let scene={...base,trips:{...base.trips,mia,maple}}, playback=beginScene(scene);
    Object.assign(playback.actors.maple,{ready:true,done:true,heading:-1.84});
    const trafficLanes={value:[]};
    const props={world,apartmentOffset:offset,trafficLanes,readFloor:()=>floor,active:true};
    resetCatActor();
    render({...props,playback:idle,initialPosition:flag,trailAnchor:flag,initialHeading:travel.legs.at(-1).exitHeading});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1',readTrail:()=>travel});
    let cat=start, closest=Infinity, exit=0;
    for (let i=0;i<fps*3;i++) {
      const from=playback.actors.maple.position;
      if (i===Math.round(1.63*fps)) {
        scene={...scene,trips:{...scene.trips,maple:{...maple,goal:cat,path:[from,cat]}}};
        playback=beginScene(scene,playback);
      }
      playback=advanceTrailScene(scene,playback,1/fps,cat,undefined,undefined,undefined,
        i<fps*TRAIL_DEPARTURE_SECONDS ? departure : undefined);
      if (!i) assert.equal(playback.request,'maple','missed the dog at launch');
      if (playback.request && playback.request!=='next')
        ({scene,playback}=avoidOccupant(floor,scene,playback,playback.request,cat));
      const after=playback.actors.maple.position;
      trafficLanes.value=residentLanes(scene,playback,residents.map(id=>playback.actors[id].position));
      drawCat(1/fps);
      const next=translated(actorState().position,offset);
      closest=Math.min(closest,sweptGap(cat,next,from,after));
      assert.ok(gap(from,after)*fps<4 && gap(cat,next)*fps<4,'jumped at launch');
      cat=next;
      if (gap(cat,start)>2) { exit=(i+1)/fps; break; }
    }
    console.log('Second greeting',fps,'Hz, first 2 m / separation',exit,closest);
    assert.ok(exit>0 && exit<2.5 && closest>.59,'dog returned across the first stride');
  }
  // On the last crossing a dog walks towards the old greeting spot
  // beside a person. The replay ends on that same spot against a wall.
  for (const [fps,x,z] of [[24,2.9,2.1],[30,2.5,2.5],[60,2.5,2.5],[30,2.9,2.5],[30,2.2,2.8]]) {
    const dog=translated(point(x,z),offset), man=translated(point(1.9,1.6),offset);
    const maple={...base.trips.maple,activity:'greet',goal:start,path:[dog,start]};
    const alex={...base.trips.alex,goal:man,path:[man]};
    const mia={...base.trips.mia,path:[point(-5.1,7.38)]};
    let scene={...base,trips:{alex,mia,maple}}, playback=beginScene(scene);
    const trafficLanes={value:[]}, approachingFlag={value:undefined}, skidTrack={value:undefined};
    const props={world,apartmentOffset:offset,trafficLanes,approachingFlag,skidTrack,readFloor:()=>floor,active:true};
    resetCatActor();
    render({...props,playback:idle,initialPosition:flag,trailAnchor:flag,initialHeading:travel.legs.at(-1).exitHeading});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1',readTrail:()=>travel});
    let prior=start, held=0, closest=Infinity, done=0;
    let spine, torsoStep = 0, loaded = 0, marked = 0;
    let wristFlight = 0, lowestChest = Infinity;
    for (let i=0;i<fps*20;i++) {
      const before=playback.actors.maple.position, walker=playback.actors.alex.position;
      if (i>=12*fps) {
        playback=advanceTrailScene(scene,playback,1/fps,prior,undefined,undefined,undefined,undefined,approachingFlag.value);
        if (playback.request && playback.request!=='next')
          ({scene,playback}=avoidOccupant(floor,scene,playback,playback.request,prior));
        trafficLanes.value=residentLanes(scene,playback,residents.map(id=>playback.actors[id].position));
      }
      drawCat(1/fps);
      const state=actorState(), p=translated(state.position,offset), after=playback.actors.maple.position;
      assert.ok(gap(before,after)*fps<4 && gap(prior,p)*fps<4,'jumped during the greeting');
      if (state.stopPaws && state.routeDuration-state.elapsed < .20) {
        const bones = actorBones();
        const front = Math.min(bones['L.front.paw'][13],bones['R.front.paw'][13]);
        if (front > FLOOR_Y+.12*world.catScale) wristFlight+=1/fps;
        lowestChest = Math.min(lowestChest,bones.chest[13]-FLOOR_Y);
      }
      if (skidTrack.value) {
        assert.ok(gap(prior,p)*fps>.45 && !state.stopPaws && state.sharpSlip>.09,'marked without a sharp slide');
        const outside = actorBones()[state.skid.yaw<0 ? 'R.rear.paw' : 'L.rear.paw'];
        assert.ok(outside[13]-FLOOR_Y-.10*world.catScale<.011,'outside pad lifted above the skid mark');
        assert.ok(Math.abs(skidTrack.value[1]-FLOOR_Y)<.001 && gap(skidTrack.value,p)<.32,'mark left the cat');
        marked++;
        skidTrack.value=undefined;
      }
      // At the first hairpin the root can steer smoothly even when
      // gathering the hind legs causes the visible spine to snap.
      if (fps===30 && i<3*fps) {
        const {chest,pelvis}=actorBones();
        const axis=Math.atan2(chest[12]-pelvis[12],chest[14]-pelvis[14]);
        if (spine!==undefined && Math.abs(state.skid?.yaw ?? 0)>Math.PI/10) {
          torsoStep=Math.max(torsoStep,Math.acos(Math.cos(axis-spine)));
          loaded++;
        }
        spine=axis;
      }
      const nextWalker=playback.actors.alex.position;
      assert.ok(gap(walker,nextWalker)*fps<2,'resident jumped during the greeting');
      if (i>=12*fps) closest=Math.min(closest,sweptGap(prior,p,before,after),sweptGap(prior,p,walker,nextWalker));
      held=Math.max(held,state.passage?.held ?? 0);
      prior=p;
      if (i>fps*3 && state.elapsed>=state.routeDuration-.001) { done=(i+1)/fps; break; }
    }
    if (fps===30) assert.ok(loaded>=6 && torsoStep<21*Math.PI/180,
      'lost the slide or snapped the spine at the gate: '+loaded+' frames, '+torsoStep*180/Math.PI+' degrees');
    console.log('Outside paw arcs in seconds',marked/fps);
    console.log('Final wrist overlap seconds / chest height m',wristFlight,lowestChest);
    assert.ok(wristFlight<=.075 && lowestChest<.17,'floated above the last braking step');
    assert.ok(marked/fps>1 && marked/fps<4,'missing sharp skids or marking every stride');
    console.log('Greeting at wall',fps,'Hz, duration / hold / clearance',done,held,closest);
    assert.ok(done && gap(prior,start)<.001 && held<.3 && closest>.59,'greeting blocked the replay');
  }
  delayCatPlans(0,0);
}
// Use flag alone for the movement checks without the 20 traffic replays.
const flagOnly = sections.length===1 && wanted('flag');
if (wanted('eight') || wanted('extension') || flagOnly) {
  // Bedroom eight extended by edge panning to the kids' cabinet.
  // Keep the bends from the 460-point save, in apartment millimetres.
  const bends = [
    [3832,-5253],[2331,-5284],[114,-5642],[-1321,-5524],[-1740,-5337],[-1952,-4950],
    [-1847,-4500],[-1415,-3936],[-633,-3531],[-90,-3807],[133,-4622],[313,-7219],
    [563,-7642],[982,-7765],[1575,-7502],[2113,-6909],[2281,-6390],[2071,-5946],
    [469,-5643],[-1804,-5771],[-2042,-4264],[1430,-4527],[-2042,-4264],[289,-4384],
    [729,-5515],[617,-2529],[610,-2829],[-2572,-6352],[-4304,-4568],[-5930,-610],
    [-6120,110],[-6546,1223],
  ];
  const frame = {width:370,height:464,sizeScale:roomObjectScale(370)};
  const pet = fitApartmentToViewport(createDefaultGameSave().pet,frame);
  const rooms = apartmentTestWorlds(load,frame,id=>({
    ...previewHomeRoom(pet,id),placedDecorations:[],placedToys:[],bedId:undefined,
  }));
  const {readTrailRoute} = load('@/utils/cat-trail/saved-trail');
  const saved = readTrailRoute(rooms,'bedroom',{version:1,points:bends.map(([x,z])=>({at:point(x/1000,z/1000)}))});
  const world = rooms.bedroom, offset = apartmentOffset('bedroom');
  const course = apartmentTrail(world,saved.start,'bedroom',rooms);
  const result = course.solve(saved.points);
  const flag = result.beats[0].native.path.at(-1);
  assert.ok(!result.trimmed && gap(flag,saved.finish)<.005);
  const travel = course.replay({points:saved.points,result},flag).result.beats[0].native;
  const floor = householdFloor(apartmentObjects(rooms,'livingRoom').objects);
  const skidTrack={value:undefined}, skidContact={value:undefined};
  const props={world,active:true,apartmentOffset:offset,readFloor:()=>floor,skidTrack,skidContact};
  openSkin('orange');
  resetCatActor();
  render({...props,playback:idle,initialPosition:flag,trailAnchor:flag,initialHeading:travel.legs.at(-1).exitHeading});
  drawCat(0);
  let joins=0;
  render({...props,playback:walking,activityKey:'trail-extension',readTrail:()=>travel,
    onTrailJoin:key=>{ assert.equal(key,'trail-extension'); joins++; } });
  let prior=flag, slowest=Infinity, miss=Infinity, joined=0, marks=0, kicks=0, peak=0;
  let previousPads, raisedPad=0, slideFrames=0, broadside=0;
  let previousHeading=actorState().heading;
  for (let i=1;i<=40*30;i++) {
    drawCat(1/30);
    const state=actorState(), p=state.position, speed=30*gap(prior,p);
    if (joins && miss>.25) assert.ok(gap(p,saved.start)<.25,'announced the trail before reaching it');
    if (i<=16) {
      const turn=Math.acos(Math.cos(state.heading-previousHeading));
      assert.ok(turn<13*Math.PI/180,'snapped through the first turn at 30 Hz');
      previousHeading=state.heading;
    }
    if (i===6) assert.ok(gap(p,flag)>.10,'stationary reversal beside cabinet');
    if (i>=6 && i<=13) assert.ok(speed>.90,'stalled between lateral push and first stride');
    // Measure the rendered axis against actual travel, including the
    // exit where the hips used to align with the path too early.
    if (Math.abs(state.skid?.yaw ?? 0)>Math.PI/6) {
      const {chest,pelvis}=actorBones();
      const axis=Math.atan2(chest[12]-pelvis[12],chest[14]-pelvis[14]);
      const tangent=Math.atan2(p[0]-prior[0],p[2]-prior[2]);
      // Keep the hips extended through collection. A lateral angle
      // alone also passes when the hindquarters sink into a sit.
      assert.ok(chest[13]-pelvis[13] < .14*world.catScale,'sat back during the skid');
      slideFrames++;
      if (Math.sign(state.skid.yaw)*Math.sin(axis-tangent)>.64) broadside++;
    }
    // Check both swings, including the first airborne crossover and
    // the staggered push-off into the running pose.
    if (i<=13) {
      const bones=actorBones();
      const pads=['L.rear.paw','R.rear.paw'].map(name=>{
        const paw=bones[name];
        return [paw[12],paw[13]-FLOOR_Y,paw[14]];
      });
      const lead=state.turnAngle<0 ? 1 : 0;
      if (previousPads) pads.forEach((pad,j)=>{
        const limit=i>=10 && j===lead ? .14 : .15;
        assert.ok(gap(previousPads[j],pad)<limit,`hind ${j} snapped at launch frame ${i}`);
      });
      if (i>=9) raisedPad=Math.max(raisedPad,pads[lead][1]);
      if (i===13) assert.ok(raisedPad>.05,'lead hind dragged through launch');
      previousPads=pads;
    }
    if (state.elapsed>.8 && state.routeDuration-state.elapsed>.8) slowest=Math.min(slowest,speed);
    if (state.routeDuration-state.elapsed < .80) {
      // The outside wrist used to cross 9 cm under the belly as the
      // chest turned towards the flag. Measure the rendered toes.
      const bones=actorBones();
      const left=bones['L.front.paw'], right=bones['R.front.paw'];
      const span=(right[12]-left[12])*Math.cos(state.heading)-(right[14]-left[14])*Math.sin(state.heading);
      assert.ok(span>.075,'wrists crossed at the flag: '+span);
    }
    if (gap(p,saved.start)<miss) { miss=gap(p,saved.start); joined=speed; }
    if (skidTrack.value) {
      const paw=actorBones()[state.skid.yaw<0 ? 'R.rear.paw' : 'L.rear.paw'];
      assert.ok(paw[13]-FLOOR_Y-.10*world.catScale<.011);
      peak=Math.max(peak,gap(skidTrack.value,[paw[12],0,paw[14]]));
      marks++;
      skidTrack.value=undefined;
    }
    if (skidContact.value) {
      assert.ok(state.sharpSlip>=.16 && speed>.45 && !state.stopPaws);
      assert.ok(Math.abs(state.skid.yaw)>.45,'smoke on the shallow approach to a door');
      kicks++;
      skidContact.value=undefined;
    }
    assert.ok(speed<3.51,'extension skipped a stride');
    prior=p;
    if (state.elapsed>=state.routeDuration-.001) break;
  }
  assert.equal(joins,1,'announce the start once, even on a self-crossing replay');
  console.log('Extended replay minimum / join speed / gate miss / marks / kicks / max paw gap',slowest,joined,miss,marks,kicks,peak);
  console.log('Extended replay broadside / loaded samples',broadside,slideFrames);
  assert.ok(slideFrames>25 && broadside>slideFrames/2,'straightened before recovering grip');
  assert.ok(gap(prior,flag)<.005 && miss<.075 && joined>1.5 && slowest>1,'lost momentum between rooms');
  assert.ok(marks>30 && kicks>4 && peak<=.101*world.catScale,'lost contact with the slide');
  // An upload after the first command frame used to skip most of the
  // launch pivot. Measure actual root rotation with two late frames.
  resetCatActor();
  let heading=travel.legs.at(-1).exitHeading;
  render({...props,playback:idle,initialPosition:flag,trailAnchor:flag,initialHeading:heading});
  drawCat(0);
  render({...props,playback:walking,activityKey:'trail-late-start',readTrail:()=>travel});
  for (const dt of [1/60,.095,1/30,.12,...Array(12).fill(1/30)]) {
    drawCat(dt);
    const next=actorState().heading;
    assert.ok(Math.acos(Math.cos(next-heading))<.25,'late frame skipped a launch step');
    heading=next;
  }
  assert.ok(gap(actorState().position,flag)>.29,'slowed the pivot in place');
  if (flagOnly) process.exit(0);
  // On replay the cat starts across the apartment. An idle resident or
  // a walker heading into the eight should clear both return passes.
  // The connector crosses the kids' doorway only once. A resident on
  // either side could hold the cat there for over five seconds.
  for (const [x,z,walkFrames,door,pair] of [
    [.8,1.1,null],[-1.6,1.35,24],[.8,1.1,24],[.8,1.1,0],
    [-2,3.29,null,true],[-2.8,3.29,null,true],[-1.9,3.4,0,true],[-2,3.29,null,true,true],
  ]) {
    const walkingIn=walkFrames!==null;
    const target=door ? point(x,z) : translated(point(x,z),offset), start=translated(flag,offset);
    const at=!walkingIn ? target : door ? point(-.3,1.8) : translated(point(-.3,-1.7),offset);
    const tasks={alex:['livingRoom','wait'],mia:['bedroom','wait'],maple:['diningRoom','wait']};
    const alex=pair ? translated(point(.8,1.1),offset) : point(-4.51,7.64);
    const base=planScene(floor,{tasks,chapter:'afternoon',day:1},start,
      {alex,mia:at,maple:point(-5.1,7.38)},{locations:{},food:{}},{});
    if (walkingIn) Object.assign(base.trips.mia,{activity:'look',goal:target,path:[at,target]});
    let scene=base, playback=beginScene(scene);
    if (!walkingIn) Object.assign(playback.actors.mia,{ready:true,done:true});
    else for (let i=0;i<walkFrames;i++) playback=advanceTrailScene(scene,playback,1/30,start);
    if (pair) Object.assign(playback.actors.alex,{ready:true,done:true});
    const initial=playback.actors.mia.position;
    const room=makeRoomForTrail(floor,scene,playback,start,travel.legs[0].path,offset);
    assert.ok(room,'resident did not yield on the replay route');
    ({scene,playback}=room);
    assert.ok(gap(scene.trips.mia.goal,target)>.1,'visitor still heading into the sprint');
    assert.deepEqual(playback.actors.mia.position,initial);
    if (pair) {
      assert.deepEqual(playback.actors.alex.position,alex);
      assert.ok(gap(scene.trips.alex.goal,alex)>.1,'only cleared one branch of the trail');
    }
    runVisitor(scene,playback,[pair ? 'Visitors at door and eight' : door ? 'Visitor at door' : 'Visitor at eight',x,z,walkFrames ?? 'idle'],pair);
  }
  // An errand can begin mid-run. Both endpoints are clear but the two
  // paths cross at the bedroom door on the return from the eight.
  for (const depart of [16,17,18,19]) {
    const at=point(3.33,.25), goal=point(3.33,-5);
    const tasks={alex:['livingRoom','wait'],mia:['bedroom','wait'],maple:['diningRoom','wait']};
    const scene=planScene(floor,{tasks,chapter:'afternoon',day:1},translated(flag,offset),
      {alex:point(-4.51,7.64),mia:at,maple:point(-5.1,7.38)},{locations:{},food:{}},{});
    Object.assign(scene.trips.mia,{activity:'look',goal,path:[at,point(3.33,-2.5),goal]});
    const playback=beginScene(scene);
    playback.actors.mia.heading=Math.PI;
    const visitor=runVisitor(scene,playback,['Visitor crossing at',depart],false,depart);
    assert.ok(visitor.position[2]<-3.5,'visitor did not resume the walk after yielding');
  }
  // Someone starting on the other threshold must step out first.
  // Preserve the intended destination even when the cat turns past it.
  for (const x of [-1.6,-1.9,-2.2,-2.5]) {
    const start=translated(flag,offset), at=point(x,3.29), goal=point(-4,1.3);
    const tasks={alex:['livingRoom','wait'],mia:['bedroom','wait'],maple:['diningRoom','wait']};
    const scene=planScene(floor,{tasks,chapter:'afternoon',day:1},start,
      {alex:point(-4.51,7.64),mia:at,maple:point(-5.1,7.38)},{locations:{},food:{}},{});
    Object.assign(scene.trips.mia,{activity:'look',goal,path:[at,point(-2.85,3.29),goal]});
    const playback=beginScene(scene);
    playback.actors.mia.heading=-Math.PI/2;
    const clear=makeRoomForTrail(floor,scene,playback,start,travel.legs[0].path,offset);
    assert.ok(clear?.playback.actors.mia.aside);
    assert.deepEqual(clear.scene.trips.mia.path.at(-1),goal);
    const visitor=runVisitor(clear.scene,clear.playback,['Visitor on threshold',x],false);
    assert.ok(gap(visitor.position,goal)<.1,'visitor lost their original destination');
  }
  // A resident can finish an errand on the nursery threshold after the
  // initial path check. Even with no remaining waypoints they must yield.
  for (const [x,z,activity] of [[-2.7,3.29,'wave'],[-2.8,3.29,'look'],[-3.05,3.55,'wait'],[-3.48,3.56,'wave']]) {
    const start=translated(flag,offset), at=point(x,z);
    const tasks={alex:['livingRoom','wait'],mia:['bedroom','wait'],maple:['diningRoom','wait']};
    const scene=planScene(floor,{tasks,chapter:'afternoon',day:1},start,
      {alex:point(-4.51,7.64),mia:at,maple:point(-5.1,7.38)},{locations:{},food:{}},{});
    Object.assign(scene.trips.mia,{activity,goal:at,path:[at]});
    const playback=beginScene(scene);
    Object.assign(playback.actors.mia,{ready:true,done:activity==='wait'});
    runVisitor(scene,playback,['Visitor standing',x,z,activity],false);
  }
  function runVisitor(scene,playback,label,pair,depart=0) {
    resetCatActor();
    const trafficLanes={value:[]}, approachingDoor={value:0};
    render({...props,trafficLanes,approachingDoor,playback:idle,initialPosition:flag,trailAnchor:flag,initialHeading:travel.legs.at(-1).exitHeading});
    drawCat(0);
    render({...props,trafficLanes,approachingDoor,playback:walking,activityKey:'trail-visitor',readTrail:()=>travel});
    let last=flag, minimum=Infinity, puffs=0, closest=Infinity;
    for (let i=0;i<1200;i++) {
      const cat=translated(last,offset), person=playback.actors.mia.position;
      const other=playback.actors.alex.position;
      if (i>=depart*30) playback=advanceTrailScene(scene,playback,1/30,cat,
        undefined,undefined,undefined,undefined,undefined,approachingDoor.value);
      if (playback.request && playback.request!=='next')
        ({scene,playback}=avoidOccupant(floor,scene,playback,playback.request,cat,{path:travel.legs[0].path,offset}));
      const next=playback.actors.mia.position;
      assert.ok(gap(person,next)*30<2,'resident jumped during a sidestep');
      trafficLanes.value=residentLanes(scene,playback,residents.map(id=>playback.actors[id].position));
      drawCat(1/30);
      const state=actorState(), p=state.position;
      closest=Math.min(closest,sweptGap(cat,translated(p,offset),person,next));
      if (pair) closest=Math.min(closest,sweptGap(cat,translated(p,offset),other,playback.actors.alex.position));
      if (state.elapsed>.8 && state.routeDuration-state.elapsed>.8) minimum=Math.min(minimum,30*gap(last,p));
      if (skidContact.value) puffs++;
      skidContact.value=undefined;
      last=p;
      if (state.elapsed>=state.routeDuration-.001) break;
    }
    console.log(...label,'min speed / clearance / puffs',minimum,closest,puffs);
    assert.ok(gap(last,flag)<.005 && minimum>1 && closest>.75 && puffs>4,'visitor blocked the replay');
    return playback.actors.mia;
  }
}
if (wanted('eight') || wanted('slalom')) {
  // Four alternating cuts, too close together to regain cruise speed.
  // Use the room planner and the same lazy route handoff as the viewport.
  openSkin('orange');
  const frame = { width: 370, height: 464, sizeScale: roomObjectScale(370) };
  const flat = fitApartmentToViewport(createDefaultGameSave().pet, frame);
  const rooms = apartmentTestWorlds(load, frame, id => ({
    ...previewHomeRoom(flat,id), placedDecorations: [], placedToys: [], bedId: undefined,
  }));
  // Final S of a freehand eight. An oversized approach arc used to
  // overlap the hairpin and force two hard brakes on their shared line.
  for (const sign of [-1,1]) {
    const path = [[-2.057,1.421],[.274,1.301],[.715,.17],[.595,2.871]]
      .map(([x,z])=>point(.8+sign*x,z-.9));
    const result = createApartmentRoute(rooms,'bedroom',path[0]).plan(path.map(p=>projectWorld(p,frame.width)));
    assert.ok(!result.trimmed && result.blocked === undefined);
    const {legs,duration} = result.beats[0].native;
    let miss = Infinity, slowest = Infinity, previous;
    for (let frame=0;frame<duration*120;frame++) {
      const p = catMotionSample(legs,frame/120).position;
      const distance = gap(p,path[2]);
      miss = Math.min(miss,distance);
      if (previous && distance<1.4) slowest = Math.min(slowest,120*gap(p,previous));
      previous = p;
    }
    console.log('S to hairpin, sign / tip error m / minimum m/s',sign,miss.toFixed(3),slowest.toFixed(2));
    assert.ok(miss<.05 && slowest>1.6,'clipped tip or braked between opposite bends');
    // Measure the visible torso against the direction of travel. A
    // large skid command can be cancelled by slow steering at the apex.
    resetCatActor();
    const props = {world:rooms.bedroom,active:true};
    render({...props,playback:idle,trailAnchor:path[0],initialPosition:path[0],initialHeading:sign*Math.PI/2});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1',travel:result.beats[0].native});
    let loaded=0, sideways=0;
    previous=path[0];
    for (let frame=0;frame<duration*30;frame++) {
      drawCat(1/30);
      const {position,skid}=actorState();
      if (gap(position,path[2])<.45 && Math.abs(skid?.yaw ?? 0)>.54) {
        const {chest,pelvis}=actorBones();
        const axis=Math.atan2(chest[12]-pelvis[12],chest[14]-pelvis[14]);
        const tangent=Math.atan2(position[0]-previous[0],position[2]-previous[2]);
        loaded++;
        if (Math.sign(skid.yaw)*Math.sin(axis-tangent)>.30) sideways++;
      }
      previous=position;
    }
    console.log('Hairpin visible slide / loaded frames',sideways,loaded);
    assert.ok(loaded>=8 && sideways>=.8*loaded,'lost the visible drift at the apex');
  }
  // At 120 Hz the first release sample still looks planted. The outside
  // pad used to jump back under the hip to chase the skid mark.
  const path = [point(-1.5,0),point(1.5,0),point(-1.5,.1)];
  const hairpin = createApartmentRoute(rooms,'bedroom',path[0]).plan(path.map(p=>projectWorld(p,frame.width)));
  resetCatActor();
  const skidTrack={value:undefined};
  const props={world:rooms.bedroom,active:true,apartmentOffset:apartmentOffset('bedroom'),skidTrack};
  render({...props,playback:idle,trailAnchor:path[0],initialPosition:path[0],initialHeading:Math.PI/2});
  drawCat(0);
  const travel=hairpin.beats[0].native;
  render({...props,playback:walking,activityKey:'trail-release',travel});
  let previousPad, worst=0, contacts=0;
  for (let i=0;i<travel.duration*120;i++) {
    drawCat(1/120);
    const paw=actorBones()['R.rear.paw'];
    const pad=[paw[12],paw[13]-FLOOR_Y,paw[14]];
    if (skidTrack.value && previousPad && previousPad[1]<.031 && pad[1]<.031) {
      worst=Math.max(worst,gap(pad,previousPad));
      contacts++;
    }
    previousPad=pad;
    skidTrack.value=undefined;
  }
  console.log('Hairpin outside pad, low contacts / max step at 120 Hz',contacts,worst);
  assert.ok(contacts>4 && worst<.06,'outside pad jumped to the scuff before lifting');
  // From the wall flag to a start beside the bedroom door. The return
  // used to round the first drawn vertex nearly 19 cm short.
  const gate = point(3.817, .432), flag = point(.595, 2.871);
  const trail = createApartmentRoute(rooms, 'bedroom', gate);
  const route = trail.plan([gate,point(-1.5,-1)].map(p=>projectWorld(p,frame.width)), flag);
  const first = route.beats[0].native.legs[0];
  assert.ok(first.replayJoin > 0 && first.replayJoin < first.path.length-1);
  assert.ok(gap(first.path[first.replayJoin],gate)<.02,'cut across the saved start at the door');
  // Check the posed rear paws, including the free swing after toe-off.
  // The return crosses the saved start just inside the partition.
  const coat = skinVertices('orange');
  const offset = apartmentOffset('bedroom');
  const bath = PLAN_ROOMS.find(room=>room.id==='bathroom');
  const wall = bath.left - .115 - origin.x;
  const jamb = bath.top - .1175 - origin.z;
  for (const fps of [24,30,60,120]) {
    const props = {world:rooms.bedroom,active:true,apartmentOffset:offset};
    resetCatActor();
    render({...props,playback:idle,trailAnchor:flag,initialPosition:flag,initialHeading:-Math.PI/2});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1',readTrail:()=>route.beats[0].native});
    let closest=Infinity, miss=Infinity, fur=Infinity, rearLead=-Infinity;
    const planted = new Map();
    const landings = new Map();
    for (let frame=0; frame<fps*(first.duration+.5); frame++) {
      drawCat(1/fps);
      const bones=actorBones();
      miss=Math.min(miss,gap(actorState().position,gate));
      if (gap(actorState().position,gate)<.65) {
        coat(bones,(x,_,z)=>{ if(z>jamb) fur=Math.min(fur,wall-x); });
      }
      for (const key of ['L.rear.paw','R.rear.paw']) {
        const paw=bones[key];
        // On replay the first pivot overlaps the walk. Neither hind
        // paw should remain planted in front of the turning torso.
        const { position, heading } = actorState();
        // Check the whole return, including the first gallop after
        // the gate. Exclude the deliberately sliding outside foot.
        if (frame > fps*.4 && frame < fps*(first.duration-.45) &&
            Math.abs(actorState().skid?.yaw ?? 0)<.04 && paw[13] < FLOOR_Y+.11*rooms.bedroom.catScale) {
          const here = [paw[12],0,paw[14]];
          const prior = landings.get(key);
          if (prior) assert.ok(gap(prior,here)<.035,
            'rear landing slid '+gap(prior,here)+' m at '+frame/fps+' s, '+fps+' Hz');
          landings.set(key,here);
        } else landings.delete(key);
        if (frame < fps * .4) {
          const forward = (paw[12]-position[0]-offset[0])*Math.sin(heading)
            + (paw[14]-position[2]-offset[2])*Math.cos(heading);
          rearLead = Math.max(rearLead,forward);
          const last = planted.get(key);
          if (paw[13] < FLOOR_Y+.11*rooms.bedroom.catScale) {
            if (last) assert.ok(gap(last,[paw[12],0,paw[14]]) < .035, 'pivot skipped a lift at '+fps+' Hz');
            planted.set(key,[paw[12],0,paw[14]]);
          } else planted.delete(key);
        }
        if (paw[14]>-5.45) closest=Math.min(closest,wall-paw[12]);
      }
    }
    console.log('Replay at partition',fps,'Hz, gate miss / rear clearance / skin m',miss.toFixed(3),closest.toFixed(3),fur.toFixed(3));
    assert.ok(rearLead < -.01, 'hind foot ahead of torso during replay pivot at '+fps+' Hz: '+rearLead);
    assert.ok(fur>.0025,'coat crossed the partition trim');
    assert.ok(miss<.055 && closest>.035 && closest<.25,'missed the gate or slid into the partition');
  }
  for (const sign of [1,-1]) {
    const path = Array.from({length:161}, (_,i) => {
      const x = (i-80)*.035;
      return point(x+.85,sign*.40*Math.sin(x*2.7));
    });
    const course = createApartmentRoute(rooms,'bedroom',path[0]);
    const result = course.plan(path.map(p=>projectWorld(p,frame.width)));
    assert.ok(!result.trimmed && result.blocked === undefined);
    const travel = result.beats[0].native;
    const [a,b] = travel.path;
    for (const fps of [30,60,120]) {
      const props = {world: rooms.bedroom, active:true, skidContact:{value:undefined}};
      resetCatActor();
      render({...props,playback:idle,trailAnchor:a,initialPosition:a,initialHeading:Math.atan2(b[0]-a[0],b[2]-a[2])});
      drawCat(0);
      render({...props,playback:walking,activityKey:'trail-1',readTrail:()=>travel});
      const peaks = [0,0,0,0];
      let prev, slowest = Infinity;
      for (let i=0; i<fps*(travel.duration+.35); i++) {
        drawCat(1/fps);
        const state = actorState(), x = state.position[0]-.85;
        const speed = prev ? gap(prev,state.position)*fps : 0;
        prev = state.position;
        if (Math.abs(x)>2.32) continue;
        const j = Math.floor(x*2.7/Math.PI)+2;
        peaks[j] = Math.max(peaks[j],(state.skid?.yaw ?? 0)*sign*(j%2 ? -1 : 1));
        slowest = Math.min(slowest,speed);
      }
      console.log('Slalom',sign,fps,'yaw degrees',peaks.map(v=>Math.round(v*180/Math.PI)),'min m/s',slowest.toFixed(2));
      assert.ok(peaks.every(v=>v>.28),'missed or reversed a slalom slide');
      assert.ok(slowest>1 && gap(actorState().position,travel.path.at(-1))<.001);
    }
  }
}
if (wanted('eight')) {
  openSkin('orange');
  // One continuous stroke through the open strip between the two sofas.
  // Cross the start twice, with no explicit stop or turn at the crossing.
  const room='livingRoom', world=worlds[room], offset=apartmentOffset(room);
  const local=(x,z)=>translated(point(x,z),offset,-1);
  const start=local(3.95,3.55);
  const course=apartmentTrail(world,start,room,worlds);
  for (const [fps,count] of [[30,68],[60,112],[120,170]]) for (const sign of [-1,1]) {
    const view=trailLens(room,360,460,false,360,room,sign===1);
    const ink=Array.from({length:count+1},(_,i)=>{
      const t=2*Math.PI*i/count;
      const p=local(3.95+sign*1.3*Math.sin(2*t),3.55+2.7*Math.sin(t));
      return view.show(projectWorld(p,360));
    });
    const {result}=course.plan(undefined,smoothStroke(ink).map(view.read),view.size,view,false,view);
    assert.ok(!result.trimmed && !result.blocked);
    const travel=result.beats[0].native;
    assert.equal(travel.legs.length,1);
    const [a,b]=travel.legs[0].path;
    const props={world,active:true,skidContact:{value:undefined}};
    resetCatActor();
    render({...props,playback:idle,trailAnchor:a,initialPosition:a,initialHeading:Math.atan2(b[0]-a[0],b[2]-a[2])});
    drawCat(0);
    const run={...props,playback:walking,activityKey:'trail-1-0',travel};
    if (sign===1) startDuringFrame(run,1/fps);
    else render(run);
    const loops=Array.from({length:2}, ()=>({peak:0,hip:0,hold:0,longest:0,puffs:0,wrong:0,slides:0,scuffs:0}));
    const pads=[null,null];
    let prior=a, slowest=Infinity, crossing=0, deepest=0, farthest=0;
    const finishTravel=[0,0];
    let lastReach=0, plantedFor=0, lowHip=Infinity;
    let previousPads;
    for (let i=0;i<fps*(travel.duration+.5);i++) {
      drawCat(1/fps);
      const state=actorState(), p=state.position, speed=gap(prior,p)*fps;
      prior=p;
      const z=p[2]-start[2], side=z>0 ? -1 : 1;
      const loop=loops[z>0 ? 0 : 1];
      const yaw=(state.skid?.yaw ?? 0)*sign*side;
      if (state.stopPaws && state.stopSlide) {
        const {pelvis, ...bones}=actorBones();
        lowHip=Math.min(lowHip,pelvis[13]-FLOOR_Y);
        const wrists=state.stopPaws.slice(0,2);
        plantedFor=wrists.some(q=>q.to) ? 0 : plantedFor+1/fps;
        for (const [k,paw] of wrists.entries()) if (paw.to && !paw.rise && paw.lands<=.4) {
          const y=bones[k?'R.front.paw':'L.front.paw'][13];
          lastReach=Math.max(lastReach,y-FLOOR_Y-.1*world.catScale);
        }
      }
      const rear=state.stopPaws && state.gaitContacts.slice(2);
      rear?.forEach((pad,k)=>{
        const step=pad && previousPads?.[k] ? gap(pad,previousPads[k]) : 0;
        finishTravel[k]+=step;
      });
      previousPads=rear;
      loop.peak=Math.max(loop.peak,yaw);
      loop.wrong=Math.min(loop.wrong,yaw);
      loop.hold=yaw>.14 ? loop.hold+1/fps : 0;
      loop.longest=Math.max(loop.longest,loop.hold);
      if (props.skidContact.value) {
        loop.puffs++;
        props.skidContact.value=undefined;
      }
      if (yaw>.24) {
        const bones=actorBones(), {chest,pelvis}=bones;
        if (yaw>.39 && !state.stopPaws) {
          assert.ok(bones.head[13]-p[1]<.20 && chest[13]-p[1]<.15,
            'forequarters rose before the hips caught up');
          assert.ok(Math.min(bones['L.front.paw'][13],bones['R.front.paw'][13])-p[1]<.08,
            'both wrists lifted high during a loaded slide');
        }
        loop.hip=Math.max(loop.hip,sign*side*((chest[12]-pelvis[12])*Math.cos(state.heading)-
          (chest[14]-pelvis[14])*Math.sin(state.heading)));
        // Measure the rendered paws relative to the floor, once per
        // stance. A tilted body alone cannot pass this check.
        for (const k of [0,1]) {
          const paw=bones[k ? 'R.rear.paw' : 'L.rear.paw'];
          if (Math.abs(paw[13]-FLOOR_Y-.1*world.catScale)>.001) { pads[k]=null; continue; }
          const planted=pads[k]??={x:paw[12],z:paw[14],slid:false,spun:false};
          const dx=paw[12]-planted.x, dz=paw[14]-planted.z;
          const sin=Math.sin(state.heading), cos=Math.cos(state.heading);
          if (!planted.slid && -sign*side*(dx*cos-dz*sin)>.042) { loop.slides++; planted.slid=true; }
          if (!planted.spun && dx*sin+dz*cos<-.024) { loop.scuffs++; planted.spun=true; }
        }
      } else pads.fill(null);
      deepest=Math.min(deepest,z);
      farthest=Math.max(farthest,z);
      if (i>fps*.7 && i<(travel.duration-.7)*fps) {
        slowest=Math.min(slowest,speed);
        if (gap(p,start)<.15) crossing=Math.max(crossing,speed);
      }
    }
    console.log('Eight',fps,sign,'minimum / crossing m/s',slowest.toFixed(2),crossing.toFixed(2),
      'peak degrees / sustained s / hip mm / puffs / slides / scuffs',loops.map(loop=>
        [(loop.peak*180/Math.PI).toFixed(2), loop.longest.toFixed(2), Math.round(loop.hip*1000),loop.puffs,loop.slides,loop.scuffs]));
    assert.ok(deepest< -2.6 && farthest>2.6 && gap(prior,start)<.001,'lost a loop or missed the finish');
    assert.ok(slowest>1.95 && crossing>3.35,'braked at a crossing or stalled inside a loop');
    for (const loop of loops) {
      assert.ok(loop.peak>.4 && loop.peak<.53 && loop.wrong>-.03,'swung onto the wrong lead');
      assert.ok(loop.hip>.155 && loop.hip<.18,`loop hip offset ${loop.hip} m outside stance`);
      assert.ok(loop.longest>1.8,'released the slide inside the loop');
      assert.equal(loop.puffs,0,'a long sweep alone should not throw smoke');
      assert.ok(loop.slides>=3 && loop.scuffs>=2,'the hind pads planted during a held slide');
    }
    console.log('Brace seconds / wrist lift mm / hip height mm',plantedFor.toFixed(2),Math.round(lastReach*1000),Math.round(lowHip*1000));
    assert.ok(plantedFor>=.15 && lastReach<.016 && lowHip<.15,'final floor brace');
    console.log('Finish rear slides mm',finishTravel.map(d=>Math.round(d*1000)));
    assert.ok(finishTravel.every(d=>d>.03),'rear feet locked during a sliding finish');
    assert.ok(Math.abs(actorState().skid?.yaw ?? 0)<.001);
  }
  // The rendered flag can differ from the first point by one rounding
  // error. The nearest point is then the end of the lap, not the start.
  {
    const view=trailLens(room,360,460,false,360,room,true);
    const ink=Array.from({length:65},(_,i)=>{
      const t=i*Math.PI/32;
      return view.show(projectWorld(local(3.95+1.3*Math.sin(2*t),3.55+2.7*Math.sin(t)),360));
    });
    const drawing=course.plan(undefined,smoothStroke(ink).map(view.read),view.size,view,false,view);
    const [x,y,z]=drawing.result.beats[0].native.path[0];
    const flag=[x-1e-8,y,z-1e-8];
    const travel=course.replay(drawing,flag).result.beats[0].native;
    const leg=travel.legs[0];
    assert.ok(gap(leg.path.at(-1),flag)<.001);
    resetCatActor();
    const [a,b]=leg.path;
    const props={world,active:true,initialPosition:flag,trailAnchor:flag,
      initialHeading:Math.atan2(a[0]-b[0],a[2]-b[2])};
    render({...props,playback:idle});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-2',travel});
    drawCat(1/60);
    assert.ok(actorRouteLegs()[0].duration>=leg.duration-.001,'replay skipped the loop at the flag');
    let left=0, right=0, previous=flag, sprintAt=Infinity;
    for (let i=0;i<30*(travel.duration+1);i++) {
      drawCat(1/30);
      const current=actorState().position;
      if (gap(previous,current)*30>=2) sprintAt=Math.min(sprintAt,(i+1)/30+1/60);
      previous=current;
      const dz=current[2]-flag[2];
      left=Math.min(left,dz);
      right=Math.max(right,dz);
    }
    assert.ok(left< -2.6 && right>2.6 && gap(actorState().position,flag)<.001,'incomplete replay');
    console.log('Closed replay reached both lobes and returned to the flag. Seconds to 2 m/s',sprintAt);
    assert.ok(sprintAt < 1,'slow turnaround on clear floor');
  }
  // Repeat the iPhone apartment overview gesture with rounded touch
  // coordinates and the approach from home. A short connecting chord
  // inside either loop used to release the drift and trigger a second one.
  const view=trailLens(room,361,450,true,360,room,true);
  const ink=Array.from({length:65},(_,i)=>{
    const t=i*Math.PI/32;
    const p=view.show(projectWorld(local(3.95+1.3*Math.sin(2*t),3.55+2.7*Math.sin(t)),360));
    const rounded=(v,center)=>(Math.round(center+v*view.scale)-center)/view.scale;
    return {x:rounded(p.x,196.5),y:rounded(p.y,408)};
  });
  const stroke=smoothStroke(ink).map(view.read);
  const {result}=apartmentTrail(world,world.home,room,worlds).plan(undefined,stroke,view.size,view,true,view);
  assert.ok(!result.trimmed && result.blocked===undefined);
  const end=view.show(result.preview.at(-1));
  assert.ok(Math.hypot(end.x-ink[0].x,end.y-ink[0].y)*view.scale<.01);
  const travel=result.beats[0].native, [a]=travel.legs[0].path;
  const previewHeading=trailStartHeading({result});
  assert.ok(Number.isFinite(previewHeading));
  assert.equal(trailStartHeading({result:{...result,blocked:0}}),undefined);
  resetCatActor();
  const idleStart={world,active:true,playback:idle,trailAnchor:a,initialPosition:a,initialHeading:previewHeading+Math.PI};
  render(idleStart);
  drawCat(0);
  render({...idleStart,previewHeading});
  for(let i=0;i<90;i++) drawCat(1/60);
  assert.ok(gap(a,actorState().position)<.001 && Math.cos(actorState().heading-previewHeading)>.99,
    'face the first stride in the preview without moving off the start');
  render({world,active:true,playback:walking,activityKey:'trail-1-0',travel});
  let first=Infinity, second=Infinity;
  for (let i=0;i<60*(travel.duration+.5);i++) {
    drawCat(1/60);
    const state=actorState(), z=state.position[2]-start[2];
    if (i===12) assert.ok(gap(a,state.position)>.025,'still pivoting after Start');
    if (z>2.3) first=Math.min(first,-state.skid.yaw);
    if (z< -2.3) second=Math.min(second,state.skid.yaw);
  }
  console.log('Minimum drift at the two ends of the overview eight, degrees',
    ...[first,second].map(a=>(a*180/Math.PI).toFixed(2)));
  assert.ok([first,second].every(yaw=>Number.isFinite(yaw) && yaw>.17));
  assert.ok(gap(actorState().position,unprojectFloor(stroke.at(-1),FLOOR_Y,360))<.001);
  // Put an occupant in the approach. A new pace table must still
  // allow a drift after rejoining the untouched far loop.
  const original=cache(travel.legs);
  const position=t=>catMotionSample(original,t).position;
  const blocker=translated(position(3),offset);
  const bypass=catTrailDetour(floor,original,2,position(2),[blocker],offset,world.catScale,world,true,position(1.98));
  assert.ok(bypass && bypass.legs[0].cutWindows?.[0][0]>0,'must clear the bypass before drifting');
  const [from,to]=bypass.legs[0].path;
  const props={world,active:true,skidContact:{value:undefined}};
  resetCatActor();
  render({...props,playback:idle,trailAnchor:from,initialPosition:from,initialHeading:Math.atan2(to[0]-from[0],to[2]-from[2])});
  drawCat(0);
  render({...props,playback:walking,activityKey:'trail-1-0',travel:{...travel,...bypass}});
  let yaw=0, kicks=0;
  for(let i=0;i<60*(bypass.duration+1);i++) {
    drawCat(1/60);
    const state=actorState();
    if(state.position[2]<start[2]-1) {
      yaw=Math.max(yaw,state.skid?.yaw??0);
      if(props.skidContact.value) kicks++;
    }
    props.skidContact.value=undefined;
  }
  console.log('Far loop after a detour, peak degrees / kicks',(yaw*180/Math.PI).toFixed(2),kicks);
  assert.ok(yaw>.36 && kicks===0 && gap(actorState().position,travel.legs.at(-1).path.at(-1))<.001);

}
if (wanted('replay') || wanted('replayJump')) {
  // Load a living-room sofa -> shelf run from the kitchen. The long
  // approach used to lose every cut because it ended in a standing jump.
  openSkin('orange');
  const { saveTrailRoute, readTrailRoute } = load('@/utils/cat-trail/saved-trail');
  const tap = (drawing,id) => course.plan(drawing,[course.markers(true).find(m=>m.id==='starter-'+id)],360,undefined,true);
  const saved = saveTrailRoute(course,'livingRoom',tap(tap(undefined,'sofa'),'shelf'));
  const room='kitchen', world=starter[room], offset=apartmentOffset(room);
  const {start,points}=readTrailRoute(starter,room,saved);
  const loaded=apartmentTrail(world,start,room,starter);
  const play=loaded.replay({points,result:loaded.solve(points)},world.home);
  const travel=play.result.beats[0].native, [run,sofa,shelf]=travel.legs;
  assert.ok(sofa.supportId.endsWith('starter-sofa') && shelf.supportId.endsWith('starter-shelf'));
  assert.ok(sofa.skidTurn && sofa.turnDuration<.4 && gap(run.path.at(-1),start)<.01);
  const blocker=translated(run.path[45],offset);
  for (const fps of [30,60,120]) for (const occupied of [false,true]) {
    const done=[], skidContact={value:undefined}, positionValue={value:translated(world.home,offset)};
    const trafficLanes=occupied ? {value:[blocker,point(-7,-6),point(-8,-3)]} : undefined;
    const props={world,active:true,apartmentOffset:offset,trafficLanes,positionValue,readFloor:()=>starterFloor,
      initialHeading:trailStartHeading(play),initialPosition:world.home,trailAnchor:world.home,skidContact};
    resetCatActor();
    delayCatPlans(.08,.02);
    render({...props,playback:idle});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1-0',travel,onRoomStepComplete:(_,p)=>done.push(p)});
    let bend=0, turn=0, yaw=0, closest=Infinity, speed=Infinity, miss=Infinity, seat=Infinity;
    for(let i=0;i<20*fps && !done.length;i++) {
      const before=positionValue.value;
      drawCat(1/fps);
      const state=actorState(), p=positionValue.value, v=gap(p,before)*fps;
      closest=Math.min(closest,sweptGap(before,p,blocker,blocker));
      miss=Math.min(miss,gap(state.position,start));
      seat=Math.min(seat,gap(state.position,sofa.path[1]));
      if (skidContact.value) {
        assert.ok(grounded(state.position),'skidded in flight or on furniture');
        if (gap(state.position,start)<.05) turn++;
        else bend++;
        skidContact.value=undefined;
      }
      if (grounded(state.position) && Math.abs(state.skid?.yaw??0)>.13) {
        yaw=Math.max(yaw,Math.abs(state.skid.yaw));
        speed=Math.min(speed,v);
      }
    }
    console.log('Kitchen replay',fps,occupied?'blocked':'clear',{bend,turn,yaw,speed,closest,miss,seat,done:done.length});
    assert.ok(done.length===1 && miss<.05 && seat<.05 && gap(done[0],shelf.path[1])<.02);
    assert.ok(!occupied || closest>.59);
    assert.ok(bend===0 && turn>0 && yaw>.15 && speed>2,'gentle approach should slide without smoke before the sharp turn');
  }
  delayCatPlans(0);
}
if (wanted('replay')) {
  // The return from the eight crosses the outgoing route by the shelf.
  // Keep the person there throughout, even if they would normally yield.
  openSkin('orange');
  const room = 'livingRoom', world = worlds[room], offset = apartmentOffset(room);
  const view = trailLens(room,361,450,true,360,room,true);
  const ink = Array.from({length:65},(_,i)=>{
    const t = i*Math.PI/32, p = point(3.95+1.3*Math.sin(2*t),3.55+2.7*Math.sin(t));
    return view.show(projectWorld(translated(p,offset,-1),360));
  });
  const course = apartmentTrail(world,world.home,room,worlds);
  const drawing = course.plan(undefined,smoothStroke(ink).map(view.read),view.size,view,true,view);
  const start = drawing.result.beats[0].native.path.at(-1);
  const replay = course.replay(drawing,start), travel = replay.result.beats[0].native;
  const reader = load('@/utils/household-routine').furnishing(floor).homes.Book.goal;
  const clearance = apartmentClearance(worlds,world.catScale,.003);
  for (const dz of [.18,.36,.54]) {
    const person = point(reader[0],reader[2]+dz);
    const trafficLanes = {value:[person,point(-7,-6),point(-8,-3)]};
    const positionValue = {value:translated(start,offset)}, done = [];
    resetCatActor();
    delayCatPlans(.08,.02);
    const props = {world,active:true,apartmentOffset:offset,trafficLanes,positionValue,readFloor:()=>floor,
      initialHeading:trailStartHeading(replay),initialPosition:start,trailAnchor:start};
    render({...props,playback:idle});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1-0',travel,onRoomStepComplete:(_,p)=>done.push(p)});
    let held = 0, nearest = Infinity, approach = Infinity;
    for (let i=0; i<30*30 && !done.length; i++) {
      const before = positionValue.value;
      drawCat(1/30);
      const p = positionValue.value;
      assert.ok(gap(before,p)*30 <= CAT_GALLOP_SPEED+.001,'replay teleported');
      assert.ok(clearance.free(point(p[0]+origin.x,p[2]+origin.z)),'bypass entered furniture');
      if (actorState().passage?.speed===0) held += 1/30;
      nearest = Math.min(nearest,gap(p,person));
      approach = Math.min(approach,gap(p,home(room)));
    }
    console.log('Shelf offset / held s / clearance m / start error m',dz,held.toFixed(2),nearest.toFixed(3),approach.toFixed(3));
    assert.ok(done.length===1 && gap(done[0],start)<.02 && held<.5 && nearest>.59 && approach<.05);
  }
  delayCatPlans(0);
}
if (wanted('reversal')) {
  openSkin('orange');
  const coat=skinVertices('orange');
  const jamb=PLAN_ROOMS.find(room=>room.id==='bedroom').door;
  const world=worlds.diningRoom;
  for (const [x,z,u,v,kind] of [
    [5.83,1.4,5.83,-.4,'threshold'],
    [5.795,1.4,5.795,-.4,'threshold'],
    [5.735,1.4,5.735,-.4,'off centre'],
    [5.66,1.4,5.66,-.4,'off centre'],
    [5.925,1.4,5.925,-.4,'off centre'],
    [6,1.4,6,-.4,'off centre'],
    [5.83,1.4,5.83,-1,'past door'],
    [origin.x+3.6,origin.z+1.4,origin.x+3.6,origin.z+3.4,'open'],
    [origin.x+3.6,origin.z+1.95,origin.x+3.6,origin.z+3.4,'open'],
    [origin.x+3.6,origin.z+2.2,origin.x+3.6,origin.z+3.4,'open'],
  ]) {
    const from=point(x-origin.x,z-origin.z), tip=point(u-origin.x,v-origin.z);
    const plan=createApartmentRoute(worlds,'diningRoom',from).plan([from,tip,from].map(p=>projectWorld(p,frame.width)));
    const travel=plan.beats[0].native;
    assert.equal(travel.legs.length,1,'unexpected planted pivot through a clear doorway');
    if (kind === 'threshold') {
      for (const p of travel.path) if (Math.abs(p[2]+origin.z)<.25)
        assert.ok(Math.abs(p[0]-from[0])<=.21,'centre turn entered the jamb margin');
    }
    if (kind === 'past door') {
      for (const p of travel.path) if (Math.abs(p[2]+origin.z)<.25)
        assert.ok(Math.abs(p[0]-from[0])<.01,'turn widened the line through the door');
    }
    for (const fps of [30,60,120]) {
      const skidContact={value:undefined}, props={world,active:true,skidContact};
      resetCatActor();
      render({...props,playback:idle,initialPosition:from,trailAnchor:from,initialHeading:Math.atan2(u-x,v-z)});
      drawCat(0);
      render({...props,playback:walking,activityKey:'trail-1-0',travel});
      let puffs=0, previous=from, minimum=Infinity, miss=Infinity, swing=0, skinGap=Infinity;
      let firstLoad;
      for (let i=0;i<fps*(travel.duration+.3);i++) {
        drawCat(1/fps);
        const state=actorState(), p=state.position;
        // The tail can reach the post even when the centre line clears it.
        if (kind!=='open' && i%Math.max(1,fps/30)===0 && Math.abs(p[2]+origin.z-jamb.z)<.7)
          coat(actorBones(),(a,b,c)=>{
            if (Math.abs(c+origin.z-jamb.z)<.115)
              skinGap=Math.min(skinGap,jamb.width/2-Math.abs(a+origin.x-jamb.x));
          });
        if (!firstLoad && Math.abs(state.skid?.yaw ?? 0)>=.20) {
          const {head,chest}=actorBones();
          firstLoad={head:head[13]-p[1], chest:chest[13]-p[1]};
        }
        if (gap(p,tip)<.4) {
          minimum=Math.min(minimum,gap(p,previous)*fps);
          miss=Math.min(miss,gap(p,tip));
          const {chest,pelvis}=actorBones();
          swing=Math.max(swing,Math.abs((chest[12]-pelvis[12])*Math.cos(state.heading)-
              (chest[14]-pelvis[14])*Math.sin(state.heading)));
          if (skidContact.value) puffs++;
        }
        skidContact.value=undefined;
        previous=p;
      }
      console.log('180°',kind,fps,'Hz, puffs / hip mm / minimum m/s',puffs,Math.round(1000*swing),minimum.toFixed(2));
      if (kind!=='open') assert.ok(Number.isFinite(skinGap) && skinGap>.01,'coat at door '+skinGap);
      assert.ok(miss<.03 && gap(previous,from)<.001);
      assert.ok(puffs>=2 && swing>.02,'no push through a reversal');
      if (kind === 'open' && Math.abs(z-v)>1.9) {
        assert.ok(minimum>1.5,'wide reversal lost sprint momentum');
        assert.ok(firstLoad && firstLoad.head < .225 && firstLoad.chest < .185,
          'still upright as the hips break away: ' + JSON.stringify(firstLoad));
      }
      assert.ok(minimum>.75 && swing>.12,'stopped or stayed upright on an open retrace');
    }
  }
}
if (wanted('corners')) {
  openSkin('orange');
  // Two long strokes along furniture in the furnished apartment. Sample
  // the actual narrow section, excluding the push and braking distance.
  const scale=worlds.diningRoom.catScale;
  const body=apartmentClearance(worlds,scale,.003), shoulder=apartmentClearance(worlds,scale,.08*scale);
  for (const [x,z,u,v] of [[8.375,4.6,8.375,10.9],[1.1,8.325,13.9,8.325]]) {
    const from=point(x-origin.x,z-origin.z), to=point(u-origin.x,v-origin.z);
    const plan=createApartmentRoute(worlds,'diningRoom',from).plan([from,to].map(p=>projectWorld(p,frame.width)));
    const run=plan.beats[0].native;
    assert.ok(!plan.trimmed && run.legs.length===1 && !run.legs[0].cutWindows);
    const legs=cache(run.legs);
    let previous=from, frames=0, minimum=Infinity;
    for (let i=1;i<=Math.ceil(run.duration*60);i++) {
      const {position,bank}=catMotionSample(legs,i/60);
      const p=globalPoint(position);
      assert.ok(body.free(p) && Math.abs(bank)<.001);
      if (!shoulder.free(p) && gap(position,from)>1.6 && gap(position,to)>1.6) {
        minimum=Math.min(minimum,60*gap(position,previous));
        frames++;
      }
      previous=position;
    }
    console.log('Narrow straight m / seconds / minimum inside gap m/s',gap(from,to).toFixed(1),run.duration.toFixed(3),minimum.toFixed(3));
    assert.ok(frames>=20 && minimum>.98*CAT_GALLOP_SPEED && gap(previous,to)<.001);
  }
  const offset = apartmentOffset('livingRoom');
  const local = p => translated(p, offset, -1);
  const mid = point(3.6,3.4), start = point(3.6,1.4);
  const previousPeak = new Map();
  for (const [degrees, minimum] of [
    [5,1.5],[10,1.5],[15,1.5],[20,1.5],[25,1.5],[30,1.5],[45,1.5],[60,1.5],
    [90,1.4],[105,1.2],[120,1.15],[135,.95],[150,.68],[155,.6],[160,.53],[165,.47],[170,.65],[175,.65],[179.9,.65],
  ]) {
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
    // At the apex the front paws have already slowed below the fast
    // sweep threshold. Check the actual rig on both leads, then withdraw
    // the shoulder clearance without changing the speed or the path.
    for (const reverse of [false,true]) for (const fps of degrees===90 ? [24,30,60,120] : [60]) {
      const base = reverse ? createApartmentRoute(worlds,'livingRoom',local(end)).plan([...ink].reverse()).beats[0].native : travel;
      for (const mode of degrees===90 && fps===60 ? ['open','confined','after gap','at gap','slow'] : ['open']) {
        const leg = base.legs[0];
        const roomy = p => mode==='after gap' ? gap(p,leg.path[0])>.45 : gap(p,local(mid))>.65;
        const timing = mode==='open' ? undefined : mode==='slow' ? {duration:leg.duration*1.6}
          : mode==='confined' ? {cutWindows:undefined}
          : catWalkTiming(leg.path,scale,'run',roomy,false,'gallop');
        const run = timing ? {...base,legs:[{...leg,...timing}],duration:timing.duration ?? leg.duration} : base;
        const [a,b] = run.legs[0].path;
        const skidContact = { value: undefined };
        const props = {world:worlds.livingRoom,active:true,skidContact};
        resetCatActor();
        render({...props,playback:idle,trailAnchor:a,initialPosition:a,initialHeading:Math.atan2(b[0]-a[0],b[2]-a[2])});
        drawCat(0);
        render({...props,playback:walking,activityKey:'trail-1-0',travel:run});
        let peak=0, wrong=0, seconds=0, outward=0, drop=0, spin=0, puffs=0;
        let prior=a, fastest=0, slowest=Infinity;
        for (let i=0;i<(run.duration+.5)*fps;i++) {
          drawCat(1/fps);
          const state=actorState(), sign=reverse ? -1 : 1;
          spin=Math.max(spin,...state.skidSpin);
          if (skidContact.value) {
            const hit = skidContact.value;
            assert.ok([hit.x,hit.y,hit.z,hit.dx,hit.dz,hit.power].every(Number.isFinite) && hit.power>0 && hit.power<=1);
            assert.ok(gap(state.position,[hit.x,hit.y,hit.z])<.6 && Math.abs(hit.y-FLOOR_Y)<.05);
            assert.ok(state.gaitContacts.slice(2).some(p=>p && gap(p,[hit.x,hit.y,hit.z])<.001));
            puffs++;
            skidContact.value=undefined;
          }
          const velocity=fps*gap(prior,state.position);
          prior=state.position;
          fastest=Math.max(fastest,velocity);
          if (gap(state.position,local(mid))<.4) slowest=Math.min(slowest,velocity);
          const slide=(state.skid?.yaw ?? 0)*sign;
          peak=Math.max(peak,slide);
          wrong=Math.min(wrong,slide);
          if (slide>.08) seconds+=1/fps;
          if (slide>.04) {
            // Check the posed rig. A yaw signal alone cannot tell us
            // whether the hips actually swing wide and take the load.
            const {chest,pelvis}=actorBones();
            const side=(chest[12]-pelvis[12])*Math.cos(state.heading)-(chest[14]-pelvis[14])*Math.sin(state.heading);
            outward=Math.max(outward,sign*side);
            if (sign*side>.035) drop=Math.max(drop,chest[13]-pelvis[13]);
          }
        }
        console.log(degrees+'° cut',reverse?'left':'right',mode,fps,'Hz, peak ° / slide s',(peak*180/Math.PI).toFixed(2),seconds.toFixed(3));
        if (degrees===90) console.log('Hind push slip mm / dust releases', (spin*scale*1000).toFixed(2),puffs);
        if (degrees===90 && (mode==='open' || mode==='after gap')) {
          assert.ok(spin*scale>.02 && spin<=.19 && !puffs, 'rounded right angle should scuff without smoking');
        }
        if (mode==='confined' || mode==='at gap' || mode==='slow' || degrees<=15)
          assert.ok(!spin && !puffs,'false wheelspin on a slow, shallow or blocked cut');
        if (mode==='open') {
          console.log('Actor peak / minimum within 40 cm of turn m/s',fastest.toFixed(2),slowest.toFixed(2));
          assert.ok(fastest>2.5 && fastest<=CAT_GALLOP_SPEED+1e-6);
          assert.ok(Number.isFinite(slowest) && slowest>.9*minimum,'lost momentum near the apex');
        }
        if (mode==='confined' || mode==='at gap' || mode==='slow') assert.ok(peak===0 && wrong===0);
        else {
          console.log('Hip offset / drop mm',Math.round(1000*outward),Math.round(1000*drop));
          assert.ok(peak<.56 && wrong>-.04 && seconds<.95);
          if (degrees<=15) assert.ok(peak<.025,'slid through a small steering correction');
          if (degrees>=30) assert.ok(peak>.05 && outward>.02);
          if (degrees===90) {
            assert.ok(peak>.41 && peak<.48 && seconds>.6 && seconds<.9);
            if (mode==='open') assert.ok(slowest>2.45,'lost the sprint on a clear right angle');
            assert.ok(outward>.135 && outward<.17 && drop>.035,'hips should settle outside the shoulders');
          }
          if (fps===60 && mode==='open') {
            // Same two-metre run-in on either lead. Near reversal the
            // outside foot runs out of reach, so expect a plateau.
            const last=previousPeak.get(reverse) ?? 0;
            if (degrees<=15) assert.ok(peak>=last);
            else if (degrees<=150) assert.ok(peak>last,'sharper turn should carry the hips farther');
            else assert.ok(peak>=last-.025,'lost the slide on a hairpin');
            previousPeak.set(reverse,Math.max(peak,last));
          }
        }
        assert.ok(Math.abs(actorState().skid?.yaw ?? 0)<.001 && gap(actorState().position,local(reverse?start:end))<.001);
      }
    }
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

openSkin('orange');
if (wanted('dogFlag')) {
  // Side-view loop around the bowl, books and planter. The cat can pass
  // the sleeping dog at the start but needs the last step back to the flag.
  const world = worlds.livingRoom;
  const pixel = ([x,y]) => lens.read({x:(x-286)*.6,y:(y-371)*.6});
  const trace = [[207,555],[245,547],[287,545],[325,544],[361,541],[406,532],[455,521],[478,512],
    [518,486],[527,479],[533,461],[536,446],[529,436],[513,430],[483,421],[450,416],[409,414],
    [380,416],[353,426],[326,444],[299,467],[268,495],[248,516]].map(pixel);
  const start = unprojectFloor(trace[0], FLOOR_Y, frame.width);
  const play = apartmentTrail(world,start,'livingRoom',worlds).plan(undefined,smoothStroke(trace),360,lens);
  const travel = play.result.beats[0].native;
  const end = unprojectFloor(trace.at(-1),FLOOR_Y,frame.width);
  assert.ok(!play.result.trimmed && gap(travel.path.at(-1),end)<.01);
  for (const fps of [30,60,120]) for (const [x,y,alone] of [[200,512],[195,518],[180,522],[200,512,true],[180,522,true]]) {
    const maple = unprojectFloor(pixel([x,y]),FLOOR_Y,360);
    const dog = translated(maple,offset), startAt = translated(start,offset);
    const tasks = {alex:['diningRoom','wait'],mia:['diningRoom','wait'],maple:['livingRoom','nap',maple[0],maple[2]]};
    const people = alone ? {alex:fixed[0],mia:fixed[1]} : waiting;
    let scene = planScene(floor,{tasks,chapter:'night',day:1},startAt,{...people,maple:dog},{locations:{},food:{}},{});
    let playback = beginScene(scene);
    const trafficLanes = {value:[]}, positionValue = {value:startAt}, skidContact = {value:undefined}, done = [];
    const approachingFlag={value:undefined}, skidTrack={value:undefined};
    const props = {world,skidTrack,active:true,apartmentOffset:offset,trafficLanes,positionValue,readFloor:()=>floor,
      initialHeading:trailStartHeading(play),initialPosition:start,trailAnchor:start,skidContact,approachingFlag};
    resetCatActor();
    delayCatPlans(.08,.02);
    render({...props,playback:idle});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1-0',travel,onRoomStepComplete:(_,p)=>done.push(p)});
    let held=0, closest=Infinity, far=0, reserved=false;
    for (let i=0;i<fps*14 && !done.length;i++) {
      const before=positionValue.value, priorDog=playback.actors.maple.position;
      if (approachingFlag.value) {
        reserved=true;
        assert.ok(gap(approachingFlag.value,translated(end,offset))<.01 && far>3,'booked the flag before completing the loop');
      }
      playback=advanceTrailScene(scene,playback,1/fps,before,undefined,undefined,undefined,undefined,approachingFlag.value);
      if (playback.request && playback.request!=='next')
        ({scene,playback}=avoidOccupant(floor,scene,playback,playback.request,before));
      trafficLanes.value=residentLanes(scene,playback,residents.map(id=>playback.actors[id].position));
      drawCat(1/fps);
      const after=positionValue.value, nextDog=playback.actors.maple.position;
      assert.ok(gap(before,after)*fps<=CAT_GALLOP_SPEED+.001 && gap(priorDog,nextDog)*fps<4,'teleport');
      if (gap(before,after)*fps<.05) assert.ok(!skidContact.value && !skidTrack.value,'skid effects while waiting');
      skidTrack.value=undefined;
      skidContact.value=undefined;
      held=Math.max(held,actorState().passage?.held ?? 0);
      closest=Math.min(closest,sweptGap(before,after,priorDog,nextDog));
      far=Math.max(far,gap(startAt,after));
    }
    console.log(alone ? 'Dog alone at flag' : 'Dog at flag',fps,'Hz, dog to flag / held / closest / farthest',gap(maple,end).toFixed(2),
      held.toFixed(2),closest.toFixed(2),far.toFixed(2));
    assert.ok(done.length===1 && gap(done[0],end)<.01 && far>3,'missed the loop or its flag');
    assert.ok(held<1 && closest>.59);
    assert.ok(reserved,'missing final approach signal');
    if (alone) assert.equal(held,0);
    assert.equal(scene.trips.maple.activity,gap(maple,end)<.7 ? 'sniff' : 'nap');
  }
  delayCatPlans(0);
}
// Drive the actual render callback through a sustained hold and a user
// release. The actor must report the stopped pose once and keep it there.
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
    const skidContact = { value: undefined };
    const props = { active: true, skidContact, world: worlds[from], apartmentOffset: apartmentOffset(from),
      readFloor: () => floor, trafficLanes, positionValue };
    render({ ...props, playback: idle });
    drawCat(0);
    const done = [];
    render({ ...props, playback: walking, activityKey: 'trail-1-0', travel,
      onRoomStepComplete: (_, p) => done.push(scenePoint(p)) });
    let time = 0, held = 0, slow = 0, revision = 0, minimum = Infinity, peak = 0;
    let kicks=0, slide=0, contact;
    const steps = [1/30, 1/60, 1/120, 1/15, 1/60];
    for (let i=0; time<35 && !done.length; i++) {
      const dt = steps[i % steps.length], before = positionValue.value, last = trafficLanes.value;
      time += dt;
      trafficLanes.value = lanes(before, dt);
      if (release && held >= 1) trafficLanes.value[2] = waiting.maple;
      drawCat(dt);
      const now = positionValue.value, state = actorState();
      if (state.passage?.speed === 0) held += dt;
      if (release && state.passage?.speed===0 && state.scrabble>.95) {
        const pad=actorBones()['L.rear.paw'];
        const planted=pad[13]<=FLOOR_Y+.104*worlds[from].catScale;
        if (planted) {
          contact??=pad;
          slide=Math.max(slide,(contact[12]-pad[12])*Math.sin(state.heading)+(contact[14]-pad[14])*Math.cos(state.heading));
        } else contact=undefined;
        if (skidContact.value) kicks++;
      }
      skidContact.value=undefined;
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
    if (release) {
      console.log('Blocked door kicks / rear paw travel mm',kicks,Math.round(slide*1000));
      assert.ok(kicks===0 && slide>.06 && slide<.14,'a blocked sprint must push within hind paw reach without smoke');
    }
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
      for (const [distance,vx,dz,yieldNow,done=false] of [
        [.98,2,0,true],[.98,2,.35,false],[.98,-2,0,false],[1.5,2,0,false],[3,3.5,0,false],
        [3,3.5,0,true,true],[3,3.5,.35,false,true],[3,-3.5,0,false,true],[3.8,2.6,0,false,true],
      ]) {
        const state = beginScene(plan);
        const cat = point(destination[0]-distance,destination[2]+dz);
        const maple = {...plan.trips.maple,activity:'sniff',goal:destination,path:[destination]};
        Object.assign(state.actors.maple, {position:destination,done,ready:true,elapsed:0});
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
    let drawing, apex;
    for (const [i,[x,y]] of touches.entries()) {
      const [a,b] = i < 2 ? [x,y] : touches[i-1];
      const stroke = Array.from({length:i < 2 ? 1 : 16},(_,j) => lens.read({
        x:(a+(x-a)*j/15-196.5)/lens.scale, y:(b+(y-b)*j/15-406.5)/lens.scale,
      }));
      drawing = editor.plan(drawing,stroke,361,lens,true);
      if (i === 2) apex = scene(drawing.result.beats[0].native.path.at(-1));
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
      // Leaving the far side of the shelf lets the cat round the tip
      // at speed. Check the drawn return point even without a planted turn.
      assert.ok(travel.path.some(p => gap(apex, scene(p)) < .2), 'skipped the drawn return');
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
      for (const [startAt,fps,hidden,reroute] of [[10.73,30,false,true],[9.93,24,true,true],
        [10.28,30,true,true],[10.33,30,true,true],[10.38,30,true,false],[11.13,60,true,false],
        // The brake bottoms out at another pace on a slower clock. A
        // takeoff that stays clear must not cost a detour either.
        [10.33,24,true,true],[10.35,30,true,false]]) {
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
