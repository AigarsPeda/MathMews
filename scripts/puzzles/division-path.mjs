import { applyTrack } from './numbers-path.mjs';
import { MEDIUM_DIVISION } from './division-medium.mjs';

/**
 * The medium division learning path, wave 11. Ten lessons, one idea each: fair sharing, counting groups, checking by
 * multiplying, dividing by 2, 5 and 10 and by 3 and 4, remainders and what they mean, missing numbers, two-step
 * stories and a mixed review. Puzzles are rewritten in place, so ids, order and skills stay and saves remain valid.
 */

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const divisionPathIds = new Set();

export function applyDivisionPath(content) {
  applyTrack(content, { difficulty: 'medium', topicId: 'division', plans: MEDIUM_DIVISION, pathIds: divisionPathIds, topic: 'division' });
}
