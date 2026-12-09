import { W, read, pour, space, litres, servings, words, ml, lt } from './capacity-makers.mjs';

/** Easy capacity: full and empty, holding more, counting cups, the first millilitres and litres. Questions stay within 12 words. */
const id = n => `easy-capacity-lesson-${n}`;
const TWO = { steps: 2 };
const q = (en, lv, ru) => W(en, lv, ru);
const three = (a, b, c) => [a, b, c];
const story = (question, list, exp, o) => words(question, list, exp, { rep: 'objects', ...o });
const fullness = (vessel, liquid, levels, label) => ({ fullnessPicture: { vessel, liquid, levels, label } });
const CUPS = { unit: 'cups' };
const BOWLS = { unit: 'cups', container: 'bowl' };
const BY100 = { scale: [100, 100] };

const FULL = q('Full', 'Pilna', 'Полный'), EMPTY = q('Empty', 'Tukša', 'Пустой'), HALF = q('Half full', 'Pilna līdz pusei', 'Наполовину полный');
const FULL_F = q('Full', 'Pilna', 'Полная'), EMPTY_F = q('Empty', 'Tukša', 'Пустая'), HALF_F = q('Half full', 'Pilna līdz pusei', 'Наполовину полная');
const ANNA = q('Anna’s', 'Annas', 'У Анны'), MAX = q('Max’s', 'Maksa', 'У Макса'), SAME = q('Both the same', 'Abās vienādi', 'Одинаково');
const BATH = q('A bath', 'Vanna', 'Ванна'), CUP = q('A cup', 'Krūze', 'Чашка'), BUCKET = q('A bucket', 'Spainis', 'Ведро'), MUG = q('A mug', 'Krūzīte', 'Кружка'), SPOON = q('A spoon', 'Karote', 'Ложка');
const POT = q('The pot', 'Katls', 'Кастрюля'), PAN = q('The pan', 'Panna', 'Сковорода'), JUG = q('The jug', 'Krūka', 'Кувшин');
const LITRES = q('Litres', 'Litros', 'В литрах'), MILLI = q('Millilitres', 'Mililitros', 'В миллилитрах'), CENTI = q('Centimetres', 'Centimetros', 'В сантиметрах');

const HINT = {
  full: q('Look how high the drink goes. No drink, drink to the middle and drink to the rim each have their own name.',
    'Paskaties, cik augstu ir dzēriens: nemaz, līdz vidum vai līdz malai. Katram gadījumam ir savs nosaukums.',
    'Посмотри, как высоко налит напиток. Нет совсем, до середины или до краёв: у каждого своё название.'),
  holds: q('Picture pouring one thing into the other. If water is left over, the first one holds more.',
    'Iedomājies, ka vienu trauku pārlej otrā. Ja ūdens paliek pāri, pirmajā ietilpst vairāk.',
    'Представь, что переливаешь из одной посуды в другую. Если вода осталась, в первую помещается больше.'),
  count: q('Every mark is one cup. Start at the bottom and count the marks up to the water.',
    'Katra iedaļa ir viena krūze. Sāc no apakšas un skaiti iedaļas līdz ūdenim.',
    'Каждое деление — это одна чашка. Начни снизу и считай деления до воды.'),
  more: q('When the cups are the same size, the thing that takes more cups holds more.',
    'Ja krūzes ir vienādas, tur, kur salej vairāk krūžu, ietilpst vairāk.',
    'Если чашки одинаковые, то больше вмещает та посуда, куда входит больше чашек.'),
  marks: q('Find the number next to the water. Between two numbers, count the small marks one step at a time.',
    'Atrodi skaitli pie ūdens līmeņa. Starp diviem skaitļiem skaiti mazās iedaļas pa vienai.',
    'Найди число рядом с водой. Если вода между числами, считай маленькие деления по одному.'),
  pour: q('Start with the first amount. Count on the second amount, as if you pour it on top.',
    'Sāc ar pirmo daudzumu. Pieskaiti otro, tāpat kā ielejot vēl.',
    'Начни с первого объёма. Прибавь второй, как будто доливаешь его сверху.'),
  room: q('Start at the water and count up to the top of the jug. Those steps are still empty.',
    'Sāc no ūdens līmeņa un skaiti līdz mērtrauka augšai. Šie soļi vēl ir tukši.',
    'Начни от воды и досчитай до верха кувшина. Эти деления ещё пустые.'),
  share: q('Take away one cup’s worth at a time. Count how many times you can do it.',
    'Atlej pa vienam traukam. Saskaiti, cik reižu tas izdodas.',
    'Отливай по одной порции. Сосчитай, сколько раз это получится.'),
  litre: q('Millilitres are tiny, good for drops of medicine. A litre is much bigger: it holds a thousand of them.',
    'Mililitrs ir pavisam mazs, kā daži pilieni. Litrs ir daudz lielāks: tajā ietilpst tūkstotis mililitru.',
    'Миллилитр крошечный, как несколько капель. Литр намного больше: в нём тысяча миллилитров.'),
  stand: q('Read what is asked. Putting together means add. Filling up means count to the top.',
    'Izlasi, ko jautā. Saliekot kopā, saskaiti. Pielejot pilnu, skaiti līdz augšai.',
    'Прочитай вопрос. Если вливают вместе, складывай. Если доливают, считай до верха.'),
};

