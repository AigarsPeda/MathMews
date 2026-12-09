import { W, read, pour, space, litres, servings, containers, words, ml, lt, mix, plain, rot, full, need } from './capacity-makers.mjs';

/** Medium capacity: litres and millilitres, finer scales, adding and topping up, portions, unit swaps, recipes and mistakes. */
const id = n => `medium-capacity-lesson-${n}`;
const TWO = { steps: 2 };
const q = (en, lv, ru) => W(en, lv, ru);
const three = (a, b, c) => [a, b, c];
const BY50 = { scale: [50, 100] };
const BY250 = { scale: [250, 500] };
const WIDE50 = { scale: [50, 200] };
const SAME = q('They are equal', 'Tie ir vienādi', 'Они равны');

const HINT = {
  units: q('One litre is a thousand millilitres. Each whole litre adds another thousand.',
    'Vienā litrā ir tūkstotis mililitru. Katrs vesels litrs pieliek vēl tūkstoti.',
    'В одном литре тысяча миллилитров. Каждый целый литр добавляет ещё тысячу.'),
  scale: q('First find what one small mark is worth: share the gap between two numbers by its steps. A gap of 60 in 3 steps gives 20 each.',
    'Vispirms noskaidro, cik vērta viena maza iedaļa: sadali atstarpi starp skaitļiem soļos. Ja atstarpe 60 ir 3 soļi, katrs ir 20.',
    'Сначала узнай цену маленького деления: раздели промежуток между числами на шаги. Если в промежутке 60 всего 3 шага, каждый равен 20.'),
  add: q('Add the hundreds first, then what is left. For 120 and 230: 100 + 200 = 300, then 20 + 30 = 50.',
    'Vispirms saskaiti simtus, tad atlikušo. Piemēram, 120 un 230: 100 + 200 = 300, tad 20 + 30 = 50.',
    'Сначала сложи сотни, потом остальное. Например, 120 и 230: 100 + 200 = 300, потом 20 + 30 = 50.'),
  top: q('Count up from what is inside to the full amount. From 80 to 100 is 20, then count on in hundreds.',
    'Skaiti no esošā daudzuma līdz pilnajam. No 80 līdz 100 ir 20, tālāk skaiti pa simtiem.',
    'Досчитай от того, что есть, до полного. От 80 до 100 будет 20, дальше считай сотнями.'),
  share: q('See how many times one portion fits. Add portions until the next one would be too much.',
    'Noskaidro, cik reižu ietilpst viena porcija. Pieskaiti porcijas, līdz nākamā vairs neietilpst.',
    'Узнай, сколько раз помещается одна порция. Прибавляй порции, пока следующая ещё помещается.'),
  hold: q('Count how many full containers you fill. If anything is left over, it needs one more.',
    'Saskaiti, cik trauku piepildās pilni. Ja kaut kas paliek pāri, vajag vēl vienu.',
    'Посчитай, сколько ёмкостей наполнится полностью. Если что-то осталось, нужна ещё одна.'),
  swap: q('Turn litres into millilitres with thousands, then add the rest. For 9 L 70 ml: 9000 + 70 = 9070.',
    'Litrus pārvērt mililitros ar tūkstošiem un pieskaiti pārējo. Piemēram, 9 l 70 ml: 9000 + 70 = 9070.',
    'Переведи литры в миллилитры тысячами и прибавь остаток. Например, 9 л 70 мл: 9000 + 70 = 9070.'),
  compare: q('Write both amounts in millilitres before you compare. Then the bigger number is the bigger amount.',
    'Pirms salīdzini, pieraksti abus daudzumus mililitros. Tad lielākais skaitlis ir lielākais daudzums.',
    'Перед сравнением запиши оба объёма в миллилитрах. Тогда большее число означает больший объём.'),
  recipe: q('Do one step at a time. Write down the first result, then use it for the next step.',
    'Rēķini pa vienam solim. Pieraksti pirmo rezultātu un izmanto to nākamajā solī.',
    'Решай по одному шагу. Запиши первый результат и используй его в следующем шаге.'),
  check: q('Work it out yourself from the start before you trust an answer. Check the mark size and any leftover.',
    'Pirms tici atbildei, izrēķini pats no sākuma. Pārbaudi iedaļas vērtību un atlikumu.',
    'Прежде чем верить ответу, реши всё сам заново. Проверь цену деления и остаток.'),
};

const HOWL = rot(
  q('Anna pours water for the garden. How many litres of water is this?', 'Anna lej ūdeni dārzam. Cik litru ūdens šeit ir?', 'Анна наливает воду для сада. Сколько здесь литров воды?'),
  q('Max reads the water level. How many litres is it?', 'Makss nolasa ūdens līmeni. Cik litru tas ir?', 'Макс смотрит на уровень воды. Сколько это литров?'),
  q('The cat wants to know how much water this is. How many litres?', 'Kaķis grib zināt, cik daudz ūdens ir šeit. Cik litru?', 'Кот хочет узнать, сколько тут воды. Сколько литров?'));
const MLNOW = rot(
  q('Max fills the jug for the flower pots. How many millilitres of water are in it?', 'Makss piepilda mērtrauku puķu podiem. Cik mililitru ūdens tajā ir?', 'Макс наполняет кувшин для цветочных горшков. Сколько миллилитров воды в нём?'),
  q('Anna pours water for the plants. How many millilitres are in the jug?', 'Anna lej ūdeni puķēm. Cik mililitru ir mērtraukā?', 'Анна наливает воду для цветов. Сколько миллилитров в кувшине?'),
  q('The cat peeks into the jug. How much water is in it, in millilitres?', 'Kaķis ielūkojas mērtraukā. Cik mililitru ūdens tajā ir?', 'Кот заглядывает в кувшин. Сколько в нём воды, в миллилитрах?'));
