import { W, build, match, strip, line, compare, equal, pick, claim, fix, sort } from './fraction-makers.mjs';
import { lvCount, ruForm } from './count-forms.mjs';

/** Medium fractions (ages 8-11): unit fractions, several parts, lines and strips, amounts, then decimals. */
const model = { rep: 'fraction-model' };
const comparing = { help: 'fraction_compare_unit' };
const sameTop = { help: 'fraction_compare_same_numerator' };
const half = { help: 'fraction_compare_half' };
const link = { help: 'fraction_decimal_link' };

const share = (n, d) => W(`The whole has ${d} equal parts, and ${n} of them ${n === 1 ? 'is' : 'are'} colored: ${n}/${d}.`,
  `Veselajā ir ${d} vienādas daļas, un ${n} no tām ir ${lvCount(n, 'iekrāsota', 'iekrāsotas')}: ${n}/${d}.`,
  `Равных частей всего ${d}, из них ${ruForm(n, 'закрашена', 'закрашены', 'закрашено')} ${n}. Это ${n}/${d}.`);
const color = (n, d, o) => build(o?.q ?? W(`Color ${n}/${d} of the whole.`, `Iekrāso ${n}/${d} no veselā.`, `Закрась ${n}/${d} целого.`), n, d, share(n, d), o);
const pie = (n, d, wrong, o) => pick(o?.q ?? W('What fraction of the whole is colored?', 'Kāda daļa no veselā ir iekrāsota?', 'Какая часть целого закрашена?'),
  `${n}/${d}`, wrong, share(n, d), { pie: [n, d], ...o });
const fit = (a, b, o) => match(o?.q ?? W(`Match ${a[0]}/${a[1]} and ${b[0]}/${b[1]} to their pictures.`, `Savieno ${a[0]}/${a[1]} un ${b[0]}/${b[1]} ar zīmējumiem.`, `Соедини ${a[0]}/${a[1]} и ${b[0]}/${b[1]} с рисунками.`),
  [a, b], W('Count the equal parts for the bottom number and the colored parts for the top number.',
    'Vienādo daļu skaits ir saucējs, iekrāsoto daļu skaits ir skaitītājs.',
    'Число равных частей даёт знаменатель, число закрашенных — числитель.'), o);
const larger = (a, b, exp, o) => compare(o?.q ?? W(`Which is larger, ${[a, b].sort().join(' or ')}?`, `Kura daļa ir lielāka: ${[a, b].sort().join(' vai ')}?`, `Что больше: ${[a, b].sort().join(' или ')}?`), a, b, exp, o);
const shade = (a, d, o) => strip(o?.q ?? W(`Shade ${a}/${d} of the strip.`, `Iekrāso ${a}/${d} no joslas.`, `Закрась ${a}/${d} полоски.`), a, d,
  W(`The strip has ${d} equal parts, and ${a} of them make ${a}/${d}.`, `Joslā ir ${d} vienādas daļas, un ${a} no tām veido ${a}/${d}.`, `На полоске равных частей: ${d}. Если закрасить ${a}, получится ${a}/${d}.`), o);
const place = (n, d, o = {}) => {
  const steps = o.divisions ?? d, at = n * steps / d;
  return line(o.q ?? (steps === d ? W(`Place ${n}/${d} on the number line.`, `Atzīmē ${n}/${d} uz skaitļu taisnes.`, `Поставь ${n}/${d} на числовой прямой.`)
    : W(`Place ${n}/${d} on a line with ${steps} equal steps.`, `Atzīmē ${n}/${d} uz taisnes ar ${steps} vienādiem soļiem.`, `Поставь ${n}/${d} на прямой, где ${steps} равных шагов.`)), n, d,
  steps === d ? W(`From 0 count ${at} of the ${steps} equal steps to reach ${n}/${d}.`, `No 0 noskaiti ${at} no ${steps} vienādajiem soļiem, lai nonāktu pie ${n}/${d}.`, `От 0 отсчитай шаги: ${at} из ${steps}. Это точка ${n}/${d}.`)
    : W(`On this line ${n}/${d} is the same point as ${at}/${steps}.`, `Uz šīs taisnes ${n}/${d} ir tas pats punkts, kas ${at}/${steps}.`, `На этой прямой ${n}/${d} — та же точка, что и ${at}/${steps}.`), o);
};
const remake = (n, d, parts, o) => strip(o?.q ?? W(`Make a strip equal to ${n}/${d}.`, `Izveido joslā daļu, kas vienāda ar ${n}/${d}.`, `Собери на полоске часть, равную ${n}/${d}.`), n, d,
  W(`With ${parts} parts you need ${n * parts / d} of them: ${n}/${d} = ${n * parts / d}/${parts}.`, `Ja daļu ir ${parts}, vajag ${n * parts / d} no tām: ${n}/${d} = ${n * parts / d}/${parts}.`, `Если частей ${parts}, нужно закрасить ${n * parts / d}: ${n}/${d} = ${n * parts / d}/${parts}.`), { equal: [parts], ...o });

// Decimal boards keep the payloads laid out by the decimal pilot; only their words and learning data change.
const dec = (n, digits, lv) => `${Math.floor(n / 100)}${lv ? ',' : '.'}${String(n % 100).padStart(2, '0').slice(0, digits)}`;
const board = (p, q, exp, o = {}) => ({ type: p.type, payload: p.payload, helpTemplate: p.helpTemplate, q, exp,
  rep: p.type === 'decimal_grid' ? 'fraction-model' : 'objects', ...o });
const blocks = (n, digits, lv) => `${Math.floor(n / 100)} × 1 + ${Math.floor(n % 100 / 10)} × ${dec(10, 1, lv)}${digits === 2 ? ` + ${n % 10} × ${dec(1, 2, lv)}` : ''} = ${dec(n, digits, lv)}.`;
const built = (n, digits) => W(`Multiply each digit by its place value: ${blocks(n, digits)}`, `Reizini katru ciparu ar tā vietas vērtību: ${blocks(n, digits, true)}`, `Умножь каждую цифру на значение её разряда: ${blocks(n, digits, true)}`);
const tenth = (p, q, o) => {
  const n = p.payload.hundredths / 10, d = dec(n * 10, 1), c = dec(n * 10, 1, true);
  return board(p, q, W(`${n} of 10 equal parts are ${n}/10 = ${d}.`, `${n} no 10 vienādām daļām ir ${n}/10 = ${c}.`, `Из 10 равных частей взято ${n}: ${n}/10 = ${c}.`), o);
};
const hundredth = (p, q, o) => {
  const { hundredths: n, digits } = p.payload;
  return board(p, q, p.type === 'decimal_grid'
    ? W(`${n} of the 100 small squares are ${n}/100 = ${dec(n, 2)}.`, `${n} no 100 mazajiem kvadrātiņiem ir ${n}/100 = ${dec(n, 2, true)}.`, `Из 100 маленьких квадратиков взято ${n}: ${n}/100 = ${dec(n, 2, true)}.`)
    : built(n, digits), o);
};
const shadeDecimal = (n, digits) => W(`Shade ${dec(n, digits)} of the whole.`, `Iekrāso ${dec(n, digits, true)} no veselā.`, `Закрась ${dec(n, digits, true)} целого.`);
const buildDecimal = (n, digits) => W(`Build ${dec(n, digits)}.`, `Izveido skaitli ${dec(n, digits, true)}.`, `Собери число ${dec(n, digits, true)}.`);
const bundle = (p, o) => {
  const n = p.payload.hundredths;
  return board(p, o.q ?? W(`Bundle ten hundredths of ${dec(n, 2)} into one tenth.`, `Skaitlī ${dec(n, 2, true)} apvieno desmit simtdaļas vienā desmitdaļā.`, `В числе ${dec(n, 2, true)} объедини десять сотых в одну десятую.`),
    W(`Ten hundredths and one tenth are the same amount, so the total stays ${dec(n, 2)}.`, `Desmit simtdaļas un viena desmitdaļa ir tikpat daudz, tāpēc kopā paliek ${dec(n, 2, true)}.`, `Десять сотых и одна десятая — одно и то же, поэтому всего остаётся ${dec(n, 2, true)}.`), o);
};
const split = (p, o) => {
  const n = p.payload.hundredths;
  return board(p, o.q ?? W(`Split one tenth of ${dec(n, 2)} into ten hundredths.`, `Skaitlī ${dec(n, 2, true)} sadali vienu desmitdaļu desmit simtdaļās.`, `В числе ${dec(n, 2, true)} разменяй одну десятую на десять сотых.`),
    W(`One tenth becomes ten hundredths, and the total stays ${dec(n, 2)}.`, `Viena desmitdaļa kļūst par desmit simtdaļām, un kopā paliek ${dec(n, 2, true)}.`, `Одна десятая превращается в десять сотых, а всего остаётся ${dec(n, 2, true)}.`), o);
};

