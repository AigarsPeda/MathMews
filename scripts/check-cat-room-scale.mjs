/** The physical cat must reach its bed, bowl, seats and desks at room scale. */
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { buildNativeRoomWorld, catScreenPoint, findCatRoomRoute, hasNativeArrived, prepareNativeStep, FLOOR_Y } = load('@/utils/native-room-world');
const { buildRoomActivity } = load('@/utils/room-activities');
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { getDecorationDefaultPlacementScale } = load('@/constants/decoration-variants');
const { PACK_FRAME, createPackLayout, fitApartmentToViewport, suggestedRoom } = load('@/utils/room-pack');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { createDefaultGameSave } = load('@/utils/game-storage');

function perform(label, room, kind, id, frame = PACK_FRAME) {
  const options = { petSize: roomCatSize(frame.width), homeOffset: { x: 0, y: .4 }, ownedToyIds: [], toys: [],
    hungry: false, asleep: false, ...frame, ...room };
  const world = buildNativeRoomWorld(options);
  const plan = buildRoomActivity({ ...options, nativeWorld: world }, 0, kind, id);
  assert.ok(plan, `${label}: ${kind} is offered`);
  let position = world.home;
  const steps = [];
  for (const step of plan.steps) {
    const prepared = prepareNativeStep(plan, step, catScreenPoint(position, world), world, position[1]);
    const { native } = prepared;
    assert.ok(!native.blocked, `${label}: ${kind}/${step.animation} is blocked`);
    if (native.jump) assert.ok(native.arcHeight > 0 && native.duration >= .65 && native.duration < 1.5, `${label}: natural jump`);
    steps.push({ ...prepared, from: position });
    position = native.path.at(-1);
  }
  assert.ok(hasNativeArrived(position, world.home), `${label}: the cat returns home`);
  return { world, steps, object: world.objects.find(item => item.instanceId === (plan.targetInstanceId ?? id)) };
}
const roomOf = (layout, id) => {
  const { onlyWall, backWallEnd, leftWindowEnd } = PLAN_ROOMS.find(room => room.id === id);
  return { decorations: layout.placedDecorations, toys: layout.placedToys, layerOrder: layout.roomLayerOrder,
    bedId: layout.bedId, bedOffset: layout.roomBedOffset, bedScale: layout.bedScale,
    ...(layout.roomPetOffset ? { homeOffset: layout.roomPetOffset } : {}), onlyWall, backWallEnd, leftWindowEnd };
};

// A new player's cat, from the smallest phone to a tablet.
for (const [width, height] of [[288, 318], [361, 394], [398, 427], [716, 695]]) {
  const frame = { width, height, sizeScale: roomObjectScale(width) };
  const pet = fitApartmentToViewport(createDefaultGameSave().pet, frame), living = roomOf(pet, 'livingRoom');
  const nap = perform(`starter bed ${width}`, living, 'bedSleep', 'bed', frame);
  assert.ok(Math.abs(nap.world.catScale - .2856) < .001, 'The cat keeps one physical size on every screen');
  const asleep = nap.steps.find(step => step.animation === 'curlSleep').native.path.at(-1);
  assert.ok(asleep[0] > nap.object.min[0] && asleep[0] < nap.object.max[0]
    && asleep[2] > nap.object.min[2] && asleep[2] < nap.object.max[2], `Asleep inside the bed at ${width}`);
  const meal = perform(`starter bowl ${width}`, living, 'bowlEat', 'starter-bowl', frame);
  const bite = meal.steps.find(step => step.animation === 'eating').native;
  const mouth = bite.path.at(-1), bowl = meal.object.position;
  assert.ok(Math.hypot(mouth[0] - bowl[0], mouth[2] - bowl[2]) < 1.6 * meal.world.catScale, `Muzzle over the bowl at ${width}`);
  perform(`starter sofa ${width}`, living, 'sofaSleep', 'starter-sofa', frame);
  perform(`starter ball ${width}`, living, 'toyPlay', 'starter-ball', frame);
  perform(`starter desk ${width}`, roomOf(pet.homeRooms.office, 'office'), 'sofaSit', 'starter-desk', frame);
  perform(`starter double bed ${width}`, roomOf(pet.homeRooms.bedroom, 'bedroom'), 'bedSnuggle', 'starter-double-bed', frame);
}

// Real tables and stools do not shrink with the cat.
for (const decorationId of ['deskStudio', 'deskCitrus', 'officeDrawingTable', 'officeKitchenTable', 'kitchenDiningTable', 'bedroomVanity']) {
  const { steps } = perform(decorationId, { decorations: [{ decorationId, instanceId: 'item', offset: { x: 0, y: -.05 },
    scale: getDecorationDefaultPlacementScale(decorationId) }] }, 'sofaSit', 'item');
  assert.ok(steps.some(step => step.native.jump && step.native.path.at(-1)[1] - FLOOR_Y > .7), `${decorationId}: lands on the top`);
}
const inPack = (pack, model, kind) => {
  const layout = createPackLayout(pack, PACK_FRAME), item = layout.placedDecorations.find(d => d.decorationId === model);
  return perform(`${pack}/${model}`, roomOf(layout, suggestedRoom(pack)), kind, item.instanceId);
};
inPack('suiteKitchen', 'kitchenBarStoolOak', 'sofaSit');
inPack('suiteModern', 'livingDuo', 'sofaSit');
const tap = inPack('suiteKitchen', 'kitchenModernSinkSage', 'investigate');
assert.ok(tap.steps.some(step => step.native.path.at(-1)[1] > .8), 'The cat still climbs to the tap');

// Corner plants: lean toward the outer edge of a blade, facing it.
for (const pack of ['suiteKitchen', 'suiteOffice']) {
  const { world, steps, object } = inPack(pack, 'plantTallGreen', 'plantPlay');
  for (const { native, from } of steps.filter(step => step.animation === 'batToy')) {
    const leaf = object.leaves[native.plantLeafIndex];
    assert.ok(leaf, `${pack}: the paw has a blade to aim at`);
    const turn = Math.atan2(leaf[0] - from[0], leaf[2] - from[2]) - native.heading;
    assert.ok(Math.cos(turn) > .8, `${pack}: the cat faces the blade`);
    assert.ok(Math.hypot(leaf[0] - from[0], leaf[2] - from[2]) < 2.2 * world.catScale);
  }
}
// The tallest pack backrest: the cat hops over the sofa instead of walking around it.
{
  const pack = createPackLayout('suiteLiving', PACK_FRAME);
  const sofa = pack.placedDecorations.find(item => item.decorationId === 'sofaBlueClassic');
  const world = buildNativeRoomWorld({ ...PACK_FRAME, petSize: roomCatSize(PACK_FRAME.width), toys: [],
    decorations: [{ ...sofa, scale: 1.3, rotationDegrees: 0, offset: { x: 0, y: 0 } }] });
  const x = world.objects[0].position[0];
  const { legs = [] } = findCatRoomRoute([x, FLOOR_Y, -1.92], [x, FLOOR_Y, 1.92], world);
  assert.deepEqual(Array.from(legs).filter(leg => leg.kind === 'hop').map(leg => leg.animation), ['jumpOn', 'jumpOff']);
}
console.log('Cat movement at physical room scale passed.');
