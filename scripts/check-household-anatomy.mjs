/** Individual muscle paths, worklet transport and force balance on the resident rig. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { load } from './check-cat-turning.mjs';

const { MUSCLES, SIDE_AXES, TRUNK_AXES } = load('@/utils/household-anatomy');
const { recruitMuscles } = load('@/utils/household-recruitment');
const count = TRUNK_AXES + 2 * SIDE_AXES;
assert.equal(MUSCLES.length, 316);
assert.equal(new Set(MUSCLES.map((m) => m.id)).size, MUSCLES.length);
const signs = Array.from({ length: count }, () => new Set());
for (const m of MUSCLES) {
  assert.ok(m.axes.length && m.axes.length === m.arms.length && new Set(m.axes).size === m.axes.length, m.id);
  for (const n of [m.force, m.fibre, m.tendon]) assert.ok(Number.isFinite(n) && n > 0, m.id);
  for (const [k, j] of m.axes.entries()) {
    assert.ok(Number.isInteger(j) && j >= 0 && j < count, m.id);
    if (j >= TRUNK_AXES) assert.equal(j >= TRUNK_AXES + SIDE_AXES, m.side === 1, m.id);
    assert.ok(Number.isFinite(m.arms[k]) && m.arms[k] !== 0, m.id);
    signs[j].add(Math.sign(m.arms[k]));
  }
}
signs.forEach((s, j) => assert.equal(s.size, 2, 'opposition on axis ' + j));

// Serialize the imported contract worklet as well as the recruitment loop.
const require = createRequire(import.meta.url);
function compile(name, imports = {}) {
  const { code } = transformFileSync('utils/' + name + '.ts', { caller: { name: 'metro', platform: 'ios' } });
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    global: { Error },
    require: (id) => imports[id] ?? (id.startsWith('@/') ? load(id) : require(id)),
  });
  return exports;
}
function revive(fn) {
  assert.ok(fn.__initData?.code, fn.name);
  const closure = {};
  for (const [k, v] of Object.entries(fn.__closure ?? {})) {
    assert.notEqual(v, undefined, k);
    closure[k] = typeof v === 'function' ? revive(v) : structuredClone(v);
  }
  return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: closure });
}
const worklet = revive(
  compile('household-recruitment', { '@/utils/household-muscle': compile('household-muscle') }).recruitMuscles
);

// At neutral, the moment arms are exactly the tabulated values.
const limb = [-0.48, 0, 0.12, 0.85, 0.11, 0, 0, -0.48, 0, 0.45, 1.05, 0, 0, 0, ...Array(15).fill(0.25)];
const angles = [0.14, 0, 0, 0, 0, 0, ...limb, ...limb];
const zero = Array(count).fill(0);
for (const small of [false, true]) {
  const load = zero.slice();
  load[9] = -80;
  load[13] = -22;
  const args = [angles, zero, load, small, 1 / 60, 1, 1];
  let state, ui;
  for (let i = 0; i < 8; i++) {
    state = recruitMuscles(state, ...args);
    ui = worklet(structuredClone(ui), ...args);
    assert.equal(JSON.stringify(ui), JSON.stringify(state), 'worklet transport');
  }
  const moments = zero.slice();
  MUSCLES.forEach((m, i) => {
    const force = state.tension[i];
    assert.ok(Number.isFinite(force) && force >= 0, m.id);
    assert.ok(state.fibre[i] > 0 && Number.isFinite(state.speed[i]), m.id);
    assert.ok(
      state.activation[i] >= 0 && state.fatigue[i] >= 0 && state.activation[i] + state.fatigue[i] <= 1 + 1e-10,
      m.id
    );
    m.axes.forEach((j, k) => (moments[j] += m.arms[k] * force * (small ? 0.89 : 1)));
  });
  moments.forEach((t, j) => assert.ok(Math.abs(t - state.torque[j]) < 1e-8, 'force sum ' + j));
  assert.ok(moments[9] < -40 && moments[13] < -8, 'loaded knee and shoulder');
  for (const name of ['vastus lateralis', 'rectus femoris', 'deltoid anterior']) {
    const unit = (s) => MUSCLES.findIndex((m) => m.id === name + '.' + s);
    assert.ok(state.fatigue[unit(-1)] > state.fatigue[unit(1)], name);
  }
  const weak = recruitMuscles(undefined, angles, zero, load, small, 1 / 60, 0, 1);
  assert.ok(weak.tension.every((x) => x === 0) && weak.torque.every((x) => x === 0));
}
console.log(MUSCLES.length, 'muscle paths on', count, 'axes, worklet and torque checks passed');
