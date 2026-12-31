import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { createGameLoader } from './game-loader.mjs';
import { openSkin, resetCatActor, render, drawCat, actorState, load, walking, idle } from './check-cat-turning.mjs';
const { householdFloor } = load('@/utils/household');
const { catPacedPath, catWalkTiming } = load('@/utils/native-cat-locomotion');
const { FLOOR_Y } = load('@/utils/native-room-world');

// Closing a trail hands control to ordinary travel. Babel captures
// worklet helpers at declaration time, unlike the plain TS test loader.
{
  const require = createRequire(import.meta.url);
  const { code } = transformFileSync('utils/native-cat-traffic.ts', { caller: { name: 'metro', platform: 'ios' } });
  const compiled = {};
  vm.runInNewContext(code, { exports: compiled, global: { Error },
    require: id => id.startsWith('@/') ? load(id) : require(id) });
  // A nested helper can itself capture a later, still undefined worklet.
  // Rebuild every compiled closure instead of calling helpers on the JS thread.
  function revive(fn, name) {
    assert.ok(fn.__initData?.code);
    const closure = {};
    for (const [key, value] of Object.entries(fn.__closure)) {
      assert.notEqual(value, undefined, name + '.' + key);
      closure[key] = value?.__initData ? revive(value, name + '.' + key) : value;
    }
    return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: closure });
  }
  for (const name of ['catPassage', 'catRunPassage']) {
    const run = revive(compiled[name], name);
    const at = t => [t, FLOOR_Y, 0];
    if (name === 'catPassage') assert.equal(run(undefined, at, 0, 1, .02, [], {}).elapsed, .02);
    else {
      // A held trail jump reads another captured helper and constant.
      const hop = [{ kind: 'hop', path: [[0, FLOOR_Y + .6, 0], at(1)], duration: 1 }], away = at(9);
      assert.equal(run(undefined, hop, 0, .02, [at(1), away, away], p => p, undefined, true).speed, 0);
      assert.equal(run(undefined, hop, 0, .02, [away, away, away], p => p, undefined, true), undefined);
      assert.equal(run(undefined, hop, .5, .02, [at(1), away, away], p => p, undefined, true), undefined);
      // The landing itself is free, but the next supported step is taken.
      // Check it both as part of the catch and as a separate shelf walk.
      const ledge = [1, FLOOR_Y + .6, 0], step = [1.25, FLOOR_Y + .6, 0];
      const sitter = [at(1.6), away, away];
      for (const leg of [
        { kind: 'hop', path: [at(0), ledge], stepTo: step, duration: 1 },
        { kind: 'walk', path: [ledge, step], supportId: 'shelf', duration: 1 },
      ]) {
        const held = run(undefined, [leg], 0, .02, sitter, p => p, leg.path[0], true);
        assert.equal(held.speed, 0);
        assert.equal(run(held, [leg], 0, .02, [away, away, away], p => p, leg.path[0], true), undefined);
      }
      assert.equal(run(undefined, [{kind:'walk', path:[at(0),at(1)], duration:1, trailLength:1}],
        0, .02, [], p => p).speed, 1);
      // Filament shares indexed lanes, not a JS Array. Both a delayed
      // crossing and a running detour can ignore the reserved steps.
      const lanes = [at(-2), away, away, at(.45), [1e6, 2, 1e6]];
      const indexed = { ...lanes, length: lanes.length };
      for (const initialRate of [.8, undefined]) {
        const legs = [{ kind: 'walk', path: [at(0), at(2)], duration: 1, trailLength: 2, ramp: .1, initialRate }];
        const pace = residents => run(undefined, legs, .1, .02, residents, p => p, at(0), true).speed;
        assert.equal(pace(indexed), 1, 'A clear run can pass before the reserved step');
        assert.equal(pace({ ...indexed, 1: at(.5) }), 0, 'A body still blocks the run');
      }
      const { PLAN_ROOMS } = load('@/constants/apartment-layout');
      const { APARTMENT_ORIGIN } = load('@/utils/apartment-world');
      const origin = PLAN_ROOMS.find(room => room.id === APARTMENT_ORIGIN);
      const { door } = PLAN_ROOMS.find(room => room.id === 'office');
      const across = x => [door.x - origin.x + x, FLOOR_Y, door.z - origin.z];
      const path = [across(1.7), across(-1.7)];
      const encounter = run(undefined, [{kind:'walk', path, duration:2, trailLength:3.4, ramp:.2}],
        .12, .02, [across(-1.6), away, away, across(.3)], p => p, path[0], true);
      assert.ok(encounter.speed > 0 && encounter.speed < 1, 'anticipate an oncoming walker before the jamb');
    }
  }
}
openSkin('orange');
const step = (x, z) => [x, FLOOR_Y, z],
  scale = 0.330194;
