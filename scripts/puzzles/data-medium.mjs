import { lvCount, ruForm } from './count-forms.mjs';
import { W, chart, read, total, diff, missing, words, row, rowChart, seen, rot } from './data-makers.mjs';

/** Medium data: scales in twos, fives and tens, totals, differences, missing bars, pictures worth two, tables and mistakes. */
const id = n => `medium-data-lesson-${n}`;
const TWO = { steps: 2 };
const q = (en, lv, ru) => W(en, lv, ru);

const HINT = {
  twos: q('Check how much one gap between the numbers is worth. A bar ending in the middle of a gap takes the number in the middle.',
    'Noskaidro, cik liela ir viena skalas iedaļa. Ja stabiņš beidzas pa vidu starp divām atzīmēm, ņem skaitli to vidū.',
    'Узнай цену деления шкалы. Если столбик заканчивается посередине между делениями, бери число посередине.'),
  fives: q('Count along the scale in its own jumps, such as five, ten, fifteen. Never count the lines as ones.',
    'Skaiti pa skalu tās lēcienos, piemēram, pieci, desmit, piecpadsmit. Neskaiti līnijas pa vienam.',
    'Считай по шкале её шагами, например пять, десять, пятнадцать. Не считай линии по одной.'),
  total: q('Read every bar and write the numbers down. Add pairs that make a round number first.',
    'Nolasi katru stabiņu un pieraksti skaitļus. Vispirms saskaiti pārus, kas dod apaļu skaitli.',
    'Прочитай каждый столбик и запиши числа. Сначала сложи пары, дающие круглое число.'),
  diff: q('Read the two bars you were asked about. Take the smaller number from the bigger one.',
    'Nolasi tos divus stabiņus, par kuriem jautā. No lielākā skaitļa atņem mazāko.',
    'Прочитай два столбика из вопроса. Из большего числа вычти меньшее.'),
  missing: q('The total is all bars together. Take away every bar you can see and the rest belongs to the hidden one.',
    'Kopskaits ir visu stabiņu summa. Atņem visus redzamos, un atlikums pieder paslēptajam.',
    'Общее число — это все столбики вместе. Вычти все видимые, и остаток принадлежит скрытому.'),
  pictures: q('Check what one picture is worth. Count in jumps of that amount, one jump for each picture.',
    'Noskaidro, ko nozīmē viens attēls. Skaiti šādiem lēcieniem, katram attēlam viens lēciens.',
    'Узнай, чему равна одна картинка. Считай такими шагами, по шагу на картинку.'),
  barTwos: q('Find what one step on the scale is worth. Count up the scale in twos until you reach the top of the bar.',
    'Noskaidro, cik liels ir viens skalas solis. Skaiti pa skalu pa diviem, līdz sasniedz stabiņa galu.',
    'Узнай, чему равен один шаг шкалы. Считай по шкале двойками, пока не дойдёшь до верха столбика.'),
  charts: q('Take one chart at a time and work out its number. Only then compare the two results.',
    'Apskati pa vienai diagrammai un atrodi tās skaitli. Tikai tad salīdzini abus rezultātus.',
    'Разбирай диаграммы по одной и находи число каждой. Только потом сравнивай результаты.'),
  cannot: q('Ask yourself what was counted. Anything that nobody counted or wrote down is not in the chart.',
    'Pajautā sev, kas tika skaitīts. Tā, ko neviens neskaitīja un nepierakstīja, diagrammā nav.',
    'Спроси себя, что считали. Того, что никто не считал и не записал, на диаграмме нет.'),
  table: q('A bar must end at the number in the table. Divide that number by the scale jump to count the gaps.',
    'Stabiņam jābeidzas pie skaitļa no tabulas. Izdali to ar skalas soli, lai uzzinātu iedaļu skaitu.',
    'Столбик должен заканчиваться на числе из таблицы. Раздели его на шаг шкалы и узнаешь число делений.'),
  mistakes: q('Do not trust the first answer. Read the scale jump, read the bars again and redo the sum yourself.',
    'Neuzticies pirmajai atbildei. Pārbaudi skalas soli, nolasi stabiņus vēlreiz un rēķini pats.',
    'Не верь первому ответу. Проверь шаг шкалы, прочитай столбики снова и посчитай самостоятельно.'),
};

/** Picture charts where one picture is worth two. */
const twos = (task, rows, ask = rows.map((_, i) => i)) => rowChart(task, rows, ask, { key: 2 });

const S2 = { step: 2, tick: 2 }, HALF = { step: 1, tick: 2 }, S5 = { step: 5, tick: 5 }, S10 = { step: 10, tick: 10 }, MID10 = { step: 5, tick: 10 };
const fruit = (v, o) => chart('fruit', ['apple', 'banana', 'plum'], v, o);
const birds = (v, o) => chart('birds', ['tit', 'crow', 'dove'], v, o);
const books = (v, o) => chart('books', ['anna', 'max', 'minka'], v, o);
const weather = (v, o) => chart('weather', ['sun', 'rain', 'snow'], v, o);
const points = (v, o) => chart('steps', ['anna', 'max', 'minka'], v, o);
const naps = (v, o) => chart('napTime', ['mon', 'tue', 'wed'], v, o);
const week = (v, o) => chart('visitors', ['mon', 'tue', 'wed', 'thu'], v, o);

