import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
// Hard, deliberately different apartment courses: moved furniture, several
// doors, support chains, household errands that start mid-run, and a return.
// Run everything, or one course by name: node scripts/check-apartment-trail-challenges.mjs stools
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createGameLoader } from './game-loader.mjs';
import { delayCatPlans, actorRouteLegs, actorState, drawCat, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';

const load = createGameLoader();
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { moveRoomSupportGroup, roomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { projectWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { smoothStroke, trailMap } = load('@/utils/cat-trail/drawn-trail');
const { apartmentClearance, apartmentFlightClear } = load('@/utils/apartment-route');
const { catCrawlClear, catFlightClear, catTopWalkClear } = load('@/utils/native-cat-clearance');
const { CAT_GALLOP_SPEED } = load('@/utils/native-cat-gaits');
const { trailDeparture, residentLanes, TRAIL_PATIENCE } = load('@/utils/native-cat-traffic');
const { householdFloor, planScene, residents } = load('@/utils/household');
const { bedGap } = load('@/utils/household-traffic');
const { nightStations } = load('@/utils/household-bedtime');
const { advanceTrailScene, TRAIL_DEPARTURE_SECONDS, avoidOccupant, beginScene, residentPoint } = load('@/utils/household-motion');

const [width, height] = [360, 460];
const frame = { width, height, sizeScale: roomObjectScale(width) };
const area = id => PLAN_ROOMS.find(room => room.id === id);
const point = (x, z) => [x, FLOOR_Y, z];
const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const grounded = p => Math.abs(p[1] - FLOOR_Y) < 1e-6;
const base = apartmentTestWorlds(load, frame);

// The household grid is centred on the dining room. Courses are written in
// plan metres, the same coordinates as data/apartment.json.
const dining = area('diningRoom');
const scene = (x, z) => point(x - dining.x, z - dining.z);
const plan = p => [p[0] + dining.x, p[1], p[2] + dining.z];

// Turn or shift furniture exactly as the editor does, with its whole stack.
function rearrange(edits) {
  const rooms = { ...base };
  for (const [room, model, x, z, turn] of edits) {
    const world = rooms[room], object = world.objects.find(o => o.modelId === model);
    const group = roomSupportGroup(world.objects, [object.instanceId]);
    const target = transformRoomObject(object, [x, object.position[1], z], object.heading + turn * Math.PI / 2);
    assert.ok(createRoomPlacementResolver(world, group.map(o => o.instanceId)).canPlace(target), 'illegal edit ' + model);
    const moved = moveRoomSupportGroup(world.objects, object, target);
    rooms[room] = { ...world, objects: world.objects.map(o => moved.find(p => p.instanceId === o.instanceId) ?? o) };
  }
  return rooms;
}

// Each errand starts partway through the run, from where that walker is.
function household(floor, cat, spots, errands, sleepers, departure, approachingFlag) {
  let now = 0, positions = Object.fromEntries(residents.map(id => [id, scene(...spots[id])])), current, playback;
  const travelled = Object.fromEntries(residents.map(id => [id, 0]));
  function begin(goals, cat) {
    const tasks = Object.fromEntries(residents.map(id => [id, goals[id] === 'greet' ? ['kidsRoom', 'greet'] : goals[id] === 'brush' ? ['bathroom', 'stretch'] : goals[id]
      ? ['diningRoom', id === 'maple' ? 'sniff' : 'look', goals[id][0] - dining.x, goals[id][1] - dining.z] : ['diningRoom', 'wait']]));
    const brush = goals.alex === 'brush';
    const jobs = brush ? { alex: { stop: tasks.alex, night: { person: 'alex', kind: 'brush',
      station: nightStations(floor).basin, duration: 18.6 } } } : {};
    for (const person of sleepers) {
      const station = nightStations(floor).beds[person];
      tasks[person] = [station.fixture.room, 'rest'];
      jobs[person] = { stop: tasks[person], night: { person, kind: 'sleep', station,
        duration: 8 / (person === 'mia' ? 1.03 : .94), settled: true } };
    }
    current = planScene(floor, { tasks, chapter: brush || sleepers.length ? 'night' : 'afternoon', day: 1 }, cat, positions, { locations: {}, food: {} }, jobs);
    assert.ok(current, 'household errand ' + JSON.stringify(goals));
    playback = beginScene(current);
  }
  const queue = errands.slice();
  begin({}, cat);
  function lanes() {
    const points = residents.map(id => id === 'maple' ? playback.actors[id].position : residentPoint(current.trips[id], playback.actors[id], id));
    residents.forEach((id, i) => { travelled[id] += gap(positions[id], points[i]); positions[id] = points[i]; });
    for (const id of sleepers) {
      assert.equal(current.trips[id].errand?.night?.kind, 'sleep');
      assert.ok(playback.actors[id].seated, id + ' left bed');
    }
    return residentLanes(current, playback, points);
  }
  return { travelled, step(time, cat) {
    if (queue.length && time >= queue[0].at) begin(queue.shift().goals, cat);
    playback = advanceTrailScene(current, playback, time - now, cat, undefined, undefined, undefined, now < TRAIL_DEPARTURE_SECONDS ? departure : undefined, approachingFlag.value);
    now = time;
    if (playback.request && playback.request !== 'next') {
      const { request, blockedDoor } = playback;
      const trip = current.trips[request], actor = playback.actors[request];
      ({ scene: current, playback } = avoidOccupant(floor, current, playback, request, cat));
      if (blockedDoor) {
        assert.deepEqual(current.trips[request].goal, trip.goal, 'lost destination while stepping aside');
        // A greeting delivered in place returns to that spot, not to
        // the position the cat occupied when the errand was planned.
        const end = trip.activity === 'greet' && actor.next === trip.path.length ? actor.position : trip.path.at(-1);
        assert.deepEqual([...current.trips[request].path.at(-1)], [...end], 'lost return route');
      }
    }
    return lanes();
  } };
}

function sweptGap(a, b, p, q) {
  const x = a[0] - p[0], z = a[2] - p[2], dx = b[0] - q[0] - x, dz = b[2] - q[2] - z;
  const t = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x + t * dx, z + t * dz);
}

// In plan view a stationary point against a swept segment gives the
// perpendicular distance, clamped to that segment's two ends.
function routeGap(point, legs) {
  let nearest = Infinity;
  for (const { path } of legs) for (let i = 1; i < path.length; i++) {
    nearest = Math.min(nearest, sweptGap(point, point, path[i - 1], path[i]));
  }
  return nearest;
}

function checkLegs(legs, room, rooms, clearance, context) {
  for (const leg of legs) {
    const remote = PLAN_ROOMS.find(({ id }) => leg.supportId?.startsWith(id + ':'))?.id ?? room;
    const solid = trailMap(rooms[remote]).world;
    const local = p => [p[0] + area(room).x - area(remote).x, p[1], p[2] + area(room).z - area(remote).z];
    const global = p => [p[0] + area(room).x, p[1], p[2] + area(room).z];
    for (let i = 1; i < leg.path.length; i++) {
      const a = leg.path[i - 1], b = leg.path[i], at = context + ' at ' + global(b).map(v => v.toFixed(2));
      if (leg.kind === 'hop') {
        const drop = leg.animation === 'jumpOff' && grounded(b);
        if (drop) assert.ok(apartmentFlightClear(global(a), global(b), solid.catScale) && clearance.free(global(b)), at + ' blocked landing');
        assert.ok(catFlightClear(local(a), local(b), leg.arcHeight, solid, true, drop ? area(remote) : undefined), at + ' unsafe arc');
      } else if (leg.animation === 'crawl') assert.ok(catCrawlClear(local(a), local(b), solid), at + ' unsafe crawl');
      else if (leg.supportId) assert.ok(catTopWalkClear(local(a), local(b), solid), at + ' unsafe step');
      else assert.ok(clearance.clear(global(a), global(b)), at + ' unsafe floor');
    }
  }
}

// Which doors and tops the cat used, in order. A door counts when the centre
// passes through the opening, not merely near it.
function itinerary(legs, room, rooms) {
  const visits = [], global = p => [p[0] + area(room).x, p[1], p[2] + area(room).z];
  for (const leg of legs) for (let i = 1; i < leg.path.length; i++) {
    const a = global(leg.path[i - 1]), b = global(leg.path[i]);
    const crossed = PLAN_ROOMS.filter(r => r.door).flatMap(({ id, door }) => {
      const k = door.vertical ? 0 : 2, wall = door.vertical ? door.x : door.z, centre = door.vertical ? door.z : door.x;
      if ((a[k] < wall) === (b[k] < wall)) return [];
      const t = (wall - a[k]) / (b[k] - a[k]);
      return Math.abs(a[2 - k] + t * (b[2 - k] - a[2 - k]) - centre) < door.width / 2 ? [{ id, t }] : [];
    });
    visits.push(...crossed.sort((p, q) => p.t - q.t).map(c => c.id));
    if (leg.kind === 'hop' && !grounded(leg.path[i])) {
      const [remote, id] = leg.supportId.includes(':') ? leg.supportId.split(':') : [room, leg.supportId];
      visits.push(rooms[remote].objects.find(o => o.instanceId === id).modelId);
    }
  }
  return visits;
}

const names = path => path.join(' > ');
// Doors and requested tops must match exactly. A lower seat may still serve
// as a step, but only straight onto the next requested top.
function follows(seen, expect) {
  let k = 0;
  const kept = seen.every((name, i) => name === expect[k] ? ++k : !area(name) && seen[i + 1] === expect[k] && !area(expect[k]));
  return kept && k === expect.length;
}
const tick = [1 / 30, 1 / 60, 1 / 24, 1 / 60, 1 / 40];
// Finger samples about 7 px apart with a light, repeatable tremor.
function fingerLine(points, lens) {
  const stops = points.map(lens.show), ink = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) * lens.scale / 7));
    for (let j = 1; j <= n; j++) {
      const shake = j < n ? .5 * Math.sin(ink.length * 1.7) / lens.scale : 0;
      ink.push({ x: a.x + (b.x - a.x) * j / n + shake, y: a.y + (b.y - a.y) * j / n - shake });
    }
  }
  return smoothStroke(ink).map(lens.read);
}

