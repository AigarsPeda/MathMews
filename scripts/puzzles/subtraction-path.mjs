import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { russianOverrides } from './russian-content.mjs';
import { W, en, lvN, lvA, ruN, ruA, choicesNear, fill, trio, reword } from './addition-path.mjs';

/**
 * The subtraction learning path (easy and medium), wave 2. One idea per lesson, small steps, repetition.
 * Every lesson keeps its eight path puzzles plus two path reviews, so saved ids stay valid.
 * Slot order: practice 1-4, boss 1-3 (the second one reviews the previous skill), challenge, review 1-2.
 * Russian is written here with ruForm, so every count agrees with its noun.
 */

// ---------- hints: one technique per skill, never an answer ----------
const HINT = {
  take: W('Count all the objects. Cover the ones that go away, then count what is left.',
    'Saskaiti visus priekšmetus. Aizsedz tos, kas aiziet, un saskaiti, cik paliek.',
    'Посчитай все предметы. Закрой те, что убрали, и посчитай, сколько осталось.'),
  back: W('Start at the first number. Hop back one step at a time and count each hop.',
    'Sāc no pirmā skaitļa. Lec atpakaļ pa vienam solim un skaiti katru lēcienu.',
    'Начни с первого числа. Прыгай назад по одному шагу и считай каждый прыжок.'),
  ten: W('Look at the ones in the first number. Take away only those ones.',
    'Paskaties uz vieniem pirmajā skaitlī. Atņem tikai tos vienus.',
    'Посмотри на единицы в первом числе. Вычти только эти единицы.'),
  across: W('Go down to ten first. Then take away the rest of the amount.',
    'Vispirms nonāc līdz desmit. Tad atņem atlikušo daudzumu.',
    'Сначала дойди до десяти. Потом вычти остаток.'),
  gone: W('Count up from the smaller number to the bigger one. The steps you count are what was taken away.',
    'Skaiti uz priekšu no mazākā skaitļa līdz lielākajam. Saskaitītie soļi ir tas, kas atņemts.',
    'Досчитай от меньшего числа до большего. Сколько шагов насчитал, столько и убрали.'),
  compare: W('Match the two groups one to one. The ones without a partner show how many more.',
    'Salīdzini abas grupas pa pāriem. Priekšmeti bez pāra rāda, cik vairāk.',
    'Составь пары из предметов двух групп. Предметы без пары показывают, на сколько больше.'),
  check: W('Add the answer to the number that was taken away. If you get the first number, the subtraction is right.',
    'Pieskaiti atbildi pie atņemtā skaitļa. Ja sanāk pirmais skaitlis, atņemšana ir pareiza.',
    'Прибавь ответ к вычтенному числу. Если получилось первое число, вычитание верное.'),
  fix: W('Count back from the first number to test the answer. If you land on another number, the answer is wrong.',
    'Pārbaudi atbildi, skaitot atpakaļ no pirmā skaitļa. Ja nonāc pie cita skaitļa, atbilde ir nepareiza.',
    'Проверь ответ: считай назад от первого числа. Если попал в другое число, ответ неверный.'),
  story: W('Find the two numbers in the story. If some go away or you compare two amounts, subtract.',
    'Atrodi stāstā abus skaitļus. Ja daļa pazūd vai jāsalīdzina divi daudzumi, atņem.',
    'Найди в истории два числа. Если часть убрали или сравнивают два количества, вычти.'),
  mix: W('Pick the method that fits: take away, count back, go to ten first, or count up.',
    'Izvēlies piemērotu paņēmienu: atņem, skaiti atpakaļ, vispirms nonāc līdz desmit vai skaiti uz priekšu.',
    'Выбери подходящий способ: убери, считай назад, сначала дойди до десяти или досчитай до большего числа.'),
  // medium
  tens: W('Subtract the tens from the tens. The ones stay the same.',
    'Atņem desmitus no desmitiem. Vieni paliek tādi paši.',
    'Вычти десятки из десятков. Единицы не меняются.'),
  twoDigit: W('Take away the tens first, then the ones.',
    'Vispirms atņem desmitus, tad vienus.',
    'Сначала вычти десятки, потом единицы.'),
  cross: W('Hop back to the ten below first. Then hop back the rest.',
    'Vispirms lec atpakaļ līdz desmitam zem skaitļa. Tad lec atpakaļ pārējo.',
    'Сначала прыгни назад до ближайшего десятка. Потом прыгни назад на остаток.'),
  build: W('Count the tens first, then the ones.',
    'Vispirms saskaiti desmitus, tad vienus.',
    'Сначала посчитай десятки, потом единицы.'),
  split: W('Trading one ten for ten ones keeps the same amount.',
    'Ja vienu desmitu samaina pret desmit vieniem, daudzums nemainās.',
    'Если обменять один десяток на десять единиц, количество не изменится.'),
  exchange: W('If there are not enough ones, exchange one ten for ten ones. Then take away what you need.',
    'Ja vienu nepietiek, samaini vienu desmitu pret desmit vieniem. Tad atņem vajadzīgo daudzumu.',
    'Если единиц не хватает, обмени один десяток на десять единиц. Потом вычти нужное.'),
  parts: W('Split the second number into tens and ones. Take away the tens first, then the ones.',
    'Sadali otro skaitli desmitos un vienos. Vispirms atņem desmitus, tad vienus.',
    'Раздели второе число на десятки и единицы. Сначала вычти десятки, потом единицы.'),
  countUp: W('Count up from the smaller number to the next ten, then on to the bigger number. Add the two steps.',
    'Skaiti uz priekšu no mazākā skaitļa līdz nākamajam desmitam un tālāk līdz lielākajam. Saskaiti abus soļus.',
    'Досчитай от меньшего числа до следующего десятка, а потом до большего. Сложи оба шага.'),
  checkBig: W('Add the answer to the number you took away. If you get the first number, the subtraction is right.',
    'Pieskaiti atbildi pie atņemtā skaitļa. Ja sanāk pirmais skaitlis, atņemšana ir pareiza.',
    'Прибавь ответ к вычтенному числу. Если получилось первое число, вычитание верное.'),
  fixBig: W('Check the ones first. If there are too few ones, a ten must be exchanged. Then check the tens.',
    'Vispirms pārbaudi vienus. Ja vienu nepietiek, jāsamaina desmits. Tad pārbaudi desmitus.',
    'Сначала проверь единицы. Если их не хватает, нужно обменять десяток. Потом проверь десятки.'),
  storyBig: W('Find the numbers in the story. If something goes away, subtract. Use tens and ones if that helps.',
    'Atrodi stāstā skaitļus. Ja kaut kas pazūd, atņem. Ja tā ir ērtāk, sadali desmitos un vienos.',
    'Найди в истории числа. Если что-то убрали, вычти. Если так удобнее, раздели на десятки и единицы.'),
  story2: W('Find what happens first and what happens next. Work one step at a time.',
    'Atrodi, kas notiek vispirms un kas notiek pēc tam. Strādā pa vienam solim.',
    'Найди, что происходит сначала, а что потом. Решай по одному шагу.'),
  below: W('Count back one step at a time. When you pass zero, keep counting: the numbers below zero have a minus sign.',
    'Skaiti atpakaļ pa vienam solim. Kad šķērsosi nulli, turpini skaitīt: skaitļiem zem nulles ir mīnusa zīme.',
    'Считай назад по одному шагу. Когда пройдёшь ноль, продолжай: у чисел меньше нуля есть минус.'),
};

const eq = (a, b, r) => `${a} − ${b} = ${r}`;
const sum = (a, b, r) => `${a} + ${b} = ${r}`;
const wrongPool = (a, b, avoid) => [a - b + 1, a - b - 1, a + b, a - b + 2, a - b - 2].filter(n => n >= 0 && n !== a - b && n !== avoid);

// ---------- easy: take away with a picture ----------
const TAKE = {
  cookie: (a, b) => W(`The cat has ${a} ${en('cookie', a)}. It eats ${b}. How many are left?`, `Kaķim ir ${a} ${lvN('cookie', a)}. Tas apēd ${b}. Cik palika?`, `У кота ${a} ${ruN('cookie', a)}. Он съедает ${b}. Сколько осталось?`),
  mouse: (a, b) => W(`The cat has ${a} ${a === 1 ? 'mouse' : 'mice'}. It hides ${b}. How many are left?`, `Kaķim ir ${a} ${lvN('mouse', a)}. Tas paslēpj ${b}. Cik palika?`, `У кота ${a} ${ruN('mouse', a)}. Он прячет ${b}. Сколько осталось?`),
  ball: (a, b) => W(`Anna has ${a} ${en('ball', a)}. She gives ${b} away. How many are left?`, `Annai ir ${a} ${lvN('ball', a)}. Viņa atdod ${b}. Cik palika?`, `У Анны ${a} ${ruN('ball', a)}. Она отдаёт ${b}. Сколько осталось?`),
  ribbon: (a, b) => W(`The cat has ${a} ${en('ribbon', a)}. It loses ${b}. How many are left?`, `Kaķim ir ${a} ${lvN('ribbon', a)}. Tas pazaudē ${b}. Cik palika?`, `У кота ${a} ${ruN('ribbon', a)}. Он теряет ${b}. Сколько осталось?`),
  star: (a, b) => W(`Max has ${a} ${en('star', a)}. He gives ${b} away. How many are left?`, `Maksam ir ${a} ${lvN('star', a)}. Viņš atdod ${b}. Cik palika?`, `У Макса ${a} ${ruN('star', a)}. Он отдаёт ${b}. Сколько осталось?`),
  shell: (a, b) => W(`Anna has ${a} ${en('shell', a)}. Minka takes ${b}. How many are left?`, `Annai ir ${a} ${lvN('shell', a)}. Minka paņem ${b}. Cik palika?`, `У Анны ${a} ${ruN('shell', a)}. Минка забирает ${b}. Сколько осталось?`),
  leaf: (a, b) => W(`A tree has ${a} ${en('leaf', a)}. ${b} fall off. How many are left?`, `Kokam ir ${a} ${lvN('leaf', a)}. Nokrīt ${b}. Cik palika?`, `На дереве ${a} ${ruN('leaf', a)}. Упало ${b}. Сколько осталось?`),
  plant: (a, b) => W(`Max has ${a} ${en('plant', a)}. He sells ${b}. How many are left?`, `Maksam ir ${a} ${lvN('plant', a)}. Viņš pārdod ${b}. Cik palika?`, `У Макса ${a} ${ruN('plant', a)}. Он продаёт ${b}. Сколько осталось?`),
  coin: (a, b) => W(`Anna has ${a} ${en('coin', a)}. She spends ${b}. How many are left?`, `Annai ir ${a} ${lvN('coin', a)}. Viņa iztērē ${b}. Cik palika?`, `У Анны ${a} ${ruN('coin', a)}. Она тратит ${b}. Сколько осталось?`),
  book: (a, b) => W(`Max has ${a} ${en('book', a)}. He gives ${b} away. How many are left?`, `Maksam ir ${a} ${lvN('book', a)}. Viņš atdod ${b}. Cik palika?`, `У Макса ${a} ${ruN('book', a)}. Он отдаёт ${b}. Сколько осталось?`),
  parcel: (a, b) => W(`Anna has ${a} ${en('parcel', a)}. She sends ${b}. How many are left?`, `Annai ir ${a} ${lvN('parcel', a)}. Viņa nosūta ${b}. Cik palika?`, `У Анны ${a} ${ruN('parcel', a)}. Она отправляет ${b}. Сколько осталось?`),
};
const takeExp = (a, b) => W(`${a} take away ${b} leaves ${a - b}. ${eq(a, b, a - b)}.`, `No ${a} atņem ${b}, un paliek ${a - b}. ${eq(a, b, a - b)}.`, `Из ${a} убрали ${b}, осталось ${a - b}. ${eq(a, b, a - b)}.`);
const toTenExp = (a, b) => W(`${a} is 10 and ${b} more. Take away the ${b}, and 10 is left. ${eq(a, b, 10)}.`, `${a} ir 10 un vēl ${b}. Atņem ${b}, un paliek 10. ${eq(a, b, 10)}.`, `В числе ${a} есть 10 и ещё ${b}. Убери ${b}, и останется 10. ${eq(a, b, 10)}.`);
const acrossExp = (a, b) => {
  const t = a - 10, rest = b - t, r = a - b;
  assert.ok(t >= 1 && rest >= 1 && r < 10);
  return W(`First take away ${t} to reach 10. Then take away ${rest} more: 10 − ${rest} = ${r}. ${eq(a, b, r)}.`,
    `Vispirms atņem ${t}, lai nonāktu pie 10. Tad atņem vēl ${rest}: 10 − ${rest} = ${r}. ${eq(a, b, r)}.`,
    `Сначала убери ${t}, чтобы получилось 10. Потом убери ещё ${rest}: 10 − ${rest} = ${r}. ${eq(a, b, r)}.`);
};
const hopExp = (a, b) => {
  const hops = Array.from({ length: b }, (_, i) => a - i - 1).join(', ');
  return W(`Start at ${a} and hop back ${b}: ${hops}. ${eq(a, b, a - b)}.`, `Sāc no ${a} un lec ${b} atpakaļ: ${hops}. ${eq(a, b, a - b)}.`, `Начни с ${a} и прыгни назад на ${b}: ${hops}. ${eq(a, b, a - b)}.`);
};
const goneExp = (a, r) => W(`Count up from ${r} to ${a}: that is ${a - r} more. ${eq(a, a - r, r)}.`, `Skaiti no ${r} līdz ${a}: tas ir vēl ${a - r}. ${eq(a, a - r, r)}.`, `Посчитай от ${r} до ${a}: это ещё ${a - r}. ${eq(a, a - r, r)}.`);
const compareExp = (a, b) => W(`Match each of the ${b} with one of the ${a}. ${a - b} are left over. ${eq(a, b, a - b)}.`, `Sapāro katru no ${b} ar vienu no ${a}. Bez pāra paliek ${a - b}. ${eq(a, b, a - b)}.`, `Поставь в пару каждый из ${b} с одним из ${a}. Без пары остаётся ${a - b}. ${eq(a, b, a - b)}.`);

