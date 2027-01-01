import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { createDefaultGameSave } = load('@/utils/game-storage');
const { createPackLayout, fitApartmentToViewport } = load('@/utils/room-pack');
const { moveRoomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { visibleHome } = load('@/utils/apartment-world');
const { buildNativeRoomWorld, projectWorld, unprojectFloor, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentClearance } = load('@/utils/apartment-route');
const { apartmentTrail, trailLens, trailPan } = load('@/utils/cat-trail/apartment-trail');
const { compactStroke, smoothStroke, trailMarkers } = load('@/utils/cat-trail/drawn-trail');

function makeWorlds(width, height, packs = {}) {
  const frame = { width, height, sizeScale: roomObjectScale(width) };
  const pet = fitApartmentToViewport(createDefaultGameSave().pet, frame);
  return Object.fromEntries(PLAN_ROOMS.map(({ id, onlyWall, backWallEnd, leftWindowEnd, windowSides }) => {
    const room = packs[id] ? createPackLayout(packs[id], frame, id) : previewHomeRoom(pet, id);
    const world = visibleHome(buildNativeRoomWorld({ ...frame, onlyWall, backWallEnd, leftWindowEnd, windowSides,
      petSize: roomCatSize(width), homeOffset: room.roomPetOffset, bedId: room.bedId, bedOffset: room.roomBedOffset,
      bedScale: room.bedScale, bedRotationDegrees: room.bedRotationDegrees, layerOrder: room.roomLayerOrder,
      decorations: room.placedDecorations, toys: room.placedToys }));
    return [id, world];
  }));
}
const worlds = makeWorlds(360, 460);
const { createApartmentRoute } = load('@/utils/cat-trail/apartment-route');
const area = id => PLAN_ROOMS.find(room => room.id === id);
const point = (origin, [x, y, z]) => projectWorld([x - area(origin).x, y, z - area(origin).z], worlds[origin].width);
const place = (id, p) => [p[0] + area(id).x, p[1], p[2] + area(id).z];
const home = id => place(id, worlds[id].home);
const { catMotionSample } = load('@/utils/native-cat-locomotion');
const { clear, free } = apartmentClearance(worlds, worlds.livingRoom.catScale);
const { apartmentRoomAt } = load('@/utils/home-apartment');
const floor = (x, z) => [x, FLOOR_Y, z];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const close = (a, b) => assert.ok(distance(a, b) < 1e-6, a + ' expected ' + b);
const line = (origin, path) => path.map(p => point(origin, p));
const planner = id => createApartmentRoute(worlds, id, worlds[id].home);
// Long, densely sampled lines used to lose their first bends at each
// buffer rollover. Bound the error against the entire original swipe.
for (const scale of [1, .32]) for (const [length, amplitude, period] of [[1201,38,15],[5000,38,15],[3000,14,4]]) {
  const raw = Array.from({length},(_,i) => ({x:i*3/scale, y:amplitude*Math.sin(i/period)/scale}));
  let kept = [];
  for (const p of raw) {
    kept = compactStroke(kept,scale);
    kept.push(p);
  }
  assert.equal(kept[0],raw[0]);
  assert.equal(kept.at(-1),raw.at(-1));
  assert.ok(kept.length <= (length===1201 ? 320 : 1023));
  let j = 1, error = 0;
  for (const p of raw) {
    while (p.x > kept[j].x) j++;
    const a=kept[j-1], b=kept[j];
    const y=a.y+(b.y-a.y)*(p.x-a.x)/(b.x-a.x);
    error=Math.max(error,Math.abs(y-p.y)*scale);
  }
  console.log('Long swipe, scale / samples / retained / maximum error px',scale,raw.length,kept.length,error.toFixed(2));
  assert.ok(error < 2);
}
// A dense extension can exceed the course limit even if neither
// individual stroke fills the buffer. Do not lose a stop on a straight.
{
  const dense = Array.from({length:1400}, (_,x)=>({ x, y:0 }));
  dense[700].strokeStart = true;
  dense[963].id = 'shelf';
  assert.deepEqual(compactStroke(dense,1),[dense[0],dense[699],dense[700],dense[963],dense.at(-1)]);
  const from = floor(5.3,5.1), to = floor(8.1,7.2);
  const id = apartmentRoomAt(from[0],from[2]);
  const start = floor(from[0]-area(id).x,from[2]-area(id).z);
  const course = apartmentTrail(worlds[id],start,id,worlds);
  const lens = trailLens(id,360,460,false,360);
  const samples = Array.from({length:1401},(_,i)=>point(id,from.map((v,k)=>v+(to[k]-v)*i/1400)));
  const first = course.plan(undefined,samples.slice(0,701),360,lens);
  const full = course.plan(first,samples.slice(700),360,lens);
  assert.ok(full.points.some(p=>p.strokeStart) && !full.result.trimmed);
  close(place(id,full.result.beats[0].native.path.at(-1)),to);
  console.log('Verified a dense two-stroke course reaches its last point across room boundaries.');
}
for (const top of [true,false]) {
  const room = 'office', world = worlds[room];
  const course = apartmentTrail(world, world.home, room, worlds);
  const lens = trailLens(room,360,460,false,360,room,top,{ x:3, y:-2 });
  const stroke = points => points.map(([x,y])=>lens.read({x,y}));
  const initial = course.plan(undefined,stroke([[10,10],[40,20],[80,40]]),360,lens);
  const fresh = stroke([[-45,20],[-75,54],[-113,22]]);
  assert.ok(initial.result.beats.length && !initial.result.trimmed);
  assert.deepEqual(course.plan(initial,fresh,360,lens).points,course.plan(undefined,fresh,360,lens).points,
    'a small pan connected unrelated strokes');
}
// Force the previous finish out of view during a new drag. Starting on
// the cat must redraw, and dragging the old flag must still extend.
let redraws = 0, extensions = 0, nearCat = 0, remoteExtensions = 0, scrolledJoins = 0;
const sweep = process.argv.includes('--sweep');
const counts = { inside: 0, trimmed: 0, blocked: 0 };
const releaseTimes = [];
for (const { id } of PLAN_ROOMS) for (const top of [true,false]) {
  const world = worlds[id], course = apartmentTrail(world,world.home,id,worlds);
  const start = trailLens(id,360,460,false,360,id,top);
  const cat = start.show(projectWorld(world.home,360));
  const read = (x,y) => start.read({x:cat.x+x,y:cat.y+y});
  const old = course.plan(undefined,[read(0,0),read(-22,12),read(-60,30)],360,start);
  const flag = old.result.preview.at(-1);
  const nudged = trailLens(id,360,460,false,360,id,top,{x:-1,y:0});
  for (const x of [-120,0,120]) for (const y of [-150,0,150]) {
    const swipe = [0,18,36].map(offset=>start.read({x:x+offset,y}));
    if (gap(swipe[0],flag)<70) continue;
    const joined = view => course.plan(old,swipe,360,view).points.some(p=>p.strokeStart);
    assert.equal(joined(nudged),joined(start),'1 px movement changed the join rule');
  }
  const end = trailLens(id,360,460,false,360,id,top,{x:-460,y:-160});
  assert.ok(Math.abs(start.show(flag).x)<180 && Math.abs(end.show(flag).x)>180);
  for (const [x,y] of [[110,0],[-110,0],[0,110],[0,-110]]) {
    const swipe = [read(0,0),read(x/2,y/2),read(x,y)];
    const redraw = course.plan(old,swipe,360,end,false,start);
    assert.deepEqual(redraw.points,course.plan(undefined,swipe,360,end).points);
    if (id==='office' && x===110) assert.ok(!redraw.detour);
    if (id==='bathroom' && !top && y===-110) assert.ok(redraw.detour,'missing wall detour hint');
    redraws++;
  }
  const longer = course.plan(old,[flag,read(-30,20),read(0,0)],360,end,false,start);
  assert.ok(longer.points.some(p=>p.strokeStart));
  extensions++;
  if (!sweep) continue;
  // After scrolling and Undo the previous flag may still be visible.
  // A continuation offered by the new room's hint must keep that flag.
  const pan = trailPan(start);
  for (const [x,y] of [[-110,0],[110,0],[0,110],[0,-110],[-170,0],[170,0],[0,170],[0,-170]]) {
    const view = pan(undefined,{x,y});
    if (!view?.room || view.room === (old.result.beats[0].native.apartment ?? id)) continue;
    const lens = view.lens, f = lens.show(flag), c = lens.show(projectWorld(world.home,360));
    if (Math.abs(f.x)>180 || Math.abs(f.y)>230 || Math.hypot(f.x,f.y)<60 || Math.hypot(c.x,c.y)<45) continue;
    const swipe = [0,18,36].map(x=>lens.read({x,y:x/3}));
    const next = course.plan(old,swipe,360,lens);
    if (next.result.trimmed || !next.result.beats[0]) continue;
    assert.ok(next.points.some(p=>p.strokeStart),'visible flag dropped after camera crossed a room boundary');
    scrolledJoins++;
  }
  if (id === 'bathroom' && !top) {
    const elbow = Array.from({length:21},(_,i)=>i<10
      ? { x:cat.x+(-150-cat.x)*i/10, y:cat.y }
      : { x:-150, y:cat.y+(199-cat.y)*(i-10)/10 });
    const bend = course.plan(undefined,smoothStroke(elbow).map(start.read),360,start);
    assert.ok(bend.detour && !bend.result.trimmed,'missed the detour inside a right-angle stroke');
  }
  // Return to the cat after visiting a different room. The whole body
  // should be draggable, even if the old flag is off screen. In the
  // destination room, a tiny camera movement must not reset that route.
  const overview = trailLens(id,360,460,true,360,id,top);
  for (const { id: to } of PLAN_ROOMS) {
    if (to === id) continue;
    const prior = course.plan(undefined,[point(id,home(to))],360,overview,true);
    assert.equal(prior.result.beats[0].native.apartment,to);
    const finish = prior.result.preview.at(-1);
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      for (const radius of [15,20]) {
        const swipe = [read(dx*radius,dy*radius),read(40,5),read(80,0)];
        const fresh = course.plan(prior,swipe,360,start);
        assert.ok(!fresh.points.some(p=>p.strokeStart), 'remote flag stole a drag from the cat');
        nearCat++;
      }
      for (const pan of [undefined,{ x:1, y:0 }]) {
        const view = trailLens(id,360,460,false,360,to,top,pan);
        const f = view.show(finish);
        const swipe = [60,78,96].map(r=>view.read({x:f.x+dx*r,y:f.y+dy*r}));
        const next = course.plan(prior,swipe,360,view);
        assert.ok(next.points.some(p=>p.strokeStart), 'tiny pan lost the connection to the flag');
        remoteExtensions++;
      }
    }
  }
  // Replay curved swipes in eight directions, including strokes across
  // the outer walls. Only a destination inside the apartment is required.
  for (let k=0; k<8; k++) for (const offset of [0,35,220,425]) {
    const c=Math.cos(k*Math.PI/4), s=Math.sin(k*Math.PI/4);
    const view=trailLens(id,360,460,false,360,id,top,{x:-c*offset,y:-s*offset});
    const swipe=Array.from({length:22},(_,j)=>{
      const u=(offset+108)*j/21, bend=Math.sin(j*.3)*8;
      return read(c*u-s*bend,s*u+c*bend);
    });
    // Measure the first plan at lift-off, before the comparison below
    // can reuse its cached connections. Keep off-map strokes in the sample.
    const lifted = performance.now();
    const edited=course.plan(old,swipe,360,view,false,start);
    releaseTimes.push(performance.now()-lifted);
    const clean=course.plan(undefined,swipe,360,view);
    assert.deepEqual(edited.points,clean.points);
    assert.deepEqual(edited.result.preview,clean.result.preview);
    const next=course.plan(old,[start.read(start.show(flag)),read(-35,18),read(0,0)],360,view,false,start);
    assert.ok(next.points.some(p=>p.strokeStart));
    const [x,,z]=place(id,unprojectFloor(swipe.at(-1),FLOOR_Y,360));
    if (apartmentRoomAt(x,z)) {
      assert.ok(edited.result.beats.length && !edited.result.trimmed, [id,top,k,offset].join(' '));
      counts.inside++;
    } else if (edited.result.trimmed) counts.trimmed++;
    else {
      assert.equal(edited.result.beats.length,0);
      counts.blocked++;
    }
  }
}
console.log(redraws,'redraws with a hidden finish,',extensions,'intentional extensions from the flag');
if (sweep) {
  console.log(nearCat,'redraws near the cat,',remoteExtensions,'remote extensions with and without a 1 px pan');
  assert.ok(scrolledJoins > 0);
  console.log(scrolledJoins,'visible flag continuations in a scrolled room and a bent detour through a door');
  assert.equal(releaseTimes.length, counts.inside + counts.trimmed + counts.blocked);
  console.log(releaseTimes.length,'redraw and extension pairs,',counts.inside,'inside,',counts.trimmed,'trimmed,',counts.blocked,'blocked');
}
// A sample near the door may still be on the wrong side of the wall.
// Interpolate the actual crossing, even for an uninterrupted straight run.
function crossesDoor(path, door) {
  const axis = door.vertical ? 0 : 2;
  const plane = door.vertical ? door.x : door.z;
  const centre = door.vertical ? door.z : door.x;
  return path.some((b, i) => {
    const a = path[i - 1];
    if (!a || (a[axis] < plane) === (b[axis] < plane)) return false;
    const t = (plane - a[axis]) / (b[axis] - a[axis]);
    const crossing = a[2 - axis] + t * (b[2 - axis] - a[2 - axis]);
    return Math.abs(crossing - centre) < door.width / 2;
  });
}
function verify(result, from, to, start = worlds[from].home) {
  const name = from + ' → ' + to;
  assert.equal(result.blocked, undefined, name);
  assert.equal(result.trimmed, undefined, name);
  assert.equal(result.beats.length, 1, name);
  const { native, position, durationMs } = result.beats[0];
  assert.ok(native.awaitCompletion && native.gait === 'run' && native.duration > 0);
  assert.equal(native.apartment, to);
  assert.equal(native.duration * 1000, durationMs);
  assert.equal(result.jumps, native.legs.filter(leg => leg.kind === 'hop').length);
  assert.ok(gap(result.preview[0], projectWorld(start, worlds[from].width)) < 1e-6);
  assert.ok(gap(result.preview.at(-1), position) < 1e-6);
  assert.ok(gap(position, point(from, place(to, native.apartmentEntry))) < 1e-6);
  close(native.path[0], start);
  close(place(from, native.path.at(-1)), place(to, native.apartmentEntry));
  let prior = start;
  for (const leg of native.legs) {
    assert.notEqual(leg.animation, 'crawl');
    close(leg.path[0], prior);
    prior = leg.path.at(-1);
    assert.ok(leg.duration > 0 && Number.isFinite(leg.duration));
    close(catMotionSample([leg], 0).position, leg.path[0]);
    close(catMotionSample([leg], leg.duration).position, prior);
    if (leg.kind !== 'walk' || leg.supportId) continue;
    assert.equal(leg.gait, 'run');
    assert.equal(leg.paces.length, leg.path.length);
    for (let i = 1; i < leg.path.length; i++) {
      const a = place(from, leg.path[i - 1]), b = place(from, leg.path[i]);
      assert.ok(free(b) && clear(a, b), name + ' collision at ' + b);
    }
  }
  return native.path.map(p => place(from, p));
}

