import type { ComponentType } from 'react';
import type { PuzzleObject } from '@/types/puzzle-object';
import { Ball, Cookie, Mouse, Purse } from './objects';
import { Apple, Balloon, Bear, Book, Carriage, Cent, Chair, Cup, Cupcake, Euro, Guest, Leaf, Parcel, Plant, Ribbon, Shell, Star, Token, WaterBottle } from './illustrations';

export type ShopItem = 'apple' | 'cookie' | 'book' | 'plant' | 'balloon' | 'cupcake';
export type DiagramIconName = PuzzleObject | ShopItem | 'cat' | 'toy' | 'bottle' | 'cup' | 'bag' | 'euro' | 'cent';
export type DiagramIconTone = 'primary' | 'secondary';

type Icon = ComponentType<{ tone: DiagramIconTone; index?: number }>;
export const icons: Record<Exclude<DiagramIconName, 'cat'>, Icon> = {
  toy: Bear, cup: Cup, bottle: WaterBottle, carriage: Carriage, euro: Euro, cent: Cent,
  ball: Ball, mouse: Mouse, cookie: Cookie, bag: Purse, leaf: Leaf, star: Star, book: Book,
  shell: Shell, chair: Chair, guest: Guest, ribbon: Ribbon, coin: Token, box: Parcel, parcel: Parcel,
  plant: Plant, planting_tile: Plant, apple: Apple, balloon: Balloon, cupcake: Cupcake,
};
