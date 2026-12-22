import { lvCount, ruForm } from './count-forms.mjs';
import { T, WHO, bars, money, minutesBetween, finish, start, pour, space, portions, shapes, task, eur, hm, t, near } from './cat-plans-makers.mjs';

/** Ages 7–10: numbers to a few thousand millilitres, euros with cents, five-minute times and simple sharing. */
const picnic = {
  title: T('Prepare a picnic', 'Sagatavo pikniku', 'Подготовь пикник'),
  description: T('Plan a picnic by the pond: cushions, snacks, drinks and the time to set off.', 'Izplāno pikniku pie dīķa: spilventiņi, uzkodas, dzērieni un izešanas laiks.', 'Спланируй пикник у пруда: подушки, закуски, напитки и время выхода.'),
  completion: T('The picnic went to plan: nobody was hungry and Max still has some change.', 'Pikniks noritēja pēc plāna: neviens nepalika izsalcis, un Maksam vēl palika atlikums.', 'Пикник прошёл по плану: никто не остался голодным, а у Макса осталась сдача.'),
  challenge: { title: T('The pond stall', 'Kiosks pie dīķa', 'Лавка у пруда'), description: T('A last purchase, the walk and a few spare apples.', 'Pēdējais pirkums, ceļš un daži liekie āboli.', 'Последняя покупка, дорога и ещё яблоки про запас.') },
  formats: ['', '', 'w', 'j', '', 'w', '', 'j', 'w', ''],
  tasks: [
    task(bars('total', [15, 25, 20], [50, 55], { step: 5 }),
      T('Cats from three gardens are coming to the pond. Each needs a cushion. How many cushions?', 'Pie dīķa nāks kaķi no trim dārziem. Katram vajag spilventiņu. Cik spilventiņu vajag?', 'К пруду придут коты из трёх садов. Каждому нужна подушка. Сколько подушек нужно?'),
      T('Read each bar against the scale, then add the tens first: 35 + 20 is 55.', 'Nolasi katru stabiņu pēc skalas un vispirms saskaiti desmitus: 35 + 20 ir 55.', 'Прочитай каждый столбик по шкале и сначала сложи десятки: 35 + 20 это 55.'),
      T('The bars show 15, 25 and 20: 15 + 25 = 40, and 40 + 20 = 60 cushions.', 'Stabiņi rāda 15, 25 un 20: 15 + 25 = 40 un 40 + 20 = 60 spilventiņi.', 'Столбики показывают 15, 25 и 20: 15 + 25 = 40, а 40 + 20 = 60 подушек.'), 1),
    task(money('total', [['apple', 60, 3], ['cookie', 135]], [1.95, 3.35]),
      T('Anna buys 3 apples and a giant cookie for the basket. How much is that?', 'Anna grozam pērk 3 ābolus un milzu cepumu. Cik tas maksā?', 'Анна кладёт в корзину 3 яблока и огромное печенье. Сколько это стоит?'),
      T(`Work out the repeated item first: 4 pears at ${eur(20).en} are ${eur(80).en}. Then add the other price.`, `Vispirms aprēķini vienādās preces: 4 bumbieri pa ${eur(20).lv} ir ${eur(80).lv}. Tad pieskaiti otru cenu.`, `Сначала посчитай одинаковые товары: 4 груши по ${eur(20).ru} — это ${eur(80).ru}. Потом добавь другую цену.`),
      a => T(`Apples: 3 × ${eur(60).en} = ${eur(180).en}. With the cookie: ${eur(180).en} + ${eur(135).en} = €${a.en}.`, `Āboli: 3 × ${eur(60).lv} = ${eur(180).lv}. Ar cepumu: ${eur(180).lv} + ${eur(135).lv} = ${a.lv} €.`, `Яблоки: 3 × ${eur(60).ru} = ${eur(180).ru}. С печеньем: ${eur(180).ru} + ${eur(135).ru} = ${a.ru} €.`), 1),
    task(money('change', [['apple', 60, 3], ['cookie', 135]], [2.15, 1.95], { paid: 500 }),
      T('Anna pays for 3 apples and the cookie with €5. What change comes back?', 'Anna par 3 āboliem un cepumu iedod 5 €. Cik saņems atpakaļ?', 'Анна платит за 3 яблока и печенье купюрой 5 €. Какая будет сдача?'),
      T(`Count up from the cost to the note. From ${eur(640).en}, add 60 cents to reach €7, then €3 more to reach €10.`, `Skaiti no cenas līdz banknotei. No ${eur(640).lv} pieskaiti 60 centus līdz 7 €, tad vēl 3 € līdz 10 €.`, `Досчитывай от цены до купюры. От ${eur(640).ru} прибавь 60 центов до 7 €, потом ещё 3 € до 10 €.`),
      T(`The food costs ${eur(315).en}. €5 − ${eur(315).en} = ${eur(185).en}.`, `Ēdiens maksā ${eur(315).lv}. 5 € − ${eur(315).lv} = ${eur(185).lv}.`, `Еда стоит ${eur(315).ru}. 5 € − ${eur(315).ru} = ${eur(185).ru}.`), 1),
    task(portions('servings', 'ml', 1500, 250, 'cup', [7, 8]),
      T('Max brings lemonade. Each cup takes 250 ml. How many cups can Max fill?', 'Makss atnes limonādi. Vienā krūzītē ielej 250 ml. Cik krūzīšu var piepildīt?', 'Макс принёс лимонад. В чашку наливают 250 мл. Сколько чашек можно наполнить?'),
      T('Count up in portions until you reach the whole amount: 200, 400, 600 is 3 portions.', 'Skaiti pa porcijām līdz visam daudzumam: 200, 400, 600 ir 3 porcijas.', 'Считай порциями до всего объёма: 200, 400, 600 это 3 порции.'),
      T('6 × 250 ml = 1500 ml, so Max fills 6 cups.', '6 × 250 ml = 1500 ml, tātad Makss piepilda 6 krūzītes.', '6 × 250 мл = 1500 мл, значит, Макс наполнит 6 чашек.'), 1),
    task(shapes('corners', ['sq', 'sq', 'tri', 'hex'], [18, 20]),
      T('The wind is rising! Peg down every corner of the blankets. How many pegs?', 'Paceļas vējš! Piespraud katru segu stūri. Cik mietiņu vajag?', 'Поднимается ветер! Прижми колышком каждый угол пледов. Сколько колышков нужно?'),
      T('Pair up shapes that are easy to add: two pentagons give 10 corners at once.', 'Sagrupē figūras, ko viegli saskaitīt: divi piecstūri uzreiz dod 10 stūrus.', 'Объедини фигуры, которые легко сложить: два пятиугольника сразу дают 10 углов.'),
      T('The two squares give 4 + 4 = 8, the others 3 + 6 = 9, and 8 + 9 = 17 pegs.', 'Divi kvadrāti dod 4 + 4 = 8, pārējās figūras 3 + 6 = 9, un 8 + 9 = 17 mietiņi.', 'Два квадрата дают 4 + 4 = 8, остальные 3 + 6 = 9, а 8 + 9 = 17 колышков.'), 2),
    task(finish(t(10, 35), 45, [t(11, 10), t(12, 20)]),
      T('Max starts packing the basket now and needs 45 minutes. When will it be ready?', 'Makss tagad sāk kravāt grozu, un viņam vajag 45 minūtes. Cikos grozs būs gatavs?', 'Макс начинает собирать корзину, ему нужно 45 минут. Когда корзина будет готова?'),
      T('Jump to the next full hour first. For 8:50 plus 25 minutes: 10 minutes to 9:00, then 15 more.', 'Vispirms aizlec līdz pilnai stundai. 8:50 un 25 minūtes: 10 minūtes līdz 9:00, tad vēl 15.', 'Сначала прыгни до полного часа. 8:50 и ещё 25 минут: 10 минут до 9:00, потом ещё 15.'),
      T('10:35 + 25 minutes = 11:00, then 20 minutes more: 11:20.', '10:35 + 25 minūtes = 11:00, tad vēl 20 minūtes: 11:20.', '10:35 + 25 минут = 11:00, потом ещё 20 минут: 11:20.'), 2),
    task(pour('ml', [450, 350], [600, 500], [700, 750]),
      T('Anna pours two flasks of water into the big jug. How many ml are there?', 'Anna divas ūdens pudeles salej lielajā krūkā. Cik ml tur sanāk?', 'Анна переливает две фляги воды в большой кувшин. Сколько там мл?'),
      T('Add the hundreds, then the tens: 220 + 130 is 300 and 50 more.', 'Saskaiti simtus, tad desmitus: 220 + 130 ir 300 un vēl 50.', 'Сложи сотни, потом десятки: 220 + 130 это 300 и ещё 50.'),
      T('450 ml + 350 ml: the hundreds give 700, the tens give 100, so 800 ml.', '450 ml + 350 ml: simti dod 700, desmiti dod 100, kopā 800 ml.', '450 мл + 350 мл: сотни дают 700, десятки дают 100, всего 800 мл.'), 2),
    task(money('change', [['cookie', 85, 4]], [1.4, 2.4], { paid: 500 }),
      T('At the pond stall Max buys 4 cookies and pays with €5. What change?', 'Kioskā pie dīķa Makss pērk 4 cepumus un iedod 5 €. Cik atlikumā?', 'В лавке у пруда Макс берёт 4 печенья и даёт 5 €. Какая сдача?'),
      T('Multiply the price in cents, then count up to the money: 3 buns at 40 cents are 120 cents.', 'Reizini cenu centos un tad skaiti līdz iedotajai naudai: 3 smalkmaizītes pa 40 centiem ir 120 centi.', 'Умножь цену в центах, потом досчитай до денег: 3 булочки по 40 центов это 120 центов.'),
      T(`4 × ${eur(85).en} = ${eur(340).en}, and €5 − ${eur(340).en} = ${eur(160).en}.`, `4 × ${eur(85).lv} = ${eur(340).lv}, un 5 € − ${eur(340).lv} = ${eur(160).lv}.`, `4 × ${eur(85).ru} = ${eur(340).ru}, а 5 € − ${eur(340).ru} = ${eur(160).ru}.`), 2),
    task(minutesBetween(t(11, 40), t(12, 25), [85, 35]),
      T('How many minutes does the walk home from the pond take?', 'Cik minūšu ilgst ceļš mājup no dīķa?', 'Сколько минут занимает дорога домой от пруда?'),
      T('Split the time at the full hour: 3:50 to 4:15 is 10 minutes and then 15.', 'Sadali laiku pie pilnas stundas: no 3:50 līdz 4:15 ir 10 minūtes un vēl 15.', 'Раздели время по полному часу: от 3:50 до 4:15 это 10 минут и ещё 15.'),
      T('From 11:40 to 12:00 is 20 minutes, then 25 more: 20 + 25 = 45.', 'No 11:40 līdz 12:00 ir 20 minūtes, tad vēl 25: 20 + 25 = 45.', 'От 11:40 до 12:00 прошло 20 минут, потом ещё 25: 20 + 25 = 45.'), 2),
    task(money('afford', [['apple', 70]], [6, 7], { paid: 600 }),
      T('Anna has €6 for more apples. How many whole apples can Anna buy?', 'Annai ir 6 € ābolu pirkšanai. Cik veselu ābolu var nopirkt?', 'У Анны есть 6 € на яблоки. Сколько целых яблок можно купить?'),
      T('Count in cents and stop before you pass your money. 30-cent stickers from 100 cents: 30, 60, 90.', 'Skaiti centos un apstājies, pirms nauda beidzas. Uzlīmes pa 30 centiem, kad ir 100 centi: 30, 60, 90.', 'Считай в центах и остановись, пока хватает денег. Наклейки по 30 центов, когда есть 100 центов: 30, 60, 90.'),
      T(`8 × ${eur(70).en} = ${eur(560).en}. A ninth apple would take it to ${eur(630).en}.`, `8 × ${eur(70).lv} = ${eur(560).lv}. Ar devīto ābolu būtu jau ${eur(630).lv}.`, `8 × ${eur(70).ru} = ${eur(560).ru}. С девятым яблоком вышло бы ${eur(630).ru}.`), 2),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [n, price, other] = [[2, 65, 120], [4, 45, 150], [3, 80, 95], [5, 35, 140]][k], cost = n * price + other;
      return task(money('total', [['apple', price, n], ['cookie', other]], near(cost, 10, i).map(c => c / 100)),
        (k % 2 ? T(`Max buys apples and one big cookie for the walk. How much does he pay?`, `Makss pastaigai pērk ābolus un vienu lielu cepumu. Cik viņš samaksā?`, `Макс покупает к прогулке яблоки и одно большое печенье. Сколько он платит?`) : T('Anna packs apples and a big cookie for the pond. What is the price?', 'Anna uz dīķi ņem ābolus un lielu cepumu. Cik tas maksā?', 'Анна берёт к пруду яблоки и большое печенье. Сколько это стоит?')), null,
        T(`${n} × ${eur(price).en} + ${eur(other).en} = ${eur(cost).en}.`, `${n} × ${eur(price).lv} + ${eur(other).lv} = ${eur(cost).lv}.`, `${n} × ${eur(price).ru} + ${eur(other).ru} = ${eur(cost).ru}.`), 1);
    }
    if (i % 3 === 1) {
      const [amount, portion] = [[1000, 200], [1250, 250], [900, 150], [1200, 300]][k], n = amount / portion;
      return task(portions('servings', 'ml', amount, portion, 'cup', near(n, 1, i)),
        (k % 2 ? T(`Anna fills ${portion} ml cups from the lemonade jug. How many cups can she fill?`, `Anna no limonādes krūkas pilda ${portion} ml krūzītes. Cik krūzīšu viņa piepildīs?`, `Анна наливает лимонад из кувшина в чашки по ${portion} мл. Сколько чашек она наполнит?`) : T(`Picnic lemonade goes into ${portion} ml cups. How many cups are full?`, `Piknika limonādi lej ${portion} ml krūzītēs. Cik krūzīšu būs pilnas?`, `Лимонад для пикника разливают по ${portion} мл. Сколько чашек будет полными?`)), null,
        T(`${n} × ${portion} ml = ${amount} ml.`, `${n} × ${portion} ml = ${amount} ml.`, `${n} × ${portion} мл = ${amount} мл.`), 1);
    }
    const [from, to] = [[t(10, 50), t(11, 15)], [t(9, 35), t(10, 20)], [t(12, 45), t(13, 35)], [t(11, 25), t(12, 0)]][k], n = to - from;
    return task(minutesBetween(from, to, near(n, 10, i)),
      (k % 2 ? T(`Here is when the cats set off and when they reached the pond. How many minutes did they walk?`, `Lūk, kad kaķi izgāja un kad nonāca pie dīķa. Cik minūšu viņi gāja?`, `Вот когда коты вышли и когда пришли к пруду. Сколько минут они шли?`) : T('How many minutes do the cats walk to the picnic?', 'Cik minūšu kaķi iet uz pikniku?', 'Сколько минут коты идут на пикник?')), null,
      T(`${hm(from)} → ${hm(to)} is ${n} minutes.`, `${hm(from)} → ${hm(to)} ir ${n} ${lvCount(n, 'minūte', 'minūtes')}.`, `${hm(from)} → ${hm(to)}: ${n} ${ruForm(n, 'минута', 'минуты', 'минут')}.`), 1);
  },
};

