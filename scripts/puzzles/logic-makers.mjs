import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';

/**
 * Puzzle makers for the hard logic path. Every answer is computed from the clues and checked to be the only one.
 * In every `list` of choices the first entry is the answer; the path pass rotates its position.
 */
export { W };

const make = (type, q, exp, extra, o = {}) => ({ type, q, exp, rep: 'symbols', steps: 1, ...extra, ...o });
const range = length => Array.from({ length }, (_, i) => i);

/** One candidate passes the test. With `only`, no other whole number passes it either. */
export function pick(q, candidates, test, exp, o = {}) {
  const found = candidates.filter(test);
  assert.equal(found.length, 1, `exactly one choice fits: ${q.en}`);
  if (o.only) assert.deepEqual(range(500).filter(test), found, `the clues allow one number: ${q.en}`);
  return make('multiple_choice', q, exp, { list: [found[0], ...candidates.filter(c => c !== found[0])], ...(o.help && { helpTemplate: o.help }) }, o);
}

const OFTEN = [W('Always', 'Vienmēr', 'Всегда'), W('Sometimes', 'Dažreiz', 'Иногда'), W('Never', 'Nekad', 'Никогда')];
/** The verdict comes from trying the claim on many whole numbers. */
export function always(q, holds, exp, o = {}) {
  const results = range(200).map(holds);
  const verdict = results.every(Boolean) ? 0 : results.some(Boolean) ? 1 : 2;
  return make('multiple_choice', q, exp, { list: [OFTEN[verdict], ...OFTEN.filter((_, i) => i !== verdict)], ...(o.help && { helpTemplate: o.help }) }, o);
}

function value(expression) {
  const tokens = expression.trim().split(' ');
  const terms = [Number(tokens[0])];
  const signs = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i], next = Number(tokens[i + 1]);
    if (op === '×') terms.push(terms.pop() * next);
    else if (op === '÷') terms.push(terms.pop() / next);
    else { signs.push(op); terms.push(next); }
  }
  return terms.slice(1).reduce((total, n, i) => signs[i] === '+' ? total + n : total - n, terms[0]);
}
/** A claim to judge. `statement` is the arithmetic shown after answering; its truth must match the expected verdict. */
export function claim(statement, expected, q, exp, o = {}) {
  const [left, sign, right] = statement.split(/([=>])/);
  const isTrue = sign === '=' ? value(left) === value(right) : value(left) > value(right);
  assert.equal(isTrue, expected, `${statement} should be ${expected}: ${q.en}`);
  return make('true_false', q, exp, { payload: { statement, hideStatement: true }, isTrue }, o);
}

const apply = (a, op, b) => op === '+' ? a + b : op === '×' ? a * b : op === '÷' ? a / b : a - b;
/** Minka's line is wrong; the right operation on the same two numbers gives the first choice. */
export function fix(a, op, b, claimed, list, q, exp, o = {}) {
  const right = o.right ?? op;
  const answer = apply(a, right === '-' ? '−' : right, b);
  assert.equal(list[0], answer, `the first choice is the repaired result: ${q.en}`);
  assert.notEqual(claimed, answer, `Minka's line must be wrong: ${q.en}`);
  const written = op === '-' ? '−' : op;
  return make('fix_mistake', q, exp, { list, work: `${a} ${written} ${b} = ${claimed}`, helpTemplate: 'fix_mistake' }, o);
}

const permutations = list => list.length < 2 ? [list] : list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]));
/**
 * Who has what: try every way to hand out the items, keep those that obey the clues, and require that they all agree
 * on the asked person or item. `choices` lists the three answers offered.
 */
export function deduce(people, items, clues, ask, choices, q, exp, o = {}) {
  const solutions = permutations(range(items.length)).filter(plan => clues.every(clue => clue(person => plan[person])));
  assert.ok(solutions.length, `the clues allow a solution: ${q.en}`);
  const answers = new Set(solutions.map(plan => ask({ holder: item => people[plan.indexOf(item)], item: person => items[plan[person]] })));
  assert.equal(answers.size, 1, `the clues decide the answer: ${q.en}`);
  const [answer] = answers;
  assert.ok(choices.includes(answer), `the answer is offered: ${q.en}`);
  return make('multiple_choice', q, exp, { list: [answer, ...choices.filter(c => c !== answer)], deduction: true }, o);
}

/** Two baskets around a limit: below it, or at least it. */
export function sortRange(boundary, numbers, q, o = {}) {
  assert.ok(numbers.includes(boundary), 'the limit itself is one of the cards');
  const below = numbers.filter(n => n < boundary).join(', '), reached = numbers.filter(n => n >= boundary).join(', ');
  const exp = W(`Less than ${boundary}: ${below}. At least ${boundary}: ${reached}. The card ${boundary} itself is not less than ${boundary}.`,
    `Mazāki par ${boundary}: ${below}. Vismaz ${boundary}: ${reached}. Pati kartīte ${boundary} nav mazāka par ${boundary}.`,
    `Меньше ${boundary}: ${below}. Не меньше ${boundary}: ${reached}. Сама карточка ${boundary} не меньше, чем ${boundary}.`);
  return make('sort_buckets', q, exp, { payload: { rule: 'range', numbers, boundary } }, o);
}

