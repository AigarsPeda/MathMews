import type { EverydayModel } from '@/types/everyday';

export type BarModel = Extract<EverydayModel, { kind: 'bars' }>;
export const groupLetter = (index: number) => String.fromCharCode(65 + index);
/** A story chart names its bars; the others use letters. */
export const barName = (model: BarModel, index: number) => model.names?.[index] ?? groupLetter(index);

type BarAnswer = {
  answer: string;
  caption: string;
  columns: number[];
  marks: number[];
};

export function barAnswer(model: BarModel): BarAnswer {
  const { task, values, index } = model;
  const columns = values.map((_, i) => i);
  const total = values.reduce((sum, value) => sum + value, 0);
  const sum = values.join(' + ');
  if (task === 'mean' || task === 'total') {
    const mean = task === 'mean';
    const value = mean ? total / values.length : total;
    const expression = mean ? `(${sum}) ÷ ${values.length}` : sum;
    return { answer: String(value), caption: `${expression} = ${value}`, columns, marks: mean ? [value] : [] };
  }
  if (task === 'difference' || task === 'range') {
    const compared = task === 'range' ? columns : model.pair ?? [0, 1];
    const heights = compared.map(i => values[i]);
    const high = Math.max(...heights), low = Math.min(...heights);
    const gap = high - low;
    return { answer: String(gap), caption: `${high} − ${low} = ${gap}`,
      columns: compared.filter(i => values[i] === high || values[i] === low), marks: [low, high] };
  }
  const most = task === 'most', least = task === 'least';
  const i = most ? values.indexOf(Math.max(...values)) : least ? values.indexOf(Math.min(...values)) : index;
  const letter = barName(model, i);
  const known = values.filter((_, n) => n !== i);
  const value = task === 'missing' ? (model.total ?? total) - known.reduce((a,b) => a+b, 0) : values[i];
  if (most || least) {
    const winners = columns.filter(i => values[i] === value);
    return { answer: letter, caption: winners.map(n => barName(model, n)).join(' = ') + ' = ' + value, columns: winners, marks: [value] };
  }
  const whole = model.mean === undefined ? model.total ?? total : `${values.length} × ${model.mean}`;
  const calculation = task === 'missing' ? [whole, ...known].join(' − ') + ' = ' : '';
  return { answer: String(value), caption: `${letter} = ${calculation}${value}`, columns: [i], marks: [value] };
}

export type Transfer = {
  from: number;
  to: number;
  amount: number;
  sourceBottom: number;
  targetBottom: number;
};

function levelTransfers(values: number[], mean: number) {
  const levels = [...values],
    pieces: Transfer[] = [];
  values.forEach((value, from) => {
    if (value <= mean) return;
    values.forEach((_, to) => {
      const amount = Math.min(levels[from] - mean, mean - levels[to]);
      if (amount <= 0) return;
      levels[from] -= amount;
      pieces.push({
        from,
        to,
        amount,
        sourceBottom: levels[from],
        targetBottom: levels[to],
      });
      levels[to] += amount;
    });
  });
  return pieces;
}

/** Keep the scale and the submitted answer stable while the reveal advances. */
export function barChartPlan(model: BarModel, submitted: string | undefined, solving: boolean, help: boolean) {
  const comparing =
    solving && (model.task === "difference" || model.task === "range");
  const solution = barAnswer(model);
  const [low = 0, high = low] = solution.marks;
  const transfers = model.task === "mean" ? levelTransfers(model.values, low) : [];
  const gap = comparing ? high - low : 0;
  const mean = model.task === "mean" && solving;
  const missing = model.task === "missing";
  const read = model.task === "read",
    extremum = model.task === "most" || model.task === "least";
  const known = model.values.map((_, i) => i).filter((i) => i !== model.index);
  const total = model.values.reduce((sum, value) => sum + value, 0);
  const numericChoice =
    submitted !== undefined && /^-?\d+(?:[.,]\d+)?$/.test(submitted)
      ? Number(submitted.replace(",", "."))
      : null;
  const names = model.values.map((_, i) => barName(model, i));
  const selectedBar = names.findIndex(name => name === submitted);
  const expectedHeight = extremum ? low : comparing ? high : Number(solution.answer);
  let attemptHeight = numericChoice;
  if (selectedBar >= 0) attemptHeight = model.values[selectedBar];
  else if (comparing && numericChoice !== null) attemptHeight = low + numericChoice;
  const stackTotal =
    solving && model.task === "total" && attemptHeight !== null;
  // A miss: the child's bar turns amber and a 10 pt+ tinted cap spans the gap to the true level on that same bar.
  const miss =
    solving && attemptHeight !== null && attemptHeight !== expectedHeight;
  let count = model.values.length;
  if (missing) count = known.length + 2;
  else if (mean) count = Math.max(1, transfers.length);
  else if (comparing && help) count = 3;
  else if (comparing || read || extremum) count = 2;
  const givenTotal = model.total ?? total;
  // The scale never changes on a miss: a total task keeps the entry axis; its child's total is a separate side bar.
  // Under a given mean the chart scales to twice the mean: the total would stretch the axis and do the first step.
  const missingTop =
    model.mean === undefined
      ? givenTotal
      : Math.max(2 * model.mean, ...known.map((i) => model.values[i]));
  const upper = Math.max(
    missing ? missingTop : Math.max(...model.values),
    stackTotal ? 0 : (attemptHeight ?? 0),
  );
  const targetStep = Math.max(1, upper / (5 * model.step));
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const stride =
    model.tick ??
    model.step *
      ([1, 2, 5, 10].map((n) => n * magnitude).find((n) => n >= targetStep) ??
        targetStep);
  const ceiling = Math.max(stride, Math.ceil(upper / stride) * stride);
  const max =
    model.task === "most" && ceiling === upper ? ceiling + stride : ceiling;
  const ticks = Array.from({ length: max / stride + 1 }, (_, i) => i * stride);
  const divisions = Array.from({length: Math.floor(max / model.step) + 1}, (_, i) => i * model.step);
  return {
    solution, names, comparing, low, high, transfers, gap, mean, missing, read, extremum, known,
    solving, help, sequential: model.task === "total" || missing, most: model.task === "most",
    numericChoice, selectedBar, expectedHeight, attemptHeight, miss, count, givenTotal, max, ticks, divisions,
  };
}