const times = [], live = [], climbs = [];
const before = JSON.stringify(worlds);
for (const { id } of PLAN_ROOMS) {
  const route = planner(id);
  for (const { id: goal } of PLAN_ROOMS) {
    if (goal === id) continue;
    const points = line(id, [home(id), home(goal)]);
    const t = performance.now();
    const result = route.plan(points);
    times.push(performance.now() - t);
    const path = verify(result, id, goal);
    close(path.at(-1), home(goal));
    for (const room of [area(id), area(goal)]) {
      const door = room.door;
      if (door) assert.ok(crossesDoor(path, door), room.id);
    }
    assert.ok(result.beats[0].native.legs.some(l => Math.max(...l.paces) > Math.min(...l.paces)));
  }
}

const dining = planner('diningRoom');
const origin = home('diningRoom');

function between(points, strokeStarts = []) {
  const [x, , z] = points[0], end = points.at(-1);
  const from = apartmentRoomAt(x, z), to = apartmentRoomAt(end[0], end[2]);
  const start = floor(x - area(from).x, z - area(from).z);
  const ink = line(from, points);
  for (const index of strokeStarts) ink[index].strokeStart = true;
  const result = createApartmentRoute(worlds, from, start).plan(ink);
  const path = verify(result, from, to, start);
  close(path.at(-1), end);
  return { path, length: result.beats[0].native.distance, from, to };
}