const VOTES = {
  apple: rot(
    q('Max’s class voted on a fruit for the picnic. How many votes did apples get?', 'Maksa klase balsoja par augli pikniekam. Cik balsu saņēma āboli?', 'Класс Макса голосовал за фрукт для пикника. Сколько голосов получили яблоки?'),
    q('Anna asked her class to vote. How many votes did apples get?', 'Anna lūdza klasei nobalsot. Cik balsu saņēma āboli?', 'Анна попросила класс проголосовать. Сколько голосов получили яблоки?'),
    q('The cat is hoping for apples. How many votes do they have?', 'Kaķis cer uz āboliem. Cik balsu tiem ir?', 'Кот надеется на яблоки. Сколько у них голосов?')),
  banana: rot(
    q('Anna counts the fruit votes on the chart. How many votes did bananas get?', 'Anna skaita augļu balsis diagrammā. Cik balsu saņēma banāni?', 'Анна считает голоса за фрукты на диаграмме. Сколько голосов получили бананы?'),
    q('Max voted for bananas. How many votes did they get altogether?', 'Makss nobalsoja par banāniem. Cik balsu banāni saņēma kopā?', 'Макс проголосовал за бананы. Сколько всего голосов получили бананы?'),
    q('The cat taps the banana bar with a paw. How many votes is that?', 'Kaķis ar ķepu uzsit pa banānu stabiņu. Cik balsu tas ir?', 'Кот стучит лапой по столбику бананов. Сколько это голосов?')),
  plum: rot(
    q('Max asks his class to vote on a snack. How many votes did plums get?', 'Makss lūdz klasi nobalsot par našķi. Cik balsu saņēma plūmes?', 'Макс просит класс проголосовать за перекус. Сколько голосов получили сливы?'),
    q('Plums are Anna’s favourite. How many votes did they get?', 'Plūmes ir Annas mīļākās. Cik balsu tās saņēma?', 'Сливы — любимые у Анны. Сколько голосов они получили?'),
    q('The cat counted the plum votes on the chart. How many are there?', 'Kaķis saskaitīja plūmju balsis diagrammā. Cik to ir?', 'Кот посчитал голоса за сливы на диаграмме. Сколько их?')),
};
const BIRDS = {
  tit: rot(
    q('Max hung up a feeder in winter. How many tits visited it?', 'Makss ziemā uzkāra barotavu. Cik zīlīšu to apciemoja?', 'Зимой Макс повесил кормушку. Сколько синиц к ней прилетело?'),
    q('Anna counts the birds at the feeder. How many tits did she see?', 'Anna skaita putnus pie barotavas. Cik zīlīšu viņa redzēja?', 'Анна считает птиц у кормушки. Сколько синиц она увидела?'),
    q('The cat watches the feeder from the window. How many tits came?', 'Kaķis vēro barotavu pa logu. Cik zīlīšu atlidoja?', 'Кот смотрит на кормушку из окна. Сколько синиц прилетело?')),
  crow: rot(
    q('Anna watches the feeder in the garden. How many crows visited it?', 'Anna dārzā vēro barotavu. Cik vārnu to apciemoja?', 'Анна наблюдает в саду за кормушкой. Сколько ворон к ней прилетело?'),
    q('Max counted the crows at the feeder. How many came?', 'Makss skaitīja vārnas pie barotavas. Cik to atlidoja?', 'Макс считал ворон у кормушки. Сколько их прилетело?'),
    q('The cat watches the feeder from the window. How many crows came?', 'Kaķis vēro barotavu pa logu. Cik vārnu atlidoja?', 'Кот смотрит на кормушку из окна. Сколько ворон прилетело?')),
  dove: rot(
    q('Max notes the doves at the feeder. How many visited?', 'Makss pieraksta baložus pie barotavas. Cik to apciemoja?', 'Макс записывает голубей у кормушки. Сколько их прилетело?'),
    q('Anna spotted doves at the feeder. How many came?', 'Anna pamanīja baložus pie barotavas. Cik to atlidoja?', 'Анна заметила голубей у кормушки. Сколько их прилетело?'),
    q('How many doves did the cat see at the feeder?', 'Cik baložu kaķis redzēja pie barotavas?', 'Сколько голубей кот увидел у кормушки?')),
};
const POINTS = {
  anna: rot(
    q('How many points did Anna score?', 'Cik punktu ieguva Anna?', 'Сколько очков набрала Анна?'),
    q('Anna, Max and Minka played a board game. How many points did Anna score?', 'Anna, Makss un Minka spēlēja galda spēli. Cik punktu ieguva Anna?', 'Анна, Макс и Минка играли в настольную игру. Сколько очков набрала Анна?'),
    q('Look at Anna’s bar. How many points is that?', 'Paskaties uz Annas stabiņu. Cik punktu tas ir?', 'Посмотри на столбик Анны. Сколько это очков?')),
  max: rot(
    q('How many points did Max score?', 'Cik punktu ieguva Makss?', 'Сколько очков набрал Макс?'),
    q('Max keeps the score in the game. How many points did he get himself?', 'Makss pieraksta spēles rezultātu. Cik punktu ieguva viņš pats?', 'Макс записывает счёт игры. Сколько очков набрал он сам?'),
    q('Read Max’s bar. How many points did Max score?', 'Nolasi Maksa stabiņu. Cik punktu ieguva Makss?', 'Прочитай столбик Макса. Сколько очков набрал Макс?')),
};
const NAPS = {
  mon: rot(
    q('How many minutes did the cat sleep on Monday?', 'Cik minūšu kaķis gulēja pirmdien?', 'Сколько минут кот спал в понедельник?'),
    q('Anna timed the cat’s nap on Monday. How many minutes did it last?', 'Anna nomērīja kaķa snaudu pirmdien. Cik minūšu tā ilga?', 'Анна засекла сон кота в понедельник. Сколько минут он длился?'),
    q('How long did the cat nap on Monday, in minutes?', 'Cik minūšu kaķis snauda pirmdien?', 'Сколько минут кот дремал в понедельник?')),
  tue: rot(
    q('How many minutes did the cat sleep on Tuesday?', 'Cik minūšu kaķis gulēja otrdien?', 'Сколько минут кот спал во вторник?'),
    q('The cat curled up on Tuesday. How many minutes did it sleep?', 'Otrdien kaķis saritinājās kamolā. Cik minūšu viņš gulēja?', 'Во вторник кот свернулся клубком. Сколько минут он спал?'),
    q('Max read the Tuesday bar. How many minutes did the cat sleep?', 'Makss nolasīja otrdienas stabiņu. Cik minūšu kaķis gulēja?', 'Макс прочитал столбик вторника. Сколько минут спал кот?')),
  wed: rot(
    q('How many minutes did the cat sleep on Wednesday?', 'Cik minūšu kaķis gulēja trešdien?', 'Сколько минут кот спал в среду?'),
    q('Max timed the cat’s sleep on Wednesday. How many minutes was it?', 'Makss nomērīja kaķa miegu trešdien. Cik minūšu tas bija?', 'Макс засёк сон кота в среду. Сколько это минут?'),
    q('How long was the cat’s sleep on Wednesday, in minutes?', 'Cik minūšu ilgs bija kaķa miegs trešdien?', 'Сколько минут длился сон кота в среду?')),
};
const ALL_BOOKS = rot(
  q('Max adds up the reading chart. How many books did the three friends read altogether?', 'Makss saskaita lasīšanas diagrammu. Cik grāmatu trīs draugi izlasīja kopā?', 'Макс подводит итог по диаграмме чтения. Сколько книг трое друзей прочитали вместе?'),
  q('Anna, Max and Minka held a reading race. How many books did they read in all?', 'Anna, Makss un Minka sarīkoja lasīšanas sacensību. Cik grāmatu viņi izlasīja kopā?', 'Анна, Макс и Минка устроили соревнование по чтению. Сколько книг они прочитали всего?'),
  q('Anna pins the reading chart on the wall. How many books did the friends finish together?', 'Anna pie sienas pienāgo lasīšanas diagrammu. Cik grāmatu draugi pabeidza kopā?', 'Анна вешает на стену диаграмму чтения. Сколько книг друзья дочитали вместе?'));
const ALL_BIRDS = rot(
  q('Max watched the feeder all morning. How many birds visited it altogether?', 'Makss visu rītu vēroja barotavu. Cik putnu to apciemoja pavisam?', 'Макс всё утро наблюдал за кормушкой. Сколько всего птиц к ней прилетело?'),
  q('The cat counted every bird at the feeder. How many came in all?', 'Kaķis saskaitīja visus putnus pie barotavas. Cik to bija kopā?', 'Кот сосчитал всех птиц у кормушки. Сколько их было всего?'),
  q('Anna adds up the birds on the chart. How many came?', 'Anna saskaita putnus diagrammā. Cik to atlidoja?', 'Анна складывает птиц на диаграмме. Сколько их прилетело?'));
const ALL_VOTES = rot(
  q('The cat wants to know how many votes were cast altogether. What is the total?', 'Kaķis grib zināt, cik balsu nodots pavisam. Cik to ir kopā?', 'Кот хочет узнать, сколько всего голосов отдано. Сколько их вместе?'),
  q('Anna counted every vote in her class. How many were there?', 'Anna saskaitīja visas klases balsis. Cik to bija?', 'Анна посчитала все голоса в классе. Сколько их было?'),
  q('Add up the bars. How many votes did Max count?', 'Saskaiti stabiņus. Cik balsu saskaitīja Makss?', 'Сложи столбики. Сколько голосов насчитал Макс?'));
