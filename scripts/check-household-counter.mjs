// Six-room trail, 24.62–25.66 s. Use the same incoming run and paired
// island jumps as check-apartment-trail-island, this time with a diner.
import assert from 'node:assert/strict';
import { skinVertices } from './cat-skin-vertices.mjs';
import { createGameLoader } from './game-loader.mjs';
import {
  actorBones,
  actorState,
  drawCat,
  enableActorCrossfade,
  openAnimatedModel,
  idle,
  openSkin,
  render,
  resetCatActor,
  walking,
} from './check-cat-turning.mjs';

const load = createGameLoader();
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { createPackLayout } = load('@/utils/room-pack');
const { buildNativeRoomWorld } = load('@/utils/native-room-world');
const { apartmentObjects, apartmentOffset, translated, visibleHome } = load('@/utils/apartment-world');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
const packs = {
  bedroom: 'suiteBedroom',
  kidsRoom: 'suiteKids',
  bathroom: 'suiteBath',
  office: 'suiteOffice',
  diningRoom: 'suiteChristmas',
  kitchen: 'suiteKitchen',
  livingRoom: 'suiteLiving',
};
const worlds = Object.fromEntries(
  PLAN_ROOMS.map(({ id, onlyWall, backWallEnd, leftWindowEnd, windowSides }) => {
    const room = createPackLayout(packs[id], frame, id);
    return [
      id,
      visibleHome(
        buildNativeRoomWorld({
          ...frame,
          onlyWall,
          backWallEnd,
          leftWindowEnd,
          windowSides,
          petSize: roomCatSize(frame.width),
          homeOffset: room.roomPetOffset,
          bedId: room.bedId,
          bedOffset: room.roomBedOffset,
          bedScale: room.bedScale,
          bedRotationDegrees: room.bedRotationDegrees,
          layerOrder: room.roomLayerOrder,
          decorations: room.placedDecorations,
          toys: room.placedToys,
        })
      ),
    ];
  })
);
const living = worlds.livingRoom,
  kitchen = worlds.kitchen;
const lens = trailLens('livingRoom', 361, 453, true, 360);
const editor = apartmentTrail(living, living.home, 'livingRoom', worlds);
const curve = [
  [256, 430],
  [247, 437],
  [238, 441],
  [225, 448],
  [215, 452],
  [204, 454],
  [194, 455],
  [185, 454],
  [176, 451],
  [168, 447],
  [157, 441],
  [150, 435],
  [143, 428],
];
let drawing;
for (const stroke of [[[237, 452]], [[256, 430]], curve, [[112, 394]]]) {
  const ink = stroke.map(([x, y]) => lens.read({ x: (x - 196.5) / lens.scale, y: (y - 406.5) / lens.scale }));
  drawing = editor.plan(drawing, ink, 361, lens, true);
}
const route = drawing.result.beats[0].native;
const island = kitchen.objects.find((o) => o.modelId === 'kitchenModernIslandSage');

const index = route.legs.findIndex((l) => l.supportId === 'kitchen:' + island.instanceId);
const up = route.legs[index],
  run = route.legs[index - 1];
assert.ok(!drawing.result.trimmed && up.animation === 'jumpOn' && !up.turnDuration && run.gait === 'run');
const offset = translated(apartmentOffset('livingRoom'), apartmentOffset('kitchen'), -1);
// Derive the target from the same world as the shot. The mixing bowl is
// on the hob, the turquoise item at the island is the served plate.
const { householdFloor } = load('@/utils/household');
const { furnishing } = load('@/utils/household-routine');
const floor = householdFloor(apartmentObjects(worlds, 'diningRoom').objects);
const { meal } = furnishing(floor);
const legs = route.legs
  .slice(index - 1, index + 2)
  .map((leg) => ({ ...leg, path: leg.path.map((p) => translated(p, offset)) }));
const [a, b] = legs[0].path;
const path = [...legs[0].path, legs[1].path[1], legs[2].path[1]];
const { pathLength } = load('@/utils/native-room-navigation');
const travel = {
  ...route,
  apartment: 'kitchen',
  apartmentEntry: path.at(-1),
  path,
  legs,
  distance: pathLength(path),
  duration: legs.reduce((t, l) => t + l.duration, 0),
};
const seat = meal.seats[0],
  k = apartmentOffset('kitchen');
