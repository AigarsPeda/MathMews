/** Numerical checks of the residents' joint muscles, ligaments and fatigue.
 * node scripts/check-household-muscle.mjs [--trace] */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { load } from './check-cat-turning.mjs';

const M = load('@/utils/household-muscle');
const { freshPair, stepPair, tendonTension, velocityFactor, lengthFactor, fibrePassive, ligamentTorque } = M;
const trace = process.argv.includes('--trace');
const report = {};
const close = (a, b, tolerance, label) => assert.ok(Math.abs(a - b) <= tolerance, `${label}: ${a} vs ${b}`);
const KNEE = [0, 2.6, 180, 0.04], ELBOW = [0, 2.5, 60, 0.035], ANKLE = [-0.85, 0.35, 120, 0.045], SPINE = [-0.4, 0.7, 200, 0.06];
const JOINTS = { KNEE, ELBOW, ANKLE, SPINE };
const hold = (q, demand, seconds, joint, fps = 60, state = freshPair()) => {
  for (let i = 0; i < Math.round(seconds * fps); i++) state = stepPair(state, q, 0, demand, 1 / fps, ...joint);
  return state;
};
const check = (s, label) => {
  for (const key of ['torque', 'passive', 'fatigue', 'positive', 'negative']) assert.ok(Number.isFinite(s[key]), `${label} ${key}`);
  assert.ok(s.positive >= 0 && s.negative >= 0 && s.fatigue >= 0 && s.fatigue <= 1, label + ' bounds');
  for (const g of [s.flexor, s.extensor]) {
    assert.ok(Object.values(g).every(Number.isFinite), label + ' state');
    assert.ok(g.activation >= 0 && g.activation + g.fatigued <= 1 + 1e-12, label + ' compartments');
  }
};

// Curves: continuous, tension-only, with the documented landmarks.
assert.equal(tendonTension(-0.1), 0);
close(tendonTension(0.049), 1, 1e-12, 'tendon at maximum force');
for (const x of [0, 0.6 * 0.049]) close(tendonTension(x - 1e-7), tendonTension(x + 1e-7), 1e-5, 'tendon joins');
close((velocityFactor(0) - velocityFactor(-1e-5)) / 1e-5, (velocityFactor(1e-5) - velocityFactor(0)) / 1e-5, 1e-4, 'force-velocity slope');
assert.equal(velocityFactor(-10), 0);
assert.ok(velocityFactor(1e6) <= 1.4 && velocityFactor(5) > 1.3);
assert.equal(lengthFactor(1), 1);

// Static accuracy in both directions and across the range, mirrored signs.
for (const [name, joint] of Object.entries(JOINTS)) {
  const [min, max, strength, arm] = joint;
  for (const part of [0.15, 0.5, 0.85]) for (const load of [-0.3, 0, 0.3]) {
    const q = min + part * (max - min);
    const s = hold(q, load * strength, 1, joint);
    close(s.torque - s.passive, load * strength, 0.012 * strength, `${name} static ${part} ${load}`);
    close(s.torque, (s.positive - s.negative) * arm + s.passive, 1e-9, name + ' torque sum');
    const m = hold(-q, -load * strength, 1, [-max, -min, strength, arm]);
    close(m.torque, -s.torque, 1e-9, name + ' mirror');
  }
}

// Tendon and fibre carry the same tension throughout a moving, loaded step.
{
  let s = freshPair(), worst = 0;
  for (let i = 0; i < 600; i++) {
    const t = i / 120, q = 1.3 + 0.8 * Math.sin(5 * t);
    const before = s;
    s = stepPair(s, q, 4 * Math.cos(5 * t), 90 * Math.sin(3 * t), 1 / 120, ...KNEE);
    if (i) for (const k of ['flexor', 'extensor']) {
      const g = s[k];
      const fibre = g.activation * lengthFactor(before[k].fibre) * velocityFactor(g.speed) + 0.01 * g.speed + fibrePassive(g.fibre);
      worst = Math.max(worst, Math.abs(fibre - g.tension));
    }
  }
  assert.ok(worst < 1e-4, 'series equilibrium ' + worst);
  report.equilibriumError = worst;
}

// Causality: a delayed rise, a slower fall, no response before a change.
{
  const relaxed = hold(1.3, 0, 1, KNEE, 120);
  let s = relaxed, rise = 0, fall = 0;
  const first = stepPair(relaxed, 1.3, 0, 90, 1 / 120, ...KNEE);
  assert.ok(first.torque > relaxed.torque && first.torque < 45, 'instant force ' + first.torque);
  for (let i = 1; i <= 120; i++) { s = stepPair(s, 1.3, 0, 90, 1 / 120, ...KNEE); if (!rise && s.torque > 81) rise = i / 120; }
  for (let i = 1; i <= 120; i++) { s = stepPair(s, 1.3, 0, 0, 1 / 120, ...KNEE); if (!fall && s.torque < 9) fall = i / 120; }
  assert.ok(rise > 0.02 && rise < 0.15 && fall > rise && fall < 0.35, `rise ${rise} fall ${fall}`);
  Object.assign(report, { riseTo90: rise, fallTo10: fall });
  const frozen = JSON.stringify(relaxed);
  const deep = structuredClone(relaxed); Object.freeze(deep); Object.freeze(deep.flexor); Object.freeze(deep.extensor);
  const x = stepPair(deep, 1.4, 1, 30, 1 / 60, ...KNEE), y = stepPair(relaxed, 1.4, 1, 30, 1 / 60, ...KNEE);
  assert.deepEqual(x, y); assert.equal(JSON.stringify(relaxed), frozen);
  assert.ok(x !== deep && x.flexor !== deep.flexor && x.extensor !== deep.extensor);
}

