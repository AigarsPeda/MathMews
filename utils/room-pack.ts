import { ROOM_REFERENCE_HEIGHT, ROOM_REFERENCE_WIDTH, ROOM_OBJECT_SCALE } from '@/constants/room-scale';
import { getBedDisplaySize, getEquippedBedScale } from '@/constants/cat-beds';
import { fitApartmentLayout } from '@/utils/apartment-windows';
import { hasApartmentWall } from '@/utils/apartment-walls';
import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { isWindowFrame } from '@/constants/window-decorations';
import { isPendantLamp } from '@/constants/decoration-motion';
import { normalizeFurnitureColor } from '@/utils/furniture-color';
import { getPlacedToyDisplaySize, getPlacedToyScale, getToyPlacementScale } from '@/constants/cat-toys';
import { clampDecorationScale, getPlacedDecorationDragSize, getPlacedDecorationScale, getPlacedDecorationSpriteId } from '@/constants/decoration-variants';
import { isHomeRoomId, type HomeRoomId } from '@/constants/home-rooms';
import type { RoomPackId } from '@/constants/store-packs';
import layouts from '@/data/room-packs.json';
import type { PetProfile, PlacedDecoration, PlacedToy, Progress, RoomItemSupport } from '@/types/game';
import { captureHomeRoom, switchHomeRoom } from '@/utils/home-rooms';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, projectWorld, vertical } from '@/utils/native-room-geometry';
import { isRoomBackgroundDecoration } from '@/utils/room-depth';
import { restoreOwnedRoomLayout } from '@/utils/room-edit';
import { isRoomProduct, ownsRoomProduct, roomSurfaces } from '@/utils/room-finishes';
import { normalizeRoomLayerOrder } from '@/utils/room-layer-order';
import { captureRoomLayout, type RoomLayout } from '@/utils/room-layout';
import { createPlacementInstanceId } from '@/utils/room-placement';
import { fitToViewport } from '@/utils/window-sizing';

// The authored coordinates and renders share a fixed isometric frame.
export const PACK_FRAME = { width: ROOM_REFERENCE_WIDTH, height: ROOM_REFERENCE_HEIGHT, sizeScale: ROOM_OBJECT_SCALE };
export type PackFrame = typeof PACK_FRAME;
type Piece = Omit<PlacedDecoration, 'instanceId' | 'decorationId' | 'offset' | 'support' | 'furnitureColor'> & {
  id: string; toy?: boolean; furnitureColor?: string; x: number; y: number;
  /** Rehang on a different wall or leave this piece in storage (null). */
  inRoom?: Partial<Record<HomeRoomId, {
    x: number; y: number; scale?: number; wallFlipped?: boolean; rotationIndex?: number; spotlightSwivel?: number;
  } | null>>;
  /** Shared floor pivot [x, z] for adjacent modules that resize together. */
  floorPivot?: number[];
  support?: { parent: number; position: number[]; heading: number };
};

export function suggestedRoom(id: RoomPackId): HomeRoomId {
  const target = layouts[id].target;
  return isHomeRoomId(target) ? target : 'livingRoom';
}

