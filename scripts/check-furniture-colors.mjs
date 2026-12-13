import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { FURNITURE_COLORS, furnitureSurfaces, paintDecoration, normalizeFurnitureColor } = load('@/utils/furniture-color');
const { furnitureStoreRows, bedStoreRows, modelCopies, modelStock, packModelRows } = load('@/utils/furniture-models');
const { createRoomPlacementDraft, houseFurnitureInventory, applyRoomObjectEdits } = load('@/utils/room-edit');
const { createDefaultGameSave, parseGameSaveFromValue } = load('@/utils/game-storage');
const { switchHomeRoom } = load('@/utils/home-rooms');
const { buildNativeRoomWorld } = load('@/utils/native-room-world');
const { PLAN_ROOMS, projectPlanRoom } = load('@/utils/home-floor-plan');
const { DECORATION_IDS_BY_STORE_TAB } = load('@/utils/decoration-store-sections');

const save = createDefaultGameSave();
const id = 'sofaBlueClassic', second = 'second-sofa';
const original = { instanceId:'old-sofa', decorationId:id, offset:{ x:.1, y:.2 }, scale:1.2 };
save.pet.placedDecorations = [original, { ...original, instanceId:second }];
save.progress.decorationsUnlocked.push(id);
save.progress.decorationQuantities[id] = 2;
const first = paintDecoration(original, 'rose');
assert.equal(original.furnitureColor, undefined);
assert.equal(paintDecoration(first).furnitureColor, undefined);
assert.equal(paintDecoration(first, 'toString'), first);
assert.equal(normalizeFurnitureColor('missing', 'rose'), undefined);
assert.equal(normalizeFurnitureColor(id, '__proto__'), undefined);
save.pet.placedDecorations[0] = first;
save.pet.bedColor = 'oak';
save.pet = applyRoomObjectEdits(save.pet, [{ instanceId:second, offset:{ x:-.35, y:.4 }, rotationDegrees:32 }]);
const reload = value => parseGameSaveFromValue(JSON.parse(JSON.stringify(value))).save;
const other = switchHomeRoom(save.pet, 'kitchen');
assert.equal(other.bedColor, undefined);
const back = switchHomeRoom(reload({ ...save, pet:other }).pet, 'livingRoom');
assert.equal(back.bedColor,'oak');
assert.equal(back.placedDecorations.find(item => item.instanceId === second).furnitureColor, undefined);
const painted = back.placedDecorations.find(item => item.instanceId === first.instanceId);
assert.equal(painted.furnitureColor, 'rose');
assert.equal(painted.scale, first.scale);
assert.equal(painted.offset.x, first.offset.x);
const world = buildNativeRoomWorld({ width:350, height:350, petSize:70, sizeScale:1, toys:[],
  bedId:back.bedId, bedColor:back.bedColor, decorations:back.placedDecorations });
assert.equal(world.objects.find(item => item.instanceId === 'bed').furnitureColor,'oak');
assert.equal(world.objects.find(item => item.instanceId === second).furnitureColor,undefined);
const plan = projectPlanRoom(PLAN_ROOMS[2],world,25,false);
assert.equal(plan.items.find(item => item.id === first.instanceId).color, 'rose');
const bed = createRoomPlacementDraft({ kind:'bed', id:'brown', furnitureColor:'navy' }, back);
assert.equal(applyRoomObjectEdits(back, [], [], bed).bedColor, 'navy');
assert.equal(applyRoomObjectEdits(back, [], ['bed']).bedColor, undefined);
assert.equal(back.bedColor,'oak');

const white = 'kitchenModernCounterWhite', navy = 'kitchenModernCounterNavy';
const owned = { ...save.progress, decorationsUnlocked:[white,navy], decorationQuantities:{[white]:2,[navy]:1} };
const placed = { homeRoomId:'kitchen', placedDecorations:[{ decorationId:navy }],
  homeRooms:{ livingRoom:{ placedDecorations:[{ decorationId:white }] } } };
const inventory = houseFurnitureInventory(placed, owned);
const stock = modelStock(navy,inventory);
assert.equal(stock.count,1);
assert.equal(stock.rooms.get('kitchen'),1);
assert.equal(stock.rooms.get('livingRoom'),1);
assert.equal(stock.spare,white);
const draft = createRoomPlacementDraft({ kind:'decoration', id:stock.spare, furnitureColor:'sky' });
const room = applyRoomObjectEdits(back, [], [], draft);
assert.equal(room.placedDecorations.at(-1).decorationId,white);
assert.equal(room.placedDecorations.at(-1).furnitureColor,'sky');
assert.equal(back.placedDecorations.length,2);
assert.equal(furnitureStoreRows([white,navy],inventory,true).length,1);
assert.equal(furnitureStoreRows(['bathroomBathAni','bathroomBathOvalWhite'],new Map(),false).length,2,
  'The compact rectangular bathtub has its own shape');
assert.equal(furnitureStoreRows([white,navy],new Map(),true).length,0);
assert.deepEqual([...bedStoreRows(['blue','pink'],'pink',true)],['pink']);
const receipt = [{kind:'decoration',itemId:navy,count:2},{kind:'decoration',itemId:white}];
assert.equal(packModelRows(receipt)[0].count,3);
assert.equal(receipt[0].count,2);

