/** Plan real furniture placements, then sample the shipped rigs at the seat and in narrow aisles. */
import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';
import { openAnimatedModel } from './check-cat-turning.mjs';

const load = createGameLoader();
const { SOFA_DECORATION_IDS, isSeatingSofaDecorationId } = load('@/constants/sofa-decorations');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { NATIVE_MODEL_CATALOG, projectWorld } = load('@/utils/native-room-geometry');
const { nativeObstacleDistance } = load('@/utils/native-room-collisions');
const { apartmentObjects, apartmentOffset } = load('@/utils/apartment-world');
const { householdFloor, planScene, facingPoint } = load('@/utils/household');
const { beginScene, advanceScene, residentPoint, avoidOccupant } = load('@/utils/household-motion');
const { seatPose } = load('@/utils/household-steps');
const { householdArms, climbPosture, braceOnSeat } = load('@/utils/native-household-arms');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { unit, seat } = load('@/constants/household-gaits.json');
const clips = load('@/constants/household-clips.json');
const room = 'livingRoom',
  anchor = apartmentOffset(room);
const at = (x, z) => [anchor[0] + x, FLOOR_Y, anchor[2] + z];
const frame = {
  ...PACK_FRAME,
  petSize: (ROOM_CAT_SIZE * PACK_FRAME.sizeScale) / ROOM_OBJECT_SCALE,
  homeOffset: { x: 0, y: 0 },
  toys: [],
};
const project = (world) => apartmentObjects({ livingRoom: world }, room).objects;
const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);

function layout(items) {
  const decorations = items.map(([decorationId, , , scale, rotationDegrees = 0], i) => ({
    decorationId,
    scale,
    rotationDegrees,
    rotationIndex: decorationId === 'sofaB' ? 1 : 0,
    instanceId: String(i),
    offset: { x: 0, y: 0 },
  }));
  const initial = buildNativeRoomWorld({ ...frame, decorations });
  const livePositions = {};
  for (const [i, [name, x, z]] of items.entries()) {
    const o = initial.objects.find((o) => o.instanceId === String(i));
    assert.equal(o.modelId, name);
    livePositions[o.instanceId] = projectWorld([x - o.position[0], 0.9, z - o.position[2]], frame.width);
  }
  return project(buildNativeRoomWorld({ ...frame, decorations, livePositions }));
}

function pack(id) {
  const p = createPackLayout(id, PACK_FRAME, room);
  return project(
    buildNativeRoomWorld({
      ...frame,
      decorations: p.placedDecorations,
      toys: p.placedToys,
      homeOffset: p.roomPetOffset,
      layerOrder: p.roomLayerOrder,
    })
  );
}

const cat = at(1.1, 0.4);
function plan(objects, id, visitor = cat) {
  const floor = householdFloor(objects);
  const positions = { alex: at(2.7, 3.55), mia: at(2.7, 3.55), maple: at(-2.2, 3.35) };
  const tasks = { alex: [room, 'wait'], mia: [room, 'wait'], maple: [room, 'wait'] };
  if (id) {
    tasks[id] = [room, 'book'];
    positions[id] = at(1.55, 2.4);
  } else {
    tasks.alex = [room, 'rest', -1.6, 0.1];
    tasks.mia = [room, 'rest', 0.2, -1.3];
    positions.alex = at(-1.35, 2.52);
    positions.mia = at(0.2, 2.5);
  }
  const scene = planScene(
    floor,
    { tasks, chapter: 'afternoon', day: 1 },
    visitor,
    positions,
    { locations: id ? { Book: id } : {}, food: {} },
    {}
  );
  return { scene, floor };
}

// Compute the inset independently from the authored rectangles, including
// the quarter turn baked into the second variant. No cat anchors here.
let seats = 0,
  climbs = 0;
