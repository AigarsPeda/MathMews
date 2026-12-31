/** Support loss, active recovery and endurance on the shipped cat. */
import assert from 'node:assert/strict';
import {openSkin,resetCatActor,drawCat,render,actorState,load,walking,idle,enableActorCrossfade} from './check-cat-turning.mjs';
const {advanceCatBody,catMassProperties}=load('@/utils/cat-body-dynamics');
const {HIND_MUSCLES,stepMuscle,pathLength}=load('@/utils/cat-musculotendon');
const {CAT_MASS_KG}=load('@/utils/cat-muscle-dynamics');
const {catPacedPath,catWalkTiming}=load('@/utils/native-cat-locomotion');
const {FLOOR_Y}=load('@/utils/native-room-world');
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const sum=a=>a.reduce((s,n)=>s+n,0);
const points=Array.from({length:24},()=>[0,0,0]);
const pads=[[-.06,-.22,.13],[.06,-.22,.13],[-.06,-.22,-.13],[.06,-.22,-.13]];
const weight=CAT_MASS_KG*9.81;
const fresh=[1,1,1,1];
const base=contacts=>contacts.map(c=>({normal:c*weight/Math.max(1,sum(contacts)),side:0,forward:0}));
const neutral=base(fresh);
const translated=catMassProperties(points.map(()=>[4,2,-1]));
near(translated.centre[0],4);
near(translated.centre[1],2);
near(translated.inertia[1],catMassProperties(points).inertia[1]);
const extended=points.map(p=>[...p]);
extended[7]=[.12,0,-.4];
assert.ok(catMassProperties(extended).inertia[1]>translated.inertia[1]);

for(const fps of [30,60,120]){
  const dt=1/fps;
  let s=advanceCatBody(undefined,points,pads,neutral,fresh,dt,false,false);
  for(let i=0;i<fps;i++)s=advanceCatBody(s,points,pads,neutral,fresh,dt,false,false);
  near(Math.hypot(...s.angles),0);
  assert.equal(advanceCatBody(s,points,pads,neutral,fresh,0,false,false),s);
  const air=base([0,0,0,0]);
  const flying=advanceCatBody(s,extended,pads,air,fresh,dt,true,false);
  near(Math.hypot(...flying.momentum),0);
  assert.ok(Math.hypot(...flying.angles)>0,'tail movement counter-rotates the airborne body');
  assert.ok(flying.forces.every(f=>!f.normal&&!f.side&&!f.forward));
  const drop=advanceCatBody(s,points,pads,air,fresh,dt,false,false);
  near(drop.velocity[1],-9.81*dt);
  const catchStep=advanceCatBody(drop,points,pads,neutral,fresh,dt,false,false);
  assert.ok(sum(catchStep.forces.map(f=>f.normal))>weight);
  for(let missing=0;missing<4;missing++){
    const lost=base(fresh.map((_,i)=>i===missing?0:1));
    let perturbed=s,first;
    for(let i=0;i<fps*.2;i++){
      perturbed=advanceCatBody(perturbed,points,pads,lost,fresh,dt,false,false);
      assert.equal(perturbed.forces[missing].normal,0);
      near(sum(perturbed.forces.map(f=>f.normal)),weight);
      if(perturbed.reflex.some(v=>Math.abs(v)>.001))first??=i*dt;
    }
    assert.ok(first>=.05-dt-1e-8 && first<=.05+dt, 'delayed response '+first);
    const diagonal=3-missing;
    for(let k=0;k<4;k++)if(k!==missing && k!==diagonal)
      assert.ok(perturbed.forces[k].normal>perturbed.forces[diagonal].normal,'unloaded diagonal');
    assert.ok(Math.abs(perturbed.tail)>.001);
    for(let i=0;i<fps;i++)perturbed=advanceCatBody(perturbed,points,pads,neutral,fresh,dt,false,false);
    assert.ok(Math.hypot(...perturbed.angles)<.001,'stable after reloading');
    assert.ok(perturbed.history.length<=12);
  }
  console.log(fps,'FPS. Four separate support losses, recovery, contact impulse and airborne momentum passed.');
}

function exercise(m,hz){
  const path=pathLength(m,0);
  let u;
  for(let i=0;i<8*hz;i++)u=stepMuscle(m,u,path,1,1/hz,1);
  const tired=u;
  for(let i=0;i<24*hz;i++)u=stepMuscle(m,u,path,0,1/hz,0);
  assert.ok(u.fatigue<tired.fatigue*.08);
  for(let i=0;i<hz/5;i++)u=stepMuscle(m,u,path,1,1/hz,1);
  assert.ok(tired.force<u.force,'rest restores active force');
  return tired.fatigue;
}
const calf=exercise(HIND_MUSCLES[4],120);
near(calf,exercise(HIND_MUSCLES[4],60),.001);
assert.ok(calf>exercise(HIND_MUSCLES[8],120)*2);

enableActorCrossfade();openSkin('orange');resetCatActor();
const scale=.3,home=[0,FLOOR_Y,-1.8],goal=[0,FLOOR_Y,1.8];
const world={width:390,height:420,catScale:scale,radius:.1,home,objects:[]};
render({active:true,world,playback:idle});drawCat(1/30);
const paces=[];
for(let n=0;n<6;n++){
  const path=catPacedPath(n%2?[goal,home]:[home,goal],scale);
  const timing=catWalkTiming(path,scale,'run',undefined,false,true);
  const props={active:true,world,playback:walking,activityKey:'track'+n,
    travel:{path,...timing,distance:3.6,jump:false,awaitCompletion:true}};
  render(props);
  let frames=0,slowed=false;
  do {
    const before=actorState().elapsed;
    drawCat(1/30);frames++;
    const s=actorState();
    if(frames>2 && s.gait==='run' && s.elapsed>before && s.elapsed-before<.95/30)slowed=true;
    assert.ok(s.body.angles.every(Number.isFinite));
  }while(actorState().elapsed<actorState().routeDuration && frames<400);
  const s=actorState();
  near(s.position[2],path.at(-1)[2]);
  assert.ok(frames<400);
  paces.push(s.body.pace);
  if(n===5){
    assert.ok(slowed,'fatigue changes actual distance playback');
    const before=JSON.stringify([s.body,s.muscleState]);
    render({...props,active:false});drawCat(1);render(props);drawCat(0);
    assert.equal(JSON.stringify([actorState().body,actorState().muscleState]),before);
  }
}
assert.ok(paces[5]<paces[0]-.05);
render({active:true,world,playback:idle});
for(let i=0;i<30*18;i++)drawCat(1/30);
near(actorState().body.pace,1);
console.log('Pace after each run',paces.map(v=>v.toFixed(3)).join(' '),'after 18 s idle',actorState().body.pace);
render({active:true,world,playback:idle,reduceMotion:true});drawCat(.1);
assert.equal(actorState().body,undefined);
assert.equal(actorState().muscleState.length,0);
