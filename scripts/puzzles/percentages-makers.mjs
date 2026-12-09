import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { W } from './addition-path.mjs';

/**
 * Puzzle makers for the hard percentages path. Answers and wrong choices are computed here.
 * In every `list` of choices the first entry is the answer; the path pass rotates its position.
 */
export { W };
export const LANGS = ['en', 'lv', 'ru'];

// ---------- coins in three languages ----------
export const coinsEn = n => `${n} ${n === 1 ? 'coin' : 'coins'}`;
/** "maksā 21 monētu / 80 monētas" */
export const coinsLv = n => `${n} ${lvCount(n, 'monētu', 'monētas')}`;
/** "стоит 21 монету / 22 монеты / 80 монет" */
export const coinsRu = n => `${n} ${ruForm(n, 'монету', 'монеты', 'монет')}`;

export const share = (percent, whole) => {
  const value = percent * whole / 100;
  assert.ok(Number.isInteger(value), `${percent}% of ${whole} is not a whole number`);
  return value;
};
/** Claim cards are checked as `percent / 100 × whole`, so their numbers must stay exact in floating point. */
const exact = (percent, whole) => assert.equal(percent / 100 * whole, share(percent, whole), `${percent}% × ${whole} does not evaluate exactly`);
export const percentOf = (part, whole) => {
  const value = part * 100 / whole;
  assert.ok(Number.isInteger(value), `${part} of ${whole} is not a whole percent`);
  return value;
};

const AMOUNT_HELP = { 10: 'percent_tenth', 20: 'percent_fifth', 25: 'percent_of', 50: 'percent_half' };
const SALE_HELP = { 10: 'percent_tenth_discount', 20: 'percent_fifth_discount', 25: 'percent_discount', 50: 'percent_half_discount' };
const picture = (whole, percent, kind) => ({
  percentageExample: { whole, percent, kind },
  helpTemplate: (kind === 'sale' ? SALE_HELP : AMOUNT_HELP)[percent] ?? (kind === 'sale' ? 'percent_discount' : 'percent_of'),
});
const make = (type, q, exp, extra, o = {}) => ({ type, q, exp, rep: 'symbols', steps: 1, helpTemplate: 'percent', ...extra, ...o });

// ---------- working, written the same way in every language ----------
/** How a child gets this percent of an amount: one division, or one piece taken several times. */
export function working(percent, whole) {
  const result = share(percent, whole);
  const direct = { 50: 2, 25: 4, 20: 5, 10: 10 }[percent];
  if (direct) return `${whole} ÷ ${direct} = ${result}`;
  const ten = share(10, whole);
  if (percent === 5) return `${whole} ÷ 10 = ${ten}, ${ten} ÷ 2 = ${result}`;
  if (percent === 75) return `${whole} ÷ 4 = ${share(25, whole)}, 3 × ${share(25, whole)} = ${result}`;
  if (percent === 15) return `${whole} ÷ 10 = ${ten}, ${ten} ÷ 2 = ${ten / 2}, ${ten} + ${ten / 2} = ${result}`;
  if (percent % 10 === 0) return `${whole} ÷ 10 = ${ten}, ${percent / 10} × ${ten} = ${result}`;
  return `${whole} × ${percent} ÷ 100 = ${result}`;
}

