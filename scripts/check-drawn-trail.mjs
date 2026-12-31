import assert from 'node:assert/strict';
import { actorState, drawCat, idle, openSkin, point, render, resetCatActor, walking, enableActorCrossfade } from './check-cat-turning.mjs';
import { createGameLoader } from './game-loader.mjs';
const load = createGameLoader();
const { playRoom, playOptions } = load('@/scripts/native/apartment-play/room');
const { drawTrail, trailMap } = load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
const { trailKnockable, trailKnockPlan, advanceTrailKnock, trailKnockPose } = load('@/utils/native-trail-knock');
const { catFlightClear, catTopWalkClear } = load('@/utils/native-cat-clearance');
const { clearLine } = load('@/utils/native-room-collisions');
const { FLOOR_Y, projectWorld } = load('@/utils/native-room-geometry');
const { pathLength } = load('@/utils/native-room-navigation');
const { catMotionSample, CAT_JUMP_TOUCHDOWN, CAT_JUMP_TAKEOFF } = load('@/utils/native-cat-locomotion');
const paws = ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
const room = playRoom('pranks');
// Keep the original close start. The first turn here used to drag the
// already planted right hind pad 18 mm before the other feet caught up.
const world = playOptions({ ...room, roomPetOffset:{ x:-.14, y:.32 } }).nativeWorld;
const initial = JSON.stringify(world);
const solid = { ...world, objects:world.objects.filter(o=>!trailKnockable(o)) };
const ink = [[-23,60],[7,41],[41,9],[-6,-13],[-54,-32]].map(([x,y])=>({x,y}));
const run = drawTrail(world, ink, true), walk = drawTrail(world, ink, false);
assert.equal(run.blocked, undefined);
assert.equal(run.jumps, 2, 'Direct tabletop to shelf transfer');
const travel = run.beats[0].native;
assert.ok(walk.beats[0].native.duration>travel.duration);
assert.equal(JSON.stringify(world),initial);
assert.equal(drawTrail(world,[{x:0,y:0},{x:0,y:-175}],true).blocked,0);
assert.equal(drawTrail(world,[],true).beats.length,0);
assert.ok(drawTrail(world,[...ink,{x:0,y:95}],false).beats[0].native.path.at(-1)[1]===FLOOR_Y);
assert.ok(travel.legs.some(l=>l.supportId==='play-table' && l.kind==='walk'));
assert.ok(travel.legs.some(l=>l.supportId==='demo-shelf' && l.kind==='hop'));
let previous = world.home;
for (const leg of travel.legs) {
  assert.ok(pathLength([previous,leg.path[0]])<1e-5);
  const end = leg.path.at(-1);
  if (leg.kind==='hop') assert.ok(catFlightClear(leg.path[0],end,leg.arcHeight,solid,leg.ballistic));
  else for(let i=1;i<leg.path.length;i++)
    assert.ok((leg.supportId ? catTopWalkClear : clearLine)(leg.path[i-1],leg.path[i],solid));
  previous = end;
}
// The overhead view needs the shelf height to reproject the final marker.
assert.deepEqual({ ...run.preview.at(-1) }, { ...projectWorld(previous,world.width), surfaceY: previous[1] });
enableActorCrossfade();
openSkin('orange');
function play(world, travel, fps, scenario, faceStart=false) {
  const guide = scenario === 'guide' || scenario === 'reversal';
  const label = (faceStart?'ready ':'') + scenario + ' ' + travel.gait + ' ' + fps + ' FPS';
  resetCatActor();
  const positionValue = { value:world.home }, pawPositions = { value:[] };
  const props = { active:true,world,positionValue,trailContacts:pawPositions };
  render({...props,playback:idle}); drawCat(0);
  if(faceStart) {
    const [p,q]=travel.legs[0].path;
    const heading=Math.atan2(q[0]-p[0],q[2]-p[2]);
    render({...props,playback:idle,travel:{path:[p],heading,duration:0,distance:0,jump:false}});
    for(let i=0;i<fps*1.35;i++)drawCat(1/fps);
    assert.ok(Math.cos(actorState().heading-heading)>.999);
    assert.ok(pathLength([p,actorState().position])<1e-6);
  }
  render({...props,playback:walking,activityKey:'drawn',travel});
  const objects=world.objects.filter(trailKnockable).map(o=>({name:o.modelId, plan:trailKnockPlan(o,world.objects)}));
  assert.deepEqual(Array.from(objects,o=>o.name).sort(), ['booksPile','japaneseVase']);
  const contacts = [], lastPads = [], seen = [new Set(),new Set()];
  const drift = [0,0];
  let followPitch = 0, shoulderDip = 0, foreReach = 0;
  let hindTuck = 0, catchHeight = Infinity;
  let first = 0, launchFrames = 0, runFrames = 0, peak = 0;
  let previousTorso, minimumBoardSpeed=Infinity, lastYawRate, slowingTurn=false;
  let previousPose, previousRise, reverseFrames = 0, launches = 0, peakTurn = 0, supportGap = 0, backward = 0;
  for (let frame=0;frame<(travel.duration+3)*fps;frame++) {
    drawCat(1/fps);
    const state = actorState(), sample = catMotionSample(travel.legs,state.elapsed);
    const transfer=scenario==='guide' && travel.gait==='run' && (sample.index===1 && sample.progress>=CAT_JUMP_TOUCHDOWN ||
      sample.index===2 || sample.index===3 && sample.progress<CAT_JUMP_TAKEOFF);
    if (guide) {
      const pose = { elapsed:state.elapsed, heading:state.heading, at:sample.position, kind:sample.kind, bones:['chest','head',...paws].map(point) };
      if(transfer) {
        const pelvis=point('pelvis'),chest=pose.bones[0];
        const x=(pelvis[0]+chest[0])/2,z=(pelvis[2]+chest[2])/2;
        if(previousTorso) {
          const dt=state.elapsed-previousTorso.time;
          const dx=x-previousTorso.x,dz=z-previousTorso.z;
          const speed=Math.hypot(dx,dz)/dt;
          minimumBoardSpeed=Math.min(minimumBoardSpeed,speed);
          // After the catch the last step must carry into the thrust.
          if(sample.index===3 || sample.index===2 && sample.actionTime>.12)
            assert.ok(speed>.80,label+' braked again before the push at '+state.elapsed);
          const delta=state.heading-previousPose.heading;
          const rate=Math.atan2(Math.sin(delta),Math.cos(delta))/dt;
          assert.ok(rate>=-1e-5 && rate<4.8,label+' tabletop yaw rate '+rate);
          if(lastYawRate!==undefined) {
            assert.ok(Math.abs(rate-lastYawRate)<50*dt,label+' discontinuous turn at '+state.elapsed);
            if(rate<lastYawRate-.01)slowingTurn=true;
            if(slowingTurn)assert.ok(rate<=lastYawRate+.01,label+' restarted the turn at '+state.elapsed);
          }
          lastYawRate=rate;
          assert.ok(dx*Math.sin(state.heading)+dz*Math.cos(state.heading)>0,label+' torso reversed at '+state.elapsed);
        }
        previousTorso={x,z,time:state.elapsed};
      }
      if(sample.kind==='hop' && travel.legs[sample.index].supportId==='demo-shelf') {
        const [chest,,lead,,left,right]=pose.bones;
        if(sample.progress>.40 && sample.progress<.50) {
          const along=(pad,joint)=>(pad[0]-joint[0])*Math.sin(pose.heading)+(pad[2]-joint[2])*Math.cos(pose.heading);
          foreReach=Math.max(foreReach,along(lead,chest));
          // Both feet should fold under the hips and remain visible below the belly.
          const hip=point('pelvis');
          const folded=[left,right].every(pad=>{
            const depth=(hip[1]-pad[1])/world.catScale;
            return depth>.14 && depth<.34;
          });
          if(folded)hindTuck=Math.max(hindTuck,Math.min(along(left,hip),along(right,hip)));
        }
        if(sample.progress>.765 && sample.progress<.81) {
          // Measure the posed chest on the two loaded wrists, before hind contact.
          const [a,b,...rear]=state.body.forces;
          if(a.normal>0 && b.normal>0 && rear.every(f=>f.normal===0))
            catchHeight=Math.min(catchHeight,chest[1]-sample.position[1]);
        }
      }
      const table = sample.position[1] > FLOOR_Y && sample.kind !== 'hop';
      if (table) {
        const clearance = Math.min(...pose.bones.slice(2).map(p=>Math.abs(p[1]-sample.position[1]-.10*world.catScale)));
        supportGap = Math.max(supportGap,clearance);
        if (sample.kind === 'turn' && travel.legs[sample.index].kind === 'walk' &&
          travel.legs[sample.index-1]?.kind === 'walk') reverseFrames++;
      }
      if (previousPose) {
        if (sample.kind === 'walk' && previousPose.kind === 'walk' && !table)
          peak = Math.max(peak, pathLength([previousPose.at,pose.at])*fps);
        const launch = sample.kind === 'hop' && previousPose.kind !== 'hop';
        if (launch) launches++;
        if (table && previousPose.kind !== 'hop') {
          const dx=pose.at[0]-previousPose.at[0], dz=pose.at[2]-previousPose.at[2];
          backward += Math.max(0,-dx*Math.sin(pose.heading)-dz*Math.cos(pose.heading));
        }
        // Include the first frame of the jump. It used to rotate 25.65°
        // instantly, moving the head 77 mm and a paw 93 mm at every FPS.
        if (sample.kind === 'turn' || previousPose.kind === 'turn' || launch) {
          const delta = pose.heading-previousPose.heading;
          peakTurn = Math.max(peakTurn,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))*fps);
          // A moving launch already carries the floor velocity. Test
          // changes in the pose relative to that moving root, and also
          // require actual forward travel across the takeoff frame.
          const moving = launch && travel.legs[sample.index].runningPush;
          const motion = pose.at.map((v,k)=>moving ? v-previousPose.at[k] : 0);
          if (moving) {
            const speed=Math.hypot(motion[0],motion[2])*fps;
            assert.ok(speed>1.75 && speed<2.26,label+' running takeoff '+speed);
          }
          // Compare the rendered chest and skull to their own pre-launch
          // velocity. The root changes from floor height to ballistic flight
          // in one frame, while these landmarks already rise during push.
          const impulse=moving && travel.legs[sample.index].launch;
          const speeds = pose.bones.map((p,i)=>Math.hypot(...p.map((v,k)=>{
            const delta=v-previousPose.bones[i][k];
            if(moving && i<2 && k===1) {
              const rise=delta*fps;
              assert.ok(rise>0 && rise<impulse.velocity[1]+1,label+' torso rises at push-off');
              // Allow neck and shoulder motion over the centre-of-mass
              // acceleration, but reject abrupt changes at higher FPS.
              const peak=Math.max(...impulse.normal)/impulse.mass;
              assert.ok(Math.abs(rise-previousRise[i])*fps<1.25*peak,label+' torso velocity spike');
              return 0;
            }
            return delta-motion[k];
          }))*fps);
          assert.ok(speeds[0]<1 && speeds[1]<1.4 && Math.max(...speeds.slice(2))<3.5,
            label+' smooth pivot and launch at frame '+frame+' m/s '+speeds.join(', '));
        }
      }
      if(previousPose)previousRise=pose.bones.slice(0,2).map((b,i)=>(b[1]-previousPose.bones[i][1])*fps);
      previousPose = pose;
    }
    // Keep contact history across both clip boundaries on the low table.
    if (sample.kind === 'hop' && !transfer) contacts.length = lastPads.length = 0;
    else {
      const surface = Number(sample.position[1] > FLOOR_Y);
      const launching = !surface && state.launchStarted && state.distance-state.launchDistance < state.launchStride*world.catScale;
      let lowest = Infinity;
      if (launching) launchFrames++;
      if (sample.kind === 'walk' && state.gait === 'run') runFrames++;
      // Infer contact from the displayed GLB, independently of gaitContacts.
      // Measure from the start of each stance, not just between adjacent frames.
      for (const [i,name] of paws.entries()) {
        const pad = previousPose?.bones[i+2] ?? point(name);
        // A held hind paw used to jump forward on release and snap back
        // 229 mm at touchdown. Neither move registers as planted drift.
        if (launching && lastPads[i]) {
          const speed = Math.hypot(...pad.map((v,k)=>v-lastPads[i][k]))*fps;
          assert.ok(speed<3.5,label+' first stride '+name+' frame '+frame+' m/s '+speed);
        }
        lastPads[i] = pad;
        const clearance = Math.abs(pad[1]-sample.position[1]-.10*world.catScale);
        lowest = Math.min(lowest,clearance);
        if (clearance >= .00030) {
          contacts[i] = undefined;
          continue;
        }
        if (!contacts[i]) { contacts[i] = pad; continue; }
        const slip = Math.hypot(pad[0]-contacts[i][0],pad[2]-contacts[i][2]);
        if (launching) first = Math.max(first,slip);
        drift[surface] = Math.max(drift[surface],slip);
        if (sample.kind === 'walk' && state.elapsed > 0) seen[surface].add(name);
      }
      if (transfer) supportGap=Math.max(supportGap,lowest);
      if (launching) assert.ok(lowest<.002,label+' first stride keeps support at frame '+frame+' gap m '+lowest);
    }
    assert.equal(pawPositions.value.length,8);
    for(const o of objects) {
      o.state=advanceTrailKnock(o.plan,o.state,positionValue.value,pawPositions.value,world.radius,1/fps);
      if(o.state.fall && !o.hit) {
        o.hit=(frame/fps).toFixed(2);
        const {slide,flight,time} = o.state.fall;
        if (guide) render({...props,playback:walking,activityKey:'drawn',travel,
          commandAttention:{id:frame,issuedAt:Date.now()-time*1000,fallenProp:{from:o.plan.center,slide,flight},
            target:trailKnockPose(o.plan,{...o.state.fall,time:slide+1.6*flight}).position}});
      }
      if (o.name==='booksPile' && o.state.fall && !o.state.fall.settled) {
        followPitch=Math.max(followPitch,state.attentionPitch);
        shoulderDip=Math.max(shoulderDip,-state.spinePose.chestLift*world.catScale);
      }
    }
  }
  assert.ok(pathLength([travel.path.at(-1),positionValue.value])<.001,'Reached shelf');
  assert.ok(launchFrames && seen.every(set=>set.size===paws.length),label+' covers launch and every pad on floor and table');
  console.log(label,'max drift (first stride / floor / table)',[first,...drift].map(v=>(v*1000).toFixed(3)).join(' / '),'mm, run frames',runFrames);
  assert.ok(first < .003*world.catScale,label+' first stride retains each touchdown');
  // Use the same curve tolerance as check-cat-fluid-motion.
  assert.ok(Math.max(...drift) < .01*world.catScale,label+' planted pads stay put on bends');
  if (guide) {
    if(scenario==='guide' && travel.gait==='run') {
      assert.ok(foreReach>.50*world.catScale && hindTuck>.25*world.catScale,label+' reach and gather before descent');
      assert.ok(catchHeight<.58*world.catScale,label+' shoulders yield on the wrists before hind contact');
      console.log(label,'minimum torso speed on low table',minimumBoardSpeed.toFixed(3),'m/s');
      assert.ok(Number.isFinite(minimumBoardSpeed) && minimumBoardSpeed>.55,label+' near-stop during tabletop transfer');
      assert.ok(slowingTurn && Math.abs(lastYawRate)<.01,label+' finished turning before toe-off');
      assert.ok(drift[1]<.0005,label+' planted pads moved through a clip change');
    }
    console.log(label, 'peak floor speed', peak.toFixed(3), 'm/s');
    assert.ok(travel.gait === 'run' ? peak > 1.8 && peak <= 2.25 : peak >= .49 && peak <= .65,
      label+' reaches its floor pace without exceeding the speed cap');
    console.log(label,'head pitch during book fall', (followPitch*180/Math.PI).toFixed(1), 'degrees');
    console.log(label,'shoulder flex during book fall', (shoulderDip*1000).toFixed(1), 'mm');
    assert.ok(shoulderDip>.009 && shoulderDip<.035,label+' bends forward after touchdown');
    assert.ok(followPitch>.18,label+' looks down before books settle');
    assert.equal(runFrames>0,travel.gait==='run',label+' plays the requested gait');
    assert.ok(launches===2 && (scenario==='guide' ? reverseFrames===0 : reverseFrames>fps/2),label+' reverses only when drawn');
    assert.ok(foreReach>.36*world.catScale,label+' lead paw opens before the apex of the shelf jump');
    assert.ok(peakTurn<5,label+' continuous heading through launch and reversal, rad/s '+peakTurn);
    assert.ok(supportGap<.002,label+' at least one pad supports the tabletop walk and turns, m '+supportGap);
    assert.ok(backward<.001,label+' turns before returning across the table, m '+backward);
  }
  for(const o of objects) {
    const {fall}=o.state;
    assert.ok(fall?.settled,o.name+' dropped and settled');
    assert.ok(fall.exit.cost<10);
    if (guide && o.name==='booksPile') assert.equal(fall.exit.books?.length,4);
    const pose=trailKnockPose(o.plan,fall);
    assert.ok(Math.abs(pose.position[1]-(fall.exit.books ? o.plan.halfY : fall.exit.side)-FLOOR_Y)<.001);
    console.log(label,o.name,'hit at',o.hit,'s and came to rest on floor');
  }
}
// With the longer approach the same bends used to move the descending
// forepads 3.37 mm at 60 FPS and 3.33 mm at 120 FPS before stance.
const demo = playOptions(room).nativeWorld;
const approach = drawTrail(demo,ink,false);
assert.equal(approach.jumps,2);
for (const fps of [30,60,120]) play(demo,approach.beats[0].native,fps,'long curve');
for (const route of [run,walk]) {
  for (const fps of [30,60,120]) play(world,route.beats[0].native,fps,'curve');
}