const MORE_AB = rot(
  q('Anna compares the fruit votes. How many more votes did apples get than bananas?', 'Anna salīdzina augļu balsis. Par cik balsīm āboli apsteidza banānus?', 'Анна сравнивает голоса за фрукты. На сколько голосов яблоки обогнали бананы?'),
  q('How many more votes did apples get than bananas?', 'Par cik balsīm āboli apsteidza banānus?', 'На сколько голосов у яблок больше, чем у бананов?'));
const MORE_AM = rot(
  q('How many more points did Anna score than Max?', 'Par cik punktiem Anna pārspēja Maksu?', 'На сколько очков Анна обошла Макса?'),
  q('Anna and Max played a game. How many points ahead is Anna?', 'Anna un Makss spēlēja spēli. Par cik punktiem Anna ir priekšā?', 'Анна и Макс играли в игру. На сколько очков Анна впереди?'),
  q('Max wants to catch up with Anna. How many points behind is he?', 'Makss grib panākt Annu. Par cik punktiem viņš atpaliek?', 'Макс хочет догнать Анну. На сколько очков он отстаёт?'));
const MORE_CT = rot(
  q('Max compares two kinds of birds at the feeder. How many more crows than tits were seen?', 'Makss salīdzina divus putnu veidus pie barotavas. Par cik vārnu redzēja vairāk nekā zīlīšu?', 'Макс сравнивает два вида птиц у кормушки. На сколько ворон увидели больше, чем синиц?'),
  q('The cat saw more crows than tits. How many more?', 'Kaķis redzēja vairāk vārnu nekā zīlīšu. Par cik vairāk?', 'Кот увидел больше ворон, чем синиц. На сколько больше?'));
const sumOf = list => list.reduce((a, b) => a + b, 0);
let lead = 0;
const votes = (n, tailLv, tailRu, tailEn) => {
  const k = lead++ % 3;
  if (k === 1) return q(`Anna counted ${n} votes altogether. ${tailEn}`, `Anna saskaitīja ${n} ${lvCount(n, 'balsi', 'balsis')}. ${tailLv}`,
    `Анна насчитала ${n} ${ruForm(n, 'голос', 'голоса', 'голосов')}. ${tailRu}`);
  if (k === 2) return q(`The class cast ${n} votes in all. ${tailEn}`, `Klase kopā nodeva ${n} ${lvCount(n, 'balsi', 'balsis')}. ${tailLv}`,
    `Класс отдал ${n} ${ruForm(n, 'голос', 'голоса', 'голосов')}. ${tailRu}`);
  return q(`Max counted ${n} votes altogether. ${tailEn}`, `Makss saskaitīja ${n} ${lvCount(n, 'balsi', 'balsis')}. ${tailLv}`,
    `Макс насчитал ${n} ${ruForm(n, 'голос', 'голоса', 'голосов')}. ${tailRu}`);
};
let hmax = 0, hdove = 0;
const HIDDEN = {
  plum: n => votes(n, 'Cik balsu bija par plūmēm?', 'Сколько из них за сливы?', 'How many were for plums?'),
  banana: n => votes(n, 'Cik balsu bija par banāniem?', 'Сколько из них за бананы?', 'How many were for bananas?'),
  max: n => (hmax++ % 2 ? q(`Anna, Max and Minka read ${n} books in all. How many did Max read?`, `Anna, Makss un Minka kopā izlasīja ${n} ${lvCount(n, 'grāmatu', 'grāmatas')}. Cik izlasīja Makss?`,
    `Анна, Макс и Минка вместе прочитали ${n} ${ruForm(n, 'книгу', 'книги', 'книг')}. Сколько прочитал Макс?`)
    : q(`The friends read ${n} books altogether. How many did Max read?`, `Draugi kopā izlasīja ${n} ${lvCount(n, 'grāmatu', 'grāmatas')}. Cik izlasīja Makss?`,
      `Друзья вместе прочитали ${n} ${ruForm(n, 'книгу', 'книги', 'книг')}. Сколько прочитал Макс?`)),
  dove: n => (hdove++ % 2 ? q(`The cat counted ${n} birds at the feeder. How many of them were doves?`, `Kaķis pie barotavas saskaitīja ${n} ${lvCount(n, 'putnu', 'putnus')}. Cik no tiem bija baloži?`,
    `Кот насчитал у кормушки ${n} ${ruForm(n, 'птицу', 'птицы', 'птиц')}. Сколько из них голубей?`)
    : q(`Anna counted ${n} birds at the feeder. How many of them were doves?`, `Anna pie barotavas saskaitīja ${n} ${lvCount(n, 'putnu', 'putnus')}. Cik no tiem bija baloži?`,
      `Анна насчитала у кормушки ${n} ${ruForm(n, 'птицу', 'птицы', 'птиц')}. Сколько из них голубей?`)),
};
/** A hidden bar: the story states the total of the chart. */
const hidden = (key, D, i, o) => missing(D, i, HIDDEN[key](sumOf(D.values)), undefined, o);

const daily = {
  twos: i => read(fruit([3 + (i % 5), 8 + (i % 3), 5 + (i % 4)], HALF), i % 3, [VOTES.apple(), VOTES.banana(), VOTES.plum()][i % 3]),
  fives: i => read(points([15 + 5 * (i % 4), 30 + 5 * (i % 3), 45 - 5 * (i % 5)], MID10), i % 2, [POINTS.anna(), POINTS.max()][i % 2]),
  total: i => total(books([5 * (1 + i % 3), 5 * (2 + i % 4), 5 * (1 + (i + 1) % 5)], S5), ALL_BOOKS()),
  diff: i => diff(points([45 + 5 * (i % 4), 10 + 5 * (i % 3), 30], S5), 0, 1, MORE_AM()),
  missing: i => hidden('dove', birds([6 + i % 5, 4 + (i * 2) % 5, 7 + i % 4]), 2),
  pictures: i => read(fruit([2 * (2 + i % 4), 2 * (1 + (i * 3) % 5), 2 * (3 + i % 3)], S2), i % 3, [VOTES.apple(), VOTES.banana(), VOTES.plum()][i % 3], undefined, { hint: HINT.barTwos }),
  charts: i => diff(birds([4 + i % 4, 9 + i % 3, 6 + i % 2]), 1, 0, MORE_CT()),
  cannot: i => total(birds([4 + i % 5, 2 + (i * 2) % 5, 6 + i % 3]), ALL_BIRDS()),
  table: i => hidden('plum', fruit([5 + i % 5, 2 + (i * 3) % 5, 6 + i % 4]), 2),
  mistakes: i => read(naps([15 + 10 * (i % 3), 30 + 5 * (i % 5), 45], MID10), i % 2, [NAPS.mon(), NAPS.tue()][i % 2]),
};

const NO_ONLY = q('No, it only counts', 'Nē, tā tikai skaita', 'Нет, она только считает');

