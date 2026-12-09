import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { EASY_PATTERNS } from './patterns-easy.mjs';
import { HARD_PATTERNS } from './patterns-hard.mjs';

/**
 * The patterns learning path, wave 11. Twenty lessons, one idea each: easy repeats, steps, machines and mending; hard
 * doubling, two-step machines, rules from pairs, growing jumps, square numbers and the n-th number. This pass runs
 * after the other path passes and rewrites the pattern puzzles in place, so ids, order and skills stay and saves remain
 * valid. Slot order follows the lesson's levels: four practice puzzles, the challenge, three more, two path extras.
 */
const LESSONS = { ...EASY_PATTERNS, ...HARD_PATTERNS };
const LANGS = ['en', 'lv', 'ru'];
const KEEP = new Set(['id', 'difficulty', 'ageRange']);
/** The order a lesson is played for variety: the activity mix reads practice, the group, the challenge and the extras. */
const PLAY_ORDER = [0, 1, 2, 3, 5, 6, 7, 4, 8, 9];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const patternsPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the rule. */
const problems = [];
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  for (const lang of ['lv', 'ru']) if (digits(texts[lang]) !== digits(texts.en)) problems.push(`${where}: ${lang} numbers differ: ${texts.en} / ${texts[lang]}`);
}
function checkEasyLength(question, id) {
  for (const lang of LANGS) {
    const count = question[lang].trim().split(/\s+/).length;
    if (count > 12) problems.push(`${id}/${lang}: ${count} words in "${question[lang]}"`);
  }
}
/** A hint teaches with other numbers: it never prints this puzzle's answer, a missing tile or the winning rule. */
function checkHint(hint, spec, id) {
  const answers = spec.payload?.solution?.map(n => ({ en: String(n), lv: String(n), ru: String(n) })) ?? [spec.list[0]];
  for (const answer of answers) for (const lang of LANGS) {
    const text = hint[lang], wanted = answer[lang];
    const numbers = text.match(/\d+/g) ?? [];
    const found = /^\d+$/.test(wanted) ? numbers.includes(wanted) : /^[+−×÷]\d/.test(wanted) && text.includes(wanted);
    if (found) problems.push(`${id}/${lang}: hint shows the answer ${wanted}: ${text}`);
  }
}

/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}

function content(spec, target, hint, locale, slot) {
  const object = { type: spec.type, topic: 'patterns', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale] };
  if (spec.payload) object.payload = structuredClone(spec.payload);
  if (spec.list) {
    const choices = arrange(spec.list, target).map(c => c[locale]);
    if (spec.type === 'multiple_choice') object.choices = choices;
    else object.payload.choices = choices;
    object.correctIndex = target;
  }
  if (spec.model) object.everyday = { model: { ...structuredClone(spec.model), label: spec.model.label[locale],
    rows: spec.model.rows.map(row => ({ ...row, name: row.name[locale] })) } };
  if (spec.format) {
    const { answer, wrong } = responseExample(object, locale);
    object.response = spec.format === 'w' ? { kind: 'write', answer, format: 'number' }
      : { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
  }
  return object;
}

