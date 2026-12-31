/** A single gesture through a chair and across four real landing surfaces. */
import assert from 'node:assert/strict';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, openSkin, point, render, resetCatActor, walking } from './check-cat-turning.mjs';
import { skinVertices } from './cat-skin-vertices.mjs';
import { createGameLoader } from './game-loader.mjs';

const load=createGameLoader();
const { playRoom, playOptions }=load('@/scripts/native/apartment-play/room');
const { drawTrail,trailMap,trailMarkers,previewInk,smoothStroke }=load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
const { trailLandings }=load('@/utils/cat-trail/ledge');
const { catMotionSample, CAT_JUMP_TOUCHDOWN, CAT_JUMP_TAKEOFF }=load('@/utils/native-cat-locomotion');
const { PAW_GRIP }=load('@/utils/cat-ground-motor');
const { trailKnockable }=load('@/utils/native-trail-knock');
const { catFlightClear }=load('@/utils/native-cat-clearance');
const { projectWorld }=load('@/utils/native-room-geometry');
const { pathLength }=load('@/utils/native-room-navigation');
const world=playOptions(playRoom('shelfRun')).nativeWorld;
const initial=JSON.stringify(world);
const map=trailMap(world), line=demoStroke(world,map);
const ids=['run-tunnel','run-table','run-bookcase','run-ledge','run-finish'];
const fixtures=world.objects.filter(o=>!trailKnockable(o));
const [chair,table,bookcase,first,second]=fixtures;
assert.equal(line.length,7);
// Both boards face into the room from perpendicular walls. Require air
// between their nearest corners as well as a diagonal pad-to-pad flight.
assert.equal(first.wallAxis,2);
assert.equal(second.wallAxis,0);
const gapX=first.min[0]-second.max[0],gapZ=second.min[2]-first.max[2];
assert.ok(bookcase.min[0]>first.max[0]);
assert.ok(gapX>0 && gapZ>0 && Math.hypot(gapX,gapZ)>.9);
assert.ok(table.max[1]<.45 && bookcase.max[1]-table.max[1]>.8);
for(let count=1;count<=5;count++) {
  const part=drawTrail(world,line.slice(0,count+2),true,map);
  assert.deepEqual(Array.from(part.beats[0].native.legs,l=>l.supportId),ids.slice(0,count));
}

function plan(points,fast) {
  const result=drawTrail(world,points,fast,map);
  assert.equal(result.trimmed,undefined);
  assert.equal(result.jumps,4);
  const route=result.beats[0].native;
  assert.deepEqual(Array.from(route.legs,l=>l.supportId),ids);
  assert.deepEqual(result.preview,previewInk(route.legs,world.width));
  assert.equal(route.legs[0].animation,'crawl');
  assert.ok(route.legs.every(l=>!l.turnDuration));
  for(const leg of route.legs.slice(1)) {
    assert.equal(leg.animation,'jumpOn');
    assert.ok(leg.launch && leg.launch.drive<=1 && leg.launch.drive>0);
    assert.ok(catFlightClear(...leg.path,leg.arcHeight,map().world,true));
    const start=catMotionSample([leg],0);
    assert.ok(start.takeoffTime>=leg.launch.pushSeconds-1e-8);
    const contact=catMotionSample([leg],start.takeoffTime-(leg.runningPush??0)+leg.launch.flightSeconds);
    assert.ok(pathLength([contact.position,leg.path[1]])<1e-5,'Flight must end at the drawn support');
  }
  return route;
}
const run=plan(line,true),walk=plan(line,false);
// The same furniture in a saved apartment has player-specific instance IDs.
const renamed=JSON.parse(initial.replaceAll('run-bookcase','home-bookcase'));
const homeRun=drawTrail(renamed,line,true).beats[0].native;
assert.equal(homeRun.legs[2].supportId,'home-bookcase');
assert.equal(homeRun.legs[2].duration,run.legs[2].duration);
// The chair exit is a running launch, including on a stroke that
// ends on the table. The push consumes the last stride exactly once.
for(const travel of [run,drawTrail(world,line.slice(0,4),true,map).beats[0].native]) {
  const [crawl,hop]=travel.legs;
  assert.equal(hop.runningPush,hop.launch.pushSeconds);
  assert.equal(hop.gatherSeconds,hop.runningPush);
  const position=t=>catMotionSample(travel.legs,crawl.duration+t).position;
  const dt=.0001;
  for(const axis of [0,2]) {
    const before=(position(0)[axis]-position(-dt)[axis])/dt;
    const after=(position(dt)[axis]-position(0)[axis])/dt;
    assert.ok(Math.abs(before-after)<.002,'Ground and flight velocities must match');
  }
  assert.ok(pathLength([position(-dt),position(0)])/dt>1.9);
  assert.ok(pathLength([position(hop.flightSeconds),hop.path[1]])<1e-5);
}
assert.ok(!walk.legs.some(l=>l.runningPush || l.stepTo));
for(const i of [2,3]) {
  const leg=run.legs[i],end=catMotionSample([leg],leg.duration).position;
  assert.ok(pathLength([leg.path[1],end])>.09,'Step through the turn');
  assert.ok(pathLength([end,run.legs[i+1].path[0]])<1e-6);
  assert.deepEqual([...end],[...leg.stepTo]);
}
assert.ok(!run.legs[2].runningPush,'High climb needs its own gather');
const [launch,land]=run.legs.at(-1).path;
const dx=launch[0]-land[0],dz=land[2]-launch[2];
assert.ok(dx>1 && dz>1 && Math.hypot(dx,dz)>1.65);
console.log("Board gap",Math.hypot(gapX,gapZ).toFixed(3),"m, horizontal span",Math.hypot(dx,dz).toFixed(3),"m, rise",(land[1]-launch[1]).toFixed(3),"m");
assert.ok(run.duration<5.4 && run.duration<walk.duration);
for(const n of [1,3,7,15,32])for(const noise of [0,.5,1.5,2.4]) {
  const points=line.slice(1).flatMap((b,i)=>Array.from({length:n},(_,j)=>({
    x:line[i].x+(b.x-line[i].x)*j/n+noise*Math.sin(i+j),
    y:line[i].y+(b.y-line[i].y)*j/n+noise*Math.cos(i-j),
  }))).concat(line.at(-1));
  assert.deepEqual(plan(smoothStroke(points),true).path,run.path);
}
// A straight swipe from the cat misses the centred tunnel exit in
// projection. It used to add two turns on the floor, then an extra
// tabletop step depending on the sampling density at the bookcase.
const swipe=[line[0],{x:55,y:26},{x:94,y:-32},line[5],line[6]];
// The near edge used to produce two ~0.6 s floor pivots just one unit
// away from a successful swipe. Cover the full visible tabletop.
const tableHits=[{x:58,y:31},{x:59,y:31}];
for(let x=0;x<=10;x++)for(let z=0;z<=8;z++)tableHits.push(projectWorld([
  table.min[0]+(.01+.098*x)*(table.max[0]-table.min[0]),table.max[1],
  table.min[2]+(.01+.1225*z)*(table.max[2]-table.min[2]),
],world.width));
for(const end of tableHits)for(const n of [1,9,23])for(const fast of [true,false]) {
  const ink=Array.from({length:n+1},(_,i)=>({
    x:line[0].x+(end.x-line[0].x)*i/n,y:line[0].y+(end.y-line[0].y)*i/n,
  }));
  const part=drawTrail(world,smoothStroke(ink),fast,map);
  assert.equal(part.trimmed,undefined);
  const legs=part.beats[0].native.legs;
  assert.deepEqual(Array.from(legs,l=>l.supportId),ids.slice(0,2));
  assert.ok(!legs.some(l=>l.turnDuration));
}
console.log(tableHits.length,'tabletop targets at three densities and both speeds');
for(let n=1;n<=30;n++)for(const noise of [0,.5,1.5,2.4]) {
  const stroke=swipe.slice(1).flatMap((b,i)=>Array.from({length:n},(_,j)=>({
    x:swipe[i].x+(b.x-swipe[i].x)*j/n+noise*Math.sin(i+j),
    y:swipe[i].y+(b.y-swipe[i].y)*j/n+noise*Math.cos(i-j),
  }))).concat(swipe.at(-1));
  assert.deepEqual(plan(smoothStroke(stroke),true).path,run.path);
  if(noise===0) {
    let completed=0;
    for(let i=n;i<stroke.length;i++) {
      const part=drawTrail(world,smoothStroke(stroke.slice(0,i+1)),false,map);
      assert.ok(part.jumps>=completed,'Preview lost a landing at '+n+' samples, prefix '+(i+1));
      completed=part.jumps;
      const legs=part.beats[0].native.legs;
      assert.deepEqual(Array.from(legs,l=>l.supportId),ids.slice(0,legs.length));
      assert.ok(!legs.some(l=>l.turnDuration));
    }
  }
}
// A former endpoint is filtered again once the finger moves on. Include
// dense samples on the seat silhouette and both thin shelf rims.
for(const fast of [true,false])for(const [n,shift,noise] of [
  [5,0,0],[4,3.8,2.4],[13,3.6,2.4],[12,.6,2.4],[14,3.2,2.4],
  [21,3.7,2.4],[24,5.1,2.4],[27,3.7,2.4],[30,3.5,2.4],[31,2.7,2.4],[31,.5,2.4],
]) {
  const stroke=swipe.slice(1).flatMap((b,i)=>Array.from({length:n},(_,j)=>({
    x:swipe[i].x+(b.x-swipe[i].x)*j/n+noise*Math.sin(i+j+shift),
    y:swipe[i].y+(b.y-swipe[i].y)*j/n+noise*Math.cos(i-j+shift),
  }))).concat(swipe.at(-1));
  stroke[0]=line[0];
  let confirmed=0;
  for(let i=2;i<=stroke.length;i++) {
    const part=drawTrail(world,smoothStroke(stroke.slice(0,i)),fast,map);
    assert.ok(part.jumps>=confirmed,'Lost a previously reached shelf at '+n+'/'+i);
    confirmed=part.jumps;
    const legs=part.beats[0]?.native.legs??[];
    assert.deepEqual(Array.from(legs,l=>l.supportId),ids.slice(0,legs.length),'Unrequested turn or detour at '+n+'/'+i);
    if(i===stroke.length)assert.equal(legs.length,5);
  }
}
console.log('120 off-centre strokes and live prefixes from first contact to finish');
// Do not lose earlier landings while the finger crosses the wall gap.
const trace=line.slice(2).flatMap((b,i)=>Array.from({length:14},(_,j)=>({
  x:line[i+1].x+(b.x-line[i+1].x)*j/14+.9*Math.sin(i+j),
  y:line[i+1].y+(b.y-line[i+1].y)*j/14+1.1*Math.cos(i-j),
}))).concat(line.at(-1));
let confirmed=0;
for(let i=2;i<=trace.length;i++) {
  const part=drawTrail(world,smoothStroke(trace.slice(0,i)),true,map);
  assert.ok(part.jumps>=confirmed,'Lost a landing after touch '+i);
  confirmed=part.jumps;
}
assert.equal(confirmed,4);
const start=run.path.at(-1);
const back=drawTrail(world,line.slice().reverse(),true,map,start).beats[0].native;
assert.deepEqual(Array.from(back.legs,l=>l.animation),['jumpOff','jumpOff','jumpOff','jumpOff','crawl']);
assert.ok(pathLength([world.home,back.path.at(-1)])<1e-5);
assert.ok(!back.legs.some(l=>l.turnDuration));

