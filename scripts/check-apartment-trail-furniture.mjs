import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { apartmentObjects, trailCameraAt, roomOffset, APARTMENT_ORIGIN, translated } = load('@/utils/apartment-world');
const { catMotionSample } = load('@/utils/native-cat-locomotion');
const { effectBounds, effectInView } = load('@/utils/native-room-camera');
const { cullFurniture } = load('@/utils/native-furniture-detail');
const { isWindowLightSource } = load('@/utils/native-window-light');
const { projectWorld, unprojectFloor, FLOOR_Y } = load('@/utils/native-room-world');
const { chairParts } = load('@/utils/cat-trail/underpass');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { smoothStroke, trailMap, trailRoom } = load('@/utils/cat-trail/drawn-trail');
const { catFlightClear } = load('@/utils/native-cat-clearance');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');
const { moveRoomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { apartmentClearance } = load('@/utils/apartment-route');

const origin = PLAN_ROOMS.find(r => r.id === 'livingRoom');
const global = p => [p[0] + origin.x, p[1], p[2] + origin.z];
const times = [];
let tested = 0;
let crossings = 0;
for (const [width, height] of [[360, 453], [288, 318], [716, 695]]) {
  const frame = { width, height, sizeScale: roomObjectScale(width) };
  const rooms = apartmentTestWorlds(load, frame);
  const base = rooms.livingRoom;
  if (width === 360) {
    const first = trailRoom(base, false), again = trailRoom(base, false);
    assert.equal(first.perches, again.perches);
    assert.equal(first.map.world, again.map.world);
    assert.notEqual(first.map, again.map, 'Search state belongs to one drawing');
    assert.notEqual(first.map.world, trailRoom(base, true).map.world, 'Office clearance is independent');
    const changed = { ...base, objects: base.objects.filter(o => o.instanceId !== first.perches[0].id) };
    assert.ok(!trailRoom(changed, false).perches.some(p => p.id === first.perches[0].id));
    checkApartmentCrossings(rooms, width, height);
    // Activity seats are independent of the trail markers. A new trail
    // must keep its first footfall even when it leaves the room immediately.
    for (const [id, model] of [
      ['bedroom', 'bedroomDoubleBed'], ['kidsRoom', 'kidsCottageBed'],
      ['office', 'chairOfficeMain'], ['diningRoom', 'kitchenChairUpholstered'],
      ['kitchen', 'kitchenModernIslandSage'], ['livingRoom', 'sofaBlueClassic'],
    ]) {
      const room = rooms[id], seat = room.objects.find(o => o.modelId === model).seat;
      const course = apartmentTrail(room, seat, id, rooms);
      const other = id === 'livingRoom' ? 'bedroom' : 'livingRoom';
      const goal = course.markers(true).find(p => p.room === other);
      for (const target of [projectWorld(room.home, width), goal]) {
        const { result } = course.plan(undefined, [target], width, undefined, target === goal);
        const run = result.beats[0]?.native;
        assert.ok(run && !result.trimmed && result.blocked === undefined, model);
        assert.deepEqual(run.path[0], seat, model);
        assert.equal(run.apartment, target === goal ? other : id, model);
        assert.ok(run.legs.some(l => l.animation === 'jumpOff'), model);
      }
    }
  }
  const bookcase = base.objects.find(o => o.modelId === 'shelfWood');
  const lamp = base.objects.find(o => o.modelId === 'lampTableCeramic');
  const sofa = base.objects.find(o => o.modelId === 'sofaBlueClassic');
  const resolver = createRoomPlacementResolver(base, [bookcase.instanceId, lamp.instanceId]);
  let layouts = 0;
  for (const [x, z, turn] of [[0, 0, 0], [.35, 0, 0], [1, 0, 0], [1.65, 0, 0], [2, .35, 1], [2.4, .45, 2],
    [2.9, .7, 1], [2.35, 3.2, 1], [3, 3.35, 2], [1, 3.25, 3], [.35, 0, 2]]) {
    const [u, y, v] = bookcase.position;
    const candidate = transformRoomObject(bookcase, [u + x, y, v + z], bookcase.heading + turn * Math.PI / 2);
    if (x && !resolver.canPlace(candidate)) continue;
    const moved = moveRoomSupportGroup(base.objects, bookcase, candidate, [lamp.instanceId]);
    const world = x ? { ...base, objects: base.objects.map(o => moved.find(p => p.instanceId === o.instanceId) ?? o) } : base;
    const worlds = { ...rooms, livingRoom: world };
    const { free, clear } = apartmentClearance(worlds, world.catScale);
    if (!free(global(world.home))) continue;
    const course = apartmentTrail(world, world.home, 'livingRoom', worlds);
    const solid = trailMap(world).world;
    const [a, b] = [sofa, bookcase].map(o => course.perches.find(p => p.id === o.instanceId));
    const label = [width, x, z, turn].join('/');
    assert.ok(a && b, 'missing landing ' + label);
    layouts++;
    // Drag through the visible body, missing the arrow. Use raw screen
    // samples both at rest and after the camera has moved.
    for (const top of [false, true]) {
      const view = trailLens('livingRoom', width, height, false, width, 'livingRoom', top,
        x ? { x: width*.04, y: -width*.03 } : undefined);
      function cross(pair, pad, name) {
        for (const [from,to] of [pair, pair.slice().reverse()]) for (const n of [1, 21]) {
          const finger = Array.from({length: n + 1}, (_,i) => ({
            x: from.x + (to.x-from.x)*i/n, y: from.y + (to.y-from.y)*i/n,
          }));
          const { result } = course.plan(undefined, smoothStroke(finger).map(view.read), view.size, view);
          const legs = result.beats[0]?.native.legs ?? [];
          const landings = legs.filter(l => l.kind === 'hop' && l.supportId === pad.id && l.path.at(-1)[1] > FLOOR_Y);
          const info = [label, name, top, n, from.x, to.x].join(' ');
          assert.ok(!result.trimmed && result.blocked === undefined, info);
          assert.equal(landings.length, 1, info);
          assert.equal(legs.at(-1).path.at(-1)[1], FLOOR_Y, info);
          crossings++;
        }
      }
      if (!x && !top) {
        const pixel = ([u,v]) => ({ x: (u-328)*width/600, y: (v-419)*width/600 });
        cross([[236,287],[377,377]].map(pixel), b, 'reported diagonal');
        const aisle = [[236,264],[377,270]].map(pixel).map(view.read);
        assert.equal(course.plan(undefined, aisle, view.size, view).result.jumps, 0, 'behind the shelf');
        assert.equal(course.plan(undefined, [pixel([430,432])].map(view.read), view.size, view).result.jumps, 0);
      }
      if (x === 2.35 || x === 3 || !x) {
        for (const [obj, pad] of [[candidate,b], [sofa,a]]) {
          const y = (FLOOR_Y + pad.surfaceY)/2;
          const p = view.show({ ...projectWorld([(obj.min[0]+obj.max[0])/2,y,(obj.min[2]+obj.max[2])/2],width), surfaceY:y });
          const span = width * (obj === sofa ? .20 : .122);
          cross([{ x:p.x-span, y:p.y }, { x:p.x+span, y:p.y }], pad, obj.modelId);
        }
      }
    }
    for (const overview of [false, true]) {
      const lens = trailLens('livingRoom', width, height, overview, width);
      const samples = (p, q, count) => Array.from({length: count}, (_, i) => ({
        x:p.x + (q.x - p.x) * i / count, y:p.y + (q.y - p.y) * i / count,
      }));
      const start = lens.show(projectWorld(world.home, width));
      const first = lens.show(a), last = lens.show(b);
      const plan = (pts, prev) => {
        const t = performance.now();
        const d = course.plan(prev, smoothStroke(pts).map(lens.read), Math.min(width, height), lens, overview);
        times.push(performance.now() - t);
        return d;
      };
      const one = plan([first]);
      const raised = apartmentTrail(world, a.at, 'livingRoom', worlds);
      const fromSofa = pts => raised.plan(undefined, smoothStroke(pts).map(lens.read), lens.size, lens, overview).result;
      const tapped = fromSofa([last]);
      const swiped = fromSofa([first, last]);
      assert.ok(!tapped.trimmed && !swiped.trimmed && swiped.jumps > 0, label + ' raised');
      assert.deepEqual(swiped.beats[0].native.path, tapped.beats[0].native.path, label + ' reopened swipe vs tap');
      tested += 2;
      const run = (d, mode) => {
        const { result } = d, travel = result.beats[0]?.native;
        const name = [label, overview, mode].join(' ');
        assert.ok(travel && !result.trimmed && result.blocked === undefined, name);
        const legs = travel.legs;
        const onSofa = legs.findIndex(l => l.kind === 'hop' && l.supportId === a.id && l.path.at(-1)[1] > FLOOR_Y);
        const onShelf = legs.findIndex(l => l.kind === 'hop' && l.supportId === b.id && l.path.at(-1)[1] > FLOOR_Y);
        assert.ok(onSofa >= 0 && onShelf > onSofa, name + ' lost a landing');
        assert.ok(Math.hypot(...travel.path.at(-1).map((v, k) => v - b.at[k])) < 1e-5, name + ' stale finish');
        for (const l of legs) {
          if (l.kind === 'hop') assert.ok(catFlightClear(l.path[0], l.path.at(-1), l.arcHeight, solid, true), name + ' flight');
          else if (!l.supportId) for (let i=1;i<l.path.length;i++)
            assert.ok(clear(global(l.path[i-1]), global(l.path[i])), name + ' floor');
        }
        if (!x) assert.ok(result.jumps === 2 && travel.duration < 9, name + ' took ' + travel.duration);
        tested++;
      };
      const tap = plan([last], one);
      run(tap, 'tap');
      if (!x && width === 360 && !overview) for (const fps of [15, 60])
        checkCameraFollow(worlds, tap.result.beats[0].native, lens, width, height, fps);
      const loop = plan([...samples(start, first, 8), ...samples(first, last, 8), ...samples(last, start, 8), start]);
      const trip = loop.result.beats[0]?.native;
      const touches = trip?.legs.filter(leg => leg.kind === 'hop' && leg.path.at(-1)[1] > FLOOR_Y)
        .map(leg => leg.supportId);
      assert.ok(trip && !loop.result.trimmed && touches.indexOf(a.id) >= 0 &&
        touches.indexOf(b.id) > touches.indexOf(a.id), label + ' loop ' + overview + ' ' + JSON.stringify(touches));
      assert.ok(Math.hypot(...trip.path.at(-1).map((v, k) => v - world.home[k])) < 1e-5, label + ' loop finish');
      tested++;
      if (!x && width === 360 && !overview) {
        const reopen = (pad, swipe) => apartmentTrail(world, pad.at, 'livingRoom', worlds).plan(undefined,
          smoothStroke(swipe.map(([x, y]) => ({ x: x - 196.5, y: y - 406.5 }))).map(lens.read), width, lens).result;
        for (const y of [354, 356, 357, 360]) {
          const transfer = reopen(a, [[128,394],[158,y],[203,330]]);
          assert.equal(transfer.jumps, 1, 'direct from sofa at ' + y);
          assert.ok(!transfer.trimmed && transfer.beats[0].native.legs.every(leg => leg.path.at(-1)[1] > FLOOR_Y));
          tested++;
        }
        const back = reopen(b, [[203,330],[128,394],[222,472]]);
        assert.ok(!back.trimmed && back.beats[0].native.legs.some(leg => leg.supportId === a.id));
        assert.equal(back.jumps, 2, 'shelf to sofa to floor');
        tested++;
        const noise = reopen(a, [[128,394],[158,357],[164,355],[203,330]]);
        assert.equal(noise.jumps, 1, 'no dropped landing after short jitter');
        tested++;
        for (const swipe of [
          [[223,468],[207,455],[190,440],[174,429],[155,418],[135,402],[147,389],[163,371],[181,352],[198,336],[203,330]],
          [[223,468],[155,418],[142,400],[163,371],[196,339]],
          [[132,399],[143,384],[188,338]],
        ]) run(plan(swipe.map(([x, y]) => ({ x: x - 196.5, y: y - 406.5 }))), 'phone swipe ' + swipe.length);
      }
      if (!overview && (x === 2.35 || x === 3)) {
        const reverse = apartmentTrail(world, b.at, 'livingRoom', worlds).plan(undefined,
          smoothStroke([...samples(last, first, 3), ...samples(first, start, 3), start]).map(lens.read), lens.size, lens).result;
        assert.ok(!reverse.trimmed && reverse.beats[0].native.legs.every(leg =>
          leg.supportId !== b.id || leg.kind !== 'hop' || leg.path.at(-1)[1] <= FLOOR_Y), label + ' returned to starting shelf');
        tested++;
      }
      run(plan([...samples(first, last, 17), last], one), 'extend');
      for (const count of [4, 17]) {
        const miss = (overview ? 1 : 4) / lens.scale;
        const via = { x: first.x + miss, y: first.y };
        run(plan([...samples(start, via, count), ...samples(via, last, count), last]), 'continuous ' + count);
      }
    }
  }
  console.log(width, layouts, 'layouts');
  assert.ok(layouts >= 4);
}
times.sort((a,b) => a-b);
console.log(crossings, 'body crossings in the two camera views');
console.log(tested, 'sofa and shelf runs, p95', times[Math.floor(.95*times.length)].toFixed(2), 'ms in Node');

function checkApartmentCrossings(rooms, width, height) {
  const { free } = apartmentClearance(rooms, rooms.livingRoom.catScale);
  let behind = 0, island = 0, longestIslandRoute = 0;
  let total = 0, shortened = 0, freeEnds = 0;
  let releases = 0, overviewHits = 0, offsets = 0, approaches = 0, longSwipes = 0;
  const living = rooms.livingRoom;
  const across = apartmentTrail(living, living.home, 'livingRoom', rooms);
  for (const { id, x, z } of PLAN_ROOMS) {
    const world = rooms[id], course = apartmentTrail(world, world.home, id, rooms);
    // A landing arrow and a body hit can describe the same visit. Do not
    // throw away the next landing if one transfer has to be retried.
    for (const [room, top, start, end, model] of [
      ['kidsRoom', false, [111,209], [336,225], 'deskWoodA'],
      ['bedroom', true, [348,260], [46,170], 'bedroomDoubleBed'],
    ]) {
      if (room !== id) continue;
      const lens = trailLens(id, width, height, false, width, id, top);
      const pixels = Array.from({length:25}, (_,i) => ({
        x:start[0]-width/2+(end[0]-start[0])*i/24, y:start[1]-height/2+(end[1]-start[1])*i/24,
      }));
      const { result } = course.plan(undefined, smoothStroke(pixels).map(lens.read), width, lens);
      const target = world.objects.find(o => o.modelId === model);
      assert.ok(!result.trimmed && result.beats[0]?.native.legs.some(l => l.supportId === target.instanceId), model);
    }
    for (const pad of course.perches) {
      const object = world.objects.find(o => o.instanceId === pad.id);
      if (object.wallAxis !== undefined) continue;
      const { min, max } = object;
      // The island's long axis projects in the opposite direction. Starting
      // on the cat's body instead of its feet used to miss this in overview.
      const alongZ = object.modelId === 'kitchenModernIslandSage';
      if (alongZ || ['shelfWood','sofaBlueClassic','kidsCottageBed'].includes(object.modelId)) {
        const axis = alongZ ? 2 : 0;
        const xMid = (min[0]+max[0])/2, zMid = (min[2]+max[2])/2;
        const floorAt = u => alongZ ? [xMid,FLOOR_Y,u] : [u,FLOOR_Y,zMid];
        const clear = p => free([x+p[0], FLOOR_Y, z+p[2]]);
        for (const before of [.35,.55,.8]) {
          const start = floorAt(min[axis]-before);
          if (!clear(start)) continue;
          const fromCat = apartmentTrail(world,start,id,rooms);
          for (const after of [.35,.7,1.1]) for (const overview of [false,true]) {
            const end = floorAt(max[axis]+after);
            if (!clear(end)) continue;
            const lens = trailLens(id,width,height,overview,width,id,false);
            const project = p => lens.show({...projectWorld(p,width),surfaceY:p[1]});
            const feet = project(start), body = project([start[0],FLOOR_Y+.3,start[2]]);
            const top = project([xMid,pad.surfaceY,zMid]), tip = project(end);
            for (const line of [[feet,tip],[body,tip],[feet,top,tip]]) {
              let seed = 7;
              const jitter = () => ((seed=seed*16807%2147483647)/2147483647-.5)*2/lens.scale;
              const stroke = [line[0]];
              for (let i=1; i<line.length; i++) for (let j=1; j<=12; j++) {
                const a = line[i-1], b = line[i];
                stroke.push({x:a.x+(b.x-a.x)*j/12+jitter(),y:a.y+(b.y-a.y)*j/12+jitter()});
              }
              stroke[stroke.length-1] = tip;
              const {result} = fromCat.plan(undefined,smoothStroke(stroke).map(lens.read),lens.size,lens,overview);
              assert.ok(result.beats[0]?.native.legs.some(l => l.kind==='hop' && l.supportId===pad.id &&
                l.path.at(-1)[1]>FLOOR_Y+.05), [object.modelId,before,after,overview,line.length].join(' '));
              if (alongZ) {
                island++;
                let distance = 0;
                for (const { path } of result.beats[0].native.legs) {
                  for (let k=1; k<path.length; k++)
                    distance += Math.hypot(path[k][0]-path[k-1][0],path[k][2]-path[k-1][2]);
                }
                longestIslandRoute = Math.max(longestIslandRoute, distance / (end[axis]-start[axis]));
              }
              else behind++;
            }
          }
        }
      }
      // On open desks aim through the top board, leaving the tunnel alone.
      const y = chairParts(object) ? pad.surfaceY - .05 : (FLOOR_Y + pad.surfaceY)/2;
      const center = projectWorld([(min[0]+max[0])/2,y,(min[2]+max[2])/2],width);
      const span = Math.max(.13, (max[0]-min[0]+max[2]-min[2])*.061)*width;
      for (const top of [false,true]) {
        const view = trailLens(id, width, height, false, width, id, top);
        const p = view.show({ ...center, surfaceY:y });
        const check = (lens, finger, overview, kind) => {
          const { result } = course.plan(undefined, smoothStroke(finger).map(lens.read), lens.size, lens, overview);
          const legs = result.beats[0]?.native.legs ?? [];
          assert.ok(legs.some(l => l.kind === 'hop' && l.supportId === pad.id && l.path.at(-1)[1] > FLOOR_Y),
            [id, object.modelId, top, kind].join(' '));
        };
        const overview = trailLens(id, width, height, true, width, id, top);
        const q = overview.show({ ...center, surfaceY:y });
        if (object.modelId === 'kitchenModernIslandSage') {
          // Both ends are clear floor beside the narrow dimension.
          // In the overhead projection they can appear inside the body.
          for (const lens of [view, overview]) for (const margin of [.35,.4,.45]) {
            const edge = x => lens.show(projectWorld([x,FLOOR_Y,(min[2]+max[2])/2],width));
            const a = edge(min[0]-margin), b = edge(max[0]+margin);
            const line = Array.from({length:21},(_,i) => ({
              x:a.x+(b.x-a.x)*i/20, y:a.y+(b.y-a.y)*i/20,
            }));
            for (const points of [line, line.slice().reverse()])
              check(lens, points, lens === overview, 'short side ' + margin);
          }
        }
        // Distances are in display points, independent of overview zoom.
        for (const length of [60, 90, 120]) {
          const angle = length * Math.PI / 180;
          check(overview, Array.from({length:21},(_,i) => {
            const r = (i/20-.5)*length/overview.scale;
            return { x:q.x+r*Math.cos(angle), y:q.y+r*Math.sin(angle) };
          }), true, 'long crossing ' + length);
          longSwipes++;
        }
        if (id !== 'livingRoom') {
          const lens = trailLens('livingRoom', width, height, true, width, 'livingRoom', top);
          const cat = lens.show(projectWorld(living.home,width));
          const body = lens.show({ ...projectWorld([(min[0]+max[0])/2+x-origin.x,y,(min[2]+max[2])/2+z-origin.z],width), surfaceY:y });
          const dx = body.x-cat.x, dy = body.y-cat.y;
          for (const past of [0,12,40]) {
            const reach = 1 + past/(lens.scale*Math.hypot(dx,dy));
            const finger = Array.from({length:21},(_,i) => ({x:cat.x+dx*reach*i/20,y:cat.y+dy*reach*i/20}));
            const { result } = across.plan(undefined, smoothStroke(finger).map(lens.read), lens.size, lens, true);
            assert.ok(result.beats[0]?.native.legs.some(l => l.kind === 'hop' &&
              l.supportId === id+':'+pad.id && l.path.at(-1)[1] > FLOOR_Y), [id,object.modelId,top,past].join(' '));
            longSwipes++;
          }
        }
        const start = overview.show(projectWorld(world.home, width));
        const d = Math.hypot(q.x-start.x,q.y-start.y);
        if (d >= .9*span) {
          const to = { x:q.x+(q.x-start.x)*span/d, y:q.y+(q.y-start.y)*span/d };
          check(overview, Array.from({length:21},(_,i) => ({
            x:start.x+(to.x-start.x)*i/20, y:start.y+(to.y-start.y)*i/20,
          })), true, 'overview from cat');
          approaches++;
        }
        for (let j = 0; j < 8; j++) {
          const a = j*Math.PI/4;
          check(view, Array.from({length:7},(_,i) => ({
            x:p.x+(i/6-1)*Math.cos(a)*span, y:p.y+(i/6-1)*Math.sin(a)*span,
          })), false, 'lift on body');
          releases++;
        }
        const edge = view.show({...projectWorld([max[0], y, min[2]],width),surfaceY:y});
        for (const side of [-1,1]) {
          const x = p.x + side*.45*(edge.x-p.x);
          check(view, [{x,y:p.y-span},{x,y:p.y+span}], false, 'off centre');
          offsets++;
        }
        for (let j = 0; j < 12; j++) {
          const angle = j*Math.PI/6;
          const finger = Array.from({length:13}, (_,i) => ({
            x:p.x + (i/6-1)*Math.cos(angle)*span, y:p.y + (i/6-1)*Math.sin(angle)*span,
          }));
          const tip = finger.at(-1);
          if (j % 2 === 0) {
            check(overview, finger.map(t => ({x:t.x-p.x+q.x, y:t.y-p.y+q.y})), true, 'overview crossing');
            overviewHits++;
          }
          if (Math.abs(tip.x)>width/2 || Math.abs(tip.y)>height/2) continue;
          const stroke = smoothStroke(finger).map(view.read);
          const { result } = course.plan(undefined, stroke, view.size, view);
          const legs = result.beats[0]?.native.legs ?? [];
          const label = [id, object.modelId, top, j].join(' ');
          assert.ok(legs.some(l => l.kind==='hop' && l.supportId===pad.id && l.path.at(-1)[1]>FLOOR_Y), label);
          const [u,,v] = unprojectFloor(stroke.at(-1), FLOOR_Y, width);
          if (free([x+u, FLOOR_Y, z+v])) {
            assert.ok(!result.trimmed, label+' lost an open finish');
            freeEnds++;
          }
          if (result.trimmed) shortened++;
          total++;
        }
      }
    }
  }
  assert.ok(total >= 432 && freeEnds > 160);
  assert.ok(behind >= 84);
  assert.ok(island >= 18);
  console.log('Longest island approach and exit / direct floor distance', longestIslandRoute.toFixed(2));
  assert.ok(longestIslandRoute <= 2.5, 'unnecessary tour around the island');
  console.log(behind, 'noisy side-view drags from behind furniture plus', island, 'across the kitchen island');
  console.log(longSwipes, 'long overview swipes including approaches from other rooms');
  console.log(releases, 'body releases,', offsets, 'off-centre sweeps,', overviewHits, 'overview crossings,', approaches, 'from cat');
  console.log(total, 'crossings reached the requested furniture,', freeEnds, 'open ends,', shortened, 'blocked exits shortened');
}

// Replay the real sofa-to-shelf trajectory using the same padded culling
// cadence as the renderer. Count shared item reads, not elapsed time in V8.
function checkCameraFollow(worlds, travel, lens, width, height, fps) {
  const { objects, offset } = apartmentObjects(worlds, 'livingRoom');
  const boxes = objects.filter(o => !o.movable).map(effectBounds);
  const windows = objects.filter(o => isWindowLightSource(o.modelId)).map(effectBounds);
  const shift = roomOffset(APARTMENT_ORIGIN, 'livingRoom', width * lens.zoom);
  const start = { x: lens.x + shift.x, y: lens.y + shift.y, scale: lens.zoom };
  const attached = boxes.map(() => true);
  let reads = 0, passes = 0, panes = 0, samples = 0;
  const items = boxes.map((bounds, id) => ({
    get bounds() { reads++; return bounds; },
    asset: { isValid: true, id },
    visible: { value: true },
  }));
  const scene = {
    addAssetEntities({ id }) { assert.equal(attached[id], false); attached[id] = true; },
    removeAssetEntities({ id }) { assert.equal(attached[id], true); attached[id] = false; },
  };
  let camera, last, cache;
  for (let i = 0; i <= Math.ceil(travel.duration * fps); i++) {
    const position = catMotionSample(travel.legs, Math.min(i / fps, travel.duration)).position;
    camera = trailCameraAt(camera, travel.duration, start, translated(position, offset), width, height, 1 / fps, false);
    const view = { ...camera.frame, width, height };
    samples++;
    panes += windows.filter(b => effectInView(b, view)).length;
    if (last && last.scale === view.scale && Math.abs(last.x - view.x) <= .025 * width &&
        Math.abs(last.y - view.y) <= .025 * height) continue;
    passes++;
    last = view;
    cache = cullFurniture(scene, items, view, false, cache);
    assert.deepEqual(attached, boxes.map(b => effectInView(b, view)), 'Exact draw list at each cull');
  }
  assert.ok(passes > 10 && reads === boxes.length);
  console.log(`Seven-room ${travel.duration.toFixed(2)}s follow at ${fps} Hz: ${passes} culls, ${reads} shared bounds reads vs ${passes * boxes.length}, ${(panes/samples).toFixed(2)}/${windows.length} panes in view on average.`);
  // The replacement occupies a previously hidden slot. A registry change
  // must reconcile its real native visibility even at an unchanged lens.
  const hidden = attached.indexOf(false);
  assert.ok(hidden >= 0);
  attached[hidden] = true;
  items[hidden].visible.value = true;
  const replaced = cullFurniture(scene, items, last, false, cache, 1);
  assert.equal(attached[hidden], false);
  assert.equal(cullFurniture(scene, [], last, true, replaced, 1).mask, '', 'Closing a trail can unload the entire registry');
}
