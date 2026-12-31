import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { roomObjectScale, roomCatSize } = load('@/constants/room-scale');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { createDefaultGameSave, parseGameSaveFromValue } = load('@/utils/game-storage');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { fitApartmentToViewport, PACK_FRAME } = load('@/utils/room-pack');
const { createRoomPlacementDraft, withRoomPlacementDraft } = load('@/utils/room-edit');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentObjects } = load('@/utils/apartment-world');
const { householdFloor } = load('@/utils/household');
const { nightStations } = load('@/utils/household-bedtime');
const { householdActions, sharedChoices } = load('@/utils/household-tasks');
const { furnishing } = load('@/utils/household-routine');
const fresh = createDefaultGameSave();
const reload = pet => parseGameSaveFromValue({ ...fresh, pet }).save.pet;
const before = JSON.stringify(fresh);
let pet = reload(fresh.pet);
const anchors = new Map();
for (const [width, height] of [[361, 394], [358, 455], [716, 695], [288, 318], [361, 394]]) {
  const frame = { width, height, sizeScale: roomObjectScale(width) };
  pet = reload(fitApartmentToViewport(pet, frame));
  assert.equal(fitApartmentToViewport(pet, frame), pet);
  const draft = createRoomPlacementDraft({ kind: 'decoration', id: 'tvBigAniA' }, pet);
  const worlds = {};
  for (const { id, onlyWall, leftWindowEnd, backWallEnd } of PLAN_ROOMS) {
    const room = id === 'livingRoom' ? withRoomPlacementDraft(pet, draft) : previewHomeRoom(pet, id);
    const world = worlds[id] = buildNativeRoomWorld({
      ...frame, onlyWall, leftWindowEnd, backWallEnd, petSize: roomCatSize(width), homeOffset: room.roomPetOffset,
      bedId: room.bedId, bedScale: room.bedScale, bedOffset: room.roomBedOffset,
      decorations: room.placedDecorations ?? [], toys: room.placedToys ?? [],
    });
    for (const o of world.objects) {
      const label = [id, width, o.modelId].join(' ');
      assert.ok(createRoomPlacementResolver(world, [o.instanceId]).canPlace(o), label);
      if (['starter-bowl', 'starter-sofa'].includes(o.instanceId))
        assert.ok(Math.abs(o.position[1] - FLOOR_Y) < .001, label + ' stands on the floor');
      if (o.instanceId === draft.item.instanceId) continue;
      const previous = anchors.get(o.instanceId);
      if (previous) assert.ok(previous.every((v, i) => Math.abs(v - o.position[i]) < .001), label + ' moved after reload');
      else anchors.set(o.instanceId, o.position);
    }
  }
  const floor = householdFloor(apartmentObjects(worlds, 'livingRoom').objects);
  const homes = furnishing(floor).homes;
  assert.ok(homes.Book && homes.Ball && homes.Laptop);
  const beds = nightStations(floor).beds;
  assert.ok(beds.alex && beds.mia);
  const actions = householdActions('livingRoom', floor, furnishing(floor), nightStations(floor), 'starter-sofa');
  for (const action of ['rest', 'lie', 'book']) assert.ok(actions.includes(action), action);
  const watch = sharedChoices('livingRoom', floor, draft.item.instanceId)[0];
  assert.equal(watch?.sofaId, 'starter-sofa');
  assert.equal(watch?.action, 'watch');
  assert.equal(pet.placedDecorations.length, 5);
}
assert.equal(anchors.size, 10);
assert.equal(JSON.stringify(fresh), before);

// An old, customised room with no frame information is never reset.
const custom = { ...pet, roomLayoutAspect: undefined, placedDecorations: [
  { instanceId: 'custom', decorationId: 'deskOffice', scale: 1.5, offset: { x: .1, y: .1 } },
] };
assert.equal(fitApartmentToViewport(custom, PACK_FRAME).placedDecorations, custom.placedDecorations);
console.log('Verified starter furniture, cat supplies, shared TV viewing, both beds and phone/tablet reloads.');

// Recreate the old reference-frame format without storing a player's data.
const layouts = load('@/data/room-packs.json');
function legacyRoom(id) {
  const placedDecorations = layouts[id].items.filter(item => !item.toy).map(({ id: decorationId, x, y, scale }, i) => ({
    decorationId, instanceId: id + '-' + i, offset: { x, y }, scale,
  }));
  return { placedDecorations };
}
const legacy = { ...custom, ...legacyRoom('suiteLiving'), homeRooms: { office: legacyRoom('suiteOffice') } };
const desk = legacy.homeRooms.office.placedDecorations.find(item => item.decorationId === 'deskOffice');
desk.offset = { x: .25, y: -.1 };
const source = JSON.stringify(legacy);
const fitted = fitApartmentToViewport(legacy, { width: 358, height: 455, sizeScale: roomObjectScale(358) });
assert.equal(JSON.stringify(legacy), source);
const resized = fitted.homeRooms.office.placedDecorations.find(item => item.instanceId === desk.instanceId);
assert.equal(resized.scale, 1.1);
assert.equal(fitted.placedDecorations.length, legacy.placedDecorations.length);
const { getPlacedDecorationDragSize } = load('@/constants/decoration-variants');
const projectedX = (item, width) => item.offset.x * (1 - getPlacedDecorationDragSize(item) * roomObjectScale(width) / width);
assert.ok(Math.abs(projectedX(desk, 361) - projectedX(resized, 358)) < 1e-6);
resized.scale = 1.4;
assert.equal(fitApartmentToViewport(fitted, PACK_FRAME).homeRooms.office.placedDecorations
  .find(item => item.instanceId === desk.instanceId).scale, 1.4, 'Manual resizing survives subsequent viewport changes');