const NOW = q('How many cups of water are in the jug?', 'Cik krūžu ūdens ir mērtraukā?', 'Сколько чашек воды в кувшине?');
const FULLJUG = q('This jug is full. How many cups are inside?', 'Mērtrauks ir pilns. Cik krūžu tajā ir?', 'Кувшин полный. Сколько в нём чашек?');
const ROOM = q('How many more cups will fill this jug?', 'Cik krūžu vēl jāpielej līdz pilnam?', 'Сколько чашек ещё долить доверху?');
const MLNOW = q('How many millilitres of water are in the jug?', 'Cik mililitru ūdens ir mērtraukā?', 'Сколько миллилитров воды в кувшине?');
const TOGETHER = q('Both go into the jug. How many cups is that now?', 'Abus salej mērtraukā. Cik krūžu tur tagad ir?', 'Всё вливают в кувшин. Сколько теперь чашек?');
const TOGETHER_ML = q('Both go into the jug. How many millilitres?', 'Abus salej mērtraukā. Cik mililitru?', 'Всё вливают в кувшин. Сколько миллилитров?');
const MLROOM = q('How many more millilitres fill the jug?', 'Cik mililitru vēl pietrūkst līdz pilnam?', 'Сколько миллилитров ещё долить доверху?');
const bowlQ = n => q(`Each bowl takes ${n} ${n === 1 ? 'cup' : 'cups'}. How many bowls can we fill?`, `Katrā bļodiņā ielej ${n} ${n === 1 ? 'krūzi' : 'krūzes'}. Cik bļodiņu varam piepildīt?`, `В каждую миску входит ${n} ${n === 1 ? 'чашка' : 'чашки'}. Сколько мисок мы наполним?`);
const glassQ = n => q(`Each glass takes ${n} ml. How many glasses can we fill?`, `Glāzē ielej ${n} ml. Cik glāžu varam piepildīt?`, `В стакан входит ${n} мл. Сколько стаканов мы наполним?`);
const HOWL = q('How many litres of water is this?', 'Cik litru ūdens šeit ir?', 'Сколько здесь литров воды?');

const dailyCups = i => { const cap = 4 + i % 4; return read(1 + (i * 3) % cap, cap, NOW, undefined, CUPS); };
const dailyFull = i => i % 2 ? space(1 + i % 3, 4 + Math.floor(i / 4), ROOM, undefined, CUPS) : read(3 + i / 2, 3 + i / 2, FULLJUG, undefined, CUPS);
const dailyMarks = i => i < 4 ? read(100 * (i + 1), 500, MLNOW, undefined, BY100) : read(100 * (i - 2), 1000, MLNOW);
const dailyPour = i => { const a = 1 + i % 3, b = 1 + Math.floor(i / 3); return pour(a, b, [4, 5], TOGETHER, undefined, CUPS); };
const dailyRoom = i => i < 6 ? space(1 + i % 4, 5 + Math.floor(i / 4), ROOM, undefined, CUPS) : space(100 * (i - 5), 800 + 100 * (i % 3), MLROOM);
const dailyShare = i => { const each = 1 + i % 3, n = 2 + Math.floor(i / 3); return servings(each * n + (each > 1 && i > 8 ? 1 : 0), each, bowlQ(each), undefined, BOWLS); };
const dailyLitres = i => { const n = 1 + i % 4; return litres(n * 1000, 4000 + 1000 * Math.floor(i / 4), HOWL, [n % 4 + 1, (n + 1) % 4 + 1]); };
const dailyStand = i => i % 3 === 0 ? dailyPour(i) : i % 3 === 1 ? dailyRoom(i) : dailyShare(i);

