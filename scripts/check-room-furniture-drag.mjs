import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { buildNativeRoomWorld, FLOOR_Y, NATIVE_MODEL_CATALOG, ROOM_SPAN } = load('@/utils/native-room-world');
const { createRoomPlacementResolver, roomItemAnchor } = load('@/utils/room-item-placement');
const { createRoomFurnitureDrag } = load('@/utils/room-furniture-drag');
const { createRoomDragPlacement } = load('@/utils/room-drag-placement');
const { roomSlideTargets, stepRoomSlides } = load('@/utils/room-drag-slides');
const { transformRoomObject, roomSupport } = load('@/utils/room-support');
const { applyRoomObjectEdits } = load('@/utils/room-edit');
const { apartmentPreview, nativeRoomPreview } = load('@/utils/native-room-preview');
const { roomDragPreview } = load('@/utils/room-drag-motion');
const { normalizePlacedDecorations } = load('@/utils/room-placement');
const options = { width: 390, height: 420, sizeScale: 1.15, petSize: 48, toys: [] };
const at = (item, x, z) => transformRoomObject(item, [x, item.position[1], z]);
const close = (x, y) => assert.ok(Math.abs(x - y) < .0001, x + ' != ' + y);
const root = (id, modelId, x, z, turn = 0) => {
  const item = buildNativeRoomWorld({ ...options, decorations: [
    { instanceId: id, decorationId: modelId, offset: { x: 0, y: 0 }, rotationDegrees: turn * 90 },
  ] }).objects[0];
  return transformRoomObject(item, [x, FLOOR_Y, z], turn * Math.PI / 2, .6);
};
const world = { ...buildNativeRoomWorld({ ...options, decorations: [] }), objects: [] };
const table = root('table', 'kitchenDiningTable', .45, .56);
const left = root('left', 'kitchenChairMint', -.42, .56, 1);
const right = root('right', 'kitchenChairMint', 1.32, .56, 3);
const lamp = root('lamp', 'lampTableMushroom', .45, .56);
const top = NATIVE_MODEL_CATALOG[table.modelId].supportSurfaces[0];
// Leave space for the fruit bowl built into the middle of the dining table.
const onTable = { ...transformRoomObject(lamp, [.15, FLOOR_Y + top.max[1] * table.scale + .002
  - NATIVE_MODEL_CATALOG[lamp.modelId].min[1] * .26, .56], 0, .26), supportId: table.instanceId };
world.objects = [table, left, right, onTable];
const original = JSON.stringify(world.objects);

function capture(moving, room = world) {
  const placement = createRoomPlacementResolver(room, [moving.instanceId]);
  const arrange = createRoomFurnitureDrag(room, moving);
  const resolve = createRoomDragPlacement(moving, room.objects, room.width, 1, []);
  return (x, z) => {
    const { object, unsupportedSurfaceId } = resolve(roomItemAnchor(at(moving, x, z), room.width));
    const details = { ...placement.feedback(object), unsupportedSurfaceId };
    return arrange(object, details);
  };
}
const drag = capture(right);
const over = drag(table.position[0], table.position[2]);
assert.deepEqual(Array.from(over.displaced, o => o.instanceId), ['table', 'lamp']);
const [movedTable, movedLamp] = over.displaced;
assert.notEqual(movedTable.position[2], table.position[2]);
close(movedLamp.position[2] - onTable.position[2], movedTable.position[2] - table.position[2]);
assert.equal(movedLamp.supportId, table.instanceId);
const targets = roomSlideTargets(world.objects, over.displaced);
const held = over.objects[0];
const base = { session: 8, x: 0, y: 0, width: world.width, object: held, shifts: targets };
const live = roomDragPreview(base, { session: 8, active: true, x: 4, y: 0, moved: true });
assert.ok(live.position[0] !== held.position[0]);
assert.equal(live.editingChildren?.length ?? 0, 0, 'Pointer motion cannot carry temporary neighbors');
const start = stepRoomSlides([], targets, live, .04, false);
const panel = apartmentPreview(start.preview, { offset: [5, 0, -5], prefix: 'kitchen:' });
const mid = nativeRoomPreview(panel, 'kitchen:table');
const light = nativeRoomPreview(panel, 'kitchen:lamp');
assert.ok(mid.position[2] > movedTable.position[2] - 5 && mid.position[2] < table.position[2] - 5);
close(light.position[2], mid.position[2]);
assert.equal(nativeRoomPreview(panel, 'kitchen:left'), undefined);
let shift = start;
const contacts = [];
for (let frame = 0; frame <= 60; frame++) {
  const plan = drag(.45 - .87 * frame / 60, .56);
  assert.ok(plan, 'No blocked frame when crossing the seam');
  const id = plan.displaced[0].instanceId;
  if (contacts.at(-1) !== id) contacts.push(id);
  assert.ok(!plan.displaced.some(item => item.instanceId === (id === 'table' ? 'left' : 'table')));
  shift = stepRoomSlides(shift.active, roomSlideTargets(world.objects, plan.displaced), plan.objects[0], .04, false);
}
assert.deepEqual(contacts, ['table', 'left']);
const end = drag(-.42, .56);
assert.equal(end.displaced.length, 1);
assert.equal(end.displaced[0].instanceId, 'left');
assert.equal(drag(-1.1, .56), undefined);
assert.equal(JSON.stringify(world.objects), original, 'The saved arrangement is immutable during drag');
for (const reduced of [true, false]) {
  let next = shift;
  for (let frame = 0; frame < 20; frame++) next = stepRoomSlides(next.active, undefined, undefined, 1/30, reduced);
  assert.equal(next.active.length, 0);
  assert.equal(next.preview, undefined);
}
const accepted = { ...held, editingChildren: over.displaced };
const settled = stepRoomSlides(start.active, undefined, accepted, .016, false);
assert.equal(settled.preview, accepted);
assert.equal(settled.active.length, 0, 'A saved neighbor must not animate back through the chair');
assert.equal(createRoomFurnitureDrag(world, onTable), undefined);
assert.equal(createRoomFurnitureDrag(world, { ...table, wallAxis: 2 }), undefined);

