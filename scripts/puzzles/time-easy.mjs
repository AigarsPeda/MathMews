import { W, t, say, sayAt, fill, read, finish, back, hours, words } from './time-makers.mjs';

/** Easy time: the hands, o'clock, half past, quarters, hours between and half an hour later. Spoken times are words. */
const id = n => `easy-time-lesson-${n}`;
const TWO = { steps: 2 };

const HINT = {
  oclock: W('When the long hand points straight up, it is o’clock. The short hand shows which hour.',
    'Ja garais rādītājs rāda taisni augšup, ir pilna stunda. Īsais rādītājs parāda, cik ir pulkstenis.',
    'Если длинная стрелка смотрит прямо вверх, это ровный час. Какой именно, показывает короткая стрелка.'),
  half: W('When the long hand points straight down, it is half past. Say the hour the short hand has already passed.',
    'Ja garais rādītājs rāda taisni lejup, ir pusstunda. Ciparos raksta stundu, kurai īsais rādītājs jau pagājis garām.',
    'Если длинная стрелка смотрит прямо вниз, прошло полчаса. Назови час, который короткая стрелка уже прошла.'),
  mixed: W('Look at the long hand first. Up means o’clock and down means half past. Then read the short hand.',
    'Vispirms skaties uz garo rādītāju. Augšā ir pilna stunda, lejā ir pusstunda. Tad nolasi īso.',
    'Сначала смотри на длинную стрелку. Вверх — это ровный час, вниз — это половина. Потом читай короткую.'),
  step: W('One hour later, the short hand moves to the next number. One hour earlier, it moves one number back.',
    'Pēc stundas īsais rādītājs ir pie nākamā skaitļa. Pirms stundas tas bija vienu skaitli atpakaļ.',
    'Через час короткая стрелка переходит к следующему числу. Час назад она была на одно число раньше.'),
  day: W('Walk through your own day, hour by hour. Which thing happens earliest?',
    'Iztēlojies savu dienu stundu pēc stundas. Kas notiek visagrāk?',
    'Пройди мысленно свой день час за часом. Что бывает раньше всего?'),
  quarter: W('A long hand pointing right means quarter past. Pointing left means quarter to the next hour.',
    'Garais rādītājs pa labi nozīmē ceturksni pāri stundai. Pa kreisi nozīmē, ka līdz nākamajai stundai trūkst ceturkšņa.',
    'Длинная стрелка вправо: прошла четверть часа. Влево: до следующего часа осталась четверть.'),
  between: W('Start at the first hour. Count one jump for each hour until you reach the second one.',
    'Sāc no pirmās stundas. Skaiti pa vienam lēcienam katrai stundai līdz otrajai.',
    'Начни с первого часа. Считай по прыжку на каждый час, пока не дойдёшь до второго.'),
  halfLater: W('Half an hour is half a turn of the long hand. Move it to the opposite side of the clock.',
    'Pusstunda ir puse no garā rādītāja apļa. Pārvieto to uz pulksteņa pretējo pusi.',
    'Полчаса — это половина круга длинной стрелки. Перенеси её на другую сторону часов.'),
  cat: W('Read the clock in the story first. Then move forward or back as the story says.',
    'Vispirms nolasi pulksteni stāstā. Tad ej uz priekšu vai atpakaļ, kā saka stāsts.',
    'Сначала прочитай часы в истории. Потом двигайся вперёд или назад, как сказано.'),
};

const NOWS = [W('What time is it?', 'Cik ir pulkstenis?', 'Сколько времени?'), W('What time does the clock show?', 'Ko rāda pulkstenis?', 'Что показывают часы?')];
let nowCount = 0;
/** A little event, then "What time is it?" or "What time does the clock show?" in turn. */
const now = (en, lv, ru) => { const NOW = NOWS[nowCount++ % NOWS.length]; return W(`${en} ${NOW.en}`, `${lv} ${NOW.lv}`, `${ru} ${NOW.ru}`); };
const SCENES = [
  now('The cat naps now.', 'Kaķis tagad snauž.', 'Кот сейчас дремлет.'),
  now('Anna opens the curtains.', 'Anna atver aizkarus.', 'Анна открывает шторы.'),
  now('The cat wants food.', 'Kaķis grib ēst.', 'Кот просит есть.'),
  now('Max puts on shoes.', 'Makss velk kurpes.', 'Макс обувается.'),
  now('Anna waters the flowers.', 'Anna laista puķes.', 'Анна поливает цветы.'),
  now('The cat hunts a toy mouse.', 'Kaķis medī rotaļu peli.', 'Кот ловит игрушечную мышку.'),
  now('Max builds a tower.', 'Makss būvē torni.', 'Макс строит башню.'),
  now('Anna feeds the cat.', 'Anna baro kaķi.', 'Анна кормит кота.'),
];
const scene = i => SCENES[i % SCENES.length];

