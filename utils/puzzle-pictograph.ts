import type { EverydayModel } from '@/types/everyday';

export type PictographModel = Extract<EverydayModel, { kind: 'pictograph' }>;
export const TALLY_BUNDLE = 5;

/** Strokes as drawn: full bundles of five, then each loose line on its own. */
export const tallyGroups = (count: number): number[] => [
  ...Array<number>(Math.floor(count / TALLY_BUNDLE)).fill(TALLY_BUNDLE),
  ...Array<number>(count % TALLY_BUNDLE).fill(1),
];

/** One landing of the worked count: the picture (or tally group) `at` in `row`, and the number written under it. */
export type PictureStep = { row: number; at: number; shown: number };

type PicturePlan = {
  answer?: string;
  caption: string;
  steps: PictureStep[];
  /** Rows that hold the result of a comparison. */
  winners: number[];
  /** Pictures that take part in the question. The rest step back during the count. */
  involved: (row: number, at: number) => boolean;
};

/** The worked count behind a picture chart. It reads only the givens. */
export function picturePlan(model: PictographModel): PicturePlan {
  const { mode, task, rows, ask } = model;
  const key = model.key ?? 1;
  const asked = ask.map(i => rows[i].count);
  const times = (expression: string, value: number) => key === 1 ? `${expression} = ${value}` : `(${expression}) × ${key} = ${value * key}`;
  // Where each picture sits, in reading order: a mixed line is counted from left to right.
  const places = mode === 'mixed' ? (model.line ?? []).map((row, i, line) => ({ row, at: line.slice(0, i).filter(r => r === row).length }))
    : rows.flatMap((row, i) => (mode === 'tally' ? tallyGroups(row.count) : Array<number>(row.count).fill(1)).map((_, at) => ({ row: i, at })));
  const worth = (row: number, at: number) => (mode === 'tally' ? tallyGroups(rows[row].count)[at] : key);
  const running = (list: { row: number; at: number }[]) => {
    let total = 0;
    return list.map(place => ({ ...place, shown: total += worth(place.row, place.at) }));
  };
  if (task === 'repeat') {
    // Each picture gets its place in the repeating group, so the group is seen to start again.
    const line = model.line ?? [], unit = model.unit ?? 1;
    const next = rows[line[line.length % unit]].name;
    // Legend names are capitalised; inside a sentence-like caption only the first word is.
    const lower = (name: string) => name.charAt(0).toLocaleLowerCase() + name.slice(1);
    return { answer: next, caption: `${line.slice(0, unit).map((i, n) => n ? lower(rows[i].name) : rows[i].name).join(', ')} → ${lower(next)}`,
      steps: places.map((place, i) => ({ ...place, shown: i % unit + 1 })), winners: [], involved: () => true };
  }
  if (task === 'count' || task === 'total') {
    const steps = running(places.filter(place => ask.includes(place.row)));
    const sum = asked.reduce((a, b) => a + b, 0);
    let caption: string;
    if (task === 'total') caption = times(asked.join(' + '), sum);
    else if (mode === 'tally') {
      const loose = sum % TALLY_BUNDLE;
      const terms = [...Array<number>(Math.floor(sum / TALLY_BUNDLE)).fill(TALLY_BUNDLE), ...(loose ? [loose] : [])];
      caption = terms.length > 1 ? `${terms.join(' + ')} = ${sum}` : String(sum);
    } else caption = key === 1 ? String(sum) : `${sum} × ${key} = ${sum * key}`;
    return { answer: String(sum * key), caption, steps, winners: [], involved: row => ask.includes(row) };
  }
  if (task === 'difference') {
    const [high, low] = asked[0] >= asked[1] ? ask : [ask[1], ask[0]];
    const paired = rows[low].count, gap = rows[high].count - paired;
    const extra = (row: number, at: number) => row === high && at >= paired;
    return { answer: String(gap * key), caption: times(`${rows[high].count} − ${paired}`, gap), steps: running(places.filter(p => extra(p.row, p.at))), winners: [], involved: extra };
  }
  // Comparisons count each row on its own.
  const compared = task === 'match' ? rows.map((_, i) => i) : ask;
  const steps = compared.flatMap(i => running(places.filter(place => place.row === i)));
  const named = (i: number) => `${rows[i].name} ${rows[i].count}`;
  if (task === 'match') {
    const matches = compared.filter(i => i !== ask[0] && rows[i].count === asked[0]);
    return { answer: matches.map(i => rows[i].name)[0], caption: [ask[0], ...matches].map(named).join(' = '), steps, winners: [ask[0], ...matches], involved: () => true };
  }
  const [a, b] = ask;
  const sign = rows[a].count === rows[b].count ? '=' : rows[a].count > rows[b].count ? '>' : '<';
  const winners = sign === '=' ? [] : [sign === '>' ? a : b];
  return { answer: winners.map(i => rows[i].name)[0], caption: `${named(a)} ${sign} ${named(b)}`, steps, winners, involved: row => ask.includes(row) };
}
