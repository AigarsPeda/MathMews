import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { EASY_CAPACITY } from './capacity-easy.mjs';
import { MEDIUM_CAPACITY } from './capacity-medium.mjs';
import { HARD_CAPACITY } from './capacity-hard.mjs';

/**
 * The capacity learning path, wave 9. Thirty lessons, one idea each: easy fills, compares and counts cups, medium reads
 * finer scales and works across litres and millilitres, hard measures volume and plans with containers. This pass runs
 * after the generated everyday topics and rewrites their capacity puzzles in place, so ids, order and skills stay and
 * saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras. Slot 5 and slot 10 usually review.
 */
const LESSONS = { ...EASY_CAPACITY, ...MEDIUM_CAPACITY, ...HARD_CAPACITY };
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
/** Which slots are typed (w) or judged (j). Other slots offer three answers. A lesson may set its own `formats`. */
const FORMATS = ['', '', 'w', '', '', 'j', 'w', '', 'w', 'j'];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const capacityPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}

/** An amount never breaks from its unit at the end of a line. */
const unbroken = text => text.replace(/(\d) (?=(?:ml|l|L|мл|л|cm³|см³|cm|см)(?!\p{L}))/gu, '$1\u00a0');
const tidy = texts => Object.fromEntries(LANGS.map(lang => [lang, unbroken(texts[lang])]));
const polish = spec => ({ ...spec, q: tidy(spec.q), exp: tidy(spec.exp), list: spec.list.map(tidy) });

const problems = [];
function checkEasyLength(question, id) {
  for (const lang of LANGS) {
    const count = question[lang].trim().split(/\s+/).length;
    if (count > 12) problems.push(`${id}/${lang}: ${count} words in "${question[lang]}"`);
  }
}
/** A hint teaches with other numbers: it never prints this puzzle's answer. */
function checkHint(hint, answer, id) {
  for (const lang of LANGS) {
    const found = hint[lang].match(/\d+(?:[.,]\d+)?/g)?.map(n => Number(n.replace(',', '.'))) ?? [];
    const target = answer[lang].match(/\d+(?:[.,]\d+)?/g) ?? [];
    if (target.length === 1 && found.includes(Number(target[0].replace(',', '.')))) problems.push(`${id}/${lang}: hint shows the answer ${answer[lang]}`);
  }
}

/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}

function content(spec, choices, correctIndex, hint, locale, slot, format) {
  const object = { type: 'multiple_choice', topic: 'capacity', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale],
    choices: choices.map(c => c[locale]), correctIndex };
  if (spec.fullnessPicture) object.fullnessPicture = { ...spec.fullnessPicture, label: spec.fullnessPicture.label[locale] };
  if (spec.model) object.everyday = { model: { ...spec.model, label: spec.model.label[locale] } };
  if (format) {
    assert.ok(spec.model, `A typed or judged answer needs the picture on screen: ${spec.q.en}`);
    // A judged card already opens with "Minka says", so its story cannot quote Minka too.
    assert.ok(format !== 'j' || !spec.q.en.includes('Minka'), `Judged story quotes Minka: ${spec.q.en}`);
    const { answer, wrong } = responseExample(object, locale);
    object.response = format === 'w' ? { kind: 'write', answer: answer.replace(',', '.'), format: 'number' }
      : { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
  }
  return object;
}

export function applyCapacityPath({ puzzles, lessons, pathExtras, everydayReviews }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(Object.values(puzzles[locale]).flat().map(p => [p.id, p]))]));
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'capacity');
    assert.equal(entries.length, 10);
    let position = 0;
    entries.forEach((lesson, index) => {
      const plan = LESSONS[lesson.id];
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
      plan.puzzles.forEach((authored, slot) => {
        const spec = polish(authored);
        const id = ids[slot];
        const reviewed = spec.review ? LESSONS[spec.review] : undefined;
        const reviewedSkill = reviewed && lessons.find(l => l.id === spec.review).skillId;
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
        // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
        const role = spec.review || (!index && slot >= 8) ? 'review' : slot >= 4 ? 'application' : 'practice';
        // A review of an earlier lesson shows that lesson's method; its progress still counts here.
        const hint = tidy(spec.hint ?? reviewed?.hint ?? plan.hint);
        const target = position++ % 3;
        const choices = arrange(spec.list, target);
        sameNumbers(spec.q, `${id} question`);
        sameNumbers(spec.exp, `${id} explanation`);
        sameNumbers(hint, `${id} hint`);
        checkHint(hint, spec.list[0], id);
        if (difficulty === 'easy') checkEasyLength(spec.q, id);
        for (const locale of LANGS) {
          const puzzle = maps[locale].get(id);
          for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
          Object.assign(puzzle, content(spec, choices, target, hint, locale, slot, (plan.formats ?? FORMATS)[slot]), { learning: { skillId: lesson.skillId,
            prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: spec.steps } });
        }
        capacityPathIds.add(id);
      });
      const tasks = ids.map(id => maps.en.get(id));
      assert.equal(tasks.filter(p => p.learning.role === 'review').length, 2, `${lesson.id}: two review puzzles`);
      assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.everyday]))).size, 10, `${lesson.id}: ten different tasks`);

      everydayReviews[lesson.id] = Array.from({ length: 12 }, (_, i) => {
        const spec = polish(plan.daily(i));
        assert.ok(spec.model, `${lesson.id}: a daily review shows a picture`);
        sameNumbers(spec.q, `${lesson.id} daily ${i} question`);
        sameNumbers(spec.exp, `${lesson.id} daily ${i} explanation`);
        if (difficulty === 'easy') checkEasyLength(spec.q, `${lesson.id} daily ${i}`);
        const correctIndex = i % 3;
        return { prompt: spec.q, explanation: spec.exp, correctIndex, model: spec.model, choices: arrange(spec.list, correctIndex) };
      });
    });
  }
  assert.deepEqual(problems, [], 'Easy questions stay short and hints keep the answer to themselves');
}
