import { lvCount, ruForm } from './count-forms.mjs';
import { T, DAYS, bars, money, minutesBetween, finish, start, portions, shapes, block, task, eur, hm, t, near } from './cat-plans-makers.mjs';

/** Ages 10–12: several steps, discounts, unit prices, durations across the hour, remainders that matter and two plans to compare. */
const picnic = {
  title: T('Prepare a picnic', 'Sagatavo pikniku', 'Подготовь пикник'),
  description: T('Organise a picnic for ninety cats: food, water, timing, routes and a discount.', 'Noorganizē pikniku deviņdesmit kaķiem: ēdiens, ūdens, laiks, ceļš un atlaide.', 'Организуй пикник на девяносто котов: еда, вода, время, дорога и скидка.'),
  completion: T('Ninety cats fed, watered and home again. A plan worth keeping.', 'Deviņdesmit kaķi paēdināti, padzirdīti un atkal mājās. Šo plānu vērts paturēt.', 'Девяносто котов накормлены, напоены и дома. Такой план стоит сохранить.'),
  challenge: { title: T('Final checkout', 'Pēdējais norēķins', 'Последний расчёт'), description: T('A discounted bill, drinks to carry home and the length of the day.', 'Rēķins ar atlaidi, dzērieni līdzņemšanai un dienas ilgums.', 'Счёт со скидкой, напитки с собой и длительность дня.') },
  formats: ['', 'w', '', 'j', '', 'w', '', 'j', 'w', ''],
  tasks: [
    task(bars('total', [25, 35, 30], [80, 85], { step: 5 }),
      T('Anna counts the cats arriving by three boats. How many cats must the picnic plan cover?', 'Anna skaita kaķus, kas ierodas ar trim laivām. Cik kaķiem jāplāno pikniks?', 'Анна считает котов, которые приплывают на трёх лодках. На сколько котов планировать пикник?'),
      T('Read every bar against the scale before adding. Bars of 15, 45 and 10 make 70.', 'Pirms saskaitīšanas nolasi katru stabiņu pēc skalas. Stabiņi 15, 45 un 10 dod 70.', 'Перед сложением прочитай каждый столбик по шкале. Столбики 15, 45 и 10 дают 70.'),
      T('The boats bring 25 + 35 + 30 = 90 cats.', 'Laivas atved 25 + 35 + 30 = 90 kaķus.', 'Лодки привозят 25 + 35 + 30 = 90 котов.'), 2),
    task(money('total', [['apple', 35, 8], ['cookie', 65, 6]], [6.5, 7.7]),
      T('Anna packs 8 apples and 6 cookies for the first boat. What do they cost?', 'Anna pirmajai laivai sagatavo 8 ābolus un 6 cepumus. Cik tie maksā?', 'Анна готовит для первой лодки 8 яблок и 6 печений. Сколько они стоят?'),
      T('Multiply in cents, then turn the result into euros: 7 plums at 20 cents are 140 cents.', 'Reizini centos un tad pārvērt par eiro: 7 plūmes pa 20 centiem ir 140 centi.', 'Умножай в центах и потом переводи в евро: 7 слив по 20 центов это 140 центов.'),
      T(`8 × ${eur(35).en} = ${eur(280).en} and 6 × ${eur(65).en} = ${eur(390).en}, so ${eur(670).en} in all.`, `8 × ${eur(35).lv} = ${eur(280).lv} un 6 × ${eur(65).lv} = ${eur(390).lv}, tātad kopā ${eur(670).lv}.`, `8 × ${eur(35).ru} = ${eur(280).ru} и 6 × ${eur(65).ru} = ${eur(390).ru}, всего ${eur(670).ru}.`), 2),
    task(money('change', [['cupcake', 235, 5], ['apple', 55, 4]], [7.05, 6.95], { paid: 2000 }),
      T('Max pays €20 for 5 cupcakes and 4 apples. What change should Max get?', 'Makss par 5 kēksiņiem un 4 āboliem iedod 20 €. Cik viņam jāsaņem atpakaļ?', 'Макс даёт 20 € за 5 кексов и 4 яблока. Какую сдачу он должен получить?'),
      T(`Total the basket first, then count up to the note: from ${eur(1740).en} it takes 60 cents and €2 to reach €20.`, `Vispirms saskaiti pirkumu, tad skaiti līdz banknotei: no ${eur(1740).lv} līdz 20 € vajag 60 centus un 2 €.`, `Сначала сложи покупку, потом досчитай до купюры: от ${eur(1740).ru} до 20 € нужно 60 центов и 2 €.`),
      T(`The basket costs ${eur(1175).en} + ${eur(220).en} = ${eur(1395).en}, so the change is ${eur(605).en}.`, `Pirkums maksā ${eur(1175).lv} + ${eur(220).lv} = ${eur(1395).lv}, tātad atlikums ir ${eur(605).lv}.`, `Покупка стоит ${eur(1175).ru} + ${eur(220).ru} = ${eur(1395).ru}, значит, сдача ${eur(605).ru}.`), 2),
    task(portions('containers', 'ml', 2750, 400, 'bottle', [5, 6]),
      T('Anna must carry 2750 ml of water in 400 ml bottles. How many bottles are needed?', 'Annai jāpaņem 2750 ml ūdens 400 ml pudelēs. Cik pudeļu vajag?', 'Анне нужно взять 2750 мл воды в бутылках по 400 мл. Сколько бутылок понадобится?'),
      T('Divide, then ask whether the rest needs its own bottle: 800 ml in 300 ml flasks needs 3.', 'Dali un tad pajautā, vai atlikumam vajag savu pudeli: 800 ml 300 ml pudelēs vajag 3.', 'Раздели и спроси, нужна ли отдельная бутылка для остатка: 800 мл в бутылках по 300 мл потребуется 3.'),
      T('6 bottles hold 2400 ml. The remaining 350 ml needs another one: 7.', '6 pudelēs ietilpst 2400 ml. Atlikušajiem 350 ml vajag vēl vienu: 7.', 'В 6 бутылках 2400 мл. Для оставшихся 350 мл нужна ещё одна: 7.'), 2),
    task(shapes('symmetry', ['hex', 'oct', 'pent'], [20, 22]),
      T('Each picnic mat is a regular shape. How many lines of symmetry do the mats have altogether?', 'Katrs piknika paklājs ir regulāra figūra. Cik simetrijas asu ir visiem paklājiem kopā?', 'Каждый коврик для пикника — правильная фигура. Сколько осей симметрии у всех ковриков вместе?'),
      T('A regular shape has one line of symmetry per side, so a regular nine-sided shape has 9.', 'Regulārai figūrai ir viena simetrijas ass uz katru malu, tāpēc regulāram deviņstūrim ir 9.', 'У правильной фигуры по оси симметрии на каждую сторону, поэтому у правильного девятиугольника их 9.'),
      T('Hexagon 6, octagon 8, pentagon 5: 6 + 8 + 5 = 19.', 'Sešstūrim 6, astoņstūrim 8, piecstūrim 5: 6 + 8 + 5 = 19.', 'У шестиугольника 6, у восьмиугольника 8, у пятиугольника 5: 6 + 8 + 5 = 19.'), 2),
    task(start(t(12, 10), 85, [t(11, 45), t(10, 55)]),
      T('The clock marks the start of the picnic. Packing and walking take Max 85 minutes. When must he begin?', 'Pulkstenis rāda piknika sākumu. Maksam kravāšana un ceļš aizņem 85 minūtes. Cikos viņam jāsāk?', 'На часах начало пикника. Сборы и дорога займут у Макса 85 минут. Когда ему нужно начать?'),
      T('Turn the duration into hours and minutes. 100 minutes before 3:20: one hour back, then 40 more.', 'Pārvērt ilgumu stundās un minūtēs. 100 minūšu pirms 3:20: vienu stundu atpakaļ, tad vēl 40.', 'Переведи время в часы и минуты. За 100 минут до 3:20: час назад, потом ещё 40.'),
      T('85 minutes is 1 h 25 min. 12:10 − 1 h = 11:10, then 25 min back: 10:45.', '85 minūtes ir 1 h 25 min. 12:10 − 1 h = 11:10, tad 25 min atpakaļ: 10:45.', '85 минут это 1 ч 25 мин. 12:10 − 1 ч = 11:10, потом на 25 мин назад: 10:45.'), 3),
    task(bars('difference', [48, 36], [18, 84], { step: 6, title: T('Minutes to the pond', 'Minūtes līdz dīķim', 'Минуты до пруда'), labels: [T('Road', 'Ceļš', 'Дорога'), T('Park', 'Parks', 'Парк')] }),
      T('Max compares two ways to the pond. How many minutes does the quicker way save?', 'Makss salīdzina divus ceļus uz dīķi. Cik minūšu ietaupa ātrākais ceļš?', 'Макс сравнивает два пути к пруду. Сколько минут экономит более быстрый путь?'),
      T('Compare two plans by reading both bars and subtracting the smaller from the larger: 54 and 24 differ by 30.', 'Divus plānus salīdzina, nolasot abus stabiņus un no lielākā atņemot mazāko: 54 un 24 atšķiras par 30.', 'Чтобы сравнить два плана, прочитай оба столбика и вычти меньшее из большего: 54 и 24 отличаются на 30.'),
      T('The road takes 48 minutes and the park 36: 48 − 36 = 12.', 'Pa ceļu vajag 48 minūtes, caur parku 36: 48 − 36 = 12.', 'По дороге 48 минут, через парк 36: 48 − 36 = 12.'), 3),
    task(money('change', [['cupcake', 250, 6], ['apple', 50, 4]], [3, 13.6], { paid: 2000, discount: 20 }),
      T('Anna buys 6 cupcakes and 4 apples with 20% off and pays €20. What change?', 'Anna pērk 6 kēksiņus un 4 ābolus ar 20% atlaidi un iedod 20 €. Cik atlikumā?', 'Анна берёт 6 кексов и 4 яблока со скидкой 20% и даёт 20 €. Какая сдача?'),
      T('Total first, take the discount off the total, then find the change. 10% off €30 leaves €27.', 'Vispirms kopsumma, tad atlaide no tās un beigās atlikums. 10% atlaide no 30 € atstāj 27 €.', 'Сначала общая сумма, потом скидка с неё и в конце сдача. Скидка 10% с 30 € оставляет 27 €.'),
      T(`€17 less 20% is ${eur(1360).en}, and €20 − ${eur(1360).en} = ${eur(640).en}.`, `No 17 € atņemot 20%, paliek ${eur(1360).lv}, un 20 € − ${eur(1360).lv} = ${eur(640).lv}.`, `17 € минус 20% это ${eur(1360).ru}, а 20 € − ${eur(1360).ru} = ${eur(640).ru}.`), 3),
    task(portions('containers', 'ml', 2900, 350, 'bottle', [10, 11]),
      T('Max has 2900 ml of lemonade left. How many 350 ml bottles will take it all home?', 'Maksam palicis 2900 ml limonādes. Cik 350 ml pudeļu vajag, lai visu aiznestu mājās?', 'У Макса осталось 2900 мл лимонада. Сколько бутылок по 350 мл нужно, чтобы унести всё домой?'),
      T('Multiply up close to the amount and check the gap: 1100 ml in 250 ml jars fills 4 and needs a 5th.', 'Reizini, līdz tuvojies daudzumam, un pārbaudi atlikumu: 1100 ml 250 ml burkās piepilda 4, un vajag vēl 5. burku.', 'Умножай, пока не приблизишься к объёму, и проверь остаток: 1100 мл в банках по 250 мл — это 4 полные и нужна 5-я.'),
      T('8 bottles hold 2800 ml. The last 100 ml still needs a bottle: 9.', '8 pudelēs ietilpst 2800 ml. Pēdējiem 100 ml arī vajag pudeli: 9.', 'В 8 бутылках 2800 мл. Последним 100 мл тоже нужна бутылка: 9.'), 3),
    task(minutesBetween(t(11, 35), t(14, 20), [185, 225]),
      T('How many minutes does the picnic last from the first cat to the last?', 'Cik minūšu ilgst pikniks no pirmā kaķa līdz pēdējam?', 'Сколько минут длится пикник от первого кота до последнего?'),
      T('Count whole hours, then the extra minutes: 9:45 to 12:00 is 2 hours and 15 minutes.', 'Saskaiti pilnas stundas, tad liekās minūtes: no 9:45 līdz 12:00 ir 2 stundas un 15 minūtes.', 'Считай целые часы, потом лишние минуты: от 9:45 до 12:00 это 2 часа и 15 минут.'),
      T('From 11:35 to 13:35 is 120 minutes, then 45 more: 120 + 45 = 165.', 'No 11:35 līdz 13:35 ir 120 minūtes, tad vēl 45: 120 + 45 = 165.', 'От 11:35 до 13:35 прошло 120 минут, потом ещё 45: 120 + 45 = 165.'), 3),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [amount, size] = [[1900, 300], [2300, 400], [2600, 350], [3100, 450]][k], n = Math.ceil(amount / size), full = n - 1, rest = amount - full * size;
      return task(portions('containers', 'ml', amount, size, 'bottle', near(n, 1, i)),
        (k % 2 ? T(`Max pours the picnic water into ${size} ml bottles. How many bottles does he need?`, `Makss piknikam lej ūdeni ${size} ml pudelēs. Cik pudeļu viņam vajag?`, `Макс разливает воду для пикника по бутылкам на ${size} мл. Сколько бутылок ему нужно?`) : T(`Picnic water goes into ${size} ml bottles. How many bottles must be filled?`, `Piknika ūdeni lej ${size} ml pudelēs. Cik pudeļu jāpiepilda?`, `Воду для пикника разливают по ${size} мл. Сколько бутылок нужно заполнить?`)), null,
        T(`${full} × ${size} = ${full * size} ml; the other ${rest} ml needs one more: ${n}.`, `${full} × ${size} = ${full * size} ml; atlikušajiem ${rest} ml vajag vēl vienu: ${n}.`, `${full} × ${size} = ${full * size} мл; для остальных ${rest} мл нужна ещё одна: ${n}.`), 2);
    }
    if (i % 3 === 1) {
      const [a, x, b, y] = [[6, 45, 5, 70], [5, 55, 3, 85], [8, 40, 4, 95], [7, 35, 6, 75]][k], cost = a * x + b * y, back = 1000 - cost;
      return task(money('change', [['apple', x, a], ['cookie', y, b]], near(back, 10, i).map(c => c / 100), { paid: 1000 }),
        (k % 2 ? T(`Max buys apples and cookies for the picnic and pays with a €10 note. How much change?`, `Makss piknikam pērk ābolus un cepumus un maksā ar 10 € banknoti. Cik saņems atpakaļ?`, `Макс покупает для пикника яблоки и печенье и платит 10 €. Сколько сдачи он получит?`) : T('Anna restocks the picnic snacks and pays €10. What change comes back?', 'Anna papildina piknika uzkodas un iedod 10 €. Cik saņems atpakaļ?', 'Анна докупает закуски для пикника и даёт 10 €. Какая будет сдача?')), null,
        T(`The snacks cost ${eur(cost).en}; €10 − ${eur(cost).en} = ${eur(back).en}.`, `Uzkodas maksā ${eur(cost).lv}; 10 € − ${eur(cost).lv} = ${eur(back).lv}.`, `Закуски стоят ${eur(cost).ru}; 10 € − ${eur(cost).ru} = ${eur(back).ru}.`), 2);
    }
    const [end, d] = [[t(12, 20), 95], [t(13, 5), 80], [t(11, 15), 100], [t(14, 30), 75]][k];
    return task(start(end, d, [end - d + 10, end - d + 60]),
      (k % 2 ? T(`The food must be ready by the time on the clock. Cooking takes ${d} minutes. When should Anna start?`, `Ēdienam jābūt gatavam līdz laikam pulkstenī. Gatavošana ilgst ${d} minūtes. Cikos Annai jāsāk?`, `Еда должна быть готова ко времени на часах. Готовка займёт ${d} минут. Когда Анне начинать?`) : T(`Max must finish packing by the time on the clock. Packing takes ${d} minutes. When should he start?`, `Maksam jāpabeidz krāmēties līdz laikam pulkstenī. Krāmēšana ilgst ${d} minūtes. Cikos viņam jāsāk?`, `Макс должен собраться ко времени на часах. Сборы займут ${d} минут. Когда ему начинать?`)), null,
      T(`${hm(end)} − ${d} minutes = ${hm(end - d)}.`, `${hm(end)} − ${d} ${lvCount(d, 'minūte', 'minūtes')} = ${hm(end - d)}.`, `${hm(end)} − ${d} ${ruForm(d, 'минута', 'минуты', 'минут')} = ${hm(end - d)}.`), 2);
  },
};