const summary = [];
function run({ name, unfurnished, edits = [], from, start, strokes, expect, away, errands, sleepers = [], moved = {}, latency = .05, solveTime = 0, maxHeld = 1, maxPause = 1.5, extra = 8, sprintBy, blockedBends, taps = false }, empty = false) {
  const rooms = unfurnished
    ? apartmentTestWorlds(load, frame, () => ({ placedDecorations: [], placedToys: [] }))
    : rearrange(edits);
  const world = rooms[from], offset = apartmentOffset(from);
  const clearance = apartmentClearance(rooms, world.catScale);
  const begin = start ? point(start[0] - area(from).x, start[1] - area(from).z) : world.home;
  const course = apartmentTrail(world, begin, from, rooms);
  const drawings = [];
  for (const overview of [true, false]) {
    const lens = trailLens(from, width, height, overview, width);
    const at = stop => {
      if (typeof stop[0] === 'number' && !blockedBends) assert.ok(clearance.free(point(...stop)), name + ' bend on furniture ' + stop);
      if (typeof stop[0] === 'number') return projectWorld(point(stop[0] - area(from).x, stop[1] - area(from).z), width);
      const [room, model] = stop, id = rooms[room].objects.find(o => o.modelId === model).instanceId;
      const marker = course.markers(true).find(p => p.id === (room === from ? id : room + ':' + id));
      assert.ok(marker, name + ' has no landing on ' + model);
      return marker;
    };
    let drawing, tip = projectWorld(begin, width);
    // A neighbouring room can lie beyond the edge of the closer view.
    const visible = strokes.flat().map(at).map(lens.show).every(p => Math.abs(p.x) * lens.scale <= width / 2 && Math.abs(p.y) * lens.scale <= height / 2);
    assert.ok(visible || !overview, name + ' leaves the overview');
    if (!visible) continue;
    for (const stroke of strokes) {
      const line = taps ? stroke.map(at) : fingerLine([tip, ...stroke.map(at)], lens);
      drawing = course.plan(drawing, line, lens.size, lens, overview);
      const { result } = drawing;
      assert.ok(result.beats.length && !result.trimmed && result.blocked === undefined, name + (overview ? ' overview' : ' room') + ' stroke was cut short');
      tip = result.preview.at(-1);
    }
    const travel = drawing.result.beats[0].native, seen = itinerary(travel.legs, from, rooms);
    const view = name + (overview ? ' overview' : ' room view');
    checkLegs(travel.legs, from, rooms, clearance, view);
    assert.ok(follows(seen, expect), view + ' visited ' + names(seen) + '; expected ' + names(expect));
    drawings.push(travel);
  }

  if (!errands) { console.log(name + ': ' + names(expect) + '; drawn only'); return; }

  // Play the overview drawing through the native actor and live household.
  const travel = drawings[0], goal = travel.path.at(-1);
  const floor = householdFloor(apartmentObjects(rooms, 'diningRoom').objects);
  const toScene = p => translated(p, offset);
  resetCatActor();
  delayCatPlans(latency, solveTime);
  const approachingFlag = { value: undefined };
  const crowd = empty ? undefined : household(floor, toScene(travel.path[0]), away, errands, sleepers, trailDeparture(travel, offset), approachingFlag);
  const positionValue = { value: toScene(travel.path[0]) };
  const trafficLanes = crowd && { value: crowd.step(0, positionValue.value) };
  // A previous finish may be in the open aisle beyond the room editor's
  // placement square. Use the same retained position as the game.
  const props = { active: true, world: { ...world, home: begin }, trailAnchor: begin,
    apartmentOffset: offset, readFloor: () => floor, trafficLanes, positionValue, approachingFlag };
  render({ ...props, playback: idle });
  drawCat(0);
  assert.ok(gap(positionValue.value, toScene(begin)) < .01, name + ' moved before Start');
  const done = [];
  render({ ...props, playback: walking, activityKey: 'trail-1-0', travel, onRoomStepComplete: (_, p) => done.push(p) });
  // Check the actor, not just the original planner output. A detour
  // must still visit each drawn room and touch down on each requested top.
  const trail = [travel.path[0]];
  const tops = travel.legs.filter(l => l.kind === 'hop' && !grounded(l.path.at(-1)))
    .map(l => l.stepTo ?? l.path.at(-1));
  let landed = 0, activeLegs = travel.legs, originalGap = 0, activeGap = 0;
  let bedClearance = Infinity;
  const sleeping = Object.fromEntries(sleepers.map(id => {
    const { pillow, fixture } = nightStations(floor).beds[id];
    return [id, { pillow, x: Math.sin(fixture.front), z: Math.cos(fixture.front) }];
  }));
  let time = 0, held = 0, still = 0, longest = 0, paused, peak = 0, closest = [Infinity], revision = 0, frames = 0;
  let sprintAt;
  let slow = 0, slowest = 0, slowTotal = 0;
  while (!done.length && time < travel.duration + TRAIL_PATIENCE + 10) {
    const dt = tick[frames++ % tick.length], before = positionValue.value, last = trafficLanes?.value;
    time += dt;
    if (crowd) trafficLanes.value = crowd.step(time, before);
    drawCat(dt);
    const now = positionValue.value, state = actorState();
    trail.push([...state.position]);
    if (landed < tops.length && Math.hypot(...tops[landed].map((v,k) => v - state.position[k])) < .1) landed++;
    const where = `${name} at ${time.toFixed(2)} s, plan ${plan(now).map(v => v.toFixed(2))}`;
    if (state.passage?.speed === 0) held += dt;
    // Measure rolling traffic delays separately from deliberate pivots,
    // jump gathers and full stops. Use actual motion, not the clip speed.
    const pace = state.passage?.speed ?? 1;
    if (pace > 0 && pace < .95 && grounded(now) && gap(now, before) < dt) {
      slowTotal += dt;
      slow += dt;
      slowest = Math.max(slowest, slow);
    } else slow = 0;
    still = Math.hypot(gap(now, before), now[1] - before[1]) / dt < .1 ? still + dt : 0;
    if (still > longest) { longest = still; paused = plan(now); }
    if (grounded(now) && gap(now, before) >= 2*dt) sprintAt ??= time;
    peak = Math.max(peak, gap(now, before) / dt);
    if (grounded(now)) assert.ok(clearance.free(plan(now)), where + ' inside furniture');
    if (crowd) residents.forEach((id, j) => {
      const d = sweptGap(before, now, last[j], trafficLanes.value[j]);
      const sleeper = sleeping[id];
      if (sleeper) {
        assert.ok(d >= .49, where + ' brushed ' + id);
        // The game allows sharing the bed between the pillows. Check
        // the whole sleeper axis, including the legs, on every frame.
        const { pillow, x, z } = sleeper;
        const along = Math.max(-1, Math.min(1, (now[0]-pillow[0])*x + (now[2]-pillow[2])*z));
        bedClearance = Math.min(bedClearance, Math.hypot(now[0]-pillow[0]-along*x, now[2]-pillow[2]-along*z));
        return;
      }
      if (d < closest[0]) closest = [d, id, time, plan(now)];
    });
    if (state.detours !== revision) {
      revision = state.detours;
      activeLegs = actorRouteLegs();
      checkLegs(activeLegs, from, rooms, clearance, where + ' detour ' + revision);
    }
    if (only === '--compare' && grounded(now)) {
      const deviation = routeGap(state.position, activeLegs);
      activeGap = Math.max(activeGap, deviation);
      originalGap = Math.max(originalGap, revision ? routeGap(state.position, travel.legs) : deviation);
    }
  }
  const report = `${name}: ${names(expect)}; ${travel.distance.toFixed(1)} m, planned ${travel.duration.toFixed(1)} s, took ${time.toFixed(1)} s, ` +
    `held ${held.toFixed(2)} s, longest pause ${longest.toFixed(2)} s at ${paused?.map(v => v.toFixed(1))}, ${revision} detours` +
    (empty ? ', empty apartment' : `, closest ${closest[0].toFixed(2)} m (${closest[1]} at ${closest[2]?.toFixed(1)} s, plan ${closest[3]?.map(v => v.toFixed(1))})`);
  console.log(report + `, traffic below 1 m/s ${slowTotal.toFixed(2)} s (longest ${slowest.toFixed(2)} s)`);
  if (only === '--compare') console.log('  peak floor offset (m) original', originalGap.toFixed(3), 'active', activeGap.toFixed(3));
  const problems = [];
  if (crowd && sleepers.length) {
    console.log(name, 'minimum gap to occupied bed axes', bedClearance.toFixed(3));
    assert.ok(bedClearance > bedGap, name + ' overlaps sleeper');
  }
  if (done.length !== 1) problems.push('never finished');
  else if (Math.hypot(...goal.map((v, k) => v - done[0][k])) > .02) problems.push('gave up ' + gap(goal, done[0]).toFixed(2) + ' m from the finish');
  if (landed !== tops.length) problems.push('visited only ' + landed + ' of ' + tops.length + ' tops');
  const actual = itinerary([{ kind: 'walk', path: trail }], from, rooms);
  if (names(actual) !== names(expect.filter(area))) problems.push('crossed doors ' + names(actual));
  if (closest[0] < .59) problems.push('walked into ' + closest[1]);
  if (peak > CAT_GALLOP_SPEED + 1e-6) problems.push('teleported, ' + peak.toFixed(1) + ' m/s');
  if (sprintBy) {
    console.log(name, 'time to 2 m/s', sprintAt?.toFixed(2));
    if (!(sprintAt <= sprintBy)) problems.push('slow departure');
  }
  if (held > maxHeld) problems.push('stalled for ' + held.toFixed(2) + ' s');
  if (longest > maxPause) problems.push('paused for ' + longest.toFixed(2) + ' s including turns');
  if (time > travel.duration + extra) problems.push('finished ' + (time - travel.duration).toFixed(1) + ' s late');
  if (empty && (revision || held)) problems.push('unexpected traffic in empty apartment');
  if (crowd) for (const [id, metres] of Object.entries(moved)) if (crowd.travelled[id] < metres) problems.push(id + ' only moved ' + crowd.travelled[id].toFixed(2) + ' m');
  if (problems.length) summary.push(name + ': ' + problems.join(', '));
  return time;
}

