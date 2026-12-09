import { lvCount, ruForm } from './count-forms.mjs';
import { T, bars, money, pictures, read, hours, pour, space, portions, shapes, task, eur, cups, hm, t, near } from './cat-plans-makers.mjs';

/** Ages 5–7: numbers to 20, whole euros, whole and half hours, no division sign. Easy questions stay short. */
const e = n => eur(n * 100);
const picnic = {
  title: T('Prepare a picnic', 'Sagatavo pikniku', 'Подготовь пикник'),
  description: T('Anna, Max and your cat are off to the pond. Pack a picnic!', 'Anna, Makss un tavs kaķis dodas uz dīķi. Sagatavo pikniku!', 'Анна, Макс и твой кот идут к пруду. Собери пикник!'),
  completion: T('What a picnic! Every cat had a seat, a snack and a drink.', 'Tas nu bija pikniks! Katram kaķim bija vieta, našķis un dzēriens.', 'Вот это пикник! У каждого кота было место, угощение и питьё.'),
  challenge: { title: T('Picnic time', 'Piknika laiks', 'Время пикника'), description: T('Start the picnic, pay the baker and pack up.', 'Sāc pikniku, samaksā maizniekam un sakrāmē mantas.', 'Начни пикник, расплатись и собери вещи.') },
  formats: ['', '', 'w', '', 'j', 'w', '', 'j', 'w', ''],
  tasks: [
    task(pictures('cat', [['anna', 3], ['max', 2]], [3, 4]),
      T('Anna and Max invite cats. How many cats come?', 'Anna un Makss aicina kaķus. Cik kaķu nāks?', 'Анна и Макс зовут котов. Сколько котов придёт?'),
      T('Count one row, then keep going on the next. Two stars and two stars: one, two, three, four.', 'Saskaiti vienu rindu un turpini nākamajā. Divas zvaigznes un vēl divas: viena, divas, trīs, četras.', 'Посчитай один ряд и продолжай по следующему. Две звезды и ещё две: одна, две, три, четыре.'),
      T('Anna has 3 cats in her row and Max has 2. 3 + 2 = 5.', 'Annas rindā ir 3 kaķi, Maksa rindā 2. 3 + 2 = 5.', 'В ряду Анны 3 кота, в ряду Макса 2. 3 + 2 = 5.'), 1),
    task(money('total', [['apple', 200], ['cookie', 300]], [6, 7]),
      T('Anna buys an apple and a cookie. What do they cost?', 'Anna pērk ābolu un cepumu. Cik tas maksā kopā?', 'Анна покупает яблоко и печенье. Сколько стоит всё вместе?'),
      T(`Put the two prices together. For ${e(1).en} and ${e(6).en}, start at 6 and count 1 more.`, `Saliec abas cenas kopā. Ja ir ${e(1).lv} un ${e(6).lv}, sāc ar 6 un pieskaiti 1.`, `Сложи две цены. Для ${e(1).ru} и ${e(6).ru} начни с 6 и добавь 1.`),
      T('The apple is €2 and the cookie is €3. 2 + 3 = 5 euros.', 'Ābols maksā 2 €, cepums 3 €. 2 + 3 = 5 eiro.', 'Яблоко стоит 2 €, печенье 3 €. 2 + 3 = 5 евро.'), 1),
    task(money('change', [['balloon', 400]], [4, 5], { paid: 1000 }),
      T('Max pays €10 for a balloon. How much change does he get?', 'Makss par balonu iedod 10 €. Cik naudas viņam atdos?', 'Макс даёт за шарик 10 €. Сколько сдачи он получит?'),
      T('Start at the price and count up to the money you gave. From 7 to 9 is 2 steps.', 'Sāc ar cenu un skaiti līdz iedotajai naudai. No 7 līdz 9 ir 2 soļi.', 'Начни с цены и считай до отданных денег. От 7 до 9 два шага: 2.'),
      T('The balloon costs €4. 10 − 4 = 6, so €6 comes back.', 'Balons maksā 4 €. 10 − 4 = 6, tātad atpakaļ ir 6 €.', 'Шарик стоит 4 €. 10 − 4 = 6, значит, вернут 6 €.'), 1),
    task(shapes('corners', ['sq', 'sq'], [6, 4]),
      T('Max puts a stone on every blanket corner. How many stones?', 'Makss uz katra segas stūra liek akmentiņu. Cik akmentiņu vajag?', 'Макс кладёт камешек на каждый угол пледов. Сколько камешков нужно?'),
      T('A corner is where two sides meet. Touch each one once: a triangle has 3.', 'Stūris ir tur, kur satiekas divas malas. Pieskaries katram vienreiz: trijstūrim to ir 3.', 'Угол там, где встречаются две стороны. Коснись каждого один раз: у треугольника их 3.'),
      T('Each square blanket has 4 corners. 4 + 4 = 8 stones.', 'Katrai kvadrātveida segai ir 4 stūri. 4 + 4 = 8 akmentiņi.', 'У каждого квадратного пледа 4 угла. 4 + 4 = 8 камешков.'), 1),
    task(pour('cups', [4, 3], [5, 5], [8, 9]),
      T('Anna pours two juices into one jug. How many cups?', 'Anna salej divas sulas vienā krūkā. Cik krūzīšu?', 'Анна сливает два сока в кувшин. Сколько чашек?'),
      T('Start with one amount and count on. 2 cups and 3 cups: 2, then 3, 4, 5.', 'Sāc ar vienu daudzumu un skaiti tālāk. 2 un 3 krūzītes: 2, tad 3, 4, 5.', 'Начни с одного количества и считай дальше. 2 и 3 чашки: 2, потом 3, 4, 5.'),
      T('4 cups and 3 cups make 7 cups: 4 + 3 = 7.', '4 krūzītes un 3 krūzītes kopā ir 7 krūzītes: 4 + 3 = 7.', '4 чашки и 3 чашки вместе дают 7 чашек: 4 + 3 = 7.'), 1),
    task(portions('servings', 'cups', 8, 2, 'bowl', [5, 6]),
      T('Anna fills each bowl with 2 cups. How many bowls fill up?', 'Anna katrā bļodiņā ielej 2 krūzītes. Cik bļodiņu piepildīsies?', 'Анна наливает в каждую миску 2 чашки. Сколько мисок наполнится?'),
      T('Fill one bowl at a time and count the bowls. 6 cups, 3 in each, make 2 bowls.', 'Pildi bļodiņas pa vienai un skaiti tās. No 6 krūzītēm pa 3 sanāk 2 bļodiņas.', 'Наполняй миски по одной и считай их. Из 6 чашек по 3 выйдет 2 миски.'),
      T('2 + 2 + 2 + 2 = 8, so 4 bowls fill.', '2 + 2 + 2 + 2 = 8, tātad piepildās 4 bļodiņas.', '2 + 2 + 2 + 2 = 8, значит, наполнятся 4 миски.'), 1),
    task(read(t(11), [t(12), t(10)]),
      T('Anna and Max reach the pond. What time is it?', 'Anna un Makss nonāk pie dīķa. Cik ir pulkstenis?', 'Анна и Макс приходят к пруду. Который час?'),
      T('A long hand on 12 means a whole hour. Then a short hand on 4 shows 4:00.', 'Ja garais rādītājs ir pie 12, stunda ir apaļa. Tad īsais pie 4 rāda 4:00.', 'Длинная стрелка на 12 означает ровный час. Тогда короткая на 4 показывает 4:00.'),
      T('The short hand is on 11 and the long hand is on 12: 11:00.', 'Īsais rādītājs ir pie 11, garais pie 12: 11:00.', 'Короткая стрелка на 11, длинная на 12: 11:00.'), 1),
    task(read(t(11, 30), [t(12, 30), t(11)]),
      T('Anna starts the picnic. What time is it?', 'Anna sāk pikniku. Cik ir pulkstenis?', 'Анна начинает пикник. Который час?'),
      T('A long hand pointing down means half past. A short hand just after 2 gives 2:30.', 'Garais rādītājs lejup nozīmē pusstundu. Ja īsais tikko pagājis garām 2, ir 2:30.', 'Длинная стрелка вниз означает половину. Если короткая чуть дальше 2, это 2:30.'),
      T('The long hand is on 6 and the short hand has passed 11: 11:30.', 'Garais rādītājs ir pie 6, īsais pagājis garām 11: 11:30.', 'Длинная стрелка на 6, короткая прошла 11: 11:30.'), 2),
    task(money('change', [['cookie', 300, 2]], [7, 6], { paid: 1000 }),
      T('Max buys 2 cookies and pays €10. What change?', 'Makss pērk 2 cepumus un iedod 10 €. Atlikums?', 'Макс берёт 2 печенья и даёт 10 €. Сдача?'),
      T('Find what both things cost, then count up. Two at €1 cost €2, and €5 leaves €3.', 'Atrodi, cik maksā abas lietas, tad skaiti tālāk. Divas pa 1 € maksā 2 €, un no 5 € paliek 3 €.', 'Узнай цену обеих вещей, потом досчитай. Две по 1 € стоят 2 €, и от 5 € остаётся 3 €.'),
      T('The cookies cost 3 + 3 = 6 euros. 10 − 6 = 4 euros.', 'Cepumi maksā 3 + 3 = 6 eiro. 10 − 6 = 4 eiro.', 'Печенье стоит 3 + 3 = 6 евро. 10 − 6 = 4 евро.'), 2),
    task(money('afford', [['cupcake', 300]], [2, 3], { paid: 1400 }),
      T('Max has €14. How many cupcakes can Max buy?', 'Maksam ir 14 €. Cik kēksiņu var nopirkt?', 'У Макса 14 €. Сколько кексов можно купить?'),
      T('Add one price again and again while the money lasts. With €11, things for €5 go 5, 10.', 'Pieskaiti cenu atkal un atkal, kamēr naudas pietiek. Ar 11 € lietas pa 5 € iet tā: 5, 10.', 'Прибавляй цену снова и снова, пока хватает денег. С 11 € вещи по 5 € идут так: 5, 10.'),
      T('3 + 3 + 3 + 3 = 12 fits into €14. A fifth would need €15, so the answer is 4.', '3 + 3 + 3 + 3 = 12 ir ne vairāk par 14 €. Piektajam vajadzētu 15 €, tāpēc atbilde ir 4.', '3 + 3 + 3 + 3 = 12 укладывается в 14 €. Для пятого нужно 15 €, значит, ответ 4.'), 2),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [a, b] = [[2, 4], [5, 3], [4, 6], [7, 2]][k], n = a + b;
      return task(pictures('cat', [['anna', a], ['max', b]], near(n, 1, i)),
        (k % 2 ? T(`Anna and Max bring cats to the picnic. How many cats?`, `Anna un Makss atved kaķus uz pikniku. Cik kaķu kopā?`, `Анна и Макс привели котов на пикник. Сколько всего котов?`) : T('Cats join the picnic. How many are there?', 'Kaķi nāk uz pikniku. Cik to ir?', 'Коты идут на пикник. Сколько их?')), null,
        T(`${a} + ${b} = ${n} cats at the picnic.`, `${a} + ${b} = ${n} ${lvCount(n, 'kaķis', 'kaķi')} piknikā.`, `${a} + ${b} = ${n} ${ruForm(n, 'кот', 'кота', 'котов')} на пикнике.`), 1);
    }
    if (i % 3 === 1) {
      const [[x, a], [y, b]] = [[['apple', 1], ['cookie', 4]], [['cupcake', 3], ['apple', 2]], [['balloon', 5], ['cookie', 1]], [['apple', 4], ['cupcake', 6]]][k];
      return task(money('total', [[x, a * 100], [y, b * 100]], near(a + b, 1, i)),
        (k % 2 ? T(`The cat picks two treats for the basket. How much together?`, `Kaķis izvēlas grozam divus našķus. Cik tie maksā kopā?`, `Кот выбирает два угощения для корзины. Сколько они стоят вместе?`) : T('Max fills the picnic basket. What is the price?', 'Makss pilda piknika grozu. Cik tas maksā?', 'Макс собирает корзину. Сколько это стоит?')), null,
        T(`${a} + ${b} = ${a + b} euros.`, `${a} + ${b} = ${a + b} eiro.`, `${a} + ${b} = ${a + b} евро.`), 1);
    }
    const [a, b] = [[2, 3], [5, 2], [3, 3], [4, 5]][k], n = a + b;
    return task(pour('cups', [a, b], [a + 2, b + 2], near(n, 1, i)),
      (k % 2 ? T(`Max pours both jugs into one. How many cups now?`, `Makss salej abas krūkas vienā. Cik krūzīšu tagad?`, `Макс сливает оба кувшина в один. Сколько теперь чашек?`) : T('Anna mixes picnic juice. How many cups?', 'Anna jauc piknika sulu. Cik krūzīšu?', 'Анна смешивает сок. Сколько чашек?')), null,
      T(`${a} + ${b} = ${cups(n).en}.`, `${a} + ${b} = ${cups(n).lv}.`, `${a} + ${b} = ${cups(n).ru}.`), 1);
  },
};

