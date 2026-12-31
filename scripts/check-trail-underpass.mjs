/** Draw through real placed chairs and sweep the animated skin under a seat. */
import assert from 'node:assert/strict';
import { skinVertices } from './cat-skin-vertices.mjs';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { playRoom, playOptions } = load('@/scripts/native/apartment-play/room');
const { drawTrail, trailMap, trailMarkers, previewInk, smoothStroke } = load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
const { FLOOR_Y, projectWorld, NATIVE_MODEL_CATALOG } = load('@/utils/native-room-geometry');
const { clearLine } = load('@/utils/native-room-collisions');
const { pathLength } = load('@/utils/native-room-navigation');
const floor = FLOOR_Y;
const distance = (a,b) => pathLength([a,b]);
const room = playRoom('pranks');
function place(rotationDegrees=0, scale=1.65, decorationId='kitchenChairMint', axis=2, sign=1) {
  const world = playOptions({...room, placedDecorations:[
    {instanceId:'seat', decorationId, scale, rotationDegrees, offset:{x:0,y:.06}},
  ]}).nativeWorld;
  const chair = world.objects[0], [x,,z] = chair.position;
  const angle = chair.heading + (axis===0 ? Math.PI/2 : 0);
  const dx = sign*Math.sin(angle), dz = sign*Math.cos(angle);
  const at = (d,side=0) => [x+dx*d+dz*side, floor, z+dz*d-dx*side];
  const ink = (...points) => points.map(p=>projectWorld(p,world.width));
  world.home = at(-1.5);
  return {world, chair, at, ink};
}

function crossing({ world, chair, at, ink }, fast=true) {
  const line = ink(world.home, at(1.5)), before = JSON.stringify(world);
  const map = trailMap(world), plan = drawTrail(world,line,fast,map);
  assert.equal(plan.blocked,undefined);
  assert.equal(plan.jumps,0);
  const travel = plan.beats[0].native;
  assert.equal(travel.legs.map(l=>l.animation??l.kind).join(','),'walk,crawl,walk');
  const [approach,crawl,exit] = travel.legs;
  assert.equal(crawl.supportId,chair.instanceId);
  assert.equal(crawl.path.length,2);
  assert.ok(!clearLine(...crawl.path,world),'An ordinary floor walk cannot cross this chair');
  for(const leg of [approach,exit]) for(let i=1;i<leg.path.length;i++)
    assert.ok(clearLine(leg.path[i-1],leg.path[i],world));
  assert.ok(distance(approach.path.at(-1),crawl.path[0])<1e-6);
  assert.ok(distance(crawl.path[1],exit.path[0])<1e-6);
  assert.ok(distance(travel.path.at(-1),at(1.5))<1e-6);
  assert.deepEqual(plan.preview,previewInk(travel.legs,world.width));
  const dense = ink(...Array.from({length:61},(_,i)=>at(-1.5+i*.05,.025*Math.sin(i/4))));
  const redraw = drawTrail(world,dense,!fast,map);
  const low = redraw.beats[0]?.native.legs.find(leg=>leg.animation==='crawl');
  assert.deepEqual(low?.path,crawl.path);
  const alternate=low.duration-(low.turnDuration??0);
  const own=crawl.duration-(crawl.turnDuration??0);
  const [runTime,walkTime]=fast ? [own,alternate] : [alternate,own];
  assert.ok(runTime<walkTime*.5 && runTime>walkTime*.25);
  assert.equal(JSON.stringify(world),before);
  return travel;
}
for(const angle of [0,30,45,90,137,180,270]) for(const axis of [0,2]) for(const sign of [-1,1])
  crossing(place(angle,1.65,'kitchenChairMint',axis,sign));
crossing(place(37,1.5,'chairShell'),false);

function reject({world,at,ink},reason) {
  const map=trailMap(world);
  assert.equal(map().passes.length,0,reason);
  const result=drawTrail(world,ink(world.home,at(1.5)),true,map);
  assert.ok(!result.beats[0]?.native.legs.some(l=>l.animation==='crawl'),reason);
}
reject(place(0,1.2),'Low seat');
reject(place(0,1.5),'Seat clears the head but legs are too close for whiskers');
reject(place(0,2,'chairOfficeA'),'Central pedestal');
const solid=place();
solid.chair.collisionBoxes=undefined;
reject(solid,'Missing support geometry');
for(const kind of ['solid','interaction']) {
  const fixture=place(30);
  const [x,,z]=fixture.at(0);
  const box={min:[x-.002,floor,z-.002],max:[x+.002,floor+.15,z+.002]};
  fixture.world.objects.push({...box,modelId:'blocker',instanceId:'blocker',solid:kind==='solid',movable:false,
    position:[x,floor,z],scale:1,heading:0,interactionBoxes:kind==='interaction'?[box]:undefined});
  reject(fixture,kind);
}
const {world,at,ink}=place();
const marker=trailMarkers(world)[0];
const perch=drawTrail(world,[...ink(world.home),marker],true);
assert.ok(perch.beats[0].native.path.at(-1)[1]>floor,'A seat tap still climbs');
for(const line of [ink(world.home,at(0),world.home),ink(at(-1.5,.26),at(1.5,.26))])
  assert.ok(!drawTrail(world,line,true).beats[0]?.native.legs.some(leg=>leg.animation==='crawl'));
