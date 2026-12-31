/** Check the shipped meshes in the two furnished bedrooms, including the return motion. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const { fingerAngles } = load('@/utils/household-fingers');
const { householdFingers, articulateFingers } = load('@/utils/native-household-fingers');
const { blendFingers, fingerWeights, followAction, lookIntoTurn } = load('@/utils/native-household-gestures');
const { duvetWeights, garmentJointWeights, garmentWeights } = load('@/utils/native-household-cloth');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentObjects } = load('@/utils/apartment-world');
const { facingPoint, householdFloor, planScene } = load('@/utils/household');
const { nextBeat } = load('@/utils/household-routine');
const { householdPosture, articulateSpine } = load('@/utils/native-household-posture');
const { beginScene, advanceScene, avoidOccupant, residentPoint } = load('@/utils/household-motion');
const { propsAt, handTargets, bedCoverScale } = load('@/utils/household-props');
const { bedTime, bedPhase, outfitAt } = load('@/utils/household-bedtime');
const { shoulderFrame } = load('@/utils/native-household-girdle');
const {
  householdArms,
  carryFreeShoulders,
  finishShoulders,
  reachHouseholdProps,
  climbPosture,
  braceOnSeat,
  clearWaist,
} = load('@/utils/native-household-arms');
const { householdLegs, plantHouseholdFeet, supportedFeet, residentRise } = load('@/utils/native-household-legs');
const clips = load('@/constants/household-clips.json');
const { unit } = load('@/constants/household-gaits.json');

// Removing one sleeper must not reinflate the bedspread under the other.
const atBed = [1, FLOOR_Y, 3];
const lyingDown = { position: atBed, pressure: 1 };
const gettingUp = { position: atBed, pressure: 0.3 };
for (const beds of [
  [lyingDown, gettingUp],
  [gettingUp, lyingDown],
]) {
  assert.equal(bedCoverScale({ beds }, atBed, false), bedCoverScale({ beds: [lyingDown] }, atBed, false));
}
assert.equal(bedCoverScale(undefined, atBed, false), 1);
assert.equal(bedCoverScale(undefined, atBed, true), 6.6);

const bedHz = process.argv.includes('--120hz') ? 120 : 60;
const cat = [8.25, FLOOR_Y, 4.2];
const point = (m, x = 0, y = 0, z = 0) => [0, 1, 2].map((k) => m[12 + k] + m[k] * x + m[k + 4] * y + m[k + 8] * z);
const local = (f, p) => {
  const x = p[0] - f.position[0],
    z = p[2] - f.position[2],
    c = Math.cos(f.front),
    s = Math.sin(f.front);
  return [(c * x - s * z) / f.scale, (p[1] - f.position[1]) / f.scale, (s * x + c * z) / f.scale];
};

// Area of a section through the garment. The vector area rotates with the
// limb, so lifting an arm cannot appear to flatten a sleeve.
function sectionArea(points) {
  let x = 0,
    y = 0,
    z = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length];
    x += a[1] * b[2] - a[2] * b[1];
    y += a[2] * b[0] - a[0] * b[2];
    z += a[0] * b[1] - a[1] * b[0];
  }
  return Math.hypot(x, y, z) / 2;
}

function geometry(name) {
  const file = fs.readFileSync('assets/3d/household/' + (name === 'props' ? '' : 'cafe/') + name + '.glb');
  const end = 20 + file.readUInt32LE(12);
  const model = JSON.parse(file.subarray(20, end));
  function positions(index, width = 3) {
    const a = model.accessors[index],
      view = model.bufferViews[a.bufferView];
    assert.equal(a.sparse, undefined);
    assert.equal(a.componentType, 5126);
    const start = end + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) =>
      Array.from({ length: width }, (_, k) => file.readFloatLE(start + i * (view.byteStride ?? width * 4) + k * 4))
    );
  }
  return (node) => {
    const entity = model.nodes.find((n) => n.name === node);
    const mesh = model.meshes[entity.mesh];
    const primitive = mesh.primitives[0];
    const vertices = positions(primitive.attributes.POSITION);
    if (!primitive.targets) return vertices;
    const fingers = /^(Palm-1|Cup)/.test(node);
    const bend = entity.skin != null;
    if (/Blazer|Pullover/.test(node)) assert.equal(primitive.targets.length, 16);
    else
      assert.deepEqual(
        mesh.extras.targetNames,
        fingers
          ? ['Grip', 'Pinch']
          : bend
            ? node.includes('Sleeve')
              ? ['Bend', 'Gather', 'Compression', 'Armhole', 'Lateral bend', 'Overhead']
              : ['Bend', 'Gather', 'Compression']
            : [
                'Folded',
                'Raised edge',
                'Corner pull',
                'Trailing cloth',
                'Over feet',
                'Breathing',
                'Arm tuck',
                'Near drape',
                'Far drape',
                'Left knee',
                'Right knee',
                'Chest loft',
                'Right loft',
                'Foot loft',
                'Left loft',
                'Centre loft',
              ]
      );
    const keys = primitive.targets.map((t) => positions(t.POSITION));
    const points = vertices.map(([x, y, z], i) => ({ x, y, z, deltas: keys.map((key) => key[i]) }));
    if (bend) {
      const skin = model.skins[entity.skin];
      const inverse = positions(skin.inverseBindMatrices, 16);
      const weights = positions(primitive.attributes.WEIGHTS_0, 4);
      const slots = model.accessors[primitive.attributes.JOINTS_0];
      const stream = model.bufferViews[slots.bufferView];
      const offset = end + 8 + (stream.byteOffset ?? 0) + (slots.byteOffset ?? 0);
      assert.equal(slots.componentType,5121);
      points.forEach((v,i)=>{
        v.influences=weights[i].flatMap((weight,k)=>{
          const j=file[offset+i*(stream.byteStride??4)+k];
          return weight ? [{node:model.nodes[skin.joints[j]].name,weight,inverse:inverse[j]}] : [];
        });
      });
    }
    if (/Prop Duvet|Blazer|Pullover|Thigh/.test(node)) {
      const index = model.accessors[primitive.indices],
        view = model.bufferViews[index.bufferView];
      const start = end + 8 + (view.byteOffset ?? 0) + (index.byteOffset ?? 0);
      assert.equal(index.componentType, 5123);
      points.triangles = [];
      for (let j = 0; j < index.count; j += 3)
        points.triangles.push([0, 1, 2].map((k) => file.readUInt16LE(start + 2 * (j + k))));
    }
    return points;
  };
}

// Index the deformed triangles along one axis. Checking nearby vertices
// alone missed the wrist crossing a single triangle of the binding.
function coverSurface(mesh, vertices) {
  const bins = new Map();
  const cell = (v) => Math.floor(v * 24);
  for (const indices of mesh.triangles) {
    const tri = indices.map((i) => vertices[i]);
    const [a, b, c] = tri;
    const minX = cell(Math.min(a[0], b[0], c[0])),
      maxX = cell(Math.max(a[0], b[0], c[0]));
    const minZ = cell(Math.min(a[2], b[2], c[2])),
      maxZ = cell(Math.max(a[2], b[2], c[2]));
    for (let i = minX; i <= maxX; i++)
      for (let j = minZ; j <= maxZ; j++) {
        const key = i + 64 * j;
        const list = bins.get(key);
        if (list) list.push(tri);
        else bins.set(key, [tri]);
      }
  }
  return (x, z) => {
    let top = -Infinity,
      lining = Infinity;
    for (const [a, b, c] of bins.get(cell(x) + 64 * cell(z)) ?? []) {
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        ex = c[0] - a[0],
        ez = c[2] - a[2];
      const det = dx * ez - ex * dz;
      if (Math.abs(det) < 1e-10) continue;
      const u = ((x - a[0]) * ez - (z - a[2]) * ex) / det;
      const v = (dx * (z - a[2]) - dz * (x - a[0])) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) {
        const y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
        top = Math.max(top, y);
        lining = Math.min(lining, y);
      }
    }
    return { top, lining };
  };
}

function furnished(pack) {
  const placed = createPackLayout(pack, PACK_FRAME);
  const bedroom = buildNativeRoomWorld({
    ...PACK_FRAME,
    petSize: (ROOM_CAT_SIZE * PACK_FRAME.sizeScale) / ROOM_OBJECT_SCALE,
    decorations: placed.placedDecorations,
    toys: placed.placedToys,
    homeOffset: placed.roomPetOffset,
    layerOrder: placed.roomLayerOrder,
  });
  const floor = householdFloor(apartmentObjects({ bedroom }, 'livingRoom').objects);
  const clock = { worldMs: 23 * 3600000, realMs: 0, speed: 1 };
  const { scene, schedule } = nextBeat(floor, cat, clock, undefined, undefined, undefined, 0);
  const morning = (pet) =>
    nextBeat(floor, pet, { ...clock, worldMs: 30 * 3600000 }, schedule, scene, beginScene(scene), 0).scene;
  const wake = morning(cat);
  // A cold start at 23:00 is already asleep. Replay the two sleep
  // errands at their actual approaches instead of skipping the climb.
  const jobs = {};
  for (const id of ['alex', 'mia']) {
    const errand = scene.trips[id].errand;
    jobs[id] = { ...errand, night: { ...errand.night, settled: false } };
  }
  const evening = (pet) => planScene(floor, schedule.agenda, pet, {}, scene.inventory, jobs);
  const sleep = evening(cat);
  if (pack === 'suiteBedroom') {
    // At the bedside drawer Alex is already only 18 cm from the rim.
    // Face away once and step back, without turning around twice.
    const trip = sleep.trips.alex;
    const from = facingPoint(trip.goal, trip.facing, 0.18);
    const approach = {
      ...sleep,
      trips: { ...sleep.trips, alex: { ...trip, path: [from, trip.goal] } },
    };
    const before = beginScene(approach);
    before.actors.alex.heading = trip.facing - Math.PI / 2;
    let state = beginScene(approach, before);
    let turn = 0,
      backing = false;
    for (let frame = 0; frame < 90 && !state.actors.alex.ready; frame++) {
      const { heading } = state.actors.alex;
      state = advanceScene(approach, state, 1 / 30, cat);
      const actor = state.actors.alex;
      turn += Math.abs(actor.heading - heading);
      if (actor.walking) {
        backing = true;
        assert.ok(Math.cos(actor.heading - trip.facing) > 0.99);
      }
    }
    assert.ok(backing && turn < Math.PI / 2 + 0.01, 'spinning at the drawer');
    assert.ok(state.actors.alex.ready && planar(state.actors.alex.position, trip.goal) < 0.001);
  }
  for (const id of ['alex', 'mia']) {
    const trip = wake.trips[id],
      front = trip.errand.night.station.fixture.front;
    assert.equal(trip.errand.night.kind, 'wake');
    assert.equal(sleep.trips[id].facing, trip.facing);
    assert.ok(planar(sleep.trips[id].goal, trip.goal) < 0.001);
    const side = trip.facing - front;
    if (pack === 'suiteModernBedroom' || id === 'alex') {
      assert.ok(
        Math.abs(side - ((id === 'alex' ? -1 : 1) * Math.PI) / 2) < 0.001,
        'missing side exit ' + pack + ' ' + id
      );
      // A cat can occupy the only clear side exit before the alarm.
      const blocked = morning(trip.goal).trips[id];
      assert.ok(planar(blocked.goal, trip.goal) > 0.67, 'occupied landing');
      assert.equal(blocked.facing, front, 'turning into the cat');
      const alternate = evening(trip.goal).trips[id];
      assert.equal(alternate.facing, front, 'occupied bed approach');
      assert.ok(planar(alternate.goal, trip.goal) > 0.67);
      // The same change must work after the first step, preserving
      // the active stride and rebuilding the palm contacts at the foot.
      const start = { [id]: alternate.goal };
      const walking = planScene(floor, schedule.agenda, cat, start, scene.inventory, jobs);
      let state = beginScene(walking);
      for (let frame = 0; frame < 120 && !state.actors[id].walking; frame++) {
        state = advanceScene(walking, state, 1 / 30, cat);
      }
      assert.ok(state.actors[id].walking);
      state = advanceScene(walking, state, 1 / 30, trip.goal);
      assert.equal(state.request, id);
      const rerouted = avoidOccupant(floor, walking, state, id, trip.goal);
      const next = rerouted.scene.trips[id];
      assert.equal(next.errand.night.kind, 'sleep');
      assert.equal(next.facing, front);
      assert.ok(planar(next.path.at(-1), alternate.goal) < 0.001);
      assert.ok(distance(next.sit.climb.brace, alternate.sit.climb.brace) < 0.001);
      state = rerouted.playback;
      for (let frame = 0; frame < 540 && state.actors[id].elapsed < 9; frame++) {
        state = advanceScene(rerouted.scene, state, 1 / 30, trip.goal);
        assert.ok(planar(state.actors[id].position, trip.goal) > 0.58);
      }
      assert.ok(planar(residentPoint(next, state.actors[id], id), trip.support) < 0.001, 'missed bed after detour');
    } else {
      assert.equal(side, 0, 'unreachable landing behind the wardrobe');
    }
    assert.equal(trip.path.length, 1, 'walking in bed');
  }
  return { floor, scene, wake, sleep };
}

const planar = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const distance = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
const props = geometry('props');
const layouts = ['suiteBedroom', 'suiteModernBedroom'].map(furnished);
enableActorCrossfade();
for (const id of ['alex', 'mia']) {
  const mia = id === 'mia',
    suffix = mia ? '.001' : '',
    label = mia ? 'Mia' : 'Alex';
  const { asset, transforms: m, rootEntity, animator } = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const mesh = geometry(id);
  const legs = householdLegs(asset, m, suffix),
    arms = householdArms(asset, m, suffix);
  const I = m.createIdentityMatrix();
  const spine = householdPosture(asset, m, suffix);
  const hands = householdFingers(asset,m,suffix);
  const world = (n) => m.getWorldTransform(asset.getFirstEntityByName(n + suffix)).data;
  const top = mia ? 'Pullover' : 'Blazer';
  const pivot = asset.getFirstEntityByName(top);
  const garment = {
    chest: arms.chest,
    release: mia ? 0.094 : 0.068,
    drape: true,
    gather: true,
    loose: true,
    knit: mia,
    shoulders: arms.arms.map((arm) => arm.shoulder),
  };
  const shirts = ['', 'Night '].map((prefix) => mesh(prefix + top + ' surface'));
  const hems = shirts.map((shirt) => {
    const bottom = Math.min(...shirt.map((v) => v.y));
    const rear = shirt.filter((v) => v.y < bottom + 8 && v.z < -22);
    assert.ok(rear.length >= 3);
    return rear;
  });
  function surfacePoint(matrix, weights) {
    const bones = new Map();
    return (v) => {
      const vertex = weights
        ? [v.x, v.y, v.z].map((p, k) => v.deltas.reduce((sum, d, j) => sum + d[k] * weights[j], p))
        : v;
      let position;
      if (v.influences) {
        position = [0, 0, 0];
        for (const influence of v.influences) {
          const { node, inverse, weight } = influence;
          if (!bones.has(node)) bones.set(node, m.getWorldTransform(asset.getFirstEntityByName(node)).data);
          const bone = bones.get(node);
          const dest = point(bone, ...point(inverse, ...vertex));
          for (let k = 0; k < 3; k++) position[k] += weight * dest[k];
        }
      } else position = point(matrix, ...vertex);
      return position;
    };
  }
  const quilt = props('Prop Duvet' + label);
  const binding = quilt.find(
    (p) => Math.abs(p.x - (mia ? -1 : 1) * 0.3015) < 0.001 && Math.abs(p.z + 0.54) < 0.007 && p.y > 0.2
  );
  assert.ok(binding);
  // Across a folded pleat two neighbours used to reverse order, exposing
  // a black sliver of lining. Test horizontal edges on both surfaces.
  let edges = 0;
  for (const triangle of quilt.triangles) {
    for (let i = 0; i < 3; i++) {
      const a = quilt[triangle[i]],
        b = quilt[triangle[(i + 1) % 3]];
      const spacing = b.x - a.x;
      if (spacing < 0.02 || Math.abs(b.z - a.z) > 0.006) continue;
      assert.ok(spacing + b.deltas[0][0] - a.deltas[0][0] > 0.0005, id + ' inverted duvet fold');
      edges++;
    }
  }
  assert.ok(edges > 1000);

  const outside = quilt.filter((p) => p.x * (mia ? 1 : -1) > 0.421);
  assert.ok(outside.length > 20);
  // Check real sleeves, fingers, trousers and shoes against the moving panel.
  const parts = [
    'Cup',
    'Palm-1',
    'Sleeve1',
    'Sleeve-1',
    'Forearm1',
    'Forearm-1',
    'Waist',
    'Thigh1',
    'Thigh-1',
    'Shin1',
    'Shin-1',
    'Foot1',
    'Foot-1',
  ].map((name) => {
    const day = mesh(name + suffix + ' surface');
    const index = name.endsWith('-1') ? 0 : 1;
    const knee = name.startsWith('Thigh');
    const child = name.replace('Thigh', 'Shin').replace('Sleeve', 'Forearm');
    const hand = name === 'Cup' || name === 'Palm-1';
    return {
      name,
      day,
      bend: !hand && day[0].influences && {
        joint: asset.getFirstEntityByName(child + suffix),
        fold: asset.getFirstEntityByName('Fold ' + child + suffix),
        lower: knee ? undefined : arms.arms[index].lower,
        upper: knee ? undefined : arms.arms[index].shoulder,
        compress: true,
        mask: knee ? 2 : 4,
        overhead: !knee,
        cuff: knee ? undefined : asset.getFirstEntityByName('Cuff' + (index ? '1' : '-1') + suffix),
      },
      night: hand ? day : mesh('Night ' + name + ' surface' + suffix),
      mask: /^(Foot|Thigh|Shin|Waist)/.test(name) ? 2 : 4,
    };
  });
  // The centre ring alone misses pinching between the half-angle bone
  // and the cuff. Compare the transition rings on both outfits after
  // applying the exported shapes, inverse binds and joint transforms.
  animator.applyAnimation(0, 0);
  const checks = parts.filter((p) => p.bend).map((part) => {
    const [x, y, z] = m.getTransform(part.bend.joint).translation;
    const angle = (v) => Math.atan2(v.z - z, v.x - x);
    const sections = ['day', 'night'].flatMap((layer) => {
      const rows = new Map();
      for (const v of part[layer]) {
        if (v.influences.length < 2) continue;
        const row = Math.round(v.y - y);
        if (!rows.has(row)) rows.set(row, []);
        rows.get(row).push(v);
      }
      assert.ok(rows.size >= 4);
      return [...rows.values()].map((ring) => {
        ring.sort((a, b) => angle(a) - angle(b));
        const area = sectionArea(ring.map((v) => [v.x, v.y, v.z])) * unit ** 2;
        return { ring, area, layer };
      });
    });
    return { part, sections };
  });
  const { seatPose } = load('@/utils/household-steps');
  for (const name of ['rest', 'walk', 'carry', 'turn', 'wave', 'stretch', 'coffee', 'lower', 'book', 'lie', 'wake']) {
    const [first, last] = clips[name];
    const folds = {};
    let shoulders;
    for (let frame = first; frame <= last; frame++) {
      animator.applyAnimation(0, frame / 60);
      if (name === 'rest') {
        const seat = seatPose(id, (frame - first) / (last - first), 0.49);
        plantHouseholdFeet(m, I, legs, seat.feet);
      }
      if (name === 'stretch' || name === 'wave') {
        const step = shoulderFrame(shoulders, 1 / 60, [0, 0], false);
        carryFreeShoulders(m, arms, { clip: name, previousClip: name, fade: 1, sample: frame / 60 }, step);
        finishShoulders(m, I, arms, step);
        shoulders = step.next;
      }
      for (const { part, sections } of checks) {
        const weights = garmentJointWeights(m, I, part.bend, folds[part.name] ?? [], 1 / 60, garment.release);
        folds[part.name] = weights;
        if ((frame - first) % 3) continue;
        const deform = surfacePoint(null, weights);
        for (const { ring, area, layer } of sections) {
          const ratio = sectionArea(ring.map(deform)) / area;
          assert.ok(ratio > 0.91 && ratio < 1.09, [id, layer, name, frame, part.name, ratio].join(' '));
        }
      }
    }
  }
  // Follow the fingers past the hem on the walk and the following turn.
  // Project along the resident's lateral axis so top/lining are the
  // right/left outlines of the actual skinned clothes in either outfit.
  for (const night of [false, true]) {
    const start = [0, FLOOR_Y, 0];
    const wait = (x) => ({ path: [[x, FLOOR_Y, 0]], facing: 0, activity: 'wait' });
    const trip = { path: [start, [0, FLOOR_Y, 1.8]], facing: night ? -2.86 : 2.86, activity: 'look' };
    const scene = { trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: trip } };
    let state = beginScene(scene);
    state.actors[id].heading = 0;
    const momentum = { speed: 0, night };
    const layer = night ? 'night' : 'day';
    const shirt = shirts[+night],
      folds = {},
      curls = {};
    let cloth = [],
      nearest = Infinity;
    for (let frame = 0; frame < 360 && !state.actors[id].ready; frame++) {
      state = advanceScene(scene, state, 1 / 60, cat);
      const actor = state.actors[id];
      animator.applyAnimation(0, actor.sample);
      if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
      if (actor.feet) plantHouseholdFeet(m, I, legs, actor.feet, actor);
      if (actor.turn) lookIntoTurn(m, arms, actor.turn);
      followAction(m, arms, actor);
      clearWaist(m, arms, actor);
      articulateSpine(m, I, spine);
      m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
      cloth = garmentWeights(m, garment, legs, cloth, 1 / 60, momentum);
      const c = Math.cos(actor.heading),
        s = Math.sin(actor.heading);
      const profile = ([x, y, z]) => [y, c * x - s * z, s * x + c * z];
      const outline =
        frame % 3
          ? null
          : coverSurface(shirt, shirt.map(surfacePoint(m.getWorldTransform(pivot).data, cloth)).map(profile));
      for (const side of [-1, 1]) {
        const leg = parts.find((p) => p.name === 'Thigh' + side);
        const hand = parts.find((p) => p.name === (side > 0 ? 'Cup' : 'Palm-1'));
        folds[side] = garmentJointWeights(m, I, leg.bend, folds[side] ?? [], 1 / 60, garment.release);
        const grip = fingerWeights(actor, trip, undefined, side > 0);
        curls[side] = blendFingers(grip, curls[side] ?? [], 1 / 60);
        articulateFingers(m,I,hands[side>0?1:0],fingerAngles(curls[side]));
        if (!outline) continue;
        const pants = coverSurface(leg[layer], leg[layer].map(surfacePoint(null, folds[side])).map(profile));
        for (const [y, x, z] of hand.day.map(surfacePoint(world(hand.name), curls[side])).map(profile)) {
          for (const surface of [pants, outline]) {
            const { top, lining } = surface(y, z);
            nearest = Math.min(nearest, side > 0 ? x - top : lining - x);
          }
        }
      }
    }
    assert.ok(
      state.actors[id].ready && Number.isFinite(nearest) && nearest > 0,
      id + ' fingers through ' + layer + ' outfit ' + nearest
    );
    console.log(id, layer, 'minimum lateral hand clearance (mm)', (nearest * 1000).toFixed(1));
  }
  for (const { floor, scene: original, wake, sleep } of layouts) {
    const stations = original.inventory.stations;
    const bed = stations.beds[id],
      closet = stations.closet;
    assert.ok(bed && closet);
    const drawer = closet.fixture.name === 'bedroomNightstand';
    for (const kind of drawer ? ['change', 'dress', 'sleep', 'wake'] : ['sleep', 'wake']) {
      const lying = kind === 'sleep' || kind === 'wake';
      const station = lying ? bed : closet,
        f = station.fixture;
      const waking = kind === 'wake';
      const planned = waking ? wake.trips[id] : sleep.trips[id];
      const curls = {},
        creases = {};
      const momentum = { speed: 0 },
        quiltMotion = {};
      let minimumGap = Infinity,
        maximumGap = 0,
        peakLoft = 0;
      let cloth = [],
        deepest = 0;
      const duration = waking ? planned.errand.night.duration : lying ? 10 : mia ? 10.4 : 9.6;
      const night = lying ? planned.errand.night : { kind, station, duration, person: id };
      const trip = lying
        ? planned
        : {
            activity: 'stretch',
            path: [station.goal],
            goal: station.goal,
            facing: f.front + Math.PI,
            errand: { night },
          };
      const scene = {
        ...original,
        night: kind === 'sleep',
        trips: { ...original.trips, [id]: trip },
        inventory: { ...original.inventory, nightwear: { [id]: kind !== 'change' } },
      };
      const moves = trip.sit?.climb?.transfers;
      if (lying) assert.ok(moves?.length >= 3);
      let state = beginScene(scene, waking ? beginScene(original) : undefined);
      // At 30 Hz a brief overextension on waking can fall between samples.
      const hz = lying ? bedHz : 30;
      const footGaps = [];
      let elbowMargin = Infinity;
      let previousRoot,
        previousFeet,
        previousTime,
        gripFrames = 0,
        gripError = 0,
        contacts = 0,
        slip = 0,
        footJump = 0,
        landing = 0;
      let previous,
        inside = 0,
        settled = 0,
        highestJump = 0;
      for (let i = 0; i < duration * hz; i++) {
        state = advanceScene(scene, state, 1 / hz, cat);
        const actor = state.actors[id],
          u = bedTime(night, actor.elapsed);
        const at = [...residentPoint(trip, actor, id)];
        const rise = residentRise(actor, at, floor.rugs);
        const { result, appliance } = propsAt(scene, state, { [id]: rise });
        animator.applyAnimation(0, actor.sample);
        if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
        if (actor.feet) plantHouseholdFeet(m, I, legs, supportedFeet(actor.feet, at, actor.heading, rise, floor.rugs), actor);
        at[1] += rise;
        if (!trip.carrying && !actor.seated) clearWaist(m, arms, actor);
        if (actor.brace) climbPosture(m, arms, actor.brace);
        const hand = handTargets(trip, actor, result);
        if (hand) reachHouseholdProps(m, I, arms, legs, hand, at, actor.heading);
        if (actor.brace) {
          const climb = trip.sit.climb;
          braceOnSeat(m, arms, legs, at, actor.heading, climb.brace, climb.inset, actor.brace, false);
        }
        articulateSpine(m, I, spine);
        m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(at));
        const context = [id, kind, f.name, i].join(' ');
        const joints = ['Head', 'Cup', 'Palm-1', 'Forearm1', 'Forearm-1'].map((name) => point(world(name)));
        if (previous)
          joints.forEach((v, j) => {
            highestJump = Math.max(highestJump, Math.hypot(...v.map((x, k) => x - previous[j][k])));
          });
        previous = joints;
        if (!lying) {
          const outfit = outfitAt(kind === 'dress', night, actor.elapsed);
          // Project the visible back edge onto the resident's rear axis.
          // A fold can pass the drawer test but flare behind the pelvis.
          const pyjamas = !!(outfit & 4);
          if (momentum.night !== pyjamas) {
            momentum.state = undefined;
            momentum.speed = 0;
            cloth = [];
          }
          momentum.night = pyjamas;
          cloth = garmentWeights(m, garment, legs, cloth, 1 / hz, momentum);
          const shirt = m.getWorldTransform(pivot).data;
          const hip = point(world('Body'));
          for (const v of hems[outfit & 4 ? 1 : 0]) {
            const p = [v.x, v.y, v.z].map((value, k) =>
              v.deltas.reduce((sum, delta, j) => sum + delta[k] * cloth[j], value)
            );
            const [x, , z] = point(shirt, ...p);
            const rear = (hip[0] - x) * Math.sin(actor.heading) + (hip[2] - z) * Math.cos(actor.heading);
            deepest = Math.max(deepest, rear);
          }
          const panel = 0.34 + 0.45 * (appliance?.doorOpen ?? 0);
          for (const part of parts) {
            const matrix = world(part.name);
            const held = part.name === 'Cup' || part.name === 'Palm-1';
            if (part.bend) {
              creases[part.name] = garmentJointWeights(m, I, part.bend, creases[part.name] ?? [], 1 / hz, garment.release);
            }
            if (held) {
              const desired = fingerWeights(actor, trip, hand, part.name === 'Cup');
              curls[part.name] = blendFingers(desired, curls[part.name] ?? [], 1 / hz);
              articulateFingers(m,I,hands[part.name==='Cup'?1:0],fingerAngles(curls[part.name]));
            }
            const deform = surfacePoint(matrix, held ? curls[part.name] : creases[part.name]);
            for (const v of outfit & part.mask ? part.night : part.day) {
              const position = deform(v);
              const [x, y, z] = local(f, position);
              if (Math.abs(x) < 0.347 && y > 0.191 && y < 0.574 && Math.abs(z - panel) < 0.023) {
                if (!inside) console.log(context, part.name, x, y, z, panel);
                inside++;
              }
            }
          }
          continue;
        }
        const time = bedPhase(night, actor.elapsed);
        const feet = [-1, 1].map((side) => point(world('Foot' + side), 0, -6, 36));
        const move = moves.find((step) => time >= step.start && time <= step.end);
        if (time <= moves[0].start) assert.ok(planar(at, bed.pillow) < 0.001, context + ' premature drift');
        if (time <= 6) {
          if (move) {
            assert.ok(hand?.bracing && hand.weight === 1, context + ' missing support');
            slip = Math.max(slip, distance(joints[1], move.right), distance(joints[2], move.left));
            contacts++;
          } else if (
            previousRoot &&
            previousTime <= 6 &&
            !moves.some(
              (step) => step.end >= Math.min(time, previousTime) && step.start <= Math.max(time, previousTime)
            )
          ) {
            assert.ok(planar(previousRoot, at) < 0.0001, context + ' unsupported slide');
          }
        }
        if (time > 5.85 && time < 6.15)
          feet.forEach((v, k) => {
            footJump = Math.max(footJump, distance(v, previousFeet[k]));
          });
        if (time >= 6 && actor.feet) {
          if (actor.brace === 1) {
            // Measure both palms at the rim during ascent and descent,
            // even on a rug that changes when the feet leave the floor.
            const edge = trip.sit.climb.brace;
            const front = { ...f, position: edge, front: trip.facing, scale: 1 };
            for (const [j, side] of [
              [1, 1],
              [2, -1],
            ]) {
              const contact = local(front, joints[j]);
              const target = [side * (mia ? 0.231 : 0.247), 0.027, trip.sit.climb.inset - 0.038];
              slip = Math.max(slip, distance(contact, target));
            }
            contacts++;
          }
          // At least one sole must bear weight unless both hands do.
          const gap = [-1, 1].map((side) => {
            const foot = world('Foot' + side);
            const sole = point(foot, 0, -18, foot[9] < 0 ? 47.55 : -13.9);
            const base = point(foot);
            return sole[1] - FLOOR_Y - residentRise({ seated: 0 }, base, floor.rugs);
          });
          assert.ok(Math.min(...gap) > -0.004, context + ' foot below floor ' + gap);
          if (actor.brace < 0.999) {
            assert.ok(Math.min(...gap) < 0.004, context + ' missing foot and palm support ' + gap);
            landing++;
          }
        }
        previousFeet = feet;
        previousTime = time;
        previousRoot = at;
        const duvet = result['Duvet' + label];
        const weights = duvetWeights(m, legs, duvet, duvet.folds, mia, quiltMotion, 1 / hz);
        const [, , , trail, sweep, breath] = weights;
        const loft = Math.max(...weights.slice(11)) * 0.07;
        peakLoft = Math.max(peakLoft, loft);
        if (u >= 6.35) assert.ok(loft < 0.001, context + ' quilt still bouncing ' + loft);
        if (u <= 4.24) assert.equal(loft, 0, context + ' folded duvet moving');
        assert.ok(
          weights.every((w) => w >= 0 && w <= 1),
          context + ' invalid duvet weights'
        );
        if (u >= 4.99 && u <= 5.04)
          assert.ok(trail > 0.1 && sweep > 0.9, context + ' foot of duvet moved with binding');
        if (u < 5.94) assert.equal(breath, 0, context + ' chest moving cloth before release');
        assert.ok(Math.abs(weights[7] + weights[8] - duvet.settle) < 1e-6, context + ' foot profile blend');
        if (u >= 6) {
          assert.ok(
            weights[mia ? 10 : 9] > 0.55 && weights[mia ? 9 : 10] < 0.15,
            context + ' wrong knee ' + weights.slice(9)
          );
          assert.ok(
            Math.abs(bedCoverScale(appliance, f.position, false) - 0.14) < 1e-6,
            context + ' uncompressed bedspread'
          );
          assert.equal(bedCoverScale(appliance, f.position, true), 6.6);
          assert.equal(bedCoverScale(appliance, [f.position[0] + 4, f.position[1], f.position[2]], false), 1);
        }
        const delta = (p, axis) => p.deltas.reduce((sum, d, j) => sum + d[axis] * weights[j], 0);
        const height = (p) => duvet.p[1] + (p.y + delta(p, 1)) * duvet.stretch[1];
        const rim = f.position[1] + 0.58 * f.scale;
        momentum.night = true;
        momentum.mattress = rim;
        cloth = garmentWeights(m, garment, legs, cloth, 1 / hz, momentum);
        if (u >= 4) {
          // Follow the hem at every sample and the entire shirt at 12 Hz.
          // A hanging back panel used to extend through the mattress.
          const deform = surfacePoint(m.getWorldTransform(pivot).data, cloth);
          const vertices = i % Math.round(hz / 12) === 0 ? shirts[1] : hems[1];
          let gap = Infinity;
          for (const v of vertices) gap = Math.min(gap, deform(v)[1] - rim);
          assert.ok(gap >= 0, context + ' pyjamas below mattress ' + gap);
          minimumGap = Math.min(minimumGap, gap);
          if (u >= 5.85) maximumGap = Math.max(maximumGap, gap);
        }
        assert.ok(
          outside.every((p) => height(p) - rim < 0.036),
          context + ' floating hem'
        );
        if (u >= 6) {
          assert.ok(
            outside.every((p) => p.y < 0 || height(p) - rim > 0.012),
            context + ' buried outer hem'
          );
        }
        if (u > 2) {
          const hip = point(world('Body'))[1];
          assert.ok(
            hip >= rim + 0.065 && hip < bed.pillow[1] + 0.117 + (hand?.bracing ? 0.034 : 0),
            context + ' unsupported pelvis'
          );
        }
        // The wrist continues around the top seam after the pinch ends.
        // Test that arc as well as the time in contact with the mesh.
        if (hand?.quilt !== undefined && Math.max(hand.weight, hand.leftWeight) === 1) {
          assert.ok(distance(hand.right, joints[mia ? 1 : 2]) < 0.001, context + ' unreachable duvet target');
        }
        if (u >= 4.24 && u <= 5.28) {
          const v = binding;
          const corner = facingPoint(
            duvet.p,
            duvet.yaw,
            (v.z + delta(v, 2)) * duvet.stretch[2],
            (v.x + delta(v, 0)) * duvet.stretch[0]
          );
          corner[1] = height(v) + 0.012;
          gripError = Math.max(gripError, distance(corner, joints[mia ? 1 : 2]));
          gripFrames++;
        }
        if (u < 4.31) continue;
        const resting = u >= 5.96;
        if (resting) settled++;
        for (const part of parts) {
          if (!part.bend) continue;
          creases[part.name] = garmentJointWeights(m, I, part.bend, creases[part.name] ?? [], 1 / hz, garment.release);
        }
        // Follow the moving edge over both legs at 20 Hz. During
        // release, test the sleeve on every frame as it goes under.
        const falling = u >= 4.52 && !resting && i % Math.round(hz / 20) === 0;
        const sampleFit = resting && (settled === 1 || settled % 12 === 0);
        const release = u >= 5.74 && u <= 6;
        if (falling || release || sampleFit) {
          const vertices = quilt.map((v) => [v.x + delta(v, 0), height(v), v.z + delta(v, 2)]);
          const cover = coverSurface(quilt, vertices);
          const origin = { ...f, position: duvet.p };
          for (const part of parts) {
            const sleeve = part.name.startsWith('Sleeve');
            const sock = part.name.startsWith('Foot');
            const sampleLeg = (falling || sampleFit) && (sock || part.name.startsWith('Thigh'));
            if (!sampleLeg && !(sleeve && (release || sampleFit))) continue;
            const covered = resting || (sock && u >= 5.47);
            const deform = surfacePoint(world(part.name), creases[part.name]);
            let clearance = Infinity;
            for (const v of part.night) {
              const p = deform(v);
              const [x, , z] = local(origin, p);
              const { top, lining } = cover(x, z);
              if (sleeve) {
                if (Number.isFinite(top)) {
                  elbowMargin = Math.min(elbowMargin, top - p[1]);
                }
              } else {
                // Until the edge passes a vertex, the lining need not
                // cover it. As soon as it does, it must clear the leg.
                if (covered) assert.ok(Number.isFinite(lining), context + ' missing cloth over ' + part.name);
                clearance = Math.min(clearance, lining - p[1]);
              }
            }
            if (!sleeve) {
              // The lining used to hover 15 cm above the covered foot.
              const limit = resting ? 0.04 : 0.105;
              assert.ok(
                clearance > 0.001 && (!covered || clearance < limit),
                context + ' lining clearance over ' + part.name + ' ' + clearance
              );
              if (sock && resting) footGaps.push(clearance);
            }
          }
        }
        const clear = (p, radius, label) => {
          const [dx, , z] = local({ ...f, position: duvet.p }, p);
          const x = (dx * f.scale) / duvet.stretch[0];
          // A foot can still be outside the moving edge while lifting
          // the quilt. Once covered, even the underside must clear it.
          const near = quilt.filter((v) => Math.hypot(v.x + delta(v, 0) - x, v.z + delta(v, 2) - z) < 0.042);
          if (!resting && !near.length) {
            const edge = (mia ? -1 : 1) * x;
            assert.ok(
              !quilt.some(
                (v) => Math.abs(v.z + delta(v, 2) - z) < 0.042 && (mia ? -1 : 1) * (v.x + delta(v, 0)) > edge
              ),
              context + ' missing cloth over ' + label
            );
            return;
          }
          assert.ok(near.length && near.every((v) => height(v) > p[1] + radius), context + ' exposed ' + label);
        };
        for (const side of [-1, 1]) {
          const foot = world('Foot' + side);
          const heel = local(f, point(foot, 0, -3, -19));
          if (resting) {
            assert.ok(heel[1] > 0.577 && heel[1] < 0.645, context + ' heel ' + heel);
            clear(point(world(side === 1 ? 'Cup' : 'Palm-1')), 0.044, 'palm');
          }
          clear(point(foot, 0, -6, 36), 0.051, 'toe');
        }
      }
      assert.equal(inside, 0, id + ' ' + kind + ' drawer intersections');
      if (!lying) assert.ok(deepest > 0.1 && deepest < 0.155, id + ' ' + kind + ' rear hem ' + deepest);
      if (lying) {
        assert.ok(settled > 0);
        assert.ok(footGaps.length);
        assert.ok(minimumGap < 0.01 && maximumGap < 0.012, id + ' floating shirt ' + maximumGap);
        assert.ok(peakLoft > 0.01 && peakLoft < 0.06, id + ' padding response ' + peakLoft);
        console.log(
          label,
          kind,
          f.name,
          'minimum shirt clearance (mm)',
          (1000 * minimumGap).toFixed(2),
          'peak spring lift (mm)',
          (1000 * peakLoft).toFixed(2)
        );
        console.log(
          label,
          kind,
          f.name,
          'sock to lining range (mm)',
          (1000 * Math.min(...footGaps)).toFixed(2),
          (1000 * Math.max(...footGaps)).toFixed(2)
        );
        assert.ok(
          Number.isFinite(elbowMargin) && elbowMargin > 0.005,
          id + ' ' + f.name + ' exposed sleeve ' + elbowMargin
        );
        console.log(
          label,
          kind,
          f.name,
          gripFrames,
          'grip frames, maximum binding error',
          (gripError * 1000).toFixed(2),
          'mm'
        );
        assert.ok(gripFrames >= hz * 0.93 && gripError < 0.003, 'lost the duvet binding');
        console.log(
          label,
          kind,
          f.name,
          contacts,
          'supported frames, palm error',
          (slip * 1000).toFixed(2),
          'mm, toe motion at clip change',
          (footJump * 1000).toFixed(2),
          'mm/frame'
        );
        assert.ok(contacts > hz && slip < 0.003, 'palm slip ' + slip);
        assert.ok(landing > (hz * 2) / 3, 'no supported step');
        assert.ok(footJump < 0.36 / hz, 'foot jump ' + footJump);
        if (waking) assert.ok(state.actors[id].done && planar(previousRoot, trip.goal) < 0.001, 'missed landing');
        else assert.ok(planar(previousRoot, bed.pillow) < 0.001, 'missed pillow');
      }
      assert.ok(highestJump < 0.095, id + ' ' + kind + ' jump ' + highestJump);
      console.log(label, kind, f.name, 'checked', Math.ceil(duration * hz), 'frames');
    }
  }
}
