import { W, HINT, countAll, oneMoreBall, oneLessShell, oneAfter, oneLess, climb, order, orderUpTo, trays, bigger, howMore, fewer, equalCounts,
  claim, pickExtreme, between, gap, sort, tenShells, tenAnd, splitTeen, tensOnes, hop, stepsFrom, twoHops, slip } from './numbers-makers.mjs';

/**
 * Easy numbers, ages 5–7: ten lessons, one idea each. Numbers stay within 10, then 15, then 20, and reach 100 only when
 * the tens are compared. Slot order: four practice puzzles, the challenge, three in the last group, two path extras.
 */
const small = 'easy-numbers-small', tens = 'easy-numbers-tens';
const explore = n => `easy-numbers-explore-${n}`;
const R = (lessonId, spec) => ({ ...spec, review: lessonId });
const lesson = (title, description, challengeTitle, challengeDescription, puzzles) =>
  ({ title, description, challenge: { title: challengeTitle, description: challengeDescription }, puzzles });

export const EASY_NUMBERS = {
  [small]: lesson(
    W('Count and put in order', 'Skaiti un sakārto', 'Считай и расставляй'),
    W('Count the cat’s toys and line up numbers to 10.', 'Skaiti kaķa mantas un sakārto skaitļus līdz 10.', 'Считай игрушки кота и расставляй числа до 10.'),
    W('Number block race', 'Klucīšu sacīkstes', 'Гонка кубиков'),
    W('Put the blocks in order before the time is up.', 'Sakārto klucīšus, pirms beidzas laiks.', 'Расставь кубики, пока не вышло время.'),
    [countAll('ball', 2, 1), countAll('mouse', 3, 2), hop(4, 2, { max: 10 }), order([3, 1, 2], 'boxes'),
      order([6, 10, 3, 8, 1], 'blocks'),
      pickExtreme('smallest', [7, 5, 9]), order([5, 8, 6, 10], 'doors'), pickExtreme('biggest', [8, 10, 6]),
      hop(5, 3, { max: 10 }), order([4, 1, 5, 3], 'cards')]),
  [tens]: lesson(
    W('More, fewer, the same', 'Vairāk, mazāk, vienādi', 'Больше, меньше, поровну'),
    W('Match things in pairs to see who has more.', 'Saliec lietas pa pāriem un redzi, kam ir vairāk.', 'Составляй пары и узнавай, у кого больше.'),
    W('Quick eyes', 'Asa acs', 'Зоркий глаз'),
    W('Find who has fewer before time runs out.', 'Atrodi, kam ir mazāk, pirms beidzas laiks.', 'Узнай, у кого меньше, пока есть время.'),
    [R(small, countAll('shell', 4, 3)), trays('mouse', 5, 2), howMore('star', 5, 3), equalCounts('book', 6, 6),
      fewer('ball', 7, 9),
      bigger(8, 6, 'door'), equalCounts('leaf', 7, 9), fewer('coin', 10, 8),
      R(small, order([6, 2, 9, 5], 'blocks')), R(small, countAll('ball', 5, 4))]),
  [explore(3)]: lesson(
    W('One more, one less', 'Par vienu vairāk vai mazāk', 'На один больше и меньше'),
    W('Step one number up or down.', 'Paej vienu skaitli uz priekšu vai atpakaļ.', 'Шагай на одно число вперёд или назад.'),
    W('One step sprint', 'Viena soļa skrējiens', 'Рывок на один шаг'),
    W('Find the number one step back in good time.', 'Ātri atrodi skaitli vienu soli atpakaļ.', 'Быстро найди число на шаг назад.'),
    [R(tens, trays('star', 7, 6, 'wants')), oneMoreBall(6), oneLessShell(8), hop(8, 1, { max: 12 }),
      oneLess(11),
      hop(10, -1, { max: 12 }), claim('9 + 1 = 11', 'true', HINT.check), oneAfter(10),
      R(tens, bigger(11, 9, 'score')), R(tens, howMore('ball', 9, 6))]),
  [explore(4)]: lesson(
    W('Between two numbers', 'Starp diviem skaitļiem', 'Между двумя числами'),
    W('Find the number hiding in the middle.', 'Atrodi skaitli, kas paslēpies pa vidu.', 'Найди число, которое спряталось посередине.'),
    W('Hide and seek', 'Paslēpes', 'Прятки'),
    W('Find the hidden number before time is up.', 'Atrodi paslēpto skaitli, pirms beidzas laiks.', 'Найди спрятанное число, пока есть время.'),
    [R(explore(3), hop(9, 1, { max: 15 })), order([8, 6, 7], 'blocks'), between(4, 6, 5, [7, 3]), gap([7, 8, '?', 10]),
      between(9, 13, 11, [8, 14]),
      order([13, 11, 12], 'boxes'), gap([11, '?', 13, 14], 'steps'), order([14, 12, 13, 11], 'cards'),
      R(explore(3), hop(13, 1, { max: 15 })), R(explore(3), claim('11 − 1 = 10', 'true', HINT.check))]),
  [explore(5)]: lesson(
    W('Order up to 20', 'Secība līdz 20', 'Порядок до 20'),
    W('Line up bigger numbers and sort them into two groups.', 'Sakārto lielākus skaitļus un saliec tos divās grupās.', 'Расставляй числа побольше и раскладывай их на две группы.'),
    W('Two boxes', 'Divas kastes', 'Две коробки'),
    W('Sort the numbers before time runs out.', 'Sašķiro skaitļus, pirms beidzas laiks.', 'Разложи числа, пока не вышло время.'),
    [order([14, 9, 12], 'doors'), R(explore(4), between(12, 14, 13, [11, 15])), bigger(16, 12), order([20, 16, 12, 18], 'stairs'),
      sort(10, [11, 7, 10, 9, 15, 4]),
      orderUpTo([18, 11, 20, 15, 9], 20), pickExtreme('smallest', [17, 13, 19], 'story'), bigger(18, 20, 'score'),
      R(explore(4), between(15, 17, 16, [14, 18])), R(explore(4), gap([17, 18, '?', 20], 'steps'))]),
  [explore(6)]: lesson(
    W('Ten and some more', 'Desmits un vēl', 'Десять и ещё'),
    W('See each number from 11 to 19 as one ten and some ones.', 'Skaitļos no 11 līdz 19 ieraugi desmitu un vēl vienus.', 'Разглядывай в числах от 11 до 19 десяток и единицы.'),
    W('Ten box dash', 'Desmitnieka skrējiens', 'Забег с десятком'),
    W('Split a number before time runs out.', 'Sadali skaitli, pirms beidzas laiks.', 'Разложи число, пока не вышло время.'),
    [trays('coin', 13, 11, 'find'), tenShells(3), countAll('ball', 10, 5), claim('10 + 7 = 17', 'teen', HINT.teen),
      splitTeen(18),
      claim('10 + 4 = 15', 'teen', HINT.teen), splitTeen(19), R(explore(5), order([16, 12, 19, 14], 'cards')),
      R(explore(5), sort(15, [13, 18, 15, 9, 16, 11])), R(explore(5), order([15, 11, 20, 13], 'stairs'))]),
  [explore(7)]: lesson(
    W('Walk the number line', 'Pa skaitļu taisni', 'По числовой прямой'),
    W('Hop forward and back on a line up to 20.', 'Lec uz priekšu un atpakaļ pa taisni līdz 20.', 'Прыгай вперёд и назад по прямой до 20.'),
    W('Backward hops', 'Lēcieni atpakaļ', 'Прыжки назад'),
    W('Hop back and land on the right number.', 'Lec atpakaļ un nonāc pie pareizā skaitļa.', 'Прыгни назад и попади на верное число.'),
    [hop(5, 2), hop(12, 1), stepsFrom(13, 2), claim('16 − 2 = 13', 'line', HINT.check),
      hop(19, -3),
      R(explore(6), splitTeen(17)), hop(15, 4), stepsFrom(16, 3),
      R(explore(6), splitTeen(15)), R(explore(6), tenAnd(2))]),
  [explore(8)]: lesson(
    W('Longer jumps', 'Garāki lēcieni', 'Длинные прыжки'),
    W('Take bigger jumps, and sometimes two in a row.', 'Lec tālāk, dažreiz divas reizes pēc kārtas.', 'Прыгай дальше, иногда два раза подряд.'),
    W('Double jump', 'Divi lēcieni', 'Двойной прыжок'),
    W('Finish two jumps back before time is up.', 'Izpildi divus lēcienus atpakaļ, pirms beidzas laiks.', 'Сделай два прыжка назад, пока есть время.'),
    [R(explore(7), hop(11, 2)), hop(9, 5), climb(8, 5), claim('7 + 6 = 13', 'line', HINT.check),
      twoHops(20, -4, -3),
      hop(18, -6, { steps: 2 }), twoHops(9, 5, 4), hop(11, 7, { steps: 2 }),
      R(explore(7), stepsFrom(14, 2)), R(explore(7), claim('15 − 3 = 12', 'line', HINT.check))]),
  [explore(9)]: lesson(
    W('Which is bigger?', 'Kurš ir lielāks?', 'Что больше?'),
    W('Compare numbers up to 100: look at the tens first.', 'Salīdzini skaitļus līdz 100: vispirms desmitus.', 'Сравнивай числа до 100: сначала десятки.'),
    W('Two big boxes', 'Divas lielās kastes', 'Две большие коробки'),
    W('Sort big numbers against the clock.', 'Sašķiro lielus skaitļus uz laiku.', 'Разложи большие числа на время.'),
    [bigger(23, 31), R(explore(8), hop(14, 5)), bigger(52, 48, 'door'), claim('47 > 74', 'sign', HINT.sign),
      sort(50, [34, 50, 72, 45, 61, 28]),
      orderUpTo([67, 29, 76, 92, 45], 100), pickExtreme('biggest', [58, 85, 55]), bigger(69, 96, 'score'),
      R(explore(8), hop(20, -7)), R(explore(8), twoHops(8, 6, -3))]),
  [explore(10)]: lesson(
    W('Minka’s number mix-up', 'Minkas skaitļu juceklis', 'Минкина путаница с числами'),
    W('Use all your number tricks and mend Minka’s slips.', 'Liec lietā visu, ko proti, un labo Minkas kļūdas.', 'Вспомни всё, что умеешь, и исправь Минкины ошибки.'),
    W('Final number dash', 'Pēdējais skaitļu skrējiens', 'Последний числовой забег'),
    W('Find a number one step back, on the clock.', 'Uz laiku atrodi skaitli vienu soli atpakaļ.', 'Найди на время число на шаг назад.'),
    [R(explore(9), bigger(54, 45)), tensOnes(3, 8),
      slip(W('Minka got 39 + 1 wrong. What is the right answer?', 'Minka kļūdījās: 39 + 1. Kāda ir pareizā atbilde?', 'Минка ошиблась в 39 + 1. Какой ответ верный?'),
        '39 + 1 = 49', '39 + 1 = 40', ['39 + 1 = 38', '39 + 1 = 30'],
        W('One more than 39 is the next number. 39 + 1 = 40.', 'Par vienu vairāk nekā 39 ir nākamais skaitlis. 39 + 1 = 40.', 'На один больше, чем 39, это следующее число. 39 + 1 = 40.')),
      claim('62 > 26', 'sign', HINT.sign),
      oneLess(80),
      between(58, 60, 59, [57, 61]),
      slip(W('Minka turned a sign around. Which line is right?', 'Minka sajauca zīmi. Kura rinda ir pareiza?', 'Минка перепутала знак. Какая запись верная?'),
        '28 > 82', '82 > 28', ['28 = 82', '82 < 28'],
        W('82 has 8 tens and 28 has 2, so 82 is bigger: 82 > 28.', 'Skaitlī 82 ir 8 desmiti, skaitlī 28 ir 2, tāpēc 82 ir lielāks: 82 > 28.', 'В числе 82 есть 8 десятков, а в числе 28 только 2, значит, 82 больше: 82 > 28.'), HINT.sign),
      orderUpTo([90, 19, 91, 9], 100),
      R(explore(9), sort(40, [40, 14, 41, 39, 90, 4], 'cards')), R(explore(9), bigger(70, 67, 'door'))]),
};
