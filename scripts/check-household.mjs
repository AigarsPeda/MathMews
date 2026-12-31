import assert from 'node:assert/strict';
import fs from 'node:fs';
import { residentCommands } from './household-commands.mjs';
import { petRoutes } from './household-pets.mjs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { canSee, idleGesture, idleHands, initialFocus, observe } = load('@/utils/household-attention');
const { nativeObstacleDistance } = load('@/utils/native-room-collisions');
const { householdFloor, facingPoint, standingPoint } = load('@/utils/household');
const { apartmentObjects, APARTMENT_ORIGIN } = load('@/utils/apartment-world');
const { KIDS_CABINET, PLAN_ROOMS, PARTITIONS, RETURNS, OUTLINE } = load('@/constants/apartment-layout');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { nextAgenda } = load('@/utils/household-day');
const { beginScene, advanceScene, avoidOccupant, residentPoint, speakingPerson } = load('@/utils/household-motion');
const { advanceInvitation, deferInvitation, resumeInvitations, FIRST_INVITATION } =
  load('@/utils/household-invitation');
const clips = load('@/constants/household-clips.json');
const gaits = load('@/constants/household-gaits.json');
const { handTargets, pieces, propsAt } = load('@/utils/household-props');
const { furnishing, nextBeat, queueHouseholdTask } = load('@/utils/household-routine');
const ids = ['alex', 'mia', 'maple'];
const anchor = PLAN_ROOMS.find((room) => room.id === APARTMENT_ORIGIN);
const walls = [
  ...PARTITIONS,
  ...RETURNS,
  KIDS_CABINET,
  ...OUTLINE.map((p, i) => [...p, ...OUTLINE[(i + 1) % OUTLINE.length]]),
];
const packs = {
  bedroom: 'suiteBedroom',
  bathroom: 'suiteBath',
  livingRoom: 'suiteLiving',
  kitchen: 'suiteKitchen',
  kidsRoom: 'suiteKids',
  office: 'suiteOffice',
  diningRoom: 'suiteChristmas',
};
function roomOptions(id) {
  const pack = createPackLayout(id, PACK_FRAME);
  return {
    ...PACK_FRAME,
    petSize: (ROOM_CAT_SIZE * PACK_FRAME.sizeScale) / ROOM_OBJECT_SCALE,
    decorations: pack.placedDecorations,
    toys: pack.placedToys,
    homeOffset: pack.roomPetOffset,
    layerOrder: pack.roomLayerOrder,
  };
}
function furnishedRoom(id) {
  return buildNativeRoomWorld(roomOptions(id));
}
const furnished = Object.fromEntries(Object.entries(packs).map(([room, id]) => {
  const options = roomOptions(id);
  return [room, { ...options, nativeWorld: buildNativeRoomWorld(options) }];
}));
const home = Object.fromEntries(Object.entries(furnished).map(([room, options]) => [room, options.nativeWorld]));
const { objects } = apartmentObjects(home, 'livingRoom');
const floor = householdFloor(objects);
{
  // An unlimited query is the reference search, including ties on grid lines.
  let probes = 0, checks = 0;
  const measured = { ...floor, adult: new Proxy(floor.adult, {
    get(grid, key) { probes++; return grid[key]; },
  }) };
  for (const goal of [...objects.map(o => o.position), [-40, 0, 40], [40, 0, -40], [0, 0, 0]]) {
    const closest = standingPoint(floor, goal, Infinity);
    const distance = Math.hypot(closest[0] - goal[0], closest[2] - goal[2]);
    for (const radius of [0, .12, .18, .29, .45]) {
      const before = probes;
      assert.deepEqual(standingPoint(measured, goal, radius), distance < radius ? closest : undefined);
      assert.ok(probes - before <= 144, 'A local standing query must not scan the whole apartment');
      checks++;
    }
  }
  console.log('Verified', checks, 'standing positions against full searches in', floor.adult.length, 'cells,', probes, 'local probes.');
}
assert.deepEqual(
  floor,
  householdFloor(apartmentObjects(home, 'bedroom').objects),
  'Camera and cat must not shift navigation'
);

