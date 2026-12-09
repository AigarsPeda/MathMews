import { W, folds, move, moveBack, moves, mirror, turn, turnBack, half, twoMirrors, pick, more } from './spatial-makers.mjs';

/**
 * Hard spatial path (ages 10–12): symmetry of regular shapes, adding symmetry, mirrors on both axes, turns of
 * three quarters and anticlockwise, long moves, undoing a move, telling a mirror from a half turn, planning
 * short cuts, and a mixed challenge.
 */
const id = n => `hard-spatial-lesson-${n}`;
const q = (en, lv, ru) => W(en, lv, ru);

const HINT = {
  regular: q('A regular shape has equal sides and equal corners. Try an equal-sided triangle: each fold starts at a corner. Then count how many starting places there are.',
    'Regulārai figūrai visas malas un leņķi ir vienādi. Pamēģini ar vienādmalu trijstūri: katrs locījums sākas stūrī. Tad saskaiti, cik šādu vietu ir.',
    'У правильной фигуры равны все стороны и углы. Возьми равносторонний треугольник: каждый сгиб начинается в углу. Посчитай, сколько таких мест.'),
  sum: q('Find the lines of one shape at a time. A rectangle is a special case: its corner-to-corner folds do not match. Add the results.',
    'Atrodi asis vienai figūrai pēc otras. Taisnstūris ir īpašs: locījumi no stūra uz stūri tam nesakrīt. Rezultātus saskaiti.',
    'Находи оси по одной фигуре. Прямоугольник особый: сгибы из угла в угол у него не совпадают. Результаты сложи.'),
  mirrors: q('Name the line first. A vertical line changes only the column, a horizontal line only the row. Keep the same distance from the line.',
    'Vispirms nosaki līniju. Vertikālā maina tikai kolonnu, horizontālā tikai rindu. Attālums līdz līnijai paliek tāds pats.',
    'Сначала определи линию. Вертикальная меняет только столбец, горизонтальная — только строку. Расстояние до линии сохраняется.'),
  three: q('Take one quarter-turn at a time and mark each stop. Or notice a shortcut: after four quarter-turns everything is back where it began.',
    'Veic pa vienam ceturtdaļpagriezienam un atzīmē katru pieturu. Vai arī ievēro īsceļu: pēc četriem ceturtdaļpagriezieniem viss ir atpakaļ.',
    'Делай по одной четверти оборота и отмечай остановки. Или заметь короткий путь: после четырёх четвертей всё возвращается на место.'),
  anti: q('Anticlockwise runs against the clock hand: the top goes to the left side. Practise with a pencil on top of a book before you answer.',
    'Pretēji pulksteņrādītājam nozīmē: augša aiziet pa kreisi. Pirms atbildi, pagriez zīmuli uz grāmatas.',
    'Против часовой стрелки означает: верх уходит влево. Прежде чем ответить, покрути карандаш на книге.'),
  long: q('Split the journey: all the sideways steps first, then all the up or down steps. Check that you never count the starting square.',
    'Sadali ceļu: vispirms visi soļi uz sāniem, tad visi augšup vai lejup. Sākuma lauciņu neskaiti.',
    'Раздели путь: сначала все шаги в сторону, потом все вверх или вниз. Начальную клетку не считай.'),
  undo: q('To undo a move, do its opposite: right becomes left, up becomes down, clockwise becomes anticlockwise. A mirror undoes itself.',
    'Lai atceltu gājienu, dari pretējo: pa labi kļūst pa kreisi, augšup kļūst lejup, griešanās virziens apgriežas. Spogulis atceļ pats sevi.',
    'Чтобы отменить ход, делай обратное: вместо вправо — влево, вместо вверх — вниз, вместо по часовой — против часовой. Зеркало отменяет само себя.'),
  compare: q('A mirror changes only one of row or column. A half turn changes both. Ask which one the question wants before you move.',
    'Spogulis maina tikai rindu vai tikai kolonnu. Pusapgrieziens maina abas. Pirms gājiena noskaidro, kurš prasīts.',
    'Зеркало меняет только строку или только столбец. Пол-оборота меняет и то, и другое. Сначала выясни, что нужно.'),
  plan: q('Look for a shortcut. Four quarter-turns change nothing, and opposite moves cancel each other. Simplify first, then move.',
    'Meklē īsceļu. Četri ceturtdaļpagriezieni neko nemaina, un pretēji gājieni atceļ viens otru. Vispirms vienkāršo, tad ej.',
    'Ищи короткий путь. Четыре четверти оборота ничего не меняют, а встречные ходы отменяют друг друга. Сначала упрости, потом двигайся.'),
  mixed: q('Decide what kind of task it is: counting lines, moving, mirroring, turning or going back. Then use that method one step at a time.',
    'Izdomā, kāds ir uzdevums: asu skaitīšana, bīdīšana, spogulis, pagrieziens vai ceļš atpakaļ. Tad pielieto to soli pa solim.',
    'Определи вид задания: счёт осей, сдвиг, зеркало, поворот или путь назад. Затем действуй этим способом по шагам.'),
};

// ---------- symmetry ----------
const LINES = q('Max cuts out this regular shape. How many lines of symmetry does it have?', 'Makss izgriež šo regulāro figūru. Cik simetrijas asu tai ir?', 'Макс вырезает эту правильную фигуру. Сколько у неё осей симметрии?');
const ALL = q('Anna’s tile set has these shapes. How many lines of symmetry do they have altogether?', 'Annas flīžu komplektā ir šīs figūras. Cik simetrijas asu tām ir kopā?', 'В наборе плиток Анны есть эти фигуры. Сколько осей симметрии у них вместе?');

