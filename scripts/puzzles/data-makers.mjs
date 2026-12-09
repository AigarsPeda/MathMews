import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';

/**
 * Puzzle makers for the data path (wave 9). A chart has a title and named bars; every answer and wrong choice is
 * computed from its values. Every spec lists its answer first and the path pass rotates the answer position.
 */
export { W };
const LANGS = ['en', 'lv', 'ru'];
const sum = list => list.reduce((a, b) => a + b, 0);
const each = fn => Object.fromEntries(LANGS.map(lang => [lang, fn(lang)]));
export const join = (...parts) => each(lang => parts.map(p => p[lang]).join(' '));
const num = n => W(String(n), String(n), String(n));

// ---------- bar names ----------
export const N = {
  apple: W('Apples', 'Āboli', 'Яблоки'), banana: W('Bananas', 'Banāni', 'Бананы'), plum: W('Plums', 'Plūmes', 'Сливы'),
  kiwi: W('Kiwis', 'Kivi', 'Киви'), tit: W('Tits', 'Zīlītes', 'Синицы'), crow: W('Crows', 'Vārnas', 'Вороны'),
  dove: W('Doves', 'Baloži', 'Голуби'), anna: W('Anna', 'Anna', 'Анна'), max: W('Max', 'Makss', 'Макс'),
  minka: W('Minka', 'Minka', 'Минка'), cat: W('Cat', 'Kaķis', 'Кот'), sun: W('Sun', 'Saule', 'Солнце'),
  rain: W('Rain', 'Lietus', 'Дождь'), snow: W('Snow', 'Sniegs', 'Снег'), cloud: W('Cloud', 'Mākoņi', 'Тучи'),
  mon: W('Mon', 'Pr', 'Пн'), tue: W('Tue', 'Ot', 'Вт'), wed: W('Wed', 'Tr', 'Ср'), thu: W('Thu', 'Ce', 'Чт'),
  red: W('Red', 'Sarkanie', 'Красные'), blue: W('Blue', 'Zilie', 'Синие'), green: W('Green', 'Zaļie', 'Зелёные'),
  // Picture and tally charts.
  cookie: W('Cookies', 'Cepumi', 'Печенье'), mice: W('Mice', 'Peles', 'Мышки'), cats: W('Cats', 'Kaķi', 'Коты'),
  stars: W('Stars', 'Zvaigznes', 'Звёзды'), shells: W('Shells', 'Gliemežvāki', 'Ракушки'), bookRow: W('Books', 'Grāmatas', 'Книги'),
  balloons: W('Balloons', 'Baloni', 'Шарики'), birds: W('Birds', 'Putni', 'Птицы'), lines: W('Lines', 'Svītriņas', 'Палочки'),
  goals: W('Goals', 'Vārti', 'Голы'), fish: W('Fish', 'Zivis', 'Рыбки'), points: W('Points', 'Punkti', 'Очки'),
  ball: W('Balls', 'Bumbas', 'Мячи'), kite: W('Kites', 'Pūķi', 'Воздушные змеи'), car: W('Cars', 'Auto', 'Авто'),
};

// ---------- chart titles ----------
export const T = {
  sort: W('Sorted fruit', 'Sašķirotie augļi', 'Разложенные фрукты'),
  toys: W('Sorted toys', 'Sašķirotās rotaļlietas', 'Разложенные игрушки'),
  fruit: W('Favourite fruit', 'Mīļākie augļi', 'Любимые фрукты'),
  birds: W('Birds at the feeder', 'Putni pie barotavas', 'Птицы у кормушки'),
  books: W('Books read', 'Izlasītās grāmatas', 'Прочитанные книги'),
  weather: W('Weather days', 'Laika dienas', 'Дни с погодой'),
  goals: W('Goals in matches', 'Vārti spēlēs', 'Голы в матчах'),
  naps: W('Naps of the cat', 'Kaķa snaudas', 'Сны кота'),
  napTime: W('Minutes the cat slept', 'Kaķa miega minūtes', 'Минуты сна кота'),
  steps: W('Points in the game', 'Punkti spēlē', 'Очки в игре'),
  plant: W('Plant height in cm', 'Auga augstums cm', 'Высота растения в см'),
  visitors: W('Visitors at the fair', 'Gadatirgus apmeklētāji', 'Гости ярмарки'),
};

