/** Reproject the editable GLB primitives onto the baked stills and floor plan.
 * A tint mask and a neutral shading pass let even the low-power 2D renderer use
 * ordinary cached images, without a GPU canvas or 12 renders per piece. */
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import sharp from 'sharp';
import { readModel } from './build-placement-bounds.mjs';

const cell = 112, columns = 18, resolution = cell * 2;
const catalog = JSON.parse(fs.readFileSync('assets/3d/native/catalog.json'));
const inventory = JSON.parse(fs.readFileSync('scripts/3d/inventory.json')).entries;
const planSpans = new Map([...fs.readFileSync('constants/floor-plan-models.ts', 'utf8')
  .matchAll(/"([^"]+)": .*?span: ([\d.]+)/g)].map(([,id,span]) => [id,Number(span)]));

// Orthographic cameras from render_assets.py and render-floor-plan.py.
function project(id, plan) {
  const { center, renderScale, max } = catalog[id];
  const [x,y,z] = plan ? [0, max[1] * .65, 0] : center;
  const scale = resolution / (plan ? planSpans.get(id) : renderScale);
  const flat = plan && /rug|carpet/i.test(id);
  const tilt = flat ? Math.PI/2 : plan ? Math.atan2(19,4) : Math.atan2(6.1, Math.sqrt(128));
  const sin = Math.sin(tilt), cos = Math.cos(tilt);
  return ([a,b,c]) => {
    const right = plan ? a : ((a-x) - (c-z)) / Math.SQRT2;
    const front = plan ? c : ((a-x) + (c-z)) / Math.SQRT2;
    return [resolution/2 + scale * right, resolution/2 + scale * (sin*front - cos*(b-y)), cos*front + sin*(b-y)];
  };
}

// Some thumbnails were reframed after export. Match the silhouette extents
// so their masks don't slide onto neighbouring trim, handles or cushions.
function fitCamera(camera, meshes, rgba) {
  const limits = () => ({l:Infinity, t:Infinity, r:-Infinity, b:-Infinity});
  const add = (box,x,y) => {
    box.l = Math.min(box.l,x); box.r = Math.max(box.r,x);
    box.t = Math.min(box.t,y); box.b = Math.max(box.b,y);
  };
  const src = limits(), dest = limits();
  for (const mesh of meshes) for (const point of mesh.points) add(src,...camera(point));
  for (let i=0;i<cell*cell;i++) if (rgba[i*4+3]>128)
    add(dest,(i%cell+.5)*resolution/cell,(Math.floor(i/cell)+.5)*resolution/cell);
  const sx = (dest.r-dest.l+resolution/cell)/(src.r-src.l);
  const sy = (dest.b-dest.t+resolution/cell)/(src.b-src.t);
  if (!Number.isFinite(sx+sy) || Math.abs(sx/sy - 1) > .08) return camera;
  return point => {
    const [x,y,z] = camera(point);
    return [(dest.l+dest.r)/2 + sx*(x-(src.l+src.r)/2), (dest.t+dest.b)/2 + sy*(y-(src.t+src.b)/2),z];
  };
}

function visibleMask(meshes, camera, selected) {
  const depth = new Float32Array(resolution ** 2).fill(-Infinity);
  const mask = new Uint8Array(depth.length);
  for (const { name, points, triangles, primitiveEnds } of meshes) {
    const vertices = new Map(points.map(p => [p, camera(p)]));
    let primitive = 0;
    for (let i=0; i<triangles.length; i++) {
      if (i === primitiveEnds[primitive]) primitive++;
      const paint = selected.has(name + ':' + primitive);
      const [[a,b,c],[d,e,f],[g,h,j]] = triangles[i].map(p => vertices.get(p));
      const det = (e-h)*(a-g) + (g-d)*(b-h);
      if (Math.abs(det) < 1e-8) continue;
      const right = Math.min(resolution-1, Math.floor(Math.max(a,d,g)));
      const bottom = Math.min(resolution-1, Math.floor(Math.max(b,e,h)));
      const left = Math.max(0, Math.floor(Math.min(a,d,g)));
      for (let y=Math.max(0, Math.floor(Math.min(b,e,h))); y<=bottom; y++) {
        for (let x=left; x<=right; x++) {
          const u = ((e-h)*(x+.5-g) + (g-d)*(y+.5-h)) / det;
          const v = ((h-b)*(x+.5-g) + (a-g)*(y+.5-h)) / det;
          if (u < 0 || v < 0 || u+v > 1) continue;
          const z = u*c + v*f + (1-u-v)*j, k = y*resolution+x;
          if (z > depth[k]) { depth[k] = z; mask[k] = paint ? 255 : 0; }
        }
      }
    }
  }
  return mask;
}

export async function buildFurnitureMasks(surfaces) {
  const index = {}, width = columns * cell;
  const ids = Object.keys(surfaces).sort();
  const height = Math.ceil((ids.length + ids.filter(id => planSpans.has(id)).length)/columns)*cell;
  const pigment = Buffer.alloc(width*height*2), lighting = Buffer.alloc(width*height*2);
  for (const id of ids) {
    const entry = inventory.find(item => item.id === id);
    const path = entry.animated ? 'atlases/' + id : entry.kind + '/' + (entry.thumbnailId ?? id);
    const meshes = readModel(id, { triangles:true, drawBatches:true });
    const selected = new Set(surfaces[id].flatMap(group => group.slots.map(slot =>
      typeof slot === 'string' ? slot + ':0' : slot.join(':'))));
    for (const plan of [false,true]) {
      if (plan && !planSpans.has(id)) continue;
      const frame = Object.keys(index).length;
      index[(plan ? 'plan:' : '') + id] = frame;
      const image = sharp('assets/3d/' + (plan ? 'plan/'+id+'.webp' : path+'.png'));
      if (entry.animated && !plan) {
        const {height:size} = await image.metadata();
        image.extract({ left:0, top:0, width:size, height:size });
      }
      const rgba = await image.resize(cell,cell).ensureAlpha().raw().toBuffer();
      const mask = await sharp(visibleMask(meshes,fitCamera(project(id,plan),meshes,rgba),selected),
        {raw:{width:resolution,height:resolution,channels:1}}).resize(cell,cell).greyscale().raw().toBuffer();
      const light = i => .3*rgba[4*i] + .6*rgba[4*i+1] + .1*rgba[4*i+2];
      const values = [];
      for (let i=0;i<mask.length;i++) if (mask[i]>127 && rgba[4*i+3]>127) values.push(light(i));
      values.sort((a,b) => a-b);
      const mid = Math.max(24, values[Math.floor(values.length*.68)] ?? 128);
      for (let i=0;i<mask.length;i++) {
        const x = frame%columns*cell + i%cell, y = Math.floor(frame/columns)*cell + Math.floor(i/cell);
        const k = 2*(y*width+x);
        const alpha = mask[i]*rgba[4*i+3]/255;
        const shade = Math.min(.38, light(i)/mid - 1);
        pigment[k] = 255;
        pigment[k+1] = Math.round(alpha);
        lighting[k] = shade > 0 ? 255 : 0;
        lighting[k+1] = Math.round(alpha*Math.abs(shade));
      }
    }
  }
  for (const [name, pixels] of Object.entries({ pigment, lighting })) {
    await sharp(pixels,{raw:{width,height,channels:2}}).png().toFile('assets/3d/furniture-'+name+'.png');
  }
  fs.writeFileSync('constants/furniture-masks.json', JSON.stringify({columns, rows:height/cell, index},null,2)+'\n');
}
