import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';
import { lvCount, ruForm } from './count-forms.mjs';
import { pickHint } from './numbers-makers.mjs';

/**
 * Puzzle makers for the medium division path (wave 11, ages 8–9). Stories are written out in the lesson file; the
 * answer, the other choices, the working and the hint are computed here. Every hint teaches on a smaller example and
 * is picked so that the example never shows this puzzle's answer. In every `list` the first entry is the answer.
 */
export { W };
const same = text => W(text, text, text);
const num = n => same(String(n));
const hintFor = (examples, make, answer) => pickHint(examples.map(e => make(...e)), String(answer));
/** Three different numbers, the answer first. Later candidates fill a gap when two mistakes coincide. */
function numbers(answer, ...mistakes) {
  const wrong = [...new Set([...mistakes, answer + 1, answer - 1, answer + 2])].filter(n => n > 0 && n !== answer && Number.isInteger(n)).slice(0, 2);
  assert.equal(wrong.length, 2);
  return [answer, ...wrong].map(num);
}
/** The story must name the numbers the answer is computed from. */
function names(q, ...values) {
  const found = q.en.match(/\d+/g)?.map(Number) ?? [];
  for (const v of values) assert.ok(found.includes(v), `the question names ${v}: ${q.en}`);
}
/** Wordings take turns, so the same sentence does not return from card to card. */
const turns = list => { let k = 0; return (...args) => list[k++ % list.length](...args); };
const whole = (n, d) => { assert.equal(n % d, 0, `${n} ÷ ${d} is whole`); return n / d; };
const split = (n, d) => { const q = Math.floor(n / d), left = n - q * d; assert.ok(left, `${n} ÷ ${d} leaves something`); return [q, left]; };

// ---------- hints ----------
const SHARE = (n, p) => W(`Deal one to each in turn until nothing more goes round. ${n} split ${p} ways gives ${n / p} each.`,
  `Dali pa vienam katrā daļā, kamēr pietiek visām. Ja ${n} sadala ${p} daļās, katrā ir ${n / p}.`,
  `Раздавай по одному по очереди, пока хватает всем. Если ${n} разделить на ${p}, каждому достанется по ${n / p}.`);
const GROUP = (n, g) => W(`Take one group away at a time and count the groups. ${n} holds ${n / g} groups of ${g}.`,
  `Atdali pa vienai grupai un skaiti grupas. Skaitlī ${n} ir ${n / g} ${lvCount(n / g, 'grupa', 'grupas')} pa ${g}.`,
  `Отделяй по одной группе и считай группы. В ${n} помещаются ${n / g} ${ruForm(n / g, 'группа', 'группы', 'групп')} по ${g}.`);
const FAMILY = (a, b) => W(`Division undoes multiplication. Since ${a} × ${b} = ${a * b}, we know ${a * b} ÷ ${a} = ${b}.`,
  `Dalīšana atceļ reizināšanu. Tā kā ${a} × ${b} = ${a * b}, zinām, ka ${a * b} ÷ ${a} = ${b}.`,
  `Деление отменяет умножение. Раз ${a} × ${b} = ${a * b}, то ${a * b} ÷ ${a} = ${b}.`);
const CHECK = (n, d) => W(`Check by multiplying back. ${n} ÷ ${d} = ${n / d} is right because ${n / d} × ${d} = ${n}.`,
  `Pārbaudi, reizinot atpakaļ. ${n} ÷ ${d} = ${n / d} ir pareizi, jo ${n / d} × ${d} = ${n}.`,
  `Проверяй обратным умножением. Для ${n} ÷ ${d} = ${n / d} проверка такая: ${n / d} × ${d} = ${n}.`);
const RULE = (n, d) => W(`Try each rule on the number going in. If ${n} goes in and ${n / d} comes out, ÷${d} fits.`,
  `Izmēģini katru likumu ar skaitli, ko ieliec. Ja ieliek ${n} un iznāk ${n / d}, der ÷${d}.`,
  `Проверь каждое правило на входном числе. Если вошло ${n}, а вышло ${n / d}, подходит ÷${d}.`);
const RULE2 = (n, d, k) => W(`Do both steps on the number going in. For ÷${d}+${k} on ${n}: first ${n / d}, then ${n / d + k}.`,
  `Veic abus soļus ar skaitli, ko ieliec. Likums ÷${d}+${k} skaitlim ${n}: vispirms ${n / d}, tad ${n / d + k}.`,
  `Сделай оба шага с входным числом. Правило ÷${d}+${k} для ${n}: сначала ${n / d}, потом ${n / d + k}.`);
const REST = (n, d) => { const q = Math.floor(n / d), left = n % d; return W(`Fill as many whole groups as you can. The rest is smaller than a group. ${n} ÷ ${d} is ${q}, with ${left} left.`,
  `Saliec tik pilnu grupu, cik vari. Atlikums ir mazāks par grupu. ${n} ÷ ${d} ir ${q}, atlikums ${left}.`,
  `Собери столько полных групп, сколько получится. Остаток меньше группы. ${n} ÷ ${d} это ${q}, остаток ${left}.`); };