const reading = {
  title: T('Make a reading corner', 'Iekārto lasīšanas stūrīti', 'Устрой уголок для чтения'),
  description: T('Turn an empty corner into a small library: visitors, sales, shelves and storage.', 'Pārvērt tukšu stūri mazā bibliotēkā: apmeklētāji, atlaides, plaukti un kastes.', 'Преврати пустой угол в маленькую библиотеку: гости, скидки, полки и коробки.'),
  completion: T('The small library is running. Cats are already queueing for the comics.', 'Mazā bibliotēka darbojas. Kaķi jau stāv rindā pēc komiksiem.', 'Маленькая библиотека работает. Коты уже стоят в очереди за комиксами.'),
  challenge: { title: T('Library opening', 'Bibliotēkas atklāšana', 'Открытие библиотеки'), description: T('A discounted order, one book’s price and the opening hours.', 'Pasūtījums ar atlaidi, vienas grāmatas cena un darba laiks.', 'Заказ со скидкой, цена одной книги и часы работы.') },
  formats: ['', 'w', '', 'j', '', '', 'w', 'j', 'w', ''],
  review: [5],
  tasks: [
    task(bars('mean', [14, 22, 24], [22, 19], { step: 2, title: T('Cats visiting', 'Kaķu apmeklējumi', 'Коты-посетители'), labels: DAYS.slice(0, 3) }),
      T('Anna counted visitors for three days. How many cats came on an average day?', 'Anna trīs dienas skaitīja apmeklētājus. Cik kaķu vidēji nāca dienā?', 'Анна три дня считала посетителей. Сколько котов приходило в среднем за день?'),
      T('The mean shares the total equally: 4, 5 and 9 make 18, and 18 ÷ 3 = 6.', 'Vidējais sadala kopsummu vienādi: 4, 5 un 9 dod 18, un 18 ÷ 3 = 6.', 'Среднее делит сумму поровну: 4, 5 и 9 дают 18, а 18 ÷ 3 = 6.'),
      T('(14 + 22 + 24) ÷ 3 = 60 ÷ 3 = 20 cats a day.', '(14 + 22 + 24) ÷ 3 = 60 ÷ 3 = 20 kaķi dienā.', '(14 + 22 + 24) ÷ 3 = 60 ÷ 3 = 20 котов в день.'), 2),
    task(money('discount', [['plant', 1800]], [2.7, 16.2], { discount: 15 }),
      T('A shade-loving plant has 15% off. What does Max pay for it?', 'Ēnmīlīgam augam ir 15% atlaide. Cik Makss par to maksā?', 'На теневое растение скидка 15%. Сколько Макс за него заплатит?'),
      T('Build 15% from 10% and half of that: 15% of €40 is €4 + €2 = €6.', 'Izveido 15% no 10% un tā puses: 15% no 40 € ir 4 € + 2 € = 6 €.', 'Составь 15% из 10% и его половины: 15% от 40 € — это 4 € + 2 € = 6 €.'),
      T(`10% is ${eur(180).en} and 5% is ${eur(90).en}. €18 − ${eur(270).en} = ${eur(1530).en}.`, `10% ir ${eur(180).lv} un 5% ir ${eur(90).lv}. 18 € − ${eur(270).lv} = ${eur(1530).lv}.`, `10% это ${eur(180).ru}, а 5% это ${eur(90).ru}. 18 € − ${eur(270).ru} = ${eur(1530).ru}.`), 2),
    task(money('total', [['book', 650, 4], ['plant', 700, 2]], [12, 31], { discount: 30 }),
      T('Anna buys 4 books and 2 plants in a 30% sale. What is the final price?', 'Anna izpārdošanā ar 30% atlaidi pērk 4 grāmatas un 2 augus. Cik jāmaksā?', 'Анна берёт 4 книги и 2 растения на распродаже со скидкой 30%. Какова итоговая цена?'),
      T('Take the percentage off the whole basket. 20% off €15 leaves 80%, which is €12.', 'Atlaidi rēķini no visa pirkuma. 20% atlaide no 15 € atstāj 80%, tas ir 12 €.', 'Скидку считай со всей покупки. Скидка 20% с 15 € оставляет 80%, это 12 €.'),
      T('4 × €6.50 + 2 × €7 = €40. 30% of €40 is €12, so Anna pays €28.', '4 × 6,50 € + 2 × 7 € = 40 €. 30% no 40 € ir 12 €, tātad Anna maksā 28 €.', '4 × 6,50 € + 2 × 7 € = 40 €. 30% от 40 € — это 12 €, значит, Анна платит 28 €.'), 2),
    task(bars('missing', [35, 20, 40, 25], [80, 100], { step: 5, index: 2, title: T('Books on shelves', 'Grāmatas plauktos', 'Книги на полках'), labels: ['A', 'B', 'C', 'D'].map(x => T(x, x, x)) }),
      T('Anna sorts 120 books onto four shelves. How many belong on the hidden shelf?', 'Anna sakārto 120 grāmatas četros plauktos. Cik grāmatu jāliek paslēptajā plauktā?', 'Анна расставляет 120 книг по четырём полкам. Сколько книг на скрытой полке?'),
      T('Subtract the visible bars from the total: total 90 with 25, 20 and 30 shown leaves 15.', 'Atņem redzamos stabiņus no kopsummas: kopā 90, redzami 25, 20 un 30, paliek 15.', 'Вычти видимые столбики из общего: всего 90, видно 25, 20 и 30, остаётся 15.'),
      T('120 − (35 + 20 + 25) = 120 − 80 = 40 books.', '120 − (35 + 20 + 25) = 120 − 80 = 40 grāmatas.', '120 − (35 + 20 + 25) = 120 − 80 = 40 книг.'), 3),
    task(finish(t(13, 40), 95, [t(14, 35), t(15, 35)]),
      T('Painting the bookcase takes 95 minutes. Max starts now. When will it be done?', 'Plaukta krāsošana ilgst 95 minūtes. Makss sāk tagad. Cikos darbs būs galā?', 'Покраска стеллажа занимает 95 минут. Макс начинает сейчас. Когда он закончит?'),
      T('Add the whole hour, then the minutes: 3:50 plus 70 minutes goes to 4:50 and on to 5:00.', 'Pieskaiti pilno stundu, tad minūtes: 3:50 un 70 minūtes ved uz 4:50 un tālāk uz 5:00.', 'Прибавь целый час, потом минуты: 3:50 и 70 минут ведут к 4:50 и дальше к 5:00.'),
      T('13:40 + 1 hour = 14:40, then 35 minutes more: 15:15.', '13:40 + 1 stunda = 14:40, tad vēl 35 minūtes: 15:15.', '13:40 + 1 час = 14:40, потом ещё 35 минут: 15:15.'), 3),
    task(portions('containers', 'ml', 2300, 350, 'bottle', [5, 6]),
      T('The corner plants need 2300 ml of water. How many 350 ml bottles must be filled?', 'Stūrīša augiem vajag 2300 ml ūdens. Cik 350 ml pudeļu jāpiepilda?', 'Растениям в уголке нужно 2300 мл воды. Сколько бутылок по 350 мл надо наполнить?'),
      T('Get close with full bottles, and give the rest a bottle too: 1000 ml in 300 ml bottles needs 4.', 'Skaiti ar pilnām pudelēm un arī atlikumam ņem pudeli: 1000 ml 300 ml pudelēs vajag 4.', 'Отсчитай полными бутылками и для остатка тоже возьми бутылку: 1000 мл по 300 мл — это 4.'),
      T('6 × 350 ml = 2100 ml. The last 200 ml needs one more bottle: 7.', '6 × 350 ml = 2100 ml. Pēdējiem 200 ml vajag vēl vienu pudeli: 7.', '6 × 350 мл = 2100 мл. Последним 200 мл нужна ещё одна бутылка: 7.'), 3),
    task(block(5, 3, 4, [12, 47]),
      T('Max builds a model of the new bookcase from unit cubes. How many unit cubes does it need?', 'Makss no vienības kubiem būvē jaunā plaukta modeli. Cik vienības kubu tam vajag?', 'Макс строит из единичных кубиков модель нового стеллажа. Сколько единичных кубиков нужно?'),
      T('Count one layer, then multiply by the number of layers: a 2 by 3 floor stacked 5 high holds 30.', 'Saskaiti vienu slāni un reizini ar slāņu skaitu: pamats 2 reiz 3 un 5 slāņi dod 30.', 'Посчитай один слой и умножь на число слоёв: основание 2 на 3 и 5 слоёв дают 30.'),
      T('One layer is 5 × 4 = 20 cubes, and 3 layers make 60.', 'Vienā slānī ir 5 × 4 = 20 kubi, un 3 slāņos 60.', 'В одном слое 5 × 4 = 20 кубиков, а в 3 слоях 60.'), 3),
    task(money('change', [['book', 740, 3], ['plant', 980]], [18, 24], { paid: 5000, discount: 25 }),
      T('Anna buys 3 books and 1 plant with 25% off and pays €50. What change?', 'Anna pērk 3 grāmatas un 1 augu ar 25% atlaidi un iedod 50 €. Cik atlikumā?', 'Анна берёт 3 книги и 1 растение со скидкой 25% и даёт 50 €. Какая сдача?'),
      T('Work in order: basket, discount, change. Half price on a €22 basket is €11, so €20 returns €9.', 'Rēķini pēc kārtas: pirkums, atlaide, atlikums. Puscena pirkumam par 22 € ir 11 €, tātad no 20 € atdod 9 €.', 'Считай по порядку: покупка, скидка, сдача. Полцены от 22 € — это 11 €, и с 20 € вернут 9 €.'),
      T('The basket is €32. With 25% off it costs €24, and €50 − €24 = €26.', 'Pirkums ir 32 €. Ar 25% atlaidi tas maksā 24 €, un 50 € − 24 € = 26 €.', 'Покупка стоит 32 €. Со скидкой 25% это 24 €, а 50 € − 24 € = 26 €.'), 4),
    task(money('unit', [['book', 3000, 8]], [3.5, 3.85]),
      T('Max sees a bundle of 8 books for €30. What is the price of one book?', 'Makss redz 8 grāmatu komplektu par 30 €. Cik maksā viena grāmata?', 'Макс видит комплект из 8 книг за 30 €. Сколько стоит одна книга?'),
      T(`Halve again and again for bundles of four or eight. €14 for four: €7, then ${eur(350).en} each.`, `Četru vai astoņu komplektam dali uz pusēm vairākkārt. 14 € par četrām: 7 €, tad ${eur(350).lv} par vienu.`, `Для комплектов из четырёх или восьми дели пополам несколько раз. 14 € за четыре: 7 €, потом ${eur(350).ru} за одну.`),
      T(`€30 halved three times is €15, ${eur(750).en}, then ${eur(375).en}.`, `30 €, trīsreiz dalot uz pusēm: 15 €, ${eur(750).lv}, tad ${eur(375).lv}.`, `30 €, трижды разделив пополам: 15 €, ${eur(750).ru}, затем ${eur(375).ru}.`), 4),
    task(minutesBetween(t(9, 50), t(13, 25), [175, 255]),
      T('How many minutes is the reading corner open on its first morning?', 'Cik minūšu pirmajā rītā ir atvērts lasīšanas stūrītis?', 'Сколько минут уголок для чтения открыт в первое утро?'),
      T('Go to the next full hour, then whole hours, then the rest: 7:40 to 9:10 is 20 + 60 + 10.', 'Ej līdz nākamajai pilnajai stundai, tad pilnas stundas un atlikumu: no 7:40 līdz 9:10 ir 20 + 60 + 10.', 'Дойди до полного часа, потом целые часы и остаток: от 7:40 до 9:10 это 20 + 60 + 10.'),
      T('From 9:50 to 12:50 is 180 minutes, then 35 more: 180 + 35 = 215.', 'No 9:50 līdz 12:50 ir 180 minūtes, tad vēl 35: 180 + 35 = 215.', 'От 9:50 до 12:50 прошло 180 минут, потом ещё 35: 180 + 35 = 215.'), 4),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [price, off] = [[2400, 25], [1600, 15], [3500, 20], [4800, 30]][k], saved = price * off / 100, pay = price - saved;
      return task(money('discount', [['book', price]], near(pay, 100, i).map(c => c / 100), { discount: off }),
        (k % 2 ? T(`The bookshop takes ${off}% off a box set of stories. What does it cost now?`, `Grāmatnīca stāstu komplektam dod ${off}% atlaidi. Cik tas maksā tagad?`, `Книжный магазин даёт скидку ${off}% на набор книг. Сколько он стоит теперь?`) : T(`A big book for the corner has ${off}% off. What is the new price?`, `Lielai grāmatai stūrītim ir ${off}% atlaide. Kāda ir jaunā cena?`, `На большую книгу для уголка скидка ${off}%. Какова новая цена?`)), null,
        T(`${off}% of ${eur(price).en} is ${eur(saved).en}, so the price is ${eur(pay).en}.`, `${off}% no ${eur(price).lv} ir ${eur(saved).lv}, tātad cena ir ${eur(pay).lv}.`, `${off}% от ${eur(price).ru} — это ${eur(saved).ru}, значит, цена ${eur(pay).ru}.`), 2);
    }
    if (i % 3 === 1) {
      const values = [[12, 16, 20], [18, 20, 28], [10, 24, 26], [22, 14, 18]][k], total = values.reduce((a, b) => a + b), mean = total / 3;
      return task(bars('mean', values, near(mean, 2, i), { step: 2, title: T('Cats visiting', 'Kaķu apmeklējumi', 'Коты-посетители'), labels: DAYS.slice(0, 3) }),
        (k % 2 ? T(`The chart shows how many cats visited the reading corner on three days. What is the mean per day?`, `Diagramma rāda, cik kaķu trīs dienās apmeklēja lasīšanas stūrīti. Cik vidēji dienā?`, `Диаграмма показывает, сколько котов приходило в уголок за три дня. Сколько в среднем за день?`) : T('Three days of library visitors are charted. What is the daily mean?', 'Diagrammā ir trīs dienu apmeklētāji. Kāds ir vidējais dienā?', 'На диаграмме посетители за три дня. Каково среднее за день?')), null,
        T(`${total} ÷ 3 = ${mean} cats.`, `${total} ÷ 3 = ${mean} ${lvCount(mean, 'kaķis', 'kaķi')}.`, `${total} ÷ 3 = ${mean} ${ruForm(mean, 'кот', 'кота', 'котов')}.`), 2);
    }
    const [w, h, d] = [[4, 2, 3], [6, 2, 5], [3, 4, 4], [5, 5, 2]][k], n = w * h * d;
    return task(block(w, h, d, near(n, w, i)),
      (k % 2 ? T(`Max builds a box for the corner out of unit cubes. How many cubes does it take?`, `Makss no vienības kubiem būvē kasti stūrītim. Cik kubu vajag?`, `Макс строит ящик для уголка из единичных кубиков. Сколько кубиков нужно?`) : T('A model book box is built from unit cubes. How many unit cubes?', 'Grāmatu kastes modelis salikts no vienības kubiem. Cik vienības kubu?', 'Модель коробки для книг сложена из единичных кубиков. Сколько в ней кубиков?')), null,
      T(`${w} × ${d} × ${h} = ${n}.`, `${w} × ${d} × ${h} = ${n}.`, `${w} × ${d} × ${h} = ${n}.`), 2);
  },
};

