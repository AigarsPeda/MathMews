/** Checks of the residents' individual ligament bands.
 * node scripts/check-household-ligaments.mjs [--trace] */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { load, openAnimatedModel } from './check-cat-turning.mjs';

const require = createRequire(import.meta.url);
const trace = process.argv.includes('--trace');
const { ligamentResponse: source, LIGAMENTS } = load('@/utils/household-ligaments');
const { ligamentTorque } = load('@/utils/household-muscle');
const { SIDE_AXES, TRUNK_AXES } = load('@/utils/household-dynamics');

// Run the serialized UI worklet, not the module function.
const { code } = transformFileSync('utils/household-ligaments.ts', { caller: { name: 'metro', platform: 'ios' } });
const compiled = {};
vm.runInNewContext(code, {
  exports: compiled,
  global: { Error },
  require: (id) => (id.startsWith('@/') ? load(id) : require(id)),
});
const worklet = compiled.ligamentResponse;
assert.ok(worklet.__initData?.code, 'not a worklet');
const closure = structuredClone(JSON.parse(JSON.stringify(worklet.__closure)));
assert.ok(Object.values(worklet.__closure).every((v) => v !== undefined));
const run = vm.runInNewContext('(' + worklet.__initData.code + ')').bind({ __closure: closure });
const plain = (x) => JSON.parse(JSON.stringify(x));
const respond = (q, v = zero, small = false) => plain(run(q, v, small));

const N = TRUNK_AXES + 2 * SIDE_AXES;
const zero = Array(N).fill(0);
const D = Math.PI / 180;
// Limits and strengths in utils/household-dynamics.ts, which keeps them private.
const table = [
  ['trunk flexion', -32, 75, 210], ['trunk turn', -55, 55, 105], ['trunk side', -42, 42, 145],
  ['neck flexion', -55, 55, 28], ['neck turn', -70, 70, 17], ['neck side', -40, 40, 24],
  ['hip extension', -130, 35, 180], ['hip turn', -50, 50, 75], ['hip abduction', -35, 56, 140],
  ['knee flexion', -4, 150, 195],
  ['ankle plantarflexion', -28, 55, 135], ['foot turn', -32, 32, 34], ['foot eversion', -30, 36, 42],
  ['shoulder extension', -168, 60, 75], ['shoulder turn', -90, 90, 40], ['shoulder abduction', -42, 175, 70],
  ['elbow flexion', -3, 152, 62],
  ['wrist ulnar deviation', -38, 38, 13], ['supination', -90, 90, 15], ['wrist extension', -78, 78, 17],
  ...load('@/constants/household-fingers.json').flatMap(d=>d.limits.map((limits,i)=>[d.digit+d.joints[i],...limits])),
];
const axes = [...table, ...table.slice(TRUNK_AXES)];
assert.equal(axes.length, N);
const at = (i, value) => zero.map((x, j) => (j === i ? value : x));
const near = (a, b, tolerance, label) => assert.ok(Math.abs(a - b) <= tolerance, `${label}: ${a} vs ${b}`);
const strengthOf = (i, small) => axes[i][3] * (small ? (i >= 6 && (i - 6) % SIDE_AXES === 2 ? 86 / 140 : 0.73) : 1);
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const somewhere = (inside = 1) => axes.map(([, lo, hi]) => D * ((lo + hi) / 2 + (random() - 0.5) * (hi - lo) * inside));

// Inventory
assert.equal(new Set(LIGAMENTS.map((x) => x.id)).size, LIGAMENTS.length);
const bySide = [-1, 0, 1].map((s) => LIGAMENTS.filter((x) => x.side === s));
assert.equal(bySide[0].length, bySide[2].length);
assert.ok(bySide[0].every((x, i) => bySide[2].some((y) => y.id === x.id.replace(/-1$/, '1'))));
for (let i = 0; i < N; i++)
  for (const sign of [-1, 1])
    assert.ok(LIGAMENTS.some((x) => x.arms.some(([a, r]) => a === i && r * sign > 0)), `axis ${i} ${sign}`);
