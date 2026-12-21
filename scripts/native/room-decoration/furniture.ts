import { bounds as floorBounds, fits as fitsFloor, MIN, MAX, type Item as FloorPiece } from '@/utils/room-floor-layout';
export { MIN, MAX };
const SCALE = .6;
const unit = { width: 1.84, depth: 1.12, scale: SCALE };
export const parts = {
  counter: { model: 'kitchenModernCounterSage', ...unit, height: 1.23 },
  oven: { model: 'kitchenModernInductionWhite', ...unit, height: 1.25 },
  sink: { model: 'kitchenModernSinkSage', ...unit, height: 1.71 },
  fridge: { model: 'kitchenModernFridgeSage', width: 1.24, depth: 1.12, height: 2.64, scale: SCALE },
  table: { model: 'kitchenDiningTable', width: 1.9, depth: 1.9, height: 1.31, scale: SCALE },
  chair: { model: 'kitchenChairMint', width: .74, depth: .74, height: 1.35, scale: SCALE },
  plant: { model: 'plantPotted', width: 1.24, depth: 1.24, height: 1.36, scale: .51 },
} as const;
export type Kind = keyof typeof parts;
export type Position = { x: number; z: number };
export type Item = Position & { id: number; kind: Kind; turn: number };
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export const modular = (kind: Kind) => kind === 'counter' || kind === 'sink' || kind === 'oven' || kind === 'fridge';

export function floorPiece(item: Item): FloorPiece {
  const part = parts[item.kind];
  return { ...item, width: part.width * part.scale, depth: part.depth * part.scale, modular: modular(item.kind) };
}

export function bounds(item: Item) {
  const part = parts[item.kind];
  return { ...floorBounds(floorPiece(item)), h: part.height * part.scale };
}

export function fits(item: Item, items: Item[]) {
  return fitsFloor(floorPiece(item), items.map(floorPiece));
}
