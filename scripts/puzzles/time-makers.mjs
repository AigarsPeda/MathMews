import assert from 'node:assert/strict';
import { lvCount, ruForm } from './count-forms.mjs';
import { W } from './addition-path.mjs';

/**
 * Puzzle makers for the time path (wave 6). Every time is minutes from midnight.
 * Clock choices stay in the stored "HH:MM" form, which the clock model and the keypad read.
 * Every spec lists its answer first; the path pass rotates the answer position.
 */
export { W };
export const t = (h, m = 0) => h * 60 + m;
const DAY = 1440;
const wrap = n => ((n % DAY) + DAY) % DAY;
const pad = n => String(n).padStart(2, '0');
/** Stored form, "07:05". */
export const hm = n => `${pad(Math.floor(wrap(n) / 60))}:${pad(wrap(n) % 60)}`;
/** Written form inside a sentence, "7:05". */
export const at = n => hm(n).replace(/^0(?=\d:)/, '');
const hour12 = n => Math.floor(wrap(n) / 60) % 12 || 12;
const nextHour = h => h % 12 + 1;

// ---------- spoken times ----------
const EN = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const LV = ['viens', 'divi', 'trīs', 'četri', 'pieci', 'seši', 'septiņi', 'astoņi', 'deviņi', 'desmit', 'vienpadsmit', 'divpadsmit'];
const LV_AT = ['vienos', 'divos', 'trijos', 'četros', 'piecos', 'sešos', 'septiņos', 'astoņos', 'deviņos', 'desmitos', 'vienpadsmitos', 'divpadsmitos'];
const LV_TO = ['vienam', 'diviem', 'trijiem', 'četriem', 'pieciem', 'sešiem', 'septiņiem', 'astoņiem', 'deviņiem', 'desmitiem', 'vienpadsmitiem', 'divpadsmitiem'];
const RU = ['час', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать'];
const RU_HOURS = ['час', 'два часа', 'три часа', 'четыре часа', 'пять часов', 'шесть часов', 'семь часов', 'восемь часов', 'девять часов', 'десять часов', 'одиннадцать часов', 'двенадцать часов'];
const RU_OF = ['первого', 'второго', 'третьего', 'четвёртого', 'пятого', 'шестого', 'седьмого', 'восьмого', 'девятого', 'десятого', 'одиннадцатого', 'двенадцатого'];
const RU_HALF_IN = ['первого', 'второго', 'третьего', 'четвёртого', 'пятого', 'шестого', 'седьмого', 'восьмого', 'девятого', 'десятого', 'одиннадцатого', 'двенадцатого'];
const pick = (list, h) => list[h - 1];

/** "three o'clock", "pulkstenis trīs", "три часа": the name of a time. */
export function say(n) {
  const h = hour12(n), m = wrap(n) % 60, to = nextHour(h);
  const past = { 5: ['five', 'piecas', 'пять'], 10: ['ten', 'desmit', 'десять'], 20: ['twenty', 'divdesmit', 'двадцать'], 25: ['twenty-five', 'divdesmit piecas', 'двадцать пять'] };
  const before = { 35: ['twenty-five', 'divdesmit piecām', 'двадцати пяти'], 40: ['twenty', 'divdesmit', 'двадцати'], 50: ['ten', 'desmit', 'десяти'], 55: ['five', 'piecām', 'пяти'] };
  if (m === 0) return W(`${pick(EN, h)} o’clock`, pick(LV, h), pick(RU_HOURS, h));
  if (m === 30) return W(`half past ${pick(EN, h)}`, `pus${pick(LV, to)}`, `половина ${pick(RU_OF, to)}`);
  if (m === 15) return W(`quarter past ${pick(EN, h)}`, `ceturksnis pāri ${pick(LV_TO, h)}`, `четверть ${pick(RU_OF, to)}`);
  if (m === 45) return W(`quarter to ${pick(EN, to)}`, `bez ceturkšņa ${pick(LV, to)}`, `без четверти ${pick(RU, to)}`);
  if (past[m]) return W(`${past[m][0]} past ${pick(EN, h)}`, `${past[m][1]} minūtes pāri ${pick(LV_TO, h)}`, `${past[m][2]} минут ${pick(RU_OF, to)}`);
  assert.ok(before[m], `no spoken form for ${hm(n)}`);
  return W(`${before[m][0]} to ${pick(EN, to)}`, `bez ${before[m][1]} minūtēm ${pick(LV, to)}`, `без ${before[m][2]} ${pick(RU, to)}`);
}
/** "at three o'clock", "pulksten trijos", "в три часа". */
export function sayAt(n) {
  const h = hour12(n), m = wrap(n) % 60, to = nextHour(h), name = say(n);
  if (m === 0) return W(`at ${name.en}`, `pulksten ${pick(LV_AT, h)}`, `в ${name.ru}`);
  if (m === 30) return W(`at ${name.en}`, `pulksten pus${pick(LV_AT, to)}`, `в половине ${pick(RU_HALF_IN, to)}`);
  return W(`at ${name.en}`, name.lv, `в ${name.ru}`.replace('в без', 'без'));
}
export const cap = s => s[0].toUpperCase() + s.slice(1);
/** Fill one sentence per language from the same pieces. */
export const fill = (en, lv, ru, ...pieces) => {
  const put = (text, lang) => cap(pieces.reduce((out, piece, i) => out.replaceAll(`{${i}}`, typeof piece === 'object' ? piece[lang] : String(piece)), text));
  return W(put(en, 'en'), put(lv, 'lv'), put(ru, 'ru'));
};
export const join = (...parts) => W(...['en', 'lv', 'ru'].map(lang => parts.map(p => p[lang]).join(' ')));

/** "1 h 25 min", the same quantities in every language. */
export const span = minutes => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h) return W(`${m} min`, `${m} min`, `${m} мин`);
  if (!m) return W(`${h} h`, `${h} h`, `${h} ч`);
  return W(`${h} h ${m} min`, `${h} h ${m} min`, `${h} ч ${m} мин`);
};
export const mins = n => W(`${n} ${n === 1 ? 'minute' : 'minutes'}`, `${n} ${lvCount(n, 'minūte', 'minūtes')}`, `${n} ${ruForm(n, 'минута', 'минуты', 'минут')}`);
/** After "for", "takes", "walks": the accusative in Latvian and Russian. */
export const forMins = n => W(`${n} ${n === 1 ? 'minute' : 'minutes'}`, `${n} ${lvCount(n, 'minūti', 'minūtes')}`, `${n} ${ruForm(n, 'минуту', 'минуты', 'минут')}`);
/** Cycle through a list of wordings: the least used one that fits the duration, so a question never repeats while another fits. */
export const rotor = list => {
  const used = list.map(() => 0);
  const inHours = (item, hour) => {
    if (hour === undefined) return true;
    const spans = item.h ? (typeof item.h[0] === 'number' ? [item.h] : item.h) : [[6, 24]];
    return spans.some(([lo, hi]) => hour >= lo && hour < hi);
  };
  return (minutes, at) => {
    const hour = at === undefined ? undefined : Math.floor(wrap(at) / 60);
    let best = -1;
    list.forEach((item, k) => { if ((item.min ?? 0) <= minutes && minutes <= (item.max ?? Infinity) && inHours(item, hour) && (best < 0 || used[best] > used[k])) best = k; });
    assert.ok(best >= 0, `no wording for ${minutes} minutes at ${hour}`);
    used[best]++;
    return list[best];
  };
};
/** Put the start, end and duration into one wording from a rotor. */
export const phrase = (item, a, b, d, long) => {
  const text = (n, lang) => long ? span(n)[lang] : lang === 'en' ? mins(n).en : forMins(n)[lang];
  const sub = (text0, lang) => text0.replaceAll('{a}', a === undefined ? '' : at(a)).replaceAll('{b}', b === undefined ? '' : at(b)).replaceAll('{d}', d === undefined ? '' : text(d, lang));
  return W(sub(item.en, 'en'), sub(item.lv, 'lv'), sub(item.ru, 'ru'));
};
let wording = 0;
const nextWording = () => wording++ % 3;
export const forHours = n => W(`${n} ${n === 1 ? 'hour' : 'hours'}`, `${n} ${lvCount(n, 'stundu', 'stundas')}`, `${n} ${ruForm(n, 'час', 'часа', 'часов')}`);

