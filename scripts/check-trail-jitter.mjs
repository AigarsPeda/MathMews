/** Compare finger samples, the live line and the native cat at several rates. */
import assert from 'node:assert/strict';
import {openSkin,resetCatActor,drawCat,render,actorState,walking,idle,enableActorCrossfade} from './check-cat-turning.mjs';
import {createGameLoader} from './game-loader.mjs';
const load=createGameLoader();
const {playRoom,playOptions}=load('@/scripts/native/apartment-play/room');
const {drawTrail,smoothStroke,steadyBow,straightExtension,trailMap,trailMarkers}=load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
const {FLOOR_Y,unprojectFloor}=load('@/utils/native-room-world');

// Real route playback, not just differences in the preview polyline.
const width=361,home=unprojectFloor({x:-60,y:30},FLOOR_Y,width);
const world={home,width,height:420,catScale:.28548,radius:.297,objects:[]};
const begin=[[-60,30],[-30,30]],end=[[28,30],[60,30]];
const examples={
  retrace:[...begin,[1,30],[-4,30],[2,30],[-1,30],...end],
  spike:[...begin,[0,30],[0,35],[0,30],...end],
  saw:Array.from({length:41},(_,i)=>[-60+i*3,i===0||i===40?30:30+(i%2?3:-3)]),
  lift:[...begin,...end,[57,33]],
  behind:[[-62,30],...end],
  offset:[[-62,32],[-61,31],[-60,30],...end],
  start:[[-60,30],[-64,31],[-58,32],...end],
  tremor:[...begin,[0,30],[2,34],[4,28],[6,33],[8,30],...end],
  knot:[...begin,[0,30],[4,30],[4,34],[0,34],[0,30],...end],
};
enableActorCrossfade();openSkin('orange');
const ink=points=>smoothStroke(points.map(([x,y])=>({x,y})));
const props={world,active:true};
for(const [id,points] of Object.entries(examples)) {
  const stroke=ink(points);
  for(const fast of [true,false]) {
    const result=drawTrail(world,stroke,fast);
    const direct=drawTrail(world,[stroke[0],stroke.at(-1)],fast);
    assert.deepEqual(result.preview,direct.preview,id+' should follow the straight line');
    const travel=result.beats[0].native;
    assert.equal(travel.legs.length,1,id+' split into repeated turns');
    assert.ok(Math.abs(travel.duration-direct.beats[0].native.duration)<.001);
    if(!fast)continue;
    resetCatActor();render({...props,playback:idle});drawCat(0);
    render({...props,playback:walking,activityKey:'jitter',travel});
    let prior,turn=0;
    for(let i=0;i<360;i++) {
      drawCat(1/60);
      const state=actorState();
      if(state.elapsed<=0)continue;
      const d=state.heading-(prior??state.heading);
      turn+=Math.abs(Math.atan2(Math.sin(d),Math.cos(d)));
      prior=state.heading;
      if(state.roomComplete)break;
    }
    assert.ok(actorState().roomComplete && turn<.06,id+' excess turn '+turn);
    console.log(id,travel.duration.toFixed(3),'s, cumulative turn',(turn*180/Math.PI).toFixed(2),'degrees');
  }
}
// A deliberate return may consist entirely of small touches.
const retrace=[...begin,[15,30],...Array.from({length:27},(_,i)=>[14-i,30]),...end];
assert.equal(drawTrail(world,ink(retrace),true).beats[0].native.legs.length,3);
assert.ok(drawTrail(world,ink([...begin,[0,10],...end]),true).preview.some(p=>p.y<13));

// A single twitch should not erase a smooth, shallow arc.
for(const dy of [-3,0,3]) {
  const arc=Array.from({length:41},(_,i)=>[-60+3*i,30-5*Math.sin(Math.PI*i/40)+(i===20?dy:0)]);
  const result=drawTrail(world,ink(arc),true);
  const height=30-Math.min(...result.preview.map(p=>p.y));
  assert.ok(height>4 && height<6,'Shallow arc height '+height);
  assert.equal(result.beats[0].native.legs.length,1);
}

