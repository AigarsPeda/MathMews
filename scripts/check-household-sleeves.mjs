/** node scripts/check-household-sleeves.mjs [path/to/mia.glb] */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createGameLoader } from "./game-loader.mjs";
import {
  enableActorCrossfade,
  openAnimatedModel,
} from "./check-cat-turning.mjs";

const load = createGameLoader();
const { beginScene, advanceScene } = load("@/utils/household-motion");
const { FLOOR_Y } = load("@/utils/native-room-geometry");
const { householdArms, carryFreeShoulders, finishShoulders } = load(
  "@/utils/native-household-arms",
);
const { shoulderFrame } = load("@/utils/native-household-girdle");
const { householdPosture, articulateSpine } = load(
  "@/utils/native-household-posture",
);
const { householdGarment, garmentJointWeights } = load(
  "@/utils/native-household-cloth",
);
const { unit } = load("@/constants/household-gaits.json");
const clips = load("@/constants/household-clips.json");
const dt = 1 / 60;

if (process.argv[3] === "--sheet")
  assert.ok(process.argv[4]?.endsWith(".png"), "Expected --sheet path.png");
const sheet =
  process.argv[3] === "--sheet"
    ? (await import("./3d/sleeve-sheet.mjs")).sleeveSheet(process.argv[4])
    : null;
const file = process.argv[2] ?? "assets/3d/household/cafe/mia.glb";
const bytes = fs.readFileSync(file);
const end = 20 + bytes.readUInt32LE(12);
const doc = JSON.parse(bytes.subarray(20, end));
const { asset, animator, transforms } = openAnimatedModel(file);
const identity = transforms.createIdentityMatrix();
const mesh = (entity) => doc.meshes[doc.nodes[entity.i].mesh];
asset.getMorphTargetCountAt = (entity) =>
  mesh(entity).primitives[0].targets?.length ?? 0;
enableActorCrossfade();

function read(index) {
  const a = doc.accessors[index];
  const view = doc.bufferViews[a.bufferView];
  const Type = {
    5121: Uint8Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array,
  }[a.componentType];
  const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
  assert.ok(Type && width && !a.sparse, "Unsupported sleeve accessor " + index);
  const offset =
    bytes.byteOffset + end + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const stride = view.byteStride ?? width * Type.BYTES_PER_ELEMENT;
  const scale = a.normalized ? 1 / (2 ** (8 * Type.BYTES_PER_ELEMENT) - 1) : 1;
  return Array.from({ length: a.count }, (_, i) =>
    Array.from(
      new Type(bytes.buffer, offset + i * stride, width),
      (v) => v * scale,
    ),
  );
}

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (v) => Math.sqrt(dot(v, v));
const distance = (a, b) => length(minus(a, b));

// The mesh is a UV grid. Keep both seam copies for gap tests but count
// each column only once when comparing lengths between neighbouring rings.
function topology(uv, rest, indices, fold) {
  const rows = new Map();
  uv.forEach(([u, v], i) => {
    assert.ok(Number.isFinite(u) && Number.isFinite(v));
    if (!rows.has(v)) rows.set(v, []);
    rows.get(v).push(i);
  });
  const rings = [...rows.keys()]
    .sort((a, b) => b - a)
    .map((v) => rows.get(v).sort((a, b) => uv[a][0] - uv[b][0]));
  const columns = rings[0].map((i) => uv[i][0]);
  assert.ok(
    rings.length > 1 &&
      columns.length >= 4 &&
      new Set(columns).size === columns.length,
  );
  const edges = [];
  const sections = [];
  for (const [r, ring] of rings.entries()) {
    assert.deepEqual(
      ring.map((i) => uv[i][0]),
      columns,
      "Incomplete sleeve UV ring " + r,
    );
    if (ring.some((i) => fold[i]))
      sections.push({ ring, area: section(ring, rest) * unit ** 2 });
    if (!r) continue;
    for (const [j, i] of ring.slice(0, -1).entries()) {
      const k = rings[r - 1][j];
      const size = distance(rest[i], rest[k]) * unit;
      assert.ok(size > 0, "Collapsed bind edge at vertex " + i);
      if (fold[i] || fold[k])
        edges.push({
          i,
          k,
          size,
          next: fold[k] && r >= 2 ? rings[r - 2][j] : null,
        });
    }
  }
  assert.ok(sections.length > 1 && edges.length, "Missing elbow rings");
  assert.ok(indices.length && indices.length % 3 === 0);
  const faces = [];
  const links = new Set();
  const key = (i, j) => Math.min(i, j) * rest.length + Math.max(i, j);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = indices.slice(t, t + 3);
    links.add(key(a, b));
    links.add(key(b, c));
    links.add(key(c, a));
    const area =
      length(cross(minus(rest[b], rest[a]), minus(rest[c], rest[a]))) *
      unit ** 2;
    assert.ok(area > 0, "Degenerate bind triangle " + t / 3);
    faces.push({ a, b, c, area, elbow: fold[a] || fold[b] || fold[c] });
  }
  for (const { i, k } of edges)
    assert.ok(links.has(key(i, k)), `Missing longitudinal edge ${i}–${k}`);
  return { rings, edges, faces, sections };
}

