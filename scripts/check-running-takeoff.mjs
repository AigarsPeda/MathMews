/** Ordinary room commands must carry a brisk run into a low climb, with the
 * same solver as drawn trails, and keep quiet walks and tight rooms as before. */
import assert from 'node:assert/strict';
import { actorState, drawCat, enableActorCrossfade, idle, openSkin, point, render, resetCatActor } from './check-cat-turning.mjs';
import { createGameLoader } from './game-loader.mjs';
const load = createGameLoader();
const { playRoom, playOptions } = load('@/scripts/native/apartment-play/room');
const trail = load('@/utils/cat-trail/running-takeoff');
const { linkRunningTakeoffs, planRunningApproach } = load('@/utils/cat-running-takeoff');
const { buildRoomActivity, buildRoomExit } = load('@/utils/room-activities');
const { prepareNativeStep, catScreenPoint, findCatRoomRoute } = load('@/utils/native-room-world');
const { catFlightClear } = load('@/utils/native-cat-clearance');
const { clearLine } = load('@/utils/native-room-collisions');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const { paceCatLegs, pathLength } = load('@/utils/native-room-navigation');
const { catMotionSample } = load('@/utils/native-cat-locomotion');
const { planCatJump } = load('@/utils/cat-takeoff');
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

const room = playOptions(playRoom('pranks')), world = room.nativeWorld, scale = world.catScale;
const table = world.objects.find(o => o.instanceId === 'play-table');
function prepare(plan, from = world.home, { rooms = world, edit = step => step } = {}) {
  const steps = [];
  let at = from;
  plan = { ...plan, steps: [...plan.steps] };
  for (const [i, raw] of plan.steps.entries()) {
    const step = prepareNativeStep(plan, edit(raw, i), catScreenPoint(at, rooms), rooms, at[1]);
    assert.ok(!step.native.blocked, plan.kind + ' step ' + i);
    assert.ok(pathLength([at, step.native.path[0]]) < .02, plan.kind + ' step ' + i + ' starts where the last one ended');
    plan.steps[i] = step; steps.push(step); at = step.native.path.at(-1);
  }
  return { plan, steps };
}
function checkLeap(travel, w = world) {
  const [run, hop] = travel.legs;
  if(travel.path)assert.ok(Math.abs(travel.distance-pathLength(travel.path))<1e-6);
  assert.equal(travel.legs.length, 2);
  assert.ok(run.kind === 'walk' && run.gait === 'run' && run.through && hop.runningPush > 0 && !hop.turnDuration);
  assert.ok(run.path.every((p, i) => !i || clearLine(run.path[i - 1], p, w)), 'floor sweep');
  assert.ok(catFlightClear(...hop.path, hop.arcHeight, w, true), 'flight sweep');
  assert.ok(pathLength([run.path.at(-1), hop.path[0]]) < 1e-6);
  const [from, to] = hop.path;
  assert.ok(turn(run.exitHeading, Math.atan2(to[0] - from[0], to[2] - from[2])) < 1e-6, 'one tangent through takeoff');
  assert.ok(Math.abs(travel.duration - run.duration - hop.duration) < 1e-6);
  // Horizontal speed on both sides of lift-off, from the playback clock.
  const lift = run.duration, d = .01, at = t => catMotionSample(travel.legs, t).position;
  const speed = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]) / d;
  const before = speed(at(lift - 2 * d), at(lift - d)), after = speed(at(lift + d), at(lift + 2 * d));
  assert.ok(Math.abs(before / after - 1) < .03, 'lift-off keeps the running speed ' + before + ' ' + after);
}

// The reported table. Its vase used to send the cat around the back.
const sit = buildRoomActivity(room, 0, 'sofaSit', 'play-table');
const visit = prepare(sit), [entry, settle, rest, leave] = visit.steps;
checkLeap(entry.native);
assert.ok(entry.native.duration < 2.6 && entry.native.distance < 11 * scale, 'direct approach');
assert.ok(entry.native.path.at(-1)[1] > FLOOR_Y + scale);
assert.ok(settle.animation === 'idle' && !settle.native.jump && settle.native.duration < .2, 'no second jump on the spot');
assert.equal(rest.animation, 'sit');
assert.ok(leave.native.jump && leave.native.path.at(-1)[1] === FLOOR_Y);
assert.ok(leave.native.path.at(-1)[2] > table.position[2], 'leave from the near side too');
// A command queued during the leap runs from the seat and must jump down.
const queued = buildRoomExit(room, visit.plan, 0, entry.position);
assert.equal(queued.steps.find(s => s.animation?.startsWith('jump') || s.animation?.startsWith('walk')).animation, 'jumpOff');

