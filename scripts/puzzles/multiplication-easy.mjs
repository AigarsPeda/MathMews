import { W, mc, pic, bal, claim, fix, machine, compare, next, repair, holds, howMany, rowsOf, join, countUp, groupsMake, swapped, jumps, times, hidden, yesNo, groupsOf } from './multiplication-makers.mjs';

/** Easy multiplication: equal groups, repeated addition, ×, skip counting, arrays, then facts and missing factors. */
const id = slug => `easy-multiplication-${slug}`;
const J = { r: 'j' }, T = { r: 'w' };

const HINT = {
  rows: W('Every group holds the same number. Count one group, then keep counting the next ones.',
    'Katrā grupā ir vienāds skaits. Saskaiti vienu grupu un turpini skaitīt nākamās.',
    'В каждой группе поровну. Посчитай одну группу и продолжай считать следующие.'),
  repeated: W('Write the same number once for each group. Add them one at a time.',
    'Uzraksti vienu un to pašu skaitli katrai grupai. Saskaiti tos pa vienam.',
    'Запиши одно и то же число для каждой группы. Складывай их по очереди.'),
  sign: W('The first number tells how many groups. The second tells how many are in each.',
    'Pirmais skaitlis rāda, cik ir grupu. Otrais rāda, cik ir katrā.',
    'Первое число показывает, сколько групп. Второе показывает, сколько в каждой.'),
  skip: W('Find the size of the jump. Add it to each number to get the next one.',
    'Atrodi lēciena lielumu. Pieskaiti to katram skaitlim, lai iegūtu nākamo.',
    'Найди длину прыжка. Прибавляй её к числу, чтобы получить следующее.'),
  arrays: W('Count the rows and how many are in one row. Turning the picture swaps them.',
    'Saskaiti, cik ir rindu un cik ir vienā rindā. Pagriežot attēlu, tie mainās vietām.',
    'Посчитай ряды и сколько в одном ряду. Поверни картинку, и они поменяются местами.'),
  easyFacts: W('Times two means double. For fives and tens, count one jump for each group.',
    'Reizināt ar diviem nozīmē dubultot. Reizinot ar pieci vai desmit, par katru grupu veic vienu lēcienu.',
    'Умножить на два означает удвоить. Для пятёрок и десяток делай по прыжку на группу.'),
  threes: W('For three groups, double and add one more group. For four groups, double twice.',
    'Trīs grupām dubulto un pieskaiti vēl vienu grupu. Četrām grupām dubulto divas reizes.',
    'Для трёх групп удвой и прибавь ещё группу. Для четырёх удвой два раза.'),
  gaps: W('One group keeps the number the same. No groups hold nothing. To fill a gap, count jumps.',
    'Viena grupa atstāj to pašu skaitli. Bez grupām nav nekā. Ja kāds skaitlis nav zināms, skaiti lēcienus.',
    'Одна группа не меняет число. Без групп нет ничего. Пропуск ищи прыжками.'),
  stories: W('Find how many groups there are and how many are in each. Then multiply.',
    'Atrodi, cik ir grupu un cik ir katrā. Tad reizini.',
    'Найди, сколько групп и сколько в каждой. Потом умножь.'),
};

const wrongs = (answer, a, b) => [answer, ...[answer + b, answer - b, a + b, answer + 1].filter((n, i, all) => n > 0 && n !== answer && all.indexOf(n) === i)].slice(0, 3);
/** Equal groups with a picture: one row for each plate, basket or box. */
const group = (holder, n, item, each, o) => pic(join(holds(holder, n, item, each), howMany(item)), n, each, item, wrongs(n * each, n, each), countUp(n, each), o);
const rows = (n, item, each, o) => pic(join(rowsOf(n, item, each), howMany(item)), n, each, item, wrongs(n * each, n, each), countUp(n, each), o);

/** Repeated addition: the sum is written next to the picture. */
const sum = (n, each) => Array(n).fill(each).join(' + ');
const NAMED = { star: ['Stars', 'Zvaigznes', 'Звёзды'], shell: ['Shells', 'Gliemežvāki', 'Ракушки'], coin: ['Coins', 'Monētas', 'Монеты'],
  ball: ['Balls', 'Bumbas', 'Мячи'], book: ['Books', 'Grāmatas', 'Книги'], cookie: ['Cookies', 'Cepumi', 'Печенья'] };
/** Each row of the picture is one number in the sum. */
const holdsSum = (n, item, each, o) => {
  const [en, lv, ru] = NAMED[item], text = sum(n, each);
  return pic(W(`${en}: ${text}. How many?`, `${lv}: ${text}. Cik kopā?`, `${ru}: ${text}. Сколько всего?`), n, each, item, wrongs(n * each, n, each), countUp(n, each), o);
};

const bagsOf = (n, item, each, o) => {
  const made = groupsOf(n, item, each);
  return pic(W(`Max makes ${made.en}. How many?`, `Makss saliek ${made.lv}. Cik kopā?`, `Макс раскладывает ${made.ru}. Сколько всего?`),
    n, each, item, wrongs(n * each, n, each), groupsMake(n, each), o);
};

const product = (a, b, o) => mc(W(`What is ${a} × ${b}?`, `Cik ir ${a} × ${b}?`, `Сколько будет ${a} × ${b}?`), wrongs(a * b, a, b), times(a, b), o);
const turned = (a, b, o) => mc(W(`What is ${b} × ${a}? It equals ${a} × ${b}.`, `Cik ir ${b} × ${a}? Tas pats, kas ${a} × ${b}.`, `Сколько будет ${b} × ${a}? Столько же, сколько ${a} × ${b}.`),
  [a * b, a * b + a, a + b], swapped(a, b), o);
const turnedBal = (a, b, o) => bal(`${b} × ?`, a * b, [a, a + 1, a - 1],
  W(`${b} × ? = ${a * b}. Which number fits?`, `${b} × ? = ${a * b}. Kurš skaitlis der?`, `${b} × ? = ${a * b}. Какое число подходит?`), swapped(a, b), o);
