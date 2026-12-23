import assert from 'node:assert/strict';
import { OB, W, en, lvN as lvNominative, ruN } from './addition-path.mjs';
import { lvCount, ruForm } from './count-forms.mjs';

/**
 * Puzzle makers for the easy numbers path (wave 11, ages 5–7). Every answer is computed from the numbers, and
 * every spec lists its answer first; the path pass rotates the answer position. Questions stay within 12 words.
 * True-or-false cards already open with "Minka says", so their questions never quote Minka.
 */
export { W };
const same = text => W(text, text, text);
/** Latvian: 10, 20 and 11–19 take the genitive plural ("10 bumbu"); 1 and 21 the singular; 2–9 the plural. */
const lvN = (o, n) => n >= 10 && (n % 10 === 0 || (n % 100 >= 11 && n % 100 <= 19)) ? OB[o].lvG : lvNominative(o, n);
const turns = {};
/** The next wording in a list, so cards of one kind read as different small scenes. A wording over twelve words is skipped. */
function next(key, list, ...args) {
  for (let tries = 0; tries < list.length; tries++) {
    const text = list[(turns[key] = (turns[key] ?? -1) + 1) % list.length](...args);
    if (['en', 'lv', 'ru'].every(lang => text[lang].trim().split(/\s+/).length <= 12)) return text;
  }
  throw new Error(`no wording of ${key} fits twelve words`);
}
const digitsOf = value => String(value).match(/\d+/g) ?? [];
/** A hint is chosen so that its own example never shows this puzzle's answer. */
export function pickHint(hints, answer) {
  const target = new Set(digitsOf(answer));
  const found = hints.find(hint => digitsOf(hint.en).every(n => !target.has(n)));
  assert.ok(found, `every hint example shows the answer ${answer}: ${hints[0].en}`);
  return found;
}

export const HINT = {
  count: [W('Touch each thing once and say the next number. The last number you say tells how many.',
    'Pieskaries katrai lietai vienu reizi un nosauc nākamo skaitli. Pēdējais skaitlis pasaka, cik to ir.',
    'Показывай на каждый предмет один раз и называй следующее число. Последнее число говорит, сколько всего.')],
  order: [W('Find the smallest number first. Then find the smallest one that is left.',
    'Vispirms atrodi mazāko skaitli. Tad atrodi mazāko no atlikušajiem.',
    'Сначала найди самое маленькое число. Потом самое маленькое из оставшихся.')],
  smallest: [W('Say the numbers in counting order. The one you say first is the smallest.',
    'Skaiti pēc kārtas. Skaitlis, ko nosauc pirmo, ir mazākais.',
    'Считай по порядку. Число, которое называешь первым, самое маленькое.')],
  biggest: [W('Say the numbers in counting order. The one you say last is the biggest.',
    'Skaiti pēc kārtas. Skaitlis, ko nosauc pēdējo, ir lielākais.',
    'Считай по порядку. Число, которое называешь последним, самое большое.')],
  trays: [W('Match the things in pairs, one from each tray. The tray with things left over has more.',
    'Saliec lietas pa pāriem, pa vienai no katras paplātes. Kur kaut kas paliek pāri, tur ir vairāk.',
    'Составь пары: по предмету с каждого подноса. Где остались лишние, там больше.')],
  howMore: [W('Match the two rows in pairs. Count only the ones without a partner.',
    'Saliec abas rindas pa pāriem. Skaiti tikai tos, kam pāra nav.',
    'Составь пары из двух рядов. Считай только тех, кому пары не хватило.')],
  fewer: [W('Fewer means a smaller number. Which number comes first when you count?',
    'Mazāk nozīmē mazāku skaitli. Kuru skaitli, skaitot, nosauc agrāk?',
    'Меньше означает меньшее число. Какое число при счёте называют раньше?')],
  same: [W('Two amounts are the same only when every thing finds a partner.',
    'Daudzumi ir vienādi tikai tad, ja katrai lietai atrodas pāris.',
    'Поровну бывает, только когда каждому предмету нашлась пара.')],
  more: [W('One more is the very next number when you count on.',
    'Par vienu vairāk ir nākamais skaitlis, skaitot uz priekšu.',
    'На один больше означает следующее число при счёте вперёд.')],
  less: [W('One less is the number right before. Count back one step.',
    'Par vienu mazāk ir iepriekšējais skaitlis. Paej soli atpakaļ.',
    'На один меньше означает предыдущее число. Сделай один шаг назад.')],
  check: [W('Count it yourself first. Then see if your number is the same.',
    'Vispirms saskaiti pats. Tad paskaties, vai skaitlis sakrīt.',
    'Сначала посчитай сам. Потом посмотри, совпало ли число.')],
  between: [W('A number between two others comes after the first and before the second.',
    'Skaitlis starp diviem nāk aiz pirmā un pirms otrā.',
    'Число между двумя идёт после первого и перед вторым.')],
  gap: [W('Count along the row out loud. The missing number is the one you say in the gap.',
    'Skaiti rindu skaļi. Trūkstošais skaitlis ir tas, ko nosauc tukšajā vietā.',
    'Считай ряд вслух. Пропущено то число, которое называешь на пустом месте.')],
  sort: [W('Take one number. If you count it before the border number, it is smaller.',
    'Paņem vienu skaitli. Ja skaitot to nosauc pirms robežskaitļa, tas ir mazāks.',
    'Возьми одно число. Если при счёте оно идёт раньше границы, то оно меньше.')],
  bigger: [W('The number you reach later when you count is the bigger one.',
    'Lielāks ir tas skaitlis, līdz kuram, skaitot, nonāc vēlāk.',
    'Больше то число, до которого при счёте доходишь позже.')],
  teen: [W('Count the ten first, then count on for the loose ones.',
    'Vispirms ņem desmitu, tad skaiti tālāk vienus.',
    'Сначала возьми десяток, потом считай дальше единицы.')],
  split: [W('A teen number is one ten and some ones. The last digit shows the ones.',
    'Šādā skaitlī ir viens desmits un vēl vieni. Pēdējais cipars rāda vienus.',
    'В таком числе один десяток и ещё единицы. Последняя цифра показывает единицы.')],
  hop: [W('Put your finger on the start. Move one step at a time and count the steps.',
    'Uzliec pirkstu sākumā. Ej pa vienam solim un skaiti soļus.',
    'Поставь палец на старт. Двигайся по одному шагу и считай шаги.')],
  back: [W('Going back means smaller numbers. Move left one step at a time.',
    'Atpakaļ nozīmē mazākus skaitļus. Ej pa kreisi pa vienam solim.',
    'Назад означает меньшие числа. Двигайся влево по одному шагу.')],
  after: [W('Steps after a number means counting on. Count one number for each step.',
    'Soļi aiz skaitļa nozīmē skaitīt uz priekšu. Katram solim viens skaitlis.',
    'Шаги после числа означают счёт вперёд. На каждый шаг одно число.')],
  before: [W('Steps before a number means counting back. Count one number for each step.',
    'Soļi pirms skaitļa nozīmē skaitīt atpakaļ. Katram solim viens skaitlis.',
    'Шаги перед числом значат счёт назад. На каждый шаг одно число.')],
  twoHops: [W('Do the first jump and stop there. Then jump again from that spot.',
    'Izdari pirmo lēcienu un apstājies. Tad lec vēlreiz no turienes.',
    'Сделай первый прыжок и остановись. Потом прыгай оттуда ещё раз.')],
  digits: [W('Look at the tens first. More tens means a bigger number. Same tens? Then look at the ones.',
    'Vispirms skaties uz desmitiem. Lielāks ir skaitlis ar vairāk desmitiem. Ja desmiti vienādi, skaties uz vieniem.',
    'Сначала смотри на десятки. Больше то число, где больше десятков. Если десятков поровну, смотри на единицы.')],
  tensOnes: [W('The first digit tells the tens and the second tells the ones. Say the tens first.',
    'Pirmais cipars rāda desmitus, otrais vienus. Vispirms nosauc desmitus.',
    'Первая цифра показывает десятки, вторая единицы. Сначала назови десятки.')],
  repair: [W('Count on or back from the first number yourself. Then pick the answer that matches.',
    'Skaiti pats uz priekšu vai atpakaļ no pirmā skaitļa. Tad izvēlies atbilstošo atbildi.',
    'Сам посчитай вперёд или назад от первого числа. Потом выбери подходящий ответ.')],
  sign: [W('The open side of the sign always faces the bigger number.',
    'Zīmes platā puse vienmēr ir pret lielāko skaitli.',
    'Широкая сторона знака всегда смотрит на большее число.')],
};

