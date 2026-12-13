import catalog from '@/data/room-catalog.json';
import type { CatRoomId } from '@/constants/cat-rooms';
import { canPurchaseRoomProduct, ownsRoomProduct, roomProduct, type RoomSection } from '@/utils/room-finishes';

export const FINISH_FILTERS = {
  wall: ['all', 'paint', 'paper', 'panel', 'masonry'],
  floor: ['all', 'wood', 'parquet', 'tile', 'other'],
  room: ['all'],
} as const;
export type FinishFilter = (typeof FINISH_FILTERS)[RoomSection][number];

function group(section: RoomSection, pattern: string): FinishFilter {
  if (section === 'wall') {
    if (['paint', 'plaster'].includes(pattern)) return 'paint';
    if (['panel', 'beadboard', 'wainscot', 'nautical'].includes(pattern)) return 'panel';
    if (['brick', 'redbrick', 'concrete', 'tile', 'terrazzo', 'travertine'].includes(pattern)) return 'masonry';
    return 'paper';
  }
  if (['classicOak', 'oak', 'bamboo', 'ash', 'pine', 'cherry', 'walnut'].includes(pattern)) return 'wood';
  if (['parquet', 'herringbone'].includes(pattern)) return 'parquet';
  if (['checker', 'stone', 'slate', 'mosaic', 'travertine'].includes(pattern)) return 'tile';
  return 'other';
}

export function roomStoreItems(section: RoomSection, filter: FinishFilter, owned: readonly string[], ownedOnly: boolean) {
  // Lead with a range of materials ahead of the closely related oak shades.
  const rank = (room: (typeof catalog)[number]) => {
    if (room.id === 'room1') return 0;
    if (section === 'wall' && room.wall.pattern === 'paint') return 1;
    if (section === 'floor') {
      if (['ash', 'walnut', 'pine', 'cherry', 'herringbone'].includes(room.floor.pattern)) return 1;
      if (room.floor.pattern === 'classicOak') return 3;
    }
    return 2;
  };
  const entries = section === 'room' ? catalog : [...catalog].sort((a, b) => rank(a) - rank(b));
  return entries.flatMap(room => {
    if (section !== 'room' && filter !== 'all' && group(section, room[section].pattern) !== filter) return [];
    const id = roomProduct(section, room.id as CatRoomId);
    return ownsRoomProduct(owned, id) || (!ownedOnly && canPurchaseRoomProduct(owned, id)) ? [id] : [];
  });
}