/** A chart: title key, bar keys, values; `step` is the smallest amount, `tick` the labelled axis interval. */
export const chart = (title, keys, values, o = {}) => {
  assert.equal(keys.length, values.length);
  // A tall chart labels every other line, so the axis numbers stay readable.
  const tick = o.tick && Math.max(...values) / o.tick > 7 ? o.tick * 2 : o.tick;
  return { title: T[title], names: keys.map(k => N[k]), values, step: o.step ?? 1, tick };
};
function label(D, hidden, extra) {
  const bars = lang => D.names.map((n, i) => `${n[lang]}: ${i === hidden ? '?' : D.values[i]}`).join(', ');
  return each(lang => `${D.title[lang]}. ${bars(lang)}.${extra ? ` ${extra[lang]}` : ''}`);
}
export const badCharts = [];
function model(task, D, extra, hidden, note) {
  // A missing-bar chart scales to the total, so it picks its own labelled lines.
  if (task === 'missing') D = { ...D, tick: undefined };
  assert.ok(D.values.every(v => v > 0 && Number.isInteger(v / D.step)), `bars sit on the step: ${D.values}`);
  const top = Math.max(...D.values);
  if (D.tick) assert.ok(Number.isInteger(D.tick / D.step) && top / D.tick <= 7, `few labelled lines: ${D.values} every ${D.tick}`);
  if (top / D.step > 14) badCharts.push(`${D.values} step ${D.step}`);
  const m = { kind: 'bars', task, values: D.values, step: D.step, index: 0, ...(D.tick && { tick: D.tick }), ...extra,
    names: D.names, title: D.title, label: label(D, hidden, note) };
  // The worked help examples keep their own numbers.
  const key = [...D.values].sort((a, b) => a - b).join();
  const own = { total: '2,3,4', missing: '3,4,5', mean: '2,4,6' }[task];
  if (own) assert.notEqual(key, own, `the help example already shows ${key}`);
  else assert.ok(!(D.values.includes(3) && D.values.includes(12)), `the help example uses 3 and 12: ${D.values}`);
  return m;
}
function spec(m, q, list, exp, o) {
  assert.equal(new Set(list.map(c => c.en)).size, 3, `three different answers: ${list.map(c => c.en)} for "${q.en}"`);
  return { q, list, exp: o.exp ?? exp, model: m, rep: 'diagram', steps: 1, ...o };
}
/** Where the answer sits among its choices by size takes turns. */
let turn = 0;
/** The answer and two believable slips. */
function numbers(answer, slips, step = 1) {
  const nearby = [[answer + step, answer + 2 * step], [answer + step, answer - step], [answer - step, answer - 2 * step]];
  // The middle value is the easiest guess, so it is offered less often.
  let rank = [0, 2, 1, 2, 0][turn++ % 5];
  if (nearby[rank].some(v => v <= 0)) rank = 0;
  const wrong = slips ?? nearby[rank];
  assert.ok(wrong.every(w => w >= 0 && w !== answer), `wrong answers differ from ${answer}: ${wrong}`);
  return [answer, ...wrong].map(num);
}
const bar = (D, i) => W(`“${D.names[i].en}”`, `«${D.names[i].lv}»`, `«${D.names[i].ru}»`);