// Speed: full effort weakens with shortening and strengthens with lengthening.
{
  const at = (speed) => {
    let s = freshPair();
    for (let i = -30; i <= 0; i++) s = stepPair(s, 1.3 + speed * i / 120, speed, 360, 1 / 120, ...KNEE);
    return s.torque;
  };
  const values = [-4, -2, 0, 2, 4, 8].map(at);
  assert.ok(values.every((v, i) => !i || v < values[i - 1]), 'force-velocity order ' + values);
  assert.ok(values[0] > 1.1 * values[2] && values[0] < 1.45 * 180 && values[5] < 0.5 * values[2]);
  report.fullEffortBySpeed = Object.fromEntries([-4, -2, 0, 2, 4, 8].map((v, i) => [v, +values[i].toFixed(1)]));
}

// The three rates share the same 1/120 s substeps. Constant input must agree
// exactly and a moving input closely.
{
  const ends = [30, 60, 120].map((fps) => hold(1, 70, 2, KNEE, fps).torque);
  close(ends[0], ends[2], 1e-9, '30/120 constant'); close(ends[1], ends[2], 1e-9, '60/120 constant');
  const run = (fps) => {
    let s = freshPair(); const out = [];
    for (let i = 1; i <= 4 * fps; i++) {
      const t = i / fps;
      s = stepPair(s, 1.2 + 0.6 * Math.sin(4 * t), 2.4 * Math.cos(4 * t), 60 * Math.sin(3 * t), 1 / fps, ...KNEE);
      if (i % (fps / 30) === 0) out.push(s.torque);
    }
    return out;
  };
  const reference = run(120);
  report.frameRateError = {};
  for (const [fps, limit] of [[60, 0.02], [30, 0.05]]) {
    const error = Math.max(...run(fps).map((v, i) => Math.abs(v - reference[i]))) / 180;
    assert.ok(error < limit, fps + ' fps error ' + error);
    report.frameRateError[fps] = error;
  }
}

// Closed loop: a hanging limb under gravity, PD plus gravity demand.
report.closedLoop = {};
for (const [name, joint, inertia, weight] of [['KNEE', KNEE, 0.35, 11], ['ELBOW', ELBOW, 0.07, 4.5]]) for (const fps of [30, 60, 120]) {
  const [min, max, strength] = joint;
  let s = freshPair(), q = 0.3, v = 0, peak = 0;
  const w = 8, target = 1.4;
  for (let i = 0; i < 4 * fps; i++) {
    const demand = weight * Math.sin(q) + inertia * (w * w * (target - q) - 1.6 * w * v);
    s = stepPair(s, q, v, demand, 1 / fps, ...joint);
    v += (s.torque - weight * Math.sin(q)) / inertia / fps; q += v / fps;
    peak = Math.max(peak, q);
    check(s, name + ' closed loop');
  }
  report.closedLoop[name + fps] = { q: +q.toFixed(4), peak: +peak.toFixed(3) };
  close(q, target, 0.03, `${name} ${fps} fps settles`); close(v, 0, 0.05, name + ' speed');
  assert.ok(peak < target + 0.35 && q > min && q < max && strength > 0, name + ' overshoot ' + peak);
}

