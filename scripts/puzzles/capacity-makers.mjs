import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { W } from './addition-path.mjs';
import { cap } from './money-makers.mjs';

/**
 * Puzzle makers for the capacity path (wave 9).
 * Picture puzzles list plain numbers in the unit the question names; the answer is always computed here.
 * Every spec lists its answer first; the path pass rotates the answer position.
 */
export { W };
const LANGS = ['en', 'lv', 'ru'];
const each = fn => Object.fromEntries(LANGS.map(lang => [lang, fn(lang)]));
const sum = list => list.reduce((a, b) => a + b, 0);
export const num = (n, lang) => lang === 'en' ? String(n) : String(n).replace('.', ',');
export const plain = n => each(lang => num(n, lang));

// ---------- written amounts ----------
export const ml = n => each(lang => `${num(n, lang)} ${lang === 'ru' ? 'мл' : 'ml'}`);
export const lt = n => each(lang => `${num(n, lang)} ${{ en: 'L', lv: 'l', ru: 'л' }[lang]}`);
export const cm3 = n => each(lang => `${num(n, lang)} ${lang === 'ru' ? 'см³' : 'cm³'}`);
/** "1 L 200 ml". */
export const mix = (l, m) => each(lang => `${lt(l)[lang]} ${ml(m)[lang]}`);
export const cups = n => W(`${n} ${n === 1 ? 'cup' : 'cups'}`, `${n} ${lvCount(n, 'krūze', 'krūzes')}`, `${n} ${ruForm(n, 'чашка', 'чашки', 'чашек')}`);
/** Cups as an object, after "ielej", "ietilpst", "налей". */
export const cupsA = n => W(cups(n).en, `${n} ${lvCount(n, 'krūzi', 'krūzes')}`, `${n} ${ruForm(n, 'чашку', 'чашки', 'чашек')}`);
export const bowls = n => W(`${n} ${n === 1 ? 'bowl' : 'bowls'}`, `${n} ${lvCount(n, 'bļodiņa', 'bļodiņas')}`, `${n} ${ruForm(n, 'миска', 'миски', 'мисок')}`);
export const unitCubes = n => W(`${n} unit ${n === 1 ? 'cube' : 'cubes'}`, `${n} ${lvCount(n, 'vienības kubs', 'vienības kubi')}`, `${n} ${ruForm(n, 'единичный кубик', 'единичных кубика', 'единичных кубиков')}`);

/** Fill one sentence per language from the same pieces. */
export const fill = (en, lv, ru, ...pieces) => {
  const put = (text, lang) => cap(pieces.reduce((out, piece, i) => out.replaceAll(`{${i}}`, typeof piece === 'object' ? piece[lang] : num(piece, lang)), text));
  return W(put(en, 'en'), put(lv, 'lv'), put(ru, 'ru'));
};
export const join = (...parts) => each(lang => parts.map(p => p[lang]).join(' '));

// ---------- specs ----------
function spec(model, q, values, exp, o) {
  assert.ok(values.every(v => typeof v === 'number'), `answers are numbers: ${q.en}`);
  assert.equal(new Set(values).size, 3, `three different answers: ${values} for "${q.en}"`);
  assert.ok(values.every(v => v >= 0), `no negative answers: ${values} for "${q.en}"`);
  return { q, list: values.map(plain), exp, model, rep: 'diagram', steps: 1, ...o };
}
/**
 * The right answer takes turns being the middle, smallest and largest card, so its rank never gives it away.
 * It sits in the middle less often, to balance older topics where most slips fall on both sides of the answer.
 */
let turn = 0;
const MIDDLE = [1, -1, 2, -2], LOWEST = [1, 2, 3, -1], HIGHEST = [-1, -2, -3, 1];
const LEANS = [MIDDLE, LOWEST, HIGHEST, LOWEST, HIGHEST];
function pick(candidates, answer, low, high) {
  const out = [];
  for (const v of candidates) {
    const value = Math.round(v * 1000) / 1000;
    if (out.length < 2 && value !== answer && value >= low && value <= high && !out.includes(value)) out.push(value);
  }
  return out;
}
/** Two believable slips that stay on the picture's scale. */
function near(answer, step, low, high) {
  const offsets = [...LEANS[turn++ % LEANS.length], ...Array.from({ length: 30 }, (_, i) => (i % 2 ? -1 : 1) * (1 + (i >> 1)))];
  return pick(offsets.map(k => answer + k * step), answer, low, high);
}
const amountIn = unit => unit === 'cups' ? cups : ml;
/** `scale` is [mark spacing, number spacing] in ml; cups are always marked and numbered one by one. */
function jug(task, amounts, capacities, label, o) {
  const unit = o.unit ?? 'ml', portion = o.portion ?? (unit === 'cups' ? 1 : 100);
  assert.ok(amounts.every((v, i) => v > 0 && v <= capacities[i]), `liquid fits: ${amounts} in ${capacities}`);
  const model = { kind: 'capacity', task, amounts, capacities, portion, unit, label };
  if (o.scale) model.scale = { minor: o.scale[0], major: o.scale[1] };
  if (o.container) model.portionContainer = o.container;
  return model;
}
const spacing = (o, task) => o.unit === 'cups' ? [1, 1] : o.scale ?? (task === 'litres' ? [250, 1000] : [100, 200]);