// Open social areas, the landing and a stroke through a door gap.
// The fifth segment travels through three zones on a single chord.
for (const [x, z, u, v] of [[1.2, 5.1, 2.4, 6], [5.4, 4.4, 7.6, 5.08], [5, 8, 7.8, 9.5],
  [7, 3.35, 7.75, 5.25], [5.3, 5.1, 8.1, 7.2], [5.8, .65, 5.88, -1]]) {
  const a = floor(x, z), b = floor(u, v);
  assert.ok(clear(a, b));
  for (const pair of [[a, b], [b, a]]) {
    const points = Array.from({ length: 19 }, (_, i) => pair[0].map((n, k) => n + (pair[1][k] - n) * i / 18));
    assert.ok(Math.abs(between(points).length - distance(a, b)) < 1e-6);
  }
}

// Diagonal swipes through each wall, including the two pairs of rooms
// with no shared doorway, and the kitchen's short return.
for (const [x, z, u, v] of [[4.1, -.8, 3.7, .7], [.8, 2.4, -1.4, 1.7], [1.4, 9.5, -.8, 10.8],
  [-2, 5.75, -1.4, 7.65], [8.5, 1.2, 7.65, 3.2], [5.8, -1.7, 7.9, -1.1],
  [5.5, .9, 8.2, 1.5], [-1, -.9, .75, -.4], [2, 6.1, 3.2, 7.25]]) {
  const a = floor(x, z), b = floor(u, v);
  assert.ok(!clear(a, b));
  for (const pair of [[a, b], [b, a]]) {
    const { path, from, to, length } = between(pair);
    assert.ok(length > distance(a, b));
    for (const room of [area(from), area(to)]) {
      const door = room.door;
      if (door) assert.ok(crossesDoor(path, door), room.id);
    }
    if (from === 'kitchen' && to === 'kitchen') assert.ok(path.some(p => p[0] > 4.25));
  }
}

