/** Column mechanics, sensory feedback and posed GLB attachments. */
import assert from 'node:assert/strict';
import { openSkin, resetCatActor, drawCat, render, actorState, actorBones,
  load, walking, idle, enableActorCrossfade } from './check-cat-turning.mjs';
const { VERTEBRAE, SPINAL_LINKS, advanceColumn }=load('@/utils/cat-vertebrae');
const { stepMotor }=load('@/utils/cat-sensorimotor');
const { stepChain }=load('@/utils/cat-muscle-dynamics');
const { FORE_MUSCLES }=load('@/utils/cat-musculotendon');
const { drawTrail }=load('@/utils/cat-trail/drawn-trail');
const { FLOOR_Y,projectWorld }=load('@/utils/native-room-world');
const n=VERTEBRAE.length;
assert.equal(n,28);
assert.equal(new Set(VERTEBRAE).size,n);
const zero=()=>Array(3*n).fill(0);
const torque=zero();
for(let i=0;i<3*n;i++) {
  assert.ok(SPINAL_LINKS[i%n].inertia[Math.floor(i/n)]>0);
  torque[i]=.001;
  const start=advanceColumn(undefined,torque,1/120);
  assert.ok(start.velocity[i]>0 && start.angle[i]>0);
  const neighbour=i+(i%n===n-1?-1:1);
  assert.ok(Math.abs(start.angle[neighbour])>1e-10);
  assert.notEqual(start.angle[neighbour],start.angle[i]);
  torque[i]=0;
  let end=start;
  for(let k=0;k<30;k++)end=advanceColumn(end,torque,1/30);
  assert.ok(Math.hypot(...end.angle)<1e-5 && Math.hypot(...end.velocity)<.0001);
}
function response(index,fps) {
  const pulse=zero();
  pulse[index]=.001;
  let state;
  for(let i=0;i<fps/2;i++)state=advanceColumn(state,pulse,1/fps);
  assert.equal(advanceColumn(state,pulse,0),state);
  return state;
}
const thoracic=response(2*n+12,120);
assert.deepEqual(response(2*n+12,30).angle,thoracic.angle);
assert.deepEqual(response(2*n+12,60).angle,thoracic.angle);
assert.ok(thoracic.angle[2*n+12]>response(2*n+23,120).angle[2*n+23]);
const limit=advanceColumn(undefined,zero().map(()=>100),.8);
assert.ok(limit.angle.every(v=>Number.isFinite(v)&&Math.abs(v)<=.065));

const body={forces:[0,0,0,0].map(()=>({normal:0})),reflex:[0,0,0,0]};
const cmd={gait:'trot',frequency:2,turn:0,phase:.24};
const step=(chains=[],contact=[0,0,0,0],posture=body,column=undefined)=>
  stepMotor(column?{column}:undefined,chains,posture,contact,cmd,1/60,false);
const base=step();
assert.equal(base.output.flat().length,40);
assert.ok(base.extend[0]>base.flex[0] && base.extend[1]<base.flex[1]);
assert.equal(base.extend[0],base.extend[3]);
assert.ok(step([],[1,0,0,0]).extend[0]>base.extend[0]);
assert.ok(step([],undefined,{...body,reflex:[.05,0,0,0]}).output[0][0]>base.output[0][0]);
const muscle=FORE_MUSCLES[0];
const sense=(length,force)=>step([{units:[{fibre:length*muscle.optimal,velocity:0,force}]}]);
const stretched=sense(1.2,0),loaded=sense(1,muscle.maxForce);
assert.ok(stretched.output[0][0]>base.output[0][0] && loaded.output[0][0]<base.output[0][0]);
const solve=m=>stepChain(FORE_MUSCLES,undefined,[0,0,0,0],[0,0,0,0],0,[1,0,0],1/60,1,0,m.output[0]);
assert.ok(solve(stretched).units[0].force>solve(loaded).units[0].force);
assert.notEqual(step([],undefined,body,response(26,60)).output[4][0],base.output[4][0]);
for(const gait of ['walk','trot','run']) {
  const peaks=[];
  for(let i=0;i<120;i++){
    const m=stepMotor(undefined,[],body,[0,0,0,0],{...cmd,gait,phase:i/120},1/120,false);
    peaks.push(m.output[4][0]);
  }
  assert.equal(peaks.filter((v,i)=>v>0.0001 && peaks[(i+119)%120]<=.0001).length,gait==='run'?1:2);
}
console.log('84 angular impulses, damping, cross-branch coupling, regional twist and sensory recruitment passed.');

const native=load('@/utils/native-cat-muscles'),simulate=native.simulateCatMuscles;
const seen=new Set();
native.simulateCatMuscles=(...args)=>{
  const before=actorBones(),result=simulate(...args),after=actorBones();
  const length=(nodes,a,b)=>Math.hypot(...[12,13,14].map(k=>nodes[a][k]-nodes[b][k]));
  for(const {i,parentIndex:j} of args[2].column) {
    const a=VERTEBRAE[i],b=j<0?i===6?'neck':'spine':VERTEBRAE[j];
    assert.ok(Math.abs(length(before,a,b)-length(after,a,b))<1e-6,a);
    if(after[a].some((v,k)=>Math.abs(v-before[a][k])>1e-7))seen.add(a);
  }
  return result;
};
enableActorCrossfade();
for(const coat of ['orange','grey','white']){
  openSkin(coat);resetCatActor();seen.clear();
  const home=[0,FLOOR_Y,-1.2],world={width:361,height:420,catScale:.28548,radius:.29,home,objects:[]};
  const travel=drawTrail(world,[home,[0,FLOOR_Y,.2],[1,FLOOR_Y,1]].map(p=>projectWorld(p,361)),true).beats[0].native;
  render({active:true,world,playback:idle});drawCat(0);
  const props={active:true,world,playback:walking,activityKey:'drawn',travel};
  render(props);
  for(let i=0;i<90;i++)drawCat(1/60);
  assert.equal(seen.size,n);
  const {cord}=actorState();
  assert.ok(cord.column.angle.every(v=>Number.isFinite(v)&&Math.abs(v)<=.065));
  assert.ok(cord.motor.output.flat().every(v=>Number.isFinite(v)&&Math.abs(v)<=.15));
  const snapshot=JSON.stringify(cord);
  render({...props,active:false});drawCat(.5);render(props);drawCat(0);
  assert.equal(JSON.stringify(actorState().cord),snapshot);
  render({...props,reduceMotion:true});drawCat(.1);
  assert.equal(actorState().cord,undefined);
  console.log(coat,'all 28 links move with fixed joint lengths. Pause and reduced motion passed.');
}
