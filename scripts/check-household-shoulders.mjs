/** Clavicle and scapula mechanics, then the arm solver on both exported GLBs.
 * --before <file> compares with an earlier native-household-arms.ts.
 * --dump <file> writes node matrices for a render. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync, transformSync } from '@babel/core';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const require = createRequire(import.meta.url);
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const caller = { name: 'metro', platform: 'ios' };
// Run the serialized worklets, so a helper missing on the UI thread fails here.
function serialized(code) {
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    global: { Error },
    require: (id) => (id.startsWith('@/') ? load(id) : require(id)),
  });
  const revive = (fn) => {
    const closure = {};
    for (const [name, value] of Object.entries(fn.__closure ?? {})) {
      assert.notEqual(value, undefined, name);
      closure[name] = value?.__initData ? revive(value) : value;
    }
    return vm.runInNewContext('(' + fn.__initData.code + ')', { global: { Error } }).bind({ __closure: closure });
  };
  for (const [key, fn] of Object.entries(exports)) if (fn?.__initData) exports[key] = revive(fn);
  return exports;
}
const compiled = (file) => serialized(transformFileSync(file, { caller }).code);
const S = compiled('utils/household-shoulders.ts');
const arms = compiled('utils/native-household-arms.ts');
const old = option('--before')
  ? serialized(
      transformSync(fs.readFileSync(option('--before'), 'utf8'), { caller, filename: 'utils/native-household-arms.ts' })
        .code
    )
  : undefined;
const { householdLegs } = load('@/utils/native-household-legs');
const { beginScene, advanceScene } = load('@/utils/household-motion');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const clips = load('@/constants/household-clips.json');
const { unit } = load('@/constants/household-gaits.json');
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const zero = [0, 0, 0, 0, 0, 0];

// Mechanics.
const rest = S.balanceGirdle(zero, zero);
assert.ok([...rest.angles, ...rest.muscles, ...rest.ligaments].every((v) => v === 0));
assert.deepEqual(
  [...S.girdleCommand(0, -1, 0)].map((v) => v + 0),
  zero
);
const pull = (state, name) => state.muscles[S.GIRDLE_MUSCLES.indexOf(name)];
const band = (state, name) => state.ligaments[S.GIRDLE_LIGAMENTS.indexOf(name)];
const solve = (out, up, forward, side = 1) =>
  S.shoulderGirdle([side * out * 192, up * 192, forward * 192], side, 192, 46, false);
const front = solve(0.1, 0, 0.95),
  high = solve(0.1, 0.95, 0.15);
assert.ok(pull(front, 'serratus anterior inferior') > pull(front, 'rhomboid major'));
assert.ok(pull(high, 'trapezius superior') > 20 && pull(high, 'trapezius inferior') > 20);
const back = S.balanceGirdle([-0.2, 0, 0, 0, 0, 0], zero);
assert.ok(pull(back, 'rhomboid major') > 5 && pull(back, 'serratus anterior inferior') === 0);
assert.ok(band(high, 'conoid') > 0 && high.angles[2] > 0.2, 'the conoid rolls the clavicle');
assert.ok(front.offset[2] > 8 && high.offset[1] > 8 && high.angles[0] < 0);
let worst = 0;
for (let out = -0.6; out <= 1; out += 0.2)
  for (let up = -1; up <= 1; up += 0.2)
    for (let forward = -0.6; forward <= 1; forward += 0.2) {
      const a = solve(out, up, forward),
        b = solve(out, up, forward, -1);
      worst = Math.max(worst, a.residual);
      assert.ok([...a.angles, ...a.offset].every(Number.isFinite));
      a.muscles.concat(a.ligaments).forEach((v) => assert.ok(v >= 0));
      near(a.offset[0], -b.offset[0], 1e-9, 'mirror');
      near(a.offset[2], b.offset[2], 1e-9, 'mirror');
      // The shelf clip with the former slide already reached 18.1 units.
      assert.ok(Math.hypot(...a.offset) < 18.1, 'travel ' + a.offset);
      // One centimetre of wrist travel may not make the pivot jump.
      const step = solve(out, up + 3 / 192, forward);
      assert.ok(dist(a.offset, step.offset) < 1.6, `jump ${dist(a.offset, step.offset)} at ${[out, up, forward]}`);
    }
console.log('largest unbalanced moment (Nm)', worst.toFixed(3));
assert.ok(worst < 1.5);

// Expose the numerical tables only in the test. Reconstruct the tendon
// lengths independently from the returned pose and fibre lengths.
const params = serialized(
  transformSync(
    fs.readFileSync('utils/household-shoulders.ts', 'utf8') +
      '\nexport { FIBRES, TENDONS, pulls, bands, LOWEST, HIGHEST };',
    { caller, filename: 'utils/household-shoulders.ts' }
  ).code
);
const { tendonTension } = load('@/utils/household-muscle');
const { stepGirdle } = load('@/utils/household-shoulders');
const native = compiled('utils/native-household-girdle.ts');

const nap = { kind: 'sleep', nap: 5, duration: 21, person: 'alex' };
const quilt = { quilt: 1, leftWeight: 0.8, weight: 0 };
assert.equal(native.shoulderSupport(nap, 6, false), false);
assert.equal(native.shoulderSupport(nap, 7.5, false), true);
assert.equal(native.shoulderSupport(nap, 14.2, false), true);
assert.equal(native.shoulderSupport(nap, 14.4, false), false);
assert.deepEqual([...native.shoulderSupport(nap, 7.5, false, quilt)], [false, true]);
assert.deepEqual([...native.shoulderSupport(nap, 7.5, false, { ...quilt, leftWeight: 0, weight: 1 })], [true, false]);

function checkState(s) {
  assert.equal(s.activation.length, 11);
  assert.equal(s.ligaments.length, 9);
  s.angles.forEach((v, j) => assert.ok(v >= params.LOWEST[j] && v <= params.HIGHEST[j]));
  s.activation.forEach((level, i) => {
    assert.ok(level >= 0 && s.fatigue[i] >= 0 && level + s.fatigue[i] <= 1 + 1e-8);
    const muscle = params.pulls[i];
    const shortening = s.angles.reduce((sum, q, j) => sum + q * muscle[1 + j], 0);
    const strain = ((1 - s.fibre[i]) * params.FIBRES[i] - shortening) / params.TENDONS[i];
    near(s.muscles[i], muscle[0] * Math.min(1.8, tendonTension(strain)), 1e-5, 'tendon ' + i);
  });
  s.ligaments.forEach((force, i) => {
    const b = params.bands[i];
    const length = s.angles.reduce((sum, q, j) => sum + q * b[3 + j], -b[1]);
    near(force, Math.max(0, Math.min(b[2], length * b[0])), 1e-6, 'band ' + i);
  });
}
const down = [0, -192, 0],
  horizontal = [0, 0, 180];
const initial = S.stepGirdle(undefined, down, 1, 192, 46, false, 0, 0, false);
const sample = (s, wrist, dt, kg = 0, supported = false) => stepGirdle(s, wrist, 1, 192, 46, false, dt, kg, supported);
for (const kg of [0, 1.25, 5, 15, 30]) {
  const start = S.stepGirdle(undefined, horizontal, 1, 192, 46, false, 0, kg, false);
  checkState(start);
  assert.equal(start.overload, Math.max(0, kg - 2));
  assert.ok(dist(sample(start, horizontal, 1 / 120, kg).offset, start.offset) * unit < 0.001);
}
const raises = [];
for (const hz of [30, 60, 120]) {
  let a = initial,
    b = initial,
    lift = initial;
  for (let i = 1; i <= hz / 2; i++) {
    a = sample(a, horizontal, 1 / hz);
    b = sample(b, horizontal, 1 / hz + 0.000001);
    checkState(a);
    assert.ok(dist(a.offset, b.offset) * unit < 0.0002, 'clock jitter');
    const t = (i * 2) / hz,
      angle = t * t * (3 - 2 * t) * 2.95;
    lift = sample(lift, [0, -192 * Math.cos(angle), 192 * Math.sin(angle)], 1 / hz);
    checkState(lift);
  }
  assert.ok(lift.angles[3] > 0.7 && lift.offset[2] < 0, 'delayed overhead rotation');
  raises.push(lift);
}
for (const state of raises) assert.ok(dist(state.offset, raises[2].offset) * unit < 0.001);
let empty = initial,
  loaded = initial;
for (let i = 0; i < 60 * 45; i++) {
  loaded = sample(loaded, horizontal, 1 / 60, 1.25);
  empty = sample(empty, horizontal, 1 / 60);
  if (i % 30 === 0) checkState(loaded);
}
assert.ok(Math.max(...loaded.fatigue) > Math.max(...empty.fatigue) + 0.01, 'independent load');
const fresh = sample(undefined, horizontal, 0, 1.25);
assert.ok(dist(loaded.offset, fresh.offset) * unit > 0.001, 'no visible yielding');
const saved = JSON.stringify(loaded);
assert.equal(JSON.stringify(sample(loaded, down, 0)), saved);
let relaxed = loaded;
for (let i = 0; i < 60; i++) {
  const next = sample(relaxed, down, 1 / 60, 0, true);
  checkState(next);
  assert.ok(next.activation.every((value, j) => value <= relaxed.activation[j] + 1e-9));
  relaxed = next;
}
assert.ok(Math.hypot(...relaxed.offset) * unit < 0.0001);
const slept = sample(loaded, down, 60, 0, true);
checkState(slept);
assert.ok(Math.max(...slept.fatigue) < Math.max(...loaded.fatigue) * 0.5);
assert.ok(Math.hypot(...slept.offset) < 0.001 && Math.max(...slept.activation) < 1e-6);
assert.equal(JSON.stringify(loaded), saved);
console.log(
  '45 s hold, max fatigued fraction',
  Math.max(...loaded.fatigue).toFixed(3),
  'recovered to',
  Math.max(...slept.fatigue).toFixed(3)
);

const floor = (x, z) => [x, FLOOR_Y, z];
const wait = (x) => ({ activity: 'wait', path: [floor(x, 0)], facing: 0 });
const poses = {};
for (const id of ['alex', 'mia']) {
  const small = id === 'mia',
    suffix = small ? '.001' : '';
  const { asset, animator, transforms: m } = openAnimatedModel(`assets/3d/household/cafe/${id}.glb`);
  const I = m.createIdentityMatrix();
  const legs = householdLegs(asset, m, suffix);
  const rig = arms.householdArms(asset, m, suffix);
  const actor = beginScene({ trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: wait(0) } }).actors[id];
  const world = (e) => m.getWorldTransform(e).translation;
  const nodes = ['Chest', 'Head', 'Sleeve1', 'Sleeve-1', 'Forearm1', 'Forearm-1', 'Cup', 'Palm-1', 'Body'];
  const read = () =>
    Object.fromEntries(nodes.map((n) => [n, [...m.getTransform(asset.getFirstEntityByName(n + suffix)).data]]));
  const origin = floor(0, 0);
  const pose = (lib, clip, targets) => {
    animator.applyAnimation(0, (clips[clip][0] + 90) / 60);
    const start = rig.arms.map((arm) => m.getTransform(arm.shoulder).translation);
    if (targets) lib.reachHouseholdProps(m, I, rig, legs, targets, origin, 0);
    const local = rig.arms.map((arm) => m.getTransform(arm.shoulder).translation);
    // The scene root is not placed here, so return to room coordinates by hand.
    const room = (e) => world(e).map((v, k) => v + (k === 1 ? origin[1] : 0));
    return {
      start,
      local,
      head: room(rig.head),
      feet: legs.legs.map((leg) => room(leg.shoe)),
      hands: rig.arms.map((arm) => room(arm.palm)),
      elbows: rig.arms.map((arm) => room(arm.elbow)),
      pitch: Math.atan2(m.getTransform(rig.chest).data[6], m.getTransform(rig.chest).data[5]),
      nodes: read(),
    };
  };
  const chest = 275 * unit * (small ? 0.89 : 1) + FLOOR_Y,
    top = rig.arms[0].rest[1] * unit;
  const span = (rig.arms[0].a + rig.arms[0].b) * unit;
  const x = Math.abs(rig.arms[0].rest[0]) * unit;
  // Load only the right arm. Compare the joint endpoints and actual
  // world-space grip under fatigue, then clear the skeleton for reduced motion.
  const goal = [x, chest + top, 0.92 * span];
  const target = { left: goal, right: goal, leftWeight: 0, weight: 1, squat: 0 };
  const attached = () => {
    const { clavicle, blade, link } = rig.arms[1].bones;
    near(dist(world(clavicle), world(blade)), Math.hypot(...link) * unit, 1e-6, 'clavicle length');
  };
  const hang = (previous) => {
    animator.applyAnimation(0, 1.5);
    const frame = native.shoulderFrame(previous, 1 / 60, [0, 1.25], false);
    arms.reachHouseholdProps(m, I, rig, legs, target, origin, 0, undefined, frame);
    arms.finishShoulders(m, I, rig, frame);
    const palm = world(rig.arms[1].palm).map((v, j) => v + origin[j]);
    assert.ok(dist(palm, goal) < 0.001, id + ' changing grip under load');
    attached();
    return frame.next;
  };
  const early = hang(undefined);
  const oldOffset = early[1].offset.slice();
  let current = early;
  for (let i = 0; i < 45 * 30; i++) {
    current = [
      current[0],
      stepGirdle(current[1], [0, 0, (span * 0.92) / unit], 1, span / unit, x / unit, small, 1 / 30, 1.25, false),
    ];
  }
  current = hang(current);
  assert.ok(dist(oldOffset, current[1].offset) * unit > 0.001);
  assert.ok(Math.max(...current[0].fatigue) < 0.001);
  const { MUSCLES } = load('@/utils/household-anatomy');
  const pool = { fatigue: MUSCLES.map(() => 0), activation: MUSCLES.map(() => 0), armFatigue: 0 };
  native.shareShoulderFatigue({ muscles: pool }, current);
  const shared = MUSCLES.findIndex((m) => m.id === 'serratus anterior inferior.1');
  near(pool.fatigue[shared], current[1].fatigue[1], 1e-9, 'shared motor pool');
  assert.ok(pool.armFatigue > 0.05);
  arms.finishShoulders(m, I, rig);
  for (const arm of rig.arms) {
    const { clavicle, blade, sternum, link } = arm.bones;
    assert.deepEqual([...m.getTransform(clavicle).translation], [...sternum]);
    assert.deepEqual([...m.getTransform(blade).translation], [...link]);
    near(m.getTransform(blade).data[0], 1, 1e-9, 'released blade');
  }
  // Ease onto the shelf, hold for a second, then let go. The last
  // fraction of IK influence must not keep commanding a fully raised arm.
  let reaching;
  const shelf = (side) => [side * x, chest + top + 0.4 * span, 0.8 * span];
  for (let i = 0; i <= 120; i++) {
    const u = Math.min(1, i / 30, (120 - i) / 30);
    const weight = u * u * (3 - 2 * u);
    animator.applyAnimation(0, (clips.look[0] + 90) / 60);
    const frame = native.shoulderFrame(reaching, 1 / 60, [0, 0], false);
    arms.reachHouseholdProps(
      m,
      I,
      rig,
      legs,
      { left: shelf(-1), right: shelf(1), leftWeight: weight, weight, squat: 0, shelf: true },
      origin,
      0,
      undefined,
      frame
    );
    arms.finishShoulders(m, I, rig, frame);
    for (const [k, arm] of rig.arms.entries()) {
      const sleeve = m.getTransform(arm.shoulder).translation.map((v, j) => v - arm.rest[j]);
      const state = frame.next[k];
      const gap = dist(state.offset, sleeve) * unit;
      if (i >= 119) {
        assert.ok(gap < 0.007, id + ' sleeve and shoulder separate at release: ' + gap);
        const change = Math.max(...state.activation.map((a, j) => Math.abs(a - reaching[k].activation[j])));
        assert.ok(change < 0.04, id + ' activation spike at release: ' + change);
      }
      if (i === 60) {
        const palm = world(arm.palm).map((v, j) => v + origin[j]);
        assert.ok(dist(palm, shelf(arm.side)) < 0.001, id + ' shelf grip');
      }
    }
    reaching = frame.next;
  }
  const cases = {
    counter: [0, -0.5, 0.6],
    forward: [0, -0.1, 0.92],
    shelf: [0, 0.4, 0.8],
    high: [0, 0.8, 0.45],
    across: [-0.4, -0.2, 0.6],
  };
  for (const [name, [out, up, forward]] of Object.entries(cases)) {
    const at = (side) => [side * (x + out * span), chest + top + up * span, forward * span];
    const targets = { left: at(-1), right: at(1), leftWeight: 1, weight: 1, squat: 0 };
    const idle = pose(arms, 'look'),
      after = pose(arms, 'look', targets);
    const before = old && pose(old, 'look', targets);
    const error = Math.max(dist(after.hands[0], targets.left), dist(after.hands[1], targets.right));
    assert.ok(error < 0.005, `${id} ${name} grip ${error}`);
    after.feet.forEach((foot, i) => near(dist(foot, idle.feet[i]), 0, 1e-9, id + ' foot'));
    const move = (p) => p.local.map((v, i) => v.map((n, k) => (n - p.start[i][k]) * unit * 1000));
    const show = (p) => ({
      'pivot mm (out, up, forward)': [move(p)[1][0], move(p)[1][1], move(p)[1][2]].map(Math.round).join(', '),
      'chest pitch deg': +(((p.pitch - idle.pitch) * 180) / Math.PI).toFixed(1),
      'grip error mm': +(1000 * Math.max(dist(p.hands[0], targets.left), dist(p.hands[1], targets.right))).toFixed(3),
    });
    if (before) {
      console.log(
        id,
        name,
        'before',
        show(before),
        'after',
        show(after),
        'elbow, head shift mm',
        Math.round(1000 * dist(before.elbows[1], after.elbows[1])),
        Math.round(1000 * dist(before.head, after.head))
      );
    } else console.log(id, name, show(after));
    poses[`${id} ${name}`] = { before: before?.nodes, after: after.nodes };
    // Above this the sleeve cap parts from the rigid jacket shoulder.
    after.local.forEach((p, i) => assert.ok(p[1] - rig.arms[i].rest[1] < 9.8, `${id} ${name} sleeve lift`));
    // Easing the hand in and out must not step the pivot at 60 Hz.
    let last;
    for (let i = 0; i <= 30; i++) {
      const w = i / 30,
        eased = w * w * (3 - 2 * w);
      const p = pose(arms, 'look', { ...targets, leftWeight: eased, weight: eased });
      if (!i) assert.deepEqual(p.local, p.start);
      if (last) assert.ok(dist(p.local[1], last) < 1.6, `${id} ${name} pivot step`);
      last = p.local[1];
    }
    // A planted palm keeps the authored pivot.
    const braced = pose(arms, 'look', { ...targets, bracing: true });
    assert.deepEqual(braced.local, braced.start);
  }
  // Compare the same gesture with the UI thread running at three rates.
  // A filter must not attenuate its own state a second time on each tick.
  const doc = fs.readFileSync(`assets/3d/household/cafe/${id}.glb`);
  const gltf = JSON.parse(doc.subarray(20, 20 + doc.readUInt32LE(12)));
  asset.getMorphTargetCountAt = (e) => gltf.meshes[gltf.nodes[e.i].mesh].primitives[0].targets?.length ?? 0;
  const cloth = compiled('utils/native-household-cloth.ts');
  const garment = cloth.householdGarment(
    asset,
    suffix,
    small ? 'Pullover surface' : 'Blazer surface',
    small ? 0.094 : 0.068,
    m
  );
  const active = small ? 0 : 1;
  const sleeve = garment.bends.find((b) => b.upper?.i === rig.arms[active].shoulder.i);
  for (const clip of ['wave', 'stretch']) {
    const snapshots = [],
      baseline = [];
    let drift = 0,
      wristError = 0;
    for (const hz of [30, 60, 120]) {
      let history,
        folds = [],
        prior,
        topLag,
        topNormal,
        topLean,
        firstWave,
        topX,
        maxStep = 0;
      const ticks = ((clips[clip][1] - clips[clip][0]) * hz) / 60;
      for (let tick = 0; tick <= ticks; tick++) {
        const time = clips[clip][0] / 60 + tick / hz;
        animator.applyAnimation(0, time);
        const frame = native.shoulderFrame(history, 1 / hz, [0, 0], false);
        arms.carryFreeShoulders(m, rig, { ...actor, clip, previousClip: clip, fade: 1, sample: time }, frame);
        arms.finishShoulders(m, I, rig, frame);
        history = frame.next;
        folds = cloth.garmentJointWeights(m, I, sleeve, folds, 1 / hz, garment.release);
        for (const arm of rig.arms) {
          near(dist(world(arm.shoulder), world(arm.elbow)), arm.a * unit, 1e-5, 'upper arm');
          near(dist(world(arm.elbow), world(arm.palm)), arm.b * unit, 1e-5, 'forearm');
        }
        const arm = rig.arms[active];
        const reach = dist(world(arm.shoulder), world(arm.palm)) / unit;
        const bend = Math.acos((reach ** 2 - arm.a ** 2 - arm.b ** 2) / (2 * arm.a * arm.b));
        if (prior !== undefined) maxStep = Math.max(maxStep, (Math.abs(bend - prior) * hz) / 60);
        prior = bend;
        if (clip === 'stretch') {
          // Signed palm angle from the forearm in the front view. Positive
          // means the hand is still higher than the descending forearm.
          const hand = m.getWorldTransform(arm.palm).data;
          const elbow = world(arm.elbow);
          const x = hand[12] - elbow[0],
            y = hand[13] - elbow[1];
          const lag = arm.side * Math.atan2(y * hand[4] - x * hand[5], -x * hand[4] - y * hand[5]);
          if (tick === 1.6 * hz) {
            topLag = lag;
            topNormal = hand.slice(0, 3).map((x) => x / unit);
          }
          if (tick === Math.round(2.2 * hz)) {
            const roll = dist(topNormal, hand.slice(0, 3).map((x) => x / unit));
            assert.ok(roll > 0.55 && roll < 0.95, id + ' forearm roll ' + roll);
          }
          const chest = m.getWorldTransform(rig.chest).data;
          const lean = arm.side * Math.atan2(chest[1], chest[5]);
          if (tick === 2 * hz) {
            topX = hand[12];
            topLean = lean;
          }
          if (tick === 2.5 * hz) {
            assert.ok(lean - topLean > 0.04 && lean < 0.38, id + ' frozen or excessive side bend ' + lean);
            topLean = lean;
          }
          if (tick === 3 * hz) {
            assert.ok(topLean - lean > 0.035, id + ' chest must ease back before the wrist');
            const arc = arm.side * (hand[12] - topX);
            assert.ok(arc > 0.06 && arc < 0.13, id + ' overhead arc ' + arc);
            assert.ok(bend > 0.3 && bend < 0.45, id + ' elbow should soften before the descent');
            assert.ok(history[active].reachCurl > 0.07 && history[active].reachCurl < 0.13);
          }
          if (tick === 3.2 * hz) {
            assert.ok(topLag - lag > 0.035 && topLag - lag < 0.12, id + ' frozen overhead wrist');
          }
          if (tick >= 3.8 * hz && tick <= 4.1 * hz) {
            assert.ok(lag > 0.11 && lag < 0.24, id + ' stretch release ' + lag);
            if (tick === 3.8 * hz) {
              assert.ok(bend > 0.38 && bend < 0.53, id + ' stiff elbow on descent ' + bend);
            }
            if (tick === 4 * hz) {
              assert.ok(history[active].reachCurl > 0.15 && history[active].reachCurl <= 0.2);
              console.log(id, hz, 'Hz hand trail (deg)', ((lag * 180) / Math.PI).toFixed(2));
            }
          }
          if (id === 'alex' && tick === Math.round(4.12 * hz)) {
            assert.ok(bend > 0.35 && bend < 0.44, 'elbow should still lead below shoulder height ' + bend);
          }
          if (tick === ticks) assert.ok(Math.abs(lag) < 0.08 && history[active].reachLag === undefined);
        }
        if (clip === 'wave' && tick === 0.8 * hz) {
          assert.ok(bend > 1.75 && bend < 2.05, id + ' wave flexion ' + bend);
          firstWave = world(arm.palm);
        }
        if (clip === 'wave' && tick === 1.2 * hz) {
          const drop = firstWave[1] - world(arm.palm)[1];
          assert.ok(drop > 0.015 && drop < 0.06, id + ' second wave drop ' + drop);
        }
        if (tick % (hz / 30) === 0) {
          const sample = (tick * 30) / hz;
          const palm = world(arm.palm);
          const direction = m.getTransform(arm.palm).data.slice(4, 7);
          if (hz === 30) baseline.push({ palm, direction });
          else {
            drift = Math.max(drift, dist(palm, baseline[sample].palm));
            wristError = Math.max(wristError, dist(direction, baseline[sample].direction));
          }
        }
        if (tick === hz) {
          const wrist = m.getTransform(arm.palm).data;
          if (clip === 'wave') assert.ok(Number.isFinite(history[active].wavePhase));
          snapshots.push([...folds, wrist[0], wrist[1]]);
        }
      }
      assert.ok(maxStep < (clip === 'wave' ? 0.106 : 0.035), id + ' abrupt ' + clip + ' ' + maxStep);
    }
    console.log(id, clip, 'palm drift (mm)', 1000 * drift, 'orientation chord', wristError);
    assert.ok(drift < 0.001 && wristError < 0.045, id + ' ' + clip + ' cadence drift');
    console.log(
      id,
      clip,
      'after 1s at 30/60/120 Hz',
      snapshots.map((s) => s.map((x) => +x.toFixed(4)))
    );
    for (const snap of snapshots.slice(1)) {
      snap.forEach((v, i) => near(v, snapshots[0][i], 0.035, id + ' ' + clip + ' frame-rate dependence ' + i));
    }
  }
  // Interrupt each free gesture and then re-enter it. A fresh reach
  // must not inherit the previous hold or a stale downward velocity.
  enableActorCrossfade();
  // The raw clip above checks the rig. Also play the actual scene clock,
  // which includes Mija's pace and the extra time for the return.
  const scene = { trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: { ...wait(0), activity: 'stretch' } } };
  const duration = 5 / (small ? 1.08 : 1);
  const reference = [];
  for (const hz of [30, 60, 120]) {
    let playback = beginScene(scene);
    let history, priorPalm, priorTime = 0, peak = 0;
    for (let tick = 1; tick <= Math.ceil(duration * hz) + 1; tick++) {
      playback = advanceScene(scene, playback, 1 / hz, floor(10, 4));
      const current = playback.actors[id];
      if (current.clip !== 'stretch') {
        assert.ok(tick / hz >= duration - 1e-6, id + ' stretch finished early');
        break;
      }
      const time = current.sample - clips.stretch[0] / 60;
      assert.ok(time > priorTime && time <= 5, id + ' stretch clock ran backwards');
      priorTime = time;
      animator.applyAnimation(0, current.sample);
      if (current.fade < 1) animator.applyCrossFade(0, current.previous, current.fade);
      const frame = native.shoulderFrame(history, 1 / hz, [0, 0], false);
      arms.carryFreeShoulders(m, rig, current, frame);
      arms.finishShoulders(m, I, rig, frame);
      history = frame.next;
      const palm = world(rig.arms[active].palm);
      if (time >= 3) {
        peak = Math.max(peak, dist(priorPalm, palm) * hz);
        if (tick % (hz / 30) === 0) {
          const index = (tick * 30) / hz;
          if (hz === 30) reference[index] = palm;
          else if (reference[index]) assert.ok(dist(palm, reference[index]) < 0.001, id + ' return cadence drift');
        }
      }
      priorPalm = palm;
    }
    assert.ok(playback.actors[id].done && priorTime > 4.95, id + ' incomplete stretch');
    console.log(id, hz, 'Hz descent peak (m/s)', peak.toFixed(3));
    assert.ok(peak > 1 && peak < 1.62, id + ' rushed stretch return ' + peak);
  }
  let releases = 0, repeats = 0, switches = 0;
  for (const [clip, at] of [['stretch', 4], ['stretch', 2], ['stretch', 2.5], ['wave', 0.8], ['wave', 1.2]]) {
    const weights = [];
    for (const hz of [30, 60, 120]) {
      const idle = { trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: wait(0) } };
      let history, lastPalm, peakTravel = 0, playback = beginScene(idle);
      // Start at the first pose so the release includes the accumulated
      // shoulder rotation and the full side bend, even at peak reach.
      const stop = Math.round(at * hz);
      const releaseTicks = clip === 'stretch' ? Math.round(1.6 * hz) : hz;
      for (let tick = 0; tick <= stop + releaseTicks; tick++) {
        const t = tick / hz;
        if (tick <= stop) {
          const sample = clips[clip][0] / 60 + t;
          playback.actors[id] = { ...actor, clip, sample, previousClip: 'idle', fade: 1, ready: true };
        } else {
          if (tick === stop + 1) playback = beginScene(idle, playback);
          playback = advanceScene(idle, playback, 1 / hz, floor(10, 4));
        }
        const current = playback.actors[id];
        if (tick > stop && (tick - stop) % (hz / 30) === 0) {
          const index = ((tick - stop) * 30) / hz;
          if (hz === 30) weights[index] = current.fade;
          else near(current.fade, weights[index], 1e-6, 'release phase at ' + hz + ' Hz');
        }
        if (tick === stop + 1) {
          assert.equal(current.previousClip, clip);
          near(current.previous, clips[clip][0] / 60 + at, 1e-6, 'frozen release sample');
          assert.ok(current.fade > 0 && current.fade < 1);
        }
        animator.applyAnimation(0, current.sample);
        if (current.fade < 1) animator.applyCrossFade(0, current.previous, current.fade);
        const frame = native.shoulderFrame(history, 1 / hz, [0, 0], false);
        arms.carryFreeShoulders(m, rig, current, frame);
        arms.finishShoulders(m, I, rig, frame);
        history = frame.next;
        const palm = world(rig.arms[active].palm);
        if (lastPalm && tick >= stop - Math.round(0.4 * hz)) peakTravel = Math.max(peakTravel, (dist(lastPalm, palm) * hz) / 60);
        lastPalm = palm;
        if (tick === stop + Math.round(0.4 * hz) && (at === 2 || clip === 'wave')) {
          // Branch from the displayed pose while the previous arm is
          // still coming down. Try both a repeat and a different gesture.
          for (const activity of ['stretch', 'wave']) {
            const next = { trips: { ...idle.trips, [id]: { ...wait(0), activity } } };
            let branch = beginScene(next, playback);
            let previousPalm = palm;
            let previousFade = current.fade;
            let shoulders = history;
            for (let step = 1; step <= Math.ceil(1.2 * hz); step++) {
              branch = advanceScene(next, branch, 1 / hz, floor(10, 4));
              const restart = branch.actors[id];
              assert.equal(restart.clip, activity);
              assert.equal(restart.previousClip, clip);
              near(restart.previous, current.previous, 1e-6, 'restart lost raised pose');
              assert.ok(restart.fade >= previousFade && (step > 1 || restart.fade < 1));
              animator.applyAnimation(0, restart.sample);
              if (restart.fade < 1) animator.applyCrossFade(0, restart.previous, restart.fade);
              const resumed = native.shoulderFrame(shoulders, 1 / hz, [0, 0], false);
              arms.carryFreeShoulders(m, rig, restart, resumed);
              arms.finishShoulders(m, I, rig, resumed);
              const hand = world(rig.arms[active].palm);
              const travel = (dist(previousPalm, hand) * hz) / 60;
              assert.ok(travel < (step === 1 ? 0.045 : 0.065), id + ' jump restarting ' + clip + ' into ' + activity + ' ' + travel);
              shoulders = resumed.next;
              previousPalm = hand;
              previousFade = restart.fade;
              if (restart.fade === 1) break;
            }
            assert.equal(previousFade, 1, 'gesture handoff must finish');
            if (activity === clip) repeats++;
            else switches++;
          }
        }
        if (tick === stop) {
          if (at === 4) assert.ok(history[active].reachLag > 0.05);
          else if (clip === 'stretch') assert.ok(history[active].reachHold > at - 1.5);
          else assert.ok(Number.isFinite(history[active].wavePhase));
        }
        if (tick > stop && current.fade === 1) {
          assert.equal(history[active].reachLag, undefined);
          assert.equal(history[active].reachCurl, undefined);
          assert.equal(history[active].wavePhase, undefined);
        }
      }
      assert.equal(playback.actors[id].fade, 1);
      console.log(id, hz, 'Hz interrupted', clip, at, 'peak palm step (mm per 1/60 s)', (peakTravel * 1000).toFixed(2));
      const maxStep = clip === 'wave' ? 0.045 : 0.035;
      assert.ok(peakTravel < maxStep, id + ' jump during interrupted ' + clip + ' ' + peakTravel);
      releases++;
      const sample = clips[clip][0] / 60 + (clip === 'stretch' ? 2 : 0.8);
      animator.applyAnimation(0, sample);
      const frame = native.shoulderFrame(history, 1 / hz, [0, 0], false);
      arms.carryFreeShoulders(m, rig, { ...actor, clip, previousClip: 'look', fade: 1, sample }, frame);
      if (clip === 'wave') {
        assert.equal(frame.next[active].trail, 0);
        continue;
      }
      assert.equal(frame.next[active].reachLag, 0);
      assert.ok(frame.next[active].reachHold <= 1 / hz);
    }
  }
  assert.deepEqual([releases, repeats, switches], [15, 9, 9]);
  console.log(id, 'passed', releases, 'releases,', repeats, 'repeats and', switches, 'gesture switches');
  // Follow complete clips with the same per-frame muscle history as the apartment.
  for (const [clip, moves] of [
    ['look', 0],
    ['walk', 0],
    ['coffee', 0],
    ['wave', 1],
    ['stretch', 1],
  ]) {
    let previous,
      rotation = 0;
    let most = 0,
      last,
      jump = 0,
      peak = 0;
    const [a, b] = clips[clip];
    for (let frame = a; frame <= b; frame++) {
      animator.applyAnimation(0, frame / 60);
      const start = rig.arms.map((arm) => m.getTransform(arm.shoulder).translation);
      const step = native.shoulderFrame(previous, 1 / 60, [0, 0], false);
      arms.carryFreeShoulders(m, rig, { ...actor, clip, previousClip: clip, fade: 1, sample: frame / 60 }, step);
      arms.finishShoulders(m, I, rig, step);
      attached();
      for (const state of step.next) {
        checkState(state);
        rotation = Math.max(rotation, state.angles[3]);
      }
      const active = rig.arms[small ? 0 : 1];
      if (clip === 'stretch' && frame === a + 120) {
        const shoulder = world(active.shoulder),
          elbow = world(active.elbow),
          hand = world(active.palm);
        const u = dist(shoulder, elbow),
          v = dist(hand, elbow);
        const bend = Math.acos((dist(shoulder, hand) ** 2 - u * u - v * v) / (2 * u * v));
        assert.ok(bend > 0.12 && bend < 0.3, id + ' stretch must keep a soft elbow');
      }
      if (clip === 'wave' && frame === a + 48) {
        const drop = world(active.shoulder)[1] - world(active.elbow)[1];
        assert.ok(drop > 0.065 && drop < 0.145, id + ' greeting elbow height ' + drop);
      }
      previous = step.next;
      const end = rig.arms.map((arm) => m.getTransform(arm.shoulder).translation);
      end.forEach((p, i) => {
        most = Math.max(most, dist(p, start[i]));
        peak = Math.max(peak, p[1] - rig.arms[i].rest[1]);
        if (last) jump = Math.max(jump, dist(p, last[i]));
      });
      last = end;
    }
    if (moves) assert.ok(rotation > 0.3, id + ' missing scapular rotation in ' + clip);
    if (moves) assert.ok(most > 1 && peak < 17 && jump < 3, `${id} ${clip} ${[most, peak, jump]}`);
    else assert.equal(most, 0);
    console.log(
      id,
      clip,
      'added travel, peak lift, largest frame step (mm)',
      [most, peak, jump].map((v) => +(v * unit * 1000).toFixed(1))
    );
  }
}
if (option('--dump')) fs.writeFileSync(option('--dump'), JSON.stringify(poses));
console.log('household shoulders passed');
