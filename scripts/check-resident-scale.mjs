// Measure everyone who lives in the apartment against its furniture.
// One world unit is one metre. Heights come from the shipped GLBs, sizes of
// the furniture and the cat from the same runtime scale as the room.
// Prints a report. Add --strict to fail on sizes outside the real-life ranges.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { CAT_DECORATION_IDS } = load('@/constants/cat-decorations');
const { getDecorationDefaultPlacementScale } = load('@/constants/decoration-variants');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { fitApartmentToViewport } = load('@/utils/room-pack');
const { createDefaultGameSave } = load('@/utils/game-storage');
const { householdFloor } = load('@/utils/household');
const { apartmentObjects } = load('@/utils/apartment-world');
const cm = (value) => Math.round(value * 100);

// The room frames of an iPhone SE, a regular and a large iPhone and an iPad.
// They match the frames of check-room-packs.
const screens = {
  'iPhone SE': { width: 288, height: 318, sizeScale: 1.05 },
  iPhone: { width: 361, height: 394, sizeScale: 1.15 },
  'iPhone Max': { width: 398, height: 427, sizeScale: 1.21 },
  iPad: { width: 716, height: 695, sizeScale: 1.77 },
};
for (const frame of Object.values(screens)) frame.sizeScale = roomObjectScale(frame.width);
const petSize = (frame) => roomCatSize(frame.width);

// --- Characters -----------------------------------------------------------
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}
function compose([tx, ty, tz] = [0, 0, 0], [x, y, z, w] = [0, 0, 0, 1], [sx, sy, sz] = [1, 1, 1]) {
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const apply = (m, [x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
const arrays = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

// Every visible vertex in the first frame of the clip, with the name of the
// node or the strongest joint that carries it.
function pose(file, clip) {
  const bytes = fs.readFileSync(file);
  const length = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + length));
  const read = (index) => {
    const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView];
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], Type = arrays[a.componentType];
    const stride = view.byteStride ?? width * Type.BYTES_PER_ELEMENT;
    const start = 28 + length + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) => {
      const from = start + i * stride;
      return [...new Type(bytes.buffer.slice(bytes.byteOffset + from, bytes.byteOffset + from + width * Type.BYTES_PER_ELEMENT))];
    });
  };
  const nodes = gltf.nodes.map((node) => ({ ...node }));
  const animation = clip ? gltf.animations.find((a) => a.name === clip) : gltf.animations[0];
  assert.ok(animation, file + ' ' + clip);
  for (const { target, sampler } of animation.channels)
    if (target.path !== 'weights') nodes[target.node][target.path] = read(animation.samplers[sampler].output)[0];
  const world = [];
  const visit = (i, parent) => {
    const node = nodes[i];
    const local = node.matrix ?? compose(node.translation, node.rotation, node.scale);
    world[i] = parent ? multiply(parent, local) : local;
    node.children?.forEach((child) => visit(child, world[i]));
  };
  gltf.scenes[gltf.scene ?? 0].nodes.forEach((i) => visit(i));
  const points = [];
  nodes.forEach((node, i) => {
    // Pyjamas, steam and similar parts are scaled away until needed.
    if (node.mesh === undefined || !world[i] || Math.hypot(...world[i].slice(0, 3)) < 1e-5) return;
    const skin = node.skin === undefined ? undefined : gltf.skins[node.skin];
    const inverse = skin && read(skin.inverseBindMatrices);
    const joints = skin?.joints.map((joint, k) => multiply(world[joint], inverse[k]));
    for (const { attributes } of gltf.meshes[node.mesh].primitives) {
      const slots = skin && read(attributes.JOINTS_0), weights = skin && read(attributes.WEIGHTS_0);
      read(attributes.POSITION).forEach((p, v) => {
        if (!skin) return points.push({ p: apply(world[i], p), part: node.name });
        const out = [0, 0, 0];
        let part, strongest = 0;
        slots[v].forEach((slot, k) => {
          const weight = weights[v][k];
          if (!weight) return;
          const q = apply(joints[slot], p);
          for (let axis = 0; axis < 3; axis++) out[axis] += weight * q[axis];
          if (weight > strongest) [strongest, part] = [weight, nodes[skin.joints[slot]].name];
        });
        points.push({ p: out, part });
      });
    }
  });
  return points;
}
const extent = (points, axis) => {
  const values = points.map(({ p }) => p[axis]).filter(Number.isFinite);
  return { min: values.reduce((a, b) => Math.min(a, b)), max: values.reduce((a, b) => Math.max(a, b)) };
};
const top = (points, floor) => extent(points, 1).max - floor;

function adult(id) {
  const points = pose('assets/3d/household/cafe/' + id + '.glb');
  const floor = extent(points.filter(({ part }) => part.startsWith('Foot')), 1).min;
  const head = points.filter(({ part }) => part.startsWith('Head'));
  const width = extent(points, 0);
  return { height: top(points, floor), head: extent(head, 1).max - extent(head, 1).min, width: width.max - width.min };
}
function animal(points, back, trunk) {
  const floor = extent(points, 1).min;
  const body = points.filter(({ part }) => trunk.test(part));
  const length = extent(body, 2);
  return { height: top(points, floor), back: top(points.filter(({ part }) => back.test(part)), floor), length: length.max - length.min };
}
const alex = adult('alex'), mia = adult('mia');
const maple = animal(pose('assets/3d/household/maple.glb'), /^Body/, /^(Body|Head)/);
const cats = Object.fromEntries(['orange', 'grey', 'white'].map((skin) => [
  skin, animal(pose('assets/3d/native/cat-' + skin + '.glb', 'idle'), /^(chest|belly|pelvis)/, /^(chest|belly|pelvis|neck|head|nose)/),
]));

