import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React, { act } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import Reconciler from 'react-reconciler';
import { DefaultEventPriority } from 'react-reconciler/constants.js';
import { createGameLoader } from './game-loader.mjs';
import { createSurfacePixel } from './trail-surface-pixel.mjs';
import { officeLoop, kitchenIsland as islandStroke } from './apartment-trail-strokes.mjs';

const load = createGameLoader();
const surfacePixel = createSurfacePixel(load);
const { playRoom, ballOnSofa } = load('@/scripts/native/apartment-play/room');
const { projectWorld } = load('@/utils/native-room-world');
const pet = playRoom('welcome');

// Exercise the trail controls with a deterministic clock and a stand-in
// native surface that reports readiness and completion explicitly.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const context = {};
const renderer = Reconciler({
  isPrimaryRenderer: true, supportsMutation: true,
  getRootHostContext: () => context, getChildHostContext: () => context,
  prepareForCommit: () => null, resetAfterCommit() {}, clearContainer() {},
  getCurrentUpdatePriority: () => DefaultEventPriority, setCurrentUpdatePriority() {},
  resolveUpdatePriority: () => DefaultEventPriority, maySuspendCommit: () => false,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  supportsMicrotasks: true, scheduleMicrotask: queueMicrotask,
});
const fail = error => { throw error; };
const root = renderer.createContainer({}, 1, null, false, null, '', fail, fail, fail, null);
const timers = new Map(), buttons = new Map(), views = new Set();
let now = 1000, surface, layout, pointer, mounts = 0;
const clock = { now: () => now };
let workTime=0;
const renderChildren = ({ children }) => React.Children.toArray(children).filter(React.isValidElement);
let reduceMotion=true;
const mocks = {
  './TrailLibrary': { TrailLibrary: () => null },
  react: React, 'react/jsx-runtime': jsxRuntime,
  'react-native': { Text: () => null, ScrollView: renderChildren,
    StyleSheet: { create: styles => styles },
    Pressable(props) {
      const label = props.accessibilityLabel;
      React.useLayoutEffect(() => {
        buttons.set(label, props);
        return () => { buttons.delete(label); };
      });
      return renderChildren(props);
    } },
  'react-native-worklets-core': { useSharedValue: value => React.useState(()=>({ value }))[0] },
  'react-native-reanimated': {
    useSharedValue(initial) {
      return React.useState(() => {
        let value = initial;
        return { get: () => value, set: v => { value = v; } };
      })[0];
    },
    withTiming: target => target, cancelAnimation() {}, Easing: { linear: x => x, quad: x => x * x, inOut: fn => fn },
  },
  '@/hooks/use-animation-activity': { useAnimationActivity: () => ({ active: true, reduceMotion }) },
  '@/components/pet/native/NativeRoomScene': { NativeRoomScene(props) {
    React.useEffect(() => { mounts++; }, []);
    surface = props.readTrail ? { ...props, travel: props.readTrail() } : props;
    return null;
  } },
  '@/pet-display/registry/cat-model-registry': { catModelRegistry: { getSegment: mood => mood },
    createRoomActivitySegment: name => name },
};
function compile(file, dev = true) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: id => mocks[id] ?? load(id),
    // Return the same random value on consecutive presses to exercise seed collisions.
    Math: Object.assign(Object.create(Math),{random:()=>310.5/99999}),
    __DEV__: dev, Date: clock, performance: file.endsWith('/fixture.tsx') ? {now:()=>workTime+=2} : clock,
    requestAnimationFrame: fn=>{ timers.set(fn,now+16); return fn; }, cancelAnimationFrame: fn=>timers.delete(fn),
    setTimeout: (fn, delay) => { timers.set(fn, now + delay); return fn; }, clearTimeout: fn => timers.delete(fn) });
  return module.exports;
}
async function advance(ms, single = false) {
  const until = now + ms;
  for (let count = 0; ; count++) {
    const next = [...timers].sort((a, b) => a[1] - b[1])[0];
    if (!next || next[1] > until) break;
    assert.ok(count < 100);
    timers.delete(next[0]); now = next[1];
    await act(next[0]);
    if (single) return;
  }
  now = until;
}
async function press(label) {
  assert.ok(buttons.has(label) && !buttons.get(label).disabled, label);
  await act(buttons.get(label).onPress);
}
async function step() {
  const { activityKey, travel, onRoomStepComplete } = surface;
  assert.ok(travel?.awaitCompletion && !travel.blocked, activityKey);
  await act(() => onRoomStepComplete(activityKey, travel.path.at(-1)));
  await advance(0);
}
const native = mocks['react-native'];
mocks['react-native-safe-area-context'] = { SafeAreaView: renderChildren };
native.Modal = function Modal({ visible, children }) { return visible ? children : null; };
native.View = function View(props) {
  if (props.onLayout) layout = props.onLayout;
  if (props.onResponderGrant) pointer = props;
  React.useLayoutEffect(() => { views.add(props); return () => { views.delete(props); }; });
  return renderChildren(props);
};
let screenHeight=844;
native.useWindowDimensions = () => ({ width: 390, height: screenHeight });
native.Image = function Image() { return null; };
mocks['@expo/vector-icons/Ionicons'] = () => null;
let routePath=[],fingerPath=[],opacity;
mocks['@shopify/react-native-skia']={
  PaintStyle:{}, StrokeCap:{}, StrokeJoin:{},
  Skia:{
    Path:{Make(){const points=[];return {points,moveTo:(x,y)=>points.push([x,y]),lineTo:(x,y)=>points.push([x,y]),trim(){}};}},
    Color: color=>color,
    Paint:()=>({setAntiAlias(){},setStyle(){},setStrokeCap(){},setStrokeJoin(){},
      setColor(v){this.color=v;},setStrokeWidth(v){this.strokeWidth=v;},setAlphaf(v){this.alpha=v;}}),
  },
  createPicture(fn) {
    const picture=[];
    fn({drawPath:(path,paint)=>picture.push({path,...paint})});
    return picture;
  },
  SkiaPictureView({picture}) {
    for(const {path,color,strokeWidth,alpha} of picture) {
      if(color==='#FFE7A6' || color==='#F07824')fingerPath=path.points;
      else if(strokeWidth===4 || strokeWidth===2){routePath=path.points;opacity=alpha;}
    }
    return null;
  },
};
mocks['@/components/pet/ToySpriteImage'] = { ToySpriteImage: () => null };
for (const name of ['room', 'trail-plan', 'trail-edit']) mocks['./' + name] = load('@/scripts/native/apartment-play/' + name);
mocks['./ui'] = compile('scripts/native/apartment-play/ui.tsx');
mocks['@/components/pet/CatTrailTrace'] = compile('components/pet/CatTrailTrace.tsx', false);
mocks['@/scripts/native/apartment-play/TrailOverlays'] = compile('scripts/native/apartment-play/TrailOverlays.tsx');
mocks['./Trail'] = compile('scripts/native/apartment-play/Trail.tsx');

const sofa = ballOnSofa(pet);
function renderTrail(covered) {
  return act(() => {
    renderer.updateContainer(React.createElement(mocks['./Trail'].Trail, {
      pet: sofa.pet, covered, initial: [sofa.id], change() {},
    }), root, null, null);
  });
}
await renderTrail(false);
await act(() => layout({ nativeEvent: { layout: { width: 390, height: 420 } } }));
await act(surface.onSceneReady);
await press('Aiziet!');
await step(); await step();
const firstSwat = surface;
assert.ok(firstSwat.travel.sofaBallRoll);
const roll = firstSwat.travel.sofaBallRoll;
await renderTrail(true);
assert.equal(surface.paused, true);
await advance(100000);
await renderTrail(false);
await step();
assert.ok(!surface.world.objects.find(o => o.instanceId === roll.ballId).supportId);
for (let i = 0; i < 10 && surface.travel; i++) await step();
await press('Vēlreiz');
assert.equal(mounts, 2);
assert.ok(!surface.travel);
assert.equal(surface.world.objects.find(o => o.instanceId === roll.ballId).supportId, roll.sofaId);
await act(surface.onSceneReady);
assert.equal(surface.activityKey, 'trail-1-0');
assert.equal(firstSwat.onReleaseBall(firstSwat.activityKey, firstSwat.travel.sofaBallRoll), false);
await act(() => firstSwat.onRoomStepComplete(firstSwat.activityKey));
assert.equal(surface.activityKey, 'trail-1-0');
await act(() => { renderer.updateContainer(null, root, null, null); });
assert.equal(timers.size, 0);

const fixture = 'scripts/native/apartment-play/fixture.tsx';
assert.equal(compile(fixture, false).default(), null, 'The shuffle test screen must stay DEV-only');
const shuffleId='@/scripts/native/apartment-play/shuffle';
const generator=load(shuffleId).buildShuffle;
let generated=0,delayNext=false,abandoned=false;
mocks[shuffleId]={*buildShuffle(seed){
  generated++;
  if(delayNext) {
    delayNext=false;
    workTime+=710;
    yield;
    abandoned=true;
  }
  return yield* generator(seed);
}};
const CatTrailTest = compile(fixture).default;
const measure = () => act(() => layout({ nativeEvent:{layout:{width:390,height:420}} }));
async function waitForRoom() {
  for(let i=0;i<320 && buttons.has('Mainu mēbeles…');i++)await advance(16);
  assert.ok(buttons.has('Mainīt mēbeles'));
  await measure();
}
await act(() => { renderer.updateContainer(React.createElement(CatTrailTest), root, null, null); });
await waitForRoom();
assert.deepEqual([...buttons.keys()],['Mainīt mēbeles']);
await act(surface.onSceneReady);
await advance(1200);
assert.ok(surface.travel?.legs?.some(leg=>leg.kind==='hop'));
const oldRun=surface,oldLayout=JSON.stringify(surface.world.objects);
const modelList=()=>surface.world.objects.filter(o=>!o.supportId && o.wallAxis===undefined).map(o=>o.modelId).sort();
const previousModels=modelList();
// Exhaust the foreground budget on one layout and require a verified replacement.
delayNext=true;
await press('Mainīt mēbeles');
assert.ok(buttons.get('Mainu mēbeles…').disabled);
await waitForRoom();
assert.ok(!delayNext && !abandoned,'A slow layout kept the button waiting');
assert.notDeepEqual(modelList(),previousModels);
assert.notEqual(JSON.stringify(surface.world.objects),oldLayout);
assert.ok(!surface.activityKey);
await act(surface.onSceneReady);
await advance(1200);
assert.ok(surface.travel?.legs?.length);
await act(()=>oldRun.onRoomStepComplete(oldRun.activityKey));
await advance(200);
assert.ok(surface.activityKey,'An old room cannot finish the new route');
await step();await advance(150);
assert.ok(!surface.activityKey);
const repeat={nativeEvent:{locationX:180,locationY:200,identifier:1}};
await act(()=>{pointer.onResponderGrant(repeat);pointer.onResponderRelease(repeat);});
await act(surface.onSceneReady);
assert.ok(surface.activityKey,'Tapping replays the route');
await act(()=>renderer.updateContainer(null,root,null,null));
assert.equal(timers.size,0);
{
// A new stroke owns the scene from touch-down, even if the player takes
// longer to think than the automatic start delay.
reduceMotion=false;
await act(()=>renderer.updateContainer(React.createElement(CatTrailTest),root,null,null));
await waitForRoom();
await act(surface.onSceneReady);
const beforeHold=generated;
const origin=projectWorld(surface.world.home,surface.world.width);
const scaleAuto=390*1.08/surface.world.width;
const touchAt=(dx,dy)=>({nativeEvent:{identifier:7,locationX:195+(origin.x+dx)*scaleAuto,locationY:195+(origin.y+dy)*scaleAuto}});
await advance(910);
await act(()=>pointer.onResponderGrant(touchAt(0,0)));
await act(()=>pointer.onResponderMove(touchAt(30,10)));
await advance(1200);
assert.ok(!surface.activityKey,'Started while the finger was still down');
await act(()=>pointer.onResponderRelease(touchAt(60,20)));
await advance(1200);
assert.ok(surface.activityKey);
const reached=projectWorld(surface.travel.path.at(-1),surface.world.width);
assert.ok(Math.hypot(reached.x-origin.x-60,reached.y-origin.y-20)<.01,'Automatic path overrode the stroke');
const outbound=surface.activityKey;
await act(()=>pointer.onResponderGrant(touchAt(60,20)));
await act(()=>pointer.onResponderRelease(touchAt(0,0)));
await act(()=>pointer.onResponderGrant(touchAt(60,20)));
await step();
for(let i=0;i<15;i++)await advance(1000);
assert.equal(surface.activityKey,outbound,'Queued route started under a held finger');
assert.equal(generated,beforeHold,'Background planning interrupted a live route or drawing');
await act(()=>pointer.onResponderTerminate());
await advance(200);
assert.ok(surface.activityKey && surface.activityKey!==outbound,'Queue was lost on cancel');
assert.ok(Math.hypot(...surface.travel.path.at(-1).map((v,i)=>v-surface.world.home[i]))<.001);
await step();
await advance(150);
for(let i=0;i<50;i++)await advance(32);
assert.ok(generated>beforeHold,'Idle screen did not prepare a new layout');
const previousRoom=surface.world;
await press('Mainīt mēbeles');
assert.ok(buttons.has('Mainīt mēbeles'),'Expected a precached room');
await measure();
assert.notEqual(surface.world,previousRoom);
await act(surface.onSceneReady);
await advance(1200);
assert.ok(surface.activityKey);
await act(()=>pointer.onResponderGrant(touchAt(0,0)));
await advance((surface.travel.duration+10)*1000);
assert.ok(!surface.activityKey);
await act(surface.onSceneReady);
await advance(1200);
assert.ok(surface.activityKey,'Missing completion left a discarded gesture blocking playback');
await advance(32);
await act(()=>renderer.updateContainer(null,root,null,null));
reduceMotion=true;
assert.equal(timers.size,0);
console.log('Verified shuffle, a single button, automatic playback, stale completion, replay and drawing before launch.');
}

