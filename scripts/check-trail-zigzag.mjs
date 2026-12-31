/** A drawn zigzag with 127 degree corners, played by the real GLB actor.
 * Run must carry its momentum through the bends. Walk may plant and pivot. */
import assert from 'node:assert/strict';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, load, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';
const { drawTrail, smoothStroke } = load('@/utils/cat-trail/drawn-trail');
const { FLOOR_Y, projectWorld } = load('@/utils/native-room-world');
const { catMotionSample } = load('@/utils/native-cat-locomotion');
const paws = ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
const width = 361, scale = .28548, degrees = 180/Math.PI;
const corners = [[-1.6,-.6],[-1,.6],[-.4,-.6],[.2,.6],[.8,-.6],[1.4,.6]];
const wrap = angle => Math.atan2(Math.sin(angle),Math.cos(angle));
const floorGap = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2]);
const at = matrix => matrix.slice(12,15);
const onBone = (m,[x,y,z]) => [0,1,2].map(k=>m[12+k]+m[k]*x+m[4+k]*y+m[8+k]*z);
// Twenty finger samples per side, like a real stroke.
const ink = [];
for (let i=1;i<corners.length;i++) for (let j=i>1?1:0;j<=20;j++)
  ink.push(projectWorld([0,1].map(k=>corners[i-1][k]+(corners[i][k]-corners[i-1][k])*j/20).toSpliced(1,0,FLOOR_Y),width));
const bearing = i => Math.atan2(corners[i+1][0]-corners[i][0],corners[i+1][1]-corners[i][1]);
const bends = [1,2,3,4].map(i=>wrap(bearing(i)-bearing(i-1)));
bends.forEach(b=>assert.ok(Math.abs(Math.abs(b)*degrees-126.87)<.1));
const home = [corners[0][0],FLOOR_Y,corners[0][1]];
const world = { width, height:420, catScale:scale, radius:.297, home, objects:[] };
// Rates can be passed separately, to run them side by side. A gait switch
// caught a lifting paw at 72 and 144 FPS while 30, 60 and 120 stepped over it.
const rates = process.argv.slice(2).map(Number).filter(Boolean);
if (!rates.length) rates.push(24,30,48,60,72,90,120,144);
const failures = [];
const check = (ok,text) => { if (!ok) failures.push(text); };
enableActorCrossfade();
openSkin('orange');