// Start close to each jamb, sometimes aiming just outside the opening.
// Keep the exact endpoint on both the inward and the outward journey.
for (const { id, door } of PLAN_ROOMS) {
  if (!door) continue;
  const at = (depth, offset) => door.vertical
    ? floor(door.x + depth, door.z + offset)
    : floor(door.x + offset, door.z + depth);
  // The other side backs onto a second wall with no room for the cat.
  const openSide = id === 'bathroom' ? 1 : -1;
  // After changing rooms the first sample may still hit the old side
  // of the jamb. Compare with resuming directly through the opening.
  for (const direction of [-1, 1]) {
    // The bathroom opens onto a short landing bounded on both sides.
    const side = id === 'bathroom' ? -direction : openSide;
    const offset = id === 'bathroom' ? .55 : .65;
    const join = at(.77 * direction, side * offset);
    const rim = at(.41 * direction, side * (offset + .56));
    const finish = at(-.73 * direction, side * (offset - .06));
    assert.ok(free(join) && free(rim) && free(finish), id + ' fixture');
    const direct = between([join, finish]);
    const points = [join, rim, finish];
    const resumed = between(points, [1]);
    const tapped = between(points, [1, 2]);
    const continuous = between(points);
    assert.ok(crossesDoor(resumed.path, door));
    assert.ok(resumed.length <= direct.length + .01, id + ' doubled back on resuming ' + direction);
    for (const intentional of [tapped, continuous]) {
      assert.ok(intentional.path.some(p => distance(p, rim) < .20), id + ' erased a deliberate bend');
    }
  }
  for (const depth of [.26, .4, .72]) {
    for (const offset of [-.35, .35, openSide * .58, openSide * .72]) {
      const a = at(-depth, offset), b = at(depth, offset * .8);
      assert.ok(free(a) && free(b), id + ' fixture ' + [a, b]);
      for (const pair of [[a, b], [b, a]]) {
        assert.ok(crossesDoor(between(pair).path, door), id + ' ' + pair);
      }
    }
  }
}
console.log('Verified both directions at four doors on room change, separate taps and uninterrupted strokes.');

