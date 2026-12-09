/** Fix-the-mistake cards whose choices share one left side show only the results (FixMistakeTask),
 * so a closing "Which line is right?" points at lines the child cannot see. Ask for the answer instead. */
import assert from 'node:assert/strict';
// Keep in step with LINE in components/puzzle/FixMistakeTask.tsx.
const LINE = /^\s*(\d+)\s*([+−×÷-])\s*(\d+)\s*=\s*(-?\d+)\s*$/;
const ASK = {
  en: [/Which line is (?:right|correct)\?$/, 'Which answer is right?'],
  lv: [/Kura rinda ir pareiza\?$/, 'Kura atbilde ir pareiza?'],
  ru: [/Какая (?:строка|запись) верн(?:а|ая)\?$/, 'Какой ответ верный?'],
};
export function resultsOnly(choices) {
  const sums = choices.map(choice => LINE.exec(choice));
  return sums.every(sum => sum && sum[1] === sums[0][1] && sum[2] === sums[0][2] && sum[3] === sums[0][3]);
}
export function applyFixMistakeWording({ puzzles }) {
  let changed = 0;
  for (const [locale, [line, answer]] of Object.entries(ASK)) for (const list of Object.values(puzzles[locale]))
    for (const p of list) if (p.type === 'fix_mistake' && !p.response && resultsOnly(p.payload.choices) && line.test(p.question)) {
      p.question = p.question.replace(line, answer); changed++;
    }
  assert.equal(changed % 3, 0, 'Reword the same cards in all three languages');
  return changed / 3;
}

/** Russian needs a dash between two named things joined by «это»: «12 ÷ 3 — это 4», «25% — это четверть».
 * Many generated lines wrote «12 ÷ 3 это 4». Add the dash after a number, a bracket or a percent sign,
 * also when one unit word follows the number («85 минут — это 1 ч 25 мин», «1 кг — это 1000 г»). */
const BARE_ETO = /([\d)%](?: (?!(?:на|в|во|с|со|по|за|до|от|из|к|о|об|у|и) это )[а-яё]+)?) это /g;
export function russianDash(text) {
  return typeof text === 'string' ? text.replace(BARE_ETO, '$1 — это ') : text;
}
export function applyRussianDash({ puzzles, everydayReviews }) {
  for (const list of Object.values(puzzles.ru)) for (const p of list) {
    for (const key of ['question', 'hint', 'explanation']) p[key] = russianDash(p[key]);
    if (p.response?.prompt) p.response.prompt = russianDash(p.response.prompt);
  }
  for (const reviews of Object.values(everydayReviews ?? {})) for (const review of reviews)
    for (const key of ['prompt', 'explanation']) if (review[key]?.ru) review[key].ru = russianDash(review[key].ru);
}
