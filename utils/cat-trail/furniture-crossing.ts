import { PLAN_ROOMS } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { FLOOR_Y, projectWorld, unprojectFloor, type NativeRoomWorld } from '@/utils/native-room-geometry';
import type { Ink } from '@/utils/cat-trail/drawn-trail';
import { chairParts } from '@/utils/cat-trail/underpass';

export type CrossingPad = Ink & { id: string; room?: HomeRoomId };
type Worlds = Partial<Record<HomeRoomId, NativeRoomWorld>>;

// A straight swipe can cross the centre of a bookcase well below its
// landing arrow. Hit-test the body in the same projection as the ink.
// Accept an intentional lift in the centre or an entry and exit on
// opposite sides, even if the pointer delivered just the two endpoints.
export function furnitureCrossings(line: Ink[], first: number, pads: CrossingPad[], rooms: Worlds,
  origin: HomeRoomId, width: number, show: (p: Ink) => Ink, overview: boolean, scale: number, ink: Ink[], overhead: boolean) {
  const hits: { index: number; pad: CrossingPad }[] = [];
  const base = PLAN_ROOMS.find(r => r.id === origin)!;
  const end = line.at(-1)!;
  let span = 0;
  for (let i = first+1; i < line.length; i++) {
    span += Math.hypot(line[i].x-line[i-1].x, line[i].y-line[i-1].y);
  }
  // A broad return through a door can pass over furniture in projection.
  // Preserve the loop and let explicit landing arrows choose the jumps.
  const chord = Math.hypot(end.x-line[first].x, end.y-line[first].y);
  const loop = span > (overview ? .34 : .75)*width && span > 1.35*chord;
  if (loop && (first || span > .65*width)) {
    // On the return stroke the floor can line up with one arrow by
    // accident. A run through successive arrows, with a precise hit on
    // at least one, is a chain of jumps even when it ends on the floor.
    if (!overview) {
      const visits = [];
      // Reuse the same arc distances for every candidate on a long stroke.
      const distances = [0];
      for (let i=first+1; i<line.length; i++) {
        distances.push(distances[i-first-1]+Math.hypot(line[i].x-line[i-1].x,line[i].y-line[i-1].y));
      }
      for (const pad of pads) {
        const center = show(pad);
        let best = (8/scale)**2, index = -1, at = 0;
        for (let i=first+1; i<line.length; i++) {
          const a=line[i-1], dx=line[i].x-a.x, dy=line[i].y-a.y;
          const x=center.x-a.x, y=center.y-a.y;
          const length2 = dx*dx+dy*dy;
          if (!length2) continue;
          const t=Math.max(0, Math.min(1, (x*dx+y*dy)/length2));
          const miss=(x-t*dx)**2+(y-t*dy)**2;
          if (miss<best) {
            best=miss;
            index=i-1+t;
            const start=distances[i-first-1];
            at=start+t*(distances[i-first]-start);
          }
        }
        if (index<=first || index>=line.length-1) continue;
        visits.push({ index, pad, center, at, precise: best<(3/scale)**2 });
      }
      visits.sort((a,b)=>a.index-b.index);
      // The outward and return legs of a doorway loop can each pass
      // over a different arrow. Only join neighbours on a direct stroke.
      for (let i=1;i<visits.length;i++) {
        const a=visits[i-1], b=visits[i];
        if (!a.precise && !b.precise) continue;
        const gap=Math.hypot(a.center.x-b.center.x,a.center.y-b.center.y);
        if (b.at-a.at > 1.25*gap + 6/scale) continue;
        if (hits.at(-1)!==a) hits.push(a);
        hits.push(b);
      }
    }
    return { hits, release: undefined };
  }
  const floor = ink.map(p => unprojectFloor(p, FLOOR_Y, width));
  let release: CrossingPad | undefined, nearest = .32;
  for (const pad of pads) {
    const room = pad.room ?? origin;
    const id = room === origin ? pad.id : pad.id.slice(room.length + 1);
    const object = rooms[room]?.objects.find(o => o.instanceId === id);
    // Keep floor passages under wall shelves and chairs available.
    if (!object || object.wallAxis !== undefined || !pad.surfaceY) continue;
    const offset = PLAN_ROOMS.find(r => r.id === room)!;
    const point = (x: number, y: number, z: number) => show({
      ...projectWorld([x + offset.x - base.x, y, z + offset.z - base.z], width), surfaceY: y,
    });
    const { min, max } = object;
    const open = !!chairParts(object);
    const bottom = open ? pad.surfaceY - .1 : FLOOR_Y;
    const middle = (pad.surfaceY + bottom) / 2;
    const center = point((min[0]+max[0])/2, middle, (min[2]+max[2])/2);
    const rx = (point(max[0],middle,min[2]).x - point(min[0],middle,max[2]).x) / 2;
    const ry = (point(max[0],bottom,max[2]).y - point(min[0],pad.surfaceY,min[2]).y) / 2;
    if (!(rx > 0 && ry > 0)) continue;
    // A trace over the visible top of a tall object can look like a
    // reversal in the overview. Require a peak over that same object
    // and floor endpoints on opposite sides before treating it as a jump.
    if (!overhead && !open && !first && room === origin && chord < .5*width) {
      const a = floor[first], b = floor[floor.length-1];
      if ([0,2].some(k => Math.min(a[k],b[k]) < min[k] && Math.max(a[k],b[k]) > max[k])) {
        const top = point((min[0]+max[0])/2, pad.surfaceY, (min[2]+max[2])/2);
        let peak = 0;
        for (let i=1; i<line.length; i++) if (line[i].y < line[peak].y) peak = i;
        const p = line[peak];
        if (p.y < Math.min(line[0].y,end.y) && Math.hypot(p.x-top.x,p.y-top.y)*scale < 3) {
          hits.push({ index: peak, pad });
          continue;
        }
      }
    }
    if (loop) continue;
    const miss = Math.hypot((end.x-center.x)/rx, (end.y-center.y)/ry);
    // At overview scale a distant tabletop can project onto the clear
    // floor of a doorway. Keep the same precision as a remote arrow there.
    const remoteLift = open ? Math.hypot(end.x-center.x, end.y-center.y)*scale <= .5 : miss < .12;
    if (miss < nearest && (!overview || room === origin || remoteLift) &&
      Math.hypot((line[first].x-center.x)/rx, (line[first].y-center.y)/ry) > .75) {
      release = pad;
      nearest = miss;
      continue;
    }
    // Measure the reach in display points, even when zoomed out. Require
    // a more precise crossing on long strokes or in a neighbouring room.
    const distant = overview && (room !== origin || span*scale > 42);
    if (distant && Math.hypot(end.x-center.x, end.y-center.y)*scale > 68) continue;
    const tall = ry > rx * 1.15 && !open;
    let index = through(line, first, center, rx, ry, distant ? .16 : .5, distant);
    // From behind a tall object the feet can already be inside its
    // silhouette. A complete crossing of the footprint is still a jump.
    // Leave open furniture available for crawling underneath.
    if (index === undefined && (!open || overhead)) {
      const shift = [offset.x-base.x, 0, offset.z-base.z];
      const a = floor[first], b = floor[floor.length - 1];
      for (const axis of [0, 2]) {
        const lo = min[axis]+shift[axis], hi = max[axis]+shift[axis];
        if (Math.min(a[axis],b[axis]) >= lo || Math.max(a[axis],b[axis]) <= hi) continue;
        if (overhead) index = through(line, first, center, rx, ry, .16, false, 0);
        if (!open && index === undefined) {
          const side = 2-axis;
          const mid = (min[side]+max[side])/2+shift[side];
          // A stroke starting on the cat's body can be a few pixels
          // above the floor even when the island fills the whole swipe.
          const localStart = first === 0 && room === origin;
          const band = (max[side]-min[side]) * (localStart ? .25 : distant ? .08 : .15);
          index = acrossFloor(floor, first, axis, (lo+hi)/2, mid, band);
        }
        if (index !== undefined) break;
      }
    }
    if (index !== undefined) hits.push({ index, pad });
    else if (tall && !distant) {
      // A horizontal stroke across the narrow top can miss the middle
      // of the cabinet. A diagonal under its arrow may be the back aisle.
      const top = show(pad);
      const edge = through(line, first, top, rx * .72, rx * .55, .52);
      if (edge === undefined) continue;
      const a = line[first], b = line.at(-1)!;
      if (Math.abs(b.y - a.y) < .3 * Math.abs(b.x - a.x)) hits.push({ index: edge, pad });
    }
  }
  return { hits: hits.sort((a,b) => a.index-b.index), release };
}

