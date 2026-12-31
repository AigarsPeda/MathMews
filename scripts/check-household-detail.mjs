/** Deform the actual day/night vertices using the matrices sent to Filament. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, openAnimatedModel } from './check-cat-turning.mjs';
const { householdDetail, flexFeet, moveJaw, breathe } = load('@/utils/native-household-detail');
const { householdHair, settleHair } = load('@/utils/native-household-hair');
const { facialPose } = load('@/utils/native-household-gestures');
const { nightLayers, fitTrouserSeat } = load('@/utils/native-household-cloth');
const { seatPose } = load('@/utils/household-steps');
const { beginScene, advanceScene } = load('@/utils/household-motion');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const unit = load('@/constants/household-gaits.json').unit;
const distance = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));
function point(m, v, vector = false) {
  return [0, 1, 2].map((k) => m[k] * v[0] + m[k + 4] * v[1] + m[k + 8] * v[2] + (vector ? 0 : m[k + 12]));
}
for (const id of ['alex', 'mia']) {
  const file = 'assets/3d/household/cafe/' + id + '.glb',
    suffix = id === 'alex' ? '' : '.001';
  const { asset, transforms: m, animator, rootEntity } = openAnimatedModel(file);
  const I = m.createIdentityMatrix(),
    rig = householdDetail(asset, m, suffix);
  assert.ok(rig);
  assert.equal(householdDetail({ getFirstEntityByName: () => undefined }, m, suffix), undefined);
  const b = fs.readFileSync(file),
    end = 20 + b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, end));
  const read = (i) => {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView],
      width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
      stride = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const start = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, j) =>
      Array.from({ length: width }, (_, k) => {
        const at = start + j * (v.byteStride ?? width * stride) + stride * k;
        return a.componentType === 5126 ? b.readFloatLE(at) : b.readUIntLE(at, stride);
      })
    );
  };
  function surface(name, morph = false) {
    const node = doc.nodes.find((n) => n.name === name);
    const skin = doc.skins[node.skin];
    const inverse = read(skin.inverseBindMatrices);
    const parts = doc.meshes[node.mesh].primitives.map(({ attributes: a, targets }) => ({
      deltas: morph ? targets.map((t) => read(t.POSITION)) : [],
      pos: read(a.POSITION),
      slots: read(a.JOINTS_0),
      weights: read(a.WEIGHTS_0),
    }));
    return (blend = []) => {
      const transforms = skin.joints.map((i) => m.getWorldTransform({ i }).data);
      return parts.flatMap(({ pos, slots, weights, deltas }) =>
        pos.map((v, i) => {
          const vertex = morph ? v.map((x, k) => deltas.reduce((y, d, j) => y + d[i][k] * blend[j], x)) : v;
          const dest = [0, 0, 0];
          weights[i].forEach((w, k) => {
            if (!w) return;
            const j = slots[i][k];
            const q = point(transforms[j], point(inverse[j], vertex));
            q.forEach((x, a) => (dest[a] += w * x));
          });
          return { v, dest, rest: point(transforms[0], v) };
        })
      );
    };
  }
  const shirt = id === 'alex' ? 'Blazer surface' : 'Pullover surface';
  const layers = nightLayers(asset, suffix, shirt);
  for (const pair of layers.pairs) {
    for (const entity of [pair.day, pair.night]) assert.equal(pair.skinned, doc.nodes[entity.i].skin != null);
  }
  for (const side of [-1, 1]) {
    const ankle = asset.getFirstEntityByName('Foot' + side + suffix);
    for (const name of ['Foot' + side + suffix + ' surface', 'Night Foot' + side + ' surface' + suffix]) {
      const sample = surface(name);
      for (const roll of [-0.22, 0, 0.12, 0.3, 0.51, 0.62, 0.84]) {
        animator.applyAnimation(0, 0);
        const edge = roll > 0 ? 47.55 : -13.9;
        // Put the ankle in a private reference frame with a flat floor.
        const foot = I.rotate(roll, [1, 0, 0]).translate([0, 18 * Math.cos(roll) + edge * Math.sin(roll), 0]);
        const root = doc.nodes.findIndex((n) => n.children?.includes(ankle.i));
        const parent = m.getWorldTransform({ i: root }).data;
        m.setTransform(ankle, foot);
        const test = { roll, lift: 0 };
        flexFeet(m, I, rig, [test, test]);
        const pts = sample();
        const height = (p) => p.reduce((t, v, k) => t + (v - parent[12 + k]) * parent[4 + k], 0) / unit;
        const low = Math.min(...pts.map((p) => height(p.dest)));
        assert.ok(low >= -0.00015 && low < 0.0035, name + ' contact ' + low + ' roll ' + roll);
        if (roll <= 0) assert.ok(pts.every((p) => distance(p.rest, p.dest) < 1e-6));
        if (roll === 0.51) {
          const ball = pts.filter((p) => p.v[2] > 35 && p.v[2] < 42 && p.v[1] < -17.98);
          assert.ok(
            ball.length && ball.every((p) => height(p.dest) < 0.0045 && height(p.rest) - height(p.dest) > 0.006)
          );
          assert.ok(pts.filter((p) => p.v[2] < -5).every((p) => distance(p.rest, p.dest) < 1e-6));
          flexFeet(m, I, rig);
          assert.ok(sample().every((p) => distance(p.rest, p.dest) < 1e-6));
        }
      }
    }
  }
  // Check real handoffs from one foot to the other, including the last
  // short step. The visible sole, not just its ankle, must stay planted.
  const legs = householdLegs(asset, m, suffix);
  const samples = [-1, 1].map((side) => surface('Foot' + side + suffix + ' surface'));
  const floor = (x, z) => [x, FLOOR_Y, z];
  const wait = (x) => ({ path: [floor(x, 0)], facing: 0, activity: 'wait' });
  const trip = { path: [floor(0, 0), floor(0, 2.2)], facing: 0, activity: 'look' };
  const scene = { trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: trip } };
  for (const hz of [30, 60, 120]) {
    let frame = beginScene(scene);
    const pressed = [0, 0];
    const angles = [0, 0];
    for (let i = 0; i < 5 * hz; i++) {
      frame = advanceScene(scene, frame, 1 / hz, floor(20, 20));
      const actor = frame.actors[id];
      if (actor.ready) break;
      animator.applyAnimation(0, actor.sample);
      if (actor.feet) plantHouseholdFeet(m, I, legs, actor.feet, actor);
      flexFeet(m, I, rig, actor.feet);
      for (let side = 0; side < 2; side++) {
        const joint = rig.soles[side].hallux.entity;
        const angle = Math.acos(Math.min(1, m.getTransform(joint).data[5]));
        assert.ok(Math.abs(angle - angles[side]) * hz < 20, id + ' abrupt toe release ' + hz);
        angles[side] = angle;
        const foot = actor.feet?.[side];
        if (!foot || foot.lift > 0.001 || foot.roll < 0.24) continue;
        const height = Math.min(...samples[side]().map((p) => p.dest[1]));
        assert.ok(Math.abs(height) < 0.0002, id + ' planted toe ' + height);
        assert.ok(angle > 0.2 && angle <= 0.611);
        pressed[side]++;
      }
    }
    assert.ok(
      pressed.every((n) => n > 0),
      id + ' no push off ' + hz
    );
  }
  animator.applyAnimation(0, 0);
  const hair = householdHair(asset, m, suffix);
  const peaks = [];
  for (const hz of [30, 60, 120]) {
    let motion;
    // Cross +pi while turning, stop and allow the tips to settle.
    const turn = (yaw, dt, speed, reduced = false) => {
      m.setTransform(rootEntity, I.rotate(yaw, [0, 1, 0]));
      motion = settleHair(m, I, hair, motion, dt, speed, id === 'mia', reduced);
    };
    for (let i = 0; i <= hz / 2; i++) {
      turn(2.6 + 2.4 * i / hz, 1 / hz, i / hz);
      if (i) assert.ok(motion.lag < 0 && motion.lag > -0.1 && motion.sway > 0);
    }
    peaks.push(motion.lag);
    const hold = motion.lag;
    turn(3.8, 0, 0.5);
    assert.equal(motion.lag, hold);
    for (let i = 0; i < hz; i++) turn(3.8, 1 / hz, 0);
    assert.ok(Math.hypot(motion.lag, motion.sway) < 0.00001);
    turn(1, 1 / hz, 0);
    assert.equal(motion.lag, 0);
    turn(1.2, 0.25, 0);
    assert.equal(motion.lag, 0);
    turn(1.3, 1 / hz, 0, true);
    assert.equal(motion, undefined);
    assert.deepEqual(m.getTransform(hair.tips).data, I.translate(hair.rest).data);
    m.setTransform(rootEntity, I);
  }
  assert.ok(Math.max(...peaks) - Math.min(...peaks) < 1e-5);
  for (const name of ['Head' + suffix + ' surface', 'Night Head surface' + suffix]) {
    const sample = surface(name);
    moveJaw(m, I, rig, 0.95);
    const pts = sample();
    const chin = Math.max(...pts.map((p) => distance(p.rest, p.dest)));
    assert.ok(chin > 0.003 && chin < 0.008, name + ' chin ' + chin);
    assert.ok(pts.filter((p) => p.v[1] > 2).every((p) => distance(p.rest, p.dest) < 1e-6));
    moveJaw(m, I, rig, 0);
    assert.ok(sample().every((p) => distance(p.rest, p.dest) < 1e-6));
    const node = doc.nodes.find((n) => n.name === name);
    const tip = doc.skins[node.skin].joints.indexOf(hair.tips.i);
    assert.ok(tip >= 0);
    let loose = 0;
    for (const { attributes: a, material } of doc.meshes[node.mesh].primitives) {
      const weights = read(a.WEIGHTS_0), joints = read(a.JOINTS_0);
      const positions = read(a.POSITION);
      joints.forEach((slots, i) => {
        if (!weights[i][slots.indexOf(tip)]) return;
        const [, y, z] = positions[i];
        assert.match(doc.materials[material].name, / hair(\.|$)/);
        assert.ok(y < 17 && z < -2);
        loose++;
      });
    }
    assert.ok(loose > 0);
    m.setTransform(hair.tips, I.rotate(peaks[0], [0, 1, 0]).translate(hair.rest));
    const mm = 1000 * Math.max(...sample().map((p) => distance(p.rest, p.dest)));
    console.log(id, name, 'hair tip travel (mm)', mm.toFixed(2));
    assert.ok(mm > (id === 'alex' ? 0.1 : 1) && mm < (id === 'alex' ? 1 : 12));
    settleHair(m, I, hair, undefined, 0, 0, id === 'mia', true);
  }
  for (const hz of [30, 60, 120]) {
    let breath,
      pose = [],
      peak = 0,
      closed = 0;
    for (let i = 0; i < 2 * hz; i++) {
      const actor = { clip: 'talk', elapsed: i / hz };
      pose = facialPose(actor, true, false, false, false, pose, 1 / hz);
      peak = Math.max(peak, pose[3]);
      if (i > hz && pose[3] < 0.008) closed++;
      breath = breathe(m, I, rig, breath, 1 / hz, 1.3, id === 'mia', false);
    }
    assert.ok(peak > 0.65 && closed / hz > 0.06);
    const moving = breath.effort;
    for (let i = 0; i < hz; i++) breath = breathe(m, I, rig, breath, 1 / hz, 0, id === 'mia', false);
    assert.ok(breath.effort < moving && breath.effort > moving * 0.7);
  }
  for (const name of [shirt, 'Night ' + shirt]) {
    const sample = surface(name);
    // Only the selected side should follow its clavicle and scapula.
    const { householdArms } = load('@/utils/native-household-arms');
    const { poseShoulder } = load('@/utils/native-household-girdle');
    const { stepGirdle } = load('@/utils/household-shoulders');
    const arms = householdArms(asset, m, suffix);
    for (const arm of arms.arms) {
      const span = arm.a + arm.b;
      const before = sample();
      const high = stepGirdle(
        undefined,
        [0, span * 0.82, span * 0.4],
        arm.side,
        span,
        Math.abs(arm.rest[0]),
        id === 'mia',
        0,
        0,
        false
      );
      poseShoulder(m, I, arm, high);
      const points = sample();
      let front = 0,
        back = 0;
      points.forEach(({ v, dest }, i) => {
        const travel = distance(before[i].dest, dest);
        if (arm.side * v[0] < 0 || v[1] < -56) assert.ok(travel < 1e-6);
        if (v[2] > 0) front = Math.max(front, travel);
        if (v[2] < 0) back = Math.max(back, travel);
      });
      assert.ok(
        front > 0.002 && front < 0.035 && back > 0.002 && back < 0.035,
        name + ' shoulder fabric ' + [front, back]
      );
      poseShoulder(m, I, arm);
      assert.ok(sample().every((p, i) => distance(p.dest, before[i].dest) < 1e-6));
    }
    const positions = () => sample().map((p) => p.dest);
    breathe(m, I, rig, undefined, 0, 0, false, true);
    const rest = positions();
    breathe(m, I, rig, { phase: 0.4, effort: 0, recline: 0 }, 0, 0, false, false);
    const peak = Math.max(...positions().map((p, i) => distance(p, rest[i])));
    assert.ok(peak > 0.002 && peak < 0.006, name + ' rib excursion ' + peak);
    breathe(m, I, rig, undefined, 0, 0, false, true);
    assert.ok(positions().every((p, i) => distance(p, rest[i]) < 1e-6));
  }
  // Check the seam on the actual two poses that used to leave a pointed,
  // nearly detached sleeve. A single touching vertex is insufficient.
  const { householdGarment, garmentWeights, garmentJointWeights } = load('@/utils/native-household-cloth');
  const { householdArms, carryFreeShoulders, finishShoulders } = load('@/utils/native-household-arms');
  const { shoulderFrame } = load('@/utils/native-household-girdle');
  const { householdPosture, articulateSpine } = load('@/utils/native-household-posture');
  const clips = load('@/constants/household-clips.json');
  asset.getMorphTargetCountAt = (e) => doc.meshes[doc.nodes[e.i].mesh].primitives[0].targets?.length ?? 0;
  const small = id === 'mia';
  const garment = householdGarment(asset, suffix, shirt, small ? 0.094 : 0.068, m);
  const arms = householdArms(asset, m, suffix),
    spine = householdPosture(asset, m, suffix);
  const side = small ? -1 : 1;
  const sleeve = garment.bends.find((b) => b.upper?.i === arms.arms[small ? 0 : 1].shoulder.i);
  const outfits = [false, true].map((night) => ({
    torso: surface((night ? 'Night ' : '') + shirt, true),
    cap: surface(doc.nodes[(night ? sleeve.night : sleeve.day).i].name, true),
  }));
  const lower = householdLegs(asset, m, suffix);
  // Follow the exported trouser panel through sitting and standing up.
  // Measure from the hip sockets, independent of the room's floor height.
  for (const night of [false, true]) {
    const active = night ? layers.seat.night : layers.seat.day;
    const hidden = night ? layers.seat.day : layers.seat.night;
    const mesh = doc.meshes[doc.nodes[active.i].mesh];
    const vertices = mesh.primitives.flatMap((p) => read(p.attributes.POSITION));
    const belt = Math.max(...vertices.map((v) => v[1]));
    let start, previous;
    for (let tick = 0; tick <= 240; tick++) {
      const t = tick / 240;
      animator.applyAnimation(0, (clips.rest[0] + t * (clips.rest[1] - clips.rest[0])) / 60);
      const pose = seatPose(id, t, 0.49);
      plantHouseholdFeet(m, I, lower, pose.feet);
      const other = m.getTransform(hidden).data;
      fitTrouserSeat(m, I, lower, layers, night, pose.down);
      assert.deepEqual(m.getTransform(hidden).data, other);
      const local = m.getTransform(active).data;
      assert.ok(Math.abs(point(local, [0, belt, 0])[1] - belt) < 0.001);
      const world = m.getWorldTransform(active).data;
      const bottom = Math.min(...vertices.map((v) => point(world, v)[1]));
      const depth = m.getWorldTransform(lower.body).translation[1] - bottom;
      if (tick === 0) start = local;
      if (tick === 240) assert.deepEqual(local, start);
      if (pose.down === 1) assert.ok(Math.abs(depth - 0.09) < 0.004, id + ' seated fabric ' + depth);
      if (previous !== undefined) assert.ok(Math.abs(depth - previous) < 0.01, id + ' trouser pop ' + tick);
      previous = depth;
    }
  }
  // Project the lowest finger vertices onto the actual triangulated
  // trousers. A wrist height alone misses fingers buried in the cloth.
  const { sofaSample } = load('@/utils/household-conversation');
  const { followAction, seatedConversation } = load('@/utils/native-household-gestures');
  const { initialFocus } = load('@/utils/household-attention');
  const lap = arms.arms.map(({ side }) => {
    const hand = surface((side > 0 ? 'Cup' : 'Palm-1') + suffix + ' surface');
    const name = 'Thigh' + side + suffix + ' surface';
    const thigh = surface(name);
    const mesh = doc.meshes[doc.nodes.find((n) => n.name === name).mesh];
    let offset = 0;
    const indices = mesh.primitives.flatMap((p) => {
      const list = read(p.indices).map(([v]) => v + offset);
      offset += doc.accessors[p.attributes.POSITION].count;
      return list;
    });
    return () => {
      const leg = thigh().map((p) => p.dest);
      const points = hand().map((p) => p.dest);
      const bottom = Math.min(...points.map((p) => p[1]));
      const tips = points.filter((p) => p[1] < bottom + 0.025);
      let gap = Infinity;
      for (let i = 0; i < indices.length; i += 3) {
        const a = leg[indices[i]], b = leg[indices[i + 1]], c = leg[indices[i + 2]];
        const dx = b[0] - a[0], dz = b[2] - a[2], ex = c[0] - a[0], ez = c[2] - a[2];
        const area = dx * ez - dz * ex;
        if (Math.abs(area) < 1e-10) continue;
        for (const [x, y, z] of tips) {
          const u = ((x - a[0]) * ez - (z - a[2]) * ex) / area;
          const v = ((z - a[2]) * dx - (x - a[0]) * dz) / area;
          if (u >= 0 && v >= 0 && u + v <= 1)
            gap = Math.min(gap, y - a[1] - u * (b[1] - a[1]) - v * (c[1] - a[1]));
        }
      }
      return 1000 * gap;
    };
  });
  const gaps = [];
  for (const height of [0.55, 0.59, 0.622, 0.654, 0.683]) {
    for (const direction of [-1, 1]) {
      for (const t of small ? [2.67, 3.25, 4, 5.75, 6.05] : [4.1, 4.4, 5, 6.1, 6.5]) {
        const age = sofaSample(id, t);
        const sample = clips.rest[0] / 60 + age;
        const actor = { clip: 'rest', sample, elapsed: t, clock: t, fade: 1, seated: 1, relaxed: 0, focus: initialFocus() };
        animator.applyAnimation(0, sample);
        plantHouseholdFeet(m, I, lower, seatPose(id, age / 8, height).feet, actor);
        fitTrouserSeat(m, I, lower, layers, false, 1);
        followAction(m, arms, actor, undefined, { sit: { cushion: true }, support: [0, height, 0] });
        seatedConversation(m, arms, id, direction, t, t + (small ? 0.34 : -0.34), 1, 1, height);
        carryFreeShoulders(m, arms, actor);
        finishShoulders(m, I, arms);
        articulateSpine(m, I, spine);
        for (const measure of lap) {
          const gap = measure();
          gaps.push(gap);
          assert.ok(
            gap > 0 && gap < 20,
            id + ' finger clearance (mm) ' + gap + ' at ' + [height, direction, t]
          );
        }
      }
    }
  }
  console.log(id, gaps.length, 'lap gaps (mm)', Math.min(...gaps).toFixed(1), Math.max(...gaps).toFixed(1));
  let samplesChecked = 0,
    narrowest = Infinity;
  for (const clip of ['wave', 'stretch']) {
    let history,
      folds = [],
      seam = [];
    const actor = { clip, previousClip: clip, fade: 1 };
    for (let i = 0; i <= clips[clip][1] - clips[clip][0]; i++) {
      animator.applyAnimation(0, (clips[clip][0] + i) / 60);
      const frame = shoulderFrame(history, 1 / 60, [0, 0], false);
      carryFreeShoulders(m, arms, { ...actor, sample: (clips[clip][0] + i) / 60 }, frame);
      finishShoulders(m, I, arms, frame);
      history = frame.next;
      articulateSpine(m, I, spine);
      folds = garmentJointWeights(m, I, sleeve, folds, 1 / 60, garment.release);
      seam = garmentWeights(m, garment, lower, seam, 1 / 60, { speed: 0 });
      const keyPose = (clip === 'wave' ? [47, 48, 62, 70, 73] : [60, 85, 120, 150]).includes(i);
      if (!keyPose && !process.argv.includes('--strict')) continue;
      assert.equal(folds.length, 6);
      if (clip === 'stretch' && i === 120) assert.ok(folds[5] > 0.95);
      if (clip === 'wave' && keyPose) assert.ok(folds[5] < 0.1 && folds[4] > 0.5);
      if (small && clip === 'wave' && (i === 47 || i === 70)) {
        assert.ok(folds[4] > 0.85 && folds[2] < 0.05, 'knit pinched by two overlapping elbow creases');
      }
      assert.ok(folds.every((w) => w >= 0 && w <= 1));
      for (const { torso, cap } of outfits) {
        const body = torso(seam).filter((p) => side * p.v[0] > 18 && p.v[1] > -58);
        const contacts = cap(folds).filter(
          (p) =>
            p.v[1] > -34 &&
            body.some((q) => Math.abs(p.dest[0] - q.dest[0]) < 0.015 && distance(p.dest, q.dest) < 0.015)
        );
        const width = Math.max(0, ...contacts.map((p) => distance(p.dest, contacts[0].dest)));
        samplesChecked++;
        narrowest = Math.min(narrowest, width);
        assert.ok(
          contacts.length >= 16 && width > 0.075,
          id + ' ' + clip + ' seam at ' + i + ' ' + [contacts.length, width]
        );
      }
    }
  }
  console.log(id, samplesChecked, 'sleeve samples, narrowest overlap span (mm)', (1000 * narrowest).toFixed(1));
  console.log(
    id,
    'shoe, sock, jaw, rib and sleeve vertices passed for both outfits, speech and recovery at 30/60/120 Hz'
  );
}
