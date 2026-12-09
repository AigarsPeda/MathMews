import { lvCount, ruForm } from './count-forms.mjs';
import { W, mc, pic, bal, claim, fix, machine, compare, swapped, times, parts, nine, tensTimes, places, family, hidden, yesNo, same } from './multiplication-makers.mjs';

/** Medium multiplication: arrays as a warm-up, harder facts, ×10 and tens, splitting, families, missing factors and stories. */
const id = slug => `medium-multiplication-${slug}`;
const J = { r: 'j' }, T = { r: 'w' }, TWO = { steps: 2 };

const split = (first, second, height, options) => ({ ...options, splitRectangle: { first, second, height } });

const HINT = {
  arrays: W('Count the rows and how many are in one row. Swapping the two numbers keeps the total, so pick the easier order.',
    'Saskaiti rindas un to, cik ir vienā rindā. Mainot skaitļus vietām, kopskaits nemainās, tāpēc izvēlies ērtāko secību.',
    'Посчитай ряды и сколько в одном ряду. Если поменять числа местами, результат не изменится, так что бери удобный порядок.'),
  facts: W('Split one number into easy parts, like five and some more, and add the two results. For nine groups, take ten groups and remove one.',
    'Sadali vienu skaitli ērtās daļās, piemēram, pieci un vēl daži, un saskaiti abus rezultātus. Deviņām grupām ņem desmit grupas un atņem vienu.',
    'Разбей одно число на удобные части, например, пять и ещё немного, и сложи оба результата. Для девяти групп возьми десять и убери одну.'),
  places: W('Times ten moves every digit one place up and adds a zero at the end. Times a hundred moves them two places.',
    'Reizinot ar desmit, visi cipari pārbīdās par vienu vietu augstāk un beigās parādās nulle. Reizinot ar simtu, tie pārbīdās par divām vietām.',
    'При умножении на десять каждая цифра сдвигается на разряд влево, а в конце появляется ноль. При умножении на сто сдвиг — на два разряда.'),
  tens: W('Count in tens. Multiply by the number of tens, then turn that many tens back into a number.',
    'Skaiti desmitos. Reizini ar desmitu skaitu un tad pārvērt iegūtos desmitus atpakaļ skaitlī.',
    'Считай десятками. Умножь на число десятков, а потом снова преврати десятки в число.'),
  split: W('Split the two-digit number into tens and ones. Multiply each part, then add the two results.',
    'Sadali divciparu skaitli desmitos un vienos. Sareizini katru daļu un saskaiti abus rezultātus.',
    'Разбей двузначное число на десятки и единицы. Умножь каждую часть и сложи результаты.'),
  family: W('A fact family uses the same three numbers. Multiply the two smaller ones to get the biggest. Divide the biggest by one of them to get the other.',
    'Reizināšana un dalīšana te izmanto tos pašus trīs skaitļus. Sareizini abus mazākos, un iegūsi lielāko. Izdali lielāko ar vienu no tiem, un iegūsi otru.',
    'Умножение и деление здесь связаны одними и теми же тремя числами. Перемножь два меньших и получишь самое большое. Раздели его на одно из них и получишь другое.'),
  missing: W('Ask which number times the known factor gives the total. Dividing the total by the known factor finds it.',
    'Jautā, kurš skaitlis, reizināts ar zināmo reizinātāju, dod reizinājumu. To atrod, reizinājumu dalot ar zināmo reizinātāju.',
    'Спроси, какое число, умноженное на известный множитель, даёт произведение. Его находят делением.'),
  ratio: W('Find how many times the group of bottles repeats. Multiply the litres by the same number.',
    'Noskaidro, cik reižu atkārtojas pudeļu grupa. Sareizini litrus ar to pašu skaitli.',
    'Узнай, сколько раз повторяется группа бутылок. Умножь литры на то же число.'),
  steps: W('Do one step at a time. First find what all the full packs hold, then add or take away the rest. Round to check the size of the answer.',
    'Risini pa vienam solim. Vispirms atrodi, cik ir visās pilnajās paciņās, tad pieskaiti vai atņem pārējo. Noapaļo, lai pārbaudītu atbildes lielumu.',
    'Решай по шагам. Сначала найди, сколько во всех полных упаковках, потом прибавь или вычти остальное. Округли, чтобы проверить ответ.'),
  review: W('Work the calculation out yourself before you trust a line. Split big numbers into easy parts.',
    'Pirms uzticies rindai, izrēķini pats. Lielus skaitļus sadali ērtās daļās.',
    'Сначала посчитай сам, а потом верь строке. Большие числа разбивай на удобные части.'),
};

const eq = (a, b) => same(`${a} × ${b} = ${a * b}.`);
const near = (a, b) => { const r = a * b; return [r, r + a, r - b === r + a ? r + 1 : r - b]; };
const product = (a, b, o, exp = eq(a, b), list = near(a, b)) => mc(W(`What is ${a} × ${b}?`, `Cik ir ${a} × ${b}?`, `Сколько будет ${a} × ${b}?`), list, exp, o);
const known = (a, b, o) => mc(W(`What is ${b} × ${a}? It is the same as ${a} × ${b}.`, `Cik ir ${b} × ${a}? Tas pats, kas ${a} × ${b}.`, `Сколько будет ${b} × ${a}? Столько же, сколько ${a} × ${b}.`),
  [a * b, a * b + a, a * b - b], swapped(a, b), o);
const swapBal = (a, b, o) => bal(`${b} × ?`, a * b, [a, a + 1, a - 1],
  W(`Which number makes ${b} × ? = ${a * b}?`, `Kurš skaitlis der: ${b} × ? = ${a * b}?`, `Какое число подходит: ${b} × ? = ${a * b}?`), swapped(a, b), o);
const gap = (a, b, o) => bal(`? × ${a}`, a * b, [b, b + 1, b - 1],
  W(`How many groups of ${a} make ${a * b}?`, `Cik grupu pa ${a} veido ${a * b}?`, `Сколько групп по ${a} дают ${a * b}?`), hidden(a, a * b), o);
const gapRight = (a, b, o) => bal(`${a} × ?`, a * b, [b, b + 1, b - 1],
  W(`Which number is missing: ${a} × ? = ${a * b}?`, `Kāds skaitlis trūkst: ${a} × ? = ${a * b}?`, `Какое число пропущено: ${a} × ? = ${a * b}?`), hidden(a, a * b), o);
const annaSays = (a, b, claimed, o, exp = yesNo(claimed === a * b, a, b, claimed)) => claim(`${a} × ${b} = ${claimed}`, claimed === a * b,
  W(`Anna says ${a} × ${b} is ${claimed}. Is Anna right?`, `Anna saka, ka ${a} × ${b} ir ${claimed}. Vai tā ir taisnība?`, `Анна говорит, что ${a} × ${b} = ${claimed}. Это правда?`), exp, o);
const minkaFix = (a, b, wrong, others, o, exp = eq(a, b)) => fix(`${a} × ${b} = ${wrong}`, [`${a} × ${b} = ${a * b}`, ...others.map(n => `${a} × ${b} = ${n}`)],
  W(`Minka made a mistake in ${a} × ${b}. Which line is right?`, `Minka kļūdījās, rēķinot ${a} × ${b}. Kura rinda ir pareiza?`, `Минка ошиблась в ${a} × ${b}. Какая строка верна?`), exp, o);