// ---------- mirrors ----------
const refl = {
  plain: l => q(`Reflect the arrow in the ${l.en}. Where does it land?`, `Atspoguļo bultu pret ${l.lv}. Kur tā nonāk?`, `Отрази стрелку относительно ${l.ru}. Куда она попадёт?`),
  anna: l => q(`Anna designs a pattern and reflects the arrow in the ${l.en}. Where does it land?`, `Anna zīmē rakstu un atspoguļo bultu pret ${l.lv}. Kur tā nonāk?`, `Анна рисует узор и отражает стрелку относительно ${l.ru}. Куда она попадёт?`),
  max: l => q(`Max flips a tile across the ${l.en}. Where is the arrow then?`, `Makss atspoguļo flīzi pret ${l.lv}. Kur tad ir bulta?`, `Макс отражает плитку относительно ${l.ru}. Где будет стрелка?`),
  cat: l => q(`The cat wants the arrow’s reflection in the ${l.en}. Where is it?`, `Kaķis grib atrast bultas atspulgu pret ${l.lv}. Kur tas ir?`, `Кот хочет найти отражение стрелки относительно ${l.ru}. Где оно?`),
  claim: l => q(`Reflect the arrow in the ${l.en}. Is A its image?`, `Atspoguļo bultu pret ${l.lv}. Vai A ir tās atspulgs?`, `Отрази стрелку относительно ${l.ru}. Отражение окажется в A?`),
};
const flip = (axis, words, at, o = {}) => mirror(o.size ?? 6, at, axis, refl[words], { jq: refl.claim, steps: 2, ...o });

// ---------- turns ----------
const spun = {
  plain: p => q(`Turn the arrow ${p.en} about the centre. Where does it land?`, `Pagriez bultu ap centru ${p.lv}. Kur tā nonāk?`, `Поверни стрелку вокруг центра ${p.ru}. Куда она попадёт?`),
  game: p => q(`Max rotates the board ${p.en}. Where is the arrow?`, `Makss pagriež laukumu ${p.lv}. Kur ir bulta?`, `Макс поворачивает поле ${p.ru}. Где стрелка?`),
  anna: p => q(`Anna turns the dial ${p.en}. Where is the arrow now?`, `Anna pagriež disku ${p.lv}. Kur tagad ir bulta?`, `Анна крутит диск ${p.ru}. Где теперь стрелка?`),
  cat: p => q(`The cat spins the wheel ${p.en}. Where does the arrow stop?`, `Kaķis pagriež ratu ${p.lv}. Kur apstājas bulta?`, `Кот крутит колесо ${p.ru}. Где остановится стрелка?`),
  claim: p => q(`Turn the arrow ${p.en}. Is A where it lands?`, `Pagriez bultu ${p.lv}. Vai A ir jaunā vieta?`, `Поверни стрелку ${p.ru}. Стрелка попадёт в A?`),
};
const spin = (words, size, at, turns, cw, o = {}) => turn(size, at, turns, cw, spun[words], { jq: spun.claim, steps: 2, ...o });
const halved = {
  plain: w => q(`Give the arrow a half turn ${w.en}. Where does it land?`, `Pagriez bultu par pusapgriezienu ${w.lv}. Kur tā nonāk?`, `Поверни стрелку на пол-оборота ${w.ru}. Куда она попадёт?`),
  game: w => q(`Max makes a half turn ${w.en}. This is not a mirror. Where is the arrow?`, `Makss veic pusapgriezienu ${w.lv}. Tas nav spogulis. Kur ir bulta?`, `Макс делает пол-оборота ${w.ru}. Это не зеркало. Где стрелка?`),
  anna: w => q(`Anna turns her card half way round ${w.en}. Where is the arrow now?`, `Anna pagriež kartīti par pusapgriezienu ${w.lv}. Kur tagad ir bulta?`, `Анна поворачивает карточку на пол-оборота ${w.ru}. Где теперь стрелка?`),
  claim: w => q(`Make a half turn ${w.en}. Is A where the arrow lands?`, `Veic pusapgriezienu ${w.lv}. Vai A ir bultas jaunā vieta?`, `Сделай пол-оборота ${w.ru}. Стрелка попадёт в A?`),
};
const flipHalf = (words, at, cw, o = {}) => half(6, at, cw, halved[words], { jq: halved.claim, steps: 2, ...o });

// ---------- moves ----------
const slide = {
  plain: p => q(`Move the arrow ${p.en}. Where does it stop?`, `Pārvieto bultu ${p.lv}. Kur tā apstājas?`, `Передвинь стрелку ${p.ru}. Где она остановится?`),
  cat: p => q(`The arrow is the cat. It sneaks ${p.en} across the floor. Where does it stop?`, `Bultiņa ir kaķis. Tas pa grīdu pielavās ${p.lv}. Kur tas apstājas?`, `Стрелка показывает кота. Он крадётся по полу ${p.ru}. Где он остановится?`),
  drone: p => q(`Max flies a drone ${p.en}. Where does it hover?`, `Makss aizlaiž dronu ${p.lv}. Kur tas apstājas?`, `Макс запускает дрон ${p.ru}. Где он зависнет?`),
  robot: p => q(`Anna’s robot rolls ${p.en}. Which square is it on?`, `Annas robots aizripo ${p.lv}. Kurā lauciņā tas nonāk?`, `Робот Анны едет ${p.ru}. В какой клетке он окажется?`),
  claim: p => q(`Move the arrow ${p.en}. Is A where it ends?`, `Pārvieto bultu ${p.lv}. Vai A ir gala vieta?`, `Передвинь стрелку ${p.ru}. Путь заканчивается в A?`),
};
const go = (words, at, dx, dy, o = {}) => move(6, at, dx, dy, slide[words], { jq: slide.claim, steps: 2, ...o });