/** Read the water level. The picture's label never says the amount. */
export function read(amount, capacity, q, wrong, o = {}) {
  const [minor, major] = spacing(o, 'read'), say = amountIn(o.unit);
  assert.equal(capacity % minor, 0, `the rim is a mark: ${q.en}`);
  assert.equal(amount % minor, 0, `the water meets a mark: ${amount} / ${minor} for "${q.en}"`);
  const label = fill('A jug with marks up to {0}. Look where the water stops.', 'Mērtrauks ar iedaļām līdz {0}. Paskaties, kur beidzas ūdens.',
    'Кувшин с делениями до {0}. Посмотри, где заканчивается вода.', say(capacity));
  const lower = Math.ceil(amount / major) * major - major;
  const exp = o.unit === 'cups'
    ? fill('The water reaches mark {0}, so the jug has {1}.', 'Ūdens sniedzas līdz atzīmei {0}, tāpēc mērtraukā ir {1}.', 'Вода доходит до отметки {0}, значит, в кувшине {1}.', amount, say(amount))
    : amount % major === 0 || amount === capacity
      ? fill('The water stops right at the {0} mark.', 'Ūdens beidzas tieši pie atzīmes {0}.', 'Вода доходит ровно до отметки {0}.', ml(amount))
      : lower === 0
        ? fill('Each small mark adds {0}. Counting up from zero, the water is at {1}.', 'Katra mazā iedaļa pieliek {0}. Skaitot no nulles, ūdens ir pie {1}.', 'Каждое маленькое деление добавляет {0}. Считая от нуля, получаем {1}.', ml(minor), ml(amount))
        : fill('Each small mark adds {0}. From {1} count up to the water: {2}.', 'Katra mazā iedaļa pieliek {0}. No {1} skaiti uz augšu līdz ūdenim: {2}.', 'Каждое маленькое деление добавляет {0}. От {1} досчитай до воды: {2}.', ml(minor), ml(lower), ml(amount));
  return spec(jug('read', [amount], [capacity], label, o), q, [amount, ...(wrong ?? near(amount, minor, o.unit === 'cups' ? 1 : minor, capacity + minor))], o.exp ?? exp, o);
}
/** Pour two amounts into one jug. The jug is bigger than the sum, so its rim gives nothing away. */
export function pour(a, b, capacities, q, wrong, o = {}) {
  const answer = a + b, rim = sum(capacities), say = amountIn(o.unit);
  assert.ok(rim > answer, `the rim must not show the total: ${q.en}`);
  const [minor] = spacing(o, 'total');
  const label = fill('{0} and {1} go into one jug.', 'Vienā mērtraukā salej {0} un {1}.', 'В один кувшин вливают {0} и {1}.', o.unit === 'cups' ? cupsA(a) : ml(a), o.unit === 'cups' ? cupsA(b) : ml(b));
  const exp = fill('Put both amounts together: {0} + {1} = {2}.', 'Saliec abus daudzumus kopā: {0} + {1} = {2}.', 'Сложи оба объёма: {0} + {1} = {2}.', a, b, say(answer));
  return spec(jug('total', [a, b], capacities, label, o), q, [answer, ...(wrong ?? near(answer, minor, minor, rim))], o.exp ?? exp, o);
}
/** How much more fills the jug? */
export function space(have, capacity, q, wrong, o = {}) {
  const answer = capacity - have, say = amountIn(o.unit);
  assert.ok(answer > 0, `room is left: ${q.en}`);
  const [minor] = spacing(o, 'space');
  const label = fill('The jug holds {0}. It has {1} inside.', 'Mērtraukā ietilpst {0}. Tajā ir {1}.', 'Кувшин вмещает {0}. В нём {1}.', o.unit === 'cups' ? W(cups(capacity).en, cups(capacity).lv, cupsA(capacity).ru) : ml(capacity), say(have));
  const exp = fill('Take what is inside from what the jug holds: {0} − {1} = {2}.', 'No pilnā daudzuma atņem to, kas jau ir iekšā: {0} − {1} = {2}.', 'Из того, что вмещает кувшин, вычти налитое: {0} − {1} = {2}.', capacity, have, say(answer));
  return spec(jug('space', [have], [capacity], label, o), q, [answer, ...(wrong ?? near(answer, minor, minor, answer + 2 * minor))], o.exp ?? exp, o);
}
/** Millilitres in the picture, litres in the answer. */
export function litres(amount, capacity, q, wrong, o = {}) {
  const answer = amount / 1000;
  const label = fill('A jug with {0} of water.', 'Mērtraukā ir {0} ūdens.', 'В кувшине {0} воды.', ml(amount));
  const exp = fill('1 L is 1000 ml, so {0} is {1}.', '1 l ir 1000 ml, tāpēc {0} ir {1}.', '1 л — это 1000 мл, поэтому {0} — это {1}.', ml(amount), lt(answer));
  const step = Number.isInteger(answer) ? 1 : 0.25;
  return spec(jug('litres', [amount], [capacity], label, { ...o, unit: 'l' }), q, [answer, ...(wrong ?? near(answer, step, step, capacity / 1000))], o.exp ?? exp, o);
}
function portioned(task, amount, portion, q, wrong, o) {
  const container = o.container ?? (task === 'containers' ? 'bottle' : 'cup'), say = amountIn(o.unit);
  // A typed or judged card has no portion label on the picture, so the question itself names the size.
  assert.match(q.en, new RegExp(`\\b${portion}\\b`), `name the portion in the question: ${q.en}`);
  const full = Math.floor(amount / portion), rest = amount % portion;
  const answer = task === 'containers' ? Math.ceil(amount / portion) : full;
  assert.ok(answer >= 1 && answer <= 10, `a row of vessels that fits: ${answer} for "${q.en}"`);
  const label = o.unit === 'cups'
    ? fill('{0} of juice. Each bowl takes {1}.', '{0} sulas. Katrā bļodiņā ielej {1}.', '{0} сока. В каждую миску наливают {1}.', cups(amount), cupsA(portion))
    : fill('{0} to pour. Each one holds {1}.', 'Jāpārlej {0}. Vienā traukā ietilpst {1}.', 'Нужно разлить {0}. В одну ёмкость входит {1}.', ml(amount), ml(portion));
  const exp = o.unit === 'cups'
    ? fill('{0}. That fills {1}.', '{0}. Sanāk {1}.', '{0}. Получается {1}.', each(lang => `${Array(answer).fill(portion).join(' + ')} = ${say(amount)[lang]}`), bowls(answer))
    : !rest ? fill('{0} × {1} = {2}, so the answer is {3}.', '{0} × {1} = {2}, tāpēc atbilde ir {3}.', '{0} × {1} = {2}, значит, ответ {3}.', full, portion, ml(amount), answer)
      : task === 'containers'
        ? fill('Full ones: {0}, holding {1}. The last {2} needs one more, so the answer is {3}.', 'Pilni trauki: {0}, tajos ir {1}. Atlikušajiem {2} vajag vēl vienu, tāpēc atbilde ir {3}.', 'Полных: {0}, в них {1}. Для остатка {2} нужна ещё одна, значит, ответ {3}.', full, ml(full * portion), ml(rest), answer)
        : fill('{0} × {1} = {2}. Only {3} is left, too little for one more. Full ones: {0}.', '{0} × {1} = {2}. Paliek tikai {3}, vēl vienam nepietiek. Pilni: {0}.', '{0} × {1} = {2}. Остаётся только {3}, на ещё одну не хватит. Полных: {0}.', full, portion, ml(full * portion), ml(rest));
  return spec(jug(task, [amount], [Math.max(amount, o.vessel ?? amount)], label, { ...o, portion, container }), q,
    [answer, ...(wrong ?? near(answer, 1, 1, 10))], o.exp ?? exp, o);
}
/** How many full portions come out? */
export const servings = (amount, portion, q, wrong, o = {}) => portioned('servings', amount, portion, q, wrong, o);
/** How many containers hold everything? A leftover needs its own. */
export const containers = (amount, portion, q, wrong, o = {}) => portioned('containers', amount, portion, q, wrong, o);