// --- Furniture ------------------------------------------------------------
function place(id, frame, scale = getDecorationDefaultPlacementScale(id)) {
  const world = buildNativeRoomWorld({
    ...frame, petSize: petSize(frame), toys: [], homeOffset: { x: 0, y: 0 },
    decorations: [{ decorationId: id, instanceId: 'item', scale, offset: { x: 0, y: 0 } }],
  });
  return { world, object: world.objects[0] };
}
function measure(object, fixture) {
  const size = [0, 1, 2].map((k) => object.max[k] - object.min[k]);
  return {
    kind: fixture?.kind, height: size[1], long: Math.max(size[0], size[2]), short: Math.min(size[0], size[2]),
    seat: fixture && ['sofa', 'chair'].includes(fixture.kind) ? fixture.height - FLOOR_Y : undefined,
    top: fixture?.top ? fixture.top - FLOOR_Y : undefined,
  };
}
const fixtureOf = (object, room) => householdFloor(apartmentObjects({ [room]: { objects: [object] } }, room).objects).fixtures[0];

// Full bed frames include headboard and foot rail. The night animation
// needs room for Alex under the duvet, including his sleeves and feet.
// check-household-bedtime samples those contacts in the actual meshes.
const usual = {
  sofa: ['seat', 0.38, 0.53], chair: ['seat', 0.4, 0.78], bed: ['long', 2.1, 2.60], desk: ['top', 0.68, 0.8],
  table: ['top', 0.68, 0.8], counter: ['top', 0.85, 0.98], fridge: ['height', 1.4, 2.45],
};
const relevant = CAT_DECORATION_IDS.filter((id) => /sofa|chair|stool|bedroom(Double)?Bed|^desk|table|counter|island|fridge|pantry/i.test(id));
function survey(frame) {
  const found = {};
  for (const id of relevant) {
    const { object } = place(id, frame);
    if (!object) continue;
    const size = measure(object, fixtureOf(object, 'livingRoom'));
    if (usual[size.kind]) (found[size.kind] ??= []).push([id, size[usual[size.kind][0]]]);
  }
  return found;
}

const report = {};
const outside = [];
console.log('Residents (cm)');
console.log('  Alekss', cm(alex.height), 'head', cm(alex.head), '| Mija', cm(mia.height), 'head', cm(mia.head),
  '| Maple to ears', cm(maple.height), 'back', cm(maple.back), 'length', cm(maple.length));
assert.ok(alex.height > mia.height && mia.height > maple.height, 'the order of heights');
for (const [name, frame] of Object.entries(screens)) {
  const { catScale } = place('sofaA', frame).world;
  const line = Object.entries(cats).map(([skin, cat]) => skin + ' ' + [cat.height, cat.back, cat.length].map((v) => cm(v * catScale)).join('/'));
  console.log('\n' + name + ' ' + frame.width + ' px: cat ears/back/length ' + line.join(', '));
  report[name] = cats.orange.back * catScale;
  const found = survey(frame);
  for (const [kind, items] of Object.entries(found)) {
    const [what, from, to] = usual[kind];
    const values = items.map(([, value]) => value).filter((v) => v !== undefined).sort((a, b) => a - b);
    if (!values.length) continue;
    const low = items.filter(([, value]) => value < from), high = items.filter(([, value]) => value > to);
    for (const [id, value] of [...low, ...high]) outside.push(name + ' ' + id + ' ' + what + ' ' + cm(value));
    console.log('  shop', kind.padEnd(8), what.padEnd(6), 'min/median/max', [values[0], values[values.length >> 1], values.at(-1)].map(cm).join('/'),
      'usual', cm(from) + '-' + cm(to), 'below', low.length, 'above', high.length, 'of', values.length);
  }
  const pet = fitApartmentToViewport(createDefaultGameSave().pet, frame);
  for (const [room, layout] of Object.entries({ livingRoom: pet, ...pet.homeRooms })) {
    const world = buildNativeRoomWorld({
      ...frame, petSize: petSize(frame), decorations: layout.placedDecorations ?? [], toys: layout.placedToys ?? [], homeOffset: { x: 0, y: 0 },
    });
    for (const object of world.objects) {
      const size = measure(object, fixtureOf(object, room));
      console.log('  start', object.modelId.padEnd(14), 'height', cm(size.height), 'footprint', cm(size.long) + 'x' + cm(size.short),
        ...(size.seat ? ['seat', cm(size.seat)] : []), ...(size.top ? ['worktop', cm(size.top)] : []));
    }
  }
}
const [small, large] = [Math.min(...Object.values(report)), Math.max(...Object.values(report))];
console.log('\nCat across screens: ' + cm(small) + '-' + cm(large) + ' cm at the back, ' + Math.round((large / small - 1) * 100) + '% difference.');
if (process.argv.includes('--list')) console.log('\nOutside the usual range:\n' + outside.join('\n'));
else console.log('Outside the usual range: ' + outside.length + ' (use --list).');
if (process.argv.includes('--strict')) {
  assert.ok(large / small < 1.03, 'the cat has the same size on every screen');
  assert.equal(outside.length, 0, 'furniture outside the usual range');
}