// ---------- the way back ----------
const came = {
  cat: p => q(`The cat moved ${p.en} and now sits on the arrow. Where did it start?`, `Kaķis pārvietojās ${p.lv} un tagad sēž uz bultas. Kur tas sāka?`, `Кот сдвинулся ${p.ru} и теперь сидит на стрелке. Где он начал?`),
  robot: p => q(`Anna’s robot went ${p.en} to reach the arrow. Where did it start?`, `Annas robots nobrauca ${p.lv} līdz bultai. No kurienes tas sāka?`, `Робот Анны проехал ${p.ru} и встал на стрелку. Откуда он стартовал?`),
  drone: p => q(`Max’s drone flew ${p.en} and landed on the arrow. Where did it take off?`, `Maksa drons nolidoja ${p.lv} un nolaidās uz bultas. Kur tas pacēlās?`, `Дрон Макса пролетел ${p.ru} и сел на стрелку. Откуда он взлетел?`),
  claim: p => q(`A move of ${p.en} ended on the arrow. Is A the start?`, `Gājiens beidzās uz bultas. Tas bija ${p.lv}. Vai A ir sākums?`, `Ход ${p.ru} закончился на стрелке. Ход начался в A?`),
};
const back = (words, at, dx, dy, o = {}) => moveBack(6, at, dx, dy, came[words], { jq: p => q(`The arrow moved ${p.en} to get here. Is A the start?`, `Lai nonāktu šeit, bulta pārvietojās ${p.lv}. Vai A ir sākums?`, `Чтобы попасть сюда, стрелка прошла ${p.ru}. Ход начался в A?`), ...o });
const turned = {
  game: p => q(`Max turned the board ${p.en}, and the arrow stopped here. Where was it before?`, `Makss pagrieza laukumu ${p.lv}, un bulta apstājās šeit. Kur tā bija iepriekš?`, `Макс повернул поле ${p.ru}, и стрелка встала здесь. Где она была раньше?`),
  anna: p => q(`After Anna turned the dial ${p.en}, the arrow stopped here. Where was it before?`, `Anna pagrieza disku ${p.lv}, un bulta apstājās šeit. Kur tā bija iepriekš?`, `Анна повернула диск ${p.ru}, и стрелка встала здесь. Где она была раньше?`),
};
const turnedAsk = p => q(`The arrow got here by turning ${p.en}. Did it start at A?`, `Bulta nonāca šeit, pagriežoties ${p.lv}. Vai tā sāka punktā A?`, `Стрелка попала сюда, повернувшись ${p.ru}. Она начинала в A?`);
const unturn = (words, at, turns, wentCw, o = {}) => turnBack(6, at, turns, wentCw, turned[words], { jq: turnedAsk, ...o });
const unmirror = (axis, at, o = {}) => mirror(6, at, axis, l => q(`Max mirrored his arrow in the ${l.en}, and this is the image. Where was the original?`,
  `Makss atspoguļoja savu bultu pret ${l.lv}, un šis ir atspulgs. Kur bija oriģināls?`,
  `Макс отразил свою стрелку относительно ${l.ru}, и это её отражение. Где был оригинал?`), { steps: 2, jq: l => q(`The arrow is a reflection in the ${l.en}. Was the original at A?`, `Bulta ir atspulgs pret ${l.lv}. Vai oriģināls bija A?`, `Стрелка — это отражение относительно ${l.ru}. Оригинал был в A?`),
    exp: undefined, ...o });

// ---------- shortcuts ----------
const BOTH = q('Anna mirrors the arrow left to right, then top to bottom. Where does it end?', 'Anna atspoguļo bultu pret vertikālo, tad pret horizontālo līniju. Kur tā nonāk?', 'Анна отражает стрелку слева направо, а потом сверху вниз. Где она окажется?');
const BOTH_ASK = q('Mirror the arrow left to right, then top to bottom. Is A where it ends?',
  'Atspoguļo bultu pret vertikālo līniju, tad pret horizontālo. Vai tā nonāk punktā A?',
  'Отрази стрелку слева направо, а потом сверху вниз. Стрелка окажется в A?');
const both = (at, o = {}) => twoMirrors(6, at, () => BOTH, { jq: () => BOTH_ASK, ...o });
const walk = (at, list, o = {}) => moves(6, at, list, (told, short) => q(`Anna’s robot goes ${short.en}. Where does it end?`, `Annas robots iet: ${short.lv}. Kur tas nonāk?`, `Робот Анны идёт: ${short.ru}. Где он окажется?`),
  { jq: (told, short) => q(`The robot goes ${short.en}. Is A the end?`, `Robots iet: ${short.lv}. Vai A ir beigas?`, `Робот идёт: ${short.ru}. Путь заканчивается в A?`), ...o });
