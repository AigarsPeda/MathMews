import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { russianOverrides } from './russian-content.mjs';

/**
 * The addition learning path (easy and medium), wave 1. One idea per lesson, small steps, repetition.
 * Every lesson keeps its eight path puzzles plus two path reviews, so saved ids stay valid.
 * Slot order: practice 1-4, boss 1-3 (the second one reviews the previous skill), challenge, review 1-2.
 * Russian is written here with ruForm, so every count agrees with its noun.
 */
export const W = (en, lv, ru) => ({ en, lv, ru });

// ---------- things the stories count ----------
// en: [one, many]; lvN/lvA: [one, many] for nominative/accusative; lvG: genitive plural;
// ruN/ruA: [one, few, many] for nominative/accusative; ruG: genitive plural.
export const OB = {
  ribbon: { en: ['ribbon', 'ribbons'], lvN: ['lente', 'lentes'], lvA: ['lenti', 'lentes'], lvG: 'lenšu', ruN: ['лента', 'ленты', 'лент'], ruA: ['ленту', 'ленты', 'лент'], ruG: 'лент' },
  star: { en: ['star', 'stars'], lvN: ['zvaigzne', 'zvaigznes'], lvA: ['zvaigzni', 'zvaigznes'], lvG: 'zvaigžņu', ruN: ['звезда', 'звезды', 'звёзд'], ruA: ['звезду', 'звезды', 'звёзд'], ruG: 'звёзд' },
  mouse: { en: ['toy mouse', 'toy mice'], lvN: ['rotaļu pele', 'rotaļu peles'], lvA: ['rotaļu peli', 'rotaļu peles'], lvG: 'rotaļu peļu', ruN: ['игрушечная мышка', 'игрушечные мышки', 'игрушечных мышек'], ruA: ['игрушечную мышку', 'игрушечные мышки', 'игрушечных мышек'], ruG: 'игрушечных мышек' },
  cookie: { en: ['cookie', 'cookies'], lvN: ['cepums', 'cepumi'], lvA: ['cepumu', 'cepumus'], lvG: 'cepumu', ruN: ['печенье', 'печенья', 'печений'], ruA: ['печенье', 'печенья', 'печений'], ruG: 'печений' },
  book: { en: ['book', 'books'], lvN: ['grāmata', 'grāmatas'], lvA: ['grāmatu', 'grāmatas'], lvG: 'grāmatu', ruN: ['книга', 'книги', 'книг'], ruA: ['книгу', 'книги', 'книг'], ruG: 'книг' },
  shell: { en: ['shell', 'shells'], lvN: ['gliemežvāks', 'gliemežvāki'], lvA: ['gliemežvāku', 'gliemežvākus'], lvG: 'gliemežvāku', ruN: ['ракушка', 'ракушки', 'ракушек'], ruA: ['ракушку', 'ракушки', 'ракушек'], ruG: 'ракушек' },
  leaf: { en: ['leaf', 'leaves'], lvN: ['lapa', 'lapas'], lvA: ['lapu', 'lapas'], lvG: 'lapu', ruN: ['листок', 'листка', 'листков'], ruA: ['листок', 'листка', 'листков'], ruG: 'листков' },
  ball: { en: ['ball', 'balls'], lvN: ['bumba', 'bumbas'], lvA: ['bumbu', 'bumbas'], lvG: 'bumbu', ruN: ['мяч', 'мяча', 'мячей'], ruA: ['мяч', 'мяча', 'мячей'], ruG: 'мячей' },
  coin: { en: ['coin', 'coins'], lvN: ['monēta', 'monētas'], lvA: ['monētu', 'monētas'], lvG: 'monētu', ruN: ['монета', 'монеты', 'монет'], ruA: ['монету', 'монеты', 'монет'], ruG: 'монет' },
  plant: { en: ['flower', 'flowers'], lvN: ['puķe', 'puķes'], lvA: ['puķi', 'puķes'], lvG: 'puķu', ruN: ['цветок', 'цветка', 'цветков'], ruA: ['цветок', 'цветка', 'цветков'], ruG: 'цветков' },
  parcel: { en: ['parcel', 'parcels'], lvN: ['paciņa', 'paciņas'], lvA: ['paciņu', 'paciņas'], lvG: 'paciņu', ruN: ['посылка', 'посылки', 'посылок'], ruA: ['посылку', 'посылки', 'посылок'], ruG: 'посылок' },
};
export const en = (o, n) => OB[o].en[n === 1 ? 0 : 1];
export const lvN = (o, n) => lvCount(n, ...OB[o].lvN);
export const lvA = (o, n) => lvCount(n, ...OB[o].lvA);
export const ruN = (o, n) => ruForm(n, ...OB[o].ruN);
export const ruA = (o, n) => ruForm(n, ...OB[o].ruA);

// ---------- hints: one technique per skill, never an answer ----------
const HINT = {
  join: W('Put the two groups together and count all the objects. Touch each one only once.',
    'Saliec abas grupas kopā un saskaiti visus priekšmetus. Katru aiztiec tikai vienu reizi.',
    'Сложи обе группы вместе и посчитай все предметы. Каждый считай только один раз.'),
  ten: W('Join the two groups. Count the first group, then keep counting for the second one.',
    'Apvieno abas grupas. Saskaiti pirmo grupu un turpini skaitīt otro.',
    'Объедини две группы. Посчитай первую группу и продолжай считать вторую.'),
  countOn: W('Start at the first number. Hop forward as many steps as the second number says, and count each hop.',
    'Sāc no pirmā skaitļa. Lec uz priekšu tik soļu, cik norāda otrais skaitlis, un skaiti katru lēcienu.',
    'Начни с первого числа. Прыгай вперёд на столько шагов, сколько показывает второе число, и считай каждый прыжок.'),
  makeTen: W('Fill up to ten first. Take what you need from the second group to reach ten, then add what is left.',
    'Vispirms aizpildi līdz desmit. No otrās grupas paņem tik, cik vajag līdz desmit, un pieskaiti atlikušo.',
    'Сначала дополни до десяти. Возьми из второй группы столько, сколько нужно до десяти, и прибавь остаток.'),
  missing: W('Start at the number you have and count up to the total. The steps you count are the part that is missing.',
    'Sāc ar skaitli, kas tev ir, un skaiti uz augšu līdz kopsummai. Saskaitītie soļi ir trūkstošā daļa.',
    'Начни с числа, которое у тебя есть, и считай вверх до общего числа. Сколько шагов насчитал, столько и не хватает.'),
  pairs: W('Pick one tile and ask what is missing to reach the target. Look for that number on the other tiles.',
    'Izvēlies vienu kartīti un aprēķini, cik vēl trūkst līdz mērķim. Meklē šo skaitli starp pārējām kartītēm.',
    'Возьми одну плитку и найди, сколько не хватает до цели. Поищи это число среди остальных плиток.'),
  allPairs: W('Try each tile in turn and find its partner. More than one pair can work.',
    'Izmēģini katru kartīti pēc kārtas un atrodi tās pāri. Var derēt vairāk nekā viens pāris.',
    'Пробуй плитки по очереди и ищи пару для каждой. Подойти может больше одной пары.'),
  check: W('Count on from the first number and see where you land. If you land on the total, the sum is right.',
    'Skaiti no pirmā skaitļa uz priekšu un paskaties, kur nonāc. Ja nonāc pie kopsummas, summa ir pareiza.',
    'Считай вперёд от первого числа и смотри, где окажешься. Если попал в общее число, сумма верная.'),
  equationEasy: W('Take the same amount off both sides of the balance until the box is on its own.',
    'Noņem vienādu daudzumu no abām svaru pusēm, līdz rūtiņa paliek viena.',
    'Убирай одинаковое количество с обеих сторон весов, пока квадратик не останется один.'),
  story: W('Find the two amounts in the story, then join them. Start with the bigger one and count on.',
    'Atrodi stāstā abus daudzumus un apvieno tos. Sāc ar lielāko un skaiti tālāk.',
    'Найди в истории оба количества и сложи их. Начни с большего и считай дальше.'),
  tens: W('Add the tens to the tens and the ones to the ones. Then put the two answers together.',
    'Pieskaiti desmitus pie desmitiem un vienus pie vieniem. Tad apvieno abas atbildes.',
    'Сложи десятки с десятками, а единицы с единицами. Потом объедини оба ответа.'),
  cross: W('Fill the next ten first. See how many ones it needs, then add the rest.',
    'Vispirms aizpildi nākamo desmitu. Paskaties, cik vienu tam vajag, un pieskaiti pārējo.',
    'Сначала дополни до следующего десятка. Посмотри, сколько единиц для этого нужно, и прибавь остаток.'),
  regroup: W('Add the ones first. If they make ten or more, trade ten ones for a new ten. Then add the tens.',
    'Vispirms saskaiti vienus. Ja sanāk desmit vai vairāk, nomaini desmit vienus pret jaunu desmitu. Tad saskaiti desmitus.',
    'Сначала сложи единицы. Если получилось десять или больше, обменяй десять единиц на новый десяток. Потом сложи десятки.'),
  parts: W('Split the second number into tens and ones. Add the tens first, then the ones.',
    'Sadali otro skaitli desmitos un vienos. Vispirms pieskaiti desmitus, tad vienus.',
    'Раздели второе число на десятки и единицы. Сначала прибавь десятки, потом единицы.'),
  missingBig: W('Count up from the number you have to the next ten, then on to the total. Add the two steps.',
    'Skaiti uz augšu no skaitļa, kas tev ir, līdz nākamajam desmitam un tālāk līdz kopsummai. Saskaiti abus soļus.',
    'Считай вверх от своего числа до следующего десятка, а потом до общего числа. Сложи оба шага.'),
  checkBig: W('Check the ones first. If they make ten or more, a new ten must be added to the tens.',
    'Vispirms pārbaudi vienus. Ja sanāk desmit vai vairāk, desmitiem jāpieskaita jauns desmits.',
    'Сначала проверь единицы. Если их десять или больше, к десяткам нужно прибавить новый десяток.'),
  equationBig: W('Do the same thing to both sides. Take away the added number from both sides until x is alone.',
    'Dari vienu un to pašu abās pusēs. Atņem pieskaitāmo abās pusēs, līdz x paliek viens.',
    'Делай одно и то же с обеими сторонами. Вычитай прибавленное число с обеих сторон, пока x не останется один.'),
  storyBig: W('Find the numbers in the story and add them. Split them into tens and ones if that helps.',
    'Atrodi stāstā skaitļus un saskaiti tos. Ja tā ir ērtāk, sadali tos desmitos un vienos.',
    'Найди в истории числа и сложи их. Если так удобнее, раздели их на десятки и единицы.'),
  mixBig: W('Pick the method that fits: split into tens and ones, fill the next ten, or count up to the total.',
    'Izvēlies piemērotu paņēmienu: sadali desmitos un vienos, aizpildi nākamo desmitu vai skaiti uz augšu līdz kopsummai.',
    'Выбери подходящий способ: раздели на десятки и единицы, дополни до следующего десятка или считай вверх до общего числа.'),
};

// ---------- puzzle makers ----------
export const choicesNear = (answer, others) => [answer, ...others].map(String);
const eq = (a, b, s) => `${a} + ${b} = ${s}`;
const sumExp = (a, b) => W(`${a} and ${b} more make ${a + b}. ${eq(a, b, a + b)}.`, `${a} un vēl ${b} kopā ir ${a + b}. ${eq(a, b, a + b)}.`, `${a} и ещё ${b} вместе дают ${a + b}. ${eq(a, b, a + b)}.`);

