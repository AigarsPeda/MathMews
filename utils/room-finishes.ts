import { CAT_ROOM_IDS, isCatRoomId, resolveCatRoomId, type CatRoomId } from '@/constants/cat-rooms';
import type { PetProfile } from '@/types/game';
import { switchRoomLayout } from '@/utils/room-layout';

export type RoomSection = 'wall' | 'floor' | 'room';
export type RoomProductId = CatRoomId | `wall${number}` | `floor${number}`;
export type RoomFinishState = Pick<PetProfile, 'roomId' | 'wallId' | 'floorId'>;

export function roomSection(id: string): RoomSection {
  return id.startsWith('wall') ? 'wall' : id.startsWith('floor') ? 'floor' : 'room';
}

export function roomProduct(section: RoomSection, room: CatRoomId): RoomProductId {
  return (section + room.slice(4)) as RoomProductId;
}

export const ROOM_PRODUCTS = CAT_ROOM_IDS.flatMap(id => [id, roomProduct('wall', id), roomProduct('floor', id)]);
export function isRoomProduct(value: string): value is RoomProductId {
  return ROOM_PRODUCTS.includes(value as RoomProductId);
}

function sourceId(product: string) {
  return resolveCatRoomId(product.replace(/^(wall|floor)/, 'room'));
}

/** Older receipts own the entire set, including both reusable finishes. */
export function ownsRoomProduct(owned: readonly string[], id: RoomProductId) {
  const room = sourceId(id);
  return owned.includes(room) || owned.includes(id) || (room === id &&
    owned.includes(roomProduct('wall', room)) && owned.includes(roomProduct('floor', room)));
}

/** A player who owns one side should only have to buy the missing side. */
export function canPurchaseRoomProduct(owned: readonly string[], id: RoomProductId) {
  if (ownsRoomProduct(owned, id)) return false;
  return !isCatRoomId(id) || (!owned.includes(roomProduct('wall', id)) && !owned.includes(roomProduct('floor', id)));
}

export function roomSurfaces(room: RoomFinishState, preview?: string) {
  const base = resolveCatRoomId(room.roomId);
  const target = preview && isRoomProduct(preview) ? sourceId(preview) : undefined;
  return {
    wall: target && !preview?.startsWith('floor') ? target : resolveCatRoomId(room.wallId ?? base),
    floor: target && !preview?.startsWith('wall') ? target : resolveCatRoomId(room.floorId ?? base),
  };
}

export function ownedOverrides(room: RoomFinishState, owned: readonly string[]) {
  const keep = (section: 'wall' | 'floor', id?: string) =>
    id && isCatRoomId(id) && ownsRoomProduct(owned, roomProduct(section, id)) ? id : undefined;
  return { wallId: keep('wall', room.wallId), floorId: keep('floor', room.floorId) };
}

/** A single finish never switches the furniture layout or changes the other surface. */
export function equipRoomProduct(pet: PetProfile, id: RoomProductId, owned?: readonly string[]): PetProfile {
  const room = sourceId(id);
  if (isCatRoomId(id)) {
    // Two single receipts can be worn as a set without creating a legacy
    // layout key for a bundle the player never purchased.
    if (owned && !owned.includes(id)) return { ...pet, wallId: room, floorId: room };
    return { ...switchRoomLayout(pet, room), wallId: undefined, floorId: undefined };
  }
  return roomSection(id) === 'wall' ? { ...pet, wallId: room } : { ...pet, floorId: room };
}