console.log(LIGAMENTS.length, 'bands,', bySide[1].length, 'midline,', bySide[0].length, 'per side,',
  LIGAMENTS.filter((x) => x.arms.length > 1).length, 'on several axes');

// Neutral posture, no mutation, serialized equals module, bad input.
for (const small of [false, true]) {
  const rest = respond(zero, zero, small);
  assert.equal(rest.tensions.length, LIGAMENTS.length);
  assert.equal(rest.moments.length, N);
  rest.moments.forEach((m, i) => assert.ok(Math.abs(m) < 0.02 * strengthOf(i, small), 'neutral ' + axes[i][0] + ' ' + m));
}
{
  const q = Object.freeze(somewhere()), v = Object.freeze(somewhere());
  assert.deepEqual(respond(q, v), plain(source(q, v, false)));
  for (const bad of [NaN, Infinity, -Infinity, undefined, 1e9, -1e9]) {
    const r = respond(Array(N).fill(bad), Array(N).fill(bad));
    assert.ok([...r.moments, ...r.tensions].every(Number.isFinite), 'bad ' + bad);
  }
  assert.ok(respond([], []).moments.every(Number.isFinite));
}

// Each end of each axis resists, more the further it goes, and lets go inside.
const report = [];
for (const small of [false, true])
  for (let i = 0; i < N; i++)
    for (const [end, sign] of [[axes[i][1], -1], [axes[i][2], 1]]) {
      const label = `${axes[i][0]} ${end}`;
      const push = (extra, v = zero) => -sign * respond(at(i, end * D + sign * extra), v, small).moments[i];
      const strength = strengthOf(i, small);
      const limit = push(0), beyond = push(0.15), far = push(0.5);
      const old = (extra) => Math.abs(ligamentTorque(end * D + sign * extra, 0, axes[i][1] * D, axes[i][2] * D, strength));
      if (i < TRUNK_AXES + SIDE_AXES) report.push([small ? 'mia' : 'alex', label, limit, old(0), beyond, old(0.15), far, old(0.5)]);
      assert.ok(limit > 0.015 * strength && limit <= 1.02 * old(0), `${label} at the limit ${limit} vs ${old(0)}`);
      assert.ok(beyond < old(0.15) && far < old(0.5), label + ' above the old term');
      assert.ok(beyond > 1.2 * limit && far > beyond, label + ' must stiffen');
      const middle = (axes[i][1] + axes[i][2]) / 2;
      const inside = respond(at(i, D * (middle + 0.7 * (end - middle))), zero, small).moments[i];
      assert.ok(Math.abs(inside) < 0.01 * strength, label + ' inside ' + inside);
      assert.ok(push(0.05, at(i, sign * 4)) > push(0.05) && push(0.05, at(i, -sign * 4)) < push(0.05), label + ' damping');
    }
if (trace) for (const row of report) console.log(row.map((x) => (typeof x === 'number' ? x.toFixed(2) : x)).join('\t'));

