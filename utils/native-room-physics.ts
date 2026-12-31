import { acceptsSurfaceItem, surfaceContains, type ItemSurface } from '@/utils/room-support-surface';
import type { RoomItemOffset } from '@/types/game';
import {
  type Vec3, type CollisionBox, NATIVE_MODEL_CATALOG, FLOOR_Y, ROOM_SPAN, diagonal, topElevation, topVertical,
  type NativeRoomObject, type NativeRoomWorld, projectWorld, unprojectFloor,
} from '@/utils/native-room-geometry';

/** Editor bounds also exist for traversable rugs. Only solid parts belong in Bullet. */
export function staticCollisionBoxes(object: NativeRoomObject) {
  return !object.movable && object.collidable !== false ? object.collisionBoxes ?? [] : [];
}

/** Bullet-to-Filament transforms retain mesh scale; remove it before rotation extraction. */
export function nativeBodyRotation(matrix: readonly number[]): {
  angle: number;
  axis: Vec3;
} {
  'worklet';
  const sx = Math.hypot(matrix[0], matrix[1], matrix[2]) || 1;
  const sy = Math.hypot(matrix[4], matrix[5], matrix[6]) || 1;
  const sz = Math.hypot(matrix[8], matrix[9], matrix[10]) || 1;
  const m00 = matrix[0] / sx, m11 = matrix[5] / sy, m22 = matrix[10] / sz;
  const m01 = matrix[4] / sy, m02 = matrix[8] / sz, m10 = matrix[1] / sx, m12 = matrix[9] / sz, m20 = matrix[2] / sx, m21 = matrix[6] / sy;
  let x = 0, y = 0, z = 0, w = 1;
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    w = s / 4;
    x = (m21 - m12) / s;
    y = (m02 - m20) / s;
    z = (m10 - m01) / s;
  }
  else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s;
    x = s / 4;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  }
  else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = s / 4;
    z = (m12 + m21) / s;
  }
  else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = s / 4;
  }
  const length = Math.hypot(x, y, z);
  return length < 1e-8 ? { angle: 0, axis: [0, 1, 0] } : { angle: 2 * Math.atan2(length, w), axis: [x / length, y / length, z / length] };
}
/** Physics reports body centers. Keep navigation bounds current without resetting rendered bodies. */
export function updateNativeObjectPosition(world: NativeRoomWorld, id: string, center: Vec3): NativeRoomWorld {
  const object = world.objects.find(o => o.instanceId === id);
  if (!object) return world;
  const shift = center.map((v, i) => v - (object.min[i] + object.max[i]) / 2);
  if (Math.hypot(...shift) < .02) return world;
  const move = (point: Vec3) => point.map((v, i) => v + shift[i]) as Vec3;
  const moved = { ...object, position: move(object.position), min: move(object.min), max: move(object.max),
    seat: object.seat && move(object.seat), drawer: object.drawer && move(object.drawer), cupboard: object.cupboard && move(object.cupboard), interactionBoxes: object.interactionBoxes?.map(box => ({ min: move(box.min), max: move(box.max) })), approach: object.approach && move(object.approach),
    leaves: object.leaves?.map(move),
    bed: object.bed && { surface: move(object.bed.surface), covered: move(object.bed.covered) },
    bathroom: object.bathroom && { ...object.bathroom, contact: move(object.bathroom.contact) },
    collisionBoxes: object.collisionBoxes?.map(box => ({ min: move(box.min), max: move(box.max) })) };
  return { ...world, objects: world.objects.map(o => o === object ? moved : o) };
}

/** Save a resting floor toy's physics position using the editor's placement anchor. */
export function nativeObjectPlacementOffset(world: NativeRoomWorld, object: NativeRoomObject, center: Vec3): RoomItemOffset {
  const meta = NATIVE_MODEL_CATALOG[object.modelId];
  const delta = rotate(meta.center.map((v, i) => v - (meta.min[i] + meta.max[i]) / 2), object.heading);
  const point = projectWorld([center[0] + delta[0] * object.scale,
    FLOOR_Y + meta.center[1] * object.scale, center[2] + delta[2] * object.scale], world.width);
  const size = object.scale * world.width * meta.renderScale / ROOM_SPAN;
  return { x: point.x / Math.max(1, (world.width - size) / 2), y: point.y / Math.max(1, (world.height - size) / 2) };
}

/** A layout edit replaces moved objects, while unrelated edits retain physics positions. */
export function mergeNativeRoomWorld(layout: NativeRoomWorld, previous: NativeRoomWorld, live: NativeRoomWorld): NativeRoomWorld {
  const saved = new Map(previous.objects.map(o => [o.instanceId, o]));
  const positions = new Map(live.objects.map(o => [o.instanceId, o]));
  return { ...layout, objects: layout.objects.map(object => {
    const old = saved.get(object.instanceId), current = positions.get(object.instanceId);
    if (!old || !current || old.modelId !== object.modelId || old.scale !== object.scale || old.heading !== object.heading
      || old.position.some((v, i) => v !== object.position[i])) return object;
    return { ...object, position: current.position, min: current.min, max: current.max,
      seat: current.seat, approach: current.approach, leaves: current.leaves, collisionBoxes: current.collisionBoxes };
  }) };
}
/** Project a finger stroke onto the floor, then scale its momentum independently
 * of camera zoom. Keep the impulse small enough for a child to play across a room. */
