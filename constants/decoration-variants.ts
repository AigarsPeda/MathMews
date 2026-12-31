import { isCurtainDecorationId } from "@/constants/decoration-motion";
import { isWindowFrame } from "@/constants/window-decorations";
import { MODERN_KITCHEN_DECORATION_IDS } from "@/constants/modern-kitchen";
import { STORE_PLACEMENT_SCALES } from "@/constants/store-placement-scales";
import { WALL_SPOTLIGHT_DECORATION_IDS } from "@/constants/home-details-decorations";
import { BATHROOM_LIGHT_DECORATION_IDS } from "@/constants/bathroom-decorations";
import { isRoomDoor } from "@/constants/home-rooms";
import {
  resolveCatDecorationId,
  getDecorationDisplaySize,
  getDecorationHitSize,
  hasFlippedAnimationFrames,
  isPosterDecorationId,
  isWindowDecorationId,
  type CatDecorationId,
} from "@/constants/cat-decorations";
import { isTvDecorationId } from "@/constants/tv-decorations";
import type { PlacedDecoration } from "@/types/game";

export const DECORATION_ROTATION_GROUPS: readonly (readonly CatDecorationId[])[] =
  [
    ["chairOfficeA", "chairOfficeB"],
    ["chairClassicA", "chairClassicB", "chairClassicC", "chairClassicD"],
    ["chairGamingA", "chairGamingB", "chairGamingC", "chairGamingD"],
    ["deskWoodA", "deskWoodB"],
    ["sofaA", "sofaB"],
    ["window7A", "window7B", "window7C"],
    ["window8A", "window8B", "window8C"],
    ["window11A", "window11B", "window11C"],
    ["windowJapaneseL", "windowJapaneseR"],
    ["computerNewImacA", "computerNewImacB"],
    ["computerOldImacA", "computerOldImacB"],
    ["computerOldPcA", "computerOldPcB"],
    [
      "computerRotationScreenA",
      "computerRotationScreenB",
      "computerRotationScreenC",
      "computerVerticalScreen",
    ],
  ];

const VARIANT_TO_GROUP = new Map<CatDecorationId, readonly CatDecorationId[]>();

/** Wall mounts and furniture with a visible front can face either room wall.
 * Keep this independent of catalog category: portraitCat is sold in cat supplies.
 * Mirroring also applies to every frame of an animated item.
 */