const rule = (input, output, list, o) => {
  const sum = `${input} ${list[0][0]} ${list[0].slice(1)} = ${output}.`;
  return machine(input, output, list, W(`Which rule turns ${input} into ${output}?`, `Kāds likums pārvērš ${input} par ${output}?`, `Какое правило превращает ${input} в ${output}?`),
    W(`Check the rule on the number that goes in. ${sum}`, `Pārbaudi likumu ar ielikto skaitli. ${sum}`, `Проверь правило на числе, которое входит. ${sum}`), o);
};
const divide = (a, b, o) => mc(W(`What is ${a * b} ÷ ${a}? Think: ${a} × ? = ${a * b}.`, `Cik ir ${a * b} ÷ ${a}? Kas der: ${a} × ? = ${a * b}?`, `Сколько будет ${a * b} ÷ ${a}? Что подходит: ${a} × ? = ${a * b}?`),
  [b, b + 1, b === a ? b - 1 : a], family(a, b), o);

// ---------- stories ----------
const lvN = (n, one, many) => `${n} ${lvCount(n, one, many)}`;
const ruN = (n, one, few, many) => `${n} ${ruForm(n, one, few, many)}`;
const array = (rows, columns, object, q, exp, o) => pic(q, rows, columns, object, near(rows, columns), exp, o);
const story = (answer, wrong, q, exp, o) => mc(q, [answer, ...wrong], exp, o);
const packs = (a, b, o) => story(a * b, [a * b + a, a + b],
  W(`${a} packs hold ${b} pencils each. How many pencils?`, `Ir ${lvN(a, 'paciņa', 'paciņas')} pa ${lvN(b, 'zīmulim', 'zīmuļiem')}. Cik zīmuļu kopā?`, `Есть ${ruN(a, 'пачка', 'пачки', 'пачек')} по ${ruN(b, 'карандашу', 'карандаша', 'карандашей')}. Сколько всего карандашей?`), times(a, b), o);
const cinema = (a, b, o) => story(a * b, [a * b - a, a + b],
  W(`A cinema has ${a} rows of ${b} seats. How many seats?`, `Kinozālē ir ${lvN(a, 'rinda', 'rindas')} pa ${lvN(b, 'vietai', 'vietām')}. Cik vietu kopā?`, `В зале ${ruN(a, 'ряд', 'ряда', 'рядов')} по ${ruN(b, 'месту', 'места', 'мест')}. Сколько всего мест?`), times(a, b), o);

