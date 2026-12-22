// Authored food variants are shared by the renderer and the gallery in every locale.
const foods = {
  // Reading a fraction shows what is left. Building a fraction starts with a whole food.
  remainingPizza: ['easy-fractions-explore-5-1', 'easy-fractions-expedition-5-1'],
  remainingCake: ['easy-fractions-explore-5-2', 'easy-fractions-explore-10-1', 'easy-fractions-lesson-5-boss-3'],
  remainingChocolate: ['easy-fractions-explore-5-4'],
  pizza: ['easy-fractions-parts-2', 'easy-fractions-explore-4-2', 'easy-fractions-explore-10-2', 'easy-fractions-lesson-2-boss-1'],
  cake: ['easy-fractions-parts-4', 'easy-fractions-lesson-3-boss-1', 'easy-fractions-lesson-4-boss-2'],
  chocolate: ['easy-fractions-pictures-1', 'easy-fractions-explore-3-1', 'medium-fractions-explore-4-1'],
  olive: ['easy-fractions-lesson-1-challenge-1'],
  tomato: ['easy-fractions-lesson-5-boss-1'],
  cookie: ['easy-fractions-lesson-1-boss-3'],
  garden: ['medium-fractions-value-1', 'medium-fractions-lesson-2-boss-3'],
  cocoa: ['easy-easy-fractions-explore-10-path-review-2'],
};
type Food = keyof typeof foods | 'neutral';
const foodsById = new Map<string, Food>();
for (const name of Object.keys(foods) as (keyof typeof foods)[]) {
  for (const suffix of foods[name]) foodsById.set('v2-' + suffix, name);
}
export const foodFor = (id: string): Food => foodsById.get(id) ?? 'neutral';

// The capacity model uses "cup" for both glasses and mugs.
const glasses = new Set([
  'v2-easy-capacity-lesson-8-6', 'v2-easy-capacity-lesson-8-7', 'v2-easy-capacity-lesson-8-8',
  'v2-easy-capacity-lesson-9-10', 'v2-easy-capacity-lesson-10-3', 'v2-medium-capacity-lesson-5-7',
]);
export const usesGlass = (id: string) => glasses.has(id);

// These are direct exchanges. Judge questions about bundling use the original mat.
const splitTenths = new Set(['v2-medium-fractions-explore-9-4', 'v2-medium-fractions-lesson-9-boss-3']);
export const usesSplitTenth = (id: string) => splitTenths.has(id);

// Only these stories ask about two collections. Number-card claims still need their signs.
export function comparisonFor(id: string) {
  if (id === 'v2-easy-numbers-tens-4') return 'sameBooks';
  if (id === 'v2-easy-numbers-lesson-2-boss-2') return 'sameLeaves';
}