export const WALL_FACING_DECORATION_IDS: readonly CatDecorationId[] = [
  ...WALL_SPOTLIGHT_DECORATION_IDS,
  ...BATHROOM_LIGHT_DECORATION_IDS,
  ...MODERN_KITCHEN_DECORATION_IDS,
  "kitchenGraphiteOven", "kitchenGraphiteSink", "kitchenGraphiteCounter", "kitchenGraphitePantry",
  "kitchenGraphiteIsland", "kitchenGraphiteHood", "kitchenBarStoolWire", "kitchenEspresso", "kitchenCupTray",
  "kitchenLoftRange", "kitchenLoftSink", "kitchenLoftPantry", "kitchenLoftIsland", "kitchenBarStoolLoft",
  "kitchenWallCabinetSage", "kitchenWallCabinetOak", "kitchenWallCabinetGlass", "kitchenIsland", "kitchenBarStoolOak", "kitchenBarStoolMetal", "kitchenBarStoolVelvet", "kitchenMixerStand", "kitchenMixerHand", "kitchenChairWindsor", "kitchenChairMint", "kitchenChairUpholstered", "kitchenChairBistro", "chairRockingOak", "livingFireplaceCream",
  "bedroomBedLoft", "bedroomLoftPanel", "curtainLoft", "bedroomLoftStand", "chairCove", "lampTableReading",
  "sofaLoft", "livingDuo", "livingPouf", "chairSling", "livingLowTable",
  "kidsCrib", "kidsChangingTable", "chairRockingNursery", "kidsTeddyShelf", "lampCloud", "kidsToyChest", "kidsBearPoster", "kidsWickerBasket",
  "sofaLilac", "chairPebble", "shelfLibrary", "computerMeadow", "kidsDuskPoster", "kidsNotesPoster", "kidsPencils",
  "sofaPoppy", "tablePoppy", "deskStudio", "computerStudio", "shelfGrid", "kidsSketchbook",
  "kidsLibrary", "kidsLedges", "kidsAccentPanel", "kidsGalleryPoster",
  "bedroomBedCitrus", "bedroomCitrusDresser", "bedroomCitrusStand", "chairShell", "chairSwivel",
  "deskCitrus", "computerDual", "kidsDisplayShelf", "kidsBookCubby", "kidsSunsetPoster",
  "kidsMoonPoster", "winterGarland", "kidsCottageBed",
  "doorOakPanel", "doorMintGlass", "doorBarnSliding", "curtainRoseTieback", "curtainBlueDrape", "curtainCreamLinen", "lampFloorArc", "lampFloorTripod", "lampFloorPaper", "lampTableMushroom", "lampTableCeramic", "lampTableBanker", "sofaCornerSage",
  "sofaBlueClassic", "sofaRoseTufted", "sofaTanLeather", "sofaCreamCloud", "kitchenFridge", "kitchenRange", "kitchenSinkCabinet", "kitchenMicrowave", "bedroomDoubleBed", "bedroomBedRose", "bedroomBedLilac", "bedroomVanity", "bedroomBench", "bedroomQuiltChest", "bedroomDresser", "bedroomNightstand", "bedroomWardrobe", "bathroomDoubleVanity", "bathroomShowerCabin", "halloweenBatGarland",
  "portraitCat", "japaneseCanvas", "japaneseCanvasLetters",
  "livingAirCon", "officeAc", "officeClockAni", "officeDiploma",
  "officePhotosA", "officePhotosB", "officePictureFrame",
  "officeBoardEmpty", "officeBoardFull", "officeCorkboardA", "officeCorkboardB",
  "officeGlassWall", "officePartition", "officeProjectorScreenAni",
  "officeTvOff", "japaneseDoorAni", "japaneseSlidingDoorAni",
  "livingShelvingA", "livingShelvingB", "japaneseShelf",
  "bathroomBathSpa", "bathroomShowerSpa", "bathroomSpaVanity", "bathroomBotanicalShelf",
  "bathroomLongShelf", "bathroomSmallShelf", "bathroomMirror",
  "bathroomBathWindow", "bathroomHanger", "bathroomHangingTowel",
  "bathroomShowerTap", "bathroomTapShower", "bathroomTapWall",
  "shelfWood", "shelfBlue", "shelfGreen", "officeRack", "officeLongRack",
  "japaneseCloset", "japaneseClosetBase", "japaneseClothesCase",
  "japaneseClosetDrawerClosed", "japaneseClosetDrawerOpen",
  "japaneseClosetDoor1Closed", "japaneseClosetDoor1Open",
  "japaneseClosetDoor2Closed", "japaneseClosetDoor2Open",
  "officeMetallicClosetAni", "officeWoodClosetAni", "bathroomWcFurniture",
  "bathroomBathAni", "bathroomWcAni", "bathroomWcTapAni", "bathroomShowerBin", "bathroomTowelStand",
  "bathroomBathOvalWhite", "bathroomBathOvalSage", "bathroomBathOvalRose", "bathroomBathOvalCharcoal",
  "bathroomBathClawfootCream", "bathroomBathClawfootNavy", "bathroomJacuzziWhite", "bathroomJacuzziSage",
  "chairOfficeMain", "deskOffice", "japaneseSeat", "officeDrawingTable",
  "officeKitchenTable", "officeProjectorStand", "japaneseToriGate",
  "livingSpeaker", "officeCopyMachineDarkAni", "officeCopyMachineWhiteAni",
  "officeDocumentShredderAni", "officePrinterAni", "officeProjectorAni",
  "officeWaterDispenserAni", "officeMedicalKitAni",
  "computerBendedScreen", "computerBendedScreenAni", "computerPcTower",
  "computerPcTowerAni", "computerMacbookOpen", "computerMacbookClosed",
  "computerMacbookAni", "computerWacomTablet",
];
const WALL_FACING_IDS = new Set(WALL_FACING_DECORATION_IDS);