const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const airLimit=16*Math.PI/180;
function checkTransfer(travel) {
  for(const [i,leg] of travel.legs.entries()) {
    if(leg.kind!=='hop')continue;
    const [a,b]=leg.path;
    const heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
    const takeoff=catMotionSample([leg],0).takeoffTime-(leg.runningPush??0);
    const flight=leg.launch.flightSeconds;
    for(let k=0;k<=120;k++) {
      const sample=catMotionSample([leg],takeoff+flight*k/120);
      assert.ok(Math.abs(wrap(sample.heading-heading))<=airLimit+1e-6,'Swivel in flight');
      assert.ok(sample.contactPhase<1e-6);
      for(const axis of [0,2])assert.ok(Math.abs(sample.position[axis]-a[axis]-(b[axis]-a[axis])*k/120)<1e-6);
    }
    const next=travel.legs[i+1];
    if(next?.kind==='hop') {
      const outgoing=catMotionSample([next],0).heading;
      assert.ok(Math.abs(wrap(catMotionSample([leg],leg.duration).heading-outgoing))<1e-6);
      if(Math.abs(wrap(outgoing-heading))>.8) {
        const impact=catMotionSample([leg],takeoff+flight);
        assert.ok(Math.abs(impact.headTurn)>.1 && Math.sign(impact.headTurn)===Math.sign(leg.landingTurn));
        assert.ok(Math.abs(leg.landingTurn)>.6);
      }
    }
  }
}
for(const travel of [run,walk,back,drawTrail(world,line.slice().reverse(),false,map,start).beats[0].native])checkTransfer(travel);