/** Total unknown, shown as two groups of objects. */
const FAMILY = {
  find: (a, b, o) => W(`The cat has ${a} ${en(o, a)}. It finds ${b} more. How many now?`,
    `Kaķim ir ${a} ${lvN(o, a)}. Tas atrod vēl ${b}. Cik tagad?`, `У кота ${a} ${ruN(o, a)}. Он находит ещё ${b}. Сколько теперь?`),
  give: (a, b, o) => W(`Anna has ${a} ${en(o, a)}. Max gives her ${b} more. How many now?`,
    `Annai ir ${a} ${lvN(o, a)}. Makss iedod viņai vēl ${b}. Cik tagad?`, `У Анны ${a} ${ruN(o, a)}. Макс даёт ей ещё ${b}. Сколько теперь?`),
  two: (a, b, o) => W(`Anna has ${a} ${en(o, a)}. Max has ${b}. How many in all?`,
    `Annai ir ${a} ${lvN(o, a)}. Maksam ir ${b}. Cik kopā?`, `У Анны ${a} ${ruN(o, a)}. У Макса ${b}. Сколько всего?`),
};
const togetherExp = (a, b) => W(`${a} and ${b} make ${a + b}. ${eq(a, b, a + b)}.`, `${a} un ${b} kopā ir ${a + b}. ${eq(a, b, a + b)}.`, `${a} и ${b} вместе дают ${a + b}. ${eq(a, b, a + b)}.`);
function joinTotal(family, a, b, o, explanation = family === 'two' ? togetherExp(a, b) : sumExp(a, b), hint = HINT.join, extra = {}) {
  const s = a + b;
  assert.ok(s <= 20);
  return { type: 'multiple_choice', topic: 'addition', q: FAMILY[family](a, b, o), hint, exp: explanation,
    choices: choicesNear(s, [s + 1, s - 1]), correctIndex: 0, taskVisual: { kind: 'join', left: a, right: b, object: o },
    rep: 'objects', steps: 1, ...extra };
}
const makeTenExp = (a, b) => {
  const t = 10 - a, r = b - t, s = a + b;
  assert.ok(t >= 1 && r >= 0);
  return r === 0
    ? W(`${a} needs ${t} more to make ten. ${eq(a, b, 10)}.`, `Līdz desmit no ${a} trūkst ${t}. ${eq(a, b, 10)}.`, `От ${a} до десяти не хватает ${t}. ${eq(a, b, 10)}.`)
    : W(`${a} needs ${t} to make ten, with ${r} left over. 10 + ${r} = ${s}, so ${a} + ${b} = ${s}.`, `Līdz desmit no ${a} trūkst ${t}, un pāri paliek ${r}. 10 + ${r} = ${s}, tātad ${a} + ${b} = ${s}.`,
      `От ${a} до десяти не хватает ${t}, и остаётся ещё ${r}. 10 + ${r} = ${s}, значит, ${a} + ${b} = ${s}.`);
};
const countOnExp = (a, b) => {
  const hops = Array.from({ length: b }, (_, i) => a + i + 1).join(', ');
  return W(`Start at ${a} and hop ${b}: ${hops}. ${eq(a, b, a + b)}.`, `Sāc no ${a} un lec ${b}: ${hops}. ${eq(a, b, a + b)}.`, `Начни с ${a} и прыгни на ${b}: ${hops}. ${eq(a, b, a + b)}.`);
};
function countOn(a, b, hint = HINT.countOn, min = 0) {
  return { type: 'number_line', topic: 'addition', hint, exp: countOnExp(a, b),
    q: W(`The cat hops ${b} forward from ${a}. Where does it land?`, `Kaķis lec ${b} ${lvCount(b, 'soli', 'soļus')} uz priekšu no ${a}. Kur tas nonāk?`, `От ${a} кот прыгает вперёд на ${b}. Где он окажется?`),
    payload: { start: a, jump: b, min, max: Math.max(10, a + b + 1), correctValue: a + b }, rep: 'number-line', steps: 1 };
}
const NEED = {
  cat: (t, h, o) => W(`The cat needs ${t} ${en(o, t)}. It has ${h}. How many more?`, `Kaķim vajag ${t} ${lvA(o, t)}. Tam ir ${h}. Cik vēl vajag?`, `Коту нужно ${t} ${ruA(o, t)}. У него есть ${h}. Сколько ещё нужно?`),
  anna: (t, h, o) => W(`Anna needs ${t} ${en(o, t)}. She has ${h}. How many more?`, `Annai vajag ${t} ${lvA(o, t)}. Viņai ir ${h}. Cik vēl vajag?`, `Анне нужно ${t} ${ruA(o, t)}. У неё есть ${h}. Сколько ещё нужно?`),
  max: (t, h, o) => W(`Max needs ${t} ${en(o, t)}. He has ${h}. How many more?`, `Maksam vajag ${t} ${lvA(o, t)}. Viņam ir ${h}. Cik vēl vajag?`, `Максу нужно ${t} ${ruA(o, t)}. У него есть ${h}. Сколько ещё нужно?`),
};
const missingExp = (h, t) => W(`Count up from ${h} to ${t}: that is ${t - h} more. ${eq(h, t - h, t)}.`, `Skaiti no ${h} līdz ${t}: tas ir vēl ${t - h}. ${eq(h, t - h, t)}.`, `Посчитай от ${h} до ${t}: нужно ещё ${t - h}. ${eq(h, t - h, t)}.`);
function missingStory(who, t, h, o) {
  const x = t - h;
  return { type: 'multiple_choice', topic: 'addition', q: NEED[who](t, h, o), hint: HINT.missing, exp: missingExp(h, t),
    choices: choicesNear(x, [x + 1, Math.max(0, x - 1) === x ? x + 2 : x - 1]), correctIndex: 0, rep: 'symbols', steps: 1,
    taskVisual: { kind: 'make_up', have: h, target: t, object: o } };
}
function missingBalance(a, t, hint, exp = missingExp(a, t)) {
  const x = t - a;
  return { type: 'balance', topic: 'equality', q: W(`${a} + ? = ${t}. Which number is hiding?`, `${a} + ? = ${t}. Kurš skaitlis ir paslēpies?`, `${a} + ? = ${t}. Какое число спряталось?`),
    hint, exp, payload: { leftDisplay: `${a} + ?`, rightValue: t, choices: choicesNear(x, [x + 1, x > 1 ? x - 1 : x + 2]) }, correctIndex: 0, rep: 'symbols', steps: 1 };
}
function pairSum(target, tiles, hint = HINT.pairs, steps = 1) {
  const hits = [];
  tiles.forEach((p, i) => tiles.forEach((q, j) => { if (i < j && p + q === target) hits.push([i, j]); }));
  assert.equal(hits.length, 1, `pair_sum ${target} needs exactly one pair in ${tiles}`);
  const [i, j] = hits[0], p = tiles[i], q = tiles[j];
  return { type: 'pair_sum', topic: 'mental_math', hint,
    q: W(`Pick two tiles that make ${target}.`, `Izvēlies divas kartītes, kuru summa ir ${target}.`, `Выбери две плитки, которые вместе дают ${target}.`),
    exp: W(`${p} and ${q} make ${target}. ${eq(p, q, target)}.`, `${p} un ${q} kopā ir ${target}. ${eq(p, q, target)}.`, `${p} и ${q} вместе дают ${target}. ${eq(p, q, target)}.`),
    payload: { numbers: tiles, target, correctIndices: [i, j] }, rep: 'symbols', steps };
}
function allPairs(target, tiles, steps = 1) {
  const pairs = [];
  tiles.forEach((p, i) => tiles.forEach((q, j) => { if (i < j && p + q === target) pairs.push([p, q]); }));
  assert.ok(pairs.length >= 2);
  const line = (p, q) => eq(p, q, target);
  return { type: 'find_all_pairs', topic: 'addition', hint: HINT.allPairs, helpTemplate: 'all_pairs',
    q: W(`Find every pair that makes ${target}.`, `Atrodi visus pārus, kuru summa ir ${target}.`, `Найди все пары, которые дают ${target}.`),
    exp: W(pairs.map(([p, q]) => `${line(p, q)}.`).join(' '), pairs.map(([p, q]) => `${line(p, q)}.`).join(' '), pairs.map(([p, q]) => `${line(p, q)}.`).join(' ')),
    payload: { numbers: tiles, target }, rep: 'symbols', steps };
}
function trueFalse(who, a, b, claimed, hint = HINT.check) {
  const s = a + b, ok = claimed === s;
  const name = { anna: ['Anna', 'Anna', 'Анна'], minka: ['Minka', 'Minka', 'Минка'], max: ['Max', 'Makss', 'Макс'] }[who];
  const verb = { anna: ['added', 'saskaitīja', 'сложила'], minka: ['added', 'saskaitīja', 'сложила'], max: ['added', 'saskaitīja', 'сложил'] }[who];
  const her = who === 'max' ? ['his', 'viņa', 'Его'] : ['her', 'viņas', 'Её'];
  return { type: 'true_false', topic: 'addition', isTrue: ok, hint,
    q: W(`${name[0]} ${verb[0]} ${a} and ${b}. Is ${her[0]} answer right?`, `${name[1]} ${verb[1]} ${a} un ${b}. Vai ${her[1]} atbilde ir pareiza?`, `${name[2]} ${verb[2]} ${a} и ${b}. ${her[2]} ответ верный?`),
    exp: ok ? W(`Yes. ${a} and ${b} make ${s}. ${eq(a, b, s)}.`, `Jā. ${a} un ${b} kopā ir ${s}. ${eq(a, b, s)}.`, `Да. ${a} и ${b} вместе дают ${s}. ${eq(a, b, s)}.`)
      : W(`No. ${a} and ${b} make ${s}, not ${claimed}. ${eq(a, b, s)}.`, `Nē. ${a} un ${b} kopā ir ${s}, nevis ${claimed}. ${eq(a, b, s)}.`, `Нет. ${a} и ${b} вместе дают ${s}, а не ${claimed}. ${eq(a, b, s)}.`),
    payload: { statement: eq(a, b, claimed) }, rep: 'symbols', steps: 1 };
}
function fixSum(a, b, wrong, hint = HINT.check) {
  const s = a + b;
  assert.notEqual(wrong, s);
  const others = [s + 2, s - 2, s + 3].filter(n => n !== wrong && n !== s && n >= 0);
  return { type: 'fix_mistake', topic: 'addition', hint,
    q: W(`Minka got ${a} + ${b} wrong. Which sum is right?`, `Minka nepareizi saskaitīja ${a} un ${b}. Kura summa ir pareiza?`, `Минка неверно сложила ${a} и ${b}. Какая сумма верная?`),
    exp: W(`${a} and ${b} make ${s}, not ${wrong}. ${eq(a, b, s)}.`, `${a} un ${b} kopā ir ${s}, nevis ${wrong}. ${eq(a, b, s)}.`, `${a} и ${b} вместе дают ${s}, а не ${wrong}. ${eq(a, b, s)}.`),
    payload: { wrongWork: [eq(a, b, wrong)], choices: [eq(a, b, s), eq(a, b, others[0]), eq(a, b, others[1])] }, correctIndex: 0, rep: 'symbols', steps: 1 };
}
/** Short symbolic story with no picture, sums to 20. */
const STORY = {
  pages: (a, b) => W(`A shelf has ${a} books. Anna adds ${b}. How many books?`, `Plauktā ir ${a} ${lvCount(a, 'grāmata', 'grāmatas')}. Anna pieliek ${b}. Cik grāmatu kopā?`, `На полке ${a} ${ruForm(a, 'книга', 'книги', 'книг')}. Анна добавляет ${b}. Сколько книг всего?`),
  bus: (a, b) => W(`${a} children ride the bus. ${b} more get on. How many now?`, `Autobusā ir ${a} ${lvCount(a, 'bērns', 'bērni')}. Iekāpj vēl ${b}. Cik tagad?`, `В автобусе ${a} ${ruForm(a, 'ребёнок', 'ребёнка', 'детей')}. Заходят ещё ${b}. Сколько теперь?`),
  coins: (a, b) => W(`Max has ${a} coins. Anna gives him ${b}. How many coins now?`, `Maksam ir ${a} ${lvCount(a, 'monēta', 'monētas')}. Anna iedod vēl ${b}. Cik monētu tagad?`, `У Макса ${a} ${ruForm(a, 'монета', 'монеты', 'монет')}. Анна даёт ему ещё ${b}. Сколько монет теперь?`),
  balls: (a, b) => W(`There are ${a} red balls and ${b} blue balls. How many balls?`, `Ir ${a} sarkanas bumbas un ${b} zilas bumbas. Cik bumbu kopā?`, `Красных мячей ${a}, а синих ${b}. Сколько всего мячей?`),
};
const STORY_OBJECT = { pages: 'book', bus: 'guest', coins: 'coin', balls: 'ball' };
function storyTotal(kind, a, b, hint = HINT.story, extra = {}) {
  const s = a + b;
  return { type: 'multiple_choice', topic: 'addition', q: STORY[kind](a, b), hint, exp: kind === 'balls' ? togetherExp(a, b) : sumExp(a, b), choices: choicesNear(s, [s + 1, s - 1]), correctIndex: 0, rep: 'symbols', steps: 1,
    taskVisual: { kind: 'join', left: a, right: b, object: STORY_OBJECT[kind] }, ...extra };
}
function threeAddends(a, b, c) {
  const s = a + b + c;
  return { type: 'multiple_choice', topic: 'addition', hint: HINT.story,
    q: W(`Anna has ${a} shells. Max adds ${b}, then ${c}. How many now?`, `Annai ir ${a} ${lvCount(a, 'gliemežvāks', 'gliemežvāki')}. Makss pieliek ${b}, tad vēl ${c}. Cik tagad?`, `У Анны ${a} ${ruForm(a, 'ракушка', 'ракушки', 'ракушек')}. Макс добавляет ${b}, потом ещё ${c}. Сколько теперь?`),
    exp: W(`${a} and ${b} make ${a + b}, and ${c} more make ${s}. ${a} + ${b} + ${c} = ${s}.`, `${a} un ${b} ir ${a + b}, un vēl ${c} ir ${s}. ${a} + ${b} + ${c} = ${s}.`, `${a} и ${b} дают ${a + b}, а с ещё ${c} получается ${s}. ${a} + ${b} + ${c} = ${s}.`),
    choices: choicesNear(s, [s + 1, s - 1]), correctIndex: 0, rep: 'symbols', steps: 2 };
}

