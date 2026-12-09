import { W, t, at, span, read, finish, back, gap, words, rotor, phrase, cap } from './time-makers.mjs';

/** Hard time: the 24-hour clock, long and overnight durations, timetables, deadlines, units, time zones and journeys. */
const id = n => `hard-time-lesson-${n}`;
const TWO = { steps: 2 }, THREE = { steps: 3 };

const HINT = {
  day: W('After noon, add twelve to the hour on a twelve-hour clock. Before noon the hour stays the same.',
    'Pēc pusdienlaika pieskaiti divpadsmit stundai, ko rāda divpadsmit stundu pulkstenis. Pirms pusdienlaika stunda nemainās.',
    'После полудня прибавь двенадцать к часу на обычном циферблате. До полудня час не меняется.'),
  long: W('Count the whole hours first, then the minutes that are left. Sixty minutes make each hour.',
    'Vispirms saskaiti pilnās stundas, tad atlikušās minūtes. Katrā stundā ir sešdesmit minūtes.',
    'Сначала посчитай целые часы, потом оставшиеся минуты. В каждом часе шестьдесят минут.'),
  night: W('Split the time at midnight. Count up to midnight first, then add the part after it.',
    'Sadali laiku pie pusnakts. Vispirms saskaiti līdz pusnaktij, tad pieskaiti daļu pēc tās.',
    'Раздели время по полуночи. Сначала посчитай до полуночи, потом прибавь остаток.'),
  table: W('Work out when you reach the stop. Then take the first departure that is not earlier than that.',
    'Noskaidro, kad nonāc pieturā. Tad izvēlies pirmo atiešanu, kas nav agrāka par šo laiku.',
    'Выясни, когда окажешься на остановке. Потом бери первое отправление не раньше этого времени.'),
  deadline: W('Start from the deadline and go backwards. Subtract one part of the plan at a time.',
    'Sāc no termiņa un ej atpakaļ. Atņem pa vienai plāna daļai.',
    'Начни с крайнего срока и иди назад. Вычитай по одной части плана.'),
  units: W('An hour has sixty minutes and a minute has sixty seconds. Change the large units first, then add the rest.',
    'Stundā ir sešdesmit minūtes, minūtē sešdesmit sekundes. Vispirms pārvērt lielās vienības, tad pieskaiti pārējo.',
    'В часе шестьдесят минут, в минуте шестьдесят секунд. Сначала переведи крупные единицы, потом добавь остальное.'),
  zones: W('Change every time to one city’s clock first. After that, add or subtract the journey.',
    'Vispirms pārvērt visus laikus vienas pilsētas laikā. Pēc tam pieskaiti vai atņem ceļa laiku.',
    'Сначала приведи все времена ко времени одного города. Потом прибавь или вычти время в пути.'),
  compare: W('Change every duration into minutes before comparing. A longer number of minutes means a longer time.',
    'Pirms salīdzināšanas pārvērt visus ilgumus minūtēs. Vairāk minūšu nozīmē ilgāku laiku.',
    'Перед сравнением переведи все длительности в минуты. Чем больше минут, тем дольше.'),
  chain: W('Add one part of the journey at a time. Write down the clock time after each part.',
    'Pieskaiti pa vienai ceļa daļai. Pēc katras daļas pieraksti, cik rāda pulkstenis.',
    'Прибавляй по одной части пути. После каждой записывай, сколько на часах.'),
  check: W('Work it out yourself before you look at Minka’s answer. No hour holds more than sixty minutes, and no day more than twenty-four hours.',
    'Vispirms aprēķini pats un tikai tad skaties Minkas atbildi. Stundā nav vairāk par sešdesmit minūtēm, diennaktī par divdesmit četrām stundām.',
    'Сначала посчитай сам, а потом сверь с ответом Минки. В часе не больше шестидесяти минут, а в сутках не больше двадцати четырёх часов.'),
};

// ---------- the 24-hour clock ----------
const PERIOD = {
  morning: { en: 'in the morning', lv: 'no rīta', ru: 'утром' },
  noon: { en: 'in the afternoon', lv: 'pēcpusdienā', ru: 'днём' },
  evening: { en: 'in the evening', lv: 'vakarā', ru: 'вечером' },
};
const EVENTS = [
  W('Max’s train leaves', 'Maksa vilciens atiet', 'поезд Макса отходит'),
  W('Anna’s lesson starts', 'Annas nodarbība sākas', 'урок Анны начинается'),
  W('the museum closes', 'muzejs tiek slēgts', 'музей закрывается'),
  W('the match begins', 'spēle sākas', 'матч начинается'),
  W('Anna’s ferry arrives', 'Annas prāmis pienāk', 'паром Анны прибывает'),
  W('the shop opens', 'veikals tiek atvērts', 'магазин открывается'),
];
const periodOf = h => h < 12 ? 'morning' : h < 18 ? 'noon' : 'evening';
let dayAsk = 0;
function day(n, i, o = {}) {
  const h = Math.floor(n / 60), period = PERIOD[periodOf(h)], event = EVENTS[i % EVENTS.length], short = at(h >= 13 ? n - 720 : n);
  const ask = dayAsk++ % 2;
  const q = ask ? W(`The clock shows when ${event.en} ${period.en}. How does a 24-hour timetable write that time?`,
    `Pulkstenis rāda, kad ${event.lv} ${period.lv}. Kā šo laiku pieraksta 24 stundu formātā?`,
    `Часы показывают, когда ${event.ru} ${period.ru}. Как записать это время в 24-часовом формате?`)
    : W(`${cap(event.en)} ${period.en}. The clock shows that time. How is it written in 24-hour time?`,
      `${cap(event.lv)} ${period.lv}. Pulkstenis rāda šo laiku. Kā to pieraksta 24 stundu formātā?`,
      `${cap(event.ru)} ${period.ru}. Часы показывают это время. Как оно записывается в 24-часовом формате?`);
  const exp = h >= 12 ? W(`The dial shows ${short} ${period.en}. Add 12 to the hour, so it is ${at(n)}.`,
    `Ciparnīca rāda ${short} ${period.lv}. Pieskaiti stundai 12, tātad ${at(n)}.`,
    `На циферблате ${short} ${period.ru}. Прибавь к часу 12, получится ${at(n)}.`)
    : W(`The dial shows ${short} ${period.en}. Before noon the hour stays, so it is ${at(n)}.`,
      `Ciparnīca rāda ${short} ${period.lv}. Pirms pusdienlaika stunda nemainās, tātad ${at(n)}.`,
      `На циферблате ${short} ${period.ru}. До полудня час не меняется, значит, ${at(n)}.`);
  const other = h >= 12 ? n - 720 : n + 720;
  return read(n, q, [other, n + 60], { ...o, exp });
}
const half = (n, period) => W(`${at(n)} ${period === 'am' ? 'am' : 'pm'}`, `${at(n)} ${PERIOD[period === 'am' ? 'morning' : periodOf(Math.floor(n / 60) + 12)].lv}`,
  `${at(n)} ${period === 'am' ? 'утра' : periodOf(Math.floor(n / 60) + 12) === 'noon' ? 'дня' : 'вечера'}`);
const twelveOf = (subject, n, o = {}) => {
  const short = n - 720, answer = half(short, 'pm');
  return words(W(`${subject.en} at ${at(n)}. What is that on a 12-hour clock?`, `${subject.lv} ${at(n)}. Kā to pieraksta 12 stundu formātā?`, `${subject.ru} в ${at(n)}. Как это записать в 12-часовом формате?`),
    [answer, half(short + 120, 'pm'), half(short, 'am')],
    W(`${at(n)} is after noon. ${Math.floor(n / 60)} − 12 = ${Math.floor(short / 60)}, so it is ${answer.en}.`,
      `${at(n)} ir pēc pusdienlaika. ${Math.floor(n / 60)} − 12 = ${Math.floor(short / 60)}, tātad ${answer.lv}.`,
      `${at(n)} это после полудня. ${Math.floor(n / 60)} − 12 = ${Math.floor(short / 60)}, значит, ${answer.ru}.`), o);
};