/** An object story with the take_away picture. */
function takePic(o, a, b, { hint = HINT.take, exp = takeExp(a, b), review } = {}) {
  const r = a - b;
  assert.ok(a <= 20 && r >= 1);
  return { type: 'multiple_choice', topic: 'subtraction', q: TAKE[o](a, b), hint, exp, choices: choicesNear(r, [r + 1, r > 1 ? r - 1 : r + 2]), correctIndex: 0,
    taskVisual: { kind: 'take_away', left: a, right: b, object: o }, rep: 'objects', steps: 1, review };
}
function hop(a, b, { hint = HINT.back, exp = hopExp(a, b), review } = {}) {
  return { type: 'number_line', topic: 'subtraction', hint, exp,
    q: W(`The cat hops ${b} back from ${a}. Where does it land?`, `Kaķis lec ${b} ${lvCount(b, 'soli', 'soļus')} atpakaļ no ${a}. Kur tas nonāk?`, `От ${a} кот прыгает назад на ${b}. Где он окажется?`),
    payload: { start: a, jump: -b, min: 0, max: a > 10 ? 20 : 10, correctValue: a - b }, rep: 'number-line', steps: 1, review };
}
function balSub(a, r, { hint = HINT.gone, review } = {}) {
  const x = a - r;
  return { type: 'balance', topic: 'subtraction', hint, exp: goneExp(a, r), correctIndex: 0, rep: 'symbols', steps: 1, review,
    q: W(`${a} − ? = ${r}. Which number is hiding?`, `${a} − ? = ${r}. Kurš skaitlis ir paslēpies?`, `${a} − ? = ${r}. Какое число спряталось?`),
    payload: { leftDisplay: `${a} − ?`, rightValue: r, choices: choicesNear(x, [x + 1, x > 1 ? x - 1 : x + 2]) } };
}
const GONE_OBJ = { ball: 'ball', star: 'star', cookie: 'cookie', book: 'book', shell: 'shell', ribbon: 'ribbon' };
function gone(o, a, r, { review } = {}) {
  assert.ok(GONE_OBJ[o] && a <= 20);
  const x = a - r;
  return { type: 'multiple_choice', topic: 'subtraction', hint: HINT.gone, exp: goneExp(a, r), rep: 'objects', steps: 1, review,
    q: W(`Anna had ${a} ${en(o, a)}. Now ${r} are left. How many are gone?`, `Annai bija ${a} ${lvN(o, a)}. Tagad ir ${r}. Cik pazuda?`, `У Анны было ${a} ${ruN(o, a)}. Осталось ${r}. Сколько пропало?`),
    choices: choicesNear(x, [x + 1, x > 1 ? x - 1 : x + 2]), correctIndex: 0, taskVisual: { kind: 'take_away', left: a, right: r, object: o } };
}
function cmp(o, a, b, who, { review } = {}) {
  const max = who === 'max';
  return { type: 'multiple_choice', topic: 'subtraction', hint: HINT.compare, exp: compareExp(a, b), rep: 'objects', steps: 1, review,
    q: max ? W(`Max has ${a} ${en(o, a)}. Anna has ${b}. How many more has Max?`, `Maksam ir ${a} ${lvN(o, a)}. Annai ir ${b}. Par cik vairāk ir Maksam?`, `У Макса ${a} ${ruN(o, a)}. У Анны ${b}. На сколько больше у Макса?`)
      : W(`Anna has ${a} ${en(o, a)}, Max ${b}. How many more does Anna have?`, `Annai ir ${a} ${lvN(o, a)}. Maksam ir ${b}. Par cik Annai ir vairāk?`, `У Анны ${a} ${ruN(o, a)}. У Макса ${b}. На сколько больше у Анны?`),
    choices: choicesNear(a - b, [a - b + 1, a - b > 1 ? a - b - 1 : a - b + 2]), correctIndex: 0, taskVisual: { kind: 'compare', left: a, right: b, object: o, owners: [who, max ? 'anna' : 'max'] } };
}
const NAMES = { anna: ['Anna', 'Anna', 'Анна', 'her', 'viņas', 'Её', 'вычла'], minka: ['Minka', 'Minka', 'Минка', 'her', 'viņas', 'Её', 'вычла'], max: ['Max', 'Makss', 'Макс', 'his', 'viņa', 'Его', 'вычел'] };
function tf(who, a, b, claimed, { hint = HINT.check, big = false, review } = {}) {
  const r = a - b, ok = claimed === r, n = NAMES[who];
  return { type: 'true_false', topic: 'subtraction', isTrue: ok, hint, rep: 'symbols', steps: big ? 2 : 1, review,
    q: W(`${n[0]} took ${b} from ${a}. Is ${n[3]} answer right?`, `${n[1]} no ${a} atņēma ${b}. Vai ${n[4]} atbilde ir pareiza?`, `${n[2]} ${n[6]} ${b} из ${a}. ${n[5]} ответ верный?`),
    exp: ok ? W(`Yes. ${sum(r, b, a)}, so ${eq(a, b, r)}.`, `Jā. ${sum(r, b, a)}, tātad ${eq(a, b, r)}.`, `Да. ${sum(r, b, a)}, значит, ${eq(a, b, r)}.`)
      : W(`No. ${eq(a, b, r)}, not ${claimed}. Check: ${sum(r, b, a)}.`, `Nē. ${eq(a, b, r)}, nevis ${claimed}. Pārbaude: ${sum(r, b, a)}.`, `Нет. ${eq(a, b, r)}, а не ${claimed}. Проверка: ${sum(r, b, a)}.`),
    payload: { statement: eq(a, b, claimed) } };
}
function fixSub(a, b, wrong, { hint = HINT.fix, big = false, why, review } = {}) {
  const r = a - b;
  assert.notEqual(wrong, r);
  const others = wrongPool(a, b, wrong);
  const reason = why ?? W('', '', '');
  const exp = W(`${reason.en}${eq(a, b, r)}, not ${wrong}. Check: ${sum(r, b, a)}.`, `${reason.lv}${eq(a, b, r)}, nevis ${wrong}. Pārbaude: ${sum(r, b, a)}.`, `${reason.ru}${eq(a, b, r)}, а не ${wrong}. Проверка: ${sum(r, b, a)}.`);
  return { type: 'fix_mistake', topic: 'subtraction', hint, rep: 'symbols', steps: big ? 2 : 1, review, exp,
    q: W(`Minka got ${a} − ${b} wrong. Which answer is right?`, `Minka nepareizi atņēma ${b} no ${a}. Kura atbilde ir pareiza?`, `Минка неверно вычла ${b} из ${a}. Какой ответ верный?`),
    payload: { wrongWork: [eq(a, b, wrong)], choices: [eq(a, b, r), eq(a, b, others[0]), eq(a, b, others[1])] }, correctIndex: 0 };
}
const ADDED = W('Minka added instead of taking away. ', 'Minka saskaitīja, nevis atņēma. ', 'Минка сложила вместо того, чтобы вычесть. ');
const OFFONE = W('Minka counted one step too many or too few. ', 'Minka nosaskaitīja par vienu soli vairāk vai mazāk. ', 'Минка насчитала на один шаг больше или меньше. ');

// ---------- easy: stories with the take_away picture ----------
const STORY = {
  bus: (a, b) => ({ o: 'guest', q: W(`${a} children ride the bus. ${b} get off. How many now?`, `Autobusā brauc ${a} ${lvCount(a, 'bērns', 'bērni')}. ${b} izkāpj. Cik tagad?`, `В автобусе едут ${a} ${ruForm(a, 'ребёнок', 'ребёнка', 'детей')}. Выходят ${b}. Сколько теперь?`) }),
  coins: (a, b) => ({ o: 'coin', q: W(`Max has ${a} coins. He spends ${b}. How many coins now?`, `Maksam ir ${a} ${lvCount(a, 'monēta', 'monētas')}. Viņš iztērē ${b}. Cik monētu tagad?`, `У Макса ${a} ${ruForm(a, 'монета', 'монеты', 'монет')}. Он тратит ${b}. Сколько монет теперь?`) }),
  cookies: (a, b) => ({ o: 'cookie', q: W(`Anna bakes ${a} cookies. Max eats ${b}. How many are left?`, `Anna izcep ${a} ${lvA('cookie', a)}. Makss apēd ${b}. Cik palika?`, `Анна испекла ${a} ${ruA('cookie', a)}. Макс съел ${b}. Сколько осталось?`) }),
  books: (a, b) => ({ o: 'book', q: W(`A shelf has ${a} books. Max takes ${b}. How many are left?`, `Plauktā ir ${a} ${lvCount(a, 'grāmata', 'grāmatas')}. Makss paņem ${b}. Cik palika?`, `На полке ${a} ${ruForm(a, 'книга', 'книги', 'книг')}. Макс берёт ${b}. Сколько осталось?`) }),
  flowers: (a, b) => ({ o: 'plant', q: W(`Anna picks ${a} flowers. She gives ${b} away. How many are left?`, `Anna noplūc ${a} ${lvA('plant', a)}. Viņa atdod ${b}. Cik palika?`, `Анна сорвала ${a} ${ruA('plant', a)}. Она отдала ${b}. Сколько осталось?`) }),
  stars: (a, b) => ({ o: 'star', q: W(`The cat has ${a} stars. It loses ${b}. How many are left?`, `Kaķim ir ${a} ${lvN('star', a)}. Tas pazaudē ${b}. Cik palika?`, `У кота ${a} ${ruN('star', a)}. Он теряет ${b}. Сколько осталось?`) }),
};
function story(kind, a, b, { hint = HINT.story, exp = takeExp(a, b), review, rep = 'objects' } = {}) {
  const { o, q } = STORY[kind](a, b), r = a - b;
  assert.ok(a <= 20);
  return { type: 'multiple_choice', topic: 'subtraction', q, hint, exp, choices: choicesNear(r, [r + 1, r > 1 ? r - 1 : r + 2]), correctIndex: 0,
    taskVisual: { kind: 'take_away', left: a, right: b, object: o }, rep, steps: 1, review };
}

// ---------- medium makers ----------
const tens = n => Math.floor(n / 10), ones = n => n % 10;
/** Tens only is one step. A second two-digit number, or ones that are too few, make two. */
const subSteps = (a, b) => b % 10 === 0 ? 1 : b >= 10 || ones(a) < ones(b) ? 2 : 1;
const tensExp = (a, b) => {
  const ta = tens(a), tb = tens(b), d = ta - tb;
  return W(`${ta} tens take away ${tb} tens leaves ${d} tens. ${eq(a, b, a - b)}.`,
    `No ${ta} ${lvCount(ta, 'desmita', 'desmitiem')} atņem ${tb} ${lvCount(tb, 'desmitu', 'desmitus')}, un paliek ${d} ${lvCount(d, 'desmits', 'desmiti')}. ${eq(a, b, a - b)}.`,
    `Из ${ta} ${ruForm(ta, 'десятка', 'десятков', 'десятков')} вычти ${tb}: останется ${d} ${ruForm(d, 'десяток', 'десятка', 'десятков')}. ${eq(a, b, a - b)}.`);
};
const partsExp = (a, b) => {
  const t = tens(b) * 10, o = ones(b), mid = a - t, r = a - b;
  return o === 0 ? tensExp(a, b)
    : W(`First take away ${t}: ${a} − ${t} = ${mid}. Then take away ${o}: ${mid} − ${o} = ${r}. So ${eq(a, b, r)}.`,
      `Vispirms atņem ${t}: ${a} − ${t} = ${mid}. Tad atņem ${o}: ${mid} − ${o} = ${r}. Tātad ${eq(a, b, r)}.`,
      `Сначала вычти ${t}: ${a} − ${t} = ${mid}. Потом вычти ${o}: ${mid} − ${o} = ${r}. Значит, ${eq(a, b, r)}.`);
};
const crossExp = (a, b) => {
  const o = ones(a), r = a - b, first = a - o;
  assert.ok(b > o && b < 10);
  return W(`Hop back ${o} to ${first}. Then hop back ${b - o} more to ${r}. ${eq(a, b, r)}.`, `Lec atpakaļ ${o} līdz ${first}. Tad lec atpakaļ vēl ${b - o} līdz ${r}. ${eq(a, b, r)}.`,
    `Прыгни назад на ${o} до ${first}. Потом ещё назад на ${b - o} до ${r}. ${eq(a, b, r)}.`);
};
const exchangeExp = (a, b) => {
  const r = a - b, t = tens(r), o = ones(r);
  return ones(a) < ones(b)
    ? W(`There are not enough ones, so exchange 1 ten for 10 ones. ${eq(a, b, r)}. ${t} × 10 + ${o} = ${r}.`, `Vienu nepietiek, tāpēc samaini 1 desmitu pret 10 vieniem. ${eq(a, b, r)}. ${t} × 10 + ${o} = ${r}.`,
      `Единиц не хватает, поэтому обменяй 1 десяток на 10 единиц. ${eq(a, b, r)}. ${t} × 10 + ${o} = ${r}.`)
    : W(`Take away ${tens(b)} ${tens(b) === 1 ? 'ten' : 'tens'} and ${ones(b)} ${ones(b) === 1 ? 'one' : 'ones'}. ${eq(a, b, r)}. ${t} × 10 + ${o} = ${r}.`, `Atņem ${tens(b)} ${lvCount(tens(b), 'desmitu', 'desmitus')} un ${ones(b)} ${lvCount(ones(b), 'vienu', 'vienus')}. ${eq(a, b, r)}. ${t} × 10 + ${o} = ${r}.`,
      `Убери ${tens(b)} ${ruForm(tens(b), 'десяток', 'десятка', 'десятков')} и ${ones(b)} ${ruForm(ones(b), 'единицу', 'единицы', 'единиц')}. ${eq(a, b, r)}. ${t} × 10 + ${o} = ${r}.`);
};
const countUpExp = (a, b) => {
  const r = a - b, up = Math.ceil((b + 1) / 10) * 10, first = up - b, second = a - up;
  return second <= 0 || first >= r || (ones(a) === 0 && ones(b) === 0) ? W(`Count up from ${b} to ${a}: that is ${r}. ${eq(a, b, r)}.`, `Skaiti uz priekšu no ${b} līdz ${a}: tas ir ${r}. ${eq(a, b, r)}.`, `Досчитай от ${b} до ${a}: получается ${r}. ${eq(a, b, r)}.`)
    : W(`From ${b} up to ${up} is ${first}, and from ${up} up to ${a} is ${second}. ${first} + ${second} = ${r}, so ${eq(a, b, r)}.`,
      `No ${b} līdz ${up} ir ${first}, un no ${up} līdz ${a} ir ${second}. ${first} + ${second} = ${r}, tātad ${eq(a, b, r)}.`,
      `От ${b} до ${up} будет ${first}, а от ${up} до ${a} будет ${second}. ${first} + ${second} = ${r}, значит, ${eq(a, b, r)}.`);
};
const stepsOf = (a, b) => subSteps(a, b);