const numberList = list => list.map(String);
const nums = (answer, others) => {
  const list = [answer, ...others];
  assert.equal(new Set(list).size, 3, `three different answers: ${list}`);
  assert.ok(list.every(n => n >= 0), `no negative answers: ${list}`);
  return numberList(list).map(same);
};
const choice = (q, list, exp, hint, o = {}) => ({ type: 'multiple_choice', q, list, exp, hint: pickHint(hint, list[0].en), rep: 'symbols', steps: 1, ...o });
const objects = (o, n) => W(`${n} ${en(o, n)}`, `${n} ${lvN(o, n)}`, `${n} ${ruN(o, n)}`);

const COUNT_ALL = [
  (o, a, b) => W(`The cat has ${a} ${en(o, a)}. It finds ${b} more. How many now?`,
    `Kaķim ir ${a} ${lvN(o, a)}. Tas atrod vēl ${b}. Cik tagad?`, `У кота ${a} ${ruN(o, a)}. Он находит ещё ${b}. Сколько теперь?`),
  (o, a, b) => W(`A basket holds ${a} ${en(o, a)}. Max adds ${b}. How many now?`,
    `Grozā ir ${a} ${lvN(o, a)}. Makss pieliek vēl ${b}. Cik tagad?`, `В корзине ${a} ${ruN(o, a)}. Макс кладёт ещё ${b}. Сколько теперь?`),
  (o, a, b) => W(`Anna has ${a} ${en(o, a)}. She finds ${b} more. How many now?`,
    `Annai ir ${a} ${lvN(o, a)}. Viņa atrod vēl ${b}. Cik tagad?`, `У Анны ${a} ${ruN(o, a)}. Она находит ещё ${b}. Сколько теперь?`),
  (o, a, b) => W(`Max has ${a} ${en(o, a)}. His friend gives ${b} more. How many now?`,
    `Maksam ir ${a} ${lvN(o, a)}. Draugs iedod vēl ${b}. Cik tagad?`, `У Макса ${a} ${ruN(o, a)}. Друг даёт ещё ${b}. Сколько теперь?`),
  (o, a, b) => W(`Minka sees ${a} ${en(o, a)}. Then ${b} more come. How many in all?`,
    `Minka redz ${a} ${lvN(o, a)}. Tad pienāk vēl ${b}. Cik kopā?`, `Минка видит ${a} ${ruN(o, a)}. Потом приходят ещё ${b}. Сколько всего?`),
];
/** The cat's things and some more: count them all. */
export function countAll(o, a, b, o2 = {}) {
  const s = a + b;
  return choice(next('countAll', COUNT_ALL, o, a, b),
  nums(s, [s + 1, s - 1]), W(`Count them all: ${Array.from({ length: s }, (_, i) => i + 1).join(', ')}. There are ${s}.`,
    `Saskaiti visus: ${Array.from({ length: s }, (_, i) => i + 1).join(', ')}. Pavisam ${s}.`,
    `Посчитай все: ${Array.from({ length: s }, (_, i) => i + 1).join(', ')}. Всего ${s}.`),
  HINT.count, { rep: 'objects', helpTemplate: 'addition', taskVisual: { kind: 'join', left: a, right: b, object: o }, ...o2 });
}
/** One more ball rolls in. */
export function oneMoreBall(a) {
  const s = a + 1;
  return choice(W(`The cat has ${a} balls. One more rolls in. How many now?`, `Kaķim ir ${a} ${lvN('ball', a)}. Pieripo vēl viena. Cik tagad?`, `У кота ${a} ${ruN('ball', a)}. Прикатился ещё один. Сколько теперь?`),
    nums(s, [a, s + 1]), W(`One more than ${a} is the next number, ${s}.`, `Par vienu vairāk nekā ${a} ir nākamais skaitlis, ${s}.`, `Число на один больше, чем ${a}, — это следующее число ${s}.`),
    HINT.more, { rep: 'objects', helpTemplate: 'addition', taskVisual: { kind: 'join', left: a, right: 1, object: 'ball' } });
}
/** The cat takes one shell away. */
export function oneLessShell(a) {
  const s = a - 1;
  return choice(W(`The cat takes one of ${a} shells. How many are left?`, `Ir ${a} ${lvN('shell', a)}. Kaķis paņem vienu. Cik paliek?`, `Было ${a} ${ruN('shell', a)}. Кот забрал одну. Сколько осталось?`),
    nums(s, [a, a + 1]), W(`One less than ${a} is the number before it, ${s}.`, `Par vienu mazāk nekā ${a} ir iepriekšējais skaitlis, ${s}.`, `Число на один меньше, чем ${a}, — это предыдущее число ${s}.`),
    HINT.less, { rep: 'objects', helpTemplate: 'subtraction', taskVisual: { kind: 'take_away', left: a, right: 1, object: 'shell' } });
}
export function oneAfter(a) {
  return choice(W(`Anna counts to ${a}. Which number comes next?`, `Anna skaita līdz ${a}. Kurš skaitlis nāk nākamais?`, `Анна считает до ${a}. Какое число идёт следующим?`),
    nums(a + 1, [a - 1, a + 2]), W(`Count on one from ${a}: the next number is ${a + 1}.`, `Skaiti no ${a} vienu soli uz priekšu: nākamais ir ${a + 1}.`, `Посчитай от ${a} на один вперёд: следующее число ${a + 1}.`),
    HINT.more, { helpTemplate: 'bridge_positive' });
}
export function oneLess(a) {
  return choice(next('oneLess', [
    () => W(`What number is one less than ${a}?`, `Kurš skaitlis ir par vienu mazāks nekā ${a}?`, `Какое число на один меньше, чем ${a}?`),
    () => W(`Max counts back one from ${a}. What does he say?`, `Makss no ${a} skaita vienu soli atpakaļ. Ko viņš nosauc?`, `Макс отсчитывает один шаг назад от ${a}. Какое число он назовёт?`),
  ]),
    nums(a - 1, [a + 1, a - 2]), W(`Count back one from ${a}: you get ${a - 1}.`, `Skaiti no ${a} vienu soli atpakaļ: sanāk ${a - 1}.`, `Посчитай от ${a} на один назад: получится ${a - 1}.`),
    HINT.less, { helpTemplate: 'bridge_positive' });
}

