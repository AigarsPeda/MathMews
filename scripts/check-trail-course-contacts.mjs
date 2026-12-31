/** Run the DEV course with the same animated contact channels and loose props as the room. */
import assert from 'node:assert/strict';
import { skinVertices } from './cat-skin-vertices.mjs';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';
import { createGameLoader } from './game-loader.mjs';

const vertices = skinVertices('orange');
const load = createGameLoader();
const { playRoom, playOptions } = load('@/scripts/native/apartment-play/room');
const { drawTrail } = load('@/utils/cat-trail/drawn-trail');
const { demoStroke } = load('@/scripts/native/apartment-play/demo-stroke');
const { advanceTrailKnock, trailBookPose, trailKnockPose, trailProps } = load('@/utils/native-trail-knock');
const { FLOOR_Y, projectWorld } = load('@/utils/native-room-geometry');
const { createRoomPlacementResolver } = load('@/utils/room-item-placement');

const world = playOptions(playRoom('shelfRun')).nativeWorld;
const plans = trailProps(world.objects);
const bare = { ...world, objects: world.objects.filter(o => !plans.has(o.instanceId)) };
const line = demoStroke(world);
assert.deepEqual(line, demoStroke(bare));
assert.deepEqual([...plans.keys()].sort(), ['run-books', 'run-vase']);
const props = [...plans].map(([id, plan]) => {
  const object = world.objects.find(o => o.instanceId === id);
  const owner = bare.objects.find(o => o.instanceId === object.supportId);
  const books = id === 'run-books';
  assert.equal(object.modelId, books ? 'booksPile' : 'japaneseVase');
  assert.equal(owner.instanceId, books ? 'run-bookcase' : 'run-table');
  assert.ok(createRoomPlacementResolver(world, [id]).canPlace(object), id + ' fits its support');
  assert.ok(Math.abs(object.min[1] - owner.max[1] - .002) < .0001, id + ' sits on the top surface');
  return { id, plan, owner, books };
});

// Independently measure the displayed joints against the vase cylinder
// and the unrotated stack. The root alone cannot establish contact.
function gapToProp(plan, [x, y, z], channel) {
  const dx = Math.abs(x - plan.center[0]), dz = Math.abs(z - plan.center[2]);
  const vertical = Math.max(0, Math.abs(y - plan.center[1]) - plan.halfY);
  const horizontal = plan.round ? Math.max(0, Math.hypot(dx, dz) - plan.halfX)
    : Math.hypot(Math.max(0, dx - plan.halfX), Math.max(0, dz - plan.halfZ));
  const reach = channel < 4 ? .18 : channel === 7 ? .34 : .38;
  return Math.hypot(horizontal, vertical) - reach * world.radius;
}