// A wall is not a sequence of floor cells. Retain the checkpoint as
// the finger moves off the board and let the next floor touch choose
// the landing. Both slow and fast routes must clear the shelf edge.
const floorTarget={x:-40,y:25};
const extended=drawTrail(world,[...line,floorTarget],true,map).beats[0].native;
checkTransfer(extended);
for(const fast of [true,false])for(const count of [1,8,32]) {
  const board=line.at(-1);
  const descent=Array.from({length:count},(_,i)=>{
    const t=(i+1)/count;
    return {x:board.x+t*(floorTarget.x-board.x),y:board.y+t*(floorTarget.y-board.y)};
  });
  for(let n=1;n<count;n++) {
    const live=drawTrail(world,smoothStroke([...line,...descent.slice(0,n)]),fast,map);
    assert.ok(live.jumps===4 || live.jumps===5,'Transient return over furniture on descent at '+n+'/'+count);
    assert.deepEqual(Array.from(live.beats[0].native.legs.slice(0,5),l=>l.supportId),ids);
  }
  const result=drawTrail(world,smoothStroke([...line,...descent]),fast,map);
  assert.equal(result.trimmed,undefined);
  assert.equal(result.jumps,5);
  const legs=result.beats[0].native.legs;
  assert.deepEqual(Array.from(legs.slice(0,-1),leg=>leg.supportId),ids);
  const drop=legs.at(-1);
  assert.equal(drop.animation,'jumpOff');
  assert.ok(drop.launch && catFlightClear(...drop.path,drop.arcHeight,map().world,true));
  assert.ok(Math.abs(drop.path[1][1]-world.home[1])<1e-6);
  assert.ok(Math.hypot(result.preview.at(-1).x-floorTarget.x,result.preview.at(-1).y-floorTarget.y)<.01);
}
// A marker never grants the cat the ability to cross a blocked passage,
// balance on a rail, or fly from the bookcase across a missing board.
const changed=objects=>({...world,objects});
const narrow={...first,collisionBoxes:first.collisionBoxes.map(b=>({...b,min:[b.min[0],b.min[1],b.max[2]-.1]}))};
assert.equal(trailLandings(narrow,changed([narrow])).length,0);
const missing=changed(world.objects.filter(o=>o!==first));
assert.ok(!trailMap(missing)().links.some(l=>l.leg.supportId===second.instanceId));
assert.ok(!trailMarkers(missing).some(p=>p.id===second.instanceId));
assert.deepEqual(Array.from(demoStroke(missing)),[]);
const closed=changed([{...chair,opened:true},...world.objects.slice(1)]);
assert.equal(trailMap(closed)().passes.length,0);
assert.equal(JSON.stringify(world),initial);
console.log('20 stroke variants and both directions, run',run.duration.toFixed(3),'walk',walk.duration.toFixed(3));

// Reproduce a finger loop traced from a screenshot of the previous room.
// Both endpoints touch the board, well away from its numbered landing.
// Keep this layout here so the case survives changes to the demo room.
const old=playRoom('shelfRun');
const offsets=[[-.738227993,.155026314],[-.63271445,.04983727],[-.19146574,-.06983689],
  [.06529502,-.31520479],[.41636388,-.32123337],[.90358858,-.19152781]];
const offset=i=>({x:offsets[i][0],y:offsets[i][1]});
old.roomPetOffset=offset(0);
old.placedDecorations=old.placedDecorations.filter(o=>ids.includes(o.instanceId));
old.placedDecorations.forEach((o,i)=>{o.offset=offset(i+1);o.wallFlipped=false;});
old.placedDecorations[3].scale=1.3;
const previous=playOptions(old).nativeWorld, graph=trailMap(previous);
const onShelf=trailLandings(previous.objects.at(-1),previous)[0];
const loop=[
  [462,296],[451,289],[436,285],[408,285],[384,289],[351,295],[337,306],[325,330],[320,359],
  [310,377],[302,380],[289,377],[274,363],[253,352],[235,350],[209,356],[185,370],[165,386],
  [141,416],[129,439],[132,466],[147,498],[169,525],[203,544],[230,562],[259,571],[302,575],
  [339,569],[376,555],[410,536],[453,504],[493,466],[522,433],[552,397],[580,367],[594,357],[612,351],
].map(([x,y])=>({x:(x-339)/2.062,y:(y-415)/2.062}));
for(const n of [1,3,7])for(const fast of [true,false]) {
  const stroke=smoothStroke(loop.slice(1).flatMap((b,i)=>Array.from({length:n},(_,j)=>({
    x:loop[i].x+(b.x-loop[i].x)*j/n,y:loop[i].y+(b.y-loop[i].y)*j/n,
  }))).concat(loop.at(-1)));
  for(const reverse of [false,true]) {
    const route=drawTrail(previous,reverse ? stroke.slice().reverse() : stroke,fast,graph,onShelf);
    assert.equal(route.blocked,undefined);
    assert.equal(route.trimmed,undefined);
    const legs=route.beats[0].native.legs;
    assert.ok(legs.some(l=>l.kind==='walk' && !l.supportId));
    assert.equal(legs.at(-1).supportId,reverse ? 'run-ledge' : 'run-finish');
  }
}
console.log('Screenshot loop at three densities, both speeds and both directions');

// A return through the chair can also end at a board edge. Verify that
// the chain from the exit does not trim the last jump to the bookcase.
const outer=(board,value)=>{
  const at=trailLandings(board,world)[0].slice();
  at[board.wallAxis===2 ? 0 : 2]=value;
  return projectWorld(at,world.width);
};
const around=[outer(first,0),...line.slice(0,5).reverse(),{x:-61,y:65},{x:-97,y:35},{x:-106,y:13},outer(second,.15)];
for(const reverse of [false,true])for(const fast of [true,false]) {
  const corner=drawTrail(world,reverse ? around.slice().reverse() : around,fast,map,start);
  assert.equal(corner.trimmed,undefined);
  assert.equal(corner.beats[0].native.legs.at(-1).supportId,reverse ? first.instanceId : second.instanceId);
}

