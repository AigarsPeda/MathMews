import { MODERN_KITCHEN_DECORATION_CATALOG } from "@/constants/modern-kitchen";

type ImageEntry = { source: number; displaySize: number };

export const KITCHEN_CHAIR_DECORATION_CATALOG = {
  kitchenChairWindsor: { source: require("@/assets/3d/decoration/kitchenChairWindsor.png"), displaySize: 48 },
  kitchenChairMint: { source: require("@/assets/3d/decoration/kitchenChairMint.png"), displaySize: 48 },
  kitchenChairUpholstered: { source: require("@/assets/3d/decoration/kitchenChairUpholstered.png"), displaySize: 48 },
  kitchenChairBistro: { source: require("@/assets/3d/decoration/kitchenChairBistro.png"), displaySize: 48 },
} as const satisfies Record<string, ImageEntry>;

export const KITCHEN_ADDITION_DECORATION_CATALOG = {
  ...MODERN_KITCHEN_DECORATION_CATALOG,
  kitchenGraphiteOven: { source: require("@/assets/3d/decoration/kitchenGraphiteOven.png"), displaySize: 76.707461 },
  kitchenGraphiteSink: { source: require("@/assets/3d/decoration/kitchenGraphiteSink.png"), displaySize: 57.222118 },
  kitchenGraphiteCounter: { source: require("@/assets/3d/decoration/kitchenGraphiteCounter.png"), displaySize: 76.503486 },
  kitchenGraphitePantry: { source: require("@/assets/3d/decoration/kitchenGraphitePantry.png"), displaySize: 76.707461 },
  kitchenGraphiteIsland: { source: require("@/assets/3d/decoration/kitchenGraphiteIsland.png"), displaySize: 65.152367 },
  kitchenBarStoolWire: { source: require("@/assets/3d/decoration/kitchenBarStoolWire.png"), displaySize: 33.449022 },
  kitchenGraphiteHood: { source: require("@/assets/3d/decoration/kitchenGraphiteHood.png"), displaySize: 39.202886 },
  kitchenEspresso: { source: require("@/assets/3d/decoration/kitchenEspresso.png"), displaySize: 43.023077 },
  kitchenCupTray: { source: require("@/assets/3d/decoration/kitchenCupTray.png"), displaySize: 38.422827 },
  kitchenCanisters: { source: require("@/assets/3d/decoration/kitchenCanisters.png"), displaySize: 20.644309 },
  kitchenWireBasket: { source: require("@/assets/3d/decoration/kitchenWireBasket.png"), displaySize: 36.668604 },
  kitchenThermos: { source: require("@/assets/3d/decoration/kitchenThermos.png"), displaySize: 33.711937 },
  kitchenLoftRange: { source: require("@/assets/3d/decoration/kitchenLoftRange.png"), displaySize: 78.261291 },
  kitchenLoftSink: { source: require("@/assets/3d/decoration/kitchenLoftSink.png"), displaySize: 79.32126 },
  kitchenLoftPantry: { source: require("@/assets/3d/decoration/kitchenLoftPantry.png"), displaySize: 79.472685 },
  kitchenLoftIsland: { source: require("@/assets/3d/decoration/kitchenLoftIsland.png"), displaySize: 68.280431 },
  kitchenBarStoolLoft: { source: require("@/assets/3d/decoration/kitchenBarStoolLoft.png"), displaySize: 38.965123 },
  kitchenLoftUtensils: { source: require("@/assets/3d/decoration/kitchenLoftUtensils.png"), displaySize: 28.931583 },
  kitchenLoftJar: { source: require("@/assets/3d/decoration/kitchenLoftJar.png"), displaySize: 14.515388 },
  kitchenWallCabinetSage: { source: require("@/assets/3d/decoration/kitchenWallCabinetSage.png"), displaySize: 72 },
  kitchenWallCabinetOak: { source: require("@/assets/3d/decoration/kitchenWallCabinetOak.png"), displaySize: 72 },
  kitchenWallCabinetGlass: { source: require("@/assets/3d/decoration/kitchenWallCabinetGlass.png"), displaySize: 72 },
  kitchenIsland: { source: require("@/assets/3d/decoration/kitchenIsland.png"), displaySize: 88 },
  kitchenBarStoolOak: { source: require("@/assets/3d/decoration/kitchenBarStoolOak.png"), displaySize: 48 },
  kitchenBarStoolMetal: { source: require("@/assets/3d/decoration/kitchenBarStoolMetal.png"), displaySize: 48 },
  kitchenBarStoolVelvet: { source: require("@/assets/3d/decoration/kitchenBarStoolVelvet.png"), displaySize: 48 },
  kitchenMixerStand: { source: require("@/assets/3d/decoration/kitchenMixerStand.png"), displaySize: 32 },
  kitchenMixerHand: { source: require("@/assets/3d/decoration/kitchenMixerHand.png"), displaySize: 28 },
  ...KITCHEN_CHAIR_DECORATION_CATALOG,
} as const satisfies Record<string, ImageEntry>;

/** Counter stools also belong in the general Chairs section. */
export const KITCHEN_SEATING_DECORATION_CATALOG = {
  ...KITCHEN_CHAIR_DECORATION_CATALOG,
  kitchenBarStoolWire: KITCHEN_ADDITION_DECORATION_CATALOG.kitchenBarStoolWire,
  kitchenBarStoolLoft: KITCHEN_ADDITION_DECORATION_CATALOG.kitchenBarStoolLoft,
  kitchenBarStoolOak: KITCHEN_ADDITION_DECORATION_CATALOG.kitchenBarStoolOak,
  kitchenBarStoolMetal: KITCHEN_ADDITION_DECORATION_CATALOG.kitchenBarStoolMetal,
  kitchenBarStoolVelvet: KITCHEN_ADDITION_DECORATION_CATALOG.kitchenBarStoolVelvet,
} as const satisfies Record<string, ImageEntry>;

