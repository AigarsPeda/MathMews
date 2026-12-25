import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

// Send the cat and both residents to the same place with separate orders, in
// every sequence, in quick succession and one at a time. They have to arrange
// themselves without a group command. Use --verbose for every arrangement.
const load = createGameLoader();
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { buildNativeRoomWorld, sharedSofaSeat, prepareNativeStep, catScreenPoint, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { buildRoomActivity } = load('@/utils/room-activities');
const { householdFloor } = load('@/utils/household');
const { beginScene, advanceScene, avoidOccupant, residentPoint, speakingPerson } = load('@/utils/household-motion');
const { nextBeat, queueHouseholdTask } = load('@/utils/household-routine');
const { propsAt } = load('@/utils/household-props');
const { seatId, sharedChoices } = load('@/utils/household-tasks');

const verbose = process.argv.includes('--verbose');
const day = { worldMs: 14 * 3600000, realMs: 0, speed: 1 };
const night = { ...day, worldMs: 2 * 3600000 };
const range = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const packs = {
  bedroom: 'suiteBedroom',
  bathroom: 'suiteBath',
  livingRoom: 'suiteLiving',
  kitchen: 'suiteKitchen',
  kidsRoom: 'suiteKids',
  office: 'suiteOffice',
  diningRoom: 'suiteChristmas',
};
const rooms = Object.fromEntries(
  Object.entries(packs).map(([room, id]) => {
    const pack = createPackLayout(id, PACK_FRAME);
    const options = {
      ...PACK_FRAME,
      petSize: (ROOM_CAT_SIZE * PACK_FRAME.sizeScale) / ROOM_OBJECT_SCALE,
      decorations: pack.placedDecorations,
      toys: pack.placedToys,
      homeOffset: pack.roomPetOffset,
      layerOrder: pack.roomLayerOrder,
    };
    return [room, { ...options, nativeWorld: buildNativeRoomWorld(options) }];
  })
);
const worlds = Object.fromEntries(Object.entries(rooms).map(([room, options]) => [room, options.nativeWorld]));
const furnished = householdFloor(apartmentObjects(worlds, 'livingRoom').objects);

// Same endpoints as the native scene, with the cat following its planned
// walk and jump. Its cushion is promised as soon as the order is given.
function simulate(floor, room, clock = day, options = rooms[room], away) {
  const offset = apartmentOffset(room);
  let cat = away ?? translated(options.nativeWorld.home, offset);
  let catSeat, landing;
  let route = [];
  let { scene, schedule } = nextBeat(floor, cat, clock, undefined, undefined, undefined, 0);
  let frame = beginScene(scene);
  const results = [];
  let spoken = false;
  function plan() {
    const next = nextBeat(floor, cat, clock, schedule, scene, frame, 0);
    ({ scene, schedule } = next);
    results.push(...next.results);
    frame = beginScene(scene, frame);
  }
  const people = {
    alex: () => residentPoint(scene.trips.alex, frame.actors.alex, 'alex'),
    mia: () => residentPoint(scene.trips.mia, frame.actors.mia, 'mia'),
  };
  return {
    results,
    people,
    get cat() { return cat; },
    get scene() { return scene; },
    get frame() { return frame; },
    get spoken() { return spoken; },
    get catSettled() { return !!catSeat && !route.length; },
    sit(id, screen) {
      const world = screen
        ? { ...options.nativeWorld, objects: [...options.nativeWorld.objects, screen] }
        : options.nativeWorld;
      const taken = [scene.trips.alex, scene.trips.mia]
        .filter((t) => t.sit && t.support && !t.rise)
        .map((t) => translated(t.support, offset, -1));
      const groupSeat = sharedSofaSeat(world, id, screen?.instanceId, taken);
      if (!groupSeat) return false;
      const point = this.jump(buildRoomActivity({ ...options, groupSeat }, 0, 'sofaSit', id), world);
      assert.ok(range(point, groupSeat.seatPosition) < 0.02, 'lands on the promised cushion');
      return true;
    },
    // Walk up to the furniture and jump on.
    jump(steps, world = options.nativeWorld) {
      const id = steps.targetInstanceId;
      let point = options.nativeWorld.home;
      route = [];
      for (let i = 0; i < 2; i++) {
        const { native } = prepareNativeStep(steps, steps.steps[i], catScreenPoint(point, world), world, point[1]);
        assert.ok(!native.blocked, 'the cat reaches ' + id);
        for (const p of native.path) route.push({ p: translated(p, offset), jump: native.jump && translated(native.path.at(-1), offset) });
        point = native.path.at(-1);
      }
      catSeat = translated(point, offset);
      return point;
    },
    order(task) {
      const request = seatId(task) && catSeat ? { ...task, catSeat } : task;
      schedule = queueHouseholdTask(schedule, request, scene);
      plan();
      return request;
    },
    advance(seconds, until) {
      for (let t = 0; t < seconds; t += 1 / 15) {
        if (until?.()) return true;
        if (route.length) {
          const { p, jump } = route[0];
          const left = Math.hypot(...p.map((v, i) => v - cat[i]));
          const step = (jump ? 1.8 : 1) / 15;
          landing = jump || undefined;
          cat = left <= step ? p : cat.map((v, i) => v + ((p[i] - v) * step) / left);
          if (left <= step) route.shift();
          if (!route.length) landing = undefined;
        }
        frame = advanceScene(scene, frame, 1 / 15, cat, undefined, landing);
        spoken ||= !!speakingPerson(scene, frame);
        if (frame.request === 'next') plan();
        else if (frame.request) ({ scene, playback: frame } = avoidOccupant(floor, scene, frame, frame.request, cat));
      }
      return !!until?.();
    },
  };
}

const orders = [
  ['cat', 'mia', 'alex'],
  ['cat', 'alex', 'mia'],
  ['mia', 'cat', 'alex'],
  ['alex', 'cat', 'mia'],
  ['mia', 'alex', 'cat'],
  ['alex', 'mia', 'cat'],
];
let arrangements = 0;
function gather(floor, sofa, make, { clock = day, screen, pause = 0, options } = {}) {
  const width = sofa.cushion.right - sofa.cushion.left;
  const alone = !floor.fixtures.some((f) => f.room === sofa.room && f !== sofa && (f.kind === 'sofa' || f.kind === 'chair'));
  for (const sequence of orders) {
    const sim = simulate(floor, sofa.room, clock, options);
    const label = [sofa.name, width.toFixed(2), sequence.join('→'), pause ? 'one at a time' : 'at once'].join(' ');
    const tasks = {};
    let catSeated = true;
    const seated = (who) => (who === 'cat' ? !catSeated || sim.catSettled : tasks[who] && sim.scene.trips[who].errand?.task === tasks[who] && sim.frame.actors[who].seated === 1);
    for (const who of sequence) {
      if (who === 'cat') catSeated = sim.sit(sofa.id, screen);
      else tasks[who] = sim.order(make(who));
      if (pause && !(alone && width < 1.48)) assert.ok(sim.advance(45, () => seated(who)), label + ': ' + who + ' sits down');
      else sim.advance(1.2);
    }
    if (alone && width < 1.48) {
      // Two places at most and no other seat in the room. The one left over
      // is told straight away, and the others stay where they are.
      const refused = (who) => (who === 'cat' ? !catSeated : sim.results.some((r) => r.task === tasks[who] && !r.success));
      const sits = (who) => (who === 'cat' ? catSeated && sim.catSettled : seated(who));
      assert.ok(sim.advance(30, () => sequence.every((who) => sits(who) !== refused(who))), label + ': settled or told');
      assert.equal(sequence.filter(sits).length, 2, label);
      assert.ok(sits(sequence[0]), label + ': first come, first served');
      arrangements++;
      continue;
    }
    const all = sim.advance(60, () => sequence.every(seated));
    if (verbose || !all)
      console.log(label, all ? 'ok' : 'FAILED', catSeated ? '' : 'no place for the cat', JSON.stringify(sim.results.map((r) => [r.task.person, r.success])),
        ...['alex', 'mia'].map((id) => id + ' ' + sim.scene.trips[id].activity + ' ' + range(sim.people[id](), sofa.center).toFixed(2)));
    assert.ok(all, label + ': everyone sits together');
    const [alex, mia] = [sim.people.alex(), sim.people.mia()];
    assert.ok(range(alex, mia) > 0.67, label + ': residents overlap');
    if (catSeated) for (const p of [alex, mia]) assert.ok(range(p, sim.cat) > 0.42, label + ': cat overlaps');
    for (const id of ['alex', 'mia']) {
      assert.equal(sim.scene.trips[id].errand.task, tasks[id], label);
      // The resting cat's home spot is right in front of a sofa. Until it gets
      // its own order, the second resident may have to sit across from it.
      if (width >= 1.48 && !(pause && sequence[2] === 'cat')) assert.deepEqual(sim.scene.trips[id].sit.sofa, sofa.position, label + ': shares this sofa');
    }
    if (width >= 1.48) assert.ok(catSeated, label + ': the cat fits too');
    if (screen) {
      const { appliance } = propsAt(sim.scene, sim.frame);
      assert.equal(appliance.screen.id, screen.instanceId);
      for (const id of ['alex', 'mia']) assert.equal(sim.scene.trips[id].screen.id, screen.instanceId);
    }
    // Stay together for a while and talk after the last one has settled.
    for (let i = 0; i < 6; i++) {
      sim.advance(1);
      assert.ok(sequence.every(seated), label + ': nobody gets up at once');
    }
    if (range(alex, mia) < 1.6 && !screen) assert.ok(sim.spoken, label + ': they talk');
    arrangements++;
  }
}

const sofas = furnished.fixtures.filter((f) => f.kind === 'sofa');
assert.ok(sofas.some((f) => f.cushion.right - f.cushion.left >= 1.48));
for (const sofa of sofas) {
  const rest = (person) => ({ room: sofa.room, targetId: sofa.id, person, action: 'rest' });
  for (const pause of [0, 1]) gather(furnished, sofa, rest, { pause });
}
{
  const sofa = sofas.find((f) => f.cushion.right - f.cushion.left >= 1.48);
  const rest = (person) => ({ room: sofa.room, targetId: sofa.id, person, action: 'rest' });
  gather(furnished, sofa, rest, { clock: night });
  const ahead = (d) => [sofa.center[0] + Math.sin(sofa.front) * d, FLOOR_Y, sofa.center[2] + Math.cos(sofa.front) * d];
  const center = ahead(1.9);
  const tv = { room: sofa.room, id: 'screen', model: 'tvBigAniA', center, front: sofa.front + Math.PI, bottom: 0.65, height: 1.55, halfX: 0.2, halfZ: 0.2 };
  const floor = { ...furnished, targets: [...furnished.targets, tv] };
  const [choice] = sharedChoices(sofa.room, floor, sofa.id);
  assert.equal(choice.action, 'watch');
  const local = translated(center, apartmentOffset(sofa.room), -1);
  const watch = (person) => ({ room: sofa.room, targetId: 'screen', person, ...choice });
  for (const pause of [0, 1]) gather(floor, sofa, watch, { pause, screen: { instanceId: 'screen', min: local, max: local } });
}
// A smaller sofa has two places. Whoever is left finds a seat nearby.
for (const [name, scale] of [['sofaBlueClassic', 0.72], ['sofaBlueClassic', 0.88], ['sofaCreamCloud', 0.72]]) {
  const { room, id } = sofas.find((f) => f.name === name);
  const before = rooms[room];
  const options = {
    ...before,
    decorations: before.decorations.map((d) => (d.instanceId === id ? { ...d, scale: (d.scale ?? 1) * scale } : d)),
  };
  options.nativeWorld = buildNativeRoomWorld(options);
  const floor = householdFloor(apartmentObjects({ ...worlds, [room]: options.nativeWorld }, 'livingRoom').objects);
  const sofa = floor.fixtures.find((f) => f.id === id && f.room === room);
  assert.ok(sofa.cushion.right - sofa.cushion.left < 1.48);
  const rest = (person) => ({ room, targetId: id, person, action: 'rest' });
  for (const pause of [0, 1]) gather(floor, sofa, rest, { pause, options });
}
// One bed sleeps all three, with the cat between the pillows.
for (const [pack, scale, clock] of [['suiteBedroom', 1, day], ['suiteModernBedroom', 1, night], ['suiteBedroom', 0.79, day]]) {
  const room = 'bedroom';
  const { placedDecorations, placedToys, roomPetOffset, roomLayerOrder } = createPackLayout(pack, PACK_FRAME);
  const options = {
    ...rooms[room],
    decorations: placedDecorations.map((d) => (/BedLoft|DoubleBed/.test(d.decorationId) ? { ...d, scale: (d.scale ?? 1) * scale } : d)),
    toys: placedToys,
    homeOffset: roomPetOffset,
    layerOrder: roomLayerOrder,
  };
  options.nativeWorld = buildNativeRoomWorld(options);
  const floor = householdFloor(apartmentObjects({ ...worlds, [room]: options.nativeWorld }, 'livingRoom').objects);
  const bed = floor.fixtures.find((f) => f.room === room && f.kind === 'bed');
  for (const kind of ['bedSleep', 'bedSnuggle']) {
    for (const sequence of orders) {
      const sim = simulate(floor, room, clock, options);
      const label = [bed.name, bed.scale.toFixed(2), kind, sequence.join('→')].join(' ');
      const tasks = {};
      for (const who of sequence) {
        if (who === 'cat') sim.jump(buildRoomActivity(options, 0, kind, bed.id));
        else tasks[who] = sim.order({ room, targetId: bed.id, person: who, action: 'sleep' });
        sim.advance(4);
      }
      const asleep = (id) => sim.scene.trips[id].errand?.task === tasks[id] && sim.scene.trips[id].errand.night?.kind === 'sleep' && sim.frame.actors[id].elapsed > 8;
      const all = sim.advance(60, () => sim.catSettled && asleep('alex') && asleep('mia'));
      const gaps = ['alex', 'mia'].map((id) => range(sim.people[id](), sim.cat));
      if (verbose || !all) console.log(label, all ? 'ok' : 'FAILED', gaps.map((g) => g.toFixed(2)).join(' '), JSON.stringify(sim.results.map((r) => [r.task.person, r.success])));
      assert.ok(all, label + ': everyone sleeps together');
      assert.ok(Math.min(...gaps) > 0.36, label + ': cat overlaps');
      arrangements++;
    }
  }
}
// Someone lying across the sofa sits up when the other one is invited.
for (const first of ['alex', 'mia']) {
  const second = first === 'alex' ? 'mia' : 'alex';
  const sofa = sofas.find((f) => f.name === 'sofaBlueClassic');
  const task = { room: sofa.room, targetId: sofa.id };
  const sim = simulate(furnished, sofa.room);
  sim.order({ ...task, person: first, action: 'lie' });
  assert.ok(sim.advance(45, () => sim.frame.actors[first].elapsed > 9));
  sim.order({ ...task, person: second, action: 'rest' });
  assert.ok(
    sim.advance(60, () =>
      ['alex', 'mia'].every((id) => sim.frame.actors[id].seated === 1 && sim.scene.trips[id].errand.task?.action === 'rest')
    ),
    first + ' makes room'
  );
  for (const id of ['alex', 'mia']) assert.deepEqual(sim.scene.trips[id].sit.sofa, sofa.position);
}
// The same chair, and separate invitations to the same table.
for (const [model, action] of [['kitchenChairUpholstered', 'rest'], ['kitchenBarStoolOak', 'rest'], ['kitchenDiningTable', 'dine'], ['kitchenModernIslandSage', 'dine']]) {
  const target = furnished.targets.find((o) => o.model === model);
  for (const [first, second] of [['alex', 'mia'], ['mia', 'alex']]) {
    const sim = simulate(furnished, target.room, day, undefined, [9.7, FLOOR_Y, 5.1]);
    const busy = (id) => sim.frame.actors[id].seated === 1 && sim.scene.trips[id].errand.task;
    const a = sim.order({ room: target.room, targetId: target.id, person: first, action });
    assert.ok(sim.advance(45, () => busy(first) && sim.frame.actors[first].elapsed > 4), model + ' ' + first);
    const b = sim.order({ room: target.room, targetId: target.id, person: second, action });
    assert.equal(sim.scene.trips[first].errand.task, a, 'keeps the first one seated');
    const elapsed = sim.frame.actors[first].elapsed;
    sim.advance(1);
    assert.ok(sim.frame.actors[first].elapsed > elapsed + 0.9, 'and moving');
    assert.ok(sim.advance(45, () => busy(second) === b), model + ' ' + second);
    if (busy(first)) assert.ok(range(sim.people.alex(), sim.people.mia()) > 0.6);
    arrangements++;
  }
}
if (verbose) for (const room of Object.keys(rooms)) console.log(room, furnished.fixtures.filter((f) => f.room === room && (f.kind === 'sofa' || f.kind === 'chair')).map((f) => f.name).join());
console.log('Verified ' + arrangements + ' self-arranged places for the cat and both residents.');