const reading = {
  title: T('Make a reading corner', 'Iekārto lasīšanas stūrīti', 'Устрой уголок для чтения'),
  description: T('Sort books, shop, sew cushion covers and set a time for quiet reading.', 'Sašķiro grāmatas, iepērcies, uzšuj spilvendrānas un nosaki klusās lasīšanas laiku.', 'Разбери книги, сделай покупки, сшей чехлы и назначь время тихого чтения.'),
  completion: T('The corner is open. The shelves are full and the cat has claimed the softest cushion.', 'Stūrītis ir atklāts. Plaukti ir pilni, un kaķis jau aizņēmis mīkstāko spilvenu.', 'Уголок открыт. Полки полны, а кот уже занял самую мягкую подушку.'),
  challenge: { title: T('Opening afternoon', 'Atklāšanas pēcpusdiena', 'День открытия'), description: T('Price a book set, pour the cocoa and time the reading.', 'Aprēķini grāmatas cenu, salej kakao un izmēri lasīšanas laiku.', 'Узнай цену книги, разлей какао и посчитай время чтения.') },
  formats: ['', 'w', '', '', 'j', 'w', '', 'j', 'w', ''],
  review: [0],
  tasks: [
    task(bars('total', [25, 40, 30], [105, 115], { step: 5, title: T('Books for the corner', 'Grāmatas stūrītim', 'Книги для уголка'), labels: [T('Tales', 'Pasakas', 'Сказки'), T('Animals', 'Dzīvnieki', 'Звери'), T('Comics', 'Komiksi', 'Комиксы')] }),
      T('Anna sorts books into three boxes. How many books go to the corner?', 'Anna sašķiro grāmatas trīs kastēs. Cik grāmatu nonāks stūrītī?', 'Анна разложила книги по трём коробкам. Сколько книг попадёт в уголок?'),
      T('Add two bars that end in 5 first: 15 + 45 is 60, then add the last one.', 'Vispirms saskaiti divus stabiņus, kas beidzas ar 5: 15 + 45 ir 60, tad pieskaiti pēdējo.', 'Сначала сложи два столбика, что оканчиваются на 5: 15 + 45 это 60, потом добавь последний.'),
      T('Tales, animals and comics: 25 + 40 + 30 = 95 books.', 'Pasakas, dzīvnieki un komiksi: 25 + 40 + 30 = 95 grāmatas.', 'Сказки, звери и комиксы: 25 + 40 + 30 = 95 книг.'), 1),
    task(money('total', [['book', 475], ['plant', 350]], [8.15, 7.25]),
      T('Max picks a new book and a leafy plant. What do they cost together?', 'Makss izvēlas jaunu grāmatu un kuplu augu. Cik tie maksā kopā?', 'Макс выбрал новую книгу и пышное растение. Сколько они стоят вместе?'),
      T(`Add euros and cents apart: ${eur(260).en} and ${eur(170).en} give €3 and 130 cents.`, `Saskaiti eiro un centus atsevišķi: ${eur(260).lv} un ${eur(170).lv} dod 3 € un 130 centus.`, `Сложи евро и центы отдельно: ${eur(260).ru} и ${eur(170).ru} дают 3 € и 130 центов.`),
      T(`Euros: 4 + 3 = 7. Cents: 75 + 50 = 125. Together ${eur(825).en}.`, `Eiro: 4 + 3 = 7. Centi: 75 + 50 = 125. Kopā ${eur(825).lv}.`, `Евро: 4 + 3 = 7. Центы: 75 + 50 = 125. Всего ${eur(825).ru}.`), 1),
    task(money('change', [['book', 645, 2]], [13.55, 7.9], { paid: 2000 }),
      T('Anna pays €20 for 2 copies of the cat book. What change comes back?', 'Anna par 2 kaķu grāmatām iedod 20 €. Cik saņems atpakaļ?', 'Анна даёт 20 € за 2 книги про котов. Какая будет сдача?'),
      T(`Double the price, then count up to the note: 2 × ${eur(430).en} = ${eur(860).en}, and ${eur(140).en} more makes €10.`, `Dubulto cenu un skaiti līdz banknotei: 2 × ${eur(430).lv} = ${eur(860).lv}, un vēl ${eur(140).lv} ir 10 €.`, `Удвой цену и досчитай до купюры: 2 × ${eur(430).ru} = ${eur(860).ru}, и ещё ${eur(140).ru} будет 10 €.`),
      T(`Two books cost ${eur(1290).en}. €20 − ${eur(1290).en} = ${eur(710).en}.`, `Divas grāmatas maksā ${eur(1290).lv}. 20 € − ${eur(1290).lv} = ${eur(710).lv}.`, `Две книги стоят ${eur(1290).ru}. 20 € − ${eur(1290).ru} = ${eur(710).ru}.`), 2),
    task(shapes('symmetry', ['tri', 'sq', 'hex'], [11, 12]),
      T('Anna stitches every line of symmetry on three regular cushions. How many lines?', 'Anna trim regulāriem spilveniem izšuj visas simetrijas asis. Cik asu ir pavisam?', 'Анна вышивает все оси симметрии на трёх правильных подушках. Сколько всего осей?'),
      T('A regular shape has as many lines of symmetry as sides. A regular pentagon has 5.', 'Regulārai figūrai ir tik simetrijas asu, cik malu. Regulāram piecstūrim to ir 5.', 'У правильной фигуры столько осей симметрии, сколько сторон. У правильного пятиугольника их 5.'),
      T('Triangle 3, square 4, hexagon 6: 3 + 4 + 6 = 13 lines.', 'Trijstūrim 3, kvadrātam 4, sešstūrim 6: 3 + 4 + 6 = 13 asis.', 'У треугольника 3, у квадрата 4, у шестиугольника 6: 3 + 4 + 6 = 13 осей.'), 2),
    task(bars('missing', [15, 25, 20], [20, 35], { step: 5, index: 1, title: T('Minutes of reading', 'Lasīšanas minūtes', 'Минуты чтения'), labels: [WHO.anna, WHO.max, WHO.cat] }),
      T('Anna, Max and the cat read for 60 minutes in turns. How long did Max read?', 'Anna, Makss un kaķis pēc kārtas lasīja 60 minūtes. Cik ilgi lasīja Makss?', 'Анна, Макс и кот по очереди читали 60 минут. Сколько читал Макс?'),
      T('Add the bars you can read and take that from the total: total 50, seen 30, hidden 20.', 'Saskaiti redzamos stabiņus un atņem no kopsummas: kopā 50, redzami 30, paslēpti 20.', 'Сложи видимые столбики и вычти из общего: всего 50, видно 30, скрыто 20.'),
      T('Anna and the cat take 15 + 20 = 35 minutes, so Max has 60 − 35 = 25.', 'Annai un kaķim ir 15 + 20 = 35 minūtes, tātad Maksam 60 − 35 = 25.', 'У Анны и кота 15 + 20 = 35 минут, значит, у Макса 60 − 35 = 25.'), 2),
    task(start(t(16, 10), 35, [t(15, 45), t(16, 45)]),
      T('The clock marks the start of story time. Setting up takes 35 minutes. When should Anna begin?', 'Pulkstenis rāda pasaku stundas sākumu. Sagatavošana ilgst 35 minūtes. Cikos Annai jāsāk?', 'На часах начало часа сказок. Подготовка длится 35 минут. Когда Анне начинать?'),
      T('Go back to the full hour first. 30 minutes before 6:20: 20 back to 6:00, then 10 more.', 'Vispirms ej atpakaļ līdz pilnai stundai. 30 minūtes pirms 6:20: 20 līdz 6:00, tad vēl 10.', 'Сначала вернись к полному часу. За 30 минут до 6:20: 20 назад до 6:00, потом ещё 10.'),
      T('16:10 − 10 minutes = 16:00, then 25 minutes more back: 15:35.', '16:10 − 10 minūtes = 16:00, tad vēl 25 minūtes atpakaļ: 15:35.', '16:10 − 10 минут = 16:00, потом ещё 25 минут назад: 15:35.'), 2),
    task(space('ml', 350, 1000, [450, 550]),
      T('Max waters the corner plants. How many more ml fit in the watering can?', 'Makss laista stūrīša augus. Cik ml vēl ietilpst lejkannā?', 'Макс поливает растения в уголке. Сколько ещё мл войдёт в лейку?'),
      T('Count up from the water to the top: from 720 ml, 80 reach 800 and 200 more reach 1000.', 'Skaiti no ūdens līdz augšai: no 720 ml ar 80 tiek līdz 800, un vēl 200 līdz 1000.', 'Считай от воды до верха: от 720 мл ещё 80 до 800 и ещё 200 до 1000.'),
      T('The can holds 1000 ml and has 350 ml: 1000 − 350 = 650 ml.', 'Lejkannā ietilpst 1000 ml, tajā ir 350 ml: 1000 − 350 = 650 ml.', 'В лейку входит 1000 мл, в ней 350 мл: 1000 − 350 = 650 мл.'), 2),
    task(money('unit', [['book', 1420, 4]], [3.45, 3.65]),
      T('A set of 4 reading books costs €14.20. What is the price of one book?', '4 grāmatu komplekts maksā 14,20 €. Cik maksā viena grāmata?', 'Набор из 4 книг стоит 14,20 €. Сколько стоит одна книга?'),
      T(`For a set of four, halve twice. A set at ${eur(840).en}: half is ${eur(420).en}, half again ${eur(210).en}.`, `Četru komplektam dali uz pusēm divreiz. Komplekts par ${eur(840).lv}: puse ir ${eur(420).lv}, vēlreiz puse ${eur(210).lv}.`, `Для набора из четырёх дели пополам дважды. Набор за ${eur(840).ru}: половина ${eur(420).ru}, ещё половина ${eur(210).ru}.`),
      T(`Half of ${eur(1420).en} is ${eur(710).en}, and half of that is ${eur(355).en}.`, `Puse no ${eur(1420).lv} ir ${eur(710).lv}, un puse no tā ir ${eur(355).lv}.`, `Половина от ${eur(1420).ru} — это ${eur(710).ru}, а половина от этого ${eur(355).ru}.`), 2),
    task(portions('containers', 'ml', 1350, 200, 'cup', [5, 6]),
      T('Max makes 1350 ml of cocoa. Each cup holds 200 ml. How many cups does he need?', 'Makss uzvāra 1350 ml kakao. Krūzē ietilpst 200 ml. Cik krūžu vajag visam?', 'Макс сварил 1350 мл какао. Сколько чашек по 200 мл ему понадобится?'),
      T('Fill whole containers, then look at what is left. 500 ml in 150 ml pots: 3 full and 1 more.', 'Piepildi pilnus traukus un paskaties, kas palicis. 500 ml pa 150 ml: 3 pilni un vēl 1.', 'Наполни целые ёмкости и посмотри на остаток. 500 мл по 150 мл: 3 полных и ещё 1.'),
      T('6 cups hold 1200 ml. The remaining 150 ml needs one more cup, making 7 in all.', '6 krūzēs ir 1200 ml. Atlikušajiem 150 ml vajag vēl vienu krūzi: 7.', 'В 6 чашках 1200 мл. Для оставшихся 150 мл нужна ещё одна чашка. Всего 7 чашек.'), 2),
    task(minutesBetween(t(16, 25), t(17, 15), [90, 110]),
      T('How many minutes does the first quiet reading last?', 'Cik minūšu ilgst pirmā klusā lasīšana?', 'Сколько минут длится первое тихое чтение?'),
      T('Count to the next full hour, then carry on: 2:45 to 3:30 is 15 and 30.', 'Skaiti līdz nākamajai pilnajai stundai un turpini: no 2:45 līdz 3:30 ir 15 un 30.', 'Досчитай до следующего полного часа и продолжай: от 2:45 до 3:30 это 15 и 30.'),
      T('From 16:25 to 17:00 is 35 minutes, then 15 more: 35 + 15 = 50.', 'No 16:25 līdz 17:00 ir 35 minūtes, tad vēl 15: 35 + 15 = 50.', 'От 16:25 до 17:00 прошло 35 минут, потом ещё 15: 35 + 15 = 50.'), 2),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [price, note] = [[425, 1000], [560, 1000], [875, 2000], [1235, 2000]][k], back = note - price;
      return task(money('change', [['book', price]], near(back, 10, i).map(c => c / 100), { paid: note }),
        (k % 2 ? T(`Max pays for a story book with a €${note / 100} note. How much change does he get?`, `Makss par pasaku grāmatu maksā ar ${note / 100} € banknoti. Cik viņam iedos atpakaļ?`, `Макс платит за книгу сказок купюрой ${note / 100} €. Сколько сдачи он получит?`) : T(`Anna buys a book for the corner with €${note / 100}. What change comes back?`, `Anna pērk grāmatu stūrītim un iedod ${note / 100} €. Cik saņems atpakaļ?`, `Анна покупает книгу для уголка и даёт ${note / 100} €. Какая будет сдача?`)), null,
        T(`${eur(note).en} − ${eur(price).en} = ${eur(back).en}.`, `${eur(note).lv} − ${eur(price).lv} = ${eur(back).lv}.`, `${eur(note).ru} − ${eur(price).ru} = ${eur(back).ru}.`), 1);
    }
    if (i % 3 === 1) {
      const [values, index] = [[[20, 10, 15], 0], [[30, 25, 15], 1], [[15, 35, 20], 2], [[25, 20, 30], 0]][k];
      const total = values.reduce((a, b) => a + b), hidden = values[index], seen = values.filter((_, n) => n !== index);
      return task(bars('missing', values, near(hidden, 5, i), { step: 5, index, title: T('Minutes of reading', 'Lasīšanas minūtes', 'Минуты чтения'), labels: [WHO.anna, WHO.max, WHO.cat] }),
        (k % 2 ? T(`Anna, Max and the cat read for ${total} minutes in all. How many minutes does the hidden bar show?`, `Anna, Makss un kaķis kopā lasīja ${total} minūtes. Cik minūšu ir paslēptajā stabiņā?`, `Анна, Макс и кот читали всего ${total} минут. Сколько минут в скрытом столбике?`) : T(`The friends read aloud in turns for ${total} minutes. One turn is hidden on the chart. How long was it?`, `Draugi pēc kārtas lasīja priekšā ${total} minūtes. Viena kārta diagrammā ir paslēpta. Cik ilga tā bija?`, `Друзья по очереди читали вслух ${total} минут. Одна очередь на диаграмме скрыта. Сколько она длилась?`)), null,
        T(`${total} − ${seen.join(' − ')} = ${hidden} minutes.`, `${total} − ${seen.join(' − ')} = ${hidden} ${lvCount(hidden, 'minūte', 'minūtes')}.`, `${total} − ${seen.join(' − ')} = ${hidden} ${ruForm(hidden, 'минута', 'минуты', 'минут')}.`), 2);
    }
    const [full, have] = [[1000, 550], [1000, 150], [800, 350], [1200, 450]][k], room = full - have;
    return task(space('ml', have, full, near(room, 100, i)),
      (k % 2 ? T(`Max tops up the watering can for the plants. How many more ml fit?`, `Makss papildina lejkannu augiem. Cik ml vēl var ieliet?`, `Макс доливает лейку для растений. Сколько мл ещё поместится?`) : T('The plants need water. How many ml still fit in the can?', 'Augiem vajag ūdeni. Cik ml vēl ietilpst lejkannā?', 'Растениям нужна вода. Сколько мл ещё войдёт в лейку?')), null,
      T(`${full} − ${have} = ${room} ml.`, `${full} − ${have} = ${room} ml.`, `${full} − ${have} = ${room} мл.`), 1);
  },
};