// Quiet errands, chosen gaits, short trips and joined apartment routes keep
// their ordinary pace and separate standing jump.
const separate = result => assert.ok(!result.steps[0].native.legs?.some(l => l.runningPush) && result.steps[1].native.jump);
for (const gait of ['walk', 'trot']) separate(prepare(sit, world.home, { edit: (s, i) => i ? s : { ...s, gait } }));
separate(prepare({ ...sit, kind: 'sofaSleep' }));
const joined = prepareNativeStep(sit, { ...sit.steps[0], enteringRoom: true, entryPoint: world.home }, catScreenPoint(world.home, world), world, FLOOR_Y);
assert.ok(!joined.native.legs?.length);
const near = [table.position[0], FLOOR_Y, table.max[2] + world.radius + 1.2 * scale];
separate(prepare(sit, near));

// A runway needs its full floor width. Fence it off on every side.
const top = entry.native.path.at(-1), always = () => true;
assert.ok(planRunningApproach(world.home, top, world, 'play-table', always));
const box = (min, max) => ({ instanceId: 'fence' + min, modelId: 'fence', solid: true, position: min, heading: 0, scale: 1, min, max });
const z = world.home[2] - 1.6 * scale;
const fenced = { ...world, objects: [...world.objects, box([-2.4, 0, z - .05], [2.4, .8, z])] };
assert.equal(planRunningApproach(world.home, top, fenced, 'play-table', always), undefined);
assert.equal(planRunningApproach(world.home, top, world, 'play-table', () => false), undefined);
assert.equal(planRunningApproach(world.home, [top[0], FLOOR_Y + 2.2 * scale, top[2]], world, 'play-table', always), undefined, 'high climbs stay standing');

// Linked furniture routes and drawn trails agree on one physical takeoff.
const from = entry.native.legs[1].path[0];
const jump = planCatJump(from, top, .55 * scale, scale);
const hopping = { kind: 'hop', animation: 'jumpOn', supportId: 'play-table', path: [from, top], ...jump };
const floor = { kind: 'walk', path: [world.home, from], duration: 0 };
const paced = gait => paceCatLegs([floor, hopping], scale, 'toyPlay', false, undefined, gait);
const brisk = paced('run'), linked = linkRunningTakeoffs(brisk, world);
assert.ok(!brisk[1].runningPush && linked[1].runningPush, 'link without mutating the source route');
checkLeap({ legs: linked, duration: linked[0].duration + linked[1].duration });
const devRun = { ...brisk[0], trailLength: pathLength(brisk[0].path) }, devHop = { ...brisk[1] };
assert.ok(trail.runningTakeoff(devRun, devHop, world));
assert.deepEqual(JSON.stringify([devRun, devHop]), JSON.stringify(linked));
assert.ok(!linkRunningTakeoffs(paced('walk'), world)[1].runningPush, 'a stroll still stops to gather');
assert.ok(findCatRoomRoute(world.home, near, world).path.length > 1);

// Play the actual command through the shipped actor.
enableActorCrossfade(); openSkin('orange');
for (const fps of [30, 60, 120]) {
  resetCatActor();
  const positionValue = { value: world.home }, props = { active: true, world, positionValue };
  render({ ...props, playback: idle }); drawCat(0);
  for (let i = 0; i < fps / 3; i++) drawCat(1 / fps);
  let done = false, time = 0, yaw = 0, yawRun = 0, moving = false, hesitated = 0, step = 0;
  let last = actorState(), head = point('head');
  render({ ...props, activityKey: 'run', travel: { ...entry.native, awaitCompletion: true },
    playback: { kind: 'segment', segment: { assetKey: 'walk', loop: true } }, onRoomStepComplete: () => { done = true; } });
  while (!done && time < 6) {
    drawCat(1 / fps); time += 1 / fps;
    const now = actorState(), at = catMotionSample(now.routeLegs, now.elapsed);
    const speed = Math.hypot(now.position[0] - last.position[0], now.position[2] - last.position[2]) * fps / scale;
    const change = turn(now.heading, last.heading), skull = point('head');
    if (now.elapsed > .3) {
      moving = true; yawRun += change;
      if (at.position[1] === FLOOR_Y && speed < .5) hesitated++;
    } else yaw += change;
    step = Math.max(step, Math.hypot(...skull.map((v, k) => v - head[k])) * fps);
    last = { position: now.position, heading: now.heading }; head = skull;
  }
  const label = fps + ' FPS ';
  assert.ok(done && moving, label + 'finishes on the table');
  assert.ok(pathLength([last.position, top]) < .001);
  assert.equal(hesitated, 0, label + 'never stops between the run and the jump');
  assert.ok(yawRun < .2, label + 'no turning after the first stride ' + yawRun);
  assert.ok(step < 4, label + 'head pop m/s ' + step);
  assert.ok(time < 3.4, label + time);
  console.log(label + 'seated in ' + time.toFixed(2) + ' s, first turn ' + (yaw * 57.3).toFixed(0) + ' deg, later ' + (yawRun * 57.3).toFixed(1) + ' deg, head peak ' + step.toFixed(2) + ' m/s');
}
console.log('Room commands, linked routes and drawn trails share running takeoff');
