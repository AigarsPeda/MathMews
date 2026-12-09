import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { W } from './addition-path.mjs';

/**
 * Puzzle makers for the money path (wave 8). Every amount is in integer cents.
 * Picture puzzles list plain numbers in the picture's unit; the money screen adds the currency.
 * Every spec lists its answer first; the path pass rotates the answer position.
 */
export { W };
const LANGS = ['en', 'lv', 'ru'];
const sum = list => list.reduce((a, b) => a + b, 0);
const each = fn => Object.fromEntries(LANGS.map(lang => [lang, fn(lang)]));
export const cap = s => s[0].toUpperCase() + s.slice(1);

// ---------- written amounts ----------
const decimal = (cents, lang) => {
  const text = cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);
  return lang === 'en' ? text : text.replace('.', ',');
};
/** "€1.25", "1,25 €". */
export const eur = cents => each(lang => lang === 'en' ? `€${decimal(cents, lang)}` : `${decimal(cents, lang)} €`);
/** "25c", "25 centi", "25 центов": the amount as a subject. */
export const ct = n => W(`${n}c`, `${n} ${lvCount(n, 'cents', 'centi')}`, `${n} ${ruForm(n, 'цент', 'цента', 'центов')}`);
/** The amount as an object, after "maksā", "samaksā", "ir". */
export const ctA = n => W(`${n}c`, `${n} ${lvCount(n, 'centu', 'centus')}`, `${n} ${ruForm(n, 'цент', 'цента', 'центов')}`);
/** A short coin amount for answer cards: "5c", "5 c". */
export const tag = n => W(`${n}c`, `${n} c`, `${n} c`);
const price = cents => cents < 100 ? ctA(cents) : eur(cents);
/** Join tagged coins with a plus sign. */
export const pile = (...coins) => each(lang => coins.map(n => tag(n)[lang]).join(' + '));
/** Fill one sentence per language from the same pieces. */
export const fill = (en, lv, ru, ...pieces) => {
  const put = (text, lang) => cap(pieces.reduce((out, piece, i) => out.replaceAll(`{${i}}`, typeof piece === 'object' ? piece[lang] : String(piece)), text));
  return W(put(en, 'en'), put(lv, 'lv'), put(ru, 'ru'));
};
export const join = (...parts) => each(lang => parts.map(p => p[lang]).join(' '));

// ---------- shop things ----------
const ITEMS = {
  apple: { en: ['An apple', 'apples'], lv: ['Ābols', 'āboli'], ru: ['Яблоко', 'яблоко', 'яблока', 'яблок'] },
  cookie: { en: ['A cookie', 'cookies'], lv: ['Cepums', 'cepumi'], ru: ['Печенье', 'печенье', 'печенья', 'печений'] },
  book: { en: ['A book', 'books'], lv: ['Grāmata', 'grāmatas'], ru: ['Книга', 'книга', 'книги', 'книг'] },
  plant: { en: ['A plant', 'plants'], lv: ['Augs', 'augi'], ru: ['Растение', 'растение', 'растения', 'растений'] },
  balloon: { en: ['A balloon', 'balloons'], lv: ['Balons', 'baloni'], ru: ['Шарик', 'шарик', 'шарика', 'шариков'] },
  cupcake: { en: ['A cupcake', 'cupcakes'], lv: ['Kēkss', 'kēksi'], ru: ['Кекс', 'кекс', 'кекса', 'кексов'] },
};
const counted = (item, n, lang) => {
  const forms = ITEMS[item][lang];
  if (lang === 'en') return `${n} ${forms[1]}`;
  if (lang === 'lv') return `${n} ${lvCount(n, forms[0].toLowerCase(), forms[1])}`;
  return `${n} ${ruForm(n, forms[1], forms[2], forms[3])}`;
};
function lineLabel([item, cents, n = 1]) {
  const cost = price(cents);
  if (n === 1) return W(`${ITEMS[item].en[0]} costs ${cost.en}.`, `${ITEMS[item].lv[0]} maksā ${cost.lv}.`, `${ITEMS[item].ru[0]} стоит ${cost.ru}.`);
  return W(`${counted(item, n, 'en')}, ${cost.en} each.`, `${counted(item, n, 'lv')}. Cena par vienu: ${(cents < 100 ? ct(cents) : eur(cents)).lv}.`, `${counted(item, n, 'ru')} по ${cost.ru}.`);
}