const party = {
  title: T('Plan a cat party', 'Izplāno kaķu ballīti', 'Спланируй кошачью вечеринку'),
  description: T('Send invitations, order treats, bake a cake and keep the party on time.', 'Izsūti ielūgumus, pasūti našķus, izcep kūku un seko, lai viss notiek laikā.', 'Разошли приглашения, закажи угощение, испеки торт и следи за временем.'),
  completion: T('The party was a hit. Minka only counted the cupcakes twice!', 'Ballīte bija lieliska. Minka kēksiņus pārskaitīja tikai divas reizes!', 'Вечеринка удалась. Минка пересчитала кексы всего дважды!'),
  challenge: { title: T('The big order', 'Lielais pasūtījums', 'Большой заказ'), description: T('Pay a large bill, time the party and buy spare balloons.', 'Samaksā lielu rēķinu, izmēri ballītes ilgumu un nopērc rezerves balonus.', 'Оплати большой счёт, посчитай время и купи запасные шарики.') },
  formats: ['', 'w', '', 'j', '', 'w', 'j', '', 'w', ''],
  review: [5],
  tasks: [
    task(bars('total', [30, 45, 25], [110, 120], { step: 5 }),
      T('Anna writes one invitation for each cat in three clubs. How many invitations?', 'Anna raksta ielūgumu katram kaķim no trim klubiņiem. Cik ielūgumu?', 'Анна пишет по приглашению каждому коту из трёх клубов. Сколько приглашений?'),
      T('Add two bars, write that down in your head, then add the third: 15 + 55 = 70.', 'Saskaiti divus stabiņus, paturi prātā un tad pieskaiti trešo: 15 + 55 = 70.', 'Сложи два столбика, запомни и потом прибавь третий: 15 + 55 = 70.'),
      T('45 + 25 = 70, and 70 + 30 = 100 invitations.', '45 + 25 = 70, un 70 + 30 = 100 ielūgumu.', '45 + 25 = 70, а 70 + 30 = 100 приглашений.'), 1),
    task(money('total', [['balloon', 45, 6], ['cupcake', 130, 4]], [7.8, 8.9]),
      T('Anna orders 6 balloons and 4 cupcakes. How much is the bill?', 'Anna pasūta 6 balonus un 4 kēksiņus. Cik liels ir rēķins?', 'Анна заказывает 6 шариков и 4 кекса. Какой получится счёт?'),
      T(`Make a subtotal for each kind: 3 hats at ${eur(50).en} give ${eur(150).en}, 2 horns at ${eur(110).en} give ${eur(220).en}.`, `Aprēķini katru veidu atsevišķi: 3 cepures pa ${eur(50).lv} ir ${eur(150).lv}, 2 taures pa ${eur(110).lv} ir ${eur(220).lv}.`, `Посчитай каждый вид отдельно: 3 колпака по ${eur(50).ru} — это ${eur(150).ru}, 2 дудочки по ${eur(110).ru} — это ${eur(220).ru}.`),
      T(`6 × ${eur(45).en} = ${eur(270).en} and 4 × ${eur(130).en} = ${eur(520).en}. Together ${eur(790).en}.`, `6 × ${eur(45).lv} = ${eur(270).lv} un 4 × ${eur(130).lv} = ${eur(520).lv}. Kopā ${eur(790).lv}.`, `6 × ${eur(45).ru} = ${eur(270).ru} и 4 × ${eur(130).ru} = ${eur(520).ru}. Вместе ${eur(790).ru}.`), 2),
    task(money('change', [['balloon', 45, 6], ['cupcake', 130, 4]], [3.1, 2.9], { paid: 1000 }),
      T('Anna pays €10 for 6 balloons and 4 cupcakes. What change comes back?', 'Anna par 6 baloniem un 4 kēksiņiem iedod 10 €. Cik saņems atpakaļ?', 'Анна даёт 10 € за 6 шариков и 4 кекса. Какая будет сдача?'),
      T(`Check change by adding it back to the cost: ${eur(630).en} + ${eur(370).en} = €10.`, `Pārbaudi atlikumu, pieskaitot to cenai: ${eur(630).lv} + ${eur(370).lv} = 10 €.`, `Проверь сдачу, прибавив её к цене: ${eur(630).ru} + ${eur(370).ru} = 10 €.`),
      T(`The treats cost ${eur(790).en}, and €10 − ${eur(790).en} = ${eur(210).en}.`, `Našķi maksā ${eur(790).lv}, un 10 € − ${eur(790).lv} = ${eur(210).lv}.`, `Угощение стоит ${eur(790).ru}, а 10 € − ${eur(790).ru} = ${eur(210).ru}.`), 2),
    task(portions('servings', 'ml', 2000, 300, 'cup', [7, 8]),
      T('There are 2000 ml of berry punch. A party cup takes 300 ml. How many full cups?', 'Ir 2000 ml ogu punša. Ballītes krūzītē ielej 300 ml. Cik pilnu krūzīšu sanāks?', 'Есть 2000 мл ягодного пунша. В праздничную чашку входит 300 мл. Сколько полных чашек выйдет?'),
      T('Multiply the portion until the next one would not fit: 900 ml in 400 ml jars fills 2.', 'Reizini porciju, līdz nākamā vairs neietilpst: 900 ml pa 400 ml piepilda 2 burkas.', 'Умножай порцию, пока следующая помещается: 900 мл по 400 мл наполнят 2 банки.'),
      T('6 × 300 ml = 1800 ml. The 200 ml left cannot fill another glass: 6.', '6 × 300 ml = 1800 ml. Atlikušie 200 ml vēl vienai krūzītei nepietiek: 6.', '6 × 300 мл = 1800 мл. Оставшихся 200 мл на ещё одну чашку не хватит: 6.'), 2),
    task(shapes('corners', ['hex', 'sq', 'sq', 'pent'], [17, 18]),
      T('Max ties a ribbon to every corner of the party tables. How many ribbons?', 'Makss pie katra svētku galdu stūra piesien lenti. Cik lenšu vajag?', 'Макс привязывает ленту к каждому углу праздничных столов. Сколько лент нужно?'),
      T('Start with the shape that has the most corners: 8 + 3 + 3 is 11 and 3 more.', 'Sāc ar figūru, kurai ir visvairāk stūru: 8 + 3 + 3 ir 11 un vēl 3.', 'Начни с фигуры, где больше всего углов: 8 + 3 + 3 это 11 и ещё 3.'),
      T('6 + 5 = 11 and 4 + 4 = 8, so 11 + 8 = 19 ribbons.', '6 + 5 = 11 un 4 + 4 = 8, tātad 11 + 8 = 19 lentes.', '6 + 5 = 11 и 4 + 4 = 8, значит, 11 + 8 = 19 лент.'), 2),
    task(money('unit', [['cupcake', 960, 8]], [1.1, 1.6]),
      T('A party tray of 8 cupcakes costs €9.60. What does one cupcake cost?', '8 kēksiņu paplāte maksā 9,60 €. Cik maksā viens kēksiņš?', 'Поднос с 8 кексами стоит 9,60 €. Сколько стоит один кекс?'),
      T('Change euros into cents and divide: a tray of five at 450 cents means 90 cents each.', 'Pārvērt eiro centos un dali: piecu paplāte par 450 centiem nozīmē 90 centus par vienu.', 'Переведи евро в центы и раздели: поднос из пяти за 450 центов — это по 90 центов.'),
      T(`960 cents ÷ 8 = 120 cents, so one cupcake costs ${eur(120).en}.`, `960 centi ÷ 8 = 120 centi, tātad viens kēksiņš maksā ${eur(120).lv}.`, `960 центов ÷ 8 = 120 центов, значит, один кекс стоит ${eur(120).ru}.`), 2),
    task(finish(t(13, 25), 55, [t(14, 10), t(14, 30)]),
      T('The cake goes into the oven now and needs 55 minutes. When is it ready?', 'Kūka tagad tiek likta krāsnī, un tai vajag 55 minūtes. Cikos tā būs gatava?', 'Торт ставят в печь сейчас, ему нужно 55 минут. Когда он будет готов?'),
      T('Add a whole hour and step back: 50 minutes after 7:15 is 8:15 minus 10 minutes.', 'Pieskaiti veselu stundu un pakāpies atpakaļ: 50 minūtes pēc 7:15 ir 8:15 mīnus 10 minūtes.', 'Прибавь целый час и шагни назад: через 50 минут после 7:15 это 8:15 минус 10 минут.'),
      T('13:25 + 35 minutes = 14:00, then 20 minutes more: 14:20.', '13:25 + 35 minūtes = 14:00, tad vēl 20 minūtes: 14:20.', '13:25 + 35 минут = 14:00, потом ещё 20 минут: 14:20.'), 2),
    task(money('change', [['cupcake', 125, 12], ['balloon', 80, 8]], [9.6, 8.4], { paid: 3000 }),
      T('Anna pays €30 for 12 cupcakes and 8 balloons. What change comes back?', 'Anna par 12 kēksiņiem un 8 baloniem iedod 30 €. Cik saņems atpakaļ?', 'Анна даёт 30 € за 12 кексов и 8 шариков. Какая будет сдача?'),
      T(`Cost each kind, add, then subtract from the money. Ten whistles at ${eur(30).en} cost €3.`, `Aprēķini katru veidu, saskaiti un atņem no iedotās naudas. Desmit svilpes pa ${eur(30).lv} maksā 3 €.`, `Посчитай каждый вид, сложи и вычти из денег. Десять свистков по ${eur(30).ru} стоят 3 €.`),
      T(`Cupcakes €15, balloons ${eur(640).en}. €30 − ${eur(2140).en} = ${eur(860).en}.`, `Kēksiņi 15 €, baloni ${eur(640).lv}. 30 € − ${eur(2140).lv} = ${eur(860).lv}.`, `Кексы 15 €, шарики ${eur(640).ru}. 30 € − ${eur(2140).ru} = ${eur(860).ru}.`), 3),
    task(minutesBetween(t(16, 45), t(18, 20), [75, 135]),
      T('How many minutes does the cat party last?', 'Cik minūšu ilgst kaķu ballīte?', 'Сколько минут длится кошачья вечеринка?'),
      T('Count the whole hour first, then the spare minutes: 1:30 to 2:50 is 60 + 20.', 'Vispirms saskaiti pilno stundu, tad liekās minūtes: no 1:30 līdz 2:50 ir 60 + 20.', 'Сначала посчитай целый час, потом лишние минуты: от 1:30 до 2:50 это 60 + 20.'),
      T('From 16:45 to 17:45 is 60 minutes, then 35 more: 60 + 35 = 95.', 'No 16:45 līdz 17:45 ir 60 minūtes, tad vēl 35: 60 + 35 = 95.', 'От 16:45 до 17:45 прошло 60 минут, потом ещё 35: 60 + 35 = 95.'), 3),
    task(money('afford', [['balloon', 130]], [9, 10], { paid: 1500 }),
      T('Max has €15 for spare balloons. How many can Max buy?', 'Maksam ir 15 € rezerves baloniem. Cik balonu var nopirkt?', 'У Макса 15 € на запасные шарики. Сколько шариков можно купить?'),
      T(`Try ten first: ten stickers at ${eur(60).en} cost €6, then see how many more fit.`, `Vispirms pamēģini ar desmit: desmit uzlīmes pa ${eur(60).lv} maksā 6 €, tad skaties, cik vēl sanāk.`, `Сначала проверь десяток: десять наклеек по ${eur(60).ru} стоят 6 €, потом смотри, сколько ещё влезет.`),
      T(`11 × ${eur(130).en} = ${eur(1430).en}. A twelfth balloon would take it to ${eur(1560).en}.`, `11 × ${eur(130).lv} = ${eur(1430).lv}. Ar divpadsmito balonu būtu jau ${eur(1560).lv}.`, `11 × ${eur(130).ru} = ${eur(1430).ru}. С двенадцатым шариком вышло бы ${eur(1560).ru}.`), 3),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [a, x, b, y] = [[3, 45, 2, 130], [5, 40, 3, 115], [4, 55, 2, 145], [8, 35, 4, 125]][k], cost = a * x + b * y;
      return task(money('total', [['balloon', x, a], ['cupcake', y, b]], near(cost, 10, i).map(c => c / 100)),
        (k % 2 ? T(`Anna buys balloons and cupcakes for the party. How much does it all cost?`, `Anna pērk ballītei balonus un kēksiņus. Cik tas viss maksā?`, `Анна покупает к празднику шарики и кексы. Сколько стоит всё вместе?`) : T('Minka orders balloons and cupcakes for the party. What is the bill?', 'Minka pasūta ballītei balonus un kēksiņus. Cik liels ir rēķins?', 'Минка заказывает шарики и кексы на праздник. Какой выйдет счёт?')), null,
        T(`${a} × ${eur(x).en} + ${b} × ${eur(y).en} = ${eur(cost).en}.`, `${a} × ${eur(x).lv} + ${b} × ${eur(y).lv} = ${eur(cost).lv}.`, `${a} × ${eur(x).ru} + ${b} × ${eur(y).ru} = ${eur(cost).ru}.`), 2);
    }
    if (i % 3 === 1) {
      const [amount, portion] = [[1700, 300], [1100, 250], [1450, 200], [2100, 400]][k], n = Math.ceil(amount / portion), full = n - 1;
      return task(portions('containers', 'ml', amount, portion, 'bottle', near(n, 1, i)),
        (k % 2 ? T(`Max pours the party punch into ${portion} ml bottles. How many bottles does he need for all of it?`, `Makss lej ballītes punšu ${portion} ml pudelēs. Cik pudeļu vajag, lai pietiktu visam?`, `Макс разливает пунш в бутылки по ${portion} мл. Сколько бутылок нужно на весь пунш?`) : T(`The party punch goes into ${portion} ml bottles. How many bottles hold it all?`, `Ballītes punšu lej ${portion} ml pudelēs. Cik pudeļu vajag visam?`, `Праздничный пунш разливают в бутылки по ${portion} мл. Сколько бутылок нужно для всего?`)), null,
        T(`${full} × ${portion} = ${full * portion} ml, and ${amount - full * portion} ml needs one more: ${n}.`, `${full} × ${portion} = ${full * portion} ml, un vēl ${amount - full * portion} ml vajag vienu pudeli: ${n}.`, `${full} × ${portion} = ${full * portion} мл, и для ${amount - full * portion} мл нужна ещё одна: ${n}.`), 2);
    }
    const [from, d] = [[t(13, 40), 35], [t(14, 55), 25], [t(15, 15), 50], [t(12, 35), 45]][k];
    return task(finish(from, d, [from + d + 10, from + d - 10]),
      (k % 2 ? T(`Minka starts blowing up balloons now. It takes ${d} minutes. When will she finish?`, `Minka tagad sāk pūst balonus. Tas aizņem ${d} minūtes. Cikos viņa beigs?`, `Минка начинает надувать шарики. Это займёт ${d} минут. Когда она закончит?`) : T(`Max starts hanging paper chains now. It takes ${d} minutes. When will he be done?`, `Makss tagad sāk karināt papīra virtenes. Tas aizņem ${d} minūtes. Cikos viņš būs gatavs?`, `Макс начинает развешивать гирлянды. Это займёт ${d} минут. Когда он закончит?`)), null,
      T(`${hm(from)} + ${d} minutes = ${hm(from + d)}.`, `${hm(from)} + ${d} ${lvCount(d, 'minūte', 'minūtes')} = ${hm(from + d)}.`, `${hm(from)} + ${d} ${ruForm(d, 'минута', 'минуты', 'минут')} = ${hm(from + d)}.`), 1);
  },
};

export const MEDIUM_PLANS = { picnic, 'reading-corner': reading, 'cat-party': party };
