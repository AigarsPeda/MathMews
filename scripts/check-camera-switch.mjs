/** Times one tap on the apartment camera, and opening and closing a trail,
 * through the real Home, stages, hit targets and viewport. Filament, gestures and Skia are recording stand-ins,
 * so this covers the JS work before and after the lens moves, not GPU time.
 * Each is also timed with the previous wiring restored in memory.
 * `node --jitless scripts/check-camera-switch.mjs` is closer to Hermes. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { performance } from 'node:perf_hooks';
import { transformSync } from '@babel/core';
import React, { act } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as compilerRuntime from 'react/compiler-runtime';
import Reconciler from 'react-reconciler';
import { DefaultEventPriority, DiscreteEventPriority, NoEventPriority } from 'react-reconciler/constants.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const SIZE = { width: 390, height: 448 };
const REAL = /\/(HomeRoomStage|ApartmentViewport|ApartmentTrail|PetStage|DraggableRoomPet)$/;
let priority = NoEventPriority, press = false;
const renderer = Reconciler({
  isPrimaryRenderer: true, supportsMutation: true,
  getRootHostContext: () => null, getChildHostContext: () => null,
  prepareForCommit: () => null, resetAfterCommit() { commits.push(performance.now()); }, clearContainer() {},
  getCurrentUpdatePriority: () => priority, setCurrentUpdatePriority(next) { priority = next; },
  // Fabric gives a tap discrete priority. Deferred work must not join it.
  resolveUpdatePriority: () => priority || (press ? DiscreteEventPriority : DefaultEventPriority), maySuspendCommit: () => false,
  trackSchedulerEvent() {}, resolveEventType: () => null, resolveEventTimeStamp: () => -1.1, shouldAttemptEagerTransition: () => false,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  supportsMicrotasks: true, scheduleMicrotask: queueMicrotask,
});
const commits = [], compiled = new Map();
// Undo each change in memory, so both timings come from one checkout.
const previous = { lens: {
  'app/index.tsx': [['topDown={inView ? topDown : angle}', 'topDown={topDown}'], [' topDown={topDown && nativeGraphics} trail=', ' trail=']],
  'components/home/ApartmentViewport.tsx': [['onHouseholdLine={receiveLine}', 'onHouseholdLine={onHouseholdLine}']],
}, trail: {
  'app/index.tsx': [["const live = visible || catHomeRoomId === room;", 'const live = true;']],
  'components/home/HomeRoomStage.tsx': [['onCreateTrail={onCreateTrail ? createTrail : undefined}', 'onCreateTrail={onCreateTrail}']],
} };

async function home(undo, { scheduler = false, suites = {} } = {}) {
  const idle = new Set();
  const requestIdle = fn => { idle.add(fn); return fn; };
  const before = undo === 'lens';
  const cache = new Map(), views = new Map(), props = new Map(), counts = new Map(), lens = [], values = [];
  const bump = key => counts.set(key, (counts.get(key) ?? 0) + 1);
  const Room = React.createContext('home');
  const shared = value => ({ value, get() { return this.value; }, set(next) { this.value = typeof next === 'function' ? next(this.value) : next; },
    addListener() {}, removeListener() {} });
  const useShared = value => React.useState(() => { const next = shared(value); values.push(next); return next; })[0];
  function view(name) {
    if (!views.has(name)) views.set(name, function Probe(p) {
      const room = React.useContext(Room);
      React.useImperativeHandle(p.testID === 'apartment-viewport' ? p.ref : null, () => ({}), []);
      bump(name); bump(`${room}/${name}`);
      props.set(p.testID ?? name, p);
      if (p.accessibilityLabel) props.set(p.accessibilityLabel, p);
      if (p.label?.startsWith?.('home.chooseRoom')) props.set('choose-room', p);
      React.useLayoutEffect(() => { bump(name + ':mount'); p.onLayout?.({ nativeEvent: { layout: SIZE } }); // eslint-disable-next-line react-hooks/exhaustive-deps -- layout is reported once
      }, []);
      return React.Children.toArray(typeof p.children === 'function' ? undefined : p.children).filter(React.isValidElement);
    });
    return views.get(name);
  }
  const NativeRoomScene = React.memo(function NativeRoomScene(p) {
    bump('NativeRoomScene'); props.set('scene', p);
    // Timestamp the value the drawing thread receives.
    React.useLayoutEffect(() => {
      const camera = p.careView, set = camera.set;
      camera.set = next => { set.call(camera, next); lens.push({ at: performance.now(), frame: camera.value,
        stages: HOME_ROOM_IDS.filter(id => counts.get('stage:' + id)), overlay: !!props.get('stage:' + viewRoom).topDown }); };
      return () => { camera.set = set; };
    }, [p.careView]);
    // While drawing, the renderer reads inkLens and ignores careView.
    (before ? React.useEffect : React.useLayoutEffect)(() => {
      if (p.inkLens) lens.push({ at: performance.now(), frame: p.inkLens, ink: true,
        stages: HOME_ROOM_IDS.filter(id => counts.get('stage:' + id)), overlay: !!props.get('stage:' + viewRoom).topDown });
    }, [p.inkLens]);
    return null;
  });
  const gesture = () => new Proxy({}, { get: (_, key, self) => typeof key === 'string' && key !== 'then' ? () => self : undefined });
  const useWorklet = read => {
    const latest = React.useRef(read);
    React.useLayoutEffect(() => { latest.current = read; });
    return React.useState(() => ({ get: () => latest.current(), get value() { return latest.current(); } }))[0];
  };
  const calls = [], scheduled = new Map();
  const router = { push: route => calls.push(route), prefetch() {}, replace() {} };
  const transition = { transition: null, progress: shared(0), visit() {}, ready() {} };
  const display = { playback: { kind: 'segment', mood: 'idle', segment: { assetKey: 'idle' } }, baseMood: 'idle', send() {}, isCareBlocked: false, isCareAnimationPlaying: false };
  const activity = { activity: null, scale: shared(1), facing: shared(1), objectX: shared(0), objectY: shared(0),
    clearBlockedActivity() {}, startActivity() {}, returnHome() {}, stopActivity() {} };
  const animation = { active: true, reduceMotion: false }, iap = {}, speech = { speechMessage: null, showSpeech() {} }, editor = {};
  const translation = { t: (key, values) => values ? key + JSON.stringify(values) : key };
  const dimensions = { width: 390, height: 844, fontScale: 1, scale: 3 }, insets = { paddingTop: 0, paddingRight: 0, top: 0, bottom: 0 };
  const Game = React.createContext(null);
  const auto = known => new Proxy(known, { get: (target, key) => key in target ? target[key] : typeof key === 'string' && /^[A-Z]/.test(key) ? view(key) : undefined });
  const StyleSheet = { create: x => x, flatten: x => x, absoluteFill: {}, hairlineWidth: 1 };
  const mocks = {
    react: React, 'react/jsx-runtime': jsxRuntime, 'react/compiler-runtime': compilerRuntime,
    'react-native': auto({ StyleSheet, Platform: { OS: 'ios', select: x => x.ios ?? x.default }, Dimensions: { get: () => dimensions }, PixelRatio: { roundToNearestPixel: x => x },
      BackHandler: { addEventListener: () => ({ remove() {} }) }, PanResponder: { create: panHandlers => ({ panHandlers }) }, Alert: { alert() {} },
      useWindowDimensions: () => dimensions }),
    'react-native-reanimated': auto({ __esModule: true, default: auto({ View: view('AnimatedView') }), useSharedValue: useShared,
      useReducedMotion: () => false, cancelAnimation() {}, withTiming: to => to, withRepeat: to => to, withSequence: (...to) => to.at(-1), withDelay: (_, to) => to,
      Easing: new Proxy({}, { get: () => x => x }), useAnimatedStyle: useWorklet, useDerivedValue: useWorklet, runOnUI: fn => fn, runOnJS: fn => fn,
      useAnimatedReaction: (read, update) => React.useLayoutEffect(() => { update(read()); }) }),
    'react-native-worklets': { scheduleOnRN: (fn, ...args) => fn(...args), scheduleOnUI: (fn, ...args) => fn(...args) },
    'react-native-worklets-core': { useSharedValue: useShared, Worklets: { createSharedValue: shared, createRunOnJS: fn => fn } },
    'react-native-gesture-handler': { GestureDetector: view('GestureDetector'), Gesture: { Pinch: gesture, Pan: gesture, Tap: gesture, Simultaneous: gesture } },
    '@shopify/react-native-skia': auto({ Skia: { Path: { Make: () => ({ moveTo() {}, lineTo() {}, close() {} }) } } }),
    '@expo/vector-icons/Ionicons': view('Ionicons'), '@expo/vector-icons': auto({}), 'expo-image': auto({}),
    'expo-haptics': { ImpactFeedbackStyle: {}, impactAsync() {} }, 'expo-localization': { getLocales: () => [{ languageCode: 'en' }] },
    'expo-router': { useRouter: () => router, useFocusEffect: fn => React.useEffect(fn, [fn]), Redirect: view('Redirect') },
    'react-i18next': { useTranslation: () => translation }, '@react-native-async-storage/async-storage': {},
    '@/contexts/GameProvider': { useGame: () => React.useContext(Game) }, '@/contexts/IAPProvider': { useIAP: () => iap },
    '@/contexts/LocaleProvider': { useLocale: () => ({ locale: 'en' }) }, '@/lib/graphics-mode': { useGraphicsMode: () => '3d' },
    '@/hooks/use-animation-activity': { useAnimationActivity: () => animation }, '@/hooks/use-screen-insets': { useScreenInsets: () => insets },
    '@/hooks/use-cat-bedtime': { useCatBedtime() {} }, '@/hooks/use-room-editor': { useRoomEditor: () => editor },
    '@/hooks/use-room-transition': { useRoomTransition: () => transition }, '@/hooks/use-pet-speech': { usePetSpeech: () => speech },
    '@/hooks/use-world-period': { useWorldPeriod: () => 'day' }, '@/hooks/use-world-clock-now': { useWorldClockNow: () => 0 },
    '@/pet-display/hooks/use-pet-display': { usePetDisplay: () => display }, '@/utils/haptics': { triggerHaptic() {} },
    // The planner runs off the tap. Keep its options but not its timers.
    '@/hooks/use-room-activity': { useRoomActivity: (options, fullness, enabled, interaction) => {
      bump('PetStage'); bump(`stage:${options.homeRoomId}`); scheduled.set(options.homeRoomId, { enabled, interaction }); return activity; } },
    '@/utils/native-scene-cache': { shouldMountNativeRoom: () => true }, '@/utils/decoration-timing': { startDecorationTiming() {}, markDecorationTiming() {} },
    '@/components/pet/native/NativeRoomScene': { NativeRoomScene },
  };
  if (scheduler) {
    delete mocks['@/hooks/use-room-activity'];
    delete mocks['@/pet-display/hooks/use-pet-display'];
    mocks['@/pet-display/hooks/use-pet-base-mood'] = { usePetBaseMood: () => ({ mood: 'idle' }) };
  }
  function load(id, base = process.cwd()) {
    if (id in mocks) return mocks[id];
    let file = id.startsWith('@/') ? path.resolve(id.slice(2)) : path.resolve(base, id);
    if (/\/components\//.test(file) && !/\.(ts|tsx)$/.test(file) && !fs.existsSync(file + '.ts') && !REAL.test(file))
      return auto({ MEAL_RING_SIZE: 28 });
    if (/\.(png|webp|mp4|glb|ttf)$/.test(file)) return file;
    if (!fs.existsSync(file)) file = ['.ts', '.tsx', '.json'].map(ext => file + ext).find(fs.existsSync);
    assert.ok(file, `Resolve ${id}`);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module);
    if (file.endsWith('.json')) return module.exports = JSON.parse(fs.readFileSync(file, 'utf8'));
    const edits = previous[undo]?.[path.relative(process.cwd(), file)], key = file + (edits ? undo : '');
    if (!compiled.has(key)) {
      let source = fs.readFileSync(file, 'utf8');
      for (const [now, then] of edits || []) {
        assert.equal(source.split(now).length, 2, 'Update the previous wiring: ' + now);
        source = source.replace(now, then);
      }
      // The app ships with the compiler on. Memoization is what is under test.
      if (/\/(app|components|hooks)\//.test(file.slice(process.cwd().length))) source = transformSync(source, { filename: file, configFile: false, babelrc: false,
        parserOpts: { plugins: ['typescript', 'jsx'] }, plugins: [['babel-plugin-react-compiler', { target: '19' }]] }).code;
      compiled.set(key, new vm.Script(`(function(module,exports,require,__DEV__,requestIdleCallback,cancelIdleCallback,requestAnimationFrame,cancelAnimationFrame){${
        ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText}\n})`, { filename: file }));
    }
    compiled.get(key).runInThisContext()(module, module.exports, child => load(child, path.dirname(file)), false, requestIdle, fn => idle.delete(fn), () => 1, () => {});
    return module.exports;
  }
  const { ROOM_PACK_IDS } = load('@/constants/store-packs'), { HOME_ROOM_IDS } = load('@/constants/home-rooms');
  const { createPackLayout, suggestedRoom } = load('@/utils/room-pack'), { roomObjectScale } = load('@/constants/room-scale');
  const { captureHomeRoom, previewHomeRoom, sendCatToRoom, switchHomeRoom } = load('@/utils/home-rooms');
  const save = load('@/utils/game-storage').createDefaultGameSave(), progress = save.progress;
  const viewRoom = save.pet.homeRoomId ?? 'livingRoom', frame = { ...SIZE, sizeScale: roomObjectScale(SIZE.width) };
  // Furnish every room with the shipped set designed for it.
  const layouts = Object.fromEntries(HOME_ROOM_IDS.map(room => {
    const id = suites[room] ?? ROOM_PACK_IDS.find(id => suggestedRoom(id) === room) ?? 'suiteCafe';
    return [room, createPackLayout(id, frame, room)];
  }));
  const pet = { ...save.pet, type: 'cat', ...layouts[viewRoom], roomLayoutAspect: SIZE.height / SIZE.width,
    homeRooms: Object.fromEntries(HOME_ROOM_IDS.map(id => [id, captureHomeRoom(layouts[id])])) };
  const game = new Proxy({ ...save, pet, progress, isReady: true, hasCompletedOnboarding: true, wallet: { coins: 100 }, placementDraft: undefined, decorationEntry: undefined,
    setPet: update,
    recordInteraction() { const at = ++clock; update(pet => ({ ...pet, lastInteractionAt: at })); return at; },
    sendCatToRoom: (id, follow) => update(pet => sendCatToRoom(pet, id, follow)) }, {
    get: (target, key) => key in target ? target[key] : typeof key === 'string' && !['then', 'toJSON'].includes(key) ? (target[key] = () => false) : undefined });
  const Home = load('@/app/index').default;
  // Attribute every render to its room.
  const stage = load('@/components/home/HomeRoomStage'), Stage = stage.HomeRoomStage;
  stage.HomeRoomStage = function RecordedStage(p) {
    props.set('stage:' + (p.homeRoomId ?? 'livingRoom'), p);
    return React.createElement(Room.Provider, { value: p.homeRoomId ?? 'livingRoom' }, React.createElement(Stage, p));
  };
  const errors = [], fail = error => errors.push(error);
  const root = renderer.createContainer({}, 1, null, false, null, '', fail, fail, fail, null);
  const settle = async fn => { await act(async () => { await fn(); }); if (errors.length) throw errors[0]; };
  const render = value => renderer.updateContainer(React.createElement(Game.Provider, { value }, React.createElement(Home)), root, null, null);
  // Every save replaces the profile, as GameProvider does.
  let profile = pet, clock = Date.now();
  function update(change) {
    const next = change(profile);
    if (next === profile) return;
    profile = next;
    render(new Proxy(game, { get: (target, key) => key === 'pet' ? next : target[key] }));
  }
  await settle(() => render(game));
  const angle = ({ topDown, sideFollow }) => sideFollow ? 'side-follow' : topDown ? 'top' : 'side';
  return {
    idle, rooms: HOME_ROOM_IDS, viewRoom, lens, values, counts, settle, load, angle, props: name => props.get(name), stage: id => props.get('stage:' + (id ?? viewRoom)), scene: () => props.get('scene'),
    furniture: HOME_ROOM_IDS.reduce((sum, id) => sum + previewHomeRoom(pet, id).placedDecorations.length, 0),
    visit: id => update(pet => switchHomeRoom(pet, id)),
    cat: () => profile.catHomeRoomId ?? profile.homeRoomId, scheduler: id => scheduled.get(id),
    async interact() { let at; await settle(() => { at = game.recordInteraction(); }); return at; },
    async tap(fn) {
      counts.clear(); lens.length = 0; commits.length = 0;
      const started = performance.now();
      await settle(() => { press = true; try { fn(); } finally { press = false; } });
      return { started, ms: performance.now() - started, commits: commits.length, stages: HOME_ROOM_IDS.filter(id => counts.get('stage:' + id)) };
    },
    async toggle() {
      const last = props.get('scene'), { started } = await this.tap(() => props.get('apartment-camera').onPress());
      const scene = props.get('scene'), drawn = lens.filter(step => !!step.ink === !!scene.inkLens);
      const done = performance.now(), final = angle(drawn.at(-1).frame), reached = drawn.find(({ frame }) => angle(frame) === final);
      return { angle: final, lensMs: reached.at - started, totalMs: done - started, first: reached.stages, overlay: reached.overlay,
        stages: HOME_ROOM_IDS.filter(id => counts.get('stage:' + id)), scene: counts.get('NativeRoomScene') ?? 0,
        changed: Object.keys(scene).filter(key => scene[key] !== last[key]) };
    },
    close: () => settle(() => renderer.updateContainer(null, root, null, null)),
  };
}

const median = values => values.toSorted((a, b) => a - b)[values.length >> 1];
const modes = {
  browse() {},
  decorate: h => h.settle(() => h.stage().roomToolbar.onDecoratingChange(h.viewRoom, true)),
  async draw(h) {
    await h.settle(() => h.stage().roomToolbar.onDecoratingChange(h.viewRoom, false));
    const { world } = h.scene();
    await h.settle(() => h.stage().onCreateTrail(h.viewRoom, world, world.home));
    assert.ok(h.scene().inkLens, 'The trail editor is open');
    assert.equal(h.scene().inkLens.topDown, false, 'A new trail opens from the side');
  },
  async follow(h) {
    // Tap marked landings until the planner accepts a route.
    for (const { x, y } of h.props('Trace').perches) {
      const { width, height, onDrawing, onTap } = h.props('Trace');
      await h.settle(() => { onDrawing(true); onTap(width / 2 + x, height / 2 + y); });
      if (!h.props('trail-action').disabled) break;
    }
    await h.settle(() => h.props('trail-action').onPress());
    assert.ok(h.scene().readTrail?.(), 'The cat is following the trail');
  },
};
const was = await home('lens'), now = await home();
{
  const { saveFall, preparedKnock, apartmentObjects } = now.scene();
  const lamp = apartmentObjects.objects.find(o => o.modelId === 'lampTableCeramic' && preparedKnock.has(o.instanceId));
  const { room, id } = lamp.apartmentTarget;
  const key = room + ':' + id + ':' + lamp.modelId;
  const record = { id: key, from: [1, .2, 1], dx: 1, dz: 0 };
  const saved = await now.tap(() => saveFall(key, record));
  assert.equal(now.scene().fallenProps[0].id, key);
  assert.equal(now.scene().saveFall, saveFall);
  const returned = await now.tap(() => saveFall(key));
  assert.equal(now.scene().fallenProps, undefined);
  assert.equal(saved.stages.length + returned.stages.length, 0, 'Saving a prop must not redraw the room stages');
  console.log('Room renders on landing / return', saved.stages.length, returned.stages.length);
}
{
  // Panning through the exact origin must match its neighbours on both sides.
  const { apartmentGroundY, configureRoomCamera } = now.load('@/utils/native-room-camera');
  const pose = (x, y, groundY, lift = 0) => {
    let result;
    configureRoomCamera({ setProjection() {}, lookAt(eye, target) { result = [...eye, ...target]; } }, SIZE.width / SIZE.height, { x, y, scale: 1 }, SIZE.width, groundY, undefined, lift);
    return result;
  };
  for (const groundY of [apartmentGroundY(SIZE.width, SIZE.height, 1), 0, undefined]) for (const [x, y] of [[1e-6, 0], [0, 1e-6], [0, -1e-6]])
    assert.ok(Math.hypot(...pose(0, 0, groundY).map((v, i) => v - pose(x, y, groundY)[i])) < 1e-6, `The lens jumps at the origin with ground ${groundY}`);
}
{
  // A resident can be mid-sentence when the angle changes.
  const { projectWorld } = now.load('@/utils/native-room-world'), { translated, apartmentOffset } = now.load('@/utils/apartment-world');
  const line = { key: 'morningA.mia', point: translated([.7, 1.8, -.4], apartmentOffset(now.viewRoom)) };
  const height = topDown => projectWorld([.7, 1.8, -.4], SIZE.width, topDown).y, at = y => now.values.some(v => Math.abs(v.value - y) < 1e-6);
  const speak = now.scene().onHouseholdLine;
  await now.settle(() => speak(line));
  assert.ok(at(height(false)) && !at(height(true)));
  const { angle } = await now.toggle();
  assert.equal(angle, 'top');
  assert.equal(now.scene().onHouseholdLine, speak, 'The household keeps its receiver, and with it both rigs');
  assert.equal(now.counts.get('PetSpeechBubble:mount'), undefined, 'An open bubble stays mounted');
  assert.ok(at(height(true)) && !at(height(false)), 'The open bubble moves with the lens');
  // Turn back and leave in one frame.
  const next = now.rooms.find(id => id !== now.viewRoom);
  await now.settle(() => { now.props('apartment-camera').onPress(); now.visit(next); });
  assert.ok(!now.stage(next).topDown, 'The room in view has the latest angle');
  assert.equal(now.lens.at(-1).frame.topDown, false);
  assert.notEqual(now.scene().onHouseholdLine, speak, 'A new room announces its line again');
  await now.settle(() => { speak(undefined); now.visit(now.viewRoom); });
  // Covered rooms keep an old angle. Coming into view must never show it.
  for (const top of [true, false]) {
    await now.toggle();
    assert.equal(!!now.stage(next).topDown, !top, 'A covered room is left alone');
    for (const id of [next, now.viewRoom]) {
      now.lens.length = 0;
      await now.settle(() => now.visit(id));
      assert.equal(!!now.stage(id).topDown, top, 'Hit targets turn as the room comes into view');
      assert.ok(now.lens.length && now.lens.every(({ frame }) => frame.topDown === top), 'The lens keeps its angle between rooms');
    }
  }
  // Leave both homes with the same profile history before timing them.
  await was.settle(() => was.visit(next));
  await was.settle(() => was.visit(was.viewRoom));
}
// Scroll the drawing into another room, turn the lens, and compare the floor
// point in the middle of the screen. Picking a room still centres it.
async function pannedTurn(h) {
  const { advanceInkPan, apartmentGroundY, configureRoomCamera } = h.load('@/utils/native-room-camera');
  // The scene stub has no render loop. Submit the new lens and let
  // Filament's next frame acknowledge it before switching views.
  const pan = (x, y) => h.settle(() => {
    h.props('Trace').onPan({ x, y });
    const { inkPan, onInkPan } = h.scene();
    const step = inkPan.value.step;
    const frame = { value: { submitted: 0, reported: 0 } };
    assert.equal(advanceInkPan(frame, step), 0);
    onInkPan(advanceInkPan(frame, step), 1/60);
  });
  const middle = () => {
    // Scene prefers a live pan of the same view over the resting lens.
    const { inkLens, inkPan, world: { width, height } } = h.scene();
    const lens = inkPan.value?.inkView === inkLens.inkView ? inkPan.value : inkLens;
    let ray;
    configureRoomCamera({ setProjection() {}, lookAt(eye, target) { ray = [eye, target]; } }, width / height, lens, width,
      apartmentGroundY(width, height, lens.scale), undefined, lens.topDown ? 1 : 0);
    const [eye, target] = ray, t = (eye[1] - .9) / (eye[1] - target[1]);
    return { top: !!lens.topDown, x: eye[0] + (target[0] - eye[0]) * t, z: eye[2] + (target[2] - eye[2]) * t };
  };
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const home = middle();
  await h.toggle();
  const rest = gap(home, middle());
  await h.toggle();
  const room = h.scene().apartmentFocus;
  for (const [x, y] of [[14, 9], [-14, 9], [14, -9], [-14, -9]]) {
    for (let i = 0; i < 24; i++) await pan(x, y);
    if (h.scene().apartmentFocus !== room) break;
  }
  const start = middle(), moved = gap(home, start), reached = h.scene().apartmentFocus;
  assert.notEqual(reached, room, 'The drawing is panned into another room');
  await h.settle(() => { h.props('apartment-camera').onPress(); h.props('apartment-camera').onPress(); });
  assert.equal(middle().top, start.top);
  assert.equal(h.scene().apartmentFocus, reached);
  assert.ok(gap(start, middle()) < .01, 'Two taps in one frame must keep the panned centre');
  const drift = [];
  for (let turn = 0; turn < 4; turn++) {
    await h.toggle();
    const next = middle();
    assert.equal(next.top, turn % 2 ? start.top : !start.top);
    assert.equal(h.scene().apartmentFocus, reached);
    drift.push(gap(start, next));
  }
  assert.ok(moved > 1 && Math.max(...drift) < rest + .01, `Turning the lens keeps the panned floor point ${drift}`);
  await h.settle(() => h.props('choose-room').actions.find(({ id }) => id === room).onPress());
  assert.ok(gap(home, middle()) < rest + .01, 'Picking a room centres it');
  await h.toggle(); await h.toggle();
  assert.ok(gap(home, middle()) < rest + .01, 'A later turn does not bring back the old pan');
  await pan(27, 18);
  await h.toggle(); await h.toggle();
  assert.ok(gap(home, middle()) > .1, 'The same room is panned after turning twice');
  await pan(20, 10);
  await h.settle(() => h.props('home.trail.apartment').onPress());
  await h.settle(() => h.props('home.trail.room').onPress());
  assert.ok(gap(home, middle()) < .01, 'Leaving the overview centres the room without resurrecting an earlier tilt');
}
// Leave a drawing at the other angle, while the stage under it has the old one.
async function closeTurned(h) {
  const before = !!h.stage().topDown;
  if (!!h.scene().inkLens.topDown === before) await h.toggle();
  assert.equal(!!h.stage().topDown, before, 'A stage under the drawing is left alone');
  h.lens.length = 0;
  await h.settle(() => h.props('home.trail.close').onPress());
  assert.ok(!h.scene().inkLens && !!h.stage().topDown === before, 'Closing restores the apartment angle');
  const room = h.lens.filter(step => !step.ink);
  assert.ok(room.length && room.every(({ frame }) => !!frame.topDown === before), 'Closing never flashes the drawing angle');
  const { world } = h.scene();
  await h.settle(() => h.stage().onCreateTrail(h.viewRoom, world, world.home));
  assert.equal(h.scene().inkLens.topDown, false, 'Reopening resets the drawing angle');
}
const rows = {};
for (const [mode, enter] of Object.entries(modes)) {
  await enter(was); await enter(now);
  for (let i = 0; i < 10; i++) { await was.toggle(); await now.toggle(); }
  const old = [], next = [];
  // Alternate them, so a GC pause or a busy machine affects both alike.
  for (let i = 0; i < 40; i++) { old.push(await was.toggle()); next.push(await now.toggle()); }
  const ms = (runs, key) => +median(runs.map(run => run[key])).toFixed(2);
  rows[mode] = { 'lens ms before': ms(old, 'lensMs'), 'lens ms after': ms(next, 'lensMs'), 'total ms before': ms(old, 'totalMs'), 'total ms after': ms(next, 'totalMs'),
    'stages first': `${old[0].first.length} -> ${next[0].first.length}`, 'scene renders': `${old[0].scene} -> ${next[0].scene}`, 'scene props': `${old[0].changed} -> ${next[0].changed}` };
  const covered = mode === 'draw' || mode === 'follow';
  for (const run of next) {
    assert.deepEqual(run.first, covered ? [] : [now.viewRoom], `${mode}: the lens only waits for the stage on screen`);
    if (!covered) {
      assert.equal(run.overlay, run.angle === 'top', `${mode}: hit targets turn in the same commit as the lens`);
      assert.equal(run.scene, 0, `${mode}: a new angle must not reconcile the native apartment`);
    }
    assert.ok(run.changed.every(key => key === 'inkLens'), `${mode}: ${run.changed}`);
  }
  if (mode !== 'follow') {
    const run = await now.toggle();
    assert.deepEqual(run.stages, covered ? [] : [now.viewRoom], `${mode}: covered rooms never render for a tap`);
    // Two taps inside one frame return to the first angle.
    await now.settle(() => { now.props('apartment-camera').onPress(); now.props('apartment-camera').onPress(); });
    if (!covered) assert.equal(!!now.stage().topDown, run.angle === 'top', `${mode}: double tap`);
    assert.equal(!!(now.scene().inkLens ?? now.lens.at(-1).frame).topDown, run.angle === 'top', `${mode}: double tap lens`);
  }
  if (mode === 'draw') { await pannedTurn(now); await closeTurned(now); }
}
{
  // The stand-in above can't see how Scene hands the lens to its worklet.
  const source = fs.readFileSync('components/pet/native/NativeRoomScene.tsx', 'utf8');
  assert.match(source, /useLayoutEffect\(\(\) => \{ drawing\.value = \{[^}]*\binkLens\b/, 'The ink lens is published with its commit');
  assert.match(source, /current\.inkLens \?\? focus\.value/, 'The renderer draws from the lens timed here');
  const { approachCameraPitch } = now.load('@/utils/native-room-camera');
  for (const fps of [30, 60, 120]) {
    let up = 0, frames = 0;
    while (up < 1 && frames < 100) { up = approachCameraPitch(up, 1, 1 / fps); frames++; }
    assert.ok(up === 1 && Math.abs(frames / fps - .15) <= 1 / fps + 1e-9, `The lens turns in ${frames / fps}s at ${fps}fps`);
    // A second tap halfway reverses from the same angle, at the same speed.
    const half = approachCameraPitch(.5, 0, 1 / fps);
    assert.ok(half < .5 && Math.abs(.5 - half - 1 / fps / .15) < 1e-9);
  }
  assert.ok(approachCameraPitch(0, 1, 5) < .5, 'A long stall never cuts straight to the other angle');
}
const trails = {};
{
  // The living room set has the only bowl, for a meal straight after a trail.
  const suites = { livingRoom: 'suiteLiving' }, next = 'bedroom';
  const local = (h, id) => h.stage(id).apartmentStore.read();
  // Draw to a landing in either room, run there, and return it in that room's space.
  async function complete(h, to, target) {
    const from = h.cat(), { translated, apartmentOffset } = h.load('@/utils/apartment-world');
    const { perches, width, height, onDrawing, onTap } = h.props('Trace');
    const goal = perches.find(({ id }) => target ? id === target : to === from ? !id.includes(':') : id.startsWith(to + ':'));
    await h.settle(() => { onDrawing(true); onTap(width / 2 + goal.x, height / 2 + goal.y); });
    assert.ok(!h.props('trail-action').disabled, 'The selected landing must be reachable');
    await h.settle(() => h.props('trail-action').onPress());
    const { activityKey, readTrail, onRoomStepComplete } = h.scene(), end = readTrail().path.at(-1);
    await h.settle(() => onRoomStepComplete(activityKey, end, { heading: 0 }));
    assert.equal(h.props('trail-action').accessibilityLabel, 'home.trail.replay', 'The trail is complete');
    return translated(translated(end, apartmentOffset(from)), apartmentOffset(to), -1);
  }
  async function cycle(h, to) {
    const from = h.cat(), world = local(h, from).worlds[from];
    const open = await h.tap(() => h.stage(from).onCreateTrail(from, world, world.home));
    assert.ok(h.scene().inkLens && !h.scheduler(from).enabled, 'Opening a trail stops the ordinary scheduler');
    await complete(h, to);
    const close = await h.tap(() => h.props('home.trail.close').onPress());
    assert.ok(h.cat() === to && h.scene().apartmentFocus === to && !h.scene().trailCamera, 'The view and the cat are where the trail ended');
    for (const id of h.rooms) assert.equal(h.scheduler(id).enabled, id === to, `${id}: only the cat's room is scheduled`);
    return { open, close };
  }
  const was = await home('trail', { suites }), now = await home(undefined, { suites });
  // The actual cat menu can use idle time before the first Create press.
  const touch = now.props('apartment-viewport');
  now.scene().pickerRef.current = { pick: async () => 'cat' };
  const event = { nativeEvent: { touches: [{}], pageX: 100, pageY: 100, locationX: 100, locationY: 100 }, persist() {} };
  await now.settle(() => { touch.onTouchStart(event); return touch.onPress(event); });
  assert.ok(now.props('ActionPopover').actions.some(action => action.label === 'home.trail.create'));
  const warm = now.idle.size;
  for (const work of [...now.idle]) { now.idle.delete(work); work(); }
  assert.ok(warm && now.idle.size, 'The menu prepares the next room in a separate idle slot');
  const runs = { open: [[], []], 'close, same room': [[], []], 'close, next room': [[], []] };
  for (let i = 0; i < 48; i++) {
    const from = now.cat(), crossing = i % 2 === 1, to = !crossing ? from : from === next ? now.viewRoom : next;
    for (const [side, h] of [was, now].entries()) {
      const { open, close } = await cycle(h, to), all = h.rooms;
      if (side && !i) {
        assert.equal(now.idle.size, 0, 'Opening immediately cancels unfinished preparation');
        assert.equal(touch.ref.current, null, 'The ordinary apartment cannot receive touches under the trail');
        assert.ok(now.props('apartment-viewport').ref.current, 'The touch surface returns on Close');
      }
      const touched = all.filter(id => id === from || id === to);
      assert.deepEqual(open.stages, side ? [from] : all, 'Opening a trail only renders the room it starts in');
      assert.deepEqual(close.stages, side ? touched : all, 'Closing a trail only renders the rooms the cat left and reached');
      if (i < 8) continue;
      runs.open[side].push(open);
      runs[crossing ? 'close, next room' : 'close, same room'][side].push(close);
    }
  }
  const cancelled = [[], []];
  for (let i = 0; i < 24; i++) {
    for (const [side, h] of [was, now].entries()) {
      const from = h.cat(), world = local(h, from).worlds[from];
      await h.tap(() => h.stage(from).onCreateTrail(from, world, world.home));
      assert.ok(h.scene().inkLens && !h.scheduler(from).enabled);
      const close = await h.tap(() => h.props('home.trail.close').onPress());
      assert.ok(!h.scene().inkLens && h.scheduler(from).enabled && h.cat() === from);
      assert.deepEqual(close.stages, side ? [from] : h.rooms);
      assert.ok(h.counts.get('RoomActionMenu:mount') <= 1, 'Cancelling only remounts the toolbar menu');
      if (i >= 4) cancelled[side].push(close);
    }
  }
  runs['close, no stroke'] = cancelled;
  for (const [name, [old, next]] of Object.entries(runs)) {
    const ms = list => +median(list.map(run => run.ms)).toFixed(2);
    trails[name] = { 'ms before': ms(old), 'ms after': ms(next), 'stages': `${old[0].stages.length} -> ${next[0].stages.length}`, 'commits': `${old[0].commits} -> ${next[0].commits}` };
  }
  // A changed interaction time sends the cat home. A room that missed one while
  // covered must not take it for a new tap when it is shown, but still hear the next.
  const catRoom = now.cat(), other = now.rooms.find(id => id !== catRoom), before = now.scheduler(other).interaction;
  await cycle(now, catRoom);
  await now.settle(() => now.visit(other));
  assert.equal(now.scheduler(other).interaction, before, 'A room coming into view does not replay an old tap');
  const at = await now.interact();
  assert.equal(now.scheduler(other).interaction, at, 'The room in view hears a tap');
  assert.equal(now.scheduler(catRoom).interaction, at, "So does the cat's room, even out of view");
  // The cat can be sent on a trail from the next room.
  const world = local(now, catRoom).worlds[catRoom];
  await now.settle(() => now.stage(catRoom).onCreateTrail(catRoom, world, world.home));
  assert.ok(!now.scheduler(catRoom).enabled, "A trail blocks the cat's room while it is out of view");
  await now.settle(() => now.props('home.trail.close').onPress());
  assert.ok(now.scheduler(catRoom).enabled);
  await was.close(); await now.close();

  async function choose(h, label) {
    const action = local(h, h.cat()).rooms[h.cat()].menu('cat').actions.find(action => action.label === label);
    assert.ok(action && !action.disabled, label);
    await h.tap(() => action.onPress());
  }
  // The timing harness above stubs the activity scheduler. In the actual
  // handoff, the closing tap must not enqueue a second trip home or make
  // Filament consume a second scene just to restore puzzle invitations.
  {
    const h = await home(undefined, { suites, scheduler: true });
    const { apartmentGeometry } = h.load('@/utils/apartment-world');
    const geometry = apartmentGeometry(h.scene().apartmentObjects.objects);
    const invitations = h.scene().invitations, clock = invitations.value;
    assert.ok(clock);
    for (const to of [h.cat(), next, h.viewRoom]) {
      await choose(h, 'home.trail.create');
      assert.equal(invitations.value, undefined);
      const end = await complete(h, to);
      const close = await h.tap(() => h.props('home.trail.close').onPress());
      assert.ok(close.commits <= 2, 'No follow-up command on Close');
      assert.equal(h.counts.get('NativeRoomScene'), 1, 'A finished run hands back the scene once');
      assert.equal(h.scene().invitations.value, clock);
      assert.equal(apartmentGeometry(h.scene().apartmentObjects.objects), geometry);
      assert.equal(h.cat(), to);
      assert.ok(!h.scene().travel && Math.hypot(...end.map((v, i) => v - h.scene().trailAnchor[i])) < 1e-6);
    }
    await h.close();
  }
  // Interrupt a real sofa command before or after landing. The last tap
  // wins, the original sleep plan never resumes, and the shelf is playable.
  for (const mode of ['pet', 'draw', 'change', 'approach', 'eat']) {
    const h = await home(undefined, { suites, scheduler: true });
    const advance = scene => h.settle(() => scene.onRoomStepComplete(scene.activityKey, scene.travel.path.at(-1), { heading: 0 }));
    const waitForPlan = () => h.settle(() => new Promise(resolve => setTimeout(resolve, 5)));
    const meal = mode === 'eat' || mode === 'approach';
    await choose(h, meal ? 'home.catCommands.bowlEat' : 'home.catCommands.sofaSleep');
    await waitForPlan();
    if (meal) {
      assert.match(h.scene().activityKey, /^bowlEat:/);
      if (mode === 'eat') {
        await advance(h.scene());
        assert.equal(h.scene().playback.segment.assetKey, 'eating');
      }
      const at = h.scene().travel.path[0];
      await h.settle(() => h.scene().onContactPosition(at));
      await choose(h, 'home.trail.create');
      assert.ok(h.scene().inkLens);
      assert.deepEqual(h.scene().trailAnchor, at);
      await h.close();
      continue;
    }
    await advance(h.scene());
    const flight = h.scene(), seat = flight.travel.path.at(-1);
    assert.ok(flight.travel.jump);
    if (mode === 'pet') {
      await advance(flight);
      await advance(h.scene());
      assert.equal(h.scene().playback.segment.assetKey, 'curlSleep');
      await choose(h, 'home.pet');
    } else {
      await choose(h, 'home.trail.create');
      if (mode === 'change') await choose(h, 'home.pet');
      assert.equal(h.scene().activityKey, flight.activityKey);
      assert.ok(!h.scene().inkLens && !h.scene().petting);
      await advance(flight);
    }
    assert.ok(!h.scene().travel && !h.scene().activityKey);
    assert.ok(Math.hypot(...seat.map((v, i) => v - h.scene().trailAnchor[i])) < 1e-6);
    if (mode === 'draw') {
      assert.ok(h.scene().inkLens);
      const shelf = h.scene().world.objects.find(o => o.modelId === 'shelfWood');
      const landing = await complete(h, h.cat(), shelf.instanceId);
      assert.ok(landing[1] > seat[1]);
      await h.tap(() => h.props('home.trail.close').onPress());
      await choose(h, 'home.pet');
      assert.ok(Math.hypot(...landing.map((v, i) => v - h.scene().trailAnchor[i])) < 1e-6);
    }
    assert.ok(h.scene().petting && !h.scene().travel && !h.scene().inkLens);
    assert.equal(h.scene().playback.segment.assetKey, 'petLean');
    await h.close();
  }
  // Between crossing a door and finishing a walk, the renderer still
  // reports the position in the previous room's coordinates.
  for (const action of ['home.trail.create', 'home.pet']) {
    const h = await home(undefined, { suites, scheduler: true });
    const { translated, apartmentOffset } = h.load('@/utils/apartment-world');
    const start = local(h, h.cat()).worlds[next].home;
    const at = translated(translated(start, apartmentOffset(next)), apartmentOffset(h.cat()), -1);
    await h.settle(() => h.scene().onContactPosition(at));
    await choose(h, action);
    assert.equal(h.cat(), next);
    assert.ok(action === 'home.pet' ? h.scene().petting : h.scene().inkLens);
    assert.ok(Math.hypot(...start.map((v, i) => v - h.scene().trailAnchor[i])) < 1e-6);
    await h.close();
  }
  console.log('Verified petting and drawing at the sofa, shelf, bowl and doorway, including a changed request in flight.');

  // With the real scheduler, cross a doorway, close, and eat at once.
  const meals = [];
  for (const undo of ['trail', undefined]) {
    const h = await home(undo, { suites, scheduler: true });
    const press = label => choose(h, label);
    let landing;
    for (const to of [next, h.viewRoom]) {
      await press('home.trail.create');
      landing = await complete(h, to);
      await h.tap(() => h.props('home.trail.close').onPress());
      assert.equal(h.cat(), to);
    }
    await press('home.catCommands.bowlEat');
    await h.settle(() => new Promise(resolve => setTimeout(resolve, 5)));
    const { activityKey, travel } = h.scene();
    assert.ok(activityKey?.startsWith('bowlEat:') && !travel.blocked, 'The new room accepts Eat straight after the trail');
    assert.ok(Math.hypot(...travel.path[0].map((v, i) => v - landing[i])) < 1e-6, 'The way to the bowl starts where the trail ended');
    meals.push(travel.path);
    await h.close();
  }
  assert.deepEqual(meals[1], meals[0], 'The meal follows the same route as before');
}
console.table(rows);
console.table(trails);
await was.close(); await now.close();
console.log(`Verified the lens leads the covered rooms and stays with the visible one in ${Object.keys(modes).length} modes, ${now.rooms.length} rooms and ${now.furniture} furnishings.`);
