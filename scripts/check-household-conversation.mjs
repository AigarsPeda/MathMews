/** Eye contact after the actual talking and sitting clips, including turn handoff. */
import assert from 'node:assert/strict';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';
enableActorCrossfade();
const { lines, conversationBeat, conversationSample, sofaSample, sofaRise } = load('@/utils/household-conversation');
const { householdPosture, articulateSpine, eyeCentre, aimEyes, eyeDirection, partnerGaze } = load(
  '@/utils/native-household-posture'
);
const { seatPose } = load('@/utils/household-steps');
const { householdArms, carryFreeShoulders, finishShoulders, tuckElbow } = load('@/utils/native-household-arms');
const { facialPose, seatedConversation, eyelids, followAction, applySofaPose } = load(
  '@/utils/native-household-gestures'
);
const { initialFocus } = load('@/utils/household-attention');
const { speakingPerson, advanceScene, beginScene, residentPoint } = load('@/utils/household-motion');
const clips = load('@/constants/household-clips.json');
const { bedPhase } = load('@/utils/household-bedtime');
const { head, unit } = load('@/constants/household-gaits.json');

function angle(axis, target) {
  const d = axis.reduce((sum, v, j) => sum + v * target[j], 0);
  return (Math.acos(Math.max(-1, Math.min(1, d / (Math.hypot(...axis) * Math.hypot(...target))))) * 180) / Math.PI;
}

