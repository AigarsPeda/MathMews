import assert from 'node:assert/strict';
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { createDefaultGameSave } = load('@/utils/game-storage');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { fitApartmentToViewport } = load('@/utils/room-pack');
const { roomObjectScale } = load('@/constants/room-scale');
const { moveRoomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { apartmentTrail, trailStartHeading, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { chairPassages } = load('@/utils/cat-trail/underpass');
const { catLandingPoints } = load('@/utils/native-cat-shortcuts');
const { findFurniturePerch } = load('@/utils/native-room-world');
const { saveTrailRoute, readTrailRoute, isSavedTrailRoute } = load('@/utils/cat-trail/saved-trail');
const { trailLibrary } = load('@/utils/cat-trail/trail-library');
const { trailKeys, TRAIL_LIMIT } = load('@/utils/cat-trail/trail-keys');
const { clearAccountGameArchives } = load('@/services/cloud-save/account-game');
const storage = load('@react-native-async-storage/async-storage');
const { apartmentOffset, apartmentObjects, translated } = load('@/utils/apartment-world');
const { householdFloor } = load('@/utils/household');
const { catTrailDetour } = load('@/utils/native-cat-traffic');
const { trailRoom } = load('@/utils/cat-trail/drawn-trail');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { projectWorld, FLOOR_Y } = load('@/utils/native-room-geometry');
const { catMotionSample, catPathCosts } = load('@/utils/native-cat-locomotion');

function furnished(width, extra) {
  const frame = { width, height: 460, sizeScale: roomObjectScale(width) };
  const pet = fitApartmentToViewport(createDefaultGameSave().pet, frame);
  return apartmentTestWorlds(load, frame, id => {
    const room = previewHomeRoom(pet,id);
    if (!extra || id !== 'livingRoom') return room;
    return { ...room, placedDecorations: [...room.placedDecorations.filter(d=>d.instanceId!=='bed'),extra] };
  });
}
const gap = (p,q) => Math.hypot(...p.map((v,i) => v-q[i]));
const worlds = furnished(360);
const make = (rooms,id,from = rooms[id].home) => apartmentTrail(rooms[id],from,id,rooms);
const original = make(worlds,'kitchen');
assert.equal(original.replay({points:[],result:{beats:[],blocked:0}},worlds.livingRoom.home),undefined);
const tap = (drawing,id) => original.plan(drawing,[original.markers(true).find(m=>m.id==='livingRoom:starter-'+id)],360,undefined,true);
const sofa = tap(undefined,'sofa');
const shelf = tap(sofa,'shelf');
const saved = JSON.parse(JSON.stringify(saveTrailRoute(original,'kitchen',shelf)));
assert.equal(saved.points.at(-1).pad.id,'starter-shelf');
assert.equal(saved.points[1].pad.id,'starter-sofa');
assert.equal(saved.points.at(-1).join,true);
assert.ok(isSavedTrailRoute(saved));
for (const invalid of [null, {}, { ...saved, version: 2 }, { ...saved, points: [] },
  { ...saved, points: [saved.points[0],{at:[NaN,0,1]}] }, { ...saved, points: [saved.points[0],{at:[1,0,1],pad:null}] }])
  assert.equal(isSavedTrailRoute(invalid),false);
// A lift over furniture can resolve to its landing without an explicit marker in the raw stroke.
const loose = { ...shelf, points: [...shelf.points.slice(0,-1),{x:0,y:0,strokeStart:true}] };
assert.equal(saveTrailRoute(original,'kitchen',loose).points.at(-1).pad.id,'starter-shelf');
const a = trailLibrary('a'), b = trailLibrary('b');
const [{entry:first},{entry:second}] = await Promise.all([a.saveTrail('  Pirmā    trase ',saved),a.saveTrail('Otra',saved)]);
assert.equal(first.name,'Pirmā trase');
assert.equal((await trailLibrary('a').listTrails()).length,2);
assert.equal((await b.listTrails()).length,0);
await b.saveTrail('Otra',saved);
await assert.rejects(a.saveTrail('PIRMĀ trase',saved));
await assert.rejects(a.saveTrail(' ',saved));
await assert.rejects(a.saveTrail('Bojāta',{}));
const loaded = await trailLibrary('a').readTrail(second);
assert.deepEqual(JSON.parse(JSON.stringify(loaded)),saved);
assert.equal((await a.deleteTrail(first.id)).length,1);
await assert.rejects(a.readTrail(first));
for(let i=1;i<TRAIL_LIMIT;i++) await a.saveTrail(String(i),saved);
await assert.rejects(a.saveTrail('Extra',saved));
await assert.rejects(a.readTrail(first));
const [index,...slots] = trailKeys('a');
await storage.setItem(slots[second.slot],'{}');
await assert.rejects(a.readTrail(second));
await storage.setItem(index,'{broken');
await assert.rejects(a.saveTrail('Extra',saved));
assert.equal(await storage.getItem(index),'{broken');
await clearAccountGameArchives('a');
for(const key of trailKeys('a')) assert.equal(await storage.getItem(key),null);
assert.equal((await b.listTrails()).length,1);
console.log('Verified concurrent saves, account isolation, reload, validation, capacity, removal and damaged records.');
const wide = furnished(414);
const loadCourse = (rooms,room,route) => {
  const { start, points } = readTrailRoute(rooms,room,route);
  const course = make(rooms,room,start);
  const drawing = { points, result: course.solve(points) };
  const play = course.replay(drawing,rooms[room].home);
  const run = play.result.beats[0].native;
  assert.ok(gap(run.path[0],rooms[room].home)<1e-6);
  assert.ok(run.path.some(p=>gap(p,start)<.15));
  assert.ok(run.legs.some(l=>l.kind==='hop' && l.supportId?.endsWith('starter-sofa')));
  assert.ok(run.legs.some(l=>l.kind==='hop' && l.supportId?.endsWith('starter-shelf')));
  return translated(run.path.at(-1),apartmentOffset(room));
};
for (const room of ['livingRoom','kitchen','office'])
  assert.ok(gap(loadCourse(wide,room,loaded),saved.points.at(-1).at)<.001,room);
const w = wide.livingRoom;
const bookcase = w.objects.find(o=>o.instanceId==='starter-shelf');
const [x,y,z] = bookcase.position;
const moved = moveRoomSupportGroup(w.objects,bookcase,transformRoomObject(bookcase,[x-.15,y,z]));
const relocated = { ...wide, livingRoom: { ...w, objects: w.objects.map(o=>moved.find(m=>m.instanceId===o.instanceId) ?? o) } };
const finish = loadCourse(relocated,'office',loaded);
assert.ok(Math.abs(finish[0] - saved.points.at(-1).at[0] + .15) < .001);
assert.equal(readTrailRoute({...wide,livingRoom:undefined},'office',loaded),undefined);
console.log('Verified sofa and shelf from three rooms, a different screen width and a moved shelf.');

// An off-centre landing can be the only pad on the far side of a
// tabletop ornament. It still belongs to the table even without a walk link.
const pack = apartmentTestWorlds(load, {width:360,height:460,sizeScale:roomObjectScale(360)});
for (const [rooms,room,model] of [[worlds,'livingRoom','bed-brown'],[worlds,'bedroom','bedroomBedRose'],
  [pack,'diningRoom','kitchenDiningTable'],[worlds,'office','deskWoodA'],[pack,'kidsRoom','chairOfficeA'],
  [pack,'office','chairOfficeMain'],[pack,'kitchen','kitchenBarStoolOak']]) {
  const world = rooms[room], obj = world.objects.find(o=>o.modelId===model);
  const pads = catLandingPoints(obj,world);
  const from = model==='bed-brown' ? obj.seat : model==='bedroomBedRose' ? pads.at(-1) :
    model==='kitchenDiningTable' ? pads[1] : findFurniturePerch(world.home,obj,world).seat;
  const course = make(rooms,room,from);
  const points = [{...projectWorld(from,360),surfaceY:from[1]},projectWorld(world.home,360)];
  const result = course.solve(points);
  assert.ok(result.beats.length && !result.trimmed,model);
  const route = saveTrailRoute(course,room,{points,result});
  assert.ok(isSavedTrailRoute(route),model);
  assert.equal(route.points[0].pad.id,obj.instanceId);
  assert.ok(model==='bed-brown' ? route.points[0].pad.seat : route.points[0].pad.step);
  const restored = readTrailRoute(rooms,'kitchen',JSON.parse(JSON.stringify(route)));
  assert.ok(restored,model+JSON.stringify(route));
  const other = make(rooms,'kitchen',restored.start);
  const played = other.replay({points:restored.points,result:other.solve(restored.points)},rooms.kitchen.home);
  const path = played.result.beats[0].native.path;
  assert.ok(gap(path[0],rooms.kitchen.home)<1e-6 && path.some(p=>gap(p,restored.start)<.001),model);
  assert.ok(gap(path.at(-1),restored.finish)<.001,model);
}
const table = furnished(360,{instanceId:'table',decorationId:'kitchenDiningTable',rotationDegrees:0,offset:{x:.1,y:.1}});
const pass = chairPassages(table.livingRoom).find(p=>p.leg.supportId==='table');
const tunnel = make(table,'livingRoom',pass.from);
const through = [pass.from,pass.to].map(p=>projectWorld(p,360));
const outBack = tunnel.replay({points:through,result:tunnel.solve(through)},pass.to);
assert.deepEqual(Array.from(outBack.result.beats[0].native.legs,l=>l.animation),['crawl','crawl']);
// Finger strokes rarely begin at the exact centre of the passage.
const chair = furnished(360,{instanceId:'seat',decorationId:'kitchenChairMint',scale:1.65,
  rotationDegrees:90,offset:{x:-.1,y:.05}});
const {from:entrance,to:exit,dx,dz} = chairPassages(chair.livingRoom)[0];
for (const [extra,side,count] of [[.05,0,2],[0,.01,2],[.1,.02,21]]) {
  const a = [entrance[0]-dx*extra+dz*side,FLOOR_Y,entrance[2]-dz*extra-dx*side];
  const b = [exit[0]+dx*extra+dz*side,FLOOR_Y,exit[2]+dz*extra-dx*side];
  const points = Array.from({length:count},(_,i)=>projectWorld(a.map((v,k)=>v+(b[k]-v)*i/(count-1)),360));
  const course = make(chair,'livingRoom',a), drawing = {points,result:course.solve(points)};
  const hasCrawl = d=>d.result.beats[0].native.legs.some(l=>l.animation==='crawl');
  assert.ok(hasCrawl(drawing));
  assert.ok(hasCrawl(course.replay(drawing,drawing.result.beats[0].native.path.at(-1))));
  const saved = saveTrailRoute(course,'livingRoom',drawing);
  const restored = readTrailRoute(chair,'kitchen',saved), other = make(chair,'kitchen',restored.start);
  const reload = {points:restored.points,result:other.solve(restored.points)};
  assert.ok(hasCrawl(other.replay(reload,chair.kitchen.home)));
}
const home = worlds.livingRoom.home, circle = make(worlds,'livingRoom');
// A replay from the sofa lands at the start, then doubles back. A
// different drop must not join the returning branch past the start.
{
  const world = worlds.livingRoom, offset = apartmentOffset('livingRoom');
  const floor = householdFloor(apartmentObjects(worlds,'livingRoom').objects);
  const perch = trailRoom(world,false).perches.find(p=>p.at[0]<-1.6 && Math.abs(p.at[2])<.1);
  const points = [projectWorld(home,360), {x:62,y:28}, {x:-50,y:20}, {x:11,y:15}];
  const replay = circle.replay({points,result:circle.solve(points)},perch.at);
  const { legs } = replay.result.beats[0].native;
  assert.equal(legs[0].animation,'jumpOff');
  assert.equal(legs[1].replayJoin,0);
  const position = catMotionSample(legs,.05).position;
  const blocked = translated([.09,FLOOR_Y,-.1],offset);
  assert.equal(catTrailDetour(floor,legs,.05,position,[blocked],offset,world.catScale,world,true),undefined);
  assert.equal(legs[1].replayJoin,0);

  // Beside the start there is space to land on the other side of a
  // reader, cross the flag and rejoin after the occupied first stride.
  const shelf = trailRoom(world,false).perches.find(p=>p.at[1]>1.3 && p.at[2]<-1.6);
  const stroke = [points[0],{x:28.59,y:31.06},{x:-14.37,y:8.73},{x:91.12,y:42.4}];
  const view = trailLens('livingRoom',390,600,false,360);
  const corners = stroke.map(view.show), ink = [stroke[0]];
  for (let i=1; i<corners.length; i++) {
    const a = corners[i-1], b = corners[i];
    for (let j=1; j<=14; j++) ink.push(view.read({x:a.x+(b.x-a.x)*j/14,y:a.y+(b.y-a.y)*j/14}));
  }
  const course = circle.plan(undefined,ink,390,view,false,view,false);
  const run = circle.replay(course,shelf.at).result.beats[0].native;
  const checkpoint = run.legs.find(l=>l.replayJoin!==undefined);
  const gate = checkpoint.path[checkpoint.replayJoin];
  const launch = catMotionSample(run.legs,.05).position;
  // Shifting the reader a few centimetres changes which side is clear
  // and whether the bypass rejoins at the gate or just before it.
  const offsets = [-.04,-.02,0,.02,.04];
  let slowest = Infinity, closest = Infinity;
  for (const dx of offsets) for (const dz of offsets) {
    const reader = translated([-.857+dx,FLOOR_Y,-.343+dz],offset);
    const alternate = catTrailDetour(floor,run.legs,.05,launch,[reader],offset,world.catScale,world,true);
    const kept = alternate?.legs.find(l=>l.replayJoin!==undefined);
    assert.ok(kept && gap(kept.path[kept.replayJoin],gate)<.001,'rounded off the saved start');
    assert.ok(gap(alternate.path.at(-1),run.path.at(-1))<.001);
    assert.ok(gap(alternate.legs[0].path.at(-1),kept.path[0])<.001,'skipped the landing');
    const leg = {...kept,costs:catPathCosts(kept.path,kept.paces)};
    let previous = leg.path[0], miss = Infinity;
    for (let i=1;i<=Math.ceil(leg.duration*60);i++) {
      const {position:p} = catMotionSample([leg],i/60);
      closest = Math.min(closest,gap(translated(p,offset),reader));
      const error = gap(p,gate);
      if (miss<.01 && error>.04) break;
      if (error<.01) slowest = Math.min(slowest,60*gap(p,previous));
      miss = Math.min(miss,error);
      previous = p;
    }
    assert.ok(miss<.01,'missed the gate during playback');
  }
  console.log('25 shelf approaches at 60 Hz, minimum gate speed m/s and reader separation m',slowest,closest);
  assert.ok(slowest>.25 && closest>=.73,'paused at the start or clipped the reader');
}
// The flag and cat occupy the same pixel before the first Start.
const closed = [home,[home[0]+.7,FLOOR_Y,home[2]+.5],home].map(p=>projectWorld(p,360));
const loop = {points:closed,result:circle.solve(closed)};
const extension = circle.plan(loop,[loop.result.preview.at(-1),projectWorld([home[0]-.6,FLOOR_Y,home[2]],360)],360);
assert.ok(extension.points.length > closed.length && extension.points.some(p=>p.strokeStart));
const mini = make(worlds,'bedroom');
const short = [worlds.bedroom.home,[.62448782792,FLOOR_Y,.06017832527]].map(p=>projectWorld(p,360));
const shortRun = {points:short,result:mini.solve(short)};
const again = mini.replay(shortRun,shortRun.result.beats[0].native.path.at(-1));
assert.ok(again.result.beats[0].native.path.some(p=>gap(p,worlds.bedroom.home)<.02));
for (const overlap of [-.2,-.01,.01,.1,.2]) {
  const points = Array.from({length:49},(_,i)=>{
    const a = (2*Math.PI+overlap/.55)*i/48;
    return projectWorld([home[0]+.55*Math.sin(a),FLOOR_Y,home[2]+.55*(1-Math.cos(a))],360);
  });
  const lap = {points,result:circle.solve(points)};
  const from = lap.result.beats[0].native.path.at(-1);
  const next = circle.replay(lap,from), native = next.result.beats[0].native;
  const delta = trailStartHeading(lap)-trailStartHeading(next);
  assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.3 && !native.legs.some(l=>l.turnDuration));
  assert.ok(gap(native.path[0],from)<1e-6 && gap(native.path.at(-1),from)<.001);
}
console.log('Verified elevated starts from another room, both crawls under a table and five near-closed loops.');
const origin = PLAN_ROOMS.find(room=>room.id==='diningRoom');
const point = z => [8.375-origin.x,FLOOR_Y,z-origin.z];
const start = point(7.5), from = point(4.6), end = point(10.9);
const straight = make(apartmentTestWorlds(load, {width:360,height:460,sizeScale:roomObjectScale(360)}),'diningRoom',start);
const points = [start,end].map(p=>projectWorld(p,360));
const drawn = {points,result:straight.solve(points)};
const approach = straight.replay(drawn,from);
assert.equal(straight.replay(drawn,[...from]),approach,'identical repeat replanned the same line');
const movedFrom = point(4.9);
const changed = straight.replay(drawn,movedFrom);
assert.ok(gap(changed.result.beats[0].native.path[0],movedFrom)<1e-6,'reused a stale approach');
assert.notEqual(straight.replay({...drawn},movedFrom),changed,'reused the previous drawing after an edit');
const run = approach.result.beats[0].native;
const legs = run.legs.map(leg=>({...leg,costs:catPathCosts(leg.path,leg.paces)}));
assert.equal(legs.length,1,'no extra braking leg at the saved start');
for (const fps of [30,60,120]) {
  let previous=from, minimum=Infinity, frames=0;
  for(let i=1;i<=Math.ceil(run.duration*fps);i++) {
    const {position}=catMotionSample(legs,i/fps);
    if(gap(position,start)<.5) {
      minimum=Math.min(minimum,gap(previous,position)*fps);
      frames++;
    }
    previous=position;
  }
  console.log('Through the saved start at',fps,'Hz, minimum m/s',minimum.toFixed(2));
  assert.ok(frames>4 && minimum>3 && gap(previous,end)<.001);
}
