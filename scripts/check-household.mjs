import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { householdFloor, facingPoint } = load('@/utils/household');
const { apartmentObjects, APARTMENT_ORIGIN } = load('@/utils/apartment-world');
const { PLAN_ROOMS, PARTITIONS, RETURNS, OUTLINE } = load('@/constants/apartment-layout');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { nextAgenda } = load('@/utils/household-day');
const { beginScene, advanceScene, avoidOccupant, residentPoint } = load('@/utils/household-motion');
const clips = load('@/constants/household-clips.json');
const gaits = load('@/constants/household-gaits.json');
const { pieces, propsAt } = load('@/utils/household-props');
const { furnishing, nextBeat } = load('@/utils/household-routine');
const ids = ['alex', 'mia', 'maple'];
const anchor = PLAN_ROOMS.find((room) => room.id === APARTMENT_ORIGIN);
const walls = [...PARTITIONS, ...RETURNS, ...OUTLINE.map((p, i) => [...p, ...OUTLINE[(i + 1) % OUTLINE.length]])];
const packs = {
  bedroom: 'suiteBedroom',
  bathroom: 'suiteBath',
  livingRoom: 'suiteLiving',
  kitchen: 'suiteKitchen',
  kidsRoom: 'suiteKids',
  office: 'suiteOffice',
  diningRoom: 'suiteChristmas',
};
function furnishedRoom(id) {
  const pack = createPackLayout(id, PACK_FRAME);
  return buildNativeRoomWorld({
    ...PACK_FRAME,
    petSize: (ROOM_CAT_SIZE * PACK_FRAME.sizeScale) / ROOM_OBJECT_SCALE,
    decorations: pack.placedDecorations,
    toys: pack.placedToys,
    homeOffset: pack.roomPetOffset,
    layerOrder: pack.roomLayerOrder,
  });
}
const home = Object.fromEntries(Object.entries(packs).map(([room, id]) => [room, furnishedRoom(id)]));
const { objects } = apartmentObjects(home, 'livingRoom');
const floor = householdFloor(objects);
assert.deepEqual(
  floor,
  householdFloor(apartmentObjects(home, 'bedroom').objects),
  'Camera and cat must not shift navigation'
);

// Check the animation values in the shipped GLB. A valid timeline length
// alone would also pass if a new performance were baked as a static hold.
function checkAdultMotion(id, gltf, file) {
  const clip = gltf.animations[0];
  const start = 28 + file.readUInt32LE(12);
  const read = (index) => {
    const a = gltf.accessors[index];
    const v = gltf.bufferViews[a.bufferView];
    const offset = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    return Array.from({ length: a.count }, (_, i) =>
      Array.from({ length: width }, (_, j) => file.readFloatLE(offset + i * (v.byteStride ?? 4 * width) + j * 4))
    );
  };
  const track = (name, action, path = 'rotation') => {
    const channel = clip.channels.find(({ target }) =>
      target.path === path && gltf.nodes[target.node].name.split('.')[0] === name
    );
    const sampler = clip.samplers[channel.sampler];
    const times = read(sampler.input).map(([time]) => Math.round(time * 60));
    const [a, b] = clips[action];
    const keys = read(sampler.output).filter((_, i) => times[i] >= a && times[i] <= b);
    assert.ok(keys.length > 4, id + ' missing movement for ' + action + ' ' + name);
    assert.ok(keys[0].every((v, j) => Math.abs(v - keys.at(-1)[j]) < 0.001), action + ' seam at ' + name);
    return keys;
  };
  for (const action of ['walk', 'run', 'carry']) {
    for (const side of [-1, 1]) {
      track('Foot' + side, action);
      track('Shin' + side, action);
      if (action !== 'carry') track('Sleeve' + side, action);
    }
  }
  for (const name of ['Chest', id === 'alex' ? 'Cup' : 'Palm-1']) track(name, 'wave');
  const heights = track('Body', 'jump', 'translation').map((p) => p[1]);
  const peak = heights.indexOf(Math.max(...heights));
  assert.ok(Math.max(...heights) > heights[0] + 45, 'takeoff');
  assert.ok(Math.min(...heights.slice(0, peak)) < heights[0] - 25, 'anticipation');
  assert.ok(Math.min(...heights.slice(peak)) < heights[0] - 20, 'landing');
}

