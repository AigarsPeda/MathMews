import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';

/** Puzzle makers for the operations path. In every `list` of choices the first entry is the answer. */
const make = (type, q, exp, extra, o = {}) => ({ type, q, exp, rep: 'symbols', steps: 1, ...extra, ...o });
const compute = (a, b, o) => o === '+' ? a + b : o === '-' ? a - b : o === '×' ? a * b : a / b;

export const mc = (steps, q, list, exp, o) => make('multiple_choice', q, exp, { list: list.map(v => typeof v === 'number' ? String(v) : v), steps }, o);

export const bal = (steps, leftDisplay, rightValue, list, q, exp, o) =>
  make('balance', q, exp, { payload: { leftDisplay, rightValue }, list: list.map(String), steps, rep: 'model' }, o);

/** Rules are strings such as "+6" or "×2+3" and run from left to right. */
const run = (input, rule) => [...rule.matchAll(/([+−×÷])(\d+)/g)].reduce((v, [, o, n]) => compute(v, Number(n), o === '−' ? '-' : o), input);
export const fm = (steps, input, list, q, exp, o) => {
  const output = run(input, list[0]);
  for (const rule of list.slice(1)) assert.notEqual(run(input, rule), output, `${input} ${rule}`);
  return make('function_machine', q, exp, { payload: { input, output }, list, steps, rep: 'model' }, o);
};

export const path = (steps, start, moves, target, q, exp, o) => {
  assert.equal(moves.reduce((v, [op, n]) => compute(v, n, op), start), target, `path from ${start}`);
  return make('operation_path', q, exp, { payload: { start, target, steps: moves.map(([operator, operand]) => ({ operand, operator })) }, steps, rep: 'model' }, o);
};

export const build = (steps, numbers, solution, target, q, exp, o) =>
  make('target_build', q, exp, { payload: { numbers, target, solution }, steps }, o);

/** The first option is the larger one; the path pass alternates the sides. */
export const compare = (steps, bigger, smaller, q, exp, o) =>
  make('compare', q, exp, { payload: { optionA: bigger, optionB: smaller }, steps }, o);

export const claim = (steps, statement, isTrue, q, exp, o) => make('true_false', q, exp, { payload: { statement }, isTrue, steps }, o);

export const fix = (steps, wrong, list, q, exp, o) => make('fix_mistake', q, exp, { payload: { wrongWork: [wrong] }, list, steps }, o);

export const estimate = (steps, expression, list, q, exp, o) =>
  make('estimate', q, exp, { payload: { expression }, list: list.map(String), steps }, o);

export const route = (steps, start, cells, target, q, exp, o) =>
  make('route_grid', q, exp, { payload: { columns: 3, start, target, moves: 3, cells: [null, ...cells.map(([operator, operand]) => ({ operator, operand }))] }, steps, rep: 'model' }, o);

export const line = (steps, start, delta, q, o) => {
  const end = start + delta, signed = n => n < 0 ? `−${-n}` : String(n), n = Math.abs(delta);
  const sum = `${start < 0 ? `(${signed(start)})` : start} ${delta < 0 ? '−' : '+'} ${n} = ${signed(end)}.`;
  const exp = W(`Start at ${signed(start)} and move ${n} to the ${delta < 0 ? 'left' : 'right'}. ${sum}`,
    `Sāc no ${signed(start)} un pārvietojies par ${n} pa ${delta < 0 ? 'kreisi' : 'labi'}. ${sum}`,
    `Начни с ${signed(start)} и сдвинься на ${n} ${delta < 0 ? 'влево' : 'вправо'}. ${sum}`);
  return make('signed_line', q, exp, { payload: { mode: 'move', start, delta, min: -6, max: 6, guided: false }, helpTemplate: 'signed_line', steps, rep: 'model' }, o);
};

export const equation = (steps, a, b, c, q, o) => {
  const x = (c - b) / a;
  // The balance draws one tile per x and per unit added; more than four x tiles run off a phone screen.
  assert.ok(a > 1 && a <= 4 && b !== 0 && Math.abs(b) <= 6 && c >= 0 && Number.isInteger(x), `${a}x ${b} = ${c}`);
  const first = b > 0 ? `${c} − ${b} = ${c - b}` : `${c} + ${-b} = ${c - b}`;
  const exp = W(`${first}, so ${a}x = ${c - b}. Then ${c - b} ÷ ${a} = ${x}.`, `${first}, tātad ${a}x = ${c - b}. Tad ${c - b} ÷ ${a} = ${x}.`,
    `${first}, значит, ${a}x = ${c - b}. Тогда ${c - b} ÷ ${a} = ${x}.`);
  return make('equation_board', q, exp, { payload: { a, b, c, guided: false }, helpTemplate: 'equation_board', steps, rep: 'model' }, o);
};

export { W };