/** A story on the stairs: climb some more steps. */
export function climb(start, up) {
  const end = start + up;
  const path = Array.from({ length: up }, (_, i) => start + i + 1).join(', ');
  return choice(W(`Max is on step ${start}. He climbs ${up} more. Where is he?`, `Makss ir uz ${start}. pakāpiena. Viņš kāpj vēl ${up}. Kurš pakāpiens tagad?`, `Макс на ступеньке ${start}. Он поднимается ещё на ${up}. Где он теперь?`),
    nums(end, [end - 1, end + 1]), W(`Count up from ${start}: ${path}. ${start} + ${up} = ${end}.`, `Skaiti no ${start} uz augšu: ${path}. ${start} + ${up} = ${end}.`, `Считай от ${start} вверх: ${path}. ${start} + ${up} = ${end}.`),
    HINT.hop, { helpTemplate: 'bridge_positive' });
}

// ---------- ordering ----------
const ORDER = {
  blocks: [
    W('The cat knocked over the blocks. Put them in order, smallest first.', 'Kaķis apgāza skaitļu klucīšus. Sakārto tos secībā, sākot ar mazāko.', 'Кот опрокинул кубики. Расставь их по порядку, начиная с меньшего.'),
    W('Max lines up his number blocks. Put them in order, smallest first.', 'Makss rindo savus skaitļu klucīšus. Sakārto tos, sākot ar mazāko.', 'Макс строит ряд из кубиков с числами. Расставь их, начиная с меньшего.'),
    W('Minka mixed up the number blocks. Put them in order, smallest first.', 'Minka sajauca skaitļu klucīšus. Sakārto tos, sākot ar mazāko.', 'Минка перемешала кубики с числами. Расставь их, начиная с меньшего.'),
  ],
  boxes: [
    W('The cat numbered its boxes. Put them in order, smallest first.', 'Kaķis sanumurēja kastes. Sakārto tās, sākot ar mazāko.', 'Кот пронумеровал коробки. Расставь их по порядку, начиная с меньшего.'),
    W('Anna numbers her toy boxes. Put them in order, smallest first.', 'Anna uzrakstīja numurus uz rotaļlietu kastēm. Sakārto tās, sākot ar mazāko.', 'Анна подписала номера на коробках с игрушками. Расставь их, начиная с меньшего.'),
  ],
  doors: [
    W('Line up the door numbers from smallest to biggest.', 'Sakārto durvju numurus no mazākā līdz lielākajam.', 'Расставь номера дверей от меньшего к большему.'),
    W('The cat walks down a street. Order the door numbers, smallest first.', 'Kaķis iet pa ielu. Sakārto durvju numurus, sākot ar mazāko.', 'Кот идёт по улице. Расставь номера дверей, начиная с меньшего.'),
  ],
  cards: [
    W('Anna dropped her cards. Put them in order, smallest first.', 'Annai izbira kartītes. Sakārto tās, sākot ar mazāko.', 'Анна рассыпала карточки. Разложи их по порядку, начиная с меньшей.'),
    W('Max plays a card game. Line up his cards, smallest first.', 'Makss spēlē kāršu spēli. Sakārto viņa kārtis, sākot ar mazāko.', 'Макс играет в карточную игру. Расставь его карты, начиная с меньшей.'),
    W('The cat swatted the cards. Put them back in order, smallest first.', 'Kaķis nogrūda kartītes. Saliec tās atpakaļ secībā, sākot ar mazāko.', 'Кот смахнул карточки лапой. Разложи их по порядку, начиная с меньшей.'),
  ],
  stairs: [
    W('Max builds number stairs. Put the steps in order, smallest first.', 'Makss būvē skaitļu kāpnes. Sakārto pakāpienus, sākot ar mazāko.', 'Макс строит лесенку из чисел. Расставь ступеньки, начиная с меньшей.'),
    W('Anna’s staircase is mixed up. Put the steps in order, smallest first.', 'Annas kāpnes ir sajukušas. Sakārto pakāpienus, sākot ar mazāko.', 'Лесенка Анны рассыпалась. Расставь ступеньки, начиная с меньшей.'),
  ],
};
export function order(numbers, story, extra = {}) {
  const sorted = [...numbers].sort((a, b) => a - b);
  assert.notDeepEqual(numbers, sorted, 'the tiles start out of order');
  assert.equal(new Set(numbers).size, numbers.length);
  const line = sorted.join(', ');
  return { type: 'order_numbers', q: extra.q ?? next(`order-${story}`, ORDER[story].map(text => () => text)), payload: { numbers, correctOrder: sorted },
    exp: sorted.every(n => n < 10)
      ? W(`When you count, the smaller numbers come first: ${line}.`, `Skaitot vispirms nosauc mazākos skaitļus: ${line}.`, `Когда считаешь, меньшие числа называют первыми: ${line}.`)
      : W(`Fewer tens comes first. With the same tens, compare the ones: ${line}.`, `Pirmais ir skaitlis ar mazāk desmitiem. Ja desmiti vienādi, salīdzini vienus: ${line}.`, `Сначала идёт число с меньшим числом десятков. Если десятков поровну, сравни единицы: ${line}.`),
    hint: pickHint(HINT.order, ''), rep: 'symbols', steps: extra.steps ?? 1 };
}
export const orderUpTo = (numbers, top, extra = {}) => order(numbers, null, { ...extra,
  q: next('orderUpTo', [
    () => W(`Numbers up to ${top}: put them in order, smallest first.`, `Skaitļi līdz ${top}: sakārto tos, sākot ar mazāko.`, `Числа до ${top}: расставь их по порядку, начиная с меньшего.`),
    () => W(`The cat has tiles up to ${top}. Order them, smallest first.`, `Kaķim ir plāksnītes līdz ${top}. Sakārto tās, sākot ar mazāko.`, `У кота плитки с числами до ${top}. Расставь их, начиная с меньшей.`),
    () => W(`Max hid numbers up to ${top} in a row. Put them in order.`, `Makss paslēpa rindā skaitļus līdz ${top}. Sakārto tos pēc kārtas.`, `Макс спрятал в ряд числа до ${top}. Расставь их по порядку.`),
  ]) });