// Tension never pushes, moments are the gradient of tension over elongation.
let largest = 0, share = 0, weakest = Infinity;
for (let k = 0; k < 3000; k++) {
  const small = k % 2 === 1;
  const q = somewhere(1.35), v = axes.map(() => 12 * (random() - 0.5));
  const r = respond(q, v, small);
  assert.ok(r.tensions.every((t) => Number.isFinite(t) && t >= 0));
  const sum = Array(N).fill(0);
  LIGAMENTS.forEach((x, j) => {
    assert.ok(r.tensions[j] <= 1.15 * x.ceiling + 1e-9, x.id);
    largest = Math.max(largest, r.tensions[j]);
    for (const [axis, arm] of x.arms) sum[axis] -= r.tensions[j] * arm * (small ? 0.92 : 1);
  });
  sum.forEach((m, i) => near(r.moments[i], m, 1e-9, 'moment arms'));
  r.moments.forEach((m, i) => (share = Math.max(share, Math.abs(m) / strengthOf(i, small))));
  // Damping only ever removes energy.
  const still = respond(q, zero, small);
  const extra = r.moments.reduce((s, m, i) => s + (m - still.moments[i]) * v[i], 0);
  assert.ok(extra <= 1e-9, 'damping added energy ' + extra);
}
assert.ok(share < 0.5, 'aggregate moment ' + share);
// An axis past its limit is pushed back whatever the other axes are doing.
for (let k = 0; k < 2000; k++) {
  const q = somewhere(), i = Math.floor(random() * N), up = random() < 0.5;
  q[i] = D * (up ? axes[i][2] : axes[i][1]) + (up ? 0.2 : -0.2);
  const m = respond(q).moments[i] * (up ? -1 : 1);
  weakest = Math.min(weakest, m / strengthOf(i, false));
}
assert.ok(weakest > 0.02, 'weakest resistance 0.2 rad past a limit ' + weakest);
// Conservative at rest: a closed loop through extreme poses does no net work.
{
  const a = somewhere(1.3), b = somewhere(1.3), c = somewhere(1.3);
  let work = 0, path = 0;
  for (const [from, to] of [[a, b], [b, c], [c, a]])
    for (let s = 0; s < 4000; s++) {
      const q = from.map((x, i) => x + ((to[i] - x) * (s + 0.5)) / 4000);
      const step = respond(q).moments.reduce((sum, m, i) => sum + (m * (to[i] - from[i])) / 4000, 0);
      work += step;
      path += Math.abs(step);
    }
  assert.ok(Math.abs(work) < 1e-3 * path && path > 1, `loop ${work} of ${path}`);
}

// Recruitment moves between bands as the joint changes position.
const index = (id) => {
  const i = LIGAMENTS.findIndex((x) => x.id === id);
  assert.ok(i >= 0, id);
  return i;
};
for (const side of [-1, 1]) {
  const base = TRUNK_AXES + (side === 1 ? SIDE_AXES : 0);
  const pose = (values) => {
    const q = [...zero];
    for (const [axis, angle] of Object.entries(values)) q[base + Number(axis)] = angle * D;
    return (id) => respond(q).tensions[index(id + '.' + side)];
  };
  const adducted = pose({ 8: 90, 9: 0 }), raised = pose({ 8: 90, 9: 90 }), inward = pose({ 8: -90, 9: 90 });
  assert.ok(adducted('shoulder.superior-glenohumeral') > 0 && adducted('shoulder.inferior-glenohumeral-anterior') === 0);
  assert.ok(raised('shoulder.inferior-glenohumeral-anterior') > raised('shoulder.superior-glenohumeral'));
  assert.ok(inward('shoulder.inferior-glenohumeral-posterior') > 0 && inward('shoulder.inferior-glenohumeral-anterior') === 0);
  const extended = pose({ 0: 35 }), turned = pose({ 1: -50 });
  assert.ok(extended('hip.iliofemoral-medial') > 0 && !extended('hip.ischiofemoral-superior'));
  assert.ok(turned('hip.ischiofemoral-superior') > 0 && !turned('hip.iliofemoral-lateral'));
  const straight = pose({ 3: -4 }), folded = pose({ 3: 150 });
  assert.ok(straight('knee.acl-posterolateral') > 0 && straight('knee.acl-anteromedial') > 0 && !straight('knee.pcl-anterolateral'));
  assert.ok(folded('knee.pcl-anterolateral') > 0 && !folded('knee.acl-anteromedial') && !folded('knee.acl-posterolateral'));
  // The posterolateral bundle slackens first (Li et al. 2004).
  const slight = pose({ 3: 10 });
  assert.ok(slight('knee.acl-anteromedial') > 0 && !slight('knee.acl-posterolateral'));
  const rolled = pose({ 4: 40, 6: -15 }), square = pose({ 4: -10, 6: -30 });
  assert.ok(rolled('ankle.anterior-talofibular') > rolled('ankle.calcaneofibular'));
  assert.ok(square('ankle.calcaneofibular') > square('ankle.anterior-talofibular'));
}

