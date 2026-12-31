import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { createDefaultGameSave } = load('@/utils/game-storage');
const { fitApartmentToViewport } = load('@/utils/room-pack');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { apartmentObjects, visibleHome } = load('@/utils/apartment-world');
const { buildNativeRoomWorld, projectWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentTrail, trailLens, trailLocation, repairedTrailRest } = load('@/utils/cat-trail/apartment-trail');
const { markerPosition, smoothStroke } = load('@/utils/cat-trail/drawn-trail');
const { trailProps } = load('@/utils/native-trail-knock');

const save = createDefaultGameSave();
let rooms = 0, jumps = 0, drags = 0;
for (const [width, height] of [[288, 318], [360, 460], [716, 695]]) {
  const size = Math.min(width, height);
  const frame = { width, height, sizeScale: roomObjectScale(width) };
  const pet = fitApartmentToViewport(save.pet, frame);
  const before = JSON.stringify(pet);
  const worlds = {};
  for (const { id, onlyWall, backWallEnd, leftWindowEnd, windowSides } of PLAN_ROOMS) {
    rooms++;
    const room = previewHomeRoom(pet, id);
    const world = visibleHome(buildNativeRoomWorld({ ...frame, onlyWall, backWallEnd, leftWindowEnd, windowSides,
      petSize: roomCatSize(width), homeOffset: room.roomPetOffset, bedId: room.bedId, bedOffset: room.roomBedOffset,
      bedScale: room.bedScale, bedRotationDegrees: room.bedRotationDegrees, layerOrder: room.roomLayerOrder,
      decorations: room.placedDecorations, toys: room.placedToys }));
    worlds[id] = world;
    const layout = apartmentObjects({ [id]: world }, id);
    const local = trailProps(world.objects);
    const shifted = trailProps(layout.objects, layout.offset);
    assert.deepEqual([...shifted.keys()], [...local.keys()]);
    const course = apartmentTrail(world, world.home);
    const origin = projectWorld(world.home, width);
    const floor = [[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([x, z]) => projectWorld([x, FLOOR_Y, z], width));
    const routes = floor.map(target => course.plan(undefined, [origin, target], size));
    const first = routes.find(d => d.result.beats.length && !d.result.trimmed);
    assert.ok(first, id + ' has a floor route at ' + width);
    const travel = first.result.beats[0].native;
    assert.deepEqual(travel.path[0], world.home);
    assert.ok(travel.awaitCompletion && travel.gait === 'run' && travel.duration > 0);
    const end = first.result.preview.at(-1);
    const flag = markerPosition(end, size, size / width, false);
    const from = { x: (flag.left + 13 - size / 2) * width / size, y: (flag.top + 13 - size / 2) * width / size };
    const next = course.plan(first, [from, origin], size);
    assert.ok(next.result.beats.length && next.points.length > first.points.length, id + ' extends from flag');
    assert.deepEqual(first.result.beats[0].native, course.plan(undefined, first.points, size).result.beats[0].native);
    const start = travel.path.at(-1);
    const away = apartmentTrail(world, start).plan(undefined, [end, origin], size);
    assert.deepEqual(away.result.beats[0].native.path[0], start);
    for (const marker of course.perches) {
      const tapped = course.plan(undefined, [marker], size);
      const route = tapped.result.beats[0]?.native;
      assert.ok(route && tapped.result.jumps && !tapped.result.trimmed, marker.id + ' should be reachable');
      assert.ok(route.path.at(-1)[1] > FLOOR_Y);
      const resting = route.path.at(-1);
      const removed = { ...world, objects: world.objects.filter(o => o.instanceId !== marker.id) };
      assert.equal(repairedTrailRest(resting, world, removed)[1], FLOOR_Y, marker.id + ' removed under cat');
      assert.equal(repairedTrailRest(resting, world, {...world}), resting);
      const landed = projectWorld(resting, width);
      assert.ok(Math.hypot(landed.x - marker.x, landed.y - marker.y) < 1);
      const descent = course.plan(tapped, [origin], size);
      assert.ok(descent.result.beats[0]?.native.path.at(-1)[1] === FLOOR_Y, marker.id + ' should allow a return');
      jumps++;
    }
    assert.equal(JSON.stringify(pet), before);
  }
  // Every icon should tolerate finger lift-off inside its visible rim,
  // including tall objects which project onto a different floor zone.
  for (const [room, world] of Object.entries(worlds)) {
    const local = apartmentTrail(world, world.home, room, worlds);
    for (const overview of [false, true]) {
      const view = trailLens(room, width, height, overview, width);
      const start = view.show(projectWorld(world.home, width));
      for (const marker of local.perches) {
        const finish = view.show(marker);
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const radius = (i % 2 ? 4 : 2) / view.scale;
          const x = finish.x + radius * Math.cos(angle), y = finish.y + radius * Math.sin(angle);
          const n = Math.max(2, Math.ceil(Math.hypot(x - start.x, y - start.y) * view.scale / 6));
          const stroke = Array.from({length: n + 1}, (_, j) => ({
            x: start.x + (x - start.x) * j / n, y: start.y + (y - start.y) * j / n,
          }));
          const run = local.plan(undefined, smoothStroke(stroke).map(view.read), size, view, overview).result;
          const end = run.preview.at(-1);
          assert.ok(!run.trimmed && run.jumps && end && Math.hypot(end.x-marker.x, end.y-marker.y) < 1,
            [width, overview, marker.id, i, run.jumps, run.trimmed?.length, JSON.stringify(end)].join(' '));
          drags++;
        }
      }
    }
  }
  const course = apartmentTrail(worlds.livingRoom, worlds.livingRoom.home, 'livingRoom', worlds);
  for (const overview of [false, true]) {
    const lens = trailLens('livingRoom', width, height, overview, width);
    for (const marker of course.markers(overview)) {
      const touch = lens.read(lens.show(marker));
      assert.ok(Math.hypot(marker.x - touch.x, marker.y - touch.y) < 1e-6);
    }
  }
  // Real finger loop through the unfurnished floor behind the living room sofa.
  const path = [[222,470],[266,466],[246,475],[229,489],[186,506],[144,492],[104,485],
    [85,464],[82,428],[91,373],[98,308],[108,289],[129,280],[144,301],[149,346],
    [148,397],[145,451],[146,504],[142,545]];
  const lens = trailLens('livingRoom', width, height, false, width);
  const local = path.map(([x, y]) => lens.read({ x: (x - 196) * width / 360, y: (y - 407) * width / 360 }));
  for (const line of [local, local.slice().reverse()]) {
    const run = course.plan(undefined, smoothStroke(line), size, lens).result;
    const native = run.beats[0]?.native;
    console.log('loop', width, native?.distance, native?.duration, run.trimmed?.length, Math.min(...run.preview.map(p => p.y / width)));
    assert.ok(native && native.awaitCompletion && native.distance > 6);
    assert.ok(run.preview.some(p => p.y < -.21 * width), 'follow the stroke past the sofa');
    assert.ok(run.preview.at(-1).y > .1 * width);
    const destination = trailLocation('livingRoom', native.path.at(-1));
    assert.equal(destination.room, native.apartment);
  }
  assert.equal(JSON.stringify(pet), before);
}

assert.ok(jumps >= 12);
console.log('Verified', rooms, 'starter room views including flag extensions, displaced starts and', jumps, 'furniture returns.');

console.log('Verified', drags, 'off-centre icon drags at both zoom levels.');