const UP = (n, d) => { const q = Math.floor(n / d), left = n % d; return W(`Ask whether the leftover needs a place too. ${n} children, tables for ${d}: ${q} fill up, ${left} still waiting, so ${q + 1}.`,
  `Pārbaudi, vai arī atlikumam vajag vietu. ${n} ${lvCount(n, 'bērns', 'bērni')}, pie galda ${d} ${lvCount(d, 'vieta', 'vietas')}: pilni galdi ir ${q}, bez vietas vēl ${left}, tātad ${q + 1}.`,
  `Проверь, нужно ли место и для остатка. Детей ${n}, за столом мест ${d}: полных столов ${q}, без места ещё ${left}, значит, ${q + 1}.`); };
const DOWN = (n, d) => { const q = Math.floor(n / d), left = n % d; return W(`Only full sets count here. ${n} beads, ${d} for a bracelet: ${q} are full and the ${left} extra are not enough.`,
  `Šeit der tikai pilni komplekti. ${n} ${lvCount(n, 'pērlīte', 'pērlītes')}, vienai rokassprādzei vajag ${d}: pilnas sanāk ${q}, un ar atlikumu ${left} nepietiek.`,
  `Здесь считаются только полные наборы. Бусин ${n}, на браслет нужно ${d}: полных выходит ${q}, а остатка ${left} уже не хватает.`); };
const BY = {
  2: [[[16], [12], [24]], n => W(`Dividing by 2 is halving. Half of ${n} is ${n / 2}.`, `Dalīt ar 2 nozīmē ņemt pusi. Puse no ${n} ir ${n / 2}.`, `Делить на 2 — значит, брать половину. Половина от ${n} это ${n / 2}.`)],
  3: [[[9], [12], [15], [21]], n => W(`Count in threes and count your steps. For ${n} ÷ 3 you land on ${n} after ${n / 3} steps.`,
    `Skaiti pa trīs. Piemērā ${n} ÷ 3 skaitli ${n} sasniedz ${n / 3} soļos.`,
    `Считай тройками и считай шаги. Для ${n} ÷ 3 до числа ${n} нужно ${n / 3} ${ruForm(n / 3, 'шаг', 'шага', 'шагов')}.`)],
  4: [[[12], [20], [8], [44]], n => W(`Dividing by 4 is halving twice. Half of ${n} is ${n / 2}, and half of ${n / 2} is ${n / 4}.`, `Dalīt ar 4 nozīmē divreiz ņemt pusi. Puse no ${n} ir ${n / 2}, un puse no ${n / 2} ir ${n / 4}.`, `Делить на 4 — значит, дважды взять половину. Половина от ${n} это ${n / 2}, а половина от ${n / 2} это ${n / 4}.`)],
  5: [[[15], [10], [20], [35]], n => W(`Count in fives and count your steps. For ${n} ÷ 5 you land on ${n} after ${n / 5} steps.`,
    `Skaiti pa pieci. Piemērā ${n} ÷ 5 skaitli ${n} sasniedz ${n / 5} soļos.`,
    `Считай пятёрками и считай шаги. Для ${n} ÷ 5 до числа ${n} нужно ${n / 5} ${ruForm(n / 5, 'шаг', 'шага', 'шагов')}.`)],
  10: [[[50], [30], [90], [20]], n => W(`Think in tens. ${n} is ${n / 10} tens, so ${n} ÷ 10 = ${n / 10}.`, `Domā desmitos. Skaitlī ${n} ir ${n / 10} ${lvCount(n / 10, 'desmits', 'desmiti')}, tātad ${n} ÷ 10 = ${n / 10}.`, `Считай десятками. В числе ${n} — ${n / 10} ${ruForm(n / 10, 'десяток', 'десятка', 'десятков')}, значит, ${n} ÷ 10 = ${n / 10}.`)],
};
const SHARES = [[8, 2], [10, 5], [21, 3], [18, 2]];
const GROUPS = [[8, 2], [10, 5], [21, 7], [18, 9]];
const FAMILIES = [[2, 6], [5, 3], [7, 2], [8, 5]];
const CHECKS = [[6, 2], [10, 5], [28, 4], [45, 9]];
const RESTS = [[7, 2], [11, 5], [23, 6], [9, 4]];
const TRIPS = [[9, 4], [11, 5], [13, 6], [26, 8]];
const bySteps = (d, answer) => { const [examples, make] = BY[d]; return hintFor(examples, make, answer); };

const choice = (q, list, exp, hint, o = {}) => ({ type: 'multiple_choice', q, list, exp, hint, rep: 'symbols', steps: 1, helpTemplate: 'division', ...o });

