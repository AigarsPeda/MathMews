import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameLoader } from '../game-loader.mjs';

const load = createGameLoader();
const { getTopicPaths } = load('@/constants/puzzle-path');
const { getPuzzlesByDifficulty } = load('@/constants/puzzles');
const { helpExampleFor } = load('@/constants/help-examples');
const { getLearningReview } = load('@/constants/learning-review');

for (const [locale, resource] of [['lv', 'visualHelpLv'], ['en', 'visualHelpEn'], ['ru', 'visualHelpRu']]) {
  const copy = load(`@/locales/visual-help/${locale}`)[resource];
  for (const tier of ['easy', 'medium']) test(`${tier}/${locale}: multiplication only, independent illustrated help`, () => {
    const track = getTopicPaths(tier, 'times-tables');
    const puzzles = new Map(getPuzzlesByDifficulty(locale, tier).map(p => [p.id, p]));
    const allFacts = new Set();
    const counters = new Set();
    let previousCounter;
    assert.equal(track.length, 10);
    for (const lesson of track) {
      assert.equal(lesson.levels.length, 10);
      let gaps = 0;
      for (const level of lesson.levels) {
        const p = puzzles.get(level.puzzleIds[0]);
        assert.equal(p.topic, 'times-tables');
        assert.match(p.question, /×/);
        assert.doesNotMatch(p.question + p.explanation, /[+−÷]/);
        assert.doesNotMatch(p.hint, /\d/);
        const missing = p.type === 'balance';
        const answer = Number((missing ? p.payload.choices : p.choices)[p.correctIndex]);
        let a, b;
        if (missing) {
          gaps++;
          assert.match(p.payload.leftDisplay, /^\d+ × \?$/);
          a = Number(p.payload.leftDisplay.split(' ')[0]);
          b = answer;
          assert.equal(a * b, p.payload.rightValue);
          assert.ok(p.question.includes(`${a} × ? = ${a * b}`));
        } else {
          assert.equal(p.taskVisual.kind, 'array');
          assert.equal(p.taskVisual.table, true);
          const counter = p.taskVisual.object;
          assert.ok(counter && counter !== previousCounter, `${p.id}: vary the objects between pictures`);
          counters.add(counter);
          previousCounter = counter;
          ({ rows: a, columns: b } = p.taskVisual);
          assert.ok(p.question.includes(`${a} × ${b}`));
          assert.equal(a * b, answer);
        }
        assert.ok([a, b].every(n => Number.isInteger(n) && n >= 1 && n <= 10));
        assert.ok(lesson.tables.includes(a) || lesson.tables.includes(b));
        allFacts.add(`${a} × ${b}`);

        // Check the actual example rendered on the sheet, including every
        // intermediate count announced as the rows light up.
        const { key, example } = helpExampleFor(p);
        assert.ok(key.startsWith(missing ? 'factor_' : 'times_'));
        const { rows, columns } = example.taskVisual;
        assert.equal(example.taskVisual.object, columns === 4 ? 'ball' : 'cookie');
        assert.notDeepEqual([rows, columns].sort(), [a, b].sort());
        const words = Object.values(copy.examples[key]).join(' ');
        const shown = [rows, columns, ...Array.from({ length: rows }, (_, i) => (i + 1) * columns),
          ...words.match(/\d+/g).map(Number)];
        assert.ok(!shown.includes(answer), `${p.id}: picture help must not give away ${answer}`);
      }
      assert.equal(gaps > 0, tier === 'medium');
      for (let day = 0; day < 30; day++) {
        const review = getLearningReview(lesson, day);
        assert.match(review.prompt[locale], /×/);
        assert.doesNotMatch(review.prompt[locale], /[+−÷]/);
      }
    }
    assert.ok(counters.has('ball') && counters.has('cookie') && counters.size >= 5);
    if (tier === 'easy') assert.equal(allFacts.size, 100, 'Cover every ordered fact from 1 × 1 through 10 × 10');
  });
}