// ---------- comparing ----------
const TRAY = {
  more: o => W(`The cat checks two trays of ${OB[o].en[1]}. Which tray has more?`, `Kaķis aplūko divas paplātes. Kurā ir vairāk ${OB[o].lvG}?`, `Кот смотрит на два подноса. На каком больше ${OB[o].ruG}?`),
  wants: o => W(`Max wants more ${OB[o].en[1]}. Which tray should he take?`, `Makss grib vairāk ${OB[o].lvG}. Kuru paplāti viņam ņemt?`, `Макс хочет побольше ${OB[o].ruG}. Какой поднос ему взять?`),
  find: o => W(`The cat hunts for ${OB[o].en[1]}. Which tray holds more?`, `Kaķis meklē ${OB[o].lvA[1]}. Kurā paplātē to ir vairāk?`, `Кот ищет, где больше ${OB[o].ruG}. Какой поднос выбрать?`),
};
const compareExp = (a, b) => {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  return W(`${hi} is more than ${lo}, because ${hi} comes later when you count.`, `${hi} ir vairāk nekā ${lo}, jo skaitot ${hi} nāk vēlāk.`, `${hi} больше, чем ${lo}, потому что при счёте ${hi} идёт позже.`);
};
/** Two trays of the same thing: tap the fuller one. */
export function trays(o, a, b, kind = 'more') {
  assert.notEqual(a, b);
  return { type: 'compare', q: TRAY[kind](o), pair: [a, b], object: o, exp: compareExp(a, b), hint: pickHint(HINT.trays, ''), rep: 'objects', steps: 1 };
}
const BIGGER = {
  plain: [
    W('Max holds up two number cards. Which is bigger?', 'Makss paceļ divas skaitļu kartītes. Kura ir lielāka?', 'Макс поднимает две карточки с числами. Какая больше?'),
    W('Anna points at two numbers. Which one is bigger?', 'Anna rāda uz diviem skaitļiem. Kurš ir lielāks?', 'Анна показывает на два числа. Какое больше?'),
    W('The cat sniffs two number cards. Which is bigger?', 'Kaķis ostās pie divām skaitļu kartītēm. Kura ir lielāka?', 'Кот обнюхивает две карточки с числами. Какая больше?'),
    W('Which of the two numbers is bigger?', 'Kurš no diviem skaitļiem ir lielāks?', 'Какое из двух чисел больше?'),
  ],
  door: [
    W('Two doors have numbers on them. Which is bigger?', 'Uz divām durvīm ir skaitļi. Kurš ir lielāks?', 'На двух дверях есть числа. Какое больше?'),
    W('Max looks at two house numbers. Which is bigger?', 'Makss skatās uz diviem māju numuriem. Kurš ir lielāks?', 'Макс смотрит на два номера домов. Какой больше?'),
    W('The cat can pick one of two doors. Which number is bigger?', 'Kaķis var izvēlēties vienas no divām durvīm. Kurš skaitlis ir lielāks?', 'Кот может выбрать одну из двух дверей. Какое число больше?'),
  ],
  score: [
    W('Anna and Max play a game. Which score is higher?', 'Anna un Makss spēlē spēli. Kurš rezultāts ir augstāks?', 'Анна и Макс играют в игру. Какой счёт выше?'),
    W('The cat counts points in a game. Which score is bigger?', 'Kaķis skaita punktus spēlē. Kurš rezultāts ir lielāks?', 'Кот считает очки в игре. Какой счёт больше?'),
    W('Max and Anna count their game points. Which is higher?', 'Makss un Anna skaita savus spēles punktus. Kurš rezultāts ir augstāks?', 'Макс и Анна считают свои очки в игре. Какой счёт выше?'),
  ],
};
/** Two bare numbers. */
export function bigger(a, b, kind = 'plain', extra = {}) {
  assert.notEqual(a, b);
  const hi = Math.max(a, b), lo = Math.min(a, b);
  const exp = hi < 20 ? compareExp(a, b)
    : Math.floor(hi / 10) !== Math.floor(lo / 10)
      ? W(`${hi} has ${Math.floor(hi / 10)} tens and ${lo} has ${Math.floor(lo / 10)}. More tens wins.`,
        `Skaitlī ${hi} ir ${Math.floor(hi / 10)} ${lvCount(Math.floor(hi / 10), 'desmits', 'desmiti')}, skaitlī ${lo} ir ${Math.floor(lo / 10)}. Kam desmitu vairāk, tas skaitlis ir lielāks.`,
        `В числе ${hi} есть ${Math.floor(hi / 10)} ${ruForm(Math.floor(hi / 10), 'десяток', 'десятка', 'десятков')}, а в числе ${lo} только ${Math.floor(lo / 10)}. Чем больше десятков, тем больше число.`)
      : W(`Both have ${Math.floor(hi / 10)} tens. ${hi % 10} ones beat ${lo % 10} ones, so ${hi} is bigger.`,
        `Abos ir ${Math.floor(hi / 10)} ${lvCount(Math.floor(hi / 10), 'desmits', 'desmiti')}. Vienu vairāk ir skaitlī ${hi}: ${hi % 10} pret ${lo % 10}, tāpēc ${hi} ir lielāks.`,
        `В обоих числах десятков поровну. Единиц больше у ${hi}: ${hi % 10} против ${lo % 10}, значит, ${hi} больше.`);
  return { type: 'compare', q: next(`bigger-${kind}`, BIGGER[kind].map(text => () => text)), pair: [a, b], exp, hint: pickHint(hi < 20 ? HINT.bigger : HINT.digits, ''), rep: 'symbols', steps: extra.steps ?? 1 };
}
export function howMore(o, a, b) {
  assert.ok(a > b);
  const d = a - b;
  return choice(W(`Anna has ${objects(o, a).en}, Max ${b}. How many more does Anna have?`,
    `Annai ir ${objects(o, a).lv}, Maksam ${b}. Par cik Annai ir vairāk?`,
    `У Анны ${objects(o, a).ru}, у Макса ${b}. На сколько у Анны больше?`),
  nums(d, [d + 1, a]), W(`${b} of them find a partner. Anna has ${d} without one. ${a} − ${b} = ${d}.`,
    `${b} lietām ir pāris. Annai bez pāra paliek ${d}. ${a} − ${b} = ${d}.`,
    `Пары есть у ${b} предметов. У Анны без пары остаётся ${d}. ${a} − ${b} = ${d}.`),
  HINT.howMore, { rep: 'objects', helpTemplate: 'subtraction', taskVisual: { kind: 'compare', left: a, right: b, object: o, owners: ['anna', 'max'] } });
}
const SAME_CHOICE = W('Both the same', 'Abiem vienādi', 'Поровну');
const ANNA = W('Anna', 'Annai', 'У Анны'), MAX = W('Max', 'Maksam', 'У Макса');
export function fewer(o, a, b) {
  assert.notEqual(a, b);
  const less = a < b, lo = Math.min(a, b), hi = Math.max(a, b);
  return choice(W(`Anna has ${objects(o, a).en}. Max has ${b}. Who has fewer?`,
    `Annai ir ${objects(o, a).lv}. Maksam ir ${b}. Kam ir mazāk?`,
    `У Анны ${objects(o, a).ru}, у Макса ${b}. У кого меньше?`),
  [less ? ANNA : MAX, less ? MAX : ANNA, SAME_CHOICE],
  W(`${lo} is less than ${hi}, so ${less ? 'Anna' : 'Max'} has fewer.`, `${lo} ir mazāk nekā ${hi}, tāpēc mazāk ir ${less ? 'Annai' : 'Maksam'}.`,
    `${lo} меньше, чем ${hi}, значит, меньше ${less ? 'у Анны' : 'у Макса'}.`), HINT.fewer, { helpTemplate: 'compare' });
}
/** Is it the same number? Minka's claim is "a = b". */
export function equalCounts(o, a, b) {
  const yes = a === b;
  return { type: 'true_false', q: next('equal', [
    () => W(`Anna has ${objects(o, a).en}. Max has ${b}. Do they have equal numbers?`, `Annai ir ${objects(o, a).lv}. Maksam ir ${b}. Vai viņiem ir vienāds skaits?`, `У Анны ${objects(o, a).ru}. У Макса ${b}. У них поровну?`),
    () => W(`Max has ${objects(o, a).en}. Anna has ${b}. Do they have equal numbers?`, `Maksam ir ${objects(o, a).lv}. Annai ir ${b}. Vai viņiem ir vienāds skaits?`, `У Макса ${objects(o, a).ru}. У Анны ${b}. У них поровну?`),
  ]),
    payload: { statement: `${a} = ${b}` }, isTrue: yes,
    exp: yes ? W(`True. Both groups have ${a}, so they are the same.`, `Pareizi. Abās grupās ir ${a}, tāpēc tās ir vienādas.`, `Верно. В обеих группах по ${a}, значит, поровну.`)
      : W(`False. ${a} and ${b} are different numbers.`, `Nepareizi. ${a} un ${b} ir dažādi skaitļi.`, `Неверно. ${a} и ${b} разные числа.`),
    hint: pickHint(HINT.same, ''), helpTemplate: 'compare', rep: 'symbols', steps: 1 };
}
const CHECK = {
  true: [
    W('Anna counts the cat’s toys one by one. Is her answer right?', 'Anna skaita kaķa rotaļlietas pa vienai. Vai viņas atbilde ir pareiza?', 'Анна считает игрушки кота по одной. Её ответ верный?'),
    W('Max counts on his fingers. Is his answer right?', 'Makss skaita uz pirkstiem. Vai viņa atbilde ir pareiza?', 'Макс считает по пальцам. Его ответ верный?'),
  ],
  line: [
    W('Max hops along the number line. Is his answer right?', 'Makss lec pa skaitļu taisni. Vai viņa atbilde ir pareiza?', 'Макс прыгает по числовой прямой. Его ответ верный?'),
    W('Anna counts steps on a number line. Is her answer right?', 'Anna skaita soļus pa skaitļu taisni. Vai viņas atbilde ir pareiza?', 'Анна считает шаги по числовой прямой. Её ответ верный?'),
    W('The cat hops on the number line. Is the answer right?', 'Kaķis lec pa skaitļu taisni. Vai atbilde ir pareiza?', 'Кот прыгает по числовой прямой. Ответ верный?'),
  ],
  sign: [
    W('Max compares two door numbers. Is the sign right?', 'Makss salīdzina divus durvju numurus. Vai zīme ir pareiza?', 'Макс сравнивает два номера дверей. Знак стоит верно?'),
    W('Anna compares two number cards. Is the sign right?', 'Anna salīdzina divas skaitļu kartītes. Vai zīme ir pareiza?', 'Анна сравнивает две карточки с числами. Знак стоит верно?'),
    W('The cat looks at two number plates. Is the sign right?', 'Kaķis aplūko divas skaitļu plāksnītes. Vai zīme ir pareiza?', 'Кот смотрит на две таблички с числами. Знак стоит верно?'),
  ],
  teen: [
    W('Max counts a ten and a few more. Is his answer right?', 'Makss skaita desmitu un vēl dažus. Vai viņa atbilde ir pareiza?', 'Макс считает десяток и ещё несколько. Его ответ верный?'),
    W('The cat packs ten balls and some more. Is the answer right?', 'Kaķis savāc desmit bumbu un vēl dažas. Vai atbilde ir pareiza?', 'Кот собирает десять мячей и ещё несколько. Ответ верный?'),
  ],
};
/** A sum or a "bigger than" claim to judge. */
export function claim(statement, kind, hint, extra = {}) {
  const [left, op, right] = statement.split(/([=>])/).map(s => s.trim());
  const value = expr => { const m = expr.match(/^(\d+)(?: ([+−]) (\d+))?$/); assert.ok(m, expr); return m[2] ? m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3] : +m[1]; };
  const a = value(left), b = value(right), yes = op === '=' ? a === b : a > b;
  const shown = op === '='
    ? yes ? W(`Work out the left side: ${left} = ${a}.`, `Izrēķini kreiso pusi: ${left} = ${a}.`, `Вычисли левую часть: ${left} = ${a}.`)
      : W(`Work out the left side: ${left} = ${a}, not ${b}.`, `Izrēķini kreiso pusi: ${left} = ${a}, nevis ${b}.`, `Вычисли левую часть: ${left} = ${a}, а не ${b}.`)
    : W(`Compare the two numbers: ${a} is ${a > b ? 'bigger' : 'smaller'} than ${b}.`, `Salīdzini abus skaitļus: ${a} ir ${a > b ? 'lielāks' : 'mazāks'} nekā ${b}.`, `Сравни два числа: ${a} ${a > b ? 'больше' : 'меньше'}, чем ${b}.`);
  const verdict = yes ? W('True.', 'Patiesi.', 'Верно.') : W('False.', 'Nepareizi.', 'Неверно.');
  return { type: 'true_false', q: next(`check-${kind}`, CHECK[kind].map(text => () => text)), payload: { statement }, isTrue: yes,
    exp: W(`${verdict.en} ${shown.en}`, `${verdict.lv} ${shown.lv}`, `${verdict.ru} ${shown.ru}`),
    hint: pickHint(hint, ''), helpTemplate: op === '>' ? 'compare' : 'bridge_positive', rep: 'symbols', steps: extra.steps ?? 1 };
}
export function pickExtreme(kind, list, story = 'plain', extra = {}) {
  const small = kind === 'smallest';
  const answer = (small ? Math.min : Math.max)(...list);
  const [a, b, c] = list;
  const q = story === 'plain'
    ? small ? W(`Max has cards ${a}, ${b} and ${c}. Which is the smallest?`, `Maksam ir kartītes ${a}, ${b} un ${c}. Kura ir mazākā?`, `У Макса карточки ${a}, ${b} и ${c}. Какая самая маленькая?`)
      : next('biggest', [
        () => W(`The cat has cards ${a}, ${b} and ${c}. Which is the biggest?`, `Kaķim ir kartītes ${a}, ${b} un ${c}. Kura ir lielākā?`, `У кота карточки ${a}, ${b} и ${c}. Какая самая большая?`),
        () => W(`Three doors say ${a}, ${b} and ${c}. Which is the biggest?`, `Uz trim durvīm ir ${a}, ${b} un ${c}. Kurš ir lielākais?`, `На трёх дверях числа ${a}, ${b} и ${c}. Какое самое большое?`),
      ])
    : small ? W(`Three house numbers: ${a}, ${b}, ${c}. Which is smallest?`, `Trīs māju numuri: ${a}, ${b}, ${c}. Kurš mazākais?`, `Три номера домов: ${a}, ${b}, ${c}. Какой самый маленький?`)
      : W(`Three jumps: ${a}, ${b}, ${c}. Which is longest?`, `Trīs lēcieni: ${a}, ${b}, ${c}. Kurš garākais?`, `Три прыжка: ${a}, ${b}, ${c}. Какой самый длинный?`);
  const line = [...list].sort((x, y) => x - y).join(', ');
  return choice(q, nums(answer, list.filter(n => n !== answer)),
    W(`In counting order: ${line}. The ${small ? 'smallest' : 'biggest'} is ${answer}.`, `Pēc kārtas: ${line}. ${small ? 'Mazākais' : 'Lielākais'} ir ${answer}.`,
      `По порядку: ${line}. ${small ? 'Самое маленькое' : 'Самое большое'} число ${answer}.`),
    answer >= 20 ? HINT.digits : small ? HINT.smallest : HINT.biggest, { helpTemplate: 'compare', ...extra });
}

