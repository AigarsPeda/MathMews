import assert from 'node:assert/strict';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';
import { LANGS, T } from './cat-plans-makers.mjs';
import { EASY_PLANS } from './cat-plans-easy.mjs';
import { MEDIUM_PLANS } from './cat-plans-medium.mjs';
import { HARD_PLANS } from './cat-plans-hard.mjs';

/**
 * Cat plans: mixed practice told as three small stories per level (picnic, reading corner, cat party).
 * Each story runs plan, shop, set up, share, time and finish, with the same ten-step paths and final timer as other lessons.
 * Slot order: seven practice puzzles, the challenge, then two path extras that share the challenge timer.
 */
const PLANS = { easy: EASY_PLANS, medium: MEDIUM_PLANS, hard: HARD_PLANS };
const TIERS = ['easy', 'medium', 'hard'];
const PROJECTS = ['picnic', 'reading-corner', 'cat-party'];

/** Puzzles worded here. Later presentation passes leave their text alone. */
export const catPlanPathIds = new Set();

/** The same quantities in every language, so a translation can never drift from the sum. */
const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';
function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}
const tooLong = [];
function checkEasyLength(question, where) {
  for (const lang of LANGS) {
    const count = question[lang].trim().split(/\s+/).length;
    if (count > 12) tooLong.push(`${where}/${lang}: ${count} words in "${question[lang]}"`);
  }
}
/** A hint teaches with other numbers: it never prints this task's answer. */
function checkHint(hint, answer, where) {
  for (const lang of LANGS) {
    const shown = hint[lang].match(/\d+(?:[:.,]\d+)?/g) ?? [];
    assert.ok(!shown.some(n => n.replace(/^0/, '') === answer[lang].replace(/^0/, '')), `${where}/${lang}: hint shows the answer ${answer[lang]}`);
  }
}
/** The shown working reaches the answer. Clock answers drop their leading zero in a sentence. */
function checkWorking(exp, answer, where) {
  for (const lang of LANGS) assert.ok(exp[lang].includes(answer[lang].replace(/^0/, '')), `${where}/${lang}: working never reaches ${answer[lang]}: ${exp[lang]}`);
}
/** The diagram's words in one language. */
const worded = (model, locale) => ({ ...model, label: model.label[locale], ...(model.title && { title: model.title[locale] }),
  ...(model.names && { names: model.names.map(name => name[locale]) }),
  ...(model.rows && { rows: model.rows.map(row => ({ ...row, name: row.name[locale] })) }) });
/** Put the first listed answer at the wanted position. */
function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}
function check(spec, difficulty, where) {
  sameNumbers(spec.q, `${where} question`);
  sameNumbers(spec.exp, `${where} explanation`);
  checkWorking(spec.exp, spec.answer, where);
  if (spec.hint) { sameNumbers(spec.hint, `${where} hint`); checkHint(spec.hint, spec.answer, where); }
  if (difficulty === 'easy') checkEasyLength(spec.q, where);
  if (spec.unit) assert.equal(/how many hours/i.test(spec.q.en), spec.unit === 'hours', `${where}: the question names the clock unit`);
}
function content(spec, choices, correctIndex, locale, slot, format) {
  const object = { type: 'multiple_choice', topic: 'cat-plans', question: spec.q[locale], hint: spec.hint[locale], explanation: spec.exp[locale],
    choices: choices.map(c => c[locale]), correctIndex, everyday: { model: worded(spec.model, locale) } };
  if (format) {
    // A judged card already opens with "Minka says", so its story cannot quote Minka too.
    assert.ok(format !== 'j' || !spec.q.en.includes('Minka'), `Judged story quotes Minka: ${spec.q.en}`);
    const { answer, wrong } = responseExample(object, locale);
    object.response = format === 'w' ? { kind: 'write', answer: answer.replace(',', '.'), format: answer.includes(':') ? 'clock' : 'number' }
      : { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
  }
  return object;
}

export function appendCatPlans({ topics, lessons, puzzles, pathExtras }) {
  topics.push({ id: 'cat-plans', title: T('Cat plans', 'Kaķu plāni', 'Планы для котов'),
    description: T('Use maths to prepare something for the cats.', 'Izmanto matemātiku, lai kaut ko sagatavotu kaķiem.', 'Используй математику, чтобы подготовить что-нибудь для котов.'), icon: 'cat' });
  const reviews = {};
  let position = 0;
  for (const [tier, difficulty] of TIERS.entries()) for (const [index, project] of PROJECTS.entries()) {
    const plan = PLANS[difficulty][project];
    const id = `${difficulty}-cat-plans-${project}`, skillId = `${difficulty}.cat-plans.${project}`;
    const prerequisites = index ? [`${difficulty}.cat-plans.${PROJECTS[index - 1]}`] : [];
    assert.equal(plan.tasks.length, 10, `${id}: ten tasks`);
    assert.ok(!index || plan.review?.some(slot => slot < 8), `${id}: revisit the previous plan before the extras`);
    const lesson = { format: 'path', id, difficulty, topicId: 'cat-plans', title: trio(plan.title), description: trio(plan.description),
      completion: trio(plan.completion), skillId, prerequisiteSkillIds: prerequisites, levels: [] };
    const ids = plan.tasks.map((spec, slot) => {
      const puzzleId = `v2-${id}-${slot + 1}`;
      check(spec, difficulty, puzzleId);
      const target = position++ % 3, choices = arrange(spec.list, target);
      const review = slot >= 8 || plan.review?.includes(slot);
      for (const locale of LANGS) puzzles[locale][difficulty].push({ id: puzzleId, difficulty, ageRange: [[5, 7], [7, 10], [10, 12]][tier],
        ...content(spec, choices, target, locale, slot, plan.formats[slot]),
        learning: { skillId, prerequisiteSkillIds: prerequisites, role: review ? 'review' : slot >= 4 ? 'application' : 'practice',
          representation: spec.model.kind, reasoningSteps: spec.steps } });
      catPlanPathIds.add(puzzleId);
      const words = slot === 7 ? plan.challenge : plan;
      if (slot < 8) lesson.levels.push({ id: `${id}-step-${slot + 1}`, kind: slot === 7 ? 'challenge' : 'practice', title: trio(words.title), description: trio(words.description),
        puzzleIds: [puzzleId], ...(slot === 7 ? { timeLimitSeconds: [180, 240, 300][tier] } : {}) });
      return puzzleId;
    });
    assert.ok(mixAllowed(ids.map(puzzleId => puzzles.en[difficulty].find(p => p.id === puzzleId))), `${id}: mix the activity formats`);
    pathExtras[id] = ids.slice(8);
    lessons.push(lesson);
    reviews[id] = Array.from({ length: 12 }, (_, day) => {
      const spec = plan.daily(day), correctIndex = day % 3;
      check(spec, difficulty, `${id} daily ${day}`);
      return { prompt: spec.q, explanation: spec.exp, correctIndex, model: spec.model, choices: arrange(spec.list, correctIndex) };
    });
    assert.equal(new Set(reviews[id].map(r => JSON.stringify(r.model))).size, 12, `${id}: twelve different daily reviews`);
  }
  assert.deepEqual(tooLong, [], 'Easy questions stay within 12 words');
  return reviews;
}
