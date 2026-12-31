/** First-step balance: muscle force, ground reaction and the posed GLBs.
 * node scripts/check-household-balance.mjs [--trace] */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const balance = load('@/utils/household-balance');
const { simulateFirstStep, firstStepShift, hipForce, FIRST_STEPS } = balance;
const { beginScene, advanceScene } = load('@/utils/household-motion');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const { unit } = load('@/constants/household-gaits.json');
const require = createRequire(import.meta.url);
const trace = process.argv.includes('--trace');
const floor = (x, z) => [x, FLOOR_Y, z];
const waiting = (x) => ({ path: [floor(x, 0)], facing: 0, activity: 'wait' });

// Muscle curve: isometric, shortening, lengthening, passive.
assert.ok(Math.abs(hipForce(1000, 1, 0, 0) - 1000) < 1e-9);
assert.ok(hipForce(1000, 1, 0, -0.2) < 700 && hipForce(1000, 1, 0, 0.2) > 1000);
assert.equal(hipForce(1000, 1, 0, -2), 0);
assert.equal(hipForce(1000, 0, 0, 0), 0);
assert.throws(() => simulateFirstStep('alex', { mass: 0 }), /positive mass/);

const peak = (id, conditions) => Math.max(...simulateFirstStep(id, conditions).shift);
const lowest = (list) => Math.min(...list);
for (const id of ['alex', 'mia']) {
  const normal = simulateFirstStep(id);
  // The pressure first moves to the free foot, the body to the other one.
  assert.ok(lowest(normal.pressure.slice(0, 7)) < -0.04, id + ' missing anticipatory push');
  assert.ok(normal.shift.slice(1, 12).every((y) => y > 0), id + ' shifted towards the free foot');
  assert.ok(normal.load.every((n) => n >= 0 && n <= 1), id + ' impossible foot load');
  assert.ok(normal.release > 0.12 && normal.release < 0.19, id + ' release ' + normal.release);
  assert.ok(normal.load.slice(12, 24).every(n => n === 0), id + " airborne foot carrying load");
  // Causality: no strength, no shift. Less strength or more mass, less shift.
  assert.ok(Math.max(...simulateFirstStep(id, { strength: 0 }).push) < 1);
  const shifts = [0, 0.2, 0.5, 0.75, 1].map((strength) => peak(id, { strength }));
  assert.ok(shifts.every((y, i) => !i || y > shifts[i - 1]), id + ' force does not order the shift ' + shifts);
  assert.ok(shifts[0] < 1e-9 && peak(id, { mass: 110 }) < 0.8 * shifts[4]);
  assert.ok(simulateFirstStep(id, { strength: 0.5 }).release > normal.release + 0.03, id + ' weak hip unloads as fast');
}

// Run the serialized worklets without module globals, as Filament does.
function natives(file, names) {
  const { code } = transformFileSync('utils/' + file + '.ts', { caller: { name: 'metro', platform: 'ios' } });
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    global: { Error },
    require: (id) => (id.startsWith('@/') ? load(id) : require(id)),
  });
  return names.map((name) => {
    const fn = exports[name];
    for (const [key, value] of Object.entries(fn.__closure ?? {})) assert.notEqual(value, undefined, name + '.' + key);
    return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: fn.__closure });
  });
}
const [nativeShift] = natives('household-balance', ['firstStepShift']);
const [nativeSway] = natives('household-steps', ['firstStepSway']);
const { firstStepSway } = load('@/utils/household-steps');
for (const t of [0, 0.01, 0.15, 0.333, 0.9, 5]) assert.equal(nativeShift('mia', t), firstStepShift('mia', t));

enableActorCrossfade();
// The GLB test player has one active skeleton. Finish both feet and
// every sampling rate on a resident before opening the next file.
let current;