// ---------- medium makers ----------
const tens = n => Math.floor(n / 10), ones = n => n % 10;
/** Tens only is one step. Ones that cross a ten, or a second two-digit number, make two. */
const addSteps = (a, b) => b % 10 === 0 ? 1 : b >= 10 || ones(a) + ones(b) >= 10 ? 2 : 1;
const placeExp = (a, b) => {
  const s = a + b, o = ones(a) + ones(b), ta = tens(a), tb = tens(b);
  if (b < 10) return crossExp(a, b);
  if (ones(a) === 0 && ones(b) === 0) {
    return W(`${ta} tens and ${tb} tens make ${ta + tb} tens. ${eq(a, b, s)}.`, `${ta} ${lvCount(ta, 'desmits', 'desmiti')} un ${tb} ${lvCount(tb, 'desmits', 'desmiti')} ir ${ta + tb} ${lvCount(ta + tb, 'desmits', 'desmiti')}. ${eq(a, b, s)}.`,
      `${ta} ${ruForm(ta, 'десяток', 'десятка', 'десятков')} и ${tb} ${ruForm(tb, 'десяток', 'десятка', 'десятков')} дают ${ta + tb} ${ruForm(ta + tb, 'десяток', 'десятка', 'десятков')}. ${eq(a, b, s)}.`);
  }
  if (o < 10) return W(`Add the tens: ${ta} + ${tb} = ${ta + tb}. Add the ones: ${ones(a)} + ${ones(b)} = ${o}. ${eq(a, b, s)}.`,
    `Saskaiti desmitus: ${ta} + ${tb} = ${ta + tb}. Saskaiti vienus: ${ones(a)} + ${ones(b)} = ${o}. ${eq(a, b, s)}.`,
    `Сложи десятки: ${ta} + ${tb} = ${ta + tb}. Сложи единицы: ${ones(a)} + ${ones(b)} = ${o}. ${eq(a, b, s)}.`);
  const left = o - 10;
  return W(`The ones make ${o}. 10 of them become a new ten${left ? `, with ${left} left over` : ''}. Tens: ${ta} + ${tb} + 1 = ${ta + tb + 1}. ${eq(a, b, s)}.`,
    `Vieni dod ${o}. 10 no tiem kļūst par jaunu desmitu${left ? `, un ${left} paliek` : ''}. Desmiti: ${ta} + ${tb} + 1 = ${ta + tb + 1}. ${eq(a, b, s)}.`,
    `Единицы дают ${o}. 10 из них становятся новым десятком${left ? `, и остаётся ${left}` : ''}. Десятки: ${ta} + ${tb} + 1 = ${ta + tb + 1}. ${eq(a, b, s)}.`);
};
// Wave 14: a one-line situation above the place-value board; the equation stays, and review cards keep the bare drill.
const PLACE_ADD_STORY = {
  '20+30': ['Anna has 20 beads and buys 30 more.', 'Annai ir 20 krelles, un viņa nopērk vēl 30.', 'У Анны 20 бусин, она покупает ещё 30.'],
  '23+14': ['Max has 23 stickers. A friend gives him 14 more.', 'Maksam ir 23 uzlīmes. Draugs viņam iedod vēl 14.', 'У Макса 23 наклейки. Друг дарит ему ещё 14.'],
  '24+17': ['The cat stacks 24 blocks, then 17 more.', 'Kaķis sakrauj 24 klucīšus un tad vēl 17.', 'Кот ставит 24 кубика, а потом ещё 17.'],
  '27+15': ['Anna read 27 pages yesterday and 15 today.', 'Anna vakar izlasīja 27 lappuses, šodien 15.', 'Вчера Анна прочитала 27 страниц, сегодня 15.'],
  '36+28': ['Max finds 36 shells on Monday and 28 on Tuesday.', 'Makss pirmdien atrod 36 gliemežvākus, otrdien 28.', 'Макс находит 36 ракушек в понедельник и 28 во вторник.'],
  '48+26': ['The cat counts 48 birds in the morning and 26 in the evening.', 'Kaķis no rīta saskaita 48 putnus, vakarā 26.', 'Утром кот насчитал 48 птиц, вечером 26.'],
  '36+4': ['Anna has 36 buttons. She finds 4 more.', 'Annai ir 36 pogas. Viņa atrod vēl 4.', 'У Анны 36 пуговиц. Она находит ещё 4.'],
  '38+5': ['The cat has 38 treats and gets 5 more.', 'Kaķim ir 38 gardumi, un tas dabū vēl 5.', 'У кота 38 лакомств, и он получает ещё 5.'],
};
function placeAdd(a, b, hint, guided = true) {
  const story = PLACE_ADD_STORY[`${a}+${b}`];
  // No-break spaces keep the equation on one line under the story.
  const eqLine = `${a}\u00a0+\u00a0${b}\u00a0=\u00a0?`;
  const q = story ? W(`${story[0]} ${eqLine}`, `${story[1]} ${eqLine}`, `${story[2]} ${eqLine}`) : W(`${a} + ${b} = ?`, `${a} + ${b} = ?`, `${a} + ${b} = ?`);
  return { type: 'place_value', topic: 'addition', hint, helpTemplate: 'base_ten_add', q,
    exp: placeExp(a, b), payload: { mode: 'add', start: a, operand: b, guided }, rep: 'objects', steps: addSteps(a, b) };
}
function placeBuild(n) {
  return { type: 'place_value', topic: 'addition', hint: HINT.tens, helpTemplate: 'base_ten_build',
    q: W(`Build ${n} with tens and ones.`, `Izveido ${n} ar desmitiem un vieniem.`, `Собери ${n} из десятков и единиц.`),
    exp: W(`${tens(n)} tens and ${ones(n)} ones make ${n}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`, `${tens(n)} ${lvCount(tens(n), 'desmits', 'desmiti')} un ${ones(n)} ${lvCount(ones(n), 'viens', 'vieni')} ir ${n}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`,
      `${tens(n)} ${ruForm(tens(n), 'десяток', 'десятка', 'десятков')} и ${ones(n)} ${ruForm(ones(n), 'единица', 'единицы', 'единиц')} дают ${n}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`),
    payload: { mode: 'build', start: n, guided: true }, rep: 'objects', steps: 1 };
}
function placeBundle(n) {
  return { type: 'place_value', topic: 'addition', hint: HINT.tens, helpTemplate: 'base_ten_bundle',
    q: W('Exchange 10 ones for 1 ten.', 'Nomaini 10 vienus pret 1 desmitu.', 'Обменяй 10 единиц на 1 десяток.'),
    exp: W(`10 ones make 1 ten, so ${n} is ${tens(n)} tens and ${ones(n)} ones. ${tens(n)} × 10 + ${ones(n)} = ${n}.`, `10 vieni ir 1 desmits, tāpēc ${n} ir ${tens(n)} desmiti un ${ones(n)} vieni. ${tens(n)} × 10 + ${ones(n)} = ${n}.`,
      `10 единиц дают 1 десяток, поэтому ${n} состоит из ${tens(n)} ${ruForm(tens(n), 'десятка', 'десятков', 'десятков')} и ${ones(n)} ${ruForm(ones(n), 'единицы', 'единиц', 'единиц')}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`),
    payload: { mode: 'bundle', start: n, guided: true }, rep: 'objects', steps: 1 };
}
const MSTORY = {
  give: (a, b, o) => W(`Anna has ${a} ${en(o, a)}. Max gives her ${b} more. How many does she have now?`, `Annai ir ${a} ${lvN(o, a)}. Makss iedod viņai vēl ${b}. Cik viņai tagad ir?`, `У Анны ${a} ${ruN(o, a)}. Макс даёт ей ещё ${b}. Сколько у неё теперь?`),
  boxes: (a, b, o) => W(`One box holds ${a} ${en(o, a)} and another holds ${b}. How many ${OB[o].en[1]} is that?`, `Vienā kastē ir ${a} ${lvN(o, a)}, otrā ir ${b}. Cik ${OB[o].lvG} ir kopā?`, `В одной коробке ${a} ${ruN(o, a)}, в другой ${b}. Сколько ${OB[o].ruG} всего?`),
  minka: (a, b, o) => W(`Minka collects ${a} ${en(o, a)} in the morning and ${b} in the afternoon. How many is that in all?`, `Minka no rīta savāc ${a} ${lvA(o, a)} un pēcpusdienā vēl ${b}. Cik tas ir kopā?`, `Минка собрала утром ${a} ${ruA(o, a)}, а днём ещё ${b}. Сколько всего?`),
  sell: (a, b, o) => W(`Max sells ${a} ${en(o, a)} in the morning and ${b} in the afternoon. How many is that in all?`, `Makss no rīta pārdod ${a} ${lvA(o, a)} un pēcpusdienā vēl ${b}. Cik tas ir kopā?`, `Макс продал утром ${a} ${ruA(o, a)}, а днём ещё ${b}. Сколько всего?`),
};
function mStory(kind, a, b, o, hint, exp = sumExp(a, b), extra = {}) {
  const s = a + b, carry = ones(a) + ones(b) >= 10;
  return { type: 'multiple_choice', topic: 'addition', q: MSTORY[kind](a, b, o), hint, exp,
    choices: choicesNear(s, carry ? [s - 10, s + 1] : [s + 10, s - 1]), correctIndex: 0, rep: 'symbols', steps: addSteps(a, b), ...extra };
}
/** Plain sum asked in a short sentence. */
function mSum(a, b, hint, exp, steps) {
  const s = a + b, carry = ones(a) + ones(b) >= 10;
  steps ??= addSteps(a, b);
  return { type: 'multiple_choice', topic: 'addition', hint,
    q: W(`What is ${a} + ${b}?`, `Cik ir ${a} + ${b}?`, `Сколько будет ${a} + ${b}?`), exp,
    choices: choicesNear(s, carry ? [s - 10, s + 1] : [s + 10, s - 1]), correctIndex: 0, rep: 'symbols', steps };
}
const crossExp = (a, b) => {
  const t = 10 - ones(a), r = b - t, up = a + t, s = a + b;
  return r === 0 ? W(`${a} needs ${t} to reach ${up}. ${eq(a, b, s)}.`, `Līdz ${up} no ${a} trūkst ${t}. ${eq(a, b, s)}.`, `От ${a} до ${up} не хватает ${t}. ${eq(a, b, s)}.`)
    : W(`${a} needs ${t} to reach ${up}, and ${r} is left. ${up} + ${r} = ${s}, so ${eq(a, b, s)}.`, `Līdz ${up} no ${a} trūkst ${t}, un pāri paliek ${r}. ${up} + ${r} = ${s}, tātad ${eq(a, b, s)}.`,
      `От ${a} до ${up} не хватает ${t}, и остаётся ещё ${r}. ${up} + ${r} = ${s}, значит, ${eq(a, b, s)}.`);
};
const partsExp = (a, b) => {
  const t = tens(b) * 10, o = ones(b), mid = a + t, s = a + b;
  return o === 0 ? W(`Add ${t} to ${a}. ${eq(a, b, s)}.`, `Pieskaiti ${t} pie ${a}. ${eq(a, b, s)}.`, `Прибавь ${t} к ${a}. ${eq(a, b, s)}.`)
    : W(`First add ${t}: ${a} + ${t} = ${mid}. Then add ${o}: ${mid} + ${o} = ${s}. So ${eq(a, b, s)}.`, `Vispirms pieskaiti ${t}: ${a} + ${t} = ${mid}. Tad pieskaiti ${o}: ${mid} + ${o} = ${s}. Tātad ${eq(a, b, s)}.`,
      `Сначала прибавь ${t}: ${a} + ${t} = ${mid}. Потом прибавь ${o}: ${mid} + ${o} = ${s}. Значит, ${eq(a, b, s)}.`);
};
const missingBigExp = (h, t) => {
  const up = Math.ceil(h / 10) * 10 === h ? h + 10 : Math.ceil(h / 10) * 10, first = up - h, second = t - up;
  return second === 0 ? W(`From ${h} up to ${t} is ${first}. ${eq(h, first, t)}.`, `No ${h} līdz ${t} ir ${first}. ${eq(h, first, t)}.`, `От ${h} до ${t} будет ${first}. ${eq(h, first, t)}.`)
    : W(`From ${h} up to ${up} is ${first}, and from ${up} up to ${t} is ${second}. ${first} + ${second} = ${t - h}, so ${eq(h, t - h, t)}.`,
      `No ${h} līdz ${up} ir ${first}, un no ${up} līdz ${t} ir ${second}. ${first} + ${second} = ${t - h}, tātad ${eq(h, t - h, t)}.`,
      `От ${h} до ${up} будет ${first}, а от ${up} до ${t} будет ${second}. ${first} + ${second} = ${t - h}, значит, ${eq(h, t - h, t)}.`);
};
function missingBigBalance(a, t) {
  const x = t - a, steps = x % 10 === 0 || (t - a) < 10 - (a % 10) + 1 ? 1 : 2;
  return { type: 'balance', topic: 'equality', q: W(`${a} + ? = ${t}. Which number is hiding?`, `${a} + ? = ${t}. Kurš skaitlis ir paslēpies?`, `${a} + ? = ${t}. Какое число спряталось?`),
    hint: HINT.missingBig, exp: missingBigExp(a, t), payload: { leftDisplay: `${a} + ?`, rightValue: t, choices: choicesNear(x, [x + 10, x - 1]) }, correctIndex: 0, rep: 'symbols', steps };
}
function missingBigStory(who, t, h, o) {
  const x = t - h;
  const q = who === 'anna' ? W(`Anna needs ${t} ${en(o, t)}. She has ${h}. How many more?`, `Annai vajag ${t} ${lvA(o, t)}. Viņai ir ${h}. Cik vēl vajag?`, `Анне нужно ${t} ${ruA(o, t)}. У неё есть ${h}. Сколько ещё нужно?`)
    : W(`Max needs ${t} ${en(o, t)}. He has ${h}. How many more?`, `Maksam vajag ${t} ${lvA(o, t)}. Viņam ir ${h}. Cik vēl vajag?`, `Максу нужно ${t} ${ruA(o, t)}. У него есть ${h}. Сколько ещё нужно?`);
  return { type: 'multiple_choice', topic: 'addition', q, hint: HINT.missingBig, exp: missingBigExp(h, t), choices: choicesNear(x, [x + 10, x - 1]), correctIndex: 0, rep: 'symbols', steps: 2 };
}
function trueFalseBig(who, a, b, claimed) {
  const s = a + b, ok = claimed === s, forgot = claimed === s - 10;
  const name = who === 'max' ? ['Max', 'Makss', 'Макс', 'his', 'viņa', 'Его', 'сложил'] : ['Anna', 'Anna', 'Анна', 'her', 'viņas', 'Её', 'сложила'];
  return { type: 'true_false', topic: 'addition', isTrue: ok, hint: HINT.checkBig,
    q: W(`${name[0]} added ${a} and ${b}. Is ${name[3]} answer right?`, `${name[1]} saskaitīja ${a} un ${b}. Vai ${name[4]} atbilde ir pareiza?`, `${name[2]} ${name[6]} ${a} и ${b}. ${name[5]} ответ верный?`),
    exp: ok ? W(`Yes. The ones make ${ones(a) + ones(b)}, and the tens match. ${eq(a, b, s)}.`, `Jā. Vieni dod ${ones(a) + ones(b)}, un desmiti sakrīt. ${eq(a, b, s)}.`, `Да. Единицы дают ${ones(a) + ones(b)}, и десятки совпадают. ${eq(a, b, s)}.`)
      : W(`No. ${forgot ? 'The new ten was left out. ' : ''}${a} and ${b} make ${s}, not ${claimed}. ${eq(a, b, s)}.`, `Nē. ${forgot ? 'Jaunais desmits ir aizmirsts. ' : ''}${a} un ${b} kopā ir ${s}, nevis ${claimed}. ${eq(a, b, s)}.`,
        `Нет. ${forgot ? 'Новый десяток забыли. ' : ''}${a} и ${b} вместе дают ${s}, а не ${claimed}. ${eq(a, b, s)}.`),
    payload: { statement: eq(a, b, claimed) }, rep: 'symbols', steps: 2 };
}
function fixBig(a, b, wrong) {
  const s = a + b;
  assert.notEqual(wrong, s);
  const pool = [s + 10, s - 10, s + 1, s - 1, s + 2].filter(n => n !== wrong && n !== s);
  const forgot = wrong === s - 10;
  return { type: 'fix_mistake', topic: 'addition', hint: HINT.checkBig,
    q: W(`Minka got ${a} + ${b} wrong. Which sum is right?`, `Minka nepareizi saskaitīja ${a} un ${b}. Kura summa ir pareiza?`, `Минка неверно сложила ${a} и ${b}. Какая сумма верная?`),
    exp: W(`${forgot ? 'Minka left out the new ten. ' : ''}${a} and ${b} make ${s}, not ${wrong}. ${eq(a, b, s)}.`, `${forgot ? 'Minka aizmirsa jauno desmitu. ' : ''}${a} un ${b} kopā ir ${s}, nevis ${wrong}. ${eq(a, b, s)}.`,
      `${forgot ? 'Минка забыла новый десяток. ' : ''}${a} и ${b} вместе дают ${s}, а не ${wrong}. ${eq(a, b, s)}.`),
    payload: { wrongWork: [eq(a, b, wrong)], choices: [eq(a, b, s), eq(a, b, pool[0]), eq(a, b, pool[1])] }, correctIndex: 0, rep: 'symbols', steps: 2 };
}
function threeBig(a, b, c) {
  const s = a + b + c;
  return { type: 'multiple_choice', topic: 'addition', hint: HINT.storyBig,
    q: W(`Anna packs ${a} books on Monday, ${b} on Tuesday and ${c} on Wednesday. How many books?`, `Anna pirmdien iesaiņo ${a} ${lvCount(a, 'grāmatu', 'grāmatas')}, otrdien ${b} un trešdien ${c}. Cik grāmatu kopā?`,
      `Анна упаковала ${a} ${ruForm(a, 'книгу', 'книги', 'книг')} в понедельник, ${b} во вторник и ${c} в среду. Сколько всего книг?`),
    exp: W(`${a} + ${b} = ${a + b}, and ${a + b} + ${c} = ${s}. So ${a} + ${b} + ${c} = ${s}.`, `${a} + ${b} = ${a + b}, un ${a + b} + ${c} = ${s}. Tātad ${a} + ${b} + ${c} = ${s}.`, `${a} + ${b} = ${a + b}, а ${a + b} + ${c} = ${s}. Значит, ${a} + ${b} + ${c} = ${s}.`),
    choices: choicesNear(s, [s + 10, s - 1]), correctIndex: 0, rep: 'symbols', steps: 2 };
}
function nlCross(a, b) {
  return { type: 'number_line', topic: 'addition', hint: HINT.cross, exp: crossExp(a, b),
    q: W(`Start at ${a} and hop ${b} forward. Where do you land?`, `Sāc no ${a} un lec ${b} soļus uz priekšu. Kur tu nonāc?`, `Начни с ${a} и прыгни вперёд на ${b}. Где ты окажешься?`),
    payload: { start: a, jump: b, min: tens(a) * 10, max: tens(a + b) * 10 + 10, correctValue: a + b }, rep: 'number-line', steps: 2 };
}