const TENTHS_HINT = W('Ten equal parts make one whole, so each part is one tenth. The first digit after the point counts tenths.',
  'Desmit vienādas daļas veido veselu, tāpēc katra daļa ir viena desmitdaļa. Pirmais cipars aiz komata skaita desmitdaļas.',
  'Десять равных частей составляют целое, значит, каждая часть — одна десятая. Первая цифра после запятой считает десятые.');

export const MEDIUM_FRACTIONS = {
  'medium-fractions-value': {
    title: W('Unit fractions', 'Viena daļa no veselā', 'Одна доля целого'),
    description: W('Meet single parts from halves to tenths and compare their sizes.',
      'Iepazīsti vienu daļu no veselā, sākot ar pusi un beidzot ar desmitdaļu, un salīdzini to lielumu.',
      'Разбирай одну долю от половины до десятой и сравнивай их размеры.'),
    hint: W('The bottom number says how many equal parts make the whole. More parts mean that each part is smaller.',
      'Saucējs rāda, cik vienādu daļu veido veselu. Jo vairāk daļu, jo mazāka katra no tām.',
      'Знаменатель показывает, из скольких равных частей состоит целое. Чем частей больше, тем меньше каждая.'),
    puzzles: () => [
      color(1, 3, { q: W('Anna plants flowers in 1/3 of a garden bed. Color that part.', 'Anna iestāda puķes 1/3 dobes. Iekrāso šo daļu.', 'Анна сажает цветы на 1/3 клумбы. Закрась эту часть.') }),
      pie(1, 5, ['1/4', '5/1'], { q: W('Max painted part of a round sign. What fraction is painted?', 'Makss nokrāsoja daļu apaļas izkārtnes. Kāda daļa ir nokrāsota?', 'Макс покрасил часть круглой вывески. Какая часть покрашена?') }),
      larger('1/5', '1/8', W('A whole cut into 5 parts has bigger parts than a whole cut into 8: 1/5 > 1/8.', 'Veselā ar 5 daļām tās ir lielākas nekā veselā ar 8 daļām: 1/5 > 1/8.', 'Если частей 5, они крупнее, чем когда их 8: 1/5 > 1/8.'), { ...comparing, q: W('The cat may have 1/5 or 1/8 of a fish. Which is more?', 'Kaķis var dabūt 1/5 vai 1/8 zivs. Kas ir vairāk?', 'Коту предлагают 1/5 или 1/8 рыбки. Что больше?') }),
      shade(1, 10, { q: W('Max has painted 1/10 of a long fence. Shade that part of the strip.', 'Makss nokrāsojis 1/10 gara žoga. Iekrāso šo daļu joslā.', 'Макс покрасил 1/10 длинного забора. Закрась эту часть на полоске.') }),
      claim(W('Anna takes 1/8 of a cake and Max 1/6. Does Anna get more?', 'Anna paņem 1/8 kūkas, bet Makss 1/6. Vai Annai tiek vairāk?', 'Анна берёт 1/8 торта, а Макс 1/6. Анне достаётся больше?'), '1/8 > 1/6', false,
        W('Eighths come from more cuts, so they are smaller: 1/6 > 1/8.', 'Astotdaļas rodas no vairāk griezumiem, tāpēc tās ir mazākas: 1/6 > 1/8.', 'Восьмые доли получаются из большего числа кусков, поэтому они меньше: 1/6 > 1/8.'), comparing),
      fit([1, 8], [1, 10], { q: W('Minka mixed up two cards. Match 1/8 and 1/10 to their pictures.', 'Minka sajauca divas kartītes. Savieno 1/8 un 1/10 ar zīmējumiem.', 'Минка перепутала две карточки. Соедини 1/8 и 1/10 с рисунками.'),
        hint: W('Count the equal parts in each picture. That number goes at the bottom of its fraction.', 'Saskaiti vienādās daļas katrā zīmējumā. Šis skaitlis ir attiecīgās daļas saucējs.', 'Посчитай равные части на каждом рисунке. Это число стоит внизу дроби.') }),
      pick(W("The pizza for Max's team has 8 equal slices. What fraction is one slice?", 'Maksa komandas picā ir 8 vienādas šķēles. Kāda daļa ir viena šķēle?', 'В пицце для команды Макса 8 равных кусков. Какую часть составляет один кусок?'), '1/8', ['1/7', '8/1'],
        W('The pizza is the whole, with 8 equal parts. One of them is 1/8.', 'Pica ir veselais ar 8 vienādām daļām. Viena no tām ir 1/8.', 'Пицца — это целое из 8 равных частей. Одна из них — 1/8.'),
        { hint: W('Count how many equal parts the whole has. One part is a fraction with 1 on top and that number at the bottom.', 'Saskaiti, cik vienādu daļu ir veselajam. Vienai daļai skaitītājā ir 1, bet saucējā — daļu skaits.', 'Посчитай, на сколько равных частей разделено целое. Одна часть — это дробь, где вверху 1, а внизу число частей.') }),
      pick(W('The cat is on a diet. Which fish piece is smallest: 1/6, 1/7 or 1/10?', 'Kaķim ir diēta. Kurš zivs gabals ir vismazākais: 1/6, 1/7 vai 1/10?', 'Кот на диете. Какой кусок рыбы самый маленький: 1/6, 1/7 или 1/10?'), '1/10', ['1/6', '1/7'],
        W('Ten parts are the most cuts, so one tenth is the smallest: 1/10 < 1/7 < 1/6.', 'Desmit daļas prasa visvairāk griezumu, tāpēc desmitdaļa ir vismazākā: 1/10 < 1/7 < 1/6.', 'Десять частей — самое мелкое деление, поэтому десятая доля меньше всех: 1/10 < 1/7 < 1/6.'), comparing),
      color(1, 6),
      claim(W('Max cuts 1/9 of a ribbon for a kite and 1/10 for a bookmark. Is the kite piece longer?', 'Makss nogriež 1/9 lentes pūķim un 1/10 grāmatzīmei. Vai pūķa gabals ir garāks?', 'Макс отрезает 1/9 ленты для змея и 1/10 для закладки. Кусок для змея длиннее?'), '1/9 > 1/10', true,
        W('Nine parts are fewer than ten, so each ninth is longer: 1/9 > 1/10.', 'Deviņas daļas ir mazāk nekā desmit, tāpēc devītdaļa ir garāka: 1/9 > 1/10.', 'Девять частей меньше, чем десять, поэтому девятая доля длиннее: 1/9 > 1/10.'), comparing),
    ],
  },
  'medium-fractions-equivalent': {
    title: W('Several equal parts', 'Vairākas vienādas daļas', 'Несколько равных долей'),
    description: W('Build fractions such as 2/5 or 5/8 on strips and number lines.',
      'Veido tādas daļas kā 2/5 vai 5/8 joslās un uz skaitļu taisnēm.',
      'Строй дроби вроде 2/5 и 5/8 на полосках и числовых прямых.'),
    hint: W('The bottom number cuts the whole into equal parts. The top number says how many of those parts you take.',
      'Saucējs sadala veselu vienādās daļās. Skaitītājs pasaka, cik šo daļu ņemt.',
      'Знаменатель делит целое на равные части. Числитель говорит, сколько таких частей взять.'),
    puzzles: () => [
      shade(2, 5, { guided: true, q: W('Anna has read 2/5 of a book on the train. Shade that part of the strip.', 'Anna vilcienā izlasījusi 2/5 grāmatas. Iekrāso šo daļu joslā.', 'Анна прочитала в поезде 2/5 книги. Закрась эту часть на полоске.') }),
      place(4, 5, { guided: true, q: W('The cat has crept 4/5 of the way to its bowl. Mark that spot.', 'Kaķis ir aizlavījies 4/5 ceļa līdz bļodiņai. Atzīmē šo vietu.', 'Кот прокрался 4/5 пути до миски. Отметь это место.') }),
      shade(5, 8, { guided: true, q: W("Max's tablet battery is 5/8 full. Show that on the strip.", 'Maksa planšetes baterija ir 5/8 pilna. Attēlo to joslā.', 'Планшет Макса заряжен на 5/8. Покажи это на полоске.') }),
      place(5, 6),
      pick(W('Minka spilled paint on a paper circle. What part is colored?', 'Minka uzlēja krāsu uz papīra apļa. Kāda daļa ir iekrāsota?', 'Минка пролила краску на бумажный круг. Какая часть закрашена?'), '3/8', ['3/5', '5/8'], share(3, 8), { pie: [3, 8] }),
      larger('1/6', '1/9', W('Fewer parts mean bigger parts: 1/6 > 1/9.', 'Jo mazāk daļu, jo tās lielākas: 1/6 > 1/9.', 'Чем меньше частей, тем они крупнее: 1/6 > 1/9.'), { ...comparing, review: 'medium-fractions-value', q: W('Anna can take 1/6 or 1/9 of the grapes. Which share is larger?', 'Anna drīkst paņemt 1/6 vai 1/9 vīnogu. Kura daļa ir lielāka?', 'Анна может взять 1/6 или 1/9 винограда. Какая доля больше?') }),
      color(7, 10, { q: W('Anna has watered 7/10 of the garden. Color the watered part.', 'Anna aplējusi 7/10 dārza. Iekrāso aplieto daļu.', 'Анна полила 7/10 огорода. Закрась политую часть.') }),
      pick(W('Max eats 5 brownies, each 1/12 of the tray. Which fraction is that?', 'Makss apēd 5 kūciņas, katra ir 1/12 no cepešpannas. Kura daļa tā ir?', 'Макс съел 5 пирожных, каждое — это 1/12 противня. Какая это часть?'), '5/12', ['7/12', '1/5'],
        W('Each part is one twelfth, and there are 5 of them: 5/12.', 'Katra daļa ir viena divpadsmitdaļa, un to ir 5: 5/12.', 'Каждая доля — одна двенадцатая, а таких долей 5: 5/12.')),
      place(7, 8, { q: W('A snail has covered 7/8 of the garden path. Mark it on the line.', 'Gliemezis veicis 7/8 dārza celiņa. Atzīmē to uz taisnes.', 'Улитка проползла 7/8 садовой дорожки. Отметь это на прямой.') }),
      claim(W('Minka says 3/4 is the same as 1/4 + 1/4. Is that right?', 'Minka saka, ka 3/4 ir tas pats, kas 1/4 + 1/4. Vai tā ir taisnība?', 'Минка говорит, что 3/4 — это то же, что 1/4 + 1/4. Это так?'), '3/4 = 1/4 + 1/4', false,
        W('Two quarters are only 2/4. Three quarters need one more: 1/4 + 1/4 + 1/4 = 3/4.', 'Divas ceturtdaļas ir tikai 2/4. Trim ceturtdaļām vajag vēl vienu: 1/4 + 1/4 + 1/4 = 3/4.', 'Две четверти — это только 2/4. Для трёх четвертей нужна ещё одна: 1/4 + 1/4 + 1/4 = 3/4.'), model),
    ],
  },
  'medium-fractions-explore-3': {
    title: W('Fractions on a line', 'Daļas uz skaitļu taisnes', 'Дроби на числовой прямой'),
    description: W('Count equal steps from 0 to 1 and find where each fraction lives.',
      'Skaiti vienādus soļus no 0 līdz 1 un atrodi katras daļas vietu.',
      'Считай равные шаги от 0 до 1 и находи место каждой дроби.'),
    hint: W('Count the equal steps from zero to one for the bottom number. Count your steps from zero for the top number.',
      'Vienādie soļi no nulles līdz vieniniekam dod saucēju. Tavi soļi no nulles dod skaitītāju.',
      'Равные шаги от нуля до единицы дают знаменатель. Твои шаги от нуля дают числитель.'),
    steps: '1111222222',
    puzzles: () => [
      place(1, 3, { guided: true, q: W('The cat is 1/3 of the way up the stairs. Put that on the line.', 'Kaķis uzkāpis 1/3 kāpņu. Atzīmē to uz taisnes.', 'Кот поднялся на 1/3 лестницы. Отметь это на прямой.') }),
      shade(3, 4, { guided: true }),
      place(3, 8, { guided: true, q: W("Max's toy boat has sailed 3/8 across the pond. Where is it on the line?", 'Maksa laiviņa nopeldējusi 3/8 dīķa. Kur tā ir uz taisnes?', 'Кораблик Макса проплыл 3/8 пруда. Где он на прямой?') }),
      place(5, 8),
      pick(W('A line from 0 to 1 has 5 equal steps. Where is step 4?', 'No 0 līdz 1 ir 5 vienādi soļi. Kur ir 4. solis?', 'От 0 до 1 равных шагов: 5. Где конец 4-го шага?'), '4/5', ['4/10', '1/5'],
        W('Each step is 1/5, so 4 steps from zero reach 4/5.', 'Katrs solis ir 1/5, tāpēc 4 soļi no nulles aizved līdz 4/5.', 'Каждый шаг — 1/5, поэтому 4 шага от нуля приводят к 4/5.')),
      color(5, 6, { review: 'medium-fractions-equivalent' }),
      compare(W('Anna is at 5/8 of the trail and Max at 7/8. Which spot is further right?', 'Anna ir pie 5/8 takas, Makss pie 7/8. Kura vieta ir vairāk pa labi?', 'Анна на отметке 5/8 тропы, Макс на 7/8. Какая точка правее?'), '7/8', '5/8',
        W('Both count eighths, and 7 steps go further than 5: 7/8 > 5/8.', 'Abas skaita astotdaļas, un 7 soļi aizved tālāk nekā 5: 7/8 > 5/8.', 'Обе считают восьмые, а 7 шагов дальше, чем 5: 7/8 > 5/8.'), sameTop),
      place(3, 4, { divisions: 8, q: W('The cat naps 3/4 of the way along a bench with 8 equal planks. Mark it.', 'Kaķis snauž 3/4 soliņa garumā. Soliņā ir 8 vienādi dēļi. Atzīmē vietu.', 'Кот дремлет на 3/4 скамейки, в которой 8 равных досок. Отметь место.') }),
      place(2, 5, { q: W('A bee has flown 2/5 of the way to a flower. Mark the point.', 'Bite nolidojusi 2/5 ceļa līdz puķei. Atzīmē šo punktu.', 'Пчела пролетела 2/5 пути до цветка. Отметь эту точку.') }),
      pick(W('A line from 0 to 1 is split into sixths. How many steps?', 'Taisne no 0 līdz 1 sadalīta sestdaļās. Cik tajā soļu?', 'Прямую от 0 до 1 разделили на шестые доли. Сколько шагов?'), '6', ['5', '7'],
        W('Sixths mean 6 equal steps between 0 and 1.', 'Sestdaļas nozīmē 6 vienādus soļus starp 0 un 1.', 'Шестые доли — это 6 равных шагов между 0 и 1.')),
    ],
  },
  'medium-fractions-explore-4': {
    title: W('Equal fractions', 'Vienādas daļas', 'Равные дроби'),
    description: W('Repartition strips to see that different fractions can show one amount.',
      'Pārdali joslas un pamani, ka dažādas daļas var rādīt vienu daudzumu.',
      'Дели полоски иначе и смотри, как разные дроби показывают одно количество.'),
    hint: W('Split or join the parts but keep the same length shaded. Multiply or divide the top and bottom by one number.',
      'Sadali vai apvieno daļas, iekrāsoto garumu nemainot. Skaitītāju un saucēju reizini vai dali ar vienu un to pašu skaitli.',
      'Дели или объединяй части, не меняя закрашенную длину. Числитель и знаменатель умножай или дели на одно и то же число.'),
    steps: '1111222222',
    puzzles: () => [
      remake(1, 2, 4, { guided: true, q: W('Anna has 1/2 of a chocolate bar. Make the same amount from smaller pieces.', 'Annai ir 1/2 šokolādes. Saliec tikpat daudz no mazākiem gabaliem.', 'У Анны 1/2 шоколадки. Собери столько же из долек поменьше.') }),
      place(2, 3, { divisions: 6, guided: true, q: W('Max has walked 2/3 of a path marked in 6 equal steps. Where is Max?', 'Makss nogājis 2/3 ceļa, kas sadalīts 6 vienādos soļos. Kur ir Makss?', 'Макс прошёл 2/3 пути, разделённого на 6 равных шагов. Где Макс?') }),
      remake(3, 4, 8, { guided: true }),
      remake(1, 4, 8, { equal: [8, 12], q: W('The cat ate 1/4 of a fish snack. Show the same amount with smaller parts.', 'Kaķis apēda 1/4 zivju našķa. Parādi tikpat daudz ar sīkākām daļām.', 'Кот съел 1/4 рыбного лакомства. Покажи столько же меньшими долями.') }),
      equal(W("Which fraction with denominator 10 matches Anna's 2/5 of a race?", 'Kura daļa ar saucēju 10 atbilst Annas noskrietajiem 2/5 distances?', 'Какая дробь со знаменателем 10 равна тем 2/5 дистанции, что пробежала Анна?'), '2/5', '4/10', ['2/10', '5/10'],
        W('Each fifth splits into two tenths: 2/5 = 4/10.', 'Katra piektdaļa sadalās divās desmitdaļās: 2/5 = 4/10.', 'Каждая пятая доля делится на две десятые: 2/5 = 4/10.')),
      pick(W("The cat's ladder from 0 to 1 has 8 equal steps. Where is step 3?", 'Kaķa kāpnītēs no 0 līdz 1 ir 8 vienādi pakāpieni. Kur ir 3. pakāpiens?', 'В лесенке кота от 0 до 1 равных ступенек: 8. Где 3-я ступенька?'), '3/8', ['3/5', '5/8'],
        W('Each step is 1/8, so 3 steps from zero reach 3/8.', 'Katrs solis ir 1/8, tāpēc 3 soļi no nulles aizved līdz 3/8.', 'Каждый шаг — 1/8, поэтому 3 шага от нуля приводят к 3/8.'), { review: 'medium-fractions-explore-3' }),
      equal(W('Max painted 6/9 of a fence. Which simpler fraction says the same?', 'Makss nokrāsoja 6/9 žoga. Kura vienkāršāka daļa nozīmē to pašu?', 'Макс покрасил 6/9 забора. Какая дробь попроще означает то же самое?'), '6/9', '2/3', ['1/3', '3/3'],
        W('Join the ninths in groups of three: 6/9 = 2/3.', 'Apvieno devītdaļas pa trim: 6/9 = 2/3.', 'Объедини девятые доли по три: 6/9 = 2/3.')),
      equal(W('Which fraction with denominator 12 equals 3/4?', 'Kura daļa ar saucēju 12 ir vienāda ar 3/4?', 'Какая дробь со знаменателем 12 равна 3/4?'), '3/4', '9/12', ['6/12', '8/12'],
        W('Each quarter splits into three twelfths: 3/4 = 9/12.', 'Katra ceturtdaļa sadalās trīs divpadsmitdaļās: 3/4 = 9/12.', 'Каждая четверть делится на три двенадцатых: 3/4 = 9/12.')),
      claim(W('Max drank 2/6 of a bottle and Anna 1/3. Did they drink the same amount?', 'Makss izdzēra 2/6 pudeles, Anna 1/3. Vai abi izdzēra vienādi?', 'Макс выпил 2/6 бутылки, а Анна 1/3. Они выпили поровну?'), '2/6 = 1/3', true,
        W('Join the sixths in pairs and you get thirds: 2/6 = 1/3.', 'Apvienojot sestdaļas pa pāriem, sanāk trešdaļas: 2/6 = 1/3.', 'Объедини шестые доли парами, и получатся трети: 2/6 = 1/3.')),
      sort(W('Help Minka sort the cards. Which equal 1/2 and which equal 1/4?', 'Palīdzi Minkai šķirot kartītes. Kuras ir vienādas ar 1/2 un kuras ar 1/4?', 'Помоги Минке разложить карточки. Какие равны 1/2, а какие 1/4?'), [[1, 2], [1, 4]], [[2, 4], [3, 12], [4, 8], [2, 8]],
        W('2/4 and 4/8 reduce to 1/2. 3/12 and 2/8 reduce to 1/4.', '2/4 un 4/8 saīsinās līdz 1/2. 3/12 un 2/8 saīsinās līdz 1/4.', '2/4 и 4/8 сокращаются до 1/2. 3/12 и 2/8 сокращаются до 1/4.')),
    ],
  },
  'medium-fractions-explore-5': {
    title: W('Compare fractions', 'Salīdzini daļas', 'Сравнение дробей'),
    description: W('Compare fractions with the same top number, then against one half.',
      'Salīdzini daļas ar vienādu skaitītāju, tad ar pusi.',
      'Сравнивай дроби с одинаковым числителем, а потом с половиной.'),
    hint: W('With equal top numbers, fewer parts in the whole means bigger parts. Otherwise check each side of one half: double the top and compare with the bottom.',
      'Ja skaitītāji vienādi, mazāks saucējs nozīmē lielākas daļas. Citādi salīdzini ar pusi: dubulto skaitītāju un salīdzini ar saucēju.',
      'При равных числителях чем меньше знаменатель, тем крупнее доли. Иначе сравни с половиной: удвой числитель и сопоставь со знаменателем.'),
    steps: '1111222222',
    puzzles: () => [
      larger('2/5', '2/9', W('Both take 2 parts, and fifths are bigger than ninths: 2/5 > 2/9.', 'Abās ir 2 daļas, un piektdaļas ir lielākas par devītdaļām: 2/5 > 2/9.', 'В обеих по 2 доли, а пятые крупнее девятых: 2/5 > 2/9.'), { ...sameTop, q: W('Anna ran 2/5 of the track and Max 2/9. Which is the longer run?', 'Anna noskrēja 2/5 celiņa, Makss 2/9. Kurš gabals ir garāks?', 'Анна пробежала 2/5 дорожки, а Макс 2/9. Какой отрезок длиннее?') }),
      claim(W('Max says 3/4 of a pie is more than 3/7 of it. Is Max right?', 'Makss saka, ka 3/4 pīrāga ir vairāk nekā 3/7. Vai Maksam ir taisnība?', 'Макс говорит, что 3/4 пирога больше, чем 3/7. Макс прав?'), '3/4 > 3/7', true,
        W('Both take 3 parts, and quarters are bigger than sevenths: 3/4 > 3/7.', 'Abās ir 3 daļas, un ceturtdaļas ir lielākas par septītdaļām: 3/4 > 3/7.', 'В обеих по 3 доли, а четверти крупнее седьмых: 3/4 > 3/7.'), sameTop),
      larger('5/8', '5/12', W('Both take 5 parts, and eighths are bigger than twelfths: 5/8 > 5/12.', 'Abās ir 5 daļas, un astotdaļas ir lielākas par divpadsmitdaļām: 5/8 > 5/12.', 'В обеих по 5 долей, а восьмые крупнее двенадцатых: 5/8 > 5/12.'), { ...sameTop, q: W("The cat's two toy tunnels are 5/12 m and 5/8 m long. Which is longer?", 'Kaķa divi rotaļu tuneļi ir 5/12 m un 5/8 m gari. Kurš ir garāks?', 'У кота два туннеля длиной 5/12 м и 5/8 м. Какой длиннее?') }),
      pick(W('Anna, Max and Minka fill jugs to 4/5, 4/7 and 4/9. Which level is highest?', 'Anna, Makss un Minka piepilda krūzes līdz 4/5, 4/7 un 4/9. Kurš līmenis ir augstākais?', 'Анна, Макс и Минка наполняют кувшины на 4/5, 4/7 и 4/9. Какой уровень самый высокий?'), '4/5', ['4/7', '4/9'],
        W('Each takes 4 parts, and fifths are the biggest: 4/5 > 4/7 > 4/9.', 'Katrā ir 4 daļas, un piektdaļas ir vislielākās: 4/5 > 4/7 > 4/9.', 'В каждой по 4 доли, а пятые самые крупные: 4/5 > 4/7 > 4/9.'), sameTop),
      larger('5/8', '3/7', W('5/8 is more than half and 3/7 is less than half: 5/8 > 3/7.', '5/8 ir vairāk par pusi, bet 3/7 mazāk: 5/8 > 3/7.', '5/8 больше половины, а 3/7 меньше: 5/8 > 3/7.'), half),
      equal(W('Which fraction with denominator 8 equals 1/2?', 'Kura daļa ar saucēju 8 ir vienāda ar 1/2?', 'Какая дробь со знаменателем 8 равна 1/2?'), '1/2', '4/8', ['3/8', '5/8'],
        W('Half of 8 parts is 4 parts: 1/2 = 4/8.', 'Puse no 8 daļām ir 4 daļas: 1/2 = 4/8.', 'Половина от 8 долей — это 4 доли: 1/2 = 4/8.'), { review: 'medium-fractions-explore-4' }),
      claim(W('The cat has eaten 4/9 of its food. Is that more than half?', 'Kaķis apēdis 4/9 barības. Vai tas ir vairāk par pusi?', 'Кот съел 4/9 корма. Это больше половины?'), '4/9 > 1/2', false,
        W('Half of 9 parts is four and a half parts, so 4/9 falls short: 1/2 > 4/9.', 'Puse no 9 daļām ir četras ar pusi, tāpēc ar 4/9 nepietiek: 1/2 > 4/9.', 'Половина от 9 долей — четыре с половиной, поэтому 4/9 не дотягивает: 1/2 > 4/9.'), half),
      pick(W('Anna needs a glass more than half full. Which works: 5/12, 7/12 or 5/11?', 'Annai vajag glāzi, kas pilna vairāk nekā līdz pusei. Kura der: 5/12, 7/12 vai 5/11?', 'Анне нужен стакан, полный больше чем наполовину. Какой подходит: 5/12, 7/12 или 5/11?'), '7/12', ['5/12', '5/11'],
        W('Half of 12 is 6, and only 7/12 passes its own half: 7/12 > 6/12.', 'Puse no 12 ir 6, un tikai 7/12 pārsniedz savu pusi: 7/12 > 6/12.', 'Половина от 12 — это 6, и только 7/12 больше половины: 7/12 > 6/12.'), half),
      larger('7/10', '7/15', W('Both take 7 parts, and tenths are bigger than fifteenths: 7/10 > 7/15.', 'Abās ir 7 daļas, un desmitdaļas ir lielākas par piecpadsmitdaļām: 7/10 > 7/15.', 'В обеих по 7 долей, а десятые крупнее пятнадцатых: 7/10 > 7/15.'), { ...sameTop, q: W('Max finished 7/10 of one puzzle and 7/15 of another. Which share is bigger?', 'Makss salicis 7/10 vienas puzles un 7/15 otras. Kura daļa ir lielāka?', 'Макс собрал 7/10 одного пазла и 7/15 другого. Какая часть больше?') }),
      larger('6/11', '4/9', W('6/11 is over half and 4/9 is under half: 6/11 > 4/9.', '6/11 ir vairāk par pusi, bet 4/9 mazāk: 6/11 > 4/9.', '6/11 больше половины, а 4/9 меньше: 6/11 > 4/9.'), half),
    ],
  },
  'medium-fractions-explore-6': {
    title: W('Fraction of an amount', 'Daļa no daudzuma', 'Дробь от количества'),
    description: W('Split an amount into equal groups, then take the groups you need.',
      'Sadali daudzumu vienādās grupās un paņem vajadzīgās.',
      'Дели количество на равные группы и бери нужные.'),
    hint: W('Divide the amount by the bottom number to get one group. Then multiply by the top number.',
      'Dali daudzumu ar saucēju, lai iegūtu vienu grupu. Tad reizini ar skaitītāju.',
      'Раздели количество на знаменатель и получи одну группу. Потом умножь на числитель.'),
    steps: '1122222222',
    puzzles: () => [
      pick(W('Anna shares 12 coins into 4 equal groups. What is 1/4 of 12?', 'Anna sadala 12 monētas 4 vienādās grupās. Cik ir 1/4 no 12?', 'Анна раскладывает 12 монет на 4 равные группы. Сколько это: 1/4 от 12?'), '3', ['4', '8'],
        W('One of 4 equal groups holds 12 ÷ 4 = 3.', 'Vienā no 4 vienādām grupām ir 12 ÷ 4 = 3.', 'В одной из 4 равных групп 12 ÷ 4 = 3.'), { share: [12, 4, 'coin'], amount: [1, 4, 12] }),
      claim(W('Max says 1/3 of 15 pencils is 3 pencils. Is that right?', 'Makss saka, ka 1/3 no 15 zīmuļiem ir 3 zīmuļi. Vai tā ir taisnība?', 'Макс говорит, что 1/3 от 15 карандашей — это 3 карандаша. Это так?'), '15 ÷ 3 = 3', false,
        W('Divide into 3 equal groups: 15 ÷ 3 = 5.', 'Sadali 3 vienādās grupās: 15 ÷ 3 = 5.', 'Раздели на 3 равные группы: 15 ÷ 3 = 5.'), { help: 'fraction_unit_set' }),
      pick(W('Anna bakes with 2/3 of 12 apples. How many apples is that?', 'Anna cepšanai paņem 2/3 no 12 āboliem. Cik ābolu tas ir?', 'Анна берёт для пирога 2/3 от 12 яблок. Сколько это яблок?'), '8', ['4', '6'],
        W('One third is 12 ÷ 3 = 4, so two thirds are 4 × 2 = 8.', 'Viena trešdaļa ir 12 ÷ 3 = 4, tātad divas ir 4 × 2 = 8.', 'Одна треть — это 12 ÷ 3 = 4, значит, две трети — 4 × 2 = 8.'), { amount: [2, 3, 12] }),
      fix(W('Minka needs 3/4 of 20 stickers but stops early. Fix it.', 'Minkai vajag 3/4 no 20 uzlīmēm, bet viņa apstājas pārāk agri. Izlabo.', 'Минке нужно 3/4 от 20 наклеек, но расчёт обрывается рано. Исправь.'),
        '3/4 × 20 = 20 ÷ 4 = 5', '15', ['12', '16'],
        W('5 is only one quarter. Three quarters are 5 × 3 = 15.', '5 ir tikai viena ceturtdaļa. Trīs ceturtdaļas ir 5 × 3 = 15.', '5 — это только одна четверть. Три четверти — это 5 × 3 = 15.'), { help: 'fraction_of_set' }),
      pick(W('Max has stuck 3/4 of 24 stamps into an album. How many stamps is that?', 'Makss albumā ielīmējis 3/4 no 24 pastmarkām. Cik pastmarku tas ir?', 'Макс вклеил в альбом 3/4 от 24 марок. Сколько это марок?'), '18', ['6', '21'],
        W('One quarter is 24 ÷ 4 = 6, so three quarters are 6 × 3 = 18.', 'Viena ceturtdaļa ir 24 ÷ 4 = 6, tātad trīs ir 6 × 3 = 18.', 'Одна четверть — это 24 ÷ 4 = 6, значит, три четверти — 6 × 3 = 18.'), { amount: [3, 4, 24], respond: 'write' }),
      larger('5/12', '5/18', W('Both take 5 parts, and twelfths are bigger than eighteenths: 5/12 > 5/18.', 'Abās ir 5 daļas, un divpadsmitdaļas ir lielākas par astoņpadsmitdaļām: 5/12 > 5/18.', 'В обеих по 5 долей, а двенадцатые крупнее восемнадцатых: 5/12 > 5/18.'), { ...sameTop, review: 'medium-fractions-explore-5', q: W('Two ribbons for the cat are 5/12 m and 5/18 m long. Which is longer?', 'Divas kaķa lentes ir 5/12 m un 5/18 m garas. Kura ir garāka?', 'Две ленты для кота длиной 5/12 м и 5/18 м. Какая длиннее?') }),
      pick(W("Anna's walk takes 30 minutes, and 2/5 of the time is uphill. How many minutes is that?", 'Annas pastaiga ilgst 30 minūtes, un 2/5 laika viņa kāpj kalnā. Cik tas ir minūšu?', 'Анна гуляет 30 минут, и 2/5 этого времени идёт в гору. Сколько это минут?'), '12', ['6', '18'],
        W('One fifth is 30 ÷ 5 = 6, so two fifths are 6 × 2 = 12.', 'Viena piektdaļa ir 30 ÷ 5 = 6, tātad divas ir 6 × 2 = 12.', 'Одна пятая — это 30 ÷ 5 = 6, значит, две пятых — 6 × 2 = 12.'), { amount: [2, 5, 30] }),
      pick(W("Max's club has 36 members, and 5/6 come to the picnic. How many stay away?", 'Maksa klubā ir 36 biedri, un uz pikniku ierodas 5/6. Cik biedru neierodas?', 'В клубе Макса 36 человек, на пикник пришли 5/6. Сколько человек не пришло?'), '6', ['30', '5'],
        W('One sixth is 36 ÷ 6 = 6. Five sixths came, so one sixth stayed away: 36 − 30 = 6.', 'Viena sestdaļa ir 36 ÷ 6 = 6. Ieradās piecas sestdaļas, tātad neieradās viena: 36 − 30 = 6.', 'Одна шестая — это 36 ÷ 6 = 6. Пришли пять шестых, не пришла одна: 36 − 30 = 6.'), { help: 'fraction_of_set' }),
      pick(W('Anna has read 3/5 of 40 pages. How many pages is that?', 'Anna izlasījusi 3/5 no 40 lappusēm. Cik lappušu tas ir?', 'Анна прочитала 3/5 от 40 страниц. Сколько это страниц?'), '24', ['8', '32'],
        W('One fifth is 40 ÷ 5 = 8, so three fifths are 8 × 3 = 24.', 'Viena piektdaļa ir 40 ÷ 5 = 8, tātad trīs ir 8 × 3 = 24.', 'Одна пятая — это 40 ÷ 5 = 8, значит, три пятых — 8 × 3 = 24.'), { amount: [3, 5, 40], respond: 'write' }),
      claim(W('Minka says 2/3 of 18 shells is 12 shells. Is Minka right?', 'Minka saka, ka 2/3 no 18 gliemežvākiem ir 12 gliemežvāki. Vai Minkai ir taisnība?', 'Минка говорит, что 2/3 от 18 ракушек — это 12 ракушек. Минка права?'), '18 ÷ 3 × 2 = 12', true,
        W('One third is 6, so two thirds are 12: 18 ÷ 3 × 2 = 12.', 'Viena trešdaļa ir 6, tātad divas ir 12: 18 ÷ 3 × 2 = 12.', 'Одна треть — это 6, значит, две трети — 12: 18 ÷ 3 × 2 = 12.'), { help: 'fraction_of_set' }),
    ],
  },
  'medium-fractions-explore-7': {
    title: W('Tenths as decimals', 'Desmitdaļas decimāldaļās', 'Десятые и десятичные дроби'),
    description: W('Turn tenths such as 3/10 into decimals on grids and place value columns.',
      'Pārvērt desmitdaļas, piemēram, 3/10, decimāldaļās režģos un ciparu kolonnās.',
      'Превращай десятые, например 3/10, в десятичные дроби на сетках и разрядах.'),
    hint: TENTHS_HINT,
    steps: '1111222222',
    puzzles: old => {
      const [a, b, c, d, e, f, g, h, i, j] = old;
      return [
        tenth(a, W("The cat's water bowl is 3/10 full. Shade the grid to show 3/10.", 'Kaķa ūdens bļodiņa ir 3/10 pilna. Iekrāso režģī 3/10.', 'Миска кота с водой полна на 3/10. Закрась сетку, чтобы показать 3/10.')),
        tenth(b, W('Anna has painted 4/10 of a tile. Shade it. As a decimal that is 0.4.', 'Anna nokrāsojusi 4/10 flīzes. Iekrāso to. Decimāldaļā tas ir 0,4.', 'Анна покрасила 4/10 плитки. Закрась их. Десятичной дробью это 0,4.')),
        tenth(c, W('Max has mown 6/10 of the lawn. Shade it. As a decimal that is 0.6.', 'Makss nopļāvis 6/10 zāliena. Iekrāso šo daļu. Decimāldaļā tas ir 0,6.', 'Макс подстриг 6/10 газона. Закрась эту часть. Десятичной дробью это 0,6.')),
        tenth(d, W('Anna ran 0.7 km in 10 minutes. Use the + buttons to show her distance in km.', 'Anna noskrēja 0,7 km 10 minūtēs. Ar pogām “+” parādi attālumu kilometros.', 'Анна пробежала 0,7 км за 10 минут. Кнопками «+» покажи расстояние в километрах.'), { payload: { ...d.payload, blockMat: true } }),
        tenth(e, W("The cat's blanket has 10 equal parts. Shade 0.9 of the blanket.", 'Kaķa sedziņa sadalīta 10 vienādās daļās. Iekrāso 0,9 no sedziņas.', 'Коврик кота разделён на 10 равных частей. Закрась 0,9 коврика.')),
        tenth(f, W('Anna eats half of 10 equal chocolate pieces. Shade 0.5.', 'Anna apēd pusi no 10 vienādiem šokolādes gabaliem. Iekrāso 0,5.', 'Анна съела половину от 10 равных долек шоколада. Закрась 0,5.'), { review: 'medium-fractions-explore-6', hint: TENTHS_HINT }),
        tenth(g, W('The whole grid is worth €1. Shade the 2/10 of a euro Max saved.', 'Viss režģis ir 1 eiro. Makss iekrājis 2/10 eiro. Iekrāso šo daļu.', 'Вся сетка — это 1 евро. Макс накопил 2/10 евро. Закрась эту часть сетки.')),
        tenth(h, W('Minka pours 0.8 L into a 10 L bucket. Use the + buttons to show how many litres she poured.', 'Minka ielej 0,8 l ūdens 10 l spainī. Ar pogām “+” parādi, cik litru viņa ielēja.', 'Минка налила 0,8 л воды в ведро на 10 л. Кнопками «+» покажи, сколько литров она налила.'), { payload: { ...h.payload, blockMat: true } }),
        tenth(i, W('The cat ate 1/10 of the ice cream. Shade that fraction of the grid.', 'Kaķis apēda 1/10 saldējuma. Iekrāso tikpat lielu režģa daļu.', 'Кот съел 1/10 мороженого. Закрась такую же часть сетки.')),
        tenth(j, W('Anna finished 10/10 of a jigsaw. Use the + buttons to show that fraction as a decimal.', 'Anna salika 10/10 puzles. Ar pogām “+” izveido atbilstošo decimāldaļu.', 'Анна собрала 10/10 пазла. Кнопками «+» запиши эту часть десятичной дробью.')),
      ];
    },
  },
  'medium-fractions-explore-8': {
    title: W('Hundredths and zeros', 'Simtdaļas un nulles', 'Сотые и нули'),
    description: W('Show hundredths on a grid and notice what each zero is doing.',
      'Attēlo simtdaļas režģī un pamani, ko dara katra nulle.',
      'Показывай сотые на сетке и замечай, что делает каждый нуль.'),
    hint: W('A hundred small squares make one whole. The first digit after the point counts tenths and the second counts hundredths.',
      'Simts mazu kvadrātiņu veido veselu. Pirmais cipars aiz komata skaita desmitdaļas, otrais simtdaļas.',
      'Сто маленьких квадратиков составляют целое. Первая цифра после запятой считает десятые, вторая — сотые.'),
    puzzles: old => {
      const q = p => p.type === 'decimal_grid' ? shadeDecimal(p.payload.hundredths, p.payload.digits) : buildDecimal(p.payload.hundredths, p.payload.digits);
      // Slot order of play. A missing entry keeps the plain action prompt.
      const stories = {
        0: W('Max finds a coin worth 0.05 of a euro. Build that number.', 'Makss atrod monētu, kuras vērtība ir 0,05 eiro. Izveido šo skaitli.', 'Макс нашёл монету в 0,05 евро. Собери это число.'),
        1: W("Anna's seeds have sprouted in 0.09 of the tray. Shade that part.", 'Annas sēklas uzdīgušas 0,09 paplātes. Iekrāso šo daļu.', 'Семена Анны взошли на 0,09 лотка. Закрась эту часть.'),
        2: W("The cat's paw prints cover 0.15 of the floor. Shade that much.", 'Kaķa pēdas klāj 0,15 grīdas. Iekrāso tikpat daudz.', 'Следы кота покрывают 0,15 пола. Закрась столько же.'),
        3: W("Max's stick is 0.24 m long. Build that number with blocks.", 'Maksa kociņš ir 0,24 m garš. Saliec šo skaitli no klucīšiem.', 'Палочка Макса длиной 0,24 м. Собери это число из блоков.'),
        5: W("The grid shows 1 metre. Shade 0.4 m to show the length of the cat's tail.", 'Režģis attēlo 1 metru. Kaķa aste ir 0,4 m gara. Iekrāso atbilstošo daļu.', 'Вся сетка — это 1 метр. Длина хвоста кота — 0,4 м. Закрась эту часть сетки.'),
        6: W('Shade 0.52 of the whole.', 'Iekrāso 0,52 no veselā.', 'Закрась 0,52 целого.'),
        7: W('Anna writes 0.60 on a price tag. Use the + buttons to build that number.', 'Anna uz cenu zīmes uzraksta 0,60. Ar pogām “+” saliec šo skaitli.', 'Анна пишет на ценнике 0,60. Собери это число с помощью кнопок «+».'),
        9: W('Anna pays 0.90 euros for a pencil. Build that number with blocks.', 'Anna par zīmuli samaksā 0,90 eiro. Saliec šo skaitli no klucīšiem.', 'Анна платит за карандаш 0,90 евро. Собери это число из блоков.'),
      };
      return old.map((p, slot) => slot === 5
        ? tenth(p, stories[5], { review: 'medium-fractions-explore-7' })
        : hundredth(p, stories[slot] ?? q(p), slot === 3 || slot === 9 ? { payload: { ...p.payload, blockMat: true } } : {}));
    },
  },
  'medium-fractions-explore-9': {
    title: W('Build and exchange decimals', 'Veido un samaini decimāldaļas', 'Собирай и меняй разряды'),
    description: W('Build numbers with ones, tenths and hundredths and swap ten small pieces for one bigger.',
      'Veido skaitļus no vieniem, desmitdaļām un simtdaļām un samaini desmit mazas daļas pret lielāku.',
      'Собирай числа из целых, десятых и сотых и меняй десять мелких частей на одну крупную.'),
    hint: W('Ten hundredths make one tenth, and ten tenths make one whole. Exchanging pieces keeps the total the same.',
      'Desmit simtdaļas ir viena desmitdaļa, desmit desmitdaļas ir viens veselais. Samainot daudzums nemainās.',
      'Десять сотых — это одна десятая, а десять десятых — одно целое. При обмене количество не меняется.'),
    steps: '1122222222',
    puzzles: old => old.map((p, slot) => {
      const { mode } = p.payload;
      const respond = { 2: 'judge', 8: 'judge' }[slot];
      const stories = {
        0: W("Max's game is 0.85 downloaded. Shade that much.", 'Maksa spēles lejupielādes josla ir 0,85 pilna. Iekrāso tikpat daudz.', 'Игра Макса скачана на 0,85. Закрась столько же.'),
        1: W("The cat's bed is 1.04 m wide. Build that number.", 'Kaķa gultiņa ir 1,04 m plata. Izveido šo skaitli.', 'Лежанка кота шириной 1,04 м. Собери это число.'),
        2: W('Anna builds 1.46 from small pieces. Bundle ten hundredths into one tenth.', 'Anna saliek 1,46 no sīkām daļām. Apvieno desmit simtdaļas vienā desmitdaļā.', 'Анна собирает 1,46 из мелких частей. Объедини десять сотых в одну десятую.'),
        3: W('Split one tenth of 1.53 into ten hundredths.', 'Skaitlī 1,53 sadali vienu desmitdaļu desmit simtdaļās.', 'В числе 1,53 разменяй одну десятую на десять сотых.'),
        4: W("Max's phone battery is at 0.90. Shade that much.", 'Maksa telefona baterija ir uzlādēta 0,90. Iekrāso tikpat daudz.', 'Батарея телефона Макса заряжена на 0,90. Закрась столько же.'),
        5: W("Max's rope is 1.64 m long. Build that number with blocks.", 'Maksa virve ir 1,64 m gara. Saliec šo skaitli no klucīšiem.', 'Верёвка Макса длиной 1,64 м. Собери это число из блоков.'),
        6: W('Anna has 1.72 and needs smaller pieces. Split one tenth into ten hundredths.', 'Annai ir 1,72, un vajag sīkākas daļas. Sadali vienu desmitdaļu desmit simtdaļās.', 'У Анны 1,72, и нужны части помельче. Разменяй одну десятую на десять сотых.'),
        7: W('Anna jumps 1.63 m. Build that number with blocks.', 'Anna aizlec 1,63 m. Saliec šo skaitli no klucīšiem.', 'Анна прыгнула на 1,63 м. Собери это число из блоков.'),
        8: W('Max has 1.87 in many small pieces. Bundle ten hundredths into one tenth.', 'Maksam skaitlī 1,87 ir daudz sīku daļu. Apvieno desmit simtdaļas vienā desmitdaļā.', 'У Макса число 1,87 из мелких частей. Объедини десять сотых в одну десятую.'),
        9: W("Anna's kite string is 2.06 m long. Build that number.", 'Annas pūķa aukla ir 2,06 m gara. Izveido šo skaitli.', 'Нитка воздушного змея Анны длиной 2,06 м. Собери это число.'),
      };
      const prompts = {
        2: W('Anna swaps ten 0.01 pieces for one 0.1. Which blocks are left?', 'Anna samaina desmit 0,01 daļas pret vienu 0,1. Kuri klucīši paliek?', 'Анна меняет десять частей по 0,01 на одну 0,1. Какие блоки получатся?'),
        8: W('Ten 0.01 blocks become one 0.1. What does Max have then?', 'Desmit 0,01 klucīši kļūst par vienu 0,1. Kas tad ir Maksam?', 'Десять блоков по 0,01 стали одним 0,1. Что теперь у Макса?'),
      };
      const o = { q: stories[slot], ...(respond && { respondBoard: respond, prompt: prompts[slot] }) };
      if (mode === 'bundle') return bundle(p, o);
      if (mode === 'split') return split(p, o);
      return hundredth(p, stories[slot], { ...o, ...((slot === 5 || slot === 7) && { payload: { ...p.payload, blockMat: true } }), ...(slot === 5 && { review: 'medium-fractions-explore-8' }) });
    }),
  },
  'medium-fractions-explore-10': {
    title: W('Fraction workshop', 'Daļu darbnīca', 'Мастерская дробей'),
    description: W('Mix equal fractions, comparing, amounts and decimals in everyday tasks.',
      'Apvieno vienādas daļas, salīdzināšanu, daudzumus un decimāldaļas ikdienas uzdevumos.',
      'Соединяй равные дроби, сравнение, части количества и десятичные дроби в житейских задачах.'),
    hint: W('Decide what the whole is and how many equal parts it has. Then choose to split, compare or rewrite.',
      'Noskaidro, kas ir veselais un cik tajā vienādu daļu. Tad izvēlies: sadalīt, salīdzināt vai pārrakstīt.',
      'Определи, что здесь целое и сколько в нём равных частей. Потом выбери: делить, сравнивать или переписывать.'),
    steps: '1222222222',
    puzzles: () => [
      pie(3, 8, ['5/8', '3/5'], { review: 'medium-fractions-equivalent' }),
      equal(W("Which fraction with denominator 12 matches the cat's 2/3 of a day asleep?", 'Kura daļa ar saucēju 12 atbilst tām 2/3 diennakts, ko kaķis noguļ?', 'Какая дробь со знаменателем 12 равна тем 2/3 суток, что кот спит?'), '2/3', '8/12', ['6/12', '9/12'],
        W('Each third splits into four twelfths: 2/3 = 8/12.', 'Katra trešdaļa sadalās četrās divpadsmitdaļās: 2/3 = 8/12.', 'Каждая треть делится на четыре двенадцатых: 2/3 = 8/12.'), { review: 'medium-fractions-explore-4' }),
      larger('7/12', '5/11', W('7/12 is over half and 5/11 is under half: 7/12 > 5/11.', '7/12 ir vairāk par pusi, bet 5/11 mazāk: 7/12 > 5/11.', '7/12 больше половины, а 5/11 меньше: 7/12 > 5/11.'), { ...half, review: 'medium-fractions-explore-5', q: W('Max hit 5/11 of the targets and Anna 7/12. Which share is bigger?', 'Makss trāpīja 5/11 mērķu, Anna 7/12. Kura daļa ir lielāka?', 'Макс попал в 5/11 мишеней, а Анна в 7/12. Чья доля больше?') }),
      pick(W('Max reads for 3/5 of 25 minutes. How many minutes is that?', 'Makss lasa 3/5 no 25 minūtēm. Cik tas ir minūšu?', 'Макс читает 3/5 от 25 минут. Сколько это минут?'), '15', ['5', '20'],
        W('One fifth is 25 ÷ 5 = 5, so three fifths are 5 × 3 = 15.', 'Viena piektdaļa ir 25 ÷ 5 = 5, tātad trīs ir 5 × 3 = 15.', 'Одна пятая — это 25 ÷ 5 = 5, значит, три пятых — 5 × 3 = 15.'), { amount: [3, 5, 25], review: 'medium-fractions-explore-6' }),
      pick(W('Anna has finished 17/100 of a huge jigsaw. Which decimal is that?', 'Anna salikusi 17/100 milzīgas puzles. Kura decimāldaļa tā ir?', 'Анна собрала 17/100 огромного пазла. Какая это десятичная дробь?'), '0.17', ['1.7', '0.07'],
        W('17 hundredths fill the first two places after the point: 17/100 = 0.17.', '17 simtdaļas aizpilda divas vietas aiz komata: 17/100 = 0,17.', '17 сотых занимают два разряда после запятой: 17/100 = 0,17.'), link),
      claim(W("Max's ribbon is 75/100 of a metre and Anna's is 3/4. Same length?", 'Maksa lente ir 75/100 metra, Annas 3/4 metra. Vai tās ir vienādi garas?', 'Лента Макса длиной 75/100 метра, а Анны 3/4. Они одной длины?'), '75/100 = 3/4', true,
        W('Divide the top and bottom by 25: 75/100 = 3/4.', 'Dali skaitītāju un saucēju ar 25: 75/100 = 3/4.', 'Раздели числитель и знаменатель на 25: 75/100 = 3/4.'), { ...link, review: 'medium-fractions-explore-9' }),
      pick(W('Minka has 80 cm of ribbon and cuts off 3/8. How long is the rest?', 'Minkai ir 80 cm lentes, un viņa nogriež 3/8. Cik garš ir atlikums?', 'У Минки 80 см ленты, и она отрезает 3/8. Какой длины остаток?'), '50', ['30', '70'],
        W('3/8 of the ribbon is 80 ÷ 8 × 3 = 30 cm, so 80 − 30 = 50 cm remain.', '3/8 lentes ir 80 ÷ 8 × 3 = 30 cm, tātad paliek 80 − 30 = 50 cm.', '3/8 ленты — это 80 ÷ 8 × 3 = 30 см, значит, остаётся 80 − 30 = 50 см.'), { help: 'fraction_of_set' }),
      pick(W("Of Max's 40 marbles, 3/8 are red and 1/4 are blue. How many are neither?", 'No 40 Maksa bumbiņām 3/8 ir sarkanas un 1/4 zilas. Cik ir citā krāsā?', 'Из 40 шариков Макса 3/8 красные и 1/4 синие. Сколько остальных?'), '15', ['25', '10'],
        W('Red are 40 ÷ 8 × 3 = 15 and blue are 40 ÷ 4 = 10, so 40 − 15 − 10 = 15 remain.', 'Sarkanās ir 40 ÷ 8 × 3 = 15, zilās 40 ÷ 4 = 10, tātad paliek 40 − 15 − 10 = 15.', 'Красных 40 ÷ 8 × 3 = 15, синих 40 ÷ 4 = 10, остаётся 40 − 15 − 10 = 15.'), { help: 'fraction_of_set' }),
      sort(W('Sort the fractions into 1/2 or 3/4.', 'Sašķiro daļas: 1/2 vai 3/4.', 'Разложи дроби: 1/2 или 3/4.'), [[1, 2], [3, 4]], [[6, 8], [5, 10], [9, 12], [2, 4]],
        W('5/10 and 2/4 reduce to 1/2. 6/8 and 9/12 reduce to 3/4.', '5/10 un 2/4 saīsinās līdz 1/2. 6/8 un 9/12 saīsinās līdz 3/4.', '5/10 и 2/4 сокращаются до 1/2. 6/8 и 9/12 сокращаются до 3/4.')),
      place(1, 6, { q: W("The cat's toy mouse rolled 1/6 across the room. Mark it.", 'Kaķa pelīte aizripoja 1/6 istabas. Atzīmē to.', 'Мышка кота укатилась на 1/6 комнаты. Отметь это.') }),
    ],
  },
};