for (const id of ['alex', 'mia']) {
  const { asset, transforms, animator, rootEntity } = openAnimatedModel('assets/3d/household/' + id + '.glb');
  const rig = householdLegs(asset, transforms, id === 'mia' ? '.001' : '');
  const arms = householdArms(asset, transforms, id === 'mia' ? '.001' : '');
  const identity = transforms.createIdentityMatrix();
  const standing = transforms.getTransform(rig.body).translation[1] * unit;
  // Solve the rendered joints, including the last frame before toe-off,
  // both transfers of weight and the return to standing. Sample the full
  // cycle at the actual heading instead of testing a synthetic flat seat.
  function checkClimb(trip, label) {
    const { support, facing, sit } = trip;
    const { inset } = sit.climb;
    const anchors = arms.arms.map(({ side }) => {
      const contact = facingPoint(support, facing, inset - 0.038, side * arms.palmOffset);
      contact[1] = support[1] + 0.027;
      return contact;
    });
    for (const activity of ['rest', 'book']) {
      const reading = activity === 'book';
      const [a, b] = clips[activity];
      let prior;
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        if (t > 0.3 && t < 0.7) continue;
        const pose = seatPose(id, t, support[1], sit);
        const p = facingPoint(trip.goal, facing, -pose.travel);
        p[1] -= pose.drop;
        animator.applyAnimation(0, (a + t * (b - a)) / 60);
        plantHouseholdFeet(transforms, identity, rig, pose.feet);
        transforms.setTransform(rootEntity, identity.rotate(facing, [0, 1, 0]).translate(p));
        if (pose.brace) {
          climbPosture(transforms, arms, pose.brace);
          braceOnSeat(transforms, arms, rig, p, facing, support, inset, pose.brace, reading);
        }
        const hip = transforms.getWorldTransform(rig.body).translation;
        const contacts = rig.legs.map(({ shoe }) => {
          const m = transforms.getWorldTransform(shoe).data;
          return m[13] - 18 * m[5] + Math.min(-13.9 * m[9], 47.55 * m[9]) - FLOOR_Y;
        });
        assert.ok(Math.min(...contacts) > -0.001, label + ' through floor ' + i);
        if (Math.min(...contacts) > 0.002 && pose.down < 1) assert.equal(pose.brace, 1, label + ' unsupported ' + i);
        if (pose.brace === 1) {
          for (let hand = 0; hand < (reading ? 1 : 2); hand++) {
            const palm = transforms.getWorldTransform(arms.arms[hand].palm).translation;
            const error = Math.hypot(...palm.map((v, j) => v - anchors[hand][j]));
            assert.ok(error < 0.003, label + ' palm ' + activity + ' ' + i + ' ' + error);
          }
        }
        if (prior) {
          assert.ok(Math.abs(hip[1] - prior[1]) < 0.08 && gap(hip, prior) < 0.06, label + ' pelvis jump');
        }
        prior = hip;
        if (i === 0 || i === 160) {
          assert.ok(gap(hip, trip.goal) < 0.001 && Math.max(...contacts) < 0.001, label + ' stance');
        }
      }
    }
    transforms.setTransform(rootEntity, identity);
  }
  for (const model of SOFA_DECORATION_IDS.filter(isSeatingSofaDecorationId))
    for (const size of [1.1, 1.3, 1.5, 1.8])
      for (const degrees of [0, 30, 60, 90]) {
        const label = [id, model, size, degrees].join(' ');
        const [o] = layout([[model, -0.95, -0.75, size, degrees - (model === 'sofaB' ? 90 : 0)]]);
        const { scene } = plan([o], id, at(2.8, -1.3));
        const trip = scene.trips[id];
        const high = o.seat[1] + seat.hip > standing + FLOOR_Y + 0.01;
        assert.equal(!!trip.sit?.climb, high, label);
        if (high) climbs++;
        assert.ok(trip.sit && trip.support && gap(trip.path.at(-1), trip.goal) < 1e-5, label);
        assert.ok(Math.abs(trip.support[1] - o.seat[1]) < 1e-6, label);
        const depth = model === 'sofaB' ? 0 : 2;
        const edge =
          Math.min(
            ...NATIVE_MODEL_CATALOG[model].collisionBoxes
              .filter((b) => Math.abs(b.max[1] - 0.7) < 0.01)
              .map((b) => b.max[depth])
          ) * o.scale;
        const angle = (degrees * Math.PI) / 180;
        const inset =
          edge -
          (trip.support[0] - o.position[0]) * Math.sin(angle) -
          (trip.support[2] - o.position[2]) * Math.cos(angle);
        assert.ok(high ? inset > 0.17 && inset < 0.21 : inset > 0.08 && inset < 0.17, label + ' inset ' + inset);
        const pose = seatPose(id, 0.5, o.seat[1], trip.sit);
        assert.ok(gap(facingPoint(trip.goal, trip.facing, -pose.travel), trip.support) < 1e-5, label);
        animator.applyAnimation(0, (clips.book[0] + clips.book[1]) / 120);
        plantHouseholdFeet(transforms, identity, rig, pose.feet);
        const pelvis = transforms.getTransform(rig.body).translation[1] * unit + FLOOR_Y - pose.drop;
        assert.ok(Math.abs(pelvis - o.seat[1] - seat.hip) < 0.001, label + ' hip ' + pelvis);
        for (const { shoe } of rig.legs) {
          const m = transforms.getWorldTransform(shoe).data;
          const sole = (z) => m[13] - 18 * m[5] + z * m[9] - pose.drop;
          const contact = Math.min(sole(-13.9), sole(47.55));
          assert.ok(high ? contact > 0.25 : Math.abs(contact) < 0.001, label + ' foot ' + contact);
        }
        if (high) checkClimb(trip, label);
        seats++;
      }
}

