import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed } from './activity-mix.mjs';
import { EASY_NUMBERS } from './numbers-easy.mjs';

/**
 * The easy numbers learning path, wave 11. Ten lessons, one idea each: counting and order, more and fewer, one more and
 * one less, between, order to 20, tens and ones, the number line, longer jumps, two-digit numbers and a mixed review.
 * The pass rewrites the lessons' puzzles in place, so ids, order and skills stay and saves remain valid.
 * Slot order: four practice puzzles, the challenge, three in the last group, two path extras.
 */
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
const CHOICES_IN_PAYLOAD = new Set(['balance', 'function_machine', 'fix_mistake', 'fair_share']);

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const numbersPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}
/** A hint teaches with other numbers: it never prints this puzzle's answer. */
function checkHint(spec, where, problems) {
  const answer = spec.answer ?? (spec.type === 'number_line' ? String(spec.payload.correctValue) : spec.list?.[0].en);
  if (!/^\d+$/.test(answer ?? '')) return;
  for (const lang of LANGS) if (spec.hint[lang].match(/\d+/g)?.includes(answer)) problems.push(`${where}/${lang}: hint shows the answer ${answer}`);
}

/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}

/** One puzzle in one language. `at` counts positions, so the answer never settles on one side. */
function content(spec, locale, at, topic) {
  const object = { type: spec.type, topic: spec.type === 'number_line' ? 'addition' : topic,
    question: spec.q[locale], hint: spec.hint[locale], explanation: spec.exp[locale] };
  if (spec.payload) object.payload = structuredClone(spec.payload);
  // Minka's wrong line can hold words, so it is written per language like the choices.
  if (object.payload?.wrongWork) object.payload.wrongWork = object.payload.wrongWork.map(line => typeof line === 'string' ? line : line[locale]);
  if (spec.type === 'compare') {
    const [hi, lo] = [Math.max(...spec.pair), Math.min(...spec.pair)];
    object.correctIndex = at.compare % 2;
    const [optionA, optionB] = (object.correctIndex ? [lo, hi] : [hi, lo]).map(String);
    object.payload = { optionA, optionB, ...(spec.object && { object: spec.object }) };
  }
  if (spec.type === 'order_numbers' || spec.type === 'sort_buckets' || spec.type === 'number_line' || spec.type === 'compare') assert.ok(!spec.list);
  if (spec.list) {
    const target = at.choice % 3;
    const choices = arrange(spec.list, target).map(c => c[locale]);
    assert.equal(new Set(choices).size, 3, `distinct choices: ${choices}`);
    if (CHOICES_IN_PAYLOAD.has(spec.type)) object.payload = { ...object.payload, choices };
    else object.choices = choices;
    object.correctIndex = target;
  }
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.taskVisual) object.taskVisual = structuredClone(spec.taskVisual);
  if (spec.helpTemplate) object.helpTemplate = spec.helpTemplate;
  return object;
}

/** Rewrite one ten-lesson track from its plans. */
export function applyTrack({ puzzles, lessons, pathExtras }, { difficulty, topicId, plans, pathIds, topic }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(puzzles[locale][difficulty].map(p => [p.id, p]))]));
  const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === topicId);
  assert.equal(entries.length, 10);
  const problems = [], at = { choice: 0, compare: 0 };
  entries.forEach((lesson, index) => {
    const plan = plans[lesson.id];
    assert.ok(plan, `${lesson.id}: no plan`);
    assert.equal(plan.puzzles.length, 10, `${lesson.id}: ten puzzles`);
    assert.deepEqual(lesson.prerequisiteSkillIds, index ? [entries[index - 1].skillId] : [], `${lesson.id}: skill chain`);
    lesson.title = trio(plan.title);
    lesson.description = trio(plan.description);
    for (const level of lesson.levels) {
      const text = level.kind === 'challenge' ? plan.challenge : plan;
      level.title = trio(text.title);
      level.description = trio(text.description);
    }
    const ids = [...lesson.levels.flatMap(level => level.puzzleIds), ...pathExtras[lesson.id]];
    assert.equal(ids.length, 10, `${lesson.id}: ten puzzle slots`);
    let steps = 1;
    plan.puzzles.forEach((spec, slot) => {
      // Within the eight path levels the reasoning never gets shorter.
      if (slot < 8) steps = Math.max(steps, spec.steps);
      const id = ids[slot], where = `${id} (${lesson.id} slot ${slot})`;
      if (spec.review) assert.equal(spec.review, entries[index - 1]?.id, `${where}: reviews the lesson before`);
      // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
      const role = spec.review || (!index && slot >= 8) ? 'review' : slot >= 4 ? 'application' : 'practice';
      sameNumbers(spec.q, `${where} question`);
      sameNumbers(spec.exp, `${where} explanation`);
      sameNumbers(spec.hint, `${where} hint`);
      checkHint(spec, where, problems);
      if (difficulty === 'easy') for (const lang of LANGS) {
        const count = spec.q[lang].trim().split(/\s+/).length;
        if (count > 12) problems.push(`${where}/${lang}: ${count} words in "${spec.q[lang]}"`);
      }
      for (const locale of LANGS) {
        const puzzle = maps[locale].get(id);
        for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
        Object.assign(puzzle, content(spec, locale, at, topic), { learning: { skillId: lesson.skillId,
          prerequisiteSkillIds: [...lesson.prerequisiteSkillIds], role, representation: spec.rep, reasoningSteps: slot < 8 ? steps : spec.steps } });
      }
      if (spec.list) at.choice++;
      if (spec.type === 'compare') at.compare++;
      pathIds.add(id);
    });
    const tasks = ids.map(id => maps.en.get(id));
    if (!mixAllowed(tasks)) problems.push(`${lesson.id}: mix the activity formats ${tasks.map(p => p.type).join()}`);
    assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.payload, p.choices]))).size, 10, `${lesson.id}: ten different tasks`);
  });
  assert.deepEqual(problems, [], 'Questions stay short, hints keep the answer to themselves and lessons mix formats');
}

export function applyNumbersPath(content) {
  applyTrack(content, { difficulty: 'easy', topicId: 'numbers', plans: EASY_NUMBERS, pathIds: numbersPathIds, topic: 'comparison' });
}