const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
// Closing the trail changes the toolbar height. At the kitchen island the
// saved home projection shifted by only 1 cm, but home itself was on the floor.
for (const landing of [[.19, .97, .78], [-.65, .89, -1.5], step(.5, .3)]) {
  resetCatActor();
  const world = { width: 361, height: 452, catScale: scale, radius: .22, objects: [],
    home: step(-.87, 1.25), homeAnchor: step(-.37, .98) };
  const props = { active: true, playback: idle, initialPosition: landing, trailAnchor: landing };
  render({ ...props, world });
  drawCat(1 / 60);
  for (const height of [450, 452, 450]) {
    render({ ...props, world: { ...world, height, homeAnchor: step(height === 450 ? -.38 : -.37, .98) } });
    for (let frame = 0; frame < 60; frame++) drawCat(1 / 60);
    assert.deepEqual([...actorState().position], landing, 'Layout changes must retain the supported finish');
  }
  const moved = step(-.1, .1);
  render({ active: true, playback: idle, world: { ...world, homeAnchor: moved, home: moved } });
  drawCat(1 / 30);
  assert.deepEqual([...actorState().position], moved, 'Manual placement can take over from a completed trail');
}
console.log('Verified elevated and floor finishes through viewport changes and subsequent manual placement.');
// Exercise the real render callback in non-origin apartment coordinates.
// In the narrow case the person leaves only after the nominal arrival.
// In the final case the person walks in too late for a local bend.
for (const mode of ['clear', 'block', 'reroute']) {
  resetCatActor();
  const world = { width: 390, height: 420, catScale: scale, radius: 0.22, home: step(0, -1.7), objects: [] };
  const offset = [8, 0, 5];
  const middle = step(8, 5);
  const far = step(3, 10);
  const trafficLanes = { value: [middle, far, far] };
  const household = householdFloor([]);
  if (mode === 'block') household.dog.fill(1);
  const props = { active: true, world, apartmentOffset: offset, trafficLanes, readFloor: () => household };
  render({ ...props, playback: idle });
  drawCat(1 / 30);
  const path = catPacedPath([world.home, step(0, 1.7)], scale);
  let done = 0,
    bend = 0,
    held = 0,
    minimum = 20,
    maxStep = 0;
  const travel = {
    path,
    ...catWalkTiming(path, scale, 'trot'),
    gait: 'trot',
    distance: 3.4,
    jump: false,
    awaitCompletion: true,
  };
  const positionValue = { value: world.home };
  render({ ...props, positionValue, playback: walking, activityKey: 'walk', travel, onRoomStepComplete: () => done++ });
  let previous;
  for (let j = 0; j < 600 && !done; j++) {
    if (mode === 'block' && j === 135) {
      assert.equal(done, 0);
      trafficLanes.value = [far, far, far];
    }
    if (mode === 'reroute' && j < 50) trafficLanes.value = [far, far, far];
    if (mode === 'reroute' && j === 50) trafficLanes.value = [step(8, 5.3), far, far];
    drawCat(1 / 30);
    const p = positionValue.value;
    minimum = Math.min(minimum, gap(p, trafficLanes.value[0]));
    if (actorState().passage?.bend) bend++;
    if (actorState().passage?.speed === 0) held++;
    if (previous) maxStep = Math.max(maxStep, gap(p, previous));
    previous = p;
  }

  assert.equal(done, 1, mode + ' must finish at the requested destination');
  assert.ok(gap(actorState().position, path.at(-1)) < 0.001);
  assert.ok(minimum > 0.65 && maxStep < 0.065, mode + ' crossed an occupant or jumped');
  if (mode === 'clear') assert.ok(bend > 0 && !held);
  if (mode === 'block') assert.ok(held > 20 && !bend);
  if (mode === 'reroute') assert.ok(held && actorState().routePath.length > path.length);
  console.log(mode, 'minimum separation', minimum.toFixed(3), 'm, maximum frame displacement', maxStep.toFixed(3), 'm');
}

