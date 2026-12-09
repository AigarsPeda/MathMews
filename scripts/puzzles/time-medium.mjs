import { W, t, at, say, sayAt, fill, mins, forMins, read, finish, back, gap, words, rotor, phrase } from './time-makers.mjs';

/** Medium time: five-minute reading, past and to, minutes and hours, counting on, durations, working back and plans. */
const id = n => `medium-time-lesson-${n}`;
const TWO = { steps: 2 }, THREE = { steps: 3 };

const HINT = {
  fives: W('Count the long hand in fives, starting at the twelve. Then read the hour the short hand has passed.',
    'Skaiti ar garo rādītāju pa pieciem, sākot no divpadsmit. Tad nolasi stundu, kurai īsais jau pagājis garām.',
    'Считай по длинной стрелке пятёрками, начиная с двенадцати. Потом назови час, который короткая уже прошла.'),
  any: W('A short hand close to the next number has not reached it yet. Say the smaller hour, then count the minutes.',
    'Ja īsais rādītājs ir tuvu nākamajam skaitlim, tas to vēl nav sasniedzis. Nosauc iepriekšējo stundu un tad minūtes.',
    'Короткая стрелка рядом со следующим числом ещё до него не дошла. Назови предыдущий час, потом минуты.'),
  pastTo: W('“Past” counts minutes after an hour. “To” counts the minutes still left before the next hour.',
    '“Pāri” skaita minūtes pēc stundas. “Bez” rāda, cik minūšu vēl trūkst līdz nākamajai stundai.',
    '«Минут пятого» считают после четырёх часов. «Без» показывает, сколько минут осталось до следующего часа.'),
  units: W('One hour is sixty minutes. Count sixty for every whole hour, then add the extra minutes.',
    'Vienā stundā ir sešdesmit minūtes. Par katru pilnu stundu skaiti sešdesmit, tad pieskaiti pārējās minūtes.',
    'В одном часе шестьдесят минут. За каждый полный час считай шестьдесят, потом прибавь остальные минуты.'),
  countOn: W('Jump to the next full hour first. Then add the minutes that are left.',
    'Vispirms aizlec līdz nākamajai pilnajai stundai. Tad pieskaiti atlikušās minūtes.',
    'Сначала дойди до следующего целого часа. Потом прибавь оставшиеся минуты.'),
  howLong: W('Count from the start to the next full hour, then on to the end. Add the two parts.',
    'Saskaiti no sākuma līdz nākamajai pilnajai stundai, tad līdz beigām. Saskaiti abas daļas.',
    'Посчитай от начала до следующего целого часа, потом до конца. Сложи обе части.'),
  back: W('Start at the end time and go backwards. Step to the full hour first, then take the rest.',
    'Sāc ar beigu laiku un ej atpakaļ. Vispirms nonāc līdz pilnai stundai, tad atņem pārējo.',
    'Начни с конца и иди назад. Сначала дойди до целого часа, потом вычти остальное.'),
  table: W('Find the first departure that is not earlier than your arrival. Then count the minutes up to it.',
    'Atrodi pirmo atiešanas laiku, kas nav agrāks par tavu ierašanos. Tad saskaiti minūtes līdz tam.',
    'Найди первое отправление не раньше твоего прихода. Потом посчитай минуты до него.'),
  plan: W('Take the parts one at a time. Find when the first part ends, then start the next part from there.',
    'Rēķini pa vienai daļai. Atrodi, kad beidzas pirmā, un no turienes sāc nākamo.',
    'Считай по одной части. Найди, когда заканчивается первая, и от этого времени начинай следующую.'),
  check: W('Work the time out first, then compare. An hour is full at sixty minutes, not at a hundred.',
    'Vispirms izrēķini laiku un tad salīdzini. Stundā ir sešdesmit minūtes, nevis simts.',
    'Сначала посчитай время, потом сравни. В часе шестьдесят минут, а не сто.'),
};

const TAILS = [W('What time is it?', 'Cik ir pulkstenis?', 'Сколько времени?'), W('What time does the clock show?', 'Ko rāda pulkstenis?', 'Сколько показывают часы?'),
  W('What time is on the clock?', 'Kādu laiku rāda pulkstenis?', 'Какое время на часах?')];
const SCENE_LINES = [
  W('Max’s lesson is about to begin.', 'Maksa nodarbība drīz sāksies.', 'У Макса вот-вот начнётся урок.'),
  W('Anna’s tram pulls into the stop.', 'Annas tramvajs piebrauc pie pieturas.', 'Трамвай Анны подъезжает к остановке.'),
  W('The cat hears its dinner being poured.', 'Kaķis dzird, ka tam ber vakariņas.', 'Кот слышит, как ему насыпают ужин.'),
  W('Anna sets off for the library.', 'Anna dodas uz bibliotēku.', 'Анна отправляется в библиотеку.'),
  W('Max kicks the first ball at football practice.', 'Makss sper pirmo bumbu futbola treniņā.', 'Макс бьёт первый мяч на тренировке по футболу.'),
  W('The cat leaps onto the sofa.', 'Kaķis uzlec uz dīvāna.', 'Кот запрыгивает на диван.'),
  W('Anna closes her book and yawns.', 'Anna aizver grāmatu un nožāvājas.', 'Анна закрывает книгу и зевает.'),
  W('Max reaches the bus stop.', 'Makss ierodas autobusa pieturā.', 'Макс подходит к автобусной остановке.'),
  W('The shop opens its doors.', 'Veikals atver durvis.', 'Магазин открывает двери.'),
  W('The cat scratches at the door to go out.', 'Kaķis skrāpē durvis, prasoties ārā.', 'Кот скребёт дверь: просится на улицу.'),
  W('Minka takes the cookies out of the oven.', 'Minka izņem cepumus no krāsns.', 'Минка достаёт печенье из духовки.'),
  W('Anna’s piano lesson is about to start.', 'Annas klavieru stunda drīz sāksies.', 'У Анны вот-вот начнётся урок музыки.'),
  W('Max puts on his swimming goggles.', 'Makss uzliek peldbrilles.', 'Макс надевает очки для плавания.'),
  W('The cat stretches in its basket.', 'Kaķis izstaipās savā grozā.', 'Кот потягивается в своей корзине.'),
  W('Anna waves to the school bus.', 'Anna pamāj skolas autobusam.', 'Анна машет школьному автобусу.'),
  W('Max starts to build a sandcastle.', 'Makss sāk būvēt smilšu pili.', 'Макс начинает строить замок из песка.'),
  W('The baker sets fresh rolls in the window.', 'Maiznieks logā izliek svaigas maizītes.', 'Пекарь выставляет в окно свежие булочки.'),
  W('Minka wakes up from her nap.', 'Minka pamostas no snaudiena.', 'Минка просыпается после сна.'),
  W('Anna starts to paint a picture.', 'Anna sāk gleznot bildi.', 'Анна начинает рисовать картину.'),
  W('Max hangs his coat in the hall.', 'Makss pakar mēteli gaitenī.', 'Макс вешает куртку в прихожей.'),
  W('The cat laps up its milk.', 'Kaķis izlaka savu pienu.', 'Кот лакает молоко.'),
  W('Anna feeds the ducks in the park.', 'Anna baro pīles parkā.', 'Анна кормит уток в парке.'),
  W('Max’s train rolls into the station.', 'Maksa vilciens ierodas stacijā.', 'Поезд Макса подходит к станции.'),
];
let sceneCount = 0;
/** Each clock card gets the next story line and the next closing question, so the same sentence does not come back. */
const scene = () => { const k = sceneCount++; return W(...['en', 'lv', 'ru'].map(l => `${SCENE_LINES[k % SCENE_LINES.length][l]} ${TAILS[k % TAILS.length][l]}`)); };
const dial = (h, m) => t((h - 1) % 12 + 1, ((m % 60) + 60) % 60);
/** Read the dial; the two wrong times are the next hour and the long-hand number taken as minutes. */
const fives = (n, q, o) => {
  const m = n % 60, h = Math.floor(n / 60);
  const mistake = m % 5 === 0 && m / 5 !== m && m ? dial(h, m / 5) : dial(h, m + 10);
  return read(n, q, [dial(h + 1, m), mistake], o);
};

