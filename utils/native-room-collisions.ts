import { isPlayablePlant } from "@/constants/plant-play";
import { lampFoot, lampFootRadius } from '@/utils/native-soft-contact';
import { isCatFeederDecorationId, isFoodBowlDecorationId } from "@/constants/cat-supplies-decorations";
import { isKitchenChairDecorationId } from '@/constants/kitchen-activities';
import { fridgeDoorSweepDistance } from '@/utils/native-fridge';
import {
  type Vec3, type CollisionBox, NATIVE_MODEL_CATALOG, FLOOR_Y, type NativeRoomObject,
  type NativeRoomWorld,
} from '@/utils/native-room-geometry';

// The four finishes share a round rim. Only capture its radius in the worklet.
const bowlRadius = NATIVE_MODEL_CATALOG.bowlBlue.max[0];
export function foodBowlRadius(object: NativeRoomObject) {
  'worklet';
  return bowlRadius * object.scale;
}

// Floor samples and swept paths must allow the same reach over low bases.
function catObstacleMargin(modelId: string, world: NativeRoomWorld) {
  'worklet';
  const { radius, catScale } = world;
  if (isCatFeederDecorationId(modelId)) return Math.min(radius, .3 * catScale) + .015;
  if (/^catTree|^toy-scratchPost/.test(modelId)) return Math.min(radius, .4 * catScale) + .015;
  if (isPlayablePlant(modelId)) return Math.min(radius, .65 * catScale) + .015;
  return radius + .015;
}

function detailedDiningShape(object: NativeRoomObject, world: NativeRoomWorld) {
  'worklet';
  return world.kitchenNavigation && (isKitchenChairDecorationId(object.modelId) || object.modelId === 'kitchenDiningTable');
}

function floorObstacles(object: NativeRoomObject, dining = false): CollisionBox[] {
  'worklet';
  // The arc lamp's first box encloses its base, tested separately as a disc.
  if (object.modelId === 'lampFloorArc') return object.collisionBoxes?.slice(1) ?? [];
  if (object.collisionBoxes?.length && (dining || isPlayablePlant(object.modelId))) {
    return object.collisionBoxes;
  }
  return [object];
}

// The apartment has its own outline; only local room activities use the
// square placement boundary below.
export function clearOfFurniture(point: Vec3, world: NativeRoomWorld, ignoreId?: string) {
  'worklet';
  const r = world.radius;
  for (const o of world.objects)
    if (o.instanceId !== ignoreId) {
      for (const box of o.interactionBoxes ?? []) {
        if (box.min[1] > FLOOR_Y + .8 * world.catScale) continue;
        if (Math.hypot(point[0]-Math.max(box.min[0],Math.min(box.max[0],point[0])),
          point[2]-Math.max(box.min[2],Math.min(box.max[2],point[2]))) < r+.015) return false;
      }
      if (!o.solid) continue;
      if (o.instanceId === world.fridgeDoorClearance && fridgeDoorSweepDistance(point, o) < r + .015) return false;
      if (point[0] < o.min[0] - r - .015 || point[0] > o.max[0] + r + .015
        || point[2] < o.min[2] - r - .015 || point[2] > o.max[2] + r + .015) continue;
      // A round basket has no square corners or projecting handle at paw height.
      if (o.modelId === 'bathroomLaundryHamper') {
        const size = Math.min(o.max[0] - o.min[0], o.max[2] - o.min[2]);
        if (Math.hypot(point[0] - (o.min[0] + o.max[0]) / 2, point[2] - (o.min[2] + o.max[2]) / 2) < r + size / 2)
          return false;
        continue;
      }
      const dining = detailedDiningShape(o, world);
      const margin = catObstacleMargin(o.modelId, world);
      if (isFoodBowlDecorationId(o.modelId)) {
        if (Math.hypot(point[0] - o.position[0], point[2] - o.position[2]) < foodBowlRadius(o) + margin) return false;
        continue;
      }
      // The base is a disc. Keep checking the other parts at cat height.
      if (o.modelId === 'lampFloorArc') {
        const foot = lampFoot(o);
        if (Math.hypot(point[0] - foot[0], point[2] - foot[2]) < lampFootRadius(o) + margin) return false;
      }
      const boxes = floorObstacles(o, dining);
      for (const box of boxes) {
        if (box.min[1] > FLOOR_Y + .8 * world.catScale) continue;
        const x = Math.max(box.min[0], Math.min(box.max[0], point[0]));
        const z = Math.max(box.min[2], Math.min(box.max[2], point[2]));
        const dx = point[0] - x, dz = point[2] - z;
        // A silhouette is inside its bounding box. Most floor samples are far
        // away, so only nearby ones need the detailed chair/table polygon test.
        if (dx * dx + dz * dz >= margin * margin) continue;
        if (!dining || nativeObstacleDistance(point, o, boxes.indexOf(box)) < margin) return false;
      }
    }
  return true;
}