// ---------- clock explanations ----------
function readReason(n, spoken) {
  const h = hour12(n), m = wrap(n) % 60, to = nextHour(h), time = at(n);
  if (m === 0) return fill(`The long hand points to 12 and the short hand to ${h}. It is {0}, ${time}.`,
    `Garais rādītājs ir pie 12, īsais pie ${h}. Pulkstenis ir {0}, ${time}.`,
    `Длинная стрелка на 12, короткая на ${h}. Это {0}, ${time}.`, spoken ?? say(n));
  if (m === 30) return fill(`The long hand points to 6 and the short hand has passed ${h}. It is {0}, ${time}.`,
    `Garais rādītājs ir pie 6, īsais ir pagājis garām ${h}. Pulkstenis ir {0}, ${time}.`,
    `Длинная стрелка на 6, короткая прошла ${h}. Это {0}, ${time}.`, spoken ?? say(n));
  if (m === 15) return fill(`The long hand points to 3, a quarter of the way round, after ${h}. It is {0}, ${time}.`,
    `Garais rādītājs ir pie 3, tas ir ceturtdaļa apļa pēc ${h}. Pulkstenis ir {0}, ${time}.`,
    `Длинная стрелка на 3, это четверть круга после ${h}. Это {0}, ${time}.`, spoken ?? say(n));
  if (m === 45) return fill(`The long hand points to 9, a quarter of a turn before ${to}. It is {0}, ${time}.`,
    `Garais rādītājs ir pie 9, līdz ${to} vēl ceturtdaļa apļa. Pulkstenis ir {0}, ${time}.`,
    `Длинная стрелка на 9, до ${to} ещё четверть круга. Это {0}, ${time}.`, spoken ?? say(n));
  const mark = m / 5;
  return fill(`The long hand is on ${mark}, so ${mark} × 5 = ${m} minutes. The short hand has passed ${h}. It is ${time}.`,
    `Garais rādītājs ir pie ${mark}, tātad ${mark} × 5 = ${m} min. Īsais ir pagājis garām ${h}. Pulkstenis ir ${time}.`,
    `Длинная стрелка на ${mark}, значит, ${mark} × 5 = ${m} мин. Короткая прошла ${h}. Это ${time}.`);
}
/** Split a forward stretch at the next full hour, when that helps. */
function legs(from, to) {
  const total = wrap(to - from), first = 60 - from % 60;
  return from % 60 && total > first ? [first, total - first] : [total];
}
function forwardReason(from, duration) {
  const end = from + duration, parts = legs(from, wrap(end)), v = nextWording();
  if (parts.length === 2) {
    const hour = at(from + parts[0]);
    if (v === 1) return W(`Hop to the full hour first: from ${at(from)}, ${parts[0]} min reaches ${hour}. ${parts[1]} min more makes ${at(end)}. ${at(from)} + ${duration} min = ${at(end)}.`,
      `Vispirms lec līdz pilnai stundai: no ${at(from)} ar ${parts[0]} min nonāc līdz ${hour}. Vēl ${parts[1]} min, un pulkstenis rāda ${at(end)}. ${at(from)} + ${duration} min = ${at(end)}.`,
      `Сначала дойди до целого часа: от ${at(from)} за ${parts[0]} мин будет ${hour}. Ещё ${parts[1]} мин, и на часах ${at(end)}. ${at(from)} + ${duration} мин = ${at(end)}.`);
    return W(`From ${at(from)}, ${parts[0]} min reaches ${hour}. Then ${parts[1]} min more. ${at(from)} + ${duration} min = ${at(end)}.`,
      `No ${at(from)} līdz ${hour} ir ${parts[0]} min. Tad vēl ${parts[1]} min. ${at(from)} + ${duration} min = ${at(end)}.`,
      `От ${at(from)} до ${hour} проходит ${parts[0]} мин. Потом ещё ${parts[1]} мин. ${at(from)} + ${duration} мин = ${at(end)}.`);
  }
  if (v === 1) return W(`Start at ${at(from)} and hop on ${duration} minutes. ${at(from)} + ${duration} min = ${at(end)}.`,
    `Sāc ar ${at(from)} un lec uz priekšu par ${duration} min. ${at(from)} + ${duration} min = ${at(end)}.`,
    `Начни с ${at(from)} и прыгни вперёд на ${duration} мин. ${at(from)} + ${duration} мин = ${at(end)}.`);
  if (v === 2) return W(`${duration} minutes after ${at(from)} the clock shows ${at(end)}. ${at(from)} + ${duration} min = ${at(end)}.`,
    `${duration} min pēc ${at(from)} pulkstenis rāda ${at(end)}. ${at(from)} + ${duration} min = ${at(end)}.`,
    `Через ${duration} мин после ${at(from)} на часах будет ${at(end)}. ${at(from)} + ${duration} мин = ${at(end)}.`);
  return W(`Move ${duration} minutes forward from ${at(from)}. ${at(from)} + ${duration} min = ${at(end)}.`,
    `Ej ${duration} min uz priekšu no ${at(from)}. ${at(from)} + ${duration} min = ${at(end)}.`,
    `Отсчитай ${duration} мин вперёд от ${at(from)}. ${at(from)} + ${duration} мин = ${at(end)}.`);
}
function backReason(end, duration) {
  const start = end - duration, first = end % 60, v = nextWording();
  if (first && duration > first) {
    const hour = at(end - first);
    if (v === 1) return W(`Step back to the full hour first: from ${at(end)}, ${first} min back is ${hour}. ${duration - first} min more takes you to ${at(start)}. ${at(end)} − ${duration} min = ${at(start)}.`,
      `Vispirms atkāpies līdz pilnai stundai: ${first} min pirms ${at(end)} ir ${hour}. Vēl ${duration - first} min, un esi pie ${at(start)}. ${at(end)} − ${duration} min = ${at(start)}.`,
      `Сначала вернись к целому часу: от ${at(end)} на ${first} мин назад будет ${hour}. Ещё ${duration - first} мин, и ты на ${at(start)}. ${at(end)} − ${duration} мин = ${at(start)}.`);
    return W(`From ${at(end)}, ${first} min back reaches ${hour}. Then ${duration - first} min more. ${at(end)} − ${duration} min = ${at(start)}.`,
      `${first} min pirms ${at(end)} ir ${hour}. Tad vēl ${duration - first} min atpakaļ. ${at(end)} − ${duration} min = ${at(start)}.`,
      `Если вернуться от ${at(end)} на ${first} мин, будет ${hour}. Потом ещё ${duration - first} мин. ${at(end)} − ${duration} мин = ${at(start)}.`);
  }
  if (v === 1) return W(`Start at ${at(end)} and step back ${duration} minutes. ${at(end)} − ${duration} min = ${at(start)}.`,
    `Sāc ar ${at(end)} un ej atpakaļ par ${duration} min. ${at(end)} − ${duration} min = ${at(start)}.`,
    `Начни с ${at(end)} и вернись назад на ${duration} мин. ${at(end)} − ${duration} мин = ${at(start)}.`);
  if (v === 2) return W(`${duration} minutes before ${at(end)} the clock showed ${at(start)}. ${at(end)} − ${duration} min = ${at(start)}.`,
    `${duration} min pirms ${at(end)} pulkstenis rādīja ${at(start)}. ${at(end)} − ${duration} min = ${at(start)}.`,
    `За ${duration} мин до ${at(end)} на часах было ${at(start)}. ${at(end)} − ${duration} мин = ${at(start)}.`);
  return W(`Move ${duration} minutes back from ${at(end)}. ${at(end)} − ${duration} min = ${at(start)}.`,
    `Ej ${duration} min atpakaļ no ${at(end)}. ${at(end)} − ${duration} min = ${at(start)}.`,
    `Отсчитай ${duration} мин назад от ${at(end)}. ${at(end)} − ${duration} мин = ${at(start)}.`);
}
function gapReason(from, to) {
  const total = wrap(to - from), a = at(from), b = at(to), long = total >= 60 ? span(total) : null;
  const tail = text => long ? join(text, W(`That is ${long.en}.`, `Tātad tas ir ${long.lv}.`, `То есть ${long.ru}.`)) : text;
  if (to < from) {
    const first = DAY - from;
    return tail(W(`Split the time at midnight: ${a} to midnight is ${first} min, then ${to} min more. ${first} + ${to} = ${total} min.`,
      `Sadali laiku pie pusnakts: no ${a} līdz pusnaktij ir ${first} min, tad vēl ${to} min. ${first} + ${to} = ${total} min.`,
      `Раздели время по полуночи: от ${a} до полуночи ${first} мин, потом ещё ${to} мин. ${first} + ${to} = ${total} мин.`));
  }
  const parts = legs(from, to);
  if (parts.length === 2) {
    const hour = at(from + parts[0]);
    return tail(W(`Split the time at the full hour: ${a} to ${hour} is ${parts[0]} min, and ${hour} to ${b} is ${parts[1]} min. ${parts[0]} + ${parts[1]} = ${total} min.`,
      `Sadali laiku pie pilnas stundas: no ${a} līdz ${hour} ir ${parts[0]} min, no ${hour} līdz ${b} ir ${parts[1]} min. ${parts[0]} + ${parts[1]} = ${total} min.`,
      `Раздели время по полному часу: от ${a} до ${hour} ${parts[0]} мин, от ${hour} до ${b} ${parts[1]} мин. ${parts[0]} + ${parts[1]} = ${total} мин.`));
  }
  const v = nextWording();
  if (v === 1) return tail(W(`From ${a} to ${b} the clock moves ${total} min.`, `No ${a} līdz ${b} paiet ${total} min.`, `От ${a} до ${b} проходит ${total} мин.`));
  if (v === 2) return tail(W(`Hop from ${a} to ${b}: that is ${total} min.`, `Lec no ${a} līdz ${b}: tas ir ${total} min.`, `Прыгни от ${a} до ${b}: это ${total} мин.`));
  return tail(W(`Count on from ${a} to ${b}. That is ${total} min.`, `Skaiti no ${a} līdz ${b}. Tas ir ${total} min.`, `Считай от ${a} до ${b}. Это ${total} мин.`));
}
function hoursReason(from, to) {
  const n = (to - from) / 60, list = Array.from({ length: n + 1 }, (_, i) => hour12(from + 60 * i)).join(', ');
  const hours = W(n === 1 ? 'hour' : 'hours', lvCount(n, 'stunda', 'stundas'), ruForm(n, 'час', 'часа', 'часов'));
  return fill(`Count the hour jumps: ${list}. That is ${n} {0}.`, `Skaiti stundu lēcienus: ${list}. Tas ir ${n} {0}.`, `Считай прыжки по часу: ${list}. Это ${n} {0}.`, hours);
}

