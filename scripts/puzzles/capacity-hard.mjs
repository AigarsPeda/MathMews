import { W, pour, space, litres, servings, containers, box, words, ml, lt, cm3, plain, rot, full, need } from './capacity-makers.mjs';

/** Hard capacity: volume in unit cubes and cm³, decimal litres, portions and containers, tanks and party planning. */
const id = n => `hard-capacity-lesson-${n}`;
const TWO = { steps: 2 };
const CUBES = { cubes: true };
const q = (en, lv, ru) => W(en, lv, ru);
const three = (a, b, c) => [a, b, c];
const QUARTERS = { scale: [250, 1000] };
const edges = (a, b, c) => plain(`${a} × ${b} × ${c}`);
const cm = n => q(`${n} cm`, `${n} cm`, `${n} см`);

const HINT = {
  cubes: q('Count the cubes in one layer first: rows times cubes in a row. Then multiply by the number of layers.',
    'Vispirms saskaiti kubus vienā slānī: rindas reiz kubi rindā. Tad reizini ar slāņu skaitu.',
    'Сначала посчитай кубики в одном слое: ряды умножь на кубики в ряду. Потом умножь на число слоёв.'),
  volume: q('Volume is length × width × height. Multiply two edges first, then the third. A 2 × 2 × 2 cube holds 8.',
    'Tilpums ir garums × platums × augstums. Sareizini divas šķautnes un tad trešo. Kubā 2 × 2 × 2 ir 8.',
    'Объём — это длина × ширина × высота. Перемножь два ребра, потом третье. В кубе 2 × 2 × 2 будет 8.'),
  same: q('Boxes of different shapes can hold the same volume. Multiply the three edges of each box and compare.',
    'Dažādas formas kastēm var būt vienāds tilpums. Sareizini katras kastes trīs šķautnes un salīdzini.',
    'У коробок разной формы объём может быть одинаковым. Перемножь три ребра каждой и сравни.'),
  decimal: q('One litre is 1000 ml. Half a litre is 0.5 L, and a quarter litre is 0.25 L.',
    'Vienā litrā ir 1000 ml. Puslitrs ir 0,5 l, un ceturtdaļlitrs ir 0,25 l.',
    'В одном литре 1000 мл. Пол-литра — это 0,5 л, а четверть литра — это 0,25 л.'),
  rest: q('Write both amounts in millilitres. Fit in as many whole portions as you can. What remains is the leftover.',
    'Pieraksti abus daudzumus mililitros. Ieliec tik veselu porciju, cik var. Pārējais ir atlikums.',
    'Запиши оба объёма в миллилитрах. Уложи столько целых порций, сколько получится. Остальное — остаток.'),
  hold: q('Divide the total by what one container holds. Any remainder still needs a container, so round up.',
    'Sadali kopējo daudzumu ar viena trauka tilpumu. Arī atlikumam vajag trauku, tāpēc apaļo uz augšu.',
    'Раздели весь объём на вместимость одной ёмкости. Для остатка тоже нужна ёмкость, поэтому округляй вверх.'),
  cube: q('A cube with 10 cm edges holds exactly one litre. Multiply its edges to count the cm³. Each cm³ holds one millilitre.',
    'Kubā ar 10 cm šķautni ietilpst tieši litrs. Sareizini šķautnes, lai saskaitītu cm³. Katrā cm³ ietilpst viens mililitrs.',
    'В куб с ребром 10 см входит ровно литр. Перемножь рёбра, чтобы посчитать см³. В каждый см³ входит один миллилитр.'),
  tank: q('Water in a tank is a box too: length × width × water depth. Divide the cm³ by 1000 to get litres.',
    'Ūdens akvārijā arī ir kaste: garums × platums × ūdens dziļums. Dali cm³ ar 1000, lai iegūtu litrus.',
    'Вода в аквариуме тоже коробка: длина × ширина × глубина воды. Раздели см³ на 1000, чтобы получить литры.'),
  party: q('Find all the drink needed first: guests times one serving. Then share it into bottles and round up.',
    'Vispirms atrodi visu vajadzīgo dzērienu: viesi reiz porcija. Tad sadali pudelēs un apaļo uz augšu.',
    'Сначала найди, сколько напитка нужно всего: гости умножить на порцию. Потом разлей по бутылкам и округли вверх.'),
  mixed: q('Decide what is asked: a volume, an amount, or a count of containers. Change to one unit before you calculate.',
    'Noskaidro, ko jautā: tilpumu, daudzumu vai trauku skaitu. Pirms rēķini, pārej uz vienu mērvienību.',
    'Пойми, что спрашивают: объём, количество или число ёмкостей. Перед счётом переведи всё в одну единицу.'),
};

const COUNT = rot(
  q('How many unit cubes make this box?', 'Cik vienības kubu veido šo kasti?', 'Из скольких единичных кубиков состоит коробка?'),
  q('Max builds this box from blocks. How many unit cubes does he use?', 'Makss būvē šo kasti no klucīšiem. Cik vienības kubu viņš izmanto?', 'Макс строит эту коробку из кубиков. Сколько единичных кубиков он использует?'),
  q('The cat wants to fill this box with unit cubes. How many fit?', 'Kaķis grib piepildīt šo kasti ar vienības kubiem. Cik to ietilpst?', 'Кот хочет заполнить эту коробку единичными кубиками. Сколько их поместится?'),
  q('Count the cubes in each layer and add the layers. How many unit cubes are there?', 'Saskaiti kubus katrā slānī un saskaiti slāņus. Cik vienības kubu ir kopā?', 'Посчитай кубики в каждом слое и сложи слои. Сколько всего единичных кубиков?'));