// Magnitude of the vector area follows the arm through arbitrary rotations.
function section(ring, points) {
  const sum = [0, 0, 0];
  for (let j = 1; j < ring.length; j++) {
    const v = cross(points[ring[j - 1]], points[ring[j]]);
    for (let k = 0; k < 3; k++) sum[k] += v[k];
  }
  return length(sum) / 2;
}

function skinMatrix(world, inverse) {
  const out = Array(16).fill(0);
  for (let c = 0; c < 16; c += 4) {
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 4; k++)
        out[c + r] += world[4 * k + r] * inverse[c + k];
    }
  }
  return out;
}

function sleeve(entity, pivot) {
  const { primitives } = mesh(entity);
  assert.equal(primitives.length, 1, "Expected one continuous sleeve grid");
  const { attributes: a, targets, indices, mode = 4 } = primitives[0];
  assert.equal(mode, 4, "Expected indexed triangles");
  const skin = doc.skins[doc.nodes[entity.i].skin];
  const inverse = read(skin.inverseBindMatrices);
  const rest = read(a.POSITION),
    normals = read(a.NORMAL);
  const slots = read(a.JOINTS_0),
    weights = read(a.WEIGHTS_0);
  const deltas = targets.map((t) => ({
    p: read(t.POSITION),
    n: read(t.NORMAL),
  }));
  const height = rest.map((p) =>
    Math.abs(p[1] - doc.nodes[pivot.i].translation[1]),
  );
  const light = read(a.COLOR_0).flatMap(([r, g, b], i) =>
    height[i] < 32 ? [0.2126 * r + 0.7152 * g + 0.0722 * b] : [],
  );
  assert.ok(
    Math.min(...light) > 0.9 * Math.max(...light),
    "Heavy painted elbow shadow",
  );
  for (const [j, name] of mesh(entity).extras.targetNames.entries()) {
    if (name === "Armhole" || name === "Overhead") continue;
    for (const [i, h] of height.entries()) {
      if (h > 46.01)
        assert.ok(
          length(deltas[j].p[i]) < 0.0001,
          name + " moved cuff or shoulder",
        );
    }
  }
  // The shoulder cap borrows torso normals at the armhole. Use the actual
  // half-angle joint's influence to isolate the elbow for fold and strain tests.
  const joint = skin.joints.indexOf(pivot.i);
  const fold = slots.map((row, i) =>
    row.some((slot, j) => slot === joint && weights[i][j] > 0),
  );
  const grid = topology(read(a.TEXCOORD_0), rest, read(indices).flat(), fold);
  const points = rest.map(() => [0, 0, 0]),
    directions = rest.map(() => [0, 0, 0]);
  for (const w of weights)
    assert.ok(
      w.every((x) => x >= 0) && Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-5,
    );

  function deform(blend) {
    assert.equal(blend.length, deltas.length);
    const matrices = skin.joints.map((i, j) =>
      skinMatrix(transforms.getWorldTransform({ i }).data, inverse[j]),
    );
    for (let i = 0; i < rest.length; i++) {
      const p = rest[i].slice(),
        n = normals[i].slice();
      for (let j = 0; j < blend.length; j++) {
        for (let k = 0; k < 3; k++) {
          p[k] += blend[j] * deltas[j].p[i][k];
          n[k] += blend[j] * deltas[j].n[i][k];
        }
      }
      // The resident bones rotate with a common uniform scale. Normals
      // use the same linear transform as positions, without translation.
      const point = points[i].fill(0),
        normal = directions[i].fill(0);
      for (let j = 0; j < 4; j++) {
        const w = weights[i][j];
        if (!w) continue;
        const m = matrices[slots[i][j]];
        for (let k = 0; k < 3; k++) {
          point[k] +=
            w * (m[k] * p[0] + m[k + 4] * p[1] + m[k + 8] * p[2] + m[k + 12]);
          normal[k] += w * (m[k] * n[0] + m[k + 4] * n[1] + m[k + 8] * n[2]);
        }
      }
      const scale = length(normal);
      for (let k = 0; k < 3; k++) normal[k] /= scale;
    }
  }
  return { ...grid, points, directions, deform };
}