// Check the animation values in the shipped GLB. A valid timeline length
// alone would also pass if a new performance were baked as a static hold.
function checkAdultMotion(id, gltf, file) {
  const clip = gltf.animations[0];
  for (const { target } of clip.channels) {
    const node = gltf.nodes[target.node];
    if (node.mesh != null) assert.match(node.name, /^(Steam|Suds|Drops)/, id + ' animated outfit mesh ' + node.name);
  }
  const start = 28 + file.readUInt32LE(12);
  const read = (index) => {
    const a = gltf.accessors[index];
    const v = gltf.bufferViews[a.bufferView];
    const offset = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const bytes = a.componentType === 5123 ? 2 : 4;
    return Array.from({ length: a.count }, (_, i) =>
      Array.from({ length: width }, (_, j) => {
        const at = offset + i * (v.byteStride ?? bytes * width) + j * bytes;
        return bytes === 2 ? file.readUInt16LE(at) / 65535 : file.readFloatLE(at);
      })
    );
  };
  // A fresh load must match Blender's neutral pose even before the
  // first render callback or when motion is reduced.
  for (const mesh of gltf.meshes) {
    if (mesh.weights)
      assert.ok(
        mesh.weights.every((weight) => weight === 0),
        id + ' ' + mesh.name + ' rest shape'
      );
  }
  const suffix = id === 'mia' ? '.001' : '';
  // Sample the exported surfaces in the Head frame. Both outfits use
  // the same mouth target and must retain the nose and chin in profile.
  const { pivotBelowEyes, lipForward } = gaits.head;
  const mouthY = pivotBelowEyes - gaits.head[id].lipBelowEyes;
  const jawHeight = new Map();
  const headPivot = gltf.nodes.find(n => n.name === 'Head' + suffix);
  for (const key of ['Head' + suffix + ' surface', 'Night Head surface' + suffix]) {
    const node = gltf.nodes.find((n) => n.name === key);
    const mesh = gltf.meshes[node.mesh];
    assert.deepEqual(mesh.extras.targetNames, ['Smile', 'CheekLift', 'BrowLift', 'PartLips', 'Blink', 'Bare']);
    // Skin, hair, glass and metal are separate primitives of one head.
    // Contact targets and the profile are measured on the leading skin.
    const surfaces = mesh.primitives.map((p) => gltf.materials[p.material].name.split(' ').at(-1).split('.')[0]);
    assert.equal(surfaces[0], 'skin', key + ' skin must lead');
    const all = mesh.primitives.flatMap((p) => read(p.attributes.POSITION));
    const [smile, cheeks, brows, lips, blink] = mesh.extras.targetNames.map((_, i) =>
      mesh.primitives.flatMap(({ targets }) => {
        assert.equal(gltf.accessors[targets[i].POSITION].sparse, undefined);
        return read(targets[i].POSITION);
      })
    );
    // Profile and blend shape reference distances were measured on the
    // original sculpt with its eye line 23 units above the head joint.
    const scale = pivotBelowEyes / 23;
    const vertices = all;
    const skin = read(mesh.primitives[0].attributes.POSITION);
    // Check absolute proportions independently of the rig's target offsets.
    const body = gltf.nodes.find(n => n.name === 'Body' + suffix);
    const pivotY = body.translation[1] + headPivot.translation[1];
    const heights = skin.map(([, y]) => y);
    const top = Math.max(...heights);
    const height = top - Math.min(...heights);
    const ratio = (pivotY + top) / height;
    assert.ok(Math.abs(height * gaits.unit - (id === 'alex' ? 0.3044 : 0.271)) < 0.001, key + ' head height');
    assert.ok(Math.abs(ratio - (id === 'alex' ? 6.06 : 5.94)) < 0.03, key + ' proportions ' + ratio);
    if (!key.startsWith('Night ')) {
      const crown = all.reduce((max, [, y]) => Math.max(max, y), -Infinity);
      const fit = gaits.head[id];
      assert.ok(Math.abs(pivotY + crown - fit.eyes - fit.crownAboveEyes) < 0.2, key + ' hat height');
    }
    const grow = pivotBelowEyes / 18;
    for (const sign of [-1, 1]) {
      // Alex wears clear glasses in both outfits, Mia none. Every glasses
      // vertex folds away inside the head for sleep.
      const worn = mesh.primitives.filter((_, i) => ['lens', 'shade'].includes(surfaces[i]));
      assert.equal(worn.length, id === 'alex' ? 1 : 0, key + ' glasses');
      const rim = worn.flatMap((p) => read(p.attributes.POSITION)).filter(([x, y, z]) =>
        z > 30 * grow && sign * x > 11 * grow && Math.hypot(sign * x - 14.3 * grow, y - pivotBelowEyes + 0.5 * grow) < 14 * grow
      ).map(([x, y]) => Math.hypot(sign * x - 14.3 * grow, y - pivotBelowEyes + 0.5 * grow));
      if (worn.length) assert.ok(rim.length > 40 && Math.min(...rim) > 7 * grow && Math.max(...rim) > 11 * grow, key + ' rim ' + sign);
      for (const p of worn) {
        const off = read(p.targets[5].POSITION);
        assert.ok(read(p.attributes.POSITION).every(([x, y, z], i) =>
          Math.hypot(x + off[i][0], y + off[i][1] - pivotBelowEyes, z + off[i][2]) < 20 * grow), key + ' glasses in bed');
      }
      assert.ok(vertices.some(([x, y], i) =>
        sign * x > 8 * scale && Math.abs(y - mouthY) < 3 * scale && sign * smile[i][0] > scale && smile[i][1] > scale
      ), key + ' smile corner ' + sign);
      assert.ok(vertices.some(([x], i) => sign * x > 11 * scale && cheeks[i][1] > scale), key + ' cheek ' + sign);
      assert.ok(vertices.some(([x, y], i) => sign * x > 5 * scale && y > pivotBelowEyes && brows[i][1] > 0.8 * scale),
        key + ' brow ' + sign);
      // The upper lid meets the lower one over the eyeball.
      const lids = skin.flatMap(([x, y], i) =>
        Math.hypot(sign * x - 12.1 * grow, y - pivotBelowEyes) < 14 * grow ? [blink[i][1]] : []
      );
      assert.ok(Math.min(...lids) < -8 * scale && Math.max(...lids) > 0.8 * scale, key + ' eyelids ' + sign);
    }
    assert.ok(lips.some(([, y]) => y < -3.4 * scale) && lips.some(([, y]) => y > 0.8 * scale), key + ' lips part');
    const center = skin.filter(([x]) => Math.abs(x) < 1.5 * scale);
    assert.ok(center.some(([x,y,z]) => Math.hypot(x, y-mouthY, z-lipForward) < 0.9), id + ' lip contact ' + key);
    // The editable portraits have different nose lengths. Measure the tip in
    // the head frame so a long bridge or a protruding lip cannot pass as a tip.
    const tip = center
      .filter(([, y]) => y > mouthY + 4 * scale && y < pivotBelowEyes - 5 * scale)
      .sort((a, b) => b[2] - a[2])[0];
    const [belowEyes, projection, chinDepth] = id === 'alex' ? [14.33, 12.03, 41.98] : [12.68, 9.73, 40.83];
    assert.ok(tip && Math.abs(pivotBelowEyes - tip[1] - belowEyes * scale) < scale &&
      Math.abs(tip[2] - lipForward - projection * scale) < 0.6 * scale, id + ' nose profile ' + key);
    const chin = center.filter(([, y]) => y < mouthY - 8 * scale).map(([, , z]) => z);
    assert.ok(Math.abs(Math.max(...chin) - chinDepth * scale) < 0.4 * scale, id + ' chin profile ' + key);
    const jaw = center.filter(([, , z]) => z > 15 * scale).map(([, y]) => y);
    jawHeight.set(key.startsWith('Night '), headPivot.translation[1] + Math.min(...jaw));
  }
  for (const name of ['Palm-1', 'Cup', 'Night Eyes']) {
    const key = name === 'Night Eyes' ? name + ' surface' + suffix : name + suffix + ' surface';
    const surface = gltf.nodes.find((node) => node.name === key);
    assert.ok(surface, id + ' missing ' + key);
    const mesh = gltf.meshes[surface.mesh];
    assert.deepEqual(mesh.extras.targetNames, name === 'Night Eyes' ? ['Blink', 'CheekLift'] : ['Grip', 'Pinch']);
    if (name === 'Night Eyes') {
      const open = mesh.primitives.flatMap((p) => read(p.attributes.POSITION));
      const delta = mesh.primitives.flatMap((p) => read(p.targets[0].POSITION));
      // The upper lid must travel down to the lower lid while the
      // cornea retracts behind it. Check each eye independently.
      for (const sign of [-1, 1]) {
        const side = open.flatMap(([x], i) => (sign * x > 0 ? [delta[i]] : []));
        assert.ok(side.some(([, , z]) => z < -3), id + ' exposed iris ' + sign);
      }
    }
    mesh.extras.targetNames.forEach((target, i) => {
      // The smile squeezes the lids of the face, the eyeball itself stays round.
      if (target === 'CheekLift') return;
      assert.ok(
        mesh.primitives.some(({ targets }) => {
          assert.equal(gltf.accessors[targets[i].POSITION].sparse, undefined);
          return read(targets[i].POSITION).some((offset) => Math.hypot(...offset) > 1);
        }),
        id + ' static ' + name
      );
    });
  }
  // The actual garment, including its middle ring, must be one surface.
  // Validate the bind matrices and the weights that Filament will read.
  assert.equal(gltf.skins.length, 12);
  const { FINGER_NAMES } = load('@/utils/household-fingers');
  const shirt = id === 'alex' ? 'Blazer' : 'Pullover';
  for (const [names, joints] of [
    ...[-1,1].map(side => {
      const root = (side===1 ? 'Cup' : 'Palm-1')+suffix;
      return [[root+' surface'],[root,...FINGER_NAMES.map(name=>name+side+suffix), "Forearm"+side+suffix]];
    }),
    [[shirt + ' surface', 'Night ' + shirt + ' surface'], [shirt, ...['Lumbar', 'Thoracic', 'UpperRibs', 'LowerRibs', 'Clavicle-1', 'Scapula-1', 'Clavicle1', 'Scapula1']
      .map(name => name + suffix)]],
    [['Head' + suffix + ' surface', 'Night Head surface' + suffix], ['Head' + suffix, 'Mandible' + suffix, 'HairTips' + suffix]],
    ...[-1, 1].map(side => [
      ['Foot' + side + suffix + ' surface', 'Night Foot' + side + ' surface' + suffix],
      ['Foot', 'Arch', 'Hallux', 'Toes'].map(name => name + side + suffix),
    ]),
    [['Chest' + suffix + ' surface', 'Night Chest surface' + suffix],
      ['Chest', 'Cervical', 'Atlas', 'Head'].map(name => name + suffix)],
    [['Night Eyes surface' + suffix], ['Head', 'Eye-1', 'Eye1'].map(name => name + suffix)],
  ]) {
    let shared;
    for (const name of names) {
      const node = gltf.nodes.find(n => n.name === name);
      shared ??= node.skin;
      assert.equal(node.skin, shared);
      const skin = gltf.skins[node.skin];
      assert.deepEqual(skin.joints.map(i => gltf.nodes[i].name), joints);
      const inverse = read(skin.inverseBindMatrices);
      // Compose each rest offset up to the skin root. A misplaced eye
      // socket can rotate correctly yet pull the iris out of the face.
      skin.joints.forEach((joint, i) => {
        const offset = inverse[i].slice(12, 15);
        // Hand vertices use wrist coordinates even where the cuff end is
        // anchored to the forearm. Express the reference in skeleton space.
        if (name.startsWith('Palm-1') || name.startsWith('Cup'))
          gltf.nodes[skin.joints[0]].translation.forEach((v, k) => offset[k] -= v);
        while (joint !== skin.skeleton) {
          gltf.nodes[joint].translation.forEach((v, k) => offset[k] += v);
          joint = gltf.nodes.findIndex(n => n.children?.includes(joint));
          assert.ok(joint >= 0);
        }
        assert.ok(Math.hypot(...offset) < 0.001, name + ' inverse bind ' + joints[i]);
      });
      const used = new Set();
      for (const part of gltf.meshes[node.mesh].primitives) {
        const pos = read(part.attributes.POSITION);
        const weights = read(part.attributes.WEIGHTS_0);
        const slots = gltf.accessors[part.attributes.JOINTS_0];
        const view = gltf.bufferViews[slots.bufferView];
        assert.equal(slots.componentType, 5121);
        assert.equal(slots.count, pos.length);
        assert.equal(weights.length, pos.length);
        const lash = gltf.materials[part.material].name.endsWith(' hair');
        weights.forEach((row, i) => {
          assert.ok(Math.min(...row) >= 0 && Math.abs(row.reduce((a,b) => a+b) - 1) < 1e-6);
          row.forEach((weight, j) => {
            const slot = file[start + (view.byteOffset ?? 0) + (slots.byteOffset ?? 0) + i * (view.byteStride ?? 4) + j];
            assert.ok(slot < joints.length);
            if (weight > 0) used.add(slot);
            if (weight > 0 && name.startsWith('Night Eyes'))
              assert.equal(slot, lash ? 0 : pos[i][0] < 0 ? 1 : 2);
          });
        });
      }
      assert.equal(used.size, joints.length, name + ' unused joint');
    }
  }
  for (const link of ['Sleeve-1', 'Sleeve1', 'Thigh-1', 'Thigh1']) {
    const child = link.replace('Thigh', 'Shin').replace('Sleeve', 'Forearm');
    let skinIndex;
    for (const key of [link + suffix + ' surface', 'Night ' + link + ' surface' + suffix]) {
      const node = gltf.nodes.find((n) => n.name === key);
      skinIndex ??= node.skin;
      assert.equal(node.skin, skinIndex, key + ' different outfit skeleton');
      const skin = gltf.skins[node.skin];
      assert.deepEqual(
        skin.joints.map((index) => gltf.nodes[index].name),
        [link + suffix, 'Fold ' + child + suffix, child.replace('Forearm', 'Cuff') + suffix]
      );
      const pivot = gltf.nodes[skin.joints[1]].translation;
      const bind = read(skin.inverseBindMatrices);
      assert.equal(bind.length, 3);
      for (const inverse of bind.slice(1)) assert.ok(Math.hypot(...pivot.map((v, k) => v + inverse[12 + k])) < 0.001);
      const mesh = gltf.meshes[node.mesh];
      const sleeve = link.startsWith('Sleeve');
      assert.deepEqual(
        mesh.extras.targetNames,
        sleeve ? ['Bend', 'Gather', 'Compression', 'Armhole', 'Lateral bend', 'Overhead'] : ['Bend', 'Gather', 'Compression']
      );
      const part = mesh.primitives[0];
      const positions = read(part.attributes.POSITION);
      const weights = read(part.attributes.WEIGHTS_0);
      if (sleeve && id === 'mia') {
        // Check both arms and both outfits. Deep painted shadows used to
        // stay behind on the forearm as the moving crease changed sides.
        const colors = read(part.attributes.COLOR_0);
        const height = positions.map(([, y]) => y - pivot[1]);
        const light = colors.flatMap(([r, g, b], i) =>
          Math.abs(height[i]) < 32 ? [0.2126 * r + 0.7152 * g + 0.0722 * b] : []
        );
        assert.ok(Math.min(...light) > 0.9 * Math.max(...light), key + ' painted elbow shadow');
        // The outer contour stretches most across the centre of the bend.
        const levels = [...new Set(height.filter((h) => Math.abs(h) < 16.01))].sort((a, b) => a - b);
        assert.ok(levels[0] < -15 && levels.at(-1) > 15, key + ' missing elbow sections');
        assert.ok(levels.slice(1).every((h, i) => h - levels[i] < 2.5), key + ' coarse elbow contour');
      }
      const slots = gltf.accessors[part.attributes.JOINTS_0];
      const view = gltf.bufferViews[slots.bufferView];
      assert.equal(slots.componentType, 5121);
      assert.equal(slots.count, positions.length);
      assert.equal(weights.length, positions.length);
      const rings = [0, 0, 0];
      weights.forEach(([a, m, b, pad], i) => {
        const offset = start + (view.byteOffset ?? 0) + (slots.byteOffset ?? 0) + i * (view.byteStride ?? 4);
        assert.deepEqual([...file.subarray(offset, offset + 4)], [0, 1, 2, 0]);
        assert.ok(Math.min(a, m, b) >= 0 && Math.abs(a + m + b - 1) < 1e-6 && pad === 0 && a * b === 0);
        const h = positions[i][1] - pivot[1];
        if (Math.abs(h) < 0.001) {
          assert.ok(m > 0.9999, key + ' unbound centre');
          rings[1]++;
        } else if (m > 0.05 && m < 0.95) rings[h > 0 ? 0 : 2]++;
      });
      assert.ok(
        rings.every((n) => n >= 16),
        key + ' missing edge loops'
      );
      for (const target of part.targets) {
        assert.equal(gltf.accessors[target.POSITION].sparse, undefined);
        const deltas = read(target.POSITION);
        const offsets = deltas.map((v) => Math.hypot(...v));
        if (sleeve && target === part.targets[5]) {
          assert.ok(Math.max(...offsets) > 0.5 && Math.max(...offsets) < 6, key + ' overhead smoothing');
          positions.forEach(([, y], i) => {
            if (Math.abs(y - pivot[1]) >= 42.01 && y <= -30) assert.equal(offsets[i], 0, key + ' moved cuff');
          });
          const caps = read(part.targets[3].NORMAL);
          const base = read(part.attributes.NORMAL);
          const changes = read(target.NORMAL);
          assert.ok(
            changes.some((d) => Math.hypot(...d) > 0.1),
            key + ' missing overhead shading'
          );
          for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
            changes.forEach((d, i) => {
              const length = Math.hypot(...base[i].map((v, j) => v + caps[i][j] + fraction * d[j]));
              assert.ok(length > 0.35 && length < 1.01, key + ' invalid seam normal ' + length);
            });
          }
          continue;
        }
        if (sleeve && target === part.targets[3]) {
          const cap = positions.map(([, y], i) => y + deltas[i][1]);
          assert.ok(Math.max(...cap) > 20, key + ' raised sleeve does not reach into the torso');
          positions.forEach(([, y], i) => {
            if (y <= pivot[1] + 24) assert.ok(offsets[i] < 0.0001, key + ' cap moved elbow or cuff');
          });
          continue;
        }
        assert.ok(Math.max(...offsets) > 0.8, key + ' missing fold');
        positions.forEach(([, y], i) => {
          if (Math.abs(y - pivot[1]) > 46.01) assert.ok(offsets[i] < 0.0001, key + ' moved cuff or shoulder');
        });
      }
    }
  }
  const garment = id === 'mia' ? 'Pullover' : 'Blazer';
  const pivot = gltf.nodes.find((n) => n.name === garment);
  for (const name of [garment, 'Night ' + garment]) {
    const surface = gltf.nodes.find((n) => n.name === name + ' surface');
    assert.ok(pivot.children.includes(gltf.nodes.indexOf(surface)));
    assert.ok(!clip.channels.some(({ target }) => target.path === 'scale' && gltf.nodes[target.node] === pivot));
    const mesh = gltf.meshes[surface.mesh];
    assert.deepEqual(mesh.extras.targetNames, [
      'Left stride',
      'Left lap',
      'Right stride',
      'Right lap',
      'Back drape',
      'Left reach',
      'Right reach',
      'Left hip',
      'Right hip',
      'Left gather',
      'Right gather',
      'Front hem',
      'Right hem',
      'Back hem',
      'Left hem',
      'Back pressure',
    ]);
    const primitive = mesh.primitives[0];
    const base = read(primitive.attributes.POSITION);
    // Compare the front of the collar and the chin in the common chest
    // frame. Alex's roll neck is a second primitive under his open jacket. The rear collar sits higher and should not affect this gap.
    const rim = mesh.primitives
      .flatMap((p) => read(p.attributes.POSITION))
      .filter(([x, , z]) => Math.abs(x) < 4 && z > 10)
      .map(([, y]) => y);
    const gap = jawHeight.get(name.startsWith('Night ')) - pivot.translation[1] - Math.max(...rim);
    // The short necks leave little above the rolled collars. Both sleep shirts sit higher.
    const clearance = name.startsWith('Night ') ? (id === 'alex' ? 0 : 8.3) : 10;
    assert.ok(Math.abs(gap - clearance) < 1.4, id + ' chin to collar ' + name + ' ' + gap);
    for (const [i, target] of primitive.targets.entries()) {
      // Filament needs dense morph buffers on the iOS player.
      assert.equal(gltf.accessors[target.POSITION].sparse, undefined);
      const offsets = read(target.POSITION);
      let lift = 0;
      for (const [v, [x, y]] of base.entries()) {
        const fixed = i === 5 || i === 6 ? (i === 5 ? x >= -17 : x <= 17) : y >= 0;
        if (fixed || (i < 4 && (i < 2 ? x >= 26 : x <= -26)))
          assert.ok(Math.hypot(...offsets[v]) < 0.0001, garment + ' collar or opposite side moved');
        lift = Math.max(lift, offsets[v][1]);
      }
      if (i === 15) {
        assert.ok(
          offsets.some((o) => o[2] > 8.9),
          garment + ' back pressure'
        );
        assert.ok(
          base.every((v, k) => v[2] < 0 || Math.hypot(...offsets[k]) < 0.0001),
          garment + ' front compressed'
        );
      } else if (i >= 11) {
        assert.ok(lift > 3 && lift < 9, garment + ' missing hem response');
        assert.ok(
          offsets.every((o, j) => base[j][1] < -38 || Math.hypot(...o) < 0.0001),
          garment + ' loose collar'
        );
      } else if (i >= 9) {
        assert.ok(lift > 3 && lift < 9, garment + ' side fold');
        assert.ok(base.every(([x], j) => (i === 9 ? x < 12 : x > -12) || Math.hypot(...offsets[j]) < 0.0001));
      } else if (i >= 7) {
        assert.ok(offsets.some(([x, , z]) => Math.hypot(x, z) > 5));
        assert.ok(offsets.every(([, y]) => Math.abs(y) < 0.0001));
      } else if (i >= 5) assert.ok(lift > 6, garment + ' armhole did not lift');
      else if (i === 4) assert.ok(Math.min(...offsets.map((v) => v[1])) < -20);
      else assert.ok(lift > (i % 2 ? 55 : 8));
    }
  }
  const track = (name, action, path = 'rotation') => {
    const channel = clip.channels.find(
      ({ target }) => target.path === path && gltf.nodes[target.node].name.split('.')[0] === name
    );
    const sampler = clip.samplers[channel.sampler];
    const times = read(sampler.input).map(([time]) => Math.round(time * 60));
    const [a, b] = clips[action];
    const keys = read(sampler.output).filter((_, i) => times[i] >= a && times[i] <= b);
    assert.ok(keys.length > 4, id + ' missing movement for ' + action + ' ' + name);
    assert.ok(
      keys[0].every((v, j) => Math.abs(v - keys.at(-1)[j]) < 0.001),
      action + ' seam at ' + name
    );
    return keys;
  };
  for (const action of ['walk', 'run', 'carry']) {
    track('Waist', action);
    for (const side of [-1, 1]) {
      track('Foot' + side, action);
      track('Shin' + side, action);
      if (action !== 'carry') track('Sleeve' + side, action);
    }
  }
  for (const name of ['Chest', id === 'alex' ? 'Cup' : 'Palm-1']) track(name, 'wave');
  const heights = track('Body', 'jump', 'translation').map((p) => p[1]);
  const peak = heights.indexOf(Math.max(...heights));
  assert.ok(Math.max(...heights) > heights[0] + 45, 'takeoff');
  assert.ok(Math.min(...heights.slice(0, peak)) < heights[0] - 25, 'anticipation');
  assert.ok(Math.min(...heights.slice(peak)) < heights[0] - 20, 'landing');
}

