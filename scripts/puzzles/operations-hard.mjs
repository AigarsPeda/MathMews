import { W, mc, bal, path, build, compare, claim, fix, estimate, route, line, equation } from './operations-makers.mjs';

/** Hard operations (11+): order of operations, working backwards, negative numbers, equations, estimating, strategies. */
const H = 'hard-operations-';
const ORDER = `${H}connected`, BACK = `${H}strategies`, NEGATIVE = `${H}explore-8`, ONE = `${H}explore-3`,
  TWO = `${H}explore-9`, ESTIMATE = `${H}explore-4`, SMART = `${H}explore-5`, ROUTES = `${H}explore-6`, STORIES = `${H}explore-7`;
const model = { rep: 'model' };
const guided = spec => { spec.payload.guided = true; return spec; };

const evaluate = e => W(`Evaluate ${e}.`, `Aprēķini ${e}.`, `Вычисли ${e}.`);
const solve = e => W(`Solve ${e}.`, `Atrisini vienādojumu ${e}.`, `Реши уравнение ${e}.`);
const greater = W('Which expression is greater?', 'Kura izteiksme ir lielāka?', 'Какое выражение больше?');
const estimateFirst = W('Estimate first. Which is greater?', 'Vispirms novērtē. Kas ir lielāks?', 'Сначала оцени. Что больше?');
const signsBetween = (list, target) => {
  const head = list.slice(0, -1).join(', '), tail = list.at(-1);
  return W(`Place operation signs between ${head} and ${tail} to make ${target}.`, `Ievieto darbību zīmes starp ${head} un ${tail}, lai iegūtu ${target}.`, `Расставь знаки действий между ${head} и ${tail}, чтобы получить ${target}.`);
};
const oneSign = (a, b, target) => W(`Place a sign between ${a} and ${b} to make ${target}.`, `Ievieto zīmi starp ${a} un ${b}, lai iegūtu ${target}.`, `Поставь знак между ${a} и ${b}, чтобы получить ${target}.`);
const startAt = (a, count, b) => W(`Start at ${a}. Choose ${['', '', 'two', 'three'][count]} signs to reach ${b}.`,
  `Sāc ar ${a}. Izvēlies ${['', '', 'divas', 'trīs'][count]} zīmes, lai iegūtu ${b}.`, `Начни с ${a}. Выбери ${['', '', 'два знака', 'три знака'][count]}, чтобы получить ${b}.`);
const leadBack = (en, lv, ru) => W(`${en} Choose the signs that lead back.`, `${lv} Izvēlies zīmes, kas ved atpakaļ.`, `${ru} Выбери знаки, ведущие назад.`);
// The fix-mistake card prints “Minka tried:”, so the one who slipped is always Minka.
const lastLine = (_who, expression) => {
  const [en, lv, lvPast, ru, ruPast] = ['Minka', 'Minka', 'kļūdījās', 'Минка', 'ошиблась'];
  return W(`${en} evaluated ${expression} and slipped on the last line. Which line is correct?`,
    `${lv} rēķināja ${expression} un pēdējā rindā ${lvPast}. Kura rinda ir pareiza?`, `${ru} вычисляла ${expression} и в последней строке ${ruPast}. Какая строка верна?`);
};
const results = (a, x, b, y) => W(`${a} = ${x} and ${b} = ${y}.`, `${a} = ${x} un ${b} = ${y}.`, `${a} = ${x} и ${b} = ${y}.`);
const first = (a, b) => W(`${a}, then ${b}.`, `${a}, tad ${b}.`, `${a}, затем ${b}.`);
const onLine = e => W(`Work out ${e} on the number line.`, `Aprēķini ${e} uz skaitļu taisnes.`, `Вычисли ${e} на числовой прямой.`);
const workOut = e => W(`Work out ${e}.`, `Aprēķini ${e}.`, `Вычисли ${e}.`);
const equal = (a, b) => W(`Is ${a} equal to ${b}?`, `Vai ${a} ir tikpat, cik ${b}?`, `Равны ли выражения ${a} и ${b}?`);
const rounded = (a, b, to) => W(`${a} + ${b} = ${a + b}, which rounds to ${to}.`, `${a} + ${b} = ${a + b}, noapaļojot iegūst ${to}.`, `${a} + ${b} = ${a + b}, после округления получается ${to}.`);
const bestEstimate = e => W(`Which is the best estimate of ${e}?`, `Kurš ir labākais ${e} novērtējums?`, `Какая оценка произведения ${e} самая точная?`);
const takeFromBoth = (n, sum) => W(`Subtract ${n} from both sides. ${sum}.`, `Abās pusēs atņem ${n}. ${sum}.`, `Вычти ${n} из обеих частей. ${sum}.`);