function measure(
  { points: p, directions: n, faces, rings, sections, edges },
  stats,
  tick,
) {
  for (const [t, { a, b, c, area, elbow }] of faces.entries()) {
    const face = cross(minus(p[b], p[a]), minus(p[c], p[a]));
    const size = length(face);
    if (!(size / area > 0.001)) stats.collapsed ??= { tick, t };
    stats.triangle = Math.min(stats.triangle, size / area);
    if (!elbow) continue;
    const normal = [0, 1, 2].map((k) => n[a][k] + n[b][k] + n[c][k]);
    const cosine = dot(face, normal) / (size * length(normal));
    if (!Number.isFinite(cosine) || cosine < stats.cosine)
      stats.worst = { tick, t };
    stats.cosine = Math.min(stats.cosine, cosine);
    if (cosine < 0) stats.flips++;
  }
  for (const ring of rings) {
    stats.gap = Math.max(
      stats.gap,
      distance(p[ring[0]], p[ring.at(-1)]) * 1000,
    );
  }
  for (const { ring, area } of sections) {
    const ratio = section(ring, p) / area;
    stats.minArea = Math.min(stats.minArea, ratio);
    stats.maxArea = Math.max(stats.maxArea, ratio);
  }
  for (const { i, k, size, next } of edges) {
    const span = distance(p[i], p[k]);
    // Curvature along the yarn detects a sharp hinge even if stitch lengths
    // and section areas are acceptable. Report the tightest radius in mm.
    if (next !== null) {
      const a = minus(p[k], p[i]);
      const b = minus(p[next], p[k]);
      const angle = Math.atan2(length(cross(a, b)), dot(a, b));
      if (angle > 0)
        stats.radius = Math.min(
          stats.radius,
          (500 * (span + length(b))) / angle,
        );
    }
    const strain = span / size - 1;
    if (strain < stats.minStrain) stats.tight = { tick, i, k };
    stats.minStrain = Math.min(stats.minStrain, strain);
    stats.maxStrain = Math.max(stats.maxStrain, strain);
  }
}

const suffix = ".001";
const arms = householdArms(asset, transforms, suffix);
const spine = householdPosture(asset, transforms, suffix);
const cloth = householdGarment(
  asset,
  suffix,
  "Pullover surface",
  0.094,
  transforms,
);
assert.ok(arms && spine && cloth, "Expected a compatible Mia rig and garment");
assert.equal(arms.arms.length, 2, "Expected both arms");
const sleeves = arms.arms.map(({ shoulder, side }) => {
  const bend = cloth.bends.find((b) => b.upper?.i === shoulder.i);
  assert.ok(bend?.fold, "Missing sleeve correction for arm " + side);
  const layers = ["day", "night"].map((layer) => ({
    layer,
    surface: sleeve(bend[layer], bend.fold),
  }));
  return { bend, side, layers };
});