/** Each card's own sentence: lesson slug → slot → [en, lv, ru]. Slots follow the path: practice 0-3, boss 4-6, stretch 7, extra 8-9. */
const SAY = {
  arrays: {
    0: ['Max sets up 3 rows of 4 chairs. How many chairs?', 'Makss saliek 3 rindas pa 4 krēsliem. Cik krēslu?', 'Макс ставит 3 ряда по 4 стула. Сколько всего стульев?'],
    3: ['Max looks at Anna’s pots from the side and sees 4 rows of 6. How many pots?', 'Makss Annas podus redz no sāniem kā 4 rindas pa 6. Cik podu?', 'Макс смотрит на горшки Анны сбоку и видит 4 ряда по 6. Сколько горшков?'],
    6: ['Max counts 8 rows of 5 parking spaces. How many spaces?', 'Makss stāvvietā saskaita 8 rindas pa 5 vietām. Cik vietu?', 'Макс насчитал на парковке 8 рядов по 5 мест. Сколько всего мест?'],
    8: ['The cat’s wall has 5 rows of 6 stars. How many stars?', 'Uz kaķa sienas ir 5 rindas pa 6 zvaigznēm. Cik zvaigžņu?', 'На стене у кота 5 рядов по 6 звёзд. Сколько всего звёзд?'],
    9: ['Anna needs 4 × ? = 32. Which number fits?', 'Annai vajag 4 × ? = 32. Kurš skaitlis der?', 'Анне нужно 4 × ? = 32. Какое число подходит?'],
  },
  facts: {
    0: ['Anna starts a quilt with 5 rows of 6 stars. How many?', 'Anna sāk šūt segu ar 5 rindām pa 6 zvaigznēm. Cik to ir?', 'Анна начинает узор на одеяле: 5 рядов по 6 звёзд. Сколько звёзд?'],
    2: ['Max has forgotten 8 × 7. What is the answer?', 'Makss ir aizmirsis, cik ir 8 × 7. Kāda ir atbilde?', 'Макс забыл, сколько будет 8 × 7. Какой ответ?'],
    4: ['Max’s cinema has 7 rows of 9 seats. How many seats?', 'Maksa kinozālē ir 7 rindas pa 9 vietām. Cik vietu?', 'В кинозале Макса 7 рядов по 9 мест. Сколько всего мест?'],
    5: ['What is 8 × 4? The cat swaps it to 4 × 8.', 'Cik ir 8 × 4? Kaķis to samaina: 4 × 8.', 'Сколько будет 8 × 4? Кот меняет местами: 4 × 8.'],
    6: ['Anna worked out 7 × 8 as 56. Is she right?', 'Annai sanāca, ka 7 × 8 ir 56. Vai viņai ir taisnība?', 'У Анны получилось, что 7 × 8 = 56. Она права?'],
    7: ['Which gives Max more stickers, 7 × 8 or 6 × 9?', 'Kas Maksam dos vairāk uzlīmju: 7 × 8 vai 6 × 9?', 'Что даст Максу больше наклеек: 7 × 8 или 6 × 9?'],
    9: ['Help Anna out: what is 6 × 7?', 'Palīdzi Annai: cik ir 6 × 7?', 'Помоги Анне: сколько будет 6 × 7?'],
  },
  'explore-3': {
    0: ['The cat’s chess board has 8 rows of 8 squares. How many squares?', 'Kaķa šaha galdiņā ir 8 rindas pa 8 rūtiņām. Cik rūtiņu?', 'На шахматной доске кота 8 рядов по 8 клеток. Сколько всего клеток?'],
    1: ['One box holds 10 pens. How many pens are in Max’s 3 boxes?', 'Vienā kastē ir 10 pildspalvas. Cik pildspalvu ir Maksa 3 kastēs?', 'В одной коробке 10 ручек. Сколько ручек в 3 коробках Макса?'],
    3: ['Anna keys 6 × 100 into a calculator. What does she get?', 'Anna kalkulatorā ievada 6 × 100. Ko viņa iegūst?', 'Анна вводит в калькулятор 6 × 100. Что у неё получится?'],
    4: ['Max’s club prints 52 sheets of 100 tickets. How many tickets?', 'Maksa klubs nodrukā 52 lapas pa 100 biļetēm. Cik biļešu kopā?', 'Клуб Макса печатает 52 листа по 100 билетов. Сколько всего билетов?'],
    5: ['Anna wrote that 60 × 100 is 600. Is she right?', 'Anna uzrakstīja, ka 60 × 100 ir 600. Vai viņai ir taisnība?', 'Анна записала, что 60 × 100 = 600. Она права?'],
    6: ['The cat’s machine turns 70 into 700. Which rule is it using?', 'Kaķa mašīna pārvērš 70 par 700. Kāds ir tās likums?', 'Машина кота превращает 70 в 700. Какое у неё правило?'],
    8: ['Max makes 45 bundles of 10 cards for a card swap. How many cards?', 'Makss kartīšu apmaiņai sagatavo 45 saišķus pa 10 kartītēm. Cik kartīšu kopā?', 'Макс готовит для обмена 45 пачек по 10 карточек. Сколько всего карточек?'],
    9: ['Minka slipped on 35 × 100. Which answer is right?', 'Minka kļūdījās, reizinot 35 × 100. Kura atbilde ir pareiza?', 'Минка запуталась в 35 × 100. Какой ответ верный?'],
  },
  'explore-4': {
    0: ['Anna has 3 boxes of 20 crayons. How many crayons?', 'Annai ir 3 kastes pa 20 krītiņiem. Cik krītiņu?', 'У Анны 3 коробки по 20 мелков. Сколько всего мелков?'],
    1: ['Max wins 4 bags of 30 marbles. How many marbles?', 'Makss laimē 4 maisiņus pa 30 bumbiņām. Cik bumbiņu?', 'Макс выиграл 4 мешочка по 30 шариков. Сколько всего шариков?'],
    2: ['Max does 5 × 40 in his head. What does he get?', 'Makss galvā rēķina 5 × 40. Ko viņš iegūst?', 'Макс считает в уме 5 × 40. Что у него получается?'],
    3: ['Count in tens: how much is 6 × 70?', 'Skaiti desmitos: cik ir 6 × 70?', 'Считай десятками: сколько будет 6 × 70?'],
    4: ['The cat scores 38 points a game. How many points after 10 games?', 'Kaķis iegūst 38 punktus katrā spēlē. Cik punktu būs pēc 10 spēlēm?', 'Кот получает 38 очков за игру. Сколько очков будет за 10 игр?'],
    5: ['Max’s class trip needs 9 coaches with 50 seats each. How many seats?', 'Maksa klases ekskursijai vajag 9 autobusus pa 50 vietām. Cik vietu pavisam?', 'Для поездки класса Макса заказали 9 автобусов по 50 мест. Сколько всего мест?'],
    6: ['Anna counted in tens and got 7 × 80 = 560. Is that right?', 'Anna skaitīja desmitos un ieguva 7 × 80 = 560. Vai tas ir pareizi?', 'Анна считала десятками и получила 7 × 80 = 560. Это верно?'],
    7: ['Which of Minka’s piles is bigger, 4 × 70 or 5 × 60?', 'Kura Minkas kaudze ir lielāka: 4 × 70 vai 5 × 60?', 'Какая кучка Минки больше: 4 × 70 или 5 × 60?'],
    8: ['The cat caught a slip in 8 × 40. Which answer is right?', 'Kaķis pamanīja kļūdu reizinājumā 8 × 40. Kura atbilde ir pareiza?', 'Кот заметил ошибку в 8 × 40. Какой ответ верный?'],
    9: ['Anna saves for 3 weeks, 90 cents each week. How many cents?', 'Anna 3 nedēļas pēc kārtas sakrāj pa 90 centiem. Cik centu kopā?', 'Анна 3 недели подряд копит по 90 центов. Сколько всего центов?'],
  },
  'explore-5': {
  1: ['Anna splits 23 × 3 into tens and ones. What does she get?', 'Anna sadala 23 × 3 desmitos un vienos. Ko viņa iegūst?', 'Анна разбивает 23 × 3 на десятки и единицы. Что у неё получится?'],
    2: ['Max buys 4 packs of 23 stickers. How many stickers?', 'Makss nopērk 4 paciņas pa 23 uzlīmēm. Cik uzlīmju?', 'Макс купил 4 пачки по 23 наклейки. Сколько всего наклеек?'],
    3: ['Split it for the cat: what is 36 × 4?', 'Kaķis sadala pa daļām: cik ir 36 × 4?', 'Кот разбивает на части: сколько будет 36 × 4?'],
    4: ['Anna swims 65 metres 4 times. How far does she swim?', 'Anna nopeld 65 metrus 4 reizes. Cik tālu viņa nopeld?', 'Анна проплывает 65 метров 4 раза. Сколько всего метров?'],
    5: ['Max’s school sets out 6 rows of 50 chairs for the concert. How many chairs?', 'Maksa skola koncertam sarindo 6 rindas pa 50 krēsliem. Cik krēslu kopā?', 'Для концерта в школе Макса поставили 6 рядов по 50 стульев. Сколько всего стульев?'],
    6: ['Minka split up 38 × 5 and slipped. Which answer is right?', 'Minka sadalīja 38 × 5 un kļūdījās. Kura atbilde ir pareiza?', 'Минка разбила 38 × 5 на части и ошиблась. Какой ответ верный?'],
    8: ['Max packs 42 × 6 apples for the market. How many apples?', 'Makss tirgum iepako 42 × 6 ābolus. Cik to ir?', 'Макс упаковывает для рынка 42 × 6 яблок. Сколько это?'],
    9: ['The cat needs 7 × 60 beads. How many beads is that?', 'Kaķim vajag 7 × 60 pērlītes. Cik tas ir?', 'Коту нужно 7 × 60 бусин. Сколько это?'],
  },
  'explore-6': {
    0: ['Max lines a shelf with 4 rows of 6 toy mice. How many?', 'Makss plauktā saliek 4 rindas pa 6 rotaļu pelēm. Cik peļu?', 'Макс расставил на полке 4 ряда по 6 игрушечных мышек. Сколько мышек?'],
    2: ['What is 48 ÷ 6? Anna thinks: 6 × ? = 48.', 'Cik ir 48 ÷ 6? Anna domā: 6 × ? = 48.', 'Сколько будет 48 ÷ 6? Анна думает: 6 × ? = 48.'],
    3: ['What is 63 ÷ 7? Use the family: 7 × ? = 63.', 'Cik ir 63 ÷ 7? Izmanto saimi: 7 × ? = 63.', 'Сколько будет 63 ÷ 7? Вспомни семью: 7 × ? = 63.'],
    5: ['Max walks 32 metres 3 times. How far is that?', 'Makss noiet 32 metrus 3 reizes. Cik tālu viņš noiet?', 'Макс проходит 32 метра 3 раза. Сколько всего метров?'],
    9: ['Minka muddled up 8 × 6. Which answer is right?', 'Minka sajauca 8 × 6. Kura atbilde ir pareiza?', 'Минка напутала в 8 × 6. Какой ответ верный?'],
  },
  'explore-7': {
    1: ['The cat makes groups of 4 until it has 28. How many groups?', 'Kaķis veido grupas pa 4, līdz sanāk 28. Cik grupu?', 'Кот собирает группы по 4, пока не выйдет 28. Сколько групп?'],
    3: ['Max rubbed out a number: ? × 8 = 72. Which one?', 'Makss nodzēsa skaitli: ? × 8 = 72. Kuru?', 'Макс стёр число: ? × 8 = 72. Какое?'],
    5: ['Find Anna’s hidden factor: 12 × ? = 96.', 'Atrodi Annas paslēpto reizinātāju: 12 × ? = 96.', 'Найди множитель, который спрятала Анна: 12 × ? = 96.'],
    8: ['How many groups of 7 does Anna need to make 56?', 'Cik grupu pa 7 Annai vajag, lai būtu 56?', 'Сколько групп по 7 нужно Анне, чтобы получить 56?'],
  },
  'explore-8': {
    1: ['Max pours lemonade into 3 equal bottles, 2 litres in all. How many litres fill 6 bottles?', 'Makss ielej limonādi 3 vienādās pudelēs, kopā 2 litri. Cik litru ir 6 pudelēs?', 'Макс разливает лимонад по 3 одинаковым бутылкам, всего 2 литра. Сколько литров в 6 бутылках?'],
    2: ['The cat’s 2 equal bottles hold 5 litres. What do 6 such bottles hold?', 'Kaķa 2 vienādās pudelēs ir 5 litri. Cik litru ir 6 tādās pudelēs?', 'В 2 одинаковых бутылках кота 5 литров. Сколько литров в 6 таких бутылках?'],
    3: ['Anna fills 4 equal bottles using 3 litres. How much does she need for 8?', 'Anna 4 vienādās pudelēs ielej 3 litrus. Cik litru vajag 8 pudelēm?', 'В 4 одинаковые бутылки Анна налила 3 литра. Сколько литров нужно на 8 бутылок?'],
    4: ['For a party, 3 equal bottles of juice hold 4 litres. How many litres are in 9 bottles?', 'Ballītei 3 vienādās sulas pudelēs ir 4 litri. Cik litru ir 9 pudelēs?', 'Для праздника в 3 одинаковых бутылках сока 4 литра. Сколько литров в 9 бутылках?'],
    5: ['At the picnic, 2 equal bottles hold 7 litres. How many litres are in 4 bottles?', 'Piknikā 2 vienādās pudelēs ir 7 litri. Cik litru ir 4 pudelēs?', 'На пикнике в 2 одинаковых бутылках 7 литров. Сколько литров в 4 бутылках?'],
    6: ['Max buys water for the team: 5 equal bottles hold 2 litres. How much do 15 bottles hold?', 'Makss komandai pērk ūdeni: 5 vienādās pudelēs ir 2 litri. Cik litru ir 15 pudelēs?', 'Макс покупает воду для команды: в 5 одинаковых бутылках 2 литра. Сколько литров в 15 бутылках?'],
    7: ['At the shop, 3 equal bottles hold 5 litres. How many litres are in 12 bottles?', 'Veikalā 3 vienādās pudelēs kopā ir 5 litri. Cik litru ir 12 pudelēs?', 'В магазине в 3 одинаковых бутылках 5 литров. Сколько литров в 12 бутылках?'],
    8: ['Anna’s 4 equal bottles hold 5 litres together. How many litres do 12 bottles hold?', 'Annas 4 vienādās pudelēs kopā ir 5 litri. Cik litru ir 12 pudelēs?', 'В 4 одинаковых бутылках Анны вместе 5 литров. Сколько литров в 12 бутылках?'],
  },
  'explore-9': {
    0: ['Anna buys 4 packs of 6 yoghurts. How many yoghurts?', 'Anna nopērk 4 paciņas pa 6 jogurtiem. Cik jogurtu?', 'Анна купила 4 упаковки по 6 йогуртов. Сколько всего йогуртов?'],
    5: ['Max’s family stall has 7 crates of 30 apples and sells 45. How many remain?', 'Maksa ģimenes tirgus galdā ir 7 kastes pa 30 āboliem, un 45 pārdod. Cik paliek?', 'На прилавке семьи Макса 7 ящиков по 30 яблок. Продали 45. Сколько осталось?'],
    6: ['Estimate first: can Anna’s 6 × 39 = 624 be right?', 'Anna raksta: 6 × 39 = 624. Novērtē: vai tā var būt?', 'Анна пишет 6 × 39 = 624. Прикинь: может ли так быть?'],
    7: ['Max has 8 books of 49 pages each. About how many pages is that?', 'Maksam ir 8 grāmatas pa 49 lappusēm. Cik aptuveni ir lappušu?', 'У Макса 8 книг по 49 страниц. Сколько примерно всего страниц?'],
    8: ['Minka rushed 5 × 49 and missed. Which answer is right?', 'Minka steidzās ar 5 × 49 un kļūdījās. Kura atbilde ir pareiza?', 'Минка поспешила с 5 × 49 и ошиблась. Какой ответ верный?'],
    9: ['Max’s drama club orders 8 packs of 12 balloons for the show. How many balloons?', 'Maksa teātra pulciņš izrādei pasūta 8 paciņas pa 12 baloniem. Cik balonu kopā?', 'Театральный кружок Макса заказал для спектакля 8 упаковок по 12 шаров. Сколько всего шаров?'],
  },
  'explore-10': {
    0: ['Warm up with the cat: what is 7 × 8?', 'Iesildies kopā ar kaķi: cik ir 7 × 8?', 'Разомнись вместе с котом: сколько будет 7 × 8?'],
    1: ['Check Minka’s work on 4 × 30. Which answer is right?', 'Pārbaudi Minkas darbu ar 4 × 30. Kura atbilde ir pareiza?', 'Проверь, как Минка считала 4 × 30. Какой ответ верный?'],
    2: ['Minka’s 6 × 24 does not add up. Which answer is right?', 'Minkai 6 × 24 nesanāca. Kura atbilde ir pareiza?', 'У Минки 6 × 24 не сошлось. Какой ответ верный?'],
    3: ['Anna loads 9 vans with 25 boxes each. How many boxes?', 'Anna iekrauj 9 furgonos pa 25 kastēm. Cik kastu pavisam?', 'Анна грузит в 9 фургонов по 25 коробок. Сколько всего коробок?'],
    4: ['The football stand has 6 rows of 58 seats. About how many seats is that?', 'Futbola tribīnē ir 6 rindas pa 58 vietām. Cik aptuveni ir vietu?', 'На футбольной трибуне 6 рядов по 58 мест. Сколько там примерно мест?'],
    5: ['The cat spotted a slip in 53 × 7. Which answer is right?', 'Kaķis pamanīja kļūdu reizinājumā 53 × 7. Kura atbilde ir pareiza?', 'Кот заметил ошибку в 53 × 7. Какой ответ верный?'],
    8: ['How many groups of 9 will give Max 72?', 'Cik grupu pa 9 Maksam dos 72?', 'Сколько групп по 9 дадут Максу 72?'],
    9: ['Minka’s machine turns 25 into 250. Which rule is it using?', 'Minkas mašīna pārvērš 25 par 250. Kāds ir tās likums?', 'Машина Минки превращает 25 в 250. Какое у неё правило?'],
  },
};
export const MEDIUM_MULTIPLICATION_SAY = Object.fromEntries(Object.entries(SAY).map(([slug, lines]) => [id(slug), lines]));