export const HARD_OPERATIONS = {
  [ORDER]: {
    title: W('Order of operations', 'Darbību secība', 'Порядок действий'),
    description: W('Evaluate expressions with brackets and powers in the standard order.', 'Aprēķini izteiksmes ar iekavām un pakāpēm pareizā darbību secībā.', 'Вычисляй выражения со скобками и степенями в правильном порядке действий.'),
    hint: W('Work through the order of operations: brackets, powers, then multiplication and division before addition and subtraction.', 'Ievēro darbību secību: iekavas, pakāpes, tad reizināšana un dalīšana, un tikai pēc tam saskaitīšana un atņemšana.', 'Соблюдай порядок действий: скобки, степени, потом умножение и деление и только после них сложение и вычитание.'),
    hints: { fix_mistake: W('Redo each line yourself in the right order, and find the first line where your result differs. With 2 + 3 × 4, the slip is often adding first.', 'Pats pārrēķini katru rindu pareizā secībā un atrodi pirmo rindu, kurā tavs rezultāts atšķiras. Piemēram, izteiksmē 2 + 3 × 4 kļūda bieži rodas, ja vispirms saskaita.', 'Сам пересчитай каждую строку в правильном порядке и найди первую строку, где твой результат отличается. В примере 2 + 3 × 4 ошибка часто в том, что сначала складывают.'), target_build: W('Try the signs, then work the whole line out in the right order: multiply and divide before you add or subtract. Compare it with the target.', 'Izmēģini zīmes un tad izrēķini visu rindu pareizā secībā: vispirms reizini un dali, tad saskaiti un atņem. Salīdzini ar mērķi.', 'Попробуй знаки и вычисли всю строку в правильном порядке: сначала умножение и деление, потом сложение и вычитание. Сравни с целью.'), compare: W('Work out each expression in the right order. Then compare the two values.', 'Aprēķini katru izteiksmi pareizā secībā. Tad salīdzini abas vērtības.', 'Вычисли каждое выражение в правильном порядке. Потом сравни два значения.') },
    puzzles: () => [
      mc(1, W('Anna types 6 + 4 × 3 into a calculator. What should it show?', 'Anna kalkulatorā ieraksta 6 + 4 × 3. Kas tam jārāda?', 'Анна набирает на калькуляторе 6 + 4 × 3. Что он должен показать?'), [18, 30, 13], W('Multiply before adding: 4 × 3 = 12, then 6 + 12 = 18.', 'Vispirms reizini, tad saskaiti: 4 × 3 = 12, tad 6 + 12 = 18.', 'Умножение выполняют раньше сложения: 4 × 3 = 12, затем 6 + 12 = 18.')),
      build(2, [11, 7, 12], ['+', '×'], 95, signsBetween([11, 7, 12], 95), W('The product comes before the sum: 7 × 12 = 84, then 11 + 84 = 95.', 'Reizinājumu aprēķina pirms summas: 7 × 12 = 84, tad 11 + 84 = 95.', 'Произведение вычисляют раньше суммы: 7 × 12 = 84, затем 11 + 84 = 95.')),
      fix(2, '53 − 8 = 55', ['53 − 8 = 45', '53 − 8 = 47', '53 − 8 = 35'], W('Minka worked out (53 − 8) × 2, and her first line is wrong. Which line is correct?', 'Minka rēķināja (53 − 8) × 2 un pirmajā rindā kļūdījās. Kura rinda ir pareiza?', 'Минка вычисляла (53 − 8) × 2 и в первой строке ошиблась. Какая строка верна?'),
        W('The brackets come first, and 8 taken from 53 leaves 45. 53 − 8 = 45.', 'Vispirms iekavas, un no 53 atņemot 8, paliek 45. 53 − 8 = 45.', 'Сначала скобки: если из 53 вычесть 8, останется 45. 53 − 8 = 45.')),
      mc(2, evaluate('60 − 5² × 2'), [10, 70, 40], W('The power comes first, so 5² is 25. Then 25 × 2 = 50 and 60 − 50 = 10.', 'Vispirms pakāpe, tātad 5² ir 25. Tad 25 × 2 = 50 un 60 − 50 = 10.', 'Сначала степень, значит, 5² равно 25. Затем 25 × 2 = 50 и 60 − 50 = 10.')),
      fix(3, '54 + 16 = 60', ['54 + 16 = 70', '54 + 16 = 64', '54 + 16 = 68'], lastLine('max', '54 + (6 − 2)²'),
        W('The squared bracket is 16, so the last line is 54 + 16 = 70.', 'Iekavu kvadrāts ir 16, tāpēc pēdējā rinda ir 54 + 16 = 70.', 'Квадрат выражения в скобках равен 16, поэтому последняя строка: 54 + 16 = 70.')),
      mc(3, evaluate('(7² − 9) ÷ 8 + 55'), [60, 50, 65], W('Inside the brackets 49 − 9 = 40. Then 40 ÷ 8 = 5 and 5 + 55 = 60.', 'Iekavās 49 − 9 = 40. Tad 40 ÷ 8 = 5 un 5 + 55 = 60.', 'В скобках 49 − 9 = 40. Затем 40 ÷ 8 = 5 и 5 + 55 = 60.')),
      build(3, [90, 6, 8, 2], ['-', '×', '÷'], 66, W('Place operation signs between 90, 6, 8 and 2 to make 66.', 'Ievieto darbību zīmes starp 90, 6, 8 un 2, lai iegūtu 66.', 'Расставь знаки действий между 90, 6, 8 и 2, чтобы получилось 66.'), W('6 × 8 = 48 and 48 ÷ 2 = 24, then 90 − 24 = 66.', '6 × 8 = 48 un 48 ÷ 2 = 24, tad 90 − 24 = 66.', '6 × 8 = 48 и 48 ÷ 2 = 24, затем 90 − 24 = 66.')),
      mc(3, W('Max checks his homework: 100 − (3² + 4) × 6. What is the value?', 'Makss pārbauda mājasdarbu: 100 − (3² + 4) × 6. Kāda ir vērtība?', 'Макс проверяет домашнее задание: 100 − (3² + 4) × 6. Чему равно значение?'), [22, 522, 40], W('The bracket is 9 + 4 = 13. Then 13 × 6 = 78 and 100 − 78 = 22.', 'Iekavās 9 + 4 = 13. Tad 13 × 6 = 78 un 100 − 78 = 22.', 'В скобках 9 + 4 = 13. Затем 13 × 6 = 78 и 100 − 78 = 22.')),
      compare(2, '3 × 8', '50 − 4 × 7', W('Anna and Max write their scores as calculations. Which is bigger?', 'Anna un Makss punktus pierakstīja kā izteiksmes. Kura vērtība ir lielāka?', 'Анна и Макс записали очки выражениями. Какое из них больше?'), results('3 × 8', 24, '50 − 4 × 7', 22)),
      build(2, [20, 12, 3], ['-', '÷'], 16, signsBetween([20, 12, 3], 16), first('12 ÷ 3 = 4', '20 − 4 = 16')),
    ],
  },
  [BACK]: {
    title: W('Working backwards', 'Darbības atpakaļgaitā', 'Вычисления в обратном порядке'),
    description: W('Find a starting number by undoing each operation in reverse order.', 'Atrodi sākuma skaitli, atceļot darbības apgrieztā secībā.', 'Находи начальное число, отменяя действия в обратном порядке.'),
    hint: W('Start from the result and undo the operations in reverse order, using the inverse of each one.', 'Sāc ar rezultātu un atcel darbības apgrieztā secībā, katrai lietojot pretējo darbību.', 'Начни с результата и отменяй действия в обратном порядке, заменяя каждое на обратное.'),
    hints: { operation_path: W('Start at the end and undo the last step first. Use the opposite sign for each step, such as − to undo +.', 'Sāc no gala un vispirms atcel pēdējo soli. Katram solim izvēlies pretējo zīmi, piemēram, − atceļ +.', 'Начни с конца и сначала отмени последний шаг. Для каждого шага выбирай противоположный знак, например − отменяет +.'), fix_mistake: W('Undo the steps yourself, last step first, and compare with each line. Redo the first line that does not use the opposite operation.', 'Pats atcel soļus, sākot ar pēdējo, un salīdzini ar katru rindu. Pārrēķini pirmo rindu, kurā nav lietota pretējā darbība.', 'Сам отмени шаги, начиная с последнего, и сверь с каждой строкой. Пересчитай первую строку, где не использовано обратное действие.') },
    puzzles: () => [
      mc(1, W('Anna has €20 and buys 3 notebooks at €4 each. How many euros are left?', 'Annai ir 20 €, un viņa pērk 3 burtnīcas pa 4 €. Cik eiro paliek?', 'У Анны 20 €, она покупает 3 тетради по 4 €. Сколько евро осталось?'), [8, 68, 13], W('Multiply before subtracting: 3 × 4 = 12, then 20 − 12 = 8.', 'Vispirms reizini, tad atņem: 3 × 4 = 12, tad 20 − 12 = 8.', 'Умножение выполняют раньше вычитания: 3 × 4 = 12, затем 20 − 12 = 8.'), { review: ORDER }),
      bal(1, '? + 28', 63, [35, 91, 45], W('Max adds 28 euros to his savings and now has 63. How much was there before?', 'Makss pieliek savam krājumam 28 eiro, un tagad tur ir 63. Cik tur bija iepriekš?', 'Макс добавил к своим накоплениям 28 евро, и теперь там 63. Сколько было раньше?'),
        W('Subtracting 28 undoes the addition. 63 − 28 = 35.', 'Atņemot 28, atceļ saskaitīšanu. 63 − 28 = 35.', 'Вычитание 28 отменяет сложение. 63 − 28 = 35.')),
      mc(2, W('Anna multiplies a number by 6, then adds 7. The result is 61. Find the number.', 'Anna skaitli reizina ar 6 un tad pieskaita 7. Rezultāts ir 61. Atrodi šo skaitli.', 'Анна умножает число на 6, затем прибавляет 7. Получается 61. Найди это число.'), [9, 11, 57],
        W('Undo the addition first: 61 − 7 = 54, then 54 ÷ 6 = 9.', 'Vispirms atcel saskaitīšanu: 61 − 7 = 54, tad 54 ÷ 6 = 9.', 'Сначала отмени сложение: 61 − 7 = 54, затем 54 ÷ 6 = 9.')),
      path(2, 32, [['×', 4], ['-', 9]], 119, leadBack('Anna thinks of a number. 9 is added and the sum is divided by 4, giving 32.', 'Anna iedomājas skaitli. Tam pieskaita 9, summu dala ar 4 un iegūst 32.', 'Анна загадала число. К нему прибавили 9, сумму разделили на 4 и получили 32.'),
        W('Undo the division, then the addition. 32 × 4 = 128, then 128 − 9 = 119.', 'Atcel dalīšanu un tad saskaitīšanu. 32 × 4 = 128, tad 128 − 9 = 119.', 'Отмени деление, затем сложение. 32 × 4 = 128, затем 128 − 9 = 119.')),
      mc(3, W('Anna spends half of a sum of money and then 15 euros more. 20 euros are left. What was the sum?', 'Anna iztērē pusi naudas un tad vēl 15 eiro. Paliek 20 eiro. Cik naudas Annai bija sākumā?', 'Анна тратит половину денег, а потом ещё 15 евро. Остаётся 20 евро. Сколько денег было сначала?'), [70, 55, 10],
        W('Return the 15 euros, then double. 20 + 15 = 35, then 35 × 2 = 70.', 'Pieskaiti atpakaļ 15 eiro un tad divkāršo. 20 + 15 = 35, tad 35 × 2 = 70.', 'Верни 15 евро, затем удвой. 20 + 15 = 35, затем 35 × 2 = 70.'), model),
      path(3, 48, [['÷', 3], ['+', 5], ['-', 7]], 14, leadBack('Anna thinks of a number. 7 is added, 5 is subtracted and the result is multiplied by 3, giving 48.', 'Anna iedomājas skaitli. Tam pieskaita 7, atņem 5, rezultātu reizina ar 3 un iegūst 48.', 'Анна загадала число. К нему прибавили 7, вычли 5, результат умножили на 3 и получили 48.'),
        W('Undo the steps from the last one. 48 ÷ 3 = 16, 16 + 5 = 21 and 21 − 7 = 14.', 'Atcel soļus, sākot ar pēdējo. 48 ÷ 3 = 16, 16 + 5 = 21 un 21 − 7 = 14.', 'Отменяй шаги, начиная с последнего. 48 ÷ 3 = 16, 16 + 5 = 21 и 21 − 7 = 14.')),
      fix(3, '52 − 17 = 45', ['52 − 17 = 35', '52 − 17 = 39', '52 − 17 = 25'], W('17 was added to a number, giving 52. Minka worked backwards and slipped. Which line is correct?', 'Skaitlim pieskaitīja 17 un ieguva 52. Minka rēķināja atpakaļ un kļūdījās. Kura rinda ir pareiza?', 'К числу прибавили 17 и получили 52. Минка считала в обратную сторону и ошиблась. Какая строка верна?'),
        W('Working backwards means taking 17 from 52. 52 − 17 = 35.', 'Rēķinot atpakaļ, no 52 atņem 17. 52 − 17 = 35.', 'В обратную сторону из 52 вычитают 17. 52 − 17 = 35.')),
      mc(3, W('Max doubles a number, subtracts 14 and divides by 5, getting 18. Find the number.', 'Makss skaitli divkāršo, atņem 14, dala ar 5 un iegūst 18. Atrodi šo skaitli.', 'Макс удваивает число, вычитает 14, делит на 5 и получает 18. Найди это число.'), [52, 38, 104],
        W('Undo each step from the end. 18 × 5 = 90, 90 + 14 = 104 and 104 ÷ 2 = 52.', 'Atcel soļus no beigām. 18 × 5 = 90, 90 + 14 = 104 un 104 ÷ 2 = 52.', 'Отменяй шаги с конца. 18 × 5 = 90, 90 + 14 = 104 и 104 ÷ 2 = 52.')),
      build(2, [4, 9, 6], ['×', '-'], 30, W('Which operation signs between 4, 9 and 6 give 30?', 'Kuras darbību zīmes starp 4, 9 un 6 dod 30?', 'Какие знаки действий между 4, 9 и 6 дают 30?'), first('4 × 9 = 36', '36 − 6 = 30'), { review: ORDER }),
      bal(1, '? × 7', 91, [13, 84, 98], W('Anna buys 7 equal tickets for 91 euros. How many euros does one ticket cost?', 'Anna nopērk 7 vienādas biļetes par 91 eiro. Cik eiro maksā viena biļete?', 'Анна покупает 7 одинаковых билетов за 91 евро. Сколько евро стоит один билет?'),
        W('Dividing by 7 undoes the multiplication. 91 ÷ 7 = 13.', 'Dalot ar 7, atceļ reizināšanu. 91 ÷ 7 = 13.', 'Деление на 7 отменяет умножение. 91 ÷ 7 = 13.'), { respond: 'write' }),
    ],
  },
  [NEGATIVE]: {
    title: W('Negative numbers', 'Negatīvi skaitļi', 'Отрицательные числа'),
    description: W('Add and subtract across zero on a number line.', 'Saskaiti un atņem pāri nullei uz skaitļu taisnes.', 'Складывай и вычитай с переходом через ноль на числовой прямой.'),
    hint: W('Start at the first number. Adding moves right and subtracting moves left, one interval for each unit.', 'Sāc no pirmā skaitļa. Saskaitot virzies pa labi, atņemot pa kreisi, par vienu iedaļu katrai vienībai.', 'Начни с первого числа. При сложении двигайся вправо, при вычитании — влево, на одно деление за каждую единицу.'),
    puzzles: () => [
      guided(line(1, -2, 3, W('Anna’s thermometer reads −2 °C and warms by 3 degrees. Mark the new reading on the line.', 'Annas termometrs rāda −2 °C un sasilst par 3 grādiem. Atzīmē jauno rādījumu uz taisnes.', 'Термометр Анны показывает −2 °C и теплеет на 3 градуса. Отметь новое показание на прямой.'))),
      guided(line(1, 2, -4, W('Max’s game score is 2 and drops by 4. Find the new score on the line.', 'Maksa rezultāts spēlē ir 2 un samazinās par 4. Atrodi jauno rezultātu uz taisnes.', 'Счёт Макса в игре равен 2 и уменьшается на 4. Найди новый счёт на прямой.'))),
      line(1, -5, 3, W('Anna reads −5 °C on the thermometer, and it rises by 3 degrees. What is it now?', 'Anna nolasa termometrā −5 °C, un temperatūra paaugstinās par 3 grādiem. Cik grādu ir tagad?', 'Анна видит на термометре −5 °C, и температура поднимается на 3 градуса. Сколько градусов теперь?'), { respond: 'choose' }),
      guided(line(1, -1, -4, onLine('(−1) − 4'))),
      line(2, 3, -8, W('Anna has 3 points and loses 8. What is the new score?', 'Annai ir 3 punkti, un viņa zaudē 8. Kāds ir jaunais rezultāts?', 'У Анны 3 очка, и она теряет 8. Какой теперь счёт?'), { respond: 'judge' }),
      line(2, 1, -4, W('Adding 4 to a number gives 1. Work backwards from 1. What was the number?', 'Skaitlim pieskaitot 4, iegūst 1. Rēķini atpakaļ no 1. Kāds bija skaitlis?', 'Если к числу прибавить 4, получится 1. Посчитай назад от 1. Какое было число?'), { review: BACK, respond: 'choose' }),
      line(2, -6, 11, W('Max’s lift starts at floor −6 and goes up 11 floors. Which floor does it reach?', 'Maksa lifts sāk braukt no −6. stāva un paceļas par 11 stāviem. Kurā stāvā tas nonāk?', 'Лифт Макса едет с этажа −6 и поднимается на 11 этажей. На какой этаж он приедет?')),
      line(2, -4, 9, W('The morning is −4 °C and gets 9 degrees warmer. What is the temperature then?', 'No rīta ir −4 °C, un kļūst par 9 grādiem siltāks. Cik grādu ir tad?', 'Утром −4 °C, потом теплеет на 9 градусов. Какая станет температура?'), { respond: 'judge' }),
      line(2, 5, -9, W('In Anna’s town it is 5 °C, then it falls by 9 degrees. What is it now?', 'Annas pilsētā ir 5 °C, un tad temperatūra pazeminās par 9 grādiem. Cik ir tagad?', 'В городе Анны 5 °C, потом температура падает на 9 градусов. Сколько стало?')),
      line(2, -5, 2, W('Subtracting 2 from a number gives −5. Work backwards from −5. What was the number?', 'No skaitļa atņemot 2, iegūst −5. Rēķini atpakaļ no −5. Kāds bija skaitlis?', 'Если из числа вычесть 2, получится −5. Посчитай назад от −5. Какое было число?'), { review: BACK, respond: 'choose' }),
    ],
  },
  [ONE]: {
    title: W('One-step equations', 'Vienas darbības vienādojumi', 'Уравнения в одно действие'),
    description: W('Find the unknown by applying the inverse operation to both sides.', 'Atrodi nezināmo, veicot pretējo darbību abās vienādojuma pusēs.', 'Находи неизвестное, выполняя обратное действие с обеими частями уравнения.'),
    hint: W('Apply the inverse operation to both sides so that the unknown stands alone.', 'Veic pretējo darbību abās pusēs, lai nezināmais paliktu viens.', 'Выполни обратное действие с обеими частями, чтобы неизвестное осталось одно.'),
    puzzles: () => [
      mc(1, W('Max’s quiz score is −4, then he wins 10 points. What is his score now?', 'Maksa viktorīnas rezultāts ir −4, tad viņš iegūst 10 punktus. Kāds ir rezultāts tagad?', 'У Макса в викторине −4 балла, потом он получает ещё 10. Сколько у него теперь?'), ['6', '−6', '14'], W('Start at −4 and move 10 to the right. (−4) + 10 = 6.', 'Sāc no −4 un pārvietojies par 10 pa labi. (−4) + 10 = 6.', 'Начни с −4 и сдвинься на 10 вправо. (−4) + 10 = 6.'), { review: NEGATIVE }),
      bal(1, '? + 17', 42, [25, 59, 35], W('Solve x + 17 = 42 to find Anna’s secret number.', 'Atrisini x + 17 = 42 un atrodi Annas iedomāto skaitli.', 'Реши x + 17 = 42 и найди число, задуманное Анной.'), takeFromBoth(17, '42 − 17 = 25')),
      claim(1, '7 × 9 = 63', true, W('Max says x = 9 solves 7x = 63. Is Max right?', 'Makss saka, ka x = 9 ir vienādojuma 7x = 63 atrisinājums. Vai Maksam ir taisnība?', 'Макс говорит, что x = 9 — решение уравнения 7x = 63. Макс прав?'), W('Put 9 in place of x: 7 × 9 = 63, so both sides match.', 'Ieliec 9 x vietā: 7 × 9 = 63, tātad abas puses sakrīt.', 'Подставь 9 вместо x: 7 × 9 = 63, значит, части равны.')),
      bal(1, '? × 6', 48, [8, 42, 288], solve('6x = 48'), W('Divide both sides by 6. 48 ÷ 6 = 8.', 'Abas puses izdali ar 6. 48 ÷ 6 = 8.', 'Раздели обе части на 6. 48 ÷ 6 = 8.')),
      mc(2, solve('x − 14 = 29'), [43, 15, 33], W('Add 14 to both sides. 29 + 14 = 43.', 'Pieskaiti 14 abās pusēs. 29 + 14 = 43.', 'Прибавь 14 к обеим частям. 29 + 14 = 43.')),
      fix(2, '71 − 26 = 55', ['71 − 26 = 45', '71 + 26 = 97', '71 − 26 = 35'], W('Minka solved x + 26 = 71 and slipped. Which line is correct?', 'Minka risināja x + 26 = 71 un kļūdījās. Kura rinda ir pareiza?', 'Минка решала x + 26 = 71 и ошиблась. Какая строка верна?'),
        takeFromBoth(26, '71 − 26 = 45')),
      mc(2, W('Anna’s number times 3 is 96. Find the number.', 'Reizinot Annas skaitli ar 3, iegūst 96. Atrodi šo skaitli.', 'Если число Анны умножить на 3, получится 96. Найди это число.'), [32, 93, 288],
        W('The equation is 3x = 96, so divide. 96 ÷ 3 = 32.', 'Vienādojums ir 3x = 96, tāpēc jādala. 96 ÷ 3 = 32.', 'Уравнение 3x = 96, поэтому делим. 96 ÷ 3 = 32.')),
      mc(2, solve('x ÷ 3 = 27'), [81, 9, 30], W('Multiply both sides by 3. 27 × 3 = 81.', 'Abas puses reizini ar 3. 27 × 3 = 81.', 'Умножь обе части на 3. 27 × 3 = 81.')),
      path(2, 16, [['×', 4], ['-', 9]], 55, leadBack('Max thinks of a number. 9 is added and the sum is divided by 4, giving 16.', 'Makss iedomājas skaitli. Tam pieskaita 9, summu dala ar 4 un iegūst 16.', 'Макс загадал число. К нему прибавили 9, сумму разделили на 4 и получили 16.'),
        first('16 × 4 = 64', '64 − 9 = 55'), { review: BACK }),
      bal(1, '? − 38', 55, [93, 17, 83], W('Max spends 38 euros out of x and keeps 55. Find x.', 'Makss no x eiro iztērē 38, un viņam paliek 55. Atrodi x.', 'Макс тратит 38 евро из своих x евро, и остаётся 55. Найди x.'), W('Add 38 to both sides. 55 + 38 = 93.', 'Pieskaiti 38 abās pusēs. 55 + 38 = 93.', 'Прибавь 38 к обеим частям. 55 + 38 = 93.'), { respond: 'write' }),
    ],
  },
  [TWO]: {
    title: W('Two-step equations', 'Divu darbību vienādojumi', 'Уравнения в два действия'),
    description: W('Solve equations where an addition or subtraction is undone before dividing.', 'Atrisini vienādojumus, kuros vispirms atceļ saskaitīšanu vai atņemšanu un tad dala.', 'Решай уравнения, где сначала отменяют сложение или вычитание, а потом делят.'),
    hint: W('First remove the number that is added or subtracted, on both sides. Then divide both sides by the number in front of x.', 'Vispirms abās pusēs atbrīvojies no pieskaitītā vai atņemtā skaitļa. Tad abas puses izdali ar skaitli pirms x.', 'Сначала убери с обеих сторон прибавленное или вычтенное число. Потом раздели обе части на число перед x.'),
    puzzles: () => [
      guided(equation(2, 2, 3, 9, W('Solve 2x + 3 = 9 on the balance.', 'Atrisini 2x + 3 = 9 uz svariem.', 'Реши 2x + 3 = 9 на весах.'))),
      guided(equation(2, 3, 2, 14, W('Find x in 3x + 2 = 14: get x alone on the balance.', 'Atrodi x vienādojumā 3x + 2 = 14: atstāj x vienu uz svariem.', 'Найди x в уравнении 3x + 2 = 14: оставь на весах только x.'))),
      equation(2, 2, -3, 7, W('What is x if 2x − 3 = 7?', 'Cik ir x, ja 2x − 3 = 7?', 'Чему равен x, если 2x − 3 = 7?'), { respond: 'write' }),
      guided(equation(2, 4, 5, 21, W('Anna’s puzzle is 4x + 5 = 21. Solve it on the balance.', 'Annas mīklā ir 4x + 5 = 21. Atrisini to uz svariem.', 'В головоломке Анны 4x + 5 = 21. Реши её на весах.'))),
      equation(2, 3, -5, 16, W('Which x makes 3x − 5 = 16 true?', 'Ar kuru x vienādība 3x − 5 = 16 ir patiesa?', 'При каком x равенство 3x − 5 = 16 верно?'), { respond: 'judge' }),
      equation(2, 3, 4, 25, W('Max has 3 equal bags and 4 loose coins, 25 coins in all. How many are in one bag?', 'Maksam ir 3 vienādi maisiņi un 4 atsevišķas monētas, pavisam 25 monētas. Cik ir vienā maisiņā?', 'У Макса 3 одинаковых мешочка и 4 монеты отдельно, всего 25 монет. Сколько монет в мешочке?'), { review: BACK, respond: 'choose' }),
      equation(2, 4, 6, 38, W('Max sets 4x + 6 = 38 on the scales. Get x alone to find it.', 'Makss uz svariem saliek 4x + 6 = 38. Atstāj x vienu, lai to atrastu.', 'Макс выкладывает на весах 4x + 6 = 38. Оставь на весах только x, чтобы его найти.')),
      equation(2, 4, -5, 23, solve('4x − 5 = 23'), { respond: 'judge' }),
      equation(2, 4, -6, 30, W('Anna must find x in 4x − 6 = 30. Get x alone on the balance.', 'Annai jāatrod x vienādojumā 4x − 6 = 30. Atstāj x vienu uz svariem.', 'Анне нужно найти x в уравнении 4x − 6 = 30. Оставь на весах только x.')),
      equation(2, 3, 5, 38, W('Anna multiplies a number by 3, adds 5 and gets 38. Solve 3x + 5 = 38.', 'Anna skaitli reizina ar 3, pieskaita 5 un iegūst 38. Atrisini 3x + 5 = 38.', 'Анна умножила число на 3, прибавила 5 и получила 38. Реши 3x + 5 = 38.'), { respond: 'write' }),
    ],
  },
  [ESTIMATE]: {
    title: W('Estimating and checking', 'Novērtēšana un pārbaude', 'Оценка и проверка'),
    description: W('Round numbers to estimate an answer and spot results that cannot be right.', 'Noapaļo skaitļus, novērtē atbildi un pamani rezultātus, kas nevar būt pareizi.', 'Округляй числа, оценивай ответ и замечай результаты, которые не могут быть верными.'),
    hint: W('Round each number to a convenient value and calculate with those. Use the estimate to judge the exact answer.', 'Noapaļo katru skaitli līdz ērtam un rēķini ar tiem. Izmanto novērtējumu, lai spriestu par precīzo atbildi.', 'Округли каждое число до удобного и посчитай с ними. По оценке суди о точном ответе.'),
    hints: { fix_mistake: W('Round each number and work out a quick estimate. The right answer must be close to it, so check each answer against it.', 'Noapaļo katru skaitli un aprēķini ātru novērtējumu. Pareizajai atbildei jābūt tuvu tam, tāpēc pārbaudi katru atbildi ar to.', 'Округли каждое число и быстро оцени результат. Верный ответ должен быть близок к оценке, поэтому сверь с ней каждый ответ.') },
    puzzles: () => [
      mc(1, solve('x + 29 = 80'), [51, 109, 61], takeFromBoth(29, '80 − 29 = 51'), { review: ONE }),
      estimate(1, '48 + 33', [80, 90, 70], W('Anna walks 48 m and then 33 m. Round the total distance to the nearest ten.', 'Anna noiet 48 m un tad 33 m. Noapaļo kopējo attālumu līdz desmitiem.', 'Анна проходит 48 м, потом 33 м. Округли всё расстояние до десятков.'), rounded(48, 33, 80)),
      compare(2, '49 × 21', '1000', estimateFirst, W('The estimate is 50 × 20 = 1000, and the exact value 49 × 21 = 1029 is a little more.', 'Novērtējums ir 50 × 20 = 1000, bet precīzā vērtība 49 × 21 = 1029 ir mazliet lielāka.', 'Оценка равна 50 × 20 = 1000, а точное значение 49 × 21 = 1029 немного больше.')),
      claim(2, '396 + 507 > 1000', false, W('Max’s family drives 396 km and then 507 km. Is that more than 1000 km?', 'Maksa ģimene nobrauc 396 km un tad vēl 507 km. Vai tas ir vairāk par 1000 km?', 'Семья Макса проезжает 396 км, потом ещё 507 км. Это больше 1000 км?'),
        W('The sum is close to 400 + 500 = 900, and exactly 396 + 507 = 903.', 'Summa ir tuvu 400 + 500 = 900, un precīzi 396 + 507 = 903.', 'Сумма близка к 400 + 500 = 900, а точно 396 + 507 = 903.')),
      estimate(3, '387 + 556', [940, 950, 930], W('Anna scores 387 points, then 556. Round the total to the nearest ten.', 'Anna iegūst 387 punktus un tad vēl 556. Noapaļo summu līdz desmitiem.', 'Анна набирает 387 очков, потом ещё 556. Округли сумму до десятков.'), rounded(387, 556, 940)),
      fix(3, '702 − 298 = 504', ['702 − 298 = 404', '702 − 298 = 414', '702 − 298 = 394'], W('An estimate shows that Minka’s answer to 702 − 298 is wrong. Which line is correct?', 'Novērtējums rāda, ka Minkas atbilde izteiksmei 702 − 298 ir aplama. Kura rinda ir pareiza?', 'Оценка показывает, что Минка неверно вычислила 702 − 298. Какая строка верна?'),
        W('The answer must be near 700 − 300 = 400, and exactly 702 − 298 = 404.', 'Atbildei jābūt tuvu 700 − 300 = 400, un precīzi 702 − 298 = 404.', 'Ответ должен быть около 700 − 300 = 400, а точно 702 − 298 = 404.')),
      mc(3, W('Anna wants a quick estimate of 897 + 1204. Which number is closest?', 'Anna grib ātri novērtēt 897 + 1204. Kurš skaitlis ir vistuvāk?', 'Анне нужна быстрая оценка суммы 897 + 1204. Какое число ближе всего?'), [2100, 1900, 2300],
        W('Round both numbers first. 900 + 1200 = 2100.', 'Vispirms noapaļo abus skaitļus. 900 + 1200 = 2100.', 'Сначала округли оба числа. 900 + 1200 = 2100.')),
      mc(3, W('Max counts 612 packs of 49 cards in a shop. Which estimate of the total is best?', 'Makss veikalā skaita 612 paciņas pa 49 kartītēm. Kurš kopskaita novērtējums ir labākais?', 'Макс считает в магазине 612 пачек по 49 карточек. Какая оценка общего числа самая точная?'), [30000, 3000, 300000], W('Round to convenient factors. 600 × 50 = 30000.', 'Noapaļo līdz ērtiem reizinātājiem. 600 × 50 = 30000.', 'Округли множители до удобных. 600 × 50 = 30000.')),
      compare(2, '62 × 31', '1800', W('Which side is greater? Estimate before you calculate.', 'Kura puse ir lielāka? Pirms rēķini, novērtē.', 'Какая сторона больше? Сначала прикинь, потом считай.'), W('The estimate is 60 × 30 = 1800, and both factors were rounded down, so 62 × 31 is more.', 'Novērtējums ir 60 × 30 = 1800, un abi reizinātāji noapaļoti uz leju, tāpēc 62 × 31 ir vairāk.', 'Оценка равна 60 × 30 = 1800, а оба множителя округлены вниз, поэтому 62 × 31 больше.')),
      mc(2, solve('3x + 8 = 35'), [9, 27, 14], first('35 − 8 = 27', '27 ÷ 3 = 9'), { review: TWO }),
    ],
  },
  [SMART]: {
    title: W('Smart calculation strategies', 'Gudri rēķināšanas paņēmieni', 'Удобные способы счёта'),
    description: W('Split or round factors so that a calculation can be done mentally.', 'Sadali vai noapaļo reizinātājus, lai varētu rēķināt galvā.', 'Разбивай или округляй множители, чтобы считать в уме.'),
    hint: W('Split a number or round it to a nearby ten or hundred. Work with the easier numbers, then adjust the result.', 'Sadali skaitli vai noapaļo to līdz tuvākajam desmitam vai simtam. Rēķini ar ērtākiem skaitļiem un tad pielāgo rezultātu.', 'Разбей число или округли его до ближайшего десятка или сотни. Посчитай с удобными числами, а потом поправь результат.'),
    hints: { fix_mistake: W('Redo the shortcut yourself. When you round up, the extra must be taken off again. When you round down, add it back.', 'Pats pārrēķini īso ceļu. Ja noapaļo uz augšu, lieko daļu vajag atņemt atpakaļ. Ja noapaļo uz leju, to pieskaita klāt.', 'Сам пересчитай быстрый способ. Если округлил вверх, лишнее нужно вычесть обратно. Если округлил вниз, это нужно добавить.'), target_build: W('Write the awkward number as a round number plus or minus a little, such as 99 = 100 − 1. Build the new line from those pieces.', 'Pārraksti neērto skaitli kā apaļu skaitli plus vai mīnus nedaudz, piemēram, 99 = 100 − 1. No šīm daļām izveido jauno rindu.', 'Запиши неудобное число как круглое плюс или минус немного, например 99 = 100 − 1. Из этих частей собери новую строку.') },
    puzzles: () => [
      mc(1, bestEstimate('41 × 19'), [800, 80, 8000], W('Round to convenient factors. 40 × 20 = 800.', 'Noapaļo līdz ērtiem reizinātājiem. 40 × 20 = 800.', 'Округли множители до удобных. 40 × 20 = 800.'), { review: ESTIMATE }),
      mc(1, W('Anna works out 6 × 98 as 6 × 100 − 6 × 2. What is the result?', 'Anna 6 × 98 rēķina kā 6 × 100 − 6 × 2. Kāds ir rezultāts?', 'Анна считает 6 × 98 как 6 × 100 − 6 × 2. Какой получится результат?'), [588, 598, 612],
        W('The two parts are 6 × 100 = 600 and 6 × 2 = 12, and 600 − 12 = 588.', 'Abas daļas ir 6 × 100 = 600 un 6 × 2 = 12, un 600 − 12 = 588.', 'Две части: 6 × 100 = 600 и 6 × 2 = 12, а 600 − 12 = 588.')),
      claim(2, '7 × 99 = 700 − 7', true, W('Max says 7 × 99 equals 700 − 7. Is Max right?', 'Makss saka, ka 7 × 99 ir tikpat, cik 700 − 7. Vai Maksam ir taisnība?', 'Макс говорит, что 7 × 99 равно 700 − 7. Макс прав?'), W('99 is one less than 100, so seven of them are 700 − 7 = 693.', '99 ir par vienu mazāk nekā 100, tāpēc septiņi tādi ir 700 − 7 = 693.', '99 на единицу меньше 100, поэтому семь таких чисел дают 700 − 7 = 693.')),
      build(2, [7, 100, 7, 2], ['×', '-', '×'], 686, W('Use 7, 100, 7 and 2 to write 7 × 98 = 686 another way.', 'Izmanto 7, 100, 7 un 2, lai 7 × 98 = 686 pierakstītu citā veidā.', 'С помощью 7, 100, 7 и 2 запиши 7 × 98 = 686 по-другому.'),
        W('98 is 100 less 2, so 7 × 100 = 700, 7 × 2 = 14 and 700 − 14 = 686.', '98 ir 100 bez 2, tāpēc 7 × 100 = 700, 7 × 2 = 14 un 700 − 14 = 686.', '98 равно 100 без 2, поэтому 7 × 100 = 700, 7 × 2 = 14 и 700 − 14 = 686.')),
      mc(3, W('Max cycles 398 m to the pool, then 256 m home. Work out the total by using 400.', 'Makss ar velosipēdu nobrauc 398 m līdz baseinam un tad 256 m uz mājām. Aprēķini kopējo attālumu, izmantojot 400.', 'Макс едет на велосипеде 398 м до бассейна, потом 256 м домой. Найди весь путь с помощью числа 400.'), [654, 658, 652],
        W('Using 400 adds 2 too many. 400 + 256 = 656, then 656 − 2 = 654.', 'Lietojot 400, pieskaita par 2 vairāk. 400 + 256 = 656, tad 656 − 2 = 654.', 'С числом 400 прибавляют на 2 больше. 400 + 256 = 656, затем 656 − 2 = 654.')),
      fix(3, '400 − 8 = 382', ['400 − 8 = 392', '400 − 8 = 408', '400 − 8 = 390'], W('Minka worked out 8 × 49 as 400 − 8 and slipped. Which line is correct?', 'Minka 8 × 49 rēķināja kā 400 − 8 un kļūdījās. Kura rinda ir pareiza?', 'Минка вычисляла 8 × 49 как 400 − 8 и ошиблась. Какая строка верна?'),
        W('Taking 8 from 400 leaves 392. 400 − 8 = 392.', 'No 400 atņemot 8, paliek 392. 400 − 8 = 392.', 'Если из 400 вычесть 8, останется 392. 400 − 8 = 392.')),
      build(3, [6, 200, 6, 3], ['×', '-', '×'], 1182, W('Use 6, 200, 6 and 3 to write 6 × 197 = 1182 another way.', 'Izmanto 6, 200, 6 un 3, lai 6 × 197 = 1182 pierakstītu citā veidā.', 'С помощью 6, 200, 6 и 3 запиши 6 × 197 = 1182 по-другому.'),
        W('197 is 200 less 3, so 6 × 200 = 1200, 6 × 3 = 18 and 1200 − 18 = 1182.', '197 ir 200 bez 3, tāpēc 6 × 200 = 1200, 6 × 3 = 18 un 1200 − 18 = 1182.', '197 равно 200 без 3, поэтому 6 × 200 = 1200, 6 × 3 = 18 и 1200 − 18 = 1182.')),
      mc(3, workOut('5 × 468 × 2'), [4680, 2350, 46800], W('Pair the convenient factors: 5 × 2 = 10, then 468 × 10 = 4680.', 'Sagrupē ērtos reizinātājus: 5 × 2 = 10, tad 468 × 10 = 4680.', 'Сгруппируй удобные множители: 5 × 2 = 10, затем 468 × 10 = 4680.')),
      compare(2, '99 × 51', '5000', W('Use a round number first. Which side is bigger?', 'Vispirms izmanto apaļu skaitli. Kura puse ir lielāka?', 'Сначала возьми круглое число. Какая сторона больше?'), W('99 is one less than 100, so the product is 100 × 51 − 51 = 5049.', '99 ir par vienu mazāk nekā 100, tāpēc reizinājums ir 100 × 51 − 51 = 5049.', '99 на единицу меньше 100, поэтому произведение равно 100 × 51 − 51 = 5049.')),
      bal(2, '? + 199', 465, [266, 664, 264], W('Anna adds 199 to a number and gets 465. What is the number?', 'Anna skaitlim pieskaita 199 un iegūst 465. Kāds ir šis skaitlis?', 'Анна прибавляет к числу 199 и получает 465. Что это за число?'), W('Subtract 200 and give 1 back. 465 − 200 = 265, then 265 + 1 = 266.', 'Atņem 200 un 1 pieskaiti atpakaļ. 465 − 200 = 265, tad 265 + 1 = 266.', 'Вычти 200 и верни 1. 465 − 200 = 265, затем 265 + 1 = 266.'), { respond: 'write' }),
    ],
  },
  [ROUTES]: {
    title: W('Routes and targets', 'Ceļi un mērķi', 'Маршруты и цели'),
    description: W('Choose operations and routes that reach a target value exactly.', 'Izvēlies darbības un ceļus, kas precīzi ved līdz mērķa skaitlim.', 'Выбирай действия и маршруты, которые точно приводят к нужному числу.'),
    hint: W('Work backwards from the target with inverse operations, or test a route forwards and compare the result.', 'Rēķini atpakaļ no mērķa ar pretējām darbībām vai pārbaudi ceļu uz priekšu un salīdzini rezultātu.', 'Считай от цели назад обратными действиями или проверь путь вперёд и сравни результат.'),
    hints: { multiple_choice: W('Run each route from the start, one step at a time, and see which one ends on the target.', 'Izej katru ceļu no sākuma, pa vienam solim, un paskaties, kurš beidzas pie mērķa.', 'Пройди каждый маршрут от начала, шаг за шагом, и посмотри, какой приводит к цели.'), target_build: W('Try signs between the numbers. Multiply and divide before you add or subtract, then compare the result with the target.', 'Izmēģini zīmes starp skaitļiem. Reizini un dali pirms saskaitīšanas un atņemšanas, tad salīdzini rezultātu ar mērķi.', 'Попробуй знаки между числами. Умножение и деление идут раньше сложения и вычитания. Потом сравни результат с целью.') },
    puzzles: () => [
      mc(1, W('Anna buys 5 stickers at 99 cents each. What do they cost in cents?', 'Anna nopērk 5 uzlīmes pa 99 centiem. Cik centu tās maksā?', 'Анна покупает 5 наклеек по 99 центов. Сколько центов они стоят?'), [495, 504, 599], W('Five lots of 99 are five hundreds less 5. 5 × 100 − 5 = 495.', 'Piecas reizes pa 99 ir pieci simti bez 5. 5 × 100 − 5 = 495.', 'Пять раз по 99 это пять сотен без 5. 5 × 100 − 5 = 495.'), { review: SMART }),
      build(1, [36, 8], ['×'], 288, oneSign(36, 8, 288), W('The target is far larger than both numbers, so multiply. 36 × 8 = 288.', 'Mērķis ir daudz lielāks par abiem skaitļiem, tāpēc jāreizina. 36 × 8 = 288.', 'Цель намного больше обоих чисел, поэтому умножай. 36 × 8 = 288.')),
      path(2, 144, [['÷', 6], ['+', 29]], 53, W('Max starts a game with 144 points and wants exactly 53. Choose two signs.', 'Makss sāk spēli ar 144 punktiem un grib tieši 53. Izvēlies divas zīmes.', 'Макс начинает игру со 144 очками и хочет получить ровно 53. Выбери два знака.'), first('144 ÷ 6 = 24', '24 + 29 = 53')),
      build(2, [15, 12, 96], ['×', '-'], 84, signsBetween([15, 12, 96], 84), first('15 × 12 = 180', '180 − 96 = 84')),
      path(3, 90, [['×', 3], ['-', 68], ['+', 15]], 217, W('Start at 90. Choose three signs to reach 217.', 'Sāc ar 90. Izvēlies trīs zīmes, lai iegūtu 217.', 'Начни с 90. Выбери три знака, чтобы получить 217.'), W('90 × 3 = 270, then 270 − 68 = 202 and 202 + 15 = 217.', '90 × 3 = 270, tad 270 − 68 = 202 un 202 + 15 = 217.', '90 × 3 = 270, затем 270 − 68 = 202 и 202 + 15 = 217.')),
      mc(3, W('Max starts with 200 points. Which route ends at 80?', 'Makss sāk ar 200 punktiem. Kurš ceļš beidzas ar 80?', 'У Макса на старте 200 очков. Какой путь приводит к 80?'),
        [W('÷ 5, then × 2', '÷ 5, tad × 2', '÷ 5, затем × 2'), W('÷ 4, then + 40', '÷ 4, tad + 40', '÷ 4, затем + 40'), W('× 2, then − 300', '× 2, tad − 300', '× 2, затем − 300')],
        W('The first route works: 200 ÷ 5 = 40, then 40 × 2 = 80.', 'Der pirmais ceļš: 200 ÷ 5 = 40, tad 40 × 2 = 80.', 'Подходит первый путь: 200 ÷ 5 = 40, затем 40 × 2 = 80.')),
      build(3, [180, 4, 13, 19], ['÷', '+', '-'], 39, signsBetween([180, 4, 13, 19], 39), W('180 ÷ 4 = 45, then 45 + 13 = 58 and 58 − 19 = 39.', '180 ÷ 4 = 45, tad 45 + 13 = 58 un 58 − 19 = 39.', '180 ÷ 4 = 45, затем 45 + 13 = 58 и 58 − 19 = 39.')),
      route(3, 12, [['×', 5], ['+', 18], ['+', 25], ['×', 3], ['-', 14]], 166, W('Start at 12. Make exactly 3 moves to the exit and finish with 166.', 'Sāc ar 12. Ar tieši 3 gājieniem nonāc līdz izejai, kurā ir 166.', 'Начни с 12. Ровно за 3 хода дойди до выхода и получи 166.'),
        W('Go right, down, then right. 12 × 5 = 60, then 60 × 3 = 180 and 180 − 14 = 166.', 'Ej pa labi, uz leju un tad pa labi. 12 × 5 = 60, tad 60 × 3 = 180 un 180 − 14 = 166.', 'Иди вправо, вниз, затем вправо. 12 × 5 = 60, затем 60 × 3 = 180 и 180 − 14 = 166.')),
      claim(2, '5 × 198 = 1000 − 5', false, W('Anna says 5 × 198 equals 1000 − 5. Is Anna right?', 'Anna saka, ka 5 × 198 ir tikpat, cik 1000 − 5. Vai Annai ir taisnība?', 'Анна говорит, что 5 × 198 равно 1000 − 5. Анна права?'), W('198 is 2 less than 200, so five of them are 1000 − 10 = 990.', '198 ir par 2 mazāk nekā 200, tāpēc pieci tādi ir 1000 − 10 = 990.', '198 на 2 меньше 200, поэтому пять таких чисел дают 1000 − 10 = 990.'), { review: SMART }),
      compare(3, '25 × 8 + 5', '15 × 16 − 40', greater, results('25 × 8 + 5', 205, '15 × 16 − 40', 200)),
    ],
  },
  [STORIES]: {
    title: W('Multi-step problems', 'Uzdevumi vairākos soļos', 'Задачи в несколько действий'),
    description: W('Break a word problem into calculations and carry them out in the right order.', 'Sadali teksta uzdevumu atsevišķos aprēķinos un veic tos pareizā secībā.', 'Разбивай задачу на отдельные вычисления и выполняй их в правильном порядке.'),
    hint: W('Decide what the question asks for and which amount you need first. Calculate one step at a time.', 'Noskaidro, kas tiek prasīts un kurš lielums vajadzīgs vispirms. Rēķini pa vienam solim.', 'Определи, что спрашивают и какая величина нужна сначала. Считай по одному действию.'),
    puzzles: () => [
      build(1, [60, 5], ['÷'], 12, oneSign(60, 5, 12), W('The target is smaller than 60, and sharing by 5 gives it. 60 ÷ 5 = 12.', 'Mērķis ir mazāks par 60, un to iegūst, dalot ar 5. 60 ÷ 5 = 12.', 'Цель меньше 60, и она получается делением на 5. 60 ÷ 5 = 12.'), { review: ROUTES }),
      mc(2, W('Anna’s school orders 8 boxes of 24 pens and hands out 75 pens. How many pens remain?', 'Annas skola pasūta 8 kastes pa 24 pildspalvām un izdala 75 pildspalvas. Cik pildspalvu paliek?', 'Школа Анны заказывает 8 коробок по 24 ручки и раздаёт 75 ручек. Сколько ручек остаётся?'), [117, 267, 99],
        W('The boxes hold 8 × 24 = 192 pens, and 192 − 75 = 117.', 'Kastēs ir 8 × 24 = 192 pildspalvas, un 192 − 75 = 117.', 'В коробках 8 × 24 = 192 ручки, а 192 − 75 = 117.'), { rep: 'model', helpTemplate: 'multiply_subtract' }),
      mc(2, W('Anna buys 3 tickets at 14 euros each and pays with 100 euros. How much change does Anna get?', 'Anna nopērk 3 biļetes pa 14 eiro un samaksā ar 100 eiro. Cik eiro viņa saņem atpakaļ?', 'Анна покупает 3 билета по 14 евро и платит 100 евро. Сколько сдачи получит Анна?'), [58, 86, 42],
        W('The tickets cost 3 × 14 = 42 euros, and 100 − 42 = 58.', 'Biļetes maksā 3 × 14 = 42 eiro, un 100 − 42 = 58.', 'Билеты стоят 3 × 14 = 42 евро, а 100 − 42 = 58.'), { rep: 'model', helpTemplate: 'multiply_subtract' }),
      path(2, 12, [['×', 15], ['-', 94]], 86, W('Max bakes 12 trays of 15 rolls and sells 94. Choose the signs that find how many rolls are left.', 'Makss izcep 12 cepešpannas pa 15 maizītēm un pārdod 94. Izvēlies zīmes, lai uzzinātu, cik maizīšu paliek.', 'Макс печёт 12 противней по 15 булочек и продаёт 94. Выбери знаки, чтобы узнать, сколько булочек осталось.'),
        first('12 × 15 = 180', '180 − 94 = 86')),
      mc(3, W('Max’s hiking club collects 15 euros from each of 26 members and buys 3 tents at 125 euros each. How much money is left?', 'Maksa pārgājienu klubs savāc pa 15 eiro no 26 biedriem un nopērk 3 teltis pa 125 eiro. Cik naudas paliek?', 'Туристический клуб Макса собирает по 15 евро с 26 участников и покупает 3 палатки по 125 евро. Сколько денег остаётся?'), [15, 265, 140],
        W('The club collects 26 × 15 = 390 euros and pays 3 × 125 = 375, so 390 − 375 = 15.', 'Klubs savāc 26 × 15 = 390 eiro un samaksā 3 × 125 = 375, tātad 390 − 375 = 15.', 'Клуб собирает 26 × 15 = 390 евро и платит 3 × 125 = 375, значит, 390 − 375 = 15.'), { rep: 'model', helpTemplate: 'multiply_subtract' }),
      build(3, [240, 6, 18], ['÷', '+'], 58, W('Anna packs 240 apples equally into 6 crates, then adds 18 to one crate. Place signs to make 58.', 'Anna sadala 240 ābolus vienādi 6 kastēs un tad vienā kastē pieliek vēl 18. Ievieto zīmes, lai iegūtu 58.', 'Анна раскладывает 240 яблок поровну в 6 ящиков, а потом в один добавляет 18. Поставь знаки, чтобы получить 58.'),
        W('Each crate first holds 240 ÷ 6 = 40 apples, then 40 + 18 = 58.', 'Katrā kastē vispirms ir 240 ÷ 6 = 40 āboli, tad 40 + 18 = 58.', 'Сначала в ящике 240 ÷ 6 = 40 яблок, затем 40 + 18 = 58.'), model),
      mc(3, W('At Anna’s school play, the hall has 12 rows of 18 seats and 5 rows of 24 seats. 197 seats are taken. How many are free?', 'Annas skolas izrādē zālē ir 12 rindas pa 18 vietām un 5 rindas pa 24 vietām. Aizņemtas ir 197 vietas. Cik vietu ir brīvas?', 'На школьном спектакле Анны в зале 12 рядов по 18 мест и 5 рядов по 24 места. Занято 197 мест. Сколько мест свободно?'), [139, 336, 19],
        W('The rows hold 12 × 18 = 216 and 5 × 24 = 120 seats, 336 in all, and 336 − 197 = 139.', 'Rindās ir 12 × 18 = 216 un 5 × 24 = 120, kopā 336 vietas, un 336 − 197 = 139.', 'В рядах 12 × 18 = 216 и 5 × 24 = 120, всего 336 мест, а 336 − 197 = 139.'), model),
      mc(3, W('A book has 250 pages. Max reads 18 pages a day for 6 days, then reads the rest equally over 2 days. How many pages a day is that?', 'Grāmatā ir 250 lappuses. Makss 6 dienas lasa pa 18 lappusēm un atlikumu vienādi sadala 2 dienām. Cik lappušu dienā tas ir?', 'В книге 250 страниц. Макс 6 дней читает по 18 страниц, а остаток делит поровну на 2 дня. Сколько страниц в день это будет?'), [71, 142, 179],
        W('After 6 × 18 = 108 pages there are 250 − 108 = 142 left, and 142 ÷ 2 = 71.', 'Pēc 6 × 18 = 108 lappusēm paliek 250 − 108 = 142, un 142 ÷ 2 = 71.', 'После 6 × 18 = 108 страниц остаётся 250 − 108 = 142, а 142 ÷ 2 = 71.'), model),
      path(2, 300, [['÷', 4], ['-', 28]], 47, startAt(300, 2, 47), first('300 ÷ 4 = 75', '75 − 28 = 47'), { review: ROUTES }),
      compare(2, '3 × 250 − 80', '5 × 130', greater, results('3 × 250 − 80', 670, '5 × 130', 650)),
    ],
  },
  [`${H}explore-10`]: {
    title: W('Find and fix mistakes', 'Atrodi un izlabo kļūdas', 'Найди и исправь ошибку'),
    description: W('Check worked solutions, find the faulty step and correct it.', 'Pārbaudi atrisinājumus, atrodi kļūdaino soli un izlabo to.', 'Проверяй решения, находи неверный шаг и исправляй его.'),
    hint: W('Check each step against the rule for that operation. Redo the first step that does not follow.', 'Pārbaudi katru soli pēc attiecīgās darbības likuma. Pārrēķini pirmo soli, kas neatbilst.', 'Проверь каждый шаг по правилу этого действия. Пересчитай первый шаг, который не сходится.'),
    puzzles: () => [
      mc(1, W('Anna helps at the farm shop. It sells 7 boxes of 12 eggs and 9 loose eggs. How many eggs is that?', 'Anna palīdz saimniecības veikalā. Tas pārdod 7 kastes pa 12 olām un vēl 9 atsevišķas olas. Cik tas ir olu?', 'Анна помогает в фермерской лавке. Там продают 7 коробок по 12 яиц и ещё 9 яиц поштучно. Сколько это яиц?'), [93, 147, 75],
        W('The boxes hold 7 × 12 = 84 eggs, and 84 + 9 = 93.', 'Kastēs ir 7 × 12 = 84 olas, un 84 + 9 = 93.', 'В коробках 7 × 12 = 84 яйца, а 84 + 9 = 93.'), { rep: 'model', review: STORIES }),
      fix(1, '6 × 5 = 35', ['6 × 5 = 30', '6 × 5 = 11', '6 × 5 = 25'], W('Minka worked out 40 − 6 × 5, and her first line is wrong. Which line is correct?', 'Minka rēķināja 40 − 6 × 5 un pirmajā rindā kļūdījās. Kura rinda ir pareiza?', 'Минка вычисляла 40 − 6 × 5 и в первой строке ошиблась. Какая строка верна?'),
        W('Six lots of 5 make 30. 6 × 5 = 30.', 'Sešas reizes pa 5 ir 30. 6 × 5 = 30.', 'Шесть раз по 5 будет 30. 6 × 5 = 30.')),
      claim(2, '45 ÷ 5 = 63 − 56', false, equal('45 ÷ 5', '63 − 56'), W('The left side is 45 ÷ 5 = 9, but the right side is 63 − 56 = 7.', 'Kreisā puse ir 45 ÷ 5 = 9, bet labā puse ir 63 − 56 = 7.', 'Слева 45 ÷ 5 = 9, а справа 63 − 56 = 7.')),
      mc(2, W('Max wrote 8 + 7 × 6 = 90. What is the correct value?', 'Makss uzrakstīja 8 + 7 × 6 = 90. Kāda ir pareizā vērtība?', 'Макс записал 8 + 7 × 6 = 90. Какое значение верно?'), [50, 62, 48],
        W('Multiplication comes before addition: 7 × 6 = 42, then 8 + 42 = 50.', 'Reizināšana ir pirms saskaitīšanas: 7 × 6 = 42, tad 8 + 42 = 50.', 'Умножение выполняют раньше сложения: 7 × 6 = 42, затем 8 + 42 = 50.')),
      mc(3, W('Anna solved 4x − 9 = 71 and got x = 18. What is the correct value of x?', 'Anna atrisināja 4x − 9 = 71 un ieguva x = 18. Kāda ir pareizā x vērtība?', 'Анна решила 4x − 9 = 71 и получила x = 18. Чему x равен на самом деле?'), [20, 15, 16],
        W('Add 9 to both sides first: 71 + 9 = 80, then 80 ÷ 4 = 20.', 'Vispirms abās pusēs pieskaiti 9: 71 + 9 = 80, tad 80 ÷ 4 = 20.', 'Сначала прибавь 9 к обеим частям: 71 + 9 = 80, затем 80 ÷ 4 = 20.')),
      fix(3, '489 + 318 = 707', ['489 + 318 = 807', '489 + 318 = 797', '489 + 318 = 817'], W('An estimate shows that Minka added 489 and 318 wrongly. Which line is correct?', 'Novērtējums rāda, ka Minka 489 un 318 saskaitīja nepareizi. Kura rinda ir pareiza?', 'Оценка показывает, что Минка неверно сложила 489 и 318. Какая строка верна?'),
        W('The sum is near 500 + 300 = 800, and exactly 489 + 318 = 807.', 'Summa ir tuvu 500 + 300 = 800, un precīzi 489 + 318 = 807.', 'Сумма близка к 500 + 300 = 800, а точно 489 + 318 = 807.')),
      mc(3, W('Max wrote 6 × 298 = 1818. What is the correct value?', 'Makss uzrakstīja 6 × 298 = 1818. Kāda ir pareizā vērtība?', 'Макс записал 6 × 298 = 1818. Какое значение верно?'), [1788, 1812, 1798],
        W('298 is 2 less than 300, so 6 × 300 = 1800, 6 × 2 = 12 and 1800 − 12 = 1788.', '298 ir par 2 mazāk nekā 300, tāpēc 6 × 300 = 1800, 6 × 2 = 12 un 1800 − 12 = 1788.', '298 на 2 меньше 300, поэтому 6 × 300 = 1800, 6 × 2 = 12 и 1800 − 12 = 1788.')),
      fix(3, '120 − 91 = 39', ['120 − 91 = 29', '120 − 91 = 31', '120 − 91 = 21'], lastLine('anna', '120 − (3² + 4) × 7'),
        W('The bracket gives 13 and 13 × 7 = 91. The last line is then 120 − 91 = 29.', 'Iekavās ir 13, un 13 × 7 = 91. Tad pēdējā rinda ir 120 − 91 = 29.', 'В скобках 13, а 13 × 7 = 91. Тогда последняя строка: 120 − 91 = 29.')),
      bal(1, '? × 9', 117, [13, 108, 126], solve('9x = 117'), W('Divide both sides by 9. 117 ÷ 9 = 13.', 'Abas puses izdali ar 9. 117 ÷ 9 = 13.', 'Раздели обе части на 9. 117 ÷ 9 = 13.'), { review: ONE, respond: 'write' }),
      compare(2, '16 × 11', '13 × 13', greater, results('16 × 11', 176, '13 × 13', 169), { review: SMART }),
    ],
  },
};
