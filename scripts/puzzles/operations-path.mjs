import assert from 'node:assert/strict';
import { russianOverrides } from './russian-content.mjs';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { MEDIUM_OPERATIONS } from './operations-medium.mjs';
import { HARD_OPERATIONS } from './operations-hard.mjs';

/**
 * The operations learning path (medium and hard), wave 4. One idea per lesson, small steps, repetition.
 * Every lesson keeps its eight path puzzles plus two path reviews and its ids and skill, so saves stay valid.
 * Slot order (the order of play): practice 1-4, boss 1-3, challenge, review 1-2.
 * Russian is written next to English and Latvian, so every count agrees with its noun.
 */
const LESSONS = { ...MEDIUM_OPERATIONS, ...HARD_OPERATIONS };

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const operationsPathIds = new Set();

/** Hard lessons teach negative numbers before equations, so the catalogue order follows the plan. */
const HARD_ORDER = Object.keys(HARD_OPERATIONS);
const CLEAN = new Set(['id', 'difficulty', 'ageRange']);

function content(spec, hint, locale, slot) {
  const text = value => typeof value === 'string' ? value : value[locale];
  const object = { type: spec.type, topic: 'operations', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale] };
  if (spec.payload) {
    object.payload = structuredClone(spec.payload);
    if (object.payload.choices) object.payload.choices = object.payload.choices.map(text);
  }
  if (spec.choices) object.choices = spec.choices.map(text);
  if (spec.correctIndex !== undefined) object.correctIndex = spec.correctIndex;
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.helpTemplate) object.helpTemplate = spec.helpTemplate;
  if (spec.respond) {
    // The question already says what to find, so the typed or judged card keeps it.
    const { answer, wrong } = responseExample(object, locale);
    if (spec.respond === 'write') object.response = { kind: 'write', answer, format: 'number' };
    else if (spec.respond === 'judge') object.response = { kind: 'judge', proposed: answer, isCorrect: true };
    else {
      const options = wrong.slice(0, 2);
      options.splice(slot % 3, 0, answer);
      object.response = { kind: 'choose', options, correctIndex: slot % 3 };
    }
  }
  return object;
}

/** The path shows a calculation to fill in, so every working combination must also be right by the order of operations. */
const OPERATORS = ['+', '-', '×', '÷'];
const apply = (a, b, o) => o === '+' ? a + b : o === '-' ? a - b : o === '×' ? a * b : a % b ? NaN : a / b;
function precedence(numbers, operators) {
  const terms = [numbers[0]], signs = [];
  operators.forEach((o, i) => {
    if (o === '×' || o === '÷') terms.push(apply(terms.pop(), numbers[i + 1], o));
    else { signs.push(o); terms.push(numbers[i + 1]); }
  });
  return signs.reduce((value, o, i) => apply(value, terms[i + 1], o), terms[0]);
}
function checkPath({ start, target, steps }, id) {
  const numbers = [start, ...steps.map(s => s.operand)];
  for (let n = 0; n < 4 ** steps.length; n++) {
    const operators = steps.map((_, i) => OPERATORS[Math.floor(n / 4 ** i) % 4]);
    const leftToRight = operators.reduce((value, o, i) => apply(value, steps[i].operand, o), start);
    assert.equal(leftToRight === target, precedence(numbers, operators) === target, `${id}: ${operators.join(' ')} reads two ways`);
  }
}

