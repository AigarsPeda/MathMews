/** Replay overview gestures through the real planner and posed orange GLB. */
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, openSkin, point, render, resetCatActor, walking } from './check-cat-turning.mjs';

const load = createGameLoader();
const { createDefaultGameSave } = load('@/utils/game-storage');
const { fitApartmentToViewport } = load('@/utils/room-pack');
const { previewHomeRoom } = load('@/utils/home-rooms');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { projectWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { catMotionSample, catPacedPath, catWalkTiming } = load('@/utils/native-cat-locomotion');
const { catGroundMotor } = load('@/utils/cat-ground-motor');
const { CAT_GAITS, CAT_SPRINT, catSprintPaw, CAT_GALLOP_SPEED, catGallopPhase, catGallopReach, catGallopPaw, catGallopStroke, catGallopLift, catGallopAirborne } = load('@/utils/native-cat-gaits');
const { METRES_PER_RIG_UNIT } = load('@/utils/cat-muscle-dynamics');
const { catSkidDemand, skidPawTravel, stepCatSkid } = load('@/utils/native-cat-skid');
const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
const pet = fitApartmentToViewport(createDefaultGameSave().pet, frame);
const worlds = apartmentTestWorlds(load, frame, id => previewHomeRoom(pet, id));
const distance = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);

// `--part=arcRight,arcLeft` replays those journeys alone, so that the parts
// can run side by side. Without it every journey runs.
const PARTS = { desk: ['office','starter-desk',2.1], sofa: ['livingRoom','starter-sofa',2.82], bedroom: ['bedroom'],
  doorway: ['bedroom',undefined,0,undefined,true],
  straight: ['diningRoom'], arcRight: ['diningRoom',undefined,0,1], arcLeft: ['diningRoom',undefined,0,-1], diagonal: undefined, curves: undefined, shortExit: undefined };
const parts = process.argv.find(arg=>arg.startsWith('--part='))?.slice(7).split(',') ?? Object.keys(PARTS);
assert.ok(parts.every(part=>part in PARTS),'parts are '+Object.keys(PARTS));