// ---------- specs ----------
const shown = (value, lang) => lang === 'en' ? String(value) : String(value).replace('.', ',');
function model(task, lines, label, extra = {}) {
  return { kind: 'money', task, prices: lines.map(l => l[1]), quantities: lines.map(l => l[2] ?? 1), paid: 0, discount: 0, unit: 'euros',
    items: lines.map(l => l[0]), ...extra, label };
}
/** `values` are in the picture's unit (cents, euros or a count), answer first. */
function spec(m, q, values, exp, o) {
  assert.equal(new Set(values).size, 3, `three different answers: ${values} for "${q.en}"`);
  assert.ok(values.every(v => v >= 0), `no negative answers: ${values} for "${q.en}"`);
  return { q, list: values.map(v => each(lang => shown(v, lang))), exp, model: m, rep: 'diagram', steps: 1, ...o };
}
/** Two believable slips near the answer, in cents. */
function slips(answer, wrong) {
  if (wrong) return wrong;
  const step = answer < 10 ? 1 : answer < 100 ? 5 : answer % 100 ? 10 : 100;
  return [answer + step, answer > step ? answer - step : answer + 2 * step];
}
const inUnit = (unit, cents) => unit === 'cents' ? cents : cents / 100;

/** Add the coins in the picture. Cent coins by default; `unit: 'euros'` for euro coins. */
export function coins(list, q, wrong, o = {}) {
  const unit = o.unit ?? 'cents', total = sum(list);
  if (unit === 'euros') assert.ok(list.every(n => n === 100 || n === 200), 'euro coins only');
  else assert.ok(list.every(n => [1, 2, 5, 10, 20, 50, 100, 200].includes(n)), `real coins: ${list}`);
  const face = n => unit === 'cents' && n < 100 ? tag(n) : eur(n);
  const names = each(lang => list.map(n => face(n)[lang]).join(', '));
  const label = W(`Coins: ${names.en}.`, `Monētas: ${names.lv}.`, `Монеты: ${names.ru}.`);
  const m = { kind: 'money', task: 'total', prices: list, quantities: list.map(() => 1), paid: 0, discount: 0, unit, coins: true, label };
  const parts = list.map(n => inUnit(unit, n)).join(' + '), end = unit === 'cents' ? ct(total) : eur(total);
  const exp = fill(`Add the coins, biggest first: ${parts} = ${inUnit(unit, total)}. That is {0}.`,
    `Saskaiti monētas, sākot ar lielāko: ${parts} = ${inUnit(unit, total)}. Tas ir {0}.`,
    `Сложи монеты, начиная с большой: ${parts} = ${inUnit(unit, total)}. Это {0}.`, end);
  return spec(m, q, [total, ...slips(total, wrong)].map(v => inUnit(unit, v)), o.exp ?? exp, o);
}