/** A box seen as layers. `cubes` counts unit cubes; otherwise the answer is in cm³. */
export function box(width, height, depth, q, wrong, o = {}) {
  const floor = width * depth, answer = floor * height;
  assert.equal(q.en.includes('unit cubes'), !!o.cubes, `name unit cubes only when counting them: ${q.en}`);
  const label = fill('A box {0} cm long, {1} cm deep and {2} cm high.', 'Kaste: garums {0} cm, platums {1} cm, augstums {2} cm.', 'Коробка: длина {0} см, ширина {1} см, высота {2} см.', width, depth, height);
  const exp = o.cubes
    ? height === 1 ? fill('There is one layer: {0} × {1} = {2}.', 'Ir viens slānis: {0} × {1} = {2}.', 'Здесь один слой: {0} × {1} = {2}.', width, depth, unitCubes(answer))
      : fill('One layer is {0} × {1} = {2}. Layers: {3}, so {3} × {2} = {4}.', 'Vienā slānī ir {0} × {1} = {2}. Slāņu skaits: {3}, tāpēc {3} × {2} = {4}.', 'В одном слое {0} × {1} = {2}. Слоёв: {3}, значит, {3} × {2} = {4}.', width, depth, floor, height, unitCubes(answer))
    : fill('Multiply the three edges: {0} × {1} × {2} = {3}.', 'Sareizini trīs šķautnes: {0} × {1} × {2} = {3}.', 'Перемножь три ребра: {0} × {1} × {2} = {3}.', width, depth, height, cm3(answer));
  // Typical slips: one layer too many or few, edges added instead of multiplied, one row off.
  const above = [answer + floor, answer + width], below = [answer - floor, width + depth + height];
  const lean = [[answer + floor, answer - floor], above, below, above, below][turn++ % LEANS.length];
  const slips = wrong ?? pick([...lean, width + depth + height, answer + width, answer + 2 * floor], answer, 1, Infinity);
  const model = { kind: 'solid', width, height, depth, label, ...(o.cubes && { answerUnit: 'cubes' }) };
  return spec(model, q, [answer, ...slips], o.exp ?? exp, o);
}
/** A story told in words and numbers only. The first choice is the answer. */
export function words(q, list, exp, o = {}) {
  const choices = list.map(c => typeof c === 'string' || typeof c === 'number' ? plain(c) : c);
  assert.equal(new Set(choices.map(c => c.en)).size, 3, `three different answers for "${q.en}"`);
  return { q, list: choices, exp, rep: 'symbols', steps: 1, ...o };
}