enableActorCrossfade();
openSkin('orange');
const vertices=skinVertices('orange');
const boxes=fixtures.flatMap(o=>(o.collisionBoxes?.length?o.collisionBoxes:[o]).map(b=>({...b,id:o.instanceId})));
const shelfAdvances=[];
for(const [travel,fps] of [[run,24],[run,30],[run,60],[run,120],[walk,60],[back,30],[back,60],[back,120]]) {
  resetCatActor();
  const props={world:{...world,home:travel.path[0]},active:true};
  render({...props,playback:idle}); drawCat(0);
  const pads=['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'],planted=[];
  const turns=new Map();
  const pushes=new Map(), transitions=new Map();
  const torsoTrack=[];
  let lastTorso, lastPads, gatherFrames=0, fastestPad=0, peakPad=0;
  let tablePeak=-Infinity, tableRecoil=0, floorMin=Infinity, tailSpan=Infinity;
  let tailIn=0, tailOut=0, bookFeet, bookSpeed=0, bookPeak=0;
  const openingStance=[];
  let headEntry=0, headUnder=Infinity, headExit=0;
  let startSlip=0, startSpeed=0, previousStart, previousTable, tableSpeed=Infinity;
  let slip=0, supportGap=0, airYaw=0, pivots=0;
  let arrivals=0,heading,peakYaw=0,peak=0,wall=0;
  const loads=[[],[],[]];
  render({...props,playback:walking,activityKey:'drawn',travel,onRoomStepComplete:()=>arrivals++});
  for(let frame=0;frame<Math.ceil((travel.duration+2)*fps);frame++) {
    drawCat(1/fps);
    const state=actorState();
    const d=state.heading-(heading??state.heading);
    heading=state.heading;
    peakYaw=Math.max(peakYaw,Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))*fps);
    const {index,progress,contactPhase}=catMotionSample(travel.legs,state.elapsed);
    const leg=travel.legs[index];
    if(travel===run && index===0) {
      const height=point('head')[1]-run.path[0][1];
      if(state.elapsed>.14 && state.elapsed<.21)headEntry=Math.max(headEntry,height);
      if(state.elapsed>.5 && state.elapsed<.9)headUnder=Math.min(headUnder,height);
      if(state.elapsed>1.17 && state.elapsed<1.28)headExit=Math.max(headExit,height);
    }
    if(travel===run && (index===3 || index===4)) {
      const chest=point('chest'),hip=point('pelvis');
      const [x,,z]=run.legs[4].launch.velocity;
      torsoTrack.push([state.elapsed,((chest[0]+hip[0])*x+(chest[2]+hip[2])*z)/(2*Math.hypot(x,z))]);
    }
    if(travel===run && state.elapsed>0 && state.elapsed<.2) {
      const feet=pads.map(point);
      assert.ok(state.body.forces.filter(f=>f.normal>1e-6).length>=2,'Lost support on first stride');
      for(const [i,p] of feet.entries()) {
        if(previousStart)startSpeed=Math.max(startSpeed,pathLength([previousStart[i],p])*fps);
        if(state.body.forces[i].normal<=1e-6) {
          openingStance[i]=undefined;
          continue;
        }
        // Compare with the first loaded frame, so gradual sliding counts too.
        const anchor=openingStance[i]??=p;
        startSlip=Math.max(startSlip,Math.hypot(p[0]-anchor[0],p[2]-anchor[2]));
      }
      previousStart=feet;
    }
    if(travel===run && leg.supportId==='run-bookcase' && progress>=CAT_JUMP_TOUCHDOWN) {
      const top=bookcase.collisionBoxes.find(b=>Math.abs(b.max[1]-bookcase.max[1])<1e-5);
      for(const [i,pad] of pads.entries())if(state.body.forces[i].normal>1e-6) {
        const pos=point(pad);
        for(const k of [0,2])assert.ok(Math.min(top.max[k]-pos[k],pos[k]-top.min[k])>.045,'Loaded pad too near bookcase rim');
      }
      // The tail crosses below the hips in projection. Require visible
      // separation throughout and lateral extension on both sides.
      const hip=projectWorld(point('pelvis'),world.width),tip=projectWorld(point('tailTip'),world.width);
      if(contactPhase>.25)tailSpan=Math.min(tailSpan,Math.hypot(tip.x-hip.x,tip.y-hip.y));
      if(contactPhase<.4)tailIn=Math.max(tailIn,hip.x-tip.x);
      if(contactPhase>.8)tailOut=Math.max(tailOut,tip.x-hip.x);
      const forces=state.body.forces.map(f=>f.normal), feet=pads.map(point);
      assert.ok(Math.abs(wrap(d))*fps<=4.74,'Bookcase yaw exceeded 4.74 rad/s');
      assert.ok(forces.filter(f=>f>1e-6).length>=2,'Single paw on bookcase at '+state.elapsed);
      // Both hind pads should already be in their push stance as the
      // wrists trade support. Two loaded diagonals can look like a pivot.
      if(contactPhase>=.42) {
        assert.ok(Math.min(forces[2],forces[3])>1 && Math.max(forces[0],forces[1])>1,
          'Lost three-paw support in bookcase turn at '+state.elapsed);
        const left=projectWorld(feet[2],world.width),right=projectWorld(feet[3],world.width);
        assert.ok(Math.abs(left.x-right.x)>6,'Hind paws overlap in the bookcase view');
        assert.ok(point('chest')[1]-top.max[1]<.182,'Chest rose during bookcase wrist exchange');
      }
      if(contactPhase<.38)assert.ok(Math.min(forces[0],forces[1])>.2*(forces[0]+forces[1]),
        'Lost a wrist before hind contact at '+state.elapsed);
      bookPeak=Math.max(bookPeak,...forces);
      if(bookFeet)for(const i of [0,1])bookSpeed=Math.max(bookSpeed,pathLength([bookFeet[i],feet[i]])*fps);
      bookFeet=feet;
    }
    if(travel===run && state.elapsed>0 && state.elapsed<run.duration) {
      for(const [i,name] of pads.entries()) {
        const clearance=point(name)[1]-state.position[1]-.10*world.catScale;
        if(clearance>.0005)assert.ok(state.body.forces[i].normal<1e-6,
          name+' carries load '+clearance*1000+' mm above support at '+state.elapsed);
      }
    }
    if(travel===run && state.elapsed>=run.legs[0].duration-run.legs[1].runningPush &&
       state.elapsed<run.legs[0].duration+.05) {
      const torso=['chest','pelvis'].map(name=>point(name)[2]);
      if(lastTorso)for(const [i,z] of torso.entries())
        assert.ok((lastTorso[i]-z)*fps>.8,'Torso stalled at chair exit');
      lastTorso=torso;
      if(index===0) {
        const feet=pads.map(point);
        const grounded=p=>Math.abs(p[1]-state.position[1]-.10*world.catScale)<.0003;
        assert.ok(feet.some(grounded),'Lost floor support before launch');
        const normal=state.body.forces.map(f=>f.normal);
        const {launch,runningPush}=run.legs[1];
        const phase=1-(run.legs[0].duration-state.elapsed)/runningPush;
        const expected=launch.normal[Math.min(launch.normal.length-1,Math.floor(phase*launch.normal.length))];
        assert.ok(Math.abs(normal.reduce((a,b)=>a+b)-expected)<1e-5,'Lost push impulse');
        assert.ok(normal.filter(n=>n>1e-6).length>=2,'One pad took the whole push');
        if(lastPads)for(const [i,p] of feet.entries())
          fastestPad=Math.max(fastestPad,pathLength([lastPads[i],p])*fps);
        peakPad=Math.max(peakPad,...normal);
        assert.ok(normal[2]+normal[3]>0,'No hind support at '+state.elapsed);
        if(lastPads)for(const [i,p] of feet.entries())if(grounded(p) && grounded(lastPads[i]))
          assert.ok(Math.hypot(p[0]-lastPads[i][0],p[2]-lastPads[i][2])<.001,'Sliding during last stride');
        lastPads=feet;
        gatherFrames++;
      }
    }
    if(travel===run && (index===1 && progress>=CAT_JUMP_TOUCHDOWN ||
       index===2 && progress<CAT_JUMP_TAKEOFF)) {
      const [x,,z]=run.legs[2].launch.velocity;
      const chest=point('chest'),hip=point('pelvis');
      const along=((chest[0]+hip[0])*x+(chest[2]+hip[2])*z)/(2*Math.hypot(x,z));
      // Include wrist contact and compression, not only the clip change.
      if(previousTable)
        tableSpeed=Math.min(tableSpeed,(along-previousTable.along)/(state.elapsed-previousTable.time));
      previousTable={along,time:state.elapsed};
      tablePeak=Math.max(tablePeak,along);
      tableRecoil=Math.max(tableRecoil,tablePeak-along);
    }
    // Project the posed torso on the next launch bearing. Include
    // impact and the whole turn, even when the actor changes clips.
    const arrival=leg.stepTo && progress>=CAT_JUMP_TOUCHDOWN ? index :
      travel.legs[index-1]?.stepTo && progress<CAT_JUMP_TAKEOFF ? index-1 : -1;
    if(arrival>=0) {
      const current=travel.legs[arrival],next=travel.legs[arrival+1];
      const [x,,z]=next.launch.velocity;
      const chest=point('chest'),hip=point('pelvis');
      const along=((chest[0]+hip[0])*x+(chest[2]+hip[2])*z)/(2*Math.hypot(x,z));
      if(!transitions.has(arrival)) {
        const head=actorBones().head;
        const lead=wrap(Math.atan2(head[8],head[10])-state.heading)*Math.sign(current.landingTurn);
        assert.ok(lead>.42,'Look into the turn at first contact');
        const gazeError=wrap(Math.atan2(head[8],head[10])-Math.atan2(x,z));
        assert.ok(Math.abs(gazeError)<.21,'Head should already face the next shelf');
        transitions.set(arrival,{start:along,peak:along,back:0});
      }
      const m=transitions.get(arrival);
      if(travel===run && current.supportId==='run-bookcase') {
        // Follow the displayed torso across the clip seam. The hocks
        // should keep folding as the last wrist plants, then extend.
        if(m.previous && (contactPhase>=.71 || leg===next)) {
          const dt=state.elapsed-m.previous.time;
          assert.ok((along-m.previous.along)/dt>.50,'Slowed into the bookcase push at '+state.elapsed);
          if(leg===current || progress<.08)
            assert.ok((m.previous.height-hip[1])/dt>.06,'Held the bookcase crouch at '+state.elapsed);
        }
        m.previous={time:state.elapsed,along,height:hip[1]};
      }
      if(leg.stepTo && leg.supportId==='run-ledge') {
        const [left,right]=state.body.forces.map(f=>f.normal);
        const feet=pads.map(point);
        if(m.previousFeet)for(const [i,p] of feet.entries()) {
          const speed=pathLength([m.previousFeet[i],p])*fps;
          m.pawSpeed=Math.max(m.pawSpeed??0,speed);
          assert.ok(speed<3,'Paw whipped across the shelf during support');
        }
        m.previousFeet=feet;
        m.maxWrist=Math.max(m.maxWrist??0,left,right);
        assert.ok(m.maxWrist<95,'Wrist took the load alone');
        if(left+right>(m.force??0)) {
          m.force=left+right;
          m.share=Math.max(left,right)/m.force;
        }
      }
      m.peak=Math.max(m.peak,along);
      m.back=Math.max(m.back,m.peak-along);
      assert.ok(m.back<.002,'Recoiled on the board by '+m.back+' m');
    }
    if(leg.animation==='jumpOn' && leg.gatherSeconds && travel.legs[index-1]?.landingTurn &&
       progress<CAT_JUMP_TAKEOFF) {
      // Do not play the standing jump's backward rock after the hind
      // legs have already loaded during the supported turn.
      const chest=point('chest'),hips=point('pelvis');
      const along=((chest[0]+hips[0])*.5-state.position[0])*Math.sin(heading)+
        ((chest[2]+hips[2])*.5-state.position[2])*Math.cos(heading);
      const furthest=pushes.get(index)??along;
      assert.ok(furthest-along<.003,'Second crouch moved torso back '+(furthest-along)+' m');
      pushes.set(index,Math.max(furthest,along));
    }
    if(leg.kind==='hop' && progress>=CAT_JUMP_TAKEOFF && progress<CAT_JUMP_TOUCHDOWN) {
      const [a,b]=leg.path;
      const chest=point('chest'),hips=point('pelvis');
      const torso=Math.atan2(chest[0]-hips[0],chest[2]-hips[2]);
      airYaw=Math.max(airYaw,Math.abs(wrap(torso-Math.atan2(b[0]-a[0],b[2]-a[2]))));
    }
    if(leg.landingTurn && progress>=CAT_JUMP_TOUCHDOWN ||
       travel.legs[index-1]?.landingTurn && progress<CAT_JUMP_TAKEOFF) {
      const feet=pads.map(point);
      const gaps=feet.map(p=>Math.abs(p[1]-state.position[1]-.10*world.catScale));
      supportGap=Math.max(supportGap,Math.min(...gaps));
      if(progress>=CAT_JUMP_TOUCHDOWN) {
        pivots++;
        // Necessary grip bound only. Integrate the maximum yaw impulse
        // (radius * friction * pad load) for acceleration and braking.
        const {forces,points,centre,inertia}=state.body;
        const turn=turns.get(index)??{capacity:[0,0],momentum:0,carry:0,lag:0,remaining:0};
        // A rotating root alone leaves the torso centred over the same
        // point. Measure follow-through in the incoming flight direction.
        const chest=point('chest'),hips=point('pelvis');
        // Positive yaw turns +Z towards +X. The shoulders should lead.
        turn.remaining=Math.sign(leg.landingTurn)*((chest[0]-hips[0])*Math.cos(heading)-
          (chest[2]-hips[2])*Math.sin(heading));
        assert.ok(turn.remaining>-.002,'Hips led the supported turn');
        turn.lag=Math.max(turn.lag,turn.remaining);
        const [vx,,vz]=leg.launch.velocity;
        const x=(chest[0]+hips[0])/2-state.position[0],z=(chest[2]+hips[2])/2-state.position[2];
        turn.carry=Math.max(turn.carry,(vx*x+vz*z)/Math.hypot(vx,vz));
        const half=contactPhase<.5 ? 0 : 1;
        for(const [i,f] of forces.entries()) {
          const pad=points[11+4*i];
          const radius=Math.hypot(pad[0]-centre[0],pad[2]-centre[2]);
          turn.capacity[half]+=radius*PAW_GRIP*f.normal/fps;
        }
        turn.momentum=Math.max(turn.momentum,inertia[1]*Math.abs(wrap(d))*fps);
        turns.set(index,turn);
      }
      for(const [i,p] of feet.entries()) {
        if(gaps[i]>.0003)planted[i]=undefined;
        else {
          planted[i]??=p;
          slip=Math.max(slip,Math.hypot(p[0]-planted[i][0],p[2]-planted[i][2]));
        }
        if(progress>=CAT_JUMP_TOUCHDOWN && gaps[i]>.0005)
          assert.ok(state.body.forces[i].normal<1e-6,'Airborne paw carries impact');
      }
    } else planted.length=0;
    if(travel===run || travel===back) {
      const join=index-(travel===back ? 0 : 1);
      const slot=progress>=.82 ? loads[join] : progress<=.08 ? loads[join-1] : undefined;
      if(slot)slot.push(point('chest')[1]-state.position[1]);
    }
    // Check every displayed frame during both crawl blends, including
    // the few milliseconds when only the hock fur can touch the floor.
    const blend=travel===run && index===0 && state.elapsed>0 &&
      (state.elapsed<.15 || state.elapsed>leg.duration-.2);
    if(!blend && fps>30 && frame%(fps/30))continue;
    const nearby=boxes.filter(b=>state.position.every((v,k)=>v<b.max[k]+.7 && v>b.min[k]-.7));
    vertices(actorBones(),(x,y,z,name)=>{
      if(travel===run && index===0 && state.elapsed>0)floorMin=Math.min(floorMin,y-run.path[0][1]);
      peak=Math.max(peak,y);
      wall=Math.max(wall,Math.abs(x),Math.abs(z));
      for(const {min,max,id} of nearby) {
        const overlap=Math.min(x-min[0],max[0]-x,y-min[1],max[1]-y,z-min[2],max[2]-z);
        if(overlap>.0001)assert.fail([fps,travel.gait,state.elapsed,id,name,overlap].join(' '));
      }
    });
  }
  if(travel===run || travel===back)for(const heights of loads) {
    assert.ok(heights.length>=2);
    const rise=Math.max(...heights)-heights[0];
    assert.ok(rise<.014,'Torso stood up between jumps by '+rise+' m');
  }
  console.log(fps,'FPS. Torso in flight', (airYaw*180/Math.PI).toFixed(2),'deg, planted slip',(slip*1000).toFixed(3),'mm, gap',(supportGap*1000).toFixed(3),'mm');
  assert.equal(turns.size,2);
  if(travel===run) {
    assert.ok(headUnder>.13 && headUnder<.16 && Math.min(headEntry,headExit)-headUnder>.04,
      'Duck below the chair and lift the head again before launch '+[headEntry,headUnder,headExit]);
    console.log(fps,'FPS lowest crawl vertex',(1000*floorMin).toFixed(3),'mm, projected tail span',tailSpan.toFixed(2));
    assert.ok(Number.isFinite(floorMin) && floorMin>-.0002,'Crawl mesh below floor');
    assert.ok(Number.isFinite(tailSpan) && tailSpan>8,'Tail hidden behind the body');
    assert.ok(tailIn>9 && tailOut>9,'Tail did not sweep through the turn');
    console.log(fps,'FPS bookcase peak pad',bookPeak.toFixed(1),'N, wrist speed',bookSpeed.toFixed(2),'m/s');
    assert.ok(bookPeak<55 && bookSpeed<2.5,'Abrupt bookcase transfer');
    assert.ok(Number.isFinite(tablePeak) && tableRecoil<.002,'Rocked back on the table '+tableRecoil);
    console.log(fps,'FPS first stride slip',(startSlip*1000).toFixed(3),'mm, peak paw speed',
      startSpeed.toFixed(2),'m/s, minimum torso speed across table support',tableSpeed.toFixed(3),'m/s');
    assert.ok(previousStart && startSlip<.0005 && startSpeed<6.2,'First stride slipped or snapped');
    assert.ok(Number.isFinite(tableSpeed) && tableSpeed>.45,'Paused between table landing and takeoff');
    console.log(fps,'FPS table recoil',(tableRecoil*1000).toFixed(3),'mm');
    console.log(fps,'FPS crawl push, peak pad',peakPad.toFixed(1),'N, paw speed',fastestPad.toFixed(2),'m/s');
    assert.ok(peakPad<125 && fastestPad<6.2,'Excessive load or whip on the last stride');
    assert.equal(pushes.size,2);
    assert.ok(gatherFrames>=Math.floor(.125*fps)-1);
    assert.equal(transitions.size,2);
    for(const [index,m] of transitions) {
      assert.ok(m.peak-m.start>.065,'Pivoted in place');
      if(run.legs[index].supportId==='run-bookcase')
        assert.ok(m.peak-m.start>.21,'The side step disappeared into the pivot');
      if(run.legs[index].supportId==='run-ledge') {
        // Sampling only the frames wholly inside contact drops up to
        // two frame intervals. Compare the same physical time window.
        const lift=run.legs.slice(0,index+1).reduce((t,l)=>t+l.duration,0)+run.legs[index+1].gatherSeconds;
        const leg=run.legs[index];
        const touch=lift-run.legs[index+1].gatherSeconds-leg.duration+leg.gatherSeconds+leg.flightSeconds;
        const at=t=>{
          const i=torsoTrack.findIndex(([time])=>time>=t);
          const [a,b]=torsoTrack[i-1],[c,d]=torsoTrack[i];
          return b+(d-b)*(t-a)/(c-a);
        };
        shelfAdvances.push(at(lift)-at(touch));
        assert.ok(shelfAdvances.at(-1)>.235,'Lost forward momentum on the short shelf');
        assert.ok(Math.max(...shelfAdvances)-Math.min(...shelfAdvances)<.005,'Frame-dependent shelf stride');
        console.log(fps,'FPS advance from contact to lift',(1000*shelfAdvances.at(-1)).toFixed(2),'mm');
        assert.ok(m.force>100 && m.share<.62,'Distribute the landing between the wrists');
        console.log(fps,'FPS peak forelimb load',m.force.toFixed(1),'N, larger share',Math.round(100*m.share)+'%, peak single wrist',m.maxWrist.toFixed(1),'N, paw speed',m.pawSpeed.toFixed(2),'m/s');
      }
      console.log(fps,travel.legs[index].supportId,'advance',(1000*(m.peak-m.start)).toFixed(2),
        'mm, recoil',(1000*m.back).toFixed(3),'mm');
    }
  }
  for(const turn of turns.values()) {
    const stepping=travel===run;
    console.log('Shoulder lead',(turn.lag*1000).toFixed(2),'mm, carry',(turn.carry*1000).toFixed(2),'mm');
    assert.ok(turn.lag>(stepping ? .015 : .004) && turn.lag<(stepping ? .05 : .020) &&
      Math.abs(turn.remaining)<.002,'Pelvis must follow and realign before launch');
    assert.ok(turn.momentum>0 && Math.min(...turn.capacity)>turn.momentum);
    if(travel!==walk)assert.ok(turn.carry>.020 && turn.carry<.055,'Torso carry '+turn.carry+' m');
  }
  assert.ok(pivots>=8 && airYaw<airLimit+.02 && slip<.001 && supportGap<.002);
  assert.equal(arrivals,1);
  assert.ok(peakYaw<4.81 && peak<2.65 && wall<2.35,JSON.stringify({peakYaw,peak,wall}));
  console.log(travel===back?'reverse':travel.gait,fps,'FPS. Peak yaw',peakYaw.toFixed(2),'rad/s, height',peak.toFixed(3),'m');
}