// ---------- sharing and grouping ----------
const EMOJI = { mouse: '🐭', star: '⭐', shell: '🐚', ball: '⚽', coin: '🪙' };
/** Share by hand: the objects are dealt out on trays. */
export function share(object, items, people, q, o = {}) {
  const each = Math.floor(items / people), left = items - each * people;
  assert.ok(EMOJI[object] && items <= 35 && people <= 5);
  const line = (e, l) => W(`${e} each, ${l} left`, `Katram ${e}, atlikums ${l}`, `Каждому по ${e}, остаток ${l}`);
  const list = [line(each, left), line(each + 1, 0), left ? line(each, left + 1) : line(each - 1, 1)];
  const exp = left
    ? W(`Hand out full groups, then see what is left: ${people} × ${each} = ${people * each}, and ${items} − ${people * each} = ${left}. That is ${each} each, ${left} left.`, `Izdali pilnas grupas un paskaties, kas paliek: ${people} × ${each} = ${people * each}, un ${items} − ${people * each} = ${left}. Katram ${each}, atlikums ${left}.`, `Раздай полные группы и посмотри, что осталось: ${people} × ${each} = ${people * each}, а ${items} − ${people * each} = ${left}. Каждому по ${each}, остаток ${left}.`)
    : W(`${people} × ${each} = ${items}, so each gets ${each} and ${left} are left.`, `${people} × ${each} = ${items}, tātad katram ir ${each} un atlikums ir ${left}.`,
      `${people} × ${each} = ${items}, значит, каждому по ${each}, остаток ${left}.`);
  return { type: 'fair_share', q, payload: { items, people, object, emoji: EMOJI[object] }, list, exp: o.exp ?? exp, answer: String(each),
    hint: o.hint ?? (left ? hintFor(RESTS, REST, each) : hintFor(SHARES, SHARE, each)), rep: 'objects', steps: o.steps ?? 1 };
}
/** n shared among `people`: how much for each. `by` teaches the divisor's own trick. */
export function each(q, n, people, o = {}) {
  names(q, n, people);
  const e = whole(n, people);
  return choice(q, numbers(e, e + 1, n - people), W(`${people} × ${e} = ${n}, so ${n} ÷ ${people} = ${e}.`, `${people} × ${e} = ${n}, tātad ${n} ÷ ${people} = ${e}.`, `${people} × ${e} = ${n}, значит, ${n} ÷ ${people} = ${e}.`),
    o.by ? bySteps(people, e) : hintFor(SHARES, SHARE, e), o);
}
/** n packed into groups of `size`: how many groups. */
export function group(q, n, size, o = {}) {
  names(q, n, size);
  const count = whole(n, size);
  return choice(q, numbers(count, count + 1, n - size), W(`${count} × ${size} = ${n}, so ${n} ÷ ${size} = ${count}.`, `${count} × ${size} = ${n}, tātad ${n} ÷ ${size} = ${count}.`, `${count} × ${size} = ${n}, значит, ${n} ÷ ${size} = ${count}.`),
    o.by ? bySteps(size, count) : hintFor(GROUPS, GROUP, count), o);
}
const familyAsk = turns([
  (a, b, n) => W(`What is ${n} ÷ ${a}? Think: ${a} × ? = ${n}.`, `Cik ir ${n} ÷ ${a}? Kas der: ${a} × ? = ${n}?`, `Чему равно ${n} ÷ ${a}? Что подходит: ${a} × ? = ${n}?`),
  (a, b, n) => W(`Anna asks: ${a} × ? = ${n}. So what is ${n} ÷ ${a}?`, `Anna jautā: ${a} × ? = ${n}. Tātad cik ir ${n} ÷ ${a}?`, `Анна спрашивает: ${a} × ? = ${n}. Так чему равно ${n} ÷ ${a}?`),
  (a, b, n) => W(`Max knows a times-table fact. What is ${n} ÷ ${a}?`, `Makss zina vienu reizrēķina faktu. Cik ir ${n} ÷ ${a}?`, `Макс знает один факт из таблицы умножения. Чему равно ${n} ÷ ${a}?`),
  (a, b, n) => W(`The cat’s times-table card has a gap: ${a} × ? = ${n}. What is ${n} ÷ ${a}?`, `Kaķa reizrēķina kartītē ir tukšums: ${a} × ? = ${n}. Cik ir ${n} ÷ ${a}?`, `На карточке кота с таблицей умножения пропуск: ${a} × ? = ${n}. Чему равно ${n} ÷ ${a}?`),
]);
export function family(a, b) {
  const n = a * b;
  return choice(familyAsk(a, b, n),
    numbers(b, a === b ? b + 2 : a, n - a),
    W(`${a} × ${b} = ${n}, so ${n} ÷ ${a} = ${b}.`, `${a} × ${b} = ${n}, tātad ${n} ÷ ${a} = ${b}.`, `${a} × ${b} = ${n}, значит, ${n} ÷ ${a} = ${b}.`),
    hintFor(FAMILIES, FAMILY, b));
}