const reading = {
  title: T('Make a reading corner', 'Iekārto lasīšanas stūrīti', 'Устрой уголок для чтения'),
  description: T('Make a cosy corner where your cat can hear stories.', 'Iekārto omulīgu stūrīti, kur kaķis var klausīties pasakas.', 'Сделай уютный уголок, где кот будет слушать сказки.'),
  completion: T('The corner is cosy. Your cat is already asleep on a cushion.', 'Stūrītis ir omulīgs. Kaķis jau aizmidzis uz spilvena.', 'В уголке уютно. Кот уже уснул на подушке.'),
  challenge: { title: T('Story time', 'Pasaku stunda', 'Час сказок'), description: T('Pay for the books, time the stories and count them.', 'Samaksā par grāmatām, izmēri lasīšanas laiku un saskaiti pasakas.', 'Заплати за книги, посчитай время и сказки.') },
  formats: ['', 'w', '', 'j', '', 'w', '', '', 'j', 'w'],
  review: [0],
  tasks: [
    task(pictures('cat', [['anna', 4], ['max', 3], ['minka', 2]], [8, 7]),
      T('Anna reads a story to the cats. How many listeners?', 'Anna lasa kaķiem pasaku. Cik klausītāju?', 'Анна читает котам сказку. Сколько слушателей?'),
      T('Carry your count from row to row. Never start again at 1.', 'Turpini skaitīt no rindas uz rindu. Nesāc atkal no 1.', 'Веди счёт из ряда в ряд. Не начинай снова с 1.'),
      T('The three rows hold 4, 3 and 2 cats: 4 + 3 + 2 = 9.', 'Trijās rindās ir 4, 3 un 2 kaķi: 4 + 3 + 2 = 9.', 'В трёх рядах 4, 3 и 2 кота: 4 + 3 + 2 = 9.'), 1),
    task(money('total', [['book', 600], ['plant', 500]], [9, 10]),
      T('Max buys a book and a plant. Total price?', 'Makss pērk grāmatu un augu. Cik jāmaksā?', 'Макс берёт книгу и растение. Сколько платить?'),
      T('Make ten first. For 8 + 4, take 2 to reach 10, then add 2 more.', 'Vispirms izveido desmit. Rēķinot 8 + 4, ņem 2 līdz 10, tad pieliec vēl 2.', 'Сначала дополни до десяти. Для 8 + 4 возьми 2 до 10, потом прибавь ещё 2.'),
      T('The book is €6 and the plant €5. 6 + 5 = 11 euros.', 'Grāmata maksā 6 €, augs 5 €. 6 + 5 = 11 eiro.', 'Книга стоит 6 €, растение 5 €. 6 + 5 = 11 евро.'), 1),
    task(shapes('sides', ['sq', 'tri'], [8, 9]),
      T('Anna sews round both cushions. How many sides?', 'Anna apšuj abus spilvenus. Cik malu?', 'Анна обшивает обе подушки. Сколько сторон?'),
      T('Go round one shape counting sides, then count on round the next. A rectangle has 4.', 'Apej vienu figūru, skaitot malas, tad turpini ap nākamo. Taisnstūrim ir 4.', 'Обойди одну фигуру, считая стороны, и продолжай на следующей. У прямоугольника их 4.'),
      T('The square has 4 sides and the triangle 3: 4 + 3 = 7.', 'Kvadrātam ir 4 malas, trijstūrim 3: 4 + 3 = 7.', 'У квадрата 4 стороны, у треугольника 3: 4 + 3 = 7.'), 1),
    task(bars('difference', [7, 4], [4, 11], { title: T('Books brought', 'Atnestās grāmatas', 'Принесённые книги'), labels: [T('Anna', 'Anna', 'Анна'), T('Max', 'Makss', 'Макс')] }),
      T('How many more books did Anna bring than Max?', 'Cik grāmatu vairāk atnesa Anna nekā Makss?', 'На сколько книг у Анны больше, чем у Макса?'),
      T('Compare the bars from the bottom and count only what sticks out. 6 and 1 differ by 5.', 'Salīdzini stabiņus no apakšas un skaiti tikai to, kas sniedzas pāri. 6 un 1 atšķiras par 5.', 'Сравни столбики снизу и считай только то, что выступает. 6 и 1 отличаются на 5.'),
      T('Anna has 7 and Max has 4. 7 − 4 = 3 more books.', 'Annai ir 7, Maksam 4. 7 − 4 = 3, tik grāmatu ir vairāk.', 'У Анны 7, у Макса 4. 7 − 4 = 3, на столько книг больше.'), 1),
    task(money('change', [['plant', 800]], [5, 6], { paid: 1500 }),
      T('Anna pays €15 for a plant. What change?', 'Anna par augu iedod 15 €. Cik atlikumā?', 'Анна даёт за растение 15 €. Какая сдача?'),
      T('Take the price away in two jumps. For 13 − 5, first go down 3, then 2.', 'Atņem cenu divos lēcienos. Rēķinot 13 − 5, vispirms atņem 3, tad 2.', 'Отнимай цену двумя прыжками. Для 13 − 5 сначала убери 3, потом 2.'),
      T('€15 − €8: 15 − 5 = 10 and 10 − 3 = 7 euros.', '15 € − 8 €: 15 − 5 = 10 un 10 − 3 = 7 eiro.', '15 € − 8 €: 15 − 5 = 10 и 10 − 3 = 7 евро.'), 1),
    task(space('cups', 4, 10, [8, 14]),
      T('Anna’s flower jug is not full. How many cups fit?', 'Annas puķu krūka nav pilna. Cik krūzīšu vēl ietilps?', 'Кувшин для цветов Анны не полон. Сколько чашек войдёт?'),
      T('See how much a full jug holds, then count up from the water. From 5 to 8 is 3.', 'Paskaties, cik ietilpst pilnā krūkā, un skaiti uz augšu no ūdens. No 5 līdz 8 ir 3.', 'Посмотри, сколько входит в полный кувшин, и считай вверх от воды. От 5 до 8 будет 3.'),
      T('The jug holds 10 cups and has 4. 10 − 4 = 6 cups.', 'Krūkā ietilpst 10 krūzītes, tajā ir 4. 10 − 4 = 6 krūzītes.', 'В кувшин входит 10 чашек, а налито 4. 10 − 4 = 6 чашек.'), 2),
    task(read(t(4, 30), [t(5, 30), t(4)]),
      T('The cat opens a picture book. What time?', 'Kaķis atver bilžu grāmatu. Cik ir pulkstenis?', 'Кот открывает книжку с картинками. Который час?'),
      T('Check the long hand first. Pointing down, it means half past the hour already gone, like 8:30.', 'Vispirms skaties uz garo rādītāju. Ja tas rāda lejup, ir pusstunda pēc pagājušās stundas, piemēram, 8:30.', 'Сначала смотри на длинную стрелку. Если она смотрит вниз, прошло полчаса после последнего часа, например 8:30.'),
      T('The short hand has passed 4 and the long hand is on 6: 4:30.', 'Īsais rādītājs pagājis garām 4, garais ir pie 6: 4:30.', 'Короткая стрелка прошла 4, длинная на 6: 4:30.'), 2),
    task(money('total', [['book', 400, 2], ['plant', 500]], [9, 12]),
      T('Anna buys 2 books and 1 plant. Total price?', 'Anna pērk 2 grāmatas un 1 augu. Cik jāmaksā?', 'Анна берёт 2 книги и 1 растение. Сколько платить?'),
      T('Two of the same thing mean adding that price twice. Then add the other price.', 'Divas vienādas lietas nozīmē, ka cena jāsaskaita divreiz. Tad pieskaiti otru cenu.', 'Две одинаковые вещи: прибавь эту цену дважды. Потом добавь другую.'),
      T('The books cost 4 + 4 = 8. With the plant, 8 + 5 = 13 euros.', 'Grāmatas maksā 4 + 4 = 8. Ar augu 8 + 5 = 13 eiro.', 'Книги стоят 4 + 4 = 8. С растением 8 + 5 = 13 евро.'), 2),
    task(hours(t(1), t(4), [4, 5]),
      T('How many hours does Max spend reading quietly?', 'Cik stundu Makss pavada, klusi lasot?', 'Сколько часов Макс читает в тишине?'),
      T('Make one hop for every hour from start to end. From 7:00 to 9:00 is 2 hops.', 'Katrai stundai no sākuma līdz beigām veic vienu lēcienu. No 7:00 līdz 9:00 ir 2 lēcieni.', 'Делай прыжок на каждый час от начала до конца. От 7:00 до 9:00 будет 2 прыжка.'),
      T('From 1:00 hop to 2:00, 3:00 and 4:00. That is 3 hours.', 'No 1:00 lec uz 2:00, 3:00 un 4:00. Tās ir 3 stundas.', 'От 1:00 прыгай к 2:00, 3:00 и 4:00. Это 3 часа.'), 2),
    task(pictures('book', [['anna', 5], ['max', 4], ['minka', 3]], [11, 10]),
      T('How many books did Anna, Max and Minka read?', 'Cik grāmatu izlasīja Anna, Makss un Minka?', 'Сколько книг прочитали Анна, Макс и Минка?'),
      T('Look for rows that make ten together, then add what is left. 8 and 2 make 10.', 'Meklē rindas, kas kopā dod desmit, un tad pieliec pārējo. 8 un 2 dod 10.', 'Найди ряды, которые вместе дают десять, и добавь остальное. 8 и 2 дают 10.'),
      T('5 + 4 = 9 and 9 + 3 = 12 books.', '5 + 4 = 9 un 9 + 3 = 12 grāmatas.', '5 + 4 = 9 и 9 + 3 = 12 книг.'), 2),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [a, b] = [[3, 4], [5, 2], [7, 6], [8, 3]][k];
      return task(money('total', [['book', a * 100], ['plant', b * 100]], near(a + b, 1, i)),
        (k % 2 ? T(`Max buys a book and a plant. How much is that?`, `Makss pērk grāmatu un augu. Cik tas maksā?`, `Макс покупает книгу и растение. Сколько это стоит?`) : T(`Anna wants a book and a plant. How much together?`, `Anna grib grāmatu un augu. Cik tie maksā kopā?`, `Анна хочет книгу и растение. Сколько они стоят вместе?`)), null,
        T(`The book and plant cost ${a} + ${b} = ${a + b} euros.`, `Grāmata un augs maksā ${a} + ${b} = ${a + b} eiro.`, `Книга и растение стоят ${a} + ${b} = ${a + b} евро.`), 1);
    }
    if (i % 3 === 1) {
      const [keys, counts] = [[['sq', 'sq'], [4, 4]], [['tri', 'tri'], [3, 3]], [['pent', 'tri'], [5, 3]], [['sq', 'pent'], [4, 5]]][k], n = counts[0] + counts[1];
      return task(shapes('sides', keys, near(n, 1, i)),
        (k % 2 ? T(`Anna sews lace on every side of two cushions. How many sides?`, `Anna apšuj ar mežģīni visas divu spilvenu malas. Cik malu?`, `Анна обшивает кружевом все стороны двух подушек. Сколько сторон?`) : T('Ribbon goes round these cushions. How many sides?', 'Lente iet apkārt spilveniem. Cik malu?', 'Лента идёт вокруг подушек. Сколько сторон?')), null,
        T(`${counts[0]} + ${counts[1]} = ${n} sides.`, `${counts[0]} + ${counts[1]} = ${n} ${lvCount(n, 'mala', 'malas')}.`, `${counts[0]} + ${counts[1]} = ${n} ${ruForm(n, 'сторона', 'стороны', 'сторон')}.`), 1);
    }
    const [a, b] = [[6, 2], [9, 5], [8, 7], [10, 4]][k];
    return task(bars('difference', [a, b], near(a - b, 1, i), { title: T('Books on two shelves', 'Grāmatas divos plauktos', 'Книги на двух полках'), labels: [T('Top', 'Augšā', 'Верх'), T('Low', 'Lejā', 'Низ')] }),
      (k % 2 ? T(`The cat counts books on two shelves. How many more on top?`, `Kaķis skaita grāmatas divos plauktos. Par cik augšā vairāk?`, `Кот считает книги на двух полках. На сколько больше наверху?`) : T('How many more books are on the top shelf?', 'Par cik grāmatām augšējā plauktā ir vairāk?', 'На сколько книг на верхней полке больше?')), null,
      T(`${a} − ${b} = ${a - b} more.`, `${a} − ${b} = ${a - b}, tik ir vairāk.`, `${a} − ${b} = ${a - b}, на столько больше.`), 1);
  },
};

