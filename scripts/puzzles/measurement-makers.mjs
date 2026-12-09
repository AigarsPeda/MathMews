import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';
import { lvCount, ruForm } from './count-forms.mjs';

/**
 * Puzzle makers for the hard measurement path (wave 7). Every answer and wrong choice is computed from the quantities.
 * `r` asks for another way to answer: 'c' three new choices, 'w' typed, 'j' judge Minka's value.
 */
export { W, lvCount, ruForm };

/** "6 squares" as a nominative count in each language. */
export const squares = n => ({ en: `${n} ${n === 1 ? 'square' : 'squares'}`, lv: `${n} ${lvCount(n, 'rūtiņa', 'rūtiņas')}`, ru: `${n} ${ruForm(n, 'клетка', 'клетки', 'клеток')}` });
export const units = n => ({ en: `${n} ${n === 1 ? 'unit' : 'units'}`, lv: `${n} ${lvCount(n, 'vienība', 'vienības')}`, ru: `${n} ${ruForm(n, 'единица', 'единицы', 'единиц')}` });
/** A decimal is written with a comma in Latvian and Russian. */
export const dec = n => ({ en: String(n), lv: String(n).replace('.', ','), ru: String(n).replace('.', ',') });

/** Three different answers, the right one first. */
function list(answer, wrong, where) {
  const all = [answer, ...wrong];
  assert.equal(new Set(all.map(v => JSON.stringify(v))).size, 3, `${where}: three different choices, got ${JSON.stringify(all)}`);
  return all;
}
const near = (answer, candidates) => [...new Set([...candidates, answer + 1, answer - 1, answer + 2])].filter(n => n > 0 && n !== answer).slice(0, 2);

const spec = (type, o, fields) => ({ type, rep: 'model', steps: 1, ...fields, ...o });

/** Grid rectangle. `q` is the story; the working follows from the sides. */
export function geo(mode, width, height, q, o = {}, other) {
  const area = width * height, around = 2 * (width + height);
  let exp, answer, wrong;
  if (mode === 'area') {
    answer = area; wrong = near(area, [around, width + height]);
    exp = W(`${height} rows of ${width} squares: ${width} × ${height} = ${area} squares.`,
      `Rindu skaits ir ${height}, katrā rindā rūtiņu skaits ir ${width}: ${width} × ${height} = ${area}.`,
      `Рядов ${height}, в каждом клеток ${width}: ${width} × ${height} = ${area}.`);
  } else if (mode === 'perimeter') {
    answer = around; wrong = near(around, [area, width + height]);
    exp = W(`One length and one width make ${width} + ${height} = ${width + height}. The edge has two of each: 2 × ${width + height} = ${around}.`,
      `Viens garums un viens platums: ${width} + ${height} = ${width + height}. Malā katrs ir divreiz: 2 × ${width + height} = ${around}.`,
      `Одна длина и одна ширина: ${width} + ${height} = ${width + height}. По краю каждая идёт дважды: 2 × ${width + height} = ${around}.`);
  } else if (mode === 'missing_area') {
    answer = height; wrong = near(height, [area - width, height + 1]);
    exp = W(`The area is the two sides multiplied, so divide: ${area} ÷ ${width} = ${height}.`,
      `Laukums ir abu malu reizinājums, tāpēc dali: ${area} ÷ ${width} = ${height}.`,
      `Площадь равна произведению сторон, поэтому раздели: ${area} ÷ ${width} = ${height}.`);
  } else if (mode === 'missing_perimeter') {
    answer = height; wrong = near(height, [around - width, width + height]);
    exp = W(`Half of the way around is one length and one width: ${around} ÷ 2 = ${width + height}. Then ${width + height} − ${width} = ${height}.`,
      `Puse no perimetra ir viens garums un viens platums: ${around} ÷ 2 = ${width + height}. Tad ${width + height} − ${width} = ${height}.`,
      `Половина периметра равна одной длине и одной ширине: ${around} ÷ 2 = ${width + height}. Затем ${width + height} − ${width} = ${height}.`);
  } else {
    assert.equal(mode, 'compare');
    assert.equal(area, other.width * other.height, 'Compared pens cover the same floor');
    const b = 2 * (other.width + other.height);
    const verdict = around === b ? W('The two fences are equally long.', 'Abi žogi ir vienādi gari.', 'Оба забора одной длины.')
      : around > b ? W('A needs more fence.', 'A vajag garāku žogu.', 'Для A нужен забор длиннее.') : W('B needs more fence.', 'B vajag garāku žogu.', 'Для B нужен забор длиннее.');
    exp = Object.fromEntries(['en', 'lv', 'ru'].map(l => [l, `A: 2 × (${width} + ${height}) = ${around}. B: 2 × (${other.width} + ${other.height}) = ${b}. ${verdict[l]}`]));
  }
  return spec('geometry_measure', o, { q, exp, answer, wrong, payload: { mode, width, height, ...(other && { other }) }, help: `geometry_${mode}`,
    mathsKey: [mode, width, height] });
}
export const compare = (a, b, q, o) => geo('compare', a[0], a[1], q, o, { width: b[0], height: b[1] });