// In ellipse coordinates, find the nearest point of each chord. Require
// a full passage through the interior, not a U-turn or a rim graze.
function through(line: Ink[], first: number, center: Ink, rx: number, ry: number, radius: number, distant = false, rim = .85) {
  let x = (line[first].x - center.x) / rx, y = (line[first].y - center.y) / ry;
  let entryX = 0, entryY = 0, best = 0, index = -1;
  for (let i = first + 1; i < line.length; i++) {
    const u = (line[i].x - center.x) / rx, v = (line[i].y - center.y) / ry;
    if (rim ? x*x + y*y >= rim ** 2 : i === first + 1) {
      entryX = x;
      entryY = y;
      best = radius * radius;
      index = -1;
    }
    const dx = u - x, dy = v - y;
    const t = Math.max(0, Math.min(1, -(x*dx + y*dy) / (dx*dx + dy*dy || 1)));
    const miss = (x + t*dx)**2 + (y + t*dy)**2;
    if (miss < best) { best = miss; index = i - 1 + t; }
    // A precise stroke may end just beyond the centre of a wide sofa.
    // Only the final sample can stand in for the opposite rim.
    const exit = distant && i === line.length - 1 && best < .12 ** 2 ? .45 : rim;
    if (index >= 0 && index < line.length - 1 && (rim || i === line.length - 1) && u*u + v*v >= exit ** 2 && entryX*u + entryY*v < 0) return index;
    x = u;
    y = v;
  }
}

// Intersect the actual stroke with the middle of a solid item. Using
// only its endpoints would also catch a line drawn around the item.
function acrossFloor(floor: number[][], first: number, axis: number, center: number, side: number, band: number) {
  for (let i = first + 1; i < floor.length; i++) {
    const a = floor[i-1], b = floor[i], span = b[axis]-a[axis];
    if (!span) continue;
    const t = (center-a[axis])/span;
    if (t < 0 || t > 1) continue;
    const v = a[2-axis] + t*(b[2-axis]-a[2-axis]);
    if (Math.abs(v-side) <= band) return i-1+t;
  }
}
