import { applyQuantityPath } from './quantity-path.mjs';
import { EASY_CAPACITY } from './capacity-easy.mjs';
import { MEDIUM_CAPACITY } from './capacity-medium.mjs';
import { HARD_CAPACITY } from './capacity-hard.mjs';

/**
 * The capacity learning path, wave 9. Thirty lessons, one idea each: easy fills, compares and counts cups, medium reads
 * finer scales and works across litres and millilitres, hard measures volume and plans with containers. This pass runs
 * after the generated everyday topics and rewrites their capacity puzzles in place, so ids, order and skills stay and
 * saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras. Slot 5 and slot 10 usually review.
 */
const LESSONS = { ...EASY_CAPACITY, ...MEDIUM_CAPACITY, ...HARD_CAPACITY };

export const capacityPathIds = new Set();

export function applyCapacityPath(catalog) {
  applyQuantityPath(catalog, {
    topic: 'capacity', plans: LESSONS, pathIds: capacityPathIds,
    units: /(\d) (?=(?:ml|l|L|мл|л|cm³|см³|cm|см)(?!\p{L}))/gu,
  });
}