function check(clip) {
  const wait = (x) => ({
    activity: "wait",
    path: [[x, FLOOR_Y, 0]],
    facing: 0,
  });
  const scene = {
    trips: {
      alex: wait(-8),
      mia: { ...wait(0), activity: clip },
      maple: wait(12),
    },
  };
  let state = beginScene(scene),
    shoulders,
    posture;
  for (const arm of sleeves) {
    arm.folds = [];
    for (const layer of arm.layers)
      layer.stats = {
        triangle: Infinity,
        radius: Infinity,
        cosine: 1,
        flips: 0,
        gap: 0,
        minArea: Infinity,
        maxArea: 0,
        minStrain: Infinity,
        maxStrain: -Infinity,
      };
  }
  let tick = 0;
  while (true) {
    state = advanceScene(scene, state, dt, [10, FLOOR_Y, 4]);
    const actor = state.actors.mia;
    if (actor.clip !== clip && !(actor.previousClip === clip && actor.fade < 1))
      break;
    assert.ok(
      ++tick < 2 * (clips[clip][1] - clips[clip][0]),
      "Gesture did not finish",
    );
    animator.applyAnimation(0, actor.sample);
    if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
    const frame = shoulderFrame(shoulders, dt, [0, 0], false);
    carryFreeShoulders(transforms, arms, actor, frame);
    finishShoulders(transforms, identity, arms, frame);
    shoulders = frame.next;
    posture = articulateSpine(transforms, identity, spine, {
      previous: posture,
      small: true,
      seconds: dt,
      loads: { hands: 0 },
    });
    for (const arm of sleeves) {
      arm.folds = garmentJointWeights(
        transforms,
        identity,
        arm.bend,
        arm.folds,
        dt,
        cloth.release,
      );
      for (const { layer, surface, stats } of arm.layers) {
        surface.deform(arm.folds);
        measure(surface, stats, tick);
        if (sheet && clip === "wave" && arm.side === -1) {
          sheet.add(
            tick,
            layer,
            surface,
            transforms.getWorldTransform(arm.bend.joint).translation,
          );
        }
      }
    }
  }
  assert.ok(tick, "No samples for " + clip);
  console.log(
    `Mia ${clip}, ${tick} ticks at 60 Hz. Ratios relative to bind pose.`,
  );
  for (const { side, layers } of sleeves) {
    for (const { layer, stats } of layers) report(clip, side, layer, stats);
  }
}

// Regression bounds for the mobile knit, measured relative to its own rest pose.
function report(clip, side, layer, s) {
  const failures = [];
  if (!(s.cosine > 0))
    failures.push(
      `invalid fold at tick ${s.worst?.tick}, triangle ${s.worst?.t}`,
    );
  if (s.collapsed)
    failures.push(
      `collapsed triangle ${s.collapsed.t} at tick ${s.collapsed.tick}`,
    );
  if (!(s.minArea >= 0.91 && s.maxArea <= 1.09))
    failures.push("elbow area outside 0.91–1.09× bind");
  if (!(s.minStrain >= -0.45 && s.maxStrain <= 0.25))
    failures.push("stitch spacing outside 55–125% of bind");
  if (!Number.isFinite(s.radius) || s.radius < 10)
    failures.push("elbow yarn bend radius below 10 mm or missing");
  if (!(s.gap < 0.01)) failures.push("open UV seam");
  const percent = (x) => (100 * x).toFixed(1) + "%";
  console.log(
    `  arm ${side} ${layer}`,
    `flips ${s.flips}, min fold dot ${s.cosine.toFixed(3)}, min triangle ${s.triangle.toFixed(3)}×,`,
    `min yarn radius ${s.radius.toFixed(1)} mm, seam ${s.gap.toFixed(3)} mm, elbow area ${s.minArea.toFixed(3)}–${s.maxArea.toFixed(3)}×,`,
    `strain ${percent(s.minStrain)} to ${percent(s.maxStrain)} (tightest at tick ${s.tight?.tick}, edge ${s.tight?.k}–${s.tight?.i})`,
  );
  if (failures.length) {
    console.error("FAIL", clip, side, layer, failures.join(", "));
    process.exitCode = 1;
  }
}

for (const clip of ["wave", "stretch"]) check(clip);
if (sheet) await sheet.save();
