import layouts from '@/data/room-packs.json';
import prices from '@/data/store-prices.json';

export const ROOM_PACK_IDS = ['suiteModern', 'suiteCitrusKids', 'suitePoppyKids', 'suiteLilacKids', 'suiteNursery', 'suiteModernBath', 'suiteGraphiteKitchen', 'suiteModernKitchen', 'suiteModernBedroom', 'suiteLiving', 'suiteKitchen', 'suiteBedroom', 'suiteBath', 'suiteOffice', 'suiteKids', 'suiteChristmas', 'suiteCamp', 'suiteParty', 'suiteCatPark', 'suiteCafe', 'suiteClinic', 'suiteSpace', 'suiteArt'] as const;
export type RoomPackId = (typeof ROOM_PACK_IDS)[number];

export type StorePackItem = { kind: 'decoration' | 'bed' | 'toy' | 'room'; itemId: string; count?: number };
export type StorePack = { id: StorePackId; roomPack?: RoomPackId; coinPrice: number; singlesTotal: number; items: readonly StorePackItem[] };

export const STORE_PACK_IDS = ['bathroom', 'kitchen', 'office', 'gameCorner', 'japanese', 'livingRoom', 'bedroom', 'plantsWindows', 'catCorner', 'seasonal', ...ROOM_PACK_IDS] as const;
export type StorePackId = (typeof STORE_PACK_IDS)[number];

function packItems(kind: StorePackItem['kind'], ids: readonly string[]): StorePackItem[] {
  return ids.map(itemId => ({ kind, itemId }));
}

// Window and solid-wall variants are both owned, wherever the pack is applied.
export function roomPackWallDecor(id: RoomPackId) {
  const layout = layouts[id];
  return 'wallDecor' in layout ? layout.wallDecor : [];
}

// Derive the receipt contents from the exact layout used for the preview.
// Keep the original collection IDs and prices stable for receipt replay.
function roomPack(id: RoomPackId): StorePack {
  const layout = layouts[id];
  const contents = new Map<string, StorePackItem>();
  function include(kind: StorePackItem['kind'], itemId: string) {
    const key = kind + ':' + itemId;
    const existing = contents.get(key);
    if (existing) existing.count = (existing.count ?? 1) + 1;
    else contents.set(key, { kind, itemId });
  }
  include('room', layout.wall);
  include('room', layout.floor);
  for (const item of layout.items) include('toy' in item && item.toy ? 'toy' : 'decoration', item.id);
  for (const item of roomPackWallDecor(id)) include('decoration', item.id);
  const items = [...contents.values()];
  const singlesTotal = items.reduce((total, { kind, itemId, count = 1 }) =>
    total + (prices[kind] as Record<string, number>)[itemId] * count, 0);
  // An existing bundle can gain items while keeping its published price.
  const coinPrice = 'coinPrice' in layout ? layout.coinPrice : Math.round(singlesTotal * .6 / 5) * 5;
  return { id, roomPack: id, coinPrice, singlesTotal, items };
}