const party = {
  title: T('Plan a cat party', 'Izplāno kaķu ballīti', 'Спланируй кошачью вечеринку'),
  description: T('Run a party for a whole neighbourhood: replies, offers, rival plans and a tight timetable.', 'Sarīko ballīti visai apkaimei: atbildes, piedāvājumi, divi plāni un saspringts grafiks.', 'Устрой праздник для всего квартала: ответы, акции, два плана и плотный график.'),
  completion: T('The whole neighbourhood came, and your plan held to the last goodbye.', 'Ieradās visa apkaime, un tavs plāns izturēja līdz pēdējām atvadām.', 'Пришёл весь квартал, и твой план выдержал до последнего прощания.'),
  challenge: { title: T('The party budget', 'Ballītes budžets', 'Бюджет праздника'), description: T('The final bill, a second offer and how long the fun lasted.', 'Gala rēķins, otrs piedāvājums un jautrības ilgums.', 'Итоговый счёт, второе предложение и сколько длилось веселье.') },
  formats: ['', '', 'w', 'j', '', 'w', '', 'j', 'w', ''],
  review: [0],
  tasks: [
    task(bars('mean', [12, 20, 16, 24], [14, 16], { step: 2, title: T('Replies received', 'Saņemtās atbildes', 'Полученные ответы'), labels: DAYS }),
      T('Max counts the replies to the invitations over four days. What is the mean per day?', 'Makss skaita atbildes uz ielūgumiem četrās dienās. Cik vidēji pienāca dienā?', 'Макс считает ответы на приглашения за четыре дня. Сколько в среднем приходило за день?'),
      T('Add every value and divide by how many there are: 7, 9, 5 and 11 give 32 ÷ 4 = 8.', 'Saskaiti visas vērtības un dali ar to skaitu: 7, 9, 5 un 11 dod 32 ÷ 4 = 8.', 'Сложи все значения и раздели на их число: 7, 9, 5 и 11 дают 32 ÷ 4 = 8.'),
      T('(12 + 20 + 16 + 24) ÷ 4 = 72 ÷ 4 = 18 replies.', '(12 + 20 + 16 + 24) ÷ 4 = 72 ÷ 4 = 18 atbildes.', '(12 + 20 + 16 + 24) ÷ 4 = 72 ÷ 4 = 18 ответов.'), 2),
    task(money('discount', [['cupcake', 3600]], [9, 31], { discount: 25 }),
      T('Anna spots a giant party cupcake at 25% off. What does it cost now?', 'Anna ierauga milzu svētku kēksu ar 25% atlaidi. Cik tas maksā tagad?', 'Анна замечает огромный праздничный кекс со скидкой 25%. Сколько он стоит теперь?'),
      T('25% is a quarter: a €60 tent loses €15 and costs €45.', '25% ir ceturtdaļa: 60 € telts kļūst par 15 € lētāka un maksā 45 €.', '25% это четверть: палатка за 60 € дешевеет на 15 € и стоит 45 €.'),
      T('A quarter of €36 is €9, and €36 − €9 = €27.', 'Ceturtdaļa no 36 € ir 9 €, un 36 € − 9 € = 27 €.', 'Четверть от 36 € — это 9 €, а 36 € − 9 € = 27 €.'), 2),
    task(bars('missing', [45, 30, 50, 25], [100, 75], { step: 5, index: 2, title: T('Guests by street', 'Viesi pa ielām', 'Гости по улицам'), labels: ['A', 'B', 'C', 'D'].map(x => T(x, x, x)) }),
      T('Anna expects 150 cats from four streets. How many come from the hidden street?', 'Anna gaida 150 kaķus no četrām ielām. Cik nāks no paslēptās ielas?', 'Анна ждёт 150 котов с четырёх улиц. Сколько придёт со скрытой улицы?'),
      T('Add what you can see and subtract it from the total: 80 with 20, 35 and 10 shown leaves 15.', 'Saskaiti redzamo un atņem no kopsummas: kopā 80, redzami 20, 35 un 10, paliek 15.', 'Сложи то, что видно, и вычти из общего: всего 80, видно 20, 35 и 10, остаётся 15.'),
      T('150 − (45 + 30 + 25) = 150 − 100 = 50 cats.', '150 − (45 + 30 + 25) = 150 − 100 = 50 kaķi.', '150 − (45 + 30 + 25) = 150 − 100 = 50 котов.'), 3),
    task(portions('containers', 'ml', 3400, 450, 'bottle', [6, 7]),
      T('Max has 3400 ml of punch and 450 ml bottles. How many bottles does Max need?', 'Maksam ir 3400 ml punša un 450 ml pudeles. Cik pudeļu viņam vajag?', 'У Макса 3400 мл пунша и бутылки по 450 мл. Сколько бутылок ему нужно?'),
      T('Check the leftover after the last full bottle: 1300 ml in 400 ml bottles fills 3, leaves 100, so 4.', 'Pārbaudi atlikumu pēc pēdējās pilnās pudeles: 1300 ml pa 400 ml piepilda 3, paliek 100, tātad 4.', 'Проверь остаток после последней полной бутылки: 1300 мл по 400 мл — это 3 полных и 100, значит, 4.'),
      T('7 bottles hold 3150 ml. The last 250 ml needs another bottle: 8.', '7 pudelēs ietilpst 3150 ml. Pēdējiem 250 ml vajag vēl vienu pudeli: 8.', 'В 7 бутылках 3150 мл. Последним 250 мл нужна ещё бутылка: 8.'), 3),
    task(bars('difference', [80, 120], [30, 200], { step: 10, title: T('Two cake plans in euros', 'Divi kūkas plāni, eiro', 'Два плана торта, евро'), labels: [T('Home', 'Mājās', 'Дома'), T('Shop', 'Veikalā', 'Лавка')] }),
      T('Anna compares baking at home with ordering from a shop. How many euros does the cheaper plan save?', 'Anna salīdzina cepšanu mājās ar pasūtīšanu veikalā. Cik eiro ietaupa lētākais plāns?', 'Анна сравнивает выпечку дома и заказ в лавке. Сколько евро экономит более дешёвый план?'),
      T('Read both costs from the scale and subtract: plans of 150 and 90 differ by 60.', 'Nolasi abas izmaksas pēc skalas un atņem: plāni par 150 un 90 atšķiras par 60.', 'Прочитай обе стоимости по шкале и вычти: планы за 150 и 90 отличаются на 60.'),
      T('The shop plan is €120 and the home plan €80: €120 − €80 = €40.', 'Veikala plāns maksā 120 €, mājas plāns 80 €: 120 € − 80 € = 40 €.', 'План с лавкой стоит 120 €, домашний 80 €: 120 € − 80 € = 40 €.'), 3),
    task(start(t(17, 5), 135, [t(15, 10), t(14, 30)]),
      T('The clock marks when guests arrive. Setting up takes 135 minutes. When must you start?', 'Pulkstenis rāda, cikos ierodas viesi. Sagatavošana ilgst 135 minūtes. Cikos jāsāk?', 'На часах время прихода гостей. Подготовка длится 135 минут. Когда начинать?'),
      T('Turn a long duration into hours first: 200 minutes is 3 h 20 min. Then step back.', 'Vispirms pārvērt ilgumu stundās: 200 minūtes ir 3 h 20 min. Tad ej atpakaļ.', 'Сначала переведи длительность в часы: 200 минут это 3 ч 20 мин. Потом считай назад.'),
      T('135 minutes is 2 h 15 min. 17:05 − 2 h = 15:05, then 15 min back: 14:50.', '135 minūtes ir 2 h 15 min. 17:05 − 2 h = 15:05, tad 15 min atpakaļ: 14:50.', '135 минут это 2 ч 15 мин. 17:05 − 2 ч = 15:05, потом на 15 мин назад: 14:50.'), 3),
    task(block(6, 4, 3, [13, 54]),
      T('Anna plans the gift tower with a model made of unit cubes. How many unit cubes are in it?', 'Anna dāvanu torni vispirms saliek no vienības kubiem. Cik vienības kubu ir modelī?', 'Анна сначала собирает модель башни подарков из единичных кубиков. Сколько единичных кубиков в модели?'),
      T('Find the floor layer first, then multiply by the height: 5 by 2 cubes stacked 3 high make 30.', 'Vispirms atrodi apakšējo slāni, tad reizini ar augstumu: pamats 5 reiz 2 un 3 slāņi dod 30.', 'Сначала найди нижний слой, потом умножь на высоту: основание 5 на 2 и 3 слоя дают 30.'),
      T('The floor layer holds 6 × 3 = 18 cubes, and 4 layers make 72.', 'Apakšējā slānī ir 6 × 3 = 18 kubi, un 4 slāņos 72.', 'В нижнем слое 6 × 3 = 18 кубиков, а в 4 слоях 72.'), 3),
    task(money('change', [['cupcake', 150, 24], ['balloon', 40, 30]], [52, 40.8], { paid: 10000, discount: 15 }),
      T('Anna buys 24 cupcakes and 30 balloons with 15% off and pays €100. What change?', 'Anna pērk 24 kēksiņus un 30 balonus ar 15% atlaidi un iedod 100 €. Cik atlikumā?', 'Анна берёт 24 кекса и 30 шариков со скидкой 15% и даёт 100 €. Какая сдача?'),
      T('One step at a time: total, discount, change. 10% off €70 gives €63, leaving €37 from €100.', 'Soli pa solim: kopsumma, atlaide, atlikums. 10% atlaide no 70 € dod 63 €, no 100 € paliek 37 €.', 'Шаг за шагом: сумма, скидка, сдача. Скидка 10% с 70 € даёт 63 €, и от 100 € остаётся 37 €.'),
      T(`€36 + €12 = €48. Less 15% that is ${eur(4080).en}, and €100 − ${eur(4080).en} = ${eur(5920).en}.`, `36 € + 12 € = 48 €. Ar 15% atlaidi tas ir ${eur(4080).lv}, un 100 € − ${eur(4080).lv} = ${eur(5920).lv}.`, `36 € + 12 € = 48 €. Со скидкой 15% это ${eur(4080).ru}, а 100 € − ${eur(4080).ru} = ${eur(5920).ru}.`), 4),
    task(money('total', [['cupcake', 150, 18], ['balloon', 35, 24]], [35.4, 31.4], { discount: 10 }),
      T('Max asks a second shop for 18 cupcakes and 24 balloons at 10% off. What does this plan cost?', 'Makss otrā veikalā jautā par 18 kēksiņiem un 24 baloniem ar 10% atlaidi. Cik maksā šis plāns?', 'Макс спрашивает в другой лавке про 18 кексов и 24 шарика со скидкой 10%. Сколько стоит этот план?'),
      T('Find the full total, then take one tenth away: a €42 order with 10% off costs €37.80.', 'Atrodi pilno summu un atņem desmitdaļu: 42 € pasūtījums ar 10% atlaidi maksā 37,80 €.', 'Найди полную сумму и вычти десятую часть: заказ на 42 € со скидкой 10% стоит 37,80 €.'),
      T(`€27 + ${eur(840).en} = ${eur(3540).en}. Taking off 10% leaves ${eur(3186).en}.`, `27 € + ${eur(840).lv} = ${eur(3540).lv}. Atņemot 10%, paliek ${eur(3186).lv}.`, `27 € + ${eur(840).ru} = ${eur(3540).ru}. Если вычесть 10%, останется ${eur(3186).ru}.`), 4),
    task(minutesBetween(t(16, 40), t(19, 55), [215, 235]),
      T('How many minutes does the party run from the first guest to the last goodbye?', 'Cik minūšu ilgst ballīte no pirmā viesa līdz pēdējām atvadām?', 'Сколько минут длится праздник от первого гостя до последнего прощания?'),
      T('Jump whole hours from the start, then add what is left: 2:10 to 4:35 is 120 + 25.', 'No sākuma lec pa pilnām stundām un pieskaiti atlikumu: no 2:10 līdz 4:35 ir 120 + 25.', 'От начала прыгай по целым часам и добавь остаток: от 2:10 до 4:35 это 120 + 25.'),
      T('From 16:40 to 19:40 is 180 minutes, plus 15 makes 195.', 'No 16:40 līdz 19:40 ir 180 minūtes, plus 15 ir 195.', 'От 16:40 до 19:40 прошло 180 минут, плюс 15 будет 195.'), 4),
  ],
  daily(i) {
    const k = Math.floor(i / 3);
    if (i % 3 === 0) {
      const [a, x, b, y, off] = [[6, 200, 10, 30, 10], [8, 150, 20, 40, 25], [5, 240, 15, 40, 20], [10, 180, 12, 50, 15]][k];
      const full = a * x + b * y, pay = full * (100 - off) / 100;
      return task(money('total', [['cupcake', x, a], ['balloon', y, b]], near(pay, 100, i).map(c => c / 100), { discount: off }),
        (k % 2 ? T(`The shop gives ${off}% off Minka's order of cupcakes and balloons. How much does she pay?`, `Veikals Minkas kēksiņu un balonu pasūtījumam dod ${off}% atlaidi. Cik viņa samaksā?`, `Магазин даёт скидку ${off}% на заказ Минки: кексы и шарики. Сколько она заплатит?`) : T(`A party order of cupcakes and balloons has ${off}% off. What is the price?`, `Ballītes kēksiņu un balonu pasūtījumam ir ${off}% atlaide. Kāda ir cena?`, `На заказ кексов и шариков скидка ${off}%. Какова цена?`)), null,
        T(`The full price is ${eur(full).en}; with ${off}% off it is ${eur(pay).en}.`, `Pilnā cena ir ${eur(full).lv}; ar ${off}% atlaidi tā ir ${eur(pay).lv}.`, `Полная цена ${eur(full).ru}; со скидкой ${off}% это ${eur(pay).ru}.`), 3);
    }
    if (i % 3 === 1) {
      const [values, index] = [[[35, 20, 45, 30], 0], [[50, 25, 15, 40], 1], [[30, 55, 40, 35], 2], [[45, 35, 20, 60], 3]][k];
      const total = values.reduce((a, b) => a + b), hidden = values[index], seen = total - hidden;
      return task(bars('missing', values, near(hidden, 5, i), { step: 5, index, title: T('Guests by street', 'Viesi pa ielām', 'Гости по улицам'), labels: ['A', 'B', 'C', 'D'].map(x => T(x, x, x)) }),
        (k % 2 ? T(`${total} guests are coming from four streets. One street is hidden. How many guests live there?`, `No četrām ielām nāk ${total} viesi. Viena iela ir paslēpta. Cik viesu dzīvo tur?`, `С четырёх улиц придут ${total} гостей. Одна улица скрыта. Сколько гостей живёт на ней?`) : T(`${total} cats are invited from four streets. How many live on the hidden one?`, `Uzaicināti ${total} kaķi no četrām ielām. Cik dzīvo paslēptajā?`, `Приглашено ${total} котов с четырёх улиц. Сколько живёт на скрытой?`)), null,
        T(`${total} − ${seen} = ${hidden}.`, `${total} − ${seen} = ${hidden}.`, `${total} − ${seen} = ${hidden}.`), 2);
    }
    const [amount, size] = [[2200, 300], [2900, 450], [1850, 250], [3300, 400]][k], n = Math.ceil(amount / size), full = n - 1;
    return task(portions('containers', 'ml', amount, size, 'bottle', near(n, 1, i)),
      (k % 2 ? T(`Anna pours ${amount} ml of punch into ${size} ml bottles. How many bottles does she need?`, `Anna lej ${amount} ml punša ${size} ml pudelēs. Cik pudeļu viņai vajag?`, `Анна разливает ${amount} мл пунша по бутылкам на ${size} мл. Сколько бутылок ей нужно?`) : T(`Party punch is bottled, ${size} ml in each. How many bottles are needed?`, `Svētku punšu lej pudelēs pa ${size} ml. Cik pudeļu vajag?`, `Праздничный пунш разливают по ${size} мл. Сколько нужно бутылок?`)), null,
      T(`${full} full bottles hold ${full * size} ml, so ${amount} ml needs ${n}.`, `Pilnās pudelēs (${full}) ietilpst ${full * size} ml, tāpēc ${amount} ml vajag ${n}.`, `Полных бутылок ${full}, в них ${full * size} мл, поэтому для ${amount} мл нужно ${n}.`), 2);
  },
};

export const HARD_PLANS = { picnic, 'reading-corner': reading, 'cat-party': party };
