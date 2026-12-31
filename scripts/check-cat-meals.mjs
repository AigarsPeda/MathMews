/* eslint-disable react-hooks/rules-of-hooks -- Deterministic hook dispatcher with mocked native handles. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { transformSync } from '@babel/core';
import { apartmentTestRoom } from './apartment-test-worlds.mjs';
import { createGameLoader } from './game-loader.mjs';
import * as rig from './check-cat-turning.mjs';

function mealHarness({ fullness = 36, fps = 60, reduced = false, compiled = false, refreshOptions = false, shelf = false } = {}) {
  let now = 1000, timerId = 0, dirty = true, owner, effects = [], draw, api, options;
  const timers = new Map(), cache = new Map(), callbacks = [], bites = [], failures = [];
  const scheduler = { slots: [], cursor: 0 }, actor = { slots: [], cursor: 0 };
  const same = (before, after) => before?.length === after.length && after.every((value, index) => Object.is(value, before[index]));
  function slot(initial) {
    const index = owner.cursor++;
    if (!(index in owner.slots)) owner.slots[index] = initial();
    return [owner, index, owner.slots[index]];
  }
  const react = {
    useRef: value => slot(() => ({ current: value }))[2],
    useState(initial) {
      const [host, index, value] = slot(() => typeof initial === 'function' ? initial() : initial);
      return [value, update => {
        const next = typeof update === 'function' ? update(host.slots[index]) : update;
        if (!Object.is(next, host.slots[index])) { host.slots[index] = next; dirty = true; }
      }];
    },
    useMemo(fn, deps) {
      const [host, index, previous] = slot(() => null);
      if (!previous || !same(previous.deps, deps)) host.slots[index] = { deps, value: fn() };
      return host.slots[index].value;
    },
    useCallback: (fn, deps) => react.useMemo(() => fn, deps),
    useEffect(fn, deps) {
      const [host, index, previous] = slot(() => null);
      if (!previous || !same(previous.deps, deps)) effects.push(() => {
        previous?.cleanup?.(); host.slots[index] = { deps, cleanup: fn() };
      });
    },
  };
  const shared = initial => ({ value: initial, get() { return this.value; }, set(value) { this.value = value; } });
  const clips = Object.entries(JSON.parse(fs.readFileSync('scripts/3d/clips.json', 'utf8')));
  const bowlMesh = 'Bowl base Game prop';
  const asset = { getFirstEntityByName: () => undefined, getRenderableEntities: () => [bowlMesh] };
  const drawn = new Set([bowlMesh]);
  const scene = {
    addEntities: meshes => meshes.forEach(mesh => drawn.add(mesh)),
    removeEntities: meshes => meshes.forEach(mesh => drawn.delete(mesh)),
  };
  const nameComponentManager = { getEntityName: name => name };
  let eatingFrame;
  const animator = { getAnimationCount: () => clips.length, getAnimationName: index => clips[index][0],
    getAnimationDuration: index => clips[index][1][0] / clips[index][1][1],
    applyAnimation(index, time) {
      const [name, [, rate]] = clips[index];
      eatingFrame = name === 'eating' ? time * rate : undefined;
    }, applyCrossFade() {}, updateBoneMatrices() {} };
  const transformManager = { createIdentityMatrix: () => ({ scaling() { return this; }, rotate() { return this; }, translate() { return this; } }), setTransform() {} };
  const mocks = {
    react,
    'react/compiler-runtime': { c: size => react.useMemo(() => Array(size).fill(Symbol.for('react.memo_cache_sentinel')), []) },
    '@/hooks/use-animation-activity': { useAnimationActivity: () => ({ active: true, reduceMotion: reduced }) },
    'react-native-reanimated': { useSharedValue: value => react.useRef(shared(value)).current,
      cancelAnimation() {}, withTiming: value => value, withDelay: (_, value) => value, withSequence: (...values) => values.at(-1),
      Easing: { linear: value => value, quad: value => value * value, inOut: fn => fn, in: fn => fn, out: fn => fn } },
    'react-native-worklets-core': { useSharedValue: value => react.useRef(shared(value)).current,
      Worklets: { createRunOnJS: fn => (...args) => callbacks.push(() => fn(...args)) } },
    'react-native-filament': { useModel: () => ({ state: 'loaded', asset, rootEntity: {} }), useAnimator: () => animator,
      useFilamentContext: () => ({ transformManager, scene, nameComponentManager }), RenderCallbackContext: { useRenderCallback: fn => { draw = fn; } } },
    './use-model-shadows': { useModelShadows() {} },
    'react/jsx-runtime': {},
  };
  class Clock extends Date { static now() { return now; } }
  function load(id) {
    if (id in mocks) return mocks[id];
    if (/\.(png|webp|glb|mp4)$/.test(id)) return id;
    const base = path.resolve(id.startsWith('@/') ? id.slice(2) : id);
    const file = fs.existsSync(base) ? base : ['.ts', '.tsx', '.json'].map(extension => base + extension).find(candidate => fs.existsSync(candidate));
    assert.ok(file, id);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module);
    if (file.endsWith('.json')) module.exports = JSON.parse(fs.readFileSync(file, 'utf8'));
    else {
      let source = fs.readFileSync(file, 'utf8');
      if (compiled && /\/(hooks|components)\//.test(file)) source = transformSync(source, { filename: file, configFile: false, babelrc: false,
        parserOpts: { plugins: ['typescript', 'jsx'] }, plugins: [['babel-plugin-react-compiler', { target: '19' }]] }).code;
      vm.runInNewContext(ts.transpileModule(source, { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText, { module, exports: module.exports, require: load, Math, Date: Clock, Map, Set,
      setTimeout: (fn, delay = 0) => { const id = ++timerId; timers.set(id, { at: now + delay, fn }); return id; }, clearTimeout: id => timers.delete(id) });
    }
    return module.exports;
  }
  const { useRoomActivity } = load('@/hooks/use-room-activity');
  const { NativeCatActor, useCatModel } = load('@/components/pet/native/NativeCatActor');
  const { buildNativeRoomWorld, catScreenPoint } = load('@/utils/native-room-world');
  const { roomActivityStepKey } = load('@/utils/room-activities');
  const { createRoomActivitySegment, catModelRegistry } = load('@/pet-display/registry/cat-model-registry');
  const { applyFeedBite } = load('@/utils/game-operations');
  let save = { pet: { type: 'cat', isAsleep: false, lastCareAt: now, lastInteractionAt: now,
    stats: { hunger: fullness, happiness: 50, level: 1 } } };
  const base = { width: 390, height: 420, petSize: 80, sizeScale: 1.15, homeRoomId: 'kitchen',
    homeOffset: { x: .5, y: .6 }, decorations: [{ decorationId: 'bowlBlue', instanceId: 'bowl', offset: { x: 0, y: -.25 } }],
    toys: [], ownedToyIds: [], hungry: fullness < 30, asleep: false, period: 'morning', nativeStepCompletion: true };
  let landing, trail, bowlId = 'bowl';
  if (shelf) {
    const game = createGameLoader();
    const { roomObjectScale } = game('@/constants/room-scale');
    const frame = { width: 361, height: 451, sizeScale: roomObjectScale(361) };
    Object.assign(base, apartmentTestRoom(game, frame, 'livingRoom'), {
      homeRoomId: 'livingRoom', period: 'night', apartmentRoute: () => assert.fail('Unexpected room change'),
    });
    bowlId = base.decorations.find(o => o.decorationId === 'bowlBlue').instanceId;
    const shelfId = base.decorations.find(o => o.decorationId === 'shelfWood').instanceId;
    const world = buildNativeRoomWorld(base);
    const { apartmentObjects, apartmentOffset } = game('@/utils/apartment-world');
    const { cleanupTrailProp, roomWithFallenProps, trailProps } = game('@/utils/native-trail-knock');
    const offset = apartmentOffset('livingRoom');
    const lamp = world.objects.find(o => o.modelId === 'lampTableCeramic');
    const plan = trailProps(apartmentObjects({ livingRoom:world }, 'livingRoom').objects, offset).get(lamp.instanceId);
    const queue = { value: [] };
    const fallen = exit => {
      queue.value = [];
      cleanupTrailProp('livingRoom:' + lamp.instanceId + ':' + lamp.modelId, plan, {
        cat:world.home, paws:[], fall:{ exit, time:2, settled:true, slide:.14, flight:exit.flight },
      }, queue);
    };
    base.navigationWorld = current => roomWithFallenProps(current, 'livingRoom', offset, queue.value);
    if (fps === 60) {
      const { trailDismount } = game('@/utils/apartment-route');
      const { findFoodBowlApproach } = game('@/utils/native-room-world');
      const shelf = world.objects.find(o => o.instanceId === shelfId);
      const bowl = world.objects.find(o => o.instanceId === bowlId);
      let cases = 0;
      for (const exit of plan.exits) {
        fallen(exit);
        const floor = base.navigationWorld(world);
        for (let z=shelf.min[2]+.07; z<shelf.max[2]; z+=.04) {
          const start = [(shelf.min[0]+shelf.max[0])/2, shelf.max[1], z];
          const jump = trailDismount(start, floor, 'livingRoom', bowlId);
          assert.ok(!jump.blocked && findFoodBowlApproach(jump.path[1], bowl, floor), 'Stranded on shelf at ' + z);
          cases++;
        }
      }
      assert.ok(cases >= 66);
      console.log('Verified', cases, 'shelf positions and fallen lamp combinations with a path to the bowl.');
    }
    fallen(plan.exits[fps === 30 ? 0 : fps === 60 ? 1 : 2]);
    const { apartmentTrail, trailLens } = game('@/utils/cat-trail/apartment-trail');
    const course = apartmentTrail(world, world.home, 'livingRoom', { livingRoom: world });
    const lens = trailLens('livingRoom', frame.width, frame.height, false, frame.width);
    const sofaId = base.decorations.find(o => o.decorationId === 'sofaBlueClassic').instanceId;
    let drawing;
    for (const id of [sofaId, shelfId]) {
      drawing = course.plan(drawing, [course.perches.find(p => p.id === id)], frame.width, lens, false);
    }
    trail = drawing.result.beats[0].native;
    assert.equal(trail.legs.at(-1).supportId, shelfId);
  }
  base.nativeWorld = buildNativeRoomWorld(base); options = base;
  let optionsFullness = fullness;
  const home = catScreenPoint(base.nativeWorld.home, base.nativeWorld), petX = shared(home.x), petY = shared(home.y);
  function feed(finished, amount) {
    save = applyFeedBite(save, finished, now, amount);
    assert.ok(save, 'Each scheduled bite applies to the latest save');
    bites.push({ finished, amount, eatingFrame, fullness: save.pet.stats.hunger, at: now }); dirty = true;
  }
  function render() {
    const hungry = save.pet.stats.hunger < 30;
    if (refreshOptions && optionsFullness !== save.pet.stats.hunger || options.hungry !== hungry) options = { ...options, hungry };
    optionsFullness = save.pet.stats.hunger;
    owner = scheduler; owner.cursor = 0; effects = [];
    api = useRoomActivity(options, save.pet.stats.hunger, !trail, save.pet.lastInteractionAt, petX, petY,
      undefined, feed, undefined, true, false, undefined, undefined, failure => failures.push(failure));
    effects.splice(0).forEach(fn => fn());
    const state = api.activity, step = state?.plan.steps[state.stepIndex];
    if (step?.animation === 'eating') {
      const next = state.plan.steps[state.stepIndex + 1];
      assert.equal(step.native.refillBowl, next?.animation === 'eating', 'Refill only between consecutive helpings');
    }
    owner = actor; owner.cursor = 0; effects = [];
    NativeCatActor({ model: useCatModel(), active: true, world: base.nativeWorld, reduceMotion: reduced, initialPosition: landing, trailAnchor: landing,
      playback: { kind: 'segment', mood: step?.mood ?? 'idle', segment: trail ? createRoomActivitySegment('walk') : step?.animation
        ? createRoomActivitySegment(step.animation, step.reverse, step.animationFps) : catModelRegistry.getSegment(step?.mood ?? 'idle') },
      activityKey: trail ? 'trail-1' : state ? roomActivityStepKey(state) : undefined, travel: trail ?? step?.native,
      onContactPosition: trail ? undefined : api.updateNativeHeight,
      onRoomStepComplete: trail ? (_, point) => { landing = point; } : api.completeNativeStep });
    effects.splice(0).forEach(fn => fn());
  }
  function flush() {
    for (let iteration = 0; ; iteration++) {
      assert.ok(iteration < 100, 'Bite updates and renderer reports settle');
      if (dirty) { dirty = false; render(); }
      callbacks.splice(0).forEach(fn => fn());
      const due = [...timers].filter(([, timer]) => timer.at <= now);
      due.forEach(([id, timer]) => { timers.delete(id); timer.fn(); });
      if (!dirty && !callbacks.length && !due.length) return;
    }
  }
  function advance(seconds) {
    for (let frame = 0; frame < Math.ceil(seconds * fps); frame++) {
      now += 1000 / fps; draw({ timeSinceLastFrame: 1 / fps });
      if (eatingFrame !== undefined) assert.ok(!drawn.has(bowlMesh), 'Only the placed bowl should appear in the close-up');
      flush();
    }
  }
  function until(predicate, seconds = 60) {
    for (let frame = 0; frame < seconds * fps; frame++) {
      if (predicate()) return;
      advance(1 / fps);
    }
    assert.fail(`Meal did not reach the expected state: ${JSON.stringify({ bites, activity: api.activity, failures })}`);
  }
  const run = trail;
  trail = undefined;
  flush(); advance(.1);
  if (run) { trail = run; dirty = true; flush(); }
  // The asynchronous native model attachment can follow the first idle draw.
  drawn.add(bowlMesh);
  if (trail) {
    until(() => !!landing, trail.duration + 4);
    assert.deepEqual([...landing], [...trail.path.at(-1)]);
    trail = undefined;
    api.updateNativeHeight(landing);
    save.pet.lastInteractionAt = now;
    dirty = true; flush(); advance(.3);
  }
  api.startActivity('bowlEat', bowlId, now); flush();
  if (landing) {
    const drop = api.activity?.plan.steps[api.activity.stepIndex].native;
    assert.ok(drop?.jump && !drop.blocked, 'The Eat command must start by jumping off the shelf');
    assert.deepEqual([...drop.path[0]], [...landing]);
  }
  return { bites, failures, advance, until, get api() { return api; }, get fullness() { return save.pet.stats.hunger; },
    stop() { api.returnHome(); flush(); }, start() { api.startActivity('bowlEat', 'bowl'); flush(); } };
}

for (const fps of [30, 60, 120]) {
  const meal = mealHarness({ fullness: 0, fps, shelf: true, refreshOptions: true, compiled: fps === 60 });
  meal.until(() => meal.fullness === 100);
  assert.equal(meal.bites.length, 20);
  assert.deepEqual(meal.failures, []);
}
console.log('Verified the furnished living room shelf to bowl at 30, 60 and 120 FPS.');
const { biteFrames: contacts, bowlLevels } = JSON.parse(fs.readFileSync('constants/cat-meal.json', 'utf8'));
for (const fps of [30, 60, 120]) {
  const meal = mealHarness({ fps, compiled: fps === 60 });
  meal.until(() => meal.bites.length === 1);
  assert.equal(Math.round(meal.fullness), 41);
  meal.advance(.5);
  assert.equal(meal.api.activity?.plan.steps[meal.api.activity.stepIndex].mood, 'eating', 'The real renderer must keep eating after the first bite');
  meal.until(() => meal.api.activity?.plan.steps[meal.api.activity.stepIndex].returnHome);
  assert.equal(meal.bites.length, 13, 'A 36-percent-full cat needs thirteen actual bites');
  assert.equal(meal.fullness, 100, 'The cat can leave the bowl only when full');
  meal.bites.forEach(({ eatingFrame }, index) => {
    const contact = contacts[index % contacts.length];
    assert.ok(eatingFrame >= contact - .001 && eatingFrame <= contact + 1,
      `Bite ${index + 1} must coincide with muzzle contact at frame ${contact}, saw ${eatingFrame}`);
  });
  assert.equal(meal.bites.filter(bite => bite.finished).length, 1);
  assert.deepEqual(meal.failures, []);
}
for (const fullness of [0, 74.8, 95, 99.75]) {
  const meal = mealHarness({ fullness });
  meal.until(() => meal.api.activity?.plan.steps[meal.api.activity.stepIndex].returnHome);
  assert.equal(meal.fullness, 100);
  assert.equal(meal.bites.length, Math.max(1, Math.ceil((100 - Math.round(fullness)) / 5)));
  assert.deepEqual(meal.failures, []);
}
{
  const meal = mealHarness({ fullness: 26, compiled: true, refreshOptions: true });
  meal.until(() => meal.fullness === 100);
  assert.equal(meal.bites.length, 15, 'Parent option refreshes and the hungry threshold cannot stop a meal');
  assert.deepEqual(meal.failures, []);
}
{
  const meal = mealHarness({ fullness: 20 });
  meal.until(() => meal.bites.length === 4);
  assert.equal(Math.round(meal.fullness), 40);
  meal.stop(); meal.advance(5);
  assert.equal(meal.bites.length, 4);
  meal.start(); meal.until(() => meal.api.mealProgress !== null);
  assert.equal(meal.api.mealProgress.total, 12, 'Fractional care decay cannot add a thirteenth restart segment at displayed 40%');
  meal.until(() => meal.fullness === 100);
  meal.advance(3);
  assert.equal(meal.bites.length, 16, 'Restart reaches 100% on the twelfth remaining bite without a duplicate 100% bite');
}
for (const { reduced, stoppedAfter } of [{ reduced: false, stoppedAfter: 1 }, { reduced: true, stoppedAfter: 7 }]) {
  const meal = mealHarness({ compiled: true, reduced });
  meal.until(() => meal.bites.length === stoppedAfter);
  const retained = meal.fullness;
  meal.stop(); meal.advance(15);
  assert.equal(meal.bites.length, stoppedAfter, 'Stopping cancels all remaining meal bites');
  assert.equal(meal.fullness, retained, 'Stopping preserves the food already eaten');
  meal.start(); meal.until(() => meal.fullness === 100);
  assert.equal(meal.bites.length, 13, 'A later Eat finishes from the saved fullness');
  assert.deepEqual(meal.failures, []);
}
console.log('Verified full meals through the real scheduler, native render worklet, and saved stat updates at 30/60/120 FPS.');
console.log('Verified user interruption after the first bite and in a later helping, retained stats, restart, Reduce Motion, and React Compiler.');

// The scheduler harness has no joints. Replay the approach and bites using
// the shipped rig, including the actual turn, blend and paw IK.
function checkMealArrivals() {
  const w = rig.load('@/utils/native-room-world');
  const { catPacedPath } = rig.load('@/utils/native-cat-locomotion');
  const { buildRoomActivity, ROOM_MEAL_CONTACT_MS } = rig.load('@/utils/room-activities');
  const { createRoomActivitySegment } = rig.load('@/pet-display/registry/cat-model-registry');
  const { buildRugSurfaces } = rig.load('@/utils/native-ground-support');
  const options = { width: 361, height: 394, petSize: 48.33, sizeScale: 1.154, homeOffset: { x: .158, y: .26 },
    homeRoomId: 'livingRoom', toys: [], ownedToyIds: [], decorations: [
      { instanceId: 'bowl', decorationId: 'bowlBlue', offset: { x: .32932, y: .39738 }, scale: .8 },
      { instanceId: 'rug', decorationId: 'carpetSmall', offset: { x: -.12682, y: .28306 }, rotationDegrees: 68, scale: 4.4 },
      { instanceId: 'books', decorationId: 'booksPile', offset: { x: .3363, y: .244 }, rotationDegrees: 14, scale: .7 },
    ] };
  const room = w.buildNativeRoomWorld(options);
  const scale = room.catScale;
  const paws = ['L.front.paw', 'R.front.paw', 'L.rear.paw', 'R.rear.paw'];
  const joints = ['head', 'nose', ...paws];
  const angle = x => Math.atan2(Math.sin(x), Math.cos(x));
  const distance = (a, b) => Math.hypot(...a.map((v, k) => v - b[k])) / scale;
  rig.openSkin('orange');
  rig.enableActorCrossfade();
  for (const fps of [30, 60, 120]) for (const [direction, extra, scenario] of [
    [108, .103, 'besideRug'], [108, .103, 'floor'], [108, 0, 'besideRug'],
    [90, .35, 'edge'], [108, -.04, 'edge'], [108, -.04, 'passing'], [89.28, 1.58, 'besideRug'],
    [135, .12, 'large'], [135, .12, 'small'],
  ]) {
    const resized = scenario === 'large' || scenario === 'small';
    const layout = resized ? w.buildNativeRoomWorld({ ...options, decorations: [{ ...options.decorations[0],
      offset: { x: 0, y: 0 }, rotationDegrees: 37, scale: scenario === 'large' ? 2.2 : .7 }] }) : room;
    const bowl = layout.objects.find(o => o.instanceId === 'bowl');
    const heading = direction * Math.PI / 180;
    const at = r => [bowl.position[0] - Math.sin(heading) * r, w.FLOOR_Y, bowl.position[2] - Math.cos(heading) * r];
    const reach = w.foodBowlReach(bowl, layout, heading), end = at(reach), start = at(reach + extra * scale);
    const label = [fps, direction, extra, scenario].join('/');
    if (resized) assert.equal(reach, w.foodBowlReach(bowl, layout, 0), 'The round rim has no corners');
    const objects = layout.objects.filter(o => scenario !== 'floor' || o.instanceId !== 'rug').map(o => {
      if (scenario !== 'edge' || o.instanceId !== 'rug') return o;
      // Put the rotated edge between the front and back pairs.
      const [rug] = buildRugSurfaces(room), z = rug.halfZ + rug.centerZ;
      return { ...o, position: [end[0] - z * rug.sin, o.position[1], end[2] - z * rug.cos] };
    });
    const world = { ...layout, home: start, objects };
    assert.ok(w.isFree(start, world) && w.isFree(end, world), label + ': valid floor positions');
    const plan = buildRoomActivity({ ...options, nativeWorld: world }, 0, 'bowlEat', 'bowl');
    const prepare = (index, p) => w.prepareNativeStep(plan, plan.steps[index], w.catScreenPoint(p, world), world, w.FLOOR_Y).native;
    const walk = prepare(0, start);
    assert.ok(!walk.blocked && distance(walk.path.at(-1), end) < .001, label + ': keep a clear direct approach');
    const direct = catPacedPath([start, end], scale);
    if (extra > 0) assert.ok(walk.path.length === direct.length && direct.every((p, i) => distance(p, walk.path[i]) < .001),
      label + ': no steering curve on a straight path');
    // A cat still walking away at the room boundary must plant and pivot before the close-up.
    if (scenario === 'passing') walk.entryMotion = { speed: 1.8, gait: 'walk', phase: .3, tailPitch: [0,0,0,0], tailYaw: [0,0,0,0] };
    const initial = scenario === 'passing' ? heading - Math.PI : extra === 0 || scenario === 'edge' ? heading : Math.PI / 4;
    rig.resetCatActor();
    rig.render({ active: true, world, playback: rig.idle, travel: { path: [start], heading: initial, duration: 0, distance: 0, jump: false } });
    for (let i = 0; i < fps * .5; i++) rig.drawCat(1 / fps);
    let arrived, rotation = 0, previous = initial;
    const raised = paws.map(() => false), lifts = paws.map(() => 0);
    rig.render({ active: true, world, playback: rig.walking, activityKey: 'approach',
      travel: { ...walk, awaitCompletion: true }, onRoomStepComplete: (_, p) => { arrived = p; } });
    for (let i = 0; i < fps * 5 && !arrived; i++) {
      rig.drawCat(1 / fps);
      const state = rig.actorState();
      const frameTurn = Math.abs(angle(state.heading - previous));
      assert.ok(frameTurn <= 6 / fps + .0001, label + ': abrupt rotation at frame ' + i);
      rotation += frameTurn;
      previous = state.heading;
      paws.forEach((name, j) => {
        const height = (rig.point(name)[1] - w.FLOOR_Y - (state.pawLifts[j] ?? 0)) / scale;
        if (!raised[j] && height > .115) { raised[j] = true; lifts[j]++; }
        if (height < .105) raised[j] = false;
      });
    }
    assert.ok(arrived && distance(arrived, end) < .001, label + ': exact arrival');
    assert.equal(rig.actorState().stopFeet.length, 0, label + ': all four feet settled');
    assert.ok(rotation <= Math.abs(angle(heading - initial)) + .01, label + ': no turn away and back');
    assert.ok(Math.abs(angle(heading - previous)) < .01, label + ': face the food before the close-up');
    if (scenario === 'edge') assert.ok(Math.max(...rig.actorState().pawLifts) - Math.min(...rig.actorState().pawLifts) > .05 * scale);
    if (extra === .35 || extra === 0) assert.deepEqual(lifts, paws.map(() => extra ? 1 : 0), label + ': no extra paw lifts');
    const meal = prepare(1, arrived);
    assert.ok(!meal.blocked && meal.bowlScale === bowl.scale);
    const stance = joints.map(rig.point);
    rig.render({ active: true, world, travel: meal, activityKey: 'meal', playback: { kind: 'segment',
      segment: createRoomActivitySegment('eating', false, plan.steps[1].animationFps) } });
    const biteAt = ROOM_MEAL_CONTACT_MS.map(ms => Math.round(fps * ms / 1000));
    const fullHelping = resized || (extra === .103 && scenario === 'besideRug');
    let previousNose = stance[1], biteHeight = 0;
    for (let i = 0; i < (fullHelping ? fps * meal.duration : biteAt[0]); i++) {
      rig.drawCat(1 / fps);
      const state = rig.actorState();
      assert.ok(distance(state.position, end) < .001 && Math.abs(angle(state.heading - heading)) < .01);
      joints.forEach((name, j) => {
        if (i === 0 || j >= 2) assert.ok(distance(rig.point(name), stance[j]) < .02, label + ': ' + name + ' moved at ' + i);
      });
      const nose = rig.point('nose');
      assert.ok(distance(nose, previousNose) * fps < 3, label + ': abrupt muzzle movement at ' + i);
      previousNose = nose;
      const bite = biteAt.indexOf(i + 1);
      if (bite >= 0) {
        const [x, y, z] = rig.point('mouth.open');
        const level = bowl.position[1] + bowlLevels[bite] * bowl.scale;
        assert.ok(Math.abs(y - level) < .035 * scale && nose[1] > level, label + ': muzzle at layer ' + bite);
        const foodRadius = scenario === 'large' ? .145 : .13;
        assert.ok(Math.hypot(x - bowl.position[0], z - bowl.position[2]) < foodRadius * bowl.scale, label + ': inside rim');
        if (scenario === 'large') assert.ok(rig.point('head')[1] > bowl.position[1] + .2 * bowl.scale + .32 * scale,
          label + ': keep the cheek clear of the tall rim');
        biteHeight = nose[1];
      }
      if (biteAt.includes(i + 1 - Math.round(fps * .3)))
        assert.ok(nose[1] > biteHeight + .15 * scale, label + ': clear the food to chew');
    }
    if (fullHelping) assert.ok(distance(previousNose, stance[1]) < .02, label + ': settle before the next helping');
  }
  console.log('Verified close approaches, planted paws, five food levels and chewing at 30/60/120 FPS, including rug-edge arrivals.');
}
checkMealArrivals();
