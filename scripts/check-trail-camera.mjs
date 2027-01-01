import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { TRAIL_CAMERA_WALLS, TRAIL_WALL_SCALE, APARTMENT_CAMERA_WALLS, APARTMENT_LOW_WALLS, APARTMENT_ORIGIN, TRAIL_ZOOM, apartmentOffset, decorationFocus, fitApartment, roomOffset, switchApartmentView, trailCameraAt, trailCameraLift } = load('@/utils/apartment-world');
const { APARTMENT_ZOOM, apartmentFrame } = load('@/utils/room-camera');
assert.ok(TRAIL_ZOOM >= 1.2 * APARTMENT_ZOOM, 'frame the cat more tightly during playback');
const { trailLens } = load('@/utils/cat-trail/apartment-trail');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { elevation, FLOOR_Y, projectWorld, ROOM_SPAN } = load('@/utils/native-room-geometry');
const { actorInView, apartmentGroundY, approachCameraPitch, configureRoomCamera, ROOM_CAMERA_DISTANCE, sideFrameY, unprojectApartmentFloor, zoomApartmentFrame } = load('@/utils/native-room-camera');
const { roomPitch, hairpinLift, followTurnYaw, needsFurnitureCull, effectInView, advanceInkFrame, cameraLift, HIDDEN_HOUSEHOLD_POSITION, sideViewObstacles, sideViewClearance, stepInkCamera, trackSideTilt, trailLoopAngle, trailSideBase } = load('@/utils/native-room-camera');

{
  let state = { frames: 0 };
  const shown = [];
  for (const view of ['bath', 'bath', 'bath', 'bath', 'office', 'office', 'kids', 'kids', 'overview', 'overview', 'overview', undefined, 'bath']) {
    const next = advanceInkFrame(state, view);
    if (next !== state && next.frames === 3) shown.push(next.view);
    state = next;
  }
  assert.deepEqual(shown, ['bath', 'overview']);
  assert.equal(state.frames, 1, 'reopening the trail waits for a new frame');
  console.log('Verified rapid room changes discard unpresented marker layers.');
}

// A wall behind the flag used to pin the lens almost vertically
// through the whole result screen. Release only the running clearance.
for (const hz of [20,30,60,120]) {
  const cat = [.595,FLOOR_Y,-2.829];
  const walls = APARTMENT_CAMERA_WALLS;
  let tilt = {lift:0,release:0};
  for (let frame=0;frame<hz;frame++) {
    tilt = trackSideTilt(tilt,sideViewClearance(walls,cat,tilt.lift,1/hz),1/hz);
  }
  assert.ok(roomPitch(tilt.lift)>87*Math.PI/180,'missed the running paw');
  for (let frame=0;frame<hz;frame++) {
    const target = sideViewClearance(walls,cat,tilt.lift,1/hz,undefined,0,undefined,-Math.PI/2);
    tilt = trackSideTilt(tilt,target,1/hz);
    assert.ok(FLOOR_Y+(.214-.12)*Math.SQRT2*Math.tan(roomPitch(tilt.lift))>1.216,'resting paw behind trim');
  }
  assert.ok(roomPitch(tilt.lift)<85*Math.PI/180,'held the sprint lift at the flag');
}

// The recess now has a separate panel. Check the wider sill as well as
// the trim. All other changes are vertical, limited to posts and risers.
assert.equal(TRAIL_CAMERA_WALLS.length, APARTMENT_CAMERA_WALLS.length);
const { wallHeight, cutawayStops } = load('@/utils/apartment-walls');
const facade = cutawayStops(PLAN_ROOMS[0], true).filter(c => c.target === 'trail');
assert.equal(facade.length, 1);
assert.equal(facade[0].mesh, 'Cut-trail');
const loweredTrim = FLOOR_Y + (2.823 - FLOOR_Y) * wallHeight(0, 2);
let lowered = 0;
let trimmed = 0;
let caps = 0;
for (let i=0; i<TRAIL_CAMERA_WALLS.length; i++) {
  const full = APARTMENT_CAMERA_WALLS[i], live = TRAIL_CAMERA_WALLS[i];
  if (full === live) continue;
  if (TRAIL_CAMERA_WALLS[i-i%5+4] === loweredTrim) {
    if (i%5 === 4) {
      assert.equal(full, 2.823);
      trimmed++;
    } else assert.ok(Math.abs(live - full - (i%5 < 2 ? -.007 : .007)) < 1e-6);
    continue;
  }
  assert.equal(i%5, 4);
  if (full === .29) {
    assert.equal(live,.087);
    assert.ok(FLOOR_Y + (full-FLOOR_Y)*TRAIL_WALL_SCALE <= live);
    caps++;
    continue;
  }
  assert.ok(full === .832 || (full >= 1.216 && full < 2.8));
  assert.equal(live, FLOOR_Y+(full-FLOOR_Y)*TRAIL_WALL_SCALE);
  lowered++;
}
assert.equal(lowered, 9 + 9 + 8 + 1); // partitions, risers, door linings and cabinet
assert.equal(trimmed, 1);
assert.equal(caps, 1);

// The bedroom wallpaper continues past the end of the exterior
// shell. From the kids' room a retreating cat passes behind that tip.
for (const hz of [20,24,30,60,120]) {
  const cat = [-4.55,FLOOR_Y,-3.20], yaw = .39;
  let lift=0;
  for (let i=0;i<hz/2;i++)
    lift=sideViewClearance(TRAIL_CAMERA_WALLS,cat,lift,1/hz,undefined,.28,undefined,undefined,0,yaw);
  const reach=(-2.658-cat[0])/Math.sin(Math.PI/4+yaw);
  assert.ok(cat[2]+reach*Math.cos(Math.PI/4+yaw)<-2.342);
  assert.ok(FLOOR_Y+reach*Math.tan(roomPitch(lift))>2.823,'bedroom wallpaper hid the runner');
}

// Sprint diagonally past the tip. The nose crosses the edge before
// the centre, with only a few frames available to lift the camera.
for (const hz of [20,24,30,60,120]) {
  let follow, tilt={lift:.28,release:0}, checked=0;
  const yaw=.68, angle=Math.PI/4+yaw;
  for (let frame=0;frame<=hz*.65;frame++) {
    const t=frame/hz, cat=[-3.52-1.5*t,FLOOR_Y,-1.14-3.08*t];
    follow=trailCameraAt(follow,16,{x:0,y:0,scale:1},cat,370,464,1/hz,false,true);
    tilt=trackSideTilt(tilt,sideViewClearance(TRAIL_CAMERA_WALLS,cat,tilt.lift,1/hz,follow,.28,undefined,undefined,0,yaw),1/hz);
    const reach=(-2.658-(cat[0]-.13))/Math.sin(angle);
    if (cat[2]-.26+reach*Math.cos(angle)>-2.342) continue;
    checked++;
    assert.ok(FLOOR_Y+reach*Math.tan(roomPitch(tilt.lift))>2.823,`runner hidden by panel at ${hz} Hz, ${t}s`);
  }
  assert.ok(checked);
}

// Only recurrent departures need a raised starting angle. Keep the
// default side view on a straight, a single out-and-back or a tiny kink.
for (const axis of [0, 2]) {
  const base = (...steps) => trailSideBase([], steps.map(d =>
    axis === 0 ? [d, FLOOR_Y, 0] : [0, FLOOR_Y, d]), [0, 0, 0], 16);
  assert.equal(base(), 0);
  assert.equal(base(0, -2, -4), 0);
  assert.equal(base(0, -2, 0), 0);
  assert.equal(base(0, -2, -1.6, -4), 0);
  const repeated = base(0, -2, 0, -2);
  assert.ok(repeated > .24 && repeated <= .28);
}

// The run can head along either room axis. Check both the screen
// width of the stride and the actual ray past a post and a walker.
for (const sign of [-1, 1]) {
  const cat = [1.4, FLOOR_Y, -3.2];
  const away = sign < 0 ? [-1, FLOOR_Y, -3.2] : [1.4, FLOOR_Y, -5.6];
  const { yaw, lift } = trailLoopAngle([cat, away, cat, away]);
  assert.ok(yaw*sign > .28 && Math.abs(yaw) <= .32);
  assert.equal(trailLoopAngle([cat, away, cat]).yaw, 0);
  const lens = trailCameraAt(undefined, 20, {x:0,y:0,scale:1}, cat, 390, 460, 0, true);
  const ground = apartmentGroundY(390,460,lens.frame.scale);
  for (const weight of [0, .25, .5, .75, 1]) {
    const angle = yaw*weight;
    let eye, aim;
    configureRoomCamera({setProjection() {}, lookAt(e,a) { eye=e; aim=a; }},
      390/460, lens.frame, 390, ground, undefined, lift, angle);
    const x = Math.sin(Math.PI/4+angle), z = Math.cos(Math.PI/4+angle);
    close((eye[0]-aim[0])*z-(eye[2]-aim[2])*x,0);
    close((aim[0]-cat[0])*z-(aim[2]-cat[2])*x,0);
    close(Math.hypot(...eye.map((v,i)=>v-aim[i])), ROOM_CAMERA_DISTANCE);
    if (weight === 1) assert.ok((sign < 0 ? z : x) > .88, 'shortened side stride');
    const px = cat[0]+x, pz = cat[2]+z;
    const post = [px-.08, pz-.08, px+.08, pz+.08, 2.2];
    for (const [faces, people] of [[post, []], [[], [[px,FLOOR_Y,pz]]]]) {
      let pitch = lift;
      for (let i=0;i<30;i++) pitch=sideViewClearance(faces,cat,pitch,1/30,undefined,lift,people,undefined,0,angle);
      assert.ok(Math.tan(roomPitch(pitch)) > (faces.length ? 2.2 : 1.78), 'obstruction on the new ray');
    }
  }
}