// Keep deterministic input fixtures for the lower-level Trail regression cases.
// The application has no menu for these rooms.
function TestRooms(){
  const names={pranks:'Kaķa nedarbi',welcome:'Pirmā viesistaba',onChair:'Uz krēsla',underChair:'Zem augstā krēsla',underTable:'Zem augstā galda',shelfRun:'Līdz augšējam plauktam'};
  const [rooms]=React.useState(()=>new Map());
  const [badges]=React.useState(()=>new Set());
  const [room,select]=React.useState('pranks');
  const [fast,onSpeed]=React.useState(true);
  const [covered,cover]=React.useState(false);
  const [,refresh]=React.useReducer(n=>n+1,0);
  const [backup,store]=React.useState();
  if(!rooms.has(room))rooms.set(room,{history:[playRoom(room)],line:{points:[]},picks:[]});
  const data=rooms.get(room),history=data.history;
  const set=delta=>{Object.assign(data,delta);refresh();};
  const action=(accessibilityLabel,onPress)=>React.createElement(native.Pressable,{accessibilityLabel,onPress,key:accessibilityLabel});
  return React.createElement(React.Fragment,null,
    action('Mainīt istabu. '+names[room],()=>cover(true)),
    covered && Object.entries(names).map(([id,name])=>action(name,()=>{select(id);cover(false);store(undefined);})),
    backup ? action('Atsaukt atjaunošanu',()=>{rooms.set(room,backup);store(undefined);}) :
      action('Atiestatīt istabu un trasi',()=>{rooms.delete(room);store(data);}),
    React.createElement(mocks['./Trail'].Trail,{key:room+!!backup,pet:history.at(-1),covered,fast,onSpeed,
      initial:data.picks,line:data.line,lastGood:data.lastGood,badges,
      onPranks:room==='welcome'?()=>select('pranks'):undefined,
      onEarn:React.useCallback(ids=>{for(const id of ids)badges.add(id);},[badges]),
      onRemember:lastGood=>set({lastGood}),onLine:line=>set({line}),onPick:picks=>set({picks}),
      change:next=>set({history:[...history,next]}),undo:history.length>1 ? ()=>set({history:history.slice(0,-1)}) : undefined}));
}
await act(()=>renderer.updateContainer(React.createElement(TestRooms),root,null,null));
assert.ok(buttons.has('Parādi piemēru'));
assert.ok(![...buttons.values()].some(button => button.accessibilityRole === 'tab'));
assert.equal(buttons.get('Triks · Lēciens').accessibilityState.selected,false);
await press('Šķēršļi');
await press('Trases mantas');
await press('Gatavs');
await measure();
await act(surface.onSceneReady);
const {trailMarkers} = load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
// Draw to a surface. Compare the rendered segment geometry while the
// finger is still down with the committed preview, then cancel a second drag.
const markers = trailMarkers(surface.world);
const unit=390*surface.careView.get().scale/surface.world.width;
const start=projectWorld(surface.world.home,surface.world.width);
const end=markers.find(p=>p.id==='play-table');
const eventAt=t=>({nativeEvent:{locationX:195+(start.x+t*(end.x-start.x))*unit,
  locationY:195+(start.y+t*(end.y-start.y)+Math.sin(t*8*Math.PI))*unit}});
await act(()=>{
  pointer.onResponderGrant(eventAt(0));
  for(let i=1;i<=16;i++)pointer.onResponderMove(eventAt(i/16));
});
await advance(17);
const preview=routePath;
assert.equal(fingerPath.length,17);
assert.notDeepEqual(fingerPath,preview);
routePath=[];
assert.ok(preview.length>5);
await act(()=>pointer.onResponderRelease(eventAt(1)));
assert.deepEqual(routePath,preview);
await act(()=>{pointer.onResponderGrant(eventAt(0));pointer.onResponderMove(eventAt(.5));pointer.onResponderTerminate();});
await advance(30);
assert.deepEqual(routePath,preview);
const touch=(t,identifier)=>({nativeEvent:{...eventAt(t).nativeEvent,identifier}});
const other={nativeEvent:{identifier:9,locationX:12,locationY:368}};
await act(()=>{
  pointer.onResponderGrant(touch(0,7));
  for(let i=1;i<=16;i++) {
    pointer.onResponderMove(touch(i/16,7));
    pointer.onResponderMove(other);
  }
  pointer.onResponderEnd(touch(1,7));
  pointer.onResponderRelease(other);
});
assert.deepEqual(routePath,preview,'another finger must not pull the stroke away');
await press('Visa istaba');
assert.equal(surface.careView.get().scale,1);
await press('Tuvāk');
assert.deepEqual(routePath,preview);
const shelfPoint=markers.find(p=>p.id==='demo-shelf');
const nextEvent={nativeEvent:{locationX:195+shelfPoint.x*unit,locationY:195+shelfPoint.y*unit}};
await act(()=>{pointer.onResponderGrant(eventAt(1));pointer.onResponderMove(nextEvent);});
await advance(17);
const extension=routePath;
assert.ok(extension.length>preview.length);
await act(()=>pointer.onResponderRelease(nextEvent));
assert.deepEqual(routePath,extension);
await press('Atgūt iepriekšējo taku');
assert.deepEqual(routePath,preview);
await press('Dzēst trasi');
await act(surface.onSceneReady);
console.log('Live smoothed stroke agrees with release. Cancel keeps the previous route.');
for (const id of ['play-table','demo-shelf']) {
  const marker = markers.find(p=>p.id===id);
  const scale = 390 * surface.careView.get().scale / surface.world.width;
  const event = {nativeEvent:{locationX:195+marker.x*scale,locationY:195+marker.y*scale}};
  await act(() => {
    pointer.onResponderGrant(event);
    pointer.onResponderRelease(event);
  });
  assert.equal(buttons.get('Aiziet!').disabled,false);
}
await press('Aiziet!');
for (const id of ['vase','books']) {
  const still = surface.trailKnock.get(id).still;
  assert.ok(still?.fall?.settled,id+' reached by two separate taps');
  await act(()=>surface.onTrailHit(id,still));
}
assert.equal(pointer.pointerEvents,'none');
assert.ok(opacity>0 && opacity<.2,'follow the faded ink throughout playback');
const shelf = surface.travel.path.at(-1);
await act(()=>surface.onRoomStepComplete(surface.activityKey));
await advance(0);
assert.ok(opacity>0 && opacity<.5,'finished trail is visible');
assert.equal(buttons.get('Triks · Lēciens').accessibilityState.selected,true);
const home = projectWorld(surface.world.home,surface.world.width);
const scale = 390 * surface.careView.get().scale / surface.world.width;
const floorTap = {nativeEvent:{locationX:195+home.x*scale,locationY:195+home.y*scale}};
const settledMounts = mounts, shelfKey = surface.activityKey;
await act(()=>{pointer.onResponderGrant(floorTap); pointer.onResponderRelease(floorTap);});
assert.equal(mounts,settledMounts,'the arrow must continue in the live scene');
assert.ok(surface.activityKey && surface.activityKey!==shelfKey);
assert.deepEqual([...surface.travel.path[0]],[...shelf]);
assert.ok(surface.travel.path.at(-1).every((v,i)=>Math.abs(v-surface.world.home[i])<1e-6));
for (const id of ['vase','books']) assert.ok(surface.trailKnock.get(id).resting?.fall?.settled);
console.log('Verified a single floor arrow tap starts descent with both fallen props preserved.');
await act(()=>surface.onRoomStepComplete(surface.activityKey));
await advance(0);
const pad = trailMarkers(surface.world).find(p=>p.id==='play-table');
const padTap = {nativeEvent:{locationX:195+pad.x*scale,locationY:195+pad.y*scale}};
await act(()=>{pointer.onResponderGrant(padTap); pointer.onResponderRelease(padTap);});
assert.equal(mounts,settledMounts);
assert.equal(surface.travel.legs.at(-1).supportId,pad.id);
for (const id of ['vase','books']) assert.ok(surface.trailKnock.get(id).resting?.fall?.settled);
console.log('After the shelf the next highlighted arrow starts a different climb.');
await act(()=>surface.onRoomStepComplete(surface.activityKey));
await advance(0);
await act(()=>{pointer.onResponderGrant(floorTap);pointer.onResponderRelease(floorTap);});
assert.equal(mounts,settledMounts);
await act(()=>surface.onRoomStepComplete(surface.activityKey));
await advance(0);
// Varying finger speed while extending a route must not slow the cat.
const {drawTrail,smoothStroke}=load('@/utils/cat-trail/drawn-trail');
const varied=Array.from({length:31},(_,i)=>({x:home.x+3*i,y:home.y-.42*i,
  ms:1000+10*i+Math.min(12,Math.max(0,i-8))*54}));
const finger=p=>({nativeEvent:{locationX:195+p.x*scale,locationY:195+p.y*scale,timestamp:p.ms}});
const expected=drawTrail(surface.world,smoothStroke(varied),true);
assert.deepEqual(expected,drawTrail(surface.world,smoothStroke(varied.map(({x,y})=>({x,y}))),true));
await act(()=>{
  pointer.onResponderGrant(finger(varied[0]));
  for(const p of varied.slice(1))pointer.onResponderMove(finger(p));
});
await advance(18);
await act(()=>pointer.onResponderRelease(finger(varied.at(-1))));
assert.equal(mounts,settledMounts,'a stroke after arrival keeps the scene, also with reduced motion');
assert.ok(!surface.activityKey,'a drawn route waits for Aiziet!');
for (const id of ['vase','books']) assert.ok(surface.trailKnock.get(id).resting?.fall?.settled);
await press('Aiziet!');
assert.ok(Math.abs(surface.travel.duration-expected.beats[0].native.duration)<.001,
  'timed continuation '+surface.travel.duration+' vs '+expected.beats[0].native.duration);
