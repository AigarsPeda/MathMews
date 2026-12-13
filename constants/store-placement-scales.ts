import type { CatDecorationId } from "@/constants/cat-decorations";

/** Purchase sizes measured against the shipped room, furniture and cat.
 * These do not replace omitted scale values in existing saves.
 */
export const STORE_PLACEMENT_SCALES = {
  // Match dining-chair backs and dining surfaces to the standing-height doors.
  // These modules share one scale step so the worktops meet exactly.
  kitchenGraphiteOven: 1.8, kitchenGraphiteSink: 1.8, kitchenGraphiteCounter: 1.8,
  kitchenGraphitePantry: 1.8, kitchenGraphiteIsland: 1.8, kitchenBarStoolWire: 1.3, kitchenGraphiteHood: 1.5,
  kitchenLoftRange: 1.8, kitchenLoftSink: 1.8, kitchenLoftPantry: 1.8, kitchenLoftIsland: 1.8,
  kitchenBarStoolLoft: 1.3, lampPendantLoft: 1.5,
  kitchenDiningTable: 1.2, officeKitchenTable: 1.2,
  kitchenBarStoolOak: .8, kitchenBarStoolMetal: .9,
  kitchenChairWindsor: 1.2, kitchenChairMint: 1.2,
  kitchenChairUpholstered: 1.2, kitchenChairBistro: 1.2,
  chairClassicA: 1.2, chairGamingA: 1.2, chairOfficeA: 1.2, chairOfficeMain: 1.2,
  deskOffice: 1.1, deskWoodA: 1.1, officeDrawingTable: 1.4,

  kidsCrib: 1.6, kidsChangingTable: 1.4, chairRockingNursery: 1.4, kidsTeddyShelf: 1.3,
  rugJute: 2, lampCloud: 1, kidsToyChest: 1, kidsBearPoster: 1.5, kidsWickerBasket: 1,
  sofaLilac: 1.5, chairPebble: 1.3, shelfLibrary: 1.7, computerMeadow: 1.3,
  kidsDuskPoster: 1.2, kidsNotesPoster: 1, kidsPencils: 1,
  sofaPoppy: 1.5, tablePoppy: 1.2, deskStudio: 1.5, computerStudio: 1.2, shelfGrid: 1.3,
  kidsLibrary: 1.5, kidsLedges: 1.2, kidsAccentPanel: 1.4, kidsGalleryPoster: 1.4,
  rugSquare: 2.5, kidsSketchbook: 1,
  bedroomBedCitrus: 1.9, bedroomCitrusDresser: 1.3, bedroomCitrusStand: 1.2,
  deskCitrus: 1.4, computerDual: 1.1, chairShell: 1.2, chairSwivel: 1.2,
  kidsBookCubby: 1.4, kidsDisplayShelf: 1.2, kidsSunsetPoster: 1.3, lampTableCube: 1, rugCloud: 2.6,
  kidsCottageBed: 2.2, kidsMoonPoster: .9, kidsTrain: 1, winterTree: 1.4, winterGarland: 1.5,

  // Seating leaves a usable cushion without filling the room.
  sofaLoft: 1.4, chairSling: 1.3, livingDuo: 1.5, livingPouf: 1.3, livingLowTable: 1.5,
  sofaA: 1.3, sofaB: 1.3,
  sofaBlueClassic: 1.3, sofaRoseTufted: 1.3,
  sofaTanLeather: 1.3, sofaCreamCloud: 1.3, sofaCornerSage: 1.3,
  // Keep the low round table below the cushions, with room for a book and cup.
  livingSmallTable: 1, livingTable: 1, sofaPillow: 1.6,
  tableTan: 1.2, tablePink: 1.2, tableBlue: 1.2, tablePurple: 1.2,
  japaneseTable: 1.3, officeProjectorStand: 1.4,
  livingShelvingA: 1.5, livingShelvingB: 1.5, officeClockAni: 2,
  bowlTan: .7, bowlBlue: .7, bowlPurple: .7, bowlPink: .7,
  feedingTile: .7, feedingPebble: .7, lickingPad: .7,
  catTreeTan: 1.6, catTreeBlue: 1.6, catTreePink: 1.6,

  // Tall furniture follows the fridge and human-bed proportions.
  bedroomBedLoft: 1.9, bedroomLoftPanel: 1.4, bedroomLoftStand: 1.4, bedroomOakStool: 1.1,
  chairCove: 1.4, plantOlive: 1.7, lampTableReading: 1,
  bedroomDoubleBed: 1.9, bedroomBedRose: 1.9, bedroomBedLilac: 1.9,
  bedroomWardrobe: 1.6, bedroomNightstand: 1.4, bedroomQuiltChest: 1.2,
  bedroomVanity: 1.4, bedroomRug: 2.3, bedroomBench: 1.2, bedroomDresser: 1.2, japaneseSeat: 2.1,
  japaneseCloset: 1.9, japaneseClosetBase: 1.9, japaneseClothesCase: 1.4,
  japaneseClosetDrawerClosed: 1.1, japaneseClosetDrawerOpen: 1.1,
  japaneseClosetDoor1Closed: 1.4, japaneseClosetDoor1Open: 1.3,
  japaneseClosetDoor2Closed: 1.4, japaneseClosetDoor2Open: 1.3,
  officeMetallicClosetAni: 1.9, officeWoodClosetAni: 1.9,
  officeRack: 1.3, officeLongRack: 1.9, officeWaterDispenserAni: 1.2,
  officeGlassWall: 1.2, officePartition: 1.4,
  officeTrashEmpty: 1.3, officeTrashFull: .8, officeTrashSquare: .7,
  shelfWood: 1.6, shelfBlue: 1.6, shelfGreen: 1.6,
  bathroomBathSpa: 1.8, bathroomShowerSpa: 1.8, bathroomSpaVanity: 1.6,
  bathroomMirrorSpa: 1.4, bathroomLightLedge: 1.5, bathroomBotanicalShelf: 1.3, windowSpa: 1.3,
  bathroomShowerCabin: 1.8, bathroomShowerBin: 2.2, bathroomWcFurniture: 1.2,
  bathroomLaundryHamper: 1.2, bathroomTowelStand: 1.4, bathroomBathWindow: 1.4,
  bathroomShowerFloor: 1.8, bathroomShowerTray: 1.8,
  bathroomShowerTap: 1.7, bathroomTapShower: 2.2,

  // Doors fit beneath the wall top; windows remain smaller than doors.
  doorOakPanel: 1.6, doorMintGlass: 1.6, doorBarnSliding: 1.6,
  japaneseDoorAni: 2.2, japaneseSlidingDoorAni: 2.2,
  windowWhiteClassic: 1.5, windowArched: 1.4,
  windowPlain: 1.5, windowBlinds: 1.5,
  window7A: 1.5, window7B: 1.5, window7C: 1.5,
  window8A: 1.5, window8B: 1.5, window8C: 1.5,
  window11A: 1.5, window11B: 1.5, window11C: 1.5,
  windowJapaneseL: 1.5, windowJapaneseR: 1.5,
  curtainLoft: 1.6, curtainRoseTieback: 1.5, curtainBlueDrape: 1.5, curtainCreamLinen: 1.5,
  japaneseToriGate: 2.2,

  // Floor lights have standing height; table lights fit the small tables.
  lampFloorTripod: 1.8, lampFloorPaper: 1.8, bedroomFloorLamp: 2.1,
  lampTableMushroom: .8, lampTableCeramic: .8, lampTableBanker: .8,
  lavaLampOff: .8, lavaLampAni: .8,
  halloweenGhostLantern: .7,
  bathroomLightGlobe: .8, bathroomLightVanity: 1.4,
  bathroomMirrorBacklit: 1.5, bathroomLightStrip: 1.6,
  plantTallGreen: 1.8, plantTallPink: 1.8,
  plantTallBlue: 1.8, plantTallPurple: 1.8,
  plantB: 1.5, plantPotted: 1.5, japanesePlant: 1.4, japaneseBonsai: .7,

  // Rugs sit beneath seating. The small cloud has a narrow source frame.
  rugBraidedRound: 1.3, rugGeometricTeal: 1.3,
  rugStripedRunner: 1.3, rugFlowerPink: 1.2,
  carpetSmall: 4, carpetClassic: 1.5, carpetRound: 1.8, carpetRed: 1.4,

  // Small electronics belong beside furniture rather than matching its size.
  tvBigOff: 2, officeTvOff: 1.8, officeProjectorScreenAni: 2,
  officeProjectorAni: .7, officePrinterAni: .7, officeHeadset: .7,
  officeCalculator: .7, officeTelephone: 1,
  computerNewKeyboard: .8, computerOldKeyboard: .8,
  consoleAtari: .7, consoleDreamcast: .7, consoleGameboy: .7,
  consoleGameboyAdvance: .7, consoleGamecube: .7,
  consoleNes: .7, consoleNes4: .7, consoleNes4B: .7, consoleN64: .7,
  consoleSwitch: .7, consolePsp: .7, consolePs1: .7, consolePs2: .7,
  consolePs3: .7, consolePs4: .7, consolePs5: .7, consoleSnes: .7,
  consoleSegaGenesis: .7, consoleWii: .7,
  consoleXbox: .7, consoleXbox360: .7, consoleXboxX: .7,

  // Tabletop supplies stay smaller than their table or shelf.
  booksPile: .7, booksNotebooks: .7,
  officeBlueprint: .7, officePencilHolder: .7,
  officeRolledPapers: .7, officeRuler: .7, officeWhiteboardEraser: .7,
  officeStickyNote1: .7, officeStickyNote2: .7, officeStickyNote3: .7,
  officeStickyNote4: .7, officeStickyNote5: .7, officeStickyNote6: .7,
  officeStickyNoteBlue: .7, officeStickyNoteGreen: .7, officeStickyNotePink: .7, officeStickyNoteRed: .7,
  japaneseCandle: 1, japaneseBaseCup: .8, japaneseCup: .7, japaneseTea: .7,
  bathroomSoapGreen: .7, bathroomSoapRed: .7, bathroomSoapYellow: .7,
  bathroomTissues: .7, bathroomToiletPaper: .7,
  bathroomTowelBlue: .7, bathroomTowelGreen: .7, bathroomTowelRed: .7,
  bathroomSmallShelf: .9, bathroomLongShelf: 1.2, bathroomMirror: 2.2,
  bathroomDoubleVanity: 1.2, bathroomWcTapAni: 1.6, bathroomHanger: 2.2,
} as const satisfies Partial<Record<CatDecorationId, number>>;