// ---------- the lessons ----------
const LESSONS = {
  'easy-addition-join': {
    skill: 'easy.addition.join', title: W('Join small groups', 'Apvieno mazas grupas', 'Сложи две группы'),
    description: W('Put two small groups together and count how many there are.', 'Saliec kopā divas mazas grupas un saskaiti, cik to ir.', 'Сложи две маленькие группы и посчитай, сколько всего.'),
    puzzles: () => [
      joinTotal('find', 1, 1, 'ribbon'), joinTotal('find', 2, 1, 'plant'), joinTotal('find', 2, 2, 'star'), joinTotal('find', 3, 1, 'cookie'),
      joinTotal('find', 4, 1, 'ball'), joinTotal('find', 3, 2, 'shell'), joinTotal('two', 1, 3, 'leaf'),
      joinTotal('two', 2, 3, 'book'),
      joinTotal('give', 1, 2, 'coin'), joinTotal('give', 4, 1, 'plant'),
    ],
  },
  'easy-addition-ten': {
    skill: 'easy.addition.symbols', title: W('Add up to 10', 'Saskaiti līdz 10', 'Сложи до 10'),
    description: W('Join bigger groups and find totals up to 10.', 'Apvieno lielākas grupas un atrodi summas līdz 10.', 'Объединяй группы побольше: сумма дойдёт до 10.'),
    puzzles: () => [
      joinTotal('find', 5, 1, 'ribbon', undefined, HINT.ten), joinTotal('find', 4, 2, 'star', undefined, HINT.ten), joinTotal('find', 3, 4, 'coin', undefined, HINT.ten), joinTotal('find', 5, 2, 'cookie', undefined, HINT.ten),
      joinTotal('find', 6, 2, 'ball', undefined, HINT.ten), joinTotal('two', 2, 3, 'leaf', undefined, HINT.join), joinTotal('find', 5, 3, 'shell', undefined, HINT.ten),
      joinTotal('give', 7, 3, 'book', undefined, HINT.ten),
      joinTotal('give', 3, 2, 'coin', undefined, HINT.join), joinTotal('give', 5, 5, 'plant', undefined, HINT.ten),
    ],
  },
  'easy-addition-explore-3': {
    skill: 'easy.addition.count-on', title: W('Count on', 'Skaiti tālāk', 'Считай дальше'),
    description: W('Hop forward on the number line and count on from the first number.', 'Lec uz priekšu pa skaitļu taisni un skaiti tālāk no pirmā skaitļa.', 'Прыгай вперёд по числовой прямой и считай дальше от первого числа.'),
    puzzles: () => [
      countOn(4, 1), countOn(5, 2), countOn(6, 2), countOn(7, 3),
      countOn(8, 2), joinTotal('find', 5, 3, 'ribbon', undefined, HINT.ten), countOn(8, 3),
      countOn(9, 4),
      joinTotal('find', 6, 3, 'star', undefined, HINT.ten), countOn(7, 4),
    ],
  },
  'easy-addition-explore-4': {
    skill: 'easy.addition.make-ten', title: W('Make ten first', 'Vispirms izveido desmitu', 'Сначала дополни до десяти'),
    description: W('Fill a ten with part of the second group, then add the rest.', 'Aizpildi desmitu ar daļu no otras grupas un pieskaiti pārējo.', 'Дополни до десяти частью второй группы, потом прибавь остаток.'),
    puzzles: () => {
      const m = (f, a, b, o) => joinTotal(f, a, b, o, makeTenExp(a, b), HINT.makeTen);
      return [m('find', 7, 3, 'ribbon'), m('find', 8, 2, 'star'), m('find', 8, 3, 'leaf'), m('find', 9, 2, 'cookie'),
        m('find', 9, 3, 'ball'), countOn(6, 3), m('find', 9, 4, 'shell'),
        m('give', 9, 5, 'book'),
        countOn(7, 2), m('give', 9, 6, 'coin')];
    },
  },
  'easy-addition-explore-5': {
    skill: 'easy.addition.missing-part', title: W('Find the missing part', 'Atrodi trūkstošo daļu', 'Найди недостающую часть'),
    description: W('Know the total and one part? Count up to find the other part.', 'Zini kopsummu un vienu daļu? Skaiti uz augšu un atrodi otru daļu.', 'Известны сумма и одна часть? Посчитай вверх и найди другую.'),
    puzzles: () => [
      missingStory('cat', 4, 3, 'ribbon'), missingStory('anna', 5, 2, 'star'), missingStory('max', 7, 4, 'cookie'), missingStory('cat', 8, 5, 'mouse'),
      missingBalance(6, 9, HINT.missing), storyTotal('coins', 8, 5, HINT.makeTen, { exp: makeTenExp(8, 5) }), missingBalance(4, 10, HINT.missing),
      missingBalance(8, 12, HINT.missing),
      joinTotal('give', 9, 4, 'shell', makeTenExp(9, 4), HINT.makeTen), missingStory('anna', 10, 8, 'book'),
    ],
  },
  'easy-addition-explore-6': {
    skill: 'easy.addition.pairs', title: W('Pairs with the same total', 'Pāri ar vienādu summu', 'Пары с одной суммой'),
    description: W('Pick the tiles that add up to the target and find every pair.', 'Izvēlies kartītes, kuru summa ir mērķa skaitlis, un atrodi visus pārus.', 'Выбирай плитки, которые дают нужную сумму, и находи все пары.'),
    puzzles: () => [
      pairSum(5, [6, 3, 1, 2]), pairSum(6, [4, 5, 3, 2]), pairSum(7, [6, 5, 2, 4]), pairSum(8, [2, 7, 3, 5]),
      pairSum(9, [4, 8, 3, 5]), missingStory('max', 9, 6, 'plant'), pairSum(10, [3, 8, 7, 5]),
      allPairs(10, [1, 9, 3, 7, 5, 6]),
      missingStory('cat', 10, 7, 'ribbon'), pairSum(9, [2, 7, 5, 6]),
    ],
  },
  'easy-addition-explore-7': {
    skill: 'easy.addition.explain', title: W('Check a sum', 'Pārbaudi summu', 'Проверь сумму'),
    description: W('Decide if Minka’s sum is right and fix her mistakes.', 'Izlem, vai Minkas summa ir pareiza, un izlabo viņas kļūdas.', 'Реши, верна ли сумма Минки, и исправь её ошибки.'),
    puzzles: () => [
      trueFalse('minka', 2, 3, 5), trueFalse('minka', 3, 4, 8), fixSum(4, 4, 7), trueFalse('minka', 6, 3, 9),
      fixSum(5, 4, 10), pairSum(8, [5, 3, 4, 6], HINT.pairs), trueFalse('minka', 7, 3, 9),
      fixSum(8, 5, 12),
      missingStory('anna', 10, 7, 'coin'), trueFalse('minka', 6, 5, 12),
    ],
  },
  'easy-addition-explore-8': {
    skill: 'easy.addition.repair', title: null,
    description: W('A box hides a number on the scale. Take the same away from both sides to find it.', 'Uz svariem rūtiņa slēpj skaitli. Noņem vienādu daudzumu no abām pusēm, lai to atrastu.', 'На весах квадратик прячет число. Убирай одинаково с обеих сторон, чтобы его найти.'),
    bridge: true,
  },
  'easy-addition-explore-9': {
    skill: 'easy.addition.apply', title: W('Addition stories', 'Saskaitīšanas stāsti', 'Истории на сложение'),
    description: W('Read a short story, find the two amounts and add them.', 'Izlasi īsu stāstu, atrodi abus daudzumus un saskaiti tos.', 'Прочитай короткую историю, найди оба количества и сложи их.'),
    puzzles: () => [
      storyTotal('pages', 7, 3), storyTotal('bus', 10, 3), storyTotal('coins', 12, 4), storyTotal('bus', 13, 5),
      storyTotal('coins', 9, 5), missingStory('anna', 12, 9, 'leaf'), storyTotal('balls', 8, 7),
      storyTotal('pages', 14, 6),
      joinTotal('give', 7, 6, 'shell', makeTenExp(7, 6), HINT.makeTen), storyTotal('balls', 9, 8),
    ],
  },
  'easy-addition-explore-10': {
    skill: 'easy.addition.review', title: W('Addition review', 'Saskaitīšanas atkārtojums', 'Повторение сложения'),
    description: W('Mix everything you know: count on, make ten, find missing parts and check sums.', 'Apvieno visu, ko zini: skaiti tālāk, izveido desmitu, atrodi trūkstošās daļas un pārbaudi summas.', 'Всё, что ты знаешь: считай дальше, дополняй до десяти, ищи недостающие части и проверяй суммы.'),
    review: true,
    puzzles: () => [
      countOn(7, 3), joinTotal('find', 9, 4, 'cookie', makeTenExp(9, 4), HINT.makeTen), missingBalance(6, 11, HINT.missing), fixSum(8, 7, 14),
      pairSum(12, [5, 7, 4, 9]), storyTotal('pages', 15, 3), trueFalse('anna', 9, 8, 16),
      missingStory('anna', 15, 8, 'leaf'),
      countOn(8, 4), threeAddends(6, 4, 3),
    ],
  },
  'medium-addition-tens': {
    skill: 'medium.addition.tens', title: W('Tens and ones', 'Desmiti un vieni', 'Десятки и единицы'),
    description: W('Add tens to tens and ones to ones, with no carrying yet.', 'Pieskaiti desmitus pie desmitiem un vienus pie vieniem, vēl bez pārneses.', 'Складывай десятки с десятками и единицы с единицами, пока без перехода через десяток.'),
    puzzles: () => [
      placeBuild(14), placeBundle(25), placeAdd(20, 30, HINT.tens), placeAdd(23, 14, HINT.tens, false),
      mStory('give', 31, 25, 'book', HINT.tens, placeExp(31, 25)), mStory('minka', 42, 36, 'shell', HINT.tens, placeExp(42, 36)), mStory('sell', 53, 24, 'cookie', HINT.tens, placeExp(53, 24)),
      mStory('boxes', 54, 35, 'ball', HINT.tens, placeExp(54, 35)),
      placeBuild(47), placeAdd(32, 46, HINT.tens, false),
    ],
  },
  'medium-addition-explore-4': {
    skill: 'medium.addition.explore-4', title: W('Across the next ten', 'Pāri nākamajam desmitam', 'Через следующий десяток'),
    description: W('Add a few ones to a number and cross into the next ten.', 'Pieskaiti pāris vienus un tiec pāri nākamajam desmitam.', 'Прибавляй несколько единиц и переходи через десяток.'),
    puzzles: () => [
      placeAdd(36, 4, HINT.cross), placeAdd(38, 5, HINT.cross), nlCross(46, 7), mStory('sell', 47, 5, 'cookie', HINT.cross, crossExp(47, 5)),
      mStory('give', 38, 6, 'coin', HINT.cross, crossExp(38, 6)), mStory('boxes', 45, 23, 'ball', HINT.tens, placeExp(45, 23)), mStory('minka', 57, 8, 'leaf', HINT.cross, crossExp(57, 8)),
      mStory('sell', 68, 7, 'book', HINT.cross, crossExp(68, 7)),
      placeAdd(25, 14, HINT.tens, false), mStory('boxes', 58, 7, 'parcel', HINT.cross, crossExp(58, 7)),
    ],
  },
  'medium-addition-regroup': {
    skill: 'medium.addition.regroup', title: W('Build a new ten', 'Izveido jaunu desmitu', 'Собери новый десяток'),
    description: W('Add two-digit numbers where the ones make a new ten.', 'Saskaiti divciparu skaitļus, kur vieni veido jaunu desmitu.', 'Складывай двузначные числа, где единицы дают новый десяток.'),
    puzzles: () => [
      placeAdd(24, 17, HINT.regroup), placeAdd(27, 15, HINT.regroup), placeAdd(36, 28, HINT.regroup), placeAdd(48, 26, HINT.regroup, false),
      mStory('give', 35, 27, 'cookie', HINT.regroup, placeExp(35, 27)), mStory('sell', 38, 5, 'plant', HINT.cross, crossExp(38, 5)), mStory('minka', 46, 38, 'shell', HINT.regroup, placeExp(46, 38)),
      mStory('boxes', 57, 36, 'book', HINT.regroup, placeExp(57, 36)),
      mStory('give', 49, 4, 'ribbon', HINT.cross, crossExp(49, 4)), placeAdd(49, 27, HINT.regroup, false),
    ],
  },
  'medium-addition-explore-3': {
    skill: 'medium.addition.explore-3', title: W('Add in parts', 'Saskaiti pa daļām', 'Складывай по частям'),
    description: W('Split the second number into tens and ones and add them one at a time.', 'Sadali otro skaitli desmitos un vienos un pieskaiti pa daļām.', 'Раздели второе число на десятки и единицы и прибавляй по частям.'),
    puzzles: () => [
      mSum(24, 30, HINT.parts, partsExp(24, 30), 1), mSum(31, 40, HINT.parts, partsExp(31, 40), 1), mSum(32, 25, HINT.parts, partsExp(32, 25)), mSum(34, 28, HINT.parts, partsExp(34, 28)),
      mSum(45, 27, HINT.parts, partsExp(45, 27)), mSum(29, 16, HINT.regroup, placeExp(29, 16)), mSum(38, 47, HINT.parts, partsExp(38, 47)),
      mSum(68, 25, HINT.parts, partsExp(68, 25)),
      mStory('minka', 41, 36, 'coin', HINT.parts, partsExp(41, 36), { steps: 2 }), mSum(56, 36, HINT.parts, partsExp(56, 36)),
    ],
  },
  'medium-addition-explore-5': {
    skill: 'medium.addition.explore-5', title: W('Missing addends', 'Trūkstošie saskaitāmie', 'Недостающие слагаемые'),
    description: W('Know the total and one number? Count up to find the other.', 'Zini kopsummu un vienu skaitli? Skaiti uz augšu un atrodi otru.', 'Известны сумма и одно число? Посчитай вверх и найди второе.'),
    puzzles: () => [
      missingBigBalance(40, 70), missingBigBalance(25, 45), missingBigBalance(38, 50), missingBigBalance(46, 60),
      missingBigStory('anna', 80, 56, 'coin'), mSum(48, 37, HINT.parts, partsExp(48, 37)), missingBigStory('max', 83, 45, 'book'),
      missingBigBalance(57, 100),
      missingBigBalance(35, 60), missingBigStory('anna', 90, 68, 'star'),
    ],
  },
  'medium-addition-explore-6': {
    skill: 'medium.addition.explore-6', title: W('Pairs and totals', 'Pāri un summas', 'Пары и суммы'),
    description: W('Find the pairs of numbers that make a target total.', 'Atrodi skaitļu pārus, kas dod mērķa summu.', 'Находи пары чисел с нужной суммой.'),
    puzzles: () => [
      pairSum(50, [20, 30, 15, 40], HINT.pairs, 2), pairSum(60, [40, 25, 15, 35], HINT.pairs, 2), pairSum(45, [18, 30, 27, 12], HINT.pairs, 2), pairSum(72, [28, 40, 35, 37], HINT.pairs, 2),
      pairSum(64, [29, 36, 22, 35], HINT.pairs, 2), missingBigBalance(36, 80), pairSum(91, [57, 48, 39, 43], HINT.pairs, 2),
      allPairs(100, [10, 90, 25, 75, 40, 60], 2),
      pairSum(80, [45, 35, 30, 25], HINT.pairs, 2), missingBigStory('max', 70, 48, 'ball'),
    ],
  },
  'medium-addition-explore-7': {
    skill: 'medium.addition.explore-7', title: W('Check a sum', 'Pārbaudi summu', 'Проверь сумму'),
    description: W('Spot the slips in sums, such as a forgotten new ten.', 'Pamani kļūdas summās, piemēram, aizmirstu jaunu desmitu.', 'Находи ошибки в суммах, например забытый новый десяток.'),
    puzzles: () => [
      trueFalseBig('anna', 24, 13, 37), trueFalseBig('max', 36, 27, 53), fixBig(28, 15, 33), trueFalseBig('anna', 47, 36, 83),
      fixBig(45, 38, 84), pairSum(70, [38, 32, 45, 27], HINT.pairs, 2), trueFalseBig('max', 59, 26, 86),
      fixBig(67, 25, 82),
      pairSum(75, [36, 39, 28, 41], HINT.pairs, 2), fixBig(78, 19, 98),
    ],
  },
  'medium-addition-explore-8': {
    skill: 'medium.addition.explore-8', title: null,
    description: W('Do the same to both sides of a balance to find x.', 'Dari vienu un to pašu abās svaru pusēs, lai atrastu x.', 'Делай одно и то же с обеими сторонами весов, чтобы найти x.'),
    bridge: true,
  },
  'medium-addition-explore-9': {
    skill: 'medium.addition.explore-9', title: W('Numbers in a story', 'Skaitļi stāstā', 'Числа в истории'),
    description: W('Read a story, pick out the numbers and add them.', 'Izlasi stāstu, atrodi skaitļus un saskaiti tos.', 'Прочитай историю, найди числа и сложи их.'),
    puzzles: () => [
      mStory('give', 24, 30, 'cookie', HINT.storyBig, partsExp(24, 30)), mStory('boxes', 38, 27, 'ball', HINT.storyBig, placeExp(38, 27)), mStory('minka', 46, 19, 'leaf', HINT.storyBig, placeExp(46, 19)), mStory('sell', 47, 26, 'book', HINT.storyBig, placeExp(47, 26)),
      mStory('give', 29, 34, 'coin', HINT.storyBig, placeExp(29, 34)), missingBigStory('anna', 64, 37, 'book'), mStory('boxes', 36, 47, 'parcel', HINT.storyBig, placeExp(36, 47)),
      threeBig(47, 28, 19),
      mStory('minka', 48, 25, 'shell', HINT.storyBig, placeExp(48, 25)), threeBig(23, 18, 36),
    ],
  },
  'medium-addition-explore-10': {
    skill: 'medium.addition.explore-10', title: W('Addition to 100', 'Saskaitīšana līdz 100', 'Сложение до 100'), review: true,
    description: W('Mix every addition method you know, with totals up to 100.', 'Apvieno visus saskaitīšanas paņēmienus ar summām līdz 100.', 'Все способы сложения, которые ты знаешь, с суммами до 100.'),
    puzzles: () => [
      mSum(36, 27, HINT.mixBig, placeExp(36, 27)), missingBigBalance(48, 75), trueFalseBig('anna', 56, 28, 74), fixBig(59, 26, 75),
      pairSum(90, [38, 47, 43, 55], HINT.pairs, 2), mSum(49, 34, HINT.mixBig, placeExp(49, 34)), missingBigStory('max', 100, 64, 'coin'),
      missingBigBalance(58, 100),
      mSum(67, 26, HINT.mixBig, placeExp(67, 26)), mStory('give', 45, 38, 'ribbon', HINT.mixBig, placeExp(45, 38)),
    ],
  },
};