const parked = { alex: [13, 10.5], mia: [13, 9.5], maple: [-5.5, .3] };
const courses = {
  // One run combines a blocked shelf exit, backtracking through a
  // doorway, a second jump and a dog crossing the return leg.
  switchback: { from: 'livingRoom', latency: .15,
    strokes: [[['livingRoom', 'sofaBlueClassic'], ['livingRoom', 'shelfWood'], ['diningRoom', 'sofaCreamCloud']],
      [[5.83, .9], [5.83, -1], [5.83, .9], [.9, 5.79], [-.8, 5.79], ['kidsRoom', 'kidsCottageBed']],
      [[-.8, 5.79], [.9, 5.79], [4.6, 5.4], [4.6, 2.8], [4.6, 5.4]]],
    expect: ['sofaBlueClassic', 'shelfWood', 'sofaCreamCloud', 'bedroom', 'bedroom', 'kidsRoom', 'kidsCottageBed', 'kidsRoom'],
    away: { ...parked, alex: [7.25, 4.32], maple: [4, 11.9] },
    errands: [{ at: 9, goals: { alex: [5.9, 2.6], maple: [1, 5.79] } },
      { at: 16, goals: { mia: [5.5, 6], maple: [5.9, 4.4] } }], moved: { maple: 4, alex: 1 } },
  // The person covers the run-out from the far side of the bookcase.
  // Keep the landing on each sofa and replan the drop before takeoff.
  shelfExit: { from: 'livingRoom',
    strokes: [[['livingRoom', 'sofaBlueClassic'], ['livingRoom', 'shelfWood'], ['diningRoom', 'sofaCreamCloud']]],
    expect: ['sofaBlueClassic', 'shelfWood', 'sofaCreamCloud'],
    away: { ...parked, alex: [7.25, 4.32] }, errands: [], maxHeld: .5, extra: 4 },
  // At overview scale a remote shelf marker nearly overlaps the hallway.
  hallway: { from: 'bathroom', blockedBends: true,
    strokes: [[[7.46, 1.6], [7.46, 3.2], [5.83, .9], [5.83, -.9]]], expect: ['bathroom', 'bedroom'] },
  // Two doors, two separate support chains and back to the first room.
  stools: { from: 'kidsRoom', edits: [['kitchen', 'kitchenModernIslandSage', .1, .75, 1]],
    strokes: [[[-.8, 5.79], [.9, 5.79], ['kitchen', 'kitchenModernIslandSage']], [[4.6, 11.6], [.9, 5.79], [-.8, 5.79], ['kidsRoom', 'deskWoodA']]],
    expect: ['kidsRoom', 'kitchenModernIslandSage', 'kidsRoom', 'deskWoodA'],
    away: { ...parked, maple: [4.8, 7.2] }, errands: [{ at: 2, goals: { maple: [1.2, 8.2] } }, { at: 9, goals: { alex: [5.6, 8.6], maple: [4.9, 11.9] } }],
    moved: { maple: 2 } },
  // Two adjacent narrow doors, a turned bed, and people coming the other way.
  laundry: { from: 'bathroom', edits: [['bedroom', 'japaneseSeat', .9, .9, 1]],
    strokes: [[[7.85, 1.7], [7.76, 3.2], [5.83, .9], [5.83, -.9], ['bedroom', 'bedroomDoubleBed']],
      [[5.83, -.9], [5.83, .9], [7.76, 3.2], [7.85, 1.7], ['bathroom', 'bathroomWcFurniture']]],
    expect: ['bathroom', 'bedroom', 'bedroomDoubleBed', 'bedroom', 'bathroom', 'bathroomWcFurniture'],
    away: { alex: [4.4, 4.3], mia: [9.4, 5], maple: [-5.5, .3] },
    errands: [{ at: 1.5, goals: { mia: [6, 3.4] } }, { at: 7, goals: { alex: [7.4, 3.3], maple: [1, 5.8] } }, { at: 22, goals: { alex: [9.4, 6] } }], maxHeld: 3, moved: { alex: 1.5, mia: 1.5 } },
  // Office, kids' room and dining tops, then home through the first door.
  desks: { from: 'office', edits: [['office', 'japaneseSeat', -1.2, -.6, 2], ['diningRoom', 'livingSmallTable', 1.5, .3, 1]],
    strokes: [[[-.8, 12.28], [.9, 12.28], [.9, 5.79], [-.8, 5.79], ['kidsRoom', 'kidsCottageBed']],
      [[-.8, 5.79], [.9, 5.79], ['diningRoom', 'kitchenDiningTable']], [[4.8, 6.2], [4.8, 11.9], [.9, 12.28], [-.8, 12.28], ['office', 'deskOffice']]],
    expect: ['office', 'kidsRoom', 'kidsCottageBed', 'kidsRoom', 'kitchenDiningTable', 'office', 'deskOffice'],
    away: { alex: [6, 9.5], mia: [9.5, 5.2], maple: [5.8, 4.6] },
    errands: [{ at: 4, goals: { maple: [.9, 5.79] } }, { at: 13, goals: { alex: [1, 11.8], mia: [5, 6.2] } }, { at: 20, goals: { maple: [5.5, 3] } }],
    moved: { alex: 2, mia: 2, maple: 3 } },
  // Every private room in one unbroken line. Maple parks on the exact
  // finish. The cat should get there before the next errand at t=34 s.
  tour: { from: 'kitchen', start: [5.6, 11.9], edits: [['kitchen', 'kitchenModernIslandSage', .1, .75, 2], ['bedroom', 'japaneseSeat', 1, .5, 1]],
    strokes: [[[5.6, 6.2], [7.76, 3.2], [7.85, .5], [7.76, 3.2], [5.83, .9], [5.83, -1], [5.83, .9], [4.6, 5.4],
      [.9, 5.79], [-1, 5.79], [.9, 5.79], [4.9, 6.2], [4.9, 11.9], [.9, 12.28], [-1, 12.28], [.9, 12.28], [5.6, 11.9]]],
    expect: ['bathroom', 'bathroom', 'bedroom', 'bedroom', 'kidsRoom', 'kidsRoom', 'office', 'office'],
    away: { alex: [9.4, 5], mia: [12, 9], maple: [3.8, 11.8] },
    errands: [{ at: 2, goals: { alex: [7.3, 3.6] } }, { at: 9, goals: { alex: [5, 6], maple: [1.2, 6] } }, { at: 16, goals: { mia: [8, 8.6], maple: [5.6, 11.9] } }, { at: 34, goals: { maple: [3.2, 11.8] } }], maxHeld: .5, extra: 7,
    moved: { alex: 3, mia: 2, maple: 4 } },
  // Four tops in two rooms with a mid-run arrival at the counter.
  counters: { from: 'diningRoom', edits: [['kitchen', 'kitchenModernIslandSage', .1, .75, 2], ['diningRoom', 'sofaCreamCloud', 1, -1.2, 2], ['diningRoom', 'kitchenDiningTable', -1.4, .5, 1]],
    strokes: [[['diningRoom', 'sofaCreamCloud']], [['kitchen', 'kitchenModernIslandSage']], [['kitchen', 'kitchenModernSinkSage']], [[1.3, 6.2], ['diningRoom', 'kitchenDiningTable']]],
    expect: ['sofaCreamCloud', 'kitchenModernIslandSage', 'kitchenModernSinkSage', 'kitchenDiningTable'],
    away: { alex: [6, 11.9], mia: [9.6, 5.2], maple: [5.8, 1] },
    errands: [{ at: 3, goals: { alex: [1.8, 10.2] } }, { at: 8, goals: { mia: [5.4, 5.6], maple: [3.6, 5.4] } }], moved: { alex: 2, mia: 2, maple: 2 } },
  // A knot that crosses itself twice and uses one door four times.
  knot: { from: 'diningRoom', start: [5.9, 4.4],
    strokes: [[[5.83, 1], [5.83, -.9], [4.9, -.9], [5.83, -.9], [5.83, 1], [4.5, 5.6], [5.8, 8], [5.6, 11.9], [1.1, 11.9], [1.1, 6], [5.8, 5]],
      [[5.83, 1], [5.83, -1]], [[5.83, 1], [3.6, 5.6]]],
    expect: ['bedroom', 'bedroom', 'bedroom', 'bedroom'],
    away: { alex: [9.4, 5], mia: [1, 1.2], maple: [4, 11.9] },
    errands: [{ at: 1, goals: { alex: [5.9, 2.6] } }, { at: 6, goals: { alex: [9.4, 6], maple: [5.6, 7] } }, { at: 12, goals: { maple: [5.83, .7] } }, { at: 19, goals: { maple: [7.4, 3.5] } }],
    moved: { alex: 4, maple: 5 } },
};
// Face away from the first straight and run it in both directions.
// A sniffing dog has to choose a side without cutting off the return.
for (const distance of [.8, 1, 1.15, 1.35, 1.7]) for (const side of [-.28, 0, .28]) {
  const maple = [5.83 + side, 4.4 - distance];
  courses['launch-' + distance + '-' + side] = {
    from: 'diningRoom', start: [5.83, 4.4], strokes: [[[5.83, 1], [5.83, 4.4]]], expect: [],
    away: { ...parked, maple }, errands: [{ at: 0, goals: { maple } }],
    moved: { maple: .7 }, sprintBy: 2, maxHeld: .1, extra: 3,
  };
}
// Replay in the unfurnished apartment. A person approaches the only
// exit while the cat is looping inside and the dog is sniffing by the door.
// Start the errand on either side of the dog's first sidestep as well.
for (let tick = 0; tick <= 24; tick++) {
  const at = tick / 4, maple = [5.83, -1.7];
  // The walker can intercept both detours between the 1 s and 1.5 s
  // samples. Check that window with fast and late dispatch as well.
  const crossing = at >= .75 && at <= 1.5;
  if (!crossing && tick % 2) continue;
  for (const ms of crossing ? [50, 150, 250] : [150]) {
    const key = 'doorLoop-' + at + (ms === 150 ? '' : '-' + ms + 'ms');
    courses[key] = {
      from: 'bedroom', unfurnished: true, start: [5.6, -.9],
      strokes: [[[5.6, -3.9], [2.5, -4], [2.5, -1], [5.83, -1], [5.83, 1], [5.83, 3.6]]],
      expect: ['bedroom'], away: { ...parked, alex: [5.2, 2.8], maple },
      errands: [{ at: 0, goals: { maple } }, { at, goals: { maple, alex: [2, -3.4] } }],
      // A new sniff before the first stride used to reverse the cat twice.
      latency: ms / 1000, maxHeld: .25, maxPause: 1, extra: at <= .75 ? 2.5 : 5, moved: { maple: 1 },
    };
  }
}
// Cross the bedroom twice while the occupants are asleep. Check the
// full length of each sleeper, including the feet at the end of the bed.
for (const sleepers of [['alex'], ['mia'], ['alex','mia']]) {
  courses['bed-'+sleepers.join('-')] = { ...courses.laundry, edits: [], sleepers,
    errands: [{ at: 2, goals: { maple: [5.83, .8] } }, { at: 8, goals: { maple: [5.2, 5] } }],
    moved: { maple: 2 } };
}
// Meet a runner at the kids' room threshold. A greeting targets the
// runner's previous position and can cross its path in either direction.
for (const x of [0, .35, 1.2, 2.4]) {
  courses['greeting-' + x] = {
    from: 'kidsRoom', unfurnished: true, start: [-3.45, 3.8],
    strokes: [[[-1.2, 5.79], [.9, 5.79], [4, 5.79], [5.83, 3]]],
    expect: ['kidsRoom'], away: { ...parked, maple: [x, 5.79] },
    errands: [{ at: 0, goals: { maple: 'greet' } }],
    latency: .15, maxHeld: .1, maxPause: .5, extra: 2,
  };
}
// A dog reaches the kids' door before the cat. Shift two different
// crossings by less than two seconds while dispatch is 150 ms late.
for (const [name, first, second, last] of [['dogFirst',2.4,13.8,18.4], ['dogAlongside',3.6,13.2,19.6]]) {
  courses[name] = { ...courses.desks, latency: .15,
    errands: courses.desks.errands.map((e, i) => ({ ...e, at: [first, second, last][i] })) };
}
// A tenth of a second changes which side of the door the cat can take.
// Keep the later errands fixed so the dog still has to return to its goal.
courses.dogFirst.maxHeld = .5;
for (const at of [1.3, 1.4, ...Array.from({ length: 31 }, (_, i) => (30+i)/20),
  3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 4]) {
  // A second detour around a yielding dog used to add over seven
  // seconds to this course even when the cat never fully stopped.
  courses['dogDoor-' + at] = { ...courses.dogFirst, extra: 6,
    errands: courses.dogFirst.errands.map((e, i) => i ? e : { ...e, at }) };
}
// Maple reaches the return bend just ahead of the cat, then leaves
// the finish as it comes back. Keep the original tour's time budget.
function returnBend(shift) {
  return { ...courses.tour, latency: .15,
    errands: courses.tour.errands.map((e, i) => ({ ...e, at: e.at + (i % 2 ? -shift/2 : shift) })) };
}
// Near a crossing, two replies can arrive before the same footfall.
// At 2.9 the dog is still distant and the fresher forecast matters.
for (const [name, shift] of [
  ['dogAtBendEarly',1.65], ['dogAtBend',1.8], ['dogAtBendLate',1.95],
  ['dogCrossing',2], ['dogBesideWalker',2.15], ['dogLeaving',2.4], ['dogLeavingLate',2.7],
  ['dogApproachingEarly',2.875], ['dogApproaching',2.9], ['dogAndWalkerLeaving',3.15],
]) {
  courses[name] = returnBend(shift);
}
// Separate time spent waiting for JS from time spent solving. During
// the solve the dog keeps moving and the chosen footfall can expire.
// Include two starts on either side of the change in household errand.
for (const shift of [2.875, 2.9, 2.925]) {
  for (const ms of [50, 180]) {
    courses[`return-busy-${shift}-${ms}ms`] = {
      ...returnBend(shift), latency: .05, solveTime: ms / 1000,
    };
  }
}
// Alex stands just beyond the bathroom jamb, occupying the normal lane.
courses.visitor = { ...courses.laundry, latency: .15, maxHeld: .5,
  errands: courses.laundry.errands.map((e, i) => i === 2 ? { ...e, at: 24.4 } : e) };