// ---------- models ----------
function handLabel(n) {
  const h = hour12(n), m = wrap(n) % 60, long = m / 5 || 12;
  return m ? W(`Short hand: between ${h} and ${nextHour(h)}. Long hand: ${long}.`, `Īsais rādītājs: starp ${h} un ${nextHour(h)}. Garais rādītājs: ${long}.`, `Короткая стрелка: между ${h} и ${nextHour(h)}. Длинная стрелка: ${long}.`)
    : W(`Short hand: ${h}. Long hand: 12.`, `Īsais rādītājs: ${h}. Garais rādītājs: 12.`, `Короткая стрелка: ${h}. Длинная стрелка: 12.`);
}
const plain = text => W(text, text, text);
const clock = (model, q, list, exp, o) => {
  assert.equal(new Set(list).size, 3, `three different answers: ${list} for "${q.en}"`);
  return { q, list, exp, model, rep: 'clock', steps: 1, ...o };
};
/** Read the dial. `wrong` is two other times. */
export const read = (n, q, wrong, o = {}) => clock({ kind: 'clock', task: 'read', minutes: wrap(n), analog: true, label: handLabel(n) },
  q, [hm(n), ...wrong.map(hm)], o.exp ?? readReason(n, o.spoken), o);
/** Start time and duration given; find the end. */
export const finish = (from, duration, q, wrong, o = {}) => clock({ kind: 'clock', task: 'finish', minutes: wrap(from), duration, analog: false, label: plain(hm(from)) },
  q, [hm(from + duration), ...wrong.map(hm)], o.exp ?? forwardReason(from, duration), o);