const READ = rot(
  q('Anna checks the small marks on the jug. How many millilitres is this?', 'Anna pārbauda mazās iedaļas uz mērtrauka. Cik mililitru tas ir?', 'Анна смотрит на маленькие деления кувшина. Сколько это миллилитров?'),
  q('Max counts the small marks. How many millilitres does the water show?', 'Makss skaita mazās iedaļas. Cik mililitru rāda ūdens?', 'Макс считает маленькие деления. Сколько миллилитров показывает вода?'),
  q('Every small mark is worth the same. How many millilitres of water are there?', 'Visas mazās iedaļas ir vienādas. Cik mililitru ūdens ir traukā?', 'Все маленькие деления одинаковые. Сколько миллилитров воды в кувшине?'));
const TOTAL = rot(
  q('Max pours both into one jug. How many millilitres are in it now?', 'Makss abus ielej vienā mērtraukā. Cik mililitru tajā ir tagad?', 'Макс переливает обе порции в один кувшин. Сколько в нём теперь миллилитров?'),
  q('Anna pours both into one jug. How many millilitres are in it now?', 'Anna abus ielej vienā mērtraukā. Cik mililitru tajā tagad ir?', 'Анна переливает всё в один кувшин. Сколько миллилитров в нём теперь?'),
  q('Max empties both into one jug. How much is there altogether, in millilitres?', 'Makss abus izlej vienā mērtraukā. Cik mililitru tur ir kopā?', 'Макс выливает всё в один кувшин. Сколько там всего миллилитров?'));
const ROOM = rot(
  q('Max is topping up the jug. How many more millilitres fill it?', 'Makss piepilda mērtrauku. Cik mililitru vēl pietrūkst līdz pilnam?', 'Макс доливает кувшин. Сколько миллилитров ещё долить доверху?'),
  q('The cat wants the jug full. How many more millilitres does it need?', 'Kaķis grib pilnu mērtrauku. Cik mililitru vēl vajag?', 'Кот хочет полный кувшин. Сколько миллилитров нужно ещё?'),
  q('Anna tops the jug up to the rim. How many millilitres does she add?', 'Anna pielej mērtrauku līdz malai. Cik mililitru viņa pieliek?', 'Анна доливает кувшин до краёв. Сколько миллилитров она добавляет?'));
let shortN = 0;
const shortOf = (have, litresTarget) => {
  const k = shortN++ % 3;
  if (k === 1) return q(`Anna wants ${litresTarget} L but the jug has ${have} ml. How many millilitres is she missing?`, `Annai vajag ${litresTarget} l, bet mērtraukā ir ${have} ml. Cik mililitru viņai pietrūkst?`, `Анне нужно ${litresTarget} л, а в кувшине ${have} мл. Сколько миллилитров ей не хватает?`);
  if (k === 2) return q(`Max has ${have} ml of water and needs ${litresTarget} L. How much more must he add?`, `Maksam ir ${have} ml ūdens, bet vajag ${litresTarget} l. Cik vēl jāpielej?`, `У Макса ${have} мл воды, а нужно ${litresTarget} л. Сколько ему ещё долить?`);
  return q(`This jug has ${have} ml. How many millilitres short of ${litresTarget} L?`, `Mērtraukā ir ${have} ml. Cik mililitru pietrūkst līdz ${litresTarget} l?`, `В кувшине ${have} мл. Сколько миллилитров не хватает до ${litresTarget} л?`);
};
const inMl = (en, lv, ru) => q(`How many millilitres are in ${en}?`, `Cik mililitru ir ${lv}?`, `Сколько миллилитров в ${ru}?`);
const inMlAlt = (en, lv, ru) => q(`How many millilitres make ${en}?`, `Cik mililitru veido ${lv}?`, `Сколько миллилитров составляют ${ru}?`);
const sumExp = (text) => q(text, text, text);

const dailyUnits = i => i < 6 ? litres(1000 * (1 + i % 3), 4000 + 1000 * Math.floor(i / 3), HOWL())
  : litres(1000 * (i - 4), 8000, HOWL());
const dailyScale = i => i % 2 ? read(50 + 100 * Math.floor(i / 2), 600, READ(), undefined, BY50) : read(250 * (1 + i / 2), 2000, READ(), undefined, BY250);
const dailyAdd = i => pour(150 + 50 * i, 200 + 100 * (i % 3), [900, 900], TOTAL(), undefined, WIDE50);
const dailyTop = i => space(150 + 100 * (i % 8), i < 6 ? 1000 : 2000, ROOM(), undefined, WIDE50);
const dailyShare = i => { const p = [100, 150, 200, 250][i % 4], n = 3 + i % 5; return servings(p * n + (i > 5 ? 50 : 0), p, full(p), undefined); };
const dailyHold = i => { const p = [250, 500, 750][i % 3], n = 2 + i % 4; return containers(p * n + (i % 2 ? 100 : 0), p, need(p), undefined); };
const dailySwap = i => space(300 + 100 * i, i < 7 ? 2000 : 3000, q('This jug must be filled. How many millilitres are missing?', 'Šo mērtrauku vajag pilnu. Cik mililitru pietrūkst?', 'Этот кувшин нужно долить. Сколько миллилитров не хватает?'), undefined, { scale: [100, 500] });
const dailyCompare = i => space(150 + 150 * i, 2000, q('How many millilitres short of 2 L is this water?', 'Cik mililitru šim ūdenim pietrūkst līdz 2 l?', 'Сколько миллилитров этой воде не хватает до 2 л?'), undefined, WIDE50);
const dailyRecipe = i => i % 2 ? dailyAdd(i) : dailyTop(i);
const dailyCheck = i => i % 3 === 0 ? dailyScale(i) : i % 3 === 1 ? dailyHold(i) : dailyTop(i);

