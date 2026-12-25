/** Compare straight approaches on the shipped daytime GLBs. Run from the repository root.
 * node .agents/skills/brainpet-animation/scripts/review-walk.mjs [--hz=60] [centimetres...]
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enableActorCrossfade, load, openAnimatedModel } from '../../../../scripts/check-cat-turning.mjs';

const { beginScene, advanceScene } = load('@/utils/household-motion');
const { householdLegs, plantHouseholdFeet } = load('@/utils/native-household-legs');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const args = process.argv.slice(2);
const hz = Number(args.find(a => a.startsWith('--hz='))?.slice(5) ?? 60);
const distances = args.filter(a => !a.startsWith('--hz=')).map(Number);
assert(Number.isInteger(hz) && hz >= 15 && hz <= 240, 'Use an integer sampling rate from 15 to 240 Hz.');
assert(distances.every(d => d > 0 && Number.isFinite(d)), 'Give positive path lengths in cm.');
if (!distances.length) distances.push(38, 39, 40, 46, 47, 48, 93, 94, 95, 140, 141, 142, 370);
const floor = (x, z) => [x, FLOOR_Y, z];
const waiting = x => ({ path: [floor(x, 0)], facing: 0, activity: 'wait' });

// Use the rigid daytime shoe surface, including its rotated outsole, instead of
// the two idealized contact points used by the leg solver.
function shoeVertices(file, legs) {
  const bytes = readFileSync(file);
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, 20 + length));
  const binary = bytes.subarray(28 + length);
  return legs.map(({ shoe }) => {
    const meshes = doc.nodes[shoe.i].children.map(i => doc.nodes[i]).filter(n => n.name.startsWith('Foot') && n.mesh != null);
    assert.equal(meshes.length, 1, 'Expected one day shoe per ankle. Check the current export.');
    const [mesh] = meshes;
    assert(mesh.skin == null && !mesh.matrix && !mesh.rotation && !mesh.scale && !mesh.translation?.some(Boolean),
      'Shoe vertices must be rigid and expressed in ankle space.');
    return doc.meshes[mesh.mesh].primitives.flatMap(p => {
      const a = doc.accessors[p.attributes.POSITION];
      assert(a.componentType === 5126 && a.type === 'VEC3' && !a.sparse, 'Expected dense float shoe positions.');
      const view = doc.bufferViews[a.bufferView];
      const offset = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
      return Array.from({ length: a.count }, (_, i) => {
        const start = offset + i * (view.byteStride ?? 12);
        return [0, 4, 8].map(k => binary.readFloatLE(start + k));
      });
    });
  });
}

function lowestPoint(m, vertices) {
  let y = Infinity;
  for (const [x0, y0, z0] of vertices) y = Math.min(y, m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]);
  return y - FLOOR_Y;
}

enableActorCrossfade();
console.log('actor,cm,hz,firstClip,ready_s,peak_m_s,lifts_minus,lifts_plus,lowest_mm,max_gap_both_mm');
for (const id of ['alex', 'mia']) {
  const file = 'assets/3d/household/cafe/' + id + '.glb';
  const { asset, transforms, animator, rootEntity } = openAnimatedModel(file);
  const rig = householdLegs(asset, transforms, id === 'alex' ? '' : '.001');
  assert(rig, 'Missing leg pivots for ' + id);
  const shoes = shoeVertices(file, rig.legs);
  const identity = transforms.createIdentityMatrix();
  for (const cm of distances) {
    const trip = { activity: 'look', facing: 0, path: [floor(0, 0), floor(0, cm / 100)] };
    const scene = { trips: { alex: waiting(-8), mia: waiting(8), maple: waiting(12), [id]: trip } };
    let state = beginScene(scene);
    state.actors[id].heading = 0;
    const airborne = [false, false], lifts = [0, 0];
    let peak = 0, lowest = Infinity, gap = 0, firstClip, frame = 0;
    while (!state.actors[id].ready) {
      assert(++frame <= hz * (10 + cm / 30), id + ' did not finish ' + cm + ' cm');
      state = advanceScene(scene, state, 1 / hz, floor(20, 20));
      const actor = state.actors[id];
      firstClip ??= actor.clip;
      peak = Math.max(peak, actor.speed);
      animator.applyAnimation(0, actor.sample);
      if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
      if (actor.feet) plantHouseholdFeet(transforms, identity, rig, actor.feet, actor);
      transforms.setTransform(rootEntity, identity.rotate(actor.heading, [0, 1, 0]).translate(actor.position));
      const heights = rig.legs.map(({ shoe }, i) => lowestPoint(transforms.getWorldTransform(shoe).data, shoes[i]));
      lowest = Math.min(lowest, ...heights);
      gap = Math.max(gap, Math.min(...heights));
      heights.forEach((y, i) => {
        if (y > 0.004 && !airborne[i]) lifts[i]++;
        airborne[i] = y > 0.004;
      });
    }
    assert(Math.abs(state.actors[id].position[2] - cm / 100) < 1e-5, 'Missed destination');
    console.log([id, cm, hz, firstClip, (frame / hz).toFixed(4), peak.toFixed(3), ...lifts,
      (1000 * lowest).toFixed(3), (1000 * gap).toFixed(3)].join(','));
  }
}