// Alex enters first. The next arrival can reach the bathroom jamb
// before the cat comes around the hamper, or meet it in the opening.
for (const [id, at] of [['maple', 5], ['maple', 5.9], ['maple', 6], ['maple', 6.1], ['maple', 7.2], ['maple', 8], ['mia', 5]]) {
  const alex = [10, -1.3];
  courses[`bath-${id}-${at}`] = {
    from: 'bathroom', latency: .15,
    strokes: [[['bathroom', 'bathroomWcFurniture']], [['livingRoom', 'sofaBlueClassic']], [['livingRoom', 'shelfWood']]],
    expect: ['bathroomWcFurniture', 'bathroom', 'sofaBlueClassic', 'shelfWood'],
    away: { ...parked, alex: [7.75, 3.35], [id]: [6.62, 3.2] },
    errands: [{ at: 0, goals: { alex } }, { at, goals: { alex, [id]: [9.4, .4] } }],
    moved: { alex: 4, [id]: 1 }, maxHeld: id === 'mia' || at >= 7 ? .5 : 1.5, extra: 5,
  };
}
// Repeat with the night routine's exact basin reservation and approach.
for (const at of [4.9, 5, 5.1]) {
  courses[at === 5 ? 'bath-night' : `bath-night-${at}`] = {
    ...courses['bath-mia-5'],
    errands: [{ at: 0, goals: { alex: 'brush' } }, { at, goals: { alex: 'brush', mia: [9.4, .4] } }],
  };
}
// Later arrivals find the cat slowed or stopped behind Alex a few steps
// inside. They must still leave it the door, however slowly it comes.
for (const [name, course, times] of [['bath-night-late', 'bath-night', [5.9, 6, 6.1, 6.2, 6.35, 6.5, 6.7, 6.8, 7.2, 8]],
  ['bath-maple-late', 'bath-maple-6', [6.4, 6.5, 6.6, 6.7, 6.8]], ['bath-mia-late', 'bath-mia-5', [5.5, 6, 6.5, 7.5, 8]]]) {
  // A low traffic hold can still hide a slow pivot after a detour.
  for (const at of times) courses[name + '-' + at] = { ...courses[course], maxPause: 1,
    errands: courses[course].errands.map((e, i) => i ? { ...e, at } : e) };
}

