/** Spinal chain: ranges, energy, equilibrium, local loads, frame rate and the exported rigs.
 * Pass --trace for the angles of every joint. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { load, openAnimatedModel } from './check-cat-turning.mjs';

const require = createRequire(import.meta.url);
// Run the code that reaches the UI runtime, with only its captured values.
function serialized(path) {
  const { code } = transformFileSync(path, { caller: { name: 'metro', platform: 'ios' } });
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
    return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: closure });
  };
  return Object.fromEntries(Object.entries(exports).map(([k, v]) => [k, v?.__initData ? revive(v) : v]));
}
const lib = load('@/utils/household-vertebrae');
const { VERTEBRAL_JOINTS: names, VERTEBRAL_LIGAMENTS: ligaments, TRUNK_JOINTS } = lib;
const { stepVertebrae, vertebralResponse, vertebralSpan } = serialized('utils/household-vertebrae.ts');
const near = (a, b, e = 1e-6, note = '') => assert.ok(Math.abs(a - b) <= e, `${note} ${a} vs ${b}`);
const list = (x) => Array.from(x);
const rad = Math.PI / 180;
const joint = (id) => names.indexOf(id);
const still = { trunk: [0, 0, 0], neck: [0, 0, 0], lean: [0, 0] };
const bent = { trunk: [0.23, 0.3, -0.15], neck: [0.5, 0.9, 0.2], lean: [0.3, 0.05] };
assert.equal(names.length, 25);
const { MUSCLES } = load('@/utils/household-anatomy');
assert.equal(lib.VERTEBRAL_MUSCLES.length, names.length);
for (const paths of lib.VERTEBRAL_MUSCLES) {
  assert.equal(new Set(paths).size, 12);
  for (const name of paths)
    assert.ok(
      MUSCLES.some((m) => m.id === name),
      name
    );
}

for (const small of [false, true]) {
  // Passive moments resist, mirror and derive from one stored energy.
  for (let j = 0; j < names.length; j++) {
    const q = [0.07, 0.05, 0.06];
    const at = (x, y, z) => list(vertebralResponse(j, x, y, z, small).moments);
    const a = at(...q),
      b = at(q[0], -q[1], -q[2]);
    near(a[0], b[0]);
    near(a[1], -b[1]);
    near(a[2], -b[2]);
    assert.ok(
      a.every((m) => m < 0),
      names[j]
    );
    const h = 1e-6;
    const slope = (axis, by) => {
      const p = [...q],
        n = [...q];
      p[by] += h;
      n[by] -= h;
      return (at(...p)[axis] - at(...n)[axis]) / (2 * h);
    };
    for (const [x, y] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ])
      near(slope(x, y), slope(y, x), 1e-3, names[j]);
    // Each band slackens at rest and is loaded by some direction.
    const pulls = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ].map((d) => list(vertebralResponse(j, ...d.map((v) => v * 0.8), small).tensions));
    ligaments.forEach((name, i) =>
      assert.ok(
        pulls.some((t) => t[i] > 0),
        names[j] + ' ' + name
      )
    );
    assert.ok(list(vertebralResponse(j, 0, 0, 0, small).tensions).every((t) => t === 0));
  }

  // The ends always meet the clip and every joint is in equilibrium.
  for (const input of [still, bent, { ...bent, hands: 60 }, { ...bent, neck: [-0.96, -1.22, 0.7] }]) {
    const s = stepVertebrae(undefined, input, small, 0);
    list(vertebralSpan(s.angles, 0, TRUNK_JOINTS)).forEach((v, a) => near(v, input.trunk[a], 1e-9));
    list(vertebralSpan(s.angles, TRUNK_JOINTS, 25)).forEach((v, a) => near(v, input.neck[a], 1e-9));
    const more = stepVertebrae({ ...s }, input, small, 1 / 60);
    s.angles.forEach((v, i) => near(v, more.angles[i], 0.1 * rad, names[Math.floor(i / 3)] + ' unsettled'));
  }

  // A moment on one joint moves that joint most. Its neighbours take up the difference.
  for (let j = 0; j < names.length; j++)
    for (let a = 0; a < 3; a++) {
      const moments = Array(75).fill(0);
      moments[3 * j + a] = j < TRUNK_JOINTS ? 4 : 0.4;
      const base = stepVertebrae(undefined, still, small, 0);
      const s = stepVertebrae(undefined, { ...still, moments, strength: Array(25).fill(0) }, small, 0);
      const d = s.angles.map((v, i) => v - base.angles[i]);
      const own = d[3 * j + a];
      assert.ok(own > 0, names[j]);
      d.forEach((v, i) => {
        if (i % 3 === a && i !== 3 * j + a) assert.ok(Math.abs(v) < own, names[j]);
      });
      const other = j < TRUNK_JOINTS ? TRUNK_JOINTS : 0;
      near(d[3 * other + a], 0, 1e-9);
      // Healthy local muscles hold the same joint closer to its place.
      const held = stepVertebrae(undefined, { ...still, moments }, small, 0);
      assert.ok(held.angles[3 * j + a] < own * 0.6, `${names[j]} ${a} support`);
      for (let b = 0; b < 3; b++)
        near(held.support[3 * j + b], -0.9 * moments[3 * j + b], 1e-9, `${names[j]} ${a} recruitment`);
    }

  // Weakening one joint changes that joint, not the strength of the others.
  const weak = joint('L4-L5');
  const input = { ...bent, hands: 40 };
  const healthy = stepVertebrae(undefined, input, small, 0);
  // One motor pool serves several lumbar levels. Fatiguing the left
  // multifidus must leave its thoracic counterpart and the neck alone.
  const fatigue = MUSCLES.map((m) => Number(m.id === 'multifidus lumbar.-1'));
  const tired = stepVertebrae(undefined, { ...input, fatigue }, small, 0);
  assert.equal(healthy.activation.length, 300);
  for (let j = 0; j < names.length; j++) {
    const delta = Math.abs(tired.support[j * 3] - healthy.support[j * 3]);
    if (j < 5) assert.ok(delta > 0.001, names[j]);
    else near(delta, 0);
  }
  const injured = stepVertebrae(
    undefined,
    { ...input, strength: names.map((_, j) => (j === weak ? 0.2 : 1)) },
    small,
    0
  );
  assert.ok(injured.angles[3 * weak] > healthy.angles[3 * weak]);
  assert.ok(injured.support[3 * weak] > healthy.support[3 * weak]);
  near(injured.support[3 * weak + 3], healthy.support[3 * weak + 3]);

  // Suppress just one local muscle or band. Neighbouring levels retain
  // their own support and the other bands at this level keep their load.
  const muscleScale = Array(names.length * lib.VERTEBRAL_MUSCLES[weak].length).fill(1);
  muscleScale[weak * lib.VERTEBRAL_MUSCLES[weak].length] = 0;
  const single = stepVertebrae(undefined, { ...input, muscleScale }, small, 0);
  assert.ok(Math.abs(single.support[3 * weak] - healthy.support[3 * weak]) > 1e-4);
  near(single.support[3 * weak + 3], healthy.support[3 * weak + 3]);
  const bandScale = Array(names.length * ligaments.length).fill(1);
  const loaded = vertebralResponse(weak, 0.2, 0, 0, small);
  const one = loaded.tensions.findIndex((t) => t > 0);
  assert.ok(one >= 0);
  bandScale[weak * ligaments.length + one] = 0;
  const off = vertebralResponse(weak, 0.2, 0, 0, small, bandScale);
  off.tensions.forEach((v, i) => near(v, i === one ? 0 : loaded.tensions[i]));
  assert.ok(off.stiffness[0] < loaded.stiffness[0]);

  // Timing is independent of frame rate, bounded and settles.
  const results = [30, 60, 120].map((hz) => {
    let s = stepVertebrae(undefined, still, small, 0);
    let mid;
    for (let i = 1; i <= hz; i++) {
      const t = Math.min(1, i / hz / 0.4);
      s = stepVertebrae(
        s,
        { trunk: bent.trunk.map((v) => v * t), neck: bent.neck.map((v) => v * t), lean: bent.lean.map((v) => v * t) },
        small,
        1 / hz
      );
      assert.ok([...s.angles, ...s.activation, ...s.reaction].every(Number.isFinite));
      assert.ok(s.activation.every((v) => v >= 0 && v <= 1));
      if (i === Math.round(hz * 0.3)) mid = s.angles;
    }
    const end = stepVertebrae(undefined, bent, small, 0);
    s.angles.forEach((v, i) => near(v, end.angles[i], 0.2 * rad, 'settle ' + names[Math.floor(i / 3)]));
    return mid;
  });
  for (const r of results)
    r.forEach((v, i) => near(v, results[2][i], 0.35 * rad, 'frame rate ' + names[Math.floor(i / 3)]));
  if (process.argv.includes('--trace')) {
    const s = stepVertebrae(undefined, bent, small, 0);
    console.log(small ? 'Mia' : 'Alekss', 'flexion, turn, side (degrees)');
    names.forEach((n, j) =>
      console.log(n.padEnd(8), ...s.angles.slice(3 * j, 3 * j + 3).map((v) => (v / rad).toFixed(2).padStart(7)))
    );
  }
}

const { householdPosture } = load('@/utils/native-household-posture');
const { articulateSpine } = serialized('utils/native-household-posture.ts');
const clips = load('@/constants/household-clips.json');
let widest = 0;
for (const id of ['alex', 'mia']) {
  const { asset, animator, transforms: m } = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const rig = householdPosture(asset, m, id === 'alex' ? '' : '.001');
  const I = m.createIdentityMatrix();
  const controls = [rig.lumbar, rig.thorax, rig.cervical, rig.atlas];
  const read = () => controls.map((c) => list(m.getTransform(c.entity).data));
  for (const name of ['walk', 'run', 'lie', 'wave', 'coffee', 'eat', 'stretch']) {
    const [start, end] = clips[name];
    let previous, last;
    for (let frame = start; frame <= end; frame++) {
      animator.applyAnimation(0, frame / 60);
      const head = list(m.getWorldTransform(rig.head.entity).data);
      articulateSpine(m, I, rig);
      const settled = read();
      previous = articulateSpine(m, I, rig, { previous, seconds: 1 / 60, small: id === 'mia' });
      const live = read();
      list(m.getWorldTransform(rig.head.entity).data).forEach((v, i) => near(v, head[i], 1e-5, 'head'));
      const gap = (a, b) => Math.max(...a.flatMap((x, i) => x.map((v, k) => Math.abs(v - b[i][k]))));
      widest = Math.max(widest, gap(settled, live));
      // No control jumps more than the clip itself does.
      if (last) assert.ok(gap(live, last.live) < gap(settled, last.settled) + 2 * rad, `${id} ${name} ${frame}`);
      last = { live, settled };
    }
  }
}
let s;
const began = performance.now();
for (let i = 0; i < 2000; i++) s = lib.stepVertebrae(s, { ...bent, hands: i % 40 }, false, 1 / 60);
console.log(
  'Spine: 25 joints, 225 bands, 300 regional muscle paths.',
  ((performance.now() - began) / 2000).toFixed(3),
  'ms per step in Node. Largest live/settled control difference',
  (widest / rad).toFixed(2),
  'degrees.'
);
