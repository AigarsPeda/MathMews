/** Exercise the real draw worklet against each shipped GLB skeleton, including IK. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';

const identity = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
// Column-major transforms for every joint of every simulated frame.
function multiply(a,b) {
  const result = new Array(16);
  for (let column=0; column<16; column+=4) {
    for (let row=0; row<4; row++) {
      result[column+row] = a[row]*b[column] + a[row+4]*b[column+1] +
        a[row+8]*b[column+2] + a[row+12]*b[column+3];
    }
  }
  return result;
}
function matrix(t=[0,0,0],q=[0,0,0,1],s=[1,1,1]) {
  const [x,y,z,w]=q;
  return [(1-2*y*y-2*z*z)*s[0],(2*x*y+2*z*w)*s[0],(2*x*z-2*y*w)*s[0],0,
    (2*x*y-2*z*w)*s[1],(1-2*x*x-2*z*z)*s[1],(2*y*z+2*x*w)*s[1],0,
    (2*x*z+2*y*w)*s[2],(2*y*z-2*x*w)*s[2],(1-2*x*x-2*y*y)*s[2],0,...t,1];
}
export class Transform {
  constructor(data=identity) { this.data=[...data]; }
  get translation() { return this.data.slice(12,15); }
  translate(t) { return new Transform(multiply(matrix(t),this.data)); }
  scaling(s) { return new Transform(multiply(matrix(undefined,undefined,s),this.data)); }
  rotate(angle,axis) { const sine=Math.sin(angle/2);return new Transform(multiply(matrix(undefined,[...axis.map(v=>v*sine),Math.cos(angle/2)]),this.data)); }
}
let slots=[],cursor=0,effects=[],draw,asset,animator,rootTransform=new Transform(),locals,parents,model,read;
const rootEntity={root:true};
let crossfadeEnabled=false, animatedNodes;
let deferredNotifications=null;
let planLatency = 0, resultLatency = 0, clock = 0, pendingPlans = [], pendingResults = [];
let onPlanTime;
export function delayCatPlans(seconds, solveSeconds = 0, measure) {
  planLatency = seconds;
  resultLatency = solveSeconds;
  onPlanTime = measure;
}
// The solver has already sampled occupants when it starts working. Delay
// publication separately to exercise stale answers while the scene moves.
function sharedValue(value) {
  if (!resultLatency) return { value };
  return {
    get value() { return value; },
    set value(next) {
      if (next?.searchId !== undefined || next?.route?.occupants && (next.route.legs || next.route.packed)) pendingResults.push({ due: clock + resultLatency, run: () => { value = next; } });
      else value = next;
    },
  };
}
function world(i) { return new Transform(multiply(parents.has(i)?world(parents.get(i)).data:rootTransform.data,locals[i].data)); }
const transforms={createIdentityMatrix:()=>new Transform(),
  getWorldTransform:e=>e.root?rootTransform:world(e.i), getTransform:e=>e.root?rootTransform:locals[e.i],
  setTransform(e,m) { if(e.root)rootTransform=m;else locals[e.i]=m; } };
function memo(fn,deps) { const i=cursor++,old=slots[i];if(!old||deps.some((v,k)=>!Object.is(v,old.deps[k])))slots[i]={deps,value:fn()};return slots[i].value; }
const mocks={
  react:{useMemo:memo,useCallback:(fn,deps)=>memo(()=>fn,deps),useRef:v=>memo(()=>({current:v}),[]),
    useEffect(fn,deps) { const i=cursor++,old=slots[i];if(!old||deps.some((v,k)=>!Object.is(v,old.deps[k]))){slots[i]={deps};effects.push(fn);} }},
  'react-native-worklets-core':{useSharedValue:v=>memo(()=>sharedValue(v),[]),Worklets:{createRunOnJS:fn=>(...args)=>{
    if (planLatency && args[4]?.legs) {
      pendingPlans.push({ due: clock + planLatency, run: () => {
        const start = performance.now();
        fn(...args);
        onPlanTime?.(performance.now() - start);
      } });
      return;
    }
    if(deferredNotifications)deferredNotifications.push(()=>fn(...args));else fn(...args);
  }}},
  'react-native-filament':{useModel:()=>({state:'loaded',asset,rootEntity}),useAnimator:()=>animator,
    useFilamentContext:()=>({transformManager:transforms}),RenderCallbackContext:{useRenderCallback:fn=>{draw=fn;}}},
  './use-model-shadows':{useModelShadows(){}},
};
const cache=new Map();
function load(id) {
  if(id in mocks)return mocks[id];if(/\.(glb|png|webp)$/.test(id))return id;
  const base=path.resolve(id.startsWith('@/')?id.slice(2):id),file=fs.existsSync(base)?base:['.ts','.tsx','.json'].map(ext=>base+ext).find(fs.existsSync);
  assert.ok(file,id);if(cache.has(file))return cache.get(file).exports;
  const module={exports:{}};cache.set(file,module);
  if(file.endsWith('.json'))module.exports=JSON.parse(fs.readFileSync(file,'utf8'));
  else vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,
    {module,exports:module.exports,require:load,Math,Date,Map,Set,global:{}});
  return module.exports;
}
function openSkin(skin) {
  openAnimatedModel(`assets/3d/native/cat-${skin}.glb`, 'idle');
}
// Reuse the same Filament transforms and clip interpolation for the household.
export function openAnimatedModel(file, initial) {
  const bytes=fs.readFileSync(file),length=bytes.readUInt32LE(12),binary=bytes.subarray(28+length);
  model=JSON.parse(bytes.subarray(20,20+length));parents=new Map();model.nodes.forEach((node,i)=>node.children?.forEach(child=>parents.set(child,i)));
  read=index=>{const a=model.accessors[index],v=model.bufferViews[a.bufferView],width={SCALAR:1,VEC3:3,VEC4:4}[a.type];
    return Array.from({length:a.count},(_,row)=>Array.from({length:width},(_,k)=>binary.readFloatLE((v.byteOffset??0)+(a.byteOffset??0)+row*(v.byteStride??width*4)+k*4)));};
  // Decode only the clips exercised by this actor instance.
  const decoded=[];
  function channels(index) {
    const animation=model.animations[index];
    return decoded[index]??=animation.channels.map(channel=>{
      const sampler=animation.samplers[channel.sampler];
      return {...channel,times:read(sampler.input).flat(),output:read(sampler.output)};
    });
  }
  animator={getAnimationCount:()=>model.animations.length,getAnimationName:i=>model.animations[i].name,
    getAnimationDuration:i=>{
      const animation=model.animations[i], input=animation.samplers[animation.channels[0].sampler].input;
      return model.accessors[input].max?.[0]??Math.max(...read(input).flat());
    },applyCrossFade(index,time,alpha){
      if(!crossfadeEnabled)return;
      const current=animatedNodes;this.applyAnimation(index,time);const previous=animatedNodes;
      animatedNodes=current.map((node,i)=>{
        const result={...node};
        for(const [key,fallback]of [['translation',[0,0,0]],['scale',[1,1,1]],['rotation',[0,0,0,1]]]) {
          const a=previous[i][key]??fallback;let b=node[key]??fallback;
          if(key==='rotation'&&a.reduce((sum,v,k)=>sum+v*b[k],0)<0)b=b.map(v=>-v);
          let value=a.map((v,k)=>v+(b[k]-v)*alpha);
          if(key==='rotation'){const n=Math.hypot(...value);value=value.map(v=>v/n);}
          result[key]=value;
        }
        return result;
      });
      locals=animatedNodes.map(n=>new Transform(n.matrix??matrix(n.translation,n.rotation,n.scale)));
    },updateBoneMatrices(){},
    applyAnimation(index,time) {
      const nodes=model.nodes.map(n=>({...n}));
      for(const channel of channels(index)) {
        const {times,output}=channel;let end=times.findIndex(t=>t>=time);if(end<0)end=times.length-1;
        const start=Math.max(0,end-1),t=start===end?0:Math.max(0,Math.min(1,(time-times[start])/(times[end]-times[start])));
        let next=output[end];if(channel.target.path==='rotation'&&output[start].reduce((s,v,k)=>s+v*next[k],0)<0)next=next.map(v=>-v);
        let value=output[start].map((v,k)=>v+(next[k]-v)*t);if(channel.target.path==='rotation'){const d=Math.hypot(...value);value=value.map(v=>v/d);}
        nodes[channel.target.node][channel.target.path]=value;
      }
      animatedNodes=nodes;locals=nodes.map(n=>new Transform(n.matrix??matrix(n.translation,n.rotation,n.scale)));
    }};
  asset={getFirstEntityByName:name=>{const i=model.nodes.findIndex(n=>n.name===name);return i<0?undefined:{i};}};
  rootTransform=new Transform();
  animator.applyAnimation(initial ? model.animations.findIndex(a=>a.name===initial) : 0,0);
  return { asset, animator, transforms, rootEntity };
}
const {NativeCatActor,useCatModel}=load('@/components/pet/native/NativeCatActor');
const {catTurnDuration,catTurnPose,catTurnPaw,catTurnPawOrientation}=load('@/utils/native-cat-turn');
const { walk: walkSpec } = load('@/constants/cat-gaits.json');
const {catLaunchStep,catLaunchPaw}=load('@/utils/native-cat-walk-launch');
const {FLOOR_Y}=load('@/utils/native-room-world');
const idle={kind:'segment',segment:{assetKey:'idle',loop:true}},walking={kind:'segment',segment:{assetKey:'walk',loop:true}};
const pawNames=['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
// The harness supplies the hook dispatcher and effects for this render.
// eslint-disable-next-line react-hooks/rules-of-hooks
function render(props) { cursor=0;effects=[];NativeCatActor({model:useCatModel(props.skinId),...props});effects.forEach(fn=>fn());return draw; }
function point(name) { return world(asset.getFirstEntityByName(name).i).translation; }
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
const poses=[],launchPoses=[];
for(const skin of ['orange','grey','white']) {
  openSkin(skin);
  for(const fps of [30,60,120])for(const degrees of [-180,-135,-90,-70,-45,-23,23,45,70,90,110,135,179,180])for(const scale of [.3,.8]) {
    slots=[];rootTransform=new Transform();
    const room={width:390,height:420,catScale:scale,radius:.3,home:[0,FLOOR_Y,0],objects:[]};
    render({active:true,world:room,playback:idle});draw({timeSinceLastFrame:1/fps});
    const startHeading=Math.PI/4,heading=startHeading+degrees*Math.PI/180;
    const facing=Math.atan2(Math.sin(heading),Math.cos(heading)),angle=Math.atan2(Math.sin(facing-startHeading),Math.cos(facing-startHeading)),duration=catTurnDuration(angle);
    const initial=pawNames.map(point),neutral=initial.map(p=>{const x=(p[0]-room.home[0])/scale,z=(p[2]-room.home[2])/scale,c=Math.cos(startHeading),s=Math.sin(startHeading);return [x*c-z*s,(p[1]-FLOOR_Y)/scale,z*c+x*s];});
    const soles=pawNames.map(name=>transforms.getWorldTransform(asset.getFirstEntityByName(name)).data);
    const props={active:true,world:room,playback:idle,activityKey:'pivot',travel:{path:[room.home],heading:facing,duration:2,distance:0,jump:false}};
    render(props);
    for(let frame=1;frame<=Math.floor(duration*fps);frame++) {
      draw({timeSinceLastFrame:1/fps});
      const t=frame/fps/duration,body=catTurnPose(angle,t);
      assert.ok(distance(rootTransform.translation,room.home)<1e-7,'Turning keeps the root in place');
      const grounded=[];
      for(let i=0;i<4;i++) {
        const p=catTurnPaw(neutral[i],neutral[i],angle,t,i),c=Math.cos(startHeading),s=Math.sin(startHeading);
        const expected=[(p[0]*c+p[2]*s)*scale,FLOOR_Y+p[1]*scale,(p[2]*c-p[0]*s)*scale];
        assert.ok(distance(point(pawNames[i]),expected)<.004*scale,`${skin}/${degrees}/${fps} frame=${frame} t=${t}: ${pawNames[i]} reaches its planted/lifted target (${distance(point(pawNames[i]),expected)/scale})`);
        const orientation=catTurnPawOrientation(angle,t,i),basis=transforms.getWorldTransform(asset.getFirstEntityByName(pawNames[i])).data;
        for(const column of [0,4,8]) {
          const x=soles[i][column],y=soles[i][column+1],z=soles[i][column+2],c=Math.cos(orientation.heading),s=Math.sin(orientation.heading);
          // Recovery now rolls the toes up. Keep the same strict matrix
          // tolerance, including zero pitch for every planted support interval.
          const expected=[x*c+z*s,y,z*c-x*s],heading=startHeading+orientation.heading;
          const along=expected[0]*Math.sin(heading)+expected[2]*Math.cos(heading);
          const raised=along*Math.cos(orientation.pitch)-y*Math.sin(orientation.pitch);
          expected[0]+=(raised-along)*Math.sin(heading);
          expected[1]=along*Math.sin(orientation.pitch)+y*Math.cos(orientation.pitch);
          expected[2]+=(raised-along)*Math.cos(heading);
          assert.ok(distance(basis.slice(column,column+3),expected)<.002*scale,`${degrees} frame=${frame} paw=${i} axis=${column} sole error=${distance(basis.slice(column,column+3),expected)/scale}`);
        }
        if(Math.abs(p[1]-neutral[i][1])<1e-6)grounded.push(i);
      }
      assert.ok(grounded.length>=2,'A diagonal pair supports every step');
      if(grounded.length===2)assert.equal(grounded[0]+grounded[1],3,'Both supports span opposite corners');
      const head=transforms.getWorldTransform(asset.getFirstEntityByName('head')).data;
      const headYaw=Math.atan2(head[8],head[10]);
      const error=Math.atan2(Math.sin(headYaw-startHeading-body.heading-body.head),Math.cos(headYaw-startHeading-body.heading-body.head));
      assert.ok(Math.abs(error)<.02,`head ${degrees}/${fps} t=${t} error=${error} actual=${headYaw} expected=${startHeading+body.heading+body.head}`);
      if(frame===Math.round(duration*fps*.4)) {
        const before=model.nodes.map((_,i)=>world(i).data);
        render({...props,active:false});draw({timeSinceLastFrame:.5});
        before.forEach((m,i)=>assert.deepEqual(world(i).data,m,'Pausing freezes the head, every leg and the root mid-turn'));
        render(props);
      }
      if(skin==='orange'&&fps===60&&scale===.8&&[-90,90,180].includes(degrees)&&frame%6===0)poses.push({degrees,progress:t,
        nodes:actorBones()});
    }
  }
  for(const fps of [30,60,120])for(const degrees of [-135,-90,-45,45,90,135,179])for(const length of [.08,.5,1.5]) {
    slots=[];rootTransform=new Transform();
    const scale=.8,room={width:390,height:420,catScale:scale,radius:.3,home:[0,FLOOR_Y,0],objects:[]};
    render({active:true,world:room,playback:idle});draw({timeSinceLastFrame:1/fps});
    const angle=Math.PI/4+degrees*Math.PI/180,end=[Math.sin(angle)*length,FLOOR_Y,Math.cos(angle)*length],duration=length/(1.8*scale)+.18;
    let props={active:true,world:room,playback:walking,activityKey:'turn-walk',travel:{path:[room.home,end],distance:length,duration,jump:false}};
    render(props);
    let overlap=false,contacts=0,previousRoot=room.home,previousFeet=pawNames.map(point),previousProgress=0,previousPhase=0,paused=false;
    const turningDuration=catTurnDuration(degrees*Math.PI/180);
    for(let frame=1;frame<=Math.ceil((turningDuration+duration+.15)*fps);frame++) {
      draw({timeSinceLastFrame:1/fps});
      const state=slots.find(s=>s?.value?.value?.turnLeg!==undefined).value.value;
      const progress=(state.distance-state.launchDistance)/(state.walkStride*scale),feet=pawNames.map(point);
      if(state.launchStarted&&state.elapsed<state.routeDuration) {
        const moved=distance(rootTransform.translation,previousRoot);
        assert.ok(moved>1e-8,'Forward motion never pauses after the walking handoff starts');
        if(state.turnElapsed<state.turnDuration)overlap=true;
        const phase=state.distance/(state.walkStride*scale)+state.walkOffset;
        feet.forEach((p,i)=>{
          const step=catLaunchStep(state.launchPhase,progress,i);
          if(progress<.9&&step.progress===0) {
            contacts++;
            assert.ok(distance(p,state.launchFeet[i])<.004*scale,`${skin}/${degrees}/${length}/${fps}: first-stance paw ${i} stays fixed (${distance(p,state.launchFeet[i])/scale})`);
            const sole=transforms.getWorldTransform(asset.getFirstEntityByName(pawNames[i])).data;
            for(const column of [0,4,8])assert.ok(distance(sole.slice(column,column+3),state.launchSoles[i].slice(column,column+3))<.002*scale,'A planted sole cannot swivel with the torso during the handoff');
          }
          if(progress<.9&&!step.done) {
            const expected=catLaunchPaw(state.launchFeet[i],state.turnNeutral[i],p,rootTransform.translation,state.heading,scale,state.walkStride,state.launchPhase,progress,i);
            assert.ok(distance(p,expected)<.004*scale,`${skin}/${degrees}/${length}/${fps}: first walking swing ${i} stays within reach (${distance(p,expected)/scale})`);
          }
          if(progress>=step.end&&previousProgress<step.end) {
            const delta=(progress-step.end+1e-6)*state.walkStride*scale;
            const atContact=[rootTransform.translation[0]-Math.sin(state.heading)*delta,FLOOR_Y,rootTransform.translation[2]-Math.cos(state.heading)*delta];
            const landing=catLaunchPaw(state.launchFeet[i],state.turnNeutral[i],p,atContact,state.heading,scale,state.walkStride,state.launchPhase,step.end-1e-6,i);
            assert.ok(distance(p,landing)<.008*scale,`${skin}/${degrees}/${length}/${fps}: paw ${i} joins the authored stance at touchdown (${distance(p,landing)/scale})`);
          }
          const {offsets,stance}=walkSpec,gait=((phase-offsets[i])%1+1)%1,oldGait=((previousPhase-offsets[i])%1+1)%1;
          if(step.done&&previousProgress>=step.end&&gait<stance-.01&&oldGait<stance-.01&&gait>oldGait) {
            assert.ok(distance(p,previousFeet[i])<.004*scale,`${skin}/${degrees}/${length}/${fps} frame=${frame} paw=${i} progress=${progress} stride=${state.walkStride} slip=${distance(p,previousFeet[i])/scale}: The first touchdown joins the distance-driven planted walk without sliding`);
          }
          if(progress<.91)assert.ok(distance(p,previousFeet[i])<8/fps*scale,`${skin}/${degrees}/${length}/${fps} frame=${frame} paw=${i} progress=${progress} before=${previousProgress} step=${step.progress} jump=${distance(p,previousFeet[i])/scale}: no paw snaps at the turn/walk seam`);
        });
        if(progress>.2&&progress<.8&&!paused) {
          const before=model.nodes.map((_,i)=>world(i).data);
          render({...props,active:false});draw({timeSinceLastFrame:.5});
          props={...props,travel:{...props.travel,elapsed:Math.max(.001,state.elapsed-.02)}};
          render(props);draw({timeSinceLastFrame:0});
          before.forEach((m,i)=>assert.ok(distance(world(i).data,m)<1e-6,'A paused handoff retains its exact contacts, gait phase and crouch'));
          paused=true;
        }
        previousPhase=phase;
      }
      if(skin==='orange'&&fps===60&&length===1.5&&[-90,90,179].includes(degrees)&&frame%3===0
        &&frame/fps>turningDuration*.65&&frame/fps<turningDuration+.45) {
        launchPoses.push({degrees:degrees===179?180:degrees,progress:frame/fps,
          nodes:actorBones()});
      }
      previousRoot=rootTransform.translation;previousFeet=feet;previousProgress=progress;
    }
    assert.ok(overlap&&contacts>0,`${skin}/${degrees}/${length}: walking overlaps the turn while stance paws remain anchored`);
    assert.ok(distance(rootTransform.translation,end)<1e-6,'The blended start still reaches the exact destination');
  }
  for(const phase of [.3,.65,1.3]) {
    slots=[];rootTransform=new Transform();
    const room={width:390,height:420,catScale:.8,radius:.3,home:[0,FLOOR_Y,0],objects:[]};
    render({active:true,world:room,playback:idle});draw({timeSinceLastFrame:1/60});
    const travel={path:[room.home,[-1,FLOOR_Y,0]],duration:2,distance:1,jump:false};
    render({active:true,world:room,playback:walking,activityKey:'first-turn',travel});
    for(let i=0;i<Math.round(phase*60);i++)draw({timeSinceLastFrame:1/60});
    const before=pawNames.map(point),head=transforms.getWorldTransform(asset.getFirstEntityByName('head')).data;
    const yaw=Math.atan2(head[8],head[10]),spine=point('spine');
    render({active:true,world:room,playback:walking,activityKey:'interrupted',travel:{...travel,path:[room.home,[1,FLOOR_Y,0]]}});
    draw({timeSinceLastFrame:1/60});
    before.forEach((p,i)=>assert.ok(distance(p,point(pawNames[i]))<.004,'An interrupted turn keeps each visible paw contact'));
    const after=transforms.getWorldTransform(asset.getFirstEntityByName('head')).data;
    const change=Math.atan2(Math.sin(Math.atan2(after[8],after[10])-yaw),Math.cos(Math.atan2(after[8],after[10])-yaw));
    assert.ok(Math.abs(change)<.04,`Changing commands carries the head pose into the new anticipation: ${change} at ${phase}`);
    assert.ok(distance(spine,point('spine'))<.003,`Changing commands preserves the current body crouch: ${distance(spine,point('spine'))} at ${phase}: ${spine} -> ${point('spine')}`);
  }
  console.log(`Verified ${skin}: turn-to-walk overlap, short strides, fixed first contacts, continuous touchdowns, mid-handoff pause and interruptions at 30/60/120 FPS.`);
  slots=[];rootTransform=new Transform();
  {
    // Leave space for a full stride plus the landing blend after the hop.
    const room={width:390,height:420,catScale:.8,radius:.3,home:[0,FLOOR_Y,0],objects:[]},a=[.3,FLOOR_Y,0],b=[.6,FLOOR_Y,0],end=[1.8,FLOOR_Y,0];
    render({active:true,world:room,playback:idle});draw({timeSinceLastFrame:1/60});
    const legs=[{kind:'walk',path:[room.home,a],duration:.4},{kind:'hop',path:[a,b],duration:.9,arcHeight:.2},{kind:'walk',path:[b,end],duration:.9}];
    render({active:true,world:room,playback:walking,activityKey:'launch-hop-walk',travel:{path:[room.home,a,b,end],distance:end[0],duration:2.2,jump:false,legs}});
    for(let frame=0;frame<180;frame++) {
      draw({timeSinceLastFrame:1/60});
      const state=slots.find(s=>s?.value?.value?.turnLeg!==undefined).value.value;
      if(state.elapsed>.5) {
        assert.equal(state.walkStride,walkSpec.stride,'Small first steps must not shorten later walking legs after a hop');
        assert.ok(!state.launchStarted || state.launchFromLanding,'After a hop, only the new landing-to-walk contacts may constrain the first steps');
      }
    }
    assert.ok(distance(rootTransform.translation,end)<1e-6);
  }
  slots=[];rootTransform=new Transform();
  {
    const room={width:390,height:420,catScale:.8,radius:.3,home:[0,FLOOR_Y,0],objects:[
      {modelId:'carpetRound',instanceId:'rug',position:[0,FLOOR_Y,0],heading:0,scale:3,min:[-3,FLOOR_Y,-3],max:[3,FLOOR_Y+.04,3]},
    ]};
    render({active:true,world:room,playback:idle});draw({timeSinceLastFrame:1/60});
    const targetHeading=Math.PI/4-Math.PI/2,end=[Math.sin(targetHeading)*1.5,FLOOR_Y,Math.cos(targetHeading)*1.5];
    render({active:true,world:room,playback:walking,activityKey:'rug-launch',travel:{path:[room.home,end],distance:1.5,duration:1.3,jump:false}});
    let before=pawNames.map(point),contacts,checks=0;
    for(let frame=0;frame<100;frame++) {
      draw({timeSinceLastFrame:1/60});
      const state=slots.find(s=>s?.value?.value?.turnLeg!==undefined).value.value;
      const progress=(state.distance-state.launchDistance)/(state.walkStride*room.catScale);
      if(state.launchStarted) {
        contacts??=before;
        for(let i=0;i<4;i++)if(progress<.4&&catLaunchStep(state.launchPhase,progress,i).progress===0) {
          checks++;
          assert.ok(distance(point(pawNames[i]),contacts[i])<.008,'Rug clearance is applied once; a planted first-step paw must not slide or pop upward');
        }
      }
      before=pawNames.map(point);
    }
    assert.ok(checks>0&&contacts);
  }
  for(const fps of [30,60,120])for(const sign of [-1,1]) {
    slots=[];rootTransform=new Transform();
    const room={width:390,height:420,catScale:.8,radius:.3,home:[0,FLOOR_Y,0],objects:[]};
    render({active:true,world:room,playback:idle});draw({timeSinceLastFrame:1/fps});
    const takeoff=[.4,FLOOR_Y,.4],angle=Math.PI/4+sign*Math.PI/2;
    const landing=[takeoff[0]+.5*Math.sin(angle),FLOOR_Y,takeoff[2]+.5*Math.cos(angle)],turnDuration=catTurnDuration(Math.PI/2);
    const travel={path:[room.home,takeoff,landing],duration:.6+turnDuration+1,distance:1,jump:false,legs:[
      {kind:'walk',path:[room.home,takeoff],duration:.6},
      {kind:'hop',path:[takeoff,landing],duration:turnDuration+1,turnDuration,arcHeight:.2},
    ]};
    let props={active:true,world:room,playback:walking,activityKey:'walk-turn-hop',travel},samples=0,resumed=false;
    render(props);
    for(let frame=0;frame<Math.ceil((.6+turnDuration+.1)*fps);frame++) {
      draw({timeSinceLastFrame:1/fps});
      const state=slots.find(s=>s?.value?.value?.turnLeg!==undefined).value.value;
      for(const name of ['ear.L','ear.R'])assert.ok(world(asset.getFirstEntityByName(name).i).data.every(Number.isFinite),'Pre-hop ear anticipation uses the route turn phase');
      if(state.elapsed>=.6&&state.elapsed<.6+turnDuration) {
        samples++;
        assert.ok(distance(rootTransform.translation,takeoff)<1e-7,'The turn before a hop stays on the takeoff point');
        assert.equal(state.turnLeg,1,'The hop approach uses the signed stepping turn');
        const progress=(state.elapsed-.6)/turnDuration,c=Math.cos(state.turnFrom),s=Math.sin(state.turnFrom);
        pawNames.forEach((name,i)=>{
          // A route may end mid-swing. The ankle settles vertically during
          // anticipation before the diagonal starts its pivot at 12%.
          const start=[...state.turnFeet[i]], t=Math.min(1,progress/.12);
          start[1]+=(.10-start[1])*t*t*(3-2*t);
          const p=catTurnPaw(state.turnNeutral[i],start,state.turnAngle,progress,i);
          const expected=[takeoff[0]+(p[0]*c+p[2]*s)*room.catScale,takeoff[1]+p[1]*room.catScale,takeoff[2]+(p[2]*c-p[0]*s)*room.catScale];
          assert.ok(distance(point(name),expected)<.004*room.catScale,'Pre-hop steps reach the same stable foot targets');
        });
        if(progress>.35&&!resumed) {
          const before=model.nodes.map((_,i)=>world(i).data);
          render({...props,active:false});draw({timeSinceLastFrame:.3});
          props={...props,travel:{...travel,elapsed:state.elapsed-.03}};
          render(props);draw({timeSinceLastFrame:0});
          before.forEach((m,i)=>assert.ok(distance(world(i).data,m)<1e-6,'A delayed resume preserves the full pre-hop turn pose and foot anchors'));
          resumed=true;
        }
      }
    }
    assert.ok(samples>fps*.5&&resumed,'The real route exercised and resumed a complete pre-hop turn');
  }
  console.log(`Verified ${skin}: left/right 23–180 degree turns, exact paw contacts, planted sole headings and recovery roll, diagonal support, head anticipation, interruption and mid-turn pause at 30/60/120 FPS and two sizes.`);
}
// The foot trajectory itself has no slip while planted and zero lift at contact.
for(const angle of [-Math.PI,Math.PI/2])for(let i=0;i<4;i++) {
  const rest=[i%2?.22:-.22,.05,i<2?.38:-.44];let previous=catTurnPaw(rest,rest,angle,0,i);
  for(let frame=1;frame<=1200;frame++) {
    const p=catTurnPaw(rest,rest,angle,frame/1200,i);
    if(Math.abs(previous[1]-rest[1])<1e-10&&Math.abs(p[1]-rest[1])<1e-10)assert.ok(distance(previous,p)<1e-10,'A planted paw never slides');
    previous=p;
  }
}
for(let frame=0;frame<=240;frame++)for(let i=0;i<4;i++) {
  const left=[i%2?.22:-.22,.05,i<2?.38:-.44],right=[-left[0],left[1],left[2]];
  const a=catTurnPaw(left,left,-Math.PI*.7,frame/240,i),b=catTurnPaw(right,right,Math.PI*.7,frame/240,i%2?i-1:i+1);
  assert.ok(distance(a,[-b[0],b[1],b[2]])<1e-8,'Left/right steps mirror with the inside forepaw leading');
}
if(process.argv.includes('--poses')) {
  fs.writeFileSync('/tmp/brainpet-turn-poses.json',JSON.stringify(poses));
  fs.writeFileSync('/tmp/brainpet-turn-walk-poses.json',JSON.stringify(launchPoses));
}

}

// The gait checks use the same actual-GLB actor harness as the turn checks.
export { openSkin, render, point, load, walking, idle };
export function resetCatActor() {
  slots=[];rootTransform=new Transform();
  pendingPlans = []; pendingResults = []; clock = planLatency = resultLatency = 0;
  onPlanTime = undefined;
}
export function drawCat(seconds) {
  clock += seconds;
  while (pendingPlans.length && pendingPlans[0].due <= clock) pendingPlans.shift().run();
  while (pendingResults.length && pendingResults[0].due <= clock) pendingResults.shift().run();
  draw({timeSinceLastFrame:seconds});
}
export function catLocalMatrix(name) { return transforms.getTransform(asset.getFirstEntityByName(name)).data; }
export function actorState() { return slots.find(s=>s?.value?.value?.turnLeg!==undefined).value.value; }
// Dense apartment routes live outside the state published every frame.
export function actorRouteLegs() {
  const state = actorState();
  const route = slots.find(s => s?.value?.value?.id === state.id &&
    s.value.value.routeLegs?.length && s.value.value.turnLeg === undefined);
  return route?.value.value.routeLegs ?? state.routeLegs;
}

// Worklets Core replaces an object's properties in place. Publish Start
// after the renderer has checked the old id but before it copies the pose.
export function startDuringFrame(props, seconds) {
  const command = slots.find(s => s?.value?.value?.request?.segments)?.value;
  const live = command.value;
  render(props);
  const next = command.value;
  command.value = live;
  const pose = actorState();
  const ready = pose.ready;
  Object.defineProperty(pose, 'ready', { configurable: true, get() {
    Object.assign(live, next);
    Object.defineProperty(pose, 'ready', { value: ready, writable: true });
    return ready;
  } });
  drawCat(seconds);
  assert.equal(command.value.request, next.request);
}
export function actorBones() {
  const result={};
  const matrices=[];
  const pose=i=>matrices[i]??=multiply(parents.has(i)?pose(parents.get(i)):rootTransform.data,locals[i].data);
  // Eye meshes share the bone names. Preserve the first, skeletal entity,
  // just as the native actor's getFirstEntityByName does.
  model.nodes.forEach((node,i)=>{if(!(node.name in result))result[node.name]=pose(i);});
  return result;
}

// Measure the rendered bones against the furniture, independently of the cat's root.
export function readCushionPose(object, motion, scale) {
  const yaw = object.heading;
  const tilt = motion.chair ? motion.angle : 0;
  function cushionPoint(p) {
    const [dx,dy,dz] = p.map((v,k)=>(v-object.position[k]-(k===1 ? motion.lift : 0))/scale);
    const x = dx*Math.cos(yaw)-dz*Math.sin(yaw), z = dx*Math.sin(yaw)+dz*Math.cos(yaw);
    return [x,dy*Math.cos(tilt)+z*Math.sin(tilt),z*Math.cos(tilt)-dy*Math.sin(tilt)];
  }
  return { chest:cushionPoint(point('chest')), hips:cushionPoint(point('pelvis')), head:cushionPoint(point('head')), feet:pawNames.map(name=>{
    const m = transforms.getWorldTransform(asset.getFirstEntityByName(name)).data;
    // Ankle pivot and two points on the load-bearing underside of the GLB paw.
    return [[0,0,0],[0,.079,-.098],[.018,.036,-.098]].map(([x,y,z])=>
      cushionPoint([0,1,2].map(k=>m[12+k]+m[k]*x+m[4+k]*y+m[8+k]*z)));
  }) };
}

export function enableActorCrossfade(value=true) { crossfadeEnabled=value; }
export function deferCatNotifications() { deferredNotifications=[]; }
export function flushCatNotifications() {
  const pending=deferredNotifications??[];deferredNotifications=null;
  pending.forEach(deliver=>deliver());
}
export function sampleCatClip(name,time) {
  rootTransform=new Transform();animator.applyAnimation(model.animations.findIndex(a=>a.name===name),time);
  return actorBones();
}
