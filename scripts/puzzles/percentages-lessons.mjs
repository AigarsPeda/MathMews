import { W, amount, beats, budget, claim, compare, coinsEn, coinsLv, coinsRu, fix, grid, left, pairs100, percentOf, riseClaim, share, sortScores, steps10, words } from './percentages-makers.mjs';

/**
 * Hard percentages, wave 7. One idea per lesson: out of 100, then halves, quarters and tenths, building from 10%,
 * bigger amounts, discounts, final prices, comparing offers, finding the percent, price rises and a mixed finish.
 * Lesson slots: four practice puzzles, the timed challenge, three more puzzles and two path reviews.
 */
const id = key => `hard-percentages-${key}`;
const TWO = { steps: 2 }, THREE = { steps: 3 }, TYPED = { r: 'w' }, JUDGED = { r: 'j' };
const OUT = id('quarters'), PARTS = id('discounts'), BUILD = id('explore-3'), BIG = id('explore-4'), OFF = id('explore-5'),
  PAY = id('explore-6'), OFFERS = id('explore-7'), FIND = id('explore-8'), RISE = id('explore-9'), MIX = id('explore-10');

// ---------- story frames ----------
/** "What is p% of n coins?" told about someone. `lead` is [en, lv, ru] with {p} and {n}. */
const frame = (lead, percent, whole) => {
  const put = (text, coins) => text.replaceAll('{p}', percent).replaceAll('{n}', coins);
  return W(put(lead[0], coinsEn(whole)), put(lead[1], coinsLv(whole)), put(lead[2], coinsRu(whole)));
};
const COMING_OFF = [
  (thing, whole, percent) => W(`${thing[0]} costs ${coinsEn(whole)}. The sale takes ${percent}% off. How many coins come off the price?`,
    `${thing[1]} maksā ${coinsLv(whole)}. Atlaide ir ${percent}%. Cik monētu noņem no cenas?`,
    `${thing[2]} ${stoit(thing)} ${coinsRu(whole)}. Скидка ${percent}%. Сколько монет убирают из цены?`),
  (thing, whole, percent) => W(`${thing[0]} in the shop costs ${coinsEn(whole)}. With ${percent}% off, how many coins less is that?`,
    `${thing[1]} veikalā maksā ${coinsLv(whole)}. Ar ${percent}% atlaidi: par cik monētām mazāk?`,
    `${thing[2]} в магазине ${stoit(thing)} ${coinsRu(whole)}. Со скидкой ${percent}%: на сколько монет меньше?`),
  (thing, whole, percent) => W(`${thing[0]} costs ${coinsEn(whole)}. Anna sees a ${percent}% sale sign. How many coins would that take off?`,
    `${thing[1]} maksā ${coinsLv(whole)}. Anna redz zīmi: atlaide ${percent}%. Cik monētu tā noņemtu?`,
    `${thing[2]} ${stoit(thing)} ${coinsRu(whole)}. Анна видит табличку: скидка ${percent}%. Сколько монет это убирает?`),
];
const SALE_PRICE = [
  (thing, whole, percent) => W(`${thing[0]} costs ${coinsEn(whole)} and is ${percent}% off. What is the sale price in coins?`,
    `${thing[1]} maksā ${coinsLv(whole)}, un atlaide ir ${percent}%. Cik monētu jāmaksā ar atlaidi?`,
    `${thing[2]} ${stoit(thing)} ${coinsRu(whole)}, скидка ${percent}%. Сколько монет надо заплатить?`),
  (thing, whole, percent) => W(`${thing[0]} costs ${coinsEn(whole)}. Max pays after a ${percent}% discount. How many coins does he pay?`,
    `${thing[1]} maksā ${coinsLv(whole)}. Makss maksā ar ${percent}% atlaidi. Cik monētu viņš samaksā?`,
    `${thing[2]} ${stoit(thing)} ${coinsRu(whole)}. Макс платит со скидкой ${percent}%. Сколько монет он заплатит?`),
  (thing, whole, percent) => W(`The tag on ${thing[0].toLowerCase()} says ${coinsEn(whole)}, with ${percent}% off at the till. What is the final price in coins?`,
    `${thing[1]} maksā ${coinsLv(whole)}, un pie kases atlaide ir ${percent}%. Cik monētu ir galīgā cena?`,
    `${thing[2]} ${stoit(thing)} ${coinsRu(whole)}, у кассы скидка ${percent}%. Сколько монет составляет итоговая цена?`),
];
let comingCount = 0, saleCount = 0;
const comingOff = (thing, whole, percent) => COMING_OFF[comingCount++ % COMING_OFF.length](thing, whole, percent);
const salePrice = (thing, whole, percent) => SALE_PRICE[saleCount++ % SALE_PRICE.length](thing, whole, percent);
const offBy = (thing, whole, percent, o) => amount(whole, percent, comingOff(thing, whole, percent), o);
const paidFor = (thing, whole, percent, o, exp) => left(whole, percent, salePrice(thing, whole, percent), { ...o, ...(exp && { exp }) });
/** The pay-straight-away method: 100% minus the discount. */
const direct = (whole, percent) => {
  const rest = 100 - percent, price = whole - share(percent, whole);
  const sums = `100% − ${percent}% = ${rest}%. ${whole} × ${rest} ÷ 100 = ${price}.`;
  return W(`Work out the part you still pay, then take that share: ${sums}`, `Aprēķini daļu, kas vēl jāmaksā, un ņem šo daļu: ${sums}`, `Найди, какую часть ещё платишь, и возьми эту долю: ${sums}`);
};

const SHOP = {
  mouse: ['A toy mouse', 'Rotaļu pele', 'Игрушечная мышь'],
  basket: ['A cat basket', 'Kaķa grozs', 'Корзинка для кота'],
  kite: ['A kite', 'Gaisa pūķis', 'Воздушный змей'],
  tent: ['A tent', 'Telts', 'Палатка'],
  drum: ['A drum', 'Bungas', 'Барабан'],
  lamp: ['A lamp', 'Lampa', 'Лампа'],
  house: ['A cat house', 'Kaķu mājiņa', 'Домик для кота'],
  sledge: ['A sledge', 'Ragavas', 'Санки'],
  scooter: ['A scooter', 'Skrejritenis', 'Самокат'],
  bike: ['A bike', 'Velosipēds', 'Велосипед'],
};

const stoit = thing => (thing[2] === 'Санки' ? 'стоят' : 'стоит');
const SAME = W('The same price', 'Cena ir vienāda', 'Цена одинаковая');
const ANNA = W('Anna', 'Anna', 'Анна'), MAX = W('Max', 'Makss', 'Макс'), BOTH = W('They pay the same', 'Abi maksā vienādi', 'Платят поровну');
const percents = list => list.map(n => `${n}%`);