/** End time and duration given; find the start. */
export const back = (end, duration, q, wrong, o = {}) => clock({ kind: 'clock', task: 'start', minutes: wrap(end), duration, analog: false, label: plain(hm(end)) },
  q, [hm(end - duration), ...wrong.map(hm)], o.exp ?? backReason(end, duration), o);
const elapsed = (from, to) => ({ kind: 'clock', task: 'elapsed', minutes: wrap(from), end: wrap(to), analog: false, label: plain(`${hm(from)} → ${hm(to)}`) });
/** Minutes between two times (medium and hard). */
export const gap = (from, to, q, wrong, o = {}) => clock(elapsed(from, to), q, [wrap(to - from), ...wrong].map(String), o.exp ?? gapReason(from, to), o);
/** Whole hours between two times (easy). */
export const hours = (from, to, q, wrong, o = {}) => {
  assert.ok(to > from && (to - from) % 60 === 0, 'whole hours');
  return clock(elapsed(from, to), q, [(to - from) / 60, ...wrong].map(String), o.exp ?? hoursReason(from, to), o);
};
/** A story told in words and numbers only. The first choice is the answer. */
export const words = (q, list, exp, o = {}) => {
  const choices = list.map(c => typeof c === 'string' ? W(c, c, c) : c);
  assert.equal(new Set(choices.map(c => c.en)).size, 3, `three different answers for "${q.en}"`);
  return { q, list: choices, exp, rep: 'symbols', steps: 1, ...o };
};
