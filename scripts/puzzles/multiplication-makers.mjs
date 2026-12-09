import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { W } from './addition-path.mjs';

/** Puzzle makers for the multiplication path. In every `list` of choices the first entry is the answer. */
const make = (type, q, exp, extra, o = {}) => ({ type, q, exp, rep: 'symbols', steps: 1, ...extra, ...o });
const product = text => text.split('×').reduce((value, part) => value * Number(part), 1);

// ---------- things the stories count ----------
// lvN: [one, many]; lvG: genitive plural; lvD: dative after "pa"; ruN: [one, few, many]; ruP: after "по".
const ITEMS = {
  mouse: { en: ['mouse', 'mice'], lvN: ['pele', 'peles'], lvG: 'peļu', lvD: ['pelei', 'pelēm'], ruN: ['мышка', 'мышки', 'мышек'], ruP: ['мышке', 'мышки', 'мышек'] },
  cookie: { en: ['cookie', 'cookies'], lvN: ['cepums', 'cepumi'], lvG: 'cepumu', lvD: ['cepumam', 'cepumiem'], ruN: ['печенье', 'печенья', 'печений'], ruP: ['печенью', 'печенья', 'печений'] },
  ball: { en: ['ball', 'balls'], lvN: ['bumba', 'bumbas'], lvG: 'bumbu', lvD: ['bumbai', 'bumbām'], ruN: ['мяч', 'мяча', 'мячей'], ruP: ['мячу', 'мяча', 'мячей'] },
  shell: { en: ['shell', 'shells'], lvN: ['gliemežvāks', 'gliemežvāki'], lvG: 'gliemežvāku', lvD: ['gliemežvākam', 'gliemežvākiem'], ruN: ['ракушка', 'ракушки', 'ракушек'], ruP: ['ракушке', 'ракушки', 'ракушек'] },
  book: { en: ['book', 'books'], lvN: ['grāmata', 'grāmatas'], lvG: 'grāmatu', lvD: ['grāmatai', 'grāmatām'], ruN: ['книга', 'книги', 'книг'], ruP: ['книге', 'книги', 'книг'] },
  plant: { en: ['flower', 'flowers'], lvN: ['puķe', 'puķes'], lvG: 'puķu', lvD: ['puķei', 'puķēm'], ruN: ['цветок', 'цветка', 'цветков'], ruP: ['цветку', 'цветка', 'цветков'] },
  coin: { en: ['coin', 'coins'], lvN: ['monēta', 'monētas'], lvG: 'monētu', lvD: ['monētai', 'monētām'], ruN: ['монета', 'монеты', 'монет'], ruP: ['монете', 'монеты', 'монет'] },
  star: { en: ['star', 'stars'], lvN: ['zvaigzne', 'zvaigznes'], lvG: 'zvaigžņu', lvD: ['zvaigznei', 'zvaigznēm'], ruN: ['звезда', 'звезды', 'звёзд'], ruP: ['звезде', 'звезды', 'звёзд'] },
  chair: { en: ['chair', 'chairs'], lvN: ['krēsls', 'krēsli'], lvG: 'krēslu', lvD: ['krēslam', 'krēsliem'], ruN: ['стул', 'стула', 'стульев'], ruP: ['стулу', 'стула', 'стульев'] },
};
// "N containers have …": Latvian [one, many] and Russian [one, many] in the locative.
const HOLDERS = {
  plate: { en: ['plate', 'plates'], lv: ['Uz', ['šķīvja', 'šķīvjiem']], ru: ['На', ['тарелке', 'тарелках']] },
  basket: { en: ['basket', 'baskets'], lv: ['', ['grozā', 'grozos']], ru: ['В', ['корзине', 'корзинах']] },
  box: { en: ['box', 'boxes'], lv: ['', ['kastē', 'kastēs']], ru: ['В', ['коробке', 'коробках']] },
  shelf: { en: ['shelf', 'shelves'], lv: ['', ['plauktā', 'plauktos']], ru: ['На', ['полке', 'полках']] },
  vase: { en: ['vase', 'vases'], lv: ['', ['vāzē', 'vāzēs']], ru: ['В', ['вазе', 'вазах']] },
  bag: { en: ['bag', 'bags'], lv: ['', ['maisiņā', 'maisiņos']], ru: ['В', ['мешочке', 'мешочках']] },
};
const enN = (o, n) => ITEMS[o].en[n === 1 ? 0 : 1];
const lvN = (o, n) => lvCount(n, ...ITEMS[o].lvN);
const lvD = (o, n) => lvCount(n, ...ITEMS[o].lvD);
const ruN = (o, n) => ruForm(n, ...ITEMS[o].ruN);
const ruP = (o, n) => ruForm(n, ...ITEMS[o].ruP);
const lvRows = n => lvCount(n, 'rinda', 'rindas');
const ruRows = n => ruForm(n, 'ряд', 'ряда', 'рядов');
const lvGroups = n => lvCount(n, 'grupa', 'grupas');
const ruGroups = n => ruForm(n, 'группа', 'группы', 'групп');

