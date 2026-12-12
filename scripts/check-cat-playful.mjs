/** Check daytime choices and sample the same GLB transforms used in the room. */
import assert from 'node:assert/strict';
import { load, openSkin, resetCatActor, render, drawCat, actorBones, actorState, idle, enableActorCrossfade } from './check-cat-turning.mjs';

const worldTools = load('@/utils/native-room-world');
const { buildRoomActivity, buildSparkChase } = load('@/utils/room-activities');
const { createRoomActivitySegment } = load('@/pet-display/registry/cat-model-registry');
const { seatPressure, shadeSwing, STILL_SHADE, lampFoot } = load('@/utils/native-soft-contact');
const { CAT_ANIMATION_CLIPS } = load('@/constants/cat-animation-clips');
const { FLOOR_Y, buildNativeRoomWorld, prepareNativeStep, catScreenPoint } = worldTools;
const options = { width:390, height:420, petSize:72, sizeScale:1, homeOffset:{ x:0, y:.4 },
  decorations:[], toys:[], ownedToyIds:[], hungry:false, asleep:false, period:'afternoon', nativeStepCompletion:true };
const empty = buildNativeRoomWorld(options);
const room = { ...options, nativeWorld:empty };
const acts = Array.from({length:6}, (_, playTurn) => buildRoomActivity({ ...room, playTurn }, 0));
const names = acts.map(p => p.steps.filter(s => s.spontaneous).map(s => s.animation).join('/'));
assert.deepEqual(names, ['chaseTail','chaseBug','playInvite','peekBox','sideHop/playTumble/sideHop','bellyPlay']);
for (const overrides of [{period:'night'}, {hungry:true}, {asleep:true}, {nativeStepCompletion:false}])
  assert.ok(!buildRoomActivity({...room,...overrides},0)?.steps.some(s=>s.spontaneous));
for (const plan of acts) {
  let from = catScreenPoint(empty.home,empty);
  for (const step of plan.steps) {
    const prepared = prepareNativeStep(plan,step,from,empty,FLOOR_Y);
    assert.ok(!prepared.native.blocked);
    if(step.spontaneous) {
      assert.equal(prepared.animation,step.animation);
      assert.equal(prepared.native.heading,worldTools.ROOM_VIEW_HEADING);
      const [frames,fps] = CAT_ANIMATION_CLIPS[step.animation];
      assert.equal(prepared.durationMs,frames*1000/fps);
    }
    from = prepared.position;
  }
}
const spark = [1,FLOOR_Y,1];
assert.equal(buildSparkChase(room,spark,true).steps[2].animation,'playReady');
const origin = [0,FLOOR_Y,0];
const world = { ...empty,home:origin };
const lamp = { decorationId:'lampFloorArc',instanceId:'arc',offset:{x:0,y:.15} };
const lit = { ...options, decorations:[lamp] };
const lampWorld = buildNativeRoomWorld(lit);
const arc = lampWorld.objects.find(o=>o.instanceId==='arc');
const inspect = buildRoomActivity({...lit,nativeWorld:lampWorld},0,'investigate','arc');
const approach = prepareNativeStep(inspect,inspect.steps[0],catScreenPoint(lampWorld.home,lampWorld),lampWorld,FLOOR_Y);
const touch = prepareNativeStep(inspect,inspect.steps[1],approach.position,lampWorld,FLOOR_Y);
assert.ok(touch.native.lampTouch,'Lamp base is within reach');
assert.equal(shadeSwing(STILL_SHADE,arc,[[2,2,2]],.06,.02).angle,0);