// Long turns take turns being worded, so six of them never read alike.
let manyTurn = 0;
const MANY = [
  p => q(`Max turns the board ${p.en}. Where is the arrow?`, `Makss griež laukumu ${p.lv}. Kur ir bulta?`, `Макс крутит поле ${p.ru}. Где стрелка?`),
  p => q(`Anna spins her dial ${p.en}. Where does the arrow land?`, `Anna griež ciparnīcu ${p.lv}. Kur nonāk bulta?`, `Анна крутит циферблат ${p.ru}. Куда попадёт стрелка?`),
  p => q(`Turn the board ${p.en}. Which square holds the arrow?`, `Pagriez laukumu ${p.lv}. Kurā lauciņā ir bulta?`, `Поверни поле ${p.ru}. В какой клетке стрелка?`),
];
const many = (at, turns, cw, o = {}) => turn(6, at, turns, cw, MANY[manyTurn++ % 3], { jq: spun.claim, steps: 3, ...o });
const SAME_END = () => q('Max can turn the dial 3 quarter-turns clockwise, or just 1 anticlockwise. Where does the arrow land?', 'Makss var pagriezt disku par 3 ceturtdaļpagriezieniem pulksteņrādītāja virzienā vai tikai par 1 pretēji. Kur nonāk bulta?', 'Макс может повернуть диск на 3 четверти по часовой стрелке или всего на 1 четверть против часовой стрелки. Где окажется стрелка?');

// ---------- daily reviews ----------
more(refl, 'plain',
  l => q(`Mirror the arrow in the ${l.en}. Which square is its image?`, `Atspoguļo bultu pret ${l.lv}. Kurš lauciņš ir tās atspulgs?`, `Отрази стрелку относительно ${l.ru}. Какая клетка — её отражение?`));
more(refl, 'anna',
  l => q(`Anna checks her pattern for symmetry and reflects the arrow in the ${l.en}. Where does it land?`, `Anna pārbauda rakstu simetrijai un atspoguļo bultu pret ${l.lv}. Kur tā nonāk?`, `Анна проверяет узор на симметрию и отражает стрелку относительно ${l.ru}. Куда она попадёт?`));
more(refl, 'max',
  l => q(`Max prints a tile and flips it over the ${l.en}. Where is the arrow now?`, `Makss izdrukā flīzi un atspoguļo to pret ${l.lv}. Kur tagad ir bulta?`, `Макс печатает плитку и отражает её относительно ${l.ru}. Где теперь стрелка?`));
more(refl, 'cat',
  l => q(`The cat looks for the arrow’s twin in the ${l.en}. Where does it find it?`, `Kaķis meklē bultas atspulgu pret ${l.lv}. Kur tas to atrod?`, `Кот ищет двойника стрелки относительно ${l.ru}. Где он его найдёт?`));
more(spun, 'plain',
  p => q(`Rotate the arrow ${p.en} about the centre. Which square does it reach?`, `Pagriez bultu ap centru ${p.lv}. Kuru lauciņu tā sasniedz?`, `Поверни стрелку вокруг центра ${p.ru}. В какую клетку она попадёт?`));
more(spun, 'game',
  p => q(`Max rotates the board ${p.en}. Which square is the arrow in now?`, `Makss pagriež laukumu ${p.lv}. Kurā lauciņā tagad ir bulta?`, `Макс поворачивает поле ${p.ru}. В какой клетке теперь стрелка?`));
more(spun, 'anna',
  p => q(`Anna turns the dial ${p.en}. Where does the arrow end up?`, `Anna pagriež disku ${p.lv}. Kur nonāk bulta?`, `Анна крутит диск ${p.ru}. Где окажется стрелка?`));
more(spun, 'cat',
  p => q(`The cat spins the wheel ${p.en}. Which square is the arrow on?`, `Kaķis pagriež ratu ${p.lv}. Kurā lauciņā ir bulta?`, `Кот крутит колесо ${p.ru}. В какой клетке стрелка?`));
more(halved, 'game',
  w => q(`Max spins the board half way round, ${w.en}. Which square is the arrow in?`, `Makss pagriež laukumu par pusapgriezienu ${w.lv}. Kurā lauciņā ir bulta?`, `Макс поворачивает поле на пол-оборота ${w.ru}. В какой клетке стрелка?`));
more(halved, 'anna',
  w => q(`Anna turns her card a half turn ${w.en}. Where is the arrow now?`, `Anna pagriež kartīti par pusapgriezienu ${w.lv}. Kur tagad ir bulta?`, `Анна поворачивает карточку на пол-оборота ${w.ru}. Где теперь стрелка?`));
more(slide, 'plain',
  p => q(`Slide the arrow ${p.en}. Which square does it reach?`, `Pabīdi bultu ${p.lv}. Kuru lauciņu tā sasniedz?`, `Сдвинь стрелку ${p.ru}. В какую клетку она попадёт?`));
more(slide, 'cat',
  p => q(`The arrow is the cat. It sneaks ${p.en} along the hallway. Which square does it reach?`, `Bultiņa ir kaķis. Tas pa gaiteni pielavās ${p.lv}. Kuru lauciņu tas sasniedz?`, `Стрелка показывает кота. Он крадётся по коридору ${p.ru}. В какую клетку он попадёт?`));
more(slide, 'drone',
  p => q(`Max steers his drone ${p.en}. Which square does it hover over?`, `Makss vada dronu ${p.lv}. Virs kura lauciņa tas karājas?`, `Макс ведёт дрон ${p.ru}. Над какой клеткой он зависнет?`));