const gap = (known, total, q, o) => bal(`? × ${known}`, total, [total / known, total / known + 1, total / known - 1], q, hidden(known, total), o);
const gapQ = (known, total) => W(`How many groups of ${known} make ${total}?`, `Cik grupu pa ${known} veido ${total}?`, `Сколько групп по ${known} дают ${total}?`);
const rule = (input, output, list, o) => {
  const sum = `${input} × ${list[0].slice(1)} = ${output}.`;
  return machine(input, output, list, W(`Which rule turns ${input} into ${output}?`, `Kāds likums pārvērš ${input} par ${output}?`, `Какое правило превращает ${input} в ${output}?`),
    W(`The rule ${list[0]} fits. ${sum}`, `Der likums ${list[0]}. ${sum}`, `Подходит правило ${list[0]}. ${sum}`), o);
};
const maxSays = (a, b, claimed, o) => claim(`${a} × ${b} = ${claimed}`, claimed === a * b,
  W(`Max says ${a} × ${b} is ${claimed}. Is Max right?`, `Makss saka, ka ${a} × ${b} ir ${claimed}. Vai tā ir taisnība?`, `Макс говорит, что ${a} × ${b} = ${claimed}. Это правда?`), yesNo(claimed === a * b, a, b, claimed), o);
const minkaFix = (a, b, wrong, others, o) => fix(`${a} × ${b} = ${wrong}`, [`${a} × ${b} = ${a * b}`, ...others.map(n => `${a} × ${b} = ${n}`)],
  W(`Minka says ${a} × ${b} is ${wrong}. Which is right?`, `Minka saka: ${a} × ${b} = ${wrong}. Kā ir pareizi?`, `Минка пишет ${a} × ${b} = ${wrong}. Как правильно?`),
  times(a, b), o);

const chain = (sequence, answer, list, q, o) => next(sequence, [answer, ...list], q, jumps(sequence.at(-1), sequence[1] - sequence[0], answer), o);
const countsIn = (step, sequence) => W(`Count in ${step}s: ${sequence.join(', ')}. What comes next?`,
  `Skaiti pa ${step}: ${sequence.join(', ')}. Kas ir nākamais?`, `Считай по ${step}: ${sequence.join(', ')}. Что дальше?`);