/** Owner rule (2026-12-09): never write the time in words above a clock that shows it. The child reads the clock. */
const MOMENTS = [
  W('When does the cat nap? Look at the clock.', 'Cikos kaķis snauž? Paskaties pulkstenī.', 'Во сколько кот спит? Посмотри на часы.'),
  W('At what time does Anna eat lunch?', 'Cikos Anna pusdieno?', 'Во сколько Анна обедает?'),
  W('When does Max walk home?', 'Cikos Makss iet mājās?', 'Во сколько Макс идёт домой?'),
  W('The cat starts to play. What time does the clock show?', 'Kaķis sāk rotaļāties. Ko rāda pulkstenis?', 'Кот начинает играть. Что показывают часы?'),
];
/** "What time does Anna’s clock show?" */
const clockOf = (en, lv, ru) => W(`What time does ${en} show?`, `Ko rāda ${lv}?`, `Что показывают ${ru}?`);

const later = n => fill('It is {0}. What time is it 1 hour later?', 'Pulkstenis ir {0}. Cik būs pēc 1 stundas?', 'Сейчас {0}. Сколько будет через 1 час?', say(n));
const earlier = n => fill('It is {0}. What time was it 1 hour ago?', 'Tagad ir {0}. Cik bija pirms 1 stundas?', 'Сейчас {0}. Сколько было 1 час назад?', say(n));
const halfOn = n => fill('It is {0}. What time is half an hour later?', 'Pulkstenis ir {0}. Cik būs pēc pusstundas?', 'Сейчас {0}. Сколько будет через полчаса?', say(n));
const halfBack = n => fill('It is {0}. What time was half an hour ago?', 'Pulkstenis ir {0}. Cik bija pirms pusstundas?', 'Сейчас {0}. Сколько было полчаса назад?', say(n));
const one = (n, q, o) => finish(n, 60, q, [n, n + 120], o);
const before = (n, q, o) => back(n, 60, q, [n, n + 60], o);
const half = (n, q, o) => finish(n, 30, q, n >= t(12) ? [n - 30, n] : [n + 60, n], o);
/** A time on the twelve-hour dial, whatever hour is asked for. */
const dial = (h, m = 0) => t((h - 1) % 12 + 1, m);

const FROM = { en: 'from', lv: 'no', ru: 'с' };
const RU_FROM = ['часу', 'двух', 'трёх', 'четырёх', 'пяти', 'шести', 'семи', 'восьми', 'девяти', 'десяти', 'одиннадцати', 'двенадцати'];
const RU_TO = ['часа', 'двух', 'трёх', 'четырёх', 'пяти', 'шести', 'семи', 'восьми', 'девяти', 'десяти', 'одиннадцати', 'двенадцати'];
const LV_FROM = ['viena', 'diviem', 'trijiem', 'četriem', 'pieciem', 'sešiem', 'septiņiem', 'astoņiem', 'deviņiem', 'desmitiem', 'vienpadsmitiem', 'divpadsmitiem'];
/** "from two to five o'clock". */
const range = (a, b) => ({
  en: `${FROM.en} ${say(a).en.replace(' o’clock', '')} to ${say(b).en}`,
  lv: `${FROM.lv} ${LV_FROM[(a / 60 - 1) % 12]} līdz ${LV_FROM[(b / 60 - 1) % 12]}`,
  ru: `${FROM.ru} ${RU_FROM[(a / 60 - 1) % 12]} до ${RU_TO[(b / 60 - 1) % 12]}`,
});
const lasts = (a, b, en, lv, ru) => fill(`${en} {0}. How many hours?`, `${lv} {0}. Cik stundu tas ilgst?`, `${ru} {0}. Сколько это часов?`, range(a, b));
const between = (a, b, q, o) => { const n = (b - a) / 60; return hours(a, b, q, n === 1 ? [2, 3] : [n - 1, n + 1], o); };

