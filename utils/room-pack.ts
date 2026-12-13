import { normalizeFurnitureColor } from '@/utils/furniture-color';
import { getPlacedToyDisplaySize, getPlacedToyScale } from '@/constants/cat-toys';
import { clampDecorationScale, getPlacedDecorationDragSize, getPlacedDecorationScale, getPlacedDecorationSpriteId } from '@/constants/decoration-variants';
import { isHomeRoomId, type HomeRoomId } from '@/constants/home-rooms';
import type { RoomPackId } from '@/constants/store-packs';
import layouts from '@/data/room-packs.json';
import type { PetProfile, PlacedDecoration, PlacedToy, Progress, RoomItemSupport } from '@/types/game';
import { captureHomeRoom, switchHomeRoom } from '@/utils/home-rooms';
import { NATIVE_MODEL_CATALOG, vertical } from '@/utils/native-room-geometry';
import { isRoomBackgroundDecoration } from '@/utils/room-depth';
import { restoreOwnedRoomLayout } from '@/utils/room-edit';
import { isRoomProduct, ownsRoomProduct, roomSurfaces } from '@/utils/room-finishes';
import { normalizeRoomLayerOrder } from '@/utils/room-layer-order';
import { captureRoomLayout } from '@/utils/room-layout';
import { createPlacementInstanceId } from '@/utils/room-placement';
import { fitToViewport } from '@/utils/window-sizing';

// The authored coordinates and renders share a fixed isometric frame.
export const PACK_FRAME = { width: 361, height: 394, sizeScale: 1.15 };
export type PackFrame = typeof PACK_FRAME;
type Piece = Omit<PlacedDecoration, 'instanceId' | 'decorationId' | 'offset' | 'support' | 'furnitureColor'> & {
  id: string; toy?: boolean; furnitureColor?: string; x: number; y: number;
  support?: { parent: number; position: number[]; heading: number };
};

export function suggestedRoom(id: RoomPackId): HomeRoomId {
  const target = layouts[id].target;
  return isHomeRoomId(target) ? target : 'livingRoom';
}

// Offsets use the space left after subtracting the sprite. Preserve projected
// centres across screens and compensate for the editor's discrete size steps.
function adapt(item: PlacedDecoration | PlacedToy, { width, height, sizeScale }: PackFrame) {
  const ratio = width / PACK_FRAME.width;
  const toy = 'toyId' in item;
  const model = toy ? 'toy-' + item.toyId : getPlacedDecorationSpriteId(item);
  const oldScale = toy ? getPlacedToyScale(item) : getPlacedDecorationScale(item);
  const oldSize = (toy ? getPlacedToyDisplaySize(item) : getPlacedDecorationDragSize(item)) * PACK_FRAME.sizeScale;
  const steps = oldScale * PACK_FRAME.sizeScale * ratio / sizeScale;
  item.scale = clampDecorationScale(Math.floor(steps * 10 + 1e-6) / 10, toy ? undefined : item.decorationId);
  if (!toy) item.scale = fitToViewport(item, width, sizeScale).scale;
  const size = (toy ? getPlacedToyDisplaySize(item) : getPlacedDecorationDragSize(item)) * sizeScale;
  const wall = isRoomBackgroundDecoration(model) && !/carpet|rug/i.test(model) || /shelving|smallshelf/i.test(model);
  const meta = NATIVE_MODEL_CATALOG[model];
  const lift = wall ? 0 : vertical * (oldSize * ratio - size) * meta.center[1] / meta.renderScale;
  item.offset = {
    x: item.offset.x * (PACK_FRAME.width - oldSize) * ratio / Math.max(2, width - size),
    y: (item.offset.y * (PACK_FRAME.height - oldSize) * ratio + 2 * lift) / Math.max(2, height - size),
  };
}

export function createPackLayout(id: RoomPackId, frame: PackFrame) {
  const { items, pet, wall, floor } = layouts[id];
  const ids = items.map(() => createPlacementInstanceId());
  const placedToys: PlacedToy[] = [], placedDecorations: PlacedDecoration[] = [];
  items.forEach(({ id, x, y, toy, support, furnitureColor, ...props }: Piece, index) => {
    const anchor: RoomItemSupport | undefined = support && {
      parentId: ids[support.parent], position: [...support.position] as RoomItemSupport['position'], heading: support.heading,
    };
    const placement = { ...props, instanceId: ids[index], offset: { x, y }, support: anchor };
    if (toy) placedToys.push({ ...placement, toyId: id });
    else placedDecorations.push({ ...placement, decorationId: id, furnitureColor: normalizeFurnitureColor(id, furnitureColor) });
  });
  for (const item of [...placedDecorations, ...placedToys]) adapt(item, frame);
  const roomLayerOrder = normalizeRoomLayerOrder({ placedDecorations, placedToys });
  return {
    ...captureRoomLayout({ placedDecorations, placedToys, roomPetOffset: { ...pet }, roomLayerOrder }),
    wallId: roomSurfaces({}, wall).wall,
    floorId: roomSurfaces({}, floor).floor,
  };
}

// Applying is separate from delivery. Never move a copy out of another room
// or partially replace the player's layout when a required copy is in use.
export function furnishRoom(pet: PetProfile, progress: Progress, id: RoomPackId, target: HomeRoomId, frame: PackFrame): PetProfile | null {
  const { wall, floor } = layouts[id];
  if (!progress.packsOwned?.includes(id) || !isHomeRoomId(target) ||
      !isRoomProduct(wall) || !isRoomProduct(floor) ||
      !ownsRoomProduct(progress.roomsUnlocked, wall) || !ownsRoomProduct(progress.roomsUnlocked, floor)) return null;
  const room = switchHomeRoom(pet, target);
  const layout = createPackLayout(id, frame);
  const next = restoreOwnedRoomLayout(room, layout, progress);
  if (next.placedDecorations?.length !== layout.placedDecorations?.length ||
      next.placedToys?.length !== layout.placedToys?.length) return null;
  const furnished = { ...next, wallId: layout.wallId, floorId: layout.floorId };
  return { ...furnished, homeRooms: { ...furnished.homeRooms, [target]: captureHomeRoom(furnished) } };
}
