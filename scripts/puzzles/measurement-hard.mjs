import assert from 'node:assert/strict';
import { W, geo, compare, mc, claim, fix, bottles, walk, move } from './measurement-makers.mjs';

/**
 * Hard measurement, wave 7: area, perimeter, missing sides, L-shapes, units, unit rates, map distances and a garden plan.
 * Each lesson lists practice 1-4, the challenge, boss 1-3 (the order a player meets them) and two path reviews.
 * A `review` entry practises the lesson named in it.
 */
const L = {
  area: 'hard-measurement-area', rule: 'hard-measurement-rates', edge: 'hard-measurement-explore-3', same: 'hard-measurement-explore-4',
  side: 'hard-measurement-explore-5', shape: 'hard-measurement-explore-6', units: 'hard-measurement-explore-7',
  rate: 'hard-measurement-explore-8', map: 'hard-measurement-explore-9', plan: 'hard-measurement-explore-10',
};
const one = { steps: 1 }, two = { steps: 2 }, three = { steps: 3 };
const c = { r: 'c' }, w = { r: 'w' }, j = { r: 'j' };

const HINT = {
  area: W('Count the squares in one row, then count the rows, and multiply. Two rows of 7 squares hold 14.',
    'Saskaiti rūtiņas vienā rindā, tad rindas, un sareizini. Divās rindās pa 7 rūtiņām ir 14.',
    'Посчитай клетки в одном ряду, потом ряды и перемножь. В двух рядах по 7 клеток всего 14.'),
  rule: W('Area is length times width, counted in square units such as cm². A stamp 3 cm long and 2 cm wide covers 6 cm².',
    'Laukums ir garums reiz platums, un to mēra kvadrātvienībās, piemēram, cm². Pastmarka, kas ir 3 cm gara un 2 cm plata, aizņem 6 cm².',
    'Площадь равна длине, умноженной на ширину, и измеряется в квадратных единицах, например в см². Марка длиной 3 см и шириной 2 см занимает 6 см².'),
  bare: W('Work out each area as length times width first. Then take the smaller one away from the larger one.',
    'Vispirms aprēķini katru laukumu: garums reiz platums. Tad no lielākā atņem mazāko.',
    'Сначала найди каждую площадь: длину умножь на ширину. Потом из большей вычти меньшую.'),
  edge: W('Add one length and one width, then double the result. For sides 2 and 1: 2 + 1 = 3, and double that is 6.',
    'Saskaiti vienu garumu un vienu platumu, tad rezultātu dubulto. Ja malas ir 2 un 1: 2 + 1 = 3, un divreiz tik ir 6.',
    'Сложи одну длину и одну ширину, затем удвой. Для сторон 2 и 1: 2 + 1 = 3, а вдвое больше будет 6.'),
  laps: W('Find the way around once first. Then count how many times it is walked: 3 trips of 10 m make 30 m.',
    'Vispirms atrodi vienu apli. Tad paskaties, cik reižu to noiet: 3 apļi pa 10 m ir 30 m.',
    'Сначала найди один круг. Потом посмотри, сколько раз его проходят: 3 круга по 10 м дают 30 м.'),
  same: W('The same floor can have different edges. Add the sides and double for each shape: 1 by 9 gives 20, but 3 by 3 gives 12.',
    'Vienādam laukumam malas var būt dažāda garuma. Katrai figūrai saskaiti malas un dubulto: 1 reiz 9 dod 20, bet 3 reiz 3 dod 12.',
    'Одна и та же площадь может быть у фигур с разным периметром. Для каждой фигуры сложи стороны и удвой: 1 на 9 даёт 20, а 3 на 3 даёт 12.'),
  more: W('Check that both pens use all the fence. Then multiply the sides of each pen and compare the floors.',
    'Pārliecinies, ka abiem aplokiem izlietots viss žogs. Tad sareizini katra aploka malas un salīdzini laukumus.',
    'Убедись, что на оба загона ушёл весь забор. Потом перемножь стороны каждого и сравни площади.'),
  sideArea: W('Area is one side times the other, so divide the area by the side you know. A strip of 77 squares that is 11 wide needs 77 ÷ 11.',
    'Laukums ir viena mala reiz otra, tāpēc laukumu dali ar zināmo malu. Ja 77 rūtiņu sloksnes platums ir 11, aprēķini 77 ÷ 11.',
    'Площадь равна одной стороне, умноженной на другую, поэтому дели площадь на известную сторону. Если у полосы из 77 клеток ширина 11, считай 77 ÷ 11.'),
  sideEdge: W('Half of the way around is one length plus one width. With 20 around and one side of 9, halve the 20, then take 9 away.',
    'Puse no perimetra ir viens garums un viens platums. Ja perimetrs ir 20 un viena mala ir 9, vispirms paņem pusi no 20, tad atņem 9.',
    'Половина периметра равна одной длине и одной ширине. Если периметр 20, а одна сторона 9, возьми половину от 20 и вычти 9.'),
  rim: W('Find the hidden side by dividing the area. Then walk around: one length and one width, twice.',
    'Nezināmo malu atrodi, dalot laukumu. Tad apej apkārt: garums un platums, un tas divreiz.',
    'Неизвестную сторону найди делением площади. Потом обойди вокруг: длина и ширина, и так дважды.'),
  shape: W('Cut the L into two rectangles with one straight line. Find each area and add them: parts 2 by 2 and 7 by 1 give 4 + 7.',
    'Ar vienu taisnu līniju sadali L figūru divos taisnstūros. Atrodi katra laukumu un saskaiti: daļas 2 reiz 2 un 7 reiz 1 dod 4 + 7.',
    'Одной прямой линией разрежь букву L на два прямоугольника. Найди каждую площадь и сложи: части 2 на 2 и 7 на 1 дают 4 + 7.'),
  corner: W('Find the whole rectangle first, then take away the missing corner. A 5 by 5 floor with a 1 by 1 post leaves 25 − 1.',
    'Vispirms atrodi visa taisnstūra laukumu, tad atņem trūkstošo stūri. Grīda 5 reiz 5 ar stabu 1 reiz 1 atstāj 25 − 1.',
    'Сначала найди площадь всего прямоугольника, потом вычти занятый угол. Пол 5 на 5 со столбом 1 на 1 оставляет 25 − 1.'),
  gap: W('One side of a part is not told. Take the known piece away from the whole side, then add the two areas.',
    'Vienas daļas mala nav pateikta. No visas malas atņem zināmo gabalu, tad saskaiti abus laukumus.',
    'Одна сторона части не названа. Из всей стороны вычти известный кусок, затем сложи две площади.'),
  units: W('1 cm is 10 mm, 1 m is 100 cm, 1 kg is 1000 g and 1 L is 1000 ml. For a smaller unit, multiply: 7 m is 700 cm.',
    '1 cm ir 10 mm, 1 m ir 100 cm, 1 kg ir 1000 g un 1 l ir 1000 ml. Pārejot uz mazāku vienību, reizini: 7 m ir 700 cm.',
    '1 см — это 10 мм, 1 м — это 100 см, 1 кг — это 1000 г, а 1 л — это 1000 мл. При переходе к меньшей единице умножай: 7 м — это 700 см.'),
  mixed: W('First change everything into the same small unit. Only then add, take away or divide.',
    'Vispirms visu pārvērt vienā un tajā pašā mazajā mērvienībā. Tikai pēc tam saskaiti, atņem vai dali.',
    'Сначала переведи всё в одну и ту же маленькую единицу. Только после этого складывай, вычитай или дели.'),
  rate: W('Share the total equally to find what one bottle holds. Then multiply by the bottles you want: if 5 jars hold 100 L, start with 100 ÷ 5.',
    'Sadali kopējo daudzumu vienādi, lai uzzinātu, cik ir vienā pudelē. Tad reizini ar vajadzīgo pudeļu skaitu: ja 5 burkās ir 100 l, sāc ar 100 ÷ 5.',
    'Раздели всё поровну и узнай, сколько в одной бутылке. Потом умножь на нужное число бутылок: если в 5 банках 100 л, начни с 100 ÷ 5.'),
  clay: W('Find the amount for one first, then multiply. If 2 cups take 18 g of salt, start with 18 ÷ 2.',
    'Vispirms atrodi daudzumu vienam, tad reizini. Ja 2 krūzēm vajag 18 g sāls, sāc ar 18 ÷ 2.',
    'Сначала найди количество для одного, потом умножай. Если на 2 чашки идёт 18 г соли, начни с 18 ÷ 2.'),
  map: W('Count the gaps between the grid lines, not the points. Across zero, count to zero first and then on: from −1 to 1 there are two gaps.',
    'Skaiti atstarpes starp režģa līnijām, nevis punktus. Ja ceļš iet pāri nullei, vispirms skaiti līdz nullei, tad tālāk: no −1 līdz 1 ir divas atstarpes.',
    'Считай промежутки между линиями сетки, а не точки. Если путь идёт через ноль, сначала считай до нуля, потом дальше: от −1 до 1 два промежутка.'),
  move: W('Move across first: right adds to the first number, left takes away. Then go up or down and change the second number.',
    'Vispirms ej sāniski: pa labi pirmais skaitlis aug, pa kreisi samazinās. Tad ej augšup vai lejup un maini otro skaitli.',
    'Сначала иди вбок: вправо первое число растёт, влево уменьшается. Потом вверх или вниз и меняй второе число.'),
  route: W('Add all the parts of the walk to get the grid steps. Then multiply by the length of one step: 2 steps of 5 m make 10 m.',
    'Saskaiti visus gājiena posmus, lai iegūtu soļu skaitu. Tad reizini ar viena soļa garumu: 2 soļi pa 5 m ir 10 m.',
    'Сложи все участки пути и получи число шагов. Потом умножь на длину одного шага: 2 шага по 5 м дают 10 м.'),
  plan: W('Ask what is measured. The ground inside is area, the line around the edge is perimeter. A 2 by 5 bed has area 10 and edge 14.',
    'Pajautā, ko mēra. Zeme iekšpusē ir laukums, līnija gar malu ir perimetrs. Dobei 2 reiz 5 laukums ir 10 un perimetrs 14.',
    'Спроси себя, что измеряют. Земля внутри это площадь, линия по краю это периметр. У грядки 2 на 5 площадь 10, а периметр 14.'),
  fence: W('A fence follows the edge, so count all four sides. Take away any opening before sharing the fence into pieces.',
    'Žogs iet gar malu, tāpēc ņem vērā visas četras malas. Pirms dali žogu gabalos, atņem atveri.',
    'Забор идёт по краю, поэтому учитывай все четыре стороны. Перед тем как делить забор на части, вычти проём.'),
  plank: W('A metre holds one hundred centimetres. Change the metres first, then add the centimetres that are left.',
    'Vienā metrā ir simts centimetru. Vispirms pārvērt metrus, tad pieskaiti atlikušos centimetrus.',
    'В одном метре сто сантиметров. Сначала переведи метры, потом добавь оставшиеся сантиметры.'),
};