export const MEDIUM_CAPACITY = {
  [id(1)]: {
    title: q('Litres and millilitres', 'Litri un mililitri', 'Литры и миллилитры'),
    description: q('Learn that a litre is a thousand millilitres.', 'Uzzini, ka litrā ir tūkstoš mililitru.', 'Узнай, что в литре тысяча миллилитров.'),
    challenge: { title: q('A whole bucket', 'Pilns spainis', 'Целое ведро'), description: q('Turn many litres into millilitres.', 'Pārvērt daudz litru mililitros.', 'Переведи много литров в миллилитры.') },
    hint: HINT.units,
    puzzles: [
      litres(1000, 3000, q('The cat’s jug holds this water. How many litres?', 'Kaķa mērtraukā ir šis ūdens. Cik litru?', 'В кувшине кота вот столько воды. Сколько литров?')),
      litres(2000, 3000, HOWL()),
      litres(3000, 4000, q('Anna fills the watering jug. How many litres?', 'Anna piepilda lejamo trauku. Cik litru?', 'Анна наполняет лейку. Сколько литров?')),
      words(inMl('1 L', '1 l', '1 л'), three(ml(1000), ml(100), ml(10)), q('1 L is 1000 ml.', '1 l ir 1000 ml.', '1 л — это 1000 мл.')),
      words(inMlAlt('2 L', '2 l', '2 л'), three(ml(2000), ml(200), ml(1002)), q('Each litre is 1000 ml, so 2 L is 2000 ml.', 'Katrs litrs ir 1000 ml, tātad 2 l ir 2000 ml.', 'В каждом литре 1000 мл, значит, 2 л — это 2000 мл.')),
      litres(4000, 5000, q('Max measures water for the garden. How many litres?', 'Makss mēra ūdeni dārzam. Cik litru?', 'Макс отмеряет воду для сада. Сколько литров?')),
      litres(5000, 6000, q('The cat’s fish tank gets this much water. How many litres?', 'Kaķa akvārijā ielies tik daudz ūdens. Cik litru?', 'В аквариум кота нальют вот столько воды. Сколько литров?')),
      words(q('Max’s bucket holds 7 L. How many millilitres is that?', 'Maksa spainī ietilpst 7 l. Cik tas ir mililitros?', 'В ведро Макса входит 7 л. Сколько это миллилитров?'),
        three(ml(7000), ml(700), ml(70)), q('Each litre is 1000 ml: 7 × 1000 = 7000 ml.', 'Katrs litrs ir 1000 ml: 7 × 1000 = 7000 ml.', 'В каждом литре 1000 мл: 7 × 1000 = 7000 мл.'), TWO),
      litres(6000, 6000, q('Anna measures water for the soup pot. How many litres are in the jug?', 'Anna mēra ūdeni zupas katlam. Cik litru ir mērtraukā?', 'Анна отмеряет воду для супа. Сколько литров в кувшине?')),
      litres(2000, 4000, q('Anna and the cat share this water. How many litres?', 'Šis ūdens ir Annai un kaķim. Cik litru?', 'Эта вода для Анны и кота. Сколько литров?')),
    ],
    daily: dailyUnits,
  },
  [id(2)]: {
    title: q('Read finer scales', 'Smalkākas iedaļas', 'Точные деления'),
    description: q('Read jugs with marks of 50, 100 and 250 ml.', 'Nolasi mērtraukus ar 50, 100 un 250 ml iedaļām.', 'Читай шкалы с делениями по 50, 100 и 250 мл.'),
    challenge: { title: q('The big quarter jug', 'Lielais ceturtdaļu trauks', 'Большой кувшин по четвертям'), description: q('Read quarter litres past one litre.', 'Nolasi litra ceturtdaļas virs viena litra.', 'Читай четверти литра выше одного литра.') },
    hint: HINT.scale,
    puzzles: [
      read(300, 500, MLNOW(), undefined, { scale: [100, 100] }),
      read(350, 500, READ(), undefined, BY50),
      read(150, 500, q('Anna measures cream. How many millilitres?', 'Anna mēra krējumu. Cik mililitru?', 'Анна отмеряет сливки. Сколько миллилитров?'), undefined, BY50),
      read(750, 1000, q('The cat’s new jug has bigger marks. How many millilitres of water are in it?', 'Kaķa jaunajam mērtraukam ir lielākas iedaļas. Cik mililitru ūdens tajā ir?', 'У нового кувшина кота деления крупнее. Сколько миллилитров воды в нём?'), undefined, BY250),
      litres(3000, 4000, HOWL(), undefined, { review: id(1) }),
      read(450, 500, q('Max pours oil for pancakes. How many millilitres?', 'Makss lej eļļu pankūkām. Cik mililitru?', 'Макс наливает масло для блинов. Сколько миллилитров?'), undefined, BY50),
      read(1250, 2000, q('Anna measures water for the soup. How many millilitres is it?', 'Anna izmēra ūdeni zupai. Cik mililitru tas ir?', 'Анна отмеряет воду для супа. Сколько это миллилитров?'), undefined, BY250),
      read(1750, 2000, q('In Max’s big jug the water is above the 1500 mark. How many millilitres is it?', 'Maksa lielajā mērtraukā ūdens ir virs atzīmes 1500. Cik mililitru tas ir?', 'В большом кувшине Макса вода выше отметки 1500. Сколько это миллилитров?'), undefined, { ...BY250, ...TWO }),
      read(700, 1000, q('The cat’s water jug is here. How many millilitres?', 'Šis ir kaķa ūdens trauks. Cik mililitru?', 'Вот кувшин с водой для кота. Сколько миллилитров?'), undefined),
      litres(2000, 5000, q('Anna’s watering jug holds this. How many litres?', 'Annas lejamajā traukā ir šis ūdens. Cik litru?', 'В лейке Анны вот столько воды. Сколько литров?'), undefined, { review: id(1) }),
    ],
    daily: dailyScale,
  },
  [id(3)]: {
    title: q('Add measured amounts', 'Saskaiti izmērīto', 'Складываем объёмы'),
    description: q('Pour two measured amounts into one jug.', 'Salej divus izmērītus daudzumus vienā traukā.', 'Слей два отмеренных объёма в один кувшин.'),
    challenge: { title: q('Three pours', 'Trīs lējieni', 'Три порции'), description: q('Add three amounts in a row.', 'Saskaiti trīs daudzumus pēc kārtas.', 'Сложи три объёма подряд.') },
    hint: HINT.add,
    puzzles: [
      pour(200, 300, [500, 500], TOTAL()),
      pour(400, 300, [500, 500], q('Anna mixes milk and cocoa. How many millilitres?', 'Anna sajauc pienu un kakao. Cik mililitru?', 'Анна смешивает молоко и какао. Сколько миллилитров?')),
      pour(250, 500, [500, 1000], q('Max adds juice to water. How many millilitres?', 'Makss pielej ūdenim sulu. Cik mililitru?', 'Макс добавляет в воду сок. Сколько миллилитров?'), undefined, BY250),
      pour(350, 450, [500, 500], q('The cat’s friends pour two small bottles into the jug. How many millilitres are in it?', 'Kaķa draugi mērtraukā ielej divas pudelītes. Cik mililitru tajā ir?', 'Друзья кота вливают в кувшин две бутылочки. Сколько миллилитров в нём?'), undefined, WIDE50),
      read(650, 1000, READ(), undefined, { ...WIDE50, review: id(2) }),
      pour(600, 550, [800, 800], q('Max’s soup gets water and stock. How many millilitres altogether?', 'Maksa zupā lej ūdeni un buljonu. Cik mililitru kopā?', 'В суп Макса льют воду и бульон. Сколько миллилитров всего?'), undefined, WIDE50),
      pour(750, 750, [1000, 1000], q('Anna waters the plants from both. How many millilitres?', 'Anna salej puķēm abus traukus. Cik mililitru?', 'Анна выливает на цветы воду из обоих кувшинов. Сколько миллилитров?'), undefined, BY250),
      words(q('Max pours 250 ml, 300 ml and 150 ml. How much altogether?', 'Makss salej 250 ml, 300 ml un 150 ml. Cik kopā?', 'Макс слил вместе 250 мл, 300 мл и 150 мл. Сколько всего?'),
        three(ml(700), ml(550), ml(800)), q('250 + 300 = 550, then 550 + 150 = 700 ml.', '250 + 300 = 550, tad 550 + 150 = 700 ml.', '250 + 300 = 550, затем 550 + 150 = 700 мл.'), TWO),
      pour(900, 400, [1000, 1000], q('Anna fills the fish tank from two jugs. How many millilitres go in?', 'Anna akvāriju piepilda no diviem traukiem. Cik mililitru tajā ielej?', 'Анна наполняет аквариум из двух кувшинов. Сколько миллилитров в него вливают?')),
      read(1500, 2000, q('Max reads the lemonade jug. How many millilitres?', 'Makss nolasa limonādes trauku. Cik mililitru?', 'Макс читает шкалу кувшина с лимонадом. Сколько миллилитров?'), undefined, { ...BY250, review: id(2) }),
    ],
    daily: dailyAdd,
  },
  [id(4)]: {
    title: q('Top it up', 'Pielej pilnu', 'Долей доверху'),
    description: q('Find how much is missing to fill a jug.', 'Atrodi, cik pietrūkst līdz pilnam traukam.', 'Узнай, сколько не хватает до полного кувшина.'),
    challenge: { title: q('The one-litre bottle', 'Litra pudele', 'Литровая бутылка'), description: q('Top up a bottle given in litres.', 'Pielej pudeli, kuras tilpums dots litros.', 'Долей бутылку, объём которой дан в литрах.') },
    hint: HINT.top,
    puzzles: [
      space(700, 1000, ROOM()),
      space(400, 1000, q('The cat’s jug must be full. How many millilitres more?', 'Kaķa traukam jābūt pilnam. Cik mililitru vēl?', 'Кувшин кота должен быть полным. Сколько миллилитров ещё?')),
      space(250, 1000, q('Anna fills a jug to water the flowers. How many more millilitres fill it?', 'Anna pilda mērtrauku puķu laistīšanai. Cik mililitru vēl jāpielej līdz pilnam?', 'Анна наполняет кувшин для полива цветов. Сколько миллилитров ещё долить доверху?'), undefined, BY250),
      space(650, 1000, q('Max wants a full jug of tea. How many millilitres?', 'Maksam vajag pilnu tējas trauku. Cik mililitru pieliet?', 'Максу нужен полный кувшин чая. Сколько миллилитров долить?'), undefined, WIDE50),
      pour(300, 450, [500, 500], TOTAL(), undefined, { ...WIDE50, review: id(3) }),
      space(1200, 2000, q('Max is filling the jug for soup. How many more millilitres will fit?', 'Makss pilda mērtrauku zupai. Cik mililitru vēl ietilps?', 'Макс наполняет кувшин для супа. Сколько миллилитров ещё войдёт?')),
      space(850, 1500, q('Anna fills the fish water jug. How many millilitres more?', 'Anna pielej zivju ūdens trauku. Cik mililitru vēl?', 'Анна доливает кувшин с водой для рыбок. Сколько миллилитров ещё?'), undefined, { scale: [50, 500] }),
      words(q('The cat’s bottle holds 1 L and has 350 ml in it. How much more fills it?', 'Kaķa pudelē ietilpst 1 l, un tajā ir 350 ml. Cik vēl ietilps?', 'В бутылке кота на 1 л налито 350 мл. Сколько ещё войдёт?'),
        three(ml(650), ml(750), ml(1350)), q('1 L is 1000 ml, and 1000 − 350 = 650 ml.', '1 l ir 1000 ml, un 1000 − 350 = 650 ml.', '1 л — это 1000 мл, и 1000 − 350 = 650 мл.'), TWO),
      space(1750, 3000, q('Anna’s garden jug is not full. How many millilitres more fit in?', 'Annas dārza trauks nav pilns. Cik mililitru vēl ietilps?', 'Садовый кувшин Анны неполный. Сколько миллилитров ещё войдёт?'), undefined, { scale: [250, 1000] }),
      pour(600, 250, [800, 500], q('Max adds the syrup to the water. How many millilitres will the jug hold then?', 'Makss pielej sīrupu ūdenim. Cik mililitru tad būs mērtraukā?', 'Макс добавляет сироп в воду. Сколько миллилитров тогда будет в кувшине?'), undefined, { ...WIDE50, review: id(3) }),
    ],
    daily: dailyTop,
  },
  [id(5)]: {
    title: q('Equal servings', 'Vienādas porcijas', 'Равные порции'),
    description: q('Count how many full portions come out.', 'Saskaiti, cik pilnu porciju sanāk.', 'Посчитай, сколько выйдет полных порций.'),
    challenge: { title: q('Soup for the family', 'Zupa ģimenei', 'Суп для семьи'), description: q('Serve soup measured in litres.', 'Salej bļodās zupu, kas mērīta litros.', 'Разлей по мискам суп, измеренный в литрах.') },
    hint: HINT.share,
    puzzles: [
      servings(600, 200, full(200)),
      servings(1000, 250, q('Anna fills 250 ml bowls with soup. How many full bowls?', 'Anna lej zupu 250 ml bļodās. Cik pilnu bļodu?', 'Анна разливает суп в миски по 250 мл. Сколько полных мисок?'), undefined, { container: 'bowl' }),
      servings(750, 150, q('Max pours 150 ml cups of juice. How many full cups?', 'Makss lej sulu 150 ml krūzītēs. Cik pilnu krūzīšu?', 'Макс наливает сок в чашки по 150 мл. Сколько полных чашек?')),
      servings(900, 200, q('Max has a drink to share. Each friend gets a full 200 ml cup. How many friends can share the drink?', 'Maksam ir dzēriens, ko dalīt. Katrs draugs saņem pilnu 200 ml krūzi. Cik draugiem pietiks?', 'У Макса есть напиток на всех. Каждому другу нужна полная чашка в 200 мл. Скольким хватит?')),
      space(1300, 2000, ROOM(), undefined, { review: id(4) }),
      servings(1500, 300, q('The cat has 300 ml milk bowls. How many full ones?', 'Kaķim ir 300 ml piena bļodas. Cik pilnu sanāks?', 'У кота миски для молока по 300 мл. Сколько полных выйдет?'), undefined, { container: 'bowl' }),
      servings(1300, 250, q('Anna and Max pour lemonade into 250 ml glasses. How many full glasses?', 'Anna un Makss lej limonādi 250 ml glāzēs. Cik pilnu glāžu sanāks?', 'Анна и Макс разливают лимонад по стаканам в 250 мл. Сколько полных стаканов?')),
      words(q('Anna has 2 L of soup and 250 ml bowls. How many bowls?', 'Annai ir 2 l zupas un 250 ml bļodas. Cik bļodu?', 'У Анны 2 л супа и миски по 250 мл. Сколько мисок?'),
        three(8, 7, 9), q('2 L is 2000 ml, and 8 × 250 = 2000.', '2 l ir 2000 ml, un 8 × 250 = 2000.', '2 л — это 2000 мл, а 8 × 250 = 2000.'), TWO),
      servings(1800, 200, full(200)),
      space(450, 1000, q('Max tops up the milk jug. How many millilitres?', 'Makss pielej piena trauku. Cik mililitru?', 'Макс доливает кувшин с молоком. Сколько миллилитров?'), undefined, { ...WIDE50, review: id(4) }),
    ],
    daily: dailyShare,
  },
  [id(6)]: {
    title: q('How many bottles?', 'Cik pudeļu vajag?', 'Сколько нужно бутылок?'),
    description: q('Pack all the liquid, even the last drop.', 'Salej visu šķidrumu, arī pēdējo lāsi.', 'Разлей всё, до последней капли.'),
    challenge: { title: q('Jars of soup', 'Zupas burkas', 'Банки с супом'), description: q('Find jars for a big pot of soup.', 'Atrodi, cik burku vajag lielam zupas katlam.', 'Узнай, сколько банок нужно для большой кастрюли.') },
    hint: HINT.hold,
    puzzles: [
      containers(1000, 500, need(500)),
      containers(1200, 500, q('Anna packs juice into 500 ml bottles. How many bottles?', 'Anna lej sulu 500 ml pudelēs. Cik pudeļu vajag?', 'Анна разливает сок в бутылки по 500 мл. Сколько нужно бутылок?')),
      containers(900, 250, need(250)),
      containers(2000, 750, q('Max fills 750 ml bottles for a hike. How many bottles does he need?', 'Makss pārgājienam pilda 750 ml pudeles. Cik pudeļu viņam vajag?', 'Макс наполняет в поход бутылки по 750 мл. Сколько бутылок ему нужно?')),
      servings(1700, 500, q('Anna wants full 500 ml bottles. How many are full?', 'Anna grib pilnas 500 ml pudeles. Cik būs pilnu?', 'Анне нужны полные бутылки по 500 мл. Сколько будет полных?'), undefined, { container: 'bottle', review: id(5) }),
      containers(1600, 500, q('Max pours the lemonade into 500 ml bottles. How many bottles does he need?', 'Makss limonādi lej 500 ml pudelēs. Cik pudeļu viņam vajag?', 'Макс разливает лимонад по бутылкам в 500 мл. Сколько бутылок ему нужно?')),
      containers(2300, 1000, q('The cat helps pack water into 1000 ml bottles. How many bottles are needed?', 'Kaķis palīdz iepildīt ūdeni 1000 ml pudelēs. Cik pudeļu vajag?', 'Кот помогает разлить воду по бутылкам в 1000 мл. Сколько бутылок нужно?')),
      words(q('Anna has 2200 ml of soup and 400 ml jars. How many jars?', 'Annai ir 2200 ml zupas un 400 ml burkas. Cik burku vajag?', 'У Анны 2200 мл супа и банки по 400 мл. Сколько нужно банок?'),
        three(6, 5, 7), q('5 jars hold 5 × 400 = 2000 ml. The last 200 ml needs one more: 6 jars.', '5 burkās ietilpst 5 × 400 = 2000 ml. Atlikušajiem 200 ml vajag vēl vienu: 6.', 'В 5 банок входит 5 × 400 = 2000 мл. Для остатка 200 мл нужна ещё одна: 6.'), TWO),
      containers(1750, 250, need(250)),
      servings(1100, 200, full(200), undefined, { review: id(5) }),
    ],
    daily: dailyHold,
  },
  [id(7)]: {
    title: q('Swap the units', 'Pārvērt mērvienības', 'Меняем единицы'),
    description: q('Change litres into millilitres and back.', 'Pārvērt litrus mililitros un atpakaļ.', 'Переводи литры в миллилитры и обратно.'),
    challenge: { title: q('Back to litres', 'Atpakaļ uz litriem', 'Обратно в литры'), description: q('Split millilitres into litres and the rest.', 'Sadali mililitrus litros un atlikumā.', 'Раздели миллилитры на литры и остаток.') },
    hint: HINT.swap,
    puzzles: [
      words(inMl('3 L', '3 l', '3 л'), three(ml(3000), ml(300), ml(30)), q('Each litre is 1000 ml: 3 × 1000 = 3000 ml.', 'Katrs litrs ir 1000 ml: 3 × 1000 = 3000 ml.', 'В каждом литре 1000 мл: 3 × 1000 = 3000 мл.')),
      words(inMl('1 L 200 ml', '1 l 200 ml', '1 л 200 мл'), three(ml(1200), ml(120), ml(3000)), q('Turn the litre into 1000 ml, then add the rest: 1000 + 200 = 1200 ml.', 'Pārvērt litru par 1000 ml un pieskaiti pārējo: 1000 + 200 = 1200 ml.', 'Переведи литр в 1000 мл и прибавь остальное: 1000 + 200 = 1200 мл.')),
      litres(4000, 5000, q('Max pours water into this jug. Write the amount in litres.', 'Makss lej ūdeni šajā mērtraukā. Pieraksti daudzumu litros.', 'Макс наливает воду в этот кувшин. Запиши объём в литрах.')),
      words(inMlAlt('2 L 50 ml', '2 l 50 ml', '2 л 50 мл'), three(ml(2050), ml(2500), ml(250)), q('Turn the litres into 2000 ml, then add the rest: 2000 + 50 = 2050 ml.', 'Pārvērt litrus par 2000 ml un pieskaiti pārējo: 2000 + 50 = 2050 ml.', 'Переведи литры в 2000 мл и прибавь остальное: 2000 + 50 = 2050 мл.')),
      containers(1500, 500, need(500), undefined, { review: id(6) }),
      litres(5000, 6000, q('This jug of water is for the cat’s tank. How many litres?', 'Šis ūdens mērtraukā ir kaķa akvārijam. Cik litru?', 'Эта вода в кувшине для аквариума кота. Сколько литров?')),
      space(1400, 2000, q('Anna’s jug holds 2 L, but it is not full. How many millilitres are missing?', 'Annas mērtraukā ietilpst 2 l, bet tas nav pilns. Cik mililitru pietrūkst?', 'Кувшин Анны вмещает 2 л, но он не полон. Сколько миллилитров не хватает?'), undefined),
      words(q('Max pours 3400 ml into a tank. Which is the same amount?', 'Makss tvertnē ielej 3400 ml. Kurš daudzums ir tāds pats?', 'Макс наливает в бак 3400 мл. Какой объём равен этому?'),
        three(mix(3, 400), lt(34), mix(3, 40)), q('3000 ml make 3 L, and 400 ml are left: 3 L 400 ml.', '3000 ml ir 3 l, un paliek 400 ml: 3 l 400 ml.', '3000 мл — это 3 л, и остаётся 400 мл: 3 л 400 мл.'), TWO),
      litres(7000, 8000, q('Max measures water for the paddling pool. How many litres are in the jug?', 'Makss mēra ūdeni peldbaseinam. Cik litru ir mērtraukā?', 'Макс отмеряет воду для детского бассейна. Сколько литров в кувшине?')),
      containers(1300, 250, need(250), undefined, { review: id(6) }),
    ],
    daily: dailySwap,
  },
  [id(8)]: {
    title: q('Compare different units', 'Salīdzini mērvienības', 'Сравниваем разные единицы'),
    description: q('Compare amounts written in litres and millilitres.', 'Salīdzini daudzumus litros un mililitros.', 'Сравнивай объёмы в литрах и миллилитрах.'),
    challenge: { title: q('By how much?', 'Par cik vairāk?', 'На сколько больше?'), description: q('Find the gap between litres and millilitres.', 'Atrodi starpību starp litriem un mililitriem.', 'Найди разницу между литрами и миллилитрами.') },
    hint: HINT.compare,
    puzzles: [
      space(800, 1000, shortOf(800, 1)),
      words(q('Anna pours 1 L and Max pours 900 ml. Which amount is more?', 'Anna ielej 1 l, Makss ielej 900 ml. Kurš daudzums ir lielāks?', 'Анна наливает 1 л, а Макс — 900 мл. Какой объём больше?'), three(lt(1), ml(900), SAME),
        q('1 L is 1000 ml, which is more than 900 ml.', '1 l ir 1000 ml, un tas ir vairāk nekā 900 ml.', '1 л — это 1000 мл, а это больше, чем 900 мл.')),
      space(600, 1000, shortOf(600, 1)),
      words(q('The cat has three water bowls: 1 L, 750 ml and 1 L 200 ml. Which amount is the largest?', 'Kaķim ir trīs ūdens bļodas: 1 l, 750 ml un 1 l 200 ml. Kurš daudzums ir lielākais?', 'У кота три миски с водой: 1 л, 750 мл и 1 л 200 мл. Какой объём самый большой?'),
        three(mix(1, 200), lt(1), ml(750)), q('In millilitres they are 1000, 750 and 1200. The largest is 1 L 200 ml.', 'Mililitros tie ir 1000, 750 un 1200. Lielākais ir 1 l 200 ml.', 'В миллилитрах это 1000, 750 и 1200. Больше всего 1 л 200 мл.')),
      words(inMl('2 L 600 ml', '2 l 600 ml', '2 л 600 мл'), three(ml(2600), ml(2060), ml(8000)), q('Turn the litres into 2000 ml, then add the rest: 2000 + 600 = 2600 ml.', 'Pārvērt litrus par 2000 ml un pieskaiti pārējo: 2000 + 600 = 2600 ml.', 'Переведи литры в 2000 мл и прибавь остальное: 2000 + 600 = 2600 мл.'), { review: id(7) }),
      space(1400, 2000, shortOf(1400, 2)),
      space(2300, 3000, shortOf(2300, 3), undefined, { scale: [100, 1000] }),
      words(q('Anna fills a jug with 2 L and Max fills one with 1650 ml. How much more does Anna have?', 'Anna piepilda krūzi ar 2 l, Makss — ar 1650 ml. Par cik Annai ir vairāk?', 'Анна наполняет кувшин 2 л, а Макс — 1650 мл. На сколько у Анны больше?'),
        three(ml(350), ml(450), ml(1350)), q('2 L is 2000 ml, and 2000 − 1650 = 350 ml.', '2 l ir 2000 ml, un 2000 − 1650 = 350 ml.', '2 л — это 2000 мл, и 2000 − 1650 = 350 мл.'), TWO),
      space(3500, 5000, q('Max’s big jug holds 5 L, and it is not full. How many millilitres are missing?', 'Maksa lielajā mērtraukā ietilpst 5 l, bet tas nav pilns. Cik mililitru pietrūkst?', 'В большой кувшин Макса входит 5 л, но он не полон. Сколько миллилитров не хватает?'), undefined, { scale: [500, 1000] }),
      litres(6000, 8000, HOWL(), undefined, { review: id(7) }),
    ],
    daily: dailyCompare,
  },
  [id(9)]: {
    title: q('Kitchen recipes', 'Virtuves receptes', 'Кухонные рецепты'),
    description: q('Mix, measure and use up a recipe in two steps.', 'Jauc, mēri un rēķini receptes divos soļos.', 'Смешивай, отмеряй и считай рецепты в два шага.'),
    challenge: { title: q('Cooking for six', 'Ēdiens sešiem', 'Готовим на шестерых'), description: q('Scale a recipe and find what is left.', 'Palielini recepti un atrodi atlikumu.', 'Увеличь рецепт и найди остаток.') },
    hint: HINT.recipe,
    formats: ['', 'w', '', 'w', '', 'j', '', '', 'w', 'j'],
    puzzles: [
      pour(300, 200, [500, 500], q('Anna mixes milk and berry juice for a smoothie. How many millilitres is that?', 'Anna kokteilim sajauc pienu un ogu sulu. Cik mililitru sanāk?', 'Анна смешивает молоко и ягодный сок для коктейля. Сколько получится миллилитров?')),
      pour(450, 250, [500, 500], q('Max stirs milk and water into pancake batter. How many millilitres is that?', 'Makss pankūku mīklai iemaisa pienu un ūdeni. Cik mililitru sanāk?', 'Макс вмешивает в тесто для блинов молоко и воду. Сколько получится миллилитров?'), undefined, WIDE50),
      space(600, 1000, q('Anna’s recipe needs a full jug of stock. How many millilitres are missing?', 'Annas receptei vajag pilnu trauku buljona. Cik mililitru pietrūkst?', 'По рецепту Анны нужен полный кувшин бульона. Сколько миллилитров не хватает?')),
      space(900, 1500, q('Jelly for the cat’s birthday needs the jug full. How many millilitres more?', 'Želejai kaķa dzimšanas dienai vajag pilnu trauku. Cik mililitru vēl?', 'Для желе на день рождения кота нужен полный кувшин. Сколько миллилитров ещё?'), undefined, { scale: [100, 500] }),
      words(q('Which is more: 1 L 100 ml or 1050 ml?', 'Kas ir vairāk: 1 l 100 ml vai 1050 ml?', 'Что больше: 1 л 100 мл или 1050 мл?'), three(mix(1, 100), ml(1050), SAME),
        q('1 L 100 ml is 1100 ml, which is more than 1050 ml.', '1 l 100 ml ir 1100 ml, un tas ir vairāk nekā 1050 ml.', '1 л 100 мл — это 1100 мл, а это больше, чем 1050 мл.'), { review: id(8) }),
      pour(800, 450, [1000, 500], q('Max’s soup needs broth and cream. How many millilitres altogether?', 'Maksa zupai vajag buljonu un krējumu. Cik mililitru kopā?', 'Для супа Макса нужны бульон и сливки. Сколько миллилитров всего?'), undefined, { scale: [50, 500] }),
      words(q('Anna mixes 400 ml juice and 350 ml water, then drinks 200 ml. How much is left?', 'Anna sajauc 400 ml sulas un 350 ml ūdens, tad izdzer 200 ml. Cik paliek?', 'Анна смешала 400 мл сока и 350 мл воды, потом выпила 200 мл. Сколько осталось?'),
        three(ml(550), ml(750), ml(950)), q('400 + 350 = 750, then 750 − 200 = 550 ml.', '400 + 350 = 750, tad 750 − 200 = 550 ml.', '400 + 350 = 750, затем 750 − 200 = 550 мл.'), TWO),
      words(q('Cocoa for 2 uses 300 ml milk. Anna has 1500 ml and cooks for 6. How much milk is left?', 'Kakao 2 porcijām vajag 300 ml piena. Annai ir 1500 ml, jāgatavo 6 porcijas. Cik piena paliks?', 'На 2 порции какао идёт 300 мл молока. У Анны 1500 мл, порций 6. Сколько молока останется?'),
        three(ml(600), ml(900), ml(1200)), q('6 is 3 times 2, so 3 × 300 = 900 ml. Then 1500 − 900 = 600 ml.', '6 ir 3 reizes pa 2, tātad 3 × 300 = 900 ml. Tad 1500 − 900 = 600 ml.', '6 — это 3 раза по 2, значит, 3 × 300 = 900 мл. Затем 1500 − 900 = 600 мл.'), TWO),
      pour(750, 500, [1000, 1000], q('Anna mixes lemonade from water and juice. How many millilitres is that?', 'Anna jauc limonādi no ūdens un sulas. Cik mililitru sanāk?', 'Анна смешивает лимонад из воды и сока. Сколько получится миллилитров?'), undefined, BY250),
      space(1700, 2000, shortOf(1700, 2), undefined, { review: id(8) }),
    ],
    daily: dailyRecipe,
  },
  [id(10)]: {
    title: q('Spot the slip', 'Atrodi kļūdu', 'Найди ошибку'),
    description: q('Catch Minka’s measuring mistakes and fix them.', 'Pamani Minkas mērīšanas kļūdas un izlabo.', 'Поймай ошибки Минки в измерениях и исправь.'),
    challenge: { title: q('Minka’s cups', 'Minkas krūzītes', 'Чашки Минки'), description: q('Check a count of cups from litres.', 'Pārbaudi krūzīšu skaitu no litriem.', 'Проверь счёт чашек из литров.') },
    hint: HINT.check,
    puzzles: [
      read(300, 1000, q('Minka read this as 400 ml. What does the jug really show?', 'Minka nolasīja 400 ml. Cik mērtraukā ir patiesībā?', 'Минка прочитала 400 мл. Сколько в кувшине на самом деле?'), [400, 200]),
      words(q('Minka says 3 L is 300 ml. How much is it really?', 'Minka saka, ka 3 l ir 300 ml. Cik tas ir patiesībā?', 'Минка говорит, что 3 л — это 300 мл. Сколько на самом деле?'),
        three(ml(3000), ml(300), ml(30)), q('Each litre is 1000 ml, so 3 L is 3000 ml.', 'Katrs litrs ir 1000 ml, tātad 3 l ir 3000 ml.', 'В каждом литре 1000 мл, значит, 3 л — это 3000 мл.')),
      read(350, 500, q('Minka read 300 ml here. What is the right reading?', 'Minka šeit nolasīja 300 ml. Kāds ir pareizais rādījums?', 'Минка прочитала здесь 300 мл. Какое показание верно?'), [300, 400], BY50),
      containers(1100, 500, q('Minka packed 2 bottles of 500 ml for this. How many are needed?', 'Minka paņēma 2 pudeles pa 500 ml. Cik pudeļu vajag patiesībā?', 'Минка взяла 2 бутылки по 500 мл. Сколько бутылок нужно на самом деле?'), [2, 4]),
      words(q('Anna mixes 500 ml and 450 ml, then pours out 300 ml. How much is left?', 'Anna sajauc 500 ml un 450 ml, tad nolej 300 ml. Cik paliek?', 'Анна смешала 500 мл и 450 мл, потом отлила 300 мл. Сколько осталось?'),
        three(ml(650), ml(950), ml(350)), q('500 + 450 = 950, then 950 − 300 = 650 ml.', '500 + 450 = 950, tad 950 − 300 = 650 ml.', '500 + 450 = 950, затем 950 − 300 = 650 мл.'), { ...TWO, review: id(9) }),
      space(650, 1000, q('Max wants a full jug. How many millilitres are missing from it?', 'Maksam vajag pilnu mērtrauku. Cik mililitru tam pietrūkst?', 'Максу нужен полный кувшин. Сколько миллилитров в нём не хватает?'), undefined, { ...WIDE50, ...TWO }),
      pour(450, 300, [500, 500], q('Minka counted only the first pour. What is the real total?', 'Minka saskaitīja tikai pirmo porciju. Cik ir kopā?', 'Минка посчитала только первую порцию. Сколько всего на самом деле?'), [450, 700], { ...WIDE50, ...TWO }),
      words(q('Minka says 2 L fills 10 cups of 250 ml. How many really?', 'Minka saka, ka no 2 l sanāk 10 krūzītes pa 250 ml. Cik tiešām sanāk?', 'Минка говорит, что из 2 л выйдет 10 чашек по 250 мл. Сколько на деле?'),
        three(8, 10, 6), q('2 L is 2000 ml, and 8 × 250 = 2000. So only 8 cups.', '2 l ir 2000 ml, un 8 × 250 = 2000. Tātad tikai 8 krūzītes.', '2 л — это 2000 мл, а 8 × 250 = 2000. Значит, только 8 чашек.'), TWO),
      servings(900, 200, q('Minka counted 5 full 200 ml cups. How many are really full?', 'Minka saskaitīja 5 pilnas 200 ml krūzītes. Cik ir pilnu?', 'Минка насчитала 5 полных чашек по 200 мл. Сколько полных на деле?'), [5, 3], TWO),
      space(450, 800, q('Anna’s recipe needs this jug full. How many millilitres more?', 'Annas receptei vajag pilnu šo trauku. Cik mililitru vēl?', 'По рецепту Анны этот кувшин должен быть полным. Сколько миллилитров ещё?'), undefined, { ...WIDE50, review: id(9) }),
    ],
    daily: dailyCheck,
  },
};