// Include both the heel and toe as the foot swings around each table leg.
function walk(objects, id) {
  let { floor, scene } = plan(objects, id);
  let f = beginScene(scene);
  const people = id ? [id] : ['alex', 'mia'];
  const legs = objects.flatMap((o) =>
    o.solid && !/rug|carpet/i.test(o.modelId)
      ? (o.collisionBoxes ?? [o]).flatMap((b, i) => (b.min[1] < 0.22 && b.max[1] > 0.14 ? [{ o, i }] : []))
      : []
  );
  const seated = new Set();
  const arrivals = {};
  for (let frame = 0; frame < 30 * 50; frame++) {
    f = advanceScene(scene, f, 1 / 30, cat);
    if (f.request === 'next') break;
    if (f.request) ({ scene, playback: f } = avoidOccupant(floor, scene, f, f.request, cat));
    const points = [];
    for (const person of people) {
      const actor = f.actors[person],
        trip = scene.trips[person];
      const p = residentPoint(trip, actor, person);
      if (actor.seated === 1) {
        assert.ok(gap(p, trip.support) < 0.001);
        seated.add(person);
        arrivals[person] ??= f.seconds;
      }
      for (const other of points) assert.ok(gap(p, other) > 0.54, 'blocked aisle');
      points.push(p);
      if (!actor.feet || actor.elapsed > 0) continue;
      for (const foot of actor.feet) {
        const ankle = facingPoint(p, actor.heading, foot.z * unit, foot.x * unit);
        for (const z of [-13.9, 47.55]) {
          const end = facingPoint(ankle, actor.heading + foot.yaw, z * unit);
          for (const { o, i } of legs) {
            const d = nativeObstacleDistance(end, o, i);
            assert.ok(d > 0.04, person + ' shoe near ' + o.modelId + ' ' + d);
          }
        }
      }
    }
  }
  assert.equal(f.request, 'next');
  assert.equal(seated.size, people.length);
  if (scene.sofaChat) {
    assert.ok(arrivals.mia - arrivals.alex > 0.26 && arrivals.mia - arrivals.alex < 0.45);
    assert.ok(gap(scene.trips.alex.support, scene.trips.mia.support) > 0.68);
  }
}

for (const key of ['suiteLiving', 'suiteModern', 'suiteChristmas', 'suitePoppyKids', 'suiteLilacKids'])
  for (const id of ['alex', 'mia']) walk(pack(key), id);
