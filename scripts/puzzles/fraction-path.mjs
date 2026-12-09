import assert from 'node:assert/strict';
import { russianOverrides } from './russian-content.mjs';
import { W, trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { EASY_FRACTIONS } from './fraction-easy.mjs';
import { MEDIUM_FRACTIONS } from './fraction-medium.mjs';
import { HARD_FRACTIONS } from './fraction-hard.mjs';

/**
 * The fraction learning path (easy, medium and hard), wave 3. One idea per lesson, small steps, repetition.
 * Every lesson keeps its eight path puzzles plus two path reviews, its ids and its skill, so saves stay valid.
 * Slot order (the order of play): practice 1-4, boss 1-3, challenge, review 1-2.
 * Russian is written next to English and Latvian, so every count agrees with its noun.
 */
const LESSONS = { ...EASY_FRACTIONS, ...MEDIUM_FRACTIONS, ...HARD_FRACTIONS };

/** Lessons whose four practice puzzles connect fraction strips and number lines (guided three times, then alone). */
export const FRACTION_BOARD_LESSONS = ['easy-fractions-pictures', 'easy-fractions-explore-3', 'easy-fractions-explore-8',
  'medium-fractions-equivalent', 'medium-fractions-explore-3', 'medium-fractions-explore-4'];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const fractionPathIds = new Set();

const CLEAN = new Set(['id', 'difficulty', 'ageRange']);
const LANGS = ['en', 'lv', 'ru'];
const decimalComma = value => value.replace(/(\d)\.(?=\d)/g, '$1,');
/** A shared maths string gets a decimal comma outside English; a worded value carries all three languages. */
const localized = (value, locale) => typeof value === 'string' ? locale === 'en' ? value : decimalComma(value) : value[locale];

function content(spec, hint, locale, slot) {
  const object = { type: spec.type, topic: 'fractions', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale] };
  if (spec.payload) {
    object.payload = structuredClone(spec.payload);
    for (const key of ['choices', 'wrongWork']) if (object.payload[key]) object.payload[key] = object.payload[key].map(v => localized(v, locale));
    for (const key of ['statement', 'optionA', 'optionB']) if (object.payload[key]) object.payload[key] = localized(object.payload[key], locale);
  }
  if (spec.choices) object.choices = spec.choices.map(v => localized(v, locale));
  if (spec.correctIndex !== undefined) object.correctIndex = spec.correctIndex;
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.taskVisual) object.taskVisual = structuredClone(spec.taskVisual);
  if (spec.fractionExample) object.fractionExample = structuredClone(spec.fractionExample);
  if (spec.helpTemplate) object.helpTemplate = spec.helpTemplate;
  if (spec.response) {
    const response = structuredClone(spec.response);
    if (response.kind === 'write') response.answer = response.answer.replace(',', '.');
    if (response.kind === 'judge') response.proposed = localized(response.proposed, locale);
    object.response = response;
  }
  if (spec.respondBoard) {
    // A place-value board can also be answered by naming the groups it should hold.
    const { answer, wrong, prompt: shared } = responseExample(object, locale);
    const prompt = spec.prompt?.[locale] ?? shared;
    if (spec.respondBoard === 'judge') object.response = { kind: 'judge', proposed: answer, isCorrect: true, prompt };
    else {
      const options = wrong.slice(0, 2);
      options.splice(slot % 3, 0, answer);
      object.response = { kind: 'choose', options, correctIndex: slot % 3, prompt };
    }
  }
  return object;
}

const tooLong = [];
function checkEasyLength(spec, id) {
  for (const lang of LANGS) {
    const words = spec.q[lang].trim().split(/\s+/).length;
    if (words > 12) tooLong.push(`${id}/${lang}: ${words} words in "${spec.q[lang]}"`);
  }
}