// Rotate the whole noisy stroke to avoid assuming horizontal screen axes.
for(let i=0;i<16;i++) {
  const ux=Math.cos(i*Math.PI/8),uy=Math.sin(i*Math.PI/8);
  const start={x:-40*ux,y:30-40*uy};
  const scene={...world,home:unprojectFloor(start,FLOOR_Y,width)},map=trailMap(scene);
  for(const n of [10,20,40,80])for(const w of [1,2,3,4,5]) {
    const points=Array.from({length:n+1},(_,j)=>{
      const t=(j/n-.5)*80,d=j===0||j===n?0:w*(j%2?1:-1);
      return {x:t*ux+d*uy,y:30+t*uy-d*ux};
    });
    const result=drawTrail(scene,smoothStroke(points),true,map);
    const travel=result.beats[0].native;
    assert.equal(result.trimmed,undefined);
    assert.equal(travel.legs.length,1,[i,n,w].join('/'));
    const direct=Math.hypot(...travel.path[0].map((x,k)=>x-travel.path.at(-1)[k]));
    assert.ok(travel.distance<=1.01*direct);
  }
}
console.log('320 rotated swipes at four sampling densities and five noise levels');

// A first stroke can wobble along and across its intended path.
// Include the final touch and compare with a direct route to that lift.
for(let dir=0;dir<8;dir++) {
  const u=Math.cos(dir*Math.PI/4),v=Math.sin(dir*Math.PI/4);
  const point=(a,b)=>({x:u*a-v*b,y:30+v*a+u*b});
  const scene={...world,home:unprojectFloor(point(-40,0),FLOOR_Y,width)},map=trailMap(scene);
  for(const n of [12,24,40,80])for(let seed=1;seed<=12;seed++)for(const amp of [2,3,4]) {
    let state=seed;
    const noise=()=>{
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      return (state/2**31-1)*amp;
    };
    const points=Array.from({length:n+1},(_,i)=>i ? point(80*i/n-40+noise(),noise()) : point(-40,0));
    const result=drawTrail(scene,smoothStroke(points),true,map).beats[0].native;
    const direct=drawTrail(scene,[points[0],points.at(-1)],true,map).beats[0].native;
    assert.equal(result.legs.length,1,[dir,n,seed,amp].join('/'));
    assert.ok(result.duration<=direct.duration*1.3);
    assert.ok(Math.hypot(...result.path.at(-1).map((v,k)=>v-direct.path.at(-1)[k]))<1e-8);
  }
}
console.log('1152 fresh two-axis tremor strokes, including noisy lift');

// Rotate and mirror two successive corners. A fit across all three arms
// can move the first corner and leave the middle arm full of pivots.
for(let dir=0;dir<8;dir++)for(const sign of [-1,1]) {
  const u=Math.cos(dir*Math.PI/4),v=Math.sin(dir*Math.PI/4);
  const point=(x,y)=>({x:u*x-sign*v*y,y:30+v*x+sign*u*y});
  const start=point(-44,-18),end=point(44,18);
  const scene={...world,home:unprojectFloor(start,FLOOR_Y,width)},map=trailMap(scene);
  const base=drawTrail(scene,[start,point(0,-18),point(0,18),end],true,map).beats[0].native;
  for(const n of [12,24,40,80]) {
    const label=[dir,sign,n].join('/');
    const points=[start];
    for(let arm=0;arm<3;arm++)for(let i=1;i<=n;i++) {
      const t=i/n,d=i<n ? 4*Math.sin(1.7*i) : 0;
      points.push(arm===0 ? point(-44+44*t,-18+d) : arm===1 ? point(d,-18+36*t) : point(44*t,18+d));
    }
    const result=drawTrail(scene,smoothStroke(points),true,map);
    const travel=result.beats[0].native;
    assert.equal(result.trimmed,undefined,label);
    assert.equal(travel.legs.length,base.legs.length,label);
    assert.ok(Math.abs(travel.duration-base.duration)<.05,label);
    assert.ok(Math.hypot(...travel.path.at(-1).map((v,k)=>v-base.path.at(-1)[k]))<1e-8,label);

    const curve=smoothStroke(Array.from({length:n+1},(_,i)=>
      point(-44+64*i/n,-18+5*Math.sin(2*Math.PI*i/n)+(i<n ? .5*Math.sin(1.7*i) : 0))));
    assert.ok(!straightExtension(curve,1,[]),label);
    const route=drawTrail(scene,curve,true,map);
    const offsets=route.preview.map(p=>sign*(-v*p.x+u*(p.y-30))+18);
    assert.ok(Math.max(...offsets)>3.5 && Math.min(...offsets)<-3.5,label);
  }
}
console.log('64 rotated, mirrored double corners and 64 shallow S strokes with tremor');