// ---------- between and gaps ----------
export function between(lo, hi, answer, wrong) {
  assert.ok(answer > lo && answer < hi);
  assert.ok(wrong.every(w => !(w > lo && w < hi)), `only one choice lies between ${lo} and ${hi}: ${wrong}`);
  return choice(next('between', [
    () => W(`Which number is between ${lo} and ${hi}?`, `Kurš skaitlis ir starp ${lo} un ${hi}?`, `Какое число стоит между ${lo} и ${hi}?`),
    () => W(`Max’s house is between ${lo} and ${hi}. Which number is it?`, `Maksa māja ir starp ${lo} un ${hi}. Kāds ir tās numurs?`, `Дом Макса стоит между ${lo} и ${hi}. Какой у него номер?`),
    () => W(`The cat sits between steps ${lo} and ${hi}. Which step is it?`, `Kaķis sēž starp pakāpieniem ${lo} un ${hi}. Uz kura tas sēž?`, `Кот сидит между ступеньками ${lo} и ${hi}. На какой он сидит?`),
  ]),
    nums(answer, wrong), W(`Count from ${lo} to ${hi}. ${answer} comes after ${lo} and before ${hi}.`, `Skaiti no ${lo} līdz ${hi}. ${answer} ir pēc ${lo} un pirms ${hi}.`,
      `Считай от ${lo} до ${hi}. ${answer} идёт после ${lo} и перед ${hi}.`), HINT.between, { helpTemplate: 'number_range' });
}
const GAP = {
  row: [
    list => W(`The cat counts ${list}. Which number is missing?`, `Kaķis skaita ${list}. Kurš skaitlis trūkst?`, `Кот считает: ${list}. Какое число пропущено?`),
    list => W(`Anna writes ${list} in her book. Which is missing?`, `Anna ieraksta grāmatā ${list}. Kurš trūkst?`, `Анна пишет в тетради: ${list}. Какое число пропущено?`),
  ],
  steps: [
    list => W(`Max climbs stairs numbered ${list}. Which number is hidden?`, `Makss kāpj pa numurētiem pakāpieniem ${list}. Kurš skaitlis paslēpies?`, `Макс идёт по ступенькам с номерами ${list}. Какое число спряталось?`),
    list => W(`Stair numbers: ${list}. Which number is hidden?`, `Kāpņu numuri: ${list}. Kurš skaitlis paslēpies?`, `Номера ступенек: ${list}. Какое число спряталось?`),
  ],
};
export function gap(row, kind = 'row') {
  const at = row.indexOf('?'), known = row.findIndex(v => v !== '?');
  const answer = row[known] + (at - known);
  assert.ok(row.every((v, i) => v === '?' || v === row[known] + i - known), `a counting row: ${row}`);
  const list = row.join(', '), full = row.map(v => v === '?' ? answer : v).join(', ');
  let above = answer + 1 === row[at + 1] ? answer + 3 : answer + 1;
  if (above > 20 && answer <= 20) above = answer - 4; // The lesson still stays within twenty.
  return choice(next(`gap-${kind}`, GAP[kind], list), nums(answer, [above, answer - 1 === row[at - 1] ? answer - 3 : answer - 1]),
    W(`Count along: ${full}. The missing number is ${answer}.`, `Skaiti pēc kārtas: ${full}. Trūkst ${answer}.`, `Считай по порядку: ${full}. Пропущено ${answer}.`), HINT.gap, { helpTemplate: 'number_range' });
}
const SORT = {
  boxes: [
    n => W(`Sort numbers below ${n} and numbers ${n} or higher.`, `Sašķiro skaitļus divās grupās. Mazāk par ${n} vai vismaz ${n}?`, `Разложи числа по группам. Меньше ${n} или не меньше ${n}?`),
    n => W(`Help the cat sort numbers below ${n} and numbers ${n} or higher.`, `Palīdzi kaķim sašķirot skaitļus. Mazāk par ${n} vai vismaz ${n}?`, `Помоги коту разложить карточки. Меньше ${n} или не меньше ${n}?`),
    n => W(`Sort Anna’s cards. Put numbers below ${n} on the left.`, `Sašķiro Annas kartītes. Skaitļus zem ${n} liec pa kreisi.`, `Разложи карточки Анны. Числа меньше ${n} положи слева.`),
  ],
  cards: [n => W(`Help Max sort the cards. Put numbers below ${n} on the left.`, `Palīdzi Maksam sašķirot kartītes. Skaitļus zem ${n} liec pa kreisi.`, `Помоги Максу разложить карточки. Числа меньше ${n} положи слева.`)],
};
export function sort(boundary, numbers, kind = 'boxes', extra = {}) {
  assert.ok(numbers.includes(boundary), 'the boundary number is one of the tiles');
  const low = numbers.filter(n => n < boundary).sort((a, b) => a - b).join(', '), high = numbers.filter(n => n >= boundary).sort((a, b) => a - b).join(', ');
  assert.ok(low && high);
  return { type: 'sort_buckets', q: next(`sort-${kind}`, SORT[kind], boundary), payload: { rule: 'range', numbers, boundary },
    exp: W(`Below ${boundary}: ${low}. From ${boundary} up: ${high}.`, `Zem ${boundary}: ${low}. No ${boundary} uz augšu: ${high}.`, `Меньше ${boundary}: ${low}. От ${boundary} и больше: ${high}.`),
    hint: pickHint(HINT.sort, ''), rep: 'symbols', steps: extra.steps ?? 1 };
}

