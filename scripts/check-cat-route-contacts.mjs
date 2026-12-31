/** Measure displayed GLB paw centres across walk → route hop → walk, with clip blending and IK. */
import assert from 'node:assert/strict';
import { actorState, drawCat, enableActorCrossfade, idle, load, openSkin, point, render, resetCatActor, walking } from './check-cat-turning.mjs';

const w = load('@/utils/native-room-world'), floor = w.FLOOR_Y;
const { roomCatSize } = load('@/constants/room-scale');
const { buildRugSurfaces, rugPawLift } = load('@/utils/native-ground-support');
const { catMotionSample } = load('@/utils/native-cat-locomotion');
const { catLaunchStep } = load('@/utils/native-cat-walk-launch');
const { seatIndex } = load('@/utils/native-soft-contact');
const { catFlightClear } = load('@/utils/native-cat-clearance');
const jump = load('@/constants/cat-jump.json');
const paws = ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
const tail = ['tailjoint0','tailjoint1','tailjoint2','tailjoint3','tailTip'];
const distance = (a,b) => Math.hypot(...a.map((v,k) => v-b[k]));
function tailGap(boxes) {
  const joints = tail.map(point);
  let gap = Infinity;
  for (let i=1;i<joints.length;i++) for (let j=0;j<=12;j++) {
    const p = joints[i-1].map((v,k)=>v+(joints[i][k]-v)*j/12);
    for (const box of boxes) gap = Math.min(gap,Math.hypot(...p.map((v,k)=>Math.max(0,box.min[k]-v,v-box.max[k]))));
  }
  return gap;
}
const options = { width:361, height:394, petSize:roomCatSize(361), sizeScale:1.15, toys:[] };
enableActorCrossfade();
openSkin('orange');

