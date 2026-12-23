import { lvCount, ruForm } from './count-forms.mjs';
import { W, add, mul, div, grow, squares, triangles, next, gap, machine, mend, slip, ask, run, typed, judged, review } from './patterns-makers.mjs';

/**
 * Hard patterns, ages 10–12: larger steps, doubling and halving, multiplying, two-step machines, rules from pairs,
 * growing jumps, square and triangle numbers, the n-th term, checking a row and a mixed review.
 * Slot order: four practice puzzles, the challenge, three more puzzles, then two path extras.
 */
const id = { 1: 'hard-patterns-multiply', 2: 'hard-patterns-scale', 3: 'hard-patterns-explore-3', 4: 'hard-patterns-explore-4', 5: 'hard-patterns-explore-5',
  6: 'hard-patterns-explore-6', 7: 'hard-patterns-explore-7', 8: 'hard-patterns-explore-8', 9: 'hard-patterns-explore-9', 10: 'hard-patterns-explore-10' };
const q = (en, lv, ru) => W(en, lv, ru);
const same = text => W(text, text, text);
const exp = (en, lv, ru) => W(en, lv, ru);
/** A multiply-and-add machine described in words, with its working computed. */
const worked = (input, rule) => run(input, rule);

/** Output of a two-step machine, asked as a number. */
function through(input, rule, question, wrong) {
  const { value, chain } = worked(input, rule);
  return ask('through', question, [value, ...wrong], W(`Do the steps in order: ${chain}.`, `Izdari soļus pēc kārtas: ${chain}.`, `Выполни шаги по порядку: ${chain}.`), { steps: 2 });
}
/** The same rule applied several times in a row. */
function repeat(input, rule, count, question, wrong) {
  let value = input;
  const chain = Array.from({ length: count }, () => { const r = worked(value, rule); value = r.value; return r.chain; });
  return ask('repeat', question, [value, ...wrong], W(`Feed each result back in: ${chain.join('; ')}.`, `Katru rezultātu liec mašīnā vēlreiz: ${chain.join('; ')}.`, `Каждый результат снова клади в машину: ${chain.join('; ')}.`), { steps: 3 });
}
/** Which number went into a two-step machine: undo the last step first. */
function backwards(output, k, m, question, wrong) {
  const input = (output - m) / k;
  if (!Number.isInteger(input) || run(input, `×${k}+${m}`).value !== output) throw new Error(`undo ${output} ${k} ${m}`);
  return ask('undo', question, [input, ...wrong], exp(`Undo the last step first: ${output} − ${m} = ${output - m}, then ${output - m} ÷ ${k} = ${input}.`,
    `Vispirms atcel pēdējo soli: ${output} − ${m} = ${output - m}, tad ${output - m} ÷ ${k} = ${input}.`,
    `Сначала отмени последний шаг: ${output} − ${m} = ${output - m}, затем ${output - m} ÷ ${k} = ${input}.`), { steps: 3 });
}
/** A rule that must fit every listed pair. The first rule is right; every other one fails on some pair. */
function everyPair(pairs, rules, question) {
  const fits = rule => pairs.every(([a, b]) => run(a, rule).value === b);
  if (!fits(rules[0]) || rules.slice(1).some(fits)) throw new Error(`pairs ${pairs} ${rules}`);
  const lines = pairs.map(([a]) => run(a, rules[0]).chain).join('; ');
  return ask('every', question, rules, exp(`The rule fits every pair: ${lines}.`, `Likums der visiem pāriem: ${lines}.`, `Правило подходит всем парам: ${lines}.`), { steps: 2 });
}
/** The table of a machine is given; ask for a new input. */
function table(rule, inputs, wanted, question, wrong) {
  const { value, chain } = run(wanted, rule);
  return ask('table', question(inputs.map(a => [a, run(a, rule).value]), wanted), [value, ...wrong], exp(`The rule is ${rule}: ${chain}.`, `Likums ir ${rule}: ${chain}.`, `Правило ${rule}: ${chain}.`), { steps: 2 });
}
/** The n-th number of a row with equal steps. */
function nth(first, d, n, question, wrong) {
  const value = first + (n - 1) * d, sign = d < 0 ? '−' : '+', size = Math.abs(d);
  return ask('nth', question, [value, ...wrong], exp(`From the 1st to the ${n}th there are ${n - 1} steps: ${first} ${sign} ${n - 1} × ${size} = ${value}.`,
    `No 1. līdz ${n}. skaitlim ir ${n - 1} soļi: ${first} ${sign} ${n - 1} × ${size} = ${value}.`,
    `От 1-го до ${n}-го числа ${n - 1} шагов: ${first} ${sign} ${n - 1} × ${size} = ${value}.`), { steps: 2 });
}
/** Which place in a row holds this number. */
function place(first, d, n, question, wrong) {
  const value = first + (n - 1) * d;
  return ask('place', question(value), [n, ...wrong], exp(`${value} − ${first} = ${value - first}, and ${value - first} ÷ ${d} = ${n - 1} steps. So it is number ${n}.`,
    `${value} − ${first} = ${value - first}, un ${value - first} ÷ ${d} = ${n - 1} ${lvCount(n - 1, 'solis', 'soļi')}. Tātad tas ir ${n}. skaitlis.`,
    `${value} − ${first} = ${value - first}, а ${value - first} ÷ ${d} = ${n - 1} ${ruForm(n - 1, 'шаг', 'шага', 'шагов')}. Значит, это ${n}-е число.`), { steps: 3 });
}
/** The place-to-number rule of an equal-step row, as a machine: place goes in, term comes out. */
function placeMachine(first, d, n, wrong, question) {
  const offset = first - d, rule = offset < 0 ? `×${d}−${-offset}` : `×${d}+${offset}`;
  return { ...machine(n, [rule, ...wrong], question), kind: 'placeRule', steps: 2 };
}
const rowOf = (first, d) => Array.from({ length: 4 }, (_, i) => first + d * i).join(', ');
const doubling = (start, days, question, wrong) => {
  const row = Array.from({ length: days + 1 }, (_, i) => start * 2 ** i);
  return ask('double', question, [row[days], ...wrong], W(`Double once for each day: ${row.join(', ')}.`, `Katru dienu divkāršo: ${row.join(', ')}.`, `Удваивай каждый день: ${row.join(', ')}.`), { steps: 3 });
};
function firstPast(start, limit, question) {
  const row = [start];
  while (row.at(-1) <= limit) row.push(row.at(-1) * 2);
  const day = row.length;
  return ask('past', question, [day, day - 1, day + 1], exp(`Day by day: ${row.join(', ')}. Day ${day} is the first past ${limit}.`,
    `Dienu pēc dienas: ${row.join(', ')}. ${day}. diena ir pirmā, kad vairāk par ${limit}.`,
    `День за днём: ${row.join(', ')}. ${day}-й день — первый, когда больше ${limit}.`), { steps: 3 });
}
function squareSide(n, question, wrong) {
  return ask('square', question, [n * n, ...wrong], W(`A square has the same number of rows as tiles in a row: ${n} × ${n} = ${n * n}.`, `Kvadrātā rindu ir tikpat, cik flīžu rindā: ${n} × ${n} = ${n * n}.`, `В квадрате рядов столько же, сколько плиток в ряду: ${n} × ${n} = ${n * n}.`), { steps: 2 });
}
function rowsSum(n, question, wrong) {
  const list = Array.from({ length: n }, (_, i) => i + 1), total = n * (n + 1) / 2;
  return ask('triangle', question, [total, ...wrong], W(`Add the rows from the top: ${list.join(' + ')} = ${total}.`, `Saskaiti rindas no augšas: ${list.join(' + ')} = ${total}.`, `Сложи ряды сверху вниз: ${list.join(' + ')} = ${total}.`), { steps: 2 });
}
/** A jar that starts with `first` in week 1 and gains `d` every week after that. */
function weekly(first, d, n, question, wrong) {
  const value = first + (n - 1) * d;
  return ask('nth', question, [value, ...wrong], exp(`After week 1 there are ${n - 1} more weeks: ${first} + ${n - 1} × ${d} = ${value}.`,
    `Pēc 1. nedēļas ir vēl ${n - 1} nedēļas: ${first} + ${n - 1} × ${d} = ${value}.`,
    `После 1-й недели проходит ещё ${n - 1} недель: ${first} + ${n - 1} × ${d} = ${value}.`), { steps: 3 });
}
function expression(list, rules) {
  const d = list[1] - list[0], offset = list[0] - d;
  const right = rules[0], at = n => d * n + offset;
  if (list.some((v, i) => v !== at(i + 1))) throw new Error(`expression ${list}`);
  const row = list.join(', ');
  return ask('expression', q(`Which expression gives number n of ${row}?`, `Kura izteiksme dod ${row} n-to skaitli?`, `Какое выражение даёт число под номером n в ряду ${row}?`), rules,
    exp(`The step is ${d}, so start with ${d}n. For n = 1 we need ${list[0]}: ${right} fits.`, `Solis ir ${d}, tāpēc sāc ar ${d}n. Ja n = 1, vajag ${list[0]}: der ${right}.`, `Шаг ${d}, значит, начинай с ${d}n. При n = 1 нужно ${list[0]}: подходит ${right}.`), { steps: 3 });
}
function rowChoice(rule, right, wrong, question) {
  const follows = text => text.split(', ').map(Number).every((v, i, row) => !i || run(row[i - 1], rule).value === v);
  if (!follows(right) || wrong.some(follows)) throw new Error(`row ${rule} ${right} ${wrong}`);
  const values = right.split(', ').map(Number), lines = values.slice(0, -1).map(v => run(v, rule).chain).join('; ');
  return ask('row', question, [right, ...wrong], W(`Apply the rule to each number: ${lines}.`, `Piemēro likumu katram skaitlim: ${lines}.`, `Примени правило к каждому числу: ${lines}.`), { steps: 2 });
}
const missing = q('Which number is missing?', 'Kurš skaitlis trūkst?', 'Какого числа не хватает?');