/** One short clause that says why the working takes this route. */
export function way(percent) {
  const p = percent;
  if (p === 50) return W(`${p}% is half, so divide by 2: `, `${p}% ir puse, tāpēc dali ar 2: `, `${p}% — это половина, поэтому дели на 2: `);
  if (p === 25) return W(`${p}% is a quarter, so divide by 4: `, `${p}% ir ceturtdaļa, tāpēc dali ar 4: `, `${p}% — это четверть, поэтому дели на 4: `);
  if (p === 20) return W(`${p}% is a fifth, so divide by 5: `, `${p}% ir piektdaļa, tāpēc dali ar 5: `, `${p}% — это пятая часть, поэтому дели на 5: `);
  if (p === 10) return W(`${p}% is a tenth, so divide by 10: `, `${p}% ir desmitdaļa, tāpēc dali ar 10: `, `${p}% — это десятая часть, поэтому дели на 10: `);
  if (p === 5) return W(`${p}% is half of 10%, so find a tenth and halve it: `, `${p}% ir puse no 10%, tāpēc atrodi desmitdaļu un pusi no tās: `, `${p}% — это половина от 10%, поэтому найди десятую часть и возьми половину: `);
  if (p === 75) return W(`${p}% is three quarters, so find a quarter and triple it: `, `${p}% ir trīs ceturtdaļas, tāpēc atrodi ceturtdaļu un trīskāršo: `, `${p}% — это три четверти, поэтому найди четверть и утрой: `);
  if (p === 15) return W(`${p}% is 10% plus 5%: `, `${p}% ir 10% plus 5%: `, `${p}% — это 10% плюс 5%: `);
  if (p % 10 === 0) return W(`${p}% is ${p / 10} tenths, so find one tenth and multiply: `, `${p}% ir ${p / 10} desmitdaļas, tāpēc atrodi vienu desmitdaļu un reizini: `, `${p}% — это ${p / 10} десятых, поэтому найди одну десятую и умножь: `);
  return W(`Multiply by the percent, then divide by 100: `, `Reizini ar procentu skaitu un dali ar 100: `, `Умножь на число процентов и раздели на 100: `);
}
const lead = (percent, work, tail) => { const w = way(percent); return { en: `${w.en}${work}${tail.en}`, lv: `${w.lv}${work}${tail.lv}`, ru: `${w.ru}${work}${tail.ru}` }; };

// ---------- pictured coin questions ----------
/** A percent of a coin amount, with the grid or share bar on the question screen. */
export function amount(whole, percent, q, o = {}, wrong) {
  const answer = share(percent, whole);
  const list = [answer, ...(wrong ?? distinct(answer, [share(10, whole), whole - answer, percent, answer + 10, answer * 2, answer + 5]))];
  const work = working(percent, whole);
  return make('multiple_choice', q, o.exp ?? lead(percent, work, W(`. That is ${coinsEn(answer)}.`,
    `. Tas ir ${answer} ${lvCount(answer, 'monēta', 'monētas')}.`,
    `. Это ${answer} ${ruForm(answer, 'монета', 'монеты', 'монет')}.`)), { list, ...picture(whole, percent, 'amount') }, { rep: 'model', ...o });
}
/** What is left to pay, or to keep, after a percent is taken away. */
export function left(whole, percent, q, o = {}, wrong) {
  const off = share(percent, whole), answer = whole - off;
  // Nobody keeps more than they started with, so every wrong price stays below the starting amount.
  const list = [answer, ...(wrong ?? distinct(answer, [off, whole - percent, answer - 10, answer + 5, answer - 5].filter(n => n < whole)))];
  const exp = whole === 100
    ? W(`Out of 100 coins, ${percent} are gone, so take them away: ${whole} − ${off} = ${answer}.`,
      `No 100 monētām aiziet ${percent}, tāpēc atņem tās: ${whole} − ${off} = ${answer}.`,
      `Из 100 монет уходит ${percent}, поэтому вычти их: ${whole} − ${off} = ${answer}.`)
    : lead(percent, working(percent, whole), W(`. Then take that off the price: ${whole} − ${off} = ${answer}.`,
      `. Tad atņem to no cenas: ${whole} − ${off} = ${answer}.`,
      `. Потом вычти это из цены: ${whole} − ${off} = ${answer}.`));
  return make('multiple_choice', q, o.exp ?? exp, { list, ...picture(whole, percent, 'sale') }, { rep: 'model', ...o });
}
function distinct(answer, guesses) {
  const found = [...new Set(guesses.filter(n => Number.isInteger(n) && n > 0 && n !== answer))].slice(0, 2);
  assert.equal(found.length, 2, `two wrong answers for ${answer}`);
  return found;
}

// ---------- other multiple choice ----------
/** A story told in words; `list` holds strings or three-language choices, the answer first. */
export const words = (q, list, exp, o = {}) => make('multiple_choice', q, exp, { list }, o);