// Original packs billed each orientation. The item list, storage and shop
// should agree on how many physical copies are available after a reload.
const { storedModelRows } = load('@/utils/furniture-models');
const { storedRoomItems } = load('@/utils/room-edit');
const { getStorePack } = load('@/constants/store-packs');
const { applyWalletOrder } = load('@/services/wallet/orders');
const { getPlacedDecorationSpriteId } = load('@/constants/decoration-variants');
for (const [pack, tab, id, quantity] of [
  ['livingRoom', 'sofas', 'sofaA', 2],
  ['office', 'desks', 'deskWoodA', 3],
  ['gameCorner', 'computers', 'computerBendedScreen', 12],
  ['gameCorner', 'computers', 'computerNewKeyboard', 2],
]) {
  const same = other => modelCopies(other)[0] === id;
  const items = getStorePack(pack).items;
  assert.equal(packModelRows(items).find(item => same(item.itemId)).count, quantity);
  const delivered = applyWalletOrder(createDefaultGameSave(), { id: pack, request_payload: { kind: 'pack', item_id: pack } });
  for (const snapshot of [delivered, reload(reload(delivered))]) {
    const stock = houseFurnitureInventory(snapshot.pet, snapshot.progress);
    assert.equal(modelStock(id, stock).count, quantity);
    const storage = storedModelRows(storedRoomItems(snapshot.pet, snapshot.progress));
    assert.deepEqual([...storage].filter(row => same(row.target.id)).map(row => row.count), [quantity]);
    for (const ownedOnly of [false, true]) {
      const cards = furnitureStoreRows(DECORATION_IDS_BY_STORE_TAB[tab], stock, ownedOnly);
      assert.deepEqual([...cards].filter(same), [id]);
    }
  }
}
const legacy = createDefaultGameSave();
legacy.progress.decorationsUnlocked.push('sofaA', 'sofaB');
Object.assign(legacy.progress.decorationQuantities, { sofaA: 1, sofaB: 2 });
legacy.pet.placedDecorations = [{ ...original, decorationId: 'sofaB', furnitureColor: 'sky' }];
const restored = reload(reload(legacy));
const oldSofa = restored.pet.placedDecorations[0];
assert.equal(getPlacedDecorationSpriteId(oldSofa), 'sofaB');
assert.equal(oldSofa.furnitureColor, 'sky');
assert.equal(modelStock('sofaA', houseFurnitureInventory(restored.pet, restored.progress)).count, 2);
for (const monitor of ['computerNewImacA', 'computerBendedScreen', 'computerRotationScreenB', 'computerVerticalScreen']) {
  assert.deepEqual([...furnitureSurfaces(monitor)].flatMap(group => [...group.slots]), ['Monitor']);
}

// Older pots have their own sizes, prices and receipts. Show one shop card
// and place the actual stored item so its existing size and leaf rig survive.
const plants = ['plantSmall','plantA','plantB','plantE','plantPotted'];
const cacti = ['plantCactusA','plantCactusB'];
const plantRows = furnitureStoreRows(DECORATION_IDS_BY_STORE_TAB.plants, new Map(), false);
for (const family of [plants, cacti]) {
  assert.deepEqual([...plantRows].filter(key => family.includes(key)), [family[0]]);
  for (const key of family) {
    const slots = furnitureSurfaces(key).flatMap(group => group.slots);
    assert.ok(slots.length && slots.every(node => ['Ceramic planter','Pot rim'].includes(node)), key);
  }
}
const oldPots = houseFurnitureInventory({
  homeRoomId:'kitchen', placedDecorations:[{ decorationId:'plantB' }],
}, { ...save.progress, decorationsUnlocked:['plantPotted','plantB'], decorationQuantities:{plantPotted:2,plantB:1} });
const pots = modelStock('plantSmall', oldPots);
assert.equal(pots.rooms.get('kitchen'), 1);
assert.equal(pots.spare, 'plantPotted');
assert.equal(pots.count, 2);
assert.equal(furnitureStoreRows(DECORATION_IDS_BY_STORE_TAB.plants, oldPots, true).length, 1);
const plantItems = plants.map(itemId => ({ kind:'decoration',itemId }));
assert.equal(packModelRows(plantItems)[0].count, 5);
assert.equal(plantItems.length, 5);

const surfaces = load('@/constants/furniture-colors.json');
const masks = load('@/constants/furniture-masks.json');
const planModels = load('@/constants/floor-plan-models').FLOOR_PLAN_MODELS;
for (const [model, groups] of Object.entries(surfaces)) {
  const bytes = fs.readFileSync('assets/3d/native/'+model+'.glb');
  const gltf = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  for (const { slots, tint } of groups) {
    assert.ok(tint.length === 3 && tint.every(n => Number.isFinite(n) && n > 0),model);
    for (const slot of slots) {
      const [name, index] = Array.isArray(slot) ? slot : [slot,0];
      const node = gltf.nodes.find(n => n.name === name);
      assert.ok(gltf.meshes[node?.mesh]?.primitives[index], model+' / '+name);
    }
  }
  assert.ok(Number.isInteger(masks.index[model]), model);
  if (planModels[model]) assert.ok(Number.isInteger(masks.index['plan:'+model]),model);
}
const ids = [...new Set(Object.values(DECORATION_IDS_BY_STORE_TAB).flat())];
for (const key of ids) {
  if (modelCopies(key).length>1 || /^(chair|sofa|table|desk|kitchenModern|kitchenChair|kitchenBarStool)/.test(key))
    assert.ok(furnitureSurfaces(key),key);
}
for (const lang of ['en','lv','ru']) {
  const home = load('@/locales/'+lang+'.json').home;
  assert.ok(home.itemColor && home.resetColor && home.freeColor.includes('{{color}}'));
  for (const key of ['original',...Object.keys(FURNITURE_COLORS)]) assert.ok(home.furnitureColors[key]);
}
console.log('Verified independent furniture colors, saved rooms, legacy copies, pack counts, localized swatches and all native paint slots.');