if (parts.includes('curves')) {
  // Equal run-in and run-out around mirrored quarter circles. Vary touch
  // density independently of the samples inserted by the pacing solver.
  function corner(radius, direction, count, grip=.65, open=true) {
    const scale = METRES_PER_RIG_UNIT;
    const arc = Array.from({length:count+1},(_,i) => {
      const a=i*Math.PI/(2*count);
      return [direction*radius*(1-Math.cos(a)),0,radius*Math.sin(a)];
    });
    const path = catPacedPath([[0,0,-3],...arc,[direction*(radius+3),0,radius]],scale,true);
    const timing = catWalkTiming(path,scale,'run',() => open,false,'gallop',{grip});
    const legs = [{kind:'walk',path,...timing,trailLength:6+radius*Math.PI/2}];
    const sample = t => catMotionSample(legs,t);
    const t = timing.duration/2, mid = sample(t);
    const speed = distance(mid.position,sample(t-1/240).position)*240;
    assert.ok(speed <= CAT_GALLOP_SPEED+1e-6 && speed*speed/radius < .8*grip*9.81);
    assert.ok(mid.bank*direction > 0 && Math.abs(mid.bank) <= .34);
    assert.ok(Math.abs(sample(.15).bank)<.001 && Math.abs(sample(timing.duration-.15).bank)<.001);
    assert.ok(distance(sample(timing.duration).position,path.at(-1)) < .001);
    // The strongest slide the planned speed and lean ever ask for.
    let slide=0;
    for (let i=1; i<timing.duration*240; i++) {
      const at=sample(i/240), v=distance(at.position,sample((i-1)/240).position)*240;
      const demand=catSkidDemand(v,at.bank);
      assert.ok(demand*direction>=0,'the nose turns into the bend while the hips slide');
      slide=Math.max(slide,Math.abs(demand));
    }
    return {speed,bank:Math.abs(mid.bank),slide};
  }
  for (const radius of [.25,.8,1,1.5,2]) {
    const left = corner(radius,-1,60), right = corner(radius,1,60);
    const sparse = corner(radius,1,30);
    const slick = corner(radius,1,60,.12);
    const narrow = corner(radius,1,60,.65,false);
    assert.ok(Math.abs(left.speed-right.speed)<.001 && Math.abs(left.bank-right.bank)<.001);
    // Only the widest, fastest clear bend lets the hindquarters go.
    assert.ok(slick.slide===0 && narrow.slide===0 && (radius===2 ? left.slide>.9 && right.slide>.9 : radius<=1 ? right.slide===0 : true),
      'skid eligibility at radius '+radius);
    assert.ok(Math.abs(sparse.speed-right.speed)<.09 && slick.speed < right.speed && narrow.speed < right.speed);
    if (radius >= .8) assert.ok(right.speed > 1.8*Math.sqrt(radius) && right.bank > .30);
    else assert.ok(right.speed < 1 && right.bank <= .25);
    console.log('Open arc radius m / apex m/s / bank degrees',radius,right.speed.toFixed(3),(right.bank*180/Math.PI).toFixed(1));
  }

  // On a linked pair of reversals the spring should reach both sides
  // without overshooting the stance or sticking on the first lead.
  for (const fps of [15,24,30,60,120]) {
    let pose;
    for (const sign of [-1,1,-1]) {
      for (let frame=0;frame<.5*fps;frame++) {
        pose=stepCatSkid(pose,sign,1/fps,frame%3===0,sign*.553);
        assert.ok(Math.abs(pose.yaw)<.56,'overshot the outside hind foot');
      }
      assert.ok(sign*pose.yaw>.54,'lost the slide on a change of lead');
    }
    for (let frame=0;frame<fps;frame++) pose=stepCatSkid(pose,0,1/fps);
    assert.ok(Math.abs(pose.yaw)<.001,'failed to release a held skid');
  }

  // The slide is a pure function of speed and lean. Hold a hard bend for one
  // second, then straighten out. It must lag the lean, peak early, regain
  // grip before the exit and settle after a single small catch.
  for (const [speed,bank] of [[3.5,0],[3.5,.2],[2.1,.34],[0,.34],[1.2,-.3]]) assert.equal(Math.abs(catSkidDemand(speed,bank)),0);
  assert.ok(catSkidDemand(2.6,.33)===1 && catSkidDemand(2.6,-.33)===-1);
  {
    const runs=[30,60,120].map(fps => {
      let state;
      return Array.from({length:2*fps},(_,i) => (state=stepCatSkid(state,i<fps ? 1 : 0,1/fps)).yaw);
    });
    const run=runs[1], peak=Math.max(...run), top=run.indexOf(peak)/60;
    assert.ok(peak>.15 && peak<.24 && top>.12 && top<.35 && run[0]<.01,'slide timing '+[peak,top]);
    assert.ok(run[59]<.45*peak && Math.min(...run)>-.12*peak && Math.abs(run[60+24])<.02 && Math.abs(run.at(-1))<.001,'slide recovery');
    for (let i=0;i<60;i++) for (const [other,every] of [[run,2],[runs[2],4]])
      assert.ok(Math.abs(runs[0][i]-other[(i+1)*every-1])<1e-9,'slide depends on frame rate');
    let left; for (const v of run.keys()) left=stepCatSkid(left,v<60 ? -1 : 0,1/60);
    assert.ok(Math.abs(left.yaw+run.at(-1))<1e-12);
    assert.deepEqual({...stepCatSkid({yaw:.1,rate:.2,grip:.3},1,0)},{yaw:.1,rate:.2,grip:.3},'a paused slide moved');
    // At a fixed load the same planted pad must catch at the same
    // distance regardless of how its contact is split between frames.
    for (const sign of [-1,1]) {
      const skid={yaw:sign*.18,rate:0,grip:.3}, outside=sign>0 ? 2 : 3;
      // Start at the end of the first planted slide. Compare the same
      // outward swing with and without a second outside-paw contact.
      for (const fps of [30,60,120]) {
        let swing={yaw:sign*.205,rate:0,grip:.31};
        for (let i=0;i<fps/6;i++) swing=stepCatSkid(swing,sign,1/fps,false);
        assert.ok(sign*swing.yaw>.16,'hips straighten before the outside hind lands');
        let planted=swing, airborne=swing;
        for (let i=0;i<fps/15;i++) {
          planted=stepCatSkid(planted,sign,1/fps,true);
          airborne=stepCatSkid(airborne,sign,1/fps,false);
        }
        assert.ok(sign*(airborne.yaw-planted.yaw)>.006 && sign*planted.yaw>.1,
          'outside contact should catch the slide without snapping straight');
      }
      const distances=[30,60,120].map(fps=>{
        let travel=0, inside=0;
        for(let i=0;i<fps/10;i++){
          for(let leg=0;leg<2;leg++) assert.equal(skidPawTravel(skid,leg,1/fps,travel),0);
          const entry=skidPawTravel({...skid,grip:.17},5-outside,1/fps,inside);
          assert.ok(sign*entry<0);
          inside+=Math.abs(entry);
          assert.equal(skidPawTravel({...skid,grip:.36},5-outside,1/fps,inside),0);
          const delta=skidPawTravel(skid,outside,1/fps,travel);
          assert.ok(sign*delta<0);
          travel+=Math.abs(delta);
        }
        assert.ok(inside>.45*travel && inside<.48*travel);
        return travel;
      });
      assert.ok(distances.every(d=>d>.12 && d<.14 && Math.abs(d-distances[0])<1e-8));
    }
    console.log('Slide peak ° / peak s / held bend ° / catch °',...[peak*180/Math.PI,top,run[59]*180/Math.PI,Math.min(...run)*180/Math.PI].map(v=>v.toFixed(2)));
  }

  // Check timing independently of the GLB and the original run clip.
  const order = [2,3,1,0];
  const contacts = [];
  for (let j=0; j<1000; j++) {
    const pads=order.map(k=>catSprintPaw(j/1000,k,1.32));
    if (pads.every(p=>p.height>0)) contacts.push(j);
    for (const [i,pad] of pads.entries()) {
      if (pad.height>0) continue;
      const next = catSprintPaw((j+1)/1000,order[i],1.32);
      if (next.height===0) assert.ok(Math.abs(next.forward-pad.forward+(CAT_GAITS.run.stride+1.32)/1000)<1e-8);
    }
  }
  const stamps=order.map(k=>(CAT_SPRINT.offsets[k]+.5)%1);
  assert.deepEqual(stamps,[...stamps].sort((a,b)=>a-b),'rotatory gallop');
  assert.ok(contacts.length>260 && contacts.length<340 && contacts.every(j=>j>880 || j<220),
    'suspension between hind push and forepaw catch');

  // Probe the full force profile, including the boundary between the smooth
  // launch and sustained drive. A stationary gather needs zero final velocity.
  for (const sprint of [true,'gallop']) for (const grip of [.12,.24,.65]) for (const metres of [1,1.25,2.15,3,6]) {
    const scale = METRES_PER_RIG_UNIT, motor = catGroundMotor('run',sprint,{grip});
    const path = catPacedPath([[0,0,0],[0,0,metres]],scale,true);
    const timing = catWalkTiming(path,scale,'run',undefined,false,sprint,{grip},'standing');
    const legs = [{kind:'walk',path,...timing}];
    let z=0, speed=0;
    for (let i=1; i<=Math.ceil(240*timing.duration)+1; i++) {
      const next = catMotionSample(legs,i/240).position[2];
      const v=(next-z)*240, a=(v-speed)*240;
      assert.ok(v>=-1e-6 && v<=motor.cruise+1e-6 && a<=motor.propel+1e-6 && a>=-motor.brake-1e-6,
        [sprint,metres,grip,i,v,a].join(' '));
      z=next; speed=v;
    }
    assert.ok(Math.abs(z-metres)<1e-6 && Math.abs(speed)<1e-6);
  }
  {
    const scale = METRES_PER_RIG_UNIT;
    const time = (metres, sprint, through=false, gait='run') =>
      catWalkTiming(catPacedPath([[0,0,0],[0,0,metres]],scale,true),scale,gait,undefined,through,sprint).duration;
    for (const metres of [2.15,3,6]) assert.ok(time(metres,'gallop')<time(metres,true)-.05,metres+' m gallop is faster');
    console.log('6 m burst / gallop s',time(6,true).toFixed(3),time(6,'gallop').toFixed(3));
    // Running takeoffs keep the launch speed their jump was solved for.
    assert.equal(time(3,'gallop',true),time(3,true,true));
    for (const gait of ['walk','trot']) assert.equal(time(3,'gallop',false,gait),time(3,true,false,gait));
  }
  // Verify travel at the paw, including the IK correction, rather than
  // assuming the unmodified clip's stroke is the whole loaded stride.
  for (const speed of [4.6,6.92,9,CAT_GALLOP_SPEED/METRES_PER_RIG_UNIT]) {
    const reach=catGallopReach(speed), { stride, stance, offsets }=CAT_GAITS.run;
    const loaded = catGallopStroke(reach);
    const duration = (stride + reach) / speed;
    const duty = loaded * stance / (stride + reach);
    const flight = 1 - loaded * (1 - offsets[2] + offsets[1] + stance) / (stride + reach);
    assert.ok(speed>6.92 ? reach>0 : reach===0);
    if (speed >= 6.92) {
      console.log('Gallop m/s, stance ms, swing ms, flight %', ...[speed * METRES_PER_RIG_UNIT,1000*duty*duration,1000*(1-duty)*duration,100*flight].map(n=>n.toFixed(2)));
      assert.ok(duty >= .28 && flight <= .44 && duration*(1-duty) > .16 && duration*(1-duty) < .24);
    }
    assert.ok(speed/(stride+reach)<4.2,'clip cadence remains within the rig budget');
    for (const fps of [30,60,120]) {
      let phase=0;
      const step=(stride+reach)/fps;
      for (let i=0;i<fps;i++) {
        const next=catGallopPhase(phase,step,reach);
        assert.ok(next>phase);
        const lift=catGallopLift(phase,reach,speed);
        assert.ok(lift>=0 && lift<.018);
        if (!catGallopAirborne(phase)) assert.equal(lift,0,'body lift during stance');
        offsets.forEach((offset, paw) => {
          const u=((phase-offset)%1+1)%1;
          if (u+step/loaded >= stance) return;
          const padDelta = catGallopPaw(next,paw,reach)-catGallopPaw(phase,paw,reach) - stride*(next-phase);
          assert.ok(Math.abs(step+padDelta)<1e-6,'the planted pad should not slide');
        });
        phase=next;
      }
      assert.ok(Math.abs(phase-1)<1e-6);
    }
  }
}