/** Spoken past and to times, written as digits. */
function spokenReason(n) {
  const m = n % 60, past = m <= 30, from = past ? n - m : n + 60 - m, k = past ? m : 60 - m;
  return fill(past ? `{0} means ${k} minutes after ${at(from)}. That is ${at(n)}.` : `{0} means ${k} minutes before ${at(from)}. That is ${at(n)}.`,
    past ? `{0} nozīmē ${k} min pēc ${at(from)}. Tas ir ${at(n)}.` : `{0} nozīmē ${k} min pirms ${at(from)}. Tas ir ${at(n)}.`,
    past ? `{0} значит, ${k} мин после ${at(from)}. Это ${at(n)}.` : `{0} значит, за ${k} мин до ${at(from)}. Это ${at(n)}.`, say(n));
}
const SPOKEN_TAIL = [W('Which time is that?', 'Kāds tas ir laiks?', 'Какое это время?'), W('How is that written with digits?', 'Kā to pieraksta ciparos?', 'Как это записать цифрами?'),
  W('What time is that on a digital clock?', 'Ko tas nozīmē uz digitālā pulksteņa?', 'Что это значит на электронных часах?')];
let spokenCount = 0;
const spoken = (n, en, lv, ru, o) => {
  const m = n % 60, other = m <= 30 ? n - 2 * m : n + 2 * (60 - m), tail = SPOKEN_TAIL[spokenCount++ % SPOKEN_TAIL.length];
  const q = fill(`${en} {0}. ${tail.en}`, `${lv} {0}. ${tail.lv}`, `${ru} {0}. ${tail.ru}`, sayAt(n));
  return read(n, q, [dial(Math.floor(other / 60), other % 60), dial(Math.floor(n / 60) + (m <= 30 ? 1 : -1) + 12, m)], { ...o, exp: spokenReason(n) });
};