// Wave 14: a one-line situation above the place-value board; the equation stays, and review cards keep the bare drill.
const PLACE_SUB_STORY = {
  '42-17': ['Max has 42 marbles and gives 17 to Anna.', 'Maksam ir 42 bumbiņas, un 17 no tām viņš iedod Annai.', 'У Макса 42 шарика, 17 из них он отдаёт Анне.'],
  '51-24': ['A book has 51 pages. Anna has read 24.', 'Grāmatā ir 51 lappuse. Anna ir izlasījusi 24.', 'В книге 51 страница. Анна прочитала 24.'],
  '50-20': ['The cat has 50 treats and eats 20.', 'Kaķim ir 50 gardumi, un tas apēd 20.', 'У кота 50 лакомств, он съедает 20.'],
  '70-30': ['Anna has 70 cents and spends 30.', 'Annai ir 70 centi, un viņa iztērē 30.', 'У Анны 70 центов, она тратит 30.'],
  '90-70': ['A jar holds 90 sweets. Max hands out 70 at his party.', 'Burkā ir 90 konfektes. Makss ballītē izdala 70.', 'В банке 90 конфет. На празднике Макс раздаёт 70.'],
  '80-30': ['Max’s game has 80 levels. He has finished 30.', 'Maksa spēlē ir 80 līmeņi. 30 viņš jau ir izgājis.', 'В игре Макса 80 уровней. 30 он уже прошёл.'],
  '46-13': ['Anna picks 46 strawberries and eats 13.', 'Anna salasa 46 zemenes un 13 apēd.', 'Анна собирает 46 ягод клубники и 13 съедает.'],
  '58-23': ['Minka has 58 stickers and puts 23 in her album.', 'Minkai ir 58 uzlīmes, 23 no tām viņa ielīmē albumā.', 'У Минки 58 наклеек, 23 она вклеивает в альбом.'],
};
function pv(a, b, { guided = true, hint, exp = exchangeExp(a, b), review } = {}) {
  const story = PLACE_SUB_STORY[`${a}-${b}`];
  // No-break spaces keep the equation on one line under the story.
  const eqLine = `${a}\u00a0−\u00a0${b}\u00a0=\u00a0?`;
  const q = story ? W(`${story[0]} ${eqLine}`, `${story[1]} ${eqLine}`, `${story[2]} ${eqLine}`) : W(`${a} − ${b} = ?`, `${a} − ${b} = ?`, `${a} − ${b} = ?`);
  return { type: 'place_value', topic: 'subtraction', hint: hint ?? (ones(a) < ones(b) ? HINT.exchange : HINT.tens), helpTemplate: 'base_ten_subtract', q,
    exp: b % 10 === 0 ? tensExp(a, b) : exp, payload: { mode: 'subtract', start: a, operand: b, guided }, rep: 'objects', steps: stepsOf(a, b), review };
}
function pvBuild(n) {
  return { type: 'place_value', topic: 'subtraction', hint: HINT.build, helpTemplate: 'base_ten_build', q: W(`Build ${n} with tens and ones.`, `Izveido ${n} ar desmitiem un vieniem.`, `Собери ${n} из десятков и единиц.`),
    exp: W(`${tens(n)} tens and ${ones(n)} ones make ${n}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`, `${tens(n)} ${lvCount(tens(n), 'desmits', 'desmiti')} un ${ones(n)} ${lvCount(ones(n), 'viens', 'vieni')} ir ${n}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`,
      `${tens(n)} ${ruForm(tens(n), 'десяток', 'десятка', 'десятков')} и ${ones(n)} ${ruForm(ones(n), 'единица', 'единицы', 'единиц')} дают ${n}. ${tens(n)} × 10 + ${ones(n)} = ${n}.`),
    payload: { mode: 'build', start: n, guided: true }, rep: 'objects', steps: 1 };
}
function pvSplit(n) {
  const t = tens(n) - 1, o = ones(n) + 10;
  return { type: 'place_value', topic: 'subtraction', hint: HINT.split, helpTemplate: 'base_ten_split', q: W('Tap the bottom bar to split one ten into 10 ones.', 'Pieskaries apakšējai joslai, lai sadalītu vienu desmitu 10 vienos.', 'Нажми на нижнюю полоску, чтобы разбить десяток на 10 единиц.'),
    exp: W(`1 ten is 10 ones, so ${n} is ${t} tens and ${o} ones. ${t} × 10 + ${o} = ${n}.`, `1 desmits ir 10 vieni, tāpēc ${n} ir ${t} ${lvCount(t, 'desmits', 'desmiti')} un ${o} ${lvCount(o, 'viens', 'vieni')}. ${t} × 10 + ${o} = ${n}.`,
      `1 десяток — это 10 единиц, поэтому ${n} состоит из ${t} ${ruForm(t, 'десятка', 'десятков', 'десятков')} и ${o} ${ruForm(o, 'единицы', 'единиц', 'единиц')}. ${t} × 10 + ${o} = ${n}.`),
    payload: { mode: 'split', start: n, guided: true }, rep: 'objects', steps: 1 };
}

const MSTORY = {
  shop: (a, b) => W(`Max has €${a}. A game costs €${b}. How much is left?`, `Maksam ir ${a} €. Spēle maksā ${b} €. Cik naudas paliek?`, `У Макса ${a} €. Игра стоит ${b} €. Сколько денег осталось?`),
  seats: (a, b) => W(`A bus has ${a} seats. ${b} are taken. How many seats are free?`, `Autobusā ir ${a} ${lvCount(a, 'vieta', 'vietas')}. ${b} ${lvCount(b, 'vieta ir aizņemta', 'vietas ir aizņemtas')}. Cik vietu ir brīvas?`,
    `В автобусе ${a} ${ruForm(a, 'место', 'места', 'мест')}. ${b} ${ruForm(b, 'место занято', 'места заняты', 'мест занято')}. Сколько мест свободно?`),
  pages: (a, b) => W(`Anna has a book with ${a} pages. She has read ${b}. How many pages are left?`, `Annas grāmatā ir ${a} ${lvCount(a, 'lappuse', 'lappuses')}. Viņa ir izlasījusi ${b}. Cik lappušu vēl jāizlasa?`,
    `В книге у Анны ${a} ${ruForm(a, 'страница', 'страницы', 'страниц')}. Она прочитала ${b}. Сколько страниц осталось?`),
  stickers: (a, b) => W(`Minka has ${a} stickers. She gives ${b} to Max. How many does she have now?`, `Minkai ir ${a} ${lvCount(a, 'uzlīme', 'uzlīmes')}. ${b} viņa iedod Maksam. Cik uzlīmju viņai ir tagad?`,
    `У Минки ${a} ${ruForm(a, 'наклейка', 'наклейки', 'наклеек')}. Она отдаёт ${b} Максу. Сколько наклеек у неё теперь?`),
  treats: (a, b) => W(`The cat has ${a} treats. It eats ${b}. How many treats are left?`, `Kaķim ir ${a} ${lvCount(a, 'gardums', 'gardumi')}. Tas apēd ${b}. Cik gardumu paliek?`,
    `У кота ${a} ${ruForm(a, 'лакомство', 'лакомства', 'лакомств')}. Он съедает ${b}. Сколько лакомств осталось?`),
  books: (a, b) => W(`A shelf holds ${a} books. Max takes ${b}. How many books stay on the shelf?`, `Plauktā ir ${a} ${lvCount(a, 'grāmata', 'grāmatas')}. Makss paņem ${b}. Cik grāmatu paliek plauktā?`,
    `На полке ${a} ${ruForm(a, 'книга', 'книги', 'книг')}. Макс берёт ${b}. Сколько книг остаётся на полке?`),
  need: (a, b) => W(`A bike costs €${a}. Anna has saved €${b}. How much more does she need?`, `Velosipēds maksā ${a} €. Annai ir sakrāti ${b} €. Cik vēl trūkst?`, `Велосипед стоит ${a} €. У Анны накоплено ${b} €. Сколько ещё не хватает?`),
  needMax: (a, b) => W(`A ticket costs €${a}. Max has €${b}. How much more does he need?`, `Biļete maksā ${a} €. Maksam ir ${b} €. Cik vēl trūkst?`, `Билет стоит ${a} €. У Макса ${b} €. Сколько ещё не хватает?`),
  trip: (a, b) => W(`A trip is ${a} km long. The bus has driven ${b} km. How many km are left?`, `Ceļš ir ${a} km garš. Autobuss ir nobraucis ${b} km. Cik km vēl jābrauc?`, `Весь путь — ${a} км. Автобус проехал ${b} км. Сколько километров осталось?`),
};
function mStory(kind, a, b, { hint = HINT.storyBig, exp = partsExp(a, b), review, steps = stepsOf(a, b) } = {}) {
  const r = a - b;
  return { type: 'multiple_choice', topic: 'subtraction', q: MSTORY[kind](a, b), hint, exp, choices: choicesNear(r, [r + 10, r > 1 ? r - 1 : r + 2]), correctIndex: 0, rep: 'symbols', steps, review };
}
function mSum(a, b, { hint = HINT.parts, exp = partsExp(a, b), review } = {}) {
  const r = a - b;
  return { type: 'multiple_choice', topic: 'subtraction', hint, q: W(`What is ${a} − ${b}?`, `Cik ir ${a} − ${b}?`, `Сколько будет ${a} − ${b}?`), exp,
    choices: choicesNear(r, [r + 10, r > 1 ? r - 1 : r + 2]), correctIndex: 0, rep: 'symbols', steps: stepsOf(a, b), review };
}
const plainHopExp = (a, b) => W(`Hop back ${b} from ${a} and land on ${a - b}. ${eq(a, b, a - b)}.`, `Lec ${b} ${lvCount(b, 'soli', 'soļus')} atpakaļ no ${a} un nonāc pie ${a - b}. ${eq(a, b, a - b)}.`, `Прыгни назад на ${b} от ${a} и окажешься на ${a - b}. ${eq(a, b, a - b)}.`);
function hopBig(a, b, { hint = HINT.cross, review } = {}) {
  const r = a - b;
  return { type: 'number_line', topic: 'subtraction', hint, exp: b > ones(a) ? crossExp(a, b) : plainHopExp(a, b), review,
    q: W(`Start at ${a} and hop back ${b}. Where do you land?`, `Sāc no ${a} un lec ${b} ${lvCount(b, 'soli', 'soļus')} atpakaļ. Kur tu nonāc?`, `Начни с ${a} и прыгни назад на ${b}. Где ты окажешься?`),
    payload: { start: a, jump: -b, min: tens(r) * 10, max: tens(a) * 10 + 10, correctValue: r }, rep: 'number-line', steps: stepsOf(a, b) };
}
function balBig(a, r, { hint = HINT.countUp, review } = {}) {
  const x = a - r;
  return { type: 'balance', topic: 'subtraction', hint, exp: countUpExp(a, r), correctIndex: 0, rep: 'symbols', steps: 2, review,
    q: W(`${a} − ? = ${r}. Which number is hiding?`, `${a} − ? = ${r}. Kurš skaitlis ir paslēpies?`, `${a} − ? = ${r}. Какое число спряталось?`),
    payload: { leftDisplay: `${a} − ?`, rightValue: r, choices: choicesNear(x, [x + 10, x > 1 ? x - 1 : x + 2]) } };
}
function needStory(kind, a, b, { review, steps = stepsOf(a, a - b) } = {}) {
  // a is the price and b what the player has, so the answer is a − b by counting up from b.
  const r = a - b;
  return { type: 'multiple_choice', topic: 'subtraction', q: MSTORY[kind](a, b), hint: HINT.countUp, exp: countUpExp(a, b), choices: choicesNear(r, [r + 10, r > 1 ? r - 1 : r + 2]), correctIndex: 0, rep: 'symbols', steps: subSteps(a, b), review };
}
function tfBig(who, a, b, claimed, { hint = HINT.checkBig, review, steps = 2 } = {}) {
  return { ...tf(who, a, b, claimed, { hint, big: true, review }), steps };
}
function whichCheck(a, b, review) {
  const r = a - b;
  return { type: 'multiple_choice', topic: 'subtraction', hint: HINT.checkBig, rep: 'symbols', steps: 2, review,
    q: W(`Minka found ${a} − ${b} = ${r}. Which sum checks it?`, `Minka atrada ${a} − ${b} = ${r}. Kura saskaitīšana to pārbauda?`, `Минка нашла ${a} − ${b} = ${r}. Какое сложение это проверяет?`),
    exp: W(`Add the answer to the number taken away: ${sum(r, b, a)}. It gives ${a}, so the answer is right.`, `Pieskaiti atbildi pie atņemtā skaitļa: ${sum(r, b, a)}. Sanāk ${a}, tātad atbilde ir pareiza.`, `Прибавь ответ к вычтенному числу: ${sum(r, b, a)}. Получилось ${a}, значит, ответ верный.`),
    choices: [sum(r, b, a), sum(r, a, r + a), sum(a, b, a + b)], correctIndex: 0 };
}
const SWAP = W('Minka took the smaller ones from the bigger ones. There are not enough ones, so a ten must be exchanged. ', 'Minka atņēma mazāko vienu skaitu no lielākā. Vienu nepietiek, tāpēc jāsamaina desmits. ', 'Минка вычла из большего числа единиц меньшее. Единиц не хватает, поэтому нужно обменять десяток. ');
const KEEPTEN = W('Minka forgot that one ten was exchanged. ', 'Minka aizmirsa, ka viens desmits ir samainīts. ', 'Минка забыла, что один десяток обменяли. ');
function fixBig(a, b, kind) {
  const r = a - b;
  const wrong = kind === 'added' ? a + b : kind === 'swap' ? Math.abs(tens(a) - tens(b)) * 10 + Math.abs(ones(a) - ones(b)) : kind === 'ten' ? r + 10 : r + (kind === 'down' ? -1 : 1);
  const why = kind === 'added' ? ADDED : kind === 'swap' ? SWAP : kind === 'ten' ? KEEPTEN : OFFONE;
  return fixSub(a, b, wrong, { hint: HINT.fixBig, big: true, why });
}
const TWO = {
  shop: (a, b, c) => W(`Max has €${a}. He buys a book for €${b} and a game for €${c}. How much is left?`, `Maksam ir ${a} €. Viņš nopērk grāmatu par ${b} € un spēli par ${c} €. Cik naudas paliek?`, `У Макса ${a} €. Он покупает книгу за ${b} € и игру за ${c} €. Сколько денег осталось?`),
  bus: (a, b, c) => W(`There are ${a} children on a bus. ${b} get off at the first stop and ${c} at the second. How many are left?`, `Autobusā ir ${a} ${lvCount(a, 'bērns', 'bērni')}. Pirmajā pieturā izkāpj ${b}, otrajā ${c}. Cik bērnu palika?`,
    `В автобусе ${a} ${ruForm(a, 'ребёнок', 'ребёнка', 'детей')}. На первой остановке выходят ${b}, на второй ${c}. Сколько детей осталось?`),
  pages: (a, b, c) => W(`Anna has a book with ${a} pages. She reads ${b} on Monday and ${c} on Tuesday. How many pages are left?`, `Annas grāmatā ir ${a} ${lvCount(a, 'lappuse', 'lappuses')}. Pirmdien viņa izlasa ${b}, otrdien ${c}. Cik lappušu vēl jāizlasa?`,
    `В книге у Анны ${a} ${ruForm(a, 'страница', 'страницы', 'страниц')}. В понедельник она прочитала ${b}, во вторник ${c}. Сколько страниц осталось?`),
  stickers: (a, b, c) => W(`Max has ${a} stickers. He uses ${b} on a card and gives ${c} to Minka. How many does he have now?`, `Maksam ir ${a} ${lvCount(a, 'uzlīme', 'uzlīmes')}. Viņš ${b} pielīmē kartītei un ${c} iedod Minkai. Cik uzlīmju viņam ir tagad?`,
    `У Макса ${a} ${ruForm(a, 'наклейка', 'наклейки', 'наклеек')}. ${b} он клеит на открытку, а ${c} отдаёт Минке. Сколько наклеек у него теперь?`),
  earn: (a, b, c) => W(`Anna has €${a}. She earns €${b} and then buys a book for €${c}. How much is left?`, `Annai ir ${a} €. Viņa nopelna ${b} € un tad nopērk grāmatu par ${c} €. Cik naudas paliek?`, `У Анны ${a} €. Она зарабатывает ${b} € и покупает книгу за ${c} €. Сколько денег осталось?`),
};
function twoStep(kind, a, b, c, { review } = {}) {
  const mid = kind === 'earn' ? a + b : a - b, r = kind === 'earn' ? a + b - c : a - b - c;
  assert.ok(r >= 1 && mid >= 1);
  const first = kind === 'earn' ? sum(a, b, mid) : eq(a, b, mid);
  const e = kind === 'earn' ? `${a} + ${b} − ${c} = ${r}` : `${a} − ${b} − ${c} = ${r}`;
  return { type: 'multiple_choice', topic: 'subtraction', q: TWO[kind](a, b, c), hint: HINT.story2, rep: 'symbols', steps: 3, review,
    exp: W(`First ${first}. Then ${eq(mid, c, r)}. So ${e}.`, `Vispirms ${first}. Tad ${eq(mid, c, r)}. Tātad ${e}.`, `Сначала ${first}. Потом ${eq(mid, c, r)}. Значит, ${e}.`),
    choices: choicesNear(r, [r + 10, r > 1 ? r - 1 : r + 2]), correctIndex: 0 };
}
function twoClaim(a, b, c, claimed, who = 'max') {
  const r = a - b - c, ok = claimed === r, n = NAMES[who];
  return { type: 'true_false', topic: 'subtraction', isTrue: ok, hint: HINT.story2, rep: 'symbols', steps: 3,
    q: W(`${n[0]} took ${b} and then ${c} from ${a}. Is ${n[3]} answer right?`, `${n[1]} no ${a} atņēma ${b} un tad ${c}. Vai ${n[4]} atbilde ir pareiza?`, `${n[2]} ${n[6]} из ${a} сначала ${b}, потом ${c}. ${n[5]} ответ верный?`),
    exp: ok ? W(`Yes. ${eq(a, b, a - b)}, then ${eq(a - b, c, r)}.`, `Jā. ${eq(a, b, a - b)}, tad ${eq(a - b, c, r)}.`, `Да. ${eq(a, b, a - b)}, потом ${eq(a - b, c, r)}.`)
      : W(`No. ${eq(a, b, a - b)}, then ${eq(a - b, c, r)}, not ${claimed}.`, `Nē. ${eq(a, b, a - b)}, tad ${eq(a - b, c, r)}, nevis ${claimed}.`, `Нет. ${eq(a, b, a - b)}, потом ${eq(a - b, c, r)}, а не ${claimed}.`),
    payload: { statement: `${a} − ${b} − ${c} = ${claimed}` } };
}

