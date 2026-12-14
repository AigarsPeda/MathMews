import { isCurtainDecorationId } from '@/constants/decoration-motion';
import { DEFAULT_HOME_ROOM_ID, isRoomDoor, type HomeRoomId } from '@/constants/home-rooms';
import { isWindowFrame } from '@/constants/window-decorations';
import type { RoomLayout } from '@/utils/room-layout';
import { PLAN_ROOMS } from '@/constants/apartment-layout';

export function isWindowFixture(id: string) {
  return isWindowFrame(id) || isCurtainDecorationId(id);
}

export function windowSides(room: HomeRoomId = DEFAULT_HOME_ROOM_ID) {
  return PLAN_ROOMS.find(slot => slot.id === room)?.windowSides ?? '';
}

export function canPlaceInRoom(id: string, room?: HomeRoomId) {
  return !isWindowFixture(id) || windowSides(room).length > 0;
}

// A placement and a purchase are separate. Return unsupported fixtures and
// anything resting on their sills to storage without changing the receipt.
export function fitApartmentLayout<T extends RoomLayout>(layout: T, room: HomeRoomId): T {
  const sides = windowSides(room);
  const excluded = layout.placedDecorations?.filter(item =>
    (isRoomDoor(item.decorationId) && item.doorDestination) ||
    (isWindowFixture(item.decorationId) && !sides.includes(item.wallFlipped ? 'W' : 'N')));
  if (!excluded?.length) return layout;

  const removed = new Set(excluded.map(item => item.instanceId));
  const items = [...layout.placedDecorations ?? [], ...layout.placedToys ?? []];
  let previous;
  do {
    previous = removed.size;
    for (const item of items) {
      if (item.support && removed.has(item.support.parentId)) removed.add(item.instanceId);
    }
  } while (removed.size !== previous);
  return {
    ...layout,
    placedDecorations: layout.placedDecorations?.filter(item => !removed.has(item.instanceId)),
    placedToys: layout.placedToys?.filter(item => !removed.has(item.instanceId)),
    roomLayerOrder: layout.roomLayerOrder?.filter(item => item.kind === 'bed' || !removed.has(item.instanceId)),
  };
}
