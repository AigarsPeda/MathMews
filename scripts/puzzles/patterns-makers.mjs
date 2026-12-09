import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';
import { ruForm } from './count-forms.mjs';

/**
 * Puzzle makers for the patterns path (wave 11). Every term, answer and wrong choice is computed from a rule.
 * Every spec lists its answer first and the path pass rotates the answer position.
 */
export { W };
const LANGS = ['en', 'lv', 'ru'];
const each = fn => Object.fromEntries(LANGS.map(lang => [lang, fn(lang)]));
export const same = text => W(text, text, text);
const num = value => same(String(value));
/** Take-away is written with a true minus sign. */
const signed = d => d < 0 ? `−${-d}` : `+${d}`;

// ---------- rules ----------
export const add = d => ({ kind: 'add', d, term: (start, i) => start + d * i });
export const mul = k => ({ kind: 'mul', k, term: (start, i) => start * k ** i });
export const div = k => ({ kind: 'div', k, term: (start, i) => start / k ** i });
/** The first jump is `first`; every jump after it changes by `change`. */
export const grow = (first, change) => ({ kind: 'grow', term: (start, i) => start + first * i + change * i * (i - 1) / 2 });
/** `start` is the first side length: squares(1) gives 1, 4, 9. */
export const squares = { kind: 'square', term: (start, i) => (start + i) ** 2 };
/** `start` is the first number of rows: triangles(1) gives 1, 3, 6. */
export const triangles = { kind: 'triangle', term: (start, i) => (start + i) * (start + i + 1) / 2 };
/** The same short group again and again; the start is not used. */
export const loop = (...unit) => ({ kind: 'loop', unit, term: (_, i) => unit[i % unit.length] });

export function terms(rule, start, count) {
  const list = Array.from({ length: count }, (_, i) => rule.term(start, i));
  assert.ok(list.every(n => Number.isInteger(n) && n >= 0), `whole numbers from ${rule.kind} ${start}: ${list}`);
  return list;
}

/** One sentence that shows why the row goes on this way. */
export function why(rule, list) {
  const row = list.join(', ');
  const jumps = list.slice(1).map((n, i) => signed(n - list[i])).join(', ');
  switch (rule.kind) {
    case 'add': return rule.d > 0
      ? W(`Add ${rule.d} each time: ${row}.`, `Katru reizi pieskaiti ${rule.d}: ${row}.`, `Каждый раз прибавляй ${rule.d}: ${row}.`)
      : W(`Take away ${-rule.d} each time: ${row}.`, `Katru reizi atņem ${-rule.d}: ${row}.`, `Каждый раз отнимай ${-rule.d}: ${row}.`);
    case 'mul': return W(`Multiply by ${rule.k} each time: ${row}.`, `Katru reizi reizini ar ${rule.k}: ${row}.`, `Каждый раз умножай на ${rule.k}: ${row}.`);
    case 'div': return W(`Divide by ${rule.k} each time: ${row}.`, `Katru reizi dali ar ${rule.k}: ${row}.`, `Каждый раз дели на ${rule.k}: ${row}.`);
    case 'grow': return W(`The jumps change: ${jumps}. So the row is ${row}.`, `Lēcieni mainās: ${jumps}. Tāpēc rinda ir ${row}.`, `Шаги меняются: ${jumps}. Значит, ряд такой: ${row}.`);
    case 'square': {
      const sides = list.map(n => `${Math.sqrt(n)} × ${Math.sqrt(n)} = ${n}`).join(', ');
      return W(`These are square numbers: ${sides}.`, `Tie ir kvadrātskaitļi: ${sides}.`, `Это квадратные числа: ${sides}.`);
    }
    case 'triangle': return W(`Triangle numbers add one more each time: ${jumps}. So the row is ${row}.`, `Trīsstūra skaitļos katrs lēciens ir par vienu lielāks: ${jumps}. Tāpēc rinda ir ${row}.`,
      `У треугольных чисел каждый шаг на один больше: ${jumps}. Значит, ряд такой: ${row}.`);
    case 'loop': {
      const group = rule.unit.join(', ');
      return W(`The group ${group} comes again and again: ${row}.`, `Grupa ${group} atkārtojas atkal un atkal: ${row}.`, `Группа ${group} повторяется снова и снова: ${row}.`);
    }
    default: assert.fail(rule.kind);
  }
}

