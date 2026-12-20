import assert from 'node:assert/strict';
import { openSkin, resetCatActor, render, drawCat, actorState, load, walking, idle } from './check-cat-turning.mjs';
const { householdFloor } = load('@/utils/household');
const { catPacedPath, catWalkTiming } = load('@/utils/native-cat-locomotion');
const { FLOOR_Y } = load('@/utils/native-room-world');
openSkin('orange');
const step = (x, z) => [x, FLOOR_Y, z],
  scale = 0.330194;
const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
// Exercise the real render callback in non-origin apartment coordinates.
// In the narrow case the person leaves only after the nominal arrival.
// In the final case the person walks in too late for a local bend.
for (const mode of ['clear', 'block', 'reroute']) {
  resetCatActor();
  const world = { width: 390, height: 420, catScale: scale, radius: 0.22, home: step(0, -1.7), objects: [] };
  const offset = [8, 0, 5];
  const middle = step(8, 5);
  const far = step(3, 10);
  const trafficLanes = { value: [middle, far, far] };
  const household = householdFloor([]);
  if (mode === 'block') household.dog.fill(1);
  const props = { active: true, world, apartmentOffset: offset, trafficLanes, household };
  render({ ...props, playback: idle });
  drawCat(1 / 30);
  const path = catPacedPath([world.home, step(0, 1.7)], scale);
  let done = 0,
    bend = 0,
    held = 0,
    minimum = 20,
    maxStep = 0;
  const travel = {
    path,
    ...catWalkTiming(path, scale, 'trot'),
    gait: 'trot',
    distance: 3.4,
    jump: false,
    awaitCompletion: true,
  };
  const positionValue = { value: world.home };
  render({ ...props, positionValue, playback: walking, activityKey: 'walk', travel, onRoomStepComplete: () => done++ });
  let previous;
  for (let j = 0; j < 600 && !done; j++) {
    if (mode === 'block' && j === 135) {
      assert.equal(done, 0);
      trafficLanes.value = [far, far, far];
    }
    if (mode === 'reroute' && j < 50) trafficLanes.value = [far, far, far];
    if (mode === 'reroute' && j === 50) trafficLanes.value = [step(8, 5.3), far, far];
    drawCat(1 / 30);
    const p = positionValue.value;
    minimum = Math.min(minimum, gap(p, trafficLanes.value[0]));
    if (actorState().passage?.bend) bend++;
    if (actorState().passage?.speed === 0) held++;
    if (previous) maxStep = Math.max(maxStep, gap(p, previous));
    previous = p;
  }

  assert.equal(done, 1, mode + ' must finish at the requested destination');
  assert.ok(gap(actorState().position, path.at(-1)) < 0.001);
  assert.ok(minimum > 0.65 && maxStep < 0.065, mode + ' crossed an occupant or jumped');
  if (mode === 'clear') assert.ok(bend > 0 && !held);
  if (mode === 'block') assert.ok(held > 20 && !bend);
  if (mode === 'reroute') assert.ok(held && actorState().routePath.length > path.length);
  console.log(mode, 'minimum separation', minimum.toFixed(3), 'm, maximum frame displacement', maxStep.toFixed(3), 'm');
}
