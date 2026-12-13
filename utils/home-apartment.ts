import { hasApartmentWall } from '@/utils/apartment-walls';
import { isLampDecorationId } from '@/constants/decoration-motion';
import { isWindowFixture } from '@/utils/apartment-windows';
import { resolveCatRoomId } from '@/constants/cat-rooms';
import type { HomeRoomId } from '@/constants/home-rooms';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';
import { PLAN_ROOMS, OUTLINE, LANDING } from '@/constants/apartment-layout';
import type { FloorPlanRooms } from '@/utils/home-floor-plan';

const sides = ['N', 'E', 'S', 'W'] as const;
type Side = typeof sides[number];
type Wall = { side: Side; name: 'Back' | 'Left' };
function objectSide(object: NativeRoomObject, walls: Wall[]) {
  if (object.wallAxis === undefined) return undefined;
  return walls[object.wallAxis === 2 ? 0 : 1].side;
}

// Bound the number of loaded models even for a very full save. Prefer the
// largest pieces, keeping tabletop props with their supports.
function overviewObjects(objects: readonly NativeRoomObject[], modelLimit: number) {
  if (objects.length <= modelLimit) return objects;
  const size = (obj: NativeRoomObject) => Math.max(...obj.max.map((v, i) => v - obj.min[i]));
  // Keep the source of a visible pool of light (and its stand) in the
  // cutaway. Otherwise a working table lamp can look like it just appeared.
  const fixtures = new Set<string>();
  for (const object of objects) {
    if (!isWindowFixture(object.modelId) && !(object.poweredOn &&
        (isLampDecorationId(object.modelId) || object.modelId === 'livingFireplaceCream'))) continue;
    fixtures.add(object.instanceId);
    if (object.supportId) fixtures.add(object.supportId);
  }
  const ranked = [...objects].sort((a, b) =>
    Number(fixtures.has(b.instanceId)) - Number(fixtures.has(a.instanceId)) ||
    Number(!!a.supportId) - Number(!!b.supportId) || size(b) - size(a));
  const selected = ranked.slice(0, modelLimit);
  const kept = new Set(selected.map(o => o.instanceId));
  return selected.filter(o => !o.supportId || kept.has(o.supportId));
}

export function buildApartment(plan: FloorPlanRooms, modelLimit = 28, focus?: HomeRoomId) {
  const active = PLAN_ROOMS.find(slot => slot.id === focus);
  return PLAN_ROOMS.map(slot => {
    const { x, z } = slot;
    const room = plan[slot.id];
    const objects = room?.objects ?? [];
    const walls: Wall[] = [{ side: 'N', name: 'Back' }, { side: 'W', name: 'Left' }];
    // The overview omits a few interior walls. During a swipe the neighbor
    // must use exactly the same walls as its preloaded, focused scene.
    const outer = walls.filter(({ side }) => active
      ? hasApartmentWall(slot.onlyWall, side === 'N' ? 2 : 0)
      : slot.mount.includes(side));
    // A distant room is outside the viewport at rest.
    // Keep silhouettes for long drags without decoding every trinket seven times.
    const limit = active && Math.hypot(active.x - x, active.z - z) > 10 ? 3 : modelLimit;
    const entries = overviewObjects(objects, limit).flatMap(object => {
      const wall = objectSide(object, walls);
      if (wall && !outer.some(w => w.side === wall)) return [];
      const [px, y, pz] = object.position;
      const position: Vec3 = [x + px, y, z + pz];
      return [{ object, position, heading: object.heading, wall }];
    });
    const wallId = resolveCatRoomId(room?.wallId);
    return {
      id: slot.id, x, z, social: slot.social, area: slot, walls: outer, entries,
      wallId, floorId: resolveCatRoomId(room?.floorId ?? wallId),
    };
  });
}
export type Apartment = ReturnType<typeof buildApartment>;

// Cut only the two sides facing the viewer. Keep the world fixed so changing
// camera or zoom never writes to the saved placements.
export function apartmentWalls(quarter: number): readonly Side[] {
  return [sides[(4 - quarter) % 4], sides[(7 - quarter) % 4]];
}

export type ApartmentViewpoint = { quarter: number; zoom: number; dx: number; dy: number };
export const APARTMENT_START: ApartmentViewpoint = { quarter: 0, zoom: 1, dx: 0, dy: 0 };
export function apartmentCamera(width: number, height: number, view: ApartmentViewpoint) {
  const angle = Math.PI * (.25 + view.quarter / 2);
  const c = Math.cos(angle), s = Math.sin(angle), pitch = 45 * Math.PI / 180;
  const up = Math.sin(pitch), depth = Math.cos(pitch);
  // Frame the actual silhouette. The absent corners of the bounding
  // rectangle would otherwise consume a large part of a phone screen.
  const horizontal = OUTLINE.map(([x, z]) => x * c - z * s);
  const vertical = OUTLINE.map(([x, z]) => x * s + z * c);
  const midX = (Math.max(...horizontal) + Math.min(...horizontal)) / 2;
  const midZ = (Math.max(...vertical) + Math.min(...vertical)) / 2;
  const spanX = Math.max(...horizontal) - Math.min(...horizontal) + .55;
  const spanY = (Math.max(...vertical) - Math.min(...vertical) + .55) * up + 3.2 * depth;
  const unit = .96 * Math.min(width / spanX, height / spanY) * view.zoom;
  const dx = Math.sign(view.dx) * Math.min(Math.abs(view.dx), Math.max(0, (unit * spanX - width) / 2 + 12));
  const dy = Math.sign(view.dy) * Math.min(Math.abs(view.dy), Math.max(0, (unit * spanY - height) / 2 + 12));
  const cx = width / 2 + dx - midX * unit, cy = height / 2 + dy - midZ * unit * up;
  const target: Vec3 = [midX * c + midZ * s, 1.38, midZ * c - midX * s];
  const eye: Vec3 = [target[0] + 24 * depth * s, target[1] + 24 * up, target[2] + 24 * depth * c];
  return { eye, target, unit, cx, cy, c, s, up, depth, width, height, dx, dy };
}
export type ApartmentCamera = ReturnType<typeof apartmentCamera>;

export function apartmentHit(camera: ApartmentCamera, x: number, y: number): HomeRoomId | undefined {
  const { unit, cx, cy, s, c, up, depth, target } = camera;
  const across = (x - cx) / unit;
  const along = ((y - cy) / unit - (target[1] - .068) * depth) / up;
  const px = across * c + along * s, pz = along * c - across * s;
  const [left, top, right, bottom] = LANDING;
  if (px >= left && px < right && pz >= top && pz < bottom) return 'diningRoom';
  return PLAN_ROOMS.find(room => px >= room.left && px < room.left + room.width
    && pz >= room.top && pz < room.top + room.depth)?.id;
}

// Move the shared shell and neighboring models, never the room coordinate axes.
export function focusApartment(rooms: Apartment, id: HomeRoomId) {
  const anchor = rooms.find(r => r.id === id)!;
  const neighbors = rooms.filter(r => r !== anchor).map(room => ({
    ...room, x: room.x - anchor.x, z: room.z - anchor.z,
    entries: room.entries.map(entry => {
      const [x, y, z] = entry.position;
      const position: Vec3 = [x - anchor.x, y, z - anchor.z];
      return { ...entry, position };
    }),
  }));
  return { anchor, neighbors, visible: apartmentWalls(0) };
}
