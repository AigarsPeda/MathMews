/** Route and play the actual apartment packs. No hand-coded landing coordinates. */
import assert from 'node:assert/strict';
import { buildCatNavigation, navigationOverride } from './3d/build-cat-furniture.mjs';
import { relocate } from './fixtures/furniture-transfers.mjs';
import {load,openSkin,resetCatActor,render,drawCat,actorState,actorBones,idle,walking,enableActorCrossfade} from './check-cat-turning.mjs';

const w = load('@/utils/native-room-world');
const { buildRoomActivity } = load('@/utils/room-activities');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { catLandingPoints } = load('@/utils/native-cat-shortcuts');
const { catFlightClear, catTopWalkClear } = load('@/utils/native-cat-clearance');
assert.deepEqual(JSON.parse(JSON.stringify(load('@/constants/cat-navigation.json'))), buildCatNavigation());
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
for (const [id, expected, scale] of [
  ['sofaBlueClassic', ['jumpOn', 'jumpOff']],
  ['livingSmallTable', ['hop']],
  ['livingSmallTable', ['jumpOn', 'jumpOff'], 1.1],
  ['japaneseTable', ['hop']],
  ['booksPile', ['hop']],
]) {
  const item = living.decorations.find(o => o.decorationId === id);
  const world = w.buildNativeRoomWorld({ ...living, toys: [], decorations: [
    { ...item, scale: scale ?? item?.scale, instanceId: id, decorationId: id, rotationDegrees: 0, offset: { x: 0, y: 0 } },
  ] });
  const piece = world.objects[0];
  const start = [piece.position[0], w.FLOOR_Y, -1.92], end = [start[0], w.FLOOR_Y, 1.92];
  const route = w.findCatRoomRoute(start, end, world);
  assert.ok(close(route.path[0], start) && close(route.path.at(-1), end));
  const hops = Array.from(route.legs ?? []).filter(l => l.kind === 'hop');
  assert.deepEqual(hops.map(l => l.animation), expected, id);
  for (const hop of hops) assert.ok(catFlightClear(...hop.path, hop.arcHeight, world, hop.ballistic));
  assert.equal(w.findCatRoomRoute([1.8,w.FLOOR_Y,-1.92], [1.8,w.FLOOR_Y,1.92], world).legs, undefined);
}

// The smaller cat fits around the end of the rotated sofa. Starting 30 cm
// farther from the gap makes crossing the cushions the shorter route.
for (const approach of [0, .3]) {
  const { apartmentRoute, apartmentClearance } = load('@/utils/apartment-route');
  const { PLAN_ROOMS } = load('@/constants/apartment-layout');
  const sofa = living.decorations.find(o => o.decorationId === 'sofaBlueClassic');
  const kitchen = w.buildNativeRoomWorld({ ...living, toys: [], decorations: [
    { ...sofa, rotationDegrees: 90, offset: { x: 0, y: 0 } },
  ] });
  const centre = kitchen.objects[0].position[2];
  const start = [-1.9, w.FLOOR_Y, centre + approach];
  const livingRoom = { ...kitchen, objects: [], home: [0, w.FLOOR_Y, centre + 1.4] };
  const rooms = { kitchen, livingRoom };
  const trip = apartmentRoute(rooms, 'kitchen', 'livingRoom', start);
  const source = PLAN_ROOMS.find(p => p.id === 'kitchen'), target = PLAN_ROOMS.find(p => p.id === 'livingRoom');
  const global = ([x, y, z], origin) => [x + origin.x, y, z + origin.z];
  const { clear } = apartmentClearance(rooms, kitchen.catScale);
  assert.ok(close(global(trip.path.at(-1), source), global(livingRoom.home, target)));
  assert.ok(!trip.blocked);
  const legs = trip.legs ? Array.from(trip.legs) : [{ kind: 'walk', path: trip.path }];
  assert.deepEqual(legs.filter(l => l.kind === 'hop').map(l => l.animation), approach === 0 ? [] : ['jumpOn', 'jumpOff']);
  let at = start;
  for (const leg of legs) {
    assert.ok(close(leg.path[0], at));
    if (leg.kind === 'hop') assert.ok(catFlightClear(...leg.path, leg.arcHeight, kitchen, leg.ballistic));
    else for (let i = 1; i < leg.path.length; i++) assert.ok(clear(global(leg.path[i - 1], source), global(leg.path[i], source)));
    at = leg.path.at(-1);
  }
}

