import { CAT_PET_BED_IDS, HUMAN_BED_IDS, isCatPetBedId, type CatBedId } from '@/constants/cat-beds';
import type { CatDecorationId } from '@/constants/cat-decorations';
import type { StorePackItem } from '@/constants/store-packs';
import type { houseFurnitureInventory } from './room-edit';
import { getStoreCoinPrice } from '@/utils/store-catalog';

// Receipt IDs and saved placements remain independent. Only the shop groups
// copies. The brass kitchen has different fittings, including a double sink,
// a range hood and a fridge dispenser. Shelving has no such differences.
const families: readonly (readonly CatDecorationId[])[] = [
  ...(['Counter', 'Sink', 'WallCabinet', 'Fridge', 'Island', 'Induction'] as const).map(piece =>
    [`kitchenModern${piece}Navy`, `kitchenModern${piece}White`, `kitchenModern${piece}Charcoal`] as const),
  ...(['Shelf', 'FloorShelf'] as const).map(piece =>
    [`kitchenModern${piece}Sage`, `kitchenModern${piece}White`, `kitchenModern${piece}Navy`, `kitchenModern${piece}Charcoal`] as const),
  ['yarnRed','yarnBlue'],
  ['bathroomSoapGreen','bathroomSoapRed','bathroomSoapYellow'],
  ['officeStickyNote1','officeStickyNote2','officeStickyNote3','officeStickyNote4','officeStickyNote5',
    'officeStickyNote6','officeStickyNoteBlue','officeStickyNoteGreen','officeStickyNotePink','officeStickyNoteRed'],
  ['curtainBlueDrape','curtainRoseTieback'],
  ['wallSpotCylinderBlack','wallSpotCylinderWhite'],
  ['wallSpotBarOak','wallSpotBarChrome'],
  ['wallSpotBellBrass','wallSpotBellRose'],
  ['bathroomBathOvalWhite','bathroomBathOvalSage','bathroomBathOvalRose','bathroomBathOvalCharcoal'],
  ['bathroomJacuzziWhite','bathroomJacuzziSage'],
  ['bathroomTowelBlue','bathroomTowelGreen','bathroomTowelRed'],
  ['officeCopyMachineDarkAni','officeCopyMachineWhiteAni'],
  ['plantSmall','plantA','plantB','plantE','plantPotted'],
  ['plantCactusA','plantCactusB'],
  ['plantTallGreen','plantTallPink','plantTallPurple','plantTallBlue'],
  ['bowlTan','bowlPink','bowlBlue','bowlPurple'],
  ['catTreeTan','catTreeBlue','catTreePink'],
  ['booksRingBinderBlue','booksRingBinderDark','booksRingBinderGreen','booksRingBinderOrange','booksRingBinderRed','booksRingBinderYellow'],
];

const byId = new Map<string, readonly CatDecorationId[]>();
for (const family of families) for (const id of family) byId.set(id, family);

export function modelCopies(id: CatDecorationId) {
  return byId.get(id) ?? [id];
}

type Inventory = ReturnType<typeof houseFurnitureInventory>;

function cheapest<T extends string>(kind: 'decoration' | 'bed', variants: readonly T[]) {
  const cost = (key: T) => getStoreCoinPrice(kind, key) ?? Infinity;
  return variants.reduce((best, key) => cost(key) < cost(best) ? key : best);
}

export function bedStoreRows(owned: readonly CatBedId[], equipped: CatBedId | undefined, ownedOnly: boolean) {
  const bed = equipped && isCatPetBedId(equipped) ? equipped : owned.find(isCatPetBedId) ?? cheapest('bed', CAT_PET_BED_IDS);
  return [bed, ...HUMAN_BED_IDS].filter(id => !ownedOnly || owned.includes(id));
}

/** Offer one card per model. Keep discounts on old IDs available at checkout. */
export function furnitureStoreRows(ids: readonly CatDecorationId[], inventory: Inventory, ownedOnly: boolean) {
  const seen = new Set<string>();
  const result: CatDecorationId[] = [];
  for (const id of ids) {
    const family = modelCopies(id);
    if (seen.has(family[0])) continue;
    seen.add(family[0]);
    if (ownedOnly && !family.some(key => inventory.has('decoration:' + key))) continue;
    const offer = cheapest('decoration', family);
    // When the price is the same, preview the actual finish already in storage.
    const spare = family.find(key => (inventory.get('decoration:' + key)?.count ?? 0) > 0);
    result.push(spare && getStoreCoinPrice('decoration', spare) === getStoreCoinPrice('decoration', offer) ? spare : offer);
  }
  return result;
}

export function modelStock(id: CatDecorationId, inventory: Inventory) {
  let owned = false, count = 0, spare: CatDecorationId | undefined;
  const rooms = new Map<string, number>();
  for (const key of modelCopies(id)) {
    const item = inventory.get('decoration:' + key);
    if (!item) continue;
    owned = true;
    if (item.count > 0 && (!spare || key === id)) spare = key;
    count += item.count;
    for (const [room, amount] of item.rooms) rooms.set(room, (rooms.get(room) ?? 0) + amount);
  }
  return { owned, count, rooms, spare };
}

/** A collection still delivers every physical copy on its original receipt. */
export function packModelRows(items: readonly StorePackItem[]) {
  const rows = new Map<string, StorePackItem>();
  for (const item of items) {
    const key = item.kind + ':' + (item.kind === 'decoration' ? byId.get(item.itemId)?.[0] ?? item.itemId : item.itemId);
    const previous = rows.get(key);
    if (previous) previous.count = (previous.count ?? 1) + (item.count ?? 1);
    else rows.set(key, { ...item });
  }
  return [...rows.values()];
}