for (const scene of ['barrier','barrierSwing','rug','sofa','sofaReverse']) {
  const reverse = scene === 'sofaReverse';
  const seat = scene === 'sofa' || reverse;
  const world = w.buildNativeRoomWorld({ ...options, decorations:seat
    ? [{instanceId:'seat', decorationId:'sofaBlueClassic', scale:1.15, offset:{x:0,y:0}}] : [] });
  const scale = world.catScale;
  if (!seat) world.objects.push({ instanceId:'books', modelId:'booksPile', scale:1, heading:0, position:[0,floor,0],
    solid:true, movable:false, min:[-.12,floor,-2.5], max:[.12,floor+.055,2.5] });
  if (scene === 'rug') world.objects.push({ instanceId:'rug', modelId:'carpetSmall', scale:.52, heading:0,
    position:[0,floor,0], min:[-.45,floor,-.32], max:[.47,floor+.04,.31] });
  // Sample both takeoff patterns. The longer walk stride now approaches
  // the original barrier with both hind feet down.
  world.home = seat ? [world.objects[0].position[0],floor,reverse ? 1.92 : -1.92]
    : [scene === 'barrierSwing' ? -1.32 : -1.4,floor,0];
  const target = seat ? [world.home[0],floor,-world.home[2]] : [1.4,floor,0];
  const step = { animation:'walk', mood:'idle', durationMs:1000, position:w.catScreenPoint(target,world) };
  const travel = w.prepareNativeStep({kind:'wander',steps:[step]},step,w.catScreenPoint(world.home,world),world,floor).native;
  const hops = travel.legs.filter(l => l.kind === 'hop');
  assert.equal(hops.length,seat ? 2 : 1);
  for (const hop of hops) {
    assert.ok(hop.ballistic && catFlightClear(...hop.path,hop.arcHeight,world,true));
  }
  const sofa = seat && world.objects[0];
  const backs = sofa && sofa.collisionBoxes.filter(box=>box.max[1]>sofa.seat[1]+scale);
  if (seat) {
    const crossing = hops[reverse ? 1 : 0];
    assert.ok(hops[0].path[1][1] > floor && crossing.flightSeconds > .75 && crossing.duration <= jump.maxDuration);
    // Measure the trajectory on the physical clock, independently of pose retiming.
    const dt = crossing.duration/300;
    const samples = Array.from({length:301},(_,i)=>catMotionSample([crossing],i*dt))
      .filter(s=>s.progress>jump.takeoff && s.progress<jump.touchdown);
    assert.ok(Math.abs(samples.length*dt-crossing.flightSeconds)<dt);
    for (let i=2;i<samples.length;i++) {
      const [a,b,c] = samples.slice(i-2,i+1).map(s=>s.position);
      assert.ok(Math.abs((2*b[1]-a[1]-c[1])/(dt*dt)-9.81)<.01,'Gravity through the whole crossing');
      assert.ok(Math.abs((c[2]-b[2])/dt-(crossing.path[1][2]-crossing.path[0][2])/crossing.flightSeconds)<1e-6);
    }
  }
  const rugs = buildRugSurfaces(world);
  const ground = (p,y) => y+.10*scale+rugPawLift(y,[p[0],y+.10*scale,p[2]],rugs,scale,true);
  for (const fps of [30,60,120]) {
    resetCatActor();
    const pressure = seat ? {value:undefined} : undefined;
    const heading = reverse ? Math.PI : seat ? 0 : Math.PI/2;
    render({active:true,world,pressure,playback:idle,travel:{path:[world.home],duration:0,distance:0,jump:false,heading}});
    drawCat(0);
    render({active:true,world,pressure,playback:walking,activityKey:scene,travel});
    let previous = paws.map(point), start, index, contacts, landed = 0, recovered = 0, free = 0;
    let push = 0, landing = 0, recovery = 0;
    let chest = 0, velocity = 0, lift = 0, launchDelta = 0, contactDelta = 0, supportDelta = 0;
    let tailDistance = Infinity, depth = 0, exitDelta = 0;
    for (let frame=0; frame<(travel.duration+.1)*fps; frame++) {
      drawCat(1/fps);
      const state = actorState(), feet = paws.map(point);
      const sample = catMotionSample(travel.legs,state.elapsed);
      if (seat) {
        tailDistance = Math.min(tailDistance,tailGap(backs));
        // Compare planted pads in each cushion's local frame as the seat yields.
        const motion = pressure.value;
        if (motion?.loaded) for (const p of feet) {
          const dy = motion.depths[seatIndex(sofa,p,motion.depths.length)]*sofa.scale;
          p[1] += dy;
          depth = Math.max(depth,dy);
        }
      }
      if (sample.kind === 'hop') {
        const t = sample.progress, y = sample.position[1];
        const height = point('chest')[1], speed = (height-chest)*fps;
        if (index === sample.index) {
          const delta = Math.abs(speed-velocity);
          if (Math.abs(t-jump.takeoff)<.06) launchDelta = Math.max(launchDelta,delta);
          if (sample.animation==='jumpOff' && Math.abs(t-jump.takeoff)<.10) exitDelta = Math.max(exitDelta,delta);
          if (Math.abs(t-jump.touchdown)<.06) contactDelta = Math.max(contactDelta,delta);
          if (t>jump.touchdown-.055 && t<jump.touchdown+.03)
            assert.ok(speed<0,scene+' chest continues descending through forefoot contact');
          supportDelta = Math.max(supportDelta,Math.abs(state.supportLift-lift));
        }
        chest = height; velocity = speed; lift = state.supportLift;
        if (index !== sample.index) {
          index = sample.index;
          start = previous.map(p => p[1] <= ground(p,y)+.008*scale ? p : undefined);
          assert.ok(start.filter(Boolean).length >= 2);
          contacts = [];
        }
        for (const [i,p] of feet.entries()) {
          if (t <= (i<2 ? jump.foreLift : jump.takeoff)) {
            if (start[i]) push = Math.max(push,distance(p,start[i]));
            else if (i>=2 && t>=.15) {
              assert.ok(Math.abs(p[1]-ground(p,y)) < .003*scale,'Free hind pad finishes its step before push-off');
              free++;
            }
          } else if (start[i] && t <= jump.takeoff && p[1] <= ground(p,y)+.008*scale) {
            // After forefoot release only horizontal motion counts as slip.
            push = Math.max(push,Math.hypot(p[0]-start[i][0],p[2]-start[i][2]));
          }
          if (t >= (i<2 ? jump.touchdown : jump.hindTouchdown)) {
            assert.ok(state.landingFeet[i],scene+' retains each touchdown through compression');
            assert.ok(Math.abs(p[1]-ground(p,y)) < .003*scale,scene+' pad meets its own support');
            if (!contacts[i]) { contacts[i] = p; landed++; }
            landing = Math.max(landing,distance(p,contacts[i]));
          }
        }
      } else if (contacts && state.launchFromLanding && state.launchStarted) {
        const phase = (state.distance-state.launchDistance)/(state.launchStride*scale);
        for (const [i,p] of feet.entries()) if (!catLaunchStep(state.launchPhase,phase,i).progress) {
          recovery = Math.max(recovery,distance(p,contacts[i]));
          recovered++;
        }
        if (phase > .35) break;
      }
      previous = feet;
    }
    const label = scene+' '+fps+' FPS';
    assert.equal(landed,4*hops.length,label);
    assert.ok(recovered && (scene !== 'barrierSwing' || free),label+' checks recovery and the last swing');
    const mm = [push,landing,recovery].map(v => (1000*v).toFixed(3));
    console.log(label+' max planted drift (push / landing / walk) '+mm.join(' / ')+' mm');
    console.log(label+' peak chest Δv (push / landing) '+launchDelta.toFixed(2)+' / '+contactDelta.toFixed(2)+' m/s, support Δy '+(supportDelta*1000).toFixed(2)+' mm');
    assert.ok(Math.max(push,landing,recovery) < .003*scale,label+' planted pads stay put');
    if (seat) {
      console.log(label+' tail clearance '+(tailDistance*1000).toFixed(2)+' mm, compression '+(depth*1000).toFixed(2)+' mm, exit Δv '+exitDelta.toFixed(2)+' m/s');
      assert.ok(Math.max(launchDelta,contactDelta)*fps < 105,label+' contact acceleration');
      assert.ok(depth>.02 && exitDelta*fps<(reverse ? 105 : 50),label+' release the compressed seat smoothly');
      assert.ok(backs.length && tailDistance>.105*scale,label+' tail clears the backrest');
    }
    if (scene === 'rug') {
      assert.ok(supportDelta > 0 && supportDelta*fps < .25,label+' no single-frame rug impulse');
      assert.ok(Math.max(launchDelta,contactDelta)<1.5,label+' no chest velocity spike over the rug');
    }
  }
}
