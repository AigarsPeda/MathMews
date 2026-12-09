import type { LearningLesson } from '@/types/curriculum';
import type { ReviewQuestion } from '@/constants/learning-review';
import { numericReview, reviewChoiceOrder, reviewHash } from '@/utils/review-question';

type Text = ReviewQuestion['prompt'];
type Fraction = readonly [number, number];
type Skill = 'colored-count' | 'halves' | 'quarters' | 'thirds' | 'name' | 'unit' | 'same-pieces' | 'equal-picture' | 'group'
  | 'name-large' | 'line' | 'equal' | 'same-top' | 'half' | 'amount' | 'common' | 'add-alike' | 'add-unlike' | 'mixed'
  | 'times' | 'decimal' | 'steps';

/** One skill per lesson; mixed review lessons rotate through several. Tenths and hundredths stay in the model reviews. */
const SKILLS: Record<string, Skill[]> = {
  'easy-fractions-parts': ['colored-count'],
  'easy-fractions-pictures': ['halves'],
  'easy-fractions-explore-3': ['quarters'],
  'easy-fractions-explore-4': ['thirds'],
  'easy-fractions-explore-5': ['name'],
  'easy-fractions-explore-6': ['unit'],
  'easy-fractions-explore-7': ['same-pieces'],
  'easy-fractions-explore-8': ['equal-picture'],
  'easy-fractions-explore-9': ['group'],
  'easy-fractions-explore-10': ['name', 'unit', 'group'],
  'medium-fractions-value': ['unit'],
  'medium-fractions-equivalent': ['name-large'],
  'medium-fractions-explore-3': ['line'],
  'medium-fractions-explore-4': ['equal'],
  'medium-fractions-explore-5': ['same-top', 'half'],
  'medium-fractions-explore-6': ['amount'],
  'medium-fractions-explore-10': ['equal'],
  'hard-fractions-amounts': ['amount'],
  'hard-fractions-apply': ['equal'],
  'hard-fractions-explore-3': ['common'],
  'hard-fractions-explore-4': ['add-alike'],
  'hard-fractions-explore-5': ['add-unlike'],
  'hard-fractions-explore-6': ['mixed'],
  'hard-fractions-explore-7': ['times'],
  'hard-fractions-explore-8': ['decimal'],
  'hard-fractions-explore-9': ['steps'],
  'hard-fractions-explore-10': ['equal', 'add-unlike', 'steps'],
};

const same = (text: string): Text => ({ en: text, lv: text, ru: text });
const label = ([n, d]: Fraction) => `${n}/${d}`;
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;