/** Play the actual scene and pose. `support` is the first standing foot. */
function play(id, cm, hz, { sway = true, stopAt = Infinity, carrying = false } = {}) {
  const { transforms, animator, rootEntity, rig } = current;
  const identity = transforms.createIdentityMatrix();
  const trip = { activity: 'look', facing: 0, path: [floor(0, 0), floor(0, cm / 100)],
    carrying, errand: carrying ? { item: 'Mug' } : undefined };
  const scene = { trips: { alex: waiting(-8), mia: waiting(8), maple: waiting(12), [id]: trip } };
  const support = id === 'alex' ? 0 : 1;
  const side = support ? 1 : -1;
  let state = beginScene(scene);
  state.actors[id].heading = 0;
  const frames = [];
  let planted;
  let slip = 0;
  for (let i = 1; i <= hz * (3 + cm / 50); i++) {
    // A cat in the way stops the walk after the chosen moment.
    const held = i / hz > stopAt && i / hz < stopAt + 0.9;
    const z = state.actors[id].position[2];
    state = advanceScene(scene, state, 1 / hz, held ? floor(0, z + 0.4) : floor(20, 20));
    const actor = state.actors[id];
    animator.applyAnimation(0, actor.sample);
    if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
    const shown = sway ? actor : { ...actor, walk: actor.walk && { ...actor.walk, distance: 0 } };
    if (sway) assert.equal(nativeSway(actor, id), firstStepSway(actor, id));
    if (actor.feet) plantHouseholdFeet(transforms, identity, rig, actor.feet, shown);
    transforms.setTransform(rootEntity, identity.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
    const ankles = rig.legs.map(({ shoe }) => Array.from(transforms.getWorldTransform(shoe).data.slice(12, 15)));
    const x = transforms.getTransform(rig.body).translation[0] * unit * side;
    const cycle = actor.walk ? actor.walk.distance / actor.walk.marks[1].d : 1;
    // The supporting heel starts to roll at 0.276 of the first step.
    if (actor.walk && cycle < 0.27 && !actor.walk.settle) {
      planted ??= ankles[support];
      slip = Math.max(slip, Math.hypot(ankles[support][0] - planted[0], ankles[support][2] - planted[2]));
    }
    frames.push({ t: i / hz, x, cycle, lift: actor.feet?.[1 - support].lift ?? 0, z: actor.position[2] });
    if (actor.ready && !held && i / hz > stopAt + 1) break;
    if (actor.ready && stopAt === Infinity && actor.fade >= 1) break;
  }
  return { frames, slip };
}
const at = (frames, t) => {
  const i = Math.max(1, frames.findIndex((f) => f.t >= t - 1e-9));
  const a = frames[i - 1], b = frames[i];
  return a.x + ((b.x - a.x) * (t - a.t)) / (b.t - a.t);
};

for (const id of ['alex', 'mia']) {
  const model = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  current = { ...model, rig: householdLegs(model.asset, model.transforms, id === 'alex' ? '' : '.001') };
  assert.ok(Math.abs(current.rig.standing - (id === 'alex' ? 275 : 245)) < 0.001);
  const runs = Object.fromEntries([30, 60, 120].map((hz) => [hz, play(id, 370, hz)]));
  for (const hz of [30, 60, 120]) {
    const { frames, slip } = runs[hz];
    const rise = frames.find((f) => f.lift > 0.5);
    const top = Math.max(...frames.filter((f) => f.t < 0.35).map((f) => f.x));
    assert.ok(at(frames, 0.1) > 0.002 && rise.t > 0.13, id + ' foot rose before the weight moved');
    assert.ok(top > 0.006 && top < 0.02, id + ' first shift ' + top);
    assert.ok(slip < 0.0005, id + ' support slid ' + slip);
    // The same instant shows the same pose at every frame rate.
    for (const t of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6])
      assert.ok(Math.abs(at(frames, t) - at(runs[120].frames, t)) < 0.0012, `${id} ${hz} Hz differs at ${t}`);
    // No jolt while the clip takes over.
    const speeds = frames.slice(1).map((f, i) => (f.x - frames[i].x) * hz);
    assert.ok(Math.max(...speeds.map(Math.abs)) < 0.32, id + ' pelvis jolt ' + Math.max(...speeds.map(Math.abs)));
    assert.ok(Math.abs(frames.at(-1).z - 3.7) < 1e-5, id + ' missed the destination');
    const carry = play(id, 370, hz, { carrying: true });
    assert.ok(carry.slip < 0.0005 && at(carry.frames, 0.1) > 0.002, id + ' unstable carrying start');
    assert.ok(carry.frames.find(f => f.lift > 0.5).t >= rise.t, id + ' lifted too soon carrying a mug');
    assert.ok(Math.abs(carry.frames.at(-1).z - 3.7) < 1e-5, id + ' missed the destination with a mug');
  }
  const plain = play(id, 370, 60, { sway: false }).frames;
  if (trace) for (let i = 0; i < 60; i += 2) {
    const a = plain[i], b = runs[60].frames[i];
    console.log(id, b.t.toFixed(3), b.cycle.toFixed(2), 'clip', (a.x * 1000).toFixed(1), 'model', (b.x * 1000).toFixed(1), 'lift', b.lift.toFixed(1));
  }
  // Force, not a curve: weaken the simulated hips and play the same walk.
  const table = FIRST_STEPS[id];
  const healthy = runs[60].frames;
  const weak = simulateFirstStep(id, { strength: 0.4 });
  FIRST_STEPS[id] = weak;
  const tired = play(id, 370, 60);
  FIRST_STEPS[id] = table;
  const top = (frames) => Math.max(...frames.filter((f) => f.t < 0.35).map((f) => f.x));
  const lifted = (frames) => frames.find((f) => f.lift > 0.5).t;
  assert.ok(top(tired.frames) < 0.7 * top(healthy), id + ' weak hips shift as far');
  assert.ok(lifted(tired.frames) > lifted(healthy) + 0.03, id + ' weak hips lift as soon');
  assert.ok(at(tired.frames, 0.42) < at(healthy, 0.42) - 0.003, id + ' weak hips catch as well');
  assert.ok(tired.slip < 0.0005);
  // Interrupted just after the start, and several short walks.
  for (const stopAt of [0.12, 0.25, 0.4]) {
    const { frames } = play(id, 370, 60, { stopAt });
    const jump = Math.max(...frames.slice(1).map((f, i) => Math.abs(f.x - frames[i].x)));
    assert.ok(jump < 0.0065, `${id} pelvis jumped ${jump} when stopped at ${stopAt}`);
  }
  for (const cm of [40, 48, 95, 142]) {
    const { frames, slip } = play(id, cm, 60);
    assert.ok(slip < 0.0005 && Math.abs(frames.at(-1).z - cm / 100) < 1e-5, id + ' short walk ' + cm);
  }
  console.log(id, 'peak push', Math.max(...table.push).toFixed(0), 'N, release', table.release.toFixed(3),
    's, first shift', (1000 * top(healthy)).toFixed(1), 'mm, at 40% strength', (1000 * top(tired.frames)).toFixed(1), 'mm');
}
console.log('First-step forces, 30/60/120 FPS, worklets, stops and foot contact passed.');