// ---------- wording, card by card (interest pass) ----------
// A makers' sentence repeats across many cards, so each card gets its own small situation: lesson id → slot → [en, lv, ru].
// Numbers keep their order. Medium stories must not name a second countable object, because the picture is read from the words.
const SAY = {
  'easy-addition-join': {
    0: ['The cat has 1 ribbon. It finds 1 more. How many now?', 'Kaķim ir 1 lente. Tas atrod vēl 1. Cik lenšu tagad?', 'У кота 1 лента. Он находит ещё 1. Сколько стало лент?'],
    1: ['The cat sniffs 2 flowers, then 1 more. How many flowers?', 'Kaķis apošņā 2 puķes un tad vēl 1. Cik puķu pavisam?', 'Кот понюхал 2 цветка, а потом ещё 1. Сколько всего цветков?'],
    2: ['2 stars shine. The cat paints 2 more. How many now?', 'Spīd 2 zvaigznes. Kaķis uzzīmē vēl 2. Cik zvaigžņu tagad?', 'Сияют 2 звезды. Кот рисует ещё 2. Сколько теперь звёзд?'],
    3: ['The cat has 3 cookies and bakes 1 more. How many cookies?', 'Kaķim ir 3 cepumi, un tas izcep vēl 1. Cik cepumu?', 'У кота 3 печенья, и он печёт ещё 1. Сколько всего печений?'],
    4: ['The cat lines up 4 balls, then rolls in 1. How many?', 'Kaķis saliek rindā 4 bumbas un pieripina vēl 1. Cik bumbu?', 'Кот ставит в ряд 4 мяча и прикатывает ещё 1. Сколько мячей?'],
    5: ['The cat digs up 3 shells, then 2 more. How many shells?', 'Kaķis izrok 3 gliemežvākus un tad vēl 2. Cik gliemežvāku pavisam?', 'Кот выкопал 3 ракушки, а потом ещё 2. Сколько всего ракушек?'],
    6: ['Anna catches 1 leaf. Max catches 3. How many together?', 'Anna noķer 1 lapu. Makss noķer 3. Cik lapu abiem kopā?', 'Анна ловит 1 листок, а Макс ловит 3. Сколько листков вместе?'],
    7: ['Anna has 2 books. Max has 3. How many in all?', 'Annai ir 2 grāmatas. Maksam ir 3. Cik grāmatu abiem kopā?', 'У Анны 2 книги, а у Макса 3. Сколько книг вместе?'],
    8: ['Anna has 1 coin. Max gives her 2 more. How many now?', 'Annai ir 1 monēta. Makss iedod viņai vēl 2. Cik monētu tagad?', 'У Анны 1 монета. Макс даёт ей ещё 2. Сколько стало монет?'],
    9: ['Anna has 4 flowers. Max picks her 1 more. How many now?', 'Annai ir 4 puķes. Makss noplūc viņai vēl 1. Cik puķu tagad?', 'У Анны 4 цветка. Макс срывает для неё ещё 1. Сколько стало?'],
  },
  'easy-addition-ten': {
    0: ['The cat ties 5 ribbons, then 1 more. How many ribbons?', 'Kaķis sasien 5 lentes un tad vēl 1. Cik lenšu pavisam?', 'Кот завязал 5 лент, а потом ещё 1. Сколько всего лент?'],
    1: ['The cat counts 4 stars. 2 more twinkle on. How many?', 'Kaķis saskaita 4 zvaigznes. Iemirdzas vēl 2. Cik zvaigžņu?', 'Кот насчитал 4 звезды. Зажглись ещё 2. Сколько стало звёзд?'],
    2: ['The cat’s bank has 3 coins. It adds 4 more. How many?', 'Kaķa krājkasē ir 3 monētas. Tas iemet vēl 4. Cik monētu tagad?', 'В копилке кота 3 монеты. Он бросает ещё 4. Сколько теперь монет?'],
    3: ['The cat has 5 cookies. It finds 2 more. How many now?', 'Kaķim ir 5 cepumi. Tas atrod vēl 2. Cik cepumu tagad?', 'У кота 5 печений. Он находит ещё 2. Сколько стало печений?'],
    4: ['6 balls sit in a basket. The cat adds 2. How many?', 'Grozā ir 6 bumbas. Kaķis ieliek vēl 2. Cik bumbu tagad?', 'В корзине 6 мячей. Кот кладёт ещё 2. Сколько мячей стало?'],
    5: ['Anna has 2 leaves. Max has 3. How many in all?', 'Annai ir 2 lapas. Maksam ir 3. Cik lapu abiem kopā?', 'У Анны 2 листка, а у Макса 3. Сколько листков вместе?'],
    6: ['The cat’s pail holds 5 shells. A wave brings 3. How many?', 'Kaķa spainītī ir 5 gliemežvāki. Vilnis atnes vēl 3. Cik pavisam?', 'В ведёрке кота 5 ракушек. Волна приносит ещё 3. Сколько всего?'],
    7: ['Anna has 7 books. Max brings 3 more. How many books?', 'Annai ir 7 grāmatas. Makss atnes vēl 3. Cik grāmatu?', 'У Анны 7 книг. Макс приносит ещё 3. Сколько книг?'],
    8: ['Anna saves 3 coins. Max gives her 2 more. How many now?', 'Anna ir sakrājusi 3 monētas. Makss iedod vēl 2. Cik tagad?', 'Анна накопила 3 монеты. Макс даёт ей ещё 2. Сколько стало?'],
    9: ['Anna picks 5 flowers. Max hands her 5 more. How many?', 'Anna noplūc 5 puķes. Makss pasniedz viņai vēl 5. Cik puķu tagad?', 'Анна сорвала 5 цветков. Макс дарит ей ещё 5. Сколько стало цветков?'],
  },
  'easy-addition-explore-3': {
    1: ['The cat takes 2 steps forward from 5. Where is it?', 'Kaķis paiet 2 soļus uz priekšu no 5. Kur tas ir?', 'Кот стоит на 5 и шагает на 2 вперёд. Где он?'],
    2: ['Boing, the cat springs 2 forward from 6. Where is it?', 'Hops, kaķis palec 2 soļus uz priekšu no 6. Kur tas nonāk?', 'Прыг, кот с 6 скачет на 2 дальше. Куда он попал?'],
    3: ['The cat tiptoes 3 steps on from 7. Where does it stop?', 'Kaķis uz pirkstgaliem paiet 3 soļus tālāk no 7. Kur apstājas?', 'Кот от 7 крадётся на 3 вперёд. Где он остановится?'],
    4: ['Butterfly. The cat leaps 2 forward from 8. Where does it land?', 'Tauriņš. Kaķis lec 2 soļus uz priekšu no 8. Kur tas nonāk?', 'Бабочка. От 8 кот прыгает на 2 вперёд. Где он теперь?'],
    5: ['The cat has 5 ribbons and finds 3 more. How many now?', 'Kaķim ir 5 lentes, un tas atrod vēl 3. Cik lenšu tagad?', 'У кота 5 лент, и он находит ещё 3. Сколько теперь лент?'],
    6: ['The cat chases a moth 3 steps on from 8. Where now?', 'Kaķis skrien pēc kodes 3 soļus tālāk no 8. Kur tagad?', 'От 8 кот бежит за мотыльком на 3 вперёд. Где он?'],
    7: ['Fish. The cat dashes 4 forward from 9. Where does it land?', 'Zivs. Kaķis metas 4 soļus uz priekšu no 9. Kur tas nonāk?', 'Рыбка. От 9 кот мчится на 4 вперёд. Где он теперь?'],
    8: ['The cat has 6 stars and wins 3 more. How many?', 'Kaķim ir 6 zvaigznes, un tas laimē vēl 3. Cik tagad?', 'У кота 6 звёзд, и он выигрывает ещё 3. Сколько стало?'],
    9: ['The cat needs 4 more hops on from 7. Where to?', 'Kaķim jāpalec vēl 4 soļi uz priekšu no 7. Kur tas būs?', 'Коту от 7 нужно проскакать ещё 4. Где он окажется?'],
  },
  'easy-addition-explore-4': {
    0: ['The cat winds up 7 ribbons, then 3 more. How many?', 'Kaķis satin 7 lentes un tad vēl 3. Cik lenšu pavisam?', 'Кот смотал 7 лент, а потом ещё 3. Сколько всего лент?'],
    1: ['The cat has 8 stars. 2 more pop up. How many?', 'Kaķim ir 8 zvaigznes. Parādās vēl 2. Cik zvaigžņu tagad?', 'У кота 8 звёзд. Появились ещё 2. Сколько всего звёзд?'],
    2: ['The cat piles 8 leaves. 3 more blow in. How many?', 'Kaķis sagrābj 8 lapas. Vējš atnes vēl 3. Cik lapu?', 'Кот сгрёб 8 листков. Ветер приносит ещё 3. Сколько листков?'],
    3: ['9 cookies cool on a tray. The cat adds 2. How many?', 'Uz paplātes atdziest 9 cepumi. Kaķis pieliek vēl 2. Cik tagad?', 'На подносе остывают 9 печений. Кот добавляет 2. Сколько стало?'],
    4: ['The cat has 9 balls and fetches 3 more. How many?', 'Kaķim ir 9 bumbas. Tas atnes vēl 3. Cik bumbu tagad?', 'У кота 9 мячей. Он приносит ещё 3. Сколько теперь мячей?'],
    5: ['The cat bounds 3 forward from 6. Which number is that?', 'Kaķis aizlec 3 soļus uz priekšu no 6. Kur tas ir?', 'От 6 кот скачет на 3 вперёд. На каком он числе?'],
    7: ['Anna has 9 books. Max lends her 5 more. How many now?', 'Annai ir 9 grāmatas. Makss aizdod viņai vēl 5. Cik tagad?', 'У Анны 9 книг. Макс даёт ей почитать ещё 5. Сколько теперь?'],
    8: ['The cat pounces 2 forward from 7. Where is it now?', 'Kaķis metas 2 soļus uz priekšu no 7. Kur tas ir tagad?', 'От 7 кот бросается на 2 вперёд. Где он теперь?'],
    9: ['Anna has 9 coins and earns 6 from Max. How many?', 'Annai ir 9 monētas. No Maksa viņa nopelna vēl 6. Cik tagad?', 'У Анны 9 монет. У Макса она заработала ещё 6. Сколько стало?'],
  },
  'easy-addition-explore-5': {
    1: ['Anna’s card needs 5 stars. She has 2. How many more?', 'Annas kartītei vajag 5 zvaigznes. Viņai ir 2. Cik vēl vajag?', 'На открытку Анны нужно 5 звёзд. У неё есть 2. Сколько ещё?'],
    2: ['Max’s plate needs 7 cookies. It has 4. How many more?', 'Maksa šķīvim vajag 7 cepumus. Tur ir 4. Cik vēl vajag?', 'На тарелке Макса должно быть 7 печений. Там 4. Сколько ещё?'],
    3: ['The cat wants 8 toy mice. It has 5. How many more?', 'Kaķis grib 8 rotaļu peles. Tam ir 5. Cik vēl vajag?', 'Кот хочет 8 игрушечных мышек. У него 5. Сколько ещё нужно?'],
    5: ['Max counts 8 coins. Anna drops in 5 more. How many?', 'Makss saskaita 8 monētas. Anna piemet vēl 5. Cik monētu?', 'Макс насчитал 8 монет. Анна подкидывает ещё 5. Сколько монет?'],
    6: ['4 + ? = 10. What number did the cat hide?', '4 + ? = 10. Kādu skaitli kaķis paslēpa?', '4 + ? = 10. Какое число спрятал кот?'],
    7: ['8 + ? = 12. Which number is missing?', '8 + ? = 12. Kurš skaitlis trūkst?', '8 + ? = 12. Какого числа не хватает?'],
    8: ['Anna has 9 shells. Max finds her 4 more. How many?', 'Annai ir 9 gliemežvāki. Makss atrod viņai vēl 4. Cik tagad?', 'У Анны 9 ракушек. Макс находит ей ещё 4. Сколько стало?'],
    9: ['Anna’s shelf fits 10 books. She has 8. How many more?', 'Annas plauktā ietilpst 10 grāmatas. Viņai ir 8. Cik vēl vajag?', 'На полку Анны входит 10 книг. У неё 8. Сколько ещё влезет?'],
  },
  'easy-addition-explore-6': {
    1: ['The cat needs a pair that makes 6. Which one?', 'Kaķim vajag pāri ar summu 6. Kurš tas ir?', 'Коту нужна пара с суммой 6. Какая это пара?'],
    2: ['Help the cat find two tiles that add to 7.', 'Palīdzi kaķim atrast divas kartītes, kas kopā dod 7.', 'Помоги коту найти две плитки, которые дают 7.'],
    3: ['Which two tiles make 8 when you join them?', 'Kuras divas kartītes kopā ir 8?', 'Какие две плитки вместе дают 8?'],
    4: ['Anna needs a pair with a total of 9. Find it.', 'Annai vajag pāri ar summu 9. Atrodi to.', 'Анне нужна пара с суммой 9. Найди её.'],
    5: ['Max’s shelf needs 9 flower pots. He has 6. How many more?', 'Maksa plauktam vajag 9 puķu podus. Viņam ir 6. Cik vēl vajag?', 'Для полки Максу нужно 9 цветочных горшков. У него 6. Сколько ещё?'],
    6: ['Max wants 10 points. Which two tiles give them?', 'Maksam vajag 10 punktus. Kuras divas kartītes tos dod?', 'Максу нужно 10 очков. Какие две плитки их дадут?'],
    8: ['The cat’s kite needs 10 ribbons. It has 7. How many more?', 'Kaķa pūķim vajag 10 lentes. Tam ir 7. Cik vēl vajag?', 'Для змея коту нужно 10 лент. У него 7. Сколько ещё?'],
    9: ['Two of these tiles make 9. Which two are they?', 'Divas no šīm kartītēm kopā ir 9. Kuras?', 'Две из этих плиток дают вместе 9. Какие?'],
  },
  'easy-addition-explore-7': {
    1: ['Minka counted 3 and 4 together. Did she get it?', 'Minka saskaitīja kopā 3 un 4. Vai viņai sanāca pareizi?', 'Минка сложила 3 и 4. У неё получилось правильно?'],
    3: ['Check how Minka added 6 and 3. Is it right?', 'Pārbaudi, kā Minka saskaitīja 6 un 3. Vai tas ir pareizi?', 'Проверь, как Минка сложила 6 и 3. Всё верно?'],
    4: ['Minka added 5 + 4 wrong. Which sum is right?', 'Minka kļūdījās, saskaitot 5 + 4. Kura summa ir pareiza?', 'Минка ошиблась в 5 + 4. Какая сумма верная?'],
    5: ['Help Minka: which two tiles add up to 8?', 'Palīdzi Minkai: kuras divas kartītes kopā ir 8?', 'Помоги Минке: какие две плитки в сумме дают 8?'],
    6: ['Minka put 7 and 3 together. Is she correct?', 'Minka salika kopā 7 un 3. Vai viņai ir taisnība?', 'Минка сложила 7 и 3. Она права?'],
    7: ['Help Minka fix 8 + 5. Which sum is right?', 'Palīdzi Minkai izlabot 8 + 5. Kura summa ir pareiza?', 'Помоги Минке исправить 8 + 5. Какая сумма верная?'],
    9: ['The cat doubts Minka’s 6 plus 5. Is Minka right?', 'Kaķis šaubās par Minkas 6 plus 5. Vai Minkai taisnība?', 'Кот не верит Минке про 6 плюс 5. Минка права?'],
  },
  'easy-addition-explore-9': {
    2: ['Max’s bank holds 12 coins. Anna adds 4. How many?', 'Maksa krājkasē ir 12 monētas. Anna iemet vēl 4. Cik tagad?', 'В копилке Макса 12 монет. Анна кладёт ещё 4. Сколько теперь?'],
    3: ['13 children are on the bus. 5 more get on. How many?', 'Autobusā ir 13 bērni. Iekāpj vēl 5. Cik tagad?', 'В автобусе 13 детей. Заходят ещё 5. Сколько стало?'],
    4: ['Max found 9 coins. Anna gives him 5. How many coins?', 'Makss atrada 9 monētas. Anna iedod vēl 5. Cik monētu?', 'Макс нашёл 9 монет. Анна даёт ему ещё 5. Сколько монет?'],
    5: ['Anna’s leaf crown needs 12 leaves. She has 9. How many more?', 'Annas lapu vainagam vajag 12 lapas. Viņai ir 9. Cik vēl vajag?', 'Для венка Анне нужно 12 листков. У неё 9. Сколько ещё?'],
    7: ['14 books sit on a shelf. Anna slides in 6. How many?', 'Plauktā stāv 14 grāmatas. Anna iebīda vēl 6. Cik tagad?', 'На полке стоят 14 книг. Анна ставит ещё 6. Сколько теперь?'],
    9: ['The cat gets 9 red balls and 8 blue ones. How many?', 'Kaķis dabū 9 sarkanas bumbas un 8 zilas. Cik pavisam?', 'Коту дали 9 красных мячей и 8 синих. Сколько всего?'],
  },
  'easy-addition-explore-10': {
    0: ['The cat sneaks 3 forward from 7. Where is it now?', 'Kaķis pielavās 3 soļus uz priekšu no 7. Kur tas ir?', 'От 7 кот подбирается на 3 вперёд. Где он теперь?'],
    1: ['The cat had 9 cookies and got 4 more. How many?', 'Kaķim bija 9 cepumi, un tas dabūja vēl 4. Cik tagad?', 'У кота было 9 печений, он получил ещё 4. Сколько стало?'],
    2: ['6 + ? = 11. Can you find the missing number?', '6 + ? = 11. Vai atradīsi trūkstošo skaitli?', '6 + ? = 11. Найдёшь пропавшее число?'],
    3: ['The cat spots a slip in 8 + 7. Fix it.', 'Kaķis pamanīja kļūdu: 8 + 7. Izlabo to.', 'Кот заметил ошибку в 8 + 7. Исправь её.'],
    4: ['Max needs a total of 12. Choose two tiles.', 'Maksam vajag summu 12. Izvēlies divas kartītes.', 'Максу нужна сумма 12. Выбери две плитки.'],
    5: ['A shelf has 15 books. Anna adds 3 more. How many now?', 'Plauktā ir 15 grāmatas. Anna pieliek vēl 3. Cik tagad?', 'На полке 15 книг. Анна ставит ещё 3. Сколько теперь?'],
    7: ['Anna needs 15 leaves for art. She has 8. How many more?', 'Annas darbiņam vajag 15 lapas. Viņai ir 8. Cik vēl vajag?', 'Анне для поделки нужно 15 листков. У неё 8. Сколько ещё?'],
    8: ['Race time. The cat runs 4 forward from 8. Finish number?', 'Skrējiens. Kaķis noskrien 4 soļus uz priekšu no 8. Kur finišs?', 'Забег. Кот стартует с 8 и пробегает 4. Где финиш?'],
  },
  'medium-addition-tens': {
    4: ['Anna’s class library has 31 books. Max brings 25 more. How many now?', 'Annas klases bibliotēkā ir 31 grāmata. Makss atnes vēl 25. Cik tagad?', 'В классной библиотеке Анны 31 книга. Макс приносит ещё 25. Сколько теперь?'],
    5: ['Minka collects 42 shells before lunch and 36 after. How many altogether?', 'Pirms pusdienām Minka savāc 42 gliemežvākus, pēc tām 36. Cik pavisam?', 'До обеда Минка собрала 42 ракушки, после обеда 36. Сколько всего?'],
    6: ['Max runs a bake stall. He sells 53 cookies, then 24. How many sold?', 'Maksam ir cepumu galdiņš. Viņš pārdod 53 cepumus, tad 24. Cik pavisam?', 'У Макса лоток с выпечкой. Он продал 53 печенья, потом 24. Сколько продано?'],
    7: ['The cat has 54 balls and finds 35 more. How many balls in all?', 'Kaķim ir 54 bumbas, un tas atrod vēl 35. Cik bumbu kopā?', 'У кота 54 мяча, и он находит ещё 35. Сколько мячей всего?'],
    8: ['Help the cat build 47 from tens and ones.', 'Palīdzi kaķim salikt 47 no desmitiem un vieniem.', 'Помоги коту собрать 47 из десятков и единиц.'],
  },
  'medium-addition-explore-4': {
    2: ['The cat starts on 46 and leaps 7 forward. Where does it land?', 'Kaķis sāk pie 46 un palec 7 soļus uz priekšu. Kur tas nonāk?', 'Кот стартует с 46 и прыгает вперёд на 7. Где он окажется?'],
    3: ['Max sold 47 cookies at the fair, then 5 more. How many did he sell?', 'Tirdziņā Makss pārdeva 47 cepumus un tad vēl 5. Cik viņš pārdeva?', 'На ярмарке Макс продал 47 печений и потом ещё 5. Сколько он продал?'],
    4: ['Anna’s jar holds 38 coins. Max drops in 6 more. How many now?', 'Annas burciņā ir 38 monētas. Makss iemet vēl 6. Cik tagad?', 'В банке Анны 38 монет. Макс бросает туда ещё 6. Сколько теперь?'],
    6: ['Minka puts 57 leaves in an album, then 8 more. How many leaves?', 'Minka ieliek albumā 57 lapas un tad vēl 8. Cik lapu tur ir?', 'Минка вклеила в альбом 57 листков, потом ещё 8. Сколько всего листков?'],
    7: ['At Max’s book sale, 68 books go early and 7 later. How many sold?', 'Maksa grāmatu tirdziņā no rīta pārdod 68 grāmatas, vēlāk 7. Cik pavisam?', 'На распродаже Макс продал утром 68 книг, а позже 7. Сколько всего?'],
    9: ['Anna loads 58 parcels into a van, then 7 more. How many parcels?', 'Anna iekrauj furgonā 58 paciņas un tad vēl 7. Cik paciņu tur ir?', 'Анна грузит в фургон 58 посылок, а потом ещё 7. Сколько там посылок?'],
  },
  'medium-addition-regroup': {
    4: ['Anna baked 35 cookies. Max baked 27 more. How many cookies is that?', 'Anna izcepa 35 cepumus. Makss izcepa vēl 27. Cik cepumu pavisam?', 'Анна испекла 35 печений. Макс испёк ещё 27. Сколько всего печений?'],
    5: ['Max’s flower stall sells 38 flowers, then 5 more. How many sold?', 'Maksa kioskā pārdod 38 puķes un tad vēl 5. Cik puķu pārdots?', 'В цветочной лавке Макс продал 38 цветков и ещё 5. Сколько продано?'],
    6: ['Minka found 46 shells on Saturday and 38 on Sunday. How many in all?', 'Minka sestdien atrada 46 gliemežvākus, svētdien 38. Cik pavisam?', 'В субботу Минка нашла 46 ракушек, а в воскресенье 38. Сколько всего?'],
    7: ['Anna has 57 books and Max has 36. How many books altogether?', 'Annai ir 57 grāmatas, Maksam 36. Cik grāmatu pavisam?', 'У Анны 57 книг, у Макса 36. Сколько книг всего?'],
    8: ['Anna saves ribbons: she has 49, and Max gives her 4. How many now?', 'Anna krāj lentes: viņai ir 49, un Makss iedod vēl 4. Cik tagad?', 'Анна копит ленты: у неё 49, и Макс даёт ещё 4. Сколько теперь?'],
  },
  'medium-addition-explore-3': {
    0: ['Add the two numbers 24 and 30. What do you get?', 'Saskaiti skaitļus 24 un 30. Cik sanāk?', 'Сложи числа 24 и 30. Сколько получится?'],
    1: ['What do 31 and 40 make together?', 'Cik kopā ir 31 un 40?', 'Сколько вместе дают 31 и 40?'],
    2: ['The cat scores 32 points, then 25 more. What is its score?', 'Kaķis iegūst 32 punktus, tad vēl 25. Cik punktu tam ir?', 'Кот набрал 32 очка, потом ещё 25. Какой у него счёт?'],
    3: ['Anna walks 34 steps to the gate and 28 more to school. How many steps?', 'Anna noiet 34 soļus līdz vārtiņiem un vēl 28 līdz skolai. Cik soļu?', 'Анна прошла 34 шага до калитки и ещё 28 до школы. Сколько шагов?'],
    4: ['Max saved €45 and then earned €27 more. How much has he now?', 'Makss sakrāja 45 € un tad nopelnīja vēl 27 €. Cik viņam ir tagad?', 'Макс накопил 45 € и потом заработал ещё 27 €. Сколько у него теперь?'],
    6: ['Minka reads 38 pages, then 47 more. How many pages is that?', 'Minka izlasa 38 lappuses, tad vēl 47. Cik lappušu pavisam?', 'Минка прочитала 38 страниц, потом ещё 47. Сколько всего страниц?'],
    7: ['Find the sum of 68 and 25.', 'Atrodi skaitļu 68 un 25 summu.', 'Найди сумму чисел 68 и 25.'],
    8: ['Minka’s game gives 41 coins in round one and 36 in round two. How many?', 'Spēlē Minka pirmajā kārtā iegūst 41 monētu, otrajā 36. Cik kopā?', 'В игре Минка получила 41 монету в первом раунде и 36 во втором. Сколько всего?'],
    9: ['Max fills 56 jars with jam, then 36 more. How many jars?', 'Makss piepilda 56 burkas ar ievārījumu un tad vēl 36. Cik burku?', 'Макс наполнил вареньем 56 банок, а потом ещё 36. Сколько банок?'],
  },
  'medium-addition-explore-5': {
    1: ['25 + ? = 45. What number goes in the gap?', '25 + ? = 45. Kāds skaitlis jāieraksta tukšumā?', '25 + ? = 45. Какое число нужно вписать в пропуск?'],
    2: ['38 + ? = 50. What does the cat need to add?', '38 + ? = 50. Cik kaķim jāpieskaita?', '38 + ? = 50. Сколько коту нужно прибавить?'],
    3: ['46 + ? = 60. How big is the missing part?', '46 + ? = 60. Cik liela ir trūkstošā daļa?', '46 + ? = 60. Какая часть здесь пропущена?'],
    4: ['Anna wants a kite that costs 80 coins. She has 56. How many more?', 'Anna grib pūķi, kas maksā 80 monētas. Viņai ir 56. Cik vēl vajag?', 'Анна хочет воздушного змея за 80 монет. У неё есть 56. Сколько ещё нужно?'],
    5: ['The cat naps 48 minutes, then 37 more. How many minutes in all?', 'Kaķis nosnauž 48 minūtes, tad vēl 37. Cik minūšu pavisam?', 'Кот дремал 48 минут, потом ещё 37. Сколько минут всего?'],
    6: ['Max wants to read 83 books. He has read 45. How many to go?', 'Makss grib izlasīt 83 grāmatas. Viņš ir izlasījis 45. Cik vēl atlicis?', 'Макс хочет прочитать 83 книги. Он прочитал 45. Сколько ещё осталось?'],
    7: ['57 + ? = 100. Help Anna reach a hundred.', '57 + ? = 100. Palīdzi Annai tikt līdz simtam.', '57 + ? = 100. Помоги Анне добраться до ста.'],
    8: ['35 + ? = 60. How many points is Max missing?', '35 + ? = 60. Cik punktu Maksam trūkst?', '35 + ? = 60. Сколько очков не хватает Максу?'],
    9: ['Anna needs 90 stars to win a prize. She has 68. How many more?', 'Lai laimētu balvu, Annai vajag 90 zvaigznes. Viņai ir 68. Cik vēl?', 'Чтобы получить приз, Анне нужно 90 звёзд. У неё 68. Сколько ещё?'],
  },
  'medium-addition-explore-6': {
    0: ['Which two of these numbers make 50?', 'Kuri divi no šiem skaitļiem kopā ir 50?', 'Какие два из этих чисел вместе дают 50?'],
    1: ['Find a pair with the sum 60 for the cat.', 'Atrodi kaķim skaitļu pāri ar summu 60.', 'Найди для кота пару чисел с суммой 60.'],
    3: ['Max scored 72 with two tiles. Which two?', 'Makss ar divām kartītēm ieguva 72 punktus. Ar kurām?', 'Макс набрал 72 очка двумя плитками. Какими?'],
    4: ['Find the two tiles whose sum is 64.', 'Atrodi divas kartītes, kuru summa ir 64.', 'Найди две плитки с суммой 64.'],
    5: ['36 + ? = 80. Which number is missing?', '36 + ? = 80. Kurš skaitlis trūkst?', '36 + ? = 80. Какого числа не хватает?'],
    6: ['Two tiles hide a total of 91. Which are they?', 'Divas kartītes kopā dod 91. Kuras tās ir?', 'Две плитки вместе дают 91. Какие?'],
    8: ['Help the cat choose two tiles that add to 80.', 'Palīdzi kaķim izvēlēties divas kartītes ar summu 80.', 'Помоги коту выбрать две плитки с суммой 80.'],
    9: ['Max needs 70 balls for sports day. He has 48. How many more?', 'Maksa sporta dienai vajag 70 bumbu. Viņam ir 48. Cik vēl?', 'Максу на день спорта нужно 70 мячей. У него 48. Сколько ещё?'],
  },
  'medium-addition-explore-7': {
    1: ['Max added 36 and 27 in a hurry. Is he right?', 'Makss steigā saskaitīja 36 un 27. Vai viņam ir taisnība?', 'Макс в спешке сложил 36 и 27. Он прав?'],
    3: ['Anna added up two scores, 47 and 36. Did she get it right?', 'Anna saskaitīja punktus: 47 un 36. Vai viņai sanāca pareizi?', 'Анна подсчитала очки: 47 и 36. Она не ошиблась?'],
    4: ['Minka rushed through 45 + 38 and slipped. Which sum is right?', 'Minka steidzās ar 45 + 38 un kļūdījās. Kura summa ir pareiza?', 'Минка торопилась с 45 + 38 и ошиблась. Какая сумма верная?'],
    5: ['Minka needs 70 points. Which two tiles give them?', 'Minkai vajag 70 punktus. Kuras divas kartītes tos dod?', 'Минке нужно 70 очков. Какие две плитки их дадут?'],
    6: ['Max added 59 and 26. Can you trust his answer?', 'Makss saskaitīja 59 un 26. Vai viņa atbildei var ticēt?', 'Макс сложил 59 и 26. Можно ли верить его ответу?'],
    7: ['The cat found a slip in Minka’s 67 + 25. Which sum is right?', 'Kaķis pamanīja kļūdu Minkas darbā: 67 + 25. Kura summa ir pareiza?', 'Кот нашёл у Минки ошибку в 67 + 25. Какая сумма верная?'],
    8: ['Which two numbers here add up to 75?', 'Kuru divu skaitļu summa ir 75?', 'Сумма каких двух чисел равна 75?'],
    9: ['Can you repair Minka’s 78 + 19? Choose the right sum.', 'Vai izlabosi Minkas 78 + 19? Izvēlies pareizo summu.', 'Исправишь у Минки 78 + 19? Выбери верную сумму.'],
  },
  'medium-addition-explore-9': {
    0: ['Anna bakes 24 cookies and Max brings 30. How many for the party?', 'Anna izcep 24 cepumus, un Makss atnes 30. Cik cepumu būs ballītē?', 'Анна испекла 24 печенья, а Макс принёс 30. Сколько печений на празднике?'],
    1: ['Max finds 38 balls in one net and 27 in another. How many balls?', 'Makss vienā tīklā atrod 38 bumbas, otrā 27. Cik bumbu pavisam?', 'Макс нашёл в одной сетке 38 мячей, а в другой 27. Сколько всего мячей?'],
    2: ['Minka rakes 46 leaves, then 19 more. How many leaves in her pile?', 'Minka sagrābj 46 lapas, tad vēl 19. Cik lapu ir viņas kaudzē?', 'Минка сгребла 46 листков, потом ещё 19. Сколько листков в куче?'],
    3: ['Max sells 47 books before noon and 26 after. How many books go?', 'Līdz pusdienlaikam Makss pārdod 47 grāmatas, pēc tam 26. Cik pavisam?', 'До полудня Макс продал 47 книг, а после 26. Сколько всего?'],
    4: ['Anna had 29 coins, then Max paid back 34. How many now?', 'Annai bija 29 monētas, tad Makss atdeva vēl 34. Cik tagad?', 'У Анны было 29 монет, и Макс вернул ей ещё 34. Сколько теперь?'],
    5: ['Anna’s list has 64 books. She has read 37. How many are left?', 'Annas sarakstā ir 64 grāmatas. Viņa ir izlasījusi 37. Cik vēl atlicis?', 'В списке Анны 64 книги. Она прочитала 37. Сколько осталось?'],
    6: ['Max sorts 36 parcels, then 47 more. How many parcels has he sorted?', 'Makss sašķiro 36 paciņas, tad vēl 47. Cik paciņu viņš sašķirojis?', 'Макс разобрал 36 посылок, потом ещё 47. Сколько посылок он разобрал?'],
    8: ['Minka had 48 shells and found 25 on the beach. How many now?', 'Minkai bija 48 gliemežvāki, un pludmalē viņa atrada vēl 25. Cik tagad?', 'У Минки было 48 ракушек, и на пляже она нашла ещё 25. Сколько теперь?'],
    9: ['Max sorts 23 books, then 18 and then 36. How many books?', 'Makss sakārto 23 grāmatas, tad 18 un vēl 36. Cik grāmatu pavisam?', 'Макс расставил 23 книги, потом 18 и ещё 36. Сколько всего книг?'],
  },
  'medium-addition-explore-10': {
    1: ['48 + ? = 75. What did Minka leave out?', '48 + ? = 75. Ko Minka izlaida?', '48 + ? = 75. Что пропустила Минка?'],
    3: ['Minka wrote a wrong total for 59 + 26. Which sum is right?', 'Minka uzrakstīja nepareizu summu: 59 + 26. Kā ir pareizi?', 'Минка записала неверную сумму 59 + 26. Как правильно?'],
    4: ['Max wants a sum of 90. Which two tiles?', 'Maksam vajag summu 90. Kuras divas kartītes?', 'Максу нужна сумма 90. Какие две плитки?'],
    5: ['Max has 49 points and wins 34 more. What is his score?', 'Maksam ir 49 punkti, un viņš iegūst vēl 34. Cik viņam tagad?', 'У Макса 49 очков, и он получает ещё 34. Какой теперь счёт?'],
    6: ['Max needs 100 coins for a skateboard. He has 64. How many more?', 'Maksa skrituļdēlim vajag 100 monētu. Viņam ir 64. Cik vēl vajag?', 'Максу на скейтборд нужно 100 монет. У него 64. Сколько ещё?'],
    7: ['58 + ? = 100. How much more makes a hundred?', '58 + ? = 100. Cik vēl vajag, lai sanāktu simts?', '58 + ? = 100. Сколько ещё нужно до ста?'],
    8: ['Minka walks 67 steps, then 26 more. How many steps?', 'Minka noiet 67 soļus un tad vēl 26. Cik soļu pavisam?', 'Минка прошла 67 шагов, потом ещё 26. Сколько всего шагов?'],
    9: ['Ribbons for the party: Anna has 45 and Max adds 38. How many ribbons?', 'Ballītes lentes: Annai ir 45, un Makss pieliek 38. Cik lenšu?', 'Для праздника у Анны 45 лент, а Макс добавляет 38. Сколько лент?'],
  },
};

