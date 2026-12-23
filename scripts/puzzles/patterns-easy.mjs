import { W, add, loop, next, gap as gapRow, machine, mend, slip, ask, pictures, typed, judged, review } from './patterns-makers.mjs';

/**
 * Easy patterns, ages 5–7: repeating picture rows, then number steps up and down, hidden numbers, machines,
 * mending, naming the rule and catching Minka's slips. Slot order: four practice puzzles, the challenge,
 * three more puzzles, then two path extras.
 */
const id = { 1: 'easy-patterns-jumps', 2: 'easy-patterns-fives', 3: 'easy-patterns-explore-3', 4: 'easy-patterns-explore-4', 5: 'easy-patterns-explore-5',
  6: 'easy-patterns-explore-6', 7: 'easy-patterns-explore-7', 8: 'easy-patterns-explore-8', 9: 'easy-patterns-explore-9', 10: 'easy-patterns-explore-10' };
const q = (en, lv, ru) => W(en, lv, ru);
/** A row with one hidden number, closed by a question that fits the twelve words an easy card may use. */
const ASKS = [q('Which number is missing?', 'Kurš skaitlis trūkst?', 'Какого числа не хватает?'), q('Which is missing?', 'Kurš trūkst?', 'Чего не хватает?')];
const WAS = [q('Which number was it?', 'Kurš skaitlis tas bija?', 'Какое это было число?'), q('Which was it?', 'Kurš tas bija?', 'Какое это число?')];
const fitsEasy = spec => ['en', 'lv', 'ru'].every(lang => spec.q[lang].trim().split(/\s+/).length <= 12);
const hole = (story, rule, start, o = {}, asks = ASKS) => {
  const specs = asks.map(ask => gapRow(story, rule, start, { ...o, ask }));
  return specs.find(fitsEasy) ?? specs.at(-1);
};
// The daily reviews keep the bare row, as before.
const gap = (story, rule, start, o = {}) => gapRow(story, rule, start, o);
const pair = (a, b) => [a, b];

// ---------- daily reviews ----------
const COLOUR = [q('Red', 'Sarkans', 'Красный'), q('Blue', 'Zils', 'Синий'), q('Green', 'Zaļš', 'Зелёный'), q('Yellow', 'Dzeltens', 'Жёлтый')];
function colourRow(i) {
  const a = COLOUR[i % 4], b = COLOUR[(i + 1 + (i % 12 < 4 ? 0 : i % 12 < 8 ? 1 : 2)) % 4], other = COLOUR.find(c => c !== a && c !== b);
  const group = i % 3 === 2 ? [a, a, b] : [a, b], shown = Array.from({ length: group.length === 2 ? 4 : 5 }, (_, n) => group[n % group.length]);
  const answer = group[shown.length % group.length];
  const row = lang => shown.map((c, n) => n ? c[lang].toLowerCase() : c[lang]).join(', ');
  const next = q('What comes next?', 'Kas būs tālāk?', 'Что дальше?');
  const names = lang => group.map(c => c[lang].toLowerCase()).join(', ');
  return ask('daily', q(`${row('en')}. ${next.en}`, `${row('lv')}. ${next.lv}`, `${row('ru')}. ${next.ru}`),
    [answer, answer === a ? b : a, other],
    q(`The group ${names('en')} repeats.`, `Atkārtojas grupa: ${names('lv')}.`, `Повторяется группа: ${names('ru')}.`));
}
const dailyNext = pick => i => {
  const [start, d] = pick(i);
  return gap(q('What comes next?', 'Kas būs tālāk?', 'Что дальше?'), add(d), start, { count: 4, at: 3 });
};
const dailyGap = pick => i => {
  const [start, d, at] = pick(i);
  return gap(q('Which number is missing?', 'Kurš skaitlis trūkst?', 'Какого числа не хватает?'), add(d), start, { count: 4, at: at ?? 1 + i % 2 });
};
const dailyMachine = pick => i => {
  const [input, rule] = pick(i), op = rule[0], n = Number(rule.slice(1));
  const out = op === '+' ? input + n : input - n;
  return ask('daily', q(`The ${rule} machine gets ${input}. What comes out?`, `Mašīnā ${rule} ieliek ${input}. Kas iznāks?`, `В машину ${rule} кладут ${input}. Что выйдет?`),
    [out, op === '+' ? out + 1 : out - 1, input], q(`${input} ${op} ${n} = ${out}.`, `${input} ${op} ${n} = ${out}.`, `${input} ${op} ${n} = ${out}.`));
};
const dailyRule = i => {
  const d = [1, 2, -1, -2, 5, 10, -5, -10][i % 8], start = d > 0 ? 2 + i : 60 - i;
  const row = Array.from({ length: 4 }, (_, n) => start + d * n).join(', ');
  const sign = v => v > 0 ? `+${v}` : `−${-v}`;
  const other = Math.abs(d) === 1 ? d * 2 : Math.abs(d) === 2 ? d / 2 : d > 0 ? (d === 5 ? 10 : 5) : (d === -5 ? -10 : -5);
  return ask('daily', q(`Which rule fits? ${row}.`, `Kāds likums der? ${row}.`, `Какое правило подходит? ${row}.`),
    [sign(d), sign(-d), sign(other)], q(`Each step is ${sign(d)}: ${row}.`, `Katrs solis ir ${sign(d)}: ${row}.`, `Каждый шаг ${sign(d)}: ${row}.`));
};
const dailySlip = i => {
  const d = [1, 2, 5, 10][i % 4], start = 1 + i;
  return slip(q('Find the wrong number:', 'Atrodi nepareizo skaitli:', 'Найди неверное число:'), add(d), start, 2 + i % 2, start + d * (2 + i % 2) + (d === 1 ? 5 : 1), q('Which one?', 'Kurš tas ir?', 'Которое?'), { count: 5 });
};