for (const id of ids) {
  const file = fs.readFileSync('assets/3d/household/' + (id === 'maple' ? '' : 'cafe/') + id + '.glb');
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  assert.equal(gltf.animations.length, 1);
  const clip = gltf.animations[0];
  for (const s of clip.samplers) assert.equal(gltf.accessors[s.input].count, gltf.accessors[s.output].count);
  const last = Math.max(...clip.samplers.map((s) => gltf.accessors[s.input].max[0]));
  const dog = id === 'maple';
  assert.ok(Math.abs(last - (dog ? clips.bow : clips.wake)[1] / 60) < 0.001);
  if (!dog) checkAdultMotion(id, gltf, file);
  const layers = gltf.nodes.filter((n) => n.name?.startsWith('Night ') && n.mesh != null);
  assert.equal(layers.length, dog ? 0 : 15);
  for (const layer of layers) {
    // The Blink mesh keeps its original entity name across both outfits.
    if (layer.name.startsWith('Night Eyes ')) assert.ok(!layer.scale || layer.scale.every((s) => s === 1));
    else assert.ok(layer.scale.every((s) => s < 0.001));
  }
  assert.ok(gltf.meshes.length - layers.length <= (dog ? 14 : 27));
  // Residents carry one primitive per finish: skin, hair, teeth, metal, glass, cloth.
  assert.ok(gltf.meshes.every((m) => m.primitives.length <= (dog ? 1 : 7) &&
    m.primitives.every((p) => p.attributes.COLOR_0 !== undefined)));
  for (const name of dog ? ['Tail'] : ['Chest', 'Cup', 'Palm-1', 'Steam', 'Head', 'Forearm1', 'Forearm-1'])
    assert.ok(
      clip.channels.some((c) => gltf.nodes[c.target.node].name.startsWith(name)),
      id + ' is missing ' + name
    );
}