// The same straight swipe can cross multiple walls. Small tremors in
// overview pixels must not send the cat through an extra doorway.
for (const [x, z, u, v] of [[1.06,10.5,-1.91,3.07], [4.1,-.8,3.7,.7], [.8,2.4,-1.4,1.7],
  [1.4,9.5,-.8,10.8], [-2,5.75,-1.4,7.65], [8.5,1.2,7.65,3.2], [5.8,-1.7,7.9,-1.1]]) {
  for (const pair of [[floor(x,z),floor(u,v)], [floor(u,v),floor(x,z)]]) {
    const from = apartmentRoomAt(pair[0][0], pair[0][2]);
    const start = floor(pair[0][0] - area(from).x, pair[0][2] - area(from).z);
    const course = apartmentTrail(worlds[from], start, from, worlds);
    const lens = trailLens(from, 360, 460, true, 360);
    const [a,b] = line(from, pair).map(lens.show);
    const dx = b.x-a.x, dy = b.y-a.y, len = Math.hypot(dx,dy);
    const direct = course.plan(undefined, [a,b].map(lens.read), 360, lens, true).result.beats[0].native;
    for (const amplitude of [1,1.5,2]) for (const n of [12,25,42]) {
      const stroke = Array.from({length:n+1}, (_,i) => {
        const d = i && i<n ? amplitude*Math.sin(i*1.72)/(lens.scale*len) : 0;
        return lens.read({x:a.x+dx*i/n-d*dy,y:a.y+dy*i/n+d*dx});
      });
      const result = course.plan(undefined, stroke, 360, lens, true).result;
      const travel = result.beats[0]?.native;
      assert.ok(!result.trimmed && travel && travel.distance <= direct.distance+.5,
        [pair,amplitude,n,direct.distance,travel?.distance].join(' '));
      close(travel.path.at(-1),direct.path.at(-1));
    }
  }
}
{
  // From behind the bed a local jump once discarded the rest of the line.
  const from = 'bedroom', a = floor(.96,-4.92), b = floor(.37,-1.52);
  const start = floor(a[0]-area(from).x,a[2]-area(from).z);
  const course = apartmentTrail(worlds[from], start, from, worlds);
  const stroke = Array.from({length:43},(_,i) => point(from, a.map((v,k) => v+(b[k]-v)*i/42)));
  const result = course.plan(undefined,stroke,360).result;
  assert.ok(!result.trimmed && result.beats.length);
  close(place(from,result.beats[0].native.path.at(-1)),b);
}
console.log('Verified 126 shaky overview swipes and a finish beyond the bed.');

// A shelf projects onto the aisle behind it in the apartment overview.
// Extending a third time must keep the original jump, even when the flag
// no longer sits on the shelf and the next target is in a different room.
{
  const suite = makeWorlds(360,453,{ livingRoom:'suiteLiving', diningRoom:'suiteChristmas' });
  const world = suite.livingRoom, markers = trailMarkers(world);
  const perch = model => markers.find(p => p.id === world.objects.find(o => o.modelId === model).instanceId);
  const course = apartmentTrail(world,perch('sofaBlueClassic').at,'livingRoom',suite);
  const lens = trailLens('livingRoom',361,453,true,360);
  // The bookcase is near the furniture placement limit, with an open
  // aisle behind it. The next stop decides which side the cat jumps to.
  const shelf = perch('shelfWood');
  const remote = suite.diningRoom.objects.find(o => o.modelId === 'sofaCreamCloud');
  const sofa = course.markers(true).find(p => p.id === 'diningRoom:' + remote.instanceId);
  const fromShelf = apartmentTrail(world, shelf.at, 'livingRoom', suite);
  for (const topDown of [false, true]) {
    const view = trailLens('livingRoom', 360, 453, false, 360, 'livingRoom', topDown);
    const onTop = course.plan(undefined, [shelf], view.size, view);
    for (const [goal, direction] of [[sofa, -1], [projectWorld(world.home, 360), 1]]) {
      const { result } = course.plan(onTop, [goal], view.size, view);
      assert.ok(!result.trimmed && result.blocked === undefined);
      const route = result.beats[0].native;
      const drop = route.legs.find(leg => leg.animation === 'jumpOff' && leg.supportId === shelf.id);
      assert.ok((drop.path[1][0] - drop.path[0][0]) * direction > 0, 'jump towards the requested side');
      if (goal === sofa) {
        assert.equal(route.legs.at(-1).supportId, sofa.id);
        assert.ok(drop.path[1][0] < -2.32, 'the aisle extends beyond the placement square');
      }
    }
    // A fresh swipe starts on the shelf without a previous stroke or
    // marker IDs. Read the screen samples at the same depth as a finger.
    const overview = trailLens('livingRoom', 360, 453, true, 360, 'livingRoom', topDown);
    const a = overview.show(shelf), b = overview.show(sofa);
    const swipe = Array.from({ length: 16 }, (_, i) => overview.read({
      x: a.x + (b.x - a.x) * i / 15, y: a.y + (b.y - a.y) * i / 15,
    }));
    const { result } = fromShelf.plan(undefined, swipe, overview.size, overview, true);
    const legs = result.beats[0].native.legs;
    assert.equal(legs[0].animation, 'jumpOff');
    assert.ok(legs[0].path[1][0] < shelf.at[0]);
    assert.equal(legs.at(-1).supportId, sofa.id);
  }
  const touches = [[256,430],[177,459],[237,394]];
  let drawing;
  for (const [i,[x,y]] of touches.entries()) {
    const [a,b] = touches[i-1] ?? [x,y];
    const stroke = Array.from({length:i ? 16 : 1},(_,j) => lens.read({
      x:(a+(x-a)*j/15-196.5)/lens.scale, y:(b+(y-b)*j/15-406.5)/lens.scale,
    }));
    drawing = course.plan(drawing,stroke,361,lens,true);
    const first = drawing.result.beats[0].native.legs[0];
    assert.ok(first.kind === 'hop' && first.supportId === perch('shelfWood').id,'lost shelf on stroke '+i);
  }
  assert.ok(!drawing.result.trimmed && drawing.result.beats[0].native.apartment === 'diningRoom');
}
// Starting on the moved shelf, the finger passes the sofa centre just
// before turning back across the shelf on the way to the floor.
{
  const room = 'livingRoom', suite = makeWorlds(360, 453, { livingRoom: 'suiteLiving' });
  const base = suite[room];
  const shelf = base.objects.find(o => o.modelId === 'shelfWood');
  const lamp = base.objects.find(o => o.modelId === 'lampTableCeramic');
  const seat = base.objects.find(o => o.modelId === 'sofaBlueClassic');
  const [x, y, z] = shelf.position;
  const turned = transformRoomObject(shelf, [x + 2.35, y, z + 3.2], shelf.heading + Math.PI / 2);
  const moved = moveRoomSupportGroup(base.objects, shelf, turned, [lamp.instanceId]);
  const world = { ...base, objects: base.objects.map(o => moved.find(p => p.instanceId === o.instanceId) ?? o) };
  const markers = trailMarkers(world);
  const start = markers.find(p => p.id === shelf.instanceId);
  const sofa = markers.find(p => p.id === seat.instanceId);
  const course = apartmentTrail(world, start.at, room, suite);
  const lens = trailLens(room, 360, 453, true, 360);
  const swipe = [[245,457],[242,455],[240,455],[236,451],[234,449],[243,457],[250,464],[257,471],[266,476]];
  const finger = swipe.map(([x, y]) => ({ x: (x - 196.5) / lens.scale, y: (y - 406.5) / lens.scale }));
  const finish = lens.read(finger.at(-1));
  const clean = course.plan(undefined, [start, sofa, finish], lens.size, lens, true).result.beats[0].native;
  const landings = travel => Array.from(travel.legs.filter(leg =>
    leg.kind === 'hop' && leg.path.at(-1)[1] > FLOOR_Y), leg => leg.supportId);
  // The trace can coalesce the first moves before the finger travels 10 px.
  for (const samples of [finger, [finger[0], ...finger.slice(3)]]) {
    const stroke = smoothStroke(samples).map(lens.read);
    const { result } = course.plan(undefined, stroke, lens.size, lens, true);
    assert.ok(!result.trimmed && result.blocked === undefined);
    const travel = result.beats[0].native;
    assert.deepEqual(landings(travel), [sofa.id], 'shelf → sofa → floor');
    assert.deepEqual(travel.path, clean.path, 'no detour under the sofa');
    assert.ok(gap(projectWorld(travel.path.at(-1), 360), finish) < .01);
  }
  const back = course.plan(undefined, [start, sofa, start], lens.size, lens, true).result;
  assert.deepEqual(landings(back.beats[0].native), [sofa.id, start.id], 'lifting on the shelf still returns there');
}