/** "3 plates have 2 cookies each." */
export function holds(holder, n, item, each) {
  const h = HOLDERS[holder], lvPlace = lvCount(n, ...h.lv[1]);
  return W(`${n} ${h.en[n === 1 ? 0 : 1]} ${n === 1 ? 'has' : 'have'} ${each} ${enN(item, each)}${n === 1 ? '' : ' each'}.`,
    `${h.lv[0] ? `${h.lv[0]} ` : ''}${n} ${lvPlace} ir ${n === 1 ? `${each} ${lvN(item, each)}` : `pa ${each} ${lvD(item, each)}`}.`,
    `${h.ru[0]} ${n} ${ruForm(n, h.ru[1][0], h.ru[1][1], h.ru[1][1])} ${n === 1 ? `${each} ${ruN(item, each)}` : `по ${each} ${ruP(item, each)}`}.`);
}
export const howMany = item => W(`How many ${ITEMS[item].en[1]}?`, `Cik ${ITEMS[item].lvG} kopā?`, `Сколько всего ${ITEMS[item].ruN[2]}?`);
export const rowsOf = (rows, item, columns) => W(`${rows} ${rows === 1 ? 'row' : 'rows'} of ${columns} ${enN(item, columns)}.`,
  `${rows} ${lvRows(rows)} pa ${columns} ${lvD(item, columns)}.`, `${rows} ${ruRows(rows)} по ${columns} ${ruP(item, columns)}.`);
export const groupsOf = (n, item, each) => W(`${n} groups of ${each} ${enN(item, each)}`,
  `${n} ${lvGroups(n)} pa ${each} ${lvD(item, each)}`, `${n} ${ruGroups(n)} по ${each} ${ruP(item, each)}`);
export const join = (...parts) => W(...['en', 'lv', 'ru'].map(lang => parts.map(p => p[lang]).join(' ')));
export const same = text => W(text, text, text);

// ---------- explanations ----------
export const countUp = (groups, each) => {
  const steps = Array.from({ length: groups }, (_, i) => each * (i + 1)).join(', ');
  const sum = groups === 1 ? `1 × ${each} = ${each}.` : `${Array(groups).fill(each).join(' + ')} = ${groups * each}.`;
  return W(`Count one group at a time: ${steps}. ${sum}`, `Skaiti grupu pēc grupas: ${steps}. ${sum}`, `Считай группу за группой: ${steps}. ${sum}`);
};
export const groupsMake = (groups, each) => W(`${groups} ${groups === 1 ? 'group' : 'groups'} of ${each} ${groups === 1 ? 'makes' : 'make'} ${groups * each}. ${groups} × ${each} = ${groups * each}.`,
  `${groups} ${lvGroups(groups)} pa ${each} kopā ir ${groups * each}. ${groups} × ${each} = ${groups * each}.`,
  `${groups} ${ruGroups(groups)} по ${each} ${ruForm(groups, 'даёт', 'дают', 'дают')} ${groups * each}. ${groups} × ${each} = ${groups * each}.`);
