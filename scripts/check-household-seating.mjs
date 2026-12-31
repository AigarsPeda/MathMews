import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

// Send the cat and both residents to the same place with separate orders, in
// every sequence, in quick succession and one at a time. They have to arrange
// themselves without a group command. Use --verbose for every arrangement.
const load = createGameLoader();
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { buildNativeRoomWorld, sharedSofaSeat, prepareNativeStep, catScreenPoint, FLOOR_Y } = load('@/utils/native-room-world');
const { projectWorld } = load('@/utils/native-room-geometry');
const { apartmentObjects, apartmentOffset, translated } = load('@/utils/apartment-world');
const { buildRoomActivity } = load('@/utils/room-activities');
const { householdFloor } = load('@/utils/household');
const { beginScene, advanceScene, avoidOccupant, residentPoint, speakingPerson } = load('@/utils/household-motion');
const { furnishing, nextBeat, queueHouseholdTask } = load('@/utils/household-routine');
const { propsAt, handTargets } = load('@/utils/household-props');
const { householdActions, seatId, sharedChoices, taskAvailable } = load('@/utils/household-tasks');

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
// The living room's rotated round table already has a cup and book on it.
{
  const room = 'livingRoom';
  const table = furnished.targets.find((o) => o.room === room && o.model === 'livingSmallTable');
  const sofa = sofas.find((f) => f.room === room);
  const items = furnished.targets.filter((o) => o.room === room && ['japaneseCup', 'livingBook'].includes(o.model));
  const order = { room, targetId: table.id, action: 'coffee' };
  for (const person of ['alex', 'mia']) {
    const sim = simulate(furnished, room);
    const task = sim.order({ ...order, person });
    const sequence = [];
    let spot, returned = false;
    assert.ok(sim.advance(100, () => {
      const trip = sim.scene.trips[person], actor = sim.frame.actors[person];
      if (sim.results.some((r) => r.task === task && r.success)) return true;
      if (trip.errand?.task !== task) return;
      if (trip.activity === 'put') {
        returned = true;
        assert.ok(!actor.seated);
      }
      if (trip.activity !== 'coffee' || !actor.elapsed || actor.done) return;
      assert.deepEqual(trip.sit?.sofa, sofa.position);
      const props = propsAt(sim.scene, sim.frame).result;
      const mug = props.Mug;
      const hands = handTargets(trip, actor, props);
      const resting = Math.abs(mug.p[1] - table.height) < 0.0001 && hands.mugGrip[1] === 0;
      if (resting) {
        spot ??= mug.p;
        assert.deepEqual(mug.p, spot);
        assert.equal(mug.pitch, 0);
        assert.ok(range(spot, table.center) < 0.28);
        for (const o of items) assert.ok(range(spot, o.center) > 0.15);
      }
      const beat = resting ? 'table' : mug.pitch < -0.3 ? 'sip' : undefined;
      if (beat) {
        assert.equal(actor.seated, 1);
        if (sequence.at(-1) !== beat) sequence.push(beat);
      }
    }), person + ' finishes coffee');
    assert.deepEqual(sequence, ['table', 'sip', 'table', 'sip', 'table']);
    assert.ok(returned);
    arrangements++;
  }
  // An incoming cat can claim the first choice while Alex carries the mug.
  const sim = simulate(furnished, room);
  sim.order({ ...order, person: 'alex' });
  assert.ok(sim.advance(45, () => !!sim.scene.trips.alex.sit?.mug));
  const landing = sim.scene.trips.alex.support;
  const frame = advanceScene(sim.scene, sim.frame, 1 / 15, sim.cat, undefined, landing);
  assert.equal(frame.request, 'alex');
  const { scene } = avoidOccupant(furnished, sim.scene, frame, 'alex', sim.cat);
  assert.equal(scene.trips.alex.activity, 'coffee');
  assert.equal(scene.inventory.locations.Mug, 'alex');
  assert.ok(!scene.trips.alex.sit || range(scene.trips.alex.support, landing) >= 0.43);
  const perch = [table.center[0], table.height, table.center[2]];
  const jump = advanceScene(sim.scene, sim.frame, 1 / 15, sim.cat, undefined, perch);
  assert.equal(jump.request, 'alex');
  const rerouted = avoidOccupant(furnished, sim.scene, jump, 'alex', sim.cat).scene.trips.alex;
  assert.equal(rerouted.activity, 'coffee');
  assert.ok(!rerouted.sit, 'the cat has the tabletop');
  // Interrupt a seated sip. Stand up before accepting the next command.
  assert.ok(sim.advance(45, () => sim.frame.actors.alex.elapsed > 6.4));
  const wave = sim.order({ room, person: 'alex', action: 'wave' });
  assert.ok(sim.scene.trips.alex.rise);
  assert.notEqual(sim.scene.inventory.locations.Mug, 'alex');
  assert.ok(sim.advance(45, () => sim.results.some((r) => r.task === wave && r.success)));
  // Removing the sofa updates both the menu and a request still in the queue.
  const before = rooms[room];
  const withoutSofa = buildNativeRoomWorld({
    ...before, decorations: before.decorations.filter((d) => d.instanceId !== sofa.id),
  });
  const bare = householdFloor(apartmentObjects({ ...worlds, [room]: withoutSofa }, room).objects);
  for (const floor of [furnished, bare]) {
    const layout = furnishing(floor);
    const actions = householdActions(room, floor, layout, undefined, table.id);
    assert.equal(actions.includes('coffee'), floor === furnished);
    assert.equal(taskAvailable({ ...order, person: 'mia' }, floor, layout), floor === furnished);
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
// The same room rebuilt after a move must lose the old menu combination.
function arrange(items) {
  const options = {
    ...rooms.livingRoom,
    toys: [],
    decorations: items.map(([decorationId, , , scale, rotationDegrees = 0, position], i) => ({
      decorationId, scale, rotationDegrees, offset: { x: 0, y: 0 }, instanceId: 'item' + i,
      support: position && { parentId: 'item0', position, heading: 0 },
    })),
  };
  const initial = buildNativeRoomWorld(options);
  const livePositions = {};
  items.forEach(([, x, z, , , support], i) => {
    if (support) return;
    const o = initial.objects.find((o) => o.instanceId === 'item' + i);
    livePositions[o.instanceId] = projectWorld([x - o.position[0], 0.9, z - o.position[2]], options.width);
  });
  const livingRoom = buildNativeRoomWorld({ ...options, livePositions });
  return householdFloor(apartmentObjects({ ...worlds, livingRoom }, 'livingRoom').objects);
}

const art = [
  ['officeDrawingTable', 0, 0, 1.3],
  ['chairShell', 0, -0.87, 1.3],
  ['officePaper1', 0, 0, 0.8, 0, [0, 1.065, -0.31]],
  ['officePencilHolder', 0, 0, 0.8, 0, [0.61, 1.065, 0.15]],
];
const hearth = [['sofaBlueClassic', 0, -1.3, 1.3], ['livingFireplaceCream', 0, 1.1, 1.3, 180]];
const studio = arrange(art);
const sketchbook = arrange([art[0], art[1], ['kidsSketchbook', ...art[2].slice(1)], art[3]]);
const fireside = arrange(hearth);
const offered = (floor, action) => householdActions('livingRoom', floor, furnishing(floor), undefined, 'item0').includes(action);
assert.ok(!offered(arrange(art.slice(0, 3)), 'deskDraw'), 'no pencils');
assert.ok(!offered(arrange([art[0], art[1], art[3]]), 'deskDraw'), 'no paper');
const standingArt = arrange([art[0], ...art.slice(2)]);
assert.ok(offered(standingArt, 'deskDraw'), 'standing at a drawing table');
assert.ok(!offered(arrange([hearth[0], ['livingFireplaceCream', 0, 1.1, 1.3, 0]]), 'fireside'));
const single = arrange([['kitchenDiningTable', 0, 0, 1.3], ['chairShell', 0, -1.05, 1.3]]);
assert.ok(!sharedChoices('livingRoom', single, 'item0').some((c) => c.action === 'breakfast'));
for (const [room, model, action, removed] of [
  ['kidsRoom', 'computerNewImacA', 'deskWork', 'chairOfficeA'],
  ['livingRoom', 'livingBook', 'readingNook', 'lampTableCeramic'],
]) {
  const targetId = furnished.targets.find((o) => o.room === room && o.model === model).id;
  const request = { room, targetId, person: 'alex', action };
  assert.ok(taskAvailable(request, furnished, furnishing(furnished)));
  const world = worlds[room];
  const edited = { ...world, objects: world.objects.filter((o) => o.modelId !== removed) };
  const floor = householdFloor(apartmentObjects({ ...worlds, [room]: edited }, 'livingRoom').objects);
  assert.ok(!taskAvailable(request, floor, furnishing(floor)), action + ' unavailable without ' + removed);
}

for (const [floor, model, action, powered] of [
  [furnished, 'livingBook', 'readingNook', 'lampTableCeramic'],
  [furnished, 'computerNewImacA', 'deskWork', 'computerNewImacA'],
  [studio, 'officeDrawingTable', 'deskDraw'],
  [sketchbook, 'kidsSketchbook', 'deskDraw'],
  [standingArt, 'officeDrawingTable', 'deskDraw'],
  [fireside, 'livingFireplaceCream', 'fireside', 'livingFireplaceCream'],
  [furnished, 'kitchenDiningTable', 'breakfast'],
  [furnished, 'kitchenModernIslandSage', 'breakfast'],
]) {
  const { room, id: targetId } = floor.targets.find((o) => o.model === model && (model !== 'livingBook' || o.room === 'livingRoom'));
  const both = action === 'breakfast';
  for (const person of both ? ['both'] : ['alex', 'mia']) {
    const label = person + ' ' + model + ' ' + action;
    const request = { room, targetId, person, action };
    assert.ok(taskAvailable(request, floor, furnishing(floor)), label + ' menu');
    const sim = simulate(floor, room, day, undefined, [9.7, FLOOR_Y, 5.1]);
    const task = sim.order(request);
    const actors = both ? ['alex', 'mia'] : [person];
    let samples = 0;
    assert.ok(sim.advance(120, () => {
      if (sim.results.some((r) => r.task === task && r.success)) return true;
      if (!actors.every((id) => {
        const a = sim.frame.actors[id];
        const inPlace = floor === standingArt ? !a.seated && sim.scene.trips[id].desk : a.seated === 1;
        return sim.scene.trips[id].errand?.task === task && inPlace && a.elapsed > 5 && a.elapsed < 12;
      })) return;
      samples++;
      const { result, appliance, mark } = propsAt(sim.scene, sim.frame);
      if (both) {
        assert.ok(range(sim.people.alex(), sim.people.mia()) >= 0.68);
        assert.ok(range(result.PlateA.p, result.PlateB.p) >= 0.39);
        assert.ok(result.SpoonA && result.SpoonB);
        return;
      }
      const trip = sim.scene.trips[person];
      if (powered) assert.ok(floor.targets.some((o) => o.room === room && o.id === trip.sit.poweredId && o.model === powered));
      if (action === 'fireside') assert.ok(trip.screen && !appliance?.screen);
      if (action === 'readingNook') assert.ok(result.Book && sim.scene.inventory.locations.Book === person);
      if (action === 'deskDraw' || action === 'deskWork') {
        const hands = handTargets(trip, sim.frame.actors[person], result);
        assert.equal(hands.weight, 1);
        assert.ok(range(hands.left, trip.desk) < 0.16);
        if (action === 'deskDraw') {
          assert.deepEqual(hands.right, result.Pencil.p);
          assert.equal(mark.id, floor.targets.find((o) => o.room === room && o.page).page.id);
          assert.ok(mark.progress > 0 && mark.progress < 1);
          assert.equal(trip.page.book, floor === sketchbook);
        } else assert.equal(mark, undefined);
      }
    }), label + ' finishes');
    assert.ok(samples > 40, label + ' in place');
    arrangements++;
  }
}

if (verbose) for (const room of Object.keys(rooms)) console.log(room, furnished.fixtures.filter((f) => f.room === room && (f.kind === 'sofa' || f.kind === 'chair')).map((f) => f.name).join());
console.log('Verified ' + arrangements + ' self-arranged places for the cat and both residents.');