// Reproduce a delayed first callback on both sides of the run. The idle
// preview has already oriented the cat when the child presses the button.
{
  const props={world,active:true};
  const [start,next]=run.legs[0].path;
  const heading=Math.atan2(next[0]-start[0],next[2]-start[2]);
  resetCatActor();
  render({...props,playback:idle,travel:{path:[start],heading,duration:0,distance:0,jump:false}});
  for(let i=0;i<60;i++)drawCat(1/60);
  render({...props,playback:walking,activityKey:'trail-1-0',travel:run});
  drawCat(.105);
  assert.ok(actorState().elapsed>0 && actorState().elapsed<=1/60,'Skipped the opening crouch');
  for(let i=0;i<360 && !actorState().roomComplete;i++)drawCat(1/60);
  assert.ok(actorState().roomComplete);
  for(let i=0;i<6;i++)drawCat(1/60);
  const [x,y,z]=run.path.at(-1);
  const headYaw=()=>Math.atan2(actorBones().head[8],actorBones().head[10]);
  const startYaw=headYaw();
  let last=startYaw,peak=0;
  render({...props,playback:idle,commandAttention:{id:1234,issuedAt:Date.now()-113,
    trailFinish:'course',target:[x+.5,y+.65,z+.5]}});
  for(let i=0;i<18;i++) {
    drawCat(i===0 ? .113 : 1/60);
    const yaw=headYaw();
    if(!i)assert.ok(Math.abs(wrap(yaw-startYaw))<.01,'Head snapped into finish');
    peak=Math.max(peak,Math.abs(wrap(yaw-last)));
    last=yaw;
  }
  assert.ok(peak<.05 && wrap(last-startYaw)>.25,'Expected a gradual look back');
  console.log('Delayed command frames, peak finish head turn',(peak*180/Math.PI).toFixed(2),'deg/frame');
}