// ---------- lessons ----------
export const EASY_PATTERNS = {
  [id[1]]: {
    title: q('Spot the repeat', 'Atrodi atkārtojumu', 'Найди повтор'),
    description: q('Say the row out loud and find the little group that comes back.', 'Nosauc rindu skaļi un atrodi mazo grupu, kas atkārtojas.', 'Назови ряд вслух и найди маленькую группу, которая повторяется.'),
    challenge: { title: q('Quick drum beat', 'Ātrais bungu ritms', 'Быстрый барабан'), description: q('Keep Max’s beat going before the time runs out.', 'Turpini Maksa ritmu, pirms beidzas laiks.', 'Продолжи ритм Макса, пока не вышло время.') },
    hints: {
      picture: q('Point at each picture and say it. Which little group comes again?', 'Rādi uz katru attēlu un nosauc to. Kura mazā grupa atkārtojas?', 'Показывай на каждую картинку и называй её. Какая группа повторяется?'),
      loop: q('Find where the first number comes back. In 30, 40, 30, 40 the group is 30, 40.', 'Atrodi, kur pirmais skaitlis atgriežas. Rindā 30, 40, 30, 40 grupa ir 30, 40.', 'Найди, где первое число возвращается. В ряду 30, 40, 30, 40 группа такая: 30, 40.'),
    },
    puzzles: () => [
      pictures('star shell', 4, 'ball', q('Anna lines up stars and shells. What comes next?', 'Anna liek rindā zvaigznes un gliemežvākus. Kas tālāk?', 'Анна выкладывает звёзды и ракушки. Что дальше?')),
      judged(pictures('cookie apple', 5, 'book', q('Max makes a snack row. What comes next?', 'Makss liek našķus rindā. Kas būs tālāk?', 'Макс выкладывает перекус в ряд. Что дальше?'))),
      pictures('ball ball balloon', 5, 'star', q('Minka sets out her toys. What comes next?', 'Minka kārto savas rotaļlietas. Kas būs tālāk?', 'Минка расставляет игрушки. Что дальше?')),
      pictures('mouse ball ball', 5, 'cat', q('The cat’s toys stand in a row. What comes next?', 'Kaķa rotaļlietas stāv rindā. Kas būs tālāk?', 'Игрушки кота стоят в ряд. Что дальше?')),
      typed(next(loop(2, 5), 0, q('Max drums these numbers. What comes next?', 'Makss bungo šos skaitļus. Kas būs tālāk?', 'Макс отбивает эти числа на барабане. Что дальше?'), { wrong: [5, 7] })),
      next(loop(1, 2), 0, q('The cat taps a beat. What comes next?', 'Kaķis klauvē ritmu. Kas būs tālāk?', 'Кот отстукивает ритм. Что дальше?'), { wrong: [2, 3] }),
      judged(next(loop(3, 3, 4), 0, q('Anna claps a number song. What comes next?', 'Anna plaukšķina skaitļu dziesmiņu. Kas tālāk?', 'Анна прохлопывает считалку. Что дальше?'), { wrong: [4, 5] })),
      hole(q('Max knocks:', 'Makss klauvē:', 'Макс стучит:'), loop(2, 6), 0, { count: 5, at: 3, wrong: [2, 8] }),
      pictures('star apple book', 5, 'shell', q('A new row on the shelf. What comes next?', 'Plauktā ir jauna rinda. Kas būs tālāk?', 'На полке новый ряд. Что дальше?')),
      next(loop(5, 1), 0, q('The stair numbers repeat. What comes next?', 'Kāpņu skaitļi atkārtojas. Kas būs tālāk?', 'Числа на ступеньках повторяются. Что дальше?'), { wrong: [1, 6] }),
    ],
    daily: colourRow,
  },
  [id[2]]: {
    title: q('Hops of 1 and 2', 'Lēcieni par 1 un 2', 'Прыжки по 1 и по 2'),
    description: q('Find the jump between two numbers, then make that jump again.', 'Atrodi lēcienu starp diviem skaitļiem un tad leciet tāpat vēlreiz.', 'Найди прыжок между двумя числами и сделай такой же ещё раз.'),
    challenge: { title: q('Sinking stones', 'Grimstošie akmeņi', 'Тонущие камни'), description: q('Mend the stepping stones before the time runs out.', 'Salabo akmeņu taciņu, pirms beidzas laiks.', 'Почини дорожку из камней, пока не вышло время.') },
    hints: {
      next: q('Count from one number to the next. From 30 to 31 is one hop.', 'Skaiti no viena skaitļa līdz nākamajam. No 30 līdz 31 ir viens lēciens.', 'Считай от одного числа до следующего. От 30 до 31 один прыжок.'),
      gap: q('Use two neighbours to find the hop. Then hop into the empty place.', 'Pēc diviem kaimiņiem atrodi lēcienu. Tad ielec tukšajā vietā.', 'По двум соседям найди прыжок. Потом прыгни в пустое место.'),
      machine: q('Count from the number going in to the number coming out.', 'Skaiti no ieliktā skaitļa līdz iznākušajam.', 'Считай от числа, которое вошло, до числа, которое вышло.'),
      mend: q('Find two neighbours that are still there. Their hop works everywhere.', 'Atrodi divus kaimiņus, kas palikuši. Viņu lēciens der visur.', 'Найди двух соседей, которые остались. Их прыжок подходит везде.'),
    },
    puzzles: () => [
      next(add(1), 3, q('The cat hops on stones. What comes next?', 'Kaķis lēkā pa akmeņiem. Kas būs tālāk?', 'Кот прыгает по камням. Что дальше?')),
      next(add(1), 8, q('Anna climbs the stairs. What comes next?', 'Anna kāpj pa kāpnēm. Kas būs tālāk?', 'Анна поднимается по ступенькам. Что дальше?')),
      hole(q('Max skips along:', 'Makss lēkšo:', 'Макс скачет:'), add(2), 2),
      machine(6, ['+2', '+1', '−2'], q('Anna’s bead machine changed a number. Which hop did it make?', 'Annas pērlīšu mašīna mainīja skaitli. Kādu lēcienu tā izdarīja?', 'Машинка Анны с бусами изменила число. Какой прыжок она сделала?')),
      mend(add(2), 1, [1, 2], [4, 6], q('Two numbered stones sank. Fill in the two missing numbers.', 'Nogrima divi akmeņi ar skaitļiem. Ieliec trūkstošos skaitļus virknē.', 'Два камня с числами утонули. Вставь пропущенные числа в ряд.')),
      judged(next(add(2), 11, q('Anna counts the leaves on her plant. Which number comes next?', 'Anna skaita auga lapas. Kurš skaitlis nāk tālāk?', 'Анна считает листья на растении. Какое число дальше?'))),
      review(id[1], next(loop(2, 3), 0, q('Max plays the same drum beat again. What comes next?', 'Makss atkal spēlē to pašu bungu ritmu. Kas būs tālāk?', 'Макс снова играет тот же ритм на барабане. Что дальше?'), { wrong: [3, 4] })),
      hole(q('Anna climbs the stairs:', 'Anna kāpj pa kāpnēm:', 'Анна поднимается по лестнице:'), add(2), 12),
      review(id[1], pictures('cookie star', 5, 'apple', q('Max sorts treats into a row. What comes next?', 'Makss kārto našķus rindā. Kas būs tālāk?', 'Макс раскладывает угощения в ряд. Что дальше?'))),
      review(id[1], typed(next(loop(4, 1), 0, q('The cat sings a number song. What comes next?', 'Kaķis dzied skaitļu dziesmiņu. Kas būs tālāk?', 'Кот поёт песенку из чисел. Что дальше?'), { wrong: [1, 5] }))),
    ],
    daily: dailyNext(i => pair(2 + i, i % 2 ? 2 : 1)),
  },
  [id[3]]: {
    title: q('Jumps of 5 and 10', 'Lēcieni par 5 un 10', 'Прыжки по 5 и по 10'),
    description: q('Count by fives and by tens, like fingers and full jars.', 'Skaiti pa pieci un pa desmit, kā pirkstus un pilnas burkas.', 'Считай пятёрками и десятками, как пальцы и полные банки.'),
    challenge: { title: q('Jar labels', 'Burku uzlīmes', 'Наклейки на банках'), description: q('Put the lost jar labels back in time.', 'Atliec pazudušās uzlīmes, pirms beidzas laiks.', 'Верни пропавшие наклейки, пока не вышло время.') },
    hints: {
      next: q('Look at the last digits. By fives they go 5, 0, 5, 0.', 'Paskaties uz pēdējiem cipariem. Skaitot pa pieciem, tie ir 5, 0, 5, 0.', 'Смотри на последние цифры. Если считать по пять, они идут 5, 0, 5, 0.'),
      gap: q('Say the numbers like a counting song and stop at the empty place.', 'Saki skaitļus kā skaitāmpantu un apstājies tukšajā vietā.', 'Называй числа как считалку и остановись у пустого места.'),
      mend: q('Check two neighbours first. Their jump tells you every missing label.', 'Vispirms pārbaudi divus kaimiņus. Viņu lēciens pasaka katru uzlīmi.', 'Сначала проверь двух соседей. Их прыжок подскажет каждую наклейку.'),
    },
    puzzles: () => [
      next(add(10), 10, q('The cat counts full jars. What comes next?', 'Kaķis skaita pilnas burkas. Kas būs tālāk?', 'Кот считает полные банки. Что дальше?')),
      hole(q('Max counts coins:', 'Makss skaita monētas:', 'Макс считает монеты:'), add(10), 10),
      hole(q('Anna counts fingers:', 'Anna skaita pirkstus:', 'Анна считает пальцы:'), add(5), 5, { at: 3 }),
      next(add(5), 20, q('Anna strings beads in fives. What comes next?', 'Anna ver pērlītes pa piecām. Kas tālāk?', 'Анна нанизывает бусы по пять. Что дальше?')),
      mend(add(5), 5, [2, 4], [12, 35], q('Two labels fell off the jars. Which numbers are missing?', 'Divām burkām nokrita uzlīmes. Kuri skaitļi trūkst virknē?', 'С двух банок отклеились этикетки. Каких чисел не хватает в ряду?')),
      hole(q('Minka counts her steps:', 'Minka skaita savus soļus:', 'Минка считает свои шаги:'), add(5), 25),
      review(id[2], next(add(2), 7, q('The cat hops two stones at a time. What comes next?', 'Kaķis lec pa diviem akmeņiem. Kas būs tālāk?', 'Кот прыгает через два камня. Что дальше?'))),
      judged(next(add(10), 50, q('Anna fills the jar ten at a time. What comes next?', 'Anna pilda burku pa desmit. Kas būs tālāk?', 'Анна наполняет банку по десять. Что дальше?'))),
      review(id[2], hole(q('The cat climbs stairs:', 'Kaķis kāpj pa kāpnēm:', 'Кот поднимается по лестнице:'), add(2), 10)),
      review(id[2], machine(9, ['+1', '+2', '−1'], q('One bead changed the number. Which hop did the machine make?', 'Viena pērlīte mainīja skaitli. Kādu lēcienu mašīna izdarīja?', 'Одна бусина изменила число. Какой прыжок сделала машина?'))),
    ],
    daily: dailyNext(i => i % 2 ? pair(5 * (1 + i % 7), 5) : pair(10 * (1 + i / 2), 10)),
  },
  [id[4]]: {
    title: q('Counting down', 'Skaitām atpakaļ', 'Считаем назад'),
    description: q('Some rows get smaller. Find how much goes away each time.', 'Dažas rindas kļūst mazākas. Atrodi, cik katru reizi aiziet.', 'Некоторые ряды уменьшаются. Найди, сколько убирают каждый раз.'),
    challenge: { title: q('Empty the jar', 'Iztukšo burku', 'Пустеющая банка'), description: q('Fill in what the jar had before time runs out.', 'Ieraksti, cik burkā bija, pirms beidzas laiks.', 'Впиши, сколько было в банке, пока не вышло время.') },
    hints: {
      next: q('The numbers shrink, so count back. From 30 to 29 is one step back.', 'Skaitļi sarūk, tāpēc skaiti atpakaļ. No 30 līdz 29 ir viens solis atpakaļ.', 'Числа уменьшаются, значит, считай назад. От 30 до 29 один шаг назад.'),
      gap: q('Find how far it goes back between two neighbours. Do the same again.', 'Atrodi, par cik skaitlis samazinās starp diviem kaimiņiem. Dari tāpat.', 'Найди, на сколько число уменьшается между двумя соседями. Сделай так же.'),
      mend: q('Read the row from left to right. Each step takes away the same.', 'Lasi rindu no kreisās puses. Katrs solis atņem tikpat daudz.', 'Читай ряд слева направо. Каждый шаг убирает поровну.'),
    },
    puzzles: () => [
      next(add(-1), 10, q('The cat counts down for a rocket. What comes next?', 'Kaķis skaita atpakaļ raķetei. Kas būs tālāk?', 'Кот считает назад перед стартом ракеты. Что дальше?')),
      hole(q('Anna’s cake candles:', 'Annas kūkas svecītes:', 'Свечи на торте Анны:'), add(-1), 9),
      hole(q('The cat steps down:', 'Kaķis kāpj lejā:', 'Кот спускается:'), add(-2), 20),
      next(add(-2), 15, q('Max rides the lift down. What comes next?', 'Makss brauc ar liftu lejā. Kas būs tālāk?', 'Макс едет на лифте вниз. Что дальше?')),
      mend(add(-5), 40, [1, 2], [38, 28], q('The savings jar is getting lighter. Fill in the missing amounts.', 'Krājburkā paliek arvien mazāk naudas. Ieliec trūkstošās summas.', 'В копилке всё меньше денег. Вставь пропущенные суммы.')),
      judged(next(add(-10), 90, q('Max puts away books. What comes next?', 'Makss noliek grāmatas. Kas būs tālāk?', 'Макс убирает книги. Что дальше?'))),
      review(id[3], next(add(5), 30, q('Anna counts her beads by fives. What comes next?', 'Anna skaita pērlītes pa piecām. Kas būs tālāk?', 'Анна считает бусины по пять. Что дальше?'))),
      hole(q('Minka gives away shells:', 'Minka atdod gliemežvākus:', 'Минка раздаёт ракушки:'), add(-5), 30),
      review(id[3], hole(q('Jars on a shelf:', 'Burkas plauktā:', 'Банки на полке:'), add(10), 30)),
      review(id[3], typed(next(add(10), 40, q('The cat counts jars of ten. What comes next?', 'Kaķis skaita burkas pa desmit. Kas būs tālāk?', 'Кот считает банки по десять. Что дальше?')))),
    ],
    daily: dailyNext(i => pair([30, 25, 18, 90, 44, 50, 17, 80, 60, 21, 70, 35][i], [-1, -5, -2, -10, -1, -5, -2, -10, -5, -2, -10, -1][i])),
  },
  [id[5]]: {
    title: q('The missing number', 'Pazudušais skaitlis', 'Пропавшее число'),
    description: q('A number hides in the middle. Look at both sides to catch it.', 'Skaitlis paslēpies vidū. Paskaties uz abām pusēm, lai to noķertu.', 'Число спряталось в середине. Посмотри с обеих сторон, чтобы поймать его.'),
    challenge: { title: q('Stones in the stream', 'Akmeņi strautā', 'Камни в ручье'), description: q('Two stones floated away. Put them back in time.', 'Divi akmeņi aizpeldēja. Atliec tos laikā.', 'Два камня уплыли. Верни их вовремя.') },
    hints: {
      gap: q('Find the jump between two numbers you can see. Check the other side too.', 'Atrodi lēcienu starp diviem redzamiem skaitļiem. Pārbaudi arī otru pusi.', 'Найди прыжок между двумя видимыми числами. Проверь и другую сторону.'),
      next: q('Find the jump first. Then make it once more.', 'Vispirms atrodi lēcienu. Tad lec vēlreiz.', 'Сначала найди прыжок. Потом сделай его ещё раз.'),
      mend: q('Start with the two neighbours that stayed, then walk back to the holes.', 'Sāc ar diviem palikušajiem kaimiņiem un tad ej atpakaļ līdz caurumiem.', 'Начни с двух оставшихся соседей, потом вернись к пустым местам.'),
    },
    puzzles: () => [
      hole(q('Max’s stepping stones:', 'Maksa akmeņu taciņa:', 'Камни Макса на тропинке:'), add(1), 4),
      hole(q('One bead rolled away:', 'Viena pērlīte aizripoja:', 'Одна бусина укатилась:'), add(2), 3, {}, WAS),
      next(add(-1), 15, q('The cat watches candles burn down one by one. What comes next?', 'Kaķis vēro, kā sveces izdeg pa vienai. Kas būs tālāk?', 'Кот смотрит, как свечки догорают одна за другой. Что дальше?')),
      hole(q('Anna reads jar labels:', 'Anna lasa burku uzlīmes:', 'Анна читает наклейки:'), add(10), 10),
      mend(add(5), 30, [2, 3], [38, 55], q('Two stones are missing. Which numbers go in the gaps?', 'Taciņā trūkst divu akmeņu. Kuri skaitļi der tukšajās vietās?', 'На дорожке не хватает двух камней. Какие числа нужно вставить?')),
      judged(hole(q('The cat’s counting row:', 'Kaķa skaitīšanas rinda:', 'Ряд, который считает кот:'), add(5), 5)),
      review(id[4], next(add(-2), 18, q('Anna walks down the hill. What comes next?', 'Anna iet lejā no kalna. Kas tālāk?', 'Анна идёт с горы. Что дальше?'))),
      hole(q('Max’s chalk steps:', 'Maksa soļi ar krītu:', 'Шаги Макса мелом:'), add(-10), 80),
      review(id[4], hole(q('Shells in a row:', 'Gliemežvāki rindā:', 'Ракушки в ряд:'), add(-5), 25, { at: 3 })),
      review(id[4], typed(next(add(-1), 20, q('The cat counts back on its clock. What comes next?', 'Kaķis skaita atpakaļ uz sava pulksteņa. Kas būs tālāk?', 'Кот считает назад на своих часах. Что дальше?')))),
    ],
    daily: dailyGap(i => [[3, 5, 12, 20, 4, 30, 40, 9, 22, 15, 6, 50][i], [1, 2, -1, 5, 10, -5, -10, 2, -2, 1, 5, -10][i]]),
  },
  [id[6]]: {
    title: q('Adding machines', 'Pieskaitīšanas mašīnas', 'Машины, которые прибавляют'),
    description: q('A number goes in and a bigger one comes out. Find what was added.', 'Ieliek skaitli, un iznāk lielāks. Atrodi, cik pieskaitīts.', 'Число заходит, а выходит большее. Найди, сколько прибавили.'),
    challenge: { title: q('Machine row', 'Mašīnas rinda', 'Ряд машины'), description: q('The machine lost numbers. Mend its row in time.', 'Mašīna pazaudēja skaitļus. Salabo rindu laikā.', 'Машина потеряла числа. Почини ряд вовремя.') },
    hints: {
      machine: q('Count from the number going in to the number coming out. That is the rule.', 'Skaiti no ieliktā līdz iznākušajam. Tas ir likums.', 'Считай от вошедшего числа до вышедшего. Это и есть правило.'),
      out: q('Say the number going in. Then count on as far as the rule says.', 'Nosauc ielikto skaitli. Tad skaiti tālāk tik, cik saka likums.', 'Назови вошедшее число. Потом считай вперёд столько, сколько говорит правило.'),
      back: q('Go backwards through the machine: undo the adding by counting back.', 'Ej caur mašīnu atpakaļ: atceļ pieskaitīto, skaitot atpakaļ.', 'Пройди через машину назад: отмени прибавление, считая назад.'),
      mend: q('Two numbers are still side by side. See how much one grew.', 'Divi skaitļi vēl ir blakus. Paskaties, par cik pieauga skaitlis.', 'Два числа всё ещё рядом. Посмотри, насколько выросло одно.'),
    },
    puzzles: () => [
      machine(3, ['+1', '+2', '−1'], q('The cat feeds the adding machine. Which rule does it use?', 'Kaķis baro pieskaitīšanas mašīnu. Kādu likumu tā izmanto?', 'Кот бросает число в машину сложения. Какое правило она использует?')),
      machine(5, ['+2', '+1', '+10'], q('Anna puts beads in the machine. Which rule works?', 'Anna ieber pērlītes mašīnā. Kāds likums der?', 'Анна кладёт бусы в машину. Какое правило подходит?')),
      ask('out', q('The +2 machine gets 9. What comes out?', 'Mašīnā +2 ieliek 9. Kas iznāks?', 'В машину +2 кладут 9. Что выйдет?'), [11, 10, 7],
        q('Start at 9 and count on 2: 9 + 2 = 11.', 'Sāc ar 9 un skaiti vēl 2: 9 + 2 = 11.', 'Начни с 9 и отсчитай ещё 2: 9 + 2 = 11.')),
      machine(4, ['+10', '+1', '+2'], q('Max’s machine makes the number much bigger. Which rule does it use?', 'Maksa mašīna stipri palielina skaitli. Kādu likumu tā izmanto?', 'Машина Макса сильно увеличивает число. Какое правило она использует?')),
      mend(add(10), 4, [2, 3], [25, 40], q('The machine adds 10 each time. Fill in the two missing numbers.', 'Mašīna ikreiz pieskaita 10. Ieliec abus trūkstošos skaitļus.', 'Машина каждый раз прибавляет 10. Вставь два пропущенных числа.')),
      ask('back', q('A +10 machine gives 18. What went in?', 'Mašīna +10 izdod 18. Ko ielika?', 'Машина +10 выдала 18. Что положили?'), [8, 28, 17],
        q('18 − 10 = 8, so 8 went in.', '18 − 10 = 8, tātad ielika 8.', '18 − 10 = 8, значит, положили 8.'), { steps: 2 }),
      review(id[5], hole(q('Anna’s river stones:', 'Annas upes akmeņi:', 'Речные камни Анны:'), add(2), 10)),
      judged(machine(17, ['+2', '+1', '+10'], q('Max feeds a number into the machine. Which rule works?', 'Makss iedod mašīnai skaitli. Kāds likums der?', 'Макс опускает в машину число. Какое правило подходит?'))),
      review(id[5], hole(q('Cookies in jars:', 'Cepumi burkās:', 'Печенье в банках:'), add(5), 15, { at: 1 })),
      review(id[5], next(add(10), 21, q('Max stacks his boxes. What comes next?', 'Makss krauj kastes. Kas būs tālāk?', 'Макс складывает коробки. Что дальше?'))),
    ],
    daily: dailyMachine(i => [3 + i, ['+1', '+2', '+10'][i % 3]]),
  },
  [id[7]]: {
    title: q('Take-away machines', 'Atņemšanas mašīnas', 'Машины, которые отнимают'),
    description: q('A number goes in and a smaller one comes out. Find what was taken.', 'Ieliek skaitli, un iznāk mazāks. Atrodi, cik atņemts.', 'Число заходит, а выходит меньшее. Найди, сколько забрали.'),
    challenge: { title: q('Hungry machine', 'Izsalkušā mašīna', 'Голодная машина'), description: q('The machine ate two numbers. Bring them back in time.', 'Mašīna apēda divus skaitļus. Atgūsti tos laikā.', 'Машина съела два числа. Верни их вовремя.') },
    hints: {
      machine: q('The number got smaller. Count back from the first one to the second.', 'Skaitlis kļuva mazāks. Skaiti atpakaļ no pirmā līdz otrajam.', 'Число стало меньше. Считай назад от первого ко второму.'),
      out: q('Say the number going in. Count back as far as the rule says.', 'Nosauc ielikto skaitli. Skaiti atpakaļ tik, cik saka likums.', 'Назови вошедшее число. Считай назад столько, сколько говорит правило.'),
      back: q('To find what went in, put back what the machine took away.', 'Lai atrastu ielikto, atdod atpakaļ to, ko mašīna paņēma.', 'Чтобы найти вошедшее, верни то, что машина забрала.'),
      mend: q('Each number is smaller by the same amount. Use two neighbours.', 'Katrs skaitlis ir par vienu un to pašu mazāks. Izmanto divus kaimiņus.', 'Каждое число меньше на одно и то же число. Смотри на двух соседей.'),
    },
    puzzles: () => [
      machine(6, ['−1', '+1', '−2'], q('The cat’s machine nibbles the number. Which rule does it use?', 'Kaķa mašīna nokož skaitļa gabaliņu. Kādu likumu tā izmanto?', 'Машина кота откусывает от числа. Какое правило она использует?')),
      machine(9, ['−2', '−1', '+2'], q('Anna drops cookies in the machine. Which rule works?', 'Anna iemet cepumus mašīnā. Kāds likums der?', 'Анна бросает печенье в машину. Какое правило подходит?')),
      ask('out', q('The −2 machine gets 12. What comes out?', 'Mašīnā −2 ieliek 12. Kas iznāks?', 'В машину −2 кладут 12. Что выйдет?'), [10, 14, 11],
        q('Start at 12 and count back 2: 12 − 2 = 10.', 'Sāc ar 12 un skaiti atpakaļ 2: 12 − 2 = 10.', 'Начни с 12 и отсчитай назад 2: 12 − 2 = 10.')),
      machine(20, ['−10', '−2', '−1'], q('Max’s machine takes away a lot. Which rule does it use?', 'Maksa mašīna atņem daudz. Kādu likumu tā izmanto?', 'Машина Макса забирает много. Какое правило она использует?')),
      mend(add(-2), 20, [1, 2], [19, 15], q('The machine subtracts 2 each time. Which numbers are missing?', 'Mašīna ikreiz atņem 2. Kuru skaitļu trūkst virknē?', 'Машина каждый раз вычитает 2. Каких чисел не хватает в ряду?')),
      ask('back', q('A −1 machine gives 18. What went in?', 'Mašīna −1 izdod 18. Ko ielika?', 'Машина −1 выдала 18. Что положили?'), [19, 17, 20],
        q('18 + 1 = 19, so 19 went in.', '18 + 1 = 19, tātad ielika 19.', '18 + 1 = 19, значит, положили 19.'), { steps: 2 }),
      review(id[6], machine(7, ['+10', '+2', '+1'], q('The cat pushes a number into the machine. Which rule works?', 'Kaķis iestumj mašīnā skaitli. Kāds likums der?', 'Кот закидывает в машину число. Какое правило подходит?'))),
      judged(machine(16, ['−2', '−10', '−1'], q('Max drops a number card into the machine. Which rule works?', 'Makss iemet mašīnā kartīti ar skaitli. Kāds likums der?', 'Макс бросает в машину карточку с числом. Какое правило подходит?'))),
      review(id[6], ask('out', q('The +2 machine gets 15. What comes out?', 'Mašīnā +2 ieliek 15. Kas iznāks?', 'В машину +2 кладут 15. Что выйдет?'), [17, 16, 13],
        q('Start at 15 and count on 2: 15 + 2 = 17.', 'Sāc ar 15 un skaiti vēl 2: 15 + 2 = 17.', 'Начни с 15 и отсчитай ещё 2: 15 + 2 = 17.'))),
      review(id[6], judged(machine(12, ['+1', '+2', '+10'], q('Anna rolls a bell into the machine. Which rule works?', 'Anna iemet zvaniņu mašīnā. Kāds likums der?', 'Анна закатывает колокольчик в машину. Какое правило подходит?')))),
    ],
    daily: dailyMachine(i => [12 + i, ['−1', '−2', '−10'][i % 3]]),
  },
  [id[8]]: {
    title: q('Mend two gaps', 'Salabo divus robus', 'Почини два пропуска'),
    description: q('Find two neighbours, learn their jump and mend the whole row.', 'Atrodi divus kaimiņus, uzzini viņu lēcienu un salabo visu rindu.', 'Найди двух соседей, узнай их прыжок и почини весь ряд.'),
    challenge: { title: q('Bridge repair', 'Tilta remonts', 'Ремонт моста'), description: q('Put two planks back before the cat gets there.', 'Atliec divus dēļus, pirms kaķis ir klāt.', 'Верни две доски, пока кот не пришёл.') },
    hints: {
      next: q('Look at two numbers side by side. That jump goes on.', 'Paskaties uz diviem blakus skaitļiem. Šis lēciens turpinās.', 'Посмотри на два соседних числа. Этот прыжок продолжается.'),
      gap: q('Pick two neighbours you can see. Use their jump to reach the empty place.', 'Izvēlies divus redzamus kaimiņus. Ar viņu lēcienu tiec līdz tukšumam.', 'Возьми двух видимых соседей. Их прыжком доберись до пустого места.'),
      mend: q('Fill one hole, then check it before you fill the other one.', 'Aizpildi vienu caurumu un pārbaudi, tad aizpildi otru.', 'Заполни один пропуск и проверь, потом заполни другой.'),
    },
    puzzles: () => [
      next(add(2), 6, q('The cat walks on planks. What comes next?', 'Kaķis iet pa dēļiem. Kas būs tālāk?', 'Кот идёт по доскам. Что дальше?')),
      hole(q('Anna’s stones:', 'Annas akmeņi:', 'Камни Анны:'), add(5), 5, { at: 1 }),
      hole(q('Max’s path:', 'Maksa taka:', 'Тропинка Макса:'), add(-2), 18, { at: 0 }),
      next(add(-5), 35, q('Minka walks back home. What comes next?', 'Minka iet atpakaļ mājās. Kas tālāk?', 'Минка идёт назад домой. Что дальше?')),
      mend(add(2), 2, [2, 3], [5, 12], q('Two numbers are missing from the bridge. Put them back in order.', 'No tilta pazuduši divi skaitļi. Ieliec tos pareizajās vietās.', 'На мосту пропали два числа. Верни их на свои места.')),
      hole(q('Max counts lamp posts:', 'Makss skaita lampu stabus:', 'Макс считает фонари:'), add(10), 7, { at: 3 }),
      review(id[7], machine(19, ['−2', '−1', '+2'], q('The cat sends a number through the machine. Which rule works?', 'Kaķis palaiž skaitli cauri mašīnai. Kāds likums der?', 'Кот пропускает число через машину. Какое правило подходит?'))),
      hole(q('Fence boards:', 'Žoga dēļi:', 'Доски забора:'), add(5), 30, { at: 1 }),
      review(id[7], judged(machine(30, ['−10', '−2', '−1'], q('Max puts a toy drum into the machine. Which rule works?', 'Makss ieliek rotaļu bungas mašīnā. Kāds likums der?', 'Макс кладёт игрушечный барабан в машину. Какое правило подходит?')))),
      review(id[7], mend(add(-2), 14, [2, 3], [11, 7], q('Start at 14 and subtract 2 each time. Fill in both gaps.', 'Sāc ar 14 un ikreiz atņem 2. Aizpildi abas tukšās vietas.', 'Начни с 14 и каждый раз вычитай 2. Заполни оба пропуска.'))),
    ],
    daily: dailyGap(i => [[4, 10, 7, 25, 16, 2, 60, 11, 9, 40, 13, 8][i], [2, 5, -1, -5, 2, 10, -10, 5, 1, -2, 10, 2][i], i % 2 ? 0 : 2]),
  },
  [id[9]]: {
    title: q('Which rule made it?', 'Kāds likums to radīja?', 'Какое правило здесь?'),
    description: q('Look at a finished row and name the rule that built it.', 'Apskati gatavu rindu un nosauc likumu, kas to uzbūvēja.', 'Посмотри на готовый ряд и назови правило, которое его построило.'),
    challenge: { title: q('Rule rescue', 'Likuma glābšana', 'Спаси правило'), description: q('Work out the rule and mend the row in time.', 'Atklāj likumu un salabo rindu laikā.', 'Узнай правило и почини ряд вовремя.') },
    hints: {
      rule: q('First: do the numbers grow or shrink? Then count one jump.', 'Vispirms: skaitļi aug vai sarūk? Tad saskaiti vienu lēcienu.', 'Сначала: числа растут или уменьшаются? Потом посчитай один прыжок.'),
      machine: q('Compare the number going in with the number coming out.', 'Salīdzini ielikto skaitli ar iznākušo.', 'Сравни вошедшее число с вышедшим.'),
      row: q('Check each jump in a row, from the first to the last.', 'Pārbaudi katru lēcienu rindā, ne tikai pirmo.', 'Проверь в ряду каждый прыжок, а не только первый.'),
      gap: q('Name the rule first. Then use it on the empty place.', 'Vispirms nosauc likumu. Tad pielieto to tukšajai vietai.', 'Сначала назови правило. Потом примени его к пустому месту.'),
      mend: q('Name the rule from two neighbours, then follow it along.', 'No diviem kaimiņiem nosauc likumu un seko tam.', 'По двум соседям назови правило и иди по нему.'),
    },
    puzzles: () => [
      ask('rule', q('Which rule fits? 1, 2, 3, 4.', 'Kāds likums der? 1, 2, 3, 4.', 'Какое правило подходит? 1, 2, 3, 4.'), ['+1', '+2', '−1'],
        q('Each number is 1 more: +1.', 'Katrs skaitlis ir par 1 lielāks: +1.', 'Каждое число на 1 больше: +1.')),
      machine(6, ['+2', '−2', '+1'], q('The cat stepped up. Which rule shows the step?', 'Kaķis pakāpās augstāk. Kāds likums rāda soli?', 'Кот шагнул выше. Какое правило показывает шаг?')),
      ask('row', q('Which row goes up by 5 each time?', 'Kura rinda katru reizi pieaug par 5?', 'В каком ряду числа растут на 5 каждый раз?'), ['5, 10, 15', '5, 6, 7', '15, 10, 5'],
        q('In 5, 10, 15 each jump is +5.', 'Rindā 5, 10, 15 katrs lēciens ir +5.', 'В ряду 5, 10, 15 каждый прыжок +5.')),
      machine(20, ['−5', '+5', '−10'], q('Anna took a step down. Which rule shows the step?', 'Anna pakāpās zemāk. Kāds likums rāda soli?', 'Анна шагнула вниз. Какое правило показывает шаг?')),
      mend(add(5), 15, [1, 2], [18, 22], q('Find the rule and fill in the two missing numbers.', 'Atrodi virknes likumu un ieliec abus trūkstošos skaitļus.', 'Найди правило и вставь два пропущенных числа.')),
      ask('rule', q('Which rule fits? 40, 30, 20, 10.', 'Kāds likums der? 40, 30, 20, 10.', 'Какое правило подходит? 40, 30, 20, 10.'), ['−10', '+10', '−5'],
        q('Each number is 10 less: −10.', 'Katrs skaitlis ir par 10 mazāks: −10.', 'Каждое число на 10 меньше: −10.')),
      review(id[8], hole(q('Max’s new stones:', 'Maksa jaunie akmeņi:', 'Новые камни Макса:'), add(2), 22, { at: 0 })),
      judged(machine(8, ['+10', '+2', '+5'], q('Max climbed a tall step. Which rule shows it?', 'Makss uzkāpa uz augsta pakāpiena. Kāds likums to rāda?', 'Макс шагнул на высокую ступеньку. Какое правило это показывает?'))),
      review(id[8], hole(q('The cat crosses planks:', 'Kaķis iet pa dēļiem:', 'Кот идёт по доскам:'), add(-5), 45, { at: 2 })),
      review(id[8], mend(add(10), 13, [1, 2], [20, 30], q('The bridge starts at 13. Which two numbers belong in the gaps?', 'Tilts sākas ar 13. Kuri divi skaitļi der tukšajās vietās?', 'Мост начинается с 13. Какие два числа нужно вставить?'))),
    ],
    daily: dailyRule,
  },
  [id[10]]: {
    title: q('Pattern party', 'Rakstu svētki', 'Праздник узоров'),
    description: q('Use every pattern trick and catch the numbers Minka mixes up.', 'Izmanto visus rakstu knifus un noķer skaitļus, ko Minka sajauc.', 'Используй все приёмы и лови числа, которые путает Минка.'),
    challenge: { title: q('Party lights', 'Svētku lampiņas', 'Праздничные огоньки'), description: q('Light the two dark lamps before time runs out.', 'Iededz divas tumšās lampiņas, pirms beidzas laiks.', 'Зажги две тёмные лампочки, пока не вышло время.') },
    hints: {
      loop: q('Look for a group that starts again. In 30, 40, 50, 30 the first one returns.', 'Meklē grupu, kas sākas no jauna. Rindā 30, 40, 50, 30 pirmais skaitlis atgriežas.', 'Ищи группу, которая начинается снова. В ряду 30, 40, 50, 30 первое число вернулось.'),
      slip: q('Check the jumps one by one. The odd jump points to the mistake.', 'Pārbaudi lēcienus pa vienam. Savādais lēciens rāda kļūdu.', 'Проверяй прыжки по одному. Странный прыжок покажет ошибку.'),
      next: q('Name the rule: up or down, and by how much. Then go once more.', 'Nosauc likumu: augšup vai lejup, un par cik. Tad pārbaudi vēlreiz.', 'Назови правило: вверх или вниз и на сколько. Потом проверь ещё раз.'),
      machine: q('Count the change between going in and coming out.', 'Saskaiti, kā skaitlis mainījās, ejot cauri.', 'Посчитай, как изменилось число по пути через машину.'),
      gap: q('Find the jump on one side and check it on the other.', 'Atrodi lēcienu vienā pusē un pārbaudi otrā.', 'Найди прыжок с одной стороны и проверь с другой.'),
      rule: q('See if the row grows or shrinks, then count one jump.', 'Paskaties, vai rinda aug vai sarūk, tad saskaiti lēcienu.', 'Посмотри, растёт ряд или уменьшается, и посчитай прыжок.'),
      mend: q('Use two neighbours that stayed. Their jump fixes both lamps.', 'Izmanto divus palikušos kaimiņus. Viņu lēciens salabo abas lampas.', 'Возьми двух оставшихся соседей. Их прыжок чинит обе лампочки.'),
    },
    puzzles: () => [
      next(loop(1, 2, 3), 0, q('Minka’s party drum repeats its beat. What comes next?', 'Minkas svētku bungas atkārto ritmu. Kas būs tālāk?', 'Праздничный барабан Минки повторяет ритм. Что дальше?'), { wrong: [1, 4] }),
      slip(q('Minka wrote', 'Minka uzrakstīja', 'Минка написала'), add(2), 2, 3, 9, q('Which is wrong?', 'Kurš ir nepareizs?', 'Что неверно?'), { count: 4, wrong: [4, 6] }),
      judged(next(add(-10), 70, q('The cat counts the balloons down. What comes next?', 'Kaķis skaita balonus atpakaļ. Kas būs tālāk?', 'Кот считает шарики назад. Что дальше?'))),
      machine(11, ['+2', '+10', '−2'], q('Anna’s number goes through the machine. Which rule works?', 'Annas skaitlis iziet cauri mašīnai. Kāds likums der?', 'Число Анны проходит через машину. Какое правило подходит?')),
      mend(add(10), 3, [1, 2], [20, 25], q('Minka hid two numbers. Put the missing numbers back in the row.', 'Minka paslēpa divus skaitļus. Ieliec tos pareizajās vietās virknē.', 'Минка спрятала два числа. Верни их на свои места в ряду.')),
      slip(q('Minka wrote', 'Minka uzrakstīja', 'Минка написала'), add(-5), 40, 2, 31, q('Which is wrong?', 'Kurš ir nepareizs?', 'Что неверно?'), { count: 4, wrong: [35, 25] }),
      review(id[9], ask('rule', q('Anna’s music box plays 27, 28, 29, 30. Which rule fits?', 'Annas mūzikas kastīte spēlē 27, 28, 29, 30. Kāds likums der?', 'Музыкальная шкатулка Анны играет 27, 28, 29, 30. Какое правило подходит?'), ['+1', '−1', '+10'],
        q('Each number is 1 more: +1.', 'Katrs skaitlis ir par 1 lielāks: +1.', 'Каждое число на 1 больше: +1.'))),
      typed(next(add(-5), 45, q('Max counts the candles still burning. Which number comes next?', 'Makss skaita sveces, kas vēl deg. Kurš skaitlis nāk tālāk?', 'Макс считает свечи, которые ещё горят. Какое число дальше?'))),
      review(id[9], judged(machine(14, ['−2', '+2', '−10'], q('Anna puts a party hat into the machine. Which rule works?', 'Anna ieliek svētku cepuri mašīnā. Kāds likums der?', 'Анна кладёт праздничный колпак в машину. Какое правило подходит?')))),
      review(id[9], ask('rule', q('Which rule fits? 30, 28, 26, 24.', 'Kāds likums der? 30, 28, 26, 24.', 'Какое правило подходит? 30, 28, 26, 24.'), ['−2', '+2', '−5'],
        q('Each number is 2 less: −2.', 'Katrs skaitlis ir par 2 mazāks: −2.', 'Каждое число на 2 меньше: −2.'))),
    ],
    daily: dailySlip,
  },
};
