import fs from 'node:fs';
import { ruForm } from './count-forms.mjs';

const translations = JSON.parse(fs.readFileSync(new URL('../../locales/puzzle-text/ru.json', import.meta.url), 'utf8'));
const numberPattern = /\d+(?:\.\d+)?/g;

/** Numbered slots let one reviewed translation cover every numeric example. */
export function russianText(text) {
  if (!/[A-Za-z]/.test(text)) return text.replace(/(\d)\.(?=\d)/g, '$1,');
  const numbers = [];
  const key = text.replace(numberPattern, value => `__N${numbers.push(value) - 1}__`);
  const translated = translations[key];
  if (!translated) throw new Error(`Missing Russian puzzle translation: ${key}`);
  // {__N0__|one|few|many} prints the number and its agreeing phrase.
  return translated.replace(/\{(__N(\d+)__)\|([^{}]+)\}/g, (_, slot, index, forms) =>
    slot + ' ' + ruForm(numbers[index], ...forms.split('|'))).replace(/__N(\d+)__/g, (_, index) => numbers[Number(index)].replace('.', ','));
}

/** Hand-written Russian for puzzles whose wording comes from a generator (id → question, hint, explanation and, when worded, choices, payload and response). */
export const russianOverrides = new Map();

/** Localize display text only. IDs, quantities, answers and scene data stay shared. */
export function addRussianLearningText(value) {
  if (Array.isArray(value)) {
    value.forEach(addRussianLearningText);
  } else if (value && typeof value === 'object') {
    if (typeof value.en === 'string' && typeof value.lv === 'string') value.ru ??= russianText(value.en);
    else Object.values(value).forEach(addRussianLearningText);
  }
}

const payloadTextKeys = new Set(['choices', 'label', 'statement', 'expression', 'optionA', 'optionB', 'leftDisplay', 'wrongWork']);
function localizePayload(value, displayText = false) {
  if (typeof value === 'string') return displayText ? russianText(value) : value;
  if (Array.isArray(value)) return value.map(item => localizePayload(item, displayText));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .map(([key, item]) => [key, localizePayload(item, payloadTextKeys.has(key))]));
  return value;
}

export function russianPuzzle(puzzle) {
  const result = structuredClone(puzzle);
  const override = russianOverrides.get(puzzle.id);
  for (const key of ['question', 'hint', 'explanation']) result[key] = override?.[key] ?? russianText(result[key]);
  if (result.choices) result.choices = override?.choices ?? result.choices.map(russianText);
  if (result.payload) result.payload = override?.payload ?? localizePayload(result.payload);
  if (override?.response) result.response = override.response;
  return result;
}
