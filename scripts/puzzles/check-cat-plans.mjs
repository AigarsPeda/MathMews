import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPuzzles } from './catalog.mjs';
import { solveEveryday } from './check-everyday-topics.mjs';

export function checkCatPlans() {
  const catalog = JSON.parse(fs.readFileSync('data/puzzle-curriculum.json'));
  const extras = JSON.parse(fs.readFileSync('data/puzzle-path-extras.json'));
  const migration = fs.readFileSync('supabase/migrations/20261108010000_cat_plans.sql', 'utf8');
  const rewards = new Map([...migration.matchAll(/\('([^']+)',(\d+),(\d+)\)/g)].map(([, id, first, replay]) => [id, [+first, +replay]]));
  assert.equal(rewards.size, 90, 'Register all new tasks without changing existing coin grants');
  const timed = new Map([...migration.matchAll(/\('([^']+-step-8)',array\[([^\]]+)\]\)/g)]
    .map(([, id, values]) => [id, [...values.matchAll(/'([^']+)'/g)].map(match => match[1])]));
  assert.equal(timed.size, 9);
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const lessons = catalog.lessons.filter(l => l.topicId === 'cat-plans' && l.difficulty === difficulty);
    assert.deepEqual(lessons.map(l => l.id), ['picnic', 'reading-corner', 'cat-party'].map(id => `${difficulty}-cat-plans-${id}`));
    const expectedReward = { easy: [4, 2], medium: [7, 3], hard: [9, 4] }[difficulty];
    const english = new Map(readPuzzles('en', difficulty).map(p => [p.id, p]));
    for (const locale of ['en', 'lv', 'ru']) {
      const puzzles = new Map(readPuzzles(locale, difficulty).map(p => [p.id, p]));
      const told = [...puzzles.values()].filter(p => p.topic === 'cat-plans');
      for (const key of ['question', 'hint', 'explanation']) assert.equal(new Set(told.map(p => p[key])).size, 30, `${difficulty}/${locale}: every plan tells its own ${key}s`);
      const decimal = value => String(value).replace('.', locale === 'en' ? '.' : ',');
      const euros = cents => decimal(cents % 100 ? (cents / 100).toFixed(2) : cents / 100);
      for (const lesson of lessons) {
        assert.ok(lesson.completion[locale] && lesson.description[locale]);
        assert.ok(lesson.levels.every(level => level.kind !== 'boss' && !level.story));
        const ids = [...lesson.levels.flatMap(l => l.puzzleIds), ...extras[lesson.id]];
        assert.equal(new Set(ids).size, 10);
        assert.deepEqual(timed.get(lesson.levels[7].id), ids.slice(7), 'The final three tasks share one durable timer');
        for (const id of ids) {
          const p = puzzles.get(id);
          assert.ok(!p.question.startsWith(lesson.title[locale]), 'The lesson header names the plan; the question tells the next step');
          assert.deepEqual(rewards.get(id), expectedReward);
          const answer = solveEveryday(p.everyday.model, english.get(id).question);
          assert.equal(p.choices[p.correctIndex], decimal(answer), `${id}/${locale}: solve the givens independently`);
          assert.equal(new Set(p.choices).size, 3);
          const model = p.everyday.model;
          if (model.kind === 'money') {
            const names = JSON.parse(fs.readFileSync(`locales/${locale}.json`)).everyday.shopItems;
            assert.equal(model.items.length, model.prices.length, 'Every price belongs to a pictured, named item');
            model.items.forEach((item, i) => assert.ok(model.label.includes(`${names[item]}: €${euros(model.prices[i])}`), 'Screen readers get the same item-price pairing'));
            if (model.task === 'total') assert.doesNotMatch(model.label, /Budget|Budžets|Бюджет/, 'An addition task has no irrelevant budget');
          }
          if (model.kind === 'clock' && model.duration != null) assert.ok(p.question.includes(String(model.duration)), 'Preparation duration must be visible, not only in hidden diagram data');
          if (model.kind === 'money' && ['afford', 'change'].includes(model.task)) assert.ok(p.question.includes(locale === 'en' ? `€${euros(model.paid)}` : `${euros(model.paid)} €`), 'Shopping budget must be visible');
          if (model.kind === 'capacity') assert.ok(model.unit === 'ml' || difficulty === 'easy' && model.unit === 'cups', 'Millilitres, or countable cups for the youngest');
          if (model.kind === 'bars') {
            assert.ok(model.subject === 'cats' || model.title && model.names, 'Guest charts count cats; other charts name what they show');
            model.values.forEach((value, i) => assert.ok(model.task === 'missing' && i === model.index || model.label.includes(String(value)), 'Screen readers receive every given bar value'));
          }
        }
      }
    }
  }
  const runtimeFiles = ['app/puzzles.tsx', 'app/settings/index.tsx', 'app/play.tsx', 'components/economy/GameHeaderStats.tsx', 'components/puzzle/ResultOverlay.tsx'];
  for (const file of runtimeFiles) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /AchievementsLink|AchievementMovie|LearningMilestonePerformance|BossStoryScene|\/achievements/,
    `${file}: no retired reward or boss entry point`);
  assert.match(fs.readFileSync('app/achievements.tsx', 'utf8'), /<Redirect href="\/puzzles"/);
  console.log('Verified three cat plans per difficulty, 90 independently solved tasks, three-language goals, normal coins, timer registrations and retired reward entry points.');
}
if (process.argv[1]?.endsWith('check-cat-plans.mjs')) checkCatPlans();
