import { solveAlignedReview } from './check-review-alignment.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPuzzles } from './catalog.mjs';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fraction = text => text.split('/').map(Number);
const equal = ([a, b], [c, d]) => a * d === c * b;
const familiar = ([n, d], context) => {
  assert.ok(Number.isInteger(n) && Number.isInteger(d) && n >= 0 && n <= d, `${context}: stay within one whole`);
  assert.ok([2, 3, 4, 5, 6, 8].includes(d), `${context}: use familiar pieces with at most eight parts`);
};

/** Check opening variety and the later path, including distractors, help and daily checks. */
export function checkEasyFractions({ load }) {
  const [first, ...lessons] = read('data/puzzle-curriculum.json').lessons
    .filter(l => l.difficulty === 'easy' && l.topicId === 'fractions');
  const extras = read('data/puzzle-path-extras.json');
  const { getLearningReview } = load('@/constants/learning-review');
  const { helpKeyFor } = load('@/constants/help-examples');
  const { checkPuzzleAnswer } = load('@/utils/puzzle-type');
  const { shufflePuzzleChoices } = load('@/utils/puzzle-practice');
  assert.equal(lessons.length, 9);

  for (const locale of ['en', 'lv', 'ru']) {
    const byId = new Map(readPuzzles(locale, 'easy').map(p => [p.id, p]));
    const path = lesson => [...lesson.levels.flatMap(l => l.puzzleIds), ...extras[lesson.id]].map(id => byId.get(id));
    const opening = path(first);
    assert.equal(opening.length, 10, 'Keep the complete first-level session');
    assert.ok(new Set(opening.map(p => p.type)).size >= 4, 'Practise equal parts through different activities');
    assert.equal(new Set(opening.map(p => JSON.stringify([p.type, p.question, p.payload, p.choices]))).size, 10,
      'Every first-level task asks a different question');
    assert.ok(opening.every((p, i) => i < 2 || p.type !== opening[i - 1].type || p.type !== opening[i - 2].type), 'Never three of one interaction in a row');
    assert.ok(opening.filter(p => p.type === 'fraction_build').length >= 3, 'Children colour equal parts themselves');
    for (const p of opening) {
      const v = p.payload ?? {};
      if ('denominator' in v) familiar([v.numerator, v.denominator], p.id);
      assert.match(helpKeyFor(p), /^fraction_/, `${p.id}: picture help remains available`);
      for (let seed = 0; seed < 12; seed++) {
        const shuffled = shufflePuzzleChoices(p, `intro-parts/${seed}`);
        if (p.type !== 'multiple_choice' && p.type !== 'true_false') continue;
        const options = p.type === 'multiple_choice' ? shuffled.choices : [true, false];
        options.forEach((option, index) => {
          const expected = p.type === 'true_false' ? option === p.isTrue : option === p.choices[p.correctIndex];
          assert.equal(checkPuzzleAnswer(shuffled, { kind: 'choice', index }), expected, `${p.id}: accept only the correct answer after shuffling`);
        });
      }
    }
    for (const lesson of lessons) {
      const tasks = path(lesson);
      assert.equal(tasks.length, 10);
      for (const p of tasks) {
        const v = p.payload ?? {};
        if ('denominator' in v) familiar([v.numerator, v.denominator], p.id);
        if (p.fractionExample && !p.fractionExample.whole) familiar([p.fractionExample.numerator, p.fractionExample.denominator], p.id);
        if (p.type === 'fraction_match') v.pairs.forEach(pair => familiar([pair.numerator, pair.denominator], p.id));
        if (p.type === 'compare') {
          const [a, b] = [v.optionA, v.optionB].map(fraction);
          [a, b].forEach(f => familiar(f, p.id));
          assert.ok(a[1] === b[1] ? a[0] !== b[0] : a[0] === 1 && b[0] === 1, `${p.id}: compare equal-sized pieces, or one piece of each size`);
          assert.equal(p.correctIndex, a[0] * b[1] > b[0] * a[1] ? 0 : 1);
        }
        if (p.type === 'fraction_equivalent') {
          const source = [v.numerator, v.denominator], answer = fraction(v.choices[p.correctIndex]);
          assert.ok([2, 0.5].includes(answer[1] / source[1]), `${p.id}: split or join pairs only`);
          for (let seed = 0; seed < 12; seed++) {
            const shuffled = shufflePuzzleChoices(p, `easy-fractions/${seed}`);
            const options = shuffled.payload.choices.map(fraction);
            assert.equal(options.filter(f => equal(source, f)).length, 1);
            options.forEach((f, index) => {
              familiar(f, p.id);
              assert.equal(f[1], answer[1], 'Choices use the same-sized pieces');
              assert.equal(checkPuzzleAnswer(shuffled, { kind: 'choice', index }), equal(source, f));
            });
          }
        }
        if (p.type === 'fraction_strip') {
          for (const parts of v.partitions) familiar([v.numerator * parts / v.denominator, parts], p.id);
          if (v.mode === 'equivalent' && !v.guided) assert.ok(v.partitions.length > 1, 'Unguided repartitioning offers selectable partition buttons');
        }
        if (p.type === 'fraction_number_line') {
          assert.ok(v.divisions <= 8 && v.divisions % v.denominator === 0);
          if (p.learning.role === 'practice' && lesson.id !== 'easy-fractions-explore-8') assert.equal(v.divisions, v.denominator, 'Count directly in the named parts first');
        }
        if (p.type === 'sort_buckets') {
          assert.equal(v.fractions.length, 4, 'Limit the sorting challenge to four cards');
          assert.equal(v.targets.length, 2);
          [...v.targets, ...v.fractions].forEach(f => familiar(f, p.id));
          v.fractions.forEach(f => assert.equal(v.targets.filter(t => equal(t, f)).length, 1));
        }
        assert.match(helpKeyFor(p), /^fraction_/, p.id);
      }
    }
    for (const lesson of [first, ...lessons]) {
      for (let day = 20500; day < 20533; day++) {
        const q = getLearningReview(lesson, day);
        assert.ok(q.prompt[locale]?.trim() && q.explanation[locale]?.trim());
        assert.ok(q.diagram && q.diagram.parts <= 16 && q.diagram.colored <= q.diagram.parts, 'Easy daily checks keep a countable picture');
        assert.equal(new Set(q.choices).size, 3);
        for (const text of [q.prompt.en, ...q.choices]) for (const [f] of text.matchAll(/\d+\/\d+/g)) familiar(fraction(f), lesson.id);
        assert.equal(String(q.choices[q.correctIndex]), String(solveAlignedReview(q)), `${lesson.id}: ${q.prompt.en}`);
      }
    }
  }
  console.log('Verified ten distinct opening equal-parts tasks, plus the 90 later Easy fraction tasks in three languages: familiar parts, comparisons of equal pieces or single pieces, split-or-join equivalence, reachable strips, four-card sorting, help and 33 picture-supported daily checks per lesson.');
}