openSkin('orange');
enableActorCrossfade();
for (const pack of ['suiteKitchen', 'suiteGraphiteKitchen', 'suiteModernKitchen']) {
  const options = furnished(pack), world = options.nativeWorld;
  const sink = world.objects.find(o => o.modelId.includes('Sink'));
  for (const stove of world.objects.filter(o => o.modelId.includes('Induction')))
    assert.equal(catLandingPoints(stove, world).length, 0, 'Never land on a hob');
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
  // The sage kitchen requires an intermediate dry landing beside the sink.
  assert.equal(hops.length, pack === 'suiteKitchen' ? 4 : 3);
  assert.match(supports[0].modelId, /BarStool/);
  assert.match(supports[1].modelId, /Island/);
  if (pack === 'suiteKitchen') assert.equal(supports[2].modelId, 'kitchenModernCounterSage');
  assert.equal(supports.at(-1), sink);
  for (const [i, hop] of hops.entries()) {
    assert.ok(catLandingPoints(supports[i], world).some(p => close(p, hop.path.at(-1))));
    assert.ok(catFlightClear(...hop.path, hop.arcHeight, world, hop.ballistic));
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

// Build a course entirely from the store, at the same cat scale as a room pack.
{
  const options = furnished('suiteOffice');
  const place = (decorationId, instanceId, x, z, scale = 1) => {
    const item = { decorationId, instanceId, scale, rotationDegrees: 0, offset: { x: 0, y: 0 } };
    const room = w.buildNativeRoomWorld({ ...options, decorations: [item], toys: [] });
    return relocate(room.objects[0], x, z);
  };
  const start = [-2.1, w.FLOOR_Y, 0], end = [2.1, w.FLOOR_Y, 0];
  const objects = [
    place('livingPouf', 'up', -1.45, 0), place('deskOffice', 'bridge', 0, 0, 1.5),
    place('livingPouf', 'down', 1.45, 0), place('bedroomWardrobe', 'north', 0, -1.45, 1.8),
    place('bedroomWardrobe', 'south', 0, 1.45, 1.8),
  ];
  const world = { ...options.nativeWorld, home: start, objects };
  assert.equal(w.findRoomPath(start, end, world).length, 1);
  const { searchRoomRoute } = load('@/utils/native-room-navigation');
  const alreadyThere = searchRoomRoute(start, end, world, [], [end, start]);
  assert.ok(close(alreadyThere.path.at(-1), start), 'Do not snap to an unreachable first choice');
  const route = w.findCatRoomRoute(start, end, world);
  assert.ok(close(route.path.at(-1), end));
  assert.deepEqual(Array.from(route.legs, l => l.supportId).filter(Boolean), ['up', 'bridge', 'bridge', 'down', 'down']);
  for (const id of ['up', 'down']) {
    const changed = { ...world, objects: objects.filter(o => o.instanceId !== id) };
    assert.equal(w.findCatRoomRoute(start, end, changed).path.length, 1, 'Both poufs are needed at this desk height');
  }
}

// The names and layout here do not occur in the store or planner. Only the
// geometry of a marked board and the ordinary live collision bounds are given.
{
  const floor = w.FLOOR_Y, start = [-2.12, floor, 0], end = [2.12, floor, 0];
  const box = (instanceId, x, z, width, depth, h) => ({
    instanceId, modelId: 'unknown', solid: true, movable: false, position: [x, floor, z], scale: 1, heading: 0,
    min: [x - width/2, floor, z - depth/2], max: [x + width/2, floor + h, z + depth/2],
  });
  const platform = (key, x, width, depth, height) => {
    const modelId = 'new-' + key;
    const points = [-width/2, width/2].flatMap(u => [-depth/2, depth/2].map(v => [u, height, v]));
    const supportSurfaces = navigationOverride(modelId, [{ name: 'Cat platform.001', points }]);
    assert.equal(supportSurfaces.length, 1);
    assert.equal(navigationOverride(modelId, [{ name: 'Cat platform', points },
      { name: 'Cat hazard.002', points }]).length, 0);
    w.NATIVE_MODEL_CATALOG[modelId] = { supportSurfaces };
    return { ...box(key, x, 0, width, depth, height), modelId };
  };
  const platforms = [platform('left', -1.56, .46, .53, .45), platform('middle', 0, 2.1, 1, .9),
    platform('right', 1.56, .46, .53, .45)];
  const objects = [...platforms, box('wall1', 0, -1.5, 2.1, 2, 2.4), box('wall2', 0, 1.5, 2.1, 2, 2.4)];
  const world = { width: 390, height: 394, catScale: .24, radius: .132, home: start, objects };
  const cross = items => w.findCatRoomRoute(start, end, { ...world, objects: items });
  assert.equal(w.findRoomPath(start, end, world).length, 1);
  const route = cross(objects);
  assert.deepEqual(Array.from(route.legs, l => l.animation ?? l.kind),
    ['walk', 'jumpOn', 'jumpOn', 'walk', 'jumpOff', 'jumpOff', 'walk']);
  assert.ok(close(route.path.at(-1), end));
  const bridge = route.legs[3];
  assert.equal(bridge.supportId, 'middle');
  assert.ok(w.pathLength(bridge.path) > 5.55 * world.catScale, 'Cross the long top on foot');
  const lamp = { ...box('lamp', 0, 0, .27, .25, 1.5), min: [-.135, floor + .9, -.125], supportId: 'middle' };
  const detour = cross([...objects, lamp]);
  assert.ok(close(detour.path.at(-1), end) && detour.path.some(p => p[1] > floor + .85 && Math.abs(p[2]) > .26));
  for (const leg of detour.legs) {
    if (leg.supportId === 'middle' && leg.kind === 'walk')
      assert.ok(catTopWalkClear(...leg.path, { ...world, objects: [...objects, lamp] }));
  }
  for (const change of [{ opened: true }, { movable: true }, { supportId: 'loose' }, { scale: .3 }])
    assert.equal(cross([{ ...platforms[0], ...change }, ...objects.slice(1)]).path.length, 1);
  assert.equal(cross(objects.slice(1)).path.length, 1, 'No stepping stone, no reachable route');
  assert.equal(cross([]).legs, undefined, 'Clearing the course restores the direct walk');
  const rotate = ([x, y, z]) => [-z, y, x];
  const rotated = objects.map(o => ({ ...o, position: rotate(o.position), heading: Math.PI / 2,
    min: [-o.max[2], o.min[1], o.min[0]], max: [-o.min[2], o.max[1], o.max[0]] }));
  const again = w.findCatRoomRoute(rotate(start), rotate(end), { ...world, objects: rotated });
  assert.ok(close(again.path.at(-1), rotate(end)) && again.legs.filter(l => l.kind === 'hop').length === 4);
  const row = [box('low1', -.16, 0, .2, 5, .3), box('low2', .16, 0, .2, 5, .3)];
  const vault = cross(row);
  assert.equal(vault.legs.filter(l => l.kind === 'hop').length, 1, 'A pair with no gap can be vaulted together');
  const panel = { min: [-.25, .65, -2.5], max: [.25, .78, 2.5] };
  const tunnel = { ...box('arch', 0, 0, .5, 5, .8), collisionBoxes: [panel,
    box('post1', 0, 2.4, .5, .1, .7), box('post2', 0, -2.4, .5, .1, .7)] };
  assert.ok(cross([tunnel]).legs.some(l => l.animation === 'crawl'));
  assert.equal(cross([tunnel, box('plug', 0, 0, .2, 5, .6)]).path.length, 1);

  // The actual Eat request must reach the bowl beyond the barrier. Play the
  // prepared route with the shipped rig, including a walk above floor level.
  const bowl = { ...box('dish', 2.07, .65, .23, .23, .1), modelId: 'bowlBlue' };
  const kitchen = { ...world, objects: [...objects, bowl] };
  const options = { ...living, nativeWorld: kitchen, decorations: [
    { instanceId: 'dish', decorationId: 'bowlBlue', offset: { x: 0, y: 0 } },
  ] };
  const plan = buildRoomActivity(options, 0, 'bowlEat', 'dish');
  const { native } = w.prepareNativeStep(plan, plan.steps[0], w.catScreenPoint(start, kitchen), kitchen, floor);
  assert.ok(!native.blocked && native.legs.some(l => l.kind === 'walk' && l.supportId === 'middle'));
  resetCatActor();
  render({ active: true, world: kitchen, playback: idle });
  drawCat(0);
  let completions = 0, onTop = 0;
  render({ active: true, world: kitchen, playback: walking, travel: { ...native, awaitCompletion: true },
    activityKey: 'obstacle-meal', onRoomStepComplete: () => completions++ });
  for (let frame = 0; frame < (native.duration + 1.8) * 60; frame++) {
    drawCat(1 / 60);
    const p = actorState().position;
    if (Math.abs(p[0]) < .7 && Math.abs(p[1] - floor - .9) < .001) onTop++;
  }
  assert.ok(onTop > 30 && completions === 1 && close(actorState().position, native.path.at(-1)));
  for (const piece of platforms) delete w.NATIVE_MODEL_CATALOG[piece.modelId];
  console.log('Verified a new rotated obstacle course, tabletop detours, grouped vaults, a tunnel and the native meal approach.');
}
