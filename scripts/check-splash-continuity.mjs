/** Check native launch resources and the handoff to playable content. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import ts from 'typescript';
import { createHash } from 'node:crypto';

const brandingSource = JSON.parse(fs.readFileSync('scripts/3d/branding-source.json'));
const requiredSources = [
  'docs/art/startup-cat-native.png', 'assets/3d/cat-preview.png', 'assets/3d/cat-splash.png',
  ...['orange', 'grey', 'white'].flatMap(skin => [`assets/3d/native/cat-${skin}.glb`, `assets/3d/cat-shop-${skin}.png`]),
  ...['icon', 'android-icon-foreground', 'android-icon-monochrome', 'splash-brand', 'splash-launch'].map(name => `assets/images/${name}.png`),
];
for (const file of requiredSources) {
  assert.match(brandingSource[file] ?? '', /^[a-f0-9]{64}$/, `${file} needs provenance. Run npm run assets:cat-stills`);
}
for (const [file, expected] of Object.entries(brandingSource)) {
  assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), expected,
    `${file} is stale. Run npm run assets:cat-stills to regenerate stills from the shipped cat GLBs`);
}

// Hold the system splash before loading the rest of the React tree. Removing
// this early side effect can expose a blank root before branding can paint.
const rootLayout = ts.createSourceFile('app/_layout.tsx', fs.readFileSync('app/_layout.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const firstImport = rootLayout.statements.find(ts.isImportDeclaration);
assert.equal(firstImport.moduleSpecifier.text, '@/lib/init-splash-screen', 'Native auto-hide must be prevented before loading the app');
let prevented = 0, splashOptions;
const initModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/init-splash-screen.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, {
  module: initModule, exports: initModule.exports,
  require: name => {
    assert.equal(name, 'expo-splash-screen');
    return {
      setOptions: options => { splashOptions = options; },
      preventAutoHideAsync: () => { prevented++; return Promise.resolve(); },
    };
  },
});
assert.equal(prevented, 1, 'The native splash must remain visible until its replacement is ready');
assert.equal(splashOptions.fade, false);
assert.equal(splashOptions.duration, 0);

// Optionally verify a built .app, since a correct prebuild config alone does
// not prove that Xcode actually copied the launch PNGs into the product.
if (process.argv[2]) {
  const app = process.argv[2];
  const plist = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path.join(app, 'Info.plist')], { encoding: 'utf8' }));
  assert.equal(plist.UILaunchStoryboardName, undefined);
  assert.equal(plist.UILaunchScreen.UIImageName, 'MewsLaunch');
  assert.equal(plist.UILaunchScreen.UIColorName, 'SplashScreenBackground');
  assert.equal(plist.UILaunchScreen.UIImageRespectsSafeAreaInsets, false);
  for (const [scale, suffix] of [[1, ''], [2, '@2x'], [3, '@3x']]) {
    // Xcode writes Apple-optimized CgBI PNGs that libpng cannot decode. Read
    // their standard IHDR dimensions without depending on a desktop decoder.
    const bundled = fs.readFileSync(path.join(app, `MewsLaunch${suffix}.png`));
    assert.equal(bundled.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    let header = -1;
    for (let offset = 8; offset + 12 <= bundled.length; offset += bundled.readUInt32BE(offset) + 12) {
      if (bundled.toString('ascii', offset + 4, offset + 8) === 'IHDR') { header = offset + 8; break; }
    }
    assert.ok(header >= 0, 'Every bundled launch PNG must contain an image header');
    assert.equal(bundled.readUInt32BE(header), 320 * scale, 'The launch image must be copied into the app bundle at every scale');
    assert.equal(bundled.readUInt32BE(header + 4), 320 * scale);
  }
  console.log('Verified packaged native launch configuration and all three PNG resources.');
}

let texture = null, playing = false, slots = [], cursor = 0, effects = [];
let nextId = 1, readyCalls = 0;
const frames = new Map();
function memo(fn, deps) {
  const index = cursor++;
  const old = slots[index];
  if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
    slots[index] = { value: fn(), deps };
  }
  return slots[index].value;
}
const React = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  useCallback: (fn, deps) => memo(() => fn, deps),
  useState: initial => {
    const index = cursor++;
    slots[index] ??= { value: initial };
    return [slots[index].value, value => { slots[index].value = typeof value === 'function' ? value(slots[index].value) : value; }];
  },
  useEffect: (fn, deps) => {
    const index = cursor++;
    const old = slots[index];
    if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
      old?.cleanup?.();
      slots[index] = { deps };
      effects.push(() => { slots[index].cleanup = fn(); });
    }
  },
};
React.useMemo = memo;
React.useRef = initial => memo(() => ({ current: initial }), []);
const mocks = {
  react: React,
  "@/components/pet/native/NativeCatDisplay": { NativeCatDisplay: "NativeCatDisplay" },
  "@/pet-display/registry/cat-model-registry": { catModelRegistry: ({ getSegment: () => ({ assetKey: "idle", loop: true, model: { duration: 4, rate: 1 } }) }) },
  'react-native': { View: 'View', StyleSheet: { create: value => value, absoluteFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } } },
  'react-native-reanimated': { useDerivedValue: fn => ({ get: fn }) },
  '@shopify/react-native-skia': { Canvas: 'Canvas', Group: 'Group', Image: 'SkiaImage', FilterMode: { Linear: 1 }, MipmapMode: { None: 0 }, useImage: () => texture },
  '@/constants/game': { GameColors: { background: '#FFF5EB' } },
  '@/utils/scale': { moderateScale: value => value },
};
const module = { exports: {} };
const code = ts.transpileModule(fs.readFileSync('components/branding/AnimatedSplashCat.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
}).outputText;
vm.runInNewContext(code, { module, exports: module.exports, React,
  require: id => { assert.ok(id in mocks, id); return mocks[id]; },
  requestAnimationFrame: fn => { const id = nextId++; frames.set(id, fn); return id; },
  cancelAnimationFrame: id => frames.delete(id),
});
const onReady = () => { readyCalls++; playing = true; };
function render() {
  cursor = 0; effects = [];
  const result = module.exports.AnimatedSplashCat({ size: 192, playing, onReady });
  effects.forEach(fn => fn());
  return result;
}
function paint() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn()); }
const pending = render();
assert.equal(pending.type, 'NativeCatDisplay');
assert.equal(pending.props.playing, false, 'The rig holds its first pose beneath the portrait');
assert.equal(readyCalls, 0, 'A missing native drawing must retain the portrait');
pending.props.onReady();
paint();
assert.equal(readyCalls, 0, 'The native surface gets a drawing turn before handoff');
paint();
assert.equal(readyCalls, 1);
assert.equal(render().props.playing, true, 'Playback starts after the portrait handoff');
slots.forEach(slot => slot.cleanup?.());
assert.equal(frames.size, 0);
slots = [];frames.clear();readyCalls = 0;playing = false;
render().props.onReady();paint();
assert.equal(frames.size, 1, 'A drawing callback is pending');
slots.forEach(slot => slot.cleanup?.());paint();
assert.equal(readyCalls, 0, 'Unmount cancels an outgoing native portrait handoff');
console.log('Verified native rig first-frame readiness, delayed playback and interrupted startup cleanup.');

// If the Canvas wins the decode race, the removed fallback must not leave the
// gate waiting forever for that Image's onLoad callback.
slots = []; frames.clear();
React.useRef = initial => memo(() => ({ current: initial }), []);
React.useSyncExternalStore = (_subscribe, get) => get();
const timers = new Map();
let hidden = 0;
let authReady = true, localReady = true, cloudReady = true;
let assetSnapshot = { mayContinue: true, completed: 1, failed: 0, total: 1 };
const gateMocks = {
  ...mocks,
  '@/constants/puzzle-theme': { PuzzleColors: { primary: '#C32468' } },
  'react-native': { ...mocks['react-native'], Image: 'NativeImage' },
  '@/components/branding/AnimatedSplashCat': { AnimatedSplashCat: 'AnimatedSplashCat', SplashBackdrop: 'SplashBackdrop' },
  '@/components/ui/ProgressBar': { ProgressBar: 'ProgressBar' },
  '@/contexts/AuthProvider': { useAuth: () => ({ isAuthReady: authReady }) },
  '@/contexts/GameProvider': { useGame: () => ({ isReady: localReady, cloudRestoreCheckComplete: cloudReady }) },
  '@/contexts/StartupVisualContext': { StartupVisualContext: { Provider: 'StartupVisualProvider' } },
  '@/lib/init-game-asset-prefetch': { subscribeGameAssetLoading: () => () => {}, getGameAssetLoadingSnapshot: () => assetSnapshot },
  'expo-constants': { default: { expoConfig: { name: 'Math Mews' } } },
  'expo-splash-screen': { hideAsync: async () => { hidden++; } },
  'react-i18next': { useTranslation: () => ({ t: value => value }) },
  '@/assets/images/splash-brand.png': 'logo',
  '@/assets/3d/cat-splash.png': 'portrait',
};
const gateModule = { exports: {} };
const gateCode = ts.transpileModule(fs.readFileSync('components/branding/SplashGate.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
}).outputText;
vm.runInNewContext(gateCode, { module: gateModule, exports: gateModule.exports, React,
  require: id => { assert.ok(id in gateMocks, id); return gateMocks[id]; },
  requestAnimationFrame: fn => { const id = nextId++; frames.set(id, fn); return id; },
  cancelAnimationFrame: id => frames.delete(id),
  setTimeout: (fn, delay) => { const id = nextId++; timers.set(id, { fn, delay }); return id; },
  clearTimeout: id => timers.delete(id),
});
function renderGate() {
  cursor = 0; effects = [];
  const result = gateModule.exports.SplashGate({ children: 'gameplay' });
  effects.forEach(fn => fn());
  return result;
}
const flatten = node => !node || typeof node !== 'object' ? [] : [node, ...node.props.children.flat().flatMap(flatten)];
let gateTree = renderGate();
let nodes = flatten(gateTree);
assert.ok(!nodes.some(node => node.props.children.includes('gameplay')), 'Gameplay must not mount during initial loading');
const progressBar = nodes.find(node => node.type === 'ProgressBar');
assert.ok(Math.abs(progressBar.props.progress - .75) < 1e-9, 'Downloaded assets and restored data leave room-rendering progress unfinished');
nodes.find(node => node.type === 'AnimatedSplashCat').props.onReady();
renderGate(); paint();
assert.equal(hidden, 0, 'Native launch must wait for its replacement logo');
nodes.find(node => node.props.source === 'logo').props.onLoad();
gateTree.props.onLayout();
renderGate(); paint();
assert.equal(hidden, 0, 'Native splash must cover the first React drawing turn');
paint();
assert.equal(hidden, 1, 'A ready Canvas can replace a portrait whose onLoad never fired');
for (const [id, timer] of [...timers]) if (timer.delay === 1200) { timers.delete(id); timer.fn(); }
renderGate();
for (const [id, timer] of [...timers]) if (timer.delay === 250) { timers.delete(id); timer.fn(); }
function finishGameHandoff() {
  gateTree = renderGate();
  nodes = flatten(gateTree);
  const provider = nodes.find(node => node.type === 'StartupVisualProvider');
  const game = nodes.find(node => node.props.children.includes(provider));
  assert.ok(game, 'A ready game must mount beneath the loading cover');
  assert.equal(game.props.accessibilityElementsHidden, true);
  assert.equal(game.props.pointerEvents, 'none');
  assert.ok(nodes.some(node => node.props.accessibilityViewIsModal), 'Mounting gameplay alone must not remove the loading screen');
  paint();
  assert.ok(flatten(renderGate()).some(node => node.props.accessibilityViewIsModal), 'A game without native layout must remain covered');
  const release = provider.props.value();
  const releaseRoom = provider.props.value();
  game.props.onLayout();
  renderGate(); paint(); paint();
  assert.ok(flatten(renderGate()).some(node => node.props.accessibilityViewIsModal), 'Undecoded first cat texture must retain the loading cover');
  const visualTimer = [...timers.values()].find(timer => timer.delay === 25_000);
  assert.ok(visualTimer, 'Visual loading has its own stall deadline independent of cloud setup');
  const waitingProgress = flatten(renderGate()).find(node => node.type === 'ProgressBar').props.progress;
  assert.ok(waitingProgress < .95, 'Pending room frames must not fill the progress bar');
  release(); release();
  const partialProgress = flatten(renderGate()).find(node => node.type === 'ProgressBar').props.progress;
  assert.ok(![...timers.values()].includes(visualTimer), 'Finishing one room renews the remaining scenes’ deadline');
  assert.ok(partialProgress > waitingProgress && partialProgress < .95, 'Each painted scene advances actual startup progress');
  paint(); paint();
  assert.ok(flatten(renderGate()).some(node => node.props.accessibilityViewIsModal), 'Another unfinished room must keep gameplay covered');
  releaseRoom();
  renderGate(); paint();
  assert.ok(flatten(renderGate()).some(node => node.props.accessibilityViewIsModal), 'The first gameplay drawing turn must remain covered');
  assert.ok(flatten(renderGate()).find(node => node.type === 'ProgressBar').props.progress <= .95, 'Even the final drawing handoff keeps progress below 100%');
  paint();
  gateTree = renderGate();
  nodes = flatten(gateTree);
  assert.ok(!nodes.some(node => node.props.accessibilityViewIsModal), 'Painted gameplay must replace loading exactly once');
  const readyProvider = nodes.find(node => node.type === 'StartupVisualProvider');
  assert.equal(nodes.find(node => node.props.children.includes(readyProvider)).props.pointerEvents, 'auto');
}
finishGameHandoff();
slots.forEach(slot => slot.cleanup?.());
console.log('Verified loading covers and drawing turns before both startup handoffs.');

// The portrait can win the race while the Canvas or network takes much longer.
// Reveal usable branding early, but never open gameplay without the local save.
slots = []; frames.clear(); timers.clear(); hidden = 0;
authReady = false; localReady = false; cloudReady = false;
assetSnapshot = { mayContinue: false, completed: 0, failed: 0, total: 4 };
nodes = flatten(renderGate());
assert.ok(nodes.some(node => node.props.source === 'portrait'), 'The very first React render must contain the static cat');
assert.equal(nodes.find(node => node.type === 'ProgressBar').props.progress, 0);
nodes.find(node => node.props.source === 'logo').props.onLoad();
renderGate().props.onLayout();
renderGate(); paint();
assert.equal(hidden, 0, 'Layout and title alone must not expose an empty cat window');
nodes.find(node => node.props.source === 'portrait').props.onLoad();
nodes = flatten(renderGate()); paint(); paint();
assert.equal(hidden, 1, 'The static cat must replace the native splash even before Canvas or data readiness');
assert.equal(nodes.find(node => node.type === 'AnimatedSplashCat').props.playing, false);
assert.ok(nodes.some(node => node.props.source === 'portrait'), 'A slow Canvas must retain the exact still cat');

for (const [id, timer] of [...timers]) if (timer.delay === 1200 || timer.delay === 12000) { timers.delete(id); timer.fn(); }
assetSnapshot = { mayContinue: true, completed: 4, failed: 1, total: 4 };
nodes = flatten(renderGate());
assert.ok(![...timers.values()].some(timer => timer.delay === 250), 'Even after the deadline, gameplay must wait for the local save');
localReady = true;
nodes = flatten(renderGate());
assert.ok(Math.abs(nodes.find(node => node.type === 'ProgressBar').props.progress - .475) < 1e-9, 'Failed assets and timed-out remote checks must not claim full progress');
nodes.find(node => node.type === 'AnimatedSplashCat').props.onReady();
nodes = flatten(renderGate()); paint();
assert.equal(hidden, 1, 'Canvas readiness must not hide the native splash twice');
assert.equal(nodes.find(node => node.type === 'AnimatedSplashCat').props.playing, true);
assert.ok(!nodes.some(node => node.props.source === 'portrait'), 'Only a ready Canvas can remove the portrait');
for (const [id, timer] of [...timers]) if (timer.delay === 250) { timers.delete(id); timer.fn(); }
finishGameHandoff();
slots.forEach(slot => slot.cleanup?.());
assert.equal(timers.size, 0, 'Unmount must release loading timers');
assert.equal(frames.size, 0, 'Unmount must release pending drawing callbacks');
console.log('Verified immediate static branding, delayed animation, local-save gating and honest progress after failure or timeout.');

// A reload can unmount startup between its drawing turns. It must not execute
// a stale hide callback over the next startup screen.
slots = []; frames.clear(); timers.clear(); hidden = 0;
nodes = flatten(renderGate());
nodes.find(node => node.props.source === 'logo').props.onLoad();
nodes.find(node => node.props.source === 'portrait').props.onLoad();
renderGate().props.onLayout();
renderGate(); paint();
assert.equal(hidden, 0);
assert.equal(frames.size, 1, 'The native cover handoff must still be pending');
slots.forEach(slot => slot.cleanup?.());
paint();
assert.equal(hidden, 0, 'Reloading must cancel the outgoing screen’s native-hide callback');
assert.equal(frames.size, 0);
assert.equal(timers.size, 0);
console.log('Verified interrupted startup cancels its native-hide callback.');