// ---------- durations ----------
const wrongGap = (a, b) => {
  const answer = (b - a + 1440) % 1440, plain = n => Math.floor(n / 60) * 100 + n % 60;
  const guesses = [plain(b) - plain(a), answer + 60, answer - 10, answer + 40, answer + 10];
  return [...new Set(guesses.filter(n => n > 0 && n !== answer))].slice(0, 2);
};
const TRIPS = rotor([
  { min: 60, max: 240, h: [5,24], en: 'Anna’s train to her grandmother leaves at {a} and arrives at {b}. How many minutes is the ride?', lv: 'Annas vilciens pie vecmammas atiet {a} un pienāk {b}. Cik minūšu ilgst brauciens?', ru: 'Поезд Анны к бабушке отходит в {a} и прибывает в {b}. Сколько минут длится поездка?' },
  { min: 90, max: 200, h: [10,23], en: 'Max watches a football match on TV. It starts at {a} and ends at {b}. How many minutes does it last?', lv: 'Makss skatās futbola spēli televizorā. Tā sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Макс смотрит по телевизору футбольный матч. Он начинается в {a} и заканчивается в {b}. Сколько минут он длится?' },
  { min: 60, max: 200, h: [6,22], en: 'Max’s ferry sails at {a} and docks at {b}. How many minutes is the crossing?', lv: 'Maksa prāmis atiet {a} un piestāj {b}. Cik minūšu ilgst pārbrauciens?', ru: 'Паром Макса отходит в {a} и причаливает в {b}. Сколько минут длится переправа?' },
  { min: 90, max: 300, h: [7,16], en: 'Anna’s class trip leaves school at {a} and gets back at {b}. How many minutes is the trip?', lv: 'Annas klases ekskursija izbrauc no skolas {a} un atgriežas {b}. Cik minūšu ilgst ekskursija?', ru: 'Классная экскурсия Анны выезжает от школы в {a} и возвращается в {b}. Сколько минут длится экскурсия?' },
  { min: 90, max: 180, h: [13,22], en: 'Max’s class goes to a concert at the city hall. It starts at {a} and ends at {b}. How many minutes does it last?', lv: 'Maksa klase dodas uz koncertu pilsētas zālē. Tas sākas {a} un beidzas {b}. Cik minūšu tas ilgst?', ru: 'Класс Макса идёт на концерт в городском зале. Он начинается в {a} и заканчивается в {b}. Сколько минут он длится?' },
  { min: 90, max: 300, h: [6,18], en: 'Max’s family sets off for the seaside at {a} and arrives at {b}. How many minutes is the drive?', lv: 'Maksa ģimene dodas uz jūru {a} un ierodas {b}. Cik minūšu ilgst brauciens?', ru: 'Семья Макса выезжает к морю в {a} и приезжает в {b}. Сколько минут длится дорога?' },
  { min: 90, max: 180, h: [10,23], en: 'Anna and Max see a film at the cinema. It begins at {a} and finishes at {b}. How many minutes long is it?', lv: 'Anna un Makss skatās filmu kinoteātrī. Tā sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Анна и Макс смотрят фильм в кинотеатре. Он начинается в {a} и заканчивается в {b}. Сколько минут он идёт?' },
  { min: 60, max: 200, h: [7,18], en: 'Max hikes from the car park at {a} to the lookout tower at {b}. How many minutes is the hike?', lv: 'Makss dodas pārgājienā no stāvlaukuma {a} līdz skatu tornim {b}. Cik minūšu ilgst pārgājiens?', ru: 'Макс идёт в поход от парковки в {a} до смотровой башни в {b}. Сколько минут длится поход?' },
  { min: 90, max: 200, h: [8,19], en: 'Anna’s swimming competition starts at {a} and ends at {b}. How many minutes does it last?', lv: 'Annas peldēšanas sacensības sākas {a} un beidzas {b}. Cik minūšu tās ilgst?', ru: 'Соревнования по плаванию, где плывёт Анна, начинаются в {a} и заканчиваются в {b}. Сколько минут они длятся?' },
  { min: 60, max: 200, h: [8,16], en: 'Anna’s bus ride to the zoo starts at {a} and ends at {b}. How many minutes is the ride?', lv: 'Annas brauciens ar autobusu uz zoodārzu sākas {a} un beidzas {b}. Cik minūšu tas ilgst?', ru: 'Поездка Анны на автобусе в зоопарк начинается в {a} и заканчивается в {b}. Сколько минут длится поездка?' },
  { min: 60, max: 200, h: [8,18], en: 'Max’s bike race starts at {a} and finishes at {b}. How many minutes does the race take?', lv: 'Maksa riteņbraukšanas sacīkstes sākas {a} un beidzas {b}. Cik minūšu ilgst sacīkstes?', ru: 'Велогонка Макса начинается в {a} и заканчивается в {b}. Сколько минут длится гонка?' },
  { min: 60, max: 200, h: [10,21], en: 'Anna’s dance show begins at {a} and ends at {b}. How many minutes is the show?', lv: 'Annas deju uzvedums sākas {a} un beidzas {b}. Cik minūšu ilgst uzvedums?', ru: 'Танцевальное шоу Анны начинается в {a} и заканчивается в {b}. Сколько минут длится шоу?' },
  { min: 60, max: 240, h: [6,18], en: 'Anna’s grandmother’s bus leaves the village at {a} and reaches town at {b}. How many minutes is the journey?', lv: 'Annas vecmāmiņas autobuss atiet no ciema {a} un nonāk pilsētā {b}. Cik minūšu ilgst brauciens?', ru: 'Автобус бабушки Анны отходит из деревни в {a} и приезжает в город в {b}. Сколько минут длится дорога?' },
  { min: 60, max: 180, h: [9,20], en: 'Max’s school play begins at {a} and ends at {b}. How many minutes does it last?', lv: 'Maksa skolas izrāde sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Школьный спектакль Макса начинается в {a} и заканчивается в {b}. Сколько минут он идёт?' }
]);
const NIGHT = rotor([
  { min: 90, max: 700, h: [[17, 24]], en: 'Max’s family takes a night train that leaves at {a} and arrives at {b}. How many minutes is the ride?', lv: 'Maksa ģimene brauc ar nakts vilcienu, kas atiet {a} un pienāk {b}. Cik minūšu ilgst brauciens?', ru: 'Семья Макса едет на ночном поезде, который отходит в {a} и прибывает в {b}. Сколько минут длится поездка?' },
  { min: 40, max: 200, h: [[17, 24]], en: 'Anna stays up for a late film. It starts at {a} and ends at {b}. How many minutes does it last?', lv: 'Anna paliek nomodā vēlai filmai. Tā sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Анна не ложится спать ради позднего фильма. Он начинается в {a} и заканчивается в {b}. Сколько минут он длится?' },
  { min: 90, max: 700, h: [[17, 24]], en: 'Anna’s family takes the overnight ferry. It leaves at {a} and docks at {b}. How many minutes is the crossing?', lv: 'Annas ģimene brauc ar nakts prāmi. Tas atiet {a} un piestāj {b}. Cik minūšu ilgst pārbrauciens?', ru: 'Семья Анны плывёт на ночном пароме. Он отходит в {a} и причаливает в {b}. Сколько минут длится переправа?' },
  { min: 300, max: 700, h: [[17, 24]], en: 'Anna’s sleepover starts at {a} and ends at {b}. How many minutes is that?', lv: 'Annas pārnakšņošana sākas {a} un beidzas {b}. Cik minūšu tas ir?', ru: 'Ночёвка у Анны начинается в {a} и заканчивается в {b}. Сколько это минут?' },
  { min: 40, max: 300, h: [[17, 24]], en: 'Max takes the night bus to the airport. It leaves at {a} and arrives at {b}. How many minutes is the ride?', lv: 'Makss brauc ar nakts autobusu uz lidostu. Tas atiet {a} un pienāk {b}. Cik minūšu ilgst brauciens?', ru: 'Макс едет на ночном автобусе в аэропорт. Он отходит в {a} и приезжает в {b}. Сколько минут длится поездка?' },
  { min: 40, max: 400, h: [[17, 24]], en: 'The cat slips out at {a} and comes back at {b}. For how many minutes is it away?', lv: 'Kaķis izsprūk ārā {a} un atgriežas {b}. Cik minūšu tas ir prom?', ru: 'Кот выскальзывает на улицу в {a} и возвращается в {b}. Сколько минут его не было?' },
  { min: 200, max: 700, h: [[17, 24]], en: 'Max sleeps from {a} to {b}. How many minutes is that?', lv: 'Makss guļ no {a} līdz {b}. Cik minūšu tas ir?', ru: 'Макс спит с {a} до {b}. Сколько это минут?' },
]);
const trip = (a, b, i, o) => gap(a, b, phrase(TRIPS((b - a + 1440) % 1440, a), a, b), wrongGap(a, b), o);
const night = (a, b, i, o) => gap(a, b, phrase(NIGHT((b - a + 1440) % 1440, a), a, b), wrongGap(a, b), o);

