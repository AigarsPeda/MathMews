/** Check actual GLB joints after native-style blending and foot placement. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const { seatPose } = load('@/utils/household-steps');
const { bendWeight, garmentWeights, jointFolds, nightLayers } = load('@/utils/native-household-cloth');
const { blendFingers, eyelids, fingerWeights, followAction, invitePlayer, lookIntoTurn, quietPosture } = load(
  '@/utils/native-household-gestures'
);
const { clearWaist, climbPosture, braceOnSeat, householdArms, reachHouseholdProps } = load(
  '@/utils/native-household-arms'
);
const { feetForPose, householdLegs, plantHouseholdFeet, supportedFeet, residentRise } = load(
  '@/utils/native-household-legs'
);
const { beginScene, advanceScene, residentPoint } = load('@/utils/household-motion');
const { propsAt, handTargets } = load('@/utils/household-props');
const { householdFloor, facingPoint } = load('@/utils/household');
const { furnishing } = load('@/utils/household-routine');
const { fridgeDoorGeometry, fridgeDoorSweepDistance, fridgeHandle } = load('@/utils/native-fridge');
const { FLOOR_Y, NATIVE_MODEL_CATALOG } = load('@/utils/native-room-geometry');
const clips = load('@/constants/household-clips.json');
const { seat, bite, walk, unit } = load('@/constants/household-gaits.json');
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const point = (m, x = 0, y = 0, z = 0) => [0, 1, 2].map((k) => m[12 + k] + m[k] * x + m[k + 4] * y + m[k + 8] * z);
const floor = (x, z) => [x, FLOOR_Y, z];
const cat = floor(20, 20);

// Babel captures helpers in declaration order. Calling the TypeScript
// functions alone will not catch an undefined helper on Filament's thread.
const localRequire = createRequire(import.meta.url);
for (const name of [
  'household-steps',
  'household-attention',
  'household-bedtime',
  'household-traffic',
  'household-performance',
  'household-invitation',
  'native-household-gestures',
  'native-household-legs',
  'native-household-arms',
  'household-fabric',
  'native-household-cloth',
  'household-props',
]) {
  const compiled = transformFileSync('utils/' + name + '.ts', { caller: { name: 'metro', platform: 'ios' } });
  const exports = {};
  vm.runInNewContext(compiled.code, {
    exports,
    require: (id) => (id.startsWith('@/') ? load(id) : localRequire(id)),
    global: { Error },
  });
  for (const fn of Object.values(exports)) {
    for (const [member, value] of Object.entries(fn.__closure ?? {}))
      assert.notEqual(value, undefined, name + '.' + member);
  }
  if (name === 'household-steps') {
    // At rest the player omits the optional turn phase. Run the
    // serialized fallback without access to the module's globals.
    const fn = exports.turnFeet;
    const native = vm.runInNewContext('(' + fn.__initData.code + ')');
    const rest = { start: 0, angle: 0, t: 0 };
    // The bend should reach the joint before the fabric gathers, then
    // release without leaving a permanent crease, even on a slow device.
    for (const hz of [30, 60, 120]) {
      const flex = jointFolds(1, [0, 0], 1 / hz, 0.09);
      assert.ok(flex[0] > flex[1] && flex[1] > 0);
      assert.equal(flex[2], 1);
      const opening = jointFolds(0, flex, 1 / hz, 0.09);
      assert.ok(opening[2] > 0 && opening[2] < 1);
      let loose = jointFolds(0, [1, 0.54], 1 / hz, 0.09);
      assert.equal(loose[2], 0);
      assert.ok(loose[0] > 1 - flex[0] && loose[1] > 0.5);
      for (let n = 1; n < hz; n++) loose = jointFolds(0, loose, 1 / hz, 0.09);
      assert.ok(loose.every((v) => v >= 0 && v < 0.002));
    }

    for (const id of ['alex', 'mia']) {
      assert.deepEqual(
        Array.from(native.call(fn, id, rest), (foot) => ({ ...foot })),
        Array.from(fn(id, rest), (foot) => ({ ...foot }))
      );
    }
  }
}

// Drive a controlled start and stop in both directions. The cloth on the
// trailing side goes out first, then the opposite side catches up.
const { hemMotion, quiltMotion } = load('@/utils/household-fabric');
function testSway(hz, direction, knit, night, turn = 0) {
  const dt = 1 / hz,
    history = {},
    peak = [0, 0, 0, 0];
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const at = (x) => ({ data: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, c * x, 1, -s * x, 1] });
  let last;
  for (let i = 0; i <= hz * 2; i++) {
    const phase = Math.min(1, Math.max(0, i / hz - 0.2) * 1.5);
    const x = direction * 0.36 * (0.5 - 0.5 * Math.cos(Math.PI * phase));
    last = hemMotion(at(x), history, dt, knit, night, 0);
    for (let k = 0; k < 4; k++) peak[k] = Math.max(peak[k], last[k]);
  }
  assert.ok(
    last.every((w) => w < 0.001),
    'residual hem motion'
  );
  const moved = hemMotion(at(3), history, dt, knit, night, 0);
  assert.ok(
    moved.every((w) => w === 0),
    'spurious motion on teleport'
  );
  hemMotion(at(3.1), history, dt, knit, night, 0);
  assert.ok(
    hemMotion(at(3.1), history, 0.3, knit, night, 0).every((w) => !w),
    'residual impulse after pause'
  );
  return peak;
}
const rates = [15, 30, 60, 120];
const peaks = [],
  lifts = [];
for (const hz of rates) {
  const right = testSway(hz, 1, true, false);
  const left = testSway(hz, -1, true, false);
  const turned = testSway(hz, 1, true, false, 1.27);
  const coat = testSway(hz, 1, false, false);
  const cotton = testSway(hz, 1, false, true);
  peaks.push(Math.max(...right) * 35);

  assert.ok(right[3] > 0.08 && right[1] > 0.08 && right[0] > 0 && right[0] < right[3] * 0.5);
  assert.ok(Math.max(...coat) < Math.max(...right) && Math.max(...right) < Math.max(...cotton));
  assert.ok(Math.abs(right[1] - left[3]) < 0.00001);
  assert.ok(turned.every((v, k) => Math.abs(v - right[k]) < 0.00001));
  // Measure a normal pull and a sharp tug at the slack limit. Both
  // must return to the fitted surface after release.
  for (const duration of [1.16, 0.625]) {
    const history = {};
    let lift = 0;
    for (let i = 0; i <= hz * 2; i++) {
      const t = Math.min(1, i / hz / duration);
      const open = t * t * (3 - 2 * t);
      const padding = quiltMotion([1 - open, 4 * open * (1 - open), 0, 0, 0, 0, 0], false, history, 1 / hz);
      assert.ok(padding.every((x) => x >= 0 && x <= 1));
      lift = Math.max(lift, ...padding);
      if (i === 2 * hz)
        assert.ok(
          padding.every((x) => x === 0),
          'quilt never settles'
        );
    }
    if (duration === 1.16) {
      lifts.push(lift * 70);
      assert.ok(lift > 0.1 && lift < 1);
    } else assert.equal(lift, 1);
  }
}
assert.ok(Math.max(...peaks) - Math.min(...peaks) < 1.5, 'frame-dependent hem motion ' + peaks);
assert.ok(Math.max(...lifts) - Math.min(...lifts) < 1, 'frame-dependent quilt motion ' + lifts);

enableActorCrossfade();
for (const id of ['alex', 'mia']) {
  const suffix = id === 'alex' ? '' : '.001';
  const { asset, transforms, rootEntity, animator } = openAnimatedModel('assets/3d/household/' + id + '.glb');
  const rig = householdLegs(asset, transforms, suffix);
  const arms = householdArms(asset, transforms, suffix);
  assert.ok(rig && arms);
  const identity = transforms.createIdentityMatrix();
  const world = (name) => transforms.getWorldTransform(asset.getFirstEntityByName(name + suffix)).data;
  function apply(sample, at = floor(0, 0), heading = 0, actor) {
    animator.applyAnimation(0, sample);
    if (actor?.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
    if (actor?.feet) plantHouseholdFeet(transforms, identity, rig, actor.feet, actor);
    transforms.setTransform(rootEntity, identity.rotate(heading, [0, 1, 0]).translate(at));
  }
  const hands = () => ['Cup', 'Palm-1'].map((n) => point(world(n)));
  const feet = () => ['Foot-1', 'Foot1'].map((n) => point(world(n), 0, -18));
  apply(0);
  const standing = feet();
  const standingHip = point(world('Body'))[1];
  // The straight GLB loop must already plant without native correction.
  // Check heel strike, toe release and the interpolated frames in between.
  for (const name of ['walk', 'carry']) {
    for (const [first, last, edge] of [
      [-3, 27, -13.9],
      [6, 39, 47.55],
    ]) {
      let anchor;
      for (let i = first; i <= last; i++) {
        apply((clips[name][0] + ((i + 60) % 60)) / 60, floor(0, (i * walk.stride) / 60));
        const contact = point(world('Foot1'), 0, -18, edge);
        anchor ??= contact;
        if (i >= 0 && i <= 36) assert.ok(Math.abs(contact[1] - FLOOR_Y) < 0.0015);
        assert.ok(
          Math.hypot(anchor[0] - contact[0], anchor[2] - contact[2]) < 0.0015,
          id + ' ' + name + ' slipping edge'
        );
      }
    }
  }
  apply(clips.take[1] / 60);
  const hold = hands();
  for (const name of [
    'phone',
    'photo',
    'sweep',
    'water',
    'book',
    'read',
    'sketch',
    'serve',
    'coffee',
    'throw',
    'turnCarry',
  ]) {
    for (const frame of clips[name]) {
      apply(frame / 60);
      hands().forEach((p, j) => assert.ok(distance(p, hold[j]) < 0.001, id + ' lost grip at ' + name + ' ' + frame));
    }
  }
  for (const name of ['take', 'lower', 'throw', 'hug', 'wave', 'stretch']) {
    const [start, end] = clips[name];
    let lift = 0;
    for (let i = start; i <= end; i++) {
      apply(i / 60);
      const [support, free] = feet();
      assert.ok(distance(support, standing[0]) < 0.001, id + ' support moved in ' + name);
      if (name !== 'hug') assert.ok(distance(free, standing[1]) < 0.001, id + ' free foot moved in ' + name);
      else {
        assert.ok(free[1] > FLOOR_Y - 0.001);
        lift = Math.max(lift, free[1] - FLOOR_Y);
        if (i === (start + end) / 2) assert.ok(Math.abs(point(world('Body'))[2] - 0.34) < 0.001);
      }
    }
    if (name === 'hug') assert.ok(lift > 0.05);
  }
  // Keep the rise and fall of the arms continuous, especially as
  // the legs launch and land and when the waving hand returns.
  for (const [name, limit] of [
    ['jump', 0.11],
    ['wave', 0.055],
    ['talkWave', 0.055],
  ]) {
    const [start, end] = clips[name];
    apply(start / 60);
    let previous = hands();
    for (let frame = start + 1; frame <= end; frame++) {
      apply(frame / 60);
      const palms = hands();
      palms.forEach((v, j) => assert.ok(distance(v, previous[j]) < limit, id + ' wrist jump in ' + name + ' ' + frame));
      previous = palms;
    }
  }
  const waiting = (x) => ({ path: [floor(x, 0)], facing: 0, activity: 'wait' });
  const sceneFor = (trip) => ({ trips: { alex: waiting(-8), mia: waiting(8), maple: waiting(12), [id]: trip } });
  // Stop with one shoe on the edge of a rug, then reach for the shelf.
  // Losing support when turnFeet stops would straighten the knee instantly.
  {
    const p = floor(0, 0);
    const rugs = [
      { position: floor(1, 0), height: FLOOR_Y + 0.075, centerX: 0, centerZ: 0, halfX: 1, halfZ: 1, cos: 1, sin: 0 },
    ];
    const trip = { activity: 'shelf', path: [p], facing: 0, shelfEdge: [-0.148, 1.18, 0.2] };
    const scene = sceneFor(trip);
    let frame = beginScene(scene);
    let lastKnee,
      lastWrist,
      touches = 0;
    for (let i = 0; i < 180; i++) {
      frame = advanceScene(scene, frame, 1 / 60, cat);
      const actor = frame.actors[id];
      const rise = residentRise(actor, p, rugs);
      const at = [0, FLOOR_Y + rise, 0];
      const stance = feetForPose(actor, p, rise, rugs, arms.stance);
      assert.ok(stance, id + ' lost rug support at shelf');
      apply(actor.sample, at, actor.heading, { ...actor, feet: stance });
      const target = handTargets(trip, actor, {});
      if (target) reachHouseholdProps(transforms, identity, arms, rig, target, at, actor.heading, stance);
      const [left, right] = feet();
      const knee = point(world('Shin1'));
      const wrist = hands()[1];
      assert.ok(right[1] - left[1] > 0.06, id + ' evened out the two support heights');
      assert.ok(wrist[2] < 0.27, id + ' hand through shelf ' + i);
      if (lastKnee) assert.ok(distance(lastKnee, knee) < 0.01, id + ' knee snap at shelf ' + i);
      if (lastWrist) assert.ok(distance(lastWrist, wrist) < 0.055, id + ' hand snap at shelf ' + i);
      if (target?.leftWeight === 1) {
        assert.ok(distance(wrist, trip.shelfEdge) < 0.005, id + ' missed shelf');
        touches++;
      }
      lastKnee = knee;
      lastWrist = wrist;
    }
    assert.ok(touches > 60);
  }
  // Sample the fitted stride as displayed, including the first step and
  // the change from an extended leg at contact to a loaded, flat sole.
  const corridor = sceneFor({ activity: 'look', facing: 0, path: [floor(0, 0), floor(0, 3.7)] });
  let strideState = beginScene(corridor);
  const headHeights = [];
  let strikes = 0,
    drift = 0,
    firstSwing;
  const planted = [];
  const extension = [0, 0];
  const lastKnee = [],
    lastVelocity = [];
  let kneeAcceleration = 0;
  for (let frame = 1; frame <= 240; frame++) {
    strideState = advanceScene(corridor, strideState, 1 / 60, cat);
    const actor = strideState.actors[id];
    apply(actor.sample, actor.position, actor.heading, actor);
    followAction(transforms, arms, actor);
    clearWaist(transforms, arms, actor);
    if (!firstSwing && actor.feet?.some((foot) => foot.lift > 1)) {
      firstSwing = actor.feet[0].lift > actor.feet[1].lift ? -1 : 1;
    }
    if (frame < 60) continue;
    headHeights.push(point(world('Head'))[1]);
    for (const [j, side] of [-1, 1].entries()) {
      assert.ok(
        transforms.getTransform(rig.legs[j].knee).data[5] < Math.cos(0.135),
        id + ' locked knee on stride ' + frame
      );
      assert.ok(
        transforms.getTransform(arms.arms[j].elbow).data[5] < Math.cos(0.06),
        id + ' locked elbow on stride ' + frame
      );
      const phase = (actor.phase + (side < 0 ? 0.5 : 0)) % 1;
      const ankle = point(world('Foot' + side));
      // A planted shoe can still leave the whole stride in front of the
      // pelvis. The knee must pass behind its own hip on both sides.
      const offset = point(world('Shin' + side))[2] - point(world('Thigh' + side))[2];
      if (phase > 0.45 && phase < 0.56) extension[j] = Math.max(extension[j], -offset);
      if (lastKnee[j] !== undefined) {
        const velocity = (offset - lastKnee[j]) * 60;
        if (lastVelocity[j] !== undefined)
          kneeAcceleration = Math.max(kneeAcceleration, Math.abs(velocity - lastVelocity[j]) * 60);
        lastVelocity[j] = velocity;
      }
      lastKnee[j] = offset;
      if (phase > 0.98) {
        assert.ok(ankle[2] > point(world('Shin' + side))[2] + 0.02, id + ' landing with a tucked foot');
        strikes++;
      }
      if (phase >= 0.11 && phase <= 0.44) {
        planted[j] ??= ankle;
        drift = Math.max(drift, distance(ankle, planted[j]));
      } else planted[j] = undefined;
    }
  }
  const bob = Math.max(...headHeights) - Math.min(...headHeights);
  assert.ok(
    extension.every((v) => v > 0.025 && v < 0.07),
    id + ' missing trailing leg ' + extension
  );
  assert.ok(kneeAcceleration < 27, id + ' abrupt reversal of the knee ' + kneeAcceleration);
  assert.equal(firstSwing, id === 'mia' ? -1 : 1);
  assert.ok(strikes >= 5 && drift < 0.0015, id + ' missing or sliding stance');
  assert.ok(bob > 0.018 && bob < 0.036, id + ' vertical head travel ' + bob);
  console.log(
    id,
    '3.7 m walk, head travel',
    (bob * 1000).toFixed(1),
    'mm, stance drift',
    (drift * 1000).toFixed(2),
    'mm, knee behind hip',
    extension.map((d) => (d * 1000).toFixed(1)).join('/'),
    'mm, peak fore-aft knee acceleration relative to hip',
    kneeAcceleration.toFixed(1),
    'm/s²'
  );
  // Drive the hem with the rendered thighs. Both sides lift in turn
  // during a stride and gather together when the legs come up to sit.
  const garment = {
    chest: arms.chest,
    release: id === 'mia' ? 0.094 : 0.068,
    drape: true,
    gather: true,
    loose: true,
    knit: id === 'mia',
    shoulders: arms.arms.map((arm) => arm.shoulder),
  };
  const momentum = { speed: 0 };
  // The sleeve must respond to a relaxed swing before the elbow is
  // tightly bent. Both ends of the compression range remain unchanged.
  assert.equal(bendWeight(1), 0);
  assert.ok(bendWeight(Math.cos(0.55)) > 0.1);
  assert.equal(bendWeight(Math.cos(2.1)), 1);
  let weights = [];
  const folds = [],
    gathers = [];
  const drop = [],
    twist = [],
    knee = [];
  const span = distance(point(world('Thigh1')), point(world('Thigh-1')));
  let opposed = 0;
  for (let frame = 0; frame < 120; frame++) {
    apply((clips.walk[0] + (frame % 60)) / 60);
    weights = garmentWeights(transforms, garment, rig, weights, 1 / 60, momentum);
    folds.push(weights[0] - weights[2]);
    gathers.push(weights[9] - weights[10]);
    assert.equal(weights.length, 16);
    assert.ok(weights.every((w) => w >= 0 && w <= 1));
    assert.equal(weights[7] * weights[8], 0);
    twist.push(weights[8] - weights[7]);
    knee.push(bendWeight(transforms.getTransform(rig.legs[0].knee).data[5]));
    const right = point(world('Thigh1')),
      left = point(world('Thigh-1'));
    assert.ok(Math.abs(distance(right, left) - span) < 0.0002, id + ' hips stretched');
    const tilt = right[1] - left[1];
    const shoulders = point(world('Sleeve1'))[1] - point(world('Sleeve-1'))[1];
    drop.push(tilt);
    if (tilt * shoulders < 0) opposed++;
    assert.ok(weights[1] < 0.02 && weights[3] < 0.02);
  }
  assert.ok(Math.max(...gathers) > 0.18 && Math.min(...gathers) < -0.18, id + ' missing alternating side folds');
  assert.ok(Math.max(...folds) > 0.65 && Math.min(...folds) < -0.65);
  assert.ok(Math.max(...drop) > 0.008 && Math.min(...drop) < -0.008 && opposed > 90, id + ' lost weight transfer');
  assert.ok(Math.max(...twist) > 0.65 && Math.min(...twist) < -0.65, id + ' rigid waist');
  assert.ok(Math.max(...knee) > 0.18 && Math.min(...knee) < 0.01, id + ' knee fold');
  for (const name of ['wave', 'stretch']) {
    apply((clips[name][0] + clips[name][1]) / 120);
    const seam = garmentWeights(transforms, garment, rig, [], 1 / 60, { speed: 0 });
    const reaching = id === 'alex' ? 6 : 5;
    assert.ok(seam[reaching] > 0.6 && seam[11 - reaching] < 0.04, id + ' shoulder seam in ' + name);
  }
  const layers = nightLayers(asset, suffix, id === 'mia' ? 'Pullover surface' : 'Blazer surface');
  assert.equal(layers?.pairs.length, 14);
  assert.equal(layers.pairs.filter((p) => p.skinned).length, 4);
  // The brush is driven by its handle, while its bristles have to stay
  // at the lips. Replay all three basins, including a raised rug.
  for (const [name, scale, depth, side, rise, front] of [
    ['bathroomSpaVanity', 0.79, 0.748, 0.425, 0.0556, 0],
    ['bathroomWcFurniture', 0.914, 0.672, 0.222, 0, Math.PI / 2],
    ['bathroomDoubleVanity', 0.9, 0.667, 0.567, 0, -0.62],
  ]) {
    const fixture = { name, scale, front, position: floor(1, 1) };
    const goal = facingPoint(fixture.position, front, depth, side);
    const station = { fixture, goal };
    const night = { kind: 'brush', station, duration: id === 'mia' ? 19.9 : 18.6, person: id };
    const trip = { activity: 'stretch', path: [goal], facing: front + Math.PI, errand: { night } };
    const scene = sceneFor(trip);
    scene.inventory = { stations: { beds: {}, basin: station }, locations: {}, food: {} };
    let frame = beginScene(scene);
    const at = [goal[0], goal[1] + rise, goal[2]];
    let last,
      sleeveMotion = { speed: 0 },
      fold = [],
      maxDrape = 0,
      strokes = 0,
      grips = 0,
      streams = 0,
      running = false;
    for (let i = 0; i < night.duration * 60 + 2; i++) {
      frame = advanceScene(scene, frame, 1 / 60, cat);
      const actor = frame.actors[id],
        t = actor.elapsed / night.duration;
      apply(actor.sample, at, actor.heading, actor);
      const { result, appliance } = propsAt(scene, frame, { [id]: rise });
      const brush = result[id === 'mia' ? 'BrushMia' : 'BrushAlex'];
      const target = handTargets(trip, actor, result);
      if (target) reachHouseholdProps(transforms, identity, arms, rig, target, at, actor.heading);
      fold = garmentWeights(transforms, garment, rig, fold, 1 / 60, sleeveMotion);
      maxDrape = Math.max(maxDrape, fold[4]);
      if (appliance.rinse && !running) streams++;
      running = appliance.rinse;
      const [right, left] = hands();
      const lip = point(world('Head'), 0, id === 'mia' ? 10.5 : 8, 34);
      const elbows = ['Forearm1', 'Forearm-1'].map((n) => point(world(n)));
      const joints = [right, left, ...elbows, lip];
      const label = id + ' ' + name + ' frame ' + i;
      if (name === 'bathroomWcFurniture') {
        const depth =
          (right[0] - fixture.position[0]) * Math.sin(front) + (right[2] - fixture.position[2]) * Math.cos(front);
        if (depth < 0.324) assert.ok(right[1] > 1.169, label + ' wrist through basin rim');
      }
      if (last) joints.forEach((v, j) => assert.ok(distance(v, last[j]) < 0.066, label + ' sudden joint motion ' + j));
      const phase = Math.min(t, 1 - t);
      if (phase >= 0.07 && phase <= 0.35) {
        // A planted foot alone did not catch both knees locking while
        // the hips tipped forward or a head snap on releasing the tap.
        for (const { knee } of rig.legs) {
          const cosine = transforms.getTransform(knee).data[5];
          assert.ok(cosine < 0.99 && cosine > 0.91, label + ' locked or overbent knee');
        }
        assert.ok(
          feet().every((foot) => Math.abs(foot[1] - at[1]) < 0.001),
          label + ' lost floor support'
        );
        assert.ok(distance(lip, last[4]) < 0.02, label + ' sudden head movement at tap');
      }
      last = joints;
      if (t >= 0.07 && t <= 0.93) {
        assert.ok(distance(left, brush.p) < 0.006, label + ' lost handle');
        assert.ok(
          elbows.every((p) => p[1] < lip[1]),
          label + ' elbow above mouth'
        );
        grips++;
      }
      if (target?.weight === 1) {
        assert.ok(distance(right, target.right) < 0.006, label + ' missed mixer');
        const across = (a, b) => (a[0] - b[0]) * Math.cos(front) - (a[2] - b[2]) * Math.sin(front);
        assert.ok(across(left, right) > 0.06 && across(elbows[1], elbows[0]) > 0.2, label + ' crossed arms');
      }
      if (t >= 0.43 && t <= 0.57) {
        const handle = identity.rotate(brush.pitch, [1, 0, 0]).rotate(brush.yaw, [0, 1, 0]).translate(brush.p);
        const error = distance(point(handle.data, 0, 0.134, -0.013), lip);
        assert.ok(error < 0.02, label + ' bristles to mouth ' + error);
        assert.equal(running, false);
        strokes++;
      }
    }
    assert.ok(strokes > 145 && grips > 930);
    assert.equal(streams, 2);
    assert.equal(running, false);
    assert.ok(maxDrape > 0.3 && fold[4] < 0.01);
  }
  // One hand stays on the book while the other supports the climb.
  const inset = id === 'mia' ? 0.18 : 0.2;
  const travel = 0.33 + inset;
  const support = [0, 0.986, 0];
  const trip = {
    activity: 'book',
    support,
    facing: Math.PI / 2,
    path: [floor(travel, 0)],
    sit: { travel, step: 0.18, roll: 0, climb: { inset, rise: support[1] + seat.hip - standingHip } },
    carrying: true,
    errand: { item: 'Book' },
  };
  apply((clips.rest[0] + clips.rest[1]) / 120, floor(0, 0), 0, seatPose(id, 0.5, support[1], trip.sit));
  for (let i = 0; i < 15; i++) {
    weights = garmentWeights(transforms, garment, rig, weights, 1 / 60, momentum);
    assert.ok(weights[0] + weights[1] <= 1 && weights[2] + weights[3] <= 1);
  }
  assert.ok(weights[1] > 0.97 && weights[3] > 0.97);
  const story = sceneFor(trip);
  story.inventory = { locations: { Book: id }, food: {} };
  let reading = beginScene(story),
    loaded = 0,
    lastPalm;
  for (let i = 0; i < 1650 && !reading.request; i++) {
    reading = advanceScene(story, reading, 1 / 60, cat);
    const actor = reading.actors[id];
    if (!actor.brace) {
      lastPalm = undefined;
      continue;
    }
    const p = residentPoint(trip, actor, id);
    apply(actor.sample, p, actor.heading, actor);
    climbPosture(transforms, arms, actor.brace);
    const targets = handTargets(trip, actor, propsAt(story, reading).result);
    reachHouseholdProps(transforms, identity, arms, rig, targets, p, actor.heading);
    braceOnSeat(transforms, arms, rig, p, actor.heading, support, inset, actor.brace, true);
    const [right, left] = hands();
    if (lastPalm) assert.ok(distance(lastPalm, left) < 0.052, id + ' jump ' + i + ' ' + distance(lastPalm, left));
    lastPalm = left;
    assert.ok(distance(right, targets.right) < 0.005, id + ' book grip');
    if (actor.brace === 1) {
      loaded++;
      assert.ok(Math.abs(left[1] - support[1] - 0.027) < 0.003, id + ' missing support');
    }
  }
  assert.ok(loaded > 150 && reading.request === 'next');
  // Short moves from rest, with both hands free or already holding a
  // prop. Include the first frame back in the standing clip: a locked
  // shoe alone cannot detect an IK knee popping straight at that join.
  const approaches = [];
  for (const length of [0.09, 0.18, 0.27, 0.36, 0.54]) {
    for (const bearing of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      approaches.push([length, bearing, 0]);
    }
  }
  for (const sign of [-1, 1]) {
    for (const length of [0.09, 0.25, 0.37]) {
      approaches.push([length, sign * 1.9, sign * 0.84], [length, -sign * 2.1, sign * 1.46]);
    }
    for (const degrees of [12, 35, 75, 94, 98, 135, 164, 179]) {
      approaches.push([0, 0, (sign * degrees * Math.PI) / 180]);
    }
    approaches.push([0.33, sign * 0.25, sign * 1.45]);
  }
  let worstJoin = 0;
  let worstSlide = 0;
  for (const [index, [length, bearing, facing]] of approaches.entries()) {
    const start = floor(0, 0);
    const goal = facingPoint(start, bearing, length);
    const path = length ? [start, goal] : [start];
    const scene = sceneFor({ path, facing, activity: 'look', carrying: index % 2 === 1 });
    const label = id + ' travel ' + length + ' m at ' + bearing + ' facing ' + facing;
    let state = beginScene(scene);
    state.actors[id].heading = 0;
    let turn = 0,
      rate = 0;
    const airborne = [false, false],
      lifts = [0, 0];
    let sway = 0;
    const knees = () => ['Shin-1', 'Shin1'].map((name) => point(world(name)));
    const soles = () =>
      ['Foot-1', 'Foot1'].map((name) => [-13.9, 0, 21, 47.55].map((z) => point(world(name), 0, -18, z)));
    apply(state.actors[id].sample);
    let lastKnees = knees(),
      lastSoles = soles();
    for (let frame = 0; frame < 240 && !state.actors[id].ready; frame++) {
      const prev = state.actors[id];
      state = advanceScene(scene, state, 1 / 60, cat);
      const actor = state.actors[id];
      apply(actor.sample, actor.position, actor.heading, actor);
      sway = Math.max(sway, Math.abs(transforms.getTransform(rig.body).translation[0] * unit));
      const step = actor.heading - prev.heading;
      const nextRate = step * 60;
      turn += Math.abs(step);
      assert.ok(Math.abs(nextRate) < 2.2 && Math.abs(nextRate - rate) < 0.28, label + ' abrupt yaw');
      rate = nextRate;
      const now = soles(),
        bent = knees();
      const low = (p) => Math.abs(p[1] - FLOOR_Y) < 0.00001;
      assert.ok(now.flat().some(low), label + ' airborne');
      for (const [j, shoe] of now.entries()) {
        const up = shoe.every((p) => p[1] > FLOOR_Y + 0.004);
        if (up && !airborne[j]) lifts[j]++;
        airborne[j] = up;
        if (actor.ready || !frame) worstJoin = Math.max(worstJoin, distance(bent[j], lastKnees[j]));
        for (const [k, p] of shoe.entries()) {
          assert.ok(p[1] >= FLOOR_Y - 0.0001, label + ' sole below floor');
          assert.ok(
            now[1 - j].every((q) => distance(p, q) > 0.09),
            label + ' crossed shoes'
          );
          if (low(p) && low(lastSoles[j][k])) worstSlide = Math.max(worstSlide, distance(p, lastSoles[j][k]));
        }
      }
      lastKnees = bent;
      lastSoles = now;
    }
    const actor = state.actors[id];
    assert.ok(actor.ready && distance(actor.position, goal) < 0.0001, label + ' missed target');
    assert.ok(Math.abs(actor.heading - facing) < 0.001 && turn < Math.abs(facing) + 0.03, label + ' extra rotation');
    if (!facing && length < 0.4) {
      assert.deepEqual(lifts, [1, 1], label + ' extra step');
      assert.ok(state.seconds > 0.5 && state.seconds < 1.1, label + ' step timing ' + state.seconds);
      if (length === 0.09) assert.ok(sway > 0.006 && sway < 0.014, label + ' excessive shift ' + sway);
      if (length === 0.36) assert.ok(sway > 0.018 && sway < 0.026, label + ' missing load ' + sway);
    }
  }
  assert.ok(worstSlide < 0.001, id + ' support drift ' + worstSlide);
  assert.ok(worstJoin < 0.009, id + ' knee pop ' + worstJoin);
  console.log(
    id,
    approaches.length,
    'short moves and pivots, max support drift',
    (1000 * worstSlide).toFixed(2),
    'mm, max knee displacement at rest transition',
    (1000 * worstJoin).toFixed(2),
    'mm'
  );

  // A one-cell offset into an aisle should not send the resident
  // through two quarter turns before the forward walk can begin.
  for (const sign of [-1, 1]) {
    const path = [floor(0, 0), floor(sign * 0.09, 0), floor(sign * 0.09, 1.15)];
    const scene = sceneFor({ path, facing: 0, activity: 'look', carrying: sign < 0 });
    let state = beginScene(scene);
    let entered = false;
    for (let frame = 0; frame < 240 && !state.actors[id].ready; frame++) {
      state = advanceScene(scene, state, 1 / 60, cat);
      const actor = state.actors[id];
      assert.ok(Math.abs(actor.heading) < 0.01, id + ' spun at the aisle entrance');
      if (actor.next === 2 && !entered) {
        assert.ok(distance(actor.position, path[1]) < 0.0001, id + ' cut the corner');
        entered = true;
      }
    }
    assert.ok(entered && state.actors[id].ready, id + ' failed to enter the aisle');
  }

  // Round the end of an island, then turn back to face a counter.
  // Check both directions with the real ankle and heel transforms.
  for (const sign of [-1, 1]) {
    const path = [
      floor(0, 0),
      floor(0, 1.1),
      floor(sign * 0.09, 1.32),
      floor(sign * 0.29, 1.5),
      floor(sign * 0.5, 1.55),
      floor(sign * 1.72, 1.55),
    ];
    const scene = sceneFor({ path, facing: -sign * 1.6, activity: 'look', carrying: sign > 0 });
    let state = beginScene(scene);
    state.actors[id].heading = 0;
    let rate = 0;
    const kneePlane = [];
    for (let frame = 0; frame < 600 && !state.actors[id].ready; frame++) {
      const prev = state.actors[id];
      state = advanceScene(scene, state, 1 / 60, cat);
      const actor = state.actors[id];
      const nextRate = (actor.heading - prev.heading) * 60;
      assert.ok(Math.abs(nextRate - rate) < 0.28, id + ' abrupt change of turn speed');
      rate = nextRate;
      apply(actor.sample, actor.position, actor.heading, actor);
      if (actor.turn) lookIntoTurn(transforms, arms, actor.turn);
      followAction(transforms, arms, actor);
      // A perfectly still sole can hide a one-frame knee twist when
      // the support switches. Follow both thighs through the bend.
      for (const [j, leg] of rig.legs.entries()) {
        const m = transforms.getTransform(leg.hip).data;
        const yaw = Math.atan2(-m[2], m[0]);
        if (actor.walking && kneePlane[j] !== undefined)
          assert.ok(Math.abs(yaw - kneePlane[j]) < 0.1, id + ' knee snapped at a change of support');
        kneePlane[j] = actor.walking ? yaw : undefined;
      }
      const gap = (z) => {
        const [a, b] = ['Foot-1', 'Foot1'].map((name) => point(world(name), 0, -18, z));
        return Math.hypot(a[0] - b[0], a[2] - b[2]);
      };
      assert.ok(gap(0) > 0.105 && gap(-13.9) > 0.075, id + ' crossed shoes at the bend');
    }
    assert.ok(state.actors[id].ready);
  }
  // An unroundable corner, a gentle curve, a large residual turn and a
  // brief interruption during launch. Compare loaded edges in world space.
  for (const sign of [-1, 1]) {
    const path = [floor(0, 0), floor(0, 1.3), floor(sign, 1.3), floor(1.3 * sign, 1.4), floor(1.6 * sign, 1.6)];
    const trip = { path, facing: -sign * 1.9, activity: 'look', carrying: sign > 0 };
    const scene = sceneFor(trip);
    let state = beginScene(scene);
    state.actors[id].heading = 0;
    let last,
      anticipated = false,
      turns = 0,
      steps = 0,
      maxSlip = 0;
    for (let frame = 0; frame < 900 && !state.request; frame++) {
      const prev = state.actors[id];
      const block = frame === 5;
      state = advanceScene(scene, state, 1 / 60, block ? floor(0, 0.5) : cat);
      const actor = state.actors[id];
      if (frame === 5 || frame === 6) {
        assert.equal(actor.previous, prev.sample);
        assert.ok(Math.abs(actor.fade - Math.min(1, 1 - prev.fade + 1 / 60 / 0.21)) < 1e-6);
      }
      if (!block) assert.ok(prev.speed - actor.speed <= 2.4 / 60 + 1e-6, 'abrupt stop');
      assert.ok(Math.abs(actor.heading - prev.heading) < 2.2 / 60, 'abrupt yaw');
      if (actor.clip === 'turn') turns++;
      apply(actor.sample, actor.position, actor.heading, actor);
      if (actor.turn) lookIntoTurn(transforms, arms, actor.turn);
      followAction(transforms, arms, actor);
      if (actor.walking && actor.next === 2 && actor.speed === 0) {
        const head = world('Head');
        anticipated = sign * Math.atan2(head[8], head[10]) > 0.12;
      }
      if (actor.turn) {
        for (const [j, foot] of actor.feet.entries()) {
          if (Math.abs(foot.yaw) < 0.28) continue;
          const thigh = transforms.getTransform(rig.legs[j].hip).data;
          const share = Math.atan2(-thigh[2], thigh[0]) / foot.yaw;
          assert.ok(share > 0.4 && share < 0.9, id + ' knee twisted away from the shoe');
        }
      }
      const soles = ['Foot-1', 'Foot1'].map((name) => [-13.9, 47.55].map((z) => point(world(name), 0, -18, z)));
      const low = (p) => Math.abs(p[1] - FLOOR_Y) < 0.00001;
      assert.ok(soles.flat().some(low), id + ' no supporting shoe');
      for (const [j, sole] of soles.entries()) {
        assert.ok(sole.every((v) => v[1] >= FLOOR_Y - 0.0001));
        if (actor.clip === 'turn' && sole[0][1] > FLOOR_Y + 0.04) steps++;
        if (last)
          sole.forEach((v, k) => {
            if (low(v) && low(last[j][k])) maxSlip = Math.max(maxSlip, distance(v, last[j][k]));
          });
      }
      last = soles;
    }
    assert.ok(anticipated, id + ' missed gaze before the corner');
    assert.ok(turns > 60 && steps > 10 && state.request === 'next');
    assert.ok(maxSlip < 0.001, id + ' pivot drift ' + maxSlip);
  }
  for (const [activity, height] of [
    ['rest', 0.699],
    ['book', 0.683],
  ]) {
    const trip = {
      activity,
      path: [floor(0, seat[id])],
      facing: 0,
      support: [0, height, 0],
      carrying: activity === 'book',
    };
    const scene = { ...sceneFor(trip), night: activity === 'rest' };
    let state = beginScene(scene),
      breath = [];
    for (let frame = 0; frame < 1700 && !state.request; frame++) {
      state = advanceScene(scene, state, 1 / 60, cat);
      const actor = state.actors[id];
      apply(actor.sample, residentPoint(trip, actor, id), actor.heading, actor);
      const soles = feet();
      assert.ok(soles.some((v) => Math.abs(v[1] - FLOOR_Y) < 0.0001));
      assert.ok(soles.every((v) => v[1] > FLOOR_Y - 0.0001));
      if (actor.elapsed > (activity === 'book' ? 3 : 2) && actor.elapsed < 23) {
        for (const v of soles)
          assert.ok(Math.abs(v[2] - seat[id] + seat.step) < 0.0001 && Math.abs(v[1] - FLOOR_Y) < 0.0001);
        assert.ok(Math.abs(point(world('Body'))[1] - height - seat.hip) < 0.0001);
        breath.push(point(world('Chest'))[1]);
        if (frame === 240) {
          // A rug can end between the shoes, with the hips on the bare sofa.
          const rugs = [
            {
              position: floor(1, 0.4),
              height: FLOOR_Y + 0.085,
              centerX: 0,
              centerZ: 0,
              halfX: 1,
              halfZ: 1,
              cos: 1,
              sin: 0,
            },
          ];
          const p = residentPoint(trip, actor, id);
          const rise = residentRise(actor, p, rugs);
          assert.ok(Math.abs(rise) < 0.0001);
          plantHouseholdFeet(transforms, identity, rig, supportedFeet(actor.feet, p, actor.heading, rise, rugs), actor);
          const [left, right] = feet();
          assert.ok(Math.abs(left[1] - FLOOR_Y) < 0.004 && Math.abs(right[1] - rugs[0].height) < 0.004);
          assert.ok(Math.abs(point(world('Body'))[1] - height - seat.hip) < 0.0001);
        }
      }
    }
    assert.ok(breath.length > 180);
    if (activity === 'rest') {
      assert.equal(state.request, undefined);
      assert.ok(Math.max(...breath) - Math.min(...breath) > 0.009);
    } else assert.equal(state.request, 'next');
  }
  for (const activity of ['take', 'sweep', 'put']) {
    const at = floor(2, -3),
      angle = 1.03;
    const spot = { point: facingPoint(at, angle, 0.58), front: angle - Math.PI };
    const trip = {
      activity,
      path: activity === 'sweep' ? [at, facingPoint(at, angle, 2.4)] : [at],
      facing: angle,
      carrying: activity !== 'take',
      errand: { item: 'Broom', spot: activity === 'sweep' ? undefined : spot },
    };
    const scene = sceneFor(trip);
    scene.inventory = { locations: { Broom: trip.carrying ? id : spot }, food: {} };
    let frame = beginScene(scene),
      peak = 0,
      steps = 0,
      maxChange = 0,
      last,
      contact = 0;
    const rugs = [
      {
        position: floor(0, 0),
        cos: 1,
        sin: 0,
        centerX: 0,
        centerZ: 0,
        halfX: 7,
        halfZ: 7,
        height: FLOOR_Y + 0.026,
        round: false,
      },
    ];
    for (let i = 0; i < 1100; i++) {
      frame = advanceScene(scene, frame, 1 / 60, cat);
      const actor = frame.actors[id],
        p = actor.position;
      apply(actor.sample, p, actor.heading, actor);
      const props = propsAt(scene, frame, undefined, rugs).result;
      followAction(transforms, arms, actor, props.Broom.p);
      const targets = handTargets(trip, actor, props);
      if (targets) reachHouseholdProps(transforms, identity, arms, rig, targets, p, actor.heading, actor.feet);
      const palms = hands();
      if (last) maxChange = Math.max(maxChange, ...palms.map((q, j) => distance(q, last[j])));
      last = palms;
      if (targets?.weight === 1) {
        const { pitch, roll, yaw, p: origin } = props.BroomHandle;
        const axis = identity.rotate(pitch, [1, 0, 0]).rotate(roll, [0, 0, 1]).rotate(yaw, [0, 1, 0]).translate(origin);
        for (const side of [-1, 1]) {
          const palm = world(side === 1 ? 'Cup' : 'Palm-1');
          const middle = point(palm, (-side * 0.029) / unit, -0.015 / unit, 0);
          const error = distance(middle, point(axis.data, 0, side === 1 ? 1.029 : 0.738, 0));
          steps++;
          peak = Math.max(peak, error);
        }
        if (activity === 'sweep' && actor.elapsed > 1 && actor.elapsed < 10) {
          assert.equal(props.Broom.pitch, 0);
          assert.equal(props.Broom.roll, 0);
          assert.ok(Math.abs(props.Broom.p[1] + 0.5 * unit - rugs[0].height) < 0.001);
          contact++;
        }
      }
      if (actor.done) break;
    }
    assert.ok(steps >= 140 && peak < 0.005, id + ' ' + activity + ' grip error ' + peak);
    assert.ok(maxChange < 0.045, id + ' ' + activity + ' hand jump ' + maxChange);
    if (activity === 'sweep') assert.ok(contact >= 539);
    console.log(id, activity, steps, 'broom grips, max error (mm)', (1000 * peak).toFixed(3), 'floor samples', contact);
  }

  // Heights and reaches measured in the furnished apartment. Use a rotated
  // approach so confusing world axes and shoulder space fails the test.
  for (const [item, height, depth, appliance] of [
    ['Ball', 0.258, 0.54],
    ['PlateA', 0.521, 0.69],
    ['Book', 1.056, 0.58],
    ['Bowl', 1.18, 0.77],
    ['PlateB', 1.142, 0.68],
    // Lower bowl and upper plate inside the graphite pantry.
    ['Bowl', FLOOR_Y + 0.63 * 0.77 + 0.065, 0.65, 'open'],
    ['PlateB', FLOOR_Y + 1.604 * 0.77, 0.69, 'open'],
  ])
    for (const activity of ['take', 'put']) {
      const spot = { point: [2 + depth, height, -3], front: -Math.PI / 2, appliance };
      const at = floor(2, -3);
      const trip = { activity, path: [at], facing: Math.PI / 2, carrying: activity === 'put', errand: { item, spot } };
      const scene = sceneFor(trip);
      scene.inventory = { locations: { [item]: trip.carrying ? id : spot }, food: {} };
      let frame = beginScene(scene),
        contacts = 0,
        last;
      for (let i = 0; i < 120; i++) {
        frame = advanceScene(scene, frame, 1 / 60, cat);
        const actor = frame.actors[id];
        apply(actor.sample, at, actor.heading, actor);
        const props = propsAt(scene, frame).result;
        followAction(transforms, arms, actor, props[item].p);
        const targets = handTargets(trip, actor, props);
        if (targets) reachHouseholdProps(transforms, identity, arms, rig, targets, at, actor.heading);
        const palms = hands();
        if (item === 'PlateB' && appliance === 'open' && props[item].p[0] > at[0] + 0.37) {
          assert.ok(props[item].p[1] >= height - 0.001, id + ' ' + activity + ' lowered before clearing shelf');
        }
        if (item === 'PlateB')
          for (const palm of palms) {
            if (palm[0] > at[0] + 0.43)
              assert.ok(palm[1] >= height, id + ' ' + activity + ' reached through counter ' + i);
          }
        if (last)
          palms.forEach((v, j) => assert.ok(distance(v, last[j]) < 0.066, id + ' ' + item + ' wrist jump ' + i));
        last = palms;
        for (const foot of feet()) assert.ok(Math.abs(foot[1] - FLOOR_Y) < 0.001, id + ' ' + item + ' foot ' + i);
        if (targets?.weight === 1) {
          const error = Math.max(distance(palms[0], targets.right), distance(palms[1], targets.left));
          assert.ok(error < 0.005, id + ' ' + activity + ' ' + item + ' missed by ' + error + ' at ' + i);
          contacts++;
        }
      }
      assert.ok(contacts > 70);
    }
  // The pulling hand deliberately enters the swept area. Measure the live
  // door segment for joints, and the entire swept sector for a carried bowl.
  const fridges = ['kitchenFridge', ...['White', 'Sage', 'Navy', 'Charcoal'].map((c) => 'kitchenModernFridge' + c)];
  const radii = {
    Body: 0.19,
    Head: 0.16,
    Sleeve1: 0.09,
    'Sleeve-1': 0.09,
    Forearm1: 0.07,
    'Forearm-1': 0.07,
    'Palm-1': 0.06,
    Cup: 0.06,
  };
  const cases = fridges.map((modelId, k) => ({ modelId, scale: 0.87, heading: (k * Math.PI) / 2 }));
  for (const [k, scale] of [1, 1.05, 1.1, 0.94].entries())
    cases.push({ modelId: 'kitchenModernFridgeSage', scale, heading: ((k + 1) * Math.PI) / 2 });
  for (const { modelId, scale, heading } of cases)
    for (const fridgeHingeSide of ['left', 'right']) {
      const model = NATIVE_MODEL_CATALOG[modelId];
      const half = model.max[0] * scale,
        depth = model.max[2] * scale;
      const x = Math.abs(Math.cos(heading)) > 0.5 ? half : depth;
      const z = Math.abs(Math.cos(heading)) > 0.5 ? depth : half;
      const fridge = {
        modelId,
        heading,
        fridgeHingeSide,
        scale,
        position: floor(0, 6.6),
        min: floor(-x, 6.6 - z),
        max: [x, model.max[1] * scale, 6.6 + z],
      };
      const spot = furnishing(householdFloor([fridge])).homes.Bowl;
      const door = fridgeDoorGeometry(fridge);
      const label = [id, modelId, scale, fridgeHingeSide].join(' ');
      assert.ok(spot?.stepIn?.pull, label);
      const facing = spot.front + Math.PI;
      for (const activity of ['take', 'put']) {
        const trip = {
          activity,
          path: [spot.goal],
          facing,
          carrying: activity === 'put',
          errand: { item: 'Bowl', spot },
        };
        const scene = sceneFor(trip);
        scene.inventory = { locations: { Bowl: trip.carrying ? id : spot }, food: {} };
        let frame = beginScene(scene),
          prior = 0,
          opening = 0,
          closing = 0,
          contacts = 0,
          grip = 0,
          lastHead,
          lastPalm;
        for (let i = 0; i < 240; i++) {
          frame = advanceScene(scene, frame, 1 / 30, cat);
          const actor = frame.actors[id];
          const p = residentPoint(trip, actor, id);
          const { appliance, result } = propsAt(scene, frame);
          const open = appliance?.doorOpen ?? 0;
          apply(actor.sample, p, actor.heading, actor);
          followAction(transforms, arms, actor);
          const targets = handTargets(trip, actor, result);
          if (targets) reachHouseholdProps(transforms, identity, arms, rig, targets, p, actor.heading);
          if (open > prior) opening++;
          if (open < prior) closing++;
          if (activity === 'take' && !closing && open < 1) {
            const head = point(world('Head'));
            if (lastHead)
              assert.ok(distance(lastHead, head) < 0.08, label + ' abrupt release ' + distance(lastHead, head));
            lastHead = head;
            const palm = hands()[door.latch === 1 ? 0 : 1];
            if (lastPalm) assert.ok(distance(lastPalm, palm) < 0.12, label + ' wrist jump');
            lastPalm = palm;
            if (open > 0 && open < 0.1) {
              assert.ok(distance(palm, fridgeHandle(fridge, open)) < 0.05, label + ' missed handle');
              grip++;
            }
          }
          const c = Math.cos(open * door.angle),
            s = Math.sin(open * door.angle);
          for (const [node, radius] of Object.entries(radii)) {
            const joint = point(world(node));
            const dx = joint[0] - fridge.position[0],
              dz = joint[2] - fridge.position[2];
            const x = (dx * Math.cos(heading) - dz * Math.sin(heading) - door.hingeX * fridge.scale) * door.latch;
            const z = dx * Math.sin(heading) + dz * Math.cos(heading) - door.front * fridge.scale;
            const along = Math.max(0, Math.min(x * c + z * s, door.width * fridge.scale));
            assert.ok(Math.hypot(x - along * c, z - along * s) > radius, label + ' door touched ' + node);
          }
          if (open !== prior) {
            assert.ok(distance(p, spot.goal) < 0.001, label);
            const carrying = activity === 'take' ? open < prior : open > prior;
            if (carrying) assert.ok(fridgeDoorSweepDistance(result.Bowl.p, fridge) > 0.19, label + ' bowl');
          }
          if (distance(p, spot.goal) > 0.001) assert.equal(open, 1, label);
          if (targets?.weight === 1 && targets.leftWeight === 1 && distance(result.Bowl.p, spot.point) < 0.02) {
            const [right, left] = hands();
            assert.ok(Math.max(distance(right, targets.right), distance(left, targets.left)) < 0.005, label + ' reach');
            contacts++;
          }
          assert.ok(
            feet().some((v) => Math.abs(v[1] - FLOOR_Y) < 0.001),
            label + ' stance'
          );
          prior = open;
          if (actor.done) break;
        }
        if (activity === 'take') assert.ok(grip > 0, label);
        assert.ok(opening > 10 && closing > 10 && prior === 0 && contacts > 0 && frame.actors[id].done, label);
      }
    }
  const plate = { point: [0, 1.142, 0.68], front: Math.PI };
  // Giving way should hold only the route, not the pose or the gesture clock.
  const peer = id === 'alex' ? 'mia' : 'alex';
  const queue = sceneFor({ ...waiting(0), activity: 'look', yieldTo: peer, path: [floor(0, 0), floor(0, 2)] });
  queue.trips[peer] = { ...waiting(4), path: [floor(4, 0), floor(4, 3)] };
  let follower = beginScene(queue);
  for (let i = 0; i < 54; i++) follower = advanceScene(queue, follower, 1 / 60, cat);
  const waitingTurn = follower.actors[id];
  assert.ok(!waitingTurn.ready && !waitingTurn.walk && !waitingTurn.elapsed);
  assert.ok(waitingTurn.clock > 0.89 && waitingTurn.pastime?.weight > 0 && waitingTurn.sample > 0);
  assert.equal(distance(waitingTurn.position, floor(0, 0)), 0);
  // A pause across a scene boundary keeps the same focus and stance.
  // A cat crossing in front draws the head sideways without moving a shoe.
  const idle = waiting(0);
  const watching = sceneFor(idle);
  watching.trips.maple.activity = 'nap';
  // After passing a pet, a reset of the attention clock used to
  // reactivate the old gaze angle for one frame. Check the actual
  // head direction, including the authored turn of the chest.
  for (const hz of [30, 60, 120]) {
    let frame = beginScene(corridor);
    let previous = 0,
      peak = 0,
      glanced = false;
    for (let i = 0; i < 2.45 * hz; i++) {
      frame = advanceScene(corridor, frame, 1 / hz, i < 2 * hz ? floor(1.25, 1.5) : cat);
      const actor = frame.actors[id];
      apply(actor.sample, actor.position, actor.heading, actor);
      followAction(transforms, arms, actor);
      const head = world('Head');
      const yaw = Math.atan2(head[8], head[10]);
      if (yaw > 0.14) glanced = true;
      if (i > 1.9 * hz) peak = Math.max(peak, Math.abs(yaw - previous) * hz);
      previous = yaw;
    }
    assert.ok(glanced && peak < 0.6, id + ' head snapped after losing sight of pet at ' + hz + ' Hz, ' + peak);
  }
  {
    const actor = beginScene(watching).actors[id];
    let closed = 0;
    for (let i = 0; i < 600; i++) {
      actor.clock = i / 60;
      const blink = eyelids(id, actor, idle);
      assert.ok(blink >= 0 && blink <= 1);
      if (blink > 0.9) closed++;
    }
    assert.ok(closed > 1 && closed < 20, id + ' blink length');
    const sleeping = { errand: { night: { kind: 'sleep', duration: 8, person: id } } };
    assert.equal(eyelids(id, { ...actor, elapsed: 8 }, sleeping), 1);
    const grip = blendFingers([1, 0], [0, 1], 1 / 60);
    assert.ok(grip[0] > 0 && grip[0] < 0.5 && Math.abs(grip[0] + grip[1] - 1) < 1e-6);
  }
  // The drawing callback reports a fallen leaf for several frames.
  // One swat produces a single head shake, staggered between witnesses.
  {
    let reaction = beginScene(watching);
    const fall = { at: 1, point: [0.2, 0.8, 1.1] };
    let previous,
      first,
      shake = 0,
      frames = 0;
    for (let i = 0; i < 180; i++) {
      reaction = advanceScene(watching, reaction, 1 / 60, floor(0.1, 1.1), i < 42 ? fall : undefined);
      const actor = reaction.actors[id];
      if (actor.focus.warning > 0) frames++;
      apply(actor.sample, actor.position, 0, actor);
      const rest = point(world('Head'), 0, 0, 40);
      followAction(transforms, arms, actor);
      const change = distance(rest, point(world('Head'), 0, 0, 40));
      if (change > 0.012) first ??= i;
      shake = Math.max(shake, change);
      quietPosture(transforms, arms, id, actor, idle, 0);
      const face = point(world('Head'), 0, 0, 40);
      if (previous) assert.ok(distance(face, previous) < 0.02, id + ' head jump after swat ' + i);
      previous = face;
      feet().forEach((foot, j) => assert.ok(distance(foot, standing[j]) < 0.001));
    }
    assert.ok(frames >= 128 && frames < 150 && shake > 0.025, id + ' missing reaction ' + frames + ' ' + shake);
    assert.ok(id === 'alex' ? first > 41 : first < 41, id + ' swat timing ' + first);
  }
  let pause = beginScene(watching);
  let glance, priorPalms;
  const gestures = new Set();
  for (let i = 0; i < 60 * 24; i++) {
    if (i % 180 === 0) pause = beginScene(watching, pause);
    pause = advanceScene(watching, pause, 1 / 60, floor(1 - i / 180, 1.2));
    const actor = pause.actors[id];
    apply(actor.sample, actor.position, 0, actor);
    followAction(transforms, arms, actor);
    if (i < 900)
      invitePlayer(transforms, arms, actor, (i % 300) / 60, i < 300 ? undefined : i < 600 ? 'correct' : 'retry');
    quietPosture(transforms, arms, id, actor, idle, 0);
    const palms = hands();
    if (priorPalms)
      palms.forEach((p, j) => assert.ok(distance(priorPalms[j], p) < 0.04, id + ' jump during pause ' + i));
    priorPalms = palms;
    if (actor.pastime?.weight === 1) {
      gestures.add(actor.pastime.action);
      if (actor.pastime.action === 'glasses')
        assert.ok(distance(palms[0], point(world('Head'), 42, 25, 38)) < 0.018, id + ' missed glasses');
    }
    feet().forEach((foot, j) => assert.ok(distance(foot, standing[j]) < 0.001));
    if (i === 60) glance = actor.focus.gaze;
    if (i === 359) assert.ok(glance > 0.4 && actor.focus.gaze < -0.5 && actor.clock > 5.99);
  }
  assert.deepEqual([...gestures].sort(), ['cuff', 'glasses', 'hands', 'notice', 'shoulders']);
  // Sample the final runtime pose as well as the authored clip. A glance
  // between bites must finish before the spoon reaches the lips again.
  for (const activity of ['eat', 'coffee', 'water', 'throw', 'bath']) {
    const item = { eat: 'PlateA', coffee: 'Mug', water: 'Can' }[activity];
    const held = item && activity !== 'eat';
    const trip = {
      activity,
      path: [floor(0, 0)],
      facing: 0,
      carrying: !!held,
      errand: item && { item, spot: held ? undefined : plate },
    };
    const scene = sceneFor(trip);
    scene.inventory = {
      locations: held ? { [item]: id } : { PlateA: plate, Bowl: plate },
      food: { PlateA: 'served' },
    };
    let frame = beginScene(scene),
      last,
      maxJump = 0,
      atLips = 0,
      low = Infinity,
      high = -Infinity;
    for (let i = 0; i < 900 && !frame.request; i++) {
      frame = advanceScene(scene, frame, 1 / 60, cat);
      const actor = frame.actors[id];
      apply(actor.sample, actor.position, 0, actor);
      const props = propsAt(scene, frame).result;
      followAction(transforms, arms, actor);
      quietPosture(transforms, arms, id, actor, trip, id === 'alex' ? 1 : -1);
      const targets = handTargets(trip, actor, props);
      if (targets) reachHouseholdProps(transforms, identity, arms, rig, targets, actor.position, 0);
      const palms = hands();
      if (last)
        palms.forEach((v, j) => {
          maxJump = Math.max(maxJump, distance(v, last[j]));
        });
      last = palms;
      if (targets?.weight === 1) assert.ok(distance(palms[0], targets.right) < 0.005, id + ' grip ' + activity);
      if (activity === 'coffee' && actor.clip === 'coffee') {
        const [start, end] = clips.coffee;
        const t = (actor.sample * 60 - start) / (end - start);
        if (t >= 0.25 && t <= 0.75) {
          const mug = props.Mug;
          const cup = identity.rotate(mug.pitch, [1, 0, 0]).rotate(mug.yaw, [0, 1, 0]).translate(mug.p);
          const opening = point(cup.data, 0, 47 * unit, -13 * unit);
          const mouth = point(world('Head'), 0, id === 'mia' ? 10.5 : 8, 34);
          assert.ok(distance(opening, mouth) < 0.002, id + ' missed cup at ' + t);
          assert.ok(fingerWeights(actor, trip, targets, true)[0] > 0.8);
          atLips++;
        }
      }
      if (activity === 'eat' && props.SpoonA.roll === -Math.asin(bite.below / bite.tip)) {
        assert.ok(fingerWeights(actor, trip, targets, true)[1] > 0.8);
        const spoon = props.SpoonA;
        const edge = identity.rotate(spoon.roll, [0, 0, 1]).rotate(spoon.yaw, [0, 1, 0]).translate(spoon.p);
        assert.ok(distance(point(edge.data, -bite.tip), point(world('Head'), 0, id === 'mia' ? 10.5 : 8, 34)) < 0.002);
        atLips++;
      }
      if (activity === 'bath' && actor.elapsed > 4 && actor.elapsed < 8) {
        const x = point(world('Head'), 0, 8, 34)[0];
        low = Math.min(low, x);
        high = Math.max(high, x);
      }
    }
    assert.ok(maxJump < 0.067, id + ' ' + activity + ' wrist jump ' + maxJump);
    if (activity === 'eat') assert.ok(atLips > 40 && atLips < 65);
    if (activity === 'coffee') assert.ok(atLips > 30, id + ' missing sip');
    if (activity === 'bath') assert.ok(high - low > 0.012);
  }
  // Follow the utensil from the hob to the plate and from the island
  // to the mouth. The moving hand, including the start of the scoop,
  // must be checked against the rendered spoon handle.
  for (const activity of ['cook', 'serve', 'eat', 'tidy']) {
    const hob = { point: [0, 0.97, 0.7], front: Math.PI };
    const eating = activity === 'eat' || activity === 'tidy',
      serving = activity === 'serve';
    const item = activity === 'cook' ? 'Bowl' : 'PlateA';
    const trip = {
      activity,
      path: [floor(0, 0)],
      facing: 0,
      carrying: serving,
      errand: { item, spot: eating ? plate : hob },
    };
    const meal = sceneFor(trip);
    const onRug = 0.053;
    meal.inventory = {
      locations: { Bowl: hob, PlateA: serving ? id : plate },
      food: { PlateA: eating ? 'served' : 'pot' },
    };
    const f = beginScene(meal);
    const actor = f.actors[id];
    const [start, end] = clips[activity === 'tidy' ? 'cook' : activity];
    for (let i = 20; i <= 80; i++) {
      const sample = (start + ((end - start) * i) / 100) / 60;
      Object.assign(actor, { elapsed: sample - start / 60, sample });
      const p = [0, FLOOR_Y + (eating ? onRug : 0), 0];
      apply(sample, p);
      const objects = propsAt(meal, f, eating ? { [id]: onRug } : undefined).result;
      const spoon = item === 'Bowl' ? objects.Spoon : objects.SpoonA;
      if (activity === 'eat' && i === 50)
        assert.ok(distance(hands()[0], spoon.p) < 0.001, id + ' baked grip at the lips');
      const targets = handTargets(trip, actor, objects);
      reachHouseholdProps(transforms, identity, arms, rig, targets, p, 0);
      assert.ok(distance(hands()[0], spoon.p) < 0.002, id + ' lost spoon during ' + activity + ' at ' + i);
      if (activity === 'eat' && i === 50) {
        const edge = identity.rotate(spoon.roll, [0, 0, 1]).rotate(spoon.yaw, [0, 1, 0]).translate(spoon.p);
        assert.ok(distance(point(edge.data, -bite.tip), point(world('Head'), 0, id === 'mia' ? 10.5 : 8, 34)) < 0.001);
      }
    }
  }
  console.log(
    id +
      ': verified planted soles, step turns, interrupted blends, furniture reaches, fridge clearance on both hinges, rug and seat support, breathing, blinking, grips, spoon and lid contact.'
  );
}
