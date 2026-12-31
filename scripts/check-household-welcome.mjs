// The first minute of a new game: Mia plays fetch with Maple while Alex
// reads on the sofa. Everything after it is the ordinary first morning.
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { PACK_FRAME, fitApartmentToViewport } = load('@/utils/room-pack');
const { createDefaultGameSave } = load('@/utils/game-storage');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { NATIVE_MODEL_CATALOG } = load('@/utils/native-room-geometry');
const { apartmentObjects, apartmentOffset } = load('@/utils/apartment-world');
const { householdFloor, roomAt } = load('@/utils/household');
const { beginScene, advanceScene, avoidOccupant, residentPoint } = load('@/utils/household-motion');
const { propsAt } = load('@/utils/household-props');
const { rearrangeHousehold } = load('@/utils/household-layout');
const { nextBeat, queueHouseholdTask, restartWelcome } = load('@/utils/household-routine');
const { nextAgenda, welcomeAgenda } = load('@/utils/household-day');
const { createWorldClock } = load('@/utils/world-clock');
const room = 'livingRoom';
const anchor = apartmentOffset(room);
const at = (x, z) => [anchor[0] + x, FLOOR_Y, anchor[2] + z];
const gap = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const plain = (value) => JSON.parse(JSON.stringify(value));

// The real starter save, fitted to a screen exactly as on the first launch.
const screens = [[361, 394], [288, 318], [398, 427], [716, 695], [358, 455]]
  .map(([width, height]) => ({ width, height, sizeScale: roomObjectScale(width) }));
function furnish(frame = PACK_FRAME, edit = (items) => items, fit = true) {
  const saved = createDefaultGameSave().pet;
  const pet = fit ? fitApartmentToViewport(saved, frame) : saved;
  const rooms = { ...pet.homeRooms, [room]: { ...pet, placedDecorations: edit(pet.placedDecorations) } };
  const worlds = Object.fromEntries(Object.entries(rooms).map(([id, layout]) => [id, buildNativeRoomWorld({
    ...frame,
    petSize: roomCatSize(frame.width),
    decorations: layout.placedDecorations,
    toys: layout.placedToys,
    homeOffset: layout.roomPetOffset,
    bedId: layout.bedId,
    bedScale: layout.bedScale,
    bedOffset: layout.roomBedOffset,
  })]));
  const [x, , z] = worlds[room].home;
  return { floor: householdFloor(apartmentObjects(worlds, room).objects), cat: at(x, z) };
}

const { floor, cat } = furnish();
const clock = createWorldClock(0);
const open = (home = floor, time = clock, now = 0, still = false, visitor = cat) =>
  nextBeat(home, visitor, time, undefined, undefined, undefined, now, still);
const step = (result) => result.schedule.agenda.step;

// "Orange" contains "range". Neither the ball nor the ring binder can cook.
assert.ok(!floor.fixtures.some((f) => f.kind === 'stove'), 'a toy ball is not a stove');
{
  const cookers = Object.keys(NATIVE_MODEL_CATALOG).filter((name) => /Induction|Range|GraphiteIsland/i.test(name));
  assert.deepEqual(cookers.filter((name) => !name.startsWith('kitchen')).sort(), ['booksRingBinderOrange', 'toy-orangeBall']);
  const office = furnish(PACK_FRAME, (items) => [
    ...items,
    { decorationId: 'booksRingBinderOrange', instanceId: 'binder', offset: { x: 0.4, y: 0.4 } },
  ]).floor;
  assert.ok(office.targets.some((o) => o.id === 'binder'));
  assert.ok(!office.fixtures.some((f) => f.kind === 'stove'), 'a binder is not a stove');
}