/** Two believable slips, such as an old jump used again or a count one off. In turn they sit above, around and below the answer. */
function slips(answer, full, at, rule, turn) {
  const near = full[at - 1] ?? full[at + 1];
  const before = full[at - 2];
  const old = before === undefined ? undefined : near + (near - before);
  const pool = rule.kind === 'loop' ? [...rule.unit, rule.unit.reduce((a, b) => a + b, 0), answer + 1]
    : rule.kind === 'add' ? [answer + 1, answer - 1, answer + Math.abs(rule.d), answer - Math.abs(rule.d)]
      : rule.kind === 'mul' ? [old, answer + rule.k, answer - rule.k, answer + near]
        : rule.kind === 'div' ? [old, near - answer / 2, answer * rule.k + answer, answer + 2]
          : [old, answer + 1, answer - 1, answer + 2];
  const fit = [...new Set([...pool, answer + 1, answer - 1, answer + 2, answer - 2])].filter(n => Number.isInteger(n) && n >= 0 && n !== answer);
  const above = fit.filter(n => n > answer), below = fit.filter(n => n < answer);
  const pick = [above.slice(0, 2), [above[0], below[0]], below.slice(0, 2)][turn % 3];
  const chosen = pick.length === 2 && pick.every(n => n !== undefined) ? pick : above.slice(0, 2);
  assert.equal(chosen.length, 2, `two slips near ${answer} in ${full}`);
  return chosen;
}
let turn = 0;

const make = (type, kind, q, exp, rest, o = {}) => ({ type, kind, q, exp, rep: 'symbols', steps: 1, ...rest, ...o });
const numbers = list => list.map(n => typeof n === 'number' ? num(n) : typeof n === 'string' ? same(n) : n);
function choices(list, where) {
  const out = numbers(list);
  assert.equal(new Set(out.map(c => c.en)).size, 3, `${where}: three different answers ${out.map(c => c.en)}`);
  return out;
}

/** What comes after the four (or `count`) tiles. */
export function next(rule, start, q, o = {}) {
  const count = o.count ?? 4, full = terms(rule, start, count + 1), answer = full[count];
  const wrong = o.wrong ?? slips(answer, full, count, rule, turn++);
  return make('pattern_next', rule.kind === 'loop' ? 'loop' : 'next', q, why(rule, full), { payload: { sequence: full.slice(0, count) }, list: choices([answer, ...wrong], q.en) }, o);
}

/** A story, then the row with one number hidden. The story must not end with a number. */
export function gap(story, rule, start, o = {}) {
  const full = terms(rule, start, o.count ?? 5), at = o.at ?? 2, answer = full[at];
  const row = full.map((n, i) => i === at ? '?' : n).join(', ');
  const wrong = o.wrong ?? slips(answer, full, at, rule, turn++);
  // An easy card may close the row with its own question; the harder tracks leave `ask` out.
  const { ask, ...rest } = o;
  return make('multiple_choice', rule.kind === 'loop' ? 'loop' : 'gap', each(lang => `${story[lang]} ${row}.${ask ? ` ${ask[lang]}` : ''}`), why(rule, full), { list: choices([answer, ...wrong], story.en) }, rest);
}

/** Rules such as "+6" or "×2+1", run from left to right. */
export function run(input, rule) {
  const steps = [...rule.matchAll(/([+−×÷])(\d+)/g)];
  assert.equal(steps.map(m => m[0]).join(''), rule, `rule ${rule}`);
  let value = input;
  const chain = steps.map(([, op, n]) => {
    const k = Number(n), before = value;
    value = op === '+' ? value + k : op === '−' ? value - k : op === '×' ? value * k : value / k;
    return `${before} ${op} ${k} = ${value}`;
  });
  return { value, chain: chain.join(', ') };
}

/**
 * A machine turns `input` into an output; the first rule listed is the right one. `pairs` are other results named in the
 * question: the right rule fits them all, while a wrong rule may fit some of them but never the machine's own pair.
 */
export function machine(input, rules, q, o = {}) {
  const output = run(input, rules[0]).value;
  assert.ok(Number.isInteger(output) && output >= 0, `${input} ${rules[0]}`);
  for (const rule of rules.slice(1)) assert.notEqual(run(input, rule).value, output, `${input} ${rule} also gives ${output}`);
  for (const [a, b] of o.pairs ?? []) assert.equal(run(a, rules[0]).value, b, `${rules[0]} turns ${a} into ${b}`);
  const lines = [...(o.pairs ?? []).map(([a]) => run(a, rules[0]).chain), run(input, rules[0]).chain].join('. ');
  const exp = o.pairs?.length
    ? W(`Try the rule on every pair: ${lines}. It fits them all.`, `Izmēģini likumu ar katru pāri: ${lines}. Tas der visiem.`, `Примени правило к каждой паре: ${lines}. Оно подходит всем.`)
    : W(`Try the rule on the number going in: ${lines}. It fits.`, `Izmēģini likumu ar skaitli, ko ieliec: ${lines}. Tas der.`, `Примени правило к входному числу: ${lines}. Оно подходит.`);
  return make('function_machine', o.pairs ? 'pairs' : 'machine', q, exp, { payload: { input, output }, list: choices(rules, q.en), rep: 'model' }, o);
}

