import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';
import { lvCount, ruForm } from './count-forms.mjs';

/**
 * Puzzle makers for the spatial path (wave 10). Shapes are counted on the drawing; moves, mirrors and turns are
 * worked out on the board here, so the answer, both wrong squares and the direction words come from one model.
 * Every spec lists its answer first and the path pass rotates the answer position.
 */
export { W };
const LANGS = ['en', 'lv', 'ru'];
export const each = fn => Object.fromEntries(LANGS.map(lang => [lang, fn(lang)]));
const num = n => W(String(n), String(n), String(n));
const sum = list => list.reduce((a, b) => a + b, 0);
const cap = text => text[0].toUpperCase() + text.slice(1);

// ---------- shapes ----------
export const SHAPES = {
  tri: { sides: 3, name: W('triangle', 'trijstūris', 'треугольник') },
  sq: { sides: 4, name: W('square', 'kvadrāts', 'квадрат') },
  rect: { sides: 4, name: W('rectangle', 'taisnstūris', 'прямоугольник') },
  pent: { sides: 5, name: W('pentagon', 'piecstūris', 'пятиугольник') },
  hex: { sides: 6, name: W('hexagon', 'sešstūris', 'шестиугольник') },
  hept: { sides: 7, name: W('heptagon', 'septiņstūris', 'семиугольник') },
  oct: { sides: 8, name: W('octagon', 'astoņstūris', 'восьмиугольник') },
  nona: { sides: 9, name: W('nine-sided shape', 'deviņstūris', 'девятиугольник') },
  deca: { sides: 10, name: W('decagon', 'desmitstūris', 'десятиугольник') },
  dodeca: { sides: 12, name: W('twelve-sided shape', 'divpadsmitstūris', 'двенадцатиугольник') },
};

function shapeModel(task, keys) {
  assert.ok(keys.length >= 1 && keys.length <= 3, `one to three shapes: ${keys}`);
  const rectangle = keys.includes('rect');
  // The drawing has one rectangle switch for all its shapes.
  assert.ok(!rectangle || keys.length === 1, `a rectangle is drawn alone: ${keys}`);
  const names = each(lang => keys.map(k => SHAPES[k].name[lang]).join(', '));
  const label = W(`Shapes: ${names.en}.`, `Figūras: ${names.lv}.`, `Фигуры: ${names.ru}.`);
  return { kind: 'shapes', task, sides: keys.map(k => SHAPES[k].sides), rectangle, label };
}
const lines = (key) => key === 'rect' ? 2 : SHAPES[key].sides;

/** Where the answer sits among its choices by size takes turns. */
let turnOfSize = 0;
function around(answer, slips) {
  const options = [[answer + 1, answer + 2], [answer - 1, answer + 1], [answer - 1, answer - 2]];
  let rank = [0, 2, 1, 2, 0][turnOfSize++ % 5];
  if (options[rank].some(v => v <= 0)) rank = 0;
  const wrong = slips ?? options[rank];
  assert.ok(wrong.length === 2 && wrong.every(w => w > 0 && w !== answer) && wrong[0] !== wrong[1], `wrong answers differ from ${answer}: ${wrong}`);
  return [answer, ...wrong].map(num);
}

function shapeSpec(task, keys, answer, q, exp, o) {
  return { q, list: around(answer, o.wrong), exp: o.exp ?? exp, model: shapeModel(task, keys), rep: 'diagram', steps: keys.length > 1 ? 2 : 1, ...o };
}
const parts = (keys, values) => each(lang => keys.map((k, i) => `${i ? SHAPES[k].name[lang] : cap(SHAPES[k].name[lang])}${lang === 'ru' ? ':' : ''} ${values[i]}`).join(', '));
function added(keys, values) {
  const named = parts(keys, values), total = sum(values), plus = values.join(' + ');
  return each(lang => `${named[lang]}. ${plus} = ${total}.`);
}

