import { foodFor, usesGlass } from '@/utils/puzzle-visuals';
import type { Puzzle } from '@/types/puzzle';
import type { LearningSession } from '@/constants/curriculum';
import type { LearningLesson } from '@/types/curriculum';

// The gallery reuses the game's tasks, choices and proofs.
export const examples = [
  { key: 'bowl', id: 'v2-easy-capacity-lesson-1-1' },
  { key: 'milk', id: 'v2-easy-capacity-lesson-1-2' },
  { key: 'sale', id: 'v2-hard-money-lesson-5-1' },
  { key: 'note', id: 'v2-easy-money-lesson-6-8' },
  { key: 'route', id: 'v2-medium-operations-lesson-4-challenge-1' },
  { key: 'plot', id: 'v2-medium-spatial-lesson-8-2' },
  { key: 'half', id: 'v2-easy-fractions-pictures-2' },
  { key: 'slice', id: 'v2-easy-fractions-explore-5-1' },
  { key: 'percent', id: 'v2-hard-percentages-discounts-1' },
  { key: 'tally', id: 'v2-easy-data-lesson-6-1' },
  { key: 'split', id: 'v2-medium-fractions-explore-9-4' },
  { key: 'tape', id: 'v2-hard-measurement-explore-3-2' },
  { key: 'sign', id: 'v2-medium-operations-routes-2' },
  { key: 'pairs', id: 'v2-easy-addition-lesson-6-challenge-1' },
  { key: 'portions', id: 'v2-easy-capacity-lesson-8-1' },
  { key: 'claim', id: 'v2-easy-numbers-tens-4' },

  { key: 'bakery', id: 'v2-easy-money-lesson-7-2' },
  { key: 'shells', id: 'v2-easy-numbers-tens-1' },
  { key: 'cake', id: 'v2-easy-fractions-parts-4' },
  { key: 'bottles', id: 'v2-easy-multiplication-explore-8-1' },
  { key: 'flowers', id: 'v2-easy-addition-join-2' },
  { key: 'bows', id: 'v2-easy-addition-join-1' },
  { key: 'books', id: 'v2-easy-spatial-lesson-5-2' },
  { key: 'leaves', id: 'v2-easy-addition-explore-4-3' },
  { key: 'chairs', id: 'v2-medium-multiplication-arrays-1' },
  { key: 'budget', id: 'v2-hard-percentages-expedition-5-1' },
  { key: 'patterns', id: 'v2-easy-patterns-jumps-1' },
  { key: 'balloons', id: 'v2-easy-spatial-lesson-5-4' },
  { key: 'sharing', id: 'v2-medium-division-leftovers-1' },
  { key: 'children', id: 'v2-easy-addition-explore-9-2' },
  { key: 'fruit', id: 'v2-easy-data-lesson-4-2' },
  { key: 'polygon', id: 'v2-easy-spatial-lesson-1-5' },
  { key: 'layers', id: 'v2-hard-capacity-lesson-1-3' },
  { key: 'chocolate', id: 'v2-easy-fractions-pictures-1' },
  { key: 'balance', id: 'v2-easy-subtraction-boats-1' },
  { key: 'machine', id: 'v2-easy-patterns-fives-4' },
  { key: 'decimal', id: 'v2-medium-fractions-explore-7-2' },
  { key: 'blocks', id: 'v2-medium-addition-tens-2' },
  { key: 'area', id: 'v2-hard-measurement-area-1' },
  { key: 'order', id: 'v2-easy-numbers-small-4' },

  { key: 'pizza', id: 'v2-easy-fractions-parts-2' },
  { key: 'jump', id: 'v2-easy-numbers-small-3' },
  { key: 'plates', id: 'v2-easy-multiplication-rows-2' },
  { key: 'jug', id: 'v2-easy-capacity-lesson-1-5' },
  { key: 'coins', id: 'v2-easy-money-lesson-1-5' },
  { key: 'clock', id: 'v2-easy-time-lesson-1-1' },
  { key: 'mice', id: 'v2-easy-subtraction-take-2' },
  { key: 'balls', id: 'v2-easy-numbers-small-1' },
] as const;