// Lifting under the projected shelf halfway along the aisle must not
// book a climb, then send the cat back through the doorway to continue.
{
  const room = 'livingRoom', lens = trailLens(room, 360, 460, true, 360);
  const aisle = [floor(7.87,5.42), floor(7.64,3.71), floor(7.49,1.51)];
  const start = floor(aisle[0][0]-area(room).x,aisle[0][2]-area(room).z);
  const course = apartmentTrail(worlds[room],start,room,worlds);
  const ink = line(room,aisle);
  const first = course.plan(undefined,ink.slice(0,2),360,lens,true);
  const next = course.plan(first,ink.slice(1),360,lens,true);
  assert.equal(first.result.jumps,0);
  assert.equal(next.result.jumps,0);
  assert.ok(next.result.beats[0].native.distance < 4.1);
  const shelf = course.markers(true).find(p => p.id === 'starter-shelf');
  assert.ok(course.plan(undefined,[shelf],360,lens,true).result.jumps,'shelf still accepts a tap');
}

// The reverse direction ends just inside the projected sofa icon.
{
  const room = 'bathroom', lens = trailLens(room, 360, 460, true, 360);
  const start = floor(7.4-area(room).x,1.6-area(room).z);
  const course = apartmentTrail(worlds[room],start,room,worlds);
  const ink = line(room,[floor(7.4,1.6),floor(7.73,3.92),floor(7.93,5.57)]);
  const first = course.plan(undefined,ink.slice(0,2),360,lens,true);
  const next = course.plan(first,ink.slice(1),360,lens,true);
  assert.equal(next.result.jumps,0);
  assert.ok(next.result.beats[0].native.distance < 4.2);
}
// The office edge used to cause a pivot and ten seconds of shuffling.
// Adjacent floor and doorway sweeps should remain direct in either lens.
for (const overview of [false,true]) {
  const room = 'office', lens = trailLens(room,360,460,overview,360);
  const start = floor(-4.27-area(room).x,7.31-area(room).z);
  const course = apartmentTrail(worlds[room],start,room,worlds);
  const end = floor(-.83,7.36);
  const result = course.plan(undefined,line(room,[floor(-4.27,7.31),end]),360,lens,overview).result;
  assert.ok(!result.jumps && !result.trimmed && result.beats[0].native.duration < 4);
  close(place(room,result.beats[0].native.path.at(-1)),end);
}