const kit = fs.readFileSync('assets/3d/household/props.glb');
const gltf = JSON.parse(kit.subarray(20, 20 + kit.readUInt32LE(12)));
for (const name of pieces)
  assert.equal(gltf.nodes.filter((n) => n.name === 'Prop ' + name && n.mesh != null).length, 1, name);
const cat = [9.7, FLOOR_Y, 5.1];
const clock = (hour) => ({ worldMs: hour * 3600000, realMs: 0, speed: 1 });
const separation = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const inClip = (actor, [a, b]) => actor.sample * 60 >= a - 1e-5 && actor.sample * 60 <= b + 1e-5;

// Long, unobstructed approaches to exercise and greetings used to trigger a jog.
function checkIndoorWalk(fps, activity, carrying = false) {
  const trip = (x) => ({
    path: [
      [x, FLOOR_Y, 0],
      [x, FLOOR_Y, 4],
    ],
    facing: 0,
    activity,
    wave: activity === 'talk',
    carrying,
  });
  const scene = {
    trips: { alex: trip(-1), mia: trip(1), maple: { path: [[8, FLOOR_Y, 0]], facing: 0, activity: 'wait' } },
    night: false,
  };
  let state = beginScene(scene);
  const observed = new Set();
  for (let i = 0; i < fps * 15 && !state.request; i++) {
    const before = state;
    state = advanceScene(scene, state, 1 / fps, cat);
    for (const id of ['alex', 'mia']) {
      const actor = state.actors[id],
        prev = before.actors[id];
      assert.ok(actor.speed <= (id === 'mia' ? 0.79 : 0.82) + 1e-6);
      assert.ok(!inClip(actor, clips.run));
      if (actor.walking) {
        assert.ok(inClip(actor, carrying ? clips.carry : clips.walk));
        const step = (1 + actor.phase - prev.phase) % 1;
        const cycle = id === 'mia' ? gaits.walk.miaStride : gaits.walk.stride;
        const stride = 8 / Math.ceil(8 / cycle);
        assert.ok(Math.abs(step * stride - separation(actor.position, prev.position)) < 1e-5);
        observed.add(id + ' walk');
      } else if (inClip(actor, activity === 'talk' ? clips.talkWave : clips.jump)) {
        assert.ok(!carrying && actor.position[2] === 4 && actor.speed === 0);
        observed.add(id + ' gesture');
      }
    }
  }
  assert.equal(state.request, 'next');
  assert.equal(observed.size, carrying ? 2 : 4);
}

function checkClearance(id, position, objects) {
  const [x, , z] = position;
  for (const [a, b, c, d] of walls) {
    const dx = Math.max(0, Math.min(a, c) - x - anchor.x, x + anchor.x - Math.max(a, c));
    const dz = Math.max(0, Math.min(b, d) - z - anchor.z, z + anchor.z - Math.max(b, d));
    assert.ok(Math.hypot(dx, dz) > 0.255, id + ' reached a wall');
  }
  for (const o of objects) {
    if (!o.solid || o.min[1] > (id === 'maple' ? 0.74 : 2.05) || o.max[1] < 0.16) continue;
    const dx = Math.max(0, o.min[0] - x, x - o.max[0]);
    const dz = Math.max(0, o.min[2] - z, z - o.max[2]);
    const radius = o.modelId === 'livingSmallTable' ? 0.855 : o.modelId === 'bathroomLaundryHamper' ? 0.36 : 0;
    let gap = radius ? separation(position, o.position) - radius * o.scale : Math.hypot(dx, dz);
    // A rotated chair or L-shaped sofa can enclose an empty corner.
    // Test the actual parts when the broad bounds are inside the clearance.
    if (!radius && gap <= 0.12 && o.collisionBoxes?.length)
      gap = Math.min(...o.collisionBoxes.map((_, i) => nativeObstacleDistance(position, o, i)));
    assert.ok(gap > 0.12, id + ' reached ' + o.modelId + ' at ' + gap);
  }
}

