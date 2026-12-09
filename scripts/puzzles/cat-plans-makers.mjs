import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lvCount, ruForm } from './count-forms.mjs';
import { eur } from './money-makers.mjs';
import { SHAPES } from './spatial-makers.mjs';

/**
 * Diagram makers for the cat plans. Each maker computes the answer from the givens it draws.
 * A maker returns the model and its answer; `task` adds the story words around it.
 */
export { eur };
export const LANGS = ['en', 'lv', 'ru'];
export const T = (en, lv, ru) => ({ en, lv, ru });
export const each = fn => Object.fromEntries(LANGS.map(lang => [lang, fn(lang)]));
const names = Object.fromEntries(LANGS.map(lang => [lang, JSON.parse(fs.readFileSync(new URL(`../../locales/${lang}.json`, import.meta.url))).everyday.shopItems]));
const sum = list => list.reduce((a, b) => a + b, 0);
export const dec = (value, lang) => lang === 'en' ? String(value) : String(value).replace('.', ',');
export const t = (h, m = 0) => h * 60 + m;
export const hm = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export const WHO = {
  anna: T('Anna', 'Anna', 'Анна'), max: T('Max', 'Makss', 'Макс'), minka: T('Minka', 'Minka', 'Минка'), cat: T('Cat', 'Kaķis', 'Кот'),
};
export const DAYS = [T('Mon', 'Pr', 'Пн'), T('Tue', 'Ot', 'Вт'), T('Wed', 'Tr', 'Ср'), T('Thu', 'Ce', 'Чт')];

export const cups = n => T(`${n} ${n === 1 ? 'cup' : 'cups'}`, `${n} ${lvCount(n, 'krūzīte', 'krūzītes')}`, `${n} ${ruForm(n, 'чашка', 'чашки', 'чашек')}`);
const ml = n => T(`${n} ml`, `${n} ml`, `${n} мл`);

/** The answer first, then two believable slips. */
function offer(answer, wrong) {
  const list = [answer, ...wrong];
  assert.equal(wrong.length, 2, `two wrong choices for ${answer}`);
  assert.equal(new Set(list.map(String)).size, 3, `three different answers: ${list}`);
  assert.ok(list.every(v => typeof v === 'string' || v >= 0), `no negative answers: ${list}`);
  return { answer: each(lang => dec(answer, lang)), list: list.map(v => each(lang => dec(v, lang))) };
}

/** Two near misses for a daily question; the right answer is not always the middle number. */
export function near(answer, gap, day) {
  const rank = (day + Math.floor(day / 3)) % 3;
  if (rank === 2 && answer > 2 * gap) return [answer - gap, answer - 2 * gap];
  return rank === 1 && answer > gap ? [answer - gap, answer + gap] : [answer + gap, answer + 2 * gap];
}

// ---------- charts ----------
/** Guest charts use letters and count cats; story charts name their bars and carry a title. */
export function bars(task, values, wrong, { step = 1, title, labels, index = 0, pair } = {}) {
  const total = sum(values);
  const [a, b] = pair ?? [0, 1];
  const answer = task === 'total' ? total : task === 'mean' ? total / values.length : task === 'missing' ? values[index]
    : task === 'range' ? Math.max(...values) - Math.min(...values) : Math.abs(values[a] - values[b]);
  assert.ok(Number.isInteger(answer), `a whole answer: ${values}`);
  assert.ok(values.every(v => v > 0 && Number.isInteger(v / step)) && Math.max(...values) / step <= 14, `bars sit on a short scale: ${values} / ${step}`);
  assert.ok(!labels === !title && (!labels || labels.length === values.length), 'a named chart has a title and a name for each bar');
  const shown = lang => values.map((v, i) => `${labels ? labels[i][lang] : 'ABC'[i]}: ${task === 'missing' && i === index ? '?' : v}`).join(', ');
  const heading = title ?? T('Cats in groups', 'Kaķi grupās', 'Коты по группам');
  const note = task === 'missing' ? T(` Total: ${total}.`, ` Kopā: ${total}.`, ` Всего: ${total}.`) : T('', '', '');
  const model = { kind: 'bars', task, values, step, index, ...(pair && { pair }), ...(task === 'missing' && { total }),
    ...(labels ? { names: labels, title } : { subject: 'cats' }), label: each(lang => `${heading[lang]}. ${shown(lang)}.${note[lang]}`) };
  return { model, ...offer(answer, wrong) };
}
/** Picture rows of one kind of thing, one row per name. */
export function pictures(object, rows, wrong) {
  assert.ok(rows.every(([, count]) => count >= 1 && count <= 12), 'countable rows');
  const model = { kind: 'pictograph', mode: 'rows', task: 'total', rows: rows.map(([who, count]) => ({ name: WHO[who], object, count })), ask: rows.map((_, i) => i),
    label: T('Picture chart', 'Attēlu diagramma', 'Диаграмма из картинок') };
  return { model, ...offer(sum(rows.map(row => row[1])), wrong) };
}

