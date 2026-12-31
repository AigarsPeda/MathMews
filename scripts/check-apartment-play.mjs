import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { playRoom, playOptions, stopsFor, ballOnSofa } = load('@/scripts/native/apartment-play/room');
const { planTrail, moveFurniture, trailFrame, trailStops } = load('@/scripts/native/apartment-play/trail-plan');
const { ROOM_PACK_IDS } = load('@/constants/store-packs');
const { placement, playBox } = load('@/scripts/native/apartment-play/trail-edit');
const { createRoomPlacementDraft } = load('@/utils/room-edit');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const { catScreenPoint, hasNativeArrived, pathLength } = load('@/utils/native-room-world');

function trail(pet, ids) {
  const options = playOptions(pet);
  const items = stopsFor(pet);
  const selected = ids.map(id => items.find(stop => stop.id === id));
  assert.ok(selected.every(Boolean));
  const { beats, blocked } = planTrail(options, selected);
  assert.equal(blocked, undefined, 'Blocked stop ' + ids[blocked]);
  assert.ok(beats.every(step => step.native.awaitCompletion && !step.hold));
  assert.equal(beats.filter(step => step.returnHome).length, 1);
  assert.ok(hasNativeArrived(beats.at(-1).native.path.at(-1), options.nativeWorld.home));
  for (let i = 1; i < beats.length; i++) {
    assert.ok(pathLength([beats[i-1].native.path.at(-1), beats[i].native.path[0]]) < .001, ids.join(' → '));
  }
  const world = options.nativeWorld;
  for (const beat of beats) {
    const frame = trailFrame(world, beat);
    assert.ok(frame.scale >= 1 && frame.scale <= 1.75);
    for (const point of beat.native.path) {
      const p = catScreenPoint(point, world);
      assert.ok(Math.max(Math.abs(frame.x + frame.scale * p.x), Math.abs(frame.y + frame.scale * p.y)) < world.width * .49,
        'Cat left the shot at ' + beat.target);
    }
  }
  return beats;
}

