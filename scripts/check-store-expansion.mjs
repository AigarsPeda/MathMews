/** New shop items remain purchasable, placeable and persistent. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';
import sharp from 'sharp';

const load = createGameLoader();
const catalog = load('@/constants/cat-decorations').CAT_DECORATION_CATALOG;
const sections = load('@/utils/decoration-store-sections');
const sofaIds = Array.from(load('@/constants/sofa-decorations').SOFA_DECORATION_IDS).filter(id => !['sofaA', 'sofaB', 'sofaPillow'].includes(id));
const bathtubIds = ['bathroomBathOvalWhite', 'bathroomBathOvalSage', 'bathroomBathOvalRose',
  'bathroomBathOvalCharcoal', 'bathroomBathClawfootCream', 'bathroomBathClawfootNavy',
  'bathroomJacuzziWhite', 'bathroomJacuzziSage'];
const newBathroomIds = ['bathroomDoubleVanity', 'bathroomShowerCabin', 'bathroomLaundryHamper', 'bathroomTowelStand', ...bathtubIds];
const bathroomLights = Array.from(load('@/constants/bathroom-decorations').BATHROOM_LIGHT_DECORATION_IDS);
newBathroomIds.push('bathroomShowerSpa', 'bathroomBathSpa', 'bathroomSpaVanity', 'bathroomBotanicalShelf', ...bathroomLights);
const feederIds = Array.from(load('@/constants/cat-supplies-decorations').CAT_FEEDER_DECORATION_IDS);
const collections = {
  catItems: feederIds,
  plants: ['plantOlive'],
  desks: ['deskStudio', 'deskCitrus'], computers: ['computerMeadow', 'computerStudio', 'computerDual'],
  tables: ['tablePoppy'], furniture: ['shelfLibrary', 'shelfGrid'],
  chairs: ['chairRockingNursery', 'chairPebble', 'chairShell', 'chairSwivel', 'kitchenBarStoolWire', 'kitchenBarStoolLoft', 'chairCove', 'chairSling', 'kitchenBarStoolOak', 'kitchenBarStoolMetal', 'kitchenBarStoolVelvet', 'kitchenChairWindsor', 'kitchenChairMint', 'kitchenChairUpholstered', 'kitchenChairBistro', 'chairRockingOak'],
  living: ['livingDuo', 'livingPouf', 'livingLowTable', 'chairRockingOak', 'livingFireplaceCream', 'winterTree', 'winterGarland'],
  sofas: sofaIds, bathroom: newBathroomIds,
  carpets: Array.from(sections.DECORATION_IDS_BY_STORE_TAB.carpets).filter(id => id.startsWith('rug')),
  windows: ['windowSpa', 'windowWhiteClassic', 'windowOakWide', 'windowArched', 'windowRoundPorthole'],
  doors: ['doorOakPanel', 'doorMintGlass', 'doorBarnSliding'],
  lamps: ['lampCloud', 'lampTableCube', 'lampPendantLoft', 'lampTableReading', 'lampFloorArc', 'lampFloorTripod', 'lampFloorPaper', 'lampTableMushroom', 'lampTableCeramic', 'lampTableBanker', ...bathroomLights],
  curtains: Array.from(sections.DECORATION_IDS_BY_STORE_TAB.curtains),
  kitchen: Array.from(sections.DECORATION_IDS_BY_STORE_TAB.kitchen).filter(id => id.startsWith('kitchen')),
  bedroom: Array.from(sections.DECORATION_IDS_BY_STORE_TAB.bedroom).filter(id => id.startsWith('bedroom') || id.startsWith('kids')),
  halloween: Array.from(sections.DECORATION_IDS_BY_STORE_TAB.halloween) };
const ids = Array.from(new Set(Object.values(collections).flat()));
assert.equal(ids.length, 200);
const { tryPurchaseDecoration, getDecorationStorePrice } = load('@/utils/decoration-store');
const { appendPlacedDecoration } = load('@/utils/room-placement');
const { createDefaultGameSave, parseGameSaveFromValue } = load('@/utils/game-storage');
const { canFlipWallDecoration } = load('@/constants/decoration-variants');
const native = load('@/utils/native-room-world');
const { buildRoomActivity } = load('@/utils/room-activities');
const en = JSON.parse(fs.readFileSync('locales/en.json', 'utf8')).store;
const lv = JSON.parse(fs.readFileSync('locales/lv.json', 'utf8')).store;
const base = { width: 390, height: 420, petSize: 96, sizeScale: 1, decorations: [], toys: [],
  homeOffset: { x: -.3, y: .3 }, ownedToyIds: [], hungry: false, asleep: false };
for (const [section, items] of Object.entries(collections)) {
  assert.ok(sections.DECORATION_STORE_TABS.includes(section));
  for (const id of items) {
    assert.ok(sections.DECORATION_IDS_BY_STORE_TAB[section].includes(id), `${id}: reachable from the shop`);
    assert.ok(fs.existsSync(catalog[id].source), `${id}: thumbnail exists`);
    const thumbnail = await sharp(catalog[id].source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width, height, channels } = thumbnail.info;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (x < 4 || x >= width - 4 || y < 4 || y >= height - 4) {
        assert.equal(thumbnail.data[(y * width + x) * channels + 3], 0, `${id}: thumbnail has a clear margin without clipping`);
      }
    }
    assert.ok(en.decorationName[id] && lv.decorationName[id], `${id}: both languages have a name`);
    const price = getDecorationStorePrice(id);
    assert.equal(price.kind, 'coins');
    assert.ok(price.amount > 0);
    const poor = tryPurchaseDecoration({ decorationId: id, walletCoins: price.amount - 1, decorationsUnlocked: [] });
    assert.equal(poor.result, 'insufficient_funds');
    assert.equal(poor.decorationsUnlocked.length, 0);
    const bought = tryPurchaseDecoration({ decorationId: id, walletCoins: 100, decorationsUnlocked: [] });
    assert.equal(bought.result, 'purchased');
    assert.equal(bought.walletCoins, 100 - price.amount);
    const placed = appendPlacedDecoration([], id);
    if (id === 'lampPendantLoft' || id === 'kitchenGraphiteHood') {
      const { WALL_PLACEMENT_TOP } = load('@/constants/room-geometry');
      const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
      for (const scale of [.7, placed[0].scale, 2.2]) {
        const scene = native.buildNativeRoomWorld({ ...base, decorations: [{ ...placed[0], scale }] });
        const [lamp] = scene.objects;
        assert.ok(Math.abs(lamp.max[1] - WALL_PLACEMENT_TOP) < .001);
        assert.equal(createRoomPlacementResolver(scene, [lamp.instanceId]).feedback(lamp).boundaries.length, 0);
      }
    }
    placed[0].offset = { x: .15, y: -.2 };
    placed[0].scale = 1.3;
    placed[0].wallFlipped = canFlipWallDecoration(id);
    const initial = createDefaultGameSave();
    const save = { ...initial, wallet: { ...initial.wallet, coins: bought.walletCoins },
      progress: { ...initial.progress, decorationsUnlocked: bought.decorationsUnlocked, decorationQuantities: { [id]: 1 } },
      // Use a room with both exterior walls for windows and their curtains.
      pet: { ...initial.pet, homeRoomId: section === 'windows' || section === 'curtains' ? 'bedroom' : initial.pet.homeRoomId, placedDecorations: placed } };
    const reopened = parseGameSaveFromValue(JSON.stringify(save)).save;
    const savedItem = reopened.pet.placedDecorations.find(item => item.decorationId === id);
    assert.ok(savedItem, `${id}: saved placement survives reload`);
    assert.equal(savedItem.scale, 1.3);
    assert.equal(savedItem.offset.x, .15);
    assert.ok(reopened.progress.decorationsUnlocked.includes(id));
    const world = native.buildNativeRoomWorld({ ...base, decorations: [savedItem] });
    const model = world.objects.find(item => item.instanceId === savedItem.instanceId);
    assert.equal(model.modelId, id);
    if (section === 'catItems') {
      const mealRoom = { ...base, hungry: true, decorations: [savedItem], nativeWorld: world };
      const plan = buildRoomActivity(mealRoom, 0, 'bowlEat', savedItem.instanceId);
      assert.equal(plan.targetInstanceId, savedItem.instanceId, `${id}: Eat uses the selected feeder`);
      let position = world.home;
      for (const step of plan.steps) {
        const prepared = native.prepareNativeStep(plan, step, native.catScreenPoint(position, world), world, position[1]);
        assert.equal(prepared.native.blocked, false, `${id}/${step.animation}: reachable meal and return`);
        if (step.animation === 'eating') assert.equal(prepared.native.hideEatingProps, true);
        position = prepared.native.path.at(-1);
      }
      // Low feeding surfaces must still move into view in a furnished preview.
      const previewWorld = native.buildNativeRoomWorld({ ...base, decorations: [
        { decorationId: 'kitchenIsland', instanceId: 'island', offset: { x: .35, y: -.2 } },
        { ...savedItem, instanceId: 'preview-decoration', offset: { x: .35, y: -.2 } },
      ] });
      native.placeNativePreview(previewWorld, 'preview-decoration');
      const feeder = previewWorld.objects.find(item => item.instanceId === 'preview-decoration');
      const island = previewWorld.objects.find(item => item.instanceId === 'island');
      assert.ok(feeder.max[0] < island.min[0] || feeder.min[0] > island.max[0]
        || feeder.max[2] < island.min[2] || feeder.min[2] > island.max[2], `${id}: preview is clear of the island`);
    }
    if (section === 'carpets') {
      assert.equal(model.solid, false, `${id}: the cat can walk across rugs`);
      assert.equal(model.collidable, false, `${id}: rugs never obstruct the tail`);
    }
    if (['windows', 'doors', 'curtains'].includes(section) || /^kitchen(?:WallCabinet|ModernWallCabinet|ModernShelf)/.test(id)) {
      assert.equal(model.solid, false, `${id}: wall fixtures stay off the floor route`);
      assert.equal(canFlipWallDecoration(id), true, `${id}: supports both room walls`);
      assert.equal(savedItem.wallFlipped, true, `${id}: wall orientation survives reload`);
    }
    assert.ok([...model.position, ...model.min, ...model.max].every(Number.isFinite));
    const bytes = fs.readFileSync(`assets/3d/native/${id}.glb`);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    assert.ok(gltf.meshes.length > 1, `${id}: authored model has recognizable details`);
  }
}
for (const id of sofaIds) for (const wallFlipped of [false, true]) {
  const decoration = { decorationId: id, instanceId: id, offset: { x: 0, y: -.25 }, scale: 1.8, wallFlipped };
  const room = { ...base, decorations: [decoration] };
  const world = native.buildNativeRoomWorld(room), sofa = world.objects[0];
  assert.ok(sofa.seat && sofa.approach && sofa.collisionBoxes.length > 5, `${id}: usable seat and separate collision parts`);
  assert.ok((Math.sin(sofa.seatHeading) + Math.cos(sofa.seatHeading)) / Math.SQRT2 > .5);
  for (const kind of ['sofaSit', 'sofaSleep']) {
    const plan = buildRoomActivity(room, 0, kind, id);
    assert.equal(plan.kind, kind);
    let position = world.home;
    for (const step of plan.steps) {
      const prepared = native.prepareNativeStep(plan, step, native.catScreenPoint(position, world), world, position[1]);
      assert.equal(prepared.native.blocked, false, `${id}/${wallFlipped}/${step.animation}: cat can reach and leave the new sofa`);
      position = prepared.native.path.at(-1);
    }
  }
}
console.log(`Verified all ${ids.length} added models, store sections, localized names, purchases, save reloads and sofa sit/sleep routes.`);

// New kitchens use a matching worktop height; existing decoration choices survive.
const compactKitchenIds = collections.kitchen.filter(id => id.startsWith('kitchenModern') ||
  ['kitchenWallCabinetSage','kitchenWallCabinetOak','kitchenWallCabinetGlass',
    'kitchenSinkCabinet','kitchenRange','kitchenIsland'].includes(id));
for (const id of compactKitchenIds) {
  const placed = appendPlacedDecoration([], id)[0];
  assert.equal(placed.scale, 1.1, `${id}: kitchen purchase default`);
  assert.equal(load('@/constants/decoration-variants').getDecorationDefaultPlacementScale(id), placed.scale, 'Store previews use the purchased size');
  for (const scale of [undefined, .7, .9, 1, 1.5, 2.2]) {
    const save = createDefaultGameSave();
    save.progress.decorationsUnlocked = [id];
    save.progress.decorationQuantities = { [id]: 1 };
    save.pet.placedDecorations = [{ ...placed, scale }];
    const reopened = parseGameSaveFromValue(JSON.stringify(save)).save;
    const before = native.buildNativeRoomWorld({ ...base, decorations: save.pet.placedDecorations }).objects[0];
    const after = native.buildNativeRoomWorld({ ...base, decorations: reopened.pet.placedDecorations }).objects[0];
    assert.equal(after.scale, before.scale, `${id}: saved size survives the new default`);
    assert.deepEqual(Array.from(after.min), Array.from(before.min));
    assert.deepEqual(Array.from(after.max), Array.from(before.max));
  }
}
console.log('Verified matching kitchen purchase/preview defaults and saved sizes for every finish and shelf type.');

// New fridges match the kitchen reference without changing existing saved sizes.
const fridge = appendPlacedDecoration([], 'kitchenFridge')[0];
assert.equal(fridge.scale, 1.5);
const referenceFridge = { ...fridge, scale: 1.5 };
const placedFridgeModel = native.buildNativeRoomWorld({ ...base, decorations: [fridge] }).objects[0];
const referenceFridgeModel = native.buildNativeRoomWorld({ ...base, decorations: [referenceFridge] }).objects[0];
assert.deepEqual(Array.from(placedFridgeModel.min), Array.from(referenceFridgeModel.min));
assert.deepEqual(Array.from(placedFridgeModel.max), Array.from(referenceFridgeModel.max));
for (const scale of [undefined, 1, 1.5, 2.2]) {
  const save = createDefaultGameSave();
  save.progress.decorationsUnlocked = ['kitchenFridge'];
  save.progress.decorationQuantities = { kitchenFridge: 1 };
  save.pet.placedDecorations = [{ ...fridge, scale }];
  const reopened = parseGameSaveFromValue(JSON.stringify(save)).save;
  const before = native.buildNativeRoomWorld({ ...base, decorations: save.pet.placedDecorations }).objects[0];
  const after = native.buildNativeRoomWorld({ ...base, decorations: reopened.pet.placedDecorations }).objects[0];
  assert.equal(after.scale, before.scale, 'Existing fridge dimensions survive the new placement default');
  assert.deepEqual(Array.from(after.min), Array.from(before.min));
  assert.deepEqual(Array.from(after.max), Array.from(before.max));
}
console.log('Verified fridge placement matches the 1.5-scale kitchen reference and existing fridge sizes survive reload.');

// The brass arc lamp in the reference room is 1.8 times its original size.
const lamp = appendPlacedDecoration([], 'lampFloorArc')[0];
assert.equal(lamp.scale, 1.8);
for (const scale of [undefined, .7, 1, 1.8, 2.2]) {
  const save = createDefaultGameSave();
  save.progress.decorationsUnlocked = ['lampFloorArc'];
  save.progress.decorationQuantities = { lampFloorArc: 1 };
  save.pet.placedDecorations = [{ ...lamp, scale }];
  const reopened = parseGameSaveFromValue(JSON.stringify(save)).save;
  const before = native.buildNativeRoomWorld({ ...base, decorations: save.pet.placedDecorations }).objects[0];
  const after = native.buildNativeRoomWorld({ ...base, decorations: reopened.pet.placedDecorations }).objects[0];
  assert.equal(after.scale, before.scale, 'Saved lamp sizes retain their dimensions, including old defaults');
}
const lampBytes = fs.readFileSync('assets/3d/native/lampFloorArc.glb');
const lampJsonLength = lampBytes.readUInt32LE(12);
const lampGltf = JSON.parse(lampBytes.subarray(20, 20 + lampJsonLength).toString());
const stemNode = lampGltf.nodes.find(node => node.name === 'Brass arch stem');
const stemAccessor = lampGltf.accessors[lampGltf.meshes[stemNode.mesh].primitives[0].attributes.POSITION];
const stemView = lampGltf.bufferViews[stemAccessor.bufferView];
assert.equal(stemAccessor.componentType, 5126);
let uprightVertices = 0;
for (let i = 0; i < stemAccessor.count; i++) {
  const offset = 28 + lampJsonLength + (stemView.byteOffset ?? 0) + (stemAccessor.byteOffset ?? 0) + i * (stemView.byteStride ?? 12);
  const x = lampBytes.readFloatLE(offset), y = lampBytes.readFloatLE(offset + 4);
  if (y > .25 && y < 1.2) {
    uprightVertices++;
    assert.ok(Math.abs(x + .30) <= .02601, 'The exported upright stays inside a straight vertical tube, without a bowed middle');
  }
}
assert.ok(uprightVertices > 100, 'Check the shipped stem geometry throughout the upright');
console.log('Verified the 1.8-scale lamp placement, saved resizing, and a straight upright in the exported model.');

// Fresh purchases match the actual bathroom reference. Resizing and legacy
// placements retain their saved dimensions, including an omitted old scale.
for (const [id, expectedScale] of [['bathroomBathAni', 1.8], ['bathroomWcAni', 1.1], ...bathtubIds.map(id => [id, 1.8])]) {
  const placed = appendPlacedDecoration([], id)[0];
  assert.equal(placed.scale, expectedScale, `${id}: bathroom default size`);
  assert.equal(canFlipWallDecoration(id), true, `${id}: can face either wall`);
  for (const scale of [undefined, .7, 1, expectedScale, 2.2]) {
    const save = createDefaultGameSave();
    save.progress.decorationsUnlocked = [id];
    save.progress.decorationQuantities = { [id]: 1 };
    save.pet.placedDecorations = [{ ...placed, scale }];
    const reopened = parseGameSaveFromValue(JSON.stringify(save)).save;
    const before = native.buildNativeRoomWorld({ ...base, decorations: save.pet.placedDecorations }).objects[0];
    const after = native.buildNativeRoomWorld({ ...base, decorations: reopened.pet.placedDecorations }).objects[0];
    assert.equal(after.scale, before.scale, `${id}: saved size survives reload`);
    assert.deepEqual(Array.from(after.min), Array.from(before.min));
    assert.deepEqual(Array.from(after.max), Array.from(before.max));
  }
}
for (const id of bathtubIds) {
  const bytes = fs.readFileSync(`assets/3d/native/${id}.glb`);
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const names = gltf.nodes.map(node => node.name ?? '');
  assert.ok(names.includes('Recessed bath water'), `${id}: water is inside the basin`);
  const style = id.includes('Clawfoot') ? 'Clawfoot bath shell' : id.includes('Jacuzzi') ? 'Jetted tub shell' : 'Oval bath shell';
  assert.ok(names.includes(style), `${id}: distinct authored tub style`);
  if (id.includes('Jacuzzi')) {
    assert.equal(names.filter(name => name.startsWith('Jacuzzi jet nozzle')).length, 4);
    assert.equal(names.filter(name => name.startsWith('Jacuzzi headrest')).length, 2);
    assert.ok(names.includes('Jacuzzi control panel'));
  }
}
console.log('Verified bathroom default sizes, saved resizing, rotation, and all eight bathtub models.');

// Audit every purchasable decoration, bed and toy using shipped geometry.
const allStoreDecorations = [...new Set(Object.values(sections.DECORATION_IDS_BY_STORE_TAB).flat())];
const beds = load('@/constants/cat-beds'), toys = load('@/constants/cat-toys');
const roomSizes = load('@/constants/room-scale');
const geometry = load('@/constants/room-geometry');
const variants = load('@/constants/decoration-variants');
const placements = load('@/utils/room-placement');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const roomSpan = 4.7675;
let measuredItems = 0;
const physicalSizes = new Map();
for (const width of [320,390,414,768]) {
  const options = {width,height:width*1.1,petSize:roomSizes.roomCatSize(width),
    sizeScale:roomSizes.roomObjectScale(width),decorations:[],toys:[]};
  const measurements = new Map();
  const measure = (item, label) => {
    const world = native.buildNativeRoomWorld({...options,...item});
    const object = world.objects[0];
    assert.ok(object, `${label}: has a shipped model`);
    const dimensions = object.max.map((value,axis) => value-object.min[axis]);
    assert.ok(dimensions.every(value => Number.isFinite(value) && value>0),`${label}: finite physical dimensions`);
    assert.ok(dimensions[0]<roomSpan && dimensions[2]<roomSpan,`${label}: fits within the floor/wall width at ${width}`);
    const wallHeight = geometry.WALL_PLACEMENT_TOP-geometry.WALL_PLACEMENT_BOTTOM;
    assert.ok(dimensions[1] <= (object.wallAxis!==undefined ? wallHeight : geometry.WALL_PLACEMENT_TOP),`${label}: fits the room height at ${width}`);
    if (object.solid) assert.ok(dimensions[0]*dimensions[2] < roomSpan*roomSpan*.35,`${label}: leaves floor space for the cat`);
    const resolver = createRoomPlacementResolver(world), fitted = resolver.nearestFree(object);
    assert.ok(fitted && resolver.canPlace(fitted),`${label}: default size has a valid placement at ${width}`);
    if (!measurements.has(label)) {
      measurements.set(label, { width: dimensions[0], height: dimensions[1], depth: dimensions[2],
        seat: object.seat?.[1] - native.FLOOR_Y, base: object.min[1] - native.FLOOR_Y });
    }
    const key = label + '/' + Boolean(item.decorations?.[0]?.wallFlipped);
    const first = physicalSizes.get(key);
    if (!first) physicalSizes.set(key, dimensions);
    else assert.ok(dimensions.every((v, i) => Math.abs(v - first[i]) < .001), key + ': physical size changed at ' + width);
    measuredItems++;
    return dimensions;
  };
  for (const id of allStoreDecorations) {
    const purchased = appendPlacedDecoration([],id)[0];
    for (const wallFlipped of [false,true]) measure({decorations:[{...purchased,wallFlipped}]},id);
    const saved = placements.normalizePlacedDecorations(JSON.parse(JSON.stringify([purchased])))[0];
    assert.equal(variants.getPlacedDecorationScale(saved),variants.getPlacedDecorationScale(purchased),`${id}: purchased dimensions survive reload`);
    for (const scale of [undefined,.7,1,1.5,2.2]) {
      const old = {...purchased,scale}, restored = placements.normalizePlacedDecorations(JSON.parse(JSON.stringify([old])))[0];
      assert.equal(variants.getPlacedDecorationScale(restored),variants.getPlacedDecorationScale(old),`${id}: existing dimensions stay intact`);
    }
  }
  for (const id of beds.CAT_BED_IDS) measure({bedId:id,bedScale:beds.getBedPlacementScale(id)},`bed/${id}`);
  for (const id of toys.CAT_TOY_IDS) measure({toys:placements.appendPlacedToy([],id)},`toy/${id}`);

  // Compare actual contacts, ignoring the heights of pillows, books and lamps.
  const at = id => measurements.get(id);
  const sofas = sections.DECORATION_IDS_BY_STORE_TAB.sofas.map(at);
  const widest = Math.max(...sofas.map(o => o.width));
  const lowest = Math.min(...sofas.map(o => o.seat));
  for (const id of ['bedroomBedCitrus', 'bedroomBedLoft', 'bedroomDoubleBed','bedroomBedRose','bedroomBedLilac',...beds.HUMAN_BED_IDS.map(key => `bed/${key}`)]) {
    const bed = at(id);
    assert.ok(bed.depth > widest && bed.depth < roomSpan * .65, `${id}: longer than a sofa, room for an aisle at ${width}`);
    assert.ok(bed.width >= at('sofaBlueClassic').width * .90 && bed.width < bed.depth, `${id}: full sleeping surface`);
    const bedside = at('bedroomNightstand').seat;
    assert.ok(bed.seat > bedside && bed.seat < bedside * 1.45, `${id}: mattress near the bedside table`);
  }
  for (const id of ['tablePoppy','livingSmallTable','livingTable','japaneseTable','tableTan','tablePink','tableBlue','tablePurple']) {
    assert.ok(at(id).seat < lowest, `${id}: lower than all sofa cushions`);
  }
  for (const id of ['chairShell','chairSwivel','chairOfficeA','chairOfficeMain','chairClassicA','chairGamingA']) {
    for (const desk of ['deskStudio','deskCitrus','deskOffice','deskWoodA','officeDrawingTable','bedroomVanity']) {
      const ratio = at(id).seat / at(desk).seat;
      assert.ok(ratio > .51 && ratio < .7, `${id} leaves knee space at ${desk}`);
    }
  }
  for (const id of ['kitchenBarStoolOak','kitchenBarStoolMetal','kitchenBarStoolVelvet']) {
    assert.ok(at(id).seat > at('kitchenChairMint').seat && at(id).seat < at('kitchenModernIslandSage').seat * .8,
      `${id}: taller than a dining chair with space under the island`);
  }
  for (const id of ['officeGlassWall','officePartition']) {
    assert.ok(Math.abs(at(id).base) < .02 && at(id).height > at('deskOffice').height * 1.8, `${id}: standing room divider`);
  }
  assert.ok(at('officeLongRack').width > at('officeRack').width * 1.2, 'Long rack has wider shelves');
  assert.ok(at('bathroomToiletPaper').height > at('bathroomToiletPaper').width * .85, 'Paper roll has volume');
}
// Compare related items at the baseline room size, rather than sprite framing.
const dimensions = id => {
  const object = native.buildNativeRoomWorld({...base,petSize:roomSizes.ROOM_CAT_SIZE,sizeScale:roomSizes.ROOM_OBJECT_SCALE,
    decorations:appendPlacedDecoration([],id)}).objects[0];
  return object.max.map((value,axis) => value-object.min[axis]);
};
// The place settings sit above the actual dining surface.
const diningTable = native.buildNativeRoomWorld({ ...base, width: roomSizes.ROOM_REFERENCE_WIDTH,
  sizeScale: roomSizes.ROOM_OBJECT_SCALE, decorations: appendPlacedDecoration([], 'kitchenDiningTable') }).objects[0];
const diningHeight = diningTable.seat[1] - native.FLOOR_Y, chairHeight = dimensions('kitchenChairMint')[1];
const kitchen = sections.DECORATION_IDS_BY_STORE_TAB.kitchen;
for (const id of ['kitchenModernIslandSage', 'kitchenBarStoolOak', 'kitchenModernSinkSage',
  'kitchenModernCounterSage', 'kitchenModernInductionSage', 'kitchenModernFridgeSage',
  'kitchenModernWallCabinetSage', 'kitchenWallCabinetSage', 'kitchenModernFloorShelfSage',
  'kitchenModernShelfSage', 'kitchenMicrowave', 'kitchenBreadBasket', 'windowPlain', 'plantTallGreen']) {
  assert.equal(kitchen.filter(item => item === id).length, 1, `${id} is available once in the kitchen`);
}
const island = native.buildNativeRoomWorld({ ...base, sizeScale: roomSizes.ROOM_OBJECT_SCALE,
  decorations: appendPlacedDecoration([], 'kitchenModernIslandSage') }).objects[0];
const worktop = native.NATIVE_MODEL_CATALOG[island.modelId].supportSurfaces[0];
assert.ok(worktop.max[1] * island.scale - dimensions('kitchenBarStoolOak')[1] > .14,
  'The padded stool leaves legroom below the stone surface at shop scale');
const bathroom = sections.DECORATION_IDS_BY_STORE_TAB.bathroom;
for (const id of ['bathroomBathClawfootCream', 'bathroomWcFurniture', 'bathroomMirror', 'bathroomLightGlobe',
  'bathroomShowerBin', 'bathroomLaundryHamper', 'bathroomTowelStand', 'bathroomHangingTowel', 'bathroomBathWindow',
  'bathroomSmallShelf', 'bathroomWcAni', 'rugBraidedRound', 'bathroomBathCarpet', 'plantB']) {
  assert.equal(bathroom.filter(item => item === id).length, 1, `${id} is available once in the bathroom`);
}
const [washerWidth, washerHeight] = dimensions('bathroomShowerBin');
assert.ok(dimensions('bathroomLaundryHamper')[1] < washerHeight && washerWidth < dimensions('bathroomWcFurniture')[0],
  'The hamper fits below the front loader and the washstand is wider');
const [windowWidth, windowHeight] = dimensions('bathroomBathWindow');
assert.ok(windowWidth > 2 * windowHeight, 'The high window fits above the bath');
for (const id of ['bathroomMirror', 'bathroomHangingTowel']) {
  for (const wallFlipped of [false, true]) {
    const item = { ...appendPlacedDecoration([], id)[0], wallFlipped };
    const fixture = native.buildNativeRoomWorld({ ...base, decorations: [item] }).objects[0];
    assert.ok(Math.abs(fixture.min[wallFlipped ? 0 : 2] - geometry.WALL_MOUNT_PLANE) < .001,
      `${id} mounts flush without sinking into either wall`);
  }
}
const washstand = native.NATIVE_MODEL_CATALOG.bathroomWcFurniture;
assert.equal(washstand.interactionParts.filter(part => part.mode === 'open').length, 2);
const stream = washstand.interactionParts.find(part => part.mode === 'water');
const [left, right] = washstand.supportSurfaces;
assert.ok(stream.pivot[0] > left.max[0] && stream.pivot[0] < right.min[0] && stream.pivot[1] > left.max[1],
  'The tap runs into the raised basin between the dry parts of the counter');
const bedroom = sections.DECORATION_IDS_BY_STORE_TAB.bedroom;
for (const id of ['bedroomDoubleBed', 'bedroomNightstand', 'bedroomWardrobe', 'japaneseSeat',
  'bedroomRug', 'bedroomSlippers', 'windowOakWide', 'curtainBlueDrape', 'livingShelvingB',
  'shelfWood', 'plantB', 'officeClockAni', 'poster2', 'poster4', 'wallSpotBellRose']) {
  assert.equal(bedroom.filter(item => item === id).length, 1, `${id} is available once in the bedroom`);
}
const [bedWidth, headboardHeight] = dimensions('bedroomDoubleBed');
const [seatWidth, seatHeight] = dimensions('japaneseSeat');
const [nightstandWidth, nightstandHeight] = dimensions('bedroomNightstand');
assert.ok(nightstandWidth < seatWidth && seatWidth < bedWidth && bedWidth < dimensions('bedroomRug')[0],
  'The bedside table and chair fit beside the double bed, with the rug extending past its foot');
assert.ok(nightstandHeight < seatHeight && seatHeight < headboardHeight && headboardHeight < dimensions('bedroomWardrobe')[1],
  'The bedroom pieces have compatible purchase heights');
const living = sections.DECORATION_IDS_BY_STORE_TAB.living;
for (const id of ['sofaBlueClassic', 'livingSmallTable', 'carpetSmall', 'sofaPillow', 'livingShelvingA',
  'livingShelvingB', 'shelfWood', 'plantTallGreen', 'officeClockAni', 'japaneseCup', 'booksPile']) {
  assert.equal(living.filter(item => item === id).length, 1, `${id} is available once in the living room`);
}
const [diameter, coffeeHeight, depth] = dimensions('livingSmallTable');
const [sofaWidth] = dimensions('sofaBlueClassic');
const blueSofa = native.buildNativeRoomWorld({ ...base, petSize: roomSizes.ROOM_CAT_SIZE, sizeScale: roomSizes.ROOM_OBJECT_SCALE,
  decorations: appendPlacedDecoration([], 'sofaBlueClassic') }).objects[0];
assert.ok(Math.abs(diameter - depth) < .01 && diameter > sofaWidth * .32 && diameter < sofaWidth * .5,
  'The round table fits in front of one cushion at the default shop sizes');
assert.ok(coffeeHeight < blueSofa.seat[1] - native.FLOOR_Y && coffeeHeight < diningHeight,
  'The coffee table stays below seat height');
assert.ok(dimensions('carpetSmall')[0] > diameter && dimensions('carpetSmall')[0] < sofaWidth,
  'The cloud rug spans the coffee table without covering the full sofa width');
assert.ok(dimensions('livingBook')[0] + dimensions('japaneseCup')[0] < diameter,
  'The journal and cup fit side by side');
assert.ok(diningHeight > .70 && diningHeight < .82 && chairHeight > diningHeight && chairHeight < .95,
  'Dining surfaces and chair backs use compatible human dimensions in the baseline room');
const starter = createDefaultGameSave().pet;
assert.equal(starter.bedScale, beds.getBedPlacementScale(starter.bedId));
assert.equal(starter.placedToys[0].scale, toys.getToyPlacementScale(starter.placedToys[0].toyId));
assert.equal(starter.placedDecorations[0].scale, variants.getDecorationDefaultPlacementScale(starter.placedDecorations[0].decorationId));
for (const id of ['doorOakPanel','doorMintGlass','doorBarnSliding','japaneseDoorAni','japaneseSlidingDoorAni']) {
  assert.ok(dimensions(id)[1]>=1.8 && dimensions(id)[1]<=2.3,`${id}: doors have standing height`);
}
for (const id of ['lampFloorTripod','lampFloorPaper','bedroomFloorLamp']) {
  assert.ok(dimensions(id)[1]>dimensions('kitchenModernFridgeWhite')[1],`${id}: floor lamps rise above base furniture`);
}
for (const id of ['lampTableCube','lampTableReading','lampTableMushroom','lampTableCeramic','lampTableBanker','lavaLampAni']) {
  assert.ok(dimensions(id)[0]<dimensions('tablePurple')[0] && dimensions(id)[2]<dimensions('tablePurple')[2],`${id}: table lamps fit a small table`);
}
for (const id of sections.DECORATION_IDS_BY_STORE_TAB.consoles) {
  assert.ok(dimensions(id)[0]<dimensions('tablePurple')[0] && dimensions(id)[2]<dimensions('deskWoodA')[2],`${id}: consoles are smaller than furniture`);
}
assert.ok(Math.abs(dimensions('tvBigOff')[0]-dimensions('tvBigAniA')[0])<.1,'Off and animated large televisions have comparable widths');
assert.ok(dimensions('bathroomSmallShelf')[0]<dimensions('bathroomLongShelf')[0],'Small shelves are physically shorter than long shelves');
assert.ok(dimensions('plantTallGreen')[1]>dimensions('plantSmall')[1]*2,'Tall plants stand above small potted plants');
console.log(`Verified all ${allStoreDecorations.length+beds.CAT_BED_IDS.length+toys.CAT_TOY_IDS.length} placeable store items, ${measuredItems} phone/tablet and wall-orientation measurements, fitting, category proportions and preserved saved dimensions.`);
