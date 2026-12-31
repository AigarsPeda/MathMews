/** Inject failures into the real hooks/view; validate cancellation, recovery and persisted diagnostics. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function execute(file, mocks, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: id => {
    assert.ok(id in mocks, `Missing mock: ${id} in ${file}`); return mocks[id];
  }, setTimeout, clearTimeout, console, ...globals }, { filename: file });
  return module.exports;
}
const settle = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return {promise,resolve,reject}; };
function hookHarness() {
  let cursor = 0, states = [], effects = [], cleanups = [];
  const react = {
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial;
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; },
    useEffect(effect) { effects.push(effect); },
    useMemo(fn,deps) { const i=cursor++, old=states[i];
      if (!old || deps.some((v,index)=>v!==old.deps[index])) states[i]={deps,value:fn()};
      return states[i].value;
    },
  };
  return { react, render(fn) { cursor = 0; effects = []; return fn(); },
    mount() { cleanups = effects.map(effect => effect()).filter(Boolean); },
    unmount() { cleanups.forEach(fn => fn()); cleanups = []; } };
}
const cleanupMock = { withCleanupScope: fn => fn };
const recoveryDir = 'scripts/native/filament-recovery/';
{
  // The host array holds its mutation lock throughout forEach and map.
  // Listener dispatch must run outside that lock, even on the first frame
  // where drawing a trail arms additional furniture callbacks.
  let locked = false;
  const received = [];
  const entries = [];
  const callbacks = { value: {} };
  for (const method of ['forEach', 'map']) {
    callbacks.value[method] = fn => {
      locked = true;
      try { return entries[method](fn); } finally { locked = false; }
    };
  }
  const { FilamentViewWithRenderCallbacks } = execute('node_modules/react-native-filament/src/react/FilamentViewWithRenderCallbacks.tsx', {
    react: { useCallback: fn => fn }, 'react/jsx-runtime': { jsx: (_, props) => props },
    'react-native': { StyleSheet: { create: s => s } }, './FilamentView': { FilamentView: 'view' },
    './RenderCallbackContext': { RenderCallbackContext: { useRenderCallbacks: () => callbacks } },
  });
  const frame = FilamentViewWithRenderCallbacks({ renderCallback: t => received.push('camera' + t) }).renderCallback;
  entries.push({ callback(t) {
    assert.equal(locked, false, 'drawing the scene blocks changes to the shared callback list');
    received.push('cat' + t);
    if (t === 1) entries.push({ callback: time => received.push('lamp' + time) });
  } });
  frame(1);
  frame(2);
  assert.deepEqual(received, ['camera1', 'cat1', 'camera2', 'cat2', 'lamp2']);
}
{
  const slots = [], effects = [];
  let cursor = 0, registrations = 0, removals = 0, frame, calls = [];
  const slot = init => { const i = cursor++; if (!(i in slots)) slots[i] = init(); return [i, slots[i]]; };
  const react = {
    createContext: value => ({ value }), useContext: () => context,
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useMemo(fn, deps) { const [i, old] = slot(() => undefined); if (!old || deps.some((v,j) => v !== old.deps[j])) slots[i] = { value: fn(), deps }; return slots[i].value; },
    useEffect(fn, deps) { const [i, old] = slot(() => undefined); if (!old || deps.some((v,j) => v !== old.deps[j])) effects.push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); },
  };
  const context = { addRenderCallback(fn) { registrations++; frame = fn; return () => { removals++; }; } };
  const { RenderCallbackContext } = execute('node_modules/react-native-filament/src/react/RenderCallbackContext.tsx', {
    react, 'react/jsx-runtime': { jsx: () => null },
    'react-native-worklets-core': { useSharedValue: value => slot(() => ({ value }))[1] },
  });
  const render = (fn, deps, enabled) => {
    cursor = 0; effects.length = 0;
    // This dispatcher executes the actual hook without a native renderer.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    RenderCallbackContext.useRenderCallback(fn, deps, enabled);
    effects.forEach(effect => effect());
  };
  render(() => calls.push('static'), [true], false);
  assert.equal(registrations, 0, 'Stationary assets do not enter the render loop');
  render(() => calls.push('initial'), [true]); frame({});
  render(() => calls.push('paused'), [false]); frame({});
  render(() => calls.push('resumed'), [true]); frame({});
  assert.deepEqual(calls, ['initial', 'paused', 'resumed']);
  assert.equal(registrations, 1, 'Pausing and resuming updates the existing drawing callback');
  assert.equal(removals, 0, 'Updating one callback never copies/removes the scene callback list');
  render(() => calls.push('static'), [true], false); frame({});
  assert.equal(calls.length, 3, 'A retired dynamic model cannot run on a queued frame');
  assert.equal(removals, 1);
  render(() => calls.push('moving'), [true], true); frame({});
  assert.equal(calls.at(-1), 'moving');
  assert.equal(registrations, 2);
  for (const value of slots) value?.cleanup?.();
  frame({}); assert.equal(calls.length, 4, 'A queued frame cannot call a removed callback');
  assert.equal(removals, 2);
}
{
  const idle = [], timers = [], order = [];
  const { withCleanupScope } = execute('node_modules/react-native-filament/src/utilities/withCleanupScope.ts', {}, {
    requestIdleCallback(fn, options) { idle.push(fn); assert.equal(options.timeout, 100); },
    setTimeout(fn) { timers.push(fn); },
  });
  withCleanupScope(() => order.push('release'))();
  order.push('child cleanup'); idle.shift()();
  assert.deepEqual(order, ['child cleanup'], 'Native memory release follows child cleanup');
  timers.shift()(); assert.deepEqual(order, ['child cleanup', 'release']);
}
{
  const errors = [];
  const { reportWorkletError } = execute('node_modules/react-native-filament/src/ErrorUtils.ts', {
    'react-native-worklets-core': { Worklets: { createRunOnJS: fn => fn } },
  }, { global: { ErrorUtils: { reportError(error) { errors.push(error); } } } });
  reportWorkletError('Native cleanup rejected', false);
  assert.equal(errors[0].message, 'Native cleanup rejected', 'String native errors retain their original message');
}
for (const file of ['hooks/useDisposableResource.ts','hooks/useBuffer.ts', 'hooks/useModel.ts','hooks/useWorkletEffect.ts','react/FilamentView.tsx', 'react/RenderCallbackContext.tsx', 'utilities/withCleanupScope.ts', 'ErrorUtils.ts']) {
  assert.equal(fs.readFileSync(`node_modules/react-native-filament/src/${file}`, 'utf8'),
    fs.readFileSync(recoveryDir + file.split('/').at(-1) + '.txt', 'utf8'), 'Installed dependency must match its reproducible patch');
}
for (const kind of ['sync', 'async']) {
  const h = hookHarness();
  const { useDisposableResource: hook } = execute('node_modules/react-native-filament/src/hooks/useDisposableResource.ts', {
    react: h.react, '../utilities/withCleanupScope': cleanupMock,
  });
  const failure = new Error(`${kind} allocation failure`);
  const initializer = () => { if (kind === 'sync') throw failure; return Promise.reject(failure); };
  h.render(() => hook(initializer, [])); h.mount(); await settle();
  assert.throws(() => h.render(() => hook(initializer, [])), error => error === failure,
    'Allocation errors must reach a scene boundary during render');
  h.unmount();
}
for (const reject of [false,true]) {
  const h = hookHarness(), pending = deferred(); let released = 0;
  const { useDisposableResource: hook } = execute('node_modules/react-native-filament/src/hooks/useDisposableResource.ts', {
    react: h.react, '../utilities/withCleanupScope': cleanupMock,
  });
  h.render(() => hook(() => pending.promise, [])); h.mount(); await settle(); h.unmount();
  if (reject) pending.reject(new Error('Cancelled initialization')); else pending.resolve({release(){released++;}});
  await settle(); assert.equal(released, reject ? 0 : 1, 'Late allocations are released once');
  assert.equal(h.render(() => hook(() => undefined, [])), undefined, 'Cancelled effects never publish errors or resources');
}
{
  const h = hookHarness(); let initialized = 0;
  const { useDisposableResource: hook } = execute('node_modules/react-native-filament/src/hooks/useDisposableResource.ts', {react:h.react,'../utilities/withCleanupScope':cleanupMock});
  h.render(() => hook(() => {initialized++;}, []));h.mount();h.unmount();await settle();
  assert.equal(initialized,0,'Do not begin allocations after unmount');
}
for (const releaseOnUnmount of [false,true]) {
  const h=hookHarness(), pending=deferred();let released=0;
  const {useBuffer:hook}=execute('node_modules/react-native-filament/src/hooks/useBuffer.ts',{
    react:h.react,'../utilities/withCleanupScope':cleanupMock,'../utilities/AssetBufferCache':{acquireAssetBuffer:()=>pending.promise},
    'react-native':{Image:{resolveAssetSource:()=>({uri:'bundle://cat.glb'})}},
  });
  h.render(()=>hook({source:1,releaseOnUnmount}));h.mount();await settle();h.unmount();
  pending.resolve({release(){released++;}});await settle();
  assert.equal(released,1,'Even model-owned buffers must be released if they never reached useModel');
  assert.equal(h.render(()=>hook({source:1,releaseOnUnmount})),undefined);
}
{
  const h=hookHarness(), failure=new Error('Asset missing');
  const {useBuffer:hook}=execute('node_modules/react-native-filament/src/hooks/useBuffer.ts',{
    react:h.react,'../utilities/withCleanupScope':cleanupMock,'../utilities/AssetBufferCache':{acquireAssetBuffer:()=>Promise.reject(failure)},
    'react-native':{Image:{resolveAssetSource:()=>({uri:'bundle://cat.glb'})}},
  });h.render(()=>hook({source:1}));h.mount();await settle();
  assert.throws(()=>h.render(()=>hook({source:1})),error=>error===failure,'Failed assets must recover rather than load forever');h.unmount();
}
{
  const h=hookHarness(), failure=new Error('Worklet setup failed'), reported=[];
  const {useWorkletEffect:hook}=execute('node_modules/react-native-filament/src/hooks/useWorkletEffect.ts',{
    react:h.react,'./useFilamentContext':{useFilamentContext:()=>({workletContext:{runAsync:async fn=>fn()}})},
    'react-native-worklets-core':{getWorkletDependencies:()=>[],isWorklet:()=>true},'../ErrorUtils':{reportWorkletError:(...args)=>reported.push(args)},
  });const fn=()=>{throw failure;};h.render(()=>hook(fn));h.mount();await settle();
  assert.throws(()=>h.render(()=>hook(fn)),error=>error===failure);h.unmount();await settle();
  assert.ok(reported.every(([,fatal])=>fatal===false),'Cleanup failures must not be promoted to fatal errors');
}
class Component {
  constructor(props){this.props=props;}
  setState(next){this.state={...this.state,...next};}
}
const jsx = (type,props)=>({type,props});
let frame, draws=0, ends=0, stops=0, nativeReports=[];
const context={renderer:{setClearContent(){},beginFrame(){return true;},render(){draws++;},endFrame(){ends++;}},view:{},engine:{setSwapChain(){throw Error('Must not install late swapchain');}},
  workletContext:{runAsync:async fn=>fn()},choreographer:{addFrameCallbackListener(fn){frame=fn;return{remove(){}};},start(){},stop(){stops++;}}};
const {FilamentView}=execute('node_modules/react-native-filament/src/react/FilamentView.tsx',{
  react:{PureComponent:Component,createRef:()=>({current:{}})},'react/jsx-runtime':{jsx},
  '../native/FilamentProxy':{FilamentProxy:{}},'../native/specs/FilamentViewNativeComponent':{},
  '../ErrorUtils':{reportWorkletError:(...args)=>nativeReports.push(args)},'../hooks/useFilamentContext':{FilamentContext:{}},
  'react-native':{findNodeHandle:()=>1},'react-native-worklets-core':{Worklets:{createSharedValue:value=>({value}),createRunOnJS:fn=>fn}},
  '../utilities/logger/Logger':{getLogger:()=>({debug(){},info(){}})},'./TouchHandlerContext':{getTouchHandlers:()=>({})},
});
{
  const view=new FilamentView({enableTransparentRendering:true});view.context=context;view.componentDidMount();
  const failure=new Error('Bad animation frame');let called=0;
  await view.updateRenderCallback(()=>{called++;throw failure;},{isValid:true});
  frame({timestamp:1});frame({timestamp:2});assert.equal(called,1,'Stop frames at the first failure');
  assert.equal(ends,1,'Release the accepted frame even if a worklet fails');
  assert.equal(draws,0,'Do not draw the failed scene');assert.equal(stops,1);assert.equal(nativeReports.length,0,'Frame failures belong to the scene boundary');
  assert.throws(()=>view.render(),/Bad animation frame/);view.componentWillUnmount();
}
{
  const view=new FilamentView({enableTransparentRendering:true});
  const steps=[], presented=[];
  let finished=0;
  view.context={...context, renderer:{
    ...context.renderer,
    beginFrame:(_surface, timestamp) => timestamp !== 2 && timestamp !== 3,
    render(){presented.push(steps.at(-1).timestamp);},
    endFrame(){finished++;},
  }};
  view.componentDidMount();
  await view.updateRenderCallback(info=>steps.push(info),{isValid:true});
  for(let i=1;i<=5;i++) frame({timestamp:i,timeSinceLastFrame:i/1000,passedSeconds:i/60});
  assert.deepEqual(presented,[1,4,5],'Only accepted frames run scene work before drawing');
  assert.equal(finished,3,'Skipped frames never call endFrame');
  assert.equal(steps.length,3);
  assert.equal(steps[1].passedSeconds,4/60);
  assert.ok(Math.abs(steps[1].timeSinceLastFrame-.009)<1e-9,'Preserve elapsed animation time on a busy GPU');
  assert.equal(steps[2].timeSinceLastFrame,.005,'Never count skipped time twice');
  view.componentWillUnmount();
}
{
  const view=new FilamentView({enableTransparentRendering:true});view.context=context;view.componentDidMount();let called=0;
  await view.updateRenderCallback(()=>called++,{isValid:false});frame({timestamp:1});
  assert.equal(called,0);assert.throws(()=>view.render(),/released before drawing/);view.componentWillUnmount();
}
{
  const view=new FilamentView({enableTransparentRendering:true}), pending=deferred();let released=0;
  view.context={...context,workletContext:{runAsync:()=>pending.promise}};view.componentDidMount();
  const creating=view.onSurfaceCreated({});view.componentWillUnmount();pending.resolve({release(){released++;}});
  await creating;assert.equal(released,1);assert.equal(view.swapChain,undefined,'Never install a surface after its view was removed');
}
{
  const view=new FilamentView({enableTransparentRendering:true,renderCallback(){}});view.context=context;view.componentDidMount();
  let oldCalls=0,newCalls=0;
  await view.updateRenderCallback(()=>oldCalls++,{isValid:true});
  const oldFrame=frame, priorStops=stops;
  const previous=view.props;view.props={...previous,renderCallback:()=>newCalls++};view.componentDidUpdate(previous);
  oldFrame({timestamp:1});assert.equal(oldCalls,0);assert.equal(newCalls,1);
  assert.equal(frame,oldFrame,'A callback update retains the native frame listener');
  assert.equal(stops,priorStops,'A prop update cannot pause or restart another room');view.componentWillUnmount();
}
let reports=[];
const {RecoveryBoundary}=execute('components/recovery/RecoveryBoundary.tsx',{
  react:{Component},'@/lib/app-diagnostics':{reportAppError:(...args)=>reports.push(args)},
});
const boundary=new RecoveryBoundary({scope:'room',children:'game',fallback:(_,retry)=>({retry})});
boundary.state=RecoveryBoundary.getDerivedStateFromError(new Error('Scene failure'));
boundary.componentDidCatch(boundary.state.error,{componentStack:'Room'});assert.equal(reports.length,1);
boundary.render().retry();assert.equal(boundary.render(),'game','Retry preserves parent game state');
let timeout, sceneActive = true, fallbacks = 0;
const sceneReports=[];
const h=hookHarness();const {SceneLoadGuard}=execute('components/recovery/SceneLoadGuard.tsx',{
  react:h.react,'react/jsx-runtime':{jsx},
  "@/hooks/use-animation-activity": { useAnimationActivity: () => ({active:sceneActive}) },
  '@/lib/app-diagnostics':{reportAppError:(...args)=>sceneReports.push(args)},
},{setTimeout:fn=>{timeout=fn;return 1;},clearTimeout(){}});
const scene=(children,stage=0,ready=false)=>h.render(()=>SceneLoadGuard({ready,stage,children,scope:'room',onStall:()=>fallbacks++}));
scene('loading');h.mount();timeout();
assert.equal(scene('loading'),null,'Release the stalled renderer without throwing a render error');h.mount();
assert.equal(fallbacks,1);assert.equal(sceneReports[0][0],'room');assert.match(sceneReports[0][1],/20 seconds/);
assert.equal(scene('furnishing',1),'furnishing','A loaded shell gives the other six rooms a fresh deadline');
assert.equal(scene('ready',1,true),'ready');h.unmount();
sceneActive = false;
assert.equal(scene('covered'),'covered','Covered scenes must not trigger recovery');
h.mount();h.unmount();sceneActive=true;
assert.equal(scene('resuming'),'resuming','Returning to Home gets a fresh loading deadline');
assert.equal(fallbacks,1);

// Exercise the real preview and timer while the engine, model or first frame stalls.
for (const stage of [0,1,2,'paint']) {
  const preview=hookHarness(), holds=[], notes=[];
  preview.react.useCallback=(fn,deps)=>preview.react.useMemo(()=>fn,deps);
  const activity={useAnimationActivity:()=>({active:true})};
  let expire;
  const guard=execute('components/recovery/SceneLoadGuard.tsx',{
    react:preview.react,'@/hooks/use-animation-activity':activity,
    '@/lib/app-diagnostics':{reportAppError:scope=>notes.push(scope)},
  },{setTimeout:(fn,ms)=>{assert.equal(ms,20000);expire=fn;return 1;},clearTimeout(){}});
  const {NativeCatDisplay}=execute('components/pet/native/NativeCatDisplay.tsx',{
    react:preview.react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{Pressable:'Pressable',StyleSheet:{flatten:value=>value}},
    'react-native-filament':{FilamentScene:'Scene',useFilamentContext:()=>({camera:{lookAt(){},setOrthographicProjection(){}}})},
    './NativeCatActor':{useCatModel:()=>({state:'loaded'}),NativeCatActor:'Actor'},
    'react-native-worklets-core':{useSharedValue:value=>preview.react.useMemo(()=>({value}),[]),Worklets:{createRunOnJS:fn=>fn}},
    '@/components/recovery/RecoveryBoundary':{RecoveryBoundary:'Boundary'},
    '@/components/recovery/SceneLoadGuard':guard,'@/hooks/use-animation-activity':activity,
    '@/contexts/StartupVisualContext':{useStartupVisualReady:value=>holds.push(value)},
    '@/lib/graphics-mode':{useGraphicsMode:()=>'3d',enableSimpleGraphicsForSession:()=>assert.fail('The room must retain 3D')},
    './StaticCatDisplay':{StaticCatDisplay:'Still'},
  });
  let readyCount=0;
  const display=()=>NativeCatDisplay({width:64,skinId:'grey',playback:{kind:'segment'},onReady:()=>readyCount++});
  preview.render(display).props.onLayout();
  const render=()=>preview.render(()=>{
    const surface=display().props.children.props.children;
    return surface.type(surface.props);
  });
  const engine=render();preview.mount();
  if(stage==='paint'){
    const portrait=()=>preview.render(()=>{
      const surface=display().props.children.props.children;
      const scene=surface.type(surface.props).props.children;
      return scene.type(scene.props);
    });
    const first=portrait();
    first.props.renderCallback();
    first.props.children[1].props.onReady();
    const draw=portrait().props.renderCallback;
    draw(); draw();
    assert.equal(readyCount,0,'An actor pose alone is too early to reveal the preview');
    draw(); draw();
    assert.equal(readyCount,1,'Release the cover once, after three rendered frames');
    portrait();
    assert.equal(holds.at(-1),true);
    preview.unmount();
    continue;
  }
  if(stage){
    engine.props.children.props.onLoadStage(stage);
    expire();
    assert.equal(render().type,'Scene','A previous deadline cannot discard a progressing portrait');
    preview.mount();
  }
  expire();
  const still=render();preview.mount();
  assert.equal(still.type,'Still');assert.equal(still.props.skinId,'grey');
  assert.equal(holds.at(-1),true,'A slow portrait releases the startup cover');
  assert.deepEqual(notes,['cat-preview']);preview.unmount();
}

// A root failure during startup must expose the recovery controls, not leave a native splash on top.
const ah=hookHarness();let hideSplash=0,recoveryFrame;
const {AppRecoveryScreen}=execute('components/recovery/AppRecoveryScreen.tsx',{
 react:ah.react,'react/jsx-runtime':{jsx,jsxs:jsx},
 'react-native':{View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:styles=>styles}},
 'expo-splash-screen':{hideAsync:async()=>{hideSplash++;}},'@/i18n':{t:key=>key},'@/constants/game':{GameColors:{}},
},{requestAnimationFrame:fn=>{recoveryFrame=fn;return 1;},cancelAnimationFrame(){}});
ah.render(()=>AppRecoveryScreen({retry(){}}));ah.mount();recoveryFrame();await settle();
assert.equal(hideSplash,1,'Startup failures reveal recovery controls');ah.unmount();
let handler,delegated=0;
execute('lib/init-error-reporting.ts',{'@/lib/app-diagnostics':{reportAppError:(...args)=>reports.push(args)}},{
 ErrorUtils:{getGlobalHandler:()=>()=>{delegated++;},setGlobalHandler:fn=>{handler=fn;}},
});handler(new Error('Unhandled error'),true);
assert.equal(delegated,1,'Unknown fatal errors must retain React Native handling');assert.equal(reports.at(-1)[2],true);

const saves=[];
const diagnostics=execute('lib/app-diagnostics.ts',{'@react-native-async-storage/async-storage':{
  getItem:async()=>null,setItem:async(key,value)=>saves.push([key,value]),
}});
await diagnostics.diagnosticsReady;
for(let i=0;i<45;i++)diagnostics.reportAppError(`scene-${i}`,{message:`error ${i} https://example.com/path?access_token=secret password=hidden Authorization: Bearer privatecredential`,stack:'stack'});
diagnostics.reportAppError('scene-44',{message:'error 44 https://example.com/path?access_token=secret password=hidden Authorization: Bearer privatecredential',stack:'stack'});
await settle();assert.equal(diagnostics.getAppDiagnostics().length,30);assert.equal(diagnostics.getAppDiagnostics()[0].scope,'scene-15');
assert.ok(!diagnostics.formatAppDiagnostics().includes('secret'));assert.ok(!diagnostics.formatAppDiagnostics().includes('hidden'));assert.ok(!diagnostics.formatAppDiagnostics().includes('privatecredential'));
for(let i=0;i<200;i++)await Promise.resolve();assert.ok(saves.length);assert.ok(saves.every(([key])=>key==='@mathmews/diagnostics'),'Diagnostics never overwrite the game save');
assert.equal(JSON.parse(saves.at(-1)[1]).length,30);
const stored=saves.at(-1)[1];const restored=execute('lib/app-diagnostics.ts',{'@react-native-async-storage/async-storage':{getItem:async()=>stored,setItem:async()=>{}}});
await restored.diagnosticsReady;assert.equal(restored.getAppDiagnostics().length,30,'Reports survive a restart');
for(const failing of [false,true]){
 const pending=deferred(), writes=[], mode=execute('lib/graphics-mode.ts',{
  react:{useSyncExternalStore(){}},'@/lib/app-diagnostics':{reportAppError(){}},
  '@react-native-async-storage/async-storage':{getItem:()=>pending.promise,setItem:async(key,value)=>writes.push(value)},
 });assert.equal(mode.getGraphicsMode(),'loading');mode.enableSimpleGraphicsForSession();
 if(failing)pending.reject(Error('Storage failed'));else pending.resolve('3d');await mode.graphicsModeReady;await settle();
 assert.equal(mode.getGraphicsMode(),'simple','A late storage read cannot override automatic recovery');assert.equal(writes.length,0,'Automatic recovery never persists Simple graphics');
 mode.setSimpleGraphics(false);await settle();assert.equal(mode.getGraphicsMode(),'3d');assert.equal(writes.at(-1),'3d');
 mode.setSimpleGraphics(true);await settle();assert.equal(writes.at(-1),'simple','An explicit Settings choice is saved');
}
for (const preference of [null, '3d', 'simple', 'true', 'invalid', new Error('Storage failed')]) {
 const mode = execute('lib/graphics-mode.ts', {
  react:{useSyncExternalStore(){}},'@/lib/app-diagnostics':{reportAppError(){}},
  '@react-native-async-storage/async-storage':{getItem:async key=>{
   assert.equal(key,'@mathmews/graphics-mode','Legacy persisted crash flags cannot override the new default');
   if(preference instanceof Error)throw preference;return preference;
  },setItem:async()=>{}},
 });await mode.graphicsModeReady;
 assert.equal(mode.getGraphicsMode(),preference==='simple'?'simple':'3d','3D is the default; only an explicit Simple preference disables it');
}
const rooms=['livingRoom','bedroom','bathroom','kitchen'];
const cache=execute('utils/native-scene-cache.ts',{'@/constants/home-rooms':{HOME_ROOM_IDS:rooms}});
assert.deepEqual(rooms.filter(room=>cache.shouldMountNativeRoom(room)),rooms,'All four home scenes warm at startup and stay mounted');
assert.equal(cache.shouldMountNativeRoom('unknown'),false);
let timers=[],ready=0,completed=0,steps=[];
const sh=hookHarness();sh.react.useRef=value=>({current:value});
const clips=JSON.parse(fs.readFileSync('scripts/3d/clips.json','utf8'));
const {StaticCatDisplay}=execute('components/pet/native/StaticCatDisplay.tsx',{
 react:sh.react,'react/jsx-runtime':{jsx},'react-native':{Image:'Image',StyleSheet:{absoluteFill:{}}},
 '@/constants/cat-animation-clips':{CAT_ANIMATION_CLIPS:clips},'@/hooks/use-animation-activity':{useAnimationActivity:()=>({active:true})},
 '@/constants/cat-skins':{CAT_SKIN_PREVIEWS:{grey:2,white:3},resolveCatSkinId:id=>id},
 '@/assets/3d/cat-preview.png':1,
},{setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout(){}});
const playback={kind:'scenario',steps:[{assetKey:'excited'},{assetKey:'eating'}]};
const portrait=sh.render(()=>StaticCatDisplay({playback,onReady:()=>ready++,onStepComplete:index=>steps.push(index),onAnimationComplete:()=>completed++}));sh.mount();
assert.equal(portrait.props.style[1].width,"100%","Intrinsic PNG dimensions must not overflow the cat slot");
assert.equal(ready,1);timers.forEach(({fn})=>fn());assert.equal(steps.join(','),'0,1');assert.equal(completed,1);
assert.ok(timers[1].ms>timers[0].ms,'Fallback care scenarios preserve step ordering');sh.unmount();
for (const [skinId,source] of [['grey',2],['white',3]]) {
  assert.equal(sh.render(()=>StaticCatDisplay({playback,skinId})).props.source,source,'Fallback previews preserve the chosen coat');
}
console.log('Verified rejected/synchronous loads, cancelled resources, frame stop/recovery, late surfaces, retry, stalled scenes, bounded local reports, graphics persistence, engine limits and fallback care completion.');

for (const staleBeforeLoad of [false,true]) {
  let valid=true,loaded=0,released=0,initializer;
  const buffer={get isValid(){return valid;},release(){assert.equal(valid,true);valid=false;released++;}};
  const asset={release(){},getBoundingBox:()=>({}),getRoot:()=>({})};
  const {useModel:renderModel}=execute('node_modules/react-native-filament/src/hooks/useModel.ts',{
    react:{useMemo:fn=>fn()},'./useBuffer':{useBuffer:()=>buffer},
    './useFilamentContext':{useFilamentContext:()=>({engine:{isValid:true,loadAsset(value){assert.equal(value.isValid,true);loaded++;return asset;}},scene:{},workletContext:{runAsync:async fn=>{if(staleBeforeLoad)valid=false;return fn();}}})},
    '../utilities/PreparedModels':{loadPreparedModel: (engine,context,buffer,_source,count) => execute('scripts/native/filament-recovery/loadModelResources.ts.txt', {}).loadModelResources(engine,context,buffer,count)},
    './useDisposableResource':{useDisposableResource:fn=>{initializer=fn;}},'./usePrevious':()=>false,'./useWorkletEffect':{useWorkletEffect(){}},
  });
  renderModel(1);await initializer();
  assert.equal(loaded,staleBeforeLoad?0:1);assert.equal(released,staleBeforeLoad?0:1);
  const retry=initializer();assert.equal(retry,undefined,'A consumed buffer waits for a fresh allocation after Fast Refresh');
}
console.log('Verified consumed model buffers and buffers released before queued loading are never reused.');

// A tab change may release the asset between the React commit and the
// queued render-thread callbacks. Do not query or re-add it in that gap.
{
  const effects = [];
  let adds = 0, releases = 0;
  const asset = {
    isValid:true, releaseSourceData(){assert.ok(this.isValid); releases++;},
    getBoundingBox(){assert.ok(this.isValid); return {};},
    getRoot(){assert.ok(this.isValid); return {};},
  };
  const scene = {isValid:true, addAssetEntities(value){assert.ok(value.isValid && this.isValid); adds++;}};
  const {useModel:renderModel} = execute('node_modules/react-native-filament/src/hooks/useModel.ts',{
    react:{useMemo:fn=>fn()}, './useBuffer':{useBuffer:()=>({})},
    './useFilamentContext':{useFilamentContext:()=>({scene})},
    '../utilities/PreparedModels':{}, './useDisposableResource':{useDisposableResource:()=>asset},
    './usePrevious':()=>false, './useWorkletEffect':{useWorkletEffect:fn=>effects.push(fn)},
  });
  assert.equal(renderModel(1).state,'loaded');
  effects.splice(0).forEach(fn=>fn());
  assert.equal(adds,1); assert.equal(releases,1);
  assert.equal(renderModel(1).state,'loaded');
  asset.isValid=false;
  effects.splice(0).forEach(fn=>fn());
  assert.equal(renderModel(1).state,'loading');
  assert.equal(adds,1); assert.equal(releases,1);
  console.log('Verified late scene callbacks skip models released during tab switches.');
}
