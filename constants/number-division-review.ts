import type { ReviewQuestion } from '@/constants/learning-review';
import { reviewChoiceOrder } from '@/utils/review-question';

type Ask = (prompt: ReviewQuestion['prompt'], answer: number, detail: string, wrong?: number[], min?: number, max?: number) => ReviewQuestion;

const ruForm = (n: number, one: string, few: string, many: string) =>
  n % 100 >= 11 && n % 100 <= 14 ? many : n % 10 === 1 ? one : n % 10 >= 2 && n % 10 <= 4 ? few : many;
const lvForm = (n: number, one: string, many: string) => n % 10 === 1 && n % 100 !== 11 ? one : many;

/** Pick the smallest or biggest of three different numbers; the choices are exactly those three. */
function extreme(kind: 'smallest' | 'biggest', v: number, low: number, high: number, key: string): ReviewQuestion {
  const span = high - low + 1, a = low + v % span;
  const b = low + (a - low + 1 + Math.floor(v / span) % (span - 1)) % span;
  let c = low + Math.floor(v / (span * span)) % span;
  while (c === a || c === b) c = low + (c - low + 1) % span;
  const answer = (kind === 'smallest' ? Math.min : Math.max)(a, b, c);
  const choices = reviewChoiceOrder([a, b, c].map(String), key);
  const line = [a, b, c].sort((x, y) => x - y).join(' < ');
  return { choices, correctIndex: choices.indexOf(String(answer)), explanation: { en: `${line}.`, lv: `${line}.`, ru: `${line}.` },
    prompt: {
      en: `Which is the ${kind}: ${a}, ${b} or ${c}?`,
      lv: `Kurš ir ${kind === 'smallest' ? 'mazākais' : 'lielākais'}: ${a}, ${b} vai ${c}?`,
      ru: `Какое число самое ${kind === 'smallest' ? 'маленькое' : 'большое'}: ${a}, ${b} или ${c}?`,
    } };
}