export function pairs(numbers, target, q, o = {}) {
  const found = numbers.flatMap((a, i) => numbers.slice(i + 1).filter(b => a + b === target).map(b => [a, b]));
  assert.ok(found.length >= 2, `at least two pairs make ${target}`);
  const list = found.map(([a, b]) => `${a} + ${b} = ${target}`).join(', ');
  const tail = lang => o.ending ? ` ${o.ending[lang]}` : '';
  return make('find_all_pairs', q, W(`The pairs are ${list}.${tail('en')}`, `Pāri ir ${list}.${tail('lv')}`, `Пары: ${list}.${tail('ru')}`),
    { payload: { numbers, target } }, o);
}

/** Every multiple in the stated range, with two taken out. */
export function repair(full, gaps, spare, q, o = {}) {
  const step = full[1] - full[0];
  assert.ok(full.every((n, i) => n === full[0] + i * step && n % step === 0), 'the strip is a list of multiples');
  const solution = gaps.map(i => full[i]);
  assert.ok(spare.every(n => !full.includes(n)), 'spare cards never fit');
  const list = full.join(', ');
  const exp = W(`Each number is ${step} more than the one before: ${list}.`, `Katrs skaitlis ir par ${step} lielāks nekā iepriekšējais: ${list}.`, `Каждое число на ${step} больше предыдущего: ${list}.`);
  return make('repair_pattern', q, exp, { payload: { sequence: full.map((n, i) => gaps.includes(i) ? null : n), tiles: [solution[1], spare[0], solution[0], spare[1]], solution } }, o);
}

/** A 3 by 2 board of machines. Exactly one three-move route from the first cell to the last reaches the target. */
export function route(start, machines, path, words, o = {}) {
  const cells = [null, ...machines.map(([operator, operand]) => ({ operator, operand }))];
  const run = cellsOnWay => cellsOnWay.slice(1).reduce((n, i) => apply(n, cells[i].operator === '-' ? '−' : cells[i].operator, cells[i].operand), start);
  const target = run(path);
  const routes = [[0, 1, 2, 5], [0, 1, 4, 5], [0, 3, 4, 5]];
  assert.deepEqual(routes.filter(way => run(way) === target), [path], 'one route reaches the exit number');
  let at = start;
  const steps = path.slice(1).map(i => {
    const { operator, operand } = cells[i], sign = operator === '-' ? '−' : operator, before = at;
    at = apply(at, sign, operand);
    return `${before} ${sign} ${operand} = ${at}`;
  }).join(', ');
  return make('route_grid', words(start, target), W(`One route works: ${steps}.`, `Der šis ceļš: ${steps}.`, `Подходит такой путь: ${steps}.`),
    { payload: { columns: 3, start, target, moves: path.length - 1, cells } }, o);
}

const INVERSE = { '+': '−', '×': '÷' };
const THEN = W('then', 'tad', 'потом');
/**
 * Choose the way back through a two-step machine. The right choice undoes the last step first.
 * (An operation_path card would replace the story with a general prompt, so this one is a choice.)
 */
export function undo(start, forward, words, o = {}) {
  const result = forward.reduce((n, [op, k]) => apply(n, op, k), start);
  const back = [...forward].reverse().map(([op, k]) => [INVERSE[op], k]);
  // The same inverses in the forward order, and the machine's own last sign left unchanged.
  const ways = [back, [...back].reverse(), [[forward[1][0], forward[1][1]], back[1]]];
  const run = way => way.reduce((n, [op, k]) => apply(n, op, k), result);
  assert.deepEqual(ways.map(way => run(way) === start), [true, false, false], 'only the first way leads back');
  const label = way => W(...['en', 'lv', 'ru'].map(lang => way.map(([op, k]) => `${op} ${k}`).join(`, ${THEN[lang]} `)));
  let at = result;
  const line = back.map(([op, k]) => {
    const before = at;
    at = apply(at, op, k);
    return `${before} ${op} ${k} = ${at}`;
  }).join(', ');
  return make('multiple_choice', words(result), W(`Undo the last step first: ${line}.`, `Vispirms atcel pēdējo soli: ${line}.`, `Сначала отмени последний шаг: ${line}.`),
    { list: ways.map(label), helpTemplate: 'operation_path' }, o);
}

/** Two boxes with a fixed total: the small box for a row of growing differences, with two taken out. */
export function smallBoxes(total, differences, gaps, spare, q, o = {}) {
  const full = differences.map(extra => (total - extra) / 2);
  const step = full[1] - full[0];
  assert.ok(full.every((n, i) => Number.isInteger(n) && n === full[0] + i * step), 'the small box changes by equal steps');
  const solution = gaps.map(i => full[i]);
  assert.ok(spare.every(n => !full.includes(n)), 'spare cards never fit');
  const lines = differences.map((extra, i) => `${total} − ${extra} = ${total - extra}, ${total - extra} ÷ 2 = ${full[i]}`);
  const exp = W(`Take the extra off, then halve. ${gaps.map(i => lines[i]).join('; ')}.`, `Noņem lieko un tad dali uz pusēm. ${gaps.map(i => lines[i]).join('; ')}.`, `Убери лишнее и раздели пополам. ${gaps.map(i => lines[i]).join('; ')}.`);
  return make('repair_pattern', q, exp, { payload: { sequence: full.map((n, i) => gaps.includes(i) ? null : n), tiles: [solution[1], spare[0], solution[0], spare[1]], solution } }, o);
}