// Check the deformed body through the additional landing, including
// the turn from the last shelf into the drop. Keep the four-jump case
// above as a separate test of finishing on the shelf.
const finish=extended.legs.at(-1),impact=finish.gatherSeconds+finish.flightSeconds;
const braking=finish.duration-impact;
assert.ok(finish.stepTo && !finish.landingTurn && braking>.30 && braking<.38);
assert.ok(load('@/utils/native-room-collisions').clearLine(finish.path[1],finish.stepTo,map().world));
// Occupying the earlier catch must restore the direct jump to the flag.
const crowded={...world,toyClearance:{center:finish.path[1],radius:.05}};
const directDrop=drawTrail(crowded,[...line,floorTarget],true).beats[0].native.legs.at(-1);
assert.ok(!directDrop.stepTo && pathLength([directDrop.path[1],finish.stepTo])<1e-6);
assert.ok(Math.abs(directDrop.flightSeconds-finish.flightSeconds)<1e-6,'Changed the vertical flight');
// A new stroke can extend the preview or depart after the cat stops.
// Both use the flag, several pixels beyond the initial wrist contact.
const nextFlag={x:-60,y:40},arrival=extended.path.at(-1);
const joined=drawTrail(world,[...line,floorTarget,{...nextFlag,strokeStart:true}],true,map);
const continued=drawTrail(world,[floorTarget,nextFlag],true,map,arrival);
assert.ok(pathLength([continued.beats[0].native.path[0],arrival])<1e-6);
assert.ok(pathLength([joined.beats[0].native.legs.at(-1).path[0],arrival])<1e-6);
for(const [travel,preview,flag] of [
  [extended,previewInk(extended.legs,world.width),floorTarget],
  [joined.beats[0].native,joined.preview,nextFlag],
  [continued.beats[0].native,continued.preview,nextFlag],
]) {
  const end=travel.path.at(-1);
  assert.ok(pathLength([end,catMotionSample(travel.legs,travel.duration).position])<1e-6);
  for(const p of [projectWorld(end,world.width),preview.at(-1)])
    assert.ok(Math.hypot(p.x-flag.x,p.y-flag.y)<.01,'Floor catch changed the flag');
}
const after=catMotionSample([finish],impact+1e-5).position;
for(const k of [0,2]) {
  const entry=(after[k]-finish.path[1][k])/1e-5;
  assert.ok(Math.abs(entry-finish.launch.velocity[k]*finish.launch.scenePerMetre)<.001,'Brake interrupted flight velocity');
}
for(const fps of [30,60,120]) {
  resetCatActor();
  const props={world,active:true};
  render({...props,playback:idle});drawCat(0);
  render({...props,playback:walking,activityKey:'trail-2-0',travel:extended});
  let previous,peak=0,stagger=0,catchAt,bothAt,furthest=-Infinity,firstContact;
  const [vx,,vz]=extended.legs.at(-1).launch.velocity;
  const alongDrop=p=>(p[0]*vx+p[2]*vz)/Math.hypot(vx,vz);
  let braced=0,sternum=Infinity,look=0,shoulderLead=0;
  const wristSteps=[],loadedPads=[];
  let lastMid,slowest=Infinity,pitch=0,tuck=Infinity,extension=0,elbow=Infinity;
  const torso=[],pads=['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'];
  const contacts=pads.map(()=>[]);
  let slip=0;
  for(let i=0;i<Math.ceil((extended.duration+1)*fps);i++) {
    drawCat(1/fps);
    const state=actorState();
    if(state.elapsed<run.duration-.65)continue;
    const sample=catMotionSample(extended.legs,state.elapsed);
    const chest=point('chest'),hip=point('pelvis');
    const mid=chest.map((v,k)=>(v+hip[k])/2),along=alongDrop(mid);
    if(sample.index===extended.legs.length-2 && sample.progress>=CAT_JUMP_TOUCHDOWN ||
       sample.index===extended.legs.length-1 && sample.progress<CAT_JUMP_TAKEOFF) {
      // Measure the posed torso on both horizontal axes through the
      // supported turn, including the seam between the two jump clips.
      if(sample.index===extended.legs.length-2 && sample.contactPhase<.4) {
        const [left,right]=state.body.forces.map(f=>f.normal);
        assert.ok(Math.min(left,right)>.20*(left+right),'Missing paired wrist support '+[fps,state.elapsed,left,right]);
        sternum=Math.min(sternum,chest[1]-state.position[1]);
        const head=actorBones().head;
        look=Math.max(look,wrap(Math.atan2(head[8],head[10])-state.heading));
        braced++;
      }
      if(sample.index===extended.legs.length-2) {
        // The gaze leads during the brace. The shoulders pass the hips
        // as the inside wrist steps and the other still carries weight.
        const side=(chest[0]-hip[0])*Math.cos(state.heading)-(chest[2]-hip[2])*Math.sin(state.heading);
        for(const [j,name] of pads.entries()) {
          const pad=point(name),lift=pad[1]-state.position[1]-.10*world.catScale;
          if(state.body.forces[j].normal>0) {
            loadedPads[j]??=pad;
            assert.ok(pathLength([loadedPads[j],pad])<.001,'Loaded shelf pad drifted');
          } else loadedPads[j]=undefined;
          if(j<2 && lift>.024) {
            assert.ok(!loadedPads[j] && state.body.forces[1-j].normal>0,'Missing wrist weight transfer');
            if(wristSteps.at(-1)!==j)wristSteps.push(j);
            if(j===1)shoulderLead=Math.max(shoulderLead,side);
          }
        }
      }
      if(lastMid)slowest=Math.min(slowest,Math.hypot(mid[0]-lastMid[0],mid[2]-lastMid[2])*fps);
      lastMid=mid;
      firstContact??=along;
      furthest=Math.max(furthest,along);
      assert.ok(furthest-along<.003,'Rocked backwards before drop');
    }
    if(sample.index===extended.legs.length-1 && sample.progress>.30 && sample.progress<.53) {
      stagger=Math.max(stagger,Math.abs(point('L.front.paw')[1]-point('R.front.paw')[1]));
    }
    if(sample.index===extended.legs.length-1 && sample.progress>=.48 && sample.progress<CAT_JUMP_TOUCHDOWN) {
      const rear=hip[1]-point('L.rear.paw')[1];
      if(sample.progress<.56) {
        pitch=Math.max(pitch,Math.atan2(hip[1]-chest[1],alongDrop(chest)-alongDrop(hip)));
        tuck=Math.min(tuck,rear);
      }
      if(sample.progress>.62) {
        extension=Math.max(extension,rear);
        // The elbow opens before the forepaw catches the floor.
        const joint=point('L.forelegjoint1');
        const upper=point('L.forelegjoint0').map((v,k)=>v-joint[k]);
        const lower=point('L.carpus').map((v,k)=>v-joint[k]);
        const dot=upper.reduce((sum,v,k)=>sum+v*lower[k],0);
        elbow=Math.min(elbow,Math.acos(dot/(Math.hypot(...upper)*Math.hypot(...lower))));
      }
    }
    if(sample.index===extended.legs.length-1)torso.push([sample.actionTime-impact,along]);
    if(sample.index===extended.legs.length-1 && sample.progress>=CAT_JUMP_TOUCHDOWN) {
      for(const [j,name] of pads.entries()) {
        const pad=point(name),landings=contacts[j];
        if(pad[1]>world.home[1]+.10*world.catScale+.0005) {
          assert.equal(state.body.forces[j].normal,0,'Airborne pad took load');
          continue;
        }
        if(landings.at(-1)?.frame!==i-1)landings.push({pad});
        landings.at(-1).frame=i;
        slip=Math.max(slip,pathLength([landings.at(-1).pad,pad]));
      }
    }
    if(sample.index===extended.legs.length-1 && sample.progress>=CAT_JUMP_TOUCHDOWN && sample.progress<.82) {
      const [lead,second]=state.body.forces.map(f=>f.normal);
      assert.ok(lead>0,'Missing lead wrist support');
      catchAt??=state.elapsed;
      if(second>0)bothAt??=state.elapsed;
      if(point('R.front.paw')[1]-point('L.front.paw')[1]>.0005)
        assert.equal(second,0,'Airborne second wrist carried load');
    }
    if(previous!==undefined)peak=Math.max(peak,Math.abs(wrap(state.heading-previous))*fps);
    previous=state.heading;
    const nearby=boxes.filter(b=>state.position.every((v,k)=>v<b.max[k]+.7 && v>b.min[k]-.7));
    vertices(actorBones(),(x,y,z,name)=>{
      if(y<world.home[1]-.0002 || Math.max(Math.abs(x),Math.abs(z))>2.35)
        assert.fail('Out of bounds during descent '+[fps,state.elapsed,name,x,y,z]);
      for(const {min,max,id} of nearby)
        if(Math.min(x-min[0],max[0]-x,y-min[1],max[1]-y,z-min[2],max[2]-z)>.0001)
          assert.fail('Descent overlap '+[fps,state.elapsed,name,id]);
    });
    if(state.roomComplete)break;
  }
  assert.ok(actorState().roomComplete && peak<4.81 && pathLength([actorState().position,extended.path.at(-1)])<1e-5);
  assert.ok(furthest-firstContact>.08,'Paused on the upper shelf');
  assert.ok(braced>=Math.floor(.10*fps),'Both forepaws must brace before the step');
  assert.ok(sternum<.60*world.catScale,'Stiff forelegs before the floor drop');
  assert.ok(look>.55 && shoulderLead>.022,'Missing head and shoulder lead before the drop');
  assert.deepEqual(wristSteps,[1,0],'Expected a clear step from each wrist on the upper shelf');
  assert.ok(slowest>.45 && Number.isFinite(slowest),'Stalled in the upper turn at '+slowest+' m/s');
  assert.ok(pitch>.68 && extension-tuck>.075,'Missing pitch and hind-leg release on the drop');
  assert.ok(elbow>2.2 && Number.isFinite(elbow),'Lead elbow folded before impact');
  // Impact can fall between displayed frames. Compare the same physical
  // intervals at each frame rate, including the first 67 ms of braking.
  const at=t=>{
    const i=torso.findIndex(([time])=>time>=t);
    const [a,b]=torso[i-1],[c,d]=torso[i];
    return b+(d-b)*(t-a)/(c-a);
  };
  const settled=torso.at(-1)[1],carry=settled-at(0),speed=(at(.09)-at(.044))/.046;
  assert.ok(carry>.15 && carry<.20 && speed>.9 && settled-at(.15)>.01,'Abrupt stop after floor catch');
  assert.ok(Math.max(...torso.map(([,p])=>p))-settled<.003,'Rocked back after floor catch');
  assert.deepEqual(contacts.map(c=>c.length),[2,2,1,1],'Expected one step per wrist and no hind shuffle');
  const [first,second]=contacts.slice(0,2).map(([a,b])=>alongDrop(b.pad)-alongDrop(a.pad));
  assert.ok(first>second && second>.06 && slip<.001,'Wrist exchange or planted pad drift '+slip);
  console.log(fps,'FPS. Upper turn minimum',slowest.toFixed(3),'m/s, floor carry',(carry*1000).toFixed(1),
    'mm, speed at 67 ms',speed.toFixed(2),'m/s, planted slip',(slip*1000).toFixed(3),'mm');
  assert.ok(stagger>.05 && stagger<.12,'Expected a staggered reach on the high drop');
  assert.ok(bothAt>catchAt && Math.abs(bothAt-catchAt-.038)<=1/fps,'Expected both wrists to share the catch after the lead contact');
  console.log(fps,'FPS. Optional floor finish',extended.duration.toFixed(3),'s, peak yaw',peak.toFixed(2),'rad/s, wrist stagger',(1000*stagger).toFixed(1),'mm');
}