export function ballSwipeImpulse(dx: number, dy: number, speed: number): Vec3 | undefined {
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance < 9 || !Number.isFinite(speed)) return;
  const [x, , z] = unprojectFloor({x: dx, y: dy}, .9, ROOM_SPAN);
  const magnitude = .27 + .32 * Math.min(1, distance / 105) + .21 * Math.min(1, speed / 850);
  const gain = magnitude / Math.hypot(x, z);
  return [x * gain, .018, z * gain];
}

export function rotate(point: number[], heading: number): Vec3 {
  return [Math.cos(heading) * point[0] + Math.sin(heading) * point[2], point[1], -Math.sin(heading) * point[0] + Math.cos(heading) * point[2]];
}

/** A wall lamp's backplate must fit on the wall; its head may overhang the edge. */
export function nativeWallPlacementBounds(object: NativeRoomObject): CollisionBox {
  const mount = NATIVE_MODEL_CATALOG[object.modelId].wallMountBounds;
  if (!mount) return { min: object.min, max: object.max };
  const corners = [mount.min[0], mount.max[0]].flatMap(x =>
    [mount.min[1], mount.max[1]].flatMap(y => [mount.min[2], mount.max[2]].map(z =>
      rotate([x,y,z],object.heading).map((v,i) => v*object.scale+object.position[i]))));
  return { min: [0,1,2].map(i => Math.min(...corners.map(p => p[i]))) as Vec3,
    max: [0,1,2].map(i => Math.max(...corners.map(p => p[i]))) as Vec3 };
}

export function isLooseRoomToy(modelId: string): boolean {
  return /Ball$|toy-mouse|^yarn/i.test(modelId);
}

export function roomToyRadius(object: NativeRoomObject): number {
  // A turned bounding box grows around a sphere. Its vertical diameter stays exact.
  const diameter = /Ball$/.test(object.modelId) ? object.max[1] - object.min[1]
    : Math.max(object.max[0] - object.min[0], object.max[2] - object.min[2]);
  return Math.max(.01, diameter / 2);
}

export function isSurfacePlaceable(modelId: string): boolean {
  return !!NATIVE_MODEL_CATALOG[modelId]?.baseHull;
}

/** Support floor furniture on rugs using its feet/runners, rather than its overhang. */
export function placeObjectOnRugs(object: NativeRoomObject, objects: NativeRoomObject[], topDown = false): NativeRoomObject {
  if (object.wallAxis !== undefined || object.movable || /carpet|rug/i.test(object.modelId) || object.supportId) return object;
  const rugs = objects.filter(other => /carpet|rug/i.test(other.modelId));
  if (!rugs.length && !object.rugLift) return object;
  const meta = NATIVE_MODEL_CATALOG[object.modelId];
  const previousLift = object.rugLift ?? 0;
  if (Math.abs(object.position[1] - previousLift - FLOOR_Y) > .00001) return object;
  const footprint = (owner: NativeRoomObject, hull: number[][], lift = 0) => hull.map(([x,z]) => {
    const p = rotate([x,0,z], owner.heading);
    return [p[0] * owner.scale + owner.position[0] - lift * 8 / 6.1,
      p[2] * owner.scale + owner.position[2] - lift * 8 / 6.1];
  });
  const rectangle = (box: { min: number[]; max: number[] }) =>
    [[box.min[0],box.min[2]], [box.max[0],box.min[2]], [box.max[0],box.max[2]], [box.min[0],box.max[2]]];
  const bases = (meta.collisionBoxes ?? [meta]).filter(box => box.min[1] <= meta.min[1] + .02)
    .map(box => footprint(object, rectangle(box), previousLift));
  const overlaps = (a: number[][], b: number[][]) => ![a,b].some(polygon => polygon.some((p,i) => {
    const next = polygon[(i + 1) % polygon.length], x = next[1] - p[1], z = p[0] - next[0];
    const first = a.map(point => point[0] * x + point[1] * z);
    const second = b.map(point => point[0] * x + point[1] * z);
    return Math.max(...first) <= Math.min(...second) || Math.max(...second) <= Math.min(...first);
  }));
  let lift = 0;
  for (const rug of rugs) {
    const rugMeta = NATIVE_MODEL_CATALOG[rug.modelId];
    const hull = footprint(rug, rugMeta.placementHull ?? rectangle(rugMeta));
    if (bases.some(base => overlaps(base, hull))) lift = Math.max(lift, rug.max[1] + .002 - (FLOOR_Y + meta.min[1] * object.scale));
  }
  if (lift === previousLift) return object;
  // Test feet in the saved floor coordinates above, then lift along the
  // active camera ray so crossing a rug never shifts the grab point.
  const shift = (lift - previousLift) * (topDown ? diagonal * topVertical / topElevation : 8 / 6.1);
  const delta: Vec3 = [shift, lift - previousLift, shift];
  const move = (point: Vec3) => point.map((v,i) => v + delta[i]) as Vec3;
  return { ...object, rugLift: lift || undefined, position: move(object.position), min: move(object.min), max: move(object.max),
    seat: object.seat && move(object.seat), cupboard: object.cupboard && move(object.cupboard), drawer: object.drawer && move(object.drawer),
    bed: object.bed && { surface: move(object.bed.surface), covered: move(object.bed.covered) },
    bathroom: object.bathroom && { ...object.bathroom, contact: move(object.bathroom.contact) },
    leaves: object.leaves?.map(move), approach: object.approach && [object.approach[0] + delta[0], object.approach[1], object.approach[2] + delta[2]],
    collisionBoxes: object.collisionBoxes?.map(box => ({ min: move(box.min), max: move(box.max) })),
    interactionBoxes: object.interactionBoxes?.map(box => ({ min: move(box.min), max: move(box.max) })) };
}