// The same motion sampled at 30, 60 and 120 Hz gives the same impulse.
{
  const a = somewhere(1.1), b = somewhere(1.1), T = 1.2;
  const pose = (t) => a.map((x, i) => x + (b[i] - x) * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / T)));
  const impulse = (hz) => {
    const sum = Array(N).fill(0);
    for (let k = 1; k <= T * hz; k++) {
      const q = pose(k / hz), before = pose((k - 1) / hz);
      respond(q, q.map((x, i) => (x - before[i]) * hz)).moments.forEach((m, i) => (sum[i] += m / hz));
    }
    return sum;
  };
  const best = impulse(120);
  let worst = 0;
  for (const hz of [30, 60])
    impulse(hz).forEach((m, i) => (worst = Math.max(worst, Math.abs(m - best[i]) / T / strengthOf(i, false))));
  assert.ok(worst < 0.005, 'frame rate ' + worst);
  console.log('largest 30/60/120 Hz difference', (100 * worst).toFixed(3), '% of joint strength');
}

// Shipped clips, before IK. Every pose is safe and the usual ones stay quiet.
const { senseBody } = load('@/utils/native-household-dynamics');
const { householdLegs } = load('@/utils/native-household-legs');
const { householdArms } = load('@/utils/native-household-arms');
const { beginScene } = load('@/utils/household-motion');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const clips = load('@/constants/household-clips.json');
const wait = (x) => ({ activity: 'wait', path: [[x, FLOOR_Y, 0]], facing: 0 });
// `turn` is left out: its raw foot twists 49 degrees before the feet are planted.
const quiet = ['walk', 'look', 'talk', 'carry', 'rest', 'shelf'];
assert.ok(quiet.every((clip) => clips[clip]));
for (const id of ['alex', 'mia']) {
  const small = id === 'mia', suffix = small ? '.001' : '';
  const { asset, animator, transforms: m } = openAnimatedModel(`assets/3d/household/cafe/${id}.glb`);
  const arms = householdArms(asset, m, suffix), legs = householdLegs(asset, m, suffix);
  const rest = beginScene({ trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: wait(0) } }).actors[id];
  const all = Array(N).fill(0), usual = Array(N).fill(0), previous = Array(N).fill(0);
  let poses = 0;
  const used = new Set();
  for (const [clip, [start, end]] of Object.entries(clips)) {
    if (['sniff', 'greet', 'nap', 'bow'].includes(clip)) continue;
    for (let frame = start; frame <= end; frame += 4) {
      animator.applyAnimation(0, frame / 60);
      const { angles } = senseBody(m, arms, legs, { ...rest, clip, sample: frame / 60 }, wait(0), undefined);
      const r = respond(angles, zero, small);
      poses++;
      r.tensions.forEach((t, j) => t > 1 && used.add(j));
      angles.forEach((q, i) => {
        const part = Math.abs(r.moments[i]) / strengthOf(i, small);
        all[i] = Math.max(all[i], part);
        if (quiet.includes(clip)) usual[i] = Math.max(usual[i], part);
        previous[i] = Math.max(previous[i], Math.abs(ligamentTorque(q, 0, axes[i][1] * D, axes[i][2] * D, 1)));
      });
    }
  }
  const top = (list) => list.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(0, 6)
    .map(([x, i]) => `${axes[i][0]} ${(100 * x).toFixed(1)}`).join(', ');
  console.log(id, poses, 'clip poses,', used.size, 'bands above 1 N');
  console.log('  % of strength, everyday clips:', top(usual));
  console.log('  % of strength, all clips:', top(all), '| old term:', top(previous));
  assert.ok(all.every((x) => x < 0.5));
  usual.forEach((x, i) => assert.ok(x < ((i - 6) % SIDE_AXES >= 11 ? 0.3 : 0.08), id + ' everyday ' + axes[i][0] + ' ' + x));
}

{
  const q = somewhere(1.1), v = somewhere();
  for (let i = 0; i < 2000; i++) source(q, v, false);
  const start = performance.now();
  for (let i = 0; i < 5000; i++) source(q, v, false);
  console.log('Mac CPU per call', ((performance.now() - start) / 5).toFixed(1), 'us; random extremes: peak tension',
    largest.toFixed(0), 'N, peak moment', (100 * share).toFixed(0), '% of strength, weakest resistance 0.2 rad past a limit',
    (100 * weakest).toFixed(1), '%');
}
