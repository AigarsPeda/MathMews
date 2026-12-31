import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import { createGameLoader } from '../game-loader.mjs';

const { drawingPath, inkCutoff } = createGameLoader()('@/utils/household-drawing');
const positions = [], colors = [], indices = [];
function vertex(p, dx, dz) {
  positions.push(p.x + dx * p.width / 2, 0, p.z + dz * p.width / 2);
  // The fragment passes the mask when (1 + progress) / (1 + t) >= 1.
  // Interpolation across each strip reveals a continuous line in one draw.
  const rgb = p.nose ? [0.79, 0.09, 0.095] : [0.045, 0.029, 0.061];
  colors.push(...rgb, 1 / (1 + p.t));
  return positions.length / 3 - 1;
}
for (const [i, p] of drawingPath.entries()) {
  const q = drawingPath[i - 1];
  if (!p.start) {
    const length = Math.hypot(p.x - q.x, p.z - q.z);
    const dx = (p.z - q.z) / length, dz = (q.x - p.x) / length;
    const a = vertex(q, dx, dz), b = vertex(q, -dx, -dz);
    const c = vertex(p, dx, dz), d = vertex(p, -dx, -dz);
    indices.push(a, b, c, b, d, c);
  }
  // Rounded joins and stroke ends.
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4;
    const k = vertex(p, Math.cos(a), Math.sin(a));
    if (j > 1) indices.push(k - j, k, k - 1);
  }
}

const attributes = { POSITION: 0, COLOR_0: 1 };
const data = [new Float32Array(positions), new Float32Array(colors), new Uint16Array(indices)];
let length = 0;
const bufferViews = data.map((array, i) => {
  const view = { buffer: 0, byteOffset: length, byteLength: array.byteLength, target: i === 2 ? 34963 : 34962 };
  length += array.byteLength;
  return view;
});
const bounds = (fn) => [0, 1, 2].map(axis => fn(...data[0].filter((_, i) => i % 3 === axis)));
const gltf = {
  asset: { version: '2.0', generator: 'BrainPet pencil drawing' }, scene: 0,
  scenes: [{ nodes: [0] }], nodes: [{ name: 'Cat sketch', mesh: 0 }],
  meshes: [{ primitives: [{ material: 0, attributes, indices: 2 }] }],
  extensionsUsed: ['KHR_materials_unlit'],
  materials: [{ name: 'Pencil lines', doubleSided: true, alphaMode: 'MASK', alphaCutoff: inkCutoff,
    extensions: { KHR_materials_unlit: {} }, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0] } }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min: bounds(Math.min), max: bounds(Math.max) },
    { bufferView: 1, componentType: 5126, count: colors.length / 4, type: 'VEC4' },
    { bufferView: 2, componentType: 5123, count: indices.length, type: 'SCALAR' },
  ],
  bufferViews, buffers: [{ byteLength: length }],
};
const json = Buffer.from(JSON.stringify(gltf));
const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32);
json.copy(padded);
const header = new Uint32Array([0x46546c67, 2, 28 + padded.length + length, padded.length, 0x4e4f534a]);
const binary = new Uint32Array([length, 0x004e4942]);
fs.writeFileSync('assets/3d/household/drawing.glb', Buffer.concat(
  [header, padded, binary, ...data].map(array => Buffer.from(array.buffer, array.byteOffset, array.byteLength))
));