export const swapped = (a, b) => W(`Swapping the order keeps the total. ${a} × ${b} = ${a * b} and ${b} × ${a} = ${a * b}.`,
  `Mainot secību, kopskaits nemainās. ${a} × ${b} = ${a * b} un ${b} × ${a} = ${a * b}.`,
  `От перестановки общее число не меняется. ${a} × ${b} = ${a * b} и ${b} × ${a} = ${a * b}.`);
export const jumps = (from, step, answer) => {
  const size = Math.abs(step), work = `${from} ${step < 0 ? '−' : '+'} ${size} = ${answer}.`;
  return step < 0
    ? W(`Each jump goes back ${size}. The next jump from ${from} lands on ${answer}. ${work}`,
      `Katrs lēciens ir ${size} atpakaļ. Nākamais lēciens no ${from} nonāk pie ${answer}. ${work}`,
      `Каждый прыжок назад равен ${size}. Следующий прыжок от ${from} ведёт к ${answer}. ${work}`)
    : W(`Each jump is ${size}. The next jump from ${from} lands on ${answer}. ${work}`,
      `Katrs lēciens ir ${size}. Nākamais lēciens no ${from} nonāk pie ${answer}. ${work}`,
      `Каждый прыжок равен ${size}. Следующий прыжок от ${from} ведёт к ${answer}. ${work}`);
};
export const times = (a, b) => W(`${a} groups of ${b} make ${a * b}. ${a} × ${b} = ${a * b}.`,
  `${a} ${lvGroups(a)} pa ${b} kopā ir ${a * b}. ${a} × ${b} = ${a * b}.`, `${a} ${ruGroups(a)} по ${b} ${ruForm(a, 'даёт', 'дают', 'дают')} ${a * b}. ${a} × ${b} = ${a * b}.`);
/** a × b by splitting a into two easier parts. */
export const parts = (a, b, first) => {
  const rest = a - first, one = `${first} × ${b} = ${first * b}`, two = `${rest} × ${b} = ${rest * b}`;
  return W(`Split ${a} into ${first} and ${rest}. ${one} and ${two}, so ${a} × ${b} = ${a * b}.`,
    `Sadali ${a}: ${first} un ${rest}. ${one} un ${two}, tātad ${a} × ${b} = ${a * b}.`,
    `Разбей ${a} на ${first} и ${rest}. ${one} и ${two}, значит, ${a} × ${b} = ${a * b}.`);
};
export const nine = (b) => W(`Ten groups of ${b} are ${10 * b}. Take one group away. ${10 * b} − ${b} = ${9 * b}.`,
  `Desmit grupas pa ${b} ir ${10 * b}. Atņem vienu grupu. ${10 * b} − ${b} = ${9 * b}.`,
  `Десять групп по ${b} дают ${10 * b}. Убери одну группу. ${10 * b} − ${b} = ${9 * b}.`);
export const tensTimes = (a, b) => {
  const t = b / 10;
  return W(`${a} × ${t} = ${a * t}, so ${a} × ${b} is ${a * t} tens. ${a} × ${b} = ${a * b}.`,
    `${a} × ${t} = ${a * t}, tātad ${a} × ${b} ir ${a * t} ${lvCount(a * t, 'desmits', 'desmiti')}. ${a} × ${b} = ${a * b}.`,
    `${a} × ${t} = ${a * t}, значит, ${a} × ${b} — это ${a * t} ${ruForm(a * t, 'десяток', 'десятка', 'десятков')}. ${a} × ${b} = ${a * b}.`);
};
export const places = (a, factor) => {
  const moved = factor === 10 ? W('one place', 'par vienu vietu', 'на один разряд') : W('two places', 'par divām vietām', 'на два разряда');
  return W(`The digits of ${a} move ${moved.en} up. ${a} × ${factor} = ${a * factor}.`,
    `Skaitļa ${a} cipari pārbīdās ${moved.lv} augstāk. ${a} × ${factor} = ${a * factor}.`,
    `Цифры числа ${a} сдвигаются ${moved.ru} влево. ${a} × ${factor} = ${a * factor}.`);
};
export const family = (a, b) => W(`${a} × ${b} = ${a * b} belongs to the same family, so ${a * b} ÷ ${a} = ${b}.`,
  `${a} × ${b} = ${a * b} ir tās pašas saimes vienādība, tātad ${a * b} ÷ ${a} = ${b}.`,
  `${a} × ${b} = ${a * b} из той же семьи, значит, ${a * b} ÷ ${a} = ${b}.`);