const ACTS = rotor([
  { min: 60, max: 200, h: [10,24], en: 'Anna’s film starts at {a} and lasts {d}. When does it end?', lv: 'Annas filma sākas {a} un ilgst {d}. Cikos tā beidzas?', ru: 'Фильм, который смотрит Анна, начинается в {a} и длится {d}. Во сколько он закончится?' },
  { min: 20, max: 150, en: 'Max’s bus leaves at {a} and the ride takes {d}. When does it arrive?', lv: 'Maksa autobuss atiet {a}, un brauciens ilgst {d}. Cikos tas pienāk?', ru: 'Автобус Макса отходит в {a}, ехать {d}. Во сколько он приедет?' },
  { min: 45, max: 150, h: [8,15], en: 'Max’s maths test starts at {a} and lasts {d}. When does it end?', lv: 'Maksa matemātikas pārbaudes darbs sākas {a} un ilgst {d}. Cikos tas beidzas?', ru: 'Контрольная Макса по математике начинается в {a} и длится {d}. Во сколько она закончится?' },
  { min: 60, max: 300, h: [5,24], en: 'Anna’s plane takes off at {a} and is in the air for {d}. When does it land?', lv: 'Annas lidmašīna paceļas {a} un gaisā pavada {d}. Cikos tā nolaižas?', ru: 'Самолёт Анны взлетает в {a} и находится в воздухе {d}. Во сколько он приземлится?' },
  { min: 60, max: 180, h: [8,19], en: 'Max starts a long bike ride at {a}. It lasts {d}. When does he get back?', lv: 'Makss sāk garu izbraucienu ar riteni {a}. Tas ilgst {d}. Cikos viņš atgriežas?', ru: 'Макс отправляется в долгую велопрогулку в {a}. Она длится {d}. Во сколько он вернётся?' },
  { min: 60, max: 150, h: [8,19], en: 'Anna puts a roast chicken in the oven at {a}. It needs {d}. When is it ready?', lv: 'Anna ieliek vistu krāsnī {a}. Tai vajag {d}. Cikos tā ir gatava?', ru: 'Анна ставит курицу в духовку в {a}. Ей нужно {d}. Во сколько она будет готова?' },
  { min: 60, max: 150, h: [9,21], en: 'Max plays in the school concert. It begins at {a} and runs for {d}. When does it finish?', lv: 'Makss spēlē skolas koncertā. Tas sākas {a} un ilgst {d}. Cikos tas beidzas?', ru: 'Макс играет на школьном концерте. Он начинается в {a} и идёт {d}. Во сколько он закончится?' },
  { min: 60, max: 200, h: [6,22], en: 'Anna’s ferry leaves the harbour at {a} and sails for {d}. When does it dock?', lv: 'Annas prāmis atiet no ostas {a} un brauc {d}. Cikos tas piestāj?', ru: 'Паром Анны отходит из порта в {a} и плывёт {d}. Во сколько он причалит?' },
  { min: 60, max: 200, h: [9,19], en: 'The cat show starts at {a} and goes on for {d}. When does it end?', lv: 'Kaķu izstāde sākas {a} un turpinās {d}. Cikos tā beidzas?', ru: 'Выставка кошек начинается в {a} и идёт {d}. Во сколько она закончится?' },
  { min: 60, max: 200, h: [6,18], en: 'Max and Anna take the train to the sea at {a}. The journey takes {d}. When do they get there?', lv: 'Makss un Anna ar vilcienu uz jūru izbrauc {a}. Brauciens ilgst {d}. Cikos viņi ir galā?', ru: 'Макс и Анна едут к морю на поезде, который отходит в {a}. Дорога занимает {d}. Во сколько они приедут?' },
  { min: 45, max: 120, h: [8,20], en: 'Max’s swimming lesson starts at {a} and lasts {d}. When does it end?', lv: 'Maksa peldēšanas nodarbība sākas {a} un ilgst {d}. Cikos tā beidzas?', ru: 'Урок плавания у Макса начинается в {a} и длится {d}. Во сколько он закончится?' },
  { min: 60, max: 300, h: [5,20], en: 'Anna’s train to the mountains leaves at {a} and the journey takes {d}. When does it arrive?', lv: 'Annas vilciens uz kalniem atiet {a}, un brauciens ilgst {d}. Cikos tas pienāk?', ru: 'Поезд Анны в горы отходит в {a}, дорога занимает {d}. Во сколько он приедет?' },
  { min: 60, max: 150, h: [14,21], en: 'Max starts his homework at {a} and works for {d}. When does he finish?', lv: 'Makss sāk mājasdarbus {a} un strādā {d}. Cikos viņš beidz?', ru: 'Макс начинает делать уроки в {a} и работает {d}. Во сколько он закончит?' }
]);
const wrongTime = n => [n + 60, n - 20];
const lasts = (a, d, i, o) => finish(a, d, phrase(ACTS(d, a), a, undefined, d, true), wrongTime(a + d), o);

const LATEST = rotor([
  { min: 20, max: 120, h: [8,20], en: 'Max has to be at the library at {a}. The trip takes {d}. When must he leave?', lv: 'Maksam jābūt bibliotēkā {a}. Ceļš aizņem {d}. Cikos viņam jāiziet?', ru: 'Максу нужно быть в библиотеке в {a}. Дорога занимает {d}. Во сколько ему нужно выйти?' },
  { min: 60, max: 200, h: [11,21], en: 'Anna’s family wants the roast on the table at {a}. It needs {d}. When must it go into the oven?', lv: 'Annas ģimene vēlas, lai cepetis būtu galdā {a}. Tam vajag {d}. Cikos tas jāieliek krāsnī?', ru: 'Семья Анны хочет, чтобы жаркое было на столе в {a}. Ему нужно {d}. Во сколько его нужно поставить в духовку?' },
  { min: 20, max: 100, h: [8,20], en: 'Anna’s match starts at {a}. The walk to the pitch takes {d}. When must she leave?', lv: 'Annas spēle sākas {a}. Ceļš līdz laukumam aizņem {d}. Cikos viņai jāiziet?', ru: 'Матч Анны начинается в {a}. Дорога до поля занимает {d}. Во сколько ей нужно выйти?' },
  { min: 40, max: 240, en: 'Check-in closes at {a}. The drive to the airport takes {d}. When must Max’s family leave?', lv: 'Reģistrācija beidzas {a}. Brauciens uz lidostu aizņem {d}. Cikos Maksa ģimenei jāizbrauc?', ru: 'Регистрация заканчивается в {a}. Дорога в аэропорт занимает {d}. Во сколько семье Макса нужно выехать?' },
  { min: 20, max: 100, h: [10,23], en: 'The film starts at {a}. The bus ride to the cinema takes {d}. When must Max catch the bus?', lv: 'Filma sākas {a}. Brauciens ar autobusu uz kinoteātri aizņem {d}. Cikos Maksam jāuzkāpj autobusā?', ru: 'Фильм начинается в {a}. Дорога на автобусе до кинотеатра занимает {d}. Во сколько Максу нужно сесть в автобус?' },
  { min: 30, max: 200, h: [6,22], en: 'The ferry sails at {a}. Anna’s family needs {d} to reach the harbour. When must they leave home?', lv: 'Prāmis atiet {a}. Annas ģimenei līdz ostai vajag {d}. Cikos viņiem jāiziet no mājām?', ru: 'Паром отходит в {a}. Семье Анны до порта нужно {d}. Во сколько им нужно выйти из дома?' },
  { min: 20, max: 120, h: [5,23], en: 'Max’s train leaves at {a}, and the station is {d} away. When must he set off?', lv: 'Maksa vilciens atiet {a}, un līdz stacijai ir {d}. Cikos viņam jādodas ceļā?', ru: 'Поезд Макса отходит в {a}, а до вокзала {d} пути. Во сколько ему нужно отправиться?' },
  { min: 30, max: 120, h: [8,22], en: 'Anna must hand in her project at {a}. She still needs {d} of work. When must she start?', lv: 'Annai projekts jāiesniedz {a}. Viņai vēl vajag {d} darba. Cikos viņai jāsāk?', ru: 'Анна должна сдать проект в {a}. Ей ещё нужно {d} работы. Во сколько ей нужно начать?' },
  { min: 20, max: 120, h: [8,19], en: 'The cat’s vet appointment is at {a}. The car trip takes {d}. When must they leave?', lv: 'Kaķa vizīte pie veterinārā ir {a}. Brauciens ar mašīnu aizņem {d}. Cikos viņiem jāizbrauc?', ru: 'Приём у ветеринара для кота в {a}. Дорога на машине занимает {d}. Во сколько им нужно выехать?' },
  { min: 40, max: 300, h: [[22, 24], [0, 6]], en: 'Check-in for the early flight closes at {a}. The drive to the airport takes {d}. When must Anna’s family leave?', lv: 'Reģistrācija agrajam reisam beidzas {a}. Brauciens uz lidostu aizņem {d}. Cikos Annas ģimenei jāizbrauc?', ru: 'Регистрация на ранний рейс заканчивается в {a}. Дорога в аэропорт занимает {d}. Во сколько семье Анны нужно выехать?' },
  { min: 20, max: 120, h: [[22, 24], [0, 6]], en: 'The night train leaves at {a}. The taxi to the station takes {d}. When must Max’s family set off?', lv: 'Nakts vilciens atiet {a}. Taksis līdz stacijai brauc {d}. Cikos Maksa ģimenei jādodas ceļā?', ru: 'Ночной поезд отходит в {a}. Такси до вокзала едет {d}. Во сколько семье Макса нужно выехать?' },
  { min: 20, max: 80, h: [[22, 24], [0, 6]], en: 'The New Year fireworks start at {a}. The walk to the beach takes {d}. When must Anna set off?', lv: 'Jaungada salūts sākas {a}. Ceļš līdz pludmalei aizņem {d}. Cikos Annai jādodas ceļā?', ru: 'Новогодний салют начинается в {a}. Дорога до пляжа занимает {d}. Во сколько Анне нужно выйти?' },
  { min: 20, max: 100, h: [9,20], en: 'Anna must be at her piano lesson at {a}. The bus ride takes {d}. When must she leave?', lv: 'Annai jābūt klavierstundā {a}. Brauciens ar autobusu aizņem {d}. Cikos viņai jāiziet?', ru: 'Анне нужно быть на уроке фортепиано в {a}. Дорога на автобусе занимает {d}. Во сколько ей нужно выйти?' },
  { min: 20, max: 90, h: [8,20], en: 'Max’s football training starts at {a}. The ride to the field takes {d}. When must he set off?', lv: 'Maksa futbola treniņš sākas {a}. Brauciens ar riteni līdz laukumam aizņem {d}. Cikos viņam jādodas ceļā?', ru: 'Тренировка Макса по футболу начинается в {a}. Дорога до поля на велосипеде занимает {d}. Во сколько ему нужно выехать?' }
]);
const leave = (end, d, i, o) => back(end, d, phrase(LATEST(d, end), end, undefined, d, true), [end - d + 60, end - d + 20], o);

