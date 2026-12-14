// Rebuild after changing the apartment footprint, window models or pane data.
// The fixed shell and player-placed glass share the same four textures.
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import sharp from 'sharp';
import { createGameLoader } from '../game-loader.mjs';

const load = createGameLoader();
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const { GLASS_BAYS, DINING_SKYLIGHT } = load('@/utils/apartment-lighting');
const positions = [], uvs = [], movingUvs = [], colors = [], indices = [];
const bayDepth = 3.22;
const smooth = t => Math.max(0, Math.min(1, t)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, t)));

// Vertex opacity keeps the moving glass patterns within the static light.
// Taper the meeting edges of the two projections at the living room corner.
function patch(width, depth, point, corner = false, roof = false) {
  const cols = 16, rows = 10;
  const phase = positions.length / (3 * (cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows;
    const distance = v * depth;
    const skew = roof ? 0 : .46 * v;
    const edge = corner ? (1 - u) * width + skew - distance : 1;
    const fade = smooth(Math.min(u, 1 - u) * 9) * smooth(v * 7) * smooth((1 - v) * 3.8) * smooth(edge * 2);
    const [x, z] = point(u * width - skew, distance);
    const index = positions.length / 3;
    positions.push(x, FLOOR_Y + .005, z);
    colors.push(255, 255, 255, Math.round(255 * fade * (roof ? .65 : 1)));
    uvs.push(u, v / 2);
    movingUvs.push(u, v / 2 + (phase * 3) % 8);
    if (i && j) indices.push(index - cols - 2, index - 1, index, index - cols - 2, index, index - cols - 1);
  }
}
for (const bay of GLASS_BAYS) {
  const [id, side] = bay.id.split('-');
  if (side === 'SE') continue; // Fill light shared by the two actual windows.
  const room = PLAN_ROOMS.find(r => r.id === id);
  const [x, , z] = bay.position;
  const south = side === 'S';
  const width = (south ? room.width : room.depth) - 1.4;
  patch(width, bayDepth, (u, v) => south ? [x + u - width / 2, z - v] : [x - v, z + u - width / 2],
    id === 'livingRoom');
}
const [cx, , cz] = DINING_SKYLIGHT.position;
patch(3.9, 3.15, (u, v) => [cx - 1.55 + u, cz - 1.05 + v], false, true);

function aperture(u,v) {
  const distance = Math.min(Math.abs(u * 4 - Math.round(u * 4)) / 4, Math.abs(v - .42) * .52);
  const pane = smooth((distance - .004) / (.016 + .021 * v));
  const edge = smooth(Math.min(u, 1 - u) * 9) * smooth(v * 7) * smooth((1 - v) * 3);
  return { pane, edge };
}
const size = 512, height = 256;
const glass = Buffer.alloc(size * size * 4);
for (let y = 0; y < height; y++) for (let x = 0; x < size; x++) {
  // Soften the mullions with distance from the glass.
  const u = (x + .5) / size, v = (y + .5) / height;
  const { pane, edge } = aperture(u,v);
  const offset = (y * size + x) * 4;
  for (let k = 0; k < 3; k++) glass[offset + k] = 38 + 217 * pane;
  glass[offset + 3] = Math.round(255 * (.78 - .06 * pane) * edge * (1 - .28 * v));
}
// Trace real panes and subtract the bars of each model's closed sash.
// The mask must be in the texture: vertex alpha can be ignored by the
// mobile glTF unlit material, leaving a sharply rectangular patch.
const { GLASS_PROFILES, glassRegion, windowGlass, windowFloorPose } = load('@/utils/native-window-light');
const panes = load('@/constants/window-weather-panes.json');
for (const id of GLASS_PROFILES) {
  const { u, v, du, dv } = glassRegion(id);
  const x = Math.round(u * size), y = Math.round(v * size);
  const w = Math.round((u + du) * size) - x, h = Math.round(dv * size);
  const left = Math.min(...panes[id].map(p => p.min[0])), bottom = Math.min(...panes[id].map(p => p.min[1]));
  const sx = w * .86 / (Math.max(...panes[id].map(p => p.max[0])) - left);
  const sy = h * .86 / (Math.max(...panes[id].map(p => p.max[1])) - bottom);
  const outline = panes[id].map(p => '<polygon fill="white" points="' +
    p.polygon.map(([a,b]) => [a-left,b-bottom].join(',')).join(' ') + '"/>').join('');
  const file = fs.readFileSync('assets/3d/native/' + id + '.glb');
  const model = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  const sash = model.nodes.find(node => node.name === 'Interaction part 0');
  const bars = sash.children.map(i => model.nodes[i]).filter(node =>
    /muntin|crossbar|mullion|transom bar|Window sash|Blind slat|Shoji lattice/.test(node.name)).map(node => {
    const { min, max } = model.accessors[model.meshes[node.mesh].primitives[0].attributes.POSITION];
    const px = node.translation[0] + sash.translation[0] - left + min[0];
    const py = node.translation[1] + sash.translation[1] - bottom + min[1];
    return '<rect fill="black" x="'+px+'" y="'+py+'" width="'+(max[0]-min[0])+'" height="'+(max[1]-min[1])+'"/>';
  }).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">' +
    '<rect width="100%" height="100%"/><g transform="translate('+w*.07+' '+h*.07+') scale('+sx+' '+sy+')">' +
    outline + bars + '</g></svg>';
  const mask = await sharp(Buffer.from(svg)).blur(2.4).extractChannel(0).raw().toBuffer();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const offset = ((y + j) * size + x + i) * 4;
    glass.fill(255, offset, offset + 3);
    glass[offset + 3] = Math.round(mask[j*w+i] * (.8 - .22*j/h));
  }
}
const frame = await sharp(glass, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
const tileWidth = 224;
const cutouts = await sharp(frame).resize(tileWidth, tileWidth).extractChannel('alpha').raw().toBuffer();

// One looping 8x8 sheet per forecast. Each drop has its own phase and speed.
// Bake the soft aperture mask into every frame, so nothing slides off a sharp
// rectangle or crosses the mullions. Only UV offsets change at runtime.
let seed = 907;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const tau = Math.PI * 2;
const wrap = t => t - Math.floor(t);

// Water beads pin to the glass until they collect enough water. Project
// short curved sections of their trails, with a bright lip on the lower edge.
function refraction({ x, y, phase, size, speed, a }, time, w, h) {
  const age = wrap(time + phase);
  const release = .12 + .38 * speed;
  const fall = t => .42 * smooth((t - release) / .23) + .58 * smooth((t - release - .32) / .29);
  const travel = 6 + 36 * (1 - speed) ** 2;
  const path = t => {
    const d = travel * fall(t);
    const bend = 3.2 * Math.sin(d * .26 + a) + 1.4 * Math.cos(d * .51 - a);
    return [x * w + bend + .21 * Math.sin(a) * d, y * h + travel * .47 - d];
  };
  const [cx, cy] = path(age);
  const [mx, my] = path(age - .063);
  const [tx, ty] = path(age - .13);
  const alpha = smooth(age * 5) * smooth((1-age)*4) * (.8 + .17*Math.sin(a+age*tau));
  const radius = size * (1.32 + .59 * smooth((age - release + .1)*8));
  const merge = smooth((release-age)*6);
  const tail = 'M'+tx+' '+ty+' Q'+mx+' '+my+' '+cx+' '+cy;
  return '<g opacity="'+alpha+'">' +
    '<path d="'+tail+'" stroke="#354250" stroke-width="'+radius*1.25+'" stroke-linecap="round" fill="none" opacity=".58"/>' +
    '<path d="'+tail+'" transform="translate(.6 0)" stroke="#dfe7ea" stroke-width="'+radius*.58+'" fill="none" opacity=".7"/>' +
    '<circle cx="'+cx+'" cy="'+cy+'" r="'+radius+'" fill="#303c47"/>' +
    '<ellipse cx="'+(cx+.3)+'" cy="'+(cy-radius*.75)+'" rx="'+radius*.88+'" ry="'+radius*.52+'" fill="#eff6fa"/>' +
    (speed < .45 ? '<circle cx="'+(cx + 5*merge*Math.cos(a))+'" cy="'+(cy-merge*3)+'" r="'+radius*.52*merge+'" fill="#c2ced5"/>' : '') + '</g>';
}

// Crop the same rain field in floor units for each glass profile. Stretching
// a drop across a small atlas cell made it huge under wide placed windows.
const rainWindows = GLASS_PROFILES.map(id => {
  const pane = windowGlass(id);
  const { u, v, du, dv } = pane.region;
  const { scale } = windowFloorPose({ position: [0, 0, 0], heading: 0, scale: 1 }, pane, []);
  const width = tileWidth * scale[0] / 5.25, height = tileWidth / 2 * scale[2] / bayDepth;
  const x = (tileWidth - width) / 2, y = (tileWidth / 2 - height) / 2;
  return `<svg x="${u*tileWidth}" y="${v*tileWidth}" width="${du*tileWidth}" height="${dv*tileWidth}"
    viewBox="${x} ${y} ${width} ${height}" preserveAspectRatio="none"><use xlink:href="#drops"/></svg>`;
}).join('');

async function pattern(kind, count) {
  const w = tileWidth, h = tileWidth / 2;
  const tile = Buffer.alloc(w * 8 * w * 8 * 4);
  const items = Array.from({ length: count }, () => ({
    x: random(), y: random(), phase: random(), size: .44 + random() * .72, a: random() * tau, speed: random(),
  }));
  for (let frame = 0; frame < 64; frame++) {
    const t = frame / 64;
    const marks = items.map(item => {
      if (kind === 'rain') return refraction(item,t,w,h);
      const {x,phase,size,a,speed} = item;
      const progress = wrap(phase + t * (1 + Math.floor(speed * 1.3)));
      const sway = Math.sin(progress * tau + a);
      const u = x + .055 * sway + .12 * progress;
      const v = 1 - progress;
      const angle = (a + sway * .8 + progress * 2) * 180/Math.PI;
      const opacity = (.5 + speed * .5) * smooth(Math.min(progress,1-progress)*8);
      const mark = kind === 'snow'
          ? '<circle r="2.8" cx="-.7" cy=".9" fill="#55718b"/><circle r="2.35" fill="white"/>' +
            (speed < .78 ? '' : '<path d="M-5 0H5 M-2.5 -4L2.5 4 M-2.5 4L2.5 -4" stroke="white" stroke-width="1.6"/>')
          : '<path d="M0 5L-6 6L-4 3L-10 0L-7 -1L-7 -5L-3 -3L-4 -7L-2 -6L0 -11L2 -6L4 -7L3 -2L7 -5L7 -1L10 0L5 3L6 6L1 5L1 9L0 9Z" fill="' +
            (speed > .5 ? '#5f3216' : '#ba611b') + '"/>';
      return '<g transform="translate('+u*w+' '+v*h+') rotate('+angle+') scale('+size+')" opacity="'+opacity+'">'+mark+'</g>';
    });
    const rain = kind === 'rain';
    const svg = rain
      ? `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${w}">
          <svg width="${w}" height="${h}"><g id="drops">${marks.join('')}</g></svg>${rainWindows}</svg>`
      : '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+marks.join('')+'</svg>';
    const rgba = await sharp(Buffer.from(svg)).blur(rain ? .52 : .86).raw().toBuffer();
    const start = (frame % 8) * w + Math.floor(frame/8) * w * w * 8;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i = (y*w+x)*4;
      // Snow and leaves use a second offset sample for smaller panes.
      const other = (y*w + (x+83)%w)*4;
      const sample = rain ? i + h*w*4 : rgba[i+3] >= rgba[other+3] ? i : other;
      const mask = cutouts[(y+h)*w+x] / 180;
      if (mask && rgba[sample+3]) {
        const dest = (start + (y+h)*w*8 + x)*4;
        tile[dest] = rgba[sample]; tile[dest+1] = rgba[sample+1]; tile[dest+2] = rgba[sample+2];
        tile[dest+3] = Math.round(rgba[sample+3] * Math.min(1, mask * mask));
      }
      if (!rgba[i+3]) continue;
      const u = (x+.5)/w, v = (y+.5)/h;
      const { pane, edge } = aperture(u,v);
      const out = (start + y*w*8 + x)*4;
      tile[out] = rgba[i]; tile[out+1] = rgba[i+1]; tile[out+2] = rgba[i+2];
      // The end panes and the strip immediately below the sill see much
      // less sky than the middle of the window, especially at the corner.
      const spill = smooth(Math.min(u,1-u)*4.5) * smooth(v*4.2);
      tile[out+3] = Math.round(rgba[i+3] * edge * (.15+.85*pane) * (.12+.88*spill));
    }
  }
  return sharp(tile,{raw:{width:w*8,height:w*8,channels:4}}).png({palette:true,colours:96,dither:0}).toBuffer();
}