enableActorCrossfade();
openSkin('orange');
const paws = ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
for (const [id, furniture, offset, arc, throughDoor] of parts.map(part=>PARTS[part]).filter(Boolean)) {
  const world = worlds[id], view = trailLens(id,360,460,!arc,360,id,!!arc);
  const marker = apartmentTrail(world,world.home,id,worlds).perches.find(p=>p.id===furniture);
  const room = PLAN_ROOMS.find(r=>r.id===id);
  const local = (x,z) => [x-room.x,FLOOR_Y,z-room.z];
  const straight = id === 'diningRoom' && !arc;
  // Follow a 2 m bend through the furnished apartment in both directions.
  // This includes screen projection, route simplification and the actor's
  // spine blend, which the isolated analytic curves above don't exercise.
  const bend = arc && [local(1,3), ...Array.from({length:29},(_,i) => {
    const a = i*Math.PI/56;
    return local(4+2*Math.sin(a),5-2*Math.cos(a));
  }), local(6,6.85)];
  if (arc === -1) bend.reverse();
  // Drawing through the partition makes a U-turn via the door. Also
  // exercise a straight sprint through the actual opening without slip.
  const detour = id === 'bedroom' && !throughDoor;
  const start = bend ? bend[0] : furniture ? [marker.at[0],FLOOR_Y,marker.at[2]+offset] :
    straight ? local(1,3) : throughDoor ? local(room.door.x,-1.7) : local(4.1,-.8);
  const course = apartmentTrail(world,start,id,worlds);
  const stroke = bend ? bend.map(p=>projectWorld(p,360)) :
    [projectWorld(start,360),marker ?? projectWorld(straight ? local(8,3) : throughDoor ? local(room.door.x,1.7) : local(3.7,.7),360)];
  const ink = stroke.map(view.show).map(view.read);
  const { result } = course.plan(undefined,ink,360,view,!arc);
  const travel = result.beats[0].native, [floor,hop] = travel.legs;
  assert.ok(!result.trimmed && travel.apartment && floor.gait==='run');
  if (furniture) assert.ok(hop.kind==='hop' && !hop.runningPush && distance(floor.path.at(-1),hop.path[0])<1e-6);
  const [a,b]=floor.path, heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
  // An uneven frame can skip the weight transfer between paws. Reuse
  // the challenge run's timing and check both leads through the stop.
  if (straight || bend) for (const rates of [[24], [90], [30,60,24,60,40], [30,24,60,30,20]]) {
    resetCatActor();
    render({world,active:true,playback:idle,trailAnchor:start,initialPosition:start,initialHeading:heading});
    drawCat(0);
    render({world,active:true,playback:walking,activityKey:'trail-1-0',travel});
    const support = [];
    let nearest=Infinity;
    const limit = (floor.duration+1)*Math.max(...rates);
    for (let i=0; i<limit && actorState().elapsed < floor.duration; i++) {
      drawCat(1/rates[i%rates.length]);
      const pads=paws.map(point);
      nearest=Math.min(nearest,distance(pads[0],pads[2]),distance(pads[1],pads[3]));
      if (actorState().stopPaws) support.push(Math.min(...pads.map(p=>p[1]))-FLOOR_Y-.10*world.catScale);
    }
    const label = (straight ? 'straight' : 'arc '+arc)+' '+rates.join('/')+' FPS';
    console.log(label,'braking frames / largest gap under all paws mm',support.length,(1000*Math.max(...support)).toFixed(2));
    console.log(label,'minimum same-side paw centre gap mm',(1000*nearest).toFixed(1));
    assert.ok(actorState().elapsed>=floor.duration && nearest>.08,label+' incomplete run or same-side paw overlap');
    assert.ok(support.length>=12 && Math.max(...support)<.001,label+' lost support while braking');
  }
  for (const fps of [30,60,120]) {
    const label=(furniture ?? (arc ? 'dining arc '+arc : straight ? '7 m dining sprint' : detour ? 'bedroom U-turn' : 'bedroom doorway'))+' '+fps+' FPS';
    resetCatActor();
    render({world,active:true,playback:idle,trailAnchor:start,initialPosition:start,initialHeading:heading});
    drawCat(0);
    const rest = bend && actorBones();
    const restHead = rest?.head;
    // The pelvis is pitched even at rest. Express the initial travel
    // direction in bone space so we can follow it through a banked turn.
    const localForward = bend && [0,4,8].map(k =>
      rest.pelvis[k]*Math.sin(heading) + rest.pelvis[k+2]*Math.cos(heading));
    const forwardErrors = [];
    render({world,active:true,playback:walking,activityKey:'trail-1-0',travel});
    const contacts=[], trunk=[], angles=[], headRise=[], headAngles=[];
    let cruising=0;
    let skidDistance = 0, insideDistance = 0, loadedYaw = 0, wristBack = 0, lastPads;
    let sharedSlip = 0, longestSharedSlip = 0, rearSkid = 0;
    let catchLift = 0, bracedFrames = 0;
    const launchHind = [];
    let gathering = 0, longestGather = 0;
    let previous=start, firstRun, run=0, bouts=0, priorGait, peak=0, slip=0, suspension=0;
    let hindSupport=false, foreCatch=false;
    const planted = [0,0,0,0];
    const blades = ['L.scapula','R.scapula'].map(bone=>({ bone, swing: [], stance: [] }));
    let fullSpeed = 0, flightFrames = 0, banked = 0, apexGap = Infinity, apexSpeed = 0;
    let inward = 0, fourDown = 0, sprintFrames = 0;
    const bendSpeeds=[], tailHeights=[], outside=[], hindLift=[], tailCurl=[], exitHeights=[];
    const slides=[], pelvisErrors=[], sideStep=[], archRise=[], stopping=[], braking=[], tailSwing=[], tailDrop=[];
    const flightReach=[], cruiseChest=[], cruiseHead=[], headReach=[], slidingHips=[];
    const launchHips=[], brakeHips=[], handoff=[];
    const launchTail=[], flightWrist=[], catchDepth=[], entryDepth=[];
    let pawGap=Infinity, stopGap=Infinity, hindTrack=0;
    let both=0, paired=0, loaded=0, suspended=0, pushRise=0, launchPads;
    let launchAir=0, longestLaunchAir=0, hindSupportTime=0, longestPush=0;
    const stopPose=()=>({head:point('head'),body:[point('pelvis')[1],point('chest')[1]],tip:point('tailTip')});
    const standing=point('pelvis')[1];
    let slidOnStraight=0, headTilt=0, exitPeak=0, brakeTransfer=0;
    const headClearance=[], gazeLead=[], shoulderLead=[], lean=[], headBalance=[], rearHeight=[];
    for (let i=1; i<(floor.duration+1)*fps; i++) {
      drawCat(1/fps);
      const state=actorState();
      if ((bend || straight) && state.elapsed >= floor.duration-.07) handoff.push(stopPose());
      if (state.elapsed>=floor.duration) break;
      const d=distance(previous,state.position);
      const slide=state.skid.yaw;
      if (arc === 1) {
        const height=point('pelvis')[1]-state.position[1];
        if (peak<3.45 && d*fps>.9) launchHips.push(height);
        if (exitPeak>2.65 && d*fps>1.3 && d*fps<2.2) brakeHips.push(height);
      }
      if (!bend) slidOnStraight=Math.max(slidOnStraight,Math.abs(slide));
      if (bend) {
        // Positive once the nose turns in and the hips swing out.
        slides.push(-arc*slide);
        if (Math.abs(slide) > 5*Math.PI/180) {
          const pelvis = actorBones().pelvis;
          const axis = k => localForward.reduce((sum,v,i) => sum + v*pelvis[4*i+k], 0);
          const error = Math.atan2(axis(0), axis(2)) - state.heading - slide;
          forwardErrors.push(Math.abs(Math.atan2(Math.sin(error), Math.cos(error))));
        }
        // Read the actual pelvis across the whole slide, including flight.
        // Its local X axis is lateral. A smooth controller can still produce
        // a second hip swing if the stride rotates the pelvis back mid-slide.
        if (Math.abs(slide) > .16) {
          const pelvis = actorBones().pelvis;
          const error = Math.atan2(-pelvis[2], pelvis[0]) - state.heading - slide;
          pelvisErrors.push(Math.abs(Math.atan2(Math.sin(error), Math.cos(error))));
        }
        // Hind pads relative to the travel line, positive to the outside.
        const across=p=>-arc*((p[2]-state.position[2])*Math.sin(state.heading)-(p[0]-state.position[0])*Math.cos(state.heading));
        // Check the rendered hips, including the gathered stride when
        // shoulder-to-hip distance is shortest and yaw alone loses leverage.
        if (-arc*slide>.18) slidingHips.push(across(point('pelvis'))-across(point('chest')));
        sideStep.push((across(point('L.rear.paw'))+across(point('R.rear.paw')))/2);
        const gap = distance(state.position,bend[15]);
        if (gap < apexGap) { apexGap = gap; apexSpeed = d*fps; }
        if (apexGap < .09 && gap > .85) exitPeak=Math.max(exitPeak,d*fps);
        // Check the transfer while still moving quickly. Sitting down
        // in just the last few frames must not count as early braking.
        if (exitPeak>2.65 && d*fps>1.75 && d*fps<2.25 && point('pelvis')[1]<point('chest')[1])
          brakeTransfer=Math.max(brakeTransfer,d*fps);
        if (apexGap < .09 && gap > .85 && d*fps > .6)
          exitHeights.push(point('tailTip')[1]-point('tailjoint0')[1]);
        if (gap < .85 && state.spinePose.chestRoll * arc > .25 && state.gait === 'run') {
          // A rotated chest alone can leave the entire torso directly
          // over the path. Measure the actual bones towards the inside.
          const offset = (p,base) => arc*((p[2]-base[2])*Math.sin(state.heading)-(p[0]-base[0])*Math.cos(state.heading));
          const chest=offset(point('chest'),state.position), hips=offset(point('pelvis'),state.position);
          // Take the slide back out to check the lean beneath it.
          const slip=.82*Math.abs(slide)*world.catScale;
          assert.ok(hips+slip>.03 && chest<.075 && chest-hips>.009,label+' shoulders lead the hips '+[chest,hips,slip]);
          inward += (chest+hips)/2;
          // Check the posed head, including the gaze and neck correction.
          // A constant roll can pass the average lean test with a rigid trunk.
          const head = actorBones().head;
          const yaw = state.heading - Math.atan2(head[8],head[10]);
          gazeLead.push(arc * Math.atan2(Math.sin(yaw),Math.cos(yaw)) * 180/Math.PI);
          // Project the head's original vertical onto the lateral axis.
          // The bind pose already pitches the skull and each axis is scaled.
          const tilt = [0,4,8].reduce((sum,k) => sum + restHead[k+1] *
            (head[k]*Math.cos(state.heading)-head[k+2]*Math.sin(state.heading)),0) / world.catScale**2;
          // Slope of the line through both eyes, whichever way they look.
          headTilt=Math.max(headTilt,Math.abs(Math.asin(head[1]/Math.hypot(head[0],head[1],head[2]))));
          headBalance.push((Math.abs(state.spinePose.chestRoll) - Math.abs(Math.asin(tilt))) * 180/Math.PI);
          rearHeight.push(point('L.rear.paw')[1]);
          headClearance.push(head[13]-point('chest')[1]);
          shoulderLead.push(chest-hips);
          lean.push(state.spinePose.chestRoll * 180/Math.PI);
          const tip=point('tailTip'), base=point('tailjoint0');
          outside.push(-offset(tip,base));
          tailHeights.push(tip[1]-base[1]);
          tailCurl.push(tip[1]-point('tailjoint3')[1]);
          bendSpeeds.push(d*fps);
          banked++;
        }
      }
      peak=Math.max(peak,d*fps);
      previous=[...state.position];
      const pads=paws.map(point);
      const heights=pads.map(p=>p[1]-FLOOR_Y-.10*world.catScale);
      if (bend) {
        const entering = -arc*slide>.025 && state.skid.grip<.34;
        sharedSlip = entering && Math.max(heights[2],heights[3])<.001 ? sharedSlip+1/fps : 0;
        longestSharedSlip = Math.max(longestSharedSlip, sharedSlip);
        // After the shared slide a wrist takes the load. A high kick
        // here makes the catch indistinguishable from another gallop.
        if (-arc*slide>.14 && state.skid.grip>.24 && state.skid.grip<.345) {
          catchLift=Math.max(catchLift,heights[2],heights[3]);
          if (Math.min(heights[0],heights[1])<.001) bracedFrames++;
        }
      }
      if (straight || bend) {
        if (state.elapsed<.4) launchHind.push(pads[2]);
        // The procedural takeoff can lift a toe while the underlying
        // walk clip still reports ground contact. Sample the posed paws.
        if (peak < .95) {
          gathering = Math.min(heights[2], heights[3]) > .001 ? gathering + 1/fps : 0;
          longestGather = Math.max(longestGather, gathering);
        }
        if (i/fps <= .15) {
          launchPads ??= pads;
          for (const k of [2,3]) assert.ok(distance(launchPads[k],pads[k]) < .01 && Math.abs(heights[k]) < .004,
            label+' hind paw '+k+' must push off from its starting contact');
        }
        // A forepaw alone can hide a floating launch. Check the visible
        // hind pads through the transition from trot to the first bound.
        if (peak>.95 && peak<1.8) {
          hindSupportTime = Math.min(heights[2],heights[3])<.001 ? hindSupportTime+1/fps : 0;
          longestPush = Math.max(longestPush,hindSupportTime);
          both=Math.max(heights[2],heights[3])<.001 ? both+1/fps : 0;
          paired=Math.max(paired,both);
          if (both>0) pushRise=Math.max(pushRise,point('chest')[1]-point('pelvis')[1]);
        }
        if (bend && Math.abs(state.spinePose.chestRoll)>.28 && d*fps>2.3) {
          loaded++;
          if (Math.min(...heights)>.001) suspended++;
        }
        // Measure the width across the route, not the distance along
        // the stride. Paw clearance must not come from splaying the legs.
        if (peak<2.35) {
          launchAir = Math.min(...heights)>.001 ? launchAir+1/fps : 0;
          longestLaunchAir = Math.max(longestLaunchAir,launchAir);
        }
        if (state.stopPaws || d*fps>2) {
          const width=(pads[3][0]-pads[2][0])*Math.cos(state.heading)-(pads[3][2]-pads[2][2])*Math.sin(state.heading);
          hindTrack=Math.max(hindTrack,Math.abs(width));
        }
        const sameSide=Math.min(distance(pads[0],pads[2]),distance(pads[1],pads[3]));
        pawGap=Math.min(pawGap,sameSide);
        if (state.stopPaws) stopGap=Math.min(stopGap,sameSide);
      }
      if (bend && -arc*slide>.06 && state.skid.grip<.36 && heights[arc>0 ? 3 : 2]<.001) {
        entryDepth.push(point('chest')[1]-point('pelvis')[1]);
      }
      if (bend && -arc*slide>.06 && state.skid.grip>.45 && state.skid.grip<.72 && heights[arc>0 ? 3 : 2]<.001) {
        catchDepth.push(point('chest')[1]-point('pelvis')[1]);
      }
      // A wrist can snap backwards at toe-off without any drift in stance.
      // Compare against the ground, including the motion of the body.
      if (bend && lastPads && d*fps > 2.6 && apexGap > .09) {
        for (const k of [0,1]) {
          const prev = lastPads[k];
          if (prev[1] > FLOOR_Y+.105*world.catScale || heights[k]<.002) continue;
          const forward = (pads[k][0]-prev[0])*Math.sin(state.heading) + (pads[k][2]-prev[2])*Math.cos(state.heading);
          wristBack = Math.max(wristBack,-forward);
        }
      }
      lastPads = pads;
      if (bend && heights[arc>0 ? 3 : 2]<.001) loadedYaw=Math.max(loadedYaw,Math.abs(slide));
      pads.forEach((pad,k)=>{
        if (Math.abs(heights[k])>.0003) contacts[k]=undefined;
        else {
          contacts[k]??=pad;
          const dx=pad[0]-contacts[k][0], dz=pad[2]-contacts[k][2];
          // Both hind paws slip diagonally on entry. The inside pad
          // must recover before the second contact. Wrists stay fixed.
          const outsideHind = k===(arc>0 ? 3 : 2);
          if (detour && k>=2 && !state.stopPaws && Math.abs(slide)>.025 && (state.skidTravel[k-2] || state.skidSpin[k-2])) {
            // Count only measured, intentional scrabbling. Keep checking
            // the wrist and the first released sample against the new mark.
            const step = Math.hypot(dx,dz);
            // Maximum initial slopes of the outward slide and backward push.
            const rate = Math.hypot(.30*3*9,5)*world.catScale;
            assert.ok(step <= rate/fps+.002,label+' slipping pad jumped '+step);
            rearSkid += step;
            contacts[k] = pad;
          } else if (bend && k>=2 && -arc*slide>(outsideHind ? .06 : .027) && state.skid.grip<(outsideHind ? .78 : .4)) {
            const out=arc*(dx*Math.cos(state.heading)-dz*Math.sin(state.heading));
            const along=dx*Math.sin(state.heading)+dz*Math.cos(state.heading);
            assert.ok(out>=-.002 && Math.abs(along-1.5*out)<.002+.25*out,label+' outward diagonal skid');
            if (outsideHind) skidDistance=Math.max(skidDistance,Math.hypot(out,along));
            else insideDistance=Math.max(insideDistance,Math.hypot(out,along));
          } else slip=Math.max(slip,Math.hypot(dx,dz));
        }
      });
      {
        const sin=Math.sin(state.heading), cos=Math.cos(state.heading), left=floor.duration-state.elapsed;
        const tip=point('tailTip'), base=point('tailjoint0');
        if ((straight || bend) && i === fps / 5) {
          const head = point('head'), chest = point('chest');
          const forward = (head[0]-chest[0])*sin + (head[2]-chest[2])*cos;
          console.log(label,'head ahead of chest after 200 ms, mm',(1000*forward).toFixed(1));
          assert.ok(forward > .07 && forward < .105, label+' head should lead the first push');
        }
        if ((straight || bend) && i<=fps*.85) launchTail.push(tip.map((v,k)=>v-base[k]));
        tailDrop.push(tip[1]-base[1]);
        tailSwing.push([state.spinePose.chestRoll*(arc??1),(arc??1)*((tip[0]-base[0])*cos-(tip[2]-base[2])*sin)]);
        // Every braking step: a paw is either still or clearly lifted.
        if (state.stopPaws) braking.push({ pads: pads.map(p=>[p[0],p[2]]), heights: [...heights], head: point('head')[1] });
        // The final half second on open floor: hips, forepaws, support.
        if (travel.legs.length===1 && left<.53) {
          const chest=point('chest'), ahead=p=>(p[0]-chest[0])*sin+(p[2]-chest[2])*cos;
          stopping.push({left,lowest:Math.min(...heights),highest:Math.max(...heights),hips:standing-point('pelvis')[1],
            brace:Math.max(...pads.slice(0,2).filter((_,k)=>heights[k]<.001).map(ahead))});
        }
      }
      if (state.gait==='run') {
        firstRun??=i/fps;
        if (priorGait!=='run') bouts++;
        if (state.blend===1) {
          run+=d;
          const chest=point('chest'), spine=point('spine'), pelvis=point('pelvis');
          const x=distance(chest,spine), y=distance(spine,pelvis), z=distance(chest,pelvis);
          angles.push(Math.acos(Math.max(-1,Math.min(1,(x*x+y*y-z*z)/(2*x*y))))*180/Math.PI);
          trunk.push(z);
          // Mid-back height above the straight chest-to-pelvis line.
          const ahead=p=>p[0]*Math.sin(state.heading)+p[2]*Math.cos(state.heading);
          archRise.push(spine[1]-pelvis[1]-(chest[1]-pelvis[1])*(ahead(spine)-ahead(pelvis))/(ahead(chest)-ahead(pelvis)));
          if (Math.min(...heights)>.001) suspension++;
          if (bend && d*fps > 2.3) {
            sprintFrames++;
            if (Math.max(...heights)<.001) fourDown++;
            // A millimetre of daylight still reads as a four-paw stance.
            if (z>.301) hindLift.push(heights[2]);
          }
          // Root speed hits the cap before the animation's speed filter
          // settles. Measure travel time independently of the pose window.
          if (straight && d*fps > CAT_GALLOP_SPEED - .01) cruising++;
          if (straight && d*fps > CAT_GALLOP_SPEED - .01 && state.gaitSpeed*world.catScale > 3.48) {
            cruiseChest.push(chest[1]);
            cruiseHead.push(point('head')[1]);
            headReach.push(ahead(point('head'))-ahead(chest));
            headRise.push((point('head')[1]-chest[1])/world.catScale);
            headAngles.push(Math.atan2(point('head')[1]-chest[1],ahead(point('head'))-ahead(chest))*180/Math.PI);
            fullSpeed++;
            if (Math.min(...heights)>.001) {
              flightFrames++;
              flightReach.push(z);
              flightWrist.push(Math.max(ahead(pads[0]),ahead(pads[1]))-ahead(point('head')));
            }
            heights.forEach((y,k) => { if (y <= .001) planted[k]++; });
            // English (1978), PMID 642016. The blade travels forward on
            // recovery and back under load, relative to the moving chest.
            for (const [k, blade] of blades.entries()) {
              const along = ahead(point(blade.bone)) - ahead(chest);
              if (heights[k] <= .001) blade.stance.push(along);
              else if (ahead(pads[k]) > ahead(chest)) blade.swing.push(along);
            }
          }
          const fore=Math.min(heights[0],heights[1]), hind=Math.min(heights[2],heights[3]);
          if (hind<.001 && fore>.001) hindSupport=true;
          if (hindSupport && fore<.001 && hind>.001) foreCatch=true;
        }
      }
      priorGait=state.gait;
    }
    const span=values=>Math.max(...values)-Math.min(...values);
    console.log(label,'first run s / peak m/s / blended run m / drift mm / flexion ° / flight frames',
      ...[firstRun,peak,run,slip*1000,span(angles),suspension].map(v=>v?.toFixed(3)));
    assert.ok(distance(previous,floor.path.at(-1))<.001 && slip<.002, label+' stopped with stable pads');
    assert.ok(firstRun<.55 && peak>1.8 && peak<=CAT_GALLOP_SPEED+1e-6 && run>.55*floor.trailLength,label+' sustained run');
    if (bend) {
      console.log(label,'outside / inside hind slide mm / loaded yaw °',(skidDistance*1000).toFixed(2),(insideDistance*1000).toFixed(2),(loadedYaw*180/Math.PI).toFixed(2));
      console.log(label,'shared hind contact on skid entry ms',(1000*longestSharedSlip).toFixed(1));
      assert.ok(longestSharedSlip >= 1/30-1e-6 && longestSharedSlip <= .15,label+' missing or stuck shared slide');
      console.log(label,'hind lift on catch mm / wrist support ms',(1000*catchLift).toFixed(1),(1000*bracedFrames/fps).toFixed(1));
      assert.ok(catchLift<.025 && bracedFrames/fps>=.04,label+' brace the skid before gathering the hind legs');
      assert.ok(insideDistance>.01 && insideDistance<.55*skidDistance,label+' inside pad failed to catch');
      console.log(label,'wrist retreat at release mm',(1000*wristBack).toFixed(2));
      assert.ok(wristBack < .005, label+' wrist dragged backwards as it lifted');
      assert.ok(loadedYaw>.12,label+' hips must already swing during the planted step');
      assert.ok(skidDistance>.05 && skidDistance<.075,label+' short controlled slide');
      console.log(label,'apex m/s / error cm / banked s',apexSpeed.toFixed(3),(100*apexGap).toFixed(1),(banked/fps).toFixed(3));
      console.log(label,'mean inward shift mm / all paws down / sprint frames',(1000*inward/banked).toFixed(1),fourDown,sprintFrames);
      assert.equal(travel.legs.length,1,label+' interrupted a clear bend');
      assert.ok(sprintFrames>fps && fourDown===0,label+' four paws planted at sprint speed');
      const mean = values => values.reduce((a,b)=>a+b,0)/values.length;
      console.log(label,'head above chest mm / gaze lead ° / lean span ° / shoulder lead span mm',
        (1000*mean(headClearance)).toFixed(1),mean(gazeLead).toFixed(1),span(lean).toFixed(1),(1000*span(shoulderLead)).toFixed(1));
      assert.ok(mean(headClearance)>.04 && mean(headClearance)<.065 && mean(gazeLead)>16 && mean(gazeLead)<24,
        label+' head stays low and looks through the turn');
      assert.ok(span(lean)>2 && span(lean)<6 && span(shoulderLead)>.004,label+' load and release the shoulders each stride');
      // A brief drop on the way up looks like a second push. Compare
      // samples 1/30 s apart at every phase of the higher-rate runs.
      const step = fps/30;
      let dip = 0;
      for (let j=step; j+2*step<rearHeight.length; j++) {
        const h = rearHeight[j];
        if (rearHeight[j-step]<h && rearHeight[j+2*step]>h) dip = Math.max(dip,h-rearHeight[j+step]);
      }
      console.log(label,'head counter-roll ° / rear paw dip mm',mean(headBalance).toFixed(1),(dip*1000).toFixed(2));
      assert.ok(mean(headBalance)>13 && mean(headBalance)<22 && headTilt<.05 && dip<.005,label+' level gaze and continuous hind release');
      const most=Math.max(...slides), at=slides.indexOf(most)/fps, half=slides.filter(v=>v>most/2).length/fps;
      const swing = Math.max(...slides.slice(step).map((angle, j) => Math.abs(angle-slides[j])));
      console.log(label,'peak change in skid angle per 1/30 s °',(swing*180/Math.PI).toFixed(2));
      assert.ok(swing < Math.PI/30, label+' hips snapped sideways into the skid');
      console.log(label,'slide ° / peak s / above half s / catch ° / hind pads out mm / head tilt °',
        ...[most*180/Math.PI,at,half,Math.min(...slides)*180/Math.PI,1000*(Math.max(...sideStep)),headTilt*180/Math.PI].map(v=>v.toFixed(2)));
      assert.ok(loadedYaw >= .85*most,label+' hips peaked too late for outside support');
      assert.ok(most>.13 && most<.22 && half>.35 && half<.45 && Math.min(...slides)>-.15*most,label+' one slide to the outside');
      console.log(label,'largest pelvis yaw error at peak slide °',(Math.max(...pelvisErrors)*180/Math.PI).toFixed(2));
      assert.ok(pelvisErrors.length && Math.max(...pelvisErrors)<Math.PI/60, label+' pelvis turned away from the slide');
      const meanError = forwardErrors.reduce((a,b) => a+b, 0) / forwardErrors.length;
      console.log(label,'mean hip direction error during slide °',(meanError*180/Math.PI).toFixed(2));
      assert.ok(meanError < 2*Math.PI/180, label+' hip pitch and roll distorted the slide');
      console.log(label,'pelvis outside chest at peak skid, min / max mm',
        (1000*Math.min(...slidingHips)).toFixed(1),(1000*Math.max(...slidingHips)).toFixed(1));
      assert.ok(slidingHips.length && Math.min(...slidingHips)>.055 && Math.max(...slidingHips)<.09,
        label+' hold the slide through collection without overextending');
      assert.ok(Math.max(...sideStep)>.02 && Math.max(...sideStep)<.05,label+' hind pads land under the sliding hips');
      assert.ok(Math.abs(slides.at(-1))<.001,label+' grip recovered before the stop');
      console.log(label,'speed span m/s / tail rise mm / outward mm / extended hind lift mm',
        span(bendSpeeds).toFixed(3),...[tailHeights,outside,hindLift].map(v=>(1000*mean(v)).toFixed(1)));
      assert.ok(span(bendSpeeds)<.30, label+' speed pulses in a steady bend');
      // The forward route ends just 1.85 m past the turn. Keep a brisk
      // exit without a second full sprint immediately before the stop.
      if (arc === 1) {
        console.log(label,'short exit peak m/s',exitPeak.toFixed(3));
        assert.ok(exitPeak>2.65 && exitPeak<3.05,label+' surge before braking');
        console.log(label,'braking with hips below chest at m/s',brakeTransfer.toFixed(3));
        assert.ok(brakeTransfer>1.75,label+' late weight transfer during braking');
        const rebound=Math.max(...brakeHips.map((h,i)=>h-Math.min(...brakeHips.slice(0,i+1))));
        console.log(label,'launch hip range / braking rebound mm',(span(launchHips)*1000).toFixed(1),(rebound*1000).toFixed(1));
        assert.ok(launchHips.length>fps*.35 && brakeHips.length>fps*.12,label+' missing launch or brake samples');
        assert.ok(span(launchHips)<.024 && rebound<.009,label+' pelvis bobs on launch or braking');
      }
      assert.ok(Math.max(...tailHeights)<.09 && Math.min(...tailHeights)>-.10 && mean(outside)>.075,
        label+' low outward tail balance');
      console.log(label,'tail vertical range through bank mm',(1000*span(tailHeights)).toFixed(1));
      assert.ok(span(tailHeights)>.012, label+' tail held rigid through the stride');
      const rise = Math.max(...exitHeights.slice(step).map((height,j) => Math.abs(height-exitHeights[j])));
      console.log(label,'mean tail curl mm / peak exit change mm per 1/30 s',
        (1000*mean(tailCurl)).toFixed(1),(1000*rise).toFixed(1));
      assert.ok(exitHeights.length>fps*.25 && rise<.07 && Math.abs(mean(tailCurl))<.022,
        label+' uncurl in the bend and raise the tail gradually when slowing');
      // One continuous arc: no second lift out of the braking gallop.
      let top=-Infinity, sag=0;
      // Full gallop still bobs the level tail by about 20 mm. Start above it.
      for (const height of exitHeights) if (top>0 || height>.03) { top=Math.max(top,height); sag=Math.max(sag,top-height); }
      assert.ok(top>.15,label+' raise the tail before the stop');
      console.log(label,'tail sag while braking mm',(1000*sag).toFixed(1));
      assert.ok(sag<.012,label+' the tail lifts twice');
      assert.ok(hindLift.length>=3 && mean(hindLift)>.015,label+' visible release at extension');
      assert.ok(apexGap<.09 && apexSpeed>2.3 && banked>.4*fps,label+' lean and carry the sprint around the bend');
      assert.ok(distance(previous,bend.at(-1))<.001,label+' missed the drawn end');
    }
    const drop=Math.max(...tailDrop.slice(fps/30,Math.round(1.4*fps)).map((y,j)=>tailDrop[j]-y));
    if (launchTail.length) {
      const step=Math.max(...launchTail.slice(fps/30).map((tip,j)=>distance(tip,launchTail[j])));
      console.log(label,'launch tail tip travel relative to base mm per 1/30 s',(1000*step).toFixed(1));
      assert.ok(step<.048,label+' launch whips the tail sideways or back');
      const tipRise=launchTail[Math.round(.7*fps)-1][1];
      console.log(label,'tail tip above base after 700 ms, mm',(1000*tipRise).toFixed(1));
      assert.ok(tipRise<.035 && tipRise>-.015,label+' tail should trail the hips as the first gallop opens');
      console.log(label,'minimum same-side paw centre gap overall / braking mm',(1000*pawGap).toFixed(1),(1000*stopGap).toFixed(1));
      console.log(label,'peak hind track including bends mm / longest launch flight ms / hind support ms',
        (1000*hindTrack).toFixed(1),(1000*longestLaunchAir).toFixed(1),(1000*longestPush).toFixed(1));
      console.log(label,'paired hind drive ms / chest rise mm / bank flight fraction',
        (1000*paired).toFixed(1),(1000*pushRise).toFixed(1),loaded ? (suspended/loaded).toFixed(3) : '-');
      console.log(label,'both hind paws raised before first push ms',(1000*longestGather).toFixed(1));
      const swingStep=Math.max(...launchHind.slice(fps/30).map((pad,j)=>distance(pad,launchHind[j])));
      console.log(label,'first hind recovery mm per 1/30 s',(1000*swingStep).toFixed(1));
      assert.ok(swingStep<.11,label+' abrupt hind recovery on launch');
      assert.ok(longestGather <= .075+1e-6,label+' prolonged launch without hind support');
      assert.ok(longestPush>=.1-1e-6,label+' missing hind push during launch');
      assert.ok(paired>=.1-1e-6 && pushRise>.015 && pushRise<.03,
        label+' shoulders should lift over both planted hind paws on launch');
      // Include a sample of tolerance at either end of the bank.
      if (bend) assert.ok(loaded>0 && suspended<=.31*loaded+2,
        label+' too much time in suspension during the loaded turn');
      assert.ok(longestLaunchAir<=.1,label+' slow launch hangs in flight');
      assert.ok(hindTrack>.10 && hindTrack<.225,label+' hind paws splay out from the hips');
      assert.ok(pawGap>.08 && stopGap>.085 && Number.isFinite(stopGap),label+' hind paw catches the wrist');
    }
    if (bend) {
      const entry=Math.max(...entryDepth);
      console.log(label,'first loaded slide pelvis below chest mm',(1000*entry).toFixed(1));
      assert.ok(entry>.015 && entry<.04,label+' hips should lower during the first slide');
      const depth=Math.max(...catchDepth);
      console.log(label,'loaded skid catch pelvis below chest mm',(1000*depth).toFixed(1));
      assert.ok(depth>.018 && depth<.035,label+' missing or excessive weight transfer on the outside hind');
    }
    if (straight) {
      const reach=Math.max(...flightWrist);
      console.log(label,'airborne forepaw ahead of head joint mm',(1000*reach).toFixed(1));
      assert.ok(reach>.08 && reach<.11,label+' forepaw reach in flight');
    }
    console.log(label,'largest launch tail drop mm per 1/30 s',(1000*drop).toFixed(1));
    assert.ok(drop<(arc || straight ? .04 : .055),label+' the tail snaps down at launch');
    if (stopping.length) {
      const sit=stopping.reduce((sum,p)=>sum+p.hips,0)/stopping.length, lowest=Math.max(...stopping.map(p=>p.hips)), brace=Math.max(...stopping.map(p=>p.brace));
      const air=Math.max(...stopping.map(p=>p.lowest)), last=stopping.at(-1);
      console.log(label,'stop: hips down mean mm / lowest mm / planted forepaw ahead of chest mm / daylight mm / highest pad at rest mm',
        ...[sit,lowest,brace,air,last.highest].map(v=>(1000*v).toFixed(1)));
      assert.ok(sit>.030 && sit<.055 && lowest<.075,label+' sit back against the stop');
      // A half-second stop from a slower run needs less of a brace.
      assert.ok(brace>(peak>3 ? .15 : .12),label+' brace on the forelegs');
      const span=fps/30;
      let dragged=0, lifted=0;
      const nod=Math.max(...braking.slice(1).map((b,j)=>Math.abs(b.head-braking[j].head)))*fps/60;
      for (let j=span;j<braking.length;j++) for (let k=0;k<4;k++) {
        lifted=Math.max(lifted,braking[j].heights[k]);
        if (braking.slice(j-span,j+1).every(b=>b.heights[k]<.008))
          dragged=Math.max(dragged,Math.hypot(...braking[j].pads[k].map((v,q)=>v-braking[j-span].pads[k][q])));
      }
      const hung=braking.filter(b=>Math.min(...b.heights)>.001).length/fps;
      console.log(label,'braking steps: s / low travel mm per 1/30 s / highest lift mm / all paws off s / head step mm per 1/60 s',
        (braking.length/fps).toFixed(2),(1000*dragged).toFixed(1),(1000*lifted).toFixed(1),hung.toFixed(3),(1000*nod).toFixed(1));
      assert.ok(nod<.012,label+' the head jumps as the stop begins');
      assert.ok(braking.length/fps>.4 && dragged<.006,label+' a paw drags through the stop');
      assert.ok(lifted>.025 && lifted<.055 && hung===0,label+' low braking steps that carry the cat');
      assert.ok(air<.001,label+' a suspended step while stopping');
      assert.ok(last.left<=1/fps+1e-6 && last.highest<.006,label+' stopped with a paw in the air');
    }
    if (bend) {
      // The tail answers the lean late and is still out as it ends.
      const lean=Math.max(...tailSwing.map(p=>p[0])), out=Math.max(...tailSwing.map(p=>p[1]));
      const enter=tailSwing.find(p=>p[0]>.75*lean)[1]/out;
      const leave=tailSwing[tailSwing.findLastIndex(p=>p[0]>.25*lean)][1]/out;
      console.log(label,'tail swing share entering / leaving the lean',enter.toFixed(2),leave.toFixed(2));
      assert.ok(enter<.5 && leave>.4,label+' delayed counter-swing');
    }
    if (straight) {
      assert.ok(cruising>=.95*fps && fullSpeed>=.75*fps, label+' sustained full speed');
      console.log(label,'head / chest vertical range and forward reach mm',
        ...[span(cruiseHead),span(cruiseChest),Math.max(...headReach)].map(v=>(v*1000).toFixed(1)));
      assert.ok(span(cruiseHead)<.016 && span(cruiseChest)<.030 && Math.max(...headReach)>.11,
        label+' reach forward without bouncing up in suspension');
      const steady = tailDrop.slice(Math.ceil(1.1*fps), Math.floor(1.5*fps));
      const worst = Math.max(...steady.map(Math.abs));
      console.log(label, 'trailing tail max height difference mm', (1000*worst).toFixed(1));
      assert.ok(steady.length && worst < .035, label+' tail should trail the hips by the second full stride');
      assert.ok(flightFrames/fullSpeed > .26 && flightFrames/fullSpeed < .36,
        label+' the rendered paws should show a single brief suspension');
      console.log(label,'shortest airborne trunk mm', (1000*Math.min(...flightReach)).toFixed(1));
      assert.ok(Math.min(...flightReach)>.235,label+' the cat should fly extended, not tucked');
      assert.ok(planted.every(n=>n/fullSpeed>=.22 && n/fullSpeed<=.38),label+' missing fore or hind stance');
      const mean = values=>values.reduce((sum,v)=>sum+v,0)/values.length;
      const bladeTravel = blades.map(b=>mean(b.swing)-mean(b.stance));
      console.log(label,'left / right scapula forward reach vs stance mm',...bladeTravel.map(v=>(v*1000).toFixed(1)));
      assert.ok(bladeTravel.every(v=>v>.01),label+' shoulders must follow the reaching forelimbs');
      const meanHeadRise = headRise.reduce((sum, h) => sum + h, 0) / fullSpeed;
      assert.ok(meanHeadRise > .11 && meanHeadRise < .18 && span(headRise) < .10, label+' neck reach and stabilization');
      assert.ok(Math.max(...headAngles)<29 && Math.min(...headAngles)>12,label+' head carried low and forward');
      console.log('Cruise seconds / chest to head angle range °', (cruising/fps).toFixed(2),Math.min(...headAngles).toFixed(1),Math.max(...headAngles).toFixed(1));
      console.log('Mean gallop head height over chest (rig units)',meanHeadRise.toFixed(3));
      console.log('Full speed rig: frames / airborne / four paw duty',fullSpeed,(flightFrames/fullSpeed).toFixed(3),
        planted.map(n=>(n/fullSpeed).toFixed(3)));
    }
    if (bend || straight) {
      // The final stop can look smooth until idle takes over. Check
      // the actual head bone for the next five video frames as well.
      const end = actorState().position;
      const rise = [point('head')[1]];
      const wrists = paws.slice(0, 2).map(point);
      let shuffle = 0;
      render({world, active:true, playback:idle, initialHeading:actorState().heading,
        trailAnchor:end, initialPosition:end});
      for (let frame=0; frame<fps/2; frame++) {
        drawCat(1/fps);
        for (const [i, pad] of wrists.entries()) shuffle = Math.max(shuffle, distance(pad, point(paws[i])));
        if (frame<fps/6) rise.push(point('head')[1]);
        handoff.push(stopPose());
      }
      const step=fps/30;
      console.log(label,'forepaw adjustment after stopping mm',(1000*shuffle).toFixed(2));
      assert.ok(shuffle < .005, label+' wrist shuffles after braking');
      const pop=Math.max(...handoff.slice(step).flatMap(({body},i)=>body.map((h,k)=>Math.abs(h-handoff[i].body[k]))));
      const headStep=Math.max(...handoff.slice(step).map(({head},i)=>distance(head,handoff[i].head)));
      console.log(label,'idle handoff head travel mm per 1/30 s',(1000*headStep).toFixed(1));
      assert.ok(headStep<.010,label+' head snaps back entering idle');
      const flick=Math.max(...handoff.slice(step).map(({tip},i)=>distance(tip,handoff[i].tip)));
      console.log(label,'idle handoff max tail tip step mm per 1/30 s',(flick*1000).toFixed(1));
      assert.ok(flick<.025,label+' tail snapped sideways after braking');
      console.log(label,'idle handoff max hip or chest step mm per 1/30 s',(pop*1000).toFixed(1));
      assert.ok(pop<.009,label+' body jumped after the feet stopped');
      const lift = span(rise);
      console.log(label,'idle handoff head range mm',(lift*1000).toFixed(1));
      assert.ok(lift<.03, label+' head rises late after braking');
    }
    if (straight) assert.ok(peak >= CAT_GALLOP_SPEED - .01 && floor.trailLength >= 6.99, label+' reaches full gallop');
    console.log(label,'back above / below the chest-pelvis line mm',(1000*Math.max(...archRise)).toFixed(1),(1000*Math.min(...archRise)).toFixed(1));
    if (detour) assert.ok(slidOnStraight>.35 && rearSkid>.15,label+' missing skid around the partition');
    else assert.ok(slidOnStraight===0,label+' slid without a hard bend');
    if (peak>2.6) assert.ok(Math.max(...archRise)>.06 && Math.min(...archRise)<-.005,label+' coils in flight and opens on the push');
    assert.ok(span(angles)>50 && span(trunk)>.11 && suspension>=2,label+' gather, extension and suspension');
    assert.ok(foreCatch,label+' hind support before the forepaw catch');
    assert.equal(bouts,1,label+' unexpected interruption of the run');
  }
}

