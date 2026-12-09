import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { EASY_DATA } from './data-easy.mjs';
import { MEDIUM_DATA } from './data-medium.mjs';
import { HARD_DATA } from './data-hard.mjs';

/**
 * The data learning path, wave 9. Thirty lessons, one idea each: easy sorts, counts and reads bars, medium works with
 * scales, totals and tables, hard uses mean and range and judges charts. This pass runs after the generated everyday
 * topics and rewrites their data puzzles in place, so ids, order and skills stay and saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras.
 */
const LESSONS = { ...EASY_DATA, ...MEDIUM_DATA, ...HARD_DATA };
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
/** Which slots are typed (w) or judged (j). Other slots offer three answers. A lesson may set its own `formats`. */
const FORMATS = ['', '', 'w', '', '', 'j', 'w', '', 'w', 'j'];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const dataPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}

/** The chart's words in one language. */
const worded = (model, locale) => ({ ...model, label: model.label[locale], ...(model.title && { title: model.title[locale] }),
  ...(model.names && { names: model.names.map(name => name[locale]) }),
  ...(model.rows && { rows: model.rows.map(row => ({ ...row, name: row.name[locale] })) }) });
/** Data is drawn by a chart, never typed into the text as emoji or tally characters. */
const TYPED_PICTURE = /\p{Extended_Pictographic}|卌|\|{2}/u;
const numeric = text => /^\d+$/.test(text);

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

/** A typed or judged answer needs a chart and a number. A judged card opens with "Minka says", so a story about Minka is typed instead. */
function formatFor(spec, wanted) {
  if (!wanted || spec.model?.kind !== 'bars' || !numeric(spec.list[0].en)) return '';
  return wanted === 'j' && spec.q.en.includes('Minka') ? 'w' : wanted;
}

function content(spec, choices, correctIndex, hint, locale, slot, format) {
  const object = { type: 'multiple_choice', topic: 'data', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale],
    choices: choices.map(c => c[locale]), correctIndex };
  if (spec.model) object.everyday = { model: worded(spec.model, locale) };
  if (format) {
    const { answer, wrong } = responseExample(object, locale);
    object.response = format === 'w' ? { kind: 'write', answer, format: 'number' }
      : { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
  }
  return object;
}

export function applyDataPath({ puzzles, lessons, pathExtras, everydayReviews }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(Object.values(puzzles[locale]).flat().map(p => [p.id, p]))]));
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'data');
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
      let steps = 1;
      plan.puzzles.forEach((spec, slot) => {
        // Within the eight path levels the reasoning never gets shorter.
        if (slot < 8) steps = Math.max(steps, spec.steps);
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
        checkHint(hint, spec.list[0], id);
        for (const text of [spec.q, spec.exp, hint]) for (const lang of LANGS) assert.doesNotMatch(text[lang], TYPED_PICTURE, `${id}/${lang}`);
        if (difficulty === 'easy') checkEasyLength(spec.q, id);
        for (const locale of LANGS) {
          const puzzle = maps[locale].get(id);
          for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
          Object.assign(puzzle, content(spec, choices, target, hint, locale, slot, formatFor(spec, (plan.formats ?? FORMATS)[slot])), { learning: { skillId: lesson.skillId,
            prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: slot < 8 ? steps : spec.steps } });
        }
        dataPathIds.add(id);
      });
      const tasks = ids.map(id => maps.en.get(id));
      assert.equal(tasks.filter(p => p.learning.role === 'review').length, 2, `${lesson.id}: two review puzzles`);
      if (!mixAllowed(tasks)) problems.push(`${lesson.id}: mix the activity formats ${tasks.map(p => p.response?.kind ?? 'mc').join()}`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.everyday]))).size, 10, `${lesson.id}: ten different tasks`);

      everydayReviews[lesson.id] = Array.from({ length: 12 }, (_, i) => {
        const spec = plan.daily(i);
        assert.ok(spec.model && numeric(spec.list[0].en), `${lesson.id}: a daily review reads a number from a chart`);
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