assert.equal(seat.id, island.instanceId);
assert.ok(Math.abs(seat.point[1] - legs[1].path.at(-1)[1]) < 0.001);
assert.equal(legs[2].animation, 'jumpOff');
openSkin('orange');
enableActorCrossfade();
const vertices = skinVertices('orange');
function traverse(fps) {
  resetCatActor();
  render({
    world: kitchen,
    active: true,
    playback: idle,
    initialPosition: a,
    trailAnchor: a,
    initialHeading: Math.atan2(b[0] - a[0], b[2] - a[2]),
  });
  drawCat(0);
  render({ world: kitchen, active: true, playback: walking, activityKey: 'trail-1-0', travel });
  const frames = [];
  for (let i = 0; i < fps * (travel.duration + 1); i++) {
    drawCat(1 / fps);
    const { elapsed, position } = actorState();
    const time = elapsed - (run.duration + up.duration);
    if (time < -1.5) continue;
    const points = [];
    if (time < 1 && time > -0.45)
      vertices(actorBones(), (x, y, z) => {
        points.push(x + k[0], y + k[1], z + k[2]);
      });
    const projected = new Float32Array(points.length);
    for (let j = 0; j < points.length; j += 3) projected.set(project(points.slice(j, j + 3)), j);
    frames.push({ time, cat: translated(position, k), points: new Float32Array(points), projected });
    if (time > 1.18) break;
  }
  return frames;
}
const { beginScene, advanceTrailScene } = load('@/utils/household-motion');
const { householdLegs, feetForPose, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { householdArms, reachHouseholdProps, finishShoulders } = load('@/utils/native-household-arms');
const { shoulderFrame } = load('@/utils/native-household-girdle');
const { handLoads } = load('@/utils/native-household-dynamics');
const { followAction, quietPosture } = load('@/utils/native-household-gestures');
const { handTargets, propsAt } = load('@/utils/household-props');
const { counterPause } = load('@/utils/household-counter');
const { smooth } = load('@/utils/household-steps');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const away = [2, FLOOR_Y, 2];
const wait = (x) => ({ activity: 'wait', facing: 0, path: [[x, FLOOR_Y, -3]] });
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function setup(id, activity) {
  const item = activity === 'cook' ? 'Bowl' : 'PlateA';
  const carrying = activity === 'serve' || activity === 'put';
  const trip = { activity, path: [seat.goal], facing: seat.front + Math.PI, carrying, errand: { item, spot: seat } };
  const scene = {
    trips: { alex: wait(-4), mia: wait(4), maple: wait(7), [id]: trip },
    inventory: {
      locations: { Bowl: activity === 'serve' ? seat : meal.stove, PlateA: seat, [item]: carrying ? id : seat },
      food: { PlateA: 'served' },
    },
  };
  return { scene, trip, item };
}
function model(id) {
  const { asset, transforms: m, rootEntity, animator } = openAnimatedModel('assets/3d/household/cafe/' + id + '.glb');
  const suffix = id === 'alex' ? '' : '.001';
  const I = m.createIdentityMatrix();
  const arms = householdArms(asset, m, suffix);
  const legs = householdLegs(asset, m, suffix);
  const world = (e) => m.getWorldTransform(e).translation;
  let history;
  return (actor, trip, props, dt, reset) => {
    if (reset) history = undefined;
    animator.applyAnimation(0, actor.sample);
    if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
    if (actor.withdrawal) animator.applyCrossFade(0, 0, 1 - smooth(actor.withdrawal));
    const feet = feetForPose(actor, actor.position, 0, [], arms.stance);
    if (feet) plantHouseholdFeet(m, I, legs, feet, actor);
    const targets = handTargets(trip, actor, props);
    const shoulder = shoulderFrame(history, dt, handLoads(actor, trip, targets), false);
    followAction(m, arms, actor, props[trip.errand.item].p, trip);
    if (actor.clip === 'eat') quietPosture(m, arms, id, actor, trip, 1, shoulder);
    if (targets)
      reachHouseholdProps(m, I, arms, legs, targets, actor.position, actor.heading, feet || undefined, shoulder);
    m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
    finishShoulders(m, I, arms, shoulder);
    history = shoulder.next;
    return { arms: arms.arms.map((a) => [world(a.elbow), world(a.palm)]), head: world(arms.head), targets };
  };
}
// Orthographic approximation at the actual playback pitch.
const { FOLLOW_PITCH: pitch } = load('@/utils/native-room-camera');
function project(p) {
  return [(p[0] - p[2]) * Math.SQRT1_2, Math.sin(pitch) * (p[0] + p[2]) * Math.SQRT1_2 - Math.cos(pitch) * p[1], 0];
}
function gap(points, a, b = a) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    d = x * x + y * y + z * z || 1;
  let minimum = Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const u = points[i] - a[0],
      v = points[i + 1] - a[1],
      w = points[i + 2] - a[2];
    const t = Math.max(0, Math.min(1, (u * x + v * y + w * z) / d));
    minimum = Math.min(minimum, (u - x * t) ** 2 + (v - y * t) ** 2 + (w - z * t) ** 2);
  }
  return Math.sqrt(minimum);
}
// The worklet test harness owns a single skeleton. Record the cat first,
// then test both residents against those same frames and the same camera.
const fps = 30;
const frames = traverse(fps);
function replay(id, draw, activity, phase, protect) {
  const { scene, trip, item } = setup(id, activity);
  let state = beginScene(scene);
  state.actors[id].elapsed = Math.max(0, phase + frames[0].time);
  let armGap = Infinity,
    reach = 0,
    held = 0,
    overlap = 0,
    previous;
  for (const [i, { time, points, projected }] of frames.entries()) {
    if (phase + time <= 0) continue;
    // The household receives the last rendered cat, one frame behind.
    const before = state.actors[id].elapsed;
    state = advanceTrailScene(scene, state, 1 / fps, protect ? frames[Math.max(0, i - 1)].cat : away);
    const actor = state.actors[id],
      props = propsAt(scene, state).result;
    const { arms, head, targets } = draw(actor, trip, props, 1 / fps, !previous);
    const tool = item === 'Bowl' ? props.Spoon : props.SpoonA;
    if (actor.withdrawal) assert.equal(actor.elapsed, before, 'meal advanced while hands were away');
    if (previous)
      for (const [j, [, p]] of arms.entries()) assert.ok(distance(p, previous[j][1]) * fps < 4, 'palm snapped');
    previous = arms;
    if (time > -0.18 && time < 0.68) {
      reach = Math.max(reach, ...arms.map(([, p]) => p[0] - seat.goal[0]));
      if (actor.withdrawal === 1) held++;
    }
    if (targets?.weight === 1) assert.ok(distance(arms[1][1], targets.right) < 0.002, 'right grip slipped');
    if (targets?.leftWeight === 1) assert.ok(distance(arms[0][1], targets.left) < 0.002, 'left grip slipped');
    if (!points.length) continue;
    for (const [elbow, palm] of arms) armGap = Math.min(armGap, gap(points, elbow, palm));
    // A passing tail can still overlap the sleeve on screen despite a real
    // gap. Count frames within 6 cm of the projected forearm centre line.
    if (arms.some(([e, p]) => gap(projected, project(e), project(p)) < 0.06)) overlap++;
    if (protect) {
      assert.ok(gap(points, head) > 0.3 && gap(points, props[item].p) > 0.2 && gap(points, tool.p) > 0.18);
      if (activity === 'eat' && actor.withdrawal === 1) {
        assert.ok(distance(props[item].p, seat.point) < 1e-6, 'resting plate moved');
        if (targets?.weight === 1) assert.ok(distance(arms[1][1], tool.p) < 0.002, 'spoon left the hand');
      }
    }
  }
  if (protect) {
    assert.ok(held > fps * 0.7 && reach < 0.3 && armGap > 0.15, id + ' failed to withdraw during ' + activity);
    for (let i = 0; i < fps * 12 && !state.actors[id].done; i++) state = advanceTrailScene(scene, state, 1 / fps, away);
    assert.ok(state.actors[id].done && !state.actors[id].withdrawal, 'blocked after the cat left');
  }
  return { overlap, reach, armGap };
}
for (const id of ['alex', 'mia']) {
  const draw = model(id);
  const ordinary = replay(id, draw, 'eat', 7.9, false);
  const paused = replay(id, draw, 'eat', 7.9, true);
  console.log(id, '30 FPS, projected overlap frames, forward reach and forearm gap in metres', { ordinary, paused });
  assert.ok(ordinary.overlap > 10 && paused.overlap < ordinary.overlap / 2);
  assert.ok(ordinary.reach - paused.reach > 0.22 && paused.armGap > ordinary.armGap + 0.045);
  for (const [action, phase] of [
    ['eat', 1.14],
    ['eat', 3.3],
    ['take', 0.85],
    ['take', 1.65],
    ['put', 1.7],
    ['put', 2.08],
    ['tidy', 2],
    ['cook', 1.7],
    ['serve', 1.4],
  ])
    replay(id, draw, action, phase, true);
}
// Vary refresh rate, approach and release independently of the GLB replay.
const { trip } = setup('alex', 'eat');
const [x, y, z] = seat.point;
for (const hz of [24, 30, 60, 120]) {
  const dt = 1 / hz;
  assert.equal(counterPause(trip, 0, dt, [x, FLOOR_Y, z]), 0);
  assert.equal(counterPause(trip, 0, dt, [x, y, z + 0.9]), 0);
  const point = [x + 1.25, y, z];
  assert.equal(counterPause(trip, 0, dt, point, { point, vx: 2, vz: 0 }, seat.point), 0);
  assert.ok(counterPause(trip, 0, dt, point, { point, vx: -2, vz: 0 }) > 0);
  assert.ok(counterPause(trip, 0, dt, [x + 1.25, FLOOR_Y, z], { point, vx: -2, vz: 0 }, seat.point) > 0);
  let w = 0;
  for (let i = 0; i < hz; i++) w = counterPause(trip, w, dt, seat.point);
  assert.equal(w, 1);
  for (let i = 0; i < hz; i++) w = counterPause(trip, w, dt, away);
  assert.equal(w, 0);
}