export const MEDIUM_MULTIPLICATION = {
  [id('arrays')]: {
    title: W('Swap rows and columns', 'Samaini rindas un kolonnas', 'Меняй ряды и столбцы'),
    description: W('Warm up with arrays and see that 6 × 4 and 4 × 6 give the same total.', 'Iesildies ar rindām un redzi, ka 6 × 4 un 4 × 6 dod vienu un to pašu.', 'Разомнись на рядах: 6 × 4 и 4 × 6 дают одно и то же.'),
    challenge: { title: W('Seven by three', 'Septiņi reiz trīs', 'Семь на три'), description: W('Use a swapped fact to find a hidden number before time runs out.', 'Lieto samainītu reizinājumu un atrodi paslēpto skaitli, pirms beidzas laiks.', 'Переставь множители и найди скрытое число, пока не вышло время.') },
    hint: HINT.arrays,
    practice: [
      array(3, 4, 'chair', W('A hall has 3 rows of 4 chairs. How many chairs?', 'Zālē ir 3 rindas pa 4 krēsliem. Cik krēslu kopā?', 'В зале 3 ряда по 4 стула. Сколько всего стульев?'), times(3, 4)),
      array(4, 3, 'chair', W('The chairs now stand in 4 rows of 3. How many chairs are there?', 'Krēsli tagad stāv 4 rindās pa 3. Cik krēslu ir kopā?', 'Стулья теперь стоят в 4 ряда по 3. Сколько всего стульев?'), swapped(4, 3), J),
      array(6, 4, 'plant', W('Anna sets out 6 rows of 4 flower pots. How many pots?', 'Anna noliek 6 rindas pa 4 puķu podiem. Cik podu kopā?', 'Анна ставит 6 рядов по 4 горшка с цветами. Сколько всего горшков?'), times(6, 4)),
      array(4, 6, 'plant', W('Max sees the same pots as 4 rows of 6. How many pots?', 'Makss tos pašus podus redz kā 4 rindas pa 6. Cik podu?', 'Макс видит те же горшки как 4 ряда по 6. Сколько горшков?'), swapped(4, 6), T),
    ],
    stretch: swapBal(7, 3, {}),
    boss: [
      annaSays(2, 9, 18, { rep: 'symbols' }, W('Yes. 9 × 2 = 18, and swapping keeps the total. 2 × 9 = 18.', 'Jā. 9 × 2 = 18, un, mainot vietām, kopskaits nemainās. 2 × 9 = 18.', 'Да. 9 × 2 = 18, а при перестановке результат тот же. 2 × 9 = 18.')),
      story(70, [17, 60], W('A shelf holds 10 rows of 7 jars. How many jars?', 'Plauktā ir 10 rindas pa 7 burkām. Cik burku kopā?', 'На полке 10 рядов по 7 банок. Сколько всего банок?'), times(10, 7)),
      story(40, [13, 45], W('A car park has 8 rows of 5 spaces. How many spaces?', 'Stāvvietā ir 8 rindas pa 5 vietām. Cik vietu kopā?', 'На парковке 8 рядов по 5 мест. Сколько всего мест?'), times(8, 5)),
    ],
    extra: [array(5, 6, 'star', W('5 rows of 6 stars hang on a wall. How many stars?', 'Pie sienas ir 5 rindas pa 6 zvaigznēm. Cik zvaigžņu?', 'На стене 5 рядов по 6 звёзд. Сколько всего звёзд?'), times(5, 6), J), swapBal(8, 4, {})],
  },
  [id('facts')]: {
    title: W('Facts for 6 to 9', 'Reizinājumi ar 6 līdz 9', 'Таблица на 6–9'),
    description: W('Build harder facts from ones you know, like 7 × 6 from 5 × 6 and 2 × 6.', 'Veido grūtākus reizinājumus no zināmiem, piemēram, 7 × 6 no 5 × 6 un 2 × 6.', 'Собирай трудные примеры из знакомых: 7 × 6 из 5 × 6 и 2 × 6.'),
    challenge: { title: W('Which product wins?', 'Kurš reizinājums lielāks?', 'Где больше?'), description: W('Compare two close facts before time runs out.', 'Salīdzini divus tuvus reizinājumus, pirms beidzas laiks.', 'Сравни два близких примера, пока не вышло время.') },
    hint: HINT.facts,
    practice: [
      array(5, 6, 'star', W('Start with 5 rows of 6 stars. How many stars?', 'Sāc ar 5 rindām pa 6 zvaigznēm. Cik zvaigžņu?', 'Начни с 5 рядов по 6 звёзд. Сколько звёзд?'), times(5, 6)),
      array(7, 6, 'star', W('The quilt has 5 rows of 6 stars and 2 more rows. How many stars?', 'Segai ir 5 rindas pa 6 zvaigznēm un vēl 2 rindas. Cik zvaigžņu?', 'На одеяле 5 рядов по 6 звёзд и ещё 2 ряда. Сколько всего звёзд?'), parts(7, 6, 5), J),
      product(8, 7, split(5, 3, 7), parts(8, 7, 5), [56, 48, 63]),
      mc(W('What is 9 × 6? Take ten sixes and remove one six.', 'Cik ir 9 × 6? Ņem desmit sešiniekus un atņem vienu.', 'Сколько будет 9 × 6? Возьми десять шестёрок и убери одну.'), [54, 56, 45], nine(6), split(10, -1, 6, T)),
    ],
    stretch: compare('7 × 8', '6 × 9', W('Which is more, 7 × 8 or 6 × 9?', 'Kas ir vairāk: 7 × 8 vai 6 × 9?', 'Что больше: 7 × 8 или 6 × 9?'),
      W('7 × 8 = 56 and 6 × 9 = 54, so 7 × 8 is more.', '7 × 8 = 56 un 6 × 9 = 54, tāpēc 7 × 8 ir vairāk.', '7 × 8 = 56, а 6 × 9 = 54, значит, 7 × 8 больше.')),
    boss: [
      cinema(7, 9, split(5, 2, 9)),
      known(4, 8, { review: id('arrays'), hint: HINT.arrays }),
      annaSays(7, 8, 56, split(5, 2, 8), W('Yes. 5 × 8 = 40 and 2 × 8 = 16, so 7 × 8 = 56.', 'Jā. 5 × 8 = 40 un 2 × 8 = 16, tātad 7 × 8 = 56.', 'Да. 5 × 8 = 40 и 2 × 8 = 16, значит, 7 × 8 = 56.')),
    ],
    extra: [minkaFix(9, 8, 81, [74, 63], split(10, -1, 8), nine(8)), product(6, 7, split(5, 1, 7), parts(6, 7, 5), [42, 36, 48])],
  },
  [id('explore-3')]: {
    title: W('Multiply by 10 and 100', 'Reizini ar 10 un 100', 'Умножай на 10 и 100'),
    description: W('Move digits up a place to multiply by 10, and two places by 100.', 'Pārbīdi ciparus par vietu augstāk, reizinot ar 10, un par divām ar 100.', 'Умножая на 10, сдвигай цифры на разряд, а на 100 на два разряда.'),
    challenge: { title: W('Hundreds or tens?', 'Simti vai desmiti?', 'Сотни или десятки?'), description: W('Compare a times 100 with a times 10 before time runs out.', 'Salīdzini reizinājumu ar 100 un ar 10, pirms beidzas laiks.', 'Сравни умножение на 100 и на 10, пока не вышло время.') },
    hint: HINT.places,
    practice: [
      product(8, 8, split(5, 3, 8, { review: id('facts'), hint: HINT.facts }), parts(8, 8, 5), [64, 72, 56]),
      story(30, [13, 300], W('One box holds 10 pens. How many pens are in 3 boxes?', 'Vienā kastē ir 10 pildspalvas. Cik pildspalvu ir 3 kastēs?', 'В одной коробке 10 ручек. Сколько ручек в 3 коробках?'), places(3, 10)),
      story(240, [34, 2400], W('24 trays hold 10 apples each. How many apples?', 'Uz 24 paplātēm ir pa 10 āboliem. Cik ābolu kopā?', 'На 24 лотках по 10 яблок. Сколько всего яблок?'), places(24, 10)),
      product(6, 100, {}, places(6, 100), [600, 60, 106]),
    ],
    stretch: compare('90 × 10', '8 × 100', W('Which is more, 8 × 100 or 90 × 10?', 'Kas ir vairāk: 8 × 100 vai 90 × 10?', 'Что больше: 8 × 100 или 90 × 10?'),
      W('90 × 10 = 900 and 8 × 100 = 800, so 90 × 10 is more.', '90 × 10 = 900 un 8 × 100 = 800, tāpēc 90 × 10 ir vairāk.', '90 × 10 = 900, а 8 × 100 = 800, значит, 90 × 10 больше.')),
    boss: [
      product(52, 100, {}, places(52, 100), [5200, 520, 152]),
      annaSays(60, 100, 600, { hint: W('Work the product out yourself, then compare it with the claim. Count how far the digits move: one place for ten, two places for a hundred.', 'Pats izrēķini reizinājumu un tad salīdzini ar apgalvojumu. Skaiti, par cik vietām cipari pārbīdās: par vienu ar desmitu, par divām ar simtu.', 'Сам вычисли произведение и потом сравни с утверждением. Считай, на сколько разрядов сдвинулись цифры: на один — при умножении на десять, на два — при умножении на сто.') }, W('No. 60 × 100 = 6000. The digits move two places, not one.', 'Nē. 60 × 100 = 6000. Cipari pārbīdās par divām vietām, nevis vienu.', 'Нет. 60 × 100 = 6000. Цифры сдвигаются на два разряда, а не на один.')),
      rule(70, 700, ['×10', '×100', '+10'], { hint: W('Look at the number that goes in and the number that comes out. Count how many places the digits moved, and pick the rule that moves them that far.', 'Paskaties uz skaitli, ko ieliek, un skaitli, kas iznāk. Saskaiti, par cik vietām cipari pārbīdījušies, un izvēlies likumu, kas to dara.', 'Посмотри на число, которое кладут, и число, которое выходит. Посчитай, на сколько разрядов сдвинулись цифры, и выбери правило с таким сдвигом.') }),
    ],
    extra: [product(45, 10, { ...T }, places(45, 10), [450, 4500, 55]), minkaFix(35, 100, 350, [3050, 135], { review: id('facts'), hint: HINT.places }, places(35, 100))],
  },
  [id('explore-4')]: {
    title: W('Multiply by tens', 'Reizini ar desmitiem', 'Умножай на круглые десятки'),
    description: W('Multiply numbers like 3 × 40 by counting tens.', 'Reizini tādus skaitļus kā 3 × 40, skaitot desmitus.', 'Умножай примеры вроде 3 × 40, считая десятки.'),
    challenge: { title: W('Close tens', 'Tuvi desmiti', 'Близкие десятки'), description: W('Compare two products of tens before time runs out.', 'Salīdzini divus reizinājumus ar desmitiem, pirms beidzas laiks.', 'Сравни два примера с десятками, пока не вышло время.') },
    hint: HINT.tens,
    practice: [
      story(60, [23, 600], W('3 boxes hold 20 crayons each. How many crayons?', 'Ir 3 kastes pa 20 krītiņiem. Cik krītiņu kopā?', 'Есть 3 коробки по 20 мелков. Сколько всего мелков?'), tensTimes(3, 20)),
      story(120, [34, 12], W('4 bags hold 30 marbles each. How many marbles?', 'Ir 4 maisiņi pa 30 bumbiņām. Cik bumbiņu kopā?', 'Есть 4 мешочка по 30 шариков. Сколько всего шариков?'), tensTimes(4, 30)),
      product(5, 40, {}, tensTimes(5, 40), [200, 20, 240]),
      product(6, 70, {}, tensTimes(6, 70), [420, 42, 480]),
    ],
    stretch: compare('5 × 60', '4 × 70', W('Which is more, 4 × 70 or 5 × 60?', 'Kas ir vairāk: 4 × 70 vai 5 × 60?', 'Что больше: 4 × 70 или 5 × 60?'),
      W('5 × 60 = 300 and 4 × 70 = 280, so 5 × 60 is more.', '5 × 60 = 300 un 4 × 70 = 280, tāpēc 5 × 60 ir vairāk.', '5 × 60 = 300, а 4 × 70 = 280, значит, 5 × 60 больше.')),
    boss: [
      product(38, 10, { review: id('explore-3'), hint: HINT.places }, places(38, 10), [380, 48, 3800]),
      story(450, [59, 45], W('9 coaches have 50 seats each. How many seats?', 'Ir 9 vagoni pa 50 vietām. Cik vietu kopā?', 'Есть 9 вагонов по 50 мест. Сколько всего мест?'), tensTimes(9, 50)),
      annaSays(7, 80, 560, {}, tensTimes(7, 80)),
    ],
    extra: [minkaFix(8, 40, 32, [360, 48], {}, tensTimes(8, 40)), product(3, 90, { ...T }, tensTimes(3, 90), [270, 27, 300])],
  },
  [id('explore-5')]: {
    title: W('Split to multiply', 'Sadali un reizini', 'Разбей и умножь'),
    description: W('Split a two-digit number into tens and ones, like 23 × 4.', 'Sadali divciparu skaitli desmitos un vienos, piemēram, 23 × 4.', 'Разбей двузначное число на десятки и единицы, например 23 × 4.'),
    challenge: { title: W('School pencils', 'Skolas zīmuļi', 'Школьные карандаши'), description: W('Split a bigger box order before time runs out.', 'Sadali lielāku kastu pasūtījumu, pirms beidzas laiks.', 'Разбей большой заказ коробок, пока не вышло время.') },
    hint: HINT.split,
    practice: [
      story(36, [39, 24], W('A box holds 12 eggs. How many eggs are in 3 boxes?', 'Vienā kastē ir 12 olas. Cik olu ir 3 kastēs?', 'В одной коробке 12 яиц. Сколько яиц в 3 коробках?'), parts(12, 3, 10), split(10, 2, 3, TWO)),
      product(23, 3, split(20, 3, 3, TWO), parts(23, 3, 20), [69, 63, 29]),
      story(92, [82, 27], W('4 packs hold 23 stickers each. How many stickers?', 'Ir 4 paciņas pa 23 uzlīmēm. Cik uzlīmju kopā?', 'Есть 4 пачки по 23 наклейки. Сколько всего наклеек?'), parts(23, 4, 20), split(20, 3, 4, TWO)),
      product(36, 4, split(30, 6, 4, TWO), parts(36, 4, 30), [144, 124, 40]),
    ],
    stretch: story(336, [288, 55], W('A school orders 7 boxes of 48 pencils. How many pencils?', 'Skola pasūta 7 kastes pa 48 zīmuļiem. Cik zīmuļu kopā?', 'Школа заказала 7 коробок по 48 карандашей. Сколько всего карандашей?'), parts(48, 7, 40), split(40, 8, 7, TWO)),
    boss: [
      product(65, 4, split(60, 5, 4, TWO), parts(65, 4, 60), [260, 244, 69]),
      story(300, [56, 30], W('A hall has 6 rows of 50 seats. How many seats?', 'Zālē ir 6 rindas pa 50 vietām. Cik vietu kopā?', 'В зале 6 рядов по 50 мест. Сколько всего мест?'), tensTimes(6, 50), { review: id('explore-4'), hint: HINT.tens, steps: 2 }),
      minkaFix(38, 5, 158, [150, 195], split(30, 8, 5, TWO), parts(38, 5, 30)),
    ],
    extra: [product(42, 6, split(40, 2, 6, { ...TWO, ...T }), parts(42, 6, 40), [252, 242, 48]), product(7, 60, { review: id('explore-4'), hint: HINT.tens }, tensTimes(7, 60), [420, 67, 42])],
  },
  [id('explore-6')]: {
    title: W('Times and divide families', 'Reizināšanas un dalīšanas saimes', 'Семьи умножения и деления'),
    description: W('One multiplication fact gives two multiplications and two divisions.', 'Viens reizinājums dod divas reizināšanas un divas dalīšanas.', 'Один пример на умножение даёт два умножения и два деления.'),
    challenge: { title: W('Check the family', 'Pārbaudi saimi', 'Проверь семью'), description: W('Decide whether a division fits its family before time runs out.', 'Izlem, vai dalīšana der saimei, pirms beidzas laiks.', 'Реши, подходит ли деление к семье, пока не вышло время.') },
    hint: HINT.family,
    practice: [
      pic(W('A shelf has 4 rows of 6 toy mice. How many mice?', 'Plauktā ir 4 rindas pa 6 rotaļu pelēm. Cik peļu kopā?', 'На полке 4 ряда по 6 игрушечных мышек. Сколько всего мышек?'), 4, 6, 'mouse', [24, 10, 18],
        W('4 × 6 = 24. The same family gives 24 ÷ 4 = 6.', '4 × 6 = 24. Tā pati saime dod 24 ÷ 4 = 6.', '4 × 6 = 24. Из той же семьи 24 ÷ 4 = 6.')),
      divide(3, 7, J),
      divide(6, 8, {}),
      divide(7, 9, T),
    ],
    stretch: claim('72 ÷ 8 = 9', true, W('Max checks 72 ÷ 8 = 9 by multiplying. Is he right?', 'Makss pārbauda 72 ÷ 8 = 9 ar reizināšanu. Vai viņam ir taisnība?', 'Макс проверяет 72 ÷ 8 = 9 умножением. Он прав?'),
      W('Yes. The family fact 8 × 9 = 72 proves it. 72 ÷ 8 = 9.', 'Jā. Saimes reizinājums 8 × 9 = 72 to pierāda. 72 ÷ 8 = 9.', 'Да. Это подтверждает пример 8 × 9 = 72. 72 ÷ 8 = 9.')),
    boss: [
      rule(56, 8, ['÷7', '−7', '÷8'], {}),
      product(32, 3, split(30, 2, 3, { review: id('explore-5'), hint: HINT.split }), parts(32, 3, 30), [96, 66, 35]),
      story(9, [8, 48], W('Max packs 54 shells equally into 6 boxes. How many in each?', 'Makss vienādi saliek 54 gliemežvākus 6 kastēs. Cik katrā?', 'Макс поровну раскладывает 54 ракушки в 6 коробок. Сколько в каждой?'), family(6, 9)),
    ],
    extra: [gap(9, 7, J), minkaFix(8, 6, 46, [54, 42], {}, W('8 × 6 = 48, so 48 ÷ 8 = 6 as well.', '8 × 6 = 48, tāpēc arī 48 ÷ 8 = 6.', '8 × 6 = 48, значит, и 48 ÷ 8 = 6.'))],
  },
  [id('explore-7')]: {
    title: W('Find missing factors', 'Atrodi trūkstošo reizinātāju', 'Найди неизвестный множитель'),
    description: W('Find the hidden number in □ × 8 = 72 with a fact or division.', 'Atrodi paslēpto skaitli □ × 8 = 72, lietojot reizinājumu vai dalīšanu.', 'Найди скрытое число в □ × 8 = 72 по таблице или делением.'),
    challenge: { title: W('Cups into boxes', 'Krūzes kastēs', 'Чашки по коробкам'), description: W('Find how many boxes are needed before time runs out.', 'Atrodi, cik kastu vajag, pirms beidzas laiks.', 'Узнай, сколько нужно коробок, пока не вышло время.') },
    hint: HINT.missing,
    practice: [
      gap(5, 6, {}),
      gap(4, 7, J),
      gapRight(6, 9, {}),
      mc(W('Which number is missing: ? × 8 = 72?', 'Kāds skaitlis trūkst: ? × 8 = 72?', 'Какое число пропущено: ? × 8 = 72?'), [9, 8, 64], hidden(8, 72), T),
    ],
    stretch: story(12, [11, 88], W('Anna packs 96 cups into boxes of 8. How many boxes?', 'Anna saliek 96 krūzes kastēs pa 8. Cik kastu vajag?', 'Анна раскладывает 96 чашек по 8 в коробку. Сколько коробок?'), hidden(8, 96)),
    boss: [
      divide(9, 6, { review: id('explore-6'), hint: HINT.family }),
      gapRight(12, 8, {}),
      claim('7 × 8 = 63', false, W('Max says the box in 7 × □ = 63 holds an 8. Is he right?', 'Makss saka, ka rūtiņā 7 × □ = 63 jāieraksta 8. Vai viņam ir taisnība?', 'Макс говорит, что в 7 × □ = 63 нужно поставить 8. Он прав?'),
        W('No. 7 × 8 = 56, so the box must be 9. 7 × 9 = 63.', 'Nē. 7 × 8 = 56, tāpēc rūtiņā jābūt 9. 7 × 9 = 63.', 'Нет. 7 × 8 = 56, поэтому в квадратике 9. 7 × 9 = 63.')),
    ],
    extra: [gap(7, 8, { ...J }), divide(8, 4, { review: id('explore-6'), hint: HINT.family })],
  },
  [id('explore-8')]: {
    bridge: true,
    title: W('Scale up in a table', 'Palielini daudzumus tabulā', 'Увеличивай в таблице'),
    description: W('Repeat a group of equal bottles and grow the litres the same way.', 'Atkārto vienādu pudeļu grupu un palielini litrus tāpat.', 'Повторяй группу одинаковых бутылок и увеличивай литры так же.'),
    challenge: { title: W('The big water order', 'Lielais ūdens pasūtījums', 'Большой заказ воды'), description: W('Scale the table one step further before time runs out.', 'Palielini daudzumus vēl vienu soli, pirms beidzas laiks.', 'Увеличь таблицу ещё на шаг, пока не вышло время.') },
    hint: HINT.ratio,
    reviewSlot: 5,
  },
  [id('explore-9')]: {
    title: W('Packs, boxes and estimates', 'Paciņas, kastes un aptuveni', 'Упаковки, коробки и прикидка'),
    description: W('Solve packing stories in two steps and check that answers make sense.', 'Risini iesaiņošanas stāstus divos soļos un pārbaudi, vai atbilde ir ticama.', 'Решай задачи с упаковками в два действия и проверяй ответ.'),
    challenge: { title: W('About how many?', 'Cik aptuveni?', 'Сколько примерно?'), description: W('Round to find a sensible size before time runs out.', 'Noapaļo un atrodi ticamu lielumu, pirms beidzas laiks.', 'Округли и найди разумный ответ, пока не вышло время.') },
    hint: HINT.steps,
    practice: [
      story(24, [10, 30], W('4 packs hold 6 yoghurts each. How many yoghurts?', 'Ir 4 paciņas pa 6 jogurtiem. Cik jogurtu kopā?', 'Есть 4 упаковки по 6 йогуртов. Сколько всего йогуртов?'), times(4, 6)),
      story(29, [24, 19], W('Max sorts 3 packs of 8 pens and 5 loose pens for school. How many pens?', 'Makss skolai sakārto 3 paciņas pa 8 pildspalvām un vēl 5. Cik pildspalvu kopā?', 'Макс собирает в школу 3 пачки по 8 ручек и ещё 5 ручек. Сколько всего ручек?'),
        W('The packs hold 3 × 8 = 24, and 24 + 5 = 29.', 'Paciņās ir 3 × 8 = 24, un 24 + 5 = 29.', 'В пачках 3 × 8 = 24, а 24 + 5 = 29.'), TWO),
      story(53, [60, 24], W('Anna buys 5 boxes of 12 eggs. 7 break. How many are left?', 'Anna nopērk 5 kastes pa 12 olām. 7 saplīst. Cik paliek?', 'Анна купила 5 коробок по 12 яиц. 7 разбились. Сколько осталось?'),
        W('There are 5 × 12 = 60 eggs, and 60 − 7 = 53.', 'Olu ir 5 × 12 = 60, un 60 − 7 = 53.', 'Яиц 5 × 12 = 60, а 60 − 7 = 53.'), TWO),
      story(129, [144, 105], W('Anna’s art club has 6 boxes of 24 crayons and uses up 15. How many remain?', 'Annas pulciņam ir 6 kastes pa 24 krītiņiem, un 15 izlieto. Cik paliek?', 'В кружке у Анны 6 коробок по 24 мелка. 15 мелков израсходовали. Сколько осталось?'),
        W('The boxes hold 6 × 24 = 144, and 144 − 15 = 129.', 'Kastēs ir 6 × 24 = 144, un 144 − 15 = 129.', 'В коробках 6 × 24 = 144, а 144 − 15 = 129.'), TWO),
    ],
    stretch: story(400, [300, 480], W('About how many pages are in 8 books of 49 pages each?', 'Cik aptuveni lappušu ir 8 grāmatās pa 49 lappusēm?', 'Сколько примерно страниц в 8 книгах по 49 страниц?'),
      W('49 is close to 50, and 8 × 50 = 400.', '49 ir gandrīz 50, un 8 × 50 = 400.', '49 близко к 50, а 8 × 50 = 400.'), TWO),
    boss: [
      gap(8, 7, { review: id('explore-7'), hint: HINT.missing, steps: 2 }),
      story(165, [210, 175], W('A shop has 7 crates of 30 apples and sells 45. How many remain?', 'Veikalā ir 7 kastes pa 30 āboliem, un 45 pārdod. Cik paliek?', 'В магазине 7 ящиков по 30 яблок. Продали 45. Сколько осталось?'),
        W('The crates hold 7 × 30 = 210, and 210 − 45 = 165.', 'Kastēs ir 7 × 30 = 210, un 210 − 45 = 165.', 'В ящиках 7 × 30 = 210, а 210 − 45 = 165.'), TWO),
      annaSays(6, 39, 624, TWO, W('No. 6 × 40 = 240, so the answer is near 240. 6 × 39 = 234.', 'Nē. 6 × 40 = 240, tāpēc atbilde ir ap 240. 6 × 39 = 234.', 'Нет. 6 × 40 = 240, значит, ответ около 240. 6 × 39 = 234.')),
    ],
    extra: [minkaFix(5, 49, 295, [255, 240], TWO, W('5 × 50 = 250, so 5 × 49 is a bit less. 5 × 49 = 245.', '5 × 50 = 250, tāpēc 5 × 49 ir mazliet mazāk. 5 × 49 = 245.', '5 × 50 = 250, значит, 5 × 49 чуть меньше. 5 × 49 = 245.')), packs(8, 12, TWO)],
  },
  [id('explore-10')]: {
    title: W('Review and fix mistakes', 'Atkārto un izlabo kļūdas', 'Повторяй и исправляй ошибки'),
    description: W('Mix facts, tens and splitting, and repair Minka’s slips.', 'Apvieno reizinājumus, desmitus un sadalīšanu un izlabo Minkas kļūdas.', 'Смешай таблицу, десятки и разбиение и исправь промахи Минки.'),
    challenge: { title: W('Beads and bracelets', 'Pērlītes un rokassprādzes', 'Бусины и браслеты'), description: W('Solve a two-step bead story before time runs out.', 'Atrisini divu soļu stāstu par pērlītēm, pirms beidzas laiks.', 'Реши задачу о бусинах в два действия, пока не вышло время.') },
    hint: HINT.review,
    practice: [
      product(7, 8, split(5, 2, 8), eq(7, 8), [56, 54, 63]),
      minkaFix(4, 30, 12, [70, 34], {}, tensTimes(4, 30)),
      minkaFix(6, 24, 124, [120, 164], split(20, 4, 6), parts(24, 6, 20)),
      story(225, [180, 34], W('9 vans carry 25 boxes each. How many boxes?', 'Katrā no 9 furgoniem ir 25 kastes. Cik kastu kopā?', '9 фургонов везут по 25 коробок. Сколько всего коробок?'), parts(25, 9, 20), split(20, 5, 9)),
    ],
    stretch: story(229, [288, 133], W('Anna buys 8 packs of 36 beads and uses 59. How many remain?', 'Anna nopērk 8 paciņas pa 36 pērlītēm un 59 izlieto. Cik paliek?', 'Анна купила 8 пачек по 36 бусин и истратила 59. Сколько осталось?'),
      W('The packs hold 8 × 36 = 288, and 288 − 59 = 229.', 'Paciņās ir 8 × 36 = 288, un 288 − 59 = 229.', 'В пачках 8 × 36 = 288, а 288 − 59 = 229.'), TWO),
    boss: [
      mc(W('About how many seats are in 6 rows of 58 seats?', 'Cik aptuveni vietu ir 6 rindās pa 58 vietām?', 'Сколько примерно мест в 6 рядах по 58 мест?'), [360, 300, 420],
        W('58 is close to 60, and 6 × 60 = 360.', '58 ir gandrīz 60, un 6 × 60 = 360.', '58 близко к 60, а 6 × 60 = 360.'), { review: id('explore-9'), hint: HINT.steps, steps: 2 }),
      minkaFix(53, 7, 350, [361, 421], split(50, 3, 7, TWO), parts(53, 7, 50)),
      annaSays(47, 4, 168, split(40, 7, 4, TWO), W('No. 40 × 4 = 160 and 7 × 4 = 28, so 47 × 4 = 188.', 'Nē. 40 × 4 = 160 un 7 × 4 = 28, tātad 47 × 4 = 188.', 'Нет. 40 × 4 = 160 и 7 × 4 = 28, значит, 47 × 4 = 188.')),
    ],
    extra: [gap(9, 8, { review: id('explore-7'), hint: HINT.missing }), rule(25, 250, ['×10', '+10', '×100'], {})],
  },
};
