import { W, folds, move, mirror, turn, half, onMap, pick, more } from './spatial-makers.mjs';

/**
 * Medium spatial path (ages 8–9): fold lines of one and two shapes, a vertical and then a horizontal mirror,
 * moves in two directions, quarter and half turns, points on a grid, choosing between the three kinds of move,
 * and a review day where Minka slips.
 */
const id = n => `medium-spatial-lesson-${n}`;
const q = (en, lv, ru) => W(en, lv, ru);

const HINT = {
  fold: q('Fold it in your head. A line counts only if one half lands exactly on the other. Try it on a heart: only the straight down fold works.',
    'Pārloki domās. Līnija der tikai tad, ja viena puse precīzi uzgulst otrai. Sirdij der tikai locījums no augšas uz leju.',
    'Мысленно сложи фигуру. Линия подходит, только если одна половина точно ложится на другую. У сердечка так складывается лишь сверху вниз.'),
  two: q('Take one shape at a time. Find its fold lines and remember the number. Then do the next shape and add.',
    'Aplūko figūras pa vienai. Atrodi vienas locījuma līnijas un atceries skaitu. Tad nākamo, un saskaiti kopā.',
    'Разбирай фигуры по одной. Найди линии сгиба первой и запомни число. Потом следующую и сложи.'),
  vertical: q('A vertical mirror swaps left and right. The row stays. A square touching the left edge lands touching the right edge.',
    'Vertikāls spogulis samaina kreiso un labo pusi. Rinda paliek. Lauciņš pie kreisās malas nonāk pie labās.',
    'Вертикальное зеркало меняет местами левую и правую стороны. Строка остаётся. Клетка у левого края окажется у правого.'),
  horizontal: q('A horizontal mirror swaps top and bottom. The column stays. A square in the top row lands in the bottom row.',
    'Horizontāls spogulis samaina augšu un apakšu. Kolonna paliek. Lauciņš augšējā rindā nonāk apakšējā.',
    'Горизонтальное зеркало меняет верх и низ. Столбец остаётся. Клетка из верхней строки окажется в нижней.'),
  move: q('Do the sideways part first, then the up or down part. Your finger never jumps back to the start.',
    'Vispirms izdari gājienu uz sāniem, tad augšup vai lejup. Pirksts neatgriežas sākumā.',
    'Сначала пройди в сторону, потом вверх или вниз. Палец не возвращается в начало.'),
  quarter: q('A quarter-turn clockwise moves things like a clock hand: the top goes to the right side, the right side goes to the bottom.',
    'Ceturtdaļpagrieziens pulksteņrādītāja virzienā kustas kā rādītājs: augša aiziet pa labi, labā puse uz leju.',
    'Четверть оборота по часовой стрелке идёт как стрелка часов: верх уходит вправо, правая сторона — вниз.'),
  half: q('A half turn sends a square to the opposite side of the centre. Draw an imaginary line through the middle and go just as far past it.',
    'Pusapgrieziens aizsūta lauciņu uz centra pretējo pusi. Novelc domās taisni caur vidu un ej tikpat tālu tālāk.',
    'Пол-оборота переносит клетку на другую сторону от центра. Проведи мысленно прямую через середину и пройди столько же дальше.'),
  map: q('The first number says how far to go across. The second says how far to go up. Across always comes first.',
    'Pirmais skaitlis saka, cik tālu iet horizontāli. Otrais, cik tālu uz augšu. Horizontāli vienmēr pirmais.',
    'Первое число говорит, сколько идти вправо. Второе — сколько вверх. Вправо всегда считают первым.'),
  which: q('Read which move is asked. A slide keeps the mark facing the same way. A mirror crosses a line. A turn goes round the centre.',
    'Izlasi, kāds gājiens prasīts. Bīdīšana saglabā virzienu. Spogulis pārceļ pāri līnijai. Pagrieziens iet ap centru.',
    'Прочитай, какое движение нужно. Сдвиг не меняет направления. Зеркало переносит за линию. Поворот идёт вокруг центра.'),
  check: q('Check the kind of move and its direction before you touch the board. Then do it one small step at a time.',
    'Pirms pieskaries laukumam, pārbaudi gājiena veidu un virzienu. Tad dari to pa vienam solim.',
    'До касания поля проверь, какое это движение и в какую сторону. Потом выполняй по шагу.'),
};

// ---------- fold lines ----------
const LINES = q('How many lines of symmetry does it have?', 'Cik simetrijas asu tai ir?', 'Сколько у неё осей симметрии?');
const ALL_LINES = q('How many fold lines do these shapes have altogether?', 'Cik locījuma līniju šīm figūrām ir kopā?', 'Сколько всего линий сгиба у этих фигур?');

// ---------- mirrors ----------
const refl = {
  plain: line => q(`In Anna’s drawing, reflect the arrow in the ${line.en}. Where does it land?`, `Annas zīmējumā atspoguļo bultu pret ${line.lv}. Kur tā nonāk?`, `На рисунке Анны отрази стрелку относительно ${line.ru}. Куда она попадёт?`),
  anna: line => q(`Anna folds the paper along the ${line.en}. Where does the arrow land?`, `Anna pārloka papīru pa ${line.lv}. Kur nonāk bulta?`, `Анна сгибает лист вдоль ${line.ru}. Куда попадёт стрелка?`),
  cat: line => q(`The cat looks across the ${line.en}. Where is the arrow’s twin?`, `Kaķis skatās pāri līnijai. Atspoguļo bultu pret ${line.lv}. Kur tā nonāk?`, `Кот смотрит через линию. Отрази стрелку относительно ${line.ru}. Где она окажется?`),
  max: line => q(`Max prints a copy across the ${line.en}. Where does it appear?`, `Makss izdrukā kopiju. Atspoguļo bultu pret ${line.lv}. Kur tā parādās?`, `Макс печатает копию. Отрази стрелку относительно ${line.ru}. Где она появится?`),
  tile: line => q(`A tile is mirrored in the ${line.en}. Which square is it on now?`, `Flīzi atspoguļo pret ${line.lv}. Atrodi jauno vietu.`, `Плитку отражают относительно ${line.ru}. Найди новое место.`),
  claim: line => q(`Reflect the arrow in the ${line.en}. Is A its new square?`, `Atspoguļo bultu pret ${line.lv}. Vai A ir tās jaunā vieta?`, `Отрази стрелку относительно ${line.ru}. Стрелка попадёт в A?`),
};
const flip = (axis, words, at, o = {}) => mirror(o.size ?? 5, at, axis, refl[words], { jq: refl.claim, ...o });