function baseFitsSurface(object: NativeRoomObject, position: Vec3, owner: NativeRoomObject, top: ItemSurface) {
  const meta = NATIVE_MODEL_CATALOG[object.modelId];
  return acceptsSurfaceItem(top, meta.surfaceUse) && !!meta.baseHull?.every(([x, z]) => {
    const corner = rotate([x, 0, z], object.heading).map((v, i) => v * object.scale + position[i] - owner.position[i]);
    const local = rotate(corner, -owner.heading);
    return surfaceContains(top, local[0] / owner.scale, local[2] / owner.scale);
  });
}

/** Check the actual saved contact, even with another shelf above it. */
export function hasRoomItemSupport(object: NativeRoomObject, objects: NativeRoomObject[]) {
  if (!object.supportId) return true;
  const owner = objects.find(entry => entry.instanceId === object.supportId);
  return !!owner && !!NATIVE_MODEL_CATALOG[owner.modelId].supportSurfaces?.some(top =>
    Math.abs(object.min[1] - owner.position[1] - top.max[1] * owner.scale - .002) < .005
    && baseFitsSurface(object, object.position, owner, top));
}

/** Rest a small object on an authored surface. Saved anchors use the exact
 * elevated pose; dragging may also target the surface and snap the base onto it. */
export function placeObjectOnSurface(object: NativeRoomObject, objects: NativeRoomObject[], width: number, snapToSurface = false, legacyAnchor = false, topDown = false): NativeRoomObject {
  if (!isSurfacePlaceable(object.modelId) || legacyAnchor && NATIVE_MODEL_CATALOG[object.modelId].surfaceUse) return placeObjectOnRugs(object, objects, topDown);
  const meta = NATIVE_MODEL_CATALOG[object.modelId];
  const centerOffset = rotate(meta.center, object.heading);
  const center = centerOffset.map((v, i) => v * object.scale + object.position[i]) as Vec3;
  const point = projectWorld(center, width, topDown);
  const baseCenter = meta.surfaceUse ? rotate(meta.min.map((v, i) => (v + meta.max[i]) / 2), object.heading) : centerOffset;
  const surfaces = objects.flatMap(owner => owner.instanceId === object.instanceId ? []
    : (NATIVE_MODEL_CATALOG[owner.modelId].supportSurfaces ?? []).filter(top => (!legacyAnchor || !top.kind)
      && acceptsSurfaceItem(top, meta.surfaceUse)).map(top => ({ owner, top })))
    .sort((a, b) => (b.owner.position[1] + b.top.max[1] * b.owner.scale) - (a.owner.position[1] + a.top.max[1] * a.owner.scale));
  // Try the topmost support first so tapping a book on a table targets its cover.
  for (const { owner, top } of surfaces) for (const targetBoard of snapToSurface ? [false, true] : [false]) {
    const height = owner.position[1] + top.max[1] * owner.scale + .002;
    const desired = unprojectFloor(point, height + (targetBoard ? 0 : (meta.center[1] - meta.min[1]) * object.scale), width, topDown);
    const anchor = targetBoard ? baseCenter : centerOffset;
    const position = desired.map((v, i) => v - anchor[i] * object.scale) as Vec3;
    position[1] = height - meta.min[1] * object.scale;
    if (!baseFitsSurface(object, position, owner, top)) continue;
    const delta = position.map((v, i) => v - object.position[i]);
    const move = (value: Vec3) => value.map((v, i) => v + delta[i]) as Vec3;
    return { ...object, supportId: owner.instanceId, movable: false, rugLift: undefined, position, min: move(object.min), max: move(object.max),
      collisionBoxes: object.collisionBoxes?.map(box => ({ min: move(box.min), max: move(box.max) })) };
  }
  return placeObjectOnRugs(object, objects, topDown);
}