export const EASY_CAPACITY = {
  [id(1)]: {
    title: q('Full, empty, half full', 'Pilns, tukšs, līdz pusei', 'Полный, пустой, наполовину'),
    description: q('Say how full a glass, bowl or jug is.', 'Pasaki, cik pilns ir trauks.', 'Скажи, насколько полна посуда.'),
    challenge: { title: q('Room for more', 'Vēl ir vieta', 'Есть ещё место'), description: q('Find the glass with the most room.', 'Atrodi glāzi, kurā vēl visvairāk vietas.', 'Найди стакан, где больше всего места.') },
    hint: HINT.full,
    puzzles: [
      story(q('How full is the cat’s bowl?', 'Cik pilna ir kaķa bļodiņa?', 'Насколько полна миска кота?'),
        three(EMPTY_F, FULL_F, HALF_F), q('Nothing is left inside, so the bowl is empty.', 'Iekšā nekā nav palicis, tāpēc bļodiņa ir tukša.', 'Внутри ничего не осталось, значит, миска пустая.'),
        fullness('bowl', 'milk', [0], q('You can see the bowl’s bottom.', 'Var redzēt bļodiņas dibenu.', 'Видно дно миски.'))),
      story(q('Anna poured some milk. How full is her glass?', 'Anna ielēja pienu. Cik pilna ir viņas glāze?', 'Анна налила молоко. Насколько полон её стакан?'),
        three(FULL, HALF, EMPTY), q('The milk reaches the top, so the glass is full.', 'Piens sniedzas līdz augšai, tāpēc glāze ir pilna.', 'Молоко доходит доверху, значит, стакан полный.'),
        fullness('glass', 'milk', [1], q('Milk reaches the rim.', 'Piens sniedzas līdz glāzes malai.', 'Молоко доходит до края стакана.'))),
      read(3, 3, q('Anna’s jug is full to the top. How many cups are inside?', 'Annas mērtrauks ir pilns līdz augšai. Cik krūžu tajā ir?', 'Кувшин Анны полон до краёв. Сколько в нём чашек?'), undefined, CUPS),
      story(q('Max poured some juice. How full is his glass?', 'Makss ielēja sulu. Cik pilna ir viņa glāze?', 'Макс налил сок. Насколько полон его стакан?'),
        three(HALF, FULL, EMPTY), q('The middle is halfway up, so the glass is half full.', 'Līdz vidum nozīmē līdz pusei, tāpēc glāze ir pilna līdz pusei.', 'Середина — это половина, значит, стакан наполовину полный.'),
        fullness('glass', 'juice', [0.5], q('The juice reaches the middle.', 'Sula sniedzas līdz glāzes vidum.', 'Сок доходит до середины стакана.'))),
      read(2, 4, q('Max filled his jug halfway. How many cups are in it?', 'Makss piepildīja mērtrauku līdz pusei. Cik krūžu tajā ir?', 'Макс налил в кувшин до половины. Сколько в нём чашек?'), undefined, CUPS),
      read(4, 4, q('The soup jug is full to the brim. How many cups?', 'Zupas mērtrauks ir pilns līdz malām. Cik krūžu?', 'Кувшин с супом полон до краёв. Сколько чашек?'), undefined, CUPS),
      space(2, 4, q('The cat’s jug is half empty. How many cups still fit?', 'Kaķa mērtrauks ir tukšs līdz pusei. Cik krūžu vēl ietilps?', 'Кувшин кота наполовину пуст. Сколько чашек ещё войдёт?'), undefined, CUPS),
      story(q('Which glass has the most room for more juice?', 'Kurā glāzē vēl ir visvairāk vietas sulai?', 'В каком стакане осталось больше всего места для сока?'),
        three(q('The empty one', 'Tukšajā', 'В пустом'), q('The half full one', 'Līdz pusei pilnajā', 'В наполовину полном'), q('The full one', 'Pilnajā', 'В полном')),
        q('An empty glass has all its room free. A full one has none.', 'Tukšā glāzē visa vieta ir brīva. Pilnā vietas nav.', 'В пустом стакане свободно всё место. В полном места нет.'), { ...TWO,
          ...fullness('glass', 'juice', [0, 0.5, 1], q('Three equal glasses. No juice, juice to the middle, juice to the rim.', 'Trīs vienādas glāzes. Bez sulas, ar sulu līdz vidum, ar sulu līdz malai.', 'Три одинаковых стакана. Без сока, с соком до середины, с соком до края.')) }),
      read(5, 5, q('The jug for the plants is full. How many cups?', 'Mērtrauks puķēm ir pilns. Cik krūžu?', 'Кувшин для цветов полный. Сколько чашек?'), undefined, CUPS),
      space(1, 3, q('Max tops up the jug. How many more cups fit?', 'Makss pielej mērtrauku. Cik krūžu vēl ietilps?', 'Макс доливает кувшин. Сколько чашек ещё войдёт?'), undefined, CUPS),
    ],
    daily: dailyFull,
  },
  [id(2)]: {
    title: q('Which holds more?', 'Kurā ietilpst vairāk?', 'Куда войдёт больше?'),
    description: q('Compare how much different things hold.', 'Salīdzini, cik dažādos traukos ietilpst.', 'Сравни, сколько вмещает разная посуда.'),
    challenge: { title: q('The biggest of three', 'Lielākais no trim', 'Самая большая из трёх'), description: q('Pick the one that holds most.', 'Atrodi trauku, kurā ietilpst visvairāk.', 'Найди посуду, куда входит больше всего.') },
    hint: HINT.holds,
    puzzles: [
      story(q('Which holds more water, a bath or a cup?', 'Kur ietilpst vairāk ūdens: vannā vai krūzē?', 'Куда войдёт больше воды: в ванну или в чашку?'),
        three(BATH, CUP, SAME), q('A bath is far bigger, so it holds more.', 'Vanna ir daudz lielāka, tāpēc tajā ietilpst vairāk.', 'Ванна намного больше, поэтому в неё входит больше.')),
      story(q('A spoon, a mug, a bucket. Which holds most?', 'Karote, krūzīte, spainis. Kur ietilpst visvairāk?', 'Ложка, кружка, ведро. Куда войдёт больше всего?'),
        three(BUCKET, MUG, SPOON), q('A bucket is the biggest of the three.', 'Spainis ir lielākais no šiem trim.', 'Ведро самое большое из трёх.')),
      read(3, 5, q('Anna has water for tea in her jug. How many cups?', 'Annai mērtraukā ir ūdens tējai. Cik krūžu?', 'У Анны в кувшине вода для чая. Сколько чашек?'), undefined, CUPS),
      story(q('Anna’s jug holds 3 cups, Max’s holds 5. Which holds more?', 'Annas mērtraukā ietilpst 3 krūzes, Maksa mērtraukā 5. Kurā vairāk?', 'В кувшин Анны входят 3 чашки, в кувшин Макса 5. Чей больше?'),
        three(MAX, ANNA, SAME), q('5 cups are more than 3 cups, so Max’s jug holds more.', '5 krūzes ir vairāk nekā 3, tāpēc Maksa mērtraukā ietilpst vairāk.', '5 чашек больше, чем 3, значит, кувшин Макса вмещает больше.')),
      story(q('Look at the juice glass. How full is it?', 'Aplūko sulas glāzi. Cik pilna tā ir?', 'Посмотри на стакан для сока. Насколько он полон?'),
        three(EMPTY, HALF, FULL), q('No juice at all means the glass is empty.', 'Ja nav ne piles, glāze ir tukša.', 'Ни капли, значит, стакан пустой.'), { review: id(1),
          ...fullness('glass', 'juice', [0], q('You can see the bottom. There is no juice.', 'Var redzēt glāzes dibenu. Sulas nav.', 'Видно дно стакана. Сока нет.')) }),
      read(5, 5, q('Max’s jug is full. How many cups does it hold?', 'Maksa mērtrauks ir pilns. Cik krūžu tajā ietilpst?', 'Кувшин Макса полный. Сколько чашек он вмещает?'), undefined, CUPS),
      read(6, 6, q('The cat’s big jug is full. How many cups?', 'Kaķa lielais mērtrauks ir pilns. Cik krūžu?', 'Большой кувшин кота полный. Сколько чашек?'), undefined, CUPS),
      story(q('Max counts: pot 6 cups, pan 2, jug 4. Which holds most?', 'Makss skaita: katls 6 krūzes, panna 2, krūka 4. Kur visvairāk?', 'Макс считает: кастрюля 6 чашек, сковорода 2, кувшин 4. Где больше всего?'),
        three(POT, PAN, JUG), q('6 is the biggest number, so the pot holds the most.', '6 ir lielākais skaitlis, tāpēc katlā ietilpst visvairāk.', '6 — самое большое число, значит, в кастрюлю входит больше всего.'), TWO),
      read(4, 6, q('This jug waters the plants. How many cups?', 'Ar šo ūdeni laistīs puķes. Cik krūžu?', 'Этой водой польют цветы. Сколько чашек?'), undefined, CUPS),
      space(3, 5, q('Anna tops up her jug. How many more cups fit?', 'Anna pielej savu mērtrauku. Cik krūžu vēl ietilps?', 'Анна доливает свой кувшин. Сколько чашек ещё войдёт?'), undefined, { ...CUPS, review: id(1) }),
    ],
    daily: i => read(3 + i % 6, 3 + i % 6 + Math.floor(i / 6), q('How many cups of water does this jug have?', 'Cik krūžu ūdens ir šajā mērtraukā?', 'Сколько чашек воды в этом кувшине?'), undefined, CUPS),
  },
  [id(3)]: {
    title: q('Count the cups', 'Saskaiti krūzes', 'Считай чашки'),
    description: q('Count the cup marks on a jug.', 'Saskaiti krūžu iedaļas uz mērtrauka.', 'Считай деления с чашками на кувшине.'),
    challenge: { title: q('The tall jug', 'Garais mērtrauks', 'Высокий кувшин'), description: q('Count up a tall jug.', 'Saskaiti iedaļas garā mērtraukā.', 'Сосчитай деления на высоком кувшине.') },
    hint: HINT.count,
    puzzles: [
      read(1, 4, q('Max pours water into the jug. How many cups is that?', 'Makss ielej mērtraukā ūdeni. Cik krūžu tas ir?', 'Макс наливает воду в кувшин. Сколько это чашек?'), undefined, CUPS),
      read(2, 4, q('The cat checks the jug. How many cups of water?', 'Kaķis pārbauda mērtrauku. Cik krūžu ūdens tajā ir?', 'Кот проверяет кувшин. Сколько в нём чашек воды?'), undefined, CUPS),
      read(3, 4, q('Anna pours water for soup. How many cups?', 'Anna ielej ūdeni zupai. Cik krūžu?', 'Анна налила воду для супа. Сколько чашек?'), undefined, CUPS),
      read(4, 6, q('The cat waits for its water. How many cups are there?', 'Kaķis gaida savu ūdeni. Cik krūžu tur ir?', 'Кот ждёт свою воду. Сколько тут чашек?'), undefined, CUPS),
      story(q('Which holds more, a bucket or a mug?', 'Kur ietilpst vairāk: spainī vai krūzītē?', 'Куда войдёт больше: в ведро или кружку?'),
        three(BUCKET, MUG, SAME), q('A bucket is much bigger than a mug.', 'Spainis ir daudz lielāks par krūzīti.', 'Ведро намного больше кружки.'), { review: id(2) }),
      read(5, 6, q('The cat counts the cup marks. How many cups?', 'Kaķis skaita krūžu iedaļas. Cik krūžu?', 'Кот считает деления с чашками. Сколько чашек?'), undefined, CUPS),
      read(6, 8, q('Anna fills a jug for tea. How many cups?', 'Anna gatavo ūdeni tējai. Cik krūžu?', 'Анна налила воду для чая. Сколько чашек?'), undefined, CUPS),
      read(7, 8, q('The jug is almost full. How many cups are in it?', 'Mērtrauks ir gandrīz pilns. Cik krūžu tajā ir?', 'Кувшин почти полный. Сколько в нём чашек?'), undefined, { ...CUPS, ...TWO }),
      read(5, 7, q('Max looks at the water. How many cups?', 'Makss skatās uz ūdeni. Cik krūžu?', 'Макс смотрит на воду. Сколько чашек?'), undefined, CUPS),
      read(7, 7, q('The cat guards a full jug. How many cups does it hold?', 'Kaķis sargā pilnu mērtrauku. Cik krūžu tajā ietilpst?', 'Кот сторожит полный кувшин. Сколько чашек в него входит?'), undefined, { ...CUPS, review: id(2) }),
    ],
    daily: dailyCups,
  },
  [id(4)]: {
    title: q('More cups, more room', 'Vairāk krūžu, vairāk vietas', 'Больше чашек, больше места'),
    description: q('The one that takes more cups holds more.', 'Kur salej vairāk krūžu, tur ietilpst vairāk.', 'Куда входит больше чашек, то и вмещает больше.'),
    challenge: { title: q('How much bigger?', 'Par cik lielāks?', 'На сколько больше?'), description: q('Find how many more cups fit.', 'Uzzini, par cik krūzēm vairāk ietilpst.', 'Узнай, на сколько чашек больше войдёт.') },
    hint: HINT.more,
    puzzles: [
      read(6, 8, q('Max pours water from the pot into the jug. How many cups?', 'Makss ielēja mērtraukā ūdeni no katla. Cik krūžu?', 'Макс перелил в кувшин воду из кастрюли. Сколько чашек?'), undefined, CUPS),
      story(q('A vase takes 7 cups, a bucket 9. Which holds less?', 'Vāzē ietilpst 7 krūzes, spainī 9. Kur mazāk?', 'В вазу входит 7 чашек, в ведро 9. Куда меньше?'),
        three(q('The vase', 'Vāzē', 'В вазу'), q('The bucket', 'Spainī', 'В ведро'), SAME), q('7 is less than 9, so the vase holds less.', '7 ir mazāk nekā 9, tāpēc vāzē ietilpst mazāk.', '7 меньше, чем 9, значит, ваза вмещает меньше.')),
      read(4, 8, q('Now Max pours water from the pan. How many cups?', 'Tagad Makss mērtraukā ielej ūdeni no pannas. Cik krūžu?', 'Теперь Макс переливает в кувшин воду из сковороды. Сколько чашек?'), undefined, CUPS),
      story(q('The pot gave 6 cups, the pan 4. Which holds more?', 'No katla sanāca 6 krūzes, no pannas 4. Kur vairāk?', 'Из кастрюли вышло 6 чашек, из сковороды 4. Что больше?'),
        three(POT, PAN, SAME), q('6 cups are more than 4, so the pot holds more.', '6 krūzes ir vairāk nekā 4, tāpēc katlā ietilpst vairāk.', '6 чашек больше, чем 4, значит, кастрюля вмещает больше.')),
      read(3, 6, q('Anna counts the cups in the jug. How many are there?', 'Anna skaita krūzes mērtraukā. Cik to ir?', 'Анна считает чашки в кувшине. Сколько их?'), undefined, { ...CUPS, review: id(3) }),
      read(7, 8, q('Soup from the pot goes into the jug. How many cups?', 'Zupu no katla ielej mērtraukā. Cik krūžu?', 'Суп из кастрюли переливают в кувшин. Сколько чашек?'), undefined, CUPS),
      read(5, 8, q('Anna empties her vase into the jug. How many cups?', 'Anna mērtraukā izlej ūdeni no vāzes. Cik krūžu?', 'Анна переливает воду из вазы в кувшин. Сколько чашек?'), undefined, CUPS),
      story(q('A pot takes 9 cups, a pan 5. How many more?', 'Katlā ietilpst 9 krūzes, pannā 5. Par cik vairāk?', 'В кастрюлю входит 9 чашек, в сковороду 5. На сколько больше?'),
        three(4, 5, 14), q('Count up from 5 to 9: that is 4 more.', 'No 5 līdz 9 jāpieskaita 4.', 'От 5 до 9 нужно досчитать 4.'), TWO),
      space(5, 8, q('Max wants the jug full. How many more cups fit?', 'Makss grib pilnu mērtrauku. Cik krūžu vēl ietilpst?', 'Макс хочет полный кувшин. Сколько чашек ещё войдёт?'), undefined, CUPS),
      read(2, 5, q('The cat’s water is here. How many cups?', 'Šis ir kaķa ūdens. Cik krūžu?', 'Это вода для кота. Сколько чашек?'), undefined, { ...CUPS, review: id(3) }),
    ],
    daily: i => read(2 + i % 7, 8 + Math.floor(i / 7), q('A pot of water goes into the jug. How many cups?', 'Katla ūdeni ielej mērtraukā. Cik krūžu?', 'Воду из кастрюли переливают в кувшин. Сколько чашек?'), undefined, CUPS),
  },
  [id(5)]: {
    title: q('Marks on the jug', 'Iedaļas uz mērtrauka', 'Деления на кувшине'),
    description: q('Read cups first, then millilitres in hundreds.', 'Vispirms nolasi krūzes, tad mililitrus pa simtiem.', 'Сначала читай чашки, потом миллилитры сотнями.'),
    challenge: { title: q('Between the numbers', 'Starp skaitļiem', 'Между числами'), description: q('Read a mark with no number.', 'Nolasi iedaļu, pie kuras nav skaitļa.', 'Прочитай деление без числа.') },
    hint: HINT.marks,
    puzzles: [
      read(2, 5, q('Anna’s jug has some water. How many cups?', 'Annas mērtraukā ir ūdens. Cik krūžu?', 'В кувшине Анны есть вода. Сколько чашек?'), undefined, CUPS),
      read(4, 5, q('Max reads the marks on the jug. How many cups?', 'Makss nolasa iedaļas uz mērtrauka. Cik krūžu?', 'Макс читает деления на кувшине. Сколько чашек?'), undefined, CUPS),
      read(100, 500, q('Now the marks show millilitres. How much water is in the jug?', 'Tagad iedaļas rāda mililitrus. Cik ūdens ir mērtraukā?', 'Теперь деления в миллилитрах. Сколько воды в кувшине?'), undefined, BY100),
      read(300, 500, q('Max pours water into the jug. How many millilitres?', 'Makss ielej mērtraukā ūdeni. Cik mililitru?', 'Макс налил воду в кувшин. Сколько миллилитров?'), undefined, BY100),
      read(4, 8, q('The cat’s big jug has water. How many cups?', 'Kaķa lielajā mērtraukā ir ūdens. Cik krūžu?', 'В большом кувшине кота вода. Сколько чашек?'), undefined, { ...CUPS, review: id(4) }),
      read(400, 500, q('Anna measures milk. How many millilitres?', 'Anna mēra pienu. Cik mililitru?', 'Анна отмеряет молоко. Сколько миллилитров?'), undefined, BY100),
      read(600, 1000, q('Max measures juice. How many millilitres?', 'Makss mēra sulu. Cik mililitru?', 'Макс отмеряет сок. Сколько миллилитров?'), undefined),
      read(700, 1000, q('The water is between two numbers. How many millilitres?', 'Ūdens ir starp diviem skaitļiem. Cik mililitru?', 'Вода между двумя числами. Сколько миллилитров?'), undefined, TWO),
      read(500, 1000, q('The cat helps measure water for soup. How many millilitres?', 'Kaķis palīdz izmērīt ūdeni zupai. Cik mililitru?', 'Кот помогает отмерить воду для супа. Сколько миллилитров?'), undefined),
      read(6, 6, q('The water from the vase fills the jug. How many cups?', 'Ūdens no vāzes piepildīja mērtrauku. Cik krūžu?', 'Вода из вазы заполнила кувшин. Сколько чашек?'), undefined, { ...CUPS, review: id(4) }),
    ],
    daily: dailyMarks,
  },
  [id(6)]: {
    title: q('Pour them together', 'Salej kopā', 'Слей вместе'),
    description: q('Add two amounts of water in one jug.', 'Saskaiti divus ūdens daudzumus vienā mērtraukā.', 'Сложи два объёма воды в одном кувшине.'),
    challenge: { title: q('A big mix', 'Lielais maisījums', 'Большая смесь'), description: q('Add two amounts in millilitres.', 'Saskaiti divus daudzumus mililitros.', 'Сложи два объёма в миллилитрах.') },
    hint: HINT.pour,
    puzzles: [
      pour(1, 2, [3, 3], q('Anna pours both into the jug. How many cups?', 'Anna abus ielej mērtraukā. Cik krūžu?', 'Анна вливает всё в кувшин. Сколько чашек?'), undefined, CUPS),
      pour(2, 2, [3, 3], q('Max pours twice into the jug. How many cups now?', 'Makss mērtraukā ielej ūdeni divreiz. Cik krūžu tagad?', 'Макс наливает в кувшин два раза. Сколько чашек теперь?'), undefined, CUPS),
      pour(3, 2, [4, 4], q('Anna mixes juice and water. How many cups?', 'Anna sajauc sulu ar ūdeni. Cik krūžu?', 'Анна смешала сок и воду. Сколько чашек?'), undefined, CUPS),
      pour(4, 3, [5, 5], q('The cat’s soup gets both. How many cups?', 'Kaķa zupā ielej abus. Cik krūžu?', 'В суп для кота вливают всё. Сколько чашек?'), undefined, CUPS),
      read(400, 500, MLNOW, undefined, { ...BY100, review: id(5) }),
      pour(100, 200, [300, 300], TOGETHER_ML, undefined, BY100),
      pour(200, 300, [400, 400], q('Anna pours both. How many millilitres?', 'Anna salej abus. Cik mililitru?', 'Анна наливает всё вместе. Сколько миллилитров?'), undefined),
      pour(400, 300, [500, 500], q('Max makes lemonade. How many millilitres in all?', 'Makss taisa limonādi. Cik mililitru kopā?', 'Макс делает лимонад. Сколько миллилитров всего?'), undefined, TWO),
      pour(100, 400, [400, 600], q('Max waters a plant with both cans. How many millilitres?', 'Makss aplaista puķi ar abām kannām. Cik mililitru?', 'Макс поливает цветок из обеих леек. Сколько миллилитров?'), undefined),
      read(800, 1000, q('How many millilitres does the cat see here?', 'Cik mililitru ūdens šeit redz kaķis?', 'Сколько миллилитров воды видит тут кот?'), undefined, { review: id(5) }),
    ],
    daily: dailyPour,
  },
  [id(7)]: {
    title: q('How much more?', 'Cik vēl pietrūkst?', 'Сколько ещё долить?'),
    description: q('Count from the water up to the top.', 'Skaiti no ūdens līmeņa līdz augšai.', 'Считай от воды до самого верха.'),
    challenge: { title: q('The thirsty jug', 'Izslāpušais mērtrauks', 'Жадный кувшин'), description: q('Find the missing millilitres.', 'Atrodi trūkstošos mililitrus.', 'Найди недостающие миллилитры.') },
    hint: HINT.room,
    puzzles: [
      space(3, 4, q('Anna’s jug is not full yet. How many more cups fill it?', 'Annas mērtrauks vēl nav pilns. Cik krūžu vēl jāpielej?', 'Кувшин Анны ещё не полный. Сколько чашек долить доверху?'), undefined, CUPS),
      space(2, 5, q('The cat wants a full jug. How many cups must go in?', 'Kaķis grib pilnu mērtrauku. Cik krūžu jāpielej?', 'Кот хочет полный кувшин. Сколько чашек долить?'), undefined, CUPS),
      space(1, 5, q('Anna fills it up. How many cups does she add?', 'Anna pielej mērtrauku pilnu. Cik krūžu viņa pielej?', 'Анна доливает доверху. Сколько чашек она добавит?'), undefined, CUPS),
      space(3, 8, q('Max needs it full. How many more cups?', 'Maksam vajag pilnu mērtrauku. Cik krūžu vēl?', 'Максу нужен полный кувшин. Сколько чашек ещё?'), undefined, CUPS),
      pour(2, 3, [4, 4], q('Max tips both into the jug. How many cups?', 'Makss abus ielej mērtraukā. Cik krūžu?', 'Макс наливает обе порции в кувшин. Сколько чашек?'), undefined, { ...CUPS, review: id(6) }),
      space(400, 500, q('How many more millilitres fill the jug?', 'Cik mililitru vēl pietrūkst līdz pilnam?', 'Сколько миллилитров ещё долить доверху?'), undefined, BY100),
      space(300, 500, q('The cat’s jug needs filling. How many millilitres?', 'Kaķa mērtrauks jāpielej pilns. Cik mililitru?', 'Кувшин кота надо долить. Сколько миллилитров?'), undefined, BY100),
      space(500, 1200, q('Anna fills the big jug. How many millilitres more?', 'Anna pilda lielo mērtrauku. Cik mililitru vēl?', 'Анна наполняет большой кувшин. Сколько миллилитров ещё?'), [800, 600], TWO),
      space(700, 1000, q('Soup needs a full jug. How many millilitres more?', 'Zupai vajag pilnu mērtrauku. Cik mililitru vēl?', 'Для супа нужен полный кувшин. Сколько миллилитров ещё?'), undefined),
      pour(300, 100, [300, 300], q('Max pours both into the jug. How many millilitres?', 'Makss abus ielej mērtraukā. Cik mililitru?', 'Макс вливает обе порции в кувшин. Сколько миллилитров?'), undefined, { ...BY100, review: id(6) }),
    ],
    daily: dailyRoom,
  },
  [id(8)]: {
    title: q('Fill equal cups', 'Pildi vienādus traukus', 'Разливай поровну'),
    description: q('Count how many equal bowls or cups you can fill.', 'Saskaiti, cik vienādu trauku vari piepildīt.', 'Сосчитай, сколько одинаковых порций выйдет.'),
    challenge: { title: q('A thirsty table', 'Izslāpušais galds', 'Гости хотят пить'), description: q('Fill equal glasses from one jug.', 'Pildi vienādas glāzes no viena mērtrauka.', 'Наполни равные стаканы из одного кувшина.') },
    hint: HINT.share,
    puzzles: [
      servings(4, 2, bowlQ(2), undefined, BOWLS),
      servings(6, 2, q('Anna gives each bowl 2 cups. How many bowls can she fill?', 'Anna katrā bļodiņā ielej 2 krūzes. Cik bļodiņu viņa var piepildīt?', 'Анна наливает в каждую миску по 2 чашки. Сколько мисок она наполнит?'), undefined, BOWLS),
      servings(8, 2, q('Max puts 2 cups of juice in each bowl. How many bowls?', 'Makss katrā bļodiņā ielej 2 krūzes sulas. Cik bļodiņu sanāk?', 'Макс наливает в каждую миску по 2 чашки сока. Сколько мисок выйдет?'), undefined, BOWLS),
      servings(9, 3, q('A cat bowl takes 3 cups. How many bowls can we fill?', 'Kaķa bļodiņā ietilpst 3 krūzes. Cik bļodiņu varam piepildīt?', 'В миску для кота входит 3 чашки. Сколько мисок мы наполним?'), undefined, BOWLS),
      space(2, 6, q('Anna wants the jug full. How many more cups?', 'Anna grib pilnu mērtrauku. Cik krūžu vēl?', 'Анна хочет полный кувшин. Сколько чашек ещё?'), undefined, { ...CUPS, review: id(7) }),
      servings(300, 100, glassQ(100), undefined),
      servings(600, 200, q('Anna pours 200 ml per glass. How many glasses?', 'Anna glāzē lej 200 ml limonādes. Cik glāžu?', 'Анна льёт по 200 мл в стакан. Сколько стаканов?'), undefined),
      servings(800, 200, q('Max fills glasses of 200 ml. How many can he fill?', 'Makss pilda 200 ml glāzes. Cik viņš piepildīs?', 'Макс наполняет стаканы по 200 мл. Сколько выйдет?'), undefined, TWO),
      servings(500, 100, q('The cat pours 100 ml per cup. How many cups?', 'Kaķis katrā krūzē lej 100 ml piena. Cik krūžu?', 'Кот льёт по 100 мл в чашку. Сколько чашек?'), undefined),
      space(200, 600, q('Max tops up the jug. How many millilitres more?', 'Makss pielej mērtrauku. Cik mililitru vēl?', 'Макс доливает кувшин. Сколько миллилитров ещё?'), undefined, { review: id(7) }),
    ],
    daily: dailyShare,
  },
  [id(9)]: {
    title: q('Litres and millilitres', 'Litri un mililitri', 'Литры и миллилитры'),
    description: q('Litres for big things, millilitres for tiny ones.', 'Lieliem daudzumiem litri, maziem mililitri.', 'Для большого литры, для маленького миллилитры.'),
    challenge: { title: q('Litre against drops', 'Litrs pret pilieniem', 'Литр против капель'), description: q('Compare a litre with millilitres.', 'Salīdzini litru ar mililitriem.', 'Сравни литр с миллилитрами.') },
    hint: HINT.litre,
    puzzles: [
      story(q('Which one holds about a litre?', 'Kurā ietilpst apmēram viens litrs?', 'Куда входит около одного литра?'),
        three(q('A big bottle', 'Lielā pudelē', 'В большую бутылку'), q('A spoon', 'Karotē', 'В ложку'), q('A bath', 'Vannā', 'В ванну')),
        q('A big drink bottle holds about a litre. A bath holds far more.', 'Lielā dzēriena pudelē ir apmēram litrs. Vannā ietilpst daudz vairāk.', 'В большой бутылке около литра. В ванну входит намного больше.')),
      story(q('What do you measure in millilitres?', 'Ko mēra mililitros?', 'Что измеряют в миллилитрах?'),
        three(q('Medicine on a spoon', 'Zāles karotē', 'Лекарство в ложке'), q('Water in a pool', 'Ūdeni baseinā', 'Воду в бассейне'), q('Water in a bath', 'Ūdeni vannā', 'Воду в ванне')),
        q('A spoon holds only a tiny amount, so millilitres fit.', 'Karotē ietilpst pavisam maz, tāpēc der mililitri.', 'В ложке совсем мало, поэтому подходят миллилитры.')),
      litres(1000, 4000, q('Max measures water for the bucket. How many litres now?', 'Makss mēra ūdeni spainim. Cik litru ir mērtraukā?', 'Макс отмеряет воду для ведра. Сколько литров в кувшине?'), [2, 3]),
      story(q('How do we measure water for a bath?', 'Kā mēra ūdeni vannā?', 'В чём меряют воду для ванны?'),
        three(LITRES, MILLI, CENTI), q('A bath is big, so we count its water in litres.', 'Vanna ir liela, tāpēc ūdeni skaita litros.', 'Ванна большая, поэтому воду считают литрами.')),
      servings(6, 3, q('Each of Anna’s bowls takes 3 cups. How many can she fill?', 'Annas bļodiņā ietilpst 3 krūzes. Cik bļodiņu viņa var piepildīt?', 'В миску Анны входит 3 чашки. Сколько мисок она сможет наполнить?'), undefined, { ...BOWLS, review: id(8) }),
      litres(2000, 4000, q('Water for the cat’s tank is in the jug. How many litres?', 'Mērtraukā ir ūdens kaķa akvārijam. Cik litru?', 'В кувшине вода для аквариума кота. Сколько литров?'), [1, 4]),
      litres(3000, 4000, q('Anna waters the garden. How many litres are in the jug?', 'Anna laistīs dārzu. Cik litru ir mērtraukā?', 'Анна польёт сад. Сколько литров в кувшине?'), [2, 4]),
      story(q('Which is more, one litre or 10 millilitres?', 'Kas ir vairāk: viens litrs vai 10 mililitri?', 'Что больше: один литр или 10 миллилитров?'),
        three(q('One litre', 'Viens litrs', 'Один литр'), q('10 millilitres', '10 mililitri', '10 миллилитров'), SAME),
        q('A litre is a thousand millilitres, far more than 10.', 'Litrā ir tūkstotis mililitru, daudz vairāk nekā 10.', 'В литре тысяча миллилитров, это намного больше, чем 10.'), TWO),
      litres(4000, 4000, q('The soup jug is full. How many litres?', 'Zupas mērtrauks ir pilns. Cik litru?', 'Кувшин с супом полный. Сколько литров?'), [2, 3]),
      servings(400, 200, q('Anna’s glasses take 200 ml each. How many can she fill?', 'Annas glāzēs ielej pa 200 ml. Cik glāžu viņa var piepildīt?', 'В стакан Анны входит 200 мл. Сколько стаканов она наполнит?'), undefined, { review: id(8) }),
    ],
    daily: dailyLitres,
  },
  [id(10)]: {
    title: q('The lemonade stand', 'Limonādes stends', 'Лимонадный ларёк'),
    description: q('Mix, pour and sell lemonade with the cat.', 'Jauc, lej un pārdod limonādi kopā ar kaķi.', 'Смешивай, наливай и продавай лимонад с котом.'),
    challenge: { title: q('Closing time', 'Stends veras ciet', 'Пора закрываться'), description: q('Count what is left after selling.', 'Saskaiti, kas palika pēc pārdošanas.', 'Посчитай, что осталось после продажи.') },
    hint: HINT.stand,
    puzzles: [
      pour(2, 1, [3, 3], q('Anna mixes lemon juice and water. How many cups?', 'Anna sajauc citronu sulu ar ūdeni. Cik krūžu?', 'Анна смешивает лимонный сок и воду. Сколько чашек?'), undefined, CUPS),
      read(5, 8, q('Max sold some lemonade. How many cups are left?', 'Makss pārdeva daļu limonādes. Cik krūžu palika?', 'Макс продал часть лимонада. Сколько чашек осталось?'), undefined, CUPS),
      servings(900, 300, q('Anna pours 300 ml into each glass. How many glasses?', 'Anna katrā glāzē ielej 300 ml. Cik glāžu sanāk?', 'Анна наливает в каждый стакан по 300 мл. Сколько стаканов выйдет?'), undefined),
      space(5, 8, q('The cat’s stand needs a full jug. How many cups to add?', 'Kaķa stendam vajag pilnu mērtrauku. Cik krūžu pieliet?', 'Ларьку кота нужен полный кувшин. Сколько чашек долить?'), undefined, CUPS),
      litres(2000, 4000, q('Anna carries water to the stand. How many litres?', 'Anna nes ūdeni uz stendu. Cik litru tur ir?', 'Анна несёт воду к ларьку. Сколько литров?'), [1, 3], { review: id(9) }),
      pour(200, 300, [300, 400], q('Syrup and water make lemonade. How many millilitres?', 'Sīrups un ūdens kopā dod limonādi. Cik mililitru?', 'Сироп и вода вместе дают лимонад. Сколько миллилитров?'), undefined),
      servings(8, 2, q('Max fills party bowls with juice, 2 cups each. How many bowls?', 'Makss ar sulu pilda svētku bļodas, katrā 2 krūzes. Cik bļodu?', 'Макс наливает сок в миски, по 2 чашки в каждую. Сколько мисок?'), undefined, BOWLS),
      story(q('Max had 7 cups. He sold 2, then 3. How many left?', 'Maksam bija 7 krūzes. Pārdeva 2, tad 3. Cik palika?', 'У Макса было 7 чашек. Продал 2, потом 3. Сколько осталось?'),
        three(2, 5, 4), q('7 − 2 = 5, then 5 − 3 = 2 cups.', '7 − 2 = 5, tad 5 − 3 = 2 krūzes.', '7 − 2 = 5, потом 5 − 3 = 2 чашки.'), TWO),
      space(600, 1000, q('Anna tops up the lemonade jug. How many millilitres?', 'Anna pielej limonādes mērtrauku pilnu. Cik mililitru?', 'Анна доливает кувшин с лимонадом. Сколько миллилитров?'), undefined),
      litres(3000, 4000, HOWL, [1, 4], { review: id(9) }),
    ],
    daily: dailyStand,
  },
};