// Exercise the real save representation, including local coordinates on a support.
const saveOffset = item => {
  const p = roomItemAnchor(item, options.width);
  const size = item.scale * options.width * NATIVE_MODEL_CATALOG[item.modelId].renderScale / ROOM_SPAN;
  return { x: 2 * p.x / (options.width - size), y: 2 * p.y / (options.height - size) };
};
const placedDecorations = world.objects.map(item => ({
  instanceId: item.instanceId, decorationId: item.modelId, rotationDegrees: item.heading * 180 / Math.PI,
  scale: item === table ? 1.2 : item === onTable ? .5 : 1.1, offset: saveOffset(item),
  support: item === onTable ? roomSupport(onTable, table) : undefined,
}));
const rebuild = pet => buildNativeRoomWorld({ ...options, decorations: normalizePlacedDecorations(pet.placedDecorations) });
const before = rebuild({ placedDecorations });
const find = (room, id) => room.objects.find(o => o.instanceId === id);
const originalRight = find(before, 'right'), originalTable = find(before, 'table');
const savedPlan = capture(originalRight, before)(originalTable.position[0], originalTable.position[2]);
assert.ok(savedPlan);
const changes = [...savedPlan.objects, ...savedPlan.displaced];
const edits = changes.map(item => ({ instanceId: item.instanceId, offset: saveOffset(item),
  support: item.supportId ? roomSupport(item, changes.find(o => o.instanceId === item.supportId)) : undefined }));
const saved = applyRoomObjectEdits({ placedDecorations }, edits);
const after = rebuild(JSON.parse(JSON.stringify(saved)));
assert.equal(saved.placedDecorations[1], placedDecorations[1]);
assert.equal(find(after, 'lamp').supportId, 'table');
for (const item of changes) {
  const restored = find(after, item.instanceId);
  close(restored.position[0], item.position[0]);
  close(restored.position[2], item.position[2]);
}

const units = ['CounterSage', 'SinkSage', 'InductionWhite', 'FridgeSage'].map((suffix, index) =>
  root('unit-' + index, 'kitchenModern' + suffix, [-1.1, .004, 1.108, 2.032][index], -1.96));
const kitchen = { ...world, objects: units };
const fridge = capture(units[3], kitchen);
const swap = fridge(-1.1, -1.96);
const inserted = fridge(-.548, -1.96);
for (const plan of [swap, inserted]) {
  const all = [...plan.objects, ...plan.displaced];
  const arranged = units.map(unit => all.find(item => item.instanceId === unit.instanceId) ?? unit);
  const resolver = createRoomPlacementResolver({ ...world, objects: arranged });
  assert.ok(arranged.every(item => resolver.canPlace(item)));
}
assert.equal(swap.displaced.some(item => item.instanceId === 'unit-0'), true);
assert.ok(inserted.objects[0].position[0] > -1.1 && inserted.objects[0].position[0] < .004);
assert.equal(JSON.stringify(world.objects), original);
console.log('Verified native chair handoff, tabletop contents, cancellation, release, shared apartment poses and kitchen reflow.');
