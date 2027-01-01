// A person reading at the bookcase closes the narrow way between its end
// and the sofa. Replay the figure eight back to the bowl past them.
// The household must clear the way by itself: a cat on rails keeps to the
// drawn line and only brakes. The live actor may also find a way around.
// Run everything, or some cases: node scripts/check-cat-reader-yield.mjs alex-take mia-take-live
import assert from 'node:assert/strict';
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import { createGameLoader } from './game-loader.mjs';
import { delayCatPlans, actorState, drawCat, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';

const load = createGameLoader();
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { apartmentClearance } = load('@/utils/apartment-route');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { smoothStroke } = load('@/utils/cat-trail/drawn-trail');
const { projectWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { CAT_GALLOP_SPEED } = load('@/utils/native-cat-gaits');
const { residentLanes } = load('@/utils/native-cat-traffic');
const { householdFloor, planScene, residents, standingPoint } = load('@/utils/household');
const { furnishing } = load('@/utils/household-routine');
const { propsAt } = load('@/utils/household-props');
const { advanceTrailScene, avoidOccupant, beginScene, residentPoint } = load('@/utils/household-motion');

const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
const rooms = apartmentTestWorlds(load, frame), world = rooms.livingRoom, offset = apartmentOffset('livingRoom');
const dining = PLAN_ROOMS.find(r => r.id === 'diningRoom'), living = PLAN_ROOMS.find(r => r.id === 'livingRoom');
const scene = (x, z) => [x - dining.x, FLOOR_Y, z - dining.z];
const plan = p => [p[0] + dining.x, p[1], p[2] + dining.z];
const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const show = p => plan(p).filter((_, i) => i !== 1).map(v => v.toFixed(2)).join(', ');
const clearance = apartmentClearance(rooms, world.catScale);
const floor = householdFloor(apartmentObjects(rooms, 'diningRoom').objects);
const { homes } = furnishing(floor);
for (const id of ['shelfWood', 'sofaBlueClassic', 'livingShelvingA']) assert.ok(world.objects.some(o => o.modelId === id), 'missing ' + id);

// Plan metres: the eight in the dining room, the gap, then the bowl.
const view = trailLens('livingRoom', 361, 450, true, 360, 'livingRoom', true);
const ink = Array.from({ length: 65 }, (_, i) => [6.45 + 1.3 * Math.sin(i * Math.PI / 16), 6.05 + 2.7 * Math.sin(i * Math.PI / 32)]);
for (const [x, z] of [[9.1, 5.8], [10, 5.4], [12.1, 7.32]]) {
  const [a, b] = ink.at(-1), n = Math.ceil(Math.hypot(x - a, z - b) / .3);
  for (let i = 1; i <= n; i++) ink.push([a + (x - a) * i / n, b + (z - b) * i / n]);
}
const drawing = apartmentTrail(world, world.home, 'livingRoom', rooms).plan(undefined, smoothStroke(ink.map(([x, z]) =>
  view.show(projectWorld([x - living.x, FLOOR_Y, z - living.z], 360)))).map(view.read), view.size, view, true, view);
assert.ok(!drawing.result.trimmed && drawing.result.blocked === undefined, 'the return was cut short');
const travel = drawing.result.beats[0].native;

const mark = homes.Book.goal, centre = [living.x - dining.x, living.z - dining.z];
const beside = action => ({ stop: ['livingRoom', action, mark[0] - centre[0], mark[2] - centre[1]], extra: 40 });
const jobs = {
  // A finished pickup waits here, book in hand, for the partner.
  take: { job: { stop: ['livingRoom', 'take'], item: 'Book', spot: homes.Book }, stock: homes.Book },
  put: { job: { stop: ['livingRoom', 'put'], item: 'Book', spot: homes.Book } },
  // Interrupted halfway, these resume on the same mark.
  read: { job: beside('read'), returns: true },
  look: { job: beside('look'), returns: true },
};

// Follow the drawn return from the crossing of the eight. Brake as the
// actor does, .73 m from anyone the next step would bring closer.
function railCat() {
  const path = travel.legs.flatMap(leg => leg.path).map(p => translated(p, offset));
  let k = path.findLastIndex(p => plan(p)[0] < 7), p = path[k], speed = 0;
  const along = metres => {
    let q = p, i = k;
    while (i < path.length - 1 && gap(q, path[i + 1]) <= metres) { metres -= gap(q, path[i + 1]); q = path[++i]; }
    if (i === path.length - 1) return { q, i };
    const next = path[i + 1], t = metres / gap(q, next);
    return { q: [q[0] + (next[0] - q[0]) * t, FLOOR_Y, q[2] + (next[2] - q[2]) * t], i };
  };
  return { start: p, step(dt, people) {
    const free = [.03, .1, .2, .3, .4, .5].findIndex(d => people.some(q => gap(along(d).q, q) < .73 && gap(along(d).q, q) < gap(p, q)));
    speed = Math.min(speed + 5 * dt, free === -1 ? 3 : [0, .15, .5, 1, 1.6, 2.2][free]);
    ({ q: p, i: k } = along(speed * dt));
    return { p, held: !speed, done: k === path.length - 1 };
  } };
}

function replay(id, name, live) {
  const { job, stock, returns } = jobs[name], peer = id === 'alex' ? 'mia' : 'alex', label = [id, name, live].filter(Boolean).join('-');
  const starts = { [id]: scene(11.3, 4.9), [peer]: scene(4.4, 11), maple: scene(-3, .3) };
  const rail = live ? undefined : railCat(), depart = live ? 3.5 : 0;
  const start = rail?.start ?? translated(travel.path[0], offset), goal = translated(travel.path.at(-1), offset);
  // A look around would end early, and the pair would move on together.
  const tasks = { [id]: job, [peer]: { stop: ['kitchen', 'stretch'], extra: 60 } };
  // Set off once the cat is past on its way out. Met there, it would
  // already plan the whole trail around the shelf.
  const errand = { tasks: { ...Object.fromEntries(Object.entries(tasks).map(([k, j]) => [k, j.stop])), maple: ['diningRoom', 'wait'] },
    chapter: 'afternoon', day: 1 };
  const inventory = { locations: job.item ? { Book: stock ?? id } : {}, food: {} };
  let current = planScene(floor, { ...errand, tasks: { ...errand.tasks, [id]: ['livingRoom', 'wait'] } }, start, starts, inventory, { [peer]: tasks[peer] });
  let playback = beginScene(current), positions, begun = false;
  const lanes = () => {
    positions = residents.map(k => k === 'maple' ? playback.actors[k].position : residentPoint(current.trips[k], playback.actors[k], k));
    return residentLanes(current, playback, positions);
  };
  const positionValue = { value: start }, trafficLanes = { value: lanes() }, done = [], who = residents.indexOf(id);
  const props = { active: true, world, trailAnchor: world.home, apartmentOffset: offset, readFloor: () => floor, trafficLanes, positionValue };
  if (live) {
    resetCatActor();
    delayCatPlans(.08, .02);
    render({ ...props, playback: idle });
    drawCat(0);
    render({ ...props, playback: walking, activityKey: 'trail-1-0', travel, onRoomStepComplete: (_, p) => done.push(p) });
  }
  const move = () => {
    if (live) {
      drawCat(dt);
      return actorState().passage?.speed === 0;
    }
    // Let the reader reach the shelf and finish the pickup first.
    if (time < 7) return false;
    const cat = rail.step(dt, positions);
    positionValue.value = cat.p;
    if (cat.done) done.push(translated(cat.p, offset, -1));
    return cat.held;
  };
  let time = 0, held = 0, closest = Infinity, stood, asked, clock, book, moved = 0;
  const dt = 1 / 30;
  const step = () => {
    const cat = positionValue.value, before = positions;
    time += dt;
    if (!begun && time >= depart) {
      begun = true;
      current = planScene(floor, errand, cat, Object.fromEntries(residents.map((k, i) => [k, positions[i]])), inventory, tasks);
      assert.equal(current.trips[id].activity, name, label + ' could not reach the shelf');
      playback = beginScene(current, playback);
    }
    playback = advanceTrailScene(current, playback, dt, cat);
    if (playback.request && playback.request !== 'next') {
      if (playback.request === id && playback.crowded && !asked) {
        asked = { time, cat, person: positions[who] };
        clock = playback.actors[id].elapsed;
      }
      ({ scene: current, playback } = avoidOccupant(floor, current, playback, playback.request, cat));
    }
    trafficLanes.value = lanes();
    if (!done.length && move()) held += dt;
    const now = positionValue.value, at = `${label} at ${time.toFixed(2)} s, cat ${show(now)}, person ${show(positions[who])}`;
    if (begun && playback.actors[id].elapsed && !stood) stood = positions[who];
    if (asked) moved = Math.max(moved, gap(asked.person, positions[who]));
    closest = Math.min(closest, gap(now, positions[who]));
    assert.ok(gap(now, positions[who]) >= .59, at + ' overlapped');
    assert.ok(gap(before[who], positions[who]) / dt < 1.2, at + ' person teleported');
    assert.ok(gap(now, cat) / dt < CAT_GALLOP_SPEED + 1e-6, at + ' cat teleported');
    assert.ok(clearance.free(plan(now)), at + ' cat inside furniture');
    assert.ok(standingPoint(floor, positions[who]), at + ' person inside furniture');
    // The book must not jump between the reach and the carrying pose.
    const pose = job.item && propsAt(current, playback).result.Book?.p;
    if (book && pose) assert.ok(Math.hypot(...pose.map((v, i) => v - book[i])) < .09, at + ' book jumped');
    book = pose;
  };
  while (!done.length && time < 45) step();
  console.log(`${label}: stood at ${stood && show(stood)}; ` + (asked ? `asked at ${asked.time.toFixed(2)} s with cat ${show(asked.cat)} (${gap(asked.cat, asked.person).toFixed(2)} m), stepped ${moved.toFixed(2)} m; ` : 'never asked; ') +
    `held ${held.toFixed(2)} s, closest ${closest.toFixed(2)} m, took ${time.toFixed(1)} s`);
  assert.ok(done.length === 1 && gap(translated(done[0], offset), goal) < .02, label + ': path busy, gave up at ' + show(positionValue.value));
  assert.ok(live || asked && moved > .6, label + ' never stepped aside');
  assert.ok(held < 4, label + ' held the cat for ' + held.toFixed(1) + ' s');
  if (!asked) return;
  if (!returns) {
    assert.equal(!!current.trips[id].carrying, name === 'take', label + ' wrong hands');
    return;
  }
  const limit = time + 12;
  while (!playback.actors[id].ready && time < limit) step();
  assert.ok(gap(positions[who], asked.person) < .02, label + ' did not return to the mark');
  assert.equal(current.trips[id].activity, name);
  const resumed = playback.actors[id].elapsed;
  assert.ok(Math.abs(resumed - clock) < .1, label + ' lost the activity clock');
  for (let i = 0; i < 30; i++) step();
  assert.ok(playback.actors[id].elapsed > resumed + .5, label + ' did not resume');
}

// Only a cat that has just been held up interrupts someone. A cat asleep
// next to them, one running past or a reserved place does not.
function checkManners() {
  const at = scene(9.78, 5.1), cat = scene(9.46, 5.74), away = { alex: at, mia: scene(4.4, 11), maple: scene(-3, .3) };
  const base = planScene(floor, { tasks: { alex: ['livingRoom', 'wait'], mia: ['kitchen', 'wait'], maple: ['diningRoom', 'wait'] }, chapter: 'afternoon', day: 1 },
    cat, away, { locations: {}, food: {} }, {});
  const spot = homes.Book, stepIn = { forward: .3, side: 0 };
  for (const [name, change, done, traffic, expected] of [
    ['finished pickup', { activity: 'take', errand: { item: 'Book', spot } }, true, { stationary: 1 }, true],
    ['finished pickup, twice', { activity: 'take', carrying: true, errand: { item: 'Book', spot } }, true, { stationary: 1 }, true],
    ['pickup in progress', { activity: 'take', errand: { item: 'Book', spot } }, false, { stationary: 1 }, false],
    ['pickup with a job to follow', { activity: 'take', errand: { item: 'Book', spot, nextJob: { stop: ['livingRoom', 'look'] } } }, true, { stationary: 1 }, false],
    ['step into the fridge', { activity: 'take', errand: { item: 'Bowl', spot: { ...spot, stepIn } } }, true, { stationary: 1 }, false],
    ['cooking', { activity: 'cook', errand: { item: 'Bowl', spot } }, true, { stationary: 1 }, false],
    ['browsing', { activity: 'shelf' }, false, { stationary: 1 }, true],
    ['browsing, brief stop', { activity: 'shelf' }, false, { stationary: .1 }, false],
    ['browsing, resting cat', { activity: 'shelf' }, false, { stationary: 20 }, false],
    ['browsing, cat running up', { activity: 'shelf' }, false, { vx: 1.3, vz: -2.6 }, false],
    ['reading with a sheet in hand', { activity: 'read', carrying: true }, false, { stationary: 1 }, false],
    ['reading on the sofa', { activity: 'read', support: at }, false, { stationary: 1 }, false],
  ]) {
    const alex = { ...base.trips.alex, path: [at], goal: at, errand: undefined, ...change };
    const current = { ...base, trips: { ...base.trips, alex } }, state = beginScene(current);
    Object.assign(state.actors.alex, { position: at, ready: true, done, elapsed: 2.5 });
    const { vx = 0, vz = 0, stationary = 0 } = traffic;
    state.cat = { point: [cat[0] - vx / 30, cat[1], cat[2] - vz / 30], vx, vz, stationary };
    const next = advanceTrailScene(current, state, 1 / 30, cat);
    assert.equal(!!next.crowded, expected, name);
  }
  console.log('people step aside only for a cat they are holding up');
}

const only = process.argv.slice(2);
if (!only.length) checkManners();
openSkin('orange');
const people = ['alex', 'mia'];
for (const name of only.length ? only : [...people.flatMap(id => Object.keys(jobs).map(name => id + '-' + name)), 'alex-take-live', 'mia-read-live']) replay(...name.split('-'));