// ---------- moves ----------
const slide = {
  plain: p => q(`Move the arrow ${p.en}. Where does it stop?`, `Pārvieto bultu ${p.lv}. Kur tā apstājas?`, `Передвинь стрелку ${p.ru}. Где она остановится?`),
  cat: p => q(`The cat creeps ${p.en}. Where does it stop?`, `Kaķis pielavās ${p.lv}. Kur tas apstājas?`, `Кот крадётся ${p.ru}. Где он остановится?`),
  mouse: p => q(`The arrow is a toy mouse. It runs ${p.en}. Where is it now?`, `Bultiņa ir rotaļu pele. Tā aizskrien ${p.lv}. Kur tā ir tagad?`, `Стрелка показывает игрушечную мышку. Она бежит ${p.ru}. Где она теперь?`),
  anna: p => q(`Anna pushes her piece ${p.en}. Where does it end?`, `Anna pabīda kauliņu ${p.lv}. Kur tas nonāk?`, `Анна двигает фишку ${p.ru}. Где она окажется?`),
  max: p => q(`Max slides a box ${p.en}. Which square is it on now?`, `Makss pabīda kasti ${p.lv}. Atrodi tās jauno vietu.`, `Макс сдвигает коробку ${p.ru}. Найди её новое место.`),
  claim: p => q(`Move the arrow ${p.en}. Is A where it ends?`, `Pārvieto bultu ${p.lv}. Vai A ir gala vieta?`, `Передвинь стрелку ${p.ru}. Путь заканчивается в A?`),
};
const go = (words, size, at, dx, dy, o = {}) => move(size, at, dx, dy, slide[words], { jq: slide.claim, ...o });

// ---------- turns ----------
const spun = {
  plain: p => q(`Anna turns the arrow ${p.en} about the centre. Where does it land?`, `Anna pagriež bultu ap centru ${p.lv}. Kur tā nonāk?`, `Анна поворачивает стрелку вокруг центра ${p.ru}. Куда она попадёт?`),
  game: p => q(`Max turns his game board ${p.en}. Where is the arrow?`, `Makss pagriež spēles laukumu ${p.lv}. Kur ir bulta?`, `Макс поворачивает игровое поле ${p.ru}. Где стрелка?`),
  tray: p => q(`Anna turns the arrow ${p.en}. Where does it stop?`, `Anna pagriež bultu ${p.lv}. Kur tā apstājas?`, `Анна поворачивает стрелку ${p.ru}. Где она остановится?`),
  cat: p => q(`The cat paws the wheel ${p.en}. Where does the arrow go?`, `Kaķis ar ķepu pagriež riteni ${p.lv}. Kur nonāk bulta?`, `Кот лапой крутит колесо ${p.ru}. Куда попадёт стрелка?`),
  claim: p => q(`Turn the arrow ${p.en}. Is A where it lands?`, `Pagriez bultu ${p.lv}. Vai A ir jaunā vieta?`, `Поверни стрелку ${p.ru}. Стрелка попадёт в A?`),
};
const spin = (words, size, at, turns, o = {}) => turn(size, at, turns, true, spun[words], { jq: spun.claim, ...o });
const halved = {
  plain: w => q(`Anna gives the arrow a half turn ${w.en}. Where does it land?`, `Anna pagriež bultu par pusapgriezienu ${w.lv}. Kur tā nonāk?`, `Анна поворачивает стрелку на пол-оборота ${w.ru}. Куда она попадёт?`),
  game: w => q(`Max turns the board half way round, ${w.en}. Where is the arrow?`, `Makss pagriež laukumu par pusapgriezienu ${w.lv}. Kur ir bulta?`, `Макс поворачивает поле на пол-оборота ${w.ru}. Где стрелка?`),
  tray: w => q(`Anna turns the arrow half a turn ${w.en}. Where does it stop?`, `Anna pagriež bultu par pusapgriezienu ${w.lv}. Kur tā apstājas?`, `Анна поворачивает стрелку на пол-оборота ${w.ru}. Где она остановится?`),
  cat: w => q(`The cat rolls the wheel half a turn ${w.en}. Where is the arrow now?`, `Kaķis paripina riteni pusapgriezienu ${w.lv}. Kur tagad ir bulta?`, `Кот прокручивает колесо на пол-оборота ${w.ru}. Где теперь стрелка?`),
  claim: w => q(`Make a half turn ${w.en}. Is A where the arrow lands?`, `Veic pusapgriezienu ${w.lv}. Vai A ir bultas jaunā vieta?`, `Сделай пол-оборота ${w.ru}. Стрелка попадёт в A?`),
};
const flipHalf = (words, size, at, cw, o = {}) => half(size, at, cw, halved[words], { jq: halved.claim, ...o });