const VOL = rot(
  q('What is the volume of this box in cm³?', 'Kāds ir šīs kastes tilpums cm³?', 'Каков объём этой коробки в см³?'),
  q('Anna wraps this gift box. What is its volume in cm³?', 'Anna ietin šo dāvanu kasti. Kāds ir tās tilpums cm³?', 'Анна упаковывает эту подарочную коробку. Каков её объём в см³?'),
  q('The cat’s new bed is this box. How many cm³ of space does it have?', 'Kaķa jaunā gulta ir šī kaste. Cik cm³ vietas tajā ir?', 'Новая постель кота — эта коробка. Сколько см³ места в ней?'),
  q('Multiply the three edges. What is the volume of this box in cm³?', 'Sareizini trīs šķautnes. Kāds ir šīs kastes tilpums cm³?', 'Перемножь три ребра. Каков объём этой коробки в см³?'),
  q('Max needs to know how much fits in this box. What is its volume in cm³?', 'Maksam jāzina, cik ietilpst šajā kastē. Kāds ir tās tilpums cm³?', 'Максу нужно узнать, сколько помещается в эту коробку. Каков её объём в см³?'));
const AGAIN = rot(
  q('A new box must hold as many unit cubes as this one. How many does it need?', 'Jaunai kastei jāietilpina tikpat vienības kubu. Cik tai vajag?', 'В новую коробку должно войти столько же единичных кубиков. Сколько их нужно?'),
  q('Max rebuilds this box in a new shape with the same unit cubes. How many does he need?', 'Makss pārbūvē šo kasti citā formā ar tiem pašiem vienības kubiem. Cik viņam vajag?', 'Макс перестраивает эту коробку в другую форму из тех же единичных кубиков. Сколько ему нужно?'),
  q('Anna wants a second box with the same number of unit cubes. How many is that?', 'Annai vajag otru kasti ar tikpat vienības kubu. Cik tas ir?', 'Анне нужна вторая коробка с таким же числом единичных кубиков. Сколько это?'),
  q('The cat swaps this box for a flatter one with equal room. How many unit cubes must it hold?', 'Kaķis šo kasti nomaina pret plakanāku ar tādu pašu tilpumu. Cik vienības kubu tajā jāietilpst?', 'Кот меняет эту коробку на более плоскую с тем же объёмом. Сколько единичных кубиков в неё должно войти?'));
const DEC = rot(
  q('How many litres is this? Answer as a decimal.', 'Cik litru tas ir? Atbildi ar decimāldaļskaitli.', 'Сколько это литров? Ответь десятичной дробью.'),
  q('Anna reads this water on a jug marked in litres. What decimal does she read?', 'Anna nolasa ūdens līmeni traukā ar litru iedaļām. Kādu decimāldaļskaitli viņa nolasa?', 'Анна читает уровень воды на кувшине с литрами. Какую десятичную дробь она прочитает?'),
  q('Max measures water for his fish tank. How many litres are in the jug, as a decimal?', 'Makss mēra ūdeni akvārijam. Cik litru ir mērtraukā? Uzraksti decimāldaļskaitli.', 'Макс отмеряет воду для аквариума. Сколько литров в кувшине? Запиши десятичной дробью.'));
const PUNCH = rot(
  q('Both are poured into one jug. How many millilitres are in it?', 'Abus salej vienā mērtraukā. Cik mililitru tajā ir?', 'Всё вливают в один кувшин. Сколько в нём миллилитров?'),
  q('Max pours both into one jug for the party. How many millilitres is that?', 'Makss abus ielej vienā mērtraukā svētkiem. Cik tas ir mililitros?', 'Макс вливает всё в один кувшин для праздника. Сколько это миллилитров?'),
  q('Anna pours both into one jug. How many millilitres are in it now?', 'Anna abus ielej vienā mērtraukā. Cik mililitru tajā ir tagad?', 'Анна выливает всё в один кувшин. Сколько в нём теперь миллилитров?'));

const dailyCubes = i => box(3 + i % 4, 2 + Math.floor(i / 4), 2 + i % 3, COUNT(), undefined, CUBES);
const dailyVolume = i => box(4 + i % 5, 2 + i % 4, 3 + Math.floor(i / 5), VOL());
const dailySame = i => box(2 + i % 6, 2 + Math.floor(i / 6), 3 + i % 3, AGAIN(), undefined, CUBES);
const dailyDecimal = i => litres(250 * (i + 1) + (i > 2 ? 250 : 0), i < 6 ? 2000 : 4000, DEC());
const dailyRest = i => { const p = [150, 200, 300, 350][i % 4], n = 3 + i % 5; return servings(p * n + 50 + 25 * (i % 3), p, full(p)); };
const dailyHold = i => { const p = [400, 500, 600, 750][i % 4], n = 3 + i % 5; return containers(p * n + (i % 3 ? 100 : 0), p, need(p)); };
const dailyCube = i => box(i % 2 ? 20 : 10, 2 + Math.floor(i / 2), i % 3 ? 10 : 5, VOL());
const dailyTank = i => space(500 * (2 + i % 9), i < 9 ? 6000 : 8000, q('This small tank must be full. How many millilitres are missing?', 'Šim mazajam akvārijam jābūt pilnam. Cik mililitru pietrūkst?', 'Этот маленький аквариум должен быть полным. Сколько миллилитров не хватает?'), undefined, { scale: [500, 2000] });
const dailyParty = i => pour(1000 + 250 * i, 750 + 250 * (i % 3), [4000, 2000], PUNCH(), undefined, QUARTERS);
const dailyMixed = i => [dailyVolume, dailyDecimal, dailyRest, dailyHold][i % 4](i);

