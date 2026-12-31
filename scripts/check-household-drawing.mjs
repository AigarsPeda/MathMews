/** Run the native drawing callback against the shipped line mesh and pencil pose. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { load, openAnimatedModel } from './check-cat-turning.mjs';

const { drawingPage, drawingPath, drawingTip } = load('@/utils/household-drawing');
const { propsAt } = load('@/utils/household-props');
const { unit } = load('@/constants/household-gaits.json');
const { transforms } = openAnimatedModel('assets/3d/household/cafe/alex.glb');
const file = fs.readFileSync('assets/3d/household/drawing.glb');
const length = file.readUInt32LE(12);
const model = JSON.parse(file.subarray(20, 20 + length));
const binary = file.subarray(28 + length);
const { COLOR_0, POSITION } = model.meshes[0].primitives[0].attributes;
const cutoff = model.materials[0].alphaCutoff;
assert.equal(model.materials[0].alphaMode, 'MASK');
const floats = i => new Float32Array(binary.buffer, binary.byteOffset + model.bufferViews[i].byteOffset, model.bufferViews[i].byteLength / 4);
const colors = floats(COLOR_0), vertices = floats(POSITION);
let alpha, matrix, render, updates;
const material = { setFloat4Parameter(key, value) {
  assert.equal(key, 'baseColorFactor');
  alpha = value[3];
  updates++;
} };
const mocks = {
  react: { memo: fn => fn, useMemo: fn => fn(), useEffect: fn => fn() },
  'react-native-worklets-core': { useSharedValue: value => ({ value }) },
  'react-native-filament': {
    useModel: () => ({ state: 'loaded', asset: { getFirstEntityByName: name => model.nodes.find(n => n.name === name) } }),
    useFilamentContext: () => ({
      transformManager: { ...transforms, setTransform: (_, m) => { matrix = m.data; } },
      renderableManager: { getMaterialInstanceAt: () => material },
    }),
    RenderCallbackContext: { useRenderCallback: fn => { render = fn; } },
  },
};
const exports = {};
const { outputText } = ts.transpileModule(fs.readFileSync('components/pet/native/NativePageDrawing.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
});
vm.runInNewContext(outputText, { exports, require: id => mocks[id] ?? load(id) });

for (const [modelId, heading, scale] of [['officePaper1', 0.96, 0.39], ['kidsSketchbook', -1.32, 0.72]]) {
  const instanceId = 'paper';
  const object = { modelId, heading, scale, instanceId, position: [1, 0.8, 2], apartmentTarget: { room: 'office', id: instanceId } };
  const page = drawingPage(object);
  assert.equal(drawingPage({ ...object, instanceId: 'office:paper' }).id, page.id);
  const mark = {}, editingObject = {};
  const trip = { page, desk: page.center, facing: 0.42, activity: 'sketch' };
  const scene = { trips: { alex: trip, mia: { activity: 'wait' } }, inventory: { locations: {}, food: {} } };
  alpha = updates = 0;
  exports.NativePageDrawing({ page, instanceId, mark, editingObject, register: id => assert.equal(id, instanceId) });
  const point = (x, z) => [0, 1, 2].map(i => matrix[12 + i] + matrix[i] * x + matrix[8 + i] * z);
  for (const hz of [30, 60, 120]) {
    let lifts = 0;
    for (let i = 0; i <= 21 * hz; i++) {
      const elapsed = i / hz;
      const state = propsAt(scene, { actors: { alex: { elapsed }, mia: {} } });
      if (elapsed <= 4.1) assert.ok(!state.mark);
      if (state.mark) mark.value = state.mark;
      render();
      if (!state.mark || elapsed > 16.9) continue;
      const progress = state.mark.progress;
      const tip = drawingTip(progress);
      if (tip.lift > 0) lifts++;
      const ink = point(tip.x, tip.z);
      const pencil = state.result.Pencil;
      const nib = transforms.createIdentityMatrix().rotate(pencil.roll, [0, 0, 1])
        .rotate(pencil.yaw, [0, 1, 0]).translate(pencil.p).translate([0, -tip.lift, 0]).data;
      const error = ink.map((v, k) => nib[12 + k] - 18 * unit * nib[k] - v);
      assert.ok(Math.hypot(error[0], error[2]) < 0.00001 && Math.abs(error[1] - 0.0045) < 0.00001);
      if (progress < 1) assert.ok(Math.abs(alpha / cutoff - 1 - progress) < 1e-6);
    }
    assert.ok(lifts > hz && alpha === 1);
  }
  // The rounded join at each path point must appear with that point.
  for (const p of drawingPath) {
    let found = false;
    for (let i = 0; i < vertices.length / 3; i++) {
      if (Math.abs(vertices[3 * i] - p.x - p.width / 2) > 1e-6 || Math.abs(vertices[3 * i + 2] - p.z) > 1e-6) continue;
      if (Math.abs(colors[4 * i + 3] * (1 + p.t) - 1) < 1e-6) found = true;
    }
    assert.ok(found, 'Rebuild drawing.glb after changing the pencil path');
  }
  mark.value = propsAt(scene, { actors: { alex: { elapsed: 9 }, mia: {} } }).mark;
  render();
  const partial = alpha, calls = updates;
  mark.value = { ...mark.value, id: 'another page', progress: 1 };
  render();
  assert.ok(partial > 0 && partial < 1 && alpha === partial && updates === calls);
  editingObject.value = { ...object, position: [3, 0.9, 4], heading: 1.7 };
  render();
  assert.ok(Math.abs(point(0, 0)[0] - drawingPage(editingObject.value).center[0]) < 1e-6);
  editingObject.value = undefined;
  render();
  assert.ok(Math.abs(point(0, 0)[0] - page.center[0]) < 1e-6 && alpha === partial);
}
console.log('Verified progressive pencil marks, tip contact, stroke lifts, interruptions and moved pages at 30/60/120 FPS.');