export function applyOperationsPath({ puzzles, lessons, pathExtras }) {
  const positions = lessons.map((l, i) => [l, i]).filter(([l]) => l.difficulty === 'hard' && l.topicId === 'operations').map(([, i]) => i);
  const wanted = HARD_ORDER.map(id => lessons.find(l => l.id === id));
  assert.equal(positions.length, wanted.length);
  positions.forEach((position, i) => { lessons[position] = wanted[i]; });
  for (const difficulty of ['medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'operations');
    assert.equal(entries.length, 10);
    // Answer positions rotate; comparisons alternate which side is larger.
    let position = 0, side = 0;
    entries.forEach((lesson, index) => {
      const plan = LESSONS[lesson.id];
      assert.ok(plan, `${lesson.id}: no plan`);
      lesson.prerequisiteSkillIds = index ? [entries[index - 1].skillId] : [];
      lesson.title = trio(plan.title);
      lesson.description = trio(plan.description);
      const title = plan.title;
      for (const level of lesson.levels.filter(l => l.kind === 'challenge')) {
        level.title = { en: `${title.en}: against the clock`, lv: `${title.lv}: sacensība ar laiku`, ru: `${title.ru}: на время` };
        level.description = { en: 'Solve the puzzle before time runs out.', lv: 'Atrisini uzdevumu, pirms beidzas laiks.', ru: 'Реши задачу, пока не вышло время.' };
      }
      for (const level of lesson.levels.filter(l => l.puzzleIds.length > 1)) {
        level.title = trio(plan.title);
        level.description = trio(plan.description);
      }
      const pick = kind => lesson.levels.filter(l => l.kind === kind && (kind !== 'practice' || l.puzzleIds.length === 1)).flatMap(l => l.puzzleIds);
      const ids = [...pick('practice'), ...pick('boss'), ...pick('challenge'), ...pathExtras[lesson.id]];
      assert.equal(ids.length, 10, `${lesson.id}: ten puzzles`);
      const specs = plan.puzzles();
      assert.equal(specs.length, 10, `${lesson.id}: ten plans`);
      specs.forEach((spec, slot) => {
        if (spec.type === 'compare') {
          const target = side++ % 2;
          const [bigger, smaller] = [spec.payload.optionA, spec.payload.optionB];
          spec.payload = { optionA: target ? smaller : bigger, optionB: target ? bigger : smaller };
          spec.correctIndex = target;
        } else if (spec.list) {
          const [answer, ...wrong] = spec.list;
          const target = position++ % 3;
          wrong.splice(target, 0, answer);
          if (spec.payload) spec.payload.choices = wrong; else spec.choices = wrong;
          spec.correctIndex = target;
        }
        if (spec.type === 'operation_path') checkPath(spec.payload, ids[slot]);
        const reviewed = spec.review ? LESSONS[spec.review] : undefined;
        const reviewedSkill = reviewed && lessons.find(l => l.id === spec.review).skillId;
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
        const role = spec.review || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice';
        // A review of an earlier lesson shows that lesson's method; its progress still counts here.
        // Each kind of card gets the hint for its own action; a plan lists `hints` only for kinds the lesson hint does not fit.
        const hint = spec.hint ?? reviewed?.hints?.[spec.type] ?? reviewed?.hint ?? plan.hints?.[spec.type] ?? plan.hint;
        for (const locale of ['en', 'lv']) {
          const target = puzzles[locale][difficulty].find(p => p.id === ids[slot]);
          for (const key of Object.keys(target)) if (!CLEAN.has(key)) delete target[key];
          Object.assign(target, content(spec, hint, locale, slot), { learning: { skillId: lesson.skillId, prerequisiteSkillIds: prerequisites,
            role, representation: spec.rep, reasoningSteps: spec.steps } });
        }
        const ru = content(spec, hint, 'ru', slot);
        russianOverrides.set(ids[slot], { question: ru.question, hint: ru.hint, explanation: ru.explanation,
          ...(ru.choices && { choices: ru.choices }), ...(ru.payload && { payload: ru.payload }), ...(ru.response && { response: ru.response }) });
        operationsPathIds.add(ids[slot]);
      });
      const tasks = ids.map(id => puzzles.en[difficulty].find(p => p.id === id));
      assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.type, p.question, p.payload, p.choices]))).size, 10,
        `${lesson.id}: ten different tasks`);
    });
  }
}