more(slide, 'robot',
  p => q(`Anna’s robot drives ${p.en}. Which square does it stop on?`, `Annas robots brauc ${p.lv}. Kurā lauciņā tas apstājas?`, `Робот Анны едет ${p.ru}. В какой клетке он остановится?`));
more(came, 'cat',
  p => q(`The cat sneaked ${p.en} and now sits on the arrow. Which square did it start on?`, `Kaķis pielavojās ${p.lv} un tagad sēž uz bultas. No kura lauciņa tas sāka?`, `Кот подкрался ${p.ru} и теперь сидит на стрелке. С какой клетки он начал?`));
more(came, 'robot',
  p => q(`Anna’s robot drove ${p.en} and stopped on the arrow. Where did it set off?`, `Annas robots nobrauca ${p.lv} un apstājās uz bultas. No kurienes tas devās?`, `Робот Анны проехал ${p.ru} и остановился на стрелке. Откуда он выехал?`));
more(came, 'drone',
  p => q(`Max’s drone flew ${p.en} and hovers over the arrow. Where did it set off?`, `Maksa drons nolidoja ${p.lv} un karājas virs bultas. No kurienes tas pacēlās?`, `Дрон Макса пролетел ${p.ru} и завис над стрелкой. Откуда он взлетел?`));

const AT6 = [[1, 2], [2, 5], [5, 1], [6, 4], [1, 5], [4, 6], [2, 1], [6, 2], [1, 1], [5, 5], [3, 6], [6, 3]];
const MOVES = [[3, 2], [-4, 3], [2, -4], [-3, -2], [5, 1], [-5, 4], [4, -3], [-2, -5], [1, 4], [-3, 5], [4, -2], [-5, -3]];
const fitted = i => {
  const [dx, dy] = pick(MOVES, i);
  const col = dx > 0 ? 1 + i % (6 - dx) : 6 - i % (6 + dx), row = dy > 0 ? 1 + (i * 2) % (6 - dy) : 6 - (i * 2) % (6 + dy);
  return [[row, col], dx, dy];
};
const WORDS = ['plain', 'anna', 'max', 'cat'];
const SPIN = ['plain', 'game', 'anna', 'cat'];
const daily = {
  regular: i => folds([pick(['tri', 'sq', 'pent', 'hex', 'hept', 'oct', 'nona', 'deca', 'dodeca'], i)], i < 9 ? LINES : q('Every side and angle is equal. How many mirror lines?', 'Visas malas un leņķi vienādi. Cik simetrijas asu?', 'Все стороны и углы равны. Сколько осей симметрии?')),
  sum: i => folds(pick([['tri', 'sq'], ['pent', 'hex'], ['oct', 'sq'], ['hept', 'tri'], ['sq', 'nona'], ['hex', 'hex'], ['deca', 'pent'], ['tri', 'oct', 'sq'], ['pent', 'sq', 'tri'], ['dodeca', 'tri'], ['hex', 'hept'], ['oct', 'oct']], i), ALL),
  mirrors: i => flip(i % 2 ? 'horizontal' : 'vertical', pick(WORDS, i), pick(AT6, i)),
  three: i => spin(pick(SPIN, i), 6, pick(AT6, i), 3, true),
  anti: i => spin(pick(SPIN, i), 6, pick(AT6, i), 1 + (i % 3 === 2 ? 2 : 0), false),
  long: i => { const [at, dx, dy] = fitted(i); return go(pick(['plain', 'cat', 'drone', 'robot'], i), at, dx, dy); },
  undo: i => { const [at, dx, dy] = fitted(i + 4); const end = [at[0] + dy, at[1] + dx]; return back(pick(['cat', 'robot', 'drone'], i), end, dx, dy); },
  compare: i => i % 2 ? flipHalf(pick(['plain', 'game', 'anna'], i), pick(AT6, i), i % 4 === 1) : flip(i % 4 ? 'horizontal' : 'vertical', pick(WORDS, i), pick(AT6, i)),
  plan: i => many(pick(AT6, i), 5 + i % 3, i % 2 === 0),
  mixed: i => [daily.sum, daily.mirrors, daily.undo, daily.anti][i % 4](i),
};