/** Count the straight sides of one to three shapes. */
export function sides(keys, q, o = {}) {
  const values = keys.map(k => SHAPES[k].sides), n = sum(values), k = SHAPES[keys[0]].name;
  const exp = keys.length > 1 ? added(keys, values) : W(`Go round the ${k.en}: it has ${n} sides.`,
    `Ej apkārt figūrai: tas ir ${k.lv}, tam ir ${n} ${lvCount(n, 'mala', 'malas')}.`,
    `Обойди фигуру: это ${k.ru}, у него ${n} ${ruForm(n, 'сторона', 'стороны', 'сторон')}.`);
  return shapeSpec('sides', keys, n, q, exp, o);
}
/** Count the corners of one to three shapes. */
export function corners(keys, q, o = {}) {
  const values = keys.map(k => SHAPES[k].sides), n = sum(values), k = SHAPES[keys[0]].name;
  const exp = keys.length > 1 ? added(keys, values) : W(`The ${k.en} has ${n} sides, so it has ${n} corners.`,
    `Tas ir ${k.lv}: ${n} ${lvCount(n, 'mala', 'malas')}, tātad arī ${n} ${lvCount(n, 'stūris', 'stūri')}.`,
    `Это ${k.ru}. Сторон ${n}, значит, и углов ${n}.`);
  return shapeSpec('corners', keys, n, q, exp, o);
}
function foldStory(key) {
  const n = lines(key);
  if (key === 'rect') return W('A rectangle folds in 2 ways: top onto bottom, and left onto right. A corner-to-corner fold does not match.',
    'Taisnstūri var pārlocīt 2 veidos: augšu uz leju un kreiso pusi uz labo. Locījums no stūra uz stūri nesakrīt.',
    'Прямоугольник складывается 2 способами: верх на низ и левую половину на правую. Сгиб из угла в угол не подходит.');
  if (key === 'sq') return W('A square folds in 4 ways: 2 through the middles of its sides and 2 from corner to corner.',
    'Kvadrātu var pārlocīt 4 veidos: 2 caur malu viduspunktiem un 2 no stūra uz stūri.',
    'Квадрат складывается 4 способами: 2 через середины сторон и 2 из угла в угол.');
  if (n % 2) return W(`Each line runs from a corner to the middle of the opposite side. There are ${n} corners, so ${n} lines.`,
    `Katra līnija iet no stūra līdz pretējās malas vidum. Stūru ir ${n}, tātad līniju arī ${n}.`,
    `Каждая линия идёт из угла к середине противоположной стороны. Углов ${n}, значит, и линий ${n}.`);
  const half = n / 2;
  return W(`${half} lines join opposite corners and ${half} join the middles of opposite sides. ${half} + ${half} = ${n}.`,
    `${half} līnijas savieno pretējos stūrus un ${half} savieno pretējo malu viduspunktus. ${half} + ${half} = ${n}.`,
    `Линии через противоположные углы: ${half}. Линии через середины противоположных сторон: ${half}. ${half} + ${half} = ${n}.`);
}
/** Count the lines of symmetry (fold lines) of one to three regular shapes, or of one rectangle. */
export function folds(keys, q, o = {}) {
  const values = keys.map(lines), n = sum(values);
  const exp = keys.length > 1 ? added(keys, values) : foldStory(keys[0]);
  // The tempting slip with a rectangle is to count its two corner-to-corner folds as well.
  const wrong = o.wrong ?? (keys[0] === 'rect' ? [4, 1] : undefined);
  return shapeSpec('symmetry', keys, n, q, exp, { ...o, wrong });
}

// ---------- board words ----------
const squares = n => W(`${n} ${n === 1 ? 'square' : 'squares'}`, `${n} ${lvCount(n, 'lauciņu', 'lauciņiem')}`, `${n} ${ruForm(n, 'клетку', 'клетки', 'клеток')}`);
const side = (dx) => dx > 0 ? W('right', 'pa labi', 'вправо') : W('left', 'pa kreisi', 'влево');
const rise = (dy) => dy > 0 ? W('down', 'uz leju', 'вниз') : W('up', 'uz augšu', 'вверх');
function legs(dx, dy) {
  return [dx && { n: Math.abs(dx), way: side(dx) }, dy && { n: Math.abs(dy), way: rise(dy) }].filter(Boolean);
}
/** "2 squares right and 1 square down", with the same direction words as the chip above the board. */
export function movePhrase(dx, dy) {
  const list = legs(dx, dy);
  return each(lang => list.map(({ n, way }) => lang === 'lv' ? `par ${squares(n).lv} ${way.lv}` : lang === 'ru' ? `на ${squares(n).ru} ${way.ru}` : `${squares(n).en} ${way.en}`)
    .join(lang === 'en' ? ' and ' : lang === 'lv' ? ' un ' : ' и '));
}
/** "2 right, then 1 down", the short form for the youngest. */
export function hopPhrase(dx, dy) {
  const list = legs(dx, dy);
  return each(lang => list.map(({ n, way }) => `${n} ${way[lang]}`)
    .join(lang === 'en' ? ', then ' : lang === 'lv' ? ', tad ' : ', потом '));
}
const clockWay = cw => cw ? W('clockwise', 'pulksteņrādītāja virzienā', 'по часовой стрелке')
  : W('anticlockwise', 'pretēji pulksteņrādītāja virzienam', 'против часовой стрелки');