/** A row with two gaps to mend from spare tiles. */
export function mend(rule, start, gaps, spare, q, o = {}) {
  const full = terms(rule, start, o.count ?? 5), solution = gaps.map(i => full[i]);
  assert.equal(gaps.length, 2);
  assert.notEqual(solution[0], solution[1], `two different tiles: ${full}`);
  assert.ok(spare.every(n => !full.includes(n)), `spare tiles never fit: ${spare} in ${full}`);
  assert.ok(full.some((_, i) => i && !gaps.includes(i) && !gaps.includes(i - 1)), `two neighbours stay: ${full} ${gaps}`);
  return make('repair_pattern', 'mend', q, why(rule, full), { payload: { sequence: full.map((n, i) => gaps.includes(i) ? null : n), tiles: [spare[0], solution[1], solution[0], spare[1]], solution } }, o);
}

/** One number in a written row breaks the rule; the answer is that number. */
export function slip(story, rule, start, at, bad, q, o = {}) {
  const full = terms(rule, start, o.count ?? 5);
  assert.notEqual(full[at], bad);
  assert.ok(!full.includes(bad), `the wrong number is not elsewhere in the row: ${bad}`);
  const row = full.map((n, i) => i === at ? bad : n).join(', ');
  const rest = why(rule, full);
  const exp = each(lang => `${rest[lang]} ${{ en: `So ${bad} should be ${full[at]}.`, lv: `Tāpēc ${bad} vietā jābūt ${full[at]}.`, ru: `Значит, вместо ${bad} должно быть ${full[at]}.` }[lang]}`);
  const others = o.wrong ?? [full[at === 1 ? 2 : at - 1], full[at === full.length - 1 ? at - 2 : at + 1]];
  return make('multiple_choice', 'slip', each(lang => `${story[lang]} ${row}. ${q[lang]}`), exp, { list: choices([bad, ...others], story.en), steps: 2 }, o);
}

/** A choice question worded by the lesson. The first listed choice is the answer. */
export const ask = (kind, q, list, exp, o = {}) => make('multiple_choice', kind, q, exp, { list: choices(list, q.en) }, o);

// ---------- picture rows ----------
export const PICTURE = {
  star: W('Star', 'Zvaigzne', 'Звезда'), shell: W('Shell', 'Gliemežvāks', 'Ракушка'), ball: W('Ball', 'Bumba', 'Мяч'),
  balloon: W('Balloon', 'Balons', 'Шарик'), apple: W('Apple', 'Ābols', 'Яблоко'), cookie: W('Cookie', 'Cepums', 'Печенье'),
  mouse: W('Mouse', 'Pele', 'Мышка'), book: W('Book', 'Grāmata', 'Книга'), cat: W('Cat', 'Kaķis', 'Кот'),
};
const ROW_LABEL = W('Pattern row', 'Rakstu rinda', 'Ряд с узором');
/** `unit` spells the repeating group, such as 'star star ball'; `length` pictures are drawn and the next one is asked. */
export function pictures(unit, length, other, q, o = {}) {
  const group = unit.split(' '), kinds = [...new Set(group)];
  const line = Array.from({ length }, (_, i) => kinds.indexOf(group[i % group.length]));
  assert.ok(length > group.length && length <= 7, `the group shows once and the row stays countable: ${unit} ${length}`);
  const answer = group[length % group.length];
  const wrong = [...kinds.filter(k => k !== answer), ...other.split(' ')].slice(0, 2);
  const model = { kind: 'pictograph', mode: 'mixed', task: 'repeat', unit: group.length, line, ask: [kinds.indexOf(answer)],
    rows: kinds.map((object, i) => ({ name: PICTURE[object], object, count: line.filter(at => at === i).length })), label: ROW_LABEL };
  assert.ok(model.rows.every(row => row.count >= 1), `every picture is drawn: ${unit} ${length}`);
  const names = lang => group.map(k => PICTURE[k][lang].toLowerCase()).join(', ');
  const exp = each(lang => ({ en: `The group ${names('en')} repeats. Next comes: ${PICTURE[answer].en.toLowerCase()}.`,
    lv: `Atkārtojas grupa: ${names('lv')}. Tālāk nāk ${PICTURE[answer].lv.toLowerCase()}.`,
    ru: `Повторяется группа: ${names('ru')}. Дальше идёт ${PICTURE[answer].ru.toLowerCase()}.` })[lang]);
  return make('multiple_choice', 'picture', q, exp, { list: choices([PICTURE[answer], ...wrong.map(k => PICTURE[k])], q.en), model, rep: 'objects' }, o);
}

// ---------- formats ----------
export const typed = spec => ({ ...spec, format: 'w' });
export const judged = spec => ({ ...spec, format: 'j' });
/** A task that practises the lesson before; it keeps that lesson's hint and counts as review. */
export const review = (lesson, spec) => ({ ...spec, review: lesson });

export const times = k => ruForm(k, 'раз', 'раза', 'раз');