// The return leg can run along the opposite axis to the one that set
// the loop bearing. Recover the diagonal without a cut, in either direction.
for (const hz of [20,30,60,120]) for (const sign of [-1,1]) for (const direction of [-1,1]) {
  const base = sign*.32, stride = {sampleX:0,sampleZ:0,strideX:0,strideZ:0};
  stride[sign<0 ? 'strideZ' : 'strideX'] = direction*.22;
  let yaw = base;
  for (let frame=0; frame<hz*.6; frame++) {
    const next = followTurnYaw(yaw,base,0,1/hz,stride);
    assert.ok(Math.abs(next-yaw)<=1/hz+.0002 && Math.abs(next)<=Math.abs(yaw));
    yaw=next;
  }
  assert.ok(Math.abs(yaw)<.04,'end-on leg stayed foreshortened');
  close(followTurnYaw(base,base,0,1/hz,{...stride,strideX:0,strideZ:0}),base);
  // A turn towards the diagonal should already open the view before
  // the shoulders line up with the lens, in either half of the eight.
  const approach = Math.PI/4 - sign*1.35;
  const coming = { ...stride, bend: sign*.18,
    sampleX: direction*.23*Math.sin(approach), sampleZ: direction*.23*Math.cos(approach),
    strideX: 0, strideZ: 0 };
  const counter = followTurnYaw(0,base,0,1/hz,coming);
  assert.ok(counter*sign<0 && Math.abs(counter)<=1/hz,'panned with the shoulders into the crossing');
  assert.ok(Math.abs(counter)<.6/hz,'full-speed pan before reaching the doorway');
  if (direction<0) assert.ok(Math.abs(counter)<.2/hz,'swung behind the tail too early');
}

// A quarter turn across the door briefly loses speed before the long
// retreat. Hold the flank through that dip instead of panning back.
for (const sign of [-1,1]) for (const hz of [20,24,30,60,120]) {
  const x = -.04, z = -.12;
  const stride = {sampleX:sign>0 ? x : z, sampleZ:sign>0 ? z : x,
    strideX:0, strideZ:0, bend:-sign*.25, awayStride:.05};
  const previous = sign*.23;
  close(followTurnYaw(previous,-sign*.06,0,1/hz,stride),previous);
}

// A close loop should leave space ahead on either straight. The stride
// used to anticipate a bend must not shift a stationary or reduced view.
for (const fps of [20,30,60,120]) for (const sign of [-1,1]) {
  const lens = {x:0,y:0,scale:1};
  let view;
  for (let i=0;i<=fps;i++) {
    const x = sign*3.4*i/fps;
    view = trailCameraAt(view,6,lens,[x,FLOOR_Y,0],390,460,1/fps,false,true);
    if (i===fps) {
      const ahead = sign*(view.x+view.leadX-x);
      assert.ok(ahead>0 && ahead<.25,'space left behind the runner');
    }
  }
  const reduced = trailCameraAt(view,6,lens,[0,FLOOR_Y,0],390,460,1/fps,true,true);
  close(reduced.leadX,0);
  close(reduced.leadZ,0);
}

// The long straight on the return to the kids' room can run straight
// away from the viewer, even after correcting for the loop bearing.
for (const hz of [20,30,60,120]) for (const sign of [-1,1]) {
  let view, yaw=0;
  for (let i=0;i<=hz;i++) {
    const t=i/hz, bias=sign*.025*Math.sin(t*17);
    const p=[-2.4*t+bias,FLOOR_Y,-2.4*t-bias];
    view=trailCameraAt(view,6,{x:0,y:0,scale:1},p,390,460,1/hz,false,true);
    const next=followTurnYaw(yaw,0,0,1/hz,view);
    assert.ok(Math.abs(next-yaw)<=1/hz+.0002);
    if (t>.65) assert.ok(Math.abs(next)>.27 && next*yaw>0,'tail obscured the return stride');
    yaw=next;
  }
}

// After leaving the door a straight retreat bends onto a diagonal.
// Keep opening the same side as the cat clears the jamb.
for (const hz of [20,24,30,60,120]) for (const sign of [-1,1]) {
  let view, yaw=-sign*.06;
  for (let i=0;i<=hz*1.35;i++) {
    const t=i/hz;
    const turn=Math.max(0,t-.65);
    const x=-1.38*turn, z=-3.2*t+.3*turn;
    const p=sign>0 ? [x,FLOOR_Y,z] : [z,FLOOR_Y,x];
    view=trailCameraAt(view,6,{x:0,y:0,scale:1},p,390,460,1/hz,false,true);
    const next=followTurnYaw(yaw,-sign*.06,0,1/hz,view);
    assert.ok(Math.abs(next-yaw)<=1/hz+.0002);
    if (turn>.05) assert.ok(next*sign>.2,'turned behind the cat at the door');
    if (turn>.55) assert.ok(next*sign>.52,'lost the side angle on the long diagonal');
    yaw=next;
  }
}

// A turn beginning across the doorway should open the view before the
// stride catches up with the shoulders. Do not lift on the opposite bend.
for (const sign of [-1,1]) for (const hz of [20,30,60,120]) {
  const cat = [0,FLOOR_Y,0];
  const stride = {x:0,z:0,closeLoop:true,strideX:sign>0 ? .2 : -.04,strideZ:sign>0 ? -.04 : .2};
  const pitch = bend => sideViewClearance([],cat,.28,1/hz,{...stride,bend});
  assert.ok(pitch(-sign*.21)>.28,'lost the shoulder while crossing the door');
  close(pitch(sign*.21),.28);
}

// The stride after the doorway can already face the lens while the
// current stride is still side-on. Test both axes and wrap across pi.
const { crossingLift } = load('@/utils/native-room-camera');
for (const hz of [20,30,60,120]) for (const sign of [-1,1]) for (const reverse of [0, Math.PI]) {
  const yaw = sign*.16, axis = Math.PI/4+yaw+reverse;
  const heading = axis-sign*.75;
  const predicted = crossingLift(heading,axis+sign*.25-2*Math.PI,yaw);
  close(predicted,1);
  close(crossingLift(heading,heading-sign*.70,yaw),0);
  close(crossingLift(heading,heading+sign*.05,yaw),0);
  // A fast approach should start lifting before the next heading
  // reaches the viewing axis, including across the angle wrap.
  assert.ok(crossingLift(axis-sign*1.05,axis-sign*.32,yaw)>.45);
  const cat = [0,FLOOR_Y,0], stride = {x:0,z:0,closeLoop:true};
  let lift = .28;
  for (let i=0;i<.35*hz;i++) {
    const next = sideViewClearance([],cat,lift,1/hz,stride,.28,undefined,undefined,0,yaw,predicted);
    assert.ok(next >= lift && next-lift <= 1.35/hz+1e-8);
    lift = next;
  }
  assert.ok(Math.sin(roomPitch(lift))>.87,'chest hidden by hips at the crossing');
  close(sideViewClearance([],cat,.28,1/hz,{...stride,finished:true},.28,undefined,undefined,0,yaw,predicted),.28);
}

// Only the last pass at a flag should reveal the braking paws.
for (const hz of [20,24,30,60,120]) for (const sign of [-1,1]) {
  let yaw=0;
  const flag=[0,FLOOR_Y,0], heading=sign===1 ? Math.PI : -Math.PI/2;
  for (let frame=0;frame<=hz;frame++) {
    const gap=1.1*(1-frame/hz);
    const stride={sampleX:gap,sampleZ:0,strideX:gap,strideZ:0};
    close(followTurnYaw(0,0,0,1/hz,stride,undefined,heading),0);
    const next=followTurnYaw(yaw,0,0,1/hz,stride,flag,heading);
    assert.ok(Math.abs(next-yaw)<=1/hz+.0002);
    yaw=next;
  }
  assert.ok(yaw*sign>.61,'flag still facing away from camera');
  close(followTurnYaw(yaw,yaw,0,1/hz),yaw);
}

// The return stride can already cross the diagonal while the pelvis
// still slides sideways. Do not pan back across the braced shoulder.
for (const hz of [20,24,30,60,120]) for (const sign of [-1,1]) {
  const x = sign > 0 ? -.05 : -.24, z = sign > 0 ? -.24 : -.05;
  const stride = {sampleX:x,sampleZ:z,strideX:0,strideZ:0,bend:.25*sign,awayStride:.2};
  let yaw = 0;
  for (let i=0;i<hz*.5;i++) {
    const next = followTurnYaw(yaw,0,sign*.40,1/hz,stride);
    assert.ok(Math.abs(next-yaw)<=1/hz+.0002);
    yaw = next;
  }
  assert.ok(yaw*sign>.37,'lost the sliding shoulder as the stride reversed');
}

// A tail-on sprint hides the hind steps. Give a sustained departure
// more depth without tilting on the first step or a quick reversal.
for (const hz of [20, 24, 30, 60, 120]) {
  let follow, tilt = { lift: 0, release: 0 };
  for (let frame=0; frame<=2.4*hz; frame++) {
    const time = frame/hz;
    const x = -2*Math.min(time,1.3);
    const cat = [x, FLOOR_Y, x];
    follow = trailCameraAt(follow, 16, {x:0,y:0,scale:1}, cat, 370, 464, 1/hz, false);
    const target = sideViewClearance([],cat,tilt.lift,1/hz,follow);
    tilt = trackSideTilt(tilt,target,1/hz);
    if (time < .25) assert.equal(tilt.lift,0,'tilted during a short reversal');
    if (time > 1.1 && time < 1.3)
      assert.ok(tilt.lift > .24 && tilt.lift <= .28,'lost the departing stride');
    if (time > 2.2) assert.equal(tilt.lift,0,'kept the stride lift at rest');
  }
}