export const HARD_SPATIAL = {
  [id(1)]: {
    title: q('Regular shapes', 'Regulāras figūras', 'Правильные фигуры'),
    description: q('A regular shape has as many mirror lines as sides.', 'Regulārai figūrai simetrijas asu ir tikpat, cik malu.', 'У правильной фигуры осей симметрии столько же, сколько сторон.'),
    challenge: { title: q('Ten sides', 'Desmit malas', 'Десять сторон'), description: q('Apply the pattern to a many-sided shape.', 'Pielieto likumību figūrai ar daudzām malām.', 'Примени закономерность к фигуре со множеством сторон.') },
    hint: HINT.regular,
    puzzles: [
      folds(['tri'], q('Anna cuts an equal-sided triangle out of card. How many lines of symmetry does it have?', 'Anna no kartona izgriež vienādmalu trijstūri. Cik simetrijas asu tam ir?', 'Анна вырезает из картона равносторонний треугольник. Сколько у него осей симметрии?')),
      folds(['sq'], q('The cat’s cushion is a square. Count its lines of symmetry.', 'Kaķa spilvens ir kvadrāts. Saskaiti tā simetrijas asis.', 'Подушка кота — квадрат. Посчитай её оси симметрии.')),
      folds(['pent'], LINES),
      folds(['hex'], q('Anna draws a regular hexagon. How many different mirror lines can she draw on it?', 'Anna uzzīmē regulāru sešstūri. Cik dažādu simetrijas asu viņa tajā var novilkt?', 'Анна рисует правильный шестиугольник. Сколько разных осей симметрии она может на нём провести?')),
      folds(['hept'], q('Anna’s window has seven equal sides. How many mirror lines?', 'Annas logam ir septiņas vienādas malas. Cik simetrijas asu?', 'У окна Анны семь равных сторон. Сколько осей симметрии?')),
      folds(['oct'], q('This stop sign is a regular octagon. How many lines of symmetry does it have?', 'Šī apstāšanās zīme ir regulārs astoņstūris. Cik simetrijas asu tai ir?', 'Этот знак «Стоп» — правильный восьмиугольник. Сколько у него осей симметрии?'), { steps: 2 }),
      folds(['nona'], q('Max draws a regular shape with nine sides. Count its mirror lines.', 'Makss zīmē regulāru deviņstūri. Saskaiti simetrijas asis.', 'Макс рисует правильный девятиугольник. Посчитай оси симметрии.'), { steps: 2 }),
      folds(['deca'], q('The cat’s clock face is a regular decagon. How many mirror lines?', 'Kaķa pulkstenis ir regulārs desmitstūris. Cik simetrijas asu?', 'Циферблат кота — правильный десятиугольник. Сколько осей симметрии?'), { steps: 2 }),
      folds(['pent'], q('Max’s badge is a regular pentagon. How many mirror lines?', 'Maksa nozīmīte ir regulārs piecstūris. Cik simetrijas asu?', 'Значок Макса — правильный пятиугольник. Сколько осей симметрии?'), { steps: 2 }),
      folds(['hex'], q('A honey cell is a regular hexagon. How many mirror lines?', 'Medus šūna ir regulārs sešstūris. Cik simetrijas asu?', 'Медовая ячейка — правильный шестиугольник. Сколько осей симметрии?'), { claim: true }),
    ],
    daily: daily.regular,
  },
  [id(2)]: {
    title: q('Symmetry totals', 'Simetrijas asis kopā', 'Сумма осей симметрии'),
    description: q('Compare shapes and add their lines of symmetry.', 'Salīdzini figūras un saskaiti to simetrijas asis.', 'Сравнивай фигуры и складывай их оси симметрии.'),
    challenge: { title: q('Big collection', 'Liela kolekcija', 'Большая коллекция'), description: q('Add the lines of three large shapes.', 'Saskaiti trīs lielu figūru asis.', 'Сложи оси трёх больших фигур.') },
    hint: HINT.sum,
    puzzles: [
      folds(['tri', 'sq'], ALL),
      folds(['rect'], q('Max draws a rectangle that is not a square. How many lines of symmetry does it have?', 'Makss uzzīmē taisnstūri, kas nav kvadrāts. Cik simetrijas asu tam ir?', 'Макс рисует прямоугольник, но не квадрат. Сколько у него осей симметрии?'), { steps: 2 }),
      folds(['pent', 'hex'], q('Anna cuts a regular pentagon and a regular hexagon from card. How many mirror lines do they have together?', 'Anna no kartona izgriež regulāru piecstūri un regulāru sešstūri. Cik simetrijas asu tiem ir kopā?', 'Анна вырезает из картона правильный пятиугольник и правильный шестиугольник. Сколько у них осей симметрии вместе?')),
      folds(['oct', 'sq'], q('Anna compares two tiles. How many mirror lines together?', 'Anna salīdzina divas flīzes. Cik simetrijas asu tām kopā?', 'Анна сравнивает две плитки. Сколько у них осей симметрии вместе?')),
      folds(['hept'], q('The cat sits on a tile shaped like a regular heptagon. How many lines of symmetry does the tile have?', 'Kaķis sēž uz flīzes regulāra septiņstūra formā. Cik simetrijas asu ir flīzei?', 'Кот сидит на плитке в форме правильного семиугольника. Сколько осей симметрии у плитки?'), { review: id(1) }),
      folds(['rect'], q('Count the lines of symmetry of this rectangle.', 'Saskaiti šī taisnstūra simetrijas asis.', 'Посчитай оси симметрии этого прямоугольника.'), { claim: false, steps: 2, wrong: [4, 1] }),
      folds(['tri', 'pent', 'hex'], q('Anna lines up three regular shapes. How many mirror lines do they have altogether?', 'Anna sakārto rindā trīs regulāras figūras. Cik simetrijas asu tām ir kopā?', 'Анна выкладывает в ряд три правильные фигуры. Сколько осей симметрии у них всего?')),
      folds(['oct', 'nona', 'dodeca'], q('Max counts the mirror lines of three big shapes. What is the total?', 'Makss skaita triju lielu figūru simetrijas asis. Cik to ir kopā?', 'Макс считает оси симметрии трёх больших фигур. Сколько их всего?')),
      folds(['deca', 'tri'], q('Anna cuts out a regular decagon and a regular triangle. Add their mirror lines.', 'Anna izgriež regulāru desmitstūri un regulāru trijstūri. Saskaiti to simetrijas asis.', 'Анна вырезает правильный десятиугольник и правильный треугольник. Сложи их оси симметрии.')),
      folds(['nona'], q('How many mirror lines does a regular nine-sided shape have?', 'Cik simetrijas asu ir regulāram deviņstūrim?', 'Сколько осей симметрии у правильного девятиугольника?'), { review: id(1) }),
    ],
    daily: daily.sum,
  },
  [id(3)]: {
    title: q('Mirrors on a big board', 'Spoguļi lielā laukumā', 'Зеркала на большом поле'),
    description: q('Reflect in vertical and horizontal lines on a 6 by 6 board.', 'Atspoguļo pret vertikālu un horizontālu līniju 6 reiz 6 laukumā.', 'Отражай относительно вертикальной и горизонтальной линии на поле 6 на 6.'),
    challenge: { title: q('From corner to corner', 'No stūra uz stūri', 'Из угла в угол'), description: q('Reflect a mark from the very corner.', 'Atspoguļo zīmi no paša stūra.', 'Отрази метку из самого угла.') },
    hint: HINT.mirrors,
    puzzles: [
      flip('vertical', 'plain', [2, 3]),
      flip('horizontal', 'anna', [3, 5]),
      flip('vertical', 'max', [5, 2]),
      flip('horizontal', 'cat', [2, 4]),
      folds(['sq', 'hex'], ALL, { review: id(2) }),
      flip('vertical', 'plain', [4, 1], { claim: false }),
      flip('horizontal', 'max', [1, 2]),
      flip('vertical', 'cat', [6, 6]),
      flip('horizontal', 'anna', [6, 1]),
      folds(['pent', 'oct'], q('The cat counts the lines of symmetry of these two regular shapes. What is the total?', 'Kaķis skaita šo divu regulāro figūru simetrijas asis. Cik to ir kopā?', 'Кот считает оси симметрии этих двух правильных фигур. Сколько их всего?'), { review: id(2) }),
    ],
    daily: daily.mirrors,
  },
  [id(4)]: {
    title: q('Three-quarter turns', 'Trīs ceturtdaļu pagriezieni', 'Повороты на три четверти'),
    description: q('Turn three quarters clockwise, one stop at a time.', 'Griez trīs ceturtdaļas pulksteņrādītāja virzienā, pietura pēc pieturas.', 'Поворачивай на три четверти по часовой стрелке, остановка за остановкой.'),
    challenge: { title: q('Almost full circle', 'Gandrīz pilns aplis', 'Почти полный круг'), description: q('Follow a long turn from a corner.', 'Seko garam pagriezienam no stūra.', 'Проследи долгий поворот из угла.') },
    hint: HINT.three,
    puzzles: [
      spin('plain', 5, [1, 2], 3, true),
      spin('game', 5, [2, 4], 3, true),
      spin('anna', 5, [4, 5], 3, true),
      spin('cat', 6, [1, 4], 3, true),
      flip('horizontal', 'anna', [5, 3], { review: id(3) }),
      spin('plain', 6, [5, 1], 3, true, { claim: true }),
      spin('game', 6, [3, 6], 3, true),
      spin('anna', 6, [1, 1], 3, true),
      spin('cat', 6, [6, 2], 3, true),
      flip('vertical', 'max', [2, 6], { review: id(3) }),
    ],
    daily: daily.three,
  },
  [id(5)]: {
    title: q('Anticlockwise', 'Pretēji pulksteņrādītājam', 'Против часовой стрелки'),
    description: q('Turn the other way; one anticlockwise equals three clockwise.', 'Griez pretējā virzienā: viens pretēji ir kā trīs pa pulksteni.', 'Поворачивай в другую сторону: один против равен трём по часовой.'),
    challenge: { title: q('Backwards all the way', 'Atpakaļ līdz galam', 'Всё в обратную сторону'), description: q('Three quarters against the clock.', 'Trīs ceturtdaļas pretēji pulkstenim.', 'Три четверти против часовой стрелки.') },
    hint: HINT.anti,
    puzzles: [
      spin('plain', 5, [1, 3], 1, false, { steps: 2 }),
      spin('game', 5, [2, 5], 1, false),
      spin('anna', 6, [1, 2], 1, false),
      spin('cat', 6, [4, 1], 2, false),
      spin('anna', 6, [2, 5], 3, true, { review: id(4) }),
      spin('game', 6, [5, 6], 2, false, { claim: false }),
      spin('anna', 6, [6, 3], 3, false),
      spin('cat', 6, [1, 6], 3, false),
      spin('anna', 6, [3, 1], 1, false),
      spin('game', 6, [2, 2], 3, true, { review: id(4) }),
    ],
    daily: daily.anti,
  },
  [id(6)]: {
    title: q('Long journeys', 'Garie ceļojumi', 'Длинные путешествия'),
    description: q('Make big moves in two directions on a 6 by 6 board.', 'Veic lielus gājienus divos virzienos 6 reiz 6 laukumā.', 'Делай большие ходы в двух направлениях на поле 6 на 6.'),
    challenge: { title: q('Right across the board', 'Pāri visam laukumam', 'Через всё поле'), description: q('Cross almost the whole board.', 'Šķērso gandrīz visu laukumu.', 'Пересеки почти всё поле.') },
    hint: HINT.long,
    puzzles: [
      go('plain', [1, 2], 2, 2),
      turn(6, [2, 3], 1, false, spun.game, { review: id(5), jq: spun.claim, steps: 2 }),
      go('cat', [5, 1], 3, -2),
      go('drone', [2, 6], -4, 3),
      go('robot', [6, 5], -2, -4),
      go('plain', [1, 6], -5, 4, { claim: false }),
      go('cat', [6, 1], 4, -5),
      go('drone', [1, 1], 5, 5),
      go('robot', [6, 6], -5, -3),
      turn(6, [5, 2], 1, false, spun.anna, { review: id(5), jq: spun.claim }),
    ],
    daily: daily.long,
  },
  [id(7)]: {
    title: q('The way back', 'Ceļš atpakaļ', 'Путь назад'),
    description: q('Undo a move to find where it began.', 'Atcel gājienu un atrodi, kur tas sākās.', 'Отмени ход и найди, где он начался.'),
    challenge: { title: q('Long way home', 'Garais ceļš mājās', 'Долгий путь домой'), description: q('Undo a long two-direction journey.', 'Atcel garu ceļojumu divos virzienos.', 'Отмени долгий путь в двух направлениях.') },
    hint: HINT.undo,
    puzzles: [
      back('cat', [3, 4], 2, 1),
      back('robot', [5, 2], 1, 3),
      unmirror('vertical', [2, 5]),
      unturn('game', [1, 4], 1, true),
      back('drone', [2, 5], 3, -2),
      unmirror('horizontal', [6, 2], { claim: false }),
      go('robot', [2, 2], 3, 4, { review: id(6) }),
      back('cat', [2, 1], -5, -4),
      unturn('anna', [5, 6], 3, true),
      go('drone', [5, 5], -4, -3, { review: id(6), claim: true }),
    ],
    daily: daily.undo,
  },
  [id(8)]: {
    title: q('Mirror or half turn?', 'Spogulis vai pusapgrieziens?', 'Зеркало или пол-оборота?'),
    description: q('Tell apart changing one number from changing two.', 'Atšķir, kad mainās viena vieta un kad abas.', 'Отличай, когда меняется одна координата, а когда обе.'),
    challenge: { title: q('Double mirror', 'Dubultais spogulis', 'Двойное зеркало'), description: q('Use two mirrors one after the other.', 'Izmanto divus spoguļus pēc kārtas.', 'Используй два зеркала одно за другим.') },
    hint: HINT.compare,
    puzzles: [
      flipHalf('plain', [2, 1], true),
      flip('vertical', 'max', [2, 1]),
      flip('horizontal', 'anna', [5, 4]),
      flipHalf('game', [5, 4], false),
      back('robot', [4, 5], 3, 2, { review: id(7) }),
      flipHalf('anna', [1, 3], true, { claim: false, slips: [[1, 4], [6, 3]] }),
      flip('vertical', 'cat', [6, 2]),
      both([2, 2]),
      flipHalf('anna', [3, 6], false),
      back('cat', [1, 2], -3, -4, { review: id(7) }),
    ],
    daily: daily.compare,
  },
  [id(9)]: {
    title: q('Find the shortcut', 'Atrodi īsceļu', 'Найди короткий путь'),
    description: q('Simplify many turns and moves before you start.', 'Pirms sāc, vienkāršo daudzos pagriezienus un gājienus.', 'Упрости много поворотов и ходов перед началом.'),
    challenge: { title: q('The robot’s maze', 'Robota labirints', 'Лабиринт робота'), description: q('Cancel the moves that undo each other.', 'Izsvītro gājienus, kas viens otru atceļ.', 'Вычеркни ходы, отменяющие друг друга.') },
    hint: HINT.plan,
    puzzles: [
      turn(6, [2, 5], 1, false, SAME_END, { steps: 3, jq: spun.claim }),
      many([1, 3], 5, true),
      many([4, 2], 6, true),
      many([6, 5], 7, true),
      flipHalf('game', [2, 4], true, { review: id(8), steps: 3 }),
      both([5, 1], { claim: false }),
      walk([3, 1], [[5, 0], [-2, 0], [0, 3]]),
      walk([5, 6], [[-5, 0], [0, -4], [3, 0], [0, 1]]),
      many([1, 5], 9, false),
      flip('horizontal', 'max', [1, 6], { review: id(8), claim: true }),
    ],
    daily: daily.plan,
  },
  [id(10)]: {
    title: q('The master board', 'Meistara laukums', 'Поле мастера'),
    description: q('Symmetry, moves, mirrors, turns and the way back.', 'Simetrija, gājieni, spoguļi, pagriezieni un ceļš atpakaļ.', 'Симметрия, ходы, зеркала, повороты и путь назад.'),
    challenge: { title: q('Grand finale', 'Lielais fināls', 'Большой финал'), description: q('One last turn with a shortcut.', 'Pēdējais pagrieziens ar īsceļu.', 'Последний поворот с коротким путём.') },
    hint: HINT.mixed,
    puzzles: [
      folds(['hex', 'oct'], q('Max has two regular shapes. Add their lines of symmetry.', 'Maksam ir divas regulāras figūras. Saskaiti to simetrijas asis.', 'У Макса две правильные фигуры. Сложи их оси симметрии.')),
      flip('horizontal', 'cat', [2, 6]),
      spin('anna', 6, [6, 4], 1, false),
      go('robot', [5, 2], 4, -3),
      many([3, 2], 5, false, { review: id(9) }),
      back('drone', [4, 2], -3, 2, { claim: false }),
      folds(['tri', 'sq', 'dodeca'], q('Anna counts the mirror lines in all three shapes. How many are there together?', 'Anna skaita simetrijas asis visās trijās figūrās. Cik to ir kopā?', 'Анна считает оси симметрии всех трёх фигур. Сколько их всего?')),
      many([1, 2], 7, false),
      unturn('game', [3, 5], 3, false),
      walk([2, 3], [[3, 0], [0, 4], [-4, 0]], { review: id(9), claim: true }),
    ],
    daily: daily.mixed,
  },
};
