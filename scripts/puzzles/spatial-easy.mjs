import { W, sides, corners, move, mirror, pick } from './spatial-makers.mjs';

/**
 * Easy spatial path (ages 5–7): one named shape, then corners, then several shapes; one hop, longer hops, two
 * directions; mirror twins close to the line and further away; and a mixed day with Minka. Questions stay short.
 */
const id = n => `easy-spatial-lesson-${n}`;
const q = (en, lv, ru) => W(en, lv, ru);

const HINT = {
  sides: q('Put a finger on one side. Walk round the shape and say one number for each side.',
    'Uzliec pirkstu uz vienas malas. Ej apkārt un katrai malai nosauc skaitli.',
    'Поставь палец на одну сторону. Обойди фигуру и называй число для каждой стороны.'),
  corners: q('A corner is where two sides meet. Start at the top and touch every corner once.',
    'Stūris ir vieta, kur satiekas divas malas. Sāc augšā un pieskaries katram stūrim vienreiz.',
    'Угол там, где встречаются две стороны. Начни сверху и дотронься до каждого угла один раз.'),
  more: q('Count the first shape. Do not start again: keep counting on the next shape.',
    'Saskaiti pirmās figūras malas. Nesāc no jauna: turpini skaitīt nākamajā figūrā.',
    'Посчитай стороны первой фигуры. Не начинай заново: считай дальше на следующей.'),
  points: q('Touch the corners of one shape. Then count on from there on the next shape.',
    'Pieskaries vienas figūras stūriem. Tad turpini skaitīt nākamajā figūrā.',
    'Дотронься до углов одной фигуры. Потом считай дальше на следующей.'),
  hop: q('Look at the arrow above the board. Move your finger one square that way.',
    'Paskaties uz bultiņu virs laukuma. Pārvieto pirkstu vienu lauciņu uz to pusi.',
    'Посмотри на стрелочку над полем. Передвинь палец на одну клетку в ту сторону.'),
  long: q('Start on your own square and do not count it. Count each new square you step on.',
    'Sāc savā lauciņā, bet to neskaiti. Skaiti katru jaunu lauciņu, kurā iekāp.',
    'Начни на своей клетке, но её не считай. Считай каждую новую клетку, куда шагаешь.'),
  turnTwo: q('Do one direction first, all its steps. Then turn and do the other direction.',
    'Vispirms noej visus soļus vienā virzienā. Tad pagriezies un ej otrā.',
    'Сначала пройди все шаги в одну сторону. Потом поверни и иди в другую.'),
  twin: q('The mirror twin is on the other side of the line. It stands just as close to the line.',
    'Spoguļa dvīnis ir līnijas otrā pusē. Tas stāv tikpat tuvu līnijai.',
    'Двойник в зеркале стоит по другую сторону линии. Он так же близко к линии.'),
  far: q('Count the empty squares up to the mirror line. Leave just as many after the line.',
    'Saskaiti tukšos lauciņus līdz spoguļa līnijai. Aiz līnijas atstāj tikpat daudz.',
    'Посчитай пустые клетки до линии зеркала. За линией оставь столько же.'),
  mixed: q('First ask: is it a hop or a mirror? A hop slides along. A mirror jumps across the line.',
    'Vispirms nosaki: lēciens vai spogulis? Lēciens pabīda tālāk. Spogulis pārceļ pāri līnijai.',
    'Сначала определи: прыжок или зеркало? При прыжке сдвигаешься. В зеркале переходишь за линию.'),
};

