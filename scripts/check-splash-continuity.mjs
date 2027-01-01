/** Check native launch resources and the handoff to playable content. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';
import { createHash } from 'node:crypto';

const brandingSource = JSON.parse(fs.readFileSync('scripts/3d/branding-source.json'));
const requiredSources = [
  'docs/art/launcher-cat.png', 'docs/art/launcher-details.svg',
  'components/branding/media/paslepes.webp', 'components/branding/media/paslepes-idle.webp', 'components/branding/media/paslepes-still.webp',
  'docs/art/startup-cat-native.png', 'assets/3d/cat-preview.png', 'assets/3d/cat-splash.png',
  ...['orange', 'grey', 'white'].flatMap(skin => [`assets/3d/native/cat-${skin}.glb`, `assets/3d/cat-shop-${skin}.png`]),
  ...['icon', 'android-icon-foreground', 'android-icon-monochrome', 'splash-brand', 'splash-launch'].map(name => `assets/images/${name}.png`),
];
for (const file of requiredSources) {
  assert.match(brandingSource[file] ?? '', /^[a-f0-9]{64}$/, `${file} needs provenance. Run npm run assets:cat-stills`);
}
for (const [file, expected] of Object.entries(brandingSource)) {
  assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), expected,
    `${file} is stale. Run npm run assets:cat-stills to regenerate launch art and portraits`);
}

// The launcher and the first loading frame share the same background.
const { expo } = JSON.parse(fs.readFileSync('app.json', 'utf8'));
assert.equal(expo.name, 'Zinika');
const adaptive = expo.android.adaptiveIcon;
const splash = expo.plugins.find(entry => entry[0] === 'expo-splash-screen')[1];
assert.equal(adaptive.backgroundColor, splash.backgroundColor);
const launcher = await sharp(expo.icon).raw().toBuffer({ resolveWithObject: true });
assert.deepEqual([launcher.info.width, launcher.info.height, launcher.info.channels], [1024, 1024, 3]);
assert.equal(launcher.data.subarray(0, 3).toString('hex'), adaptive.backgroundColor.slice(1).toLowerCase());
for (const file of [adaptive.foregroundImage, adaptive.monochromeImage]) {
  const { data, info } = await sharp(file).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [1024, 1024]);
  // Keep the entire portrait within the 66 dp safe circle on a 108 dp layer.
  const radius = info.width * 33 / 108;
  let visible = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i] === 0) continue;
    const x = i % info.width + .5 - info.width / 2;
    const y = Math.floor(i / info.width) + .5 - info.height / 2;
    assert.ok(x*x + y*y <= radius*radius, `${file} may clip on round launchers`);
    visible++;
  }
  assert.ok(visible > 100_000, `${file} needs a readable portrait`);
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
  assert.equal(plist.CFBundleDisplayName, expo.name);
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

let slots = [], cursor = 0, effects = [];
let nextId = 1;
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

const clip = 'components/branding/media/paslepes.webp';
const { pages, delay, loop, hasAlpha, width, pageHeight } = await sharp(clip, { animated: true }).metadata();
assert.equal(pages, 144);
assert.equal(loop, 1, 'The introduction must play only once');
assert.ok(Math.abs(delay.reduce((a,b) => a+b, 0) - 4800) <= 1);
assert.ok(hasAlpha);
assert.deepEqual([width, pageHeight], [720,516]);
async function visiblePixels(page) {
  const alpha = await sharp(clip, { page, pages: 1 }).extractChannel(3).raw().toBuffer();
  return alpha.filter(value => value > 0).length;
}
assert.equal(await visiblePixels(0),0,'The intro starts with no characters');
assert.ok(await visiblePixels(2) > 0,'The ears begin to peek over the edge');
assert.ok(await visiblePixels(2) < await visiblePixels(8),'The cat rises into the frame');
for (const name of ['splash-brand','splash-launch']) {
  const alpha = await sharp('assets/images/' + name + '.png').extractChannel('alpha').raw().toBuffer();
  assert.ok(alpha.every(value => value === 0), `${name} must show only the native background`);
}

const idle = 'components/branding/media/paslepes-idle.webp';
const cycle = await sharp(idle, {animated:true}).metadata();
assert.deepEqual([cycle.loop, cycle.hasAlpha, cycle.width, cycle.pageHeight], [0, true, width, pageHeight]);
assert.ok(Math.abs(cycle.delay.reduce((a,b)=>a+b,0)-6000) <= 1);
const pose = (file,page) => sharp(file, {page, pages:1}).flatten({background:'#fbfefd'}).raw().toBuffer();
const first = await pose(idle,0);
const difference = image => image.reduce((sum,value,i)=>sum+Math.abs(value-first[i]),0) / first.length;
assert.ok(difference(await pose(clip,pages-1)) < 1, 'The idle loop must begin on the final group pose');
assert.ok(difference(await pose(idle,cycle.pages-1)) < 2, 'The loop should close with a small movement');
assert.ok(difference(await pose(idle,38)) > 3, 'The group should move while waiting');

const timers = new Map();
let hidden = 0;
const statusBarStyles = [];
let catalogLoaded = true;
let authReady = true, localReady = true, cloudReady = true, fontsLoaded = true;
let assetSnapshot = { finished: true, mayContinue: true, completed: 1, failed: 0, total: 1 };
let reduced = false, signedIn = false, walletReady = false;
const warmed = [];
const mocks = {
  react: { ...React, memo: fn => fn, useSyncExternalStore: (_subscribe, get) => get() },
  'react-native': { View: 'View', Text: 'Text', Image: {resolveAssetSource: () => ({uri:'bundled_idle'})}, StyleSheet: { create: value => value },
    Platform: { OS: 'android' }, StatusBar: { setBarStyle: style => statusBarStyles.push(style) },
    useWindowDimensions: () => ({width:390,height:844}) },
  'react-native-reanimated': { default: {View:'AnimatedView'}, FadeIn:{duration:ms=>ms}, useReducedMotion: () => reduced, useSharedValue: value => ({value}) },
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({left:0,right:0,top:59,bottom:34}) },
  'expo-image': { Image: 'ExpoImage' },
  'expo-font': { useFonts: () => [fontsLoaded, null] },
  'expo-splash-screen': { hideAsync: async () => { hidden++; } },
  'react-i18next': { useTranslation: () => ({ t: value => value }) },
  '@/components/branding/LoadingScreen': { LoadingScreen: 'LoadingScreen' },
  '@/components/puzzle/result-scenes/FramePlayer': { FramePlayer: 'FramePlayer' },
  './media/paslepes-idle.webp': 'idle',
  '@/components/ui/ProgressBar': { ProgressBar: 'ProgressBar' },
  '@/constants/puzzle-theme': { PuzzleColors: { primary: '#C32468' } },
  '@/constants/puzzle-fonts': { PuzzleFontAssets: {} },
  '@/constants/puzzles': { PUZZLE_DIFFICULTIES: ['easy','medium','hard'],
    getPuzzlesByDifficulty: (locale, level) => warmed.push([locale,level]) },
  '@/contexts/AuthProvider': { useAuth: () => ({ isAuthReady: authReady, userId: signedIn ? "player" : null }) },
  '@/contexts/LocaleProvider': { useLocale: () => ({locale:'lv', isReady:true}) },
  '@/contexts/GameProvider': { useGame: () => ({ isReady: localReady, cloudRestoreCheckComplete: cloudReady, hasCompletedOnboarding: signedIn, isWalletReady: walletReady }) },
  '@/contexts/StartupVisualContext': { StartupVisualContext: { Provider: 'StartupVisualProvider' } },
  '@/lib/app-diagnostics': {reportAppError: (_, error) => { throw error; }},
  '@/lib/init-game-asset-prefetch': { subscribeGameAssetLoading: () => () => {}, getGameAssetLoadingSnapshot: () => assetSnapshot },
  './media/paslepes.webp': 'animation',
  './media/paslepes-still.webp': 'poster',
};
function load(name) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('components/branding/' + name + '.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, React,
    require: id => { assert.ok(id in mocks, id); return mocks[id]; },
    requestAnimationFrame: fn => { const id = nextId++; frames.set(id, fn); return id; },
    cancelAnimationFrame: id => frames.delete(id),
    setTimeout: (fn, delay) => { const id = nextId++; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id),
  });
  return module.exports[name];
}
const flatten = node => !node || typeof node !== 'object' ? [] : [node, ...node.props.children.flat().flatMap(flatten)];
const find = (tree, type) => flatten(tree).find(node => node.type === type);
const LoadingScreen = load('LoadingScreen');
const SplashGate = load('SplashGate');
function reset() {
  slots.forEach(slot => slot.cleanup?.());
  slots = []; hidden = 0; warmed.length = 0; statusBarStyles.length = 0;
  assert.equal(timers.size, 0, 'Unmount releases every deadline');
  assert.equal(frames.size, 0, 'Unmount releases every drawing callback');
}
function paint() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn()); }
function render() {
  cursor = 0; effects = [];
  const result = SplashGate({children: 'gameplay',catalogLoaded});
  effects.forEach(fn => fn());
  return result;
}
const screen = () => find(render(), 'LoadingScreen')?.props;
const provider = () => find(render(), 'StartupVisualProvider')?.props;
const game = () => flatten(render()).find(node => node.props.pointerEvents)?.props;
const timeout = ms => [...timers.values()].find(timer => timer.delay === ms);
function start() {
  const root = render();
  assert.ok(!find(root, 'StartupVisualProvider'));
  root.props.onLayout();
  render(); paint();
  assert.equal(hidden, 0);
  screen().onReady();
  render(); paint();
  assert.equal(hidden, 0, 'Keep the system cover for one drawing turn');
  assert.deepEqual(statusBarStyles, mocks['react-native'].Platform.OS === 'android' ? ['dark-content'] : [],
    'Only Android needs dark status icons set before the mint handoff');
  paint(); render();
  assert.equal(hidden, 1);
}

for (const mode of ['normal', 'reduced', 'intro-failure', 'loop-failure', 'poster-failure']) {
  reduced = mode === 'reduced' || mode === 'poster-failure';
  const props = {percent:12,phase:'room',fontsLoaded:true, visible:false, onReady() {}};
  cursor=0;
  const view = LoadingScreen(props);
  assert.equal(find(view,'Text'), undefined, 'The launch frame contains no wordmark');
  assert.equal(view.props.style.backgroundColor,'#EDFAF5');
  assert.equal(view.props.onLayout, props.onReady, 'The mint background can release the OS cover before the bar exists');
  assert.equal(find(view, 'ProgressBar'), undefined, 'No bar on the first React frame');
  assert.equal(view.props.accessibilityViewIsModal, true);
  const intro = flatten(view).find(n => typeof n.type === 'function');
  const parentSlots = cursor;
  props.visible = true;
  props.percent = 81;
  cursor = 0;
  assert.equal(find(LoadingScreen(props), 'ProgressBar'), undefined, 'Loading progress stays hidden while the first frame decodes');
  function art(visible = false) {
    cursor=parentSlots; effects=[];
    const tree = intro.type({...intro.props, visible});
    effects.forEach(run => run());
    return tree;
  }
  assert.equal(find(art(),mocks['react-native'].Image), undefined);
  assert.equal(find(art(),'ExpoImage'), undefined, 'No portrait before the system cover closes');
  if (reduced) {
    assert.equal(find(art(true),'FramePlayer'), undefined);
    assert.equal(find(art(true),'ExpoImage').props.source, 'poster');
    assert.equal(find(art(true),'ExpoImage').props.autoplay, false);
  } else {
    assert.equal(find(art(),'FramePlayer').props.playing,false,'Nothing plays behind the system cover');
    const introPlayer = find(art(true),'FramePlayer').props;
    assert.equal(introPlayer.source,'animation');
    assert.equal(introPlayer.playing,true);
    assert.equal(introPlayer.times.length,pages+1);
    assert.equal(introPlayer.times.at(-1),4800);
    if (mode === 'intro-failure') {
      introPlayer.onError();
    } else {
      introPlayer.onFirstFrame();
      cursor = 0;
      assert.equal(find(LoadingScreen(props),'Text').props.accessibilityLabel,expo.name);
      assert.equal(find(art(true),'ExpoImage'),undefined);
      introPlayer.onEnd();
    }
    const breathing = find(art(true),'FramePlayer').props;
    assert.equal(breathing.source,'idle');
    assert.equal(breathing.playing,true);
    assert.equal(breathing.times.length, cycle.pages + 1);
    assert.equal(breathing.times.at(-1),6000);
    assert.equal(find(art(true),'ExpoImage'),undefined,'The loop must stay on the original canvas');
    breathing.onFirstFrame();
    breathing.onEnd();
    const replay = find(art(true),'FramePlayer').props;
    assert.equal(replay.source,'idle');
    assert.equal(replay.replayKey,breathing.replayKey + 1,'Restart only the decoder after each breathing cycle');
    if (mode === 'loop-failure') {
      replay.onError();
      assert.equal(find(art(true),'FramePlayer'),undefined);
    }
  }
  if (reduced || mode === 'loop-failure') {
    const poster = find(art(true),'ExpoImage').props;
    assert.equal(poster.source,'poster');
    assert.equal(poster.autoplay,false);
    if (mode === 'poster-failure') poster.onError();
    else poster.onDisplay();
  }
  cursor = 0;
  const started = LoadingScreen(props);
  const wordmark = find(started,'Text');
  assert.equal(wordmark.props.accessibilityLabel,expo.name);
  const textContent = node => typeof node === 'string' ? node : node.props.children.map(textContent).join('');
  assert.equal(textContent(wordmark),expo.name,'The two colours must form one word');
  const bar = find(started, 'ProgressBar');
  assert.equal(bar.props.progress, .81, 'The bar starts at the latest actual progress');
  assert.equal(bar.props.height, 8);
  assert.ok(bar.props.accessibilityLabel.includes('loading.room'));
  assert.ok(!flatten(started).some(node => node.props.children.includes('loading.room') || node.props.children.includes('%')),
    'The status and percentage are available to screen readers only');
  reset();
}
console.log('Verified background-only launch, progress on first artwork, seamless wait loop, decoder fallbacks and reduced motion.');

start();
assert.equal(screen().phase, 'puzzles');
assert.equal(game().pointerEvents, 'none');
assert.equal(game().collapsable,false,'The native game surface needs a stable parent while loading');
assert.equal(game().accessibilityElementsHidden, true);
const release = provider().value();
const releaseRoom = provider().value();
for (let i=0;i<3;i++) { paint(); render(); }
assert.deepEqual(warmed,[['lv','easy'],['lv','medium'],['lv','hard']]);
assert.equal(screen().percent, 75);
assert.equal(screen().phase, 'room');
assert.equal(hidden, 1);
assert.ok(screen(), 'Navigator must lay out before reveal');
game().onLayout();
const waiting = screen().percent;
const visualTimer = timeout(25000);
assert.ok(visualTimer);
release(); release();
const partial = screen().percent;
assert.ok(partial > waiting && partial < 95, 'Each painted room advances progress exactly once');
assert.notEqual(timeout(25000),visualTimer,'Finishing a room renews the remaining scenes’ deadline');
const late = provider().value();
assert.equal(screen().percent, partial, 'Discovering a late portrait cannot move the bar backwards');
releaseRoom();
render(); paint(); paint();
assert.ok(screen(), 'Do not expose an unpainted last portrait');
late();
render(); paint();
assert.equal(screen().percent, 95, 'Leave credit for the final paint');
paint();
assert.equal(screen().percent, 100, 'Only painted content earns 100%');
assert.equal(screen().phase,'ready');
paint();
assert.equal(screen(), undefined);
assert.equal(game().pointerEvents, 'auto');
assert.equal(game().collapsable,false,'Revealing the game must not reparent Android texture views');
assert.equal(game().accessibilityElementsHidden, false);
reset();

mocks['react-native'].Platform.OS = 'ios';
catalogLoaded = null;
authReady = false; localReady = false; cloudReady = false; fontsLoaded = false;
assetSnapshot = { finished:false, mayContinue:false, completed:0, failed:0, total:4 };
assert.equal(screen().percent, 0);
start();
timeout(12000).fn();
assetSnapshot = { finished:true, mayContinue:true, completed:4, failed:1, total:4 };
assert.equal(screen().percent, 30, 'Only the three downloaded assets earn credit');
assert.equal(provider(), undefined,'Deadlines never bypass the local save');
localReady = true;
render();
const cleanup = provider().value();
game().onLayout();
render(); paint(); render(); paint(); render(); paint();
assert.ok(screen(),'Cloud timeout must not bypass visual readiness');
timeout(25000).fn();
render(); paint(); paint();
assert.ok(screen().percent < 100,'A stalled scene and failed downloads must not report success');
paint();
assert.equal(screen(), undefined);
cleanup();
reset();

catalogLoaded = true;
localReady = true; authReady = true; cloudReady = true; fontsLoaded = true;
assetSnapshot = {finished:true, mayContinue:true, completed:1,failed:0,total:1};
start();
game().onLayout();
for(let i=0;i<3;i++) { paint(); render(); }
paint(); paint();
assert.equal(screen().percent,100,'Onboarding can finish with no 3D scenes registered');
paint();
assert.equal(screen(),undefined);
reset();

catalogLoaded = null;
start();
game().onLayout();
for(let i=0;i<6;i++) { paint(); render(); }
assert.ok(screen().percent < 100,'Wait for the first catalog sync even when assets and the navigator are ready');
catalogLoaded = false;
render(); paint(); paint();
assert.ok(screen().percent < 100,'A failed first sync may use fallback prices without claiming full progress');
paint();
assert.equal(screen(), undefined);
reset();

catalogLoaded = true;
signedIn = true;
start();
game().onLayout();
for(let i=0;i<6;i++) { paint(); render(); }
assert.ok(screen().percent < 100,'A returning player waits for the account balance while the room prepares');
walletReady = true;
render(); paint(); paint();
assert.equal(screen().percent,100);
reset();

render().props.onLayout();
screen().onReady();
render(); paint();
assert.equal(frames.size, 1);
reset(); paint();
assert.equal(hidden, 0, 'Interrupted startup cancels the old native hide');
console.log('Verified puzzle warming, no minimum wait, layout and scene gating, bounded failures and interrupted startup.');