// ---------- timetables ----------
const nextTrain = words(W('Trains leave at 8:10, 8:40 and 9:25. Max reaches the station at 8:45. Which is the first train Max can take?',
  'Vilcieni atiet 8:10, 8:40 un 9:25. Makss ierodas stacijā 8:45. Kurš ir tuvākais vilciens, ko viņš var paspēt?',
  'Поезда отходят в 8:10, 8:40 и 9:25. Макс приходит на вокзал в 8:45. На какой ближайший поезд он успеет?'),
  ['9:25', '8:40', '8:10'], W('8:10 and 8:40 are earlier than 8:45. The first later train leaves at 9:25.',
    '8:10 un 8:40 ir agrāk par 8:45. Pirmais vilciens pēc tam atiet 9:25.',
    '8:10 и 8:40 раньше, чем 8:45. Первый поезд после этого отходит в 9:25.'));
const WAITS = rotor([
  { en: 'Anna’s train arrives at {a}. The next bus leaves at {b}. How many minutes does Anna wait?', lv: 'Annas vilciens pienāk {a}. Nākamais autobuss atiet {b}. Cik minūšu Anna gaida?', ru: 'Поезд Анны прибывает в {a}. Следующий автобус отходит в {b}. Сколько минут Анна ждёт?' },
  { en: 'The ferry docks at {a}, and Max’s bus home leaves at {b}. How long does he wait, in minutes?', lv: 'Prāmis piestāj {a}, un Maksa autobuss uz mājām atiet {b}. Cik minūšu viņš gaida?', ru: 'Паром причаливает в {a}, а автобус Макса домой отходит в {b}. Сколько минут он ждёт?' },
  { en: 'Anna steps off the tram at {a}. The next bus leaves at {b}. How many minutes must she wait?', lv: 'Anna izkāpj no tramvaja {a}. Nākamais autobuss atiet {b}. Cik minūšu viņai jāgaida?', ru: 'Анна выходит из трамвая в {a}. Следующий автобус отходит в {b}. Сколько минут ей ждать?' },
  { en: 'Max’s family lands at {a}. The airport shuttle leaves at {b}. How many minutes is the wait?', lv: 'Maksa ģimene nolaižas {a}. Lidostas autobuss atiet {b}. Cik minūšu ir jāgaida?', ru: 'Семья Макса приземляется в {a}. Автобус из аэропорта отходит в {b}. Сколько минут нужно ждать?' },
  { h: [10,23], en: 'Anna arrives at the cinema at {a}, but the doors open at {b}. How many minutes does she wait outside?', lv: 'Anna ierodas kinoteātrī {a}, bet durvis atveras {b}. Cik minūšu viņa gaida ārā?', ru: 'Анна приходит в кинотеатр в {a}, а двери открываются в {b}. Сколько минут она ждёт на улице?' },
  { en: 'Max reaches the bus stop at {a}, but the bus comes at {b}. How many minutes does he wait?', lv: 'Makss pienāk pie pieturas {a}, bet autobuss atbrauc {b}. Cik minūšu viņš gaida?', ru: 'Макс подходит к остановке в {a}, а автобус приезжает в {b}. Сколько минут он ждёт?' },
  { en: 'Anna’s class reaches the station at {a}. The train to the museum leaves at {b}. How many minutes does the class wait?', lv: 'Annas klase ierodas stacijā {a}. Vilciens uz muzeju atiet {b}. Cik minūšu klase gaida?', ru: 'Класс Анны приходит на вокзал в {a}. Поезд в музей отходит в {b}. Сколько минут класс ждёт?' },
  { en: 'Max finishes packing at {a}, and the taxi comes at {b}. How many spare minutes does he have?', lv: 'Makss pabeidz pakoties {a}, un taksometrs atbrauc {b}. Cik rezerves minūšu viņam ir?', ru: 'Макс заканчивает собираться в {a}, а такси приезжает в {b}. Сколько запасных минут у него есть?' },
]);
const change = (a, b, i, o) => gap(a, b, phrase(WAITS(b - a, a), a, b), wrongGap(a, b), o);
const walkTo = words(W('Buses leave at 13:05, 13:35 and 14:05. Anna’s train arrives at 13:20 and the walk to the stop takes 20 minutes. Which is the first bus Anna can catch?',
  'Autobusi atiet 13:05, 13:35 un 14:05. Annas vilciens pienāk 13:20, un līdz pieturai jāiet 20 minūtes. Kurš ir pirmais autobuss, ko Anna var paspēt?',
  'Автобусы отходят в 13:05, 13:35 и 14:05. Поезд Анны прибывает в 13:20, до остановки идти 20 минут. Какой первый автобус успеет поймать Анна?'),
  ['14:05', '13:35', '13:05'], W('13:20 + 20 min = 13:40 at the stop. The first bus after that leaves at 14:05.',
    '13:20 + 20 min = 13:40 pieturā. Pirmais autobuss pēc tam atiet 14:05.',
    '13:20 + 20 мин = 13:40 на остановке. Первый автобус после этого отходит в 14:05.'), TWO);
const twoRoutes = words(W('Anna can go by train or by bus. A train runs from 7:40 to 8:55. A bus runs from 8:05 to 9:15. Which ride is shorter, and by how much?', 'Anna var braukt ar vilcienu vai autobusu. Vilciens brauc no 7:40 līdz 8:55. Autobuss brauc no 8:05 līdz 9:15. Kurš brauciens ir īsāks un par cik?', 'Анна может поехать на поезде или на автобусе. Поезд идёт с 7:40 до 8:55. Автобус идёт с 8:05 до 9:15. Какая поездка короче и на сколько?'),
  [W('The bus, by 5 minutes', 'Autobuss, par 5 minūtēm', 'Автобус, на 5 минут'), W('The train, by 5 minutes', 'Vilciens, par 5 minūtēm', 'Поезд, на 5 минут'), W('The bus, by 25 minutes', 'Autobuss, par 25 minūtēm', 'Автобус, на 25 минут')],
  W('The train takes 75 min and the bus takes 70 min. 75 − 70 = 5, so the bus is shorter.',
    'Vilciens brauc 75 min, autobuss 70 min. 75 − 70 = 5, tātad autobusa brauciens ir īsāks.',
    'Поезд едет 75 мин, автобус 70 мин. 75 − 70 = 5, значит, автобус быстрее.'), THREE);

// ---------- deadlines ----------
const film = words(W('Max and Anna go to a film that starts at 19:00. The bus ride takes 35 minutes and buying a ticket takes 15 minutes. What is the latest time to leave home?', 'Makss un Anna dodas uz filmu, kas sākas 19:00. Brauciens ar autobusu aizņem 35 minūtes, biļetes pirkšana 15 minūtes. Cikos vēlākais jāiziet no mājām?', 'Макс и Анна идут на фильм, который начинается в 19:00. Автобус едет 35 минут, а покупка билета занимает 15 минут. Когда самое позднее выйти из дома?'),
  ['18:10', '18:25', '18:40'], W('Go back from 19:00. 19:00 − 15 min = 18:45, then 18:45 − 35 min = 18:10.',
    'Ej atpakaļ no 19:00. 19:00 − 15 min = 18:45, tad 18:45 − 35 min = 18:10.',
    'Иди назад от 19:00. 19:00 − 15 мин = 18:45, затем 18:45 − 35 мин = 18:10.'), TWO);