// ---------- rules, checks and judging ----------
const machineAsk = turns([
  (i, o) => W(`Minka’s machine turns ${i} into ${o}. Which rule is it?`, `Minkas mašīna no ${i} izveido ${o}. Kurš tas likums?`, `Машина Минки превращает ${i} в ${o}. Какое это правило?`),
  (i, o) => W(`The machine takes ${i} and gives ${o}. Which rule is inside?`, `Mašīna paņem ${i} un izdod ${o}. Kāds likums slēpjas iekšā?`, `Машина берёт ${i} и выдаёт ${o}. Какое правило внутри?`),
  (i, o) => W(`Max feeds ${i} into the number machine and ${o} comes out. Which rule did it use?`, `Makss ieliek skaitļu mašīnā ${i}, un iznāk ${o}. Kādu likumu tā izmantoja?`, `Макс кладёт в числовую машину ${i}, и выходит ${o}. Какое правило она применила?`),
  (i, o) => W(`Anna’s number machine changes ${i} into ${o}. Which rule does it follow?`, `Annas skaitļu mašīna pārvērš ${i} par ${o}. Kuram likumam tā seko?`, `Числовая машина Анны превращает ${i} в ${o}. Какому правилу она следует?`),
  (i, o) => W(`Which rule did the cat’s machine use to get ${o} from ${i}?`, `Kādu likumu kaķa mašīna izmantoja, lai no ${i} iegūtu ${o}?`, `Какое правило применила машина кота, чтобы из ${i} получить ${o}?`),
]);
export function machine(input, rule, wrong, o = {}) {
  const run = text => [...text.matchAll(/([+−÷])(\d+)/g)].reduce((v, [, op, n]) => op === '÷' ? v / +n : op === '+' ? v + +n : v - +n, input);
  const output = run(rule);
  assert.ok(Number.isInteger(output) && wrong.every(r => run(r) !== output), `only ${rule} turns ${input} into ${output}`);
  const two = rule.match(/^÷(\d+)\+(\d+)$/);
  const exp = two
    ? W(`Do the division first, then add: ${input} ÷ ${two[1]} = ${input / two[1]}, then ${input / two[1]} + ${two[2]} = ${output}.`, `Vispirms dali, tad pieskaiti: ${input} ÷ ${two[1]} = ${input / two[1]}, tad ${input / two[1]} + ${two[2]} = ${output}.`, `Сначала раздели, потом прибавь: ${input} ÷ ${two[1]} = ${input / two[1]}, потом ${input / two[1]} + ${two[2]} = ${output}.`)
    : (lead => W(`${lead[0]}${input} ${rule[0]} ${rule.slice(1)} = ${output}.`, `${lead[1]}${input} ${rule[0]} ${rule.slice(1)} = ${output}.`, `${lead[2]}${input} ${rule[0]} ${rule.slice(1)} = ${output}.`))(
      { '÷': ['Share the number going in equally: ', 'Sadali ieliekamo skaitli vienādi: ', 'Раздели входное число поровну: '],
        '+': ['Add to the number going in: ', 'Pieskaiti ieliekamajam skaitlim: ', 'Прибавь к входному числу: '],
        '−': ['Take away from the number going in: ', 'Atņem no ieliekamā skaitļa: ', 'Вычти из входного числа: '] }[rule[0]]);
  const q = machineAsk(input, output);
  const hint = two ? pickHint([RULE2(8, 2, 1), RULE2(12, 6, 5), RULE2(30, 5, 1)], rule) : pickHint([[8, 2], [12, 3], [16, 4], [50, 10], [30, 6]].map(e => RULE(...e)), rule);
  return { type: 'function_machine', q, payload: { input, output }, list: [rule, ...wrong].map(same), exp, hint, answer: '', rep: 'symbols', steps: o.steps ?? 1 };
}
/** Minka's division is wrong: pick the right line. */
const fixAsk = turns([
  (n, d) => W(`Minka got ${n} ÷ ${d} wrong. What is the right answer?`, `Minka kļūdījās: ${n} ÷ ${d}. Kāda ir pareizā atbilde?`, `Минка ошиблась в ${n} ÷ ${d}. Какой ответ верный?`),
  (n, d) => W(`Minka divided ${n} by ${d} and slipped. What is the right answer?`, `Minka dalīja ${n} ar ${d} un kļūdījās. Kāda ir pareizā atbilde?`, `Минка делила ${n} на ${d} и ошиблась. Какой ответ верный?`),
  (n, d) => W(`Max checks Minka’s ${n} ÷ ${d} and finds a mistake. What is the right answer?`, `Makss pārbauda Minkas ${n} ÷ ${d} un atrod kļūdu. Kāda ir pareizā atbilde?`, `Макс проверяет ${n} ÷ ${d} у Минки и находит ошибку. Какой ответ верный?`),
  (n, d) => W(`Something is off in Minka’s ${n} ÷ ${d}. What is the right answer?`, `Minkas ${n} ÷ ${d} nav pareizi. Kāda ir pareizā atbilde?`, `В ${n} ÷ ${d} у Минки что-то не так. Какой ответ верный?`),
  (n, d) => W(`Minka rushed ${n} ÷ ${d} before lunch. What is the right answer?`, `Minka steigā izrēķināja ${n} ÷ ${d} pirms pusdienām. Kāda ir pareizā atbilde?`, `Минка торопилась с ${n} ÷ ${d} перед обедом. Какой ответ верный?`),
  (n, d) => W(`The cat crosses out Minka’s answer to ${n} ÷ ${d}. What is the right answer?`, `Kaķis nosvītro Minkas atbildi ${n} ÷ ${d}. Kāda ir pareizā atbilde?`, `Кот зачёркивает ответ Минки к ${n} ÷ ${d}. Какой ответ верный?`),
]);
export function fix(n, d, wrong, o = {}) {
  const r = whole(n, d);
  assert.ok(wrong !== r);
  const others = [...new Set([r + 1, n - d, r - 1, r + 2])].filter(v => v !== r && v !== wrong && v > 0).slice(0, 2);
  return { type: 'fix_mistake', q: fixAsk(n, d),
    payload: { wrongWork: [`${n} ÷ ${d} = ${wrong}`] }, list: [r, ...others].map(v => same(`${n} ÷ ${d} = ${v}`)),
    exp: W(`${r} × ${d} = ${n}, so ${n} ÷ ${d} = ${r}.`, `${r} × ${d} = ${n}, tātad ${n} ÷ ${d} = ${r}.`, `${r} × ${d} = ${n}, значит, ${n} ÷ ${d} = ${r}.`),
    hint: hintFor(CHECKS, CHECK, r), answer: String(r), helpTemplate: 'division', rep: 'symbols', steps: o.steps ?? 1 };
}
const REMAINDER = (n, d, q, left) => W(`${n} ÷ ${d} = ${q}, ${left} left`, `${n} ÷ ${d} = ${q}, atlikums ${left}`, `${n} ÷ ${d} = ${q}, остаток ${left}`);
/** Minka stopped too early or made the remainder too big. */
const fixRestAsk = turns([
  (n, d) => W(`Minka got ${n} ÷ ${d} wrong. Which line is right?`, `Minka kļūdījās: ${n} ÷ ${d}. Kura rinda ir pareiza?`, `Минка ошиблась в ${n} ÷ ${d}. Какая запись верная?`),
  (n, d) => W(`Minka divided ${n} by ${d} and slipped. Which line is right?`, `Minka dalīja ${n} ar ${d} un kļūdījās. Kura rinda ir pareiza?`, `Минка делила ${n} на ${d} и ошиблась. Какая запись верная?`),
  (n, d) => W(`Anna spots a slip in Minka’s ${n} ÷ ${d}. Which line is right?`, `Anna pamana kļūdu Minkas ${n} ÷ ${d}. Kura rinda ir pareiza?`, `Анна замечает ошибку в ${n} ÷ ${d} у Минки. Какая запись верная?`),
  (n, d) => W(`Minka’s notebook has a slip in ${n} ÷ ${d}. Which line is right?`, `Minkas burtnīcā ${n} ÷ ${d} ir kļūda. Kura rinda ir pareiza?`, `В тетради Минки ошибка в ${n} ÷ ${d}. Какая запись верная?`),
]);
export function fixRest(n, d, minka, others, o = {}) {
  const [q, left] = split(n, d);
  const wrongs = others.map(([a, b]) => { assert.ok(!(a === q && b === left)); return REMAINDER(n, d, a, b); });
  const line = REMAINDER(n, d, ...minka);
  return { type: 'fix_mistake', q: fixRestAsk(n, d),
    payload: { wrongWork: [line] }, list: [REMAINDER(n, d, q, left), ...wrongs],
    exp: W(`Hand out full groups, then see what is left: ${d} × ${q} = ${d * q}, and ${n} − ${d * q} = ${left}. The leftover ${left} is smaller than ${d}.`, `Izdali pilnas grupas un paskaties, kas paliek: ${d} × ${q} = ${d * q}, un ${n} − ${d * q} = ${left}. Atlikums ${left} ir mazāks nekā ${d}.`, `Раздай полные группы и посмотри, что осталось: ${d} × ${q} = ${d * q}, а ${n} − ${d * q} = ${left}. Остаток ${left} меньше, чем ${d}.`),
    hint: hintFor(RESTS, REST, q), answer: '', helpTemplate: 'division', rep: 'symbols', steps: o.steps ?? 2 };
}
/** Judge a division line by multiplying back. */
const judgeAsk = turns([
  (n, d) => W(`Max checks ${n} ÷ ${d} by multiplying. Is the line true?`, `Makss pārbauda ${n} ÷ ${d} ar reizināšanu. Vai rinda ir patiesa?`, `Макс проверяет ${n} ÷ ${d} умножением. Эта запись верна?`),
  (n, d) => W(`Is the line for ${n} ÷ ${d} true? Multiply back to find out.`, `Vai rinda par ${n} ÷ ${d} ir patiesa? Reizini atpakaļ un uzzini.`, `Верна ли запись для ${n} ÷ ${d}? Проверь обратным умножением.`),
  (n, d) => W(`Use multiplication to test ${n} ÷ ${d}. Is the line true?`, `Pārbaudi ${n} ÷ ${d} ar reizināšanu. Vai šī rinda ir patiesa?`, `Проверь ${n} ÷ ${d} с помощью умножения. Эта запись верна?`),
]);
export function judge(n, d, claimed, o = {}) {
  const r = whole(n, d), yes = claimed === r;
  const verdict = yes ? W('True.', 'Patiesi.', 'Верно.') : W('False.', 'Nepatiesi.', 'Неверно.');
  const work = W(`${r} × ${d} = ${n}, so ${n} ÷ ${d} = ${r}.`, `${r} × ${d} = ${n}, tātad ${n} ÷ ${d} = ${r}.`, `${r} × ${d} = ${n}, значит, ${n} ÷ ${d} = ${r}.`);
  return { type: 'true_false', q: judgeAsk(n, d),
    payload: { statement: `${n} ÷ ${d} = ${claimed}` }, isTrue: yes, exp: W(`${verdict.en} ${work.en}`, `${verdict.lv} ${work.lv}`, `${verdict.ru} ${work.ru}`),
    hint: hintFor(CHECKS, CHECK, r), answer: String(r), helpTemplate: 'division', rep: 'symbols', steps: o.steps ?? 1 };
}

