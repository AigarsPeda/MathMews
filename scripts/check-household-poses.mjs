/** Check actual GLB joints after native-style blending and foot placement. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { transformFileSync } from '@babel/core';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const { seatPose } = load('@/utils/household-steps');
const { garmentWeights, nightLayers } = load('@/utils/native-household-cloth');
const { followAction, quietPosture } = load('@/utils/native-household-gestures');
const { climbPosture, braceOnSeat, householdArms, reachHouseholdProps } = load('@/utils/native-household-arms');
const { householdLegs, plantHouseholdFeet, supportedFeet, residentRise } = load('@/utils/native-household-legs');
const { beginScene, advanceScene, residentPoint } = load('@/utils/household-motion');
const { propsAt, handTargets } = load('@/utils/household-props');
const { householdFloor, facingPoint } = load('@/utils/household');
const { furnishing } = load('@/utils/household-routine');
const { fridgeDoorGeometry, fridgeDoorSweepDistance, fridgeHandle } = load('@/utils/native-fridge');
const { FLOOR_Y, NATIVE_MODEL_CATALOG } = load('@/utils/native-room-geometry');
const clips = load('@/constants/household-clips.json');
const { seat, bite, walk } = load('@/constants/household-gaits.json');
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const point = (m, x = 0, y = 0, z = 0) => [0, 1, 2].map((k) => m[12 + k] + m[k] * x + m[k + 4] * y + m[k + 8] * z);
const floor = (x, z) => [x, FLOOR_Y, z];
const cat = floor(20, 20);

// Babel captures helpers in declaration order. Calling the TypeScript
// functions alone will not catch an undefined helper on Filament's thread.
const localRequire = createRequire(import.meta.url);
for (const name of [
  'household-steps',
  'household-bedtime',
  'household-traffic',
  'household-performance',
  'native-household-gestures',
  'native-household-legs',
  'native-household-arms',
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
}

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
    if (actor?.feet) plantHouseholdFeet(transforms, identity, rig, actor.feet);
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
  const waiting = (x) => ({ path: [floor(x, 0)], facing: 0, activity: 'wait' });
  const sceneFor = (trip) => ({ trips: { alex: waiting(-8), mia: waiting(8), maple: waiting(12), [id]: trip } });
  // Drive the hem with the rendered thighs. Both sides lift in turn
  // during a stride and gather together when the legs come up to sit.
  const garment = { chest: arms.chest, release: id === 'mia' ? 0.094 : 0.068 };
  let weights = [];
  const folds = [];
  for (let frame = 0; frame < 120; frame++) {
    apply((clips.walk[0] + (frame % 60)) / 60);
    weights = garmentWeights(transforms, garment, rig, weights, 1 / 60);
    folds.push(weights[0] - weights[2]);
    assert.ok(weights[1] < 0.02 && weights[3] < 0.02);
  }
  assert.ok(Math.max(...folds) > 0.65 && Math.min(...folds) < -0.65);
  const layers = nightLayers(asset, suffix, id === 'mia' ? 'Pullover surface' : 'Blazer surface');
  assert.equal(layers?.pairs.length, 13);
  // The brush is driven by its handle, while its bristles have to stay
  // at the lips. Replay both furnished approaches, one on a raised rug.
  for (const [name, scale, depth, side, rise, front] of [
    ['bathroomSpaVanity', 0.79, 0.748, 0.425, 0.0556, 0],
    ['bathroomWcFurniture', 0.914, 0.672, 0.222, 0, Math.PI / 2],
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
      fold = garmentWeights(transforms, { ...garment, drape: true }, rig, fold, 1 / 60);
      maxDrape = Math.max(maxDrape, fold[4]);
      if (appliance.rinse && !running) streams++;
      running = appliance.rinse;
      const [right, left] = hands();
      const lip = point(world('Head'), 0, id === 'mia' ? 10.5 : 8, 34);
      const elbows = ['Forearm1', 'Forearm-1'].map((n) => point(world(n)));
      const joints = [right, left, ...elbows, lip];
      const label = id + ' ' + name + ' frame ' + i;
      if (last) joints.forEach((v, j) => assert.ok(distance(v, last[j]) < 0.066, label + ' sudden joint motion ' + j));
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
    weights = garmentWeights(transforms, garment, rig, weights, 1 / 60);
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
  // An unroundable corner, a gentle curve, a large residual turn and a
  // brief interruption during launch. Compare loaded edges in world space.
  for (const sign of [-1, 1]) {
    const path = [floor(0, 0), floor(0, 1.3), floor(sign, 1.3), floor(1.3 * sign, 1.4), floor(1.6 * sign, 1.6)];
    const trip = { path, facing: -sign * 1.9, activity: 'look', carrying: sign > 0 };
    const scene = sceneFor(trip);
    let state = beginScene(scene);
    state.actors[id].heading = 0;
    let last,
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
          plantHouseholdFeet(transforms, identity, rig, supportedFeet(actor.feet, p, actor.heading, rise, rugs));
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
  // Heights and reaches measured in the furnished apartment. Use a rotated
  // approach so confusing world axes and shoulder space fails the test.
  for (const [item, height, depth] of [
    ['Ball', 0.258, 0.54],
    ['PlateA', 0.521, 0.69],
    ['Book', 1.056, 0.58],
    ['Bowl', 1.18, 0.77],
    ['PlateB', 1.142, 0.68],
  ])
    for (const activity of ['take', 'put']) {
      const spot = { point: [2 + depth, height, -3], front: -Math.PI / 2 };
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
        const targets = handTargets(trip, actor, props);
        if (targets) reachHouseholdProps(transforms, identity, arms, rig, targets, at, actor.heading);
        const palms = hands();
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
  // A pause across a scene boundary keeps the same focus and stance.
  // A cat crossing in front draws the head sideways without moving a shoe.
  const idle = waiting(0);
  const watching = sceneFor(idle);
  watching.trips.maple.activity = 'nap';
  let pause = beginScene(watching);
  let glance, priorPalms;
  const gestures = new Set();
  for (let i = 0; i < 60 * 24; i++) {
    if (i % 180 === 0) pause = beginScene(watching, pause);
    pause = advanceScene(watching, pause, 1 / 60, floor(1 - i / 180, 1.2));
    const actor = pause.actors[id];
    apply(actor.sample, actor.position, 0, actor);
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
    if (i === 60) glance = actor.gaze;
    if (i === 359) assert.ok(glance > 0.4 && actor.gaze < -0.5 && actor.clock > 5.99);
  }
  assert.deepEqual([...gestures].sort(), ['cuff', 'glasses', 'hands', 'shoulders']);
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
      if (activity === 'eat' && props.SpoonA.roll === -Math.asin(bite.below / bite.tip)) {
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
      ': verified planted soles, step turns, interrupted blends, furniture reaches, fridge clearance on both hinges, rug and seat support, breathing and spoon contact.'
  );
}