// ---------- tens and ones ----------
export function tenShells(n) {
  const s = 10 + n;
  return choice(W(`A box holds 10 shells. ${n} lie outside. How many in all?`, `Kastē ir 10 gliemežvāku. Ārpusē vēl ${n}. Cik kopā?`, `В коробке 10 ракушек. Снаружи ещё ${n}. Сколько всего?`),
    nums(s, [n, s + 1]), W(`One ten and ${n} ones make ${s}. 10 + ${n} = ${s}.`, `Viens desmits un ${n} ${lvCount(n, 'viens', 'vieni')} ir ${s}. 10 + ${n} = ${s}.`, `Один десяток и ещё ${n} дают ${s}. 10 + ${n} = ${s}.`),
    HINT.teen, { rep: 'objects', helpTemplate: 'addition', taskVisual: { kind: 'join', left: 10, right: n, object: 'shell' } });
}
export function tenAnd(n) {
  const s = 10 + n;
  return choice(W(`Max has 10 coins and finds ${n} more. How many now?`, `Maksam ir 10 monētu, un viņš atrod vēl ${n}. Cik tagad?`, `У Макса 10 монет, и он находит ещё ${n}. Сколько теперь?`),
    nums(s, [s + 1, s - 1]), W(`One ten and ${n} ones make ${s}. 10 + ${n} = ${s}.`, `Viens desmits un ${n} ${lvCount(n, 'viens', 'vieni')} ir ${s}. 10 + ${n} = ${s}.`, `Один десяток и ещё ${n} дают ${s}. 10 + ${n} = ${s}.`),
    HINT.teen, { helpTemplate: 'addition' });
}
export function splitTeen(t) {
  const n = t - 10;
  assert.ok(n > 0 && n < 10);
  return choice(next('splitTeen', [
    () => W(`${t} is 10 and how many more?`, `${t} ir 10 un vēl cik?`, `${t} — это 10 и ещё сколько?`),
    () => W(`Anna has ${t} shells. 10 fill a box. How many are left?`, `Annai ir ${t} gliemežvāku. 10 ir kastē. Cik ir palicis?`, `У Анны ${t} ${ruForm(t, 'ракушка', 'ракушки', 'ракушек')}. 10 лежат в коробке. Сколько осталось?`),
    () => W(`Max has ${t} stickers. A page holds 10. How many are loose?`, `Maksam ir ${t} uzlīmju. Lapā ir 10. Cik ir ārpus lapas?`, `У Макса ${t} ${ruForm(t, 'наклейка', 'наклейки', 'наклеек')}. На странице 10. Сколько наклеек ещё не приклеено?`),
    () => W(`${t} is one ten and how many ones?`, `${t} ir viens desmits un cik vienu?`, `${t} — это один десяток и сколько единиц?`),
  ]),
    nums(n, [n === 9 ? n - 1 : n + 1, 10]), W(`${t} is one ten and ${n} ones. 10 + ${n} = ${t}.`, `Skaitlī ${t} ir viens desmits un vēl ${n}. 10 + ${n} = ${t}.`, `${t} — это один десяток и ещё ${n}. 10 + ${n} = ${t}.`),
    HINT.split, { helpTemplate: 'base_ten_build' });
}
export function tensOnes(t, o) {
  const n = t * 10 + o;
  assert.ok(t !== o && o > 0);
  return choice(W(`Which number has ${t} tens and ${o} ones?`, `Kurā skaitlī ir ${t} ${lvCount(t, 'desmits', 'desmiti')} un ${o} ${lvCount(o, 'viens', 'vieni')}?`, `В каком числе ${t} ${ruForm(t, 'десяток', 'десятка', 'десятков')} и ${o} ${ruForm(o, 'единица', 'единицы', 'единиц')}?`),
    nums(n, [o * 10 + t, t + o]), W(`${t} tens are ${t * 10}, and ${o} more make ${n}.`, `${t} ${lvCount(t, 'desmits', 'desmiti')} ir ${t * 10}, un vēl ${o} ir ${n}.`, `${t} ${ruForm(t, 'десяток', 'десятка', 'десятков')} — это ${t * 10}, а вместе с ${o} получается ${n}.`),
    HINT.tensOnes, { helpTemplate: 'base_ten_build', steps: 2 });
}