/** Several phrasings of one question. Each call hands out the next one, so repeated cards read differently. */
export const rot = (...variants) => { let n = 0; return () => variants[n++ % variants.length]; };
const Q = (en, lv, ru) => W(en, lv, ru);
const NEED = [
  n => Q(`How many ${n} ml bottles are needed for all of it?`, `Cik ${n} ml pudeļu vajag, lai satilptu viss?`, `Сколько бутылок по ${n} мл нужно, чтобы вошло всё?`),
  n => Q(`Anna fills ${n} ml bottles with a drink for a picnic. How many bottles does she need for all of it?`, `Anna pilda dzērienu ${n} ml pudelēs piknikam. Cik pudeļu viņai vajag visam?`, `Анна разливает напиток по бутылкам в ${n} мл для пикника. Сколько бутылок ей нужно на всё?`),
  n => Q(`All of it must go into ${n} ml bottles. How many bottles is that?`, `Viss jāiepilda ${n} ml pudelēs. Cik pudeļu tas ir?`, `Всё нужно разлить по бутылкам в ${n} мл. Сколько получится бутылок?`),
  n => Q(`Even the last drop needs a bottle. How many ${n} ml bottles are needed?`, `Pat pēdējam lāsītim vajag pudeli. Cik ${n} ml pudeļu vajag?`, `Даже для последней капли нужна бутылка. Сколько бутылок по ${n} мл нужно?`),
  n => Q(`Max helps pack the drinks into ${n} ml bottles. How many bottles does he need?`, `Makss palīdz iepildīt dzērienus ${n} ml pudelēs. Cik pudeļu viņam vajag?`, `Макс помогает разлить напитки по бутылкам в ${n} мл. Сколько бутылок ему нужно?`),
];
const FULL = [
  n => Q(`How many full ${n} ml cups can you pour?`, `Cik pilnu ${n} ml krūzīšu var piepildīt?`, `Сколько полных чашек по ${n} мл получится?`),
  n => Q(`Anna fills ${n} ml cups for her guests. How many full cups can she pour?`, `Anna pilda viesiem ${n} ml krūzītes. Cik pilnu krūzīšu viņa var piepildīt?`, `Анна наполняет для гостей чашки по ${n} мл. Сколько полных чашек она сможет налить?`),
  n => Q(`The cat’s milk is poured into ${n} ml cups. How many cups are completely full?`, `Kaķa pienu lej ${n} ml krūzītēs. Cik krūzīšu ir pilnas?`, `Молоко для кота наливают в чашки по ${n} мл. Сколько чашек будет полных?`),
  n => Q(`Max shares the drink in ${n} ml cups. How many full cups come out?`, `Makss dala dzērienu ${n} ml krūzītēs. Cik pilnu krūzīšu sanāk?`, `Макс делит напиток по чашкам в ${n} мл. Сколько полных чашек выйдет?`),
];
let needN = 0, fullN = 0;
export const need = n => NEED[needN++ % NEED.length](n);
export const full = n => FULL[fullN++ % FULL.length](n);
