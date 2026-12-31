import assert from 'node:assert/strict';
import {openSkin,resetCatActor,render,drawCat,actorState,actorBones,sampleCatClip,load,idle,walking,enableActorCrossfade} from './check-cat-turning.mjs';

const {CAT_GAITS}=load('@/utils/native-cat-gaits');
const {catPacedPath,catWalkTiming}=load('@/utils/native-cat-locomotion');
const {FLOOR_Y}=load('@/utils/native-room-world');
const names=['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
const distance=(first,second)=>Math.hypot(...first.map((value,index)=>value-second[index]));
const skins=process.argv.includes('--all-skins')?['orange','grey','white']:['orange'];
enableActorCrossfade();

for(const skin of skins) {
  openSkin(skin);
  const rest=sampleCatClip('idle',0);
  const axis=(matrix,original,direction)=>{
    const local=[0,1,2].map(column=>direction.reduce((sum,value,index)=>sum+value*original[column*4+index],0)/Math.hypot(...original.slice(column*4,column*4+3)));
    return [0,1,2].map(row=>local.reduce((sum,value,column)=>sum+value*matrix[column*4+row]/Math.hypot(...matrix.slice(column*4,column*4+3)),0));
  };
  const footprint=(matrix,name)=>{
    const forward=axis(matrix,rest[name],[0,0,1]),up=axis(matrix,rest[name],[0,1,0]),right=axis(matrix,rest[name],[1,0,0]);
    const vertices=[];
    for(const across of [-.15,.15])for(const along of [-.14,.23])for(const height of [-.1,.1]) {
      vertices.push([0,1,2].map(index=>matrix[12+index]+across*right[index]+along*forward[index]+height*up[index]));
    }
    return {vertices,axes:[forward,up,right]};
  };
  const clearance=(first,second)=>Math.max(...[...first.axes,...second.axes].map(direction=>{
    const project=point=>point.reduce((sum,value,index)=>sum+value*direction[index],0);
    const left=first.vertices.map(project),right=second.vertices.map(project);
    return Math.max(Math.min(...left)-Math.max(...right),Math.min(...right)-Math.max(...left));
  }));
  for(const gait of ['walk','trot','run']) {
    const spec=CAT_GAITS[gait];
    let gap=Infinity;
    for(let frame=0;frame<240;frame++) {
      const bones=sampleCatClip(gait,frame/240);
      for(const name of names) {
        const bottom=Math.min(...footprint(bones[name],name).vertices.map(vertex=>vertex[1]));
        assert.ok(bottom>-.005,`${skin}/${gait}/${name}/${frame}: the rotating mitten clears the floor (${bottom})`);
      }
      for(const side of ['L','R'])gap=Math.min(gap,clearance(footprint(bones[`${side}.front.paw`],`${side}.front.paw`),footprint(bones[`${side}.rear.paw`],`${side}.rear.paw`)));
    }
    assert.ok(gap>.005,`${skin}/${gait}: same-side mitten volumes clear throughout the entire cycle (${gap})`);
    for(const [index,name] of names.entries()) {
      if(gait==='walk' && index>=2) {
        const heights=Array.from({length:41},(_,i)=>
          sampleCatClip(gait,(spec.offsets[index]+spec.stance+(1-spec.stance)*i/40)%1)[name][13]);
        const peak=heights.indexOf(Math.max(...heights));
        assert.ok(peak>=17 && peak<=23);
        for(let i=1;i<heights.length;i++) {
          const change=(heights[i]-heights[i-1])*(i<=peak?1:-1);
          assert.ok(change>-.001,`${skin}/${name}: one smooth arc per rear step at sample ${i}`);
        }
      }
      const recovery=(spec.offsets[index]+spec.stance+(1-spec.stance)*.55)%1;
      const paw=sampleCatClip(gait,recovery)[name];
      assert.ok(axis(paw,rest[name],[0,0,1])[1]>.20,`${skin}/${gait}/${name}: toes lift during recovery, rather than pointing into the floor`);
    }
    console.log(`${skin}/${gait}: minimum authored mitten clearance ${gap.toFixed(4)}`);
  }
  for(const fps of [30,60,120]) {
    resetCatActor();
    const scale=.4, trip=4.5*CAT_GAITS.walk.stride*scale;
    const home=[0,FLOOR_Y,0],end=[0,FLOOR_Y,trip];
    const world={width:390,height:420,catScale:scale,radius:.16,home,objects:[]};
    render({active:true,world,playback:idle,travel:{path:[home],heading:0,distance:0,duration:0,jump:false}});
    for(let frame=0;frame<fps*.8;frame++)drawCat(1/fps);
    const path=catPacedPath([home,end],scale),travel={path,...catWalkTiming(path,scale,'walk'),distance:trip,jump:false};
    render({active:true,world,playback:walking,activityKey:'stepping',travel});
    let previous,slip=0,corrections=0,contacts=0;
    const lifted = names.map(() => false), strikes = names.map(() => []);
    for(let frame=0;frame<Math.ceil((travel.duration+.5)*fps);frame++) {
      drawCat(1/fps);
      const state=actorState(),bones=actorBones();
      const anchors=state.gaitContacts.map(anchor=>anchor&&[...anchor]);
      // Count the visible pad, including any IK corrections. A stride is the
      // distance between successive landings of the same paw.
      if (state.elapsed < travel.duration) for (const [i,name] of names.entries()) {
        const height = (bones[name][13] - FLOOR_Y) / scale;
        if (height > .14) lifted[i] = true;
        if (lifted[i] && height <= .11) {
          strikes[i].push({ z: bones[name][14] / scale, time: frame / fps });
          lifted[i] = false;
        }
      }
      if(state.distance>scale&&state.distance<trip-scale) {
        corrections+=state.gaitSwings.filter(Boolean).length;
        if(previous)for(const [index,name] of names.entries()) {
          if(anchors[index]&&previous.anchors[index]&&distance(anchors[index],previous.anchors[index])<1e-7) {
            slip=Math.max(slip,distance(bones[name].slice(12,15),previous.bones[name].slice(12,15))/scale);
            contacts++;
          }
        }
      }
      previous={anchors,bones};
    }
    assert.equal(corrections,0,`${skin}/${fps}: a steady straight walk never inserts corrective hops`);
    for (const [i,steps] of strikes.entries()) {
      assert.ok(steps.length >= 4 && steps.length <= 5,
        `${skin}/${fps}/${names[i]}: expected 4–5 landings over 4.5 cycles, observed ${steps.length}`);
      // Skip the launch from rest and the final lowering as the route brakes.
      for (let j = 2; j < steps.length - 1; j++) {
        const stride = steps[j].z - steps[j - 1].z;
        const seconds = steps[j].time - steps[j - 1].time;
        assert.ok(Math.abs(stride - CAT_GAITS.walk.stride) < .02, `Uneven walk spacing: ${stride}`);
        // Landings are quantized to one display frame. The old 0.59 s
        // cadence belonged to a 30 cm stride at the same walking speed.
        const cycle = CAT_GAITS.walk.stride / CAT_GAITS.walk.speed;
        assert.ok(Math.abs(seconds - cycle) <= 1 / fps, `Rushed or hesitant walk cycle: ${seconds}s`);
      }
    }
    assert.ok(contacts>fps&&slip<.004,`${skin}/${fps}: support contacts remain fixed (${slip})`);
    assert.ok(distance(actorState().position,end)<1e-7,'The stepping changes preserve exact arrival');

    // Include the idle handoff. A second settling lift is visible even if
    // navigation reported completion before the pad left the floor.
    for (const length of [.12, .35, .49]) {
      resetCatActor();
      render({active:true,world,playback:idle,travel:{path:[home],heading:0,distance:0,duration:0,jump:false}});
      for (let frame=0; frame<fps*.5; frame++) drawCat(1/fps);
      const target = [0,FLOOR_Y,length*scale], path = catPacedPath([home,target],scale);
      const travel = {path,...catWalkTiming(path,scale,'walk'),distance:length*scale,jump:false};
      render({active:true,world,playback:walking,activityKey:'nearby',travel});
      const raised = names.map(() => false), lifts = names.map(() => 0);
      for (let frame=0; frame<(travel.duration+.45)*fps; frame++) {
        drawCat(1/fps);
        const bones = actorBones();
        for (const [i,name] of names.entries()) {
          const height = (bones[name][13]-FLOOR_Y)/scale;
          if (!raised[i] && height > .115) { raised[i] = true; lifts[i]++; }
          if (height < .105) raised[i] = false;
        }
        assert.ok(raised.filter(Boolean).length <= 2, 'The other diagonal supports a short step');
      }
      assert.deepEqual(lifts,[1,1,1,1],`${skin}/${fps}/${length}: a nearby target needs one step per paw`);
      assert.ok(distance(actorState().position,target)<1e-7);
    }
  }
}
console.log('Verified lifted recovery toes, full-cycle mitten volumes and correction-free planted walking at 30/60/120 FPS.');