more(refl, 'plain',
  line => q(`Max flips the arrow over the ${line.en} in his notebook. Where does its mirror image appear?`, `Makss savā burtnīcā atspoguļo bultu pret ${line.lv}. Kur parādās tās atspulgs?`, `Макс в своей тетради отражает стрелку относительно ${line.ru}. Где появится её отражение?`),
  line => q(`Anna imagines a mirror at the ${line.en}. Where is the arrow’s reflection?`, `Anna iedomājas spoguli. Atspoguļo bultu pret ${line.lv}. Kur ir tās atspulgs?`, `Анна мысленно ставит зеркало. Отрази стрелку относительно ${line.ru}. Где её отражение?`));
more(refl, 'anna',
  line => q(`Anna draws the arrow’s mirror image across the ${line.en}. Where does she draw it?`, `Anna zīmē bultas atspulgu pret ${line.lv}. Kur viņa to uzzīmē?`, `Анна рисует отражение стрелки относительно ${line.ru}. Где она его нарисует?`));
more(refl, 'max',
  line => q(`Max’s printer flips the arrow over the ${line.en}. Where does the copy appear?`, `Maksa printeris atspoguļo bultu pret ${line.lv}. Kur parādās kopija?`, `Принтер Макса отражает стрелку относительно ${line.ru}. Где появится копия?`));
more(refl, 'cat',
  line => q(`The cat sees the arrow’s reflection in the ${line.en}. Which square is it in?`, `Kaķis redz bultas atspulgu pret ${line.lv}. Kurā lauciņā tas ir?`, `Кот видит отражение стрелки относительно ${line.ru}. В какой оно клетке?`));
more(refl, 'tile',
  line => q(`Max flips a floor tile over the ${line.en}. Which square does it reach?`, `Makss apgriež grīdas flīzi pret ${line.lv}. Kuru lauciņu tā sasniedz?`, `Макс переворачивает напольную плитку относительно ${line.ru}. В какую клетку она попадёт?`));
more(slide, 'plain',
  p => q(`Max slides the arrow ${p.en} on his game board. Which square does it reach?`, `Makss savā spēles laukumā pabīda bultu ${p.lv}. Kuru lauciņu tā sasniedz?`, `Макс на своём игровом поле сдвигает стрелку ${p.ru}. В какую клетку она попадёт?`));
more(slide, 'cat',
  p => q(`The cat sneaks ${p.en}. Which square is it on now?`, `Kaķis pielavās ${p.lv}. Kurā lauciņā tas ir tagad?`, `Кот подкрадывается ${p.ru}. В какой клетке он теперь?`));
more(slide, 'mouse',
  p => q(`A toy mouse scurries ${p.en}. Which square does it stop on?`, `Rotaļu pele aizskrien ${p.lv}. Kurā lauciņā tā apstājas?`, `Игрушечная мышка пробегает ${p.ru}. В какой клетке она остановится?`));
more(slide, 'anna',
  p => q(`Anna moves her game piece ${p.en}. Which square does it land on?`, `Anna pārbīda spēles kauliņu ${p.lv}. Kurā lauciņā tas nonāk?`, `Анна двигает игровую фишку ${p.ru}. В какую клетку она попадёт?`));
more(spun, 'plain',
  p => q(`Max rotates the arrow ${p.en} around the centre. Which square does it reach?`, `Makss pagriež bultu ap centru ${p.lv}. Kuru lauciņu tā sasniedz?`, `Макс поворачивает стрелку вокруг центра ${p.ru}. В какую клетку она попадёт?`));
more(spun, 'game',
  p => q(`Max spins his game board ${p.en}. Which square is the arrow on?`, `Makss pagriež spēles laukumu ${p.lv}. Kurā lauciņā ir bulta?`, `Макс крутит игровое поле ${p.ru}. В какой клетке стрелка?`));
more(spun, 'tray',
  p => q(`Anna turns the tray ${p.en}. Where does the arrow end up?`, `Anna pagriež paplāti ${p.lv}. Kur bulta nonāk?`, `Анна поворачивает поднос ${p.ru}. Где окажется стрелка?`));
more(spun, 'cat',
  p => q(`The cat bats the wheel ${p.en}. Where does the arrow end up?`, `Kaķis ar ķepu pagriež riteni ${p.lv}. Kur bulta nonāk?`, `Кот лапой поворачивает колесо ${p.ru}. Где окажется стрелка?`));
more(halved, 'plain',
  w => q(`Max spins the arrow half way round, ${w.en}. Where does it land?`, `Makss pagriež bultu par pusapgriezienu ${w.lv}. Kurā lauciņā tā nonāk?`, `Макс поворачивает стрелку на пол-оборота ${w.ru}. В какую клетку она попадёт?`));
more(halved, 'game',
  w => q(`Max spins the board half a turn ${w.en}. Where does the arrow go?`, `Makss pagriež laukumu par pusapgriezienu ${w.lv}. Kur nonāk bulta?`, `Макс поворачивает поле на пол-оборота ${w.ru}. Куда попадёт стрелка?`));
more(halved, 'tray',
  w => q(`Max turns the arrow half a turn ${w.en}. Where does it point now?`, `Makss pagriež bultu par pusapgriezienu ${w.lv}. Kur tā tagad rāda?`, `Макс поворачивает стрелку на пол-оборота ${w.ru}. Куда она теперь указывает?`));
more(halved, 'cat',
  w => q(`The cat nudges the wheel half a turn ${w.en}. Where is the arrow now?`, `Kaķis pagrūž riteni par pusapgriezienu ${w.lv}. Kur tagad ir bulta?`, `Кот подталкивает колесо на пол-оборота ${w.ru}. Где теперь стрелка?`));

