/** Weight transfer of Alekss and Mija in turns, short steps, starts and stops,
 * measured on the shipped GLBs after the leg solver.
 * node scripts/check-household-weight-transfer.mjs [--id=alex|mia] [--measure] [--trace=case] */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const { beginScene, advanceScene } = load('@/utils/household-motion');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const { unit } = load('@/constants/household-gaits.json');
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--id='))?.slice(5);
const measure = args.includes('--measure');
const traced = args.find((a) => a.startsWith('--trace='))?.slice(8);
const floor = (x, z) => [x, FLOOR_Y, z];
const waiting = (x) => ({ path: [floor(x, 0)], facing: 0, activity: 'wait' });
const deg = Math.PI / 180;
// name: [path end x, z in metres, final facing in degrees, carrying]
const CASES = {
  turn45: [0, 0, 45],
  turn90: [0, 0, 90],
  'turn-90': [0, 0, -90],
  turn170: [0, 0, 170],
  forward20: [0, 0.2, 0],
  forward36: [0, 0.36, 0],
  side25: [0.25, 0, 0],
  'side-25': [-0.25, 0, 0],
  back25: [0, -0.25, 0],
  side25turn: [0.25, 0, 60],
  walk48: [0, 0.48, 0],
  walk95: [0, 0.95, 0],
  walk370: [0, 3.7, 0],
  carry95: [0, 0.95, 0, true],
  carry25: [0.25, 0, 0, true],
};