/** Order-of-day stories need no clock: words only. */
const BREAKFAST = W('Breakfast', 'Brokastis', 'Завтрак'), LUNCH = W('Lunch', 'Pusdienas', 'Обед'), DINNER = W('Dinner', 'Vakariņas', 'Ужин');
const MORNING = W('In the morning', 'No rīta', 'Утром'), EVENING = W('In the evening', 'Vakarā', 'Вечером'), NIGHT = W('At night', 'Naktī', 'Ночью'), NOON = W('At noon', 'Pusdienlaikā', 'В полдень');
const ORDER = W('Breakfast comes in the morning, lunch around noon and dinner in the evening.',
  'Brokastis ir no rīta, pusdienas ap pusdienlaiku un vakariņas vakarā.',
  'Завтрак бывает утром, обед около полудня, а ужин вечером.');
const mealFirst = words(W('Which meal comes first in Anna’s day?', 'Kura ēdienreize Annas dienā ir pirmā?', 'Что Анна ест первым за день?'), [BREAKFAST, LUNCH, DINNER], ORDER);
const mealLast = words(W('Which meal comes last in Anna’s day?', 'Kura ēdienreize Annas dienā ir pēdējā?', 'Что Анна ест последним за день?'), [DINNER, BREAKFAST, LUNCH], ORDER);
const whenBreakfast = words(W('Anna eats breakfast before lunch. When is breakfast?', 'Anna ēd brokastis pirms pusdienām. Kad ir brokastis?', 'Анна завтракает до обеда. Когда бывает завтрак?'),
  [MORNING, EVENING, NIGHT], W('Breakfast starts the day, so it comes in the morning, before lunch.', 'Ar brokastīm sākas diena, tāpēc tās ir no rīta, pirms pusdienām.', 'С завтрака начинается день, поэтому он бывает утром, до обеда.'));
const moon = words(W('The moon is out and the cat yawns. When is it?', 'Spīd mēness, un kaķis žāvājas. Kad tas ir?', 'Светит луна, и кот зевает. Когда это?'),
  [NIGHT, NOON, MORNING], W('The moon shines in the dark part of the day. It is night.', 'Mēness spīd diennakts tumšajā daļā. Ir nakts.', 'Луна светит в тёмное время суток. Это ночь.'));
const dayStart = words(W('Max eats lunch, wakes up and goes to bed. What comes first?', 'Makss pusdieno, pamostas un iet gulēt. Kas ir pirmais?', 'Макс обедает, просыпается и ложится спать. Что сначала?'),
  [W('Waking up', 'Pamošanās', 'Пробуждение'), LUNCH, W('Going to bed', 'Došanās gulēt', 'Отход ко сну')],
  W('Max has to wake up before anything else, then lunch, then bed.', 'Vispirms Makss pamostas, tad pusdieno un tikai pēc tam iet gulēt.', 'Сначала Макс просыпается, потом обедает и только потом ложится спать.'), TWO);