for (const id of ids) {
  const file = fs.readFileSync('assets/3d/household/' + id + '.glb');
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  assert.equal(gltf.animations.length, 1);
  const clip = gltf.animations[0];
  const last = Math.max(...clip.samplers.map((s) => gltf.accessors[s.input].max[0]));
  const dog = id === 'maple';
  assert.ok(Math.abs(last - (dog ? clips.bow : clips.wave)[1] / 60) < 0.001);
  if (!dog) checkAdultMotion(id, gltf, file);
  assert.ok(gltf.meshes.length <= (dog ? 14 : 27));
  assert.ok(gltf.meshes.every((m) => m.primitives.length === 1 && m.primitives[0].attributes.COLOR_0 !== undefined));
  if (id === 'mia') {
    const knit = clip.channels.find(({ target }) =>
      target.path === 'scale' && gltf.nodes[target.node].name.startsWith('Pullover')
    );
    assert.ok(knit && gltf.accessors[clip.samplers[knit.sampler].output].count > 2, 'Missing sweater movement');
  }
  for (const name of dog ? ['Tail'] : ['Chest', 'Cup', 'Palm-1', 'Steam', 'Head', 'Forearm1', 'Forearm-1'])
    assert.ok(
      clip.channels.some((c) => gltf.nodes[c.target.node].name.startsWith(name)),
      id + ' is missing ' + name
    );
}

const kit = fs.readFileSync('assets/3d/household/props.glb');
const gltf = JSON.parse(kit.subarray(20, 20 + kit.readUInt32LE(12)));
for (const name of pieces)
  assert.equal(gltf.nodes.filter((n) => n.name === 'Prop ' + name && n.mesh != null).length, 1, name);
const cat = [9.7, FLOOR_Y, 5.1];
const clock = (hour) => ({ worldMs: hour * 3600000, realMs: 0, speed: 1 });
const separation = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const inClip = (actor, [a, b]) => actor.sample * 60 >= a - 1e-5 && actor.sample * 60 <= b + 1e-5;

// Long, unobstructed approaches to exercise and greetings used to trigger a jog.
function checkIndoorWalk(fps, activity, carrying = false) {
  const trip = (x) => ({
    path: [[x, FLOOR_Y, 0], [x, FLOOR_Y, 4]],
    facing: 0,
    activity,
    wave: activity === 'talk',
    carrying,
  });
  const scene = {
    trips: { alex: trip(-1), mia: trip(1), maple: { path: [[8, FLOOR_Y, 0]], facing: 0, activity: 'wait' } },
    night: false,
  };
  let state = beginScene(scene);
  const observed = new Set();
  for (let i = 0; i < fps * 15 && !state.request; i++) {
    const before = state;
    state = advanceScene(scene, state, 1 / fps, cat);
    for (const id of ['alex', 'mia']) {
      const actor = state.actors[id], prev = before.actors[id];
      assert.ok(actor.speed <= (id === 'mia' ? 0.79 : 0.82) + 1e-6);
      assert.ok(!inClip(actor, clips.run));
      if (actor.walking) {
        assert.ok(inClip(actor, carrying ? clips.carry : clips.walk));
        const step = (1 + actor.phase - prev.phase) % 1;
        assert.ok(Math.abs(step * gaits.walk.stride - separation(actor.position, prev.position)) < 1e-5);
        observed.add(id + ' walk');
      } else if (inClip(actor, activity === 'talk' ? clips.wave : clips.jump)) {
        assert.ok(!carrying && actor.position[2] === 4 && actor.speed === 0);
        observed.add(id + ' gesture');
      }
    }
  }
  assert.equal(state.request, 'next');
  assert.equal(observed.size, carrying ? 2 : 4);
}