/** Read the height of one bar. */
export function read(D, i, q, wrong, o = {}) {
  const v = D.values[i], b = bar(D, i), tick = D.tick;
  const between = tick && v % tick ? Math.floor(v / tick) * tick : null;
  const how = between === null
    ? W(`Look across from the top of the ${b.en} bar: it lines up with ${v}.`, `No stabiņa ${b.lv} augšmalas skaties uz skalu: tas sakrīt ar ${v}.`, `Посмотри от верха столбика ${b.ru} на шкалу: он совпадает с ${v}.`)
    : v - between === tick / 2
      ? W(`Look across from the top of the ${b.en} bar. It stops halfway between ${between} and ${between + tick}, so it shows ${v}.`, `No stabiņa ${b.lv} augšmalas skaties uz skalu. Tas beidzas pusceļā starp ${between} un ${between + tick}, tāpēc rāda ${v}.`, `Посмотри от верха столбика ${b.ru} на шкалу. Он заканчивается посередине между ${between} и ${between + tick}, поэтому показывает ${v}.`)
      : W(`Look across from the top of the ${b.en} bar. It stops between ${between} and ${between + tick}, so it shows ${v}.`, `No stabiņa ${b.lv} augšmalas skaties uz skalu. Tas beidzas starp ${between} un ${between + tick}, tāpēc rāda ${v}.`, `Посмотри от верха столбика ${b.ru} на шкалу. Он заканчивается между ${between} и ${between + tick}, поэтому показывает ${v}.`);
  const exp = each(lang => how[lang]);
  return spec(model('read', D, { index: i }, i), q, numbers(v, wrong, o.by ?? D.step), exp, o);
}
function extreme(task, D, q, o) {
  const target = (task === 'most' ? Math.max : Math.min)(...D.values);
  const i = D.values.indexOf(target);
  assert.equal(D.values.filter(v => v === target).length, 1, `one winner: ${D.values}`);
  const others = D.names.filter((_, n) => n !== i).slice(0, 2);
  const b = bar(D, i);
  const exp = task === 'most'
    ? W(`Compare the bar tops: the ${b.en} bar is the tallest, and it shows ${target}.`, `Salīdzini stabiņu augšas: stabiņš ${b.lv} ir visaugstākais, un tas rāda ${target}.`, `Сравни верхушки столбиков: столбик ${b.ru} самый высокий, он показывает ${target}.`)
    : W(`Compare the bar tops: the ${b.en} bar is the shortest, and it shows ${target}.`, `Salīdzini stabiņu augšas: stabiņš ${b.lv} ir viszemākais, un tas rāda ${target}.`, `Сравни верхушки столбиков: столбик ${b.ru} самый низкий, он показывает ${target}.`);
  return spec(model(task, D, {}), q, [D.names[i], ...others], exp, o);
}
/** Which bar is tallest? The answers are bar names. */
export const most = (D, q, o = {}) => extreme('most', D, q, o);
export const least = (D, q, o = {}) => extreme('least', D, q, o);
/** Add every bar. */
export function total(D, q, wrong, o = {}) {
  const answer = sum(D.values), parts = D.values.join(' + ');
  const exp = W(`Add the bars: ${parts} = ${answer}.`, `Saskaiti stabiņus: ${parts} = ${answer}.`, `Сложи столбики: ${parts} = ${answer}.`);
  return spec(model('total', D, {}), q, numbers(answer, wrong, D.step), exp, { steps: 2, ...o });
}
/** How much taller is bar i than bar j? */
export function diff(D, i, j, q, wrong, o = {}) {
  const a = D.values[i], b = D.values[j], answer = a - b;
  assert.ok(answer >= 0, `name the taller bar first: ${q.en}`);
  const A = bar(D, i), B = bar(D, j);
  const exp = answer ? W(`Read both bars: ${A.en} shows ${a} and ${B.en} shows ${b}. Take the smaller from the bigger: ${a} − ${b} = ${answer}.`, `Nolasi abus stabiņus: ${A.lv} rāda ${a}, bet ${B.lv} rāda ${b}. No lielākā atņem mazāko: ${a} − ${b} = ${answer}.`, `Прочитай оба столбика: ${A.ru} показывает ${a}, а ${B.ru} показывает ${b}. Из большего вычти меньшее: ${a} − ${b} = ${answer}.`)
    : W(`Read both bars: both show ${a}. Take one from the other: ${a} − ${b} = 0, so there is no difference.`, `Nolasi abus stabiņus: abi rāda ${a}. Abi stabiņi ir vienādi: ${a} − ${b} = 0, tātad starpības nav.`, `Прочитай оба столбика: оба показывают ${a}. Вычти одно из другого: ${a} − ${b} = 0, значит, разницы нет.`);
  const slips = wrong ?? (answer ? undefined : [1, a]);
  return spec(model('difference', D, { pair: [i, j] }), q, numbers(answer, slips, D.step), exp, o);
}
/** Tallest minus shortest. */
export function range(D, q, wrong, o = {}) {
  const high = Math.max(...D.values), low = Math.min(...D.values), answer = high - low;
  assert.ok(answer > 0);
  const exp = W(`Find the tallest and the shortest bar, then subtract: the tallest shows ${high} and the shortest ${low}, so ${high} − ${low} = ${answer}.`, `Atrodi visaugstāko un viszemāko stabiņu un atņem: augstākais rāda ${high}, zemākais ${low}, tātad ${high} − ${low} = ${answer}.`, `Найди самый высокий и самый низкий столбики и вычти: самый высокий показывает ${high}, самый низкий ${low}, поэтому ${high} − ${low} = ${answer}.`);
  return spec(model('range', D, {}), q, numbers(answer, wrong ?? [high, answer + D.step], D.step), exp, o);
}
/** Share the total equally between the bars. */
export function mean(D, q, wrong, o = {}) {
  const whole = sum(D.values), n = D.values.length, answer = whole / n;
  assert.ok(Number.isInteger(answer) && Number.isInteger(answer / D.step), `a whole mean: ${D.values}`);
  const parts = D.values.join(' + ');
  const exp = W(`Add all the bars: ${parts} = ${whole}. Then share equally between ${n}: ${whole} ÷ ${n} = ${answer}.`, `Saskaiti visus stabiņus: ${parts} = ${whole}. Tad sadali vienādi ${n} daļās: ${whole} ÷ ${n} = ${answer}.`, `Сложи все столбики: ${parts} = ${whole}. Потом раздели поровну на ${n}: ${whole} ÷ ${n} = ${answer}.`);
  return spec(model('mean', D, {}), q, numbers(answer, wrong, D.step), exp, { steps: 2, ...o });
}
/** The total is given; one bar is hidden. */
export function missing(D, i, q, wrong, o = {}) {
  const whole = sum(D.values), answer = D.values[i], known = D.values.filter((_, n) => n !== i);
  const exp = W(`Take the bars you know from the total: ${whole} − ${known.join(' − ')} = ${answer}.`, `Atņem no kopskaita zināmos stabiņus: ${whole} − ${known.join(' − ')} = ${answer}.`, `Вычти из общего числа известные столбики: ${whole} − ${known.join(' − ')} = ${answer}.`);
  const note = W(`Total: ${whole}.`, `Kopā: ${whole}.`, `Всего: ${whole}.`);
  return spec(model('missing', D, { index: i, total: whole }, i, note), q, numbers(answer, wrong, D.step), exp, { steps: 2, ...o });
}
/** The mean is given; one bar is hidden. */
export function meanMissing(D, i, q, wrong, o = {}) {
  const whole = sum(D.values), n = D.values.length, average = whole / n, answer = D.values[i], known = D.values.filter((_, k) => k !== i);
  assert.ok(Number.isInteger(average), `a whole mean: ${D.values}`);
  assert.ok(answer <= Math.max(2 * average, ...known), `the hidden bar fits the chart: ${D.values}`);
  const exp = W(`The total must be ${n} × ${average} = ${whole}. Then ${whole} − ${known.join(' − ')} = ${answer}.`, `Kopskaitam jābūt ${n} × ${average} = ${whole}. Tad ${whole} − ${known.join(' − ')} = ${answer}.`, `Общее число должно быть ${n} × ${average} = ${whole}. Тогда ${whole} − ${known.join(' − ')} = ${answer}.`);
  const note = W(`Mean: ${average}.`, `Vidējais: ${average}.`, `Среднее: ${average}.`);
  // The tempting slip is to answer with the mean itself.
  const slips = [average, answer + D.step, answer + 2 * D.step].filter((v, k, all) => v !== answer && all.indexOf(v) === k).slice(0, 2);
  return spec(model('missing', D, { index: i, total: whole, mean: average }, i, note), q, numbers(answer, wrong ?? slips, D.step), exp, { steps: 2, ...o });
}
/** A story told in words. The first choice is the answer. */
export function words(q, list, exp, o = {}) {
  const choices = list.map(c => typeof c === 'object' ? c : num(c));
  assert.equal(new Set(choices.map(c => c.en)).size, 3, `three different answers for "${q.en}"`);
  return { q, list: choices, exp, rep: 'symbols', steps: 1, ...o };
}