// ---------- hops ----------
// Each character has a few small scenes, used in turn, so a skill repeats but a sentence does not. A scene marked
// short stays within the easy limit of 12 words even with two directions.
const TAILS = [
  () => q('Where is it now?', 'Kur tagad?', 'Где теперь?'),
  () => q('Where does it stop?', 'Kur apstājas?', 'Где остановится?'),
  () => q('Where does it land?', 'Kur nonāk?', 'Куда попадёт?'),
];
const hero = (token, ...scenes) => ({ token, scenes, n: 0 });
const MOUSE = hero('mouse', ['The mouse hops', 'Pele palec', 'Мышка прыгает', true], ['The mouse scampers', 'Pele aizskrien', 'Мышка убегает', true], ['The mouse sneaks', 'Pele aizlavās', 'Мышка крадётся', true], ['The cat’s toy mouse hops', 'Kaķa rotaļu pele palec', 'Игрушечная мышка кота прыгает']);
const MAT = hero('book', ['The book slides', 'Grāmata aizslīd', 'Книжка сдвигается', true], ['Anna’s book slides', 'Annas grāmata aizslīd', 'Книжка Анны скользит', true], ['Max pushes the book', 'Makss pastumj grāmatu', 'Макс толкает книжку'], ['Max’s book glides', 'Maksa grāmata slīd', 'Книжка Макса скользит', true], ['Anna carries the book', 'Anna nes grāmatu', 'Анна несёт книжку']);
const BALL = hero('ball', ['The ball rolls', 'Bumba aizripo', 'Мячик катится', true], ['Max’s ball rolls', 'Maksa bumba aizripo', 'Мячик Макса катится', true], ['Anna rolls the ball', 'Anna ripina bumbu', 'Анна катит мячик'], ['The ball bounces', 'Bumba aizlec', 'Мячик скачет', true]);
const BUG = hero('balloon', ['The balloon floats', 'Balons aizlido', 'Воздушный шарик летит', true], ['Anna’s balloon floats', 'Annas balons aizlido', 'Воздушный шарик Анны летит'], ['The wind blows the balloon', 'Vējš aizpūš balonu', 'Ветер сносит шарик'], ['The balloon drifts', 'Balons aizpeld', 'Шарик плывёт', true]);
const CAT = hero('cat', ['The cat steps', 'Kaķis paiet', 'Кот шагает', true], ['The cat tiptoes', 'Kaķis aizlavās', 'Кот крадётся', true], ['The cat creeps', 'Kaķis aizrāpo', 'Кот ползёт', true]);
const ANNA = hero('star', ['Anna’s star moves', 'Annas zvaigzne slīd', 'Звёздочка Анны едет'], ['Anna slides her star', 'Anna pabīda savu zvaigzni', 'Анна двигает свою звёздочку'], ['Anna’s star glides', 'Annas zvaigzne aizslīd', 'Звёздочка Анны скользит', true], ['Anna’s star hops', 'Annas zvaigzne palec', 'Звёздочка Анны прыгает', true]);
const MAX = hero('shell', ['Max’s shell moves', 'Maksa gliemežvāks slīd', 'Ракушка Макса едет'], ['Max pushes his shell', 'Makss pabīda savu gliemežvāku', 'Макс двигает свою ракушку'], ['Max’s shell slides', 'Maksa gliemežvāks aizslīd', 'Ракушка Макса скользит', true], ['Max’s shell glides', 'Maksa gliemežvāks slīd', 'Ракушка Макса плывёт', true]);
/** The next scene of this character: its subject in three languages and its tail question. */
const scene = (who, two) => {
  const k = who.n++, pool = two ? who.scenes.filter(sc => sc[3]) : who.scenes, [en, lv, ru] = pool[k % pool.length];
  return { en, lv, ru, tail: TAILS[(k + Math.floor(k / 3)) % 3]() };
};
/** One scene serves both the question and its judged version. The two-direction form is the short "2 right, then 1 down". */
const sayHop = (w, two, tail) => (long, hop) => { const m = two ? hop : long; return q(`${w.en} ${m.en}. ${tail ? w.tail.en : 'Is it on A?'}`, `${w.lv}${two ? ':' : ''} ${m.lv}. ${tail ? w.tail.lv : 'Vai A der?'}`, `${w.ru} ${m.ru}. ${tail ? w.tail.ru : 'Это клетка A?'}`); };
/** The board draws the story's object on the moving counter, so the words and the picture name the same thing. */
const withToken = (spec, token) => ({ ...spec, model: { ...spec.model, token } });
const hop = (who, size, at, dx, dy, o = {}) => { const two = !!(dx && dy), w = scene(who, two); return withToken(move(size, at, dx, dy, sayHop(w, two, true), { easy: true, jq: sayHop(w, two, false), ...o }), who.token); };