const back=drawTrail(world,ink(world.home,at(1.5),world.home),true);
assert.equal(back.beats[0].native.legs.filter(l=>l.animation==='crawl').length,2);

// The two chair examples must correspond to real placements. Never make
// the furniture bigger just to get a crawl link.
const {getDecorationDefaultPlacementScale}=load('@/constants/decoration-variants');
const normal=playOptions(playRoom('onChair')).nativeWorld;
const standard=normal.objects[0];
assert.equal(standard.modelId,'chairShell');
assert.equal(playRoom('onChair').placedDecorations[0].scale,getDecorationDefaultPlacementScale(standard.modelId));
assert.equal(trailMap(normal)().passes.length,0);
const seatJumps=[];
for(const fast of [true,false]) {
  const route=drawTrail(normal,demoStroke(normal),fast);
  assert.equal(route.jumps,1);
  assert.ok(route.beats[0].native.legs.some(l=>l.animation==='jumpOn' && l.supportId===standard.instanceId));
  seatJumps.push(route.beats[0].native);
  const jump=route.beats[0].native.legs.find(l=>l.animation==='jumpOn');
  assert.equal(!!jump.runningPush,fast,'Only a sprint should take off in stride');
  assert.ok(!route.beats[0].native.legs.some(l=>l.animation==='crawl'));
}
assert.equal(playRoom('underTable').placedDecorations[0].scale,getDecorationDefaultPlacementScale('kitchenDiningTable'));
const tall=playOptions(playRoom('underChair')).nativeWorld;
assert.equal(tall.catScale,normal.catScale);
assert.equal(tall.objects[0].modelId,standard.modelId);
for(const id of ['underChair','underTable']) {
  const demo=playOptions(playRoom(id)).nativeWorld;
  const map=trailMap(demo), line=demoStroke(demo,map);
  for(const fast of [true,false]) {
    const plan=drawTrail(demo,line,fast,map);
    assert.ok(plan.beats[0]?.native.legs.some(l=>l.animation==='crawl' && l.supportId==='passage-demo'),id);
    assert.equal(plan.jumps,0);
  }
}

// A bundled room with the original rug, furniture and spawn. These are
// projected touches, independent of the planner's generated endpoints.
const pack=playOptions(playRoom('suitePoppyKids')).nativeWorld;
const packChair=pack.objects.find(o=>o.modelId==='chairShell');
assert.equal(tall.objects[0].scale,packChair.scale);
assert.ok(tall.objects[0].scale>standard.scale);
const stroke=[[-4.31,66.79],[27.85,72.89],[62.12,62.32],[96.39,51.76]].map(([x,y])=>({x,y}));
const packMap=trailMap(pack);
const packRoute=drawTrail(pack,smoothStroke(stroke),true,packMap).beats[0].native;
const angled=drawTrail(pack,smoothStroke([stroke[0],stroke[2],stroke[3]]),false,packMap);
assert.equal(angled.beats[0].native.legs.at(-1).animation,'crawl');
const under=packRoute.legs.at(-1);
assert.equal(under.animation,'crawl');
assert.equal(under.supportId,packChair.instanceId);
assert.ok(under.turnDuration>0,'Align to the passage before lowering the head');