function play(travel, fps) {
  resetCatActor();
  const dt = 1 / fps, positionValue = { value: world.home }, trailContacts = { value: [] };
  const actor = { active: true, world, positionValue, trailContacts };
  const [start, next] = travel.legs[0].path;
  const heading = Math.atan2(next[0] - start[0], next[2] - start[2]);
  render({ ...actor, playback: idle, travel: { path: [start], heading, duration: 0, distance: 0, jump: false } });
  for (let i = 0; i < fps; i++) drawCat(dt);
  const command = { ...actor, playback: walking, activityKey: 'trail-1-0', travel };
  render(command);
  const tracks = props.map(prop => ({ ...prop, tipping: 0, nearest: Infinity }));
  for (let frame = 0; frame < Math.ceil((travel.duration + 1) * fps); frame++) {
    drawCat(dt);
    const cat = positionValue.value, joints = trailContacts.value;
    assert.equal(joints.length, 8);
    for (const track of tracks) {
      const { id, plan, owner, books } = track;
      // Replay every joint and the root on a parallel pass just outside
      // the prop. Keep the same timing, support height and approach speed.
      const aside = ([x, y, z]) => [x - (books ? .235 : .055), y, z];
      const offset = joints.map(aside);
      track.nearest = Math.min(track.nearest, ...offset.map((p, i) => gapToProp(plan, p, i)));
      track.miss = advanceTrailKnock(plan, track.miss, aside(cat), offset, world.radius, dt);
      assert.ok(!track.miss.fall, id + ' moved on a near miss');

      const prior = track.state;
      track.state = advanceTrailKnock(plan, prior, cat, joints, world.radius, dt);
      const { fall } = track.state;
      if (!fall) continue;
      const { position, angle } = trailKnockPose(plan, fall);
      if (!prior.fall) {
        track.hit = actorState().elapsed;
        assert.ok(gapToProp(plan, prior.paws[0], 0) > 0 && gapToProp(plan, joints[0], 0) <= 0,
          id + ' must start moving on forepaw contact');
        assert.equal(fall.time, 0, 'Show the contact pose first');
        assert.deepEqual(fall.contact, joints[0], 'Mark the striking paw on the contact frame');
        let gap = Infinity;
        const posed = { ...plan, center: position };
        vertices(actorBones(), (x, y, z) => {
          gap = Math.min(gap, gapToProp(posed, [x, y, z], 0) + .18 * world.radius);
        });
        assert.ok(gap < .003, id + ' visible gap at first contact ' + gap);
        track.gap = gap;
        const { slide, flight, time } = fall;
        render({ ...command, commandAttention: { id: frame, issuedAt: Date.now() - time * 1000,
          fallenProp: { from: plan.center, slide, flight },
          target: trailKnockPose(plan, { ...fall, time: slide + 1.6 * flight }).position } });
      }
      if (prior.fall?.time === 0) assert.ok(position[0] > plan.center[0], id + ' slides on the frame after contact');
      if (position[0] < owner.max[0]) assert.equal(angle, 0, id + ' tipped before the rim');
      if (angle > .1 && angle < 1.5 && position[1] < plan.center[1]) track.tipping++;
    }
  }
  for (const { id, plan, books, state, hit, tipping, nearest, gap } of tracks) {
    assert.ok(nearest > 0 && nearest < .05, id + ' near miss must pass within 5 cm');
    const { fall } = state;
    assert.ok(fall?.settled && fall.exit.cost < 10 && tipping >= 3, id + ' tips and falls clear');
    const { position, angle } = trailKnockPose(plan, fall);
    assert.equal(angle, books ? Math.PI : Math.PI / 2);
    assert.ok(Math.abs(position[1] - FLOOR_Y - (books ? plan.halfY : fall.exit.side)) < .001);
    if (books) {
      const midair = { ...fall, time: fall.slide + .5 * fall.flight };
      assert.equal(fall.exit.books?.length, 4);
      assert.ok(trailBookPose(midair, 3).offset[1] - trailBookPose(midair, 0).offset[1] > .5);
    }
    const from = projectWorld(plan.center, world.width), to = projectWorld(position, world.width);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    assert.ok(distance > 40, id + ' visible displacement in the course camera');
    console.log(travel.gait, fps, 'FPS', id, 'forepaw contact', hit.toFixed(3), 's, projected travel',
      distance.toFixed(1), 'pt, mesh gap', (gap * 1000).toFixed(2), 'mm, near miss', (nearest * 1000).toFixed(1), 'mm');
  }
  return tracks.map(t => t.hit);
}

enableActorCrossfade();
openSkin('orange');
for (const fast of [true, false]) {
  const travel = drawTrail(world, line, fast).beats[0].native;
  assert.deepEqual(travel.legs, drawTrail(bare, line, fast).beats[0].native.legs, 'Props changed the course');
  const slow = play(travel, 30), regular = play(travel, 60);
  assert.ok(slow.every((t, i) => Math.abs(t - regular[i]) <= 1 / 30 + 1e-6), 'Contact drifted by more than a frame');
}