const flight = words(W('A flight is at 14:00. Anna must be at the airport 90 minutes early, the drive takes 35 minutes and packing takes 20 minutes. When must packing start?',
  'Lidojums ir 14:00. Annai jābūt lidostā 90 minūtes agrāk, brauciens aizņem 35 minūtes, somas kravāšana 20 minūtes. Cikos jāsāk kravāt?',
  'Рейс в 14:00. Анне нужно быть в аэропорту за 90 минут, ехать 35 минут, а сборы занимают 20 минут. Когда начинать сборы?'),
  ['11:35', '11:55', '12:15'], W('Go back one part at a time. 14:00 − 90 min = 12:30, 12:30 − 35 min = 11:55, 11:55 − 20 min = 11:35.',
    'Ej atpakaļ pa vienai daļai. 14:00 − 90 min = 12:30, 12:30 − 35 min = 11:55, 11:55 − 20 min = 11:35.',
    'Иди назад по частям. 14:00 − 90 мин = 12:30, 12:30 − 35 мин = 11:55, 11:55 − 20 мин = 11:35.'), THREE);

// ---------- units ----------
const count = (q, answer, others, exp, o) => words(q, [answer, ...others].map(String), exp, o);
const seconds = count(W('Anna’s favourite song lasts 3 minutes 50 seconds. How many seconds is that?', 'Annas mīļākā dziesma ilgst 3 minūtes 50 sekundes. Cik sekunžu tas ir?', 'Любимая песня Анны длится 3 минуты 50 секунд. Сколько это секунд?'),
  230, [350, 180], W('3 × 60 = 180 seconds, and 180 + 50 = 230 seconds.', '3 × 60 = 180 sekundes, un 180 + 50 = 230 sekundes.', '3 × 60 = 180 секунд, а 180 + 50 = 230 секунд.'), TWO);
const halfHour = count(W('Max’s drawing lesson lasts 1.5 hours. How many minutes is that?', 'Maksa zīmēšanas nodarbība ilgst 1,5 stundas. Cik minūšu tas ir?', 'Урок рисования у Макса длится 1,5 часа. Сколько это минут?'),
  90, [150, 65], W('One hour is 60 minutes and half an hour is 30. 60 + 30 = 90 minutes.', 'Vienā stundā ir 60 minūtes, pusstundā 30. 60 + 30 = 90 minūtes.', 'В часе 60 минут, в получасе 30. 60 + 30 = 90 минут.'));
const toSplit = words(W('Max’s family hike takes 100 minutes. How many hours and minutes is that?', 'Maksa ģimenes pārgājiens ilgst 100 minūšu. Cik tas ir stundās un minūtēs?', 'Семейный поход Макса длится 100 минут. Сколько это в часах и минутах?'),
  [W('1 h 40 min', '1 h 40 min', '1 ч 40 мин'), W('1 h 20 min', '1 h 20 min', '1 ч 20 мин'), W('2 h 40 min', '2 h 40 min', '2 ч 40 мин')],
  W('One hour is 60 minutes. 100 − 60 = 40, so it is 1 h 40 min.', 'Vienā stundā ir 60 minūtes. 100 − 60 = 40, tātad 1 h 40 min.', 'В одном часе 60 минут. 100 − 60 = 40, значит, 1 ч 40 мин.'), TWO);
const quarter = count(W('Anna watches a video that lasts 2.25 hours. How many minutes is that?', 'Anna skatās videoklipu, kas ilgst 2,25 stundas. Cik minūšu tas ir?', 'Анна смотрит видео, которое длится 2,25 часа. Сколько это минут?'),
  135, [145, 225], W('Two hours are 120 minutes. A quarter of an hour is 15, and 120 + 15 = 135.', 'Divās stundās ir 120 minūtes. Ceturtdaļstunda ir 15, un 120 + 15 = 135.', 'В двух часах 120 минут. Четверть часа — это 15, а 120 + 15 = 135.'), TWO);
const hourSeconds = count(W('Max times a race. It takes 1 hour 5 minutes 30 seconds. How many seconds is that?', 'Makss nomērīja savu skrējienu. Tas ilgst 1 stundu 5 minūtes 30 sekundes. Cik sekunžu tas ir?', 'Макс засёк забег. Он длится 1 час 5 минут 30 секунд. Сколько это секунд?'),
  3930, [3630, 1530], W('1 hour 5 minutes is 65 minutes. 65 × 60 = 3900, and 3900 + 30 = 3930.', '1 stunda 5 minūtes ir 65 minūtes. 65 × 60 = 3900, un 3900 + 30 = 3930.', '1 час 5 минут — это 65 минут. 65 × 60 = 3900, а 3900 + 30 = 3930.'), THREE);

// ---------- time zones ----------
const ASK = {
  riga: [
    (t0) => W(`Riga is 2 hours ahead of London. It is ${t0} in London. What time is it in Riga?`, `Rīga ir 2 stundas priekšā Londonai. Londonā ir ${t0}. Cik pulkstenis ir Rīgā?`, `Рига впереди Лондона на 2 часа. В Лондоне ${t0}. Сколько сейчас в Риге?`),
    (t0) => W(`Anna’s cousin in London phones at ${t0}, London time. Riga is 2 hours ahead. What time is it in Riga?`, `Annas māsīca Londonā zvana ${t0} pēc Londonas laika. Rīga ir 2 stundas priekšā. Cik tad pulkstenis ir Rīgā?`, `Двоюродная сестра Анны звонит из Лондона в ${t0} по лондонскому времени. Рига впереди на 2 часа. Сколько тогда в Риге?`),
    (t0) => W(`A match in London starts at ${t0}, London time. Riga is 2 hours ahead. What is the start time in Riga?`, `Spēle Londonā sākas ${t0} pēc Londonas laika. Rīga ir 2 stundas priekšā. Cikos tā sākas pēc Rīgas laika?`, `Матч в Лондоне начинается в ${t0} по лондонскому времени. Рига впереди на 2 часа. Во сколько он начнётся по рижскому времени?`),
    (t0) => W(`Max sees that London’s clock shows ${t0}. Riga’s clocks run 2 hours ahead. What do they show?`, `Makss redz, ka Londonas pulkstenis rāda ${t0}. Rīgas pulksteņi iet 2 stundas uz priekšu. Ko tie rāda?`, `Макс видит, что в Лондоне на часах ${t0}. Рижские часы впереди на 2 часа. Что они показывают?`),
  ],
  london: [
    (t0) => W(`Riga is 2 hours ahead of London. It is ${t0} in Riga. What time is it in London?`, `Rīga ir 2 stundas priekšā Londonai. Rīgā ir ${t0}. Cik pulkstenis ir Londonā?`, `Рига впереди Лондона на 2 часа. В Риге ${t0}. Сколько сейчас в Лондоне?`),
    (t0) => W(`Max in Riga calls London at ${t0}, Riga time. Riga is 2 hours ahead of London. What time is it in London?`, `Makss Rīgā zvana uz Londonu ${t0} pēc Rīgas laika. Rīga ir 2 stundas priekšā Londonai. Cik tad pulkstenis ir Londonā?`, `Макс из Риги звонит в Лондон в ${t0} по рижскому времени. Рига впереди Лондона на 2 часа. Сколько тогда в Лондоне?`),
    (t0) => W(`Anna’s flight from Riga leaves at ${t0}, Riga time. London is 2 hours behind Riga. What time is that in London?`, `Annas lidojums no Rīgas paceļas ${t0} pēc Rīgas laika. Londona ir 2 stundas aiz Rīgas. Cik tad pulkstenis ir Londonā?`, `Рейс Анны из Риги вылетает в ${t0} по рижскому времени. Лондон отстаёт от Риги на 2 часа. Сколько тогда в Лондоне?`),
  ],
  berlin: [
    (t0) => W(`Berlin is 1 hour behind Riga. It is ${t0} in Riga. What time is it in Berlin?`, `Berlīne ir 1 stundu aiz Rīgas. Rīgā ir ${t0}. Cik pulkstenis ir Berlīnē?`, `Берлин отстаёт от Риги на 1 час. В Риге ${t0}. Сколько сейчас в Берлине?`),
    (t0) => W(`Max’s uncle in Berlin lives 1 hour behind Riga. When Max’s clock shows ${t0}, what does his uncle’s clock show?`, `Maksa onkulis Berlīnē dzīvo 1 stundu aiz Rīgas. Kad Maksa pulkstenis rāda ${t0}, ko rāda onkuļa pulkstenis?`, `Дядя Макса живёт в Берлине, это на 1 час позади Риги. Когда на часах Макса ${t0}, что показывают часы дяди?`),
  ],
};
let askCount = { riga: 0, london: 0, berlin: 0 };
const ask = (kind, t0) => ASK[kind][askCount[kind]++ % ASK[kind].length](t0);
const toRiga = (london, i, o) => finish(london, 120, ask('riga', at(london)), [london - 120, london + 60], o);
const toLondon = (riga, i, o) => back(riga, 120, ask('london', at(riga)), [riga + 120, riga - 60], o);
const toBerlin = (riga, i, o) => back(riga, 60, ask('berlin', at(riga)), [riga + 60, riga - 120], o);
const plane = (leaveAt, hoursInAir, o) => {
  const lands = leaveAt + hoursInAir * 60 + 120;
  return words(W(`Riga is 2 hours ahead of London. Anna’s plane leaves London at ${at(leaveAt)} London time and flies ${hoursInAir} hours. What is the time in Riga when it lands?`,
    `Rīgā pulkstenis ir 2 stundas priekšā Londonai. Annas lidmašīna paceļas Londonā ${at(leaveAt)} pēc Londonas laika un lido ${hoursInAir} stundas. Cik pulkstenis ir Rīgā, kad tā nolaižas?`,
    `В Риге время на 2 часа впереди Лондона. Самолёт Анны вылетает из Лондона в ${at(leaveAt)} по лондонскому времени и летит ${hoursInAir} часа. Сколько времени в Риге при посадке?`),
    [at(lands), at(lands - 120), at(lands - 240)],
    W(`${at(leaveAt)} + ${hoursInAir} h = ${at(leaveAt + hoursInAir * 60)} in London. Add 2 h for Riga: ${at(lands)}.`,
      `${at(leaveAt)} + ${hoursInAir} h = ${at(leaveAt + hoursInAir * 60)} Londonā. Rīgai pieskaiti 2 h: ${at(lands)}.`,
      `${at(leaveAt)} + ${hoursInAir} ч = ${at(leaveAt + hoursInAir * 60)} в Лондоне. Для Риги прибавь 2 ч: ${at(lands)}.`), { ...THREE, ...o });
};