console.log('Fresh and continued gestures use the same route at the chosen speed',surface.travel.duration.toFixed(3));
const finish = surface.travel.path.at(-1);
await step();
await act(()=>{
  pointer.onResponderGrant(finger(varied[0]));
  pointer.onResponderMove(finger(varied[7]));
  pointer.onResponderRelease(finger(varied[10]));
});
assert.deepEqual([...surface.initialCatPosition],[...finish],'a distant new stroke must not teleport the cat home');
assert.equal(mounts,settledMounts);
await press('Aiziet!');
assert.deepEqual([...surface.travel.path[0]],[...finish]);
for (const id of ['vase','books']) assert.ok(surface.trailKnock.get(id).resting?.fall?.settled);
await step();
// Replay runs every stroke since home in one clean room: the shelf, the
// table, both descents, the timed stroke and the last one.
const COURSE=6;
const lastKey=surface.activityKey;
assert.ok(!lastKey);
async function replayCourse(label,{stopAt}={}) {
  const before=mounts, legs=[];
  await press(label);
  assert.equal(mounts,before+1,'a replay rebuilds the room once');
  assert.ok(!surface.activityKey && !surface.initialCatPosition,'the cat waits at home');
  assert.ok(!surface.trailKnock?.size,'props are back in place');
  await act(surface.onSceneReady);
  const zoom=surface.careView.get().scale;
  for(let i=0;i<COURSE;i++) {
    const {activityKey,travel,trailKnock,onRoomStepComplete}=surface;
    assert.ok(activityKey,'leg '+(i+1)+' starts by itself');
    assert.ok(!legs.some(l=>l.key===activityKey),'each leg has its own command key');
    assert.deepEqual([...travel.path[0]],[...(legs.at(-1)?.end ?? surface.world.home)],'leg '+(i+1)+' starts at the previous landing');
    assert.equal(surface.careView.get().scale,zoom,'one framing for the whole replay');
    assert.equal(pointer.pointerEvents,'none','no new stroke in the middle of a replay');
    if(!i)for(const id of ['vase','books']) {
      const {still,resting}=trailKnock.get(id);
      assert.ok(!resting && still?.fall?.settled);
      await act(()=>surface.onTrailHit(id,still));
    } else for(const id of ['vase','books'])assert.ok(trailKnock.get(id).resting?.fall?.settled,'fallen props stay down');
    legs.push({key:activityKey,end:travel.path.at(-1),duration:travel.duration,gait:travel.gait});
    if(stopAt===i+1)return legs;
    await step();
    // A late report from this leg must not skip the next one.
    const current=surface.activityKey;
    await act(()=>onRoomStepComplete(activityKey));
    await advance(0);
    assert.equal(surface.activityKey,current);
  }
  assert.ok(!surface.activityKey,'the replay ends after the last leg');
  assert.equal(mounts,before+1);
  for(const id of ['vase','books'])assert.ok(surface.trailKnock.get(id).resting?.fall?.settled);
  return legs;
}
const course=await replayCourse('Vēlreiz');
assert.deepEqual([...course[0].end],[...shelf]);
assert.deepEqual([...course[4].end],[...finish]);
assert.ok(Math.abs(course[4].duration-expected.beats[0].native.duration)<.001,'selected run speed survives the replay');
// Slow down only the last stroke. The earlier ones keep their own pace.
await press('Iet');
assert.ok(!surface.activityKey);
assert.deepEqual([...surface.initialCatPosition],[...finish],'a new speed retries the last stroke alone');
await act(surface.onSceneReady);
const mixed=await replayCourse('Visa trase');
assert.deepEqual(mixed.slice(0,-1).map(l=>l.duration),course.slice(0,-1).map(l=>l.duration));
assert.equal(mixed.at(-1).gait,'walk');
assert.ok(mixed.at(-1).duration>course.at(-1).duration);
// Stop halfway. Nothing is lost and the course can still be replayed.
await replayCourse('Vēlreiz',{stopAt:3});
await press('Apturēt');
assert.ok(!surface.activityKey);
assert.deepEqual([...surface.initialCatPosition],[...finish]);
await act(surface.onSceneReady);
assert.equal((await replayCourse('Visa trase')).length,COURSE);
// Leave the room and come back. The course is still complete.
await press('Mainīt istabu. Kaķa nedarbi');
await press('Pirmā viesistaba');
await press('Mainīt istabu. Pirmā viesistaba');
await press('Kaķa nedarbi');
await measure();
await act(surface.onSceneReady);
const returned=await replayCourse('Visa trase');
assert.deepEqual(returned.map(l=>l.duration),mixed.map(l=>l.duration));
// Reset clears the course, restoring the room brings all of it back.
await press('Atiestatīt istabu un trasi');
await measure();
await act(surface.onSceneReady);
assert.ok(!buttons.has('Visa trase') && buttons.get('Aiziet!').disabled);
await press('Atsaukt atjaunošanu');
await measure();
await act(surface.onSceneReady);
await replayCourse('Visa trase');
// Go on after a replay without a remount, end on the table and replay that.
{
  const at=mounts, from=projectWorld(course.at(-1).end,surface.world.width);
  const unit=390*surface.careView.get().scale/surface.world.width;
  const to=trailMarkers(surface.world).find(p=>p.id==='play-table');
  const here=p=>({nativeEvent:{locationX:195+p.x*unit,locationY:195+p.y*unit}});
  await act(()=>{pointer.onResponderGrant(here(from));pointer.onResponderRelease(here(to));});
  assert.equal(mounts,at,'continuing after a replay keeps the scene');
  await press('Aiziet!');
  assert.deepEqual([...surface.travel.path[0]],[...course.at(-1).end]);
  const top=surface.travel.path.at(-1);
  assert.ok(top[1]>surface.world.home[1]+.1,'the course ends on furniture');
  await step();
  await press('Vēlreiz');
  await act(surface.onSceneReady);
  for(const id of ['vase','books'])await act(()=>surface.onTrailHit(id,surface.trailKnock.get(id).still));
  for(let i=0;i<=COURSE;i++){assert.ok(surface.activityKey,'leg '+(i+1));await step();}
  assert.ok(!surface.activityKey);
  await act(()=>{const p=here(projectWorld(surface.world.home,surface.world.width));pointer.onResponderGrant(p);pointer.onResponderRelease(p);});
  assert.ok(surface.activityKey,'the floor arrow still works after the replay');
  assert.deepEqual([...surface.travel.path[0]],[...top]);
  assert.equal(mounts,at+1);
  await press('Apturēt');
  // Undo steps back through the strokes together with their history.
  await press('Atgūt iepriekšējo taku');
  assert.ok(!surface.activityKey);
  await act(surface.onSceneReady);
  await press('Aiziet!');
  assert.deepEqual([...surface.travel.path[0]],[...course.at(-1).end]);
  assert.deepEqual([...surface.travel.path.at(-1)],[...top],'undo restores the previous track');
  for(const id of ['vase','books'])assert.ok(surface.trailKnock.get(id).resting?.fall?.settled);
  await press('Apturēt');
  await act(surface.onSceneReady);
  await press('Visa trase');
  await act(surface.onSceneReady);
  for(let i=0;i<=COURSE;i++){assert.ok(surface.activityKey,'restored leg '+(i+1));await step();}
  assert.ok(!surface.activityKey);
}
console.log('Verified full course replay with mixed speeds, stop, continuation, room switching, restore and undo.');
// On a short phone the tricks open in place of the controls.
screenHeight=667;
await press('Mainīt istabu. Kaķa nedarbi');
await press('Pirmā viesistaba');
await press('Mainīt istabu. Pirmā viesistaba');
await press('Kaķa nedarbi');
await measure();
await act(surface.onSceneReady);
{
  const counter=[...buttons.keys()].find(key=>key?.startsWith('Triki · '));
  assert.ok(counter && !buttons.has('Triks · Lēciens'));
  assert.ok(buttons.has('Iet'));
  await press(counter);
  assert.equal(buttons.get('Triks · Lēciens').accessibilityState.selected,true);
  assert.ok(!buttons.has('Iet') && !buttons.get('Aiziet!').disabled);
  await press('Triks · Cilpa');
  await press(counter);
  assert.ok(buttons.has('Iet') && !buttons.has('Triks · Lēciens'));
}
screenHeight=844;
await press('Dzēst trasi');
await act(surface.onSceneReady);
assert.ok(!buttons.has('Visa trase'),'deleting the course forgets every stroke');
console.log('Verified trick rewards on a short phone.');
console.log('Verified sequential taps on table and shelf at the rendered camera scale.');
await press('Parādi piemēru');
await press('Iet');
// Switching rooms remounts the trail. Keep the chosen speed and recoverable route.
await press('Mainīt istabu. Kaķa nedarbi');
await press('Pirmā viesistaba');
await press('Mainīt istabu. Pirmā viesistaba');
await press('Kaķa nedarbi');
await measure();
await act(surface.onSceneReady);
await press('Aiziet!');
assert.equal(surface.travel.gait,'walk');
await press('Apturēt');
await press('Dzēst trasi');
await press('Mainīt istabu. Kaķa nedarbi');
await press('Pirmā viesistaba');
await measure();
const stops = mocks['./room'].stopsFor(pet);
const labels = load('@/locales/lv.json').store.decorationName;
for (const id of ['starter-bowl','starter-sofa']) {
  const item = stops.find(s=>s.id===id).item;
  await press(labels[item.decorationId].replace(/\s*\(animēt[as]\)/gi, '').replace(/\s+/g,' '));
}
const sequence = () => [...buttons.keys()].filter(key=>key?.startsWith('Noņemt ')).sort();
const originalStops = sequence();
assert.equal(originalStops.length,2);
await act(() => {
  pointer.onResponderGrant({nativeEvent:{locationX:190,locationY:241}});
  pointer.onResponderRelease({nativeEvent:{locationX:190,locationY:8}});
});
assert.equal(sequence().length,0);
await press('Mainīt istabu. Pirmā viesistaba');
await press('Kaķa nedarbi');
await press('Mainīt istabu. Kaķa nedarbi');
await press('Pirmā viesistaba');
await measure();
await press('Atgūt iepriekšējo taku');
assert.deepEqual(sequence(),originalStops);
await press('Atiestatīt istabu un trasi');
assert.equal(sequence().length, 0);
await press('Atsaukt atjaunošanu');
assert.deepEqual(sequence(), originalStops);
// A second stroke may be drawn during playback. Its command must
// begin at the first landing, without remounting or replaying old hits.
reduceMotion=false;
function gesture(p) {
  const scale=390*surface.careView.get().scale/surface.world.width;
  return {nativeEvent:{locationX:195+p.x*scale,locationY:195+p.y*scale}};
}
function easedSwipe(a,b,samples,offset) {
  return Array.from({length:samples+1},(_,i)=>{
    if(!i)return a;
    if(i===samples)return b;
    const t=(1-Math.cos(Math.PI*i/samples))/2;
    const [dx,dy]=offset(i,t);
    return {x:a.x+(b.x-a.x)*t+dx,y:a.y+(b.y-a.y)*t+dy};
  });
}
async function checkChairGestures() {
  const [cat,seat]=demoStroke(surface.world);
  const scale=390/surface.world.width;
  async function clearRoute() {
    await step();await advance(150);
    await press('Dzēst trasi');await act(surface.onSceneReady);
  }
  let center;
  for(const [x,y] of [[0,0],[0,-2],[0,-5],[0,-7],[6,7],[-9.9,0]]) {
    await swipeRoute([cat,{x:seat.x+x/scale,y:seat.y+y/scale}],24);
    await press('Skriet');await press('Aiziet!');
    const travel=surface.travel;
    center??=travel;
    assert.equal(travel.legs.at(-1).supportId,'seat-demo');
    assert.equal(travel.legs.filter(l=>l.kind==='hop').length,1);
    assert.ok(Math.abs(travel.duration-center.duration)<.01,`Chair offset ${x},${y} took ${travel.duration}s`);
    await clearRoute();
  }
  await press('Tuvāk');
  const zoomed=scale*surface.careView.get().scale;
  const bend={x:-76,y:50};
  await swipeRoute([cat,bend,{x:seat.x,y:seat.y-9/zoomed}],24);
  assert.ok(routePath.some(([x,y])=>Math.hypot(x-195-bend.x*zoomed,y-195-bend.y*zoomed)<5),
    'Snapping the seat keeps a deliberate bend');
  await press('Aiziet!');
  assert.equal(surface.travel.legs.at(-1).supportId,'seat-demo');
  await clearRoute();
  await press('Visa istaba');
  // The full stroke has a real corner. Each arm can wobble independently.
  const corner={x:20,y:cat.y},lift={x:20,y:cat.y-42};
  for(const [across,up,phase] of [[12,12,0],[24,24,0],[40,40,0],[80,80,0],[40,80,1.3]]) {
    let clean;
    for(const noise of [0,4]) {
      const points=[cat];
      for(const [a,b,samples] of [[cat,corner,across],[corner,lift,up]])for(let i=1;i<=samples;i++) {
        const d=noise*Math.sin(1.7*i+phase)/scale;
        points.push(i===samples ? b : {
          x:a.x+(b.x-a.x)*i/samples+(a===corner ? d : 0),
          y:a.y+(b.y-a.y)*i/samples+(a===cat ? d : 0),
        });
      }
      await drawSwipe(points,1);
      const [x,y]=routePath.at(-1);
      assert.ok(Math.hypot(x-195-lift.x*scale,y-195-lift.y*scale)<.01);
      await press('Skriet');await press('Aiziet!');
      const {legs,duration,path}=surface.travel;
      let prior,turn=0;
      for(let i=1;i<path.length;i++) {
        const dx=path[i][0]-path[i-1][0],dz=path[i][2]-path[i-1][2];
        if(Math.hypot(dx,dz)<1e-6)continue;
        const heading=Math.atan2(dx,dz);
        if(prior!==undefined)turn+=Math.acos(Math.cos(heading-prior))*180/Math.PI;
        prior=heading;
      }
      clean??={duration,turn};
      const label=`Chair corner at ${across}/${up} samples, ${noise}pt noise, ${duration.toFixed(2)}s, ${turn.toFixed(1)}°`;
      if(across===40)console.log(label);
      assert.equal(legs.length,1,label);
      assert.ok(Math.abs(turn-clean.turn)<6 && Math.abs(duration-clean.duration)<.15,label);
      await clearRoute();
    }
  }
  const join={x:0,y:80.18},finish={x:60,y:80.18};
  const flag={x:join.x,y:join.y-30/scale};
  for(const continued of [false,true]) {
    let direct,level;
    for(const grab of [join,flag]) {
      if(continued) {
        await swipeRoute([cat,{x:-30,y:cat.y}],24);
        await press('Aiziet!');await step();await advance(150);
      }
      await swipeRoute([continued ? {x:-30,y:cat.y} : cat,join],24);
      await swipeRoute([grab,finish],24);
      level??=routePath;
      assert.deepEqual(routePath,level,'Grabbing the flag must preserve the horizontal route');
      await press('Aiziet!');
      direct??=surface.travel;
      assert.ok(Math.abs(surface.travel.duration-direct.duration)<.01,'The flag and endpoint give the same run');
      await clearRoute();
    }
  }
  // Compare to the clean extension, since both grabs can produce the
  // same unwanted pivots. The wide stroke ends at a projected room edge.
  for(const [end,noise,frequency,circular] of [
    [finish,4,4,false],
    [{x:40,y:join.y-18},3,4,true],
    [{x:40,y:join.y-18},4,4,true],
    [{x:40,y:join.y},2,7,false],
  ]) {
    await swipeRoute([cat,join],24);
    await swipeRoute([join,end],24);
    const clean=routePath;
    await press('Skriet');await press('Aiziet!');
    const duration=surface.travel.duration;
    await clearRoute();
    for(const samples of [12,24,40,80])for(const grab of [join,flag]) {
      const label=`${grab===flag?'flag':'anchor'} to ${end.x},${end.y}, ${noise}pt at ${samples} samples`;
      await swipeRoute([cat,join],24);
      const points=Array.from({length:samples+1},(_,i)=>{
        if(!i)return grab;
        if(i===samples)return end;
        const t=i/samples,phase=frequency*i;
        return {
          x:end.x*t+(circular ? noise*Math.sin(phase)/scale : 0),
          y:grab.y+(end.y-grab.y)*t+noise*(circular ? Math.cos(phase) : Math.sin(phase))/scale,
        };
      });
      await drawSwipe(points,1);
      assert.deepEqual(routePath,clean,label);
      await press('Skriet');await press('Aiziet!');
      assert.equal(surface.travel.legs.length,1,label);
      assert.ok(Math.abs(surface.travel.duration-duration)<.01,
        `${label} took ${surface.travel.duration}s instead of ${duration}s`);
      await clearRoute();
    }
  }
  // The lift itself can be noisy. Compare both grabs with a clean line
  // to that exact lift, including the last sample inside the move filter.
  for(const seed of [0,3,9]) {
    let state=seed;
    const noise=Array.from({length:41},(_,i)=>{
      if(!seed)return 4*Math.sin(1.7*i);
      if(!i)return 0;
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      return 8*state/2**32-4;
    });
    const end={x:40,y:join.y+noise.at(-1)/scale};
    await swipeRoute([cat,join],24);
    await swipeRoute([join,end],24);
    const clean=routePath;
    await press('Skriet');await press('Aiziet!');
    const duration=surface.travel.duration;
    await clearRoute();
    for(const grab of [join,flag]) {
      await swipeRoute([cat,join],24);
      const points=noise.map((offset,i)=>({x:i,y:grab.y+(join.y-grab.y)*i/40+offset/scale}));
      const preview=await drawSwipe(points,1);
      const label=`Noisy lift from ${grab===flag?'flag':'anchor'}, seed ${seed}`;
      assert.deepEqual(routePath,clean,label);
      // The final move can fall inside the two-point sampling interval.
      assert.ok(preview.every(([x,y])=>clean.some(([u,v])=>Math.hypot(x-u,y-v)<2.5)),label+' live preview');
      await press('Skriet');await press('Aiziet!');
      assert.equal(surface.travel.legs.length,1,label);
      assert.ok(Math.abs(surface.travel.duration-duration)<.001,label);
      await clearRoute();
    }
  }
  // The same gesture from the floating flag or the floor should have
  // the same shape and cost at different touch densities.
  for(const samples of [12,24,40])for(const shape of ['bow up','bow down','deep bow','tremor','loop']) {
    const bow=shape==='bow up' ? -4 : shape==='bow down' ? 4 : shape==='deep bow' ? 8 : 0;
    const label=`${shape} at ${samples} samples`;
    let reference;
    for(const grab of [join,flag]) {
      await swipeRoute([cat,join],24);
      const points=Array.from({length:samples+1},(_,i)=>{
        const t=i/samples;
        const offset=shape==='tremor' && i && i<samples ? 4*Math.sin(4*i) : bow*Math.sin(Math.PI*t);
        return {x:40*t,y:grab.y+(join.y-grab.y)*t+offset/scale};
      });
      if(shape==='loop') {
        const mid=points[samples/2];
        points.splice(samples/2+1,0,...Array.from({length:12},(_,i)=>{
          const angle=(i+1)*Math.PI/6;
          return {x:mid.x+3*Math.sin(angle)/scale,y:mid.y+3*(1-Math.cos(angle))/scale};
        }));
      }
      const preview=await drawSwipe(points,1);
      // The last move can land inside the two-point sampling interval.
      // Check both paths, then check the exact lift position on release.
      for(const path of [preview,routePath]) {
        const heights=path.map(([,y])=>(bow<0 ? -1 : 1)*(y-195-join.y*scale));
        assert.ok(Math.min(...heights)>-1,`No hook toward the floating flag for ${label}`);
        const height=shape==='loop' ? 6 : Math.abs(bow);
        assert.ok(Math.abs(Math.max(...heights)-height)<Math.max(1,height*.15),`Keep the intended height for ${label}`);
      }
      const [x,y]=routePath.at(-1);
      assert.ok(Math.hypot(x-195-40*scale,y-195-join.y*scale)<.01);
      await press('Aiziet!');
      if(shape==='tremor')assert.equal(surface.travel.legs.length,1,label);
      reference??=surface.travel.duration;
      assert.ok(Math.abs(surface.travel.duration-reference)<.1,
        `${label} took ${surface.travel.duration}s instead of ${reference}s`);
      await clearRoute();
    }
  }
  for(const samples of [24,36,48,64])for(const grab of [join,flag])for(const sign of [-1,1]) {
    let clean;
    for(const [noise,frequency] of [[0,0],[1,1.7],[1.5,.85]]) {
      await swipeRoute([cat,join],24);
      const end={x:40,y:join.y};
      const preview=await drawSwipe(easedSwipe(grab,end,samples,(i,t)=>
        [0,(sign*5*Math.sin(Math.PI*t)+noise*Math.sin(frequency*i))/scale]),1);
      const heights=[preview,routePath].map(path=>Math.max(...path.map(([,y])=>sign*(y-195-join.y*scale))));
      const label=`Eased bow ${sign} from ${grab===flag?'flag':'anchor'} at ${samples} samples, ${noise}pt`;
      const [x,y]=routePath.at(-1);
      assert.ok(Math.hypot(x-195-end.x*scale,y-195-end.y*scale)<.01,label);
      await press('Aiziet!');
      const {duration,legs}=surface.travel;
      clean??={duration,heights};
      for(const [i,h] of heights.entries()) {
        assert.ok(h>3.9 && Math.abs(h-clean.heights[i])<1,`${label} ${i?'release':'preview'} height ${h}`);
      }
      assert.equal(legs.length,1,label);
      assert.ok(Math.abs(duration-clean.duration)<.15,`${label} took ${duration}s instead of ${clean.duration}s`);
      await clearRoute();
    }
  }
  // A shallow S crosses the chord once. Its first bend may already be
  // underway when the responder reaches the drag threshold.
  for(const samples of [12,24,40])for(const noise of [0,.5])for(const grab of [join,flag]) {
    await swipeRoute([cat,join],24);
    const preview=await drawSwipe(Array.from({length:samples+1},(_,i)=>{
      const t=i/samples,wobble=i===samples ? 0 : noise*Math.sin(1.7*i);
      return {x:40*t,y:grab.y+(join.y-grab.y)*t+(5*Math.sin(2*Math.PI*t)+wobble)/scale};
    }),1);
    for(const path of [preview,routePath]) {
      const offsets=path.map(([,y])=>y-195-join.y*scale);
      const high=Math.max(...offsets),low=Math.min(...offsets);
      const label=`Shallow S from ${grab===flag?'flag':'anchor'}, ${samples} samples, ${noise}pt noise, ${low.toFixed(2)} to ${high.toFixed(2)}pt`;
      if(noise && path===routePath)console.log(label);
      const height=noise ? 3.5 : 4;
      assert.ok(high>height && low<-height,label);
    }
    const [x,y]=routePath.at(-1);
    assert.ok(Math.hypot(x-195-40*scale,y-195-join.y*scale)<.01);
    await press('Aiziet!');await clearRoute();
  }
  // On a short eased S the drag threshold can swallow the first crest.
  // Compare the wet line, committed ink and actual travel in screen points.
  for(const grab of [join,flag])for(const [width,samples,bow,noise] of [
    [28,24,5,0],[28,40,-5,0],[26,24,5,0],[36,24,5,1],[28,24,0,3],
  ]) {
    await swipeRoute([cat,join],24);
    const end={x:width,y:join.y};
    const preview=await drawSwipe(easedSwipe(grab,end,samples,(i,t)=>[
      noise*Math.sin(1.35*i)/scale,(bow*Math.sin(2*Math.PI*t)+noise*Math.sin(1.3*i))/scale,
    ]),1);
    const released=routePath;
    await press('Skriet');await press('Aiziet!');
    const {path,legs}=surface.travel;
    const playback=path.map(p=>{
      const {x,y}=projectWorld(p,surface.world.width);
      return [195+x*scale,195+y*scale];
    });
    const label=`Eased extension from ${grab===flag?'flag':'anchor'}, ${width}/${samples}, bend ${bow}, noise ${noise}`;
    assert.equal(legs.length,1,label);
    for(const line of [preview,released,playback]) {
      const [x,y]=line.at(-1);
      assert.ok(Math.hypot(x-195-width*scale,y-195-join.y*scale)<(line===preview?2.01:.01),label);
      const offsets=line.map(([,y])=>(y-195-join.y*scale)*Math.sign(bow||1));
      const high=Math.max(...offsets),low=Math.min(...offsets);
      if(!bow)assert.ok(high-low<.1,label);
      else {
        const height=width===26 ? 2 : 3;
        assert.ok(high>height && low<-height && offsets.indexOf(high)<offsets.indexOf(low),
          `${label} reached ${low} to ${high}pt`);
      }
    }
    await clearRoute();
  }
  await swipeRoute([cat,join],24);
  await swipeRoute([flag,{x:31,y:flag.y},finish],24);
  assert.ok(routePath.some(([x,y])=>x>215 && y<195+join.y*scale-20),'Keep an intentional corner after the flag');
  await press('Aiziet!');await clearRoute();
  await swipeRoute([cat,join],24);
  const loop=Array.from({length:41},(_,i)=>({x:15*(1-Math.cos(i*Math.PI/20)),y:flag.y+15*Math.sin(i*Math.PI/20)}));
  await swipeRoute(loop,1);
  for(const p of [loop[10],loop[20],loop[30],flag])
    assert.ok(routePath.some(([x,y])=>Math.hypot(x-195-p.x*scale,y-195-p.y*scale)<4),'Preserve a loop from the flag');
  await press('Aiziet!');await clearRoute();
  console.log('Verified chair marker hits, bends, sampled bows, loops and wide and diagonal extensions at four touch densities.');
}
await press('Mainīt istabu. Pirmā viesistaba');
for(const [name,animation] of [['Uz krēsla','jumpOn'],['Zem augstā krēsla','crawl']]) {
  if(animation==='crawl')assert.equal(buttons.get('Triks · Tunelis').accessibilityState.selected,false);
  await press(name);
  await measure();
  await act(surface.onSceneReady);
  assert.equal(surface.careView.get().scale,1,'Show actual room scale when comparing chairs');
  await press('Tuvāk');
  assert.ok(surface.careView.get().scale>1);
  await press('Visa istaba');
  if(animation==='jumpOn')await checkChairGestures();
  await press('Parādi piemēru');
  await press('Aiziet!');
  assert.ok(surface.travel.legs.some(l=>l.animation===animation));
  await step();
  await advance(150);
  assert.equal(surface.commandAttention?.trailFinish,animation==='crawl'?'floor':'perch');
  await press('Mainīt istabu. '+name);
}
await press('Līdz augšējam plauktam');
await measure();
await act(surface.onSceneReady);
const shelfButtons=['Zem krēsla','Galds','Grāmatas','1. plaukts','Finišs'].map((name,i)=>(i+1)+'. pietura · '+name);
await press(shelfButtons[4]);
assert.ok(buttons.get('Aiziet!').disabled,'Cannot complete a course by tapping the last step first');
for(const label of shelfButtons) {
  await press(label);
  assert.equal(buttons.get(label).accessibilityState.selected,true,label);
}
await press('Aiziet!');
const sequenceIds=['run-tunnel','run-table','run-bookcase','run-ledge','run-finish'];
const {catMotionSample,CAT_JUMP_TOUCHDOWN}=load('@/utils/native-cat-locomotion');
async function reportTime(elapsed) {
  await act(()=>surface.onContactPosition([],elapsed,surface.activityKey));
}
async function checkLanding(index,label) {
  const legs=surface.travel.legs,leg=legs[index];
  const start=legs.slice(0,index).reduce((time,l)=>time+l.duration,0);
  // Locate actual forepaw contact in playback, including any running push.
  let low=0,high=leg.duration;
  for(let i=0;i<20;i++) {
    const mid=(low+high)/2;
    if(catMotionSample([leg],mid).progress<CAT_JUMP_TOUCHDOWN)low=mid;
    else high=mid;
  }
  await reportTime(start+low);
  assert.notEqual(buttons.get(label).accessibilityValue.text,'izieta',label+' still airborne');
  await reportTime(start+high+.08);
  assert.equal(buttons.get(label).accessibilityValue.text,'izieta',label+' landed');
}
assert.deepEqual(Array.from(surface.travel.legs,l=>l.supportId),sequenceIds);
for(let i=1;i<4;i++)await checkLanding(i,shelfButtons[i]);
await reportTime(surface.travel.duration);
assert.notEqual(buttons.get(shelfButtons[4]).accessibilityValue.text,'izieta','Finish waits for completion');
await step(); await advance(150);
assert.equal(buttons.get(shelfButtons[4]).accessibilityValue.text,'izieta');
await press('Atpakaļ');
const firstReturn='1. pietura · 1. plaukts';
await advance(1600);
assert.notEqual(buttons.get(firstReturn).accessibilityValue.text,'izieta','The cat is still turning on the last shelf');
await act(()=>surface.onContactPosition([],surface.travel.legs[0].duration,'old'));
assert.notEqual(buttons.get(firstReturn).accessibilityValue.text,'izieta');
await checkLanding(0,firstReturn);
await reportTime(surface.travel.duration);
assert.notEqual(buttons.get('5. pietura · Zem krēsla').accessibilityValue.text,'izieta','Return waits for completion');
assert.deepEqual(Array.from(surface.travel.legs,l=>l.animation),['jumpOff','jumpOff','jumpOff','jumpOff','crawl']);
await step(); await advance(150);
await press('Dzēst trasi');
await act(surface.onSceneReady);
const shelfLine=demoStroke(surface.world);
// A tap at either far end is on the physical board, outside the marker.
for(const board of surface.world.objects.filter(o=>o.wallAxis!==undefined)) {
  const top=board.collisionBoxes.find(b=>Math.abs(b.max[1]-board.max[1])<.02);
  const at=top.min.map((v,k)=>(v+top.max[k])/2);
  at[1]=top.max[1];
  const along=board.wallAxis===2 ? 0 : 2;
  at[along]=top.max[along]-.04;
  const event=gesture(projectWorld(at,surface.world.width));
  await act(()=>{pointer.onResponderGrant(event);pointer.onResponderRelease(event);});
  await press('Aiziet!');
  assert.equal(surface.travel.legs.at(-1).supportId,board.instanceId);
  await step();await advance(150);
  await press('Dzēst trasi');await act(surface.onSceneReady);
}
// Starting on the visible numeral and aiming for the raised flag should
// work just as well as dragging from the cat to the final board.
for(const speed of ['Skriet','Iet'])for(const start of ['cat','number','direct'])for(const finish of ['pad','flag','loop']) {
  const fromNumber=start!=='cat',toFlag=finish!=='pad';
  const pts=shelfLine.slice(1);
  if(fromNumber)pts[0]={x:pts[0].x*.58+pts[1].x*.42,y:pts[0].y*.58+pts[1].y*.42};
  if(start==='direct')pts.splice(1,1);
  if(finish==='loop')pts.push(pts.at(-2),pts.at(-1));
  if(toFlag) {
    const scale=390*surface.careView.get().scale/surface.world.width;
    const pos=mocks['@/scripts/native/apartment-play/TrailOverlays'].courseFlagPosition(pts.at(-1),390,scale);
    pts[pts.length-1]={x:(pos.left+17-195)/scale,y:(pos.top+17-195)/scale};
  }
  await act(()=>{
    pointer.onResponderGrant(gesture(pts[0]));
    for(const [i,b] of pts.entries())if(i>0)for(let j=1;j<=12;j++) {
      const a=pts[i-1];
      pointer.onResponderMove(gesture({x:a.x+(b.x-a.x)*j/12+.9*Math.sin(j),y:a.y+(b.y-a.y)*j/12}));
    }
    pointer.onResponderRelease(gesture(pts.at(-1)));
  });
  await press(speed);
  await press('Aiziet!');
  const expected=finish==='loop' ? [...sequenceIds,...sequenceIds.slice(-2)] : sequenceIds;
  assert.deepEqual(Array.from(surface.travel.legs,l=>l.supportId),expected,JSON.stringify({speed,start,finish}));
  if(speed==='Iet' && start==='cat' && finish==='flag')await checkLanding(2,shelfButtons[2]);
  if(speed==='Skriet' && finish!=='loop')assert.ok(surface.travel.duration<5.4);
  await step(); await advance(150);
  await press('Dzēst trasi');
  await act(surface.onSceneReady);
}
// The fifth checkpoint accepts a continuing swipe, a separate drag
// from the board or flag, and a fresh line after finishing on top.
const board=shelfLine.at(-1), floorEnd={x:-40,y:25};
const ratio=390*surface.careView.get().scale/surface.world.width;
const flag=mocks['@/scripts/native/apartment-play/TrailOverlays'].courseFlagPosition(board,390,ratio);
const raisedFlag={x:(flag.left+17-195)/ratio,y:(flag.top+17-195)/ratio};
async function drawSwipe(pts,samples,tail=[]) {
  await act(()=>{
    pointer.onResponderGrant(gesture(pts[0]));
    for(let i=1;i<pts.length;i++)for(let j=1;j<=samples;j++) {
      const a=pts[i-1],b=pts[i];
      pointer.onResponderMove(gesture(j===samples ? b : {x:a.x+(b.x-a.x)*j/samples,y:a.y+(b.y-a.y)*j/samples}));
    }
    for(const p of tail)pointer.onResponderMove(gesture(p));
  });
  await advance(17);
  const preview=routePath;
  await act(()=>{
    pointer.onResponderRelease(gesture(tail.at(-1)??pts.at(-1)));
  });
  return preview;
}
async function swipeRoute(pts,samples=16) {
  const preview=await drawSwipe(pts,samples);
  assert.deepEqual(routePath,preview,'The live course must match the released swipe');
}
const ledge=shelfLine.at(-2);
const toBoard=shelfLine.slice(1),toFlag=[...toBoard.slice(0,-1),raisedFlag];
const loopIds=[...sequenceIds,...sequenceIds.slice(-2)];
// Slow down with two-axis tremor as the finger reaches the ledge. A brief
// return within that pad must not truncate the board or the floor finish.
for(const [grab,samples,noise,backtrack] of [
  [board,24,3.5],[raisedFlag,24,3.5],[board,20,3],[raisedFlag,32,4],[raisedFlag,24,0,true],
]) {
  const bookcase=toBoard[3];
  const approach=easedSwipe(bookcase,ledge,samples,i=>
    [noise*Math.sin(1.7*i)/ratio,noise*Math.sin(1.43*i)/ratio]);
  // The same six-point reversal halfway across the gap is a real return.
  if(backtrack)approach.splice(samples/2+1,0,{
    x:.6*bookcase.x+.4*ledge.x,y:.6*bookcase.y+.4*ledge.y,
  });
  const tail=[...approach.slice(1),...easedSwipe(ledge,grab,24,()=>[0,0]).slice(1),
    ...easedSwipe(grab,floorEnd,32,()=>[0,0]).slice(1)];
  const live=await drawSwipe(toBoard.slice(0,4),16,tail);
  const label=backtrack ? 'Mid-span return' : `Ledge to ${grab===board?'board':'flag'}, ${samples} samples, ${noise}pt`;
  for(const path of [live,routePath]) {
    const [x,y]=path.at(-1);
    assert.ok(Math.hypot(x-195-floorEnd.x*ratio,y-195-floorEnd.y*ratio)<(path===live?2.01:.01),label);
  }
  await press('Skriet');await press('Aiziet!');
  const {path,legs}=surface.travel;
  const expected=backtrack ? [...sequenceIds.slice(0,3),...sequenceIds.slice(2)] : sequenceIds;
  assert.deepEqual(Array.from(legs.slice(0,-1),l=>l.supportId),expected,label);
  assert.equal(legs.at(-1).animation,'jumpOff',label);
  const end=projectWorld(path.at(-1),surface.world.width);
  assert.ok(Math.hypot(end.x-floorEnd.x,end.y-floorEnd.y)<.01,label);
  await step();await advance(150);
  await press('Dzēst trasi');await act(surface.onSceneReady);
}
// A new stroke from an occupied shelf has no incoming leg. The floor
// behind it cannot be reached by reversing over the ledge and table.
for(const release of [24,28]) {
  await swipeRoute(toBoard);
  await press('Skriet');await press('Aiziet!');
  const top=surface.travel.path.at(-1);
  await step();await advance(150);
  await act(()=>pointer.onResponderGrant(gesture(board)));
  let end;
  for(let i=1;i<=release;i++) {
    end={x:board.x+(floorEnd.x-board.x)*i/36,y:board.y+(floorEnd.y-board.y)*i/36};
    await act(()=>pointer.onResponderMove(gesture(end)));
    if(i<21)continue;
    await advance(80);
    assert.ok(routePath.every(([x])=>x<195),'No preview over the table at sample '+i);
  }
  const preview=routePath;
  await act(()=>pointer.onResponderRelease(gesture(end)));
  assert.deepEqual(routePath,preview,'Release on sample '+release);
  if(release===24) {
    assert.ok(buttons.get('Aiziet!').disabled,'Wait for a safe landing');
  } else {
    await press('Aiziet!');
    assert.deepEqual(Array.from(surface.travel.legs,l=>l.animation),['jumpOff']);
    assert.deepEqual([...surface.travel.path[0]],[...top]);
    await step();await advance(150);
  }
  await press('Dzēst trasi');await act(surface.onSceneReady);
}
for(const [mode,strokes,expected=sequenceIds] of [
  ['single',[[...toBoard,floorEnd]]],
  ['throughFlag',[[...toFlag,floorEnd]]],
  ['extend',[toBoard,[board,floorEnd]]],
  ['extendFlag',[toBoard,[raisedFlag,floorEnd]]],
  ['after',[toBoard,[board,floorEnd]],[]],
  ['loopBoard',[[...toBoard,ledge,board,floorEnd]],loopIds],
  ['loopFlag',[[...toFlag,ledge,raisedFlag,floorEnd]],loopIds],
  ['loopSparse',[[...toFlag,ledge,raisedFlag,floorEnd]],loopIds],
  ['loopExtend',[toFlag,[raisedFlag,ledge,raisedFlag,floorEnd]],loopIds],
]) {
  for(const [i,stroke] of strokes.entries()) {
    if(mode==='after' && i===1){await press('Aiziet!');await step();await advance(150);}
    await swipeRoute(stroke,mode==='loopSparse' ? 1 : 16);
  }
  await press('Skriet');
  await press('Aiziet!');
  const legs=surface.travel.legs;
  assert.deepEqual(Array.from(legs.slice(0,-1),l=>l.supportId),expected,mode);
  if(mode==='loopFlag')await checkLanding(4,'5. pietura · 2. plaukts');
  const floorStatus=()=>[...views].find(p=>p.accessibilityLabel==='6. pietura · Finišs uz grīdas')?.accessibilityValue.text;
  assert.equal(floorStatus(),'ir takā','The floor finish must wait for actual arrival');
  assert.equal(legs.at(-1).animation,'jumpOff',mode);
  const drop=legs.at(-1);
  const end=projectWorld(drop.stepTo??drop.path.at(-1),surface.world.width);
  assert.ok(Math.hypot(end.x-floorEnd.x,end.y-floorEnd.y)<.01,mode);
  assert.deepEqual([...surface.travel.path.at(-1)],[...(drop.stepTo??drop.path.at(-1))],mode);
  await step();await advance(150);
  assert.equal(buttons.get('5. pietura · 2. plaukts').accessibilityValue.text,'izieta');
  assert.equal(floorStatus(),'izieta');
  await press('Dzēst trasi');await act(surface.onSceneReady);
}
// Slow down near the landing. The last move sometimes falls inside the
// responder's sampling interval, but the exact release must still win.
for(const mode of ['single','extend','after'])for(const [grab,target,samples] of [
  [board,floorEnd,32],[raisedFlag,floorEnd,48],[raisedFlag,{x:-25,y:25},24],
]) {
  let direct;
  for(const noise of [0,3,4,5]) {
    const label=`${mode} from ${grab===board?'board':'flag'}, ${noise}pt at ${samples} samples`;
    const descent=easedSwipe(grab,target,samples,i=>[noise*Math.sin(1.7*i)/ratio,0]);
    if(mode!=='single') {
      await swipeRoute(toBoard);
      if(mode==='after'){await press('Aiziet!');await step();await advance(150);}
    }
    const live=mode==='single' ? await drawSwipe(grab===board ? toBoard : toFlag,16,descent.slice(1))
      : await drawSwipe(descent,1);
    for(const path of [live,routePath]) {
      const [x,y]=path.at(-1);
      assert.ok(Math.hypot(x-195-target.x*ratio,y-195-target.y*ratio)<(path===live?2.01:.01),label);
    }
    await press('Skriet');await press('Aiziet!');
    const {legs,duration,path}=surface.travel,drop=legs.at(-1);
    assert.deepEqual(Array.from(legs.slice(0,-1),leg=>leg.supportId),mode==='after'?[]:sequenceIds,label);
    assert.equal(drop.animation,'jumpOff',label);
    assert.deepEqual([...path.at(-1)],[...(drop.stepTo??drop.path.at(-1))],label);
    const arrival=projectWorld(path.at(-1),surface.world.width);
    assert.ok(Math.hypot(arrival.x-target.x,arrival.y-target.y)<.01,label);
    direct??=duration;
    assert.ok(Math.abs(duration-direct)<.01,label);
    await step();await advance(150);
    await press('Dzēst trasi');await act(surface.onSceneReady);
  }
}
// A second raised flag can also be the end, then the start of a reverse swipe.
await swipeRoute([...toFlag,ledge,raisedFlag]);
await press('Aiziet!');
assert.deepEqual(Array.from(surface.travel.legs,l=>l.supportId),loopIds);
await step();await advance(150);
await swipeRoute(toFlag.slice().reverse());
await press('Aiziet!');
assert.deepEqual(Array.from(surface.travel.legs,l=>l.animation).filter(Boolean),['jumpOff','jumpOff','jumpOff','jumpOff','crawl']);
assert.ok(surface.travel.path.at(-1).every((v,i)=>Math.abs(v-surface.world.home[i])<1e-6));
await step();await advance(150);
await press('Dzēst trasi');await act(surface.onSceneReady);
console.log('Verified shelf contact timing, return gating and repeated flag visits through the floor descent.');
await press('Mainīt istabu. Līdz augšējam plauktam');
await press('Zem augstā galda');
await measure();
await act(surface.onSceneReady);
await press('Parādi piemēru');
assert.equal(surface.travel.path.length,1);
assert.ok(Number.isFinite(surface.travel.heading) && !surface.travel.awaitCompletion);
await press('Aiziet!');
assert.equal(buttons.get('Triks · Lēciens').accessibilityState.selected,true);
assert.equal(buttons.get('Triks · Tunelis').accessibilityState.selected,true,'Chair trick persists when switching rooms');
const firstLeg=surface, arrival=surface.travel.path.at(-1), beforeQueue=mounts;
assert.ok(surface.travel.legs.some(l=>l.animation==='crawl'));
assert.equal(pointer.pointerEvents,'auto');
const lead=projectWorld(arrival,surface.world.width);
const origin=projectWorld(surface.world.home,surface.world.width);
const event=p=>({nativeEvent:{locationX:195+p.x*390*surface.careView.get().scale/surface.world.width,
  locationY:195+p.y*390*surface.careView.get().scale/surface.world.width}});
