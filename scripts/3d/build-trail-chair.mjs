// The DEV course fades the shell and legs when the cat passes underneath.
// Keep the original geometry and transforms. Group the rim triangles separately.
import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';

const source=readFileSync(new URL('../../assets/3d/native/chairShell.glb',import.meta.url));
const end=20+source.readUInt32LE(12);
const gltf=JSON.parse(source.toString('utf8',20,end));
for(const name of ['Seat','Backrest','Beech leg','Beech leg.001','Beech leg.002','Beech leg.003']) {
  const part=gltf.nodes.find(n=>n.name===name);
  assert.ok(part);
  for(const primitive of gltf.meshes[part.mesh].primitives) {
    const material=gltf.materials[primitive.material];
    material.alphaMode='BLEND';
    material.doubleSided=false;
  }
}
// Separate the round-over and vertical faces from the flat seat.
// Reorder only its triangles, retaining every index and winding.
const seat=gltf.meshes[gltf.nodes.find(n=>n.name==='Seat').mesh];
const face=seat.primitives[0], indices=gltf.accessors[face.indices];
const normals=gltf.accessors[face.attributes.NORMAL];
assert.equal(indices.componentType,5123);
assert.equal(normals.componentType,5126);
const start=a=>end+8+gltf.bufferViews[a.bufferView].byteOffset+(a.byteOffset??0);
const center=[],rim=[];
for(let i=0;i<indices.count;i+=3) {
  const tri=[0,1,2].map(j=>source.readUInt16LE(start(indices)+2*(i+j)));
  const flat=tri.every(j=>Math.abs(source.readFloatLE(start(normals)+12*j+4))>.97);
  (flat ? center : rim).push(...tri);
}
assert.ok(center.length && rim.length && center.length+rim.length===indices.count);
[...center,...rim].forEach((value,i)=>source.writeUInt16LE(value,start(indices)+2*i));
const material=gltf.materials.push({...gltf.materials[face.material],name:'Seat rim'})-1;
indices.count=center.length;
const edge=gltf.accessors.push({...indices,count:rim.length,byteOffset:(indices.byteOffset??0)+2*center.length})-1;
seat.primitives.push({...face,material,indices:edge});
const json=Buffer.from(JSON.stringify(gltf));
const body=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const output=Buffer.concat([source.subarray(0,20),body,source.subarray(end)]);
output.writeUInt32LE(output.length,8);
output.writeUInt32LE(body.length,12);
writeFileSync(new URL('../native/apartment-play/trail-chair.glb',import.meta.url),output);