function play({world,chair},travel,coat,fps) {
  const boxes=NATIVE_MODEL_CATALOG[chair.modelId].collisionBoxes;
  const jumping=travel.legs.some(l=>l.animation==='jumpOn');
  // Floating point skinning can put a loaded pad fractions of a micron
  // below the seat. A crawl should retain positive clearance everywhere.
  const eps=jumping ? 1e-6 : 0;
  const cos=Math.cos(chair.heading),sin=Math.sin(chair.heading);
  openSkin(coat);
  const vertices=skinVertices(coat);
  const clock={value:{}}, props={world,active:true,animationTimeValue:clock};
  let arrivals=0, samples=0, high=0, wide=0;
  // The faster crossing lasts about two seconds. At 30 Hz, interleave
  // two playbacks half a frame apart to keep the skin sample coverage.
  const phases=!jumping && fps===30 ? [0,.5] : [0];
  for(const phase of phases) {
    resetCatActor();
    render({...props,playback:idle}); drawCat(0);
    render({...props,playback:walking,activityKey:'drawn',travel,onRoomStepComplete:()=>arrivals++});
    for(let frame=0;frame<Math.ceil((travel.duration+3)*fps);frame++) {
      drawCat((frame===0 && phase ? phase : 1)/fps);
      if(frame%Math.max(1,fps/(jumping ? 30 : 60)))continue;
      const state=actorState();
      const along=(state.position[0]-chair.position[0])*sin+(state.position[2]-chair.position[2])*cos;
      if(jumping) {
        // Include the complete final stride, even for short side launches.
        if(state.elapsed<travel.legs[0].duration-.65)continue;
      } else {
        if(Math.abs(along)>.85 || Math.abs((state.position[0]-chair.position[0])*cos-(state.position[2]-chair.position[2])*sin)>.25)continue;
        if(Math.abs(along)<.3)assert.equal(clock.value.name,'crawl');
      }
      samples++;
      vertices(actorBones(),(x,y,z,name)=>{
        const u=((x-chair.position[0])*cos-(z-chair.position[2])*sin)/chair.scale;
        const v=(y-chair.position[1])/chair.scale;
        const w=((x-chair.position[0])*sin+(z-chair.position[2])*cos)/chair.scale;
        if(!jumping && Math.abs(w)>.37)return;
        high=Math.max(high,y-floor);
        wide=Math.max(wide,Math.abs(u)*chair.scale);
        for(const {min,max} of boxes) if(u>=min[0]+eps && u<=max[0]-eps &&
          v>=min[1]+eps && v<=max[1]-eps && w>=min[2]+eps && w<=max[2]-eps)
          assert.fail(`${coat} ${fps} FPS, frame ${frame}, ${name} intersects chair at ${[u,v,w]}`);
      });
    }
  }
  assert.ok(samples>90&&wide>.15&&high>.35);
  if(jumping)assert.ok(high>.8 && travel.path.at(-1)[1]>floor+.4);
  else assert.ok(wide<.66*world.catScale && high<1.6*world.catScale+(chair.rugLift??0),'The skin fits the planned strip');
  assert.equal(arrivals,phases.length);
  assert.ok(distance(actorState().position,travel.path.at(-1))<1e-6);
  if(jumping)console.log(`Shop chair jump ${travel.gait} at ${fps} FPS, ${samples} skin samples`);
  else console.log(`${chair.modelId} ${coat} at ${fps} FPS, ${samples} skin samples, height ${(100*high).toFixed(2)} cm, half-width ${(100*wide).toFixed(2)} cm`);
}
enableActorCrossfade();
// A diagonal backrest's room-aligned box used to swallow every landing.
// Check every 15 degrees and sweep the previously failing orientations.
for(let angle=0;angle<360;angle+=15) {
  const pet=playRoom('onChair');
  pet.placedDecorations[0].rotationDegrees=angle;
  const world=playOptions(pet).nativeWorld,chair=world.objects[0];
  const map=trailMap(world),stroke=demoStroke(world,map);
  assert.equal(trailMarkers(world).length,1,'Missing arrow at '+angle);
  assert.equal(stroke.length,2);
  for(const fast of [true,false]) {
    const result=drawTrail(world,stroke,fast,map);
    assert.equal(result.jumps,1,'Seat at '+angle);
    assert.equal(result.trimmed,undefined);
    const journey=result.beats[0].native;
    assert.equal(journey.legs.at(-1).animation,'jumpOn');
    if([0,45,90,180].includes(angle))play({world,chair},journey,'orange',30);
    if(angle===90) {
      const via=projectWorld([chair.position[0]+1.2,floor,chair.position[2]+.3],world.width);
      const side=drawTrail(world,[stroke[0],via,stroke[1]],fast,map);
      assert.equal(side.jumps,1);
      play({world,chair},side.beats[0].native,'orange',30);
    }
  }
}
for(const fps of [30,60,120])for(const jump of seatJumps)play({world:normal,chair:standard},jump,'orange',fps);
play({world:pack,chair:packChair},packRoute,'orange',60);
play({world:tall,chair:tall.objects[0]},drawTrail(tall,demoStroke(tall),true).beats[0].native,'orange',60);
// Freehand approaches from the right and behind used to pick the middle
// of the seat and leave the face inside the backrest after the turn.
const rotatedPet=playRoom('onChair');
rotatedPet.placedDecorations[0].rotationDegrees=0;
const rotated=playOptions(rotatedPet).nativeWorld;
for(const world of [normal,rotated])for(const [dx,dz] of [[1.2,.3],[.3,-1.2],[-1.2,.3]])for(const fast of [true,false]) {
  const chair=world.objects[0],stroke=demoStroke(world);
  stroke.splice(1,0,projectWorld([chair.position[0]+dx,floor,chair.position[2]+dz],world.width));
  const result=drawTrail(world,stroke,fast);
  assert.equal(result.trimmed,undefined);
  assert.equal(result.jumps,1);
  const journey=result.beats[0].native;
  const arrival=journey.legs.at(-1);
  assert.equal(arrival.supportId,chair.instanceId);
  assert.equal(arrival.animation,'jumpOn','No pivot or walk across the narrow seat');
  if(world===normal && dx>0)assert.ok(!arrival.turnDuration,'Align during the last stride');
  play({world,chair},journey,'orange',60);
}
const fixture=place(37), travel=crossing(fixture);
for(const [coat,fps] of [['orange',30],['grey',60],['white',120]]) play(fixture,travel,coat,fps);