export const HARD_CAPACITY = {
  [id(1)]: {
    title: q('Volume in unit cubes', 'Tilpums vienības kubos', 'Объём в единичных кубиках'),
    description: q('Measure a box by counting layers of cubes.', 'Mēri kasti, skaitot kubu slāņus.', 'Измеряй коробку, считая слои кубиков.'),
    challenge: { title: q('A tall stack', 'Augstā kaudze', 'Высокая башня'), description: q('Count a box with many layers.', 'Saskaiti kubus kastē ar daudziem slāņiem.', 'Посчитай кубики в коробке с несколькими слоями.') },
    hint: HINT.cubes,
    puzzles: [
      box(3, 1, 2, q('How many unit cubes are in this single layer?', 'Cik vienības kubu ir šajā vienā slānī?', 'Сколько единичных кубиков в этом одном слое?'), undefined, CUBES),
      box(4, 1, 3, q('The cat naps on this flat box of unit cubes. How many cubes make the box?', 'Kaķis snauž uz šīs plakanās vienības kubu kastes. Cik kubu to veido?', 'Кот дремлет на этой плоской коробке из единичных кубиков. Из скольких кубиков она состоит?'), undefined, CUBES),
      box(3, 2, 2, q('Now there are two layers. How many unit cubes?', 'Tagad ir divi slāņi. Cik vienības kubu?', 'Теперь слоя два. Сколько единичных кубиков?'), undefined, CUBES),
      box(4, 2, 3, q('Count layer by layer. How many unit cubes are there?', 'Skaiti pa slāņiem. Cik vienības kubu tur ir?', 'Считай по слоям. Сколько там единичных кубиков?'), undefined, CUBES),
      box(5, 2, 2, q('Max fills this box. How many unit cubes does he need?', 'Makss pilda šo kasti. Cik vienības kubu vajag?', 'Макс заполняет коробку. Сколько нужно единичных кубиков?'), undefined, CUBES),
      box(5, 3, 2, q('The cat packs its toy box with unit cubes. How many fit inside?', 'Kaķis savu rotaļlietu kasti piepilda ar vienības kubiem. Cik to ietilpst?', 'Кот набивает свою коробку с игрушками единичными кубиками. Сколько их помещается?'), undefined, CUBES),
      box(4, 3, 3, q('Anna builds this box. How many unit cubes does she use?', 'Anna uzbūvēja šo kasti. Cik vienības kubu viņa izmantoja?', 'Анна построила эту коробку. Сколько единичных кубиков ушло?'), undefined, CUBES),
      box(6, 4, 3, q('This box is bigger. How many unit cubes does it hold altogether?', 'Šī kaste ir lielāka. Cik vienības kubu tajā ietilpst pavisam?', 'Эта коробка больше. Сколько всего единичных кубиков в ней помещается?'), undefined, { ...CUBES, ...TWO }),
      box(5, 4, 2, q('The cat stacks blocks. How many unit cubes are in this box?', 'Kaķis krauj klucīšus. Cik vienības kubu ir šajā kastē?', 'Кот складывает кубики. Сколько единичных кубиков в коробке?'), undefined, CUBES),
      box(3, 4, 3, COUNT(), undefined, CUBES),
    ],
    daily: dailyCubes,
  },
  [id(2)]: {
    title: q('Length × width × height', 'Garums × platums × augstums', 'Длина × ширина × высота'),
    description: q('Multiply three edges to get the volume.', 'Sareizini trīs šķautnes un iegūsti tilpumu.', 'Перемножь три ребра и получи объём.'),
    challenge: { title: q('The missing height', 'Pazudušais augstums', 'Пропавшая высота'), description: q('Work backwards from the volume.', 'Rēķini atpakaļ no tilpuma.', 'Рассуждай в обратную сторону от объёма.') },
    hint: HINT.volume,
    puzzles: [
      box(5, 4, 3, VOL()),
      box(6, 2, 5, q('Max’s birthday present sits in this box. What is the volume of the box in cm³?', 'Maksa dzimšanas dienas dāvana atrodas šajā kastē. Kāds ir kastes tilpums cm³?', 'Подарок Макса на день рождения лежит в этой коробке. Каков объём коробки в см³?')),
      box(7, 3, 4, q('Anna measures a pencil box. What is its volume in cm³?', 'Anna mēra penāli. Kāds ir tā tilpums cm³?', 'Анна измерила пенал. Каков его объём в см³?')),
      words(q('Anna’s craft box is 8 cm long, 5 cm wide and 3 cm high. What is its volume?', 'Annas rokdarbu kastes garums ir 8 cm, platums 5 cm un augstums 3 cm. Kāds ir tās tilpums?', 'Коробка Анны для рукоделия: длина 8 см, ширина 5 см, высота 3 см. Каков её объём?'),
        three(cm3(120), cm3(16), cm3(43)), q('Multiply the three edges: 8 × 5 × 3 = 120 cm³.', 'Sareizini visas trīs malas: 8 × 5 × 3 = 120 cm³.', 'Перемножь три ребра: 8 × 5 × 3 = 120 см³.')),
      box(4, 3, 4, COUNT(), undefined, { ...CUBES, review: id(1) }),
      box(6, 5, 4, q('Max packs a parcel. What is its volume in cm³?', 'Makss pako sūtījumu. Kāds ir tā tilpums cm³?', 'Макс собрал посылку. Каков её объём в см³?')),
      box(9, 4, 5, q('The cat sleeps in this shoe box. What is its volume in cm³?', 'Kaķis guļ šajā apavu kastē. Kāds ir tās tilpums cm³?', 'Кот спит в этой обувной коробке. Каков её объём в см³?')),
      words(q('Max’s box is 10 cm long and 6 cm wide, and its volume is 240 cm³. How high is it?', 'Maksa kastes garums ir 10 cm, platums 6 cm, un tilpums ir 240 cm³. Cik tā ir augsta?', 'У коробки Макса длина 10 см, ширина 6 см, а объём 240 см³. Какова её высота?'),
        three(cm(4), cm(24), cm(18)), q('The floor is 10 × 6 = 60 cm², and 240 ÷ 60 = 4 cm.', 'Pamats ir 10 × 6 = 60 cm², un 240 ÷ 60 = 4 cm.', 'Дно 10 × 6 = 60 см², а 240 ÷ 60 = 4 см.'), TWO),
      box(8, 6, 5, VOL()),
      box(5, 5, 2, q('Anna fills this tray with unit cubes. How many cubes does the tray hold?', 'Anna šo paplāti piepilda ar vienības kubiem. Cik kubu paplātē ietilpst?', 'Анна заполняет этот лоток единичными кубиками. Сколько кубиков поместится в лоток?'), undefined, { ...CUBES, review: id(1) }),
    ],
    daily: dailyVolume,
  },
  [id(3)]: {
    title: q('Same volume, new shape', 'Vienāds tilpums, cita forma', 'Тот же объём, другая форма'),
    description: q('See how different boxes can hold the same amount.', 'Uzzini, kā dažādās kastēs ietilpst vienādi.', 'Узнай, как разные коробки вмещают поровну.'),
    challenge: { title: q('The odd box', 'Atšķirīgā kaste', 'Лишняя коробка'), description: q('Find the box with a different volume.', 'Atrodi kasti ar citu tilpumu.', 'Найди коробку с другим объёмом.') },
    hint: HINT.same,
    puzzles: [
      box(4, 2, 3, AGAIN(), undefined, CUBES),
      words(q('Max needs a second box that holds as much as a 4 × 3 × 2 box. Which one works?', 'Maksam vajag otru kasti, kurā ietilpst tikpat, cik kastē 4 × 3 × 2. Kura der?', 'Максу нужна вторая коробка, в которую помещается столько же, сколько входит в коробку 4 × 3 × 2. Какая подойдёт?'),
        three(edges(6, 4, 1), edges(4, 4, 2), edges(5, 3, 2)), q('4 × 3 × 2 = 24, and 6 × 4 × 1 = 24 too.', '4 × 3 × 2 = 24, un arī 6 × 4 × 1 = 24.', '4 × 3 × 2 = 24, и 6 × 4 × 1 тоже 24.')),
      box(6, 3, 2, q('Max rebuilds this box in a new shape. How many unit cubes does he need?', 'Makss pārbūvē kasti citā formā. Cik vienības kubu vajag?', 'Макс перестраивает коробку по-новому. Сколько нужно единичных кубиков?'), undefined, CUBES),
      words(q('Anna stacks 36 unit cubes in layers on a 6 × 3 floor. How many layers is that?', 'Anna liek 36 vienības kubus slāņos uz pamata 6 × 3. Cik tas ir slāņu?', 'Анна складывает 36 единичных кубиков слоями на дно 6 × 3. Сколько получится слоёв?'),
        three(2, 3, 18), q('One layer is 6 × 3 = 18 cubes, and 36 ÷ 18 = 2.', 'Vienā slānī ir 6 × 3 = 18 kubi, un 36 ÷ 18 = 2.', 'В одном слое 6 × 3 = 18 кубиков, а 36 ÷ 18 = 2.')),
      box(7, 5, 2, VOL(), undefined, { review: id(2) }),
      box(5, 4, 3, q('The cat pushes all these unit cubes into a longer box. How many cubes does it move?', 'Kaķis visus šos vienības kubus pabīda garākā kastē. Cik kubu tas pārvieto?', 'Кот перекладывает все эти единичные кубики в длинную коробку. Сколько кубиков он перекладывает?'), undefined, CUBES),
      box(8, 2, 4, AGAIN(), undefined, CUBES),
      words(q('Anna needs boxes of 48 cm³ each. Which box has a different volume?', 'Annai vajag kastes ar tilpumu 48 cm³. Kurai kastei tilpums ir cits?', 'Анне нужны коробки объёмом 48 см³. У какой коробки объём другой?'),
        three(edges(5, 5, 2), edges(6, 4, 2), edges(8, 3, 2)), q('5 × 5 × 2 = 50. The other two boxes give 48.', '5 × 5 × 2 = 50. Pārējām divām kastēm sanāk 48.', '5 × 5 × 2 = 50. У двух других получается 48.'), TWO),
      box(6, 4, 3, q('Anna wants a box that holds just as many unit cubes. How many cubes is that?', 'Annai vajag kasti, kurā ietilpst tikpat vienības kubu. Cik kubu tas ir?', 'Анне нужна коробка на столько же единичных кубиков. Сколько это кубиков?'), undefined, CUBES),
      box(9, 3, 4, q('This box is full of sugar cubes. What is its volume in cm³?', 'Šī kaste ir pilna ar cukura kubiņiem. Kāds ir tās tilpums cm³?', 'Эта коробка полна сахарных кубиков. Каков её объём в см³?'), undefined, { review: id(2) }),
    ],
    daily: dailySame,
  },
  [id(4)]: {
    title: q('Decimal litres', 'Litri ar komatu', 'Литры с запятой'),
    description: q('Write amounts as 1.5 L, 0.75 L and more.', 'Pieraksti daudzumus kā 1,5 l, 0,75 l un citus.', 'Записывай объёмы вида 1,5 л и 0,75 л.'),
    challenge: { title: q('Three close amounts', 'Trīs tuvi daudzumi', 'Три близких объёма'), description: q('Compare decimals with millilitres.', 'Salīdzini decimāldaļas ar mililitriem.', 'Сравни десятичные дроби с миллилитрами.') },
    hint: HINT.decimal,
    puzzles: [
      litres(1500, 2000, DEC()),
      litres(2500, 3000, q('The cat’s jug holds this much water. Write the amount in litres.', 'Kaķa krūzē ir tik daudz ūdens. Pieraksti to litros.', 'В кувшине кота столько воды. Запиши объём в литрах.')),
      litres(750, 2000, q('Max pours milk into a jug, but not quite a litre. How many litres is it?', 'Makss ielej krūzē pienu, bet ne gluži litru. Cik litru tas ir?', 'Макс наливает в кувшин молоко, но меньше литра. Сколько это литров?')),
      words(q('Anna’s recipe needs 1.5 L of milk. How many millilitres is that?', 'Annas receptei vajag 1,5 l piena. Cik tas ir mililitros?', 'Для рецепта Анны нужно 1,5 л молока. Сколько это миллилитров?'), three(ml(1500), ml(150), ml(1050)),
        q('1.5 L is one litre and a half: 1000 + 500 = 1500 ml.', '1,5 l ir litrs un puslitrs: 1000 + 500 = 1500 ml.', '1,5 л — это литр и ещё половина: 1000 + 500 = 1500 мл.')),
      box(5, 3, 3, AGAIN(), undefined, { ...CUBES, review: id(3) }),
      litres(1250, 2000, q('Anna measures cream for a cake. How many litres is it?', 'Anna mēra krējumu kūkai. Cik litru tas ir?', 'Анна отмеряет сливки для торта. Сколько это литров?')),
      litres(3750, 4000, q('Max fills a jug with water for the fish tank. How many litres are in it?', 'Makss krūzē ielej ūdeni akvārijam. Cik litru tajā ir?', 'Макс наливает в кувшин воду для аквариума. Сколько в нём литров?')),
      words(q('Max has three jugs: 1.4 L, 1.25 L and 1350 ml. Which amount is the most?', 'Maksam ir trīs krūzes: 1,4 l, 1,25 l un 1350 ml. Kurš daudzums ir lielākais?', 'У Макса три кувшина: 1,4 л, 1,25 л и 1350 мл. Какой объём самый большой?'),
        three(lt(1.4), lt(1.25), ml(1350)), q('In millilitres they are 1400, 1250 and 1350. So 1.4 L is the most.', 'Mililitros tie ir 1400, 1250 un 1350. Tātad visvairāk ir 1,4 l.', 'В миллилитрах это 1400, 1250 и 1350. Значит, больше всего 1,4 л.'), TWO),
      litres(2750, 3000, q('Max measures the water for the family soup. How many litres is it?', 'Makss izmēra ūdeni ģimenes zupai. Cik litru tas ir?', 'Макс отмеряет воду для семейного супа. Сколько это литров?')),
      box(6, 2, 4, AGAIN(), undefined, { ...CUBES, review: id(3) }),
    ],
    daily: dailyDecimal,
  },
  [id(5)]: {
    title: q('Portions and leftovers', 'Porcijas un atlikums', 'Порции и остаток'),
    description: q('Pour equal portions and keep track of the rest.', 'Lej vienādas porcijas un seko atlikumam.', 'Разливай равные порции и следи за остатком.'),
    challenge: { title: q('The last ladle', 'Pēdējais smēliens', 'Последний половник'), description: q('Find what is left of a pot of soup.', 'Atrodi, cik zupas paliek katlā.', 'Узнай, сколько супа останется в кастрюле.') },
    hint: HINT.rest,
    puzzles: [
      servings(1000, 300, full(300)),
      servings(1500, 400, q('The cat pours juice into 400 ml cups. How many full cups can it fill?', 'Kaķis lej sulu 400 ml krūzēs. Cik pilnas krūzes tas var piepildīt?', 'Кот разливает сок по чашкам в 400 мл. Сколько полных чашек он наполнит?')),
      servings(2000, 300, q('Anna pours soup into 300 ml bowls. How many bowls can she fill?', 'Anna lej zupu 300 ml bļodās. Cik bļodas viņa var piepildīt?', 'Анна разливает суп в миски по 300 мл. Сколько мисок она наполнит?'), undefined, { container: 'bowl' }),
      words(q('Max pours 1250 ml of juice into 200 ml glasses. How much juice is left over?', 'Makss ielej 1250 ml sulas 200 ml glāzēs. Cik sulas paliek pāri?', 'Макс разливает 1250 мл сока по стаканам в 200 мл. Сколько сока останется?'),
        three(ml(50), ml(150), ml(250)), q('6 × 200 = 1200 ml, and 1250 − 1200 = 50 ml.', '6 × 200 = 1200 ml, un 1250 − 1200 = 50 ml.', '6 × 200 = 1200 мл, и 1250 − 1200 = 50 мл.')),
      litres(1750, 2000, DEC(), undefined, { review: id(4) }),
      servings(1425, 200, full(200)),
      servings(2200, 350, q('Max fills 350 ml bottles with lemonade. How many are full?', 'Makss lej limonādi 350 ml pudelēs. Cik būs pilnu?', 'Макс разливает лимонад в бутылки по 350 мл. Сколько будет полных?'), undefined, { container: 'bottle' }),
      words(q('Anna ladles 2.5 L of soup into 300 ml bowls. How much soup is left over?', 'Anna sadala 2,5 l zupas 300 ml bļodās. Cik zupas paliek pāri?', 'Анна разливает 2,5 л супа по мискам в 300 мл. Сколько супа останется?'),
        three(ml(100), ml(200), ml(250)), q('2.5 L is 2500 ml. 8 × 300 = 2400, so 100 ml is left.', '2,5 l ir 2500 ml. 8 × 300 = 2400, tāpēc paliek 100 ml.', '2,5 л — это 2500 мл. 8 × 300 = 2400, остаётся 100 мл.'), TWO),
      servings(1900, 250, q('The cat has 250 ml milk bowls. How many can be filled?', 'Kaķim ir 250 ml piena bļodas. Cik var piepildīt?', 'У кота миски для молока по 250 мл. Сколько можно наполнить?'), undefined, { container: 'bowl' }),
      litres(2250, 3000, q('Max measures water for his watering can. How many litres are in the jug?', 'Makss mēra ūdeni lejkannai. Cik litru ir mērtraukā?', 'Макс отмеряет воду для лейки. Сколько литров в кувшине?'), undefined, { review: id(4) }),
    ],
    daily: dailyRest,
  },
  [id(6)]: {
    title: q('Count the containers', 'Cik trauku vajag?', 'Считаем ёмкости'),
    description: q('Round up so that nothing is left behind.', 'Apaļo uz augšu, lai nekas nepaliek pāri.', 'Округляй вверх, чтобы ничего не осталось.'),
    challenge: { title: q('A thirsty class', 'Izslāpusī klase', 'Жаждущий класс'), description: q('Plan bottles for a crowd.', 'Aprēķini pudeles lielam pulkam.', 'Посчитай бутылки на большую компанию.') },
    hint: HINT.hold,
    puzzles: [
      containers(1800, 500, q('Anna pours all this juice into 500 ml bottles. How many bottles does she need?', 'Anna visu šo sulu pārlej 500 ml pudelēs. Cik pudeļu viņai vajag?', 'Анна разливает весь этот сок по бутылкам в 500 мл. Сколько бутылок ей нужно?')),
      containers(2500, 750, q('Max pours this drink into 750 ml bottles for a picnic. How many bottles does he need?', 'Makss šo dzērienu lej 750 ml pudelēs piknikam. Cik pudeļu viņam vajag?', 'Макс разливает этот напиток по бутылкам в 750 мл для пикника. Сколько бутылок ему нужно?')),
      containers(3000, 400, q('Anna bottles apple juice in 400 ml bottles. How many bottles does she need?', 'Anna pilda ābolu sulu 400 ml pudelēs. Cik pudeļu viņai vajag?', 'Анна разливает яблочный сок по 400 мл. Сколько бутылок ей нужно?')),
      words(q('900 ml of paint goes into 200 ml pots. How many pots are needed?', '900 ml krāsas lej 200 ml trauciņos. Cik trauciņu vajag?', '900 мл краски разливают в баночки по 200 мл. Сколько баночек нужно?'),
        three(5, 4, 6), q('4 pots hold 800 ml. The last 100 ml needs one more: 5.', '4 trauciņos ietilpst 800 ml. Atlikušajiem 100 ml vajag vēl vienu: 5.', 'В 4 баночки входит 800 мл. Для остатка 100 мл нужна ещё одна: 5.')),
      servings(2000, 600, q('Anna fills 600 ml bottles for a walk. How many full bottles can she pour?', 'Anna pilda 600 ml pudeles pastaigai. Cik pilnas pudeles viņa var piepildīt?', 'Анна наполняет бутылки по 600 мл для прогулки. Сколько полных бутылок у неё получится?'), undefined, { container: 'bottle', review: id(5) }),
      containers(2600, 500, q('Water for a hike goes in 500 ml bottles. How many bottles does that take?', 'Pārgājiena ūdeni lej 500 ml pudelēs. Cik pudeļu tam vajag?', 'Воду в поход разливают по 500 мл. Сколько на это нужно бутылок?')),
      containers(3500, 600, q('Max and Anna pour all this water into 600 ml bottles. How many bottles do they need?', 'Makss un Anna visu šo ūdeni lej 600 ml pudelēs. Cik pudeļu viņiem vajag?', 'Макс и Анна разливают всю эту воду по бутылкам в 600 мл. Сколько бутылок им нужно?')),
      words(q('Anna plans drinks for 32 guests at 200 ml each. How many 1500 ml bottles are needed?', 'Anna plāno dzērienus 32 viesiem, katram pa 200 ml. Cik 1500 ml pudeļu vajag?', 'Анна планирует напитки для 32 гостей, по 200 мл на каждого. Сколько бутылок по 1500 мл нужно?'),
        three(5, 4, 6), q('32 × 200 = 6400 ml. 4 bottles hold 6000, so 5 are needed.', '32 × 200 = 6400 ml. 4 pudelēs ietilpst 6000, tāpēc vajag 5.', '32 × 200 = 6400 мл. В 4 бутылки входит 6000, значит, нужно 5.'), TWO),
      containers(2250, 250, q('Anna pours the soup stock into 250 ml jars. How many jars does she need for all of it?', 'Anna buljonu lej 250 ml burciņās. Cik burciņu viņai vajag visam?', 'Анна разливает бульон по банкам в 250 мл. Сколько банок ей нужно на всё?')),
      servings(1750, 250, full(250), undefined, { review: id(5) }),
    ],
    daily: dailyHold,
  },
  [id(7)]: {
    title: q('A litre in a cube', 'Litrs kubā', 'Литр в кубе'),
    description: q('Link cm³ with litres and millilitres.', 'Sasaisti cm³ ar litriem un mililitriem.', 'Свяжи см³ с литрами и миллилитрами.'),
    challenge: { title: q('From box to litres', 'No kastes līdz litriem', 'От коробки к литрам'), description: q('Work out a box volume, then turn it into litres.', 'Aprēķini kastes tilpumu un pārvērt litros.', 'Найди объём коробки и переведи в литры.') },
    hint: HINT.cube,
    puzzles: [
      box(10, 5, 10, VOL()),
      box(10, 10, 10, q('Max makes a cube with equal edges. What is its volume in cm³?', 'Makss izveido kubu ar vienādām šķautnēm. Kāds ir tā tilpums cm³?', 'Макс делает куб с одинаковыми рёбрами. Каков его объём в см³?')),
      box(20, 5, 10, q('Anna fills this flat box with juice. What is its volume in cm³?', 'Anna šo plakano kasti pilda ar sulu. Kāds ir tās tilpums cm³?', 'Анна наливает сок в эту плоскую коробку. Каков её объём в см³?')),
      words(q('Max’s juice carton holds 1 L. How many cm³ is that?', 'Maksa sulas pakā ietilpst 1 l. Cik tas ir cm³?', 'В пакет сока Макса входит 1 л. Сколько это см³?'), three(cm3(1000), cm3(100), cm3(10000)),
        q('1 L fills a 10 × 10 × 10 cube, which is 1000 cm³.', '1 l piepilda kubu 10 × 10 × 10, tas ir 1000 cm³.', '1 л заполняет куб 10 × 10 × 10, а это 1000 см³.')),
      containers(2000, 600, q('Anna pours all of this water into 600 ml bottles. How many bottles does she need?', 'Anna visu šo ūdeni pārlej 600 ml pudelēs. Cik pudeļu viņai vajag?', 'Анна переливает всю эту воду в бутылки по 600 мл. Сколько бутылок ей нужно?'), undefined, { review: id(6) }),
      box(20, 8, 10, q('Max fills this box with water. How much fits, in cm³?', 'Makss šo kasti piepilda ar ūdeni. Cik cm³ ietilpst?', 'Макс наполняет эту коробку водой. Сколько см³ войдёт?')),
      box(20, 10, 10, q('Anna’s plant box is this big. What is its volume in cm³?', 'Šāda ir Annas puķu kaste. Kāds ir tās tilpums cm³?', 'Вот такой ящик для цветов у Анны. Каков его объём в см³?')),
      words(q('The cat’s water box is 20 cm long, 10 cm wide and 15 cm high. How many litres fit?', 'Kaķa ūdens kastes garums ir 20 cm, platums 10 cm un augstums 15 cm. Cik litru ietilpst?', 'Длина ящика с водой для кота 20 см, ширина 10 см, высота 15 см. Сколько литров в него войдёт?'),
        three(lt(3), lt(30), lt(300)), q('20 × 10 × 15 = 3000 cm³, and 1000 cm³ is 1 L: 3 L.', '20 × 10 × 15 = 3000 cm³, un 1000 cm³ ir 1 l: 3 l.', '20 × 10 × 15 = 3000 см³, а 1000 см³ — это 1 л: 3 л.'), TWO),
      box(25, 4, 10, q('The cat naps in this low tray. What is its volume in cm³?', 'Kaķis snauž šajā zemajā paplātē. Kāds ir tās tilpums cm³?', 'Кот дремлет в этом низком поддоне. Каков его объём в см³?')),
      containers(3200, 750, q('A coach pours all this water into 750 ml bottles for the team. How many bottles does the coach need?', 'Treneris visu šo ūdeni lej 750 ml pudelēs komandai. Cik pudeļu trenerim vajag?', 'Тренер разливает всю эту воду по бутылкам в 750 мл для команды. Сколько бутылок нужно тренеру?'), undefined, { review: id(6) }),
    ],
    daily: dailyCube,
  },
  [id(8)]: {
    title: q('The fish tank', 'Zivju akvārijs', 'Аквариум'),
    description: q('Fill a tank and measure its water.', 'Piepildi akvāriju un izmēri ūdeni.', 'Наполняй аквариум и измеряй воду.'),
    challenge: { title: q('How deep is deep?', 'Cik dziļš ir ūdens?', 'Какая глубина?'), description: q('Find the litres of water at a given depth.', 'Atrodi litrus pie dotā ūdens dziļuma.', 'Найди, сколько литров при заданной глубине.') },
    hint: HINT.tank,
    puzzles: [
      box(30, 10, 20, q('Max gets a small fish tank. What is its volume in cm³?', 'Makss dabū mazu akvāriju. Kāds ir tā tilpums cm³?', 'Макс получил маленький аквариум. Каков его объём в см³?')),
      words(q('Anna’s tank holds 6000 cm³ of water. How many litres is that?', 'Annas akvārijā ietilpst 6000 cm³ ūdens. Cik tas ir litros?', 'В аквариум Анны входит 6000 см³ воды. Сколько это литров?'),
        three(lt(6), lt(60), lt(600)), q('1000 cm³ is 1 L, so 6000 cm³ is 6 L.', '1000 cm³ ir 1 l, tāpēc 6000 cm³ ir 6 l.', '1000 см³ — это 1 л, значит, 6000 см³ — это 6 л.')),
      box(30, 8, 20, q('The water in the tank makes this box. What is its volume in cm³?', 'Ūdens akvārijā veido šādu kasti. Kāds ir tā tilpums cm³?', 'Вода в аквариуме образует такую коробку. Каков объём в см³?')),
      words(q('A tank holds 24 L. Max has poured in 9 L. How many litres still fit?', 'Akvārijā ietilpst 24 l. Makss ielēja 9 l. Cik litru vēl ietilps?', 'Аквариум вмещает 24 л. Макс налил 9 л. Сколько литров ещё войдёт?'),
        three(lt(15), lt(33), lt(16)), q('Take what is in from what the tank holds: 24 − 9 = 15 L.', 'Atņem ielieto no tā, cik tvertnē ietilpst: 24 − 9 = 15 l.', 'Вычти налитое из того, что вмещает бак: 24 − 9 = 15 л.')),
      box(10, 5, 10, q('A snail gets a tiny tank. What is its volume in cm³?', 'Gliemezim ir sīks akvārijs. Kāds ir tā tilpums cm³?', 'У улитки крошечный аквариум. Каков его объём в см³?'), undefined, { review: id(7) }),
      box(25, 10, 20, q('Anna’s tank is full to the top. What volume of water is that in cm³?', 'Annas akvārijs ir pilns līdz malām. Cik cm³ ūdens tajā ir?', 'Аквариум Анны полон до краёв. Сколько в нём воды в см³?')),
      space(5500, 8000, q('Max’s jug holds 8 L, but it is not full yet. How many millilitres are still missing?', 'Maksa mērtraukā ietilpst 8 l, bet tas vēl nav pilns. Cik mililitru vēl pietrūkst?', 'В кувшин Макса входит 8 л, но он ещё не полон. Сколько миллилитров не хватает?'), undefined, { scale: [500, 2000] }),
      words(q('Anna’s tank is 50 cm long and 20 cm wide. The water is 15 cm deep. How many litres of water is that?', 'Annas akvārija garums ir 50 cm, platums 20 cm, ūdens dziļums 15 cm. Cik litru ūdens tajā ir?', 'Длина аквариума Анны 50 см, ширина 20 см, глубина воды 15 см. Сколько литров воды в нём?'),
        three(lt(15), lt(150), lt(1.5)), q('50 × 20 × 15 = 15000 cm³, and 15000 ÷ 1000 = 15 L.', '50 × 20 × 15 = 15000 cm³, un 15000 ÷ 1000 = 15 l.', '50 × 20 × 15 = 15000 см³, а 15000 ÷ 1000 = 15 л.'), TWO),
      space(3500, 6000, q('The cat watches the tank fill. How many millilitres are missing?', 'Kaķis vēro, kā pildās akvārijs. Cik mililitru pietrūkst?', 'Кот смотрит, как наполняется аквариум. Сколько миллилитров не хватает?'), undefined, { scale: [500, 1000] }),
      box(20, 5, 10, q('Max puts a water tray inside. What is its volume in cm³?', 'Makss ieliek tajā ūdens trauciņu. Kāds ir tā tilpums cm³?', 'Макс ставит внутрь поддон с водой. Каков его объём в см³?'), undefined, { review: id(7) }),
    ],
    daily: dailyTank,
  },
  [id(9)]: {
    title: q('Party drinks', 'Dzērieni svētkiem', 'Напитки на праздник'),
    description: q('Mix punch and order enough bottles.', 'Sajauc punšu un pasūti pietiekami pudeļu.', 'Смешай пунш и закажи достаточно бутылок.'),
    challenge: { title: q('The big order', 'Lielais pasūtījums', 'Большой заказ'), description: q('Plan bottles for every guest.', 'Aprēķini pudeles visiem viesiem.', 'Рассчитай бутылки на всех гостей.') },
    hint: HINT.party,
    puzzles: [
      pour(1500, 750, [2000, 1000], PUNCH(), undefined, QUARTERS),
      containers(3500, 1500, q('Max pours the punch into 1500 ml bottles. How many bottles does he need?', 'Makss punšu pārlej 1500 ml pudelēs. Cik pudeļu viņam vajag?', 'Макс переливает пунш в бутылки по 1500 мл. Сколько бутылок ему нужно?')),
      pour(1250, 1750, [2000, 2000], q('Anna adds soda to juice. How many millilitres of punch?', 'Anna pielej sulai limonādi. Cik mililitru punša?', 'Анна добавила в сок газировку. Сколько миллилитров пунша?'), undefined, QUARTERS),
      words(q('Anna expects 12 guests, and each drinks 250 ml. How many litres do they drink altogether?', 'Anna gaida 12 viesus, katrs izdzer 250 ml. Cik litru viņi izdzer kopā?', 'Анна ждёт 12 гостей, каждый выпьет по 250 мл. Сколько литров они выпьют вместе?'),
        three(lt(3), lt(2.5), lt(30)), q('12 × 250 = 3000 ml, which is 3 L.', '12 × 250 = 3000 ml, tas ir 3 l.', '12 × 250 = 3000 мл, а это 3 л.')),
      box(30, 10, 10, q('Max’s new fish tank stands on the table. What is its volume in cm³?', 'Maksa jaunais akvārijs stāv uz galda. Kāds ir tā tilpums cm³?', 'Новый аквариум Макса стоит на столе. Каков его объём в см³?'), undefined, { review: id(8) }),
      containers(5000, 1500, q('The party shop sells only 1500 ml bottles. How many does Max need for all this lemonade?', 'Svētku veikalā pārdod tikai 1500 ml pudeles. Cik pudeļu Maksam vajag visai šai limonādei?', 'В магазине для праздника продают только бутылки по 1500 мл. Сколько бутылок Максу нужно на весь этот лимонад?')),
      containers(6000, 750, q('The cat guards the lemonade while Anna fills 750 ml bottles. How many bottles does she need?', 'Kamēr kaķis sargā limonādi, Anna pilda 750 ml pudeles. Cik pudeļu viņai vajag?', 'Пока кот сторожит лимонад, Анна разливает его по бутылкам в 750 мл. Сколько бутылок ей нужно?')),
      words(q('24 guests drink 300 ml each. How many 2000 ml bottles should Max order?', '24 viesi izdzer pa 300 ml. Cik 2000 ml pudeļu Maksam jāpasūta?', '24 гостя выпьют по 300 мл. Сколько бутылок по 2000 мл заказать Максу?'),
        three(4, 3, 5), q('24 × 300 = 7200 ml. 3 bottles hold 6000, so Max needs 4.', '24 × 300 = 7200 ml. 3 pudelēs ietilpst 6000, tāpēc Maksam vajag 4.', '24 × 300 = 7200 мл. В 3 бутылки входит 6000, значит, Максу нужно 4.'), TWO),
      pour(2250, 1500, [3000, 2000], q('Anna pours two big jugs into the party barrel. How many millilitres is that?', 'Anna ielej svētku mucā divas lielas krūkas. Cik mililitru tas ir?', 'Анна вливает в праздничный бочонок два больших кувшина. Сколько это миллилитров?'), undefined, QUARTERS),
      box(20, 10, 15, q('Max keeps the drinks cold in an ice box like this. What is its volume in cm³?', 'Makss dzērienus uzglabā šādā aukstumkastē. Kāds ir tās tilpums cm³?', 'Макс хранит напитки в такой сумке-холодильнике. Каков её объём в см³?'), undefined, { review: id(8) }),
    ],
    daily: dailyParty,
  },
  [id(10)]: {
    title: q('Capacity masters', 'Tilpuma meistari', 'Мастера объёма'),
    description: q('Mix everything: volume, litres and containers.', 'Viss kopā: tilpums, litri un trauki.', 'Всё вместе: объём, литры и ёмкости.'),
    challenge: { title: q('The final tank', 'Pēdējais akvārijs', 'Последний аквариум'), description: q('Go from a tank to bottles of water.', 'No akvārija izmēriem līdz ūdens pudelēm.', 'От размеров аквариума к бутылкам воды.') },
    hint: HINT.mixed,
    puzzles: [
      box(6, 3, 4, COUNT(), undefined, CUBES),
      litres(2250, 3000, DEC()),
      containers(4000, 600, need(600)),
      words(q('Anna has a 3 L jug and fills six glasses of 350 ml. How many millilitres stay in the jug?', 'Annai ir 3 l krūze, un viņa piepilda sešas 350 ml glāzes. Cik mililitru paliek krūzē?', 'У Анны кувшин на 3 л, и она наполняет шесть стаканов по 350 мл. Сколько миллилитров остаётся в кувшине?'),
        three(ml(900), ml(650), ml(2100)), q('6 × 350 = 2100 ml, and 3000 − 2100 = 900 ml.', '6 × 350 = 2100 ml, un 3000 − 2100 = 900 ml.', '6 × 350 = 2100 мл, и 3000 − 2100 = 900 мл.')),
      pour(1750, 1500, [2000, 2000], PUNCH(), undefined, { ...QUARTERS, review: id(9) }),
      servings(2600, 400, full(400)),
      box(15, 10, 10, VOL()),
      words(q('Max’s tank is 30 cm × 20 cm × 15 cm. How many 1500 ml bottles of water fill it?', 'Maksa akvārijs ir 30 cm × 20 cm × 15 cm. Cik 1500 ml ūdens pudeļu to piepilda?', 'Аквариум Макса 30 см × 20 см × 15 см. Сколько бутылок воды по 1500 мл его наполнят?'),
        three(6, 9, 60), q('30 × 20 × 15 = 9000 cm³, which is 9000 ml. 9000 ÷ 1500 = 6.', '30 × 20 × 15 = 9000 cm³, tas ir 9000 ml. 9000 ÷ 1500 = 6.', '30 × 20 × 15 = 9000 см³, а это 9000 мл. 9000 ÷ 1500 = 6.'), TWO),
      space(2750, 4000, q('The cat’s water barrel must be full. How many millilitres are missing?', 'Kaķa ūdens mucai jābūt pilnai. Cik mililitru pietrūkst?', 'Бочонок кота должен быть полным. Сколько миллилитров не хватает?'), undefined, QUARTERS),
      containers(4500, 1000, need(1000), undefined, { review: id(9) }),
    ],
    daily: dailyMixed,
  },
};