function check(id, seated, hz, side) {
  const peer = id === 'alex' ? 'mia' : 'alex';
  const suffix = id === 'mia' ? '.001' : '';
  const file = 'assets/3d/household/cafe/' + id + '.glb';
  const { asset, transforms: m, animator } = openAnimatedModel(file);
  const rig = householdPosture(asset, m, suffix),
    arms = householdArms(asset, m, suffix);
  const identity = m.createIdentityMatrix();
  const clip = seated ? 'rest' : 'talk';
  const target = seated ? [side * 0.89, 0, 0.04] : [0, 0, 1.34];
  const eye = [target[0], target[1] + head[peer].eyes * unit, target[2]];
  const [start, end] = (seated ? lines.seated : lines.standing)[id];
  const scene = { topic: 'morningA', sofaChat: seated };
  let maxBend = 0;
  const hip = asset.getFirstEntityByName('Body' + suffix);
  const shifts = [];
  const palms = [[], []];
  let previous = [],
    expression = [],
    before = 0,
    after = 0,
    count = 0,
    smile = 0,
    peak = 0,
    exit = 0;
  for (let i = 0; i < 8 * hz; i++) {
    const t = i / hz;
    const actor = { clip, clock: t, elapsed: t, focus: initialFocus(), relaxed: 0 };
    const frame = { actors: { alex: actor, mia: actor } };
    const speaking = speakingPerson(scene, frame) === id;
    const beat = conversationBeat(id, seated, t, t);
    actor.sample = clips[clip][0] / 60 + (seated ? sofaSample(id, t) : conversationSample(id, t));
    actor.fade = 1;
    animator.applyAnimation(0, actor.sample);
    if (!seated) {
      shifts.push(m.getWorldTransform(hip).data[12]);
      followAction(m, arms, actor, undefined, {});
      carryFreeShoulders(m, arms, actor);
      arms.arms.forEach((arm, j) => palms[j].push(m.getWorldTransform(arm.palm).translation[1]));
      for (const arm of arms.arms) {
        const palm = m.getTransform(arm.palm).data;
        maxBend = Math.max(
          maxBend,
          angle(
            palm.slice(4, 7).map((x) => -x),
            arm.lower
          )
        );
      }
    }
    if (seated) {
      followAction(m, arms, actor, undefined, { sit: { cushion: true } });
      seatedConversation(m, arms, id, side, t, t, Math.min(1, t / 1.7));
      for (const arm of arms.arms) {
        assert.ok(m.getWorldTransform(arm.palm).data.every(Number.isFinite));
        const fingers = m.getTransform(arm.palm).data.slice(4, 7).map((x) => -x);
        maxBend = Math.max(maxBend, angle(fingers, arm.lower));
      }
    }
    articulateSpine(m, identity, rig);
    const moving = eye.map((x, k) => x + (k === 2 ? 0.06 * Math.sin(1.7 * t) : 0));
    const fallback = partnerGaze(m, rig, peer, target, 0, beat);
    if (i === hz * 3) assert.deepEqual(partnerGaze(m, rig, peer, target, 0, beat, [80, 0, 0]), fallback);
    const goal = seated ? fallback : partnerGaze(m, rig, peer, target, 0, beat, moving);
    const gaze = eyeDirection(actor, previous, 1 / hz, goal);
    const blink = eyelids(id, actor, {});
    aimEyes(m, identity, rig, gaze, blink);
    expression = facialPose(actor, speaking, false, false, false, expression, 1 / hz, undefined, beat);
    if (!speaking) smile = Math.max(smile, expression[0]);
    if (t >= end && t < end + 0.09) exit = Math.max(exit, expression[3]);
    peak = Math.max(peak, expression[3]);
    assert.ok(gaze.every((x, j) => Math.abs(x) <= [0.25, 0.17][j] + 1e-6));
    const a = m.getWorldTransform(rig.left.entity).data,
      b = m.getWorldTransform(rig.right.entity).data;
    if (t > end - 0.48 && t < end - 0.1 && blink < 0.02) {
      const centre = eyeCentre(m, rig);
      assert.ok(centre.every((v, k) => Math.abs(v - (a[12 + k] + b[12 + k]) / 2) < 1e-5));
      const offset = (seated ? eye : moving).map((v, k) => v - centre[k]);
      before += angle(m.getWorldTransform(rig.head.entity).data.slice(8, 11), offset);
      after += angle(a.slice(8, 11), offset);
      count++;
    }
    previous = gaze;
  }
  assert.ok(maxBend > 0 && maxBend < (seated ? 30 : 25), id + ' ' + clip + ' wrist bend ' + maxBend);
  if (!seated) {
    // Check an actual change of stance, not just a shifted sample clock.
    // Alex stays on his left foot, Mia transfers twice while listening.
    const mm = (s) => shifts[Math.round(s * hz)] * 1000;
    if (id === 'alex') assert.ok(mm(1) < -3 && mm(3) < -5 && mm(5.5) > 10);
    else assert.ok(mm(1) > 5 && mm(3) < -6 && mm(5.8) > 4);

    // At a standing redirect, the outgoing clip still owns the
    // shoulder, elbow and torso offsets until its blend weight falls.
    const time = 5.95;
    const sample = clips.talk[0] / 60 + conversationSample(id, time);
    const talk = { sample, clip: 'talk', fade: 1, elapsed: time, focus: initialFocus(), relaxed: 0 };
    const wrists = (actor) => {
      animator.applyAnimation(0, actor.sample);
      if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
      followAction(m, arms, actor, undefined, {});
      return arms.arms.map((arm) => m.getWorldTransform(arm.palm).translation);
    };
    const original = wrists(talk);
    const cut = wrists({
      ...talk,
      sample: 0,
      clip: 'wait',
      previous: sample,
      previousClip: 'talk',
      elapsed: 0,
      talkTime: time,
      fade: 0,
    });
    for (let j = 0; j < 2; j++) assert.ok(Math.hypot(...original[j].map((x, k) => x - cut[j][k])) < 1e-5);
    if (id === 'mia') {
      for (const start of [4.25, 5.85]) {
        const [lead, support] = palms.map((heights) => {
          const window = heights.slice(Math.round(start * hz), Math.round((start + 0.94) * hz));
          return window.indexOf(Math.max(...window)) / hz;
        });
        assert.ok(support - lead >= 0.09 && support - lead <= 0.25);
      }
    }
  }
  if (seated) {
    // Redirect the speaker mid-reply. The listener must unwind from
    // the visible head pose, even when the new scene has no partner.
    let pose = { side, t: 5, peerTime: 5, seated: 1, release: 0 };
    let last,
      peakSpeed = 0;
    for (let i = 0; i <= hz; i++) {
      animator.applyAnimation(0, clips.rest[0] / 60 + 4);
      if (pose) pose = applySofaPose(m, arms, id, pose, i ? 1 / hz : 0);
      articulateSpine(m, identity, rig);
      const axis = m.getWorldTransform(rig.head.entity).data.slice(8, 11);
      if (last) peakSpeed = Math.max(peakSpeed, angle(axis, last) * hz);
      last = axis;
    }
    assert.equal(pose, undefined);
    assert.ok(peakSpeed > 70 && peakSpeed < 200, id + ' head release ' + peakSpeed);
    // At a direction change the clip and the post-animation arm
    // correction must both start from the displayed descent pose.
    const phase = id === 'alex' ? 1.32 : 1.1;
    const base = clips.rest[0] / 60;
    const actor = { clip: 'rest', previousClip: 'rest', previous: base + phase, focus: initialFocus(), relaxed: 0 };
    const hands = (sample, fade, rise) => {
      animator.applyAnimation(0, sample);
      if (fade < 1) animator.applyCrossFade(0, actor.previous, fade);
      followAction(m, arms, { ...actor, sample, fade, elapsed: 0 }, undefined, { sit: { cushion: true }, rise });
      return arms.arms.map((arm) => m.getWorldTransform(arm.palm).translation);
    };
    const from = hands(actor.previous, 1, undefined);
    const to = hands(base + 8 - phase, 0, phase / 8);
    for (let j = 0; j < 2; j++) assert.ok(Math.hypot(...from[j].map((x, k) => x - to[j][k])) < 1e-5);
    if (id === 'alex') {
      // The elbow swivel at mid-descent must not pull the palms
      // sideways across the knees. Undo it and compare both wrists.
      const wrists = hands(base + 1.4, 1, undefined);
      const width = () => arms.arms.reduce((sum, arm) => sum + Math.abs(m.getWorldTransform(arm.elbow).translation[0]), 0);
      const span = width();
      assert.ok(span > 0.5 && span < 0.61, 'seated elbow span ' + span);
      arms.arms.forEach((arm, j) => {
        tuckElbow(m, arm, j === 0 ? -0.55 : -0.18);
        const point = m.getWorldTransform(arm.palm).translation;
        assert.ok(Math.hypot(...point.map((x, k) => x - wrists[j][k])) < 1e-5, 'wrist moved during swivel');
      });
      assert.ok(width() > span + 0.07);
    }
    // Track both elbows through the actual exit, including the last
    // part of the torso turn. The two residents lead with opposite arms.
    const widest = [0, 0], at = [0, 0];
    let separation = 0;
    for (let i = 0; i <= 1.45 * hz; i++) {
      const t = (id === 'alex' ? 6.63 : 7.21) + i / hz;
      const age = 6 + sofaRise(id, i / hz);
      const sample = base + age;
      const pose = seatPose(id, age / 8, 0.622);
      animator.applyAnimation(0, sample);
      const actor = { clip: 'rest', sample, elapsed: t, clock: t, seated: pose.down, fade: 1, focus: initialFocus(), relaxed: 0 };
      followAction(m, arms, actor, undefined, { sit: { cushion: true } });
      seatedConversation(m, arms, id, side, t, t + (id === 'mia' ? 0.34 : -0.34), pose.down);
      carryFreeShoulders(m, arms, actor);
      finishShoulders(m, identity, arms);
      articulateSpine(m, identity, rig);
      const hands = arms.arms.map((arm, j) => {
        const fingers = m.getTransform(arm.palm).data.slice(4, 7).map((x) => -x);
        assert.ok(angle(fingers, arm.lower) < 30, id + ' wrist on rising at ' + t);
        const width = Math.abs(m.getWorldTransform(arm.elbow).translation[0]);
        if (width > widest[j]) {
          widest[j] = width;
          at[j] = i / hz;
        }
        return m.getWorldTransform(arm.palm).translation[1];
      });
      separation = Math.max(separation, Math.abs(hands[1] - hands[0]));
    }
    const lag = (at[1] - at[0]) * (id === 'alex' ? 1 : -1);
    assert.ok(lag >= (id === 'alex' ? 0.1 : 0.05) && lag < 0.24, id + ' elbow delay ' + lag);
    assert.ok(separation > (id === 'alex' ? 0.05 : 0.035) && separation < 0.11, id + ' hand offset ' + separation);
    if (id === 'alex') {
      // As the knees straighten, the trailing hand is still forward.
      const finish = hands(base + 7.24, 1, undefined);
      assert.ok(finish[1][2] - finish[0][2] > 0.075, 'both hands dropped together');
    }
    // Left foot forward, right arm forward. Check displacement relative
    // to the body, excluding the actor's translation out of the seat.
    const stride = hands(base + 8 - 0.43, 1, undefined);
    const standing = hands(base + 8, 1, undefined);
    assert.ok(stride[1][2] > standing[1][2] + 0.025 && stride[0][2] < standing[0][2] - 0.02);
  }
  assert.ok(count > 0 && after < before && after / count < 1);
  assert.ok(smile > (seated ? 0.28 : 0.56) && peak > 0.35 && exit < 0.14);
  assert.ok(previous.every((x) => Math.abs(x) < 0.04));
  assert.ok(start < end);
  return [before / count, after / count, peak, exit];
}
for (const id of ['alex', 'mia'])
  for (const seated of [false, true])
    for (const side of seated ? [-1, 1] : [1]) {
      const rows = [30, 60, 120].map((hz) => check(id, seated, hz, side));
      console.log(
        id,
        seated ? 'sofa ' + side : 'standing',
        'mean angular error at handoff, degrees (head axis, corrected eyes), peak mouth and release',
        rows.map((r) => r.map((x) => +x.toFixed(3)))
      );
      assert.ok(Math.max(...rows.map((r) => r[1])) - Math.min(...rows.map((r) => r[1])) < 1);
    }