for (const group of DECORATION_ROTATION_GROUPS) {
  for (const id of group) {
    VARIANT_TO_GROUP.set(id, group);
  }
}

export const DECORATION_SCALE_MIN = 0.7;
export const DECORATION_SCALE_MAX = 2.2;
export const WINDOW_SCALE_MAX = 6;
export const RUG_SCALE_MAX = 4.4;
export const DECORATION_SCALE_STEP = 0.1;

export function supportsWallFit(id: string) {
  return isWindowFrame(id) || isCurtainDecorationId(id) || id === 'winterGarland' || id === 'bedroomLoftPanel' || id === 'kidsAccentPanel';
}

// Small props need steps below the furniture minimum. Keep the old limit
// for full-size furniture, toys and beds.
function decorationScaleMin(id?: string) {
  const size = id && getDecorationDefaultPlacementScale(id as CatDecorationId);
  return size ? Math.min(DECORATION_SCALE_MIN, size) : DECORATION_SCALE_MIN;
}

function decorationScaleMax(decorationId?: string): number {
  if (decorationId && supportsWallFit(decorationId)) return WINDOW_SCALE_MAX;
  return decorationId && /carpet|rug/i.test(decorationId) ? RUG_SCALE_MAX : DECORATION_SCALE_MAX;
}

/** Posters use one sprite mirrored horizontally for the opposite isometric wall. */
export const POSTER_WALL_ORIENTATION_COUNT = 2;

export function isCanonicalDecorationStoreId(
  decorationId: CatDecorationId,
): boolean {
  return decorationInventoryId(decorationId) === decorationId;
}

/** A rotated sprite represents one copy of its base item, including in old packs. */
export function decorationInventoryId(id: CatDecorationId): CatDecorationId {
  return VARIANT_TO_GROUP.get(id)?.[0] ?? id;
}

export function getDecorationRotationGroup(
  decorationId: CatDecorationId,
): readonly CatDecorationId[] | undefined {
  return VARIANT_TO_GROUP.get(decorationId);
}

export function canFlipWallDecoration(decorationId: CatDecorationId): boolean {
  return (
    isPosterDecorationId(decorationId) ||
    isWindowDecorationId(decorationId) ||
    isTvDecorationId(decorationId) ||
    WALL_FACING_IDS.has(decorationId) ||
    hasFlippedAnimationFrames(decorationId)
  );
}

/** Posters reuse rotationIndex to store wall side (0 / 1). */
export function usesWallFlipRotation(decorationId: CatDecorationId): boolean {
  return isPosterDecorationId(decorationId);
}

export function canRotateDecoration(decorationId: CatDecorationId): boolean {
  if (usesWallFlipRotation(decorationId)) {
    return true;
  }

  const group = getDecorationRotationGroup(decorationId);
  return group !== undefined && group.length > 1;
}

export function getDecorationRotationCount(
  decorationId: CatDecorationId,
): number {
  if (usesWallFlipRotation(decorationId)) {
    return POSTER_WALL_ORIENTATION_COUNT;
  }

  const group = getDecorationRotationGroup(decorationId);
  return group?.length ?? 0;
}

export function usesStyleVariantMenu(decorationId: CatDecorationId): boolean {
  return isWindowDecorationId(decorationId);
}

export function resolveDecorationPlacement(
  decorationId: string,
  rotationIndex = 0,
): { decorationId: CatDecorationId; rotationIndex: number } | undefined {
  const resolved = resolveCatDecorationId(decorationId);
  if (!resolved) return undefined;

  const group = VARIANT_TO_GROUP.get(resolved);
  if (!group) {
    if (usesWallFlipRotation(resolved)) {
      return {
        decorationId: resolved,
        rotationIndex: Math.max(
          0,
          Math.min(rotationIndex, POSTER_WALL_ORIENTATION_COUNT - 1),
        ),
      };
    }

    return { decorationId: resolved, rotationIndex: 0 };
  }

  const variantIndex = group.indexOf(resolved);
  const canonical = group[0];
  const index =
    resolved !== canonical && variantIndex > 0
      ? variantIndex
      : rotationIndex;

  return {
    decorationId: canonical,
    rotationIndex: Math.max(0, Math.min(index, group.length - 1)),
  };
}

