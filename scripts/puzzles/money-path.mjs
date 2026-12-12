import { applyQuantityPath } from './quantity-path.mjs';
import { EASY_MONEY } from './money-easy.mjs';
import { MEDIUM_MONEY } from './money-medium.mjs';
import { HARD_MONEY } from './money-hard.mjs';

/**
 * The money learning path, wave 8. Thirty lessons, one idea each: easy meets coins and whole euros, medium works with
 * euros and cents, hard compares offers and plans budgets. This pass runs after the generated everyday topics and
 * rewrites their money puzzles in place, so ids, order and skills stay and saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras.
 */
const LESSONS = { ...EASY_MONEY, ...MEDIUM_MONEY, ...HARD_MONEY };

export const moneyPathIds = new Set();

export function applyMoneyPath(catalog) {
  applyQuantityPath(catalog, {
    topic: 'money', plans: LESSONS, pathIds: moneyPathIds,
    units: /(\d) (?=(?:€|c|g)(?!\p{L}))/gu,
  });
}