function play(home, fps, visitor, seconds = 120) {
  let { scene, schedule } = open(home, clock, 0, false, visitor);
  assert.equal(schedule.agenda.step, -1);
  let state = beginScene(scene);
  let together = 0, throws = 0, returned = 0, t = 0, breakfast, day, previousBall;
  const log = [];
  // A tight aisle can delay a return. Follow it into the first beats of the day.
  const away = () => ['Book', 'Ball'].some((key) => typeof scene.inventory.locations[key] === 'string');
  for (let frame = 0; frame < seconds * fps && (breakfast === undefined || away()); frame++) {
    t += 1 / fps;
    const before = state;
    state = advanceScene(scene, state, 1 / fps, visitor);
    const { alex, mia, maple } = state.actors;
    const reading = scene.trips.alex.activity === 'book' && alex.seated === 1;
    const fetching = scene.trips.mia.activity === 'throw' && scene.trips.maple.activity === 'fetch' && !!state.ball;
    if (reading && fetching) together += 1 / fps;
    if (state.ball && previousBall) assert.ok(gap(state.ball, previousBall) < 3 / fps + 0.01, 'ball jumped');
    previousBall = state.ball;
    if (scene.trips.mia.activity === 'throw' && mia.done && !before.actors.mia.done) {
      throws++;
      if (!state.looseBall && gap(state.ball ?? mia.position, mia.position) < 0.5) returned++;
    }
    const people = ['alex', 'mia', 'maple'].map((id) => residentPoint(scene.trips[id], state.actors[id], id));
    people.push(visitor);
    for (let i = 0; i < people.length; i++)
      for (let j = 0; j < i; j++) assert.ok(gap(people[i], people[j]) > 0.5, 'overlap ' + i + ' ' + j + ' at ' + t);
    if (t < 25) for (const p of [alex, mia, maple]) assert.equal(roomAt(p.position)?.id, room, 'left the room at ' + t);
    if (frame % Math.ceil(fps / 5) === 0) {
      const { result } = propsAt(scene, state, undefined, home.rugs);
      if (scene.trips.alex.activity === 'book') assert.ok(gap(result.Book.p, people[0]) < 0.75, 'book in hand');
      assert.ok(result.Ball.p.every(Number.isFinite));
    }
    if (state.request === 'next') {
      const next = nextBeat(home, visitor, clock, schedule, scene, state, t * 1000);
      scene = next.scene;
      schedule = next.schedule;
      state = beginScene(scene, state);
      log.push(t.toFixed(1) + ' ' + ['alex', 'mia', 'maple'].map((id) => scene.trips[id].activity).join(' '));
      if (schedule.agenda.step >= 0 && breakfast === undefined) {
        breakfast = t;
        day = plain(schedule.agenda);
      }
    } else if (state.request) ({ scene, playback: state } = avoidOccupant(home, scene, state, state.request, visitor));
  }
  return { together, throws, returned, breakfast, day, schedule, scene, log };
}

// Screen sizes, refresh rates and cats all tell the same story.
for (const frame of screens) {
  const { floor: home, cat: resting } = furnish(frame);
  for (const [fps, visitor] of [[15, resting], [30, resting], [60, resting], [30, at(1.6, 1.8)], [30, at(-0.2, 2.2)]]) {
    const seen = play(home, fps, visitor);
    const label = frame.width + ' ' + fps + ' ' + visitor + '\n' + seen.log.join('\n');
    assert.ok(seen.together > 15, 'playing and reading at once ' + seen.together + ' ' + label);
    assert.equal(seen.throws, 4, label);
    assert.equal(seen.returned, 4, label);
    assert.ok(seen.breakfast > 35 && seen.breakfast < 85, 'breakfast ' + seen.breakfast + ' ' + label);
    // By then the clock is near or past 10:00. The morning still starts with breakfast.
    assert.deepEqual([seen.day.chapter, seen.day.step, seen.day.tasks.alex[1]], ['morning', 0, 'cook']);
    for (const key of ['Book', 'Ball'])
      assert.deepEqual(plain(seen.scene.inventory.locations[key]), plain(seen.schedule.layout.homes[key]), key + ' returned');
    if (process.argv.includes('--verbose')) console.log(label, seen.together.toFixed(1));
  }
}

// Existing saves, later times and incomplete furniture keep the usual schedule.
const renamed = furnish(PACK_FRAME, (items) =>
  items.map((item) => ({ ...item, instanceId: item.instanceId.replace('starter-', 'placed-') }))).floor;
const without = (id) => furnish(PACK_FRAME, (items) => items.filter((item) => item.instanceId !== id)).floor;
const later = (hours) => ({ ...clock, worldMs: hours * 3600000 });
for (const [home, time] of [[renamed, clock], [without('starter-shelf'), clock], [without('starter-sofa'), clock],
  [floor, later(8.9)], [floor, later(10)], [floor, later(14)], [floor, later(33)], [floor, null]]) {
  const usual = open(home, time);
  assert.ok(step(usual) >= 0);
  assert.deepEqual(plain(usual.schedule.agenda), plain(nextAgenda(time, undefined, 0)));
  assert.equal(usual.scene.trips.alex.carrying, false);
}
// A long detour with the player does not bring breakfast back in the afternoon.
assert.equal(nextAgenda(clock, welcomeAgenda(), 5 * 60000).chapter, 'afternoon');
assert.equal(nextAgenda(clock, welcomeAgenda(), 80000).tasks.alex[1], 'cook');

