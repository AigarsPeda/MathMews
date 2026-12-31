import { normalizeFurnitureColor } from '@/utils/furniture-color';
import { isOpenableDecorationId, isDecorationOpen } from '@/constants/item-interactions';
import nativeCatalog from "@/assets/3d/native/catalog.json";
import { isModernKitchenWallDecoration } from "@/constants/modern-kitchen";
import { isWindowDecorationId, isWindowFrame } from "@/constants/window-decorations";
import { isHomeRoomId, isRoomDoor } from "@/constants/home-rooms";
import { normalizeRotationDegrees } from "@/utils/room-rotation";
import { isFridgeDecorationId, isCurtainDecorationId, isPoweredDecorationId, isPendantLamp, isWallSpotlightDecorationId, normalizeSpotlightAngle, normalizeSpotlightSwivel } from "@/constants/decoration-motion";
import type { CatDecorationId } from "@/constants/cat-decorations";
import { getDecorationDisplaySize, isCarpetDecorationId, resolveCatDecorationId } from "@/constants/cat-decorations";
import {
  clampDecorationScale,
  getDecorationDefaultPlacementScale,
  getDecorationDefaultScale,
  getPlacedDecorationDragSize,
  getPlacedDecorationSpriteId,
  getPlacedDecorationWallFlipped,
  resolveDecorationPlacement,
  supportsWallFit,
} from "@/constants/decoration-variants";
import type { CatToyId } from "@/constants/cat-toys";
import { getToyPlacementScale, getDefaultToyScale, getPlacedToyRotationIndex, resolveCatToyId } from "@/constants/cat-toys";
import type { PlacedDecoration, PlacedToy, RoomItemOffset, RoomItemSupport } from "@/types/game";

function normalizeSupport(value: unknown): RoomItemSupport | undefined {
  const support = value as RoomItemSupport | undefined;
  return support && typeof support.parentId === 'string' && support.parentId.length > 0
    && Array.isArray(support.position) && support.position.length === 3 && support.position.every(Number.isFinite)
    && Number.isFinite(support.heading) ? { parentId: support.parentId, position: [...support.position], heading: support.heading } : undefined;
}

function clampOffsetAxis(value: number) {
  return Math.max(-1, Math.min(1, value));
}

