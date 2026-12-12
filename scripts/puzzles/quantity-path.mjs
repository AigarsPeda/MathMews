import assert from 'node:assert/strict';
import { LANGS, sameNumbers, arrange, checkEasyLength, checkHint } from './path-helpers.mjs';
import { trio } from './addition-path.mjs';
import { mixAllowed, responseExample } from './activity-mix.mjs';

function localizeChoices(choices, locale) {
  return choices.map(choice => typeof choice === 'string' ? choice : choice[locale]);
}

const KEEP = new Set(['id', 'difficulty', 'ageRange']);
/** Which slots are typed (w) or judged (j). Other slots offer three answers. A lesson may set its own `formats`. */
const FORMATS = ['', '', 'w', '', '', 'j', 'w', '', 'w', 'j'];

function translatedLabel(model, locale) {
  return { ...model, label: model.label[locale] };
}

function content({ topic, localizeModel = translatedLabel }, spec, locale, { choices, correctIndex, hint, slot, format }) {
  const object = { type: 'multiple_choice', topic, question: spec.q[locale], hint: hint[locale], explanation: spec.exp[locale],
    choices: localizeChoices(choices, locale), correctIndex };
  if (topic === 'money' && spec.moneyPicture) object.moneyPicture = spec.moneyPicture;
  if (topic === 'capacity' && spec.fullnessPicture) object.fullnessPicture = translatedLabel(spec.fullnessPicture, locale);
  if (spec.model) object.everyday = { model: localizeModel(spec.model, locale) };
  if (format) {
    assert.ok(spec.model, `A typed or judged answer needs the picture on screen: ${spec.q.en}`);
    // A judged card already opens with "Minka says", so its story cannot quote Minka too.
    assert.ok(format !== 'j' || !spec.q.en.includes('Minka'), `Judged story quotes Minka: ${spec.q.en}`);
    const { answer, wrong } = responseExample(object, locale);
    if (format === 'w') {
      const clock = topic === 'time' && answer.includes(':');
      const value = topic === 'money' || topic === 'capacity' ? answer.replace(',', '.') : answer;
      object.response = { kind: 'write', answer: value, format: clock ? 'clock' : 'number' };
    } else {
      object.response = { kind: 'judge', proposed: wrong[slot % wrong.length], isCorrect: false };
    }
  }
  return object;
}

// Keep the existing IDs and skill chain for seven practice slots, a challenge and two extras.
export function applyQuantityPath({ puzzles, lessons, pathExtras, everydayReviews }, path) {
  const { topic, plans, pathIds, units } = path;
  const problems = [];
  const tidy = texts => !units ? texts : Object.fromEntries(LANGS.map(lang => [lang, texts[lang].replace(units, '$1\u00a0')]));
  const polish = spec => !units ? spec : ({ ...spec, q: tidy(spec.q), exp: tidy(spec.exp), list: spec.list.map(tidy) });
  const skills = new Map(lessons.map(lesson => [lesson.id, lesson.skillId]));
  const maps = Object.fromEntries(LANGS.map(locale => [locale, new Map(Object.values(puzzles[locale]).flat().map(p => [p.id, p]))]));
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === topic);
    assert.equal(entries.length, 10);
    let position = 0;
    entries.forEach((lesson, index) => {
      const plan = plans[lesson.id];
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
      plan.puzzles.forEach((authored, slot) => {
        const spec = polish(authored);
        const id = ids[slot];
        const reviewed = spec.review ? plans[spec.review] : undefined;
        const reviewedSkill = reviewed && skills.get(spec.review);
        if (reviewed) assert.ok(reviewedSkill, `${id}: missing review skill`);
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
        if (topic !== 'time') checkHint(hint, spec.list[0], id, problems);
        const wanted = (plan.formats ?? FORMATS)[slot];
        const format = path.formatFor ? path.formatFor(spec, wanted) : wanted;
        path.validateText?.([spec.q, spec.exp, hint], id);
        // Chart lessons keep the highest reasoning level reached before the two extras.
        steps = topic === 'data' && slot < 8 ? Math.max(steps, spec.steps) : spec.steps;
        if (difficulty === 'easy') checkEasyLength(spec.q, id, problems);
        const task = { choices, correctIndex: target, hint, slot, format };
        for (const locale of LANGS) {
          const puzzle = maps[locale].get(id);
          for (const key of Object.keys(puzzle)) if (!KEEP.has(key)) delete puzzle[key];
          Object.assign(puzzle, content(path, spec, locale, task), { learning: { skillId: lesson.skillId,
            prerequisiteSkillIds: prerequisites, role, representation: spec.rep, reasoningSteps: steps } });
        }
        pathIds.add(id);
      });
      const tasks = ids.map(id => maps.en.get(id));
      assert.equal(tasks.filter(p => p.learning.role === 'review').length, 2, `${lesson.id}: two review puzzles`);
      assert.ok(mixAllowed(tasks), `${lesson.id}: mix the activity formats`);
      assert.equal(new Set(tasks.map(p => JSON.stringify([p.question, p.everyday]))).size, 10, `${lesson.id}: ten different tasks`);

      everydayReviews[lesson.id] = Array.from({ length: 12 }, (_, i) => {
        const spec = polish(plan.daily(i));
        assert.ok(spec.model, `${lesson.id}: a daily review shows a picture`);
        if (topic === 'data') assert.match(spec.list[0].en, /^\d+$/, `${lesson.id}: read a number from the chart`);
        sameNumbers(spec.q, `${lesson.id} daily ${i} question`);
        sameNumbers(spec.exp, `${lesson.id} daily ${i} explanation`);
        if (difficulty === 'easy') checkEasyLength(spec.q, `${lesson.id} daily ${i}`, problems);
        const correctIndex = i % 3;
        const choices = arrange(spec.list, correctIndex).map(choice =>
          typeof choice === 'string' ? { en: choice, lv: choice, ru: choice } : choice);
        return { prompt: spec.q, explanation: spec.exp, correctIndex, model: spec.model, choices };
      });
    });
  }
  assert.deepEqual(problems, [], 'Easy questions stay short and hints keep the answer to themselves');
}