// ---------- mirror twins ----------
// Each thing has three small scenes, used in turn; the judged card keeps the same scene and asks about A.
const SCENES = {
  mouse: [['The mouse stands by the mirror line. Where is its twin?', 'Pele stāv pie spoguļa līnijas. Kur ir tās dvīnis?', 'Мышка стоит у линии зеркала. Где её двойник?'],
    ['The line is a mirror. Where is the mouse’s twin?', 'Līnija ir spogulis. Kur ir peles dvīnis?', 'Линия — это зеркало. Где двойник мышки?'],
    ['Minka’s mouse sits by the mirror. Where is its twin?', 'Minkas pele stāv pie spoguļa. Kur ir tās dvīnis?', 'Мышка Минки сидит у зеркала. Где её двойник?']],
  ball: [['Anna rolls a ball up to the mirror. Where is its twin?', 'Anna aizripina bumbu līdz spogulim. Kur ir tās dvīnis?', 'Анна подкатила мячик к зеркалу. Где его двойник?'],
    ['Max kicks a ball by the mirror. Where is its twin?', 'Makss spēlē ar bumbu pie spoguļa. Kur ir bumbas dvīnis?', 'Макс бьёт по мячу у зеркала. Где двойник мяча?'],
    ['Anna’s ball sits by the mirror line. Where is its twin?', 'Annas bumba stāv pie spoguļa līnijas. Kur ir tās dvīnis?', 'Мячик Анны лежит у линии зеркала. Где его двойник?']],
  mat: [['The cat looks in the mirror. Where is its twin?', 'Kaķis skatās spogulī. Kur ir tā dvīnis?', 'Кот смотрит в зеркало. Где его двойник?'],
    ['The cat sits by the mirror line. Where does its twin sit?', 'Kaķis sēž pie spoguļa līnijas. Kur sēž tā dvīnis?', 'Кот сидит у линии зеркала. Где сидит его двойник?'],
    ['The cat strikes a pose in the mirror. Where is its twin?', 'Kaķis pozē spoguļa priekšā. Kur ir tā dvīnis?', 'Кот красуется перед зеркалом. Где его двойник?']],
  bug: [['A balloon floats by the mirror. Where is its twin?', 'Balons lido pie spoguļa. Kur ir tā dvīnis?', 'Шарик летит у зеркала. Где его двойник?'],
    ['Anna’s balloon drifts toward the mirror. Where is its twin?', 'Annas balons peld uz spoguli. Kur ir tā dvīnis?', 'Шарик Анны плывёт к зеркалу. Где его двойник?'],
    ['Max holds a balloon by the mirror. Where is its twin?', 'Makss tur balonu pie spoguļa. Kur ir balona dvīnis?', 'Макс держит шарик у зеркала. Где двойник шарика?']],
  star: [['Anna’s star shines in the mirror. Where is its twin?', 'Annas zvaigzne atspoguļojas spogulī. Kur ir tās dvīnis?', 'Звёздочка Анны отражается в зеркале. Где её двойник?'],
    ['Max hangs a star by the mirror line. Where is its twin?', 'Makss pakar zvaigzni pie spoguļa līnijas. Kur ir tās dvīnis?', 'Макс вешает звёздочку у линии зеркала. Где её двойник?'],
    ['The cat spots a star by the mirror. Where is its twin?', 'Kaķis pamana zvaigzni pie spoguļa. Kur ir tās dvīnis?', 'Кот заметил звёздочку у зеркала. Где её двойник?']],
  paw: [['The cat’s cookie has a twin in the mirror. Where is it?', 'Kaķa cepumam ir dvīnis spogulī. Kur tas ir?', 'У печенья кота есть двойник в зеркале. Где он?'],
    ['Max puts a cookie by the mirror. Where is its twin?', 'Makss noliek cepumu pie spoguļa. Kur ir tā dvīnis?', 'Макс кладёт печенье у зеркала. Где его двойник?'],
    ['Anna sets a cookie by the mirror line. Where is its twin?', 'Anna noliek cepumu pie spoguļa līnijas. Kur ir tā dvīnis?', 'Анна кладёт печенье у линии зеркала. Где его двойник?']],
  flower: [['Max folds on the line. Where does the apple land?', 'Makss pārloka papīru pa līniju. Kur nonāk ābols?', 'Макс сгибает бумагу по линии. Куда попадёт яблоко?'],
    ['Anna folds the paper on the line. Where does the apple land?', 'Anna pārloka papīru pa līniju. Kur nonāk ābols?', 'Анна сгибает бумагу по линии. Куда попадёт яблоко?'],
    ['Max sets an apple by the mirror. Where is its twin?', 'Makss noliek ābolu pie spoguļa. Kur ir tā dvīnis?', 'Макс кладёт яблоко у зеркала. Где его двойник?']],
  fish: [['Anna drops a shell by the mirror. Where is its twin?', 'Anna nomet gliemežvāku pie spoguļa. Kur ir tā dvīnis?', 'Анна кладёт ракушку у зеркала. Где её двойник?'],
    ['Max finds a shell by the mirror. Where is its twin?', 'Makss atrod gliemežvāku pie spoguļa. Kur ir tā dvīnis?', 'Макс нашёл ракушку у зеркала. Где её двойник?'],
    ['Anna’s shell sits by the mirror line. Where is its twin?', 'Annas gliemežvāks guļ pie spoguļa līnijas. Kur ir tā dvīnis?', 'Ракушка Анны лежит у линии зеркала. Где её двойник?']],
};
const turns = {};
/** The next scene of this thing; the judged card keeps the same scene. */
const nextScene = key => { const k = turns[key] = (turns[key] ?? -1) + 1; return SCENES[key][k % 3]; };
const TWIN_TOKEN = { mouse: 'mouse', ball: 'ball', mat: 'cat', bug: 'balloon', star: 'star', paw: 'cookie', flower: 'apple', fish: 'shell' };
const judgedTwin = ([en, lv, ru]) => q(en.replace(/ (Where|Which) .*$/, ' Is A its twin?'), lv.replace(/ Kur .*$/, ' Vai dvīnis ir A lauciņā?'),
  ru.replace(/ (Где|Куда) .*$/, ' Двойник стоит в клетке A?'));
const twin = (key, size, at, o = {}) => { const sc = nextScene(key); return withToken(mirror(size, at, 'vertical', () => q(...sc), { easy: true, jq: () => judgedTwin(sc), ...o }), TWIN_TOKEN[key]); };

