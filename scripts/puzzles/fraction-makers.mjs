import assert from 'node:assert/strict';
import { W } from './addition-path.mjs';

export { W };

/** Puzzle makers shared by the three fraction levels. Choices are authored answer-first and rotated by fraction-path. */
export const value = text => String(text).split(' ').reduce((sum, part) => {
  const [n, d = 1] = part.split('/').map(Number);
  return sum + n / d;
}, 0);
const parts = text => text.split('/').map(Number);

const extra = (spec, o) => {
  if (o.review) spec.review = o.review;
  if (o.hint) spec.hint = o.hint;
  if (o.rep) spec.rep = o.rep;
  if (o.help) spec.helpTemplate = o.help;
  return spec;
};

export function build(q, n, d, exp, o = {}) {
  return extra({ type: 'fraction_build', q, exp, rep: 'fraction-model', payload: { numerator: n, denominator: d, ...(o.hide && { hideTarget: true }) } }, o);
}
export function match(q, pairs, exp, o = {}) {
  return extra({ type: 'fraction_match', q, exp, rep: 'fraction-model',
    payload: { pairs: pairs.map(([numerator, denominator], i) => ({ numerator, denominator, visual: i ? 'grid' : 'pie' })) } }, o);
}
export function strip(q, n, d, exp, o = {}) {
  const mode = o.equal ? 'equivalent' : 'build', partitions = o.equal ?? [d];
  if (o.equal) assert.ok(partitions.some(p => n * p % d === 0) && !partitions.includes(d));
  return extra({ type: 'fraction_strip', q, exp, rep: 'fraction-model', helpTemplate: o.equal ? 'fraction_equivalent' : 'fraction_strip_build',
    payload: { numerator: n, denominator: d, partitions, mode, guided: !!o.guided } }, o);
}
export function line(q, n, d, exp, o = {}) {
  const divisions = o.divisions ?? d;
  assert.ok(Number.isInteger(n * divisions / d));
  return extra({ type: 'fraction_number_line', q, exp, rep: 'number-line', helpTemplate: 'fraction_number_line',
    payload: { numerator: n, denominator: d, divisions, guided: !!o.guided } }, o);
}
/** The first fraction is the larger one; the side it appears on alternates. */
export function compare(q, bigger, smaller, exp, o = {}) {
  assert.ok(value(bigger) > value(smaller), `${bigger} > ${smaller}`);
  return extra({ type: 'compare', q, exp, rep: 'symbols', payload: { optionA: bigger, optionB: smaller },
    helpTemplate: o.help ?? 'fraction_compare_common' }, o);
}
export function equal(q, source, answer, wrong, exp, o = {}) {
  const [n, d] = parts(source);
  assert.ok(Math.abs(value(source) - value(answer)) < 1e-9 && wrong.every(w => Math.abs(value(w) - value(source)) > 1e-9), `${source} = ${answer}`);
  return extra({ type: 'fraction_equivalent', q, exp, rep: 'symbols', rotate: true, helpTemplate: 'fraction_equivalent',
    payload: { numerator: n, denominator: d, choices: [answer, ...wrong] } }, o);
}
/**
 * Options: pie [n,d] draws one shaded whole; versus [[n,d],[n,d]] draws two strips; amount [n,d,whole] draws the amount
 * split into groups; share [items,groups,object] deals real objects; respond 'write' or 'judge' changes how it is answered.
 */
export function pick(q, answer, wrong, exp, o = {}) {
  const spec = { type: 'multiple_choice', q, exp, rep: 'symbols', rotate: true, choices: [answer, ...wrong] };
  if (o.pie) { spec.fractionExample = { numerator: o.pie[0], denominator: o.pie[1] }; spec.rep = 'fraction-model'; spec.helpTemplate = 'fraction_build'; }
  if (o.versus) {
    const [[numerator, denominator], compareTo] = o.versus;
    spec.fractionExample = { numerator, denominator, compareTo }; spec.rep = 'fraction-model';
  }
  if (o.amount) {
    const [numerator, denominator, whole] = o.amount;
    assert.equal(whole / denominator * numerator, Number(answer));
    spec.fractionExample = { numerator, denominator, whole }; spec.rep = 'fraction-model';
    spec.helpTemplate = numerator === 1 ? 'fraction_unit_set' : 'fraction_of_set';
  }
  if (o.share) {
    const [items, groups, object] = o.share;
    spec.taskVisual = { kind: 'share', items, groups, object }; spec.rep = 'objects';
    spec.helpTemplate ??= 'fraction_unit_set';
  }
  if (o.respond) spec.response = o.respond === 'write'
    ? { kind: 'write', format: String(answer.en ?? answer).includes('/') ? 'fraction' : 'number' }
    : { kind: 'judge', isCorrect: true };
  spec.helpTemplate ??= 'fraction_build';
  return extra(spec, o);
}
export function claim(q, statement, isTrue, exp, o = {}) {
  const [left, operator, right] = statement.split(/([=>])/);
  const evaluate = text => Function(`return ${text.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-')}`)();
  const truth = operator === '=' ? Math.abs(evaluate(left) - evaluate(right)) < 1e-9 : evaluate(left) > evaluate(right);
  assert.equal(truth, isTrue, statement);
  const spec = { type: 'true_false', q, exp, rep: 'symbols', isTrue, payload: { statement }, helpTemplate: 'fraction_build' };
  if (o.pie) spec.fractionExample = { numerator: o.pie[0], denominator: o.pie[1] };
  if (o.versus) spec.fractionExample = { numerator: o.versus[0][0], denominator: o.versus[0][1], compareTo: o.versus[1] };
  return extra(spec, o);
}
export function fix(q, wrongWork, answer, wrong, exp, o = {}) {
  return extra({ type: 'fix_mistake', q, exp, rep: 'symbols', rotate: true, helpTemplate: 'fraction_build',
    payload: { wrongWork: [wrongWork], choices: [answer, ...wrong] } }, o);
}
export function sort(q, targets, fractions, exp, o = {}) {
  assert.ok(fractions.every(([a, b]) => targets.filter(([n, d]) => n * b === a * d).length === 1));
  return extra({ type: 'sort_buckets', q, exp, rep: 'symbols', helpTemplate: 'fraction_sort',
    payload: { rule: 'fractions', targets, fractions } }, o);
}