// Use actual scene playback. Only one person waves during a greeting.
// Different gesture clocks must never move the shared point of contact.
function exchange(hz, waver, seated = false) {
  const person = (id, x) => ({
    path: [[x, 0, 0]],
    activity: seated ? 'rest' : 'talk',
    facing: seated ? 0 : (-Math.sign(x) * Math.PI) / 2,
    wave: waver === id,
    embrace: !seated,
  });
  const scene = {
    topic: 'morningA',
    sofaChat: seated,
    trips: {
      alex: person('alex', -0.67),
      mia: person('mia', 0.67),
      maple: { path: [[10, 0, 10]], facing: 0, activity: 'wait' },
    },
  };
  let frame = beginScene(scene),
    approach = 0,
    held = 0,
    release = 0;
  const speakers = new Set(),
    blinks = new Set();
  const previous = {},
    gaps = [],
    exits = {};
  for (let i = 0; i < 12.5 * hz; i++) {
    frame = advanceScene(scene, frame, 1 / hz, [15, 0, 15]);
    const a = frame.actors.alex,
      b = frame.actors.mia;
    const who = speakingPerson(scene, frame);
    if (who) speakers.add(who);
    if (!seated) assert.equal(a.clip === 'hug', b.clip === 'hug');
    if (a.clip === 'hug') {
      const gap = Math.abs(a.sample - b.sample);
      assert.equal(a.elapsed, b.elapsed);
      if (a.elapsed < 9.5) approach = Math.max(approach, gap);
      else if (a.elapsed < 11) held = Math.max(held, gap);
      else release = Math.max(release, gap);
      continue;
    }
    if (a.elapsed > 1.7 && a.elapsed < 6.3) {
      const phase = (id, actor) => actor.sample - clips[seated ? 'rest' : id === waver ? 'talkWave' : 'talk'][0] / 60;
      gaps.push(Math.abs(phase('alex', a) - phase('mia', b)));
    }
    const shut = ['alex', 'mia'].filter((id) => eyelids(id, frame.actors[id], scene.trips[id]) > 0.5);
    assert.ok(shut.length < 2);
    if (shut.length) blinks.add(shut[0]);
    for (const id of ['alex', 'mia']) {
      const actor = frame.actors[id];
      if (seated && actor.clip === 'rest' && actor.sample - clips.rest[0] / 60 > 6) exits[id] ??= i / hz;
      if (actor.clip !== 'talk') continue;
      if (previous[id] !== undefined) {
        const rate = (actor.sample - previous[id]) * hz;
        assert.ok(rate > 0.4 && rate < 1.6);
      }
      previous[id] = actor.sample;
    }
  }
  assert.deepEqual([...speakers], ['alex', 'mia']);
  assert.equal(blinks.size, 2);
  if (!seated) assert.ok(approach > 0.13 && release > 0.13 && held < 1e-6);
  else assert.ok(exits.mia - exits.alex > 0.8 && exits.mia - exits.alex < 1.1);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  console.log(hz, seated ? 'sofa' : (waver ?? 'standing'), 'mean pose separation (s)', mean.toFixed(3));
  assert.ok(mean > (seated ? 0.1 : waver ? 0.17 : 0.4));
}
for (const hz of [30, 60, 120]) {
  for (const waver of [undefined, 'alex', 'mia']) exchange(hz, waver);
  exchange(hz, undefined, true);
}