// ---------- daily reviews ----------
const dailyGap = pick => i => {
  const [rule, start, at] = pick(i);
  return gap(missing, rule, start, { at: at ?? 1 + i % 3 });
};
const dailyThrough = i => {
  const input = 3 + i, [k, m] = [[2, 1], [3, 2], [4, 3], [5, 1]][i % 4];
  return through(input, `×${k}+${m}`, q(`A machine multiplies ${input} by ${k} and adds ${m}. What comes out?`, `Mašīna ${input} reizina ar ${k} un pieskaita ${m}. Kas iznāk?`, `Машина умножает ${input} на ${k} и прибавляет ${m}. Что выйдет?`), [(input + m) * k, input * k]);
};
const dailyTable = i => {
  const [k, m] = [[2, 3], [3, 1], [4, 2], [5, 4]][i % 4], wanted = 6 + i;
  return table(`×${k}+${m}`, [1, 2, 3], wanted, (pairs, n) => {
    const row = pairs.map(([a, b]) => `${a} → ${b}`).join(', ');
    return q(`A machine: ${row}. What does ${n} become?`, `Mašīna: ${row}. Par ko kļūst ${n}?`, `Машина: ${row}. Во что превратится ${n}?`);
  }, [wanted * k, wanted * (k + 1) + m]);
};
const dailySquare = i => {
  const n = 5 + i;
  return i % 2
    ? ask('daily', q(`What is the ${n}th square number?`, `Kāds ir ${n}. kvadrātskaitlis?`, `Чему равно ${n}-е квадратное число?`), [n * n, n * 2, n * n + n], same(`${n} × ${n} = ${n * n}.`))
    : rowsSum(n, q(`Add all whole numbers from 1 to ${n}. What is the total?`, `Saskaiti visus skaitļus no 1 līdz ${n}. Cik iznāk?`, `Сложи все числа от 1 до ${n}. Сколько получится?`), [n * n, n * (n + 1) / 2 + n]);
};
const dailyNth = i => {
  const first = 2 + i % 5, d = 3 + i % 4, n = 10 + i;
  return nth(first, d, n, q(`A pattern starts ${rowOf(first, d)}. What is number ${n}?`, `Virkne sākas ${rowOf(first, d)}. Kāds ir ${n}. skaitlis?`, `Ряд начинается ${rowOf(first, d)}. Какое число стоит ${n}-м?`), [first + n * d, n * d]);
};
const dailySlip = i => {
  const rule = [add(7), add(11), add(-6), grow(2, 1)][i % 4], start = rule.kind === 'add' && rule.d < 0 ? 90 - i : 4 + i;
  const at = 2 + i % 2, bad = rule.term(start, at) + (i % 2 ? 1 : -1);
  return slip(q('One number is wrong:', 'Viens skaitlis ir nepareizs:', 'Одно число неверно:'), rule, start, at, bad, q('Which one?', 'Kurš?', 'Какое?'));
};