// A second person and the dog arrive together while Alex is still
// near the basin. Check the original errand as well as the cat's route.
const night = courses['bath-night'];
for (const at of [5.5, 6.5, 7]) {
  courses['bath-queue-'+at] = { ...night, maxPause: 1, away: { ...night.away, maple: [5.6,3.4] },
    errands: [night.errands[0], {at, goals: {alex: 'brush', mia: [9.4,.4], maple: [8.6,1.6]}}],
    moved: { ...night.moved, maple: 1 } };
}
function lateNight(at, latency) {
  return { ...night, latency, errands: [night.errands[0], { ...night.errands[1], at }] };
}
for (const at of [6, 6.5]) courses['bath-delayed-'+at] = lateNight(at,.25);

// Returning past the fridge, Maple approaches head-on and Alex crosses
// the other escape lane. The dog then turns back towards the dining area.
const fridgeStarts = [
  ...[4.75, 5.1, 5.45].flatMap(x => [1.4, 2.1, 2.8, 3.2, 3.6].map(at => [x, at])),
  ...[4.75, 4.9, 5.1].flatMap(x => [1.9, 2, 2.2, 2.3, 3.5, 3.7].map(at => [x, at])),
  ...[4.6, 4.82, 5, 5.2, 5.3].flatMap(x => [1.7, 2.15, 2.25, 2.4, 2.6, 3, 3.4].map(at => [x, at])),
];
for (const [x, at] of fridgeStarts) {
  courses[`fridge-${x}-${at}`] = {
    from: 'kitchen', start: [1.42, 11.94], latency: .15,
    strokes: [[['diningRoom', 'sofaCreamCloud']]], expect: ['sofaCreamCloud'],
    away: { ...parked, maple: [x, 5.8], alex: [7.3, 7.2] },
    errands: [{ at, goals: { maple: [4.95, 8.2], alex: [3, 8.28] } },
      { at: at + 4, goals: { maple: [4.75, 2.2] } }],
    moved: { maple: 1, alex: 1 }, maxHeld: .5, extra: 5,
  };
}

