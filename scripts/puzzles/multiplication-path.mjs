import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { russianOverrides } from './russian-content.mjs';
import { W, trio, reword } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { EASY_MULTIPLICATION, EASY_MULTIPLICATION_SAY } from './multiplication-easy.mjs';
import { MEDIUM_MULTIPLICATION, MEDIUM_MULTIPLICATION_SAY } from './multiplication-medium.mjs';

/**
 * The multiplication learning path (easy and medium), wave 5. One idea per lesson, small steps, repetition.
 * Every lesson keeps its eight path puzzles plus two path reviews, its ids, order and skill, so saves stay valid.
 * Slot order: practice 1-4, boss 1-3, challenge, review 1-2. In play the challenge comes before the boss.
 * Russian is written next to English and Latvian, so every count agrees with its noun.
 */
const LESSONS = { ...EASY_MULTIPLICATION, ...MEDIUM_MULTIPLICATION };
const SAY = { ...EASY_MULTIPLICATION_SAY, ...MEDIUM_MULTIPLICATION_SAY };

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const multiplicationPathIds = new Set();

const CLEAN = new Set(['id', 'difficulty', 'ageRange']);
const LANGS = ['en', 'lv', 'ru'];

function content(spec, hint, locale, slot) {
  const text = value => typeof value === 'string' ? value : value[locale];
  const object = { type: spec.type, topic: 'multiplication', question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale] };
  if (spec.payload) object.payload = structuredClone(spec.payload);
  if (spec.choices) {
    const choices = spec.choices.map(text);
    if (spec.payload) object.payload.choices = choices; else object.choices = choices;
  }
  if (spec.correctIndex !== undefined) object.correctIndex = spec.correctIndex;
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.splitRectangle) object.splitRectangle = { ...spec.splitRectangle };
  if (spec.taskVisual) object.taskVisual = structuredClone(spec.taskVisual);
  if (spec.r) {
    // The question already says what to find, so the typed or judged card keeps it.
    const { answer, wrong } = responseExample(object, locale);
    if (spec.r === 'w') object.response = { kind: 'write', answer, format: 'number' };
    else object.response = { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
  }
  return object;
}

/**
 * The table lesson keeps the bridge pilot's bottle model and numbers. Only its words change: easy starts from one bottle,
 * medium from a group of bottles that repeats.
 */
function bottles(difficulty, { a, b, targetA }) {
  const answer = b * targetA / a, times = targetA / a;
  const litres = n => `${n} ${n === 1 ? 'litre' : 'litres'}`;
  const lvLitres = n => `${n} ${lvCount(n, 'litrs', 'litri')}`;
  const ruLitres = n => `${n} ${ruForm(n, 'литр', 'литра', 'литров')}`;
  if (difficulty === 'easy') {
    assert.equal(a, 1);
    const sum = `${targetA} × ${b} = ${answer}`;
    return {
      q: W(`Every bottle holds ${litres(b)}. How many litres in ${targetA} bottles?`,
        `Katrā pudelē ir ${lvLitres(b)}. Cik litru ir ${targetA} pudelēs?`,
        `В каждой бутылке ${ruLitres(b)}. Сколько литров в ${targetA} бутылках?`),
      exp: W(`Add ${b} once for each of the ${targetA} bottles. ${sum}.`, `Pieskaiti ${b} par katru no ${targetA} pudelēm. ${sum}.`,
        `Прибавь ${b} за каждую из ${targetA} бутылок. ${sum}.`),
    };
  }
  assert.ok(Number.isInteger(times) && times > 1);
  const work = `${targetA} ÷ ${a} = ${times}`, litresWork = `${times} × ${b} = ${answer}`;
  return {
    q: W(`${a} equal bottles hold ${litres(b)} together. How many litres do ${targetA} bottles hold?`,
      `${a} vienādās pudelēs kopā ir ${lvLitres(b)}. Cik litru ir ${targetA} pudelēs?`,
      `В ${a} одинаковых бутылках вместе ${ruLitres(b)}. Сколько литров в ${targetA} бутылках?`),
    exp: W(`The group of ${a} bottles repeats: ${work}. Then ${litresWork}.`, `${a} ${lvCount(a, 'pudeles', 'pudeļu')} grupa atkārtojas: ${work}. Tad ${litresWork}.`,
      `Группа из ${a} бутылок повторяется: ${work}. Потом ${litresWork}.`),
  };
}

const tooLong = [];
function checkEasyLength(question, id) {
  for (const lang of LANGS) {
    const words = question[lang].trim().split(/\s+/).length;
    if (words > 12) tooLong.push(`${id}/${lang}: ${words} words in "${question[lang]}"`);
  }
}

