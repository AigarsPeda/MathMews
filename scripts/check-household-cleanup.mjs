/** Residents return decorations the cat knocked over. Drives the actual
 * NativeHousehold planning effect and render worklet, then checks the hands
 * against both shipped GLBs. Run one part with: contact, lamp, orders, day. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import { transformFileSync } from '@babel/core';

const part = process.argv[2];
const runs = (name) => !part || part === name;
const localRequire = createRequire(import.meta.url);

// A simulated clock drives retries, planning and the game day together.
let now = 1_800_000_000_000;
class Clock extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
}
let slots = [], cursor = 0, effects = [], draw, jsQueue = [], created = [];
const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
function memo(make, deps) {
  const i = cursor++;
  if (!slots[i] || !same(slots[i].deps, deps)) slots[i] = { deps, value: make() };
  return slots[i].value;
}
const shared = (value) => { const o = { value }; created.push(o); return o; };
class Matrix {
  constructor(p = [0, 0, 0]) { this.translation = p; }
  translate(p) { return new Matrix(this.translation.map((v, i) => v + p[i])); }
  rotate() { return this; }
  scaling() { return this; }
}
const drawn = new Map();
const managers = {
  transformManager: {
    createIdentityMatrix: () => new Matrix(),
    setTransform: (entity, matrix) => drawn.set(entity.name, matrix.translation),
  },
  renderableManager: { setMorphWeights() {} },
  scene: { addEntity() {}, removeEntity() {} },
};
const mocks = {
  react: {
    memo: (fn) => fn,
    useMemo: memo,
    useCallback: (fn, deps) => memo(() => fn, deps),
    useRef: (value) => memo(() => ({ current: value }), []),
    useEffect(fn, deps) {
      const i = cursor++;
      if (same(slots[i]?.deps, deps)) return;
      const old = slots[i];
      effects.push(() => { old?.stop?.(); slots[i] = { deps, stop: fn() }; });
      slots[i] = { ...old, deps };
    },
  },
  'react-native': { Dimensions: { get: () => ({ width: 390, height: 844 }) }, PixelRatio: { roundToNearestPixel: (n) => n } },
  'react-native-worklets-core': {
    useSharedValue: (value) => memo(() => shared(value), []),
    Worklets: { createSharedValue: shared, createRunOnJS: (fn) => (...args) => jsQueue.push({ wait: 2, run: () => fn(...args) }) },
  },
  'react-native-filament': {
    RenderCallbackContext: { useRenderCallback(fn, deps) { draw = memo(() => fn, deps); } },
    useFilamentContext: () => managers,
    useModel: (file) => memo(() => ({
      state: 'loaded', rootEntity: { name: 'root ' + file },
      asset: { getFirstEntityByName: (name) => ({ name }), getRenderableEntities: () => [] },
    }), [file]),
  },
  './use-model-shadows': { useModelShadows() {} },
  // The rig is measured separately. Keep every scheduling branch here.
  './use-household-actor': {
    useHouseholdActor: (id) => memo(() => {
      const value = Object.fromEntries(['hidden', 'dynamics', 'bodyTime', 'wearing', 'hem', 'quilt', 'folds', 'bends', 'shoulders',
        'spineState', 'grip', 'expression', 'breathing', 'hairState', 'gaze', 'sofaPose'].map((key) => [key, { value: undefined }]));
      return { ...value, root: { name: id }, animator: { applyAnimation() {}, applyCrossFade() {}, updateBoneMatrices() {} } };
    }, [id]),
  },
};
const cache = new Map();
function load(id) {
  if (id in mocks) return mocks[id];
  if (id === '@react-native-async-storage/async-storage') return {};
  const file = id.startsWith('@/') ? path.resolve(id.slice(2)) : id;
  if (/\.(png|webp|mp4|glb)$/.test(file)) return file;
  const resolved = fs.existsSync(file) ? file : ['.ts', '.tsx', '.json'].map((ext) => file + ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} };
  cache.set(resolved, module);
  if (resolved.endsWith('.json')) return (module.exports = JSON.parse(fs.readFileSync(resolved, 'utf8')));
  const { outputText } = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, { module, exports: module.exports, require: load, Date: Clock, Math, Set, Map, console,
    setInterval: (fn) => (timer = fn), clearInterval: () => (timer = undefined) });
  return module.exports;
}
let timer;

const { NativeHousehold } = load('@/components/pet/native/NativeHousehold');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomObjectScale } = load('@/constants/room-scale');
const { apartmentGeometry, apartmentObjects, apartmentOffset } = load('@/utils/apartment-world');
const { FLOOR_Y } = load('@/utils/native-room-world');
const { cleanupTrailProp, trailKnockPose, trailProps } = load('@/utils/native-trail-knock');
const { armReach, householdFloor, reachStance } = load('@/utils/household');
const { tidyingPerson } = load('@/utils/household-cleanup');

const frame = { width: 360, height: 453, sizeScale: roomObjectScale(360) };
const rooms = apartmentTestWorlds(load, frame);
const layout = apartmentObjects(rooms, 'livingRoom').objects;
const floor = householdFloor(layout);
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

// Every loose decoration in the furnished home, each way it can fall.
// The room itself writes the job, so the grip and the points are the real ones.
const landed = (plan, n) => {
  const exit = plan.exits[n % plan.exits.length];
  return { cat: plan.center, paws: [], fall: { exit, slide: 0.1, flight: exit.flight, time: 9, settled: true } };
};
const falls = PLAN_ROOMS.flatMap(({ id }) => {
  const objects = layout.filter((o) => o.apartmentTarget?.room === id);
  return [...trailProps(objects, apartmentOffset(id))].map(([instanceId, plan]) => {
    const object = objects.find((o) => o.instanceId === instanceId);
    const key = id + ':' + instanceId + ':' + object.modelId;
    return {
      modelId: object.modelId, room: id, key, plan, shelf: objects.find((o) => o.instanceId === object.supportId),
      job(n = 0) {
        const queue = { value: [] };
        cleanupTrailProp(key, plan, landed(plan, n), queue);
        return queue.value[0];
      },
    };
  });
});
const lamp = falls.find((f) => f.modelId === 'lampTableCeramic');
assert.ok(lamp && lamp.room === 'livingRoom' && lamp.job().to[1] > 1.3, 'the living room lamp stands on its shelf');
const spare = [-2.4, FLOOR_Y, 7.8]; // Out of everyone's way.

function home(hour, options = {}) {
  slots = []; effects = []; jsQueue = []; created = []; timer = undefined;
  drawn.clear();
  now += 86_400_000;
  const started = now;
  const cleanup = { value: [] }, cat = { value: options.cat ?? spare }, notices = [];
  const controls = { catSeat: () => undefined, reserveCat() {}, notify: (task, state) => notices.push({ task, state }) };
  const props = {
    cleanup, controls, cat, readFloor: () => floor, onPower() {}, onDraw() {}, pencil: { value: undefined },
    trafficLanes: { value: [] }, appliances: { value: undefined }, leafFall: { value: undefined }, active: true, reduceMotion: false,
    clock: { worldMs: hour * 3600000, realMs: started, speed: 1 }, ...options.props,
  };
  const render = () => {
    cursor = 0;
    NativeHousehold(props);
    while (effects.length) effects.shift()();
  };
  render();
  const command = created.find((o) => o.value?.trips), playback = created.find((o) => o.value?.actors);
  assert.ok(command && playback);
  const seen = new Map(), carriers = new Set();
  let deepest = 0;
  let time = 0;
  const self = {
    cleanup, cat, notices, controls, props, render, carriers,
    get scene() { return command.value; },
    get frame() { return playback.value; },
    get time() { return time; },
    get deepest() { return deepest; },
    fall(prop, n = 0) {
      const { key, plan } = prop;
      assert.ok(!seen.has(key));
      const state = cleanupTrailProp(key, plan, landed(plan, n), cleanup);
      seen.set(key, { ...prop, state, at: trailKnockPose(plan, state.fall).position, lift: 0, since: time });
    },
    step(fps = 60) {
      now += 1000 / fps;
      time += 1 / fps;
      const before = drawn.has('alex') && { alex: drawn.get('alex'), mia: drawn.get('mia') };
      draw({ timeSinceLastFrame: 1 / fps });
      if (timer && Math.floor(time * 4) !== Math.floor((time - 1 / fps) * 4)) timer();
      const due = jsQueue.filter((o) => --o.wait <= 0);
      jsQueue = jsQueue.filter((o) => o.wait > 0);
      for (const call of due) call.run();
      if (before && !props.reduceMotion) for (const id of ['alex', 'mia'])
        assert.ok(flat(before[id], drawn.get(id)) < 2.4 / fps + 0.002, id + ' jumped ' + flat(before[id], drawn.get(id)));
      const holding = cleanup.value.filter((o) => o.position && !o.done);
      assert.ok(holding.length <= 1, 'one decoration at a time');
      for (const job of cleanup.value) {
        const was = seen.get(job.id), p = job.position ?? job.from;
        if (job.position && !job.done) {
          assert.ok(p[1] > FLOOR_Y + 0.02);
          const who = tidyingPerson(command.value, playback.value);
          assert.ok(who, 'a decoration floated without anyone');
          carriers.add(who);
          assert.ok(flat(drawn.get(who), p) < 1.02, who + ' is too far from the object');
          // Nothing it passes over may cut into the piece it belongs on.
          const { plan, shelf } = was;
          if (shelf && job.lift === 1) {
            const inside = Math.min(...[0, 2].flatMap((k) => {
              const half = k ? plan.extentZ : plan.extentX;
              return [p[k] + half - shelf.min[k], shelf.max[k] - p[k] + half];
            }), plan.center[1] - p[1], p[1] + plan.halfY - shelf.min[1]);
            if (inside > deepest) deepest = inside;
          }
        }
        if (job.done) {
          assert.ok(distance(p, job.to) < 1e-6, 'done away from its shelf');
          assert.equal(job.lift, 1);
          assert.ok(Math.abs(job.turn) < 1e-9);
        }
      }
      // The room draws the carried mesh and removes finished jobs.
      for (const [key, was] of seen) {
        was.state = cleanupTrailProp(key, was.plan, was.state, cleanup);
        const pose = was.state && trailKnockPose(was.plan, was.state.fall);
        const position = pose ? pose.position : was.plan.center;
        const lift = pose ? 1 - pose.angle / was.state.fall.exit.target : 1;
        if (!props.reduceMotion) {
          assert.ok(distance(position, was.at) < 3.2 / fps + 0.004, key + ' teleported ' + distance(position, was.at) + ' m');
          assert.ok(lift >= was.lift - 1e-9 && lift - was.lift < 9 / fps, key + ' snapped upright');
        }
        was.at = position;
        was.lift = lift;
        if (was.state) continue;
        self.finished.push({ id: key, took: time - was.since });
        seen.delete(key);
      }
    },
    finished: [],
    until(test, limit, message, fps) {
      const end = time + limit;
      while (!test()) {
        assert.ok(time < end, message + ' after ' + limit + ' s: ' + JSON.stringify({
          jobs: cleanup.value, trips: ['alex', 'mia'].map((id) => {
            const { activity, errand, carrying } = command.value.trips[id], a = playback.value.actors[id];
            return { activity, item: errand?.item, carrying, done: a.done, elapsed: a.elapsed, waiting: a.waiting, attempts: a.attempts, at: a.position };
          }),
        }));
        self.step(fps);
      }
    },
    run(seconds, fps) { const end = time + seconds; while (time < end) self.step(fps); },
    move(id, to) {
      const was = seen.get(id);
      was.plan = { ...was.plan, center: to };
      was.shelf = undefined;
      cleanup.value = cleanup.value.map((o) => (o.id === id ? { ...o, to } : o));
    },
    drop(id) { cleanup.value = cleanup.value.filter((o) => o.id !== id); seen.delete(id); },
  };
  return self;
}
const free = (h) => {
  assert.equal(h.scene.inventory.locations.Loose, undefined);
  assert.equal(h.scene.inventory.loose, undefined);
};
// A different activity must follow. Nobody may stay by the shelf.
function resumes(h) {
  h.until(() => !h.scene.inventory.loose, 90, 'still holding on to the errand');
  free(h);
  const seen = new Set();
  const end = h.time + 60;
  while (h.time < end) { h.step(30); seen.add(h.scene.trips.alex.activity + h.scene.trips.mia.activity); }
  assert.ok(seen.size > 1, 'the day did not go on');
}

if (runs('contact')) {
  // Undefined closures only fail on the drawing thread.
  for (const name of ['household-cleanup', 'household-props', 'household-motion']) {
    const compiled = transformFileSync('utils/' + name + '.ts', { caller: { name: 'metro', platform: 'ios' } });
    const exports = {};
    vm.runInNewContext(compiled.code, { exports, require: (id) => (id.startsWith('@/') ? load(id) : localRequire(id)), global: { Error } });
    for (const [key, fn] of Object.entries(exports))
      for (const [member, value] of Object.entries(fn?.__closure ?? {})) assert.notEqual(value, undefined, name + '.' + key + '.' + member);
  }
  const rig = await import('./check-cat-turning.mjs');
  const get = rig.load;
  const { beginScene, advanceScene } = get('@/utils/household-motion');
  const { householdLegs, plantHouseholdFeet } = get('@/utils/native-household-legs');
  const { householdArms, reachHouseholdProps, finishShoulders } = get('@/utils/native-household-arms');
  const { shoulderFrame } = get('@/utils/native-household-girdle');
  const { followAction } = get('@/utils/native-household-gestures');
  const { handTargets, propsAt } = get('@/utils/household-props');
  rig.enableActorCrossfade();
  const wait = (x) => ({ activity: 'wait', path: [[x, FLOOR_Y, 40]], facing: 0 });
  let worst = 0, checks = 0;
  const start = home(10.4).frame.actors.alex.position;
  for (const id of ['alex', 'mia']) {
    const { asset, transforms: m, rootEntity, animator } = rig.openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
    const suffix = id === 'alex' ? '' : '.001', I = m.createIdentityMatrix();
    const arms = householdArms(asset, m, suffix), legs = householdLegs(asset, m, suffix);
    // Then from as far as the planner likes to stand, at every height.
    const far = [0.1, 0.22, 0.38, 0.6, 1.1, 1.61, 1.75, 1.9].filter((y) => armReach(id, y)).map((y) => {
      const point = [start[0] + armReach(id, y), y, start[2]];
      return { modelId: 'at arm\'s length', room: 'livingRoom', stance: { goal: start }, job: () => ({ ...lamp.job(), gripHeight: 0, from: point, to: point }) };
    });
    for (const fall of [...falls, ...far]) for (const activity of ['take', 'put', ...(fall === lamp ? ['walk up'] : [])]) {
      const job = fall.job(1), point = activity === 'take' ? job.from : job.to;
      const stance = fall.stance ?? reachStance(floor, start, point, [], job.radius, armReach(id, point[1]));
      assert.ok(stance, fall.modelId + ' has no approach');
      const front = Math.atan2(stance.goal[0] - point[0], stance.goal[2] - point[2]);
      const spot = { room: fall.room, point, goal: stance.goal, front };
      // Walk up to the shelf from the open side as well.
      const from = [stance.goal[0] + 1.7 * Math.sin(front), stance.goal[1], stance.goal[2] + 1.7 * Math.cos(front)];
      const walkUp = activity === 'walk up', put = walkUp || activity === 'put';
      const trip = { activity: put ? 'put' : 'take', path: walkUp ? [from, stance.goal] : [stance.goal], goal: stance.goal, facing: front + Math.PI, carrying: put,
        errand: { item: 'Loose', loose: 'k', spot, stop: [fall.room, put ? 'put' : 'take'] } };
      const loose = { id: job.id, key: 'k', radius: job.radius, gripHeight: job.gripHeight ?? 0, yaw: front + Math.PI, home: spot };
      const scene = { trips: { alex: wait(-8), mia: wait(8), maple: wait(12), [id]: trip },
        inventory: { loose, locations: { Loose: trip.carrying ? id : spot }, food: {} } };
      let state = beginScene(scene), history, error = 0, held = 0, face = Infinity, top = 0;
      for (let i = 0; i < 480; i++) {
        state = advanceScene(scene, state, 1 / 60, [20, FLOOR_Y, 20]);
        const actor = state.actors[id];
        if (actor.done) break;
        animator.applyAnimation(0, actor.sample);
        if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
        if (actor.feet) plantHouseholdFeet(m, I, legs, actor.feet, actor);
        m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
        const props = propsAt(scene, state).result;
        followAction(m, arms, actor, props.Loose.p, trip);
        const targets = handTargets(trip, actor, props);
        const shoulder = shoulderFrame(history, 1 / 60, [0, 0], false);
        if (targets) reachHouseholdProps(m, I, arms, legs, targets, actor.position, actor.heading, actor.feet, shoulder);
        finishShoulders(m, I, arms, shoulder);
        history = shoulder.next;
        if (walkUp) {
          face = Math.min(face, flat(m.getWorldTransform(arms.head).translation, props.Loose.p));
          top = Math.max(top, props.Loose.p[1]);
        }
        if (targets?.weight !== 1) continue;
        held++;
        for (const [k, arm] of arms.arms.entries())
          error = Math.max(error, distance(m.getWorldTransform(arm.palm).translation, k ? targets.right : targets.left));
      }
      assert.ok(held > 60, 'no contact');
      worst = Math.max(worst, error);
      checks++;
      console.log(id.padEnd(5), activity, fall.modelId.padEnd(17), 'stand', flat(stance.goal, point).toFixed(2), 'height', point[1].toFixed(2),
        'palm error', (error * 1000).toFixed(1), 'mm', walkUp ? 'raised to ' + top.toFixed(2) + ' closest to the neck ' + face.toFixed(2) + ' shade ' + lamp.plan.extentX.toFixed(2) : '');
      if (fall === lamp) assert.ok(error < 0.02, id + ' does not hold the lamp');
      else assert.ok(error < 0.05, id + ' misses ' + fall.modelId);
    }
  }
  console.log('Verified', checks, 'grips on both models, largest palm error', (worst * 1000).toFixed(1), 'mm.');
}

if (runs('trail')) {
  const geometry = apartmentGeometry(layout);
  for (const { id } of PLAN_ROOMS) {
    const objects = apartmentObjects(rooms, id).objects;
    assert.equal(apartmentGeometry(objects), geometry, 'A change of owner keeps the household grid');
    assert.deepEqual(householdFloor(objects), floor, id + ' has identical obstacles and tasks');
  }
  const edited = { ...rooms, livingRoom: { ...rooms.livingRoom, objects: [] } };
  assert.notEqual(apartmentGeometry(apartmentObjects(edited, 'livingRoom').objects), geometry);
  const viewport = { value: { x: 0, y: 0, scale: 1, width: 360, height: 453, room: 'livingRoom' } };
  const invitations = { value: undefined };
  const h = home(12, { props: { viewport, invitations } });
  const callback = draw;
  const clock = { value: { remaining: 20, count: 0 } };
  for (const enabled of [true, false, true]) {
    invitations.value = enabled ? clock : undefined;
    h.props.onLine = () => {};
    h.render();
    assert.equal(draw, callback, 'Restoring the room must not reinstall the residents');
    const remaining = clock.value.remaining;
    h.step();
    assert.equal(clock.value.remaining < remaining, enabled, 'Invitations only advance outside the trail');
  }
  console.log('Verified stable resident animation and navigation through trail exits in seven rooms.');
}

if (runs('lamp')) {
  const took = [], deep = [];
  // The lamp falls at any point of a morning, in each free direction.
  for (const [n, delay] of [0, 0.4, 7, 19, 33, 52, 71, 90].entries()) {
    const h = home(10.2 + 0.4 * n);
    h.run(delay, 30);
    h.fall(lamp, n);
    h.until(() => h.finished.length, 110, 'the lamp is still down', n % 2 ? 60 : 30);
    took.push(+h.finished[0].took.toFixed(1));
    deep.push(h.deepest);
    assert.equal(h.cleanup.value.length, 0);
    if (n < 3) resumes(h);
    // The same lamp can fall again.
    if (n === 2) {
      h.fall(lamp, 1);
      h.until(() => h.finished.length === 2, 110, 'the second fall was ignored');
    }
  }
  console.log('Returned the living room lamp in', took.join(', '), 's. Deepest inside the shelf', deep.map((v) => (v * 100).toFixed(1)).join(', '), 'cm.');
  assert.ok(Math.max(...deep) < 0.005, 'the lamp cuts into its shelf');
}

if (runs('orders')) {
  const carry = (h) => h.until(() => h.cleanup.value.some((o) => o.lift === 1 && !o.done) && h.scene.trips[tidyingPerson(h.scene, h.frame)].activity === 'put',
    110, 'nobody picked it up');
  {
    // Paused: nothing may move, and the same carry continues afterwards.
    const h = home(10.4);
    h.fall(lamp);
    carry(h);
    const p = h.cleanup.value[0].position, who = tidyingPerson(h.scene, h.frame);
    h.props.active = false; h.render(); h.run(5);
    assert.deepEqual([...h.cleanup.value[0].position], [...p]);
    h.props.active = true; h.render();
    h.until(() => h.finished.length, 40, 'did not continue after a pause');
    assert.deepEqual([...h.carriers], [who]);
  }
  {
    // A player's order waits for the shelf, then runs.
    const h = home(10.4);
    h.fall(lamp);
    carry(h);
    const person = tidyingPerson(h.scene, h.frame);
    h.controls.current.assign({ person, action: 'stretch', room: 'livingRoom' });
    assert.equal(tidyingPerson(h.scene, h.frame), person, 'dropped in mid-air');
    h.until(() => h.finished.length, 40, 'the order interrupted the return');
    h.until(() => h.notices.some((o) => o.state === 'finished'), 60, 'the order was lost');
  }
  {
    // Before the pickup the order wins, and the lamp waits its turn.
    const h = home(10.4);
    h.fall(lamp);
    h.until(() => tidyingPerson(h.scene, h.frame), 90, 'nobody set off');
    h.run(0.5);
    const person = tidyingPerson(h.scene, h.frame);
    h.controls.current.assign({ person, action: 'stretch', room: 'livingRoom' });
    assert.notEqual(tidyingPerson(h.scene, h.frame), person);
    h.until(() => h.finished.length, 120, 'the lamp was forgotten');
    assert.ok(h.notices.some((o) => o.state === 'finished'));
  }
  {
    // Sold or moved to storage while someone holds it.
    const h = home(10.4);
    h.fall(lamp);
    carry(h);
    h.drop(h.cleanup.value[0].id);
    h.until(() => !h.scene.inventory.loose, 5, 'kept carrying a removed lamp');
    resumes(h);
  }
  {
    // The shelf moved 60 cm along the wall during the walk.
    const h = home(10.4);
    h.fall(lamp);
    carry(h);
    const [x, y, z] = lamp.plan.center;
    h.move(lamp.key, [x, y, z + 0.6]);
    h.until(() => h.finished.length, 60, 'did not follow the shelf');
  }
  {
    // The cat settles in front of the shelf, then leaves.
    const h = home(10.4);
    h.fall(lamp);
    carry(h);
    h.cat.value = [...h.scene.trips[tidyingPerson(h.scene, h.frame)].goal];
    h.run(35);
    const early = h.finished.length;
    h.cat.value = spare;
    if (!early) h.until(() => h.finished.length, 40, 'did not retry behind the cat');
    console.log('Cat in front of the shelf:', early ? 'returned from the side' : 'waited and retried');
    resumes(h);
  }
  {
    // The cat lies down beside the lamp on the floor.
    const h = home(10.4, { cat: [lamp.job().from[0] + 0.3, FLOOR_Y, lamp.job().from[2]] });
    h.fall(lamp);
    h.until(() => h.finished.length, 110, 'the lamp beside the cat stays down');
  }
  {
    // Mia cannot reach the top shelf with both hands. Alex goes, every time.
    for (const delay of [0, 19, 52]) {
      const h = home(10.4);
      h.run(delay, 30);
      const { plan } = lamp, [x, , z] = plan.center;
      h.fall({ ...lamp, shelf: undefined, plan: { ...plan, center: [x, 1.9, z] } });
      h.until(() => h.finished.length, 160, 'nobody returned it to the top shelf', 30);
      assert.deepEqual([...h.carriers], ['alex']);
    }
  }
  {
    // Reduce Motion uses still poses. The lamp goes straight to its shelf.
    const h = home(10.4, { props: { reduceMotion: true } });
    h.fall(lamp);
    let floated = false;
    h.until(() => { floated ||= h.cleanup.value.some((o) => o.position && !o.done); return h.finished.length; }, 60, 'Reduce Motion never returned it');
    assert.ok(!floated);
  }
  {
    // Nobody gets out of bed for it. It waits until they are up.
    const h = home(2);
    h.fall(lamp);
    h.run(45, 30);
    assert.ok(h.scene.night && !h.finished.length && !h.cleanup.value[0].position);
  }
  console.log('Verified pauses, player orders, a removed lamp, a moved shelf, the cat on the way, Reduce Motion and night.');
}

if (runs('day')) {
  // Everything at once, then one fall after another through meals and chats.
  {
    const h = home(10.4);
    for (const fall of falls) h.fall(fall, 2);
    h.until(() => h.finished.length === falls.length, 300, 'some are still down', 30);
    console.log('Returned', falls.length, 'decorations from', new Set(falls.map((f) => f.room)).size, 'rooms in', h.time.toFixed(0), 's.');
    resumes(h);
  }
  const slow = [], deep = [];
  for (const hour of [9, 12.2, 18.1, 19.4]) {
    const h = home(hour);
    const met = new Set();
    let n = 0, next = 3;
    while (h.time < 420) {
      h.step(30);
      met.add(h.scene.trips.alex.activity);
      if (h.time < next || h.cleanup.value.length) continue;
      next = h.time + 23 + (n * 7) % 31;
      h.fall(falls[n % falls.length], n);
      n++;
    }
    h.until(() => !h.cleanup.value.length, 150, 'unfinished at the end', 30);
    assert.ok(met.has('eat') || hour === 19.4, 'the meal never happened at ' + hour);
    assert.ok(met.size > 5, 'the routine stalled at ' + hour);
    assert.ok(h.finished.length === n && n > 4);
    if (hour < 19) {
      // Once things calm down the dishes are eaten from and put away.
      const { PlateA, PlateB } = h.scene.inventory.locations;
      const home = (h.homes ??= load('@/utils/household-routine').furnishing(floor).homes);
      const away = (key) => { const o = h.scene.inventory.locations[key]; return o?.point && distance(o.point, home[key].point) < 0.01; };
      assert.ok(PlateA && PlateB);
      h.until(() => h.scene.inventory.food.PlateB === 'empty' && ['Bowl', 'PlateA', 'PlateB'].every(away), 400, 'the meal was abandoned', 30);
    }
    deep.push(h.deepest);
    slow.push(Math.max(...h.finished.map((o) => o.took)));
    assert.equal(h.carriers.size, 2, 'the same person does everything');
    console.log('From', hour, 'returned', n, 'in 7 min, slowest', slow.at(-1).toFixed(0), 's. Alex also:', [...met].join(' '));
  }
  assert.ok(Math.max(...deep) < 0.005, 'a decoration cuts into its furniture');
  console.log('Deepest any decoration cut into its furniture:', deep.map((v) => (v * 100).toFixed(1)).join(', '), 'cm.');
}