export function applyPatternsPath({ puzzles, lessons, pathExtras, everydayReviews }) {
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(Object.values(puzzles[locale]).flat().map(p => [p.id, p]))]));
  for (const difficulty of ['easy', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'patterns');
    assert.equal(entries.length, 10);
    let position = 0;
    entries.forEach((lesson, index) => {
      const plan = LESSONS[lesson.id], previous = entries[index - 1];
      assert.ok(plan, `${lesson.id}: no plan`);
      assert.deepEqual(lesson.prerequisiteSkillIds, previous ? [previous.skillId] : [], `${lesson.id}: skill chain`);
      assert.deepEqual(lesson.levels.map(level => level.kind), ['practice', 'practice', 'practice', 'practice', 'challenge', 'boss'], `${lesson.id}: level order`);
      lesson.title = trio(plan.title);
      lesson.description = trio(plan.description);
      for (const level of lesson.levels) {
        const text = level.kind === 'challenge' ? plan.challenge : plan;
        level.title = trio(text.title);
        level.description = trio(text.description);
      }
      const ids = [...lesson.levels.flatMap(level => level.puzzleIds), ...pathExtras[lesson.id]];
      const specs = plan.puzzles();
      assert.equal(ids.length, 10, `${lesson.id}: ten puzzle slots`);
      assert.equal(specs.length, 10, `${lesson.id}: ten puzzles`);
      // One puzzle of the group and both path extras go back to the lesson before; the first lesson has none.
      const reviews = specs.flatMap((spec, slot) => spec.review ? [`${slot}:${spec.review}`] : []);
      if (previous) for (const slot of [6, 8, 9]) if (!reviews.includes(`${slot}:${previous.id}`)) problems.push(`${lesson.id}: slot ${slot} reviews ${previous.id}, has ${reviews}`);
      let steps = 1;
      specs.forEach((spec, slot) => {
        // Within the eight path levels the reasoning never gets shorter.
        if (slot < 8) steps = Math.max(steps, spec.steps);
        const id = ids[slot];
        const reviewed = spec.review ? LESSONS[spec.review] : undefined;
        const reviewedSkill = reviewed && lessons.find(l => l.id === spec.review).skillId;
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
        // The first lesson has nothing earlier to review, so its two extras repeat its own skill.
        const role = spec.review || (!index && slot >= 8) ? 'review' : slot >= 4 ? 'application' : 'practice';
        assert.ok(slot === 4 || slot >= 8 || spec.type !== 'repair_pattern', `${id}: mending belongs to the challenge or an extra`);
        // A review of an earlier lesson shows that lesson's method; its progress still counts here.
        const hint = spec.hint ?? (reviewed ?? plan).hints[spec.kind];
        assert.ok(hint, `${id}: no ${spec.kind} hint`);
        const target = position++ % 3;
        sameNumbers(spec.q, `${id} question`);
        sameNumbers(spec.exp, `${id} explanation`);
        sameNumbers(hint, `${id} hint`);
        checkHint(hint, spec, id);
        if (difficulty === 'easy') checkEasyLength(spec.q, id);
        // A judged card already opens with "Minka says".
        if (spec.format === 'j' && spec.q.en.includes('Minka')) problems.push(`${id}: a judged question does not quote Minka: ${spec.q.en}`);
        for (const locale of LANGS) {
          const puzzle = maps[locale].get(id);
          for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
          Object.assign(puzzle, content(spec, target, hint, locale, slot), { learning: { skillId: lesson.skillId,
            prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: slot < 8 ? steps : spec.steps } });
        }
        patternsPathIds.add(id);
      });
      const tasks = PLAY_ORDER.map(slot => maps.en.get(ids[slot]));
      assert.equal(tasks.filter(p => p.learning.role === 'review').length >= (index ? 3 : 2), true, `${lesson.id}: review puzzles`);
      if (!mixAllowed(tasks)) problems.push(`${lesson.id}: mix the activity formats ${tasks.map(p => p.response?.kind ?? p.type).join()}`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.payload, p.everyday]))).size, 10, `${lesson.id}: ten different tasks`);
      assert.equal(new Set(tasks.map(p => p.question)).size, 10, `${lesson.id}: ten different questions`);

      everydayReviews[lesson.id] = Array.from({ length: 12 }, (_, i) => {
        const spec = plan.daily(i);
        sameNumbers(spec.q, `${lesson.id} daily ${i} question`);
        sameNumbers(spec.exp, `${lesson.id} daily ${i} explanation`);
        if (difficulty === 'easy') checkEasyLength(spec.q, `${lesson.id} daily ${i}`);
        const correctIndex = i % 3;
        return { prompt: spec.q, explanation: spec.exp, correctIndex, choices: arrange(spec.list, correctIndex) };
      });
      const days = new Set(everydayReviews[lesson.id].map(day => day.prompt.en));
      if (days.size < 12) problems.push(`${lesson.id}: only ${days.size} different daily reviews`);
    });
  }
  assert.deepEqual(problems, [], 'Patterns: same numbers in every language, short easy questions, hints that keep the answer');
}
