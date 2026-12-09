import { solveAlignedReview } from './check-review-alignment.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPuzzles } from './catalog.mjs';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fraction = s => s.split('/').map(Number);
const equal = ([a, b], [c, d]) => a * d === c * b;
/** Evaluates a written line such as "3/8 × 40 = 40 ÷ 8 + 3" or "17/5 = 3 4/5". */
const number = text => Function(`return ${text.replace(/(\d+) (\d+)\/(\d+)/g, '($1+$2/$3)').replace(/(\d+)\/(\d+)/g, '($1/$2)')
  .replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-').replaceAll(',', '.')}`)();

export function checkHardFractionTransition({ load }) {
  const lessons = read('data/puzzle-curriculum.json').lessons, extras = read('data/puzzle-path-extras.json');
  const hard = lessons.filter(l => l.difficulty === 'hard' && l.topicId === 'fractions');
  const finale = lessons.find(l => l.id === 'medium-fractions-explore-10');
  const { getLearningReview } = load('@/constants/learning-review');
  const { helpKeyFor } = load('@/constants/help-examples');
  const { getQuantityTaskTokens, getQuantityTaskHeight } = load('@/utils/quantity-task-scene');
  const { shufflePuzzleChoices } = load('@/utils/puzzle-practice');
  const { checkPuzzleAnswer } = load('@/utils/puzzle-type');
  assert.equal(hard.length, 10);
  for (const locale of ['en', 'lv', 'ru']) {
    const byId = new Map(['medium', 'hard'].flatMap(d => readPuzzles(locale, d)).map(p => [p.id, p]));
    const path = l => [...l.levels.flatMap(s => s.puzzleIds), ...extras[l.id]].map(id => byId.get(id));
    const bounded = ([n, d], max) => assert.ok(Number.isInteger(n) && n >= 0 && n <= d && Number.isInteger(d) && d >= 2 && d <= max, `${n}/${d} ≤ ${max}`);
    // The Medium finale, then Hard amounts, simplest forms, common denominators and like-denominator sums.
    for (const [stage, lesson] of [finale, ...hard.slice(0, 4)].entries()) {
      const max = [24, 12, 36, 30, 26][stage], tasks = path(lesson);
      assert.equal(tasks.length, 10);
      for (const p of tasks) {
        const v = p.payload ?? {};
        if (v.denominator) bounded([v.numerator, v.denominator], max);
        if (p.type === 'sort_buckets') {
          [...v.targets, ...v.fractions].forEach(f => bounded(f, max));
          v.fractions.forEach(f => assert.equal(v.targets.filter(t => equal(t, f)).length, 1));
        }
        if (p.type === 'compare') {
          const [a, b] = [v.optionA, v.optionB].map(fraction);
          [a, b].forEach(f => bounded(f, max));
          assert.equal(p.correctIndex, a[0] * b[1] > b[0] * a[1] ? 0 : 1);
          assert.match(helpKeyFor(p), /^fraction_compare/);
        }
        if (p.type === 'fraction_equivalent') {
          const source = [v.numerator, v.denominator];
          for (let seed = 0; seed < 12; seed++) {
            const shuffled = shufflePuzzleChoices(p, `hard-transition/${seed}`);
            const options = shuffled.payload.choices.map(fraction);
            options.forEach(f => bounded(f, max));
            assert.equal(options.filter(f => equal(source, f)).length, 1);
            options.forEach((f, index) => assert.equal(checkPuzzleAnswer(shuffled, { kind: 'choice', index }), equal(source, f)));
          }
        }
        if (p.type === 'fix_mistake') {
          const [left, right] = v.wrongWork[0].split('=');
          assert.ok(Math.abs(number(left) - number(right)) > 1e-9, `${p.id}: the shown work really is wrong`);
        }
        const model = p.fractionExample;
        if (p.type === 'multiple_choice' && model?.whole) {
          const answer = model.whole / model.denominator * model.numerator;
          assert.equal(model.whole % model.denominator, 0, `${p.id}: amounts split exactly`);
          assert.ok(model.whole <= 64);
          for (let seed = 0; seed < 12; seed++) {
            const shuffled = shufflePuzzleChoices(p, `amount/${seed}`);
            assert.equal(shuffled.choices.filter(c => Number(c) === answer).length, 1);
            shuffled.choices.forEach((c, index) => assert.equal(checkPuzzleAnswer(shuffled, { kind: 'choice', index }), Number(c) === answer));
          }
        }
      }
    }
    // One dealing model opens Hard amounts; later tasks work from the numbers.
    const amounts = path(hard[0]), dealt = amounts.filter(p => p.taskVisual);
    assert.deepEqual(dealt.map(p => p.id), [amounts[0].id], 'Group models fade after the opening reminder');
    const model = dealt[0].taskVisual;
    for (let step = 0; step <= model.items / model.groups; step++) {
      const tokens = getQuantityTaskTokens(model, step);
      assert.equal(tokens.filter(t => t.id.startsWith('counter-')).length, model.items, 'Dealing conserves the complete collection');
      assert.equal(new Set(tokens.map(t => t.id)).size, tokens.length);
      assert.ok(tokens.every(t => t.x >= 0 && t.x <= 300 && t.y >= 0 && t.y <= getQuantityTaskHeight(model)));
    }
    assert.ok(hard.slice(1).flatMap(path).every(p => !p.taskVisual), 'Hard lessons after the reminder use no colouring or dealing pictures');
    const decimalLink = byId.get('v2-medium-fractions-fountain-1');
    const decimal = Number(decimalLink.question.match(/\d+\/\d+/)[0].split('/').reduce((n, d) => n / d));
    assert.equal(decimalLink.type, 'multiple_choice');
    decimalLink.choices.forEach((c, i) => assert.equal(Number(String(c).replace(',', '.')) === decimal, i === decimalLink.correctIndex));
    const reviewVariants = hard.map(() => new Set());
    for (let day = 20500; day < 20533; day++) {
      [...hard, finale].forEach((lesson, stage) => {
        const q = getLearningReview(lesson, day);
        reviewVariants[stage]?.add(q.prompt[locale]);
        assert.ok(q.prompt[locale]?.trim() && q.explanation[locale]?.trim());
        assert.equal(new Set(q.choices).size, 3);
        assert.equal(String(q.choices[q.correctIndex]), String(solveAlignedReview(q)), `${lesson.id}: ${q.prompt.en}`);
        assert.ok((q.prompt.en.match(/\d+/g) ?? []).every(n => Number(n) <= 100), `${lesson.id}: mental-size numbers`);
      });
    }
    assert.ok(reviewVariants.every(variants => variants.size >= 6), 'Daily questions vary quantities as well as answer order');
  }
  console.log('Verified the Medium finale and 40 opening Hard fraction tasks in three languages: exact answers, genuinely wrong work, decimal connection, quantity limits, one dealing reminder and 33 daily-review variants across all Hard fraction lessons.');
}