more(refl, 'claim',
  line => q(`Mirror the arrow across the ${line.en}. Does it appear on A?`, `Atspoguļo bultu pret ${line.lv}. Vai tā parādās A lauciņā?`, `Отрази стрелку относительно ${line.ru}. Стрелка окажется в A?`));
more(refl, 'max',
  line => q(`Max stamps the arrow and mirrors it across the ${line.en}. Where is the print?`, `Makss nospiež bultas zīmogu un atspoguļo to pret ${line.lv}. Kur ir nospiedums?`, `Макс ставит штамп со стрелкой и отражает его относительно ${line.ru}. Где отпечаток?`));
more(refl, 'cat',
  line => q(`The cat mirrors the arrow in the ${line.en}. Where is its twin?`, `Kaķis atspoguļo bultu pret ${line.lv}. Kur ir tās dvīnis?`, `Кот отражает стрелку относительно ${line.ru}. Где её двойник?`));
more(slide, 'claim',
  p => q(`Slide the arrow ${p.en}. Does it end on A?`, `Pabīdi bultu ${p.lv}. Vai tā beidzas A lauciņā?`, `Сдвинь стрелку ${p.ru}. Стрелка окажется в A?`));
more(slide, 'mouse',
  p => q(`A toy mouse runs ${p.en}. Which square does it reach?`, `Rotaļu pele skrien ${p.lv}. Kuru lauciņu tā sasniedz?`, `Игрушечная мышка бежит ${p.ru}. В какую клетку она попадёт?`));
more(spun, 'game',
  p => q(`Max twists his game board ${p.en}. Where is the arrow now?`, `Makss pagriež savu spēles laukumu ${p.lv}. Kur tagad ir bulta?`, `Макс крутит своё игровое поле ${p.ru}. Где теперь стрелка?`));
more(spun, 'claim',
  p => q(`Rotate the arrow ${p.en}. Does it land on A?`, `Pagriez bultu ${p.lv}. Vai tā nonāk A lauciņā?`, `Поверни стрелку ${p.ru}. Стрелка окажется в A?`));
more(halved, 'claim',
  w => q(`Give the arrow a half turn ${w.en}. Does it land on A?`, `Pagriez bultu par pusapgriezienu ${w.lv}. Vai tā nonāk A lauciņā?`, `Поверни стрелку на пол-оборота ${w.ru}. Стрелка окажется в A?`));

// ---------- points ----------
const POINT_A = q('What are the coordinates of point A?', 'Kādas ir punkta A koordinātas?', 'Какие координаты у точки A?');
const walked = {};
const walk = (who, a, b) => (walked[who[0]] = (walked[who[0]] ?? -1) + 1) % 2
  ? q(`${who[0]} starts at A and goes ${a} right, then ${b} up. Where does the walk end?`,
    `${who[1]} sāk no A un iet ${a} pa labi, tad ${b} uz augšu. Kur beidzas ceļš?`,
    `${who[2]} начинает с A и идёт ${a} вправо, потом ${b} вверх. Где закончится путь?`)
  : q(`${who[0]} goes ${a} right and ${b} up from A. Where does the walk end?`,
    `${who[1]} no A iet ${a} pa labi un ${b} uz augšu. Kur beidzas ceļš?`,
    `${who[2]} идёт из A: ${a} вправо и ${b} вверх. Где закончится путь?`);
const WHO = { cat: ['The cat', 'Kaķis', 'Кот'], anna: ['Anna', 'Anna', 'Анна'], max: ['Max', 'Makss', 'Макс'], mouse: ['A toy mouse', 'Rotaļu pele', 'Игрушечная мышка'] };

// ---------- daily reviews ----------
const AT5 = [[1, 1], [2, 4], [4, 2], [5, 5], [1, 4], [4, 5], [2, 1], [5, 2], [1, 2], [4, 4], [2, 5], [5, 1]];
const MOVES = [[2, 1], [-1, 2], [1, -2], [-2, -1], [3, 1], [-3, 2], [2, -3], [-2, -2], [1, 3], [-1, -3], [3, -2], [-3, -1]];
const fitted = (i, size = 5) => {
  const [dx, dy] = pick(MOVES, i);
  const col = dx > 0 ? 1 + i % (size - dx) : size - i % (size + dx), row = dy > 0 ? 1 + (i * 2) % (size - dy) : size - (i * 2) % (size + dy);
  return [[row, col], dx, dy];
};
const WORDS = ['anna', 'cat', 'max', 'tile'];
const daily = {
  fold: i => folds([pick(['sq', 'rect', 'tri', 'pent', 'hex', 'oct', 'hept', 'nona', 'deca'], i)], i < 9 ? LINES : q('Fold it in your head. How many ways match?', 'Pārloki domās. Cik veidos puses sakrīt?', 'Сложи мысленно. Сколькими способами совпадают половины?')),
  two: i => folds(pick([['tri', 'sq'], ['sq', 'sq'], ['tri', 'tri'], ['sq', 'pent'], ['tri', 'pent'], ['sq', 'hex'], ['tri', 'hex'], ['pent', 'pent'], ['tri', 'tri', 'sq'], ['hex', 'tri', 'sq'], ['pent', 'hex'], ['sq', 'oct']], i), ALL_LINES),
  vertical: i => flip('vertical', pick(WORDS, i), pick(AT5, i)),
  horizontal: i => flip('horizontal', pick(WORDS, i), pick(AT5, i)),
  move: i => { const [at, dx, dy] = fitted(i); return go(pick(['plain', 'cat', 'mouse', 'anna'], i), 5, at, dx, dy); },
  quarter: i => spin(pick(['plain', 'game', 'tray', 'cat'], i), 5, pick(AT5, i), 1),
  half: i => flipHalf(pick(['plain', 'game', 'tray', 'cat'], i), 5, pick(AT5, i), i % 2 === 0),
  which: i => i % 3 === 0 ? flip(i % 2 ? 'horizontal' : 'vertical', pick(WORDS, i), pick(AT5, i)) : i % 3 === 1 ? spin('game', 5, pick(AT5, i), 1) : daily.move(i),
  mixed: i => i % 2 ? daily.which(i) : daily.half(i),
};

