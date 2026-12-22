import type { PuzzleArt } from '../kit/PuzzleArt';
import { CakeSlice, CocoaSlice, CookieSlice, GardenSlice, OliveSlice, PlainSlice, PizzaSlice, RemainingPizzaSlice, TomatoSlice } from './objects';
import { comparisonFor, foodFor, usesGlass, usesSplitTenth } from '@/utils/puzzle-visuals';
import { CompareBooks, CompareLeaves } from './EqualGroups';
import { SplitTenth } from './SplitTenth';

const neutral: PuzzleArt = { Slice: PlainSlice };

function remaining(remainingFood: NonNullable<PuzzleArt['remainingFood']>, Food: PuzzleArt['Slice']): PuzzleArt {
  function Slice(props: React.ComponentProps<typeof Food>) {
    return props.filled ? <Food {...props} /> : <PlainSlice {...props} />;
  }
  return { Slice, remainingFood };
}
const skins: Record<ReturnType<typeof foodFor>, PuzzleArt> = {
  remainingPizza: remaining('remainingPizza', RemainingPizzaSlice),
  remainingCake: remaining('remainingCake', CakeSlice),
  remainingChocolate: remaining('remainingChocolate', CocoaSlice),
  neutral, pizza: { Slice: PizzaSlice }, cake: { Slice: CakeSlice }, chocolate: { ...neutral, chocolate: true },
  olive: { Slice: OliveSlice }, tomato: { Slice: TomatoSlice },
  cookie: { Slice: CookieSlice }, garden: { Slice: GardenSlice }, cocoa: { Slice: CocoaSlice },
};
export function artFor(id: string): PuzzleArt {
  const skin = skins[foodFor(id)];
  const question = comparisonFor(id);
  if (question) return { ...skin, equalGroups: { question, Picture: question === 'sameBooks' ? CompareBooks : CompareLeaves } };
  if (usesSplitTenth(id)) return { ...skin, SplitTenth };
  if (usesGlass(id)) return { ...skin, portionGlass: true };
  return skin;
}