// Exercise the actual render worklet with a stationary cat beside the table.
// Keep the clock within one chapter to inspect all of its scenes at each FPS.
function rehearse(hour, steps, fps, visitor = cat, apartment = home, interruptFetch = false) {
  const { objects } = apartmentObjects(apartment, 'livingRoom');
  const floor = householdFloor(objects);
  const cat = visitor;
  let scene, schedule, state, last;
  const checks = new Set();
  const actions = [];
  let idleMia = 0;
  let seated = false;
  let held = false;
  let far = 0;
  for (let i = 0; i < steps; i++) {
    const start = state && Object.fromEntries(ids.map((id) => [id, state.actors[id].position]));
    ({ scene, schedule } = nextBeat(floor, cat, clock(hour), schedule, scene, state, 0));
    assert.ok(scene);
    const previous = state;
    state = beginScene(scene, previous);
    for (const id of ids) {
      if (scene.continuing?.[id]) assert.equal(state.actors[id], previous.actors[id]);
      else if (scene.trips[id].activity === 'book') seated = false;
      else if (scene.trips[id].activity === 'throw') {
        held = false;
        far = 0;
      }
    }
    assert.equal(advanceScene(scene, state, 0, cat), state);
    if (start) for (const id of ids) assert.ok(separation(start[id], state.actors[id].position) < 1e-6);
    const resting = propsAt(scene, state).result;
    const dining = scene.trips.alex.activity === 'eat' && scene.trips.mia.activity === 'eat';
    const contacts = { alex: [], mia: [] };
    const raised = { alex: false, mia: false };
    let portions = resting;
    if (last)
      for (const key of Object.keys(last)) {
        if (!resting[key] && key.startsWith('Food')) continue;
        assert.ok(resting[key], key + ' vanished');
        assert.ok(
          separation(last[key].p, resting[key].p) < 0.003 && Math.abs(last[key].p[1] - resting[key].p[1]) < 0.003,
          key + ' jumped at step ' + i
        );
      }
    for (let frame = 0; frame < fps * 76; frame++) {
      const was = state;
      const cross =
        interruptFetch &&
        scene.trips.mia.activity === 'throw' &&
        state.actors.mia.elapsed > 1.5 &&
        state.actors.mia.elapsed < 2.1;
      const obstacle = cross ? facingPoint(state.actors.mia.position, scene.trips.mia.facing, 2.1) : cat;
      state = advanceScene(scene, state, 1 / fps, obstacle);
      if (schedule.agenda.tasks.alex[1] === 'cook') {
        const mia = state.actors.mia;
        idleMia = mia.done || (mia.ready && !mia.elapsed) ? idleMia + 1 / fps : 0;
        assert.ok(idleMia < 9, 'silent kitchen wait ' + idleMia + 's at step ' + i);
      }
      if (dining || scene.trips.alex.errand?.taste) {
        const { result } = propsAt(scene, state);
        for (const id of ['alex', 'mia']) {
          if (scene.trips[id].activity !== 'eat') continue;
          const suffix = id === 'alex' ? 'A' : 'B';
          const food = 'Food' + suffix;
          assert.ok((result[food]?.size ?? 0) <= (portions[food]?.size ?? 0) + 1e-6, 'portion grew during a bite');
          const actor = state.actors[id];
          const atMouth = actor.clip === 'eat' && result['Spoon' + suffix].p[1] > (id === 'alex' ? 1.54 : 1.3);
          if (atMouth && !raised[id]) contacts[id].push(state.seconds);
          raised[id] = atMouth;
        }
        assert.ok(!raised.alex || !raised.mia, 'simultaneous spoon lifts');
        portions = result;
      }
      if (was.ball && state.ball) assert.ok(separation(was.ball, state.ball) < 3 / fps, 'Ball teleported during fetch');
      if (frame % Math.ceil(fps / 6) === 0) {
        const { result, appliance } = propsAt(scene, state);
        for (const key in scene.inventory.locations) assert.ok(result[key]?.p.every(Number.isFinite), key + ' missing');
        if (appliance?.position) checks.add(appliance.heat ? 'heat' : 'open');
        if (result.Rack && separation(result.Rack.p, resting.Rack.p) > 0.2) checks.add('rack');
        for (const id of ['alex', 'mia']) {
          const trip = scene.trips[id],
            actor = state.actors[id];
          if (actor.fridge) {
            assert.equal(appliance?.doorOpen, actor.fridge.open);
            const spot = trip.errand.spot;
            const p = residentPoint(trip, actor, id);
            if (actor.fridge.open < 1) assert.ok(separation(p, spot.goal) < 0.01, id + ' entered the door sweep');
            if (actor.fridge.step === 1) {
              const reach = separation(p, spot.point);
              assert.ok(
                reach <= 0.78 && separation(facingPoint(p, actor.heading, reach), spot.point) < 0.01,
                id + ' misaligned shelf'
              );
            }
          }
          if (trip.activity === 'eat' && actor.elapsed > 2) {
            const plate = trip.errand.item;
            assert.ok(['served', 'tasted'].includes(scene.inventory.food[plate]));
            assert.ok(separation(result[plate].p, trip.errand.spot.point) < 1e-5);
            checks.add(plate);
          }
          if (trip.activity === 'talk' && actor.elapsed > 0) {
            assert.ok(Math.abs(state.actors.mia.elapsed - state.actors.alex.elapsed) < 0.001);
            assert.ok(!trip.carrying);
            if (inClip(actor, clips.talkWave)) {
              assert.ok(trip.wave && !actor.walking);
              assert.ok(Math.abs(actor.sample - clips.talkWave[0] / 60 - actor.elapsed) < 1e-6);
              checks.add('wave');
            }
            if (trip.embrace && actor.elapsed > 9.9 && actor.elapsed < 10.5) {
              const d = separation(
                residentPoint(scene.trips.alex, state.actors.alex, 'alex'),
                residentPoint(scene.trips.mia, state.actors.mia, 'mia')
              );
              // The approach step is baked into Body. Navigation stays put.
              assert.ok(inClip(actor, clips.hug) && d > 1 && d < 1.1);
              checks.add('hug');
            }
          }
        }
      }
      if (state.ball) {
        const d = separation(state.ball, state.actors.mia.position);
        if (far > 2.65 && d < 0.5) held = true;
        far = Math.max(far, d);
      }
      const occupied = [cat];
      for (const id of ids) {
        const actor = state.actors[id],
          trip = scene.trips[id];
        const maxSpeed = id === 'maple' ? (trip.activity === 'fetch' ? 2 : 0.94) : id === 'mia' ? 0.79 : 0.82;
        if (id !== 'maple') assert.ok(!inClip(actor, clips.run), id + ' ran indoors');
        assert.ok(separation(was.actors[id].position, actor.position) <= maxSpeed / fps + 1e-6, id + ' jumped');
        assert.ok(
          Number.isFinite(actor.heading) &&
            actor.sample >= 0 &&
            actor.sample <= (id === 'maple' ? clips.bow : clips.wake)[1] / 60 + 0.001
        );
        const point = residentPoint(trip, actor, id);
        assert.ok(
          occupied.every(
            (other, j) => separation(other, point) > (j === 1 && id === 'mia' && trip.embrace ? 0.3 : 0.54)
          ),
          id + ' did not yield'
        );
        occupied.push(point);
        if (trip.activity === 'book' && actor.elapsed > 3 && separation(point, trip.support) < 0.01) seated = true;
        if (frame % 6 === 0) checkClearance(id, actor.position, objects);
      }
      if (state.request === 'next') break;
      if (state.request) {
        const result = avoidOccupant(floor, scene, state, state.request, cat);
        scene = result.scene;
        state = result.playback;
      }
    }
    assert.ok(state.seconds < 75 && state.request === 'next', 'stalled scene ' + i);
    const names = ids.map((id) => scene.trips[id].activity);
    last = propsAt(scene, state).result;
    if (dining) {
      for (const id of ['alex', 'mia']) assert.equal(contacts[id].length, 2, id + ' bites');
      const [a, b] = contacts.alex,
        [c, d] = contacts.mia;
      assert.ok(Math.abs(a - c) > 1 && Math.abs(b - a - (d - c)) > 0.4, 'identical timing');
      assert.equal(a < c, !scene.trips.alex.secondDiner);
      assert.ok(!last.FoodA && !last.FoodB);
    } else if (scene.trips.alex.errand?.taste) {
      assert.equal(contacts.alex.length, 1);
      assert.ok(Math.abs(last.FoodA.size / resting.FoodA.size - 2 / 3) < 1e-6);
    }
    if (names.includes('talk') && hour === 9) {
      const { homes } = furnishing(floor);
      for (const key of ['Bowl', 'PlateA', 'PlateB'])
        assert.ok(separation(last[key].p, homes[key].point) < 0.001, key + ' not returned');
      for (const key of ['open', 'heat', 'PlateA', 'PlateB', 'rack', 'wave', 'hug']) assert.ok(checks.has(key), key);
    }
    if (names.includes('book') && state.actors[ids[names.indexOf('book')]].done)
      assert.ok(seated, 'reader never reached the sofa');
    if (names.includes('fetch') && state.actors.mia.done) {
      if (interruptFetch) {
        assert.ok(state.looseBall);
        assert.ok(Math.abs(last.Ball.p[1] - FLOOR_Y - 0.083) < 0.001);
      } else assert.ok(held, 'ball failed to return');
    }
    actions.push(names.join(' '));
  }
  return actions;
}

// The partner can now finish a job in the middle of any of these clips.
// Check the actual order and overlap instead of the scene array index.
function inOrder(actions, ...expected) {
  let index = 0;
  for (const action of actions) {
    if (action.startsWith(expected[index])) index++;
    if (index === expected.length) return;
  }
  assert.fail('Missing ' + expected[index] + ' in ' + actions.join(', '));
}

