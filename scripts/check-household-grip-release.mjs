/** Both GLBs. Measure the palm axis in world space after reach IK and a rotated root. */
import assert from 'node:assert/strict';
import { load, openAnimatedModel, enableActorCrossfade } from './check-cat-turning.mjs';

const { beginScene, advanceScene } = load('@/utils/household-motion');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { householdArms, reachHouseholdProps, finishShoulders } = load('@/utils/native-household-arms');
const { shoulderFrame } = load('@/utils/native-household-girdle');
const { fingerAngles } = load('@/utils/household-fingers');
const { householdFingers, articulateFingers } = load('@/utils/native-household-fingers');
const { followAction, blendFingers, fingerWeights } = load('@/utils/native-household-gestures');
const { handTargets, propsAt } = load('@/utils/household-props');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const clips = load('@/constants/household-clips.json');
const floor = (x, z) => [x, FLOOR_Y, z];
const wait = (x) => ({ activity: 'wait', path: [floor(x, 0)], facing: 0 });
const delta = (a, b) => a.map((v, i) => v - b[i]);
const distance = (a, b) => Math.hypot(...delta(a, b));
const angle = (a, b) => {
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  return Math.acos(Math.max(-1, Math.min(1, dot / (Math.hypot(...a) * Math.hypot(...b))))) * 180 / Math.PI;
};

// Compare normalized closure, since each joint has a different range.
// Even a light book or cloth hold must converge to the authored angles.
for (const hold of [[0.33, 0], [0, 0.46]]) {
  const full = fingerAngles(hold);
  const target = fingerAngles(hold.map((v) => v ? 1 : 0));
  const early = fingerAngles(hold.map((v) => v / 3));
  for (let j = 0; j < 15; j++) assert.ok(Math.abs(full[j] - target[j] * (hold[0] + hold[1])) < 1e-8);
  for (let j = 0; j < 12; j += 3) {
    assert.ok(early[j] / full[j] > early[j + 1] / full[j + 1]);
    assert.ok(early[j + 1] / full[j + 1] > early[j + 2] / full[j + 2]);
  }
}

enableActorCrossfade();
for (const id of ['alex', 'mia']) {
  const { asset, transforms: m, rootEntity, animator } = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const suffix = id === 'alex' ? '' : '.001';
  const I = m.createIdentityMatrix();
  const arms = householdArms(asset, m, suffix);
  const legs = householdLegs(asset, m, suffix);
  const hands = householdFingers(asset, m, suffix);
  const world = (e) => m.getWorldTransform(e);
  for (const hz of [30, 60, 120]) {
    for (const item of ['Mug', 'Phone']) {
      const at = floor(2, -3);
      const spot = { point: [2.58, 1.04, -3], front: -Math.PI / 2 };
      let bend = 0, error = 0, snap = 0, turn = 0;
      for (const activity of ['take', 'put']) {
        const trip = { activity, path: [at], facing: Math.PI / 2, carrying: activity === 'put', errand: { item, spot } };
        const scene = {
          trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: trip },
          inventory: { locations: { [item]: trip.carrying ? id : spot }, food: {} },
        };
        let frame = beginScene(scene), history, contacts = 0;
        const previous = [];
        for (let i = 0; i < 3 * hz; i++) {
          frame = advanceScene(scene, frame, 1 / hz, floor(20, 20));
          const actor = frame.actors[id];
          animator.applyAnimation(0, actor.sample);
          if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
          if (actor.feet) plantHouseholdFeet(m, I, legs, actor.feet, actor);
          m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
          const props = propsAt(scene, frame).result;
          followAction(m, arms, actor, props[item].p, trip);
          const targets = handTargets(trip, actor, props);
          const shoulder = shoulderFrame(history, 1 / hz, [0, 0], false);
          if (targets) reachHouseholdProps(m, I, arms, legs, targets, actor.position, actor.heading, actor.feet, shoulder);
          finishShoulders(m, I, arms, shoulder);
          history = shoulder.next;
          for (const [k, arm] of arms.arms.entries()) {
            const palm = world(arm.palm);
            const axis = palm.data.slice(4, 7).map((v) => -v);
            bend = Math.max(bend, angle(delta(palm.translation, world(arm.elbow).translation), axis));
            if (previous[k]) turn = Math.max(turn, angle(axis, previous[k]) * hz / 60);
            previous[k] = axis;
            if (targets?.weight === 1) {
              contacts++;
              error = Math.max(error, distance(palm.translation, k ? targets.right : targets.left));
            }
          }
          if (actor.done) break;
        }
        assert.ok(contacts > 2 * hz);
      }
      // Freeze the incoming gesture to isolate the last residual prop frame.
      animator.applyAnimation(0, (clips.wave[0] + 72) / 60);
      for (const hand of hands) {
        const weight = fingerWeights({ clip: 'carry' }, { errand: { item } }, { weight: 1, leftWeight: 1 }, hand.side > 0);
        let grip = weight;
        let last;
        for (let i = 0; i < hz / 2; i++) {
          const prior = grip;
          grip = blendFingers([0, 0], grip, 1 / hz);
          articulateFingers(m, I, hand, fingerAngles(grip, undefined, 0, undefined, hand.side, 0.3));
          const dip = world(hand.bones[11].joint).translation;
          if (last && prior[0] + prior[1] > 0 && grip[0] + grip[1] === 0) snap = Math.max(snap, distance(last, dip));
          last = dip;
        }
        assert.equal(grip[0] + grip[1], 0);
      }
      console.log(id, hz, item, { bend, turn, contactMm: error * 1000, snapMm: snap * 1000 });
      assert.ok(bend < 60 && turn < 13 && error < 0.001 && snap < 0.0002);
    }
  }
}