/** "3 quarter-turns anticlockwise". */
export function turnPhrase(turns, cw) {
  const way = clockWay(cw);
  return W(`${turns} ${turns === 1 ? 'quarter-turn' : 'quarter-turns'} ${way.en}`,
    `par ${turns} ${lvCount(turns, 'ceturtdaļpagriezienu', 'ceturtdaļpagriezieniem')} ${way.lv}`,
    `на ${turns} ${ruForm(turns, 'четверть', 'четверти', 'четвертей')} оборота ${way.ru}`);
}
/** Lowercase noun phrases for a mirror line: English and Latvian accusative, Russian genitive. */
export const linePhrase = axis => axis === 'horizontal'
  ? W('horizontal mirror line', 'horizontālo spoguļa līniju', 'горизонтальной зеркальной линии')
  : W('vertical mirror line', 'vertikālo spoguļa līniju', 'вертикальной зеркальной линии');

// ---------- the board ----------
const cell = (size, [row, col]) => (row - 1) * size + col;
const inside = (size, [row, col]) => row >= 1 && row <= size && col >= 1 && col <= size;
const quarter = (size, [row, col], cw) => cw ? [col, size + 1 - row] : [size + 1 - col, row];
const spin = (size, at, turns, cw) => Array.from({ length: turns }).reduce(p => quarter(size, p, cw), at);
const flipped = (size, [row, col], axis) => axis === 'horizontal' ? [size + 1 - row, col] : [row, size + 1 - col];
const shift = ([row, col], dx, dy) => [row + dy, col + dx];
const place = ([row, col]) => W(`row ${row}, column ${col}`, `${row}. rinda, ${col}. kolonna`, `строка ${row}, столбец ${col}`);

let boardTurn = 0;
/**
 * Two believable wrong squares: the likely slips first, then neighbours of the answer. Squares are shown as their
 * numbers on the choice buttons, so the answer takes turns being the smallest, middle and largest of the three.
 */
function squaresAround(size, start, answer, slips, allowed = () => true) {
  const near = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [2, 0], [0, 2], [0, -2], [-2, 0]].map(([r, c]) => [answer[0] + r, answer[1] + c]);
  const turnNow = boardTurn++;
  const offset = turnNow % Math.max(1, slips.length);
  const right = cell(size, answer);
  const open = [...new Set([...slips.slice(offset), ...slips.slice(0, offset), ...near].filter(at => inside(size, at) && allowed(at)).map(at => cell(size, at)))]
    .filter(n => n !== right && n !== cell(size, start));
  const below = open.filter(n => n < right), above = open.filter(n => n > right);
  const pairs = [above.length > 1 && above.slice(0, 2), below.length && above.length && [below[0], above[0]], below.length > 1 && below.slice(0, 2)];
  // A square at the edge of the numbering cannot take every place, so it takes the next one that exists.
  const rank = [0, 2, 1, 2, 0, 0, 2, 0, 2, 2][turnNow % 10];
  const found = [rank, 2 - rank, 1].map(r => pairs[r]).find(Boolean) ?? open.slice(0, 2);
  assert.equal(found.length, 2, 'two wrong squares');
  return found;
}
function boardSpec(size, start, answer, model, words, q, slips, exp, o) {
  assert.ok(inside(size, start) && inside(size, answer), `the mark stays on the board: ${start} → ${answer}`);
  assert.notEqual(cell(size, start), cell(size, answer), `the mark moves: ${start}`);
  const wrong = squaresAround(size, start, answer, o.slips ?? slips, o.allowed);
  const list = [cell(size, answer), ...wrong].map(num);
  // A judged card shows letter A on a square, so it may word its own yes-or-no question from the same direction words.
  const { allowed, ...spec } = o;
  return { list, model: { ...model, size, start: cell(size, start) }, rep: 'diagram', steps: 1, ...spec,
    exp: o.exp ?? exp, q: q(...words), ...(o.jq && { jq: o.jq(...words) }) };
}
const boardName = (size) => W(`Board ${size} by ${size}.`, `Laukums ${size} reiz ${size}.`, `Поле ${size} на ${size}.`);
const labelled = (size, extra) => each(lang => `${boardName(size)[lang]} ${extra[lang]}`);