/** "Anna reads from 2:00 to 2:30. How many minutes is that?" Every wording says what the duration is for; `min` and `max` keep the story believable. */
const HOW = rotor([
  { min: 20, max: 100, en: 'Anna reads from {a} to {b}. How many minutes is that?', lv: 'Anna lasa no {a} līdz {b}. Cik minūšu tas ir?', ru: 'Анна читает с {a} до {b}. Сколько это минут?' },
  { min: 20, max: 150, en: 'The cat naps from {a} until {b}. How long is that in minutes?', lv: 'Kaķis snauž no {a} līdz {b}. Cik tas ir minūtēs?', ru: 'Кот спит с {a} до {b}. Сколько это в минутах?' },
  { min: 20, max: 100, en: 'Max rides his bike from {a} to {b}. How many minutes does the ride take?', lv: 'Makss brauc ar riteni no {a} līdz {b}. Cik minūšu ilgst brauciens?', ru: 'Макс катается на велосипеде с {a} до {b}. Сколько минут длится прогулка?' },
  { min: 20, max: 150, en: 'Anna paints from {a} to {b}. How many minutes does she paint?', lv: 'Anna glezno no {a} līdz {b}. Cik minūšu viņa glezno?', ru: 'Анна рисует с {a} до {b}. Сколько минут она рисует?' },
  { min: 30, max: 90, en: 'Max has a swimming lesson from {a} to {b}. How many minutes is he in the pool?', lv: 'Maksam ir peldēšanas nodarbība no {a} līdz {b}. Cik minūšu viņš ir baseinā?', ru: 'У Макса урок плавания с {a} до {b}. Сколько минут он в бассейне?' },
  { min: 20, max: 60, en: 'A cartoon comes on at {a} and ends at {b}. How many minutes long is it?', lv: 'Multfilma sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Мультфильм начинается в {a} и заканчивается в {b}. Сколько минут он идёт?' },
  { min: 60, max: 150, en: 'A film starts at {a} and ends at {b}. How many minutes does it last?', lv: 'Filma sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Фильм начинается в {a} и заканчивается в {b}. Сколько минут он длится?' },
  { min: 30, max: 150, en: 'Anna builds a Lego castle from {a} to {b}. How much time is that, in minutes?', lv: 'Anna būvē Lego pili no {a} līdz {b}. Cik tas ir minūtēs?', ru: 'Анна строит замок из Лего с {a} до {b}. Сколько это минут?' },
  { min: 30, max: 120, en: 'Max and Anna play a board game from {a} until {b}. How many minutes do they play?', lv: 'Makss un Anna spēlē galda spēli no {a} līdz {b}. Cik minūšu viņi spēlē?', ru: 'Макс и Анна играют в настольную игру с {a} до {b}. Сколько минут они играют?' },
  { min: 20, max: 150, en: 'The cat watches birds at the window from {a} to {b}. How many minutes is that?', lv: 'Kaķis vēro putnus pie loga no {a} līdz {b}. Cik minūšu tas ir?', ru: 'Кот смотрит на птиц у окна с {a} до {b}. Сколько это минут?' },
  { min: 20, max: 60, en: 'Anna practises the piano from {a} to {b}. How many minutes does she practise?', lv: 'Anna spēlē klavieres no {a} līdz {b}. Cik minūšu viņa spēlē?', ru: 'Анна занимается на пианино с {a} до {b}. Сколько минут она занимается?' },
  { min: 40, max: 150, en: 'Max’s family leaves for Grandma’s at {a} and arrives at {b}. How many minutes is the drive?', lv: 'Maksa ģimene izbrauc pie vecmāmiņas {a} un ierodas {b}. Cik minūšu ilgst brauciens?', ru: 'Семья Макса выезжает к бабушке в {a} и приезжает в {b}. Сколько минут длится дорога?' },
  { min: 40, max: 120, en: 'Max’s tennis match begins at {a} and ends at {b}. How many minutes does it last?', lv: 'Maksa tenisa spēle sākas {a} un beidzas {b}. Cik minūšu tā ilgst?', ru: 'Теннисный матч Макса начинается в {a} и заканчивается в {b}. Сколько минут он длится?' },
  { min: 45, max: 100, en: 'Anna’s dough rises in the warm kitchen from {a} to {b}. How many minutes is that?', lv: 'Annas mīkla ceļas siltajā virtuvē no {a} līdz {b}. Cik minūšu tas ir?', ru: 'Тесто Анны подходит в тёплой кухне с {a} до {b}. Сколько это минут?' },
  { min: 20, max: 60, en: 'Anna gets on the tram at {a} and off at {b}. How many minutes is the ride?', lv: 'Anna iekāpj tramvajā {a} un izkāpj {b}. Cik minūšu ilgst brauciens?', ru: 'Анна садится в трамвай в {a} и выходит в {b}. Сколько минут длится поездка?' },
  { min: 20, max: 45, en: 'The cat chases a ball of wool from {a} to {b}. How many minutes does it play?', lv: 'Kaķis dzenā dziju kamolu no {a} līdz {b}. Cik minūšu tas spēlējas?', ru: 'Кот гоняет клубок ниток с {a} до {b}. Сколько минут он играет?' },
]);
const lasted = (a, b, i, wrong, o) => gap(a, b, phrase(HOW(b - a), a, b), wrong, o);