// Preserve the old out-and-back as a separate user stroke.
const stroke = demoStroke(demo);
const {catLandingPoints}=load('@/utils/native-cat-shortcuts');
const table=demo.objects.find(o=>o.instanceId==='play-table');
const center=catLandingPoints(table,trailMap(demo)().world)[0];
const reversal=[stroke[0],stroke[3],projectWorld(center,demo.width),stroke[3],stroke[4]];
for (const fast of [true,false]) for(const line of [stroke,reversal]) {
  const route = drawTrail(demo,line,fast);
  assert.equal(route.jumps,2);
  assert.equal(route.beats[0].native.gait,fast ? 'run' : 'walk');
  if(line===stroke) {
    const legs=route.beats[0].native.legs;
    const [ground,low,board,high]=legs;
    assert.equal(legs.length,4);
    assert.equal(low.supportId,'play-table');
    assert.equal(high.supportId,'demo-shelf');
    assert.equal(!!low.runningPush,fast,'sprint must launch without parking at the low table');
    assert.ok(!high.runningPush && !legs.some(l=>l.animation==='crawl'));
    if(fast) {
      const {mass,velocity,normal,pushSeconds,scenePerMetre}=low.launch;
      const lift=normal.reduce((sum,n)=>sum+n/120,0)-mass*9.81*pushSeconds;
      assert.ok(Math.abs(lift-mass*velocity[1])<1e-6,'vertical motor supplies takeoff');
      assert.ok(ground.duration<1.55 && board.duration<.45);
      // Check the acceleration itself. A fast final stride can mask a
      // long walking plateau on the open approach to the low table.
      for(const [t,min] of [[.7,1.3],[.95,1.9]]) {
        const a=catMotionSample(legs,t-.025).position,b=catMotionSample(legs,t+.025).position;
        assert.ok(Math.hypot(b[0]-a[0],b[2]-a[2])/.05>min,'Slow run-up at '+t+' s');
      }
      assert.ok(board.duration+high.gatherSeconds<.77 && high.gatherSeconds>=high.launch.pushSeconds,
        'Finish loading on the last stride without cutting the push');
      assert.ok(!board.turnDuration && low.landingHeading!==undefined,'Face across the table before landing');
      let priorYaw;
      for(let j=0;j/120<low.flightSeconds;j++) {
        const yaw=catMotionSample(legs,ground.duration+j/120).heading;
        if(j) {
          const change=yaw-priorYaw;
          assert.ok(Math.abs(Math.atan2(Math.sin(change),Math.cos(change)))*120<=4.001,'Smooth airborne orientation');
        }
        priorYaw=yaw;
      }
      let speed=0;
      for(let j=-24;j<=1;j++){
        const at=ground.duration+j/120;
        const p=catMotionSample(legs,at).position,q=catMotionSample(legs,at-1/120).position;
        const v=Math.hypot(p[0]-q[0],p[2]-q[2])*120;
        assert.ok(v>1.75 && v>=speed-.01,'braking before launch '+j+' '+v);
        speed=v;
        if(j>=0)for(const k of [0,2])assert.ok(Math.abs((p[k]-q[k])*120-velocity[k]*scenePerMetre)<.025);
      }
      const ready=catMotionSample(legs,ground.duration+low.duration+board.duration+.1);
      assert.ok(pathLength([ready.position,high.path[0]])<1e-8,'gathers on the table before the high climb');
    }
  }
  for (const fps of [30,60,120]) {
    play(demo,route.beats[0].native,fps,line===stroke?'guide':'reversal');
    if(fast && line===stroke)play(demo,route.beats[0].native,fps,'guide',true);
  }
}
console.log('Drawn trail reached table and shelf, with validated jumps, path continuity and no save edits.');