/** Swap a card's question for its own wording, keeping every number in its place. */
export function reword(specs, words = {}, id) {
  const numbers = line => (line.match(/\d+/g) ?? []).join();
  for (const [slot, [en, lv, ru]] of Object.entries(words)) {
    const spec = specs[slot];
    for (const [lang, line] of Object.entries({ en, lv, ru })) assert.equal(numbers(line), numbers(spec.q[lang]), `${id} slot ${slot} ${lang}: same numbers in the same order`);
    specs[slot] = { ...spec, q: W(en, lv, ru) };
  }
  return specs;
}

// The equation board's question, one line per slot. The equation leads; the picture comes from the payload.
const BOARD = {
  easy: [
    ['□ + 1 = 3. What goes in the box?', '□ + 1 = 3. Kas jāieraksta rūtiņā?', '□ + 1 = 3. Какое число пропущено?'],
    ['□ + 1 = 4. Which number makes both sides equal?', '□ + 1 = 4. Kurš skaitlis padara abas puses vienādas?', '□ + 1 = 4. При каком числе обе стороны равны?'],
    ['□ + 2 = 5. Which number did the cat hide?', '□ + 2 = 5. Kuru skaitli paslēpa kaķis?', '□ + 2 = 5. Какое число спрятал кот?'],
    ['□ + 2 = 6. Which number makes the scale level?', '□ + 2 = 6. Kurš skaitlis nolīdzsvaro svarus?', '□ + 2 = 6. Какое число уравновесит весы?'],
    ['□ + 2 = 7. Which number balances the cat’s scale?', '□ + 2 = 7. Kurš skaitlis nolīdzsvaro kaķa svarus?', '□ + 2 = 7. Какое число уравновесит весы кота?'],
    ['□ + 3 = 7. What number sits in the box?', '□ + 3 = 7. Kāds skaitlis sēž rūtiņā?', '□ + 3 = 7. Какое число сидит в квадратике?'],
    ['□ + 3 = 9. Help Anna find the missing number.', '□ + 3 = 9. Palīdzi Annai atrast trūkstošo skaitli.', '□ + 3 = 9. Помоги Анне найти пропущенное число.'],
    ['□ + 3 = 10. Both sides match. What number is missing?', '□ + 3 = 10. Svari ir līdzsvarā. Kura skaitļa trūkst?', '□ + 3 = 10. Весы в равновесии. Какого числа не хватает?'],
    ['□ + 1 = 6. What is in Max’s box?', '□ + 1 = 6. Kas slēpjas Maksa rūtiņā?', '□ + 1 = 6. Что прячет квадратик Макса?'],
    ['□ + 2 = 10. Which number hides in the cat’s box?', '□ + 2 = 10. Kurš skaitlis slēpjas kaķa rūtiņā?', '□ + 2 = 10. Какое число прячется в квадратике кота?'],
  ],
  medium: [
    ['x + 6 = 15. Which number keeps the scale level?', 'x + 6 = 15. Kurš skaitlis notur svarus līdzsvarā?', 'x + 6 = 15. При каком числе весы стоят ровно?'],
    ['x + 9 = 21. What number is x?', 'x + 9 = 21. Kāds skaitlis ir x?', 'x + 9 = 21. Какое число стоит вместо x?'],
    ['x + 14 = 32. Max hid a number behind x. Find it.', 'x + 14 = 32. Makss paslēpa skaitli aiz x. Atrodi to.', 'x + 14 = 32. Макс спрятал число за x. Найди его.'],
    ['x + 18 = 45. What number does x stand for?', 'x + 18 = 45. Kādu skaitli apzīmē x?', 'x + 18 = 45. Какое число обозначает x?'],
    ['x + 23 = 51. Which number balances the scale?', 'x + 23 = 51. Kurš skaitlis nolīdzsvaro svarus?', 'x + 23 = 51. Какое число уравновесит весы?'],
    ['x + 24 = 60. Solve it and find x.', 'x + 24 = 60. Atrisini un atrodi x.', 'x + 24 = 60. Реши и найди x.'],
    ['x + 35 = 80. Help Anna find x.', 'x + 35 = 80. Palīdzi Annai atrast x.', 'x + 35 = 80. Помоги Анне найти x.'],
    ['x + 47 = 100. What number is hiding in x?', 'x + 47 = 100. Kāds skaitlis slēpjas aiz x?', 'x + 47 = 100. Какое число прячется за x?'],
    ['x + 12 = 35. The cat’s bag holds x treats. How many is that?', 'x + 12 = 35. Kaķa maisiņā ir x gardumi. Cik tas ir?', 'x + 12 = 35. В мешочке кота x лакомств. Сколько это?'],
    ['x + 28 = 62. Work out x.', 'x + 28 = 62. Aprēķini x.', 'x + 28 = 62. Вычисли x.'],
  ],
};
/** Equation boards worded here, so the clarity pass keeps their lines. */
export const additionBoardIds = new Set();