// A diagonal line into the open side of the seat has a runway. The frontal
// line above meets furniture and must retain its stationary alternative.
if (parts.includes('diagonal')) {
  const world = worlds.livingRoom, lens = trailLens('livingRoom', 360, 460, true, 360);
  const marker = apartmentTrail(world, world.home, 'livingRoom', worlds).perches.find(p => p.id === 'starter-sofa');
  const start = [marker.at[0] + 2.65 * Math.sin(Math.PI/3), FLOOR_Y, marker.at[2] + 1.325];
  const course = apartmentTrail(world, start, 'livingRoom', worlds);
  const line = [projectWorld(start, 360), marker].map(lens.show).map(lens.read);
  const { result } = course.plan(undefined, line, 360, lens, true);
  const travel = result.beats[0].native, [run, hop] = travel.legs;
  assert.ok(!result.trimmed && run.through && hop.runningPush && hop.standingLaunch);
  assert.ok(distance(run.path.at(-1), hop.path[0]) < 1e-6 && distance(hop.path[1], marker.at) < 1e-6);
  const [a,b] = run.path, initialHeading = Math.atan2(b[0]-a[0], b[2]-a[2]);
  for (const fps of [30,60,120]) {
    const props = {world,active:true,trailAnchor:start,initialPosition:start,initialHeading};
    resetCatActor();
    render({...props,playback:idle});
    drawCat(0);
    render({...props,playback:walking,activityKey:'trail-1-0',travel});
    let last = start, takeoff = Infinity, air = 0;
    for (let i=0; i<(travel.duration+1)*fps; i++) {
      drawCat(1/fps);
      const {position,elapsed} = actorState();
      if (Math.abs(elapsed-run.duration)<.09) {
        takeoff = Math.min(takeoff, Math.hypot(position[0]-last[0],position[2]-last[2])*fps);
      }
      if (position[1]>marker.at[1]+.01) air++;
      last = [...position];
    }
    assert.ok(takeoff > .9 && Number.isFinite(takeoff) && air && distance(last,marker.at)<.01,
      'running approach or catch failed at '+fps+' FPS, speed '+takeoff+', finish '+last);
    console.log('Diagonal sofa approach',fps,'FPS, minimum speed within 90 ms of takeoff',takeoff.toFixed(3),'m/s');
  }
}