// ---------- comparing ----------
const NAMES = { max: W('Max’s film', 'Maksa filma', 'Фильм Макса'), anna: W('Anna’s film', 'Annas filma', 'Фильм Анны') };
const longer = (hm, plain, o) => {
  const [h, m] = hm, total = h * 60 + m, maxWins = total > plain, diff = Math.abs(total - plain);
  const pick = (name, n) => W(`${name.en}, by ${n} min`, `${name.lv}, par ${n} min`, `${name.ru}, на ${n} мин`);
  const win = maxWins ? NAMES.max : NAMES.anna, lose = maxWins ? NAMES.anna : NAMES.max;
  return words(W(`Max’s film lasts ${h} h ${m} min. Anna’s film lasts ${plain} min. Which film is longer, and by how much?`,
    `Maksa filma ilgst ${h} h ${m} min. Annas filma ilgst ${plain} min. Kura filma ir garāka un par cik?`,
    `Фильм Макса длится ${h} ч ${m} мин. Фильм Анны длится ${plain} мин. Какой фильм длиннее и на сколько?`),
    [pick(win, diff), pick(lose, diff), pick(win, diff + 40)],
    W(`${h} h ${m} min = ${total} min. The two films differ by ${Math.max(total, plain)} − ${Math.min(total, plain)} = ${diff} min.`,
      `${h} h ${m} min = ${total} min. Filmas atšķiras par ${Math.max(total, plain)} − ${Math.min(total, plain)} = ${diff} min.`,
      `${h} ч ${m} мин = ${total} мин. Фильмы отличаются на ${Math.max(total, plain)} − ${Math.min(total, plain)} = ${diff} мин.`), { ...TWO, ...o });
};
const filmOrShow = words(W('Max can watch a film that lasts 1 hour or a show that lasts 50 minutes. Which one is longer?', 'Makss var skatīties filmu, kas ilgst 1 stundu, vai izrādi, kas ilgst 50 minūtes. Kas ilgst ilgāk?', 'Макс может посмотреть фильм на 1 час или спектакль на 50 минут. Что длится дольше?'),
  [W('The film', 'Filma', 'Фильм'), W('The show', 'Izrāde', 'Спектакль'), W('They are equal', 'Abas ilgst vienādi', 'Они равны')],
  W('1 hour is 60 minutes, and 60 is more than 50. The film is longer.', '1 stunda ir 60 minūtes, un 60 ir vairāk nekā 50. Filma ilgst ilgāk.', '1 час — это 60 минут, а 60 больше, чем 50. Фильм длится дольше.'));
const threeWays = words(W('Anna plans a trip. A ride takes 2 h 5 min, a flight 135 minutes and a ferry 2.5 hours. Which one is the shortest?', 'Anna plāno ceļojumu. Brauciens ilgst 2 h 5 min, lidojums 135 minūtes, prāmis 2,5 stundas. Kurš ir visīsākais?', 'Анна планирует поездку. Поездка длится 2 ч 5 мин, перелёт 135 минут, паром 2,5 часа. Что из этого самое короткое?'),
  [W('The ride', 'Brauciens', 'Поездка'), W('The flight', 'Lidojums', 'Перелёт'), W('The ferry', 'Prāmis', 'Паром')],
  W('2 h 5 min = 125 min and 2.5 h = 150 min. The smallest of 125, 135 and 150 is 125.',
    '2 h 5 min = 125 min un 2,5 h = 150 min. Mazākais no 125, 135 un 150 ir 125.',
    '2 ч 5 мин = 125 мин и 2,5 ч = 150 мин. Меньшее из 125, 135 и 150 — это 125.'), THREE);

// ---------- journeys ----------
const journey = (start, parts, q, o) => {
  const times = parts.reduce((out, minutes) => [...out, out.at(-1) + minutes], [start]), end = times.at(-1);
  const chain = parts.map((minutes, i) => `${at(times[i])} + ${minutes} min = ${at(times[i + 1])}`).join('. ');
  return words(q, [at(end), at(end - parts.at(-1)), at(end + 40)],
    W(`Add one part at a time. ${chain}.`, `Pieskaiti pa vienai daļai. ${chain}.`, `Прибавляй по частям. ${chain.replaceAll(' min', ' мин')}.`), o);
};
const trainThenWalk = journey(t(9, 15), [50, 20], W('Max boards a train at 9:15 for 50 minutes, then walks 20 minutes. When does Max arrive?',
  'Makss 9:15 iekāpj vilcienā, brauc 50 minūtes un tad 20 minūtes iet. Cikos Makss ierodas?',
  'Макс в 9:15 садится в поезд на 50 минут, потом 20 минут идёт. Во сколько Макс прибудет?'), TWO);
const waitBetween = journey(t(11, 40), [35, 12, 28], W('Anna rides 35 minutes from 11:40, waits 12 minutes and rides 28 minutes more. When does Anna arrive?',
  'Anna no 11:40 brauc 35 minūtes, 12 minūtes gaida un brauc vēl 28 minūtes. Cikos Anna ierodas?',
  'Анна с 11:40 едет 35 минут, 12 минут ждёт и едет ещё 28 минут. Во сколько Анна прибудет?'), THREE);
const ferryTrip = journey(t(15, 25), [45, 20, 75], W('Anna’s bus leaves at 15:25 and takes 45 minutes. Anna waits 20 minutes for the ferry, and the crossing takes 75 minutes. When does Anna arrive?',
  'Annas autobuss atiet 15:25 un brauc 45 minūtes. Prāmi Anna gaida 20 minūtes, un pārbrauciens ilgst 75 minūtes. Cikos Anna ir galā?',
  'Автобус Анны отходит в 15:25 и едет 45 минут. Паром Анна ждёт 20 минут, а переправа длится 75 минут. Во сколько Анна будет на месте?'), THREE);
const lateRide = journey(t(22, 30), [55, 15, 80], W('From 22:30 Max rides 55 minutes, waits 15 minutes and rides 80 minutes. When does Max get home?',
  'No 22:30 Makss brauc 55 minūtes, 15 minūtes gaida un brauc vēl 80 minūtes. Cikos Makss būs mājās?',
  'С 22:30 Макс едет 55 минут, 15 минут ждёт и едет ещё 80 минут. Во сколько Макс будет дома?'), THREE);