// ---------- below zero (the bridge board keeps its type; this lesson only orders and words it) ----------
const BELOW = [
  { mode: 'place', start: 2, delta: 0 }, { mode: 'place', start: -1, delta: 0 }, { mode: 'place', start: -3, delta: 0 }, { mode: 'move', start: 3, delta: -4 },
  { mode: 'move', start: 2, delta: -5 }, { mode: 'move', start: 4, delta: -2, review: true }, { mode: 'move', start: 1, delta: -4 },
  { mode: 'move', start: -1, delta: -5 },
  { mode: 'move', start: 6, delta: -3, review: true }, { mode: 'move', start: 5, delta: -4, review: true },
];
const signed = n => n < 0 ? `−${-n}` : String(n);
const belowQuestion = ({ mode, start, delta }) => mode === 'place'
  ? start < 0
    ? W(`Place ${signed(start)} on the number line. It is ${-start} below zero.`, `Atzīmē ${signed(start)} uz skaitļu taisnes. Tas ir ${-start} zem nulles.`, `Отметь ${signed(start)} на числовой прямой. Это на ${-start} ниже нуля.`)
    : W(`Place ${start} on the number line.`, `Atzīmē ${start} uz skaitļu taisnes.`, `Отметь ${start} на числовой прямой.`)
  : W(`Start at ${signed(start)} and hop ${-delta} back. Where do you land?`, `Sāc no ${signed(start)} un lec ${-delta} ${lvCount(-delta, 'soli', 'soļus')} atpakaļ. Kur tu nonāc?`, `Начни с ${signed(start)} и прыгни назад на ${-delta}. Где ты окажешься?`);
const belowExp = ({ mode, start, delta }) => {
  const s = start < 0 ? `−${-start}` : String(start), r = start + delta, rs = r < 0 ? `−${-r}` : String(r);
  if (mode === 'place') return start < 0
    ? W(`${s} is ${-start} ${-start === 1 ? 'step' : 'steps'} left of zero.`, `${s} atrodas ${-start} ${lvCount(-start, 'soli', 'soļus')} pa kreisi no nulles.`, `${s} находится на ${-start} ${ruForm(-start, 'шаг', 'шага', 'шагов')} левее нуля.`)
    : W(`${s} is ${start} steps right of zero.`, `${s} atrodas ${start} ${lvCount(start, 'soli', 'soļus')} pa labi no nulles.`, `${s} находится на ${start} ${ruForm(start, 'шаг', 'шага', 'шагов')} правее нуля.`);
  if (start > 0 && r < 0) return W(`${s} down to 0 is ${start} steps. ${-delta - start} more steps go below zero to ${rs}. ${s} − ${-delta} = ${rs}.`, `No ${s} līdz 0 ir ${start} ${lvCount(start, 'solis', 'soļi')}. Vēl ${-delta - start} ${lvCount(-delta - start, 'solis', 'soļi')} ved zem nulles līdz ${rs}. ${s} − ${-delta} = ${rs}.`,
    `От ${s} до 0 — ${start} ${ruForm(start, 'шаг', 'шага', 'шагов')}. Ещё ${-delta - start} ${ruForm(-delta - start, 'шаг ведёт', 'шага ведут', 'шагов ведут')} ниже нуля, к ${rs}. ${s} − ${-delta} = ${rs}.`);
  return W(`Hop ${-delta} back from ${s} and land on ${rs}. ${s} − ${-delta} = ${rs}.`, `Lec ${-delta} ${lvCount(-delta, 'soli', 'soļus')} atpakaļ no ${s} un nonāc pie ${rs}. ${s} − ${-delta} = ${rs}.`, `Прыгни назад на ${-delta} от ${s} и окажешься на ${rs}. ${s} − ${-delta} = ${rs}.`);
};