// ---------- shop ----------
/** `lines` are [item, cents, quantity]. Answers are in euros, except `afford`, which counts things. */
export function money(task, lines, wrong, { paid = 0, discount = 0 } = {}) {
  const prices = lines.map(l => l[1]), quantities = lines.map(l => l[2] ?? 1);
  const cost = sum(prices.map((p, i) => p * quantities[i])) * (100 - discount) / 100;
  const cents = task === 'change' ? paid - cost : task === 'unit' ? prices[0] / quantities[0] : cost;
  assert.ok(task === 'afford' || Number.isInteger(cents) && cents > 0, `whole cents: ${cents}`);
  const answer = task === 'afford' ? Math.floor(paid / prices[0]) : cents / 100;
  const label = each(lang => {
    const euro = value => `€${dec(value % 100 ? (value / 100).toFixed(2) : value / 100, lang)}`;
    const goods = lines.map(([item, price, quantity = 1]) => `${names[lang][item]}: ${euro(price)}${quantity > 1 && task !== 'unit' ? ` × ${quantity}` : ''}.`);
    if (task === 'unit') goods.push({ en: `This is the price of the whole pack of ${quantities[0]}.`, lv: `Tā ir cena par visu iepakojumu, tajā ir ${quantities[0]}.`, ru: `Это цена за весь набор из ${quantities[0]}.` }[lang]);
    if (paid) goods.push(`${{ en: 'Money', lv: 'Nauda', ru: 'Деньги' }[lang]}: ${euro(paid)}.`);
    if (discount) goods.push(`${{ en: 'Discount', lv: 'Atlaide', ru: 'Скидка' }[lang]}: ${discount}%.`);
    return goods.join(' ');
  });
  const model = { kind: 'money', task, prices, quantities, paid, discount, unit: 'euros', items: lines.map(l => l[0]), label };
  return { model, ...offer(answer, wrong) };
}

// ---------- clock ----------
const hour12 = n => Math.floor(n / 60) % 12 || 12;
export function read(time, wrong) {
  const h = hour12(time), half = time % 60 === 30;
  assert.ok(half || time % 60 === 0, 'o’clock or half past');
  const label = half ? T(`Short hand: between ${h} and ${h % 12 + 1}. Long hand: 6.`, `Īsais rādītājs: starp ${h} un ${h % 12 + 1}. Garais rādītājs: 6.`, `Короткая стрелка: между ${h} и ${h % 12 + 1}. Длинная стрелка: 6.`)
    : T(`Short hand: ${h}. Long hand: 12.`, `Īsais rādītājs: ${h}. Garais rādītājs: 12.`, `Короткая стрелка: ${h}. Длинная стрелка: 12.`);
  return { model: { kind: 'clock', task: 'read', minutes: time, analog: true, label }, ...offer(hm(time), wrong.map(hm)) };
}
const span = (from, to, wrong, size) => {
  assert.ok(to > from && (to - from) % size === 0, 'a forward stretch');
  const text = `${hm(from)} → ${hm(to)}`;
  return { model: { kind: 'clock', task: 'elapsed', minutes: from, end: to, analog: false, label: T(text, text, text) }, ...offer((to - from) / size, wrong) };
};
/** Whole hours between two times; the English question asks "How many hours". */
export const hours = (from, to, wrong) => ({ ...span(from, to, wrong, 60), unit: 'hours' });
export const minutesBetween = (from, to, wrong) => ({ ...span(from, to, wrong, 1), unit: 'minutes' });
function shifted(task, time, duration, wrong) {
  const label = T(`Clock: ${hm(time)}. It takes ${duration} min.`, `Pulkstenis: ${hm(time)}. Tas ilgst ${duration} min.`, `Часы: ${hm(time)}. Нужно ${duration} мин.`);
  return { model: { kind: 'clock', task, minutes: time, duration, analog: true, label }, ...offer(hm(task === 'start' ? time - duration : time + duration), wrong.map(hm)) };
}
export const finish = (from, duration, wrong) => shifted('finish', from, duration, wrong);
export const start = (end, duration, wrong) => shifted('start', end, duration, wrong);

