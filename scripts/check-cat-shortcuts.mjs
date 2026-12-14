/** Route and play the actual apartment packs. No hand-coded landing coordinates. */
import assert from 'node:assert/strict';
import {load,openSkin,resetCatActor,render,drawCat,actorState,actorBones,idle,walking,enableActorCrossfade} from './check-cat-turning.mjs';

const w = load('@/utils/native-room-world');
const { buildRoomActivity } = load('@/utils/room-activities');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { catLandingPoints } = load('@/utils/native-cat-shortcuts');
const { catFlightClear } = load('@/utils/native-cat-traversal');
const { catMotionSample } = load('@/utils/native-cat-locomotion');

function furnished(pack) {
  const p = createPackLayout(pack, PACK_FRAME);
  const options = { ...PACK_FRAME, petSize: ROOM_CAT_SIZE * PACK_FRAME.sizeScale / ROOM_OBJECT_SCALE,
    decorations: p.placedDecorations, toys: p.placedToys, homeOffset: p.roomPetOffset, layerOrder: p.roomLayerOrder,
    ownedToyIds: [], hungry: false, asleep: false, nativeStepCompletion: true };
  return { ...options, nativeWorld: w.buildNativeRoomWorld(options) };
}

const living = furnished('suiteLiving');
const close = (a, b) => w.pathLength([a, b]) < 1e-5;
for (const id of ['sofaBlueClassic', 'livingSmallTable', 'japaneseTable', 'booksPile']) {
  const item = living.decorations.find(o => o.decorationId === id);
  const world = w.buildNativeRoomWorld({ ...living, toys: [], decorations: [
    { ...item, instanceId: id, decorationId: id, rotationDegrees: 0, offset: { x: 0, y: 0 } },
  ] });
  const piece = world.objects[0];
  const start = [piece.position[0], w.FLOOR_Y, -1.92], end = [start[0], w.FLOOR_Y, 1.92];
  const route = w.findCatRoomRoute(start, end, world);
  assert.ok(close(route.path[0], start) && close(route.path.at(-1), end));
  const hops = Array.from(route.legs ?? []).filter(l => l.kind === 'hop');
  assert.deepEqual(hops.map(l => l.animation), id === 'japaneseTable' || id === 'booksPile' ? ['hop'] : ['jumpOn', 'jumpOff'], id);
  for (const hop of hops) assert.ok(catFlightClear(...hop.path, hop.arcHeight, world));
  assert.equal(w.findCatRoomRoute([1.8,w.FLOOR_Y,-1.92], [1.8,w.FLOOR_Y,1.92], world).legs, undefined);
}

// A rotated sofa lies across the open route out of the kitchen. The
// apartment walk must preserve the hops, including their world-space offset.
{
  const { apartmentRoute, apartmentClearance } = load('@/utils/apartment-route');
  const { PLAN_ROOMS } = load('@/constants/apartment-layout');
  const sofa = living.decorations.find(o => o.decorationId === 'sofaBlueClassic');
  const kitchen = w.buildNativeRoomWorld({ ...living, toys: [], decorations: [
    { ...sofa, rotationDegrees: 90, offset: { x: 0, y: 0 } },
  ] });
  const start = [-1.9, w.FLOOR_Y, kitchen.objects[0].position[2]];
  const livingRoom = { ...kitchen, objects: [], home: [0, w.FLOOR_Y, start[2] + 1.4] };
  const rooms = { kitchen, livingRoom };
  const trip = apartmentRoute(rooms, 'kitchen', 'livingRoom', start);
  const source = PLAN_ROOMS.find(p => p.id === 'kitchen'), target = PLAN_ROOMS.find(p => p.id === 'livingRoom');
  const global = ([x, y, z], origin) => [x + origin.x, y, z + origin.z];
  const { clear } = apartmentClearance(rooms, kitchen.catScale);
  assert.ok(close(global(trip.path.at(-1), source), global(livingRoom.home, target)));
  assert.equal(trip.legs.filter(l => l.kind === 'hop').length, 2);
  let at = start;
  for (const leg of trip.legs) {
    assert.ok(close(leg.path[0], at));
    if (leg.kind === 'hop') assert.ok(catFlightClear(...leg.path, leg.arcHeight, kitchen));
    else for (let i = 1; i < leg.path.length; i++) assert.ok(clear(global(leg.path[i - 1], source), global(leg.path[i], source)));
    at = leg.path.at(-1);
  }
}

