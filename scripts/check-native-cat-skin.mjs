/** Check the actual mobile GLB, rather than only the Blender authoring objects. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';

const { catPropGroups } = createGameLoader()('@/utils/native-cat-props');

for (const coat of ['orange', 'grey', 'white']) {
  const file = fs.readFileSync(`assets/3d/native/cat-${coat}.glb`);
  const jsonLength = file.readUInt32LE(12);
  const model = JSON.parse(file.subarray(20, 20 + jsonLength));
  const binary = file.subarray(28 + jsonLength);
  function accessor(index) {
    const a = model.accessors[index], view = model.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const [bytes, read] = { 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] }[a.componentType];
    const stride = view.byteStride ?? bytes * size, offset = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: size }, (_, j) => binary[read](offset + i * stride + j * bytes)));
  }
  // Each prop has one dedicated bone. Cross-check the render groups
  // against the exported scale keys, independently of mesh/clip ordering.
  const meshes = model.nodes.filter(node => node.mesh !== undefined);
  const clips = Object.fromEntries(model.animations.map(({ name }, index) => [name, { index }]));
  const props = catPropGroups({ getRenderableEntities: () => meshes }, { getEntityName: e => e.name }, clips);
  const parts = meshes.filter(node => node.name.endsWith(' Game prop'));
  assert.equal(props.groups.flat().length, parts.length);
  for (const part of parts) {
    const primitive = model.meshes[part.mesh].primitives[0];
    const bone = model.skins[part.skin].joints[accessor(primitive.attributes.JOINTS_0)[0][0]];
    const group = props.groups.findIndex(entities => entities.includes(part));
    assert.ok(group >= 0, part.name);
    for (const [index, animation] of model.animations.entries()) {
      const channel = animation.channels.find(({ target }) => target.node === bone && target.path === 'scale');
      const scales = accessor(animation.samplers[channel.sampler].output);
      const visible = scales.some(scale => scale.some(value => Math.abs(value) > .00001));
      assert.equal(!!(props.byClip[index] & (1 << group)), visible, `${coat}/${animation.name}: ${part.name}`);
    }
  }
  console.log(`${coat}: verified ${parts.length} prop meshes across ${model.animations.length} clips`);
  const node = model.nodes.find(n => n.name === 'Game cat skin');
  assert.ok(node, `${coat}: a single connected body skin is exported`);
  const mesh = model.meshes[node.mesh];
  assert.equal(mesh.primitives.length, 1, 'One continuous coat surface');
  const primitive = mesh.primitives[0], positions = accessor(primitive.attributes.POSITION);
  const weights = accessor(primitive.attributes.WEIGHTS_0), joints = accessor(primitive.attributes.JOINTS_0);
  for (let i = 0; i < weights.length; i++) {
    assert.ok(Math.abs(weights[i].reduce((a, b) => a + b, 0) - 1) < 1e-5, `${coat}: normalized skin weights`);
    assert.ok(joints[i].every(j => j < model.skins[node.skin].joints.length));
    const stable = joints[i][weights[i].indexOf(Math.max(...weights[i]))];
    weights[i].forEach((weight, k) => {
      if (weight === 0) assert.equal(joints[i][k], stable, 'Unused influence slots never reference hidden prop bones');
    });
  }
  const fur = model.nodes.find(n => n.name === 'Short plush fur');
  assert.ok(fur && fur.skin === node.skin, `${coat}: fur follows the same skeleton`);
  const fibres = model.meshes[fur.mesh].primitives;
  assert.equal(fibres.length, 1, 'Keep the hairs in one primitive');
  const strand = fibres[0];
  assert.equal(strand.material, primitive.material, 'Reuse the coat atlas');
  const hair = accessor(strand.indices).flat();
  assert.ok(hair.length > 30000 && hair.length < 65536, 'Dense coat within the 16-bit vertex budget');
  const uv = accessor(strand.attributes.TEXCOORD_0);
  const mix = accessor(strand.attributes.WEIGHTS_0), bones = accessor(strand.attributes.JOINTS_0);
  for (let i=0; i<hair.length; i+=3) {
    const root = hair[i];
    assert.ok(Math.abs(mix[root].reduce((a,b)=>a+b,0)-1)<1e-5, 'Normalized follicle weights');
    for (const v of [hair[i+1],hair[i+2]]) {
      assert.deepEqual(bones[v], bones[root], 'A hair cannot span two joint sets');
      assert.deepEqual(mix[v], mix[root], 'The tip follows the roots through curled poses');
      assert.deepEqual(uv[v], uv[root], 'Each strand inherits its root colour');
    }
  }
  console.log(`${coat}: ${hair.length/3} skinned hairs`);
  // GLB splits vertices at attribute seams; weld their positions for topology.
  const welded = new Map(), ids = positions.map(p => {
    const key = p.map(v => Math.round(v * 100000)).join(',');
    if (!welded.has(key)) welded.set(key, welded.size);
    return welded.get(key);
  });
  const edges = new Map(), adjacent = Array.from({ length: welded.size }, () => new Set());
  const indices = accessor(primitive.indices).flat();
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = indices.slice(i, i + 3).map(index => ids[index]);
    if (new Set(triangle).size < 3) continue;
    for (let j = 0; j < 3; j++) {
      const a = triangle[j], b = triangle[(j + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);adjacent[a].add(b);adjacent[b].add(a);
    }
  }
  assert.ok([...edges.values()].every(count => count === 2), `${coat}: no open seams or internal branching faces`);
  const visited = new Set(), components = [];
  for (let id = 0; id < welded.size; id++) {
    if (visited.has(id)) continue;
    const component = new Set([id]), pending = [id]; visited.add(id);
    while (pending.length) for (const next of adjacent[pending.pop()]) if (!visited.has(next)) {
      visited.add(next); component.add(next); pending.push(next);
    }
    components.push(component);
  }
  components.sort((a,b) => b.size-a.size);
  const body = components[0], bodyJoints = new Set();
  assert.ok(body.size > welded.size*.75, `${coat}: the torso is a continuous main skin`);
  const jointNames = model.skins[node.skin].joints.map(index => model.nodes[index].name);
  for (let i = 0; i < ids.length; i++) {
    if (body.has(ids[i])) weights[i].forEach((weight,k) => { if (weight > .01) bodyJoints.add(jointNames[joints[i][k]]); });
    else weights[i].forEach((weight,k) => {
      if (weight > .01) assert.ok(['head','neck','ear.L','ear.R'].includes(jointNames[joints[i][k]]), 'Separate ear/nose inserts stay attached to the head');
    });
  }
  for (const joint of ['spine','head','neck','ear.L','ear.R','L.forelegjoint0','R.forelegjoint0','L.hindlegjoint0','R.hindlegjoint0','tailjoint0'])
    assert.ok(bodyJoints.has(joint), `${coat}: ${joint} deforms the same connected body`);
  const named = new Map(model.nodes.map((n, i) => [n.name, i]));
  assert.ok(jointNames.length <= 255, coat+' exceeds the Filament bone palette');
  const vertebrae = (region,count) => Array.from({length:count},(_,i)=>region+(i+1));
  const details = [
    ['neck',...vertebrae('C',7).reverse()], ['spine',...vertebrae('T',13).reverse()],
    ['spine',...vertebrae('L',7),'sacrum'],
  ];
  for (const side of ['L','R']) {
    details.push([side+'.carpus',side+'.front.D1.1',side+'.front.D1.2']);
    for (const foot of ['front','rear']) for (const digit of [2,3,4,5]) {
      const base = side+'.'+foot+'.';
      details.push([base+'paw',...[1,2,3].map(n=>base+'D'+digit+'.'+n)]);
    }
    for (const [anchor,groups] of [
      [side+'.forelegjoint0',['triceps','biceps']], [side+'.hindlegjoint0',['quadriceps','hamstrings']],
      [side+'.hindlegjoint1',['gastrocnemius']], ['spine',['longissimus','abdominal']],
    ]) for (const group of groups) details.push([anchor,side+'.'+group]);
  }
  for (const [, ...bones] of details) for (const name of bones)
    assert.ok(bodyJoints.has(name), coat+' '+name+' lacks weights on the main skin');
  const chains = [['spine','chest','neck','head','ear.L'], ['head','ear.R'], ['spine','tailjoint0'], ['spine','pelvis']];
  chains.push(...details);
  for (const side of ['L','R']) {
    chains.push(['chest',side+'.scapula',side+'.forelegjoint0',side+'.forelegjoint1',side+'.carpus',side+'.front.paw'],
      ['pelvis',side+'.hindlegjoint0',side+'.hindlegjoint1',side+'.hock',side+'.rear.paw']);
    for (const bone of ['scapula','carpus','hock']) {
      assert.ok(bodyJoints.has(side+'.'+bone), coat+' '+side+'.'+bone+' must deform the connected skin');
    }
  }
  for (const chain of chains) for (let i=1;i<chain.length;i++) {
    const parent=chain[i-1], child=chain[i];
    assert.ok(model.nodes[named.get(parent)]?.children?.includes(named.get(child)), `${coat}: anatomical ${parent} → ${child} hierarchy`);
  }
  console.log(`${coat}: connected body and sealed ear inserts, ${welded.size} vertices, safe normalized four-joint weights and anatomical hierarchy.`);
}