// ---------- claims ----------
/** "p% × whole = claimed". With `pictured`, the grid appears in the proof after the verdict. */
export function claim(percent, whole, claimed, q, o = {}, exp) {
  exact(percent, whole);
  const real = share(percent, whole), truth = real === claimed, work = working(percent, whole);
  const base = lead(percent, work, W('.', '.', '.'));
  const verdict = truth ? W(`So ${claimed} is right.`, `Tātad ${claimed} ir pareizi.`, `Значит, ${claimed} это верно.`)
    : W(`It is ${real}, not ${claimed}.`, `Sanāk ${real}, nevis ${claimed}.`, `Получается ${real}, а не ${claimed}.`);
  const explanation = exp ?? W(`${base.en} ${verdict.en}`, `${base.lv} ${verdict.lv}`, `${base.ru} ${verdict.ru}`);
  const pictured = o.pictured ? picture(whole, percent, 'amount') : {};
  return make('true_false', q, explanation, { payload: { statement: `${percent}% × ${whole} = ${claimed}` }, isTrue: truth, ...pictured }, o);
}
/** A price rise, claimed as "old + p% × old = claimed". The story states its own working. */
export function riseClaim(percent, whole, claimed, q, o, exp) {
  exact(percent, whole);
  return make('true_false', q, exp, { payload: { statement: `${whole} + ${percent}% × ${whole} = ${claimed}` }, isTrue: whole + share(percent, whole) === claimed }, o);
}
/** "p% × whole > limit": does the percent offer save more than a flat number of coins? */
export function beats(percent, whole, limit, q, o = {}) {
  exact(percent, whole);
  const real = share(percent, whole);
  assert.notEqual(real, limit, 'an offer claim needs two different savings');
  const exp = lead(percent, working(percent, whole), W(`. ${real} is ${real > limit ? 'more' : 'less'} than ${limit}.`,
    `. ${real} ir ${real > limit ? 'vairāk' : 'mazāk'} nekā ${limit}.`,
    `. ${real} ${real > limit ? 'больше' : 'меньше'}, чем ${limit}.`));
  return make('true_false', q, exp, { payload: { statement: `${percent}% × ${whole} > ${limit}` }, isTrue: real > limit }, o);
}

/** Claims that the first share, [percent, whole], is larger than the second. */
export function compare(first, second, q, o = {}) {
  exact(...first); exact(...second);
  const [a, b] = [share(...first), share(...second)];
  assert.notEqual(a, b, 'a comparison claim needs two different shares');
  const sums = `${working(...first)}. ${working(...second)}.`;
  const exp = W(`${sums} ${a} is ${a > b ? 'more' : 'less'} than ${b}.`, `${sums} ${a} ir ${a > b ? 'vairāk' : 'mazāk'} nekā ${b}.`, `${sums} ${a} ${a > b ? 'больше' : 'меньше'}, чем ${b}.`);
  return make('true_false', q, exp, { payload: { statement: `${first[0]}% × ${first[1]} > ${second[0]}% × ${second[1]}` }, isTrue: a > b }, o);
}

// ---------- repair a slip ----------
/** `work` is Minka's wrong line; `list` starts with the right value. `pic` is [whole, percent, kind]. */
export function fix(work, list, q, exp, o = {}) {
  const pictured = o.pic ? picture(...o.pic) : {};
  if (o.pic) {
    const [whole, percent, kind] = o.pic, value = share(percent, whole);
    assert.equal(String(list[0]), String(kind === 'sale' ? whole - value : value), `fix: the picture must match the answer ${list[0]}`);
  }
  return make('fix_mistake', q, exp, { work, list: list.map(String), ...pictured }, o);
}

// ---------- shade the grid ----------
/** The proof counts tenths and hundredths, so the explanation ties the percent to that decimal. */
export function grid(percent, q, exp, o = {}) {
  const decimal = (percent / 100).toFixed(2), comma = decimal.replace('.', ',');
  const linked = W(`${exp.en} As a decimal that is ${decimal}.`, `${exp.lv} Decimāldaļā tas ir ${comma}.`, `${exp.ru} Десятичной дробью это ${comma}.`);
  return make('decimal_grid', q, linked, { payload: { hundredths: percent, scale: 100, digits: percent % 10 ? 2 : 1, guided: false } }, { rep: 'model', ...o });
}