// A stationary reader just beyond the stool leaves an open aisle. Start
// planning before touchdown instead of braking at their feet to turn back.
for (const [x, z] of [[4.85, 7.6], [5.1, 7.9], [5.35, 7.9]]) {
  courses[`reader-${x}-${z}`] = {
    from: 'kitchen', taps: true, latency: .15,
    strokes: [[['kitchen', 'kitchenModernIslandSage']], [['diningRoom', 'sofaCreamCloud']],
      [['livingRoom', 'sofaBlueClassic']], [['livingRoom', 'shelfWood']]],
    expect: ['kitchenModernIslandSage', 'sofaCreamCloud', 'sofaBlueClassic', 'shelfWood'],
    away: { ...parked, mia: [x, z] }, errands: [], maxHeld: 0, extra: 4.25,
  };
}

// The finger turns back above furniture inside the bathroom. The visit
// must survive in both views, not vanish from an apparently valid trail.
for (const [i, tip] of [[7.46, 1.4], [7.46, 1], [7.76, .9]].entries()) courses['visit' + (i + 1)] = {
  from: 'livingRoom', blockedBends: true, strokes: [[[8.9, 5], [7.95, 3.4], tip, [7.95, 3.4], [5.83, .9]]], expect: ['bathroom', 'bathroom'],
};
// All four doorways, three origins, two lenses. Include reversals
// on furniture and short excursions just inside the doorframe.
function doorSweep() {
  let count = 0;
  for (const [id,x,z,u,v] of [['bathroom',7.46,2.45,0,-1], ['bedroom',5.83,0,0,-1],
    ['kidsRoom',0,5.79,-1,0], ['office',0,12.28,-1,0]]) {
    for (const [from,end] of [['diningRoom',[4.6,4.6]],['livingRoom',[9.6,7.6]],['kitchen',[4.9,11.9]]]) {
      const room = base[from], course = apartmentTrail(room, room.home, from, base);
      for (const overview of [true,false]) {
        const lens = trailLens(from,width,height,overview,width);
        const door = [x-u*.7,z-v*.7], inside = [x+u*.35,z+v*.35];
        for (const side of [-.3,0,.3]) for (const depth of [.5,.8,1.1,1.5,2,2.6]) {
          const apex = [x+u*depth+v*side,z+v*depth+u*side];
          const stops = [door,inside,apex,inside,door,end].map(([a,b]) => point(a-area(from).x,b-area(from).z));
          const ink = fingerLine([room.home, ...stops].map(p => projectWorld(p,width)), lens);
          const {result} = course.plan(undefined, ink, lens.size, lens, overview);
          const which = [from,id,overview,side,depth].join(' ');
          assert.ok(!result.trimmed && result.blocked===undefined && result.beats.length,which+' incomplete');
          const visits = itinerary(result.beats[0].native.legs,from,base);
          assert.equal(visits.filter(v=>v===id).length,2,which+' '+names(visits));
          count++;
        }
      }
    }
  }
  console.log(count+' doorway returns, none trimmed or skipped');
}
// A close pass may use only the exact position checked by the solver.
function checkDoorPass() {
  const { catRunPassage, trailConflict } = load('@/utils/native-cat-traffic');
  const beside = point(0,.67);
  const legs = [{ kind: 'walk', path: [point(-1,0),point(1,0)], duration: 2, ramp: .18, trailLength: 2, passBeside: beside }];
  const far = point(8,8), scenePoint = p => p;
  for (const [occupant, blocked] of [[beside,false],[point(0,.66),true],[point(0,.4),true]]) {
    const lanes = [far,far,occupant];
    assert.equal(trailConflict(legs,.53,lanes,scenePoint),blocked);
    for (const fps of [15,30,60,120]) {
      const rate = catRunPassage(undefined,legs,.76,1/fps,lanes,scenePoint,undefined,true).speed;
      assert.equal(rate < 1,blocked,'unexpected door clearance at '+fps+' FPS');
    }
  }
}

// A walker asked to step aside turns on the spot first. The cat should be
// past before that first step, not brake until it closes the lane.
function checkTurningWalker() {
  const { catRunPassage } = load('@/utils/native-cat-traffic');
  const legs = [{ kind: 'walk', path: [point(-20,0),point(20,0)], duration: 12, ramp: .18, trailLength: 40 }];
  const far = point(8,8), end = (lost = 0) => [1e6,lost,.95], scenePoint = p => p;
  const pace = (side, lost, fps) => {
    const walker = point(1.5,side);
    const lanes = [walker,far,far,point(1.5,side-.4),point(1.5,side-.8),end(lost),end(),end()];
    return catRunPassage(undefined,legs,6,1/fps,lanes,scenePoint,undefined,true)?.speed ?? 1;
  };
  for (const fps of [15,30,60,120]) {
    assert.equal(pace(.75,1.1,fps),1,'braked for a walker still turning at '+fps+' FPS');
    assert.ok(pace(.75,.1,fps) < 1,'ran into the first step of a walker at '+fps+' FPS');
    assert.ok(pace(.72,1.1,fps) < 1,'passed a turning walker too closely at '+fps+' FPS');
  }
}