/** Slide the mark. `q(long, short)` gets the direction words of this move. */
export function move(size, at, dx, dy, q, o = {}) {
  const answer = shift(at, dx, dy), long = movePhrase(dx, dy), hop = hopPhrase(dx, dy);
  const model = { kind: 'grid', task: 'translate', turns: 0, dx, dy, label: labelled(size, W(`Move: ${long.en}.`, `Gājiens: ${long.lv}.`, `Ход: ${long.ru}.`)) };
  const slips = [shift(at, -dx, -dy), shift(at, dx, -dy), shift(at, dy, dx), shift(at, dx - Math.sign(dx), dy - (dx ? 0 : Math.sign(dy))), shift(at, dx + Math.sign(dx), dy + (dx ? 0 : Math.sign(dy)))];
  const exp = o.easy ? (dx && dy
    ? W(`Count ${hop.en}. Stop there.`, `Skaiti ${hop.lv}. Tur apstājies.`, `Считай ${hop.ru}. Там остановись.`)
    : W(`Count ${long.en} from the start. Stop there.`, `Skaiti no sākuma: ${long.lv}. Tur apstājies.`, `Отсчитай от начала ${long.ru}. Там остановись.`))
    : W(`Start at ${place(at).en}. Move ${long.en}: you reach ${place(answer).en}.`,
      `Sākums: ${place(at).lv}. Ej ${long.lv}. Beigas: ${place(answer).lv}.`,
      `Начало: ${place(at).ru}. Двигайся ${long.ru}. Конец: ${place(answer).ru}.`);
  return boardSpec(size, at, answer, model, [long, hop], q, slips, exp, { steps: dx && dy ? 2 : 1, ...o });
}
/** The way back: the arrow shows where the move `(dx, dy)` ended, and the answer is where it began. */
export function moveBack(size, at, dx, dy, q, o = {}) {
  const answer = shift(at, -dx, -dy), went = movePhrase(dx, dy), back = movePhrase(-dx, -dy);
  const model = { kind: 'grid', task: 'translate', turns: 0, dx: -dx, dy: -dy, hideMove: true,
    label: labelled(size, W('The arrow shows where the move ended.', 'Bulta rāda, kur gājiens beidzās.', 'Стрелка показывает, где ход закончился.')) };
  const slips = [shift(at, dx, dy), shift(at, -dx, dy), shift(at, dx, -dy)];
  const exp = W(`Undo the move: go ${back.en}. The start was ${place(answer).en}.`,
    `Atcel gājienu: ej ${back.lv}. Sākums bija: ${place(answer).lv}.`,
    `Отмени ход: двигайся ${back.ru}. Начало было здесь: ${place(answer).ru}.`);
  return boardSpec(size, at, answer, model, [went], q, slips, exp, { steps: 2, ...o });
}
/** Mirror the mark. `q(line)` gets the words for the mirror line the board draws. */
export function mirror(size, at, axis, q, o = {}) {
  const answer = flipped(size, at, axis), across = axis === 'horizontal';
  const model = { kind: 'grid', task: 'reflect', turns: 0, dx: 0, dy: 0, ...(across && { axis }),
    label: labelled(size, across ? W('A horizontal mirror line crosses the middle.', 'Horizontāla spoguļa līnija iet caur vidu.', 'Горизонтальная зеркальная линия проходит посередине.')
      : W('A vertical mirror line crosses the middle.', 'Vertikāla spoguļa līnija iet caur vidu.', 'Вертикальная зеркальная линия проходит посередине.')) };
  const other = flipped(size, at, across ? 'vertical' : 'horizontal');
  const nudge = across ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
  const slips = [...nudge.map(([r, c]) => [answer[0] + r, answer[1] + c]), other, spin(size, at, 2, true)];
  let exp;
  if (o.easy) {
    const col = at[1], gap = col <= size / 2 ? size / 2 - col : col - size / 2 - 1;
    assert.ok(!across && size % 2 === 0, 'the youngest mirror left and right on an even board');
    exp = [W('It touches the line. Its twin touches the line on the other side.', 'Sākuma lauciņš ir tieši pie līnijas. Dvīnis ir pie līnijas otrā pusē.', 'Начальная клетка прямо у линии. Двойник у линии с другой стороны.'),
      W('1 square is between it and the line. Leave 1 on the other side too.', 'Starp to un līniju ir 1 lauciņš. Otrā pusē atstāj tikpat: 1.', 'Между начальной клеткой и линией 1 клетка. С другой стороны тоже оставь 1.'),
      W('2 squares are between it and the line. Leave 2 on the other side too.', 'Starp to un līniju ir 2 lauciņi. Otrā pusē atstāj tikpat: 2.', 'Между начальной клеткой и линией 2 клетки. С другой стороны тоже оставь 2.')][gap];
  } else exp = across
    ? W(`The column stays ${at[1]}. Row ${at[0]} becomes row ${answer[0]}, just as far on the other side of the line.`,
      `Kolonna paliek ${at[1]}. ${at[0]}. rinda kļūst par ${answer[0]}. rindu: tikpat tālu no līnijas otrā pusē.`,
      `Столбец остаётся ${at[1]}. Строка ${at[0]} переходит в строку ${answer[0]}: так же далеко от линии с другой стороны.`)
    : W(`The row stays ${at[0]}. Column ${at[1]} becomes column ${answer[1]}, just as far on the other side of the line.`,
      `Rinda paliek ${at[0]}. ${at[1]}. kolonna kļūst par ${answer[1]}. kolonnu: tikpat tālu no līnijas otrā pusē.`,
      `Строка остаётся ${at[0]}. Столбец ${at[1]} переходит в столбец ${answer[1]}: так же далеко от линии с другой стороны.`);
  // An odd board's mirror runs through its middle squares; a letter there would sit on top of the line.
  const middle = (size + 1) / 2, allowed = place => place[across ? 0 : 1] !== middle;
  return boardSpec(size, at, answer, model, [linePhrase(axis)], q, slips, exp, { allowed, ...o });
}
/** Each quarter-turn written as the place it reaches. */
function path(size, at, turns, cw) {
  const stops = [at];
  for (let i = 0; i < turns; i++) stops.push(quarter(size, stops[i], cw));
  return each(lang => stops.map(p => `(${p[0]}, ${p[1]})`).join(' → '));
}
/** Turn the mark about the centre. `q(phrase)` gets the number of quarter-turns and the direction. */
export function turn(size, at, turns, cw, q, o = {}) {
  const answer = spin(size, at, turns, cw);
  const model = { kind: 'grid', task: 'rotate', turns, dx: 0, dy: 0, clockwise: cw, ...(o.hideMove && { hideMove: true }),
    label: labelled(size, o.hideMove ? W('Find where the arrow lands.', 'Atrodi, kur nonāk bulta.', 'Найди, куда попадёт стрелка.')
      : W(`Turn about the centre: ${turnPhrase(turns, cw).en}.`, `Pagrieziens ap centru: ${turnPhrase(turns, cw).lv}.`, `Поворот вокруг центра: ${turnPhrase(turns, cw).ru}.`)) };
  const slips = [spin(size, at, turns, !cw), spin(size, at, turns === 2 ? 1 : 2, cw), flipped(size, at, 'vertical'), flipped(size, at, 'horizontal')];
  const stops = path(size, at, turns, cw), way = clockWay(cw);
  const exp = W(`One quarter-turn ${way.en} at a time, as (row, column): ${stops.en}.`,
    `Pa vienam ceturtdaļpagriezienam ${way.lv}, pierakstot (rinda, kolonna): ${stops.lv}.`,
    `По одной четверти оборота ${way.ru}, запись (строка, столбец): ${stops.ru}.`);
  return boardSpec(size, at, answer, model, [turnPhrase(turns, cw)], q, slips, exp, { steps: turns > 1 ? 2 : 1, ...o });
}
/** The turn is over and the arrow shows its end; turning the opposite way finds the start. */
export function turnBack(size, at, turns, wentCw, q, o = {}) {
  const back = !wentCw, way = clockWay(back), stops = path(size, at, turns, back);
  const exp = W(`Turn back ${way.en}, as (row, column): ${stops.en}.`,
    `Griez atpakaļ ${way.lv}, pierakstot (rinda, kolonna): ${stops.lv}.`,
    `Поверни обратно ${way.ru}, запись (строка, столбец): ${stops.ru}.`);
  const went = turnPhrase(turns, wentCw), jq = o.jq && (() => o.jq(went));
  return turn(size, at, turns, back, () => q(went), { steps: 2, exp, slips: [spin(size, at, turns, wentCw), flipped(size, at, 'vertical'), flipped(size, at, 'horizontal')], ...o, ...(jq && { jq }), hideMove: true });
}
/** A half turn: two quarter-turns, either way. `q()` names it in words. */
export function half(size, at, cw, q, o = {}) {
  const answer = spin(size, at, 2, cw);
  const exp = W(`A half turn goes straight through the centre: ${place(at).en} ends at ${place(answer).en}. Both ways give the same square.`,
    `Pusapgrieziens iet taisni cauri centram. Sākums: ${place(at).lv}. Beigas: ${place(answer).lv}. Abos virzienos iznāk viens un tas pats.`,
    `Пол-оборота ведёт прямо через центр. Начало: ${place(at).ru}. Конец: ${place(answer).ru}. В обе стороны получается одна клетка.`);
  const way = clockWay(cw), jq = o.jq && (() => o.jq(way));
  return turn(size, at, 2, cw, () => q(way), { exp, ...o, ...(jq && { jq }) });
}