// ---------- hints: one technique per skill, shown with numbers no puzzle in the lesson asks for ----------
const HINT = {
  hundred: W('Per cent means out of 100. On a grid of 100 squares each square is 1%, so 3 squares are 3% and the whole grid is 100%.',
    'Procents nozīmē vienu daļu no 100. Režģī ar 100 rūtiņām katra rūtiņa ir 1%, tāpēc 3 rūtiņas ir 3% un viss režģis ir 100%.',
    'Процент — это одна часть из 100. В сетке из 100 клеток каждая клетка — это 1%, поэтому 3 клетки — это 3%, а вся сетка — это 100%.'),
  fill: W('A whole grid is 100%. For each card, ask how many more squares would fill the grid. If one part is 90%, its partner is 10%.',
    'Viss režģis ir 100%. Par katru kartīti pajautā, cik rūtiņu vēl trūkst līdz pilnam režģim. Ja viena daļa ir 90%, tās pāris ir 10%.',
    'Вся сетка — это 100%. Для каждой карточки спроси, сколько клеток не хватает до полной сетки. Если одна часть 90%, её пара 10%.'),
  parts: W('50% is a half, 25% is a quarter and 10% is a tenth. Split into 2, 4 or 10 equal parts and take one. For example, 25% of 28 is 7.',
    '50% ir puse, 25% ir ceturtdaļa, bet 10% ir desmitdaļa. Sadali 2, 4 vai 10 vienādās daļās un paņem vienu. Piemēram, 25% no 28 ir 7.',
    '50% — это половина, 25% — четверть, а 10% — десятая часть. Раздели на 2, 4 или 10 равных частей и возьми одну. Например, 25% от 28 — это 7.'),
  build: W('Find 10% first by dividing by 10. Then build: 30% is three lots of 10%, 5% is half of 10%, and 75% is three lots of 25%. If 10% is 9, then 30% is 27.',
    'Vispirms atrodi 10%, dalot ar 10. Tad saliec: 30% ir trīs reizes 10%, 5% ir puse no 10%, bet 75% ir trīs reizes 25%. Ja 10% ir 9, tad 30% ir 27.',
    'Сначала найди 10%, разделив на 10. Потом собирай: 30% — это три раза по 10%, 5% — половина от 10%, а 75% — три раза по 25%. Если 10% равны 9, то 30% равны 27.'),
  big: W('With a big amount, find one friendly piece first: 10% by dividing by 10, or 25% by dividing by 4. Then take as many pieces as you need. 40% of 70 is 4 × 7 = 28.',
    'Lielā daudzumā vispirms atrodi vienu ērtu daļu: 10%, dalot ar 10, vai 25%, dalot ar 4. Tad ņem tik daļu, cik vajag. 40% no 70 ir 4 × 7 = 28.',
    'В большом числе сначала найди одну удобную часть: 10% делением на 10 или 25% делением на 4. Потом возьми столько частей, сколько нужно. 40% от 70 — это 4 × 7 = 28.'),
  off: W('A discount is the part that comes off the price. Work out that percent of the old price. For example, 20% off a price of 35 takes off 7.',
    'Atlaide ir daļa, ko noņem no cenas. Aprēķini šo procentu no vecās cenas. Piemēram, 20% atlaide cenai 35 noņem 7.',
    'Скидка — это часть, которую убирают из цены. Найди этот процент от старой цены. Например, скидка 20% с цены 35 убирает 7.'),
  pay: W('There are two ways to the sale price. Take the discount away from the old price, or pay what is left of 100%. With 35% off you pay 65% of the price.',
    'Līdz cenai ar atlaidi ved divi ceļi. Atņem atlaidi no vecās cenas vai maksā to, kas paliek no 100%. Ja atlaide ir 35%, maksā 65% no cenas.',
    'К цене со скидкой ведут два пути. Вычти скидку из старой цены или заплати то, что осталось от 100%. При скидке 35% платишь 65% цены.'),
  offers: W('Turn each offer into the same kind of number: coins saved, or coins to pay. Only then compare them. For example, 10% off 70 saves just 7.',
    'Pārvērt katru piedāvājumu vienāda veida skaitlī: cik monētu ietaupa vai cik jāmaksā. Tikai tad salīdzini. Piemēram, 10% no 70 ietaupa vien 7.',
    'Преврати каждое предложение в число одного вида: сколько монет экономишь или сколько платишь. Только потом сравнивай. Например, 10% от 70 экономят всего 7.'),
  find: W('Write the part over the whole as a fraction, then match it to a percent. 7 out of 70 is one tenth, so it is 10%. You can also count how many tenths fit in the part.',
    'Pieraksti daļu pret veselo kā daļskaitli un atrodi tam atbilstošos procentus. 7 no 70 ir viena desmitdaļa, tātad 10%. Vari arī saskaitīt, cik desmitdaļu ietilpst daļā.',
    'Запиши часть и целое дробью и подбери к ней проценты. 7 из 70 это одна десятая, то есть 10%. Можно и посчитать, сколько десятых помещается в части.'),
  rise: W('A rise is added on top. Find that percent of the old price, then add it. For example, 10% up on 40 adds 4 and makes 44.',
    'Sadārdzinājumu pieskaita klāt. Atrodi šo procentu no vecās cenas un pieskaiti. Piemēram, 40 sadārdzinot par 10%, klāt nāk 4 un iznāk 44.',
    'Подорожание прибавляют сверху. Найди этот процент от старой цены и прибавь. Например, подорожание 40 на 10% добавляет 4, получается 44.'),
  mix: W('First name what is asked: the coins off, the price to pay or the percent. Then find 10% or 25% and build from it. For 15%, add 10% and half of 10%.',
    'Vispirms nosaki, ko prasa: noņemtās monētas, maksājamo cenu vai procentus. Tad atrodi 10% vai 25% un būvē no tā. Lai iegūtu 15%, saskaiti 10% un pusi no 10%.',
    'Сначала пойми, что спрашивают: сколько монет убрали, какую цену платить или сколько процентов. Потом найди 10% или 25% и собирай из них. Для 15% сложи 10% и половину от 10%.'),
};