/** Each card's own sentence: lesson slug → slot → [en, lv, ru]. Slots follow the path: practice 0-3, boss 4-6, stretch 7, extra 8-9. */
const SAY = {
  rows: {
    0: ['The cat lines up 2 rows of 2 toy mice. How many?', 'Kaķis saliek 2 rindas pa 2 rotaļu pelēm. Cik pavisam?', 'Кот кладёт 2 ряда по 2 игрушечные мышки. Сколько всего?'],
    1: ['The cat sets 3 plates with 2 cookies each. How many?', 'Kaķis noliek 3 šķīvjus, uz katra pa 2 cepumiem. Cik cepumu?', 'Кот ставит 3 тарелки, на каждой по 2 печенья. Сколько печений?'],
    2: ['Anna sets out 4 rows of 2 flower pots. How many pots?', 'Anna noliek 4 rindas pa 2 puķu podiem. Cik podu?', 'Анна ставит 4 ряда по 2 цветочных горшка. Сколько горшков?'],
    3: ['Max lines up 4 rows of 3 balls. How many balls?', 'Makss saliek 4 rindas pa 3 bumbām. Cik bumbu?', 'Макс выкладывает 4 ряда по 3 мяча. Сколько мячей?'],
    5: ['Anna’s 3 shelves hold 4 books each. How many books?', 'Annas 3 plauktos ir pa 4 grāmatām. Cik grāmatu?', 'У Анны 3 полки, на каждой по 4 книги. Сколько книг?'],
    6: ['The cat finds 6 boxes with 3 shells each. How many?', 'Kaķis atrod 6 kastes pa 3 gliemežvākiem. Cik gliemežvāku?', 'Кот нашёл 6 коробок по 3 ракушки. Сколько всего ракушек?'],
    7: ['Max fills 5 baskets with 3 balls each. How many balls?', 'Makss 5 grozos saliek pa 3 bumbām. Cik bumbu?', 'Макс кладёт в 5 корзин по 3 мяча. Сколько мячей?'],
    8: ['4 bags jingle with 2 coins each. How many coins?', '4 maisiņos šķind pa 2 monētām. Cik monētu?', 'В 4 мешочках звенят по 2 монеты. Сколько монет?'],
    9: ['The cat sniffs 2 vases with 5 flowers each. How many?', 'Kaķis apošņā 2 vāzes, katrā pa 5 puķēm. Cik puķu?', 'Кот нюхает 2 вазы, в каждой по 5 цветков. Сколько цветков?'],
  },
  groups: {
    0: ['Anna counts stars: 2 + 2. How many?', 'Anna skaita zvaigznes: 2 + 2. Cik sanāk?', 'Анна считает звёзды: 2 + 2. Сколько?'],
    1: ['The cat adds shells: 2 + 2 + 2. How many?', 'Kaķis saskaita gliemežvākus: 2 + 2 + 2. Cik?', 'Кот складывает ракушки: 2 + 2 + 2. Сколько?'],
    3: ['The cat saves coins: 5 + 5 + 5. How many?', 'Kaķis krāj monētas: 5 + 5 + 5. Cik kopā?', 'Кот копит монеты: 5 + 5 + 5. Сколько всего?'],
    4: ['Max stacks balls: 5 + 5 + 5 + 5. Total?', 'Makss krauj bumbas: 5 + 5 + 5 + 5. Kopā?', 'Макс складывает мячи: 5 + 5 + 5 + 5. Всего?'],
    5: ['Anna’s party has 5 vases with 4 flowers each. How many?', 'Annas ballītē ir 5 vāzes pa 4 puķēm. Cik puķu?', 'У Анны на празднике 5 ваз по 4 цветка. Сколько цветков?'],
    6: ['The cat rolls up 6 groups of 3 balls. How many?', 'Kaķis saripina 6 grupas pa 3 bumbām. Cik bumbu?', 'Кот скатал 6 групп по 3 мяча. Сколько мячей?'],
    8: ['The cat serves 4 plates with 5 cookies each. How many?', 'Kaķis pasniedz 4 šķīvjus pa 5 cepumiem. Cik cepumu?', 'Кот подаёт 4 тарелки по 5 печений. Сколько всего печений?'],
    9: ['Anna carries books: 5 + 5. How many?', 'Anna nes grāmatas: 5 + 5. Cik to ir?', 'Анна несёт книги: 5 + 5. Сколько их?'],
  },
  'explore-3': {
    6: ['Max claims 5 × 5 makes 10. True?', 'Makss apgalvo, ka 5 × 5 ir 10. Tiesa?', 'Макс уверяет, что 5 × 5 = 10. Правда?'],
    7: ['Which gives the cat more: 10 × 2 or 10 + 2?', 'Kas kaķim dos vairāk: 10 × 2 vai 10 + 2?', 'Что даст коту больше: 10 × 2 или 10 + 2?'],
    8: ['Anna fills 6 bags with 2 coins each. How many coins?', 'Anna piepilda 6 maisiņus pa 2 monētām. Cik monētu?', 'Анна наполнила 6 мешочков по 2 монеты. Сколько монет?'],
    9: ['Cookies: 4 + 4 + 4 + 4 + 4. How many?', 'Cepumi: 4 + 4 + 4 + 4 + 4. Cik?', 'Печенья: 4 + 4 + 4 + 4 + 4. Сколько?'],
  },
  'explore-4': {
    0: ['The cat paints 4 rows of 2 stars. How many?', 'Kaķis uzzīmē 4 rindas pa 2 zvaigznēm. Cik?', 'Кот рисует 4 ряда по 2 звезды. Сколько всего?'],
    2: ['The cat hops in 2s: 4, 6, 8, 10. What comes next?', 'Kaķis lec pa 2: 4, 6, 8, 10. Kas nāk tālāk?', 'Кот прыгает по 2: 4, 6, 8, 10. Какое число дальше?'],
    3: ['Max counts in 5s: 5, 10, 15, 20. What’s next?', 'Makss skaita pa 5: 5, 10, 15, 20. Kas nākamais?', 'Макс считает по 5: 5, 10, 15, 20. Что следующее?'],
    4: ['Anna’s score grows in 10s: 30, 40, 50, 60. Next?', 'Annas punkti aug pa 10: 30, 40, 50, 60. Tālāk?', 'Очки Анны растут по 10: 30, 40, 50, 60. Дальше?'],
    7: ['Help the cat count in 10s to 50. Fill gaps.', 'Palīdzi kaķim skaitīt pa 10 līdz 50. Aizpildi tukšumus.', 'Помоги коту считать по 10 до 50. Заполни пропуски.'],
    8: ['Max serves 5 plates with 3 cookies each. How many?', 'Makss pasniedz 5 šķīvjus pa 3 cepumiem. Cik cepumu?', 'Макс подаёт 5 тарелок по 3 печенья. Сколько печений?'],
    9: ['The cat counts in 2s: 2, 4, 6, 8. Then?', 'Kaķis skaita pa 2: 2, 4, 6, 8. Kas tālāk?', 'Кот считает по 2: 2, 4, 6, 8. Что дальше?'],
  },
  'explore-5': {
    0: ['The cat sets out 2 rows of 4 balls. How many?', 'Kaķis saliek 2 rindas pa 4 bumbām. Cik bumbu?', 'Кот ставит 2 ряда по 4 мяча. Сколько мячей?'],
    2: ['Anna sticks up 3 rows of 5 stars. How many?', 'Anna pielīmē 3 rindas pa 5 zvaigznēm. Cik?', 'Анна клеит 3 ряда по 5 звёзд. Сколько всего?'],
    4: ['3 × 10 = 30. Max asks: 10 × 3 = 30?', '3 × 10 = 30. Makss jautā: 10 × 3 = 30?', '3 × 10 = 30. Макс спрашивает: 10 × 3 = 30?'],
    5: ['The cat climbs in 5s: 10, 15, 20, 25. Next?', 'Kaķis kāpj pa 5: 10, 15, 20, 25. Tālāk?', 'Кот шагает по 5: 10, 15, 20, 25. Дальше?'],
    6: ['Help Anna: 3 × ? = 18. Which number fits?', 'Palīdzi Annai: 3 × ? = 18. Kurš skaitlis der?', 'Помоги Анне: 3 × ? = 18. Какое число подходит?'],
    8: ['Max plants 5 rows of 4 flowers. How many?', 'Makss iestāda 5 rindas pa 4 puķēm. Cik puķu?', 'Макс сажает 5 рядов по 4 цветка. Сколько цветков?'],
    9: ['What is 5 × 2? The cat flips it: 2 × 5.', 'Cik ir 5 × 2? Kaķis to apgriež: 2 × 5.', 'Сколько будет 5 × 2? Кот переставляет: 2 × 5.'],
  },
  'explore-6': {
    0: ['Anna finds 4 rows of 2 shells. How many?', 'Anna atrod 4 rindas pa 2 gliemežvākiem. Cik?', 'Анна нашла 4 ряда по 2 ракушки. Сколько всего?'],
    1: ['Max lays 3 rows of 5 coins. How many coins?', 'Makss saliek 3 rindas pa 5 monētām. Cik monētu?', 'Макс выложил 3 ряда по 5 монет. Сколько монет?'],
    2: ['The cat doubles: what is 6 × 2?', 'Kaķis dubulto: cik ir 6 × 2?', 'Кот удваивает: сколько будет 6 × 2?'],
    3: ['Count the cat’s fives: what is 7 × 5?', 'Skaiti kaķa pieciniekus: cik ir 7 × 5?', 'Посчитай пятёрки кота: сколько будет 7 × 5?'],
    4: ['Max needs 9 × ? = 18. Which number fits?', 'Maksam vajag 9 × ? = 18. Kurš skaitlis der?', 'Максу нужно 9 × ? = 18. Какое число подходит?'],
    5: ['Max has 7 bags of 10 coins. How many coins?', 'Maksam ir 7 maisiņi pa 10 monētām. Cik monētu?', 'У Макса 7 мешочков по 10 монет. Сколько монет?'],
    6: ['Anna fills 9 vases with 5 flowers each. How many?', 'Anna 9 vāzēs ieliek pa 5 puķēm. Cik puķu?', 'Анна ставит в 9 ваз по 5 цветков. Сколько всего цветков?'],
    8: ['The cat hid a number: ? × 5 = 20. Which number?', 'Kaķis paslēpa skaitli: ? × 5 = 20. Kurš skaitlis?', 'Кот спрятал число: ? × 5 = 20. Какое число?'],
  },
  'explore-7': {
    0: ['The cat lays 2 rows of 4 shells. How many?', 'Kaķis izliek 2 rindas pa 4 gliemežvākiem. Cik?', 'Кот выложил 2 ряда по 4 ракушки. Сколько всего?'],
    4: ['Anna counts 4 rows of 8 mice. How many mice?', 'Anna skaita 4 rindas pa 8 pelēm. Cik peļu?', 'Анна считает 4 ряда по 8 мышек. Сколько мышек?'],
    5: ['What does the cat get from 8 × 5?', 'Cik kaķim sanāk, ja rēķina 8 × 5?', 'Сколько получится у кота: 8 × 5?'],
    6: ['Max doubled twice: 4 × 9 = 36. Is that right?', 'Makss dubultoja divreiz: 4 × 9 = 36. Vai tas ir pareizi?', 'Макс удвоил дважды: 4 × 9 = 36. Это верно?'],
    8: ['Anna needs 4 × 7 stickers. How many is that?', 'Annai vajag 4 × 7 uzlīmes. Cik tas ir?', 'Анне нужны наклейки: 4 × 7. Сколько их?'],
    9: ['Which number did Minka lose: ? × 5 = 40?', 'Kuru skaitli Minka pazaudēja: ? × 5 = 40?', 'Какое число потеряла Минка: ? × 5 = 40?'],
  },
  'explore-8': {
    1: ['Each bottle takes 3 litres of juice. How much in 2 bottles?', 'Vienā pudelē ir 3 litri sulas. Cik litru ir 2 pudelēs?', 'В бутылку входит 3 литра сока. Сколько литров в 2 бутылках?'],
    2: ['The cat’s bottles hold 2 litres each. How much in 3?', 'Katrā kaķa pudelē ir 2 litri. Cik ir 3 pudelēs?', 'В каждой бутылке кота 2 литра. Сколько литров в 3 бутылках?'],
    3: ['Anna fills bottles with 4 litres each. How much in 2?', 'Anna katrā pudelē ielej 4 litrus. Cik ir 2 pudelēs?', 'Анна наливает в каждую бутылку 4 литра. Сколько в 2 бутылках?'],
    4: ['Each bottle holds 3 litres. How much in Max’s 3?', 'Katrā pudelē ir 3 litri. Cik ir 3 Maksa pudelēs?', 'В каждой бутылке 3 литра. Сколько в 3 бутылках Макса?'],
    5: ['Every big bottle holds 5 litres. How much in 2?', 'Katrā lielajā pudelē ir 5 litri. Cik ir 2 pudelēs?', 'В каждой большой бутылке 5 литров. Сколько в 2 бутылках?'],
    6: ['Each picnic bottle holds 2 litres. How many litres in 4 bottles?', 'Katrā piknika pudelē ir 2 litri. Cik litru ir 4 pudelēs?', 'В каждой бутылке для пикника 2 литра. Сколько литров в 4 бутылках?'],
    7: ['Each bottle holds 4 litres. How many litres do 3 hold?', 'Katrā pudelē ir 4 litri. Cik litru ir 3 pudelēs?', 'В каждой бутылке 4 литра. Сколько литров в 3 бутылках?'],
    8: ['Anna’s lemonade bottles hold 3 litres each. How much in 4?', 'Annas limonādes pudelēs ir pa 3 litriem. Cik ir 4 pudelēs?', 'У Анны в каждой бутылке 3 литра лимонада. Сколько в 4 бутылках?'],
    9: ['Cat party. Each bottle holds 2 litres. How much in 5?', 'Kaķu ballīte. Katrā pudelē ir 2 litri. Cik ir 5 pudelēs?', 'Кошачий праздник. В каждой бутылке 2 литра. Сколько в 5 бутылках?'],
  },
  'explore-9': {
    0: ['The cat draws 1 row of 4 stars. How many?', 'Kaķis uzzīmē 1 rindu pa 4 zvaigznēm. Cik?', 'Кот рисует 1 ряд по 4 звезды. Сколько всего?'],
    1: ['Max has 3 boxes with 0 shells each. How many shells?', 'Maksam ir 3 kastes pa 0 gliemežvākiem. Cik gliemežvāku?', 'У Макса 3 коробки, в каждой 0 ракушек. Сколько ракушек?'],
    2: ['Anna asks: what is 7 × 1?', 'Anna jautā: cik ir 7 × 1?', 'Анна спрашивает: сколько будет 7 × 1?'],
    4: ['The cat’s machine turns 20 into 20. Which rule?', 'Kaķa mašīna pārvērš 20 par 20. Kāds likums?', 'Машина кота превращает 20 в 20. Какое правило?'],
    5: ['The cat counts 5 bags of 10 coins. How many?', 'Kaķis skaita 5 maisiņus pa 10 monētām. Cik monētu?', 'Кот считает 5 мешочков по 10 монет. Сколько монет?'],
    6: ['How many groups of 10 give Anna 60?', 'Cik grupu pa 10 vajag, lai Annai būtu 60?', 'Сколько групп по 10 дадут Анне 60?'],
    8: ['The cat gets 8 × 0 fish. How many?', 'Kaķis dabū 8 × 0 zivis. Cik tas ir?', 'Рыбки для кота: 8 × 0. Сколько это?'],
    9: ['Minka’s machine turns 9 into 0. Which rule?', 'Minkas mašīna pārvērš 9 par 0. Kāds likums?', 'Машина Минки превращает 9 в 0. Какое правило?'],
  },
  'explore-10': {
    0: ['Anna lines up 2 rows of 6 books. How many books?', 'Anna saliek 2 rindas pa 6 grāmatām. Cik grāmatu?', 'Анна ставит 2 ряда по 6 книг. Сколько книг?'],
    1: ['Max sets out 4 rows of 5 flower pots. How many?', 'Makss noliek 4 rindas pa 5 puķu podiem. Cik podu?', 'Макс ставит 4 ряда по 5 цветочных горшков. Сколько горшков?'],
    2: ['The cat hides 3 bags with 7 coins each. How many?', 'Kaķis paslēpj 3 maisiņus pa 7 monētām. Cik monētu?', 'Кот спрятал 3 мешочка по 7 монет. Сколько всего монет?'],
    3: ['How many bags of 4 coins give Max 24?', 'Cik maisiņu pa 4 monētām vajag, lai Maksam būtu 24?', 'Сколько мешочков по 4 монеты нужно, чтобы у Макса было 24?'],
    4: ['Anna has 10 vases, but each holds 0 flowers. How many flowers?', 'Annai ir 10 vāzes, bet katrā ir 0 puķu. Cik puķu kopā?', 'У Анны 10 ваз, но в каждой 0 цветков. Сколько цветков?'],
    6: ['Max reckons 8 × 5 is 40. Is he right?', 'Makss domā, ka 8 × 5 ir 40. Vai viņam ir taisnība?', 'Макс думает, что 8 × 5 = 40. Он прав?'],
    7: ['Minka wrote 6 × 4 is 20. Can you fix it?', 'Minka uzrakstīja: 6 × 4 ir 20. Vai izlabosi?', 'Минка написала 6 × 4 = 20. Исправишь?'],
    8: ['The cat’s machine turns 6 into 18. Which rule?', 'Kaķa mašīna pārvērš 6 par 18. Kāds likums?', 'Машина кота превращает 6 в 18. Какое правило?'],
    9: ['Anna saves in 5s: 20, 25, 30, 35. Next?', 'Anna krāj pa 5: 20, 25, 30, 35. Tālāk?', 'Анна копит по 5: 20, 25, 30, 35. Дальше?'],
  },
};
export const EASY_MULTIPLICATION_SAY = Object.fromEntries(Object.entries(SAY).map(([slug, lines]) => [id(slug), lines]));