for (const fps of [15, 30, 60, 120]) {
  checkIndoorWalk(fps, 'jump');
  checkIndoorWalk(fps, 'jump', true);
  checkIndoorWalk(fps, 'talk');
  const morning = rehearse(9, fps === 30 ? 43 : 29, fps);
  inOrder(
    morning,
    'take look sniff',
    'put stretch',
    'cook look',
    'take look wait',
    'serve take wait',
    'put serve wait',
    'eat put',
    'eat eat bow',
    'tidy put',
    'tidy take',
    'put wave bow',
    'talk talk sniff',
    'work throw fetch'
  );
  if (fps === 30)
    inOrder(
      morning,
      // A shorter route to the ball can overlap the last part of
      // Alex's shelf visit. Both must still meet for work and fetch.
      'shelf take sniff',
      'work throw fetch',
      'work put',
      'coffee water',
      'work book nap',
      'stretch book nap',
      'shelf put greet'
    );
}
inOrder(rehearse(12, 10, 30), 'eat eat bow');
const interrupted = rehearse(10, 6, 30, cat, home, true);
// The detour to the loose ball can outlast Alex's work clip. His
// stretch must overlap the recovery, whether Mia is picking up or returning it.
inOrder(interrupted, 'work throw fetch', 'work take sniff', 'stretch put wait');
assert.ok(interrupted.includes('work put wait') || interrupted.includes('stretch take sniff'));
// A local stretch while the aisle is blocked adds a beat. Include
// the return trip after watering as well.
const aisle = rehearse(9, 47, 30, [-1.05, FLOOR_Y, 7.824]);
inOrder(
  aisle,
  'eat eat bow',
  'talk talk sniff',
  'take rest bow',
  'coffee take wait',
  'put water wait',
  'look put wait'
);
for (const id of ['suiteModernKitchen', 'suiteGraphiteKitchen']) {
  const breakfast = rehearse(9, 34, 30, cat, { ...home, kitchen: furnishedRoom(id) });
  inOrder(breakfast, 'eat eat bow', 'talk talk sniff');
}
// With the wider passage in front of the sofa, Alex puts his book
// back first. Include the short stretch before the photo.
const afternoon = rehearse(14, 14, 30);
inOrder(
  afternoon,
  'take take sniff',
  'book take nap',
  'book read nap',
  'put read greet',
  'stretch put greet',
  'photo rest'
);
// A command replaces the current jobs without advancing the daily story.
const prior = nextBeat(floor, cat, clock(19), undefined, undefined, undefined, 0);
const asked = ['alex', 'mia'].reduce(
  (schedule, person) => queueHouseholdTask(schedule, { person, room: 'livingRoom', action: 'rest' }),
  prior.schedule
);
const commanded = nextBeat(floor, cat, clock(19), asked, prior.scene, beginScene(prior.scene), 0);
assert.equal(commanded.schedule.agenda.step, prior.schedule.agenda.step);
assert.equal(commanded.schedule.requests.length, 0);
assert.ok(commanded.scene.sofaChat);
{
  const scene = commanded.scene;
  const frame = beginScene(scene);
  frame.actors.alex.elapsed = 3.65;
  frame.actors.mia.elapsed = 3.31;
  assert.equal(speakingPerson(scene, frame), 'alex');
  frame.actors.alex.elapsed = 4.3;
  frame.actors.mia.elapsed = 3.96;
  assert.equal(speakingPerson(scene, frame), undefined);
  frame.actors.alex.elapsed = 6.01;
  frame.actors.mia.elapsed = 5.67;
  assert.equal(speakingPerson(scene, frame), 'mia');
  frame.actors.mia.elapsed = 5.95;
  assert.equal(speakingPerson(scene, frame), undefined);
}
const cooking = nextBeat(floor, cat, clock(9), undefined, undefined, undefined, 0);
const later = queueHouseholdTask(cooking.schedule, { person: 'mia', room: 'livingRoom', action: 'stretch' });
const mealStep = nextBeat(floor, cat, clock(9), later, cooking.scene, beginScene(cooking.scene), 0);
assert.equal(mealStep.schedule.requests.length, 0);
assert.equal(mealStep.schedule.queue.length, 0);
assert.equal(mealStep.scene.trips.mia.activity, 'stretch');
assert.equal(mealStep.scene.trips.mia.errand.task, later.requests[0]);
assert.equal(prior.schedule.requests, undefined);
residentCommands(load, floor, objects, furnished);
const evening = rehearse(19, 22, 30);
inOrder(evening, 'water bath', 'bath sketch', 'rest rest nap');

// A visible animal and an actual swat are both required. Test the
// bedroom partition, the open door and a tall piece of furniture.
{
  const wall = [0, 1.7, -2.1],
    behind = [0, 1.7, -2.9];
  assert.equal(canSee(wall, behind), false);
  assert.equal(canSee([3.33, 1.7, -2.1], [3.33, 1.7, -2.9]), true);
  const cabinet = [{ min: [-0.25, 0, 0.4], max: [0.25, 2, 0.75] }];
  assert.ok(!canSee([0, 1.5, 0], [0, 0.3, 1.1], cabinet));
  assert.ok(canSee([0, 1.5, 0], [0, 0.3, 1.1], [{ ...cabinet[0], max: [0.25, 0.25, 0.75] }]));
  const origin = [0, FLOOR_Y, 0],
    others = [
      [0.05, FLOOR_Y, 1.2],
      [1, 0, 1.4],
    ];
  const fall = { at: 11, point: [0.25, 1, 1.45] };
  for (const id of ['alex', 'mia']) {
    const look = (focus, blocks, event) => observe(focus, id, origin, 0, others, 1 / 60, blocks, event);
    const normal = look(initialFocus());
    assert.equal(normal.warning, 0);
    // The target may disappear in one frame. The answering arm must
    // still ease back down before the next gesture.
    let response = normal;
    for (let i = 0; i < 40; i++) response = look(response);
    assert.equal(response.attention, 1);
    for (let i = 0; i < 40; i++) {
      const previous = response.attention;
      response = observe(response, id, origin, Math.PI, others, 1 / 60);
      assert.equal(response.index, -1);
      assert.ok(previous >= response.attention && previous - response.attention < 0.04);
    }
    assert.equal(response.attention, 0);
    const surprise = look(normal, [], fall);
    assert.ok(surprise.warning > 2 && surprise.index === 0);
    assert.equal(look(surprise, cabinet, fall).warning, 0);
    assert.equal(look(normal, cabinet, fall).warning, 0);
    assert.equal(look(surprise, [], fall).warning, surprise.warning - 1 / 60);
    assert.equal(observe(surprise, id, origin, Math.PI, others, 1 / 60).index, -1);
    for (const pajamas of [true, false]) {
      const seen = [];
      let state = idleHands();
      for (let i = 1; i <= 48 * 60; i++) {
        const next = idleGesture(state, initialFocus(), id, i / 60, 1 / 60, true, false, pajamas);
        if (next.pastime && !state.pastime) {
          assert.ok(!seen.slice(-2).includes(next.pastime.action));
          seen.push(next.pastime.action);
        }
        state = next;
      }
      assert.ok(seen.length >= 9 && !seen.includes('notice'));
      if (pajamas) assert.ok(!seen.includes('hair'));
    }
  }
}
// Time belongs to the player, not to an actor, a room or the accelerated day.
{
  const timer = { value: { remaining: FIRST_INVITATION, count: 0 } };
  const view = { x: 0, y: 0, width: 375, height: 390, scale: 1, room: APARTMENT_ORIGIN };
  const points = { alex: [0, FLOOR_Y, 0], mia: [0.8, FLOOR_Y, 0.1], maple: cat };
  const trips = Object.fromEntries(ids.map((id) => [id, { activity: 'wait', path: [points[id]], facing: 0 }]));
  const scene = { trips };
  const frame = beginScene(scene);
  const tick = (cue, camera = view, story = scene) =>
    advanceInvitation(cue, timer, story, frame, points, camera, 1 / 16);
  assert.equal(advanceInvitation(undefined, timer, scene, frame, points, undefined, 1), undefined);
  assert.equal(tick(undefined, view, { ...scene, night: true }), undefined);
  assert.equal(timer.value.remaining, 45);
  for (let i = 0; i < 45 * 16 - 1; i++) assert.equal(tick(), undefined);
  assert.equal(tick(undefined, { ...view, room: 'kitchen' }), undefined);
  assert.equal(tick(undefined, { ...view, x: -420 }), undefined);
  assert.equal(tick(undefined, view, { ...scene, topic: 'morningA' }), undefined);
  frame.actors.alex.clip = 'walk';
  trips.mia.carrying = true;
  assert.equal(tick(), undefined);
  frame.actors.alex.clip = 'look';
  trips.mia.carrying = false;
  let cue = tick();
  assert.equal(cue.key, 'puzzle0.alex');
  frame.actors.alex.clip = 'walk';
  for (let i = 0; i < 5 * 16 - 1; i++) {
    cue = tick(cue);
    assert.equal(cue.id, 'alex');
  }
  frame.actors.alex.clip = 'idle';
  assert.equal(tick(cue), undefined);
  for (let i = 0; i < 235 * 16 - 1; i++) assert.equal(tick(), undefined);
  const next = tick();
  assert.equal(next.key, 'puzzle1.mia');
  assert.equal(tick(next, { ...view, room: 'office' }), undefined);
  deferInvitation(timer);
  assert.deepEqual({ ...timer.value }, { remaining: 240, count: 2, last: 'mia' });
  resumeInvitations(timer, false, false);
  frame.actors.mia.clip = 'walk';
  assert.equal(tick(), undefined);
  frame.actors.mia.clip = 'idle';
  const reply = tick();
  assert.equal(reply.key, 'retry.mia');
  assert.equal(reply.reply, 'retry');
  assert.equal(tick(), undefined);
  assert.equal(timer.value.count, 2);
  resumeInvitations(timer, false, true);
  timer.value.reply.expires = 1;
  assert.equal(tick(), undefined);
  assert.equal(timer.value.reply, undefined);
  resumeInvitations(timer, true, true);
  assert.equal(tick().key, 'correct.mia');
  timer.value.remaining = 0;
  assert.equal(tick(), undefined);
  resumeInvitations(timer, false, true);
  assert.equal(tick(undefined, view, { ...scene, night: true }), undefined);
  assert.equal(timer.value.reply, undefined);
}