// ---------- wording, card by card (interest pass) ----------
// Lesson id → slot → [en, lv, ru]. Numbers keep their order in each language (it differs: «вычла 2 из 6»).
// Medium stories must not name a second countable object, because the picture is read from the words.
const SAY = {
  'easy-subtraction-take': {
    1: ['5 toy mice play. The cat hides 2. How many remain?', 'Spēlējas 5 rotaļu peles. Kaķis paslēpj 2. Cik paliek?', 'На ковре 5 мышек. Кот прячет 2. Сколько осталось?'],
    2: ['Anna has 6 balls and lends Max 2. How many now?', 'Annai ir 6 bumbas, un 2 viņa aizdod Maksam. Cik paliek?', 'У Анны 6 мячей, и 2 она одолжила Максу. Сколько осталось?'],
    3: ['The cat has 7 ribbons. 3 blow away. How many stay?', 'Kaķim ir 7 lentes. 3 aizpūš vējš. Cik paliek?', 'У кота 7 лент. 3 унёс ветер. Сколько осталось?'],
    4: ['Max has 8 stars and uses 3. How many left?', 'Maksam ir 8 zvaigznes. 3 viņš uzlīmē kartītei. Cik paliek?', 'У Макса 8 звёзд. 3 он клеит на открытку. Сколько осталось?'],
    5: ['Anna has 8 shells. Max borrows 2. How many are left?', 'Annai ir 8 gliemežvāki. Makss aizņemas 2. Cik paliek?', 'У Анны 8 ракушек. Макс берёт 2. Сколько осталось?'],
    8: ['Max has 6 books. He gives Anna 1. How many stay?', 'Maksam ir 6 grāmatas. 1 viņš uzdāvina Annai. Cik paliek?', 'У Макса 6 книг. 1 он дарит Анне. Сколько осталось?'],
    9: ['Anna had 9 coins and spent 3. How many now?', 'Annai bija 9 monētas, un 3 viņa iztērēja. Cik tagad?', 'У Анны было 9 монет, 3 она потратила. Сколько осталось?'],
  },
  'easy-subtraction-back': {
    1: ['The cat tiptoes 2 steps back from 6. Where now?', 'Kaķis uz pirkstgaliem atkāpjas 2 soļus no 6. Kur tas ir?', 'От 6 кот крадётся на 2 назад. Где он теперь?'],
    2: ['Splash. The cat springs 3 back from 7. Where does it land?', 'Šļaks. Kaķis atlec 3 soļus atpakaļ no 7. Kur tas nonāk?', 'Плюх. От 7 кот отскакивает на 3 назад. Где он теперь?'],
    3: ['Bang. The cat jumps 2 back from 8. Where does it land?', 'Blīkš. Kaķis palec 2 soļus atpakaļ no 8. Kur tas nonāk?', 'Бах. От 8 кот прыгает на 2 назад. Где он теперь?'],
    4: ['The cat walks 3 steps back from 9. Which number now?', 'Kaķis paiet 3 soļus atpakaļ no 9. Pie kura skaitļa tas ir?', 'От 9 кот пятится на 3 шага. На каком он числе?'],
    5: ['Max has 7 books. He lends 2. How many remain?', 'Maksam ir 7 grāmatas. 2 viņš aizdod. Cik paliek?', 'У Макса 7 книг. 2 он даёт почитать. Сколько осталось?'],
    6: ['The cat sneaks 4 back from 9. Where does it stop?', 'Kaķis pielavās 4 soļus atpakaļ no 9. Kur tas apstājas?', 'От 9 кот отползает на 4 назад. Где он остановится?'],
    7: ['Bath time. The cat runs 4 back from 10. Where is it?', 'Vannas laiks. Kaķis aizskrien 4 soļus atpakaļ no 10. Kur tas apstājas?', 'Пора купаться. От 10 кот убегает на 4 назад. Где он остановится?'],
    8: ['Anna lines up 8 shells. A wave takes 3. How many stay?', 'Anna saliek 8 gliemežvākus. Vilnis aiznes 3. Cik paliek?', 'Анна разложила 8 ракушек. Волна уносит 3. Сколько осталось?'],
    9: ['A twig has 10 leaves. 6 drop. How many stay?', 'Zariņā ir 10 lapas. 6 nokrīt. Cik paliek?', 'На веточке 10 листков. 6 опали. Сколько осталось?'],
  },
  'easy-subtraction-explore-3': {
    0: ['The cat has 12 cookies and gobbles 2. How many left?', 'Kaķim ir 12 cepumi, un 2 tas apēd. Cik paliek?', 'У кота 12 печений, 2 он слопал. Сколько осталось?'],
    1: ['Anna has 13 balls. 3 roll away. How many stay?', 'Annai ir 13 bumbas. 3 aizripo. Cik paliek?', 'У Анны 13 мячей. 3 укатились. Сколько осталось?'],
    2: ['The cat has 14 ribbons. It shares 4. How many stay?', 'Kaķim ir 14 lentes. 4 tas atdod draugiem. Cik paliek?', 'У кота 14 лент. 4 он раздал. Сколько осталось?'],
    3: ['Max made 15 stars. He gives away 5. How many now?', 'Makss izgrieza 15 zvaigznes. 5 viņš atdod. Cik paliek?', 'Макс вырезал 15 звёзд. 5 он раздал. Сколько осталось?'],
    4: ['The cat slides 6 back from 16. Where does it stop?', 'Kaķis aizslīd 6 soļus atpakaļ no 16. Kur tas apstājas?', 'От 16 кот скользит на 6 назад. Где остановится?'],
    5: ['The cat creeps 3 back from 8. Where is it?', 'Kaķis aizlavās 3 soļus atpakaļ no 8. Kur tas ir?', 'От 8 кот отступает на 3. Где он?'],
    6: ['A bush has 17 leaves. Wind takes 7. How many stay?', 'Krūmā ir 17 lapas. Vējš norauj 7. Cik paliek?', 'На кусте 17 листков. Ветер сорвал 7. Сколько осталось?'],
    7: ['Home time. The cat hops 8 back from 18. Where is it?', 'Laiks mājās. Kaķis lec 8 soļus atpakaļ no 18. Kur tas nonāk?', 'Пора домой. От 18 кот прыгает назад на 8. Где он теперь?'],
    8: ['The cat has 9 toy mice. It hides 3. How many left?', 'Kaķim ir 9 rotaļu peles. Tas paslēpj 3. Cik paliek?', 'У кота 9 игрушечных мышек. Он прячет 3. Сколько осталось?'],
    9: ['Turn around. The cat hops 5 back from 10. Where?', 'Griezies apkārt. Kaķis lec 5 soļus atpakaļ no 10. Kur?', 'Разворот. От 10 кот прыгает назад на 5. Где он?'],
  },
  'easy-subtraction-explore-4': {
    0: ['12 cookies are on a plate. Max eats 3. How many left?', 'Uz šķīvja ir 12 cepumi. Makss apēd 3. Cik paliek?', 'На тарелке 12 печений. Макс съел 3. Сколько осталось?'],
    1: ['The cat has 13 toy mice. 4 roll away. How many stay?', 'Kaķim ir 13 rotaļu peles. 4 aizripo prom. Cik paliek?', 'У кота 13 мышек. 4 укатились. Сколько осталось?'],
    2: ['Anna packs 13 balls, then takes out 5. How many stay?', 'Anna ieliek maisā 13 bumbas un izņem 5. Cik paliek?', 'Анна сложила в мешок 13 мячей и вынула 5. Сколько там?'],
    3: ['The cat has 14 ribbons and uses 5. How many left?', 'Kaķim ir 14 lentes, un 5 tas piesien pūķim. Cik paliek?', 'У кота 14 лент, 5 он привязал к змею. Сколько осталось?'],
    4: ['Max has 15 stars. 6 fall off his poster. How many stay?', 'Maksam ir 15 zvaigznes. 6 nokrīt no plakāta. Cik paliek?', 'У Макса 15 звёзд. 6 отклеились от плаката. Сколько осталось?'],
    5: ['The cat trots 4 back from 14. Where now?', 'Kaķis aiztipina 4 soļus atpakaļ no 14. Kur tas ir?', 'От 14 кот семенит на 4 назад. Где он?'],
    7: ['Big leap. The cat jumps 8 back from 17. Where is it?', 'Liels lēciens. Kaķis lec 8 soļus atpakaļ no 17. Kur tas nonāk?', 'Большой прыжок. От 17 кот прыгает на 8 назад. Где он теперь?'],
    8: ['The cat scoots 5 back from 9. Where is it?', 'Kaķis atšaujas 5 soļus atpakaļ no 9. Kur tas ir?', 'От 9 кот отбегает на 5 назад. Где он?'],
    9: ['Max has 15 flowers. He gives Anna 5. How many stay?', 'Maksam ir 15 puķes. 5 viņš uzdāvina Annai. Cik paliek?', 'У Макса 15 цветков. 5 он дарит Анне. Сколько осталось?'],
  },
  'easy-subtraction-explore-5': {
    1: ['Anna had 8 stars but now sees 5. How many vanished?', 'Annai bija 8 zvaigznes, bet redzamas tikai 5. Cik pazuda?', 'У Анны было 8 звёзд, а видно 5. Сколько пропало?'],
    3: ['10 − ? = 4. How many did the cat take?', '10 − ? = 4. Cik kaķis paņēma?', '10 − ? = 4. Сколько взял кот?'],
    4: ['12 − ? = 7. What fell out of Anna’s basket?', '12 − ? = 7. Cik izkrita no Annas groza?', '12 − ? = 7. Сколько выпало из корзины Анны?'],
    5: ['The cat backs away 5 steps from 13. Where now?', 'Kaķis atkāpjas 5 soļus no 13. Kur tas ir tagad?', 'От 13 кот пятится на 5. Где он теперь?'],
    6: ['14 − ? = 8. What number did Max take away?', '14 − ? = 8. Kādu skaitli atņēma Makss?', '14 − ? = 8. Какое число отнял Макс?'],
    7: ['16 − ? = 9. Can you find the missing number?', '16 − ? = 9. Vai atradīsi trūkstošo skaitli?', '16 − ? = 9. Найдёшь пропавшее число?'],
    8: ['A branch has 17 leaves. 8 drop off. How many stay?', 'Zarā ir 17 lapas. 8 nobirst. Cik paliek?', 'На ветке было 17 листков. 8 опали. Сколько осталось?'],
    9: ['The cat has 18 toy mice. Anna tidies 8 away. Left?', 'Kaķim ir 18 rotaļu peles. Anna 8 noliek vietā. Cik paliek?', 'У кота 18 мышек. Анна убрала 8. Сколько осталось?'],
  },
  'easy-subtraction-explore-6': {
    1: ['Max bakes 8 cookies. Anna bakes 5. How many extra for Max?', 'Makss izcep 8 cepumus. Anna izcep 5. Par cik Maksam vairāk?', 'Макс испёк 8 печений, а Анна 5. На сколько у Макса больше?'],
    2: ['Anna has 9 balls, Max 6. How many more does Anna have?', 'Annai ir 9 bumbas, Maksam tikai 6. Par cik Annai vairāk?', 'У Анны 9 мячей, у Макса 6. На сколько больше у Анны?'],
    3: ['Max read 11 books, Anna 4. How many more did Max read?', 'Makss izlasīja 11 grāmatas, Anna 4. Par cik Maksam vairāk?', 'Макс прочитал 11 книг, а Анна 4. На сколько больше прочитал Макс?'],
    4: ['Anna finds 12 shells, Max 5. How many more does Anna have?', 'Anna atrod 12 gliemežvākus, Makss 5. Par cik Annai vairāk?', 'Анна нашла 12 ракушек, Макс 5. На сколько больше у Анны?'],
    6: ['Max presses 13 leaves, Anna 6. How many more has Max?', 'Maksa herbārijā ir 13 lapas, Annas 6. Par cik Maksam vairāk?', 'У Макса в гербарии 13 листков, у Анны 6. На сколько больше?'],
    7: ['Anna grows 15 flowers, Max 8. How many more does Anna have?', 'Anna izaudzē 15 puķes, Makss 8. Par cik Annai vairāk?', 'Анна вырастила 15 цветков, Макс 8. На сколько больше у Анны?'],
    8: ['The cat baked 14 cookies. Anna eats 6. How many stay?', 'Kaķis izcepa 14 cepumus. Anna apēd 6. Cik paliek?', 'Кот испёк 14 печений. Анна съела 6. Сколько осталось?'],
    9: ['13 − ? = 8. How many did Minka hide?', '13 − ? = 8. Cik Minka paslēpa?', '13 − ? = 8. Сколько спрятала Минка?'],
  },
  'easy-subtraction-explore-7': {
    1: ['Minka subtracted 4 from 9. Did she get it?', 'Minka no 9 atņēma 4. Vai viņai sanāca pareizi?', 'Минка отняла 4 от 9. У неё получилось правильно?'],
    2: ['Check Minka’s work: 3 off 10. Is it right?', 'Pārbaudi Minku: viņa no 10 noņēma 3. Vai tas ir pareizi?', 'Проверь Минку: она убрала 3 из 10. Всё верно?'],
    3: ['The cat doubts Minka: 5 from 12. Is she right?', 'Kaķis šaubās: Minka no 12 atņēma 5. Vai tas ir pareizi?', 'Кот сомневается: Минка вычла 5 из 12. Она права?'],
    4: ['Minka took 6 away from 13. Is she correct?', 'Minka no 13 noņēma 6. Vai viņai ir taisnība?', 'Минка убрала 6 из 13. Верен ли её ответ?'],
    5: ['15 − ? = 8. Which number is missing?', '15 − ? = 8. Kurš skaitlis trūkst?', '15 − ? = 8. Какого числа не хватает?'],
    6: ['Minka counted 7 back from 14. Did it work out?', 'Minka no 14 atskaitīja 7. Vai sanāca pareizi?', 'Минка вычла 7 из 14. Получилось верно?'],
    7: ['Quick check. Minka removed 9 from 17. Right or not?', 'Ātrā pārbaude. Minka no 17 atņēma 9. Pareizi vai nē?', 'Быстрая проверка. Минка вычла 9 из 17. Верно или нет?'],
    8: ['Max owns 12 books, Anna 5. How many more has Max?', 'Maksam pieder 12 grāmatas, Annai 5. Par cik Maksam vairāk?', 'У Макса 12 книг, а у Анны только 5. На сколько больше?'],
    9: ['12 − ? = 5. How much did Anna take off?', '12 − ? = 5. Cik Anna noņēma?', '12 − ? = 5. Сколько убрала Анна?'],
  },
  'easy-subtraction-explore-8': {
    1: ['Minka slipped on 9 − 5. What should it be?', 'Minka kļūdījās, atņemot 5 no 9. Cik jāsanāk?', 'Минка ошиблась, вычитая 5 из 9. Сколько должно быть?'],
    2: ['Help Minka redo 11 − 4. What is right?', 'Palīdzi Minkai vēlreiz atņemt 4 no 11. Kā pareizi?', 'Помоги Минке заново вычесть 4 из 11. Как верно?'],
    3: ['Minka got 12 − 5 wrong. Pick the right answer.', 'Minka kļūdījās, atņemot 5 no 12. Izvēlies pareizo atbildi.', 'Минка ошиблась, вычитая 5 из 12. Выбери верный ответ.'],
    4: ['The cat spotted a mistake in 13 − 6. Fix it.', 'Kaķis pamanīja kļūdu: 6 no 13 atņemts nepareizi. Izlabo.', 'Кот заметил ошибку: 6 из 13 вычли неверно. Исправь.'],
    6: ['Minka’s 15 − 8 went wrong. Which answer fits?', 'Minka kļūdījās, atņemot 8 no 15. Kura atbilde ir pareiza?', 'Минка напутала, вычитая 8 из 15. Какой ответ подходит?'],
    7: ['Can you rescue Minka’s 17 − 9? Choose the answer.', 'Vai glābsi Minku? Atņem 9 no 17 un izvēlies atbildi.', 'Спасёшь Минку? Вычти 9 из 17 и выбери ответ.'],
    8: ['13 − ? = 5. What number ran away?', '13 − ? = 5. Kurš skaitlis aizbēga?', '13 − ? = 5. Какое число убежало?'],
  },
  'easy-subtraction-explore-9': {
    5: ['Max won 15 stars and Anna 9. How far ahead is Max?', 'Makss laimēja 15 zvaigznes, Anna 9. Par cik Makss priekšā?', 'Макс выиграл 15 звёзд, а Анна 9. На сколько Макс впереди?'],
    7: ['19 children ride to the park. 11 hop off. How many stay?', '19 bērni brauc uz parku. 11 izkāpj. Cik paliek autobusā?', '19 детей едут в парк. 11 выходят. Сколько осталось в автобусе?'],
    9: ['Anna had 16 coins. A game cost 7. How many left?', 'Annai bija 16 monētas. Spēle maksāja 7. Cik palika?', 'У Анны было 16 монет. Игра стоила 7. Сколько осталось?'],
  },
  'easy-subtraction-explore-10': {
    0: ['9 cookies cool. The cat sneaks 6. How many remain?', 'Atdziest 9 cepumi. Kaķis nočiepj 6. Cik paliek?', 'Остывают 9 печений. Кот стащил 6. Сколько осталось?'],
    1: ['Anna’s bag had 13 balls. 6 bounced out. How many stayed?', 'Annas maisā bija 13 bumbas. 6 izlēca. Cik tur palika?', 'В сумке Анны было 13 мячей. 6 выскочили. Сколько осталось?'],
    2: ['Max stacks 12 books, Anna 7. How many more has Max?', 'Makss sakrauj 12 grāmatas, Anna 7. Par cik Maksam vairāk?', 'Макс сложил стопкой 12 книг, Анна 7. На сколько у Макса больше?'],
    4: ['17 − ? = 9. Which number is hiding?', '17 − ? = 9. Kurš skaitlis slēpjas?', '17 − ? = 9. Какое число спряталось?'],
    5: ['Last check: Minka took 6 from 13. Is she right?', 'Pēdējā pārbaude: Minka no 13 atņēma 6. Vai viņai taisnība?', 'Последняя проверка: Минка вычла 6 из 13. Она права?'],
    6: ['Minka tried 14 − 8 and slipped. What is right?', 'Minka mēģināja atņemt 8 no 14 un kļūdījās. Kā pareizi?', 'Минка пробовала вычесть 8 из 14 и ошиблась. Как верно?'],
    7: ['The cat hurries 9 back from 18. Where does it land?', 'Kaķis steidzas 9 soļus atpakaļ no 18. Kur tas nonāk?', 'От 18 кот спешит на 9 назад. Где окажется?'],
    8: ['The sleepy cat ambles 5 back from 15. Where to?', 'Miegains kaķis aizčāpo 5 soļus atpakaļ no 15. Kur tas ir?', 'От 15 сонный кот бредёт на 5 назад. Где он?'],
    9: ['One last trip: the cat goes 6 back from 10. Where?', 'Pēdējais gājiens: kaķis iet 6 soļus atpakaļ no 10. Kur?', 'Последний путь: от 10 кот идёт на 6 назад. Где он?'],
  },
  'medium-subtraction-explore-3': {
    4: ['Max has a 90-piece puzzle and has placed 60. How many pieces are left?', 'Maksa puzlē ir 90 gabaliņi, un 60 viņš jau ir ielicis. Cik gabaliņu vēl jāieliek?', 'В пазле Макса 90 деталей, и 60 он уже собрал. Сколько деталей ещё осталось?'],
    5: ['The cat show has 100 seats. 50 are taken. How many are free?', 'Kaķu izstādē ir 100 vietu. 50 ir aizņemtas. Cik vietu ir brīvas?', 'На выставке котов 100 мест. 50 занято. Сколько мест свободно?'],
    7: ['Max saved €100 and buys a kite for €10. How much is left?', 'Makss ir sakrājis 100 € un nopērk pūķi par 10 €. Cik naudas paliek?', 'Макс накопил 100 € и купил змея за 10 €. Сколько денег осталось?'],
  },
  'medium-subtraction-explore-4': {
    3: ['Max has €67. A helmet costs €32. How much will he keep?', 'Maksam ir 67 €. Ķivere maksā 32 €. Cik naudas viņam paliks?', 'У Макса 67 €. Шлем стоит 32 €. Сколько денег у него останется?'],
    4: ['Anna’s book has 76 pages, and she has read 25. How many pages are left to read?', 'Annas grāmatā ir 76 lappuses, un viņa izlasījusi 25. Cik vēl jālasa?', 'В книге Анны 76 страниц, она прочитала 25. Сколько ещё читать?'],
    7: ['Work out 89 − 46.', 'Aprēķini 89 − 46.', 'Вычисли 89 − 46.'],
    9: ['The cat’s jar holds 80 treats. The cat sneaks 50. How many stay?', 'Kaķa burkā ir 80 gardumi. Kaķis nočiepj 50. Cik paliek?', 'В банке кота 80 лакомств. Кот стащил 50. Сколько осталось?'],
  },
  'medium-subtraction-explore-5': {
    1: ['The cat sits on 42 and hops back 5. Where is it now?', 'Kaķis sēž pie 42 un palec atpakaļ 5 soļus. Kur tas ir tagad?', 'Кот сидит на 42 и прыгает назад на 5. Где он теперь?'],
    2: ['From 53, jump back 6. Which number do you reach?', 'No 53 lec atpakaļ 6 soļus. Līdz kuram skaitlim tiksi?', 'От 53 прыгни назад на 6. До какого числа доберёшься?'],
    3: ['Minka stands on 64 and steps back 7. Where does she stop?', 'Minka stāv pie 64 un paiet atpakaļ 7 soļus. Kur viņa apstājas?', 'Минка стоит на 64 и отступает на 7. Где она остановится?'],
    4: ['A jar has 71 buttons. Minka takes 4 for her craft. How many buttons stay in the jar?', 'Burkā ir 71 poga. Minka paņem 4 savam darbiņam. Cik pogu paliek burkā?', 'В банке 71 пуговица. Минка берёт 4 для поделки. Сколько пуговиц остаётся в банке?'],
    5: ['Max is at 82 on the track and moves back 9. Where is he now?', 'Makss trasē ir pie 82 un atkāpjas 9 soļus. Kur viņš ir?', 'Макс на отметке 82 и отходит назад на 9. Где он теперь?'],
    6: ['Anna’s train has 72 seats. 6 are taken. How many are free?', 'Annas vilcienā ir 72 vietas. 6 ir aizņemtas. Cik vietu ir brīvas?', 'В поезде Анны 72 места. 6 занято. Сколько мест свободно?'],
    8: ['Max’s book has 78 pages. He has read 35. How many remain?', 'Maksa grāmatā ir 78 lappuses. Viņš ir izlasījis 35. Cik palicis?', 'В книге Макса 78 страниц. Он прочитал 35. Сколько осталось?'],
    9: ['A library cart holds 86 books. Max shelves 43. How many stay on it?', 'Bibliotēkas ratiņos ir 86 grāmatas. Makss 43 saliek plauktā. Cik paliek ratiņos?', 'На библиотечной тележке 86 книг. Макс расставил 43. Сколько осталось на тележке?'],
  },
  'medium-subtraction-parts': {
    7: ['Max sets out 72 chairs for a school play. 39 are taken. How many chairs are free?', 'Makss skolas izrādei saliek 72 krēslus. 39 ir aizņemti. Cik krēslu ir brīvi?', 'Макс расставил для школьного спектакля 72 стула. 39 заняты. Сколько стульев свободно?'],
    5: ['The cat starts at 72 and hops back 5. Where does it land?', 'Kaķis sāk pie 72 un palec atpakaļ 5 soļus. Kur tas nonāk?', 'Кот стартует с 72 и прыгает назад на 5. Где окажется?'],
    6: ['Anna’s book has 54 pages. She has finished 18. How many remain?', 'Annas grāmatā ir 54 lappuses. Viņa ir izlasījusi 18. Cik palicis?', 'В книге Анны 54 страницы. Она прочла 18. Сколько ещё осталось прочитать?'],
    8: ['Max starts on 63 and counts back 7. Where does he end?', 'Makss sāk pie 63 un skaita atpakaļ 7. Kur viņš beidz?', 'Макс начинает с 63 и отсчитывает назад 7. Где он закончит?'],
    9: ['The cinema has 85 seats and 41 are sold. How many are free?', 'Kinozālē ir 85 vietas, un 41 ir pārdota. Cik vietu ir brīvas?', 'В кинозале 85 мест, и продано 41. Сколько мест свободно?'],
  },
  'medium-subtraction-explore-6': {
    0: ['Find 75 − 30.', 'Atrodi 75 − 30.', 'Найди 75 − 30.'],
    5: ['Minka found 74 shells on the beach and gave 36 to Anna. How many does she have left?', 'Minka pludmalē atrada 74 gliemežvākus, un 36 iedeva Annai. Cik gliemežvāku viņai palika?', 'Минка нашла на пляже 74 ракушки и отдала 36 Анне. Сколько ракушек у неё осталось?'],
    1: ['Start with 64 and take away 23. What is left?', 'Ņem skaitli 64 un atņem 23. Cik paliek?', 'Возьми 64 и вычти 23. Сколько останется?'],
    2: ['Anna had 72 beads and used 28. How many beads remain?', 'Annai bija 72 krelles, un 28 viņa izlietoja. Cik kreļļu palika?', 'У Анны было 72 бусины, 28 она использовала. Сколько бусин осталось?'],
    3: ['The cat has 91 points and loses 37. What is its score?', 'Kaķim ir 91 punkts, un tas zaudē 37. Cik punktu paliek?', 'У кота 91 очко, и он теряет 37. Какой у него счёт?'],
    4: ['Find the difference between 94 and 47.', 'Atrodi skaitļu 94 un 47 starpību.', 'Найди разность чисел 94 и 47.'],
    6: ['Max had 85 cards and traded 48. How many does he still have?', 'Maksam bija 85 kartītes, un 48 viņš apmainīja. Cik viņam palika?', 'У Макса было 85 карточек, 48 он обменял. Сколько у него осталось?'],
  },
  'medium-subtraction-explore-7': {
    3: ['Anna wants skates for €83 and has €57. How much is missing?', 'Anna grib slidas par 83 €, un viņai ir 57 €. Cik vēl trūkst?', 'Анна хочет коньки за 83 €, а у неё 57 €. Сколько не хватает?'],
    4: ['92 − ? = 65. How far apart are these two numbers?', '92 − ? = 65. Cik tālu viens no otra ir šie skaitļi?', '92 − ? = 65. Как далеко эти числа друг от друга?'],
    5: ['How much bigger is 76 than 39?', 'Par cik 76 ir lielāks nekā 39?', 'На сколько 76 больше, чем 39?'],
    7: ['Anna is saving for a €100 tent and has €57. How much more does she need?', 'Anna krāj teltij, kas maksā 100 €, un viņai ir 57 €. Cik vēl jāsakrāj?', 'Анна копит на палатку за 100 €, у неё уже 57 €. Сколько ещё нужно?'],
    8: ['The cat must climb 83 stairs and has done 47. How many are left?', 'Kaķim jāuzkāpj 83 pakāpieni, un 47 jau pieveikti. Cik vēl atlicis?', 'Коту нужно одолеть 83 ступеньки, 47 уже позади. Сколько осталось?'],
  },
  'medium-subtraction-check': {
    3: ['Anna subtracted 46 from 91 in her head. Is she right?', 'Anna galvā no 91 atņēma 46. Vai viņai sanāca pareizi?', 'Анна в уме вычла 46 из 91. У неё получилось верно?'],
    4: ['Max took 28 away from 63. Can you trust his answer?', 'Makss no 63 noņēma 28. Vai viņa atbilde ir pareiza?', 'Макс убрал 28 из 63. Можно ли верить его ответу?'],
    5: ['Anna wants a €90 guitar and has €58. How much more does she need?', 'Anna grib ģitāru par 90 €, un viņai ir 58 €. Cik vēl trūkst?', 'Анна хочет гитару за 90 €, а у неё 58 €. Сколько ещё нужно?'],
    6: ['Check Anna’s work: she took 47 from 82. Is she right?', 'Pārbaudi Annas darbu: no 82 viņa atņēma 47. Vai viņai taisnība?', 'Проверь Анну: она вычла 47 из 82. Она права?'],
    7: ['Max tried taking 58 from 95. Did he get it right?', 'Makss mēģināja no 95 atņemt 58. Vai viņam izdevās?', 'Макс попробовал убрать 58 из 95. Получилось верно?'],
    8: ['84 − ? = 49. How much did the cat take away?', '84 − ? = 49. Cik kaķis atņēma?', '84 − ? = 49. Сколько отнял кот?'],
    9: ['A match ticket costs €74 and Max has €49. How much more does he need?', 'Spēles biļete maksā 74 €, un Maksam ir 49 €. Cik vēl trūkst?', 'Билет на матч стоит 74 €, а у Макса 49 €. Сколько ещё нужно?'],
  },
  'medium-subtraction-explore-10': {
    1: ['Minka slipped on 52 − 17. What should it be?', 'Minka kļūdījās, atņemot 17 no 52. Cik jāsanāk?', 'Минка ошиблась, вычитая 17 из 52. Сколько должно быть?'],
    2: ['Help Minka redo 64 − 28. What is the right answer?', 'Palīdzi Minkai vēlreiz atņemt 28 no 64. Kāda ir pareizā atbilde?', 'Помоги Минке заново вычесть 28 из 64. Каким должен быть ответ?'],
    3: ['Minka forgot something in 82 − 35. Which answer is right?', 'Minka kaut ko aizmirsa, atņemot 35 no 82. Kura atbilde ir pareiza?', 'Минка что-то забыла, вычитая 35 из 82. Какой ответ верный?'],
    4: ['The cat circled a slip in 71 − 28. Which answer is right?', 'Kaķis apvilka kļūdu, kur 28 atņemts no 71. Kura atbilde ir pareiza?', 'Кот обвёл ошибку там, где 28 вычли из 71. Какой ответ верный?'],
    6: ['Repair Minka’s 93 − 46. Choose the right answer.', 'Izlabo Minkas darbu, kur 46 atņemts no 93. Izvēlies pareizo atbildi.', 'Исправь у Минки вычитание 46 из 93. Выбери верный ответ.'],
    7: ['One more fix. Minka’s 84 − 59 is wrong. What is the right answer?', 'Vēl viens labojums. Minka 59 no 84 atņēma nepareizi. Kāda ir pareizā atbilde?', 'Ещё одно исправление. Минка неверно вычла 59 из 84. Какой ответ верный?'],
    9: ['Which sum can the cat use to check 91 − 35 = 56?', 'Ar kuru summu kaķis var pārbaudīt, ka 91 − 35 = 56?', 'Какой суммой кот проверит, что 91 − 35 = 56?'],
  },
  'medium-subtraction-explore-9': {
    0: ['Max picks 84 apples and sells 37 at the market stall. How many apples are left?', 'Makss salasa 84 ābolus un 37 pārdod tirdziņā. Cik ābolu paliek?', 'Макс собрал 84 яблока и 37 продал на рынке. Сколько яблок осталось?'],
    6: ['A school bus carries 72 children. 19 hop off, then 23. How many ride on?', 'Skolas autobusā brauc 72 bērni. Izkāpj 19, pēc tam vēl 23. Cik brauc tālāk?', 'В школьном автобусе 72 ребёнка. Сначала выходят 19, потом 23. Сколько едут дальше?'],
    8: ['Max counts 91 seats in the hall, and 47 are taken. How many are free?', 'Makss zālē saskaita 91 vietu, un 47 ir aizņemtas. Cik vietu ir brīvas?', 'Макс насчитал в зале 91 место, и 47 занято. Сколько мест свободно?'],
    9: ['Max’s family has to drive 85 km and has done 58 km. How many km are left?', 'Maksa ģimenei jānobrauc 85 km, un 58 km jau ir aiz muguras. Cik vēl?', 'Семье Макса нужно проехать 85 км, и 58 км уже позади. Сколько ещё?'],
  },
};
// Below zero: one line per slot, with the numbers of belowQuestion.
const BELOW_SAY = {
  0: ['The cat is hiding at 2. Place it on the line.', 'Kaķis slēpjas pie 2. Atzīmē to uz skaitļu taisnes.', 'Кот прячется у числа 2. Отметь его на числовой прямой.'],
  2: ['The cat’s cellar is at −3, which is 3 below zero. Mark it.', 'Kaķa pagrabs ir pie −3, tas ir 3 zem nulles. Atzīmē to.', 'Подвал кота на отметке −3, это на 3 ниже нуля. Отметь её.'],
  4: ['The cat starts at 2 and dives 5 back. Where is it?', 'Kaķis sāk pie 2 un ienirst 5 soļus atpakaļ. Kur tas ir?', 'Кот начинает с 2 и ныряет на 5 назад. Где он?'],
  5: ['Max starts at 4 and moves 2 back. Where is he now?', 'Makss sāk pie 4 un paiet 2 soļus atpakaļ. Kur viņš ir tagad?', 'Макс начинает с 4 и идёт на 2 назад. Где он теперь?'],
  6: ['The thermometer shows 1 and drops by 4. What does it show now?', 'Termometrs rāda 1 grādu un nokrīt par 4 iedaļām. Cik tagad?', 'На градуснике 1 градус. Столбик опускается на 4. Сколько теперь?'],
  7: ['It is −1 degree outside and gets 5 colder. What is the temperature now?', 'Ārā ir −1 grāds, un kļūst par 5 aukstāk. Cik grādu ir tagad?', 'На улице −1 градус, и холодает на 5. Сколько градусов теперь?'],
  8: ['The cat rides a lift from 6 down 3 floors. Which floor now?', 'Kaķis ar liftu no 6 nobrauc 3 stāvus. Kurā stāvā tas ir?', 'С 6-го этажа кот едет на лифте вниз на 3. Где он теперь?'],
  9: ['Anna starts at 5 and hops 4 back. Where is she?', 'Anna sāk pie 5 un palec 4 soļus atpakaļ. Kur viņa ir?', 'Анна начинает с 5 и прыгает назад на 4. Где она?'],
};
const belowLine = (step, slot) => {
  const own = BELOW_SAY[slot];
  return own ? reword([{ q: belowQuestion(step) }], { 0: own }, `below zero ${slot}`)[0].q : belowQuestion(step);
};