export function getPlacedDecorationSpriteId(
  placed: PlacedDecoration,
): CatDecorationId {
  const group = VARIANT_TO_GROUP.get(placed.decorationId as CatDecorationId);
  if (!group) {
    return placed.decorationId as CatDecorationId;
  }

  const index = placed.rotationIndex ?? 0;
  return group[Math.min(Math.max(index, 0), group.length - 1)];
}

export function clampDecorationScale(scale: number, decorationId?: string): number {
  return (
    Math.round(
      Math.max(
        decorationScaleMin(decorationId),
        Math.min(decorationScaleMax(decorationId), scale),
      ) * 10,
    ) / 10
  );
}

export function getPlacedDecorationScale(placed: PlacedDecoration): number {
  if (typeof placed.scale !== "number" || !Number.isFinite(placed.scale)) {
    return getDecorationDefaultScale(placed.decorationId as CatDecorationId);
  }

  return clampDecorationScale(placed.scale, placed.decorationId);
}

export function canScaleDecorationUp(scale: number, decorationId?: string): boolean {
  return scale + DECORATION_SCALE_STEP <= decorationScaleMax(decorationId) + 0.001;
}

export function canScaleDecorationDown(scale: number, decorationId?: string): boolean {
  return scale - DECORATION_SCALE_STEP >= decorationScaleMin(decorationId) - 0.001;
}

export function scaleDecorationBy(
  scale: number,
  direction: "up" | "down",
  decorationId?: string,
): number {
  const delta =
    direction === "up" ? DECORATION_SCALE_STEP : -DECORATION_SCALE_STEP;
  return clampDecorationScale(scale + delta, decorationId);
}

export function getNextRotationIndex(
  currentIndex: number,
  groupLength: number,
): number {
  return (currentIndex + 1) % groupLength;
}

export function getPlacedDecorationWallFlipped(
  placed: PlacedDecoration,
): boolean {
  const decorationId = placed.decorationId as CatDecorationId;

  if (isPosterDecorationId(decorationId)) {
    return (placed.rotationIndex ?? 0) % 2 === 1;
  }

  if (isRoomDoor(decorationId)) return placed.wallFlipped ?? placed.offset.x < 0;
  return placed.wallFlipped === true;
}

export function getPlacedDecorationDragSize(placed: PlacedDecoration): number {
  const spriteId = getPlacedDecorationSpriteId(placed);
  const base = getDecorationDisplaySize(spriteId);
  return base * getPlacedDecorationScale(placed);
}

export function getPlacedDecorationHitSize(placed: PlacedDecoration): number {
  const spriteId = getPlacedDecorationSpriteId(placed);
  const base = getDecorationHitSize(spriteId);
  return base * getPlacedDecorationScale(placed);
}

export function getDecorationDefaultScale(id: CatDecorationId): number {
  return id === "chairRockingOak" ? 1.4 : 1;
}

/** New placements and store previews match the furniture sized in the reference rooms. */
export function getDecorationDefaultPlacementScale(id: CatDecorationId): number | undefined {
  const measured = (STORE_PLACEMENT_SCALES as Partial<Record<CatDecorationId, number>>)[decorationInventoryId(id)];
  if (measured !== undefined) return measured;
  // Matching modules share a 90 cm worktop.
  if (id.startsWith("kitchenModern") ||
      id === "kitchenWallCabinetSage" || id === "kitchenWallCabinetOak" ||
      id === "kitchenWallCabinetGlass" || id === "kitchenSinkCabinet" ||
      id === "kitchenRange" || id === "kitchenIsland") return 1.1;
  if (id === "bathroomBathAni" || id.startsWith("bathroomBathOval") ||
      id.startsWith("bathroomBathClawfoot") || id.startsWith("bathroomJacuzzi")) return 1.8;
  if (id === "kitchenFridge") return 1.5;
  if (id === "windowOakWide") return 1.6;
  if (id === "lampFloorArc") return 1.8;
  return undefined;
}