// ---------- hidden numbers on the scales ----------
const hidden = turns([
  line => W(`${line}. Which number is hidden?`, `${line}. Kurš skaitlis ir paslēpies?`, `${line}. Какое число спряталось?`),
  line => W(`The scales are level: ${line}. Which number does the ? stand for?`, `Svari ir līdzsvarā: ${line}. Kuru skaitli aizstāj zīme ?`, `Весы в равновесии: ${line}. Какое число скрывается за знаком ?`),
  line => W(`${line}. Which number is the cat hiding?`, `${line}. Kuru skaitli kaķis ir paslēpis?`, `${line}. Какое число спрятал кот?`),
  line => W(`Anna writes ${line}. Which number must the ? be?`, `Anna uzraksta ${line}. Kādam skaitlim jābūt jautājuma zīmes vietā?`, `Анна записывает ${line}. Каким числом нужно заменить ?`),
]);
const scales = (leftDisplay, rightValue, list, exp, hint, o) => ({ type: 'balance', q: hidden(`${leftDisplay} = ${rightValue}`), payload: { leftDisplay, rightValue },
  list, exp, hint, rep: 'symbols', steps: o.steps ?? 1 });
/** The scales only weigh whole results, so every other choice divides evenly too. */
function whole3(answer, candidates, divides) {
  const wrong = [...new Set(candidates)].filter(n => n > 0 && n !== answer && divides(n)).slice(0, 2);
  assert.equal(wrong.length, 2, `two more even choices beside ${answer}`);
  return [answer, ...wrong].map(num);
}
/** ? × k = total */
export function missingFactor(k, total, o = {}) {
  const x = whole(total, k);
  const hint = hintFor([[2, 6], [5, 2], [3, 7], [4, 9]], (a, b) => W(`Count up by the known number until you reach the total. In ? × ${a} = ${a * b}, that takes ${b} steps.`,
    `Ar zināmo skaitli skaiti uz priekšu, līdz sasniedz rezultātu. Piemērā ? × ${a} = ${a * b} vajag ${b} soļus.`,
    `Считай вверх по известному числу, пока не дойдёшь до итога. Для ? × ${a} = ${a * b} число шагов равно ${b}.`), x);
  return scales(`? × ${k}`, total, numbers(x, total - k, x + 1),
    W(`${x} × ${k} = ${total}, so the hidden number is ${x}.`, `${x} × ${k} = ${total}, tātad paslēptais skaitlis ir ${x}.`, `${x} × ${k} = ${total}, значит, спряталось число ${x}.`), hint, o);
}
/** ? ÷ d = result */
export function missingStart(d, result, o = {}) {
  const x = d * result;
  const hint = hintFor([[2, 4], [3, 3], [5, 7], [6, 2]], (a, b) => W(`To find the first number, multiply the two you know. In ? ÷ ${a} = ${b}, work out ${b} × ${a} = ${a * b}.`,
    `Lai atrastu pirmo skaitli, sareizini abus zināmos skaitļus. Piemērā ? ÷ ${a} = ${b} aprēķini ${b} × ${a} = ${a * b}.`,
    `Чтобы найти первое число, перемножь два известных числа. Для ? ÷ ${a} = ${b} посчитай ${b} × ${a} = ${a * b}.`), x);
  return scales(`? ÷ ${d}`, result, whole3(x, [d + result, x + d, x - d, x + 2 * d], n => n % d === 0),
    W(`${result} × ${d} = ${x}, so ${x} ÷ ${d} = ${result}.`, `${result} × ${d} = ${x}, tātad ${x} ÷ ${d} = ${result}.`, `${result} × ${d} = ${x}, значит, ${x} ÷ ${d} = ${result}.`), hint, o);
}
/** n ÷ ? = result */
export function missingDivisor(n, result, o = {}) {
  const x = whole(n, result);
  const hint = hintFor([[15, 5], [14, 2], [24, 3], [12, 6]], (a, b) => W(`Ask which number times the answer makes the first one. In ${a} ÷ ? = ${b}, it is ${a / b}: ${a / b} × ${b} = ${a}.`,
    `Jautā, kurš skaitlis, reizināts ar atbildi, dod pirmo. Piemērā ${a} ÷ ? = ${b} tas ir ${a / b}: ${a / b} × ${b} = ${a}.`,
    `Спроси, какое число, умноженное на ответ, даст первое. Для ${a} ÷ ? = ${b} это ${a / b}: ${a / b} × ${b} = ${a}.`), x);
  const near = Array.from({ length: n }, (_, i) => i + 1).sort((a, b) => Math.abs(a - x) - Math.abs(b - x) || b - a);
  return scales(`${n} ÷ ?`, result, whole3(x, [result, ...near], v => n % v === 0),
    W(`${x} × ${result} = ${n}, so ${n} ÷ ${x} = ${result}.`, `${x} × ${result} = ${n}, tātad ${n} ÷ ${x} = ${result}.`, `${x} × ${result} = ${n}, значит, ${n} ÷ ${x} = ${result}.`), hint, o);
}