// Do not give the last noisy touch extra weight when estimating the
// direction. Rotate both axes and test the same grabs at different zooms.
for(const scale of [1,1.5,2])for(let i=0;i<16;i++) {
  const ux=Math.cos(i*Math.PI/8),uy=Math.sin(i*Math.PI/8);
  const point=(x,y)=>({x:(x*ux-y*uy)/scale,y:(x*uy+y*ux)/scale});
  const stroke=Array.from({length:41},(_,j)=>point(j,4*Math.sin(1.7*j)));
  const straight=(line,stops=[])=>straightExtension(smoothStroke(line),scale,stops);
  assert.ok(straight(stroke),'Noisy lift at '+i+'/'+scale);
  assert.ok(!straight([...stroke,point(28,0)]),'Preserve a retraced end');
  assert.ok(!straight([...stroke,point(42,12)]),'Preserve a hook after tremor');
  const diagonal=Array.from({length:41},(_,j)=>point(j,.75*j+2*Math.sin(1.7*j)));
  assert.ok(!straight([...diagonal,point(40,42)]),'A hook cannot tilt the underlying diagonal');
  assert.ok(!straight(stroke,[{screen:smoothStroke(stroke)[20]}]),'Keep intermediate landings');
  const hook=Array.from({length:33},(_,j)=>point(j,0));
  hook.push(point(35,1),point(37,3),point(37,6),point(35,8));
  assert.ok(!straight(hook),'A narrow hook is not a noisy lift');
  for(const n of [24,36,48,64])for(const sign of [-1,1]) {
    const points=Array.from({length:n+1},(_,j)=>{
      const t=(1-Math.cos(Math.PI*j/n))/2;
      const noise=j && j<n ? 1.5*Math.sin(.85*j+i) : 0;
      return point(44*t,sign*5*Math.sin(Math.PI*t)+noise);
    });
    const line=smoothStroke(points);
    assert.ok(!straightExtension(line,scale,[]),'An eased bow with tremor must not become a line');
    const arc=steadyBow(line,scale,[]);
    assert.equal(arc[0],points[0]);
    assert.equal(arc.at(-1),points.at(-1));
    const height=Math.max(...arc.map(p=>sign*(p.y*ux-p.x*uy)*scale));
    assert.ok(height>4 && height<5.5,`Bow at ${i}/${scale}/${n} has height ${height}`);
    assert.equal(steadyBow(line,scale,[{screen:line[n/2]}]),line,'Keep an intermediate landing');
  }
}
console.log('384 eased bows with tremor at three zooms and sixteen angles');