// ---------- checking Minka ----------
const MINKA_GAP = [
  (a, b, claim) => W(`Minka says that from ${a} to ${b} is ${claim} minutes. How many minutes is it really?`, `Minka saka, ka no ${a} līdz ${b} ir ${claim} min. Cik minūšu tas ir patiesībā?`, `Минка говорит, что с ${a} до ${b} проходит ${claim} мин. Сколько минут на самом деле?`),
  (a, b, claim) => W(`Minka counted ${claim} minutes from ${a} to ${b}. How many minutes is it really?`, `Minka no ${a} līdz ${b} saskaitīja ${claim} min. Cik minūšu tas ir patiesībā?`, `Минка насчитала ${claim} мин с ${a} до ${b}. Сколько минут на самом деле?`),
  (a, b, claim) => W(`The cat’s nap ran from ${a} to ${b}. Minka says it was ${claim} minutes. How many minutes was it really?`, `Kaķa snauda ilga no ${a} līdz ${b}. Minka saka, ka tās bija ${claim} min. Cik minūšu tās bija patiesībā?`, `Сон кота шёл с ${a} до ${b}. Минка говорит, что это ${claim} мин. Сколько минут было на самом деле?`),
];
let minkaGapCount = 0;
const minkaGap = (a, b, claim, o) => gap(a, b, MINKA_GAP[minkaGapCount++ % MINKA_GAP.length](at(a), at(b), claim), [claim, ((b - a + 1440) % 1440) + 10], { ...TWO, ...o });
const MINKA_END = [
  (a, s, claim) => W(`A show at ${a} runs ${s.en}. Minka says it ends at ${claim}. When does it really end?`, `Izrāde ${a} ilgst ${s.lv}. Minka saka, ka beigas ir ${claim}. Cikos tā beidzas patiesībā?`, `Спектакль в ${a} идёт ${s.ru}. Минка говорит, что конец в ${claim}. Во сколько он на самом деле?`),
  (a, s, claim) => W(`A film starts at ${a} and lasts ${s.en}. Minka says it ends at ${claim}. When does it really end?`, `Filma sākas ${a} un ilgst ${s.lv}. Minka saka, ka tā beidzas ${claim}. Cikos tā beidzas patiesībā?`, `Фильм начинается в ${a} и длится ${s.ru}. Минка говорит, что он заканчивается в ${claim}. Во сколько он на самом деле заканчивается?`),
  (a, s, claim) => W(`Max’s bus leaves at ${a} and rides for ${s.en}. Minka says it arrives at ${claim}. When does it really arrive?`, `Maksa autobuss atiet ${a} un brauc ${s.lv}. Minka saka, ka tas pienāk ${claim}. Cikos tas pienāk patiesībā?`, `Автобус Макса отходит в ${a} и едет ${s.ru}. Минка говорит, что он приедет в ${claim}. Во сколько он приедет на самом деле?`),
];
let minkaEndCount = 0;
const minkaEnd = (a, d, claim, o) => {
  const s = span(d), n = a + d;
  return finish(a, d, MINKA_END[minkaEndCount++ % MINKA_END.length](at(a), s, claim), [n + 60, n - 20], { ...TWO, ...o });
};
const minkaRead = day(t(18, 25), 3);
minkaRead.q = W('Minka writes this evening time as 6:25 on a 24-hour timetable. What should it say?',
  'Minka šo vakara laiku 24 stundu formātā pierakstīja kā 6:25. Kā tam jābūt?',
  'Минка записала это вечернее время в 24-часовом формате как 6:25. Как должно быть?');

const clockDaily = [
  i => trip(t(8 + i % 10, 20 + 5 * (i % 7)), t(10 + i % 10, 10 + 5 * (i % 5)), i),
  i => lasts(t(9 + i % 9, 10 + 5 * (i % 8)), 75 + 5 * (i % 9), i),
  i => night(t(21 + i % 3, 5 * (i % 10 + 1)), t(1 + i % 6, 5 * (i % 7)), i),
];