walk(pack('suiteModern'));
const shared = layout([['sofaRoseTufted', -1, -1, 1.8, 45]]);
assert.ok(plan(shared).scene.sofaChat);
walk(shared);
walk(
  layout([
    ['sofaBlueClassic', -1.6, 0.18, 1.3, 90],
    ['sofaRoseTufted', 0.01, -1.3, 1.27],
    ['livingSmallTable', -0.22, 0.2, 1.1],
    ['plantTallGreen', -1.72, -1.54, 1.48],
    ['lampFloorPaper', 1.45, -1.37, 1.45],
    ['booksPile', 1.87, 0.85, 1.15],
  ])
);
const corner = layout([
  ['sofaCornerSage', -0.55, -1.23, 1.3],
  ['rugBraidedRound', -0.33, 0.25, 1.6],
  ['plantTallGreen', -1.97, -1.1, 1.7],
  ['livingSmallTable', -1.37, 0.48, 1.05],
  ['lampFloorPaper', 1.31, -1.33, 1.5],
  ['booksPile', 1.7, 0.15, 1.25],
]);
const highCorner = layout([
  ['sofaCornerSage', -0.5, -1.47, 1.8],
  ['plantTallGreen', -2.14, -1.14, 1.3],
  ['lampFloorPaper', 1.54, -1.56, 1.3],
  ['livingSmallTable', -1.8, 0.78, 1.1],
]);
const blocked = layout([
  ['sofaBlueClassic', 0, -1.3, 1.3],
  ['livingLowTable', 0, -0.19, 1.5],
]);
for (const id of ['alex', 'mia']) {
  walk(corner, id);
  walk(highCorner, id);
  assert.equal(plan(blocked, id).scene.trips[id].support, undefined, 'table blocks entire cushion');
  const other = layout([
    ['sofaCornerSage', 0, -1.5, 1.8],
    ['sofaBlueClassic', -1.64, 1.1, 1.25, 90],
  ]);
  const alternative = plan(other, id).scene.trips[id];
  assert.ok(alternative.support && gap(alternative.support, other[1].position) < 0.85, 'use a lower seat');
}
// The animal moves after the original plan. Check the actual foot targets
// as well as root clearance across the frame where a new route takes over.
function surprise(id, event, fps) {
  const seat = event === 'cushion';
  const floor = householdFloor(seat ? layout([['sofaRoseTufted', -1, -1, 1.8, 45]]) : []);
  const away = at(2.6, -2.5);
  const wait = [room, 'wait'];
  const tasks = { alex: wait, mia: wait, maple: wait, [id]: seat ? [room, 'rest'] : [room, 'look', 0, -2] };
  let scene = planScene(
    floor,
    { tasks, chapter: 'evening', day: 1 },
    away,
    { alex: at(-2.2, -1.7), mia: at(-2.2, -1.7), maple: at(2, 2), [id]: at(0, 2.52) },
    { locations: {}, food: {} },
    {}
  );
  const oldSeat = scene.trips[id].support;
  if (event === 'dog') scene.trips.maple.path = [at(-2.35, 0.15), at(2.4, 0.15)];
  if (event === 'approach') scene.trips.maple.path = [at(0, -2.2), at(0, 1.6)];
  let f = beginScene(scene);
  f.actors[id].heading = Math.PI;
  let first,
    closest = Infinity;
  for (let i = 0; i < fps * 30 && !f.request; i++) {
    const t = i / fps;
    const visitor = event === 'cat' ? at(Math.min(2.4, -2.36 + 0.84 * t), 0.15) : t > 0.84 && seat ? oldSeat : away;
    const before = f.actors[id];
    f = advanceScene(scene, f, 1 / fps, visitor);
    if (f.request && f.request !== 'next') {
      first ??= t;
      // The native shared array does not expose Array.prototype.slice.
      if (f.actors[id].walk) f.actors[id].walk.marks.slice = undefined;
      ({ scene, playback: f } = avoidOccupant(floor, scene, f, f.request, visitor));
    }
    const actor = f.actors[id];
    const p = residentPoint(scene.trips[id], actor, id);
    closest = Math.min(closest, gap(p, visitor), gap(p, f.actors.maple.position));
    assert.ok(actor.waiting <= 0, id + ' blocked by ' + event);
    assert.ok(gap(before.position, actor.position) <= 0.83 / fps, id + ' reroute jump');
    if (before.feet && actor.feet)
      actor.feet.forEach((v, j) => {
        const a = before.feet[j];
        assert.ok(Math.hypot(v.x - a.x, v.z - a.z) * unit < 3.8 / fps, id + ' foot jump ' + event);
      });
  }
  assert.equal(f.request, 'next');
  assert.ok(first < 1.5 && closest > 0.585, id + ' ' + event + ' ' + fps + ' ' + first + ' ' + closest);
  if (seat) {
    const fresh = scene.trips[id];
    assert.equal(fresh.activity, 'rest');
    assert.ok(gap(fresh.support, oldSeat) > 0.68);
  }
}
for (const id of ['alex', 'mia'])
  for (const event of ['cat', 'dog', 'approach', 'cushion']) for (const fps of [30, 60]) surprise(id, event, fps);
assert.equal(seats, 320);
assert.equal(climbs, 60);
console.log(
  'Verified ' + seats + ' seated poses including ' + climbs + ' climbs, 17 furnished walks and 16 mid-route changes.'
);