export const hidden = (known, total) => {
  const x = total / known;
  return W(`${x} groups of ${known} make ${total}. ${total} ÷ ${known} = ${x}.`,
    `${x} ${lvGroups(x)} pa ${known} kopā ir ${total}. ${total} ÷ ${known} = ${x}.`,
    `${x} ${ruGroups(x)} по ${known} ${ruForm(x, 'даёт', 'дают', 'дают')} ${total}. ${total} ÷ ${known} = ${x}.`);
};
export const yesNo = (ok, a, b, claimed) => ok
  ? W(`Yes. ${a} × ${b} = ${a * b}.`, `Jā. ${a} × ${b} = ${a * b}.`, `Да. ${a} × ${b} = ${a * b}.`)
  : W(`No. ${a} × ${b} = ${a * b}, not ${claimed}.`, `Nē. ${a} × ${b} = ${a * b}, nevis ${claimed}.`, `Нет. ${a} × ${b} = ${a * b}, а не ${claimed}.`);

// ---------- puzzle makers ----------
export const mc = (q, list, exp, o) => make('multiple_choice', q, exp, { list: list.map(v => typeof v === 'number' ? String(v) : v) }, o);
/** The question's story drawn as rows: one row for each group. */
export const pic = (q, rows, columns, object, list, exp, o) =>
  mc(q, list, exp, { taskVisual: { kind: 'array', rows, columns, object }, rep: 'objects', ...o });
export const bal = (leftDisplay, rightValue, list, q, exp, o) => {
  const filled = leftDisplay.replace('?', list[0]);
  assert.equal(product(filled), rightValue, `balance ${leftDisplay}`);
  return make('balance', q, exp, { payload: { leftDisplay, rightValue }, list: list.map(String), rep: 'model' }, o);
};
export const claim = (statement, isTrue, q, exp, o) => make('true_false', q, exp, { payload: { statement }, isTrue }, o);
export const fix = (wrong, list, q, exp, o) => make('fix_mistake', q, exp, { payload: { wrongWork: [wrong] }, list }, o);
export const machine = (input, output, list, q, exp, o) => {
  const run = rule => rule[0] === '×' ? input * Number(rule.slice(1)) : rule[0] === '+' ? input + Number(rule.slice(1)) : rule[0] === '÷' ? input / Number(rule.slice(1)) : input - Number(rule.slice(1));
  assert.deepEqual(list.map(rule => run(rule) === output), [true, false, false], `machine ${input} → ${output}`);
  return make('function_machine', q, exp, { payload: { input, output }, list, rep: 'model' }, o);
};
/** The first option is the larger one; the path pass alternates the sides. */
export const compare = (bigger, smaller, q, exp, o) => make('compare', q, exp, { payload: { optionA: bigger, optionB: smaller } }, o);
export const next = (sequence, list, q, exp, o) => make('pattern_next', q, exp, { payload: { sequence }, list: list.map(String) }, o);
export const repair = (sequence, solution, spare, q, exp, o) => {
  const tiles = [spare[0], solution[1], solution[0], spare[1]];
  return make('repair_pattern', q, exp, { payload: { sequence, tiles, solution } }, o);
};
export { W };