export const STORE_PACKS: readonly StorePack[] = [
  { id: 'bathroom', coinPrice: 680, singlesTotal: 1128, items: packItems('decoration', [
    'bathroomBathCarpet', 'bathroomBathWindow', 'bathroomDuck', 'bathroomHanger',
    'bathroomHangingTowel', 'bathroomLongShelf', 'bathroomMirror', 'bathroomShowerBin',
    'bathroomShowerFloor', 'bathroomShowerTap', 'bathroomShowerTray', 'bathroomSmallShelf',
    'bathroomSoapGreen', 'bathroomSoapRed', 'bathroomSoapYellow', 'bathroomTapShower',
    'bathroomTapWall', 'bathroomTissues', 'bathroomToiletPaper', 'bathroomTowelBlue',
    'bathroomTowelGreen', 'bathroomTowelRed', 'bathroomWcFurniture', 'bathroomBathAni',
    'bathroomWcAni', 'bathroomWcTapAni', 'bathroomDoubleVanity', 'bathroomShowerCabin',
    'bathroomLaundryHamper', 'bathroomTowelStand', 'bathroomBathOvalWhite', 'bathroomBathOvalSage',
    'bathroomBathOvalRose', 'bathroomBathOvalCharcoal', 'bathroomBathClawfootCream',
    'bathroomBathClawfootNavy', 'bathroomJacuzziWhite', 'bathroomJacuzziSage', 'bathroomLightGlobe',
    'bathroomLightVanity', 'bathroomMirrorBacklit', 'bathroomLightStrip',
  ]) },
  { id: 'kitchen', coinPrice: 760, singlesTotal: 1264, items: packItems('decoration', [
    'kitchenFridge', 'kitchenRange', 'kitchenSinkCabinet', 'kitchenMicrowave',
    'kitchenWallCabinetSage', 'kitchenWallCabinetOak', 'kitchenWallCabinetGlass', 'kitchenIsland',
    'kitchenModernCounterWhite', 'kitchenModernCounterSage', 'kitchenModernCounterNavy',
    'kitchenModernCounterCharcoal', 'kitchenModernInductionWhite', 'kitchenModernInductionSage',
    'kitchenModernInductionNavy', 'kitchenModernInductionCharcoal', 'kitchenModernWallCabinetWhite',
    'kitchenModernWallCabinetSage', 'kitchenModernWallCabinetNavy',
    'kitchenModernWallCabinetCharcoal', 'kitchenModernShelfWhite', 'kitchenModernShelfSage',
    'kitchenModernShelfNavy', 'kitchenModernShelfCharcoal', 'kitchenModernFridgeWhite',
    'kitchenModernFridgeSage', 'kitchenModernFridgeNavy', 'kitchenModernFridgeCharcoal',
    'kitchenModernIslandWhite', 'kitchenModernIslandSage', 'kitchenModernIslandNavy',
    'kitchenModernIslandCharcoal', 'kitchenBarStoolOak', 'kitchenBarStoolMetal',
    'kitchenBarStoolVelvet', 'kitchenMixerStand', 'kitchenMixerHand', 'kitchenChairWindsor',
    'kitchenChairMint', 'kitchenChairUpholstered', 'kitchenChairBistro', 'kitchenModernSinkWhite',
    'kitchenModernSinkSage', 'kitchenModernSinkNavy', 'kitchenModernSinkCharcoal',
    'kitchenModernFloorShelfWhite', 'kitchenModernFloorShelfSage', 'kitchenModernFloorShelfNavy',
    'kitchenModernFloorShelfCharcoal',
  ]) },
  { id: 'office', coinPrice: 1240, singlesTotal: 2060, items: packItems('decoration', [
    'deskWoodA', 'deskWoodB', 'deskOffice', 'officeAc', 'officeBlueprint', 'officeBoardEmpty',
    'officeBoardFull', 'officeCalculator', 'officeCartonBox', 'officeCorkboardA',
    'officeCorkboardB', 'officeDiploma', 'officeDrawingTable', 'officeFireExtinguisher',
    'officeGlassWall', 'officeHeadset', 'officeKitchenTable', 'officeLongRack', 'officePaper1',
    'officePaper2', 'officePaper3', 'officePaper4', 'officePaper5', 'officePaper6',
    'officePartition', 'officePencilHolder', 'officePhotosA', 'officePhotosB', 'officePictureFrame',
    'officeProjectorStand', 'officeRack', 'officeRolledPapers', 'officeRuler', 'officeRumbaRobot',
    'officeStickyNote1', 'officeStickyNote2', 'officeStickyNote3', 'officeStickyNote4',
    'officeStickyNote5', 'officeStickyNote6', 'officeStickyNoteBlue', 'officeStickyNoteGreen',
    'officeStickyNotePink', 'officeStickyNoteRed', 'officeTelephone', 'officeTrashEmpty',
    'officeTrashFull', 'officeTrashSquare', 'officeTvOff', 'officeWhiteBox',
    'officeWhiteboardEraser', 'officeClockAni', 'officeCopyMachineDarkAni',
    'officeCopyMachineWhiteAni', 'officeDocumentShredderAni', 'officeMedicalKitAni',
    'officeMetallicClosetAni', 'officePrinterAni', 'officeProjectorAni', 'officeProjectorScreenAni',
    'officeWaterDispenserAni', 'officeWoodClosetAni', 'booksBookGreen', 'booksNotebooks',
    'booksRingBinderBlue', 'booksRingBinderDark', 'booksRingBinderGreen', 'booksRingBinderOrange',
    'booksRingBinderRed', 'booksRingBinderYellow',
  ]) },
  { id: 'gameCorner', coinPrice: 580, singlesTotal: 962, items: packItems('decoration', [
    'computerBendedScreen', 'computerNewImacA', 'computerNewImacB', 'computerNewKeyboard',
    'computerOldImacA', 'computerOldImacB', 'computerOldKeyboard', 'computerOldPcA',
    'computerOldPcB', 'computerPcTower', 'computerRotationScreenA', 'computerRotationScreenB',
    'computerRotationScreenC', 'computerVerticalScreen', 'computerWacomTablet',
    'computerMacbookClosed', 'computerMacbookOpen', 'consoleAtari', 'consoleDreamcast',
    'consoleGameboy', 'consoleGameboyAdvance', 'consoleGamecube', 'consoleNes', 'consoleNes4',
    'consoleNes4B', 'consoleN64', 'consoleSwitch', 'consolePsp', 'consolePs1', 'consolePs2',
    'consolePs3', 'consolePs4', 'consolePs5', 'consoleSnes', 'consoleSegaGenesis', 'consoleWii',
    'consoleXbox', 'consoleXbox360', 'consoleXboxX', 'computerBendedScreenAni',
    'computerMacbookAni', 'computerPcTowerAni',
  ]) },
  { id: 'japanese', coinPrice: 510, singlesTotal: 844, items: packItems('decoration', [
    'japaneseBonsai', 'japaneseCandle', 'japaneseCartonBox', 'japaneseClothesCase',
    'japaneseCanvas', 'japaneseCanvasLetters', 'japaneseLamp', 'japanesePlant', 'japaneseSeat',
    'japaneseShelf', 'japaneseTable', 'japaneseToriGate', 'japaneseBaseCup', 'japaneseCup',
    'japaneseDish', 'japaneseTea', 'japaneseVase', 'japaneseCloset', 'japaneseClosetBase',
    'japaneseClosetDrawerClosed', 'japaneseClosetDrawerOpen', 'japaneseClosetDoor1Closed',
    'japaneseClosetDoor1Open', 'japaneseClosetDoor2Closed', 'japaneseClosetDoor2Open',
    'japaneseDoorAni', 'japaneseSlidingDoorAni',
  ]) },
  { id: 'livingRoom', coinPrice: 490, singlesTotal: 810, items: packItems('decoration', [
    'carpetTile', 'carpetSmall', 'carpetClassic', 'carpetRound', 'carpetRed', 'lavaLampOff',
    'livingAirCon', 'livingBook', 'livingSmallTable', 'livingTable', 'livingShelvingA',
    'livingShelvingB', 'poster1', 'poster2', 'poster3', 'poster4', 'poster5', 'poster16',
    'poster17', 'posterMap', 'posterFire', 'posterMedical', 'sofaA', 'sofaB', 'sofaPillow',
    'tvBigOff', 'tvBigAniA', 'tvBigAniB', 'tvDvdAni', 'lavaLampAni', 'sofaBlueClassic',
    'sofaRoseTufted', 'sofaTanLeather', 'sofaCreamCloud', 'rugGeometricTeal', 'rugStripedRunner',
    'lampFloorArc', 'lampFloorTripod', 'lampFloorPaper', 'lampTableCeramic', 'lampTableBanker',
    'curtainRoseTieback', 'curtainBlueDrape', 'curtainCreamLinen', 'sofaCornerSage',
    'livingFireplaceCream',
  ]) },
  { id: 'bedroom', coinPrice: 120, singlesTotal: 201, items: packItems('decoration', [
    'bedroomDoubleBed', 'bedroomDresser', 'bedroomNightstand', 'bedroomWardrobe',
    'bedroomFloorLamp', 'bedroomBedRose', 'bedroomBedLilac', 'bedroomVanity', 'bedroomBench',
    'bedroomQuiltChest', 'bedroomSlippers', 'bedroomRug',
  ]) },
  { id: 'plantsWindows', coinPrice: 360, singlesTotal: 608, items: packItems('decoration', [
    'plantSmall', 'plantA', 'plantB', 'plantE', 'plantCactusA', 'plantCactusB', 'plantSunflower',
    'plantPotted', 'plantTallGreen', 'plantTallPink', 'plantTallBlue', 'plantTallPurple',
    'windowPlain', 'windowBlinds', 'window7A', 'window7B', 'window7C', 'window8A', 'window8B',
    'window8C', 'window11A', 'window11B', 'window11C', 'windowJapaneseL', 'windowJapaneseR',
    'windowWhiteClassic', 'windowOakWide', 'windowArched', 'windowRoundPorthole',
  ]) },
  { id: 'catCorner', coinPrice: 310, singlesTotal: 520, items: [
    ...packItems('decoration', [
      'catTreeTan', 'catTreeBlue', 'catTreePink', 'portraitCat', 'bowlTan', 'bowlBlue',
      'bowlPurple', 'bowlPink', 'feedingTile', 'feedingPebble', 'foodTrailTray', 'kibbleDispenser',
      'lickingPad', 'yarnRed', 'yarnBlue', 'foodBag', 'cleaningRobot',
    ]),
    ...packItems('bed', [
      'green', 'blue', 'red', 'pink', 'purple', 'houseA', 'houseB', 'houseC', 'houseD', 'houseE',
      'houseF', 'houseG',
    ]),
    ...packItems('toy', [
      'blueBall', 'pinkBall', 'mouse', 'scratchPostGreen', 'scratchPostBlue', 'scratchPostPurple',
      'scratchPostRed',
    ]),
  ] },
  { id: 'seasonal', coinPrice: 30, singlesTotal: 54, items: packItems('decoration', [
    'halloweenPumpkin', 'halloweenGhostLantern', 'halloweenBatGarland', 'halloweenWitchHat',
    'halloweenCauldron',
  ]) },
  ...ROOM_PACK_IDS.map(roomPack),
];

export const getStorePack = (id: string) => STORE_PACKS.find(pack => pack.id === id);
