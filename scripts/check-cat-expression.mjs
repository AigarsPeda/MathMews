/** Exercise secondary movement on the real rig without changing root/foot contacts. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {load,openSkin,resetCatActor,render,drawCat,actorState,actorBones,enableActorCrossfade} from './check-cat-turning.mjs';
const {catJumpExpression,catTrailFinish}=load('@/utils/native-cat-expression');
const floor=load('@/utils/native-room-world').FLOOR_Y;
const preview=process.argv.includes('--preview'),coats=preview?['orange']:['orange','grey','white'],rates=preview?[60]:[30,60,120];
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const determinant=m=>Math.abs(m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]));
for(const phase of [0,1])assert.ok(Object.values(catJumpExpression(phase,[0,0,0],[1,.5,0],.5)).every(value=>Math.abs(value)<1e-12),'Secondary jump poses meet the unchanged endpoints');
assert.ok(catJumpExpression(.4,[0,0,0],[1,.5,0],.5).headPitch<0,'Look up toward a higher landing');
assert.ok(catJumpExpression(.4,[0,.5,0],[1,0,0],.5).headPitch>0,'Look down toward a lower landing');
assert.ok(Math.abs(catJumpExpression(.4,[0,0,0],[1.5,.5,0],.5).tailBase)>
  Math.abs(catJumpExpression(.4,[0,0,0],[.4,0,0],.5).tailBase),'Longer/higher jumps have more tail follow-through');
for(const finish of ['loop','spiral','zigzag','floor','perch','course']) {
  for(const time of [0,2,3])assert.equal(catTrailFinish(time,finish),undefined);
  assert.ok(Math.abs(catTrailFinish(.45,finish).tilt)>.13);
  assert.ok(Math.abs(catTrailFinish(.6,finish).tip)>.3);
  assert.ok(Math.abs(catTrailFinish(1.01,finish).tip)<.2);
}
assert.equal(catTrailFinish(.5,undefined),undefined);
enableActorCrossfade();
const poses=[],ends=[];
const world={width:390,height:420,catScale:.5,radius:.28,home:[0,floor,0],objects:[{
  instanceId:'mouse',modelId:'toy-mouse',movable:true,solid:false,collidable:true,position:[-.5,floor,1.5],heading:0,scale:1,
  min:[-.6,floor,1.4],max:[-.4,floor+.15,1.6],
}]};
function checkDirectedLooks(coat) {
  openSkin(coat);
  const bowl = {...world.objects[0], modelId:'bowlTan', movable:false, position:[-.7,floor,.6], max:[-.6,floor+.1,.7]};
  function trace(clip, options, frames) {
    resetCatActor();
    render({active:true, world:{...world, objects:[bowl]}, playback:{kind:'segment', segment:{assetKey:clip, loop:clip==='sad'}}, ...options});
    return Array.from({length:frames}, () => {
      drawCat(1/60);
      const {position, attentionYaw, attentionPitch} = actorState();
      return {position:[...position], yaw:attentionYaw, pitch:attentionPitch};
    });
  }
  const hungry = trace('sad', {hungry:true}, 130);
  assert.ok(hungry.some(frame => frame.yaw < -.15), 'Hungry cat turns toward the placed bowl');
  assert.ok(hungry.every(frame => distance(frame.position, world.home) < 1e-7), 'Food glance keeps the paws in place');
  for (const options of [{hungry:false}, {hungry:true, reduceMotion:true}, {hungry:true, world:{...world, objects:[]}}])
    assert.ok(trace('sad', options, 130).every(frame => Math.abs(frame.yaw) < 1e-6), 'Food glance requires hunger, a feeder and enabled motion');
  const landing = [0,floor+.5,1];
  const travel = {path:[world.home,landing], duration:1, distance:1, jump:true, heading:0};
  const ordinary = trace('jumpOn', {travel}, 75);
  const voluntary = trace('jumpOn', {travel:{...travel, voluntaryPerch:landing}}, 75);
  assert.ok(voluntary.slice(0,16).some((frame,i) => frame.pitch < ordinary[i].pitch-.05), 'A voluntary jump looks up during preparation');
  assert.ok(voluntary.every((frame,i) => distance(frame.position, ordinary[i].position)<1e-7), 'The glance preserves the jump trajectory');
  for (const reduceMotion of [false, true]) {
    resetCatActor();
    let completed = 0;
    render({active:true, world, reduceMotion, onAnimationComplete:() => completed++,
      playback:{kind:'segment', segment:{assetKey:'petLean', loop:false}}});
    let firstEye, deepestBlink = Infinity;
    for (let i=0; i<165; i++) {
      drawCat(1/60);
      const eye = determinant(actorBones()['eye.L']);
      firstEye ??= eye;
      deepestBlink = Math.min(deepestBlink, eye);
      if (reduceMotion) assert.ok(Math.abs(eye-firstEye)<1e-7, 'Petting holds its expression under Reduce Motion');
    }
    if (!reduceMotion) assert.ok(deepestBlink < firstEye*.35, 'The lean includes a slow blink');
    assert.equal(completed, 1, 'Petting releases the care action once');
  }
}
const { petEarAt, petZoneAt, petReaction } = load('@/utils/cat-petting');
function checkStrokes(coat, fps, reduceMotion) {
  resetCatActor();
  const petting = { touch: {}, areas: {} };
  const camera = { x: 120, y: 145, scale: 4.7 };
  let completed = 0;
  render({ active: true, world, playback: { kind: 'segment', segment: { assetKey: 'petLean', loop: false } },
    petting, reduceMotion, onAnimationComplete: () => completed++ });
  const wait = seconds => { for (let i=0; i<fps*seconds; i++) drawCat(1/fps); };
  wait(1);
  const target = zone => {
    const { head, chest, hips, unit } = petting.areas.value;
    assert.ok(hips.x - head.x > .65*unit, 'Flank remains visible');
    const { x, y } = zone === 'petHead' ? head : { x: (chest.x+hips.x)/2,
      y: (chest.y+hips.y)/2 + (zone === 'petBack' ? -.24 : .22)*unit };
    return petZoneAt({ x: camera.x+x*camera.scale, y: camera.y+y*camera.scale },
      camera, petting.areas.value, petting.touch.value?.zone);
  };
  const initial = actorBones();
  const areas = petting.areas.value;
  assert.equal(areas.ears.length, 2);
  for (const [index, ear] of areas.ears.entries()) {
    assert.equal(petEarAt({ x: camera.x+ear.x*camera.scale, y: camera.y+ear.y*camera.scale }, camera, areas), index);
  }
  assert.equal(petEarAt({ x: -100, y: -100 }, camera, areas), undefined);
  for (const zone of ['petHead','petBack','petBelly']) {
    assert.equal(target(zone), zone);
    petting.touch.value = { zone, distance: 0, ear: zone === 'petHead' ? 0 : undefined };
    wait(.4);
    const pose = actorBones();
    if (zone === 'petHead') {
      const [left,right] = actorState().earPitch;
      if (reduceMotion) assert.equal(left,0);
      else assert.ok(left-right > .2, 'The ear under the finger folds independently');
    }
    if (zone === 'petHead') assert.ok(determinant(pose['eye.L']) < .01, 'Eyes close during a chin lift');
    if (zone === 'petBack') assert.ok(pose.spine[13] > initial.spine[13]+.03, 'Back rounds up under the finger');
    if (zone === 'petBelly') assert.ok(pose['R.front.paw'][13] > initial['R.front.paw'][13]+.04, 'Tickle curls the near paw');
    wait(.5);
    if (reduceMotion) assert.ok(distance(pose.head,actorBones().head) < 1e-6, 'Hold each accessible pose');
    assert.equal(completed, 0, 'A continuous stroke keeps the close-up active');
    assert.ok(distance(actorState().position,world.home)<1e-7, 'Stroking cannot drag the cat off its spot');
  }
  petting.touch.value = undefined;
  wait(.5);
  assert.equal(actorState().stroke.zone, undefined);
  if (reduceMotion) petting.touch.value = 'done';
  wait(reduceMotion ? .1 : 7);
  assert.equal(completed, 1, `${coat}/${fps}: Done and timeout each release the action once`);
}
const holding = { zone:'petHead', distance:0 };
const start = petReaction(undefined, holding, 0);
assert.ok(petReaction(start, {...holding, distance:.1}, 1/60).elapsed > petReaction(start, holding, 1/60).elapsed);
for (const coat of coats) {
  checkDirectedLooks(coat);
  for (const fps of rates) for (const reduced of [false,true]) checkStrokes(coat, fps, reduced);
}

for(const coat of coats)for(const fps of rates) {
  openSkin(coat);resetCatActor();
  const props={active:true,world,activityKey:'held-sit',playback:{kind:'segment',segment:{assetKey:'sit',loop:false}},
    travel:{path:[world.home],duration:30,distance:0,jump:false,heading:0}};
  render(props);
  if(coat==='orange'&&fps===60)for(const name of ['expressionTime','lookCycle','attentionYaw','attentionPitch'])delete actorState()[name];
  let last,maximum=0,angularStep=0,blinkMin=Infinity,blinkMax=0,attentionMotion=0,earMin=Infinity,earMax=-Infinity;
  const samples={};
  for(let i=0;i<fps*16.5;i++) {
    drawCat(1/fps);const state=actorState(),bones=actorBones();
    assert.ok(distance(state.position,world.home)<1e-7,'Quiet looks do not move the root');
    if(i>fps*4) {
      const eye=determinant(bones['eye.L']);blinkMin=Math.min(blinkMin,eye);blinkMax=Math.max(blinkMax,eye);
    }
    // Compare an ear axis in the head frame, so a head turn alone cannot
    // satisfy the independent-ear regression.
    const h=bones.head,e=bones['ear.L'];
    const relative=[0,1,2].reduce((sum,k)=>sum+h[k]*e[8+k],0)/(Math.hypot(...h.slice(0,3))*Math.hypot(...e.slice(8,11)));
    earMin=Math.min(earMin,relative);earMax=Math.max(earMax,relative);
    if(last)for(const name of ['head','tailTip','ear.L','ear.R']) {
      maximum=Math.max(maximum,distance(bones[name].slice(12,15),last[name].slice(12,15))/world.catScale);
      for(const column of [0,4,8]) {
        const a=bones[name].slice(column,column+3),b=last[name].slice(column,column+3);
        const dot=a.reduce((sum,value,k)=>sum+value*b[k],0)/(Math.hypot(...a)*Math.hypot(...b));
        angularStep=Math.max(angularStep,Math.acos(Math.max(-1,Math.min(1,dot))));
      }
    }
    attentionMotion=Math.max(attentionMotion,Math.abs(state.attentionYaw));last=bones;
    for(const time of [2,6,9,15])if(i+1===time*fps)samples[time]=bones;
    if(coat==='orange'&&fps===60&&i%3===0)poses.push({action:'awake',time:i/fps,nodes:bones,position:[...state.position],scale:world.catScale,
      sofa:{modelId:'sofaA',position:[0,-5,0],heading:0,scale:1}});
    if(i===fps*6) {
      const frozen=bones,clock=state.expressionTime;render({...props,active:false});drawCat(.5);
      for(const[name,matrix]of Object.entries(frozen))assert.ok(distance(actorBones()[name],matrix)<1e-7,'Pause freezes secondary motion and face animation');
      assert.equal(actorState().expressionTime,clock);render(props);drawCat(0);
    }
  }
  assert.ok(earMax-earMin>.02,'The ear turns independently of the head');
  assert.ok(attentionMotion>.08,'The cat notices an actual nearby toy');
  assert.ok(blinkMin<blinkMax*.25,'An awake held pose keeps blinking beyond the first animation cycle');
  assert.ok(maximum<.65/fps+.012,`${coat}/${fps}: expression transitions have no head/tail pop (${maximum})`);
  assert.ok(angularStep<1.5/fps+.002,`${coat}/${fps}: head/tail rotations stay continuous (${angularStep})`);
  ends.push({coat,fps,samples});
  assert.ok(Math.abs(actorState().attentionYaw)>.08,'Interrupt the cat during an active look, not only in a quiet interval');
  const position=[...actorState().position];
  render({...props,activityKey:'jump',playback:{kind:'segment',segment:{assetKey:'jumpOn',loop:false}},
    travel:{path:[position,[1,floor+.4,0]],duration:.9,distance:1,jump:true,heading:Math.PI/2}});
  for(let i=0;i<fps*2;i++)drawCat(1/fps);
  assert.ok(Math.abs(actorState().attentionYaw)<1e-5,'Resting attention yields to a new command');
  resetCatActor();render({...props,activityKey:'reduced',reduceMotion:true});drawCat(.1);
  const reduced=actorBones();for(let i=0;i<fps;i++)drawCat(1/fps);
  for(const name of ['head','tailTip','eye.L','ear.L','ear.R'])assert.ok(distance(actorBones()[name],reduced[name])<1e-6,'Reduce Motion keeps the expression still');
  for(const clip of ['curlSleep','eating','batToy']) {
    resetCatActor();render({...props,activityKey:clip,playback:{kind:'segment',segment:{assetKey:clip,loop:true}}});
    for(let i=0;i<fps*3;i++)drawCat(1/fps);
    assert.equal(actorState().attentionYaw,0,'Sleep, care and play keep their authored attention');
  }
}
for(const coat of coats) {
  const reference=ends.find(x=>x.coat===coat&&x.fps===rates[rates.length-1]);
  for(const row of ends.filter(x=>x.coat===coat))for(const time of [2,6,9,15])for(const name of ['head','tailTip','ear.L','ear.R'])
    assert.ok(distance(row.samples[time][name],reference.samples[time][name])<.012,'Quiet expression positions and rotations are consistent across frame rates');
}
fs.writeFileSync('/tmp/brainpet-expression-rest.json',JSON.stringify(poses));
console.log(`Verified ${coats.join('/')} at ${rates.join('/')} FPS: continued held-pose blinks, nearby-toy attention, independent ear swivels/flicks, continuous head/tail movement, unchanged roots, pauses, command handoff, sleep/care/play and Reduce Motion.`);
