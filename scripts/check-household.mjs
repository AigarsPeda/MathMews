import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { nativeObstacleDistance } = load('@/utils/native-room-collisions');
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
const { reactionPose } = load('@/utils/household-performance');
const { furnishing, nextBeat, queueHouseholdTask } = load('@/utils/household-routine');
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
  for (const { target } of clip.channels) {
    const node = gltf.nodes[target.node];
    if (node.mesh != null) assert.match(node.name, /^(Steam|Suds|Drops)/, id + ' animated outfit mesh ' + node.name);
  }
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
  const garment = id === 'mia' ? 'Pullover' : 'Blazer';
  const pivot = gltf.nodes.find((n) => n.name === garment);
  for (const name of [garment, 'Night ' + garment]) {
    const surface = gltf.nodes.find((n) => n.name === name + ' surface');
    assert.ok(pivot.children.includes(gltf.nodes.indexOf(surface)));
    assert.ok(!clip.channels.some(({ target }) => target.path === 'scale' && gltf.nodes[target.node] === pivot));
    const mesh = gltf.meshes[surface.mesh];
    assert.deepEqual(mesh.extras.targetNames, ['Left stride', 'Left lap', 'Right stride', 'Right lap', 'Back drape']);
    const primitive = mesh.primitives[0];
    const base = read(primitive.attributes.POSITION);
    for (const [i, target] of primitive.targets.entries()) {
      // Filament needs dense morph buffers on the iOS player.
      assert.equal(gltf.accessors[target.POSITION].sparse, undefined);
      const offsets = read(target.POSITION);
      let lift = 0;
      for (const [v, [x, y]] of base.entries()) {
        if (y >= 0 || (i !== 4 && (i < 2 ? x >= 26 : x <= -26)))
          assert.ok(Math.hypot(...offsets[v]) < 0.0001, garment + ' collar or opposite side moved');
        lift = Math.max(lift, offsets[v][1]);
      }
      if (i === 4) assert.ok(Math.min(...offsets.map((v) => v[1])) < -20);
      else assert.ok(lift > (i % 2 ? 55 : 8));
    }
  }
  const track = (name, action, path = 'rotation') => {
    const channel = clip.channels.find(
      ({ target }) => target.path === path && gltf.nodes[target.node].name.split('.')[0] === name
    );
    const sampler = clip.samplers[channel.sampler];
    const times = read(sampler.input).map(([time]) => Math.round(time * 60));
    const [a, b] = clips[action];
    const keys = read(sampler.output).filter((_, i) => times[i] >= a && times[i] <= b);
    assert.ok(keys.length > 4, id + ' missing movement for ' + action + ' ' + name);
    assert.ok(
      keys[0].every((v, j) => Math.abs(v - keys.at(-1)[j]) < 0.001),
      action + ' seam at ' + name
    );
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
  for (const s of clip.samplers) assert.equal(gltf.accessors[s.input].count, gltf.accessors[s.output].count);
  const last = Math.max(...clip.samplers.map((s) => gltf.accessors[s.input].max[0]));
  const dog = id === 'maple';
  assert.ok(Math.abs(last - (dog ? clips.bow : clips.wake)[1] / 60) < 0.001);
  if (!dog) checkAdultMotion(id, gltf, file);
  const layers = gltf.nodes.filter((n) => n.name?.startsWith('Night ') && n.mesh != null);
  assert.equal(layers.length, dog ? 0 : 14);
  assert.ok(layers.every((n) => n.scale.every((s) => s < 0.001)));
  assert.ok(gltf.meshes.length - layers.length <= (dog ? 14 : 27));
  assert.ok(gltf.meshes.every((m) => m.primitives.length === 1 && m.primitives[0].attributes.COLOR_0 !== undefined));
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
    path: [
      [x, FLOOR_Y, 0],
      [x, FLOOR_Y, 4],
    ],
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
      const actor = state.actors[id],
        prev = before.actors[id];
      assert.ok(actor.speed <= (id === 'mia' ? 0.79 : 0.82) + 1e-6);
      assert.ok(!inClip(actor, clips.run));
      if (actor.walking) {
        assert.ok(inClip(actor, carrying ? clips.carry : clips.walk));
        const step = (1 + actor.phase - prev.phase) % 1;
        const stride = 8 / Math.ceil(8 / gaits.walk.stride);
        assert.ok(Math.abs(step * stride - separation(actor.position, prev.position)) < 1e-5);
        observed.add(id + ' walk');
      } else if (inClip(actor, activity === 'talk' ? clips.talkWave : clips.jump)) {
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
    let gap = radius ? separation(position, o.position) - radius * o.scale : Math.hypot(dx, dz);
    // A rotated chair or L-shaped sofa can enclose an empty corner.
    // Test the actual parts when the broad bounds are inside the clearance.
    if (!radius && gap <= 0.12 && o.collisionBoxes?.length)
      gap = Math.min(...o.collisionBoxes.map((_, i) => nativeObstacleDistance(position, o, i)));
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
  let idleMia = 0;
  let seated = false;
  let held = false;
  let far = 0;
  for (let i = 0; i < steps; i++) {
    const start = state && Object.fromEntries(ids.map((id) => [id, state.actors[id].position]));
    ({ scene, schedule } = nextBeat(floor, cat, clock(hour), schedule, scene, state, 0));
    assert.ok(scene);
    const previous = state;
    state = beginScene(scene, previous);
    for (const id of ids) {
      if (scene.continuing?.[id]) assert.equal(state.actors[id], previous.actors[id]);
      else if (scene.trips[id].activity === 'book') seated = false;
      else if (scene.trips[id].activity === 'throw') {
        held = false;
        far = 0;
      }
    }
    assert.equal(advanceScene(scene, state, 0, cat), state);
    if (start) for (const id of ids) assert.ok(separation(start[id], state.actors[id].position) < 1e-6);
    const resting = propsAt(scene, state).result;
    const dining = scene.trips.alex.activity === 'eat' && scene.trips.mia.activity === 'eat';
    const contacts = { alex: [], mia: [] };
    const raised = { alex: false, mia: false };
    let portions = resting;
    if (last)
      for (const key of Object.keys(last)) {
        if (!resting[key] && key.startsWith('Food')) continue;
        assert.ok(resting[key], key + ' vanished');
        assert.ok(
          separation(last[key].p, resting[key].p) < 0.003 && Math.abs(last[key].p[1] - resting[key].p[1]) < 0.003,
          key + ' jumped at step ' + i
        );
      }
    for (let frame = 0; frame < fps * 76; frame++) {
      const was = state;
      const cross =
        interruptFetch &&
        scene.trips.mia.activity === 'throw' &&
        state.actors.mia.elapsed > 1.5 &&
        state.actors.mia.elapsed < 2.1;
      const obstacle = cross ? facingPoint(state.actors.mia.position, scene.trips.mia.facing, 2.1) : cat;
      state = advanceScene(scene, state, 1 / fps, obstacle);
      if (schedule.agenda.tasks.alex[1] === 'cook') {
        const mia = state.actors.mia;
        idleMia = mia.done || (mia.ready && !mia.elapsed) ? idleMia + 1 / fps : 0;
        assert.ok(idleMia < 9, 'silent kitchen wait ' + idleMia + 's at step ' + i);
      }
      if (dining || scene.trips.alex.errand?.taste) {
        const { result } = propsAt(scene, state);
        for (const id of ['alex', 'mia']) {
          if (scene.trips[id].activity !== 'eat') continue;
          const suffix = id === 'alex' ? 'A' : 'B';
          const food = 'Food' + suffix;
          assert.ok((result[food]?.size ?? 0) <= (portions[food]?.size ?? 0) + 1e-6, 'portion grew during a bite');
          const actor = state.actors[id];
          const atMouth = actor.clip === 'eat' && result['Spoon' + suffix].p[1] > (id === 'alex' ? 1.6 : 1.35);
          if (atMouth && !raised[id]) contacts[id].push(state.seconds);
          raised[id] = atMouth;
        }
        assert.ok(!raised.alex || !raised.mia, 'simultaneous spoon lifts');
        portions = result;
      }
      if (was.ball && state.ball) assert.ok(separation(was.ball, state.ball) < 3 / fps, 'Ball teleported during fetch');
      if (frame % Math.ceil(fps / 6) === 0) {
        const { result, appliance } = propsAt(scene, state);
        for (const key in scene.inventory.locations) assert.ok(result[key]?.p.every(Number.isFinite), key + ' missing');
        if (appliance?.position) checks.add(appliance.heat ? 'heat' : 'open');
        if (result.Rack && separation(result.Rack.p, resting.Rack.p) > 0.2) checks.add('rack');
        for (const id of ['alex', 'mia']) {
          const trip = scene.trips[id],
            actor = state.actors[id];
          if (actor.fridge) {
            assert.equal(appliance?.doorOpen, actor.fridge.open);
            const spot = trip.errand.spot;
            const p = residentPoint(trip, actor, id);
            if (actor.fridge.open < 1) assert.ok(separation(p, spot.goal) < 0.01, id + ' entered the door sweep');
            if (actor.fridge.step === 1) {
              const reach = separation(p, spot.point);
              assert.ok(
                reach <= 0.78 && separation(facingPoint(p, actor.heading, reach), spot.point) < 0.01,
                id + ' misaligned shelf'
              );
            }
          }
          if (trip.activity === 'eat' && actor.elapsed > 2) {
            const plate = trip.errand.item;
            assert.ok(['served', 'tasted'].includes(scene.inventory.food[plate]));
            assert.ok(separation(result[plate].p, trip.errand.spot.point) < 1e-5);
            checks.add(plate);
          }
          if (trip.activity === 'talk' && actor.elapsed > 0) {
            assert.ok(Math.abs(state.actors.mia.elapsed - state.actors.alex.elapsed) < 0.001);
            assert.ok(!trip.carrying);
            if (inClip(actor, clips.talkWave)) {
              assert.ok(trip.wave && !actor.walking);
              assert.ok(Math.abs(actor.sample - clips.talkWave[0] / 60 - actor.elapsed) < 1e-6);
              checks.add('wave');
            }
            if (trip.embrace && actor.elapsed > 9.9 && actor.elapsed < 10.5) {
              const d = separation(
                residentPoint(scene.trips.alex, state.actors.alex, 'alex'),
                residentPoint(scene.trips.mia, state.actors.mia, 'mia')
              );
              // The approach step is baked into Body. Navigation stays put.
              assert.ok(inClip(actor, clips.hug) && d > 1 && d < 1.1);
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
            actor.sample <= (id === 'maple' ? clips.bow : clips.wake)[1] / 60 + 0.001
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
    if (dining) {
      for (const id of ['alex', 'mia']) assert.equal(contacts[id].length, 2, id + ' bites');
      const [a, b] = contacts.alex,
        [c, d] = contacts.mia;
      assert.ok(Math.abs(a - c) > 1 && Math.abs(b - a - (d - c)) > 0.4, 'identical timing');
      assert.equal(a < c, !scene.trips.alex.secondDiner);
      assert.ok(!last.FoodA && !last.FoodB);
    } else if (scene.trips.alex.errand?.taste) {
      assert.equal(contacts.alex.length, 1);
      assert.ok(Math.abs(last.FoodA.size / resting.FoodA.size - 2 / 3) < 1e-6);
    }
    if (names.includes('talk') && hour === 9) {
      const { homes } = furnishing(floor);
      for (const key of ['Bowl', 'PlateA', 'PlateB'])
        assert.ok(separation(last[key].p, homes[key].point) < 0.001, key + ' not returned');
      for (const key of ['open', 'heat', 'PlateA', 'PlateB', 'rack', 'wave', 'hug']) assert.ok(checks.has(key), key);
    }
    if (names.includes('book') && state.actors[ids[names.indexOf('book')]].done)
      assert.ok(seated, 'reader never reached the sofa');
    if (names.includes('fetch') && state.actors.mia.done) {
      if (interruptFetch) {
        assert.ok(state.looseBall);
        assert.ok(Math.abs(last.Ball.p[1] - FLOOR_Y - 0.083) < 0.001);
      } else assert.ok(held, 'ball failed to return');
    }
    actions.push(names.join(' '));
  }
  return actions;
}

// The partner can now finish a job in the middle of any of these clips.
// Check the actual order and overlap instead of the scene array index.
function inOrder(actions, ...expected) {
  let index = 0;
  for (const action of actions) {
    if (action.startsWith(expected[index])) index++;
    if (index === expected.length) return;
  }
  assert.fail('Missing ' + expected[index] + ' in ' + actions.join(', '));
}

for (const fps of [15, 30, 60, 120]) {
  checkIndoorWalk(fps, 'jump');
  checkIndoorWalk(fps, 'jump', true);
  checkIndoorWalk(fps, 'talk');
  const morning = rehearse(9, fps === 30 ? 43 : 29, fps);
  inOrder(
    morning,
    'take look sniff',
    'put stretch',
    'cook look',
    'take look wait',
    'serve take wait',
    'put serve wait',
    'eat put',
    'eat eat bow',
    'tidy put',
    'tidy take',
    'put wave bow',
    'talk talk sniff',
    'work throw fetch'
  );
  if (fps === 30)
    inOrder(
      morning,
      'work take sniff',
      'work throw fetch',
      'work put',
      'coffee water',
      'work book nap',
      'stretch book nap',
      'shelf put greet'
    );
}
inOrder(rehearse(12, 10, 30), 'eat eat bow');
const interrupted = rehearse(10, 6, 30, cat, home, true);
inOrder(interrupted, 'work throw fetch', 'work take sniff', 'work put wait', 'stretch put wait');
const aisle = rehearse(9, 41, 30, [-1.05, FLOOR_Y, 7.824]);
inOrder(
  aisle,
  'eat eat bow',
  'talk talk sniff',
  'take rest bow',
  'coffee take wait',
  'put water wait',
  'look put wait'
);
for (const id of ['suiteModernKitchen', 'suiteGraphiteKitchen']) {
  const breakfast = rehearse(9, 31, 30, cat, { ...home, kitchen: furnishedRoom(id) });
  inOrder(breakfast, 'eat eat bow', 'talk talk sniff');
}
const afternoon = rehearse(14, 11, 30);
inOrder(
  afternoon,
  'take take sniff',
  'book take nap',
  'book read nap',
  'put read greet',
  'put put greet',
  'photo rest'
);
// A command waits for the current jobs, then reuses normal planning.
const prior = nextBeat(floor, cat, clock(19), undefined, undefined, undefined, 0);
const asked = queueHouseholdTask(prior.schedule, { person: 'both', room: 'livingRoom', action: 'rest' });
const commanded = nextBeat(floor, cat, clock(19), asked, prior.scene, beginScene(prior.scene), 0);
assert.equal(commanded.schedule.agenda.step, prior.schedule.agenda.step);
assert.equal(commanded.schedule.requests.length, 0);
assert.ok(commanded.scene.sofaChat);
const cooking = nextBeat(floor, cat, clock(9), undefined, undefined, undefined, 0);
const later = queueHouseholdTask(cooking.schedule, { person: 'mia', room: 'livingRoom', action: 'stretch' });
const mealStep = nextBeat(floor, cat, clock(9), later, cooking.scene, beginScene(cooking.scene), 0);
assert.equal(mealStep.schedule.requests.length, 1);
assert.equal(mealStep.schedule.queue.length, cooking.schedule.queue.length - 1);
assert.equal(prior.schedule.requests, undefined);
for (const [cue, name] of Object.entries({ correct: 'jump', retry: 'wave', explain: 'talk', notice: 'look' })) {
  const [first, last] = clips[name];
  assert.equal(reactionPose(cue, 0).sample, first / 60);
  assert.equal(reactionPose(cue, 0).done, false);
  assert.equal(reactionPose(cue, 30).done, true);
  assert.ok(Math.abs(reactionPose(cue, 30).sample - last / 60) < 1e-6);
  const still = reactionPose(cue, 0, true);
  assert.ok(still.done && still.sample === 0);
}
const evening = rehearse(19, 22, 30);
inOrder(evening, 'water bath', 'bath sketch', 'rest rest nap');

// Run the live clock all the way to sleep with the pet at its spawn.
// Count even a sleeve or glasses adjustment as waiting for the next job.
// Allow two seconds to settle before charging time against the daily budget.
function checkDay(kitchen, startHour) {
  const cat = [8.258935662764637, FLOOR_Y, 4.208935662764636];
  const suite = { ...home, kitchen: furnishedRoom(kitchen) };
  const floor = householdFloor(apartmentObjects(suite, 'livingRoom').objects);
  const time = { ...clock(startHour), speed: 60 };
  const dt = 1 / 30;
  const stats = () => ({ waiting: 0, longest: 0, excess: 0, idle: 0, silent: 0, jobs: 0 });
  const residents = { alex: stats(), mia: stats() };
  const completed = { alex: new Set(), mia: new Set() };
  let scene,
    state,
    schedule,
    elapsed = 0;
  for (let i = 0; i < 250; i++) {
    const before = state;
    ({ scene, schedule } = nextBeat(floor, cat, time, schedule, scene, before, elapsed * 1000));
    assert.ok(scene);
    state = beginScene(scene, before);
    for (const id of ids) {
      if (scene.continuing?.[id]) assert.equal(state.actors[id], before.actors[id]);
    }
    for (let frame = 0; frame < 90 / dt && state.request !== 'next'; frame++) {
      state = advanceScene(scene, state, dt, cat);
      for (const [id, r] of Object.entries(residents)) {
        const a = state.actors[id];
        const trip = scene.trips[id];
        if (trip.errand?.night && a.done) completed[id].add(trip.errand.night.kind);
        const waiting = !a.walking && !a.turn && (a.done || !a.elapsed || trip.activity === 'wait');
        r.waiting = waiting ? r.waiting + dt : 0;
        r.longest = Math.max(r.longest, r.waiting);
        if (r.waiting > 2 + 1e-6) r.excess += dt;
        r.idle = waiting && !a.pastime ? r.idle + dt : 0;
        r.silent = Math.max(r.silent, r.idle);
        if (trip.errand?.personal && a.elapsed === dt && trip.activity !== 'take' && trip.activity !== 'put') r.jobs++;
      }
      if (state.request && state.request !== 'next')
        ({ scene, playback: state } = avoidOccupant(floor, scene, state, state.request, cat));
    }
    if (scene.night) break;
    assert.ok(state.seconds < 75 && state.request === 'next', kitchen + ' stalled at ' + i);
    elapsed += state.seconds;
  }
  assert.ok(scene.night && elapsed >= (23 - startHour) * 60);
  assert.ok(!Object.values(scene.inventory.locations).some((loc) => typeof loc === 'string'), 'prop taken to bed');
  for (const [id, r] of Object.entries(residents)) {
    assert.equal(state.actors[id].clip, 'rest');
    assert.deepEqual(completed[id], new Set(['brush', 'change']), id + ' evening in ' + kitchen);
    checkInBed(scene, state, id);
    const active = 100 * (1 - r.excess / elapsed);
    console.log(
      kitchen,
      startHour,
      id,
      'personal activities',
      r.jobs,
      'max wait',
      r.longest.toFixed(2),
      'max idle',
      r.silent.toFixed(2),
      'time within budget',
      active.toFixed(2) + '%'
    );
    assert.ok(r.jobs && r.longest < 10 && r.silent < 3, id + ' waiting in ' + kitchen);
    assert.ok(active >= 96);
  }
}
for (const id of ['suiteKitchen', 'suiteModernKitchen', 'suiteGraphiteKitchen']) checkDay(id, 6);
checkDay('suiteKitchen', 9);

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
const recovered = [];
const nextRecovery = recovery.schedule.queue[0];
assert.equal(nextRecovery.mia.stop[1], 'rest');
for (let job = nextRecovery.alex; job; job = job.nextJob) recovered.push(job);
assert.deepEqual(
  recovered.map((job) => job.stop[1]),
  ['eat', 'take', 'put', 'take', 'put']
);
assert.equal(recovered[2].spot.appliance, 'rack');
assert.equal(recovery.scene.inventory.locations.PlateA, place);
function checkInBed(scene, state, id) {
  const trip = scene.trips[id],
    actor = state.actors[id];
  assert.equal(trip.errand?.night?.kind, 'sleep');
  assert.ok(scene.inventory.nightwear[id]);
  assert.ok(inClip(actor, clips.lie));
  assert.ok(separation(residentPoint(trip, actor, id), trip.support) < 0.001);
  const { result, appliance } = propsAt(scene, state);
  assert.equal(appliance.rinse, false);
  assert.ok(result[id === 'alex' ? 'DuvetAlex' : 'DuvetMia'].stretch[0] > 0.89);
}
// Opening the apartment at night should show the settled pose immediately.
// Simulate the following morning without reloading the actors or inventory.
for (const rooms of [
  home,
  { ...home, bedroom: furnishedRoom('suiteModernBedroom'), bathroom: furnishedRoom('suiteModernBath') },
]) {
  const plan = householdFloor(apartmentObjects(rooms, 'livingRoom').objects);
  let { scene, schedule } = nextBeat(plan, cat, clock(23), undefined, undefined, undefined, 0);
  let state = beginScene(scene);
  const residents = ['alex', 'mia'];
  for (const id of residents) checkInBed(scene, state, id);
  const parked = propsAt(scene, state).result;
  for (let i = 0; i < 60 * 90; i++) state = advanceScene(scene, state, 1 / 60, cat);
  assert.equal(state.request, undefined);
  assert.equal(state.actors.maple.done, false);
  const morning = { alex: new Set(), mia: new Set() };
  for (let i = 0; i < 20; i++) {
    ({ scene, schedule } = nextBeat(plan, cat, clock(30), schedule, scene, state, 0));
    state = beginScene(scene, state);
    if (residents.every((id) => !scene.trips[id].errand?.night)) break;
    for (let j = 0; j < 90 * 30 && state.request !== 'next'; j++) {
      state = advanceScene(scene, state, 1 / 30, cat);
      if (state.request && state.request !== 'next')
        ({ scene, playback: state } = avoidOccupant(plan, scene, state, state.request, cat));
      for (const id of residents) {
        const job = scene.trips[id].errand?.night;
        if (job && state.actors[id].done) morning[id].add(job.kind);
      }
    }
    assert.equal(state.request, 'next');
  }
  const { result, appliance } = propsAt(scene, state);
  assert.equal(appliance.rinse, false);
  for (const id of residents) {
    assert.deepEqual(morning[id], new Set(['wake', 'brush', 'dress']), id + ' morning');
    assert.equal(scene.inventory.nightwear[id], false);
    const name = id === 'alex' ? 'Alex' : 'Mia';
    assert.deepEqual(result['Brush' + name], parked['Brush' + name]);
    assert.ok(result['Fold' + name] && !result['Day' + name]);
  }
}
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