function checkClearance(id, position, objects) {
  const [x, , z] = position;
  for (const [a, b, c, d] of walls) {
    const dx = Math.max(0, Math.min(a, c) - x - anchor.x, x + anchor.x - Math.max(a, c));
    const dz = Math.max(0, Math.min(b, d) - z - anchor.z, z + anchor.z - Math.max(b, d));
    assert.ok(Math.hypot(dx, dz) > 0.255, id + ' reached a wall');
  }
  for (const o of objects) {
    if (!o.solid || o.min[1] > (id === 'maple' ? 0.74 : 2.05) || o.max[1] < 0.16) continue;
    const dx = Math.max(0, o.min[0] - x, x - o.max[0]);
    const dz = Math.max(0, o.min[2] - z, z - o.max[2]);
    const radius = o.modelId === 'livingSmallTable' ? 0.855 : o.modelId === 'bathroomLaundryHamper' ? 0.36 : 0;
    const gap = radius ? separation(position, o.position) - radius * o.scale : Math.hypot(dx, dz);
    assert.ok(gap > 0.12, id + ' reached ' + o.modelId + ' at ' + gap);
  }
}

// Exercise the actual render worklet with a stationary cat beside the table.
// Keep the clock within one chapter to inspect all of its scenes at each FPS.
function rehearse(hour, steps, fps, visitor = cat, apartment = home, interruptFetch = false) {
  const { objects } = apartmentObjects(apartment, 'livingRoom');
  const floor = householdFloor(objects);
  const cat = visitor;
  let scene, schedule, state, last;
  const checks = new Set();
  const actions = [];
  for (let i = 0; i < steps; i++) {
    const start = state && Object.fromEntries(ids.map((id) => [id, state.actors[id].position]));
    ({ scene, schedule } = nextBeat(floor, cat, clock(hour), schedule, scene, state, 0));
    assert.ok(scene);
    state = beginScene(scene, state);
    assert.equal(advanceScene(scene, state, 0, cat), state);
    if (start) for (const id of ids) assert.ok(separation(start[id], state.actors[id].position) < 1e-6);
    const resting = propsAt(scene, state).result;
    if (last)
      for (const key of Object.keys(last)) {
        if (!resting[key] && key.startsWith('Food')) continue;
        assert.ok(resting[key], key + ' vanished');
        assert.ok(
          separation(last[key].p, resting[key].p) < 0.003 && Math.abs(last[key].p[1] - resting[key].p[1]) < 0.003,
          key + ' jumped at step ' + i
        );
      }
    let far = 0,
      held = false,
      seated = false;
    for (let frame = 0; frame < fps * 76; frame++) {
      const was = state;
      const cross =
        interruptFetch &&
        scene.trips.mia.activity === 'throw' &&
        state.actors.mia.elapsed > 1.5 &&
        state.actors.mia.elapsed < 2.1;
      const obstacle = cross ? facingPoint(state.actors.mia.position, scene.trips.mia.facing, 2.1) : cat;
      state = advanceScene(scene, state, 1 / fps, obstacle);
      if (was.ball && state.ball) assert.ok(separation(was.ball, state.ball) < 3 / fps, 'Ball teleported during fetch');
      if (frame % Math.ceil(fps / 6) === 0) {
        const { result, appliance } = propsAt(scene, state);
        for (const key in scene.inventory.locations) assert.ok(result[key]?.p.every(Number.isFinite), key + ' missing');
        if (appliance) checks.add(appliance.heat ? 'heat' : 'open');
        if (result.Rack && separation(result.Rack.p, resting.Rack.p) > 0.2) checks.add('rack');
        for (const id of ['alex', 'mia']) {
          const trip = scene.trips[id],
            actor = state.actors[id];
          if (trip.activity === 'eat' && actor.elapsed > 2) {
            const plate = trip.errand.item;
            assert.equal(scene.inventory.food[plate], 'served');
            assert.ok(separation(result[plate].p, trip.errand.spot.point) < 1e-5);
            checks.add(plate);
          }
          if (trip.activity === 'talk' && actor.elapsed > 0) {
            assert.ok(Math.abs(state.actors.mia.elapsed - state.actors.alex.elapsed) < 0.001);
            assert.ok(!trip.carrying);
            if (inClip(actor, clips.wave)) {
              assert.ok(trip.wave && actor.elapsed < 2.41 && !actor.walking);
              checks.add('wave');
            }
            if (trip.embrace && actor.elapsed > 9.9 && actor.elapsed < 10.5) {
              const d = separation(
                residentPoint(scene.trips.alex, state.actors.alex, 'alex'),
                residentPoint(scene.trips.mia, state.actors.mia, 'mia')
              );
              assert.ok(d > 0.3 && d < 0.45);
              checks.add('hug');
            }
          }
        }
      }
      if (state.ball) {
        const d = separation(state.ball, state.actors.mia.position);
        if (far > 2.65 && d < 0.5) held = true;
        far = Math.max(far, d);
      }
      const occupied = [cat];
      for (const id of ids) {
        const actor = state.actors[id],
          trip = scene.trips[id];
        const maxSpeed = id === 'maple' ? (trip.activity === 'fetch' ? 2 : 0.94) : id === 'mia' ? 0.79 : 0.82;
        if (id !== 'maple') assert.ok(!inClip(actor, clips.run), id + ' ran indoors');
        assert.ok(separation(was.actors[id].position, actor.position) <= maxSpeed / fps + 1e-6, id + ' jumped');
        assert.ok(
          Number.isFinite(actor.heading) &&
            actor.sample >= 0 &&
            actor.sample <= (id === 'maple' ? clips.bow : clips.wave)[1] / 60 + 0.001
        );
        const point = residentPoint(trip, actor, id);
        assert.ok(
          occupied.every(
            (other, j) => separation(other, point) > (j === 1 && id === 'mia' && trip.embrace ? 0.3 : 0.54)
          ),
          id + ' did not yield'
        );
        occupied.push(point);
        if (trip.activity === 'book' && actor.elapsed > 3 && separation(point, trip.support) < 0.01) seated = true;
        if (frame % 6 === 0) checkClearance(id, actor.position, objects);
      }
      if (state.request === 'next') break;
      if (state.request) {
        const result = avoidOccupant(floor, scene, state, state.request, cat);
        scene = result.scene;
        state = result.playback;
      }
    }
    assert.ok(state.seconds < 75 && state.request === 'next', 'stalled scene ' + i);
    const names = ids.map((id) => scene.trips[id].activity);
    last = propsAt(scene, state).result;
    if (names.includes('talk') && hour === 9) {
      const { homes } = furnishing(floor);
      for (const key of ['Bowl', 'PlateA', 'PlateB'])
        assert.ok(separation(last[key].p, homes[key].point) < 0.001, key + ' not returned');
      for (const key of ['open', 'heat', 'PlateA', 'PlateB', 'rack', 'wave', 'hug']) assert.ok(checks.has(key), key);
    }
    if (names.includes('book')) assert.ok(seated, 'reader never reached the sofa');
    if (names.includes('fetch')) {
      if (interruptFetch) {
        assert.ok(state.looseBall);
        assert.ok(Math.abs(last.Ball.p[1] - FLOOR_Y - 0.083) < 0.001);
      } else assert.ok(held, 'ball failed to return');
    }
    actions.push(names.join(' '));
  }
  return actions;
}

