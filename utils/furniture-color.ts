import surfaces from '@/constants/furniture-colors.json';
import type { PlacedDecoration } from '@/types/game';

// Palette values are sRGB, matching the UI and the original cabinet finishes.
export const FURNITURE_COLORS = {
  ivory: '#F0E9DF', oak: '#DEA970', walnut: '#84543D', clay: '#C66748', honey: '#EDB849',
  sage: '#99A46F', mist: '#83BAAF', sky: '#8EBBCB', navy: '#344B63', lilac: '#AE99CC',
  rose: '#E997A0', charcoal: '#454A4A',
} as const;
export type FurnitureColor = keyof typeof FURNITURE_COLORS;

type Surface = { tint: number[]; slots: (string | (string | number)[])[] };
const editable: Record<string, Surface[]> = surfaces;
export function furnitureSurfaces(model: string) {
  return Object.prototype.hasOwnProperty.call(editable, model) ? editable[model] : undefined;
}

export function normalizeFurnitureColor(model: string, color: unknown): FurnitureColor | undefined {
  return typeof color === 'string' && Object.prototype.hasOwnProperty.call(FURNITURE_COLORS, color) && furnitureSurfaces(model)
    ? color as FurnitureColor : undefined;
}

export function paintDecoration(item: PlacedDecoration, color?: FurnitureColor): PlacedDecoration {
  if (color !== undefined && !normalizeFurnitureColor(item.decorationId, color)) return item;
  return color === item.furnitureColor ? item : { ...item, furnitureColor: color };
}

export function linearFurnitureColor(color: FurnitureColor) {
  const hex = FURNITURE_COLORS[color];
  return [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });
}