await act(()=>{pointer.onResponderGrant(event(lead));pointer.onResponderRelease(event(origin));});
assert.equal(surface.activityKey,firstLeg.activityKey);
await step();
await advance(150);
assert.equal(mounts,beforeQueue);
assert.equal(buttons.get('Triks · Tunelis').accessibilityState.selected,true);
assert.ok(surface.activityKey && surface.activityKey!==firstLeg.activityKey);
assert.deepEqual([...surface.travel.path[0]],[...arrival]);
const secondKey=surface.activityKey;
await act(()=>firstLeg.onRoomStepComplete(firstLeg.activityKey));
assert.equal(surface.activityKey,secondKey);
// Draw again once the queued route has arrived. With full motion the cat
// turns in the live scene and waits; the finished route cannot report.
const secondLeg=surface, secondEnd=surface.travel.path.at(-1);
await step();
await advance(150);
assert.ok(!surface.activityKey);
const from=projectWorld(secondEnd,surface.world.width);
await act(()=>{pointer.onResponderGrant(event(from));pointer.onResponderRelease(event(lead));});
assert.equal(mounts,beforeQueue,'drawing after an arrival must not reload the room');
assert.ok(!surface.activityKey);
assert.deepEqual([...surface.travel.path[0]],[...secondEnd]);
assert.ok(surface.travel.path.length===1 && Number.isFinite(surface.travel.heading));
await act(()=>secondLeg.onRoomStepComplete(secondLeg.activityKey));
await advance(150);
assert.ok(!surface.activityKey);
await press('Aiziet!');
const thirdKey=surface.activityKey;
assert.ok(![firstLeg.activityKey,secondKey].includes(thirdKey));
await act(()=>secondLeg.onRoomStepComplete(secondLeg.activityKey));
await advance(150);
assert.equal(surface.activityKey,thirdKey);
assert.equal(mounts,beforeQueue);
await press('Apturēt');
assert.ok(!surface.activityKey);
// Queued and later strokes belong to the same course, also with full motion.
await act(surface.onSceneReady);
await press('Visa trase');
assert.ok(!surface.travel && !surface.initialCatPosition);
await act(surface.onSceneReady);
for(const from of [surface.world.home,arrival,secondEnd]) {
  assert.ok(surface.activityKey);
  assert.deepEqual([...surface.travel.path[0]],[...from]);
  await step();
  await advance(150);
}
assert.ok(!surface.activityKey);
console.log('Verified preview turn, queued continuation and stale callback rejection without a remount.');
// The controls under a room without a demo keep the height of the item list
// while a route is drawn, shown as blocked, run and finished.
await press('Dzēst trasi');
await press('Mainīt istabu. Zem augstā galda');
await press('Pirmā viesistaba');
await measure();
await act(surface.onSceneReady);
if (buttons.has('Dzēst trasi') && !buttons.get('Dzēst trasi').disabled) await press('Dzēst trasi');
await act(surface.onSceneReady);
const flat = style => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const below = () => {
  const styles=[...views].map(v=>flat(v.style));
  return {list:styles.filter(s=>s.height===94).length, row:styles.filter(s=>s.minHeight===94).length};
};
assert.deepEqual(below(),{list:1,row:0});
const base=projectWorld(surface.world.home,surface.world.width);
const draw=(...points)=>act(()=>{
  pointer.onResponderGrant(event(points[0]));
  for(const p of points.slice(1,-1))pointer.onResponderMove(event(p));
  pointer.onResponderRelease(event(points.at(-1)));
});
await draw(base,{x:base.x+30,y:base.y+4});
assert.deepEqual(below(),{list:0,row:1},'speed row');
assert.equal(buttons.get('Aiziet!').disabled,false);
await press('Aiziet!');
assert.deepEqual(below(),{list:0,row:1},'run row');
await step();
await advance(150);
assert.deepEqual(below(),{list:0,row:1},'finished row');
const roomMounts=mounts;
await draw({x:base.x+30,y:base.y+4},{x:base.x+30,y:-1000});
assert.equal(mounts,roomMounts);
assert.ok(buttons.get('Aiziet!').disabled && !buttons.has('Iet'),'unreachable stroke');
assert.deepEqual(below(),{list:0,row:1},'blocked row');
console.log('Verified drawing after arrival keeps the scene, and the lower controls keep their height.');
await act(() => { renderer.updateContainer(null, root, null, null); });
console.log('Verified the trail-only screen, obstacles, pause, replay, speed, room switching, reset and route recovery.');