const HOPPERS = [MOUSE, MAT, BALL, BUG, CAT, ANNA, MAX];
const SHAPE_DAY = ['tri', 'sq', 'pent', 'hex', 'rect', 'hept', 'oct'];
const ONE_SIDE = q('Count the sides. How many are there?', 'Saskaiti malas. Cik to ir?', 'Посчитай стороны. Сколько их?');
const ONE_CORNER = q('Count the corners. How many are there?', 'Saskaiti stūrus. Cik to ir?', 'Посчитай углы. Сколько их?');
const ALL_SIDES = q('How many sides are there altogether?', 'Cik malu ir pavisam?', 'Сколько всего сторон?');
const ALL_CORNERS = q('How many corners are there altogether?', 'Cik stūru ir pavisam?', 'Сколько всего углов?');
const PAIRS = [['tri', 'sq'], ['sq', 'sq'], ['tri', 'tri'], ['pent', 'tri'], ['sq', 'hex'], ['tri', 'hex'],
  ['pent', 'sq'], ['pent', 'pent'], ['tri', 'sq', 'tri'], ['sq', 'tri', 'pent'], ['tri', 'tri', 'sq'], ['hex', 'hex']];
const SPOTS3 = [[1, 1, 1, 0], [2, 1, 1, 0], [3, 1, 1, 0], [1, 3, -1, 0], [2, 3, -1, 0], [3, 3, -1, 0],
  [1, 2, 0, 1], [2, 1, 0, 1], [2, 3, 0, -1], [3, 2, 0, -1], [1, 3, 0, 1], [3, 1, 0, -1]];
const SPOTS4 = [[1, 1, 3, 0], [2, 1, 2, 0], [3, 4, -3, 0], [4, 3, -2, 0], [1, 2, 0, 3], [2, 4, 0, 2],
  [4, 1, 0, -3], [3, 2, 0, -2], [4, 1, 3, 0], [1, 3, 0, 2], [2, 4, -3, 0], [3, 1, 2, 0]];
const SPOTS2 = [[1, 1, 2, 1], [1, 4, -2, 1], [4, 1, 1, -2], [4, 4, -1, -2], [2, 1, 1, 2], [2, 4, -2, 2],
  [3, 2, 2, -1], [1, 2, 1, 3], [4, 3, -2, -3], [3, 1, 3, -2], [1, 3, -2, 2], [4, 2, 2, -2]];
const NEAR = [[1, 2], [2, 3], [3, 2], [4, 3], [1, 3], [2, 2], [3, 3], [4, 2]];
const NEAR_KEYS = ['mouse', 'ball', 'mat', 'bug', 'star', 'paw', 'flower', 'fish'];
const FAR = [[4, 1, 1], [4, 2, 4], [6, 3, 2], [6, 1, 5], [4, 3, 4], [6, 4, 6], [6, 2, 1], [4, 4, 4], [6, 5, 5], [6, 6, 2], [6, 1, 1], [6, 3, 6]];

const spot = (list, size) => i => { const [r, c, dx, dy] = pick(list, i); return hop(pick(HOPPERS, i), size, [r, c], dx, dy); };
const daily = {
  sides: i => sides([pick(SHAPE_DAY, i)], i < 7 ? ONE_SIDE : q('Anna drew this shape. How many sides?', 'Anna uzzīmēja šo figūru. Cik malu?', 'Анна нарисовала фигуру. Сколько сторон?')),
  corners: i => corners([pick(SHAPE_DAY, i)], i < 7 ? ONE_CORNER : q('Max drew this shape. How many corners?', 'Makss uzzīmēja šo figūru. Cik stūru?', 'Макс нарисовал фигуру. Сколько углов?')),
  more: i => sides(pick(PAIRS, i), ALL_SIDES),
  points: i => corners(pick(PAIRS, i), ALL_CORNERS),
  hop: spot(SPOTS3, 3),
  long: spot(SPOTS4, 4),
  turnTwo: spot(SPOTS2, 4),
  twin: i => twin(pick(NEAR_KEYS, i + (i >= 8 ? 3 : 0)), 4, pick(NEAR, i)),
  far: i => { const [size, r, c] = pick(FAR, i); return twin(pick(NEAR_KEYS, i), size, [r, c]); },
  mixed: i => i % 2 ? spot(SPOTS2, 4)(i) : (() => { const [size, r, c] = pick(FAR, i + 1); return twin(pick(NEAR_KEYS, i), size, [r, c]); })(),
};