export const HARD_PERCENTAGES = {
  [OUT]: {
    title: W('Out of a hundred', 'No simta', 'Из ста'),
    description: W('See a percent as squares on a grid of 100.', 'Ieraugi procentus kā rūtiņas režģī ar 100 rūtiņām.', 'Увидь проценты как клетки в сетке из 100 клеток.'),
    challenge: { title: W('Fill the whole grid', 'Aizpildi visu režģi', 'Заполни всю сетку'), description: W('Pair up percents that make one full grid before time runs out.', 'Saliec pāros procentus, kas aizpilda visu režģi, pirms beidzas laiks.', 'Подбери пары процентов на целую сетку, пока не вышло время.') },
    hint: HINT.hundred,
    practice: [
      grid(17, W('The cat’s blanket has 100 squares. Colour 17% of them.', 'Kaķa segā ir 100 rūtiņu. Iekrāso 17% no tām.', 'В пледе кота 100 клеток. Закрась 17% из них.'),
        W('17% means 17 out of 100, so colour 17 squares: one column of 10 and 7 more.', '17% nozīmē 17 no 100, tāpēc iekrāso 17 rūtiņas: vienu kolonnu ar 10 rūtiņām un vēl 7.', '17% — это 17 из 100, поэтому закрась 17 клеток: столбец из 10 и ещё 7.')),
      claim(54, 100, 45, W('A grid has 100 squares and 45 are painted. Max says that is 54%. Is Max right?', 'Režģī ir 100 rūtiņu, un 45 ir nokrāsotas. Makss saka, ka tas ir 54%. Vai tā ir taisnība?', 'В сетке 100 клеток, 45 закрашены. Макс говорит, что это 54%. Это правда?'), {},
        W('45 squares out of 100 are 45%, not 54%. Each square is 1%.', '45 rūtiņas no 100 ir 45%, nevis 54%. Katra rūtiņa ir 1%.', '45 клеток из 100 — это 45%, а не 54%. Каждая клетка — это 1%.')),
      left(100, 37, W('Anna has 100 coins and spends 37% of them. How many coins does she keep?', 'Annai ir 100 monētu, un viņa iztērē 37% no tām. Cik monētu viņai paliek?', 'У Анны 100 монет, она тратит 37% из них. Сколько монет у неё остаётся?'), TYPED),
      grid(40, W('Minka wants 60% of a quilt with 100 squares to stay white. Colour all the other squares.', 'Minka grib, lai 60% no segas ar 100 rūtiņām paliek baltas. Iekrāso visas pārējās rūtiņas.', 'Минка хочет, чтобы 60% одеяла из 100 клеток остались белыми. Закрась все остальные клетки.'),
        W('The whole quilt is 100%. 100% − 60% = 40%, so colour 40 squares.', 'Visa sega ir 100%. 100% − 60% = 40%, tāpēc jāiekrāso 40 rūtiņas.', 'Всё одеяло — это 100%. 100% − 60% = 40%, значит, нужно закрасить 40 клеток.'), TWO),
    ],
    stretch: pairs100([35, 65, 20, 80, 45, 55, 30],
      W('Find every pair of percents that together fill a whole grid, 100%.', 'Atrodi visus procentu pārus, kas kopā aizpilda visu režģi, tas ir, 100%.', 'Найди все пары процентов, которые вместе заполняют всю сетку, то есть 100%.'), { ...TWO, hint: HINT.fill }),
    boss: [
      words(W('Max has read 72% of his book. What percent of the book is still left to read?', 'Makss ir izlasījis 72% grāmatas. Cik procentu grāmatas viņam vēl jāizlasa?', 'Макс прочитал 72% книги. Сколько процентов книги ему ещё осталось прочитать?'),
        percents([28, 38, 72]), W('The whole book is 100%. 100% − 72% = 28%.', 'Visa grāmata ir 100%. 100% − 72% = 28%.', 'Вся книга — это 100%. 100% − 72% = 28%.'), TWO),
      left(100, 8, W('The cat’s bag holds 100 coins. Max borrows 8% of them. How many coins are still in the bag?', 'Kaķa maciņā ir 100 monētu. Makss aizņemas 8% no tām. Cik monētu vēl ir maciņā?', 'В кошельке кота 100 монет. Макс берёт в долг 8% этих монет. Сколько монет остаётся в кошельке?'), { ...JUDGED, ...TWO }),
      fix(W('100% − 64% = 46%', '100% − 64% = 46%', '100% − 64% = 46%'), percents([36, 46, 44]),
        W('On a grid, 64% of the squares are blue. Minka worked out the rest and slipped. What percent is not blue?', 'Režģī 64% rūtiņu ir zilas. Minka rēķināja pārējās un kļūdījās. Cik procentu nav zilas?', 'В сетке 64% клеток синие. Минка считала остальные и ошиблась. Сколько процентов клеток не синие?'),
        W('100% − 64% = 36%. Check it: 64 and 36 make 100.', '100% − 64% = 36%. Pārbaude: 64 un 36 kopā ir 100.', '100% − 64% = 36%. Проверка: 64 и 36 вместе дают 100.'),
        { ...TWO, hint: W('Work the rest out yourself: the part and the rest always make 100%. Check each choice against that.', 'Pats izrēķini atlikumu: daļa un atlikums kopā vienmēr ir 100%. Pārbaudi katru variantu ar to.', 'Сам найди остаток: часть и остаток вместе всегда дают 100%. Проверь каждый вариант по этому.') }),
    ],
    extra: [
      grid(83, W('Anna plants 83% of a garden bed with 100 spaces. Colour the planted spaces.', 'Anna apstāda 83% dobes, kurā ir 100 vietu. Iekrāso apstādītās vietas.', 'Анна засаживает 83% грядки, где 100 мест. Закрась засаженные места.'),
        W('83% is 83 out of 100: eight columns of 10 and 3 more.', '83% ir 83 no 100: astoņas kolonnas pa 10 un vēl 3.', '83% — это 83 из 100: восемь столбцов по 10 и ещё 3.'), TWO),
      left(100, 55, W('A puzzle costs 55% of Max’s 100 coins. How many coins will Max have left?', 'Puzle maksā 55% no Maksa 100 monētām. Cik monētu Maksam paliks?', 'Пазл стоит 55% от 100 монет Макса. Сколько монет останется у Макса?'), { ...TYPED, ...TWO }),
    ],
  },

  [PARTS]: {
    title: W('Half, quarter, tenth', 'Puse, ceturtdaļa, desmitdaļa', 'Половина, четверть, десятая'),
    description: W('Use equal parts to find 50%, 25% and 10%.', 'Atrodi 50%, 25% un 10%, dalot vienādās daļās.', 'Находи 50%, 25% и 10% с помощью равных частей.'),
    challenge: { title: W('Half or quarter?', 'Puse vai ceturtdaļa?', 'Половина или четверть?'), description: W('Sort fractions into 50% and 25% before time runs out.', 'Sašķiro daļas pa 50% un 25%, pirms beidzas laiks.', 'Разложи дроби на 50% и 25%, пока не вышло время.') },
    hint: HINT.parts,
    practice: [
      amount(80, 50, frame(['The cat has {n} and saves {p}% of them. How many coins is that?', 'Kaķim ir {n}, un tas iekrāj {p}% no tām. Cik monētu tas ir?', 'У кота {n}, и он откладывает {p}% из них. Сколько это монет?'], 50, 80)),
      amount(80, 25, frame(['Anna finds {n} and gives {p}% of them to Max. How many coins does Max get?', 'Anna atrod {n} un {p}% no tām atdod Maksam. Cik monētu saņem Makss?', 'Анна находит {n} и отдаёт Максу {p}% из них. Сколько монет получает Макс?'], 25, 80), TYPED),
      claim(10, 90, 9, W('Max says 10% of 90 coins is 9 coins. Is that correct?', 'Makss saka, ka 10% no 90 monētām ir 9 monētas. Vai tas ir pareizi?', 'Макс говорит, что 10% от 90 монет — это 9 монет. Это верно?'), { pictured: true }),
      fix(W('25% × 120 = 60', '25% × 120 = 60', '25% × 120 = 60'), [30, 60, 25],
        W('Minka halved 120 only once to find 25%. What is the right number?', 'Minka, meklējot 25% no 120, dalīja uz pusēm tikai vienreiz. Kāds ir pareizais skaitlis?', 'Минка искала 25% от 120 и разделила пополам только один раз. Какое число верное?'),
        W('25% is a quarter, so halve twice: 120 ÷ 2 = 60, then 60 ÷ 2 = 30.', '25% ir ceturtdaļa, tāpēc dali uz pusēm divreiz: 120 ÷ 2 = 60, tad 60 ÷ 2 = 30.', '25% это четверть, поэтому дели пополам дважды: 120 ÷ 2 = 60, потом 60 ÷ 2 = 30.'), { pic: [120, 25, 'amount'] }),
    ],
    stretch: sortScores([[1, 2], [1, 4]], [[25, 100], [50, 100], [3, 6], [2, 8], [5, 20], [10, 20]],
      W('Sort the cards into 50% (1/2) and 25% (1/4). Two of them are parts of 100.', 'Sašķiro kartītes pa 50% (1/2) un 25% (1/4). Divas no tām ir daļas no 100.', 'Разложи карточки на 50% (1/2) и 25% (1/4). Две из них — части от 100.'), TWO),
    boss: [
      left(100, 65, W('Anna has 100 coins and spends 65% of them on paints. How many coins are left?', 'Annai ir 100 monētu, un 65% no tām viņa iztērē krāsām. Cik monētu paliek?', 'У Анны 100 монет, 65% из них она тратит на краски. Сколько монет остаётся?'), { review: OUT, ...TWO }),
      amount(240, 25, frame(['Max has {n}. He puts {p}% of them in a jar. How many coins go in the jar?', 'Maksam ir {n}. Viņš ieliek burkā {p}% no tām. Cik monētu nonāk burkā?', 'У Макса {n}. Он кладёт в банку {p}% из них. Сколько монет попадает в банку?'], 25, 240), { ...JUDGED, ...TWO }),
      compare([50, 60], [25, 200], W('Anna takes 50% of 60 coins and Max takes 25% of 200 coins. Anna says she gets more. Is she right?', 'Anna paņem 50% no 60 monētām, Makss 25% no 200 monētām. Anna saka, ka viņai ir vairāk. Vai tas ir pareizi?', 'Анна берёт 50% от 60 монет, а Макс 25% от 200 монет. Анна говорит, что у неё больше. Это так?'), THREE),
    ],
    extra: [
      grid(29, W('The cat paints 29% of a board with 100 squares. Colour the painted squares.', 'Kaķis nokrāso 29% no dēļa ar 100 rūtiņām. Iekrāso nokrāsotās rūtiņas.', 'Кот красит 29% доски из 100 клеток. Закрась покрашенные клетки.'),
        W('29% is 29 out of 100: two columns of 10 and 9 more.', '29% ir 29 no 100: divas kolonnas pa 10 un vēl 9.', '29% — это 29 из 100: два столбца по 10 и ещё 9.'), { review: OUT, ...TWO }),
      left(100, 43, W('A train has 100 seats and 43% of them are taken. How many seats are free?', 'Vilcienā ir 100 sēdvietu, un 43% no tām ir aizņemtas. Cik sēdvietu ir brīvas?', 'В поезде 100 мест, 43% из них заняты. Сколько мест свободно?'), { review: OUT, ...TYPED, ...TWO }),
    ],
  },

  [BUILD]: {
    title: W('Build it from ten', 'Saliec no desmit', 'Собери из десяти'),
    description: W('Make 20%, 30%, 5% and 75% out of easier parts.', 'Iegūsti 20%, 30%, 5% un 75% no vieglākām daļām.', 'Получай 20%, 30%, 5% и 75% из простых частей.'),
    challenge: { title: W('Steps of ten percent', 'Soļi pa desmit procentiem', 'Шаги по десять процентов'), description: W('Fill the gaps in a ladder of 10% steps before time runs out.', 'Aizpildi tukšās vietas 10% soļu kāpnēs, pirms beidzas laiks.', 'Заполни пропуски в лесенке по 10%, пока не вышло время.') },
    hint: HINT.build,
    practice: [
      amount(120, 10, frame(['The cat’s jar holds {n}. It spends {p}% of them. How many coins is that?', 'Kaķa burkā ir {n}. Tas iztērē {p}% no tām. Cik monētu tas iztērē?', 'В банке кота {n}. Он тратит {p}% из них. Сколько это монет?'], 10, 120)),
      amount(120, 30, W(
        'Next week the cat spends 30% of its 120 coins. How many coins is that?', 'Nākamnedēļ kaķis iztērē 30% no savām 120 monētām. Cik monētu tas iztērē?', 'На следующей неделе кот тратит 30% от своих 120 монет. Сколько это монет?'), { ...TYPED, ...TWO }),
      claim(5, 140, 14, W('Max says 5% of 140 coins is 14 coins. Is that true?', 'Makss saka, ka 5% no 140 monētām ir 14 monētas. Vai tas ir patiesi?', 'Макс говорит, что 5% от 140 монет — это 14 монет. Это правда так?'), { pictured: true, ...TWO }),
      fix(W('20% × 160 = 20', '20% × 160 = 20', '20% × 160 = 20'), [32, 20, 16],
        W('Minka thinks 20% of 160 coins is just 20 coins. What should the number be?', 'Minka domā, ka 20% no 160 monētām ir vienkārši 20 monētas. Kādam jābūt skaitlim?', 'Минка думает, что 20% от 160 монет это просто 20 монет. Каким должно быть число?'),
        W('10% of 160 is 16. 20% is two of those: 2 × 16 = 32.', '10% no 160 ir 16. 20% ir divas tādas daļas: 2 × 16 = 32.', '10% от 160 равны 16. 20% это две такие части: 2 × 16 = 32.'), { pic: [160, 20, 'amount'], ...TWO }),
    ],
    stretch: steps10(180, [1, 3], [28, 64],
      W('Anna lists 10%, 20%, 30%, 40% and 50% of 180 coins. Fill the two gaps.', 'Anna pieraksta 10%, 20%, 30%, 40% un 50% no 180 monētām. Aizpildi abas tukšās vietas.', 'Анна записывает 10%, 20%, 30%, 40% и 50% от 180 монет. Заполни два пропуска.'), TWO),
    boss: [
      fix(W('50% × 240 = 50', '50% × 240 = 50', '50% × 240 = 50'), [120, 50, 190],
        W('Anna wants 50% of the 240 coins she shares with Max. Minka counted out 50. Which number fixes the slip?', 'Anna grib 50% no 240 monētām, kas viņai ir kopīgas ar Maksu. Minka noskaitīja 50. Kurš skaitlis labo kļūdu?', 'Анна хочет 50% от 240 монет, общих с Максом. Минка отсчитала 50. Какое число исправит ошибку?'),
        W('50% is a half: 240 ÷ 2 = 120.', '50% ir puse: 240 ÷ 2 = 120.', '50% это половина: 240 ÷ 2 = 120.'), { pic: [240, 50, 'amount'], review: PARTS, ...TWO }),
      amount(160, 75, frame(['The cat has {n} and spends {p}% of them on a climbing tree. How many coins does the tree cost?', 'Kaķim ir {n}, un {p}% no tām tas iztērē kāpšanas kokam. Cik monētu maksā koks?', 'У кота {n}, и {p}% из них он тратит на дерево для лазанья. Сколько монет стоит дерево?'], 75, 160), { ...JUDGED, ...TWO }),
      amount(220, 15, frame(['Max has {n} and gives {p}% of them to the animal shelter. How many coins does he give?', 'Maksam ir {n}, un {p}% no tām viņš ziedo dzīvnieku patversmei. Cik monētu viņš ziedo?', 'У Макса {n}, и {p}% из них он отдаёт приюту для животных. Сколько монет он отдаёт?'], 15, 220), { ...TYPED, ...THREE }),
    ],
    extra: [
      amount(360, 25, frame(['A class collects {n} and uses {p}% of them for seeds. How many coins go on seeds?', 'Klase savāc {n} un {p}% no tām izlieto sēklām. Cik monētu aiziet sēklām?', 'Класс собрал {n} и тратит {p}% из них на семена. Сколько монет уходит на семена?'], 25, 360), { review: PARTS, ...TWO }),
      claim(50, 260, 120, W('Minka’s note says 50% of 260 coins is 120 coins. Is the note right?', 'Minkas zīmītē rakstīts: 50% no 260 monētām ir 120 monētas. Vai zīmītē ir taisnība?', 'В записке Минки сказано: 50% от 260 монет — это 120 монет. Записка права?'), { pictured: true, review: PARTS, ...TWO }),
    ],
  },

  [BIG]: {
    title: W('Bigger amounts', 'Lielāki daudzumi', 'Большие суммы'),
    description: W('Find one friendly piece of a large amount, then scale it.', 'Atrodi vienu ērtu daļu no liela daudzuma un tad pavairo to.', 'Найди одну удобную часть большой суммы и умножь её.'),
    challenge: { title: W('Two things to pay for', 'Divi pirkumi', 'Две покупки'), description: W('Take two percents out of one big purse before time runs out.', 'Atņem no liela maka divas procentu daļas, pirms beidzas laiks.', 'Вычти из большого кошелька две доли в процентах, пока не вышло время.') },
    hint: HINT.big,
    practice: [
      amount(200, 10, frame(['A treasure chest holds {n}, and {p}% of them are silver. How many silver coins are there?', 'Dārgumu lādē ir {n}, un {p}% no tām ir sudraba. Cik ir sudraba monētu?', 'В сундуке {n}, и {p}% из них серебряные. Сколько там серебряных монет?'], 10, 200)),
      amount(150, 20, frame(['The fair earns {n}. The cat’s stall gets {p}% of them. How many coins is that?', 'Tirdziņš nopelna {n}. Kaķa stendam pienākas {p}% no tām. Cik monētu tas ir?', 'Ярмарка зарабатывает {n}. Палатка кота получает {p}% из них. Сколько это монет?'], 20, 150), { ...TYPED, ...TWO }),
      claim(25, 360, 90, W('The fair’s cashier says 25% of the 360 coins is 90 coins. Does that add up?', 'Tirdziņa kasiere saka, ka 25% no 360 monētām ir 90 monētas. Vai tas sakrīt?', 'Кассирша на ярмарке говорит, что 25% от 360 монет — это 90 монет. Это сходится?'), { pictured: true, ...TWO }),
      fix(W('30% × 450 = 150', '30% × 450 = 150', '30% × 450 = 150'), [135, 150, 45],
        W('Minka tried 30% of 450 coins by dividing by 3. What is the correct number?', 'Minka, meklējot 30% no 450 monētām, dalīja ar 3. Kāds ir pareizais skaitlis?', 'Минка искала 30% от 450 монет и разделила на 3. Какое число правильное?'),
        W('30% is not a third. 450 ÷ 10 = 45, and 3 × 45 = 135.', '30% nav trešdaļa. 450 ÷ 10 = 45, un 3 × 45 = 135.', '30% это не треть. 450 ÷ 10 = 45, а 3 × 45 = 135.'), { pic: [450, 30, 'amount'], ...TWO }),
    ],
    stretch: words(W('Anna has 600 coins. She spends 25% on a tent and 10% on a rope. How many coins are left?', 'Annai ir 600 monētas. 25% viņa iztērē teltij un 10% virvei. Cik monētu paliek?', 'У Анны 600 монет. 25% она тратит на палатку и 10% на верёвку. Сколько монет остаётся?'),
      ['390', '450', '565'], W('The tent takes 600 ÷ 4 = 150 and the rope 600 ÷ 10 = 60. Then 600 − 150 − 60 = 390.', 'Teltij aiziet 600 ÷ 4 = 150 un virvei 600 ÷ 10 = 60. Tad 600 − 150 − 60 = 390.', 'На палатку уходит 600 ÷ 4 = 150, на верёвку 600 ÷ 10 = 60. Потом 600 − 150 − 60 = 390.'), TWO),
    boss: [
      amount(400, 15, frame(['The cat club has {n} and spends {p}% of them on snacks. How many coins go on snacks?', 'Kaķu klubam ir {n}, un {p}% no tām aiziet našķiem. Cik monētu iztērē našķiem?', 'У кошачьего клуба {n}, и {p}% из них идут на лакомства. Сколько монет тратят на лакомства?'], 15, 400), { review: BUILD, ...TWO }),
      amount(480, 75, frame(['Max saved {n}. A telescope takes {p}% of them. How many coins does it cost?', 'Maksam ir sakrātas {n}. Teleskopam vajag {p}% no tām. Cik monētu tas maksā?', 'У Макса накоплено {n}. На телескоп уходит {p}% из них. Сколько монет он стоит?'], 75, 480), { ...TYPED, ...TWO }),
      compare([30, 320], [20, 450], W('Max says 30% of 320 coins is more than 20% of 450 coins. Is Max right?', 'Makss saka, ka 30% no 320 monētām ir vairāk nekā 20% no 450 monētām. Vai tā ir taisnība?', 'Макс говорит, что 30% от 320 монет больше, чем 20% от 450 монет. Это правда?'), THREE),
    ],
    extra: [
      amount(260, 30, W(
        'A baker sells buns for 260 coins, and 30% of that is profit. How many coins is the profit?', 'Maiznieks nopelna no bulciņām 260 monētas, un 30% no tām ir peļņa. Cik monētu ir peļņa?', 'Пекарь получает за булочки 260 монет, и 30% из них прибыль. Сколько монет составляет прибыль?'), { review: BUILD, ...JUDGED, ...TWO }),
      claim(5, 320, 16, W('The cat says 5% of 320 coins is 16 coins. Is that correct?', 'Kaķis saka, ka 5% no 320 monētām ir 16 monētas. Vai tas ir pareizi?', 'Кот говорит, что 5% от 320 монет — это 16 монет. Это верно?'), { pictured: true, review: BUILD, ...TWO }),
    ],
  },

  [OFF]: {
    title: W('How much comes off', 'Cik noņem no cenas', 'Сколько убирают из цены'),
    description: W('Work out the coins a discount takes off a price.', 'Aprēķini, cik monētu atlaide noņem no cenas.', 'Считай, сколько монет скидка убирает из цены.'),
    challenge: { title: W('Sale basket', 'Izpārdošanas grozs', 'Корзина на распродаже'), description: W('Pick two sale items and keep the right amount before time runs out.', 'Izvēlies divas preces ar atlaidi un paturi īsto summu, pirms beidzas laiks.', 'Выбери две вещи со скидкой и оставь нужную сумму, пока не вышло время.') },
    hint: HINT.off,
    practice: [
      offBy(SHOP.mouse, 60, 50),
      offBy(SHOP.basket, 90, 10, TYPED),
      fix(W('20% × 120 = 96', '20% × 120 = 96', '20% × 120 = 96'), [24, 96, 20],
        W('A kite costs 120 coins with 20% off. Minka mixed up the discount and the new price. How many coins come off?', 'Gaisa pūķis maksā 120 monētas, atlaide ir 20%. Minka sajauca atlaidi ar jauno cenu. Cik monētu noņem?', 'Воздушный змей стоит 120 монет, скидка 20%. Минка перепутала скидку и новую цену. Сколько монет убирают?'),
        W('The discount is 20% of 120: 120 ÷ 5 = 24. The 96 is what you pay.', 'Atlaide ir 20% no 120: 120 ÷ 5 = 24. 96 ir tas, kas jāmaksā.', 'Скидка — это 20% от 120: 120 ÷ 5 = 24. А 96 это то, что платят.'), { pic: [120, 20, 'amount'], ...TWO }),
      claim(30, 150, 45, W('The shop sign says a tent costs 150 coins with 30% off, so 45 coins come off. Is that true?', 'Veikala zīmē rakstīts: telts maksā 150 monētas, atlaide 30%, tātad noņem 45 monētas. Vai tas ir patiesi?', 'На табличке в магазине: палатка стоит 150 монет, скидка 30%, значит, убирают 45 монет. Это правда?'), { pictured: true, ...TWO }),
    ],
    stretch: budget(160, 70, [['chair', 80, 25], ['ball', 60, 50], ['book', 100, 50], ['plant', 50, 20]],
      W('Anna has 160 coins for the cat’s room. Buy 2 sale items and keep 70 coins.', 'Annai ir 160 monētas kaķa istabai. Nopērc 2 preces ar atlaidi un paturi 70 monētas.', 'У Анны 160 монет на комнату кота. Купи 2 вещи со скидкой и оставь 70 монет.'), TWO),
    boss: [
      amount(250, 20, frame(['The zoo shop made {n}, and {p}% of them go to the penguins. How many coins do the penguins get?', 'Zoodārza veikals ieņēma {n}, un {p}% no tām tiek pingvīniem. Cik monētu tiek pingvīniem?', 'Магазин зоопарка получил {n}, и {p}% из них идут пингвинам. Сколько монет достаётся пингвинам?'], 20, 250), { review: BIG, ...TWO }),
      offBy(SHOP.drum, 240, 75, { ...JUDGED, ...TWO }),
      compare([10, 300], [50, 70], W('Anna says 10% off a 300-coin tent takes off more than 50% off a 70-coin lamp. Does that add up?', 'Anna saka, ka 10% atlaide teltij par 300 monētām noņem vairāk nekā 50% atlaide lampai par 70 monētām. Vai tas sakrīt?', 'Анна говорит, что скидка 10% на палатку за 300 монет убирает больше, чем 50% на лампу за 70 монет. Это сходится?'), THREE),
    ],
    extra: [
      amount(340, 10, frame(['The library has {n} and spends {p}% on new shelves. How many coins do the shelves take?', 'Bibliotēkai ir {n}, un {p}% tā iztērē jauniem plauktiem. Cik monētu aiziet plauktiem?', 'У библиотеки {n}, и {p}% идут на новые полки. Сколько монет уходит на полки?'], 10, 340), { review: BIG, ...TWO }),
      fix(W('25% × 440 = 25', '25% × 440 = 25', '25% × 440 = 25'), [110, 25, 220],
        W('Minka says 25% of 440 coins is 25 coins. What number should it be?', 'Minka saka, ka 25% no 440 monētām ir 25 monētas. Kādam skaitlim jābūt?', 'Минка говорит, что 25% от 440 монет — это 25 монет. Какое число должно получиться?'),
        W('25% is a quarter: 440 ÷ 4 = 110.', '25% ir ceturtdaļa: 440 ÷ 4 = 110.', '25% это четверть: 440 ÷ 4 = 110.'), { pic: [440, 25, 'amount'], review: BIG, ...TWO }),
    ],
  },

  [PAY]: {
    title: W('The sale price', 'Cena ar atlaidi', 'Цена со скидкой'),
    description: W('Find what you pay: take the discount away, or pay the rest of 100%.', 'Atrodi, cik jāmaksā: atņem atlaidi vai maksā atlikušo daļu no 100%.', 'Узнай, сколько платить: вычти скидку или заплати остаток от 100%.'),
    challenge: { title: W('Spend it just right', 'Iztērē tieši tik', 'Потрать ровно столько'), description: W('Choose two sale prices that leave the planned coins before time runs out.', 'Izvēlies divas cenas ar atlaidi tā, lai paliek plānotās monētas, pirms beidzas laiks.', 'Выбери две цены со скидкой, чтобы остался нужный запас, пока не вышло время.') },
    hint: HINT.pay,
    practice: [
      paidFor(SHOP.mouse, 50, 10),
      paidFor(SHOP.basket, 80, 25, TYPED),
      claim(70, 80, 56, W('An 80-coin lamp is 30% off, so Anna pays 70% of the price. She says that is 56 coins. Is she right?', 'Lampai par 80 monētām ir 30% atlaide, tāpēc Anna maksā 70% no cenas. Viņa saka, ka tās ir 56 monētas. Vai viņai ir taisnība?', 'Лампа за 80 монет со скидкой 30%, значит, Анна платит 70% цены. Она говорит, что это 56 монет. Она права?'), { pictured: true, ...TWO }),
      fix(W('120 − 25 = 95', '120 − 25 = 95', '120 − 25 = 95'), [90, 95, 30],
        W('A kite costs 120 coins with 25% off. Minka took away 25 coins. What is the real sale price?', 'Gaisa pūķis maksā 120 monētas, atlaide ir 25%. Minka atņēma 25 monētas. Kāda ir īstā cena ar atlaidi?', 'Воздушный змей стоит 120 монет, скидка 25%. Минка вычла 25 монет. Какая настоящая цена со скидкой?'),
        W('25% of 120 is 120 ÷ 4 = 30 coins. 120 − 30 = 90.', '25% no 120 ir 120 ÷ 4 = 30 monētas. 120 − 30 = 90.', '25% от 120 — это 120 ÷ 4 = 30 монет. 120 − 30 = 90.'), { pic: [120, 25, 'sale'], ...TWO }),
    ],
    stretch: budget(200, 40, [['chair', 100, 10], ['book', 140, 50], ['mouse', 125, 20], ['plant', 80, 25]],
      W('Max has 200 coins. Buy 2 sale items and keep 40 coins.', 'Maksam ir 200 monētas. Nopērc 2 preces ar atlaidi un paturi 40 monētas.', 'У Макса 200 монет. Купи 2 вещи со скидкой и оставь 40 монет.'), TWO),
    boss: [
      fix(W('30% × 200 = 30', '30% × 200 = 30', '30% × 200 = 30'), [60, 30, 140],
        W('A cat house costs 200 coins with 30% off. Minka says 30 coins come off. How many really come off?', 'Kaķu mājiņa maksā 200 monētas, atlaide ir 30%. Minka saka, ka noņem 30 monētas. Cik monētu noņem patiesībā?', 'Домик для кота стоит 200 монет, скидка 30%. Минка говорит, что убирают 30 монет. Сколько убирают на самом деле?'),
        W('10% of 200 is 20, and 3 × 20 = 60 coins come off.', '10% no 200 ir 20, un 3 × 20 = 60 monētas noņem.', '10% от 200 — это 20, а 3 × 20 = 60 монет убирают.'), { pic: [200, 30, 'amount'], review: OFF, ...TWO }),
      paidFor(SHOP.tent, 250, 20, { ...JUDGED, ...TWO }, direct(250, 20)),
      words(W('A 160-coin sledge is 25% off. Max pays with 150 coins. How much change does he get?', 'Ragavām par 160 monētām ir 25% atlaide. Makss maksā ar 150 monētām. Cik monētu atlikuma viņš saņem?', 'Санки за 160 монет продают со скидкой 25%. Макс даёт 150 монет. Сколько монет сдачи он получит?'),
        ['30', '40', '15'], W('The sale price is 160 − 40 = 120. The change is 150 − 120 = 30.', 'Cena ar atlaidi ir 160 − 40 = 120. Atlikums ir 150 − 120 = 30.', 'Цена со скидкой 160 − 40 = 120. Сдача 150 − 120 = 30.'), THREE),
    ],
    extra: [
      offBy(SHOP.scooter, 400, 15, { review: OFF, ...TWO }),
      claim(20, 350, 80, W('A bike costs 350 coins with 20% off. Anna says 80 coins come off. Is Anna right?', 'Velosipēds maksā 350 monētas, atlaide ir 20%. Anna saka, ka noņem 80 monētas. Vai tā ir taisnība?', 'Велосипед стоит 350 монет, скидка 20%. Анна говорит, что убирают 80 монет. Это правда?'), { pictured: true, review: OFF, ...TWO }),
    ],
  },

  [OFFERS]: {
    title: W('Which offer is better?', 'Kurš piedāvājums labāks?', 'Какое предложение выгоднее?'),
    description: W('Turn two offers into coins and compare them.', 'Pārvērt divus piedāvājumus monētās un salīdzini.', 'Переведи два предложения в монеты и сравни.'),
    challenge: { title: W('Four different offers', 'Četri dažādi piedāvājumi', 'Четыре разных предложения'), description: W('Every item has its own discount. Find a pair that fits before time runs out.', 'Katrai precei ir sava atlaide. Atrodi derīgu pāri, pirms beidzas laiks.', 'У каждой вещи своя скидка. Найди подходящую пару, пока не вышло время.') },
    hint: HINT.offers,
    practice: [
      offBy(SHOP.basket, 150, 20, TYPED),
      words(W('A 150-coin bed: Shop A takes 20% off, Shop B takes 25 coins off. Where is it cheaper?', 'Gulta maksā 150 monētas. Veikalā A atlaide ir 20%, veikalā B noņem 25 monētas. Kur ir lētāk?', 'Лежанка стоит 150 монет. В магазине А скидка 20%, в магазине Б убирают 25 монет. Где дешевле?'),
        [W('Shop A', 'Veikalā A', 'В магазине А'), W('Shop B', 'Veikalā B', 'В магазине Б'), SAME],
        W('20% of 150 is 150 ÷ 5 = 30 coins. 30 is more than 25, so Shop A is cheaper.', '20% no 150 ir 150 ÷ 5 = 30 monētas. 30 ir vairāk nekā 25, tāpēc veikals A ir lētāks.', '20% от 150 — это 150 ÷ 5 = 30 монет. 30 больше 25, значит, в магазине А дешевле.'), TWO),
      beats(10, 220, 25, W('Max says 10% off a 220-coin tent saves more than taking 25 coins off. Is that correct?', 'Makss saka, ka 10% atlaide teltij par 220 monētām ietaupa vairāk nekā 25 monētu atlaide. Vai tas ir pareizi?', 'Макс говорит, что скидка 10% на палатку за 220 монет выгоднее, чем минус 25 монет. Это верно?'), TWO),
      fix(W('240 − 50 = 190', '240 − 50 = 190', '240 − 50 = 190'), [180, 190, 60],
        W('A coat costs 240 coins: 25% off or 50 coins off. Minka picked the 50 coins. What is the lowest price?', 'Mētelis maksā 240 monētas: 25% atlaide vai 50 monētu atlaide. Minka izvēlējās 50 monētas. Kāda ir zemākā cena?', 'Пальто стоит 240 монет: скидка 25% или минус 50 монет. Минка выбрала минус 50. Какая самая низкая цена?'),
        W('25% of 240 is 60 coins, which beats 50. 240 − 60 = 180.', '25% no 240 ir 60 monētas, tas ir vairāk nekā 50. 240 − 60 = 180.', '25% от 240 — это 60 монет, это больше 50. 240 − 60 = 180.'), { pic: [240, 25, 'sale'], ...TWO }),
    ],
    stretch: budget(250, 30, [['chair', 150, 20], ['book', 200, 50], ['plant', 180, 25], ['ball', 100, 15]],
      W('Four items, four different discounts. With 250 coins, buy 2 and keep 30 coins.', 'Četras preces, četras dažādas atlaides. Ar 250 monētām nopērc 2 preces un paturi 30 monētas.', 'Четыре вещи, четыре разные скидки. Имея 250 монет, купи 2 и оставь 30 монет.'), THREE),
    boss: [
      fix(W('320 − 25 = 295', '320 − 25 = 295', '320 − 25 = 295'), [240, 295, 80],
        W('A drum costs 320 coins with 25% off. Minka says the sale price is 295. What is it really?', 'Bungas maksā 320 monētas, atlaide ir 25%. Minka saka, ka cena ar atlaidi ir 295. Kāda tā ir patiesībā?', 'Барабан стоит 320 монет, скидка 25%. Минка говорит, что цена со скидкой 295. Какая она на самом деле?'),
        W('25% of 320 is 320 ÷ 4 = 80 coins. 320 − 80 = 240.', '25% no 320 ir 320 ÷ 4 = 80 monētas. 320 − 80 = 240.', '25% от 320 — это 320 ÷ 4 = 80 монет. 320 − 80 = 240.'), { pic: [320, 25, 'sale'], review: PAY, ...THREE }),
      words(W('Which drum costs less: one for 300 coins at 20% off, or one for 280 coins at 10% off?', 'Kuras bungas ir lētākas: par 300 monētām ar 20% atlaidi vai par 280 monētām ar 10% atlaidi?', 'Какой барабан дешевле: за 300 монет со скидкой 20% или за 280 монет со скидкой 10%?'),
        [W('The 300-coin drum', 'Bungas par 300 monētām', 'Барабан за 300 монет'), W('The 280-coin drum', 'Bungas par 280 monētām', 'Барабан за 280 монет'), SAME],
        W('300 − 60 = 240. 280 − 28 = 252. The first drum costs less.', '300 − 60 = 240. 280 − 28 = 252. Pirmās bungas ir lētākas.', '300 − 60 = 240. 280 − 28 = 252. Первый барабан дешевле.'), THREE),
      words(W('A 400-coin bike: Shop A takes 20% off, Shop B takes 65 coins off. How many coins more does Shop A save you?', 'Velosipēds maksā 400 monētas. Veikalā A atlaide ir 20%, veikalā B noņem 65 monētas. Par cik monētām veikals A ietaupa vairāk?', 'Велосипед стоит 400 монет. В магазине А скидка 20%, в магазине Б убирают 65 монет. На сколько монет больше экономит магазин А?'),
        ['15', '45', '80'], W('Shop A saves 400 ÷ 5 = 80 coins. 80 − 65 = 15.', 'Veikals A ietaupa 400 ÷ 5 = 80 monētas. 80 − 65 = 15.', 'Магазин А экономит 400 ÷ 5 = 80 монет. 80 − 65 = 15.'), THREE),
    ],
    extra: [
      paidFor(SHOP.sledge, 360, 50, { review: PAY, ...TYPED, ...THREE }),
      beats(30, 210, 60, W('Anna says 30% off a 210-coin lamp saves more than 60 coins. Is that true?', 'Anna saka, ka 30% atlaide lampai par 210 monētām ietaupa vairāk nekā 60 monētas. Vai tas ir patiesi?', 'Анна говорит, что скидка 30% на лампу за 210 монет экономит больше 60 монет. Это правда так?'), { review: PAY, ...THREE }),
    ],
  },

  [FIND]: {
    title: W('What percent is it?', 'Cik procentu tas ir?', 'Сколько это процентов?'),
    description: W('Go the other way: start with a part and find the percent.', 'Ej pretējā virzienā: no daļas atrodi procentus.', 'Иди в обратную сторону: по части находи проценты.'),
    challenge: { title: W('Max’s scores', 'Maksa rezultāti', 'Результаты Макса'), description: W('Sort shooting scores by their percent before time runs out.', 'Sašķiro metienu rezultātus pēc procentiem, pirms beidzas laiks.', 'Разложи результаты бросков по процентам, пока не вышло время.') },
    hint: HINT.find,
    practice: [
      words(W('Anna got 10 of 20 quiz questions right. What percent is that?', 'Anna pareizi atbildēja uz 10 no 20 viktorīnas jautājumiem. Cik procentu tas ir?', 'Анна верно ответила на 10 из 20 вопросов викторины. Сколько это процентов?'),
        percents([percentOf(10, 20), 10, 20]), W('10 of 20 is one half, and one half is 50%.', '10 no 20 ir puse, bet puse ir 50%.', '10 из 20 это половина, а половина — это 50%.')),
      words(W('The coach counts 7 goals from Max’s 28 shots. What percent of his shots went in?', 'Treneris saskaita, ka Makss no 28 sitieniem guva 7 vārtus. Cik procentu sitienu bija vārtos?', 'Тренер насчитал: Макс забил 7 голов из 28 ударов. Сколько процентов ударов попали в ворота?'),
        percents([percentOf(7, 28), 7, 21]), W('7 of 28 is one quarter, because 4 × 7 = 28. One quarter is 25%.', '7 no 28 ir ceturtdaļa, jo 4 × 7 = 28. Ceturtdaļa ir 25%.', '7 из 28 это четверть, потому что 4 × 7 = 28. Четверть — это 25%.'), TWO),
      claim(30, 30, 6, W('The cat caught 6 of 30 toy mice and says that is 30%. Does that add up?', 'Kaķis noķēra 6 no 30 rotaļu pelēm un saka, ka tas ir 30%. Vai tas sakrīt?', 'Кот поймал 6 из 30 игрушечных мышек и говорит, что это 30%. Это сходится?'), TWO,
        W('10% of 30 is 3, and 6 is two lots of 3. So 6 of 30 is 20%, not 30%.', '10% no 30 ir 3, bet 6 ir divas reizes pa 3. Tātad 6 no 30 ir 20%, nevis 30%.', '10% от 30 — это 3, а 6 это два раза по 3. Значит, 6 из 30 — это 20%, а не 30%.')),
      fix(W('15 of 60 = 15%', '15 no 60 = 15%', '15 из 60 = 15%'), percents([percentOf(15, 60), 15, 45]),
        W('Minka says 15 of 60 stickers is 15%. What is the right percent?', 'Minka saka, ka 15 no 60 uzlīmēm ir 15%. Kādi ir pareizie procenti?', 'Минка говорит, что 15 из 60 наклеек — это 15%. Какой процент верный?'),
        W('15 of 60 is one quarter, because 4 × 15 = 60. One quarter is 25%.', '15 no 60 ir ceturtdaļa, jo 4 × 15 = 60. Ceturtdaļa ir 25%.', '15 из 60 это четверть, потому что 4 × 15 = 60. Четверть — это 25%.'), TWO),
    ],
    stretch: sortScores([[1, 5], [1, 4]], [[12, 60], [15, 60], [8, 40], [10, 40], [30, 150], [40, 160]],
      W('Sort Max’s six scores into 20% (1/5) and 25% (1/4). His longest round had 160 shots.', 'Sašķiro sešus Maksa rezultātus pa 20% (1/5) un 25% (1/4). Garākajā kārtā bija 160 metieni.', 'Разложи шесть результатов Макса на 20% (1/5) и 25% (1/4). В самом длинном раунде было 160 бросков.'), THREE),
    boss: [
      words(W('A 200-coin tent: 15% off or 25 coins off. Which saves more?', 'Telts maksā 200 monētas: 15% atlaide vai 25 monētu atlaide. Kas ietaupa vairāk?', 'Палатка стоит 200 монет: скидка 15% или минус 25 монет. Что экономит больше?'),
        [W('15% off', '15% atlaide', 'Скидка 15%'), W('25 coins off', '25 monētu atlaide', 'Минус 25 монет'), W('Both save the same', 'Abas ietaupa vienādi', 'Экономия одинаковая')],
        W('15% of 200 is 20 + 10 = 30 coins. 30 is more than 25.', '15% no 200 ir 20 + 10 = 30 monētas. 30 ir vairāk nekā 25.', '15% от 200 — это 20 + 10 = 30 монет. 30 больше 25.'), { review: OFFERS, ...THREE }),
      claim(30, 120, 30, W('A 120-coin sledge now costs 90. Anna says that is 30% off. Is Anna right?', 'Ragavas maksāja 120 monētas, tagad 90. Anna saka, ka tā ir 30% atlaide. Vai tā ir taisnība?', 'Санки стоили 120 монет, теперь 90. Анна говорит, что это скидка 30%. Это правда?'), THREE,
        W('120 − 90 = 30 coins came off. 30 of 120 is one quarter, so it is 25% off, not 30%.', '120 − 90 = 30 monētas noņēma. 30 no 120 ir ceturtdaļa, tātad atlaide ir 25%, nevis 30%.', '120 − 90 = 30 монет убрали. 30 из 120 это четверть, значит, скидка 25%, а не 30%.')),
      words(W('108 of 180 seats are taken. What percent of the seats are empty?', 'No 180 sēdvietām 108 ir aizņemtas. Cik procentu sēdvietu ir tukšas?', 'Из 180 мест занято 108. Сколько процентов мест пустует?'),
        percents([100 - percentOf(108, 180), percentOf(108, 180), 72]), W('180 − 108 = 72 seats are empty. 10% of 180 is 18, and 4 × 18 = 72, so it is 40%.', '180 − 108 = 72 sēdvietas ir tukšas. 10% no 180 ir 18, un 4 × 18 = 72, tātad 40%.', '180 − 108 = 72 места пустуют. 10% от 180 — это 18, а 4 × 18 = 72, значит, 40%.'), THREE),
    ],
    extra: [
      beats(20, 350, 60, W('Max says 20% off a 350-coin tent saves more than 60 coins. Is that correct?', 'Makss saka, ka 20% atlaide teltij par 350 monētām ietaupa vairāk nekā 60 monētas. Vai tas ir pareizi?', 'Макс говорит, что скидка 20% на палатку за 350 монет экономит больше 60 монет. Это верно?'), { review: OFFERS, ...THREE }),
      words(W('Lamp A costs 140 coins with 10% off. Lamp B costs 130 coins with no discount. Which is cheaper?', 'Lampa A maksā 140 monētas ar 10% atlaidi. Lampa B maksā 130 monētas bez atlaides. Kura ir lētāka?', 'Лампа А стоит 140 монет со скидкой 10%. Лампа Б стоит 130 монет без скидки. Какая дешевле?'),
        [W('Lamp A', 'Lampa A', 'Лампа А'), W('Lamp B', 'Lampa B', 'Лампа Б'), SAME],
        W('140 − 14 = 126, and 126 is less than 130.', '140 − 14 = 126, un 126 ir mazāk nekā 130.', '140 − 14 = 126, а 126 меньше 130.'), { review: OFFERS, ...THREE }),
    ],
  },

  [RISE]: {
    title: W('Prices go up', 'Cenas aug', 'Цены растут'),
    description: W('Add a percent rise on top of an old price.', 'Pieskaiti procentu sadārdzinājumu vecajai cenai.', 'Прибавляй подорожание в процентах к старой цене.'),
    challenge: { title: W('Up, then down', 'Augšup un lejup', 'Вверх, потом вниз'), description: W('Follow a price through a rise and a sale before time runs out.', 'Izseko cenai caur sadārdzinājumu un atlaidi, pirms beidzas laiks.', 'Проследи цену через подорожание и скидку, пока не вышло время.') },
    hint: HINT.rise,
    practice: [
      amount(70, 10, W(
        'A cinema ticket costs 70 coins and goes up by 10%. How many coins is the rise?', 'Kino biļete maksā 70 monētas un sadārdzinās par 10%. Cik monētu nāk klāt?', 'Билет в кино стоит 70 монет и дорожает на 10%. На сколько монет он подорожает?'), TYPED),
      words(W('A 60-coin cat toy goes up by 10%. What is the new price?', 'Kaķa rotaļlieta maksā 60 monētas un sadārdzinās par 10%. Kāda ir jaunā cena?', 'Игрушка для кота стоит 60 монет и дорожает на 10%. Какая новая цена?'),
        ['66', '54', '70'], W('The rise is 60 ÷ 10 = 6 coins. 60 + 6 = 66.', 'Sadārdzinājums ir 60 ÷ 10 = 6 monētas. 60 + 6 = 66.', 'Подорожание 60 ÷ 10 = 6 монет. 60 + 6 = 66.'), TWO),
      riseClaim(10, 90, 99, W('A 90-coin ball goes up by 10%. Max says it now costs 110% of 90, so 99 coins. Is he right?', 'Bumba par 90 monētām sadārdzinās par 10%. Makss saka, ka tagad tā maksā 110% no 90, tas ir, 99 monētas. Vai viņam ir taisnība?', 'Мяч за 90 монет дорожает на 10%. Макс говорит, что теперь он стоит 110% от 90, то есть 99 монет. Он прав?'), TWO,
        W('The old price is 100% and the rise is 10%, so you pay 110%. 90 + 9 = 99.', 'Vecā cena ir 100% un klāt nāk 10%, tātad jāmaksā 110%. 90 + 9 = 99.', 'Старая цена — это 100%, прибавляется 10%, значит, платят 110%. 90 + 9 = 99.')),
      fix(W('150 + 20 = 170', '150 + 20 = 170', '150 + 20 = 170'), [180, 170, 120],
        W('A 150-coin lamp goes up by 20%. Minka added 20 coins. What is the real new price?', 'Lampa par 150 monētām sadārdzinās par 20%. Minka pieskaitīja 20 monētas. Kāda ir īstā jaunā cena?', 'Лампа за 150 монет дорожает на 20%. Минка прибавила 20 монет. Какая настоящая новая цена?'),
        W('20% of 150 is 150 ÷ 5 = 30 coins. 150 + 30 = 180.', '20% no 150 ir 150 ÷ 5 = 30 monētas. 150 + 30 = 180.', '20% от 150 — это 150 ÷ 5 = 30 монет. 150 + 30 = 180.'), TWO),
    ],
    stretch: words(W('A 200-coin scooter goes up by 10%. Later it is sold at 10% off. What is the price now?', 'Skrejritenis maksā 200 monētas un sadārdzinās par 10%. Vēlāk to pārdod ar 10% atlaidi. Kāda ir cena tagad?', 'Самокат за 200 монет дорожает на 10%. Позже его продают со скидкой 10%. Какая цена теперь?'),
      ['198', '200', '180'], W('Up: 200 + 20 = 220. Down by 10% of 220: 220 − 22 = 198.', 'Augšup: 200 + 20 = 220. Lejup par 10% no 220: 220 − 22 = 198.', 'Вверх: 200 + 20 = 220. Вниз на 10% от 220: 220 − 22 = 198.'), THREE),
    boss: [
      words(W('A 160-coin tent now costs 120 coins. What percent was taken off?', 'Telts maksāja 160 monētas, tagad 120. Cik procentu bija atlaide?', 'Палатка стоила 160 монет, теперь 120. Сколько процентов скидка?'),
        percents([percentOf(160 - 120, 160), 40, 75]), W('160 − 120 = 40 coins came off. 40 of 160 is one quarter, which is 25%.', '160 − 120 = 40 monētas noņēma. 40 no 160 ir ceturtdaļa, tas ir 25%.', '160 − 120 = 40 монет убрали. 40 из 160 это четверть, то есть 25%.'), { review: FIND, ...THREE }),
      words(W('A game went up from 80 to 96 coins. What percent was the rise?', 'Spēle sadārdzinājās no 80 līdz 96 monētām. Par cik procentiem tā sadārdzinājās?', 'Игра подорожала с 80 до 96 монет. На сколько процентов она подорожала?'),
        percents([percentOf(96 - 80, 80), 16, 25]), W('96 − 80 = 16 coins were added. 10% of 80 is 8, so 16 is 20%.', '96 − 80 = 16 monētas nāca klāt. 10% no 80 ir 8, tātad 16 ir 20%.', '96 − 80 = 16 монет прибавилось. 10% от 80 — это 8, значит, 16 — это 20%.'), THREE),
      riseClaim(20, 250, 270, W('A 250-coin bike goes up by 20%. Anna says it now costs 270 coins. Is that true?', 'Velosipēds par 250 monētām sadārdzinās par 20%. Anna saka, ka tagad tas maksā 270 monētas. Vai tas ir patiesi?', 'Велосипед за 250 монет дорожает на 20%. Анна говорит, что теперь он стоит 270 монет. Это правда так?'), THREE,
        W('20% of 250 is 250 ÷ 5 = 50 coins. 250 + 50 = 300, not 270.', '20% no 250 ir 250 ÷ 5 = 50 monētas. 250 + 50 = 300, nevis 270.', '20% от 250 — это 250 ÷ 5 = 50 монет. 250 + 50 = 300, а не 270.')),
    ],
    extra: [
      words(W('Anna put 45 of her 180 coins into a jar. What percent did she save?', 'Anna ielika burkā 45 no savām 180 monētām. Cik procentu viņa iekrāja?', 'Анна положила в банку 45 из своих 180 монет. Сколько процентов она отложила?'),
        percents([percentOf(45, 180), 45, 20]), W('4 × 45 = 180, so 45 is one quarter. That is 25%.', '4 × 45 = 180, tātad 45 ir ceturtdaļa. Tas ir 25%.', '4 × 45 = 180, значит, 45 это четверть. Это 25%.'), { review: FIND, ...THREE }),
      claim(10, 270, 30, W('The cat says 30 of 270 coins is exactly 10%. Does that add up?', 'Kaķis saka, ka 30 no 270 monētām ir tieši 10%. Vai tas sakrīt?', 'Кот говорит, что 30 из 270 монет это ровно 10%. Это сходится?'), { review: FIND, ...THREE },
        W('10% of 270 is 270 ÷ 10 = 27, so 30 is more than 10%.', '10% no 270 ir 270 ÷ 10 = 27, tātad 30 ir vairāk nekā 10%.', '10% от 270 — это 270 ÷ 10 = 27, значит, 30 больше, чем 10%.')),
    ],
  },

  [MIX]: {
    title: W('Shopping day', 'Iepirkšanās diena', 'День покупок'),
    description: W('Check receipts, compare carts and plan a budget with percents.', 'Pārbaudi čekus, salīdzini grozus un plāno budžetu ar procentiem.', 'Проверяй чеки, сравнивай корзины и планируй бюджет с процентами.'),
    challenge: { title: W('The big budget plan', 'Lielais budžeta plāns', 'Большой план бюджета'), description: W('Plan the whole shopping trip before time runs out.', 'Izplāno visu iepirkšanos, pirms beidzas laiks.', 'Спланируй все покупки, пока не вышло время.') },
    hint: HINT.mix,
    practice: [
      left(90, 10, W('Receipt: a kite for 90 coins, 10% off. What total should the receipt show?', 'Čeks: gaisa pūķis par 90 monētām, 10% atlaide. Kādai jābūt čeka kopsummai?', 'Чек: воздушный змей за 90 монет, скидка 10%. Какой должна быть сумма в чеке?'), TYPED),
      fix(W('140 − 30 = 110', '140 − 30 = 110', '140 − 30 = 110'), [98, 110, 42],
        W('Minka’s receipt takes 30% off a 140-coin drum, but the total is wrong. What is the right total?', 'Minkas čekā bungām par 140 monētām ir 30% atlaide, bet summa ir nepareiza. Kāda ir pareizā summa?', 'В чеке Минки барабан за 140 монет со скидкой 30%, но сумма неверная. Какая сумма правильная?'),
        W('30% of 140 is 3 × 14 = 42 coins. 140 − 42 = 98.', '30% no 140 ir 3 × 14 = 42 monētas. 140 − 42 = 98.', '30% от 140 — это 3 × 14 = 42 монеты. 140 − 42 = 98.'), { pic: [140, 30, 'sale'], ...TWO }),
      claim(15, 160, 24, W('Max’s receipt says that 15% off a 160-coin lamp saved him 24 coins. Is it right?', 'Maksa čekā rakstīts, ka 15% atlaide lampai par 160 monētām viņam ietaupīja 24 monētas. Vai tas ir pareizi?', 'В чеке Макса сказано, что скидка 15% на лампу за 160 монет сэкономила ему 24 монеты. Это так?'), { pictured: true, ...TWO }),
      words(W('Anna buys a 200-coin tent at 25% off. Max buys a 180-coin tent at 10% off. Who pays less?', 'Anna pērk telti par 200 monētām ar 25% atlaidi. Makss pērk telti par 180 monētām ar 10% atlaidi. Kurš maksā mazāk?', 'Анна покупает палатку за 200 монет со скидкой 25%. Макс покупает палатку за 180 монет со скидкой 10%. Кто платит меньше?'),
        [ANNA, MAX, BOTH], W('Anna pays 200 − 50 = 150. Max pays 180 − 18 = 162. Anna pays less.', 'Anna maksā 200 − 50 = 150. Makss maksā 180 − 18 = 162. Anna maksā mazāk.', 'Анна платит 200 − 50 = 150. Макс платит 180 − 18 = 162. Анна платит меньше.'), TWO),
    ],
    stretch: budget(300, 60, [['chair', 200, 25], ['box', 120, 25], ['star', 200, 20], ['book', 160, 50]],
      W('Anna and Max have 300 coins for the cat’s new room. Buy 2 sale items and keep 60 coins.', 'Annai un Maksam ir 300 monētas kaķa jaunajai istabai. Nopērc 2 preces ar atlaidi un paturi 60 monētas.', 'У Анны и Макса 300 монет на новую комнату кота. Купи 2 вещи со скидкой и оставь 60 монет.'), THREE),
    boss: [
      words(W('The train ticket to Grandma costs 220 coins and goes up by 20%. What is the new price?', 'Vilciena biļete uz vecmāmiņu maksā 220 monētas un sadārdzinās par 20%. Kāda ir jaunā cena?', 'Билет на поезд к бабушке стоит 220 монет и дорожает на 20%. Какая новая цена?'),
        ['264', '240', '176'], W('20% of 220 is 2 × 22 = 44. 220 + 44 = 264.', '20% no 220 ir 2 × 22 = 44. 220 + 44 = 264.', '20% от 220 — это 2 × 22 = 44. 220 + 44 = 264.'), { review: RISE, ...THREE }),
      fix(W('360 − 25 = 335', '360 − 25 = 335', '360 − 25 = 335'), [270, 335, 90],
        W('Minka’s receipt: a 360-coin bike at 25% off costs 335 coins. What should it cost?', 'Minkas čeks: velosipēds par 360 monētām ar 25% atlaidi maksā 335 monētas. Cik tam būtu jāmaksā?', 'Чек Минки: велосипед за 360 монет со скидкой 25% стоит 335 монет. Сколько он должен стоить?'),
        W('25% of 360 is 360 ÷ 4 = 90 coins. 360 − 90 = 270.', '25% no 360 ir 360 ÷ 4 = 90 monētas. 360 − 90 = 270.', '25% от 360 — это 360 ÷ 4 = 90 монет. 360 − 90 = 270.'), { pic: [360, 25, 'sale'], ...THREE }),
      words(W('Anna buys a 240-coin kite at 25% off and a 200-coin book at 10% off. What does she pay altogether?', 'Anna pērk gaisa pūķi par 240 monētām ar 25% atlaidi un grāmatu par 200 monētām ar 10% atlaidi. Cik viņa samaksā kopā?', 'Анна покупает воздушного змея за 240 монет со скидкой 25% и книгу за 200 монет со скидкой 10%. Сколько она платит всего?'),
        ['360', '370', '440'], W('Kite: 240 − 60 = 180. Book: 200 − 20 = 180. Together 180 + 180 = 360.', 'Pūķis: 240 − 60 = 180. Grāmata: 200 − 20 = 180. Kopā 180 + 180 = 360.', 'Змей: 240 − 60 = 180. Книга: 200 − 20 = 180. Всего 180 + 180 = 360.'), THREE),
    ],
    extra: [
      words(W('A 300-coin aquarium goes up by 10%. How many coins does it cost now?', 'Akvārijs par 300 monētām sadārdzinās par 10%. Cik monētu tas maksā tagad?', 'Аквариум за 300 монет дорожает на 10%. Сколько монет он стоит теперь?'),
        ['330', '310', '270'], W('10% of 300 is 30, and 300 + 30 = 330.', '10% no 300 ir 30, un 300 + 30 = 330.', '10% от 300 — это 30, а 300 + 30 = 330.'), { review: RISE, ...THREE }),
      riseClaim(10, 400, 440, W('Max says a 400-coin sofa costs 440 coins after a 10% rise. Is Max right?', 'Makss saka, ka dīvāns par 400 monētām pēc 10% sadārdzinājuma maksā 440 monētas. Vai tā ir taisnība?', 'Макс говорит, что диван за 400 монет после подорожания на 10% стоит 440 монет. Это правда?'), { review: RISE, ...THREE },
        W('10% of 400 is 40. 400 + 40 = 440.', '10% no 400 ir 40. 400 + 40 = 440.', '10% от 400 — это 40. 400 + 40 = 440.')),
    ],
  },
};
