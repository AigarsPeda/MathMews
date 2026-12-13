import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { ROOM_PACK_IDS } = load('@/constants/store-packs');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { buildNativeRoomWorld, FLOOR_Y, projectWorld, nativeWallPlacementBounds } = load('@/utils/native-room-world');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { FURNISHED, WEST, NORTH, PARTITIONS, RETURNS, PLAN_ROOMS } = load('@/constants/apartment-layout');
const { hasApartmentWall, cutawayStops, cutawayProgress, wallHeight, mountedScale, corniceScale } = load('@/utils/apartment-walls');
const { projectPlanRoom, publishRoom, watchFloorPlan } = load('@/utils/home-floor-plan');
const { apartmentCamera, apartmentHit, apartmentWalls, buildApartment, focusApartment } = load('@/utils/home-apartment');
const { dragApartment, nearestApartmentStop, APARTMENT_ZOOM } = load('@/utils/room-camera');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} does not match ${b}`);

const packs = Object.fromEntries(ROOM_PACK_IDS.map(id => {
  const pack = createPackLayout(id, PACK_FRAME);
  const world = buildNativeRoomWorld({ ...PACK_FRAME, petSize: ROOM_CAT_SIZE * PACK_FRAME.sizeScale / ROOM_OBJECT_SCALE,
    decorations: pack.placedDecorations, toys: pack.placedToys, homeOffset: pack.roomPetOffset, layerOrder: pack.roomLayerOrder });
  return [id, { objects: world.objects, home: world.home, wallId: pack.wallId, floorId: pack.floorId }];
}));
const home = { bedroom: packs.suiteBedroom, bathroom: packs.suiteBath, livingRoom: packs.suiteLiving, kitchen: packs.suiteKitchen,
  kidsRoom: packs.suiteKids, office: packs.suiteOffice, diningRoom: packs.suiteChristmas };
const before = JSON.stringify(packs);
const buffer = fs.readFileSync('assets/3d/apartment.glb');
const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString());
const parts = new Set(gltf.nodes.filter(n => n.mesh !== undefined).map(n => n.name));
for (const name of ['Base', 'OuterN', 'OuterE', 'OuterS', 'OuterW']) assert.ok(parts.has(name));
const flooring = fs.readFileSync('assets/3d/apartment-floor.glb');
const panels = JSON.parse(flooring.subarray(20, 20 + flooring.readUInt32LE(12)).toString());
const binary = 28 + flooring.readUInt32LE(12);
const samples = new Map();
for (const node of panels.nodes) {
  const slot = PLAN_ROOMS.find(room => room.id === node.name);
  assert.ok(slot?.social);
  const { POSITION, TEXCOORD_0 } = panels.meshes[node.mesh].primitives[0].attributes;
  const pos = panels.accessors[POSITION], uv = panels.accessors[TEXCOORD_0];
  close(pos.min[0], slot.left);
  close(pos.min[2], slot.top);
  close(pos.max[2], slot.top + slot.depth);
  const offset = attribute => binary + panels.bufferViews[attribute.bufferView].byteOffset + (attribute.byteOffset ?? 0);
  for (let i = 0; i < pos.count; i++) {
    const vertex = offset(pos) + i * 12;
    if (flooring.readFloatLE(vertex + 4) < FLOOR_Y) continue;
    const key = [flooring.readFloatLE(vertex), flooring.readFloatLE(vertex + 8)].join(',');
    const texture = offset(uv) + i * 8;
    const value = [flooring.readFloatLE(texture), flooring.readFloatLE(texture + 4)];
    if (samples.has(key)) assert.deepEqual(value, samples.get(key), 'Matching grain at a shared edge');
    samples.set(key, value);
  }
}
assert.equal(panels.nodes.length, 3);

for (const id of Object.keys(home)) for (const [packId, pack] of Object.entries(packs)) {
  const plan = { ...home, [id]: pack };
  const rooms = buildApartment(plan);
  const top = PLAN_ROOMS.map(room => projectPlanRoom(room, plan[room.id], 1, false));
  for (const [index, slot] of PLAN_ROOMS.entries()) {
    const door = slot.door;
    if (!door) { assert.ok(slot.social && !top[index].door); continue; }
    close(top[index].door.x, door.x - WEST + .25);
    close(top[index].door.z, door.z - NORTH + .25);
    for (const [x0, z0, x1, z1] of PARTITIONS) {
      const dx = Math.max(x0 - door.x, door.x - x1, 0), dz = Math.max(z0 - door.z, door.z - z1, 0);
      assert.ok(Math.hypot(dx, dz) >= door.width / 2 - 1e-6);
    }
    const zone = plan[slot.id];
    for (const o of zone.objects) {
      if (o.supportId || !o.solid || o.movable || /rug|carpet/i.test(o.modelId)) continue;
      const dx = Math.max(slot.x + o.min[0] - door.x, door.x - slot.x - o.max[0], 0);
      const dz = Math.max(slot.z + o.min[2] - door.z, door.z - slot.z - o.max[2], 0);
      assert.ok(Math.hypot(dx, dz) > .43, 'Entrance of ' + slot.id + ' / ' + packId + ' at ' + o.modelId);
    }
  }
  for (const [i, room] of rooms.entries()) for (const entry of room.entries) {
    const item = top[i].items.find(o => o.id === entry.object.instanceId);
    if (!item) continue;
    close(item.left + item.size / 2, entry.position[0] - room.area.left);
    close(item.top + item.size / 2, entry.position[2] - room.area.top);
    close(item.rotation, -entry.heading);
    assert.equal(item.color, entry.object.furnitureColor);
  }
}
assert.equal(JSON.stringify(packs), before, 'Overview must not modify a saved pack');
console.log('Verified all shared doorways, joined floors, meshes and plan alignment for all ' + ROOM_PACK_IDS.length * PLAN_ROOMS.length + ' pack placements.');

const rooms = buildApartment(home);
assert.deepEqual(Array.from(rooms.filter(r => r.social), r => r.id), ['diningRoom', 'kitchen', 'livingRoom']);
const dining = PLAN_ROOMS.find(room => room.id === 'diningRoom');
const kitchen = PLAN_ROOMS.find(room => room.id === 'kitchen');
const living = PLAN_ROOMS.find(room => room.id === 'livingRoom');
close(dining.top + dining.depth, kitchen.top);
close(kitchen.left + kitchen.width, living.left);
assert.ok(kitchen.z > dining.z && kitchen.z > living.z);
assert.ok(kitchen.x - kitchen.z < dining.x - dining.z);
const fridge = home.kitchen.objects.find(o => o.modelId === 'kitchenModernFridgeSage');
assert.ok(Math.abs(kitchen.backWidth - (fridge.max[0] + FURNISHED / 2)) < .02);
assert.ok(living.left - kitchen.backWidth > 2.5, 'The return leaves an open path into the dining area');
assert.equal(RETURNS.length, 1);
close(RETURNS[0][2], kitchen.backWidth);
close(RETURNS[0][3], kitchen.z - FURNISHED / 2);
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const { transformRoomObject } = load('@/utils/room-support');
for (const decorationId of ['kitchenModernWallCabinetSage', 'windowOakWide', 'poster1']) {
  const world = buildNativeRoomWorld({ ...PACK_FRAME, petSize: 60, backWallEnd: kitchen.backWallEnd,
    toys: [], decorations: [{ decorationId, instanceId: 'fixture', offset: { x: 1.4, y: -.2 } }] });
  const fixture = world.objects[0];
  assert.equal(fixture.wallAxis, 2);
  close(nativeWallPlacementBounds(fixture).max[0], kitchen.backWallEnd);
  assert.ok(fixture.max[0] <= kitchen.backWidth - FURNISHED / 2);
  const resolver = createRoomPlacementResolver(world, ['fixture']);
  assert.ok(resolver.canPlace(fixture), decorationId + ' fits at the end of the kitchen wall');
  const [x, y, z] = fixture.position;
  assert.ok(!resolver.canPlace(transformRoomObject(fixture, [x + .3, y, z])), 'Cannot place beyond the fridge');
}
for (const [x0, z0, x1, z1] of PARTITIONS) {
  assert.ok(!(z0 === kitchen.top && z1 === kitchen.top && x0 < living.left && x1 > kitchen.left));
  assert.ok(!(x0 === living.left && x1 === living.left && z1 > living.top));
}
for (const slot of PLAN_ROOMS.filter(slot => slot.social)) {
  const room = rooms.find(r => r.id === slot.id);
  assert.ok(slot.width >= FURNISHED && slot.depth >= FURNISHED);
  assert.ok(!slot.door);
  for (const axis of [0, 2]) {
    const side = axis === 0 ? 'W' : 'N';
    assert.equal(hasApartmentWall(slot.onlyWall, axis), room.walls.some(w => w.side === side), slot.id);
  }
  if (slot.onlyWall === undefined) continue;
  for (const id of ROOM_PACK_IDS) {
    const pack = createPackLayout(id, PACK_FRAME);
    const world = buildNativeRoomWorld({ ...PACK_FRAME, onlyWall: slot.onlyWall,
      petSize: ROOM_CAT_SIZE * PACK_FRAME.sizeScale / ROOM_OBJECT_SCALE,
      decorations: pack.placedDecorations, toys: pack.placedToys, homeOffset: pack.roomPetOffset, layerOrder: pack.roomLayerOrder });
    for (const o of world.objects) {
      if (o.wallAxis !== undefined) assert.equal(o.wallAxis, slot.onlyWall, id + ' / ' + slot.id);
    }
  }
}
// These are the only four walls between the camera and a furnished zone.
const foreground = {
  bedroom: 'diningRoom:N', kidsRoom: 'diningRoom:W',
  office: 'kitchen:W', bathroom: 'livingRoom:N',
};
for (const id of Object.keys(foreground)) assert.ok(parts.has('Cut-' + id));
const north = gltf.nodes.find(n => n.name === 'OuterN');
for (const primitive of gltf.meshes[north.mesh].primitives) {
  assert.ok(gltf.accessors[primitive.attributes.POSITION].max[2] < living.top,
    'The static facade must not cover the bathroom cut');
}
const weather = fs.readFileSync('assets/3d/native/wall-weather.glb');
const { nodes } = JSON.parse(weather.subarray(20, 20 + weather.readUInt32LE(12)));
for (const side of ['N', 'W']) {
  const cap = nodes.find(node => node.name === 'Cornice ' + side);
  const children = cap.children.map(i => nodes[i].name);
  const layers = ['Wall trim', 'rain', 'snow', 'leaves'].map(name => name + ' ' + side);
  const rings = side === 'N' ? ['Ripple 0', 'Ripple 1'] : ['Ripple 2', 'Ripple 3', 'Ripple 4'];
  assert.deepEqual(children.sort(), [...layers, ...rings].sort(), 'Weather must move only with its wall');
}
for (const origin of PLAN_ROOMS) {
  const cuts = cutawayStops(origin);
  assert.deepEqual(Object.fromEntries(cuts.map(c => [c.target, c.room + ':' + c.side])), foreground);
  for (const room of buildApartment(home, 14, origin.id)) {
    const sides = Array.from(room.walls, wall => wall.side);
    assert.deepEqual(sides, room.id === 'livingRoom' ? ['N'] : ['N', 'W'],
      'Neighbor and focused walls must match for ' + room.id + ' from ' + origin.id);
  }
  for (const destination of PLAN_ROOMS) {
    const point = projectWorld([origin.x - destination.x, .9, origin.z - destination.z], APARTMENT_ZOOM);
    for (const reduced of [true, false]) {
      for (let frame = 0; frame <= 60; frame++) {
        const t = frame / 60;
        const moving = cuts.filter(cut => cutawayProgress(
          Math.hypot(t * point.x - cut.x, t * point.y - cut.y), cut.radius, reduced) < 1);
        assert.ok(moving.length <= 1, 'Neighboring cuts never overlap');
        for (const cut of moving) {
          assert.ok(cut.target === origin.id || cut.target === destination.id,
            origin.id + ' to ' + destination.id + ' must not move ' + cut.room + ':' + cut.side);
        }
      }
      for (const cut of cuts) {
        const distance = Math.hypot(point.x - cut.x, point.y - cut.y);
        close(cutawayProgress(distance, cut.radius, reduced), destination.id === cut.target ? 0 : 1);
      }
    }
  }
}
let progress = cutawayProgress(0, .3, false);
close(progress, 0);
for (let frame = 1; frame <= 36; frame++) {
  const next = cutawayProgress(.3 * frame / 36, .3, false);
  assert.ok(next >= progress && next <= 1);
  for (const axis of [0, 2]) {
    assert.ok(wallHeight(next, axis) >= wallHeight(progress, axis));
    assert.ok(mountedScale(next, axis, 2) <= wallHeight(next, axis));
  }
  assert.ok(corniceScale(next) >= corniceScale(progress));
  progress = next;
}
close(progress, 1);
close(corniceScale(progress), 1);
for (let quarter = 0; quarter < 4; quarter++) {
  for (const zoom of [1, 1.8, 3]) {
    const camera = apartmentCamera(390, 475, { quarter, zoom, dx: 120, dy: -75 });
    const { cx, cy, c, s, unit, up, depth, target } = camera;
    for (const room of rooms) {
      const x = cx + (room.x * c - room.z * s) * unit;
      const y = cy + ((room.x * s + room.z * c) * up + (target[1] - FLOOR_Y) * depth) * unit;
      assert.equal(apartmentHit(camera, x, y), room.id);
    }
    assert.equal(apartmentHit(camera, -10000, 0), undefined);
    assert.deepEqual([...apartmentWalls(quarter)].sort(), [s > 0 ? 'W' : 'E', c > 0 ? 'N' : 'S'].sort());
  }
}
for (const room of rooms) {
  const { anchor, neighbors } = focusApartment(rooms, room.id);
  assert.equal(anchor, room);
  assert.equal(neighbors.length, PLAN_ROOMS.length - 1);
  const stops = rooms.map(other => {
    const p = projectWorld([anchor.x - other.x, .9, anchor.z - other.z], 380);
    return { id: other.id, x: p.x * APARTMENT_ZOOM, y: p.y * APARTMENT_ZOOM };
  });
  assert.equal(nearestApartmentStop(stops, 0, 0).id, room.id);
  for (const neighbor of neighbors) {
    const projected = projectWorld([neighbor.x, .9, neighbor.z], 380);
    const point = dragApartment(stops, -projected.x * APARTMENT_ZOOM, -projected.y * APARTMENT_ZOOM);
    assert.equal(nearestApartmentStop(stops, point.x, point.y).id, neighbor.id);
    const original = rooms.find(other => other.id === neighbor.id);
    for (const [i, entry] of neighbor.entries.entries()) {
      close(anchor.x + entry.position[0], original.entries[i].position[0]);
      close(anchor.z + entry.position[2], original.entries[i].position[2]);
      close(entry.heading, original.entries[i].heading);
    }
  }
}

const ref = { current: home };
let events = 0;
const stop = watchFloorPlan(ref, () => events++);
publishRoom(ref, 'bedroom', packs.suitePoppyKids);
assert.equal(ref.current.bedroom, packs.suitePoppyKids);
assert.equal(home.bedroom, packs.suiteBedroom);
assert.equal(ref.current.kitchen, home.kitchen);
stop();
publishRoom(ref, 'bedroom');
assert.equal(events, 1);
assert.ok(!ref.current.bedroom);
assert.equal(buildApartment(ref.current).length, PLAN_ROOMS.length);
console.log('Verified apartment camera, active-room transforms, panning and isolated snapshot changes.');

const { normalizeApartmentLayouts } = load('@/utils/home-rooms');
const { windowSides, isWindowFixture } = load('@/utils/apartment-windows');
const { GLASS_BAYS, neighboringLights, relativePoint } = load('@/utils/apartment-lighting');
const { lampLightConfig } = load('@/utils/native-lamp-light');
const { windowLightConfig, windowLightIntensity } = load('@/utils/native-window-light');
const { curtainLightTransmission } = load('@/utils/native-curtains');
const { isWindowFrame } = load('@/constants/window-decorations');
const { isLampDecorationId } = load('@/constants/decoration-motion');
assert.deepEqual(Array.from(GLASS_BAYS, bay => bay.id).sort(),
  ['bathroom-E', 'kitchen-S', 'livingRoom-E', 'livingRoom-S', 'office-S']);
for (const bay of GLASS_BAYS) {
  const [x, , z] = bay.position;
  assert.ok(bay.direction[1] < 0 && windowLightIntensity(bay.area, 1) > windowLightIntensity(bay.area, 0));
  const room = PLAN_ROOMS.find(slot => bay.id.startsWith(slot.id + '-'));
  assert.ok(x > room.left && z > room.top && x < room.left + room.width && z < room.top + room.depth);
  if (bay.id.endsWith('-E')) { close(x + .24, room.left + room.width); assert.ok(bay.direction[0] < 0); }
  else { close(z + .24, room.top + room.depth); assert.ok(bay.direction[2] < 0); }
}
const oldRoom = createPackLayout('suiteNursery', PACK_FRAME);
const oldWindow = oldRoom.placedDecorations.find(item => isWindowFrame(item.decorationId));
const oldSave = { ...oldRoom, homeRoomId: 'livingRoom', roomLayouts: { room1: oldRoom },
  homeRooms: { bedroom: oldRoom, kitchen: oldRoom, diningRoom: { ...oldRoom, savedRoomLayouts: { old: oldRoom } } } };
const migrated = normalizeApartmentLayouts(oldSave);
assert.equal(migrated.homeRooms.bedroom, oldRoom);
assert.equal(normalizeApartmentLayouts(migrated), migrated);
assert.ok(oldRoom.placedDecorations.includes(oldWindow));
for (const room of [migrated, migrated.roomLayouts.room1, migrated.homeRooms.kitchen, migrated.homeRooms.diningRoom,
  migrated.homeRooms.diningRoom.savedRoomLayouts.old]) {
  assert.ok(room.placedDecorations.every(item => !isWindowFixture(item.decorationId) && item.support?.parentId !== oldWindow.instanceId));
  assert.ok(room.roomLayerOrder.every(item => item.instanceId !== oldWindow.instanceId));
}
assert.equal(windowSides('office'), 'W');
assert.equal(windowSides('bathroom'), 'N');
assert.equal(windowSides('kidsRoom'), 'NW');
const litPlan = { ...home, kidsRoom: packs.suiteLilacKids };
for (const source of PLAN_ROOMS) {
  for (const obj of litPlan[source.id].objects) {
    if (isWindowFixture(obj.modelId)) assert.ok(source.windowSides.includes(obj.wallAxis === 0 ? 'W' : 'N'));
  }
}
for (const focus of PLAN_ROOMS) {
  const { lamps, windows } = neighboringLights(litPlan, focus);
  let lampCount = 0, windowCount = 0;
  for (const source of PLAN_ROOMS) {
    if (source.id === focus.id) continue;
    for (const obj of litPlan[source.id].objects) {
      const window = isWindowFrame(obj.modelId);
      if (!window && !(obj.poweredOn && isLampDecorationId(obj.modelId))) continue;
      const key = source.id + ':' + obj.instanceId;
      const light = window ? windowLightConfig : lampLightConfig;
      const active = light(obj);
      const neighbor = light(window ? windows.find(w => w.object.instanceId === key).object : lamps.find(l => l.instanceId === key));
      if (window) windowCount++; else lampCount++;
      const local = relativePoint([source.x + active.position[0], active.position[1], source.z + active.position[2]], focus);
      local.forEach((v, axis) => close(v, neighbor.position[axis]));
      assert.deepEqual(active.direction, neighbor.direction);
      close(active.area ?? active.intensity, neighbor.area ?? neighbor.intensity);
    }
  }
  assert.equal(lamps.length, lampCount);
  assert.equal(windows.length, windowCount);
  assert.ok(windows.every(w => curtainLightTransmission(w.curtains, {}) >= 0));
}
console.log('Verified fixed exterior bays, lights across all seven focus positions, and window migration in saved layouts.');