/** A board or shape question for the daily review, built from a pool so twelve days differ. */
export const pick = (list, i) => list[i % list.length];

/** Several moves in a row, such as `[[5, 0], [-2, 0], [0, 3]]`: only their total is left on the board, hidden until checked. */
export function moves(size, at, list, q, o = {}) {
  const dx = sum(list.map(m => m[0])), dy = sum(list.map(m => m[1]));
  assert.ok(list.every(([x, y]) => !x !== !y) && (dx || dy), `one direction per move: ${list}`);
  // Every stop stays on the board, whichever order the child follows.
  let stop = at;
  for (const [x, y] of list) { stop = shift(stop, x, y); assert.ok(inside(size, stop), `a stop leaves the board: ${list}`); }
  const told = each(lang => list.map(([x, y]) => movePhrase(x, y)[lang]).join(lang === 'en' ? ', then ' : lang === 'lv' ? ', tad ' : ', потом '));
  const net = movePhrase(dx, dy);
  const exp = W(`Opposite moves cancel. Altogether: ${net.en}.`, `Pretēji gājieni viens otru atceļ. Kopā: ${net.lv}.`, `Встречные ходы отменяют друг друга. Всего: ${net.ru}.`);
  const model = { kind: 'grid', task: 'translate', turns: 0, dx, dy, hideMove: true,
    label: labelled(size, W('Find where the arrow lands.', 'Atrodi, kur nonāk bulta.', 'Найди, куда попадёт стрелка.')) };
  // The tempting slips follow only the last move, or add the opposite moves instead of taking them away.
  const last = list.at(-1);
  const slips = [shift(at, last[0], last[1]), shift(at, list[0][0], list[0][1]), shift(at, dx, -dy), shift(at, -dx, dy)];
  const short = each(lang => list.map(([x, y]) => hopPhrase(x, y)[lang]).join(', '));
  return boardSpec(size, at, shift(at, dx, dy), model, [told, short], q, slips, exp, { steps: 3, ...o });
}
/** Two mirrors, one after the other, act as a half turn. No turn arrow is drawn: finding that out is the point. */
export function twoMirrors(size, at, q, o = {}) {
  const first = flipped(size, at, 'vertical'), answer = flipped(size, first, 'horizontal');
  const model = { kind: 'grid', task: 'rotate', turns: 2, dx: 0, dy: 0, label: labelled(size, W('Find where the arrow lands.', 'Atrodi, kur nonāk bulta.', 'Найди, куда попадёт стрелка.')) };
  const exp = W(`First mirror: ${place(first).en}. Second mirror: ${place(answer).en}. Two mirrors act like a half turn.`,
    `Pirmais spogulis: ${place(first).lv}. Otrais spogulis: ${place(answer).lv}. Divi spoguļi darbojas kā pusapgrieziens.`,
    `Первое зеркало: ${place(first).ru}. Второе зеркало: ${place(answer).ru}. Два зеркала действуют как пол-оборота.`);
  return boardSpec(size, at, answer, model, [], q, [first, flipped(size, at, 'horizontal'), spin(size, at, 1, true)], exp, { steps: 3, ...o });
}