export function getFractionReview(lesson: LearningLesson, day: number): ReviewQuestion | null {
  const skills = SKILLS[lesson.id];
  if (!skills) return null;
  const key = `${lesson.id}/${day}`, v = reviewHash(`${key}/values`);
  const skill = skills[(day + reviewHash(lesson.id)) % skills.length];
  const easy = lesson.difficulty === 'easy', hard = lesson.difficulty === 'hard';
  /** Independent small draws from the same daily seed. */
  const draw = (salt: string, count: number) => reviewHash(`${key}/${salt}`) % count;
  const options = (prompt: Text, answer: string, wrong: string[], explanation: Text, extra: Partial<ReviewQuestion> = {}): ReviewQuestion => {
    const choices = reviewChoiceOrder([answer, ...[...new Set(wrong)].filter(w => w !== answer).slice(0, 2)], key);
    return { prompt, choices, correctIndex: choices.indexOf(answer), explanation, ...extra };
  };
  const number = (prompt: Text, answer: number, explanation: string, wrong: number[]) => numericReview(prompt, answer, explanation, key, wrong, 0);
  const largest = (list: Fraction[], prompt: (names: string[]) => Text): ReviewQuestion => {
    const sorted = [...list].sort((a, b) => b[0] / b[1] - a[0] / a[1]);
    const shown = reviewChoiceOrder(list.map(label), `${key}/shown`);
    return options(prompt(shown), label(sorted[0]), sorted.slice(1).map(label), same(`${sorted.map(label).join(' > ')}.`));
  };
  const biggest = (names: string[]): Text => ({
    en: `Which is the biggest: ${names[0]}, ${names[1]} or ${names[2]}?`,
    lv: `Kura daļa ir vislielākā: ${names[0]}, ${names[1]} vai ${names[2]}?`,
    ru: `Что больше всего: ${names[0]}, ${names[1]} или ${names[2]}?`,
  });
  /** Three different items from a list. */
  const three = <T,>(list: readonly T[]) => [0, 1, 2].map(i => list[(draw('start', list.length) + i * (1 + draw('gap', Math.floor((list.length - 1) / 2)))) % list.length]);

  if (skill === 'colored-count') {
    const d = [2, 3, 4, 6][draw('d', 4)], n = 1 + draw('n', d);
    return { ...number({ en: 'How many of the equal parts are colored?', lv: 'Cik vienādo daļu ir iekrāsotas?', ru: 'Сколько равных частей закрашено?' }, n, `${n}/${d}.`, [d - n, d]),
      diagram: { parts: d, colored: n } };
  }
  if (skill === 'halves' || skill === 'quarters' || skill === 'thirds') {
    const d = skill === 'halves' ? 2 : skill === 'quarters' ? 4 : 3, n = d === 2 ? 1 : 1 + draw('n', d - 1), each = 1 + draw('each', d === 2 ? 8 : 4), total = each * d;
    return { ...number({
      en: `A bar has ${total} equal squares. How many squares are ${n}/${d} of it?`,
      lv: `Tāfelītē ir vienādas rūtiņas: ${total}. Cik rūtiņu ir ${n}/${d} no tās?`,
      ru: `Равных долек в плитке: ${total}. Сколько долек составляют ${n}/${d} плитки?`,
    }, n * each, `${total} ÷ ${d} = ${each}, ${each} × ${n} = ${n * each}.`, [each, total - n * each, d]), diagram: { parts: total, colored: 0 } };
  }
  if (skill === 'name' || skill === 'name-large') {
    const d = skill === 'name' ? [3, 4, 5, 6][draw('d', 4)] : [5, 6, 7, 8, 9, 10][draw('d', 6)], n = 1 + draw('n', d - 1);
    return options({ en: 'Which fraction of this whole is colored?', lv: 'Kāda šī veselā daļa ir iekrāsota?', ru: 'Какая часть целого закрашена?' },
      `${n}/${d}`, [`${d - n}/${d}`, `${n}/${skill === 'name' && d === 6 ? 8 : d + 1}`, `${n + 1}/${d}`], same(`${n}/${d}.`), { diagram: { parts: d, colored: n } });
  }
  if (skill === 'unit' || skill === 'same-pieces' || skill === 'same-top') {
    // The pictured strip gives young learners one side of every comparison.
    let shown: Fraction, answer: Fraction, wrong: Fraction[];
    const take = (list: number[], salt: string) => list[draw(salt, list.length)];
    if (skill === 'unit') {
      const family = easy ? [2, 3, 4, 5, 6, 8] : [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
      const middle = easy ? [3, 4, 5] : [4, 5, 6, 7, 8], d = take(middle, 'd');
      const smaller = family.filter(x => x > d), first = take(smaller, 'first');
      shown = [1, d]; answer = [1, take(family.filter(x => x < d), 'answer')];
      wrong = [[1, first], [1, take(smaller.filter(x => x !== first), 'second')]];
    } else if (skill === 'same-pieces') {
      const d = take([4, 5, 6, 8], 'd'), n = 2 + draw('n', d - 2);
      const lower = Array.from({ length: n }, (_, i) => i), first = take(lower, 'first');
      shown = [n, d]; answer = [n + 1 + draw('answer', d - n), d];
      wrong = [[first, d], [take(lower.filter(x => x !== first), 'second'), d]];
    } else {
      const n = 2 + draw('n', 3), d = n + 3 + draw('d', 3), first = d + 1 + draw('first', 2);
      shown = [n, d]; answer = [n, n + 1 + draw('answer', d - n - 1)];
      wrong = [[n, first], [n, first + 2 + draw('second', 2)]];
    }
    const [n, d] = shown, name = label(shown);
    return options({
      en: `The strip shows ${name}. Which fraction is bigger than that?`,
      lv: `Joslā redzams ${name}. Kura daļa ir lielāka?`,
      ru: `На полоске показано ${name}. Какая дробь больше?`,
    }, label(answer), wrong.map(label), same(`${label(answer)} > ${name}.`), { diagram: { parts: d, colored: n } });
  }
  if (skill === 'common') {
    const sets: Fraction[][] = [[[2, 3], [3, 5], [7, 12]], [[3, 4], [5, 8], [7, 10]], [[5, 6], [7, 9], [3, 4]], [[4, 5], [7, 10], [3, 4]], [[5, 12], [3, 8], [1, 3]],
      [[7, 15], [2, 5], [1, 2]], [[5, 9], [7, 12], [1, 2]], [[8, 9], [5, 6], [11, 12]], [[3, 7], [1, 2], [5, 14]]];
    return largest(sets[draw('set', sets.length)], biggest);
  }
  if (skill === 'half') {
    const d = [5, 7, 9, 11][draw('d', 4)], n = Math.ceil(d / 2), e = d + 2, f = d + 4;
    const answer = `${n}/${d}`, wrong = [`${Math.floor(e / 2)}/${e}`, `${Math.floor(f / 2) - 1}/${f}`], shown = reviewChoiceOrder([answer, ...wrong], `${key}/shown`);
    return options({
      en: `Which of these is more than one half: ${shown[0]}, ${shown[1]} or ${shown[2]}?`,
      lv: `Kura daļa ir vairāk par pusi: ${shown[0]}, ${shown[1]} vai ${shown[2]}?`,
      ru: `Что больше половины: ${shown[0]}, ${shown[1]} или ${shown[2]}?`,
    }, answer, wrong, same(`${n * 2}/${d * 2} > ${d}/${d * 2}.`), { diagram: { parts: 2, colored: 1 } });
  }
  if (skill === 'equal-picture') {
    const pairs = [[1, 2, 2, 4], [2, 4, 4, 8], [4, 6, 2, 3], [1, 4, 2, 8], [3, 4, 6, 8], [4, 8, 2, 4], [1, 3, 2, 6], [2, 3, 4, 6], [6, 8, 3, 4]];
    const [n, d, a, b] = pairs[draw('pair', pairs.length)];
    return options({ en: 'Which fraction shows the same colored amount?', lv: 'Kura daļa rāda to pašu iekrāsoto daudzumu?', ru: 'Какая дробь показывает такую же закрашенную часть?' },
      `${a}/${b}`, [`${a - 1}/${b}`, `${a + 1}/${b}`, `${a + 2}/${b}`], same(`${n}/${d} = ${a}/${b}.`), { diagram: { parts: d, colored: n } });
  }
  if (skill === 'group') {
    const d = [2, 3, 4][draw('d', 3)], each = 1 + draw('each', 4), total = each * d;
    return { ...number({
      en: `What is 1/${d} of ${total} cookies?`,
      lv: `Cepumi: ${total}. Cik ir 1/${d} no tiem?`,
      ru: `Всего печений: ${total}. Сколько это: 1/${d} от всех?`,
    }, each, `${total} ÷ ${d} = ${each}.`, [d, total - each, each + 2]), diagram: { parts: total, colored: 0 } };
  }
  if (skill === 'line') {
    const d = [3, 4, 5, 6, 8][draw('d', 5)], n = 1 + draw('n', d - 1), divisions = d <= 4 && draw('double', 2) ? d * 2 : d, steps = n * divisions / d;
    return numericReview({
      en: `From 0 to 1, a number line has ${divisions} equal intervals. How many steps from 0 reach ${n}/${d}?`,
      lv: `Skaitļu taisne no 0 līdz 1 sadalīta vienādos intervālos: ${divisions}. Cik soļu no 0 jāveic, lai nonāktu pie ${n}/${d}?`,
      ru: `Равных промежутков на прямой от 0 до 1: ${divisions}. Сколько шагов от 0 до ${n}/${d}?`,
    }, steps, `${steps}/${divisions} = ${n}/${d}.`, key, [steps + 1, divisions - steps], 0, divisions);
  }
  if (skill === 'equal') {
    const bases: Fraction[] = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5], [5, 6]];
    const [n, d] = bases[draw('base', bases.length)];
    // The Medium picture stays countable.
    const factors = [2, 3, 4].filter(f => hard || d * f <= 12), factor = factors[draw('factor', factors.length)], simplify = draw('way', 2) === 0;
    const source: Fraction = simplify ? [n * factor, d * factor] : [n, d], answer: Fraction = simplify ? [n, d] : [n * factor, d * factor];
    const wrong = [answer[0] + 1, answer[0] - 1, answer[0] + 2].filter(top => top >= 0 && top <= answer[1]).map(top => `${top}/${answer[1]}`);
    return options({ en: `Which fraction equals ${label(source)}?`, lv: `Kura daļa ir vienāda ar ${label(source)}?`, ru: `Какая дробь равна ${label(source)}?` },
      label(answer), wrong, same(`${label(source)} = ${label(answer)}.`), hard ? {} : { diagram: { parts: source[1], colored: source[0] } });
  }
  if (skill === 'amount') {
    const d = [3, 4, 5, 6, 8][draw('d', 5)], n = 1 + draw('n', d - 1), each = 2 + draw('each', hard ? 11 : 7), total = each * d;
    const result = number({ en: `What is ${n}/${d} of ${total}?`, lv: `Cik ir ${n}/${d} no ${total}?`, ru: `Сколько будет ${n}/${d} от ${total}?` },
      n * each, `${total} ÷ ${d} = ${each}, ${each} × ${n} = ${n * each}.`, [each, total - n * each, n * each + d]);
    return hard ? result : { ...result, diagram: { parts: d, colored: n } };
  }
  if (skill === 'add-alike') {
    const d = [9, 11, 13, 15, 17][draw('d', 5)], a = 2 + draw('a', 4), b = 1 + draw('b', 3);
    return options({ en: `Work out ${a}/${d} + ${b}/${d}.`, lv: `Aprēķini ${a}/${d} + ${b}/${d}.`, ru: `Вычисли ${a}/${d} + ${b}/${d}.` },
      `${a + b}/${d}`, [`${a + b}/${2 * d}`, `${a + b + 1}/${d}`, `${a + b - 1}/${d}`], same(`${a}/${d} + ${b}/${d} = ${a + b}/${d}.`));
  }
  if (skill === 'add-unlike') {
    const pairs = [[2, 4], [2, 3], [3, 4], [3, 6], [4, 6], [2, 5], [3, 5], [4, 8], [5, 10]];
    const [a, b] = pairs[draw('pair', pairs.length)], d = a * b / gcd(a, b), top = d / a + d / b;
    return options({ en: `Work out 1/${a} + 1/${b}.`, lv: `Aprēķini 1/${a} + 1/${b}.`, ru: `Вычисли 1/${a} + 1/${b}.` },
      `${top}/${d}`, [`2/${a + b}`, `${top + 1}/${d}`, `${top - 1}/${d}`], same(`${d / a}/${d} + ${d / b}/${d} = ${top}/${d}.`));
  }
  if (skill === 'mixed') {
    const d = [3, 4, 5, 6, 8][draw('d', 5)], whole = 1 + draw('whole', 4), rest = 1 + draw('rest', d - 1), top = whole * d + rest;
    const answer = `${whole} ${rest}/${d}`;
    return options({ en: `Which mixed number equals ${top}/${d}?`, lv: `Kurš jauktais skaitlis ir vienāds ar ${top}/${d}?`, ru: `Какое смешанное число равно ${top}/${d}?` },
      answer, [`${whole + 1} ${rest}/${d}`, `${whole} ${rest + 1}/${d}`, `${rest} ${whole}/${d}`], same(`${whole} × ${d} + ${rest} = ${top}, ${top}/${d} = ${answer}.`));
  }
  if (skill === 'times') {
    const d = [5, 7, 8, 9, 11][draw('d', 5)], n = 2 + draw('n', 3), k = 3 + draw('k', 6);
    return options({ en: `Work out ${k} × ${n}/${d}.`, lv: `Aprēķini ${k} × ${n}/${d}.`, ru: `Вычисли ${k} × ${n}/${d}.` },
      `${k * n}/${d}`, [`${k * n}/${k * d}`, `${k + n}/${d}`, `${k * n + 1}/${d}`], same(`${k} × ${n} = ${k * n}, ${k} × ${n}/${d} = ${k * n}/${d}.`));
  }
  if (skill === 'decimal') {
    const d = [2, 4, 5, 10, 20, 25, 50][draw('d', 7)], n = 1 + draw('n', d - 1);
    const show = (value: number) => String(Math.round(value * 100) / 100);
    const answer = show(n / d);
    const result = options({ en: `Which decimal equals ${n}/${d}?`, lv: `Kura decimāldaļa ir vienāda ar ${n}/${d}?`, ru: `Какая десятичная дробь равна ${n}/${d}?` },
      answer, [show(n / d + 0.1), show(n / d / 10), show(n / d + 0.05)], { en: `${n}/${d} = ${answer}.`, lv: `${n}/${d} = ${answer.replace('.', ',')}.`, ru: `${n}/${d} = ${answer.replace('.', ',')}.` });
    const comma = result.choices.map(c => c.replace('.', ','));
    return { ...result, localizedChoices: { en: result.choices, lv: comma, ru: comma } };
  }
  // Two fractions of one total, then the rest.
  const shares = [[3, 5, 1, 4, 20], [1, 2, 1, 3, 6], [2, 5, 1, 3, 15], [3, 8, 1, 4, 8], [1, 3, 1, 4, 12], [5, 9, 1, 3, 9]];
  const [a, b, c, e, unit] = shares[draw('shares', shares.length)], total = unit * (2 + draw('times', unit < 15 ? 5 : 3)), rest = total - total * a / b - total * c / e;
  return number({
    en: `A team plays ${total} matches, wins ${a}/${b} and draws ${c}/${e}. How many does it lose?`,
    lv: `Spēles: ${total}. Uzvarētas ${a}/${b}, neizšķirtas ${c}/${e}. Cik spēļu zaudētas?`,
    ru: `Матчей сыграно: ${total}. Выиграно ${a}/${b}, вничью ${c}/${e}. Сколько матчей проиграно?`,
  }, rest, `${total} − ${total * a / b} − ${total * c / e} = ${rest}.`, [total * a / b, total * c / e, total - rest]);
}
