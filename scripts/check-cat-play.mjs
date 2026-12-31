/** Exercise the actual Home handlers and display engine without spending saved coins. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = process.cwd(), cache = new Map();
let states = [], stateIndex = 0, game, display, clockOffset = 0, captureEffects = false, effects = [];
const timers = new Map(); let timerId = 0;
const routes = []; let focusCleanups = [];
const prefetched = [], idleTasks = new Map();
class TestDate extends Date { static now() { return Date.now() + clockOffset; } }
const react = {
  memo: component => component,
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  useState: initial => {
    const i = stateIndex++;
    if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
    return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }];
  },
  useRef: current => {
    const i = stateIndex++;
    if (!(i in states)) states[i] = { current };
    return states[i];
  }, useMemo: fn => fn(), useCallback: fn => fn, useLayoutEffect: fn => fn(), useEffect: fn => { if (captureEffects) effects.push(fn); },
};
const mocks = {
  react,
  'react-native-worklets-core': { useSharedValue: initial => react.useState(() => ({ value: initial }))[0] },
  '@/components/home/ApartmentViewport': { ApartmentViewport: 'ApartmentViewport', createApartmentViewport: () => ({ decorationRoom: id => id }) },
  '@expo/vector-icons/Ionicons': 'Ionicons', '@/lib/graphics-mode': { useGraphicsMode: () => '3d' },
  '@/hooks/use-world-clock-now': { useWorldClockNow: () => TestDate.now() },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', Platform: { OS: 'web' }, StyleSheet: { create: s => s } },
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  'expo-haptics': {}, 'expo-router': {
    useRouter: () => ({ push: route => routes.push(route), prefetch: route => prefetched.push(route) }),
    useFocusEffect: fn => { focusCleanups.push(fn()); },
  },
  '@/contexts/GameProvider': { useGame: () => game },
  '@/contexts/IAPProvider': { useIAP: () => ({ pendingCoinCelebration: 0, clearCoinCelebration() {} }) },
  '@/hooks/use-animation-activity': { useAnimationActivity: () => ({ active: true, reduceMotion: false }) },
  '@/contexts/LocaleProvider': { useLocale: () => ({ locale: 'en' }) },
  '@/hooks/use-screen-insets': { useScreenInsets: () => ({}) },
  '@/hooks/use-room-transition': { useRoomTransition: (_, visit) => ({ transition: null, visit, ready() {} }) },
  '@/utils/scale': { moderateScale: n => n },
  '@/pet-display/hooks/use-pet-display': { usePetDisplay: () => display },
  '@/pet-display/hooks/use-pet-base-mood': { usePetBaseMood: () => ({ mood: display.baseMood, onFallAsleepComplete: () => {}, onLieDownComplete: () => {} }) },
  '@/constants/puzzles': { computePetWisdom: () => 0, hasIncompletePuzzles: (_, solved) => !solved.complete },
};
for (const [file, name] of [
  ['components/home/HomePuzzleHint', 'HomePuzzleHint'],
  ['components/ui/AppIcon', 'AppIcon'], ['components/ui/IconText', 'IconText'],
  ['components/economy/GameHeaderStats', 'GameHeaderStats'], ['components/home/HeaderChip', 'HeaderChip'],
  ['components/pet/PetStage', 'PetStage'], ['components/pet/CatTrailTrace', 'Trace'],
  ['components/pet/RoomControlsTransition', 'RoomControlsTransition'],
  ['components/pet/RoomActionMenu', 'RoomActionMenu'],
  ['components/pet/WorldClockControl', 'WorldClockControl'],
]) mocks[`@/${file}`] = { [name]: name };

function load(file) {
  const absolute = path.resolve(root, file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const module = { exports: {} }; cache.set(absolute, module);
  if (absolute.endsWith('.json')) { module.exports = JSON.parse(fs.readFileSync(absolute, 'utf8')); return module.exports; }
  const code = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    module, exports: module.exports, Date: TestDate, Math, Map, Set,
    requestIdleCallback: fn => { idleTasks.set(1, fn); return 1; },
    cancelIdleCallback: id => idleTasks.delete(id),
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, at: TestDate.now() + ms }); return id; }, clearTimeout: id => timers.delete(id),
    require: id => {
      if (id in mocks) return mocks[id];
      const resolved = id.startsWith('@/') ? path.join(root, id.slice(2)) : path.resolve(path.dirname(absolute), id);
      if (/\.(png|webp|mp4)$/.test(resolved)) { assert.ok(fs.existsSync(resolved), resolved); return resolved; }
      assert.ok(id.startsWith('@/') || id.startsWith('.'), `Unexpected dependency ${id}`);
      return load(fs.existsSync(resolved) ? resolved : fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx');
    },
  }, { filename: absolute });
  return module.exports;
}
function nodes(node) {
  if (typeof node?.type === 'function') return nodes(node.type(node.props));
  if (node?.type === 'RoomControlsTransition' && !node.props.visible) return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return node?.props ? [node, ...nodes(node.props.children)] : [];
}
const { CAT_PLAY_ACTIVITIES: activities } = load('constants/cat-play.ts');
const Home = load('app/index.tsx').default;
function home({ coins = 100, happiness = 100, asleep = false, busy = false } = {}) {
  states = []; stateIndex = 0;
  focusCleanups = [];
  routes.length = 0;
  const now = Date.now(), commands = [], debits = [];
  let interactions=0;
  const decorationRequests = [];
  game = {
    isReady: true, hasCompletedOnboarding: true, cancelPlacementDraft() {},
    pet: { name: 'Test cat', type: 'cat', catSkinId: 'orange', isAsleep: asleep, lastCareAt: now, lastInteractionAt: now,
      stats: { hunger: 100, happiness, cleanliness: 100, level: 1 }, placedToys: [], placedDecorations: [] },
    wallet: { coins }, progress: { bedsUnlocked: [], toysUnlocked: [], decorationsUnlocked: [], puzzlesSolved: {}, puzzleStreak: 0, streak: 0, lives: 5 },
    setPet: update => { game.pet = update(game.pet); },
    setWallet: update => { game.wallet = update(game.wallet); debits.push(game.wallet.coins); },
    recordInteraction: () => { interactions++; },
    requestRoomDecoration: target => { decorationRequests.push(target); },
  };
  display = { playback: { kind: 'segment', mood: 'idle' }, baseMood: 'idle', isCareBlocked: busy, isCareAnimationPlaying: busy, send: command => commands.push(command) };
  const tree = nodes(Home());
  assert.equal(tree.some(node => node.type === 'ActivitiesMenuButton'), false, 'The footer activity control is removed');
  assert.equal(tree.some(node => node.props.accessibilityLabel === 'home.a11yFeed'), false, 'The footer feed control is removed');
  return { interactions: () => interactions, decorationRequests,
    navigate: label => tree.find(node => node.props.accessibilityLabel === label).props.onPress(),
    decorationMenu: tree.find(node => node.type === 'RoomActionMenu').props,
    menu: { disabled: busy, onSelect: tree.find(node => node.type === 'PetStage' && node.props.roomVisible).props.onPlay }, commands, debits,
    stage: tree.find(node => node.type === 'PetStage' && node.props.roomVisible).props,
    store: tree.find(node => node.type === 'PetStage' && node.props.roomVisible).props.onOpenStore,
    feed: tree.find(node => node.type === 'PetStage' && node.props.roomVisible).props.onFeed };
}

{
  const test = home();
  const invite = test.stage.puzzleInvite;
  assert.equal(invite.clock.value.remaining, 45);
  invite.clock.value.last = 'mia';
  assert.equal(routes.length, 0);
  invite.play();
  invite.play();
  assert.equal(routes.length, 1, 'A double tap opens a single puzzle');
  const { pathname, params } = routes[0];
  assert.equal(pathname, '/play');
  const { resolvePathSession, PUZZLE_PATHS } = load('constants/puzzle-path.ts');
  const session = resolvePathSession(params.difficulty, params.lesson, params.level, undefined, game.progress);
  assert.equal(session.level, PUZZLE_PATHS[0].levels[0], 'The play screen accepts the first puzzle without a picker');
  assert.equal(params.replay, undefined);
  assert.equal(invite.clock.value.remaining, 240);
  assert.equal(test.interactions(), 0);
  game.lastPuzzleAnswer = { attemptId: 'invited', correct: false };
  stateIndex = 0;
  const returned = nodes(Home()).find(node => node.props.puzzleInvite).props.puzzleInvite;
  assert.equal(invite.clock.value.reply.kind, 'retry');
  assert.equal(invite.clock.value.last, 'mia');
  returned.play();
  stateIndex = 0;
  nodes(Home());
  assert.equal(invite.clock.value.reply, undefined, 'Backing out without an answer should be quiet');
  game.lastPuzzleAnswer = undefined;
  game.progress.puzzlesSolved.complete = true;
  stateIndex = 0;
  assert.ok(!nodes(Home()).some(node => node.props.puzzleInvite));
}
{
  const test = home(); let returns = 0;
  const report = test.stage.onRoomActivityChange;
  const returnHome = () => returns++;
  report(true, returnHome); test.store();
  assert.equal(returns, 0, 'The shop does not wait for an active cat to walk home');
  assert.deepEqual(routes, ['/store'], 'An active cat does not delay navigation');
  assert.equal(test.interactions(),0,'Opening the shop does not dispatch a full game-state update ahead of navigation');
  report(true, returnHome); report(false, returnHome);
  assert.equal(routes.length, 1, 'Later activity completion cannot open the shop again');
  const immediate = home(); immediate.store(); assert.deepEqual(routes, ['/store']);
}
console.log('Verified immediate shop navigation while the cat is active and no delayed duplicate navigation.');
{
  const test = home();
  assert.equal(test.decorationMenu.label, 'home.decorateRoom');
  assert.deepEqual(Array.from(test.decorationMenu.actions, action => action.label), ['home.decorateRoom', 'home.shop']);
  test.decorationMenu.actions[0].onPress();
  assert.equal(test.decorationRequests.length, 1, 'Decorate uses the existing safe room-editor handoff');
  assert.equal(routes.length, 0, 'Decorate stays in the current room');
  test.decorationMenu.actions[1].onPress();
  assert.deepEqual(routes, ['/store'], 'Shop opens the store directly');
  assert.equal(test.interactions(), 0, 'The menu does not dispatch a game-state update before shop navigation');
}
console.log('Verified the Decorate dropdown, safe decoration entry and immediate Shop navigation.');
for (const [label, route] of [['home.a11ySolve', '/puzzles'], ['home.a11ySettings', '/settings']]) {
  const test = home(); test.navigate(label);
  assert.deepEqual(routes, [route], 'Home navigation dispatches directly');
  assert.equal(test.interactions(), 0, 'Navigation does not rerender the game and retained rooms or persist a save');
}
{
  const test = home();
  const hard = load('constants/puzzle-path.ts').PUZZLE_PATHS.find(lesson => lesson.difficulty === 'hard');
  game.progress.attemptedPuzzleIds = hard.levels[0].puzzleIds;
  test.navigate('home.a11ySolve');
  assert.equal(routes[0].pathname, '/puzzles');
  assert.equal(routes[0].params.difficulty, 'hard', 'Reopening puzzles keeps the last played difficulty');
}
{
  const test = home(); test.stage.onOpenMathStats();
  assert.deepEqual(routes, ['/stats']);
  assert.equal(test.interactions(), 0, 'Stats navigation also avoids a game-state write');
}
{
  home();
  assert.equal(prefetched.length,0,'Route preparation does not run during the initial home render');
  assert.equal(idleTasks.size,1,'Main destinations are prepared in idle time');
  idleTasks.get(1)();assert.deepEqual(prefetched,['/store'],'Only the shop is preloaded: a preloaded puzzle route drops the topic on dismissTo');
  focusCleanups[0]();assert.equal(idleTasks.size,0,'Leaving home cancels pending preparation');
  home();idleTasks.get(1)();
  assert.deepEqual(prefetched,['/store','/store'],'Returning home prepares the shop without creating a stale topic route');
}
console.log('Verified idle puzzle/shop preloading on each home focus, cancellation and navigation without a synchronous game-state update.');

for (const asleep of [false, true]) {
  const test = home({ happiness:40, asleep });
  test.stage.onPetPress();
  const happiness = game.pet.stats.happiness;
  test.stage.onPetPress();
  assert.equal(test.commands.length, 1, 'A rapid second touch cannot replay the petting action before render');
  assert.equal(test.commands[0].type, 'petTap');
  assert.equal(test.commands[0].wasAsleep, asleep);
  assert.ok(happiness > 40);
  assert.equal(game.pet.stats.happiness, happiness, 'One petting reaction earns one boost');
}

for (const activity of activities) {
  for (const happiness of [40, 100]) for (const coins of [0, 100]) {
    const test = home({ happiness, coins });
    assert.equal(test.menu.disabled, false, 'Full happiness must leave Play available');
    test.menu.onSelect(activity);
    assert.equal(game.wallet.coins, coins, 'All play must leave coins unchanged');
    assert.ok(Math.abs(game.pet.stats.happiness - Math.min(100, happiness + activity.happinessBoost)) < .001, "Tiny elapsed care decay preserves the play boost");
    assert.equal(test.commands.at(-1).mood, activity.mood);
    const commandCount = test.commands.length;
    test.menu.onSelect(activity);
    assert.equal(test.commands.length, commandCount, 'Reject duplicate actions before render');
    assert.equal(test.debits.length, 0, 'Playing and duplicate actions must never charge coins');
  }
  {
    const test = home({ busy: true }); test.menu.onSelect(activity);
    assert.equal(test.debits.length, 0, 'Reject overlapping play without changing coins');
    assert.equal(test.commands.length, 0);
  }
  const asleep = home({ asleep: true, coins: 0 }); asleep.menu.onSelect(activity);
  assert.equal(asleep.commands.at(-1).wasAsleep, true, 'Playing must wake a sleeping cat');
  assert.equal(game.wallet.coins, 0, 'Waking to play must also be free');
}

const { usePetDisplayEngine: renderDisplayEngine } = load('pet-display/engine/use-pet-display-engine.ts');
const { getPetMediaRegistry } = load('pet-display/registry/media-registry.ts');
function engine(pet) { stateIndex = 0; effects = []; captureEffects = true; const result = renderDisplayEngine(pet); captureEffects = false; effects.forEach(fn => fn()); return result; }
for (const skin of ['orange', 'grey', 'white']) for (const activity of activities) for (const baseMood of ['idle', 'resting', 'sleeping']) {
  states = []; timers.clear(); display.baseMood = baseMood;
  const pet = { ...game.pet, catSkinId: skin }, registry = getPetMediaRegistry('cat');
  let current = engine(pet);
  current.send({ type: 'beginCareAction' });
  current.send({ type: 'playAction', wasAsleep: baseMood === 'sleeping', mood: activity.mood });
  current = engine(pet);
  if (baseMood !== 'idle') {
    assert.equal(current.playback.scenario.id, baseMood === 'sleeping' ? 'wakeUp' : 'standUp');
    current.send({ type: 'animationComplete', completedMood: baseMood }); current = engine(pet);
  }
  assert.equal(current.isCareAnimationPlaying, true);
  if (activity.id === 'box') assert.deepEqual(Array.from(current.playback.steps, step => step.assetKey), ['box1', 'box2', 'box3']);
  else {
    assert.equal(current.playback.mood, activity.mood);
    assert.equal(current.playback.segment.loop, false);
    assert.equal(registry.mediaKind, "model");
    assert.ok(current.playback.segment.model.duration > 0);
    assert.equal(current.playback.segment.model.rate, 1);
    assert.ok(registry.oneShotStates.includes(activity.mood));
  }
  current.send({ type: 'animationComplete', completedMood: activity.mood }); current = engine(pet);
  assert.equal(current.isCareAnimationPlaying, false, 'Play must release busy state');
  assert.equal(current.isCareBlocked, true, 'Completed play retains the existing cooldown');
  assert.equal(current.playback.kind, 'segment');
  clockOffset = 4_101; for (const [id, timer] of timers) if (timer.at <= TestDate.now()) { timers.delete(id); timer.fn(); } current = engine(pet);
  assert.equal(current.isCareBlocked, false, 'Busy state must clear after the cooldown');
  clockOffset = 0;
}
console.log('Verified free play with zero coins and full happiness, unchanged wallets, capped boosts, duplicate protection, wake/stand/play/recovery and all three coats.');

// Preload every native scene and retain its icon controls while browsing.
home();
const { switchHomeRoom, getCatHomeRoomId, sendCatToRoom } = load('utils/home-rooms.ts');
game.visitHomeRoom = destination => { game.pet = switchHomeRoom(game.pet, destination); };
game.sendCatToRoom = (destination, follow) => { game.pet = sendCatToRoom(game.pet, destination, follow); };
function renderHome() { stateIndex = 0; return nodes(Home()); }
const visibleStage = tree => tree.find(node => node.type === 'PetStage' && node.props.roomVisible);
let house = renderHome();
// The lens can stop over the dining area at wide zoom without updating the
// last snapped room. The shop must use the visible area and leave the cat.
const viewport = house.find(node => node.type === 'ApartmentViewport').props.store;
const originalRoom = viewport.decorationRoom;
const puzzleClock = visibleStage(house).props.puzzleInvite.clock;
viewport.decorationRoom = () => 'diningRoom';
visibleStage(house).props.onOpenStore();
assert.equal(game.pet.homeRoomId, 'diningRoom');
assert.equal(getCatHomeRoomId(game.pet), 'livingRoom');
viewport.decorationRoom = originalRoom;
game.visitHomeRoom('livingRoom');
house = renderHome();
assert.equal(house.filter(node => node.type === 'PetStage').length, 7, 'All rooms mount before the first navigation');
assert.deepEqual(house.filter(node => node.type === 'PetStage').map(node => node.props.homeRoomId ?? 'livingRoom'),
  ['bedroom', 'livingRoom', 'kitchen', 'bathroom', 'kidsRoom', 'office', 'diningRoom']);
for (const destination of ['kitchen', 'bathroom', 'kidsRoom', 'office', 'diningRoom', 'kitchen', 'livingRoom', 'bedroom', 'livingRoom']) {
  visibleStage(house).props.onVisitHomeRoom(destination);
  house = renderHome();
  const stages = house.filter(node => node.type === 'PetStage');
  assert.equal(stages.filter(node => node.props.puzzleInvite).length, 1);
  assert.equal(visibleStage(house).props.puzzleInvite.clock, puzzleClock);
  assert.equal(visibleStage(house).props.homeRoomId, destination);
  assert.equal(getCatHomeRoomId(game.pet), 'livingRoom', 'Browsing rooms does not carry the cat');
  assert.equal(new Set(stages.map(node => node.props.homeRoomId)).size, stages.length, 'Each room has only one native scene host');
  assert.equal(stages.length, 7, 'First visits reuse the seven preloaded scene hosts');
}
assert.equal(house.filter(node => node.type === 'PetStage').length, 7, 'Returning to a room keeps the other visited scenes mounted');
assert.equal(house.filter(node => node.type === 'HeaderChip').length, 1, 'Room browsing retains one settings control');
assert.equal(house.filter(node => node.type === 'RoomActionMenu').length, 1, 'One shared Decorate dropdown stays outside the retained room scenes');
assert.equal(house.filter(node => node.type === 'WorldClockControl').length, 1, 'One shared clock/weather toolbar stays mounted while browsing');
assert.ok(visibleStage(house).props.roomToolbar, 'The visible room uses the shared decoration-mode controls');
visibleStage(house).props.roomToolbar.onDecoratingChange('livingRoom', true);
house = renderHome();
assert.equal(visibleStage(house).props.roomToolbar.decorating, true);
assert.equal(house.filter(node => node.props.accessibilityLabel === 'home.finishDecorating').length, 1, 'Decorating has one clear finish action');
assert.equal(house.filter(node => node.type === 'RoomActionMenu').length, 1, 'The header dropdown remains available while editing');
const editingMenu = house.find(node => node.type === 'RoomActionMenu').props;
assert.match(editingMenu.label, /^home.chooseRoom/);
assert.equal(editingMenu.actions.length, 7);
assert.equal(editingMenu.actions.find(action => action.selected).id, 'livingRoom');
assert.equal(house.filter(node => node.type === 'WorldClockControl').length, 0);
const { createRoomPlacementDraft } = load('utils/room-edit.ts');
const tree = {kind: 'decoration', id: 'winterTree'};
game.placementDraft = {roomId:'livingRoom', draft:createRoomPlacementDraft(tree,game.pet)};
house = renderHome();
assert.ok(!house.some(node => node.props.accessibilityLabel === 'home.finishDecorating'), 'Finish cannot silently discard a new purchase');
const requests = [];
const originalRequest = game.requestRoomDecoration;
game.requestRoomDecoration = (target, id) => {
  requests.push({target, id});
  game.visitHomeRoom(id);
  game.placementDraft = {roomId:id, draft:createRoomPlacementDraft(target,game.pet)};
};
renderHome().find(node => node.type === 'RoomActionMenu').props.actions.find(a => a.id === 'diningRoom').onPress();
house = renderHome();
assert.deepEqual(requests,[{target:tree,id:'diningRoom'}]);
assert.equal(visibleStage(house).props.homeRoomId,'diningRoom');
assert.equal(visibleStage(house).props.roomToolbar.decorating,true);
visibleStage(house).props.onSendCatToRoom('kitchen');
assert.equal(game.pet.homeRoomId,'diningRoom','Cat movement cannot redirect a pending placement');
assert.equal(getCatHomeRoomId(game.pet),'kitchen');
house.find(node => node.type === 'RoomActionMenu').props.actions.find(a => a.id === 'livingRoom').onPress();
game.requestRoomDecoration = originalRequest;
game.placementDraft = null;
game.sendCatToRoom('livingRoom',false);
house = renderHome();
assert.equal(editingMenu.blocked, false, 'Decorating does not disable the dropdown');

const storeVisitsBefore = routes.length;
house.find(node => node.props.accessibilityLabel === 'home.a11yStore').props.onPress();
assert.equal(routes.length, storeVisitsBefore + 1);
assert.equal(routes.at(-1), '/store', 'The decoration toolbar opens Shop');
house = renderHome();
assert.equal(visibleStage(house).props.roomToolbar.decorating, false, 'Opening Shop exits decoration mode before browsing');
assert.equal(house.some(node => node.props.accessibilityLabel === 'home.a11ySolve'), true, 'The normal home action returns after editing ends');
visibleStage(house).props.roomToolbar.onDecoratingChange('livingRoom', true);
house = renderHome();
house.find(node => node.props.accessibilityLabel === 'home.finishDecorating').props.onPress();
house = renderHome();
assert.equal(visibleStage(house).props.roomToolbar.decorating, false, 'Done ends editing in the controlled room');
visibleStage(house).props.onSendCatToRoom('bedroom'); house = renderHome();
assert.equal(visibleStage(house).props.homeRoomId, 'bedroom');
assert.equal(getCatHomeRoomId(game.pet), 'bedroom');
assert.equal(visibleStage(house).props.roomEntry.direction, -1);
visibleStage(house).props.onSendCatToRoom('livingRoom'); house = renderHome();
assert.equal(visibleStage(house).props.roomEntry.direction, 1);
console.log('Verified retained scene hosts, preloading of all seven rooms, stable header controls, independent browsing and explicit travel with opposite-side entries.');

const stageIn = (tree, id) => tree.find(node => node.type === 'PetStage' && node.props.homeRoomId === id).props;
visibleStage(house).props.onVisitHomeRoom('bathroom'); house = renderHome();
visibleStage(house).props.onRequestRoomCommand('bathroom', 'bathWash', 'selected-bath', 123);
house = renderHome();
assert.equal(getCatHomeRoomId(game.pet), 'livingRoom', 'An object request waits for departure before changing the cat location');
assert.equal(stageIn(house, 'bathroom').roomCommand, undefined, 'An empty room cannot perform the action before arrival');
assert.equal(stageIn(house, 'livingRoom').roomCommand.kind, 'roomTravel');
assert.equal(stageIn(house, 'livingRoom').roomCommand.instanceId, 'bathroom');
assert.equal(stageIn(house, 'livingRoom').onRoomCommandAccepted, undefined, 'Departure keeps the selected action queued');
const oldCommand = stageIn(house, 'livingRoom').roomCommand.id;
visibleStage(house).props.onRequestRoomCommand('bathroom', 'toiletUse', 'selected-toilet', 124);
house = renderHome();
const latestCommand = stageIn(house, 'livingRoom').roomCommand.id;
assert.ok(latestCommand > oldCommand, 'A later selection replaces the queued action');
stageIn(house, 'livingRoom').onSendCatToRoom('bathroom'); house = renderHome();
const arrived = stageIn(house, 'bathroom');
assert.equal(getCatHomeRoomId(game.pet), 'bathroom');
assert.equal(arrived.roomCommand.kind, 'toiletUse');
assert.equal(arrived.roomCommand.instanceId, 'selected-toilet', 'Arrival retains the exact selected fixture');
assert.equal(arrived.roomCommand.interactionAt, 124);
arrived.onRoomCommandAccepted(oldCommand); house = renderHome();
assert.equal(stageIn(house, 'bathroom').roomCommand.id, latestCommand, 'A stale acknowledgment cannot clear a newer selection');
arrived.onRoomCommandAccepted(latestCommand); house = renderHome();
assert.ok(house.filter(node => node.type === 'PetStage').every(node => !node.props.roomCommand), 'Accepted actions clear once and cannot summon the cat again later');
console.log('Verified cross-room object requests, departure before arrival, latest selection, exact target retention and one-shot delivery.');


// Run the actual Home bedtime effect and cross-room command handoff.
home();
game.pet = { ...game.pet, homeRoomId: 'livingRoom', catHomeRoomId: 'kitchen',
  homeRooms: { kitchen: { bedId: 'houseA', placedDecorations: [] } } };
game.worldClock = { worldMs: 21*3600000, realMs: TestDate.now(), speed: 1 };
game.visitHomeRoom = destination => { game.pet = switchHomeRoom(game.pet, destination); };
game.sendCatToRoom = (destination, follow) => { game.pet = sendCatToRoom(game.pet, destination, follow); };
function renderBedtimeHome() {
  stateIndex = 0; effects = []; captureEffects = true;
  const tree = nodes(Home()); captureEffects = false;
  effects.forEach(fn => fn()); return tree;
}
renderBedtimeHome(); house = renderBedtimeHome();
const bedtime = stageIn(house, 'kitchen').roomCommand;
assert.equal(bedtime.kind, 'bedSnuggle'); assert.equal(bedtime.instanceId, 'bed');
assert.equal(bedtime.ambientPeriod, 'night');
assert.equal(game.pet.homeRoomId, 'livingRoom', 'Browsing an empty room does not redirect bedtime or the view');
assert.equal(stageIn(house, 'bedroom').roomCommand, undefined);
stageIn(house, 'kitchen').onRoomCommandAccepted(bedtime.id); house = renderBedtimeHome();
assert.ok(house.filter(node => node.type === 'PetStage').every(node => !node.props.roomCommand));
visibleStage(house).props.onRequestRoomCommand('livingRoom', 'sofaSleep', 'manual-sofa'); house = renderBedtimeHome();
game.worldClock = { ...game.worldClock, worldMs: 30*3600000 }; renderBedtimeHome(); house = renderBedtimeHome();
assert.equal(stageIn(house, 'kitchen').roomCommand.instanceId, 'livingRoom', 'Morning preserves a later manual journey');
console.log('Verified local Home bedtime, exact bed selection, independent browsing, one-shot acknowledgment and morning manual-command priority.');