// ---------- the number line ----------
const HOP = {
  forward: {
    many: [
      (s, d, st) => W(`From ${s}, the cat hops ${d} forward. Where does it land?`, `No ${s} kaķis lec ${d} ${st} uz priekšu. Kur tas nonāk?`, `От числа ${s} кот прыгает вперёд на ${d}. Куда он попадёт?`),
      (s, d, st) => W(`From ${s}, the frog jumps ${d} ahead. Where does it land?`, `No ${s} varde lec ${d} ${st} uz priekšu. Kur tā nonāk?`, `От числа ${s} лягушка прыгает вперёд на ${d}. Куда она попадёт?`),
      (s, d, st) => W(`Max starts on ${s} and hops ${d} forward. Where does he land?`, `Makss sāk no ${s} un lec ${d} ${st} uz priekšu. Kur viņš nonāk?`, `Макс стартует с числа ${s} и прыгает вперёд на ${d}. Куда он попадёт?`),
      (s, d, st) => W(`From ${s}, Anna’s bunny hops ${d} forward. Where does it stop?`, `No ${s} Annas trusis lec ${d} ${st} uz priekšu. Kur tas apstājas?`, `От числа ${s} кролик Анны прыгает вперёд на ${d}. Где он остановится?`),
      (s, d, st) => W(`Start at ${s} and hop ${d} forward. Where do you land?`, `Sāc no ${s} un lec ${d} ${st} uz priekšu. Kur tu nonāc?`, `Начни с числа ${s} и прыгни вперёд на ${d}. Куда ты попадёшь?`),
      (s, d, st) => W(`Minka’s toy mouse jumps ${d} forward from ${s}. Where is it?`, `Minkas pele lec ${d} ${st} uz priekšu no ${s}. Kur tā ir?`, `Мышка Минки прыгает на ${d} вперёд от ${s}. Где она?`),
    ],
    one: [
      s => W(`The cat on ${s} hops one step forward. Where does it land?`, `Kaķis no ${s} lec vienu soli uz priekšu. Kur tas nonāk?`, `Кот на числе ${s} прыгает на один шаг вперёд. Куда он попадёт?`),
      s => W(`Max is on ${s}. He takes one step forward. Where is he?`, `Makss ir uz ${s}. Viņš sper vienu soli uz priekšu. Kur viņš tagad?`, `Макс стоит на числе ${s}. Он делает один шаг вперёд. Где он теперь?`),
      s => W(`The frog on ${s} jumps one step ahead. Where does it land?`, `Varde no ${s} lec vienu soli uz priekšu. Kur tā nonāk?`, `Лягушка на числе ${s} прыгает на один шаг вперёд. Куда она попадёт?`),
      s => W(`Anna moves her counter one step forward from ${s}. Where is it?`, `Anna pavirza savu kauliņu par vienu soli uz priekšu no ${s}. Kur tas ir?`, `Анна двигает свою фишку на один шаг вперёд от ${s}. Где она теперь?`),
      s => W(`Minka stands on ${s} and steps one forward. Where is she?`, `Minka stāv uz ${s} un sper vienu soli uz priekšu. Kur viņa tagad?`, `Минка стоит на числе ${s} и делает шаг вперёд. Где она теперь?`),
    ],
  },
  back: {
    many: [
      (s, d, st) => W(`From ${s}, the cat hops ${d} back. Where does it land?`, `No ${s} kaķis lec ${d} ${st} atpakaļ. Kur tas nonāk?`, `От числа ${s} кот прыгает назад на ${d}. Куда он попадёт?`),
      (s, d, st) => W(`Max starts on ${s} and hops ${d} back. Where does he land?`, `Makss sāk no ${s} un lec ${d} ${st} atpakaļ. Kur viņš nonāk?`, `Макс стартует с числа ${s} и прыгает назад на ${d}. Куда он попадёт?`),
      (s, d, st) => W(`From ${s}, the frog jumps ${d} back. Where does it land?`, `No ${s} varde lec ${d} ${st} atpakaļ. Kur tā nonāk?`, `От числа ${s} лягушка прыгает назад на ${d}. Куда она попадёт?`),
    ],
    one: [s => W(`The cat on ${s} hops one step back. Where does it land?`, `Kaķis no ${s} lec vienu soli atpakaļ. Kur tas nonāk?`, `Кот на числе ${s} прыгает на один шаг назад. Куда он попадёт?`)],
  },
};
/** A hop along the line: forward when jump > 0, back when jump < 0. */
export function hop(start, jump, extra = {}) {
  const end = start + jump, d = Math.abs(jump), back = jump < 0, max = extra.max ?? 20;
  // The line must run past the goal so its end is never the answer (LandmarkLine entryScale).
  assert.ok(jump < 0 ? end > 0 : end < max, `hop ${start}${jump}: the goal sits on the end of the line`);
  assert.ok(jump && end >= 0 && end <= max);
  const steps = lvCount(d, 'soli', 'soļus');
  const q = next(`hop-${back ? 'back' : 'forward'}-${d === 1 ? 'one' : 'many'}`, HOP[back ? 'back' : 'forward'][d === 1 ? 'one' : 'many'], start, d, steps);
  const path = Array.from({ length: d }, (_, i) => start + Math.sign(jump) * (i + 1)).join(', ');
  const sum = `${start} ${back ? '−' : '+'} ${d} = ${end}`;
  return { type: 'number_line', q, payload: { start, jump, min: 0, max, correctValue: end },
    exp: W(`Count ${back ? 'back' : 'on'}: ${path}. ${sum}.`, `Skaiti ${back ? 'atpakaļ' : 'uz priekšu'}: ${path}. ${sum}.`, `Считай ${back ? 'назад' : 'вперёд'}: ${path}. ${sum}.`),
    hint: pickHint(back ? HINT.back : HINT.hop, ''), rep: 'number-line', steps: extra.steps ?? 1 };
}
/** The number some steps after or before another one, without the drawn line. */
export function stepsFrom(start, jump, extra = {}) {
  const end = start + jump, d = Math.abs(jump), back = jump < 0;
  const q = back ? W(`Which number is ${d} steps before ${start}?`, `Kurš skaitlis ir ${d} ${lvCount(d, 'soli', 'soļus')} pirms ${start}?`, `Какое число на ${d} ${ruForm(d, 'шаг', 'шага', 'шагов')} раньше ${start}?`)
    : W(`Which number is ${d} steps after ${start}?`, `Kurš skaitlis ir ${d} ${lvCount(d, 'soli', 'soļus')} aiz ${start}?`, `Какое число на ${d} ${ruForm(d, 'шаг', 'шага', 'шагов')} дальше ${start}?`);
  const path = Array.from({ length: d }, (_, i) => start + Math.sign(jump) * (i + 1)).join(', ');
  return choice(q, nums(end, [end + (back ? -1 : 1), start - jump]),
    W(`Count ${back ? 'back' : 'on'} from ${start}: ${path}. The answer is ${end}.`, `Skaiti no ${start} ${back ? 'atpakaļ' : 'uz priekšu'}: ${path}. Atbilde ir ${end}.`, `Считай от ${start} ${back ? 'назад' : 'вперёд'}: ${path}. Ответ ${end}.`),
    back ? HINT.before : HINT.after, { helpTemplate: 'bridge_positive', ...extra });
}
/** Two jumps in a row, told as a story. */
export function twoHops(start, first, second) {
  const mid = start + first, end = mid + second;
  assert.ok(first && second && mid >= 0 && end >= 0 && end <= 20);
  const a = Math.abs(first), b = Math.abs(second), again = first > 0 === second > 0;
  const dir = (n, lang) => n < 0 ? { en: 'back', lv: 'atpakaļ', ru: 'назад' }[lang] : { en: 'forward', lv: 'uz priekšu', ru: 'вперёд' }[lang];
  return choice(W(`Start on ${start}. Hop ${a} ${dir(first, 'en')}, then ${b} ${dir(second, 'en')}. Where are you?`,
    `Sāc ar ${start}. Lec ${a} ${dir(first, 'lv')}, tad ${again && first > 0 ? `vēl ${b}` : `${b} ${dir(second, 'lv')}`}. Kur esi?`,
    `Старт: ${start}. Прыгни ${dir(first, 'ru')} на ${a}, потом ${dir(second, 'ru')} на ${b}. Где ты?`),
  nums(end, [mid, end + 1]), W(`First jump: ${start} ${first < 0 ? '−' : '+'} ${a} = ${mid}. Second jump: ${mid} ${second < 0 ? '−' : '+'} ${b} = ${end}.`,
    `Pirmais lēciens: ${start} ${first < 0 ? '−' : '+'} ${a} = ${mid}. Otrais lēciens: ${mid} ${second < 0 ? '−' : '+'} ${b} = ${end}.`,
    `Первый прыжок: ${start} ${first < 0 ? '−' : '+'} ${a} = ${mid}. Второй прыжок: ${mid} ${second < 0 ? '−' : '+'} ${b} = ${end}.`),
  HINT.twoHops, { helpTemplate: 'bridge_positive', steps: 2 });
}
/** Minka's slip: pick the line that is right. `right` and the wrong lines are small statements. */
export function slip(q, wrongLine, right, others, exp, hint = HINT.repair, extra = {}) {
  const value = expr => { const m = expr.match(/^(\d+)(?: ([+−]) (\d+))?$/); return m[2] ? m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3] : +m[1]; };
  const holds = line => { const [l, op, r] = line.split(/([=<>])/).map(s => s.trim()); return op === '=' ? value(l) === value(r) : op === '>' ? value(l) > value(r) : value(l) < value(r); };
  assert.ok(!holds(wrongLine), `Minka's line is wrong: ${wrongLine}`);
  assert.ok(holds(right), `the repair is right: ${right}`);
  assert.ok(others.length === 2 && others.every(line => !holds(line) && line !== wrongLine), `only one line is right: ${others}`);
  return { type: 'fix_mistake', q, payload: { wrongWork: [wrongLine] }, list: [right, ...others].map(same), exp, hint: pickHint(hint, ''), rep: 'symbols', steps: extra.steps ?? 1 };
}
