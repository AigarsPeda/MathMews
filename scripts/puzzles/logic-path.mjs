import assert from 'node:assert/strict';
import { russianOverrides } from './russian-content.mjs';
import { trio } from './addition-path.mjs';
import { mixAllowed } from './activity-mix.mjs';
import { HARD_LOGIC } from './logic-lessons.mjs';

/**
 * The hard logic learning path, wave 8. Ids, order and skills stay, so saves remain valid.
 * Slot order: practice 1-4, three more puzzles, the challenge, review 1-2. In play the challenge comes before those three.
 * Russian is written next to English and Latvian, so every count agrees with its noun.
 */

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const logicPathIds = new Set();

const LANGS = ['en', 'lv', 'ru'];
const CLEAN = new Set(['id', 'difficulty', 'ageRange']);

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}
const inLocale = (value, locale) => typeof value === 'object' ? value[locale] : value;
/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...others] = list;
  others.splice(target, 0, answer);
  return others;
}

function content(spec, hint, target, locale) {
  const object = { type: spec.type, topic: 'logic', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale] };
  if (spec.payload) object.payload = structuredClone(spec.payload);
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.list) {
    const choices = arrange(spec.list.map(value => String(inLocale(value, locale))), target);
    assert.equal(new Set(choices).size, 3, `three different choices: ${choices}`);
    if (spec.type === 'fix_mistake') object.payload = { wrongWork: [spec.work], choices };
    else object.choices = choices;
    object.correctIndex = target;
  }
  if (spec.helpTemplate) object.helpTemplate = spec.helpTemplate;
  return object;
}

/** A hint teaches the method with other numbers, so it never spells out this puzzle's answer. */
function checkHint(object, id, locale) {
  const choices = object.choices ?? object.payload?.choices;
  if (!choices || object.correctIndex === undefined) return;
  const answer = choices[object.correctIndex];
  if (!/^\d+$/.test(answer)) return;
  assert.ok(!new RegExp(`(?<![\\p{L}\\d])${answer}(?![\\p{L}\\d])`, 'u').test(object.hint), `${id}/${locale}: the hint contains the answer ${answer}`);
}

export function applyLogicPath({ puzzles, lessons, pathExtras }) {
  const entries = lessons.filter(l => l.difficulty === 'hard' && l.topicId === 'logic');
  assert.equal(entries.length, 10);
  let position = 0;
  const claims = [];
  entries.forEach((lesson, index) => {
    const plan = HARD_LOGIC[lesson.id];
    assert.ok(plan, `${lesson.id}: no plan`);
    assert.deepEqual(lesson.prerequisiteSkillIds, index ? [entries[index - 1].skillId] : [], `${lesson.id}: skill chain`);
    lesson.title = trio(plan.title);
    lesson.description = trio(plan.description);
    for (const level of lesson.levels) {
      const words = level.kind === 'challenge' ? plan.challenge : plan;
      level.title = trio(words.title);
      level.description = trio(words.description);
    }
    const single = lesson.levels.filter(l => l.kind === 'practice' && l.puzzleIds.length === 1);
    const group = lesson.levels.filter(l => l.kind !== 'challenge' && l.puzzleIds.length > 1);
    const timed = lesson.levels.filter(l => l.kind === 'challenge');
    const ids = [...single, ...group, ...timed].flatMap(l => l.puzzleIds).concat(pathExtras[lesson.id]);
    assert.equal(ids.length, 10, `${lesson.id}: ten puzzles`);
    assert.deepEqual([plan.practice.length, plan.boss.length, plan.extra.length], [4, 3, 2], `${lesson.id}: slot plan`);
    const specs = [...plan.practice, ...plan.boss, plan.stretch, ...plan.extra];
    specs.forEach((spec, slot) => {
      const id = ids[slot];
      const reviewed = spec.review ? HARD_LOGIC[spec.review] : undefined;
      const reviewedSkill = reviewed && lessons.find(l => l.id === spec.review).skillId;
      const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
      // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
      const role = spec.review || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice';
      assert.ok(slot < 8 || !index || spec.review === entries[index - 1].id, `${id}: the extras review the previous lesson`);
      // A review of an earlier lesson shows that lesson's method; its progress still counts here.
      const hint = spec.hint ?? reviewed?.hint ?? plan.hint;
      const target = spec.list ? position++ % 3 : 0;
      // Only a deduction goes without picture help; every other choice question names a worked example.
      assert.ok(spec.type !== 'multiple_choice' || spec.helpTemplate || spec.deduction, `${id}: name a help example`);
      sameNumbers(spec.q, `${id} question`);
      sameNumbers(spec.exp, `${id} explanation`);
      sameNumbers(hint, `${id} hint`);
      const versions = Object.fromEntries(LANGS.map(locale => [locale, content(spec, hint, target, locale)]));
      for (const locale of LANGS) checkHint(versions[locale], id, locale);
      for (const locale of ['en', 'lv']) {
        const puzzle = puzzles[locale].hard.find(p => p.id === id);
        for (const key of Object.keys(puzzle)) if (!CLEAN.has(key)) delete puzzle[key];
        Object.assign(puzzle, versions[locale], { learning: { skillId: lesson.skillId, prerequisiteSkillIds: prerequisites,
          role, representation: spec.rep, reasoningSteps: spec.steps } });
      }
      const { question, hint: ruHint, explanation, choices, payload } = versions.ru;
      russianOverrides.set(id, { question, hint: ruHint, explanation, ...(choices && { choices }), ...(payload && { payload }) });
      logicPathIds.add(id);
      if (spec.type === 'true_false') claims.push(spec.q.en);
    });
    const tasks = ids.map(id => puzzles.en.hard.find(p => p.id === id));
    assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
    assert.equal(new Set(tasks.map(p => JSON.stringify([p.type, p.question, p.payload]))).size, 10, `${lesson.id}: ten different tasks`);
  });
  assert.equal(new Set(claims).size, claims.length, 'No claim is judged twice');
}