export function createPlacementInstanceId(): string {
  return `pi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeRoomItemOffset(
  value: unknown,
  constrainToRoom = true,
): RoomItemOffset | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.x !== "number" || typeof record.y !== "number" || !Number.isFinite(record.x) || !Number.isFinite(record.y)) {
    return undefined;
  }
  return {
    x: constrainToRoom ? clampOffsetAxis(record.x) : record.x,
    y: constrainToRoom ? clampOffsetAxis(record.y) : record.y,
  };
}

export function defaultPlacementOffset(
  index: number,
  kind: "toy" | "decoration",
): RoomItemOffset {
  const column = index % 3;
  const row = Math.floor(index / 3);
  const baseX = kind === "toy" ? 0.05 : -0.35;
  const baseY = kind === "toy" ? 0.22 : 0.08;

  return {
    x: clampOffsetAxis(baseX + column * 0.2 - 0.2),
    y: clampOffsetAxis(baseY + row * 0.1),
  };
}

function resolvePlacementInstanceId(
  record: Record<string, unknown>,
  toyId: string,
  index: number,
): string {
  if (typeof record.instanceId === "string" && record.instanceId.length > 0) {
    return record.instanceId;
  }
  return `legacy-${toyId}-${index}`;
}

export function normalizePlacedToys(value: unknown): PlacedToy[] {
  const placed: PlacedToy[] = [];

  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      if (typeof entry !== "object" || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const toyId =
        typeof record.toyId === "string"
          ? resolveCatToyId(record.toyId)
          : undefined;
      const offset = normalizeRoomItemOffset(record.offset);
      if (!toyId || !offset) continue;
      const scale = typeof record.scale === "number" && Number.isFinite(record.scale)
        ? clampDecorationScale(record.scale) : getDefaultToyScale(toyId);
      const rotationIndex = getPlacedToyRotationIndex({ rotationIndex: typeof record.rotationIndex === "number" ? record.rotationIndex : undefined });
      placed.push({
        toyId,
        support: normalizeSupport(record.support),
        instanceId: resolvePlacementInstanceId(record, toyId, index),
        offset,
        scale: scale !== getDefaultToyScale(toyId) ? scale : undefined,
        rotationIndex: rotationIndex > 0 ? rotationIndex : undefined,
        rotationDegrees: normalizeRotationDegrees(record.rotationDegrees),
      });
    }
    return placed;
  }

  return placed;
}

export function normalizePlacedDecorations(value: unknown): PlacedDecoration[] {
  const placed: PlacedDecoration[] = [];

  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      if (typeof entry !== "object" || entry === null) continue;
      const record = entry as Record<string, unknown>;
      if (typeof record.decorationId !== "string") continue;

      const placement = resolveDecorationPlacement(
        record.decorationId,
        typeof record.rotationIndex === "number" ? record.rotationIndex : 0,
      );
      if (!placement) continue;
      // Large rugs, like wide windows, can have a valid floor anchor
      // beyond the remaining sprite margin on a short tablet viewport.
      const offset = normalizeRoomItemOffset(record.offset,
        !supportsWallFit(placement.decorationId) && !isCarpetDecorationId(placement.decorationId));
      if (!offset) continue;

      const scale =
        typeof record.scale === "number"
          ? clampDecorationScale(record.scale, placement.decorationId)
          : undefined;

      placed.push({
        decorationId: placement.decorationId,
        furnitureColor: normalizeFurnitureColor(placement.decorationId, record.furnitureColor),
        support: normalizeSupport(record.support),
        doorDestination: isRoomDoor(placement.decorationId) && isHomeRoomId(record.doorDestination) ? record.doorDestination : undefined,
        instanceId: resolvePlacementInstanceId(
          record,
          placement.decorationId,
          index,
        ),
        offset,
        rotationIndex:
          placement.rotationIndex > 0 ? placement.rotationIndex : undefined,
        wallFlipped: isRoomDoor(placement.decorationId) && typeof record.wallFlipped === "boolean"
          ? record.wallFlipped : record.wallFlipped === true ? true : undefined,
        opened: isOpenableDecorationId(placement.decorationId) && typeof record.opened === "boolean" ? record.opened : undefined,
        poweredOn: isPoweredDecorationId(placement.decorationId) && record.poweredOn === true ? true : undefined,
        spotlightAngle: isWallSpotlightDecorationId(placement.decorationId) ? normalizeSpotlightAngle(record.spotlightAngle) : undefined,
        spotlightSwivel: isWallSpotlightDecorationId(placement.decorationId) ? normalizeSpotlightSwivel(record.spotlightSwivel) : undefined,
        fridgeHingeSide: isFridgeDecorationId(placement.decorationId) && (record.fridgeHingeSide === "left" || record.fridgeHingeSide === "right") ? record.fridgeHingeSide : undefined,
        fridgeOpen: isFridgeDecorationId(placement.decorationId) && (record.fridgeOpen === true || record.fridgeOpen === "ajar") ? record.fridgeOpen : undefined,
        curtainOpen: isCurtainDecorationId(placement.decorationId) && record.curtainOpen === false ? false : undefined,
        rotationDegrees: isWindowDecorationId(placement.decorationId) ? undefined : normalizeRotationDegrees(record.rotationDegrees),
        scale: scale !== undefined && scale !== getDecorationDefaultScale(placement.decorationId) ? scale : undefined,
      });
    }
    return placed;
  }

  return placed;
}

export function migrateLegacyPlacedToys(pet: Record<string, unknown>): PlacedToy[] {
  const fromArray = normalizePlacedToys(pet.placedToys);
  if (fromArray.length > 0 || Array.isArray(pet.placedToys)) {
    return fromArray;
  }

  const legacyToyId =
    typeof pet.toyId === "string" ? resolveCatToyId(pet.toyId) : undefined;
  if (!legacyToyId) {
    return [];
  }

  return [
    {
      toyId: legacyToyId,
      instanceId: createPlacementInstanceId(),
      offset:
        normalizeRoomItemOffset(pet.roomToyOffset) ??
        defaultPlacementOffset(0, "toy"),
    },
  ];
}

export function migrateLegacyPlacedDecorations(
  pet: Record<string, unknown>,
): PlacedDecoration[] {
  const fromArray = normalizePlacedDecorations(pet.placedDecorations);
  if (fromArray.length > 0 || Array.isArray(pet.placedDecorations)) {
    return fromArray;
  }

  const legacyDecorationId =
    typeof pet.decorationId === "string"
      ? resolveCatDecorationId(pet.decorationId)
      : undefined;
  if (!legacyDecorationId) {
    return [];
  }

  return [
    {
      decorationId: legacyDecorationId,
      instanceId: createPlacementInstanceId(),
      offset:
        normalizeRoomItemOffset(pet.roomDecorationOffset) ??
        defaultPlacementOffset(0, "decoration"),
    },
  ];
}

export function countPlacedToys(
  toyId: CatToyId,
  placedToys: PlacedToy[] | undefined,
): number {
  return (placedToys ?? []).filter((item) => item.toyId === toyId).length;
}

export function countPlacedDecorations(
  decorationId: CatDecorationId,
  placedDecorations: PlacedDecoration[] | undefined,
): number {
  return (placedDecorations ?? []).filter(
    (item) => item.decorationId === decorationId,
  ).length;
}

export function appendPlacedToy(
  placedToys: PlacedToy[] | undefined,
  toyId: CatToyId,
): PlacedToy[] {
  return [
    ...(placedToys ?? []),
    {
      toyId,
      scale: getToyPlacementScale(toyId),
      instanceId: createPlacementInstanceId(),
      offset: defaultPlacementOffset((placedToys ?? []).length, "toy"),
    },
  ];
}

export function appendPlacedDecoration(
  placedDecorations: PlacedDecoration[] | undefined,
  decorationId: CatDecorationId,
): PlacedDecoration[] {
  // Start a newly placed pair over an existing window, sized to its aperture.
  const window = isCurtainDecorationId(decorationId)
    ? placedDecorations?.find(item => isWindowFrame(item.decorationId)) : undefined;
  const oppositeSofa = decorationId === "tvBigAniA" && placedDecorations?.some(item =>
    item.instanceId === "starter-sofa" && item.decorationId === "sofaA" && item.rotationDegrees === 90 &&
    Math.abs(item.offset.x + .51) < .01 && Math.abs(item.offset.y) < .15) &&
    !placedDecorations.some(item => /^(tvBig|tvDvd|officeTv)/.test(item.decorationId));
  const catalog = nativeCatalog as Record<string, { renderScale: number; min: number[]; max: number[] }>;
  const windowModel = window ? catalog[getPlacedDecorationSpriteId(window)] : undefined;
  const curtainModel = catalog[decorationId];
  const curtainScale = window && windowModel && curtainModel
    ? clampDecorationScale(getPlacedDecorationDragSize(window) / windowModel.renderScale *
      (windowModel.max[0] - windowModel.min[0]) / 1.80 * curtainModel.renderScale / getDecorationDisplaySize(decorationId), decorationId)
    : getDecorationDefaultPlacementScale(decorationId);
  return [
    ...(placedDecorations ?? []),
    {
      decorationId,
      scale: curtainScale,
      wallFlipped: window ? getPlacedDecorationWallFlipped(window) : undefined,
      rotationDegrees: oppositeSofa ? 270 : window?.rotationDegrees,
      instanceId: createPlacementInstanceId(),
      offset: oppositeSofa ? { x: .4, y: .26 } : window ? { ...window.offset }
        : isWallSpotlightDecorationId(decorationId) ? { x: .2, y: -.70 }
        : isPendantLamp(decorationId) ? { x: 0, y: -.36 }
        : defaultPlacementOffset((placedDecorations ?? []).length, "decoration"),
    },
  ];
}

export function findPlacedToyByInstance(
  placedToys: PlacedToy[] | undefined,
  instanceId: string,
): PlacedToy | undefined {
  return (placedToys ?? []).find((item) => item.instanceId === instanceId);
}

export function findPlacedDecorationByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
): PlacedDecoration | undefined {
  return (placedDecorations ?? []).find(
    (item) => item.instanceId === instanceId,
  );
}

export function updatePlacedToyOffsetByInstance(
  placedToys: PlacedToy[] | undefined,
  instanceId: string,
  offset: RoomItemOffset,
): PlacedToy[] {
  return (placedToys ?? []).map((item) =>
    item.instanceId === instanceId ? { ...item, offset } : item,
  );
}

export function updatePlacedDecorationOffsetByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
  offset: RoomItemOffset,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map((item) => {
    if (item.instanceId !== instanceId) return item;
    return { ...item, offset,
      // Freeze legacy doors' inferred wall orientation before changing the anchor.
      wallFlipped: isRoomDoor(item.decorationId) ? item.wallFlipped ?? item.offset.x < 0 : item.wallFlipped };
  });
}

export function updatePlacedToyScaleByInstance(
  placedToys: PlacedToy[] | undefined,
  instanceId: string,
  scale: number,
  offset?: RoomItemOffset,
): PlacedToy[] {
  const nextScale = clampDecorationScale(scale);
  return (placedToys ?? []).map(item => item.instanceId === instanceId
    ? { ...item, ...(offset ? { offset } : {}), scale: nextScale !== getDefaultToyScale(item.toyId) ? nextScale : undefined } : item);
}

export function updatePlacedToyRotationByInstance(
  placedToys: PlacedToy[] | undefined,
  instanceId: string,
  rotationIndex: number,
): PlacedToy[] {
  const nextIndex = getPlacedToyRotationIndex({ rotationIndex });
  return (placedToys ?? []).map(item => item.instanceId === instanceId
    ? { ...item, rotationIndex: nextIndex > 0 ? nextIndex : undefined } : item);
}

export function togglePlacedDecorationPowerByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map((item) =>
    item.instanceId === instanceId && isPoweredDecorationId(item.decorationId)
      ? { ...item, poweredOn: !item.poweredOn }
      : item,
  );
}

export function aimPlacedSpotlightByInstance(
  placedDecorations: PlacedDecoration[] | undefined, instanceId: string, angle: number, swivel?: number,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map(item => item.instanceId === instanceId && isWallSpotlightDecorationId(item.decorationId)
    ? { ...item, spotlightAngle: normalizeSpotlightAngle(angle), spotlightSwivel: normalizeSpotlightSwivel(swivel ?? item.spotlightSwivel) } : item);
}

export function flipPlacedFridgeHingeByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map(item => {
    if (item.instanceId !== instanceId || !isFridgeDecorationId(item.decorationId)) return item;
    const side = item.fridgeHingeSide ?? (item.decorationId === 'kitchenFridge' ? 'right' : 'left');
    return { ...item, fridgeHingeSide: side === 'left' ? 'right' : 'left' };
  });
}

export function togglePlacedFridgeByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
  opening?: "full" | "ajar",
): PlacedDecoration[] {
  return (placedDecorations ?? []).map(item =>
    item.instanceId === instanceId && isFridgeDecorationId(item.decorationId)
      ? { ...item, fridgeOpen: opening === "ajar" ? "ajar" : opening === "full" ? true : item.fridgeOpen ? undefined : true } : item);
}

export function togglePlacedCurtainByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map(item =>
    item.instanceId === instanceId && isCurtainDecorationId(item.decorationId)
      ? { ...item, curtainOpen: item.curtainOpen === false }
      : item);
}

export function updatePlacedDecorationScaleByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
  scale: number,
  offset?: RoomItemOffset,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map((item) => {
    if (item.instanceId !== instanceId) return item;
    const nextScale = clampDecorationScale(scale, item.decorationId);

    return {
      ...item,
      ...(offset ? { offset } : {}),
      scale: nextScale !== getDecorationDefaultScale(item.decorationId as CatDecorationId) ? nextScale : undefined,
    };
  });
}

export function updatePlacedDecorationRotationByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
  rotationIndex: number,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map((item) => {
    if (item.instanceId !== instanceId) return item;

    return {
      ...item,
      rotationIndex: rotationIndex > 0 ? rotationIndex : undefined,
    };
  });
}

export function updatePlacedDecorationWallFlipByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
  wallFlipped: boolean,
): PlacedDecoration[] {
  return (placedDecorations ?? []).map((item) => {
    if (item.instanceId !== instanceId) return item;

    return {
      ...item,
      // Wall fixtures cross to the corresponding side of the room.
      // Keeping a right-wall screen anchor on the left wall places it beyond
      // the corner, behind the opaque back wall.
      offset: (isWallSpotlightDecorationId(item.decorationId) || isWindowDecorationId(item.decorationId) || isModernKitchenWallDecoration(item.decorationId)) && getPlacedDecorationWallFlipped(item) !== wallFlipped
        ? { ...item.offset, x: -item.offset.x } : item.offset,
      rotationDegrees: isWindowDecorationId(item.decorationId) ? undefined : item.rotationDegrees,
      wallFlipped: isRoomDoor(item.decorationId) ? wallFlipped : wallFlipped ? true : undefined,
    };
  });
}

export function removeOnePlacedToy(
  placedToys: PlacedToy[] | undefined,
  toyId: CatToyId,
): PlacedToy[] {
  const list = placedToys ?? [];
  let removeIndex = -1;

  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (list[index]?.toyId === toyId) {
      removeIndex = index;
      break;
    }
  }

  if (removeIndex < 0) return list;

  return [...list.slice(0, removeIndex), ...list.slice(removeIndex + 1)];
}

export function removeOnePlacedDecoration(
  placedDecorations: PlacedDecoration[] | undefined,
  decorationId: CatDecorationId,
): PlacedDecoration[] {
  const list = placedDecorations ?? [];
  let removeIndex = -1;

  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (list[index]?.decorationId === decorationId) {
      removeIndex = index;
      break;
    }
  }

  if (removeIndex < 0) return list;

  return [...list.slice(0, removeIndex), ...list.slice(removeIndex + 1)];
}

export function removePlacedToyByInstance(
  placedToys: PlacedToy[] | undefined,
  instanceId: string,
): PlacedToy[] {
  return (placedToys ?? []).filter((item) => item.instanceId !== instanceId);
}

export function removePlacedDecorationByInstance(
  placedDecorations: PlacedDecoration[] | undefined,
  instanceId: string,
): PlacedDecoration[] {
  return (placedDecorations ?? []).filter(
    (item) => item.instanceId !== instanceId,
  );
}

export function togglePlacedDecorationOpenByInstance(items: PlacedDecoration[] | undefined, instanceId: string): PlacedDecoration[] {
  return (items ?? []).map(item => item.instanceId === instanceId && isOpenableDecorationId(item.decorationId)
    ? { ...item, opened: !isDecorationOpen(item) } : item);
}