// A steeper turn towards the centre brings the free end of the tail
// closest to the wall just as the hind legs straighten for takeoff.
const inward=drawTrail(world,[...line,{x:0,y:0}],true,map).beats[0].native;
assert.equal(inward.legs.at(-1).animation,'jumpOff');
for(const fps of [30,60,120]) {
  resetCatActor();
  const props={world,active:true};
  render({...props,playback:idle});drawCat(0);
  render({...props,playback:walking,activityKey:'trail-inward',travel:inward});
  let edge=0;
  for(let i=0;i<Math.ceil((inward.duration+1)*fps);i++) {
    drawCat(1/fps);
    const state=actorState();
    if(state.elapsed>=run.duration-.3)vertices(actorBones(),(x,y,z)=>{
      edge=Math.max(edge,Math.abs(x),Math.abs(z));
    });
    if(state.roomComplete)break;
  }
  assert.ok(actorState().roomComplete && edge>2.3 && edge<=2.35,'Wall clearance during inward launch '+[fps,edge]);
  console.log(fps,'FPS. Minimum wall clearance on inward launch',((2.35-edge)*1000).toFixed(1),'mm');
}

// Aiming almost vertically down the wall used to either lose the drop
// or put the pelvis and hind toes through the top shelf. Keep the
// correction small and show the actual safe endpoint in the preview.
for(const x of [-35,-28]) {
  const aim={x,y:0};
  const result=drawTrail(world,[...line,aim],true,map);
  assert.equal(result.jumps,5);
  const travel=result.beats[0].native,flag=result.preview.at(-1);
  const actual=projectWorld(travel.path.at(-1),world.width);
  assert.ok(Math.hypot(flag.x-x,flag.y)<9 && Math.hypot(actual.x-flag.x,actual.y-flag.y)<.01);
  resetCatActor();
  const props={world,active:true};
  render({...props,playback:idle});drawCat(0);
  render({...props,playback:walking,activityKey:'trail-lip',travel});
  const shelf=boxes.filter(b=>b.id===second.instanceId);
  for(let i=0;i<Math.ceil((travel.duration+1)*60);i++) {
    drawCat(1/60);
    const state=actorState();
    if(state.elapsed>=travel.duration-1.1)vertices(actorBones(),(x,y,z,name)=>{
      for(const {min,max} of shelf)
        if(Math.min(x-min[0],max[0]-x,y-min[1],max[1]-y,z-min[2],max[2]-z)>.0001)
          assert.fail('Clipped the shelf on a short descent '+[name,state.elapsed]);
    });
    if(state.roomComplete)break;
  }
  assert.ok(actorState().roomComplete && pathLength([actorState().position,travel.path.at(-1)])<1e-5);
}