// A blocked office trip can retain its original item in the schedule
// while the resident is still in the living room. Only the current
// activity or a carried prop may drive the wrists.
for (const activity of ['look', 'stretch']) {
  const laptop = { p: [-5.7, 0.96, 5.7], yaw: 0, pitch: 0, roll: 0 };
  const trip = { activity, carrying: false, errand: { item: 'Laptop' } };
  const actor = { done: false, elapsed: 1.4, sample: (clips[activity][0] + clips[activity][1]) / 120 };
  assert.equal(handTargets(trip, actor, { Laptop: laptop }), undefined);
  const work = { ...trip, activity: 'work' };
  const atDesk = { ...actor, sample: (clips.work[0] + clips.work[1]) / 120 };
  assert.equal(handTargets(work, atDesk, { Laptop: laptop }).weight, 1);
}

// Use the same heel/toe probes as check-household-layouts, including
// the toe of the swinging foot on a turn. A rounded bath has a much
// larger rectangular collision bound than its visible corners.
function checkPassage(objects) {
  const [left, back, right, front] = KIDS_CABINET;
  function cabinetGap(p) {
    const x = p[0] + anchor.x,
      z = p[2] + anchor.z;
    return Math.hypot(Math.max(0, left - x, x - right), Math.max(0, back - z, z - front));
  }
  const legs = objects.flatMap((o) =>
    o.solid && !/rug|carpet/i.test(o.modelId)
      ? (o.collisionBoxes ?? [o]).flatMap((b, i) => (b.min[1] < 0.22 && b.max[1] > 0.14 ? [{ o, i, b }] : []))
      : []
  );
  return (scene, state, id, cat, r) => {
    const actor = state.actors[id];
    const p = residentPoint(scene.trips[id], actor, id);
    const peer = id === 'alex' ? 'mia' : 'alex';
    assert.ok(cabinetGap(p) > 0.25, id + ' reached the fitted cabinet');
    if (id === 'alex') {
      assert.ok(cabinetGap(cat) > 0.18, 'cat reached the fitted cabinet');
      assert.ok(cabinetGap(state.actors.maple.position) > 0.22, 'Maple reached the fitted cabinet');
    }
    r.gap = Math.min(
      r.gap,
      separation(p, cat),
      ...[peer, 'maple'].map((other) => separation(p, residentPoint(scene.trips[other], state.actors[other], other)))
    );
    assert.ok(actor.attempts < 4, id + ' abandoned ' + scene.trips[id].activity);
    if (scene.night || !actor.feet || actor.elapsed > 0) return;
    let clearance = Infinity;
    for (const foot of actor.feet) {
      const ankle = facingPoint(p, actor.heading, foot.z * gaits.unit, foot.x * gaits.unit);
      for (const z of [-13.9, 47.55]) {
        const q = facingPoint(ankle, actor.heading + foot.yaw, z * gaits.unit);
        clearance = Math.min(clearance, cabinetGap(q));
        for (const { o, i, b } of legs) {
          if (q[0] < b.min[0] - 0.1 || q[0] > b.max[0] + 0.1 || q[2] < b.min[2] - 0.1 || q[2] > b.max[2] + 0.1)
            continue;
          const gap = nativeObstacleDistance(q, o, i);
          clearance = Math.min(clearance, gap);
        }
      }
    }
    r.steps++;
    if (clearance <= 0.04) r.close++;
    assert.ok(clearance > 0, id + ' crossed a furniture footprint');
  };
}

// Run the live clock all the way to sleep. --pets also moves the cat each tick.
// Count even a sleeve adjustment or hair tuck as waiting for the next job.
// Allow two seconds to settle before charging time against the daily budget.
function checkDay(kitchen, startHour, alternate, roaming) {
  let cat = [8.258935662764637, FLOOR_Y, 4.208935662764636];
  const suite = { ...home, kitchen: furnishedRoom(kitchen) };
  if (alternate) for (const [room, pack] of Object.entries(alternate)) suite[room] = furnishedRoom(pack);
  const { objects } = apartmentObjects(suite, 'livingRoom');
  const floor = householdFloor(objects);
  const passage = alternate && checkPassage(objects);
  const time = { ...clock(startHour), speed: 60 };
  // Start asleep so these checks include the transition across 06:00.
  if (alternate) time.worldMs -= 90000;
  const dt = 1 / 30;
  let pets,
    awake = 0,
    ticks = 0;
  if (roaming) {
    roaming.start ??= petRoutes(load, suite);
    time.worldMs += (roaming.day - 1) * 86400000;
    pets = roaming.start(floor, roaming.layout, roaming.day, dt);
    cat = pets.start;
  }
  const stats = () => ({
    waiting: 0,
    longest: 0,
    excess: 0,
    idle: 0,
    silent: 0,
    jobs: 0,
    steps: 0,
    close: 0,
    gap: Infinity,
  });
  const residents = { alex: stats(), mia: stats() };
  const completed = { alex: new Set(), mia: new Set() };
  let scene,
    state,
    schedule,
    elapsed = 0;
  for (let i = 0; i < 250; i++) {
    const before = state;
    ({ scene, schedule } = nextBeat(floor, cat, time, schedule, scene, before, (pets ? ticks : elapsed) * 1000));
    assert.ok(scene);
    state = beginScene(scene, before);
    for (const id of ids) {
      if (scene.continuing?.[id]) assert.equal(state.actors[id], before.actors[id]);
    }
    for (let frame = 0; frame < 90 / dt && state.request !== 'next'; frame++) {
      const dog = state.actors.maple.position;
      if (pets) cat = pets.step(scene, state);
      state = advanceScene(scene, state, dt, cat);
      ticks += dt;
      pets?.check(scene, dog, state);
      // Check personal space in both sleep transitions, but
      // sleeping time must not dilute the fraction spent waiting.
      if (scene.night && pets) {
        for (const [id, r] of Object.entries(residents)) passage(scene, state, id, cat, r);
      }
      if (alternate && scene.night) {
        if (!i && state.seconds >= 1.5) break;
        if (i && Math.min(state.actors.mia.elapsed, state.actors.alex.elapsed) >= 15) break;
        continue;
      }
      if (!scene.night) awake += dt;
      for (const [id, r] of Object.entries(residents)) {
        const a = state.actors[id];
        const trip = scene.trips[id];
        passage?.(scene, state, id, cat, r);
        if (trip.errand?.night && a.done) completed[id].add(trip.errand.night.kind);
        if (
          a.clip === 'sweep' ||
          (pets && trip.errand?.item === 'Broom' && (a.clip === 'carry' || a.clip === 'turn'))
        ) {
          const broom = propsAt(scene, state).result.Broom.p;
          const dog = residentPoint(scene.trips.maple, state.actors.maple, 'maple');
          assert.ok(separation(broom, dog) > 0.5, id + ' brought the broom too close to Maple');
          assert.ok(separation(broom, cat) > 0.4, id + ' brought the broom too close to the cat');
        }
        const waiting = !a.walking && !a.turn && (a.done || !a.elapsed || trip.activity === 'wait');
        r.waiting = waiting ? r.waiting + dt : 0;
        r.longest = Math.max(r.longest, r.waiting);
        if (r.waiting > 2 + 1e-6) r.excess += dt;
        r.idle = waiting && !a.pastime ? r.idle + dt : 0;
        r.silent = Math.max(r.silent, r.idle);
        if (trip.errand?.personal && a.elapsed === dt && trip.activity !== 'take' && trip.activity !== 'put') r.jobs++;
      }
      if (state.request && state.request !== 'next')
        ({ scene, playback: state } = avoidOccupant(floor, scene, state, state.request, cat));
    }
    if (alternate && !i) {
      assert.ok(scene.night);
      elapsed += state.seconds;
      continue;
    }
    if (scene.night) break;
    assert.ok(state.seconds < 75 && state.request === 'next', kitchen + ' stalled at ' + i);
    elapsed += state.seconds;
  }
  pets?.finish();
  assert.ok(scene.night && elapsed >= (23 - startHour) * 60);
  assert.ok(!Object.values(scene.inventory.locations).some((loc) => typeof loc === 'string'), 'prop taken to bed');
  for (const [id, r] of Object.entries(residents)) {
    assert.equal(state.actors[id].clip, 'rest');
    assert.deepEqual(
      completed[id],
      new Set(alternate ? ['wake', 'dress', 'brush', 'change'] : ['brush', 'change']),
      id + ' evening in ' + kitchen
    );
    checkInBed(scene, state, id);
    if (alternate) {
      const clear = 100 * (1 - r.close / r.steps);
      console.log(
        kitchen,
        alternate.kidsRoom,
        id,
        r.steps,
        'moving frames,',
        clear.toFixed(2) + '% clear, minimum neighbour distance',
        r.gap.toFixed(3)
      );
      assert.ok(r.steps > 0 && clear >= 96 && r.gap > 0.54);
    }
    const active = 100 * (1 - r.excess / awake);
    console.log(
      kitchen,
      startHour,
      id,
      'personal activities',
      r.jobs,
      'max wait',
      r.longest.toFixed(2),
      'max idle',
      r.silent.toFixed(2),
      'time within budget',
      active.toFixed(2) + '%'
    );
    assert.ok(r.jobs && r.longest < 8 && r.silent < 0.8, id + ' waiting in ' + kitchen);
    assert.ok(active >= 96);
  }
}
for (const id of ['suiteKitchen', 'suiteModernKitchen', 'suiteGraphiteKitchen']) checkDay(id, 6);
checkDay('suiteKitchen', 9);
if (process.argv.includes('--layouts') || process.argv.includes('--pets')) {
  let index = 0;
  for (const [kitchen, livingRoom, bedroom, bathroom, kidsRoom] of [
    ['suiteGraphiteKitchen', 'suiteModern', 'suiteModernBedroom', 'suiteModernBath', 'suitePoppyKids'],
    ['suiteKitchen', 'suiteLiving', 'suiteBedroom', 'suiteBath', 'suiteLilacKids'],
    ['suiteKitchen', 'suiteModern', 'suiteBedroom', 'suiteModernBath', 'suiteCitrusKids'],
    ['suiteGraphiteKitchen', 'suiteLiving', 'suiteModernBedroom', 'suiteBath', 'suiteNursery'],
  ]) {
    const rooms = { livingRoom, bedroom, bathroom, kidsRoom };
    if (process.argv.includes('--layouts')) checkDay(kitchen, 6, rooms);
    if (process.argv.includes('--pets')) {
      const roaming = { layout: 'ABCD'[index++] };
      for (const day of [1, 2, 3]) {
        roaming.day = day;
        checkDay(kitchen, 6, rooms, roaming);
      }
    }
  }
}