const pet = playRoom('welcome');
const original = JSON.stringify(pet);
const room = playOptions(pet);
const beats = trail(pet, ['starter-sofa', 'starter-ball']);
for (const name of ['jumpOn', 'sit', 'jumpOff', 'batToy']) assert.ok(beats.some(step => step.animation === name));
const landing = beats.find(step => step.animation === 'jumpOff').native;
assert.ok(landing.walkAfterLanding && landing.landingLook);
assert.ok(beats.find(step => step.animation === 'sit').durationMs < 1000);
const roll = ballOnSofa(pet);
assert.ok(roll);
const placed = moveFurniture(pet, room.nativeWorld, 'starter-ball', { x: -80, y: -10 });
assert.equal(placed.placedToys[0].support.parentId, 'starter-sofa');
assert.equal(ballOnSofa(placed).pet, placed, 'Keep the spot chosen by the child');
const supported = moveFurniture(pet, room.nativeWorld, 'starter-ball', { x:-35, y:-29 });
const backOnFloor = moveFurniture(supported, playOptions(supported).nativeWorld, 'starter-ball', { x:45, y:50 });
assert.ok(backOnFloor);
const loop = ['starter-sofa', 'starter-ball', 'starter-sofa'];
for (const layout of [pet, roll.pet]) {
  const route = trail(layout, loop);
  assert.equal(route.filter(beat => beat.animation === 'sit').length, 2);
  assert.equal(route.filter(beat => beat.native.sofaBallRoll).length, layout === pet ? 0 : 1);
}
const available = stopsFor(pet);
const picked = ids => Array.from(trailStops(ids, available), stop => stop.id);
assert.deepEqual(picked([...loop, 'starter-ball', 'missing']), loop);
assert.deepEqual(picked(loop.filter((_, i) => i !== 0)), loop.slice(1));
assert.deepEqual(picked(Array(7).fill('starter-sofa')), Array(6).fill('starter-sofa'));
const ballStop = available.find(stop => stop.id === roll.id);
assert.equal(planTrail(playOptions(roll.pet), [ballStop, ballStop]).blocked, 1);
const chase = trail(roll.pet, [roll.id]);
const swat = chase.find(step => step.native.sofaBallRoll);
assert.equal(swat.target, swat.native.sofaBallRoll.ballId);
assert.equal(swat.targetInstanceId, swat.native.sofaBallRoll.sofaId);
const floor = chase.find(step => step.chaseReleasedBall);
assert.ok(Math.abs(floor.native.targetPosition[1] - swat.native.sofaBallRoll.end[1]) < .12);
assert.ok(pathLength([floor.native.path.at(-1), swat.native.sofaBallRoll.end]) < .5);
const moved = moveFurniture(pet, room.nativeWorld, 'starter-ball', {x: 45, y: 50});
assert.ok(moved && JSON.stringify(moved.placedToys) !== JSON.stringify(pet.placedToys));
trail(moved, ['starter-ball']);
assert.equal(moveFurniture(pet, room.nativeWorld, 'missing', {x: 0, y: 0}), undefined);
assert.equal(planTrail(room, [{ ...stopsFor(pet)[0], id: 'missing' }]).blocked, 0);
const turn = placement(pet, room.nativeWorld, 'starter-rug').rotate({ kind: 'decoration', instanceId: 'starter-rug', decorationId: 'carpetTile' });
assert.equal(turn.placedDecorations.find(d => d.instanceId === 'starter-rug').rotationDegrees, 90);
assert.ok(placement(pet, room.nativeWorld, 'starter-ball').suggest().sofa);
for (const item of playBox) {
  const draft = createRoomPlacementDraft({ kind: item.kind, id: item.instanceId }, pet);
  const edit = placement(pet, room.nativeWorld, draft);
  assert.equal(edit.drop({ x: -400, y: -400 }), undefined);
  const hint = edit.suggest();
  assert.ok(hint, item.instanceId);
  const after = playOptions(hint.next).nativeWorld;
  assert.ok(edit.preview(hint.point)?.valid || hint.sofa, item.instanceId+' preview');
  assert.ok(!edit.preview({x:-400,y:-400})?.valid);
  const object = after.objects.find(o => o.instanceId === draft.item.instanceId);
  assert.equal(after.objects.length, room.nativeWorld.objects.length + 1);
  assert.equal(new Set(after.objects.map(o => o.instanceId)).size, after.objects.length);
  assert.ok(object && createRoomPlacementResolver(after).canPlace(object));
  if (['japaneseVase','booksPile','japaneseCup','booksNotebooks','kitchenLoftJar','officePencilHolder'].includes(item.decorationId)) {
    assert.ok(load('@/utils/native-trail-knock').trailKnockable(object));
  } else if (['shelfWood','livingLowTable'].includes(item.decorationId)) {
    assert.ok(load('@/utils/native-cat-shortcuts').catTops(object).length);
  } else {
    assert.ok(stopsFor(hint.next).some(stop => stop.id === object.instanceId), item.instanceId);
    assert.deepEqual(picked([...loop, object.instanceId]), loop, 'Undo removes only the missing instance');
  }
  if (item.toyId === 'blueBall') {
    assert.equal(object.supportId, 'starter-sofa');
    assert.equal(after.objects.find(o => o.instanceId === 'starter-ball').supportId, undefined);
  }
}
assert.equal(JSON.stringify(pet), original);

const rooms = ['welcome', 'pranks', ...ROOM_PACK_IDS];
let visits = 0;
for (const pack of rooms) {
  const apartment = playRoom(pack);
  const stops = stopsFor(apartment);
  if (pack === 'suiteCatPark' || pack === 'suiteCamp') {
    const six = trail(apartment, stops.slice(0, 6).map(stop => stop.id));
    assert.equal(new Set(six.map(beat => beat.stop)).size, 6);
  }
  const post = stops.find(s => s.item.toyId?.startsWith('scratchPost'));
  if (post) assert.ok(trail(apartment, [post.id]).some(step => step.native.scratchingPost));
  for (const tree of stops.filter(s => s.item.decorationId?.startsWith('catTree'))) {
    const visit = trail(apartment, [tree.id]);
    assert.ok(visit.some(step => step.animation === 'lookUp' || step.animation === 'batToy'));
    assert.ok(visit[0].native.distance > 0);
  }
  const options = playOptions(apartment);
  assert.ok(stops.length, pack);
  for (const stop of stops) {
    const label = pack + ' ' + stop.id;
    const route = planTrail(options, [stop]);
    assert.equal(route.blocked, undefined, label);
    assert.ok(route.beats.length && route.beats.every(beat => beat.target === stop.id && !beat.native.blocked), label);
    assert.ok(hasNativeArrived(route.beats.at(-1).native.path.at(-1), options.nativeWorld.home), label);
    visits++;
  }
}
console.log(`Verified ${visits} first stops in ${rooms.length} rooms, repeat visits, six-stop trails, obstacles, placement hints, rotation, framing, landing, swat and safe rearrangement.`);