// Look through a hard reversal before the hips hide the chest. The
// mirrored turn, crossing +/- pi and a low frame rate must work too.
for (const hz of [20,24,30,60,120]) for (const sign of [-1,1]) {
  const away = -Math.PI*.75;
  let lift = 0, tilt = {lift:0,release:0};
  for (let frame=0; frame<=2.4*hz; frame++) {
    const t = frame/hz;
    const heading = away + sign*(t-.4)*5.5;
    const bank = sign*.34;
    assert.equal(hairpinLift(0,heading,bank,2.4,1/hz),0,'bobbed on a normal bend');
    if (t <= .4) assert.equal(hairpinLift(0,heading+Math.PI,bank,Math.PI,1/hz),0,'tilted on an approaching turn');
    const target = sideViewClearance([], [0,FLOOR_Y,0], tilt.lift, 1/hz, undefined, 0, undefined, undefined, lift);
    tilt = trackSideTilt(tilt,target,1/hz);
    const previous = lift;
    lift = hairpinLift(lift,heading,bank,t<.55 ? Math.PI : 0,1/hz);
    assert.ok(lift-previous <= 1.651/hz,'snapped up in a single frame');
    if (Math.abs(t-.4) < .51/hz) {
      const pitch = roomPitch(tilt.lift);
      assert.ok(pitch > 48*Math.PI/180 && pitch < 54*Math.PI/180,'lost depth in a running U-turn');
    }
    if (t>2.2) assert.equal(tilt.lift,0,'held the lens after the cat straightened');
  }
}

// A side loop may ease into the reversal, without spinning the
// apartment across the next straight or changing the flag pose.
for (const hz of [20,30,60,120]) for (const sign of [-1,1]) {
  const base = -.32*sign;
  const facing = Math.PI/4+base-sign;
  assert.equal(hairpinLift(0,facing,sign*.34,2.9,1/hz,base),0);
  assert.ok(hairpinLift(0,facing,sign*.34,Math.PI,1/hz,base)>0,'lost the feet on a frontal retrace');
  let yaw = base, excursion = 0, last, passes = 0, changes = 0;
  const width=370, height=464, scale=1.98;
  for (let i=0;i<2*hz;i++) {
    const t=i/hz;
    const turn=sign*Math.max(0,.42-Math.abs(t-.3)*1.5);
    const next=followTurnYaw(yaw,base,turn,1/hz);
    const view={width,height,scale,x:sign*100*t,y:-35*t,sideYaw:next};
    if (yaw!==next) changes++;
    if (needsFurnitureCull(last,view)) { last=view; passes++; }
    // Both horizontal edges and the far corners must still fit inside
    // the cached list after a simultaneous pan and rotation.
    for (const sx of [-1,1]) for (const sy of [-1,1]) {
      const far=.5*(1+16/90);
      const x=(sx*(width*far+height*Math.abs(next))-view.x)/(width*scale);
      const y=(sy*height*far-view.y)/(width*scale);
      assert.ok(effectInView({left:x,right:x,top:y,bottom:y},last),'exposed an uncached corner');
    }
    assert.ok(Math.abs(next-yaw)<=1/hz+.0002);
    assert.ok(sign*(next-base)>=0 && Math.abs(next)<=.42);
    excursion=Math.max(excursion,Math.abs(next-base));
    yaw=next;
  }
  assert.ok(excursion>.13 && excursion<.22);
  assert.ok(passes<changes,'rescanned furniture on every tiny change in yaw');
  assert.ok(needsFurnitureCull(last,{...last,scale:scale+.001}));
  assert.ok(needsFurnitureCull(last,{...last,height:height+1}));
  if (sign===1) console.log('2 s side turn',hz,'Hz, yaw changes / furniture passes',changes,passes);
  close(yaw,base);
  close(followTurnYaw(yaw,yaw,0,1/hz),yaw);
}

// A replay from the bedroom flag accelerates diagonally into the
// bathroom recess. The outside forepaw reaches the trim before the root.
for (const hz of [20,24,30,60,120]) {
  const path = [[2.61,-4.21],[2.90,-4.40],[3.17,-4.59],[3.41,-4.75],
    [3.61,-4.89],[3.77,-5.01],[3.83,-5.18],[3.77,-5.35]];
  let follow, tilt = {lift:0,release:0}, full = {lift:0,release:0};
  for (let frame=0;frame<=hz*.7;frame++) {
    const sample = frame*10/hz, k = Math.min(6,Math.floor(sample));
    const [x,z] = path[k].map((v,i)=>v+(path[k+1][i]-v)*(sample-k));
    const cat = [x,FLOOR_Y,z];
    follow = trailCameraAt(follow,16,{x:0,y:0,scale:1},cat,370,464,1/hz,false);
    const target = sideViewClearance(TRAIL_CAMERA_WALLS,cat,tilt.lift,1/hz,follow);
    tilt = trackSideTilt(tilt,target,1/hz);
    full = trackSideTilt(full,sideViewClearance(APARTMENT_CAMERA_WALLS,cat,full.lift,1/hz,follow),1/hz);
    assert.ok(roomPitch(tilt.lift)<Math.PI/5, 'unnecessary overhead view in the recess');
    if (frame===Math.round(hz*.6)) {
      const near = 6.65-.158-2.5-3.93;
      assert.ok(.096+near*Math.SQRT2*Math.tan(roomPitch(full.lift))>2.823,'full recess hid forepaw at '+hz+' Hz');
      assert.ok(.096+(near-.007)*Math.SQRT2*Math.tan(roomPitch(tilt.lift))>loweredTrim,'sill hid forepaw at '+hz+' Hz');
    }
  }
  const flag = [.595,FLOOR_Y,-2.829];
  for (let frame=0;frame<hz;frame++) {
    const target = sideViewClearance(TRAIL_CAMERA_WALLS,flag,tilt.lift,1/hz,undefined,0,undefined,-Math.PI/2);
    tilt = trackSideTilt(tilt,target,1/hz);
  }
  const pitch = roomPitch(tilt.lift);
  assert.ok(pitch < Math.PI/3 && (.214-.12)*Math.SQRT2*Math.tan(pitch) > (1.216-FLOOR_Y)*TRAIL_WALL_SCALE,
    'flag must stay visible from the side at '+hz+' Hz');

  // Facing the partition at the end of the run used to trigger a
  // second, steep tilt just before the cat turned parallel to the wall.
  for (let frame=0;frame<=hz;frame++) {
    const p = [flag[0],FLOOR_Y,flag[2]-.9*(1-frame/hz)**2];
    const goal = sideViewClearance(TRAIL_CAMERA_WALLS,p,0,1/hz,{x:p[0],z:p[2]-.15});
    assert.equal(goal,0,'unnecessary lift on the last stride at '+hz+' Hz');
  }
  // A single lost sightline sample between the forepaw and the hips
  // must not lower a steep camera and immediately raise it again.
  const peak = {lift:1.26,release:0};
  const gap = trackSideTilt(peak,sideViewClearance([],flag,peak.lift,1/hz),1/hz);
  assert.equal(gap.lift,peak.lift);
  assert.equal(trackSideTilt(gap,peak.lift,1/hz).release,0);
}

// The extended figure eight ends 36 cm behind the fitted cabinet.
for (const hz of [20,24,30,60,120]) {
  const cat = [-6.545544,FLOOR_Y,1.223188];
  let tilt = {lift:1,release:0};
  for (let i=0;i<hz;i++) {
    const target = sideViewClearance(TRAIL_CAMERA_WALLS,cat,tilt.lift,1/hz,
      {x:cat[0],z:cat[2],finished:true,closeLoop:true},0,undefined,-Math.PI/2,0,-.52);
    tilt = trackSideTilt(tilt,target,1/hz);
  }
  assert.ok(roomPitch(tilt.lift)<45*Math.PI/180,'cabinet hid the final paw steps');
}

// Figure-eight approach to the kids' cabinet, sampled every 100 ms.
// The side view must not bob up and down halfway through the slide.
{
  const offset = apartmentOffset('kidsRoom');
  const arc = [[-6.08,-.85],[-6.10,-.52],[-6.13,-.23],[-6.17,.03],[-6.25,.27],
    [-6.39,.50],[-6.61,.65],[-6.85,.72],[-7.09,.68],[-7.32,.57],[-7.53,.42],[-7.70,.24],[-7.85,.03]];
  const path = arc.map(([x,z]) => [x-offset[0],FLOOR_Y,z-offset[2]]);
  const base = trailSideBase(APARTMENT_CAMERA_WALLS,path,offset,5.8);
  assert.ok(base > 0 && base <= .38);
  assert.equal(trailSideBase(APARTMENT_CAMERA_WALLS,path,offset,25),0);
  assert.equal(trailSideBase([],path,offset,5.8),0);
  for (const hz of [30,60,120]) {
    let follow, tilt = {lift:base,release:0};
    for (let i=0;i<(arc.length-1)*hz/10;i++) {
      const t=i*10/hz, k=Math.floor(t);
      const [x,z]=arc[k].map((v,j)=>v+(arc[k+1][j]-v)*(t-k));
      const cat=[x,FLOOR_Y,z];
      follow=trailCameraAt(follow,5.8,{x:0,y:0,scale:1},cat,370,465,1/hz,false);
      const target=sideViewClearance(APARTMENT_CAMERA_WALLS,cat,tilt.lift,1/hz,follow,base);
      tilt=trackSideTilt(tilt,target,1/hz);
      assert.ok(Math.abs(tilt.lift-base)<.025,'camera changed pitch during cabinet drift');
    }
    const tall = [-6,.1,-5,1,2.2];
    assert.ok(sideViewClearance(tall,[-6.2,FLOOR_Y,0],base,1/hz,undefined,base)>base);
  }
  console.log('Verified stable cabinet drift framing with live clearance for higher obstacles.');
}