for (const fps of [30,60,120]) {
  const seat = {modelId:'sofaB', instanceId:'couch', scale:1, heading:0, position:origin, seat:[0,FLOOR_Y+.70,0],
    min:[-1,FLOOR_Y,-1],max:[1,1.3,1]};
  const a = [0,seat.seat[1],.3], b = [0,seat.seat[1],-.3];
  const solve = (previous,position,rear=1) => seatPressure(previous,[seat],position,[a,a,b,b],1/fps,rear);
  let frame = solve(undefined,seat.seat,0);
  assert.ok(frame.motion.depths[0]>0 && frame.motion.depths[1]===0);
  for(let i=0;i<fps;i++) frame=solve(frame.motion,seat.seat);
  assert.ok(frame.lift<-.03 && frame.lift>-.06);
  for(let i=0;i<fps && frame;i++) frame=solve(frame.motion,origin);
  assert.equal(frame,undefined);
}
enableActorCrossfade();
for(const coat of ['orange','grey','white']) {
  openSkin(coat);
  for(const name of new Set([...names.flatMap(n=>n.split('/')),'playReady'])) {
    const [frames,fps] = CAT_ANIMATION_CLIPS[name];
    const segment = createRoomActivitySegment(name);
    assert.equal(segment.loop,false);
    resetCatActor();
    render({active:true,world,playback:idle});
    drawCat(.05);
    render({active:true,world,activityKey:name,travel:{path:[origin],duration:frames/fps,distance:0,jump:false},
      playback:{kind:'segment',mood:'idle',segment}});
    const samples = [];
    for(let i=0;i<Math.floor(frames*30/fps);i++) {
      drawCat(1/30);
      if(i%3===0) {
        const pose = actorBones();
        for(const joint of ['head','tailTip','ear.L','L.front.paw','R.front.paw','pelvis'])
          assert.ok(pose[joint].every(Number.isFinite),coat+' '+name+' '+joint);
        samples.push(pose);
      }
    }
    const distance = (a,b) => Math.hypot(...a.slice(12,15).map((v,i)=>v-b[12+i]))/world.catScale;
    const excursion = joint => Math.max(...samples.map(s=>distance(s[joint],samples[0][joint])));
    assert.ok(excursion('head')>.045,coat+' '+name+' has visible intent');
    if(name==='chaseTail') assert.ok(excursion('head')>1);
    if(name==='chaseBug') for(const side of ['L','R']) assert.ok(excursion(side+'.front.paw')>.33);
    if(name==='bellyPlay'||name==='playTumble') assert.ok(excursion('L.front.paw')>.7);
    assert.ok(actorState().clipTime > frames/fps-.09);
  }
  console.log('Verified',coat,'daytime play, finite joints, visible gestures and full clip timing.');
}
resetCatActor();
const paws = {value:[]};
render({active:true,world:lampWorld,playback:idle,initialPosition:touch.native.path[0]});
drawCat(.05);
render({active:true,world:lampWorld,activityKey:'arc',travel:touch.native,pawPositions:paws,
  playback:{kind:'segment',mood:'idle',segment:createRoomActivitySegment('batToy')}});
let swing=STILL_SHADE,peak=0;
for(let i=0;i<240;i++) {
  drawCat(1/60);
  const reaction=shadeSwing(swing,arc,paws.value,.18*lampWorld.radius,1/60);
  swing=reaction.motion;
  peak=Math.max(peak,Math.abs(reaction.angle));
}
assert.ok(peak>.03,'Rendered paw reaches lamp at '+lampFoot(arc));
console.log('Verified sofa loading, release, actual lamp contact, near miss and ambient priorities.');

// An actual sitting pose moves with the cushion, while pathfinding and saved
// furniture placements keep the unloaded seat height.
for (const modelId of ['sofaA', 'sofaB', 'sofaCornerSage', 'sofaCreamCloud', 'chairRockingOak']) {
  const couch = { decorationId:modelId, instanceId:'rest', offset:{x:0,y:.12}, rotationDegrees:25 };
  const scene = buildNativeRoomWorld({...options,decorations:[couch]});
  const sofa = scene.objects[0], saved = JSON.stringify(sofa);
  const positionValue = {value:sofa.seat}, pressure = {value:undefined};
  const travel = {path:[sofa.seat],duration:2,distance:0,jump:false,heading:sofa.seatHeading};
  const props = {active:true,world:scene,travel,pressure,positionValue,initialPosition:sofa.seat,
    playback:{kind:'segment',mood:'idle',segment:createRoomActivitySegment('sit')}};
  resetCatActor();
  render(props);
  for(let i=0;i<60;i++) drawCat(1/60);
  assert.equal(pressure.value?.id,'rest');
  assert.ok(positionValue.value[1]<sofa.seat[1]-.008*sofa.scale,modelId+' carries the rendered cat');
  assert.equal(actorState().position[1],sofa.seat[1]);
  assert.equal(JSON.stringify(sofa),saved);
  render({...props,reduceMotion:true});
  drawCat(1/60);
  assert.equal(positionValue.value[1],sofa.seat[1]);
}
console.log('Verified visible cat weight, stable navigation and Reduce Motion on rotated upholstered seats.');