const party = {
  title: T('Plan a cat party', 'Izplāno kaķu ballīti', 'Спланируй кошачью вечеринку'),
  description: T('Your cat wants a party! Invite friends, shop and decorate.', 'Tavs kaķis grib ballīti! Ielūdz draugus, iepērcies un izrotā.', 'Твой кот хочет вечеринку! Позови друзей, купи всё и укрась.'),
  completion: T('Hooray! The cats danced, drank punch and popped one balloon.', 'Urā! Kaķi dejoja, dzēra punšu un pārplēsa vienu balonu.', 'Ура! Коты танцевали, пили пунш и лопнули один шарик.'),
  challenge: { title: T('The guests arrive', 'Viesi klāt', 'Гости пришли'), description: T('Pay for treats, count the extras and find the gap.', 'Samaksā par našķiem, saskaiti pirkumus un atrodi starpību.', 'Заплати за угощение, посчитай покупки и найди разницу.') },
  formats: ['', 'w', '', '', 'j', '', 'w', '', 'j', 'w'],
  review: [0],
  tasks: [
    task(bars('difference', [4, 9], [4, 3]),
      T('Max counts both groups. How many more cats are in B?', 'Makss saskaita abas grupas. Par cik kaķiem vairāk ir B grupā?', 'Макс считает обе группы. На сколько котов в группе B больше?'),
      T('Find the extra part of the taller bar. Bars of 8 and 6 differ by 2.', 'Atrodi, cik augstākais stabiņš sniedzas pāri. Stabiņi 8 un 6 atšķiras par 2.', 'Найди лишнюю часть высокого столбика. Столбики 8 и 6 отличаются на 2.'),
      T('Group B has 9 and group A has 4. 9 − 4 = 5 more cats.', 'B grupā ir 9, A grupā 4. 9 − 4 = 5, tik kaķu ir vairāk.', 'В группе B 9, в группе A 4. 9 − 4 = 5, на столько котов больше.'), 1),
    task(bars('total', [5, 7, 6], [16, 17]),
      T('Anna counts the guests. How many cats are coming?', 'Anna saskaita viesus. Cik kaķu nāks?', 'Анна считает гостей. Сколько котов придёт?'),
      T('Add two groups first, then the third. For 8, 3 and 2, join 8 and 2.', 'Vispirms saskaiti divas grupas, tad trešo. Ja ir 8, 3 un 2, savieno 8 un 2.', 'Сначала сложи две группы, потом третью. Из 8, 3 и 2 объедини 8 и 2.'),
      T('5 + 7 = 12 and 12 + 6 = 18 cats.', '5 + 7 = 12 un 12 + 6 = 18 kaķi.', '5 + 7 = 12 и 12 + 6 = 18 котов.'), 1),
    task(money('total', [['balloon', 700], ['cupcake', 800]], [13, 14]),
      T('Max buys a balloon and a cupcake. Price?', 'Makss pērk balonu un kēksiņu. Cik jāmaksā?', 'Макс берёт шарик и кекс. Сколько платить?'),
      T('Use a double you know. 6 + 7 is 6 + 6 and 1 more.', 'Izmanto zināmu dubultojumu. 6 + 7 ir 6 + 6 un vēl 1.', 'Используй знакомое удвоение. 6 + 7 это 6 + 6 и ещё 1.'),
      T('7 + 7 = 14 and 1 more makes 15 euros.', '7 + 7 = 14 un vēl 1 ir 15 eiro.', '7 + 7 = 14 и ещё 1 будет 15 евро.'), 1),
    task(money('afford', [['balloon', 500]], [4, 5], { paid: 1700 }),
      T('Anna has €17. How many balloons can Anna buy?', 'Annai ir 17 €. Cik balonu var nopirkt?', 'У Анны 17 €. Сколько шариков можно купить?'),
      T('Jump by the price and stop before you pass the money. With €9 and €4 toys: 4, 8.', 'Lec ar cenas soli un apstājies, pirms nauda beidzas. Ar 9 € un rotaļlietām pa 4 €: 4, 8.', 'Прыгай шагом, равным цене, и остановись, пока хватает денег. С 9 € и игрушками по 4 €: 4, 8.'),
      T('5, 10, 15 makes 3 balloons. One more would need €20.', '5, 10, 15 ir 3 baloni. Vēl vienam vajadzētu 20 €.', '5, 10, 15 это 3 шарика. Ещё на один нужно 20 €.'), 1),
    task(shapes('corners', ['tri', 'sq', 'pent'], [13, 15]),
      T('Max puts a bell on each table corner. How many bells?', 'Makss uz katra galda stūra uzliek zvaniņu. Cik zvaniņu vajag?', 'Макс вешает колокольчик на каждый угол стола. Сколько колокольчиков нужно?'),
      T('Finish one shape before the next and keep the total. Two squares give 4, then 8.', 'Pabeidz vienu figūru un tikai tad ņem nākamo. Divi kvadrāti dod 4, tad 8.', 'Закончи одну фигуру и берись за следующую. Два квадрата дают 4, потом 8.'),
      T('The tables have 3, 4 and 5 corners: 3 + 4 + 5 = 12.', 'Galdiem ir 3, 4 un 5 stūri: 3 + 4 + 5 = 12.', 'У столов 3, 4 и 5 углов: 3 + 4 + 5 = 12.'), 2),
    task(portions('servings', 'cups', 12, 3, 'bowl', [5, 6]),
      T('Anna pours 3 cups into each bowl. How many bowls fill up?', 'Anna katrā bļodā ielej 3 krūzītes. Cik bļodu piepildīsies?', 'Анна наливает в каждую миску 3 чашки. Сколько мисок наполнится?'),
      T('Take one bowlful away again and again. 10 cups, 5 at a time: 10, 5, 0.', 'Atņem pa vienai pilnai bļodai. 10 krūzītes, ik reizi 5: 10, 5, 0.', 'Убирай по одной полной миске. 10 чашек, каждый раз 5: 10, 5, 0.'),
      T('3 + 3 + 3 + 3 = 12, so there are 4 bowls of punch.', '3 + 3 + 3 + 3 = 12, tātad sanāk 4 punša bļodas.', '3 + 3 + 3 + 3 = 12, значит, выйдет 4 миски пунша.'), 2),
    task(hours(t(7), t(11), [2, 3]),
      T('How many hours does Anna have to decorate?', 'Cik stundu Annai ir rotāšanai?', 'Сколько часов у Анны на украшения?'),
      T('Name the next whole hour each time you count. From 2:00 you say 3:00: one.', 'Katrā solī nosauc nākamo stundu. No 2:00 saki 3:00: viena.', 'На каждом шаге называй следующий час. От 2:00 скажи 3:00: один.'),
      T('After 7:00 come 8, 9, 10 and 11. That is 4 hours.', 'Pēc 7:00 nāk 8, 9, 10 un 11. Tās ir 4 stundas.', 'После 7:00 идут 8, 9, 10 и 11. Это 4 часа.'), 2),
    task(money('change', [['balloon', 600], ['cupcake', 500]], [8, 10], { paid: 2000 }),
      T('Max pays €20 for a balloon and cupcake. Change?', 'Makss par balonu un kēksiņu iedod 20 €. Atlikums?', 'Макс платит 20 € за шарик и кекс. Сдача?'),
      T('Add what you buy, then count up to the money. Spend 13: from 13 to 15 is 2.', 'Saskaiti pirkumus, tad skaiti līdz iedotajai naudai. Ja iztērē 13, no 13 līdz 15 ir 2.', 'Сложи покупки и досчитай до отданных денег. Потрачено 13: от 13 до 15 будет 2.'),
      T('6 + 5 = 11 euros. 20 − 11 = 9 euros.', '6 + 5 = 11 eiro. 20 − 11 = 9 eiro.', '6 + 5 = 11 евро. 20 − 11 = 9 евро.'), 2),
    task(money('total', [['cupcake', 300, 3], ['balloon', 800]], [16, 11]),
      T('Anna buys 3 cupcakes and 1 balloon. Total?', 'Anna pērk 3 kēksiņus un 1 balonu. Cik kopā?', 'Анна берёт 3 кекса и 1 шарик. Сколько всего?'),
      T('Count the repeated price in jumps, then add the single one. Three at €2: 2, 4, 6.', 'Atkārtoto cenu skaiti lēcienos un tad pieskaiti atsevišķo. Trīs pa 2 €: 2, 4, 6.', 'Повторяющуюся цену считай прыжками, потом прибавь отдельную. Три по 2 €: 2, 4, 6.'),
      T('The cupcakes cost 3, 6, 9. With the balloon, 9 + 8 = 17 euros.', 'Kēksiņi maksā 3, 6, 9. Ar balonu 9 + 8 = 17 eiro.', 'Кексы стоят 3, 6, 9. С шариком 9 + 8 = 17 евро.'), 2),
    task(bars('range', [8, 3, 11], [11, 14]),
      T('How many more cats in the biggest group than smallest?', 'Par cik kaķiem lielākā grupa pārspēj mazāko?', 'На сколько котов самая большая группа больше самой маленькой?'),
      T('First find the tallest and the shortest bar. For 7 and 2 the gap is 5.', 'Vispirms atrodi augstāko un zemāko stabiņu. Ja tie ir 7 un 2, starpība ir 5.', 'Сначала найди самый высокий и самый низкий столбик. У 7 и 2 разница 5.'),
      T('The tallest bar shows 11 and the shortest 3: 11 − 3 = 8.', 'Augstākais stabiņš rāda 11, zemākais 3: 11 − 3 = 8.', 'Самый высокий столбик показывает 11, самый низкий 3: 11 − 3 = 8.'), 2),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const values = [[3, 4, 5], [6, 2, 7], [4, 4, 6], [5, 8, 3]][k], n = values[0] + values[1] + values[2], parts = values.join(' + ');
      return task(bars('total', values, near(n, 1, i)),
        (k % 2 ? T(`Three cars bring cats to the party. How many cats came?`, `Trīs mašīnas atved kaķus uz ballīti. Cik kaķu atbrauca?`, `Три машины привезли котов на праздник. Сколько котов приехало?`) : T('Party guests come in three groups. How many?', 'Viesi nāk trīs grupās. Cik viņu ir?', 'Гости идут тремя группами. Сколько их?')), null,
        T(`${parts} = ${n} cats.`, `${parts} = ${n} ${lvCount(n, 'kaķis', 'kaķi')}.`, `${parts} = ${n} ${ruForm(n, 'кот', 'кота', 'котов')}.`), 1);
    }
    if (i % 3 === 1) {
      const price = [7, 9, 12, 15][k], item = k % 2 ? 'cupcake' : 'balloon';
      return task(money('change', [[item, price * 100]], near(20 - price, 1, i), { paid: 2000 }),
        (k % 2 ? T(`Anna buys a big cupcake with €20. How much change?`, `Anna pērk lielu kēksiņu un iedod 20 €. Cik saņems atpakaļ?`, `Анна покупает большой кекс и даёт 20 €. Какая будет сдача?`) : T(`Max pays €20 for a party treat. How much change?`, `Makss par ballītes našķi iedod 20 €. Cik saņems atpakaļ?`, `Макс даёт 20 € за угощение к празднику. Какая будет сдача?`)), null,
        T(`20 − ${price} = ${20 - price} euros.`, `20 − ${price} = ${20 - price} eiro.`, `20 − ${price} = ${20 - price} евро.`), 1);
    }
    const [a, b] = [[8, 10], [1, 5], [6, 9], [7, 12]][k];
    return task(hours(t(a), t(b), near(b - a, 1, i)),
      (k % 2 ? T(`How many hours must the cat wait for the party?`, `Cik stundu kaķim jāgaida līdz ballītei?`, `Сколько часов коту ждать до праздника?`) : T('How many hours until the cat party?', 'Cik stundu līdz kaķu ballītei?', 'Сколько часов до кошачьей вечеринки?')), null,
      T(`From ${hm(t(a))} to ${hm(t(b))}: ${b - a} hours.`, `No ${hm(t(a))} līdz ${hm(t(b))}: ${b - a} ${lvCount(b - a, 'stunda', 'stundas')}.`, `От ${hm(t(a))} до ${hm(t(b))}: ${b - a} ${ruForm(b - a, 'час', 'часа', 'часов')}.`), 1);
  },
};

export const EASY_PLANS = { picnic, 'reading-corner': reading, 'cat-party': party };