// [b, x] for x + b = x + b, one per slot (practice 1-4, boss 1-3, challenge, reviews 1-2).
const EQUATIONS = {
  easy: [[1, 2], [1, 3], [2, 3], [2, 4], [2, 5], [3, 4], [3, 6], [3, 7], [1, 5], [2, 8]],
  medium: [[6, 9], [9, 12], [14, 18], [18, 27], [23, 28], [24, 36], [35, 45], [47, 53], [12, 23], [28, 34]],
};
const boxExp = (b, x) => W(`Take ${b} off both sides. ${x + b} − ${b} = ${x}, so □ = ${x}.`, `Noņem ${b} no abām pusēm. ${x + b} − ${b} = ${x}, tātad □ = ${x}.`, `Убери ${b} с обеих сторон. ${x + b} − ${b} = ${x}, значит, □ = ${x}.`);
const equationExp = (b, x) => W(`Take ${b} off both sides. ${x + b} − ${b} = ${x}, so x = ${x}.`, `Noņem ${b} no abām pusēm. ${x + b} − ${b} = ${x}, tātad x = ${x}.`, `Убери ${b} с обеих сторон. ${x + b} − ${b} = ${x}, значит, x = ${x}.`);
export const trio = o => ({ en: o.en, lv: o.lv, ru: o.ru });
const learning = (lesson, spec, slot, previous) => {
  const role = lesson.review || slot === 5 || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice';
  return { skillId: slot === 5 && !lesson.review && previous ? previous : lesson.skill, role, rep: spec.rep, steps: spec.steps };
};
const CLEAN = new Set(['id', 'difficulty', 'ageRange']);
export function fill(target, spec, locale, learn, prerequisites) {
  for (const key of Object.keys(target)) if (!CLEAN.has(key)) delete target[key];
  const text = key => spec[key][locale];
  const object = { question: text('q'), hint: text('hint'), explanation: text('exp'), type: spec.type, topic: spec.topic };
  if (spec.payload) object.payload = structuredClone(spec.payload);
  if (spec.choices) object.choices = [...spec.choices];
  if (spec.correctIndex !== undefined) object.correctIndex = spec.correctIndex;
  if (spec.isTrue !== undefined) object.isTrue = spec.isTrue;
  if (spec.taskVisual) object.taskVisual = structuredClone(spec.taskVisual);
  if (spec.helpTemplate) object.helpTemplate = spec.helpTemplate;
  Object.assign(target, object, { learning: { skillId: learn.skillId, prerequisiteSkillIds: [...prerequisites], role: learn.role, representation: learn.rep, reasoningSteps: learn.steps } });
}
const wordLimit = 12, tooLong = [];
function checkEasyLength(spec, id) {
  for (const lang of ['en', 'lv', 'ru']) {
    const words = spec.q[lang].trim().split(/\s+/).length;
    if (words > wordLimit) tooLong.push(`${id}/${lang}: ${words} words in "${spec.q[lang]}"`);
  }
}
const order = { medium: ['medium-addition-tens', 'medium-addition-explore-4', 'medium-addition-regroup', 'medium-addition-explore-3'] };