// Offsets use the space left after subtracting the sprite. Preserve projected
// centres across screens and compensate for the editor's discrete size steps.
function adapt(item: PlacedDecoration | PlacedToy, { width, height, sizeScale }: PackFrame, floorPivot?: Piece['floorPivot'], limit = Infinity) {
  const ratio = width / PACK_FRAME.width;
  const toy = 'toyId' in item;
  const model = toy ? 'toy-' + item.toyId : getPlacedDecorationSpriteId(item);
  const oldScale = toy ? getPlacedToyScale(item) : getPlacedDecorationScale(item);
  const oldSize = (toy ? getPlacedToyDisplaySize(item) : getPlacedDecorationDragSize(item)) * PACK_FRAME.sizeScale;
  const steps = Math.min(oldScale, limit) * PACK_FRAME.sizeScale * ratio / sizeScale;
  item.scale = clampDecorationScale(Math.floor(steps * 10 + 1e-6) / 10, toy ? undefined : item.decorationId);
  if (!toy) item.scale = fitToViewport(item, width, sizeScale).scale;
  const size = (toy ? getPlacedToyDisplaySize(item) : getPlacedDecorationDragSize(item)) * sizeScale;
  if (floorPivot) {
    // Scale the distance to the joint by the actual (rounded) size change.
    // These are projected floor objects, so the vertical lift is included too.
    const pivot = projectWorld([floorPivot[0], FLOOR_Y, floorPivot[1]], PACK_FRAME.width);
    const resize = (axis: 'x' | 'y', from: number, to: number) => {
      const delta = item.offset[axis] * (from - oldSize) / 2 - pivot[axis];
      return (pivot[axis] * ratio + delta * size / oldSize) / Math.max(1, (to - size) / 2);
    };
    item.offset = { x: resize('x', PACK_FRAME.width, width), y: resize('y', PACK_FRAME.height, height) };
    return;
  }
  const wall = isRoomBackgroundDecoration(model) && !/carpet|rug/i.test(model) || /shelving|smallshelf/i.test(model);
  const meta = NATIVE_MODEL_CATALOG[model];
  const anchor = isPendantLamp(model) ? meta.max[1] : 0;
  const lift = wall ? 0 : vertical * (oldSize * ratio - size) * (meta.center[1] - anchor) / meta.renderScale;
  item.offset = {
    x: item.offset.x * (PACK_FRAME.width - oldSize) * ratio / Math.max(2, width - size),
    y: (item.offset.y * (PACK_FRAME.height - oldSize) * ratio + 2 * lift) / Math.max(2, height - size),
  };
}

export function createPackLayout(id: RoomPackId, frame: PackFrame, target = suggestedRoom(id)) {
  const layout = layouts[id];
  const { pet, wall, floor } = layout;
  const room = PLAN_ROOMS.find(slot => slot.id === target)!;
  // Append the alternative so the indices of tables and their children stay stable.
  const items: Piece[] = [...layout.items];
  if ('wallDecor' in layout && items.some(item => {
    return isWindowFrame(item.id) && hasApartmentWall(room.onlyWall, item.wallFlipped ? 0 : 2)
      && !room.windowSides.includes(item.wallFlipped ? 'W' : 'N');
  })) items.push(...layout.wallDecor);
  const ids = items.map(() => createPlacementInstanceId());
  const placedToys: PlacedToy[] = [], placedDecorations: PlacedDecoration[] = [];
  items.forEach(({ inRoom, ...piece }, index) => {
    const position = inRoom?.[target];
    if (position === null) return;
    const { id, x, y, toy, support, floorPivot, furnitureColor, ...props } = { ...piece, ...position };
    const anchor: RoomItemSupport | undefined = support && {
      parentId: ids[support.parent], position: [...support.position] as RoomItemSupport['position'], heading: support.heading,
    };
    const placement = { ...props, instanceId: ids[index], offset: { x, y }, support: anchor };
    const item = toy ? { ...placement, toyId: id }
      : { ...placement, decorationId: id, furnitureColor: normalizeFurnitureColor(id, furnitureColor) };
    adapt(item, frame, floorPivot, furnishedLimits[id]);
    if ('toyId' in item) placedToys.push(item);
    else placedDecorations.push(item);
  });
  const roomLayerOrder = normalizeRoomLayerOrder({ placedDecorations, placedToys });
  return fitApartmentLayout({
    ...captureRoomLayout({ placedDecorations, placedToys, roomPetOffset: { ...pet }, roomLayerOrder }),
    wallId: roomSurfaces({}, wall).wall,
    floorId: roomSurfaces({}, floor).floor,
  }, target);
}

// Applying is separate from delivery. Never move a copy out of another room
// or partially replace the player's layout when a required copy is in use.
export function furnishRoom(pet: PetProfile, progress: Progress, id: RoomPackId, target: HomeRoomId, frame: PackFrame): PetProfile | null {
  const { wall, floor } = layouts[id];
  if (!progress.packsOwned?.includes(id) || !isHomeRoomId(target) ||
      !isRoomProduct(wall) || !isRoomProduct(floor) ||
      !ownsRoomProduct(progress.roomsUnlocked, wall) || !ownsRoomProduct(progress.roomsUnlocked, floor)) return null;
  const room = switchHomeRoom(pet, target);
  const layout = createPackLayout(id, frame, target);
  const next = restoreOwnedRoomLayout(room, layout, progress);
  if (next.placedDecorations?.length !== layout.placedDecorations?.length ||
      next.placedToys?.length !== layout.placedToys?.length) return null;
  const furnished = { ...next, wallId: layout.wallId, floorId: layout.floorId };
  return { ...furnished, homeRooms: { ...furnished.homeRooms, [target]: captureHomeRoom(furnished) } };
}