// PUZZLE_PATHS already expands grouped practice and adds each lesson's reviews.
// Keep the original level and phase so Play uses the same content and answer rules.
export function indexSessions(paths: readonly LearningLesson[]) {
  const sessions = new Map<string, LearningSession>();
  for (const lesson of paths) {
    for (const level of lesson.levels) {
      level.puzzleIds.forEach((id, phase) => sessions.set(id, { lesson, level, phase }));
    }
  }
  return sessions;
}

// Group by what is drawn, independent of translations, quantities and the answer.
// One topic may use several renderers, and one renderer can appear across topics.
export function visualKind(p: Puzzle & { fullnessPicture?: { vessel: string; liquid: string } }) {
  const m = 'everyday' in p && p.everyday?.model;
  const keys: (string | undefined)[] = [p.type ?? 'multiple_choice', p.response?.kind, foodFor(p.id)];
  if (p.response?.kind === 'write') keys.push(p.response.format);
  if (m) {
    keys.push(m.kind, 'task' in m ? m.task : undefined);
    switch (m.kind) {
      case 'capacity': keys.push(usesGlass(p.id) ? 'glass' : m.portionContainer, m.unit); break;
      case 'money': keys.push(m.coins ? 'coins' : 'goods', ...new Set(m.items)); break;
      case 'shapes': keys.push(m.rectangle ? 'rectangle' : 'polygon'); break;
      case 'pictograph': keys.push(m.mode, ...new Set(m.rows.map(r => r.object))); break;
      case 'clock': keys.push(m.analog ? 'dial' : 'digital'); break;
      case 'grid': keys.push(m.token, m.axis); break;
    }
  } else if (p.taskVisual) keys.push(p.taskVisual.kind, p.taskVisual.object);
  else if (p.fullnessPicture) keys.push(p.fullnessPicture.vessel, p.fullnessPicture.liquid);
  else if ('moneyPicture' in p && p.moneyPicture) keys.push('money', p.moneyPicture.kind);
  else if (p.percentageExample) keys.push('percentage', p.percentageExample.kind);
  else if (p.fractionExample) {
    const f = p.fractionExample;
    keys.push('fraction', f.arithmetic ? 'arithmetic' : f.compareTo ? 'comparison' : f.whole ? 'quantity' : 'parts');
  } else if (p.splitRectangle) keys.push('splitRectangle');
  else if ('payload' in p) {
    if ('mode' in p.payload) keys.push(p.payload.mode);
    if ('rule' in p.payload) keys.push(p.payload.rule);
    if ('object' in p.payload) keys.push(p.payload.object);
    if (p.type === 'decimal_grid') keys.push(String(p.payload.scale));
    if (p.type === 'decimal_place_value' && p.payload.blockMat) keys.push('mat');
    if (p.type === 'fraction_build' && p.payload.hideTarget) keys.push('hidden');
    if (p.type === 'true_false' && p.payload.hideStatement) keys.push('hidden');
    if (p.type === 'fix_mistake') {
      const line = p.payload.wrongWork[0] ?? '';
      keys.push(/^\s*\d+\s*[+−×÷-]\s*\d+\s*=\s*-?\d+\s*$/.test(line) ? 'calculation' : 'statement');
    }
  } else keys.push(p.topic, p.learning?.representation, p.contextObjects?.[0]?.object);
  return keys.filter(Boolean).join('.');
}

// Sample after filtering so a search or a difficulty never hides a matching type.
export function representativeViews<T extends { kind: string }>(rows: readonly T[]) {
  const seen = new Set<string>();
  return rows.filter(row => {
    if (seen.has(row.kind)) return false;
    seen.add(row.kind);
    return true;
  });
}