export const MEDIUM_DATA = {
  [id(1)]: {
    title: q('Scales that count in twos', 'Skala pa diviem', 'Шкала по два'),
    description: q('Read bars when the numbers go up in twos.', 'Nolasi stabiņus, ja skaitļi aug pa diviem.', 'Читай столбики, когда числа растут по два.'),
    challenge: { title: q('Between the numbers', 'Starp skaitļiem', 'Между числами'), description: q('Compare bars that end between two numbers.', 'Salīdzini stabiņus, kas beidzas starp skaitļiem.', 'Сравни столбики, которые заканчиваются между числами.') },
    hint: HINT.twos,
    puzzles: [
      read(fruit([8, 4, 6], S2), 0, VOTES.apple(), [4, 10]),
      read(birds([6, 10, 4], S2), 1, BIRDS.crow(), [5, 8]),
      read(fruit([5, 8, 4], HALF), 0, VOTES.apple()),
      read(birds([8, 6, 9], HALF), 2, BIRDS.dove(), [8, 10]),
      read(points([7, 10, 4], HALF), 0, POINTS.anna(), [6, 8]),
      read(fruit([6, 11, 8], HALF), 1, VOTES.banana()),
      read(birds([10, 7, 5], HALF), 1, BIRDS.crow()),
      diff(fruit([11, 5, 8], HALF), 0, 1, MORE_AB(), [5, 8], TWO),
      read(weather([9, 7, 4], HALF), 1, q('How many rainy days does the chart show?', 'Cik lietainu dienu rāda diagramma?', 'Сколько дождливых дней показывает диаграмма?')),
      read(books([5, 12, 7], HALF), 2, q('How many books did Minka read?', 'Cik grāmatu izlasīja Minka?', 'Сколько книг прочитала Минка?')),
    ],
    daily: daily.twos,
  },
  [id(2)]: {
    title: q('Fives and tens', 'Pa pieciem un desmitiem', 'По пять и по десять'),
    description: q('Read scales that jump in fives and tens.', 'Nolasi skalas ar soli pieci vai desmit.', 'Читай шкалы с шагом пять и десять.'),
    challenge: { title: q('The cat’s long naps', 'Kaķa garās snaudas', 'Долгие сны кота'), description: q('Read two bars on a tens scale and compare.', 'Nolasi divus stabiņus un salīdzini.', 'Прочитай два столбика и сравни.') },
    hint: HINT.fives,
    puzzles: [
      read(points([15, 25, 10], S5), 0, POINTS.anna(), [3, 20], { by: 5 }),
      read(naps([30, 50, 20], S10), 1, NAPS.tue(), [5, 40]),
      read(naps([35, 20, 40], MID10), 0, NAPS.mon()),
      read(points([20, 35, 15], S5), 1, POINTS.max(), [7, 40]),
      read(fruit([7, 5, 9], HALF), 0, VOTES.apple(), undefined, { review: id(1) }),
      read(naps([40, 65, 30], MID10), 1, NAPS.tue()),
      read(naps([50, 30, 55], MID10), 2, NAPS.wed()),
      diff(naps([65, 25, 40], MID10), 0, 1, q('How many more minutes did the cat sleep on Monday than Tuesday?', 'Par cik minūtēm kaķis pirmdien gulēja ilgāk nekā otrdien?', 'На сколько минут в понедельник кот спал дольше, чем во вторник?'), [30, 50], TWO),
      read(points([45, 30, 25], MID10), 0, POINTS.anna()),
      read(birds([8, 5, 10], HALF), 1, BIRDS.crow(), undefined, { review: id(1) }),
    ],
    daily: daily.fives,
  },
  [id(3)]: {
    title: q('Totals from a chart', 'Kopskaits no diagrammas', 'Общее число по диаграмме'),
    description: q('Read every bar, then add them all.', 'Nolasi visus stabiņus un saskaiti.', 'Прочитай все столбики и сложи.'),
    challenge: { title: q('Four days of visitors', 'Četras apmeklētāju dienas', 'Гости за четыре дня'), description: q('Add four bars on a tens scale.', 'Saskaiti četrus stabiņus.', 'Сложи четыре столбика.') },
    hint: HINT.total,
    puzzles: [
      total(chart('books', ['anna', 'max'], [15, 10], S5), q('How many books did Anna and Max read altogether?', 'Cik grāmatu Anna un Makss izlasīja kopā?', 'Сколько книг Анна и Макс прочитали вместе?'), [20, 30]),
      total(fruit([8, 6, 10], S2), ALL_VOTES()),
      total(birds([12, 8, 6], S2), ALL_BIRDS()),
      total(points([30, 20, 40], S10), q('Anna, Max and Minka played a quiz game. How many points did they score altogether?', 'Anna, Makss un Minka spēlēja viktorīnu. Cik punktu viņi ieguva kopā?', 'Анна, Макс и Минка играли в викторину. Сколько очков они набрали вместе?')),
      read(naps([25, 40, 35], MID10), 0, NAPS.mon(), undefined, { review: id(2), steps: 2 }),
      total(books([15, 20, 25], S5), ALL_BOOKS()),
      total(points([35, 25, 50], MID10), q('Anna and Max add up every score in the game. What is the total score?', 'Anna un Makss saskaita visus spēles punktus. Cik punktu ir pavisam?', 'Анна и Макс складывают все очки игры. Сколько очков всего?')),
      total(week([20, 30, 25, 45], MID10), q('Anna helps at the school fair for four days. How many visitors came in those four days?', 'Anna četras dienas palīdz skolas gadatirgū. Cik apmeklētāju ieradās šajās četrās dienās?', 'Анна четыре дня помогает на школьной ярмарке. Сколько гостей пришло за эти четыре дня?')),
      total(naps([40, 45, 30], MID10), q('How many minutes did the cat sleep in these three days?', 'Cik minūšu kaķis nogulēja šajās trīs dienās?', 'Сколько минут кот проспал за эти три дня?')),
      read(points([25, 40, 55], MID10), 1, POINTS.max(), undefined, { review: id(2) }),
    ],
    daily: daily.total,
  },
  [id(4)]: {
    title: q('Find the difference', 'Atrodi starpību', 'Найди разницу'),
    description: q('Read two bars and see how far apart they are.', 'Nolasi divus stabiņus un atrodi starpību.', 'Прочитай два столбика и найди разницу.'),
    challenge: { title: q('Quiet Monday', 'Klusā pirmdiena', 'Тихий понедельник'), description: q('Compare two days out of four.', 'Salīdzini divas no četrām dienām.', 'Сравни два дня из четырёх.') },
    hint: HINT.diff,
    puzzles: [
      diff(fruit([10, 4, 8], S2), 0, 1, MORE_AB()),
      diff(birds([6, 14, 10], S2), 1, 0, MORE_CT()),
      diff(points([35, 20, 25], S5), 0, 1, MORE_AM()),
      diff(books([9, 5, 14]), 2, 0, q('How many more books did Minka read than Anna?', 'Par cik grāmatām Minka izlasīja vairāk nekā Anna?', 'На сколько книг Минка прочитала больше Анны?')),
      total(fruit([6, 12, 8], S2), ALL_VOTES(), undefined, { review: id(3) }),
      diff(naps([55, 40, 30], MID10), 0, 2, q('How much longer did the cat sleep on Monday than Wednesday, in minutes?', 'Par cik minūtēm kaķis pirmdien gulēja ilgāk nekā trešdien?', 'На сколько минут сон кота в понедельник дольше, чем в среду?')),
      diff(weather([14, 9, 5]), 0, 2, q('Anna keeps a weather diary for a month. How many more sunny days than snowy days were there?', 'Anna mēnesi vada laikapstākļu dienasgrāmatu. Par cik saulainu dienu bija vairāk nekā sniegotu?', 'Анна месяц ведёт дневник погоды. На сколько солнечных дней было больше, чем снежных?')),
      diff(week([25, 40, 35, 60], MID10), 3, 0, q('160 visitors came in four days. How many more came on Thursday than on Monday?', 'Četrās dienās bija 160 apmeklētāju. Par cik vairāk ceturtdien nekā pirmdien?', 'За четыре дня пришло 160 гостей. На сколько в четверг больше, чем в понедельник?'), undefined, TWO),
      diff(points([70, 45, 60], MID10), 0, 1, MORE_AM()),
      total(points([15, 30, 20], S5), q('The three friends played a game, and Max wrote down the scores. How many points did they score altogether?', 'Trīs draugi spēlēja spēli, un Makss pierakstīja rezultātus. Cik punktu viņi ieguva kopā?', 'Трое друзей играли в игру, а Макс записывал результаты. Сколько очков они набрали вместе?'), undefined, { review: id(3) }),
    ],
    daily: daily.diff,
  },
  [id(5)]: {
    title: q('The hidden bar', 'Paslēptais stabiņš', 'Скрытый столбик'),
    description: q('Use the total to find a bar that is not drawn.', 'Ar kopskaitu atrodi neuzzīmēto stabiņu.', 'По общему числу найди ненарисованный столбик.'),
    challenge: { title: q('One day is gone', 'Viena diena pazudusi', 'Один день пропал'), description: q('Take three known days from the total.', 'No kopskaita atņem trīs zināmās dienas.', 'Вычти из общего числа три известных дня.') },
    hint: HINT.missing,
    puzzles: [
      hidden('plum', fruit([6, 4, 7]), 2),
      hidden('dove', birds([8, 5, 9]), 2),
      hidden('banana', fruit([9, 7, 6]), 1),
      hidden('max', books([8, 11, 5]), 1),
      diff(birds([7, 13, 9]), 1, 0, MORE_CT(), undefined, { review: id(4), steps: 2 }),
      hidden('plum', fruit([12, 9, 13]), 2),
      hidden('dove', birds([13, 11, 8]), 2),
      missing(week([20, 35, 25, 40], S5), 2, q('120 visitors came in four days. How many came on Wednesday?', 'Četrās dienās ieradās 120 apmeklētāju. Cik ieradās trešdien?', 'За четыре дня пришло 120 гостей. Сколько пришло в среду?')),
      missing(points([35, 45, 30], S5), 1, q('The three scores add up to 110. What did Max score?', 'Trīs rezultāti kopā ir 110. Cik punktu ieguva Makss?', 'Три результата вместе дают 110. Сколько очков набрал Макс?')),
      diff(books([14, 8, 10]), 0, 1, q('How many more books did Anna read than Max?', 'Par cik grāmatām Anna izlasīja vairāk nekā Makss?', 'На сколько книг Анна прочитала больше Макса?'), undefined, { review: id(4) }),
    ],
    daily: daily.missing,
  },
  [id(6)]: {
    title: q('One picture means two', 'Viens attēls ir divi', 'Одна картинка — это два'),
    description: q('Read picture charts where each picture is worth two.', 'Nolasi attēlu diagrammas, kur attēls ir divi.', 'Читай диаграммы, где картинка значит, два.'),
    challenge: { title: q('Balloons for two', 'Baloni diviem', 'Шарики на двоих'), description: q('Count both rows in twos and add them.', 'Saskaiti abas rindas pa diviem.', 'Посчитай оба ряда двойками и сложи.') },
    hint: HINT.pictures,
    puzzles: [
      seen(twos('count', [row('points', 'star', 3)]), q('Max keeps score with stars. One star is 2 points. How many points does he have?', 'Makss pieraksta punktus ar zvaigznēm. Viena zvaigzne ir 2 punkti. Cik punktu viņam ir?', 'Макс записывает очки звёздами. Одна звезда — это 2 очка. Сколько у него очков?'), [3, 5],
        q('Three stars, each worth 2: 3 × 2 = 6.', 'Trīs zvaigznes, katra pa 2: 3 × 2 = 6.', 'Три звезды, каждая по 2: 3 × 2 = 6.')),
      seen(twos('count', [row('anna', 'book', 5)]), q('One picture is 2 books. How many books did Anna read?', 'Viens attēls ir 2 grāmatas. Cik grāmatu izlasīja Anna?', 'Одна картинка — это 2 книги. Сколько книг прочитала Анна?'), [5, 7],
        q('Five pictures, each worth 2: 5 × 2 = 10.', 'Pieci attēli, katrs pa 2: 5 × 2 = 10.', 'Пять картинок, каждая по 2: 5 × 2 = 10.')),
      read(fruit([12, 6, 8], S2), 0, q('Anna’s vote chart counts in twos. How many votes did apples get?', 'Annas balsojuma diagrammas skala iet pa diviem. Cik balsu ieguva āboli?', 'Шкала диаграммы голосования Анны идёт по два. Сколько голосов у яблок?'), [6, 10], { hint: HINT.barTwos }),
      seen(twos('difference', [row('anna', 'ball', 6), row('max', 'ball', 4)]), q('One ball is 2 points. How many more points does Anna have?', 'Viena bumba ir 2 punkti. Par cik punktiem Annai ir vairāk?', 'Один мяч — это 2 очка. На сколько очков у Анны больше?'), [2, 10],
        q('Anna has 2 more pictures. 2 × 2 = 4 points.', 'Annai ir par 2 attēliem vairāk. 2 × 2 = 4 punkti.', 'У Анны на 2 картинки больше. 2 × 2 = 4 очка.')),
      hidden('max', books([9, 12, 7]), 1, { review: id(5) }),
      read(birds([10, 14, 8], S2), 1, q('Max’s bird chart counts in twos. How many crows came to the feeder?', 'Maksa putnu diagrammas skala iet pa diviem. Cik vārnu atlidoja pie barotavas?', 'Шкала диаграммы птиц Макса идёт по два. Сколько ворон прилетело к кормушке?'), [7, 12], { hint: HINT.barTwos }),
      diff(fruit([14, 6, 10], S2), 0, 2, q('The cat’s vote chart counts in twos. How many more votes did apples get than plums?', 'Kaķa balsojuma diagrammas skala iet pa diviem. Par cik balsīm āboli apsteidza plūmes?', 'Шкала диаграммы голосования кота идёт по два. На сколько голосов яблоки обогнали сливы?'), [2, 6], { hint: HINT.diff }),
      seen(twos('total', [row('anna', 'balloon', 7), row('max', 'balloon', 4)]), q('Anna and Max count their balloons in pictures. One picture is 2 balloons. How many balloons altogether?', 'Anna un Makss skaita savus balonus attēlos. Viens attēls ir 2 baloni. Cik balonu pavisam?', 'Анна и Макс считают свои шарики по картинкам. Одна картинка — это 2 шарика. Сколько всего шариков?'), [11, 14],
        q('Count all the pictures, then multiply by 2: 7 + 4 = 11 and 11 × 2 = 22.', 'Saskaiti visus attēlus un reizini ar 2: 7 + 4 = 11 un 11 × 2 = 22.', 'Посчитай все картинки и умножь на 2: 7 + 4 = 11 и 11 × 2 = 22.'), TWO),
      total(books([8, 14, 6], S2), q('The reading chart counts in twos. How many books did Anna, Max and Minka read altogether?', 'Lasīšanas diagrammas skala iet pa diviem. Cik grāmatu Anna, Makss un Minka izlasīja kopā?', 'Шкала диаграммы чтения идёт по два. Сколько книг Анна, Макс и Минка прочитали вместе?'), undefined, { hint: HINT.total }),
      hidden('plum', fruit([8, 13, 9]), 2, { review: id(5) }),
    ],
    daily: daily.pictures,
  },
  [id(7)]: {
    title: q('Two charts', 'Divas diagrammas', 'Две диаграммы'),
    description: q('Compare what two groups or weeks show.', 'Salīdzini divas grupas vai nedēļas.', 'Сравни две группы или две недели.'),
    challenge: { title: q('Week against week', 'Nedēļa pret nedēļu', 'Неделя против недели'), description: q('Add each week, then compare the totals.', 'Saskaiti katru nedēļu un salīdzini.', 'Сложи каждую неделю и сравни.') },
    hint: HINT.charts,
    puzzles: [
      diff(fruit([9, 5, 7]), 0, 1, q('Max shows the chart of class A. How many more votes did apples get than bananas?', 'Makss rāda A klases diagrammu. Par cik balsīm āboli apsteidza banānus?', 'Макс показывает диаграмму класса А. На сколько голосов яблоки обогнали бананы?')),
      words(q('Anna’s chart shows 8 apple votes. Max’s chart shows 5. Whose class liked apples more?', 'Annas diagrammā par āboliem 8 balsis, Maksa diagrammā 5. Kurai klasei āboli patīk vairāk?', 'На диаграмме Анны за яблоки 8 голосов, у Макса — 5. Чей класс больше любит яблоки?'),
        [q('Anna’s class', 'Annas klasei', 'Класс Анны'), q('Max’s class', 'Maksa klasei', 'Класс Макса'), q('Both the same', 'Abām vienādi', 'Одинаково')],
        q('8 is more than 5, so Anna’s class cast more apple votes.', '8 ir vairāk nekā 5, tāpēc Annas klasē ābolu balsu ir vairāk.', '8 больше 5, значит, в классе Анны за яблоки голосов больше.')),
      diff(books([13, 7, 10]), 0, 1, q('This is week one. How many more books did Anna read than Max?', 'Šī ir pirmā nedēļa. Par cik grāmatām Anna izlasīja vairāk nekā Makss?', 'Это первая неделя. На сколько книг Анна прочитала больше Макса?')),
      words(q('Anna and Max count votes in their classes. Class A voted 4, 6 and 5. Class B voted 7, 3 and 8. Which class has more voters?', 'Anna un Makss skaita balsis savās klasēs. A klasē balsis ir 4, 6 un 5. B klasē 7, 3 un 8. Kurā klasē balsotāju vairāk?', 'Анна и Макс считают голоса в своих классах. В классе А голоса 4, 6 и 5. В классе Б — 7, 3 и 8. Где голосовавших больше?'),
        [q('Class B', 'B klasē', 'В классе Б'), q('Class A', 'A klasē', 'В классе А'), q('Both the same', 'Abās vienādi', 'Одинаково')],
        q('A: 4 + 6 + 5 = 15. B: 7 + 3 + 8 = 18. Class B has more.', 'A: 4 + 6 + 5 = 15. B: 7 + 3 + 8 = 18. B klasē vairāk.', 'А: 4 + 6 + 5 = 15. Б: 7 + 3 + 8 = 18. В классе Б больше.')),
      seen(twos('count', [row('minka', 'star', 9)]), q('One star is two points. How many points did Minka win?', 'Viena zvaigzne ir divi punkti. Cik punktu ieguva Minka?', 'Одна звезда — это два очка. Сколько очков у Минки?'), [9, 11],
        q('Nine stars, each worth 2: 9 × 2 = 18.', 'Deviņas zvaigznes, katra pa 2: 9 × 2 = 18.', 'Девять звёзд, каждая по 2: 9 × 2 = 18.'), { review: id(6), steps: 2, rep: 'diagram' }),
      total(books([11, 9, 14]), q('Anna, Max and Minka read again in week two. How many books were read altogether?', 'Anna, Makss un Minka lasīja arī otrajā nedēļā. Cik grāmatu izlasīts pavisam?', 'Анна, Макс и Минка читали и на второй неделе. Сколько всего книг прочитано?')),
      total(week([35, 20, 45, 30], S5), q('The chart shows the first week of the fair that Anna’s class runs. How many visitors came?', 'Diagramma rāda pirmo nedēļu gadatirgū, ko rīko Annas klase. Cik apmeklētāju ieradās?', 'Диаграмма показывает первую неделю ярмарки, которую проводит класс Анны. Сколько пришло гостей?')),
      words(q('Anna counts the books her class read. Week one: 6, 5 and 4 books. Week two: 8, 7 and 9 books. How many more in week two?', 'Anna skaita, cik grāmatu izlasīja viņas klase. Pirmajā nedēļā 6, 5 un 4 grāmatas, otrajā 8, 7 un 9. Par cik otrajā vairāk?', 'Анна считает, сколько книг прочитал её класс. Первая неделя: 6, 5 и 4 книги. Вторая: 8, 7 и 9. На сколько во второй больше?'), [9, 15, 24],
        q('Week one is 15 and week two is 24. Take the smaller from the bigger: 24 − 15 = 9.', 'Pirmā nedēļa ir 15, otrā ir 24. No lielākā atņem mazāko: 24 − 15 = 9.', 'Первая неделя — 15, вторая — 24. Из большего вычти меньшее: 24 − 15 = 9.'), TWO),
      diff(week([40, 65, 50, 35], S5), 1, 3, q('At the school fair, Max compares two days. How many more visitors came on Tuesday than on Thursday?', 'Makss skolas gadatirgū salīdzina divas dienas. Par cik apmeklētāju otrdien bija vairāk nekā ceturtdien?', 'Макс на школьной ярмарке сравнивает два дня. На сколько гостей во вторник было больше, чем в четверг?')),
      read(fruit([12, 8, 14], S2), 2, q('Max’s vote chart counts in twos. How many votes did plums get?', 'Maksa balsojuma diagrammas skala iet pa diviem. Cik balsu ieguva plūmes?', 'Шкала диаграммы голосования Макса идёт по два. Сколько голосов у слив?'), [7, 12], { review: id(6) }),
    ],
    daily: daily.charts,
  },
  [id(8)]: {
    title: q('What the chart can’t tell', 'Ko diagramma nepasaka', 'Чего диаграмма не расскажет'),
    description: q('Notice which questions the numbers cannot answer.', 'Pamani, uz ko skaitļi neatbild.', 'Замечай, на что числа не отвечают.'),
    challenge: { title: q('Books or pages?', 'Grāmatas vai lappuses?', 'Книги или страницы?'), description: q('Decide what a count of books really shows.', 'Izlem, ko īsti rāda grāmatu skaits.', 'Реши, что на самом деле показывает число книг.') },
    hint: HINT.cannot,
    puzzles: [
      words(q('A chart counts votes for fruit. Can it tell you why Anna likes apples?', 'Diagramma skaita balsis par augļiem. Vai tā pasaka, kāpēc Annai garšo āboli?', 'Диаграмма считает голоса за фрукты. Расскажет ли она, почему Анна любит яблоки?'),
        [NO_ONLY, q('Yes, by the tallest bar', 'Jā, pēc augstākā stabiņa', 'Да, по самому высокому столбику'), q('Yes, by the bar colour', 'Jā, pēc stabiņa krāsas', 'Да, по цвету столбика')],
        q('The chart holds numbers of votes. Reasons were never counted.', 'Diagrammā ir balsu skaits. Iemeslus neviens neskaitīja.', 'На диаграмме только число голосов. Причины никто не считал.')),
      words(q('A chart shows goals for each player. Which question can it not answer?', 'Diagramma rāda katra spēlētāja vārtus. Uz kuru jautājumu tā neatbild?', 'Диаграмма показывает голы каждого игрока. На какой вопрос она не ответит?'),
        [q('Who passed the ball?', 'Kurš piespēlēja bumbu?', 'Кто отдал пас?'), q('Who scored most?', 'Kurš guva visvairāk?', 'Кто забил больше всех?'), q('How many goals altogether?', 'Cik vārtu pavisam?', 'Сколько всего голов?')],
        q('Only goals were counted. Passes are not in the chart.', 'Skaitīti tikai vārti. Piespēļu diagrammā nav.', 'Считали только голы. Передач на диаграмме нет.')),
      read(weather([11, 8, 5]), 1, q('Max charts a month of weather. How many rainy days were there?', 'Makss diagrammā atzīmē mēneša laikapstākļus. Cik bija lietainu dienu?', 'Макс отметил на диаграмме погоду за месяц. Сколько было дождливых дней?')),
      words(q('A May chart shows 8 rainy days. What does it not tell us?', 'Maija diagrammā ir 8 lietainas dienas. Ko tā nepasaka?', 'Майская диаграмма показывает 8 дождливых дней. Чего она не говорит?'),
        [q('Which dates were rainy', 'Kuros datumos lija', 'В какие числа шёл дождь'), q('How many days were rainy', 'Cik dienu lija', 'Сколько дней шёл дождь'), q('That rain fell in May', 'Ka maijā lija', 'Что в мае шёл дождь')],
        q('The bar counts days. It does not keep their dates.', 'Stabiņš skaita dienas. Datumus tas nesaglabā.', 'Столбик считает дни. Даты он не хранит.')),
      words(q('The cat reads two class results. Class A voted 9 and 7. Class B voted 8 and 5. How many more votes does class A have?', 'Kaķis lasa divu klašu rezultātus. A klasē balsis ir 9 un 7, B klasē 8 un 5. Par cik A klasei balsu vairāk?', 'Кот читает результаты двух классов. В классе А голоса 9 и 7, в классе Б — 8 и 5. На сколько голосов в классе А больше?'), [3, 16, 13],
        q('Add each group’s bars, then compare. A: 9 + 7 = 16. B: 8 + 5 = 13. 16 − 13 = 3.', 'Saskaiti katras grupas stabiņus, tad salīdzini. A: 9 + 7 = 16. B: 8 + 5 = 13. 16 − 13 = 3.', 'Сложи столбики каждой группы и сравни. А: 9 + 7 = 16. Б: 8 + 5 = 13. 16 − 13 = 3.'), { review: id(7), steps: 2 }),
      total(birds([12, 7, 9]), q('The cat counted birds at the feeder for one hour. How many birds came in that hour?', 'Kaķis stundu skaitīja putnus pie barotavas. Cik putnu atlidoja šajā stundā?', 'Кот час считал птиц у кормушки. Сколько птиц прилетело за этот час?')),
      diff(points([55, 35, 40], S5), 0, 1, MORE_AM()),
      words(q('Anna read 5 books and Max read 8. Does that show who read more pages?', 'Anna izlasīja 5 grāmatas, Makss 8. Vai tas rāda, kurš izlasīja vairāk lappušu?', 'Анна прочитала 5 книг, а Макс — 8. Видно ли, кто прочитал больше страниц?'),
        [q('No, books differ in length', 'Nē, grāmatas ir dažāda garuma', 'Нет, книги разной длины'), q('Yes, Max read more', 'Jā, Makss izlasīja vairāk', 'Да, Макс прочитал больше'), q('Yes, Anna read more', 'Jā, Anna izlasīja vairāk', 'Да, Анна прочитала больше')],
        q('Five long books can have more pages than 8 short ones. Pages were not counted: only books, 5 and 8.', 'Piecās biezās grāmatās var būt vairāk lappušu nekā 8 plānās. Lappuses neskaitīja, tikai grāmatas: 5 un 8.', 'В пяти толстых книгах может быть больше страниц, чем в 8 тонких. Страницы не считали, только книги: 5 и 8.'), TWO),
      read(naps([45, 70, 55], MID10), 1, NAPS.tue()),
      diff(books([11, 14, 9]), 1, 0, q('In this week’s chart, how many more books did Max read than Anna?', 'Šīs nedēļas diagrammā: par cik grāmatām Makss izlasīja vairāk nekā Anna?', 'На диаграмме этой недели: на сколько книг Макс прочитал больше Анны?'), undefined, { review: id(7) }),
    ],
    daily: daily.cannot,
  },
  [id(9)]: {
    title: q('From table to chart', 'No tabulas uz diagrammu', 'Из таблицы в диаграмму'),
    description: q('Decide where each bar must end when you draw a chart.', 'Izlem, kur jābeidzas stabiņam, kad zīmē diagrammu.', 'Реши, где заканчивается столбик, когда чертишь диаграмму.'),
    challenge: { title: q('A scale in fours', 'Skala pa četriem', 'Шкала по четыре'), description: q('Count the gaps a tall bar needs.', 'Saskaiti, cik iedaļu vajag augstam stabiņam.', 'Посчитай деления для высокого столбика.') },
    hint: HINT.table,
    puzzles: [
      words(q('Anna’s table says Tuesday had 8 birds. On a scale in 2s, how many steps tall would the bar be?', 'Annas tabulā otrdien ir 8 putni. Cik iedaļu augsts būtu stabiņš skalā pa 2?', 'В таблице Анны во вторник 8 птиц. Сколько делений в высоту был бы столбик на шкале по 2?'), [4, 8, 6],
        q('Each gap is 2, so 8 ÷ 2 = 4 gaps.', 'Katra iedaļa ir 2, tāpēc 8 ÷ 2 = 4 iedaļas.', 'Каждое деление — это 2, значит, 8 ÷ 2 = 4 деления.')),
      words(q('Max’s table says 15 votes for plums. On a scale in 5s, how many steps tall would the bar be?', 'Maksa tabulā par plūmēm ir 15 balsis. Cik iedaļu augsts būtu stabiņš skalā pa 5?', 'В таблице Макса за сливы 15 голосов. Сколько делений в высоту был бы столбик на шкале по 5?'), [3, 5, 10],
        q('Each gap is 5, so 15 ÷ 5 = 3 gaps.', 'Katra iedaļa ir 5, tāpēc 15 ÷ 5 = 3 iedaļas.', 'Каждое деление — это 5, значит, 15 ÷ 5 = 3 деления.')),
      hidden('plum', fruit([8, 12, 7]), 2),
      words(q('The cat’s nap table says 35 minutes. The scale counts in 10s. Where must the bar end?', 'Kaķa snaudu tabulā ir 35 minūtes. Skala iet pa 10. Kur jābeidzas stabiņam?', 'В таблице снов кота 35 минут. Шкала идёт по 10. Где должен закончиться столбик?'),
        [q('Halfway between 30 and 40', 'Pusceļā starp 30 un 40', 'Посередине между 30 и 40'), q('Exactly at 30', 'Tieši pie 30', 'Ровно на 30'), q('Halfway between 40 and 50', 'Pusceļā starp 40 un 50', 'Посередине между 40 и 50')],
        q('35 is 5 above 30 and 5 below 40.', '35 ir par 5 vairāk nekā 30 un par 5 mazāk nekā 40.', '35 на 5 больше 30 и на 5 меньше 40.')),
      words(q('Max saw seven cats on his street, and a chart shows it. Can the chart tell their names?', 'Makss savā ielā redzēja septiņus kaķus, un diagramma to rāda. Vai diagramma pasaka viņu vārdus?', 'Макс увидел на своей улице семь котов, и диаграмма это показывает. Назовёт ли диаграмма их имена?'),
        [NO_ONLY, q('Yes, under the bar', 'Jā, zem stabiņa', 'Да, под столбиком'), q('Yes, by the height', 'Jā, pēc augstuma', 'Да, по высоте')],
        q('Only the number 7 was recorded, not any names.', 'Pierakstīts tikai skaitlis 7, vārdu nav.', 'Записано только число 7, имён нет.'), { review: id(8), steps: 2 }),
      hidden('max', books([13, 8, 11]), 1),
      read(points([60, 45, 70], MID10), 2, q('Max drew this chart from a table. What number must the table show for Minka?', 'Makss uzzīmēja diagrammu pēc tabulas. Kādam skaitlim tabulā jābūt pie Minkas?', 'Макс начертил диаграмму по таблице. Какое число в таблице у Минки?')),
      words(q('Table: Anna 12, Max 20, Minka 8. On a scale in 4s, how many steps tall would Max’s bar be?', 'Tabula: Anna 12, Makss 20, Minka 8. Cik iedaļu augsts būtu Maksa stabiņš skalā pa 4?', 'Таблица: Анна 12, Макс 20, Минка 8. Сколько делений в высоту был бы столбик Макса на шкале по 4?'), [5, 4, 3],
        q('Use Max’s number: 20 ÷ 4 = 5 gaps.', 'Ņem Maksa skaitli: 20 ÷ 4 = 5 iedaļas.', 'Бери число Макса: 20 ÷ 4 = 5 делений.'), TWO),
      missing(week([25, 45, 30, 50], S5), 1, q('Anna’s table of fair visitors totals 150. How tall must the Tuesday bar be?', 'Annas gadatirgus apmeklētāju tabulā kopā ir 150. Cik augstam jābūt otrdienas stabiņam?', 'В таблице Анны по гостям ярмарки всего 150. Какой высоты должен быть столбик вторника?')),
      read(weather([13, 9, 4]), 0, q('Max’s weather chart cannot name the dates. How many sunny days does it show?', 'Maksa laikapstākļu diagramma datumus nepasaka. Cik saulainu dienu tā rāda?', 'Диаграмма погоды Макса не называет даты. Сколько солнечных дней она показывает?'), undefined, { review: id(8) }),
    ],
    daily: daily.table,
  },
  [id(10)]: {
    title: q('Catch Minka’s mistakes', 'Pieķer Minkas kļūdas', 'Поймай ошибки Минки'),
    description: q('Check readings and sums that went wrong.', 'Pārbaudi kļūdainus nolasījumus un summas.', 'Проверь ошибочные чтения и суммы.'),
    challenge: { title: q('The real gap', 'Īstā starpība', 'Настоящая разница'), description: q('Fix a comparison that used the wrong bars.', 'Izlabo salīdzinājumu ar nepareiziem stabiņiem.', 'Исправь сравнение не тех столбиков.') },
    hint: HINT.mistakes,
    puzzles: [
      read(fruit([8, 6, 10], S2), 2, q('Minka counted gaps and read 5 for plums. How many votes is it really?', 'Minka saskaitīja iedaļas un plūmēm nolasīja 5. Cik balsu ir patiesībā?', 'Минка посчитала деления и прочитала у слив 5. Сколько голосов на самом деле?'), [5, 8]),
      total(books([15, 25, 20], S5), q('Minka added only two bars and got 40. What is the real total?', 'Minka saskaitīja tikai divus stabiņus un ieguva 40. Kāda ir īstā summa?', 'Минка сложила только два столбика и получила 40. Какова настоящая сумма?'), [40, 45]),
      read(naps([45, 30, 60], MID10), 0, q('Minka read 40 for Monday. How many minutes did the cat really sleep then?', 'Minka pirmdienai nolasīja 40. Cik minūšu kaķis tad gulēja patiesībā?', 'Минка прочитала для понедельника 40. Сколько минут кот спал на самом деле?'), [40, 50]),
      diff(fruit([14, 8, 10], S2), 0, 1, q('Minka added apples and bananas. How many more apple votes are there really?', 'Minka saskaitīja ābolus ar banāniem. Par cik balsīm ābolu patiesībā vairāk?', 'Минка сложила яблоки с бананами. На сколько голосов яблок на самом деле больше?'), [22, 4]),
      words(q('Table: 24 birds. On a scale in 4s, how many steps tall would the bar be?', 'Tabulā 24 putni. Cik iedaļu augsts būtu stabiņš skalā pa 4?', 'В таблице 24 птицы. Сколько делений в высоту был бы столбик на шкале по 4?'), [6, 4, 8],
        q('24 ÷ 4 = 6 gaps.', '24 ÷ 4 = 6 iedaļas.', '24 ÷ 4 = 6 делений.'), { review: id(9), steps: 2 }),
      read(points([55, 70, 35], MID10), 0, q('Max read this bar as 50. What did Anna really score?', 'Makss šo stabiņu nolasīja kā 50. Cik punktu Anna ieguva patiesībā?', 'Макс прочитал этот столбик как 50. Сколько очков Анна набрала на самом деле?'), [50, 60]),
      hidden('dove', birds([14, 9, 12]), 2),
      diff(week([45, 30, 55, 70], S5), 3, 1, q('Minka compared the wrong days of 200 visitors. How many more came Thursday than Tuesday?', 'Minka no 200 apmeklētājiem salīdzināja nepareizās dienas. Par cik ceturtdien vairāk nekā otrdien?', 'Из 200 гостей Минка сравнила не те дни. На сколько в четверг больше, чем во вторник?'), [35, 25], TWO),
      total(week([35, 50, 40, 65], S5), q('Anna left one day out of her sum. How many visitors came in all four days?', 'Anna savā summā izlaida vienu dienu. Cik apmeklētāju ieradās visās četrās dienās?', 'Анна в своей сумме пропустила один день. Сколько гостей пришло за все четыре дня?')),
      missing(naps([40, 55, 35], S5), 2, q('The cat slept 130 minutes in three days. How long on Wednesday?', 'Trīs dienās kaķis gulēja 130 minūtes. Cik ilgi trešdien?', 'За три дня кот проспал 130 минут. Сколько в среду?'), undefined, { review: id(9) }),
    ],
    daily: daily.mistakes,
  },
};