// Before the first release, furnished test apartments used the reference
// frame without saving its aspect. Require matching anchors in several rooms
// so an unrelated custom layout never acquires the template dimensions.
function isReferenceApartment(pet: PetProfile) {
  const rooms = { ...pet.homeRooms, [pet.homeRoomId ?? 'livingRoom']: pet };
  return Object.values(rooms).filter(room => Object.values(layouts).some(layout =>
    layout.items.filter(piece => room.placedDecorations?.some(item =>
      item.decorationId === piece.id && Math.abs(item.offset.x - piece.x) < 1e-5 &&
      Math.abs(item.offset.y - piece.y) < 1e-5)).length >= 3)).length >= 2;
}

// Upper bounds for oversized pieces in furnished rooms. Keep smaller copies,
// local attachments and the common pivot of connected kitchen units intact.
const furnishedLimits: Record<string, number> = {
  sofaCreamCloud: 1.3, sofaPoppy: 1.2, sofaLilac: 1.2, sofaLoft: 1.2,
  livingSmallTable: .8, japaneseCup: .4, livingBook: .7, booksPile: .4, sofaPillow: 1.3,
  deskOffice: 1.1, chairOfficeMain: 1.2, computerBendedScreenAni: .8,
  computerNewKeyboard: .7, livingSpeaker: .5, bathroomBathClawfootCream: 1.8,
  bathroomWcAni: 1.1, bathroomShowerBin: 1.8, bowlBlue: .7,
  kitchenModernIslandSage: 1.1, kitchenBarStoolOak: .9,
};

export function fitApartmentToViewport(pet: PetProfile, frame: PackFrame): PetProfile {
  if (frame.width <= 0 || frame.height <= 0) return pet;
  const aspect = frame.height / frame.width;
  if (pet.roomLayoutAspect === aspect) return pet;
  const legacy = pet.roomLayoutAspect === undefined && isReferenceApartment(pet);
  if (!legacy && !pet.roomLayoutAspect) return { ...pet, roomLayoutAspect: aspect };

  // In width-normalized coordinates only the vertical denominator changes.
  const sourceHeight = (pet.roomLayoutAspect ?? PACK_FRAME.height / PACK_FRAME.width) * frame.width;
  function fit<T extends PlacedToy | PlacedDecoration>(item: T): T {
    if (legacy) {
      const copy = { ...item };
      const limit = 'toyId' in item ? getToyPlacementScale(item.toyId) : furnishedLimits[item.decorationId];
      adapt(copy, frame, undefined, limit);
      return copy;
    }
    const size = ('toyId' in item ? getPlacedToyDisplaySize(item) : getPlacedDecorationDragSize(item)) * frame.sizeScale;
    return { ...item, offset: { ...item.offset, y: projectY(item.offset.y, size) } };
  }
  function projectY(y: number, size: number) {
    return y * Math.max(2, sourceHeight - size) / Math.max(2, frame.height - size);
  }
  function fitLayout<T extends RoomLayout>(room: T): T {
    const next = { ...room, placedDecorations: room.placedDecorations?.map(fit), placedToys: room.placedToys?.map(fit) };
    if (room.bedId && room.roomBedOffset) {
      const size = getBedDisplaySize(room.bedId) * getEquippedBedScale(room.bedScale) * frame.sizeScale;
      next.roomBedOffset = { ...room.roomBedOffset, y: projectY(room.roomBedOffset.y, size) };
    }
    return next;
  }
  function fitLayouts(rooms: PetProfile['roomLayouts']) {
    return rooms && Object.fromEntries(Object.entries(rooms).map(([id, room]) => [id, fitLayout(room)]));
  }
  function fitRoom<T extends ReturnType<typeof captureHomeRoom>>(room: T): T {
    return { ...fitLayout(room), roomLayouts: fitLayouts(room.roomLayouts), savedRoomLayouts: fitLayouts(room.savedRoomLayouts) };
  }
  return {
    ...fitRoom(pet), roomLayoutAspect: aspect,
    homeRooms: pet.homeRooms && Object.fromEntries(Object.entries(pet.homeRooms).map(([id, room]) => [id, fitRoom(room)])),
  };
}
