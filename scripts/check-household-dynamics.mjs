/** Exercise the resident solver on the apartment GLBs with contacts and fatigue. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const require = createRequire(import.meta.url);
function serialized(file) {
  const { code } = transformFileSync('utils/' + file + '.ts', { caller: { name: 'metro', platform: 'ios' } });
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
  for (const [key, fn] of Object.entries(exports)) {
    if (typeof fn === 'function') exports[key] = revive(fn);
  }
  return exports;
}
const { MUSCLES } = load('@/utils/household-anatomy');
const { LIGAMENTS } = load('@/utils/household-ligaments');
const muscle = (name) => {
  const index = MUSCLES.findIndex((m) => m.id === name);
  assert.ok(index >= 0, name);
  return index;
};
const { stepBody, SIDE_AXES, TRUNK_AXES } = serialized('household-dynamics');
const { senseBody, handLoads, yieldUpperBody, yieldPelvis } = serialized('native-household-dynamics');
const { beginScene, advanceScene } = load('@/utils/household-motion');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { householdArms, clearWaist, reachHouseholdProps } = load('@/utils/native-household-arms');
const { householdPosture, articulateSpine } = load('@/utils/native-household-posture');
const { FINGER_BASE, fingerAngles } = serialized('household-fingers');
const { householdFingers } = load('@/utils/native-household-fingers');
const { articulateFingers } = load('@/utils/native-household-fingers');
const { followAction, blendFingers, fingerWeights } = load('@/utils/native-household-gestures');
const { handTargets, propsAt } = load('@/utils/household-props');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const clips = load('@/constants/household-clips.json');
const floor = (x, z) => [x, FLOOR_Y, z];
const wait = (x) => ({ activity: 'wait', path: [floor(x, 0)], facing: 0 });
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, a + ' vs ' + b);
const count = TRUNK_AXES + SIDE_AXES * 2;
assert.equal(count, 64);
// 24 equally spaced phases per CMU cycle. Both sides, upper arm and
// forearm pitch from vertical, in degrees. See docs/art/household-anatomy.md.
const recordings = load('scripts/fixtures/household-arm-swing.json');
function checkSwing(samples, slow, id) {
  const refs = Object.keys(recordings).filter((key) => key.startsWith('35_') !== slow);
  const errors = [0, 0];
  const circular = (x) => Math.abs(x - Math.round(x));
  for (let bin = 0; bin < 24; bin++) {
    const phase = bin / 24;
    const nearest = samples.reduce((a, b) => (circular(a.phase - phase) < circular(b.phase - phase) ? a : b));
    assert.ok(circular(nearest.phase - phase) < 0.02);
    for (const key of refs)
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          errors[j] += Math.abs(nearest.arms[i][j] - recordings[key][i][j][bin]) / (24 * 2 * refs.length);
        }
  }
  console.log(id, slow ? 'slow' : 'normal', 'upper arm / forearm MAE (degrees)', errors);
  assert.ok(errors[0] < (slow ? 4.4 : 3.8) && errors[1] < (slow ? 5.4 : 3.4), id + ' swing ' + errors);
}
enableActorCrossfade();
for (const id of ['alex', 'mia']) {
  const small = id === 'mia',
    suffix = small ? '.001' : '';
  const { asset, animator, rootEntity, transforms: m } = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const arms = householdArms(asset, m, suffix),
    legs = householdLegs(asset, m, suffix);
  const spine = householdPosture(asset, m, suffix),
    I = m.createIdentityMatrix();
  const sceneFor = (trip) => ({ trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: trip } });
  const rest = beginScene(sceneFor(wait(0))).actors[id];
  const world = (e) => m.getWorldTransform(e).translation;
  const place = (actor) => m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
  const reach = { activity: 'shelf', path: [floor(0, 0)], facing: 0, shelfEdge: [-0.148, 1.36, 0.48] };
  const still = { ...rest, clip: 'shelf', sample: (clips.shelf[0] + 90) / 60, elapsed: 1.5 };
  const target = handTargets(reach, still, {});
  const loaded = { ...reach, carrying: true, errand: { item: 'Laptop' } };
  const aim = (body) => {
    animator.applyAnimation(0, still.sample);
    if (body) yieldUpperBody(m, arms, still, target, body);
    reachHouseholdProps(m, I, arms, legs, target, still.position, 0);
    articulateSpine(m, I, spine);
    place(still);
    assert.ok(distance(world(arms.arms[0].palm), reach.shelfEdge) < 0.005);
    return senseBody(m, arms, legs, still, loaded, target);
  };
  const baseline = aim();
  const empty = senseBody(m, arms, legs, still, reach, target);
  const left = TRUNK_AXES + 7,
    right = left + SIDE_AXES;
  near(baseline.moments[right], empty.moments[right]);
  assert.ok(baseline.moments[left] < empty.moments[left] - 1);
  const weights = handLoads(still, loaded, { ...target, weight: 1 });
  near(weights[0], 0.775);
  near(weights[1], 0.775);
  // Whole-body translation and heading cannot change a local load.
  const rotated = { ...still, position: floor(2, 4), heading: 1.8 };
  place(rotated);
  const other = senseBody(m, arms, legs, rotated, loaded, target);
  baseline.moments.forEach((v, i) => near(v, other.moments[i]));
  const hold = (pose, seconds, body, strength = 1, hz = 30) => {
    for (let i = 0; i < seconds * hz; i++) body = stepBody(body, pose, small, 1 / hz, strength);
    return body;
  };
  const fresh = hold(baseline, 1);
  const weak = hold(baseline, 1, undefined, 0.07);
  assert.ok(weak.offset[left] > fresh.offset[left] + 0.003);
  const tired = hold(baseline, 45);
  assert.equal(tired.muscles.activation.length, MUSCLES.length);
  assert.equal(tired.ligaments.tensions.length, LIGAMENTS.length);
  const bent = { ...baseline, angles: [...baseline.angles] };
  bent.angles[TRUNK_AXES + 3] += 0.55;
  const changed = hold(bent, 1);
  // A knee bend shortens both the hamstring and calf paths on this side.
  for (const name of ['biceps femoris long head', 'gastrocnemius medial', 'semitendinosus']) {
    const i = muscle(name + '.-1'),
      opposite = muscle(name + '.1');
    assert.ok(changed.muscles.fibre[i] < fresh.muscles.fibre[i] - 0.025, name);
    near(changed.muscles.fibre[opposite], fresh.muscles.fibre[opposite]);
  }
  const front = muscle('deltoid anterior.-1');
  const loss = tired.muscles.fatigue[front];
  assert.ok(loss > 0.02 && loss > tired.muscles.fatigue[muscle('deltoid anterior.1')], 'loaded deltoid ' + loss);
  assert.equal(stepBody(tired, baseline, small, 0), tired);
  assert.ok(tired.lean > fresh.lean + 0.001);
  aim(fresh);
  const chest = m.getTransform(arms.chest).data[6];
  aim(tired);
  assert.ok(m.getTransform(arms.chest).data[6] > chest + 0.001);
  animator.applyAnimation(0, clips.lie[1] / 60);
  const asleep = senseBody(m, arms, legs, { ...rest, seated: 1 }, wait(0));
  near(asleep.upright, 0);
  const rested = hold(asleep, 65, tired);
  assert.ok(rested.muscles.fatigue[front] < loss * 0.8);
  assert.equal(tired.muscles.fatigue[front], loss);
  console.log(id, 'shoulder fatigue after 45s loaded hold and 65s sleep', loss, rested.muscles.fatigue[front]);

  // Exercise all human clip ranges, including extreme poses, without
  // requiring a piece of furniture or inferring contact from the clip.
  let response = rested;
  const human = Object.keys(clips).filter((key) => !['sniff', 'greet', 'nap', 'bow'].includes(key));
  for (const clip of human) {
    const [start, end] = clips[clip];
    for (let frame = start; frame <= end; frame += 4) {
      const actor = { ...rest, clip, sample: frame / 60 };
      animator.applyAnimation(0, actor.sample);
      yieldUpperBody(m, arms, actor, undefined, response);
      articulateSpine(m, I, spine);
      place(actor);
      const measured = senseBody(m, arms, legs, actor, wait(0));
      response = stepBody(response, measured, small, 1 / 15);
      assert.ok(response.muscles.torque.every(Number.isFinite), id + ' ' + clip);
      assert.ok(response.muscles.fatigue.every((x) => x >= 0 && x <= 1));
      assert.ok(response.muscles.tension.every((x) => x >= 0 && Number.isFinite(x)));
      assert.ok(response.ligaments.tensions.every((x) => x >= 0 && Number.isFinite(x)));
    }
  }
  console.log(id, human.length, 'clip ranges checked');
  // The actual planner, clips, foot solve and corrections run in render order.
  function walk(hz, initial, carrying = false, slow = false) {
    const samples = [];
    const hands = householdFingers(asset, m, suffix);
    let backbone;
    const grip = [[], []];
    const trip = { activity: 'look', path: [floor(0, 0), floor(0, 3.7)], facing: 0 };
    if (slow) trip.paceScale = 0.82;
    if (carrying) Object.assign(trip, { carrying, errand: { item: 'Bowl' } });
    const scene = sceneFor(trip);
    scene.inventory = { locations: carrying ? { Bowl: id } : {}, food: {} };
    let frame = beginScene(scene),
      body = initial,
      previous,
      slip = 0,
      planted = 0,
      peak = 0;
    for (let i = 0; i < 10 * hz; i++) {
      frame = advanceScene(scene, frame, 1 / hz, floor(25, 25), undefined, undefined, { [id]: body?.pace ?? 1 });
      const actor = frame.actors[id];
      animator.applyAnimation(0, actor.sample);
      if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
      if (actor.feet) {
        if (body) yieldPelvis(m, legs, actor, body);
        plantHouseholdFeet(m, I, legs, actor.feet, actor);
      }
      const objects = carrying ? propsAt(scene, frame).result : {};
      const targets = handTargets(trip, actor, objects);
      followAction(m, arms, actor, objects.Bowl?.p, trip);
      if (body) yieldUpperBody(m, arms, actor, targets, body);
      if (targets) reachHouseholdProps(m, I, arms, legs, targets, actor.position, actor.heading, actor.feet);
      else clearWaist(m, arms, actor);
      place(actor);
      const load = handLoads(actor, trip, targets);
      backbone = articulateSpine(m, I, spine, {
        previous: backbone,
        small,
        seconds: 1 / hz,
        loads: { hands: 9.81 * (load[0] + load[1]) },
      });
      assert.ok(backbone.angles.every(Number.isFinite));
      const fingers = hands.map((hand, k) => {
        const goal = fingerWeights(actor, trip, targets, k === 1);
        grip[k] = blendFingers(goal, grip[k], 1 / hz);
        const q = fingerAngles(
          grip[k],
          actor.clip === 'walk' && !targets ? body?.offset : undefined,
          TRUNK_AXES + SIDE_AXES * k + FINGER_BASE
        );
        articulateFingers(m, I, hand, q);
        return q;
      });
      if (hz === 60 && !initial && i >= (slow ? 64 : 59) && i < (slow ? 270 : 235)) {
        const pitch = (a, b) => (Math.atan2(b[2] - a[2], a[1] - b[1]) * 180) / Math.PI;
        samples.push({
          phase: actor.phase,
          arms: arms.arms.map(({ shoulder, elbow, palm }) => [
            pitch(world(shoulder), world(elbow)),
            pitch(world(elbow), world(palm)),
          ]),
        });
      }
      if (carrying && actor.clip === 'carry') {
        near(
          handLoads(actor, trip, targets).reduce((a, b) => a + b),
          1.1
        );
        assert.ok(distance(world(arms.arms[0].palm), targets.left) < 0.005);
        assert.ok(distance(world(arms.arms[1].palm), targets.right) < 0.005);
      }
      const pose = senseBody(m, arms, legs, actor, trip, targets, fingers);
      assert.equal(pose.angles.length, count);
      assert.ok(pose.moments.length === count && pose.moments.every(Number.isFinite));
      body = stepBody(body, pose, small, 1 / hz);
      assert.ok(body.offset.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.085));
      peak = Math.max(peak, Math.abs(body.drop));
      const feet = legs.legs.map(({ shoe }, j) => {
        const f = actor.feet?.[j];
        if (!f) return;
        if (f.lift > 2) near(pose.support[j], 0);
        if (f.lift || f.roll) return;
        const p = world(shoe);
        if (previous?.[j]) {
          planted++;
          slip = Math.max(slip, distance(p, previous[j]));
        }
        return p;
      });
      previous = feet;
      if (actor.ready) {
        near(actor.position[2], 3.7);
        assert.ok(planted > hz && slip < 0.0005, id + ' slip ' + slip + ' count ' + planted);
        assert.ok(peak > 0.0001 && peak < 0.012);
        if (hz === 60 && !initial) checkSwing(samples, slow, id);
        return { time: (i + 1) / hz, peak, slip, body };
      }
    }
    assert.fail(id + ' did not finish walking');
  }
  const walks = [30, 60, 120].map((hz) => walk(hz));
  for (const w of walks) {
    near(w.time, walks[1].time, 0.05);
    near(w.peak, walks[1].peak, 0.0025);
    near(w.body.pace, walks[1].body.pace, 0.008);
  }
  walk(60, undefined, false, true);
  const strain = { ...baseline, moments: baseline.moments.map((x, i) => (i === TRUNK_AXES + 3 ? -190 : x)) };
  const loadedKnee = hold(strain, 40);
  walk(60, loadedKnee, true);
  const after = walk(30, loadedKnee);
  assert.ok(after.time > walks[0].time + 0.12);
  console.log(
    id,
    '3.7 m at 30/60/120 Hz',
    walks.map((w) => w.time),
    'after loaded knee',
    after.time,
    's, max drift (mm)',
    1000 * Math.max(...walks.map((w) => w.slip))
  );
}