// Check the actual drop from a board and from a running approach. A
// sideways oscillation near the lift must not add a floor walk or turn.
{
  const scene=playOptions(playRoom('shelfRun')).nativeWorld,map=trailMap(scene);
  const line=demoStroke(scene,map),board=line.at(-1);
  const top=drawTrail(scene,line,true,map).beats[0].native.path.at(-1);
  for(const fast of [true,false])for(const fresh of [true,false])for(const x of [-55,-40,-32]) {
    const end={x,y:25},prefix=fresh ? [board] : line,start=fresh ? top : scene.home;
    const clean=drawTrail(scene,[...prefix,end],fast,map,start).beats[0].native;
    for(const turn of [{x:-10,y:25},{x,y:8}]) {
      const bent=drawTrail(scene,[...prefix,end,turn],fast,map,start);
      assert.equal(bent.trimmed,undefined);
      assert.ok(bent.preview.some(p=>Math.hypot(p.x-x,p.y-end.y)<.01),'Keep the turn after landing');
      assert.equal(bent.beats[0].native.legs.at(-1).kind,'walk');
    }
    for(const n of [24,32,48,64])for(const amp of [2,3,4,5]) {
      const points=Array.from({length:n},(_,i)=>{
        const t=(1-Math.cos(Math.PI*(i+1)/n))/2;
        const noise=amp*Math.sin(1.7*(i+1));
        return i===n-1 ? end : {x:board.x+t*(x-board.x)+noise,y:board.y+t*(end.y-board.y)};
      });
      const label=[fast,fresh,x,n,amp].join('/');
      const result=drawTrail(scene,smoothStroke([...prefix,...points]),fast,map,start);
      assert.equal(result.trimmed,undefined,label);
      const travel=result.beats[0]?.native;
      assert.ok(travel,label);
      assert.deepEqual(travel.legs.map(l=>[l.kind,l.supportId]),clean.legs.map(l=>[l.kind,l.supportId]),label);
      assert.ok(Math.abs(travel.duration-clean.duration)<.01,label);
      assert.ok(Math.hypot(result.preview.at(-1).x-x,result.preview.at(-1).y-end.y)<.01,label);
    }
  }
}
console.log('192 noisy shelf descents, walking and running');

for(const name of ['pranks','shelfRun']) {
  const scene=playOptions(playRoom(name)).nativeWorld,map=trailMap(scene);
  const demo=demoStroke(scene,map),a=demo[0],b=name==='pranks'?trailMarkers(scene,map).find(m=>m.id==='play-table'):demo[3];
  const base=drawTrail(scene,[a,b],true,map).beats[0].native;
  for(const noise of [0,1.5,2.5,3.5,4.5])for(const offset of [0,-2]) {
    const line=Array.from({length:31},(_,i)=>({
      x:a.x+(b.x-a.x)*i/30+(i===0?offset:i===30?0:noise*(i%2?1:-1)),
      y:a.y+(b.y-a.y)*i/30,
    }));
    const result=drawTrail(scene,smoothStroke(line),true,map);
    assert.equal(result.trimmed,undefined);
    const travel=result.beats[0].native;
    assert.deepEqual(travel.legs.map(l=>[l.kind,l.supportId,l.runningPush]),base.legs.map(l=>[l.kind,l.supportId,l.runningPush]));
    assert.ok(Math.abs(travel.duration-base.duration)<.01);
  }
}

// Finger tremor across a real turn must neither create extra pivots
// nor straighten the whole shape. Include a retraced knot at the apex.
const shapes=[
  t=>5*Math.sin(Math.PI*t),
  t=>30-60*Math.abs(t-.5),
  t=>14*Math.sin(Math.PI*2*t),
  ()=>0,
];
const map=trailMap(world);
for(const shape of shapes)for(const n of [20,30,40,60,120]) {
  const clean=Array.from({length:n+1},(_,i)=>[-60+120*i/n,30-shape(i/n)]);
  const base=drawTrail(world,ink(clean),true,map).beats[0].native;
  for(const noise of [2,3,4,5])for(const kind of ['single','wave','knot']) {
    const points=clean.map(p=>[...p]);
    if(kind==='single')points[n/2][1]+=noise;
    if(kind==='wave')points.forEach((p,i)=>{if(i>0&&i<n)p[1]+=noise*(i%2?1:-1);});
    if(kind==='knot') {
      const [x,y]=points[n/2];
      points.splice(n/2+1,0,[x-noise,y+noise],[x,y]);
    }
    const result=drawTrail(world,ink(points),true,map);
    const travel=result.beats[0].native;
    assert.equal(result.trimmed,undefined);
    assert.equal(travel.legs.length,base.legs.length);
    assert.ok(travel.duration<=base.duration*1.3);
    const bend=Math.max(...clean.map(p=>30-p[1]));
    if(bend>0)assert.ok(Math.min(...result.preview.map(p=>p.y))<30-.6*bend,[n,noise,kind,bend].join('/'));
  }
}
console.log('240 noisy straight, arc, corner and S strokes');
