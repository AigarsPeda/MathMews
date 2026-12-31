// The last four taps of the furnished apartment circuit. Keep the requested
// pads even when the graph offers a closer stop on the rim of a mattress.
import assert from 'node:assert/strict';
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import { skinVertices } from './cat-skin-vertices.mjs';
import { createGameLoader } from './game-loader.mjs';
import { actorBones, actorState, drawCat, enableActorCrossfade, idle, openSkin, point, render, resetCatActor, walking } from './check-cat-turning.mjs';

const load = createGameLoader();
const { roomObjectScale } = load('@/constants/room-scale');
const { apartmentOffset, translated } = load('@/utils/apartment-world');
const { createApartmentRoute } = load('@/utils/cat-trail/apartment-route');
const { trailMap, trailMarkers } = load('@/utils/cat-trail/drawn-trail');
const { catFlightClear } = load('@/utils/native-cat-clearance');
const { pathLength } = load('@/utils/native-room-navigation');
const { catMotionSample } = load('@/utils/native-cat-locomotion');

const frame = { width: 360, height: 460, sizeScale: roomObjectScale(360) };
const worlds = apartmentTestWorlds(load, frame);
const marker = (id, model) => {
  const world = worlds[id], item = world.objects.find(o => o.modelId === model);
  return trailMarkers(world).find(p => p.id === item.instanceId);
};
const desk = marker('office', 'deskOffice');
const beds = [['kidsRoom', 'kidsCottageBed'], ['bedroom', 'bedroomDoubleBed']];
const planner = createApartmentRoute(worlds, 'office', desk.at);
const stops = [...beds, ['diningRoom', 'sofaCreamCloud']].map(([id, model]) => {
  const support = id + ':' + marker(id, model).id;
  return planner.perches.find(p => p.id === support);
});
const result = planner.plan([desk, ...stops]);
assert.ok(!result.trimmed && result.beats[0].native.apartment === 'diningRoom');
const route = result.beats[0].native;

enableActorCrossfade();
openSkin('orange');
const vertices = skinVertices('orange');
for (const [id, model] of beds) {
  const world = worlds[id], target = marker(id, model);
  const local = p => translated(translated(p, apartmentOffset('office')), apartmentOffset(id), -1);
  const index = route.legs.findIndex(l => l.supportId === id + ':' + target.id);
  const legs = route.legs.slice(index, index + 2).map(leg => ({
    ...leg, supportId: target.id, path: leg.path.map(local), turnDuration: undefined,
    duration: leg.duration - (leg.turnDuration ?? 0),
  }));
  const [up, down] = legs;
  assert.ok(up.animation === 'jumpOn' && down.animation === 'jumpOff' && !route.legs[index+1].turnDuration);
  assert.ok(pathLength([up.path[1], target.at]) < 1e-6 && pathLength([down.path[0], target.at]) < 1e-6);
  for (const leg of legs) {
    assert.ok(leg.ballistic && catFlightClear(...leg.path, leg.arcHeight, trailMap(world).world, true));
    assert.ok(leg.gatherSeconds >= leg.launch.pushSeconds && leg.flightSeconds === leg.launch.flightSeconds);
  }
  const [start, top] = up.path, heading = Math.atan2(top[0]-start[0], top[2]-start[2]);
  // The collision cylinder omits the extended tail and ear tips. Check
  // the actual skin against the overhead beams throughout both flights.
  const bed = world.objects.find(o => o.instanceId === target.id);
  const beams = bed.collisionBoxes.filter(box => box.min[1] > top[1] + 1.5 * world.catScale);
  if (model === 'kidsCottageBed') assert.ok(beams.length >= 2);
  // The axis-aligned bounds of the two sloped rafters fill the opening.
  // Test in their own frame, using cottage() in room_pack_furniture.py.
  const sin = Math.sin(.58), cos = Math.cos(.58);
  function insideRoof(x, y, z) {
    for (const { min, max } of beams) {
      if (x < min[0] || x > max[0] || y < min[1] || y > max[1] || z < min[2] || z > max[2]) continue;
      if (max[1] - min[1] < .5 * bed.scale) return true;
      const u = Math.abs(x - bed.position[0]) / bed.scale - .44;
      const v = (y - bed.position[1]) / bed.scale - 1.728;
      if (Math.abs(u * sin + v * cos) < .085 / 2 && Math.abs(u * cos - v * sin) < 1.105 / 2) return true;
    }
    return false;
  }
  const impact = up.gatherSeconds + up.flightSeconds, launch = up.duration + down.gatherSeconds;
  const path = [start, ...down.path];
  const travel = { ...route, apartment: id, path, legs, duration: up.duration + down.duration, distance: pathLength(path) };
  assert.ok(Math.abs(up.landingHeading - heading) <= 16 * Math.PI / 180 + 1e-6);
  assert.ok(Math.abs(up.landingTurn) > Math.PI / 2);
  for (const fps of [30, 60, 120]) {
    resetCatActor();
    render({ world, active: true, playback: idle, initialPosition: start, trailAnchor: start, initialHeading: heading });
    drawCat(0);
    render({ world, active: true, playback: walking, activityKey: 'trail-1-0', travel });
    let prior = heading, peak = 0, drift = 0, fullPlant = false;
    const contacts = [];
    for (let frame = 0; frame < travel.duration * fps; frame++) {
      drawCat(1/fps);
      const state = actorState(), t = state.elapsed, delta = state.heading - prior;
      peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) * fps);
      prior = state.heading;
      if (beams.length && (t <= impact || t > launch)) vertices(actorBones(), (x, y, z) => {
        if (insideRoof(x, y, z)) assert.fail(model + ' roof contact at ' + t);
      });
      if (t <= impact || t > launch) continue;
      assert.ok(pathLength([state.position, top]) < 1e-6);
      const pads = ['L.front.paw','R.front.paw','L.rear.paw','R.rear.paw'].map(point);
      let loaded = 0;
      pads.forEach((pad, k) => {
        const height = pad[1] - top[1] - .10 * world.catScale;
        assert.ok(height > -.001, model + ' pad below mattress');
        if (height > .001) { contacts[k] = undefined; return; }
        loaded++;
        contacts[k] ??= pad;
        drift = Math.max(drift, Math.hypot(pad[0]-contacts[k][0], pad[2]-contacts[k][2]));
      });
      const sample = catMotionSample(legs, t);
      if (sample.index === 0) assert.ok(loaded, model + ' unplanted pivot');
      else if (loaded === 4) fullPlant = true;
    }
    console.log(model, fps, 'FPS, contact to launch', (launch-impact).toFixed(3), 's, peak yaw', peak.toFixed(3),
      'rad/s, pad drift', (drift * 1000).toFixed(3), 'mm');
    assert.ok(fullPlant && peak <= 4.74 && drift < .002);
  }
}
