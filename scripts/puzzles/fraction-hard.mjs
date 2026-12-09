import { W, compare, equal, pick, claim, fix, sort } from './fraction-makers.mjs';

/** Hard fractions (11 and up): amounts, equivalence, comparing, the four skills with symbols, then decimals and several steps. */
const of = { help: 'fraction_of_set' };
const same = { help: 'fraction_equivalent' };
const common = { help: 'fraction_compare_common' };
const add = { help: 'fraction_build' };
const unlike = { help: 'fraction_equivalent' };
const link = { help: 'fraction_decimal_link' };
const write = { respond: 'write' };

function calc(a, answer, wrong, exp, o) {
  const spec = pick(o?.q ?? W(`Work out ${a}.`, `Aprēķini ${a}.`, `Вычисли ${a}.`), answer, wrong, exp, o);
  const tokens = a.split(' ');
  const product = tokens[1] === '×';
  const fractions = (product ? [tokens[2]] : tokens.filter((_, i) => i % 2 === 0)).map(term => {
    const [numerator, denominator] = term.split('/').map(Number);
    return { numerator, denominator };
  });
  if (fractions.every(({ numerator, denominator }) => numerator > 0 && numerator <= denominator && denominator <= 12)) {
    const arithmetic = product ? { multiplier: Number(tokens[0]) }
      : { terms: fractions.slice(1).map((fraction, i) => ({ operator: tokens[2 * i + 1], ...fraction })) };
    spec.fractionExample = { ...fractions[0], arithmetic };
    spec.rep = 'fraction-model';
  }
  return spec;
}
/** A bare chain of equations gets a short lead that says how the steps work. */
const LEADS = {
  part: ['Find one part, then take the parts you need: ', 'Atrodi vienu daļu un ņem vajadzīgo skaitu: ', 'Найди одну часть и возьми нужное число частей: '],
  divide: ['Divide by the bottom number to find one part: ', 'Dali ar saucēju, lai atrastu vienu daļu: ', 'Раздели на знаменатель, чтобы найти одну часть: '],
  timesThenDivide: ['Multiply by the top, then divide by the bottom: ', 'Reizini ar skaitītāju, tad dali ar saucēju: ', 'Умножь на числитель, потом раздели на знаменатель: '],
  add: ['Same denominator, so add the tops: ', 'Saucēji vienādi, tāpēc saskaiti skaitītājus: ', 'Знаменатели одинаковые, поэтому сложи числители: '],
  subtract: ['Same denominator, so subtract the tops: ', 'Saucēji vienādi, tāpēc atņem skaitītājus: ', 'Знаменатели одинаковые, поэтому вычти числители: '],
  tops: ['Same denominator, so work on the tops one step at a time: ', 'Saucēji vienādi, tāpēc rēķini ar skaitītājiem pa vienam solim: ', 'Знаменатели одинаковые, поэтому считай с числителями по шагам: '],
  compare: ['Give both the same denominator, then compare the tops: ', 'Pārveido abas ar vienādu saucēju un salīdzini skaitītājus: ', 'Приведи обе к одному знаменателю и сравни числители: '],
  order: ['Give all three the same denominator, then compare the tops: ', 'Pārveido visas trīs ar vienādu saucēju un salīdzini skaitītājus: ', 'Приведи все три к одному знаменателю и сравни числители: '],
  common: ['Rewrite with a common denominator, then add the tops: ', 'Pārraksti ar kopīgu saucēju un tad saskaiti skaitītājus: ', 'Запиши с общим знаменателем и сложи числители: '],
  commonMinus: ['Rewrite with a common denominator, then subtract the tops: ', 'Pārraksti ar kopīgu saucēju un tad atņem skaitītājus: ', 'Запиши с общим знаменателем и вычти числители: '],
  wholeTimes: ['Multiply the top by the whole number and keep the bottom: ', 'Reizini skaitītāju ar veselo skaitli un saglabā saucēju: ', 'Умножь числитель на целое число, а знаменатель оставь: '],
  wholeTimesOut: ['Multiply the top, keep the bottom, then take out the whole ones: ', 'Reizini skaitītāju, saglabā saucēju un tad izņem veselos: ', 'Умножь числитель, оставь знаменатель, потом выдели целые: '],
  toImproper: ['Whole × bottom + top gives the new top: ', 'Vesels × saucējs + skaitītājs dod jauno skaitītāju: ', 'Целое × знаменатель + числитель даёт новый числитель: '],
  toMixed: ['Take out the whole ones and keep the rest on top: ', 'Izņem veselos, un atlikums paliek skaitītājā: ', 'Выдели целые, а остаток оставь в числителе: '],
  rest: ['Find the part, then take it from the whole: ', 'Atrodi daļu un atņem to no kopuma: ', 'Найди часть и вычти её из целого: '],
  turns: ['Take away one part at a time: ', 'Atņem pa vienai daļai: ', 'Вычитай по одной части: '],
  amount: ['Find the amount, then compare: ', 'Atrodi daudzumu un salīdzini: ', 'Найди количество и сравни: '],
  steps: ['Work it out step by step: ', 'Rēķini pa vienam solim: ', 'Считай по шагам: '],
};
const leadFor = text => {
  const frac = /\d+\/\d+/.test(text), cmp = /[<>]/.test(text), eqs = (text.match(/ = /g) ?? []).length;
  if (/^\d+ ÷ \d+ = \d+, \d+ × \d+ = \d+$/.test(text)) return 'part';
  if (/^\d+ ÷ \d+ = \d+$/.test(text)) return 'divide';
  if (/^\d+ × \d+ = \d+, \d+ ÷ \d+ = \d+$/.test(text)) return 'timesThenDivide';
  if (/^\d+ ÷ \d+ = \d+, \d+ − \d+ = \d+$/.test(text)) return 'rest';
  if (/^\d+ ÷ \d+ = \d+, \d+ × \d+ = \d+, \d+ [<>] \d+$/.test(text)) return 'amount';
  if (/^\d+( − (\d+ × )?\d+)+ = \d+$/.test(text) && !frac && !/^\d+ − \d+ × \d+ = \d+, /.test(text)) return 'turns';
  if (/^\d+ − \d+ × \d+ = \d+, \d+\/\d+ = /.test(text)) return 'toMixed';
  if (/^\d+ × \d+ \+ \d+ = \d+, /.test(text)) return 'toImproper';
  if (/^\d+ × \d+\/\d+ = \d+\/\d+, \d+\/\d+ = /.test(text)) return 'wholeTimesOut';
  if (/^\d+ × \d+\/\d+ = \d+\/\d+$/.test(text)) return 'wholeTimes';
  if (frac && cmp) return 'compare';
  if (frac && eqs >= 3 && !/\+|−/.test(text)) return 'order';
  const same = /^(\d+)\/(\d+) ([+−]) (\d+)\/\2 = \d+\/\2$/.exec(text);
  if (same) return same[3] === '+' ? 'add' : 'subtract';
  if (frac && / \+ /.test(text) && /^[\d ]*\d+\/\d+ = /.test(text)) return 'common';
  if (frac && / − /.test(text) && /^\d+\/\d+ = /.test(text)) return 'commonMinus';
  if (frac && /(\+|−)/.test(text)) return 'tops';
  return 'steps';
};
const eq = text => { const lead = LEADS[leadFor(text)]; return W(`${lead[0]}${text}.`, `${lead[1]}${text}.`, `${lead[2]}${text}.`); };
const larger = (a, b, exp, o) => compare(o?.q ?? W(`Which is larger, ${[a, b].sort().join(' or ')}?`, `Kura daļa ir lielāka: ${[a, b].sort().join(' vai ')}?`, `Что больше: ${[a, b].sort().join(' или ')}?`), a, b, exp, { ...common, ...o });
const matching = (source, d, answer, wrong, factor, o) => equal(o?.q ?? W(`Which fraction with denominator ${d} equals ${source}?`, `Kura daļa ar saucēju ${d} ir vienāda ar ${source}?`, `Какая дробь со знаменателем ${d} равна ${source}?`),
  source, answer, wrong, W(`Multiply the numerator and denominator by ${factor}: ${source} = ${answer}.`, `Reizini skaitītāju un saucēju ar ${factor}: ${source} = ${answer}.`, `Умножь числитель и знаменатель на ${factor}: ${source} = ${answer}.`), o);