function close(a, b, tolerance = 1e-7) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}, tolerance ${tolerance}`);
}

// Exercise the real Filament call boundary. A pan can change clipping even
// at constant zoom when a local room switches to a wide view.
function cameraProbe(width = 390) {
  const projections = [], poses = [];
  const camera = {
    setProjection(...args) { projections.push(args); },
    lookAt(...args) { poses.push(args); },
  };
  let projection;
  // Side clearance already includes the full pitch change. Only the
  // ordinary follow progress needs conversion through cameraLift.
  return { projections, poses, apply(frame, aspect = 1, groundY, lift = 0, topDown = false) {
    return this.applyPitch(frame, aspect, groundY, cameraLift(topDown, lift));
  }, applyPitch(frame, aspect, groundY, pitch) {
    projection = configureRoomCamera(camera, aspect, frame, width, groundY, projection, pitch);
    return poses.at(-1);
  } };
}
// Project a world point through Filament's actual pose and field of view,
// independently of the touch mapping. Include pans to non-origin rooms.
let rays = 0;
for (const [width, height] of [[288, 318], [390, 460], [768, 620]]) {
  const camera = cameraProbe(width);
  const rest = apartmentFrame(width, height);
  for (const { id } of PLAN_ROOMS) for (const overhead of [true, false]) {
    const fit = fitApartment(id, width, height, overhead);
    const stops = PLAN_ROOMS.map(({ id: room }) =>
      ({ id: room, ...roomOffset(id, room, width * rest.scale, overhead) }));
    const change = frame => switchApartmentView(id, frame, width, height, overhead, fit, stops);
    assert.deepEqual(change(fitApartment(id, width, height, !overhead)), fit);
    for (const stop of stops) {
      const old = roomOffset(id, stop.id, width * rest.scale, !overhead);
      const current = change({ x: old.x, y: old.y + rest.y, scale: rest.scale });
      close(current.x, stop.x);
      close(current.y, stop.y + rest.y);
      assert.equal(decorationFocus(id, current, width, height, overhead), stop.id);
      for (const frame of [current, fit, { x: (current.x + fit.x) / 2, y: (current.y + fit.y) / 2, scale: (current.scale + fit.scale) / 2 }]) {
        const offset = roomOffset(APARTMENT_ORIGIN, id, width * frame.scale);
        const ground = apartmentGroundY(width, height, frame.scale);
        const lens = { ...frame, x: frame.x + offset.x, y: offset.y + (overhead ? sideFrameY(frame.y, ground) : frame.y) };
        const [eye, aim] = camera.apply(lens, width / height, ground, 0, overhead);
        const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE;
        const cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
        const [hx, hy, hz] = HIDDEN_HOUSEHOLD_POSITION;
        const hiddenDepth = (eye[0] - hx + eye[2] - hz) * Math.SQRT1_2 * cos + (eye[1] - hy) * sin;
        assert.ok(hiddenDepth - 3 > camera.projections.at(-1)[3], 'parked residents and held props clear the far plane');
        if (overhead) close(sin, Math.sin(74 * Math.PI / 180));
        const [cx, , cz] = apartmentOffset(stop.id);
        const [ox, , oz] = apartmentOffset(id);
        for (const delta of [-.8, 0, .8]) {
          const x = cx + delta, z = cz - .4 * delta;
          const along = (x - eye[0] + z - eye[2]) * Math.SQRT1_2;
          const dy = FLOOR_Y - eye[1], depth = -along * cos - dy * sin;
          const [fov, , near, far] = camera.projections.at(-1);
          assert.ok(depth > near && depth < far);
          const scale = height / (2 * depth * Math.tan(fov * Math.PI / 360));
          const px = width / 2 + (x - eye[0] - z + eye[2]) * Math.SQRT1_2 * scale;
          const py = height / 2 + (along * sin - dy * cos) * scale;
          const touch = unprojectApartmentFloor(px, py, frame, width, height, overhead);
          close(touch[0], x - ox);
          close(touch[2], z - oz);
          rays++;
        }
      }
    }
  }
}
console.log(`Verified ${rays} floor taps through both camera angles, seven rooms, three screen sizes and three zoom levels.`);
for (const fps of [15, 30, 60, 120]) {
  let pitch = 0;
  for (const target of [1, 0, 1]) {
    for (let i = 0; i < Math.ceil(.15 * fps); i++) {
      const prior = pitch;
      pitch = approachCameraPitch(prior, target, 1 / fps);
      assert.ok(Math.abs(pitch - prior) <= 1 / (.15 * fps) + 1e-8);
      assert.ok(Math.abs(target - pitch) <= Math.abs(target - prior));
    }
    close(pitch, target);
  }
}
close(approachCameraPitch(approachCameraPitch(.5, 1, .05), 0, .05), .5);
// Switch the fitted trail view and reverse before it has settled. The
// destination arrows cannot appear while the room is still moving.
for (const fps of [15, 30, 60, 120]) {
  const views = [false,true].map(top => trailLens('office', 370, 464, true, 370, 'office', top));
  const frames = views.map(({ x, y, zoom }) => ({ x, y, scale: zoom }));
  let pose = { ...frames[0], chaseLift: 0, inkProgress: 1, inkView: 'side' }, ink = { view: 'side', frames: 3 };
  for (const [index,goal] of [1,0,1].entries()) {
    const ticks = index === 0 ? Math.ceil(fps*.06) : Math.ceil(fps*.15)+3;
    for (let tick = 0; tick < ticks; tick++) {
      const view = goal ? 'above' : 'side';
      const move = stepInkCamera(pose, frames[goal], goal, view, 1/fps);
      const pitch = move?.pitch ?? goal;
      const next = move?.frame ?? frames[goal];
      for (const key of ['x','y','scale']) close(next[key], frames[0][key]*(1-pitch)+frames[1][key]*pitch);
      ink = advanceInkFrame(ink, view, !move);
      if (pitch !== goal) assert.equal(ink.frames, 0);
      pose = { ...next, chaseLift: pitch, inkView: view, inkProgress: move?.progress ?? 1 };
    }
    if (index > 0) assert.equal(ink.frames, 3);
  }
}
// Tilt up, back down, and reverse halfway, as fast taps do. The floor point in
// focus must hold its pixel on every frame, and neither end may add a jump.
const sidePitch = Math.asin(elevation);
let tilts = 0;
for (const [width, height] of [[288, 318], [390, 460], [716, 620]]) {
  const rest = apartmentFrame(width, height);
  for (const manual of [undefined, { x: 0, y: 60, scale: 1 }, { x: 25, y: -60, scale: 1.4 }]) for (const pan of [0, -140, 95]) {
    const base = { x: 33, y: rest.y + pan, scale: rest.scale };
    const frame = zoomApartmentFrame(base, manual);
    const ground = apartmentGroundY(width, height, frame.scale) + (manual?.y ?? 0);
    // Where the resting side view meets the floor plane of the camera target.
    const units = -ROOM_SPAN / (width * frame.scale), across = frame.x * units * Math.SQRT1_2;
    const along = (frame.y - ground) * units * Math.SQRT1_2 / Math.sin(sidePitch);
    const focus = [across + along, .9, along - across];
    const points = [focus, [focus[0] + 1.5, FLOOR_Y, focus[2] - 1], [focus[0] - 1.5, 1.8, focus[2] + 2]];
    const view = lift => {
      let eye, aim, fov;
      configureRoomCamera({ setProjection(angle) { fov = angle; }, lookAt(from, to) { eye = from; aim = to; } },
        width / height, frame, width, ground, undefined, lift);
      const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE, cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
      return { sin, pixels: points.map(p => {
        const [dx, dy, dz] = p.map((v, i) => v - eye[i]);
        const near = (dx + dz) * Math.SQRT1_2, depth = -near * cos - dy * sin;
        const scale = height / (2 * depth * Math.tan(fov * Math.PI / 360));
        return [width / 2 + (dx - dz) * Math.SQRT1_2 * scale, height / 2 + (near * sin - dy * cos) * scale];
      }) };
    };
    const shift = (a, b) => Math.max(...a.pixels.map((p, i) => Math.hypot(p[0] - b.pixels[i][0], p[1] - b.pixels[i][1])));
    close(view(0).sin, Math.sin(sidePitch));
    close(view(1).sin, Math.sin(74 * Math.PI / 180));
    for (const [end, inside] of [[0, 1e-6], [1, 1 - 1e-6], [1, 1 + 1e-6]])
      assert.ok(shift(view(end), view(inside)) < .001, `${width} px jumps ${shift(view(end), view(inside))} at ${end}`);
    for (const fps of [30, 60, 120]) {
      let lift = 0, last = view(0);
      const smooth = Math.max(...Array.from({ length: 100 }, (_, i) => shift(view(i / 100), view((i + 1) / 100)))) * 100;
      for (const target of [1, 0, .5, 0, 1]) while (lift !== target) {
        const prior = lift;
        lift = approachCameraPitch(prior, target, 1 / fps);
        const next = view(lift);
        close(next.pixels[0][0], width / 2);
        close(next.pixels[0][1], height / 2 + ground);
        assert.ok(shift(last, next) <= smooth * Math.abs(lift - prior) * 1.05 + .001, `${width} px, uneven step into ${lift}`);
        last = next;
        tilts++;
      }
    }
  }
}
console.log(`Verified ${tilts} tilt frames without a jump at either end, on three screen sizes with vertical pans.`);
const pan = cameraProbe();
for (const x of [0, 1, 2, 0]) pan.apply({ x, y: 0, scale: 1 });
assert.deepEqual(pan.projections.map(p => p[3] - ROOM_CAMERA_DISTANCE), [8, 16, 8]);
assert.equal(pan.poses.length, 4);
assert.notDeepEqual(pan.poses[1], pan.poses[2]);
const zoomed = { x: 4, y: -7, scale: 2 };
pan.apply(zoomed);
pan.apply(zoomed, .8);
pan.apply(zoomed, .8, 0);
pan.apply(zoomed, .8, 10);
assert.equal(pan.projections.length, 6, 'zoom, aspect and clipping each invalidate the projection');
assert.notDeepEqual(pan.poses.at(-1), pan.poses.at(-2), 'ground height still changes the view');
const replacement = cameraProbe();
replacement.apply(zoomed, .8, 10);
assert.deepEqual(replacement.projections, pan.projections.slice(-1), 'a new camera receives its own projection');

// Sample identical times at every refresh rate. Repeated passes through the
// same point must track the current stride even when the route ends there.
function loop(start, t) {
  const phase = t % 6;
  const angle = Math.PI / 2 * Math.min(phase, 4);
  const reverse = Math.max(0, 1 - Math.abs(phase - 5));
  return [start[0] + Math.sin(angle) * 1.4 + reverse * 2.8,
    FLOOR_Y + Math.sin(angle) ** 2, start[2] + (1 - Math.cos(angle)) * .7];
}

// The tighter side lens is for flat loops. It must leave the same
// world-space pan, comfortable clearance for an outstretched paw and
// tail, and an uninterrupted pose when the player presses Replay.
for (const fps of [20, 30, 60, 120]) for (const [width, height] of [[288,318],[390,460],[768,620]]) {
  const centre = apartmentOffset('bedroom');
  const lens = {x: 0, y: 0, scale: 1};
  let detail, normal;
  for (let i=0; i<=6*fps; i++) {
    const p = loop(centre, i/fps);
    p[1] = FLOOR_Y;
    const before = detail;
    detail = trailCameraAt(detail, 6, lens, p, width, height, 1/fps, false, true);
    normal = trailCameraAt(normal, 6, lens, p, width, height, 1/fps, false);
    close(normal.x, detail.x);
    close(normal.z, detail.z);
    if (i/fps < .55) continue;
    const shortSide = Math.min(width, height);
    const visibleSpan = ROOM_SPAN * shortSide / (width * detail.frame.scale);
    assert.ok(visibleSpan >= 3 && visibleSpan < 3.1, 'keep the whole pose and paw detail in the loop view');
    close(detail.frame.scale,before.frame.scale);
    const lag = Math.hypot(p[0]-detail.x-detail.leadX,p[2]-detail.z-detail.leadZ);
    assert.ok(lag < .28, 'close loop lost its runner');
    assert.ok((lag + 1.2)*detail.frame.scale*width/ROOM_SPAN < .49*Math.min(width,height),
      'tail outside close loop');
  }
  const end = [detail.sampleX,FLOOR_Y,detail.sampleZ];
  const held = trailCameraAt(detail,'finished',lens,end,width,height,1/fps,false);
  assert.deepEqual(held.frame,detail.frame);
  close(sideViewClearance([],end,.28,1/fps,held),.28);
  // From a settled flag, leave some of the first push visible on screen.
  // A delay before the first step should not change the takeoff.
  const flag = trailCameraAt(undefined,'finished',lens,end,width,height,1/fps,false,true);
  let launch = flag, visible = 0;
  for (let i=0;i<fps;i++) {
    const distance = Math.max(0,i/fps-.25)*1.6;
    const p = [end[0],FLOOR_Y,end[2]-distance];
    launch = trailCameraAt(launch,6,lens,p,width,height,1/fps,false,true);
    if (!distance) assert.deepEqual(launch.frame,flag.frame);
    const lag = p[2]-launch.z-launch.leadZ;
    if (distance<.4) visible=Math.max(visible,-lag);
    assert.ok(Math.abs(lag)<.25,'lost the first stride after replay');
  }
  assert.ok(visible>.12 && launch.leadZ<-.1,'replay should show the push before leading the runner');
  for (const sign of [-1,1]) {
    const strideX=end[0]+sign*.15, strideZ=end[2]+sign*.15;
    let pitch=.28;
    for(let i=0;i<fps*.36;i++)
      pitch=sideViewClearance([],end,pitch,1/fps,{...detail,strideX,strideZ});
    close(pitch,.58);
    close(sideViewClearance([],end,.28,1/fps,{...detail,strideX,strideZ:end[2]-sign*.15}),.28);
  }
  let angle=.28, lift=0;
  for (let i=0;i<.2*fps;i++) {
    lift=hairpinLift(lift,-Math.PI*.75-.6,.34,2.65,1/fps);
    angle=sideViewClearance([],end,angle,1/fps,detail,.28,undefined,undefined,lift);
  }
  assert.ok(angle>.37 && angle<.47,'lost a short rear-on turn above the loop baseline');
  const resumed = trailCameraAt(held,6,lens,end,width,height,0,false,true);
  assert.deepEqual(resumed.frame,held.frame);
  const overhead = trailCameraAt(resumed,6,lens,end,width,height,1/fps,false,false);
  close(overhead.frame.scale,resumed.frame.scale - 1/fps);
  const reduced = trailCameraAt(undefined,6,lens,end,width,height,1/fps,true,true);
  close(reduced.frame.scale,TRAIL_ZOOM);
}

let frames = 0, maxDifference = 0;
for (const [width, height] of [[288, 318], [390, 460], [768, 620]]) {
  for (const { id } of PLAN_ROOMS) {
    const start = apartmentOffset(id);
    for (const overview of [true, false]) {
      const { x, y, zoom } = trailLens(id, width, height, overview, width);
      const shift = roomOffset(APARTMENT_ORIGIN, id, width * zoom);
      const lens = { x: x + shift.x, y: y + shift.y, scale: zoom };
      const samples = [];
      for (const fps of [30, 60, 120]) {
        const camera = cameraProbe(width);
        let state = trailCameraAt(undefined, 6, lens, start, width, height, 0, false);
        close(trailCameraLift(state), 0);
        close(state.frame.scale, lens.scale);
        close(state.frame.x, lens.x);
        close(state.frame.y, lens.y);
        for (let i = 1; i <= 6 * fps; i++) {
          const t = i / fps, cat = loop(start, t), previous = state;
          state = trailCameraAt(previous, 6, lens, cat, width, height, 1 / fps, false);
          frames++;
          const frame = state.frame;
          assert.ok(actorInView(cat, 1, { ...frame, width, height }));
          // Check the drawn perspective, independently of the wider culling
          // bounds. A tilted camera must still frame the cat during push-in.
          const lift = trailCameraLift(state);
          assert.ok(lift >= trailCameraLift(previous) && lift <= 1);
          const [eye, aim] = camera.apply(frame, width / height, apartmentGroundY(width, height, frame.scale), lift);
          const [dx, dy, dz] = cat.map((v, k) => v - eye[k]);
          const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE;
          const cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
          const along = (dx + dz) * Math.SQRT1_2;
          const depth = -along * cos - dy * sin;
          const [fov, aspect, near, far] = camera.projections.at(-1);
          const half = depth * Math.tan(fov * Math.PI / 360);
          assert.ok(depth > near && depth < far);
          assert.ok(Math.abs(dx - dz) * Math.SQRT1_2 < half * aspect);
          assert.ok(Math.abs(dy * cos - along * sin) < half);
          assert.ok(frame.scale >= previous.frame.scale && frame.scale <= TRAIL_ZOOM);
          if (overview && t <= .5) {
            const change = Math.log(frame.scale / previous.frame.scale);
            const total = Math.log(TRAIL_ZOOM / lens.scale);
            assert.ok(change <= 1.5 * total / (.45 * fps) + 1e-8, 'abrupt overview zoom');
          }
          if (i === 1) assert.ok(frame.scale > lens.scale, 'tracking starts on the first stride');
          if (t >= .5) {
            assert.equal(lift, 1);
            assert.equal(frame.scale, TRAIL_ZOOM);
            assert.ok(Math.hypot(cat[0] - state.x, cat[2] - state.z) < .28, 'bounded lag through U-turns');
            const step = Math.hypot(frame.x - previous.frame.x, frame.y - previous.frame.y);
            assert.ok(step * fps < width * .42, 'continuous movement through corners');
          }
          if (i % (fps / 30)) continue;
          if (fps === 30) samples.push(frame);
          else {
            const reference = samples[i * 30 / fps - 1];
            close(frame.scale, reference.scale);
            maxDifference = Math.max(maxDifference, Math.hypot(frame.x - reference.x, frame.y - reference.y));
          }
        }
        const held = trailCameraAt(state, 'finished', lens, start, width, height, 1 / fps, false);
        assert.deepEqual(held.frame, state.frame);
        assert.equal(trailCameraAt(held, 'finished', lens, [8, 0, 9], width, height, 1, false), held);
        assert.equal(trailCameraAt(held, 'drawing', lens, start, width, height, 1 / fps, false), undefined);
        const replay = trailCameraAt(held, 6, lens, [held.sampleX,FLOOR_Y,held.sampleZ], width, height, 0, false);
        close(replay.frame.scale, held.frame.scale);
        close(replay.frame.x, held.frame.x);
        close(replay.frame.y, held.frame.y);
      }
    }
  }
}
assert.ok(maxDifference < .1, 'subpixel agreement across 30/60/120 fps');

// The camera reads only the current point, including while crossing the
// apartment origin. Hold height steady through jumps and resize on arrival.
const fit = fitApartment(APARTMENT_ORIGIN, 390, 460);
const step = (state, cat, dt, reduced = false, phase = 100) =>
  trailCameraAt(state, phase, fit, cat, 390, 460, dt, reduced);

// Cross-sections of the six-room run in scene metres. Test the actual eye
// ray from the spine against the near face, including the fixed shell below
// the moving cutaways. Repeat on the other axis and in both directions.
const sightlines = [
  // name, x, z, gap to face, depth, bottom, top
  ['sofa arm', 6.18, 3.306, .194, .26, .16, .943],
  ['office half-wall', -2.82, 7.67, .205, .23, .06, 1.216],
  ['island worktop', -.53, 6.35, .185, 1.07, .907, .973],
  ['refrigerator', .33, 3.49, .754, .91, .14, 2.365],
  ['extractor hood', -2.78, 2.97, 1.6, .65, 1.59, 1.86],
];
for (const [label, x, z, gap, depth, bottom, top] of sightlines) {
  for (const axis of [0, 2]) for (const direction of [-1, 1]) {
    const camera = cameraProbe();
    let state, obscured = 0;
    for (let i = 0; i <= 60; i++) {
      const cat = [x, FLOOR_Y, z];
      cat[2 - axis] += direction * (i / 60 - .5) * 2;
      state = step(state, cat, 1 / 60, i === 0);
      const ground = apartmentGroundY(390, 460, state.frame.scale);
      const [eye, aim] = camera.apply(state.frame, 390 / 460, ground, trailCameraLift(state));
      const [ordinary, normalAim] = camera.apply(state.frame, 390 / 460, ground);
      // The aim follows the pitch, so that the floor in focus keeps its pixel.
      const units = 390 * state.frame.scale / ROOM_SPAN;
      const down = p => (p[0] + p[2]) * Math.SQRT1_2 * (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE
        - p[1] * (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
      const rise = (.9 - normalAim[1]) / Math.cos(sidePitch), run = -rise * elevation * Math.SQRT1_2;
      const focus = [normalAim[0] + run, .9, normalAim[2] + run];
      close(-rise * units, ground);
      close(down(focus.map((v, k) => v - aim[k])) * units, ground, .1);
      close(Math.hypot(...eye.map((v, k) => v - aim[k])), ROOM_CAMERA_DISTANCE);
      close(eye[0] - aim[0], eye[2] - aim[2]);
      const height = (p, distance = gap) => .27 + distance * (p[1] - .27) / (p[axis] - cat[axis]);
      if (height(ordinary, gap + depth) >= bottom && height(ordinary) <= top) obscured++;
      assert.ok(height(eye) > top, label + ' blocks the cat');
      if (label === 'office half-wall') {
        const [raised] = camera.apply(state.frame, 390 / 460, ground, trailCameraLift(state), true);
        for (const p of [eye, raised]) {
          for (const [part, y, clearance] of [['paw', FLOOR_Y, .155], ['shoulder', .23, .137]]) {
            const rise = clearance * (p[1] - y) / (p[axis] - cat[axis] - (gap - clearance));
            assert.ok(y + rise > top, `${part} hidden by ${label} at ${clearance} m`);
          }
        }
      }
    }
    assert.ok(obscured > 30, label + ' must reproduce a prolonged obstruction');
    assert.equal(camera.projections.length, 1, 'pitch changes reuse the projection');
  }
}
console.log('Verified overhead spine visibility past the sofa, office partition, island, fridge and hood.');

// Sweep both walkers across the line of sight. A dog or a predicted
// future step must not tilt the camera on its own.
for (const hz of [30,60,120]) for (const index of [0,1]) {
  const cat = [0,FLOOR_Y,0], behind = [-1,FLOOR_Y,-1], near = [.68,FLOOR_Y,.68];
  const lanes = [behind,behind,near,near];
  let tilt = {lift:0,release:0};
  assert.equal(sideViewClearance([],cat,0,1/hz,undefined,0,lanes),0);
  for (let frame=0; frame<=2*hz; frame++) {
    const side = (frame/hz-1)*1.25;
    lanes[index] = [.68+side,FLOOR_Y,.68-side];
    const target = sideViewClearance([],cat,tilt.lift,1/hz,undefined,0,lanes);
    tilt = trackSideTilt(tilt,target,1/hz);
    if (Math.abs(side)<.16) assert.ok(.23+.75*Math.tan(roomPitch(tilt.lift))>1.85,'walker hides the cat');
  }
  for (let i=0; i<hz; i++) tilt = trackSideTilt(tilt,sideViewClearance([],cat,tilt.lift,1/hz),1/hz);
  close(tilt.lift,0);
}
console.log('Verified camera clearance for both foreground walkers.');

// On the kids' room replay the cat ran across a resident at full
// speed. The nose reaches the silhouette before the cat's centre.
for (const hz of [20,24,30,60,120]) for (const sign of [-1,1]) {
  const cat = [0,FLOOR_Y,0], stride = sign*3.5*.095*Math.SQRT1_2;
  const follow = {x:0,z:0,strideX:-stride,strideZ:stride,closeLoop:true};
  let tilt = {lift:.28,release:0};
  for (let i=0;i<=hz*.5;i++) {
    const across = (1.72-3.5*i/hz)*sign;
    const walker = [(1+across)*Math.SQRT1_2,FLOOR_Y,(1-across)*Math.SQRT1_2];
    const target = sideViewClearance([],cat,tilt.lift,1/hz,follow,.28,[walker]);
    tilt = trackSideTilt(tilt,target,1/hz);
    if (Math.abs(across)<.38) assert.ok(.23+.75*Math.tan(roomPitch(tilt.lift))>1.85,
      'runner hidden at '+hz+' Hz, gap '+across);
  }
}

// Only the shoulder overlaps at half a metre of horizontal separation.
{
  const cat = [0,FLOOR_Y,0];
  const pitchAt = side => {
    const person = [(1+side)*Math.SQRT1_2,FLOOR_Y,(1-side)*Math.SQRT1_2];
    let lift = 0;
    for (let frame=0;frame<30;frame++) lift = sideViewClearance([],cat,lift,1/30,undefined,0,[person]);
    return roomPitch(lift);
  };
  assert.ok(pitchAt(.52)<pitchAt(0)-.08 && .23+.75*Math.tan(pitchAt(.52))>1.5);
}

// At the same screen separation a cat entering the walker's shadow
// needs the full lead. Leaving it should already lower the lens.
for (const hz of [20,24,30,60,120]) for (const sign of [-1,1]) {
  const cat = [0,FLOOR_Y,0], person = [.6+.3*sign,FLOOR_Y,.6-.3*sign];
  const follow = { x: 0, z: 0, strideX: .12*sign, strideZ: -.12*sign };
  const goal = tracker => sideViewClearance([],cat,.8,1/hz,tracker,0,[person]);
  assert.ok(goal(follow)<.8,'continued climbing after passing a walker');
  assert.ok(goal({...follow,strideX:-follow.strideX,strideZ:-follow.strideZ})>.8,'lost approach clearance');
  assert.ok(goal({ x:0, z:0 })>.8,'lowered the lens at rest');
  assert.ok(sideViewClearance([],cat,.8,1/hz,follow,.95,[person])>.8,'ignored the wall behind a walker');
}

// The dog is low enough to pass farther away without a camera move.
// Check the closer crossing at a replay start, including a forecast
// point that stays in front of the lens after the dog has left.
for (const hz of [15,30,60,120]) {
  const cat=[0,FLOOR_Y,0], behind=[-1,FLOOR_Y,-1], dog=[.46,FLOOR_Y,.46];
  let lift=0;
  for (let frame=0;frame<hz/2;frame++)
    lift=sideViewClearance([],cat,lift,1/hz,undefined,0,[behind,behind,dog,dog]);
  assert.ok(.14+.44*Math.tan(roomPitch(lift))>.5,'dog hides the cat at launch');
  assert.equal(sideViewClearance([],cat,0,1/hz,undefined,0,[behind,behind,behind,dog]),0);
}

// The cutaway leaves a low stone sill on the east edge of the
// bathroom landing. Even during a fast approach the near paw should
// stay visible until the cat turns away from that edge.
for (const hz of [30,60,120]) {
  const edge = 8.3 - 2.5 - .165;
  let follow, tilt = {lift:0,release:0};
  for (let frame=0; frame<=hz; frame++) {
    const gap = .29 + 2.5*(1-frame/hz);
    const cat = [edge-gap,FLOOR_Y,.94];
    follow = trailCameraAt(follow,30,{x:0,y:0,scale:1},cat,370,465,1/hz,false);
    tilt = trackSideTilt(tilt,sideViewClearance(APARTMENT_CAMERA_WALLS,cat,tilt.lift,1/hz,follow),1/hz);
    if (gap<.4) {
      const pitch = roomPitch(tilt.lift);
      assert.ok(FLOOR_Y + (gap-.11)*Math.SQRT2*Math.tan(pitch) > .29, 'paw hidden by bathroom sill at '+hz+' Hz');
    }
  }
}
console.log('Verified side visibility along the bathroom sill.');

// Everything in the shell mesh above the low walls has to be known to the
// camera: three stepped returns and the linings of the four doors.
{
  const glb = readFileSync(new URL('../assets/3d/apartment.glb', import.meta.url));
  const size = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + size));
  const origin = PLAN_ROOMS.find(room => room.id === APARTMENT_ORIGIN);
  const tall = [];
  for (let i = 0; i < APARTMENT_LOW_WALLS.length; i += 5)
    if (APARTMENT_LOW_WALLS[i+4] > 1.25) tall.push(APARTMENT_LOW_WALLS.slice(i, i + 5));
  assert.equal(tall.length, 9 + 8);
  const reached = tall.map(() => 0);
  const { KIDS_CABINET: cabinet } = load('@/constants/apartment-layout');
  let cabinetTop = 0;
  for (const name of ['Base', 'Partitions', 'Cut-bedroom', 'Cut-kidsRoom', 'Cut-office']) {
    const node = gltf.nodes.find(node => node.name === name);
    for (const { attributes } of gltf.meshes[node.mesh].primitives) {
      const accessor = gltf.accessors[attributes.POSITION], view = gltf.bufferViews[accessor.bufferView];
      const start = 28 + size + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      for (let i = 0; i < accessor.count; i++) {
        const [x, y, z] = [0, 4, 8].map(k => glb.readFloatLE(start + i * (view.byteStride ?? 12) + k));
        if (x > cabinet[0]+.01 && x < cabinet[2]-.01 && z >= cabinet[1]-.001 && z <= cabinet[3] && y > .80) {
          assert.equal(name,'Partitions','worktop still fixed to the floor');
          cabinetTop = Math.max(cabinetTop,y);
        }
        if (y < 1.25) continue;
        const u = x - origin.x, v = z - origin.z;
        const over = tall.map((face, k) => [face, k]).filter(([[a, b, c, d, top]]) =>
          u > a - .006 && u < c + .006 && v > b - .006 && v < d + .006 && y < top + .002);
        assert.ok(over.length, `${name} has an unknown camera obstacle at ${x}, ${y}, ${z}`);
        for (const [, k] of over) reached[k] = Math.max(reached[k], y);
      }
    }
  }
  close(cabinetTop,.832);
  tall.forEach((face, i) => assert.ok(face[4] - reached[i] < .003, 'obstacle taller than the shell'));
}

// From the bedroom the near corner of the bathroom's fixed north wall
// crosses the right rear paw before it reaches the centre of the cat.
for (const hz of [24,30,60,120]) {
  const cat = [1.75, FLOOR_Y, -7.30], paw = [1.70,.094,-7.73];
  const distance = Math.SQRT2 * (6.65-.158-2.5-paw[0]);
  assert.ok(paw[1]+distance*Math.tan(roomPitch(0)) < 2.823);
  let tilt = { lift:0, release:0 };
  for (let frame=0; frame<=hz; frame++) {
    const lead = (frame/hz-1)*1.8;
    const p = [cat[0]+lead,FLOOR_Y,cat[2]+lead];
    const goal = sideViewClearance(APARTMENT_CAMERA_WALLS,p,tilt.lift,1/hz,{x:p[0]-.2,z:p[2]-.2});
    tilt = trackSideTilt(tilt,goal,1/hz);
  }
  assert.ok(paw[1]+distance*Math.tan(roomPitch(tilt.lift)) > 2.823,'rear paw behind exterior trim at '+hz+' Hz');
}

// Figure eight in the bedroom, recorded from the cat rig every 100 ms. The
// front paws pass behind the door lining, and 1.7 s later the hips swing out
// behind the lowest riser. Each paw is [seconds, x, y, z] while it is covered.
{
  const path = [[0,-4.4],[.28,-4.45],[.52,-4.52],[.76,-4.63],[.96,-4.74],[1.14,-4.79],[1.3,-4.75],[1.4,-4.63],
    [1.43,-4.47],[1.36,-4.32],[1.23,-4.23],[1.05,-4.23],[.84,-4.3],[.6,-4.38],[.36,-4.42],[.12,-4.42],[-.17,-4.41],
    [-.48,-4.38],[-.76,-4.37],[-1,-4.38],[-1.24,-4.42],[-1.48,-4.5],[-1.68,-4.56],[-1.85,-4.55],[-1.98,-4.46],
    [-2.04,-4.31],[-2.01,-4.15],[-1.9,-4.03],[-1.74,-3.99],[-1.55,-4.06],[-1.34,-4.16],[-1.11,-4.25],[-.85,-4.31],
    [-.57,-4.34],[-.29,-4.36]];
  const paws = [[.9,1.18,.08,-4.16],[1,1.16,.08,-4.19],[1.05,1.27,.08,-4.02],[1.1,1.31,.09,-3.95],[1.15,1.21,.15,-4.07],
    [2.6,-2.05,.08,-3.87],[2.65,-2.02,.08,-3.89],[2.7,-2.26,.1,-4],[2.75,-2.01,.08,-3.81],[2.8,-2.04,.09,-3.77],
    [2.85,-1.94,.1,-3.75],[2.9,-1.6,.13,-3.85],[2.95,-1.53,.09,-3.9]];
  const covered = ([, x, y, z], lift) => {
    for (let i = 0; i < APARTMENT_LOW_WALLS.length; i += 5) {
      const [a, b, c, d, top] = APARTMENT_LOW_WALLS.slice(i, i + 5);
      const near = Math.max(a - x, b - z), far = Math.min(c - x, d - z);
      if (far > Math.max(0, near) && y + Math.max(0, near) * Math.SQRT2 * Math.tan(roomPitch(lift)) <= top) return true;
    }
    return false;
  };
  assert.ok(paws.every(paw => covered(paw, 0)), 'the default side angle must reproduce every covered paw');
  for (const hz of [24, 30, 60, 120]) {
    let follow, tilt = { lift: 0, release: 0 }, next = 0, rises = 0, low = 0, high = 0, rising = false;
    for (let frame = 0; frame <= 3.4 * hz; frame++) {
      const t = frame / hz, k = Math.min(path.length - 2, Math.floor(t * 10));
      const [x, z] = path[k].map((v, j) => v + (path[k + 1][j] - v) * (t * 10 - k));
      const cat = [x, FLOOR_Y, z];
      follow = trailCameraAt(follow, 16, { x: 0, y: 0, scale: 1 }, cat, 370, 464, 1 / hz, false);
      tilt = trackSideTilt(tilt, sideViewClearance(APARTMENT_CAMERA_WALLS, cat, tilt.lift, 1 / hz, follow), 1 / hz);
      const { lift } = tilt;
      for (; next < paws.length && paws[next][0] <= t + .5 / hz; next++)
        assert.ok(!covered(paws[next], lift), `paw hidden at ${paws[next][0]} s, ${hz} Hz, lift ${lift}`);
      // Stay at the side angle on the open floor, rise once for each edge
      // and by little more than the paws need.
      if (t < .75) assert.equal(lift, 0, 'tilted before reaching the door lining');
      assert.ok(lift < (t < 1.9 ? .18 : .44), `raised the lens too far at ${t} s, ${hz} Hz: ${lift}`);
      if (rising) {
        high = Math.max(high, lift);
        if (lift < high - .02) { rising = false; low = lift; }
      } else {
        low = Math.min(low, lift);
        if (lift > low + .02) { rising = true; high = lift; rises++; }
      }
    }
    assert.equal(next, paws.length);
    assert.equal(rises, 2, 'camera pumps between the door and the riser at ' + hz + ' Hz');
    assert.equal(tilt.lift, 0, 'return to the requested side angle');
  }
  console.log('Verified paws past the door lining and the stepped return without a repeated tilt.');
}

// In side playback the office door stays open, but the fixed base hides
// the cat immediately after it turns down the far side of the partition.
for (const hz of [30, 60, 120]) {
  const door = [-2.5, FLOOR_Y, 9.78];
  assert.equal(sideViewClearance(APARTMENT_CAMERA_WALLS, door, 0, 1 / hz), 0);
  for (const direction of [-1, 1]) {
    let lift = 0, state;
    const camera = cameraProbe();
    for (let i = 0; i <= hz; i++) {
      const cat = [-2.82, FLOOR_Y, 7.67 + direction * (i / hz - .5) * 2];
      lift = sideViewClearance(APARTMENT_CAMERA_WALLS, cat, lift, 1 / hz);
      state = step(state, cat, 1 / hz, i === 0);
      const [eye] = camera.applyPitch(state.frame, 390 / 460, apartmentGroundY(390, 460, state.frame.scale), lift);
      if (i > hz * .35) assert.ok(.23 + .205 * (eye[1] - .23) / (eye[0] - cat[0]) > 1.216,
        'side camera must clear the office wall at ' + hz + ' Hz');
    }
    for (let i = 0; i < hz; i++) lift = sideViewClearance(APARTMENT_CAMERA_WALLS, door, lift, 1 / hz);
    assert.equal(lift, 0);
  }
}
console.log('Verified side camera clearance along both directions of the office wall and release in the doorway.');

// A tight retrace can take the root inside 30 cm of the centre of
// the partition. Test the nearer shoulder, not just the centre ray.
for (const hz of [15,30,60,120]) {
  const camera=cameraProbe();
  let lift=0, state;
  for (let i=0;i<2*hz;i++) {
    const cat=[-2.78,FLOOR_Y,7.6+Math.sin(i*Math.PI/hz)];
    state=step(state,cat,1/hz,i===0);
    lift=sideViewClearance(APARTMENT_CAMERA_WALLS,cat,lift,1/hz,state);
    const [eye]=camera.applyPitch(state.frame,390/460,apartmentGroundY(390,460,state.frame.scale),lift);
    // The outside front foot lands closer to the wall than the shoulder.
    for (const [offset,height] of [[.09,.18],[.135,FLOOR_Y]]) {
      const gap=-2.615-(cat[0]+offset);
      if (i>hz*.5) assert.ok(gap*(eye[1]-height)>(1.216-height)*(eye[0]-cat[0]-offset),
        'partition hides the turning cat at '+hz+' Hz, gap '+gap);
    }
  }
}

for (const hz of [24,30,60,120]) {
  for (const peak of [.6,.97,1.13]) {
    let tilt={lift:peak,release:0};
    for (let frame=1;frame<=hz;frame++) {
      const target=sideViewClearance([], [0,FLOOR_Y,0], tilt.lift, 1/hz);
      const next=trackSideTilt(tilt,target,1/hz);
      if (peak<1 && frame/hz<=.09) close(next.lift,peak);
      if (peak<1 && frame===hz/4) close(next.lift,peak-.08*1.18);
      assert.ok(next.lift<=tilt.lift && next.lift>=target);
      tilt=next;
    }
    close(tilt.lift,0);
    close(tilt.release,0);
  }
}

// The outside hind pad of a sliding cat is closer to the wall than
// the tracking centre. Check both ends of a kids' room figure eight.
{
  const { KIDS_CABINET } = load('@/constants/apartment-layout');
  const origin = PLAN_ROOMS.find(room=>room.id===APARTMENT_ORIGIN);
  for (const [x,z,axis,top] of [[-1.05,1,0,1.216],[-3.4,KIDS_CABINET[1]-.74,2,.832]]) {
    const cat=[x-origin.x,FLOOR_Y,z-origin.z];
    const edge=axis===0 ? -.115-origin.x : KIDS_CABINET[1]-origin.z;
    for (const hz of [30,60,120]) {
      let lift=0;
      for (let i=0;i<hz/2;i++) lift=sideViewClearance(APARTMENT_CAMERA_WALLS,cat,lift,1/hz);
      const {frame}=step(undefined,cat,0,true);
      const [eye]=cameraProbe().applyPitch(frame,390/460,apartmentGroundY(390,460,frame.scale),lift);
      const paw=cat[axis]+.18;
      assert.ok(.1+(edge-paw)*(eye[1]-.1)/(eye[axis]-paw)>top,'hidden paw during side drift');
      for (let frame=1;frame<=hz;frame++) {
        const away=cat.slice();
        away[axis]-=frame*2.7/hz;
        const next=sideViewClearance(APARTMENT_CAMERA_WALLS,away,lift,1/hz,{x:cat[0],z:cat[2]});
        assert.ok(lift-next<=1.2/hz+1e-8,'side camera dropped too quickly after the bend');
        lift=next;
      }
    }
  }
}

// On the way out of the study the cat has already cleared the jamb.
// The same positions in reverse need the advance lift for its nose.
for (const hz of [24, 30, 60, 120]) {
  for (const outward of [true, false]) {
    let state, lift = 0, peak = 0;
    for (let frame = 0; frame <= hz / 2; frame++) {
      const t = outward ? 2 * frame / hz : 1 - 2 * frame / hz;
      const cat = [-3.1 + .82 * t, FLOOR_Y, 9.32 + .22 * t];
      state = step(state, cat, 1 / hz, frame === 0);
      lift = sideViewClearance(APARTMENT_CAMERA_WALLS, cat, lift, 1 / hz, state);
      peak = Math.max(peak, lift);
    }
    assert.ok(outward ? peak === 0 : peak > .4, 'wrong approach direction at study door ' + hz + ' Hz');
  }
}
console.log('Verified no false camera lift when exiting the study and advance lift on re-entry.');

// Follow a cat behind the arm of the blue sofa, then emerge into open
// floor. Check the real pitch and eye ray at different update rates.
{
  const arm = { min: [6.05, .16, 3.50], max: [7.01, .943, 3.76] };
  const sofa = { modelId: 'sofaBlueClassic', min: [6.01, .06, 3.5], max: [7.01, 1.35, 5.68], collisionBoxes: [arm] };
  const plant = { modelId: 'plantTallGreen', leaves: [[10, 1, 3]], min: [9.56, .08, 2.46], max: [10.64, 1.47, 3.57] };
  const obstacles = sideViewObstacles([sofa, plant]);
  const cat = [6.18, FLOOR_Y, 3.306];
  assert.equal(sideViewClearance(obstacles, [6.6, .69, 4.7], 0, .05), 0);
  assert.equal(sideViewClearance(obstacles, [6.18, 1.4, 3.306], 0, .05), 0);
  assert.equal(sideViewClearance(obstacles, [10, FLOOR_Y, 3.9], 0, .05), 0);
  assert.ok(sideViewClearance(obstacles, [10, FLOOR_Y, 2.1], 0, .05) > 0);
  for (const hz of [30, 60, 120]) {
    let lift = 0, eye;
    for (let i = 0; i < hz; i++) {
      const next = sideViewClearance(obstacles, cat, lift, 1 / hz);
      assert.ok(next >= lift && next - lift <= 3 / hz + 1e-8);
      lift = next;
    }
    const { frame } = step(undefined, cat, 0, true);
    configureRoomCamera({ setProjection() {}, lookAt(p) { eye = p; } }, 390 / 460, frame, 390,
      apartmentGroundY(390, 460, frame.scale), undefined, lift);
    assert.ok(.27 + (arm.min[2] - cat[2]) * (eye[1] - .27) / (eye[2] - cat[2]) > arm.max[1]);
    for (let i = 0; i < hz; i++) lift = sideViewClearance(obstacles, [3, FLOOR_Y, 3], lift, 1 / hz);
    assert.equal(lift, 0, 'Return to the requested side angle in the open');
  }
  console.log('Verified side camera clearance behind a sofa, plant coverage and return to the original angle.');
}

const start = apartmentOffset('office'), end = apartmentOffset('bathroom');
let brief;
for (let i = 0; i < 5; i++) brief = step(brief, start, 1 / 30, false, .18);
assert.equal(brief.frame.scale, TRAIL_ZOOM, 'short strokes finish the zoom before the result');
assert.deepEqual(step(brief, start, 1 / 30, false, 'finished').frame, brief.frame);
const parked = step(undefined, start, 0, true);
assert.equal(approachCameraPitch(NaN,.35,1/30),.35,'invalid pitch persisted after refresh');
for (const stale of [{strideX:undefined}, {strideZ:NaN}, {x:NaN}, {z:Infinity}]) {
  const recovered = step({...parked,...stale},start,1/30);
  assert.deepEqual(recovered,step(undefined,start,1/30),'stale camera survived replay');
}
const jump = step(parked, [start[0], 1.8, start[2]], 1 / 30);
assert.deepEqual(jump.frame, parked.frame);
assert.deepEqual(step(jump, end, 0, true).frame, step(undefined, end, 0, true).frame);
const latest = step(jump, end, 0, true, 'finished');
for (const hz of [24,30,60,120]) {
  const replay = step(latest,end,1/hz,false,12);
  assert.deepEqual(replay.frame,latest.frame,'replay must not flash the drawing lens at the flag');
  assert.equal(trailCameraLift(replay),1);
  assert.equal(replay.finished,false);
  const next = step(replay,[end[0]-.05,end[1],end[2]],1/hz,false,12);
  assert.equal(next.frame.scale,TRAIL_ZOOM);
  assert.ok(Math.abs(next.frame.x-latest.frame.x)<3);
}
const stop = roomOffset(APARTMENT_ORIGIN, 'bathroom', 390 * TRAIL_ZOOM);
close(latest.frame.x, stop.x);
close(latest.frame.y, stop.y + apartmentGroundY(390, 460, TRAIL_ZOOM));
const resized = trailCameraAt(latest, 'finished', fit, start, 768, 620, 0, true);
close(resized.frame.x, stop.x * 768 / 390);
close(resized.frame.y, stop.y * 768 / 390 + apartmentGroundY(768, 620, TRAIL_ZOOM));
assert.deepEqual(step(parked, end, 5), step(parked, end, 1 / 15), 'resume caps stale frame time');

// Close can interrupt the opening zoom or follow a finished cross-room run.
// The room camera includes any detail zoom left in place before drawing.
const normal = roomOffset(APARTMENT_ORIGIN, 'bathroom', 390 * APARTMENT_ZOOM);
const room = { ...normal, y: normal.y + apartmentFrame(390, 460).y, scale: APARTMENT_ZOOM };
const detail = zoomApartmentFrame(room, { x: 23, y: -11, scale: 1.4 });
const exit = (state, lens, dt, reduced = false) =>
  trailCameraAt(state, undefined, lens, start, 390, 460, dt, reduced);
const running = step(undefined, end, 1 / 30);
assert.deepEqual(step(running, start, 0, false, 'finished').frame, running.frame, 'stop holds the partial zoom');
const delayed = exit(running, fit, .2);
assert.deepEqual(delayed.frame, running.frame, 'hold a stale first lens even after a dropped frame');
close(trailCameraLift(delayed), trailCameraLift(running));
assert.ok(exit(delayed, room, 1 / 60)?.exit.ease > 0, 'start easing when the room arrives');
for (const initial of [running, latest]) {
  for (const target of [room, detail]) {
    assert.equal(exit(initial, target, 0, true), undefined);
    for (const fps of [30, 60, 120]) {
      const dt = 1 / fps;
      const waiting = exit(initial, fit, dt);
      assert.deepEqual(waiting.frame, initial.frame, 'ignore stale drawing lens during handoff');
      let state = waiting;
      for (let i = 1; i <= Math.ceil(.15 * fps); i++) {
        state = exit(state, target, dt);
        const t = Math.min(1, i / (.15 * fps)), ease = t * t * (3 - 2 * t);
        close(trailCameraLift(state), trailCameraLift(initial) * (1 - ease));
        for (const axis of ['x', 'y', 'scale'])
          close((state?.frame ?? target)[axis], initial.frame[axis] * (1 - ease) + target[axis] * ease);
      }
      assert.equal(state, undefined, 'release to live lens at 150 ms');
      assert.equal(exit(state, target, dt), undefined, 'ordinary room frames stay untracked');
    }
    const active = exit(initial, target, 1 / 60);
    assert.equal(exit(active, target, 0, true), undefined, 'Reduce Motion cancels an exit');
    assert.equal(exit(active, { ...target, x: target.x + 1 }, 1 / 60), undefined, 'pan');
    assert.equal(exit(active, { ...target, scale: target.scale * 1.01 }, 1 / 60), undefined, 'pinch');
    assert.equal(step(active, start, 0, false, 'drawing'), undefined, 'new drawing takes over');
    assert.deepEqual(step(active, start, 0), step(undefined, start, 0), 'new run resets tracking');
  }
}

for (const fps of [30, 60, 120]) {
  const count = 100 * fps;
  const camera = cameraProbe();
  let state, zoomChanges = 0;
  const begin = performance.now();
  for (let i = 0; i < count; i++) {
    const t = (1 - Math.cos(Math.PI * i / (6 * fps))) / 2;
    const cat = [start[0] * (1 - t) + end[0] * t, FLOOR_Y, start[2] * (1 - t) + end[2] * t];
    const priorScale = state?.frame.scale;
    state = step(state, cat, 1 / fps);
    if (state.frame.scale !== priorScale) zoomChanges++;
    camera.apply(state.frame, 390 / 460, apartmentGroundY(390, 460, state.frame.scale), trailCameraLift(state));
    const point = projectWorld(cat, 390 * state.frame.scale);
    if (i >= fps / 2) {
      assert.ok(Math.abs(point.x + state.frame.x) < 390 * .08);
      assert.ok(Math.abs(point.y + state.frame.y) < 460 * .1);
    }
  }
  const elapsed = performance.now() - begin;
  assert.equal(camera.projections.length, zoomChanges);
  assert.equal(camera.poses.length, count);
  console.log(`${fps} fps, ${zoomChanges} projections for ${count} poses, ${(elapsed * 1000 / count).toFixed(2)} µs/sample including camera and checks in Node.`);
}
console.log(`Verified ${frames} loop and reversal frames across all rooms. Maximum refresh-rate difference ${maxDifference.toFixed(3)} px.`);