// ---------- leftovers ----------
export function leftOver(q, n, d, o = {}) {
  names(q, n, d);
  const [quotient, left] = split(n, d);
  return choice(q, numbers(left, quotient, d), W(`Hand out full groups, then see what is left: ${d} × ${quotient} = ${d * quotient}, and ${n} − ${d * quotient} = ${left}. So ${left} stay over.`, `Izdali pilnas grupas un paskaties, kas paliek: ${d} × ${quotient} = ${d * quotient}, un ${n} − ${d * quotient} = ${left}. Tātad atlikums ir ${left}.`, `Раздай полные группы и посмотри, что осталось: ${d} × ${quotient} = ${d * quotient}, а ${n} − ${d * quotient} = ${left}. Значит, остаток ${left}.`), hintFor(RESTS, REST, left), { steps: 2, ...o });
}
/** The whole answer with its remainder. */
export function quotientRest(n, d, o = {}) {
  const [q, left] = split(n, d);
  const line = (a, b) => W(`${a}, ${b} left`, `${a}, atlikums ${b}`, `${a}, остаток ${b}`);
  return choice(W(`What is ${n} ÷ ${d}?`, `Cik ir ${n} ÷ ${d}?`, `Сколько будет ${n} ÷ ${d}?`), [line(q, left), line(q - 1, left + d), line(q + 1, left)],
    W(`Hand out full groups, then see what is left: ${d} × ${q} = ${d * q}, and ${n} − ${d * q} = ${left}.`, `Izdali pilnas grupas un paskaties, kas paliek: ${d} × ${q} = ${d * q}, un ${n} − ${d * q} = ${left}.`, `Раздай полные группы и посмотри, что осталось: ${d} × ${q} = ${d * q}, а ${n} − ${d * q} = ${left}.`),
    hintFor(RESTS, REST, q), { steps: 2, ...o });
}
/** Everyone needs a place: one more than the full groups. */
export function roundUp(q, n, d, o = {}) {
  names(q, n, d);
  const [full, left] = split(n, d), answer = full + 1;
  return choice(q, numbers(answer, full, answer + 1), W(`Hand out full groups, then see what is left: ${d} × ${full} = ${d * full}, and ${n} − ${d * full} = ${left}. The leftover needs one more, so ${answer}.`, `Izdali pilnas grupas un paskaties, kas paliek: ${d} × ${full} = ${d * full}, un ${n} − ${d * full} = ${left}. Atlikumam vajag vēl vienu, tātad ${answer}.`, `Раздай полные группы и посмотри, что осталось: ${d} × ${full} = ${d * full}, а ${n} − ${d * full} = ${left}. Остатку нужно ещё одно место, значит, ${answer}.`), hintFor(TRIPS, UP, answer), { steps: 2, ...o });
}
/** Only complete sets count: ignore what is left. */
export function roundDown(q, n, d, o = {}) {
  names(q, n, d);
  const [full, left] = split(n, d);
  return choice(q, numbers(full, full + 1, left), W(`Hand out full groups, then see what is left: ${d} × ${full} = ${d * full}, and ${n} − ${d * full} = ${left}. The leftover is not a full set, so ${full}.`, `Izdali pilnas grupas un paskaties, kas paliek: ${d} × ${full} = ${d * full}, un ${n} − ${d * full} = ${left}. No atlikuma pilns komplekts nesanāk, tātad ${full}.`, `Раздай полные группы и посмотри, что осталось: ${d} × ${full} = ${d * full}, а ${n} − ${d * full} = ${left}. Из остатка полный набор не выйдет, значит, ${full}.`), hintFor(TRIPS, DOWN, full), { steps: 2, ...o });
}
/** Minka packed the wrong number of boxes or sheets. `list` holds three counts, the right one first. */
export function fixCount(q, minka, list, exp, hint) {
  assert.equal(new Set([minka, ...list].map(c => c.en)).size, 4);
  return { type: 'fix_mistake', q, payload: { wrongWork: [minka] }, list, exp, hint, answer: '', helpTemplate: 'division', rep: 'symbols', steps: 2 };
}
export const tripHint = (kind, answer) => hintFor(TRIPS, kind === 'up' ? UP : DOWN, answer);