/** Something that starts at a given time and lasts some minutes. */
const STARTS = rotor([
  { min: 10, max: 60, en: 'Anna’s walk starts at {a} and lasts {d}. When does it end?', lv: 'Annas pastaiga sākas {a} un ilgst {d}. Cikos tā beidzas?', ru: 'Прогулка Анны начинается в {a} и длится {d}. Во сколько она закончится?' },
  { min: 15, max: 60, en: 'The cat curls up for a nap at {a}. It sleeps for {d}. When does it wake up?', lv: 'Kaķis ieritinās snaudā {a}. Tas guļ {d}. Cikos tas pamostas?', ru: 'Кот сворачивается калачиком в {a}. Он спит {d}. Во сколько он проснётся?' },
  { min: 30, max: 60, en: 'Football practice begins at {a} and goes on for {d}. When does it finish?', lv: 'Futbola treniņš sākas {a} un turpinās {d}. Cikos tas beidzas?', ru: 'Тренировка по футболу начинается в {a} и идёт {d}. Во сколько она закончится?' },
  { min: 15, max: 50, en: 'Max starts his homework at {a}. It takes {d}. When is he done?', lv: 'Makss sāk mājasdarbus {a}. Tie aizņem {d}. Cikos viņš ir gatavs?', ru: 'Макс садится за уроки в {a}. Они занимают {d}. Во сколько он закончит?' },
  { min: 20, max: 40, en: 'A cartoon starts at {a} and runs for {d}. When does it end?', lv: 'Multfilma sākas {a} un ilgst {d}. Cikos tā beidzas?', ru: 'Мультфильм начинается в {a} и идёт {d}. Во сколько он закончится?' },
  { min: 15, max: 40, en: 'Anna puts cookies in the oven at {a}. They bake for {d}. When must she take them out?', lv: 'Anna ieliek cepumus krāsnī {a}. Tie cepas {d}. Cikos tie jāizņem?', ru: 'Анна ставит печенье в духовку в {a}. Оно печётся {d}. Во сколько его нужно достать?' },
  { min: 20, max: 50, en: 'Max’s bike ride starts at {a} and takes {d}. When does he get back?', lv: 'Maksa izbraukums ar riteni sākas {a} un aizņem {d}. Cikos viņš ir atpakaļ?', ru: 'Велопрогулка Макса начинается в {a} и занимает {d}. Во сколько он вернётся?' },
  { min: 30, max: 60, en: 'The art class begins at {a} and lasts {d}. When does it end?', lv: 'Zīmēšanas nodarbība sākas {a} un ilgst {d}. Cikos tā beidzas?', ru: 'Урок рисования начинается в {a} и длится {d}. Во сколько он закончится?' },
  { min: 15, max: 50, en: 'Anna starts reading at {a} and reads for {d}. When does she stop?', lv: 'Anna sāk lasīt {a} un lasa {d}. Cikos viņa beidz?', ru: 'Анна начинает читать в {a} и читает {d}. Во сколько она закончит?' },
  { min: 15, max: 50, en: 'The tram leaves at {a} and rides for {d}. When does it arrive?', lv: 'Tramvajs atiet {a} un brauc {d}. Cikos tas pienāk?', ru: 'Трамвай отправляется в {a} и едет {d}. Во сколько он приедет?' },
  { min: 30, max: 60, en: 'Max’s swimming lesson starts at {a} and lasts {d}. When does it end?', lv: 'Maksa peldēšanas nodarbība sākas {a} un ilgst {d}. Cikos tā beidzas?', ru: 'Урок плавания у Макса начинается в {a} и длится {d}. Во сколько он закончится?' },
  { min: 30, max: 60, en: 'Anna and Max start a board game at {a}. It lasts {d}. When does the game end?', lv: 'Anna un Makss sāk galda spēli {a}. Tā ilgst {d}. Cikos spēle beidzas?', ru: 'Анна и Макс начинают настольную игру в {a}. Она длится {d}. Во сколько игра закончится?' },
]);
/** Medium stays on the twelve-hour dial, so a wrong answer never reads 13:00. */
const twelve = n => n >= t(13) ? n - 720 : n;
const ends = (a, d, i, o) => finish(a, d, phrase(STARTS(d), a, undefined, d), [twelve(a + d + 60), a + d - 10], o);
const ENDED = rotor([
  { min: 20, max: 60, en: 'Max’s short film ends at {b}. It lasted {d}. When did it start?', lv: 'Maksa īsfilma beidzas {b}. Tā ilga {d}. Cikos tā sākās?', ru: 'Короткометражка Макса заканчивается в {b}. Она шла {d}. Во сколько она началась?' },
  { min: 30, max: 60, en: 'Football practice ends at {b} after {d}. When did it start?', lv: 'Futbola treniņš beidzas {b}, tas ilga {d}. Cikos tas sākās?', ru: 'Тренировка по футболу заканчивается в {b}, она шла {d}. Во сколько она началась?' },
  { min: 10, max: 60, en: 'Anna’s walk ends at {b}. She walked for {d}. When did she set off?', lv: 'Annas pastaiga beidzas {b}. Viņa gāja {d}. Cikos viņa devās ceļā?', ru: 'Прогулка Анны заканчивается в {b}. Она шла {d}. Во сколько Анна вышла?' },
  { min: 15, max: 60, en: 'The cat woke up at {b} after sleeping for {d}. When did it fall asleep?', lv: 'Kaķis pamodās {b}, nosnaudis {d}. Cikos tas aizmiga?', ru: 'Кот проснулся в {b}, проспав {d}. Во сколько он заснул?' },
  { min: 15, max: 50, en: 'Anna’s cookies come out of the oven at {b}. They baked for {d}. When did they go in?', lv: 'Annas cepumi iznāk no krāsns {b}. Tie cepās {d}. Cikos tie tika iebīdīti krāsnī?', ru: 'Печенье Анны достают из духовки в {b}. Оно пеклось {d}. Во сколько его поставили?' },
  { min: 15, max: 50, en: 'Max finishes his homework at {b}. It took {d}. When did he start?', lv: 'Makss pabeidz mājasdarbus {b}. Tie aizņēma {d}. Cikos viņš sāka?', ru: 'Макс заканчивает уроки в {b}. Это заняло {d}. Во сколько он начал?' },
  { min: 30, max: 60, en: 'The art class ends at {b}. It lasted {d}. When did it begin?', lv: 'Zīmēšanas nodarbība beidzas {b}. Tā ilga {d}. Cikos tā sākās?', ru: 'Урок рисования заканчивается в {b}. Он шёл {d}. Во сколько он начался?' },
  { min: 15, max: 45, en: 'Max’s bus reaches the park at {b}. The ride took {d}. When did it leave?', lv: 'Maksa autobuss nonāk parkā {b}. Brauciens ilga {d}. Cikos tas izbrauca?', ru: 'Автобус Макса приезжает в парк в {b}. Дорога заняла {d}. Во сколько он выехал?' },
  { min: 15, max: 50, en: 'Anna stops playing the piano at {b}. She played for {d}. When did she start?', lv: 'Anna beidz spēlēt klavieres {b}. Viņa spēlēja {d}. Cikos viņa sāka?', ru: 'Анна заканчивает играть на пианино в {b}. Она играла {d}. Во сколько она начала?' },
  { min: 20, max: 40, en: 'The cartoon ends at {b}. It ran for {d}. When did it start?', lv: 'Multfilma beidzas {b}. Tā ilga {d}. Cikos tā sākās?', ru: 'Мультфильм заканчивается в {b}. Он шёл {d}. Во сколько он начался?' },
]);
const began = (b, d, i, o) => back(b, d, phrase(ENDED(d), undefined, b, d), [twelve(b + d), b - d - 10], o);

// ---------- timetables ----------
const list = times => {
  const s = times.map(at);
  return W(`${s.slice(0, -1).join(', ')} and ${s.at(-1)}`, `${s.slice(0, -1).join(', ')} un ${s.at(-1)}`, `${s.slice(0, -1).join(', ')} и ${s.at(-1)}`);
};
const RIDES = [
  { who: ['Max', 'Makss', 'Макс'], en: 'Buses leave', lv: 'Autobusi atiet', ru: 'Автобусы отходят в' },
  { who: ['Anna', 'Anna', 'Анна'], en: 'Trams leave', lv: 'Tramvaji atiet', ru: 'Трамваи отходят в' },
  { who: ['Max', 'Makss', 'Макс'], en: 'Films start', lv: 'Filmas sākas', ru: 'Фильмы начинаются в' },
  { who: ['Anna', 'Anna', 'Анна'], en: 'Boats leave', lv: 'Kuģīši atiet', ru: 'Катера отходят в' },
];
function wait(times, here, i, wrong, o) {
  const ride = RIDES[i % RIDES.length], next = times.find(n => n >= here), all = list(times), k = next - here;
  const [en, lv, ru] = ride.who;
  return gap(here, next, W(`${ride.en} at ${all.en}. ${en} arrives at ${at(here)}. How many minutes until the next one?`,
    `${ride.lv} ${all.lv}. ${lv} ierodas ${at(here)}. Cik minūšu jāgaida līdz nākamajam reisam?`,
    `${ride.ru} ${all.ru}. ${ru} приходит в ${at(here)}. Сколько минут ждать следующего?`), wrong, { ...o,
    exp: W(`The first time after ${at(here)} is ${at(next)}. From ${at(here)} to ${at(next)} is ${k} min.`,
      `Pirmais laiks pēc ${at(here)} ir ${at(next)}. No ${at(here)} līdz ${at(next)} ir ${k} min.`,
      `Первое время после ${at(here)} это ${at(next)}. От ${at(here)} до ${at(next)} ${k} мин.`) });
}
/** Films need "сеанс", not "следующий рейс". */
const film = spec => ({ ...spec, q: W(spec.q.en, spec.q.lv.replace('līdz nākamajam reisam', 'līdz nākamajam seansam'), spec.q.ru.replace('следующего', 'следующего сеанса')) });