/** Daily checks for the easy numbers path: the idea of each lesson, inside that lesson's number range. */
export function getNumbersReview(stage: number, v: number, mode: number, key: string, ask: Ask): ReviewQuestion {
  const near = (en: 'more' | 'less', n: number, max: number) => {
    const answer = en === 'more' ? n + 1 : n - 1;
    return ask({
      en: `Which number is one ${en} than ${n}?`,
      lv: `Kurš skaitlis ir par vienu ${en === 'more' ? 'lielāks' : 'mazāks'} nekā ${n}?`,
      ru: `Какое число на один ${en === 'more' ? 'больше' : 'меньше'}, чем ${n}?`,
    }, answer, `${n} ${en === 'more' ? '+' : '−'} 1 = ${answer}.`, [n], 0, max);
  };
  const hop = (steps: number, back: boolean) => {
    const start = back ? steps + v % (21 - steps) : v % (21 - steps), answer = back ? start - steps : start + steps;
    return ask({
      en: `Start at ${start}. Hop ${steps} ${steps === 1 ? 'step' : 'steps'} ${back ? 'back' : 'forward'}. Where do you land?`,
      lv: `Sāc pie ${start}. Lec ${steps} ${lvForm(steps, 'soli', 'soļus')} ${back ? 'atpakaļ' : 'uz priekšu'}. Kur nonāksi?`,
      ru: `Начни с ${start}. Прыгни на ${steps} ${ruForm(steps, 'шаг', 'шага', 'шагов')} ${back ? 'назад' : 'вперёд'}. Где окажешься?`,
    }, answer, `${start} ${back ? '−' : '+'} ${steps} = ${answer}.`, [back ? start + steps : Math.max(0, start - steps), answer + 1], 0, 20);
  };
  switch (stage) {
    case 0: return extreme('smallest', v, 1, 10, key);
    case 1: {
      const a = 4 + v % 7, b = 1 + Math.floor(v / 7) % (a - 2);
      return ask({
        en: `Anna has ${a} stars and Max has ${b}. How many more does Anna have?`,
        lv: `Annai ir ${a} ${lvForm(a, 'zvaigzne', 'zvaigznes')}, Maksam ${b}. Par cik Annai vairāk?`,
        ru: `У Анны ${a} ${ruForm(a, 'звезда', 'звезды', 'звёзд')}, у Макса ${b}. На сколько больше у Анны?`,
      }, a - b, `${a} − ${b} = ${a - b}.`, [a, b], 0, 10);
    }
    case 2: return near(mode === 1 ? 'less' : 'more', 2 + v % 10, 12);
    case 3: {
      const n = 2 + v % 13;
      return ask({ en: `Which number lies between ${n - 1} and ${n + 1}?`, lv: `Kurš skaitlis atrodas starp ${n - 1} un ${n + 1}?`, ru: `Какое число находится между ${n - 1} и ${n + 1}?` },
        n, `${n - 1} < ${n} < ${n + 1}.`, [n - 1, n + 1], 0, 15);
    }
    case 4: return extreme(mode === 1 ? 'smallest' : 'biggest', v, 8, 20, key);
    case 5: {
      const n = 1 + v % 9, teen = 10 + n;
      if (mode === 1) return ask({ en: `${teen} is 10 and how many more?`, lv: `${teen} ir 10 un vēl cik?`, ru: `${teen} это 10 и ещё сколько?` }, n, `10 + ${n} = ${teen}.`, [10, n + 1], 0, 20);
      return ask({ en: `10 and ${n} make which number?`, lv: `10 un vēl ${n} ir cik?`, ru: `10 и ещё ${n}. Какое это число?` }, teen, `10 + ${n} = ${teen}.`, [n, teen + 1], 0, 20);
    }
    case 6: return hop(1 + v % 3, mode === 1);
    case 7: return hop(4 + v % 5, mode === 1);
    case 8: return extreme('biggest', v, 21, 99, key);
    default:
      if (mode === 0) return extreme('biggest', v, 21, 99, key);
      if (mode === 1) return near('less', 21 + v % 80, 100);
      return hop(3 + v % 5, v % 2 === 0);
  }
}