export const EASY_MULTIPLICATION = {
  [id('rows')]: {
    title: W('Count equal groups', 'Saskaiti vienādas grupas', 'Посчитай равные группы'),
    description: W('Count plates, vases and rows that all hold the same number.', 'Saskaiti šķīvjus, vāzes un rindas, kur visur ir vienāds skaits.', 'Посчитай тарелки, вазы и ряды, где везде поровну.'),
    challenge: { title: W('Five baskets', 'Pieci grozi', 'Пять корзин'), description: W('One bigger set of groups, before the timer runs out.', 'Lielākas grupas, pirms beidzas laiks.', 'Группы побольше, пока не вышло время.') },
    hint: HINT.rows,
    practice: [
      pic(W('The cat makes 2 rows of 2 toy mice. How many mice?', 'Kaķis saliek 2 rindas pa 2 rotaļu pelēm. Cik peļu kopā?', 'Кот кладёт 2 ряда по 2 игрушечные мышки. Сколько всего мышек?'), 2, 2, 'mouse', [4, 3, 6], countUp(2, 2)),
      group('plate', 3, 'cookie', 2),
      group('vase', 4, 'plant', 2, J),
      group('basket', 4, 'ball', 3, T),
    ],
    stretch: group('basket', 5, 'ball', 3),
    boss: [group('plate', 5, 'cookie', 2), group('shelf', 3, 'book', 4, J), group('box', 6, 'shell', 3, T)],
    extra: [group('bag', 4, 'coin', 2, J), group('vase', 2, 'plant', 5)],
  },
  [id('groups')]: {
    title: W('Add the same again', 'Pieskaiti to pašu vēlreiz', 'Прибавляй одно и то же'),
    description: W('Add the same number again and again, one time for each group.', 'Pieskaiti vienu un to pašu skaitli atkal un atkal, reizi par grupu.', 'Прибавляй одно и то же число, по разу на каждую группу.'),
    challenge: { title: W('Five groups of three', 'Piecas grupas pa trim', 'Пять групп по три'), description: W('One longer sum of equal groups, before the timer runs out.', 'Garāka vienādu grupu summa, pirms beidzas laiks.', 'Сумма подлиннее, пока не вышло время.') },
    hint: HINT.repeated,
    practice: [
      holdsSum(2, 'star', 2),
      holdsSum(3, 'shell', 2, J),
      bagsOf(4, 'shell', 2),
      holdsSum(3, 'coin', 5, T),
    ],
    stretch: bagsOf(5, 'star', 3),
    boss: [
      holdsSum(4, 'ball', 5),
      group('vase', 5, 'plant', 4, { review: id('rows'), ...J }),
      bagsOf(6, 'ball', 3, T),
    ],
    extra: [group('plate', 4, 'cookie', 5, { review: id('rows'), ...J }), holdsSum(2, 'book', 5)],
  },
  [id('explore-3')]: {
    title: W('Use the × sign', 'Lieto zīmi ×', 'Знак умножения'),
    description: W('Write equal groups with ×: 3 groups of 2 is 3 × 2.', 'Pieraksti vienādas grupas ar ×: 3 grupas pa 2 ir 3 × 2.', 'Пиши равные группы со знаком ×: 3 группы по 2.'),
    challenge: { title: W('Times or plus?', 'Reizināt vai saskaitīt?', 'Умножить или прибавить?'), description: W('Spot which sign makes more, before the timer runs out.', 'Pamani, kura zīme dod vairāk, pirms beidzas laiks.', 'Заметь, где получается больше, пока не вышло время.') },
    hint: HINT.sign,
    practice: [
      pic(W('3 groups of 2 stars is 3 × 2. How many?', '3 grupas pa 2 zvaigznēm ir 3 × 2. Cik kopā?', '3 группы по 2 звезды — это 3 × 2. Сколько?'), 3, 2, 'star', [6, 5, 8], groupsMake(3, 2)),
      pic(W('4 × 2 shows these shells. How many shells?', '4 × 2 rāda šos gliemežvākus. Cik to ir?', '4 × 2 — это вот эти ракушки. Сколько их?'), 4, 2, 'shell', [8, 6, 10], groupsMake(4, 2), J),
      mc(W('Anna lays 4 rows of 5 coins. Which one fits?', 'Anna saliek 4 rindas pa 5 monētām. Kurš pieraksts der?', 'Анна кладёт 4 ряда по 5 монет. Какая запись подходит?'), ['4 × 5', '4 + 5', '4 × 4'],
        W('4 rows with 5 in each are 4 groups of 5. 4 × 5 = 20.', '4 rindas pa 5 ir 4 grupas pa 5. 4 × 5 = 20.', '4 ряда по 5 — это 4 группы по 5. 4 × 5 = 20.')),
      claim('4 × 3 = 7', false, W('Anna says 4 × 3 is 7. Is Anna right?', 'Anna saka, ka 4 × 3 ir 7. Vai tā ir taisnība?', 'Анна говорит, что 4 × 3 = 7. Она права?'),
        W('No. Four groups of 3 are 3, 6, 9, 12. 4 × 3 = 12.', 'Nē. Četras grupas pa 3 ir 3, 6, 9, 12. 4 × 3 = 12.', 'Нет. Четыре группы по 3: 3, 6, 9, 12. 4 × 3 = 12.')),
    ],
    stretch: compare('10 × 2', '10 + 2', W('Which is more, 10 × 2 or 10 + 2?', 'Kas ir vairāk: 10 × 2 vai 10 + 2?', 'Что больше: 10 × 2 или 10 + 2?'),
      W('10 groups of 2 make 20, but 10 and 2 make 12. 10 × 2 = 20.', '10 grupas pa 2 ir 20, bet 10 un 2 kopā ir 12. 10 × 2 = 20.', '10 групп по 2 — это 20, а 10 и 2 вместе — это 12. 10 × 2 = 20.')),
    boss: [
      mc(W('The cat gets 5 × 3 treats. How many treats?', 'Kaķis dabū 5 × 3 kārumus. Cik kārumu kopā?', 'Кот получает лакомства: 5 × 3. Сколько всего?'), [15, 8, 12], groupsMake(5, 3)),
      mc(W('Max adds 5 + 5 + 5 + 5. How much?', 'Makss saskaita 5 + 5 + 5 + 5. Cik sanāk?', 'Макс складывает 5 + 5 + 5 + 5. Сколько?'), [20, 15, 25], countUp(4, 5), { review: id('groups') }),
      maxSays(5, 5, 10, {}),
    ],
    extra: [group('bag', 6, 'coin', 2, { review: id('groups'), ...J }), holdsSum(5, 'cookie', 4, { review: id('groups'), ...T })],
  },
  [id('explore-4')]: {
    title: W('Count in 2s, 5s, 10s', 'Skaiti pa 2, 5, 10', 'Считай по 2, 5, 10'),
    description: W('Skip count by jumping the same amount from number to number.', 'Skaiti ar vienādiem lēcieniem no skaitļa uz skaitli.', 'Считай одинаковыми прыжками от числа к числу.'),
    challenge: { title: W('Jumps of ten', 'Lēcieni pa desmit', 'Прыжки по десять'), description: W('Fill two gaps in the line before the timer runs out.', 'Aizpildi divus tukšumus, pirms beidzas laiks.', 'Заполни два пропуска, пока не вышло время.') },
    hint: HINT.skip,
    practice: [
      rows(4, 'star', 2, { review: id('explore-3'), hint: HINT.sign }),
      pic(W('Count in 5s: 3 rows of 5 balls. How many?', 'Skaiti pa 5: 3 rindas pa 5 bumbām. Cik bumbu?', 'Считай по 5: 3 ряда по 5 мячей. Сколько мячей?'), 3, 5, 'ball', [15, 10, 20], countUp(3, 5), J),
      chain([4, 6, 8, 10], 12, [11, 14], countsIn(2, [4, 6, 8, 10])),
      chain([5, 10, 15, 20], 25, [21, 30], countsIn(5, [5, 10, 15, 20]), T),
    ],
    stretch: repair([10, null, 30, null, 50], [20, 40], [25, 35],
      W('Count in 10s up to 50. Fill both gaps.', 'Skaiti pa 10 līdz 50. Aizpildi abas vietas.', 'Считай по 10 до 50. Заполни оба пропуска.'),
      W('The order is 10, 20, 30, 40, 50. Each jump is 10. 40 + 10 = 50.', 'Secība ir 10, 20, 30, 40, 50. Katrs lēciens ir 10. 40 + 10 = 50.', 'Порядок: 10, 20, 30, 40, 50. Прыжок равен 10. 40 + 10 = 50.')),
    boss: [
      chain([30, 40, 50, 60], 70, [65, 80], countsIn(10, [30, 40, 50, 60])),
      chain([50, 45, 40, 35], 30, [25, 34], W('Count back in 5s: 50, 45, 40, 35. Next?', 'Skaiti atpakaļ pa 5: 50, 45, 40, 35. Nākamais?', 'Считай назад по 5: 50, 45, 40, 35. Дальше?'), J),
      claim('45 + 5 = 55', false, W('Max counts in 5s: 35, 40, 45, 55. Right?', 'Makss skaita pa 5: 35, 40, 45, 55. Pareizi?', 'Макс считает по 5: 35, 40, 45, 55. Верно?'),
        W('No. After 45 comes 50. 45 + 5 = 50.', 'Nē. Pēc 45 nāk 50. 45 + 5 = 50.', 'Нет. После 45 идёт 50. 45 + 5 = 50.')),
    ],
    extra: [group('plate', 5, 'cookie', 3, { review: id('rows'), ...J }), chain([2, 4, 6, 8], 10, [9, 12], countsIn(2, [2, 4, 6, 8]), { ...T })],
  },
  [id('explore-5')]: {
    title: W('Rows and swapping', 'Rindas un maiņa vietām', 'Ряды и перестановка'),
    description: W('Turn rows around and see that the total stays the same.', 'Pagriez rindas un redzi, ka kopskaits nemainās.', 'Поверни ряды и увидишь, что всего столько же.'),
    challenge: { title: W('Swap and answer', 'Samaini un atbildi', 'Поменяй и ответь'), description: W('Swap a bigger fact before the timer runs out.', 'Samaini lielāku reizinājumu, pirms beidzas laiks.', 'Переставь пример побольше, пока не вышло время.') },
    hint: HINT.arrays,
    practice: [
      rows(2, 'ball', 4),
      pic(W('The same balls, turned: 4 rows of 2. How many?', 'Tās pašas bumbas, pagrieztas: 4 rindas pa 2. Cik?', 'Те же мячи, но повёрнуты: 4 ряда по 2. Сколько?'), 4, 2, 'ball', [8, 6, 10], swapped(4, 2), J),
      rows(3, 'star', 5),
      pic(W('Now 5 rows of 3 stars. How many?', 'Tagad 5 rindas pa 3 zvaigznēm. Cik?', 'Теперь 5 рядов по 3 звезды. Сколько?'), 5, 3, 'star', [15, 12, 18], swapped(5, 3), T),
    ],
    stretch: turned(5, 4, {}),
    boss: [
      claim('10 × 3 = 30', true, W('3 × 10 is 30. Is 10 × 3 also 30?', '3 × 10 ir 30. Vai 10 × 3 arī ir 30?', '3 × 10 = 30. А 10 × 3 тоже 30?'),
        W('Yes. Swapping the order keeps the total. 10 × 3 = 30.', 'Jā. Mainot secību, kopskaits nemainās. 10 × 3 = 30.', 'Да. От перестановки общее число не меняется. 10 × 3 = 30.')),
      chain([10, 15, 20, 25], 30, [26, 35], countsIn(5, [10, 15, 20, 25]), { review: id('explore-4') }),
      turnedBal(6, 3, J),
    ],
    extra: [rows(5, 'plant', 4, { review: id('rows'), ...J }), turned(2, 5, { ...T })],
  },
  [id('explore-6')]: {
    title: W('Facts for 2, 5, 10', 'Reizinām ar 2, 5, 10', 'Умножаем на 2, 5, 10'),
    description: W('Learn times 2, 5 and 10 by doubling and jumping.', 'Mācies reizināt ar 2, 5 un 10, dubultojot un lecot.', 'Учись умножать на 2, 5 и 10: удваивай и прыгай.'),
    challenge: { title: W('Minka and tens', 'Minka un desmiti', 'Минка и десятки'), description: W('Repair a times ten line before the timer runs out.', 'Izlabo rindu ar desmitiem, pirms beidzas laiks.', 'Исправь строку с десятками, пока не вышло время.') },
    hint: HINT.easyFacts,
    practice: [
      rows(4, 'shell', 2),
      rows(3, 'coin', 5, J),
      product(6, 2, {}),
      product(7, 5, T),
    ],
    stretch: minkaFix(6, 10, 16, [50, 66], {}),
    boss: [
      turnedBal(2, 9, { review: id('explore-5'), hint: HINT.arrays }),
      mc(join(holds('bag', 7, 'coin', 10), howMany('coin')), [70, 17, 60], times(7, 10)),
      mc(join(holds('vase', 9, 'plant', 5), howMany('plant')), [45, 14, 40], times(9, 5), T),
    ],
    extra: [bal('? × 5', 20, [4, 5, 3], W('Which number is missing: ? × 5 = 20?', 'Kāds skaitlis trūkst: ? × 5 = 20?', 'Какое число пропущено: ? × 5 = 20?'), hidden(5, 20), {}),
      maxSays(8, 2, 16, {})],
  },
  [id('explore-7')]: {
    title: W('3s, 4s and doubles', 'Ar 3, ar 4 un dubulti', 'На 3, на 4 и удвоения'),
    description: W('Get times 3 from doubling, and times 4 by doubling twice.', 'Iegūsti reizinājumu ar 3 un 4, dubultojot skaitli.', 'Получай умножение на 3 и 4 через удвоение.'),
    challenge: { title: W('The times machine', 'Reizināšanas mašīna', 'Машина умножения'), description: W('Find the machine rule before the timer runs out.', 'Atrodi mašīnas likumu, pirms beidzas laiks.', 'Найди правило машины, пока не вышло время.') },
    hint: HINT.threes,
    practice: [
      rows(2, 'shell', 4),
      pic(W('One more row makes 3 rows of 4 shells. How many?', 'Pieliekot vēl vienu rindu, ir 3 rindas pa 4 gliemežvākiem. Cik?', 'Ещё один ряд, и стало 3 ряда по 4 ракушки. Сколько?'), 3, 4, 'shell', [12, 8, 16],
        W('Double 4 is 8, and one more 4 makes 12. 3 × 4 = 12.', 'Divreiz 4 ir 8, un vēl 4 ir 12. 3 × 4 = 12.', 'Дважды 4 — это 8, и ещё 4 — это 12. 3 × 4 = 12.'), J),
      pic(W('Double 2 rows: 4 rows of 4 balls. How many?', 'Dubulto 2 rindas: 4 rindas pa 4 bumbām. Cik?', 'Удвой 2 ряда: 4 ряда по 4 мяча. Сколько?'), 4, 4, 'ball', [16, 12, 20],
        W('Two rows hold 8, and 8 doubled is 16. 4 × 4 = 16.', 'Divās rindās ir 8, un divreiz 8 ir 16. 4 × 4 = 16.', 'В двух рядах 8, а дважды 8 — это 16. 4 × 4 = 16.')),
      mc(W('What is 3 × 6? Double, then add.', 'Cik ir 3 × 6? Dubulto un pieskaiti.', 'Сколько будет 3 × 6? Удвой и прибавь.'), [18, 12, 24],
        W('Double 6 is 12, and one more 6 makes 18. 3 × 6 = 18.', 'Divreiz 6 ir 12, un vēl 6 ir 18. 3 × 6 = 18.', 'Дважды 6 — это 12, и ещё 6 — это 18. 3 × 6 = 18.'), T),
    ],
    stretch: machine(5, 15, ['×3', '+3', '×4'], W('Max’s machine turns 5 into 15. Which rule?', 'Maksa mašīna pārvērš 5 par 15. Kāds likums?', 'Машина Макса превращает 5 в 15. Какое правило?'),
      W('Three groups of 5 make 15. 5 × 3 = 15.', 'Trīs grupas pa 5 ir 15. 5 × 3 = 15.', 'Три группы по 5 дают 15. 5 × 3 = 15.')),
    boss: [
      rows(4, 'mouse', 8),
      product(8, 5, { review: id('explore-6'), hint: HINT.easyFacts, ...J }),
      claim('4 × 9 = 36', true, W('Max says 4 × 9 is 36. Is Max right?', 'Makss saka, ka 4 × 9 ir 36. Vai tā ir taisnība?', 'Макс говорит, что 4 × 9 = 36. Это правда?'),
        W('Yes. Double 9 is 18, and double 18 is 36. 4 × 9 = 36.', 'Jā. Divreiz 9 ir 18, un divreiz 18 ir 36. 4 × 9 = 36.', 'Да. Дважды 9 — это 18, дважды 18 — это 36. 4 × 9 = 36.')),
    ],
    extra: [product(4, 7, { ...T }), bal('? × 5', 40, [8, 7, 9], W('Which number is missing: ? × 5 = 40?', 'Kāds skaitlis trūkst: ? × 5 = 40?', 'Какое число пропущено: ? × 5 = 40?'), hidden(5, 40), { review: id('explore-6'), hint: HINT.easyFacts })],
  },
  [id('explore-8')]: {
    bridge: true,
    title: W('Equal bottles in a table', 'Vienādas pudeles tabulā', 'Одинаковые бутылки в таблице'),
    description: W('Find the litres in more bottles that all hold the same.', 'Atrodi, cik litru ir vairākās vienādās pudelēs.', 'Узнай, сколько литров в нескольких одинаковых бутылках.'),
    challenge: { title: W('A bigger bottle order', 'Lielāks pudeļu pasūtījums', 'Заказ побольше'), description: W('Fill one more table row before the timer runs out.', 'Aizpildi vēl vienu rindu, pirms beidzas laiks.', 'Заполни ещё одну строку, пока не вышло время.') },
    hint: W('Every bottle holds the same. Add one bottle’s litres once for each bottle.', 'Katrā pudelē ir tikpat. Pieskaiti vienas pudeles litrus tik reižu, cik ir pudeļu.', 'В каждой бутылке поровну. Прибавляй литры одной бутылки столько раз, сколько бутылок.'),
    reviewSlot: 4,
  },
  [id('explore-9')]: {
    title: W('× 1, × 0 and gaps', '× 1, × 0 un tukšumi', '× 1, × 0 и пропуски'),
    description: W('See what × 1 and × 0 do, then find a missing number.', 'Uzzini, ko dara × 1 un × 0, un atrodi trūkstošo skaitli.', 'Узнай, что делают × 1 и × 0, и найди пропуск.'),
    challenge: { title: W('Coin bags', 'Monētu maisiņi', 'Мешочки монет'), description: W('Find how many bags before the timer runs out.', 'Atrodi maisiņu skaitu, pirms beidzas laiks.', 'Узнай число мешочков, пока не вышло время.') },
    hint: HINT.gaps,
    practice: [
      rows(1, 'star', 4),
      mc(W('3 boxes hold 0 shells each. How many shells?', '3 kastēs ir pa 0 gliemežvākiem. Cik to ir?', 'В 3 коробках по 0 ракушек. Сколько ракушек?'), [0, 3, 1],
        W('Empty boxes hold nothing. 3 × 0 = 0.', 'Tukšās kastēs nav nekā. 3 × 0 = 0.', 'В пустых коробках ничего нет. 3 × 0 = 0.'), J),
      product(7, 1, {}),
      gap(3, 12, gapQ(3, 12), T),
    ],
    stretch: gap(5, 35, W('Max puts 35 coins in bags of 5. How many bags?', 'Makss liek 35 monētas maisiņos pa 5. Cik maisiņu?', 'Макс кладёт 35 монет в мешочки по 5. Сколько мешочков?')),
    boss: [
      rule(20, 20, ['×1', '+1', '×0'], {}),
      mc(join(holds('bag', 5, 'coin', 10), howMany('coin')), [50, 15, 40], times(5, 10), { review: id('explore-6'), hint: HINT.easyFacts, ...T }),
      gap(10, 60, gapQ(10, 60), J),
    ],
    extra: [product(8, 0, { ...T }), rule(9, 0, ['×0', '×1', '−1'], {})],
  },
  [id('explore-10')]: {
    title: W('Multiplication stories', 'Reizināšanas stāsti', 'Истории на умножение'),
    description: W('Use groups, rows, facts and gaps in short stories.', 'Lieto grupas, rindas, reizinājumus un tukšumus īsos stāstos.', 'Группы, ряды, примеры и пропуски в коротких историях.'),
    challenge: { title: W('Minka’s bags', 'Minkas maisiņi', 'Мешочки Минки'), description: W('Repair Minka’s count before the timer runs out.', 'Izlabo Minkas aprēķinu, pirms beidzas laiks.', 'Исправь счёт Минки, пока не вышло время.') },
    hint: HINT.stories,
    practice: [
      group('shelf', 2, 'book', 6),
      group('vase', 4, 'plant', 5, J),
      mc(join(holds('bag', 3, 'coin', 7), howMany('coin')), [21, 10, 14], times(3, 7)),
      gap(4, 24, W('How many bags of 4 coins make 24?', 'Cik maisiņu pa 4 monētām ir 24?', 'Сколько мешочков по 4 монеты дают 24?'), {}),
    ],
    stretch: minkaFix(6, 4, 20, [26, 28], {}),
    boss: [
      mc(W('10 vases hold 0 flowers each. How many?', '10 vāzēs ir pa 0 puķēm. Cik to ir?', 'В 10 вазах по 0 цветков. Сколько цветков?'), [0, 10, 1],
        W('Every vase is empty. 10 × 0 = 0.', 'Visas vāzes ir tukšas. 10 × 0 = 0.', 'Все вазы пустые. 10 × 0 = 0.'), { review: id('explore-9'), hint: HINT.gaps }),
      mc(W('Anna reads 5 pages a day. How many in 7 days?', 'Anna lasa 5 lappuses dienā. Cik 7 dienās?', 'Анна читает 5 страниц в день. Сколько за 7 дней?'), [35, 12, 30], times(7, 5)),
      maxSays(8, 5, 40, {}),
    ],
    extra: [rule(6, 18, ['×3', '+3', '×2'], { review: id('explore-7'), hint: HINT.threes }), chain([20, 25, 30, 35], 40, [36, 45], countsIn(5, [20, 25, 30, 35]), { review: id('explore-4'), hint: HINT.skip, ...T })],
  },
};