// A player can call either person to join someone already seated.
for (const hz of [30, 60, 120]) {
  for (const lead of [-2.4, -0.87, 0, 0.34, 1.9, 3]) {
    const duration = { alex: 0, mia: 0 };
    for (let i = 0; i < 8 * hz; i++) {
      const t = i / hz;
      const actor = (elapsed) => ({ clip: 'rest', elapsed });
      const actors = { alex: actor(t + Math.max(lead, 0)), mia: actor(t + Math.max(-lead, 0)) };
      const who = speakingPerson({ topic: 'sofaA', sofaChat: true }, { actors });
      if (who) duration[who] += 1 / hz;
    }
    for (const id of ['alex', 'mia']) {
      const [start, end] = lines.seated[id];
      assert.ok(Math.abs(duration[id] - (end - start)) <= 1.01 / hz);
    }
  }
  for (const duration of [0.65, 2.1, 4]) {
    const wake = (person, t) => bedPhase({ person, kind: 'wake', quick: true, duration }, t);
    for (const id of ['alex', 'mia']) {
      assert.equal(wake(id, 0), 8 - 2 * duration);
      assert.equal(wake(id, duration), 8);
      for (let i = 1; i < duration * hz; i++) assert.ok(wake(id, i / hz) > wake(id, (i - 1) / hz));
    }
    assert.ok(wake('mia', duration / 2) - wake('alex', duration / 2) > 0.2 * duration);
  }
  for (const rise of [0, 0.25]) {
    const trip = (x) => ({ path: [[x, 0, 0]], activity: rise ? 'rest' : 'wave', facing: 0, rise });
    const scene = {
      trips: { alex: trip(-1), mia: trip(1), maple: { path: [[10, 0, 10]], facing: 0, activity: 'wait' } },
    };
    let frame = beginScene(scene),
      gap = 0;
    for (let i = 0; i < hz; i++) {
      frame = advanceScene(scene, frame, 1 / hz, [15, 0, 15]);
      const { alex, mia } = frame.actors;
      if (alex.clip === mia.clip) gap = Math.max(gap, Math.abs(alex.sample - mia.sample));
    }
    assert.ok(gap > (rise ? 0.25 : 0.12));
  }
}

