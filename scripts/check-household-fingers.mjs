/** Individual finger motion on both exported skins, with the live hinge and tendon tables. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, openAnimatedModel } from './check-cat-turning.mjs';

const { householdFingers, articulateFingers, openGesture } = load('@/utils/native-household-fingers');
const { FINGER_BASE, FINGER_NAMES, fingerAngles } = load('@/utils/household-fingers');
const { MUSCLES, SIDE_AXES, TRUNK_AXES } = load('@/utils/household-anatomy');
const { ligamentResponse, LIGAMENTS } = load('@/utils/household-ligaments');
const { stepBody } = load('@/utils/household-dynamics');
const { blendFingers } = load('@/utils/native-household-gestures');
const count = TRUNK_AXES + 2 * SIDE_AXES;
const zero = () => Array(count).fill(0);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const norm = (v) => Math.hypot(...v);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);
assert.equal(FINGER_NAMES.length, 15);
for (const s of [-1, 1]) {
  const root = TRUNK_AXES + (s > 0 ? SIDE_AXES : 0) + FINGER_BASE;
  const index = (name) => MUSCLES.findIndex((m) => m.id === name + '.' + s);
  const deep = index('flexor digitorum profundus index');
  const shallow = index('flexor digitorum superficialis index');
  const pulse = zero();
  pulse[root + 2] = 0.65;
  const apply = (angles) =>
    stepBody(undefined, { angles, moments: zero(), support: [0, 0], upright: 1 }, false, 1 / 60);
  const rest = apply(zero()),
    bend = apply(pulse);
  assert.ok(bend.muscles.fibre[deep] < rest.muscles.fibre[deep] - 0.02);
  close(bend.muscles.fibre[shallow], rest.muscles.fibre[shallow]);
  const middle = index('flexor digitorum profundus middle');
  close(bend.muscles.fibre[middle], rest.muscles.fibre[middle]);
  pulse[root + 2] = -0.3;
  const taut = ligamentResponse(pulse, zero(), false);
  const active = LIGAMENTS.filter(
    (_, i) => taut.tensions[i] > 0 && LIGAMENTS[i].arms.some(([j]) => j >= root && j < root + 15)
  );
  assert.deepEqual(
    Array.from(active, (x) => x.id),
    ['index.dip-volar-plate.' + s]
  );
  assert.ok(taut.moments[root + 2] > 0);
  const down = (1.5 * Math.PI - s) / 15;
  const tap = (t) => fingerAngles([0, 0.27], undefined, 0, t, s);
  assert.ok(tap(down)[0] > tap(down + (2 * Math.PI) / 15)[0] + 0.05);
  assert.ok(tap(down)[3] < tap(down + (2 * Math.PI) / 15)[3] - 0.05);
}

function point(m, v, vector = false) {
  return [0, 1, 2].map((k) => m[k] * v[0] + m[k + 4] * v[1] + m[k + 8] * v[2] + (vector ? 0 : m[k + 12]));
}
// A single, closed palm without tunnels. An accidental bridge between
// neighbouring fingertips remains hard to see until a wave opens the hand.
function checkHandSurface(points, triangles) {
  const edges = new Map(),
    adjacent = points.map(() => []);
  for (let i = 0; i < triangles.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = triangles[i + j],
        b = triangles[i + ((j + 1) % 3)];
      const key = Math.min(a, b) * points.length + Math.max(a, b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
      adjacent[a].push(b);
      adjacent[b].push(a);
    }
  }
  assert.ok(
    [...edges.values()].every((n) => n === 2),
    'open or non-manifold hand edge'
  );
  assert.equal(points.length - edges.size + triangles.length / 3, 2, 'hole between fingers');
  function components(cutoff) {
    const rest = new Set(points.flatMap((p, i) => (p[1] < cutoff ? [i] : [])));
    let count = 0;
    while (rest.size) {
      const todo = [rest.values().next().value];
      count++;
      while (todo.length) {
        const i = todo.pop();
        if (rest.delete(i)) todo.push(...adjacent[i]);
      }
    }
    return count;
  }
  assert.equal(components(Infinity), 1, 'disconnected hand');
  assert.equal(components(-15), 4, 'fingers joined above the web');
}

for (const id of ['alex', 'mia']) {
  const file = 'assets/3d/household/cafe/' + id + '.glb',
    suffix = id === 'alex' ? '' : '.001';
  const { asset, transforms: m, animator } = openAnimatedModel(file);
  const I = m.createIdentityMatrix(),
    hands = householdFingers(asset, m, suffix);
  const b = fs.readFileSync(file),
    end = 20 + b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, end));
  const read = (i) => {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView],
      width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
      size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const start = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, j) =>
      Array.from({ length: width }, (_, k) => {
        const at = start + j * (v.byteStride ?? width * size) + k * size;
        return a.componentType === 5126 ? b.readFloatLE(at) : b.readUIntLE(at, size);
      })
    );
  };
  for (const hand of hands) {
    animator.applyAnimation(0, 0);
    assert.equal(hand.bones.length, 15);
    const name = (hand.side === 1 ? 'Cup' : 'Palm-1') + suffix;
    const wrist = asset.getFirstEntityByName(name);
    // In wrist coordinates, rendering the rest pose must reproduce every source vertex.
    const node = doc.nodes.find((n) => n.name === name + ' surface');
    const skin = doc.skins[node.skin],
      part = doc.meshes[node.mesh].primitives[0];
    const inv = read(skin.inverseBindMatrices),
      pos = read(part.attributes.POSITION);
    checkHandSurface(pos, read(part.indices).flat());
    const joints = read(part.attributes.JOINTS_0),
      weights = read(part.attributes.WEIGHTS_0);
    const shapes = part.targets.map((t) => read(t.POSITION));
    const indices = skin.joints.map((i) => asset.getFirstEntityByName(doc.nodes[i].name));
    const root = m.getWorldTransform(wrist).data;
    const anchored = pos.flatMap((p, i) => (p[1] >= 12 ? [i] : []));
    assert.ok(anchored.length > 10);
    for (const i of anchored) {
      assert.equal(indices[joints[i][3]].i, asset.getFirstEntityByName('Forearm' + hand.side + suffix).i);
      assert.equal(weights[i][3], 1);
    }
    function deform(angles, curl, spread = 0, trail = 0) {
      const before = m.getWorldTransform(wrist).data;
      articulateFingers(m, I, hand, angles, spread, trail);
      const matrices = indices.map((e) => m.getWorldTransform(e).data);
      assert.deepEqual(matrices[0], before);
      return pos.map((v, i) => {
        const p = v.map((x, k) => x + shapes[0][i][k] * curl[0] + shapes[1][i][k] * curl[1]);
        const dest = [0, 0, 0];
        weights[i].forEach((w, k) => {
          if (w === 0) return;
          const j = joints[i][k];
          const q = point(matrices[j], point(inv[j], p));
          for (let l = 0; l < 3; l++) dest[l] += w * q[l];
        });
        return dest;
      });
    }
    const neutral = deform(Array(15).fill(0), [0, 0]);
    neutral.forEach((v, i) => close(norm(minus(v, point(root, pos[i]))), 0));
    const raised = I.rotate((hand.side * Math.PI) / 2, [0, 0, 1]);
    const wave = { clip: 'wave', previousClip: 'look', fade: 1 };
    const free = [0, 0];
    const spread = openGesture(wave, raised, free);
    close(spread, 1);
    close(openGesture(wave, I, free), 0);
    const start = load('@/constants/household-clips.json').stretch[0] / 60;
    close(openGesture({ ...wave, clip: 'stretch', sample: start }, raised, free), 0.6);
    close(openGesture({ ...wave, clip: 'stretch', sample: start + 3.2 }, raised, free), 1);
    close(openGesture({ clip: 'idle', previousClip: 'stretch', previous: start + 3.2, fade: 0.5 }, raised, free), 0.5);
    const repeat = { clip: 'stretch', previousClip: 'stretch', sample: start, previous: start + 3.2, fade: 0.5 };
    close(openGesture(repeat, raised, free), 0.8);
    close(openGesture(wave, raised, [0.87, 0]), 0);
    close(openGesture(wave, raised, [0, 0.52]), 0);
    const fan = deform(fingerAngles(free), free, spread);
    for (const i of anchored) close(norm(minus(fan[i], neutral[i])), 0);
    const tip = (bone) => joints.findIndex((slots, i) => slots[0] === bone && weights[i][0] > 0.98);
    const lead = deform(fingerAngles(free), free, spread, -0.5);
    const follow = deform(fingerAngles(free), free, spread, 0.5);
    assert.ok(norm(minus(lead[tip(12)], follow[tip(12)])) > 0.005);
    close(norm(minus(lead[tip(15)], follow[tip(15)])), 0);
    const width = (pose) => norm(minus(pose[tip(3)], pose[tip(12)]));
    const relax = (weights) => fingerAngles(weights, undefined, 0, undefined, hand.side, 0.2);
    const early = fingerAngles(free, undefined, 0, undefined, hand.side, 0.04);
    assert.ok(early[9] > early[6] && early[6] > 0 && early[3] === 0 && early[0] === 0);
    const swing = (trail) => fingerAngles(free, undefined, 0, undefined, hand.side, 0.3, trail);
    const outwards = swing(0.25), returning = swing(-0.25);
    assert.ok(returning[0] < outwards[0] && returning[6] > outwards[6] && returning[9] > outwards[9]);
    assert.deepEqual(returning.slice(12), outwards.slice(12));
    const softened = deform(relax(free), free);
    assert.ok(norm(minus(softened[tip(12)], neutral[tip(12)])) > 0.01);
    close(norm(minus(softened[tip(15)], neutral[tip(15)])), 0);
    assert.ok(width(fan) > width(neutral) + 0.012, id + ' fingers must open outwards');
    let last = width(fan);
    for (let j = 1; j <= 15; j++) {
      const fade = openGesture({ clip: 'look', previousClip: 'wave', fade: j / 15 }, raised, free);
      const relaxed = deform(fingerAngles(free), free, fade);
      assert.ok(width(relaxed) <= last);
      last = width(relaxed);
      if (j === 15) assert.deepEqual(relaxed, neutral);
    }
    for (let i = 0; i < 15; i++) {
      const angles = Array(15).fill(0);
      angles[i] = 0.38;
      const surface = deform(angles, [0, 0]);
      const moved = surface.map((v, k) => norm(minus(v, neutral[k])));
      assert.ok(Math.max(...moved) > 0.003, FINGER_NAMES[i] + ' disconnected');
      const other = 1 + 3 * ((Math.floor(i / 3) + 2) % 5) + 2;
      const remote = joints.findIndex((slots, k) => slots[0] === other && weights[k][0] > 0.98);
      assert.ok(remote >= 0);
      close(moved[remote], 0);
    }
    // Opposing muscle states are allowed to affect a free hand only.
    for (const curl of [
      [1, 0],
      [0, 0.92],
      [0.87, 0],
    ]) {
      const flex = fingerAngles(curl);
      assert.deepEqual(relax(curl), flex);
      assert.deepEqual(fingerAngles(curl, undefined, 0, undefined, hand.side, 0.3, -0.25), flex);
      assert.deepEqual(fingerAngles(curl, Array(15).fill(0.08)), flex);
      const pose = deform(flex, curl);
      assert.ok(pose.every((v) => v.every(Number.isFinite)));
      const moved = pose.map((v, i) => norm(minus(v, neutral[i])));
      assert.ok(Math.max(...moved) > 0.03 && Math.max(...moved) < 0.13);
    }
    for (const hz of [30, 60, 120]) {
      let curl = [0, 0];
      for (let i = 0; i < hz; i++) curl = blendFingers(i < hz / 2 ? [1, 0] : [0, 0], curl, 1 / hz);
      const open = deform(fingerAngles(curl), curl);
      open.forEach((v, i) => close(norm(minus(v, neutral[i])), 0));
    }
    if (id === 'mia') {
      // Check the actual waved hand against the bangle in forearm space.
      // A wrist triangle can cut the narrow rim even when its vertices
      // fit inside the widest ellipse. Intersect edges at every ring
      // height and compare the sections with the actual polygon sides.
      const { householdArms, carryFreeShoulders, finishShoulders } = load('@/utils/native-household-arms');
      const { shoulderFrame } = load('@/utils/native-household-girdle');
      const rig = householdArms(asset, m, suffix);
      const side = hand.side === 1 ? 1 : 0;
      const arm = rig.arms[side];
      const forearm = doc.nodes.find((n) => n.name === 'Forearm' + hand.side + suffix + ' surface');
      const band = doc.meshes[forearm.mesh].primitives.find((p) => doc.materials[p.material].name.endsWith(' metal'));
      const ring = read(band.attributes.POSITION);
      const sections = [...new Set(ring.map((v) => v[1]))].map((height) => {
        const row = ring.filter((v) => v[1] === height);
        const cx = row.reduce((sum, v) => sum + v[0], 0) / row.length;
        const cz = row.reduce((sum, v) => sum + v[2], 0) / row.length;
        row.sort((a, b) => Math.atan2(a[2] - cz, a[0] - cx) - Math.atan2(b[2] - cz, b[0] - cx));
        const sides = row.map(([x, , z], i) => {
          const [u, , v] = row[(i + 1) % row.length];
          const length = Math.hypot(u - x, v - z);
          return { x, z, dx: (u - x) / length, dz: (v - z) / length };
        });
        return { height, sides };
      });
      const triangles = read(part.indices).flat();
      const edges = [];
      for (let j = 0; j < triangles.length; j += 3) {
        for (let k = 0; k < 3; k++) {
          const a = triangles[j + k],
            b = triangles[j + ((k + 1) % 3)];
          if (a < b) edges.push([a, b]);
        }
      }
      for (const clip of ['wave', 'stretch']) {
        const gesture = { clip, previousClip: clip, fade: 1 };
        const [first, last] = load('@/constants/household-clips.json')[clip];
        let history,
          firstSpan,
          clearance = Infinity;
        for (let tick = first; tick <= last; tick++) {
          animator.applyAnimation(0, tick / 60);
          const frame = shoulderFrame(history, 1 / 60, [0, 0], false);
          const current = { ...gesture, sample: tick / 60 };
          carryFreeShoulders(m, rig, current, frame);
          finishShoulders(m, I, rig, frame);
          history = frame.next;
          const open = openGesture(current, m.getTransform(arm.shoulder), free);
          const angles = fingerAngles(free, undefined, 0, undefined, hand.side, history[side].reachCurl, history[side].trail);
          const skinPoints = deform(angles, free, open, history[side].trail);
          if (clip === 'wave' && hand.side === -1) {
            if (tick === first + 48) firstSpan = width(skinPoints);
            if (tick === first + 72) {
              const secondSpan = width(skinPoints);
              console.log(id, 'wave fingertip spans (mm)', firstSpan * 1000, secondSpan * 1000);
              assert.ok(firstSpan - secondSpan > 0.008 && secondSpan > 0.04);
            }
          }
          const basis = m.getWorldTransform(arm.elbow).data;
          const square = basis[0] ** 2 + basis[1] ** 2 + basis[2] ** 2;
          const local = skinPoints.map((v) => {
            const x = v[0] - basis[12],
              y = v[1] - basis[13],
              z = v[2] - basis[14];
            return [0, 4, 8].map((k) => (basis[k] * x + basis[k + 1] * y + basis[k + 2] * z) / square);
          });
          for (const { height, sides } of sections) {
            let hits = 0;
            for (const [a, b] of edges) {
              const u = local[a],
                v = local[b];
              if (u[1] < height === v[1] < height) continue;
              hits++;
              const t = (height - u[1]) / (v[1] - u[1]);
              const x = u[0] + t * (v[0] - u[0]),
                z = u[2] + t * (v[2] - u[2]);
              for (const side of sides) {
                clearance = Math.min(clearance, side.dx * (z - side.z) - side.dz * (x - side.x));
              }
            }
            assert.ok(hits > 20 && clearance > 0, clip + ' bangle at ' + (tick - first) + ' clearance ' + clearance);
          }
        }
        console.log(id, hand.side, clip, 'minimum bangle clearance (rig units)', clearance);
      }
    }
    console.log(id, hand.side, pos.length, 'vertices: 15 isolated joints, grip, pinch and full release passed');
  }
}

// Changing one path must not silently disable the other hand or its passive bands.
{
  const pose = { angles: zero(), moments: zero(), support: [0, 0], upright: 1 };
  const distal = TRUNK_AXES + FINGER_BASE + 2;
  pose.angles[distal] = pose.angles[distal + SIDE_AXES] = -0.3;
  pose.moments[distal] = pose.moments[distal + SIDE_AXES] = 0.22;
  const muscleScale = Array(MUSCLES.length).fill(1),
    bandScale = Array(LIGAMENTS.length).fill(1);
  const deep = MUSCLES.findIndex((m) => m.id === 'flexor digitorum profundus index.-1');
  const plate = LIGAMENTS.findIndex((l) => l.id === 'index.dip-volar-plate.-1');
  const full = stepBody(undefined, pose, false, 1 / 60);
  muscleScale[deep] = 0;
  const limited = stepBody(undefined, pose, false, 1 / 60, 1, { muscleScale });
  assert.ok(full.muscles.tension[deep] > 0 && limited.muscles.tension[deep] === 0);
  assert.deepEqual(full.ligaments, limited.ligaments);
  bandScale[plate] = 0;
  const free = stepBody(undefined, pose, false, 1 / 60, 1, { bandScale });
  assert.deepEqual(full.muscles, free.muscles);
  assert.ok(full.ligaments.tensions[plate] > 0 && free.ligaments.tensions[plate] === 0);
  close(full.ligaments.moments[distal + SIDE_AXES], free.ligaments.moments[distal + SIDE_AXES]);
  close(full.muscles.torque[distal + SIDE_AXES], limited.muscles.torque[distal + SIDE_AXES]);
}
