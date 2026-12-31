import { isKitchenChairDecorationId } from '@/constants/kitchen-activities';
import { catCrawlClear, type CatTraversalLink } from '@/utils/native-cat-clearance';
import { clearLine, isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, unprojectFloor, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { rotate } from '@/utils/native-room-physics';

// See docs/art/cat-underpass.md. Include the fur, ears and whiskers of the
// exported crawl. The generic navigation cylinder is smaller than this rig.
const halfWidth = .66, height = 1.60, tail = 1.65;
type Passage = CatTraversalLink & { center: Vec3; dx: number; dz: number; reach: number };

// Use the chair's own axes. Rotated world bounds can close the space between
// the legs. Only trust the local parts while they match the live colliders.
export function chairParts(o: NativeRoomObject) {
  if (!o.solid || o.movable || o.opened || o.supportId || o.interactionBoxes?.length
    || !(isKitchenChairDecorationId(o.modelId) || /^chair(Classic[A-D]|Shell)$/.test(o.modelId)
      || /^(kitchenDiningTable|officeKitchenTable|livingTable|livingSmallTable|deskWood[AB]|deskOffice|deskStudio|deskCitrus|officeDrawingTable|table(Tan|Blue|Pink|Purple))$/.test(o.modelId))) return;
  const parts = NATIVE_MODEL_CATALOG[o.modelId]?.collisionBoxes;
  if (!parts?.length || parts.length !== o.collisionBoxes?.length) return;
  for (const [i, part] of parts.entries()) {
    const box = o.collisionBoxes[i];
    const corners = [part.min[0], part.max[0]].flatMap(x => [part.min[2], part.max[2]].map(z =>
      rotate([x, 0, z], o.heading)));
    for (const axis of [0, 1, 2]) {
      const lo = axis === 1 ? part.min[1] : Math.min(...corners.map(p => p[axis]));
      const hi = axis === 1 ? part.max[1] : Math.max(...corners.map(p => p[axis]));
      if (Math.abs(o.position[axis] + lo * o.scale - box.min[axis]) > 1e-5
        || Math.abs(o.position[axis] + hi * o.scale - box.max[axis]) > 1e-5) return;
    }
  }
  return parts;
}

export function chairPassages(world: NativeRoomWorld) {
  const scale = world.catScale, passes: Passage[] = [];
  for (const chair of world.objects) {
    const parts = chairParts(chair);
    if (!parts) continue;
    const center = chair.position, size = chair.scale;
    const others = { ...world, objects: world.objects.filter(o => o !== chair) };
    const meta = NATIVE_MODEL_CATALOG[chair.modelId];
    // At a rug edge the cat can rise before the chair's feet do. Reserve
    // the full pile height even though the actor compresses it slightly.
    const floor = others.objects.reduce((y,o) => /rug|carpet/i.test(o.modelId)
      && [0,2].every(k=>o.min[k]<chair.max[k]+tail*scale && o.max[k]>chair.min[k]-tail*scale)
      ? Math.max(y,o.max[1]) : y, FLOOR_Y);
    for (const axis of [0, 2]) {
      const across = axis === 0 ? 2 : 0;
      // The centre line must go under a seat, with an uninterrupted gap
      // between every pair of supports and below the lowest rail.
      const strip = parts.filter(b => b.min[across] * size < halfWidth * scale && b.max[across] * size > -halfWidth * scale);
      if (!strip.some(b => b.min[axis] < 0 && b.max[axis] > 0)
        || strip.some(b => center[1] + b.min[1] * size < floor + height * scale)) continue;
      const [dx,,dz] = rotate(axis === 0 ? [1,0,0] : [0,0,1], chair.heading);
      const extent = Math.max(-meta.min[axis], meta.max[axis]) * size;
      // Give the blend and trailing tail space on both sides. A diagonal
      // approach also needs to clear the floor search's larger world box.
      const bounds = (k: number) => Math.max(center[k]-chair.min[k], chair.max[k]-center[k]);
      const reach = Math.max(extent + tail * scale, Math.abs(dx)*bounds(0) + Math.abs(dz)*bounds(2) + world.radius + .02);
      const at = (d: number): Vec3 => [center[0]+d*dx, FLOOR_Y, center[2]+d*dz];
      const a = at(-reach), b = at(reach);
      if (!isFree(a, world) || !isFree(b, world) || !clearLine(a,b,others) || !catCrawlClear(a,b,others)) continue;
      // Project neighbouring solids and interaction boxes onto the two
      // axes of the moving cat. Reserve room to stand at either end.
      const length = reach + tail * scale;
      if (Math.abs(center[0])+length*Math.abs(dx)+halfWidth*scale*Math.abs(dz)>2.32
        || Math.abs(center[2])+length*Math.abs(dz)+halfWidth*scale*Math.abs(dx)>2.32) continue;
      const blocked = others.objects.some(o => {
        const solids = o.solid || o.collidable ? o.collisionBoxes?.length ? o.collisionBoxes : [o] : [];
        return [...solids, ...o.interactionBoxes ?? []].some(({min, max}) => {
          if (min[1] >= floor + 2.1*scale || max[1] <= FLOOR_Y) return false;
          const x = (min[0]+max[0])/2-center[0], z = (min[2]+max[2])/2-center[2];
          const w = (max[0]-min[0])/2, d = (max[2]-min[2])/2;
          return Math.abs(x*dx+z*dz) < length+w*Math.abs(dx)+d*Math.abs(dz)
            && Math.abs(x*dz-z*dx) < halfWidth*scale+w*Math.abs(dz)+d*Math.abs(dx);
        });
      });
      if (blocked) continue;
      for (const sign of [-1,1]) {
        const [from,to] = sign > 0 ? [a,b] : [b,a];
        passes.push({ center, dx:dx*sign, dz:dz*sign, reach, from, to,
          leg: { kind:'walk', animation:'crawl', path:[from,to], duration:2*reach/(1.05*scale), supportId:chair.instanceId } });
      }
    }
  }
  return passes;
}

// Match a complete crossing in floor space before blocked samples snap to
// the nearest walkable cell. Require both sides, in order, on the same line.
// Taps on a seat and strokes turning back under it keep normal picking.
export function drawnPassages(points: {x:number;y:number}[], passes: Passage[], world: NativeRoomWorld) {
  const matches = new Map<number, { last:number; pass:Passage }>();
  if (!passes.length) return matches;
  const ink = points.map(p => unprojectFloor(p,FLOOR_Y,world.width));
  const tolerance = .56*world.catScale;
  for (const pass of passes) {
    const { center, dx, dz, reach } = pass;
    let first = -1, previous = -Infinity;
    for (const [i,p] of ink.entries()) {
      const x = p[0]-center[0], z = p[2]-center[2];
      const along = x*dx+z*dz;
      if (along<previous-.04) first=-1;
      // Allow the approach to angle in from either side. The tolerance
      // narrows toward the middle and never changes the actual path.
      if (Math.abs(x*dz-z*dx)>tolerance+.30*Math.min(reach,Math.abs(along))) first=-1;
      else if (along < -reach-1e-6) first=i+1;
      else if (first<0 && along <= -reach+tolerance) first=i;
      else if (first>=0 && (along>=reach || i===ink.length-1 && along>=reach-tolerance)) {
        const last = along>reach+1e-6 ? i-1 : i;
        if (first<last) matches.set(first,{last,pass});
        first=-1;
      }
      previous=along;
    }
  }
  return matches;
}