for (const fps of [15, 30, 60, 120]) {
  checkIndoorWalk(fps, 'jump');
  checkIndoorWalk(fps, 'jump', true);
  checkIndoorWalk(fps, 'talk');
  const morning = rehearse(9, fps === 30 ? 32 : 24, fps);
  assert.deepEqual(morning.slice(0, 5), [
    'take look sniff',
    'put wait wait',
    'cook stretch wait',
    'take wait wait',
    'serve wait wait',
  ]);
  assert.equal(morning[9], 'eat eat bow');
  assert.equal(morning[20], 'talk talk sniff');
  assert.equal(morning[22], 'wait throw fetch');
  if (fps === 30) {
    assert.equal(morning[25], 'coffee water wait');
    assert.equal(morning[30], 'work book nap');
    assert.equal(morning[31], 'stretch put greet');
  }
}
const interrupted = rehearse(10, 4, 30, cat, home, true);
assert.deepEqual(interrupted.slice(-2), ['wait take sniff', 'wait put wait']);
const aisle = rehearse(9, 31, 30, [-1.05, FLOOR_Y, 7.824]);
assert.equal(aisle[9], 'eat eat bow');
assert.equal(aisle[20], 'talk talk sniff');
assert.equal(aisle[25], 'coffee wait wait');
assert.equal(aisle[29], 'wait water wait');
for (const id of ['suiteModernKitchen', 'suiteGraphiteKitchen']) {
  const breakfast = rehearse(9, 21, 30, cat, { ...home, kitchen: furnishedRoom(id) });
  assert.equal(breakfast[9], 'eat eat bow', id);
  assert.equal(breakfast[20], 'talk talk sniff', id);
}
const afternoon = rehearse(14, 8, 30);
assert.equal(afternoon[4], 'book take nap');
const evening = rehearse(19, 12, 30);
assert.equal(evening[1], 'take bath nap');
assert.equal(evening[11], 'bath take greet');

