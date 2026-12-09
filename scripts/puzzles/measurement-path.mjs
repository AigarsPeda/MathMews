import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { HARD_MEASUREMENT } from './measurement-hard.mjs';

/**
 * The hard measurement learning path, wave 7. Ten lessons, one idea each, from counting squares to planning a garden.
 * This pass rewrites the generated measurement puzzles in place, so ids, order and skills stay and saves remain valid.
 */
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
const MODELS = new Set(['geometry_measure', 'ratio_table', 'coordinate_map']);
/** Word problems learn from the picture example that matches their lesson. */
const HELP = {
  'hard-measurement-area': 'geometry_area', 'hard-measurement-rates': 'geometry_area', 'hard-measurement-explore-3': 'geometry_perimeter',
  'hard-measurement-explore-4': 'geometry_compare', 'hard-measurement-explore-5': 'geometry_missing_perimeter',
  'hard-measurement-explore-6': 'geometry_area', 'hard-measurement-explore-7': 'rate', 'hard-measurement-explore-8': 'rate',
  'hard-measurement-explore-9': 'addition', 'hard-measurement-explore-10': 'geometry_area',
};
/** Plan stories ask for a different idea than their lesson's default picture. */
const HELP_BY_ID = {
  'v2-hard-measurement-explore-10-4': 'rate', 'shelter-3': 'geometry_perimeter',
};

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const measurementPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}
const choiceIn = (choice, locale) => typeof choice === 'string' ? choice : choice[locale];

function content(spec, { hint, target, guided, help, slot, locale }) {
  const object = { type: spec.type, topic: 'measurement', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale] };
  // Grid boards show every unit square only up to six across and five down.
  if (spec.payload?.mode === 'area') assert.ok(spec.payload.width <= 6 && spec.payload.height <= 5, `${spec.q.en}: board too large`);
  if (spec.payload) object.payload = { ...structuredClone(spec.payload), ...(MODELS.has(spec.type) && { guided }) };
  if (spec.list) {
    const [answer, ...choices] = spec.list.map(value => choiceIn(value, locale));
    choices.splice(target, 0, answer);
    assert.equal(new Set(choices).size, 3, `${spec.q.en}: ${locale} choices differ`);
    if (spec.type === 'multiple_choice') object.choices = choices; else object.payload.choices = choices;
    object.correctIndex = target;
    if (spec.type === 'fix_mistake') object.payload.wrongWork = spec.payload.wrongWork.map(line => line[locale]);
  }
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.array) {
    assert.ok(spec.array.columns <= 8, `${spec.q.en}: a row of more than eight wraps on a phone`);
    object.taskVisual = { kind: 'array', ...spec.array };
  }
  if (MODELS.has(spec.type)) object.helpTemplate = spec.help;
  else if (spec.type === 'multiple_choice') object.helpTemplate = help;
  if (spec.r) {
    // A typed array card prints its multiplication, so word and array stories keep their three answers.
    assert.ok(spec.type !== 'multiple_choice', `Stories stay multiple choice: ${spec.q.en}`);
    assert.ok(spec.r !== 'j' || !spec.q.en.includes('Minka'), `Judged story quotes Minka: ${spec.q.en}`);
    const example = responseExample(object, locale);
    assert.ok(example, `${spec.q.en}: no other way to answer`);
    const { answer, wrong } = example;
    if (typeof spec.answer === 'number') assert.equal(Number(answer), spec.answer, `${spec.q.en}: answer`);
    if (spec.r === 'w') object.response = { kind: 'write', answer, format: 'number' };
    else if (spec.r === 'j') object.response = { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
    else {
      const options = (spec.wrong ? spec.wrong.map(String) : wrong).slice(0, 2);
      options.splice(target, 0, answer);
      assert.equal(new Set(options).size, 3, `${spec.q.en}: three different options ${options}`);
      object.response = { kind: 'choose', options, correctIndex: target };
    }
  }
  return object;
}

export function applyMeasurementPath({ puzzles, lessons, pathExtras }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(puzzles[locale].hard.map(p => [p.id, p]))]));
  const entries = lessons.filter(l => l.difficulty === 'hard' && l.topicId === 'measurement');
  assert.equal(entries.length, 10);
  let position = 0;
  entries.forEach((lesson, index) => {
    const plan = HARD_MEASUREMENT[lesson.id];
    assert.ok(plan, `${lesson.id}: no plan`);
    assert.deepEqual(lesson.prerequisiteSkillIds, index ? [entries[index - 1].skillId] : [], `${lesson.id}: skill chain`);
    lesson.title = trio(plan.title);
    lesson.description = trio(plan.description);
    for (const level of lesson.levels) {
      const words = level.kind === 'challenge' ? plan.challenge : plan;
      level.title = trio(words.title);
      level.description = trio(words.description);
    }
    const of = kind => lesson.levels.filter(level => level.kind === kind).flatMap(level => level.puzzleIds);
    const ids = [...of('practice'), ...of('challenge'), ...of('boss'), ...pathExtras[lesson.id]];
    assert.equal(ids.length, 10, `${lesson.id}: ten puzzle slots`);
    let guides = 3;
    [...plan.practice, plan.stretch, ...plan.boss, ...plan.extra].forEach((spec, slot) => {
      const id = ids[slot];
      const reviewed = spec.review ? lessons.find(l => l.id === spec.review) : undefined;
      const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewed.skillId] : [])])];
      // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
      const role = spec.review || (!index && slot >= 8) ? 'review' : slot >= 4 ? 'application' : 'practice';
      const hint = spec.hint ?? plan.hint;
      const target = position++ % 3;
      const guided = MODELS.has(spec.type) && !spec.review && guides-- > 0;
      const help = HELP_BY_ID[Object.keys(HELP_BY_ID).find(key => id.endsWith(key))] ?? HELP[spec.review ?? lesson.id];
      sameNumbers(spec.q, `${id} question`);
      sameNumbers(spec.exp, `${id} explanation`);
      sameNumbers(hint, `${id} hint`);
      for (const choice of spec.list ?? []) if (typeof choice !== 'string') sameNumbers(choice, `${id} choice`);
      if (typeof spec.answer === 'number') assert.ok(!(hint.en.match(/\d+/g) ?? []).includes(String(spec.answer)), `${id}: the hint names the answer ${spec.answer}: ${hint.en}`);
      for (const locale of LANGS) {
        const puzzle = maps[locale].get(id);
        for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
        Object.assign(puzzle, content(spec, { hint, target, guided, help, slot, locale }), { learning: { skillId: lesson.skillId,
          prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: spec.steps } });
      }
      measurementPathIds.add(id);
    });
    const tasks = [...of('practice'), ...of('boss'), ...of('challenge'), ...pathExtras[lesson.id]].map(id => maps.en.get(id));
    assert.equal(tasks.filter(p => p.learning.role === 'review').length, index > 0 ? 3 : 2, `${lesson.id}: a warm-up and two path reviews`);
    assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
    assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.payload]))).size, 10, `${lesson.id}: ten different tasks`);
  });
}