export function applyMultiplicationPath({ puzzles, lessons, pathExtras, topics }) {
  topics.find(t => t.id === 'multiplication').description = trio(W('Make equal groups and learn to multiply.',
    'Veido vienādas grupas un mācies reizināt.', 'Составляй равные группы и учись умножать.'));
  for (const difficulty of ['easy', 'medium']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'multiplication');
    assert.equal(entries.length, 10);
    // Answer positions rotate; comparisons alternate which side is larger. Easy starts on the right to balance its level.
    let position = 0, side = difficulty === 'easy' ? 1 : 0;
    entries.forEach((lesson, index) => {
      const plan = LESSONS[lesson.id];
      assert.ok(plan, `${lesson.id}: no plan`);
      assert.deepEqual(lesson.prerequisiteSkillIds, index ? [entries[index - 1].skillId] : [], `${lesson.id}: skill chain`);
      lesson.title = trio(plan.title);
      lesson.description = trio(plan.description);
      for (const level of lesson.levels.filter(l => l.kind === 'challenge')) {
        level.title = trio(plan.challenge.title);
        level.description = trio(plan.challenge.description);
      }
      for (const level of lesson.levels.filter(l => l.puzzleIds.length > 1)) {
        level.title = trio(plan.title);
        level.description = trio(plan.description);
      }
      const pick = kind => lesson.levels.filter(l => l.kind === kind && (kind !== 'practice' || l.puzzleIds.length === 1)).flatMap(l => l.puzzleIds);
      const ids = [...pick('practice'), ...pick('boss'), ...pick('challenge'), ...pathExtras[lesson.id]];
      assert.equal(ids.length, 10, `${lesson.id}: ten puzzles`);

      if (plan.bridge) {
        ids.forEach((id, slot) => {
          const source = puzzles.en[difficulty].find(p => p.id === id);
          assert.equal(source.type, 'ratio_table', `${id}: the table lesson keeps its bottle model`);
          const base = bottles(difficulty, source.payload), own = SAY[lesson.id]?.[slot];
          const words = own ? reword([base], { 0: own }, id)[0] : base;
          if (difficulty === 'easy') checkEasyLength(words.q, id);
          const review = slot === plan.reviewSlot;
          for (const locale of ['en', 'lv']) {
            const target = puzzles[locale][difficulty].find(p => p.id === id);
            Object.assign(target, { question: words.q[locale], hint: plan.hint[locale], explanation: words.exp[locale] });
            target.learning = { ...target.learning, skillId: lesson.skillId, prerequisiteSkillIds: [...lesson.prerequisiteSkillIds],
              role: review || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice' };
          }
          russianOverrides.set(id, { question: words.q.ru, hint: plan.hint.ru, explanation: words.exp.ru });
          multiplicationPathIds.add(id);
        });
        return;
      }

      assert.equal(plan.practice.length, 4, `${lesson.id}: four practice plans`);
      assert.equal(plan.boss.length, 3, `${lesson.id}: three application plans`);
      assert.equal(plan.extra.length, 2, `${lesson.id}: two review plans`);
      const specs = reword([...plan.practice, ...plan.boss, plan.stretch, ...plan.extra].map(spec => ({ ...spec })), SAY[lesson.id], lesson.id);
      specs.forEach((spec, slot) => {
        if (spec.type === 'compare') {
          const target = side++ % 2;
          const { optionA: bigger, optionB: smaller } = spec.payload;
          spec.payload = { optionA: target ? smaller : bigger, optionB: target ? bigger : smaller };
          spec.correctIndex = target;
        } else if (spec.list) {
          const [answer, ...wrong] = spec.list.map(v => typeof v === 'number' ? String(v) : v);
          assert.equal(new Set([answer, ...wrong]).size, 3, `${ids[slot]}: three different choices in ${spec.list}`);
          const target = position++ % 3;
          wrong.splice(target, 0, answer);
          spec.choices = wrong;
          spec.correctIndex = target;
        }
        if (difficulty === 'easy') checkEasyLength(spec.q, ids[slot]);
        const reviewed = spec.review ? LESSONS[spec.review] : undefined;
        const reviewedSkill = reviewed && lessons.find(l => l.id === spec.review).skillId;
        const prerequisites = [...new Set([...lesson.prerequisiteSkillIds, ...(reviewed ? [reviewedSkill] : [])])];
        const role = spec.review || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice';
        // A review of an earlier lesson shows that lesson's method; its progress still counts here.
        const hint = spec.hint ?? reviewed?.hint ?? plan.hint;
        for (const locale of ['en', 'lv']) {
          const target = puzzles[locale][difficulty].find(p => p.id === ids[slot]);
          for (const key of Object.keys(target)) if (!CLEAN.has(key)) delete target[key];
          Object.assign(target, content(spec, hint, locale, slot), { learning: { skillId: lesson.skillId, prerequisiteSkillIds: prerequisites,
            role, representation: spec.rep, reasoningSteps: spec.steps } });
        }
        const ru = content(spec, hint, 'ru', slot);
        russianOverrides.set(ids[slot], { question: ru.question, hint: ru.hint, explanation: ru.explanation,
          ...(ru.choices && { choices: ru.choices }), ...(ru.payload && { payload: ru.payload }), ...(ru.response && { response: ru.response }) });
        multiplicationPathIds.add(ids[slot]);
      });
      const tasks = ids.map(id => puzzles.en[difficulty].find(p => p.id === id));
      assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.type, p.question, p.payload, p.choices, p.taskVisual]))).size, 10,
        `${lesson.id}: ten different tasks`);
    });
  }
  assert.deepEqual(tooLong, [], 'Easy questions stay within 12 words');
}
