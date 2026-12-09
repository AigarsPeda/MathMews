import type { ReviewQuestion } from '@/constants/learning-review';

type Ask = (prompt: ReviewQuestion['prompt'], answer: number, detail: string, wrong?: number[], min?: number, max?: number) => ReviewQuestion;

const ruForm = (n: number, one: string, few: string, many: string) =>
  n % 100 >= 11 && n % 100 <= 14 ? many : n % 10 === 1 ? one : n % 10 >= 2 && n % 10 <= 4 ? few : many;
const lvForm = (n: number, one: string, many: string) => n % 10 === 1 && n % 100 !== 11 ? one : many;

/** Daily checks for the operations path: fresh numbers for the idea each lesson teaches. */
export function getOperationsReview(lessonId: string, v: number, mode: number, ask: Ask): ReviewQuestion | null {
  const a = 3 + v % 7, b = 2 + Math.floor(v / 7) % 5, c = 2 + Math.floor(v / 35) % 7;
  const value = (expression: string, answer: number, detail: string, wrong: number[]) => ask({
    en: `What is the value of ${expression}?`, lv: `Kāda ir izteiksmes ${expression} vērtība?`, ru: `Чему равно выражение ${expression}?`,
  }, answer, detail, wrong, 0);
  const machine = (en: string, lv: string, ru: string, input: number, answer: number, detail: string, wrong: number[]) => ask({
    en: `A machine ${en}. ${input} goes in. What comes out?`, lv: `Mašīna ${lv}. Tajā ieliek ${input}. Kas iznāk?`, ru: `Машина ${ru}. В неё кладут ${input}. Что выйдет?`,
  }, answer, detail, wrong, 0);
  const undo = (en: string, lv: string, ru: string, out: number, answer: number, detail: string, wrong: number[]) => ask({
    en: `A machine ${en} and ${out} came out. What went in?`, lv: `Mašīna ${lv}, un iznāca ${out}. Ko ielika?`, ru: `Машина ${ru}, и вышло ${out}. Что положили внутрь?`,
  }, answer, detail, wrong, 0);
  const walk = (start: number, first: number, second: number) => {
    const answer = (start + first) * second;
    return ask({
      en: `Start at ${start}. Add ${first}, then multiply by ${second}. Where do you finish?`,
      lv: `Sāc ar ${start}. Pieskaiti ${first} un tad reizini ar ${second}. Pie kāda skaitļa nonāc?`,
      ru: `Начни с ${start}. Прибавь ${first}, потом умножь на ${second}. Что получится в конце?`,
    }, answer, `${start} + ${first} = ${start + first}; ${start + first} × ${second} = ${answer}.`, [start + first * second, start + first + second], 0);
  };
  const shop = (coins: number, count: number, price: number) => {
    const spent = count * price, answer = coins - spent;
    return ask({
      en: `Anna has ${coins} coins and buys ${count} stickers for ${price} coins each. How many coins are left?`,
      lv: `Annai ir ${coins} ${lvForm(coins, 'monēta', 'monētas')}. Anna nopērk ${count} ${lvForm(count, 'uzlīmi', 'uzlīmes')} pa ${price} ${lvForm(price, 'monētai', 'monētām')}. Cik monētu paliek?`,
      ru: `У Анны ${coins} ${ruForm(coins, 'монета', 'монеты', 'монет')}. Анна покупает ${count} ${ruForm(count, 'наклейку', 'наклейки', 'наклеек')} по ${price} ${ruForm(price, 'монете', 'монеты', 'монет')}. Сколько монет останется?`,
    }, answer, `${count} × ${price} = ${spent}; ${coins} − ${spent} = ${answer}.`, [coins - count - price, spent], 0);
  };
  const timesFirst = () => value(`${a} + ${b} × ${c}`, a + b * c, `${b} × ${c} = ${b * c}; ${a} + ${b * c} = ${a + b * c}.`, [(a + b) * c, a + b + c]);
  const bracketFirst = () => value(`(${a} + ${b}) × ${c}`, (a + b) * c, `${a} + ${b} = ${a + b}; ${a + b} × ${c} = ${(a + b) * c}.`, [a + b * c, a + b + c]);

  switch (lessonId) {
    case 'medium-operations-routes': {
      const n = 3 + v % 17;
      if (mode === 0) return machine(`adds ${b}`, `pieskaita ${b}`, `прибавляет ${b}`, n, n + b, `${n} + ${b} = ${n + b}.`, [n - b, n]);
      if (mode === 1) return machine(`takes away ${b}`, `atņem ${b}`, `отнимает ${b}`, n + b, n, `${n + b} − ${b} = ${n}.`, [n + 2 * b, n + b]);
      return machine(`multiplies by ${b}`, `reizina ar ${b}`, `умножает на ${b}`, a, a * b, `${a} × ${b} = ${a * b}.`, [a + b, a * b + b]);
    }
    case 'medium-operations-order':
      if (mode === 0) return machine(`adds ${b}, then adds ${c}`, `pieskaita ${b} un pēc tam ${c}`, `прибавляет ${b}, а потом ${c}`, a, a + b + c, `${a} + ${b} = ${a + b}; ${a + b} + ${c} = ${a + b + c}.`, [a + b, a + c]);
      return machine(`multiplies by ${b}, then adds ${c}`, `reizina ar ${b} un pēc tam pieskaita ${c}`, `умножает на ${b}, а потом прибавляет ${c}`, a, a * b + c, `${a} × ${b} = ${a * b}; ${a * b} + ${c} = ${a * b + c}.`, [(a + c) * b, a + b + c]);
    case 'medium-operations-explore-3': {
      const n = 4 + v % 19;
      if (mode === 0) return undo(`added ${c}`, `pieskaitīja ${c}`, `прибавила ${c}`, n + c, n, `${n + c} − ${c} = ${n}.`, [n + 2 * c, c]);
      return undo(`multiplied by ${b}`, `reizināja ar ${b}`, `умножила на ${b}`, n * b, n, `${n * b} ÷ ${b} = ${n}.`, [n * b - b, n * b + b]);
    }
    case 'medium-operations-explore-4': return walk(a + mode, b, c);
    case 'medium-operations-explore-5': return timesFirst();
    case 'medium-operations-explore-6': return bracketFirst();
    case 'medium-operations-explore-7': {
      const first = a * c, second = first - b;
      const x = Math.floor(second / 2), y = second - x;
      return ask({
        en: `How much bigger is ${a} × ${c} than ${x} + ${y}?`, lv: `Par cik ${a} × ${c} ir lielāks nekā ${x} + ${y}?`, ru: `На сколько ${a} × ${c} больше, чем ${x} + ${y}?`,
      }, b, `${a} × ${c} = ${first}; ${x} + ${y} = ${second}; ${first} − ${second} = ${b}.`, [first - x, second], 0);
    }
    case 'medium-operations-explore-8': {
      const total = b * a + c;
      return ask({
        en: `Which number is missing: ${b} × □ + ${c} = ${total}?`, lv: `Kurš skaitlis trūkst: ${b} × □ + ${c} = ${total}?`, ru: `Какое число пропущено: ${b} × □ + ${c} = ${total}?`,
      }, a, `${total} − ${c} = ${b * a}; ${b * a} ÷ ${b} = ${a}.`, [total - c - b, a + c], 0);
    }
    case 'medium-operations-explore-9': return shop(b * c + a + 5 * mode, b, c);
    case 'medium-operations-explore-10': return mode === 0 ? timesFirst() : mode === 1 ? bracketFirst() : shop(b * c + a + 7, b, c);
    case 'hard-operations-connected': {
      const m = 6 + v % 6;
      if (mode === 0) return timesFirst();
      if (mode === 1) return bracketFirst();
      return value(`${m}² − ${b} × ${c}`, m * m - b * c, `${m}² = ${m * m}; ${b} × ${c} = ${b * c}; ${m * m} − ${b * c} = ${m * m - b * c}.`, [(m * m - b) * c, 2 * m - b * c]);
    }
    case 'hard-operations-strategies': {
      const n = 4 + v % 23, result = n * c + b;
      return ask({
        en: `A number is multiplied by ${c}, then ${b} is added. The result is ${result}. Find the number.`,
        lv: `Skaitli reizina ar ${c} un tad pieskaita ${b}. Rezultāts ir ${result}. Atrodi šo skaitli.`,
        ru: `Число умножают на ${c}, затем прибавляют ${b}. Получается ${result}. Найди это число.`,
      }, n, `${result} − ${b} = ${n * c}; ${n * c} ÷ ${c} = ${n}.`, [result - b - c, n + b], 0);
    }
    case 'hard-operations-explore-3': {
      const x = 11 + v % 47, n = 8 + Math.floor(v / 47) % 31;
      const solve = (equation: string, answer: number, detail: string, wrong: number[]) => ask({
        en: `Find x: ${equation}`, lv: `Atrodi x: ${equation}`, ru: `Найди x: ${equation}`,
      }, answer, detail, wrong, 0);
      if (mode === 0) return solve(`x + ${n} = ${x + n}`, x, `${x + n} − ${n} = ${x}.`, [x + 2 * n, n]);
      if (mode === 1) return solve(`x − ${n} = ${x}`, x + n, `${x} + ${n} = ${x + n}.`, [x - n, x]);
      return solve(`${c}x = ${c * x}`, x, `${c * x} ÷ ${c} = ${x}.`, [c * x - c, x + c]);
    }
    case 'hard-operations-explore-4': {
      const p = 122 + v % 377, q = 121 + Math.floor(v / 377) % 378, sum = p + q, answer = Math.round(sum / 10) * 10;
      return ask({
        en: `Add ${p} + ${q} exactly, then round the total to the nearest ten.`,
        lv: `Precīzi saskaiti ${p} + ${q}, tad noapaļo summu līdz tuvākajam desmitam.`,
        ru: `Точно сложи ${p} + ${q}, затем округли сумму до ближайшего десятка.`,
      }, answer, `${p} + ${q} = ${sum} ≈ ${answer}.`, [answer + 10, answer - 10], 0);
    }
    case 'hard-operations-explore-5': {
      const near = 100 - b, times = 3 + v % 7;
      return value(`${times} × ${near}`, times * near, `${times} × 100 = ${times * 100}; ${times} × ${b} = ${times * b}; ${times * 100} − ${times * b} = ${times * near}.`, [times * 100 - b, times * 100 + times * b]);
    }
    case 'hard-operations-explore-6': {
      const start = 12 + v % 29, less = 5 + Math.floor(v / 29) % 17, answer = start * c - less;
      return ask({
        en: `Start at ${start}. Multiply by ${c}, then subtract ${less}. What number do you reach?`,
        lv: `Sāc ar ${start}. Reizini ar ${c} un tad atņem ${less}. Kādu skaitli iegūsti?`,
        ru: `Начни с ${start}. Умножь на ${c}, затем вычти ${less}. Какое число получится?`,
      }, answer, `${start} × ${c} = ${start * c}; ${start * c} − ${less} = ${answer}.`, [(start - less) * c, start * c + less], 0);
    }
    case 'hard-operations-explore-7': {
      const boxes = 4 + v % 6, each = 12 + Math.floor(v / 6) % 13, gone = 11 + Math.floor(v / 78) % 29, answer = boxes * each - gone;
      return ask({
        en: `A school orders ${boxes} boxes of ${each} pens and hands out ${gone} pens. How many pens remain?`,
        lv: `Skola pasūta ${boxes} kastes pa ${each} ${lvForm(each, 'pildspalvai', 'pildspalvām')} un izdala ${gone} ${lvForm(gone, 'pildspalvu', 'pildspalvas')}. Cik pildspalvu paliek?`,
        ru: `Школа заказывает ${boxes} ${ruForm(boxes, 'коробку', 'коробки', 'коробок')} по ${each} ${ruForm(each, 'ручке', 'ручки', 'ручек')} и раздаёт ${gone} ${ruForm(gone, 'ручку', 'ручки', 'ручек')}. Сколько ручек остаётся?`,
      }, answer, `${boxes} × ${each} = ${boxes * each}; ${boxes * each} − ${gone} = ${answer}.`, [boxes * each, boxes * each + gone], 0);
    }
    case 'hard-operations-explore-10': {
      const x = 7 + v % 8, y = 6 + Math.floor(v / 8) % 4, z = 11 + Math.floor(v / 32) % 17, answer = z + x * y, wrong = (z + x) * y;
      return ask({
        en: `Max wrote ${z} + ${x} × ${y} = ${wrong}. What is the correct value?`,
        lv: `Makss uzrakstīja ${z} + ${x} × ${y} = ${wrong}. Kāda ir pareizā vērtība?`,
        ru: `Макс записал ${z} + ${x} × ${y} = ${wrong}. Какое значение верно?`,
      }, answer, `${x} × ${y} = ${x * y}; ${z} + ${x * y} = ${answer}.`, [wrong, answer - y], 0);
    }
    default: return null;
  }
}