export const EASY_SPATIAL = {
  [id(1)]: {
    title: q('Sides of a shape', 'Figūras malas', 'Стороны фигуры'),
    description: q('Walk round one shape and count its sides.', 'Ej apkārt vienai figūrai un saskaiti malas.', 'Обойди одну фигуру и посчитай стороны.'),
    challenge: { title: q('Many sides', 'Daudz malu', 'Много сторон'), description: q('Count all the way round a big shape.', 'Saskaiti visas lielas figūras malas.', 'Посчитай все стороны большой фигуры.') },
    hint: HINT.sides,
    puzzles: [
      sides(['tri'], q('This is a triangle. How many sides?', 'Šis ir trijstūris. Cik tam malu?', 'Это треугольник. Сколько у него сторон?')),
      sides(['sq'], q('Anna draws a square. How many sides?', 'Anna zīmē kvadrātu. Cik tam malu?', 'Анна рисует квадрат. Сколько у него сторон?')),
      sides(['rect'], q('The cat’s mat is a rectangle. How many sides?', 'Kaķa paklājiņš ir taisnstūris. Cik tam malu?', 'Коврик кота прямоугольный. Сколько у него сторон?')),
      sides(['tri'], q('Max cuts a triangle of cheese. Count its sides.', 'Makss izgriež siera trijstūri. Saskaiti malas.', 'Макс отрезал треугольник сыра. Посчитай стороны.')),
      sides(['pent'], q('A new shape: a pentagon. How many sides?', 'Jauna figūra: piecstūris. Cik tam malu?', 'Новая фигура: пятиугольник. Сколько у него сторон?')),
      sides(['hex'], q('The bee’s home is a hexagon. How many sides?', 'Bites mājiņa ir sešstūris. Cik tai malu?', 'Домик пчелы — это шестиугольник. Сколько у него сторон?'), { claim: true }),
      sides(['sq'], q('The cat’s window is a square. Count its sides.', 'Kaķa lodziņš ir kvadrāts. Saskaiti malas.', 'Окошко кота квадратное. Посчитай стороны.')),
      sides(['oct'], q('Minka found a big shape. How many sides?', 'Minka atrada lielu figūru. Cik tai malu?', 'Минка нашла большую фигуру. Сколько у неё сторон?')),
      sides(['pent'], q('Anna’s cookie is a pentagon. How many sides?', 'Annas cepums ir piecstūris. Cik tam malu?', 'Печенье Анны пятиугольное. Сколько у него сторон?')),
      sides(['tri'], q('The roof is a triangle. How many sides?', 'Jumts ir trijstūris. Cik tam malu?', 'Крыша треугольная. Сколько у неё сторон?')),
    ],
    daily: daily.sides,
  },
  [id(2)]: {
    title: q('Corners', 'Stūri', 'Углы'),
    description: q('Every shape has as many corners as sides.', 'Figūrai ir tikpat daudz stūru, cik malu.', 'Углов у фигуры столько же, сколько сторон.'),
    challenge: { title: q('Corner hunt', 'Stūru medības', 'Охота на углы'), description: q('Find every corner of a big shape.', 'Atrodi visus lielas figūras stūrus.', 'Найди все углы большой фигуры.') },
    hint: HINT.corners,
    puzzles: [
      corners(['tri'], q('This is a triangle. How many corners?', 'Šis ir trijstūris. Cik tam stūru?', 'Это треугольник. Сколько у него углов?')),
      corners(['sq'], q('How many corners does the square have?', 'Cik stūru ir kvadrātam?', 'Сколько углов у квадрата?')),
      corners(['rect'], q('The cat sleeps on a rectangle. How many corners?', 'Kaķis guļ uz taisnstūra. Cik tam stūru?', 'Кот спит на прямоугольнике. Сколько у него углов?')),
      corners(['pent'], q('How many corners does the pentagon have?', 'Cik stūru ir piecstūrim?', 'Сколько углов у пятиугольника?')),
      sides(['hex'], q('Anna counts the sides of a hexagon. How many?', 'Anna skaita sešstūra malas. Cik to ir?', 'Анна считает стороны шестиугольника. Сколько их?'), { review: id(1) }),
      corners(['hex'], q('The honey cell is a hexagon. How many corners?', 'Medus šūna ir sešstūris. Cik tai stūru?', 'Медовая ячейка — это шестиугольник. Сколько у неё углов?')),
      corners(['hept'], q('Anna drew a shape with many corners. How many corners?', 'Anna uzzīmēja figūru ar daudziem stūriem. Cik stūru tai ir?', 'Анна нарисовала фигуру со многими углами. Сколько у неё углов?')),
      corners(['oct'], q('Max drew a big shape. How many corners?', 'Makss uzzīmēja lielu figūru. Cik tai stūru?', 'Макс нарисовал большую фигуру. Сколько у неё углов?')),
      corners(['pent'], q('Anna’s biscuit is a pentagon. Count its corners.', 'Annas cepums ir piecstūris. Saskaiti tā stūrus.', 'Печенье Анны пятиугольное. Посчитай его углы.')),
      sides(['oct'], q('Walk round this shape. How many sides?', 'Ej apkārt šai figūrai. Cik malu?', 'Обойди эту фигуру. Сколько сторон?'), { review: id(1) }),
    ],
    daily: daily.corners,
  },
  [id(3)]: {
    title: q('Sides altogether', 'Malas kopā', 'Все стороны вместе'),
    description: q('Count the sides of two or three shapes.', 'Saskaiti divu vai trīs figūru malas.', 'Посчитай стороны двух или трёх фигур.'),
    challenge: { title: q('Three in a row', 'Trīs rindā', 'Три в ряд'), description: q('Count on across three shapes.', 'Skaiti tālāk pāri trim figūrām.', 'Считай дальше по трём фигурам.') },
    hint: HINT.more,
    puzzles: [
      sides(['tri', 'tri'], q('Anna draws two triangles. How many sides altogether?', 'Anna zīmē divus trijstūrus. Cik malu pavisam?', 'Анна рисует два треугольника. Сколько всего сторон?')),
      sides(['tri', 'sq'], q('Max has a triangle and a square. How many sides altogether?', 'Maksam ir trijstūris un kvadrāts. Cik malu pavisam?', 'У Макса треугольник и квадрат. Сколько всего сторон?')),
      sides(['sq', 'sq'], q('The cat has two square tiles. How many sides altogether?', 'Kaķim ir divas kvadrāta flīzes. Cik malu pavisam?', 'У кота две квадратные плитки. Сколько всего сторон?')),
      sides(['tri', 'pent'], q('Max cuts a triangle and a pentagon. How many sides altogether?', 'Makss izgriež trijstūri un piecstūri. Cik malu pavisam?', 'Макс вырезает треугольник и пятиугольник. Сколько всего сторон?')),
      corners(['hex'], q('How many corners does the hexagon have?', 'Cik stūru ir sešstūrim?', 'Сколько углов у шестиугольника?'), { review: id(2) }),
      sides(['sq', 'pent'], q('Anna cut a square and a pentagon. How many sides altogether?', 'Anna izgrieza kvadrātu un piecstūri. Cik malu pavisam?', 'Анна вырезала квадрат и пятиугольник. Сколько всего сторон?')),
      sides(['tri', 'tri', 'sq'], q('Minka cut three shapes. How many sides altogether?', 'Minka izgrieza trīs figūras. Cik malu pavisam?', 'Минка вырезала три фигуры. Сколько всего сторон?')),
      sides(['tri', 'sq', 'pent'], q('Max lines up three shapes. How many sides altogether?', 'Makss saliek rindā trīs figūras. Cik malu pavisam?', 'Макс поставил в ряд три фигуры. Сколько всего сторон?')),
      sides(['sq', 'hex'], q('The cat naps on two mats. How many sides altogether?', 'Kaķis snauž uz diviem paklājiņiem. Cik malu pavisam?', 'Кот спит на двух ковриках. Сколько всего сторон?')),
      corners(['rect'], q('How many corners does the rectangle have?', 'Cik stūru ir taisnstūrim?', 'Сколько углов у прямоугольника?'), { review: id(2) }),
    ],
    daily: daily.more,
  },
  [id(4)]: {
    title: q('Corners altogether', 'Stūri kopā', 'Все углы вместе'),
    description: q('Count the corners of two or three shapes.', 'Saskaiti divu vai trīs figūru stūrus.', 'Посчитай углы двух или трёх фигур.'),
    challenge: { title: q('Corner collector', 'Stūru krājējs', 'Сборщик углов'), description: q('Collect the corners of three shapes.', 'Savāc trīs figūru stūrus.', 'Собери углы трёх фигур.') },
    hint: HINT.points,
    puzzles: [
      corners(['tri', 'tri'], q('Anna waves two triangle flags. How many corners altogether?', 'Anna vicina divus trijstūra karodziņus. Cik stūru pavisam?', 'Анна машет двумя треугольными флажками. Сколько всего углов?')),
      corners(['tri', 'sq'], q('Max draws a triangle and a square. How many corners altogether?', 'Makss zīmē trijstūri un kvadrātu. Cik stūru pavisam?', 'Макс рисует треугольник и квадрат. Сколько всего углов?')),
      corners(['sq', 'sq'], q('The cat has two square tiles. How many corners altogether?', 'Kaķim ir divas kvadrātveida flīzītes. Cik stūru pavisam?', 'У кота две квадратные плитки. Сколько всего углов?')),
      corners(['pent', 'tri'], q('Anna cuts a pentagon and a triangle. How many corners altogether?', 'Anna izgriež piecstūri un trijstūri. Cik stūru pavisam?', 'Анна вырезает пятиугольник и треугольник. Сколько всего углов?')),
      sides(['tri', 'hex'], q('Minka draws a triangle and a hexagon. How many sides altogether?', 'Minka zīmē trijstūri un sešstūri. Cik malu pavisam?', 'Минка рисует треугольник и шестиугольник. Сколько всего сторон?'), { review: id(3) }),
      corners(['sq', 'pent'], q('Anna has two stickers. How many corners altogether?', 'Annai ir divas uzlīmes. Cik stūru pavisam?', 'У Анны две наклейки. Сколько всего углов?')),
      corners(['tri', 'tri', 'tri'], q('Anna draws three triangles. How many corners altogether?', 'Anna zīmē trīs trijstūrus. Cik stūru pavisam?', 'Анна рисует три треугольника. Сколько всего углов?')),
      corners(['sq', 'sq', 'pent'], q('Max has three shapes. How many corners altogether?', 'Maksam ir trīs figūras. Cik stūru pavisam?', 'У Макса три фигуры. Сколько всего углов?')),
      corners(['tri', 'hex'], q('The cat taps two shapes. How many corners altogether?', 'Kaķis pieskaras divām figūrām. Cik stūru pavisam?', 'Кот трогает две фигуры. Сколько всего углов?')),
      sides(['tri', 'tri', 'pent'], q('How many sides do these three shapes have in all?', 'Cik malu kopā ir šīm trim figūrām?', 'Сколько всего сторон у этих трёх фигур?'), { review: id(3) }),
    ],
    daily: daily.points,
  },
  [id(5)]: {
    title: q('One hop', 'Viens lēciens', 'Один прыжок'),
    description: q('Move one square left, right, up or down.', 'Ej vienu lauciņu pa kreisi, pa labi, augšup vai lejup.', 'Шагни на клетку влево, вправо, вверх или вниз.'),
    challenge: { title: q('Catch the mouse', 'Noķer peli', 'Поймай мышку'), description: q('Follow one quick hop.', 'Seko vienam ātram lēcienam.', 'Проследи за одним быстрым прыжком.') },
    hint: HINT.hop,
    puzzles: [
      hop(MOUSE, 3, [2, 1], 1, 0),
      hop(MAT, 3, [2, 3], -1, 0),
      hop(BALL, 3, [1, 2], 0, 1),
      hop(BUG, 3, [3, 2], 0, -1),
      corners(['tri', 'sq', 'tri'], q('Anna has three shapes. How many corners altogether?', 'Annai ir trīs figūras. Cik stūru pavisam?', 'У Анны три фигуры. Сколько всего углов?'), { review: id(4), steps: 2 }),
      hop(CAT, 3, [1, 1], 1, 0, { claim: false }),
      hop(ANNA, 3, [2, 2], 0, 1),
      hop(MOUSE, 3, [3, 3], -1, 0),
      hop(BALL, 3, [3, 1], 0, -1),
      corners(['pent', 'sq'], q('Max has a pentagon and a square. How many corners altogether?', 'Maksam ir piecstūris un kvadrāts. Cik stūru pavisam?', 'У Макса пятиугольник и квадрат. Сколько всего углов?'), { review: id(4) }),
    ],
    daily: daily.hop,
  },
  [id(6)]: {
    title: q('Longer hops', 'Garāki lēcieni', 'Дальние прыжки'),
    description: q('Move two or three squares one way.', 'Ej divus vai trīs lauciņus vienā virzienā.', 'Пройди две или три клетки в одну сторону.'),
    challenge: { title: q('The big leap', 'Lielais lēciens', 'Большой скачок'), description: q('Count three squares carefully.', 'Uzmanīgi saskaiti trīs lauciņus.', 'Внимательно отсчитай три клетки.') },
    hint: HINT.long,
    puzzles: [
      hop(MOUSE, 3, [2, 1], 2, 0),
      hop(BALL, 3, [1, 3], 0, 2),
      hop(MAT, 3, [3, 3], -2, 0),
      hop(CAT, 3, [3, 2], 0, -1, { review: id(5) }),
      hop(BUG, 4, [4, 2], 0, -2),
      hop(ANNA, 4, [2, 1], 3, 0, { claim: false }),
      hop(MAX, 4, [1, 3], 0, 3),
      hop(MOUSE, 4, [3, 4], -3, 0),
      hop(BALL, 4, [4, 1], 0, -3),
      hop(MAT, 4, [2, 3], -1, 0, { review: id(5) }),
    ],
    daily: daily.long,
  },
  [id(7)]: {
    title: q('Two ways', 'Divi virzieni', 'Две стороны'),
    description: q('Go one way, then turn and go another.', 'Ej vienā virzienā, tad pagriezies un ej citā.', 'Пройди в одну сторону, потом в другую.'),
    challenge: { title: q('Around the corner', 'Ap stūri', 'За угол'), description: q('A long walk with one turn.', 'Garš ceļš ar vienu pagriezienu.', 'Длинный путь с одним поворотом.') },
    hint: HINT.turnTwo,
    puzzles: [
      hop(MOUSE, 3, [1, 1], 1, 1),
      hop(CAT, 3, [3, 1], 1, -1),
      hop(BALL, 3, [1, 3], -1, 1),
      hop(BUG, 4, [1, 1], 2, 1),
      hop(MAT, 4, [2, 1], 3, 0, { review: id(6) }),
      hop(BALL, 4, [4, 4], -2, -1, { claim: true }),
      hop(MAX, 4, [1, 2], 2, 2),
      hop(MOUSE, 4, [1, 1], 3, 2),
      hop(CAT, 4, [4, 3], -2, -2),
      hop(BUG, 4, [3, 2], 0, -2, { review: id(6) }),
    ],
    daily: daily.turnTwo,
  },
  [id(8)]: {
    title: q('Mirror twins', 'Spoguļa dvīņi', 'Зеркальные двойники'),
    description: q('Find the twin on the other side of the mirror.', 'Atrodi dvīni spoguļa otrā pusē.', 'Найди двойника по другую сторону зеркала.'),
    challenge: { title: q('Quick twin', 'Ātrais dvīnis', 'Быстрый двойник'), description: q('Find one more mirror twin.', 'Atrodi vēl vienu dvīni.', 'Найди ещё одного двойника.') },
    hint: HINT.twin,
    puzzles: [
      twin('mouse', 4, [1, 2]),
      twin('ball', 4, [2, 3]),
      twin('mat', 4, [3, 2]),
      twin('bug', 4, [4, 3]),
      hop(MOUSE, 4, [2, 1], 2, 1, { review: id(7) }),
      twin('star', 4, [2, 2], { claim: false }),
      twin('paw', 4, [3, 3]),
      twin('flower', 4, [1, 3]),
      twin('fish', 4, [4, 2]),
      hop(BALL, 4, [4, 4], -1, -2, { review: id(7) }),
    ],
    daily: daily.twin,
  },
  [id(9)]: {
    title: q('Twins far away', 'Tālie dvīņi', 'Далёкие двойники'),
    description: q('Mirror a mark that stands away from the line.', 'Atspoguļo zīmi, kas stāv tālāk no līnijas.', 'Отрази метку, которая стоит дальше от линии.'),
    challenge: { title: q('The far corner', 'Tālais stūris', 'Дальний уголок'), description: q('Mirror from one edge to the other.', 'Atspoguļo no vienas malas uz otru.', 'Отрази от одного края до другого.') },
    hint: HINT.far,
    puzzles: [
      twin('mouse', 4, [3, 1]),
      twin('ball', 4, [2, 4]),
      twin('mat', 4, [1, 1]),
      twin('bug', 6, [3, 2], { steps: 2 }),
      twin('star', 4, [3, 2], { review: id(8), steps: 2 }),
      twin('paw', 6, [4, 5], { claim: true, steps: 2 }),
      twin('flower', 6, [2, 1], { steps: 2 }),
      twin('fish', 6, [5, 6], { steps: 2 }),
      twin('mouse', 6, [6, 2], { steps: 2 }),
      twin('ball', 4, [4, 2], { review: id(8) }),
    ],
    daily: daily.far,
  },
  [id(10)]: {
    title: q('Minka’s mix-ups', 'Minkas kļūdiņas', 'Минкины путаницы'),
    description: q('Hops and mirrors together. Watch for slips.', 'Lēcieni un spoguļi kopā. Pamani kļūdas.', 'Прыжки и зеркала вместе. Замечай ошибки.'),
    challenge: { title: q('Put it right', 'Salabo to', 'Исправь это'), description: q('Take one last careful walk.', 'Vēl viens uzmanīgs gājiens.', 'Пройди ещё один путь внимательно.') },
    hint: HINT.mixed,
    puzzles: [
      withToken(move(4, [2, 2], 2, 0, long => q(`Minka’s ball went left. Roll it ${long.en}. Where is it?`, `Minkas bumba aizripoja pa kreisi. Ripini ${long.lv}. Kur?`, `Мячик Минки укатился влево. Прокати его ${long.ru}. Где он?`), { easy: true }), 'ball'),
      withToken(mirror(4, [3, 1], 'vertical', () => q('Minka forgot the mirror. Where is the cookie’s twin?', 'Minka aizmirsa spoguli. Kur ir cepuma dvīnis?', 'Минка забыла про зеркало. Где двойник печенья?'), { easy: true, steps: 2 }), 'cookie'),
      hop(MAT, 4, [1, 4], -2, 1),
      twin('mat', 6, [2, 2], { steps: 2 }),
      twin('bug', 6, [6, 1], { review: id(9), steps: 2 }),
      hop(CAT, 4, [3, 1], 2, -2, { claim: false, jq: (long, hops) => q(`The cat goes ${hops.en}. Is it on A?`, `Kaķis iet: ${hops.lv}. Vai A der?`, `Кот идёт ${hops.ru}. Это клетка A?`) }),
      twin('star', 6, [4, 6], { steps: 2 }),
      withToken(move(4, [1, 1], 3, 2, (long, hops) => q(`Minka’s mouse goes ${hops.en}. Where does it land?`, `Minkas pele iet ${hops.lv}. Kur nonāk?`, `Мышка Минки идёт ${hops.ru}. Куда попадёт?`), { easy: true }), 'mouse'),
      hop(MOUSE, 4, [4, 4], -3, -1),
      twin('paw', 6, [1, 5], { review: id(9), claim: true, steps: 2 }),
    ],
    daily: daily.mixed,
  },
};