function furnishedApartment() {
  const { roomObjectScale } = load('@/constants/room-scale');
  return apartmentTestWorlds(load, { width: 360, height: 460, sizeScale: roomObjectScale(360) });
}

// Exercise the shipping screen and viewport with DEV disabled. This uses the
// normal apartment store and a different camera room from the cat's room.
{
  let back, controls;
  native.BackHandler = { addEventListener(_, handler) {
    back = handler;
    return { remove() { back = undefined; } };
  } };
  mocks['react-i18next'] = { useTranslation: () => ({ t: key => key }) };
  mocks['@/utils/haptics'] = { triggerHaptic() {} };
  const names = { office: 'My studio' };
  mocks['@/contexts/GameProvider'] = { useGame: () => ({ pet: { homeRoomNames: names } }) };
  mocks['@/components/ui/AppIcon'] = { AppIcon: () => null };
  mocks['@/constants/puzzle-fonts'] = { PuzzleFontAssets: {} };
  mocks['expo-font'] = { useFonts: () => [true] };
  mocks['react-native-safe-area-context'].useSafeAreaInsets = () => ({ left: 0, right: 0, top: 0, bottom: 0 });
  const Button = native.Pressable;
  native.Pressable = function Pressable({ ref, ...props }) {
    React.useImperativeHandle(ref, () => ({ measureInWindow: read => read(16, 56, 170, 56) }));
    return React.createElement(Button, props);
  };
  native.Modal = renderChildren;
  mocks['@/components/ui/AppActionMenu'] = compile('components/ui/AppActionMenu.tsx', false);
  mocks['@/components/pet/RoomActionMenu'] = compile('components/pet/RoomActionMenu.tsx', false);
  mocks['react-native-worklets'] = {};
  mocks['react-native-reanimated'].useAnimatedReaction = (read, write) => write(read());
  const OriginalText = native.Text;
  let visibleHint;
  native.Text = function TrailText(props) {
    if (props.accessibilityLiveRegion === 'polite') visibleHint = props.children;
    return null;
  };
  const home = mocks['./ApartmentTrail'] = compile('components/home/ApartmentTrail.tsx', false);
  const { createApartmentViewport, ApartmentViewport } = compile('components/home/ApartmentViewport.tsx', false);
  const store = createApartmentViewport();
  const { nativeWorld: world } = load('@/scripts/native/apartment-play/room').playOptions(pet);
  const normal = { kind: 'segment', mood: 'idle' };
  const shared = value => ({ get: () => value });
  for (const homeRoomId of ['livingRoom', 'office']) store.publish(homeRoomId, {
    scene: { world, homeRoomId, playback: normal, manualScale: shared(1.3), careView: shared({x:10,y:15,scale:1}) },
    x: shared(10), y: shared(3),
  });
  const interaction = () => {};
  const { trailLens, trailLocation } = load('@/utils/cat-trail/apartment-trail');
  const { roomOffset, APARTMENT_ORIGIN } = load('@/utils/apartment-world');
  const label = id => names[id] ?? 'home.rooms.' + id;
  const arrivals = [];
  function Apartment({ active, initialRoom = 'livingRoom' }) {
    const [cat, arrive] = React.useState(initialRoom);
    controls = home.useApartmentTrail(active, cat, interaction, store, id => { arrivals.push(id); arrive(id); });
    const { trail } = controls;
    return React.createElement(React.Fragment, null,
      React.createElement(ApartmentViewport, { store, trail, rest: controls.rest, cat, focus: 'office' }),
      trail && React.createElement(home.TrailHeader, { trail, room: label(trail.currentRoom) }),
      trail && React.createElement(home.TrailHint, { trail, top: 0 }),
      trail && React.createElement(home.TrailControls, { trail }));
  }
  const mount = active => act(() => renderer.updateContainer(React.createElement(Apartment, { active }), root, null, null));
  const open = () => act(() => controls.openTrail('livingRoom', world, world.home));
  await mount(true);
  const initialMounts = mounts;
  assert.equal(surface.apartmentFocus, 'office');
  const originalCamera = surface.careView.get();
  await open();
  assert.equal(surface.apartmentFocus, 'livingRoom');
  assert.equal(controls.trail.course.width, world.width);
  assert.equal(controls.trail.course.height, world.height);
  assert.ok(!('world' in controls.trail.course) && !('history' in controls.trail),
    'React controls do not receive furniture geometry or past route plans');
  assert.equal(surface.careView.get().manual, undefined);
  assert.ok(buttons.get('home.trail.start').disabled);
  const point = p => {
    const lens = trailLens('livingRoom', world.width, world.height, controls.trail.overview, world.width);
    // Raised landings must sit on the furniture the camera paints.
    const shown = surfacePixel.project(p, 'livingRoom', surfacePixel.nativeFrame(lens, 'livingRoom'), world.width, world.height);
    return { nativeEvent: { identifier: 1, locationX: shown.x, locationY: shown.y } };
  };
  const start = point(projectWorld(world.home, world.width));
  const destination = point(controls.trail.course.perches[0]);
  await act(() => {
    pointer.onResponderGrant(start);
    pointer.onResponderMove(destination);
    pointer.onResponderRelease(destination);
  });
  assert.equal(surface.travel, undefined, 'lift must not start playback');
  const propsReady = surface.preparedKnock;
  assert.equal(surface.trailKnock, undefined, 'drawing must not knock objects down');
  await press('home.trail.start');
  assert.equal(surface.trailKnock, propsReady, 'reuse the prepared prop paths on Start');
  assert.equal(surface.trailActorEpoch, 0, 'keep actor on first Start');
  const stopped = surface.activityKey, route = surface.travel;
  assert.ok(route.awaitCompletion && route.legs.some(leg => leg.kind === 'hop'));
  assert.equal(surface.careView.get().sideFollow, true, 'start in side view');
  await act(() => controls.trail.switchPlaybackView());
  assert.equal(surface.careView.get().sideFollow, false);
  assert.equal(surface.activityKey, stopped);
  assert.equal(surface.travel, route, 'changing view must not restart the run');
  await press('home.trail.stop');
  assert.equal(surface.stopTrail, true);
  await act(() => surface.onRoomStepComplete(stopped, route.path[1]));
  assert.equal(surface.travel, undefined);
  assert.equal(surface.careView.get().sideFollow, false);
  await act(() => controls.trail.switchPlaybackView());
  assert.equal(surface.careView.get().sideFollow, true);
  await press('home.trail.replay');
  assert.notEqual(surface.activityKey, stopped);
  const restarted = surface.travel;
  assert.deepEqual(restarted.path[0],route.path[1],'restart from actual interrupted pose');
  await act(() => surface.onRoomStepComplete(stopped, route.path.at(-1)));
  assert.equal(surface.travel, restarted, 'stale completion ignored');
  await step();
  const originalSave = JSON.stringify(controls.trail.saveRoute());
  await act(() => controls.trail.switchPlaybackView());
  await press('home.trail.replay');
  assert.equal(surface.careView.get().sideFollow, false, 'keep the chosen overhead view on replay');
  assert.deepEqual(surface.travel.path[0],route.path.at(-1),'replay starts on the last landing');
  assert.equal(surface.trailActorEpoch,0,'replay must keep the actor');
  assert.ok(surface.travel.legs.some(leg=>leg.animation==='jumpOff'));
  await step();
  assert.equal(JSON.stringify(controls.trail.saveRoute()),originalSave,'do not accumulate the approach');
  const landed = surface.trailAnchor;
  assert.deepEqual(landed, route.path.at(-1));
  const run = surface.trailRun;
  await press('home.trail.close');
  assert.equal(surface.trailRun, run);
  assert.equal(surface.careView.get().sideFollow, undefined, 'restore the home lens after a playback view change');
  assert.deepEqual(surface.initialCatPosition, landed);
  await act(() => controls.releaseLanding());
  assert.equal(surface.trailAnchor, undefined, 'Dragging the cat releases its trail finish');
  assert.equal(controls.rest.heading, undefined);
  await open();
  await act(() => { pointer.onResponderGrant(destination); pointer.onResponderRelease(destination); });
  await press('home.trail.undo');
  assert.ok(buttons.get('home.trail.start').disabled);
  await act(() => { pointer.onResponderGrant(destination); pointer.onResponderRelease(destination); });
  await press('home.trail.clear');
  assert.ok(buttons.get('home.trail.start').disabled);
  await act(() => { back(); });
  assert.equal(back, undefined);
  assert.equal(surface.playback, normal);
  assert.deepEqual(surface.careView.get(), originalCamera);
  assert.equal(surface.apartmentFocus, 'office');
  assert.equal(mounts, initialMounts);
  for (const running of [true, false]) {
    const epoch = surface.trailActorEpoch;
    await open();
    assert.equal(surface.trailActorEpoch, epoch, 'keep the actor on Open');
    await act(() => { pointer.onResponderGrant(destination); pointer.onResponderRelease(destination); });
    await press('home.trail.start');
    const before = surface;
    const goal = before.travel.path.at(-1);
    if (!running) await step();
    await mount(false);
    assert.ok(surface.paused && surface.stopTrail);
    await mount(true);
    if (running) {
      assert.equal(surface.activityKey, before.activityKey, 'wait for safe contact after resuming');
      await act(() => before.onRoomStepComplete(before.activityKey, goal));
    }
    assert.equal(controls.trail, undefined);
    assert.equal(surface.trailActorEpoch, epoch, 'same actor after interruption');
    assert.deepEqual(surface.initialCatPosition, goal);
  }
  await open();
  await press('home.trail.apartment');
  const offset = roomOffset('office', 'livingRoom', world.width);
  const target = projectWorld(world.home, world.width);
  const office = point({x: target.x + offset.x, y: target.y + offset.y});
  // Several taps in the same clock tick must publish the new picture
  // with its flag, even when the previous touch had a pending preview.
  const first = point(target);
  const seat = point(controls.trail.course.perches[0]);
  await act(() => { pointer.onResponderGrant(first); pointer.onResponderMove(seat); });
  await advance(16);
  await act(() => pointer.onResponderTerminate());
  for (const tap of [seat, office]) {
    routePath=[];
    await act(() => { pointer.onResponderGrant(tap); pointer.onResponderRelease(tap); });
    const result = controls.trail.drawing.result;
    const tip = point(result.preview.at(-1)).nativeEvent;
    const end = routePath.at(-1);
    assert.ok(end && Math.hypot(end[0]-tip.locationX,end[1]-tip.locationY)<.01, 'ink behind the flag');
  }
  await press('home.trail.clear');
  await act(() => { pointer.onResponderGrant(office); pointer.onResponderRelease(office); });
  await press('home.trail.start');
  assert.equal(surface.trailCamera, true);
  assert.equal(surface.travel.apartment, 'office');
  const finish = surface.onRoomStepComplete, key = surface.activityKey;
  const goal = surface.travel.path.at(-1);
  const at = trailLocation('livingRoom', goal);
  assert.equal(at.room, 'office');
  await press('home.trail.close');
  assert.equal(surface.stopTrail, true);
  await act(() => finish(key, goal, {heading: 1.24}));
  assert.equal(surface.initialCatHeading, 1.24);
  assert.equal(controls.trail, undefined);
  assert.deepEqual(controls.rest.position, at.position);
  assert.deepEqual(surface.initialCatPosition, at.position);
  await act(() => finish(key, world.home));
  assert.deepEqual(surface.initialCatPosition, at.position);
  const epoch = surface.trailActorEpoch;
  const room = store.read().rooms.office;
  await act(() => store.publish('office', { ...room, scene: { ...room.scene, travel: route } }));
  assert.equal(controls.rest.position, undefined, 'next activity owns the position');
  assert.equal(controls.rest.heading, undefined);
  await act(() => store.publish('office', room));
  assert.equal(surface.trailActorEpoch, epoch, 'keep the actor mounted after the next activity');
  assert.equal(surface.initialCatPosition, room.scene.initialCatPosition, 'do not restore the old finish');
  await act(() => renderer.updateContainer(null, root, null, null));
  console.log('Verified release apartment controls, explicit Start, stop, stale callbacks, replay, undo, clear, background and camera restoration.');

  // Select each furnished room through the shipping menu. Generate touches
  // in that room's local camera, independent of the trail's drawing origin.
  const worlds = furnishedApartment();
  for (const [id, world] of Object.entries(worlds)) store.publish(id, {
    scene: { ...room.scene, world, homeRoomId: id }, x: shared(10), y: shared(3),
  });
  await mount(true);
  const before = mounts, homeCamera = surface.careView.get();
  arrivals.length = 0;
  const select = async id => {
    const { drawing, course, currentRoom, overview } = controls.trail;
    await press('home.chooseRoom, ' + (overview ? 'home.trail.apartment' : label(currentRoom)));
    await act(() => layout({ nativeEvent: { layout: { width: 390, height: 844 } } }));
    for (const key of Object.keys(worlds))
      assert.equal(buttons.get(label(key)).accessibilityState.selected, !overview && currentRoom === key);
    await press(label(id));
    assert.equal(controls.trail.currentRoom, id);
    assert.equal(controls.trail.overview, false);
    assert.equal(controls.trail.course, course);
    assert.equal(controls.trail.drawing, drawing);
    assert.equal(surface.trailAnchor, course.start);
    assert.equal(surface.apartmentFocus, id);
    const shift = roomOffset(APARTMENT_ORIGIN, id, 360);
    const camera = surface.careView.get();
    const pan = trailLens(controls.trail.room, 360, 460, false, 360, id, camera.topDown);
    assert.ok(Math.hypot(camera.x - shift.x, camera.y - shift.y - pan.y) < .001 && camera.scale === 1);
  };
  const touch = (id, p) => {
    const local = surfacePixel.project(p, id, surfacePixel.nativeFrame(trailLens(id, 360, 460, false, 360), id), 360, 460);
    return { nativeEvent: { identifier: 1, locationX: local.x, locationY: local.y } };
  };
  const stroke = (first, last = first) => act(() => {
    pointer.onResponderGrant(first);
    pointer.onResponderRelease(last);
  });
  const { trailMarkers } = load('@/utils/cat-trail/drawn-trail');
  const startRoom = 'livingRoom';
  const origin = worlds[startRoom].home;
  await act(() => controls.openTrail(startRoom, worlds[startRoom], origin));
  const stops = [];
  for (const id of [startRoom, 'kitchen', 'office', 'kidsRoom', 'diningRoom', 'bedroom', 'bathroom']) {
    const previous = controls.trail.drawing;
    await select(id);
    const floor = touch(id, projectWorld(worlds[id].home, 360));
    const marker = touch(id, trailMarkers(worlds[id])[0]);
    if (id === 'kitchen') await stroke(floor, marker);
    else await stroke(id === startRoom ? marker : floor);
    const { points, result } = controls.trail.drawing;
    assert.ok(controls.trail.playable && !result.trimmed, id);
    const path = result.beats[0].native.path;
    assert.deepEqual(path[0], origin);
    assert.equal(trailLocation(startRoom, path.at(-1)).room, id);
    if (previous) {
      const join = previous.points.length - 1;
      assert.deepEqual(points.slice(0, join), previous.points.slice(0, join));
      const end = previous.result.preview.at(-1);
      assert.ok(Math.hypot(points[join].x - end.x, points[join].y - end.y) < .001 && points[join+1].strokeStart);
    }
    // The gait planner rounds floor bends. Ink joins above must be exact.
    assert.ok(stops.every(stop => path.some(p => Math.hypot(...p.map((v,k) => v - stop[k])) < .2)), id + ' lost an earlier flag');
    stops.push(path.at(-1));
    if (id === 'kitchen') {
      assert.ok(path.at(-1)[1] > .2, 'snap a swipe to the selected room’s furniture');
      await press('home.trail.undo');
      assert.equal(controls.trail.drawing, previous);
      assert.equal(controls.trail.currentRoom, id);
      await stroke(floor, marker);
      const onIsland = controls.trail.drawing;
      const nearby = { nativeEvent: { ...floor.nativeEvent, locationX: floor.nativeEvent.locationX + 16 } };
      await stroke(nearby, floor);
      assert.ok(controls.trail.playable && controls.trail.drawing.points.length > onIsland.points.length,
        'a second swipe in the same remote room lost the trail');
      await press('home.trail.undo');
      assert.equal(controls.trail.drawing, onIsland);
      await press('home.trail.apartment');
      const overviewInk = routePath;
      await press('home.trail.room');
      assert.equal(surface.apartmentFocus, id);
      await press('home.trail.apartment');
      assert.deepEqual(routePath, overviewInk);
    }
  }
  assert.equal(arrivals.length, 0);
  const planned = controls.trail.drawing.result.beats[0].native;
  await press('home.trail.start');
  assert.equal(surface.apartmentFocus, startRoom);
  assert.deepEqual(surface.travel.path, planned.path);
  assert.ok(![...buttons.keys()].some(key => key?.startsWith('home.chooseRoom')));
  await step();
  const savedCircuit = JSON.parse(JSON.stringify(controls.trail.saveRoute()));
  assert.equal(surface.commandAttention?.trailFinish,'course');
  const circuitFinish = planned.path.at(-1);
  // An object dropped during the first run now covers its starting point.
  // Replaying the cached run would walk through it. Keep the ink and the
  // actual finish until a resident lifts the lamp.
  const lamp = worlds.livingRoom.objects.find(o => o.modelId === 'lampTableCeramic');
  const fallen = { id: 'livingRoom:' + lamp.instanceId + ':' + lamp.modelId,
    from: savedCircuit.points[0].at, radius: .2 };
  const releaseJobs = store.bindCleanup({ value: [fallen] });
  for (const action of ['replay','continueDrawing']) {
    await press('home.trail.' + action);
    assert.ok(controls.trail.unreachable && !surface.travel,action);
    assert.deepEqual(surface.trailAnchor,circuitFinish);
    assert.deepEqual(JSON.parse(JSON.stringify(controls.trail.saveRoute())),savedCircuit);
  }
  releaseJobs();
  await press('home.trail.replay');
  const approach = surface.travel;
  assert.ok(controls.trail.approaching && approach.trailStart);
  await act(() => surface.onTrailJoin('stale'));
  assert.ok(controls.trail.approaching);
  await act(() => surface.onTrailJoin(surface.activityKey));
  assert.equal(controls.trail.approaching,false);
  assert.equal(surface.travel,approach,'clearing the approach caption must not restart playback');
  assert.deepEqual(surface.travel.path[0],circuitFinish);
  assert.equal(surface.commandAttention,undefined);
  assert.deepEqual(surface.initialCatPosition,circuitFinish);
  assert.ok([origin,...stops].every(stop => surface.travel.path.some(p =>
    Math.hypot(...p.map((v,k) => v - stop[k])) < .2)), 'replay lost a drawn room');
  await step();
  assert.deepEqual(JSON.parse(JSON.stringify(controls.trail.saveRoute())),savedCircuit);
  await press('home.trail.continueDrawing');
  assert.equal(controls.trail.currentRoom,'bathroom');
  assert.deepEqual(surface.trailAnchor,circuitFinish);
  const oldDrawing = controls.trail.drawing;
  await stroke(touch('bathroom',trailMarkers(worlds.bathroom)[0]));
  assert.ok(controls.trail.drawing.points.length>oldDrawing.points.length);
  await press('home.trail.undo');
  assert.equal(controls.trail.drawing,oldDrawing);
  await press('home.trail.clear');
  const landing = controls.trail.course.start;
  assert.equal(controls.trail.room, 'bathroom');
  assert.deepEqual(landing, trailLocation(startRoom, planned.path.at(-1)).position);
  // Save the authored route, not a series of paced legs in the old
  // room. Open it again with the cat in the bathroom, then extend it.
  await act(() => { assert.equal(controls.trail.loadRoute(savedCircuit),true); });
  assert.deepEqual(surface.trailAnchor,landing,'loading cannot move the cat');
  assert.ok(controls.trail.overview);
  const loadedDrawing = controls.trail.drawing;
  const missing = JSON.parse(JSON.stringify(savedCircuit));
  missing.points.at(-1).pad = { room:'bathroom',id:'removed' };
  assert.equal(controls.trail.loadRoute(missing),false);
  assert.equal(controls.trail.drawing,loadedDrawing,'a missing shelf must not replace the current trail');
  const { apartmentOffset, translated } = load('@/utils/apartment-world');
  const { FLOOR_Y } = load('@/utils/native-room-geometry');
  const covered = JSON.parse(JSON.stringify(savedCircuit));
  const sofa = worlds.livingRoom.objects.find(o=>o.modelId==='sofaBlueClassic');
  covered.points[covered.points.length-1] = {
    at: translated([sofa.position[0],FLOOR_Y,sofa.position[2]],apartmentOffset('livingRoom')),
  };
  assert.equal(controls.trail.loadRoute(covered),false,'a covered floor finish must not turn into a furniture jump');
  assert.equal(controls.trail.drawing,loadedDrawing);
  await press('home.trail.start');
  assert.deepEqual(surface.travel.path[0],landing);
  const rebase = p => trailLocation(startRoom,p).position;
  assert.ok(Math.hypot(...surface.travel.path.at(-1).map((v,k)=>v-rebase(circuitFinish)[k]))<.001);
  await step();
  await press('home.trail.continueDrawing');
  await stroke(touch('bathroom',trailMarkers(worlds.bathroom)[0]));
  const extended = controls.trail.saveRoute();
  assert.ok(extended.points.length > savedCircuit.points.length);
  const newFinish = controls.trail.drawing.result.beats[0].native.path.at(-1);
  const previewHeading = surface.previewHeading;
  assert.ok(Number.isFinite(previewHeading));
  await press('home.trail.start');
  assert.equal(surface.initialCatHeading,previewHeading,'first stride must match the continuation preview');
  assert.ok(surface.travel && surface.travel.legs.some(l=>l.kind==='hop'));
  assert.ok(Math.hypot(...surface.travel.path.at(-1).map((v,k)=>v-newFinish[k]))<.001);
  await step();
  await press('home.trail.replay');
  assert.deepEqual(surface.travel.path[0],newFinish);
  assert.deepEqual(surface.travel.path.at(-1),newFinish);
  await step();
  assert.equal(surface.commandAttention?.trailFinish,'perch');
  assert.deepEqual(controls.trail.saveRoute(),extended);
  await press('home.trail.clear');
  const latestLanding = controls.trail.course.start;
  await select('office');
  await stroke(touch('office', projectWorld(worlds.office.home, 360)));
  await press('home.trail.close');
  assert.deepEqual(arrivals, ['bathroom'], 'cancel should not navigate');
  assert.deepEqual(controls.rest.position, latestLanding);
  assert.deepEqual(surface.careView.get(), homeCamera);
  assert.equal(mounts, before);
  // Start at the remote finish and draw back to the original room. Exercise
  // the two-stage camera handoff, including a late ack from a previous view.
  const viewer = store.read().rooms.office;
  const tilt = topDown => act(() => { store.publish('office', { ...viewer, topDown }); });
  await tilt(true);
  await act(() => controls.openTrail('bathroom', worlds.bathroom, landing));
  const firstView = surface.inkLens;
  assert.ok(firstView.topDown && firstView.inkView);
  await act(() => surface.onInkView(firstView.inkView));
  // Repeat the bathroom gesture and choose a new room in the same batch.
  // The next two touches arrive before a separate render can publish the sofa.
  const overhead = (id, model) => {
    const world = worlds[id];
    const pad = trailMarkers(world).find(p => world.objects.some(o => o.instanceId === p.id && o.modelId === model));
    const point = trailLens(id, 360, 460, false, 360, id, true).show(pad);
    return { nativeEvent: { identifier: 1, locationX: 180 + point.x, locationY: 230 + point.y } };
  };
  const tapPad = event => {
    pointer.onResponderGrant(event);
    pointer.onResponderRelease(event);
  };
  await act(() => {
    tapPad(overhead('bathroom', 'bathroomWcFurniture'));
    controls.trail.selectRoom('livingRoom');
  });
  assert.equal(controls.trail.currentRoom, 'livingRoom');
  const vanity = controls.trail.drawing;
  assert.ok(vanity);
  await act(() => {
    tapPad(overhead('livingRoom', 'sofaBlueClassic'));
    tapPad(overhead('livingRoom', 'shelfWood'));
    controls.trail.toggle();
  });
  assert.ok(controls.trail.overview && controls.trail.playable);
  const shelfTap = controls.trail.drawing;
  await act(() => controls.trail.undo());
  const sofaTap = controls.trail.drawing;
  assert.ok(sofaTap.points.length > vanity.points.length && shelfTap.points.length > sofaTap.points.length);
  assert.deepEqual(shelfTap.points.slice(0, -2), sofaTap.points.slice(0, -1));
  await act(() => controls.trail.toggle());
  await act(() => tapPad(overhead('livingRoom', 'shelfWood')));
  assert.deepEqual(controls.trail.drawing.points, shelfTap.points);
  await act(() => { controls.trail.undo(); controls.trail.undo(); });
  assert.equal(controls.trail.drawing, vanity);
  await act(() => controls.trail.clear());
  console.log('Verified batched taps, room changes, overview and double undo preserve each stroke.');
  const stopsFromAbove = [
    ['livingRoom', 'sofaBlueClassic'], ['livingRoom', 'shelfWood'],
    ['kitchen', 'kitchenModernIslandSage'], ['office', 'deskOffice'],
    ['kidsRoom', 'kidsCottageBed'], ['bedroom', 'bedroomDoubleBed'],
    ['diningRoom', 'sofaCreamCloud'], ['bathroom', 'bathroomWcFurniture'],
  ];
  for (const [id, model] of stopsFromAbove) {
    await select(id);
    const tilted = surface.inkLens;
    assert.ok(tilted.topDown);
    const pad = trailMarkers(worlds[id]).find(p => worlds[id].objects.some(o => o.instanceId === p.id && o.modelId === model));
    assert.ok(pad, model);
    const lens = trailLens(id, 360, 460, false, 360, id, true);
    const point = lens.show(pad);
    await act(() => surface.onInkView(tilted.inkView));
    await stroke({ nativeEvent: { identifier: 1, locationX: 180 + point.x, locationY: 230 + point.y } });
    const { drawing, playable } = controls.trail;
    assert.ok(playable && !drawing.result.trimmed, model);
    const path = drawing.result.beats[0].native.path;
    const end = trailLocation('bathroom', path.at(-1));
    assert.equal(end.room, id);
    assert.ok(Math.hypot(...end.position.map((v, i) => v - pad.at[i])) < .01, model);
    const projected = trailLens('bathroom', 360, 460, false, 360, id, true).show(drawing.result.preview.at(-1));
    assert.ok(Math.hypot(projected.x - point.x, projected.y - point.y) < .01, model);
    await tilt(false);
    assert.equal(surface.inkLens.topDown, false);
    await act(() => surface.onInkView(tilted.inkView));
    await tilt(true);
    assert.notEqual(surface.inkLens.inkView, tilted.inkView, 'a stale frame cannot publish markers after a rapid reversal');
    assert.equal(controls.trail.drawing, drawing);
  }
  await press('home.trail.apartment');
  assert.ok(surface.inkLens.topDown && surface.inkLens.scale < 1);
  await press('home.trail.start');
  assert.equal(surface.inkLens, undefined);
  assert.ok(surface.careView.get().topDown);
  await step();
  await press('home.trail.close');
  assert.ok(surface.careView.get().topDown);
  assert.equal(mounts, before);
  console.log('Verified eight overhead landings across seven rooms, angle changes, overview and return.');
  console.log('Verified seven room choices, cross-room ink and furniture, undo, overview, replay and cancel from a foreign finish.');

  // Replay the freehand office loop from the phone, change angle and
  // room, then keep drawing to the island and from the sofa to the shelf.
  // Centre the recorded 361 x 450 canvas in this 360 x 460 viewport.
  const drag = async points => {
    const events = points.map(([x, y]) => ({ nativeEvent: {
      identifier: 1, locationX: x - 16.5, locationY: y - 178,
    } }));
    await act(() => pointer.onResponderGrant(events[0]));
    for (const move of events.slice(1, -1)) await act(() => pointer.onResponderMove(move));
    await act(() => pointer.onResponderRelease(events.at(-1)));
    assert.ok(controls.trail.playable && !controls.trail.drawing.result.trimmed);
    assert.equal(surface.travel, undefined);
    return controls.trail.drawing;
  };
  await tilt(false);
  await act(() => renderer.updateContainer(React.createElement(Apartment,
    { key: 'office', active: true, initialRoom: 'office' }), root, null, null));
  const officeMounts = mounts;
  await act(() => controls.openTrail('office', worlds.office, worlds.office.home));
  await act(() => surface.onInkView(surface.inkLens.inkView));
  const loop = await drag(officeLoop);
  assert.ok(loop.points.length > 3);
  await tilt(true);
  await select('kitchen');
  await act(() => surface.onInkView(surface.inkLens.inkView));
  assert.equal(controls.trail.drawing, loop);
  const kitchenLeg = await drag(islandStroke);
  await press('home.trail.undo');
  assert.equal(controls.trail.drawing, loop);
  await drag(islandStroke);
  assert.deepEqual(controls.trail.drawing.points, kitchenLeg.points);
  await select('livingRoom');
  await act(() => surface.onInkView(surface.inkLens.inkView));
  await stroke(overhead('livingRoom', 'sofaBlueClassic'));
  const shelfTrip = await drag([[132,377],[144,355],[160,331],[174,310],[189,291],[203,281]]);
  await press('home.trail.start');
  assert.deepEqual(surface.travel.path, shelfTrip.result.beats[0].native.path);
  const visited = surface.travel.legs.filter(l => l.animation === 'jumpOn').map(l => l.supportId);
  for (const [id, model] of [['kitchen', 'kitchenModernIslandSage'], ['livingRoom', 'sofaBlueClassic'], ['livingRoom', 'shelfWood']])
    assert.ok(visited.includes(id + ':' + worlds[id].objects.find(o => o.modelId === model).instanceId), model);
  await step();
  await press('home.trail.close');
  assert.equal(mounts, officeMounts);
  console.log('Verified freehand office loop, overhead kitchen continuation, undo, sofa and shelf in one run.');
  // Hold a single contact against the lower-right corner. No further
  // pointer events arrive while scrolling from the study into the kitchen.
  const event = (locationX, locationY, identifier = 1) => ({ nativeEvent: { identifier, locationX, locationY } });
  // The mock has no render loop. Retire the last submitted camera step
  // on the next frame, including the frame after scrolling stops.
  const { advanceInkPan } = load('@/utils/native-room-camera');
  const panFrame = { value: { submitted: 0, reported: 0 } };
  async function advancePan(ms) {
    while (ms >= 16) {
      await advance(16);
      const presented = advanceInkPan(panFrame, surface.inkPan?.value?.step ?? 0);
      if (presented) await act(() => surface.onInkPan(presented, .016));
      ms -= 16;
    }
    if (ms) await advance(ms);
  }
  for (const top of [true, false]) {
    await tilt(top);
    await act(() => renderer.updateContainer(React.createElement(Apartment,
      { key: 'edge-' + top, active: true, initialRoom: 'office' }), root, null, null));
    await act(() => controls.openTrail('office', worlds.office, worlds.office.home));
    await act(() => surface.onInkView(surface.inkLens.inkView));
    const edge = event(358, top ? 457 : 447);
    const middle = event(180, 230);
    const pan = surface.inkPan;
    // Cross furniture and a partition. Resolving a provisional endpoint
    // under the moving finger used to flash long detours through a door.
    await act(() => pointer.onResponderGrant(middle));
    const raw = [[180, 230]];
    for (let i=1; i<=9; i++) {
      raw.push([180-13*i,230-17*i]);
      await act(() => pointer.onResponderMove(event(...raw.at(-1))));
      await advancePan(i%3 ? 32 : 180);
      assert.deepEqual(fingerPath,raw,'provisional detour while crossing a wall');
    }
    await act(() => pointer.onResponderMove(event(NaN, NaN)));
    await advancePan(64);
    assert.deepEqual(fingerPath,raw);
    await act(() => pointer.onResponderTerminate());
    await act(() => pointer.onResponderGrant(edge));
    await advancePan(200);
    assert.equal(pan.value, undefined, 'holding a tap should not pan');
    await act(() => pointer.onResponderTerminate());
    // Start editing while the old finish is visible, then scroll until
    // it has left the viewport. This is a redraw, not a continuation.
    const oldTarget = event(112,263);
    await act(() => pointer.onResponderGrant(oldTarget));
    await act(() => pointer.onResponderRelease(oldTarget));
    const oldRoute = controls.trail.drawing;
    assert.ok(oldRoute.result.preview.length && controls.trail.playable);
    await act(() => pointer.onResponderGrant(middle));
    await act(() => pointer.onResponderMove(edge));
    await advancePan(1088);
    const scrolled = pan.value;
    assert.ok(scrolled && scrolled.x < surface.inkLens.x - 100, 'held drag did not pan');
    assert.equal(controls.trail.currentRoom, 'kitchen');
    await act(() => pointer.onResponderMove(event(180, 230, 2)));
    await advancePan(32);
    assert.ok(pan.value.x < scrolled.x, 'second pointer stole the drag');
    await act(() => pointer.onResponderMove(middle));
    await advancePan(160);
    const stopped = pan.value;
    await advancePan(160);
    assert.deepEqual(pan.value, stopped);
    await act(() => pointer.onResponderRelease(middle));
    assert.ok(controls.trail.playable && !controls.trail.drawing.result.trimmed);
    const travel = controls.trail.drawing.result.beats[0].native;
    assert.equal(travel.apartment, 'kitchen');
    assert.ok(!controls.trail.drawing.points.some(p=>p.strokeStart), 'scrolled redraw joined an old route');
    await advancePan(200);
    assert.deepEqual(pan.value, stopped);
    await press('home.trail.undo');
    assert.equal(controls.trail.drawing,oldRoute);
    await press('home.trail.undo');
    assert.equal(controls.trail.drawing, undefined);
    await act(() => pointer.onResponderGrant(middle));
    await act(() => pointer.onResponderMove(edge));
    await advancePan(100);
    await act(() => pointer.onResponderTerminate());
    const cancelled = pan.value;
    await advancePan(160);
    assert.deepEqual(pan.value, cancelled, 'cancel left an active scroll');
    assert.equal(controls.trail.drawing, undefined);
    await act(() => pointer.onResponderGrant(middle));
    await act(() => pointer.onResponderMove(event(900, 720)));
    await advancePan(100);
    assert.deepEqual(fingerPath.at(-1), [360,460], 'captured pointer left the viewport');
    await act(() => pointer.onResponderEnd(event(900, 720)));
    const lifted = pan.value;
    await advancePan(160);
    assert.deepEqual(pan.value, lifted, 'scroll continued after the drawing finger lifted');
    await act(() => pointer.onResponderRelease(event(150, 100, 2)));
    assert.ok(controls.trail.drawing);
    const beforeClear = surface.inkLens.inkView;
    await press('home.trail.clear');
    assert.equal(pan.value, undefined);
    assert.notEqual(surface.inkLens.inkView, beforeClear, 'resetting a pan in the same room needs a fresh projection');
    // At one pixel inside the band, every 16 ms tick used to be too
    // small to produce a camera update and the held drag stalled.
    await act(() => pointer.onResponderGrant(middle));
    await act(() => pointer.onResponderMove(event(319,230)));
    for (let i = 0; i < 12; i++) {
      await advancePan(16);
      assert.deepEqual(fingerPath.at(-1), [319,230], 'the scrolling tip drifted from a held finger');
    }
    assert.ok(pan.value && pan.value.x < surface.inkLens.x - 3);
    await act(() => pointer.onResponderTerminate());
    const beforeReselect = surface.inkLens.inkView;
    await select(controls.trail.currentRoom);
    assert.equal(pan.value, undefined, 'selecting the current room recentres a panned view');
    assert.notEqual(surface.inkLens.inkView, beforeReselect, 'a repeated selection starts its own camera transition');
    await act(() => surface.onInkView(surface.inkLens.inkView));
    // Pausing the game while held must disarm the next animation frame.
    await act(() => pointer.onResponderGrant(middle));
    await act(() => pointer.onResponderMove(edge));
    await advancePan(96);
    const beforePause = pan.value;
    assert.ok(beforePause);
    const resume = active => act(() => renderer.updateContainer(React.createElement(Apartment,
      { key: 'edge-' + top, active, initialRoom: 'office' }), root, null, null));
    await resume(false);
    await advancePan(250);
    assert.deepEqual(pan.value,beforePause);
    await resume(true);
    await advancePan(250);
    // The apartment closes an interrupted session on foregrounding.
    assert.equal(controls.trail,undefined);
    assert.equal(pan.value,undefined);
  }
  console.log('Verified held strokes including a 1 px edge entry, redraw past the old flag, both angles, second pointer, undo, cancellation and reset.');
  // Drawing through the partition ends in another room. Announce why
  // the route changed before offering to connect the next stroke.
  await tilt(true);
  await act(() => controls.openTrail('office', worlds.office, worlds.office.home));
  await act(() => surface.onInkView(surface.inkLens.inkView));
  const officeView = trailLens('office', 360, 460, false, 360, 'office', true);
  const cat = officeView.show(projectWorld(worlds.office.home, 360));
  const swipeFrom = async (from, x, y) => {
    const swipe = t => event(180 + from.x * (1 - t) + x * t, 230 + from.y * (1 - t) + y * t);
    await act(() => pointer.onResponderGrant(swipe(0)));
    for (let i = 1; i < 12; i++) await act(() => pointer.onResponderMove(swipe(i / 12)));
    await act(() => pointer.onResponderRelease(swipe(1)));
  };
  assert.equal(visibleHint, 'home.trail.draw');
  await swipeFrom(cat, 0, -172);
  assert.equal(controls.trail.drawing.result.beats[0].native.apartment, 'kidsRoom');
  assert.equal(visibleHint, 'home.trail.detour');
  await press('home.trail.undo');
  await swipeFrom(cat, cat.x - 60, cat.y + 30);
  const oldFlag = officeView.show(controls.trail.drawing.result.preview.at(-1));
  await swipeFrom(oldFlag, 0, -172);
  assert.ok(controls.trail.drawing.points.some(p=>p.strokeStart));
  assert.equal(visibleHint, 'home.trail.detour');
  await select('livingRoom');
  assert.equal(visibleHint, 'home.trail.connect');
  await press('home.trail.clear');
  await select('office');
  await press('home.trail.apartment');
  await act(() => surface.onInkView(surface.inkLens.inkView));
  const overview = trailLens('office', 360, 460, true, 360, 'office', true);
  const overviewCat = overview.show(projectWorld(worlds.office.home, 360));
  await swipeFrom({ x: overviewCat.x * overview.scale, y: overviewCat.y * overview.scale }, -40, -80);
  assert.equal(controls.trail.drawing.result.beats[0].native.apartment, 'kidsRoom');
  assert.equal(visibleHint, 'home.trail.detour');
  console.log('Verified the detour hint in both zooms, on extension through a wall, and continuation after a room change.');

  // Scroll past the bathroom into the gap in the apartment outline.
  // Cancelling the gesture leaves the bedroom flag visible. The next
  // stroke must follow the header's last room instead of replacing it.
  await tilt(false);
  await act(() => renderer.updateContainer(React.createElement(Apartment,
    { key: 'past-boundary', active: true, initialRoom: 'bedroom' }), root, null, null));
  await act(() => controls.openTrail('bedroom', worlds.bedroom, worlds.bedroom.home));
  await act(() => surface.onInkView(surface.inkLens.inkView));
  const targetInBedroom = event(148, 309);
  await act(() => pointer.onResponderGrant(targetInBedroom));
  await act(() => pointer.onResponderRelease(targetInBedroom));
  const original = controls.trail.drawing;
  assert.equal(original.result.beats[0].native.apartment, 'bedroom');
  await act(() => pointer.onResponderGrant(event(180, 230)));
  await act(() => pointer.onResponderMove(event(350, 460)));
  await advancePan(1856);
  await act(() => pointer.onResponderTerminate());
  assert.equal(controls.trail.currentRoom, 'bathroom');
  assert.equal(visibleHint, 'home.trail.connect');
  await swipeFrom({ x: 0, y: -120 }, 36, -110);
  assert.ok(controls.trail.drawing.points.some(p => p.strokeStart), 'lost the original route beyond the room outline');
  assert.equal(controls.trail.drawing.result.beats[0].native.apartment, 'bathroom');
  await press('home.trail.undo');
  assert.equal(controls.trail.drawing, original);
  console.log('Verified continuation and undo with the camera centre beyond the apartment boundary.');
  await act(() => renderer.updateContainer(null, root, null, null));
  native.Text = OriginalText;
}

