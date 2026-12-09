import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { EASY_TIME } from './time-easy.mjs';
import { MEDIUM_TIME } from './time-medium.mjs';
import { HARD_TIME } from './time-hard.mjs';

/**
 * The time learning path, wave 6. Thirty lessons, one idea each: easy reads whole and half hours, medium counts minutes,
 * hard plans with the 24-hour clock. This pass runs after the generated everyday topics and rewrites their time puzzles
 * in place, so ids, order and skills stay and saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras.
 */
const LESSONS = { ...EASY_TIME, ...MEDIUM_TIME, ...HARD_TIME };
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
/** Which slots are typed (w) or judged (j). Other slots offer three answers. A lesson may set its own `formats`. */
const FORMATS = ['', '', 'w', '', '', 'j', 'w', '', 'w', 'j'];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const timePathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}

const tooLong = [];
function checkEasyLength(question, id) {
  for (const lang of LANGS) {
    const count = question[lang].trim().split(/\s+/).length;
    if (count > 12) tooLong.push(`${id}/${lang}: ${count} words in "${question[lang]}"`);
  }
}

const choiceIn = (choice, locale) => typeof choice === 'string' ? choice : choice[locale];
/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}

function content(spec, choices, correctIndex, hint, locale, slot, format) {
  const object = { type: 'multiple_choice', topic: 'time', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale],
    choices: choices.map(c => choiceIn(c, locale)), correctIndex };
  if (spec.model) object.everyday = { model: { ...spec.model, label: spec.model.label[locale] } };
  if (format) {
    assert.ok(spec.model, `A typed or judged answer needs the clock on screen: ${spec.q.en}`);
    // A judged card already opens with "Minka says", so its story cannot quote Minka too.
    assert.ok(format !== 'j' || !spec.q.en.includes('Minka'), `Judged story quotes Minka: ${spec.q.en}`);
    const { answer, wrong } = responseExample(object, locale);
    object.response = format === 'w' ? { kind: 'write', answer, format: answer.includes(':') ? 'clock' : 'number' }
      : { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
  }
  return object;
}

export function applyTimePath({ puzzles, lessons, pathExtras, everydayReviews }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(Object.values(puzzles[locale]).flat().map(p => [p.id, p]))]));
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'time');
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
        const words = level.kind === 'challenge' ? plan.challenge : plan;
        level.title = trio(words.title);
        level.description = trio(words.description);
      }
      const ids = [...lesson.levels.flatMap(level => level.puzzleIds), ...pathExtras[lesson.id]];
      assert.equal(ids.length, 10, `${lesson.id}: ten puzzle slots`);
      plan.puzzles.forEach((spec, slot) => {
        const id = ids[slot];
        const reviewed = spec.review ? LESSONS[spec.review] : undefined;
        const reviewedSkill = reviewed && lessons.find(l => l.id === spec.review).skillId;
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
        // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
        const role = spec.review || (!index && slot >= 8) ? 'review' : slot >= 4 ? 'application' : 'practice';
        // A review of an earlier lesson shows that lesson's method; its progress still counts here.
        const hint = spec.hint ?? reviewed?.hint ?? plan.hint;
        const target = position++ % 3;
        const choices = arrange(spec.list, target);
        sameNumbers(spec.q, `${id} question`);
        sameNumbers(spec.exp, `${id} explanation`);
        sameNumbers(hint, `${id} hint`);
        if (difficulty === 'easy') checkEasyLength(spec.q, id);
        for (const locale of LANGS) {
          const puzzle = maps[locale].get(id);
          for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
          Object.assign(puzzle, content(spec, choices, target, hint, locale, slot, (plan.formats ?? FORMATS)[slot]), { learning: { skillId: lesson.skillId,
            prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: spec.steps } });
        }
        timePathIds.add(id);
      });
      const tasks = ids.map(id => maps.en.get(id));
      assert.equal(tasks.filter(p => p.learning.role === 'review').length, 2, `${lesson.id}: two review puzzles`);
      assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.everyday]))).size, 10, `${lesson.id}: ten different tasks`);

      everydayReviews[lesson.id] = Array.from({ length: 12 }, (_, i) => {
        const spec = plan.daily(i);
        assert.ok(spec.model, `${lesson.id}: a daily review shows the clock`);
        sameNumbers(spec.q, `${lesson.id} daily ${i} question`);
        sameNumbers(spec.exp, `${lesson.id} daily ${i} explanation`);
        if (difficulty === 'easy') checkEasyLength(spec.q, `${lesson.id} daily ${i}`);
        const correctIndex = i % 3;
        return { prompt: spec.q, explanation: spec.exp, correctIndex, model: spec.model,
          choices: arrange(spec.list, correctIndex).map(c => Object.fromEntries(LANGS.map(locale => [locale, choiceIn(c, locale)]))) };
      });
    });
  }
  assert.deepEqual(tooLong, [], 'Easy questions stay within 12 words');
}
