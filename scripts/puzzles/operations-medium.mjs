import { W, mc, bal, fm, path, build, compare, claim, fix, route } from './operations-makers.mjs';

/** Medium operations (8-11): machines, undoing them, the order of the steps, then stories. */
const M = 'medium-operations-';
const ROUTES = `${M}routes`, ORDER = `${M}order`, UNDO = `${M}explore-3`, ROUTE = `${M}explore-4`,
  TIMES = `${M}explore-5`, BRACKETS = `${M}explore-6`, COMPARE = `${M}explore-7`, TARGET = `${M}explore-8`;
const model = { rep: 'model' };
const rule = (a, b) => W(`Which rule turns ${a} into ${b}?`, `Ar kuru likumu no ${a} sanāk ${b}?`, `Какое правило превращает ${a} в ${b}?`);
const rule2 = (a, b) => W(`Which two-step rule turns ${a} into ${b}?`, `Ar kuru divu darbību likumu no ${a} sanāk ${b}?`, `Какое правило из двух действий превращает ${a} в ${b}?`);
const signOne = (a, b) => W(`Pick the sign that turns ${a} into ${b}.`, `Izvēlies zīmi, ar kuru no ${a} sanāk ${b}.`, `Выбери знак, чтобы из ${a} получилось ${b}.`);
const signs2 = (a, b) => W(`Start at ${a}. Pick two signs to reach ${b}.`, `Sāc ar ${a}. Izvēlies divas zīmes, lai iegūtu ${b}.`, `Начни с ${a}. Выбери два знака, чтобы получить ${b}.`);
const signs3 = (a, b) => W(`Start at ${a}. Pick three signs to reach ${b}.`, `Sāc ar ${a}. Izvēlies trīs zīmes, lai iegūtu ${b}.`, `Начни с ${a}. Выбери три знака, чтобы получить ${b}.`);
const between = (list, target) => {
  const head = list.slice(0, -1).join(', '), tail = list.at(-1);
  return W(`Put signs between ${head} and ${tail} to make ${target}.`, `Ievieto zīmes starp ${head} un ${tail}, lai iegūtu ${target}.`, `Поставь знаки между ${head} и ${tail}, чтобы получить ${target}.`);
};
const workOut = e => W(`Work out ${e}.`, `Aprēķini ${e}.`, `Вычисли ${e}.`);
const bigger = W('Two calculations race, and the bigger number wins. Which one wins?', 'Divas izteiksmes sacenšas, un uzvar lielākais skaitlis. Kura uzvar?', 'Два выражения соревнуются, и побеждает большее число. Какое победит?');
const more = W('Which calculation gives more?', 'Kurā aprēķinā sanāk vairāk?', 'Где получается больше?');
const both = W('Work out both. Which calculation is bigger?', 'Aprēķini abas. Kura izteiksme ir lielāka?', 'Вычисли оба. Какое выражение больше?');
const results = (a, x, b, y) => W(`${a} = ${x} and ${b} = ${y}.`, `${a} = ${x} un ${b} = ${y}.`, `${a} = ${x} и ${b} = ${y}.`);
const first = (a, b) => W(`${a}, then ${b}.`, `${a}, tad ${b}.`, `${a}, потом ${b}.`);

const wentIn = (en, lv, ru) => W(`${en} What went in?`, `${lv} Ko ielika?`, `${ru} Что положили внутрь?`);
const added = (n, out) => wentIn(`A machine added ${n} and ${out} came out.`, `Mašīna pieskaitīja ${n}, un iznāca ${out}.`, `Машина прибавила ${n}, и вышло ${out}.`);
const undoAdd = (out, n) => W(`Undo adding ${n} by taking it away. ${out} − ${n} = ${out - n}.`, `Lai atceltu pieskaitīto ${n}, to atņem. ${out} − ${n} = ${out - n}.`, `Чтобы отменить прибавление ${n}, вычти это число. ${out} − ${n} = ${out - n}.`);
const times = (n, out) => wentIn(`A machine multiplied by ${n} and ${out} came out.`, `Mašīna reizināja ar ${n}, un iznāca ${out}.`, `Машина умножила на ${n}, и вышло ${out}.`);
const undoTimes = (out, n) => W(`Undo multiplying by dividing. ${out} ÷ ${n} = ${out / n}.`, `Reizināšanu atceļ ar dalīšanu. ${out} ÷ ${n} = ${out / n}.`, `Умножение отменяют делением. ${out} ÷ ${n} = ${out / n}.`);
const slip = (who, expression) => {
  const [lv, lvD] = { max: ['Makss', 'kļūdījās'], anna: ['Anna', 'kļūdījās'], minka: ['Minka', 'kļūdījās'] }[who];
  const [en, ru, ruD] = { max: ['Max', 'Макс', 'ошибся'], anna: ['Anna', 'Анна', 'ошиблась'], minka: ['Minka', 'Минка', 'ошиблась'] }[who];
  return {
    bracket: W(`${en} worked out the bracket in ${expression} and slipped. Which line is right?`, `${lv} rēķināja iekavas izteiksmē ${expression} un ${lvD}. Kura rinda ir pareiza?`, `${ru} считает скобку в ${expression}, и в ней ошибка. Какая строка верная?`),
    last: W(`${en} worked out ${expression} and slipped on the last line. Which line is right?`, `${lv} rēķināja ${expression} un pēdējā rindā ${lvD}. Kura rinda ir pareiza?`, `${ru} вычисляет ${expression}, и в последней строке ошибка. Какая строка верная?`),
  };
};