/** A story with three answers. `array` draws the squares of a rectangle. */
export function mc(q, answer, wrong, exp, o = {}) {
  const text = v => typeof v === 'number' ? String(v) : v;
  return spec('multiple_choice', o, { q, exp, answer, wrong, list: list(text(answer), wrong.map(text), q.en), rep: o.rep ?? (o.array ? 'model' : 'symbols') });
}
export const claim = (q, statement, isTrue, exp, o = {}) => spec('true_false', o, { q, exp, payload: { statement }, isTrue, rep: 'symbols' });
export function fix(q, wrongWork, answer, wrong, exp, o = {}) {
  return spec('fix_mistake', o, { q, exp, payload: { wrongWork: [wrongWork] }, list: list(answer, wrong, q.en), rep: 'symbols' });
}
/** Equal bottles: `a` bottles hold `b` litres; how much do `t` bottles hold? */
export function bottles(a, b, t, o = {}) {
  const one = b / a, answer = one * t;
  assert.ok(a > 1 && Number.isInteger(one) && Number.isInteger(answer), `bottles ${a}/${b}/${t}`);
  const ruBottles = `${a} ${ruForm(a, 'равной бутылке', 'равных бутылках', 'равных бутылках')}`;
  const ru = `${t} ${ruForm(t, 'бутылке', 'бутылках', 'бутылках')}`;
  const who = o.who ?? W('Herb water', 'Garšaugiem', 'Для трав');
  const q = o.ask ? W(`${who.en}: ${a} equal bottles hold ${b} L. How much do ${t} bottles hold?`,
    `${who.lv}: ${a} vienādās pudelēs ir ${b} l. Cik litru ietilpst ${t} ${lvCount(t, 'pudelē', 'pudelēs')}?`,
    `${who.ru}: в ${ruBottles} ${b} л. Сколько литров поместится в ${ru}?`)
    : W(`${who.en}: ${a} equal bottles hold ${b} L. How many litres in ${t}?`,
    `${who.lv}: ${a} vienādās pudelēs ir ${b} l. Cik litru ir ${t} ${lvCount(t, 'pudelē', 'pudelēs')}?`,
    `${who.ru}: в ${ruBottles} ${b} л. Сколько литров в ${ru}?`);
  const exp = t === 1 ? W(`Share the water equally: ${b} ÷ ${a} = ${one} L in one bottle.`, `Sadali ūdeni vienādi: ${b} ÷ ${a} = ${one} l vienā pudelē.`, `Раздели воду поровну: ${b} ÷ ${a} = ${one} л в одной бутылке.`)
    : W(`One bottle: ${b} ÷ ${a} = ${one} L. Then ${t} × ${one} = ${answer} L.`, `Viena pudele: ${b} ÷ ${a} = ${one} l. Tad ${t} × ${one} = ${answer} l.`, `Одна бутылка: ${b} ÷ ${a} = ${one} л. Затем ${t} × ${one} = ${answer} л.`);
  return spec('ratio_table', { ...o, who: undefined, ask: undefined }, { q, exp, answer, wrong: near(answer, [b + t - a, one]), payload: { a, b, targetA: t }, help: 'ratio_table' });
}

const point = p => `(${p[0]}, ${p[1]})`.replace(/-/g, '−');
/** A walk along one grid line from A to B. */
export function walk(from, to, q, o = {}) {
  assert.ok(from[0] === to[0] || from[1] === to[1], 'A single walk follows one grid line');
  const across = from[1] === to[1], [a, b] = across ? [from[0], to[0]] : [from[1], to[1]];
  const answer = Math.abs(b - a), minus = n => String(n).replace('-', '−');
  const split = a * b < 0;
  const exp = split ? W(`From ${minus(a)} to 0 is ${Math.abs(a)} steps, and from 0 to ${minus(b)} is ${Math.abs(b)}. ${Math.abs(a)} + ${Math.abs(b)} = ${answer} steps.`,
    `No ${minus(a)} līdz 0 soļu skaits ir ${Math.abs(a)}, no 0 līdz ${minus(b)} tas ir ${Math.abs(b)}. ${Math.abs(a)} + ${Math.abs(b)} = ${answer}.`,
    `От ${minus(a)} до 0 шагов ${Math.abs(a)}, а от 0 до ${minus(b)} их ${Math.abs(b)}. ${Math.abs(a)} + ${Math.abs(b)} = ${answer}.`)
    : W(`Count the gaps from ${minus(a)} to ${minus(b)}: the walk is ${answer} steps.`, `Saskaiti atstarpes no ${minus(a)} līdz ${minus(b)}: soļu skaits ir ${answer}.`, `Посчитай промежутки от ${minus(a)} до ${minus(b)}: шагов ${answer}.`);
  return spec('coordinate_map', o, { q, exp, answer, wrong: near(answer, [answer + 1, answer - 1]), rep: 'grid', help: 'coordinate_map',
    payload: { mode: 'distance', min: -4, max: 4, start: { x: from[0], y: from[1] }, end: { x: to[0], y: to[1] } } });
}
/** Start at A and move; mark where the walk finishes. */
export function move(from, delta, q, o = {}) {
  const to = [from[0] + delta[0], from[1] + delta[1]];
  assert.ok(to.every(n => Math.abs(n) <= 4), 'The walk stays on the map');
  const sum = (a, d) => `${String(a).replace('-', '−')} ${d < 0 ? '−' : '+'} ${Math.abs(d)}`;
  const exp = W(`Across: ${sum(from[0], delta[0])}. Up or down: ${sum(from[1], delta[1])}. The walk ends at ${point(to)}.`,
    `Pa labi vai kreisi: ${sum(from[0], delta[0])}. Uz augšu vai leju: ${sum(from[1], delta[1])}. Gājiens beidzas punktā ${point(to)}.`,
    `Вправо или влево: ${sum(from[0], delta[0])}. Вверх или вниз: ${sum(from[1], delta[1])}. Путь заканчивается в точке ${point(to)}.`);
  return spec('coordinate_map', o, { q, exp, answer: point(to), rep: 'grid', help: 'coordinate_map',
    payload: { mode: 'translate', min: -4, max: 4, start: { x: from[0], y: from[1] }, end: { x: delta[0], y: delta[1] } } });
}