// Test both sides of each real doorway, independently of the floor
// solver. The first step must be released even if the cat stays nearby.
function checkDoorYield(scenePlan, floor) {
  const { residentsAt } = load('@/utils/native-cat-traffic');
  let tested = 0;
  for (const { door } of PLAN_ROOMS) if (door) for (const sign of [-1, 1]) {
    const at = d => scene(door.x + (door.vertical ? d*sign : 0), door.z + (door.vertical ? 0 : d*sign));
    const start = at(-1.7), target = at(1.7);
    const alex = { ...scenePlan.trips.alex, path: [start, at(0), target], goal: target,
      facing: Math.atan2(target[0]-start[0],target[2]-start[2]), activity: 'look' };
    const current = { ...scenePlan, trips: { ...scenePlan.trips, alex } };
    const future = frame => residentsAt(residentLanes(current, frame,
      residents.map(id => frame.actors[id].position)), .6)[0];
    let frame = beginScene(current);
    assert.deepEqual(future(frame), start);
    for (let i=0; i<12; i++) {
      frame = advanceTrailScene(current,frame,1/30,at(1.6-.15*i));
      assert.ok(frame.actors.alex.doorYield && gap(frame.actors.alex.position,start)<1e-6);
      assert.deepEqual(future(frame), start, 'projected a step through an occupied door');
    }
    const timeout = advanceTrailScene(current,{...frame,seconds:3},1/30,at(.2));
    assert.ok(!timeout.actors.alex.doorYield, 'held the door beyond the yield window');
    // At the same timeout a moving cat can still be clearing the near jamb.
    const crossing = advanceTrailScene(current,{...frame,seconds:3},1/30,at(-.15));
    assert.ok(crossing.actors.alex.doorYield, 'projected a walker into the cat leaving the doorway');
    const clear = advanceTrailScene(current,crossing,1/30,at(-.85));
    assert.ok(!clear.actors.alex.doorYield, 'walker waited after the near jamb was clear');
    // Repeat with a follower one step nearer the jamb. The first resident
    // has just cleared it after the initial three seconds have elapsed.
    const queued = { ...alex, path: [at(-1.1), at(0), target], yieldTo: 'mia', yieldFrom: at(0) };
    const pair = { ...current, trips: { ...current.trips, alex: queued } };
    const waiting = advanceTrailScene(pair,{...beginScene(pair),seconds:4.4},1/30,at(.8));
    assert.ok(waiting.actors.alex.doorYield, 'a queued walker cut off the approaching cat');
    const released = advanceTrailScene(pair,{...waiting,seconds:7.4},1/30,at(.8));
    assert.ok(!released.actors.alex.doorYield, 'queued walker never released the doorway');
    // At the same distance a sprint towards the opening should reserve it,
    // whereas a cat running away must not stop a sniffing dog.
    const maple = { ...scenePlan.trips.maple, path: [at(-1.1), at(0), target], goal: target,
      facing: alex.facing, activity: 'sniff' };
    const dog = { ...scenePlan, trips: { ...scenePlan.trips, maple } };
    for (const speed of [-3, 3]) {
      const cat = at(2.6), next = at(2.6+speed);
      const tracked = { point: cat, vx: next[0]-cat[0], vz: next[2]-cat[2] };
      const step = advanceTrailScene(dog,{...beginScene(dog),cat: tracked},1/30,cat);
      assert.equal(!!step.actors.maple.doorYield, speed < 0, 'dog misread direction at the door');
      if (speed < 0) {
        const lanes = residentLanes(dog,step,residents.map(id => step.actors[id].position));
        assert.deepEqual(residentsAt(lanes,.6)[2],maple.path[0], 'waiting dog reserved the opening');
      }
    }
    // A greeting can be aimed at a previous cat position on the sill.
    // Wait outside the crossing, or use a real sidestep if already there.
    const arrival = at(0);
    const greet = {...maple, activity:'greet'};
    const greeting = {...dog,trips:{...dog.trips,maple:greet}};
    const runner = at(2.6);
    const velocity = {point:runner,vx:at(-.4)[0]-runner[0],vz:at(-.4)[2]-runner[2]};
    const reserved = advanceTrailScene(greeting,{...beginScene(greeting),cat:velocity},1/30,runner);
    assert.ok(reserved.actors.maple.doorYield,'greeting entered an incoming sprint');
    for (const activity of ['greet','sniff']) {
      const parked = {...dog,trips:{...dog.trips,maple:{...maple,activity,path:[arrival],goal:arrival}}};
      const ready = beginScene(parked);
      ready.actors.maple.ready=true;
      const approach = at(1.7);
      const blocked = advanceTrailScene(parked,{...ready,cat:{...velocity,point:approach}},1/30,approach);
      assert.equal(blocked.request,'maple',activity+' blocked the doorway');
      assert.ok(blocked.blockedDoor);
      const aside = avoidOccupant(floor,parked,blocked,'maple',approach);
      const motion = aside.playback.actors.maple;
      assert.deepEqual(motion.position,arrival,'teleported the dog');
      assert.ok(motion.aside && gap(aside.scene.trips.maple.path[motion.aside.next-1],arrival)>1.3,
        'no clear waiting spot at the door');
    }
    // A cat held to a crawl three metres inside still has the right of way,
    // also after a short stop. One that stays, or never arrives, does not.
    const near = { ...alex, path: [at(-1.1), at(0), target] };
    const hall = { ...current, trips: { ...current.trips, alex: near } };
    let slow = beginScene(hall), d = 3.6;
    const crawl = (seconds, speed) => {
      for (let i=0; i<seconds*30; i++) slow = advanceTrailScene(hall,slow,1/30,at(d -= speed/30));
      return !!slow.actors.alex.doorYield;
    };
    assert.ok(crawl(2,.3) && crawl(.5,0) && crawl(1.5,.3), 'walker cut off a cat slowed by traffic');
    assert.ok(!crawl(6,.1), 'walker waited without limit');
    slow = beginScene(hall); d = 3.6;
    assert.ok(!crawl(3.2,0), 'walker waited for a cat that stayed inside');
    for (let i=0; i<30; i++) frame = advanceTrailScene(current,frame,1/30,at(-3.2));
    assert.ok(gap(frame.actors.alex.position,start)>.25 && gap(future(frame),start)>.5,
      'walker failed to resume after crossing');
    tested++;
  }
  assert.equal(tested,8);
  console.log(tested,'doorway approaches released after crossing and at timeout');
}

function checkClock() {
  checkDoorPass();
  checkTurningWalker();
  const { trackedCat, dogClearsLane } = load('@/utils/household-traffic');
  const { advanceScene } = load('@/utils/household-motion');
  const floor = householdFloor(apartmentObjects(base, 'diningRoom').objects);
  const tasks = Object.fromEntries(residents.map(id => [id, ['diningRoom', 'wait']]));
  const positions = Object.fromEntries(residents.map(id => [id, scene(...parked[id])]));
  const start = scene(4, 5), half = scene(4 + 3.5 / 16, 5), end = scene(4 + 3.5 / 8, 5);
  const current = planScene(floor, { tasks, chapter: 'afternoon', day: 1 }, start, positions, { locations: {}, food: {} }, {});
  checkDoorYield(current,floor);
  // Keep the dog moving when the pursuing cat has had to brake.
  // A slow cat further back, passing beside or retreating can walk on.
  for (const [behind, side, speed, trot] of [
    [1,0,.5,true], [1,0,.2,false], [1,0,.9,true], [2,0,.9,false],
    [2,0,2,true], [1,.9,2,false], [1,0,-2,false], [1,0,0,false],
  ]) {
    const cat = scene(4-behind, 5+side);
    assert.equal(dogClearsLane(start, scene(5,5), cat, {point:cat,vx:speed,vz:0}), trot,
      'dog and cat sharing a lane ' + [behind,side,speed]);
  }
  // A finished sniff can yield before the cat stops. An active sniff,
  // a fixed blocker, a pass to one side or a retreat should not move it.
  const dog = scene(5.6, 11.9);
  // Both animals are approaching the same tile from different aisles.
  // A stopped dog must also release its forecast, then resume after the run.
  for (const activity of ['sniff','greet']) for (const fps of [24, 60, 120]) {
    const { residentsAt } = load('@/utils/native-cat-traffic');
    const maple = { ...current.trips.maple, activity, goal: dog,
      path: [scene(5.6, 10.1), dog], facing: 0 };
    const plan = { ...current, trips: { ...current.trips, maple } };
    const cat = scene(3.8, 11.9);
    let frame = beginScene(plan);
    for (let i=0; i<2*fps; i++) {
      frame = advanceTrailScene(plan, frame, 1/fps, cat, undefined, undefined, undefined, undefined, dog);
      assert.ok(gap(frame.actors.maple.position,dog) > 1, activity+' blocked the finish');
    }
    const stopped = frame.actors.maple.position;
    assert.ok(gap(stopped,maple.path[0]) > .5 && frame.actors.maple.flagYield);
    const lanes = residentLanes(plan,frame,residents.map(id => frame.actors[id].position));
    assert.deepEqual(residentsAt(lanes,.6)[2],stopped,'yielding dog still reserved the flag');
    for (let i=0; i<fps; i++) frame = advanceTrailScene(plan,frame,1/fps,cat);
    assert.ok(gap(frame.actors.maple.position,dog) < .6, 'dog did not resume');
  }
  for (const [activity, done, vx, dz, yieldNow, elapsed=0] of [
    ['sniff', false, 3, 0, true, .8], ['sniff', false, 3, .4, false, .8],
    ['sniff', false, 1, 0, false, .8], ['sniff', false, -3, 0, false, .8],
    ['sniff', true, 3, 0, true], ['sniff', true, 3, .8, false],
    ['greet', true, 3, 0, true], ['greet', true, -3, 0, false],
    ['sniff', true, -3, 0, false], ['sniff', false, 3, 0, false], ['wait', true, 3, 0, false],
  ]) {
    const maple = { ...current.trips.maple, activity, goal: dog, path: [dog] };
    const scenePlan = { ...current, trips: { ...current.trips, maple } };
    const state = beginScene(scenePlan);
    Object.assign(state.actors.maple, { position: dog, done, elapsed, ready: true });
    const cat = scene(4.1, 11.9 + dz);
    state.cat = { point: point(cat[0] - vx/30, cat[2]), vx, vz: 0 };
    const frame = advanceTrailScene(scenePlan, state, 1/30, cat);
    assert.equal(frame.request === 'maple' && !!frame.crowded, yieldNow, 'dog yielding in open space');
  }
  // Check a new run before the cat has built any velocity. Clip the
  // forecast to two metres and ignore naps, jumps and old start points.
  for (const [activity, dx, dz, leave, kind = 'walk', shift = 0] of [
    ['sniff', 1.3, .2, true], ['sniff', 1.3, .7, false], ['sniff', -1, 0, false],
    ['sniff', 3, 0, false], ['nap', 1.3, 0, false], ['sniff', 1.3, 0, false, 'hop'],
    ['sniff', 1.3, 0, false, 'walk', .5],
  ]) {
    const maple = { ...current.trips.maple, activity, goal: dog, path: [dog] };
    const plan = { ...current, trips: { ...current.trips, maple } };
    const state = beginScene(plan);
    state.actors.maple.ready = true;
    const cat = scene(5.6-dx, 11.9-dz);
    const path = [point(0,0), point(0,0), point(4,0)];
    const launch = trailDeparture({legs:[{kind, path}]}, point(cat[0],cat[2]+shift));
    const frame = advanceTrailScene(plan, state, 1/30, cat, undefined, undefined, undefined, launch);
    assert.equal(frame.request === 'maple' && !!frame.crowded, leave, 'departure ' + [activity, dx, dz, kind, shift]);
  }
  // A short new sniff can send a dog that already left the lane back
  // across the first stride. Longer jobs and active strides must continue.
  for (const [distance, speed, yieldNow] of [[.85, 0, true], [1.3, 0, false], [.85, .3, false]]) {
    const cat = scene(4.3, 11.9);
    const from = scene(5.6, 11.9 + distance);
    const maple = { ...current.trips.maple, activity: 'sniff', goal: dog, path: [from, dog] };
    const plan = { ...current, trips: { ...current.trips, maple } };
    const state = beginScene(plan);
    Object.assign(state.actors.maple, { position: from, speed, ready: false });
    const launch = [cat, scene(6.3, 11.9)];
    const frame = advanceTrailScene(plan, state, 1/30, cat, undefined, undefined, undefined, launch);
    assert.equal(frame.request === 'maple' && !!frame.crowded, yieldNow, 'return to lane ' + [distance, speed]);
  }
  const before = advanceScene(current, beginScene(current), 1 / 60, start);
  const slow = advanceTrailScene(current, before, .2, end);
  const twice = advanceScene(current, advanceScene(current, before, 1 / 16, half), 1 / 16, end);
  assert.deepEqual({ ...slow }, { ...twice, catFrame: .125 });
  assert.ok(Math.abs(slow.cat.vx - 3.5 * (1 - Math.exp(-.125 / .12))) < 1e-8);
  assert.equal(advanceTrailScene(current, before, .125, scene(9, 5)).cat.vx, 0);
  assert.equal(trackedCat(slow.cat, start, 0).vx, 0);
  let clock = slow, x = end[0];
  for (const dt of [1 / 120, .09, 1 / 60, .12, .016, .08]) {
    x += 3.5 * clock.catFrame;
    const expected = 3.5 + (clock.cat.vx - 3.5) * Math.exp(-clock.catFrame / .12);
    clock = advanceTrailScene(current, clock, dt, point(x, end[2]));
    assert.ok(Math.abs(clock.cat.vx - expected) < 1e-8, 'sprint mistaken for a cut on an uneven frame');
  }
  const waiting = { ...before, request: 'mia' };
  assert.equal(advanceTrailScene(current, waiting, .125, end), waiting);
}

