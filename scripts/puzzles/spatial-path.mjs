import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed } from './activity-mix.mjs';
import { EASY_SPATIAL } from './spatial-easy.mjs';
import { MEDIUM_SPATIAL } from './spatial-medium.mjs';
import { HARD_SPATIAL } from './spatial-hard.mjs';

/**
 * The spatial learning path, wave 10. Thirty lessons, one idea each: easy counts sides and corners, hops and
 * mirrors; medium folds shapes, uses both mirrors, moves, turns and map points; hard adds anticlockwise turns,
 * the way back and shortcuts. This pass runs after the generated everyday topics and rewrites their spatial
 * puzzles in place, so ids, order and skills stay and saves remain valid.
 * Slot order: seven practice puzzles, the challenge, then two path extras.
 */
const LESSONS = { ...EASY_SPATIAL, ...MEDIUM_SPATIAL, ...HARD_SPATIAL };
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
/** Which slots are typed (w: a number, or any square of the board) or judged (j). Other slots offer three answers. */
const FORMATS = ['', '', 'w', '', '', 'j', 'w', '', 'w', 'j'];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const spatialPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}

const problems = [];
function checkEasyLength(question, id) {
  for (const lang of LANGS) {
    const count = question[lang].trim().split(/\s+/).length;
    if (count > 12) problems.push(`${id}/${lang}: ${count} words in "${question[lang]}"`);
  }
}
/** A hint teaches with another example: it never prints this puzzle's count. */
function checkHint(hint, answer, id) {
  for (const lang of LANGS) {
    const found = hint[lang].match(/\d+/g) ?? [];
    const target = answer[lang].match(/\d+/g) ?? [];
    if (target.length === 1 && found.includes(target[0])) problems.push(`${id}/${lang}: hint shows the answer ${answer[lang]}`);
  }
}
/** Picture help keeps its own board, so no puzzle repeats it. */
const HELP_BOARDS = new Set(['translate/3/7/2,-1', 'rotate/3/2/1/true', 'rotate/3/2/1/false', 'reflect/4/5/vertical', 'reflect/4/2/horizontal']);
const boardKey = m => m.task === 'translate' ? `translate/${m.size}/${m.start}/${m.dx},${m.dy}`
  : m.task === 'rotate' ? `rotate/${m.size}/${m.start}/${m.turns}/${m.clockwise !== false}` : `reflect/${m.size}/${m.start}/${m.axis ?? 'vertical'}`;

/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}
const worded = (model, locale) => ({ ...model, label: model.label[locale] });

function content(spec, target, hint, locale, slot, format) {
  const base = { topic: 'spatial', hint: hint[locale], explanation: spec.exp[locale] };
  if (spec.map) {
    const { payload, response } = spec.map;
    const checked = response?.kind === 'choose'
      ? { kind: 'choose', options: arrange(response.options, target), correctIndex: target } : response;
    return { ...base, type: 'coordinate_map', helpTemplate: 'coordinate_map', question: spec.q[locale],
      payload: structuredClone(payload), ...(checked && { response: structuredClone(checked) }) };
  }
  const choices = arrange(spec.list, target).map(c => c[locale]);
  const judgedBoard = format === 'j' && spec.model.kind === 'grid';
  const object = { ...base, type: 'multiple_choice', question: (judgedBoard ? spec.jq : spec.q)[locale], choices, correctIndex: target,
    everyday: { model: worded(spec.model, locale) } };
  const answer = choices[target], wrong = choices.filter((_, i) => i !== target);
  if (format === 'w') object.response = { kind: 'write', answer, format: 'number' };
  // Some claims are right, so "False" is never a safe guess.
  if (format === 'j') object.response = { kind: 'judge', proposed: spec.claim ? answer : wrong[slot % wrong.length], isCorrect: !!spec.claim };
  return object;
}

export function applySpatialPath({ puzzles, lessons, pathExtras, everydayReviews }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(Object.values(puzzles[locale]).flat().map(p => [p.id, p]))]));
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'spatial');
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
        if (spec.review) assert.equal(spec.review, entries[index - 1]?.id, `${id}: reviews the lesson before`);
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
        // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
        const role = spec.review || (!index && slot >= 8) ? 'review' : slot >= 4 ? 'application' : 'practice';
        // A review of the earlier lesson shows that lesson's method; its progress still counts here.
        const hint = spec.hint ?? reviewed?.hint ?? plan.hint;
        let format = spec.map ? '' : (plan.formats ?? FORMATS)[slot];
        // A judged shape card opens with "Minka says", so a story about Minka is typed instead.
        if (format === 'j' && spec.model.kind === 'shapes' && spec.q.en.includes('Minka')) format = 'w';
        if (format === 'j' && spec.model.kind === 'grid') assert.ok(spec.jq, `${id}: a judged board needs a yes-or-no question`);
        const asked = format === 'j' && spec.model.kind === 'grid' ? spec.jq : spec.q;
        const target = position++ % 3;
        sameNumbers(asked, `${id} question`);
        sameNumbers(spec.exp, `${id} explanation`);
        sameNumbers(hint, `${id} hint`);
        checkHint(hint, spec.list[0], id);
        if (difficulty === 'easy') checkEasyLength(asked, id);
        if (spec.model?.kind === 'grid') assert.ok(!HELP_BOARDS.has(boardKey(spec.model)), `${id}: the help picture already shows this board`);
        for (const locale of LANGS) {
          const puzzle = maps[locale].get(id);
          for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
          Object.assign(puzzle, content(spec, target, hint, locale, slot, format), { learning: { skillId: lesson.skillId,
            prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: slot < 8 ? steps : spec.steps } });
        }
        spatialPathIds.add(id);
      });
      const tasks = ids.map(id => maps.en.get(id));
      assert.equal(tasks.filter(p => p.learning.role === 'review').length, 2, `${lesson.id}: two review puzzles`);
      if (!mixAllowed(tasks)) problems.push(`${lesson.id}: mix the activity formats ${tasks.map(p => p.response?.kind ?? p.type).join()}`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.everyday ?? p.payload]))).size, 10, `${lesson.id}: ten different tasks`);

      // The map lesson keeps its coordinate daily review.
      if (!plan.daily) return;
      everydayReviews[lesson.id] = Array.from({ length: 12 }, (_, i) => {
        const spec = plan.daily(i);
        sameNumbers(spec.q, `${lesson.id} daily ${i} question`);
        sameNumbers(spec.exp, `${lesson.id} daily ${i} explanation`);
        if (difficulty === 'easy') checkEasyLength(spec.q, `${lesson.id} daily ${i}`);
        const correctIndex = i % 3;
        return { prompt: spec.q, explanation: spec.exp, correctIndex, model: spec.model, choices: arrange(spec.list, correctIndex) };
      });
      const days = new Set(everydayReviews[lesson.id].map(day => JSON.stringify([day.prompt.en, day.model])));
      if (days.size < 12) problems.push(`${lesson.id}: only ${days.size} different daily reviews`);
    });
  }
  assert.deepEqual(problems, [], 'Easy questions stay short, hints keep the answer to themselves and days differ');
}