// Use an ordinary table command, including the shared final stride and push.
const game = createGameLoader();
const { playRoom, playOptions } = game('@/scripts/native/apartment-play/room');
const { buildRoomActivity } = game('@/utils/room-activities');
const { prepareNativeStep, catScreenPoint } = game('@/utils/native-room-world');
const { catMotionSample } = load('@/utils/native-cat-locomotion');
const { catReservedLanding, catRunPassage } = load('@/utils/native-cat-traffic');
const { seatTaken } = load('@/utils/household-traffic');
const room = playOptions(playRoom('pranks')), world = room.nativeWorld;
const plan = buildRoomActivity(room, 0, 'sofaSit', 'play-table');
const entry = prepareNativeStep(plan, plan.steps[0], catScreenPoint(world.home, world), world, FLOOR_Y);
const travel = { ...entry.native, awaitCompletion: true };
const [run, hop] = travel.legs;
assert.ok(hop.runningPush && !travel.jump);
const offset = [8, 0, 5], far = step(3, 10);
const scene = p => step(p[0] + offset[0], p[2] + offset[2]);
const push = run.duration - hop.runningPush;
const seat = { sit: {}, support: scene(hop.path[1]) };
assert.ok(seatTaken(seat, far, far, scene(catReservedLanding(travel))));
assert.equal(catReservedLanding({ ...travel, blocked: true }), undefined);
assert.equal(catReservedLanding({ ...travel, legs: [run] }), undefined);
// A preceding leg shifts the push boundary. In the last frame before it
// there is still time to wait, but once committed the clock is immutable.
const legs = [{ ...run, duration: 1 }, run, hop];
const occupied = [far, scene(hop.path[1]), far];
const paceAt = t => catRunPassage(undefined, legs, t, 1 / 30, occupied, scene);
assert.equal(paceAt(1 + push - .005).speed, 0);
assert.equal(paceAt(1 + push + .005), undefined);
assert.equal(paceAt(1 + run.duration + .005), undefined);
for (const fps of [30, 60, 120]) {
  resetCatActor();
  const trafficLanes = { value: [far, far, far] };
  const positionValue = { value: scene(world.home) };
  const floor = householdFloor([]);
  const props = { active: true, world, positionValue, apartmentOffset: offset, trafficLanes, readFloor: () => floor };
  render({ ...props, playback: idle });
  drawCat(0);
  let done = 0, held = 0, minimum = Infinity, committed = 0;
  render({ ...props, playback: walking, travel, activityKey: 'run', onRoomStepComplete: () => done++ });
  const obstacle = scene(fps === 30 ? run.path[Math.floor(run.path.length * .65)] :
    fps === 60 ? hop.path[0] : hop.path[1]);
  for (let frame = 0; frame < 8 * fps && !done; frame++) {
    const before = actorState().elapsed;
    const blocked = frame < 4 * fps && (fps === 30 || before > .45);
    if (blocked) trafficLanes.value[fps === 30 ? 0 : 1] = obstacle;
    else if (before >= push) trafficLanes.value = [scene(hop.path[0]), scene(hop.path[1]), far];
    else trafficLanes.value = [far, far, far];
    drawCat(1 / fps);
    const state = actorState();
    if (blocked) {
      minimum = Math.min(minimum, gap(positionValue.value, obstacle));
      if (state.passage?.speed === 0) held++;
      assert.ok(minimum > .65, fps + ' FPS crossed a resident, gap ' + minimum);
      assert.ok(state.elapsed < push, 'push began with an occupied route');
    }
    if (before >= push) {
      committed++;
      assert.ok(Math.abs(state.elapsed - before - 1 / fps) < 1e-8, 'traffic changed the push or flight clock');
    }
    assert.ok(gap(state.position, catMotionSample(state.routeLegs, state.elapsed).position) < 1e-6,
      'traffic steered the solved route');
  }
  assert.ok(held > fps / 2, 'wait for clearance on the floor');
  assert.ok(committed > fps / 2, 'resume when clear and finish the leap');
  assert.equal(done, 1);
  assert.ok(gap(actorState().position, hop.path[1]) < .001);
  console.log(fps + ' FPS linked approach, minimum separation', minimum.toFixed(3), 'm, held', held, 'frames');
}
