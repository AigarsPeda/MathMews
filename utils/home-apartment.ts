import { LANDING, PLAN_ROOMS } from '@/constants/apartment-layout';
import { resolveCatRoomId } from '@/constants/cat-rooms';
import type { HomeRoomId } from '@/constants/home-rooms';
import { hasApartmentWall } from '@/utils/apartment-walls';

export type ApartmentFinishes = Partial<Record<HomeRoomId, { wallId?: string; floorId?: string }>>;

// The live scene already draws all furniture. Only the walls and floors
// need to be assembled from the individual room finishes.
export function buildApartment(finishes: ApartmentFinishes) {
  return PLAN_ROOMS.map(area => {
    const room = finishes[area.id];
    const wallId = resolveCatRoomId(room?.wallId);
    const walls = (['Back', 'Left'] as const).filter(name =>
      hasApartmentWall(area.onlyWall, name === 'Back' ? 2 : 0));
    return {
      id: area.id, x: area.x, z: area.z, area, walls,
      wallId, floorId: resolveCatRoomId(room?.floorId ?? wallId),
    };
  });
}
export type Apartment = ReturnType<typeof buildApartment>;

export function apartmentRoomAt(px: number, pz: number): HomeRoomId | undefined {
  const [left, top, right, bottom] = LANDING;
  if (px >= left && px < right && pz >= top && pz < bottom) return 'diningRoom';
  return PLAN_ROOMS.find(room => px >= room.left && px < room.left + room.width
    && pz >= room.top && pz < room.top + room.depth)?.id;
}
