import type { ApartmentFloor } from '@/constants/apartment-layout';
import type { NativeRoomWorld, Vec3 } from '@/utils/native-room-geometry';
import { catJumpPoint, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { fridgeDoorGeometry, fridgeDoorSweepDistance } from '@/utils/native-fridge';

export type CatTraversalLink = { from: Vec3; to: Vec3; leg: CatMotionLeg };

const { min, max, sqrt } = Math;

/** Part of the horizontal chord within one body radius of a box. The
 * expanded rectangle has round corners: two strips plus four discs. */
function overlap(from: Vec3, dx: number, dz: number, radius: number, { min: lo, max: hi }: {min:number[];max:number[]}) {
  let first = Infinity, last = -Infinity;
  function include(a: number, b: number) {
    if (a <= b && b >= 0 && a <= 1) {
      first = min(first, max(0, a));
      last = max(last, min(1, b));
    }
  }
  function strip(x: number, z: number) {
    const x0 = lo[0] - x - from[0], x1 = hi[0] + x - from[0];
    const z0 = lo[2] - z - from[2], z1 = hi[2] + z - from[2];
    if ((!dx && (x0 > 0 || x1 < 0)) || (!dz && (z0 > 0 || z1 < 0))) return;
    include(max(dx ? (dx > 0 ? x0 : x1) / dx : 0, dz ? (dz > 0 ? z0 : z1) / dz : 0),
      min(dx ? (dx > 0 ? x1 : x0) / dx : 1, dz ? (dz > 0 ? z1 : z0) / dz : 1));
  }
  strip(radius, 0);
  if (first === 0 && last === 1) return [0, 1];
  strip(0, radius);
  const squared = dx * dx + dz * dz;
  if (first > 0 || last < 1) for (let corner=0; corner<4; corner++) {
    const u = (corner<2 ? lo[0] : hi[0]) - from[0], v = (corner%2 ? hi[2] : lo[2]) - from[2];
    if (!squared) {
      if (u*u + v*v < radius*radius) return [0, 1];
      continue;
    }
    const discriminant = radius * radius * squared - (u * dz - v * dx) ** 2;
    if (discriminant <= 0) continue;
    const center = (u * dx + v * dz) / squared, half = sqrt(discriminant) / squared;
    include(center - half, center + half);
  }
  if (last >= first) return [first, last];
}

// Inverse of the lift-first horizontal easing t²(3−2t) in catJumpPoint.
const flightTime = (distance: number) => .5 - Math.sin(Math.asin(1 - 2 * distance) / 3);

/** A walk, crawl and jump all sweep the same horizontal line. During
 * flight the centre has one apex. Over each collider's interval we need
 * only the two endpoints and that apex, even for paper-thin obstacles. */
function sweepClear(from: Vec3, to: Vec3, world: NativeRoomWorld, radius: number, body: number, arc: number,
  ballistic = false, room?: ApartmentFloor) {
  if (Math.min(from[1], to[1]) < .06) return false;
  // The furniture frame is only five metres wide. For flights already
  // checked against the apartment walls, use the actual room footprint.
  if (room) {
    const x = room.left - room.x, z = room.top - room.z, margin = .18 + radius;
    if (Math.min(from[0], to[0]) < x + margin || Math.max(from[0], to[0]) > x + room.width - margin ||
        Math.min(from[2], to[2]) < z + margin || Math.max(from[2], to[2]) > z + room.depth - margin) return false;
  } else if (Math.max(Math.abs(from[0]), Math.abs(from[2]), Math.abs(to[0]), Math.abs(to[2])) > 2.32 - radius) return false;
  const dx = to[0] - from[0], dz = to[2] - from[2], rise = to[1] - from[1];
  const tolerance = .025 * world.catScale;
  const low = Math.min(from[1], to[1]) + tolerance;
  // Solve the vertical derivative in u = 2t - 1 for the peak of the arc.
  const peak = ballistic && arc ? Math.max(0, Math.min(1, .5 + rise / (8 * arc)))
    : arc ? .5 + 1.5 * rise / (4 * arc + Math.hypot(4 * arc, 3 * rise)) : rise > 0 ? 1 : 0;
  const high = (arc ? catJumpPoint(from, to, peak, arc, ballistic)[1] : Math.max(from[1], to[1])) + body;
  if (high > 2.65) return false;
  const left = Math.min(from[0], to[0]) - radius, right = Math.max(from[0], to[0]) + radius;
  const near = Math.min(from[2], to[2]) - radius, far = Math.max(from[2], to[2]) + radius;
  for (const object of world.objects) {
    if (!object.solid && !object.collidable && !object.interactionBoxes?.length) continue;
    if (object.instanceId === world.fridgeDoorClearance) {
      // The moving door has a curved swept volume, separate from the boxes.
      const door = fridgeDoorGeometry(object);
      const bottom = object.position[1] + door.bottom * object.scale - (arc ? 0 : .03 * world.catScale);
      const top = object.position[1] + door.top * object.scale;
      if (high > bottom && low < top) {
        const samples = Math.max(1, Math.ceil((Math.hypot(dx, dz, rise) + 2 * arc) / (.04 * world.catScale)));
        for (let i = 0; i <= samples; i++) {
          const point = catJumpPoint(from, to, i / samples, arc, ballistic);
          if (point[1] + body > bottom && point[1] < top && fridgeDoorSweepDistance(point, object) < radius) return false;
        }
      }
    }
    if (!object.interactionBoxes?.length && (object.max[0] < left || object.min[0] > right
      || object.max[2] < near || object.min[2] > far || object.max[1] <= low || object.min[1] >= high)) continue;
    // Keep the same indices as catLocalBoxes without concatenating
    // two lists for every candidate jump.
    const parts = object.collisionBoxes, count = parts?.length || 1;
    const extra = object.interactionBoxes;
    for (let i=0;i<count+(extra?.length ?? 0);i++) {
      const box = i < count ? parts?.[i] ?? object : extra![i-count];
      const { min, max } = box;
      if (max[1] <= low || min[1] >= high || max[0] <= left || min[0] >= right || max[2] <= near || min[2] >= far) continue;
      // The room-aligned bounds of a diagonal backrest can cover the
      // entire seat. Transform the chord into the actual box frame.
      const local=object.catLocalBoxes?.[i];
      let interval;
      if(local) {
        const c=Math.cos(object.heading)/object.scale,s=Math.sin(object.heading)/object.scale;
        const x=from[0]-object.position[0],z=from[2]-object.position[2];
        interval=overlap([x*c-z*s,0,x*s+z*c],dx*c-dz*s,dx*s+dz*c,radius/object.scale,local);
      } else interval=overlap(from, dx, dz, radius, box);
      if (!interval) continue;
      if (!arc && !rise) return false;
      const a = ballistic ? interval[0] : flightTime(interval[0]);
      const b = ballistic ? interval[1] : flightTime(interval[1]);
      const start = catJumpPoint(from, to, a, arc, ballistic)[1], end = catJumpPoint(from, to, b, arc, ballistic)[1];
      const ceiling = a <= peak && peak <= b ? high : Math.max(start, end) + body;
      if (max[1] > Math.min(start, end) + tolerance && min[1] < ceiling) return false;
    }
  }
  return true;
}

export function catFlightClear(from: Vec3, to: Vec3, height: number, world: NativeRoomWorld, ballistic = false, room?: ApartmentFloor) {
  return sweepClear(from, to, world, .32 * world.catScale, 1.35 * world.catScale, height, ballistic, room);
}

export function catCrawlClear(from: Vec3, to: Vec3, world: NativeRoomWorld) {
  return sweepClear(from, to, world, .40 * world.catScale + .02, 1.42 * world.catScale, 0);
}

export function catTopWalkClear(from: Vec3, to: Vec3, world: NativeRoomWorld) {
  return sweepClear(from, to, world, .57 * world.catScale, 1.55 * world.catScale, 0);
}
