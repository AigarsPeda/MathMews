import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { ROOM_PACK_IDS, getStorePack } = load('@/constants/store-packs');
const { houseFurnitureInventory } = load('@/utils/room-edit');
const { PACK_FRAME, createPackLayout, furnishRoom, suggestedRoom } = load('@/utils/room-pack');
const { roomSurfaces } = load('@/utils/room-finishes');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const { buildNativeRoomWorld, findFurniturePerch } = load('@/utils/native-room-world');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { createDefaultGameSave, parseGameSaveFromValue } = load('@/utils/game-storage');
const { applyWalletOrder } = load('@/services/wallet/orders');
const { switchHomeRoom } = load('@/utils/home-rooms');
const layouts = load('@/data/room-packs.json');
const frames = [
  PACK_FRAME, { width: 288, height: 318, sizeScale: 1.05 },
  { width: 398, height: 427, sizeScale: 1.21 }, { width: 716, height: 695, sizeScale: 1.77 },
];
const reload = save => parseGameSaveFromValue(save).save;
assert.deepEqual(Object.keys(layouts), [...ROOM_PACK_IDS]);
for (const id of ROOM_PACK_IDS) {
  const spec = layouts[id], pack = getStorePack(id), target = suggestedRoom(id);
  assert.ok(fs.existsSync('assets/3d/packs/' + id + '.webp'));
  assert.equal(target, spec.target);
  for (const lang of ['en', 'lv', 'ru']) assert.ok(load('@/locales/' + lang + '.json').store.packName[id]);
  const start = createDefaultGameSave();
  assert.equal(furnishRoom(start.pet, start.progress, id, target, PACK_FRAME), null);
  if (id === 'suiteModern') {
    assert.equal(pack.coinPrice, 240);
    assert.equal(pack.singlesTotal, 396);
    assert.equal(pack.items.find(i => i.itemId === 'sofaLoft').count, 2);
    assert.equal(spec.items.length, 22);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    const { index } = load('@/constants/furniture-masks.json');
    for (const model of ['sofaLoft', 'livingDuo', 'livingPouf', 'chairSling', 'livingLowTable']) {
      assert.ok(spec.items.some(item => item.id === model));
      assert.equal(normalizeFurnitureColor(model, 'rose'), 'rose');
      assert.ok(Number.isInteger(index[model]) && Number.isInteger(index['plan:' + model]));
    }
  }
  if (id === 'suiteModernBedroom') {
    assert.equal(target, 'bedroom');
    assert.equal(pack.coinPrice, 130);
    assert.equal(pack.singlesTotal, 219);
    for (const key of ['bedroomLoftStand', 'booksBookGreen'])
      assert.equal(pack.items.find(i => i.itemId === key).count, 2);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    const { index } = load('@/constants/furniture-masks.json');
    for (const model of ['bedroomBedLoft', 'bedroomLoftPanel', 'bedroomLoftStand', 'bedroomOakStool',
      'chairCove', 'plantOlive', 'lampTableReading', 'curtainLoft']) {
      assert.ok(spec.items.some(item => item.id === model));
      assert.equal(normalizeFurnitureColor(model, 'rose'), 'rose');
      assert.ok(Number.isInteger(index[model]), model);
      if (!['curtainLoft', 'bedroomLoftPanel', 'lampTableReading'].includes(model))
        assert.ok(Number.isInteger(index['plan:' + model]), model);
    }
  }
  const receipt = { id, request_payload: { kind: 'pack', item_id: id } };
  const bought = applyWalletOrder(start, receipt);
  assert.equal(bought.pet, start.pet, id + ' should not redecorate on receipt');
  assert.equal(applyWalletOrder(bought, receipt), bought);
  assert.equal(pack.items.reduce((sum, item) => sum + (item.count ?? 1), 0), spec.items.length + 2);
  const initial = reload(bought);
  const { pet, progress } = initial;
  for (const frame of frames) {
    const preview = createPackLayout(id, frame);
    const before = JSON.stringify(initial);
    const next = furnishRoom(pet, progress, id, target, frame);
    assert.ok(next, id);
    const saved = reload({ ...bought, pet: next }).pet;
    assert.equal(JSON.stringify(initial), before, 'Furnishing must preserve the input room and inventory');
    if (id === 'suiteModern') {
      const inventory = houseFurnitureInventory(saved, progress);
      for (const key of ['bed:brown', 'toy:orangeBall', 'decoration:bowlBlue'])
        assert.equal(inventory.get(key)?.count, 1, key + ' should go to storage');
      assert.equal(inventory.get('decoration:sofaLoft').rooms.get(target), 2);
    }
    const finishes = roomSurfaces(saved);
    assert.equal(finishes.wall, preview.wallId);
    assert.equal(finishes.floor, preview.floorId);
    assert.equal(finishes.wall, spec.wall.replace('wall', 'room'));
    assert.equal(finishes.floor, spec.floor.replace('floor', 'room'));
    const items = [...saved.placedDecorations, ...saved.placedToys];
    assert.deepEqual(Array.from(items, item => item.decorationId ?? item.toyId).sort(),
      Array.from(spec.items, item => item.id).sort(), id);
    assert.equal(new Set(items.map(item => item.instanceId)).size, items.length);
    const petSize = ROOM_CAT_SIZE * frame.sizeScale / ROOM_OBJECT_SCALE;
    const world = buildNativeRoomWorld({ ...frame, petSize, decorations: saved.placedDecorations,
      toys: saved.placedToys, layerOrder: saved.roomLayerOrder, homeOffset: saved.roomPetOffset });
    assert.equal(world.objects.length, items.length);
    if (id === 'suiteModernBedroom') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const stands = world.objects.filter(o => o.modelId === 'bedroomLoftStand').sort((a,b) => a.position[0] - b.position[0]);
      const lamp = piece('lampTableReading');
      assert.equal(lamp.poweredOn, true);
      assert.equal(lamp.supportId, stands[1].instanceId);
      assert.equal(piece('booksBookGreen').supportId, stands[0].instanceId);
      assert.ok(stands[0].position[0] < piece('bedroomBedLoft').min[0]);
      assert.ok(stands[1].position[0] > piece('bedroomBedLoft').max[0]);
      for (const model of ['chairCove', 'bedroomOakStool'])
        assert.ok(findFurniturePerch(world.home, piece(model), world), model + ' is reachable at ' + frame.width);
      const { curtainWindowCoverage } = load('@/utils/native-curtains');
      assert.ok(curtainWindowCoverage(piece('windowPlain'), piece('curtainLoft')) > .9);
    }
    const shown = buildNativeRoomWorld({ ...frame, petSize, decorations: preview.placedDecorations,
      toys: preview.placedToys, layerOrder: preview.roomLayerOrder, homeOffset: preview.roomPetOffset });
    const poses = scene => Array.from(scene.objects, o =>
      [o.modelId, o.position, o.heading, o.scale, o.furnitureColor, o.poweredOn, !!o.supportId]);
    assert.deepEqual(poses(world), poses(shown), id + ' saved room matches preview');
    assert.deepEqual(Array.from(saved.placedDecorations, d => d.furnitureColor),
      Array.from(spec.items.filter(item => !item.toy), item => item.furnitureColor), id + ' finishes persist');
    for (const object of world.objects) {
      const expected = items.find(item => item.instanceId === object.instanceId);
      const context = [id, frame.width, object.modelId].join(' ');
      if (expected.support) assert.equal(object.supportId, expected.support.parentId, context);
      const feedback = createRoomPlacementResolver(world, [object.instanceId]).feedback(object);
      assert.equal(feedback.boundaries.length, 0, context + ' must fit within walls');
      assert.equal(feedback.blockers.length, 0, context + ' overlaps another item');
    }
    const other = target === 'livingRoom' ? 'bedroom' : 'livingRoom';
    const away = switchHomeRoom(saved, other);
    const previous = JSON.stringify(away);
    assert.equal(furnishRoom(away, progress, id, other, frame), null, 'Do not borrow pieces from another room');
    assert.equal(JSON.stringify(away), previous);
    const reapplied = furnishRoom(away, progress, id, target, frame);
    assert.ok(reapplied);
    assert.equal(switchHomeRoom(reapplied, other).placedDecorations.length, away.placedDecorations.length);
  }
  console.log('Verified purchase, placement, reload and reapplication of', id);
}
