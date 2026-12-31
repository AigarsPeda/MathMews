import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { playRoom, playOptions } = load('@/scripts/native/apartment-play/room');
const { closestMarker, trailMarkers, drawTrail, trailMap, stillProps, smoothStroke } = load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
const { placement } = load('@/scripts/native/apartment-play/trail-edit');
const { catLandingPoints } = load('@/utils/native-cat-shortcuts');
const { catFlightClear } = load('@/utils/native-cat-clearance');
const { projectWorld, FLOOR_Y } = load('@/utils/native-room-geometry');
const { roomItemAnchor } = load('@/utils/room-item-placement');
const { ROOM_PACK_IDS } = load('@/constants/store-packs');
const rooms = ['welcome','pranks','shelfRun','onChair','underChair','underTable',...ROOM_PACK_IDS];
let reached = 0, markers = 0;
for (const id of rooms) {
  const scene = playOptions(playRoom(id)).nativeWorld;
  const map = trailMap(scene);
  const { world } = map();
  const start = projectWorld(scene.home,scene.width);
  const perches = trailMarkers(scene);
  for (const point of perches) {
    assert.equal(closestMarker(point,perches),point,id+' nearest arrow');
    const strokes = [8,30,60].map(count=>Array.from({length:count},(_,i)=>{
      const t=i/(count-1);
      return {x:start.x*(1-t)+point.x*t,y:start.y*(1-t)+point.y*t,ms:i*20};
    }));
    strokes.push(smoothStroke(strokes[1].map((p,i,line)=>i===0 || i===line.length-1 ? p :
      {...p,x:p.x+1.5*Math.sin(i/4),y:p.y+1.5*Math.sin(i/3)})));
    const dx=point.x-start.x,dy=point.y-start.y;
    const count=Math.max(12,Math.round(Math.hypot(dx,dy)/4));
    const curves=[.1,-.1,.25,-.25].map(bow=>smoothStroke(Array.from({length:count},(_,i)=>{
      const t=i/(count-1), offset=bow*Math.sin(Math.PI*t);
      return {x:start.x+dx*t-dy*offset,y:start.y+dy*t+dx*offset,ms:i*16};
    })));
    for (const fast of [true,false]) {
      const tap = drawTrail(scene,[start,point],fast,map);
      const path = tap.beats[0]?.native;
      assert.equal(path?.legs.at(-1)?.supportId,point.id,id+' advertised arrow '+point.id);
      for (const line of strokes) {
        const label = [id,point.id,fast?'run':'walk',line.length,'touches'].join(' ');
        const result = drawTrail(scene,line,fast,map);
        assert.equal(result.trimmed,undefined,label);
        assert.equal(result.beats[0]?.native.legs.at(-1)?.supportId,point.id,label);
        assert.deepEqual(result.preview,tap.preview,label);
      }
      for (const [i,line] of curves.entries()) {
        const label = [id,point.id,fast?'run':'walk','curve',i].join(' ');
        const result = drawTrail(scene,line,fast,map);
        assert.equal(result.trimmed,undefined,label);
        const legs = result.beats[0]?.native.legs;
        assert.equal(legs?.at(-1)?.supportId,point.id,label);
        for (const leg of legs) if (leg.kind==='hop') {
          assert.ok(catFlightClear(leg.path[0],leg.path.at(-1),leg.arcHeight,world,leg.ballistic),label);
        }
        // Both sides of the table approach are clear at the midpoint.
        if (point.id==='play-table') {
          const mid=line[Math.floor(count/2)];
          assert.ok(result.preview.some(p=>Math.hypot(p.x-mid.x,p.y-mid.y)<3),label+' keeps the bend');
        }
      }
      if (point.id==='starter-shelf') {
        const line=strokes[1], outside={x:0,y:-175,ms:90};
        const stray=[...line.slice(0,5),outside,...line.slice(5)];
        assert.deepEqual(drawTrail(scene,stray,fast,map),drawTrail(scene,line,fast,map),
          'One stray touch must not send the cat to the wall or truncate the climb');
      }
      const from = path.path.at(-1);
      for (const [dx,dy] of [[0,0],[10,0],[-18,0],[0,18],[0,-18]]) {
        const to = {x:start.x+dx,y:start.y+dy};
        const back = drawTrail(scene,[projectWorld(from,scene.width),to],fast,map,from).beats[0]?.native;
        assert.ok(back?.path.at(-1).every((v,i)=>Math.abs(v-world.home[i])<1e-6),id+' return from '+point.id+' offset '+dx+','+dy);
      }
    }
    markers++;
  }
  if (id==='welcome') {
    const floor={...scene,objects:[]}, floorMap=trailMap(floor);
    const line=[start,{x:0,y:100},{x:0,y:130},{x:0,y:140},{x:-55,y:40},{x:0,y:30}];
    const outside={x:0,y:150};
    const clean=drawTrail(floor,line.filter((_,i)=>i!==3),true,floorMap);
    assert.equal(clean.trimmed,undefined);
    assert.deepEqual(drawTrail(floor,line,true,floorMap),clean);
    const {trimmed,...kept}=drawTrail(floor,[...line,outside],true,floorMap);
    assert.deepEqual(kept,{...clean});
    assert.deepEqual(trimmed,[line.at(-1),outside]);
    const several=[...line.slice(0,4),outside,...line.slice(4)];
    assert.deepEqual(drawTrail(floor,several,true,floorMap).trimmed,several.slice(2));
  }
  function stroke(end) {
    return drawTrail(scene,[start,end],true,map).beats[0]?.native;
  }
  for (const object of world.objects) {
    const pads = catLandingPoints(object,world);
    if (!pads.length) continue;
    const label = id+' '+object.modelId;
    function arrives(end) {
      const travel = stroke(end);
      if (!travel || travel.path.at(-1)[1] <= FLOOR_Y || travel.legs.at(-1).supportId !== object.instanceId) return false;
      for (const leg of travel.legs) if (leg.kind === 'hop') {
        assert.ok(leg.launch && leg.ballistic, label+' uses a muscle-driven launch');
        assert.ok(catFlightClear(leg.path[0],leg.path.at(-1),leg.arcHeight,world,leg.ballistic),label);
      }
      return true;
    }
    assert.ok(pads.some(p=>arrives(projectWorld(p,scene.width))),label);
    if ((id==='suitePoppyKids' && object.modelId==='deskStudio') ||
        (id==='suiteBedroom' && object.modelId==='bedroomWardrobe')) {
      const [x,,z] = object.min.map((v,i)=>(v+object.max[i])/2);
      assert.ok(arrives(projectWorld([x,object.max[1],z],scene.width)),label+' centre of top');
      assert.ok(arrives(roomItemAnchor(object,scene.width)),label+' front');
    }
    reached++;
  }
  if (id==='pranks') {
    for(let y=42;y<=47;y++) {
      const route=drawTrail(scene,[{x:-45,y},{x:75,y}],true);
      assert.ok(route.beats.length && !route.jumps,'No magnetic climb at y='+y);
    }
    const sample = demoStroke(scene,map);
    // Sampling density must not invent a detour to an adjacent pad or
    // a stop before an unobstructed running jump off the floor.
    for(const goal of [perches.find(p=>p.id==='play-table'),sample[2],sample[3]]) {
      let reference;
      for(const count of [1,8,24,80]) {
        const points=Array.from({length:count+1},(_,i)=>({
          x:start.x+(goal.x-start.x)*i/count,y:start.y+(goal.y-start.y)*i/count,ms:20*i,
        }));
        const travel=drawTrail(scene,points,true,map).beats[0].native;
        const [floor,hop]=travel.legs;
        assert.ok(floor.through && hop.runningPush && !hop.turnDuration && hop.supportId==='play-table');
        assert.ok(travel.duration<3 && catFlightClear(...hop.path,hop.arcHeight,world,true));
        assert.deepEqual(travel.path,reference??=travel.path);
      }
    }
    const bare = {...scene,objects:world.objects};
    const bareMap = trailMap(bare);
    assert.deepEqual(demoStroke(bare,bareMap),sample);
    // Compare every stroke with an empty table and shelf, including misses
    // and inaccessible goals. Neither a vase nor books may steer the cat.
    let hits=0,misses=0;
    for (const offset of [18,24]) {
      const near = (point,i) => ({
        x:point.x+offset*Math.sin(i*Math.PI/4), y:point.y+offset*Math.cos(i*Math.PI/4),
      });
      for (let i=0;i<8;i++) for (let j=0;j<8;j++) {
        const path = [start,near(sample[2],i),near(sample.at(-1),j)];
        const route = drawTrail(scene,path,true,map);
        const empty = drawTrail(bare,path,true,bareMap);
        assert.deepEqual(route,empty,'prop changed stroke '+[offset,i,j]);
        if(route.beats.length) {
          const plans=stillProps(scene,route.beats[0].native.legs);
          for(const plan of plans.values()) {
            if(plan.still?.fall?.settled)hits++;
            else misses++;
          }
        }
      }
    }
    assert.ok(hits && misses);
    console.log('128 identical strokes with and without loose props. Contacts',hits,'misses',misses);
    const suggestion = placement(playRoom('pranks'),scene,'vase').suggest();
    const moved = playOptions(suggestion.next).nativeWorld;
    assert.equal(moved.objects.find(o=>o.instanceId==='vase').supportId,undefined);
    for (const fast of [true,false]) {
      const route = drawTrail(scene,sample,fast,map);
      assert.equal(route.jumps,2);
      const travel = route.beats[0].native;
      assert.equal(travel.gait,fast ? 'run' : 'walk');
      const shelf = travel.path.at(-1);
      const down = drawTrail(scene,[projectWorld(shelf,scene.width),start],fast,map,shelf);
      assert.equal(down.jumps,1);
      assert.deepEqual(down.beats[0].native.path[0],shelf);
      assert.ok(down.beats[0].native.path.at(-1)[1]===FLOOR_Y);
      const shifted = drawTrail(moved,sample,fast);
      assert.deepEqual(shifted,route);
      const full = stillProps(scene,travel.legs), cleared = stillProps(moved,travel.legs);
      assert.ok(full.get('books').still && full.get('vase').still);
      assert.ok(cleared.get('books').still && !cleared.get('vase').still);
    }
  }
}
assert.ok(reached >= 66);
assert.ok(markers >= 63);
console.log('Verified '+markers+' marked surfaces by tap, 8/30/60 touches, shaky and curved swipes at both speeds.');
console.log('Reached '+reached+' safe furniture surfaces via finger strokes in '+rooms.length+' rooms. Verified both reduced-motion demo speeds.');
