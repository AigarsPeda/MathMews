import { readPuzzles } from './puzzles/catalog.mjs';
/** Locale coverage, interpolation, Russian plurals and shared puzzle semantics. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createInstance } from 'i18next';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const stored = new Map(), cache = new Map();
let deviceLanguage = 'ru';
const language = createInstance();
function load(id) {
  if (id === 'i18next') return language;
  if (id === 'react-i18next') return { initReactI18next: { type: '3rdParty', init() {} } };
  if (id === 'expo-localization') return { getLocales: () => [{ languageCode: deviceLanguage }] };
  if (id === '@react-native-async-storage/async-storage') return {
    getItem: async key => stored.get(key) ?? null,
    setItem: async (key, value) => stored.set(key, value),
  };
  const base = path.resolve(id.replace('@/', './'));
  const file = [base, `${base}.ts`, `${base}/index.ts`].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  assert.ok(file, id);
  if (file.endsWith('.json')) return read(file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, esModuleInterop: true, resolveJsonModule: true,
  } }).outputText;
  vm.runInNewContext(source, { require: load, module, exports: module.exports, console, process }, { filename: file });
  return module.exports;
}
const { APP_LOCALES, isAppLocale, LOCALE_STORAGE_KEY } = load('@/types/locale');
assert.deepEqual(Array.from(APP_LOCALES), ['en', 'lv', 'ru']);
assert.ok(isAppLocale('ru'));
assert.equal(isAppLocale('ru-RU'), false, 'Stored locale codes are canonical');
const { loadSavedLocale, saveLocale } = load('@/utils/locale-storage');
await saveLocale('ru');
assert.equal(stored.get(LOCALE_STORAGE_KEY), 'ru');
assert.equal(await loadSavedLocale(), 'ru');
stored.set(LOCALE_STORAGE_KEY, 'unsupported');
assert.equal(await loadSavedLocale(), null);
const { getDeviceLocale } = load('@/i18n');
assert.equal(getDeviceLocale(), 'ru');
deviceLanguage = 'lv'; assert.equal(getDeviceLocale(), 'lv');
deviceLanguage = 'fr'; assert.equal(getDeviceLocale(), 'en');
const config = read('app.json').expo.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-localization');
assert.deepEqual(config[1].supportedLocales, Array.from(APP_LOCALES));

const placeholders = text => (text.match(/\{\{[^}]+\}\}/g) ?? []).sort();
function checkMessages(en, translated, location) {
  if (typeof en === 'string') {
    assert.ok(typeof translated === 'string' && translated.trim(), `${location}: missing text`);
    assert.deepEqual(placeholders(translated), placeholders(en), `${location}: interpolation changed`);
    assert.ok(!/__N\d+__|__BR__/.test(translated), `${location}: unresolved authoring token`);
  } else {
    for (const [key, value] of Object.entries(en)) checkMessages(value, translated?.[key], `${location}.${key}`);
  }
}
const en = read('locales/en.json'), ru = read('locales/ru.json');
const helpEn = load('@/locales/visual-help/en').visualHelpEn;
const helpRu = load('@/locales/visual-help/ru').visualHelpRu;
const prices = read('data/store-prices.json');
const keys = new Set();
// Check literal UI calls as well as IDs assembled at runtime. Reading the
// requested language directly prevents the English fallback masking a gap.
for (const dir of ['app','components','hooks','constants','contexts','services','utils','pet-display']) {
  for (const file of fs.readdirSync(dir, { recursive: true }).filter(name => /\.tsx?$/.test(name))) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    if (!source.includes('t(')) continue;
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    function collect(expr) {
      if (ts.isStringLiteralLike(expr) && expr.text.includes('.')) keys.add(expr.text);
      else if (ts.isConditionalExpression(expr)) { collect(expr.whenTrue); collect(expr.whenFalse); }
    }
    function visit(node) {
      if (ts.isCallExpression(node) && node.arguments.length && /(^|\.)t$/.test(node.expression.getText(tree))) collect(node.arguments[0]);
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
}
for (const [kind, items] of Object.entries(prices)) {
  for (const id of Object.keys(items)) {
    if (kind === 'room') {
      keys.add(`store.roomStyles.${id}.name`);
      keys.add(`store.roomStyles.${id}.description`);
    } else keys.add(`store.${kind}Name.${id}`);
  }
}
for (const locale of APP_LOCALES) {
  const bundle = language.getResourceBundle(locale, 'translation');
  checkMessages(en, bundle, locale);
  checkMessages(helpEn, bundle.visualHelp, locale + '.visualHelp');
  for (const key of keys) {
    const value = language.getResource(locale, 'translation', key) ?? language.getResource(locale, 'translation', key + '_other');
    assert.ok(typeof value === 'string' && value.trim() && value !== key, locale + ': ' + key);
  }
  function checkPlurals(group, prefix) {
    for (const [key, value] of Object.entries(group)) {
      if (typeof value === 'object') checkPlurals(value, prefix + key + '.');
      else if (key.endsWith('_one') && group[key.slice(0, -4) + '_other']) {
        for (const form of new Intl.PluralRules(locale).resolvedOptions().pluralCategories) {
          const field = key.slice(0, -3) + form;
          checkMessages(value, group[field], prefix + field);
        }
      }
    }
  }
  checkPlurals(bundle, locale + '.');
}
console.log(`Verified ${keys.size} UI and catalog keys in every locale, including all room sets, orientations and finishes.`);
await language.changeLanguage('ru');
assert.equal(language.t('locale.ru'), 'Русский');
assert.equal(language.t('settings.title'), 'Настройки');
assert.equal(language.t('visualHelp.title'), 'Наглядная подсказка');
for (const [count, expected] of [[1,'1 день'],[2,'2 дня'],[5,'5 дней'],[11,'11 дней'],[21,'21 день'],[22,'22 дня'],[25,'25 дней']]) {
  assert.equal(language.t('economy.streakDay', { count }), expected);
}
for (const count of [1, 2, 5, 11, 21, 22, 25]) {
  for (const key of ['store.pendingPurchases', 'store.packItems', 'store.packMissing', 'puzzleTypes.fractionMatchPairsLeft']) {
    const form = new Intl.PluralRules('ru').select(count);
    assert.equal(language.t(key, { count }), ru[key.split('.')[0]][`${key.split('.')[1]}_${form}`].replace('{{count}}', String(count)));
  }
}
await language.changeLanguage('en'); assert.equal(language.t('settings.title'), 'Settings');
await language.changeLanguage('ru'); assert.equal(language.t('settings.title'), 'Настройки');

function checkLearningText(value) {
  if (Array.isArray(value)) value.forEach(checkLearningText);
  else if (value && typeof value === 'object') {
    if (typeof value.en === 'string' && typeof value.lv === 'string') {
      checkMessages(value.en, value.ru, value.en);
      assert.match(value.ru, /[А-Яа-яЁё]/, value.en);
    } else Object.values(value).forEach(checkLearningText);
  }
}
const catalog = read('data/puzzle-curriculum.json');
checkLearningText(catalog);
const numbers = text => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => n.replace(',', '.')).sort();
const displayKeys = new Set(['question','hint','explanation','choices','statement','expression','optionA','optionB','leftDisplay','wrongWork','label','prompt','proposed','options','title','names','name']);
function comparePuzzle(source, translated, location, display = false) {
  if (typeof source === 'string') {
    if (display) {
      assert.deepEqual(numbers(translated), numbers(source), `${location}: translated mathematical values changed`);
    } else assert.equal(translated, source, `${location}: shared metadata changed`);
  } else if (Array.isArray(source)) {
    assert.equal(translated.length, source.length, location);
    source.forEach((value, index) => comparePuzzle(value, translated[index], `${location}[${index}]`, display));
  } else if (source && typeof source === 'object') {
    assert.deepEqual(Object.keys(translated), Object.keys(source), location);
    for (const [key, value] of Object.entries(source)) comparePuzzle(value, translated[key], `${location}.${key}`, displayKeys.has(key));
  } else assert.equal(translated, source, location);
}
const { helpKeyFor } = load('@/constants/help-examples');
let puzzleCount = 0;
for (const tier of ['easy','medium','hard']) {
  const source = readPuzzles('en', tier), translated = readPuzzles('ru', tier);
  comparePuzzle(source, translated, tier);
  for (const [index, puzzle] of translated.entries()) {
    for (const key of ['question','hint']) {
      if (/[A-Za-z]/.test(source[index][key])) assert.match(puzzle[key], /[А-Яа-яЁё]/, `${puzzle.id}.${key}`);
    }
    // Wave 8: a who-has-what deduction is words and clues, so it offers no picture help.
    const help = helpKeyFor(puzzle);
    if (!(help === null && tier === 'hard' && puzzle.topic === 'logic' && (puzzle.type ?? 'multiple_choice') === 'multiple_choice' && !puzzle.helpTemplate))
      assert.ok(helpRu.examples[help], `${puzzle.id}: Russian walkthrough missing`);
  }
  puzzleCount += translated.length;
}
const { getLearningReview } = load('@/constants/learning-review');
for (const lesson of load('@/constants/curriculum').LEARNING_CATALOG.lessons) {
  for (const day of [0,1,2,13]) {
    const review = getLearningReview(lesson, day);
    assert.match(review.prompt.ru, /[А-Яа-яЁё]/);
    assert.deepEqual(numbers(review.prompt.ru), numbers(review.prompt.en), lesson.id);
    assert.deepEqual(numbers(review.explanation.ru), numbers(review.explanation.en), lesson.id);
  }
}
const { getPrivacyPolicyContent } = load('@/legal/privacy-policy-content');
const policy = getPrivacyPolicyContent('ru');
assert.equal(policy.sections.length, getPrivacyPolicyContent('en').sections.length);
assert.match(policy.screenTitle, /конфиденциальности/);
const { decimalLabel } = load('@/utils/decimal-models');
for (const tag of ['ru', 'ru-RU']) assert.equal(decimalLabel(104, 2, tag), '1,04');
assert.equal(decimalLabel(104, 2, 'en'), '1.04');
const { formatGameStartedDate } = load('@/utils/format-game-date');
assert.match(formatGameStartedDate(Date.UTC(2026, 10, 4), 'ru'), /нояб/);
console.log(`Verified Russian locale selection, persistence, device detection, UI and walkthrough coverage, plurals, ${puzzleCount} identical puzzle answer/reward definitions, lesson reviews.`);
