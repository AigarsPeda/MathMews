import assert from 'node:assert/strict';
import { actorState, drawCat, enableActorCrossfade, idle, openSkin, point, render, resetCatActor, walking } from './check-cat-turning.mjs';
import { createGameLoader } from './game-loader.mjs';
const load=createGameLoader();
const { shuffleRoom }=load('@/scripts/native/apartment-play/shuffle');
const { playOptions }=load('@/scripts/native/apartment-play/room');
const { drawTrail, smoothStroke, trailMap }=load('@/utils/cat-trail/drawn-trail');
const { catFlightClear }=load('@/utils/native-cat-clearance');
const { isFree }=load('@/utils/native-room-collisions');
const { hasRoomItemSupport }=load('@/utils/native-room-physics');
const { createRoomPlacementResolver }=load('@/utils/room-item-placement');
const { FLOOR_Y, projectWorld }=load('@/utils/native-room-geometry');
const { catMotionSample }=load('@/utils/native-cat-locomotion');

const skins=['orange','grey','white'];
const layouts=new Set(), models=new Set(), rotations=new Set(), actions=new Set();
let floorEnds=0,loose=0,wall=0,flights=0,turns=0,runs=0,totalFrames=0;
enableActorCrossfade();
for(let i=0;i<36;i++) {
  const seed=(310+7919*i)%99999+1;
  const sample=shuffleRoom(seed);
  assert.ok(sample,'No route for '+seed);
  const {pet,points}=sample;
  const signature=JSON.stringify(pet.placedDecorations);
  if(i<3) {
    const again=shuffleRoom(seed);
    assert.equal(JSON.stringify(again.pet.placedDecorations),signature);
    assert.deepEqual(again.points,points);
  }
  layouts.add(signature);
  const scene=playOptions(pet).nativeWorld,map=trailMap(scene),{world}=map();
  const resolver=createRoomPlacementResolver(scene);
  assert.ok(scene.objects.length>=3 && isFree(scene.home,scene),'Blocked spawn '+seed);
  for(const o of scene.objects) {
    models.add(o.modelId);rotations.add(o.heading);
    if(o.supportId)loose++;
    if(o.wallAxis!==undefined)wall++;
    assert.ok(resolver.canPlace(o,.00001) && hasRoomItemSupport(o,scene.objects),seed+' invalid '+o.modelId);
  }
  const route=drawTrail(scene,points,true,map),travel=route.beats[0]?.native;
  assert.ok(travel && !route.trimmed && route.blocked===undefined && route.jumps,seed+' unfinished');
  const pivot=travel.legs.reduce((s,l)=>s+(l.turnDuration??0),0);
  assert.ok(pivot<=.38,seed+' prolonged pivot');
  turns+=pivot;
  if(travel.legs.some(l=>l.runningPush))runs++;
  assert.ok(!travel.legs.some(l=>l.animation==='sit' || l.kind==='hop' && l.duration>1.32),seed+' paused between jumps');
  const end=travel.path.at(-1),at=projectWorld(end,scene.width),goal=points.at(-1);
  if(end[1]===FLOOR_Y)floorEnds++;
  assert.ok(Math.hypot(at.x-goal.x,at.y-goal.y)<=2,seed+' wrong destination');
  for(const l of travel.legs) {
    actions.add(l.animation??l.kind);
    if(l.kind!=='hop')continue;
    assert.ok(catFlightClear(l.path[0],l.path.at(-1),l.arcHeight,world,l.ballistic),seed+' obstructed jump');
    flights++;
  }

  // Exercise the same GLB actor the screen mounts. Rotate skin and rate
  // across different rooms and include both climbs and downward jumps.
  const fps=[30,60,24,120][i%4];
  openSkin(skins[i%skins.length]);resetCatActor();
  const props={world:scene,active:true};
  const [a,b]=travel.legs[0].path;
  const heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
  render({...props,playback:idle,travel:{path:[a],heading,duration:0,distance:0,jump:false}});
  for(let j=0;j<fps;j++)drawCat(1/fps);
  let arrivals=0,frames=0;
  render({...props,playback:walking,activityKey:'drawn',travel,onRoomStepComplete:()=>arrivals++});
  for(let j=0;j<(travel.duration+2)*fps;j++) {
    drawCat(1/fps);
    const state=actorState(),pose=catMotionSample(travel.legs,state.elapsed);
    if(state.elapsed>0 && state.elapsed<travel.duration) {
      frames++;
      assert.ok(Math.hypot(...state.position.map((v,k)=>v-pose.position[k]))<.001,'Off path '+seed);
    }
    for(const bone of ['chest','head','L.front.paw','R.rear.paw'])assert.ok(point(bone).every(Number.isFinite));
  }
  assert.ok(frames>fps && arrivals===1 && Math.hypot(...actorState().position.map((v,k)=>v-end[k]))<.001,seed+' missed finish');
  totalFrames+=frames;
  console.log(seed,fps+' Hz',frames,'actor frames',travel.duration.toFixed(2)+' s',scene.objects.map(o=>o.modelId).join(' '));
}
assert.ok(runs>=8 && floorEnds>=5);
console.log(totalFrames,'frames',floorEnds,'floor finishes',runs,'running launches',turns.toFixed(3),'seconds of supported turns');
assert.equal(layouts.size,36);
assert.ok(models.size>=20 && rotations.size>=4 && loose>0 && wall>0);
for(const kind of ['jumpOn','jumpOff','walk','crawl'])assert.ok(actions.has(kind),kind);
console.log(layouts.size,'layouts',models.size,'models',flights,'clear jumps',loose,'loose props',wall,'wall shelves');

// A real iPhone 15 stroke from the table via the sofa to the floor.
// The cushion overlaps the floor in projection. Sampling that edge used
// to add two trips back to the same pad and turn a 7 s route into 19 s.
{
  const room=shuffleRoom(1553);
  const scene=playOptions(room.pet).nativeWorld,map=trailMap(scene);
  const start=drawTrail(scene,room.points,true,map).beats[0].native.path.at(-1);
  const stroke=[[157,478],[135,479],[113,480],[96,482],[91,491],[100,506],[111,519],[126,535],[141,548]]
    .map(([x,y])=>({x:(x-196.5)*361/(393*1.08),y:(y-459.5)*361/(393*1.08)}));
  const result=drawTrail(scene,smoothStroke([projectWorld(start,scene.width),...stroke]),true,map,start);
  const travel=result.beats[0].native;
  assert.ok(!result.trimmed && result.blocked===undefined);
  assert.deepEqual([...travel.legs].filter(l=>l.kind==='hop').map(l=>l.animation),['jumpOn','jumpOff']);
  assert.ok(travel.duration<8 && travel.path.at(-1)[1]===FLOOR_Y);
  console.log('Sofa to floor without repeated retraces',travel.duration.toFixed(2),'s');
}
