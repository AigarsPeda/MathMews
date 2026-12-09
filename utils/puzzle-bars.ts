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