// A player-requested rest stretches the four-second hold by 26 seconds.
// At the exit, a clip timestamp fed back as elapsed time used to reverse
// the transfer by more than five clip seconds on every other frame.
for (const hz of [30, 60, 120]) {
  const seat = (x) => ({
    path: [[x, 0, 0]],
    activity: 'rest',
    facing: 0,
    support: [x, 0.62, -0.6],
    errand: { extra: 26 },
  });
  const scene = {
    topic: 'sofaA',
    sofaChat: true,
    trips: { alex: seat(-0.6), mia: seat(0.6), maple: { path: [[10, 0, 10]], facing: 0, activity: 'wait' } },
  };
  let frame = beginScene(scene);
  for (let i = 0; i < 37 * hz && !frame.request; i++) {
    const before = frame;
    frame = advanceScene(scene, frame, 1 / hz, [15, 0, 15]);
    for (const id of ['alex', 'mia']) {
      const current = frame.actors[id],
        prior = before.actors[id];
      if (current.clip !== 'rest' || prior.clip !== 'rest') continue;
      const step = current.sample - prior.sample;
      // Alex's quicker approach peaks at 1 + .18 * 1.5 / .76.
      // On exit the steepest curve adds .13 * 1.5 / .82.
      const speed = current.elapsed < 1.8 ? 1.36 : current.exitAge ? 1.24 : 1;
      assert.ok(step >= -1e-6 && step <= speed / hz + 1e-6, id + ' seat transfer ' + step);
    }
  }
  assert.ok(frame.actors.alex.done && frame.actors.mia.done);

  // The resident whose partner is redirected may already have waited
  // longer than the original 34 s. The actual pose still owns the exit.
  const split = { ...scene, sofaChat: false, topic: undefined, continuing: { mia: true } };
  // The new destination is far away. The listener must keep moving
  // through her own rest instead of waiting for Alex to finish his walk.
  const leaving = {
    ...split,
    trips: {
      ...split.trips,
      alex: {
        path: [
          [-1, 0, 0],
          [-1, 0, 12],
        ],
        activity: 'stretch',
        facing: 0,
      },
    },
  };
  frame = beginScene(leaving);
  Object.assign(frame.actors.mia, {
    ready: true,
    clip: 'rest',
    seated: 1,
    elapsed: 12,
    sample: clips.rest[0] / 60 + 3.2,
  });
  const start = frame.actors.mia.sample;
  for (let i = 0; i < hz; i++) frame = advanceScene(leaving, frame, 1 / hz, [15, 0, 15]);
  assert.ok(frame.actors.mia.sample > start + 0.1);
  assert.equal(frame.actors.mia.extension, 0);

  // Interrupt at different stages of descent. The continuing actor's
  // visible position must match the uninterrupted version frame for frame.
  const halfway = {};
  frame = beginScene(scene);
  for (let i = 0; i < 2.2 * hz; i++) {
    const before = frame;
    frame = advanceScene(scene, frame, 1 / hz, [15, 0, 15]);
    for (const id of ['alex', 'mia']) {
      const current = frame.actors[id];
      if (current.seated >= 0.5) halfway[id] ??= i / hz;
      if (current.seated <= 0 || current.seated >= 1) continue;
      const solo = { ...split, continuing: { [id]: true } };
      const interrupted = advanceScene(solo, beginScene(solo, before), 1 / hz, [15, 0, 15]);
      const point = (actor) => residentPoint(scene.trips[id], actor, id);
      assert.deepEqual(point(interrupted.actors[id]), point(current));
    }
  }
  assert.ok(halfway.mia - halfway.alex > 0.39);

  // Divert the sitter herself. Preserve the downward momentum, cross
  // zero once, then accelerate upward instead of flipping in one frame.
  for (const id of ['alex', 'mia']) {
    const trip = { ...scene.trips[id], rise: 1.24 / 8, riseMomentum: 1 };
    const reversal = { ...split, continuing: {}, trips: { ...scene.trips, [id]: trip } };
    frame = beginScene(reversal);
    const heights = [];
    for (let i = 0; i < 0.32 * hz; i++) {
      frame = advanceScene(reversal, frame, 1 / hz, [15, 0, 15]);
      heights.push(residentPoint(trip, frame.actors[id], id)[1]);
    }
    const bottom = heights.indexOf(Math.min(...heights));
    assert.ok(Math.abs((bottom + 1) / hz - (id === 'mia' ? 0.17 : 0.12)) <= 1 / hz);
    assert.ok(heights[0] > heights[bottom] && heights.at(-1) > heights[bottom]);
  }

  // A second order just before the first sitter would get up. Only
  // the breathing part of the clip may loop, with no foot transfer.
  const independent = {
    ...scene,
    trips: {
      ...scene.trips,
      alex: { ...scene.trips.alex, errand: { extra: 26, task: { person: 'alex', action: 'rest' } } },
      mia: { ...scene.trips.mia, errand: { extra: 26, task: { person: 'mia', action: 'rest' } } },
    },
  };
  // Even if both breathing loops finish on one frame, only one person
  // should get up. Their exit curves should take different paths.
  frame = beginScene(independent);
  for (const actor of [frame.actors.alex, frame.actors.mia]) {
    Object.assign(actor, { ready: true, clip: 'rest', seated: 1, elapsed: 40, sample: clips.rest[0] / 60 + 6 });
  }
  const firstRise = {},
    midRise = {};
  for (let i = 0; i < 3 * hz; i++) {
    frame = advanceScene(independent, frame, 1 / hz, [15, 0, 15]);
    for (const id of ['alex', 'mia']) {
      const actor = frame.actors[id];
      if (actor.exitAge > 0) firstRise[id] ??= i / hz;
      if (actor.exitAge >= 0.7) midRise[id] ??= actor.seated;
    }
  }
  assert.ok(Math.abs(firstRise.alex - firstRise.mia) > 0.7);
  assert.ok(midRise.alex - midRise.mia > 0.3);
  for (const id of ['alex', 'mia']) {
    frame = beginScene(independent);
    const base = clips.rest[0] / 60;
    Object.assign(frame.actors[id], {
      ready: true,
      clip: 'rest',
      seated: 1,
      elapsed: 31.9,
      sample: base + 2 + (4 * (31.9 - 2)) / 30,
    });
    const samples = [];
    for (let i = 0; i < 40 * hz && !frame.actors[id].done; i++) {
      const prior = frame.actors[id];
      frame = advanceScene(independent, frame, 1 / hz, [15, 0, 15]);
      const actor = frame.actors[id];
      if (actor.done) break;
      assert.ok(Math.abs(actor.sample - prior.sample) <= (actor.exitAge ? 1.24 : 1.05) / hz);
      if (i < 25 * hz) {
        assert.equal(actor.seated, 1);
        samples.push(actor.sample - base);
        if (samples.length === 2 * hz) {
          assert.ok(Math.min(...samples) > 4 && Math.max(...samples) <= 6);
          assert.ok(Math.max(...samples) - Math.min(...samples) > 0.3);
          samples.length = 0;
        }
      }
    }
    assert.ok(frame.actors[id].done);
  }

  frame = beginScene(split);
  Object.assign(frame.actors.mia, {
    ready: true,
    clip: 'rest',
    seated: 1,
    elapsed: 37.4,
    sample: clips.rest[0] / 60 + 5.973,
  });
  for (let i = 0; i < 3 * hz && !frame.actors.mia.done; i++) {
    const prior = frame.actors.mia;
    frame = advanceScene(split, frame, 1 / hz, [15, 0, 15]);
    const now = frame.actors.mia;
    if (now.done) assert.ok(prior.sample >= clips.rest[1] / 60 - 1.01 / hz);
    else assert.ok(now.sample >= prior.sample && now.sample - prior.sample <= (now.exitAge ? 1.24 : 1.01) / hz);
  }
  assert.ok(frame.actors.mia.done);
}
