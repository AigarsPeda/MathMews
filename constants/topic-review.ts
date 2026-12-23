import type { LearningLesson } from '@/types/curriculum';
import type { ReviewQuestion } from '@/constants/learning-review';
import { numericReview, reviewChoiceOrder, reviewHash } from '@/utils/review-question';
import { getOperationsReview } from '@/constants/operations-review';
import { getDivisionReview, getNumbersReview } from '@/constants/number-division-review';
import foundationPlans from '@/data/puzzle-foundations.json';

export function getTopicReview(lesson: LearningLesson, day: number, stage: number): ReviewQuestion | null {
  const key = `${lesson.id}/${day}`, v = reviewHash(`${key}/values`), mode = (day + reviewHash(lesson.id)) % 3;
  const ask = (prompt: ReviewQuestion['prompt'], answer: number, detail: string, wrong: number[] = [], min = 0, max = Infinity) =>
    numericReview(prompt, answer, detail, key, wrong, min, max);
  if (lesson.topicId === 'times-tables' && lesson.tables?.length) {
    const table = lesson.tables[v % lesson.tables.length];
    const other = 1 + Math.floor(v / lesson.tables.length) % 10;
    const total = other * table;
    if (lesson.difficulty === 'medium' && (mode === 1 || (stage >= 5 && mode === 2))) {
      const prompt = `${table} × ? = ${total}`;
      return ask({ en: `Find the missing factor. ${prompt}`, lv: `Atrodi trūkstošo reizinātāju. ${prompt}`,
        ru: `Найди пропущенный множитель. ${prompt}` }, other, `${table} × ${other} = ${total}.`, [], 1, 10);
    }
    const prompt = `${other} × ${table}`;
    return ask({ en: `What is ${prompt}?`, lv: `Cik ir ${prompt}?`, ru: `Сколько будет ${prompt}?` }, total, `${prompt} = ${total}.`,
      [total - table, total + table], 1, 100);
  }
  if (lesson.topicId === 'operations') return getOperationsReview(lesson.id, v, mode, ask);
  if (lesson.topicId === 'patterns') {
    const hard = lesson.difficulty === 'hard', factor = 2 + v % 2;
    const step = stage < 2 ? 1 + v % 2 : stage < 5 ? 1 + v % 3 : [2, 5][v % 2];
    const start = 1 + Math.floor(v / 7) % (hard ? 5 : 4);
    const decreasing = mode === 1, multiplicative = hard && mode !== 2;
    const sequence = Array.from({ length: 5 }, (_, i) => multiplicative ? start * factor ** i : start + step * i);
    if (decreasing) sequence.reverse();
    const index = mode === 2 ? 2 : 4, answer = sequence[index], shown = sequence.map((n, i) => i === index ? '?' : n).join(', ');
    const rule = multiplicative ? `${decreasing ? '÷' : '×'} ${factor}` : `${decreasing ? '−' : '+'} ${step}`;
    return ask({
      en: `Use the same rule at each step. What replaces ? in ${shown}?`,
      lv: `Katrā solī izmanto to pašu likumu. Kas jāliek ? vietā: ${shown}?`,
      ru: `Применяй одно правило на каждом шаге. Какое число вместо ? в ряду ${shown}?`,
    }, answer, `${rule}: ${sequence.join(', ')}.`, [answer + (multiplicative ? factor : step), answer - (multiplicative ? factor : step)]);
  }
  if (lesson.topicId === 'measurement') {
    const each = 3 + v % 17, groups = 2 + Math.floor(v / 17) % 4, target = groups + 1 + v % 4;
    if (mode === 0) return ask({
      en: `${groups} equal bags hold ${groups * each} grams altogether. How many grams do ${target} bags hold?`,
      lv: `${groups} vienādos maisiņos kopā ir ${groups * each} grami. Cik gramu ir ${target} tādos maisiņos?`,
      ru: `В ${groups} одинаковых пакетах всего ${groups * each} граммов. Сколько граммов в ${target} таких пакетах?`,
    }, each * target, `${groups * each} ÷ ${groups} × ${target} = ${each * target}.`, [groups * each + target - groups, each]);
    if (mode === 1) {
      const a = 22 + v % 77, b = 21 + Math.floor(v / 77) % 78, sum = a + b, answer = Math.round(sum / 10) * 10;
      // Every choice is a multiple of ten, with the correct value varying in rank.
      const rank = Math.floor(v / 5) % 3, options = rank === 0 ? [answer + 10, answer + 20] : rank === 1 ? [answer - 10, answer + 10] : [answer - 20, answer - 10];
      const question = ask({
        en: `Add ${a} + ${b} exactly, then round the total to the nearest ten.`,
        lv: `Precīzi saskaiti ${a} + ${b}, tad noapaļo summu līdz tuvākajam desmitam.`,
        ru: `Точно сложи ${a} + ${b}, затем округли сумму до ближайшего десятка.`,
      }, answer, `${a} + ${b} = ${sum} ≈ ${answer}.`);
      const ordered = [answer, ...options];
      const shift = reviewHash(`${key}/estimate-position`) % 3;
      question.choices = [...ordered.slice(shift), ...ordered.slice(0, shift)].map(String);
      question.correctIndex = question.choices.indexOf(String(answer));
      return question;
    }
    return ask({
      en: `${groups * each} items are arranged in rows of ${each}. How many rows are there?`,
      lv: `${groups * each} priekšmeti sakārtoti rindās pa ${each}. Cik rindu ir?`,
      ru: `${groups * each} предметов расположены рядами по ${each}. Сколько рядов?`,
    }, groups, `${groups * each} ÷ ${each} = ${groups}.`, [each, groups + 1]);
  }
  if (lesson.topicId === 'percentages') {
    const percent = [10, 20, 25, 50][v % 4], total = 20 * (3 + Math.floor(v / 4) % 13), part = total * percent / 100;
    if (mode === 0) return ask({
      en: `What is ${percent}% of ${total}?`, lv: `Cik ir ${percent}% no ${total}?`, ru: `Сколько составляет ${percent}% от ${total}?`,
    }, part, `${total} × ${percent} ÷ 100 = ${part}.`, [total - part, percent]);
    return ask({
      en: `A toy costs ${total} coins before a ${percent}% discount. What is the sale price?`,
      lv: `Rotaļlieta pirms ${percent}% atlaides maksā ${total} monētas. Kāda ir cena ar atlaidi?`,
      ru: `До скидки ${percent}% игрушка стоила ${total} монет. Какова цена со скидкой?`,
    }, total - part, `${total} × ${percent} ÷ 100 = ${part}; ${total} − ${part} = ${total - part}.`, [part, total + part, total - percent]);
  }
  if (lesson.topicId === 'logic') {
    const n = 2 * (5 + v % 25), divisor = [3, 4, 5][v % 3];
    if (mode === 0) return ask({
      en: `Which even number is greater than ${n - 2} and less than ${n + 2}?`,
      lv: `Kurš pāra skaitlis ir lielāks par ${n - 2} un mazāks par ${n + 2}?`,
      ru: `Какое чётное число больше ${n - 2} и меньше ${n + 2}?`,
    }, n, `${n - 2} < ${n} < ${n + 2}; ${n} ÷ 2 = ${n / 2}.`, [n - 1, n + 1]);
    if (mode === 1) {
      const answer = divisor * (3 + v % 6);
      return ask({
        en: `The code is greater than ${answer - divisor} and less than ${answer + divisor}. It is divisible by ${divisor}. What is the code?`,
        lv: `Kods ir lielāks par ${answer - divisor} un mazāks par ${answer + divisor}. Tas dalās ar ${divisor}. Kāds ir kods?`,
        ru: `Код больше ${answer - divisor} и меньше ${answer + divisor}. Он делится на ${divisor}. Чему равен код?`,
      }, answer, `${answer} ÷ ${divisor} = ${answer / divisor}.`, [answer - 1, answer + 1]);
    }
    if ([1, 4, 6].includes(stage)) {
      const d = v % 2 ? 3 : 5, k = 1 + Math.floor(v / 2) % 5, answer = d * (2 * k + 1);
      const rank = Math.floor(v / 11) % 3;
      const evenFactors = rank === 0 ? [2 * k + 2, 2 * k + 4] : rank === 1 ? [2 * k, 2 * k + 2] : [2 * k - 2, 2 * k];
      const choices = reviewChoiceOrder([String(answer), ...evenFactors.map(f => String(d * f))], key);
      return { prompt: {
        en: `Someone claims all multiples of ${d} are even. Which number disproves the claim?`,
        lv: `Kāds apgalvo, ka visi skaitļa ${d} daudzkārtņi ir pāra skaitļi. Kurš skaitlis atspēko apgalvojumu?`,
        ru: `Кто-то утверждает, что все числа, кратные ${d}, чётные. Какое число опровергает это утверждение?`,
      }, choices, correctIndex: choices.indexOf(String(answer)), explanation: {
        en: `${answer} = ${d} × ${2 * k + 1}, but ${answer} is odd.`,
        lv: `${answer} = ${d} × ${2 * k + 1}, bet ${answer} ir nepāra skaitlis.`,
        ru: `${answer} = ${d} × ${2 * k + 1}, но ${answer} — нечётное число.`,
      } };
    }
    return ask({
      en: `A box holds fewer than ${n} balls. Which amount is impossible?`,
      lv: `Kastē ir mazāk nekā ${n} bumbiņas. Kurš daudzums nav iespējams?`,
      ru: `В коробке меньше ${n} мячей. Какое количество невозможно?`,
    }, n, `${n} ≮ ${n}.`, [n - 1, n - 2], 0, n);
  }
  if (lesson.topicId === 'numbers') return getNumbersReview(stage, v, mode, key, ask);
  if (lesson.topicId === 'division' && lesson.difficulty === 'medium') return getDivisionReview(stage, v, mode, ask);
  if (lesson.topicId === 'multiplication' && stage >= 2 && mode === 1) {
    const tables = (lesson.difficulty === 'easy' ? foundationPlans.easyTables : foundationPlans.mediumTables)[stage];
    const a = tables[v % tables.length], b = 2 + Math.floor(v / 7) % (lesson.difficulty === 'easy' ? 5 : 9);
    // Review grouping using a fresh context without introducing division before it is taught.
    return ask({ en: `There are ${a} rows with ${b} seeds in each row. How many seeds altogether?`, lv: `Ir ${a} rindas, katrā ${b} sēklas. Cik sēklu kopā?`, ru: `Есть ${a} рядов по ${b} семян. Сколько всего семян?` }, a * b, `${a} × ${b} = ${a * b}.`, [a + b, a * (b - 1)]);
  }
  return null;
}