// ---------- lessons ----------
export const HARD_PATTERNS = {
  [id[1]]: {
    title: q('Big steps up and down', 'Lieli soļi augšup un lejup', 'Большие шаги вверх и вниз'),
    description: q('Find the same step between neighbours, even when it is large.', 'Atrodi vienādo soli starp kaimiņiem, arī ja tas ir liels.', 'Найди одинаковый шаг между соседями, даже если он большой.'),
    challenge: { title: q('Smudged savings book', 'Notraipītā krājgrāmatiņa', 'Смазанные записи'), description: q('Two entries are smudged. Restore them before time runs out.', 'Divi ieraksti ir notraipīti. Atjauno tos, pirms beidzas laiks.', 'Две записи смазаны. Восстанови их, пока не вышло время.') },
    hints: {
      next: q('Subtract one number from the next. For 200, 230, 260 the step is 30.', 'Atņem vienu skaitli no nākamā. Virknē 200, 230, 260 solis ir 30.', 'Вычти одно число из следующего. В ряду 200, 230, 260 шаг 30.'),
      gap: q('Work out the step from two known neighbours, then use it on the hole.', 'Atrodi soli pēc diviem zināmiem kaimiņiem un pielieto to tukšajai vietai.', 'Найди шаг по двум известным соседям и примени его к пропуску.'),
      mend: q('Two neighbours are still there. If they differ by 40, so does every pair.', 'Divi kaimiņi ir palikuši. Ja tie atšķiras par 40, tā ir visiem pāriem.', 'Два соседа уцелели. Если разница 40, то она такая у всех пар.'),
      machine: q('Subtract the input from the output to see what was added.', 'Atņem ievadi no rezultāta, lai redzētu, cik pieskaitīts.', 'Вычти вход из выхода, чтобы узнать, сколько прибавили.'),
      rule: q('Check two jumps, not one. The rule must work for both.', 'Pārbaudi divus lēcienus, nevis vienu. Likumam jāder abiem.', 'Проверь два шага, а не один. Правило должно подойти обоим.'),
    },
    puzzles: () => [
      next(add(15), 20, q('Anna saves coins every week. What comes next?', 'Anna katru nedēļu krāj monētas. Kas būs tālāk?', 'Анна копит монеты каждую неделю. Что дальше?'), { wrong: [75, 85] }),
      gap(q('Anna’s savings jar:', 'Annas krājkasīte:', 'Копилка Анны:'), add(25), 75, { ask: q('Which amount is missing?', 'Kāda summa trūkst?', 'Какой суммы не хватает?') }),
      judged(next(add(-12), 96, q('Max uses up his stickers. Which number is next?', 'Makss tērē uzlīmes. Kurš skaitlis nāk nākamais?', 'Макс расходует наклейки. Какое число следующее?'))),
      typed(next(add(37), 18, q('The cat climbs a long staircase. What is the next number?', 'Kaķis kāpj garās kāpnēs. Kāds ir nākamais skaitlis?', 'Кот поднимается по длинной лестнице. Какое число будет следующим?'))),
      mend(add(-45), 400, [1, 2], [365, 305], q('Two entries are smudged in Max’s savings book. Which numbers were there?', 'Maksa krājgrāmatiņā ir divi notraipīti ieraksti. Kuri skaitļi tur bija?', 'В тетради накоплений Макса смазаны две записи. Какие числа там были?')),
      gap(q('Pages left in Anna’s book:', 'Annas grāmatā atlikušās lappuses:', 'Страницы в книге Анны:'), add(-35), 310, { at: 2, ask: missing }),
      machine(148, ['+28', '+22', '+32'], q('The machine changed 148 into 176. Which rule?', 'Mašīna pārvērta 148 par 176. Kāds likums?', 'Машина превратила 148 в 176. Какое правило?')),
      ask('rule', q('Which rule fits 64, 83, 102, 121?', 'Kāds likums der virknei 64, 83, 102, 121?', 'Какое правило подходит ряду 64, 83, 102, 121?'), ['+19', '+18', '+21'],
        exp('83 − 64 = 19, 102 − 83 = 19 and 121 − 102 = 19.', '83 − 64 = 19, 102 − 83 = 19 un 121 − 102 = 19.', '83 − 64 = 19, 102 − 83 = 19 и 121 − 102 = 19.'), { steps: 2 }),
      gap(q('Max counts the steps of the beanstalk:', 'Makss skaita pupas kāta soļus:', 'Макс считает ступени бобового стебля:'), add(55), 45, { at: 3, ask: missing }),
      next(add(-130), 900, q('Max watches a water tank empty each hour. Find the next number.', 'Makss vēro, kā ūdens tvertne katru stundu tukšojas. Atrodi nākamo skaitli.', 'Макс смотрит, как бак пустеет каждый час. Найди следующее число.')),
    ],
    daily: dailyGap(i => [add([14, 23, -17, 45, -26, 31, -38, 52, 19, -43, 27, 66][i]), [30, 12, 200, 5, 260, 44, 390, 8, 71, 410, 13, 24][i]]),
  },
  [id[2]]: {
    title: q('Doubling and halving', 'Divkāršo un dali uz pusēm', 'Удваиваем и делим пополам'),
    description: q('Some rows grow by doubling or shrink by halving.', 'Dažas virknes aug divkāršojoties vai sarūk, dalot uz pusēm.', 'Некоторые ряды растут удвоением или уменьшаются вдвое.'),
    challenge: { title: q('Folded paper', 'Salocītais papīrs', 'Сложенная бумага'), description: q('The cat folds the page in half. Restore the lost numbers in time.', 'Kaķis pārloka lapu uz pusēm. Atjauno skaitļus laikā.', 'Кот складывает лист пополам. Восстанови числа вовремя.') },
    hints: {
      next: q('Compare neighbours by dividing. In 6, 12, 24 each is twice the one before.', 'Salīdzini kaimiņus, dalot. Virknē 6, 12, 24 katrs ir divreiz lielāks.', 'Сравнивай соседей делением. В ряду 6, 12, 24 каждое вдвое больше.'),
      gap: q('Check if each number is double or half of its neighbour.', 'Pārbaudi, vai katrs skaitlis ir divreiz lielāks vai uz pusi mazāks.', 'Проверь: каждое число вдвое больше или вдвое меньше соседа.'),
      mend: q('Going down by halving: 56, 28, 14. Going back up, you double.', 'Dalot uz pusēm: 56, 28, 14. Lai ietu atpakaļ uz augšu, jādivkāršo.', 'Делим пополам: 56, 28, 14. Чтобы вернуться вверх, нужно удваивать.'),
      double: q('Write the numbers day by day, doubling each time. Count the days.', 'Pieraksti skaitļus dienu pa dienai, katru reizi divkāršojot. Skaiti dienas.', 'Записывай числа день за днём, каждый раз удваивая. Считай дни.'),
    },
    puzzles: () => [
      next(mul(2), 3, q('Anna counts the lilies on the pond each week. Which number continues the row?', 'Anna katru nedēļu skaita ūdensrozes dīķī. Kurš skaitlis turpina rindu?', 'Анна каждую неделю считает кувшинки в пруду. Какое число продолжает ряд?')),
      next(div(2), 160, q('The cat halves its yarn ball. What comes next?', 'Kaķis dala dzijas kamolu uz pusēm. Kas būs tālāk?', 'Кот делит клубок пополам. Что дальше?')),
      gap(q('Anna hears how a rumour spreads at school:', 'Anna dzird, kā skolā izplatās baumas:', 'Анна слышит, как по школе идёт слух:'), mul(2), 5, { ask: q('How many pupils heard it in the missing round?', 'Cik skolēnu to dzirdēja trūkstošajā kārtā?', 'Сколько учеников узнали о нём в пропущенном круге?') }),
      typed(next(mul(2), 7, q('Max’s game points double. Which number is next?', 'Maksa spēles punkti divkāršojas. Kurš skaitlis nāk nākamais?', 'Очки Макса в игре удваиваются. Какое число следующее?'))),
      mend(div(2), 192, [1, 2], [100, 36], q('The cat’s paper row lost two numbers. It starts at 192. Which two numbers are missing?', 'Kaķa papīra virknei trūkst divu skaitļu. Tā sākas ar 192. Kuri divi skaitļi trūkst?', 'В бумажном ряду кота пропали два числа. Он начинается со 192. Какие два числа пропущены?')),
      gap(q('Anna folds a long ribbon:', 'Anna loka garu lenti:', 'Анна складывает длинную ленту:'), div(2), 128, { at: 2, ask: missing }),
      review(id[1], next(add(-30), 250, q('Max spends coins each day. What is the next number?', 'Makss katru dienu tērē monētas. Kāds ir nākamais skaitlis?', 'Макс тратит монеты каждый день. Какое число будет следующим?'))),
      doubling(4, 3, q('4 lilies on Monday double daily. How many on Thursday?', 'Pirmdien ir 4 ūdensrozes, katru dienu divreiz vairāk. Cik ceturtdien?', 'В понедельник 4 кувшинки, их число удваивается каждый день. Сколько в четверг?'), [16, 24]),
      review(id[1], gap(q('Anna’s shelf of coins:', 'Annas monētu plaukts:', 'Полка с монетами Анны:'), add(45), 60, { at: 2, ask: missing })),
      review(id[1], mend(add(24), 30, [1, 2], [44, 90], q('Max’s ladder lost two numbers. It starts at 30. Put them back.', 'Maksa kāpnēm trūkst divu skaitļu. Tās sākas ar 30. Ieliec tos atpakaļ.', 'На лестнице Макса нет двух чисел. Она начинается с 30. Верни их на место.'))),
    ],
    daily: dailyGap(i => i % 2 ? [div(2), 16 * (2 + i)] : [mul(2), 2 + i]),
  },
  [id[3]]: {
    title: q('Multiply each time', 'Reizini katru reizi', 'Умножай каждый раз'),
    description: q('Each number is several times the one before: 3, 5 or 10 times.', 'Katrs skaitlis ir vairākas reizes lielāks par iepriekšējo: 3, 5 vai 10.', 'Каждое число в несколько раз больше предыдущего: в 3, 5 или 10.'),
    challenge: { title: q('Magic beans', 'Brīnumpupas', 'Волшебные бобы'), description: q('The beanstalk row lost two numbers. Find them in time.', 'Pupas rinda zaudēja divus skaitļus. Atrodi tos laikā.', 'В ряду бобов пропали два числа. Найди их вовремя.') },
    hints: {
      next: q('Divide a number by the one before. In 2, 8, 32 the answer is always 4.', 'Dali skaitli ar iepriekšējo. Virknē 2, 8, 32 vienmēr sanāk 4.', 'Раздели число на предыдущее. В ряду 2, 8, 32 всегда выходит 4.'),
      gap: q('Find the factor from two neighbours, then multiply into the gap.', 'Atrodi reizinātāju no diviem kaimiņiem un reizini līdz tukšumam.', 'Найди множитель по двум соседям и умножь до пропуска.'),
      mend: q('Multiply forwards, or divide to step back. Both show the same factor.', 'Reizini uz priekšu vai dali atpakaļ. Abi rāda vienu reizinātāju.', 'Умножай вперёд или дели назад. Множитель тот же.'),
      past: q('Multiply step by step and count each term you write.', 'Reizini soli pa solim un skaiti katru pierakstīto skaitli.', 'Умножай шаг за шагом и считай каждое записанное число.'),
      nthmul: q('Write the terms in order and stop at the place asked for.', 'Raksti skaitļus pēc kārtas un apstājies prasītajā vietā.', 'Выписывай числа по порядку и остановись на нужном месте.'),
    },
    puzzles: () => [
      next(mul(3), 2, q('Max plants magic beans that multiply overnight. Find the next number.', 'Makss iesēj brīnumpupas, kas pa nakti vairojas. Atrodi nākamo skaitli.', 'Макс сажает волшебные бобы, которые размножаются за ночь. Найди следующее число.')),
      gap(q('Anna’s drum beat grows each round:', 'Annas bungu sitienu skaits katrā kārtā aug:', 'Число ударов в барабан у Анны растёт с каждым кругом:'), mul(5), 2, { ask: q('Which count is missing?', 'Kāds skaits trūkst?', 'Какого числа не хватает?') }),
      gap(q('Anna’s telescope zooms:', 'Annas teleskopa palielinājumi:', 'Увеличения телескопа Анны:'), mul(10), 8, { count: 4, ask: missing }),
      next(mul(3), 5, q('The cat’s fan club grows. Which number continues the row?', 'Kaķa fanu klubs aug. Kurš skaitlis turpina rindu?', 'Фан-клуб кота растёт. Какое число продолжает ряд?')),
      mend(mul(3), 1, [2, 3], [6, 36], q('The beanstalk grew from 1 cm to 81 cm. Fill in the two missing heights.', 'Pupa izauga no 1 cm līdz 81 cm. Ieliec virknē abus trūkstošos augstumus.', 'Фасоль выросла с 1 до 81 см. Вставь в ряд два пропущенных значения высоты.')),
      gap(q('Max’s snow pile shrinks in the sun:', 'Maksa sniega kaudze saulē kūst:', 'Сугроб Макса тает на солнце:'), div(3), 486, { ask: missing }),
      review(id[2], next(div(2), 224, q('Max halves his clay. What comes next?', 'Makss dala mālu uz pusēm. Kas būs tālāk?', 'Макс делит глину пополам. Что дальше?'))),
      ask('nthmul', q('Anna starts at 3 and multiplies by 4 each time. What is the 4th number?', 'Anna sāk ar 3 un katru reizi reizina ar 4. Kāds ir 4. skaitlis?', 'Анна начинает с 3 и каждый раз умножает на 4. Какое число будет 4-м?'), [192, 48, 768],
        W('Multiply by 4 for each new number: 3, 12, 48, 192.', 'Katram nākamajam skaitlim reizini ar 4: 3, 12, 48, 192.', 'Каждое следующее число умножай на 4: 3, 12, 48, 192.'), { steps: 3 }),
      review(id[2], gap(q('Max counts the snowballs in his row:', 'Makss skaita sniega pikas savā rindā:', 'Макс считает снежки в своём ряду:'), mul(2), 9, { at: 3, ask: missing })),
      review(id[2], next(div(2), 176, q('Anna eats half of the jam in the jar every day. Which number is next?', 'Anna katru dienu apēd pusi no burkas ievārījuma. Kurš skaitlis nāk nākamais?', 'Анна каждый день съедает половину варенья в банке. Какое число следующее?'))),
    ],
    daily: dailyGap(i => i % 3 === 0 ? [mul(3), 1 + i / 3] : i % 3 === 1 ? [mul(5), 1 + i % 4] : [mul(10), 2 + i]),
  },
  [id[4]]: {
    title: q('Two-step machines', 'Divu soļu mašīnas', 'Машины в два шага'),
    description: q('These machines first multiply and then add or take away.', 'Šīs mašīnas vispirms reizina un tad pieskaita vai atņem.', 'Эти машины сначала умножают, а потом прибавляют или отнимают.'),
    challenge: { title: q('Three rides', 'Trīs braucieni', 'Три круга'), description: q('Send a number round the machine three times before time runs out.', 'Laid skaitli caur mašīnu trīs reizes, pirms beidzas laiks.', 'Прогони число через машину три раза, пока не вышло время.') },
    hints: {
      machine: q('Test each rule step by step. A rule must give the exact output.', 'Pārbaudi katru likumu soli pa solim. Tam jādod tieši tas rezultāts, kas iznāca.', 'Проверь каждое правило по шагам. Оно должно дать именно тот результат, что вышел.'),
      through: q('Do the steps in order: multiply first, then add. Take 5 through ×2+3: 10, then 13.', 'Dari soļus pēc kārtas: vispirms reizini, tad pieskaiti. 5 caur ×2+3: 10, tad 13.', 'Делай шаги по порядку: сначала умножь, потом прибавь. 5 через ×2+3: 10, потом 13.'),
      repeat: q('Put each result straight back in as the next input.', 'Katru rezultātu uzreiz ieliec kā nākamo ievadi.', 'Каждый результат сразу вставляй как следующий вход.'),
      undo: q('Go back the other way: undo the last step first, then the first.', 'Ej atpakaļ: vispirms atcel pēdējo soli, tad pirmo.', 'Иди назад: сначала отмени последний шаг, потом первый.'),
    },
    puzzles: () => [
      machine(5, ['×2+1', '+5', '×3−2'], q('The cat’s machine turned 5 into 11. Which rule?', 'Kaķa mašīna 5 pārvērta par 11. Kāds likums?', 'Машина кота превратила 5 в 11. Какое правило?')),
      through(8, '×2+3', q('Max’s machine doubles a number and adds 3. What comes out for 8?', 'Maksa mašīna skaitli divkāršo un pieskaita 3. Kas iznāk no 8?', 'Машина Макса удваивает число и прибавляет 3. Что выйдет из 8?'), [22, 16]),
      machine(7, ['×3−1', '×2+5', '+12'], q('Anna’s machine turned 7 into 20. Which rule?', 'Annas mašīna 7 pārvērta par 20. Kāds likums?', 'Машина Анны превратила 7 в 20. Какое правило?')),
      judged(machine(6, ['×5−4', '×4+3', '+18'], q('Max’s machine turned 6 into 26. Which rule?', 'Maksa mašīna 6 pārvērta par 26. Kāds likums?', 'Машина Макса превратила 6 в 26. Какое правило?'))),
      repeat(13, '×2+1', 3, q('Anna’s machine doubles and adds 1. Send 13 through three times.', 'Annas mašīna divkāršo un pieskaita 1. Laid 13 trīs reizes cauri mašīnai.', 'Машина Анны удваивает и прибавляет 1. Прогони 13 через неё три раза.'), [55, 223]),
      through(9, '×4−3', q('The cat’s machine multiplies by 4, then takes 3. What comes out for 9?', 'Kaķa mašīna reizina ar 4, tad atņem 3. Kas iznāk no 9?', 'Машина кота умножает на 4, затем отнимает 3. Что выйдет из 9?'), [36, 39]),
      review(id[3], next(mul(3), 4, q('Beans multiply again. What is the next number?', 'Pupas atkal vairojas. Kāds ir nākamais skaitlis?', 'Бобы снова размножаются. Какое число будет следующим?'))),
      backwards(23, 3, 2, q('Max’s machine multiplies by 3, then adds 2. It gives 23. What went in?', 'Maksa mašīna skaitli reizina ar 3 un pieskaita 2. Iznāk 23. Kas ielikts?', 'Машина Макса умножает на 3, потом прибавляет 2. Выходит 23. Что положили?'), [9, 75]),
      review(id[3], gap(q('Bacteria in Anna’s dish at science club:', 'Baktērijas Annas traukā dabaszinību pulciņā:', 'Бактерии в чашке Анны на кружке естествознания:'), mul(5), 4, { at: 2, count: 4, ask: missing })),
      review(id[3], mend(mul(3), 2, [2, 3], [24, 36], q('Two numbers faded in Anna’s notebook. Mend the row that ends at 162.', 'Annas burtnīcā izdzisuši divi skaitļi. Salabo virkni, kas beidzas ar 162.', 'В тетради Анны стёрлись два числа. Почини ряд, который заканчивается на 162.'))),
    ],
    daily: dailyThrough,
  },
  [id[5]]: {
    title: q('Rules from pairs', 'Likumi no pāriem', 'Правило по парам'),
    description: q('Compare several inputs and outputs to find the one rule that fits all.', 'Salīdzini vairākas ievades un rezultātus, lai atrastu likumu, kas der visām.', 'Сравни несколько входов и выходов и найди правило для всех.'),
    challenge: { title: q('Mystery table', 'Noslēpumu tabula', 'Таинственная таблица'), description: q('Use Max’s table to find a new output before time runs out.', 'Pēc Maksa tabulas atrodi jaunu rezultātu, pirms beidzas laiks.', 'По таблице Макса найди новый выход, пока не вышло время.') },
    hints: {
      pairs: q('Test the rule on both pairs. One match is not enough.', 'Pārbaudi likumu abos pāros. Ar vienu sakritību nepietiek.', 'Проверь правило на обеих парах. Одного совпадения мало.'),
      machine: q('Compare how the outputs grow when the input grows by 1.', 'Salīdzini, kā aug rezultāti, kad ievade aug par 1.', 'Посмотри, как растут выходы, когда вход растёт на 1.'),
      table: q('If the output grows by 6 for each step of 1, the rule starts with ×6.', 'Ja ievade aug par 1, bet rezultāts par 6, likums sākas ar ×6.', 'Если вход растёт на 1, а выход на 6, правило начинается с ×6.'),
      every: q('Cross out each rule that fails on even one pair.', 'Izsvītro katru likumu, kas neder kaut vienam pārim.', 'Вычёркивай правило, если оно не подходит хоть одной паре.'),
    },
    puzzles: () => [
      machine(5, ['×3', '+4', '×4−2'], q('Anna’s machine turned 2 into 6. Then 5 went in and 15 came out. Which rule fits both?', 'Annas mašīna 2 pārvērta par 6. Tad iegāja 5 un iznāca 15. Kāds likums der abiem?', 'Машина Анны превратила 2 в 6. Потом вошло 5, а вышло 15. Какое правило подходит обоим?'), { pairs: [[2, 6]] }),
      machine(6, ['×2+3', '×5', '+4'], q('The cat’s machine changed 1 into 5. When 6 went in, 15 came out. Which rule fits?', 'Kaķa mašīna 1 pārvērta par 5. Kad iegāja 6, iznāca 15. Kāds likums der?', 'Машина кота превратила 1 в 5. Когда вошло 6, вышло 15. Какое правило подходит?'), { pairs: [[1, 5]] }),
      table('×3+1', [2, 3, 5], 8, (pairs, n) => q(`A machine turns 2 into 7, 3 into 10 and 5 into 16. What does ${n} become?`, `Mašīna 2 pārvērš par 7, 3 par 10 un 5 par 16. Par ko kļūst ${n}?`, `Машина превращает 2 в 7, 3 в 10 и 5 в 16. Во что превратится ${n}?`), [24, 19]),
      judged(machine(10, ['×3−1', '+5', '×2+2'], q('Max feeds his machine 3 and gets 8. Then 10 gives 29. Which rule fits both?', 'Makss ievada mašīnā 3 un iegūst 8. Tad no 10 iznāk 29. Kāds likums der abiem?', 'Макс вводит в машину 3 и получает 8. Потом из 10 выходит 29. Какое правило подходит обоим?'), { pairs: [[3, 8]] })),
      table('×4+5', [1, 2, 3], 6, (pairs, n) => q(`Max’s table: 1 gives 9, 2 gives 13, 3 gives 17. What does ${n} give?`, `Maksa tabula: no 1 iznāk 9, no 2 iznāk 13, no 3 iznāk 17. Kas iznāk no ${n}?`, `Таблица Макса: из 1 выходит 9, из 2 выходит 13, из 3 выходит 17. Что выйдет из ${n}?`), [25, 24]),
      machine(30, ['÷2+1', '−4', '×2−14'], q('The wizard’s machine turned 10 into 6 and 30 into 16. Which rule fits?', 'Burvja mašīna 10 pārvērta par 6 un 30 par 16. Kāds likums der?', 'Машина волшебника превратила 10 в 6, а 30 в 16. Какое правило подходит?'), { pairs: [[10, 6]] }),
      review(id[4], machine(9, ['×4+1', '×3+4', '+25'], q('Which two-step rule changed this number?', 'Kurš divu soļu likums mainīja skaitli?', 'Какое правило из двух шагов изменило это число?'))),
      everyPair([[2, 8], [5, 17], [7, 23]], ['×3+2', '×4', '+6'], q('Which rule fits every pair: 2 → 8, 5 → 17, 7 → 23?', 'Kāds likums der visiem pāriem: 2 → 8, 5 → 17, 7 → 23?', 'Какое правило подходит всем парам: 2 → 8, 5 → 17, 7 → 23?')),
      review(id[4], through(7, '×5−2', q('Anna’s machine multiplies by 5 and takes 2. What comes out for 7?', 'Annas mašīna reizina ar 5 un atņem 2. Kas iznāk no 7?', 'Машина Анны умножает на 5 и отнимает 2. Что выйдет из 7?'), [25, 37])),
      review(id[4], backwards(29, 4, 5, q('The cat’s machine multiplies by 4 and adds 5. It gives 29. What went in?', 'Kaķa mašīna reizina ar 4 un pieskaita 5. Iznāk 29. Kas ielikts?', 'Машина кота умножает на 4 и прибавляет 5. Выходит 29. Что положили?'), [7, 24])),
    ],
    daily: dailyTable,
  },
  [id[6]]: {
    title: q('Growing jumps', 'Augoši lēcieni', 'Растущие шаги'),
    description: q('The step itself changes. Write the jumps and find their pattern.', 'Pats solis mainās. Pieraksti lēcienus un atrodi to likumu.', 'Сам шаг меняется. Запиши шаги и найди их правило.'),
    challenge: { title: q('Plant diary', 'Auga dienasgrāmata', 'Дневник растения'), description: q('Two heights are missing from the diary. Find them in time.', 'Dienasgrāmatā trūkst divu augstumu. Atrodi tos laikā.', 'В дневнике нет двух высот. Найди их вовремя.') },
    hints: {
      next: q('Write the jumps under the row. In 40, 41, 43, 46 they are 1, 2, 3.', 'Zem virknes uzraksti lēcienus. Virknē 40, 41, 43, 46 tie ir 1, 2, 3.', 'Подпиши под рядом шаги. В ряду 40, 41, 43, 46 это 1, 2, 3.'),
      gap: q('Find the pattern of the jumps first, then the missing jump.', 'Vispirms atrodi lēcienu likumu, tad trūkstošo lēcienu.', 'Сначала найди правило шагов, потом пропущенный шаг.'),
      mend: q('The jumps change by the same amount. Work forward one jump at a time.', 'Lēcieni mainās par vienu un to pašu skaitli. Ej uz priekšu pa vienam.', 'Шаги меняются на одно и то же. Двигайся по одному шагу.'),
      grown: q('Add the first jump, then a bigger one, then bigger again.', 'Pieskaiti pirmo lēcienu, tad lielāku, tad vēl lielāku.', 'Прибавь первый шаг, потом больше, потом ещё больше.'),
    },
    puzzles: () => [
      next(grow(1, 1), 1, q('The cat’s jumps get longer. Find the next number.', 'Kaķa lēcieni kļūst garāki. Atrodi nākamo skaitli.', 'Прыжки кота всё длиннее. Найди следующее число.')),
      next(grow(2, 2), 3, q('Anna’s tower grows faster. Which number continues the row?', 'Annas tornis aug arvien ātrāk. Kurš skaitlis turpina rindu?', 'Башня Анны растёт всё быстрее. Какое число продолжает ряд?')),
      gap(q('Max’s bean plant in cm:', 'Maksa pupas augstums centimetros:', 'Фасоль Макса, высота в см:'), grow(1, 1), 2, { at: 3, ask: q('Which height is missing?', 'Kāds augstums trūkst?', 'Какой высоты не хватает?') }),
      typed(next(grow(5, 5), 10, q('Max trains a little more daily. What comes next?', 'Makss katru dienu trenējas ilgāk. Kas būs tālāk?', 'Макс каждый день тренируется дольше. Что дальше?'))),
      mend(grow(1, 1), 4, [3, 4], [11, 13], q('Two heights in the plant diary got smudged. The first is 4. Which numbers fit the gaps?', 'Augu dienasgrāmatā izplūduši divi augstumi. Pirmais ir 4. Kuri skaitļi der tukšumos?', 'В дневнике растения стёрлись две записи о росте. Первая — 4. Какие числа подходят в пропуски?')),
      judged(next(grow(-10, 1), 50, q('Anna’s candle burns slower. Which number is next?', 'Annas svece deg arvien lēnāk. Kurš skaitlis nāk nākamais?', 'Свеча Анны горит всё медленнее. Какое число следующее?'))),
      review(id[5], everyPair([[3, 13], [5, 21], [10, 41]], ['×4+1', '×3+4', '+10'], q('Which rule fits every pair: 3 → 13, 5 → 21, 10 → 41?', 'Kāds likums der visiem: 3 → 13, 5 → 21, 10 → 41?', 'Какое правило подходит всем: 3 → 13, 5 → 21, 10 → 41?'))),
      ask('grown', q('Max begins at 25 and his jumps are 3, 5, 7, … What is the 5th number?', 'Makss sāk ar 25, un viņa lēcieni ir 3, 5, 7, … Kāds ir 5. skaitlis?', 'Макс начинает с 25, и его шаги 3, 5, 7, … Какое число будет 5-м?'), [49, 40, 46],
        W('Add the jumps in turn: 25, 28, 33, 40, 49.', 'Pieskaiti lēcienus pēc kārtas: 25, 28, 33, 40, 49.', 'Прибавляй прыжки по очереди: 25, 28, 33, 40, 49.'), { steps: 3 }),
      review(id[5], machine(4, ['×6−1', '×5+1', '+9'], q('Anna tests a machine: 2 becomes 11 and 4 becomes 23. Which rule fits?', 'Anna pārbauda mašīnu: 2 kļūst par 11, bet 4 par 23. Kāds likums der?', 'Анна проверяет машину: 2 превращается в 11, а 4 — в 23. Какое правило подходит?'), { pairs: [[2, 11]] })),
      review(id[5], table('×5+2', [1, 2, 3], 7, (pairs, n) => q(`A table: 1 gives 7, 2 gives 12, 3 gives 17. What does ${n} give?`, `Tabula: no 1 iznāk 7, no 2 iznāk 12, no 3 iznāk 17. Kas iznāk no ${n}?`, `Таблица: из 1 выходит 7, из 2 выходит 12, из 3 выходит 17. Что выйдет из ${n}?`), [35, 32])),
    ],
    daily: dailyGap(i => [grow([1, 2, 3, 2, 1, 4][i % 6], [1, 2, 1, 3, 2, 1][i % 6]), 2 + i, 1 + i % 3]),
  },
  [id[7]]: {
    title: q('Square and triangle numbers', 'Kvadrātskaitļi un trijstūra skaitļi', 'Квадратные и треугольные числа'),
    description: q('Meet numbers that make squares and triangles of dots.', 'Iepazīsti skaitļus, kas veido punktu kvadrātus un trijstūrus.', 'Познакомься с числами, из которых складываются квадраты и треугольники.'),
    challenge: { title: q('Dot triangle', 'Punktu trijstūris', 'Треугольник из точек'), description: q('Two triangle numbers are hidden. Find them in time.', 'Divi trijstūra skaitļi ir paslēpti. Atrodi tos laikā.', 'Два треугольных числа спрятаны. Найди их вовремя.') },
    hints: {
      next: q('Look at the jumps: they may be odd numbers, or grow by one each time.', 'Apskati lēcienus: tie var būt nepāra skaitļi vai augt pa vienam.', 'Посмотри на шаги: это могут быть нечётные числа или рост на один.'),
      gap: q('Ask: is each number a side multiplied by itself?', 'Pajautā: vai katrs skaitlis ir malas garums, kas reizināts ar sevi?', 'Спроси себя: каждое число здесь — сторона, умноженная на себя?'),
      mend: q('Look at the jumps. Square numbers jump by the odd numbers: 1, 4, 9 jumps +3, then +5. Triangle numbers jump one more each time.', 'Apskati lēcienus. Kvadrātskaitļi lec par nepāra skaitļiem: 1, 4, 9 lec +3, tad +5. Trijstūra skaitļi katru reizi lec par vienu vairāk.', 'Посмотри на шаги. Квадратные числа растут на нечётные числа: 1, 4, 9 растут на +3, потом на +5. Треугольные числа каждый раз растут на один больше.'),
      square: q('A square with 3 tiles on a side has 3 rows of 3 tiles.', 'Kvadrātā ar 3 flīzēm malā ir 3 rindas pa 3 flīzēm.', 'В квадрате со стороной 3 плитки есть 3 ряда по 3 плитки.'),
      triangle: q('Add the rows one by one: for 4 rows that is 1 + 2 + 3 + 4.', 'Saskaiti rindas pa vienai: 4 rindām tas ir 1 + 2 + 3 + 4.', 'Складывай ряды по очереди: для 4 рядов это 1 + 2 + 3 + 4.'),
    },
    puzzles: () => [
      next(squares, 1, q('Max builds square tile floors. What is the next number?', 'Makss liek kvadrātveida grīdas. Kāds ir nākamais skaitlis?', 'Макс выкладывает квадратные полы. Какое число будет следующим?')),
      next(triangles, 1, q('Anna stacks cans in a triangle. Find the next number.', 'Anna krauj bundžas trijstūrī. Atrodi nākamo skaitli.', 'Анна ставит банки треугольником. Найди следующее число.')),
      gap(q('Max counts squares on a chessboard:', 'Makss skaita šaha galdiņa kvadrātus:', 'Макс считает квадраты на шахматной доске:'), squares, 2, { ask: q('Which count is missing?', 'Kāds skaits trūkst?', 'Какого числа не хватает?') }),
      typed(next(triangles, 3, q('The cat lays out dots in rows. Which number continues the row?', 'Kaķis liek punktus rindās. Kurš skaitlis turpina rindu?', 'Кот выкладывает точки рядами. Какое число продолжает ряд?'))),
      mend(triangles, 3, [2, 3], [12, 18], q('Anna’s row of dot triangles lost two numbers. Which two fill the gaps?', 'Annas punktu trijstūru virknei pazuduši divi skaitļi. Kuri divi aizpilda tukšumus?', 'В ряду точечных треугольников Анны пропали два числа. Какие два заполнят пропуски?')),
      squareSide(7, q('Anna builds a square with 7 tiles on each side. How many tiles?', 'Anna liek kvadrātu, katrā malā 7 flīzes. Cik flīžu kopā?', 'Анна строит квадрат со стороной 7 плиток. Сколько плиток всего?'), [14, 28]),
      review(id[6], next(grow(2, 2), 6, q('The beanstalk grows a little more each day. What comes next?', 'Pupas kāts katru dienu izaug mazliet vairāk. Kas būs tālāk?', 'Бобовый стебель каждый день вырастает чуть больше. Что дальше?'))),
      rowsSum(8, q('Cats sit in rows of 1, 2, 3 up to 8. How many cats?', 'Kaķi sēž rindās pa 1, 2, 3 līdz 8. Cik kaķu kopā?', 'Коты сидят рядами по 1, 2, 3 и так до 8. Сколько котов всего?'), [40, 64]),
      review(id[6], gap(q('Max’s drum count:', 'Maksa bungu sitienu skaits:', 'Удары барабана Макса:'), grow(3, 3), 5, { at: 3, ask: missing })),
      review(id[6], mend(grow(2, 2), 1, [2, 3], [8, 15], q('Two numbers hid in Anna’s row. It starts at 1. Find them.', 'Annas virknē paslēpās divi skaitļi. Tā sākas ar 1. Atrodi tos.', 'В ряду Анны спрятались два числа. Он начинается с 1. Найди их.'))),
    ],
    daily: dailySquare,
  },
  [id[8]]: {
    title: q('The number far ahead', 'Skaitlis tālu priekšā', 'Число далеко впереди'),
    description: q('Use the rule to jump straight to the 10th, 30th or any other number.', 'Ar likumu uzreiz tiec līdz 10., 30. vai jebkuram citam skaitlim.', 'По правилу сразу доберись до 10-го, 30-го или любого другого числа.'),
    challenge: { title: q('Savings jar in week 12', 'Krājburka 12. nedēļā', 'Копилка на 12-й неделе'), description: q('Jump ahead to a far week without listing them all.', 'Pārlec uz tālu nedēļu, neuzskaitot visas pa vidu.', 'Перепрыгни к далёкой неделе, не перечисляя все.') },
    hints: {
      nth: q('Count steps, not numbers: the 5th number is 4 steps after the 1st.', 'Skaiti soļus, nevis skaitļus: 5. skaitlis ir 4 soļus aiz 1.', 'Считай шаги, а не числа: 5-е число стоит через 4 шага от 1-го.'),
      place: q('Take away the first number, divide by the step, then add one.', 'Atņem pirmo skaitli, dali ar soli un tad pieskaiti vienu.', 'Отними первое число, раздели на шаг и прибавь один.'),
      expression: q('Put n = 1 and then n = 2 into each choice and compare with the row.', 'Ievieto n = 1 un tad n = 2 katrā variantā un salīdzini ar virkni.', 'Подставь n = 1, затем n = 2 в каждый вариант и сравни с рядом.'),
      placeRule: q('The rule multiplies by the step. Then correct it using the 1st number.', 'Likums reizina ar soli. Tad pielāgo to pēc 1. skaitļa.', 'Правило умножает на шаг. Потом поправь по 1-му числу.'),
      mend: q('Find the jumps between the numbers that stayed, then fill each hole.', 'Atrodi lēcienus starp palikušajiem skaitļiem un aizpildi katru tukšumu.', 'Найди шаги между оставшимися числами и заполни каждый пропуск.'),
    },
    puzzles: () => [
      nth(3, 3, 10, q('Max starts a pattern: 3, 6, 9, 12. What is the 10th number?', 'Makss sāk virkni: 3, 6, 9, 12. Kāds ir 10. skaitlis?', 'Макс начал ряд: 3, 6, 9, 12. Какое число стоит 10-м?'), [33, 27]),
      nth(5, 5, 30, q('Anna’s beads go 5, 10, 15, 20. What is the 30th number?', 'Annas pērlītes iet 5, 10, 15, 20. Kāds ir 30. skaitlis?', 'Бусины Анны идут 5, 10, 15, 20. Какое число стоит 30-м?'), [145, 155]),
      placeMachine(4, 3, 10, ['×3−1', '+20'], q('In 4, 7, 10, 13, the 10th number is 31. Which rule uses the place?', '10. vietā virknē 4, 7, 10, 13 ir 31. Kāds likums to dod?', 'В ряду 4, 7, 10, 13 на 10-м месте стоит 31. Какое правило это даёт?')),
      expression([15, 17, 19, 21], ['2n + 13', 'n + 14', '15n + 2']),
      weekly(25, 8, 12, q('Max’s jar has 25 coins in week 1 and gains 8 every week. How many coins are in it in week 12?', 'Maksa burkā 1. nedēļā ir 25 monētas, un katru nedēļu pieaug par 8. Cik monētu tajā ir 12. nedēļā?', 'В копилке Макса 25 монет в 1-ю неделю, и каждую неделю добавляется по 8. Сколько монет в ней в 12-ю неделю?'), [121, 105]),
      place(2, 6, 11, v => q(`In 2, 8, 14, 20, which place holds ${v}?`, `Kurā vietā virknē 2, 8, 14, 20 ir ${v}?`, `На каком месте в ряду 2, 8, 14, 20 стоит ${v}?`), [10, 12]),
      review(id[7], next(squares, 6, q('Max tiles bigger squares. Which number is next?', 'Makss liek lielākus kvadrātus. Kurš skaitlis nāk nākamais?', 'Макс кладёт всё большие квадраты. Какое число следующее?'))),
      judged(placeMachine(5, 3, 20, ['×3−2', '×5'], q('In 5, 8, 11, 14, which rule turns the place number into the term?', 'Virknē 5, 8, 11, 14 kurš likums vietas numuru pārvērš skaitlī?', 'В ряду 5, 8, 11, 14 какое правило превращает номер в число?'))),
      review(id[7], next(triangles, 5, q('The cat’s dot triangle grows. What is the next number?', 'Kaķa punktu trijstūris aug. Kāds ir nākamais skaitlis?', 'Треугольник из точек у кота растёт. Какое число будет следующим?'))),
      review(id[7], mend(squares, 3, [2, 3], [30, 40], q('Two squares faded from Max’s tile plan. The row starts at 9. Which two numbers go in the gaps?', 'No Maksa flīžu plāna izdzisa divi kvadrāti. Virkne sākas ar 9. Kuri divi skaitļi trūkst?', 'На плане плитки Макса стёрлись два квадрата. Ряд начинается с 9. Какие два числа пропущены?'))),
    ],
    daily: dailyNth,
  },
  [id[9]]: {
    title: q('Check and repair', 'Pārbaudi un salabo', 'Проверь и почини'),
    description: q('Someone wrote a wrong number into the row. Find it and put it right.', 'Kāds virknē ierakstījis nepareizu skaitli. Atrodi un izlabo to.', 'Кто-то вписал в ряд неверное число. Найди и исправь его.'),
    challenge: { title: q('Square vault', 'Kvadrātu seifs', 'Сейф из квадратов'), description: q('Two numbers of the safe code faded. Restore them in time.', 'Seifa kodā izdzisuši divi skaitļi. Atjauno tos laikā.', 'В коде сейфа стёрлись два числа. Восстанови их вовремя.') },
    hints: {
      slip: q('Write every jump. The odd jumps meet at the wrong number.', 'Uzraksti katru lēcienu. Dīvainie lēcieni satiekas pie kļūdas.', 'Выпиши все шаги. Странные шаги сходятся у ошибки.'),
      next: q('Check the step more than once before you decide.', 'Pirms izlem, pārbaudi soli vairāk nekā vienreiz.', 'Проверь шаг несколько раз, прежде чем решить.'),
      fix: q('Trust the part of the row that agrees, and rebuild the odd place from it.', 'Uzticies tai virknes daļai, kas saskan, un no tās atjauno dīvaino vietu.', 'Доверяй той части ряда, где всё сходится, и восстанови по ней странное место.'),
      mend: q('Find the jump pattern in the numbers that stayed, then fill the holes.', 'Palikušajos skaitļos atrodi lēcienu likumu un aizpildi tukšumus.', 'Найди правило шагов в оставшихся числах и заполни пропуски.'),
      row: q('Apply the rule to every neighbour pair of each row.', 'Pielieto likumu katram blakus pārim katrā rindā.', 'Примени правило к каждой соседней паре в ряду.'),
      nth: q('Count the steps from the first number to the place you need.', 'Saskaiti soļus no pirmā skaitļa līdz vajadzīgajai vietai.', 'Посчитай шаги от первого числа до нужного места.'),
      machine: q('The rule multiplies by the step; check it on the first place.', 'Likums reizina ar soli; pārbaudi to pirmajā vietā.', 'Правило умножает на шаг; проверь на первом месте.'),
    },
    puzzles: () => [
      judged(next(add(11), 11, q('Anna copies a pattern from the board. Find the next number.', 'Anna pārraksta virkni no tāfeles. Atrodi nākamo skaitli.', 'Анна переписывает ряд с доски. Найди следующее число.'))),
      slip(q('Max wrote', 'Makss uzrakstīja', 'Макс написал'), add(7), 6, 3, 28, q('Which number is wrong?', 'Kurš skaitlis ir nepareizs?', 'Какое число неверно?')),
      slip(q('Anna wrote', 'Anna uzrakstīja', 'Анна написала'), mul(2), 3, 3, 22, q('Which number is wrong?', 'Kurš skaitlis ir nepareizs?', 'Какое число неверно?')),
      ask('fix', q('Minka wrote 90, 81, 73, 63, 54. Which number belongs where the mistake is?', 'Minka uzrakstīja 90, 81, 73, 63, 54. Kas jāliek kļūdas vietā?', 'Минка написала 90, 81, 73, 63, 54. Что должно стоять вместо ошибки?'), [72, 71, 74],
        exp('Every step is −9, so after 81 comes 81 − 9 = 72, not 73.', 'Katrs solis ir −9, tāpēc pēc 81 nāk 81 − 9 = 72, nevis 73.', 'Каждый шаг −9, значит, после 81 идёт 81 − 9 = 72, а не 73.'), { steps: 2 }),
      mend(squares, 6, [2, 3], [60, 72], q('The safe code of squares ends at 100. Which two numbers are missing?', 'Kvadrātu seifa kods beidzas ar 100. Kuri divi skaitļi pazuduši?', 'Код сейфа из квадратов заканчивается на 100. Каких двух чисел не хватает?')),
      typed(next(add(-14), 130, q('Max repairs the countdown. Which number continues the row?', 'Makss salabo atpakaļskaitīšanu. Kurš skaitlis turpina rindu?', 'Макс чинит обратный отсчёт. Какое число продолжает ряд?'))),
      review(id[8], nth(5, 4, 20, q('Anna’s pattern is 5, 9, 13, 17. What is the 20th number?', 'Annas virkne ir 5, 9, 13, 17. Kāds ir 20. skaitlis?', 'Ряд Анны: 5, 9, 13, 17. Какое число стоит 20-м?'), [85, 77])),
      rowChoice('×2+1', '11, 23, 47, 95', ['11, 23, 46, 93', '11, 22, 45, 91'], q('Which row starts at 11 and always follows ×2+1?', 'Kura rinda sākas ar 11 un vienmēr seko likumam ×2+1?', 'Какой ряд начинается с 11 и всегда идёт по ×2+1?')),
      review(id[8], placeMachine(7, 5, 12, ['×5−2', '×7'], q('In 7, 12, 17, 22, which rule turns place 12 into the term?', 'Virknē 7, 12, 17, 22 kurš likums 12. vietu pārvērš skaitlī?', 'В ряду 7, 12, 17, 22 какое правило превращает место 12 в число?'))),
      review(id[8], mend(add(13), 9, [2, 3], [33, 52], q('Two numbers vanished from Anna’s list. The row starts at 9. Which two numbers are missing?', 'No Annas saraksta pazuda divi skaitļi. Virkne sākas ar 9. Kuri divi skaitļi trūkst?', 'Из списка Анны пропали два числа. Ряд начинается с 9. Какие два числа пропущены?'))),
    ],
    daily: dailySlip,
  },
  [id[10]]: {
    title: q('Pattern expert', 'Virkņu meistars', 'Знаток рядов'),
    description: q('Mix every idea: halving, machines, growing jumps and far-away numbers.', 'Sajauc visas idejas: dalīšanu, mašīnas, augošus lēcienus un tālus skaitļus.', 'Смешай всё: деление пополам, машины, растущие шаги и далёкие числа.'),
    challenge: { title: q('Minka’s long trail', 'Minkas garā taka', 'Длинная тропа Минки'), description: q('Mend the trail of numbers before time runs out.', 'Salabo skaitļu taku, pirms beidzas laiks.', 'Почини тропу из чисел, пока не вышло время.') },
    hints: {
      next: q('Test adding, multiplying and changing jumps, then pick the one that fits.', 'Izmēģini pieskaitīšanu, reizināšanu un mainīgus lēcienus; izvēlies derīgo.', 'Проверь сложение, умножение и меняющиеся шаги и выбери подходящее.'),
      machine: q('Check every rule on the input; only one gives the output.', 'Pārbaudi katru likumu ar ievadi. Tikai viens dod pareizo rezultātu.', 'Проверь каждое правило на входе: только одно даст выход.'),
      nth: q('A step of 6 means the 4th number is 3 sixes after the first.', 'Ja solis ir 6, tad 4. skaitlis ir 3 sešnieki aiz pirmā.', 'При шаге 6 число на 4-м месте стоит на 3 шестёрки дальше первого.'),
      past: q('List the days one by one and stop once the limit is passed.', 'Uzskaiti dienas pa vienai un apstājies, kad robeža pārsniegta.', 'Перечисляй дни по одному и остановись, когда число перейдёт границу.'),
      slip: q('Compare the jumps; the two odd ones surround the mistake.', 'Salīdzini lēcienus; divi savādie ir ap kļūdu.', 'Сравни шаги: два странных окружают ошибку.'),
      mend: q('Decide the rule from two neighbours before moving any tile.', 'Pirms liec flīzes, nosaki likumu pēc diviem kaimiņiem.', 'Определи правило по двум соседям, прежде чем ставить плитки.'),
    },
    puzzles: () => [
      next(div(2), 640, q('The cat finds treasure in a cave. Each cave has half as much. What comes next?', 'Kaķis meklē dārgumus alās. Katrā alā ir uz pusi mazāk. Kas būs tālāk?', 'Кот ищет сокровища в пещерах. В каждой пещере вдвое меньше. Что дальше?')),
      machine(9, ['×3−1', '×2+7', '+19'], q('Anna finds a secret gate that turned 9 into 26. Which rule?', 'Anna atrod slepenus vārtus, kas 9 pārvērta par 26. Kāds likums?', 'Анна нашла тайные ворота, которые превратили 9 в 26. Какое правило?')),
      nth(8, 6, 15, q('Max marks the stones of a path: 8, 14, 20, 26. What is the 15th number?', 'Makss atzīmē takas akmeņus: 8, 14, 20, 26. Kāds ir 15. skaitlis?', 'Макс отмечает камни тропы: 8, 14, 20, 26. Какое число стоит 15-м?'), [98, 90]),
      typed(next(grow(3, 2), 2, q('The cat climbs ever taller steps. Which number is next?', 'Kaķis kāpj arvien augstākos pakāpienos. Kurš skaitlis nāk nākamais?', 'Кот шагает по всё более высоким ступеням. Какое число следующее?'))),
      mend(mul(3), 5, [2, 3], [30, 90], q('The trail goes from 5 to 405. Which two numbers are missing?', 'Virkne sākas ar 5 un beidzas ar 405. Kuri divi skaitļi trūkst?', 'Ряд начинается с 5 и заканчивается на 405. Каких двух чисел не хватает?')),
      firstPast(3, 300, q('Max’s beanstalk is 3 cm on day 1 and doubles every day. On which day is it first taller than 300 cm?', 'Maksa pupa 1. dienā ir 3 cm un katru dienu dubultojas. Kurā dienā tā pirmo reizi ir augstāka par 300 cm?', 'Фасоль Макса в 1-й день высотой 3 см и с каждым днём вдвое выше. В какой день она впервые станет выше 300 см?')),
      review(id[9], slip(q('The wizard wrote', 'Burvis uzrakstīja', 'Волшебник написал'), add(15), 100, 3, 146, q('Which number is wrong?', 'Kurš skaitlis ir nepareizs?', 'Какое число неверно?'))),
      next(grow(6, 4), 2, q('Max’s number trail grows by a bit more each time. What is the next number?', 'Maksa skaitļu taka katru reizi aug mazliet vairāk. Kāds ir nākamais skaitlis?', 'Числовая дорожка Макса каждый раз растёт чуть больше. Какое число следующее?'), { wrong: [46, 44] }),
      review(id[9], slip(q('Anna wrote', 'Anna uzrakstīja', 'Анна написала'), mul(3), 2, 3, 52, q('Which number is wrong?', 'Kurš skaitlis ir nepareizs?', 'Какое число неверно?'))),
      review(id[9], mend(add(-17), 150, [2, 3], [110, 96], q('Two steps of the countdown are lost. It starts at 150. Which two numbers are missing?', 'Atpakaļskaitīšanā pazuduši divi soļi. Tā sākas ar 150. Kuri divi skaitļi trūkst?', 'В обратном отсчёте пропали два шага. Он начинается со 150. Какие два числа пропущены?'))),
    ],
    daily: dailySlip,
  },
};