export const HARD_TIME = {
  [id(1)]: {
    title: W('The 24-hour clock', '24 stundu pulkstenis', 'Сутки в 24 часа'),
    description: W('Move between morning, afternoon and 24-hour times.', 'Pārej no rīta un vakara laikiem uz 24 stundu pierakstu.', 'Переводи утро, день и вечер в 24-часовой формат.'),
    challenge: { title: W('Over the noon line', 'Pāri pusdienlaikam', 'Через полдень'), description: W('Time a stretch that starts before noon and ends after it.', 'Izmēri laiku, kas sākas pirms pusdienlaika un beidzas pēc tā.', 'Измерь отрезок от времени до полудня до времени после.') },
    hint: HINT.day,
    puzzles: [
      day(t(15, 15), 0),
      day(t(17, 30), 1),
      day(t(7, 40), 5),
      twelveOf(W('A bus leaves', 'Autobuss atiet', 'Автобус отходит'), t(14, 20)),
      day(t(20, 10), 3),
      day(t(16, 45), 4),
      day(t(22, 35), 4, TWO),
      trip(t(11, 30), t(14, 15), 3, TWO),
      day(t(19, 50), 1),
      day(t(9, 5), 1),
    ],
    daily: i => day(t(13 + i % 10, 5 * (i % 11 + 1)), [0, 3, 4][i % 3]),
  },
  [id(2)]: {
    title: W('Longer than an hour', 'Ilgāk par stundu', 'Дольше часа'),
    description: W('Handle durations given in hours and minutes together.', 'Rēķini ar ilgumiem, kuros ir gan stundas, gan minūtes.', 'Считай длительности из часов и минут.'),
    challenge: { title: W('Almost three hours', 'Gandrīz trīs stundas', 'Почти три часа'), description: W('Measure a long trip with awkward minutes.', 'Izmēri garu braucienu ar neērtām minūtēm.', 'Измерь долгую поездку с неудобными минутами.') },
    hint: HINT.long,
    puzzles: [
      trip(t(9), t(10, 20), 0),
      lasts(t(14, 10), 70, 0),
      trip(t(11, 45), t(13, 15), 1),
      lasts(t(16, 35), 85, 1),
      day(t(18, 20), 0, { review: id(1) }),
      trip(t(8, 50), t(10, 35), 2),
      lasts(t(12, 45), 135, 2, TWO),
      trip(t(13, 48), t(16, 34), 0, TWO),
      trip(t(19, 55), t(21, 40), 4),
      day(t(21, 15), 4, { review: id(1) }),
    ],
    daily: clockDaily[0],
  },
  [id(3)]: {
    title: W('Across midnight', 'Pāri pusnaktij', 'Через полночь'),
    description: W('Count times that begin on one day and end on the next.', 'Rēķini laiku, kas sākas vienā dienā un beidzas nākamajā.', 'Считай время, которое начинается в один день и заканчивается в другой.'),
    challenge: { title: W('Through the whole night', 'Cauri visai naktij', 'Всю ночь напролёт'), description: W('Measure a ride from evening to the next morning.', 'Izmēri braucienu no vakara līdz nākamajam rītam.', 'Измерь поездку с вечера до следующего утра.') },
    hint: HINT.night,
    puzzles: [
      night(t(23, 30), t(0, 15), 0),
      lasts(t(23, 50), 20, 0),
      night(t(22, 40), t(0, 20), 1),
      leave(t(0, 25), 40, 3),
      lasts(t(15, 40), 95, 1, { review: id(2) }),
      night(t(21, 15), t(1, 5), 2),
      lasts(t(22, 35), 150, 3, TWO),
      night(t(19, 48), t(6, 12), 0, TWO),
      leave(t(2, 10), 185, 3),
      lasts(t(10, 25), 110, 2, { review: id(2) }),
    ],
    daily: clockDaily[2],
  },
  [id(4)]: {
    title: W('Timetables and changes', 'Saraksti un pārsēšanās', 'Расписания и пересадки'),
    description: W('Pick connections from a timetable and time the wait.', 'Izvēlies savienojumus sarakstā un rēķini gaidīšanu.', 'Выбирай рейсы по расписанию и считай ожидание.'),
    challenge: { title: W('Train or bus?', 'Vilciens vai autobuss?', 'Поезд или автобус?'), description: W('Compare two routes with different starting times.', 'Salīdzini divus ceļus ar dažādiem sākuma laikiem.', 'Сравни два маршрута с разным временем отправления.') },
    hint: HINT.table,
    puzzles: [
      nextTrain,
      change(t(10, 25), t(10, 42), 0),
      change(t(12, 48), t(13, 15), 1),
      walkTo,
      night(t(23, 10), t(0, 40), 2, { review: id(3), ...TWO }),
      change(t(17, 37), t(18, 20), 1, TWO),
      lasts(t(15, 52), 79, 1, TWO),
      twoRoutes,
      change(t(19, 56), t(20, 18), 2),
      lasts(t(23, 15), 75, 3, { review: id(3) }),
    ],
    daily: i => { const a = t(8 + i % 12, 25 + 5 * (i % 7)); return change(a, a + 17 + 3 * (i % 8), i); },
  },
  [id(5)]: {
    title: W('Plan when to leave', 'Kad jāiziet?', 'Когда выходить?'),
    description: W('Work backwards from a deadline to a departure.', 'No termiņa rēķini atpakaļ līdz iziešanas laikam.', 'Считай назад от крайнего срока к выходу.'),
    challenge: { title: W('Three steps back', 'Trīs soļi atpakaļ', 'Три шага назад'), description: W('Take away arrival, travel and packing time in turn.', 'Pēc kārtas atņem rezervi, ceļu un kravāšanu.', 'По очереди вычти запас, дорогу и сборы.') },
    hint: HINT.deadline,
    puzzles: [
      leave(t(18), 25, 0),
      leave(t(9, 30), 50, 1),
      leave(t(14, 15), 40, 2),
      film,
      change(t(16, 44), t(17, 5), 0, { review: id(4), ...TWO }),
      leave(t(12, 5), 85, 3, TWO),
      leave(t(20, 20), 105, 0, TWO),
      flight,
      leave(t(0, 10), 55, 1),
      change(t(21, 34), t(22, 2), 2, { review: id(4) }),
    ],
    daily: i => leave(t(10 + i % 12, 5 * (i % 8)), 45 + 5 * (i % 11), i),
  },
  [id(6)]: {
    title: W('Hours, minutes, seconds', 'Stundas, minūtes, sekundes', 'Часы, минуты, секунды'),
    description: W('Convert between time units, decimals included.', 'Pārvērt laika vienības, arī decimāldaļas.', 'Переводи единицы времени, в том числе дробные часы.'),
    challenge: { title: W('A race in seconds', 'Skrējiens sekundēs', 'Забег в секундах'), description: W('Turn hours, minutes and seconds into seconds.', 'Pārvērt stundas, minūtes un sekundes sekundēs.', 'Переведи часы, минуты и секунды в секунды.') },
    hint: HINT.units,
    formats: ['', '', 'w', '', 'w', 'j', '', '', 'w', 'j'],
    puzzles: [
      halfHour,
      quarter,
      trip(t(10, 15), t(11, 45), 1, TWO),
      toSplit,
      leave(t(15, 50), 135, 2, { review: id(5), ...TWO }),
      trip(t(13, 30), t(15, 50), 4, TWO),
      seconds,
      hourSeconds,
      trip(t(7, 45), t(11), 3),
      leave(t(8, 5), 95, 3, { review: id(5) }),
    ],
    daily: i => trip(t(7 + i % 11, 15 * (i % 4)), t(9 + i % 11, 15 * ((i + 2) % 4)), i),
  },
  [id(7)]: {
    title: W('Time in other cities', 'Laiks citās pilsētās', 'Время в других городах'),
    description: W('Move between city clocks that are hours apart.', 'Pārej starp pilsētu pulksteņiem, kas atšķiras par stundām.', 'Переходи между часами городов с разницей в часы.'),
    challenge: { title: W('Landing time', 'Nolaišanās laiks', 'Время посадки'), description: W('Combine a flight with the change of clocks.', 'Apvieno lidojuma ilgumu ar laika starpību.', 'Соедини время полёта и разницу часовых поясов.') },
    hint: HINT.zones,
    puzzles: [
      toRiga(t(15), 0),
      toLondon(t(9, 30), 1),
      toRiga(t(18, 45), 2),
      toBerlin(t(13, 30), 3),
      count(W('A call lasts 4 minutes 50 seconds. How many seconds is that?', 'Zvans ilgst 4 minūtes 50 sekundes. Cik sekunžu tas ir?', 'Звонок длится 4 минуты 50 секунд. Сколько это секунд?'),
        290, [450, 240], W('4 × 60 = 240 seconds, and 240 + 50 = 290 seconds.', '4 × 60 = 240 sekundes, un 240 + 50 = 290 sekundes.', '4 × 60 = 240 секунд, а 240 + 50 = 290 секунд.'), { review: id(6) }),
      toLondon(t(1, 30), 4, TWO),
      toRiga(t(22, 40), 5, TWO),
      plane(t(10, 25), 3),
      toBerlin(t(0, 30), 0),
      trip(t(14, 20), t(16, 50), 2, { review: id(6) }),
    ],
    daily: i => i % 2 ? toLondon(t(9 + i, 5 * (i % 9 + 1)), i) : toRiga(t(8 + i, 5 * (i % 7 + 2)), i),
  },
  [id(8)]: {
    title: W('Which takes longer?', 'Kurš ilgst ilgāk?', 'Что длится дольше?'),
    description: W('Compare durations written in different ways.', 'Salīdzini dažādi pierakstītus ilgumus.', 'Сравнивай длительности в разных записях.'),
    challenge: { title: W('Three ways to travel', 'Trīs ceļi', 'Три вида пути'), description: W('Find the shortest of three mixed durations.', 'Atrodi īsāko no trim dažādiem ilgumiem.', 'Найди самую короткую из трёх разных длительностей.') },
    hint: HINT.compare,
    puzzles: [
      filmOrShow,
      longer([1, 20], 75),
      trip(t(12, 35), t(14, 40), 0, TWO),
      longer([1, 10], 65),
      toRiga(t(16, 50), 1, { review: id(7), ...TWO }),
      trip(t(9, 48), t(12, 6), 2, TWO),
      night(t(22, 52), t(1, 18), 0, TWO),
      threeWays,
      trip(t(15, 26), t(18, 4), 4),
      toLondon(t(21, 10), 2, { review: id(7) }),
    ],
    daily: clockDaily[0],
  },
  [id(9)]: {
    title: W('Journeys in several parts', 'Ceļš vairākās daļās', 'Путь из нескольких частей'),
    description: W('Chain rides and waits into one arrival time.', 'Savieno braucienus un gaidīšanu vienā ierašanās laikā.', 'Складывай поездки и ожидание в одно время прибытия.'),
    challenge: { title: W('Home after midnight', 'Mājās pēc pusnakts', 'Домой после полуночи'), description: W('Add three parts of a trip that runs into the next day.', 'Saskaiti trīs ceļa daļas, kas ieiet nākamajā dienā.', 'Сложи три части пути, уходящего в следующий день.') },
    hint: HINT.chain,
    formats: ['', '', 'w', '', 'w', '', '', '', 'w', 'j'],
    puzzles: [
      lasts(t(8, 20), 65, 1),
      lasts(t(9, 25), 80, 3),
      lasts(t(13, 45), 95, 1),
      trainThenWalk,
      leave(t(17, 30), 80, 0, { review: id(5), ...TWO }),
      waitBetween,
      ferryTrip,
      lateRide,
      lasts(t(18, 55), 125, 3),
      trip(t(6, 35), t(9, 10), 2, { review: id(8) }),
    ],
    daily: clockDaily[1],
  },
  [id(10)]: {
    title: W('Check the working', 'Pārbaudi aprēķinu', 'Проверь расчёт'),
    description: W('Spot wrong time sums and put them right.', 'Atrodi kļūdas laika aprēķinos un izlabo tās.', 'Находи ошибки в расчётах времени и исправляй их.'),
    challenge: { title: W('An overnight claim', 'Apgalvojums par nakti', 'Утверждение про ночь'), description: W('Correct a duration that crosses midnight.', 'Izlabo ilgumu, kas šķērso pusnakti.', 'Исправь длительность через полночь.') },
    hint: HINT.check,
    puzzles: [
      minkaRead,
      minkaEnd(t(16, 30), 105, '17:75'),
      minkaEnd(t(21, 45), 160, '23:85'),
      minkaGap(t(14, 50), t(16, 5), 155),
      journey(t(7, 55), [25, 85], W('Anna leaves at 7:55, walks 25 minutes and rides 85 minutes. When does Anna arrive?',
        'Anna iziet 7:55, 25 minūtes iet un 85 minūtes brauc. Cikos Anna ierodas?',
        'Анна выходит в 7:55, 25 минут идёт и 85 минут едет. Во сколько Анна прибудет?'), { review: id(9), ...TWO }),
      trip(t(10, 45), t(12, 25), 1, TWO),
      minkaEnd(t(19, 35), 275, '23:70'),
      minkaGap(t(22, 45), t(0, 15), 130),
      minkaGap(t(11, 38), t(13, 2), 164),
      lasts(t(12, 50), 145, 0, { review: id(9) }),
    ],
    daily: i => { const a = t(13 + i % 9, 35 + 5 * (i % 4)), d = 85 + 5 * (i % 5); return minkaEnd(a, d, `${Math.floor(a / 60) + 1}:${a % 60 + d - 60}`); },
  },
};