export const EASY_TIME = {
  [id(1)]: {
    title: W('Read o’clock times', 'Nolasi pilnas stundas', 'Читай ровные часы'),
    description: W('Find the short hand and read what o’clock it is.', 'Atrodi īso rādītāju un nolasi, cik ir pulkstenis.', 'Найди короткую стрелку и назови, который час.'),
    challenge: { title: W('Eleven or one?', 'Vienpadsmit vai viens?', 'Одиннадцать или час?'), description: W('Tell apart two o’clock times that look alike.', 'Atšķir divus līdzīgus laikus.', 'Различи два похожих времени.') },
    hint: HINT.oclock,
    puzzles: [
      read(t(3), scene(0), [t(12), t(4)]),
      read(t(1), scene(1), [t(12), t(2)]),
      read(t(5), scene(2), [t(12), t(6)]),
      read(t(8), scene(3), [t(7), t(9)]),
      read(t(10), scene(4), [t(12), t(11)]),
      read(t(12), now('Max looks at the kitchen clock.', 'Makss paskatās uz virtuves pulksteni.', 'Макс смотрит на кухонные часы.'), [t(6), t(1)]),
      read(t(7), scene(5), [t(6), t(8)]),
      read(t(11), now('The cat sits by the door.', 'Kaķis sēž pie durvīm.', 'Кот сидит у двери.'), [t(1), t(12)], TWO),
      read(t(9), scene(6), [t(3), t(10)]),
      read(t(2), scene(7), [t(12), t(3)]),
    ],
    daily: i => read(dial(i + 1), scene(i), [dial(i + 2), dial(i + 3)]),
  },
  [id(2)]: {
    title: W('O’clock in my day', 'Stundas manā dienā', 'Часы в моём дне'),
    description: W('Read the clock to see when things happen in the day.', 'Nolasi pulksteni un uzzini, kad kas notiek dienā.', 'Смотри на часы и узнай, когда что бывает за день.'),
    challenge: { title: W('Late in the evening', 'Vēlu vakarā', 'Поздно вечером'), description: W('Read a late hour on the clock.', 'Nolasi vēlu stundu pulkstenī.', 'Прочитай на часах позднее время.') },
    hint: HINT.oclock,
    puzzles: [
      read(t(3), MOMENTS[0], [t(12), t(4)]),
      read(t(12), MOMENTS[1], [t(2), t(1)]),
      read(t(2), MOMENTS[2], [t(12), t(10)]),
      read(t(6), MOMENTS[3], [t(7), t(5)]),
      read(t(4), now('The cat chases its ribbon.', 'Kaķis ķer lenti.', 'Кот гоняется за лентой.'), [t(5), t(12)], { review: id(1) }),
      read(t(7), W('When does Max eat dinner?', 'Cikos Makss vakariņo?', 'Во сколько Макс ужинает?'), [t(6), t(8)]),
      read(t(9), W('Anna opens her book. What time does the clock show?', 'Anna atver grāmatu. Ko rāda pulkstenis?', 'Анна открывает книгу. Что показывают часы?'), [t(8), t(10)]),
      read(t(11), W('Late in the evening the cat sleeps deeply. What time is it?', 'Vēlu vakarā kaķis cieši guļ. Cik ir pulkstenis?', 'Поздно вечером кот крепко спит. Сколько времени?'), [t(1), t(12)], TWO),
      read(t(5), W('When does Anna paint? Read the clock.', 'Cikos Anna zīmē? Nolasi pulksteni.', 'Во сколько Анна рисует? Прочитай часы.'), [t(4), t(6)]),
      read(t(1), now('Max hangs up a picture.', 'Makss pakar bildi.', 'Макс вешает картину.'), [t(11), t(12)], { review: id(1) }),
    ],
    daily: i => read(dial(i + 1), MOMENTS[i % 4], [dial(i + 2), dial(i + 3)]),
  },
  [id(3)]: {
    title: W('Half past', 'Pusstundas', 'Половина часа'),
    description: W('Read times when the long hand points straight down.', 'Nolasi laiku, kad garais rādītājs rāda lejup.', 'Читай время, когда длинная стрелка смотрит вниз.'),
    challenge: { title: W('Almost noon', 'Gandrīz pusdienlaiks', 'Почти полдень'), description: W('The short hand is very close to the next number.', 'Īsais rādītājs ir pavisam tuvu nākamajam skaitlim.', 'Короткая стрелка совсем близко к следующему числу.') },
    hint: HINT.half,
    puzzles: [
      read(t(1, 30), now('The long hand points down.', 'Garais rādītājs rāda lejup.', 'Длинная стрелка смотрит вниз.'), [t(2, 30), t(1)]),
      read(t(3, 30), now('Anna eats a snack.', 'Anna uzkož.', 'Анна перекусывает.'), [t(4, 30), t(3)]),
      read(t(5, 30), now('Max feeds the cat.', 'Makss baro kaķi.', 'Макс кормит кота.'), [t(6, 30), t(5)]),
      read(t(8, 30), clockOf('the cat’s clock', 'kaķa pulkstenis', 'кошачьи часы'), [t(7, 30), t(9, 30)]),
      read(t(8), W('When does school start?', 'Cikos sākas skola?', 'Во сколько начинаются уроки?'), [t(9), t(7)], { review: id(2) }),
      read(t(10, 30), now('The cat looks outside.', 'Kaķis skatās ārā.', 'Кот смотрит в окно.'), [t(11, 30), t(10)]),
      read(t(2, 30), clockOf('Max’s clock', 'Maksa pulkstenis', 'часы Макса'), [t(3, 30), t(1, 30)]),
      read(t(11, 30), now('The short hand is near twelve.', 'Īsais rādītājs ir tuvu divpadsmit.', 'Короткая стрелка около двенадцати.'), [t(12, 30), t(11)], TWO),
      read(t(6, 30), clockOf('Anna’s clock', 'Annas pulkstenis', 'часы Анны'), [t(7, 30), t(5, 30)]),
      read(t(6), now('Anna sets the table.', 'Anna klāj galdu.', 'Анна накрывает на стол.'), [t(12), t(7)], { review: id(1) }),
    ],
    daily: i => read(dial(i + 1, 30), scene(i), [dial(i + 2, 30), dial(i + 1)]),
  },
  [id(4)]: {
    title: W('O’clock or half past?', 'Pilna vai pusstunda?', 'Ровно или половина?'),
    description: W('Look at the long hand to choose between whole and half hours.', 'Pēc garā rādītāja nosaki, vai stunda ir pilna.', 'По длинной стрелке реши: ровный час или половина.'),
    challenge: { title: W('Past twelve', 'Pēc divpadsmit', 'После двенадцати'), description: W('Read half past twelve on the clock.', 'Nolasi pusvienu pulkstenī.', 'Найди на часах половину первого.') },
    hint: HINT.mixed,
    puzzles: [
      read(t(4), now('The cat wakes up.', 'Kaķis pamostas.', 'Кот просыпается.'), [t(4, 30), t(12)]),
      read(t(4, 30), now('The cat stretches its paws.', 'Kaķis izstaipa ķepas.', 'Кот потягивается.'), [t(4), t(5, 30)]),
      read(t(9, 30), now('Anna draws a mouse.', 'Anna zīmē peli.', 'Анна рисует мышку.'), [t(9), t(10, 30)]),
      read(t(9), now('Max waters a plant.', 'Makss aplaista augu.', 'Макс поливает растение.'), [t(9, 30), t(12)]),
      read(t(7, 30), clockOf('the kitchen clock', 'virtuves pulkstenis', 'часы на кухне'), [t(8, 30), t(7)], { review: id(3) }),
      read(t(1, 30), now('Max opens his lunch box.', 'Makss atver pusdienu kārbu.', 'Макс открывает коробку с обедом.'), [t(2, 30), t(1)]),
      read(t(7), now('Anna calls the cat.', 'Anna sauc kaķi.', 'Анна зовёт кота.'), [t(7, 30), t(6)]),
      read(t(12, 30), clockOf('Grandma’s clock', 'vecmāmiņas pulkstenis', 'бабушкины часы'), [t(11, 30), t(12)], TWO),
      read(t(11), now('The cat guards its bowl.', 'Kaķis sargā bļodu.', 'Кот сторожит миску.'), [t(11, 30), t(12)]),
      read(t(10), W('When does Max ride his bike?', 'Cikos Makss brauc ar riteni?', 'Во сколько Макс катается на велосипеде?'), [t(11), t(9)], { review: id(2) }),
    ],
    daily: i => read(dial(i + 1, i % 2 ? 30 : 0), scene(i), [dial(i + 1, i % 2 ? 0 : 30), dial(i + 2, i % 2 ? 30 : 0)]),
  },
  [id(5)]: {
    title: W('One hour later, earlier', 'Stundu vēlāk, agrāk', 'Через час и раньше'),
    description: W('Move one hour forward or back from a whole hour.', 'Ej vienu stundu uz priekšu vai atpakaļ.', 'Шагай на один час вперёд или назад.'),
    challenge: { title: W('From half past', 'No pusstundas', 'От половины'), description: W('Add one hour to a half-past time.', 'Pieskaiti stundu pusstundas laikam.', 'Прибавь час к половине.') },
    hint: HINT.step,
    puzzles: [
      one(t(2), later(t(2))),
      one(t(4), W('At four o’clock the cat naps 1 hour. When does it wake?', 'Pulksten četros kaķis snauž 1 stundu. Cikos tas pamostas?', 'В четыре часа кот засыпает на 1 час. Во сколько он проснётся?')),
      one(t(7), fill('Anna starts baking {0}. What time is 1 hour later?', 'Anna sāk cept {0}. Cik būs pēc 1 stundas?', 'Анна начинает печь {0}. Сколько будет через 1 час?', sayAt(t(7)))),
      before(t(5), earlier(t(5))),
      read(t(2, 30), now('The cat sips some milk.', 'Kaķis lok pienu.', 'Кот лакает молоко.'), [t(3, 30), t(2)], { review: id(4) }),
      before(t(9), fill('Max arrived {0}. What time was 1 hour before?', 'Makss atbrauca {0}. Cik bija 1 stundu agrāk?', 'Макс приехал {0}. Сколько было на 1 час раньше?', sayAt(t(9)))),
      one(t(10), W('At ten o’clock the cat plays 1 hour. When does it stop?', 'Pulksten desmitos kaķis rotaļājas 1 stundu. Cikos tas beidz?', 'В десять часов кот играет 1 час. Во сколько он закончит?')),
      one(t(2, 30), later(t(2, 30)), TWO),
      before(t(8, 30), earlier(t(8, 30))),
      read(t(5, 30), clockOf('Max’s watch', 'Maksa rokas pulkstenis', 'наручные часы Макса'), [t(6, 30), t(4, 30)], { review: id(3) }),
    ],
    daily: i => i % 2 ? before(t(i % 10 + 2), earlier(t(i % 10 + 2))) : one(t(i % 10 + 1), later(t(i % 10 + 1))),
  },
  [id(6)]: {
    title: W('Morning, noon and night', 'Rīts, diena un nakts', 'Утро, день и ночь'),
    description: W('Put the cat’s and friends’ day in order.', 'Sakārto kaķa un draugu dienu pēc kārtas.', 'Расставь по порядку день кота и друзей.'),
    challenge: { title: W('First thing', 'Pati pirmā lieta', 'Самое первое'), description: W('Order three parts of Max’s day.', 'Sakārto trīs Maksa dienas notikumus.', 'Расставь три дела из дня Макса.') },
    hint: HINT.day,
    formats: ['', 'w', '', '', 'w', 'j', '', '', 'w', 'j'],
    puzzles: [
      mealFirst,
      read(t(8), now('Anna eats breakfast before school.', 'Anna ēd brokastis pirms skolas.', 'Анна завтракает перед школой.'), [t(9), t(7)]),
      mealLast,
      whenBreakfast,
      one(t(3), fill('It is {0}. What time is it 1 hour later?', 'Pulkstenis ir {0}. Cik būs pēc 1 stundas?', 'Сейчас {0}. Сколько будет через 1 час?', say(t(3))), { review: id(5) }),
      read(t(12), now('Anna sits down for lunch.', 'Anna apsēžas pusdienot.', 'Анна садится обедать.'), [t(6), t(1)]),
      moon,
      dayStart,
      read(t(7), W('In the evening Anna reads. When does she start?', 'Vakarā Anna lasa. Cikos viņa sāk?', 'Вечером Анна читает. Во сколько она начинает?'), [t(8), t(6)]),
      read(t(3, 30), now('Max plays after lunch.', 'Makss spēlējas pēc pusdienām.', 'Макс играет после обеда.'), [t(4, 30), t(3)], { review: id(4) }),
    ],
    daily: i => read(t(7 + i % 6), [
      now('The cat wakes in the morning.', 'Kaķis no rīta pamostas.', 'Утром кот просыпается.'),
      now('Anna walks to school.', 'Anna iet uz skolu.', 'Анна идёт в школу.'),
      now('Max eats an early snack.', 'Makss agri uzkož.', 'Макс рано перекусывает.'),
    ][i % 3], [t(7 + (i + 1) % 6), t(7 + (i + 2) % 6)]),
  },
  [id(7)]: {
    title: W('Quarter past and to', 'Ceturkšņa stundas', 'Четверти часа'),
    description: W('Read the long hand when it points right or left.', 'Nolasi laiku, kad garais rādītājs rāda sānis.', 'Читай время, когда длинная стрелка смотрит вбок.'),
    challenge: { title: W('Quarter to seven', 'Bez ceturkšņa septiņi', 'Без четверти семь'), description: W('The short hand is close to the next hour.', 'Īsais rādītājs ir tuvu nākamajai stundai.', 'Короткая стрелка близко к следующему часу.') },
    hint: HINT.quarter,
    puzzles: [
      read(t(3, 15), now('The cat drinks water.', 'Kaķis dzer ūdeni.', 'Кот пьёт воду.'), [t(3, 45), t(4, 15)]),
      read(t(6, 15), now('Anna stirs the soup.', 'Anna maisa zupu.', 'Анна мешает суп.'), [t(6, 45), t(7, 15)]),
      read(t(2, 15), clockOf('the school clock', 'skolas pulkstenis', 'школьные часы'), [t(1, 45), t(3, 15)]),
      read(t(2, 45), now('Max packs a bag.', 'Makss kārto somu.', 'Макс собирает сумку.'), [t(3, 45), t(2, 15)]),
      read(t(5, 30), now('The cat climbs a box.', 'Kaķis rāpjas kastē.', 'Кот лезет в коробку.'), [t(6, 30), t(5)], { review: id(3) }),
      read(t(8, 45), now('Anna ties a ribbon.', 'Anna sien lenti.', 'Анна завязывает ленту.'), [t(9, 45), t(8, 15)]),
      read(t(4, 45), clockOf('the cat’s clock', 'kaķa pulkstenis', 'кошачьи часы'), [t(5, 45), t(4, 15)]),
      read(t(6, 45), clockOf('Max’s clock', 'Maksa pulkstenis', 'часы Макса'), [t(7, 45), t(7, 15)], TWO),
      read(t(9, 15), now('Max waters a flower.', 'Makss aplaista puķi.', 'Макс поливает цветок.'), [t(9, 45), t(10, 15)]),
      one(t(6), later(t(6)), { review: id(5) }),
    ],
    daily: i => read(dial(i + 1, i % 2 ? 45 : 15), scene(i), [dial(i + 1, i % 2 ? 15 : 45), dial(i + 2, i % 2 ? 45 : 15)]),
  },
  [id(8)]: {
    title: W('Count the hours between', 'Cik stundu paiet?', 'Сколько часов прошло?'),
    description: W('Count the hours from one o’clock time to another.', 'Saskaiti stundas no viena laika līdz otram.', 'Посчитай часы от одного времени до другого.'),
    challenge: { title: W('A long morning', 'Garš rīts', 'Длинное утро'), description: W('Count five hour jumps.', 'Saskaiti piecus stundu lēcienus.', 'Посчитай пять прыжков по часу.') },
    hint: HINT.between,
    // Slot 9 keeps its three answers: a native clock test taps one of them.
    formats: ['', '', 'w', '', 'w', 'j', 'w', '', '', 'j'],
    puzzles: [
      between(t(2), t(3), lasts(t(2), t(3), 'The cat naps', 'Kaķis snauž', 'Кот спит')),
      between(t(8), t(10), lasts(t(8), t(10), 'Anna reads', 'Anna lasa', 'Анна читает')),
      between(t(1), t(4), lasts(t(1), t(4), 'Max builds a tower', 'Makss būvē torni', 'Макс строит башню')),
      between(t(5), t(8), lasts(t(5), t(8), 'The cat plays', 'Kaķis spēlējas', 'Кот играет')),
      read(t(4, 15), now('Anna combs the cat.', 'Anna ķemmē kaķi.', 'Анна расчёсывает кота.'), [t(4, 45), t(5, 15)], { review: id(7) }),
      between(t(2), t(5), lasts(t(2), t(5), 'Anna bakes a cake', 'Anna cep kūku', 'Анна печёт пирог')),
      between(t(6), t(10), lasts(t(6), t(10), 'The cat sleeps', 'Kaķis guļ', 'Кот спит')),
      between(t(7), t(12), lasts(t(7), t(12), 'Max is away', 'Maksa nav mājās', 'Макса нет дома'), TWO),
      between(t(7), t(9), lasts(t(7), t(9), 'Anna paints', 'Anna zīmē', 'Анна рисует')),
      one(t(8), later(t(8)), { review: id(5) }),
    ],
    daily: i => { const a = t(1 + i % 6), b = a + 60 * (1 + (i + Math.floor(i / 6)) % 4);
      return between(a, b, lasts(a, b, i % 2 ? 'Anna reads' : 'The cat naps', i % 2 ? 'Anna lasa' : 'Kaķis snauž', i % 2 ? 'Анна читает' : 'Кот спит')); },
  },
  [id(9)]: {
    title: W('Half an hour later', 'Pēc pusstundas', 'Через полчаса'),
    description: W('Turn the long hand half way round to find the new time.', 'Pagriez garo rādītāju par pusapli un atrodi laiku.', 'Поверни длинную стрелку на полкруга и найди время.'),
    challenge: { title: W('Back half an hour', 'Pusstundu atpakaļ', 'На полчаса назад'), description: W('Turn the clock back instead of forward.', 'Pagriez pulksteni atpakaļ.', 'Переведи часы назад.') },
    hint: HINT.halfLater,
    puzzles: [
      half(t(3), halfOn(t(3))),
      half(t(12), fill('Anna starts lunch {0}. When is half an hour later?', 'Anna sāk pusdienas {0}. Cik būs pēc pusstundas?', 'Анна начинает обед {0}. Сколько будет через полчаса?', sayAt(t(12)))),
      half(t(5), halfOn(t(5))),
      half(t(7, 30), halfOn(t(7, 30))),
      between(t(3), t(6), lasts(t(3), t(6), 'Max draws', 'Makss zīmē', 'Макс рисует'), { review: id(8) }),
      half(t(1, 30), halfOn(t(1, 30))),
      half(t(9, 30), halfOn(t(9, 30))),
      back(t(4), 30, halfBack(t(4)), [t(4, 30), t(3)], TWO),
      half(t(11), fill('Max starts drawing {0}. When is half an hour later?', 'Makss sāk zīmēt {0}. Cik būs pēc pusstundas?', 'Макс начинает рисовать {0}. Сколько будет через полчаса?', sayAt(t(11)))),
      read(t(7, 45), now('The cat waits for supper.', 'Kaķis gaida vakariņas.', 'Кот ждёт ужин.'), [t(8, 45), t(7, 15)], { review: id(7) }),
    ],
    daily: i => i % 3 === 2 ? back(t(i % 10 + 2), 30, halfBack(t(i % 10 + 2)), [t(i % 10 + 2, 30), t(i % 10 + 1)])
      : half(t(i % 10 + 1, i % 2 ? 30 : 0), halfOn(t(i % 10 + 1, i % 2 ? 30 : 0))),
  },
  [id(10)]: {
    title: W('A day with the cat', 'Diena kopā ar kaķi', 'День вместе с котом'),
    description: W('Follow the cat’s day and use every clock skill.', 'Izseko kaķa dienai un liec lietā visu iemācīto.', 'Проведи с котом день и примени всё, что умеешь.'),
    challenge: { title: W('Supper time', 'Vakariņu laiks', 'Время ужина'), description: W('Find the time half an hour after half past.', 'Atrodi laiku pusstundu pēc pusstundas.', 'Найди время через полчаса после половины.') },
    hint: HINT.cat,
    puzzles: [
      read(t(7), now('The cat wakes Anna.', 'Kaķis pamodina Annu.', 'Кот будит Анну.'), [t(12), t(8)]),
      read(t(7, 30), now('The cat eats breakfast.', 'Kaķis ēd brokastis.', 'Кот завтракает.'), [t(8, 30), t(7)]),
      read(t(9, 15), now('The cat finds a toy mouse.', 'Kaķis atrod rotaļu peli.', 'Кот находит игрушечную мышку.'), [t(9, 45), t(10, 15)]),
      one(t(10), W('At ten o’clock the cat dozes 1 hour. When does it wake?', 'Pulksten desmitos kaķis snauž 1 stundu. Cikos tas pamostas?', 'В десять часов кот дремлет 1 час. Во сколько он проснётся?')),
      half(t(3, 30), halfOn(t(3, 30)), { review: id(9) }),
      between(t(2), t(4), lasts(t(2), t(4), 'The cat sunbathes', 'Kaķis sildās saulē', 'Кот греется на солнце')),
      half(t(4, 30), fill('Play starts {0}. When is half an hour later?', 'Rotaļas sākas {0}. Cik būs pēc pusstundas?', 'Игры начинаются {0}. Сколько будет через полчаса?', sayAt(t(4, 30)))),
      half(t(6, 30), fill('Supper starts {0}. When is half an hour later?', 'Vakariņas sākas {0}. Cik būs pēc pusstundas?', 'Ужин начинается {0}. Сколько будет через полчаса?', sayAt(t(6, 30))), TWO),
      between(t(8), t(11), lasts(t(8), t(11), 'The cat dreams', 'Kaķis sapņo', 'Кот видит сны')),
      before(t(9), fill('The cat sleeps {0}. What time was 1 hour before?', 'Kaķis aizmieg {0}. Cik bija 1 stundu agrāk?', 'Кот засыпает {0}. Сколько было на 1 час раньше?', sayAt(t(9))), { review: id(5) }),
    ],
    daily: i => [read(dial(i + 1, 30), now('The cat looks for Anna.', 'Kaķis meklē Annu.', 'Кот ищет Анну.'), [dial(i + 2, 30), dial(i + 1)]),
      one(t(i % 10 + 1), later(t(i % 10 + 1))), half(t(i % 10 + 1), halfOn(t(i % 10 + 1)))][i % 3],
  },
};
