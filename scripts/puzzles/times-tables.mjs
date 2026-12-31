import { W } from './addition-path.mjs';

// Each Easy lesson covers a whole column. Vary the order after the first few
// facts so the next answer cannot always be found by counting on.
const easy = [1, 2, 5, 10, 3, 4, 6, 7, 8, 9].map((n, i) => ({
  title: W(`Multiply by ${n}`, `Reizini ar ${n}`, `Умножение на ${n}`),
  description: W(`Multiply each number from 1 to 10 by ${n}.`, `Reizini skaitļus no 1 līdz 10 ar ${n}.`, `Умножай числа от 1 до 10 на ${n}.`),
  tables: [n],
  facts: (i < 2 ? [1,2,3,4,5,6,7,8,9,10] : i % 2 ? [1,2,4,3,5,7,6,9,8,10] : [1,2,3,5,4,6,8,7,10,9]).map(a => [a, n]),
}));

// A pair is one fact. On missing-factor boards the first number is the
// number of equal groups on the balance, the second is the unknown.
const medium = [
  [[2,5,10], [[2,5],[3,2],[4,10],[6,5],[9,2],[8,10],[7,2],[9,5],[6,10],[8,5]]],
  [[3,4], [[2,3],[3,4],[5,3],[4,4],[7,3],[6,4],[8,3],[9,4],[6,3],[8,4]]],
  [[5,6], [[3,5],[2,6],[4,6],[5,5],[6,6],[7,5],[8,6],[9,6],[8,5],[7,6]]],
  [[7,8], [[2,7],[3,8],[4,7],[5,8],[6,7],[4,8],[7,7],[6,8],[9,7],[8,8]]],
  [[9,10], [[2,9],[4,10],[3,9],[5,10],[6,9],[7,10],[8,9],[7,9],[8,10],[9,9]]],
  [[2,3,5], [[5,3],[3,7],[8,2],[2,9],[5,6],[4,3],[3,9],[7,5],[2,6],[5,8]]],
  [[4,6], [[3,6],[4,5],[7,4],[6,6],[4,4],[8,6],[6,9],[8,4],[4,10],[6,7]]],
  [[7,8,9], [[5,7],[8,3],[4,9],[7,6],[9,5],[6,8],[8,8],[8,7],[9,6],[8,10]]],
  [[3,4,6,7,8,9], [[4,6],[3,8],[7,7],[6,5],[4,7],[9,3],[7,8],[8,6],[6,9],[9,9]]],
  [[2,3,4,5,6,7,8,9,10], [[7,5],[4,8],[6,6],[9,7],[3,10],[9,5],[7,6],[9,8],[8,8],[6,10]]],
].map(([tables, facts], i) => {
  const list = tables.join(', ');
  const join = word => tables.slice(0, -1).join(', ') + word + tables.at(-1);
  const names = W(join(' and '), join(' un '), join(' и '));
  const title = i < 5 ? W(`Mixed tables · ${list}`, `Reizini ar ${names.lv}`, `Умножение на ${names.ru}`)
    : i < 8 ? W(`Missing factors · ${list}`, `Atrodi reizinātāju · ${list}`, `Найди множитель · ${list}`)
    : i === 8 ? W('Tricky products', 'Grūtākie reizinājumi', 'Сложные примеры')
    : W('All tables together', 'Viss reizrēķins', 'Вся таблица умножения');
  const description = i < 5
    ? W(`Practise multiplying by ${names.en}.`, `Trenējies reizināt ar ${names.lv}.`, `Тренируйся умножать на ${names.ru}.`)
    : i < 8 ? W(`Find the missing factor in the ${names.en} times tables.`, `Atrodi, ar ko jāreizina ${names.lv}, lai iegūtu doto rezultātu.`, `Найди пропущенный множитель в примерах на умножение на ${names.ru}.`)
    : i === 8 ? W('Check the missing factors by multiplying.', 'Pārbaudi atrastos reizinātājus reizinot.', 'Проверь найденные множители умножением.')
    : W('Find both products and missing factors across the tables.', 'Atrodi gan reizinājumus, gan trūkstošos reizinātājus.', 'Находи произведения и пропущенные множители по всей таблице.');
  return { tables, facts, title, description };
});

const productHint = W('The first number tells you how many rows there are. Count by the number in each row.',
  'Pirmais skaitlis rāda, cik ir rindu. Skaiti uz priekšu pa tik, cik ir katrā rindā.',
  'Первое число показывает, сколько рядов. Считай с шагом, равным числу предметов в ряду.');
const factorHint = W('Try the same number in each space. Multiply it by the number of spaces to check the total.',
  'Katrā lodziņā liec vienu un to pašu skaitli. Reizini to ar lodziņu skaitu un pārbaudi rezultātu.',
  'Поставь одно и то же число в каждое окошко. Умножь его на число окошек и проверь результат.');

// Pick the worked example at authoring time. Neither its factors nor any
// spoken running total may give away the number the player needs.
function helpFor(a, b, missing) {
  const answer = missing ? b : a * b;
  const fours = [3, 4, 8, 12], fives = [2, 5, 10];
  const useFives = fours.includes(answer) || (!fives.includes(answer) && [a,b].some(n => n === 3 || n === 4));
  return (missing ? 'factor_' : 'times_') + (useFives ? 'fives' : 'fours');
}