// ---------- the lessons ----------
const LESSONS = {
  // easy
  'easy-subtraction-take': {
    skill: 'easy.subtraction.take', title: W('Take objects away', 'Atņem priekšmetus', 'Убери предметы'),
    description: W('Take a few objects away from a small group and count what is left.', 'Atņem dažus priekšmetus no mazas grupas un saskaiti, cik paliek.', 'Убери несколько предметов из маленькой группы и посчитай, сколько осталось.'),
    puzzles: () => [
      takePic('cookie', 5, 1), takePic('mouse', 5, 2), takePic('ball', 6, 2), takePic('ribbon', 7, 3),
      takePic('star', 8, 3), takePic('shell', 8, 2, { review: true }), takePic('leaf', 9, 5),
      takePic('plant', 10, 4),
      takePic('book', 6, 1, { review: true }), takePic('coin', 9, 3, { review: true }),
    ],
  },
  'easy-subtraction-back': {
    skill: 'easy.subtraction.back', title: W('Count back', 'Skaiti atpakaļ', 'Считай назад'),
    description: W('Hop back on the number line and count each hop.', 'Lec atpakaļ pa skaitļu taisni un skaiti katru lēcienu.', 'Прыгай назад по числовой прямой и считай каждый прыжок.'),
    puzzles: () => [
      hop(5, 1), hop(6, 2), hop(7, 3), hop(8, 2),
      hop(9, 3), takePic('book', 7, 2, { review: 'easy-subtraction-take' }), hop(9, 4),
      hop(10, 4),
      takePic('shell', 8, 3, { review: 'easy-subtraction-take' }), takePic('leaf', 10, 6, { review: 'easy-subtraction-take' }),
    ],
  },
  'easy-subtraction-explore-3': {
    skill: 'easy.subtraction.explore-3', title: W('Subtract to make ten', 'Atņem, lai sanāk desmit', 'Вычти, чтобы получилось десять'),
    description: W('Take away the ones above ten and land exactly on ten, like 14 − 4.', 'Atņem vienus virs desmit un nonāc tieši pie desmit, piemēram, 14 − 4.', 'Вычти единицы сверх десяти и попади ровно на десять, например 14 − 4.'),
    puzzles: () => {
      const t = (o, a, b) => takePic(o, a, b, { hint: HINT.ten, exp: toTenExp(a, b) });
      const line = (a, b) => hop(a, b, { hint: HINT.ten, exp: toTenExp(a, b) });
      return [t('cookie', 12, 2), t('ball', 13, 3), t('ribbon', 14, 4), t('star', 15, 5),
        line(16, 6), hop(8, 3, { review: 'easy-subtraction-back' }), t('leaf', 17, 7),
        line(18, 8),
        takePic('mouse', 9, 3, { review: 'easy-subtraction-take' }), hop(10, 5, { review: 'easy-subtraction-back' })];
    },
  },
  'easy-subtraction-explore-4': {
    skill: 'easy.subtraction.explore-4', title: W('Subtract across ten', 'Atņem pāri desmitam', 'Вычитай через десяток'),
    description: W('Go down to ten first, then take away the rest, like 13 − 5.', 'Vispirms nonāc līdz desmit, tad atņem pārējo, piemēram, 13 − 5.', 'Сначала дойди до десяти, потом вычти остаток, например 13 − 5.'),
    puzzles: () => {
      const t = (o, a, b, review) => takePic(o, a, b, { hint: HINT.across, exp: acrossExp(a, b), review });
      const line = (a, b) => hop(a, b, { hint: HINT.across, exp: acrossExp(a, b) });
      return [t('cookie', 12, 3), t('mouse', 13, 4), t('ball', 13, 5), t('ribbon', 14, 5),
        t('star', 15, 6), hop(14, 4, { hint: HINT.ten, exp: toTenExp(14, 4), review: 'easy-subtraction-explore-3' }), t('shell', 16, 7),
        line(17, 8),
        hop(9, 5, { review: 'easy-subtraction-back' }), takePic('plant', 15, 5, { hint: HINT.ten, exp: toTenExp(15, 5), review: 'easy-subtraction-explore-3' })];
    },
  },
  'easy-subtraction-explore-5': {
    skill: 'easy.subtraction.explore-5', title: W('Find what was taken', 'Atrodi, cik atņēma', 'Найди, сколько убрали'),
    description: W('Know the start and what is left? Count up to find how many went away.', 'Zini sākumu un to, kas palicis? Skaiti uz priekšu un atrodi, cik pazuda.', 'Знаешь, сколько было и сколько осталось? Досчитай и найди, сколько убрали.'),
    puzzles: () => [
      gone('ball', 6, 4), gone('star', 8, 5), balSub(9, 6), balSub(10, 4),
      balSub(12, 7), hop(13, 5, { hint: HINT.across, exp: acrossExp(13, 5), review: 'easy-subtraction-explore-4' }), balSub(14, 8),
      balSub(16, 9),
      takePic('leaf', 17, 8, { hint: HINT.across, exp: acrossExp(17, 8), review: 'easy-subtraction-explore-4' }), takePic('mouse', 18, 8, { hint: HINT.ten, exp: toTenExp(18, 8), review: 'easy-subtraction-explore-3' }),
    ],
  },
  'easy-subtraction-explore-6': {
    skill: 'easy.subtraction.explore-6', title: W('How many more?', 'Cik vairāk?', 'На сколько больше?'),
    description: W('Compare two groups and find how many more one group has.', 'Salīdzini divas grupas un atrodi, par cik vienā ir vairāk.', 'Сравни две группы и узнай, на сколько в одной больше.'),
    puzzles: () => [
      cmp('star', 6, 4, 'anna'), cmp('cookie', 8, 5, 'max'), cmp('ball', 9, 6, 'anna'), cmp('book', 11, 4, 'max'),
      cmp('shell', 12, 5, 'anna'), gone('ribbon', 10, 6, { review: 'easy-subtraction-explore-5' }), cmp('leaf', 13, 6, 'max'),
      cmp('plant', 15, 8, 'anna'),
      takePic('cookie', 14, 6, { hint: HINT.across, exp: acrossExp(14, 6), review: 'easy-subtraction-explore-4' }), balSub(13, 8, { review: 'easy-subtraction-explore-5' }),
    ],
  },
  'easy-subtraction-explore-7': {
    skill: 'easy.subtraction.explore-7', title: W('Check a difference', 'Pārbaudi starpību', 'Проверь разность'),
    description: W('Add the answer back to decide if Minka’s subtraction is right.', 'Pieskaiti atbildi atpakaļ un izlem, vai Minkas atņemšana ir pareiza.', 'Прибавь ответ обратно и реши, верно ли Минка вычла.'),
    puzzles: () => [
      tf('minka', 6, 2, 4), tf('minka', 9, 4, 6), tf('minka', 10, 3, 7), tf('minka', 12, 5, 8),
      tf('minka', 13, 6, 8), balSub(15, 8, { review: 'easy-subtraction-explore-6' }), tf('minka', 14, 7, 8),
      tf('minka', 17, 9, 8),
      cmp('book', 12, 5, 'max', { review: 'easy-subtraction-explore-6' }), balSub(12, 5, { review: 'easy-subtraction-explore-5' }),
    ],
  },
  'easy-subtraction-explore-8': {
    skill: 'easy.subtraction.explore-8', title: W('Fix Minka’s mistake', 'Izlabo Minkas kļūdu', 'Исправь ошибку Минки'),
    description: W('Find the slip in a subtraction and pick the right answer.', 'Atrodi kļūdu atņemšanā un izvēlies pareizo atbildi.', 'Найди ошибку в вычитании и выбери верный ответ.'),
    puzzles: () => {
      const f = (a, b, kind) => {
        const r = a - b;
        return fixSub(a, b, kind === 'added' ? a + b : kind === 'up' ? r + 1 : r - 1, { why: kind === 'added' ? ADDED : OFFONE });
      };
      return [f(8, 3, 'up'), f(9, 5, 'added'), f(11, 4, 'down'), f(12, 5, 'up'),
        f(13, 6, 'added'), tf('anna', 15, 7, 8, { review: 'easy-subtraction-explore-7' }), f(15, 8, 'down'),
        f(17, 9, 'up'),
        balSub(13, 5, { review: 'easy-subtraction-explore-5' }), tf('max', 16, 9, 8, { review: 'easy-subtraction-explore-7' })];
    },
  },
  'easy-subtraction-explore-9': {
    skill: 'easy.subtraction.explore-9', title: W('Subtraction stories', 'Atņemšanas stāsti', 'Истории на вычитание'),
    description: W('Read a short story, find the two numbers and subtract.', 'Izlasi īsu stāstu, atrodi abus skaitļus un atņem.', 'Прочитай короткую историю, найди два числа и вычти.'),
    puzzles: () => [
      story('coins', 12, 4), story('cookies', 14, 6), story('bus', 15, 7), story('books', 16, 9),
      story('flowers', 17, 8), cmp('star', 15, 9, 'max', { review: 'easy-subtraction-explore-6' }), story('stars', 18, 9),
      story('bus', 19, 11),
      gone('shell', 14, 8, { review: 'easy-subtraction-explore-5' }), takePic('coin', 16, 7, { hint: HINT.across, exp: acrossExp(16, 7), review: 'easy-subtraction-explore-4' }),
    ],
  },
  'easy-subtraction-explore-10': {
    skill: 'easy.subtraction.explore-10', title: W('Subtraction review', 'Atņemšanas atkārtojums', 'Повторение вычитания'), review: true,
    description: W('Mix everything you know: take away, count back, make ten, compare and check.', 'Apvieno visu, ko zini: atņem, skaiti atpakaļ, izveido desmitu, salīdzini un pārbaudi.', 'Всё, что ты знаешь: убирай, считай назад, дополняй до десяти, сравнивай и проверяй.'),
    puzzles: () => [
      takePic('cookie', 9, 6, { hint: HINT.mix, review: true }), takePic('ball', 13, 6, { hint: HINT.mix, exp: acrossExp(13, 6), review: true }),
      cmp('book', 12, 7, 'max', { review: true }), story('bus', 18, 9, { review: true }),
      balSub(17, 9, { review: 'easy-subtraction-explore-5' }), tf('minka', 13, 6, 7, { review: 'easy-subtraction-explore-7' }),
      fixSub(14, 8, 7, { why: OFFONE, review: 'easy-subtraction-explore-8' }),
      hop(18, 9, { hint: HINT.mix, exp: acrossExp(18, 9), review: 'easy-subtraction-explore-4' }),
      hop(15, 5, { hint: HINT.mix, exp: toTenExp(15, 5), review: 'easy-subtraction-explore-3' }), hop(10, 6, { hint: HINT.mix, review: 'easy-subtraction-back' }),
    ],
  },
  // medium
  'medium-subtraction-explore-3': {
    skill: 'medium.subtraction.explore-3', title: W('Subtract tens', 'Atņem desmitus', 'Вычитай десятки'),
    description: W('Take tens away from tens, like 70 − 30, while the ones stay the same.', 'Atņem desmitus no desmitiem, piemēram, 70 − 30, un vieni paliek tādi paši.', 'Вычитай десятки из десятков, например 70 − 30: единицы не меняются.'),
    puzzles: () => [
      pv(50, 20), pv(70, 30), pv(90, 70, { guided: false }), mStory('shop', 80, 30, { hint: HINT.tens, exp: tensExp(80, 30) }),
      mStory('pages', 90, 60, { hint: HINT.tens, exp: tensExp(90, 60) }), mStory('seats', 100, 50, { hint: HINT.tens, exp: tensExp(100, 50), review: true }), mStory('books', 100, 80, { hint: HINT.tens, exp: tensExp(100, 80) }),
      mStory('shop', 100, 10, { hint: HINT.tens, exp: tensExp(100, 10) }),
      mStory('stickers', 60, 40, { hint: HINT.tens, exp: tensExp(60, 40), review: true }), mStory('treats', 70, 10, { hint: HINT.tens, exp: tensExp(70, 10), review: true }),
    ],
  },
  'medium-subtraction-explore-4': {
    skill: 'medium.subtraction.explore-4', title: W('Subtract tens and ones', 'Atņem desmitus un vienus', 'Вычитай десятки и единицы'),
    description: W('Take away the tens, then the ones, when no exchange is needed, like 58 − 23.', 'Atņem desmitus, tad vienus, ja samainīt nevajag, piemēram, 58 − 23.', 'Вычитай десятки, потом единицы, когда обмен не нужен, например 58 − 23.'),
    puzzles: () => [
      pv(80, 30, { guided: false, review: 'medium-subtraction-explore-3' }), pv(46, 13, { hint: HINT.twoDigit }), pv(58, 23, { guided: false, hint: HINT.twoDigit }), mStory('shop', 67, 32, { hint: HINT.twoDigit }),
      mStory('pages', 76, 25, { hint: HINT.twoDigit }), mStory('seats', 85, 41, { hint: HINT.twoDigit, review: true }), mStory('treats', 94, 53, { hint: HINT.twoDigit }),
      mSum(89, 46, { hint: HINT.twoDigit }),
      mStory('books', 70, 40, { hint: HINT.tens, exp: tensExp(70, 40), review: 'medium-subtraction-explore-3' }), mStory('treats', 80, 50, { hint: HINT.tens, exp: tensExp(80, 50), review: 'medium-subtraction-explore-3' }),
    ],
  },
  'medium-subtraction-explore-5': {
    skill: 'medium.subtraction.explore-5', title: W('Back across a ten', 'Atpakaļ pāri desmitam', 'Назад через десяток'),
    description: W('Hop back to the ten below first, then hop the rest, like 42 − 5.', 'Vispirms lec atpakaļ līdz desmitam zem skaitļa, tad pārējo, piemēram, 42 − 5.', 'Сначала прыгни назад до десятка, потом на остаток, например 42 − 5.'),
    puzzles: () => [
      hopBig(47, 3, { hint: HINT.twoDigit, review: 'medium-subtraction-explore-4' }), hopBig(42, 5), hopBig(53, 6), hopBig(64, 7),
      mStory('pages', 71, 4, { hint: HINT.cross, exp: crossExp(71, 4) }), hopBig(82, 9, { review: true }), mStory('seats', 72, 6, { hint: HINT.cross, exp: crossExp(72, 6) }),
      hopBig(91, 8),
      mStory('pages', 78, 35, { hint: HINT.twoDigit, review: 'medium-subtraction-explore-4' }), mStory('books', 86, 43, { hint: HINT.twoDigit, review: 'medium-subtraction-explore-4' }),
    ],
  },
  'medium-subtraction-parts': {
    skill: 'medium.subtraction.parts', title: W('Exchange a ten', 'Samaini desmitu', 'Обменяй десяток'),
    description: W('Exchange one ten for ten ones when there are not enough ones, like 42 − 17.', 'Samaini vienu desmitu pret desmit vieniem, ja vienu nepietiek, piemēram, 42 − 17.', 'Обменяй один десяток на десять единиц, когда единиц не хватает, например 42 − 17.'),
    puzzles: () => [
      pvBuild(18), pvSplit(31), pv(42, 17), pv(51, 24, { guided: false }),
      mStory('shop', 63, 28, { hint: HINT.exchange, exp: exchangeExp(63, 28) }), hopBig(72, 5, { review: 'medium-subtraction-explore-5' }), mStory('pages', 54, 18, { hint: HINT.exchange, exp: exchangeExp(54, 18) }),
      mStory('seats', 72, 39, { hint: HINT.exchange, exp: exchangeExp(72, 39) }),
      hopBig(63, 7, { review: 'medium-subtraction-explore-5' }), mStory('seats', 85, 41, { hint: HINT.twoDigit, review: 'medium-subtraction-explore-4' }),
    ],
  },
  'medium-subtraction-explore-6': {
    skill: 'medium.subtraction.explore-6', title: W('Subtract in parts', 'Atņem pa daļām', 'Вычитай по частям'),
    description: W('Split the second number into tens and ones and take them away one at a time.', 'Sadali otro skaitli desmitos un vienos un atņem pa daļām.', 'Раздели второе число на десятки и единицы и вычитай по частям.'),
    puzzles: () => [
      mSum(75, 30), mSum(64, 23), mSum(72, 28), mSum(91, 37),
      mSum(94, 47), mStory('pages', 74, 36, { hint: HINT.exchange, exp: exchangeExp(74, 36), review: 'medium-subtraction-parts' }), mSum(85, 48),
      mSum(93, 58),
      pv(73, 29, { guided: false, review: 'medium-subtraction-parts' }), pv(92, 47, { guided: false, review: 'medium-subtraction-parts' }),
    ],
  },
  'medium-subtraction-explore-7': {
    skill: 'medium.subtraction.explore-7', title: W('Count up to the difference', 'Skaiti uz priekšu līdz starpībai', 'Найди разность досчитыванием'),
    description: W('Count up from the smaller number to the bigger one. The steps are the difference.', 'Skaiti uz priekšu no mazākā skaitļa līdz lielākajam. Soļi ir starpība.', 'Досчитай от меньшего числа до большего. Сколько шагов, такая и разность.'),
    puzzles: () => [
      needStory('need', 60, 40), needStory('needMax', 52, 38), balBig(71, 54), needStory('need', 83, 57),
      balBig(92, 65), mSum(76, 39, { hint: HINT.parts, review: 'medium-subtraction-explore-6' }), needStory('trip', 93, 64),
      needStory('need', 100, 57),
      mSum(83, 47, { hint: HINT.parts, review: 'medium-subtraction-explore-6' }), pv(65, 29, { guided: false, review: 'medium-subtraction-parts' }),
    ],
  },
  'medium-subtraction-check': {
    skill: 'medium.subtraction.check', title: W('Check with addition', 'Pārbaudi ar saskaitīšanu', 'Проверь сложением'),
    description: W('Add the answer to the number you took away to check a subtraction.', 'Pieskaiti atbildi pie atņemtā skaitļa, lai pārbaudītu atņemšanu.', 'Прибавь ответ к вычтенному числу, чтобы проверить вычитание.'),
    puzzles: () => [
      tfBig('anna', 68, 25, 43), whichCheck(83, 57), tfBig('max', 74, 38, 35), tfBig('anna', 91, 46, 55),
      tfBig('max', 63, 28, 45), needStory('need', 90, 58, { review: 'medium-subtraction-explore-7' }), tfBig('anna', 82, 47, 35),
      tfBig('max', 95, 58, 36),
      balBig(84, 49, { review: 'medium-subtraction-explore-7' }), needStory('needMax', 74, 49, { review: 'medium-subtraction-explore-7' }),
    ],
  },
  'medium-subtraction-explore-10': {
    skill: 'medium.subtraction.explore-10', title: W('Fix Minka’s mistake', 'Izlabo Minkas kļūdu', 'Исправь ошибку Минки'),
    description: W('Find where Minka went wrong, such as a forgotten exchange, and pick the right answer.', 'Atrodi, kur Minka kļūdījās, piemēram, aizmirsa samainīt, un izvēlies pareizo atbildi.', 'Найди, где ошиблась Минка, например забыла обмен, и выбери верный ответ.'),
    puzzles: () => [
      fixBig(75, 23, 'up'), fixBig(52, 17, 'swap'), fixBig(64, 28, 'swap'), fixBig(82, 35, 'ten'),
      fixBig(71, 28, 'ten'), tfBig('anna', 83, 57, 26, { review: 'medium-subtraction-check' }), fixBig(93, 46, 'swap'),
      fixBig(84, 59, 'ten'),
      mSum(76, 48, { hint: HINT.parts, review: 'medium-subtraction-explore-6' }), { ...whichCheck(91, 35, 'medium-subtraction-check') },
    ],
  },
  'medium-subtraction-explore-9': {
    skill: 'medium.subtraction.explore-9', title: W('Two-step stories', 'Stāsti divos soļos', 'Истории в два действия'),
    description: W('Read a story with two things happening, then subtract one step at a time.', 'Izlasi stāstu, kur notiek divas lietas, un atņem pa vienam solim.', 'Прочитай историю, где происходят два события, и вычитай по одному шагу.'),
    puzzles: () => [
      mStory('pages', 84, 37, { review: 'medium-subtraction-explore-10', hint: HINT.story2 }), twoStep('bus', 64, 24, 18), twoStep('shop', 75, 30, 25), twoStep('pages', 90, 34, 26),
      twoStep('stickers', 85, 27, 19), twoClaim(95, 30, 25, 40, 'max'), twoStep('bus', 72, 19, 23),
      twoStep('earn', 90, 35, 60),
      mStory('seats', 91, 47, { hint: HINT.story2, review: 'medium-subtraction-explore-10' }), needStory('trip', 85, 58, { review: 'medium-subtraction-explore-7' }),
    ],
  },
  'medium-subtraction-explore-8': {
    skill: 'medium.subtraction.explore-8', title: null,
    description: W('Place numbers below zero, then hop back past zero on the number line.', 'Atzīmē skaitļus zem nulles un tad lec atpakaļ pāri nullei pa skaitļu taisni.', 'Отмечай числа меньше нуля, а потом прыгай назад через ноль по числовой прямой.'),
    bridge: true,
  },
};