const lineSum = lines => sum(lines.map(([, p, n = 1]) => p * n));
function totalReason(lines) {
  const total = lineSum(lines);
  const multiplied = lines.some(([, , n = 1]) => n > 1);
  const mulLead = W('Multiply the price by how many: ', 'Reizini cenu ar daudzumu: ', 'Умножь цену на количество: ');
  const addLead = multiplied ? W('Add the amounts: ', 'Saskaiti summas: ', 'Сложи суммы: ') : W('Add the prices: ', 'Saskaiti cenas: ', 'Сложи цены: ');
  const steps = lines.filter(([, , n = 1]) => n > 1).map(([, p, n], i) => each(lang => `${i ? '' : mulLead[lang]}${n} × ${eur(p)[lang]} = ${eur(p * n)[lang]}.`));
  if (lines.length > 1) steps.push(each(lang => `${addLead[lang]}${lines.map(([, p, n = 1]) => eur(p * n)[lang]).join(' + ')} = ${eur(total)[lang]}.`));
  return join(...steps);
}
const totalLabel = lines => join(...lines.map(lineLabel));
/** What do these things cost together? */
export function total(lines, q, wrong, o = {}) {
  const answer = lineSum(lines);
  assert.ok(lines.length > 1 || lines[0][2] > 1, `a single price would show the answer: ${q.en}`);
  return spec(model('total', lines, totalLabel(lines)), q, [answer, ...slips(answer, wrong)].map(v => v / 100), o.exp ?? totalReason(lines), o);
}
/** Pay with `paid`; what comes back? */
export function change(lines, paid, q, wrong, o = {}) {
  const cost = lineSum(lines), answer = paid - cost;
  assert.ok(answer > 0, `change is left: ${q.en}`);
  const label = join(totalLabel(lines), W(`You pay ${eur(paid).en}.`, `Tu samaksā ${eur(paid).lv}.`, `Ты платишь ${eur(paid).ru}.`));
  const takeLead = W('Take the cost from what you paid: ', 'No samaksātās summas atņem cenu: ', 'Из заплаченной суммы вычти стоимость: ');
  const last = each(lang => `${takeLead[lang]}${eur(paid)[lang]} − ${eur(cost)[lang]} = ${eur(answer)[lang]}.`);
  const simple = lines.length === 1 && (lines[0][2] ?? 1) === 1;
  return spec(model('change', lines, label, { paid }), q, [answer, ...slips(answer, wrong)].map(v => v / 100),
    o.exp ?? (simple ? last : join(totalReason(lines), last)), o);
}
/** A pack of equal things; what does one cost? */
export function unit(item, n, pack, q, wrong, o = {}) {
  assert.equal(pack % n, 0, `the pack splits into whole cents: ${q.en}`);
  const answer = pack / n;
  const label = W(`${counted(item, n, 'en')} in one pack. The whole pack costs ${eur(pack).en}.`,
    `${counted(item, n, 'lv')} vienā iepakojumā. Viss iepakojums maksā ${eur(pack).lv}.`,
    `${counted(item, n, 'ru')} в одном наборе. Весь набор стоит ${eur(pack).ru}.`);
  const exp = W(`Share ${eur(pack).en} equally between ${n}: ${eur(pack).en} ÷ ${n} = ${eur(answer).en}.`,
    `Sadali ${eur(pack).lv} vienādi ${n} daļās: ${eur(pack).lv} ÷ ${n} = ${eur(answer).lv}.`,
    `Раздели ${eur(pack).ru} поровну на ${n}: ${eur(pack).ru} ÷ ${n} = ${eur(answer).ru}.`);
  return spec(model('unit', [[item, pack, n]], label), q, [answer, ...slips(answer, wrong)].map(v => v / 100), o.exp ?? exp, o);
}
/** How many whole things fit into the money? `wrong` is two other counts. */
export function afford(item, cost, paid, q, wrong, o = {}) {
  const answer = Math.floor(paid / cost);
  const label = join(lineLabel([item, cost]), W(`You have ${eur(paid).en}.`, `Tev ir ${eur(paid).lv}.`, `У тебя ${eur(paid).ru}.`));
  const fitLead = W('Count how many you can buy: ', 'Saskaiti, cik var nopirkt: ', 'Посчитай, сколько можно купить: ');
  const exp = join(each(lang => `${fitLead[lang]}${answer} × ${eur(cost)[lang]} = ${eur(answer * cost)[lang]}.`),
    paid === answer * cost ? W('That uses all the money.', 'Tā iztērē visu naudu.', 'Так уходят все деньги.')
      : fill('One more would cost {0}, which is too much.', 'Vēl viens maksātu jau {0}, tas ir par daudz.', 'Ещё одна штука стоила бы уже {0}, это слишком много.', eur((answer + 1) * cost)));
  return spec(model('afford', [[item, cost]], label, { paid }), q,
    [answer, ...(wrong ?? [answer + 1, answer > 1 ? answer - 1 : answer + 2])], o.exp ?? exp, o);
}
/** A percentage off one price. */
export function sale(item, cost, percent, q, wrong, o = {}) {
  const off = cost * percent / 100, answer = cost - off;
  assert.ok(Number.isInteger(off), `whole cents off: ${q.en}`);
  const label = join(lineLabel([item, cost]), W(`The sale takes ${percent}% off.`, `Atlaide ir ${percent}%.`, `Скидка ${percent}%.`));
  const exp = W(`Find the discount, then take it off the price: ${percent}% of ${eur(cost).en} is ${eur(off).en}. ${eur(cost).en} − ${eur(off).en} = ${eur(answer).en}.`,
    `Atrodi atlaidi un atņem to no cenas: ${percent}% no ${eur(cost).lv} ir ${eur(off).lv}. ${eur(cost).lv} − ${eur(off).lv} = ${eur(answer).lv}.`,
    `Найди скидку и вычти её из цены: ${percent}% от ${eur(cost).ru} — это ${eur(off).ru}. ${eur(cost).ru} − ${eur(off).ru} = ${eur(answer).ru}.`);
  return spec(model('discount', [[item, cost]], label, { discount: percent }), q, [answer, ...slips(answer, wrong)].map(v => v / 100), o.exp ?? exp, o);
}
/** A story told in words and numbers only. The first choice is the answer. */
export function words(q, list, exp, o = {}) {
  const choices = list.map(c => typeof c === 'string' ? W(c, c, c) : c);
  assert.equal(new Set(choices.map(c => c.en)).size, 3, `three different answers for "${q.en}"`);
  return { q, list: choices, exp, rep: 'symbols', steps: 1, ...o };
}
