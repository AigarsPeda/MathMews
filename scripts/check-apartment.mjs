import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { ROOM_PACK_IDS } = load('@/constants/store-packs');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { buildNativeRoomWorld, FLOOR_Y, projectWorld, unprojectFloor, nativeWallPlacementBounds } = load('@/utils/native-room-world');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { FURNISHED, WEST, NORTH, PARTITIONS, RETURNS, PLAN_ROOMS, OUTLINE } = load('@/constants/apartment-layout');
const { hasApartmentWall, cutawayStops, cutawayForWall, cutawayProgress, wallProgressAt, wallHeight, mountedScale, corniceScale } = load('@/utils/apartment-walls');
const { projectPlanRoom, publishRoom, watchFloorPlan } = load('@/utils/home-floor-plan');
const { apartmentCamera, apartmentHit, apartmentRoomAt, apartmentWalls, buildApartment, focusApartment } = load('@/utils/home-apartment');
const { apartmentBoundary, dragApartment, nearestApartmentStop, APARTMENT_ZOOM } = load('@/utils/room-camera');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} does not match ${b}`);

const layouts = new Map();
const packs = Object.fromEntries(ROOM_PACK_IDS.map(id => {
  const pack = createPackLayout(id, PACK_FRAME);
  layouts.set(id, pack);
  const world = buildNativeRoomWorld({ ...PACK_FRAME, petSize: ROOM_CAT_SIZE * PACK_FRAME.sizeScale / ROOM_OBJECT_SCALE,
    decorations: pack.placedDecorations, toys: pack.placedToys, homeOffset: pack.roomPetOffset, layerOrder: pack.roomLayerOrder });
  return [id, { ...world, wallId: pack.wallId, floorId: pack.floorId }];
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
// All full-height panels and their weather caps share the same endpoints.
// In particular, the kids' back wall meets the bedroom's west wall, which
// continues to the dining corner. The three returns stop at their door jambs.
const wallEnds = {
  bedroom: [6.65, 0], kidsRoom: [0, 6.55], bathroom: [11.9, 2.45],
  office: [0, 13.1], diningRoom: [5.22, 5.18], kitchen: [4.02, 11.67], livingRoom: [14.2],
};
for (const room of PLAN_ROOMS) {
  const [x, z] = wallEnds[room.id];
  close(room.x - FURNISHED / 2 + room.wallSpans.back, x);
  if (z !== undefined) close(room.z - FURNISHED / 2 + room.wallSpans.left, z);
  else assert.equal(room.onlyWall, 2);
}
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
// The first four views have a separate shell return or facade. The dining
// view shares the kitchen return with the children's room.
const foreground = {
  bedroom: ['diningRoom:N', 'bathroom:W'],
  kidsRoom: ['diningRoom:W', 'office:N', 'kitchen:N'],
  office: ['kitchen:W'], bathroom: ['livingRoom:N'],
  diningRoom: ['kitchen:N'],
};
const shellViews = ['bedroom', 'kidsRoom', 'office', 'bathroom'];
for (const id of shellViews) assert.ok(parts.has('Cut-' + id));
// Trace the camera ray from each 25 cm tile centre in the middle 4 x 4 m.
// Ignore the half-metre perimeter so a sliver of trim at the frame edge
// doesn't force an entire neighbouring wall down.
const reach = unprojectFloor(projectWorld([0, FLOOR_Y, 0], 1), 2.82, 1)[0];
function screensFloor(view, wall, side) {
  const left = wall.x - FURNISHED / 2, top = wall.z - FURNISHED / 2;
  const length = side === 'N' ? wall.wallSpans.back : wall.wallSpans.left;
  for (let x = view.x - 1.875; x < view.x + 2; x += .25) {
    for (let z = view.z - 1.875; z < view.z + 2; z += .25) {
      const distance = side === 'N' ? top - z : left - x;
      const along = (side === 'N' ? x - left : z - top) + distance;
      if (distance > 0 && distance < reach && along > .01 && along < length - .01) return true;
    }
  }
  return false;
}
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
  const shell = cuts.filter(cut => cut.mesh);
  assert.deepEqual(Array.from(shell, cut => cut.mesh).sort(), shellViews.map(id => 'Cut-' + id).sort());
  for (const cut of shell) {
    assert.equal(cut.room + ':' + cut.side, foreground[cut.target][0]);
  }
  assert.equal(cuts.length, new Set(Object.values(foreground).flat()).size);
  for (const { id } of PLAN_ROOMS) {
    for (const side of ['N', 'W']) {
      const wall = id + ':' + side;
      const expected = Object.keys(foreground).filter(target => foreground[target].includes(wall));
      const cut = cutawayForWall(cuts, id, side);
      assert.deepEqual([cut?.target, cut?.span?.id].filter(Boolean).sort(), expected.sort(), wall + ' from ' + origin.id);
    }
  }
  for (const room of buildApartment(home, 14, origin.id)) {
    const sides = Array.from(room.walls, wall => wall.side);
    assert.deepEqual(sides, room.id === 'livingRoom' ? ['N'] : ['N', 'W'],
      'Neighbor and focused walls must match for ' + room.id + ' from ' + origin.id);
    for (const side of sides) {
      const panel = room.id + ':' + side;
      assert.equal(foreground[origin.id]?.includes(panel) ?? false, screensFloor(origin, room.area, side),
        panel + ' visibility from ' + origin.id);
    }
  }
  for (const destination of PLAN_ROOMS) {
    const point = projectWorld([origin.x - destination.x, .9, origin.z - destination.z], APARTMENT_ZOOM);
    for (const reduced of [true, false]) {
      for (let frame = 0; frame <= 60; frame++) {
        const t = frame / 60;
        const moving = shell.filter(cut => wallProgressAt(cut, t * point.x, t * point.y, origin.id, reduced) < 1);
        assert.ok(moving.length <= 1, 'Neighboring shell cuts never overlap');
        for (const cut of cuts) {
          const wall = cut.room + ':' + cut.side;
          const from = foreground[origin.id]?.includes(wall) ?? false;
          const to = foreground[destination.id]?.includes(wall) ?? false;
          const value = wallProgressAt(cut, t * point.x, t * point.y, origin.id, reduced);
          if (from === to) assert.equal(value, from ? 0 : 1,
            origin.id + ' to ' + destination.id + ' must not move ' + wall);
        }
      }
      for (const cut of cuts) {
        const hidden = foreground[destination.id]?.includes(cut.room + ':' + cut.side);
        close(wallProgressAt(cut, point.x, point.y, destination.id, reduced), hidden ? 0 : 1);
        close(wallProgressAt(cut, 0, 0, destination.id, reduced, false), hidden ? 0 : 1);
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
    const point = dragApartment(apartmentBoundary(stops), -projected.x * APARTMENT_ZOOM, -projected.y * APARTMENT_ZOOM);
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
  ['bathroom-E', 'kitchen-S', 'livingRoom-E', 'livingRoom-S', 'livingRoom-SE', 'office-S']);
for (const bay of GLASS_BAYS) {
  const [x, , z] = bay.position;
  assert.ok(bay.direction[1] < 0 && windowLightIntensity(bay.area, 1) > windowLightIntensity(bay.area, 0));
  const room = PLAN_ROOMS.find(slot => bay.id.startsWith(slot.id + '-'));
  assert.ok(x > room.left && z > room.top && x < room.left + room.width && z < room.top + room.depth);
  const side = bay.id.split('-')[1];
  if (side.includes('E')) { close(x + .24, room.left + room.width); assert.ok(bay.direction[0] < 0); }
  if (side.includes('S')) { close(z + .24, room.top + room.depth); assert.ok(bay.direction[2] < 0); }
}
// The corner and the floor along both panes should sit well inside the
// window light's one-radian outer cone, even at the edge of the cutaway.
const corner = GLASS_BAYS.find(bay => bay.id === 'livingRoom-SE');
for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
  const floor = [living.left + living.width - dx, FLOOR_Y, living.top + living.depth - dz];
  const ray = floor.map((v, i) => v - corner.position[i]);
  const dot = ray.reduce((sum, v, i) => sum + v * corner.direction[i], 0);
  assert.ok(dot / (Math.hypot(...ray) * Math.hypot(...corner.direction)) > Math.cos(.7));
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

const { apartmentObjects, apartmentOffset, decorationFocus, translated, followJourney, journeyFrame, apartmentFrameAt, visibleHome, APARTMENT_ORIGIN, roomOffset, fitApartment } = load('@/utils/apartment-world');
const { apartmentPreview } = load('@/utils/native-room-preview');
const { apartmentFrame } = load('@/utils/room-camera');
for (const from of PLAN_ROOMS) {
  const width = 361, height = 394;
  const rest = apartmentFrame(width,height);
  const fit = fitApartment(from.id,width,height);
  assert.equal(decorationFocus(from.id,fit,width,height),from.id);
  const scene = apartmentObjects(home,from.id);
  for (const to of PLAN_ROOMS) {
    for (const scale of [rest.scale,.85]) {
      const stop = roomOffset(from.id,to.id,width * scale);
      assert.equal(decorationFocus(from.id,{x:stop.x + 3,y:stop.y + rest.y * scale / rest.scale,scale},width,height),to.id);
    }
    const [main,child] = home[to.id].objects;
    const editor = {offset:apartmentOffset(to.id),prefix:from === to ? '' : to.id + ':'};
    const preview = apartmentPreview({...main,editingChildren:[child]},editor);
    for(const obj of [preview,...preview.editingChildren]) {
      const mesh = scene.objects.find(item => item.instanceId === obj.instanceId);
      assert.equal(scene.targets.get(obj.instanceId).room,to.id);
      obj.position.forEach((value,i) => close(value,mesh.position[i]));
    }
  }
}
console.log('Verified purchase focus and group preview coordinates for all 49 room pairs.');
const { configureRoomCamera, apartmentGroundY, unprojectApartmentFloor, ROOM_CAMERA_DISTANCE } = load('@/utils/native-room-camera');
for (const [width, height] of [[320, 340], [361, 394], [768, 620], [840, 360]]) {
  const global = fitApartment(APARTMENT_ORIGIN, width, height);
  for (const room of PLAN_ROOMS) {
    const fit = fitApartment(room.id, width, height);
    const offset = roomOffset(APARTMENT_ORIGIN, room.id, width * fit.scale);
    close(fit.x + offset.x, global.x);
    close(fit.y + offset.y, global.y);
    close(fit.scale, global.scale);
    for (const [x, z] of OUTLINE) for (const y of [-.3, 3]) {
      const corner = projectWorld([x - room.x, y, z - room.z], width * fit.scale);
      assert.ok(Math.abs(fit.x + corner.x) < width / 2 && Math.abs(fit.y + corner.y) < height / 2);
    }
    // Project with the native camera's eye and aim, including perspective.
    let eye, aim;
    configureRoomCamera({ setProjection() {}, lookAt(e, a) { eye = e; aim = a; } },
      width / height, fit, width, apartmentGroundY(width, height, fit.scale));
    for (const dest of PLAN_ROOMS) for (const [px, pz] of [
      [dest.x, dest.z], [dest.left + .1, dest.top + .1], [dest.left + dest.width - .1, dest.top + dest.depth - .1],
    ]) {
      const local = [px - room.x, FLOOR_Y, pz - room.z];
      const along = local.reduce((sum, p, i) => sum + (p - aim[i]) * (eye[i] - aim[i]), 0);
      const perspective = 1 / (1 - along / ROOM_CAMERA_DISTANCE ** 2);
      const point = projectWorld(local, width * fit.scale);
      const [x, , z] = unprojectApartmentFloor(width / 2 + (point.x + fit.x) * perspective,
        height / 2 + (point.y + fit.y) * perspective, fit, width, height);
      close(room.x + x, px);
      close(room.z + z, pz);
      assert.equal(apartmentRoomAt(room.x + x, room.z + z), dest.id);
    }
  }
}
console.log('Verified full-apartment fit and floor selection from every room on four screen sizes.');
// A cat handoff must not move any furniture or change which mesh the user picked.
const { contactShadowPose, contactShadowShape } = load('@/utils/native-contact-shadow');
const sofa = home.livingRoom.objects.find(o => o.modelId.startsWith('sofa'));
const shape = contactShadowShape(sofa);
const localShadow = contactShadowPose(sofa, shape, []);
for (const { id } of PLAN_ROOMS) {
  const offset = apartmentOffset(id);
  const placed = { ...sofa, position: translated(sofa.position, offset) };
  const shadow = contactShadowPose(placed, shape, [], undefined, false, offset);
  for (const axis of [0, 2]) {
    close(shadow.scale[axis], localShadow.scale[axis]);
    close(shadow.position[axis], localShadow.position[axis] + offset[axis]);
  }
}
const { apartmentRoute, apartmentClearance } = load('@/utils/apartment-route');
const { catPathCosts, catPathPoint } = load('@/utils/native-cat-locomotion');
const { isFree: freeInRoom } = load('@/utils/native-room-collisions');
const layoutFor = id => apartmentObjects(home, id);
const snapshot = layout => layout.objects.map(o => [layout.targets.get(o.instanceId), o.modelId, o.position]);
const fixed = snapshot(layoutFor('diningRoom'));
assert.ok(buildApartment(home, 0, APARTMENT_ORIGIN).every(room => !room.entries.length));
const { clear } = apartmentClearance(home, home.kitchen.catScale);
const cameraStop = id => ({ ...roomOffset(APARTMENT_ORIGIN, id, APARTMENT_ZOOM), scale: APARTMENT_ZOOM });
for (const from of PLAN_ROOMS) {
  const layout = layoutFor(from.id);
  const visible = visibleHome(home[from.id]);
  assert.ok(freeInRoom(visible.home, visible));
  assert.equal(visibleHome(visible), visible);
  assert.deepEqual(snapshot(layout), fixed);
  assert.equal(layout.targets.get('cat').room, from.id);
  for (const to of PLAN_ROOMS) {
    if (to === from) continue;
    const route = apartmentRoute(home, from.id, to.id, home[from.id].home);
    assert.equal(route.apartment, to.id, from.id + ' to ' + to.id);
    assert.ok(route.distance > 0 && route.duration > 0);
    // Sample every original waypoint and the physical midpoint between
    // consecutive points, including corners with a change of pace.
    const costs = catPathCosts(route.path, route.paces);
    const sample = cost => catPathPoint(route.path, cost / costs.at(-1), route.paces, costs);
    for (let i = 1; i < route.path.length; i++) {
      const a = route.path[i - 1], b = route.path[i];
      const first = route.paces?.[i - 1] ?? 1, next = route.paces?.[i] ?? 1;
      const halfway = sample(costs[i - 1] + (costs[i] - costs[i - 1]) * (3 * first + next) / (4 * (first + next)));
      const point = sample(costs[i]);
      for (const axis of [0, 1, 2]) {
        close(halfway[axis], (a[axis] + b[axis]) / 2);
        close(point[axis], b[axis]);
      }
    }
    const journey = followJourney(from.id, route);
    const next = translated(home[to.id].home, layoutFor(to.id).offset);
    next.forEach((v, i) => close(v, journey.end[i]));
    const arrival = journeyFrame(journey, journey.end, cameraStop(from.id), 1);
    close(arrival.x, cameraStop(to.id).x);
    close(arrival.y, cameraStop(to.id).y);
    // The animation can finish a frame before the React lens update.
    const last = apartmentFrameAt(cameraStop(from.id), 1, journey.end, journey);
    assert.ok(last.held);
    const held = apartmentFrameAt(cameraStop(from.id), 1, journey.end, undefined, last.held);
    assert.deepEqual(held.frame, arrival);
    const settled = apartmentFrameAt(cameraStop(to.id), 1, journey.end, undefined, held.held);
    assert.equal(settled.held, undefined);
    assert.equal(route.through, false);
    const task = apartmentRoute(home, from.id, to.id, home[from.id].home, { kind: 'sofaSit' });
    assert.ok(task.through && freeInRoom(task.apartmentEntry, home[to.id]));
    assert.ok(task.distance <= route.distance);
    const handoff = translated(task.apartmentEntry, layoutFor(to.id).offset);
    followJourney(from.id, task).end.forEach((v, i) => close(v, handoff[i]));
    const path = route.path.map(([x, y, z]) => [x + from.x, y, z + from.z]);
    for (let i = 1; i < path.length; i++) {
      assert.ok(clear(path[i - 1], path[i]), from.id + ' to ' + to.id + ' crosses an obstacle at ' + path[i]);
    }
  }
}
// A real seat approach must be included in the original crossing, not
// deferred until the scheduler changes rooms in front of the coffee table.
const { buildRoomActivity } = load('@/utils/room-activities');
const { catScreenPoint, prepareNativeStep } = load('@/utils/native-room-world');
for (const [to, packId] of [['livingRoom', 'suiteLiving'], ['diningRoom', 'suiteChristmas']]) {
  const pack = layouts.get(packId);
  const options = { ...PACK_FRAME, petSize: ROOM_CAT_SIZE * PACK_FRAME.sizeScale / ROOM_OBJECT_SCALE,
    homeRoomId: to, homeOffset: pack.roomPetOffset, decorations: pack.placedDecorations,
    toys: pack.placedToys, ownedToyIds: [], nativeWorld: home[to] };
  const sofa = options.decorations.find(item => /^sofa(Blue|Cream)/.test(item.decorationId));
  const command = { kind: 'sofaSit', instanceId: sofa.instanceId };
  const trip = apartmentRoute(home, 'kitchen', to, visibleHome(home.kitchen).home, command, options);
  assert.ok(trip.through && trip.apartmentEntry, to);
  const source = PLAN_ROOMS.find(room => room.id === 'kitchen');
  const path = trip.path.map(([x, y, z]) => [x + source.x, y, z + source.z]);
  for (let i = 1; i < path.length; i++) assert.ok(clear(path[i - 1], path[i]), to);
  const world = { ...home[to], home: trip.apartmentEntry };
  const task = buildRoomActivity({ ...options, nativeWorld: world }, 0, command.kind, command.instanceId);
  const last = prepareNativeStep(task, { ...task.steps[0], enteringRoom: true, entryPoint: world.home },
    catScreenPoint(world.home, world), world, FLOOR_Y);
  assert.ok(!last.native.blocked && last.native.distance <= world.catScale * .5, to + ' must finish within one step');
  assert.equal(task.steps[1].animation, 'jumpOn');
}
// A free patch behind the sofa and coffee table has no local path to
// the bowl. The apartment walk can continue around the table to reach it.
{
  const options = { width: 361, height: 394, sizeScale: 1.154, petSize: 48.33,
    homeOffset: { x: .158, y: .26 }, ownedToyIds: [], toys: [], decorations: [
      { decorationId: 'bowlBlue', instanceId: 'bowl', offset: { x: .329, y: .397 }, scale: .8 },
      { decorationId: 'livingSmallTable', instanceId: 'table', offset: { x: -.059, y: .104 }, rotationDegrees: 10, scale: 1.1 },
      { decorationId: 'sofaCreamCloud', instanceId: 'sofa', offset: { x: -.66, y: -.065 }, wallFlipped: true, scale: 1.4 },
      { decorationId: 'livingShelvingA', instanceId: 'shelf', offset: { x: .441, y: -.554 }, scale: 1.5 },
      { decorationId: 'booksPile', instanceId: 'books', offset: { x: .336, y: .244 }, rotationDegrees: 14, scale: .7 },
      { decorationId: 'plantTallGreen', instanceId: 'plant', offset: { x: .807, y: .087 }, rotationDegrees: 21, scale: 1.8 },
    ] };
  const livingRoom = buildNativeRoomWorld(options);
  const diningRoom = { ...livingRoom, home: [1.5, FLOOR_Y, .8], objects: [] };
  const trip = apartmentRoute({ diningRoom, livingRoom }, 'diningRoom', 'livingRoom', diningRoom.home,
    { kind: 'bowlEat', instanceId: 'bowl' }, options);
  assert.ok(trip.through && trip.apartmentEntry);
  const world = { ...livingRoom, home: trip.apartmentEntry };
  const meal = buildRoomActivity({ ...options, nativeWorld: world }, 0, 'bowlEat', 'bowl');
  assert.ok(meal, 'The cat must be able to reach the selected bowl after room handoff');
  const last = prepareNativeStep(meal, { ...meal.steps[0], enteringRoom: true, entryPoint: world.home },
    catScreenPoint(world.home, world), world, FLOOR_Y);
  assert.ok(!last.native.blocked && last.native.distance <= world.catScale * .5);
  assert.equal(meal.steps[1].animation, 'eating');
}
const sealed = { ...home, bedroom: { ...home.bedroom, objects: [...home.bedroom.objects, {
  modelId: 'sofaA', instanceId: 'blocked-door', solid: true, min: [2.4, 0, 2.45], max: [4.1, 1, 3.25],
}] } };
assert.ok(apartmentRoute(sealed, 'kitchen', 'bedroom', home.kitchen.home).blocked);
console.log('Verified all 42 apartment journeys, stable world positions, camera handoffs and a blocked bedroom doorway.');