// ---------- the coordinate map ----------
const pt = p => `(${p.x}, ${p.y})`;
/**
 * A point on the coordinate map. `read` and `translate` move A by `[dx, dy]` (nothing, when A is only read),
 * `plot` marks the point `end`, `distance` measures from A to `end` along one grid line.
 * `o.ask` is 'choose' or 'judge' for the checked variants; otherwise the child taps the map.
 */
export function onMap(mode, [x, y], [a, b], q, o = {}) {
  const payload = { mode: mode === 'read' ? 'translate' : mode, min: 0, max: 6, start: { x, y }, end: { x: a, y: b }, guided: !!o.guided };
  const target = mode === 'plot' ? { x: a, y: b } : { x: x + a, y: y + b };
  let exp;
  if (mode === 'distance') {
    assert.equal(y, b, 'a distance stays on one row');
    exp = W(`A and B are on the same row. Count across: ${a} − ${x} = ${a - x}.`, `A un B ir vienā rindā. Skaiti horizontāli: ${a} − ${x} = ${a - x}.`, `A и B на одной горизонтали. Считай по горизонтали: ${a} − ${x} = ${a - x}.`);
  } else if (mode === 'translate') {
    assert.ok(a > 0 && b > 0, 'a walk goes right and up');
    exp = W(`Right changes the first number: ${x} + ${a} = ${target.x}. Up changes the second: ${y} + ${b} = ${target.y}. You land on ${pt(target)}.`,
      `Pa labi mainās pirmais skaitlis: ${x} + ${a} = ${target.x}. Uz augšu mainās otrais: ${y} + ${b} = ${target.y}. Tu nonāc punktā ${pt(target)}.`,
      `Вправо меняется первое число: ${x} + ${a} = ${target.x}. Вверх меняется второе: ${y} + ${b} = ${target.y}. Ты попадаешь в ${pt(target)}.`);
  } else exp = W(`Go ${target.x} across, then ${target.y} up: the point is ${pt(target)}.`,
    `Ej ${target.x} horizontāli, tad ${target.y} uz augšu: punkts ir ${pt(target)}.`,
    `Иди ${target.x} вправо, затем ${target.y} вверх: это точка ${pt(target)}.`);
  const answer = mode === 'distance' ? String(a - x) : pt(target);
  let response;
  if (o.ask === 'choose') {
    const wrong = [pt({ x: target.x === 6 ? target.x - 1 : target.x + 1, y: target.y }), pt({ x: target.y, y: target.x })];
    if (wrong[1] === answer) wrong[1] = pt({ x: target.x, y: target.y - 1 });
    assert.equal(new Set([answer, ...wrong]).size, 3);
    response = { kind: 'choose', options: [answer, ...wrong] };
  } else if (o.ask === 'judge') response = { kind: 'judge', proposed: o.claim === false ? pt({ x: target.y, y: target.x }) : answer, isCorrect: o.claim !== false };
  if (response?.kind === 'judge' && !response.isCorrect) assert.notEqual(response.proposed, answer);
  return { map: { payload, response }, q, list: [W(answer, answer, answer)], exp: o.exp ?? exp, rep: 'diagram', steps: mode === 'translate' ? 2 : 1, ...o };
}

/** Give a question frame more phrasings: each use takes the next one, so repeated cards read differently. */
export const more = (frames, key, ...extra) => {
  const all = [frames[key], ...extra];
  let n = 0;
  frames[key] = (...args) => all[n++ % all.length](...args);
};