// ---------- two steps ----------
const TWO = (a, b, p) => W(`Go in order: first find how many to share, then split them into equal groups. ${a} and ${b} sweets for ${p}: ${a + b}, then ${(a + b) / p} each.`,
  `Risini pēc kārtas: vispirms atrodi, cik jādala, tad sadali vienādās grupās. Konfektes ${a} un ${b}, bērni ${p}: kopā ${a + b}, katram ${(a + b) / p}.`,
  `Решай по порядку: сначала узнай, сколько делить, потом раздели на равные группы. Конфет ${a} и ${b}, детей ${p}: всего ${a + b}, каждому по ${(a + b) / p}.`);
export const twoHint = answer => hintFor([[4, 2, 3], [5, 5, 2], [9, 3, 4], [6, 9, 3]], TWO, answer);
/** A story in two steps: `total` is found first, then shared into `d`. */
export function story(q, first, total, d, mistakes, o = {}) {
  const answer = whole(total, d);
  assert.equal(compute(first), total, `first step: ${first} = ${total}`);
  return choice(q, numbers(answer, ...mistakes), W(`Find the total first, then share equally: ${first} = ${total}, and ${total} ÷ ${d} = ${answer}.`, `Vispirms atrodi kopskaitu, tad sadali vienādi: ${first} = ${total}, un ${total} ÷ ${d} = ${answer}.`, `Сначала найди общее число, потом раздели поровну: ${first} = ${total}, а ${total} ÷ ${d} = ${answer}.`),
    twoHint(answer), { steps: 2, ...o });
}
function compute(expression) {
  const m = expression.match(/^(\d+) ([+−×]) (\d+)$/);
  assert.ok(m, expression);
  return m[2] === '+' ? +m[1] + +m[3] : m[2] === '−' ? +m[1] - +m[3] : +m[1] * +m[3];
}