// The room graph must not redo the screen's lift-off hit test. Check
// the free aisle projected beneath the sofa, including near misses.
for (const overview of [false,true]) {
  const room = 'bathroom', lens = trailLens(room,360,460,overview,360);
  const start = floor(7.4-area(room).x,1.6-area(room).z);
  const course = apartmentTrail(worlds[room],start,room,worlds);
  const sofa = course.markers(true).find(p => p.id === 'livingRoom:starter-sofa');
  const center = lens.show(sofa);
  const origin = projectWorld(start,360);
  for (const pixels of [3,4,5,6]) {
    const tip = lens.read({x:center.x, y:center.y-pixels/lens.scale});
    const result = course.plan(undefined,[origin,tip],360,lens,overview).result;
    assert.ok(!result.jumps && result.beats[0].native.distance < 5.2, 'sofa captured lift at '+pixels);
  }
  assert.ok(course.plan(undefined,[sofa],360,lens,overview).result.jumps);
}
// A single open shoulder permits a run beside the bedroom wall or
// the built-in cabinet. Check the actual route around both corners.
for (const [begin, end, minDistance, maxTime] of [
  [floor(1.99, .26), floor(3.3, -.41), 6, 7],
  [floor(-4, 4.94), floor(-.78, 3.55), 4.6, 5.5],
]) {
  for (const [a, b] of [[begin, end], [end, begin]]) {
    const from = apartmentRoomAt(a[0], a[2]), to = apartmentRoomAt(b[0], b[2]);
    const start = floor(a[0] - area(from).x, a[2] - area(from).z);
    const result = createApartmentRoute(worlds, from, start).plan(line(from, [a, b]));
    const path = verify(result, from, to, start);
    close(path.at(-1), b);
    const run = result.beats[0].native;
    assert.ok(run.duration < maxTime && run.distance > minDistance, 'wall run: ' + run.duration);
    console.log('Wall run', from, to, run.distance.toFixed(2), 'm', run.duration.toFixed(2), 's');
  }
}

// Brief overshoots of the bedroom, kids' room and kitchen walls used
// to cause 13–16 m detours on a 2–5 m stroke. A joined tap still counts.
for (const line of [
  [[1.4, .8], [2.1, -.3], [3, .7], [3.5, 1.1]],
  [[.8, 1.5], [-.38, 1.9], [-.45, 2.4], [.9, 3.8], [.9, 5.9]],
  [[1, 6.1], [1.7, 6.9], [2.1, 6], [3.8, 5.2]],
]) {
  const points = line.map(([x, z]) => floor(x, z));
  for (const sequence of [points, points.slice().reverse()]) assert.ok(between(sequence).length < 6);
}
// Use the shipping gesture planner, including perspective, not just
// the underlying graph. The landing behind the shelf is open floor.
for (const overview of [false, true]) {
  const swipe = (coords, tap = false) => {
    const pts = coords.map(([x, z]) => floor(x, z));
    const from = apartmentRoomAt(coords[0][0], coords[0][1]);
    const lens = trailLens(from, 360, 460, overview, 360);
    const start = floor(pts[0][0] - area(from).x, pts[0][2] - area(from).z);
    const course = apartmentTrail(worlds[from], start, from, worlds);
    const ink = line(from, pts).map(lens.show).map(lens.read);
    const result = course.plan(undefined, tap ? ink.slice(-1) : ink, 360, lens, overview).result;
    assert.ok(!result.trimmed && !result.jumps && result.beats.length, JSON.stringify(coords));
    return result.beats[0].native.distance;
  };
  for (const past of [.02, .08, .15]) {
    for (const [a,b] of [
      [[1.21,.75],[2.63,-past]], [[-2,5.75],[-3.97,6.55+past]],
      [[.8,1.5],[-past,3.8]], [[1,9],[-past,10.8]], [[5.8,-1.7],[6.65+past,-.7]],
      [[1,6.1],[2.2,6.55+past]],
    ]) assert.ok(swipe([a,b]) < 4, JSON.stringify([a,b]));
  }
  const graze = [[5.81,-1.13],[7.06,-.57],[7.06,-.17],[5.81,.63]];
  for (const stroke of [graze, graze.slice().reverse()]) assert.ok(swipe(stroke) < 4);
  const marker = trailMarkers(worlds.livingRoom).find(p => p.id === 'starter-shelf');
  const projected = place('livingRoom', load('@/utils/native-room-geometry').unprojectFloor(marker, FLOOR_Y, 360));
  const [x,,z] = projected;
  assert.ok(Math.abs(swipe([[x,z-.7],[x,z],[x,z+.9]]) - 1.6) < .001);
  assert.ok(swipe([[5,3.3],[x+.7,z]], true) < 3.3);
}
const join = line('diningRoom', [origin, floor(2.1, -.3), origin]);
join[2].strokeStart = true;
assert.ok(verify(dining.plan(join), 'diningRoom', 'diningRoom').some(p => p[2] < 0));

for (const { id } of PLAN_ROOMS) for (const marker of trailMarkers(worlds[id])) {
  const offset = point('diningRoom', place(id, [0, .9, 0]));
  const goal = { x: offset.x + marker.x, y: offset.y + marker.y };
  const points = [point('diningRoom', origin), goal];
  const t = performance.now();
  const result = dining.plan(points);
  climbs.push(performance.now() - t);
  verify(result, 'diningRoom', id);
  const travel = result.beats[0].native;
  assert.ok(result.jumps && gap(result.preview.at(-1), goal) < .01, marker.id);
  assert.ok(travel.legs.some(l => l.supportId === id + ':' + marker.id));
  const top = travel.apartmentEntry;
  assert.ok(top[1] > FLOOR_Y);
  const back = createApartmentRoute(worlds, id, top).plan([marker, point(id, origin)]);
  assert.ok(back.jumps && back.beats[0].native.legs.some(l => l.animation === 'jumpOff'));
  close(verify(back, id, 'diningRoom', top).at(-1), origin);
  const extended = dining.plan([...points, { ...points[0], strokeStart: true }]);
  assert.ok(extended.jumps >= 2 && extended.preview.some(p => gap(p, goal) < .01));
  close(verify(extended, 'diningRoom', 'diningRoom').at(-1), origin);
  assert.deepEqual(dining.plan(points), result, 'Cached route is stable after extension');
}
assert.ok(climbs.length >= 4);

