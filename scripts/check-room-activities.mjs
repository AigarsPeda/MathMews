/** Exercise the room planner and idle scheduler without native rendering. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import {furnitureTransferScene,furnitureExplorationScene} from './fixtures/furniture-transfers.mjs';
const root = process.cwd();
const cache = new Map();
const mocks = {};
let now = 0, timerId = 0;
const timers = new Map();
const setTimeoutMock = (fn, delay) => { const id = ++timerId; timers.set(id, { fn, at: now + delay }); return id; };
function advance(ms) {
  const until = now + ms;
  for (;;) {
    const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
    if (!next || next[1].at > until) break;
    now = next[1].at; timers.delete(next[0]); next[1].fn();
  }
  now = until;
}
function load(id) {
  if (id in mocks) return mocks[id];
  const file = id.startsWith('@/') ? path.join(root, id.slice(2)) : id;
  if (/\.(png|webp|mp4)$/.test(file)) return 1;
  const resolved = fs.existsSync(file) ? file : ['.ts', '.tsx', '.json'].map(ext => file + ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} }; cache.set(resolved, module);
  if (resolved.endsWith('.json')) { module.exports = JSON.parse(fs.readFileSync(resolved, 'utf8')); return module.exports; }
  const source = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(source, { module, exports: module.exports, require: load, Date: { now: () => now }, setTimeout: setTimeoutMock, clearTimeout: id => timers.delete(id) });
  return module.exports;
}
const { nextToyBeats, buildRoomActivity, buildRoomReturn, routeToSofa, roomOffsetToPoint, roomActivityStepKey, roomMealBiteCount, roomMealBiteSize, roomIdleDelay, ROOM_IDLE_DELAY_MS, ROOM_MEAL_CONTACT_MS, roomMealBitesAt } = load('@/utils/room-activities');
const { getCatWalkMotion, getCatJumpMotion, isCatWalk } = load('@/constants/cat-room-motion');
for (const [x, y, animation, facing] of [[60, 0, 'walk', 1], [-60, 0, 'walk', -1], [0, -60, 'walkAway', 1],
  [0, 60, 'walkToward', 1], [60, -16.8, 'walkAwayDiagonal', 1], [-60, 16.8, 'walkTowardDiagonal', -1]]) {
  const motion = getCatWalkMotion({ x: 0, y: 0 }, { x, y }, 120);
  assert.equal(motion.animation, animation); assert.equal(motion.facing, facing);
  assert.ok(Math.abs(motion.cycles / (motion.durationMs / 1000) - 2.25) < .002, 'Floor travel must match the brisk 2.25-cycle walking cadence');
  const largerMotion = getCatWalkMotion({ x: 0, y: 0 }, { x, y }, 240);
  assert.ok(largerMotion.durationMs < motion.durationMs, 'A larger cat covers more floor with each stride');
}
const room = { width: 320, height: 320, petSize: 120, sizeScale: 1,
  homeOffset: { x: -.3, y: .3 }, decorations: [], toys: [], ownedToyIds: [], hungry: false, asleep: false };
assert.equal(buildRoomActivity(room, 0), null);
assert.equal(buildRoomActivity({ ...room, width: 0 }, 0), null);
const sofa = { decorationId: 'sofaA', instanceId: 'sofa', offset: { x: .4, y: -.2 } };
const furnished = { ...room, decorations: [sofa] };
const serialized = JSON.stringify(furnished);
const sit = buildRoomActivity(furnished, 0);
const sleep = buildRoomActivity(furnished, 1);
assert.equal(sit.kind, 'sofaSit');
assert.equal(sleep.kind, 'sofaSleep');
assert.ok(sleep.steps.some(step => step.mood === 'sleeping'));
assert.equal(sit.targetInstanceId, 'sofa');
assert.equal(JSON.stringify(sit.steps.at(-1).position), JSON.stringify(roomOffsetToPoint(room.homeOffset, 320, 320, 120)));
const flipped = buildRoomActivity({ ...furnished, decorations: [{ ...sofa, wallFlipped: true }] }, 0);
assert.ok(flipped.steps[1].position.x > sit.steps[1].position.x, 'Mirrored sofas must use the opposite seat');
const rotated = buildRoomActivity({ ...furnished, decorations: [{ ...sofa, rotationIndex: 1 }] }, 0);
assert.equal(rotated.steps[1].position.x, flipped.steps[1].position.x);
const larger = buildRoomActivity({ ...furnished, decorations: [{ ...sofa, scale: 2 }] }, 0);
assert.notEqual(larger.steps[1].position.y, sit.steps[1].position.y, "A larger sofa changes its seat location");
assert.equal(buildRoomActivity({ ...furnished, asleep: true }, 0).kind, 'sofaSleep');
const ball = { toyId: 'blueBall', instanceId: 'ball', offset: { x: .3, y: .4 } };
const play = buildRoomActivity({ ...room, toys: [ball] }, 0);
assert.equal(play.kind, 'toyPlay');
assert.equal(play.steps[1].mood, 'playBall');
assert.equal(buildRoomActivity({ ...room, ownedToyIds: ['blueBall'] }, 0), null, 'Balls must be placed');
assert.equal(buildRoomActivity({ ...room, toys: [ball], hungry: true }, 0), null);
for (const toy of [ball, { ...ball, toyId: 'scratchPostRed', instanceId: 'scratch-post' }]) {
  const hungryRoom = { ...room, toys: [toy], hungry: true };
  assert.equal(buildRoomActivity(hungryRoom, 0), null, 'Hungry cats do not start automatic play');
  assert.equal(buildRoomActivity(hungryRoom, 0, 'toyPlay', toy.instanceId)?.targetInstanceId, toy.instanceId,
    'Low hunger keeps the placed toy menu and deliberate play available');
}
assert.equal(buildRoomActivity({ ...room, toys: [ball], asleep: true }, 0), null);
const ownedMouse = { ...room, ownedToyIds: ['mouse'] };
assert.equal(buildRoomActivity(ownedMouse, 0), null, 'A mouse in another room must not appear in this room');
const mouse = { toyId: 'mouse', instanceId: 'mouse', offset: { x: -.4, y: .4 } };
const mouseRoom = { ...ownedMouse, toys: [mouse] };
const placedChase = buildRoomActivity(mouseRoom, 0);
assert.equal(placedChase.targetInstanceId, 'mouse');
assert.equal(JSON.stringify(placedChase.objectStart), JSON.stringify(placedChase.steps.at(-1).objectPosition));
for (const plan of [sit, sleep, flipped, larger, play, placedChase]) {
  for (const step of plan.steps) {
    assert.ok(Math.abs(step.position.x) <= 100 && Math.abs(step.position.y) <= 100, 'Cat stays inside room bounds');
    assert.ok(step.durationMs > 0);
  }
}
assert.equal(JSON.stringify(furnished), serialized, 'Ambient plans must not mutate saved placements');

// React hooks with dependency-aware effects and fake time.
const slots = []; let index = 0, effects = [], visibility = { active: true, reduceMotion: false };
const shared = initial => { let value = initial; return { get: () => value, set: next => { value = next; } }; };
const slot = initial => { const i = index++; if (!(i in slots)) slots[i] = initial(); return [i, slots[i]]; };
mocks.react = {
  useCallback: (fn, deps) => {
    const [index, old] = slot(() => null);
    if (!old || deps.some((dep, index) => dep !== old.deps[index])) slots[index] = { deps, value: fn };
    return slots[index].value;
  },
  useRef: initial => slot(() => ({ current: initial }))[1],
  useState: initial => { const [i, value] = slot(() => initial); return [value, next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }]; },
  useEffect: (fn, deps) => {
    const [i, old] = slot(() => null);
    if (!old || deps.some((dep, i) => dep !== old.deps[i])) effects.push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; });
  },
};
mocks['@/hooks/use-animation-activity'] = { useAnimationActivity: () => visibility };
mocks['react-native-reanimated'] = {
  useSharedValue: initial => slot(() => shared(initial))[1], cancelAnimation() {},
  withDelay: (_, value) => value, withTiming: value => value, withRepeat: value => value, withSequence: (...values) => values.at(-1),
  Easing: { linear: x => x, quad: x => x, inOut: fn => fn, in: fn => fn, out: fn => fn },
};
const { useRoomActivity } = load('@/hooks/use-room-activity');
const petX = shared(0), petY = shared(0);
const arrivals = [], roomArrivals = [];
let meals = 0;
let bites = 0;
let fullness = 75, fed = 0;
const activityCompletions = [];
let releaseBall;
let interaction = 1, enabled = true, roomVisible = true, hookRoom = mouseRoom;
function render() {
  index = 0; effects = [];
  // The VM supplies a dependency-aware hook dispatcher instead of mounting React.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const result = useRoomActivity(hookRoom, fullness, enabled, interaction, petX, petY, instanceId => arrivals.push(instanceId), (finished, amount) => { bites++; fed += amount; if (finished) meals++; }, id => roomArrivals.push(id), roomVisible, false, undefined, (kind,id) => activityCompletions.push({kind,id}), undefined, releaseBall);
  effects.forEach(fn => fn()); return result;
}
assert.equal(render().activity, null);
advance(ROOM_IDLE_DELAY_MS - 1); assert.equal(render().activity, null);
advance(1); assert.equal(render().activity.plan.kind, 'mouseChase');
const firstWalk = render().activity.plan.steps[0];
assert.ok(isCatWalk(firstWalk.animation));
assert.ok(firstWalk.animationFps > 53 && firstWalk.animationFps <= 54, 'Playback cadence must match floor travel');
advance(firstWalk.durationMs); assert.equal(render().activity.stepIndex, 1);
const beforeReturn = petX.get();
interaction++; render(); render();
assert.equal(render().activity.plan.kind, 'mouseChase', 'Interruption must keep the current pose until the return starts');
assert.equal(petX.get(), beforeReturn, 'Touching must not snap position back to the saved spot');
advance(0);
const returning = render().activity;
assert.equal(returning.plan.kind, 'returnHome');
assert.ok(isCatWalk(returning.plan.steps[0].animation));
advance(returning.plan.steps[0].durationMs);
assert.equal(render().activity, null);
assert.equal(petX.get(), -30); assert.equal(petY.get(), 30);
assert.equal(timers.size, 1, 'Return completion must schedule the next idle choice');
enabled = false; render(); advance(60_000); assert.equal(render().activity, null, 'Care and decorating block ambient motion');
assert.equal(timers.size, 0);
enabled = true; visibility = { active: false, reduceMotion: false }; render(); advance(60_000); assert.equal(render().activity, null);
visibility = { active: true, reduceMotion: true }; render(); advance(60_000); assert.equal(render().activity, null);
visibility = { active: true, reduceMotion: false }; render();
advance(Math.min(...[...timers.values()].map(timer => timer.at)) - now);
assert.equal(render().activity.plan.kind, 'mouseChase');
const total = render().activity.plan.steps.reduce((sum, step) => sum + step.durationMs, 0);
advance(total); assert.equal(render().activity, null, 'Completed activity returns to the saved placement');
assert.equal(petX.get(), -30); assert.equal(petY.get(), 30);
assert.equal(activityCompletions.length, 0, 'Automatic play cannot award care boosts while the player is idle');
console.log('Verified sofas, mirrored/scaled seating, toy eligibility, mouse chases, idle timing, interruption, care/edit blocking, background pause, Reduce Motion, and saved placement preservation.');

const sofaCommand = buildRoomActivity(furnished, 0, 'sofaSleep');
assert.equal(sofaCommand.kind, 'sofaSleep');
assert.equal(sofaCommand.steps[0].animation, 'walk');
assert.equal(sofaCommand.steps[2].animation, 'curlUp');
assert.equal(sofaCommand.steps[3].animation, 'curlSleep');
assert.equal(sofaCommand.steps[3].hold, true, 'Commanded rest lasts until interaction');
const wake = buildRoomReturn(furnished, sofaCommand, 3, sofaCommand.steps[3].position);
assert.equal(wake.steps[0].animation, 'curlUp');
assert.equal(wake.steps[0].reverse, true);
assert.equal(wake.steps[1].animation, 'wakeStretch');
assert.equal(wake.steps[1].position, sofaCommand.steps[3].position, 'Stretch stays on the seat');
assert.equal(wake.steps[2].position, sofaCommand.sofaApproach);
assert.equal(wake.steps[2].animation, 'jumpOff');
assert.ok(!wake.steps[2].reverse, 'Jumping down has its own takeoff and landing, rather than reversed jump-up frames');
assert.equal(wake.steps[3].animation, 'walk');
assert.ok(wake.steps[3].durationMs >= 180);
assert.ok(isCatWalk(wake.steps[3].animation), 'Floor travel after landing must use footsteps');
assert.equal(buildRoomActivity(room, 0, 'sofaSleep'), null, 'Sofa commands require a placed sofa');
assert.equal(buildRoomActivity(room, 0, 'mouseChase'), null, 'Mouse commands require a mouse placed in this room');
const yarn = { decorationId: 'yarnRed', instanceId: 'yarn', offset: { x: .2, y: .5 } };
const yarnPlay = buildRoomActivity({ ...room, decorations: [yarn] }, 0, 'toyPlay');
assert.equal(yarnPlay.objectKind, 'decoration');
assert.equal(yarnPlay.targetInstanceId, 'yarn');
assert.equal(yarnPlay.steps[1].mood, 'playYarn');
assert.equal(yarnPlay.steps[1].animation, 'batToy', 'Placed props must use a cat clip without a second embedded toy');
assert.ok(yarnPlay.steps[1].objectPosition.x !== yarnPlay.objectStart.x);
assert.ok(play.steps[1].objectRotation !== 0, 'A struck ball must roll');
assert.equal(play.steps.at(-1).objectPosition, play.objectStart, 'Play preserves the placed object location');
console.log('Verified walking returns, getting up before jumping down, held sofa commands, object reactions, yarn eligibility, and no embedded duplicate props.');

hookRoom = furnished; render();
render().startActivity('sofaSleep'); render(); advance(0);
assert.equal(render().activity.plan.kind, 'sofaSleep', 'Commands start without waiting for idle time');
const commanded = render().activity.plan;
advance(commanded.steps.slice(0, 3).reduce((sum, step) => sum + step.durationMs, 0));
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'curlSleep');
advance(60_000);
assert.equal(render().activity.plan.kind, 'sofaSleep', 'A commanded nap stays on the sofa');
const seatX = petX.get(), seatY = petY.get();
render().returnHome(); render();
assert.equal(petX.get(), seatX); assert.equal(petY.get(), seatY);
advance(0);
const commandedReturn = render().activity.plan;
assert.equal(commandedReturn.kind, 'returnHome');
assert.equal(commandedReturn.steps[0].reverse, true);
assert.equal(petX.get(), seatX, 'Getting up must finish at the sofa before travel starts');
assert.equal(petY.get(), seatY);
advance(commandedReturn.steps.reduce((sum, step) => sum + step.durationMs, 0));
assert.equal(render().activity, null);
assert.equal(petX.get(), -30); assert.equal(petY.get(), 30);
render().startActivity('sofaSit'); render(); advance(0);
assert.equal(render().activity.plan.kind, 'sofaSit', 'Commands remain reusable after coming home');
console.log('Verified immediate commands, persistent commanded naps, staged return from a nap, and repeated commands.');

const sitting = render().activity.plan;
advance(sitting.steps[0].durationMs + sitting.steps[1].durationMs);
const seatedPosition = { x: petX.get(), y: petY.get() };
assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold, true);
render().startActivity('sofaSleep'); render(); advance(0);
const inPlaceSleep = render().activity.plan;
assert.equal(inPlaceSleep.steps[0].animation, 'curlUp', 'A seated cat lies down immediately');
assert.equal(JSON.stringify(inPlaceSleep.steps[0].position), JSON.stringify(seatedPosition));
assert.equal(petX.get(), seatedPosition.x); assert.equal(petY.get(), seatedPosition.y);
advance(inPlaceSleep.steps[0].durationMs);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'curlSleep');
render().startActivity('sofaSleep'); render(); advance(0);
assert.equal(render().activity.plan.steps[0].animation, 'curlSleep', 'Repeating sleep keeps the cat asleep on the sofa');
assert.equal(render().activity.plan.steps[0].hold, true);
render().startActivity('sofaSit'); render(); advance(0);
assert.equal(render().activity.plan.steps[0].reverse, true, 'Sitting up from sleep happens on the sofa');
assert.equal(petX.get(), seatedPosition.x); assert.equal(petY.get(), seatedPosition.y);
advance(render().activity.plan.steps[0].durationMs);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold, true);

const secondSofa = { ...sofa, instanceId: 'second-sofa', offset: { x: -.4, y: -.2 } };
const twoSofas = { ...furnished, decorations: [sofa, secondSofa] };
assert.equal(buildRoomActivity(twoSofas, 1, 'sofaSleep', 'sofa').targetInstanceId, 'sofa', 'Sleep uses the sofa the cat already occupies');
const floorPosition = { x: 80, y: 70 };
const directSofa = routeToSofa(furnished, sofaCommand, floorPosition, { plan: placedChase, stepIndex: 1 });
assert.equal(directSofa.steps[0].position, sofaCommand.sofaApproach, 'A floor activity goes directly to the sofa approach');
assert.equal(directSofa.steps[0].durationMs, getCatWalkMotion(floorPosition, sofaCommand.sofaApproach, room.petSize).durationMs);
assert.equal(directSofa.steps[0].animation, 'walk');
const halfwayUp = { x: seatedPosition.x, y: (seatedPosition.y + sofaCommand.sofaApproach.y) / 2 };
const jumpingSleep = routeToSofa(furnished, sofaCommand, halfwayUp, { plan: sitting, stepIndex: 1 });
assert.equal(jumpingSleep.steps[0].position, sofaCommand.steps[1].position, 'A command during jumping continues toward the seat');
assert.equal(jumpingSleep.steps[1].animation, 'curlUp');
const otherSofaSleep = buildRoomActivity(twoSofas, 0, 'sofaSleep', 'second-sofa');
const changingSofas = routeToSofa(twoSofas, otherSofaSleep, seatedPosition, { plan: inPlaceSleep, stepIndex: 1 });
assert.equal(changingSofas.steps[0].reverse, true);
assert.equal(JSON.stringify(changingSofas.steps[2].position), JSON.stringify(sofaCommand.sofaApproach));
assert.equal(changingSofas.steps[3].position, otherSofaSleep.sofaApproach, 'Changing sofas walks between them without visiting home');
console.log('Verified direct sofa walks, sitting-to-sleep in place, repeated sleep, sitting up, interrupted jumping, and commands with multiple sofas.');

assert.ok(play.steps[1].objectDelayMs > 0 && play.steps[1].objectMoveMs > 0, 'The ball rolls after paw contact over a visible duration');
assert.equal(play.steps[1].position, play.steps[0].position, 'Batting happens while the cat is grounded at the toy');
assert.equal(play.steps[2].animation, 'walk', 'The cat walks after the rolling ball');
assert.equal(yarnPlay.steps[2].animation, 'walk', 'The cat walks after the rolling yarn');

// Flight must clear both endpoints, with planted anticipation and landing time.
for (const [from, to] of [[60, -20], [-20, 60]]) {
  const jump = getCatJumpMotion(from, to, 120);
  assert.ok(jump.apexY < Math.min(from, to) - 10);
  assert.equal(jump.prepareMs, 180);
  assert.equal(jump.riseMs + jump.fallMs, jump.flightMs);
  assert.equal(900 - jump.prepareMs - jump.flightMs, 270);
}
assert.equal(sit.steps[1].animation, 'jumpOn');
assert.equal(sit.steps.at(-2).animation, 'jumpOff');

// Commands and room touches during flight finish landing before changing plans.
render().returnHome(); render(); advance(0);
advance(render().activity.plan.steps.reduce((sum, step) => sum + step.durationMs, 0)); render();
render().startActivity('sofaSit'); render(); advance(0);
advance(render().activity.plan.steps[0].durationMs);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOn');
advance(300);
render().startActivity('sofaSleep'); render(); advance(0);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOn', 'A sleep command must not restart the jump midair');
advance(600); render(); advance(0);
assert.equal(render().activity.plan.steps[0].animation, 'curlUp', 'After landing, sleep starts in place');
advance(render().activity.plan.steps[0].durationMs); render();
render().returnHome(); render(); advance(0); advance(render().activity.plan.steps[0].durationMs); render();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'wakeStretch');
advance(1250); render();
const jumpFromStretch = render().returnHome;
jumpFromStretch(); render(); advance(0);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOff', 'Return during the stretch starts the descent immediately');
const descent = render().activity;
jumpFromStretch(); render(); advance(0);
assert.equal(render().activity.startedAt, descent.startedAt, 'Repeated taps do not restart takeoff');
advance(300); interaction++; render(); render(); advance(0);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOff', 'A room touch must not restart a jump down');
advance(600); render(); advance(0);
assert.ok(isCatWalk(render().activity.plan.steps[0].animation), 'A touch during jump-down continues with walking after landing');
console.log('Verified sofa jump arcs, distinct jump-down poses, planted anticipation and recovery, and queued commands/touches during flight.');

// Touching during ascent to sleep must land sitting, without a false wake-up.
enabled = false; render(); advance(0); enabled = true; render();
render().startActivity('sofaSleep'); render(); advance(0);
advance(render().activity.plan.steps[0].durationMs); render();
render().returnHome(); render(); advance(900); render(); advance(0);
assert.equal(render().activity.plan.steps[0].animation, 'jumpOff', 'Touch during ascent must land seated, without reversing a curl that never happened');
console.log('Verified touching during ascent does not invent a sleeping pose.');

// A real menu tap records the interaction and requests an action in one event.
// Flush both renders before timers, as React does for an effect state update.
for (const kind of ['sofaSit', 'sofaSleep']) {
  enabled = false; render(); advance(0); enabled = true; render();
  const menuActivity = render();
  interaction++;
  menuActivity.startActivity(kind);
  render(); render(); advance(0);
  assert.equal(render().activity?.plan.kind, kind, 'Recording a menu tap must not replace the selected action with returnHome');
  const plan = render().activity.plan;
  advance(plan.steps.slice(0, kind === 'sofaSleep' ? 3 : 2).reduce((sum, step) => sum + step.durationMs, 0));
  assert.equal(render().scale.get(), 1, "The cat keeps its size when sitting and sleeping on furniture");
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold, true);
}
console.log('Verified real menu taps start sit/sleep and reach their held sofa poses.');

// The interaction update must also preserve a command queued in mid-jump.
enabled = false; render(); advance(0); enabled = true; render();
render().startActivity('sofaSleep'); render(); advance(0);
advance(render().activity.plan.steps[0].durationMs);
const midJumpMenu = render();
interaction++;
midJumpMenu.startActivity('sofaSit');
render(); render(); advance(900); render(); advance(0);
assert.equal(render().activity.plan.kind, 'sofaSit');
assert.equal(render().activity.plan.steps[0].hold, true, 'A menu tap during ascent must sit after landing instead of jumping home');
console.log('Verified interaction recording preserves commands queued during jumps.');

// Reduced motion suppresses ambient movement but retains explicit commands.
enabled = false; render(); advance(0);
visibility = { active: true, reduceMotion: true }; enabled = true; render();
render().startActivity('sofaSleep'); render(); advance(0);
assert.equal(render().activity.plan.kind, 'sofaSleep');
assert.equal(render().activity.plan.steps[0].animation, undefined, 'Static actions must not request a walking clip');
advance(2400); render();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold, true, 'Reduced-motion sleep reaches the held pose');
render().returnHome(); render(); advance(2400); render();
assert.equal(render().activity, null);
console.log('Verified deliberate sofa commands and return-home completion under Reduce Motion.');

// Opening another screen must freeze a sofa pose, then visibly return on focus.
for (const kind of ['sofaSit', 'sofaSleep']) {
  enabled = false; render(); advance(0);
  visibility = { active: true, reduceMotion: false }; enabled = true; render();
  render().startActivity(kind); render(); advance(0);
  const plan = render().activity.plan;
  advance(plan.steps.slice(0, kind === 'sofaSleep' ? 3 : 2).reduce((sum, step) => sum + step.durationMs, 0));
  assert.equal(render().scale.get(), 1, "The cat keeps its size when sitting and sleeping on furniture");
  const sofaX = petX.get(), sofaY = petY.get(), sofaScale = render().scale.get();
  interaction++; render(); render();
  visibility = { active: false, reduceMotion: false }; render(); advance(60_000);
  assert.equal(petX.get(), sofaX, 'Covering the room must not teleport the cat horizontally');
  assert.equal(petY.get(), sofaY, 'Covering the room must not teleport the cat to the floor');
  assert.equal(render().scale.get(), sofaScale, 'The seated size stays unchanged while covered');
  assert.equal(render().activity.plan.kind, kind, 'Keep the seated/sleeping pose while covered');
  assert.equal(timers.size, 0, 'Covered room activities do no background work');
  visibility = { active: true, reduceMotion: false }; render(); advance(0);
  const exit = render().activity.plan;
  assert.equal(exit.kind, 'returnHome');
  assert.equal(exit.steps[kind === 'sofaSleep' ? 2 : 0].animation, 'jumpOff');
  if (kind === 'sofaSleep') {
    assert.equal(exit.steps[0].reverse, true, 'Wake up on the sofa before jumping down');
    assert.equal(petY.get(), sofaY);
  }
  advance(exit.steps.reduce((sum, step) => sum + step.durationMs, 0)); render();
  assert.equal(render().activity, null);
  assert.equal(petX.get(), -30); assert.equal(petY.get(), 30);
}
console.log('Verified covered sitting/sleeping cats keep their pose and animate getting down on focus.');

// Each physical doorway travels to its assigned threshold, then fires once.
const door = { decorationId: 'japaneseDoorAni', instanceId: 'bathroom-door', doorDestination: 'bathroom', offset: { x: -.6, y: -.3 }, scale: 1.4 };
const doorRoom = { ...room, decorations: [door] };
assert.equal(buildRoomActivity(doorRoom, 0), null, 'Doors never trigger unsolicited room changes');
assert.equal(buildRoomActivity(doorRoom, 0, 'doorTravel', 'missing'), null);
assert.equal(buildRoomActivity({ ...room, decorations: [{ ...door, doorDestination: undefined }] }, 0, 'doorTravel', door.instanceId), null);
const travel = buildRoomActivity({ ...doorRoom, hungry: true, asleep: true }, 0, 'doorTravel', door.instanceId);
assert.equal(travel.kind, 'doorTravel');
assert.ok(travel.steps[0].durationMs > 0);
assert.ok(Math.abs(travel.steps[0].position.x) <= 100 && Math.abs(travel.steps[0].position.y) <= 100);
for (const reduced of [false, true]) {
  enabled = false; render(); advance(0);
  hookRoom = doorRoom; visibility = { active: true, reduceMotion: reduced }; enabled = true; render();
  const before = arrivals.length;
  interaction++; render().startActivity('doorTravel', door.instanceId); render(); render(); advance(0);
  assert.equal(render().activity.plan.kind, 'doorTravel');
  assert.equal(arrivals.length, before, 'A room changes only after arrival');
  advance(reduced ? 600 : render().activity.plan.steps[0].durationMs); render();
  assert.equal(arrivals.length, before + 1);
  assert.equal(arrivals.at(-1), door.instanceId);
  advance(60_000); render();
  assert.equal(arrivals.length, before + 1, 'An arrival must not fire twice');
}
enabled = false; render(); advance(0); visibility = { active: true, reduceMotion: false }; enabled = true; render();
const beforeCancel = arrivals.length;
render().startActivity('doorTravel', door.instanceId); render(); advance(0);
render().returnHome(); render(); advance(0); advance(60_000); render();
assert.equal(arrivals.length, beforeCancel, 'Interrupting a doorway walk cancels the visit');
const secondBall = { ...ball, instanceId: 'second-ball', offset: { x: -.3, y: .4 } };
assert.equal(buildRoomActivity({ ...room, toys: [ball, secondBall] }, 0, 'toyPlay', secondBall.instanceId).targetInstanceId, secondBall.instanceId);
console.log('Verified placed-object isolation, door thresholds, arrival callbacks, cancellation, Reduce Motion travel, and explicit object selection.');

const secondMouse = { ...mouse, instanceId: 'second-mouse', offset: { x: .4, y: .4 } };
assert.equal(buildRoomActivity({ ...room, toys: [mouse, secondMouse] }, 0, 'mouseChase', secondMouse.instanceId).targetInstanceId, secondMouse.instanceId);
console.log('Verified each placed mouse has its own chase target.');

const foodBowl = { decorationId: 'bowlBlue', instanceId: 'food-bowl', offset: { x: .5, y: .15 } };
const mealRoom = { ...room, decorations: [foodBowl], toys: [], hungry: true };
assert.equal(buildRoomActivity(mealRoom, 0), null, 'Eating requires the player command');
assert.equal(buildRoomActivity(room, 0, 'bowlEat'), null, 'Food requires a placed bowl');
assert.equal(buildRoomActivity(mealRoom, 0, 'bowlEat', 'missing'), null, 'An unknown bowl cannot feed');
const mealPlan = buildRoomActivity(mealRoom, 0, 'bowlEat');
assert.equal(mealPlan.targetInstanceId, foodBowl.instanceId);
assert.equal(mealPlan.steps[1].animation, 'eating');
assert.equal(mealPlan.steps[1].durationMs, 8000, 'The cat stays at the bowl for an eight-second meal');
assert.equal(mealPlan.steps[1].animationFps, 12, 'The rendered cat and crumbs share the longer playback rate');
for (const reduced of [false, true]) {
  enabled = false; render(); advance(0);
  hookRoom = mealRoom; visibility = { active: true, reduceMotion: reduced }; enabled = true; render();
  const before = meals;
  const beforeBites = bites;
  interaction++; render().startActivity('bowlEat'); render(); render(); advance(0);
  assert.equal(meals, before, 'No hunger is awarded before eating');
  const plan = render().activity.plan;
  advance(reduced ? 600 : plan.steps[0].durationMs); render();
  assert.equal(JSON.stringify(render().mealProgress), JSON.stringify({ bites: 0, total: 5 }));
  for (let bite = 1; bite <= 5; bite++) {
    advance((reduced ? 600 : plan.steps[1].durationMs) / 5 + 1); render();
    assert.equal(bites, beforeBites + bite, 'Each eating deadline awards exactly one bite');
    assert.equal(meals, before + (bite === 5 ? 1 : 0), 'Only the last bite awards happiness and speech');
    if (bite < 5) {
      assert.equal(JSON.stringify(render().mealProgress), JSON.stringify({ bites: bite, total: 5 }));
      hookRoom = { ...hookRoom, hungry: bite === 1, asleep: false }; render();
    }
  }
  for (const step of plan.steps.slice(2)) {
    assert.ok(step.animation === 'wash' || step.returnHome);
    advance(reduced ? 600 : step.durationMs); render();
  }
  assert.equal(meals, before + 1, 'Completing the meal feeds exactly once');
  assert.equal(render().activity, null);
  advance(60000); render(); assert.equal(meals, before + 1);
}
visibility = { active: true, reduceMotion: false };
enabled = false; render(); advance(0); enabled = true; render();
const mealsBeforeCancel = meals;
const bitesBeforeCancel = bites;
render().startActivity('bowlEat'); render(); advance(0);
advance(render().activity.plan.steps[0].durationMs); render();
advance(3200); render();
assert.equal(bites, bitesBeforeCancel + 2);
render().returnHome(); render(); advance(0); advance(60000); render();
assert.equal(meals, mealsBeforeCancel, 'Interrupting the meal cancels its completion bonus');
assert.equal(bites, bitesBeforeCancel + 2, 'Interrupting the meal keeps exactly the bites eaten');
assert.equal(render().mealProgress, null);
console.log('Verified five timed bites, partial rewards after interruption, effect resumption and Reduce Motion.');

enabled = false; render(); advance(0);
hookRoom = { ...mealRoom, decorations: [foodBowl, sofa] }; enabled = true; render();
const beforeSleep = { bites, meals };
render().startActivity('bowlEat'); render(); advance(0);
advance(render().activity.plan.steps[0].durationMs + 3201); render();
assert.equal(bites, beforeSleep.bites + 2);
render().startActivity('sofaSleep', sofa.instanceId); render(); advance(0);
assert.equal(render().activity.plan.kind, 'sofaSleep');
advance(60_000); render();
assert.equal(bites, beforeSleep.bites + 2, 'Going to sleep retains two bites and never awards the rest');
assert.equal(meals, beforeSleep.meals);

// Context and local command updates need not arrive in the same render.
enabled = false; render(); advance(0); hookRoom = mealRoom; enabled = true; render();
const delayedInteraction = interaction + 1;
render().startActivity('bowlEat', foodBowl.instanceId, delayedInteraction);
render(); advance(0);
interaction = delayedInteraction; render(); render(); advance(0);
assert.equal(render().activity.plan.kind, 'bowlEat', 'A late context update from the Eat tap must not replace the command with returnHome');
interaction++; render(); render(); advance(0);
assert.equal(render().activity.plan.kind, 'returnHome', 'A later unrelated touch still cancels the meal');
advance(60000); render();
console.log('Verified feeding survives a delayed interaction update while later cancellation still works.');

// Use real native navigation when a meal interrupts rest on a different object.
const nativeRoom = load('@/utils/native-room-world');
for (const pose of ['sofaSleep', 'sofaSit']) for (const reduced of [false, true]) {
  enabled = false; render(); advance(0);
  const options = { ...mealRoom, width: 390, height: 420, petSize: 80, sizeScale: 1.15,
    homeOffset: { x: -.3, y: .25 }, decorations: [{ ...sofa, offset: { x: 0, y: -.25 } }, { ...foodBowl, offset: { x: .25, y: .15 } }] };
  hookRoom = { ...options, nativeWorld: nativeRoom.buildNativeRoomWorld(options) };
  visibility = { active: true, reduceMotion: reduced }; enabled = true;
  const home = hookRoom.nativeWorld.home;
  const homePoint = nativeRoom.catScreenPoint(home, hookRoom.nativeWorld);
  petX.set(homePoint.x); petY.set(homePoint.y); render().updateNativeHeight(home); render();
  function finishNativeStep() {
    const state = render().activity, step = state.plan.steps[state.stepIndex];
    assert.equal(step.native.blocked, false, `${pose}/${reduced}/${step.animation}: commands remain reachable`);
    const arrival = step.native.path.at(-1), screen = nativeRoom.catScreenPoint(arrival, hookRoom.nativeWorld);
    // Filament reports the visible arrival before the scheduler advances.
    petX.set(screen.x); petY.set(screen.y); render().updateNativeHeight(arrival);
    advance(reduced ? 600 : step.durationMs);
  }
  render().startActivity(pose); render(); advance(0);
  for (let i = 0; !render().activity.plan.steps[render().activity.stepIndex].hold && i < 6; i++) finishNativeStep();
  const seated = { x: petX.get(), y: petY.get() }, before = meals;
  interaction++; render().startActivity('bowlEat'); render(); render(); advance(0);
  const first = render().activity.plan.steps[0];
  assert.equal(first.targetInstanceId, sofa.instanceId, 'Exit steps keep the sofa while the command targets the bowl');
  if (pose === 'sofaSleep' && !reduced) {
    assert.equal(first.animation, 'curlUp'); assert.equal(first.reverse, true);
    assert.ok(Math.hypot(first.position.x - seated.x, first.position.y - seated.y) < 1e-6, 'Getting up starts at the visible sleeping position');
  }
  const stages = [];
  for (let i = 0; render().activity && i < 10; i++) {
    const state = render().activity, step = state.plan.steps[state.stepIndex];
    assert.equal(state.plan.kind, 'bowlEat', 'The Eat request survives getting up and leaving the sofa');
    assert.equal(state.plan.targetInstanceId, foodBowl.instanceId);
    stages.push(reduced ? step.mood : step.animation); finishNativeStep();
  }
  assert.equal(stages.filter(stage => stage?.startsWith('walk')).length, reduced ? 0 : 2, 'Rest-to-Eat walks directly to food, then home after eating');
  assert.ok(stages.includes('eating') && (reduced || stages.indexOf('jumpOff') < stages.indexOf('eating')), 'The cat gets down, walks to the bowl, and eats');
  assert.equal(render().activity, null); assert.equal(meals, before + 1, 'Rest-to-Eat completes and feeds exactly once');
}
console.log('Verified native sleeping/seated-to-eating command execution, visible departures and completed meals with and without Reduce Motion.');

// Losing a valid contact must release a held pose instead of sleeping on the floor.
enabled=false;render();advance(0);
const heldOptions={...mealRoom,width:390,height:420,petSize:80,sizeScale:1.15,
  homeOffset:{x:.4,y:.3},decorations:[{...sofa,offset:{x:0,y:-.25}}],nativeStepCompletion:true};
hookRoom={...heldOptions,nativeWorld:nativeRoom.buildNativeRoomWorld(heldOptions)};
visibility={active:true,reduceMotion:false};enabled=true;
const heldHome=hookRoom.nativeWorld.home,heldHomeScreen=nativeRoom.catScreenPoint(heldHome,hookRoom.nativeWorld);
petX.set(heldHomeScreen.x);petY.set(heldHomeScreen.y);render().updateNativeHeight(heldHome);render();
render().startActivity('sofaSleep',sofa.instanceId);render();advance(0);
for(let i=0;i<4;i++){
  const state=render().activity,step=state.plan.steps[state.stepIndex];
  if(step.hold)break;
  render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));render();
}
assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold,true);
render().updateNativeHeight(heldHome);petX.set(heldHomeScreen.x);petY.set(heldHomeScreen.y);
hookRoom={...hookRoom};render();
const rejectedRest=render().activity,rejectedStep=rejectedRest.plan.steps[rejectedRest.stepIndex];
assert.equal(rejectedStep.native.blocked,true);assert.equal(rejectedStep.animation,'idle');assert.equal(rejectedStep.hold,false);
render().completeNativeStep(roomActivityStepKey(rejectedRest),rejectedStep.native.path.at(-1));render();
assert.equal(render().activity,null,'A failed held interaction releases the scheduler and leaves the cat standing');
console.log('Verified lost cushion contact stops held sleep without a floor nap or a stuck scheduler.');

// Change target locations while the actual scheduler is executing a command.
const dynamicOptions = { ...mealRoom, width: 390, height: 420, petSize: 80, sizeScale: 1.15,
  homeOffset: { x: -.3, y: .25 }, decorations: [{ ...foodBowl, offset: { x: .25, y: .15 } }] };
function beginDynamicMeal() {
  enabled = false; render(); advance(0);
  hookRoom = { ...dynamicOptions, nativeWorld: nativeRoom.buildNativeRoomWorld(dynamicOptions) };
  visibility = { active: true, reduceMotion: false }; enabled = true;
  const home = hookRoom.nativeWorld.home, screen = nativeRoom.catScreenPoint(home, hookRoom.nativeWorld);
  petX.set(screen.x); petY.set(screen.y); render().updateNativeHeight(home); render();
  render().startActivity('bowlEat', foodBowl.instanceId); render(); advance(0);
}
function reportCat(point) {
  const screen = nativeRoom.catScreenPoint(point, hookRoom.nativeWorld);
  petX.set(screen.x); petY.set(screen.y); render().updateNativeHeight(point);
}
function completeDynamicStep() {
  const state = render().activity, step = state.plan.steps[state.stepIndex];
  reportCat(step.native.path.at(-1)); advance(step.durationMs);
}
// Reanimated JS writes can lag behind the native completion callback.
beginDynamicMeal();
hookRoom={...hookRoom,nativeStepCompletion:true};render();
let delayedState=render().activity;
const renderedArrival=delayedState.plan.steps[delayedState.stepIndex].native.path.at(-1);
render().completeNativeStep(roomActivityStepKey(delayedState),delayedState.plan.steps[delayedState.stepIndex].native.path[0]);render();
assert.equal(render().activity.stepIndex,delayedState.stepIndex,'A matching completion key with the wrong rendered position cannot start eating');
const originalSetX=petX.set,originalSetY=petY.set;
petX.set=()=>{};petY.set=()=>{};
render().completeNativeStep(roomActivityStepKey(delayedState),renderedArrival);render();
const startedEating=render().activity;
assert.equal(startedEating.plan.steps[startedEating.stepIndex].animation,'eating');
assert.equal(startedEating.plan.steps[startedEating.stepIndex].native.blocked,false,
  'Delayed UI anchor writes cannot make the eating step use the old home position');
assert.ok(nativeRoom.pathLength([startedEating.plan.steps[startedEating.stepIndex].native.path[0],renderedArrival])<1e-6,
  'The next native step starts from the exact rendered arrival even before shared values update');
petX.set=originalSetX;petY.set=originalSetY;reportCat(renderedArrival);
console.log('Verified asynchronous UI-position writes preserve the exact native arrival for eating.');

beginDynamicMeal();
let firstRoute = render().activity.plan.steps[0].native;
let midpoint = firstRoute.path[0].map((v, i) => (v + firstRoute.path.at(-1)[i]) / 2);
reportCat(midpoint); advance(firstRoute.duration * 500);
hookRoom = { ...hookRoom, decorations: [{ ...foodBowl, offset: { x: -.3, y: .35 } }] };
hookRoom.nativeWorld = nativeRoom.buildNativeRoomWorld(hookRoom);
render();
let rerouted = render().activity;
assert.equal(rerouted.plan.kind, 'bowlEat'); assert.equal(rerouted.stepIndex, 0);
let route = rerouted.plan.steps[0].native;
assert.equal(route.replanned, true);
assert.ok(nativeRoom.pathLength([route.path[0], midpoint]) < 1e-6, 'A moving target replans from the visible cat position');
assert.ok(nativeRoom.pathLength([route.path.at(-1), firstRoute.path.at(-1)]) > .1, 'Eat follows the new bowl location');
assert.equal(rerouted.plan.targetInstanceId, foodBowl.instanceId, 'Moving the bowl preserves its identity');
completeDynamicStep();
const beforeRelocatingFood = meals;
const bitesBeforeRelocatingFood = bites;
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'eating');
advance(3200); render();
assert.equal(bites, bitesBeforeRelocatingFood + 2);
hookRoom = { ...hookRoom, decorations: [{ ...foodBowl, offset: { x: .35, y: .25 } }] };
hookRoom.nativeWorld = nativeRoom.buildNativeRoomWorld(hookRoom);
const eatingPosition = { x: petX.get(), y: petY.get() }; render(); advance(0);
assert.equal(render().activity.stepIndex, 0, 'Moving the bowl during eating starts a new approach');
assert.equal(render().activity.plan.steps[0].bowlApproach, true);
assert.ok(Math.hypot(petX.get() - eatingPosition.x, petY.get() - eatingPosition.y) < 1e-6, 'Relocating food cannot teleport the cat');
for (let i = 0; render().activity && i < 5; i++) completeDynamicStep();
assert.equal(meals, beforeRelocatingFood + 1, 'Only the meal at the new bowl position feeds');
assert.equal(bites, bitesBeforeRelocatingFood + 5, 'Relocation keeps the original command bite budget');

for (const interruption of ['complete', 'home', 'stop', 'disabled', 'background']) {
  beginDynamicMeal();
  hookRoom = { ...hookRoom, nativeStepCompletion: true }; render();
  const approach = render().activity;
  render().completeNativeStep(roomActivityStepKey(approach), approach.plan.steps[approach.stepIndex].native.path.at(-1)); render();
  const eating = render().activity, key = roomActivityStepKey(eating), end = eating.plan.steps[eating.stepIndex].native.path.at(-1);
  const before = { bites, meals };
  advance(20_000); render();
  assert.equal(bites, before.bites, 'Wall time cannot eat ahead of native rendering');
  render().updateNativeHeight(end, 8, key + ':stale'); render();
  assert.equal(bites, before.bites, 'Stale renderer reports cannot award bites');
  render().updateNativeHeight(end, (ROOM_MEAL_CONTACT_MS[0] - 1) / 1000, key); render();
  assert.equal(bites, before.bites);
  render().updateNativeHeight(end, (ROOM_MEAL_CONTACT_MS[0] + 1) / 1000, key); render();
  assert.equal(bites, before.bites + 1);
  render().updateNativeHeight(end, (ROOM_MEAL_CONTACT_MS[0] + 1) / 1000, key); render();
  render().updateNativeHeight(end, .2, key); render();
  assert.equal(bites, before.bites + 1, 'Repeated or older clocks cannot repeat a bite');
  render().updateNativeHeight(end, 3.201, key); render();
  hookRoom = { ...hookRoom, hungry: true, asleep: true }; render();
  assert.equal(JSON.stringify(render().mealProgress), JSON.stringify({ bites: 2, total: 5 }), 'Bites survive hungry/asleep option refreshes');
  const resumedKey = roomActivityStepKey(render().activity);
  if (interruption === 'complete') {
    render().completeNativeStep(resumedKey, end); render();
    render().completeNativeStep(resumedKey, end); render();
    render().updateNativeHeight(end, 8, resumedKey); render();
    assert.equal(bites, before.bites + 5, 'Completion catches up every missing bite exactly once');
    assert.equal(meals, before.meals + 1);
    assert.equal(render().mealProgress, null);
  } else {
    if (interruption === 'home') render().returnHome();
    if (interruption === 'stop') render().stopActivity();
    if (interruption === 'disabled') enabled = false;
    if (interruption === 'background') visibility = { ...visibility, active: false };
    render(); advance(0); render();
    render().updateNativeHeight(end, 8, resumedKey);
    render().completeNativeStep(resumedKey, end); render(); advance(60_000); render();
    assert.equal(bites, before.bites + 2, `${interruption} keeps exactly two bites`);
    assert.equal(meals, before.meals);
    assert.equal(render().mealProgress, null);
    visibility = { active: true, reduceMotion: false }; render(); advance(0); render();
    assert.equal(bites, before.bites + 2, 'Resuming cannot recover an interrupted meal');
  }
}
console.log('Verified rendered bite clocks, catch-up completion, duplicate/stale callbacks, and home/decorating/background interruption.');

beginDynamicMeal(); completeDynamicStep();
assert.equal(ROOM_MEAL_CONTACT_MS.length, 5);
for (const [index, time] of ROOM_MEAL_CONTACT_MS.entries()) {
  assert.equal(roomMealBitesAt(time - 1, 5), index);
  assert.equal(roomMealBitesAt(time, 5), index + 1);
}
assert.equal(roomMealBitesAt(4200, 5), 3, 'Looking up cannot earn the next mouthful');
assert.equal(roomMealBitesAt(7700, 5), 5, 'The last swallow does not grant another bite');
const activeMeal = render().activity, eating = activeMeal.plan.steps[activeMeal.stepIndex];
advance(1200);
hookRoom = { ...hookRoom, hungry: false }; render();
assert.equal(render().activity.plan.kind, 'bowlEat', 'Stat updates keep the active command');
assert.ok(Math.abs(render().activity.plan.steps[activeMeal.stepIndex].native.elapsed - 1.2) < 1e-6, 'An unrelated update preserves the animation clock');
reportCat(eating.native.path.at(-1)); advance(eating.durationMs - 1200);
assert.equal(render().mealProgress, null, 'The meal finishes at its original deadline');
if (render().activity.plan.steps[render().activity.stepIndex].animation === 'wash') completeDynamicStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].returnHome, true);

beginDynamicMeal();
const beforeRemovingFood = meals;
hookRoom = { ...hookRoom, decorations: [], nativeWorld: nativeRoom.buildNativeRoomWorld({ ...dynamicOptions, decorations: [] }) };
render(); advance(0);
assert.equal(render().activity.plan.kind, 'returnHome', 'A removed target cancels its command');
for (let i = 0; render().activity && i < 5; i++) completeDynamicStep();
assert.equal(meals, beforeRemovingFood, 'A missing bowl cannot award food');

// Physics notifications update navigation without rewriting the saved layout.
beginDynamicMeal();
const originalWorld = hookRoom.nativeWorld, target = originalWorld.objects[0];
const center = target.min.map((v, i) => (v + target.max[i]) / 2), shifted = center.map((v, i) => v + (i === 0 ? .4 : 0));
const originalPlacement = JSON.stringify(originalWorld);
render().updateObjectPosition(foodBowl.instanceId, shifted); render();
assert.equal(render().activity.plan.kind, 'bowlEat');
assert.ok(nativeRoom.pathLength([render().activity.plan.steps[0].native.targetPosition, target.position]) > .3, 'Live target positions reach the planner');
assert.equal(JSON.stringify(originalWorld), originalPlacement, 'Physics tracking never changes saved/rendered placement');
const liveTarget = render().activity.plan.steps[0].native.targetPosition;
hookRoom = { ...hookRoom, nativeWorld: { ...originalWorld, objects: [...originalWorld.objects] } }; render();
assert.equal(render().activity.plan.steps[0].native.targetPosition, liveTarget, 'An unrelated layout refresh cannot forget the live target location');
for (const kind of ['sofaSit', 'sofaSleep', 'toyPlay', 'mouseChase'])
  assert.equal(buildRoomActivity({ ...furnished, toys: [ball, mouse] }, 0, kind, 'removed-object'), null, 'Target lookup cannot silently substitute another object');
console.log('Verified live target lookup, mid-route replanning, moving food, clock continuity, missing-target cancellation and physics-position tracking.');

// A confirmed hit branches at the watch step using the ball's reported landing.
enabled = false; render(); advance(0);
const rollingOptions = { ...room, width: 390, height: 420, petSize: 80, sizeScale: 1.15,
  nativeStepCompletion: true, toys: [{ ...ball, offset: { x: 0, y: .1 } }], decorations: [], homeOffset: { x: -.3, y: .25 } };
hookRoom = { ...rollingOptions, nativeWorld: nativeRoom.buildNativeRoomWorld(rollingOptions) };
visibility = { active: true, reduceMotion: false }; enabled = true;
reportCat(hookRoom.nativeWorld.home); render();
render().startActivity('toyPlay', ball.instanceId); render(); advance(0);
const ballStep = () => { const a = render().activity; return a.plan.steps[a.stepIndex]; };
const finishBallStep = toy => {
  const state = render().activity, step = ballStep();
  assert.equal(step.native.blocked, false, 'The next ball approach remains reachable');
  reportCat(step.native.path.at(-1));
  render().completeNativeStep(roomActivityStepKey(state), step.native.path.at(-1), undefined, toy); render();
};
finishBallStep();
const bat = ballStep();
assert.equal(bat.toyBeat, 'firstSwat');
const object = hookRoom.nativeWorld.objects[0];
const radius = (object.max[0] - object.min[0]) / 2;
const initialCenter = object.min.map((v, i) => (v + object.max[i]) / 2);
const landedCenter = [initialCenter[0] + .8, initialCenter[1], initialCenter[2] - .55];
const snapshot = { instanceId: ball.instanceId, radius, position: landedCenter, contactKey: roomActivityStepKey(render().activity) };
const cat = bat.native.path[0], world = hookRoom.nativeWorld;
const decide = (beat, toy) => nextToyBeats({ ...bat, toyBeat: beat }, snapshot.contactKey, toy, cat, world, hookRoom.petSize);
assert.equal(decide('firstSwat', { ...snapshot, contactKey: 'old hit' }).length, 0, 'A missed swat ends the outing');
assert.equal(decide('watch', { ...snapshot, position: [cat[0], cat[1] + radius, cat[2] + .7 * world.catScale] })[0].animationFps, 36);
assert.equal(decide('wait', snapshot).length, 0, 'A ball that never settles cannot hold the cat');
// A room refresh can rebase the step deadline after the physics thread has hit the ball.
advance(200);
hookRoom = { ...hookRoom, hungry: !hookRoom.hungry }; render();
assert.equal(ballStep().native.contactKey, snapshot.contactKey);
assert.notEqual(roomActivityStepKey(render().activity), snapshot.contactKey, 'The resumed completion has a fresh deadline');
finishBallStep(snapshot);
assert.equal(ballStep().toyBeat, 'watch');
finishBallStep(snapshot);
assert.equal(ballStep().toyBeat, 'wait', 'A rolling ball gets time to settle');
const offset = nativeRoom.nativeObjectPlacementOffset(hookRoom.nativeWorld, object, landedCenter);
hookRoom = { ...hookRoom, toys: [{ ...ball, offset }] };
hookRoom.nativeWorld = nativeRoom.buildNativeRoomWorld(hookRoom); render();
assert.equal(ballStep().toyBeat, 'wait', 'Saving the ball position preserves the watch step');
finishBallStep({ ...snapshot, settled: true });
const follow = ballStep();
assert.ok(isCatWalk(follow.animation));
assert.equal(follow.gait, 'trot');
assert.ok(nativeRoom.pathLength([bat.native.path[0], follow.native.path.at(-1)]) > .15);
assert.ok(Math.hypot(follow.native.path.at(-1)[0] - landedCenter[0], follow.native.path.at(-1)[2] - landedCenter[2])
  < radius + hookRoom.nativeWorld.radius + .08, 'The cat follows the landing');
finishBallStep();
assert.equal(ballStep().animationFps, 36, 'A quicker second swat ends the game');
finishBallStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].returnHome, true);
finishBallStep();
assert.equal(render().activity, null);
const savedBall = hookRoom.nativeWorld.objects[0];
assert.ok(Math.abs((savedBall.min[0] + savedBall.max[0]) / 2 - landedCenter[0]) < 1e-6);
assert.ok(Math.abs((savedBall.min[2] + savedBall.max[2]) / 2 - landedCenter[2]) < 1e-6, 'Going home preserves the ball at its last landing');
console.log('Verified contact-driven watch, follow and return, live landing saves, reachable next taps and no ball reset when the cat returns home.');

const kick = nativeRoom.ballSwipeImpulse(68, -22, 380);
assert.equal(nativeRoom.ballSwipeImpulse(4, 2, 800), undefined);
for (const [x,y] of [[30,0],[-60,15],[0,-40],[0,80]]) {
  const [vx,,vz] = nativeRoom.ballSwipeImpulse(x,y,400);
  const aim = nativeRoom.projectWorld([vx,.9,vz],390);
  assert.ok(Math.abs(aim.x*y-aim.y*x)<1e-6 && aim.x*x+aim.y*y>0);
}
render().swipeBall(ball.instanceId,kick);render();advance(0);
assert.equal(render().activity,null,'A late release after play cannot start a new game');
render().startActivity('toyPlay',ball.instanceId);render();advance(0);
render().swipeBall('wrong',kick);render();advance(0);
assert.equal(ballStep().native.ballPush,undefined);
render().swipeBall(ball.instanceId,kick);render();advance(0);
const push = ballStep().native.ballPush;
assert.deepEqual(push.impulse,kick);
assert.equal(ballStep().native.watchToy,true);
render().swipeBall(ball.instanceId,kick);render();advance(0);
assert.notEqual(ballStep().native.ballPush.id,push.id);
finishBallStep();
assert.ok(isCatWalk(ballStep().animation));
finishBallStep();
assert.equal(ballStep().native.catchBall,true);
finishBallStep();
finishBallStep();
assert.equal(render().activity,null);

{
  const options = { ...rollingOptions, petSize: 48, toys: [mouse] };
  hookRoom = { ...options, nativeWorld: nativeRoom.buildNativeRoomWorld(options) };
  const world = hookRoom.nativeWorld;
  reportCat(world.home); render();
  const tap = point => { render().chaseSpark(point); render(); advance(0); };
  const first = [1, nativeRoom.FLOOR_Y, 1], second = [-1, nativeRoom.FLOOR_Y, 1];
  tap(first);
  assert.equal(ballStep().gait, 'run');
  finishBallStep();
  const pounce = ballStep();
  assert.equal(pounce.animation, 'playPounce');
  const [x,,z] = pounce.native.path[0], reach = .72 * world.catScale;
  assert.ok(Math.hypot(x + Math.sin(pounce.native.heading) * reach - first[0],
    z + Math.cos(pounce.native.heading) * reach - first[2]) < .01, 'The paws aim at the tap');
  const firstKey = roomActivityStepKey(render().activity);
  render().updateNativeHeight(pounce.native.path[0], .6, firstKey, .4);
  assert.equal(render().sparkCaught.get(), 0, 'The spark stays visible in flight');
  render().updateNativeHeight(pounce.native.path[0], 1.05, firstKey, .70);
  assert.equal(render().sparkCaught.get(), 1, 'The spark disappears beneath the forepaws');
  tap(second);
  assert.equal(render().commandAttention.queuedSparkFor, firstKey);
  assert.equal(ballStep().animation, 'playPounce', 'Finish landing before changing destination');
  finishBallStep(); advance(0);
  assert.equal(render().activity.plan.spark, second);
  assert.equal(render().sparkCaught.get(), 0);
  render().updateNativeHeight(pounce.native.path[0], 1.05, firstKey, .70);
  assert.equal(render().sparkCaught.get(), 0, 'Late reports cannot hide the next target');
  finishBallStep();
  assert.equal(ballStep().animation, 'playPounce');
  finishBallStep();
  assert.equal(ballStep().animation, 'playInvite');
  finishBallStep();
  assert.ok(ballStep().returnHome);
  finishBallStep();
  assert.equal(render().activity, null);
  visibility = { active: true, reduceMotion: true }; render(); tap(first);
  assert.equal(render().activity, null);
  visibility = { active: true, reduceMotion: false }; render();
  render().startActivity('mouseChase', mouse.instanceId); render(); advance(0);
  const liveMouse = world.objects.find(item => item.instanceId === mouse.instanceId);
  const chase = render().activity.plan;
  const firstDart = nativeRoom.prepareNativeStep(chase, chase.steps[0],
    nativeRoom.catScreenPoint(world.home, world), world, nativeRoom.FLOOR_Y, { x: 0, y: 0 });
  const origin = firstDart.native.objectPath[0];
  for (const axis of [0, 2]) {
    assert.ok(Math.abs(origin[axis] - (liveMouse.min[axis] + liveMouse.max[axis]) / 2) < .001,
      'The first mouse dash starts where the toy sits even before the UI position has updated');
  }
  for (let i = 0; i < 4; i++) finishBallStep();
  assert.equal(ballStep().animation, 'playPounce');
  assert.ok(Number.isFinite(ballStep().native.heading));
  finishBallStep();
  assert.ok(ballStep().returnHome);
  assert.ok(nativeRoom.pathLength([ballStep().native.path.at(-1), world.home]) < .01);
  finishBallStep();
  console.log('Verified spark retargeting, landing, mouse catch and return to the saved home.');
}

// Explicit room travel works without placing a door and preserves a resting pose.
enabled = false; render(); advance(0);
visibility = { active: true, reduceMotion: false }; enabled = true; hookRoom = furnished; render();
assert.equal(buildRoomActivity(room, 0, 'roomTravel', 'outside'), null);
render().startActivity('sofaSleep'); render(); advance(0);
let nap = render().activity.plan;
advance(nap.steps.slice(0, 3).reduce((sum, step) => sum + step.durationMs, 0));
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'curlSleep');
render().startActivity('roomTravel', 'bedroom'); render(); advance(0);
const departure = render().activity.plan;
assert.equal(departure.destination, 'bedroom');
assert.equal(departure.steps[0].animation, 'curlUp');
assert.equal(departure.steps[0].reverse, true, 'Wake up before leaving the sofa');
assert.equal(departure.steps[1].animation, 'wakeStretch');
assert.equal(departure.steps[2].animation, 'jumpOff');
assert.equal(departure.steps.at(-1).leavingRoom, true);
assert.equal(roomArrivals.length, 0);
advance(departure.steps.reduce((sum, step) => sum + step.durationMs, 0) - 1);
assert.equal(roomArrivals.length, 0, 'Saved cat location cannot change mid-journey');
advance(1); render();
assert.deepEqual(roomArrivals, ['bedroom']);
assert.equal(render().activity, null);
advance(60_000); render();
assert.deepEqual(roomArrivals, ['bedroom'], 'A departure completes exactly once');
console.log('Verified door-free room travel, getting up and jumping down before departure, and location updates only after walking finishes.');

// A commanded nap remains held while its room is hidden.
enabled = false; render(); advance(0);
hookRoom = { ...furnished, nativeWorld: nativeRoom.buildNativeRoomWorld(furnished) };
reportCat(hookRoom.nativeWorld.home);
enabled = true; render(); render().startActivity('sofaSleep'); render(); advance(0);
for (const step of render().activity.plan.steps) {
  if (step.hold) break;
  completeDynamicStep();
}
const napIndex = render().activity.stepIndex;
assert.equal(render().activity.plan.steps[napIndex].animation, 'curlSleep');
const restingPosition = [petX.get(), petY.get()];
roomVisible = false; render(); advance(60_000); render();
assert.deepEqual([petX.get(), petY.get()], restingPosition);
assert.equal(render().activity.stepIndex, napIndex);
assert.equal(timers.size, 0, 'The hidden cat scene runs no activity timers');
roomVisible = true; render();
assert.equal(render().activity.plan.kind, 'sofaSleep', 'Returning to the room preserves the cat’s commanded nap');
assert.equal(render().activity.stepIndex, napIndex);
console.log('Verified room browsing preserves a commanded nap without running idle or animation timers.');

// Reported left-wall bowl: RN timers can run ahead of the visible cat.
for (const reduced of [false, true]) {
  enabled = false; render(); advance(0);
  const arrivalRoom = { ...room, width: 370, height: 465.666687, petSize: 81, sizeScale: 1.1691666667,
    nativeStepCompletion: true, homeOffset: { x: -.2238806, y: .1212716 },
    decorations: [
      { decorationId: 'plantB', instanceId: 'left-plant', offset: { x: -.761836421, y: -.146691585 }, scale: 2.2 },
      { decorationId: 'sofaA', instanceId: 'left-sofa', offset: { x: .2240544744, y: -.2197699658 }, scale: 1.5 },
      { decorationId: 'bowlBlue', instanceId: 'left-bowl', offset: { x: -.8836587705, y: .1640559605 }, scale: 1.4 },
    ], toys: [] };
  hookRoom = { ...arrivalRoom, nativeWorld: nativeRoom.buildNativeRoomWorld(arrivalRoom) };
  visibility = { active: true, reduceMotion: reduced }; enabled = true; reportCat(hookRoom.nativeWorld.home); render();
  const finishRenderedStep = () => {
    const state = render().activity, step = state.plan.steps[state.stepIndex], key = roomActivityStepKey(state);
    assert.equal(step.native.blocked, false);
    if (reduced && !step.native.awaitCompletion) { advance(600); render(); return; }
    assert.equal(step.native.awaitCompletion, true);
    advance(10_000); render();
    assert.equal(render().activity.stepIndex, state.stepIndex, 'Wall-clock time cannot outrun the renderer');
    render().completeNativeStep(key + ':stale', step.native.path.at(-1)); render();
    assert.equal(render().activity.stepIndex, state.stepIndex, 'Delayed completion from another step is ignored');
    render().completeNativeStep(key, step.native.path.at(-1)); render();
  };
  render().startActivity('sofaSit', 'left-sofa'); render(); advance(0);
  finishRenderedStep(); finishRenderedStep();
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold, true);
  const before = meals;
  interaction++; render().startActivity('bowlEat', 'left-bowl'); render(); advance(0);
  const animations = [];
  for (let i = 0; render().activity && i < 10; i++) {
    const state = render().activity, step = state.plan.steps[state.stepIndex];
    animations.push(reduced ? step.mood : step.animation);
    assert.equal(meals, before + (state.stepIndex > state.plan.steps.findLastIndex(s => s.mood === 'eating') ? 1 : 0), 'Feeding finishes at the bowl, not after the walk home');
    if (step.animation === 'eating') {
      const bowl = hookRoom.nativeWorld.objects.find(o => o.instanceId === 'left-bowl');
      const arrived = step.native.path[0];
      const heading = Math.atan2(bowl.position[0] - arrived[0], bowl.position[2] - arrived[2]);
      assert.ok(Math.abs(Math.hypot(bowl.position[0] - arrived[0], bowl.position[2] - arrived[2])
        - nativeRoom.foodBowlReach(bowl, hookRoom.nativeWorld, heading)) < 1e-5,
        'The meal starts at the exact reachable muzzle position, not a stale reported anchor');
    }
    finishRenderedStep();
  }
  assert.ok(animations.includes('eating'));
  assert.equal(meals, before + 1);
}
console.log('Verified seated-to-eating at the reported left-wall bowl, delayed render frames, exact muzzle arrival, stale-event guards and feeding exactly once with Reduce Motion.');

for (const reduced of [false, true]) {
  enabled = false; render(); advance(0);
  visibility = { active: true, reduceMotion: reduced };
  const entryOptions = { ...room, homeRoomId: 'livingRoom', entry: { id: reduced ? 202 : 201, direction: 1 }, nativeStepCompletion: true };
  hookRoom = { ...entryOptions, nativeWorld: nativeRoom.buildNativeRoomWorld(entryOptions) };
  enabled = true; roomVisible = false; render(); advance(reduced ? 1000 : 0); render();
  if(reduced)assert.equal(render().activity,null,'Reduce Motion retains its visible entry handoff');
  else {
    assert.equal(render().activity.plan.steps[0].enteringRoom,true,'Native entry prepares its first pose while the outgoing room is retained');
    assert.equal(render().activity.plan.steps[0].native.awaitCompletion,false,'A hidden room cannot wait for an active drawing clock');
  }
  roomVisible = true; render();
  const entered = render().activity;
  assert.equal(entered.plan.steps[0].enteringRoom, true);
  assert.equal(entered.plan.steps[0].travelDirection, 1);
  assert.equal(entered.plan.steps[0].native.awaitCompletion, true);
  render().completeNativeStep(roomActivityStepKey(entered), entered.plan.steps[0].native.path.at(-1)); render();
  assert.equal(render().activity, null);
  roomVisible = false; render(); roomVisible = true; render();
  assert.equal(render().activity, null, 'Browsing back does not replay the entry');
  hookRoom = { ...hookRoom }; render();
  assert.equal(render().activity, null, 'A layout refresh does not replay the entry');
}
console.log('Verified entry after sliding, exact rendered completion and no repeated entry on browsing, layout refresh or Reduce Motion.');

for (const reduced of [false,true]) for (const nativeStepCompletion of [false,true]) for (const beforeEntry of [false,true]) {
  enabled=false;render();advance(0);
  visibility={active:true,reduceMotion:reduced};roomVisible=true;
  const layout={...room,width:390,height:420,petSize:80,homeRoomId:'bathroom',nativeStepCompletion,
    entry:{id:300+(reduced?2:0)+(nativeStepCompletion?1:0)+(beforeEntry?4:0),direction:1},
    decorations:[{decorationId:'bathroomBathAni',instanceId:'selected-bath',scale:1.8,offset:{x:0,y:-.2}}]};
  hookRoom={...layout,nativeWorld:nativeRoom.buildNativeRoomWorld(layout)};
  interaction++; // Saving the room arrival also records an interaction.
  enabled=true;roomVisible=!beforeEntry;render();
  if(beforeEntry){render().startActivity('bathWash','selected-bath',interaction);render();roomVisible=true;render();}
  const entry=render().activity;
  assert.equal(entry.plan.steps[entry.stepIndex].enteringRoom,true);
  if(!beforeEntry)render().startActivity('bathWash','selected-bath',interaction);
  render();advance(0);
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].enteringRoom,true,
    'A delivered object action waits for the cat to finish entering');
  const step=entry.plan.steps[entry.stepIndex];
  if(nativeStepCompletion)render().completeNativeStep(roomActivityStepKey(entry),step.native.path.at(-1));
  else advance(reduced?600:step.durationMs);
  render();advance(0);
  const action=render().activity;
  assert.equal(action.plan.kind,'bathWash');
  assert.equal(action.plan.targetInstanceId,'selected-bath');
  assert.equal(action.plan.steps[action.stepIndex].native.blocked,false,'The selected fixture is reachable after entry');
}
console.log('Verified queued object actions start after room entry, retain the selected fixture, and survive arrival interactions in 3D, Simple graphics and Reduce Motion.');

const chair = { decorationId: 'chairRockingOak', instanceId: 'rocker', offset: { x: .1, y: .15 } };
const chairOptions = { ...room, decorations: [chair] };
const chairSizes = load('@/constants/decoration-variants');
const chairPlacement = load('@/utils/room-placement');
assert.equal(chairSizes.getPlacedDecorationScale(chair), 1.4, 'Legacy chairs with no saved scale retain their original size');
const storeChairScale = chairSizes.getDecorationDefaultPlacementScale('chairRockingOak');
assert.equal(storeChairScale, 1.2, 'New rocking chairs use the calibrated store size');
for (const scale of [undefined, .7, 1, storeChairScale, 1.4, 2.2]) {
  const normalized = chairPlacement.normalizePlacedDecorations([{ ...chair, scale }])[0];
  assert.equal(chairSizes.getPlacedDecorationScale(normalized), scale ?? 1.4, 'Save/load preserves explicitly adjusted chair sizes');
  assert.equal(chairSizes.getPlacedDecorationScale(chairPlacement.updatePlacedDecorationScaleByInstance([chair], 'rocker', scale ?? 1.4)[0]), scale ?? 1.4);
}
for (const options of [chairOptions, { ...room, decorations: [{ ...chair, scale: storeChairScale }] }]) {
  for (const kind of ['sofaSit', 'sofaSleep']) {
    const plan = buildRoomActivity(options, 0, kind, 'rocker');
    assert.equal(plan.targetInstanceId, 'rocker');
    assert.equal(plan.steps[1].animation, 'jumpOn');
    assert.ok(plan.steps.some(s => s.hold && s.animation === (kind === 'sofaSit' ? 'sit' : 'curlSleep')));
    const index = plan.steps.findIndex(s => s.hold);
    const exit = buildRoomReturn(options, plan, index, plan.steps[index].position);
    assert.ok(exit.steps.some(s => s.animation === 'jumpOff'), 'A chair command can be cancelled with a safe jump down');
  }
}
console.log('Verified rocking-chair defaults, explicit size persistence, sit/sleep commands and jump-off cancellation.');

// A parent acknowledging a delivered command can refresh room options before
// its zero-delay start callback runs, while the previous sofa pose still exists.
enabled=false;render();advance(0);
visibility={active:true,reduceMotion:false};roomVisible=true;
const chairTransferRoom={...furnished,width:390,height:420,petSize:80,sizeScale:1.15,nativeStepCompletion:true,
  decorations:[{...sofa,offset:{x:.35,y:-.35}},{...chair,offset:{x:-.45,y:-.1}}],entry:{id:900,direction:1}};
hookRoom={...chairTransferRoom,nativeWorld:nativeRoom.buildNativeRoomWorld(chairTransferRoom)};
enabled=true;render();
const finishTransferStep=()=>{const state=render().activity,step=state.plan.steps[state.stepIndex];
  assert.equal(step.native.blocked,false,'The sofa/chair route is reachable');
  render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));render();};
render().startActivity('sofaSleep','sofa',interaction);render();
finishTransferStep();
hookRoom={...hookRoom};render();advance(0);
assert.equal(render().activity.plan.targetInstanceId,'sofa','The arrival command also survives its acknowledgment refresh');
for(let i=0;!render().activity.plan.steps[render().activity.stepIndex].hold&&i<8;i++)finishTransferStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation,'curlSleep');
render().startActivity('sofaSit','rocker',interaction);render();
hookRoom={...hookRoom};render();advance(0);
assert.equal(render().activity.plan.targetInstanceId,'rocker',
  'Acknowledging the chair command must start it instead of resuming the old sofa pose');
assert.equal(render().activity.plan.steps[0].reverse,true,'Wake up on the sofa before changing seats');
for(let i=0;!render().activity.plan.steps[render().activity.stepIndex].hold&&i<8;i++)finishTransferStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation,'sit');
assert.ok(nativeRoom.pathLength([render().activity.plan.steps[render().activity.stepIndex].native.path[0],
  hookRoom.nativeWorld.objects.find(object=>object.instanceId==='rocker').seat])<1e-6,
  'The cat reaches the actual rocking-chair seat');
render().startActivity('sofaSit','sofa',interaction);render();
for(let i=0;i<3;i++){hookRoom={...hookRoom};render();}
advance(0);
assert.equal(render().activity.plan.targetInstanceId,'sofa','Repeated refreshes also retain the next sofa command');
for(let i=0;!render().activity.plan.steps[render().activity.stepIndex].hold&&i<8;i++)finishTransferStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation,'sit');
console.log('Verified room entry, held sofa sleep, queued chair sitting, actual chair arrival and repeated sofa/chair commands through acknowledgment refreshes.');
for (const [decorationId, customScale] of [['windowOakWide',1.6],['kitchenFridge',1.5]]) {
  for (const scale of [1,customScale]) {
    const placement = { decorationId, instanceId:'existing-custom', offset:{x:.1,y:-.2}, scale };
    assert.equal(chairSizes.getPlacedDecorationScale(chairPlacement.normalizePlacedDecorations([placement])[0]),scale,
      'Chair defaults cannot change an existing window or fridge scale');
  }
}

for (const [decorationId, kind, action] of [['bathroomBathAni','bathWash','wash'],['bathroomShowerCabin','showerWash','wash'],['bathroomWcAni','toiletUse','use']]) for (const reduced of [false,true]) {
  const mealsBeforeBathroom=meals;
  enabled=false;render();advance(0);
  visibility={active:true,reduceMotion:reduced};roomVisible=true;
  const layout={...room,petSize:80,decorations:[{decorationId,instanceId:'fixture',scale:decorationId==='bathroomWcAni'?1.3:1.8,offset:{x:0,y:-.2}}]};
  hookRoom={...layout,nativeWorld:nativeRoom.buildNativeRoomWorld(layout),nativeStepCompletion:true};
  enabled=true;reportCat(hookRoom.nativeWorld.home);render();
  render().startActivity(kind,'fixture');render();advance(0);
  const finish=()=>{const state=render().activity,step=state.plan.steps[state.stepIndex];
    assert.equal(step.native.blocked,false);render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));render();};
  for(let i=0;render().activity.plan.steps[render().activity.stepIndex].bathroomPhase!==action&&i<4;i++)finish();
  let state=render().activity;
  assert.equal(state.plan.steps[state.stepIndex].bathroomPhase,action);
  visibility={...visibility,active:false};render();advance(20_000);
  assert.equal(render().activity.stepIndex,state.stepIndex,'A paused wash stays in the fixture');
  visibility={...visibility,active:true};render();
  render().returnHome();render();advance(0);
  state=render().activity;
  assert.equal(state.plan.kind,'returnHome');
  assert.equal(state.plan.steps[state.stepIndex].bathroomPhase,'exit','An interrupted wash gets out before walking home');
  finish();
  if(kind==='toiletUse') {
    const close=render().activity;
    assert.equal(close.plan.steps[close.stepIndex].bathroomPhase,'close','An interrupted toilet visit closes the lid after getting off');
    finish();
  }
  finish();assert.equal(render().activity,null);
  assert.equal(meals,mealsBeforeBathroom,'Bathroom actions never dispatch feeding');
}
console.log('Verified bath, shower and toilet commands, rendered completion, pause/resume and safe cancellation with Reduce Motion.');

for (const [decorationId, kind, action] of [['bathroomBathAni','bathWash','wash'],['bathroomShowerCabin','showerWash','wash'],['bathroomWcAni','toiletUse','use']]) {
  enabled=false;render();advance(0);visibility={active:true,reduceMotion:false};roomVisible=true;
  const layout={...room,petSize:80,decorations:[{decorationId,instanceId:'fixture',offset:{x:0,y:-.2}}]};
  hookRoom={...layout,nativeWorld:nativeRoom.buildNativeRoomWorld(layout),nativeStepCompletion:false};
  enabled=true;reportCat(hookRoom.nativeWorld.home);render();render().startActivity(kind,'fixture');render();advance(0);
  let reachedFixture=false;
  for(let i=0;render().activity&&i<10;i++) {
    const state=render().activity,step=state.plan.steps[state.stepIndex];
    assert.equal(step.native.blocked,false);
    assert.equal(step.native.awaitCompletion,false,'Simple graphics use the fallback clock');
    assert.ok(Math.hypot(petX.get()-step.position.x,petY.get()-step.position.y)<1e-6,'Fallback graphics move the cat to the prepared fixture position');
    if(step.bathroomPhase===action) {
      reachedFixture=true;
      assert.ok(nativeRoom.pathLength([step.native.path[0],hookRoom.nativeWorld.objects[0].bathroom.contact])<1e-6,'Fallback washing keeps the raised basin or seat height');
    }
    advance(step.durationMs);render();
  }
  assert.equal(reachedFixture,true);assert.equal(render().activity,null);
}
console.log('Verified bathroom entry, washing, use and exit also progress and preserve height in Simple graphics.');

// Decoration stops on the floor and only performs the necessary perch exit.
enabled=false;render();advance(0);hookRoom=furnished;enabled=true;render();
render().startActivity('sofaSleep');render();advance(0);
let editingPlan=render().activity.plan;
advance(editingPlan.steps.slice(0,3).reduce((sum,step)=>sum+step.durationMs,0));render();
render().stopActivity();render();advance(0);
editingPlan=render().activity.plan;
assert.equal(editingPlan.stopForEditing,true);
assert.ok(editingPlan.steps.some(step=>step.animation==='jumpOff'));
assert.ok(editingPlan.steps.every(step=>!step.returnHome),'Editing only gets off the furniture, with no floor journey home');
advance(editingPlan.steps.reduce((sum,step)=>sum+step.durationMs,0));render();
assert.equal(render().activity,null);
assert.equal(timers.size,0,'Editing does not schedule another idle animation');
console.log('Verified decoration exits furniture safely and stops without a walk home or another idle activity.');

// Time-of-day choices must depend on the clock, rather than furniture count.
const livelyRoom = { ...furnished, toys: [ball, mouse] };
const daytimePlans = Array.from({ length: 20 }, (_, turn) => buildRoomActivity({ ...livelyRoom, period: 'day' }, turn));
const nighttimePlans = Array.from({ length: 20 }, (_, turn) => buildRoomActivity({ ...livelyRoom, period: 'night' }, turn));
assert.equal(daytimePlans.filter(plan => ['toyPlay', 'mouseChase', 'wander'].includes(plan.kind)).length, 16);
assert.equal(nighttimePlans.filter(plan => plan.kind === 'sofaSleep').length, 16);
assert.ok(nighttimePlans[0].steps.find(step => step.animation === 'curlSleep').durationMs > sleep.steps.find(step => step.animation === 'curlSleep').durationMs);
assert.equal(roomIdleDelay({ ...room, period: 'day' }), 12_000);
assert.equal(roomIdleDelay({ ...room, period: 'night' }), 30_000);
assert.equal(buildRoomActivity({ ...room, period: 'day' }, 0).kind, 'wander', 'An empty room still permits exploration');
assert.equal(buildRoomActivity({ ...livelyRoom, period: 'night', hungry: true }, 0), null);
assert.equal(buildRoomActivity({ ...livelyRoom, period: 'night', asleep: true }, 4).kind, 'sofaSleep');
assert.equal(buildRoomActivity({ ...room, period: 'night', asleep: true }, 0), null, 'Floor sleep is undisturbed when no seat exists');
for (const period of ['day', 'night']) {
  const explicit = buildRoomActivity({ ...livelyRoom, period }, 0, 'sofaSleep', sofa.instanceId);
  assert.equal(explicit.ambientPeriod, undefined, 'Explicit commands do not inherit automatic wake-up policy');
  assert.equal(explicit.steps.find(step => step.animation === 'curlSleep').hold, true);
  assert.equal(buildRoomActivity({ ...livelyRoom, period, asleep: true }, 0, 'toyPlay', ball.instanceId).kind, 'toyPlay');
}
// Exploration uses the same obstacle-aware native floor path as commands.
const explorationLayout = { ...furnished, petSize: 80, period: 'day' };
const explorationWorld = nativeRoom.buildNativeRoomWorld(explorationLayout);
const exploration = buildRoomActivity({ ...explorationLayout, nativeWorld: explorationWorld }, 0);
let exploringPosition = explorationWorld.home;
for (const step of exploration.steps) {
  const prepared = nativeRoom.prepareNativeStep(exploration, step, nativeRoom.catScreenPoint(exploringPosition, explorationWorld), explorationWorld, nativeRoom.FLOOR_Y);
  assert.equal(prepared.native.blocked, false);
  for (let i = 1; i < prepared.native.path.length; i++) {
    const a = prepared.native.path[i - 1], b = prepared.native.path[i];
    for (let sample = 0; sample <= 20; sample++) {
      const t = sample / 20;
      assert.equal(nativeRoom.isFree([a[0] + (b[0] - a[0]) * t, nativeRoom.FLOOR_Y, a[2] + (b[2] - a[2]) * t], explorationWorld), true, 'Daytime walking keeps cat clearance from the sofa');
    }
  }
  exploringPosition = prepared.native.path.at(-1);
}
console.log('Verified daytime play/exploration, longer and more frequent night naps, empty rooms, hunger priority, explicit commands and native obstacle avoidance.');

function resetClockRoom(period) {
  slots.forEach(value => value?.cleanup?.()); slots.length = 0; timers.clear();
  visibility = { active: true, reduceMotion: false }; roomVisible = true; enabled = true;
  const layout = { ...furnished, petSize: 80, period };
  hookRoom = { ...layout, nativeWorld: nativeRoom.buildNativeRoomWorld(layout), nativeStepCompletion: true };
  render(); reportCat(hookRoom.nativeWorld.home); render();
}
function finishClockStep() {
  const state = render().activity, step = state.plan.steps[state.stepIndex];
  assert.equal(step.native.blocked, false);
  render().completeNativeStep(roomActivityStepKey(state), step.native.path.at(-1)); render();
}
resetClockRoom('night');
advance(30_000); render();
assert.equal(render().activity.plan.kind, 'sofaSleep');
for (let i = 0; i < 3; i++) finishClockStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'curlSleep');
roomVisible = false; render(); advance(60_000);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'curlSleep', 'A night nap continues for its normal duration while hidden');
roomVisible = true; render();
hookRoom = { ...hookRoom, period: 'morning' }; render(); render(); advance(0);
assert.equal(render().activity.plan.kind, 'returnHome');
assert.equal(render().activity.plan.steps[0].animation, 'curlUp', 'Dawn uncurls the cat before leaving the sofa');
finishClockStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'wakeStretch');
finishClockStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOff');
finishClockStep(); finishClockStep();
assert.equal(render().activity, null);
advance(12_700); render();
assert.ok(['wander','sofaSit'].includes(render().activity.plan.kind), 'Morning resumes floor or furniture exploration');

resetClockRoom('night'); render().startActivity('sofaSleep', sofa.instanceId); render(); advance(0);
for (let i = 0; i < 3; i++) finishClockStep();
hookRoom = { ...hookRoom, period: 'day' }; render(); render(); advance(0);
assert.equal(render().activity.plan.kind, 'sofaSleep');
assert.equal(render().activity.plan.steps[render().activity.stepIndex].hold, true, 'Dawn preserves a deliberate sleep command');

resetClockRoom('night'); advance(30_000); render(); finishClockStep();
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOn');
hookRoom = { ...hookRoom, period: 'day' }; render(); render(); advance(0);
assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation, 'jumpOn', 'Dawn cannot interrupt an airborne cat');
finishClockStep(); render(); advance(0);
assert.equal(render().activity.plan.kind, 'returnHome');
assert.equal(render().activity.plan.steps[0].animation, 'jumpOff', 'The landed cat gets back down before exploring');
resetClockRoom('day'); visibility = { active: true, reduceMotion: true }; render(); advance(60_000);
assert.equal(render().activity, null, 'Clock-driven exploration respects Reduce Motion');
console.log('Verified native night nap arrival, safe dawn departure, morning activity, preserved commands, airborne dawn transitions and Reduce Motion.');

for (const reduced of [false,true]) for (const hideAt of ['hidden','command','walking','eating']) {
  roomVisible=true;enabled=false;render();advance(0);
  visibility={active:true,reduceMotion:reduced};
  const offscreenRoom={...mealRoom,nativeStepCompletion:true};
  hookRoom={...offscreenRoom,nativeWorld:nativeRoom.buildNativeRoomWorld(offscreenRoom)};
  enabled=true;reportCat(hookRoom.nativeWorld.home);render();
  const before=meals;
  const beforeBites=bites;
  if(hideAt==='hidden'){roomVisible=false;render();}
  interaction++;render().startActivity('bowlEat',foodBowl.instanceId,interaction);render();
  if(hideAt!=='command'&&hideAt!=='hidden') {
    advance(0);render();
    if(hideAt==='eating') {
      const state=render().activity,step=state.plan.steps[state.stepIndex];
      if(reduced)advance(600);
      else render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));
      render();
      assert.equal(render().activity.plan.steps[render().activity.stepIndex].mood,'eating');
      if(reduced)advance(241);
      else {
        const eating=render().activity;
        render().updateNativeHeight(eating.plan.steps[eating.stepIndex].native.path.at(-1),3.21,roomActivityStepKey(eating));
      }
      render();assert.equal(bites,beforeBites+2);
    }
  }
  roomVisible=false;render();advance(0);render();
  // Frequent layout/context renders must not restart a hidden meal's deadline.
  for(let i=0;i<50;i++){advance(1000);hookRoom={...hookRoom};render();}
  assert.equal(meals,before+(hideAt==='hidden'?1:0),`Only an already hidden command completes after ${hideAt}`);
  assert.equal(bites,beforeBites+(hideAt==='hidden'?5:hideAt==='eating'?2:0),'Room changes preserve only already eaten bites');
  assert.equal(render().activity,null);
  assert.equal(timers.size,0,'A completed hidden meal leaves no idle scheduler running');
  roomVisible=true;render();advance(0);render();
  advance(20000);render();assert.equal(meals,before+(hideAt==='hidden'?1:0),'Returning cannot award the meal again');
}
console.log('Verified hidden timer meals, stable deadlines, and interruption when browsing away before or during eating.');

roomVisible=true;enabled=false;render();advance(0);
visibility={active:true,reduceMotion:false};
const returningMealRoom={...mealRoom,nativeStepCompletion:true};
hookRoom={...returningMealRoom,nativeWorld:nativeRoom.buildNativeRoomWorld(returningMealRoom)};
enabled=true;reportCat(hookRoom.nativeWorld.home);render();roomVisible=false;render();
const beforeReturnMeal=meals;
interaction++;render().startActivity('bowlEat',foodBowl.instanceId,interaction);render();advance(0);render();
advance(100);render();
roomVisible=true;render();
for(let i=0;i<10&&render().activity;i++) {
  const state=render().activity,step=state.plan.steps[state.stepIndex];
  assert.equal(step.native.awaitCompletion,true);
  render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));render();
}
assert.equal(meals,beforeReturnMeal+1);
advance(20000);render();assert.equal(meals,beforeReturnMeal+1);
console.log('Verified returning mid-meal restores rendered step completion and awards feeding once.');

// Play continues while hidden, including a command queued before walking begins.
for(const reduced of [false,true])for(const hideAt of ['command','walking','playing']) {
  roomVisible=true;enabled=false;render();advance(0);
  visibility={active:true,reduceMotion:reduced};
  const playOptions={...room,hungry:false,toys:[ball],nativeStepCompletion:true};
  hookRoom={...playOptions,nativeWorld:nativeRoom.buildNativeRoomWorld(playOptions)};
  enabled=true;reportCat(hookRoom.nativeWorld.home);render();
  const before=activityCompletions.filter(c=>c.kind==='toyPlay').length;
  interaction++;render().startActivity('toyPlay',ball.instanceId,interaction);render();
  if(hideAt!=='command') {
    advance(0);render();
    if(hideAt==='playing') {
      const state=render().activity,step=state.plan.steps[state.stepIndex];
      render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));render();
      assert.equal(render().activity.plan.steps[render().activity.stepIndex].mood,'playBall');
    }
  }
  roomVisible=false;render();advance(0);render();
  interaction++;render(); // A tap in the other room cannot stop play.
  for(let i=0;i<60;i++){advance(1000);hookRoom={...hookRoom};render();}
  const completed=activityCompletions.filter(c=>c.kind==='toyPlay');
  assert.equal(completed.length,before+1,`Hidden ${hideAt} play completes once`);
  assert.equal(completed.at(-1).id,ball.instanceId);
  assert.equal(render().activity,null);assert.equal(timers.size,0);
  roomVisible=true;render();advance(0);render();
  assert.equal(activityCompletions.filter(c=>c.kind==='toyPlay').length,before+1,'Returning cannot repeat the reward');
}

// Starting sleep then immediately browsing still reaches the seat and stays asleep.
for(const reduced of [false,true]) {
  roomVisible=true;enabled=false;render();advance(0);
  visibility={active:true,reduceMotion:reduced};
  hookRoom={...furnished,nativeWorld:nativeRoom.buildNativeRoomWorld(furnished),nativeStepCompletion:true};
  enabled=true;reportCat(hookRoom.nativeWorld.home);render();
  interaction++;render().startActivity('sofaSleep',undefined,interaction);render();
  roomVisible=false;render();advance(0);render();
  for(let i=0;i<120;i++){advance(1000);hookRoom={...hookRoom};render();}
  const state=render().activity;
  assert.equal(state.plan.kind,'sofaSleep');
  assert.equal(state.plan.steps[state.stepIndex].mood,'sleeping');
  assert.equal(state.plan.steps[state.stepIndex].hold,true);
  interaction++;render();advance(60000);render();
  assert.equal(render().activity.plan.kind,'sofaSleep','Actions in other rooms do not wake the cat');
  assert.equal(timers.size,0,'Held sleep requires no repeated offscreen animation work');
  roomVisible=true;render();
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].mood,'sleeping');
}
console.log('Verified pending commands, walking and playing finish offscreen once, sleep reaches and holds its seat, and interactions in other rooms do not interrupt the cat.');

const kitchenBase={...room,width:390,height:420,petSize:80,sizeScale:1.15,
  homeOffset:{x:0,y:.35},nativeStepCompletion:true,toys:[],decorations:[]};
const kitchenChairs=['Windsor','Mint','Upholstered','Bistro'].map(name=>'kitchenChair'+name);
const kitchenIslands=['kitchenIsland',...['White','Sage','Navy','Charcoal'].map(name=>'kitchenModernIsland'+name)];
function kitchenRoom(modelId,extra={}) {
  const options={...kitchenBase,decorations:[{decorationId:modelId,instanceId:'kitchen-target',offset:{x:0,y:0},...extra}]};
  return {...options,nativeWorld:nativeRoom.buildNativeRoomWorld(options)};
}
function prepareKitchenPlan(options,kind) {
  let plan=buildRoomActivity(options,0,kind,'kitchen-target');
  assert.ok(plan,kind+' is available on the chosen furnishing');
  let position=options.nativeWorld.home;
  for(let i=0;i<plan.steps.length;i++) {
    const step=nativeRoom.prepareNativeStep(plan,plan.steps[i],nativeRoom.catScreenPoint(position,options.nativeWorld),options.nativeWorld,position[1]);
    assert.equal(step.native.blocked,false,`${kind}/${options.decorations[0].decorationId}/${i}/${step.animation} remains reachable`);
    plan={...plan,steps:plan.steps.map((s,j)=>i===j?step:s)};
    position=step.native.path.at(-1);
    if(step.hold)return {plan,step,position};
  }
  assert.fail('Kitchen commands must hold their final pose');
}
for(const modelId of [...kitchenChairs,...kitchenIslands])for(const rotationDegrees of [0,90,180,270]) {
  const kind=kitchenChairs.includes(modelId)?'chairNap':'islandSit';
  const options=kitchenRoom(modelId,{rotationDegrees});
  const {plan,step,position}=prepareKitchenPlan(options,kind);
  assert.equal(step.animation,kind==='chairNap'?'curlSleep':'sit');
  assert.ok(position[1]>nativeRoom.FLOOR_Y+.15,'Paws rest on the actual seat or worktop');
  const exit=buildRoomReturn(options,plan,plan.steps.indexOf(step),step.position);
  assert.ok(exit.steps.some(s=>s.animation==='jumpOff'),'Every kitchen perch has a safe departure');
  assert.ok(exit.steps.every(s=>s.kitchenNavigation),'Departure retains the passage clearance used to arrive');
  assert.equal(buildRoomActivity(options,0,kind,'removed'),null,'Commands cannot silently use another instance');
}
for(const modelId of ['kitchenFridge',...['White','Sage','Navy','Charcoal'].map(name=>'kitchenModernFridge'+name)]) {
  assert.equal(buildRoomActivity(kitchenRoom(modelId),0,'fridgeInvestigate','kitchen-target'),null,'Closed fridges cannot be investigated');
  for(const fridgeOpen of [true,'ajar'])for(const fridgeHingeSide of ['left','right'])for(const rotationDegrees of [0,90,180,270])for(const scale of [.8,1.1]) {
    const options=kitchenRoom(modelId,{fridgeOpen,fridgeHingeSide,rotationDegrees,scale});
    const {plan,step,position}=prepareKitchenPlan(options,'fridgeInvestigate');
    assert.equal(step.animation,'idle2');assert.equal(position[1],nativeRoom.FLOOR_Y);
    assert.ok(Number.isFinite(step.native.heading),'The cat faces the open fridge');
    // Check the real panel at every five degrees, independently of the swept-sector solver.
    const fridge=options.nativeWorld.objects[0],retro=modelId==='kitchenFridge';
    const latch=fridgeHingeSide==='left'?1:-1,halfWidth=retro?.51:.585,front=retro?.46:.55;
    const clearance=.55*options.nativeWorld.catScale;
    const checkPoint=point=>{
      const dx=(point[0]-fridge.position[0])/fridge.scale,dz=(point[2]-fridge.position[2])/fridge.scale;
      const x=Math.cos(fridge.heading)*dx-Math.sin(fridge.heading)*dz;
      const z=Math.sin(fridge.heading)*dx+Math.cos(fridge.heading)*dz;
      for(let degrees=0;degrees<=85;degrees+=5){
        const angle=degrees*Math.PI/180,u=latch*Math.cos(angle),v=Math.sin(angle);
        const along=Math.max(0,Math.min(halfWidth*2,(x+latch*halfWidth)*u+(z-front)*v));
        const gap=Math.hypot(x+latch*halfWidth-along*u,z-front-along*v)*fridge.scale;
        assert.ok(gap>=clearance+.06*fridge.scale,`${modelId}/${fridgeHingeSide}/${rotationDegrees}: the cat stays outside the moving door at ${degrees} degrees`);
      }
    };
    const exit=buildRoomReturn(options,plan,plan.steps.indexOf(step),step.position);
    const departure=nativeRoom.prepareNativeStep(exit,exit.steps[0],step.position,options.nativeWorld,position[1]);
    assert.equal(departure.native.blocked,false);
    for(const travel of [...plan.steps.filter(s=>s.native&&!s.native.jump),departure]){
      const path=travel.native.path;
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],samples=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.02));
        for(let j=0;j<=samples;j++)checkPoint(a.map((v,k)=>v+(b[k]-v)*j/samples));
      }
    }
    checkPoint(position);
  }
}
// This saved kitchen leaves room around the island, but all six original
// fridge approach points overlap the island or tucked dining chairs.
for (const height of [365, 380, 395]) {
  const fixture = JSON.parse(fs.readFileSync('scripts/fixtures/crowded-kitchen.json', 'utf8'));
  const options = { ...kitchenBase, ...fixture, width: 370, height,
    homeOffset: { x: 0, y: .12 },
    petSize: 81 + 1 / 3, sizeScale: (101 + 2 / 3) / 100 * 1.15,
    decorations: fixture.decorations.map(item => item.instanceId === 'kitchen-6' ? { ...item, fridgeOpen: true } : item) };
  const world = nativeRoom.buildNativeRoomWorld(options);
  options.nativeWorld = world;
  let plan = buildRoomActivity(options, 0, 'fridgeInvestigate', 'kitchen-6');
  let position = world.home;
  const island = world.objects.find(object => object.instanceId === 'kitchen-7');
  const clearanceWorld = { ...world, radius: .55 * world.catScale, kitchenNavigation: true, fridgeDoorClearance: 'kitchen-6' };
  const checkTravel = step => {
    assert.equal(step.native.blocked, false, `The fridge is reachable around the island at viewport height ${height}`);
    assert.ok(!step.native.legs?.some(leg => leg.kind === 'hop'), 'The detour stays on the floor');
    for (let i = 1; i < step.native.path.length; i++) {
      const a = step.native.path[i - 1], b = step.native.path[i];
      const samples = Math.max(1, Math.ceil(nativeRoom.pathLength([a, b]) / .01));
      for (let j = 0; j <= samples; j++) {
        const point = a.map((value, axis) => value + (b[axis] - value) * j / samples);
        assert.ok(nativeRoom.isFree(point, clearanceWorld), 'The entire detour clears furniture and the moving door');
      }
    }
  };
  for (let i = 0; i < 2; i++) {
    const step = nativeRoom.prepareNativeStep(plan, plan.steps[i], nativeRoom.catScreenPoint(position, world), world, position[1]);
    checkTravel(step);
    if (i === 0) {
      assert.ok(nativeRoom.pathLength([step.native.path[0], position]) < .001, 'The detour never relocates the cat');
      assert.ok(step.native.path.some(point => point[2] > island.max[2] + clearanceWorld.radius), 'Walk around the far end of the island');
      assert.ok(step.native.path.at(-1)[0] < island.min[0] - clearanceWorld.radius, 'Reach the hinge-side approach');
    }
    position = step.native.path.at(-1);
    plan = { ...plan, steps: plan.steps.map((value, index) => index === i ? step : value) };
  }
  const exit = buildRoomReturn(options, plan, 1, nativeRoom.catScreenPoint(position, world));
  checkTravel(nativeRoom.prepareNativeStep(exit, exit.steps[0], nativeRoom.catScreenPoint(position, world), world, position[1]));
}
console.log('Verified the saved kitchen fridge detour around the island, held investigation and return with full door-swing clearance.');

// Move fixture meshes together to make a countertop beneath either wall's window.
function moveFixture(object,position) {
  const shift=position.map((v,i)=>v-object.position[i]),move=p=>p.map((v,i)=>v+shift[i]);
  return {...object,position,min:move(object.min),max:move(object.max),seat:object.seat&&move(object.seat),approach:object.approach&&move(object.approach),
    collisionBoxes:object.collisionBoxes?.map(box=>({min:move(box.min),max:move(box.max)}))};
}
function windowKitchen(wallFlipped=false,withCounter=true) {
  const options={...kitchenBase,decorations:[{decorationId:'windowPlain',instanceId:'kitchen-target',offset:{x:0,y:-.35},wallFlipped},
    ...(withCounter?[{decorationId:'kitchenModernCounterNavy',instanceId:'counter',offset:{x:0,y:-.15},rotationDegrees:wallFlipped?90:0}]:[])]};
  const world=nativeRoom.buildNativeRoomWorld(options);
  world.objects=world.objects.map(o=>moveFixture(o,o.instanceId==='kitchen-target'
    ?wallFlipped?[-2.25,.7,0]:[0,.7,-2.25]:wallFlipped?[-1.8,nativeRoom.FLOOR_Y,0]:[0,nativeRoom.FLOOR_Y,-1.8]));
  world.home=[0,nativeRoom.FLOOR_Y,1.5];
  return {...options,nativeWorld:world};
}
// A mixer covering the middle of the island must leave the cat at a clear end.
const occupiedIsland=kitchenRoom('kitchenModernIslandNavy');
const islandObject=occupiedIsland.nativeWorld.objects[0];
const islandTop=islandObject.position[1]+1.23*islandObject.scale;
const mixerWorld=nativeRoom.buildNativeRoomWorld({...kitchenBase,decorations:[{decorationId:'kitchenMixerStand',instanceId:'mixer',offset:{x:0,y:0}}]});
occupiedIsland.nativeWorld.objects.push(moveFixture(mixerWorld.objects[0],[islandObject.position[0],islandTop,islandObject.position[2]]));
const clearIsland=prepareKitchenPlan(occupiedIsland,'islandSit');
assert.ok(Math.hypot(clearIsland.position[0]-islandObject.position[0],clearIsland.position[2]-islandObject.position[2])>.15,'The cat avoids a mixer in the centre');
const fullIsland={...occupiedIsland,nativeWorld:{...occupiedIsland.nativeWorld,objects:[...occupiedIsland.nativeWorld.objects,
  {instanceId:'cover',modelId:'kitchenMixerStand',position:[0,islandTop,0],min:[-2,islandTop,-2],max:[2,islandTop+1,2],solid:true,movable:false}]}};
const fullPlan=buildRoomActivity(fullIsland,0,'islandSit','kitchen-target');
const rejectedIsland=nativeRoom.prepareNativeStep(fullPlan,fullPlan.steps[0],nativeRoom.catScreenPoint(fullIsland.nativeWorld.home,fullIsland.nativeWorld),fullIsland.nativeWorld,nativeRoom.FLOOR_Y);
assert.equal(rejectedIsland.native.blocked,true,'A completely occupied countertop cannot become a resting perch');
const sideChair=kitchenRoom('kitchenChairUpholstered');
const chairSeat=sideChair.nativeWorld.objects[0].seat;
sideChair.nativeWorld.objects.push({instanceId:'front-unit',modelId:'kitchenModernCounterNavy',position:[0,nativeRoom.FLOOR_Y,1],
  min:[chairSeat[0]-.3,nativeRoom.FLOOR_Y,chairSeat[2]+.55],max:[chairSeat[0]+.3,2,chairSeat[2]+1.6],solid:true,movable:false});
const sideNap=prepareKitchenPlan(sideChair,'chairNap');
assert.ok(Math.abs(sideNap.step.seatApproach[0]-chairSeat[0])>.1,'A blocked front approach uses a clear side of the dining chair');
const blockedChair={...sideChair,nativeWorld:{...sideChair.nativeWorld,objects:[...sideChair.nativeWorld.objects,
  {instanceId:'seat-cover',modelId:'kitchenModernCounterNavy',position:chairSeat,min:[chairSeat[0]-1,chairSeat[1],chairSeat[2]-1],
    max:[chairSeat[0]+1,chairSeat[1]+1,chairSeat[2]+1],solid:true,movable:false}]}};
const blockedNap=buildRoomActivity(blockedChair,0,'chairNap','kitchen-target');
assert.equal(nativeRoom.prepareNativeStep(blockedNap,blockedNap.steps[0],nativeRoom.catScreenPoint(blockedChair.nativeWorld.home,blockedChair.nativeWorld),
  blockedChair.nativeWorld,nativeRoom.FLOOR_Y).native.blocked,true,'A table obstructing the nap pose cannot be ignored to force a landing');
for(const flipped of [false,true])for(const counter of [false,true]) {
  const options=windowKitchen(flipped,counter),{plan,step,position}=prepareKitchenPlan(options,'windowWatch');
  assert.equal(step.animation,'blinkSit');assert.ok(Number.isFinite(step.native.heading));
  assert.equal(step.native.watchingWindow, 'kitchen-target');
  assert.equal(Boolean(plan.sofaApproach),counter,'A clear countertop is used instead of the sill; absent counters use the floor');
  assert.equal(step.targetInstanceId,counter?'counter':undefined);
  assert.ok(counter?position[1]>nativeRoom.FLOOR_Y+.2:position[1]===nativeRoom.FLOOR_Y);
  if(counter) {
    const fresh=buildRoomActivity(options,0,'windowWatch','kitchen-target');
    const routed=routeToSofa(options,fresh,nativeRoom.catScreenPoint(options.nativeWorld.home,options.nativeWorld));
    assert.equal(routed.steps[0].targetInstanceId,'counter','Routing a window command preserves the support furnishing, not the window as a floor target');
    assert.deepEqual(routed.steps[0].seatPosition,fresh.steps[0].seatPosition);
    const arrival=nativeRoom.prepareNativeStep(routed,routed.steps[0],nativeRoom.catScreenPoint(options.nativeWorld.home,options.nativeWorld),options.nativeWorld,nativeRoom.FLOOR_Y);
    assert.equal(arrival.native.blocked,false);
    assert.ok(nativeRoom.hasNativeArrived(arrival.native.path.at(-1),fresh.steps[0].seatApproach));
  }
}
console.log('Verified all dining chairs and islands at four headings, both fridge openings/hinges, and window watching on either wall with countertop and floor positions.');

const kitchenCases=[['chairNap',()=>kitchenRoom('kitchenChairUpholstered')],['islandSit',()=>kitchenRoom('kitchenModernIslandNavy')],
  ['windowWatch',()=>windowKitchen()],['fridgeInvestigate',()=>kitchenRoom('kitchenModernFridgeNavy',{fridgeOpen:'ajar'})]];
for(const [kind,makeRoom] of kitchenCases)for(const reduced of [false,true])for(const hideAt of ['command','walking','held']) {
  roomVisible=true;enabled=false;render();advance(0);
  visibility={active:true,reduceMotion:reduced};hookRoom=makeRoom();
  enabled=true;reportCat(hookRoom.nativeWorld.home);render();
  interaction++;render().startActivity(kind,'kitchen-target',interaction);render();
  if(hideAt!=='command'){advance(0);render();}
  if(hideAt==='held')for(let i=0;i<8&&!render().activity.plan.steps[render().activity.stepIndex].hold;i++) {
    const state=render().activity,step=state.plan.steps[state.stepIndex];
    assert.equal(step.native.blocked,false,kind+' reaches the visible interaction');
    render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));
    render();
  }
  roomVisible=false;render();advance(0);render();
  for(let i=0;i<30;i++){advance(1000);hookRoom={...hookRoom};render();}
  const state=render().activity,step=state.plan.steps[state.stepIndex];
  assert.equal(state.plan.kind,kind,`${kind} survives leaving at ${hideAt}`);
  assert.equal(step.hold,true);assert.equal(step.native.blocked,false);assert.equal(step.native.awaitCompletion,false);
  const arrival=Array.from(step.native.path.at(-1));
  interaction++;render();advance(60000);render();
  assert.equal(render().activity.plan.kind,kind,'Interactions in other rooms do not cancel kitchen activities');
  assert.equal(timers.size,0,'Held kitchen activities require no recurring offscreen work');
  roomVisible=true;render();
  assert.equal(render().activity.plan.kind,kind);
  assert.deepEqual(Array.from(render().activity.plan.steps[render().activity.stepIndex].native.path.at(-1)),arrival,'Returning preserves the exact perch or investigation position');
  render().returnHome();render();advance(0);render();
  const exits=[];
  for(let i=0;i<10&&render().activity;i++) {
    const state=render().activity,step=state.plan.steps[state.stepIndex];exits.push(step.animation);
    assert.equal(step.native.blocked,false,kind+' can be cancelled safely');
    render().completeNativeStep(roomActivityStepKey(state),step.native.path.at(-1));
    render();
  }
  assert.equal(render().activity,null);
  if(!reduced&&kind!=='fridgeInvestigate')assert.ok(exits.includes('jumpOff'));
}
// Closing the fridge elsewhere also ends the held investigation cleanly.
roomVisible=true;enabled=false;render();advance(0);visibility={active:true,reduceMotion:false};
hookRoom=kitchenRoom('kitchenModernFridgeNavy',{fridgeOpen:true});enabled=true;reportCat(hookRoom.nativeWorld.home);render();
interaction++;render().startActivity('fridgeInvestigate','kitchen-target',interaction);render();roomVisible=false;render();advance(30000);render();
assert.equal(render().activity.plan.kind,'fridgeInvestigate');
hookRoom={...hookRoom,decorations:hookRoom.decorations.map(item=>({...item,fridgeOpen:false})),
  nativeWorld:{...hookRoom.nativeWorld,objects:hookRoom.nativeWorld.objects.map(o=>({...o,fridgeOpen:false}))}};
render();advance(0);render();assert.equal(render().activity.plan.kind,'returnHome');advance(30000);render();assert.equal(render().activity,null);
console.log('Verified all four kitchen activities continue from pending commands, walking and held poses while browsing, retain their exact position on return, and exit safely with Reduce Motion.');

// Mattress travel must preserve elevation, selected bed identity and safe exits.
{
  const { getRoomCommands } = load('@/constants/room-commands');
  const { buildNativeRoomWorld, prepareNativeStep, catScreenPoint } = load('@/utils/native-room-world');
  const bedIds = ['bedroomBedCitrus', 'bedroomBedLoft', 'bedroomDoubleBed', 'bedroomBedRose', 'bedroomBedLilac', ...'ABCDEFG'.split('').map(c => `bed-house${c}`)];
  for (const modelId of bedIds) for (const rotationDegrees of [0, 90, 180, 270]) {
    const human = modelId.startsWith('bed-');
    const id = human ? 'bed' : 'sleep-bed';
    const decoration = { decorationId: modelId, instanceId: id, offset: { x: 0, y: -.2 }, rotationDegrees };
    const options = { ...room, width: 390, height: 420, homeOffset: { x: .3, y: .3 },
      bedId: human ? modelId.slice(4) : undefined, bedOffset: { x: 0, y: -.2 }, bedRotationDegrees: rotationDegrees,
      decorations: human ? [] : [decoration] };
    const world = buildNativeRoomWorld(options);
    options.nativeWorld = world;
    const object = world.objects.find(o => o.instanceId === id);
    assert.ok(object.bed && object.seat, `${modelId} exports mattress contacts`);
    const commands = getRoomCommands(human ? { kind: 'bed' } : { kind: 'decoration', ...decoration }, options.bedId);
    assert.deepEqual(Array.from(commands, c => c.kind), human ? ['bedSleep', 'bedSnuggle'] : ['bedSleep', 'bedSnuggle','sofaSit']);
    for (const kind of ['bedSleep', 'bedSnuggle']) {
      let plan = buildRoomActivity(options, 0, kind, id);
      assert.equal(plan.targetInstanceId, id);
      let position = world.home;
      for (let i = 0; i < plan.steps.length; i++) {
        const step = prepareNativeStep(plan, plan.steps[i], catScreenPoint(position, world), world, position[1]);
        assert.ok(!step.native.blocked, `${modelId}/${rotationDegrees}/${kind}/${i} reaches its real contact`);
        plan.steps[i] = step;
        position = step.native.path.at(-1);
        if (step.bedPhase) assert.ok(position[1] > .1, 'Crawling and snuggling stay on the mattress');
        if (step.hold) {
          assert.equal(step.mood, 'sleeping');
          for (const nextKind of ['bedSleep', 'bedSnuggle']) {
            const next = buildRoomActivity(options, 0, nextKind, id);
            const switched = routeToSofa(options, next, step.position, { plan, stepIndex: i });
            assert.ok(!switched.steps.slice(0, switched.steps.findIndex(s => s.hold) + 1).some(s => s.animation === 'jumpOn' || s.animation === 'jumpOff'), 'Changing bed sleep style stays on the mattress');
            if (nextKind === kind) assert.ok(switched.steps[0].hold, 'Repeated sleep retains the held sleeping pose');
          }
          const exit = buildRoomReturn(options, plan, i, step.position);
          if (kind === 'bedSnuggle') assert.deepEqual(Array.from(exit.steps.slice(0,4), s => s.animation), ['curlUp','walk','wakeStretch','jumpOff']);
          else assert.deepEqual(Array.from(exit.steps.slice(0,3), s => s.animation), ['curlUp','wakeStretch','jumpOff']);
          for (let j = 0; j < exit.steps.length; j++) {
            const leave = prepareNativeStep(exit, exit.steps[j], catScreenPoint(position, world), world, position[1]);
            assert.ok(!leave.native.blocked, `${modelId}/${kind} leaves safely after an interruption`);
            exit.steps[j] = leave; position = leave.native.path.at(-1);
          }
          break;
        }
      }
    }
  }
}
console.log('Verified all full-size beds, four rotations, mattress-height crawling, held sleep, quilt commands and interrupted exits.');

// Pet baskets use the cushion contact and offer sleep without quilt actions.
{
  const { CAT_PET_BED_IDS } = load('@/constants/cat-beds');
  const { getRoomCommands } = load('@/constants/room-commands');
  for (const bedId of CAT_PET_BED_IDS) for (const bedRotationDegrees of [0, 90, 180, 270]) {
    const options = { ...room, width: 390, height: 420, petSize: 80, bedId, bedRotationDegrees,
      bedOffset: { x: -.15, y: .3 }, homeOffset: { x: .3, y: -.2 } };
    const world = nativeRoom.buildNativeRoomWorld(options);
    options.nativeWorld = world;
    const bed = world.objects.find(o => o.instanceId === 'bed');
    assert.deepEqual(Array.from(getRoomCommands({ kind: 'bed' }, bedId), c => c.kind), ['bedSleep']);
    assert.equal(buildRoomActivity(options, 0, 'bedSnuggle', 'bed'), null);
    const plan = buildRoomActivity(options, 0, 'bedSleep', 'bed');
    assert.equal(plan.targetInstanceId, 'bed');
    assert.ok(plan.steps.every(step => !step.bedPhase), 'Pet beds have no quilt animation');
    let position = world.home;
    for (let i = 0; i < plan.steps.length; i++) {
      const step = nativeRoom.prepareNativeStep(plan, plan.steps[i], nativeRoom.catScreenPoint(position, world), world, position[1]);
      assert.ok(!step.native.blocked, `${bedId}/${bedRotationDegrees}/${i} reaches the cushion`);
      plan.steps[i] = step; position = step.native.path.at(-1);
      if (!step.hold) continue;
      assert.equal(step.animation, 'curlSleep');
      assert.equal(step.native.sleepPose, step.sleepPose, 'Native preparation keeps the selected nap');
      assert.ok(Math.hypot(...position.map((v, axis) => v - bed.seat[axis])) < 1e-6, 'Sleep rests on the cushion');
      assert.ok(position[1] > nativeRoom.FLOOR_Y, 'Sleep stays above the floor');
      const repeated = routeToSofa(options, buildRoomActivity(options, 0, 'bedSleep', 'bed'), step.position, { plan, stepIndex: i });
      assert.ok(repeated.steps[0].hold, 'Repeated sleep keeps the resting pose');
      const exit = buildRoomReturn(options, plan, i, step.position);
      assert.deepEqual(Array.from(exit.steps.slice(0, 3), s => s.animation), ['curlUp', 'wakeStretch', 'jumpOff']);
      for (let j = 0; j < exit.steps.length; j++) {
        const leave = nativeRoom.prepareNativeStep(exit, exit.steps[j], nativeRoom.catScreenPoint(position, world), world, position[1]);
        assert.ok(!leave.native.blocked, `${bedId}/${bedRotationDegrees} wakes and leaves safely`);
        exit.steps[j] = leave; position = leave.native.path.at(-1);
      }
      break;
    }
  }
  assert.equal(getRoomCommands({ kind: 'bed' }).length, 0);
  assert.equal(getRoomCommands({ kind: 'bed' }, 'missing').length, 0);
}
console.log('Verified sleep commands for all six pet beds, four rotations, cushion contact, held sleep and safe wake-up.');

// Round beds have no backrest: a blocked front must not hide a safe side entry.
{
  const { CAT_PET_BED_IDS } = load('@/constants/cat-beds');
  for (const bedId of CAT_PET_BED_IDS) {
    const options = { ...room, width: 390, height: 420, petSize: 80, sizeScale: 1.15,
      bedId, bedOffset: { x: 0, y: 0 }, homeOffset: { x: 0, y: 0 } };
    const world = nativeRoom.buildNativeRoomWorld(options);
    const bed = world.objects.find(o => o.instanceId === 'bed');
    world.home = [1.5, nativeRoom.FLOOR_Y, bed.seat[2]];
    const blocker = { instanceId: 'front-blocker', modelId: 'test-wall', solid: true,
      position: [0, 0, 0], scale: 1, heading: 0,
      min: [-2.32, 0, bed.seat[2] + .55], max: [2.32, 3, bed.seat[2] + .95] };
    world.objects.push(blocker);
    options.nativeWorld = world;
    const approach = nativeRoom.findSeatApproach(world.home, bed, world);
    assert.ok(approach, `${bedId} uses its open side when the front is blocked`);
    assert.ok(approach[2] <= bed.seat[2] + .01, 'Entry is outside the old front-only search');
    const plan = buildRoomActivity(options, 0, 'bedSleep', 'bed');
    let position = world.home;
    for (let i = 0; i < plan.steps.length; i++) {
      const step = nativeRoom.prepareNativeStep(plan, plan.steps[i], nativeRoom.catScreenPoint(position, world), world, position[1]);
      assert.ok(!step.native.blocked, `${bedId}/${i} walks, sleeps and exits through the open side`);
      plan.steps[i] = step;
      position = step.native.path.at(-1);
    }
    world.objects.push({ ...blocker, instanceId: 'enclosure',
      min: [-2.32, 0, -2.32], max: [2.32, 3, 2.32] });
    assert.equal(nativeRoom.findSeatApproach(world.home, bed, world), undefined,
      `${bedId} still rejects an obstructed cushion and all blocked approaches`);
  }
}
console.log('Verified side entry for all six round beds with blocked fronts, complete sleep/exit routes and blocked-route rejection.');

// Automatic bedroom sleep remains held all night and exits even offscreen.
for (const reduced of [false, true]) {
  slots.forEach(value => value?.cleanup?.()); slots.length = 0; timers.clear();
  visibility = { active: true, reduceMotion: reduced }; roomVisible = true; enabled = true;
  const layout = { ...room, width: 390, height: 420, petSize: 80, period: 'night', homeRoomId: 'bedroom',
    decorations: [{ decorationId: 'bedroomDoubleBed', instanceId: 'night-bed', offset: { x: 0, y: -.2 } }] };
  hookRoom = { ...layout, nativeWorld: nativeRoom.buildNativeRoomWorld(layout), nativeStepCompletion: true };
  render(); reportCat(hookRoom.nativeWorld.home); render();
  render().startActivity('bedSnuggle', 'night-bed', undefined, 'night'); render(); advance(0); render();
  for (let i = 0; i < 10 && !render().activity.plan.steps[render().activity.stepIndex].hold; i++) finishClockStep();
  let state = render().activity;
  assert.equal(state.plan.ambientPeriod, 'night');
  assert.equal(state.plan.steps[state.stepIndex].bedPhase, 'covered');
  assert.ok(state.plan.steps[state.stepIndex].hold);
  roomVisible = false; render(); advance(600_000); render();
  state = render().activity;
  assert.ok(state.plan.steps[state.stepIndex].hold, 'Automatic sleep lasts until dawn, not a fixed nap timer');
  assert.equal(timers.size, 0, 'Hidden held sleep needs no drawing or repeated animation timers');
  hookRoom = { ...hookRoom, period: 'morning' }; render(); render(); advance(0); render();
  const exit = render().activity;
  assert.equal(exit.plan.kind, 'returnHome');
  assert.deepEqual(Array.from(exit.plan.steps, s => s.bedPhase).slice(0,reduced?1:2), reduced?['uncover']:['covered','uncover']);
  assert.ok(exit.plan.steps.some(s => s.animation === 'jumpOff'), 'Morning includes climbing down');
  advance(30_000); render();
  assert.equal(render().activity, null);
  assert.ok(Math.abs(petY.get()-nativeRoom.catScreenPoint(hookRoom.nativeWorld.home,hookRoom.nativeWorld).y)<.001);
  roomVisible = true; render();
  render().startActivity('bedSnuggle', 'night-bed', undefined, 'night'); render(); advance(0); render();
  assert.equal(render().activity, null, 'A delayed nighttime command cannot start after dawn');
}
visibility = { active: true, reduceMotion: false }; roomVisible = true;
console.log('Verified all-night quilt sleep, offscreen dawn uncurl/crawl/climb-down, no hidden sleep timers, stale nighttime command rejection and Reduce Motion.');

// The hidden destination queues its bedtime command behind room entry.
// Losing the automatic flag at this handoff would leave the cat asleep at dawn.
for (const reduced of [false, true]) {
  slots.forEach(value => value?.cleanup?.()); slots.length = 0; timers.clear();
  visibility = { active: true, reduceMotion: reduced }; roomVisible = false; enabled = true;
  const layout = { ...room, width: 390, height: 420, petSize: 80, period: 'night', homeRoomId: 'bedroom',
    entry: { id: 778, direction: -1 },
    decorations: [{ decorationId: 'bedroomDoubleBed', instanceId: 'arrival-bed', offset: { x: 0, y: -.2 } }] };
  hookRoom = { ...layout, nativeWorld: nativeRoom.buildNativeRoomWorld(layout), nativeStepCompletion: true };
  render(); render().startActivity('bedSnuggle', 'arrival-bed', undefined, 'night'); render();
  assert.ok(render().activity.plan.steps[render().activity.stepIndex].enteringRoom);
  for (let i = 0; i < 40; i++) { advance(1000); render(); }
  let state = render().activity;
  assert.equal(state.plan.kind, 'bedSnuggle');
  assert.equal(state.plan.ambientPeriod, 'night', 'Room entry must retain the automatic wake-up policy');
  assert.equal(state.plan.steps[state.stepIndex].bedPhase, 'covered');
  assert.ok(state.plan.steps[state.stepIndex].hold);
  hookRoom = { ...hookRoom, period: 'morning' }; render(); render(); advance(0); render();
  assert.equal(render().activity.plan.kind, 'returnHome');
  for (let i = 0; i < 30; i++) { advance(1000); render(); }
  assert.equal(render().activity, null, 'The cat gets out of bed after a hidden automatic arrival');
}
console.log('Verified automatic nighttime metadata survives hidden room entry and pending bed commands, with morning wake-up in 3D and Reduce Motion.');

// Jumps and low passages must reach safe floor space before editing.
for (const traversalKind of ['hop','crawl']) {
  slots.forEach(value=>value?.cleanup?.());slots.length=0;timers.clear();
  visibility={active:true,reduceMotion:false};roomVisible=true;enabled=true;
  const world={width:390,height:420,catScale:.45,radius:.30,home:[-1.4,nativeRoom.FLOOR_Y,0],objects:[{
    instanceId:'books',modelId:'booksPile',scale:1,heading:0,position:[0,nativeRoom.FLOOR_Y,0],solid:true,movable:false,
    min:[-.12,nativeRoom.FLOOR_Y,-2.5],max:[.12,nativeRoom.FLOOR_Y+.20,2.5],
  }]};
  if(traversalKind==='crawl') {
    const floor=nativeRoom.FLOOR_Y;
    world.objects[0]={...world.objects[0],modelId:'deskWoodA',max:[.12,floor+.9,2.5],collisionBoxes:[
      {min:[-.12,floor+.78,-2.5],max:[.12,floor+.9,2.5]},
      {min:[-.12,floor,-2.5],max:[.12,floor+.78,-2.3]},
      {min:[-.12,floor,2.3],max:[.12,floor+.78,2.5]},
    ]};
  }
  hookRoom={...room,width:390,height:420,petSize:80,period:'morning',homeRoomId:'livingRoom',nativeWorld:world,nativeStepCompletion:true};
  render();reportCat(world.home);render();render().startActivity('roomTravel','kitchen');render();advance(0);render();
  let state=render().activity, step=state.plan.steps[state.stepIndex];
  assert.ok(step.native.legs?.some(leg=>traversalKind==='hop'?leg.kind==='hop':leg.animation==='crawl'),'The real scheduler publishes the traversal itinerary');
  const legs=step.native.legs, elapsed=legs[0].duration+.4;
  const halfway=load('@/utils/native-cat-locomotion').catMotionSample(legs,elapsed).position;
  render().updateNativeHeight(halfway,elapsed);
  visibility={active:false,reduceMotion:false};render();visibility={active:true,reduceMotion:false};render();render();
  state=render().activity;step=state.plan.steps[state.stepIndex];
  assert.equal(step.native.elapsed,elapsed,'Resuming retains the jump clock instead of planning a floor path from the air');
  render().stopActivity();render();advance(0);render();
  assert.equal(render().activity.plan.kind,'roomTravel','A decoration request waits for traversal to finish');
  const before=roomArrivals.length;
  finishClockStep();render();advance(0);render();advance(0);render();
  assert.equal(roomArrivals.length,before,'An interrupted departure does not switch rooms after landing');
  assert.equal(render().activity,null,'The editor is released only after the cat has landed safely');
}
console.log('Verified traversal scheduling, pause/resume clock, queued editing and safe interrupted room departures.');

// Keep support identity through the real hook's queued descending jump. A
// downward transfer still lands on furniture, unlike an ordinary jump down.
for(const reduced of [false,true]) {
  slots.forEach(value=>value?.cleanup?.());slots.length=0;timers.clear();
  visibility={active:true,reduceMotion:reduced};roomVisible=true;enabled=true;
  const scene=furnitureTransferScene(nativeRoom,load('@/constants/decoration-variants').getDecorationRotationGroup,'chairRockingOak');
  hookRoom={...scene.options,nativeStepCompletion:true,period:'morning',homeRoomId:'livingRoom'};
  render();reportCat(scene.world.home);render();
  render().startActivity('sofaSit','sofa');render();advance(0);render();
  for(let i=0;i<8&&!render().activity.plan.steps[render().activity.stepIndex].hold;i++)finishClockStep();
  assert.ok(render().activity.plan.steps[render().activity.stepIndex].hold);
  render().startActivity('sofaSit','target');render();advance(0);render();
  let state=render().activity,step=state.plan.steps[state.stepIndex];
  assert.equal(step.jumpFromInstanceId,'sofa','The hook dispatches a direct elevated transfer');
  assert.equal(step.native.jump,!reduced,'Reduce Motion retains the same destination without flight animation');
  finishClockStep();
  assert.ok(render().activity.plan.steps[render().activity.stepIndex].hold);
  render().startActivity('sofaSit','target');render();advance(0);render();
  assert.ok(render().activity.plan.steps[render().activity.stepIndex].hold,'Repeating the same furniture command does not restart a jump');
  render().startActivity('sofaSit','sofa');render();advance(0);render();
  state=render().activity;step=state.plan.steps[state.stepIndex];
  assert.equal(step.jumpFromInstanceId,'target');
  if(!reduced) {
    assert.equal(step.animation,'jumpOff');
    const half=load('@/utils/native-cat-locomotion').catJumpPoint(step.native.path[0],step.native.path.at(-1),.5,step.native.arcHeight,true);
    reportCat(half);render().updateNativeHeight(half,step.native.duration*.45);
    visibility={active:false,reduceMotion:false};render();visibility={active:true,reduceMotion:false};render();render();
    assert.equal(render().activity.plan.steps[render().activity.stepIndex].jumpFromInstanceId,'target','Pause/resume retains both supports');
    render().startActivity('sofaSit','target');render();advance(0);render();
    assert.equal(render().activity.plan.targetInstanceId,'sofa','A new command waits for the descending transfer to land');
    const oldKey=roomActivityStepKey(render().activity),oldEnd=step.native.path.at(-1);
    finishClockStep();render();advance(0);render();
    const queued=render().activity;
    assert.equal(queued.plan.targetInstanceId,'target');
    assert.equal(queued.plan.steps[queued.stepIndex].jumpFromInstanceId,'sofa','The queued command recognizes a supported landing and jumps again');
    render().completeNativeStep(oldKey,oldEnd);render();
    assert.equal(roomActivityStepKey(render().activity),roomActivityStepKey(queued),'A late arrival callback cannot advance the new jump');
    finishClockStep();
  } else finishClockStep();
  render().returnHome();render();advance(0);render();
  for(let i=0;i<8&&render().activity;i++)finishClockStep();
  assert.equal(render().activity,null,'A later ground task gets down and finishes normally');
}
console.log('Verified direct furniture commands, queued descending transfers, repeated jumps, pause/resume, stale callbacks, Reduce Motion and later floor returns through the real scheduler.');

// No command starts this journey: the idle scheduler chooses the sofa itself.
function startAutonomousPerch(threePerches=false) {
  slots.forEach(value=>value?.cleanup?.());slots.length=0;timers.clear();
  visibility={active:true,reduceMotion:false};roomVisible=true;enabled=true;
  const group=load('@/constants/decoration-variants').getDecorationRotationGroup;
  const scene=threePerches?furnitureExplorationScene(nativeRoom,group):furnitureTransferScene(nativeRoom,group,'chairRockingOak');
  hookRoom={...scene.options,nativeStepCompletion:true,period:'morning',homeRoomId:'livingRoom'};
  render();reportCat(scene.world.home);render();
  for(let i=0;i<30;i++) {
    const state=render().activity,step=state?.plan.steps[state.stepIndex];
    if(state?.plan.kind==='sofaSit'&&step?.animation==='sit') {
      assert.equal(state.plan.targetInstanceId,'sofa');assert.ok(!state.plan.userRequested&&!step.hold);
      return scene;
    }
    if(state)finishClockStep();else{advance(16_000);render();}
  }
  assert.fail('Idle exploration should discover a reachable perch without a command');
}
{
  startAutonomousPerch();
  finishClockStep();
  let state=render().activity,step=state.plan.steps[state.stepIndex];
  assert.equal(step.jumpFromInstanceId,'sofa','A completed automatic rest starts a direct furniture hop');
  assert.equal(state.plan.targetInstanceId,'target');assert.equal(state.plan.userRequested,false);
  assert.ok(step.native.jump&&!step.native.blocked);
  const jumpKey=roomActivityStepKey(state),landing=step.native.path.at(-1);
  visibility={active:false,reduceMotion:false};render();
  render().completeNativeStep(jumpKey,landing);render();
  assert.equal(roomActivityStepKey(render().activity),jumpKey,'Backgrounding suspends automatic flight completion');
  visibility={active:true,reduceMotion:false};render();render();finishClockStep();
  state=render().activity;step=state.plan.steps[state.stepIndex];
  assert.equal(step.animation,'sit');assert.ok(!step.hold);
  assert.ok(step.durationMs>=6000&&step.durationMs<=10500);
  render().completeNativeStep(jumpKey,landing);render();
  assert.equal(render().activity.stepIndex,state.stepIndex,'A duplicate arrival cannot skip the perch rest');
  finishClockStep();
  state=render().activity;step=state.plan.steps[state.stepIndex];
  assert.equal(step.animation,'jumpOff');assert.equal(step.jumpFromInstanceId,undefined,'Visited furniture is not revisited in the same outing');
  finishClockStep();finishClockStep();assert.equal(render().activity,null,'Exploration returns to normal idle choices');
}
{
  startAutonomousPerch(true);
  for(const target of ['target','third']) {
    finishClockStep();
    const state=render().activity;
    assert.equal(state.plan.targetInstanceId,target);assert.ok(state.plan.steps[state.stepIndex].jumpFromInstanceId);
    finishClockStep();
    assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation,'sit');
  }
  finishClockStep();
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].jumpFromInstanceId,undefined);
  finishClockStep();finishClockStep();assert.equal(render().activity,null,'A three-perch outing finishes with a safe floor return');
}
for(const condition of ['hungry','asleep','night','hidden','reduceMotion','simple','blocked']) {
  const scene=startAutonomousPerch();
  if(condition==='hungry'||condition==='asleep')hookRoom={...hookRoom,[condition]:true};
  if(condition==='night')hookRoom={...hookRoom,period:'night'};
  if(condition==='hidden')roomVisible=false;
  if(condition==='reduceMotion')visibility={active:true,reduceMotion:true};
  if(condition==='simple')hookRoom={...hookRoom,nativeStepCompletion:false};
  if(condition==='blocked') {
    const p=scene.target.seat;
    const obstacle={instanceId:'blocked-landing',modelId:'test-blocker',solid:true,collidable:true,scale:1,heading:0,position:p,
      min:[p[0]-.5,p[1]-.1,p[2]-.5],max:[p[0]+.5,p[1]+2,p[2]+.5]};
    hookRoom={...hookRoom,nativeWorld:{...scene.world,objects:[...scene.world.objects,obstacle]}};
  }
  render();render();
  if(condition==='hidden'||condition==='simple'){advance(14_000);render();}
  else finishClockStep();
  const state=render().activity;
  assert.ok(!state?.plan.steps.some(s=>s.jumpFromInstanceId),`${condition} prevents starting another autonomous hop`);
  assert.equal(render().blockedActivity,null,'An abandoned automatic choice does not show a command failure');
}
{
  startAutonomousPerch();finishClockStep();
  assert.equal(render().activity.plan.steps[0].jumpFromInstanceId,'sofa');
  render().startActivity('sofaSit','sofa');render();advance(0);render();
  assert.equal(render().activity.plan.targetInstanceId,'target','A command during autonomous flight waits for safe landing');
  finishClockStep();render();advance(0);render();
  assert.equal(render().activity.plan.targetInstanceId,'sofa');assert.ok(render().activity.plan.userRequested);
  for(let i=0;i<8&&!render().activity.plan.steps[render().activity.stepIndex].hold;i++)finishClockStep();
  const held=render().activity;
  advance(120_000);render();
  assert.equal(roomActivityStepKey(render().activity),roomActivityStepKey(held),'An autonomous outing cannot override the commanded rest');
}
{
  startAutonomousPerch();finishClockStep();
  render().stopActivity();render();advance(0);render();
  assert.equal(render().activity.plan.targetInstanceId,'target','Editing also waits for the autonomous jump to land');
  finishClockStep();render();advance(0);render();
  assert.ok(render().activity.plan.stopForEditing);
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation,'jumpOff');
  finishClockStep();assert.equal(render().activity,null,'The cat gets down before the editor can move its support');
}
console.log('Verified unprompted perch discovery and hopping, landing rests, no ping-pong, safe return, pause/resume, duplicate callbacks, live blocked landings, hidden/simple/Reduce Motion/care/night suppression and midair command priority.');

// Preserve a real autonomous edge pass through a pause and a queued next task.
{
  slots.forEach(value=>value?.cleanup?.());slots.length=0;timers.clear();
  visibility={active:true,reduceMotion:false};roomVisible=true;enabled=true;
  const layout={...room,width:390,height:420,petSize:80,period:'day',hungry:false,asleep:false,toys:[],decorations:[{decorationId:'bedroomWardrobe',instanceId:'brush-cupboard',offset:{x:0,y:0},scale:1.2}]};
  hookRoom={...layout,nativeWorld:nativeRoom.buildNativeRoomWorld(layout),nativeStepCompletion:true};
  render();reportCat(hookRoom.nativeWorld.home);render();
  let brushing;
  for(let i=0;i<180;i++) {
    const state=render().activity,step=state?.plan.steps[state.stepIndex];
    if(step?.brush && step.native?.brushSide!==undefined){brushing=state;break;}
    if(!state){advance(20_000);render();advance(0);render();}
    else if(step.native?.awaitCompletion&&!step.native.blocked){finishClockStep();advance(0);render();}
    else {advance(step.durationMs+1);render();advance(0);render();}
  }
  assert.ok(brushing,'The actual idle scheduler selects a furniture brush');
  const step=brushing.plan.steps[brushing.stepIndex],original=step.native.path;
  const elapsed=step.native.duration*.35,position=load('@/utils/native-cat-locomotion').catPathPoint(original,.35,step.native.paces);
  render().updateNativeHeight(position,elapsed);
  visibility={active:false,reduceMotion:false};render();advance(10_000);visibility={active:true,reduceMotion:false};render();render();
  const resumed=render().activity.plan.steps[render().activity.stepIndex];
  assert.ok(resumed.native.brushSide!==undefined&&!resumed.native.blocked,'Resume retains the existing contact pass instead of invalidating its moved start');
  assert.equal(JSON.stringify(resumed.native.path),JSON.stringify(original));
  render().startActivity('roomTravel','kitchen');render();advance(0);render();
  assert.ok(render().activity.plan.steps[render().activity.stepIndex].brush,'The next command waits for clear floor space');
  finishClockStep();advance(0);render();advance(0);render();
  const next=render().activity;
  assert.equal(next.plan.kind,'roomTravel');
  const travel=next.plan.steps[next.stepIndex].native;
  assert.ok(!travel.blocked);
  assert.ok(nativeRoom.pathLength([travel.path[0],original.at(-1)])<1e-6,'The next task starts at the brush exit without relocation');
}
console.log('Verified actual autonomous brushing, pause/resume of its contact route and queued room travel from its safe exit.');

// Nap variety is chosen once, retained on repeated commands, and carried through
// interrupted exits and native preparation rather than selected every frame.
const napRoom={...furnished,bedId:'green',bedOffset:{x:0,y:.15}};
const napPoses=new Set();
for(let turn=0;turn<3;turn++) {
  const nap=buildRoomActivity(napRoom,turn,'bedSleep','bed');
  const index=nap.steps.findIndex(step=>step.animation==='curlSleep'),held=nap.steps[index];
  napPoses.add(held.sleepPose);
  const entry=nap.steps[index-1],exit=nap.steps[index+1];
  assert.equal(entry.sleepPose,held.sleepPose);assert.equal(exit.sleepPose,held.sleepPose);
  assert.equal(entry.durationMs,2200);assert.equal(exit.durationMs,2200);
  const repeated=routeToSofa(napRoom,buildRoomActivity(napRoom,turn+1,'bedSleep','bed'),held.position,{plan:nap,stepIndex:index});
  assert.equal(repeated.steps[0].sleepPose,held.sleepPose,'Repeated sleep preserves the displayed pose');
  const returning=buildRoomReturn(napRoom,nap,index,held.position);
  assert.equal(returning.steps[0].sleepPose,held.sleepPose,'Interrupted wake reverses the current nap');
  assert.equal(returning.steps[0].durationMs,2200);
}
assert.equal(napPoses.size,3,'Three successive nap choices cover all silhouettes');
for(let turn=0;turn<3;turn++)assert.equal(buildRoomActivity(chairOptions,turn,'sofaSleep','rocker').steps.find(step=>step.hold).sleepPose,'Loaf','Narrow rockers use tucked limbs');
console.log('Verified nap variety, longer settling, matching exit poses and repeated-command continuity.');

// Other commands advance the activity counter, but must not skip nap variants.
enabled=false;render();advance(0);roomVisible=true;visibility={active:true,reduceMotion:false};
hookRoom={...napRoom,nativeStepCompletion:false};enabled=true;render();
const scheduledNapPoses=new Set();
for(let i=0;i<3;i++) {
  render().startActivity('bedSleep','bed');render();advance(0);
  let plan=render().activity.plan;
  const heldIndex=plan.steps.findIndex(step=>step.animation==='curlSleep');
  advance(plan.steps.slice(0,heldIndex).reduce((sum,step)=>sum+step.durationMs,0));render();
  const selected=render().activity.plan.steps[render().activity.stepIndex].sleepPose;
  scheduledNapPoses.add(selected);
  render().startActivity('bedSleep','bed');render();advance(0);
  assert.equal(render().activity.plan.steps[0].sleepPose,selected);
  render().returnHome();render();advance(0);
  advance(render().activity.plan.steps.reduce((sum,step)=>sum+step.durationMs,0));render();
  render().startActivity('sofaSit','sofa');render();advance(0);
  plan=render().activity.plan;advance(plan.steps[0].durationMs+plan.steps[1].durationMs);render();
  render().returnHome();render();advance(0);
  advance(render().activity.plan.steps.reduce((sum,step)=>sum+step.durationMs,0));render();
}
assert.equal(scheduledNapPoses.size,3,'Repeated sleep and other commands cannot consume the next nap variant');
console.log('Verified independent nap rotation through the actual scheduler with repeated sleep and intervening sofa visits.');

// The hook can start waking before React commits the new renderer command.
// A queued sleep report in that gap must not become the wake resume clock.
{
  slots.forEach(value=>value?.cleanup?.());slots.length=0;timers.clear();
  visibility={active:true,reduceMotion:false};roomVisible=true;enabled=true;
  hookRoom={...napRoom,nativeWorld:nativeRoom.buildNativeRoomWorld(napRoom),nativeStepCompletion:true};
  render();reportCat(hookRoom.nativeWorld.home);render();
  render().startActivity('bedSleep','bed');render();advance(0);render();
  for(let i=0;i<10&&!render().activity.plan.steps[render().activity.stepIndex].hold;i++)finishClockStep();
  const nap=render().activity,napKey=roomActivityStepKey(nap),seat=nap.plan.steps[nap.stepIndex].native.path.at(-1);
  assert.equal(nap.plan.steps[nap.stepIndex].animation,'curlSleep');
  render().returnHome();render();advance(0);render();
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].animation,'curlUp');
  render().updateNativeHeight(seat,20,napKey);
  visibility={active:false,reduceMotion:false};render();visibility={active:true,reduceMotion:false};render();render();
  assert.equal(render().activity.plan.steps[render().activity.stepIndex].native.elapsed,0,'A stale sleep report cannot fast-forward the resumed wake');
}
console.log('Verified delayed sleep reports cannot replace a newly started wake clock in the room scheduler.');

for (let level = 0; level <= 100; level += .25) {
  const total = roomMealBiteCount(level), size = roomMealBiteSize(level);
  assert.equal(total, Math.max(1, Math.ceil((100 - Math.round(level)) / 5)));
  assert.ok(total >= 1 && total <= 20);
  assert.equal(size, Math.min(5, 100 - level));
  assert.equal(Math.round(Math.min(100, level + total * 5)), 100);
}
assert.equal(roomMealBiteCount(74.8), 5);
assert.equal(roomMealBiteCount(120), 1); assert.equal(roomMealBiteSize(120), 0);
for (const [initialFullness, total, helpings] of [[0, 20, 4], [30, 14, 3], [36, 13, 3], [75, 5, 1], [96, 1, 1], [100, 1, 1]]) {
  assert.equal(roomMealBiteCount(initialFullness), total);
  const plan = buildRoomActivity({ ...mealRoom, asleep: initialFullness === 100 }, 0, 'bowlEat', foodBowl.instanceId, { bites: 0, total });
  const eatingSteps = plan.steps.filter(step => step.mood === 'eating');
  assert.equal(eatingSteps.length, helpings);
  assert.equal(plan.mealTotal, total);
  eatingSteps.forEach((step, helping) => {
    assert.equal(step.durationMs, Math.min(5, total - helping * 5) * 1600);
    assert.equal(step.animationFps, 12);
    assert.equal(step.mealBiteOffset, helping * 5);
  });
  const keys = eatingSteps.map((_, helping) => roomActivityStepKey({ plan, stepIndex: helping + 1, startedAt: now }));
  assert.equal(new Set(keys).size, helpings, 'Consecutive eating steps have distinct renderer/crumb keys even at the same timestamp');
}

function beginFullMeal({ initialFullness = 30, native = true, reduced = false, hidden = false } = {}) {
  slots.forEach(value => value?.cleanup?.()); slots.length = 0; timers.clear();
  fullness = initialFullness;
  visibility = { active: true, reduceMotion: reduced }; roomVisible = !hidden; enabled = true;
  hookRoom = { ...dynamicOptions, asleep: initialFullness === 100, nativeStepCompletion: native,
    nativeWorld: nativeRoom.buildNativeRoomWorld(dynamicOptions) };
  render(); reportCat(hookRoom.nativeWorld.home); render();
  const before = { bites, meals, fed };
  render().startActivity('bowlEat', foodBowl.instanceId); render(); advance(0); render();
  finishMealStep();
  return before;
}
function finishMealStep() {
  const current = render().activity, step = current.plan.steps[current.stepIndex];
  if (step.native?.awaitCompletion) {
    render().completeNativeStep(roomActivityStepKey(current), step.native.path.at(-1)); render();
  } else {
    advance(Math.max(0, (visibility.reduceMotion ? 600 : step.durationMs) - (now - current.startedAt))); render();
  }
}
function assertMealProgress(eaten, total) {
  assert.equal(JSON.stringify(render().mealProgress), JSON.stringify({ bites: eaten, total }));
}

for (const mode of [{ native: true }, { native: false }, { reduced: true }, { native: false, reduced: true }, { hidden: true }, { hidden: true, reduced: true }]) {
  for (const initialFullness of [0, 30, 36, 74.8, 95, 96, 99.75, 100]) {
    const before = beginFullMeal({ ...mode, initialFullness });
    const total = roomMealBiteCount(initialFullness), helpings = Math.ceil(total / 5);
    assertMealProgress(0, total);
    for (let helping = 0; helping < helpings; helping++) {
      const current = render().activity, step = current.plan.steps[current.stepIndex];
      let key = roomActivityStepKey(current);
      assert.equal(step.mood, 'eating');
      assert.equal(step.mealBiteOffset, helping * 5);
      const stepBites = Math.min(5, total - helping * 5);
      for (let bite = 1; bite <= stepBites; bite++) {
        const expected = Math.min(total, helping * 5 + bite);
        if (step.native.awaitCompletion) {
          render().updateNativeHeight(step.native.path.at(-1), bite * 1.6 + .001, key); render();
          render().updateNativeHeight(step.native.path.at(-1), bite * 1.6 + .001, key); render();
        } else { advance((mode.reduced ? 600 : step.durationMs) / stepBites); render(); }
        assert.equal(bites, before.bites + expected, 'Every helping uses cumulative bites without exceeding the budget');
        assert.equal(meals, before.meals + Number(expected === total), 'Only the final meal bite finishes');
        assert.ok(Math.abs(fed - before.fed - Math.min(100 - initialFullness, expected * 5)) < 1e-9, 'Each bite feeds five points, capped at the missing fullness');
        if (expected < total) assert.ok(render().mealProgress === null || render().mealProgress.bites < render().mealProgress.total,
          'The ring is never full before the last bite, even for a nearly full cat');
        if (step.native.awaitCompletion || helping < helpings - 1 || bite < stepBites) assertMealProgress(expected, total);
        const beforeFullnessRender = render().activity;
        fullness = Math.min(100, initialFullness + expected * 5); render();
        assert.equal(render().activity, beforeFullnessRender, 'Changing fullness alone never tears down the step');
        if (bite === 2) {
          hookRoom = { ...hookRoom, hungry: false, asleep: false }; render();
          assertMealProgress(expected, total);
          key = roomActivityStepKey(render().activity);
        }
      }
      if (step.native.awaitCompletion) {
        render().updateNativeHeight(step.native.path.at(-1), 80, key); render();
        assert.equal(bites, before.bites + Math.min(total, (helping + 1) * 5), 'A late clock cannot consume the next helping');
        finishMealStep();
        const next = render().activity;
        render().completeNativeStep(key, step.native.path.at(-1));
        render().updateNativeHeight(step.native.path.at(-1), 80, key); render();
        assert.equal(render().activity, next, 'Previous helping completion cannot advance the next one');
      }
      assert.notEqual(roomActivityStepKey(render().activity), key);
      if (helping < helpings - 1) assertMealProgress((helping + 1) * 5, total);
    }
    if (render().activity.plan.steps[render().activity.stepIndex].animation === 'wash') {
      assert.equal(render().mealProgress, null);
      finishMealStep();
    }
    assert.equal(render().activity.plan.steps[render().activity.stepIndex].returnHome, true);
    assert.equal(render().mealProgress, null);
    finishMealStep();
    advance(60000); render();
    assert.equal(bites, before.bites + total);
    assert.equal(meals, before.meals + 1);
    assert.ok(Math.abs(fed - before.fed - Math.min(100 - initialFullness, total * 5)) < 1e-9,
      'A whole meal awards the displayed bite budget; the finishing save covers fractional decay');
    if (mode.hidden) assert.equal(timers.size, 0);
  }
}
console.log('Verified fullness-sized meals, continuous progress, fixed-speed helpings, final-bite completion, stale callbacks, timer/native/hidden rooms and Reduce Motion.');

for (const interruption of ['home', 'stop', 'disabled', 'background', 'browse']) {
  const before = beginFullMeal();
  finishMealStep();
  const second = render().activity, step = second.plan.steps[second.stepIndex], key = roomActivityStepKey(second);
  render().updateNativeHeight(step.native.path.at(-1), 3.201, key); render();
  assertMealProgress(7, 14);
  fullness = 65; render();
  if (interruption === 'home') render().returnHome();
  if (interruption === 'stop') render().stopActivity();
  if (interruption === 'disabled') enabled = false;
  if (interruption === 'background') visibility = { active: false, reduceMotion: false };
  if (interruption === 'browse') roomVisible = false;
  render(); advance(0); render();
  render().updateNativeHeight(step.native.path.at(-1), 8, key);
  render().completeNativeStep(key, step.native.path.at(-1)); render();
  advance(60000); render();
  assert.equal(bites, before.bites + 7, `${interruption} keeps exactly seven bites from two helpings`);
  assert.equal(meals, before.meals);
  assert.equal(render().mealProgress, null);
  enabled = true; roomVisible = true; visibility = { active: true, reduceMotion: false }; render(); advance(0); render();
  render().startActivity('bowlEat', foodBowl.instanceId); render(); advance(0); render();
  assert.equal(render().activity.plan.mealTotal, 7, 'A later Eat command uses current fullness, not the old budget');
  assert.equal(render().activity.plan.steps.filter(item => item.mood === 'eating').length, 2);
  for (let remaining = 0; render().activity && remaining < 10; remaining++) finishMealStep();
  assert.equal(bites, before.bites + 14);
  assert.ok(Math.abs(fed - before.fed - 70) < 1e-9, 'The second meal feeds what was missing when it started');
  assert.equal(meals, before.meals + 1);
}
console.log('Verified second-helping interruptions keep seven bites and later commands size a fresh meal.');

for (const mode of [{ native: true }, { native: false }, { reduced: true }, { hidden: true }]) {
  const before = beginFullMeal(mode);
  finishMealStep();
  const second = render().activity, step = second.plan.steps[second.stepIndex], key = roomActivityStepKey(second);
  if (step.native.awaitCompletion) render().updateNativeHeight(step.native.path.at(-1), 3.201, key);
  else advance((mode.reduced ? 600 : 8000) * 2 / 5);
  render(); assertMealProgress(7, 14);
  fullness = 65; render();
  hookRoom = { ...hookRoom, decorations: [{ ...foodBowl, offset: { x: -.3, y: .35 } }] };
  hookRoom.nativeWorld = nativeRoom.buildNativeRoomWorld(hookRoom); render(); advance(0); render();
  const relocated = render().activity;
  assert.equal(relocated.stepIndex, 0);
  assert.equal(relocated.plan.mealTotal, 14);
  const remainingHelpings = relocated.plan.steps.filter(item => item.mood === 'eating');
  assert.equal(remainingHelpings.length, 2, 'Relocation plans only the seven uneaten bites');
  assert.equal(remainingHelpings[0].mealBiteOffset, 7);
  assert.equal(remainingHelpings[1].mealBiteOffset, 12);
  render().completeNativeStep(key, step.native.path.at(-1));
  render().updateNativeHeight(step.native.path.at(-1), 80, key); render();
  assert.equal(bites, before.bites + 7);
  finishMealStep(); assertMealProgress(7, 14);
  finishMealStep(); assertMealProgress(12, 14);
  finishMealStep();
  assert.equal(bites, before.bites + 14);
  assert.equal(meals, before.meals + 1);
  assert.equal(render().mealProgress, null);
  finishMealStep(); advance(60000); render();
  assert.equal(bites, before.bites + 14);
  assert.ok(Math.abs(fed - before.fed - 70) < 1e-9, 'A relocated meal still feeds exactly the missing fullness');
  assert.equal(meals, before.meals + 1);
}
console.log('Verified second-helping bowl relocation preserves the total and schedules only remaining helpings in native/timer/hidden/Reduce Motion modes.');

for (const mode of ['native','interrupted','afterContact','miss','simple','reduced']) {
  slots.forEach(value => value?.cleanup?.()); slots.length = 0; timers.clear();
  visibility = { active: true, reduceMotion: mode === 'reduced' }; roomVisible = true; enabled = true;
  const layout = { ...room, width: 390, height: 420, sizeScale: 1.15, petSize: 48,
    homeOffset: { x: 0, y: .12 }, hungry: false, asleep: false,
    decorations: [{ instanceId: 'seat', decorationId: 'sofaA', offset: { x: 0, y: 0 }, scale: 1.3 }],
    toys: [{ instanceId: 'ball', toyId: 'blueBall', scale: .7, offset: { x: .3, y: .3 } }] };
  const [owner, toy] = nativeRoom.buildNativeRoomWorld(layout).objects;
  const top = nativeRoom.NATIVE_MODEL_CATALOG[owner.modelId].supportSurfaces[0];
  layout.toys[0].support = { parentId: 'seat', heading: 0, position: [
    (top.min[0]+top.max[0])/2,top.max[1]+(.002-nativeRoom.NATIVE_MODEL_CATALOG[toy.modelId].min[1]*toy.scale)/owner.scale,
    (top.min[2]+top.max[2])/2] };
  hookRoom = { ...layout, nativeWorld: nativeRoom.buildNativeRoomWorld(layout), nativeStepCompletion: mode !== 'simple' };
  let releases = 0;
  releaseBall = () => { releases++; return true; };
  render(); reportCat(hookRoom.nativeWorld.home); render();
  render().startActivity('toyPlay','ball'); render(); advance(0); render();
  finishMealStep(); finishMealStep();
  const activity = render().activity, key = roomActivityStepKey(activity), swat = activity.plan.steps[activity.stepIndex];
  assert.ok(swat.sofaBallRoll,mode);
  assert.equal(releases,0);
  assert.equal(render().releaseSofaBall('stale',swat.sofaBallRoll),false);
  if (mode === 'interrupted') {
    render().returnHome(); render(); advance(0); render();
    assert.equal(render().releaseSofaBall(key,swat.sofaBallRoll),false);
    assert.equal(releases,0);
    assert.equal(render().activity.plan.steps[0].animation,'jumpOff');
    continue;
  }
  if (mode === 'native' || mode === 'afterContact') {
    assert.equal(render().releaseSofaBall(key,swat.sofaBallRoll),true);
    assert.equal(render().releaseSofaBall(key,swat.sofaBallRoll),false);
  }
  if (mode === 'afterContact') {
    render().returnHome(); render(); advance(0); render();
    assert.equal(render().activity.plan.steps[0].animation, 'jumpOff');
    assert.equal(render().releaseSofaBall(key, swat.sofaBallRoll), false);
    assert.equal(releases, 1, 'Interrupting after contact preserves the single committed landing');
    continue;
  }
  finishMealStep();
  assert.equal(releases,mode === 'miss' ? 0 : 1,mode);
  assert.equal(render().activity.stepIndex,3,'Dismount after the swat');
  finishMealStep();
  const after = render().activity;
  assert.equal(!!after.plan.steps[after.stepIndex].chaseReleasedBall,mode !== 'miss',mode);
}
console.log('Verified single-release sofa play, interrupted and missed swats, dismounts, floor chases, simple graphics and Reduce Motion.');

// A post keeps its hanging-toy game as well as direct, planted rope scratching.
{
  const post = { toyId: 'scratchPostGreen', instanceId: 'sisal', offset: { x: 0, y: 0 }, scale: 1.5 };
  const options = { ...room, width: 390, height: 420, petSize: 48, sizeScale: 1.15,
    toys: [post], decorations: [], homeOffset: { x: -.35, y: .12 } };
  const world = nativeRoom.buildNativeRoomWorld(options);
  const commands = load('@/constants/room-commands').getRoomCommands({ ...post, kind: 'toy' });
  assert.deepEqual(Array.from(commands, command => command.kind), ['toyPlay', 'scratchPost']);
  const scratch = buildRoomActivity({ ...options, nativeWorld: world }, 0, 'scratchPost', post.instanceId);
  const approach = nativeRoom.prepareNativeStep(scratch, scratch.steps[0], nativeRoom.catScreenPoint(world.home,world), world, nativeRoom.FLOOR_Y);
  assert.equal(approach.native.blocked, false);
  scratch.steps[0] = approach;
  const contact = nativeRoom.prepareNativeStep(scratch, scratch.steps[1], approach.position, world, nativeRoom.FLOOR_Y);
  assert.equal(contact.animation, 'scratchPost');
  assert.ok(contact.native.scratchingPost.radius > 0 && contact.native.scratchingPost.top > world.home[1]);
  assert.equal(contact.native.treePlay, false);
  assert.ok(buildRoomActivity({ ...options, nativeWorld: world }, 0, 'toyPlay', post.instanceId).steps.some(s => s.animation === 'batToy'));
  assert.equal(buildRoomActivity({ ...options, nativeWorld: world }, 0, 'scratchPost', 'missing'), null);

  const groom = buildRoomActivity(mealRoom, 1, 'bowlEat', foodBowl.instanceId, { bites: 0, total: 12 });
  assert.equal(groom.steps.filter(step => step.animation === 'wash').length, 1);
  assert.equal(groom.steps.at(-3).animation, 'eating');
  assert.equal(groom.steps.at(-2).animation, 'wash');
  assert.ok(groom.steps.at(-1).returnHome);
  const kneading = buildRoomActivity(napRoom, 1, 'bedSleep', 'bed');
  assert.equal(kneading.steps.findIndex(s => s.animation === 'knead')+1,kneading.steps.findIndex(s => s.animation === 'curlUp'));
  assert.ok(!buildRoomActivity(chairOptions,1,'sofaSleep','rocker').steps.some(s => s.animation === 'knead'));
}
console.log('Verified post contact and independent batting, one post-meal groom, and kneading on a soft bed.');

{
  const { followFeather } = load('@/utils/guided-feather');
  const cat = [0,nativeRoom.FLOOR_Y,0], heading = Math.PI/4, scale = .4, width = 390;
  const close = nativeRoom.projectWorld([.76*scale*Math.SQRT1_2,cat[1]+.25*scale,.76*scale*Math.SQRT1_2],width);
  for (const fps of [30,60,120]) {
    let pose = followFeather({x: close.x-40,y:close.y},cat,heading,scale,width,1/fps);
    pose = followFeather(close,cat,heading,scale,width,1/fps,pose);
    assert.ok(pose.swat > 0 && !pose.pin);
    const flick = followFeather({ x: close.x + 170, y: close.y - 140 },cat,heading,scale,width,1/fps,pose);
    assert.deepEqual(flick.strike, pose.target, 'The paw finishes its reachable strike when the feather moves out of reach');
    for (let i=0;i<fps/2;i++) pose = followFeather(close,cat,heading,scale,width,1/fps,pose);
    assert.equal(pose.pin,true);
    const screen = nativeRoom.projectWorld(pose.target,width);
    assert.ok(Math.hypot(close.x-screen.x,close.y-screen.y)<1e-6);
    pose = followFeather({ x: close.x+65, y: close.y-25 },cat,heading,scale,width,1/fps,pose);
    assert.equal(pose.pin,false);
  }
}
console.log('Verified feather swats on a quick pass, pins on a reachable hold, and releases at 30/60/120 FPS.');

// A plant remains the reward target while the sofa is the physical support.
for (const mode of ['complete','interrupt','switch','reduced']) {
  slots.forEach(value=>value?.cleanup?.()); slots.length=0; timers.clear();
  visibility={active:true,reduceMotion:mode==='reduced'}; roomVisible=true; enabled=true;
  const options={...JSON.parse(fs.readFileSync('scripts/fixtures/crowded-living-room.json')),
    width:361,height:395,petSize:48,sizeScale:1.15,homeOffset:{x:-.11,y:-.013},
    hungry:false,asleep:false,ownedToyIds:[],nativeStepCompletion:true};
  const world=nativeRoom.buildNativeRoomWorld(options);
  hookRoom={...options,nativeWorld:world};
  const plant=world.objects.find(o=>o.modelId==='plantB');
  render(); reportCat(world.home); render();
  render().startActivity('plantPlay',plant.instanceId); render(); advance(0); render();
  const current=()=>{const {plan,stepIndex}=render().activity;return plan.steps[stepIndex];};
  finishClockStep();
  assert.equal(current().native.jump,mode!=='reduced');
  finishClockStep(); finishClockStep();
  assert.equal(current().animation,mode==='reduced' ? undefined : 'batToy');
  assert.equal(current().native.plantPlay,true);
  assert.equal(render().activity.plan.targetInstanceId,plant.instanceId);
  assert.ok(current().native.path[0][1]>nativeRoom.FLOOR_Y);
  if (mode==='interrupt') { render().returnHome(); render(); advance(0); render(); }
  else if (mode==='switch') {
    render().startActivity('sofaSit',world.objects.find(o=>o.modelId==='sofaB').instanceId);
    render(); advance(0); render();
  } else { finishClockStep(); finishClockStep(); }
  assert.equal(current().animation,mode==='reduced' ? undefined : 'jumpOff');
  assert.equal(current().native.jump,mode!=='reduced');
  assert.ok(Math.abs(current().native.path.at(-1)[1]-nativeRoom.FLOOR_Y)<.001);
  finishClockStep();
  if (mode==='switch') {
    assert.equal(render().activity.plan.kind,'sofaSit');
    assert.equal(current().approachingSeat,true);
    continue;
  }
  finishClockStep();
  assert.equal(render().activity,null);
  const seat=buildRoomActivity(hookRoom,0,'plantPlay',plant.instanceId).steps[1].seatPosition;
  const block={instanceId:'occupied',modelId:'sofaPillow',solid:true,
    min:seat.map(v=>v-.1),max:seat.map(v=>v+.25)};
  assert.equal(nativeRoom.findPlantPerch(plant,{...world,objects:[...world.objects,block]}),undefined);
}
console.log('Verified elevated plant play, blocked landings, interruption and Reduce Motion.');

// A trail reports its final local contact while the normal scheduler is paused.
// The UI anchors may still describe home when it receives the first command.
{
  const { createGameLoader } = await import('./game-loader.mjs');
  const game = createGameLoader();
  const { roomCatSize, roomObjectScale } = game('@/constants/room-scale');
  const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
  const pet = game('@/utils/room-pack').fitApartmentToViewport(game('@/utils/game-storage').createDefaultGameSave().pet, frame);
  const living = game('@/utils/home-rooms').previewHomeRoom(pet, 'livingRoom');
  const options = { ...room, ...frame, homeRoomId: 'livingRoom', period: 'morning', nativeStepCompletion: true,
    petSize: roomCatSize(frame.width), homeOffset: living.roomPetOffset ?? { x: 0, y: .12 }, onlyWall: 2,
    decorations: living.placedDecorations, toys: living.placedToys, layerOrder: living.roomLayerOrder };
  const world = nativeRoom.buildNativeRoomWorld(options);
  const worlds = { livingRoom: world, kitchen: { ...world, objects: [] } };
  const { apartmentRoute } = game('@/utils/apartment-route');
  const { catFlightClear } = game('@/utils/native-cat-clearance');
  const pads = game('@/utils/cat-trail/drawn-trail').trailMap(world)().markers;
  const shelf = pads.find(p => p.id === 'starter-shelf').at;
  const sofa = pads.find(p => p.id === 'starter-sofa').at;
  const corridor = [2.85, nativeRoom.FLOOR_Y, 1];
  const calls = [];
  const step = () => { const { plan, stepIndex } = render().activity; return plan.steps[stepIndex]; };
  const closeTrail = point => {
    slots.forEach(value => value?.cleanup?.()); slots.length = 0; timers.clear(); calls.length = 0;
    visibility = { active: true, reduceMotion: false }; roomVisible = true; enabled = false;
    hookRoom = { ...options, nativeWorld: world, apartmentRoute: (to, start, action) => {
      calls.push({ to, start });
      return apartmentRoute(worlds, 'livingRoom', to, start, action, options);
    } };
    render(); advance(0); render().updateNativeHeight(point);
    enabled = true; interaction++; render(); render(); advance(0); render();
    assert.equal(render().activity, null);
    const anchor = nativeRoom.catScreenPoint(point, world);
    assert.ok(Math.hypot(petX.get() - anchor.x, petY.get() - anchor.y) < 1e-6, 'Idle keeps the last trail contact');
  };
  const send = (kind, id) => { render().startActivity(kind, id); render(); advance(0); render(); };
  for (const point of [shelf, sofa]) {
    closeTrail(point);
    send('roomTravel', 'kitchen');
    const drop = step().native;
    assert.equal(calls.length, 0, 'Apartment routing waits until touchdown');
    assert.equal(drop.jump, true);
    assert.ok(nativeRoom.pathLength([drop.path[0], point]) < 1e-6);
    const landing = drop.path.at(-1);
    assert.equal(landing[1], nativeRoom.FLOOR_Y);
    assert.ok(nativeRoom.isFree(landing, world) && catFlightClear(point, landing, drop.arcHeight, world, true));
    finishClockStep();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].start, landing);
    assert.equal(step().native.apartment, 'kitchen');
    assert.ok(nativeRoom.pathLength([step().native.path[0], landing]) < 1e-6);
  }
  closeTrail(sofa);
  advance(roomIdleDelay(hookRoom));
  assert.equal(step().native.jump, true);
  finishClockStep();
  assert.ok(!step().native.blocked);
  closeTrail(shelf);
  render().chaseSpark([.75, nativeRoom.FLOOR_Y, .5]); render(); advance(0); render();
  const sparkLanding = step().native.path.at(-1);
  finishClockStep();
  assert.equal(render().activity.stepIndex, 0, 'The spark stays visible through the approach');
  assert.ok(render().activity.plan.spark && !step().native.blocked);
  assert.ok(nativeRoom.pathLength([step().native.path[0], sparkLanding]) < 1e-6);
  const offCenter = [shelf[0], shelf[1], shelf[2] + .04];
  closeTrail(offCenter);
  send('sofaSit', 'starter-sofa');
  const drop = step().native;
  assert.ok(drop.jump && nativeRoom.pathLength([drop.path[0], offCenter]) < 1e-6);
  hookRoom = { ...hookRoom }; render();
  assert.equal(step().native, drop, 'A room refresh does not replace the launch');
  send('roomTravel', 'kitchen');
  assert.equal(step().native, drop, 'A replacement command waits for the floor');
  finishClockStep(); advance(0); render();
  assert.equal(step().native.apartment, 'kitchen');
  assert.equal(calls[0].start, drop.path.at(-1));
  closeTrail(shelf);
  const block = { instanceId: 'solid', modelId: 'test', solid: true, min: [-3, 0, -3], max: [3, 1, 3] };
  hookRoom = { ...hookRoom, nativeWorld: { ...world, objects: [...world.objects, block] } };
  render(); send('roomTravel', 'kitchen');
  assert.ok(step().native.blocked && calls.length === 0, 'No walk begins without a clear landing');
  assert.ok(nativeRoom.pathLength([step().native.path[0], shelf]) < 1e-6);
  closeTrail(corridor);
  send('sofaSit', 'starter-sofa');
  assert.ok(nativeRoom.pathLength([step().native.path[0], corridor]) < 1e-6, 'The corridor walk starts outside local bounds');
  const entry = step().native.path.at(-1);
  assert.ok(nativeRoom.isFree(entry, world) && !nativeRoom.hasNativeArrived(entry, world.home));
  render().completeNativeStep(roomActivityStepKey(render().activity), entry); render();
  assert.ok(step().approachingSeat && !step().native.blocked);
  assert.ok(nativeRoom.pathLength([entry, step().native.path[0]]) < 1e-6);
  closeTrail(corridor);
  send('roomTravel', 'kitchen');
  assert.equal(step().native.apartment, 'kitchen');
  assert.ok(nativeRoom.pathLength([step().native.path[0], corridor]) < 1e-6);
  closeTrail(corridor);
  advance(roomIdleDelay(hookRoom));
  assert.ok(nativeRoom.pathLength([step().native.path[0], corridor]) < 1e-6);
  const reentry = step().native.path.at(-1);
  send('roomTravel', 'kitchen');
  render().completeNativeStep(roomActivityStepKey(render().activity), reentry); render(); advance(0); render();
  assert.equal(step().native.apartment, 'kitchen', 'Commands during corridor re-entry are retained');
  assert.equal(calls[1].start, reentry);
  closeTrail(corridor);
  hookRoom = { ...hookRoom, apartmentRoute: (_, start) => ({
    path: [start], blocked: true, distance: 0, duration: .2, jump: false,
  }) };
  render(); send('sofaSit', 'starter-sofa');
  assert.ok(step().native.blocked && step().native.apartment === 'livingRoom', 'Blocked corridor stays in apartment space');
  assert.ok(nativeRoom.pathLength([step().native.path[0], corridor]) < 1e-6);
}
console.log('Verified trail exits from the starter shelf, sofa and corridor into idle, local commands and room travel.');