enableActorCrossfade();
function play(model, id, name, hz, extra, cat = () => floor(20, 20)) {
  const { transforms, animator, rootEntity, rig, identity } = model;
  const [x, z, facing, carrying] = CASES[name];
  const path = x || z ? [floor(0, 0), floor(x, z)] : [floor(0, 0)];
  const trip = { activity: 'look', facing: facing * deg, path, carrying, errand: carrying ? { item: 'Mug' } : undefined, ...extra };
  const scene = { trips: { alex: waiting(-8), mia: waiting(8), maple: waiting(12), [id]: trip } };
  let state = beginScene(scene);
  state.actors[id].heading = 0;
  const frames = [];
  let rest = 0, ready;
  for (let i = 1; rest < 0.4 && i < hz * 12; i++) {
    state = advanceScene(scene, state, 1 / hz, cat(i / hz, state.actors[id]));
    // A detour needs the JS planner. Keep waiting on the same path instead.
    state.request = undefined;
    const actor = state.actors[id];
    animator.applyAnimation(0, actor.sample);
    if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
    if (actor.feet) plantHouseholdFeet(transforms, identity, rig, actor.feet, actor);
    transforms.setTransform(rootEntity, identity.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
    const at = (e) => Array.from(transforms.getWorldTransform(e).data.slice(12, 15));
    const knees = rig.legs.map(({ knee }) => {
      const m = transforms.getTransform(knee).data;
      return Math.atan2(m[6], m[5]) / deg;
    });
    frames.push({ t: i / hz, clip: actor.clip, fade: actor.fade, done: actor.done, left: actor.walk ? actor.walk.length - actor.walk.distance : 0, pelvis: at(rig.body), feet: rig.legs.map((l) => at(l.shoe)),
      lift: actor.feet?.map((f) => f.lift) ?? [0, 0], roll: actor.feet?.map((f) => f.roll) ?? [0, 0], knees });
    if (actor.ready) { ready ??= i / hz; if (actor.fade >= 1) rest += 1 / hz; }
  }
  return { frames, ready };
}

function summarize({ frames, ready }, hz) {
  // Share of the way from the middle of the stance to the loaded ankle,
  // projected on the line between the feet. 0 is the middle, 1 is over it.
  let sum = 0, n = 0, peak = 0, slip = 0, speed = 0, acc = 0, knee = 0, low = Infinity, high = -Infinity;
  let planted;
  const velocity = [];
  frames.forEach((f, i) => {
    const air = f.lift.map((y) => y > 1.5);
    if (air[0] !== air[1]) {
      const s = air[0] ? 1 : 0, a = f.feet[s], b = f.feet[1 - s];
      const dx = a[0] - b[0], dz = a[2] - b[2], len = Math.hypot(dx, dz);
      const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
      const share = (2 * ((f.pelvis[0] - mx) * dx + (f.pelvis[2] - mz) * dz)) / (len * len);
      sum += share; n++; peak = Math.max(peak, share);
      if (planted?.s === s && Math.abs(f.roll[s]) < 0.002 && planted.flat) slip = Math.max(slip, Math.hypot(a[0] - planted.a[0], a[2] - planted.a[2]));
      planted = { s, a, flat: Math.abs(f.roll[s]) < 0.002 };
    } else planted = undefined;
    low = Math.min(low, f.pelvis[1]); high = Math.max(high, f.pelvis[1]);
    if (i) velocity.push(f.pelvis.map((v, k) => (v - frames[i - 1].pelvis[k]) * hz));
    if (i) knee = Math.max(knee, ...f.knees.map((k, j) => Math.abs(k - frames[i - 1].knees[j]) * hz));
  });
  velocity.forEach((v, i) => {
    speed = Math.max(speed, Math.hypot(...v));
    if (i) acc = Math.max(acc, Math.hypot(...v.map((x, k) => x - velocity[i - 1][k])) * hz);
  });
  return { ready, share: sum / Math.max(1, n), peak, slip: slip * 1000, dip: (high - low) * 1000, speed, acc, knee };
}

// Sideways pelvis speed while coming to rest, and the longest jump of a
// frame. A straight walk is along +Z, so X is purely sideways.
function stopping({ frames, ready }, hz) {
  let peak = 0;
  for (let i = 1; i < frames.length; i++)
    if (frames[i].t > ready - 0.24) peak = Math.max(peak, Math.abs(frames[i].pelvis[0] - frames[i - 1].pelvis[0]) * hz);
  const landed = frames.findIndex((f) => f.t >= ready - 0.017);
  return { peak: peak * 1000, parked: Math.abs(frames[landed].pelvis[0]) * 1000 };
}
const pelvisAt = (frames, t) => {
  const i = Math.max(1, frames.findIndex((f) => f.t >= t - 1e-9));
  const a = frames[i - 1], b = frames[i], u = (t - a.t) / (b.t - a.t);
  return a.pelvis.map((v, k) => v + (b.pelvis[k] - v) * u);
};

// Run the serialized worklets without module globals, as Filament does.
const require = createRequire(import.meta.url);
function native(file, name) {
  const { code } = transformFileSync('utils/' + file + '.ts', { caller: { name: 'metro', platform: 'ios' } });
  const exports = {};
  vm.runInNewContext(code, { exports, global: { Error }, require: (id) => (id.startsWith('@/') ? load(id) : require(id)) });
  const fn = exports[name];
  for (const [key, value] of Object.entries(fn.__closure ?? {})) assert.notEqual(value, undefined, name + '.' + key);
  return vm.runInNewContext('(' + fn.__initData.code + ')').bind({ __closure: fn.__closure });
}
if (!measure && !traced) {
  const { steppingSway } = load('@/utils/household-balance');
  const { transferSway, planWalk } = load('@/utils/household-steps');
  const nativeStep = native('household-balance', 'steppingSway');
  const nativeTransfer = native('household-steps', 'transferSway');
  for (const id of ['alex', 'mia']) {
    const sways = [0.5, 0.7, 0.9, 1.1, 1.5].map((t) => steppingSway(id, t));
    assert.ok(sways.every((v, i) => !i || v > sways[i - 1]), id + ' slow step shifts less than a quick one');
    assert.ok(sways[4] < 0.06, id + ' sways too far');
    assert.equal(nativeStep(id, 0.8), steppingSway(id, 0.8));
    const turn = { start: 0, angle: 1.5, t: 0.3 };
    assert.equal(nativeTransfer(id, turn), transferSway(id, turn));
    // Recentre only where the walk truly ends standing.
    const plan = (path, facing, activity = 'look') => planWalk({ path, facing, activity }, 0, 0, id).centre;
    assert.ok(plan([floor(0, 0), floor(0, 1)], 0));
    assert.ok(!plan([floor(0, 0), floor(0, 1)], 1.5) && !plan([floor(0, 0), floor(0, 1)], 0, 'greet'));
    assert.ok(!plan([floor(0, 0), floor(0, 1), floor(1, 1)], 1.57));
  }
}

for (const id of only ? [only] : ['alex', 'mia']) {
  const open = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const model = { ...open, identity: open.transforms.createIdentityMatrix(), rig: householdLegs(open.asset, open.transforms, id === 'alex' ? '' : '.001') };
  for (const name of Object.keys(CASES)) {
    if (traced && traced !== name) continue;
    const runs = {};
    for (const hz of [30, 60, 120]) {
      const run = (runs[hz] = play(model, id, name, hz));
      const m = summarize(run, hz);
      const walked = name.startsWith('walk');
      if (walked) Object.assign(m, stopping(run, hz));
      if (measure) console.log([id, name, hz, ...Object.entries(m).map(([k, v]) => k + '=' + v.toFixed(3))].join(' '));
      if (traced && hz === 60) for (const f of run.frames)
        console.log(f.t.toFixed(3), f.clip, f.fade.toFixed(2), 'p', f.pelvis.map((v) => (v * 1000).toFixed(1)).join(' '),
          'lift', f.lift.map((v) => v.toFixed(1)).join(' '), 'knee', f.knees.map((v) => v.toFixed(1)).join(' '));
      if (measure || traced) continue;
      const label = `${id} ${name} ${hz} Hz `;
      assert.ok(run.ready && m.slip < 1.2 && m.speed < 0.95, label + 'contact or speed ' + JSON.stringify(m));
      if (/^turn-?(90|170)/.test(name)) assert.ok(m.share > 0.26, label + 'turned without loading the leg ' + m.share);
      // A cup shortens look to 0.2 s, less than the blend out of the step.
      if (name === 'carry95') assert.ok(m.knee < 330, label + 'cut off the last step, knee ' + m.knee);
      if (walked) assert.ok(m.peak < 95 && m.parked < 16, label + 'parked over the old foot ' + JSON.stringify(m));
    }
    if (measure || traced) continue;
    // The same instant shows the same pelvis at every frame rate.
    for (const hz of [30, 60]) for (let t = 0.1; t < Math.min(runs[hz].ready, runs[120].ready) - 0.1; t += 0.1) {
      const a = pelvisAt(runs[hz].frames, t), b = pelvisAt(runs[120].frames, t);
      const off = Math.abs(a[0] - b[0]) * 1000;
      assert.ok(off < 4, `${id} ${name} ${hz} Hz pelvis differs by ${off} mm at ${t}`);
    }
  }
  if (traced) continue;
  // Blocked just before the mark, then released almost on top of it. The
  // rest of the walk is shorter than any blend into the walk pose.
  let reach = 0, bend = 0;
  for (const hz of [30, 60, 120]) for (const activity of ['look', 'take']) for (const left of [0.0005, 0.006, 0.03]) for (const wait of [0.1, 0.9]) {
    let from;
    const cat = (t, actor) => {
      if (!from && actor.walk && actor.walk.length - actor.walk.distance < left) from = t;
      return from && t < from + wait ? floor(0, actor.position[2] + 0.4) : floor(20, 20);
    };
    const run = play(model, id, 'walk95', hz, { activity }, cat);
    const label = `${id} ${activity} ${hz} Hz held ${wait} s with ${left} m left `;
    let step = 0, knee = 0;
    run.frames.forEach((f, i) => {
      if (!i) return;
      const a = run.frames[i - 1];
      step = Math.max(step, Math.hypot(f.pelvis[0] - a.pelvis[0], f.pelvis[1] - a.pelvis[1]) * 1000);
      knee = Math.max(knee, ...f.knees.map((k, j) => Math.abs(k - a.knees[j]) * hz));
    });
    reach = Math.max(reach, step * hz);
    bend = Math.max(bend, knee);
    if (measure) continue;
    // At 30 FPS a walk can end without a frame half a millimetre away.
    if (!from && hz === 30 && left < 0.001) continue;
    assert.ok(from && run.ready > from + wait, label + 'was not held or never arrived');
    assert.ok(step < { 30: 6.5, 60: 3.5, 120: 2 }[hz], label + 'pelvis jumped by ' + step);
    assert.ok(knee < 460, label + 'knee snapped at ' + knee);
  }
  console.log(id, 'held at the mark: pelvis', reach.toFixed(0), 'mm/s, knee', bend.toFixed(0), 'deg/s');
  // Around a corner, and stopped by a cat at every part of the last steps.
  // Nothing may jump: the largest sideways change is a normal stride's.
  const jolt = (scene, cat, seconds) => {
    let state = beginScene(scene), last, worst = 0, when;
    state.actors[id].heading = 0;
    for (let i = 1; i <= seconds * 60; i++) {
      state = advanceScene(scene, state, 1 / 60, cat(i / 60, state.actors[id]));
      const actor = state.actors[id];
      model.animator.applyAnimation(0, actor.sample);
      if (actor.fade < 1) model.animator.applyCrossFade(0, actor.previous, actor.fade);
      if (actor.feet) plantHouseholdFeet(model.transforms, model.identity, model.rig, actor.feet, actor);
      const x = model.transforms.getTransform(model.rig.body).translation[0] * unit * 1000;
      if (last !== undefined && Math.abs(x - last) > worst) {
        worst = Math.abs(x - last);
        when = `${(i / 60).toFixed(3)} s ${actor.clip} ${actor.fade.toFixed(2)}`;
      }
      last = x;
    }
    if (measure) console.log(id, 'largest step', worst.toFixed(2), 'mm at', when);
    return worst;
  };
  const scene = (path, facing) => ({ trips: { alex: waiting(-8), mia: waiting(8), maple: waiting(12), [id]: { activity: 'look', facing, path } } });
  const away = () => floor(20, 20);
  const corner = jolt(scene([floor(0, 0), floor(0, 1), floor(1, 1)], 0), away, 7);
  if (!measure) assert.ok(corner < 7, id + ' pelvis jumped at a corner by ' + corner);
  let worst = 0;
  for (let at = 0.9; at < 1.75; at += 0.12) {
    const held = (t, actor) => (t > at && t < at + 0.9 ? floor(0, actor.position[2] + 0.4) : away());
    worst = Math.max(worst, jolt(scene([floor(0, 0), floor(0, 0.95)], 0), held, 5));
  }
  if (!measure) assert.ok(worst < 4.5, id + ' pelvis jumped by ' + worst + ' when interrupted');
  console.log(id, 'largest pelvis change per 60 Hz frame (mm): corner', corner.toFixed(2), 'interrupted', worst.toFixed(2));
}
if (!measure && !traced) console.log('Weight transfer in turns, short steps and stops passed at 30/60/120 FPS.');