/** Guests who walk need no seat; the others fill cars, and a part-full car still counts. */
export function rideHome(q, total, walk, seats) {
  names(q, total, walk, seats);
  const riders = total - walk, [full, left] = split(riders, seats), answer = full + 1;
  return choice(q, numbers(answer, full, answer + 1), W(`${total} − ${walk} = ${riders}, and ${full} × ${seats} = ${full * seats}. The ${left} left need a car too, so ${answer}.`,
    `${total} − ${walk} = ${riders}, un ${full} × ${seats} = ${full * seats}. Atlikumam ${left} arī vajag mašīnu, tātad ${answer}.`,
    `${total} − ${walk} = ${riders}, а ${full} × ${seats} = ${full * seats}. Остатку ${left} тоже нужна машина, значит, ${answer}.`), hintFor(TRIPS, UP, answer), { steps: 2 });
}
/** Minka guessed the first number of a division. */
export function fixStart(d, result, minka) {
  const x = d * result;
  assert.ok(minka !== x);
  const line = n => same(`${n} ÷ ${d} = ${result}`);
  return { type: 'fix_mistake', q: W(`Minka put ${minka} into ? ÷ ${d} = ${result}. Which line is right?`, `Minka piemērā ? ÷ ${d} = ${result} ierakstīja ${minka}. Kura rinda ir pareiza?`, `Минка вписала ${minka} в ? ÷ ${d} = ${result}. Какая запись верная?`),
    payload: { wrongWork: [line(minka)] }, list: [line(x), line(x - d), line(d - 2)],
    exp: W(`${result} × ${d} = ${x}, so ${x} ÷ ${d} = ${result}.`, `${result} × ${d} = ${x}, tātad ${x} ÷ ${d} = ${result}.`, `${result} × ${d} = ${x}, значит, ${x} ÷ ${d} = ${result}.`),
    hint: hintFor(CHECKS, CHECK, x), answer: '', helpTemplate: 'division', rep: 'symbols', steps: 1 };
}
/** Brackets first, then share: Minka's line is wrong. */
export function fixTwo(first, d, minka) {
  const total = compute(first), answer = whole(total, d);
  const line = n => same(`(${first}) ÷ ${d} = ${n}`);
  assert.ok(minka !== answer);
  return { type: 'fix_mistake', q: W(`Minka got (${first}) ÷ ${d} wrong. Which line is right?`, `Minka kļūdījās: (${first}) ÷ ${d}. Kura rinda ir pareiza?`, `Минка ошиблась в (${first}) ÷ ${d}. Какая запись верная?`),
    payload: { wrongWork: [line(minka)] }, list: [line(answer), line(answer - 2), line(total)],
    exp: W(`Find the total first, then share equally: ${first} = ${total}, and ${total} ÷ ${d} = ${answer}.`, `Vispirms atrodi kopskaitu, tad sadali vienādi: ${first} = ${total}, un ${total} ÷ ${d} = ${answer}.`, `Сначала найди общее число, потом раздели поровну: ${first} = ${total}, а ${total} ÷ ${d} = ${answer}.`),
    hint: twoHint(answer), answer: String(answer), helpTemplate: 'division', rep: 'symbols', steps: 2 };
}