// Brake while still banked, before the rig has time to straighten.
// A long run-out hides a one-frame loss of lean at the gait change.
if (parts.includes('shortExit')) {
  const id='diningRoom', world=worlds[id], room=PLAN_ROOMS.find(r=>r.id===id);
  const lens=trailLens(id,360,460,false,360,id,true);
  for (const turns of [[-90],[-55,55]]) for (const exit of [.4,.7]) {
    const single=turns.length===1;
    let x=1, z=single ? 3 : 3.1, yaw=Math.PI/2;
    const here=()=>[x-room.x,FLOOR_Y,z-room.z];
    const start=here(), path=[start];
    x+=single ? 3 : 1.8;
    path.push(here());
    for (const turn of turns) {
      const angle=turn*Math.PI/180, n=Math.ceil(2*Math.abs(angle)/.11);
      for (let i=0;i<n;i++) {
        const heading=yaw+angle*(i+.5)/n;
        const chord=4*Math.sin(Math.abs(angle)/(2*n));
        x+=chord*Math.sin(heading);
        z+=chord*Math.cos(heading);
        path.push(here());
      }
      yaw+=angle;
    }
    x+=exit*Math.sin(yaw);
    z+=exit*Math.cos(yaw);
    path.push(here());
    const ink=path.map(p=>projectWorld(p,360)).map(lens.show).map(lens.read);
    const {result}=apartmentTrail(world,start,id,worlds).plan(undefined,ink,360,lens);
    const travel=result.beats[0].native;
    assert.ok(!result.trimmed && travel.legs.length===1);
    const props={world,active:true,trailAnchor:start,initialPosition:start,initialHeading:Math.PI/2};
    for (const rates of [[60],[30],[60,60,30,60,24,60,40,60]]) {
      resetCatActor();
      render({...props,playback:idle});
      drawCat(0);
      render({...props,playback:walking,activityKey:'trail-1-0',travel});
      let peak=0, previous, velocity, braking=false;
      let separation=Infinity, wristDrift=0, priorPads;
      const banks=[];
      for(let i=0;i<60*(travel.duration+1);i++) {
        const dt=1/rates[i%rates.length];
        drawCat(dt);
        const state=actorState();
        if (state.elapsed>=travel.duration) break;
        const pads=paws.map(point);
        separation=Math.min(separation,distance(pads[0],pads[2]),distance(pads[1],pads[3]));
        const stance=FLOOR_Y+.10*world.catScale+.0003;
        if (priorPads) for (const k of [0,1]) {
          if (pads[k][1]<=stance && priorPads[k][1]<=stance)
            wristDrift=Math.max(wristDrift,distance(pads[k],priorPads[k]));
        }
        priorPads=pads;
        const roll=state.spinePose.chestRoll;
        if(Math.abs(roll)>.22 && Math.sign(roll)!==banks.at(-1)) banks.push(Math.sign(roll));
        const body=['head','chest','pelvis'].map(point);
        if(previous) {
          const next=body.map((p,j)=>p.map((v,k)=>(v-previous[j][k])/dt));
          if (state.stopPaws && velocity) {
            braking=true;
            for (let j=0;j<3;j++) peak=Math.max(peak,distance(next[j],velocity[j]));
          }
          velocity=next;
        }
        previous=body;
      }
      const label=turns.join('/')+' degrees, '+exit+' m exit, '+rates.join('/')+' Hz';
      console.log(label,'braking velocity change m/s',peak.toFixed(3));
      console.log(label,'minimum paw gap / wrist drift mm',(1000*separation).toFixed(1),(1000*wristDrift).toFixed(2));
      assert.ok(separation>.08 && wristDrift<.002,label+' crowded paws or slipping wrist on short exit');
      assert.ok(braking && banks.length===turns.length && distance(actorState().position,path.at(-1))<.001,label+' missed a bend or finish');
      assert.ok(peak<1.8,label+' body snaps upright at the braking step');
    }
  }
}