export function applyAdditionPath({ puzzles, lessons, pathExtras }) {
  // Medium: add across the next ten before regrouping two-digit numbers.
  const slots = ['medium-addition-tens', 'medium-addition-regroup', 'medium-addition-explore-3', 'medium-addition-explore-4'].map(id => lessons.findIndex(l => l.id === id));
  const wanted = order.medium.map(id => lessons.find(l => l.id === id));
  slots.forEach((position, i) => { lessons[position] = wanted[i]; });
  for (const difficulty of ['easy', 'medium']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'addition');
    entries.forEach((lesson, index) => {
      const plan = LESSONS[lesson.id];
      assert.ok(plan, `${lesson.id}: no plan`);
      lesson.skillId = plan.skill;
      lesson.prerequisiteSkillIds = index ? [entries[index - 1].skillId] : [];
      lesson.review = !!plan.review;
      if (plan.title) lesson.title = trio(plan.title);
      lesson.description = trio(plan.description);
      const title = lesson.title;
      for (const level of lesson.levels.filter(l => l.kind === 'challenge')) {
        level.title = { en: `${title.en}: against the clock`, lv: `${title.lv}: sacensība ar laiku`, ru: `${title.ru ?? title.en}: на время` };
        level.description = { en: 'Solve the puzzle before time runs out.', lv: 'Atrisini uzdevumu, pirms beidzas laiks.', ru: 'Реши задачу, пока не вышло время.' };
      }
      const pick = kind => lesson.levels.filter(l => l.kind === kind && (kind !== 'practice' || l.puzzleIds.length === 1)).flatMap(l => l.puzzleIds);
      const ids = [...pick('practice'), ...pick('boss'), ...pick('challenge'), ...pathExtras[lesson.id]];
      assert.equal(ids.length, 10, `${lesson.id}: ten puzzles`);
      const previous = index ? entries[index - 1].skillId : undefined;
      for (const locale of ['en', 'lv']) {
        const byId = new Map(puzzles[locale][difficulty].map(p => [p.id, p]));
        if (plan.bridge) {
          // The equation board belongs to the bridge pilot. Its numbers climb gently here: x + b = c, always with one x.
          ids.forEach((id, slot) => {
            const p = byId.get(id), [b, x] = EQUATIONS[difficulty][slot], line = W(...BOARD[difficulty][slot]);
            assert.ok(line.en.startsWith(`${difficulty === 'easy' ? '□' : 'x'} + ${b} = ${x + b}.`), `${id}: the question opens with its equation`);
            Object.assign(p.payload, { a: 1, b, c: x + b });
            p.question = line[locale];
            // Owner decision (2026-12-09): easy and medium boards are answered by typing the hidden number; the scale shows it.
            if ([0, 3, 6, 8, 9].includes(slot)) p.response = { kind: 'write', answer: String(x), format: 'number' };
            additionBoardIds.add(id);
            p.topic = 'addition';
            p.hint = (difficulty === 'easy' ? HINT.equationEasy : HINT.equationBig)[locale];
            p.explanation = (difficulty === 'easy' ? boxExp : equationExp)(b, x)[locale];
            p.learning = { ...p.learning, prerequisiteSkillIds: [...lesson.prerequisiteSkillIds], skillId: lesson.skillId,
              role: slot === 5 ? 'review' : slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice' };
          });
          continue;
        }
        const specs = reword(plan.puzzles(), SAY[lesson.id], lesson.id);
        assert.equal(specs.length, 10);
        specs.forEach((spec, slot) => {
          if (difficulty === 'easy') checkEasyLength(spec, ids[slot]);
          fill(byId.get(ids[slot]), spec, locale, learning({ ...plan, review: plan.review }, spec, slot, previous), lesson.prerequisiteSkillIds);
        });
      }
      if (plan.bridge) {
        ids.forEach((id, slot) => russianOverrides.set(id, { question: BOARD[difficulty][slot][2], hint: (difficulty === 'easy' ? HINT.equationEasy : HINT.equationBig).ru, explanation: (difficulty === 'easy' ? boxExp : equationExp)(...EQUATIONS[difficulty][slot]).ru }));
        return;
      }
      reword(plan.puzzles(), SAY[lesson.id], lesson.id).forEach((spec, slot) => russianOverrides.set(ids[slot], { question: spec.q.ru, hint: spec.hint.ru, explanation: spec.exp.ru }));
    });
  }
  assert.deepEqual(tooLong, [], 'Easy questions stay within 12 words');
}