// ---------- timed boards ----------
export function pairs100(numbers, q, o = {}) {
  const found = numbers.flatMap((a, i) => numbers.slice(i + 1).filter(b => a + b === 100).map(b => [a, b]));
  assert.ok(found.length >= 2, 'at least two pairs fill the grid');
  const list = found.map(([a, b]) => `${a}% + ${b}% = 100%`).join(', ');
  const exp = W(`Each pair fills the whole grid: ${list}.`, `Katrs pāris aizpilda visu režģi: ${list}.`, `Каждая пара заполняет всю сетку: ${list}.`);
  return make('find_all_pairs', q, exp, { payload: { numbers, target: 100 }, helpTemplate: undefined }, o);
}
export function sortScores(targets, fractions, q, o = {}) {
  const groups = targets.map(([n, d]) => fractions.filter(([a, b]) => a * d === b * n));
  assert.equal(groups.flat().length, fractions.length, 'every card has a group');
  const list = groups.map((group, i) => `${percentOf(...targets[i])}%: ${group.map(([a, b]) => `${a}/${b}`).join(', ')}.`).join(' ');
  return make('sort_buckets', q, W(list, list, list), { payload: { rule: 'fractions', targets, fractions } }, o);
}
/** Equal 10% steps with two gaps. */
export function steps10(whole, gaps, spare, q, o = {}) {
  const ten = share(10, whole), full = [1, 2, 3, 4, 5].map(k => k * ten);
  const solution = gaps.map(i => full[i]);
  assert.ok(spare.every(n => !solution.includes(n)), 'spare tiles are not answers');
  const sequence = full.map((n, i) => gaps.includes(i) ? null : n);
  const tiles = [spare[0], solution[1], solution[0], spare[1]];
  const exp = W(`10% of ${whole} is ${ten}, so each step adds ${ten}: ${full.join(', ')}.`,
    `10% no ${whole} ir ${ten}, tāpēc katrā solī klāt nāk ${ten}: ${full.join(', ')}.`,
    `10% от ${whole} равны ${ten}, значит, каждый шаг прибавляет ${ten}: ${full.join(', ')}.`);
  return make('repair_pattern', q, exp, { payload: { sequence, tiles, solution }, helpTemplate: undefined }, o);
}

const BUDGET_HINT = W('Work out the sale price of each item first. Then look for two sale prices that add up to the coins you may spend: the budget without the part you keep.',
  'Vispirms aprēķini katras preces cenu ar atlaidi. Tad meklē divas cenas, kuru summa ir tieši tik, cik drīksti iztērēt: viss budžets bez paturamās daļas.',
  'Сначала найди цену каждой вещи со скидкой. Потом подбери две цены, сумма которых равна тому, что можно потратить: весь бюджет без части, которую нужно оставить.');
const GOODS = {
  chair: W('Chair', 'Krēsls', 'Стул'), ball: W('Ball', 'Bumba', 'Мяч'), book: W('Book', 'Grāmata', 'Книга'), plant: W('Plant', 'Augs', 'Растение'),
  mouse: W('Toy mouse', 'Rotaļu pele', 'Игрушечная мышь'), box: W('Box', 'Kaste', 'Коробка'), ribbon: W('Ribbon', 'Lente', 'Лента'), star: W('Star lamp', 'Zvaigznes lampa', 'Лампа-звезда'),
};
/** `goods` is a list of [object, full price, discount]. Two different pairs must leave exactly `keep`. */
export function budget(total, keep, goods, q, o = {}) {
  const prices = goods.map(([, price, off]) => price - share(off, price));
  const plans = prices.flatMap((a, i) => prices.slice(i + 1).map((b, j) => [i, i + 1 + j]).filter(([x, y]) => prices[x] + prices[y] === total - keep));
  assert.ok(plans.length >= 2, `budget ${total}: two plans leave ${keep}`);
  const text = lang => [goods.map(([object, price, off], i) => `${GOODS[object][lang]}: ${price} − ${share(off, price)} = ${prices[i]}.`).join(' '),
    plans.map(([a, b]) => `${prices[a]} + ${prices[b]} = ${total - keep}.`).join(' ')].join(' ');
  const payload = Object.fromEntries(LANGS.map(lang => [lang, { budget: total, remaining: keep, pickCount: 2,
    items: goods.map(([object, price, off]) => ({ label: GOODS[object][lang], price, discountPercent: off, object })) }]));
  return make('budget_plan', q, W(text('en'), text('lv'), text('ru')), { localPayload: payload, hint: BUDGET_HINT, helpTemplate: 'budget_plan' }, o);
}