// Keep each picture uniform and stable across retries, languages and the worked solution.
const counters = ['ball', 'cookie', 'shell', 'mouse', 'star', 'leaf', 'book'];

function task(a, b, format, seed) {
  const missing = format === 'factor', total = a * b, answer = missing ? b : total;
  // Offer nearby table entries, varying the rank of the correct answer.
  const unit = missing ? 1 : b, value = answer / unit;
  const start = Math.max(1, Math.min(8, value - seed % 3));
  const options = [start, start + 1, start + 2].map(n => String(n * unit));
  const choices = options.slice(seed % 2).concat(options.slice(0, seed % 2));
  const correctIndex = choices.indexOf(String(answer));
  const common = { correctIndex, helpTemplate: helpFor(a, b, missing), explanation: `${a} × ${b} = ${total}.` };
  if (missing) return { ...common, type: 'balance', payload: { leftDisplay: `${a} × ?`, rightValue: total, choices },
    question: W(`${a} × ? = ${total}. Which factor is missing?`, `${a} × ? = ${total}. Kura reizinātāja trūkst?`, `${a} × ? = ${total}. Какой множитель пропущен?`), hint: factorHint };
  const question = W(`What is ${a} × ${b}?`, `Cik ir ${a} × ${b}?`, `Сколько будет ${a} × ${b}?`);
  const result = { ...common, type: 'multiple_choice', question, choices, hint: productHint,
    taskVisual: { kind: 'array', rows: a, columns: b, object: counters[seed % counters.length], table: true } };
  if (format === 'write') result.response = { kind: 'write', answer: String(answer), format: 'number' };
  if (format === 'yes' || format === 'no') result.response = { kind: 'judge', isCorrect: format === 'yes',
    proposed: format === 'yes' ? String(answer) : choices[(correctIndex + 1 + seed % 2) % 3] };
  return result;
}

export function appendTimesTables({ topics, lessons, puzzles, pathExtras }) {
  const topicId = 'times-tables';
  topics.splice(topics.findIndex(t => t.id === 'multiplication') + 1, 0, {
    id: topicId, icon: 'multiplication', title: W('Times tables', 'Reizrēķins', 'Таблица умножения'),
    description: W('Practise multiplication facts from 1 to 10.', 'Apgūsti reizrēķinu no 1 līdz 10.', 'Учи таблицу умножения от 1 до 10.'),
  });
  for (const [difficulty, track] of Object.entries({ easy, medium })) {
    const basic = difficulty === 'easy';
    let previous;
    for (const [i, { title, description, tables, facts }] of track.entries()) {
      const slug = basic ? `by-${tables[0]}` : `mix-${i + 1}`;
      const id = `${difficulty}-${topicId}-${slug}`, skillId = `${difficulty}.${topicId}.${slug}`;
      const prerequisiteSkillIds = previous ? [previous] : [];
      const lesson = { format: 'path', id, difficulty, topicId, title, description, skillId, prerequisiteSkillIds, tables, levels: [] };
      // Ten verdicts of each kind, without an alternating or fixed per-level pattern.
      const firstClaim = [0, 3, 4, 7, 9].includes(i) ? 'yes' : 'no';
      const lastClaim = [1, 2, 4, 6, 9].includes(i) ? 'yes' : 'no';
      const formats = basic
        ? ['pick','pick','write', firstClaim, 'pick','write','pick','write', lastClaim,'write']
        : i < 5 ? ['pick','write','pick','factor','write','pick','factor','write','factor','write']
        : ['pick','factor','write','factor','pick','write','factor','write','factor','factor'];
      const ids = facts.map(([a, b], slot) => {
        const puzzleId = `v2-${id}-${slot + 1}`;
        const format = formats[slot];
        // Keep the focus table visible when the other factor is unknown.
        const swap = format === 'factor' && !tables.includes(a);
        const spec = task(swap ? b : a, swap ? a : b, format, 11 * i + slot);
        for (const lang of ['en', 'lv', 'ru']) puzzles[lang][difficulty].push({
          id: puzzleId, difficulty, ageRange: basic ? [5, 7] : [7, 10], topic: topicId,
          ...spec, question: spec.question[lang], hint: spec.hint[lang],
          learning: { skillId, prerequisiteSkillIds, role: slot >= 8 ? 'review' : slot >= 4 ? 'application' : 'practice',
            representation: spec.taskVisual ? 'objects' : 'model', reasoningSteps: 1 },
        });
        if (slot < 8) lesson.levels.push({ id: `${id}-step-${slot + 1}`, kind: slot === 7 ? 'challenge' : 'practice',
          title, description, puzzleIds: [puzzleId], ...(slot === 7 ? { timeLimitSeconds: basic ? 180 : 240 } : {}) });
        return puzzleId;
      });
      pathExtras[id] = ids.slice(8);
      lessons.push(lesson);
      previous = skillId;
    }
  }
}
