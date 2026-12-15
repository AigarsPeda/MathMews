import type { CollisionBox, NativeRoomWorld, Vec3 } from '@/utils/native-room-geometry';
import { catJumpPoint, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { fridgeDoorGeometry, fridgeDoorSweepDistance } from '@/utils/native-fridge';

export type CatTraversalLink = { from: Vec3; to: Vec3; leg: CatMotionLeg };

/** Part of the horizontal chord within one body radius of a box. The
 * expanded rectangle has round corners: two strips plus four discs. */
function overlap(from: Vec3, dx: number, dz: number, radius: number, { min, max }: CollisionBox) {
  let first = Infinity, last = -Infinity;
  function include(a: number, b: number) {
    if (a <= b && b >= 0 && a <= 1) {
      first = Math.min(first, Math.max(0, a));
      last = Math.max(last, Math.min(1, b));
    }
  }
  function strip(x: number, z: number) {
    const x0 = min[0] - x - from[0], x1 = max[0] + x - from[0];
    const z0 = min[2] - z - from[2], z1 = max[2] + z - from[2];
    if ((!dx && (x0 > 0 || x1 < 0)) || (!dz && (z0 > 0 || z1 < 0))) return;
    include(Math.max(dx ? (dx > 0 ? x0 : x1) / dx : 0, dz ? (dz > 0 ? z0 : z1) / dz : 0),
      Math.min(dx ? (dx > 0 ? x1 : x0) / dx : 1, dz ? (dz > 0 ? z1 : z0) / dz : 1));
  }
  strip(radius, 0);
  strip(0, radius);
  const squared = dx * dx + dz * dz;
  if (first > 0 || last < 1) for (const x of [min[0], max[0]]) for (const z of [min[2], max[2]]) {
    const u = x - from[0], v = z - from[2];
    if (!squared) {
      if (u*u + v*v < radius*radius) return [0, 1];
      continue;
    }
    const discriminant = radius * radius * squared - (u * dz - v * dx) ** 2;
    if (discriminant <= 0) continue;
    const center = (u * dx + v * dz) / squared, half = Math.sqrt(discriminant) / squared;
    include(center - half, center + half);
  }
  if (last >= first) return [first, last];
}

// Inverse of the lift-first horizontal easing t²(3−2t) in catJumpPoint.
const flightTime = (distance: number) => .5 - Math.sin(Math.asin(1 - 2 * distance) / 3);

/** A walk, crawl and jump all sweep the same horizontal line. During
 * flight the centre has one apex. Over each collider's interval we need
 * only the two endpoints and that apex, even for paper-thin obstacles. */
function sweepClear(from: Vec3, to: Vec3, world: NativeRoomWorld, radius: number, body: number, arc: number) {
  const edge = 2.32 - radius;
  if (Math.max(Math.abs(from[0]), Math.abs(from[2]), Math.abs(to[0]), Math.abs(to[2])) > edge
    || Math.min(from[1], to[1]) < .06) return false;
  const dx = to[0] - from[0], dz = to[2] - from[2], rise = to[1] - from[1];
  const tolerance = .025 * world.catScale;
  const low = Math.min(from[1], to[1]) + tolerance;
  // Solve the vertical derivative in u = 2t - 1 for the peak of the arc.
  const peak = arc ? .5 + 1.5 * rise / (4 * arc + Math.hypot(4 * arc, 3 * rise)) : rise > 0 ? 1 : 0;
  const high = (arc ? catJumpPoint(from, to, peak, arc)[1] : Math.max(from[1], to[1])) + body;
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
          const point = catJumpPoint(from, to, i / samples, arc);
          if (point[1] + body > bottom && point[1] < top && fridgeDoorSweepDistance(point, object) < radius) return false;
        }
      }
    }
    if (!object.interactionBoxes?.length && (object.max[0] < left || object.min[0] > right
      || object.max[2] < near || object.min[2] > far || object.max[1] <= low || object.min[1] >= high)) continue;
    const parts = object.collisionBoxes?.length ? object.collisionBoxes : [object];
    for (const box of object.interactionBoxes ? parts.concat(object.interactionBoxes) : parts) {
      const { min, max } = box;
      if (max[1] <= low || min[1] >= high || max[0] <= left || min[0] >= right || max[2] <= near || min[2] >= far) continue;
      const interval = overlap(from, dx, dz, radius, box);
      if (!interval) continue;
      if (!arc && !rise) return false;
      const a = flightTime(interval[0]), b = flightTime(interval[1]);
      const start = catJumpPoint(from, to, a, arc)[1], end = catJumpPoint(from, to, b, arc)[1];
      const ceiling = a <= peak && peak <= b ? high : Math.max(start, end) + body;
      if (max[1] > Math.min(start, end) + tolerance && min[1] < ceiling) return false;
    }
  }
  return true;
}

export function catFlightClear(from: Vec3, to: Vec3, height: number, world: NativeRoomWorld) {
  return sweepClear(from, to, world, .32 * world.catScale, 1.35 * world.catScale, height);
}

export function catCrawlClear(from: Vec3, to: Vec3, world: NativeRoomWorld) {
  return sweepClear(from, to, world, .40 * world.catScale + .02, 1.42 * world.catScale, 0);
}

export function catTopWalkClear(from: Vec3, to: Vec3, world: NativeRoomWorld) {
  return sweepClear(from, to, world, .57 * world.catScale, 1.55 * world.catScale, 0);
}
