/** Physics checks and paired measurements immediately before/after the actor's
 * muscle solver. Run with --profile=/tmp/file.json to record the jump trace. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, openSkin, render, drawCat, actorState, actorBones, resetCatActor, enableActorCrossfade } from './check-cat-turning.mjs';

const { HIND_MUSCLES, FORE_MUSCLES, AXIAL_MUSCLES, stepMuscle, tendonForce, tendonEnergy,
  fibreForce, pathLength } = load('@/utils/cat-musculotendon');
const { CAT_MASS_KG, supportForces, METRES_PER_RIG_UNIT } = load('@/utils/cat-muscle-dynamics');
const {planCatJump,catFlightPoint} = load('@/utils/cat-takeoff');
const jump = load('@/constants/cat-jump.json');
const profile=process.argv.find(arg=>arg.startsWith('--profile='))?.slice(10);
const trace=[];
const close = (x,y,tol,label) => assert.ok(Math.abs(x-y)<=tol,label+' '+x+' vs '+y);
const sum = a=>a.reduce((s,n)=>s+n,0);
const magnitude = (m,k)=>Math.hypot(m[k],m[k+1],m[k+2]);
const distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));

const soleus=HIND_MUSCLES.find(m=>m.name==='soleus');
assert.equal(tendonForce(-.1),0);
assert.equal(tendonEnergy(soleus,-.01),0);
assert.ok(fibreForce(1,-.4,.7)<fibreForce(1,0,.7) && fibreForce(1,0,.7)<fibreForce(1,.4,.7));
assert.ok(fibreForce(1.25,0,0)>0 && fibreForce(.8,0,0)===0);
const h=1e-6;
for(const strain of [.001,.023,.045,.05,.09]) {
  const gradient=(tendonEnergy(soleus,strain+h)-tendonEnergy(soleus,strain-h))/(2*h*soleus.slack);
  close(gradient,soleus.maxForce*tendonForce(strain),1e-5,'energy gradient equals tensile force');
}
for(const [strain,stiffness] of [[Math.log(4)/60,8],[.06,30]])
  close((tendonForce(strain+h)-tendonForce(strain-h))/(2*h),stiffness,.0001,'normalized tangent stiffness');

for(const m of [...FORE_MUSCLES,...HIND_MUSCLES,...AXIAL_MUSCLES]) {
  const rest=pathLength(m,0);
  close((pathLength(m,-h)-pathLength(m,h))/(2*h),m.arm,1e-9,'moment arm');
  close((pathLength(m,0,-h)-pathLength(m,0,h))/(2*h),m.secondArm,1e-9,'second moment arm');
  let s=stepMuscle(m,undefined,rest,0,0);
  let stored=0,released=0,peak=0;
  for(let n=0;n<150;n++) {
    const path=rest+.07*m.optimal*Math.max(0,1-Math.abs(n-50)/16);
    const previous=s;
    s=stepMuscle(m,previous,path,n<70?.68:0,1/120);
    const projection=Math.sqrt(s.fibre**2-(m.optimal*Math.sin(m.pennation))**2);
    const tension=fibreForce(s.fibre/m.optimal,s.velocity/(m.optimal*m.maxSpeed),s.activation)*projection/s.fibre;
    close(s.force/m.maxForce,tension,.001,'contractile/passive and tendon equilibrium');
    close(path,projection+m.slack*(1+s.strain),1e-6,'series length');
    assert.ok(s.force>=0 && s.energy>=0 && s.activation>=0 && s.activation<=1);
    if(s.power>0) released+=s.power/120;
    else stored-=s.power/120;
    peak=Math.max(peak,s.force);
  }
  close(stored-released,s.energy,1e-6,'net tendon work');
  assert.ok(stored>0 && released>.95*stored && peak>.5*m.maxForce && s.force<.02*m.maxForce,m.name);
  assert.equal(stepMuscle(m,s,rest,1,0),s,'no time, no change');
}
const contacts=[1,1,1,1], flight={duration:1,arc:.21,rise:.22};
close(sum(supportForces(contacts)),CAT_MASS_KG*9.81,1e-8,'standing body weight');
assert.ok(supportForces([1,0,0,0])[0]>supportForces(contacts)[0]);
assert.equal(sum(supportForces([0,0,0,0])),0);
// A floor catch must preserve the landing impulse throughout the
// handover, without immediately splitting it between both wrists.
let priorShare=0;
for(let ms=0;ms<=100;ms++) {
  const impact={...flight,phase:jump.touchdown+ms/1000,sinceTakeoff:.5+ms/1000,
    launch:{flightSeconds:.5,velocity:[1,1,1],mass:CAT_MASS_KG}};
  const loads=supportForces(contacts,{...impact,staggeredCatch:true});
  close(sum(loads),sum(supportForces(contacts,impact)),1e-8,'catch load conservation');
  const share=loads[1]/sum(loads);
  if(ms<=35)close(share,0,1e-10,'waiting for contact');
  if(ms>=68)close(share,.45,.005,'trailing wrist share');
  assert.ok(share>=priorShare-1e-10 && share-priorShare<.03,'abrupt wrist exchange');
  priorShare=share;
}
for(const [start,end,sign] of [[0,jump.takeoff,1],[jump.touchdown,1,-1]]) {
  let impulse=0;
  for(let i=0;i<500;i++) {
    const phase=start+(i+.5)*(end-start)/500;
    impulse+=(sum(supportForces(contacts,{...flight,phase}))-CAT_MASS_KG*9.81)*(end-start)/500;
  }
  close(impulse,CAT_MASS_KG*(4*flight.arc+sign*flight.rise)/(jump.touchdown-jump.takeoff),.001,'vertical impulse');
}

// Intercept the solver without modifying its input or replacing its result.
const native=load('@/utils/native-cat-muscles'),simulate=native.simulateCatMuscles;
const feet=['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
const hinges=['L.forelegjoint1','R.forelegjoint1','L.hindlegjoint1','R.hindlegjoint1'];
let before,after;
native.simulateCatMuscles=(...args)=>{
  before=actorBones();
  const result=simulate(...args);
  after=actorBones();
  return result;
};
enableActorCrossfade();
const floor=.068, home=[0,floor,0], scale=.3;
const world={width:390,height:420,catScale:scale,radius:.16,home,objects:[]};
const goal=[0,floor+.33,.80], plan=planCatJump(home,goal,.24,scale);
assert.ok(plan);
for(const coat of ['orange','grey','white']) {
  openSkin(coat);
  const peaks=[];
  for(const fps of [30,60,120]) {
    resetCatActor();
    const props={active:true,world,initialPosition:home,playback:{kind:'segment',segment:{assetKey:'jumpOn',loop:false}},
      travel:{path:[home,goal],heading:0,distance:.80,jump:true,...plan}};
    render(props);
    let drift=0,bend=0,peak=0,maxStrain=0,air=0,catchCount=0,energy=0,returning=false;
    for(let i=0;i<Math.ceil(fps*plan.duration);i++) {
      drawCat(1/fps);
      const {muscleState:chains,jumpPhase:phase,position}=actorState();
      const t=(phase-jump.takeoff)/(jump.touchdown-jump.takeoff);
      close(distance(position,catFlightPoint(home,plan.launch,t)),0,1e-7,'actor follows launch');
      const weights=supportForces(contacts,{phase,launch:plan.launch,duration:plan.duration});
      close(sum(chains.slice(0,4).map(s=>s.weight)),sum(weights),1e-6,'actor plays planned load');
      assert.equal(sum(chains.map(s=>s.units.length)),40);
      for(const [j,chain] of chains.entries()) {
        const specs=j<2?FORE_MUSCLES:j<4?HIND_MUSCLES:AXIAL_MUSCLES;
        for(const [k,u] of chain.units.entries()) {
          const m=specs[k];
          assert.ok(Object.values(u).every(Number.isFinite) && u.strain>=0 && u.force>=0 && u.strain<.12);
          const joint=after[(j%2?'R.':'L.')+m.name];
          if (joint) {
            const ratio=magnitude(joint,4)/magnitude(joint,0);
            const expected=1+.18*Math.tanh((u.fibre/m.optimal-1)/.18);
            close(ratio,expected**1.5,.0002,m.name+' skin follows fibre length');
          }
          maxStrain=Math.max(maxStrain,u.strain);
          peak=Math.max(peak,u.force);
        }
      }
      for(const name of feet) drift=Math.max(drift,distance(before[name],after[name])/scale);
      for(const name of hinges) bend=Math.max(bend,distance(before[name].slice(12,15),after[name].slice(12,15))*METRES_PER_RIG_UNIT*1000/scale);
      if(phase>jump.takeoff && phase<jump.touchdown) {
        air++;
        assert.ok(chains.slice(0,4).every(s=>s.weight===0),'no floor force in flight');
      }
      if(phase>=jump.touchdown && phase<jump.hindTouchdown) {
        catchCount++;
        assert.ok(chains[0].weight>0 && chains[2].weight===0,'front paws catch the landing');
      }
      const calf=chains[3].units[4];
      energy=Math.max(energy,calf.energy);
      if(calf.power>.01) returning=true;
      if(profile && coat==='orange' && fps===60)
        trace.push({phase,launch:plan.launch,position:[...position],scale,nodes:after,force:calf.force,strain:calf.strain,energy:calf.energy,
          front:chains[1].units[2].force,load:sum(chains.slice(0,4).map(s=>s.weight))});
      if(i===Math.floor(fps*.4)) {
        const snapshot=JSON.stringify(chains);
        render({...props,active:false});drawCat(.5);render(props);drawCat(0);
        assert.equal(JSON.stringify(actorState().muscleState),snapshot,'pause and resume preserve elastic history');
      }
    }
    assert.ok(air>0 && catchCount>0 && energy>.001 && returning);
    assert.ok(drift<.00001 && bend>.2 && bend<12,'paw matrix error '+drift+' joint motion mm '+bend);
    peaks.push(peak);
    console.log(coat,fps,'FPS peak N',peak.toFixed(2),'peak strain %',(maxStrain*100).toFixed(2),
      'joint motion mm',bend.toFixed(2),'max pad matrix error',drift.toExponential(2));
    render({...props,reduceMotion:true});drawCat(.25);
    assert.equal(actorState().muscleState.length,0);
  }
  assert.ok(Math.max(...peaks)/Math.min(...peaks)<1.1,'jump peak stable across frame rates');
}
if(profile) fs.writeFileSync(profile,JSON.stringify(trace));