export const MEDIUM_SPATIAL = {
  [id(1)]: {
    title: q('Fold lines', 'Locījuma līnijas', 'Линии сгиба'),
    description: q('Find the folds that make two halves match.', 'Atrodi locījumus, kuros abas puses sakrīt.', 'Найди сгибы, при которых половины совпадают.'),
    challenge: { title: q('Eight-sided puzzle', 'Astoņstūra mīkla', 'Загадка восьмиугольника'), description: q('Find every fold line of a bigger shape.', 'Atrodi visas lielākas figūras locījuma līnijas.', 'Найди все линии сгиба большой фигуры.') },
    hint: HINT.fold,
    puzzles: [
      folds(['sq'], q('Anna folds a paper square. How many fold lines make the halves match?', 'Anna loka papīra kvadrātu. Pa cik līnijām to var pārlocīt tā, lai abas puses sakristu?', 'Анна складывает бумажный квадрат. При скольких линиях сгиба половины совпадают?')),
      folds(['rect'], q('Now Anna folds a rectangle. How many fold lines work?', 'Tagad Anna loka taisnstūri. Cik locījuma līniju der?', 'Теперь Анна складывает прямоугольник. Сколько линий сгиба подходит?')),
      folds(['tri'], q('Max cut out a triangle with equal sides. How many lines of symmetry does it have?', 'Makss izgrieza trijstūri ar vienādām malām. Cik tam simetrijas asu?', 'Макс вырезал треугольник с равными сторонами. Сколько у него осей симметрии?')),
      folds(['sq'], q('Max has a square sticker. Count its lines of symmetry.', 'Maksam ir kvadrāta uzlīme. Saskaiti tās simetrijas asis.', 'У Макса квадратная наклейка. Посчитай её оси симметрии.')),
      folds(['pent'], q('Anna draws a pentagon with equal sides. How many fold lines does it have?', 'Anna uzzīmē piecstūri ar vienādām malām. Cik tam ir locījuma līniju?', 'Анна рисует пятиугольник с равными сторонами. Сколько у него линий сгиба?')),
      folds(['rect'], q('How many lines of symmetry does this rectangle have?', 'Cik simetrijas asu ir šim taisnstūrim?', 'Сколько осей симметрии у этого прямоугольника?')),
      folds(['hex'], q('The cat finds a regular hexagon tile. How many fold lines does it have?', 'Kaķis atrod regulāra sešstūra flīzi. Cik locījuma līniju tai ir?', 'Кот нашёл плитку в виде правильного шестиугольника. Сколько у неё линий сгиба?'), { steps: 2 }),
      folds(['oct'], q('Max draws a regular octagon. Count every fold line it has.', 'Makss uzzīmē regulāru astoņstūri. Saskaiti visas tā locījuma līnijas.', 'Макс рисует правильный восьмиугольник. Посчитай все его линии сгиба.'), { steps: 2 }),
      folds(['tri'], q('Anna’s paper hat is an equal-sided triangle. Count its fold lines.', 'Annas papīra cepure ir vienādmalu trijstūris. Saskaiti locījuma līnijas.', 'Бумажная шапочка Анны — равносторонний треугольник. Посчитай линии сгиба.')),
      folds(['sq'], q('The cat’s cushion is square. How many ways can it fold in half?', 'Kaķa spilvens ir kvadrātveida. Cik veidos to var pārlocīt uz pusēm?', 'Подушка кота квадратная. Сколькими способами сложить её пополам?'), { claim: true }),
    ],
    daily: daily.fold,
  },
  [id(2)]: {
    title: q('Two shapes, many folds', 'Divas figūras, daudz locījumu', 'Две фигуры, много сгибов'),
    description: q('Count fold lines of each shape, then add.', 'Saskaiti katras figūras locījuma līnijas, tad saskaiti kopā.', 'Посчитай линии сгиба каждой фигуры и сложи.'),
    challenge: { title: q('Paper collection', 'Papīra krājums', 'Бумажная коллекция'), description: q('Add the fold lines of a whole set.', 'Saskaiti visa komplekta locījuma līnijas.', 'Сложи линии сгиба всего набора.') },
    hint: HINT.two,
    puzzles: [
      folds(['tri', 'tri'], ALL_LINES),
      folds(['sq', 'sq'], q('Max has two square cards. How many fold lines altogether?', 'Maksam ir divas kvadrāta kartītes. Cik locījuma līniju kopā?', 'У Макса две квадратные карточки. Сколько всего линий сгиба?')),
      folds(['tri', 'sq'], q('Anna has a triangle and a square. Add their lines of symmetry.', 'Annai ir trijstūris un kvadrāts. Saskaiti to simetrijas asis.', 'У Анны треугольник и квадрат. Сложи их оси симметрии.')),
      folds(['sq', 'pent'], q('Anna cuts out two shapes. How many fold lines altogether?', 'Anna izgriež divas figūras. Cik locījuma līniju kopā?', 'Анна вырезает две фигуры. Сколько всего линий сгиба?')),
      folds(['rect'], q('Anna cuts out just a rectangle now. How many lines of symmetry does it have?', 'Anna tagad izgriež tikai taisnstūri. Cik tam simetrijas asu?', 'Теперь Анна вырезает только прямоугольник. Сколько у него осей симметрии?'), { review: id(1), steps: 2, wrong: [4, 3] }),
      folds(['tri', 'hex'], q('Max counts the folds of both shapes. How many altogether?', 'Makss saskaita abu figūru locījumus. Cik pavisam?', 'Макс считает сгибы обеих фигур. Сколько всего?')),
      folds(['pent', 'pent'], q('Max has two equal pentagons. How many lines of symmetry altogether?', 'Maksam ir divi vienādi piecstūri. Cik simetrijas asu pavisam?', 'У Макса два одинаковых пятиугольника. Сколько всего осей симметрии?')),
      folds(['tri', 'tri', 'sq'], q('Minka lines up three shapes. How many fold lines altogether?', 'Minka noliek rindā trīs figūras. Cik locījuma līniju pavisam?', 'Минка выкладывает в ряд три фигуры. Сколько всего линий сгиба?')),
      folds(['sq', 'hex'], q('The cat’s two tiles: add up their fold lines.', 'Divas kaķa flīzes: saskaiti to locījuma līnijas.', 'Две плитки кота: сложи их линии сгиба.')),
      folds(['pent'], q('Anna cuts out one regular pentagon. How many fold lines does it have?', 'Anna izgriež vienu regulāru piecstūri. Cik tam ir locījuma līniju?', 'Анна вырезает один правильный пятиугольник. Сколько у него линий сгиба?'), { review: id(1) }),
    ],
    daily: daily.two,
  },
  [id(3)]: {
    title: q('Vertical mirror', 'Vertikālais spogulis', 'Вертикальное зеркало'),
    description: q('Send a mark across a mirror that stands upright.', 'Pārcel zīmi pāri spogulim, kas stāv stāvus.', 'Перенеси метку через зеркало, стоящее вертикально.'),
    challenge: { title: q('Edge to edge', 'No malas līdz malai', 'От края до края'), description: q('Mirror a mark from the very edge.', 'Atspoguļo zīmi no pašas malas.', 'Отрази метку от самого края.') },
    hint: HINT.vertical,
    puzzles: [
      flip('vertical', 'plain', [2, 2]),
      flip('vertical', 'anna', [4, 4]),
      flip('vertical', 'cat', [1, 1]),
      flip('vertical', 'max', [3, 5]),
      folds(['sq', 'tri'], q('Max cuts out a square and a triangle. How many fold lines altogether?', 'Makss izgriež kvadrātu un trijstūri. Cik locījuma līniju kopā?', 'Макс вырезает квадрат и треугольник. Сколько всего линий сгиба?'), { review: id(2) }),
      flip('vertical', 'tile', [5, 2], { claim: false }),
      flip('vertical', 'anna', [2, 5], { steps: 2 }),
      flip('vertical', 'cat', [5, 1], { steps: 2 }),
      flip('vertical', 'max', [1, 4], { steps: 2 }),
      folds(['pent', 'sq'], q('Add the fold lines of the pentagon and the square.', 'Saskaiti piecstūra un kvadrāta locījuma līnijas.', 'Сложи линии сгиба пятиугольника и квадрата.'), { review: id(2) }),
    ],
    daily: daily.vertical,
  },
  [id(4)]: {
    title: q('Horizontal mirror', 'Horizontālais spogulis', 'Горизонтальное зеркало'),
    description: q('Flip a mark between the top and the bottom.', 'Pārsviež zīmi starp augšu un apakšu.', 'Перебрось метку между верхом и низом.'),
    challenge: { title: q('Lake reflection', 'Atspulgs ezerā', 'Отражение в озере'), description: q('Mirror a mark across the water line.', 'Atspoguļo zīmi pāri ūdens līnijai.', 'Отрази метку через линию воды.') },
    hint: HINT.horizontal,
    puzzles: [
      flip('horizontal', 'plain', [2, 3]),
      flip('horizontal', 'anna', [4, 1]),
      flip('horizontal', 'cat', [1, 5]),
      flip('horizontal', 'tile', [5, 2]),
      flip('vertical', 'max', [2, 1], { review: id(3) }),
      flip('horizontal', 'max', [4, 5], { claim: true }),
      flip('horizontal', 'anna', [1, 2], { steps: 2 }),
      flip('horizontal', 'cat', [5, 4], { steps: 2 }),
      flip('horizontal', 'tile', [2, 4], { steps: 2 }),
      flip('vertical', 'anna', [5, 5], { review: id(3) }),
    ],
    daily: daily.horizontal,
  },
  [id(5)]: {
    title: q('Two-step journeys', 'Gājieni divos virzienos', 'Путь в две стороны'),
    description: q('Move sideways, then up or down.', 'Ej uz sāniem, tad augšup vai lejup.', 'Иди в сторону, потом вверх или вниз.'),
    challenge: { title: q('The long way round', 'Garais ceļš', 'Дальняя дорога'), description: q('Follow a long journey with one corner.', 'Seko garam ceļam ar vienu pagriezienu.', 'Проследи длинный путь с одним поворотом.') },
    hint: HINT.move,
    puzzles: [
      go('plain', 5, [2, 2], 1, 1),
      go('cat', 5, [4, 1], 2, -1),
      go('mouse', 5, [1, 4], -2, 2),
      go('anna', 5, [5, 5], -3, -2),
      flip('horizontal', 'cat', [2, 2], { review: id(4) }),
      go('max', 5, [2, 1], 3, 2, { claim: false }),
      go('cat', 5, [5, 2], 3, -3),
      go('mouse', 5, [1, 5], -4, 3),
      go('anna', 5, [4, 4], -2, -3),
      flip('horizontal', 'anna', [5, 3], { review: id(4) }),
    ],
    daily: daily.move,
  },
  [id(6)]: {
    title: q('Quarter turns', 'Ceturtdaļpagriezieni', 'Повороты на четверть'),
    description: q('Turn the whole board a quarter clockwise.', 'Pagriez visu laukumu par ceturtdaļu pulksteņrādītāja virzienā.', 'Поверни всё поле на четверть по часовой стрелке.'),
    challenge: { title: q('Spinning tray', 'Griežamā paplāte', 'Крутящийся поднос'), description: q('Follow a mark near the corner of the tray.', 'Seko zīmei pie paplātes stūra.', 'Следи за меткой у края подноса.') },
    hint: HINT.quarter,
    puzzles: [
      spin('plain', 3, [2, 1], 1),
      spin('game', 3, [1, 1], 1),
      spin('tray', 3, [3, 2], 1),
      spin('cat', 5, [1, 3], 1),
      go('mouse', 5, [3, 2], 2, -2, { review: id(5) }),
      spin('game', 5, [2, 2], 1, { claim: true }),
      spin('tray', 5, [4, 1], 1, { steps: 2 }),
      spin('cat', 5, [1, 4], 1, { steps: 2 }),
      spin('plain', 5, [5, 2], 1, { steps: 2 }),
      go('cat', 5, [2, 5], -3, 2, { review: id(5) }),
    ],
    daily: daily.quarter,
  },
  [id(7)]: {
    title: q('Half turns', 'Pusapgriezieni', 'Пол-оборота'),
    description: q('A half turn gives the same square in both directions.', 'Pusapgrieziens abos virzienos dod to pašu lauciņu.', 'Пол-оборота в обе стороны приводят в одну клетку.'),
    challenge: { title: q('Round to the far side', 'Uz pretējo pusi', 'На другую сторону'), description: q('Send a corner mark to the opposite corner.', 'Aizsūti stūra zīmi uz pretējo stūri.', 'Отправь угловую метку в противоположный угол.') },
    hint: HINT.half,
    puzzles: [
      flipHalf('plain', 3, [1, 2], true),
      flipHalf('game', 3, [1, 3], false),
      flipHalf('tray', 5, [2, 1], true),
      flipHalf('cat', 5, [4, 2], false),
      spin('game', 5, [2, 4], 1, { review: id(6), steps: 2 }),
      flipHalf('plain', 5, [1, 4], true, { claim: false }),
      flipHalf('game', 5, [5, 3], false),
      flipHalf('tray', 5, [1, 1], true),
      flipHalf('cat', 5, [4, 5], false),
      spin('tray', 5, [3, 5], 1, { review: id(6) }),
    ],
    daily: daily.half,
  },
  [id(8)]: {
    title: q('Points on a grid', 'Punkti režģī', 'Точки на сетке'),
    description: q('Name a point with two numbers and walk from it.', 'Nosauc punktu ar diviem skaitļiem un ej no tā.', 'Назови точку двумя числами и иди от неё.'),
    challenge: { title: q('The rolling ball', 'Ripojošā bumbiņa', 'Катящийся мячик'), description: q('Find where Minka’s ball ends up.', 'Atrodi, kur nonāk Minkas bumbiņa.', 'Найди, где окажется мячик Минки.') },
    hint: HINT.map,
    // The map has its own native controls, so this lesson keeps coordinate boards and one half-turn warm-up.
    formats: ['', '', '', '', '', '', '', '', '', ''],
    puzzles: [
      onMap('read', [1, 2], [0, 0], POINT_A, { guided: true }),
      onMap('plot', [0, 0], [1, 2], q('Mark the point (1, 2).', 'Atzīmē punktu (1, 2).', 'Отметь точку (1, 2).'), { guided: true }),
      onMap('read', [4, 3], [0, 0], q('Anna put a pin at A. Which coordinates are right?', 'Anna iesprauda adatu punktā A. Kuras koordinātas ir pareizās?', 'Анна поставила булавку в точке A. Какие координаты верные?'), { guided: true, ask: 'choose' }),
      onMap('translate', [2, 1], [1, 1], walk(WHO.cat, 1, 1), { ask: 'choose' }),
      onMap('translate', [1, 1], [2, 3], walk(WHO.max, 2, 3), { ask: 'judge' }),
      flipHalf('game', 5, [2, 3], true, { review: id(7), steps: 2 }),
      onMap('translate', [1, 3], [3, 1], walk(WHO.mouse, 3, 1), { ask: 'choose' }),
      onMap('translate', [2, 2], [4, 3], q('Minka’s ball rolls 4 right and 3 up from A. Where does it stop?', 'Minkas bumba ripo no A 4 pa labi un 3 uz augšu. Kur tā apstājas?', 'Мяч Минки катится из A: 4 вправо и 3 вверх. Где он остановится?')),
      onMap('distance', [2, 4], [4, 4], q('How many units apart are A and B?', 'Cik vienību ir starp A un B?', 'Сколько единиц между A и B?'), { review: id(7), hint: q('Count the gaps between the two points, not the points themselves. Neighbouring crossings are one unit apart.', 'Skaiti atstarpes starp punktiem, nevis pašus punktus. Atstarpe starp blakus krustpunktiem ir viena vienība.', 'Считай промежутки между точками, а не сами точки. Между соседними пересечениями — одна единица.') }),
      onMap('translate', [2, 2], [1, 3], walk(WHO.anna, 1, 3), { ask: 'judge', claim: true }),
    ],
    daily: null,
  },
  [id(9)]: {
    title: q('Slide, mirror or turn', 'Bīdi, spoguļo vai griez', 'Сдвиг, зеркало или поворот'),
    description: q('Read which move is asked, then do exactly that one.', 'Izlasi, kāds gājiens prasīts, un veic tieši to.', 'Прочитай, какое движение нужно, и выполни именно его.'),
    challenge: { title: q('No mix-ups', 'Bez sajaukšanas', 'Без путаницы'), description: q('Pick the right move among three look-alikes.', 'Izvēlies pareizo gājienu no trim līdzīgiem.', 'Выбери нужное движение из трёх похожих.') },
    hint: HINT.which,
    puzzles: [
      mirror(5, [1, 2], 'vertical', line => q(`Do not slide it. Reflect the arrow in the ${line.en}.`, `Nebīdi to. Atspoguļo bultu pret ${line.lv}.`, `Не сдвигай. Отрази стрелку относительно ${line.ru}.`), { steps: 2 }),
      turn(5, [1, 2], 1, true, p => q(`Do not mirror it. Turn the arrow ${p.en}.`, `Nespoguļo to. Pagriez bultu ${p.lv}.`, `Не отражай. Поверни стрелку ${p.ru}.`), { steps: 2 }),
      go('plain', 5, [1, 2], 2, 3),
      mirror(5, [2, 1], 'horizontal', line => q(`Anna wants a mirror image, not a turn. Use the ${line.en}.`, `Anna grib spoguļattēlu, nevis pagriezienu. Atspoguļo pret ${line.lv}.`, `Анне нужно отражение, а не поворот. Отрази относительно ${line.ru}.`), { steps: 2 }),
      onMap('translate', [1, 1], [3, 4], walk(WHO.cat, 3, 4), { review: id(8) }),
      flipHalf('plain', 5, [2, 2], true, { claim: false }),
      turn(5, [2, 5], 1, true, p => q(`Max says: turn, do not slide. Turn the arrow ${p.en}.`, `Makss saka: griez, nevis bīdi. Pagriez bultu ${p.lv}.`, `Макс говорит: не сдвигай, а крути. Поверни стрелку ${p.ru}.`), { steps: 2 }),
      move(5, [1, 5], -3, 3, p => q(`Not a mirror, not a turn. Move the arrow ${p.en}. Where does it stop?`, `Nespoguļo un negriez. Pārvieto bultu ${p.lv}. Kur tā apstājas?`, `Не отражай и не крути. Передвинь стрелку ${p.ru}. Где она остановится?`), { steps: 2, slips: [[4, 5], [1, 2], [1, 1]] }),
      go('max', 5, [4, 5], -4, -2),
      onMap('translate', [2, 3], [3, 2], walk(WHO.anna, 3, 2), { review: id(8), ask: 'choose' }),
    ],
    daily: daily.which,
  },
  [id(10)]: {
    title: q('Minka checks the moves', 'Minka pārbauda gājienus', 'Минка проверяет ходы'),
    description: q('Everything together: folds, mirrors, slides and turns.', 'Viss kopā: locījumi, spoguļi, bīdīšana un pagriezieni.', 'Всё вместе: сгибы, зеркала, сдвиги и повороты.'),
    challenge: { title: q('The final spin', 'Pēdējais grieziens', 'Последний поворот'), description: q('Finish with a careful turn.', 'Pabeidz ar uzmanīgu pagriezienu.', 'Закончи внимательным поворотом.') },
    hint: HINT.check,
    puzzles: [
      folds(['rect'], q('Minka counted corner folds too. How many lines of symmetry are real?', 'Minka ieskaitīja arī locījumus no stūra uz stūri. Cik ir īstu simetrijas asu?', 'Минка посчитала и сгибы из угла в угол. Сколько настоящих осей симметрии?'), { steps: 2, wrong: [4, 3] }),
      mirror(5, [2, 2], 'horizontal', line => q(`Minka used the wrong mirror. Reflect the arrow in the ${line.en}.`, `Minka izvēlējās nepareizo spoguli. Atspoguļo bultu pret ${line.lv}.`, `Минка взяла не то зеркало. Отрази стрелку относительно ${line.ru}.`), { steps: 2 }),
      turn(5, [2, 3], 1, true, p => q(`Minka turned the wrong way. Turn the arrow ${p.en}.`, `Minka pagrieza uz nepareizo pusi. Pagriez bultu ${p.lv}.`, `Минка повернула не туда. Поверни стрелку ${p.ru}.`), { steps: 2 }),
      go('anna', 5, [5, 1], 3, -3),
      mirror(5, [5, 4], 'vertical', line => q(`Check the move. Reflect the arrow in the ${line.en}.`, `Pārbaudi gājienu. Atspoguļo bultu pret ${line.lv}.`, `Проверь ход. Отрази стрелку относительно ${line.ru}.`), { review: id(9), steps: 2 }),
      flipHalf('plain', 5, [5, 5], false, { claim: true }),
      folds(['sq', 'tri', 'pent'], q('Minka lost count. How many fold lines altogether?', 'Minka sajauca skaitīšanu. Cik locījuma līniju kopā?', 'Минка сбилась со счёта. Сколько всего линий сгиба?')),
      turn(5, [1, 5], 1, true, p => q(`Last check: turn the arrow ${p.en}.`, `Pēdējā pārbaude: pagriez bultu ${p.lv}.`, `Последняя проверка: поверни стрелку ${p.ru}.`), { steps: 2 }),
      go('mouse', 5, [3, 5], -4, 2),
      go('cat', 5, [1, 1], 4, 3, { review: id(9) }),
    ],
    daily: daily.mixed,
  },
};