export const MEDIUM_OPERATIONS = {
  [ROUTES]: {
    title: W('One-step number machines', 'Vienas darbības skaitļu mašīnas', 'Машины с одним действием'),
    description: W('Put a number into a machine, do its one step and find what comes out.', 'Ieliec skaitli mašīnā, veic tās darbību un atrodi, kas iznāk.', 'Положи число в машину, выполни её действие и узнай, что выйдет.'),
    hint: W('A machine changes the number that goes in. Try the step on that number and check what comes out.', 'Mašīna pārveido skaitli, ko tajā ieliek. Veic darbību ar šo skaitli un pārbaudi, kas iznāk.', 'Машина меняет число, которое в неё кладут. Выполни действие с этим числом и проверь, что выходит.'),
    hints: { operation_path: W('Try one sign and see where it takes you. Compare your answer with the target, then change the sign if you need to.', 'Izmēģini vienu zīmi un paskaties, kur nonāc. Salīdzini rezultātu ar mērķi un, ja vajag, maini zīmi.', 'Попробуй один знак и посмотри, что получится. Сравни результат с целью и, если нужно, поменяй знак.') },
    puzzles: () => [
      mc(1, W("The cat's toy machine adds 2. 3 goes in. What comes out?", 'Kaķa rotaļu mašīna pieskaita 2. Tajā ieliek 3. Kas iznāk?', 'Игрушечная машина кота прибавляет 2. В неё кладут 3. Что выйдет?'), [5, 6, 1],
        W('3 goes in and the machine adds 2. 3 + 2 = 5.', 'Ieliek 3, un mašīna pieskaita 2. 3 + 2 = 5.', 'Кладут 3, и машина прибавляет 2. 3 + 2 = 5.'), { rep: 'model', helpTemplate: 'function_machine' }),
      path(1, 5, [['+', 4]], 9, W('Max has 5 shells and wants 9. Which sign gets Max there?', 'Maksam ir 5 gliemežvāki, bet vajag 9. Ar kuru zīmi tos iegūt?', 'У Макса 5 ракушек, а нужно 9. Какой знак приведёт к цели?'), W('9 is 4 more than 5, so add. 5 + 4 = 9.', '9 ir par 4 vairāk nekā 5, tāpēc jāpieskaita. 5 + 4 = 9.', '9 на 4 больше, чем 5, поэтому прибавляем. 5 + 4 = 9.')),
      fm(1, 6, ['×2', '+2', '×3'], W("The cat's machine turns 6 into 12. Which rule is it using?", 'Kaķa mašīnā ieliek 6 un iznāk 12. Kāds ir tās likums?', 'Машина кота превращает 6 в 12. Какое у неё правило?'), W('Doubling 6 gives 12. 6 × 2 = 12.', 'Divkāršojot 6, sanāk 12. 6 × 2 = 12.', 'Если удвоить 6, получится 12. 6 × 2 = 12.')),
      mc(1, W("The cat's new machine doubles every number. 8 goes in. What comes out?", 'Kaķa jaunā mašīna divkāršo katru skaitli. Tajā ieliek 8. Kas iznāk?', 'Новая машина кота удваивает любое число. В неё кладут 8. Что выйдет?'), [16, 10, 6],
        W('Doubling means taking the number two times. 8 × 2 = 16.', 'Divkāršot nozīmē ņemt skaitli divas reizes. 8 × 2 = 16.', 'Удвоить — значит, взять число два раза. 8 × 2 = 16.'), { rep: 'model', helpTemplate: 'function_machine' }),
      fm(1, 12, ['−5', '+5', '÷2'], rule(12, 7), W('7 is 5 less than 12. 12 − 5 = 7.', '7 ir par 5 mazāk nekā 12. 12 − 5 = 7.', '7 на 5 меньше, чем 12. 12 − 5 = 7.')),
      mc(1, W("Anna's sharing machine divides every number by 3. 15 goes in. What comes out?", 'Annas dalīšanas mašīna katru skaitli dala ar 3. Tajā ieliek 15. Kas iznāk?', 'Машина деления Анны делит любое число на 3. В неё кладут 15. Что выйдет?'), [5, 12, 18],
        W('15 split into 3 equal parts gives 5. 15 ÷ 3 = 5.', 'Sadalot 15 uz 3 vienādām daļām, katrā ir 5. 15 ÷ 3 = 5.', 'Если разделить 15 на 3 равные части, в каждой будет 5. 15 ÷ 3 = 5.'), { rep: 'model', helpTemplate: 'function_machine' }),
      path(1, 18, [['-', 9]], 9, signOne(18, 9), W('9 is 9 less than 18, so take away. 18 − 9 = 9.', '9 ir par 9 mazāk nekā 18, tāpēc jāatņem. 18 − 9 = 9.', '9 на 9 меньше, чем 18, поэтому вычитаем. 18 − 9 = 9.')),
      fm(1, 24, ['÷4', '−4', '÷3'], W("Minka's machine took in 24 and gave out 6. Which rule fits?", 'Minkas mašīnā ielika 24, un iznāca 6. Kāds likums der?', 'В машину Минки положили 24, а вышло 6. Какое правило подходит?'), W('24 shared into 4 equal parts gives 6. 24 ÷ 4 = 6.', 'Sadalot 24 uz 4 vienādām daļām, katrā ir 6. 24 ÷ 4 = 6.', 'Если разделить 24 на 4 равные части, в каждой будет 6. 24 ÷ 4 = 6.')),
      claim(1, '7 + 8 = 15', true, W("Max's machine adds 8. 7 goes in and 15 comes out. Is that right?", 'Maksa mašīna pieskaita 8. Ielika 7, un iznāca 15. Vai tas ir pareizi?', 'Машина Макса прибавляет 8. Положили 7, а вышло 15. Это верно?'),
        W('7 and 8 more make 15. 7 + 8 = 15.', '7 un vēl 8 ir 15. 7 + 8 = 15.', '7 и ещё 8 дают 15. 7 + 8 = 15.'), model),
      mc(1, W("The cat's machine takes away 6. 20 goes in. What comes out?", 'Kaķa mašīna atņem 6. Tajā ieliek 20. Kas iznāk?', 'Машина кота отнимает 6. В неё кладут 20. Что выйдет?'), [14, 26, 16],
        W('The machine takes 6 from 20. 20 − 6 = 14.', 'Mašīna no 20 atņem 6. 20 − 6 = 14.', 'Машина отнимает от 20 число 6. 20 − 6 = 14.'), { rep: 'model', helpTemplate: 'function_machine' }),
    ],
  },
  [ORDER]: {
    title: W('Two-step machines', 'Divu darbību mašīnas', 'Машины с двумя действиями'),
    description: W('Run a number through a machine that does two steps, one after the other.', 'Izved skaitli caur mašīnu, kas veic divas darbības vienu pēc otras.', 'Проведи число через машину, которая выполняет два действия по очереди.'),
    hint: W('Do the first step and say the new number. Then do the second step on that new number.', 'Veic pirmo darbību un nosauc jauno skaitli. Tad veic ar to otro darbību.', 'Выполни первое действие и назови новое число. Потом выполни с ним второе действие.'),
    puzzles: () => [
      mc(1, W("Anna's machine adds 4. 5 goes in. What comes out?", 'Annas mašīna pieskaita 4. Tajā ieliek 5. Kas iznāk?', 'Машина Анны прибавляет 4. В неё кладут 5. Что выйдет?'), [9, 1, 20],
        W('5 goes in and the machine adds 4. 5 + 4 = 9.', 'Ieliek 5, un mašīna pieskaita 4. 5 + 4 = 9.', 'Кладут 5, и машина прибавляет 4. 5 + 4 = 9.'), { rep: 'model', review: ROUTES, helpTemplate: 'function_machine' }),
      mc(2, W("Max's machine adds 3, then adds 2. 4 goes in. What comes out?", 'Maksa mašīna pieskaita 3 un pēc tam 2. Tajā ieliek 4. Kas iznāk?', 'Машина Макса прибавляет 3, а потом 2. В неё кладут 4. Что выйдет?'), [9, 7, 6],
        first('4 + 3 = 7', '7 + 2 = 9'), { rep: 'model', helpTemplate: 'function_machine' }),
      fm(2, 6, ['+5−2', '+2−5', '+5+2'], rule2(6, 9), first('6 + 5 = 11', '11 − 2 = 9')),
      path(2, 8, [['+', 5], ['-', 4]], 9, W("Anna's game score is 8. Pick two signs to reach 9.", 'Annas rezultāts spēlē ir 8. Izvēlies divas zīmes, lai iegūtu 9.', 'Счёт Анны в игре — 8. Выбери два знака, чтобы получить 9.'), first('8 + 5 = 13', '13 − 4 = 9')),
      mc(2, W("The cat's machine doubles a number, then adds 1. 9 goes in. What comes out?", 'Kaķa mašīna divkāršo skaitli un pēc tam pieskaita 1. Tajā ieliek 9. Kas iznāk?', 'Машина кота удваивает число, а потом прибавляет 1. В неё кладут 9. Что выйдет?'), [19, 20, 12],
        first('9 × 2 = 18', '18 + 1 = 19'), { rep: 'model', helpTemplate: 'function_machine' }),
      path(2, 12, [['+', 6], ['-', 5]], 13, W('Max starts the game at 12. Pick two signs to reach 13.', 'Makss sāk spēli ar 12. Izvēlies divas zīmes, lai iegūtu 13.', 'Макс начинает игру с 12. Выбери два знака, чтобы получить 13.'), first('12 + 6 = 18', '18 − 5 = 13')),
      mc(2, W("Minka's machine triples a number, then takes away 5. 12 goes in. What comes out?", 'Minkas mašīna trīskāršo skaitli un pēc tam atņem 5. Tajā ieliek 12. Kas iznāk?', 'Машина Минки утраивает число, а потом отнимает 5. В неё кладут 12. Что выйдет?'), [31, 21, 41],
        first('12 × 3 = 36', '36 − 5 = 31'), { rep: 'model', helpTemplate: 'function_machine' }),
      fm(2, 7, ['×2+3', '×2−3', '×3−3'], W('The cat fed 7 into a machine and got 17. Which two-step rule is it?', 'Kaķis ielika mašīnā 7 un dabūja 17. Kurš divu darbību likums tas ir?', 'Кот положил в машину 7 и получил 17. Какое здесь правило из двух действий?'), first('7 × 2 = 14', '14 + 3 = 17')),
      fm(1, 8, ['×4', '+4', '×3'], W('Max wants a machine to turn 8 into 32. Which rule does that?', 'Maksam vajag, lai mašīna no 8 izveido 32. Kāds likums to dara?', 'Максу нужно, чтобы машина превратила 8 в 32. Какое правило это сделает?'), W('Four lots of 8 make 32. 8 × 4 = 32.', 'Četras reizes pa 8 ir 32. 8 × 4 = 32.', 'Четыре раза по 8 будет 32. 8 × 4 = 32.'), { review: ROUTES }),
      claim(1, '9 × 3 = 24', false, W("Anna's machine multiplies by 3. 9 goes in and 24 comes out. Is that right?", 'Annas mašīna reizina ar 3. Ielika 9, un iznāca 24. Vai tas ir pareizi?', 'Машина Анны умножает на 3. Положили 9, а вышло 24. Это верно?'),
        W('Three lots of 9 make 27. 9 × 3 = 27.', 'Trīs reizes pa 9 ir 27. 9 × 3 = 27.', 'Три раза по 9 будет 27. 9 × 3 = 27.'), { rep: 'model', review: ROUTES }),
    ],
  },
  [UNDO]: {
    title: W('Undo a machine', 'Atcel mašīnas darbību', 'Машина наоборот'),
    description: W('Find the number that went in by doing the opposite steps.', 'Atrodi ielikto skaitli, veicot pretējās darbības.', 'Узнай, какое число положили, выполняя обратные действия.'),
    hint: W('Start from what came out and undo the steps, last step first. Subtraction undoes addition and division undoes multiplication.', 'Sāc ar to, kas iznāca, un atcel darbības, pēdējo vispirms. Atņemšana atceļ saskaitīšanu, un dalīšana atceļ reizināšanu.', 'Начни с того, что вышло, и отменяй действия, начиная с последнего. Вычитание отменяет сложение, а деление отменяет умножение.'),
    puzzles: () => [
      fm(1, 4, ['+6', '×2', '+4'], rule(4, 10), W('10 is 6 more than 4. 4 + 6 = 10.', '10 ir par 6 vairāk nekā 4. 4 + 6 = 10.', '10 на 6 больше, чем 4. 4 + 6 = 10.'), { review: ORDER }),
      bal(1, '? + 3', 10, [7, 13, 6], W("The cat's machine added 3 and 10 came out. What went in?", 'Kaķa mašīna pieskaitīja 3, un iznāca 10. Ko ielika?', 'Машина кота прибавила 3, и вышло 10. Что положили внутрь?'), undoAdd(10, 3)),
      fm(1, 12, ['−5', '+5', '×5'], W('Max added 5 and got 12. Which rule takes 12 back to the start?', 'Makss pieskaitīja 5, un sanāca 12. Ar kuru likumu no 12 atgriezties sākumā?', 'Макс прибавил 5 и получил 12. Какое правило приведёт от 12 обратно к началу?'),
        W('Taking 5 away undoes adding 5. 12 − 5 = 7.', 'Atņemot 5, atceļ pieskaitīto 5. 12 − 5 = 7.', 'Вычитание 5 отменяет прибавление 5. 12 − 5 = 7.')),
      mc(1, wentIn("Anna's machine doubled a number and 14 came out.", 'Annas mašīna divkāršoja skaitli, un iznāca 14.', 'Машина Анны удвоила число, и вышло 14.'), [7, 28, 12],
        W('Halving undoes doubling. 14 ÷ 2 = 7.', 'Divkāršošanu atceļ dalīšana uz pusēm. 14 ÷ 2 = 7.', 'Деление пополам отменяет удвоение. 14 ÷ 2 = 7.'), { rep: 'model', helpTemplate: 'function_machine' }),
      mc(2, wentIn("Max's machine added 4, then doubled. 18 came out.", 'Maksa mašīna pieskaitīja 4 un tad divkāršoja. Iznāca 18.', 'Машина Макса прибавила 4, потом удвоила. Вышло 18.'), [5, 11, 7],
        W('Undo the doubling first: 18 ÷ 2 = 9. Then undo adding 4: 9 − 4 = 5.', 'Vispirms atcel divkāršošanu: 18 ÷ 2 = 9. Tad atcel pieskaitīto 4: 9 − 4 = 5.', 'Сначала отмени удвоение: 18 ÷ 2 = 9. Потом отмени прибавление 4: 9 − 4 = 5.'), { rep: 'model', helpTemplate: 'function_machine' }),
      path(2, 13, [['+', 2], ['-', 6]], 9, W("Minka's machine added 6, then took away 2, and 13 came out. Pick the signs that undo it.", 'Minkas mašīna pieskaitīja 6, atņēma 2, un iznāca 13. Izvēlies zīmes, kas to atceļ.', 'Машина Минки прибавила 6, отняла 2, и вышло 13. Выбери знаки, которые это отменяют.'),
        W('Add the 2 back, then take the 6 away. 13 + 2 = 15, then 15 − 6 = 9.', 'Pieskaiti atpakaļ 2 un tad atņem 6. 13 + 2 = 15, tad 15 − 6 = 9.', 'Верни 2, а потом убери 6. 13 + 2 = 15, потом 15 − 6 = 9.')),
      mc(2, W('The cat tripled a number, then took away 5, and ended at 22. What was the number?', 'Kaķis skaitli trīskāršoja, tad atņēma 5, un sanāca 22. Kāds bija skaitlis?', 'Кот утроил число, потом отнял 5, и получилось 22. Какое это было число?'), [9, 27, 17],
        first('22 + 5 = 27', '27 ÷ 3 = 9'), { rep: 'model', helpTemplate: 'function_machine' }),
      mc(2, wentIn('A machine doubled a number, then added 3. 19 came out.', 'Mašīna divkāršoja skaitli un tad pieskaitīja 3. Iznāca 19.', 'Машина удвоила число, потом прибавила 3. Вышло 19.'), [8, 11, 16],
        first('19 − 3 = 16', '16 ÷ 2 = 8'), { rep: 'model', helpTemplate: 'function_machine' }),
      fm(2, 6, ['×2+4', '×2−4', '+4+2'], W("Anna's mystery machine turned 6 into 16. Which two-step rule fits?", 'Annas noslēpumainā mašīna 6 pārvērta par 16. Kurš divu darbību likums der?', 'Загадочная машина Анны превратила 6 в 16. Какое правило из двух действий подходит?'), first('6 × 2 = 12', '12 + 4 = 16'), { review: ORDER }),
      bal(1, '? − 7', 15, [22, 8, 23], W('Max gave away 7 cards and has 15 left. How many were there at the start?', 'Makss atdeva 7 kartītes, un viņam palika 15. Cik kartīšu bija sākumā?', 'Макс отдал 7 карточек, и осталось 15. Сколько карточек было сначала?'),
        W('Add the 7 back. 15 + 7 = 22.', 'Pieskaiti atpakaļ 7. 15 + 7 = 22.', 'Верни 7 обратно. 15 + 7 = 22.'), { respond: 'write' }),
    ],
  },
  [ROUTE]: {
    title: W('Follow a number route', 'Skaitļu ceļš', 'Числовой маршрут'),
    description: W('Follow two or three steps in order, from the start number to the end.', 'Izpildi divus vai trīs soļus pēc kārtas no sākuma skaitļa līdz beigām.', 'Выполни два или три шага по порядку от начального числа до конца.'),
    hint: W('Do one step at a time, in the order you meet them. Say the new number before you take the next step.', 'Veic pa vienam solim tādā secībā, kādā tie nāk. Pirms nākamā soļa nosauc jauno skaitli.', 'Делай по одному шагу в том порядке, в котором они идут. Перед следующим шагом назови новое число.'),
    puzzles: () => [
      bal(1, '? + 5', 11, [6, 16, 5], W('Anna found 5 more stickers and now has 11. How many were there before?', 'Anna atrada vēl 5 uzlīmes, un tagad viņai ir 11. Cik bija iepriekš?', 'Анна нашла ещё 5 наклеек, и теперь их 11. Сколько было раньше?'), undoAdd(11, 5), { review: UNDO }),
      mc(2, W("Max's counter starts at 6. Add 4, then double. Where does it finish?", 'Maksa kauliņš stāv uz 6. Pieskaiti 4 un tad divkāršo. Kur tas nonāk?', 'Фишка Макса стоит на 6. Прибавь 4, потом удвой. Где она окажется?'), [20, 14, 16],
        first('6 + 4 = 10', '10 × 2 = 20'), model),
      path(2, 5, [['×', 2], ['-', 4]], 6, W('The cat starts on step 5. Pick two signs to land on step 6.', 'Kaķis stāv uz 5. pakāpiena. Izvēlies divas zīmes, lai nonāktu uz 6. pakāpiena.', 'Кот стоит на ступеньке 5. Выбери два знака, чтобы попасть на ступеньку 6.'), first('5 × 2 = 10', '10 − 4 = 6')),
      mc(2, W('Start at 18. Take away 6, then divide by 3. Where do you finish?', 'Sāc ar 18. Atņem 6 un tad dali ar 3. Kāds skaitlis sanāk beigās?', 'Начни с 18. Отними 6, потом раздели на 3. Что получится в конце?'), [4, 16, 2],
        first('18 − 6 = 12', '12 ÷ 3 = 4'), model),
      path(3, 8, [['×', 4], ['-', 7], ['+', 5]], 30, W("Anna's lock shows 8. Pick three signs to turn it to 30.", 'Annas slēdzene rāda 8. Izvēlies trīs zīmes, lai tā rādītu 30.', 'На замке Анны число 8. Выбери три знака, чтобы получить 30.'), W('8 × 4 = 32, then 32 − 7 = 25 and 25 + 5 = 30.', '8 × 4 = 32, tad 32 − 7 = 25 un 25 + 5 = 30.', '8 × 4 = 32, потом 32 − 7 = 25 и 25 + 5 = 30.')),
      mc(3, W('Minka starts at 20, adds 7, divides by 3, then multiplies by 4. Where is the finish?', 'Minka sāk ar 20, pieskaita 7, dala ar 3 un reizina ar 4. Kas sanāk beigās?', 'Минка начинает с 20, прибавляет 7, делит на 3 и умножает на 4. Что получится?'), [36, 13, 108],
        W('20 + 7 = 27, then 27 ÷ 3 = 9 and 9 × 4 = 36.', '20 + 7 = 27, tad 27 ÷ 3 = 9 un 9 × 4 = 36.', '20 + 7 = 27, потом 27 ÷ 3 = 9 и 9 × 4 = 36.'), model),
      path(3, 30, [['÷', 5], ['×', 4], ['-', 9]], 15, W('The cat starts at 30 and wants to reach 15. Pick three signs.', 'Kaķis sāk ar 30 un grib nonākt līdz 15. Izvēlies trīs zīmes.', 'Кот начинает с 30 и хочет прийти к 15. Выбери три знака.'), W('30 ÷ 5 = 6, then 6 × 4 = 24 and 24 − 9 = 15.', '30 ÷ 5 = 6, tad 6 × 4 = 24 un 24 − 9 = 15.', '30 ÷ 5 = 6, потом 6 × 4 = 24 и 24 − 9 = 15.')),
      route(3, 4, [['+', 6], ['×', 2], ['×', 3], ['-', 4], ['+', 5]], 25, W('Max starts at 4. Take 3 moves to the bottom-right square and finish with 25.', 'Makss sāk ar 4. Ar 3 gājieniem aizved viņu uz apakšējo labo lauciņu ar 25.', 'Макс начинает с 4. За 3 хода дойди до правой нижней клетки и получи 25.'),
        W('Go right, right, then down. 4 + 6 = 10, then 10 × 2 = 20 and 20 + 5 = 25.', 'Ej pa labi, vēlreiz pa labi un tad uz leju. 4 + 6 = 10, tad 10 × 2 = 20 un 20 + 5 = 25.', 'Иди вправо, ещё раз вправо, потом вниз. 4 + 6 = 10, потом 10 × 2 = 20 и 20 + 5 = 25.')),
      fm(2, 9, ['×3−6', '×2+4', '+9+4'], rule2(9, 21), first('9 × 3 = 27', '27 − 6 = 21'), { review: ORDER }),
      claim(1, '24 ÷ 4 = 8', false, W('Minka says 24 ÷ 4 = 8. Is Minka right?', 'Minka saka, ka 24 ÷ 4 = 8. Vai Minkai ir taisnība?', 'Минка говорит, что 24 ÷ 4 = 8. Минка права?'),
        W('Count in fours up to 24. 4 × 6 = 24, so 24 ÷ 4 = 6.', 'Skaiti pa četri līdz 24. 4 × 6 = 24, tātad 24 ÷ 4 = 6.', 'Посчитай четвёрками до 24. 4 × 6 = 24, значит, 24 ÷ 4 = 6.'), { review: ROUTES }),
    ],
  },
  [TIMES]: {
    title: W('Multiply before you add', 'Reizināšana pirms saskaitīšanas', 'Сначала умножаем, потом складываем'),
    description: W('Work out calculations where multiplying and dividing come before adding and subtracting.', 'Aprēķini izteiksmes, kurās reizina un dala pirms saskaitīšanas un atņemšanas.', 'Вычисляй выражения, где умножение и деление идут раньше сложения и вычитания.'),
    hint: W('Multiply and divide first, working from left to right. Then add and subtract.', 'Vispirms reizini un dali, no kreisās puses uz labo. Tikai pēc tam saskaiti un atņem.', 'Сначала умножай и дели, слева направо. Потом складывай и вычитай.'),
    puzzles: () => [
      mc(1, W('Anna starts at 3, adds 2, then multiplies by 4. Where is the finish?', 'Anna sāk ar 3, pieskaita 2 un tad reizina ar 4. Kāds skaitlis viņai sanāk beigās?', 'Анна начинает с 3, прибавляет 2, потом умножает на 4. Что получится в конце?'), [20, 11, 14],
        first('3 + 2 = 5', '5 × 4 = 20'), { review: ROUTE }),
      mc(2, W("Max's quiz asks for 3 + 4 × 5. What is the answer?", 'Maksa viktorīnā jāaprēķina 3 + 4 × 5. Cik sanāk?', 'В викторине Макса нужно вычислить 3 + 4 × 5. Сколько получится?'), [23, 35, 17], W('Multiply first: 4 × 5 = 20, then 3 + 20 = 23.', 'Vispirms reizini: 4 × 5 = 20, tad 3 + 20 = 23.', 'Сначала умножь: 4 × 5 = 20, потом 3 + 20 = 23.')),
      build(2, [6, 3, 2], ['+', '×'], 12, W('Put signs between 6, 3 and 2 so Anna gets 12.', 'Ievieto zīmes starp 6, 3 un 2, lai Annai sanāktu 12.', 'Поставь знаки между 6, 3 и 2, чтобы у Анны получилось 12.'), W('The multiplication goes first: 3 × 2 = 6, then 6 + 6 = 12.', 'Vispirms reizināšana: 3 × 2 = 6, tad 6 + 6 = 12.', 'Сначала умножение: 3 × 2 = 6, потом 6 + 6 = 12.')),
      compare(2, '5 + 2 × 6', '7 × 2', W('Anna and Max each have a calculation. Which one gives the bigger number?', 'Annai un Maksam katram ir izteiksme. Kurā sanāk lielāks skaitlis?', 'У Анны и Макса по выражению. В каком получается большее число?'), W('2 × 6 = 12 and 5 + 12 = 17. The other side is 7 × 2 = 14.', '2 × 6 = 12 un 5 + 12 = 17. Otrā pusē 7 × 2 = 14.', '2 × 6 = 12 и 5 + 12 = 17. В другой части 7 × 2 = 14.')),
      build(3, [20, 12, 4], ['-', '÷'], 17, between([20, 12, 4], 17), W('Divide first: 12 ÷ 4 = 3, then 20 − 3 = 17.', 'Vispirms dali: 12 ÷ 4 = 3, tad 20 − 3 = 17.', 'Сначала раздели: 12 ÷ 4 = 3, потом 20 − 3 = 17.')),
      mc(3, workOut('30 − 12 ÷ 3'), [26, 6, 18], W('Divide first: 12 ÷ 3 = 4, then 30 − 4 = 26.', 'Vispirms dali: 12 ÷ 3 = 4, tad 30 − 4 = 26.', 'Сначала раздели: 12 ÷ 3 = 4, потом 30 − 4 = 26.')),
      build(3, [5, 4, 6, 6], ['+', '×', '-'], 23, W('Put signs between 5, 4, 6 and 6 so Max scores 23.', 'Ievieto zīmes starp 5, 4, 6 un 6, lai Makss iegūtu 23 punktus.', 'Поставь знаки между 5, 4, 6 и 6, чтобы Макс набрал 23 очка.'), W('Multiply first: 4 × 6 = 24, then 5 + 24 = 29 and 29 − 6 = 23.', 'Vispirms reizini: 4 × 6 = 24, tad 5 + 24 = 29 un 29 − 6 = 23.', 'Сначала умножь: 4 × 6 = 24, потом 5 + 24 = 29 и 29 − 6 = 23.')),
      mc(3, W('Anna writes 4 + 6 × 3 − 5 on the board. What does it equal?', 'Anna uz tāfeles uzraksta 4 + 6 × 3 − 5. Cik tas ir?', 'Анна пишет на доске 4 + 6 × 3 − 5. Чему это равно?'), [17, 25, 13], W('Multiply first: 6 × 3 = 18, then 4 + 18 = 22 and 22 − 5 = 17.', 'Vispirms reizini: 6 × 3 = 18, tad 4 + 18 = 22 un 22 − 5 = 17.', 'Сначала умножь: 6 × 3 = 18, потом 4 + 18 = 22 и 22 − 5 = 17.')),
      path(2, 7, [['×', 3], ['-', 5]], 16, W('The cat has 7 toys. Pick two signs to turn that into 16.', 'Kaķim ir 7 rotaļlietas. Izvēlies divas zīmes, lai no tām sanāktu 16.', 'У кота 7 игрушек. Выбери два знака, чтобы из них стало 16.'), first('7 × 3 = 21', '21 − 5 = 16'), { review: ROUTE }),
      bal(1, '? × 3', 24, [8, 21, 27], W("The cat's machine multiplied by 3 and 24 came out. What went in?", 'Kaķa mašīna reizināja ar 3, un iznāca 24. Ko ielika?', 'Машина кота умножила на 3, и вышло 24. Что положили внутрь?'), undoTimes(24, 3), { review: UNDO, respond: 'write' }),
    ],
  },
  [BRACKETS]: {
    title: W('Brackets come first', 'Vispirms iekavas', 'Сначала скобки'),
    description: W('See how brackets change the order of the steps in a calculation.', 'Uzzini, kā iekavas maina darbību secību aprēķinā.', 'Посмотри, как скобки меняют порядок действий в выражении.'),
    hint: W('Work out the part inside the brackets first. Then use that answer in the rest of the calculation.', 'Vispirms aprēķini to, kas ir iekavās. Tad izmanto šo rezultātu pārējā aprēķinā.', 'Сначала вычисли то, что стоит в скобках. Потом используй этот результат в остальном выражении.'),
    puzzles: () => [
      mc(1, workOut('6 + 4 × 2'), [14, 20, 12], W('Multiply first: 4 × 2 = 8, then 6 + 8 = 14.', 'Vispirms reizini: 4 × 2 = 8, tad 6 + 8 = 14.', 'Сначала умножь: 4 × 2 = 8, потом 6 + 8 = 14.'), { review: TIMES }),
      mc(2, W('Max’s quiz now has brackets: (5 + 2) × 3. What is the answer?', 'Maksa viktorīnā tagad ir iekavas: (5 + 2) × 3. Kāda ir atbilde?', 'В викторине Макса теперь есть скобки: (5 + 2) × 3. Какой ответ?'), [21, 11, 10], W('The brackets come first: 5 + 2 = 7, then 7 × 3 = 21.', 'Vispirms iekavas: 5 + 2 = 7, tad 7 × 3 = 21.', 'Сначала скобки: 5 + 2 = 7, потом 7 × 3 = 21.')),
      fix(2, '9 − 4 = 13', ['9 − 4 = 5', '9 − 4 = 4', '9 − 4 = 6'], slip('minka', '(9 − 4) × 3').bracket,
        W('Inside the brackets, 4 is taken from 9. 9 − 4 = 5.', 'Iekavās no 9 atņem 4. 9 − 4 = 5.', 'В скобках из 9 вычитают 4. 9 − 4 = 5.')),
      bal(2, '? × 2', 14, [7, 12, 16], W('Minka multiplies a number by 2 and gets 14. Which number did she start with?', 'Minka kādu skaitli reizina ar 2 un iegūst 14. No kura skaitļa viņa sāka?', 'Минка умножает число на 2 и получает 14. С какого числа она начала?'),
        W('Dividing undoes multiplying, so work back from 14. 14 ÷ 2 = 7.', 'Dalīšana atceļ reizināšanu, tāpēc rēķini atpakaļ no 14. 14 ÷ 2 = 7.', 'Деление отменяет умножение, поэтому считай назад от 14. 14 ÷ 2 = 7.')),
      mc(3, workOut('50 − (6 + 3) × 4'), [14, 164, 56], W('Brackets first: 6 + 3 = 9, then 9 × 4 = 36 and 50 − 36 = 14.', 'Vispirms iekavas: 6 + 3 = 9, tad 9 × 4 = 36 un 50 − 36 = 14.', 'Сначала скобки: 6 + 3 = 9, потом 9 × 4 = 36 и 50 − 36 = 14.')),
      mc(3, W("The cat's score is 30. Which calculation gives it?", 'Kaķa rezultāts ir 30. Kurā aprēķinā tas sanāk?', 'Счёт кота — 30. В каком выражении он получается?'), ['(4 + 2) × 5', '4 + 2 × 5', '4 × 2 + 5'],
        W('The brackets make the addition happen first. 4 + 2 = 6, then 6 × 5 = 30.', 'Iekavas liek vispirms saskaitīt. 4 + 2 = 6, tad 6 × 5 = 30.', 'Из-за скобок сначала идёт сложение. 4 + 2 = 6, потом 6 × 5 = 30.')),
      fix(3, '12 × 3 = 35', ['12 × 3 = 36', '12 × 3 = 32', '12 × 3 = 15'], slip('minka', '(20 − 8) × 3').last,
        W('The bracket gives 12, and three lots of 12 make 36. 12 × 3 = 36.', 'Iekavās ir 12, un trīs reizes pa 12 ir 36. 12 × 3 = 36.', 'В скобках получается 12, а три раза по 12 будет 36. 12 × 3 = 36.')),
      mc(3, W('The cat’s quiz asks for (8 + 4) ÷ 3 + 6. What is the answer?', 'Kaķa viktorīnā jāatrod (8 + 4) ÷ 3 + 6. Kāda ir atbilde?', 'В викторине кота нужно найти (8 + 4) ÷ 3 + 6. Какой ответ?'), [10, 12, 18], W('Brackets first: 8 + 4 = 12, then 12 ÷ 3 = 4 and 4 + 6 = 10.', 'Vispirms iekavas: 8 + 4 = 12, tad 12 ÷ 3 = 4 un 4 + 6 = 10.', 'Сначала скобки: 8 + 4 = 12, потом 12 ÷ 3 = 4 и 4 + 6 = 10.')),
      build(2, [6, 4, 3], ['+', '×'], 18, between([6, 4, 3], 18), W('Multiply first: 4 × 3 = 12, then 6 + 12 = 18.', 'Vispirms reizini: 4 × 3 = 12, tad 6 + 12 = 18.', 'Сначала умножь: 4 × 3 = 12, потом 6 + 12 = 18.'), { review: TIMES }),
      bal(1, '? + 9', 23, [14, 32, 13], W('Max earns 9 more coins and now has 23. How many were there before?', 'Makss nopelna vēl 9 monētas, un viņam ir 23. Cik monētu bija iepriekš?', 'Макс заработал ещё 9 монет, и теперь их 23. Сколько монет было раньше?'), undoAdd(23, 9), { review: UNDO, respond: 'write' }),
    ],
  },
  [COMPARE]: {
    title: W('Compare two calculations', 'Salīdzini divas izteiksmes', 'Сравни два выражения'),
    description: W('Work out two calculations and decide which one gives more.', 'Aprēķini divas izteiksmes un izlem, kurā sanāk vairāk.', 'Вычисли два выражения и реши, где получается больше.'),
    hint: W('Work out each calculation on its own. Then compare the two answers.', 'Aprēķini katru izteiksmi atsevišķi. Tad salīdzini abus rezultātus.', 'Вычисли каждое выражение отдельно. Потом сравни два результата.'),
    hints: { true_false: W('Work out both sides of the claim on their own. Then check whether the two answers match.', 'Aprēķini abas apgalvojuma puses atsevišķi. Tad pārbaudi, vai abi rezultāti sakrīt.', 'Вычисли обе части утверждения отдельно. Потом проверь, совпадают ли два результата.'), multiple_choice: W('Work out every calculation on its own. Then look for the one whose answer fits the question.', 'Aprēķini katru izteiksmi atsevišķi. Tad atrodi to, kuras rezultāts atbilst jautājumam.', 'Вычисли каждое выражение отдельно. Потом найди то, у которого ответ подходит к вопросу.') },
    puzzles: () => [
      mc(1, workOut('(4 + 1) × 3'), [15, 7, 8], W('Brackets first: 4 + 1 = 5, then 5 × 3 = 15.', 'Vispirms iekavas: 4 + 1 = 5, tad 5 × 3 = 15.', 'Сначала скобки: 4 + 1 = 5, потом 5 × 3 = 15.'), { review: BRACKETS }),
      compare(1, '13 − 1', '6 + 5', W('Max and Minka hold one calculation each. Which one is worth more?', 'Maksam un Minkai katram ir viena izteiksme. Kuras vērtība ir lielāka?', 'У Макса и Минки по выражению. Какое из них больше?'), results('13 − 1', 12, '6 + 5', 11)),
      claim(2, '4 × 6 > 5 × 5', false, W('Anna says 4 × 6 is bigger than 5 × 5. Is Anna right?', 'Anna saka, ka 4 × 6 ir vairāk nekā 5 × 5. Vai Annai ir taisnība?', 'Анна говорит, что 4 × 6 больше, чем 5 × 5. Анна права?'),
        W('4 × 6 = 24 and 5 × 5 = 25, so 5 × 5 is bigger.', '4 × 6 = 24 un 5 × 5 = 25, tātad 5 × 5 ir vairāk.', '4 × 6 = 24 и 5 × 5 = 25, значит, 5 × 5 больше.')),
      compare(2, '30 − 8', '7 × 3', bigger, results('30 − 8', 22, '7 × 3', 21)),
      mc(3, W('The cat wants the smallest number. Which calculation gives it?', 'Kaķis grib vismazāko skaitli. Kurā aprēķinā tas sanāk?', 'Коту нужно самое маленькое число. В каком выражении оно получается?'), ['20 − 3 × 4', '2 × 5 + 1', '18 ÷ 2'],
        W('20 − 3 × 4 = 8, while the other two give 11 and 9.', '20 − 3 × 4 = 8, bet pārējās divas dod 11 un 9.', '20 − 3 × 4 = 8, а в двух других получается 11 и 9.')),
      claim(3, '48 ÷ 6 = 2 + 6', true, W('Max says 48 ÷ 6 equals 2 + 6. Is Max right?', 'Makss saka, ka 48 ÷ 6 ir tikpat, cik 2 + 6. Vai Maksam ir taisnība?', 'Макс говорит, что 48 ÷ 6 равно 2 + 6. Макс прав?'),
        W('48 ÷ 6 = 8 and 2 + 6 = 8, so both sides match.', '48 ÷ 6 = 8 un 2 + 6 = 8, tātad abas puses sakrīt.', '48 ÷ 6 = 8 и 2 + 6 = 8, значит, обе части равны.')),
      compare(3, '40 − 6 × 2', '8 × 4 − 5', more, results('40 − 6 × 2', 28, '8 × 4 − 5', 27)),
      compare(3, '9 × 3', '6 + 4 × 5', both, W('9 × 3 = 27. In 6 + 4 × 5, multiply first and get 6 + 20 = 26.', '9 × 3 = 27. Izteiksmē 6 + 4 × 5 vispirms reizini un iegūsti 6 + 20 = 26.', '9 × 3 = 27. В 6 + 4 × 5 сначала умножь и получи 6 + 20 = 26.')),
      fix(2, '7 + 8 = 14', ['7 + 8 = 15', '7 + 8 = 16', '7 + 8 = 13'], slip('minka', '(7 + 8) × 2').bracket,
        W('Inside the brackets, 7 and 8 make 15. 7 + 8 = 15.', 'Iekavās 7 un 8 kopā ir 15. 7 + 8 = 15.', 'В скобках 7 и 8 дают 15. 7 + 8 = 15.'), { review: BRACKETS }),
      build(2, [2, 6, 5], ['+', '×'], 32, between([2, 6, 5], 32), W('Multiply first: 6 × 5 = 30, then 2 + 30 = 32.', 'Vispirms reizini: 6 × 5 = 30, tad 2 + 30 = 32.', 'Сначала умножь: 6 × 5 = 30, потом 2 + 30 = 32.'), { review: TIMES }),
    ],
  },
  [TARGET]: {
    title: W('Reach the target', 'Sasniedz mērķi', 'Дойди до цели'),
    description: W('Choose the signs and moves that land exactly on a target number.', 'Izvēlies zīmes un gājienus, lai iegūtu tieši mērķa skaitli.', 'Выбирай знаки и ходы, чтобы получить ровно нужное число.'),
    hint: W('Try one sign and see where it takes you. Compare your answer with the target, then change the sign if you need to.', 'Izmēģini vienu zīmi un paskaties, kur nonāc. Salīdzini rezultātu ar mērķi un, ja vajag, maini zīmi.', 'Попробуй один знак и посмотри, что получится. Сравни результат с целью и, если нужно, поменяй знак.'),
    hints: { multiple_choice: W('Work out each calculation and see which one gives the target number.', 'Aprēķini katru izteiksmi un paskaties, kura dod mērķa skaitli.', 'Вычисли каждое выражение и посмотри, какое даёт нужное число.') },
    puzzles: () => [
      compare(1, '9 + 8', '4 × 4', W('Which calculation gives Max the bigger score?', 'Kura izteiksme Maksam dod lielāku rezultātu?', 'Какое выражение даст Максу больший результат?'), results('9 + 8', 17, '4 × 4', 16), { review: COMPARE }),
      build(1, [8, 6], ['+'], 14, W('Put a sign between 8 and 6 so the cat gets 14.', 'Ievieto zīmi starp 8 un 6, lai kaķim sanāktu 14.', 'Поставь знак между 8 и 6, чтобы у кота получилось 14.'), W('14 is 6 more than 8. 8 + 6 = 14.', '14 ir par 6 vairāk nekā 8. 8 + 6 = 14.', '14 на 6 больше, чем 8. 8 + 6 = 14.')),
      build(2, [4, 5, 3], ['×', '-'], 17, W("Put signs between 4, 5 and 3 to hit Anna's target of 17.", 'Ievieto zīmes starp 4, 5 un 3, lai sasniegtu Annas mērķi 17.', 'Поставь знаки между 4, 5 и 3, чтобы попасть в цель Анны: 17.'), first('4 × 5 = 20', '20 − 3 = 17')),
      path(2, 6, [['×', 4], ['-', 7]], 17, W('Max is at 6 and the goal is 17. Pick two signs to get there.', 'Maksam ir 6, bet mērķis ir 17. Izvēlies divas zīmes, lai to sasniegtu.', 'У Макса 6, а цель — 17. Выбери два знака, чтобы дойти до цели.'), first('6 × 4 = 24', '24 − 7 = 17')),
      mc(3, W('Minka needs exactly 24. Which calculation works?', 'Minkai vajag tieši 24. Kurš aprēķins der?', 'Минке нужно ровно 24. Какое выражение подходит?'), ['6 × 3 + 6', '6 × 5 − 4', '4 × 4 + 6'],
        first('6 × 3 = 18', '18 + 6 = 24')),
      build(3, [6, 7, 12, 3], ['×', '-', '÷'], 38, between([6, 7, 12, 3], 38), W('6 × 7 = 42 and 12 ÷ 3 = 4, then 42 − 4 = 38.', '6 × 7 = 42 un 12 ÷ 3 = 4, tad 42 − 4 = 38.', '6 × 7 = 42 и 12 ÷ 3 = 4, потом 42 − 4 = 38.')),
      path(3, 24, [['÷', 4], ['×', 7], ['-', 13]], 29, W('The cat starts at 24. Pick three signs to climb to 29.', 'Kaķis sāk ar 24. Izvēlies trīs zīmes, lai uzkāptu līdz 29.', 'Кот начинает с 24. Выбери три знака, чтобы добраться до 29.'), W('24 ÷ 4 = 6, then 6 × 7 = 42 and 42 − 13 = 29.', '24 ÷ 4 = 6, tad 6 × 7 = 42 un 42 − 13 = 29.', '24 ÷ 4 = 6, потом 6 × 7 = 42 и 42 − 13 = 29.')),
      route(3, 5, [['×', 3], ['+', 8], ['+', 4], ['×', 2], ['-', 6]], 24, W('Start at 5. Take 3 moves to the bottom-right square and finish with 24.', 'Sāc ar 5. Ar 3 gājieniem nonāc apakšējā labajā lauciņā ar skaitli 24.', 'Начни с 5. За 3 хода дойди до правой нижней клетки и получи 24.'),
        W('Go right, down, then right. 5 × 3 = 15, then 15 × 2 = 30 and 30 − 6 = 24.', 'Ej pa labi, uz leju un tad pa labi. 5 × 3 = 15, tad 15 × 2 = 30 un 30 − 6 = 24.', 'Иди вправо, вниз, потом вправо. 5 × 3 = 15, потом 15 × 2 = 30 и 30 − 6 = 24.')),
      mc(2, workOut('(12 − 5) × 4'), [28, 32, 23], W('Brackets first: 12 − 5 = 7, then 7 × 4 = 28.', 'Vispirms iekavas: 12 − 5 = 7, tad 7 × 4 = 28.', 'Сначала скобки: 12 − 5 = 7, потом 7 × 4 = 28.'), { review: BRACKETS }),
      compare(2, '3 × 9', '20 + 5', more, results('3 × 9', 27, '20 + 5', 25), { review: COMPARE }),
    ],
  },
  [`${M}explore-9`]: {
    title: W('Stories in two steps', 'Stāsti divos soļos', 'Задачи в два шага'),
    description: W('Solve stories about shopping and sharing that need one step after another.', 'Atrisini stāstus par pirkšanu un dalīšanu, kuros viena darbība seko otrai.', 'Реши истории про покупки и делёж, где одно действие идёт за другим.'),
    hint: W('Ask what happens first in the story and work that out. Then use the new number for what happens next.', 'Noskaidro, kas stāstā notiek vispirms, un aprēķini to. Tad ar jauno skaitli aprēķini, kas notiek pēc tam.', 'Найди, что происходит в истории первым, и вычисли это. Потом с новым числом вычисли, что происходит дальше.'),
    hints: { operation_path: W('Say what happens first in the story and choose its sign. Work out the new number before you choose the next sign.', 'Pasaki, kas stāstā notiek vispirms, un izvēlies tam zīmi. Pirms nākamās zīmes izrēķini jauno skaitli.', 'Скажи, что происходит в истории первым, и выбери для этого знак. Перед следующим знаком вычисли новое число.'), target_build: W('Read the story in order and use a sign for each part. Work out the whole line and compare it with the target.', 'Izlasi stāstu pēc kārtas un katrai daļai izvēlies zīmi. Izrēķini visu rindu un salīdzini ar mērķi.', 'Прочитай историю по порядку и выбери знак для каждой части. Вычисли всю строку и сравни с целью.') },
    puzzles: () => [
      build(1, [5, 6], ['×'], 30, W('Put a sign between 5 and 6 so Anna has 30.', 'Ievieto zīmi starp 5 un 6, lai Annai būtu 30.', 'Поставь знак между 5 и 6, чтобы у Анны стало 30.'), W('Five lots of 6 make 30. 5 × 6 = 30.', 'Piecas reizes pa 6 ir 30. 5 × 6 = 30.', 'Пять раз по 6 будет 30. 5 × 6 = 30.'), { review: TARGET }),
      mc(2, W('Anna has 30 coins and buys 4 stickers for 6 coins each. How many coins are left?', 'Annai ir 30 monētas. Anna nopērk 4 uzlīmes pa 6 monētām. Cik monētu paliek?', 'У Анны 30 монет. Анна покупает 4 наклейки по 6 монет. Сколько монет останется?'), [6, 24, 20],
        W('The stickers cost 4 × 6 = 24 coins, and 30 − 24 = 6.', 'Uzlīmes maksā 4 × 6 = 24 monētas, un 30 − 24 = 6.', 'Наклейки стоят 4 × 6 = 24 монеты, а 30 − 24 = 6.'), { rep: 'model', helpTemplate: 'multiply_subtract' }),
      mc(2, W('Max shares 24 cards equally among 4 friends, then gives each friend 3 more. How many cards does each friend have?', 'Makss sadala 24 kartītes vienādi 4 draugiem un tad iedod katram vēl 3. Cik kartīšu ir katram draugam?', 'Макс раздаёт 24 карточки поровну 4 друзьям, а потом даёт каждому ещё 3. Сколько карточек у каждого друга?'), [9, 6, 27],
        W('Each friend first gets 24 ÷ 4 = 6 cards, then 6 + 3 = 9.', 'Katrs draugs vispirms saņem 24 ÷ 4 = 6 kartītes, tad 6 + 3 = 9.', 'Сначала каждый получает 24 ÷ 4 = 6 карточек, потом 6 + 3 = 9.'), model),
      path(2, 3, [['×', 8], ['+', 5]], 29, W('The cat has 3 boxes of 8 toys and 5 more toys. Pick the signs to reach 29.', 'Kaķim ir 3 kastes pa 8 rotaļlietām un vēl 5 rotaļlietas. Izvēlies zīmes, lai iegūtu 29.', 'У кота 3 коробки по 8 игрушек и ещё 5 игрушек. Выбери знаки, чтобы получить 29.'),
        W('The boxes hold 3 × 8 = 24 toys, and 24 + 5 = 29.', 'Kastēs ir 3 × 8 = 24 rotaļlietas, un 24 + 5 = 29.', 'В коробках 3 × 8 = 24 игрушки, а 24 + 5 = 29.'), model),
      path(3, 8, [['×', 6], ['-', 5]], 43, W('Max bakes 8 trays of 6 buns, and 5 buns are eaten. Pick signs to reach 43.', 'Makss izcep 8 paplātes pa 6 bulciņām, un 5 bulciņas apēd. Izvēlies zīmes, lai iegūtu 43.', 'Макс печёт 8 подносов по 6 булочек, и 5 булочек съедают. Выбери знаки, чтобы получить 43.'),
        first('8 × 6 = 48', '48 − 5 = 43')),
      mc(3, W('Anna saves 15 coins a week for 4 weeks, then spends 25. How many coins are left?', 'Anna 4 nedēļas katru nedēļu iekrāj 15 monētas un tad iztērē 25. Cik monētu paliek?', 'Анна 4 недели откладывает по 15 монет, а потом тратит 25. Сколько монет останется?'), [35, 85, 50],
        W('Anna saves 4 × 15 = 60 coins, and 60 − 25 = 35.', 'Anna iekrāj 4 × 15 = 60 monētas, un 60 − 25 = 35.', 'Получается 4 × 15 = 60 монет, а 60 − 25 = 35.'), { rep: 'model', helpTemplate: 'multiply_subtract' }),
      build(3, [32, 4, 3], ['÷', '+'], 11, W('32 players split into 4 teams, then each team gets 3 more. Put in signs to make 11.', '32 spēlētājus sadala 4 komandās, un katrai komandai pievienojas vēl 3. Ievieto zīmes, lai iegūtu 11.', '32 игрока делят на 4 команды, и в каждую приходят ещё 3. Поставь знаки, чтобы получить 11.'),
        W('Each team starts with 32 ÷ 4 = 8 players, then 8 + 3 = 11.', 'Katrā komandā sākumā ir 32 ÷ 4 = 8 spēlētāji, tad 8 + 3 = 11.', 'Сначала в команде 32 ÷ 4 = 8 игроков, потом 8 + 3 = 11.'), model),
      mc(3, W('Minka buys 4 packs of 16 pencils, gives away 19 and puts the rest equally into 3 cups. How many pencils are in each cup?', 'Minka nopērk 4 paciņas pa 16 zīmuļiem, 19 atdod un pārējos vienādi saliek 3 krūzēs. Cik zīmuļu ir katrā krūzē?', 'Минка покупает 4 пачки по 16 карандашей, 19 отдаёт, а остальные раскладывает поровну в 3 стакана. Сколько карандашей в каждом стакане?'), [15, 45, 21],
        W('4 × 16 = 64 pencils, then 64 − 19 = 45 and 45 ÷ 3 = 15.', '4 × 16 = 64 zīmuļi, tad 64 − 19 = 45 un 45 ÷ 3 = 15.', '4 × 16 = 64 карандаша, потом 64 − 19 = 45 и 45 ÷ 3 = 15.'), model),
      claim(2, '3 × 7 > 4 × 5', true, W('Minka says 3 × 7 is bigger than 4 × 5. Is Minka right?', 'Minka saka, ka 3 × 7 ir vairāk nekā 4 × 5. Vai Minkai ir taisnība?', 'Минка говорит, что 3 × 7 больше, чем 4 × 5. Минка права?'),
        W('3 × 7 = 21 and 4 × 5 = 20, so 3 × 7 is bigger.', '3 × 7 = 21 un 4 × 5 = 20, tātad 3 × 7 ir vairāk.', '3 × 7 = 21 и 4 × 5 = 20, значит, 3 × 7 больше.'), { review: COMPARE }),
      mc(2, workOut('6 × (9 − 4)'), [30, 50, 45], W('Brackets first: 9 − 4 = 5, then 6 × 5 = 30.', 'Vispirms iekavas: 9 − 4 = 5, tad 6 × 5 = 30.', 'Сначала скобки: 9 − 4 = 5, потом 6 × 5 = 30.'), { review: BRACKETS }),
    ],
  },
  [`${M}explore-10`]: {
    title: W('Operations review', 'Darbību atkārtojums', 'Повторяем все действия'),
    description: W('Mix machines, brackets, the order of steps and stories to check what you know.', 'Apvieno mašīnas, iekavas, darbību secību un stāstus, lai pārbaudītu zināšanas.', 'Машины, скобки, порядок действий и истории в одном уроке для проверки знаний.'),
    hint: W('Decide which step comes first. Do one step at a time and check each new number.', 'Izlem, kura darbība jāveic vispirms. Veic pa vienai darbībai un pārbaudi katru jauno skaitli.', 'Реши, какое действие идёт первым. Выполняй по одному действию и проверяй каждое новое число.'),
    hints: { target_build: W('Try signs between the numbers. Multiply and divide first, then add and subtract. Compare with the target and change a sign if you need to.', 'Izmēģini zīmes starp skaitļiem. Vispirms reizini un dali, tad saskaiti un atņem. Salīdzini ar mērķi un, ja vajag, maini zīmi.', 'Попробуй знаки между числами. Сначала умножение и деление, потом сложение и вычитание. Сравни с целью и, если нужно, поменяй знак.'), compare: W('Work out each calculation on its own. Then compare the two answers.', 'Aprēķini katru izteiksmi atsevišķi. Tad salīdzini abus rezultātus.', 'Вычисли каждое выражение отдельно. Потом сравни два результата.') },
    puzzles: () => [
      mc(1, W("The cat's machine adds 7. 8 goes in. What comes out?", 'Kaķa mašīna pieskaita 7. Tajā ieliek 8. Kas iznāk?', 'Машина кота прибавляет 7. В неё кладут 8. Что выйдет?'), [15, 1, 56],
        W('The machine adds 7 to 8. 8 + 7 = 15.', 'Mašīna pie 8 pieskaita 7. 8 + 7 = 15.', 'Машина прибавляет к 8 число 7. 8 + 7 = 15.'), { rep: 'model', review: ROUTES, helpTemplate: 'function_machine' }),
      fm(1, 20, ['÷4', '−4', '×4'], W('Anna fed 20 into a machine and got 5. Which rule is it?', 'Anna ielika mašīnā 20 un dabūja 5. Kāds tas ir likums?', 'Анна положила в машину 20 и получила 5. Какое это правило?'), W('20 shared into 4 equal parts gives 5. 20 ÷ 4 = 5.', 'Sadalot 20 uz 4 vienādām daļām, katrā ir 5. 20 ÷ 4 = 5.', 'Если разделить 20 на 4 равные части, в каждой будет 5. 20 ÷ 4 = 5.'), { review: ROUTES }),
      bal(2, '? × 4', 36, [9, 32, 40], W("Anna's machine multiplied by 4 and 36 came out. What went in?", 'Annas mašīna reizināja ar 4, un iznāca 36. Ko ielika?', 'Машина Анны умножила на 4, и вышло 36. Что положили внутрь?'), undoTimes(36, 4), { review: UNDO, respond: 'write' }),
      mc(2, W('Max’s homework asks for 18 + 6 × 4. What is the answer?', 'Maksa mājasdarbā jāaprēķina 18 + 6 × 4. Kāda ir atbilde?', 'В домашнем задании Макса нужно вычислить 18 + 6 × 4. Какой ответ?'), [42, 96, 28], W('Multiply first: 6 × 4 = 24, then 18 + 24 = 42.', 'Vispirms reizini: 6 × 4 = 24, tad 18 + 24 = 42.', 'Сначала умножь: 6 × 4 = 24, потом 18 + 24 = 42.'), { review: TIMES }),
      build(3, [8, 5, 18, 2], ['×', '-', '÷'], 31, W("Put signs between 8, 5, 18 and 2 to open Max's lock at 31.", 'Ievieto zīmes starp 8, 5, 18 un 2, lai Maksa slēdzene atvērtos ar 31.', 'Поставь знаки между 8, 5, 18 и 2, чтобы замок Макса открылся на 31.'), W('8 × 5 = 40 and 18 ÷ 2 = 9, then 40 − 9 = 31.', '8 × 5 = 40 un 18 ÷ 2 = 9, tad 40 − 9 = 31.', '8 × 5 = 40 и 18 ÷ 2 = 9, потом 40 − 9 = 31.')),
      compare(3, '5 × 7 + 6', '6 × 8 − 9', W('Max checks both calculations. Which one is bigger?', 'Makss pārbauda abas izteiksmes. Kura ir lielāka?', 'Макс проверяет оба выражения. Какое из них больше?'), results('5 × 7 + 6', 41, '6 × 8 − 9', 39)),
      mc(3, W('Max buys 3 books for 8 coins each and pays with 50 coins. How many coins come back?', 'Makss nopērk 3 grāmatas pa 8 monētām un iedod 50 monētas. Cik monētu saņem atpakaļ?', 'Макс покупает 3 книги по 8 монет и даёт 50 монет. Сколько монет сдачи он получит?'), [26, 39, 24],
        W('The books cost 3 × 8 = 24 coins, and 50 − 24 = 26.', 'Grāmatas maksā 3 × 8 = 24 monētas, un 50 − 24 = 26.', 'Книги стоят 3 × 8 = 24 монеты, а 50 − 24 = 26.'), { rep: 'model', helpTemplate: 'multiply_subtract' }),
      mc(3, W('Anna’s last question is (25 − 9) ÷ 4 + 7. What is the answer?', 'Annas pēdējais jautājums ir (25 − 9) ÷ 4 + 7. Kāda ir atbilde?', 'Последний вопрос Анны: (25 − 9) ÷ 4 + 7. Какой ответ?'), [11, 23, 18], W('Brackets first: 25 − 9 = 16, then 16 ÷ 4 = 4 and 4 + 7 = 11.', 'Vispirms iekavas: 25 − 9 = 16, tad 16 ÷ 4 = 4 un 4 + 7 = 11.', 'Сначала скобки: 25 − 9 = 16, потом 16 ÷ 4 = 4 и 4 + 7 = 11.')),
      claim(2, '81 ÷ 9 = 8', false, W('Anna says 81 ÷ 9 = 8. Is Anna right?', 'Anna saka, ka 81 ÷ 9 = 8. Vai Annai ir taisnība?', 'Анна говорит, что 81 ÷ 9 = 8. Анна права?'),
        W('9 × 9 = 81, so 81 ÷ 9 = 9.', '9 × 9 = 81, tātad 81 ÷ 9 = 9.', '9 × 9 = 81, значит, 81 ÷ 9 = 9.'), { review: ROUTES }),
      fix(2, '8 × 3 = 21', ['8 × 3 = 24', '8 × 3 = 18', '8 × 3 = 27'], slip('minka', '(14 − 6) × 3').last,
        W('The bracket gives 8, and three lots of 8 make 24. 8 × 3 = 24.', 'Iekavās ir 8, un trīs reizes pa 8 ir 24. 8 × 3 = 24.', 'В скобках получается 8, а три раза по 8 будет 24. 8 × 3 = 24.'), { review: BRACKETS }),
    ],
  },
};