for (const fast of [true,false]) {
  const drawn = drawTrail(world,smoothStroke(ink),fast);
  assert.equal(drawn.blocked,undefined);
  const travel = drawn.beats[0].native, name = fast ? 'run' : 'walk';
  // Five straight sides. A run blends them, a walk plants at each corner.
  check(travel.legs.length===(fast?1:5),`${name}: ${travel.legs.length} legs`);
  for (const fps of rates) {
    const label = `${name} ${fps} FPS`;
    resetCatActor();
    render({active:true,world,playback:idle}); drawCat(1/fps);
    render({active:true,world,playback:walking,activityKey:'zigzag',travel});
    const gaits = { walk:0, trot:0, run:0 }, stances = paws.map(()=>0), held = [], errors = [], bodyErrors = [];
    const m = { slip:0, sole:0, swivel:0, still:0, inner:0, pivot:0, turnStill:0, rate:0, bodyRate:0, lateral:0, backward:0, peak:0, gap:0, hover:0, airTurn:0 };
    const lifts = [], idleSteps = [], steps = paws.map(()=>0);
    const turned = bends.map(()=>[0,0]);
    // Check the displayed gait on every straight between the 127° turns.
    // Count only consecutive frames away from the turn itself.
    const stretches=corners.slice(1).map(()=>0);
    let sprint=0,previousSide=-1;
    let previous, slipAt = '', gapAt = '', changes = 0, frame = 0;
    for (;frame<fps*(travel.duration+4);frame++) {
      drawCat(1/fps);
      const state = actorState(), bones = actorBones(), sample = catMotionSample(travel.legs,state.elapsed);
      const position = [...state.position], pelvis = at(bones.pelvis), chest = at(bones.chest);
      const now = { position, heading:state.heading, gait:state.gait, elapsed:state.elapsed,
        body:Math.atan2(chest[0]-pelvis[0],chest[2]-pelvis[2]) };
      // Contact comes from the displayed ankle height. Drift is measured
      // from the start of the stance, never only between two frames.
      const lowest = Math.min(...paws.map(p=>at(bones[p])[1]))-FLOOR_Y-.10*scale;
      for (const [i,paw] of paws.entries()) {
        const matrix = bones[paw], pad = at(matrix);
        const height = pad[1]-FLOOR_Y-.10*scale;
        if (Math.abs(height)>=.0003) {
          if (held[i] && previous) lifts[i] = { pad:held[i].pad, start:previous, height };
          if (lifts[i]) lifts[i].height = Math.max(height,lifts[i].height);
          held[i] = undefined;
          continue;
        }
        // Count visible lifts, not submillimetre contact flicker. A planted
        // turn advances the heading, even when the centre barely moves.
        const lift = lifts[i];
        if (lift && lift.height>.005) {
          steps[i]++;
          if (floorGap(lift.pad,pad)<.01 && floorGap(lift.start.position,position)<.01 &&
              Math.abs(wrap(now.heading-lift.start.heading))*degrees<5)
            idleSteps.push(paw+' at '+now.elapsed.toFixed(3));
        }
        lifts[i] = undefined;
        const soles = [[0,.079,-.098],[.018,.036,-.098]].map(p=>onBone(matrix,p));
        const yaw = Math.atan2(matrix[0],matrix[2]);
        if (!held[i]) { held[i] = {pad,soles,yaw}; stances[i]++; continue; }
        const slip = floorGap(pad,held[i].pad);
        if (slip>m.slip) { m.slip = slip; slipAt = `${paw} t=${state.elapsed.toFixed(2)}`; }
        m.sole = Math.max(m.sole,...soles.map((p,k)=>floorGap(p,held[i].soles[k])));
        m.swivel = Math.max(m.swivel,Math.abs(wrap(yaw-held[i].yaw)));
      }
      if (previous && state.elapsed>.1) {
        const dx = position[0]-previous.position[0], dz = position[2]-previous.position[2];
        const speed = Math.hypot(dx,dz)*fps, turn = wrap(now.heading-previous.heading);
        const bodyTurn = wrap(now.body-previous.body);
        gaits[state.gait] += 1/fps;
        const side=Math.floor((position[0]-corners[0][0])/.6);
        if(side!==previousSide)sprint=0;
        previousSide=side;
        if(side>=0 && side<stretches.length && state.gait==='run' && speed>1) {
          sprint+=1/fps;
          stretches[side]=Math.max(stretches[side],sprint);
        } else sprint=0;
        if (state.gait!==previous.gait) changes++;
        // A walk has no flight phase. With every paw in the air the slip above
        // sees nothing, yet the body can still swing round. Trot and run may fly.
        if (state.gait==='walk') {
          if (lowest>m.gap) { m.gap = lowest; gapAt = state.elapsed.toFixed(2); }
          if (lowest>.002) { m.hover += 1/fps; m.airTurn += Math.abs(turn); }
        }
        m.peak = Math.max(m.peak,speed);
        m.rate = Math.max(m.rate,Math.abs(turn)*fps);
        m.bodyRate = Math.max(m.bodyRate,Math.abs(bodyTurn)*fps);
        m.lateral = Math.max(m.lateral,speed*Math.abs(turn)*fps);
        if (sample.kind==='turn') m.pivot += 1/fps;
        if (speed<.1) {
          m.still += 1/fps;
          // Do not blame the ordinary start and stop ramps on the corners.
          if (state.elapsed>.6 && state.elapsed<travel.duration-.6) m.inner += 1/fps;
          if (sample.kind!=='turn') m.turnStill += Math.abs(turn);
        } else {
          const direction = Math.atan2(dx,dz);
          errors.push(Math.abs(wrap(direction-now.heading))*degrees);
          bodyErrors.push(Math.abs(wrap(direction-now.body))*degrees);
        }
        m.backward += Math.max(0,-dx*Math.sin(now.heading)-dz*Math.cos(now.heading));
        // Rotation belongs to the closest corner, between neighbouring midpoints.
        const x = (corners[0][0]+corners[1][0])/2, k = Math.floor((position[0]-x)/.6);
        if (k>=0 && k<4) { turned[k][0] += turn; turned[k][1] += Math.abs(turn); }
      }
      previous = now;
      if (state.elapsed>=travel.duration-1e-6) break;
    }
    const spread = list => { list.sort((a,b)=>a-b); return [list.reduce((s,v)=>s+v,0)/list.length,list[Math.floor(.95*list.length)],list.at(-1)]; };
    const aim = spread(errors), bodyAim = spread(bodyErrors), show = list => list.map(v=>v.toFixed(1)).join('/');
    // Excess counts swinging out and back. Net must be the drawn bend itself.
    const net = Math.max(...turned.map(([sum],i)=>Math.abs(sum-bends[i])*degrees));
    const excess = Math.max(...turned.map(([sum,all])=>(all-Math.abs(sum))*degrees));
    console.log(`${label}: ${travel.duration.toFixed(2)} s, peak ${m.peak.toFixed(2)} m/s. Below 0.1 m/s ${m.still.toFixed(2)} s, at corners ${m.inner.toFixed(2)} s, planted pivots ${m.pivot.toFixed(2)} s.`);
    console.log(`  gaits walk/trot/run ${show(Object.values(gaits))} s, ${changes} changes. Stances ${stances.join('/')}.`);
    console.log(`  all paws over 2 mm up in a walk ${m.hover.toFixed(2)} s, turning ${(m.airTurn*degrees).toFixed(1)}° meanwhile, highest ${(m.gap*1000).toFixed(2)} mm (t=${gapAt}).`);
    console.log(`  slip ankle ${(m.slip*1000).toFixed(2)} mm (${slipAt}), sole ${(m.sole*1000).toFixed(2)} mm, sole swivel ${(m.swivel*degrees).toFixed(2)}°.`);
    console.log(`  motion to heading mean/p95/max ${show(aim)}°, to pelvis-chest ${show(bodyAim)}°. Peak turn ${m.rate.toFixed(2)}, body ${m.bodyRate.toFixed(2)} rad/s, lateral ${m.lateral.toFixed(2)} m/s².`);
    console.log(`  corner net error ${net.toFixed(1)}°, excess rotation ${excess.toFixed(1)}°, turned while still ${(m.turnStill*degrees).toFixed(1)}°, backward ${(m.backward*1000).toFixed(2)} mm.`);
    check(previous.elapsed>=travel.duration-1e-5 && floorGap(previous.position,travel.path.at(-1))<.001,`${label}: did not finish the line`);
    console.log(`  Visible steps ${steps.join('/')}, in place ${idleSteps.length}.`);
    check(steps.every(n=>n>4),label+' missing footfalls');
    check(!idleSteps.length,label+' steps without moving or steering '+idleSteps.join(', '));
    check(stances.every(n=>n>=5),`${label}: a paw has too few measured stances ${stances}`);
    // The same limits as check-drawn-trail and check-trail-curves.
    check(m.slip<.01*scale,`${label}: planted paw slides ${(m.slip*1000).toFixed(2)} mm, limit ${(10*scale).toFixed(2)} (${slipAt})`);
    check(m.gap<.002,`${label}: no paw supports the walk, lowest ${(m.gap*1000).toFixed(2)} mm up at t=${gapAt}, ${(m.airTurn*degrees).toFixed(1)}° turned in the air, limit 2 mm`);
    check(m.sole<.005 && m.swivel*degrees<10,label+' planted sole drifts or swivels');
    check(bodyAim[1]<12 && bodyAim[2]<20,label+' chest points across the line '+show(bodyAim));
    check(m.rate<5,`${label}: heading turns ${m.rate.toFixed(2)} rad/s, limit 5`);
    check(m.lateral<5.2,`${label}: lateral ${m.lateral.toFixed(2)} m/s², limit 5.2`);
    check(m.backward<.001,`${label}: moves backward ${(m.backward*1000).toFixed(2)} mm`);
    check(net<20,`${label}: a corner turns ${net.toFixed(1)}° away from the drawn bend`);
    check(excess<20,`${label}: ${excess.toFixed(1)}° of needless rotation at a corner`);
    if (fast) {
      check(m.pivot===0,`${label}: stops for a planted pivot`);
      check(m.turnStill*degrees<5,`${label}: spins ${(m.turnStill*degrees).toFixed(1)}° without travelling`);
      check(m.inner<.05,`${label}: below 0.1 m/s for ${m.inner.toFixed(2)} s at the corners`);
      console.log('  Continuous runs above 1 m/s on each straight',stretches.map(t=>t.toFixed(2)).join(' / '),'s');
      check(stretches.every(t=>t>=.30),label+' failed to run between turns '+stretches);
      check(gaits.run>travel.duration*.25,label+' no sustained running');
    } else check(gaits.trot+gaits.run===0,`${label}: a walk changes gait`);
  }
}
assert.equal(failures.length,0,'\n'+failures.join('\n'));
console.log('Zigzag keeps its paws planted and turns only with the line.');