const lesson = (id, title, description, challengeTitle, challengeDescription, hint, practice, stretch, boss, extra) =>
  [id, { title, description, challenge: { title: challengeTitle, description: challengeDescription }, hint, practice, stretch, boss, extra }];
/** Mark an entry as practice of an earlier lesson. */
const back = (review, hint, entry) => ({ ...entry, review, hint });

const sum = (a, b, c2, d) => a * b + c2 * d;
/** An L-shaped floor made of two rectangles. */
const parts = (a, b, c2, d, q, o) => mc(q, sum(a, b, c2, d), [a * b, (a + c2) * (b + d)],
  W(`First part: ${a} × ${b} = ${a * b}. Second part: ${c2} × ${d} = ${c2 * d}. Together ${a * b} + ${c2 * d} = ${sum(a, b, c2, d)}.`,
    `Pirmā daļa: ${a} × ${b} = ${a * b}. Otrā daļa: ${c2} × ${d} = ${c2 * d}. Kopā ${a * b} + ${c2 * d} = ${sum(a, b, c2, d)}.`,
    `Первая часть: ${a} × ${b} = ${a * b}. Вторая часть: ${c2} × ${d} = ${c2 * d}. Вместе ${a * b} + ${c2 * d} = ${sum(a, b, c2, d)}.`), o);
const partsClaim = (a, b, c2, d, said, q, o) => {
  const right = sum(a, b, c2, d);
  return claim(q, `${a} × ${b} + ${c2} × ${d} = ${said}`, said === right,
    W(`${a} × ${b} = ${a * b} and ${c2} × ${d} = ${c2 * d}. Together ${a * b} + ${c2 * d} = ${right}.`,
      `${a} × ${b} = ${a * b} un ${c2} × ${d} = ${c2 * d}. Kopā ${a * b} + ${c2 * d} = ${right}.`,
      `${a} × ${b} = ${a * b} и ${c2} × ${d} = ${c2 * d}. Вместе ${a * b} + ${c2 * d} = ${right}.`), o);
};
/** A rectangle of `columns` by `rows` unit squares, in cm or m. */
const covered = (columns, rows, unit, q, o) => {
  const area = columns * rows, u = { en: unit, lv: unit, ru: unit === 'cm' ? 'см' : 'м' };
  return mc(q, area, [2 * (columns + rows), columns + rows], W(`Squares in a row times the rows: ${columns} × ${rows} = ${area} ${u.en}².`, `Rūtiņu skaits rindā reiz rindu skaits: ${columns} × ${rows} = ${area} ${u.lv}².`, `Клетки в ряду умножь на число рядов: ${columns} × ${rows} = ${area} ${u.ru}².`),
    { ...o, array: { rows, columns } });
};
const toSmall = (amount, factor, from, to, q, o) => {
  const answer = amount * factor;
  const ru = { m: 'м', cm: 'см', mm: 'мм', kg: 'кг', g: 'г', l: 'л', ml: 'мл' };
  return mc(q, answer, [answer / 10, answer * 10], {
    en: `1 ${from === 'l' ? 'L' : from} is ${factor} ${to}, so ${amount} × ${factor} = ${answer} ${to}.`,
    lv: `1 ${from} ir ${factor} ${to}, tāpēc ${amount} × ${factor} = ${answer} ${to}.`,
    ru: `1 ${ru[from]} это ${factor} ${ru[to]}, поэтому ${amount} × ${factor} = ${answer} ${ru[to]}.`,
  }, o);
};
const same = (en, lv, ru) => W(en, lv, ru);