// ---------- picture and tally charts ----------
const CHART = {
  rows: W('Picture chart', 'Attēlu diagramma', 'Диаграмма из картинок'),
  mixed: W('Row of pictures', 'Attēlu rinda', 'Ряд картинок'),
  tally: W('Tally chart', 'Svītriņu tabula', 'Таблица из палочек'),
};
export const SAME = W('Yes, the same', 'Jā, vienādi', 'Да, поровну');
/** A row: its name key, the thing drawn (not needed for tallies) and how many pictures or lines it has. */
export const row = (name, object, count) => ({ name: N[name], ...(object && { object }), count });
function picture(mode, task, rows, ask, { key, line } = {}) {
  assert.ok(rows.every(r => r.name && r.count >= 1 && r.count <= 12 && (mode === 'tally' || r.object)), 'countable rows');
  assert.ok(ask.every(i => rows[i]), 'the question asks about rows on the chart');
  assert.ok(key === undefined || key === 1 || key === 2);
  return { kind: 'pictograph', mode, task, rows, ask, ...(key && { key }), ...(line && { line }), label: CHART[mode] };
}
/** A picture chart, one row per name. */
export const rowChart = (task, rows, ask, o) => picture('rows', task, rows, ask, o);
/** A tally chart. */
export const tallyChart = (...rows) => picture('tally', 'count', rows, [0]);
/** One shuffled line: `order` spells the kinds with their positions in `kinds`, such as '01001'. */
export function mixedLine(task, kinds, order, ask) {
  const line = [...order].map(Number);
  const rows = kinds.map(([name, object], i) => row(name, object, line.filter(at => at === i).length));
  assert.equal(rows.reduce((total, r) => total + r.count, 0), line.length, `every picture has a kind: ${order}`);
  assert.ok(line.length <= 8, 'one line stays countable');
  return picture('mixed', task, rows, ask, { line });
}
/** What the chart's own numbers answer. */
function solve(m) {
  const asked = m.ask.map(i => m.rows[i].count), key = m.key ?? 1;
  if (m.task === 'count') return asked[0] * key;
  if (m.task === 'total') return sum(asked) * key;
  if (m.task === 'difference') return Math.abs(asked[0] - asked[1]) * key;
  if (m.task === 'match') {
    const found = m.rows.filter((r, i) => i !== m.ask[0] && r.count === asked[0]);
    assert.equal(found.length, 1, 'one row matches');
    return found[0].name;
  }
  if (asked[0] === asked[1]) return SAME;
  return m.rows[m.ask[asked[0] > asked[1] ? 0 : 1]].name;
}
/** A puzzle answered from a picture or tally chart. The answer is computed; `wrong` lists the other two choices. */
export function seen(model, q, wrong, exp, o = {}) {
  const solved = solve(model);
  const list = [solved, ...wrong].map(c => typeof c === 'object' ? c : num(c));
  assert.equal(new Set(list.map(c => c.en)).size, 3, `three different answers for "${q.en}"`);
  return { q, list, exp, model, rep: 'objects', steps: 1, ...o };
}

/** Several phrasings of one question. Each call hands out the next one, so repeated cards read differently. */
export const rot = (...variants) => { let n = 0; return () => variants[n++ % variants.length]; };