let agenda;
const rooms = new Set(),
  chapters = new Set();
for (const hour of [9, 10, 12, 14, 18, 19, 21, 23]) {
  for (let i = 0; i < 16; i++) {
    const before = agenda;
    agenda = nextAgenda(clock(hour), agenda, 0);

    chapters.add(agenda.chapter);
    for (const id of ids) {
      const [room, act] = agenda.tasks[id];
      rooms.add(room);
      if (act === 'coffee') assert.ok(!before.coffee.includes(id));
      if (hour !== 23 && i >= 7 && id !== 'maple') assert.ok(!before.history[id].includes(act));
    }
  }
}
assert.equal(chapters.size, 8);
assert.equal(rooms.size, 7);
assert.equal(agenda.coffee.length, 2);
assert.equal(nextAgenda(clock(33), agenda, 0).coffee.length, 0);
// A fast clock can move past a chapter boundary while a task is running.
const at = (hours, prev) => nextAgenda(clock(hours), prev, 0);
const started = at(9.95);
const served = at(10, started);
assert.equal(served.tasks.alex[1], 'talk');
const played = at(9.95, at(9.93, at(9.9)));
assert.equal(played.tasks.maple[1], 'fetch');
assert.notEqual(at(10, played).tasks.maple[1], 'fetch');
const taking = at(17.99, at(17.96));
const reading = at(18.1, taking);
const returning = at(18.4, reading);
assert.equal(reading.tasks.alex[1], 'book');
assert.equal(returning.tasks.alex[1], 'put');
assert.equal(at(18.5, returning).chapter, 'dinner');
assert.equal(at(14 + 24, at(14 + 24)).tasks.mia[1], 'take');
assert.ok(floor.book);
// A dish left on the island is still there after changing chapters. Resume
// dinner at the actual seat, then take the plate to the dishwasher.
const stranded = nextBeat(floor, cat, clock(9), undefined, undefined, undefined, 0);
const place = stranded.schedule.layout.meal.seats[0];
stranded.scene.inventory.locations.PlateA = place;
stranded.scene.inventory.food.PlateA = 'served';
const recovery = nextBeat(floor, cat, clock(12), undefined, stranded.scene, beginScene(stranded.scene), 0);
const recovered = [];
const nextRecovery = recovery.schedule.queue[0];
assert.equal(nextRecovery.mia.stop[1], 'rest');
for (let job = nextRecovery.alex; job; job = job.nextJob) recovered.push(job);
assert.deepEqual(
  recovered.map((job) => job.stop[1]),
  ['eat', 'take', 'put', 'take', 'put']
);
assert.equal(recovered[2].spot.appliance, 'rack');
assert.equal(recovery.scene.inventory.locations.PlateA, place);
function checkInBed(scene, state, id) {
  const trip = scene.trips[id],
    actor = state.actors[id];
  assert.equal(trip.errand?.night?.kind, 'sleep');
  assert.ok(scene.inventory.nightwear[id]);
  assert.ok(inClip(actor, clips.lie));
  assert.ok(separation(residentPoint(trip, actor, id), trip.support) < 0.001);
  const { result, appliance } = propsAt(scene, state);
  assert.equal(appliance.rinse, false);
  assert.ok(result[id === 'alex' ? 'DuvetAlex' : 'DuvetMia'].stretch[0] > 0.89);
}
// Opening the apartment at night should show the settled pose immediately.
// Simulate the following morning without reloading the actors or inventory.
for (const rooms of [
  home,
  { ...home, bedroom: furnishedRoom('suiteModernBedroom'), bathroom: furnishedRoom('suiteModernBath') },
]) {
  const plan = householdFloor(apartmentObjects(rooms, 'livingRoom').objects);
  let { scene, schedule } = nextBeat(plan, cat, clock(23), undefined, undefined, undefined, 0);
  let state = beginScene(scene);
  const residents = ['alex', 'mia'];
  for (const id of residents) checkInBed(scene, state, id);
  const parked = propsAt(scene, state).result;
  for (let i = 0; i < 60 * 90; i++) state = advanceScene(scene, state, 1 / 60, cat);
  assert.equal(state.request, undefined);
  assert.equal(state.actors.maple.done, false);
  const morning = { alex: new Set(), mia: new Set() };
  for (let i = 0; i < 20; i++) {
    ({ scene, schedule } = nextBeat(plan, cat, clock(30), schedule, scene, state, 0));
    state = beginScene(scene, state);
    if (residents.every((id) => !scene.trips[id].errand?.night)) break;
    for (let j = 0; j < 90 * 30 && state.request !== 'next'; j++) {
      state = advanceScene(scene, state, 1 / 30, cat);
      if (state.request && state.request !== 'next')
        ({ scene, playback: state } = avoidOccupant(plan, scene, state, state.request, cat));
      for (const id of residents) {
        const job = scene.trips[id].errand?.night;
        if (job && state.actors[id].done) morning[id].add(job.kind);
      }
    }
    assert.equal(state.request, 'next');
  }
  const { result, appliance } = propsAt(scene, state);
  assert.equal(appliance.rinse, false);
  for (const id of residents) {
    assert.deepEqual(morning[id], new Set(['wake', 'brush', 'dress']), id + ' morning');
    assert.equal(scene.inventory.nightwear[id], false);
    const name = id === 'alex' ? 'Alex' : 'Mia';
    assert.deepEqual(result['Brush' + name], parked['Brush' + name]);
    assert.ok(result['Fold' + name] && !result['Day' + name]);
  }
}
const empty = householdFloor([]);
for (const hour of [9, 10, 12, 14, 18, 19, 21]) {
  const { scene } = nextBeat(empty, cat, clock(hour), undefined, undefined, undefined, 0);
  assert.equal(Object.keys(propsAt(scene, beginScene(scene)).result).length, 0);
  for (const id of ids)
    assert.ok(!['take', 'serve', 'cook', 'eat', 'bath', 'throw', 'work'].includes(scene.trips[id].activity));
}
assert.ok(!furnishing(householdFloor(objects.filter((o) => !o.modelId.includes('Fridge')))).meal);
console.log(
  'Verified portable props, cooking, table service, cleanup, dialogue, hugs, fetch, reading, baths and detours at 15–120 FPS.'
);