openSkin('orange');
enableActorCrossfade();
for (const pack of ['suiteKitchen', 'suiteGraphiteKitchen', 'suiteModernKitchen']) {
  const options = furnished(pack), world = options.nativeWorld;
  const sink = world.objects.find(o => o.modelId.includes('Sink'));
  const inspect = room => buildRoomActivity(room, 0, 'investigate', sink.instanceId);
  const plan = inspect(options);
  assert.ok(!inspect({ ...options, nativeStepCompletion: false }).steps[0].climb);
  if (pack === 'suiteModernKitchen') {
    assert.ok(!plan.steps[0].climb, 'No dry landing wide enough on the loft sink');
    continue;
  }
  const route = plan.steps[0].climb;
  const hops = Array.from(route.legs).filter(l => l.kind === 'hop');
  const supports = hops.map(l => world.objects.find(o => o.instanceId === l.supportId));
  assert.equal(hops.length, 3);
  assert.match(supports[0].modelId, /BarStool/);
  assert.match(supports[1].modelId, /Island/);
  assert.equal(supports[2], sink);
  for (const [i, hop] of hops.entries()) {
    assert.ok(catLandingPoints(supports[i], world).some(p => close(p, hop.path.at(-1))));
    assert.ok(catFlightClear(...hop.path, hop.arcHeight, world));
  }
  const obstacle = { instanceId: 'occupied', modelId: 'crate', position: sink.position, solid: true,
    min: [sink.min[0], route.path.at(-1)[1], sink.min[2]], max: [sink.max[0], 2, sink.max[2]] };
  const full = { ...world, objects: [...world.objects, obstacle] };
  assert.ok(!inspect({ ...options, nativeWorld: full }).steps[0].climb, 'An occupied worktop forces floor inspection');
  const oneStool = { ...world, objects: world.objects.filter(o => o !== supports[0]) };
  const alternate = w.prepareNativeStep(plan, plan.steps[0], w.catScreenPoint(world.home, oneStool), oneStool, w.FLOOR_Y);
  const firstHop = alternate.native.legs?.find(leg => leg.kind === 'hop');
  assert.ok(!alternate.native.blocked && firstHop && firstHop.supportId !== supports[0].instanceId, 'Replan via the other stool');
  const removed = { ...world, objects: world.objects.filter(o => o !== supports[1]) };
  for (const edited of [full, removed]) {
    const changed = w.prepareNativeStep(plan, plan.steps[0], w.catScreenPoint(world.home, edited), edited, w.FLOOR_Y);
    assert.ok(changed.native.blocked && !changed.native.legs, 'An edited layout invalidates the queued climb');
  }

  resetCatActor();
  render({ active: true, world, playback: idle });
  drawCat(0);
  let at = world.home;
  for (const [i, raw] of plan.steps.entries()) {
    const step = w.prepareNativeStep(plan, raw, w.catScreenPoint(at, world), world, at[1]);
    plan.steps[i] = step;
    const travel = { ...step.native, awaitCompletion: true };
    assert.ok(!travel.blocked && close(travel.path[0], at), pack + ' step ' + i);
    let elapsed = 0;
    for (const leg of travel.legs ?? []) {
      assert.ok(close(catMotionSample(travel.legs, elapsed).position, leg.path[0]));
      elapsed += leg.duration;
      assert.ok(close(catMotionSample(travel.legs, elapsed).position, leg.path.at(-1)));
    }
    const playback = step.animation.startsWith('walk') ? walking : { kind: 'segment', segment: { assetKey: step.animation, loop: false } };
    let finished = 0;
    render({ active: true, world, playback, travel, activityKey: pack + i, onRoomStepComplete: () => finished++ });
    for (let frame = 0; frame < (travel.duration + 1.8) * 60; frame++) drawCat(1 / 60);
    assert.equal(finished, 1, 'Actor completes each step exactly once');
    at = travel.path.at(-1);
    assert.ok(w.hasNativeArrived(actorState().position, at));
    assert.ok(Object.values(actorBones()).every(matrix => matrix.every(Number.isFinite)));
    if (i <= 1) assert.ok(close(at, route.path.at(-1)), 'Remain on the dry surface during inspection');
  }
  assert.ok(close(at, world.home));
}
console.log('Verified floor detours, sofa and table landings, vaults, stool → island → tap, invalidated climbs and real actor return.');