/** Daily checks for the medium division path. Quotients stay within ten. */
export function getDivisionReview(stage: number, v: number, mode: number, ask: Ask): ReviewQuestion {
  const people = 2 + v % 4, each = 2 + Math.floor(v / 4) % 8;
  const sharing = () => ask({
    en: `Share ${people * each} cat treats equally among ${people} cats. How many does each cat get?`,
    lv: `Sadali ${people * each} ${lvForm(people * each, 'kaķu gardumu', 'kaķu gardumus')} vienādi ${people} kaķiem. Cik saņem katrs?`,
    ru: `Раздели ${people * each} ${ruForm(people * each, 'лакомство', 'лакомства', 'лакомств')} поровну между ${people} котами. Сколько получит каждый?`,
  }, each, `${people} × ${each} = ${people * each}.`, [each + 1, people], 0, 10);
  const grouping = () => ask({
    en: `Put ${people * each} toy mice into baskets, ${people} in each. How many baskets?`,
    lv: `Saliec ${people * each} ${lvForm(people * each, 'rotaļu peli', 'rotaļu peles')} grozos pa ${people}. Cik grozu vajag?`,
    ru: `Разложи ${people * each} ${ruForm(people * each, 'игрушечную мышь', 'игрушечные мыши', 'игрушечных мышей')} в корзины по ${people}. Сколько корзин?`,
  }, each, `${each} × ${people} = ${people * each}.`, [each + 1, people * each - people], 0, 10);
  const plain = (divisor: number) => ask({
    en: `What is ${divisor * each} ÷ ${divisor}?`, lv: `Cik ir ${divisor * each} ÷ ${divisor}?`, ru: `Сколько будет ${divisor * each} ÷ ${divisor}?`,
  }, each, `${each} × ${divisor} = ${divisor * each}.`, [each + 1, each - 1], 0, 10);
  const remainder = () => {
    const cats = 3 + v % 3, left = 1 + Math.floor(v / 3) % (cats - 1), total = cats * each + left;
    return ask({
      en: `Share ${total} cat treats equally among ${cats} cats. How many are left over?`,
      lv: `Sadali ${total} ${lvForm(total, 'kaķu gardumu', 'kaķu gardumus')} vienādi ${cats} kaķiem. Cik paliek pāri?`,
      ru: `Раздели ${total} ${ruForm(total, 'лакомство', 'лакомства', 'лакомств')} поровну между ${cats} котами. Сколько останется?`,
    }, left, `${cats} × ${each} = ${cats * each}; ${total} − ${cats * each} = ${left}.`, [each, cats], 0, 10);
  };
  const cars = () => {
    const seats = 3 + v % 4, full = 1 + Math.floor(v / 4) % 8, left = 1 + Math.floor(v / 32) % (seats - 1), total = seats * full + left;
    return ask({
      en: `${total} children ride in cars with ${seats} seats. How many cars are needed?`,
      lv: `${total} ${lvForm(total, 'bērns brauc', 'bērni brauc')} mašīnās, katrā ir ${seats} vietas. Cik mašīnu vajag?`,
      ru: `${total} ${ruForm(total, 'ребёнок едет', 'ребёнка едут', 'детей едут')} в машинах, мест в каждой: ${seats}. Сколько машин нужно?`,
    }, full + 1, `${seats} × ${full} = ${seats * full}; ${total} − ${seats * full} = ${left}; ${full} + 1 = ${full + 1}.`, [full, left], 0, 10);
  };
  const hidden = () => ask({
    en: `${people * each} ÷ ? = ${each}. Which number is hidden?`, lv: `${people * each} ÷ ? = ${each}. Kurš skaitlis ir paslēpies?`, ru: `${people * each} ÷ ? = ${each}. Какое число спряталось?`,
  }, people, `${people} × ${each} = ${people * each}.`, [people + 1, each], 0, 10);
  const together = () => {
    const total = people * each, first = Math.max(1, total - 12) + Math.floor(v / 32) % Math.min(total - 1, 12), second = total - first;
    return ask({
      en: `Anna has ${first} stars and Max has ${second}. ${people} friends share them all. How many each?`,
      lv: `Annai ir ${first} ${lvForm(first, 'zvaigzne', 'zvaigznes')}, Maksam ${second}. Visas sadala ${people} draugiem. Cik katram?`,
      ru: `У Анны ${first} ${ruForm(first, 'звезда', 'звезды', 'звёзд')}, у Макса ${second}. Все звёзды делят на ${people} друзей. Сколько каждому?`,
    }, each, `${first} + ${second} = ${total}; ${total} ÷ ${people} = ${each}.`, [total - people, each + 1], 0, 10);
  };
  switch (stage) {
    case 0: return sharing();
    case 1: return grouping();
    case 2: {
      const a = 2 + v % 8;
      return ask({ en: `${a} × ${each} = ${a * each}. What is ${a * each} ÷ ${a}?`, lv: `${a} × ${each} = ${a * each}. Cik ir ${a * each} ÷ ${a}?`, ru: `${a} × ${each} = ${a * each}. Чему равно ${a * each} ÷ ${a}?` },
        each, `${a} × ${each} = ${a * each}.`, [a, each + 1], 0, 10);
    }
    case 3: return plain([2, 5, 10][v % 3]);
    case 4: return plain([3, 4][v % 2]);
    case 5: return remainder();
    case 6: return cars();
    case 7: return hidden();
    case 8: return together();
    default: return mode === 0 ? remainder() : mode === 1 ? cars() : together();
  }
}