// ---------- two-step plans ----------
const plan = (q, answer, others, steps, o) => {
  const parts = steps.reduce((out, minutes) => [...out, out.at(-1) + minutes], [answer - steps.reduce((a, b) => a + b, 0)]);
  const chain = parts.slice(1).map((end, i) => `${at(parts[i])} + ${steps[i]} min = ${at(end)}`).join('. ');
  return words(q, [at(answer), ...others.map(at)], W(`Take one part at a time. ${chain}.`, `Rēķini pa vienai daļai. ${chain}.`,
    `Считай по частям. ${chain.replaceAll(' min', ' мин')}.`), { ...TWO, ...o });
};
const maxPlan = plan(W('Max starts at 2:00, walks 10 minutes, then reads 40 minutes. When does reading end?',
  'Makss sāk 2:00, iet 10 minūtes un tad lasa 40 minūtes. Cikos lasīšana beidzas?',
  'Макс выходит в 2:00, идёт 10 минут, потом читает 40 минут. Во сколько он закончит читать?'), t(2, 50), [t(2, 40), t(3)], [10, 40]);
const catPlan = plan(W('The cat naps 35 minutes from 5:40, then plays 20 minutes. When does play end?',
  'Kaķis snauž 35 minūtes no 5:40 un tad 20 minūtes rotaļājas. Cikos rotaļas beidzas?',
  'Кот спит 35 минут с 5:40, потом 20 минут играет. Во сколько закончится игра?'), t(6, 35), [t(6, 15), t(6, 55)], [35, 20]);
const threeParts = plan(W('Max leaves at 7:30, walks 15 minutes, waits 5 minutes and rides 25 minutes. When does Max arrive?',
  'Makss iziet 7:30, 15 minūtes iet, 5 minūtes gaida un 25 minūtes brauc. Cikos Makss ierodas?',
  'Макс выходит в 7:30, 15 минут идёт, 5 минут ждёт и 25 минут едет. Во сколько Макс приедет?'), t(8, 15), [t(8, 10), t(7, 55)], [15, 5, 25], THREE);

const latestBus = words(W('Max must reach the park by 4:00. Buses leave at 3:10, 3:25 and 3:45. The ride takes 20 minutes. Which is the latest bus Max can take?',
  'Maksam jābūt parkā līdz 4:00. Autobusi atiet 3:10, 3:25 un 3:45. Brauciens ilgst 20 minūtes. Ar kuru vēlāko autobusu viņš vēl paspēs?',
  'Максу нужно быть в парке к 4:00. Автобусы отходят в 3:10, 3:25 и 3:45. Ехать 20 минут. На каком самом позднем автобусе он успеет?'),
  ['3:25', '3:45', '3:10'], W('3:45 + 20 min = 4:05, which is too late. 3:25 + 20 min = 3:45, which is in time.',
    '3:45 + 20 min = 4:05, tas ir par vēlu. 3:25 + 20 min = 3:45, tas ir laikus.',
    '3:45 + 20 мин = 4:05, это поздно. 3:25 + 20 мин = 3:45, это вовремя.'), TWO);

// ---------- Minka's slips ----------
const minkaRead = read(t(3, 20), W('Minka reads this clock as 4:15. What time does it really show?', 'Minka šo pulksteni nolasa kā 4:15. Cik tas rāda patiesībā?', 'Минка читает эти часы как 4:15. Сколько они показывают на самом деле?'), [t(4, 15), t(3, 4)]);
const minkaEnd = (a, d, wrongText, wrong, o) => finish(a, d, W(`Practice starts at ${at(a)} and lasts ${mins(d).en}. Minka says it ends at ${wrongText}. When does it end?`,
  `Treniņš sākas ${at(a)} un ilgst ${forMins(d).lv}. Minka saka, ka tas beidzas ${wrongText}. Cikos tas beidzas?`,
  `Тренировка начинается в ${at(a)} и длится ${forMins(d).ru}. Минка говорит, что конец в ${wrongText}. Во сколько конец?`), wrong, o);
const minkaGap = gap(t(6, 40), t(7, 15), W('Minka says that from 6:40 to 7:15 is 75 minutes. How many minutes is it really?',
  'Minka saka, ka no 6:40 līdz 7:15 ir 75 minūtes. Cik minūšu tas ir patiesībā?',
  'Минка говорит, что с 6:40 до 7:15 проходит 75 минут. Сколько минут на самом деле?'), [75, 25], TWO);

