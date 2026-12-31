/** Isolate world motion from the authored stride and hip counterrotation. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, openAnimatedModel } from './check-cat-turning.mjs';

const { householdLegs } = load('@/utils/native-household-legs');
const { householdGarment, garmentWeights } = load('@/utils/native-household-cloth');
const { solveHem } = load('@/utils/household-fabric');
const { unit } = load('@/constants/household-gaits.json');

for (const id of ['alex', 'mia']) {
  const file = 'assets/3d/household/cafe/' + id + '.glb';
  const bytes = fs.readFileSync(file);
  const model = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  const mesh = (entity) => model.meshes[model.nodes[entity.i].mesh];
  const { asset, rootEntity, transforms } = openAnimatedModel(file);
  asset.getMorphTargetCountAt = (entity) => mesh(entity).primitives[0].targets?.length ?? 0;
  const suffix = id === 'alex' ? '' : '.001';
  const legs = householdLegs(asset, transforms, suffix);
  const surface = id === 'alex' ? 'Blazer surface' : 'Pullover surface';
  const garment = householdGarment(asset, suffix, surface, id === 'alex' ? 0.068 : 0.094, transforms);
  const identity = transforms.createIdentityMatrix();

  // The same pivot must not twist a seated or reclining shirt. Simulate
  // the fresh history that the player supplies after changing an outfit.
  for (const [lap, recline] of [[1, 0], [0, Math.PI / 2], [0, 0]]) {
    const history = {};
    for (let frame = 0; frame < 8; frame++) {
      const pose = identity.rotate(recline, [1, 0, 0]).rotate(frame * 0.04, [0, 1, 0]);
      const result = solveHem(pose, history, 1 / 60, id === 'mia', false, lap);
      if (lap || recline || !frame) assert.ok(result.angularAcceleration === 0);
      else assert.ok(result.angularAcceleration > 0);
      const swapped = solveHem(pose, {}, 1 / 60, id === 'mia', true, lap);
      assert.equal(Math.abs(swapped.angularAcceleration), 0);
    }
  }

  for (const night of [false, true]) {
    const layer = mesh(night ? garment.shirt : garment.mesh);
    assert.deepEqual(layer.extras.targetNames.slice(7, 9), ['Left hip', 'Right hip']);
    assert.deepEqual(layer.extras.targetNames.slice(11, 15), ['Front hem', 'Right hem', 'Back hem', 'Left hem']);
    // Largest +Z displacement of the right hip shape in garment space.
    const twistMm = 1000 * unit * Math.max(...layer.primitives.map((p) => model.accessors[p.targets[8].POSITION].max[2]));
    function run(hz, direction) {
      const dt = 1 / hz;
      const motion = { speed: 0, night };
      let weights = [];
      let start = 0, cruise = 0, brake = 0, lag = 0, follow = 0;
      // Accelerate for 0.4 s, cruise at 1 m/s, brake for 0.4 s. After
      // settling, turn 90 degrees in 0.6 s through the +/-pi boundary.
      const heading = direction * 2.8;
      for (let frame = 0; frame <= 5 * hz; frame++) {
        const t = frame * dt;
        const ramp = (s) => s <= 0 ? 0 : s < 0.4 ? 1.25 * s * s : s - 0.2;
        const travel = ramp(t - 0.2) - ramp(t - 1.4);
        const turn = Math.min(1, Math.max(0, (t - 2.8) / 0.6));
        const yaw = heading + direction * Math.PI / 2 * turn * turn * (3 - 2 * turn);
        transforms.setTransform(rootEntity, identity.rotate(yaw, [0, 1, 0])
          .translate([Math.sin(heading) * travel, 0, Math.cos(heading) * travel]));
        weights = garmentWeights(transforms, garment, legs, weights, dt, motion);
        assert.ok(weights.every((w) => w >= 0 && w <= 1));
        assert.equal(weights[7] * weights[8], 0);
        const twist = direction * (weights[8] - weights[7]) * twistMm;
        if (t <= 0.7) start = Math.max(start, weights[13] * 35);
        if (frame === Math.round(1.3 * hz)) cruise = weights[13] * 35;
        if (t >= 1.4 && t <= 2.2) brake = Math.max(brake, weights[11] * 35);
        if (t < 2.8) assert.ok(Math.abs(twist) < 1e-5);
        if (t > 2.8 && t <= 3.1) lag = Math.max(lag, twist);
        if (t >= 3.4) follow = Math.max(follow, -twist);
      }
      assert.ok(weights[7] + weights[8] < 0.001);
      return [start, cruise, brake, lag, follow];
    }
    const samples = [30, 60, 120].map((hz) => {
      const right = run(hz, 1);
      const left = run(hz, -1);
      assert.ok(right.every((v, i) => Math.abs(v - left[i]) < 0.001));
      console.log(id, night ? 'night' : 'day', hz, 'start/cruise/brake/lag/follow (mm)', right.map(v => v.toFixed(2)).join(' '));
      return right;
    });
    for (const [start, cruise, brake, lag, follow] of samples) {
      assert.ok(start > cruise && cruise > 0.3 && brake > 1);
      assert.ok(lag > 1 && follow > 1 && Math.max(lag, follow) < 9);
    }
    for (let i = 0; i < samples[0].length; i++) {
      const peaks = samples.map((row) => row[i]);
      assert.ok(Math.max(...peaks) - Math.min(...peaks) < 0.6, id + ' frame-dependent hem ' + peaks);
    }
  }
}