export function inRoomFloor(point: Vec3, world: NativeRoomWorld) {
  'worklet';
  const limit = 2.32 - Math.min(world.radius, .5 * world.catScale);
  return Math.abs(point[0]) <= limit && Math.abs(point[2]) <= limit;
}

export function isFree(point: Vec3, world: NativeRoomWorld, ignoreId?: string): boolean {
  'worklet';
  // The head/tail clearance used around furniture is larger than the paw
  // footprint. Using it at floor edges makes corner bowls unreachable.
  const toy = world.toyClearance;
  if (toy && Math.hypot(point[0] - toy.center[0], point[2] - toy.center[2]) < toy.radius) return false;
  return inRoomFloor(point, world) && clearOfFurniture(point, world, ignoreId);
}

export function clearLine(a: Vec3, b: Vec3, world: NativeRoomWorld): boolean {
  if (!isFree(a,world)) return false;
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / .04);
  for (let i = 1; i <= n; i++)
    if (!isFree([a[0] + (b[0] - a[0]) * i / n, FLOOR_Y, a[2] + (b[2] - a[2]) * i / n], world))
      return false;
  // Sampling alone can miss a grazing collision between two very close curve
  // vertices. Sweep the circular footprint exactly against ordinary boxes.
  const dx=b[0]-a[0], dz=b[2]-a[2], squared=dx*dx+dz*dz;
  const hits = (box: CollisionBox, radius: number) => {
    if (box.min[1]>FLOOR_Y+.8*world.catScale) return false;
    if (Math.max(a[0],b[0])<box.min[0]-radius || Math.min(a[0],b[0])>box.max[0]+radius
      || Math.max(a[2],b[2])<box.min[2]-radius || Math.min(a[2],b[2])>box.max[2]+radius) return false;
    let entry=0,exit=1;
    for (const axis of [0,2]) {
      const delta=b[axis]-a[axis];
      if (Math.abs(delta)<1e-9) { if(a[axis]<box.min[axis]||a[axis]>box.max[axis]) {entry=2;break;} }
      else {
        const first=(box.min[axis]-a[axis])/delta,last=(box.max[axis]-a[axis])/delta;
        entry=Math.max(entry,Math.min(first,last));exit=Math.min(exit,Math.max(first,last));
      }
    }
    if (entry<=exit) return true;
    for (const x of [box.min[0],box.max[0]]) for (const z of [box.min[2],box.max[2]]) {
      const t=squared>0?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/squared)):0;
      if ((a[0]+dx*t-x)**2+(a[2]+dz*t-z)**2<radius*radius) return true;
    }
    return false;
  };
  for (const object of world.objects) {
    if ((object.interactionBoxes??[]).some(box=>hits(box,world.radius+.015))) return false;
    // Dining silhouettes already use their detailed polygons in the floor samples.
    if (!object.solid || detailedDiningShape(object, world)) continue;
    const radius = catObstacleMargin(object.modelId, world);
    const bowl = isFoodBowlDecorationId(object.modelId);
    if (bowl || object.modelId === 'lampFloorArc') {
      const center = bowl ? object.position : lampFoot(object);
      const disc = bowl ? foodBowlRadius(object) : lampFootRadius(object);
      const t = squared ? Math.max(0, Math.min(1, ((center[0]-a[0])*dx + (center[2]-a[2])*dz) / squared)) : 0;
      if (Math.hypot(a[0]+t*dx-center[0], a[2]+t*dz-center[2]) < disc + radius) return false;
      if (bowl) continue;
    }
    const boxes = floorObstacles(object);
    if (boxes.some(box => hits(box, radius))) return false;
  }
  return true;
}
/** Test authored local boxes/polygons so a rotated furnishing or round tabletop
 * does not fill the empty corners of its world-aligned bounding box. */
export function nativeObstacleDistance(point: Vec3, object: NativeRoomObject, index: number): number {
  const meta = NATIVE_MODEL_CATALOG[object.modelId], box = meta.collisionBoxes?.[index] ?? meta;
  const dx = (point[0] - object.position[0]) / object.scale, dz = (point[2] - object.position[2]) / object.scale;
  const c = Math.cos(object.heading), s = Math.sin(object.heading);
  const x = c * dx - s * dz, z = s * dx + c * dz;
  if (!('footprint' in box) || !box.footprint?.length)
    return Math.hypot(x - Math.max(box.min[0], Math.min(box.max[0], x)), z - Math.max(box.min[2], Math.min(box.max[2], z))) * object.scale;
  let distance = Infinity, positive = false, negative = false;
  for (let i = 0; i < box.footprint.length; i++) {
    const a = box.footprint[i], b = box.footprint[(i + 1) % box.footprint.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], cross = dx * (z - a[1]) - dz * (x - a[0]);
    positive ||= cross > 1e-8; negative ||= cross < -1e-8;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const gapX = x - a[0] - t * dx, gapZ = z - a[1] - t * dz;
    distance = Math.min(distance, gapX * gapX + gapZ * gapZ);
  }
  return positive && negative ? Math.sqrt(distance) * object.scale : 0;
}
