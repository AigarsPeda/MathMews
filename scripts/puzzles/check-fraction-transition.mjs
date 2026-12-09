import { solveAlignedReview } from './check-review-alignment.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPuzzles } from './catalog.mjs';

const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const fraction = text => text.split('/').map(Number);
const equal = ([a, b], [c, d]) => a * d === c * b;

export function checkFractionTransition({ load }) {
  const lessons = read('data/puzzle-curriculum.json').lessons.filter(l => l.difficulty === 'medium' && l.topicId === 'fractions').slice(0, 6);
  const extras = read('data/puzzle-path-extras.json');
  const { getLearningReview } = load('@/constants/learning-review');
  const { helpKeyFor } = load('@/constants/help-examples');
  const { shufflePuzzleChoices } = load('@/utils/puzzle-practice');
  const { checkPuzzleAnswer } = load('@/utils/puzzle-type');
  assert.equal(lessons.length, 6);
  for (const locale of ['en', 'lv', 'ru']) {
    const byId = new Map(readPuzzles(locale, 'medium').map(p => [p.id, p]));
    lessons.forEach((lesson, stage) => {
      // Unit fractions, several parts, number line, equal fractions, comparing, amounts.
      const max = [10, 12, 10, 12, 15, 18][stage];
      const bounded = ([n, d], limit = max) => assert.ok(Number.isInteger(n) && Number.isInteger(d) && d >= 2 && d <= limit && n >= 0 && n <= d,
        `${lesson.id}: familiar proper fractions within this lesson's range (${n}/${d})`);
      const tasks = [...lesson.levels.flatMap(l => l.puzzleIds), ...extras[lesson.id]].map(id => byId.get(id));
      assert.equal(tasks.length, 10);
      for (const p of tasks) {
        const v = p.payload ?? {};
        if ('denominator' in v) bounded([v.numerator, v.denominator]);
        if (p.type === 'fraction_match') v.pairs.forEach(f => bounded([f.numerator, f.denominator]));
        if (p.type === 'fraction_strip') {
          if (v.mode === 'equivalent' && !v.guided) assert.ok(v.partitions.length >= 2, 'Unguided repartitioning offers a choice');
          v.partitions.forEach(parts => bounded([v.numerator * parts / v.denominator, parts]));
        }
        if (p.type === 'fraction_number_line') bounded([v.numerator * v.divisions / v.denominator, v.divisions]);
        if (p.type === 'fraction_equivalent') {
          const source = [v.numerator, v.denominator];
          for (let seed = 0; seed < 12; seed++) {
            const shuffled = shufflePuzzleChoices(p, `transition/${seed}`), options = shuffled.payload.choices.map(fraction);
            options.forEach(f => bounded(f));
            assert.equal(new Set(options.map(f => f[1])).size, 1, 'Distractors do not introduce another equivalence method');
            assert.equal(options.filter(f => equal(f, source)).length, 1);
            options.forEach((f, index) => assert.equal(checkPuzzleAnswer(shuffled, { kind: 'choice', index }), equal(f, source)));
          }
        }
        if (p.type === 'compare') {
          const options = [v.optionA, v.optionB].map(fraction), [a, b] = options;
          options.forEach(f => bounded(f));
          assert.equal(p.correctIndex, a[0] * b[1] > b[0] * a[1] ? 0 : 1);
          const unit = a[0] === 1 && b[0] === 1;
          if (stage === 0) assert.ok(unit, 'Compare single pieces first');
          else if (stage < 4) assert.ok(unit || a[1] === b[1], 'Keep one number fixed before comparing unlike fractions');
          else assert.ok(a[0] === b[0] || options.some(([n, d]) => 2 * n < d) && options.some(([n, d]) => 2 * n > d),
            'Use equal numerators or one half before general unlike-denominator comparison');
          assert.match(helpKeyFor(p), /^fraction_compare/);
        }
        if (p.type === 'sort_buckets') {
          assert.equal(v.fractions.length, 4);
          [...v.targets, ...v.fractions].forEach(f => bounded(f));
          v.fractions.forEach(f => assert.equal(v.targets.filter(t => equal(f, t)).length, 1));
        }
        if (p.fractionExample?.whole) assert.equal(p.fractionExample.whole % p.fractionExample.denominator, 0, `${p.id}: amounts split exactly`);
        assert.match(helpKeyFor(p), /^fraction_/, p.id);
      }
      for (let day = 20500; day < 20533; day++) {
        const q = getLearningReview(lesson, day);
        assert.ok(q.prompt[locale]?.trim() && q.explanation[locale]?.trim());
        assert.equal(new Set(q.choices).size, 3);
        assert.equal(String(q.choices[q.correctIndex]), String(solveAlignedReview(q)), `${lesson.id}: ${q.prompt.en}`);
        if (q.prompt.en.startsWith('From 0 to 1')) {
          const [, divisions, n, d] = q.prompt.en.match(/has (\d+) equal intervals.*reach (\d+)\/(\d+)/).map(Number);
          assert.ok(divisions <= 8 && n > 0 && n < d);
          assert.ok(q.choices.every(c => Number(c) >= 0 && Number(c) <= divisions));
          continue;
        }
        assert.ok(q.diagram && q.diagram.parts <= 12 && q.diagram.colored <= q.diagram.parts, 'Daily picture remains countable');
        for (const text of [q.prompt.en, ...q.choices]) for (const [f] of text.matchAll(/\d+\/\d+/g)) bounded(fraction(f), Math.max(max, 12));
      }
    });
  }
  console.log('Verified 60 Medium fraction transition tasks in three languages: gradual denominator limits, comparison prerequisites, reachable models, shuffled answers, help and 33 picture-supported daily reviews per lesson.');
}