// ---------- water ----------
function jug(model, answer, wrong) {
  assert.ok(model.amounts.every((v, i) => v > 0 && v <= model.capacities[i]), `liquid fits: ${model.amounts} in ${model.capacities}`);
  return { model: { kind: 'capacity', ...model }, ...offer(answer, wrong) };
}
export function pour(unit, amounts, capacities, wrong) {
  const say = unit === 'cups' ? cups : ml;
  assert.ok(sum(capacities) > sum(amounts), 'the rim must not show the total');
  const label = each(lang => `${{ en: 'To pour together', lv: 'Jāsalej kopā', ru: 'Слить вместе' }[lang]}: ${amounts.map(a => say(a)[lang]).join(', ')}.`);
  return jug({ task: 'total', amounts, capacities, portion: unit === 'cups' ? 1 : 50, unit, ...(unit === 'ml' && { scale: { minor: 50, major: 200 } }), label }, sum(amounts), wrong);
}
export function space(unit, have, capacity, wrong) {
  const say = unit === 'cups' ? cups : ml;
  const label = each(lang => `${{ en: 'The jug holds', lv: 'Krūkas tilpums', ru: 'Объём кувшина' }[lang]}: ${say(capacity)[lang]}. ${{ en: 'Inside', lv: 'Iekšā', ru: 'Внутри' }[lang]}: ${say(have)[lang]}.`);
  return jug({ task: 'space', amounts: [have], capacities: [capacity], portion: unit === 'cups' ? 1 : 50, unit, ...(unit === 'ml' && { scale: { minor: 50, major: 200 } }), label }, capacity - have, wrong);
}
/** `servings` counts full portions; `containers` also needs one for what is left. */
export function portions(task, unit, amount, portion, container, wrong) {
  const say = unit === 'cups' ? cups : ml;
  const count = task === 'containers' ? Math.ceil(amount / portion) : Math.floor(amount / portion);
  assert.ok(count >= 1 && count <= 10, `a row of vessels that fits: ${count}`);
  const label = each(lang => `${{ en: 'To pour', lv: 'Jāpārlej', ru: 'Разлить' }[lang]}: ${say(amount)[lang]}. ${{ en: 'One portion', lv: 'Viena porcija', ru: 'Одна порция' }[lang]}: ${say(portion)[lang]}.`);
  return jug({ task, amounts: [amount], capacities: [amount], portion, unit, portionContainer: container, label }, count, wrong);
}

// ---------- shapes and boxes ----------
export function shapes(task, keys, wrong) {
  assert.ok(!keys.includes('rect'), 'regular shapes only');
  const list = each(lang => keys.map(key => SHAPES[key].name[lang]).join(', '));
  const model = { kind: 'shapes', task, sides: keys.map(key => SHAPES[key].sides), rectangle: false,
    label: T(`Shapes: ${list.en}.`, `Figūras: ${list.lv}.`, `Фигуры: ${list.ru}.`) };
  return { model, ...offer(sum(model.sides), wrong) };
}
export function block(width, height, depth, wrong) {
  const label = T(`A block of cubes: width ${width}, height ${height}, depth ${depth}.`, `Kubu bloks: platums ${width}, augstums ${height}, dziļums ${depth}.`, `Блок из кубиков: ширина ${width}, высота ${height}, глубина ${depth}.`);
  return { model: { kind: 'solid', width, height, depth, answerUnit: 'cubes', label }, ...offer(width * height * depth, wrong) };
}

/** One story task. `explain` may use the computed answer. */
export function task(made, q, hint, explain, steps) {
  return { ...made, q, hint, exp: typeof explain === 'function' ? explain(made.answer) : explain, steps };
}