// The long way round is intentional. Cross the bedroom doorway twice,
// then the landing and the open kitchen, without visiting their spawn points.
const stops = [origin, floor(4.4, -1.6), floor(7.5, 3.1), floor(5.3, 8.6), floor(5.5, 9.2)];
const journey = dining.plan(line('diningRoom', stops));
const path = verify(journey, 'diningRoom', 'kitchen');
let cursor = 0;
for (const stop of stops) {
  cursor = path.findIndex((p, i) => i >= cursor && distance(p, stop) < .2);
  assert.ok(cursor >= 0, 'Lost bend at ' + stop);
}
for (const id of ['bedroom', 'kitchen']) assert.ok(path.every(p => distance(p, home(id)) > .6));

// A broad arc behind the living-room sofa loops around on the kitchen
// side. One sample clips the outer cutaway and lift-off grazes the pillow.
const living = planner('livingRoom');
const loop = [floor(10, 7.6), floor(8, 6), floor(8.55, 3.8), floor(7.4, 3.1),
  floor(5.8, 3.5), floor(4.7, 5.9), floor(6.1, 7.4), floor(8, 8.5), floor(9.9, 8.6)];
const pillow = floor(10.85, 8.36);
assert.ok(!free(pillow) && !free(loop[2]));
for (const sequence of [loop, [...loop].reverse()]) {
  const stroke = line('livingRoom', [home('livingRoom'), ...sequence, pillow]);
  const result = living.plan(stroke);
  const path = verify(result, 'livingRoom', 'livingRoom');
  assert.ok(result.beats[0].native.distance / result.beats[0].native.duration > 1.35);
  const landing = path.findIndex(p => distance(p, loop[3]) < .2);
  const kitchen = path.findIndex(p => apartmentRoomAt(p[0], p[2]) === 'kitchen');
  assert.ok(kitchen > 0 && landing > 0 && (kitchen > landing) === (sequence === loop));
  assert.ok(distance(path.at(-1), pillow) < .55);
  const lens = trailLens('livingRoom', 360, 460, true, 360);
  const course = apartmentTrail(worlds.livingRoom, worlds.livingRoom.home, 'livingRoom', worlds);
  const overview = course.plan(undefined, stroke.map(lens.show).map(lens.read), 360, lens, true);
  const around = verify(overview.result, 'livingRoom', 'livingRoom');
  const far = around.findIndex(p => distance(p, loop[3]) < .5);
  const near = around.findIndex(p => apartmentRoomAt(p[0], p[2]) === 'kitchen');
  assert.ok(near > 0 && far > 0 && (near > far) === (sequence === loop), 'preserve loop direction at overview scale');
}

const sealed = { ...worlds, bedroom: { ...worlds.bedroom, objects: [...worlds.bedroom.objects, {
  modelId: 'sofaA', instanceId: 'blocked-door', solid: true, min: [2.4, 0, 2.45], max: [4.1, 1, 3.25],
}] } };
const blocked = createApartmentRoute(sealed, 'diningRoom', worlds.diningRoom.home);
const rejected = line('diningRoom', [origin, home('bedroom')]);
const failed = blocked.plan(rejected);
assert.equal(failed.blocked, 0);
assert.deepEqual(failed.fault, rejected[1]);
assert.equal(failed.beats.length, 0);
const prefix = line('diningRoom', [origin, floor(5.7, 2), floor(40, 35)]);
const trimmed = dining.plan(prefix);
assert.deepEqual(trimmed.trimmed, prefix.slice(1));
assert.ok(gap(trimmed.preview.at(-1), prefix[1]) < 1e-6);
assert.equal(dining.plan([prefix[0], { x: NaN, y: 1 }]).beats.length, 0);
assert.equal(createApartmentRoute({}, 'diningRoom', worlds.diningRoom.home).plan(prefix).beats.length, 0);

// Lift at successively longer prefixes instead of replaying one cached
// result. Use a generous guard against unbounded regressions.
const wave = [origin, ...Array.from({ length: 96 }, (_, i) => {
  const t = (i + 1) / 96;
  return floor(2.55 + 3.1 * Math.sin(Math.PI * .72 * t), 2.55 + 7.5 * t);
})];
const stroke = line('diningRoom', wave);
for (let i = 2; i <= stroke.length; i++) {
  const t = performance.now();
  const result = dining.plan(stroke.slice(0, i));
  live.push(performance.now() - t);
  assert.ok(!result.trimmed && result.beats.length === 1);
}
const run = dining.plan(stroke);
const curve = verify(run, 'diningRoom', 'kitchen');
assert.ok(run.beats[0].native.distance / run.beats[0].native.duration > 1.65);
for (const p of wave) assert.ok(curve.some(q => distance(p, q) < .2), 'Lost the drawn curve');
assert.equal(before, JSON.stringify(worlds));
const quantile = (a, fraction) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * fraction)];
assert.ok(quantile(live, .95) < 100);
console.log('Verified', times.length, 'room pairs,', climbs.length, 'landings and returns, doors, curves, loops and blocked routes.');
for (const [label, durations] of [['Floor', times], ['Furniture', climbs], ['Growing stroke', live], ['Release', releaseTimes]]) {
  if (!durations.length) continue;
  console.log(label, 'p50', quantile(durations, .5).toFixed(2), 'p95', quantile(durations, .95).toFixed(2),
    'max', Math.max(...durations).toFixed(2), 'ms in Node');
}