const simplify = (source, answer, wrong, factor, o) => equal(o?.q ?? W(`Which is the simplest form of ${source}?`, `Kāda ir daļas ${source} vienkāršākā forma?`, `Как выглядит дробь ${source} в несократимом виде?`),
  source, answer, wrong, W(`Divide the numerator and denominator by ${factor}: ${source} = ${answer}.`, `Dali skaitītāju un saucēju ar ${factor}: ${source} = ${answer}.`, `Раздели числитель и знаменатель на ${factor}: ${source} = ${answer}.`), o);
const part = (n, d, total, wrong, o) => {
  const one = total / d, value = one * n;
  return pick(o?.q ?? W(`What is ${n}/${d} of ${total}?`, `Cik ir ${n}/${d} no ${total}?`, `Сколько будет ${n}/${d} от ${total}?`), String(value), wrong,
    eq(`${total} ÷ ${d} = ${one}, ${one} × ${n} = ${value}`), { amount: [n, d, total], ...o });
};

export const HARD_FRACTIONS = {
  'hard-fractions-amounts': {
    title: W('Fractions of amounts', 'Daļa no daudzuma', 'Дробь от числа'),
    description: W('Find unit and non-unit fractions of quantities, time, money and distance.',
      'Atrodi daļas no daudzuma, laika, naudas un attāluma.',
      'Находи части от количества, времени, денег и расстояния.'),
    hint: W('Divide the amount by the denominator to find one part, then multiply by the numerator. For what is left, subtract from the whole.',
      'Dali daudzumu ar saucēju, lai atrastu vienu daļu, tad reizini ar skaitītāju. Atlikumu iegūsti, atņemot no veselā.',
      'Раздели величину на знаменатель, чтобы найти одну долю, и умножь на числитель. Остаток найдёшь вычитанием из целого.'),
    steps: '1222333333',
    puzzles: () => [
      pick(W('Max shares 20 coins into 4 equal piles. What is 1/4 of the coins?', 'Makss sadala 20 monētas 4 vienādās kaudzītēs. Cik monētu ir 1/4 no tām?', 'Макс раскладывает 20 монет в 4 равные стопки. Сколько монет составляет 1/4?'), '5', ['4', '10'],
        eq('20 ÷ 4 = 5'), { share: [20, 4, 'coin'], amount: [1, 4, 20] }),
      part(3, 4, 20, ['5', '12'], { ...write, q: W('Anna scores 3/4 of 20 quiz points. How many points is that?', 'Anna viktorīnā iegūst 3/4 no 20 punktiem. Cik punktu tas ir?', 'Анна набирает в викторине 3/4 от 20 баллов. Сколько это баллов?') }),
      claim(W('Max says 2/5 of a 35 km trail is 14 km. Is that right?', 'Makss saka, ka 2/5 no 35 km takas ir 14 km. Vai tā ir taisnība?', 'Макс говорит, что 2/5 тропы длиной 35 км — это 14 км. Это так?'), '35 ÷ 5 × 2 = 14', true,
        eq('35 ÷ 5 = 7, 7 × 2 = 14'), of),
      fix(W('Minka worked out 3/8 of 40 and made an error. What is the correct value?', 'Minka aprēķināja 3/8 no 40 un kļūdījās. Kāda ir pareizā vērtība?', 'Минка вычисляла 3/8 от 40 и ошиблась. Какое значение верно?'),
        '3/8 × 40 = 40 ÷ 8 + 3 = 8', '15', ['24', '5'], eq('40 ÷ 8 = 5, 5 × 3 = 15'), of),
      part(2, 9, 45, ['5', '18']),
      pick(W('Max has cycled 5/6 of a 42 km route. How many kilometres remain?', 'Makss ar velosipēdu veicis 5/6 no 42 km maršruta. Cik kilometru atlicis?', 'Макс проехал на велосипеде 5/6 маршрута в 42 км. Сколько километров осталось?'), '7', ['35', '6'],
        W('42 ÷ 6 = 7 km is one sixth, and exactly one sixth remains.', 'Viena sestdaļa ir 42 ÷ 6 = 7 km, un atlikusi tieši viena sestdaļa.', 'Одна шестая — это 42 ÷ 6 = 7 км, и осталась ровно одна шестая.'), of),
      claim(W('Is 5/8 of 48 more than 32?', 'Vai 5/8 no 48 ir vairāk nekā 32?', '5/8 от 48 больше, чем 32?'), '48 ÷ 8 × 5 > 32', false,
        eq('48 ÷ 8 = 6, 6 × 5 = 30, 30 < 32'), of),
      pick(W("From Anna's budget of €72, food takes 5/12 and transport 1/4. How many euros remain?", 'No Annas 72 € budžeta ēdienam aiziet 5/12 un transportam 1/4. Cik eiro paliek?', 'Из бюджета Анны в 72 € на еду уходит 5/12, а на транспорт — 1/4. Сколько евро остаётся?'), '24', ['30', '48'],
        W('Food costs €30 and transport €18, so 72 − 30 − 18 = 24.', 'Ēdiens maksā 30 €, transports 18 €, tātad 72 − 30 − 18 = 24.', 'Еда стоит 30 €, транспорт — 18 €, значит, 72 − 30 − 18 = 24.'), { ...of, ...write }),
      pick(W("3/7 of Max's stamp collection is 24 stamps. How many stamps are there in all?", '3/7 no Maksa pastmarku kolekcijas ir 24 pastmarkas. Cik pastmarku ir pavisam?', '3/7 коллекции Макса — это 24 марки. Сколько марок в коллекции всего?'), '56', ['72', '32'],
        W('One seventh is 24 ÷ 3 = 8 stamps, so the whole collection is 8 × 7 = 56.', 'Viena septītdaļa ir 24 ÷ 3 = 8 pastmarkas, tātad visa kolekcija ir 8 × 7 = 56.', 'Одна седьмая — это 24 ÷ 3 = 8 марок, значит, вся коллекция — 8 × 7 = 56.'), of),
      pick(W("Anna's recipe uses 3/10 of a 500 g bag of rice. How many grams is that?", 'Annas receptē izmanto 3/10 no 500 g rīsu paciņas. Cik tas ir gramu?', 'В рецепте Анны берут 3/10 пакета риса массой 500 г. Сколько это граммов?'), '150', ['50', '350'],
        eq('500 ÷ 10 = 50, 50 × 3 = 150'), { ...of, respond: 'judge' }),
    ],
  },
  'hard-fractions-apply': {
    title: W('Equivalent and simplest forms', 'Vienādas un saīsinātas daļas', 'Равные и сокращённые дроби'),
    description: W('Expand and simplify fractions without changing their value.',
      'Paplašini un saīsini daļas, nemainot to vērtību.',
      'Расширяй и сокращай дроби, не меняя их значения.'),
    hint: W('Multiply or divide the numerator and denominator by the same number. A fraction is fully simplified when only one divides both.',
      'Reizini vai dali skaitītāju un saucēju ar vienu un to pašu skaitli. Daļa ir pilnībā saīsināta, ja skaitītāju un saucēju dala tikai 1.',
      'Умножай или дели числитель и знаменатель на одно и то же число. Дробь несократима, когда оба делятся только на единицу.'),
    steps: '1222222222',
    puzzles: () => [
      matching('1/2', 12, '6/12', ['5/12', '2/12'], 6, { q: W('The picture shows one half. Which fraction with denominator 12 is the same amount?', 'Attēlā redzama puse. Kura daļa ar saucēju 12 ir tikpat liela?', 'На картинке половина. Какая дробь со знаменателем 12 равна ей?') }),
      simplify('12/18', '2/3', ['3/4', '6/12'], 6, { q: W('Max has solved 12/18 of a quiz. What is that fraction in simplest form?', 'Makss atrisināja 12/18 no viktorīnas. Kāda ir šīs daļas saīsinātā forma?', 'Макс решил 12/18 викторины. Как записать эту дробь в несократимом виде?') }),
      claim(W('Anna says 15/25 is the same as 3/5. Is she right?', 'Anna saka, ka 15/25 ir tas pats, kas 3/5. Vai viņai ir taisnība?', 'Анна говорит, что 15/25 — то же самое, что 3/5. Она права?'), '15/25 = 3/5', true,
        W('Dividing both parts by 5 gives 15/25 = 3/5.', 'Dalot skaitītāju un saucēju ar 5, iegūst 15/25 = 3/5.', 'Разделив числитель и знаменатель на 5, получим 15/25 = 3/5.'), same),
      fix(W('Minka subtracted 6 from both parts of 18/24. What is its true simplest form?', 'Minka no daļas 18/24 skaitītāja un saucēja atņēma 6. Kāda ir pareizā saīsinātā forma?', 'Минка вычла 6 из числителя и знаменателя дроби 18/24. Какой несократимый вид верен?'),
        '18/24 = 12/18', '3/4', ['2/3', '12/18'], W('Divide by 6 instead of subtracting: 18/24 = 3/4.', 'Jādala ar 6, nevis jāatņem: 18/24 = 3/4.', 'Нужно делить на 6, а не вычитать: 18/24 = 3/4.'), same),
      matching('3/8', 24, '9/24', ['6/24', '15/24'], 3),
      part(3, 4, 36, ['9', '24'], { review: 'hard-fractions-amounts', q: W("Max's team has won 3/4 of 36 matches. How many wins is that?", 'Maksa komanda uzvarējusi 3/4 no 36 spēlēm. Cik uzvaru tas ir?', 'Команда Макса выиграла 3/4 от 36 матчей. Сколько это побед?') }),
      pick(W('Anna wrote 14/21, 20/30 and 27/36. Which one does not equal 2/3?', 'Anna uzrakstīja 14/21, 20/30 un 27/36. Kura no daļām nav vienāda ar 2/3?', 'Анна записала 14/21, 20/30 и 27/36. Какая из дробей не равна 2/3?'), '27/36', ['14/21', '20/30'],
        W('14/21 and 20/30 simplify to 2/3, but 27/36 simplifies to 3/4.', '14/21 un 20/30 saīsinās līdz 2/3, bet 27/36 līdz 3/4.', '14/21 и 20/30 сокращаются до 2/3, а 27/36 — до 3/4.'), same),
      pick(W('Which of 21/28, 25/36 and 27/45 is already in simplest form?', 'Kura no daļām 21/28, 25/36 un 27/45 vairs nav saīsināma?', 'Какая из дробей 21/28, 25/36 и 27/45 уже несократима?'), '25/36', ['21/28', '27/45'],
        W('21/28 divides by 7 and 27/45 by 9, but 25 and 36 share no factor above 1.', '21/28 var dalīt ar 7, 27/45 ar 9, bet 25 un 36 nav kopīga dalītāja, kas lielāks par 1.', '21/28 сокращается на 7, 27/45 — на 9, а у 25 и 36 нет общего делителя больше 1.'), { ...same, respond: 'judge' }),
      matching('4/7', 35, '20/35', ['16/35', '25/35'], 5, { q: W('Rewrite with denominator 35: which fraction equals 4/7?', 'Pārraksti ar saucēju 35: kura daļa ir vienāda ar 4/7?', 'Приведи к знаменателю 35: какая дробь равна 4/7?') }),
      claim(W('Max says 16/40 and 3/8 are equal. Is Max right?', 'Makss saka, ka 16/40 un 3/8 ir vienādi. Vai Maksam ir taisnība?', 'Макс говорит, что 16/40 и 3/8 равны. Макс прав?'), '16/40 = 3/8', false,
        W('16/40 simplifies to 2/5, and 2/5 is a different amount from 3/8.', '16/40 saīsinās līdz 2/5, un 2/5 nav vienāds ar 3/8.', '16/40 сокращается до 2/5, а 2/5 не то же, что 3/8.'), same),
    ],
  },
  'hard-fractions-explore-3': {
    title: W('Common denominators', 'Kopsaucēji', 'Общий знаменатель'),
    description: W('Compare and order fractions that have different denominators.',
      'Salīdzini un sakārto daļas ar dažādiem saucējiem.',
      'Сравнивай и упорядочивай дроби с разными знаменателями.'),
    hint: W('Find a number that both denominators divide into. Rewrite both fractions with it, then compare the numerators.',
      'Atrodi skaitli, kas dalās ar abiem saucējiem. Pārraksti abas daļas ar to un salīdzini skaitītājus.',
      'Найди число, которое делится на оба знаменателя. Приведи к нему обе дроби и сравни числители.'),
    steps: '1222333333',
    puzzles: () => [
      larger('3/4', '5/8', eq('3/4 = 6/8, 6/8 > 5/8'), { q: W('Anna ran 3/4 of a lap and Max 5/8. Which distance is longer?', 'Anna noskrēja 3/4 apļa, Makss 5/8. Kurš attālums ir garāks?', 'Анна пробежала 3/4 круга, а Макс 5/8. Какое расстояние больше?') }),
      pick(W('Which common denominator suits 2/3 and 3/5?', 'Kurš kopsaucējs der daļām 2/3 un 3/5?', 'Какой общий знаменатель подходит для 2/3 и 3/5?'), '15', ['8', '10'],
        W('15 is divisible by both 3 and 5: 2/3 = 10/15 and 3/5 = 9/15.', '15 dalās gan ar 3, gan ar 5: 2/3 = 10/15 un 3/5 = 9/15.', '15 делится и на 3, и на 5: 2/3 = 10/15 и 3/5 = 9/15.'), unlike),
      larger('7/10', '2/3', eq('7/10 = 21/30, 2/3 = 20/30, 21/30 > 20/30')),
      claim(W('Max scored 5/6 on one test and 7/9 on another. Was the first score higher?', 'Makss vienā testā ieguva 5/6, otrā 7/9. Vai pirmais rezultāts bija augstāks?', 'Макс получил за один тест 5/6, а за другой 7/9. Первый результат был выше?'), '5/6 > 7/9', true,
        eq('5/6 = 15/18, 7/9 = 14/18, 15/18 > 14/18'), common),
      larger('7/12', '5/9', eq('7/12 = 21/36, 5/9 = 20/36, 21/36 > 20/36'), { q: W("Max's tank is 5/9 full and Anna's 7/12. Which level is higher?", 'Maksa tvertne ir 5/9 pilna, Annas 7/12. Kurš līmenis ir augstāks?', 'Бак Макса заполнен на 5/9, а у Анны — на 7/12. Какой уровень выше?') }),
      simplify('18/30', '3/5', ['2/3', '9/20'], 6, { review: 'hard-fractions-apply' }),
      pick(W('Anna has run 11/15 of a route and Max 7/10. Who is further along?', 'Anna ir noskrējusi 11/15 maršruta, bet Makss 7/10. Kurš ir ticis tālāk?', 'Анна пробежала 11/15 маршрута, а Макс — 7/10. Кто продвинулся дальше?'),
        W('Anna', 'Anna', 'Анна'), [W('Max', 'Makss', 'Макс'), W('They are level', 'Abi vienādi', 'Они наравне')],
        eq('11/15 = 22/30, 7/10 = 21/30, 22/30 > 21/30'), common),
      pick(W("Anna's jumps are 3/4, 2/3 and 7/10 m. Which order goes from shortest to longest?", 'Annas lēcieni ir 3/4, 2/3 un 7/10 m. Kura secība ir no īsākā līdz garākajam?', 'Прыжки Анны: 3/4, 2/3 и 7/10 м. В каком порядке они идут от короткого к длинному?'),
        '2/3, 7/10, 3/4', ['3/4, 7/10, 2/3', '7/10, 2/3, 3/4'], eq('2/3 = 40/60, 7/10 = 42/60, 3/4 = 45/60'), common),
      larger('4/5', '7/9', eq('4/5 = 36/45, 7/9 = 35/45, 36/45 > 35/45')),
      claim(W('Minka says 7/12 beats 5/8. Is Minka right?', 'Minka saka, ka 7/12 ir vairāk nekā 5/8. Vai Minkai ir taisnība?', 'Минка говорит, что 7/12 больше, чем 5/8. Минка права?'), '7/12 > 5/8', false,
        eq('7/12 = 14/24, 5/8 = 15/24, 14/24 < 15/24'), common),
    ],
  },
  'hard-fractions-explore-4': {
    title: W('Add and subtract alike', 'Vienādu saucēju darbības', 'Одинаковые знаменатели'),
    description: W('Add and subtract fractions that already share a denominator.',
      'Saskaiti un atņem daļas, kurām jau ir viens saucējs.',
      'Складывай и вычитай дроби с общим знаменателем.'),
    hint: W('With equal denominators the parts are the same size. Add or subtract the numerators and keep the denominator.',
      'Ja saucēji ir vienādi, daļas ir vienāda lieluma. Saskaiti vai atņem skaitītājus, saucēju atstāj nemainītu.',
      'При равных знаменателях доли одного размера. Складывай или вычитай числители, а знаменатель оставляй.'),
    steps: '1222333333',
    puzzles: () => [
      calc('2/9 + 5/9', '7/9', ['7/18', '3/9'], eq('2/9 + 5/9 = 7/9'), { ...add, ...write, q: W('Max reads 2/9 of a book on Monday and 5/9 on Tuesday. How much is 2/9 + 5/9 of the book?', 'Makss pirmdien izlasa 2/9 grāmatas un otrdien 5/9. Cik liela daļa ir 2/9 + 5/9?', 'Макс прочитал 2/9 книги в понедельник и 5/9 во вторник. Чему равно 2/9 + 5/9?') }),
      pick(W("Anna's bottle is 7/8 full, and 4/8 of a bottle is drunk. What fraction remains?", 'Annas pudele ir 7/8 pilna, un izdzer 4/8 pudeles. Kāda daļa paliek?', 'Бутылка Анны заполнена на 7/8, и 4/8 бутылки выпито. Какая часть остаётся?'), '3/8', ['11/8', '3/16'],
        eq('7/8 − 4/8 = 3/8'), add),
      claim(W('Max wrote 3/11 + 5/11 = 8/22. Is it correct?', 'Makss uzrakstīja: 3/11 + 5/11 = 8/22. Vai tas ir pareizi?', 'Макс записал: 3/11 + 5/11 = 8/22. Это верно?'), '3/11 + 5/11 = 8/22', false,
        W('The denominator names the part size and stays: 3/11 + 5/11 = 8/11.', 'Saucējs nosauc daļas lielumu un nemainās: 3/11 + 5/11 = 8/11.', 'Знаменатель называет размер доли и не меняется: 3/11 + 5/11 = 8/11.'), add),
      fix(W('Minka added 4/15 and 7/15 and slipped. What is the correct result?', 'Minka saskaitīja 4/15 un 7/15 un kļūdījās. Kāds ir pareizais rezultāts?', 'Минка сложила 4/15 и 7/15 и ошиблась. Какой результат верен?'),
        '4/15 + 7/15 = 11/30', '11/15', ['3/15', '11/45'], eq('4/15 + 7/15 = 11/15'), add),
      pick(W('Max covers 5/12 of a course, then 4/12 more. What fraction is left?', 'Makss veic 5/12 distances un tad vēl 4/12. Kāda daļa atlikusi?', 'Макс преодолевает 5/12 дистанции, потом ещё 4/12. Какая часть осталась?'), '3/12', ['9/12', '1/12'],
        eq('5/12 + 4/12 = 9/12, 12/12 − 9/12 = 3/12'), add),
      larger('9/14', '4/7', eq('4/7 = 8/14, 9/14 > 8/14'), { review: 'hard-fractions-explore-3', q: W('Anna has saved 4/7 of her goal and Max 9/14 of his. Which share is bigger?', 'Anna iekrājusi 4/7 sava mērķa, Makss 9/14 sava. Kura daļa ir lielāka?', 'Анна накопила 4/7 своей цели, а Макс 9/14 своей. Чья доля больше?') }),
      calc('17/20 − 9/20 + 4/20', '12/20', ['4/20', '13/20'], eq('17/20 − 9/20 = 8/20, 8/20 + 4/20 = 12/20'), add),
      pick(W("Max's rain tank is 3/16 full. Then 9/16 flows in and 5/16 is used. What fraction is in it?", 'Maksa lietus ūdens tvertne ir 3/16 pilna. Ietek 9/16 un izlieto 5/16. Kāda daļa tajā ir?', 'Бак Макса для дождевой воды заполнен на 3/16. Натекает 9/16, расходуют 5/16. Какая часть бака заполнена?'), '7/16', ['17/16', '1/16'],
        eq('3/16 + 9/16 = 12/16, 12/16 − 5/16 = 7/16'), { ...add, ...write }),
      calc('6/13 + 4/13', '10/13', ['10/26', '2/13'], eq('6/13 + 4/13 = 10/13'), add),
      claim(W('Anna says 11/16 − 5/16 equals 6/16. Is Anna right?', 'Anna saka, ka 11/16 − 5/16 ir 6/16. Vai Annai ir taisnība?', 'Анна говорит, что 11/16 − 5/16 = 6/16. Анна права?'), '11/16 − 5/16 = 6/16', true,
        eq('11/16 − 5/16 = 6/16'), add),
    ],
  },
  'hard-fractions-explore-5': {
    title: W('Add unlike denominators', 'Dažādu saucēju darbības', 'Разные знаменатели'),
    description: W('Find a common denominator before adding or subtracting.',
      'Pirms saskaiti vai atņem, atrodi kopsaucēju.',
      'Находи общий знаменатель перед сложением и вычитанием.'),
    hint: W('First rewrite the fractions with a common denominator. Then add or subtract only the numerators.',
      'Vispirms pārraksti daļas ar kopsaucēju. Tad saskaiti vai atņem tikai skaitītājus.',
      'Сначала приведи дроби к общему знаменателю. Потом складывай или вычитай только числители.'),
    steps: '1222333333',
    puzzles: () => [
      calc('1/2 + 1/4', '3/4', ['2/6', '1/6'], eq('1/2 = 2/4, 2/4 + 1/4 = 3/4'), { ...unlike, ...write, q: W('Anna eats 1/2 of a pie and Max eats 1/4. How much is 1/2 + 1/4 of the pie?', 'Anna apēd 1/2 pīrāga, Makss apēd 1/4. Cik liela pīrāga daļa ir 1/2 + 1/4?', 'Анна съела 1/2 пирога, а Макс 1/4. Какая часть пирога — это 1/2 + 1/4?') }),
      calc('2/3 + 1/6', '5/6', ['3/9', '3/6'], eq('2/3 = 4/6, 4/6 + 1/6 = 5/6'), unlike),
      claim(W('Max adds 1/4 and 3/8 and gets 5/8. Is he right?', 'Makss saskaita 1/4 un 3/8 un iegūst 5/8. Vai viņam ir taisnība?', 'Макс складывает 1/4 и 3/8 и получает 5/8. Он прав?'), '1/4 + 3/8 = 5/8', true,
        eq('1/4 = 2/8, 2/8 + 3/8 = 5/8'), unlike),
      fix(W('Minka wrote 1/3 + 1/4 = 2/7. What is the correct sum?', 'Minka uzrakstīja: 1/3 + 1/4 = 2/7. Kāda ir pareizā summa?', 'Минка записала: 1/3 + 1/4 = 2/7. Какая сумма верна?'),
        '1/3 + 1/4 = 2/7', '7/12', ['2/12', '1/12'], eq('4/12 + 3/12 = 7/12'), unlike),
      pick(W("Anna's walk takes 2/5 of a morning and a swim 3/10. What fraction is used?", 'Annas pastaiga aizņem 2/5 rīta, peldēšana 3/10. Kāda rīta daļa ir izmantota?', 'Прогулка Анны занимает 2/5 утра, а плавание 3/10. Какая часть утра занята?'), '7/10', ['5/15', '5/10'],
        eq('2/5 = 4/10, 4/10 + 3/10 = 7/10'), unlike),
      calc('9/14 − 3/14', '6/14', ['12/14', '6/28'], eq('9/14 − 3/14 = 6/14'), { ...add, review: 'hard-fractions-explore-4', q: W('Max has 9/14 m of rope and cuts off 3/14 m. How many metres is 9/14 − 3/14?', 'Maksam ir 9/14 m auklas, un viņš nogriež 3/14 m. Cik metru ir 9/14 − 3/14?', 'У Макса 9/14 м верёвки, он отрезает 3/14 м. Сколько метров составляет 9/14 − 3/14?') }),
      fix(W('Minka wrote 5/6 − 3/8 = 2/2. What is the correct difference?', 'Minka uzrakstīja: 5/6 − 3/8 = 2/2. Kāda ir pareizā starpība?', 'Минка записала: 5/6 − 3/8 = 2/2. Какая разность верна?'),
        '5/6 − 3/8 = 2/2', '11/24', ['8/24', '13/24'], eq('20/24 − 9/24 = 11/24'), unlike),
      pick(W("Anna's garden is 1/3 vegetables and 2/5 lawn, and the rest is paving. What fraction is paving?", 'Annas dārzā 1/3 ir dārzeņi, 2/5 zāliens, pārējais bruģis. Kāda daļa ir bruģis?', 'В саду Анны 1/3 занимают овощи, 2/5 — газон, остальное — плитка. Какую часть занимает плитка?'), '4/15', ['11/15', '12/15'],
        eq('5/15 + 6/15 = 11/15, 15/15 − 11/15 = 4/15'), { ...unlike, ...write }),
      matching('3/5', 20, '12/20', ['9/20', '15/20'], 4, { review: 'hard-fractions-apply' }),
      claim(W('Is 2/3 − 1/4 equal to 1/12?', 'Vai 2/3 − 1/4 ir 1/12?', 'Верно ли, что 2/3 − 1/4 = 1/12?'), '2/3 − 1/4 = 1/12', false,
        eq('8/12 − 3/12 = 5/12'), unlike),
    ],
  },
  'hard-fractions-explore-6': {
    title: W('Mixed numbers', 'Jaukti skaitļi', 'Смешанные числа'),
    description: W('Move between improper fractions and mixed numbers and use both.',
      'Pārvērt neīstas daļas jauktos skaitļos un atpakaļ.',
      'Переходи от неправильных дробей к смешанным числам и обратно.'),
    hint: W('Divide the numerator by the denominator: the quotient counts wholes and the remainder stays over the denominator. Multiply and add to go back.',
      'Dali skaitītāju ar saucēju: dalījums rāda veselos, atlikums paliek virs saucēja. Lai pārvērstu atpakaļ, reizini un pieskaiti.',
      'Раздели числитель на знаменатель: частное даёт целые, а остаток остаётся над знаменателем. Обратно: умножь и прибавь.'),
    steps: '1222333333',
    puzzles: () => [
      pick(W('After a party, 7/4 pizzas are left for Anna. Which mixed number is that?', 'Pēc ballītes Annai palikušas 7/4 picas. Kurš jauktais skaitlis tas ir?', 'После праздника у Анны осталось 7/4 пиццы. Какое это смешанное число?'), '1 3/4', ['3 1/4', '1 4/7'],
        W('Four quarters make 1 whole and 3 quarters are left: 7/4 = 1 3/4.', 'Četras ceturtdaļas veido 1 veselu, un paliek 3: 7/4 = 1 3/4.', 'Четыре четверти дают 1 целое, и остаётся 3: 7/4 = 1 3/4.'), add),
      pick(W('Which improper fraction equals 3 2/5?', 'Kura neīstā daļa ir vienāda ar 3 2/5?', 'Какая неправильная дробь равна 3 2/5?'), '17/5', ['6/5', '32/5'],
        eq('3 × 5 + 2 = 17, 3 2/5 = 17/5'), { ...add, ...write }),
      claim(W('Max says 13/8 equals 1 + 5/8. Is that right?', 'Makss saka, ka 13/8 ir 1 + 5/8. Vai tā ir taisnība?', 'Макс говорит, что 13/8 = 1 + 5/8. Это так?'), '13/8 = 1 + 5/8', true,
        W('Eight eighths make one whole and five remain: 13/8 = 1 + 5/8.', 'Astoņas astotdaļas veido veselu, un paliek piecas: 13/8 = 1 + 5/8.', 'Восемь восьмых дают целое, и остаётся пять: 13/8 = 1 + 5/8.'), add),
      fix(W('Minka turned 17/5 into a mixed number and slipped. What is correct?', 'Minka pārvērta 17/5 jauktajā skaitlī un kļūdījās. Kas ir pareizi?', 'Минка превратила 17/5 в смешанное число и ошиблась. Что верно?'),
        '17/5 = 3 4/5', '3 2/5', ['3 5/2', '2 3/5'], eq('17 − 3 × 5 = 2, 17/5 = 3 2/5'), add),
      pick(W('A bakery sells 19 slices from pies cut into 8. How many pies is that?', 'Maiznīca pārdod 19 šķēles no pīrāgiem, kas sagriezti 8 daļās. Cik tas ir pīrāgu?', 'Пекарня продала 19 кусков пирогов, разрезанных на 8 частей. Сколько это пирогов?'), '2 3/8', ['3 2/8', '1 9/8'],
        eq('19 − 2 × 8 = 3, 19/8 = 2 3/8'), add),
      calc('3/4 + 5/12', '14/12', ['8/16', '8/12'], eq('3/4 = 9/12, 9/12 + 5/12 = 14/12'), { ...unlike, review: 'hard-fractions-explore-5' }),
      larger('23/8', '14/5', eq('23/8 = 115/40, 14/5 = 112/40, 115/40 > 112/40'), { q: W('Anna walked 14/5 km and Max 23/8 km. Which walk is longer?', 'Anna nogāja 14/5 km, Makss 23/8 km. Kurš gājiens ir garāks?', 'Анна прошла 14/5 км, а Макс 23/8 км. Чей путь длиннее?') }),
      pick(W("Max's trip takes 1 3/4 hours out and 2 5/12 hours back. Write the total time in hours as a fraction with denominator 12.", 'Maksa ceļš turp aizņem 1 3/4 stundas, atpakaļ 2 5/12 stundas. Pieraksti kopējo laiku stundās kā daļu ar saucēju 12.', 'Дорога Макса туда занимает 1 3/4 часа, обратно 2 5/12 часа. Запиши всё время в часах дробью со знаменателем 12.'), '50/12', ['38/12', '46/12'],
        eq('1 3/4 = 21/12, 2 5/12 = 29/12, 21/12 + 29/12 = 50/12'), { ...unlike, ...write }),
      pick(W('Which mixed number equals 29/6?', 'Kurš jauktais skaitlis ir vienāds ar 29/6?', 'Какое смешанное число равно 29/6?'), '4 5/6', ['5 4/6', '4 1/6'],
        eq('29 − 4 × 6 = 5, 29/6 = 4 5/6'), add),
      claim(W('Is 4 2/7 equal to 26/7?', 'Vai 4 2/7 ir 26/7?', 'Верно ли, что 4 2/7 = 26/7?'), '4 + 2/7 = 26/7', false,
        eq('4 × 7 + 2 = 30, 4 2/7 = 30/7'), add),
    ],
  },
  'hard-fractions-explore-7': {
    title: W('Multiply by a whole', 'Daļa reiz skaitlis', 'Дробь на число'),
    description: W('Multiply a fraction by a whole number in recipes, training and daily plans.',
      'Reizini daļu ar veselu skaitli receptēs, treniņos un dienas plānos.',
      'Умножай дробь на целое число в рецептах, тренировках и планах.'),
    hint: W('Multiply the numerator by the whole number and keep the denominator. Then take out wholes or simplify if it helps.',
      'Reizini skaitītāju ar veselo skaitli, saucēju atstāj. Ja vajag, izdali veselos vai saīsini.',
      'Умножь числитель на целое число, а знаменатель оставь. Если нужно, выдели целую часть или сократи.'),
    steps: '1222333333',
    puzzles: () => [
      calc('3 × 2/7', '6/7', ['6/21', '5/7'], eq('3 × 2/7 = 6/7'), { ...add, ...write, q: W('Anna runs 3 laps of 2/7 km each. How many kilometres is 3 × 2/7?', 'Anna noskrien 3 apļus, katrs 2/7 km. Cik kilometru ir 3 × 2/7?', 'Анна пробегает 3 круга по 2/7 км. Сколько километров составляет 3 × 2/7?') }),
      pick(W('The cat eats 3/8 of a large tin each day. How many tins in 5 days?', 'Kaķis dienā apēd 3/8 lielās bundžas. Cik bundžu 5 dienās?', 'Кот съедает в день 3/8 большой банки. Сколько банок за 5 дней?'), '15/8', ['8/8', '15/40'],
        eq('5 × 3/8 = 15/8'), add),
      claim(W('Max says 4 × 3/5 equals 7/5. Is Max right?', 'Makss saka, ka 4 × 3/5 ir 7/5. Vai Maksam ir taisnība?', 'Макс говорит, что 4 × 3/5 = 7/5. Макс прав?'), '4 × 3/5 = 7/5', false,
        W('Multiply, do not add: 4 × 3 = 12, so the result is 12/5.', 'Jāreizina, nevis jāsaskaita: 4 × 3 = 12, tātad iegūst 12/5.', 'Нужно умножать, а не складывать: 4 × 3 = 12, значит, получается 12/5.'), add),
      fix(W('Minka multiplied both parts of 5/9 by 6. What is 6 × 5/9?', 'Minka ar 6 sareizināja gan daļas 5/9 skaitītāju, gan saucēju. Cik patiesībā ir 6 × 5/9?', 'Минка умножила на 6 и числитель, и знаменатель дроби 5/9. Чему равно 6 × 5/9?'),
        '6 × 5/9 = 30/54', '30/9', ['11/9', '5/54'], eq('6 × 5/9 = 30/9'), add),
      pick(W('Max trains 5/6 of an hour a day for 12 days. How many hours is that?', 'Makss trenējas 5/6 stundas dienā 12 dienas. Cik tas ir stundu?', 'Макс тренируется 5/6 часа в день 12 дней. Сколько это часов?'), '10', ['2', '60'],
        eq('12 × 5 = 60, 60 ÷ 6 = 10'), { ...of, ...write }),
      pick(W('Which mixed number equals 7 × 3/4?', 'Kurš jauktais skaitlis ir vienāds ar 7 × 3/4?', 'Какое смешанное число равно 7 × 3/4?'), '5 1/4', ['7 3/4', '4 3/4'],
        eq('7 × 3/4 = 21/4, 21/4 = 5 1/4'), { ...add, review: 'hard-fractions-explore-6' }),
      claim(W("One of Anna's batches needs 2/3 kg of flour. Do 9 batches need 6 kg?", 'Vienai Annas porcijai vajag 2/3 kg miltu. Vai 9 porcijām vajag 6 kg?', 'На одну порцию Анны нужно 2/3 кг муки. На 9 порций нужно 6 кг?'), '9 × 2/3 = 6', true,
        eq('9 × 2 = 18, 18 ÷ 3 = 6'), of),
      pick(W('From 8 litres, a coach fills 7 bottles of 3/4 litre. How many 1/4-litre cups can the rest fill?', 'No 8 litriem treneris piepilda 7 pudeles pa 3/4 litra. Cik glāžu pa 1/4 litra var piepildīt ar atlikumu?', 'Из 8 литров тренер наполняет 7 бутылок по 3/4 литра. Сколько стаканов по 1/4 литра можно наполнить остатком?'), '11', ['21', '32'],
        W('8 litres are 32 quarters and the bottles take 7 × 3 = 21, so the rest fills 32 − 21 = 11 cups.', '8 litri ir 32 ceturtdaļas, pudelēm vajag 7 × 3 = 21, tātad atlikumā ir 32 − 21 = 11 glāzes.', '8 литров — это 32 четверти, на бутылки уходит 7 × 3 = 21, значит, остатка хватит на 32 − 21 = 11 стаканов.'), { ...add, ...write }),
      calc('8 × 5/12', '40/12', ['13/12', '40/96'], eq('8 × 5/12 = 40/12'), add),
      claim(W('Is 10 × 3/10 equal to 30?', 'Vai 10 × 3/10 ir 30?', 'Верно ли, что 10 × 3/10 = 30?'), '10 × 3/10 = 30', false,
        eq('10 × 3 = 30, 30 ÷ 10 = 3'), add),
    ],
  },
  'hard-fractions-explore-8': {
    title: W('Fractions and decimals', 'Daļas un decimāldaļas', 'Дроби и десятичные'),
    description: W('Convert between fractions and decimals and compare the two forms.',
      'Pārvērt daļas decimāldaļās un atpakaļ un salīdzini abus pierakstus.',
      'Переводи дроби в десятичные и обратно и сравнивай обе записи.'),
    hint: W('Rewrite the denominator as ten, a hundred or a thousand, then place the digits after the decimal point. Dividing numerator by denominator also works.',
      'Pārraksti daļu ar saucēju desmit, simts vai tūkstotis un liec ciparus aiz komata. Var arī dalīt skaitītāju ar saucēju.',
      'Приведи дробь к знаменателю десять, сто или тысяча и поставь цифры после запятой. Можно и разделить числитель на знаменатель.'),
    steps: '1122333333',
    puzzles: () => [
      pick(W('Max swam 3/5 km. Which decimal number of kilometres is that?', 'Makss nopeldēja 3/5 km. Kāds tas ir decimāldaļskaitlis kilometros?', 'Макс проплыл 3/5 км. Какая это десятичная дробь в километрах?'), '0.6', ['0.35', '3.5'],
        W('Make the bottom number 10: 3/5 = 6/10 = 0.6.', 'Pārveido saucēju par 10: 3/5 = 6/10 = 0,6.', 'Приведи знаменатель к 10: 3/5 = 6/10 = 0,6.'), link),
      pick(W('Which decimal equals 7/20?', 'Kura decimāldaļa ir vienāda ar 7/20?', 'Какая десятичная дробь равна 7/20?'), '0.35', ['0.72', '0.07'],
        W('Make the bottom number 100: 7/20 = 35/100 = 0.35.', 'Pārveido saucēju par 100: 7/20 = 35/100 = 0,35.', 'Приведи знаменатель к 100: 7/20 = 35/100 = 0,35.'), { ...link, ...write }),
      claim(W('Anna writes 9/25 as 36/100. Are they equal?', 'Anna pieraksta 9/25 kā 36/100. Vai tās ir vienādas?', 'Анна записывает 9/25 как 36/100. Они равны?'), '9/25 = 36/100', true,
        W('Multiply both parts by 4: 9/25 = 36/100.', 'Reizini skaitītāju un saucēju ar 4: 9/25 = 36/100.', 'Умножь числитель и знаменатель на 4: 9/25 = 36/100.'), link),
      fix(W('Minka wrote 7/100 as a decimal and slipped. What is correct?', 'Minka daļu 7/100 pierakstīja kā decimāldaļu un kļūdījās. Kas ir pareizi?', 'Минка записала 7/100 десятичной дробью и ошиблась. Что верно?'),
        W('7/100 = 0.7', '7/100 = 0,7', '7/100 = 0,7'), '0.07', ['0.70', '0.007'], W('Hundredths use the second place after the point: 7/100 = 0.07.', 'Simtdaļas raksta otrajā vietā aiz komata: 7/100 = 0,07.', 'Сотые стоят на втором месте после запятой: 7/100 = 0,07.'), link),
      pick(W('Which fraction in simplest form equals 65/100?', 'Kura saīsinātā daļa ir vienāda ar 65/100?', 'Какая несократимая дробь равна 65/100?'), '13/20', ['6/5', '13/25'],
        W('Divide both parts by 5: 65/100 = 13/20.', 'Dali skaitītāju un saucēju ar 5: 65/100 = 13/20.', 'Раздели числитель и знаменатель на 5: 65/100 = 13/20.'), same),
      pick(W("Max's family drives 100 km, and 3/8 of it is motorway. How many kilometres is that?", 'Maksa ģimene nobrauc 100 km, un 3/8 no tiem ir šoseja. Cik tas ir kilometru?', 'Семья Макса проезжает 100 км, и 3/8 пути идёт по трассе. Сколько это километров?'), '37.5', ['27.5', '62.5'],
        W('100 × 3 = 300 and 300 ÷ 8 gives 37.5 km.', '100 × 3 = 300, un, dalot 300 ar 8, iegūst 37,5 km.', '100 × 3 = 300, а при делении 300 на 8 получается 37,5 км.'), { ...of, review: 'hard-fractions-explore-7' }),
      larger('5/8', '62/100', W('5/8 = 625/1000 and 62/100 = 620/1000, so 5/8 is larger.', '5/8 = 625/1000 un 62/100 = 620/1000, tātad 5/8 ir lielāks.', '5/8 = 625/1000, а 62/100 = 620/1000, значит, 5/8 больше.'), { q: W('Anna filled 5/8 of a bottle and Max 62/100 of the same size. Which is more?', 'Anna piepildīja 5/8 pudeles, Makss 62/100 tikpat lielas. Kur ir vairāk?', 'Анна наполнила 5/8 бутылки, а Макс — 62/100 такой же. Где больше?') }),
      pick(W('On a 100 m course Anna runs 0.45 of it, then 3/10. What decimal is left?', '100 m distancē Anna noskrien 0,45 no tās un tad vēl 3/10. Kāda decimāldaļa atlikusi?', 'На дистанции 100 м Анна пробегает 0,45 пути, потом ещё 3/10. Какая часть пути осталась? Ответь десятичной дробью.'), '0.25', ['0.75', '0.15'],
        W('3/10 = 0.30, so 0.45 + 0.30 = 0.75 and 0.25 is left.', '3/10 = 0,30, tātad 0,45 + 0,30 = 0,75, un atlikusi 0,25.', '3/10 = 0,30, значит, 0,45 + 0,30 = 0,75, и остаётся 0,25.'), { ...link, ...write }),
      claim(W('Max says 4/5 equals 45/100. Is that true?', 'Makss saka, ka 4/5 ir vienāds ar 45/100. Vai tā ir patiesība?', 'Макс говорит, что 4/5 равно 45/100. Это правда?'), '4/5 = 45/100', false,
        W('Multiply both parts by 20: 4/5 = 80/100.', 'Reizini skaitītāju un saucēju ar 20: 4/5 = 80/100.', 'Умножь числитель и знаменатель на 20: 4/5 = 80/100.'), link),
      pick(W('Which decimal equals 11/50?', 'Kura decimāldaļa ir vienāda ar 11/50?', 'Какая десятичная дробь равна 11/50?'), '0.22', ['0.11', '0.55'],
        W('Make the bottom number 100: 11/50 = 22/100 = 0.22.', 'Pārveido saucēju par 100: 11/50 = 22/100 = 0,22.', 'Приведи знаменатель к 100: 11/50 = 22/100 = 0,22.'), link),
    ],
  },
  'hard-fractions-explore-9': {
    title: W('Several-step problems', 'Vairāku soļu uzdevumi', 'Задачи в несколько шагов'),
    description: W('Combine fraction skills in money, sport, travel and cooking problems.',
      'Savieno daļu prasmes uzdevumos par naudu, sportu, ceļošanu un ēst gatavošanu.',
      'Соединяй навыки с дробями в задачах о деньгах, спорте, поездках и готовке.'),
    hint: W('Work step by step. For each fraction, decide whether it refers to the total or to what is left, then add or subtract.',
      'Rēķini pa soļiem. Katrai daļai noskaidro, vai tā ir no kopējā vai no atlikuma, tad saskaiti vai atņem.',
      'Решай по шагам. Для каждой дроби определи, берётся она от всего или от остатка, а потом складывай или вычитай.'),
    steps: '2233333333',
    puzzles: () => [
      pick(W("From Max's €60 of savings, 1/3 is spent on a game. How many euros remain?", 'No Maksa 60 € ietaupījumiem 1/3 iztērē spēlei. Cik eiro paliek?', 'Из накоплений Макса в 60 € на игру тратят 1/3. Сколько евро остаётся?'), '40', ['20', '30'],
        eq('60 ÷ 3 = 20, 60 − 20 = 40'), of),
      claim(W("Anna's book has 120 pages. Is 3/4 of it 90 pages?", 'Annas grāmatā ir 120 lappuses. Vai 3/4 no tās ir 90 lappuses?', 'В книге Анны 120 страниц. 3/4 книги — это 90 страниц?'), '120 ÷ 4 × 3 = 90', true,
        eq('120 ÷ 4 = 30, 30 × 3 = 90'), of),
      pick(W('A team plays 60 matches, wins 3/5 and draws 1/4. How many does it lose?', 'Komanda aizvada 60 spēles, uzvar 3/5 un neizšķirti nospēlē 1/4. Cik spēļu zaudē?', 'Команда сыграла 60 матчей: 3/5 выиграно, 1/4 вничью. Сколько матчей проиграно?'), '9', ['24', '15'],
        W('36 matches are wins and 15 draws, so 60 − 36 − 15 = 9.', 'Uzvarētas 36 spēles, neizšķirtas 15, tātad 60 − 36 − 15 = 9.', 'Побед 36, ничьих 15, значит, 60 − 36 − 15 = 9.'), { ...of, ...write }),
      fix(W('A jacket costs €80, and the price falls by 1/4. Minka gave the saving as the new price. What is the new price?', 'Jaka maksā 80 €, un cena samazinās par 1/4. Minka atlaidi nosauca par jauno cenu. Kāda ir jaunā cena?', 'Куртка стоит 80 €, и цена снижается на 1/4. Минка назвала скидку новой ценой. Какова новая цена?'),
        '80 ÷ 4 = 20', '60', ['20', '76'], W('20 is the reduction, so the new price is 80 − 20 = 60.', '20 ir atlaide, tātad jaunā cena ir 80 − 20 = 60.', '20 — это скидка, значит, новая цена: 80 − 20 = 60.'), of),
      pick(W('A train covers 3/8 of a 320 km route, then 1/4 of it. How many kilometres remain?', 'Vilciens nobrauc 3/8 no 320 km maršruta, tad vēl 1/4 no tā. Cik kilometru atlicis?', 'Поезд проходит 3/8 маршрута в 320 км, потом ещё 1/4 маршрута. Сколько километров осталось?'), '120', ['200', '80'],
        eq('320 − 120 − 80 = 120'), { ...of, ...write }),
      claim(W('A 200 g bar is 0.35 cocoa butter. Is that 35 g?', '200 g šokolādes tāfelītē 0,35 ir kakao sviests. Vai tie ir 35 g?', 'В плитке массой 200 г какао-масло составляет 0,35. Это 35 г?'), '200 × 35/100 = 35', false,
        W('0.35 means 35 of every 100 g, so a 200 g bar holds 2 × 35 = 70 g.', '0,35 nozīmē 35 g no katriem 100 g, tātad 200 g tāfelītē ir 2 × 35 = 70 g.', '0,35 — это 35 г из каждых 100 г, значит, в 200 г их 2 × 35 = 70 г.'), { ...of, review: 'hard-fractions-explore-8' }),
      pick(W('Anna spends 2/5 of €250 and then 1/3 of the rest. How much is left?', 'Anna iztērē 2/5 no 250 € un pēc tam 1/3 no atlikuma. Cik paliek?', 'Анна тратит 2/5 от 250 €, а потом 1/3 остатка. Сколько остаётся?'), '100', ['50', '150'],
        W('250 − 100 = 150 remain at first, then 150 − 50 = 100.', 'Vispirms paliek 250 − 100 = 150, tad 150 − 50 = 100.', 'Сначала остаётся 250 − 100 = 150, потом 150 − 50 = 100.'), of),
      pick(W('A 480-litre tank is 5/6 full, and 3/8 of that water is used. How much remains?', '480 litru tvertne ir 5/6 pilna, un izlieto 3/8 no šī ūdens. Cik paliek?', 'Бак на 480 литров заполнен на 5/6, расходуют 3/8 этой воды. Сколько остаётся?'), '250', ['150', '400'],
        W('The water is 480 ÷ 6 × 5 = 400 litres. Using 150 leaves 400 − 150 = 250.', 'Ūdens ir 480 ÷ 6 × 5 = 400 litri. Izlietojot 150, paliek 400 − 150 = 250.', 'Воды было 480 ÷ 6 × 5 = 400 литров. После расхода 150 остаётся 400 − 150 = 250.'), { ...of, ...write }),
      pick(W('After Max spends 3/7 of some savings, €36 remain. How large were the savings?', 'Kad Makss iztērē 3/7 ietaupījumu, paliek 36 €. Cik lieli bija ietaupījumi?', 'Когда Макс потратил 3/7 накоплений, осталось 36 €. Какими были накопления?'), '63', ['84', '48'],
        W('4/7 equals €36, so one seventh is 9 and the whole is 7 × 9 = 63.', '4/7 ir 36 €, tātad viena septītdaļa ir 9, bet viss ir 7 × 9 = 63.', '4/7 — это 36 €, значит, одна седьмая равна 9, а всё — 7 × 9 = 63.'), of),
      pick(W('A 120 g pouch of cat food: 3/4 goes at breakfast, 1/6 at lunch. How many grams remain?', 'Kaķu barības paciņā ir 120 g: brokastīs aiziet 3/4, pusdienās 1/6. Cik gramu paliek?', 'В пакетике корма 120 г: на завтрак уходит 3/4, на обед — 1/6. Сколько граммов остаётся?'), '10', ['30', '20'],
        eq('120 − 90 − 20 = 10'), { ...of, respond: 'judge' }),
    ],
  },
  'hard-fractions-explore-10': {
    title: W('Find and fix', 'Atrodi un izlabo', 'Найди и исправь'),
    description: W('Review the whole fraction path and repair common mistakes.',
      'Atkārto visu daļu ceļu un izlabo biežas kļūdas.',
      'Повтори весь путь по дробям и исправь частые ошибки.'),
    hint: W('Name the whole and the operation first. Then use a common denominator, or divide by the denominator and multiply by the numerator.',
      'Vispirms nosauc veselo un darbību. Tad izmanto kopsaucēju vai dali ar saucēju un reizini ar skaitītāju.',
      'Сначала назови целое и действие. Затем найди общий знаменатель либо раздели на знаменатель и умножь на числитель.'),
    steps: '1223333333',
    puzzles: () => [
      fix(W('Minka wrote 2/5 + 1/5 = 3/10. What is the correct sum?', 'Minka uzrakstīja: 2/5 + 1/5 = 3/10. Kāda ir pareizā summa?', 'Минка записала: 2/5 + 1/5 = 3/10. Какая сумма верна?'),
        '2/5 + 1/5 = 3/10', '3/5', ['1/5', '3/25'], eq('2/5 + 1/5 = 3/5'), { ...add, review: 'hard-fractions-explore-4' }),
      simplify('20/28', '5/7', ['4/7', '10/12'], 4, { review: 'hard-fractions-apply' }),
      part(5, 9, 36, ['4', '25'], { review: 'hard-fractions-amounts', q: W('Max has painted 5/9 of 36 fence boards. How many boards is that?', 'Makss nokrāsojis 5/9 no 36 žoga dēļiem. Cik dēļu tas ir?', 'Макс покрасил 5/9 от 36 досок забора. Сколько это досок?') }),
      larger('17/24', '5/8', eq('5/8 = 15/24, 17/24 > 15/24'), { review: 'hard-fractions-explore-3' }),
      fix(W('Minka wrote the mixed number 5 4/9 as 20/9 by mistake. Which improper fraction is correct?', 'Minka jaukto skaitli 5 4/9 kļūdaini pierakstīja kā 20/9. Kura neīstā daļa ir pareiza?', 'Минка по ошибке записала смешанное число 5 4/9 как 20/9. Какая неправильная дробь верна?'),
        '5 4/9 = 20/9', '49/9', ['45/9', '9/9'], eq('5 × 9 + 4 = 49, 5 4/9 = 49/9'), { ...add, review: 'hard-fractions-explore-6' }),
      pick(W("Anna's €40 ticket drops by 3/8, and then a €5 fee is added. What is the new price?", 'Annas biļetes cena 40 € samazinās par 3/8, un tad pieskaita 5 € maksu. Kāda ir jaunā cena?', 'Билет Анны за 40 € дешевеет на 3/8, а потом добавляют сбор 5 €. Какова новая цена?'), '30', ['25', '20'],
        eq('40 − 15 + 5 = 30'), { ...of, review: 'hard-fractions-explore-9' }),
      claim(W('Max adds 18/40 and 11/20. Does he get exactly one whole?', 'Makss saskaita 18/40 un 11/20. Vai sanāk tieši viens vesels?', 'Макс складывает 18/40 и 11/20. Получается ровно одно целое?'), '18/40 + 11/20 = 1', true,
        eq('11/20 = 22/40, 18/40 + 22/40 = 40/40'), { ...unlike, review: 'hard-fractions-explore-5' }),
      pick(W("Max's 36-minute training is 4/9 drills and 1/3 games. How many minutes remain?", 'Maksa 36 minūšu treniņā 4/9 ir vingrinājumi un 1/3 spēles. Cik minūšu atliek?', 'В тренировке Макса 36 минут: 4/9 — упражнения, 1/3 — игры. Сколько минут остаётся?'), '8', ['28', '12'],
        W('Drills take 16 minutes and games 12, so 36 − 16 − 12 = 8.', 'Vingrinājumiem vajag 16 minūtes, spēlēm 12, tātad 36 − 16 − 12 = 8.', 'Упражнения занимают 16 минут, игры — 12, значит, 36 − 16 − 12 = 8.'), of),
      pick(W('Which decimal equals 13/20?', 'Kura decimāldaļa ir vienāda ar 13/20?', 'Какая десятичная дробь равна 13/20?'), '0.65', ['0.13', '1.3'],
        W('Make the bottom number 100: 13/20 = 65/100 = 0.65.', 'Pārveido saucēju par 100: 13/20 = 65/100 = 0,65.', 'Приведи знаменатель к 100: 13/20 = 65/100 = 0,65.'), { ...link, review: 'hard-fractions-explore-8' }),
      sort(W('Sort the fractions into 3/4 or 5/6.', 'Sašķiro daļas: 3/4 vai 5/6.', 'Разложи дроби: 3/4 или 5/6.'), [[3, 4], [5, 6]], [[15, 20], [25, 30], [21, 28], [35, 42]],
        W('15/20 and 21/28 equal 3/4. 25/30 and 35/42 equal 5/6.', '15/20 un 21/28 ir vienādi ar 3/4. 25/30 un 35/42 ir vienādi ar 5/6.', '15/20 и 21/28 равны 3/4. 25/30 и 35/42 равны 5/6.'), { review: 'hard-fractions-apply' }),
    ],
  },
};
