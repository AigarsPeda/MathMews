import assert from 'node:assert/strict';
import { LANGS } from './path-helpers.mjs';
import { applyQuantityPath } from './quantity-path.mjs';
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

export const dataPathIds = new Set();

/** The chart's words in one language. */
const worded = (model, locale) => ({ ...model, label: model.label[locale], ...(model.title && { title: model.title[locale] }),
  ...(model.names && { names: model.names.map(name => name[locale]) }),
  ...(model.rows && { rows: model.rows.map(row => ({ ...row, name: row.name[locale] })) }) });
/** Data is drawn by a chart, never typed into the text as emoji or tally characters. */
const TYPED_PICTURE = /\p{Extended_Pictographic}|卌|\|{2}/u;
const numeric = text => /^\d+$/.test(text);

/** A typed or judged answer needs a chart and a number. A judged card opens with "Minka says", so a story about Minka is typed instead. */
function formatFor(spec, wanted) {
  if (!wanted || spec.model?.kind !== 'bars' || !numeric(spec.list[0].en)) return '';
  return wanted === 'j' && spec.q.en.includes('Minka') ? 'w' : wanted;
}

function validateText(texts, id) {
  for (const text of texts) for (const lang of LANGS) assert.doesNotMatch(text[lang], TYPED_PICTURE, `${id}/${lang}`);
}

export function applyDataPath(catalog) {
  applyQuantityPath(catalog, { topic: 'data', plans: LESSONS, pathIds: dataPathIds, localizeModel: worded, formatFor, validateText });
}