export const HARD_MEASUREMENT = Object.fromEntries([
  lesson(L.area,
    same('Squares that cover it', 'Rūtiņas, kas pārklāj', 'Клетки, которые покрывают'),
    same('Count the squares that cover a shape, one row at a time.', 'Saskaiti rūtiņas, kas pārklāj figūru, pa vienai rindai.', 'Считай клетки, покрывающие фигуру, по рядам.'),
    same('The window seat', 'Sēdvieta pie loga', 'Место у окна'),
    same('Find the squares for a cushion against the clock.', 'Pret laiku atrodi, cik rūtiņu vajag spilvenam.', 'Найди на время, сколько клеток нужно для подушки.'),
    HINT.area,
    [
      geo('area', 3, 2, same('The cat’s mat is 3 by 2 squares. How many squares is that?', 'Kaķa paklājiņš: 3 reiz 2 rūtiņas. Cik rūtiņu tas ir?', 'Коврик кота: 3 на 2 клетки. Сколько это клеток?')),
      geo('area', 4, 3, same('Anna covers a tray with 3 rows of 4 tiles. How many tiles does she use?', 'Anna pārklāj paplāti ar 3 rindām pa 4 flīzēm. Cik flīžu viņa izmanto?', 'Анна покрывает поднос 3 рядами по 4 плитки. Сколько плиток она использует?'), c),
      geo('area', 5, 3, same('Max colours a 5 by 3 block on squared paper. How many squares does he colour?', 'Makss rūtiņu burtnīcā iekrāso bloku 5 reiz 3. Cik rūtiņu viņš iekrāso?', 'Макс закрашивает в тетради в клетку блок 5 на 3. Сколько клеток он закрашивает?')),
      geo('area', 5, 4, same('The cat’s bed is 5 by 4 squares. How much floor is that?', 'Kaķa guļvieta ir 5 reiz 4 rūtiņas. Cik grīdas tā aizņem?', 'Лежанка кота 5 на 4 клетки. Сколько пола она занимает?'), w),
    ],
    geo('area', 6, 4, same('The cat’s window seat is 6 by 4. How many squares of cushion does it need?', 'Kaķa palodzes sēdvieta ir 6 reiz 4. Cik rūtiņu spilvena tai vajag?', 'Место кота у окна 6 на 4. Сколько клеток подушки на него нужно?'), { ...j, ...two }),
    [
      geo('area', 6, 5, same('Anna paints a shelf, 6 by 5. How many squares of paint?', 'Anna krāso plauktu, 6 reiz 5. Cik rūtiņu jānokrāso?', 'Анна красит полку 6 на 5. Сколько клеток покрасить?'), { ...c, ...two }),
      mc(same('Max puts 6 rows of 8 stickers on a board. How many?', 'Makss uz dēļa līmē 6 rindas pa 8 uzlīmēm. Cik uzlīmju?', 'Макс клеит 6 рядов по 8 наклеек. Сколько наклеек?'),
        8 * 6, [2 * (8 + 6), 8 + 6], same('6 rows of 8: 8 × 6 = 48.', 'Rindu skaits ir 6, katrā 8: 8 × 6 = 48.', 'Рядов 6, в каждом 8: 8 × 6 = 48.'), { ...two, array: { rows: 6, columns: 8 } }),
      mc(same('Max marks out a play area 8 squares long and 7 wide. How many squares does it cover?', 'Makss iezīmē rotaļu laukumu, kas ir 8 rūtiņas garš un 7 plats. Cik rūtiņu tas aizņem?', 'Макс размечает игровую площадку длиной 8 клеток и шириной 7. Сколько клеток она занимает?'),
        8 * 7, [2 * (8 + 7), 8 + 7], same('7 rows of 8: 8 × 7 = 56.', 'Rindu skaits ir 7, katrā 8: 8 × 7 = 56.', 'Рядов 7, в каждом 8: 8 × 7 = 56.'), { ...two, array: { rows: 7, columns: 8 } }),
    ],
    [
      geo('area', 5, 5, same('Anna folds a square blanket, 5 by 5. How many squares is it?', 'Anna sloka kvadrātveida segu 5 reiz 5. Cik rūtiņu tajā ir?', 'Анна складывает квадратный плед 5 на 5. Сколько в нём клеток?'), j),
      geo('area', 6, 3, same('Anna’s scratching board is 6 by 3. How many squares?', 'Annas nagu dēlis ir 6 reiz 3. Cik rūtiņu tajā ir?', 'Когтеточка Анны 6 на 3. Сколько в ней клеток?'), c),
    ]),

  lesson(L.rule,
    same('Length times width', 'Garums reiz platums', 'Длина на ширину'),
    same('Multiply the two sides and write the area in cm² or m².', 'Sareizini abas malas un pieraksti laukumu cm² vai m².', 'Перемножай две стороны и записывай площадь в см² или м².'),
    same('Minka’s mat', 'Minkas paklājiņš', 'Коврик Минки'),
    same('Find the line that really gives an area.', 'Atrodi rindu, kas tiešām dod laukumu.', 'Найди строку, которая действительно даёт площадь.'),
    HINT.rule,
    [
      back(L.area, HINT.area, geo('area', 4, 4, same('The mat under the bowl is 4 by 4. How many squares?', 'Paliktnis zem bļodas ir 4 reiz 4. Cik rūtiņu?', 'Коврик под миской 4 на 4. Сколько в нём клеток?'))),
      covered(7, 5, 'cm', same('A photo of the cat is 7 cm long and 5 cm wide, split into 1 cm squares. What is its area in cm²?', 'Kaķa fotogrāfija ir 7 cm gara un 5 cm plata, sadalīta 1 cm rūtiņās. Kāds ir tās laukums cm²?', 'Фото кота: 7 см в длину и 5 см в ширину, разбито на клетки по 1 см. Чему равна его площадь в см²?')),
      covered(8, 6, 'm', same('Anna’s balcony is 8 m long and 6 m wide, marked in 1 m squares. What is its area in m²?', 'Annas balkons ir 8 m garš un 6 m plats, sadalīts 1 m kvadrātos. Kāds ir tā laukums m²?', 'Балкон Анны: 8 м в длину и 6 м в ширину, размечен на квадраты по 1 м. Чему равна его площадь в м²?')),
      claim(same('Anna measures a card for the cat, 14 cm by 6 cm, and writes this line for its area. Is it right?', 'Anna izmēra kartīti kaķim, 14 cm reiz 6 cm, un uzraksta šo rindu par tās laukumu. Vai tā ir pareiza?', 'Анна измеряет открытку для кота, 14 см на 6 см, и записывает эту строку для площади. Верна ли она?'),
        '14 × 6 = 84', true, same('Length times width: 14 × 6 = 84, so the card covers 84 cm².', 'Garums reiz platums: 14 × 6 = 84, tātad kartītes laukums ir 84 cm².', 'Длина на ширину: 14 × 6 = 84, значит, открытка занимает 84 см².'), two),
    ],
    fix(same('Minka measured the cat’s mat, 15 cm long and 8 cm wide, and added the sides. Which line gives its area?', 'Minka izmērīja kaķa paklājiņu, 15 cm garu un 8 cm platu, un malas saskaitīja. Kura rinda dod tā laukumu?', 'Минка измерила коврик кота, 15 см в длину и 8 см в ширину, и сложила стороны. Какая строка даёт его площадь?'),
      same('15 + 8 = 23 cm²', '15 + 8 = 23 cm²', '15 + 8 = 23 см²'),
      same('15 × 8 = 120 cm²', '15 × 8 = 120 cm²', '15 × 8 = 120 см²'),
      [same('2 × (15 + 8) = 46 cm²', '2 × (15 + 8) = 46 cm²', '2 × (15 + 8) = 46 см²'), same('15 × 15 = 225 cm²', '15 × 15 = 225 cm²', '15 × 15 = 225 см²')],
      same('Area is the length times the width: 15 × 8 = 120 cm².', 'Laukums ir garums reiz platums: 15 × 8 = 120 cm².', 'Площадь равна длине, умноженной на ширину: 15 × 8 = 120 см².'), two),
    [
      mc(same('The cat’s playroom floor is 8 m by 7 m, and a 5 m by 4 m carpet lies on it. How many m² of floor stay bare?', 'Kaķa rotaļu istabas grīda ir 8 m reiz 7 m, un uz tās guļ paklājs 5 m reiz 4 m. Cik m² grīdas paliek neapklāti?', 'Пол в игровой кота 8 м на 7 м, на нём лежит ковёр 5 м на 4 м. Сколько м² пола остаётся открытым?'),
        8 * 7 - 5 * 4, [8 * 7, 8 * 7 + 5 * 4], same('Floor: 8 × 7 = 56 m². Carpet: 5 × 4 = 20 m². Bare floor: 56 − 20 = 36 m².', 'Grīda: 8 × 7 = 56 m². Paklājs: 5 × 4 = 20 m². Neapklāts: 56 − 20 = 36 m².', 'Пол: 8 × 7 = 56 м². Ковёр: 5 × 4 = 20 м². Открыто: 56 − 20 = 36 м².'), { ...two, hint: HINT.bare }),
      claim(same('Anna’s card is 14 cm by 9 cm and Max’s is 12 cm by 11 cm. Is Max’s card bigger by exactly 6 cm²?', 'Annas kartīte ir 14 cm reiz 9 cm, Maksa kartīte 12 cm reiz 11 cm. Vai Maksa kartīte ir lielāka tieši par 6 cm²?', 'Открытка Анны 14 см на 9 см, а Макса 12 см на 11 см. Открытка Макса больше ровно на 6 см²?'),
        '12 × 11 − 14 × 9 = 6', true, same('Max: 12 × 11 = 132 cm². Anna: 14 × 9 = 126 cm². The difference is 132 − 126 = 6 cm².', 'Maksam: 12 × 11 = 132 cm². Annai: 14 × 9 = 126 cm². Starpība ir 132 − 126 = 6 cm².', 'У Макса: 12 × 11 = 132 см². У Анны: 14 × 9 = 126 см². Разница 132 − 126 = 6 см².'), { ...two, hint: HINT.bare }),
      mc(same('Max covers the lid of the cat’s toy box with paper. The lid is 25 cm long and 12 cm wide. How many cm² of paper cover it?', 'Makss aplīmē ar papīru kaķa rotaļlietu kastes vāku. Vāks ir 25 cm garš un 12 cm plats. Cik cm² papīra to pārklāj?', 'Макс оклеивает бумагой крышку коробки с игрушками кота. Крышка 25 см в длину и 12 см в ширину. Сколько см² бумаги её закроет?'),
        25 * 12, [2 * (25 + 12), 25 + 12], same('Length times width: 25 × 12 = 300 cm².', 'Garums reiz platums: 25 × 12 = 300 cm².', 'Длина на ширину: 25 × 12 = 300 см².'), two),
    ],
    [
      back(L.area, HINT.area, geo('area', 6, 2, same('Anna’s ramp board is 6 by 2. How many squares is it?', 'Annas rampas dēlis ir 6 reiz 2. Cik rūtiņu tas ir?', 'Доска для горки 6 на 2. Сколько это клеток?'), w)),
      back(L.area, HINT.area, geo('area', 4, 5, same('The cat’s cushion is 4 by 5. How many squares is that?', 'Kaķa spilvens ir 4 reiz 5. Cik rūtiņu tas ir?', 'Подушка кота 4 на 5. Сколько это клеток?'), j)),
    ]),

  lesson(L.edge,
    same('Walk around the edge', 'Apkārt gar malu', 'Вокруг по краю'),
    same('Measure the way around a rectangle: one length and one width, twice.', 'Mēri ceļu apkārt taisnstūrim: garums un platums, divreiz.', 'Измеряй путь вокруг прямоугольника: длина и ширина, дважды.'),
    same('The track around', 'Sliedes apkārt', 'Дорога по кругу'),
    same('Measure a track around a board before time runs out.', 'Izmēri sliedes ap dēli, pirms beidzas laiks.', 'Измерь дорогу вокруг доски, пока не вышло время.'),
    HINT.edge,
    [
      back(L.rule, HINT.rule, covered(7, 3, 'cm', same('A tile picture of the cat is 7 cm long and 3 cm wide, made of 1 cm squares. What is its area in cm²?', 'Kaķa mozaīka ir 7 cm gara un 3 cm plata, salikta no 1 cm kvadrātiem. Kāds ir tās laukums cm²?', 'Мозаика с котом: 7 см в длину и 3 см в ширину, сложена из квадратов по 1 см. Чему равна её площадь в см²?'))),
      geo('perimeter', 4, 2, same('Max frames a 4 by 2 picture with ribbon. How much ribbon?', 'Makss apliek lenti 4 reiz 2 bildei. Cik lentes vajag?', 'Макс обклеивает лентой картинку 4 на 2. Сколько ленты?')),
      geo('perimeter', 4, 3, same('The cat walks once around a 4 by 3 rug. How far is that?', 'Kaķis apiet paklāju 4 reiz 3. Cik tālu kaķis noiet?', 'Кот обходит ковёр 4 на 3. Какой это путь?'), c),
      geo('perimeter', 6, 4, same('Anna builds a 6 by 4 play pen and fences all four sides. How much fence does she need?', 'Anna uzbūvē aploku 6 reiz 4 un iežogo visas četras malas. Cik žoga viņai vajag?', 'Анна строит загон 6 на 4 и огораживает все четыре стороны. Сколько забора ей нужно?'), { ...w, ...two }),
    ],
    geo('perimeter', 7, 4, same('A toy track runs around a 7 by 4 board. How long is it?', 'Sliedes iet apkārt dēlim 7 reiz 4. Cik garas tās ir?', 'Рельсы идут вокруг доски 7 на 4. Какова их длина?'), { ...j, ...two }),
    [
      geo('perimeter', 8, 3, same('Max hangs a string of lights around a window 8 by 3. How long is the string?', 'Makss liek lampiņu virteni ap logu 8 reiz 3. Cik gara ir virtene?', 'Макс вешает гирлянду вокруг окна 8 на 3. Какой длины гирлянда?'), { ...c, ...two }),
      geo('perimeter', 9, 5, same('The cat patrols around a 9 by 5 bed. How far is one lap?', 'Kaķis apiet dobi 9 reiz 5. Cik garš ir viens aplis?', 'Кот обходит грядку 9 на 5. Какова длина одного обхода?'), { ...w, ...two }),
      mc(same('Max walks twice around a yard 35 m long and 20 m wide. How many metres does Max walk?', 'Makss divreiz apiet pagalmu, kas ir 35 m garš un 20 m plats. Cik metru Makss noiet?', 'Макс дважды обходит двор длиной 35 м и шириной 20 м. Сколько метров он проходит?'),
        2 * 2 * (35 + 20), [2 * (35 + 20), 35 * 20], same('Once around: 35 + 20 = 55, and 2 × 55 = 110 m. Twice around: 2 × 110 = 220 m.', 'Viens aplis: 35 + 20 = 55, un 2 × 55 = 110 m. Divi apļi: 2 × 110 = 220 m.', 'Один круг: 35 + 20 = 55, и 2 × 55 = 110 м. Два круга: 2 × 110 = 220 м.'), { ...three, hint: HINT.laps }),
    ],
    [
      back(L.rule, HINT.rule, covered(8, 7, 'm', same('The cat’s sun terrace is 8 m long and 7 m wide, marked in 1 m squares. What is its area in m²?', 'Kaķa saules terase ir 8 m gara un 7 m plata, sadalīta 1 m kvadrātos. Kāds ir tās laukums m²?', 'Солнечная терраса кота: 8 м в длину и 7 м в ширину, размечена на квадраты по 1 м. Чему равна её площадь в м²?'))),
      back(L.rule, HINT.rule, claim(same('A poster of the cat is 13 cm by 7 cm. Is this line for its area right?', 'Kaķa plakāts ir 13 cm reiz 7 cm. Vai šī rinda par tā laukumu ir pareiza?', 'Плакат с котом 13 см на 7 см. Верна ли эта строка для его площади?'),
        '13 × 7 = 81', false, same('13 × 7 = 91, so the poster covers 91 cm².', '13 × 7 = 91, tātad plakāta laukums ir 91 cm².', '13 × 7 = 91, значит, плакат занимает 91 см².'))),
    ]),

  lesson(L.same,
    same('Same floor, new fence', 'Tas pats laukums, cits žogs', 'Та же площадь, другой забор'),
    same('Shapes with the same area can need different lengths of fence.', 'Figūrām ar vienādu laukumu var vajadzēt dažāda garuma žogu.', 'Фигурам с одной площадью может быть нужен забор разной длины.'),
    same('Two garden beds', 'Divas dobes', 'Две грядки'),
    same('Choose the bed that needs more edging.', 'Izvēlies dobi, kurai vajag garāku apmali.', 'Выбери грядку, которой нужен бордюр длиннее.'),
    HINT.same,
    [
      back(L.edge, HINT.edge, geo('perimeter', 5, 2, same('Anna tapes all the way round a 5 by 2 box lid. How much tape does she use?', 'Anna aplīmē ar lenti visu apkārt kastes vākam 5 reiz 2. Cik lentes viņa izlieto?', 'Анна обклеивает лентой по краю крышку коробки 5 на 2. Сколько ленты она тратит?'))),
      compare([4, 4], [8, 2], same('Same floor: pen A is 4 by 4, B is 8 by 2. Which needs more fence?', 'Laukums vienāds: A 4 reiz 4, B 8 reiz 2. Kur garāks žogs?', 'Площадь одна: A 4 на 4, B 8 на 2. Где забор длиннее?'), two),
      compare([2, 6], [3, 4], same('Both rugs cover 12 squares: A is 2 by 6, B is 3 by 4. Which has the longer edge all the way round?', 'Abi paklāji aizņem 12 rūtiņas: A ir 2 reiz 6, B ir 3 reiz 4. Kuram ir garāka mala visapkārt?', 'Оба ковра занимают 12 клеток: A 2 на 6, B 3 на 4. У какого периметр больше?'), { ...c, ...two }),
      compare([3, 6], [6, 3], same('Mat A is 3 by 6, turned mat B is 6 by 3. Which needs more tape?', 'Paklājiņš A 3 reiz 6, pagriezts B 6 reiz 3. Kur vairāk lentes?', 'Коврик A 3 на 6, повёрнутый B 6 на 3. Где больше ленты?'), { ...j, ...two }),
    ],
    compare([4, 9], [6, 6], same('Both beds cover 36 squares: A is 4 by 9, B is 6 by 6. Which needs more edging?', 'Abas dobes aizņem 36 rūtiņas: A ir 4 reiz 9, B ir 6 reiz 6. Kurai vajag garāku apmali?', 'Обе клумбы занимают 36 клеток: A 4 на 9, B 6 на 6. Какому нужен бортик длиннее?'), { ...c, ...two }),
    [
      compare([4, 6], [3, 8], same('Both pens cover 24 squares: A is 4 by 6, B is 3 by 8. Which needs more fence?', 'Abi aploki aizņem 24 rūtiņas: A ir 4 reiz 6, B ir 3 reiz 8. Kuram vajag garāku žogu?', 'Оба вольера занимают 24 клетки: A 4 на 6, B 3 на 8. Какому нужен забор длиннее?'), two),
      mc(same('Two pens each use 20 m of fence: one is 7 m by 3 m, the other 5 m by 5 m. How many m² more floor has the roomier pen?', 'Katram no diviem aplokiem izlieto 20 m žoga: viens ir 7 m reiz 3 m, otrs 5 m reiz 5 m. Par cik m² lielāks ir plašākais?', 'На каждый из двух загонов ушло 20 м забора: один 7 м на 3 м, другой 5 м на 5 м. На сколько м² просторнее второй?'),
        5 * 5 - 7 * 3, [0, 2], same('The floors are 7 × 3 = 21 m² and 5 × 5 = 25 m². The difference is 25 − 21 = 4 m².', 'Laukumi ir 7 × 3 = 21 m² un 5 × 5 = 25 m². Starpība ir 25 − 21 = 4 m².', 'Площади: 7 × 3 = 21 м² и 5 × 5 = 25 м². Разница 25 − 21 = 4 м².'), { ...three, hint: HINT.more }),
      mc(same('Max has 24 m of fence for the cat. Each of these pens uses all of it. Which gives the most floor?', 'Maksam kaķim ir 24 m žoga. Katrs no šiem aplokiem to izlieto visu. Kuram ir vislielākais laukums?', 'У Макса есть 24 м забора для кота. Каждый из этих загонов использует весь забор. Где площадь самая большая?'),
        same('6 m × 6 m', '6 m × 6 m', '6 м × 6 м'), [same('8 m × 4 m', '8 m × 4 m', '8 м × 4 м'), same('10 m × 2 m', '10 m × 2 m', '10 м × 2 м')],
        same('The floors are 6 × 6 = 36, 8 × 4 = 32 and 10 × 2 = 20 square metres. The square pen is the roomiest.', 'Laukumi ir 6 × 6 = 36, 8 × 4 = 32 un 10 × 2 = 20 kvadrātmetri. Vislielākais ir kvadrātveida aploks.', 'Площади: 6 × 6 = 36, 8 × 4 = 32 и 10 × 2 = 20 квадратных метров. Самый просторный загон квадратный.'), { ...three, hint: HINT.more }),
    ],
    [
      back(L.edge, HINT.edge, geo('perimeter', 7, 5, same('The cat’s quilt is 7 by 5. How much trim goes around?', 'Kaķa deķītis ir 7 reiz 5. Cik apmales vajag apkārt?', 'Одеяло кота 7 на 5. Сколько тесьмы нужно вокруг?'), w)),
      back(L.edge, HINT.edge, geo('perimeter', 8, 6, same('A photo wall is 8 by 6. How long is the frame around it?', 'Foto siena ir 8 reiz 6. Cik garš ir rāmis apkārt?', 'Стена с фото 8 на 6. Какой длины рамка вокруг?'), j)),
    ]),

  lesson(L.side,
    same('Find the missing side', 'Atrodi trūkstošo malu', 'Найди неизвестную сторону'),
    same('Work backwards from the area or the way around to find one side.', 'Ej no laukuma vai perimetra atpakaļ, lai atrastu malu.', 'Иди от площади или периметра обратно и находи сторону.'),
    same('The ribbon card', 'Kartīte ar lenti', 'Открытка с лентой'),
    same('Find the unknown side of a card before time runs out.', 'Atrodi kartītes nezināmo malu, pirms beidzas laiks.', 'Найди неизвестную сторону открытки, пока не вышло время.'),
    HINT.sideArea,
    [
      back(L.same, HINT.same, compare([2, 8], [4, 4], same('Both mats cover 16 squares: A is 2 by 8, B is 4 by 4. Which has the longer edge all the way round?', 'Abi paklājiņi aizņem 16 rūtiņas: A ir 2 reiz 8, B ir 4 reiz 4. Kuram ir garāka mala visapkārt?', 'Оба коврика занимают 16 клеток: A 2 на 8, B 4 на 4. У какого периметр больше?'))),
      geo('missing_area', 4, 3, same('A mat covers 12 squares, and one side is 4. How long is the other side?', 'Paklājiņš aizņem 12 rūtiņas, un viena mala ir 4. Cik gara ir otra mala?', 'Коврик занимает 12 клеток, одна сторона 4. Какой длины другая сторона?')),
      geo('missing_area', 5, 4, same('Max sets out 20 square cat treats in a rectangle with 5 along one side. How many are along the other side?', 'Makss izliek 20 kvadrātveida kaķu gardumus taisnstūrī, gar vienu malu 5. Cik ir gar otru malu?', 'Макс выкладывает 20 квадратных кошачьих лакомств прямоугольником, по одной стороне 5. Сколько вдоль другой стороны?'), c),
      geo('missing_perimeter', 6, 3, same('Anna uses 18 units of fence, and one side is 6. How long is the other side?', 'Anna izlieto 18 žoga vienības, un viena mala ir 6. Cik gara ir otra mala?', 'Анна тратит на забор 18 единиц, одна сторона 6. Какой длины другая сторона?'), { ...w, ...two, hint: HINT.sideEdge }),
    ],
    geo('missing_perimeter', 7, 4, same('A ribbon of 22 units goes once around a card. One side is 7. How long is the other side?', 'Lente 22 vienību garumā vienreiz apņem kartīti. Viena mala ir 7. Cik gara ir otra mala?', 'Лента длиной 22 единицы один раз обходит открытку. Одна сторона 7. Какой длины другая?'), { ...j, ...two, hint: HINT.sideEdge }),
    [
      geo('missing_area', 8, 6, same('A play floor of 48 squares is 8 long. How wide is it?', 'Grīda ar 48 rūtiņām ir 8 gara. Cik tā ir plata?', 'Пол из 48 клеток длиной 8. Какова его ширина?'), { ...c, ...two }),
      geo('missing_perimeter', 9, 5, same('The perimeter of a flower bed is 28. One side is 9. How long is the other side?', 'Dobes perimetrs ir 28. Viena mala ir 9. Cik gara ir otra mala?', 'Периметр клумбы 28. Одна сторона 9. Какой длины другая?'), { ...two, hint: HINT.sideEdge }),
      mc(same('Anna’s window ledge covers 180 cm² and is 15 cm wide. A soft rim goes all around it for the cat. How long is the rim in cm?', 'Annas palodzes dēlis aizņem 180 cm², un tā platums ir 15 cm. Kaķim apkārt tam iet mīksta apmale. Cik cm gara ir apmale?', 'Подоконник Анны занимает 180 см², его ширина 15 см. Для кота вокруг идёт мягкий бортик. Какова длина бортика в см?'),
        2 * (15 + 180 / 15), [180 / 15, 15 + 180 / 15], same('Other side: 180 ÷ 15 = 12 cm. Around: 15 + 12 = 27, and 2 × 27 = 54 cm.', 'Otra mala: 180 ÷ 15 = 12 cm. Apkārt: 15 + 12 = 27, un 2 × 27 = 54 cm.', 'Другая сторона: 180 ÷ 15 = 12 см. Вокруг: 15 + 12 = 27, и 2 × 27 = 54 см.'), { ...three, hint: HINT.rim }),
    ],
    [
      back(L.same, HINT.same, compare([2, 9], [3, 6], same('Two sandpits both cover 18 squares: A is 2 by 9, B is 3 by 6. Which needs more edging?', 'Abas smilšu kastes aizņem 18 rūtiņas: A ir 2 reiz 9, B ir 3 reiz 6. Kurai vajag garāku apmali?', 'Обе песочницы занимают 18 клеток: A 2 на 9, B 3 на 6. Какому нужен бортик длиннее?'), c)),
      back(L.same, HINT.same, compare([5, 4], [2, 10], same('Two shelves both cover 20 squares: A is 5 by 4, B is 2 by 10. Which has the longer edge all the way round?', 'Abi plaukti aizņem 20 rūtiņas: A ir 5 reiz 4, B ir 2 reiz 10. Kuram ir garāka mala visapkārt?', 'Обе полки занимают 20 клеток: A 5 на 4, B 2 на 10. У какой длиннее край по всему периметру?'), j)),
    ]),

  lesson(L.shape,
    same('Split the L', 'Sadali L figūru', 'Раздели букву L'),
    same('Cut an L-shaped floor into rectangles and add the areas.', 'Sadali L veida grīdu taisnstūros un saskaiti laukumus.', 'Разрезай пол в форме L на прямоугольники и складывай площади.'),
    same('Anna’s terrace', 'Annas terase', 'Терраса Анны'),
    same('Add two parts of a terrace before time runs out.', 'Saskaiti divas terases daļas, pirms beidzas laiks.', 'Сложи две части террасы, пока не вышло время.'),
    HINT.shape,
    [
      back(L.side, HINT.sideArea, geo('missing_area', 3, 2, same('A cushion of 6 squares is 3 long. How wide is it?', 'Spilvens ar 6 rūtiņām ir 3 garš. Cik tas ir plats?', 'Подушка из 6 клеток длиной 3. Какова ширина?'))),
      parts(5, 2, 3, 2, same('The cat’s L-shaped bed splits into two rectangles: 5 by 2 squares and 3 by 2 squares. How many squares is it?', 'Kaķa L veida guļvietu var sadalīt divos taisnstūros: 5 reiz 2 rūtiņas un 3 reiz 2 rūtiņas. Cik rūtiņu tā aizņem?', 'Лежанка кота в форме L делится на два прямоугольника: 5 на 2 клетки и 3 на 2 клетки. Сколько клеток она занимает?'), two),
      parts(6, 4, 3, 2, same('The L-shaped hall at Max’s school splits into a 6 m by 4 m part and a 3 m by 2 m part. What is its area in m²?', 'Maksa skolas L veida gaiteni var sadalīt daļā 6 m reiz 4 m un daļā 3 m reiz 2 m. Kāds ir tā laukums m²?', 'Коридор в форме L в школе Макса делится на часть 6 м на 4 м и часть 3 м на 2 м. Чему равна его площадь в м²?'), two),
      partsClaim(7, 3, 4, 2, 29, same('The cat’s L-shaped playroom splits into parts 7 m by 3 m and 4 m by 2 m. Is this line for its area right?', 'Kaķa L veida rotaļu istabu var sadalīt daļās 7 m reiz 3 m un 4 m reiz 2 m. Vai šī rinda par tā laukumu ir pareiza?', 'Игровая кота в форме L делится на части 7 м на 3 м и 4 м на 2 м. Верна ли эта строка для его площади?'), two),
    ],
    parts(8, 5, 4, 3, same('Anna’s L-shaped terrace has one part 8 m by 5 m and another 4 m by 3 m. How many m² is the terrace?', 'Annas L veida terasei viena daļa ir 8 m reiz 5 m, otra 4 m reiz 3 m. Cik m² ir terase?', 'У террасы Анны в форме L одна часть 8 м на 5 м, другая 4 м на 3 м. Сколько м² в террасе?'), two),
    [
      mc(same('A room is 10 m by 6 m, but a cupboard 3 m by 2 m fills one corner. How many m² can the cat walk on?', 'Istaba ir 10 m reiz 6 m, bet vienu stūri aizņem skapis 3 m reiz 2 m. Cik m² grīdas kaķim paliek staigāšanai?', 'Комната 10 м на 6 м, но один угол занимает шкаф 3 м на 2 м. По скольким м² может ходить кот?'),
        10 * 6 - 3 * 2, [10 * 6 + 3 * 2, 10 * 6], same('Whole room: 10 × 6 = 60 m². Cupboard: 3 × 2 = 6 m². Floor left: 60 − 6 = 54 m².', 'Visa istaba: 10 × 6 = 60 m². Skapis: 3 × 2 = 6 m². Atliek: 60 − 6 = 54 m².', 'Вся комната: 10 × 6 = 60 м². Шкаф: 3 × 2 = 6 м². Остаётся: 60 − 6 = 54 м².'), { ...three, hint: HINT.corner }),
      fix(same('Minka measured an L-shaped lawn with parts 12 m by 4 m and 5 m by 3 m. Which line is right for its area?', 'Minka izmērīja L veida zālienu ar daļām 12 m reiz 4 m un 5 m reiz 3 m. Kura rinda par tā laukumu ir pareiza?', 'Минка измерила газон в форме L с частями 12 м на 4 м и 5 м на 3 м. Какая строка верна для его площади?'),
        same('12 × 4 + 5 + 3 = 56 m²', '12 × 4 + 5 + 3 = 56 m²', '12 × 4 + 5 + 3 = 56 м²'),
        same('12 × 4 + 5 × 3 = 63 m²', '12 × 4 + 5 × 3 = 63 m²', '12 × 4 + 5 × 3 = 63 м²'),
        [same('(12 + 5) × (4 + 3) = 119 m²', '(12 + 5) × (4 + 3) = 119 m²', '(12 + 5) × (4 + 3) = 119 м²'), same('12 × 4 × 5 = 240 m²', '12 × 4 × 5 = 240 m²', '12 × 4 × 5 = 240 м²')],
        same('Each part needs length times width. 12 × 4 = 48, 5 × 3 = 15, and 48 + 15 = 63 m².', 'Katrai daļai vajag garumu reiz platumu. 12 × 4 = 48, 5 × 3 = 15, un 48 + 15 = 63 m².', 'Для каждой части нужна длина на ширину. 12 × 4 = 48, 5 × 3 = 15, а 48 + 15 = 63 м².'), three),
      mc(same('An L-shaped path: a strip 14 m by 2 m, with a 3 m wide part standing on its left end. The left side is 9 m. Area in m²?', 'L veida celiņš: josla 14 m reiz 2 m, kreisajā galā uz tās 3 m plats posms. Kreisā mala ir 9 m. Laukums m²?', 'Дорожка буквой L: полоса 14 м на 2 м, слева на ней часть шириной 3 м. Левая сторона 9 м. Площадь в м²?'),
        14 * 2 + 3 * (9 - 2), [14 * 2 + 3 * 9, 14 * 2], same('The upper block is 9 − 2 = 7 m tall. Strip: 14 × 2 = 28. Block: 3 × 7 = 21. Together 28 + 21 = 49 m².', 'Augšējā posma augstums ir 9 − 2 = 7 m. Josla: 14 × 2 = 28. Posms: 3 × 7 = 21. Kopā 28 + 21 = 49 m².', 'Высота верхней части 9 − 2 = 7 м. Полоса: 14 × 2 = 28. Часть: 3 × 7 = 21. Вместе 28 + 21 = 49 м².'), { ...three, hint: HINT.gap }),
    ],
    [
      back(L.side, HINT.sideEdge, geo('missing_perimeter', 6, 4, same('A portrait frame uses 20 units of wood. One side is 6. How long is the other side?', 'Portreta rāmim izlietotas 20 koka vienības. Viena mala ir 6. Cik gara ir otra mala?', 'На рамку для портрета ушло 20 единиц рейки. Одна сторона 6. Какой длины другая?'), w)),
      back(L.side, HINT.sideArea, geo('missing_area', 7, 5, same('A quilt of 35 squares is 7 long. How wide is it?', 'Deķis ar 35 rūtiņām ir 7 garš. Cik tas ir plats?', 'Одеяло из 35 клеток длиной 7. Какова ширина?'), c)),
    ]),

  lesson(L.units,
    same('Change the units', 'Pārvērt mērvienības', 'Переводим единицы'),
    same('Move between mm and cm, cm and m, g and kg, ml and l.', 'Pārej starp mm un cm, cm un m, g un kg, ml un l.', 'Переходи между мм и см, см и м, г и кг, мл и л.'),
    same('Anna’s long ribbon', 'Annas garā lente', 'Длинная лента Анны'),
    same('Check a length written in two units.', 'Pārbaudi garumu, kas pierakstīts divās vienībās.', 'Проверь длину, записанную в двух единицах.'),
    HINT.units,
    [
      back(L.shape, HINT.shape, parts(3, 2, 2, 1, same('The cat’s L-shaped mat splits into parts of 3 by 2 and 2 by 1 squares. How many squares is it?', 'Kaķa L veida paklājiņu var sadalīt daļās 3 reiz 2 un 2 reiz 1 rūtiņa. Cik rūtiņu tas aizņem?', 'Коврик кота в форме L делится на части 3 на 2 и 2 на 1 клетку. Сколько клеток он занимает?'), one)),
      toSmall(3, 100, 'm', 'cm', same('Max builds a table for the cat that is 3 m long. How many centimetres is that?', 'Makss kaķim uzbūvē 3 m garu galdu. Cik centimetru tas ir?', 'Макс делает для кота стол длиной 3 м. Сколько это сантиметров?')),
      toSmall(8, 10, 'cm', 'mm', same('The cat’s toy string is 8 cm long. How many millimetres is that?', 'Kaķa rotaļu aukliņa ir 8 cm gara. Cik milimetru tas ir?', 'Игрушечная верёвочка кота длиной 8 см. Сколько это миллиметров?')),
      toSmall(9, 1000, 'kg', 'g', same('Anna buys 9 kg of soil for the cat’s herb box. How many grams is that?', 'Anna nopērk 9 kg augsnes kaķa garšaugu kastei. Cik gramu tas ir?', 'Анна покупает 9 кг земли для ящика с травой кота. Сколько это граммов?')),
    ],
    claim(same('Anna’s ribbon is 3 m 40 cm long. Is this line right for its length in centimetres?', 'Annas lente ir 3 m 40 cm gara. Vai šī rinda par tās garumu centimetros ir pareiza?', 'Лента Анны длиной 3 м 40 см. Верна ли эта строка для её длины в сантиметрах?'),
      '3 × 100 + 40 = 340', true, same('3 m is 3 × 100 = 300 cm, and 300 + 40 = 340 cm.', '3 m ir 3 × 100 = 300 cm, un 300 + 40 = 340 cm.', '3 м — это 3 × 100 = 300 см, а 300 + 40 = 340 см.'), { ...two, hint: HINT.mixed }),
    [
      mc(same('Anna’s ribbon is 1.5 m long. She ties a bow for the cat with 40 cm of it. How many centimetres are left?', 'Annas lente ir 1,5 m gara. Kaķa pušķim viņa izlieto 40 cm. Cik centimetru lentes paliek?', 'Лента Анны длиной 1,5 м. На бантик для кота она тратит 40 см. Сколько сантиметров остаётся?'),
        150 - 40, [150 + 40, 15], same('1.5 m is 150 cm. Then 150 − 40 = 110 cm.', '1,5 m ir 150 cm. Tad 150 − 40 = 110 cm.', '1,5 м — это 150 см. Затем 150 − 40 = 110 см.'), { ...two, hint: HINT.mixed }),
      fix(same('Minka pours 2 L of water into 250 ml bowls for the shelter cats and expects 80 bowls. Which line is right?', 'Minka lej 2 l ūdens 250 ml bļodās patversmes kaķiem un gaida, ka sanāks 80 bļodas. Kura rinda ir pareiza?', 'Минка разливает 2 л воды в миски по 250 мл для кошек приюта и ждёт 80 мисок. Какая строка верна?'),
        same('2000 ÷ 250 = 80', '2000 ÷ 250 = 80', '2000 ÷ 250 = 80'),
        same('2000 ÷ 250 = 8', '2000 ÷ 250 = 8', '2000 ÷ 250 = 8'),
        [same('2000 − 250 = 1750', '2000 − 250 = 1750', '2000 − 250 = 1750'), same('2 × 250 = 500', '2 × 250 = 500', '2 × 250 = 500')],
        same('2 L is 2000 ml. 2000 ÷ 250 = 8, so 8 bowls can be filled.', '2 l ir 2000 ml. 2000 ÷ 250 = 8, tātad bļodu skaits ir 8.', '2 л — это 2000 мл. 2000 ÷ 250 = 8, значит, мисок получится 8.'), { ...two, hint: HINT.mixed }),
      mc(same('Max opens a 3 kg bag of cat food. The cat eats 150 g a day. How many days does the bag last?', 'Makss atver 3 kg kaķu barības maisu. Kaķis dienā apēd 150 g. Cik dienām maisa pietiek?', 'Макс открывает пакет корма на 3 кг. Кот съедает 150 г в день. На сколько дней хватит пакета?'),
        3000 / 150, [200, 2], same('3 kg is 3000 g. 3000 ÷ 150 = 20 days.', '3 kg ir 3000 g. Dienu skaits: 3000 ÷ 150 = 20.', '3 кг — это 3000 г. Дней получится 3000 ÷ 150 = 20.'), { ...three, hint: HINT.mixed }),
    ],
    [
      back(L.shape, HINT.shape, parts(9, 4, 3, 2, same('An L-shaped garden path splits into parts 9 m by 4 m and 3 m by 2 m. What is its area in m²?', 'L veida dārza celiņu var sadalīt daļās 9 m reiz 4 m un 3 m reiz 2 m. Kāds ir tā laukums m²?', 'Садовая дорожка в форме L делится на части 9 м на 4 м и 3 м на 2 м. Чему равна её площадь в м²?'), two)),
      back(L.shape, HINT.shape, partsClaim(8, 3, 5, 2, 40, same('The cat’s L-shaped balcony splits into parts 8 m by 3 m and 5 m by 2 m. Is this line right?', 'Kaķa L veida balkonu var sadalīt daļās 8 m reiz 3 m un 5 m reiz 2 m. Vai šī rinda ir pareiza?', 'Балкон кота в форме L делится на части 8 м на 3 м и 5 м на 2 м. Верна ли эта строка?'), two)),
    ]),

  lesson(L.rate,
    same('Find one, then scale', 'Atrodi vienu, tad vairāk', 'Найди одно, потом много'),
    same('Equal bottles: find what one holds, then any number of them.', 'Vienādas pudeles: atrodi, cik ir vienā, tad jebkurā skaitā.', 'Одинаковые бутылки: найди, сколько в одной, а потом в любом числе.'),
    same('Water for the herbs', 'Ūdens garšaugiem', 'Вода для трав'),
    same('Scale the bottles before time runs out.', 'Pārrēķini pudeles, pirms beidzas laiks.', 'Пересчитай бутылки, пока не вышло время.'),
    HINT.rate,
    [
      back(L.units, HINT.units, toSmall(2, 1000, 'l', 'ml', same('Max’s watering can holds 2 L. How many millilitres is that?', 'Maksa lejkannā ietilpst 2 l. Cik mililitru tas ir?', 'В лейку Макса входит 2 л. Сколько это миллилитров?'))),
      bottles(3, 6, 1),
      bottles(2, 8, 5, { ...two, r: 'c', who: same('Cat’s tub', 'Kaķa baļļai', 'Тазик кота') }),
      bottles(3, 12, 7, { ...two, who: same('Anna’s garden', 'Annas dārzam', 'Сад Анны') }),
    ],
    bottles(4, 20, 9, { ...two, r: 'j', who: same('Max’s tomatoes', 'Maksa tomātiem', 'Помидоры Макса') }),
    [
      bottles(5, 35, 8, { ...two, r: 'w', who: same('Anna’s fish pond', 'Annas dīķītim', 'Прудик Анны') }),
      bottles(6, 42, 10, { ...two, r: 'c', ask: true, who: same('Cat shelter', 'Patversmei', 'Приют') }),
      bottles(8, 48, 11, { ...two, who: same('Max sells juice at the summer fair', 'Makss vasaras tirdziņā pārdod sulu', 'Макс продаёт сок на летней ярмарке') }),
    ],
    [
      back(L.units, HINT.units, toSmall(4, 100, 'm', 'cm', same('The cat’s play tunnel is 4 m long. How many centimetres is that?', 'Kaķa rotaļu tunelis ir 4 m garš. Cik centimetru tas ir?', 'Игровой тоннель кота длиной 4 м. Сколько это сантиметров?'))),
      back(L.units, HINT.units, toSmall(6, 1000, 'kg', 'g', same('Anna’s box of clay weighs 6 kg. How many grams is that?', 'Annas māla kaste sver 6 kg. Cik gramu tas ir?', 'Коробка глины Анны весит 6 кг. Сколько это граммов?'))),
    ]),

  lesson(L.map,
    same('Distances on the map', 'Attālumi kartē', 'Расстояния на карте'),
    same('Measure straight walks on a grid map and add up a route.', 'Mēri taisnus gājienus režģa kartē un saskaiti maršrutu.', 'Измеряй прямые участки на карте в клетку и складывай маршрут.'),
    same('Down the garden path', 'Pa dārza taku', 'По садовой тропинке'),
    same('Count a long run across zero.', 'Saskaiti garu skrējienu pāri nullei.', 'Посчитай длинную пробежку через ноль.'),
    HINT.map,
    [
      back(L.rate, HINT.rate, bottles(2, 4, 3, { who: same('Max’s hike', 'Pārgājienam', 'Поход') })),
      walk([-3, 1], [1, 1], same('On the map the cat sits at A and the food bowl is at B. How many grid steps apart are they?', 'Kartē kaķis sēž punktā A, bet barības bļoda ir punktā B. Cik rūtiņu soļu ir starp tiem?', 'На карте кот сидит в точке A, а миска стоит в точке B. Сколько шагов сетки между ними?')),
      walk([2, -3], [2, 2], same('Anna walks straight from home at A to the pet shop at B. How many grid steps is the walk?', 'Anna iet taisni no mājām punktā A uz zooveikalu punktā B. Cik rūtiņu soļu ir šis ceļš?', 'Анна идёт прямо из дома в точке A в зоомагазин в точке B. Сколько это шагов сетки?'), c),
      walk([-4, -2], [3, -2], same('Max rides from A to B along one street, where 1 grid step is 1 block. How many blocks is that?', 'Makss brauc pa vienu ielu no A uz B, kur 1 rūtiņu solis ir 1 kvartāls. Cik kvartālu tas ir?', 'Макс едет по одной улице от A до B, где 1 шаг сетки равен 1 кварталу. Сколько это кварталов?'), { ...w, ...two }),
    ],
    walk([-1, 4], [-1, -4], same('The cat runs down the garden path from A to B, and 1 grid step is 1 metre. How many metres is that?', 'Kaķis skrien lejup pa dārza taku no A uz B, un 1 rūtiņu solis ir 1 metrs. Cik metru tas ir?', 'Кот бежит вниз по садовой тропинке от A до B, а 1 шаг сетки равен 1 метру. Сколько это метров?'), { ...j, ...two }),
    [
      move([-3, -1], [5, 3], same('Anna starts at A and walks 5 grid steps right, then 3 up. Where does Anna stop?', 'Anna sāk punktā A un iet 5 rūtiņu soļus pa labi, tad 3 augšup. Kur Anna apstājas?', 'Анна начинает в точке A и идёт 5 шагов сетки вправо, затем 3 вверх. Где она остановится?'), { ...c, ...two, hint: HINT.move }),
      mc(same('Max walks 6 grid steps east, 4 north and then 3 east. Each step on the map is 10 m. How many metres is the route?', 'Makss iet 6 rūtiņu soļus uz austrumiem, 4 uz ziemeļiem un tad 3 uz austrumiem. Viens solis kartē ir 10 m. Cik metru garš ir maršruts?', 'Макс идёт 6 шагов сетки на восток, 4 на север и ещё 3 на восток. Один шаг на карте равен 10 м. Сколько метров в маршруте?'),
        (6 + 4 + 3) * 10, [6 + 4 + 3, (6 + 3) * 10], same('Grid steps: 6 + 4 + 3 = 13. Route: 13 × 10 = 130 m.', 'Soļu skaits: 6 + 4 + 3 = 13. Maršruts: 13 × 10 = 130 m.', 'Шагов сетки: 6 + 4 + 3 = 13. Маршрут: 13 × 10 = 130 м.'), { ...three, hint: HINT.route }),
      mc(same('The cat walks along the grid from (−3, 1) to (4, 1), then down to (4, −2). Each step is 20 m. How many metres is that?', 'Kaķis iet pa režģi no (−3, 1) līdz (4, 1), tad lejup līdz (4, −2). Viens solis ir 20 m. Cik metru tas ir?', 'Кот идёт по линиям сетки от (−3, 1) до (4, 1), затем вниз до (4, −2). Один шаг равен 20 м. Сколько это метров?'),
        (7 + 3) * 20, [7 * 20, 7 + 3], same('Across there are 7 steps and down there are 3. 7 + 3 = 10 steps, and 10 × 20 = 200 m.', 'Sāniski ir 7 soļi, lejup 3. Kopā 7 + 3 = 10, un 10 × 20 = 200 m.', 'Вбок 7 шагов, вниз 3. Всего 7 + 3 = 10, а 10 × 20 = 200 м.'), { ...three, hint: HINT.route }),
    ],
    [
      back(L.rate, HINT.rate, bottles(3, 15, 8, { ...two, r: 'w', who: same('Anna’s walk', 'Pastaigai', 'Прогулка') })),
      back(L.rate, HINT.rate, bottles(4, 24, 7, { ...two, r: 'j', who: same('Walking club', 'Pulciņam', 'Кружок') })),
    ]),

  lesson(L.plan,
    same('A garden for the cat', 'Dārzs kaķim', 'Сад для кота'),
    same('Plan a garden with area, fence and units, and catch Minka’s mistakes.', 'Plāno dārzu ar laukumu, žogu un mērvienībām un pamani Minkas kļūdas.', 'Планируй сад: площадь, забор и единицы, и замечай ошибки Минки.'),
    same('Minka’s fence order', 'Minkas žoga pasūtījums', 'Заказ забора от Минки'),
    same('Repair the fence calculation before the order goes out.', 'Izlabo žoga aprēķinu, pirms pasūtījums aiziet.', 'Исправь расчёт забора, пока заказ не ушёл.'),
    HINT.plan,
    [
      back(L.map, HINT.map, walk([-2, 3], [3, 3], same('On the garden map, A is the gate and B is the pond. How many grid steps apart are they?', 'Dārza kartē A ir vārtiņi, B ir dīķis. Cik rūtiņu soļu ir starp tiem?', 'На карте сада A — это калитка, а B — это пруд. Сколько шагов сетки между ними?'))),
      mc(same('Anna plans a bed with 7 rows of 8 square planting spaces. How many spaces does the bed have?', 'Anna plāno dobi, kurā ir 7 rindas ar 8 kvadrātveida stādvietām katrā. Cik stādvietu ir dobē?', 'Анна планирует грядку: 7 рядов по 8 квадратных мест для растений. Сколько мест на грядке?'),
        7 * 8, [2 * (7 + 8), 7 + 8], same('7 rows of 8: 7 × 8 = 56 spaces.', 'Rindas ir 7, katrā 8 vietas: 7 × 8 = 56.', 'Рядов 7, в каждом 8 мест: 7 × 8 = 56.'), { array: { rows: 7, columns: 8, object: 'planting_tile' }, hint: HINT.area }),
      geo('perimeter', 9, 6, same('The herb bed is 9 by 6. How much fence goes around it?', 'Garšaugu dobe ir 9 reiz 6. Cik žoga vajag apkārt?', 'Грядка с травами 9 на 6. Сколько забора нужно вокруг?'), { ...w, ...two, hint: HINT.edge }),
      mc(same('Anna fills 3 equal pots with 54 g of clay pebbles altogether. How many grams do 5 such pots need?', 'Anna 3 vienādos podos kopā ieber 54 g māla lodīšu. Cik gramu vajag 5 tādiem podiem?', 'Анна насыпает в 3 одинаковых горшка всего 54 г глиняных шариков. Сколько граммов нужно на 5 таких горшков?'),
        54 / 3 * 5, [54 + 2, 54 * 5], same('One pot: 54 ÷ 3 = 18 g. Five pots: 5 × 18 = 90 g.', 'Viens pods: 54 ÷ 3 = 18 g. Pieci podi: 5 × 18 = 90 g.', 'Один горшок: 54 ÷ 3 = 18 г. Пять горшков: 5 × 18 = 90 г.'), { ...two, hint: HINT.clay }),
    ],
    fix(same('Minka needs fence for a garden 30 m long and 20 m wide, but counted only two sides. Which line is right?', 'Minkai vajag žogu dārzam, kas ir 30 m garš un 20 m plats, bet Minka saskaitīja tikai divas malas. Kura rinda ir pareiza?', 'Минке нужен забор для сада длиной 30 м и шириной 20 м, но Минка посчитала только две стороны. Какая строка верна?'),
      same('30 + 20 = 50 m', '30 + 20 = 50 m', '30 + 20 = 50 м'),
      same('2 × (30 + 20) = 100 m', '2 × (30 + 20) = 100 m', '2 × (30 + 20) = 100 м'),
      [same('30 × 20 = 600 m', '30 × 20 = 600 m', '30 × 20 = 600 м'), same('30 + 20 + 30 = 80 m', '30 + 20 + 30 = 80 m', '30 + 20 + 30 = 80 м')],
      same('A fence goes along all four sides: 30 + 20 = 50, and 2 × 50 = 100 m.', 'Žogs iet gar visām četrām malām: 30 + 20 = 50, un 2 × 50 = 100 m.', 'Забор идёт вдоль всех четырёх сторон: 30 + 20 = 50, и 2 × 50 = 100 м.'), { ...three, hint: HINT.fence }),
    [
      mc(same('The garden is 20 m by 15 m, with a pond 4 m by 3 m in one corner. How many m² are left for grass?', 'Dārzs ir 20 m reiz 15 m, vienā stūrī ir dīķis 4 m reiz 3 m. Cik m² paliek zālienam?', 'Сад 20 м на 15 м, в одном углу пруд 4 м на 3 м. Сколько м² остаётся под траву?'),
        20 * 15 - 4 * 3, [20 * 15, 20 * 15 + 4 * 3], same('Garden: 20 × 15 = 300 m². Pond: 4 × 3 = 12 m². Grass: 300 − 12 = 288 m².', 'Dārzs: 20 × 15 = 300 m². Dīķis: 4 × 3 = 12 m². Zāliens: 300 − 12 = 288 m².', 'Сад: 20 × 15 = 300 м². Пруд: 4 × 3 = 12 м². Трава: 300 − 12 = 288 м².'), { ...three, hint: HINT.corner }),
      claim(same('Minka measured a plank for the cat shelter, 2 m 5 cm long, and wrote 25 cm. Is this line right?', 'Minka izmērīja dēli kaķa mājiņai, 2 m 5 cm garu, un uzrakstīja 25 cm. Vai šī rinda ir pareiza?', 'Минка измерила доску для домика кота длиной 2 м 5 см и записала 25 см. Верна ли эта строка?'),
        '2 × 100 + 5 = 25', false, same('2 m is 200 cm. 2 × 100 + 5 = 205, so the plank is 205 cm long.', '2 m ir 200 cm. 2 × 100 + 5 = 205, tātad dēlis ir 205 cm garš.', '2 м — это 200 см. 2 × 100 + 5 = 205, значит, длина доски 205 см.'), { ...three, hint: HINT.plank }),
      mc(same('The cat’s garden is 18 m by 12 m. The fence leaves a 3 m gap for a gate and is built from 3 m panels. How many panels are needed?', 'Kaķa dārzs ir 18 m reiz 12 m. Žogā atstāj 3 m atveri vārtiņiem, un to būvē no 3 m paneļiem. Cik paneļu vajag?', 'Сад кота 18 м на 12 м. В заборе оставляют проём 3 м для калитки, а строят его из панелей по 3 м. Сколько панелей нужно?'),
        (2 * (18 + 12) - 3) / 3, [2 * (18 + 12) / 3, 2 * (18 + 12) - 3], same('Around: 18 + 12 = 30, and 2 × 30 = 60 m. Without the gate: 60 − 3 = 57 m. 57 ÷ 3 = 19 panels.', 'Apkārt: 18 + 12 = 30, un 2 × 30 = 60 m. Bez vārtiņiem: 60 − 3 = 57 m. Paneļu skaits: 57 ÷ 3 = 19.', 'Вокруг: 18 + 12 = 30, и 2 × 30 = 60 м. Без калитки: 60 − 3 = 57 м. Панелей: 57 ÷ 3 = 19.'), { ...three, hint: HINT.fence }),
    ],
    [
      back(L.map, HINT.map, walk([2, -4], [2, 3], same('Max pushes a wheelbarrow from A to B on the garden map. How many grid steps is the trip?', 'Makss dārza kartē stumj ķerru no A uz B. Cik rūtiņu soļu ir šis ceļš?', 'Макс катит тачку по карте сада от A до B. Сколько шагов сетки в этом пути?'), w)),
      back(L.map, HINT.move, move([1, 3], [-4, -5], same('The cat starts at A, creeps 4 steps left and then 5 steps down. Where does the cat hide?', 'Kaķis sāk punktā A, ielavās 4 soļus pa kreisi un tad 5 soļus lejup. Kur kaķis paslēpjas?', 'Кот начинает в точке A, крадётся на 4 шага влево, а потом на 5 шагов вниз. Где он спрячется?'), c)),
    ]),
]);

assert.equal(Object.keys(HARD_MEASUREMENT).length, 10);
for (const [id, plan] of Object.entries(HARD_MEASUREMENT)) {
  assert.deepEqual([plan.practice.length, plan.boss.length, plan.extra.length], [4, 3, 2], id);
  assert.ok(plan.extra.every(entry => entry.review || id === L.area), `${id}: the extras review the previous lesson`);
}
