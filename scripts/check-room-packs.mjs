import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';
import { readModel } from './3d/build-placement-bounds.mjs';
import { bounds } from './3d/placement-shapes.mjs';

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
const { isWindowFixture } = load('@/utils/apartment-windows');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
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
  if (id === 'suiteNursery') {
    assert.equal(target, 'kidsRoom');
    assert.equal(pack.coinPrice, 175);
    assert.equal(pack.singlesTotal, 289);
    assert.equal(spec.items.length, 14);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    for (const { id: model, furnitureColor } of spec.items) {
      if (model !== 'officeClockAni')
        assert.equal(normalizeFurnitureColor(model, furnitureColor ?? 'sage'), furnitureColor ?? 'sage', model);
      for (const lang of ['en', 'lv', 'ru'])
        assert.ok(load('@/locales/' + lang + '.json').store.decorationName[model], model);
    }
  }
  if (id === 'suiteLilacKids') {
    assert.equal(target, 'kidsRoom');
    assert.equal(pack.coinPrice, 220);
    assert.equal(pack.singlesTotal, 368);
    assert.equal(spec.items.length, 19);
    for (const model of ['windowOakWide', 'curtainLoft'])
      assert.equal(pack.items.find(item => item.itemId === model).count, 2);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    for (const { id: model, furnitureColor } of spec.items) {
      if (!['lampTableMushroom', 'lampFloorArc', 'officeClockAni'].includes(model)) {
        const paint = furnitureColor ?? 'lilac';
        assert.equal(normalizeFurnitureColor(model, paint), paint, model);
      }
      for (const lang of ['en', 'lv', 'ru'])
        assert.ok(load('@/locales/' + lang + '.json').store.decorationName[model], model);
    }
  }
  if (id === 'suitePoppyKids') {
    assert.equal(target, 'kidsRoom');
    assert.equal(pack.coinPrice, 180);
    assert.equal(pack.singlesTotal, 298);
    assert.equal(spec.items.length, 15);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    for (const { id: model } of spec.items) {
      if (model !== 'windowPlain') assert.equal(normalizeFurnitureColor(model, 'sky'), 'sky', model);
      for (const lang of ['en', 'lv', 'ru'])
        assert.ok(load('@/locales/' + lang + '.json').store.decorationName[model], model);
    }
  }
  if (id === 'suiteCitrusKids') {
    assert.equal(target, 'kidsRoom');
    assert.equal(pack.coinPrice, 205);
    assert.equal(pack.singlesTotal, 340);
    assert.equal(spec.items.length, 20);
    for (const model of ['chairShell', 'bedroomCitrusStand'])
      assert.equal(pack.items.find(i => i.itemId === model).count, 2);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    for (const { id: model } of spec.items) {
      if (model !== 'windowPlain') assert.equal(normalizeFurnitureColor(model, 'sky'), 'sky', model);
      for (const lang of ['en', 'lv', 'ru'])
        assert.ok(load('@/locales/' + lang + '.json').store.decorationName[model], model);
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
  if (id === 'suiteModernBath') {
    assert.equal(target, 'bathroom');
    assert.equal(pack.coinPrice, 195);
    assert.equal(pack.singlesTotal, 340);
    assert.equal(pack.items.length, 14);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    const { index } = load('@/constants/furniture-masks.json');
    for (const { id: model } of spec.items) {
      for (const lang of ['en', 'lv', 'ru'])
        assert.ok(load('@/locales/' + lang + '.json').store.decorationName[model], model);
      if (model === 'bathroomWcAni' || model === 'plantB') continue;
      assert.equal(normalizeFurnitureColor(model, 'sage'), 'sage', model);
      assert.ok(Number.isInteger(index[model]), model);
      if (/^(bathroomBathSpa|bathroomShowerSpa|bathroomSpaVanity)$/.test(model))
        assert.ok(Number.isInteger(index['plan:' + model]), model);
    }
  }
  if (id === 'suiteModernKitchen') {
    assert.equal(target, 'kitchen');
    assert.equal(pack.coinPrice, 170);
    assert.equal(pack.singlesTotal, 298);
    assert.equal(pack.items.find(i => i.itemId === 'kitchenBarStoolLoft').count, 2);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    const { index } = load('@/constants/furniture-masks.json');
    for (const { id: model } of spec.items) {
      assert.equal(normalizeFurnitureColor(model, 'rose'), 'rose', model);
      assert.ok(Number.isInteger(index[model]), model);
      if (/^kitchen(BarStool|Loft(Range|Sink|Pantry|Island))/.test(model))
        assert.ok(Number.isInteger(index['plan:' + model]), model);
    }
  }
  if (id === 'suiteGraphiteKitchen') {
    assert.equal(target, 'kitchen');
    assert.equal(pack.coinPrice, 205);
    assert.equal(pack.singlesTotal, 410);
    assert.equal(spec.items.length, 16);
    assert.equal(pack.items.find(i => i.itemId === 'kitchenBarStoolWire').count, 2);
    const { normalizeFurnitureColor } = load('@/utils/furniture-color');
    for (const { id: model } of spec.items) {
      assert.equal(normalizeFurnitureColor(model, 'rose'), 'rose', model);
      for (const lang of ['en', 'lv', 'ru'])
        assert.ok(load('@/locales/' + lang + '.json').store.decorationName[model], model);
    }
  }
  const receipt = { id, request_payload: { kind: 'pack', item_id: id } };
  const bought = applyWalletOrder(start, receipt);
  assert.equal(bought.pet, start.pet, id + ' should not redecorate on receipt');
  assert.equal(applyWalletOrder(bought, receipt), bought);
  const art = spec.wallDecor ?? [];
  assert.equal(pack.coinPrice, load('@/data/store-prices.json').pack[id]);
  assert.equal(pack.items.reduce((sum, item) => sum + (item.count ?? 1), 0), spec.items.length + art.length + 2);
  const initial = reload(bought);
  const { pet, progress } = initial;
  if (art.length || spec.items.some(item => item.inRoom)) {
    // Test the actual apartment walls, including the shortened kitchen wall
    // and the single mounting plane in the living area.
    for (const slot of PLAN_ROOMS) {
      const preview = createPackLayout(id, PACK_FRAME, slot.id);
      const { onlyWall, backWallEnd, leftWindowEnd } = slot;
      const world = buildNativeRoomWorld({ ...PACK_FRAME, onlyWall, backWallEnd, leftWindowEnd,
        petSize: ROOM_CAT_SIZE * PACK_FRAME.sizeScale / ROOM_OBJECT_SCALE,
        decorations: preview.placedDecorations, toys: preview.placedToys, layerOrder: preview.roomLayerOrder });
      for (const o of world.objects) {
        if (o.wallAxis === undefined) continue;
        const context = [id, slot.id, o.modelId].join(' ');
        const feedback = createRoomPlacementResolver(world, [o.instanceId]).feedback(o);
        assert.equal(feedback.boundaries.length, 0, context + ' must fit the wall');
        assert.equal(feedback.blockers.length, 0, context + ' must not overlap');
      }
    }
  }
  if (art.length) {
    // A previous receipt must still furnish the entire room. Preserve any
    // separately owned art, even across a reload and another receipt replay.
    const old = JSON.parse(JSON.stringify(bought));
    delete old.progress.roomPackWallDecorGranted;
    for (const { id: model } of art) {
      assert.equal(progress.decorationQuantities[model], 1, id + ' new delivery');
      delete old.progress.decorationQuantities[model];
      old.progress.decorationsUnlocked = old.progress.decorationsUnlocked.filter(item => item !== model);
    }
    const updated = reload(old);
    const restored = reload(applyWalletOrder(updated, receipt));
    const separate = reload({ ...bought, progress: { ...bought.progress, roomPackWallDecorGranted: undefined } });
    for (const { id: model } of art) {
      assert.equal(restored.progress.decorationQuantities[model], 1, id + ' upgrade');
      assert.ok(restored.progress.decorationsUnlocked.includes(model));
      assert.equal(separate.progress.decorationQuantities[model], 2, id + ' separately owned copy');
    }
    assert.equal(restored.wallet.coins, old.wallet.coins);
    assert.ok(furnishRoom(restored.pet, restored.progress, id, target, PACK_FRAME));
    const glazed = createPackLayout(id, PACK_FRAME, 'kidsRoom');
    assert.ok(glazed.placedDecorations.some(o => isWindowFixture(o.decorationId)), id);
    assert.ok(!glazed.placedDecorations.some(o => art.some(a => a.id === o.decorationId)), id);
  }
  if (id === 'suiteGraphiteKitchen') {
    const additions = ['windowOakWide', 'bathroomLightLedge'];
    for (const model of additions) assert.equal(progress.decorationQuantities[model], 1, 'No duplicate on a new purchase');
    // Simulate the original receipt with a separately owned window already used in a bedroom.
    const old = JSON.parse(JSON.stringify(bought));
    delete old.progress.graphiteKitchenLightingGranted;
    for (const model of additions) delete old.progress.decorationQuantities[model];
    old.progress.decorationsUnlocked = old.progress.decorationsUnlocked.filter(model => !additions.includes(model));
    const both = applyWalletOrder(old, { id: 'living', request_payload: { kind: 'pack', item_id: 'suiteModern' } });
    const bedroom = furnishRoom(both.pet, both.progress, 'suiteModern', 'bedroom', PACK_FRAME);
    const upgraded = reload({ ...both, pet: bedroom });
    assert.equal(upgraded.progress.decorationQuantities.windowOakWide, 2);
    assert.equal(upgraded.progress.decorationQuantities.bathroomLightLedge, 1);
    assert.equal(upgraded.progress.decorationQuantities.kitchenBarStoolWire, 2);
    assert.equal(upgraded.wallet.coins, both.wallet.coins);
    assert.deepEqual([...upgraded.appliedWalletOrderIds], [...both.appliedWalletOrderIds]);
    assert.deepEqual({ ...reload(upgraded).progress.decorationQuantities }, { ...upgraded.progress.decorationQuantities });
    const kitchen = furnishRoom(upgraded.pet, upgraded.progress, id, target, PACK_FRAME);
    assert.ok(kitchen);
    const windowId = room => room.placedDecorations.find(d => d.decorationId === 'windowOakWide').instanceId;
    assert.equal(windowId(switchHomeRoom(kitchen, 'bedroom')), windowId(bedroom));
    assert.equal(houseFurnitureInventory(kitchen, upgraded.progress).get('decoration:windowOakWide').count, 1);
  }
  for (const room of ['kitchen', 'livingRoom', 'diningRoom']) {
    const preview = createPackLayout(id, PACK_FRAME, room);
    const first = furnishRoom(pet, progress, id, room, PACK_FRAME);
    assert.ok(first, id + ' in ' + room);
    const again = furnishRoom(reload({ ...bought, pet: first }).pet, progress, id, room, PACK_FRAME);
    assert.ok(again);
    for (const layout of [preview, first, again]) {
      const pieces = [...layout.placedDecorations, ...layout.placedToys];
      assert.ok(!layout.placedDecorations.some(d => isWindowFixture(d.decorationId)), id + ' in ' + room);
      assert.ok(pieces.every(o => !o.support || pieces.some(parent => parent.instanceId === o.support.parentId)));
      assert.deepEqual(Array.from(layout.placedDecorations, d => d.decorationId), Array.from(preview.placedDecorations, d => d.decorationId));
    }
  }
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
    const expectedItems = [...spec.items, ...art].filter(item => !isWindowFixture(item.id)
      || !['livingRoom', 'kitchen', 'diningRoom'].includes(target) && !(target === 'bathroom' && item.wallFlipped));
    assert.deepEqual(Array.from(items, item => item.decorationId ?? item.toyId).sort(),
      Array.from(expectedItems, item => item.id).sort(), id);
    assert.equal(new Set(items.map(item => item.instanceId)).size, items.length);
    const petSize = ROOM_CAT_SIZE * frame.sizeScale / ROOM_OBJECT_SCALE;
    const world = buildNativeRoomWorld({ ...frame, petSize, decorations: saved.placedDecorations,
      toys: saved.placedToys, layerOrder: saved.roomLayerOrder, homeOffset: saved.roomPetOffset });
    assert.equal(world.objects.length, items.length);
    if (id === 'suiteNursery') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const { PLAN_ROOMS, projectPlanRoom } = load('@/utils/home-floor-plan');
      const floorPlan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.ok(floorPlan.door);
      assert.equal(floorPlan.items.length, 6);
      assert.equal(piece('kidsChangingTable').wallAxis, undefined);
      assert.equal(piece('kidsTeddyShelf').wallAxis, 0);
      assert.equal(piece('lampCloud').wallAxis, 2);
      assert.ok(load('@/utils/native-lamp-light').lampLightConfig(piece('lampCloud'))?.intensity > 0);
      for (const plant of ['plantSmall', 'plantCactusA'])
        assert.equal(piece(plant).supportId, piece('windowOakWide').instanceId);
      assert.ok(load('@/utils/native-ground-support').buildRugSurfaces(world)[0].round);
      const { buildRoomActivity } = load('@/utils/room-activities');
      const { catScreenPoint, prepareNativeStep, hasNativeArrived } = load('@/utils/native-room-world');
      const options = { ...frame, petSize, decorations: saved.placedDecorations, toys: [], ownedToyIds: [],
        nativeWorld: world, homeOffset: saved.roomPetOffset, hungry: false, asleep: false };
      const chair = piece('chairRockingNursery');
      const { min, max } = bounds(readModel(chair.modelId).find(mesh => mesh.name === 'Nursery seat pad').points);
      const depth = (min[2] + max[2]) / 2;
      const landing = [depth * Math.sin(chair.heading), max[1], depth * Math.cos(chair.heading)];
      assert.ok(landing.every((v, i) => Math.abs(chair.seat[i] - chair.position[i] - v * chair.scale) < .0001),
        'The cat lands at the center of the upholstered seat');
      for (const command of ['sofaSit', 'sofaSleep']) {
        const action = buildRoomActivity(options, 0, command, chair.instanceId);
        assert.equal(action.kind, command);
        let position = world.home;
        for (const [i, step] of action.steps.entries()) {
          const prepared = prepareNativeStep(action, step, catScreenPoint(position, world), world, position[1]);
          assert.ok(!prepared.native.blocked, command + ' at ' + frame.width);
          action.steps[i] = prepared;
          position = prepared.native.path.at(-1);
        }
        assert.ok(action.steps.some(step => step.native.rockingChair?.instanceId === chair.instanceId));
        assert.ok(hasNativeArrived(position, world.home));
      }
    }
    if (id === 'suiteLilacKids') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const { PLAN_ROOMS, projectPlanRoom } = load('@/utils/home-floor-plan');
      const plan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.ok(plan.door);
      assert.equal(plan.items.length, 8);
      for (const model of ['computerMeadow', 'kidsPencils', 'lampTableMushroom'])
        assert.equal(piece(model).supportId, piece('deskStudio').instanceId);
      for (const model of ['windowOakWide', 'curtainLoft']) {
        const axes = world.objects.filter(item => item.modelId === model).map(item => item.wallAxis);
        assert.deepEqual([...axes].sort(), [0, 2], model + ' on both walls');
      }
      assert.ok(piece('computerMeadow').poweredOn);
      for (const chair of ['chairClassicA', 'chairPebble'])
        assert.ok(findFurniturePerch(world.home, piece(chair), world), chair + ' at ' + frame.width);
    }
    if (id === 'suitePoppyKids') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const { PLAN_ROOMS, projectPlanRoom } = load('@/utils/home-floor-plan');
      const plan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.ok(plan.door);
      assert.equal(plan.items.length, 7);
      assert.equal(piece('kidsSketchbook').supportId, piece('tablePoppy').instanceId);
      for (const model of ['computerStudio', 'plantPotted'])
        assert.equal(piece(model).supportId, piece('deskStudio').instanceId);
      assert.ok(piece('computerStudio').poweredOn);
      assert.ok(piece('kidsAccentPanel').min[0] > piece('windowPlain').max[0]);
      assert.ok(piece('kidsLibrary').min[1] > piece('sofaPoppy').max[1]);
      for (const chair of ['chairShell', 'chairOfficeMain'])
        assert.ok(findFurniturePerch(world.home, piece(chair), world), chair + ' at ' + frame.width);
    }
    if (id === 'suiteCitrusKids') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const { PLAN_ROOMS, projectPlanRoom } = load('@/utils/home-floor-plan');
      const plan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.ok(plan.door);
      assert.equal(plan.items.length, 10);
      const screen = piece('computerDual');
      assert.equal(screen.supportId, piece('deskCitrus').instanceId);
      assert.ok(screen.poweredOn && screen.max[1] < piece('kidsBookCubby').min[1]);
      assert.equal(piece('booksBookGreen').supportId, piece('bedroomBedCitrus').instanceId);
      const { lampLightConfig } = load('@/utils/native-lamp-light');
      const stands = world.objects.filter(o => o.modelId === 'bedroomCitrusStand').sort((a,b) => a.position[0] - b.position[0]);
      for (const [index, model] of ['lampTableCube', 'lampTableReading'].entries()) {
        assert.equal(piece(model).supportId, stands[index].instanceId);
        assert.ok(lampLightConfig(piece(model))?.intensity > 0);
      }
      assert.ok(findFurniturePerch(world.home, piece('chairSwivel'), world), 'Reachable swivel chair');
      assert.ok(items.every(item => Math.max(Math.abs(item.offset.x), Math.abs(item.offset.y)) <= 1));
    }
    if (id === 'suiteModernBath') {
      const { projectPlanRoom, PLAN_ROOMS } = load('@/utils/home-floor-plan');
      const { buildRoomActivity } = load('@/utils/room-activities');
      const { catScreenPoint, prepareNativeStep, hasNativeArrived } = load('@/utils/native-room-world');
      const plan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.equal(plan.items.length, 6);
      assert.ok(plan.door);
      for (const model of ['bathroomLightLedge', 'bathroomMirrorSpa'])
        assert.ok(world.objects.find(o => o.modelId === model).poweredOn);
      const options = { ...frame, petSize, decorations: saved.placedDecorations, toys: [], ownedToyIds: [],
        nativeWorld: world, homeOffset: saved.roomPetOffset, hungry: false, asleep: false };
      for (const [model, command] of [['bathroomShowerSpa','showerWash'], ['bathroomBathSpa','bathWash'], ['bathroomWcAni','toiletUse']]) {
        const fixture = world.objects.find(o => o.modelId === model);
        const action = buildRoomActivity(options, 0, command, fixture.instanceId);
        let position = world.home;
        for (const [i, step] of action.steps.entries()) {
          const prepared = prepareNativeStep(action, step, catScreenPoint(position, world), world, position[1]);
          assert.ok(!prepared.native.blocked, model + ' ' + frame.width);
          if (step.bathroomPhase === 'enter') {
            const [x,,z] = position;
            if (command === 'showerWash') {
              assert.ok(x > fixture.max[0] && z < fixture.position[2], 'Enter the shower through the open half');
            } else if (command === 'bathWash') {
              assert.ok(Math.abs(x - fixture.position[0]) < .4 * fixture.scale, 'Avoid the bath caddy and tap');
            }
            assert.ok(hasNativeArrived(prepared.native.path.at(-1), fixture.bathroom.contact));
          }
          action.steps[i] = prepared;
          position = prepared.native.path.at(-1);
        }
        assert.ok(hasNativeArrived(position, world.home));
      }
    }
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
    if (id === 'suiteModernKitchen') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const { projectPlanRoom, PLAN_ROOMS } = load('@/utils/home-floor-plan');
      const plan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.equal(plan.items.length, 6, 'The plan includes three units, the island and two stools');
      assert.ok(plan.social && !plan.door, 'The kitchen opens onto the living space');
      const sink = piece('kitchenLoftSink'), island = piece('kitchenLoftIsland');
      const cooker = piece('kitchenLoftRange'), pantry = piece('kitchenLoftPantry');
      for (const cabinet of [cooker, pantry]) {
        assert.ok(Math.abs(cabinet.min[0] - sink.min[0]) < .001, 'Straight cabinet backs');
        assert.ok(Math.abs(cabinet.max[1] - sink.max[1]) < .001, 'Level cabinets');
      }
      assert.ok(Math.abs(cooker.min[2] - sink.max[2]) < .005, 'Range fits against sink');
      assert.ok(Math.abs(sink.min[2] - pantry.max[2]) < .005, 'Sink fits against pantry');
      assert.ok(island.min[0] - cooker.max[0] > 2 * world.radius, 'Clear kitchen aisle');
      for (const model of ['kitchenLoftJar','kitchenLoftUtensils'])
        assert.equal(piece(model).supportId, island.instanceId);
      const pendant = piece('lampPendantLoft');
      assert.equal(pendant.poweredOn, true);
      assert.equal(pendant.solid, false);
      assert.ok(Math.abs(pendant.max[1] - load('@/constants/room-geometry').WALL_PLACEMENT_TOP) < .001);
      assert.ok(pendant.min[1] > piece('kitchenLoftUtensils').max[1]);
      for (const stool of world.objects.filter(o => o.modelId === 'kitchenBarStoolLoft')) {
        assert.ok(stool.max[1] < island.max[1] - .15);
        assert.ok(findFurniturePerch(world.home, stool, world), 'Reachable kitchen stool at ' + frame.width);
      }
    }
    if (id === 'suiteGraphiteKitchen') {
      const piece = model => world.objects.find(item => item.modelId === model);
      const { projectPlanRoom, PLAN_ROOMS } = load('@/utils/home-floor-plan');
      const plan = projectPlanRoom(PLAN_ROOMS.find(slot => slot.id === target), world, 32, true);
      assert.equal(plan.items.length, 7);
      assert.ok(plan.social && !plan.door);
      const counter = piece('kitchenGraphiteCounter'), sink = piece('kitchenGraphiteSink');
      const oven = piece('kitchenGraphiteOven'), pantry = piece('kitchenGraphitePantry');
      const island = piece('kitchenGraphiteIsland'), hood = piece('kitchenGraphiteHood');
      const ledge = piece('bathroomLightLedge');
      const { lampLightConfig } = load('@/utils/native-lamp-light');
      assert.ok(!world.objects.some(o => isWindowFixture(o.modelId)), 'Kitchen glass is on the cutaway');
      assert.ok(ledge.min[1] > piece('kitchenEspresso').max[1] && lampLightConfig(ledge)?.intensity > 0,
        'Coffee station has independent lighting at night');
      assert.ok(Math.abs(oven.min[2] - sink.max[2]) < .005, 'Sink meets oven');
      assert.ok(Math.abs(sink.min[2] - (counter.position[2] + .565 * counter.scale)) < .005, 'Corner fits');
      assert.ok(Math.abs(pantry.min[0] - counter.max[0]) < .005, 'Pantry meets counter');
      assert.ok(island.min[0] - oven.max[0] > 2 * world.radius, 'Clear side aisle');
      assert.ok(island.min[2] - counter.max[2] > 2 * world.radius, 'Clear rear aisle');
      for (const model of ['kitchenThermos', 'kitchenLoftUtensils', 'kitchenEspresso', 'kitchenCupTray'])
        assert.equal(piece(model).supportId, counter.instanceId);
      assert.equal(piece('kitchenCanisters').supportId, island.instanceId);
      assert.ok(hood.poweredOn && !hood.solid && hood.min[1] > island.max[1]);
      for (const axis of [0,2]) assert.ok(Math.abs(hood.position[axis] - island.position[axis]) < .02);
      const { NATIVE_MODEL_CATALOG, catScreenPoint, prepareNativeStep } = load('@/utils/native-room-world');
      const wings = NATIVE_MODEL_CATALOG[island.modelId].supportSurfaces;
      assert.equal(wings.length, 2);
      assert.ok(wings.every(top => top.min[0] > .47 || top.max[0] < -.47), 'No items over the induction hob');
      const { buildRoomActivity } = load('@/utils/room-activities');
      const options = { ...frame, petSize, decorations: saved.placedDecorations, toys: [], ownedToyIds: [],
        nativeWorld: world, homeOffset: saved.roomPetOffset, hungry: false, asleep: false };
      const activity = buildRoomActivity(options, 0, 'islandSit', island.instanceId);
      const approach = prepareNativeStep(activity, activity.steps[0], catScreenPoint(world.home, world), world, world.home[1]);
      assert.equal(approach.native.blocked, false);
      const start = approach.native.path.at(-1);
      const jump = prepareNativeStep({ ...activity, steps: [approach,...activity.steps.slice(1)] },
        activity.steps[1], catScreenPoint(start, world), world, start[1]);
      assert.ok(jump.native.jump && !jump.native.blocked);
      const landing = jump.native.path.at(-1);
      assert.ok(landing[2] > island.position[2] + .47 * island.scale, 'Cat uses the clear end away from hob and tins');
      for (const stool of world.objects.filter(o => o.modelId === 'kitchenBarStoolWire'))
        assert.ok(findFurniturePerch(world.home, stool, world), 'Reachable copper stool at ' + frame.width);
    }
    const shown = buildNativeRoomWorld({ ...frame, petSize, decorations: preview.placedDecorations,
      toys: preview.placedToys, layerOrder: preview.roomLayerOrder, homeOffset: preview.roomPetOffset });
    const poses = scene => Array.from(scene.objects, o =>
      [o.modelId, o.position, o.heading, o.scale, o.furnitureColor, o.poweredOn, !!o.supportId]);
    assert.deepEqual(poses(world), poses(shown), id + ' saved room matches preview');
    assert.deepEqual(Array.from(saved.placedDecorations, d => d.furnitureColor),
      Array.from(expectedItems.filter(item => !item.toy), item => item.furnitureColor), id + ' finishes persist');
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
