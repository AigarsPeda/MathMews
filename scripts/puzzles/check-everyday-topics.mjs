import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPuzzles } from './catalog.mjs';
const topics = ['time', 'data', 'spatial', 'money', 'capacity'];
const tiers = ['easy', 'medium', 'hard'];
const sum = xs => xs.reduce((a, b) => a + b, 0);
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const clock = n => { const m = (n % 1440 + 1440) % 1440; return `${Math.floor(m / 60)}`.padStart(2, '0') + ':' + `${m % 60}`.padStart(2, '0'); };

/** Independently solve diagram givens, without using the answer key or generator. */
export function solveEveryday(model, question) {
  switch (model.kind) {
    case 'clock':
      if (model.task === 'read') return clock(model.minutes);
      if (model.task === 'finish') return clock(model.minutes + model.duration);
      if (model.task === 'start') return clock(model.minutes - model.duration);
      return ((model.end - model.minutes + 1440) % 1440) / (/how many hours/i.test(question) ? 60 : 1);
    case 'bars': {
      const v = model.values;
      if (['read', 'missing'].includes(model.task)) return model.task === 'missing' ? model.total - sum(v.filter((_, i) => i !== model.index)) : v[model.index];
      const name = i => model.names ? model.names[i].en ?? model.names[i] : 'ABC'[i];
      if (model.task === 'most') return name(v.indexOf(Math.max(...v)));
      if (model.task === 'least') return name(v.indexOf(Math.min(...v)));
      if (model.task === 'total') return sum(v);
      const [first, second] = model.pair ?? [0, 1];
      if (model.task === 'difference') return Math.abs(v[first] - v[second]);
      if (model.task === 'range') return Math.max(...v) - Math.min(...v);
      return sum(v) / v.length;
    }
    case 'pictograph': {
      // Count what is drawn: a mixed line is counted picture by picture.
      const text = value => value.en ?? value;
      const drawn = model.rows.map((row, i) => model.mode === 'mixed' ? model.line.filter(at => at === i).length : row.count);
      const asked = model.ask.map(i => drawn[i]), key = model.key ?? 1;
      if (model.task === 'repeat') {
        assert.ok(model.line.every((at, i) => at === model.line[i % model.unit]), 'The row repeats its group');
        return text(model.rows[model.line[model.line.length % model.unit]].name);
      }
      if (model.task === 'count') return asked[0] * key;
      if (model.task === 'total') return sum(asked) * key;
      if (model.task === 'difference') return Math.abs(asked[0] - asked[1]) * key;
      if (model.task === 'match') {
        const matches = model.rows.filter((_, i) => i !== model.ask[0] && drawn[i] === asked[0]);
        assert.equal(matches.length, 1, 'One row matches');
        return text(matches[0].name);
      }
      // An equal pair is answered in words, so the expected choice differs by language.
      if (asked.every(n => n === asked[0])) return { en: 'Yes, the same', lv: 'Jā, vienādi', ru: 'Да, поровну' };
      return text(model.rows[model.ask[asked.indexOf(Math.max(...asked))]].name);
    }
    case 'shapes': return model.task === 'symmetry' && model.rectangle ? 2 : sum(model.sides);
    case 'grid': {
      let row = Math.floor((model.start - 1) / model.size), col = (model.start - 1) % model.size;
      if (model.task === 'reflect' && model.axis === 'horizontal') row = model.size - 1 - row;
      else if (model.task === 'reflect') col = model.size - 1 - col;
      if (model.task === 'translate') { row += model.dy; col += model.dx; }
      if (model.task === 'rotate') {
        const centre = (model.size - 1) / 2, a = model.turns * (model.clockwise === false ? -Math.PI : Math.PI) / 2;
        const x = col - centre, y = row - centre;
        col = Math.round(centre + x * Math.cos(a) - y * Math.sin(a));
        row = Math.round(centre + x * Math.sin(a) + y * Math.cos(a));
      }
      assert.ok(row >= 0 && row < model.size && col >= 0 && col < model.size, 'Transformation stays on the board');
      return row * model.size + col + 1;
    }
    case 'money': {
      const cost = sum(model.prices.map((price, i) => price * model.quantities[i])) * (1 - model.discount / 100);
      if (model.task === 'afford') return Math.floor(model.paid / model.prices[0]);
      const cents = model.task === 'change' ? model.paid - cost : model.task === 'unit' ? model.prices[0] / model.quantities[0] : cost;
      return Math.round(cents) / (model.unit === 'cents' ? 1 : 100);
    }
    case 'capacity': {
      if (model.task === 'read') return model.amounts[0];
      if (model.task === 'total') return sum(model.amounts);
      if (model.task === 'space') return model.capacities[0] - model.amounts[0];
      if (model.task === 'litres') return model.amounts[0] / 1000;
      const liquid = model.amounts[0], cup = model.portion;
      let count = 0, used = 0;
      while (used + cup <= liquid) { count++; used += cup; }
      return model.task === 'containers' && used < liquid ? count + 1 : count;
    }
    case 'solid': return model.width * model.height * model.depth;
    default: assert.fail(`Unsupported diagram ${model.kind}`);
  }
}
function checkModel(m) {
  assert.ok(m.label.length > 0);
  assert.doesNotMatch(JSON.stringify(m), /NaN|undefined|Infinity/);
  if (m.kind === 'clock') assert.ok(m.minutes >= 0 && m.minutes < 1440);
  if (m.kind === 'bars') {
    assert.ok(m.values.every(v => v > 0 && Number.isInteger(v / m.step)), 'Bars align with readable ticks');
    assert.ok(Math.max(...m.values) / m.step <= 14, 'Chart has a bounded number of ticks');
    if (m.task === 'missing') assert.equal(m.total, sum(m.values));
  }
  if (m.kind === 'pictograph') {
    assert.ok(m.rows.every(row => row.count >= 1 && row.count <= 12 && (m.mode === 'tally' || row.object)), 'Rows are countable and drawn');
    if (m.mode === 'mixed') assert.ok(m.line.length <= 8 && m.rows.every((row, i) => m.line.filter(at => at === i).length === row.count), 'The line shows every row');
  }
  if (m.kind === 'capacity') assert.ok(m.amounts.every((v, i) => v >= 0 && v <= m.capacities[i]), 'Liquid fits its vessel');
}
function checkChoice(p, expected, locale) {
  if (typeof expected === 'object') expected = expected[locale];
  const answer = typeof expected === 'number' ? String(expected).replace('.', locale === 'en' ? '.' : ',') : expected;
  assert.equal(p.choices[p.correctIndex], answer, `${p.id ?? p.prompt.en}: independent diagram solution`);
  assert.equal(new Set(p.choices).size, 3);
  assert.equal(p.choices.filter(c => c === answer).length, 1);
}
export function checkEverydayTopics() {
  const catalog = read('data/puzzle-curriculum.json'), extras = read('data/puzzle-path-extras.json');
  const all = tiers.flatMap(tier => readPuzzles('en', tier)), byId = new Map(all.map(p => [p.id, p]));
  const added = all.filter(p => topics.includes(p.topic));
  assert.equal(added.length, 1500);
  const registrations = fs.readFileSync('supabase/migrations/20261107230000_everyday_puzzle_catalog.sql', 'utf8');
  const timedRows = new Map([...registrations.matchAll(/\('([^']+-step-8)',array\[([^\]]+)\]\)/g)]
    .map(([, id, values]) => [id, [...values.matchAll(/'([^']+)'/g)].map(match => match[1])]));
  assert.equal(timedRows.size, 150, 'Register every new timed session');
  for (const topic of topics) for (const tier of tiers) {
    const lessons = catalog.lessons.filter(l => l.topicId === topic && l.difficulty === tier);
    assert.equal(lessons.length, 10);
    for (const l of lessons) {
      const puzzles = [...l.levels.flatMap(level => level.puzzleIds), ...extras[l.id]].map(id => byId.get(id));
      assert.equal(puzzles.length, 10);
      assert.equal(puzzles.filter(p => p.learning.role === 'review').length, 2);
      assert.equal(l.levels.filter(level => level.kind === 'challenge').length, 1);
      assert.ok(puzzles.every(p => p.topic === topic && p.difficulty === tier));
      assert.deepEqual(timedRows.get(`${l.id}-step-8`), puzzles.slice(7).map(p => p.id), 'Server run matches the final three path puzzles');
      // A story told only in words (some time plans) is its own set of givens.
      const givens = new Set(puzzles.map(p => JSON.stringify(p.type === 'coordinate_map' ? p.payload : p.everyday?.model ?? p.question)));
      assert.ok(givens.size >= 5, `${l.id}: varied givens across the session`);
    }
  }
  for (const locale of ['en', 'lv', 'ru']) for (const tier of tiers) for (const p of readPuzzles(locale, tier).filter(p => p.everyday)) {
    const english = byId.get(p.id);
    checkModel(p.everyday.model);
    const target = solveEveryday(p.everyday.model, english.question);
    checkChoice(p, target, locale);
  }
  for (const variants of Object.values(read('data/everyday-reviews.json'))) for (const q of variants) {
    if (!q.model) continue; // Wave 11: a number-pattern review is the row itself.
    const target = solveEveryday(q.model, q.prompt.en);
    for (const locale of ['en', 'lv', 'ru']) checkChoice({ ...q, choices: q.choices.map(c => c[locale]) }, target, locale);
  }
  // Boundary cases catch the classic unit and wrapping errors independently of generated examples.
  assert.equal(solveEveryday({kind:'clock',task:'finish',minutes:1430,duration:45}, ''), '00:35');
  assert.equal(solveEveryday({kind:'clock',task:'start',minutes:10,duration:30}, ''), '23:40');
  assert.equal(solveEveryday({kind:'capacity',task:'servings',amounts:[501],portion:250}, ''), 2);
  assert.equal(solveEveryday({kind:'capacity',task:'containers',amounts:[501],portion:250}, ''), 3);
  assert.equal(solveEveryday({kind:'money',task:'change',prices:[125,175],quantities:[1,1],paid:500,discount:0,unit:'euros'}, ''), 2);
  console.log('Verified 150 new levels, 1,500 diagram tasks in three languages, daily diagram reviews, time wrapping, currency units and container rounding.');
}
if (process.argv[1]?.endsWith('check-everyday-topics.mjs')) checkEverydayTopics();
