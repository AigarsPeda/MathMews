/** Eye lead, cervical coupling, torso skin controls and reach envelopes on both mobile rigs. */
import assert from 'node:assert/strict';
import { load, openAnimatedModel } from './check-cat-turning.mjs';

const { householdPosture, articulateSpine, aimEyes, eyeDirection } = load('@/utils/native-household-posture');
const { householdArms, elbowReach } = load('@/utils/native-household-arms');
const { initialFocus, observe } = load('@/utils/household-attention');
const { lookIntoTurn } = load('@/utils/native-household-gestures');
const { turnDuration } = load('@/utils/household-steps');
const clips = load('@/constants/household-clips.json');
const yaw = (m) => Math.atan2(m[8], m[10]);
const rad = Math.PI / 180;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);

for (const id of ['alex', 'mia']) {
  const { asset, animator, transforms: m } = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const suffix = id === 'alex' ? '' : '.001';
  const rig = householdPosture(asset, m, suffix);
  const arms = householdArms(asset, m, suffix);
  assert.ok(rig && arms);
  const I = m.createIdentityMatrix();
  const local = (joint) => m.getTransform(joint.entity).data;
  const world = (joint) => m.getWorldTransform(joint.entity).data;
  for (const { a, b } of arms.arms) {
    const min = elbowReach(a, b, 0);
    near(Math.acos((min * min - a * a - b * b) / (2 * a * b)), 152 * rad);
    near(elbowReach(a, b, a), a);
    assert.ok(elbowReach(a, b, 4 * a) < a + b);
  }

  for (const sign of [-1, 1]) {
    // Limit a superposition of excessive yaw, pitch and roll. The
    // rendered head should keep the socket fixed and be idempotent.
    const excessive = I.rotate(sign, [0, 0, 1]).rotate(sign * 1.15, [1, 0, 0])
      .rotate(sign * 1.46, [0, 1, 0]).translate(rig.head.rest);
    m.setTransform(rig.head.entity, excessive);
    articulateSpine(m, I, rig);
    const limited = local(rig.head);
    near(yaw(limited), sign * 1.22);
    near(Math.asin(-limited[9]), sign * 0.96);
    near(Math.atan2(limited[1], limited[5]), sign * 0.7);
    rig.head.rest.forEach((v, i) => near(limited[12 + i], v));
    articulateSpine(m, I, rig);
    local(rig.head).forEach((v, i) => near(v, limited[i]));

    for (const hz of [30, 60, 120]) {
      const dt = 1 / hz;
      const angle = sign * Math.PI / 2;
      const duration = turnDuration(angle);
      const onset = [Infinity, Infinity, Infinity];
      let gaze = [], max = 0;
      for (let i = 0; i <= Math.ceil(duration * hz); i++) {
        const turn = { angle, start: 0, t: Math.min(1, (i * dt) / duration) };
        animator.applyAnimation(0, 0);
        lookIntoTurn(m, arms, turn);
        const actor = { turn, clip: 'turn', relaxed: 0, focus: initialFocus() };
        gaze = eyeDirection(actor, gaze, dt);
        const end = world(rig.head);
        articulateSpine(m, I, rig);
        aimEyes(m, I, rig, gaze, 0);
        world(rig.head).forEach((v, k) => near(v, end[k]));
        const eye = yaw(local(rig.left));
        near(eye, yaw(local(rig.right)));
        assert.ok(Math.abs(eye) <= 0.251);
        max = Math.max(max, sign * eye);
        for (const [j, joint] of [rig.left, rig.head, rig.chest].entries()) {
          if (sign * yaw(local(joint)) > rad) onset[j] = Math.min(onset[j], i);
        }
        if (turn.t > 0.25 && turn.t < 0.3) {
          const low = yaw(local(rig.cervical)), high = yaw(local(rig.atlas));
          assert.ok(sign * high > sign * low && sign * low > 0.05);
          assert.ok(Math.abs(yaw(local(rig.lumbar))) > 0.002);
          assert.ok(yaw(local(rig.lumbar)) * yaw(local(rig.thorax)) < 0);
        }
      }
      assert.ok(onset[0] < onset[1] && onset[1] < onset[2] && Number.isFinite(onset[2]), id + ' ' + onset);
      assert.ok(max > 0.2 && Math.abs(gaze[0]) < 0.001);
      aimEyes(m, I, rig, [0.23, -0.15], 1);
      near(yaw(local(rig.left)), 0);
      near(local(rig.right)[9], 0);
      // A cat appearing to one side elicits a gaze change first.
      let focus = initialFocus();
      const p = [0, 0, 0];
      for (let i = 0; i < Math.round(0.5 * hz); i++) {
        focus = observe(focus, id, p, 0, [[sign * 0.4, 0, 0.6]], dt);
        const look = eyeDirection({ focus, relaxed: 1, clip: 'look' }, [], dt);
        if (!i) assert.ok(look[0] * sign > 0.02 && look[1] > 0.02 && !focus.gaze);
      }
      assert.ok(sign * focus.gaze > 0.4);
      if (sign > 0) console.log(id, hz, 'Hz, 1 degree eye/head/chest onset (ms)', onset.map(t => Math.round(t * dt * 1000)));
    }
  }
  for (const name of ['walk', 'run', 'lie', 'wave', 'coffee', 'eat', 'stretch']) {
    const [start, end] = clips[name];
    for (let frame = start; frame <= end; frame += 1.5) {
      animator.applyAnimation(0, frame / 60);
      const old = world(rig.head);
      articulateSpine(m, I, rig);
      world(rig.head).forEach((v, k) => near(v, old[k]));
      for (const joint of [rig.atlas, rig.cervical, rig.lumbar, rig.thorax]) {
        assert.ok(world(joint).every(Number.isFinite));
        near(Math.hypot(...local(joint).slice(12, 15)), Math.hypot(...joint.rest));
      }
    }
  }
}