export const MEDIUM_TIME = {
  [id(1)]: {
    title: W('Five-minute marks', 'Pa piecām minūtēm', 'Шаги по пять минут'),
    description: W('Turn each number the long hand points to into minutes.', 'Pārvērt garā rādītāja skaitli minūtēs.', 'Переведи число под длинной стрелкой в минуты.'),
    challenge: { title: W('Nearly twelve', 'Gandrīz divpadsmit', 'Почти двенадцать'), description: W('Both hands crowd the top of the clock.', 'Abi rādītāji ir pie pulksteņa augšas.', 'Обе стрелки у самого верха.') },
    hint: HINT.fives,
    puzzles: [
      fives(t(3, 15), W('The long hand points to three. What time is it?', 'Garais rādītājs ir pie trijnieka. Cik ir pulkstenis?', 'Длинная стрелка на тройке. Сколько времени?')),
      fives(t(4, 20), scene(1)),
      fives(t(7, 10), scene(0)),
      fives(t(6, 25), scene(2)),
      fives(t(9, 35), scene(3)),
      fives(t(1, 40), scene(4)),
      fives(t(10, 50), scene(5)),
      read(t(11, 55), scene(6), [t(12, 55), t(11, 11)], TWO),
      fives(t(8, 45), scene(7)),
      fives(t(5, 5), scene(8)),
    ],
    daily: i => fives(t(i % 11 + 1, 5 * ((i * 5) % 11 + 1)), scene(i)),
  },
  [id(2)]: {
    title: W('Which hour is it?', 'Kura stunda ir?', 'Какой сейчас час?'),
    description: W('Read five-minute times when the short hand is near the next hour.', 'Nolasi laiku, kad īsais rādītājs ir tuvu nākamajai stundai.', 'Читай время, когда короткая стрелка близко к следующему часу.'),
    challenge: { title: W('Just before one', 'Mazliet pirms viena', 'Почти час'), description: W('The short hand is almost on one.', 'Īsais rādītājs ir gandrīz pie viena.', 'Короткая стрелка почти на единице.') },
    hint: HINT.any,
    puzzles: [
      fives(t(1, 20), scene(2)),
      fives(t(3, 40), scene(3)),
      fives(t(5, 35), scene(4)),
      fives(t(7, 45), scene(5)),
      fives(t(2, 15), scene(6), { review: id(1) }),
      fives(t(9, 50), scene(7)),
      fives(t(11, 40), scene(8)),
      read(t(12, 55), scene(9), [t(1, 55), t(11, 55)], TWO),
      fives(t(4, 55), scene(0)),
      fives(t(8, 10), scene(1), { review: id(1) }),
    ],
    daily: i => fives(t(i % 11 + 1, 35 + 5 * (i % 5)), scene(i)),
  },
  [id(3)]: {
    title: W('Past and to', 'Pāri un bez', 'Минуты до и после'),
    description: W('Turn “twenty past” and “ten to” into clock times.', 'Pārvērt teicienus “pāri” un “bez” pulksteņa laikā.', 'Переводи выражения со словами «без» и «минут» в цифры.'),
    challenge: { title: W('Five to twelve', 'Bez piecām divpadsmit', 'Без пяти двенадцать'), description: W('Count back from the next hour.', 'Skaiti atpakaļ no nākamās stundas.', 'Отсчитай назад от следующего часа.') },
    hint: HINT.pastTo,
    puzzles: [
      spoken(t(3, 10), 'Max’s lesson starts', 'Maksa nodarbība sākas', 'Урок Макса начинается'),
      spoken(t(6, 20), 'Anna’s bus leaves', 'Annas autobuss atiet', 'Автобус Анны отходит'),
      gap(t(4, 50), t(5), W('The cat jumps on the sofa at 4:50 and the film starts at 5:00. How many minutes are left?', 'Kaķis uzlec uz dīvāna 4:50, un filma sākas 5:00. Cik minūšu atlicis?', 'Кот запрыгивает на диван в 4:50, а фильм начинается в 5:00. Сколько минут осталось?'), [50, 20]),
      spoken(t(7, 50), 'The cat gets supper', 'Kaķis dabū vakariņas', 'Кота кормят'),
      fives(t(10, 35), scene(4), { review: id(2) }),
      gap(t(8, 40), t(9), W('Max’s watch says 8:40, and school starts at 9:00. How many minutes does he have?', 'Maksa pulkstenis rāda 8:40, un skola sākas 9:00. Cik minūšu viņam ir?', 'Часы Макса показывают 8:40, а уроки начинаются в 9:00. Сколько минут у него есть?'), [40, 60]),
      spoken(t(1, 35), 'Max phones Anna', 'Makss zvana Annai', 'Макс звонит Анне'),
      spoken(t(11, 55), 'The shop closes', 'Veikals aizveras', 'Магазин закрывается', TWO),
      spoken(t(10, 25), 'Football begins', 'Futbola spēle sākas', 'Футбол начинается'),
      fives(t(2, 55), scene(5), { review: id(2) }),
    ],
    daily: i => spoken(t(i % 11 + 1, [5, 10, 20, 25, 35, 40, 50, 55][i % 8]), 'The train leaves', 'Vilciens atiet', 'Поезд отходит'),
  },
  [id(4)]: {
    title: W('Minutes and hours', 'Minūtes un stundas', 'Минуты и часы'),
    description: W('Change hours into minutes while timing everyday things.', 'Pārvērt stundas minūtēs, mērot ikdienas nodarbes.', 'Переводи часы в минуты в обычных делах.'),
    challenge: { title: W('Two and a half hours', 'Divas ar pusi stundas', 'Два с половиной часа'), description: W('Count two whole hours and a half.', 'Saskaiti divas pilnas stundas un pusstundu.', 'Посчитай два целых часа и ещё половину.') },
    hint: HINT.units,
    puzzles: [
      lasted(t(4), t(5), 1, [100, 30]),
      lasted(t(2), t(2, 30), 0, [20, 60]),
      lasted(t(3), t(4, 30), 3, [130, 60]),
      finish(t(1), 90, W('The cat naps for 1 hour 30 minutes from 1:00. When does it wake up?', 'Kaķis snauž 1 stundu 30 minūtes no 1:00. Cikos tas pamodīsies?', 'Кот спит 1 час 30 минут с 1:00. Во сколько он проснётся?'), [t(2), t(3)]),
      spoken(t(5, 40), 'Anna’s class ends', 'Annas nodarbība beidzas', 'Занятие Анны заканчивается', { review: id(3) }),
      lasted(t(5), t(7), 4, [100, 200]),
      lasted(t(6, 15), t(7, 45), 1, [130, 60], TWO),
      lasted(t(8, 45), t(11, 15), 3, [250, 130], TWO),
      lasted(t(10), t(11, 15), 2, [115, 60]),
      spoken(t(9, 5), 'Max’s bus leaves', 'Maksa autobuss atiet', 'Автобус Макса отходит', { review: id(3) }),
    ],
    daily: i => lasted(t(1 + i % 8), t(1 + i % 8) + [60, 90, 120, 150, 75, 105][i % 6], i, [[100, 30], [130, 60], [200, 60], [250, 90], [115, 45], [145, 65]][i % 6]),
  },
  [id(5)]: {
    title: W('Count on to the end', 'Atrodi beigu laiku', 'Найди время конца'),
    description: W('Add minutes to a start time, hopping to the full hour.', 'Pieskaiti minūtes sākuma laikam, lecot līdz pilnai stundai.', 'Прибавляй минуты к началу, шагая до целого часа.'),
    challenge: { title: W('Over twelve', 'Pāri divpadsmit', 'Через двенадцать'), description: W('The hop crosses into the next hour near noon.', 'Lēciens pāriet nākamajā stundā ap pusdienlaiku.', 'Шаг переходит в следующий час около полудня.') },
    hint: HINT.countOn,
    puzzles: [
      ends(t(3, 10), 20, 0),
      ends(t(4, 30), 25, 1),
      ends(t(2, 40), 20, 2),
      ends(t(5, 45), 30, 3),
      lasted(t(2, 30), t(3, 45), 4, [115, 60], { review: id(4) }),
      ends(t(7, 50), 25, 4),
      ends(t(9, 35), 40, 0, TWO),
      ends(t(11, 45), 35, 1, TWO),
      ends(t(1, 55), 50, 2),
      lasted(t(3, 10), t(4, 10), 3, [100, 30], { review: id(4) }),
    ],
    daily: i => ends(t(i % 10 + 1, 35 + 5 * (i % 5)), 30 + 5 * (i % 4), i),
  },
  [id(6)]: {
    title: W('How long does it take?', 'Cik ilgi tas notiek?', 'Сколько это длится?'),
    description: W('Count the minutes between a start and an end.', 'Saskaiti minūtes no sākuma līdz beigām.', 'Считай минуты от начала до конца.'),
    challenge: { title: W('More than an hour', 'Vairāk par stundu', 'Больше часа'), description: W('The time stretches across two full hours.', 'Laiks stiepjas pāri divām pilnām stundām.', 'Отрезок проходит через два целых часа.') },
    hint: HINT.howLong,
    puzzles: [
      lasted(t(3, 10), t(3, 30), 0, [10, 40]),
      lasted(t(5, 15), t(5, 45), 3, [20, 60]),
      lasted(t(2, 45), t(3, 10), 2, [35, 65]),
      lasted(t(11, 55), t(12, 40), 4, [85, 35]),
      ends(t(4, 40), 35, 3, { review: id(5) }),
      lasted(t(6, 50), t(7, 20), 4, [70, 20]),
      lasted(t(7, 35), t(8, 25), 1, [90, 40], TWO),
      lasted(t(9, 40), t(11, 20), 0, [180, 80], TWO),
      lasted(t(4, 20), t(5, 5), 2, [85, 25]),
      ends(t(8, 50), 15, 0, { review: id(5) }),
    ],
    daily: i => { const a = t(i % 9 + 1, 35 + 5 * (i % 5)), d = 25 + 5 * (i % 7); return lasted(a, a + d, i, [d + 10, d + 40]); },
  },
  [id(7)]: {
    title: W('Work back to the start', 'Atrodi sākuma laiku', 'Найди время начала'),
    description: W('Take minutes away from an end time.', 'Atņem minūtes no beigu laika.', 'Вычитай минуты из времени окончания.'),
    challenge: { title: W('Back across twelve', 'Atpakaļ pāri divpadsmit', 'Назад через двенадцать'), description: W('Step back from after noon to before it.', 'Atkāpies no pēcpusdienas uz laiku pirms divpadsmit.', 'Вернись из времени после полудня назад.') },
    hint: HINT.back,
    puzzles: [
      began(t(4, 30), 10, 0),
      began(t(6, 45), 25, 1),
      began(t(5, 40), 20, 2),
      began(t(7, 15), 30, 3),
      lasted(t(3, 25), t(4, 5), 1, [80, 20], { review: id(6) }),
      began(t(9, 10), 35, 4),
      began(t(11, 25), 40, 1, TWO),
      began(t(12, 20), 45, 3, TWO),
      began(t(3, 5), 20, 0),
      lasted(t(1, 50), t(2, 35), 4, [85, 15], { review: id(6) }),
    ],
    daily: i => began(t(i % 10 + 2, 5 * (i % 6)), 35 + 5 * (i % 4), i),
  },
  [id(8)]: {
    title: W('Read a timetable', 'Lasi sarakstu', 'Читаем расписание'),
    description: W('Pick the right bus or film and count the wait.', 'Izvēlies pareizo reisu vai seansu un saskaiti gaidīšanu.', 'Выбирай нужный рейс или сеанс и считай ожидание.'),
    challenge: { title: W('The last good bus', 'Pēdējais derīgais autobuss', 'Последний подходящий автобус'), description: W('Choose the latest bus that still arrives in time.', 'Izvēlies vēlāko autobusu, ar kuru vēl var paspēt.', 'Выбери самый поздний автобус, на котором успеть.') },
    hint: HINT.table,
    puzzles: [
      wait([t(3, 10), t(3, 40)], t(3, 30), 0, [20, 40]),
      wait([t(4, 5), t(4, 25), t(4, 45)], t(4, 30), 1, [5, 25]),
      finish(t(4, 15), 45, W('The 4:15 film lasts 45 minutes. When does it end?', 'Filma, kas sākas 4:15, ilgst 45 minūtes. Cikos tā beidzas?', 'Фильм в 4:15 длится 45 минут. Во сколько он закончится?'), [t(4, 45), t(5, 15)]),
      film(wait([t(1), t(3), t(5)], t(4, 25), 2, [25, 85])),
      began(t(8, 20), 35, 1, { review: id(7) }),
      finish(t(7, 50), 25, W('Max catches the 7:50 bus to school. The ride takes 25 minutes. When does he get there?', 'Makss uzkāpj skolas autobusā, kas atiet 7:50. Brauciens ilgst 25 minūtes. Cikos viņš ir skolā?', 'Макс садится на школьный автобус в 7:50. Ехать 25 минут. Во сколько он будет в школе?'), [t(8, 25), t(7, 25)]),
      wait([t(2, 20), t(2, 50), t(3, 35)], t(2, 55), 3, [5, 80], TWO),
      latestBus,
      finish(t(8, 35), 40, W('Anna takes the 8:35 tram to the zoo. The trip takes 40 minutes. When does she arrive?', 'Anna 8:35 iekāpj tramvajā uz zoodārzu. Brauciens ilgst 40 minūtes. Cikos viņa ierodas?', 'Анна едет в зоопарк на трамвае в 8:35. Дорога занимает 40 минут. Во сколько она приедет?'), [t(8, 55), t(9, 5)]),
      began(t(10, 10), 25, 3, { review: id(7) }),
    ],
    daily: i => { const a = t(i % 9 + 1, 5 * (i % 4)), times = [a, a + 30, a + 70]; return wait(times, a + 35 + 5 * (i % 5), i % 2, [10 + 5 * (i % 5), 65]); },
  },
  [id(9)]: {
    title: W('Plans with two steps', 'Plāns divos soļos', 'План из двух шагов'),
    description: W('Join walks, films and chores into one finish time.', 'Apvieno vairākas nodarbes vienā beigu laikā.', 'Соединяй несколько дел и находи, когда всё кончится.'),
    challenge: { title: W('Walk, wait, ride', 'Iet, gaidīt, braukt', 'Идти, ждать, ехать'), description: W('Add three parts of one journey in order.', 'Pēc kārtas saskaiti trīs brauciena daļas.', 'По порядку сложи три части дороги.') },
    hint: HINT.plan,
    formats: ['', 'w', '', 'w', '', '', 'j', '', 'w', 'j'],
    puzzles: [
      finish(t(3), 15, W('Anna leaves home at 3:00 and walks for 15 minutes. When does she arrive?', 'Anna iziet no mājām 3:00 un iet 15 minūtes. Cikos viņa ierodas?', 'Анна выходит из дома в 3:00 и идёт 15 минут. Во сколько она придёт?'), [t(4, 15), t(2, 45)]),
      finish(t(3, 15), 40, W('Anna’s film starts at 3:15 and lasts 40 minutes. When does it end?', '3:15 sākas Annas filma un ilgst 40 minūtes. Cikos tā beidzas?', 'В 3:15 начинается фильм Анны на 40 минут. Во сколько он закончится?'), [t(4, 15), t(3, 40)]),
      maxPlan,
      finish(t(4, 20), 45, W('Anna sits down to her homework at 4:20. It takes 45 minutes. When is she done?', 'Anna sāk mājasdarbus 4:20. Tie aizņem 45 minūtes. Cikos viņa ir gatava?', 'Анна садится за уроки в 4:20. Они занимают 45 минут. Во сколько она закончит?'), [t(4, 55), t(5, 15)], TWO),
      wait([t(5, 20), t(5, 50), t(6, 20)], t(5, 35), 0, [45, 30], { review: id(8), ...TWO }),
      catPlan,
      finish(t(6, 25), 50, W('Anna puts a cake in the oven at 6:25 for 50 minutes. When is it ready?', 'Anna 6:25 ieliek kūku krāsnī uz 50 minūtēm. Cikos tā ir gatava?', 'Анна ставит пирог в духовку в 6:25 на 50 минут. Во сколько он будет готов?'), [t(7, 25), t(7, 5)], TWO),
      threeParts,
      lasted(t(5, 50), t(6, 35), 2, [85, 15], TWO),
      finish(t(2, 45), 35, W('Max’s boat trip across the lake starts at 2:45 and lasts 35 minutes. When does the boat reach the shore?', 'Maksa laivas brauciens pāri ezeram sākas 2:45 un ilgst 35 minūtes. Cikos laiva piestāj krastā?', 'Лодочная прогулка Макса по озеру начинается в 2:45 и длится 35 минут. Во сколько лодка причалит к берегу?'), [t(3, 10), t(4, 20)], { review: id(8) }),
    ],
    daily: i => { const a = t(i % 9 + 1, 10 * (i % 4)), first = 10 + 5 * (i % 3), second = 30 + 5 * (i % 5);
      return finish(a, first + second, W(`Max walks ${first} minutes from ${at(a)}, then reads ${second} minutes. When does reading end?`,
        `Makss no ${at(a)} iet ${first} minūtes un tad lasa ${second} minūtes. Cikos lasīšana beidzas?`,
        `Макс с ${at(a)} идёт ${first} минут, потом читает ${second} минут. Во сколько он закончит читать?`), [a + second, a + first + second + 10]); },
  },
  [id(10)]: {
    title: W('Catch Minka’s time slips', 'Atrodi Minkas kļūdas', 'Найди ошибки Минки'),
    description: W('Check clock times and fix the answers that went wrong.', 'Pārbaudi laikus un izlabo nepareizās atbildes.', 'Проверь время и исправь неверные ответы.'),
    challenge: { title: W('A long film', 'Gara filma', 'Длинный фильм'), description: W('Fix an end time that has too many minutes.', 'Izlabo beigu laiku, kurā ir par daudz minūšu.', 'Исправь время, в котором слишком много минут.') },
    hint: HINT.check,
    puzzles: [
      minkaRead,
      lasted(t(2, 10), t(2, 40), 2, [20, 70]),
      began(t(5, 10), 40, 1, TWO),
      minkaEnd(t(3, 45), 20, '3:65', [t(5, 5), t(3, 25)], TWO),
      finish(t(4, 50), 35, W('Max walks at 4:50 for 15 minutes, then swims 20 minutes. When does swimming end?', 'Makss no 4:50 15 minūtes iet un tad 20 minūtes peld. Cikos peldēšana beidzas?', 'Макс с 4:50 идёт 15 минут, потом 20 минут плавает. Во сколько он закончит плавать?'), [t(5, 5), t(5, 45)], { review: id(9), ...TWO }),
      lasted(t(1, 40), t(3, 5), 4, [165, 65], TWO),
      finish(t(8, 50), 35, W('Anna catches the 8:50 train to Grandpa’s. The ride takes 35 minutes. When does she arrive?', 'Anna uzkāpj vilcienā pie vectēva, kas atiet 8:50. Brauciens ilgst 35 minūtes. Cikos viņa ierodas?', 'Анна едет к дедушке на поезде в 8:50. Ехать 35 минут. Во сколько она приедет?'), [t(9, 15), t(10, 25)], TWO),
      finish(t(9, 35), 105, W('A film starts at 9:35 and lasts 1 hour 45 minutes. Minka says it ends at 10:80. When does it end?', 'Filma sākas 9:35 un ilgst 1 stundu 45 minūtes. Minka saka, ka tā beidzas 10:80. Cikos tā beidzas?', 'Фильм начинается в 9:35 и длится 1 час 45 минут. Минка говорит, что конец в 10:80. Во сколько конец?'), [t(10, 20), t(11, 40)], TWO),
      minkaGap,
      finish(t(10, 40), 45, W('Anna walks at 10:40 for 25 minutes, then draws 20 minutes. When does drawing end?', 'Anna no 10:40 25 minūtes iet un tad 20 minūtes zīmē. Cikos zīmēšana beidzas?', 'Анна с 10:40 идёт 25 минут, потом 20 минут рисует. Во сколько она закончит рисовать?'), [t(11, 5), t(11, 45)], { review: id(9) }),
    ],
    daily: i => { const a = t(i % 9 + 1, 40 + 5 * (i % 4)), d = 30 + 5 * (i % 5), bad = `${Math.floor(a / 60)}:${a % 60 + d}`;
      return minkaEnd(a, d, bad, [a + d + 60, a + d - 20]); },
  },
};