const MEDIUM_ORDER = ['medium-subtraction-explore-3', 'medium-subtraction-explore-4', 'medium-subtraction-explore-5', 'medium-subtraction-parts', 'medium-subtraction-explore-6',
  'medium-subtraction-explore-7', 'medium-subtraction-check', 'medium-subtraction-explore-10', 'medium-subtraction-explore-9', 'medium-subtraction-explore-8'];

/**
 * Evidence is stored per skill and kept only for that skill's own lesson puzzles, so a review keeps its lesson's skillId
 * and names the earlier skill it reviews in prerequisiteSkillIds.
 */
const learning = (lesson, spec, slot) => ({ skillId: lesson.skill, role: spec.review || slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice', rep: spec.rep, steps: spec.steps });
const reviewed = (spec, base) => typeof spec.review === 'string' ? [...new Set([...base, LESSONS[spec.review].skill])] : base;
const tooLong = [];
function checkEasyLength(spec, id) {
  for (const lang of ['en', 'lv', 'ru']) {
    const words = spec.q[lang].trim().split(/\s+/).length;
    if (words > 12) tooLong.push(`${id}/${lang}: ${words} words in "${spec.q[lang]}"`);
  }
}

export function applySubtractionPath({ puzzles, lessons, pathExtras }) {
  const positions = lessons.map((l, i) => [l, i]).filter(([l]) => l.difficulty === 'medium' && l.topicId === 'subtraction').map(([, i]) => i);
  const wanted = MEDIUM_ORDER.map(id => lessons.find(l => l.id === id));
  assert.equal(positions.length, wanted.length);
  positions.forEach((position, i) => { lessons[position] = wanted[i]; });
  for (const difficulty of ['easy', 'medium']) {
    const entries = lessons.filter(l => l.difficulty === difficulty && l.topicId === 'subtraction');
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
      for (const locale of ['en', 'lv']) {
        const byId = new Map(puzzles[locale][difficulty].map(p => [p.id, p]));
        if (plan.bridge) {
          ids.forEach((id, slot) => {
            const p = byId.get(id), step = BELOW[slot];
            const target = step.mode === 'place' ? step.start : step.start + step.delta;
            assert.ok(target >= -6 && target <= 6 && Math.abs(step.delta) <= 6);
            Object.assign(p.payload, { mode: step.mode, start: step.start, delta: step.delta, min: -6, max: 6, guided: slot < 3 });
            p.topic = 'subtraction';
            p.question = belowLine(step, slot)[locale];
            p.hint = HINT.below[locale];
            p.explanation = belowExp(step)[locale];
            p.learning = { ...p.learning, prerequisiteSkillIds: [...lesson.prerequisiteSkillIds], skillId: plan.skill,
              role: step.review ? 'review' : slot >= 4 ? 'application' : 'practice' };
          });
          continue;
        }
        const specs = reword(plan.puzzles(), SAY[lesson.id], lesson.id);
        assert.equal(specs.length, 10);
        specs.forEach((spec, slot) => {
          if (difficulty === 'easy') checkEasyLength(spec, ids[slot]);
          fill(byId.get(ids[slot]), spec, locale, learning(plan, spec, slot), reviewed(spec, lesson.prerequisiteSkillIds));
        });
      }
      if (plan.bridge) {
        ids.forEach((id, slot) => russianOverrides.set(id, { question: belowLine(BELOW[slot], slot).ru, hint: HINT.below.ru, explanation: belowExp(BELOW[slot]).ru }));
        return;
      }
      reword(plan.puzzles(), SAY[lesson.id], lesson.id).forEach((spec, slot) => russianOverrides.set(ids[slot], { question: spec.q.ru, hint: spec.hint.ru, explanation: spec.exp.ru }));
    });
  }
  assert.deepEqual(tooLong, [], 'Easy questions stay within 12 words');
}