// Optional fine sweep around the point where a walker and the cat
// can meet. Reuse the loaded rig, reset the actor for every course.
const only = process.argv[2];
// Move the same blocker from the landing across the first stride.
// Include the clear approaches on either side to catch needless detours.
if (only === '--shelf-sweep') {
  openSkin('orange');
  for (const x of [6.8, 7.05, 7.3, 7.55, 7.8]) for (const z of [3.7, 4, 4.3, 4.6, 4.9, 5.2]) {
    run({ ...courses.shelfExit, name: 'shelf-' + x + '-' + z, away: { ...parked, alex: [x,z] } });
  }
  assert.equal(summary.length, 0, summary.join('\n'));
  process.exit(0);
}
// Every 25 ms from 1.5 to 3.2 s, a range or one part of either:
// --bend-sweep, --bend-sweep 2.6 2.8, --bend-sweep 0/3
if (only === '--bend-sweep') {
  const args = process.argv.slice(3);
  const [part, parts] = args.at(-1)?.includes('/') ? args.pop().split('/').map(Number) : [0, 1];
  const [first, last] = args.length ? [args[0], args.at(-1)].map(shift => Number(shift)*40) : [60, 128];
  const whole = value => Math.abs(value - Math.round(value)) < 1e-6;
  assert.ok(args.length < 3 && whole(first) && whole(last) && first > 59.5 && first <= last && last < 128.5,
    'expected shifts from 1.5 to 3.2 in steps of .025');
  assert.ok(Number.isInteger(part) && Number.isInteger(parts) && part >= 0 && part < parts, 'expected a part such as 0/3');
  assert.ok(Math.round(first) + part <= Math.round(last), 'nothing to play in this part');
  openSkin('orange');
  for (let tick = Math.round(first) + part; tick <= Math.round(last); tick += parts) {
    run({ name: 'return-bend-' + tick/40, ...returnBend(tick/40) });
  }
  assert.equal(summary.length, 0, summary.join('\n'));
  process.exit(0);
}
// Compare the same drawing and clock with and without residents. The
// planned duration omits part of the actor's turning and landing time.
if (only === '--compare') {
  openSkin('orange');
  const selected = process.argv.slice(3);
  for (const name of selected.length ? selected : ['fridge-5.45-2.1', 'dogDoor-1.9', 'dogAtBend', 'bath-night-late-6.35']) {
    assert.ok(courses[name]?.errands, 'expected a playable course: ' + name);
    const course = { name, ...courses[name] };
    const empty = run(course, true);
    const occupied = run(course);
    console.log(name + ' traffic cost ' + (occupied - empty).toFixed(2) + ' s');
  }
  assert.equal(summary.length, 0, summary.join('\n'));
  process.exit(0);
}
if (only === '--night-sweep') {
  assert.ok(!process.argv[3] || ['50','150','250'].includes(process.argv[3]), 'expected latency in ms (50, 150 or 250)');
  openSkin('orange');
  for (const ms of [50, 150, 250]) {
    if (process.argv[3] && Number(process.argv[3]) !== ms) continue;
    for (let tick=110; tick<=150; tick++) {
      run({name: 'bath-night-'+tick/20+'-'+ms+'ms', ...lateNight(tick/20, ms/1000)});
    }
  }
  assert.equal(summary.length, 0, summary.join('\n'));
  process.exit(0);
}
if (only === 'greeting' || only === 'doorLoop' || only === 'launch' || only === 'dogDoor' || only === 'fridge') {
  openSkin('orange');
  for (const [name, course] of Object.entries(courses)) {
    if (name.startsWith(only+'-')) run({ name, ...course });
  }
  assert.equal(summary.length, 0, summary.join('\n'));
  process.exit(0);
}
if (!only || only === 'doors' || only === 'clock') checkClock();
if (only === 'clock') process.exit(0);
if (only === 'doors') doorSweep();
else if (only) {
  openSkin('orange');
  for (const name of process.argv.slice(2)) {
    assert.ok(Object.hasOwn(courses,name), 'unknown course ' + name);
    run({ name, ...courses[name] });
  }
} else {
  // As in the sweeps, reset the actor per course and load the rig once
  // per worker. Spread adjacent variations of each course across workers.
  doorSweep();
  const names = Object.keys(courses), workers = 4;
  await Promise.all(Array.from({ length: workers }, async (_,i) => {
    const batch = names.filter((_,index) => index % workers === i);
    const child = await promisify(execFile)(process.execPath, [process.argv[1], ...batch]).catch(error => error);
    if (child.stdout) process.stdout.write(child.stdout);
    if (child instanceof Error) summary.push(child.stderr || child.message);
  }));
}
assert.equal(summary.length, 0, summary.join('\n'));