// Fatigue follows effort, belongs to one group and recovers faster at rest.
{
  const light = hold(1.3, 18, 60, KNEE, 30), mid = hold(1.3, 90, 60, KNEE, 30), hard = hold(1.3, 180, 60, KNEE, 30);
  assert.ok(light.fatigue < mid.fatigue && mid.fatigue < hard.fatigue);
  assert.ok(hard.flexor.fatigued > 0.3 && hard.extensor.fatigued < 0.02, 'fatigue per group');
  assert.ok(hard.torque < 0.75 * 180 && hard.torque > 0.4 * 180, 'sustained decline ' + hard.torque);
  const tired = hold(1.3, -180, 1, KNEE, 30, hard);
  assert.ok(tired.torque < -170, 'the fresh antagonist keeps its strength');
  const rested = hold(1.3, 0, 60, KNEE, 30, hard), loaded = hold(1.3, 20, 60, KNEE, 30, hard);
  assert.ok(rested.fatigue < 0.55 * hard.fatigue && rested.fatigue < loaded.fatigue, 'rest recovers');
  const retry = hold(1.3, 180, 1, KNEE, 30, rested);
  assert.ok(retry.torque > hard.torque + 20, 'force returns after rest');
  const paused = stepPair(hard, 1.3, 0, 180, 60, ...KNEE);
  close(paused.fatigue, rested.fatigue, 0.04, 'paused minute counts as rest');
  const analytic = 0.0097 / (0.0097 + 0.00091) * (1 - Math.exp(-60 * (0.0097 + 0.00091)));
  close(hard.fatigue, analytic, 0.02, '3CC maximal contraction');
  // At half effort the reserve runs out when the fatigued share reaches one half.
  let s = freshPair(), endurance = 0;
  while (endurance < 300) { s = stepPair(s, 1.3, 0, 90, 1 / 30, ...KNEE); endurance += 1 / 30; if (endurance > 2 && s.torque < 87) break; }
  const expected = -Math.log(1 - 0.5 * 0.00091 / (0.0097 * 0.5)) / 0.00091;
  close(endurance, expected, 0.1 * expected, 'half-effort endurance');
  report.fatigueAfterMinute = { light: light.fatigue, half: mid.fatigue, full: hard.fatigue, thenRested: rested.fatigue };
  report.halfEffortEndurance = endurance;
}

// Ligaments: slack inside, restoring, increasing, and unable to push.
for (const [name, [min, max, strength]] of Object.entries(JOINTS)) {
  assert.equal(ligamentTorque((min + max) / 2, 5, min, max, strength), 0);
  let last = 0;
  for (let x = -0.1; x < 0.5; x += 0.01) {
    const t = -ligamentTorque(max + x, 0, min, max, strength);
    assert.ok(t >= last && t <= 3 * strength, name + ' upper ligament'); last = t;
    close(ligamentTorque(min - x, 0, min, max, strength), t, 1e-9, name + ' lower ligament');
  }
  for (const v of [-100, -10, 0, 10, 100]) assert.ok(ligamentTorque(max, v, min, max, strength) <= 0 && ligamentTorque(min, v, min, max, strength) >= 0);
  close(-ligamentTorque(max, 0, min, max, strength), 0.08 * strength, 1e-9, name + ' at the limit');
}

// Extremes and a seeded storm of inconsistent inputs and frame times.
{
  let seed = 7; const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const joints = Object.values(JOINTS);
  for (let run = 0; run < 40; run++) {
    const joint = joints[run % 4]; let s = freshPair();
    for (let i = 0; i < 400; i++) {
      s = stepPair(s, 8 * random() - 4, 200 * random() - 100, 2000 * random() - 1000, [0, 1e-5, 1 / 144, 1 / 60, 1 / 30, 0.25][i % 6], ...joint);
      check(s, 'storm');
      assert.ok(Math.abs(s.torque) <= 4.8 * joint[2] + 1e-9, 'bounded torque ' + s.torque);
    }
  }
  for (const bad of [NaN, Infinity, -Infinity]) for (let k = 0; k < 8; k++) {
    const args = [1, 0, 20, 1 / 60, ...KNEE]; args[k] = bad;
    check(stepPair(freshPair(), ...args), `bad argument ${k}`);
  }
  assert.equal(Math.abs(hold(1, 50, 0.2, [0, 2.6, 0, 0.04]).torque), 0);
  check(stepPair(freshPair(), 0, 0, 5, 1 / 60, 0, 0, 10, 0), 'no range or arm');
  const still = hold(1, 40, 0.3, KNEE), same = stepPair(still, 1, 0, 0, 0, ...KNEE);
  assert.deepEqual(same, still, 'zero time changes nothing');
}

// Serialized worklets without module globals, as they reach the UI runtime.
{
  const require = createRequire(import.meta.url);
  const { code } = transformFileSync('utils/household-muscle.ts', { caller: { name: 'metro', platform: 'ios' } });
  const exports = {};
  vm.runInNewContext(code, { exports, global: { Error }, require: (id) => (id.startsWith('@/') ? load(id) : require(id)) });
  const revive = (fn) => {
    assert.ok(fn.__initData?.code, fn.name + ' is not a worklet');
    const closure = {};
    for (const [key, value] of Object.entries(fn.__closure ?? {})) {
      assert.notEqual(value, undefined, 'missing closure ' + key);
      closure[key] = typeof value === 'function' ? revive(value) : value;
    }
    return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: closure });
  };
  const fresh = revive(exports.freshPair), step = revive(exports.stepPair);
  let a = fresh(), b = freshPair();
  for (let i = 0; i < 60; i++) {
    const args = [1 + 0.01 * i, 0.6, 50 - i, 1 / 60, ...KNEE];
    a = step(JSON.parse(JSON.stringify(a)), ...args); b = stepPair(b, ...args);
  }
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'serialized worklet');
}

if (trace) console.log(JSON.stringify(report, null, 2));
console.log('household muscle checks passed');