const gltf = {
  asset: { version: '2.0', generator: 'Math Mews floor light' }, scene: 0, scenes: [{ nodes: [] }],
  extensionsUsed: ['KHR_materials_unlit', 'KHR_texture_transform'], nodes: [], meshes: [], materials: [],
  textures: [], images: [], accessors: [], bufferViews: [], buffers: [],
};
const chunks = [];
let length = 0;
function view(data) {
  const id = gltf.bufferViews.length;
  gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.byteLength });
  const chunk = Buffer.alloc(Math.ceil(data.byteLength / 4) * 4);
  chunk.set(data);
  chunks.push(chunk);
  length += chunk.length;
  return id;
}
function accessor(array, type, count, componentType, extra = {}) {
  const bufferView = view(new Uint8Array(array.buffer));
  return gltf.accessors.push({ bufferView, type, count, componentType, ...extra }) - 1;
}
for (const [name, png] of [['frame', frame], ['rain', await pattern('rain', 102)],
  ['snow', await pattern('snow', 60)], ['leaves', await pattern('leaves', 13)]]) {
  const index = gltf.textures.length;
  gltf.images.push({ bufferView: view(png), mimeType: 'image/png' });
  gltf.textures.push({ source: index });
  gltf.materials.push({ name, doubleSided: true, alphaMode: 'BLEND', extensions: { KHR_materials_unlit: {} },
    pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0], metallicFactor: 0, roughnessFactor: 1,
      baseColorTexture: { index, extensions: { KHR_texture_transform: { offset: [0, 0] } } } } });
}
function mesh(prefix, positions, indices, colors, uvs, movingUvs = uvs) {
  const axes = [0, 1, 2].map(k => positions.filter((_, i) => i % 3 === k));
  const count = positions.length / 3;
  const attributes = {
    POSITION: accessor(new Float32Array(positions), 'VEC3', count, 5126, {
      min: axes.map(a => Math.min(...a)), max: axes.map(a => Math.max(...a)),
    }),
    TEXCOORD_0: accessor(new Float32Array(uvs), 'VEC2', count, 5126),
    COLOR_0: accessor(new Uint8Array(colors), 'VEC4', count, 5121, { normalized: true }),
  };
  const triangles = accessor(new Uint16Array(indices), 'SCALAR', indices.length, 5123);
  const animated = movingUvs === uvs ? attributes :
    { ...attributes, TEXCOORD_0: accessor(new Float32Array(movingUvs), 'VEC2', count, 5126) };
  gltf.materials.forEach(({ name }, material) => {
    const index = gltf.nodes.length;
    gltf.scenes[0].nodes.push(index);
    gltf.nodes.push({ name: prefix + name, mesh: index });
    gltf.meshes.push({ primitives: [{ attributes: material ? animated : attributes, indices: triangles, material }] });
  });
}
mesh('', positions, indices, colors, uvs, movingUvs);
// One local-space plane for all placed windows. Per-instance UV matrices
// select the glass profile in both the still and the animated textures.
mesh('glass ', [-.5,0,0, .5,0,0, -.5,0,1, .5,0,1], [0,2,3, 0,3,1],
  Array(16).fill(255), [0,0, 1,0, 0,1, 1,1]);
gltf.buffers.push({ byteLength: length });
const data = Buffer.from(JSON.stringify(gltf));
const json = Buffer.alloc(Math.ceil(data.length / 4) * 4, 32);
json.set(data);
const header = new Uint32Array([0x46546c67, 2, 28 + json.length + length, json.length, 0x4e4f534a]);
const binary = new Uint32Array([length, 0x004e4942]);
fs.writeFileSync('assets/3d/native/floor-weather.glb',
  Buffer.concat([Buffer.from(header.buffer), json, Buffer.from(binary.buffer), ...chunks]));