export function applyFractionPath({ puzzles, lessons, pathExtras }) {
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'fractions');
    assert.equal(entries.length, 10);
    // Answer positions rotate; comparisons alternate which side is larger.
    let position = 0, side = 0;
    entries.forEach((lesson, index) => {
      const plan = LESSONS[lesson.id];
      assert.ok(plan, `${lesson.id}: no plan`);
      lesson.title = trio(plan.title);
      lesson.description = trio(plan.description);
      const title = plan.title;
      for (const level of lesson.levels.filter(l => l.kind === 'challenge')) {
        level.title = { en: `${title.en}: against the clock`, lv: `${title.lv}: sacensība ar laiku`, ru: `${title.ru}: на время` };
        level.description = { en: 'Solve the puzzle before time runs out.', lv: 'Atrisini uzdevumu, pirms beidzas laiks.', ru: 'Реши задачу, пока не вышло время.' };
      }
      const pick = kind => lesson.levels.filter(l => l.kind === kind && (kind !== 'practice' || l.puzzleIds.length === 1)).flatMap(l => l.puzzleIds);
      const ids = [...pick('practice'), ...pick('boss'), ...pick('challenge'), ...pathExtras[lesson.id]];
      assert.equal(ids.length, 10, `${lesson.id}: ten puzzles`);
      const existing = ids.map(id => puzzles.en[difficulty].find(p => p.id === id));
      const specs = plan.puzzles(existing);
      assert.equal(specs.length, 10, `${lesson.id}: ten plans`);
      specs.forEach((spec, slot) => {
        if (spec.rotate) {
          const key = spec.type === 'fraction_equivalent' || spec.type === 'fix_mistake' ? spec.payload : spec;
          const list = key.choices, target = spec.type === 'compare' ? 0 : position++ % 3;
          if (spec.type !== 'compare') {
            const [answer, ...wrong] = list;
            wrong.splice(target, 0, answer);
            key.choices = wrong;
            spec.correctIndex = target;
          }
        }
        if (spec.type === 'compare') {
          const target = side++ % 2;
          const [bigger, smaller] = [spec.payload.optionA, spec.payload.optionB];
          spec.payload = { optionA: target ? smaller : bigger, optionB: target ? bigger : smaller };
          spec.correctIndex = target;
        }
        if (spec.response?.kind === 'write') spec.response.answer = String(spec.choices[spec.correctIndex].en ?? spec.choices[spec.correctIndex]);
        if (spec.response?.kind === 'judge') spec.response.proposed = spec.choices[spec.correctIndex];
        if (difficulty === 'easy') checkEasyLength(spec, ids[slot]);
        const reviewed = spec.review ? [LESSONS[spec.review]] : [];
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds,
          ...reviewed.map(r => lessons.find(l => LESSONS[l.id] === r).skillId)])];
        const role = spec.review || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice';
        // A review of an earlier lesson shows that lesson's method; its progress still counts here.
        const hint = spec.hint ?? (spec.review && LESSONS[spec.review].hint) ?? plan.hint;
        for (const locale of ['en', 'lv']) {
          const target = puzzles[locale][difficulty].find(p => p.id === ids[slot]);
          for (const key of Object.keys(target)) if (!CLEAN.has(key)) delete target[key];
          Object.assign(target, content(spec, hint, locale, slot), { learning: { skillId: lesson.skillId, prerequisiteSkillIds: prerequisites,
            role, representation: spec.rep, reasoningSteps: plan.steps ? Number(plan.steps[slot]) : 1 } });
        }
        const ru = content(spec, hint, 'ru', slot);
        russianOverrides.set(ids[slot], { question: ru.question, hint: ru.hint, explanation: ru.explanation,
          ...(ru.choices && { choices: ru.choices }), ...(ru.payload && { payload: ru.payload }), ...(ru.response && { response: ru.response }) });
        fractionPathIds.add(ids[slot]);
      });
      const tasks = ids.map(id => puzzles.en[difficulty].find(p => p.id === id));
      assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.type, p.question, p.payload, p.choices, p.fractionExample]))).size, 10,
        `${lesson.id}: ten different tasks`);
    });
  }
  assert.deepEqual(tooLong, [], 'Easy questions stay within 12 words');
}