// A command interrupts the opening at once, and the other person continues.
for (const person of ['alex', 'mia']) {
  let { scene, schedule } = open();
  let state = beginScene(scene);
  for (let i = 0; i < 30 * 4; i++) state = advanceScene(scene, state, 1 / 30, cat);
  const task = { person, room, action: 'stretch' };
  schedule = queueHouseholdTask(schedule, task, scene);
  const peer = person === 'alex' ? 'mia' : 'alex';
  let success, during;
  for (let beat = 0; beat < 12 && success === undefined; beat++) {
    const next = nextBeat(floor, cat, clock, schedule, scene, state, 4000);
    ({ scene, schedule } = next);
    during ??= scene.trips[peer].activity;
    assert.equal(schedule.agenda.step, -1);
    success = next.results.find((result) => result.task === task)?.success;
    state = beginScene(scene, state);
    for (let i = 0; i < 30 * 75 && state.request !== 'next'; i++) {
      state = advanceScene(scene, state, 1 / 30, cat);
      if (state.request && state.request !== 'next')
        ({ scene, playback: state } = avoidOccupant(floor, scene, state, state.request, cat));
    }
  }
  assert.equal(success, true, person + ' obeys during the opening');
  assert.equal(during, peer === 'mia' ? 'throw' : 'book');
}

// Moving a plant mid-scene must not restart or drop anything.
{
  const { scene, schedule } = open();
  let state = beginScene(scene);
  for (let i = 0; i < 90; i++) state = advanceScene(scene, state, 1 / 30, cat);
  const edited = furnish(PACK_FRAME, (items) =>
    items.map((item) => (item.instanceId === 'starter-plant' ? { ...item, offset: { x: 0.79, y: 0.2 } } : item))).floor;
  const update = rearrangeHousehold(floor, edited, scene, state, schedule, cat);
  assert.equal(update.scene.trips.alex.activity, 'book');
  assert.equal(update.scene.inventory.locations.Ball, 'mia');
}

// The save is fitted to the screen once, just after the first plan.
for (const frame of screens.slice(1)) {
  const early = furnish(frame, undefined, false).floor;
  const { floor: fitted, cat: resting } = furnish(frame);
  const { scene, schedule } = open(early, clock, 0, false, resting);
  const state = beginScene(scene);
  assert.ok(restartWelcome(fitted, clock, schedule, state, 0), 'plan again at ' + frame.width);
  assert.equal(step(open(fitted, clock, 0, false, resting)), -1);
  // Never restart a scene in motion, a later day, an older save or a command.
  assert.ok(!restartWelcome(fitted, clock, schedule, advanceScene(scene, state, 1 / 30, resting), 0));
  assert.ok(!restartWelcome(fitted, later(33), schedule, state, 0));
  assert.ok(!restartWelcome(renamed, clock, schedule, state, 0));
  assert.ok(!restartWelcome(fitted, clock, { ...schedule, requests: [{ person: 'mia', room, action: 'wave' }] }, state, 0));
}

// Reduced motion shows the same family in the same room, with free hands.
{
  const { scene, schedule } = open(floor, clock, 0, true);
  assert.equal(schedule.agenda.step, -1);
  const state = beginScene(scene);
  const spots = ['alex', 'mia', 'maple'].map((id) => state.actors[id].position);
  for (const [i, p] of spots.entries()) {
    assert.equal(roomAt(p).id, room);
    for (const q of [cat, ...spots.slice(0, i)]) assert.ok(gap(p, q) > 0.5);
  }
  assert.ok(!scene.trips.alex.carrying && !scene.trips.mia.carrying);
  const { result } = propsAt(scene, state);
  for (const key of ['Book', 'Ball']) assert.ok(gap(result[key].p, schedule.layout.homes[key].point) < 0.01);
}
console.log('Verified the first-morning scene, its hand-off to breakfast, commands, edits, older saves and reduced motion.');
