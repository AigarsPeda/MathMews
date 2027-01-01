import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import sharp from 'sharp';

// Pass --skid to build the puffs and short floor scuffs from the same quad.
const skid = process.argv.includes('--skid');
const size = 128, rgba = Buffer.alloc(size * size * 4);
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const radius = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1);
  const fade = Math.max(0, 1 - radius * radius);
  const i = (y * size + x) * 4;
  if (skid) {
    // Overlap soft billows into one plume. +V points towards the toes:
    // start narrow and dense there, then widen and thin out behind.
    // A crisp rim around a flat centre reads as water on the floor.
    const u = (x+.5)/size*2-1, v = (y+.5)/size*2-1;
    let clear = 1;
    for (const [a,b,r,weight] of [[0,.33,.20,.86],[.10,.06,.27,.84],[-.15,-.16,.29,.82],
      [.30,-.40,.33,.85],[-.28,-.51,.30,.78],[.53,-.18,.29,.77],[-.54,-.24,.29,.74],
      [.02,-.61,.26,.65]])
      clear *= 1-weight*Math.exp(-((u-a)**2+(v-b)**2)/(r*r));
    const density = 1-clear, t = Math.max(0,Math.min(1,(density-.14)/.76));
    const smoke = t*t*(3-2*t);
    // Separate the rolling folds even where their combined opacity
    // saturates. Keep the shading broad enough to survive mipmapping.
    const fold = Math.cos(9*u + 3*v) * Math.sin(10*v - 2*u);
    const light = .81 + .19*fold;
    rgba.fill(Math.round(98+157*smoke*smoke*light),i,i+3);
    rgba[i+3] = Math.round(245*smoke*Math.min(1,fade*2.2));
  } else rgba[i+3] = Math.round(160 * fade);
}
const png = await sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
const gltf = { asset: { version: '2.0', generator: 'Zinika contact shadow' }, scene: 0,
  scenes: [{ nodes: [0] }], nodes: [{ name: 'Soft ground shadow', mesh: 0 }],
  meshes: [], accessors: [], bufferViews: [], buffers: [],
  extensionsUsed: ['KHR_materials_unlit'],
  materials: [{ name: 'Soft contact shadow', doubleSided: true, alphaMode: 'BLEND',
    extensions: { KHR_materials_unlit: {} },
    pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 } }],
  textures: [{ source: 0, sampler: 0 }], samplers: [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }], images: [],
};
const chunks = []; let length = 0;
function bytes(data, target) {
  const index = gltf.bufferViews.length;
  gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length, ...(target ? { target } : {}) });
  const padded = Buffer.alloc(Math.ceil(data.length / 4) * 4); data.copy(padded);
  chunks.push(padded); length += padded.length;
  return index;
}
function accessor(values, type, componentType, components, target) {
  const data = Buffer.alloc(values.length * (componentType === 5126 ? 4 : 2));
  values.forEach((value, i) => componentType === 5126 ? data.writeFloatLE(value, i * 4) : data.writeUInt16LE(value, i * 2));
  const index = gltf.accessors.length;
  gltf.accessors.push({ bufferView: bytes(data, target), componentType, type, count: values.length / components,
    ...(type === 'VEC3' ? { min: [-1, 0, -1], max: [1, 0, 1] } : {}) });
  return index;
}
gltf.meshes.push({ primitives: [{ material: 0, attributes: {
  POSITION: accessor([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 'VEC3', 5126, 3, 34962),
  TEXCOORD_0: accessor([0, 0, 1, 0, 1, 1, 0, 1], 'VEC2', 5126, 2, 34962),
}, indices: accessor([0, 2, 1, 0, 3, 2], 'SCALAR', 5123, 1, 34963) }] });
gltf.images.push({ bufferView: bytes(png), mimeType: 'image/png' });
if (skid) {
  // A pair of narrow, feathered lines left by one slipping paw.
  // Bright centres and darker edges read on both pale and dark wood.
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u = Math.abs((x+.5)/size*2-1);
    const v = Math.abs((y+.5)/size*2-1);
    const d = Math.abs(u-.43);
    const i = (y*size+x)*4;
    rgba.fill(Math.round(42+213*Math.max(0,1-d/.24)),i,i+3);
    rgba[i+3] = Math.round(255*Math.max(0,1-(d/.37)**2)*Math.min(1,(1-v)*6));
  }
  const lines = await sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
  gltf.images.push({ bufferView: bytes(lines), mimeType: 'image/png' });
  gltf.textures.push({ source: 1, sampler: 0 });
  const ids = Array.from({length:16},(_,i)=>i);
  gltf.asset.generator = 'Zinika skid dust';
  gltf.scenes[0].nodes = ids;
  gltf.nodes = ids.map(mesh => ({ name: mesh<8 ? 'Dust ' + mesh : 'Scuff ' + (mesh-8), mesh }));
  gltf.meshes = ids.map(material => ({ primitives: [{ ...gltf.meshes[0].primitives[0], material }] }));
  gltf.materials = ids.map(i => ({ ...gltf.materials[0], name: 'Puff ' + i,
    pbrMetallicRoughness: { ...gltf.materials[0].pbrMetallicRoughness, baseColorTexture: {index:i<8 ? 0 : 1}, baseColorFactor: [0,0,0,0] } }));
}
gltf.buffers.push({ byteLength: length });
const json = Buffer.from(JSON.stringify(gltf)), padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32); json.copy(padded);
const header = Buffer.alloc(20); header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + padded.length + length, 8); header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
const binary = Buffer.alloc(8); binary.writeUInt32LE(length); binary.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync('assets/3d/native/' + (skid ? 'cat-skid-dust' : 'room-contact-shadow') + '.glb', Buffer.concat([header, padded, binary, ...chunks]));