let agenda;
const rooms = new Set(),
  chapters = new Set();
for (const hour of [9, 10, 12, 14, 18, 19, 21, 23]) {
  for (let i = 0; i < 16; i++) {
    const before = agenda;
    agenda = nextAgenda(clock(hour), agenda, 0);

    chapters.add(agenda.chapter);
    for (const id of ids) {
      const [room, act] = agenda.tasks[id];
      rooms.add(room);
      if (act === 'coffee') assert.ok(!before.coffee.includes(id));
      if (hour !== 23 && i >= 7 && id !== 'maple') assert.ok(!before.history[id].includes(act));
    }
  }
}
assert.equal(chapters.size, 8);
assert.equal(rooms.size, 7);
assert.equal(agenda.coffee.length, 2);
assert.equal(nextAgenda(clock(33), agenda, 0).coffee.length, 0);
// A fast clock can move past a chapter boundary while a task is running.
const at = (hours, prev) => nextAgenda(clock(hours), prev, 0);
const started = at(9.95);
const served = at(10, started);
assert.equal(served.tasks.alex[1], 'talk');
const played = at(9.95, at(9.93, at(9.9)));
assert.equal(played.tasks.maple[1], 'fetch');
assert.notEqual(at(10, played).tasks.maple[1], 'fetch');
const taking = at(17.99, at(17.96));
const reading = at(18.1, taking);
const returning = at(18.4, reading);
assert.equal(reading.tasks.alex[1], 'book');
assert.equal(returning.tasks.alex[1], 'put');
assert.equal(at(18.5, returning).chapter, 'dinner');
assert.equal(at(14 + 24, at(14 + 24)).tasks.mia[1], 'take');
assert.ok(floor.book);
// A dish left on the island is still there after changing chapters. Resume
// dinner at the actual seat, then take the plate to the dishwasher.
const stranded = nextBeat(floor, cat, clock(9), undefined, undefined, undefined, 0);
const place = stranded.schedule.layout.meal.seats[0];
stranded.scene.inventory.locations.PlateA = place;
stranded.scene.inventory.food.PlateA = 'served';
const recovery = nextBeat(floor, cat, clock(12), undefined, stranded.scene, beginScene(stranded.scene), 0);
assert.deepEqual(
  Array.from(recovery.schedule.queue, (job) => job.alex.stop[1]),
  ['eat', 'take', 'put', 'take', 'put']
);
assert.equal(recovery.schedule.queue[2].alex.spot.appliance, 'rack');
assert.equal(recovery.scene.inventory.locations.PlateA, place);
const night = nextBeat(floor, cat, clock(23), undefined, undefined, undefined, 0).scene;
let sleeping = beginScene(night);
for (let i = 0; i < 60 * 90; i++) sleeping = advanceScene(night, sleeping, 1 / 60, cat);
assert.equal(sleeping.request, undefined);
assert.equal(sleeping.actors.maple.done, false);
const empty = householdFloor([]);
for (const hour of [9, 10, 12, 14, 18, 19, 21]) {
  const { scene } = nextBeat(empty, cat, clock(hour), undefined, undefined, undefined, 0);
  assert.equal(Object.keys(propsAt(scene, beginScene(scene)).result).length, 0);
  for (const id of ids)
    assert.ok(!['take', 'serve', 'cook', 'eat', 'bath', 'throw', 'work'].includes(scene.trips[id].activity));
}
assert.ok(!furnishing(householdFloor(objects.filter((o) => !o.modelId.includes('Fridge')))).meal);
console.log(
  'Verified portable props, cooking, table service, cleanup, dialogue, hugs, fetch, reading, baths and detours at 15–120 FPS.'
);