// Replay the overview circuit with the real solver. Two extra move events
// straddle the point where a tentative floor target changes the shelf exit.
{
  const { TrailCanvas } = mocks['./ApartmentTrail'];
  const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
  const worlds = furnishedApartment();
  const course = apartmentTrail(worlds.livingRoom, worlds.livingRoom.home, 'livingRoom', worlds);
  const lens = trailLens('livingRoom', 361, 453, true, 360);
  let plans = 0;
  const solve = course.plan;
  course.plan = (...args) => { plans++; return solve(...args); };
  let drawing;
  function Circuit({ course: activeCourse = course, lens: activeLens = lens }) {
    const [current, draw] = React.useState();
    drawing = current;
    return React.createElement(TrailCanvas, { lens: activeLens, trail: { course: activeCourse, drawing, draw, playable: true, overview: true } });
  }
  await act(() => renderer.updateContainer(React.createElement(Circuit), root, null, null));
  const event = ([x,y]) => ({ nativeEvent: { identifier: 1, locationX: x - 16, locationY: y - 180 } });
  const flagCenter = () => {
    const flag = [...views].find(v => v.style?.[0]?.width === 26 && v.style[0].height === 26);
    const { left, top } = flag.style[1];
    return [left + 13, top + 13];
  };
  const checkFlag = room => {
    const { result } = drawing;
    assert.ok(!result.trimmed && result.beats[0].native.apartment === room, room);
    const [x,y] = routePath.at(-1), [u,v] = flagCenter();
    assert.ok(Math.hypot(u-x,v+30-y)<.01, room + ' flag and ink published together');
  };
  const tap = async (position, room) => {
    const e = event(position);
    await act(() => { pointer.onResponderGrant(e); pointer.onResponderRelease(e); });
    checkFlag(room);
  };
  // The recorded dining loop used to show several different detours
  // around a sofa before the user even finished drawing the bend.
  const loopPoints = [
    [237,394],[231,411],[222,421],[231,432],[247,444],[264,456],[271,466],[266,476],[252,471],[237,466],[224,460],[209,452],
    [196,444],[183,434],[173,423],[168,412],[170,406],[179,400],[194,399],[209,406],[224,413],[239,420],[254,427],[264,432],
  ];
  const loop = loopPoints.map(event);
  async function moveAlong(points, samples, interval) {
    await act(() => pointer.onResponderGrant(event(points[0])));
    for (let i=1;i<points.length;i++) {
      for (let j=1;j<=samples;j++) {
        await advance(interval/samples);
        const touch = event(points[i].map((p,k) => points[i-1][k]+(p-points[i-1][k])*j/samples));
        await act(() => pointer.onResponderMove(touch));
      }
    }
  }
  await act(() => pointer.onResponderGrant(loop[0]));
  for (const [i,e] of loop.slice(1).entries()) {
    await act(() => pointer.onResponderMove(e));
    await advance(105);
    assert.deepEqual(fingerPath.at(-1),[e.nativeEvent.locationX,e.nativeEvent.locationY]);
    assert.equal(fingerPath.length,i+2,'missing the start of the dining loop');
    assert.equal(plans,0,'planned an intermediate floor detour while the finger was moving');
  }
  const heldLoop = fingerPath;
  await advance(500);
  assert.equal(plans,0,'a pause in the overview must not replace the drawn loop with a detour');
  assert.deepEqual(fingerPath, heldLoop);
  await act(() => pointer.onResponderTerminate());
  await advance(160);
  assert.equal(drawing,undefined,'cancelled loop must not replace the next route');
  await tap([237,452], 'livingRoom');
  await tap([256,430], 'livingRoom');
  const accepted = routePath;
  const [x,y] = flagCenter();
  const grab = { nativeEvent: { identifier: 1, locationX: x, locationY: y } };
  const moves = [[247,437],[238,441],[225,448],[220,450],[218,451],[215,452],[204,454],[194,455],
    [185,454],[176,451],[168,447],[157,441],[150,435],[143,428]].map(event);
  // Keep the confirmed route and the player's ink through a pause,
  // even when an early descent would take a very different path.
  await act(() => pointer.onResponderGrant(grab));
  for (const e of moves.slice(0,4)) {
    await act(() => pointer.onResponderMove(e));
    await advance(48);
  }
  const heldExit = fingerPath;
  await advance(500);
  assert.deepEqual(routePath,accepted,'speculative floor route while holding still');
  assert.deepEqual(fingerPath,heldExit);
  await act(() => pointer.onResponderMove(moves[5]));
  await advance(32);
  assert.deepEqual(routePath,accepted,'stale floor route after resuming the stroke');
  await act(() => pointer.onResponderTerminate());
  await advance(160);
  assert.deepEqual(routePath, accepted);
  checkFlag('livingRoom');
  const beforeCrossing = plans;
  await act(() => pointer.onResponderGrant(grab));
  for (const [i,e] of moves.entries()) {
    await act(() => pointer.onResponderMove(e));
    if (!i) {
      // Run the frame alone, before even a zero-delay planner callback.
      await advance(16, true);
      assert.deepEqual(routePath, accepted, 'accepted ink disappeared while waiting for the first plan');
      assert.deepEqual(fingerPath[0], accepted.at(-1), 'start the new ink at the landing below the flag');
    }
    await advance(i ? 48 : 32);
    assert.deepEqual(routePath.slice(0, accepted.length), accepted, 'lost the accepted shelf approach');
    assert.deepEqual(fingerPath.at(-1), [e.nativeEvent.locationX, e.nativeEvent.locationY]);
    assert.deepEqual(routePath,accepted,'premature shelf exit at sample '+i);
    assert.equal(fingerPath.length,i+2,'missing unplanned stroke');
  }
  await advance(160);
  assert.deepEqual(routePath, accepted, 'hovering over the island changed the accepted line');
  assert.equal(plans,beforeCrossing,'running the planner mid-stroke can flash an unwanted landing');
  await act(() => pointer.onResponderRelease(moves.at(-1)));
  assert.equal(plans,beforeCrossing+1);
  assert.ok(routePath.length>accepted.length+12,'the shelf exit was not resolved on lift');
  checkFlag('kitchen');
  await tap([112,394], 'office');
  await tap([169,358], 'kidsRoom');
  await tap([259,367], 'bedroom');
  await tap([237,394], 'diningRoom');
  assert.equal(drawing.result.jumps, 12);
  // Recorded overview swipe. Lift before or after the final animation frame.
  const swipe = [[256,430],[247,437],[238,441],[225,448],[215,452],[204,454],[194,455],
    [185,454],[176,451],[168,447],[157,441],[150,435],[143,428]];
  // Pass through the kitchen arrow and keep going. A frame on the
  // arrow used to flash a different exit from the shelf.
  await act(() => renderer.updateContainer(React.createElement(Circuit,{key:'cross'}),root,null,null));
  await tap([237,452],'livingRoom');
  await tap(swipe[0],'livingRoom');
  const approach = routePath, beforePass = plans;
  await moveAlong(swipe, 4, 96);
  await advance(32);
  assert.deepEqual(routePath, approach);
  await act(() => pointer.onResponderMove(event([126,419])));
  await advance(250);
  assert.deepEqual(routePath, approach);
  assert.equal(plans,beforePass);
  assert.deepEqual(fingerPath.at(-1), [110,239]);
  await act(() => pointer.onResponderTerminate());
  console.log('Verified no provisional route search while crossing a landing arrow, pausing and continuing.');
  for (const samples of [1,2,3,4,5,6,7,8]) for (const interval of [65,105]) for (const delay of [0,16]) {
    await act(() => renderer.updateContainer(React.createElement(Circuit,{key:'fast'+delay}),root,null,null));
    await tap([237,452],'livingRoom');
    await tap(swipe[0],'livingRoom');
    const prefix = routePath;
    await moveAlong(swipe, samples, interval);
    await advance(delay);
    assert.deepEqual(routePath,prefix);
    // The final event can precede its own animation frame. Keep at
    // least the previous sample and the entire curved approach.
    assert.deepEqual(fingerPath[0],prefix.at(-1));
    const [x,y] = fingerPath.at(-1);
    assert.ok(fingerPath.length>=swipe.length-1 && Math.hypot(x+16-143,y+180-428)<11,
      'unresolved preview lost the stroke');
    await act(() => pointer.onResponderRelease(event(swipe.at(-1))));
    checkFlag('kitchen');
    const committed = routePath;
    await advance(160);
    assert.deepEqual(routePath,committed,'late preview after a quick release');
  }
  console.log('Verified 32 continuous shelf departures across 8 touch densities with 0 or 16 ms before lift.');
  // The straight return from the dining loop crosses the shelf icon.
  // Densely sampled touches used to add a climb and a 10 m detour.
  const dining = apartmentTrail(worlds.diningRoom, [1.274,.068,.53735], 'diningRoom', worlds);
  const diningLens = trailLens('diningRoom', 361, 453, true, 360);
  for (const samples of [1,2,3,4,5,6,7,8,10,12,16,24]) {
    await act(() => renderer.updateContainer(React.createElement(Circuit, {
      key: 'loop'+samples, course: dining, lens: diningLens,
    }), root, null, null));
    await moveAlong(loopPoints, samples, 105);
    await act(() => pointer.onResponderRelease(loop.at(-1)));
    const { result } = drawing;
    const travel = result.beats[0].native;
    assert.ok(!result.trimmed && !result.blocked, 'incomplete loop at density '+samples);
    assert.equal(result.jumps, 2, 'extra shelf visit at density '+samples);
    assert.ok(travel.distance > 36 && travel.distance < 40, 'unexpected shortcut or detour at density '+samples);
    assert.ok(!drawing.points.some(p => p.room === 'livingRoom' && p.id));
    await tap([256,430], 'livingRoom');
    assert.equal(drawing.result.jumps, 3, 'the same shelf must remain selectable');
  }
  console.log('Verified the 24-point dining loop and deliberate shelf selection at 12 touch densities.');
  await act(() => renderer.updateContainer(null, root, null, null));
  assert.equal(timers.size, 0);
  console.log('Verified the six-room circuit, pending ink, stable shelf departure and synchronized flags.');
}
