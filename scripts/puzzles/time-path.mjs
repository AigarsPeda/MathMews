import { applyQuantityPath } from './quantity-path.mjs';
import { EASY_TIME } from './time-easy.mjs';
import { MEDIUM_TIME } from './time-medium.mjs';
import { HARD_TIME } from './time-hard.mjs';

/**
 * The time learning path, wave 6. Thirty lessons, one idea each: easy reads whole and half hours, medium counts minutes,
 * hard plans with the 24-hour clock. This pass runs after the generated everyday topics and rewrites their time puzzles
 * in place, so ids, order and skills stay and saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras.
 */
const LESSONS = { ...EASY_TIME, ...MEDIUM_TIME, ...HARD_TIME };

export const timePathIds = new Set();

export function applyTimePath(catalog) {
  applyQuantityPath(catalog, { topic: 'time', plans: LESSONS, pathIds: timePathIds });
}
